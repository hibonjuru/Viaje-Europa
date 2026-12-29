#!/usr/bin/env node
'use strict';

/**
 * Viaje a Europa · Cloud Photo Inbox Worker
 *
 * Procesa fotos crudas (JPEG, PNG, WEBP, HEIC/HEIF, AVIF, TIFF y RAW: CR2/CR3/NEF/ARW/DNG/RAF/ORF/RW2/PEF/SRW)
 * en dos modos:
 *
 * 1. Modo Supabase Inbox (por defecto, usado por GitHub Actions):
 *    - Lee archivos subidos bajo `inbox/<owner_id>/...` en Supabase Storage (`trip-photos`).
 *    - Extrae previews embebidos para RAW, EXIF/GPS/XMP, aplica offsets de reloj seguros (+8h),
 *      deduplica por fingerprint contra `public.viaje_photos` (protegiendo fotos `manualLock === true`),
 *      redimensiona con `sharp` (+ fallback `heic-convert`) a `thumb.webp` (360px) y `full.webp` (1600px),
 *      resuelve ciudad (Nominatim zoom=10 -> BigDataCloud -> ViajeGeo.findNearestCity -> itineraryRanges -> pending),
 *      sube WebPs a `<owner_id>/<photoId>_{thumb|full}.webp`, upserta en `public.viaje_photos`,
 *      y elimina el archivo original de `inbox/` para cuidar el límite de 1 GB de Storage.
 *
 * 2. Modo Local / `--dry-run`:
 *    - `node scripts/cloud-worker.js --dir ./carpeta --dry-run [--no-sharp]`
 *    - Recorre archivos en `--dir` sin conectar a Supabase, extrae metadatos y ciudad local,
 *      verifica buffers con `sharp` (si está disponible y no se pasa `--no-sharp`) e imprime resumen JSON.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ViajeGeo = require('../js/geo-data.js');
const ViajeRaw = require('../js/raw-extractor.js');
const ViajeEngine = require('../js/journey-engine.js');

function tryRequire(name) {
  try {
    return require(name);
  } catch (err) {
    if (err && err.code === 'MODULE_NOT_FOUND') {
      return null;
    }
    throw err;
  }
}

const DEFAULT_BUCKET = 'trip-photos';
const NOMINATIM_USER_AGENT = 'ViajeEuropaCloudWorker/1.0 (+https://github.com/hibonjuru/Viaje-Europa)';
const NOMINATIM_THROTTLE_MS = 1100;
const THUMB_MAX_PX = 360;
const THUMB_QUALITY = 80;
const FULL_MAX_PX = 1600;
const FULL_QUALITY = 82;

const STANDARD_IMAGE_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'heic',
  'heif',
  'avif',
  'tif',
  'tiff'
];

const RAW_EXTENSIONS = Array.isArray(ViajeRaw.RAW_EXTENSIONS)
  ? ViajeRaw.RAW_EXTENSIONS
  : ['cr2', 'cr3', 'nef', 'arw', 'dng', 'raf', 'orf', 'rw2', 'pef', 'srw'];

const SUPPORTED_EXTENSIONS = new Set(
  STANDARD_IMAGE_EXTENSIONS.concat(RAW_EXTENSIONS).map((e) => String(e).toLowerCase())
);

// ---------------------------------------------------------------------------
// CLI & Filename Helpers (exported for unit tests)
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const list = Array.isArray(argv) ? argv : process.argv.slice(2);
  const args = {
    dir: null,
    dryRun: false,
    noSharp: false,
    allowMissingEnv: false,
    ownerId: null,
    tripId: null,
    bucket: null
  };

  for (let i = 0; i < list.length; i++) {
    const token = String(list[i] || '');
    if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--no-sharp') {
      args.noSharp = true;
    } else if (token === '--allow-missing-env') {
      args.allowMissingEnv = true;
    } else if (token === '--dir' && i + 1 < list.length) {
      args.dir = String(list[++i]);
    } else if (token.startsWith('--dir=')) {
      args.dir = token.slice('--dir='.length);
    } else if ((token === '--owner' || token === '--owner-id') && i + 1 < list.length) {
      args.ownerId = String(list[++i]);
    } else if (token.startsWith('--owner=')) {
      args.ownerId = token.slice('--owner='.length);
    } else if (token.startsWith('--owner-id=')) {
      args.ownerId = token.slice('--owner-id='.length);
    } else if ((token === '--trip' || token === '--trip-id') && i + 1 < list.length) {
      args.tripId = String(list[++i]);
    } else if (token.startsWith('--trip=')) {
      args.tripId = token.slice('--trip='.length);
    } else if (token.startsWith('--trip-id=')) {
      args.tripId = token.slice('--trip-id='.length);
    } else if (token === '--bucket' && i + 1 < list.length) {
      args.bucket = String(list[++i]);
    } else if (token.startsWith('--bucket=')) {
      args.bucket = token.slice('--bucket='.length);
    }
  }

  return args;
}

/**
 * Strips leading `inbox/` (and optional `<ownerId>/`) prefix from a Storage path.
 */
function stripInboxPrefix(storagePath, ownerId) {
  let clean = String(storagePath || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');

  if (clean.startsWith('inbox/')) {
    clean = clean.slice('inbox/'.length);
  }
  if (ownerId) {
    const ownerPrefix = String(ownerId).trim().replace(/^\/+|\/+$/g, '') + '/';
    if (ownerPrefix !== '/' && clean.startsWith(ownerPrefix)) {
      clean = clean.slice(ownerPrefix.length);
    }
  }
  return clean;
}

/**
 * Normalizes a filename coming from `inbox/<owner_id>/...` so fingerprints match
 * files imported directly in the web client.
 * Strips path prefixes and optional 13-digit epoch upload prefixes (`1735490000000_IMG_1234.CR2`).
 */
function normalizeInboxFileName(rawName, ownerId) {
  const stripped = stripInboxPrefix(rawName, ownerId);
  const base = stripped.split(/[\\/]/).pop().trim();
  if (!base) return '';
  return base.replace(/^1\d{12}[_-](?=.+\.[a-z0-9]{1,8}$)/i, '');
}

function isSupportedImageFile(fileName) {
  if (!fileName || typeof fileName !== 'string') return false;
  const base = fileName.split(/[\\/]/).pop().trim();
  if (!base || base === '.emptyFolderPlaceholder' || base.startsWith('.')) {
    return false;
  }
  const ext = ViajeRaw.getFileExtension(base);
  if (!ext) return false;
  return SUPPORTED_EXTENSIONS.has(ext);
}

// ---------------------------------------------------------------------------
// EXIF, Date & Photo Object Helpers (100% compatible with js/exif-processor.js)
// ---------------------------------------------------------------------------

function generatePhotoId() {
  if (typeof crypto.randomUUID === 'function') {
    return `photo_${crypto.randomUUID()}`;
  }
  return `photo_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

function formatWallClockDate(d) {
  const yyyy = String(d.getFullYear()).padStart(4, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}`;
}

function normalizeExifDate(val) {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : formatWallClockDate(val);
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const dNum = new Date(val);
    return Number.isNaN(dNum.getTime()) ? null : formatWallClockDate(dNum);
  }
  if (typeof val === 'string') {
    const s = val.replace(/\0/g, '').trim();
    if (!s) return null;
    const m = s.match(
      /^(\d{4})[:\-](\d{2})[:\-](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?([Zz]|[+-]\d{2}:?\d{2})?$/
    );
    if (m) {
      const yr = m[1];
      const mo = m[2];
      const da = m[3];
      const hh = m[4] || '00';
      const mi = m[5] || '00';
      const ss = m[6] || '00';
      const tz = m[7] || '';
      if (!tz) {
        const moN = Number(mo);
        const daN = Number(da);
        const hhN = Number(hh);
        const miN = Number(mi);
        const ssN = Number(ss);
        if (moN < 1 || moN > 12 || daN < 1 || daN > 31 || hhN > 23 || miN > 59 || ssN > 59) {
          return null;
        }
        return `${yr}-${mo}-${da}T${hh}:${mi}:${ss}`;
      }
      const dTz = new Date(`${yr}-${mo}-${da}T${hh}:${mi}:${ss}${tz}`);
      return Number.isNaN(dTz.getTime()) ? null : dTz.toISOString();
    }
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) {
      return formatWallClockDate(d);
    }
  }
  return null;
}

function shiftTimestampConsistent(rawTakenAt, timeShiftMs) {
  if (!rawTakenAt) return rawTakenAt;
  const shift = Number(timeShiftMs) || 0;
  if (shift === 0) return rawTakenAt;
  const str = String(rawTakenAt).trim();
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
  const baseMs = ViajeEngine.parseDateMs(str);
  if (!Number.isFinite(baseMs)) return rawTakenAt;
  const shifted = new Date(baseMs + shift);
  if (!hasTz && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str)) {
    return shifted.toISOString().slice(0, 19);
  }
  return shifted.toISOString();
}

function cleanCameraName(make, model) {
  const mk = make ? String(make).trim() : '';
  const md = model ? String(model).trim() : '';
  if (!mk && !md) return '';
  if (!mk) return md;
  if (!md) return mk;
  if (md.toLowerCase().startsWith(mk.toLowerCase())) {
    return md;
  }
  return `${mk} ${md}`;
}

function mergeExifData(primary, fallback) {
  const p = primary || {};
  const f = fallback || {};
  const out = {};
  const keys = Object.keys(f).concat(Object.keys(p));
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (p[k] !== undefined && p[k] !== null && p[k] !== '') {
      out[k] = p[k];
    } else if (f[k] !== undefined && f[k] !== null && f[k] !== '') {
      out[k] = f[k];
    }
  }
  return out;
}

function formatExposureValue(val) {
  if (val == null || val === '') return null;
  if (typeof val === 'string') return val.trim() || null;
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    if (val >= 1) return `${Number(val.toFixed(1))}s`;
    const inv = Math.round(1 / val);
    return inv > 1 ? `1/${inv}s` : `${Number(val.toFixed(2))}s`;
  }
  return null;
}

function roundSpecNumber(val) {
  if (val == null || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 10) / 10;
}

function buildCameraSpecs(focalLength, fNumber, exposureTime, iso, fallbackSpecs) {
  if (fallbackSpecs && typeof fallbackSpecs === 'string') return fallbackSpecs;
  const parts = [];
  if (focalLength != null) parts.push(`${focalLength}mm`);
  if (fNumber != null) parts.push(`f/${fNumber}`);
  if (exposureTime) parts.push(exposureTime);
  if (iso != null) parts.push(`ISO ${iso}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

function normalizePlaceRecord(rawRes) {
  if (!rawRes || typeof rawRes !== 'object') return null;
  const rawName = rawRes.placeName || rawRes.city || rawRes.name || null;
  if (!rawName && !rawRes.country) return null;
  const norm = ViajeGeo.normalizePlaceResult(rawRes) || {};
  const placeName = norm.placeName || rawName || null;
  const country = norm.country || rawRes.country || null;
  const countryCode = norm.countryCode || rawRes.countryCode || null;
  const flag = norm.flag || rawRes.flag || (countryCode ? ViajeGeo.countryCodeToFlag(countryCode) : null) || null;
  return {
    placeName,
    city: placeName,
    subPlace: norm.subPlace || rawRes.subPlace || null,
    region: norm.region || rawRes.region || null,
    country,
    countryCode,
    code: norm.code || rawRes.code || null,
    flag,
    placeLabel: placeName && country ? `${placeName}, ${country}` : (placeName || country || null),
    source: rawRes.source || norm.source || null,
    cacheable: rawRes.cacheable !== undefined ? rawRes.cacheable : norm.cacheable
  };
}

function resolveLocalCityForCoords(lat, lng) {
  const maxKm = typeof ViajeGeo.DEFAULT_NEAREST_MAX_KM === 'number' ? ViajeGeo.DEFAULT_NEAREST_MAX_KM : 60;
  const nearest = ViajeGeo.findNearestCity(lat, lng, maxKm, { excludeAirports: true });
  if (!nearest || !nearest.city) return null;
  const norm = normalizePlaceRecord(Object.assign({}, nearest.city, {
    lat,
    lng,
    source: 'local-fallback',
    cacheable: false
  }));
  return norm;
}

/**
 * Builds a `photo` metadata object 100% compatible with `js/exif-processor.js` (L1390-1438)
 * and `js/app.js` (L2661-2689).
 */
function buildPhotoObjectFromMeta(meta = {}) {
  const cleanName = normalizeInboxFileName(meta.fileName || 'photo.jpg', meta.ownerId);
  const fileSize = Number.isFinite(Number(meta.fileSize)) ? Math.max(0, Math.round(Number(meta.fileSize))) : 0;
  const formatInfo = meta.formatInfo || ViajeRaw.detectFormatFromBytes(new Uint8Array(0), cleanName, meta.mimeType);
  const isRaw = Boolean(formatInfo && (formatInfo.isRaw || formatInfo.raw));
  const mergedExif = meta.exif || {};
  const filenameHints = meta.filenameHints || ViajeRaw.parseFilenameHints(cleanName) || {};

  // Coordinates from EXIF
  const rawLat = mergedExif.latitude !== undefined ? mergedExif.latitude : mergedExif.lat;
  const rawLng = mergedExif.longitude !== undefined ? mergedExif.longitude : mergedExif.lng;
  let lat = rawLat !== undefined && rawLat !== null && rawLat !== '' ? Number(rawLat) : null;
  let lng = rawLng !== undefined && rawLng !== null && rawLng !== '' ? Number(rawLng) : null;
  if (!ViajeEngine.hasValidCoords(lat, lng)) {
    lat = null;
    lng = null;
  }

  // Camera & optics
  const camera =
    cleanCameraName(mergedExif.Make || mergedExif.make, mergedExif.Model || mergedExif.model) ||
    mergedExif.camera ||
    '';

  const focalLength = roundSpecNumber(
    mergedExif.FocalLength !== undefined ? mergedExif.FocalLength : mergedExif.focalLength
  );
  const fNumber = roundSpecNumber(
    mergedExif.FNumber !== undefined ? mergedExif.FNumber : mergedExif.fNumber
  );
  const exposureTime = formatExposureValue(
    mergedExif.ExposureTime !== undefined ? mergedExif.ExposureTime : mergedExif.exposureTime
  );
  const rawIso = mergedExif.ISO !== undefined ? mergedExif.ISO : mergedExif.iso;
  const iso = typeof rawIso === 'number' && Number.isFinite(rawIso) && rawIso > 0 ? Math.round(rawIso) : null;
  const cameraSpecs = buildCameraSpecs(focalLength, fNumber, exposureTime, iso, mergedExif.cameraSpecs);

  // Dates & safe clock offset (+8h threshold via ViajeEngine.shouldShiftPhotoByClockOffset)
  const exifDate =
    normalizeExifDate(mergedExif.DateTimeOriginal) ||
    normalizeExifDate(mergedExif.CreateDate) ||
    normalizeExifDate(mergedExif.DateTimeDigitized) ||
    normalizeExifDate(mergedExif.ModifyDate) ||
    normalizeExifDate(mergedExif.takenAt);

  const exifOffset = mergedExif.OffsetTimeOriginal || mergedExif.OffsetTime || null;
  const hintDate = normalizeExifDate(filenameHints.date || filenameHints.takenAt);
  const fallbackMetaDate = meta.fallbackTakenAt ? normalizeExifDate(meta.fallbackTakenAt) : null;
  const fileModDate = meta.lastModified ? normalizeExifDate(meta.lastModified) : null;
  const refNowMs = Number.isFinite(meta.nowMs) ? Number(meta.nowMs) : Date.now();

  const rawTakenAt = exifDate || fallbackMetaDate || hintDate || fileModDate || formatWallClockDate(new Date(refNowMs));
  const dateSource = exifDate
    ? 'exif'
    : (fallbackMetaDate
      ? (meta.fallbackDateSource || 'icloud_metadata')
      : (hintDate ? 'filename' : (fileModDate ? 'file_modified' : 'import_time')));

  const offsets = meta.cameraClockOffsets && typeof meta.cameraClockOffsets === 'object'
    ? meta.cameraClockOffsets
    : {};
  const candidateOffset =
    camera && typeof offsets[camera] === 'number' && Number.isFinite(offsets[camera])
      ? offsets[camera]
      : 0;

  let timeShiftMs = 0;
  let skippedClockOffset = false;
  if (candidateOffset && Math.abs(candidateOffset) >= 60000) {
    const shouldShift = ViajeEngine.shouldShiftPhotoByClockOffset(
      { rawTakenAt, takenAt: rawTakenAt, dateSource },
      candidateOffset,
      { nowMs: refNowMs }
    );
    if (shouldShift) {
      timeShiftMs = candidateOffset;
    } else {
      skippedClockOffset = true;
    }
  }

  const takenAt = timeShiftMs ? shiftTimestampConsistent(rawTakenAt, timeShiftMs) : rawTakenAt;

  // XMP location tags
  const xmpCity =
    mergedExif.xmpCity || mergedExif.City || mergedExif.city || mergedExif['photoshop:City'] || null;
  const xmpCountry =
    mergedExif.xmpCountry || mergedExif.Country || mergedExif.country || mergedExif['photoshop:Country'] || null;
  const xmpLocation =
    mergedExif.xmpLocation || mergedExif.Location || mergedExif.Sublocation || mergedExif['Iptc4xmpCore:Location'] || null;

  // Location resolution in strict order:
  // 1. GPS EXIF -> geocodeResult / local nearest city
  // 2. itineraryRanges (Nivel 2A)
  // 3. Sin ubicación -> pending / needsConfirmation: true
  let city = null;
  let placeName = null;
  let subPlace = null;
  let region = null;
  let country = null;
  let countryCode = null;
  let code = null;
  let flag = null;
  let placeLabel = null;
  let locationSource = 'pending';
  let locationConfidence = 0;
  let needsConfirmation = true;
  let rangeId = null;
  let parentRangeId = null;
  let geocodeCellKey = null;
  let geocodeResolved = false;
  let geocodeSource = null;

  if (lat !== null && lng !== null) {
    locationSource = 'exif';
    locationConfidence = 0.99;
    needsConfirmation = false;
    geocodeCellKey = ViajeGeo.gridCellKey(lat, lng, 2) || null;

    const geoRecord = meta.geocodeResult
      ? normalizePlaceRecord(meta.geocodeResult)
      : resolveLocalCityForCoords(lat, lng);

    if (geoRecord) {
      city = geoRecord.city || geoRecord.placeName || null;
      placeName = geoRecord.placeName || city || null;
      subPlace = geoRecord.subPlace || null;
      region = geoRecord.region || null;
      country = geoRecord.country || null;
      countryCode = geoRecord.countryCode || null;
      code = geoRecord.code || null;
      flag = geoRecord.flag || null;
      placeLabel = geoRecord.placeLabel || (placeName && country ? `${placeName}, ${country}` : placeName);
      if (geoRecord.source && geoRecord.source !== 'local-fallback') {
        geocodeResolved = true;
        geocodeSource = geoRecord.source;
      } else {
        geocodeResolved = false;
        geocodeSource = 'local-fallback';
      }
    }
  } else {
    const suspiciousFutureClock = ViajeEngine.isSuspiciousFutureDate(takenAt || rawTakenAt, refNowMs);
    const ranges = Array.isArray(meta.itineraryRanges) ? meta.itineraryRanges : [];
    let rangeMatch = null;
    if (ranges.length > 0 && (takenAt || rawTakenAt) && (!suspiciousFutureClock || Boolean(timeShiftMs))) {
      rangeMatch = ViajeEngine.matchItineraryRange(takenAt || rawTakenAt, ranges);
    }

    if (rangeMatch && ViajeEngine.hasValidCoords(rangeMatch.lat, rangeMatch.lng)) {
      lat = Number(rangeMatch.lat);
      lng = Number(rangeMatch.lng);
      city = rangeMatch.city || rangeMatch.placeName || null;
      placeName = rangeMatch.placeName || city || null;
      subPlace = rangeMatch.subPlace || null;
      region = rangeMatch.region || null;
      country = rangeMatch.country || null;
      countryCode = rangeMatch.countryCode || null;
      code = rangeMatch.code || null;
      flag = rangeMatch.flag || null;
      placeLabel = placeName && country ? `${placeName}, ${country}` : (placeName || null);
      locationSource = 'itinerary_range';
      locationConfidence = 0.96;
      rangeId = rangeMatch.rangeId !== undefined ? rangeMatch.rangeId : null;
      parentRangeId = rangeMatch.parentRangeId || null;
      needsConfirmation = false;
    }
  }

  const nowIso = meta.nowIso || new Date(refNowMs).toISOString();
  const fingerprint = ViajeEngine.buildPhotoFingerprint(cleanName, fileSize, rawTakenAt);
  const width = meta.width || mergedExif.ExifImageWidth || mergedExif.ImageWidth || null;
  const height = meta.height || mergedExif.ExifImageHeight || mergedExif.ImageHeight || null;

  const photo = {
    id: meta.id || generatePhotoId(),
    tripId: meta.tripId || null,
    fileName: cleanName,
    fileSize,
    mimeType: meta.mimeType || (formatInfo && formatInfo.mime) || 'image/jpeg',
    format: (formatInfo && (formatInfo.formatLabel || formatInfo.ext)) || 'JPEG',
    ext: (formatInfo && formatInfo.ext) || 'jpg',
    isRaw,
    width: width || null,
    height: height || null,
    takenAt,
    rawTakenAt,
    exifOffset,
    timeShiftMs,
    dateSource,
    camera,
    cameraSpecs,
    lens: mergedExif.LensModel || mergedExif.lens || null,
    iso,
    fNumber,
    exposureTime,
    focalLength,
    lat,
    lng,
    altitude: typeof mergedExif.GPSAltitude === 'number' ? mergedExif.GPSAltitude : null,
    xmpCity,
    xmpCountry,
    xmpLocation,
    filenameHints,
    locationSource,
    locationConfidence,
    needsConfirmation,
    rangeId,
    city,
    placeName: placeName || city || null,
    subPlace,
    region,
    country,
    countryCode,
    code,
    flag,
    placeLabel,
    geocodeCellKey,
    geocodeResolved,
    geocodeSource,
    visualSignature: Array.isArray(meta.visualSignature) ? meta.visualSignature : new Array(16).fill(0),
    fingerprint,
    thumbPath: meta.thumbPath || null,
    fullPath: meta.fullPath || null,
    createdAt: nowIso,
    updatedAt: nowIso
  };

  if (parentRangeId) {
    photo.parentRangeId = parentRangeId;
  }
  if (skippedClockOffset) {
    photo.skippedClockOffset = true;
  }
  if (typeof meta.caption === 'string') {
    photo.caption = meta.caption;
  }
  if (meta.icloudPhotoGuid) {
    photo.icloudPhotoGuid = String(meta.icloudPhotoGuid);
  }
  if (meta.source) {
    photo.source = String(meta.source);
  }

  return photo;
}

// ---------------------------------------------------------------------------
// Byte-level EXIF Extraction & Sharp/HEIC Transcoding
// ---------------------------------------------------------------------------

async function extractPhotoMetadata(bytes, fileName, exifr) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const formatInfo = ViajeRaw.detectFormatFromBytes(u8, fileName);
  const isRaw = Boolean(formatInfo && (formatInfo.isRaw || formatInfo.raw));
  const isTiffContainer = Boolean(
    formatInfo &&
    (formatInfo.ext === 'tif' || formatInfo.ext === 'tiff' || formatInfo.formatLabel === 'TIFF / RAW')
  );
  const shouldExtractEmbedded = isRaw || isTiffContainer || !formatInfo.ext;

  let embeddedCandidates = [];
  if (shouldExtractEmbedded && typeof ViajeRaw.extractEmbeddedJpegCandidates === 'function') {
    try {
      const cands = ViajeRaw.extractEmbeddedJpegCandidates(u8);
      if (Array.isArray(cands)) {
        embeddedCandidates = cands.filter((c) => c && c.length > 0);
      }
    } catch (err) {
      console.warn(`[metadata] Error extrayendo preview embebido (${fileName}):`, err && err.message ? err.message : err);
      embeddedCandidates = [];
    }
  }
  const embeddedJpegBytes = embeddedCandidates.length > 0 ? embeddedCandidates[0] : null;

  let exifrMeta = null;
  if (exifr && typeof exifr.parse === 'function') {
    const exifrOpts = {
      tiff: true,
      exif: true,
      gps: true,
      xmp: true,
      iptc: true,
      translateValues: true
    };
    try {
      exifrMeta = await exifr.parse(u8, exifrOpts);
    } catch (err) {
      console.warn(`[metadata] Error en exifr.parse (${fileName}):`, err && err.message ? err.message : err);
      exifrMeta = null;
    }
    if (!exifrMeta && embeddedJpegBytes) {
      try {
        exifrMeta = await exifr.parse(embeddedJpegBytes, exifrOpts);
      } catch (err2) {
        console.warn(`[metadata] Error en exifr.parse de preview embebido (${fileName}):`, err2 && err2.message ? err2.message : err2);
        exifrMeta = null;
      }
    }
  }

  let basicExif = null;
  try {
    basicExif = ViajeRaw.parseBasicExif(u8);
  } catch (err) {
    console.warn(`[metadata] Error en parseBasicExif (${fileName}):`, err && err.message ? err.message : err);
    basicExif = null;
  }
  if ((!basicExif || (!basicExif.lat && !basicExif.takenAt)) && embeddedJpegBytes) {
    try {
      const embBasic = ViajeRaw.parseBasicExif(embeddedJpegBytes);
      basicExif = mergeExifData(basicExif, embBasic);
    } catch (err2) {
      console.warn(`[metadata] Error en parseBasicExif de preview embebido (${fileName}):`, err2 && err2.message ? err2.message : err2);
    }
  }

  const mergedExif = mergeExifData(exifrMeta, basicExif);
  const filenameHints = ViajeRaw.parseFilenameHints(fileName) || {};

  return {
    formatInfo,
    isRaw,
    isTiffContainer,
    shouldExtractEmbedded,
    embeddedCandidates,
    mergedExif,
    filenameHints
  };
}

function isRgbaBufferMostlyBlack(rawBuf) {
  if (!rawBuf || rawBuf.length < 4) return false;
  let maxLum = 0;
  for (let i = 0; i + 3 < rawBuf.length; i += 4) {
    const r = rawBuf[i];
    const g = rawBuf[i + 1];
    const b = rawBuf[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum > maxLum) maxLum = lum;
    if (maxLum > 12) return false;
  }
  return true;
}

/**
 * Computes the same 16-number visual signature as `js/exif-processor.js` from 48x48 RGBA pixels.
 */
function computeVisualSignatureFromRgba48(data, w = 48, h = 48) {
  const n = w * h;
  if (!data || n === 0 || data.length < n * 4) return new Array(16).fill(0);

  const vec = new Array(16).fill(0);
  const lumGrid = new Float32Array(n);
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLum = 0;
  let topLum = 0;
  let bottomLum = 0;
  const halfH = Math.floor(h / 2) || 1;
  let hueWeightSum = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      sumR += r;
      sumG += g;
      sumB += b;

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumGrid[y * w + x] = lum;
      sumLum += lum;
      if (y < halfH) topLum += lum;
      else bottomLum += lum;

      if (lum < 0.28) vec[9] += 1;
      else if (lum < 0.68) vec[10] += 1;
      else vec[11] += 1;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const delta = maxC - minC;
      const sat = maxC > 0 ? delta / maxC : 0;
      if (delta > 0.02 && sat > 0.08) {
        let hueDeg = 0;
        if (maxC === r) hueDeg = 60 * (((g - b) / delta) % 6);
        else if (maxC === g) hueDeg = 60 * ((b - r) / delta + 2);
        else hueDeg = 60 * ((r - g) / delta + 4);
        if (hueDeg < 0) hueDeg += 360;
        const bin = Math.min(5, Math.floor(hueDeg / 60));
        const weight = sat * (0.35 + 0.65 * lum);
        vec[bin] += weight;
        hueWeightSum += weight;
      }
    }
  }

  if (hueWeightSum > 0) {
    for (let b = 0; b < 6; b++) vec[b] /= hueWeightSum;
  }
  vec[6] = sumR / n;
  vec[7] = sumG / n;
  vec[8] = sumB / n;
  vec[9] /= n;
  vec[10] /= n;
  vec[11] /= n;

  let gradX = 0;
  let gradY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cur = lumGrid[y * w + x];
      if (x + 1 < w) gradX += Math.abs(lumGrid[y * w + (x + 1)] - cur);
      if (y + 1 < h) gradY += Math.abs(lumGrid[(y + 1) * w + x] - cur);
    }
  }
  vec[12] = gradX / Math.max(1, (w - 1) * h);
  vec[13] = gradY / Math.max(1, w * (h - 1));

  const meanLum = sumLum / n;
  const topMean = topLum / (halfH * w);
  const botMean = bottomLum / Math.max(1, (h - halfH) * w);
  vec[14] = Math.max(0, Math.min(1, 0.5 + (topMean - botMean)));

  let variance = 0;
  for (let k = 0; k < n; k++) {
    const diff = lumGrid[k] - meanLum;
    variance += diff * diff;
  }
  vec[15] = Math.sqrt(variance / n);

  let normSq = 0;
  for (let m = 0; m < 16; m++) normSq += vec[m] * vec[m];
  const norm = Math.sqrt(normSq) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

async function renderWebpVariantsFromBuffer(sharp, sourceBuffer, rejectPureBlack) {
  const meta = await sharp(sourceBuffer, { failOn: 'none' }).metadata();
  const isSwapped = meta && meta.orientation >= 5 && meta.orientation <= 8;
  const origWidth = meta && meta.width ? (isSwapped ? meta.height : meta.width) : null;
  const origHeight = meta && meta.height ? (isSwapped ? meta.width : meta.height) : null;

  const thumbOut = await sharp(sourceBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: THUMB_MAX_PX, height: THUMB_MAX_PX, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: THUMB_QUALITY })
    .toBuffer({ resolveWithObject: true });

  const rgba48 = await sharp(thumbOut.data)
    .resize(48, 48, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer();

  if (rejectPureBlack && isRgbaBufferMostlyBlack(rgba48)) {
    const blackErr = new Error('Decoded image rendered as pure black.');
    blackErr.code = 'PURE_BLACK_DECODE';
    throw blackErr;
  }

  const fullOut = await sharp(sourceBuffer, { failOn: 'none' })
    .rotate()
    .resize({ width: FULL_MAX_PX, height: FULL_MAX_PX, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: FULL_QUALITY })
    .toBuffer({ resolveWithObject: true });

  return {
    thumbBuffer: thumbOut.data,
    fullBuffer: fullOut.data,
    width: origWidth || fullOut.info.width || null,
    height: origHeight || fullOut.info.height || null,
    visualSignature: computeVisualSignatureFromRgba48(rgba48, 48, 48)
  };
}

async function decodeAndResizeImage(bytes, metaInfo, sharp, heicConvert) {
  const rawBuffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const candidates = [];

  if (metaInfo.shouldExtractEmbedded && Array.isArray(metaInfo.embeddedCandidates)) {
    for (let i = 0; i < metaInfo.embeddedCandidates.length; i++) {
      candidates.push({
        buffer: Buffer.from(metaInfo.embeddedCandidates[i]),
        rejectPureBlack: true
      });
    }
  }
  candidates.push({
    buffer: rawBuffer,
    rejectPureBlack: metaInfo.shouldExtractEmbedded
  });

  let lastErr = null;
  for (let i = 0; i < candidates.length; i++) {
    try {
      return await renderWebpVariantsFromBuffer(
        sharp,
        candidates[i].buffer,
        candidates[i].rejectPureBlack
      );
    } catch (err) {
      lastErr = err;
    }
  }

  // Fallback to heic-convert when sharp lacks libheif/HEVC support
  const ext = metaInfo.formatInfo && metaInfo.formatInfo.ext;
  if ((ext === 'heic' || ext === 'heif') && typeof heicConvert === 'function') {
    const converted = await heicConvert({
      buffer: rawBuffer,
      format: 'JPEG',
      quality: 0.92
    });
    const jpegBuf = Buffer.isBuffer(converted) ? converted : Buffer.from(converted);
    return await renderWebpVariantsFromBuffer(sharp, jpegBuf, false);
  }

  throw lastErr || new Error('No se pudo decodificar la imagen con sharp.');
}

// ---------------------------------------------------------------------------
// Geocoding (Nominatim zoom=10 + User-Agent + 1100ms throttle -> BigDataCloud -> local)
// ---------------------------------------------------------------------------

function createOnlineGeocoder() {
  const cellCache = new Map();
  let lastRequestAt = 0;

  const fetchWithUserAgent = async (url, init = {}) => {
    const headers = Object.assign({}, init.headers || {}, {
      'User-Agent': NOMINATIM_USER_AGENT
    });
    return fetch(url, Object.assign({}, init, { headers }));
  };

  return {
    async reverseGeocode(lat, lng) {
      const cellKey = ViajeGeo.gridCellKey(lat, lng, 2);
      if (cellKey && cellCache.has(cellKey)) {
        return cellCache.get(cellKey);
      }

      const elapsed = Date.now() - lastRequestAt;
      if (lastRequestAt > 0 && elapsed < NOMINATIM_THROTTLE_MS) {
        await new Promise((resolve) => setTimeout(resolve, NOMINATIM_THROTTLE_MS - elapsed));
      }
      lastRequestAt = Date.now();

      let result = null;
      try {
        // ViajeGeo.reverseGeocodeOnline intenta Nominatim (zoom=10) -> BigDataCloud -> findNearestCity
        result = await ViajeGeo.reverseGeocodeOnline(lat, lng, fetchWithUserAgent, {
          skipThrottle: true
        });
      } catch (err) {
        console.warn(`[geocode] Error en reverseGeocodeOnline (${lat}, ${lng}):`, err && err.message ? err.message : err);
        result = null;
      }

      if (!result) {
        result = resolveLocalCityForCoords(lat, lng);
      }

      if (result && cellKey && result.source !== 'local-fallback' && result.cacheable !== false) {
        cellCache.set(cellKey, result);
      }
      return result;
    }
  };
}

// ---------------------------------------------------------------------------
// Mode 1: Supabase Inbox Worker
// ---------------------------------------------------------------------------

async function listSubfoldersInInbox(supabase, bucket) {
  const owners = new Set();
  let offset = 0;
  const limit = 1000;

  while (true) {
    const { data, error } = await supabase.storage.from(bucket).list('inbox', {
      limit,
      offset,
      sortBy: { column: 'name', order: 'asc' }
    });
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    for (let i = 0; i < rows.length; i++) {
      const item = rows[i];
      if (!item || !item.name || item.name === '.emptyFolderPlaceholder') continue;
      if (!item.id || !item.metadata) {
        owners.add(item.name);
      }
    }
    if (rows.length < limit) break;
    offset += limit;
  }

  return Array.from(owners);
}

async function listStorageFilesRecursive(supabase, bucket, prefix) {
  const collected = [];
  const queue = [prefix.replace(/\/+$/, '')];

  while (queue.length > 0) {
    const dirPrefix = queue.shift();
    let offset = 0;
    const limit = 1000;

    while (true) {
      const { data, error } = await supabase.storage.from(bucket).list(dirPrefix, {
        limit,
        offset,
        sortBy: { column: 'name', order: 'asc' }
      });
      if (error) throw error;
      const rows = Array.isArray(data) ? data : [];

      for (let i = 0; i < rows.length; i++) {
        const entry = rows[i];
        if (!entry || !entry.name || entry.name === '.emptyFolderPlaceholder') continue;
        const fullPath = `${dirPrefix}/${entry.name}`;
        if (!entry.id || !entry.metadata) {
          queue.push(fullPath);
        } else {
          collected.push({
            fullPath,
            name: entry.name,
            size: entry.metadata && entry.metadata.size != null ? Number(entry.metadata.size) : null,
            updatedAt: entry.updated_at || entry.created_at || null
          });
        }
      }

      if (rows.length < limit) break;
      offset += limit;
    }
  }

  return collected;
}

function extractICloudUrlFromTrip(tripRow, opts) {
  const includeEnvFallback = !opts || opts.includeEnvFallback !== false;
  const settings = tripRow && tripRow.settings && typeof tripRow.settings === 'object' ? tripRow.settings : {};
  const dataObj = tripRow && tripRow.data && typeof tripRow.data === 'object' ? tripRow.data : {};
  const raw =
    (tripRow && typeof tripRow.icloud_shared_album_url === 'string' ? tripRow.icloud_shared_album_url : '') ||
    (typeof settings.icloudSharedAlbumUrl === 'string' ? settings.icloudSharedAlbumUrl : '') ||
    (typeof dataObj.icloudSharedAlbumUrl === 'string' ? dataObj.icloudSharedAlbumUrl : '') ||
    (includeEnvFallback && typeof process.env.ICLOUD_SHARED_ALBUM_URL === 'string'
      ? process.env.ICLOUD_SHARED_ALBUM_URL
      : '');
  return String(raw || '').trim() || null;
}

function extractTripConfig(tripRow) {
  if (!tripRow || typeof tripRow !== 'object') {
    return { itineraryRanges: [], cameraClockOffsets: {}, icloudSharedAlbumUrl: null };
  }
  const settings = tripRow.settings && typeof tripRow.settings === 'object' ? tripRow.settings : {};
  const dataObj = tripRow.data && typeof tripRow.data === 'object' ? tripRow.data : {};

  const itineraryRanges = Array.isArray(settings.itineraryRanges)
    ? settings.itineraryRanges
    : (Array.isArray(tripRow.itinerary_ranges)
      ? tripRow.itinerary_ranges
      : (Array.isArray(dataObj.itineraryRanges) ? dataObj.itineraryRanges : []));

  const cameraClockOffsets =
    (tripRow.camera_clock_offsets && typeof tripRow.camera_clock_offsets === 'object'
      ? tripRow.camera_clock_offsets
      : null) ||
    (settings.cameraClockOffsets && typeof settings.cameraClockOffsets === 'object'
      ? settings.cameraClockOffsets
      : null) ||
    (settings.camera_clock_offsets && typeof settings.camera_clock_offsets === 'object'
      ? settings.camera_clock_offsets
      : null) ||
    (dataObj.cameraClockOffsets && typeof dataObj.cameraClockOffsets === 'object'
      ? dataObj.cameraClockOffsets
      : {});

  const icloudSharedAlbumUrl = extractICloudUrlFromTrip(tripRow, { includeEnvFallback: false });

  return { itineraryRanges, cameraClockOffsets, icloudSharedAlbumUrl };
}

const ICLOUD_FETCH_TIMEOUT_MS = 30000;
const ICLOUD_DOWNLOAD_TIMEOUT_MS = 60000;

async function fetchWithTimeout(fetchFn, url, init, timeoutMs) {
  const ms = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
    ? Number(timeoutMs)
    : ICLOUD_FETCH_TIMEOUT_MS;
  if (typeof AbortController === 'undefined' || (init && init.signal)) {
    return fetchFn(url, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error(`Timeout de ${ms}ms al consultar ${url}`));
  }, ms);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
  try {
    const reqInit = init ? Object.assign({}, init, { signal: controller.signal }) : { signal: controller.signal };
    return await fetchFn(url, reqInit);
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// iCloud Shared Album Sync Helpers (CloudKit Web Services & sharedstreams)
// ---------------------------------------------------------------------------

const MODERN_HOSTS = new Set(['photos.icloud.com', 'photos.icloud.com.cn']);
const LEGACY_HOSTS = new Set(['www.icloud.com', 'icloud.com', 'www.icloud.com.cn', 'icloud.com.cn']);
const MODERN_PATH_RE = /^\/shared\/(?:album|gallery)\/([A-Za-z0-9_-]{5,64})\/?$/;
const LEGACY_PATH_RE = /^\/sharedalbum(?:\/[a-z]{2}(?:-[a-z]{2})?)?\/?$/i;
const TOKEN_RE = /^[A-Za-z0-9_-]{5,64}$/;
const ICLOUD_TOKEN_RE = /^[A-Za-z0-9_-]{8,40}$/;

const CLOUDKIT_HOST_RE = /^(?:p[0-9]+-|[a-z0-9-]+\.)?ckdatabasews\.icloud\.com(?:\.cn)?$/i;
const SHAREDSTREAMS_HOST_RE = /^(?:p[0-9]+-|[a-z0-9-]+\.)?sharedstreams\.icloud\.com(?:\.cn)?$/i;
const APPLE_ASSET_HOST_RE = /^(?:[a-z0-9-]+\.)+(?:icloud-content\.com|icloud\.com|apple-cloudkit\.com|cdn-apple\.com)(?:\.cn)?$/i;

function parseICloudAlbumLink(input) {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (!raw) return null;

  if (TOKEN_RE.test(raw)) {
    return {
      kind: 'legacy',
      albumId: raw,
      china: false,
      url: `https://www.icloud.com/sharedalbum/#${raw}`
    };
  }

  if (raw.startsWith('#')) {
    const rawHash = raw.slice(1).trim();
    const parts = rawHash.split(';');
    if (parts.length > 2) return null;
    if (parts.length === 2 && !/^[A-Za-z0-9_-]{1,80}$/.test(parts[1].trim())) {
      return null;
    }
    const token = parts[0].trim();
    if (!TOKEN_RE.test(token)) return null;
    return {
      kind: 'legacy',
      albumId: token,
      china: false,
      url: `https://www.icloud.com/sharedalbum/#${token}`
    };
  }

  let candidateUrl = raw;
  if (/^(?:(?:www\.)?icloud\.com(?:\.cn)?|photos\.icloud\.com(?:\.cn)?)\//i.test(candidateUrl)) {
    candidateUrl = `https://${candidateUrl}`;
  }

  let parsed;
  try {
    parsed = new URL(candidateUrl);
  } catch (_err) {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const china = host.endsWith('.com.cn');

  if (MODERN_HOSTS.has(host)) {
    const m = (parsed.pathname || '').match(MODERN_PATH_RE);
    if (!m) return null;
    const albumId = m[1];
    return {
      kind: 'modern',
      albumId,
      china,
      url: `https://photos.icloud.${china ? 'com.cn' : 'com'}/shared/album/${albumId}`
    };
  }

  if (LEGACY_HOSTS.has(host)) {
    if (!LEGACY_PATH_RE.test(parsed.pathname || '')) {
      return null;
    }
    const rawHash = (parsed.hash || '').replace(/^#/, '').trim();
    if (!rawHash) return null;
    const parts = rawHash.split(';');
    if (parts.length > 2) return null;
    if (parts.length === 2 && !/^[A-Za-z0-9_-]{1,80}$/.test(parts[1].trim())) {
      return null;
    }
    const albumId = parts[0].trim();
    if (!TOKEN_RE.test(albumId)) return null;
    return {
      kind: 'legacy',
      albumId,
      china,
      url: `https://www.icloud.${china ? 'com.cn' : 'com'}/sharedalbum/#${albumId}`
    };
  }

  return null;
}

function extractICloudAlbumToken(input) {
  const parsed = parseICloudAlbumLink(input);
  if (!parsed || !parsed.albumId) return null;
  if (parsed.kind === 'legacy' && !ICLOUD_TOKEN_RE.test(parsed.albumId)) {
    return null;
  }
  return parsed.albumId;
}

function isAllowedCloudKitHost(hostname) {
  if (typeof hostname !== 'string') return false;
  const clean = hostname.trim();
  if (!clean || clean.startsWith('.') || clean.startsWith('-') || clean.includes('..')) {
    return false;
  }
  return CLOUDKIT_HOST_RE.test(clean);
}

function isAllowedAppleHost(hostname) {
  if (typeof hostname !== 'string') return false;
  const clean = hostname.trim();
  if (!clean || clean.startsWith('.') || clean.startsWith('-') || clean.includes('..')) {
    return false;
  }
  return SHAREDSTREAMS_HOST_RE.test(clean);
}

function isAllowedAppleAssetHost(hostname) {
  if (typeof hostname !== 'string') return false;
  const clean = hostname.trim();
  if (!clean || clean.startsWith('.') || clean.startsWith('-') || clean.includes('..')) {
    return false;
  }
  return APPLE_ASSET_HOST_RE.test(clean);
}

function isVideoDerivativeEntry(key, deriv) {
  const k = String(key || '').toLowerCase();
  const mime = String((deriv && deriv.mimeType) || '').toLowerCase();
  const ext = String((deriv && deriv.fileExtension) || '').toLowerCase();
  const assetType = String((deriv && deriv.mediaAssetType) || '').toLowerCase();
  if (assetType === 'video' || mime.startsWith('video/') || /^(mp4|mov|m4v)$/.test(ext)) {
    return true;
  }
  return /(?:^|[_-])(video|movie|mp4|mov|m4v|360p|480p|720p|1080p)(?:$|[_-])/.test(k);
}

function isPosterDerivativeKey(key) {
  return /poster/i.test(String(key || ''));
}

function pickBestPhotoDerivative(derivatives) {
  if (!derivatives || typeof derivatives !== 'object' || Array.isArray(derivatives)) {
    return null;
  }

  const allCandidates = [];
  const keys = Object.keys(derivatives);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const d = derivatives[key];
    if (!d || typeof d !== 'object') continue;
    const checksum = typeof d.checksum === 'string' ? d.checksum.trim() : '';
    if (!checksum) continue;
    if (isVideoDerivativeEntry(key, d)) continue;

    const fileSize = Number.isFinite(Number(d.fileSize)) && Number(d.fileSize) >= 0 ? Number(d.fileSize) : 0;
    const width = Number.isFinite(Number(d.width)) && Number(d.width) >= 0 ? Number(d.width) : 0;
    const height = Number.isFinite(Number(d.height)) && Number(d.height) >= 0 ? Number(d.height) : 0;

    allCandidates.push({
      key,
      checksum,
      fileSize,
      width,
      height,
      isPoster: isPosterDerivativeKey(key)
    });
  }

  if (allCandidates.length === 0) return null;

  const nonPosters = allCandidates.filter((c) => !c.isPoster);
  const pool = nonPosters.length > 0 ? nonPosters : allCandidates;

  let best = pool[0];
  for (let i = 1; i < pool.length; i++) {
    const cand = pool[i];
    if (cand.fileSize !== best.fileSize) {
      if (cand.fileSize > best.fileSize) best = cand;
      continue;
    }
    const candArea = cand.width * cand.height;
    const bestArea = best.width * best.height;
    if (candArea !== bestArea) {
      if (candArea > bestArea) best = cand;
      continue;
    }
    if (Number(cand.key) > Number(best.key)) {
      best = cand;
    }
  }

  return {
    key: best.key,
    checksum: best.checksum,
    fileSize: best.fileSize,
    width: best.width,
    height: best.height
  };
}

function maskICloudToken(token) {
  const s = String(token || '');
  if (s.length <= 6) return '***';
  return `${s.slice(0, 3)}***${s.slice(-2)}`;
}

async function parseJsonSafe(res) {
  if (!res) return null;
  if (typeof res.json === 'function') {
    try {
      return await res.json();
    } catch (_err) {
      return null;
    }
  }
  if (typeof res.text === 'function') {
    try {
      const txt = await res.text();
      return txt ? JSON.parse(txt) : null;
    } catch (_err) {
      return null;
    }
  }
  return null;
}

async function fetchICloudSharedAlbumStream(token, fetchFn) {
  const cleanToken = extractICloudAlbumToken(token);
  if (!cleanToken) {
    throw new Error('Token de álbum compartido de iCloud inválido.');
  }
  const doFetch = typeof fetchFn === 'function' ? fetchFn : globalThis.fetch;
  if (typeof doFetch !== 'function') {
    throw new Error('fetch no disponible para consultar álbum compartido de iCloud.');
  }

  let host = 'p01-sharedstreams.icloud.com';
  const maxHops = 4;

  for (let hop = 0; hop <= maxHops; hop++) {
    const endpoint = `https://${host}/${encodeURIComponent(cleanToken)}/sharedstreams/webstream`;
    const res = await fetchWithTimeout(doFetch, endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ streamCtag: null })
    });

    if (res && res.status === 330) {
      const body330 = await parseJsonSafe(res);
      const headerHost =
        res.headers && typeof res.headers.get === 'function'
          ? res.headers.get('X-Apple-MMe-Host') || res.headers.get('x-apple-mme-host')
          : null;
      const nextHost = String((body330 && body330['X-Apple-MMe-Host']) || headerHost || '').trim();
      if (!isAllowedAppleHost(nextHost)) {
        throw new Error(`Host de redirección iCloud (330) no permitido o ausente (álbum ${maskICloudToken(cleanToken)}).`);
      }
      if (hop >= maxHops) {
        throw new Error(`Se excedió el máximo de redirecciones (330) en iCloud para álbum ${maskICloudToken(cleanToken)}.`);
      }
      host = nextHost;
      continue;
    }

    if (!res || !res.ok) {
      const status = res ? res.status : 'NO_RESPONSE';
      throw new Error(`Error al consultar iCloud webstream: HTTP ${status} en ${host} (álbum ${maskICloudToken(cleanToken)}).`);
    }

    const json = await parseJsonSafe(res);
    if (!json || typeof json !== 'object') {
      throw new Error(`Respuesta JSON inválida de iCloud webstream (álbum ${maskICloudToken(cleanToken)}).`);
    }

    return {
      host,
      streamName: typeof json.streamName === 'string' ? json.streamName : '',
      photos: Array.isArray(json.photos) ? json.photos : []
    };
  }

  throw new Error(`No se pudo resolver iCloud webstream (álbum ${maskICloudToken(cleanToken)}).`);
}

async function fetchICloudAssetUrls(host, token, photoGuids, fetchFn) {
  if (!isAllowedAppleHost(host)) {
    throw new Error(`Host de iCloud no permitido para webasseturls: ${String(host || '')}`);
  }
  const cleanToken = extractICloudAlbumToken(token);
  if (!cleanToken) {
    throw new Error('Token de álbum compartido de iCloud inválido.');
  }
  const doFetch = typeof fetchFn === 'function' ? fetchFn : globalThis.fetch;
  if (typeof doFetch !== 'function') {
    throw new Error('fetch no disponible para consultar webasseturls de iCloud.');
  }

  const guids = Array.from(
    new Set(
      (Array.isArray(photoGuids) ? photoGuids : [])
        .map((g) => (typeof g === 'string' ? g.trim() : ''))
        .filter(Boolean)
    )
  );

  const urlMap = new Map();
  if (guids.length === 0) return urlMap;

  const CHUNK_SIZE = 25;
  for (let i = 0; i < guids.length; i += CHUNK_SIZE) {
    const chunk = guids.slice(i, i + CHUNK_SIZE);
    const endpoint = `https://${host.trim()}/${encodeURIComponent(cleanToken)}/sharedstreams/webasseturls`;
    const res = await fetchWithTimeout(doFetch, endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ photoGuids: chunk })
    });

    if (!res || !res.ok) {
      const status = res ? res.status : 'NO_RESPONSE';
      throw new Error(`Error al consultar iCloud webasseturls: HTTP ${status} en ${host} (álbum ${maskICloudToken(cleanToken)}).`);
    }

    const json = await parseJsonSafe(res);
    const items = json && json.items && typeof json.items === 'object' ? json.items : {};
    const checksums = Object.keys(items);
    for (let j = 0; j < checksums.length; j++) {
      const checksum = checksums[j];
      const item = items[checksum];
      if (!item || typeof item !== 'object') continue;
      const loc = typeof item.url_location === 'string' ? item.url_location.trim() : '';
      const urlPath = typeof item.url_path === 'string' ? item.url_path.trim() : '';
      if (!loc || !urlPath || !isAllowedAppleAssetHost(loc)) {
        continue;
      }
      const normalizedPath = urlPath.startsWith('/') ? urlPath : `/${urlPath}`;
      urlMap.set(checksum, `https://${loc}${normalizedPath}`);
    }
  }

  return urlMap;
}

function decodeCloudKitBase64Utf8(b64) {
  if (typeof b64 !== 'string') return '';
  const trimmed = b64.trim();
  if (!trimmed || !/^[A-Za-z0-9+/=\s_-]+$/.test(trimmed)) return '';
  try {
    const norm = trimmed.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    const buf = Buffer.from(norm, 'base64');
    if (!buf || buf.length === 0) return '';
    return buf.toString('utf8');
  } catch (_err) {
    return '';
  }
}

function decodeCloudKitFileName(rawEnc, guid) {
  const cleanGuid = String(guid || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || 'photo';
  const fallback = `icloud_${cleanGuid}.jpg`;
  const decoded = decodeCloudKitBase64Utf8(rawEnc);
  if (!decoded || decoded.includes('\0') || decoded.includes('\uFFFD')) {
    return fallback;
  }
  const stripped = decoded.replace(/[\x00-\x1F\x7F]/g, '').trim();
  if (!stripped) return fallback;
  const base = stripped.split(/[\\/]/).pop().trim();
  return base || fallback;
}

function decodeCloudKitTextField(rawEnc) {
  if (typeof rawEnc !== 'string') return '';
  const trimmed = rawEnc.trim();
  if (!trimmed || !/^[A-Za-z0-9+/=\s_-]+$/.test(trimmed)) return '';
  let buf;
  try {
    const norm = trimmed.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    buf = Buffer.from(norm, 'base64');
  } catch (_err) {
    return '';
  }
  if (!buf || buf.length === 0) return '';
  if (buf.includes(0)) return '';
  const text = buf.toString('utf8').trim();
  if (!text) return '';
  if (text.includes('\uFFFD') || /^bplist\d*/i.test(text)) return '';
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(text)) return '';
  if (/^Signature\s*:/i.test(text) || /\bSignature\s*:/i.test(text)) return '';
  const words = text.split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    if (words[i].length > 64) return '';
  }
  return text;
}

function toIsoDateOrNull(val) {
  if (val == null || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof val === 'string') {
    const s = val.trim();
    if (!s) return null;
    if (/^\d{10,16}$/.test(s)) {
      const d = new Date(Number(s));
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
    }
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  return null;
}

function readCloudKitField(fields, key) {
  if (!fields || typeof fields !== 'object') return undefined;
  const entry = fields[key];
  if (!entry || typeof entry !== 'object') return undefined;
  return entry.value;
}

function isJpegCloudKitDerivative(deriv) {
  if (!deriv || typeof deriv !== 'object') return false;
  const ft = String(deriv.fileType || '').toLowerCase();
  const k = String(deriv.key || '').toLowerCase();
  if (ft) {
    return ft.includes('jpeg') || ft.includes('jpg');
  }
  return k.includes('jpeg') || k.includes('jpg');
}

function parseCloudKitRecords(records) {
  if (!Array.isArray(records) || records.length === 0) return [];

  const mastersByName = new Map();
  const masterOrder = [];
  const assetsByMaster = new Map();

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (!rec || typeof rec !== 'object' || rec.deleted) continue;
    const recType = String(rec.recordType || '').trim();
    const fields = rec.fields && typeof rec.fields === 'object' ? rec.fields : {};

    if (recType === 'CPLMaster') {
      const recName = typeof rec.recordName === 'string' ? rec.recordName.trim() : '';
      if (!recName) continue;
      if (!mastersByName.has(recName)) {
        masterOrder.push(recName);
      }
      mastersByName.set(recName, rec);
    } else if (recType === 'CPLAsset') {
      const masterRef = readCloudKitField(fields, 'masterRef');
      const refName = masterRef && typeof masterRef.recordName === 'string' ? masterRef.recordName.trim() : '';
      if (!refName) continue;
      if (!assetsByMaster.has(refName)) {
        assetsByMaster.set(refName, []);
      }
      assetsByMaster.get(refName).push(rec);
    }
  }

  const results = [];

  for (let i = 0; i < masterOrder.length; i++) {
    const guid = masterOrder[i];
    const master = mastersByName.get(guid);
    const masterFields = master && master.fields && typeof master.fields === 'object' ? master.fields : {};
    const linkedAssets = assetsByMaster.get(guid) || [];
    const primaryAsset = linkedAssets[0] || null;
    const primaryAssetFields = primaryAsset && primaryAsset.fields && typeof primaryAsset.fields === 'object'
      ? primaryAsset.fields
      : {};

    const itemType = String(
      readCloudKitField(masterFields, 'itemType') ??
      readCloudKitField(primaryAssetFields, 'itemType') ??
      ''
    ).toLowerCase();
    const isVideo = /(?:video|movie|quicktime|mpeg|mp4)/i.test(itemType);

    const derivatives = [];
    const seenUrls = new Set();

    const collectFromFields = (fields, fallbackFields) => {
      if (!fields || typeof fields !== 'object') return;
      const keys = Object.keys(fields);
      for (let kIdx = 0; kIdx < keys.length; kIdx++) {
        const key = keys[kIdx];
        const m = key.match(/^res(.+)Res$/);
        if (!m) continue;
        const resName = m[1];
        const lowerKey = key.toLowerCase();
        if (lowerKey.includes('thumb') || lowerKey.includes('poster') || lowerKey.includes('square')) {
          continue;
        }
        if (!isVideo && lowerKey.includes('vid')) {
          continue;
        }

        const rawField = fields[key];
        const assetVal = rawField && typeof rawField === 'object'
          ? (rawField.value && typeof rawField.value === 'object' ? rawField.value : rawField)
          : null;
        const downloadURL = assetVal && typeof assetVal.downloadURL === 'string'
          ? assetVal.downloadURL.trim()
          : '';
        if (!downloadURL || seenUrls.has(downloadURL)) continue;
        seenUrls.add(downloadURL);

        const widthVal = readCloudKitField(fields, `res${resName}Width`) ?? readCloudKitField(fallbackFields, `res${resName}Width`);
        const heightVal = readCloudKitField(fields, `res${resName}Height`) ?? readCloudKitField(fallbackFields, `res${resName}Height`);
        const sizeVal = assetVal.size ?? readCloudKitField(fields, `res${resName}FileSize`) ?? readCloudKitField(fallbackFields, `res${resName}FileSize`);
        const fileTypeVal = readCloudKitField(fields, `res${resName}FileType`) ?? readCloudKitField(fallbackFields, `res${resName}FileType`);

        const width = Number.isFinite(Number(widthVal)) && Number(widthVal) >= 0 ? Number(widthVal) : 0;
        const height = Number.isFinite(Number(heightVal)) && Number(heightVal) >= 0 ? Number(heightVal) : 0;
        const fileSize = Number.isFinite(Number(sizeVal)) && Number(sizeVal) >= 0 ? Number(sizeVal) : 0;
        const fileType = typeof fileTypeVal === 'string' ? fileTypeVal.trim() : '';

        derivatives.push({
          key,
          name: resName,
          downloadURL,
          width,
          height,
          fileSize,
          fileType
        });
      }
    };

    for (let aIdx = 0; aIdx < linkedAssets.length; aIdx++) {
      const aFields = linkedAssets[aIdx] && linkedAssets[aIdx].fields;
      collectFromFields(aFields, masterFields);
    }
    collectFromFields(masterFields, primaryAssetFields);

    const hasLargeJpeg = !isVideo && derivatives.some(
      (d) => isJpegCloudKitDerivative(d) && Math.max(d.width || 0, d.height || 0) >= 1600
    );

    derivatives.sort((a, b) => {
      if (!isVideo && hasLargeJpeg) {
        const aLargeJpeg = isJpegCloudKitDerivative(a) && Math.max(a.width || 0, a.height || 0) >= 1600;
        const bLargeJpeg = isJpegCloudKitDerivative(b) && Math.max(b.width || 0, b.height || 0) >= 1600;
        if (aLargeJpeg !== bLargeJpeg) return aLargeJpeg ? -1 : 1;
      }
      const areaA = (a.width || 0) * (a.height || 0);
      const areaB = (b.width || 0) * (b.height || 0);
      if (areaA !== areaB) return areaB - areaA;
      if (areaA > 0 && !isVideo) {
        const aJ = isJpegCloudKitDerivative(a);
        const bJ = isJpegCloudKitDerivative(b);
        if (aJ !== bJ) return aJ ? -1 : 1;
      }
      if (a.fileSize !== b.fileSize) return b.fileSize - a.fileSize;
      if (!isVideo) {
        const aJ = isJpegCloudKitDerivative(a);
        const bJ = isJpegCloudKitDerivative(b);
        if (aJ !== bJ) return aJ ? -1 : 1;
      }
      return 0;
    });

    const filenameEnc =
      readCloudKitField(masterFields, 'filenameEnc') ??
      readCloudKitField(primaryAssetFields, 'filenameEnc');
    const fileName = decodeCloudKitFileName(filenameEnc, guid);

    const captionCandidates = [
      readCloudKitField(primaryAssetFields, 'captionEnc'),
      readCloudKitField(masterFields, 'captionEnc'),
      readCloudKitField(primaryAssetFields, 'extendedDescEnc'),
      readCloudKitField(masterFields, 'extendedDescEnc')
    ];
    let caption = '';
    for (let cIdx = 0; cIdx < captionCandidates.length; cIdx++) {
      const dec = decodeCloudKitTextField(captionCandidates[cIdx]);
      if (dec) {
        caption = dec;
        break;
      }
    }

    const rawCapturedAt =
      readCloudKitField(primaryAssetFields, 'assetDate') ??
      readCloudKitField(masterFields, 'assetDate') ??
      readCloudKitField(masterFields, 'originalCreationDate') ??
      readCloudKitField(primaryAssetFields, 'originalCreationDate') ??
      readCloudKitField(masterFields, 'importDate') ??
      readCloudKitField(primaryAssetFields, 'importDate');
    const capturedAt = toIsoDateOrNull(rawCapturedAt);

    results.push({
      guid,
      isVideo,
      fileName,
      caption,
      capturedAt,
      derivatives
    });
  }

  return results;
}

async function fetchICloudModernAlbum(albumId, { china = false, fetchFn, maxPages = 500 } = {}) {
  const cleanAlbumId = typeof albumId === 'string' ? albumId.trim() : '';
  if (!TOKEN_RE.test(cleanAlbumId)) {
    throw new Error('ID de álbum compartido moderno de iCloud inválido.');
  }

  const doFetch = typeof fetchFn === 'function' ? fetchFn : globalThis.fetch;
  if (typeof doFetch !== 'function') {
    throw new Error('fetch no disponible para consultar álbum compartido moderno de iCloud.');
  }

  const base = china ? 'https://ckdatabasews.icloud.com.cn' : 'https://ckdatabasews.icloud.com';
  const common = `remapEnums=true&getCurrentSyncToken=true&sharing_url_key=${encodeURIComponent(cleanAlbumId)}`;
  const headers = {
    'Content-Type': 'text/plain;charset=UTF-8',
    Accept: 'application/json',
    'User-Agent': 'Mozilla/5.0'
  };

  const resolveEndpoint = `${base}/database/1/com.apple.photos.cloud/production/public/records/resolve?${common}`;
  const resolveRes = await fetchWithTimeout(doFetch, resolveEndpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      shortGUIDs: [{ value: cleanAlbumId }],
      shouldFetchRootRecord: true
    })
  });

  if (!resolveRes || !resolveRes.ok) {
    const status = resolveRes ? resolveRes.status : 'NO_RESPONSE';
    throw new Error(`Error al resolver álbum CloudKit: HTTP ${status} (álbum ${maskICloudToken(cleanAlbumId)}).`);
  }

  const resolved = await parseJsonSafe(resolveRes);
  const result = resolved && Array.isArray(resolved.results) ? resolved.results[0] : null;
  if (!result || typeof result !== 'object') {
    throw new Error('No se encontró el álbum compartido en iCloud.');
  }

  if (result.requireAppleLogin) {
    throw new Error('Este álbum no tiene activado «Sitio web público» en Fotos.');
  }

  if (result.serverErrorCode) {
    const errCode = String(result.serverErrorCode).toUpperCase();
    if (errCode === 'NOT_FOUND' || errCode === 'ZONE_NOT_FOUND') {
      throw new Error('No se encontró el álbum compartido en iCloud.');
    }
    throw new Error(`Error de iCloud CloudKit: ${result.serverErrorCode}`);
  }

  const anon = result.anonymousPublicAccess && typeof result.anonymousPublicAccess === 'object'
    ? result.anonymousPublicAccess
    : {};
  const token = typeof anon.token === 'string' ? anon.token.trim() : '';
  const rawPartition = typeof anon.databasePartition === 'string' ? anon.databasePartition.trim() : '';
  const partition = rawPartition.replace(/\/+$/, '');
  const zoneID = result.zoneID;

  if (!token || !partition || !zoneID) {
    throw new Error(`Respuesta incompleta de iCloud CloudKit resolve (álbum ${maskICloudToken(cleanAlbumId)}).`);
  }

  let parsedPartition;
  try {
    parsedPartition = new URL(partition);
  } catch (_err) {
    throw new Error(`URL de partición CloudKit inválida (álbum ${maskICloudToken(cleanAlbumId)}).`);
  }

  if (parsedPartition.protocol !== 'https:' || !isAllowedCloudKitHost(parsedPartition.hostname)) {
    throw new Error(`Host de partición CloudKit no permitido: ${parsedPartition.hostname}`);
  }

  const rawShareTitle =
    result.share &&
    result.share.fields &&
    result.share.fields['cloudkit.title'] &&
    result.share.fields['cloudkit.title'].value;
  const rawAlbumNameEnc =
    result.rootRecord &&
    result.rootRecord.fields &&
    result.rootRecord.fields.albumNameEnc &&
    result.rootRecord.fields.albumNameEnc.value;

  let albumName = '';
  if (typeof rawShareTitle === 'string' && rawShareTitle.trim()) {
    albumName = rawShareTitle.trim();
  } else if (typeof rawAlbumNameEnc === 'string' && rawAlbumNameEnc.trim()) {
    albumName = decodeCloudKitTextField(rawAlbumNameEnc) || '';
  }

  const pageLimit = Number.isFinite(Number(maxPages)) && Number(maxPages) > 0 ? Math.floor(Number(maxPages)) : 500;
  const allRecords = [];
  const seenMarkers = new Set();
  let continuationMarker = null;

  for (let page = 0; page < pageLimit; page++) {
    const queryEndpoint = `${partition}/database/1/com.apple.photos.cloud/production/shared/records/query?${common}&publicAccessAuthToken=${encodeURIComponent(token)}`;
    const queryRes = await fetchWithTimeout(doFetch, queryEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: {
          recordType: 'CPLAssetAndMasterByAssetDateWithoutHiddenOrDeleted',
          filterBy: [
            {
              fieldName: 'direction',
              comparator: 'EQUALS',
              fieldValue: { value: 'DESCENDING', type: 'STRING' }
            }
          ]
        },
        zoneID,
        resultsLimit: 100,
        ...(continuationMarker ? { continuationMarker } : {})
      })
    });

    if (!queryRes || !queryRes.ok) {
      const status = queryRes ? queryRes.status : 'NO_RESPONSE';
      throw new Error(`Error al consultar registros CloudKit: HTTP ${status} (álbum ${maskICloudToken(cleanAlbumId)}).`);
    }

    const queryJson = await parseJsonSafe(queryRes);
    if (!queryJson || typeof queryJson !== 'object') {
      throw new Error(`Respuesta JSON inválida de iCloud CloudKit query (álbum ${maskICloudToken(cleanAlbumId)}).`);
    }

    if (Array.isArray(queryJson.records)) {
      allRecords.push(...queryJson.records);
    }

    const nextMarker =
      typeof queryJson.continuationMarker === 'string' && queryJson.continuationMarker.trim()
        ? queryJson.continuationMarker.trim()
        : null;

    if (!nextMarker || seenMarkers.has(nextMarker)) {
      break;
    }
    seenMarkers.add(nextMarker);
    continuationMarker = nextMarker;
  }

  return {
    albumName,
    items: parseCloudKitRecords(allRecords)
  };
}

async function resolveOrCreateTripForOwner(supabase, ownerId, requestedTripId) {
  const { data: trips, error } = await supabase
    .from('viaje_trips')
    .select('*')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false });
  if (error) throw error;

  const list = Array.isArray(trips) ? trips : [];
  if (requestedTripId) {
    const found = list.find((t) => t && t.id === requestedTripId);
    if (found) return found;
  } else if (list.length > 0) {
    return list[0];
  }

  const newTripId = requestedTripId || `trip_${crypto.randomUUID()}`;
  const nowIso = new Date().toISOString();
  const newTripRow = {
    id: newTripId,
    owner_id: ownerId,
    title: 'Viaje a Europa',
    subtitle: 'Atlas 3D de Recuerdos',
    settings: { itineraryRanges: [] },
    stop_overrides: {},
    is_public: false,
    updated_at: nowIso
  };

  const { data: inserted, error: insertErr } = await supabase
    .from('viaje_trips')
    .upsert(newTripRow, { onConflict: 'id' })
    .select('*')
    .maybeSingle();

  if (insertErr) throw insertErr;
  return inserted || newTripRow;
}

async function loadAllPhotosForOwner(supabase, ownerId) {
  const allRows = [];
  let from = 0;
  const pageSize = 1000;

  while (true) {
    const { data, error } = await supabase
      .from('viaje_photos')
      .select('id, trip_id, data, thumb_path, full_path, updated_at, deleted_at')
      .eq('owner_id', ownerId)
      .range(from, from + pageSize - 1);

    if (error) throw error;
    const rows = Array.isArray(data) ? data : [];
    allRows.push(...rows);
    if (rows.length < pageSize) break;
    from += pageSize;
  }

  return allRows;
}

async function loadActivePhotosForOwner(supabase, ownerId) {
  const allRows = await loadAllPhotosForOwner(supabase, ownerId);
  const activeRows = [];
  const existingFingerprints = new Set();
  const manualLockedIds = new Set();

  for (let i = 0; i < allRows.length; i++) {
    const row = allRows[i];
    if (row && row.deleted_at) continue;
    activeRows.push(row);
    const pData = row && row.data && typeof row.data === 'object' ? row.data : {};
    if (pData.fingerprint) {
      existingFingerprints.add(pData.fingerprint);
    }
    if (pData.manualLock === true && row.id) {
      manualLockedIds.add(row.id);
    }
  }

  return { rows: activeRows, allRows, existingFingerprints, manualLockedIds };
}

async function processICloudSharedAlbumForTrip({
  supabase,
  bucket,
  tripRow,
  existingRows,
  sharp,
  exifr,
  heicConvert,
  fetchFn,
  geocoder
}) {
  const url = extractICloudUrlFromTrip(tripRow);
  const parsedLink = parseICloudAlbumLink(url);
  if (!parsedLink || (parsedLink.kind === 'legacy' && !ICLOUD_TOKEN_RE.test(parsedLink.albumId))) {
    return {
      processed: 0,
      skippedExisting: 0,
      skippedVideos: 0,
      failed: 0,
      error: url ? 'URL o token de álbum compartido de iCloud inválido.' : 'No hay URL de álbum compartido de iCloud configurada.'
    };
  }

  const ownerId = tripRow && tripRow.owner_id ? String(tripRow.owner_id).trim() : '';
  const tripId = tripRow && tripRow.id ? String(tripRow.id).trim() : '';
  if (!ownerId || !tripId) {
    return {
      processed: 0,
      skippedExisting: 0,
      skippedVideos: 0,
      failed: 0,
      error: 'Falta owner_id o id en tripRow.'
    };
  }

  const rows = Array.isArray(existingRows)
    ? existingRows
    : (supabase ? await loadAllPhotosForOwner(supabase, ownerId) : []);

  const existingGuids = new Set();
  const existingFingerprints = new Set();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const pData = row && row.data && typeof row.data === 'object' ? row.data : {};
    if (pData.icloudPhotoGuid) {
      existingGuids.add(String(pData.icloudPhotoGuid));
    }
    if (!row.deleted_at && pData.fingerprint) {
      existingFingerprints.add(pData.fingerprint);
    }
  }

  const saveTripSyncSummary = async (summaryObj) => {
    if (!supabase || typeof supabase.from !== 'function') return;
    try {
      const syncAt = new Date().toISOString();
      const baseSettings = tripRow.settings && typeof tripRow.settings === 'object' ? tripRow.settings : {};
      const nextSettings = Object.assign({}, baseSettings, {
        icloudLastSyncAt: syncAt,
        icloudLastSyncSummary: Object.assign({}, summaryObj, { syncedAt: syncAt })
      });
      const { error: updErr } = await supabase
        .from('viaje_trips')
        .update({ settings: nextSettings, updated_at: syncAt })
        .eq('id', tripId);
      if (updErr) {
        console.warn(`[icloud] No se pudo actualizar settings de viaje ${tripId}:`, updErr.message || updErr);
      }
    } catch (updCatchErr) {
      console.warn(`[icloud] Error actualizando settings de viaje ${tripId}:`, updCatchErr && updCatchErr.message ? updCatchErr.message : updCatchErr);
    }
  };

  const doFetch = typeof fetchFn === 'function' ? fetchFn : globalThis.fetch;

  let skippedVideos = 0;
  let skippedExisting = 0;
  let streamName = '';
  const pendingItems = [];

  if (parsedLink.kind === 'modern') {
    let modernAlbum;
    try {
      modernAlbum = await fetchICloudModernAlbum(parsedLink.albumId, {
        china: parsedLink.china,
        fetchFn: doFetch
      });
    } catch (err) {
      return {
        processed: 0,
        skippedExisting: 0,
        skippedVideos: 0,
        failed: 0,
        error: err && err.message ? err.message : String(err)
      };
    }

    streamName = modernAlbum.albumName || '';
    const items = Array.isArray(modernAlbum.items) ? modernAlbum.items : [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item !== 'object') continue;
      if (item.isVideo) {
        skippedVideos += 1;
        continue;
      }
      const guid = item.guid ? String(item.guid).trim() : '';
      if (!guid) continue;
      if (existingGuids.has(guid)) {
        skippedExisting += 1;
        continue;
      }
      pendingItems.push({
        guid,
        rawFileName: item.fileName || null,
        fallbackDate: item.capturedAt || null,
        caption: typeof item.caption === 'string' ? item.caption : '',
        getDownloadUrl: () => {
          const bestDeriv = Array.isArray(item.derivatives) ? item.derivatives[0] : null;
          if (!bestDeriv || !bestDeriv.downloadURL) {
            throw new Error(`Sin derivado de imagen válido para photoGuid ${guid}`);
          }
          return bestDeriv.downloadURL;
        }
      });
    }

    if (pendingItems.length === 0) {
      const out = {
        processed: 0,
        skippedExisting,
        skippedVideos,
        failed: 0,
        streamName
      };
      await saveTripSyncSummary(out);
      return out;
    }
  } else {
    const token = parsedLink.albumId;
    let stream;
    try {
      stream = await fetchICloudSharedAlbumStream(token, doFetch);
    } catch (err) {
      return {
        processed: 0,
        skippedExisting: 0,
        skippedVideos: 0,
        failed: 0,
        error: err && err.message ? err.message : String(err)
      };
    }

    streamName = stream.streamName || '';
    const newPhotos = [];

    for (let i = 0; i < stream.photos.length; i++) {
      const p = stream.photos[i];
      if (!p || typeof p !== 'object') continue;
      if (String(p.mediaAssetType || '').toLowerCase() === 'video') {
        skippedVideos += 1;
        continue;
      }
      const guid = p.photoGuid ? String(p.photoGuid).trim() : '';
      if (!guid) continue;
      if (existingGuids.has(guid)) {
        skippedExisting += 1;
        continue;
      }
      newPhotos.push(p);
    }

    if (newPhotos.length === 0) {
      const out = {
        processed: 0,
        skippedExisting,
        skippedVideos,
        failed: 0,
        streamName
      };
      await saveTripSyncSummary(out);
      return out;
    }

    let assetUrlMap;
    try {
      assetUrlMap = await fetchICloudAssetUrls(
        stream.host,
        token,
        newPhotos.map((p) => p.photoGuid),
        doFetch
      );
    } catch (err) {
      return {
        processed: 0,
        skippedExisting,
        skippedVideos,
        failed: newPhotos.length,
        error: err && err.message ? err.message : String(err)
      };
    }

    for (let i = 0; i < newPhotos.length; i++) {
      const p = newPhotos[i];
      const guid = String(p.photoGuid).trim();
      pendingItems.push({
        guid,
        rawFileName: p.fileName || p.originalFileName || null,
        fallbackDate: p.dateCreated || p.batchDateCreated || null,
        caption: typeof p.caption === 'string' ? p.caption : '',
        getDownloadUrl: () => {
          const bestDeriv = pickBestPhotoDerivative(p.derivatives);
          if (!bestDeriv) {
            throw new Error(`Sin derivado de imagen válido para photoGuid ${guid}`);
          }
          const assetUrl = assetUrlMap.get(bestDeriv.checksum);
          if (!assetUrl) {
            throw new Error(`Sin URL de descarga válida para checksum ${bestDeriv.checksum}`);
          }
          return assetUrl;
        }
      });
    }
  }

  const { itineraryRanges, cameraClockOffsets } = extractTripConfig(tripRow);
  const activeGeocoder = geocoder || createOnlineGeocoder();
  const activeBucket = bucket || DEFAULT_BUCKET;

  let processed = 0;
  let failed = 0;

  for (let i = 0; i < pendingItems.length; i++) {
    const item = pendingItems[i];
    const guid = item.guid;
    const uploadedCleanupPaths = [];

    try {
      const assetUrl = item.getDownloadUrl();

      let parsedAssetUrl;
      try {
        parsedAssetUrl = new URL(assetUrl);
      } catch (_urlErr) {
        throw new Error(`URL de descarga inválida para ${guid}`);
      }
      if (parsedAssetUrl.protocol !== 'https:' || !isAllowedAppleAssetHost(parsedAssetUrl.hostname)) {
        throw new Error(`Host de descarga no permitido: ${parsedAssetUrl.hostname}`);
      }

      const dlRes = await fetchWithTimeout(doFetch, assetUrl, undefined, ICLOUD_DOWNLOAD_TIMEOUT_MS);
      if (!dlRes || !dlRes.ok) {
        throw new Error(`Error descargando foto iCloud ${guid}: HTTP ${dlRes ? dlRes.status : 'NO_RESPONSE'}`);
      }

      const arrayBuf = await dlRes.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const rawSize = bytes.byteLength;

      const detectedFmt = ViajeRaw.detectFormatFromBytes(bytes, 'icloud_photo.jpg');
      const ext = (detectedFmt && detectedFmt.ext) || 'jpg';
      const rawName =
        item.rawFileName ||
        `icloud_${guid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20)}.${ext}`;
      const cleanName = normalizeInboxFileName(rawName, ownerId) || `icloud_${guid.slice(0, 12)}.${ext}`;

      const metaInfo = await extractPhotoMetadata(bytes, cleanName, exifr);
      const fallbackDate = item.fallbackDate || null;

      const prePhoto = buildPhotoObjectFromMeta({
        fileName: cleanName,
        fileSize: rawSize,
        formatInfo: metaInfo.formatInfo,
        exif: metaInfo.mergedExif,
        filenameHints: metaInfo.filenameHints,
        cameraClockOffsets,
        fallbackTakenAt: fallbackDate,
        fallbackDateSource: 'icloud_metadata'
      });

      if (existingFingerprints.has(prePhoto.fingerprint)) {
        skippedExisting += 1;
        existingGuids.add(guid);
        continue;
      }

      const rendered = await decodeAndResizeImage(bytes, metaInfo, sharp, heicConvert);

      let geocodeResult = null;
      const rawLat = metaInfo.mergedExif.latitude !== undefined ? metaInfo.mergedExif.latitude : metaInfo.mergedExif.lat;
      const rawLng = metaInfo.mergedExif.longitude !== undefined ? metaInfo.mergedExif.longitude : metaInfo.mergedExif.lng;
      const numLat = rawLat != null && rawLat !== '' ? Number(rawLat) : null;
      const numLng = rawLng != null && rawLng !== '' ? Number(rawLng) : null;

      if (ViajeEngine.hasValidCoords(numLat, numLng)) {
        geocodeResult = await activeGeocoder.reverseGeocode(numLat, numLng);
      }

      const photoId = generatePhotoId();
      const thumbPath = `${ownerId}/${photoId}_thumb.webp`;
      const fullPath = `${ownerId}/${photoId}_full.webp`;

      const photo = buildPhotoObjectFromMeta({
        id: photoId,
        tripId,
        ownerId,
        fileName: cleanName,
        fileSize: rawSize,
        mimeType: metaInfo.formatInfo && metaInfo.formatInfo.mime,
        formatInfo: metaInfo.formatInfo,
        width: rendered.width,
        height: rendered.height,
        exif: metaInfo.mergedExif,
        filenameHints: metaInfo.filenameHints,
        cameraClockOffsets,
        itineraryRanges,
        geocodeResult,
        visualSignature: rendered.visualSignature,
        fallbackTakenAt: fallbackDate,
        fallbackDateSource: 'icloud_metadata',
        caption: item.caption,
        icloudPhotoGuid: guid,
        source: 'icloud_shared_album',
        thumbPath,
        fullPath
      });

      const { error: upThumbErr } = await supabase.storage.from(activeBucket).upload(thumbPath, rendered.thumbBuffer, {
        contentType: 'image/webp',
        upsert: true
      });
      if (upThumbErr) throw upThumbErr;
      uploadedCleanupPaths.push(thumbPath);

      const { error: upFullErr } = await supabase.storage.from(activeBucket).upload(fullPath, rendered.fullBuffer, {
        contentType: 'image/webp',
        upsert: true
      });
      if (upFullErr) throw upFullErr;
      uploadedCleanupPaths.push(fullPath);

      const photoRow = {
        id: photo.id,
        trip_id: tripId,
        owner_id: ownerId,
        data: photo,
        thumb_path: thumbPath,
        full_path: fullPath,
        updated_at: photo.updatedAt,
        deleted_at: null
      };

      const { error: upsertErr } = await supabase
        .from('viaje_photos')
        .upsert(photoRow, { onConflict: 'id' });
      if (upsertErr) throw upsertErr;
      uploadedCleanupPaths.length = 0;

      existingGuids.add(guid);
      existingFingerprints.add(photo.fingerprint);
      if (Array.isArray(existingRows)) {
        existingRows.push(photoRow);
      }
      processed += 1;
    } catch (err) {
      if (uploadedCleanupPaths.length > 0) {
        try {
          const storageRef = supabase && supabase.storage ? supabase.storage.from(activeBucket) : null;
          if (storageRef && typeof storageRef.remove === 'function') {
            const rmRes = await storageRef.remove(uploadedCleanupPaths);
            if (rmRes && rmRes.error) {
              console.warn(`[icloud] No se pudieron limpiar WebPs huérfanos (${uploadedCleanupPaths.join(', ')}):`, rmRes.error.message || rmRes.error);
            }
          }
        } catch (cleanupErr) {
          console.warn('[icloud] Error limpiando WebPs huérfanos:', cleanupErr && cleanupErr.message ? cleanupErr.message : cleanupErr);
        }
      }
      console.error(`[icloud] Error procesando foto ${guid} (trip ${tripId}):`, err && err.message ? err.message : err);
      failed += 1;
    }
  }

  const out = {
    processed,
    skippedExisting,
    skippedVideos,
    failed,
    streamName
  };

  if (failed === 0) {
    await saveTripSyncSummary(out);
  }

  return out;
}

async function runSupabaseMode(args) {
  const supabaseUrl = String(process.env.SUPABASE_URL || '').trim();
  const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = String(args.bucket || process.env.STORAGE_BUCKET || DEFAULT_BUCKET).trim() || DEFAULT_BUCKET;
  const envOwnerId = String(args.ownerId || process.env.TRIP_OWNER_ID || '').trim();
  const envTripId = String(args.tripId || process.env.TRIP_ID || '').trim();

  const missing = [];
  if (!supabaseUrl) missing.push('SUPABASE_URL');
  if (!serviceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');

  if (missing.length > 0) {
    const msg = `Faltan secrets/variables requeridas para modo Supabase: ${missing.join(', ')}.`;
    if (args.allowMissingEnv) {
      console.log(JSON.stringify({ mode: 'supabase', skipped: true, reason: 'missing_env', missing, message: msg }, null, 2));
      return { mode: 'supabase', skipped: true, reason: 'missing_env', missing };
    }
    console.error(msg);
    process.exitCode = 1;
    return { mode: 'supabase', error: true, reason: 'missing_env', missing };
  }

  const supabaseMod = tryRequire('@supabase/supabase-js');
  if (!supabaseMod || typeof supabaseMod.createClient !== 'function') {
    throw new Error('Dependencia @supabase/supabase-js no instalada. Ejecuta `npm install` dentro de scripts/.');
  }

  const exifr = tryRequire('exifr');
  const sharp = args.noSharp ? null : tryRequire('sharp');
  const heicConvert = tryRequire('heic-convert');

  if (!sharp) {
    throw new Error('Dependencia `sharp` requerida para generar thumb.webp y full.webp en modo Supabase.');
  }

  const supabase = supabaseMod.createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });

  const geocoder = createOnlineGeocoder();
  const ownerIds = envOwnerId ? [envOwnerId] : await listSubfoldersInInbox(supabase, bucket);

  const summary = {
    mode: 'supabase',
    bucket,
    processed: 0,
    skippedDuplicates: 0,
    failed: 0,
    deletedInbox: 0,
    skippedUnsupported: 0,
    owners: [],
    icloud: {
      albumsChecked: 0,
      processed: 0,
      skippedExisting: 0,
      skippedVideos: 0,
      failed: 0
    }
  };

  const allPhotosByOwner = new Map();

  for (let oIdx = 0; oIdx < ownerIds.length; oIdx++) {
    const ownerId = ownerIds[oIdx];
    const inboxPrefix = `inbox/${ownerId}`;
    const files = await listStorageFilesRecursive(supabase, bucket, inboxPrefix);

    const ownerSummary = {
      ownerId,
      tripId: null,
      inboxFiles: files.length,
      processed: 0,
      skippedDuplicates: 0,
      failed: 0,
      deletedInbox: 0,
      skippedUnsupported: 0
    };

    if (files.length === 0) {
      summary.owners.push(ownerSummary);
      continue;
    }

    const tripRow = await resolveOrCreateTripForOwner(supabase, ownerId, envTripId || null);
    const activeTripId = tripRow.id;
    ownerSummary.tripId = activeTripId;

    const { itineraryRanges, cameraClockOffsets } = extractTripConfig(tripRow);
    const { allRows, existingFingerprints } = await loadActivePhotosForOwner(supabase, ownerId);
    allPhotosByOwner.set(ownerId, allRows);

    for (let fIdx = 0; fIdx < files.length; fIdx++) {
      const fileItem = files[fIdx];
      const storagePath = fileItem.fullPath;

      if (!isSupportedImageFile(fileItem.name)) {
        console.log(`[inbox] Saltando archivo no soportado: ${storagePath}`);
        ownerSummary.skippedUnsupported += 1;
        summary.skippedUnsupported += 1;
        continue;
      }

      const uploadedCleanupPaths = [];
      try {
        // 1. Descargar buffer desde inbox/<owner_id>/...
        const { data: blobData, error: dlErr } = await supabase.storage.from(bucket).download(storagePath);
        if (dlErr || !blobData) {
          throw dlErr || new Error(`No se pudo descargar ${storagePath}`);
        }
        const arrayBuf = await blobData.arrayBuffer();
        const bytes = new Uint8Array(arrayBuf);
        const rawSize = bytes.byteLength;
        const cleanName = normalizeInboxFileName(storagePath, ownerId);

        // 2. Detectar formato, extraer preview JPEG si es RAW y parsear EXIF/XMP/hints
        const metaInfo = await extractPhotoMetadata(bytes, cleanName, exifr);

        // Calcular rawTakenAt preliminar + fingerprint exacto para deduplicar ANTES de comprimir
        const prePhoto = buildPhotoObjectFromMeta({
          fileName: cleanName,
          fileSize: rawSize,
          formatInfo: metaInfo.formatInfo,
          exif: metaInfo.mergedExif,
          filenameHints: metaInfo.filenameHints,
          cameraClockOffsets,
          lastModified: fileItem.updatedAt
        });

        if (existingFingerprints.has(prePhoto.fingerprint)) {
          // Duplicado ya existente en viaje_photos: omitir procesamiento y limpiar inbox/
          const { error: rmDupErr } = await supabase.storage.from(bucket).remove([storagePath]);
          if (rmDupErr) {
            console.warn(`[inbox] Duplicado omitido pero no se pudo borrar ${storagePath}:`, rmDupErr.message);
          } else {
            ownerSummary.deletedInbox += 1;
            summary.deletedInbox += 1;
          }
          ownerSummary.skippedDuplicates += 1;
          summary.skippedDuplicates += 1;
          continue;
        }

        // 3. Decodificar y generar thumb.webp (360px) y full.webp (1600px)
        const rendered = await decodeAndResizeImage(bytes, metaInfo, sharp, heicConvert);

        // 4. Resolver ciudad (GPS -> Nominatim zoom=10 -> BigDataCloud -> local; si no, itineraryRanges -> pending)
        let geocodeResult = null;
        const rawLat = metaInfo.mergedExif.latitude !== undefined ? metaInfo.mergedExif.latitude : metaInfo.mergedExif.lat;
        const rawLng = metaInfo.mergedExif.longitude !== undefined ? metaInfo.mergedExif.longitude : metaInfo.mergedExif.lng;
        const numLat = rawLat != null && rawLat !== '' ? Number(rawLat) : null;
        const numLng = rawLng != null && rawLng !== '' ? Number(rawLng) : null;

        if (ViajeEngine.hasValidCoords(numLat, numLng)) {
          geocodeResult = await geocoder.reverseGeocode(numLat, numLng);
        }

        // Deduplicación de fotos existentes (incluidas manualLock) ya realizada por fingerprint arriba.
        const photoId = generatePhotoId();

        const thumbPath = `${ownerId}/${photoId}_thumb.webp`;
        const fullPath = `${ownerId}/${photoId}_full.webp`;

        const photo = buildPhotoObjectFromMeta({
          id: photoId,
          tripId: activeTripId,
          ownerId,
          fileName: cleanName,
          fileSize: rawSize,
          mimeType: metaInfo.formatInfo && metaInfo.formatInfo.mime,
          formatInfo: metaInfo.formatInfo,
          width: rendered.width,
          height: rendered.height,
          exif: metaInfo.mergedExif,
          filenameHints: metaInfo.filenameHints,
          cameraClockOffsets,
          itineraryRanges,
          geocodeResult,
          visualSignature: rendered.visualSignature,
          lastModified: fileItem.updatedAt,
          thumbPath,
          fullPath
        });

        // 5. Subir WebPs al bucket trip-photos
        const { error: upThumbErr } = await supabase.storage.from(bucket).upload(thumbPath, rendered.thumbBuffer, {
          contentType: 'image/webp',
          upsert: true
        });
        if (upThumbErr) throw upThumbErr;
        uploadedCleanupPaths.push(thumbPath);

        const { error: upFullErr } = await supabase.storage.from(bucket).upload(fullPath, rendered.fullBuffer, {
          contentType: 'image/webp',
          upsert: true
        });
        if (upFullErr) throw upFullErr;
        uploadedCleanupPaths.push(fullPath);

        // 6. Upsert en tabla aislada public.viaje_photos
        const photoRow = {
          id: photo.id,
          trip_id: activeTripId,
          owner_id: ownerId,
          data: photo,
          thumb_path: thumbPath,
          full_path: fullPath,
          updated_at: photo.updatedAt,
          deleted_at: null
        };

        const { error: upsertErr } = await supabase
          .from('viaje_photos')
          .upsert(photoRow, { onConflict: 'id' });
        if (upsertErr) throw upsertErr;
        uploadedCleanupPaths.length = 0;

        existingFingerprints.add(photo.fingerprint);
        allRows.push(photoRow);
        ownerSummary.processed += 1;
        summary.processed += 1;

        // 7. Eliminar el archivo crudo de inbox/<owner_id>/... tras confirmar upsert
        const { error: delErr } = await supabase.storage.from(bucket).remove([storagePath]);
        if (delErr) {
          console.warn(`[inbox] Procesada ${photo.id} pero no se pudo borrar ${storagePath}:`, delErr.message);
        } else {
          ownerSummary.deletedInbox += 1;
          summary.deletedInbox += 1;
        }
      } catch (err) {
        if (uploadedCleanupPaths.length > 0) {
          try {
            const storageRef = supabase && supabase.storage ? supabase.storage.from(bucket) : null;
            if (storageRef && typeof storageRef.remove === 'function') {
              const rmRes = await storageRef.remove(uploadedCleanupPaths);
              if (rmRes && rmRes.error) {
                console.warn(`[inbox] No se pudieron limpiar WebPs huérfanos (${uploadedCleanupPaths.join(', ')}):`, rmRes.error.message || rmRes.error);
              }
            }
          } catch (cleanupErr) {
            console.warn('[inbox] Error limpiando WebPs huérfanos:', cleanupErr && cleanupErr.message ? cleanupErr.message : cleanupErr);
          }
        }
        console.error(`[inbox] Error procesando ${storagePath}:`, err && err.message ? err.message : err);
        ownerSummary.failed += 1;
        summary.failed += 1;
      }
    }

    summary.owners.push(ownerSummary);
  }

  // Sincronización de Álbumes Compartidos de iCloud configurados en viaje_trips
  try {
    let tripsQuery = supabase.from('viaje_trips').select('*').order('updated_at', { ascending: false });
    if (envOwnerId) {
      tripsQuery = tripsQuery.eq('owner_id', envOwnerId);
    }
    if (envTripId) {
      tripsQuery = tripsQuery.eq('id', envTripId);
    }

    const { data: tripRows, error: tripsErr } = await tripsQuery;
    if (tripsErr) throw tripsErr;

    const envICloudUrl = String(process.env.ICLOUD_SHARED_ALBUM_URL || '').trim();
    const listTrips = Array.isArray(tripRows) ? tripRows : [];
    const icloudTrips = listTrips.filter((row) => {
      if (!row || typeof row !== 'object') return false;
      const cfg = extractTripConfig(row);
      if (cfg.icloudSharedAlbumUrl) return true;
      if (envICloudUrl && (envOwnerId || envTripId || listTrips.length === 1)) return true;
      return false;
    });

    if (icloudTrips.length === 0 && envICloudUrl && envOwnerId) {
      const createdTrip = await resolveOrCreateTripForOwner(supabase, envOwnerId, envTripId || null);
      if (createdTrip) {
        icloudTrips.push(createdTrip);
      }
    }

    for (let tIdx = 0; tIdx < icloudTrips.length; tIdx++) {
      const tripRow = icloudTrips[tIdx];
      const ownerId = tripRow && tripRow.owner_id ? String(tripRow.owner_id).trim() : '';
      if (!ownerId) continue;

      let existingRows = allPhotosByOwner.get(ownerId);
      if (!existingRows) {
        existingRows = await loadAllPhotosForOwner(supabase, ownerId);
        allPhotosByOwner.set(ownerId, existingRows);
      }

      summary.icloud.albumsChecked += 1;
      const albumRes = await processICloudSharedAlbumForTrip({
        supabase,
        bucket,
        tripRow,
        existingRows,
        sharp,
        exifr,
        heicConvert,
        geocoder
      });

      summary.icloud.processed += albumRes.processed || 0;
      summary.icloud.skippedExisting += albumRes.skippedExisting || 0;
      summary.icloud.skippedVideos += albumRes.skippedVideos || 0;
      summary.icloud.failed += albumRes.failed || 0;

      if (albumRes.error) {
        console.warn(`[icloud] Aviso en viaje ${tripRow.id}: ${albumRes.error}`);
      }
    }
  } catch (icloudErr) {
    console.error('[icloud] Error consultando álbumes compartidos:', icloudErr && icloudErr.message ? icloudErr.message : icloudErr);
  }

  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

const processSupabaseInbox = runSupabaseMode;

// ---------------------------------------------------------------------------
// Mode 2: Local / --dry-run
// ---------------------------------------------------------------------------

function walkDirectoryFiles(rootDir) {
  const results = [];
  const skipDirs = new Set(['.git', 'node_modules', '.github']);
  const stack = [rootDir];

  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch (err) {
      console.warn(`[local] No se pudo leer directorio ${cur}:`, err && err.message ? err.message : err);
      continue;
    }
    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      if (!ent || !ent.name || ent.name.startsWith('.')) continue;
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        if (!skipDirs.has(ent.name)) {
          stack.push(full);
        }
      } else if (ent.isFile()) {
        results.push(full);
      }
    }
  }

  results.sort();
  return results;
}

async function processLocalDirectory(args) {
  const targetDir = path.resolve(args.dir || '.');
  if (!fs.existsSync(targetDir)) {
    throw new Error(`Directorio no encontrado: ${targetDir}`);
  }

  const exifr = tryRequire('exifr');
  const sharp = args.noSharp ? null : tryRequire('sharp');
  const heicConvert = tryRequire('heic-convert');

  const allFiles = walkDirectoryFiles(targetDir);
  const imageFiles = allFiles.filter((f) => isSupportedImageFile(f));

  const seenFingerprints = new Set();
  const items = [];
  const summary = {
    mode: 'dry-run',
    dir: targetDir,
    sharpEnabled: Boolean(sharp),
    exifrEnabled: Boolean(exifr),
    totalFilesScanned: allFiles.length,
    supportedImages: imageFiles.length,
    processed: 0,
    skippedDuplicates: 0,
    failed: 0,
    items
  };

  for (let i = 0; i < imageFiles.length; i++) {
    const filePath = imageFiles[i];
    const relPath = path.relative(targetDir, filePath);
    try {
      const stat = fs.statSync(filePath);
      const rawBuffer = fs.readFileSync(filePath);
      const bytes = new Uint8Array(rawBuffer.buffer, rawBuffer.byteOffset, rawBuffer.byteLength);
      const cleanName = normalizeInboxFileName(path.basename(filePath));

      const metaInfo = await extractPhotoMetadata(bytes, cleanName, exifr);

      let width = null;
      let height = null;
      let thumbBytes = null;
      let fullBytes = null;
      let visualSignature = null;

      if (sharp) {
        const rendered = await decodeAndResizeImage(bytes, metaInfo, sharp, heicConvert);
        width = rendered.width;
        height = rendered.height;
        thumbBytes = rendered.thumbBuffer.length;
        fullBytes = rendered.fullBuffer.length;
        visualSignature = rendered.visualSignature;
      }

      const photo = buildPhotoObjectFromMeta({
        fileName: cleanName,
        fileSize: bytes.byteLength,
        mimeType: metaInfo.formatInfo && metaInfo.formatInfo.mime,
        formatInfo: metaInfo.formatInfo,
        width,
        height,
        exif: metaInfo.mergedExif,
        filenameHints: metaInfo.filenameHints,
        lastModified: stat.mtimeMs,
        visualSignature
      });

      if (seenFingerprints.has(photo.fingerprint)) {
        summary.skippedDuplicates += 1;
        items.push({
          file: relPath,
          duplicate: true,
          fingerprint: photo.fingerprint
        });
        continue;
      }
      seenFingerprints.add(photo.fingerprint);

      summary.processed += 1;
      items.push({
        file: relPath,
        format: photo.format,
        isRaw: photo.isRaw,
        takenAt: photo.takenAt,
        dateSource: photo.dateSource,
        camera: photo.camera || null,
        lat: photo.lat,
        lng: photo.lng,
        city: photo.placeName || null,
        country: photo.country || null,
        locationSource: photo.locationSource,
        fingerprint: photo.fingerprint,
        width: photo.width,
        height: photo.height,
        thumbBytes,
        fullBytes
      });
    } catch (err) {
      summary.failed += 1;
      items.push({
        file: relPath,
        error: err && err.message ? err.message : String(err)
      });
    }
  }

  console.log(JSON.stringify(summary, null, 2));
  return summary;
}

// ---------------------------------------------------------------------------
// Main Entrypoint
// ---------------------------------------------------------------------------

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.dryRun || args.dir) {
    await processLocalDirectory(args);
    return;
  }
  await runSupabaseMode(args);
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[cloud-worker] Fatal error:', err && err.stack ? err.stack : err);
    process.exitCode = 1;
  });
}

module.exports = {
  parseArgs,
  isSupportedImageFile,
  buildPhotoObjectFromMeta,
  normalizeInboxFileName,
  stripInboxPrefix,
  parseICloudAlbumLink,
  extractICloudAlbumToken,
  isAllowedCloudKitHost,
  isAllowedAppleHost,
  isAllowedAppleAssetHost,
  pickBestPhotoDerivative,
  parseCloudKitRecords,
  fetchICloudModernAlbum,
  fetchICloudSharedAlbumStream,
  fetchICloudAssetUrls,
  extractICloudUrlFromTrip,
  extractTripConfig,
  loadAllPhotosForOwner,
  processICloudSharedAlbumForTrip,
  runSupabaseMode,
  processSupabaseInbox
};

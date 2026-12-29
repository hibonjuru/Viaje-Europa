(function (global) {
  'use strict';

  const ViajeGeo =
    global.ViajeGeo ||
    (typeof require === 'function' ? require('./geo-data.js') : null);

  const TRANSPORT_MODES = {
    car: { label: 'Auto' },
    bus: { label: 'Bus' },
    train: { label: 'Tren' },
    flight: { label: 'Avión' },
    local: { label: 'Local' }
  };

  function inferTransportMode(km) {
    const d = Number(km);
    if (!Number.isFinite(d) || d < 30) return 'local';
    if (d < 140) return 'car';
    if (d < 360) return 'bus';
    if (d < 900) return 'train';
    return 'flight';
  }

  function normalizeStr(v) {
    if (ViajeGeo && typeof ViajeGeo.normalizeText === 'function') {
      return ViajeGeo.normalizeText(v);
    }
    return String(v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function slugify(v) {
    return normalizeStr(v)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'parada';
  }

  function normalizePlaceLockKey(name) {
    return normalizeStr(name);
  }

  function matchStopLock(stop, stopLocks) {
    if (!stop || !Array.isArray(stopLocks) || stopLocks.length === 0) return null;
    if (stop.key) {
      for (let i = 0; i < stopLocks.length; i++) {
        const lock = stopLocks[i];
        if (!lock || typeof lock !== 'object') continue;
        if (lock.stopKey && stop.key === lock.stopKey) {
          return lock;
        }
      }
    }
    const stopPlaceKey = normalizePlaceLockKey(stop.placeName || stop.title);
    if (stopPlaceKey) {
      for (let i = 0; i < stopLocks.length; i++) {
        const lock = stopLocks[i];
        if (!lock || typeof lock !== 'object') continue;
        const lockPlaceKey = normalizePlaceLockKey(lock.placeNorm || lock.displayTitle);
        if (lockPlaceKey && lockPlaceKey === stopPlaceKey) {
          return lock;
        }
      }
    }
    return null;
  }

  function normalizeLegKeyPart(v) {
    return slugify(v);
  }

  function buildStableLegKey(fromPlaceName, toPlaceName) {
    return `leg:${normalizeLegKeyPart(fromPlaceName)}->${normalizeLegKeyPart(toPlaceName)}`;
  }

  function parseDateMs(value) {
    if (value == null || value === '') return NaN;
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    if (value instanceof Date) return value.getTime();

    const str = String(value).trim();
    if (!str) return NaN;

    // If no explicit timezone is present, parse as UTC wall-clock so DST never skews delta calculations
    const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
    if (!hasTz) {
      const m = str.match(
        /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/
      );
      if (m) {
        const year = Number(m[1]);
        const month = Number(m[2]) - 1;
        const day = Number(m[3]);
        const hour = Number(m[4] || 0);
        const min = Number(m[5] || 0);
        const sec = Number(m[6] || 0);
        const ms = Number((m[7] || '0').padEnd(3, '0'));
        return Date.UTC(year, month, day, hour, min, sec, ms);
      }
    }

    const parsed = Date.parse(str);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function buildPhotoFingerprint(fileName, sizeBytes, rawTakenAt) {
    const cleanName = String(fileName || '')
      .split(/[\\/]/)
      .pop()
      .trim()
      .toLowerCase();
    const cleanSize = Number.isFinite(Number(sizeBytes)) ? Math.max(0, Math.round(Number(sizeBytes))) : 0;
    const cleanDate = rawTakenAt ? String(rawTakenAt).trim() : '';
    return `${cleanName}::${cleanSize}::${cleanDate}`;
  }

  function computeClockDeltaMs(cameraDateStr, realDateStr) {
    const camMs = parseDateMs(cameraDateStr);
    const realMs = parseDateMs(realDateStr);
    if (!Number.isFinite(camMs) || !Number.isFinite(realMs)) return 0;
    return realMs - camMs;
  }

  function formatDeltaHuman(deltaMs) {
    const ms = Number(deltaMs);
    if (!Number.isFinite(ms) || ms === 0) return '0 min';

    const sign = ms < 0 ? '−' : '+';
    const totalMinutes = Math.round(Math.abs(ms) / 60000);
    if (totalMinutes === 0) return '0 min';

    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const mins = totalMinutes % 60;

    if (days > 0) {
      return `${sign}${days} ${days === 1 ? 'día' : 'días'}, ${hours} h, ${mins} min`;
    }
    if (hours > 0) {
      return `${sign}${hours} h, ${mins} min`;
    }
    return `${sign}${mins} min`;
  }

  const FUTURE_CLOCK_THRESHOLD_MS = 8 * 3600 * 1000;

  function isSuspiciousFutureDate(isoDate, nowMs) {
    const refNow = nowMs === undefined ? Date.now() : Number(nowMs);
    const targetMs = parseDateMs(isoDate);
    if (!Number.isFinite(targetMs) || !Number.isFinite(refNow)) return false;
    return targetMs > refNow + FUTURE_CLOCK_THRESHOLD_MS;
  }

  function shouldShiftPhotoByClockOffset(photo, deltaMs, opts) {
    const shift = Number(deltaMs) || 0;
    if (!shift || !Number.isFinite(shift) || Math.abs(shift) < 60000) return false;
    const raw = (photo && (photo.rawTakenAt || photo.takenAt)) || '';
    const dateSource = (photo && photo.dateSource) || 'exif';
    if (dateSource !== 'exif') return false;
    const rawMs = parseDateMs(raw);
    if (!Number.isFinite(rawMs)) return false;
    const refNow = opts && Number.isFinite(opts.nowMs) ? Number(opts.nowMs) : Date.now();
    // Desfase negativo grande (< -24h): SOLO fotos cuya fecha EXIF original está en el futuro (> presente + 8h)
    if (shift < -86400000) {
      return isSuspiciousFutureDate(raw, refNow);
    }
    // Desfase positivo grande (> +30 días): SOLO fotos atrasadas > 30 días
    if (shift > 86400000 * 30) {
      return rawMs < refNow - 86400000 * 30;
    }
    return true;
  }

  function getPhotoCameraName(photo) {
    if (!photo) return 'Cámara desconocida';
    return (
      photo.camera ||
      photo.cameraName ||
      (photo.exif && photo.exif.camera) ||
      'Cámara desconocida'
    );
  }

  function shiftIsoPreservingLocalFormat(isoOrRaw, deltaMs) {
    const baseMs = parseDateMs(isoOrRaw);
    if (!Number.isFinite(baseMs)) return isoOrRaw || '';
    const shifted = new Date(baseMs + deltaMs);
    const str = String(isoOrRaw || '').trim();
    const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
    if (!hasTz && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str)) {
      return shifted.toISOString().slice(0, 19);
    }
    return shifted.toISOString();
  }

  function applyClockOffsetToPhotos(photos, cameraName, deltaMs, opts) {
    const list = Array.isArray(photos) ? photos : [];
    const shift = Number(deltaMs) || 0;
    const onlyOutOfRange = !(opts && opts.onlyOutOfRange === false);
    let updatedCount = 0;
    let skippedCount = 0;

    const updated = list.map((p) => {
      if (!p) return p;
      const matches =
        cameraName === '__ALL__' || getPhotoCameraName(p) === cameraName;
      if (!matches) return p;

      if (onlyOutOfRange && !shouldShiftPhotoByClockOffset(p, shift, opts)) {
        skippedCount += 1;
        return p;
      }

      const rawTakenAt = p.rawTakenAt || p.takenAt || '';
      const newTakenAt = shiftIsoPreservingLocalFormat(rawTakenAt, shift);
      updatedCount += 1;
      return Object.assign({}, p, {
        rawTakenAt,
        takenAt: newTakenAt,
        timeShiftMs: shift
      });
    });

    return {
      photos: updated,
      count: updatedCount,
      updatedCount,
      skippedCount
    };
  }

  function revertClockOffsetForCamera(photos, cameraName) {
    const list = Array.isArray(photos) ? photos : [];
    let updatedCount = 0;

    const updated = list.map((p) => {
      if (!p) return p;
      const matches =
        cameraName === '__ALL__' || getPhotoCameraName(p) === cameraName;
      if (!matches) return p;

      const restored = p.rawTakenAt || p.takenAt || '';
      updatedCount += 1;
      return Object.assign({}, p, {
        takenAt: restored,
        timeShiftMs: 0
      });
    });

    return {
      photos: updated,
      count: updatedCount,
      updatedCount
    };
  }

  function hasValidCoords(latOrItem, lng) {
    let rawLat;
    let rawLng;
    if (latOrItem && typeof latOrItem === 'object' && lng === undefined) {
      rawLat = latOrItem.lat;
      rawLng = latOrItem.lng;
    } else {
      rawLat = latOrItem;
      rawLng = lng;
    }
    if (
      rawLat === null ||
      rawLat === undefined ||
      rawLat === '' ||
      rawLng === null ||
      rawLng === undefined ||
      rawLng === '' ||
      typeof rawLat === 'boolean' ||
      typeof rawLng === 'boolean'
    ) {
      return false;
    }
    const nLat = Number(rawLat);
    const nLng = Number(rawLng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return false;
    if (Math.abs(nLat) > 90 || Math.abs(nLng) > 180) return false;
    if (Math.abs(nLat) < 0.0001 && Math.abs(nLng) < 0.0001) return false;
    return true;
  }

  function resolvePlaceMetadata(lat, lng, candidate) {
    const rawPlaceFromCand = candidate && (candidate.placeName || candidate.city)
      ? String(candidate.placeName || candidate.city).trim()
      : '';
    const rawSubFromCand = candidate && candidate.subPlace ? String(candidate.subPlace).trim() : '';

    const normalizedCand =
      ViajeGeo && typeof ViajeGeo.normalizePlaceResult === 'function' && (rawPlaceFromCand || rawSubFromCand)
        ? ViajeGeo.normalizePlaceResult({
            placeName: rawPlaceFromCand,
            subPlace: rawSubFromCand,
            region: candidate && candidate.region,
            country: candidate && candidate.country,
            countryCode: candidate && candidate.countryCode,
            code: candidate && candidate.code,
            flag: candidate && candidate.flag
          })
        : null;

    const placeFromCand = normalizedCand ? normalizedCand.placeName : rawPlaceFromCand;
    const subPlaceFromCand = normalizedCand ? normalizedCand.subPlace : rawSubFromCand;
    const knownByName = placeFromCand && ViajeGeo ? ViajeGeo.findCityByName(placeFromCand) : null;
    const nearest = ViajeGeo ? ViajeGeo.findNearestCity(lat, lng, 85) : null;
    const cityRef = knownByName || (nearest ? nearest.city : null);

    const placeName =
      placeFromCand || (cityRef ? cityRef.name : ViajeGeo ? ViajeGeo.formatDMS(lat, lng) : 'Ubicación');
    let subPlace = subPlaceFromCand;
    if (subPlace && normalizeStr(subPlace) === normalizeStr(placeName)) {
      subPlace = '';
    }
    const region = (normalizedCand && normalizedCand.region) || (candidate && candidate.region) || (cityRef ? cityRef.region : '');
    const country = (normalizedCand && normalizedCand.country) || (candidate && candidate.country) || (cityRef ? cityRef.country : '');
    const countryCode = (normalizedCand && normalizedCand.countryCode) || (candidate && candidate.countryCode) || (cityRef ? cityRef.countryCode : '');
    const code =
      (normalizedCand && normalizedCand.code) ||
      (candidate && candidate.code) ||
      (cityRef ? cityRef.code : normalizeStr(placeName).replace(/[^a-z]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X'));
    const flag =
      (normalizedCand && normalizedCand.flag) ||
      (candidate && candidate.flag) ||
      (cityRef ? cityRef.flag : ViajeGeo && countryCode ? ViajeGeo.countryCodeToFlag(countryCode) : '');

    return { placeName, subPlace, region, country, countryCode, code, flag };
  }

  function isHighTrustLocationSource(photo) {
    if (!photo) return false;
    return photo.locationSource === 'exif' || photo.locationSource === 'itinerary_range';
  }

  function isManualLocationSource(source) {
    const s = String(source || '').trim().toLowerCase();
    return s === 'manual' || s === 'manual_map' || s === 'manual_search' || s === 'manual_chip';
  }

  const TIME_WINDOW_HOURS = {
    '1h': 1,
    '2h': 2,
    '4h': 4
  };

  function getWallDateDayKey(photo) {
    if (!photo) return '';
    const raw = photo.takenAt || photo.rawTakenAt;
    if (typeof raw === 'string') {
      const dayPart = raw.trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dayPart)) return dayPart;
    }
    const ms = parseDateMs(raw);
    return Number.isFinite(ms) ? msToWallIso(ms).slice(0, 10) : '';
  }

  function selectPhotosInTimeWindow(photos, anchorPhoto, mode) {
    if (!anchorPhoto) return [];
    const anchorMs = parseDateMs(anchorPhoto.takenAt || anchorPhoto.rawTakenAt);
    if (mode === 'single' || !Number.isFinite(anchorMs)) {
      return [anchorPhoto];
    }

    const list = Array.isArray(photos) ? photos : [];
    const selected = [];

    if (mode === 'day') {
      const anchorDay = getWallDateDayKey(anchorPhoto);
      if (!anchorDay) return [anchorPhoto];
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p || p.deletedAt) continue;
        const pDay = getWallDateDayKey(p);
        if (pDay && pDay === anchorDay) {
          selected.push(p);
        }
      }
    } else if (Object.prototype.hasOwnProperty.call(TIME_WINDOW_HOURS, mode)) {
      const windowMs = TIME_WINDOW_HOURS[mode] * 3600 * 1000;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p || p.deletedAt) continue;
        const pMs = parseDateMs(p.takenAt || p.rawTakenAt);
        if (!Number.isFinite(pMs)) continue;
        if (Math.abs(pMs - anchorMs) <= windowMs) {
          selected.push(p);
        }
      }
    } else {
      return [anchorPhoto];
    }

    const anchorId = anchorPhoto.id != null && anchorPhoto.id !== '' ? String(anchorPhoto.id) : null;
    const hasAnchor = selected.some(
      (p) => p === anchorPhoto || (anchorId !== null && p && p.id != null && String(p.id) === anchorId)
    );
    if (!hasAnchor) {
      selected.push(anchorPhoto);
    }

    selected.sort((a, b) => {
      const aMs = parseDateMs(a.takenAt || a.rawTakenAt);
      const bMs = parseDateMs(b.takenAt || b.rawTakenAt);
      const aValid = Number.isFinite(aMs);
      const bValid = Number.isFinite(bMs);
      if (aValid && bValid && aMs !== bMs) return aMs - bMs;
      if (aValid !== bValid) return aValid ? -1 : 1;
      return 0;
    });

    return selected;
  }

  function suggestLocationFromNeighbors(photo, locatedPhotos, options) {
    if (!photo) return null;
    const targetMs = parseDateMs(photo.takenAt || photo.rawTakenAt);
    if (!Number.isFinite(targetMs)) return null;

    const maxHours = options && options.maxHours !== undefined ? Number(options.maxHours) : 6;
    const maxMs = Math.max(0.25, maxHours) * 3600 * 1000;

    const pool = (Array.isArray(locatedPhotos) ? locatedPhotos : []).filter((p) => {
      if (!p || p.deletedAt) return false;
      if (photo.id && p.id === photo.id) return false;
      if (!hasValidCoords(p)) return false;
      const t = parseDateMs(p.takenAt || p.rawTakenAt);
      if (!Number.isFinite(t)) return false;
      return Math.abs(t - targetMs) <= maxMs;
    });

    if (pool.length === 0) return null;

    const highTrustPool = pool.filter(isHighTrustLocationSource);
    const activePool = highTrustPool.length > 0 ? highTrustPool : pool;

    let before = null;
    let beforeDiff = Infinity;
    let after = null;
    let afterDiff = Infinity;

    for (let i = 0; i < activePool.length; i++) {
      const p = activePool[i];
      const t = parseDateMs(p.takenAt || p.rawTakenAt);
      const diff = targetMs - t;
      if (diff >= 0 && diff <= maxMs && diff < beforeDiff) {
        beforeDiff = diff;
        before = p;
      }
      const diffAfter = t - targetMs;
      if (diffAfter >= 0 && diffAfter <= maxMs && diffAfter < afterDiff) {
        afterDiff = diffAfter;
        after = p;
      }
    }

    if (!before && !after) return null;

    if (before && after) {
      const pairKm = ViajeGeo ? ViajeGeo.distanceKm(before, after) : 0;
      const samePlace =
        before.placeName &&
        after.placeName &&
        normalizeStr(before.placeName) === normalizeStr(after.placeName);

      if (samePlace || pairKm <= 50) {
        const totalSpan = beforeDiff + afterDiff;
        const ratio = totalSpan > 0 ? beforeDiff / totalSpan : 0.5;
        const lat = Number((Number(before.lat) + (Number(after.lat) - Number(before.lat)) * ratio).toFixed(6));
        const deltaLng = ((((Number(after.lng) - Number(before.lng)) % 360) + 540) % 360) - 180;
        let interpLng = Number(before.lng) + deltaLng * ratio;
        if (interpLng > 180) interpLng -= 360;
        else if (interpLng < -180) interpLng += 360;
        const lng = Number(interpLng.toFixed(6));
        const primary = beforeDiff <= afterDiff ? before : after;
        const meta = resolvePlaceMetadata(lat, lng, primary);
        const minDiffMin = Math.round(Math.min(beforeDiff, afterDiff) / 60000);
        const beforeMin = Math.round(beforeDiff / 60000);
        const afterMin = Math.round(afterDiff / 60000);
        const closenessBonus = Math.max(0, 1 - Math.min(beforeDiff, afterDiff) / maxMs) * 0.08;
        const confidence = Number(Math.min(0.98, 0.87 + closenessBonus).toFixed(2));

        return {
          lat,
          lng,
          placeName: meta.placeName,
          subPlace: meta.subPlace || '',
          region: meta.region,
          country: meta.country,
          countryCode: meta.countryCode,
          code: meta.code,
          flag: meta.flag,
          confidence,
          deltaMinutes: minDiffMin,
          reasoning: `Interpolado entre dos fotos en ${meta.placeName} (${beforeMin} min antes y ${afterMin} min después).`,
          sourcePhotoId: primary.id || null
        };
      }
    }

    const nearest = !after || (before && beforeDiff <= afterDiff) ? before : after;
    const chosenDiffMs = nearest === before ? beforeDiff : afterDiff;
    const deltaMinutes = Math.round(chosenDiffMs / 60000);
    const direction = nearest === before ? 'antes' : 'después';
    const lat = Number(nearest.lat);
    const lng = Number(nearest.lng);
    const meta = resolvePlaceMetadata(lat, lng, nearest);
    const rawConf = 0.88 - (chosenDiffMs / maxMs) * 0.42;
    const confidence = Number(Math.max(0.42, Math.min(0.88, rawConf)).toFixed(2));

    return {
      lat,
      lng,
      placeName: meta.placeName,
      subPlace: meta.subPlace || '',
      region: meta.region,
      country: meta.country,
      countryCode: meta.countryCode,
      code: meta.code,
      flag: meta.flag,
      confidence,
      deltaMinutes,
      reasoning: `Heredado de foto tomada ${deltaMinutes} min ${direction} en ${meta.placeName}.`,
      sourcePhotoId: nearest.id || null
    };
  }

  function resolveRangeCoords(range, itineraryRanges, depth) {
    if (!range || typeof range !== 'object') return null;
    const lat = Number(range.lat);
    const lng = Number(range.lng);
    if (hasValidCoords(lat, lng)) {
      return { lat, lng };
    }
    const lookupName = range.placeName || range.city || range.name || range.label || '';
    const cityRef = lookupName && ViajeGeo ? ViajeGeo.findCityByName(lookupName) : null;
    if (cityRef && hasValidCoords(cityRef.lat, cityRef.lng)) {
      return { lat: cityRef.lat, lng: cityRef.lng };
    }
    const level = depth || 0;
    if (level < 2 && range.parentRangeId && Array.isArray(itineraryRanges)) {
      const parentId = String(range.parentRangeId).trim();
      const parent = parentId
        ? itineraryRanges.find((cand) => cand && cand.id === parentId)
        : null;
      if (parent && parent !== range) {
        return resolveRangeCoords(parent, itineraryRanges, level + 1);
      }
    }
    return null;
  }

  function matchItineraryRange(takenAt, itineraryRanges = []) {
    const photoMs = parseDateMs(takenAt);
    if (!Number.isFinite(photoMs) || !Array.isArray(itineraryRanges) || itineraryRanges.length === 0) {
      return null;
    }

    let best = null;
    let bestDuration = Infinity;

    for (let i = 0; i < itineraryRanges.length; i++) {
      const r = itineraryRanges[i];
      if (!r || typeof r !== 'object') continue;
      const startVal = r.startAt !== undefined ? r.startAt : (r.start !== undefined ? r.start : (r.from !== undefined ? r.from : r.startMs));
      const endVal = r.endAt !== undefined ? r.endAt : (r.end !== undefined ? r.end : (r.to !== undefined ? r.to : r.endMs));
      const startMs = parseDateMs(startVal);
      const endMs = parseDateMs(endVal);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) continue;
      if (photoMs < startMs || photoMs > endMs) continue;

      const coords = resolveRangeCoords(r, itineraryRanges, 0);
      if (!coords) continue;

      const duration = endMs - startMs;
      if (!best || duration < bestDuration) {
        best = { range: r, lat: coords.lat, lng: coords.lng, startMs, endMs };
        bestDuration = duration;
      }
    }

    if (!best) return null;

    const r = best.range;
    const parentId = r.parentRangeId ? String(r.parentRangeId).trim() : '';
    const parent =
      parentId && parentId !== String(r.id)
        ? itineraryRanges.find((cand) => cand && String(cand.id) === parentId) || null
        : null;

    const rawPlaceName = r.placeName || r.city || r.name || r.label || '';
    const rawSubPlace = r.subPlace || '';
    const metaInput = {
      placeName: rawPlaceName,
      subPlace: rawSubPlace,
      region: r.region || (parent && parent.region) || '',
      country: r.country || (parent && parent.country) || '',
      countryCode: r.countryCode || (parent && parent.countryCode) || '',
      code: r.code || (parent && parent.code) || '',
      flag: r.flag || (parent && parent.flag) || ''
    };

    const meta = resolvePlaceMetadata(best.lat, best.lng, metaInput);

    let parentPlaceName = null;
    if (parent) {
      const parentRawName = parent.placeName || parent.city || parent.name || parent.label || '';
      const parentCoords = resolveRangeCoords(parent, itineraryRanges, 0);
      if (parentCoords) {
        const parentMeta = resolvePlaceMetadata(parentCoords.lat, parentCoords.lng, {
          placeName: parentRawName,
          region: parent.region,
          country: parent.country,
          countryCode: parent.countryCode,
          code: parent.code,
          flag: parent.flag
        });
        parentPlaceName = parentMeta.placeName || parentRawName || null;
      } else {
        parentPlaceName = parentRawName || null;
      }
    }

    return {
      lat: best.lat,
      lng: best.lng,
      placeName: meta.placeName,
      city: meta.placeName,
      subPlace: meta.subPlace || '',
      region: meta.region || '',
      country: meta.country || '',
      countryCode: meta.countryCode || '',
      code: meta.code || '',
      flag: meta.flag || '',
      confidence: 0.96,
      locationSource: 'itinerary_range',
      rangeId: r.id !== undefined ? r.id : null,
      parentRangeId: parent ? parent.id : null,
      parentPlaceName,
      reasoning: `Asignado por tramo del itinerario en ${meta.placeName}${meta.subPlace ? ' · ' + meta.subPlace : ''}.`
    };
  }

  function findNearbyParentRange(candidateCoords, itineraryRanges = [], excludeId = null, maxKm = 90) {
    if (!hasValidCoords(candidateCoords) || !Array.isArray(itineraryRanges) || itineraryRanges.length === 0) {
      return null;
    }

    const limitKm = maxKm === undefined || maxKm === null ? 90 : Number(maxKm);
    if (!Number.isFinite(limitKm) || limitKm < 0) return null;

    const target = {
      lat: Number(candidateCoords.lat),
      lng: Number(candidateCoords.lng)
    };

    let bestRange = null;
    let bestDist = Infinity;

    for (let i = 0; i < itineraryRanges.length; i++) {
      const r = itineraryRanges[i];
      if (!r || typeof r !== 'object') continue;
      if (r.parentRangeId && String(r.parentRangeId).trim() !== '') continue;
      if (excludeId !== null && excludeId !== undefined && excludeId !== '' && r.id === excludeId) continue;

      const coords = resolveRangeCoords(r, itineraryRanges, 0);
      if (!coords) continue;

      const dist = ViajeGeo ? ViajeGeo.distanceKm(target, coords) : Infinity;
      if (Number.isFinite(dist) && dist <= limitKm && dist < bestDist) {
        bestDist = dist;
        bestRange = r;
      }
    }

    if (!bestRange) return null;
    return {
      range: bestRange,
      distanceKm: Number(bestDist.toFixed(2))
    };
  }

  function msToWallIso(ms) {
    if (!Number.isFinite(ms) || Math.abs(ms) > 8.64e15) return '';
    return new Date(ms).toISOString().slice(0, 19);
  }

  function deriveRangesFromStops(stops = [], padHours = 1) {
    if (!Array.isArray(stops) || stops.length === 0) return [];
    const padMs = Math.max(0, Number(padHours === undefined ? 1 : padHours) || 0) * 3600 * 1000;
    const drafts = [];

    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      if (!s || !hasValidCoords(s)) continue;
      let rawStartMs = Number.isFinite(s.startMs) ? s.startMs : parseDateMs(s.startAt);
      let rawEndMs = Number.isFinite(s.endMs) ? s.endMs : parseDateMs(s.endAt);
      if (!Number.isFinite(rawStartMs) && Number.isFinite(rawEndMs)) rawStartMs = rawEndMs;
      if (!Number.isFinite(rawEndMs) && Number.isFinite(rawStartMs)) rawEndMs = rawStartMs;
      if (!Number.isFinite(rawStartMs) || !Number.isFinite(rawEndMs)) continue;
      if (rawEndMs < rawStartMs) rawEndMs = rawStartMs;

      drafts.push({
        stop: s,
        rawStartMs,
        rawEndMs,
        startMs: rawStartMs - padMs,
        endMs: rawEndMs + padMs
      });
    }

    drafts.sort((a, b) => {
      if (a.rawStartMs !== b.rawStartMs) return a.rawStartMs - b.rawStartMs;
      return a.rawEndMs - b.rawEndMs;
    });

    for (let i = 0; i < drafts.length - 1; i++) {
      const cur = drafts[i];
      const next = drafts[i + 1];
      if (cur.endMs > next.startMs) {
        const midpoint = Math.floor((cur.rawEndMs + next.rawStartMs) / 2);
        const clamped = Math.max(cur.startMs, Math.min(next.endMs, midpoint));
        cur.endMs = clamped;
        next.startMs = clamped;
      }
    }

    return drafts.map((d, idx) => {
      const s = d.stop;
      const subPlace =
        Array.isArray(s.subPlaces) && s.subPlaces.length > 0
          ? s.subPlaces[0]
          : (s.subPlace || '');
      return {
        id: s.key ? `range-${s.key}` : `range-${idx + 1}`,
        stopKey: s.key || null,
        placeName: s.placeName || s.title || '',
        subPlace,
        region: s.region || '',
        country: s.country || '',
        countryCode: s.countryCode || '',
        code: s.code || '',
        flag: s.flag || '',
        lat: Number(s.lat),
        lng: Number(s.lng),
        startAt: msToWallIso(d.startMs),
        endAt: msToWallIso(d.endMs),
        startMs: d.startMs,
        endMs: d.endMs
      };
    });
  }

  function normalizeRangePlaceName(range) {
    if (!range || typeof range !== 'object') return '';
    const rawName = range.placeName || range.city || range.name || range.label || '';
    if (!rawName) return '';
    if (ViajeGeo && typeof ViajeGeo.normalizePlaceResult === 'function') {
      const norm = ViajeGeo.normalizePlaceResult({
        placeName: rawName,
        region: range.region,
        country: range.country,
        countryCode: range.countryCode,
        code: range.code,
        flag: range.flag
      });
      if (norm && norm.placeName) return normalizeStr(norm.placeName);
    }
    return normalizeStr(rawName);
  }

  function resolveTopParentRange(range, rangeById) {
    if (!range || !rangeById) return null;
    let cur = range;
    const seen = new Set();
    for (let depth = 0; depth < 4; depth++) {
      const pid = cur.parentRangeId != null ? String(cur.parentRangeId).trim() : '';
      if (!pid || pid === String(cur.id) || seen.has(pid)) break;
      const next = rangeById.get(pid);
      if (!next) return depth > 0 ? cur : null;
      seen.add(pid);
      cur = next;
    }
    return cur !== range ? cur : null;
  }

  function getRangeTimeBounds(r) {
    if (!r || typeof r !== 'object') return null;
    const startVal = r.startAt !== undefined ? r.startAt : (r.start !== undefined ? r.start : (r.from !== undefined ? r.from : r.startMs));
    const endVal = r.endAt !== undefined ? r.endAt : (r.end !== undefined ? r.end : (r.to !== undefined ? r.to : r.endMs));
    const startMs = parseDateMs(startVal);
    const endMs = parseDateMs(endVal);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return null;
    return {
      startMs,
      endMs,
      startAt: typeof startVal === 'string' && startVal ? startVal : msToWallIso(startMs),
      endAt: typeof endVal === 'string' && endVal ? endVal : msToWallIso(endMs),
      duration: endMs - startMs
    };
  }

  function findMatchingRangeForStop(stop, itineraryRanges, rangeById) {
    if (!stop || !Array.isArray(itineraryRanges) || itineraryRanges.length === 0) return null;
    const stopPlaceNorm = normalizeStr(stop.placeName);
    const stopStartMs = Number.isFinite(stop.startMs) ? stop.startMs : parseDateMs(stop.startAt);
    const stopEndMs = Number.isFinite(stop.endMs) ? stop.endMs : (Number.isFinite(stopStartMs) ? stopStartMs : parseDateMs(stop.endAt));

    if (Array.isArray(stop.photos) && rangeById) {
      let bestById = null;
      let bestByIdDur = Infinity;
      for (let i = 0; i < stop.photos.length; i++) {
        const p = stop.photos[i];
        if (!p || p.rangeId == null || p.rangeId === '') continue;
        const r = rangeById.get(String(p.rangeId));
        if (!r) continue;
        const rPlaceNorm = normalizeRangePlaceName(r);
        if (stopPlaceNorm && rPlaceNorm && rPlaceNorm !== stopPlaceNorm) continue;
        const b = getRangeTimeBounds(r);
        const dur = b ? b.duration : Infinity;
        if (!bestById || dur < bestByIdDur) {
          bestById = r;
          bestByIdDur = dur;
        }
      }
      if (bestById) return bestById;
    }

    if (!stopPlaceNorm) return null;

    let bestRange = null;
    let bestContainsStart = false;
    let bestDuration = Infinity;

    for (let i = 0; i < itineraryRanges.length; i++) {
      const r = itineraryRanges[i];
      if (!r || typeof r !== 'object') continue;
      const rPlaceNorm = normalizeRangePlaceName(r);
      if (!rPlaceNorm || rPlaceNorm !== stopPlaceNorm) continue;

      const b = getRangeTimeBounds(r);
      let containsStart = false;
      if (Number.isFinite(stopStartMs) && b) {
        containsStart = stopStartMs >= b.startMs && stopStartMs <= b.endMs;
        const effEnd = Number.isFinite(stopEndMs) ? stopEndMs : stopStartMs;
        const overlaps = b.startMs <= effEnd && b.endMs >= stopStartMs;
        if (!containsStart && !overlaps) continue;
      }

      const duration = b ? b.duration : Infinity;
      if (
        !bestRange ||
        (containsStart && !bestContainsStart) ||
        (containsStart === bestContainsStart && duration < bestDuration)
      ) {
        bestRange = r;
        bestContainsStart = containsStart;
        bestDuration = duration;
      }
    }

    return bestRange;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    if (ViajeGeo && typeof ViajeGeo.distanceKm === 'function') {
      return ViajeGeo.distanceKm({ lat: lat1, lng: lng1 }, { lat: lat2, lng: lng2 });
    }
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371 * 2 * Math.atan2(Math.sqrt(Math.max(0, a)), Math.sqrt(Math.max(0, 1 - a)));
  }

  function findExcursionParentForStop(stop, itineraryRanges, rangeById) {
    if (!stop || !Array.isArray(itineraryRanges) || itineraryRanges.length === 0) return null;
    const stopPlaceNorm = normalizeStr(stop.placeName);
    if (!stopPlaceNorm) return null;

    const childRange = findMatchingRangeForStop(stop, itineraryRanges, rangeById);
    const childBounds = childRange ? getRangeTimeBounds(childRange) : null;
    const stopStartMs = Number.isFinite(stop.startMs) ? stop.startMs : parseDateMs(stop.startAt);
    const stopEndMs = Number.isFinite(stop.endMs) ? stop.endMs : (Number.isFinite(stopStartMs) ? stopStartMs : parseDateMs(stop.endAt));

    if (childRange && childRange.parentRangeId != null && String(childRange.parentRangeId).trim() !== '') {
      const directParent = resolveTopParentRange(childRange, rangeById);
      if (directParent && normalizeRangePlaceName(directParent) !== stopPlaceNorm) {
        const parentCoords = resolveRangeCoords(directParent, itineraryRanges, 0);
        if (parentCoords) {
          const refCoords = hasValidCoords(stop)
            ? { lat: Number(stop.lat), lng: Number(stop.lng) }
            : resolveRangeCoords(childRange, itineraryRanges, 0);
          const distKm =
            refCoords && hasValidCoords(refCoords) && hasValidCoords(parentCoords)
              ? (ViajeGeo
                  ? ViajeGeo.distanceKm(refCoords, parentCoords)
                  : haversineKm(refCoords.lat, refCoords.lng, parentCoords.lat, parentCoords.lng))
              : NaN;
          if (!Number.isFinite(distKm) || distKm <= 150) {
            const parentMeta = resolvePlaceMetadata(parentCoords.lat, parentCoords.lng, {
              placeName: directParent.placeName || directParent.city || directParent.name || directParent.label || '',
              region: directParent.region,
              country: directParent.country,
              countryCode: directParent.countryCode,
              code: directParent.code,
              flag: directParent.flag
            });
            const parentBounds = getRangeTimeBounds(directParent);
            return {
              childRange,
              childBounds,
              parentRange: directParent,
              parentBounds,
              parentCoords,
              parentMeta,
              viaParentRangeId: true,
              parentContinuesAfter: true
            };
          }
        }
      }
    }

    const refStartMs = childBounds ? childBounds.startMs : stopStartMs;
    const refEndMs = childBounds ? childBounds.endMs : stopEndMs;
    if (Number.isFinite(refStartMs) && Number.isFinite(refEndMs)) {
      let bestParent = null;
      let bestBounds = null;
      let bestCoords = null;

      for (let i = 0; i < itineraryRanges.length; i++) {
        const cand = itineraryRanges[i];
        if (!cand || typeof cand !== 'object') continue;
        if (childRange && cand === childRange) continue;
        if (cand.parentRangeId != null && String(cand.parentRangeId).trim() !== '') continue;

        const candPlaceNorm = normalizeRangePlaceName(cand);
        if (!candPlaceNorm || candPlaceNorm === stopPlaceNorm) continue;

        const candBounds = getRangeTimeBounds(cand);
        if (!candBounds) continue;

        if (candBounds.startMs <= refStartMs && candBounds.endMs >= refEndMs) {
          if (childRange && refStartMs === candBounds.endMs) continue;
          if (Number.isFinite(stopEndMs) && candBounds.endMs < stopEndMs) continue;
          const coords = resolveRangeCoords(cand, itineraryRanges, 0);
          if (!coords) continue;
          if (ViajeGeo) {
            const refCoords = hasValidCoords(stop)
              ? { lat: Number(stop.lat), lng: Number(stop.lng) }
              : (childRange ? resolveRangeCoords(childRange, itineraryRanges, 0) : null);
            if (refCoords && hasValidCoords(refCoords)) {
              const distKm = ViajeGeo.distanceKm(refCoords, coords);
              if (Number.isFinite(distKm) && (distKm < 25 || distKm > 120)) continue;
            }
          }
          if (!bestParent || candBounds.duration < bestBounds.duration) {
            bestParent = cand;
            bestBounds = candBounds;
            bestCoords = coords;
          }
        }
      }

      if (bestParent) {
        const parentMeta = resolvePlaceMetadata(bestCoords.lat, bestCoords.lng, {
          placeName: bestParent.placeName || bestParent.city || bestParent.name || bestParent.label || '',
          region: bestParent.region,
          country: bestParent.country,
          countryCode: bestParent.countryCode,
          code: bestParent.code,
          flag: bestParent.flag
        });
        return {
          childRange,
          childBounds,
          parentRange: bestParent,
          parentBounds: bestBounds,
          parentCoords: bestCoords,
          parentMeta,
          viaParentRangeId: false,
          parentContinuesAfter: true
        };
      }
    }

    return null;
  }

  function findArrivalTransportForStop(toStop, itineraryRanges) {
    if (!toStop || !Array.isArray(itineraryRanges) || itineraryRanges.length === 0) return null;
    const toPlaceNorm = normalizeStr(toStop.placeName);
    if (!toPlaceNorm) return null;

    const toStartMs = Number.isFinite(toStop.startMs) ? toStop.startMs : parseDateMs(toStop.startAt);
    const toEndMs = Number.isFinite(toStop.endMs) ? toStop.endMs : parseDateMs(toStop.endAt);
    const photoRangeIds = new Set(
      (Array.isArray(toStop.photos) ? toStop.photos : [])
        .map((p) => (p && p.rangeId != null && p.rangeId !== '' ? String(p.rangeId) : ''))
        .filter(Boolean)
    );

    let bestMode = null;
    let bestByRangeId = false;
    let bestContainsStart = false;
    let bestDuration = Infinity;

    for (let i = 0; i < itineraryRanges.length; i++) {
      const r = itineraryRanges[i];
      if (!r || typeof r !== 'object') continue;

      const mode = r.arrivalTransport ? String(r.arrivalTransport).trim() : '';
      if (!mode || !TRANSPORT_MODES[mode]) continue;

      const rPlaceNorm = normalizeRangePlaceName(r);
      if (!rPlaceNorm || rPlaceNorm !== toPlaceNorm) continue;

      const byRangeId = Boolean(r.id != null && photoRangeIds.has(String(r.id)));

      const b = getRangeTimeBounds(r);
      let containsStart = false;
      if (Number.isFinite(toStartMs) && b) {
        containsStart = toStartMs >= b.startMs && toStartMs <= b.endMs;
        const effEnd = Number.isFinite(toEndMs) ? toEndMs : toStartMs;
        const overlaps = b.startMs <= effEnd && b.endMs >= toStartMs;
        if (!byRangeId && !containsStart && !overlaps) continue;
      }

      const duration = b ? b.duration : Infinity;
      if (
        !bestMode ||
        (byRangeId && !bestByRangeId) ||
        (byRangeId === bestByRangeId && containsStart && !bestContainsStart) ||
        (byRangeId === bestByRangeId && containsStart === bestContainsStart && duration < bestDuration)
      ) {
        bestMode = mode;
        bestByRangeId = byRangeId;
        bestContainsStart = containsStart;
        bestDuration = duration;
      }
    }

    return bestMode;
  }

  function buildJourney(params) {
    const opts = params || {};
    const photos = Array.isArray(opts.photos) ? opts.photos : [];
    const notes = Array.isArray(opts.notes) ? opts.notes : [];
    const stopOverrides = opts.stopOverrides || {};
    const itineraryRanges = Array.isArray(opts.itineraryRanges) ? opts.itineraryRanges : [];
    const stopLocks = Array.isArray(opts.stopLocks) ? opts.stopLocks : [];
    const clusterRadiusKm = opts.clusterRadiusKm === undefined ? 22 : Number(opts.clusterRadiusKm);

    const rangeById = new Map();
    for (let i = 0; i < itineraryRanges.length; i++) {
      const r = itineraryRanges[i];
      if (r && r.id != null && r.id !== '') {
        rangeById.set(String(r.id), r);
      }
    }

    const activePhotos = photos.filter((p) => p && !p.deletedAt);
    const activeNotes = notes.filter((n) => n && !n.deletedAt);

    const locatedPhotos = [];
    const pendingPhotos = [];

    for (let i = 0; i < activePhotos.length; i++) {
      const p = activePhotos[i];
      if (hasValidCoords(p)) {
        locatedPhotos.push(p);
      } else {
        pendingPhotos.push(p);
      }
    }

    function normalizeTimelinePlace(itemObj) {
      const rawName = itemObj.placeName || itemObj.city || '';
      const rawSub = itemObj.subPlace || '';
      if (ViajeGeo && typeof ViajeGeo.normalizePlaceResult === 'function' && (rawName || rawSub)) {
        return ViajeGeo.normalizePlaceResult({
          placeName: rawName,
          subPlace: rawSub,
          region: itemObj.region,
          country: itemObj.country,
          countryCode: itemObj.countryCode,
          code: itemObj.code,
          flag: itemObj.flag
        });
      }
      return {
        placeName: rawName,
        subPlace: rawSub,
        region: itemObj.region || '',
        country: itemObj.country || '',
        countryCode: itemObj.countryCode || '',
        code: itemObj.code || '',
        flag: itemObj.flag || ''
      };
    }

    const metroMergeRadiusKm = Math.max(
      Number.isFinite(clusterRadiusKm) ? clusterRadiusKm : 22,
      28
    );

    function normalizeIntoActiveMetroRange(itemObj, itemTimeMs, itemLat, itemLng) {
      if (
        !itemObj ||
        isManualLocationSource(itemObj.locationSource) ||
        itemObj.manualLock === true ||
        itineraryRanges.length === 0 ||
        !Number.isFinite(itemTimeMs) ||
        !hasValidCoords(itemLat, itemLng)
      ) {
        return itemObj;
      }

      let topRange = null;
      let topBounds = null;
      let topCoords = null;
      for (let j = 0; j < itineraryRanges.length; j++) {
        const r = itineraryRanges[j];
        if (!r || typeof r !== 'object') continue;
        if (r.parentRangeId != null && String(r.parentRangeId).trim() !== '') continue;
        const b = getRangeTimeBounds(r);
        if (!b || itemTimeMs < b.startMs || itemTimeMs > b.endMs) continue;
        const rc = resolveRangeCoords(r, itineraryRanges, 0);
        if (!rc) continue;
        if (!topBounds || b.duration < topBounds.duration) {
          topRange = r;
          topBounds = b;
          topCoords = rc;
        }
      }
      if (!topRange || !topCoords) return itemObj;

      const distKm = ViajeGeo
        ? ViajeGeo.distanceKm({ lat: itemLat, lng: itemLng }, topCoords)
        : Infinity;
      if (!Number.isFinite(distKm) || distKm > metroMergeRadiusKm) {
        return itemObj;
      }

      const topRawName = topRange.placeName || topRange.city || topRange.name || topRange.label || '';
      const topMeta = resolvePlaceMetadata(topCoords.lat, topCoords.lng, {
        placeName: topRawName,
        region: topRange.region || '',
        country: topRange.country || '',
        countryCode: topRange.countryCode || '',
        code: topRange.code || '',
        flag: topRange.flag || ''
      });
      const basePlaceName = topRawName ? (topMeta.placeName || topRawName) : '';
      const topPlaceNorm = normalizeStr(basePlaceName);
      const topRawNorm = normalizeStr(topRawName);
      if (!topPlaceNorm) return itemObj;

      const itemRawPlace = String(itemObj.placeName || itemObj.city || '').trim();
      const itemRawPlaceNorm = normalizeStr(itemRawPlace);
      const itemNormPlace = normalizeTimelinePlace(itemObj);
      const itemNormPlaceNorm = normalizeStr(itemNormPlace && itemNormPlace.placeName);
      const itemRangeId = itemObj.rangeId != null && itemObj.rangeId !== '' ? String(itemObj.rangeId) : '';

      for (let j = 0; j < itineraryRanges.length; j++) {
        const cr = itineraryRanges[j];
        if (!cr || typeof cr !== 'object' || cr === topRange) continue;
        if (topRange.id != null && cr.id != null && String(cr.id) === String(topRange.id)) continue;

        const isChild = cr.parentRangeId != null && String(cr.parentRangeId).trim() !== '';
        const crBounds = getRangeTimeBounds(cr);
        const containsItemTime = Boolean(crBounds && itemTimeMs >= crBounds.startMs && itemTimeMs <= crBounds.endMs);
        const isShorterSeparateRange = Boolean(
          containsItemTime && topBounds && crBounds.duration < topBounds.duration
        );
        if (!isChild && !isShorterSeparateRange) continue;

        const crRawName = cr.placeName || cr.city || cr.name || cr.label || '';
        const crRawNorm = normalizeStr(crRawName);
        const crNorm = normalizeRangePlaceName(cr);
        const crDiffersFromTop = Boolean(
          (crRawNorm && crRawNorm !== topRawNorm && crRawNorm !== topPlaceNorm) ||
          (crNorm && crNorm !== topPlaceNorm)
        );
        if (!crDiffersFromTop) continue;

        const matchesById = Boolean(itemRangeId && cr.id != null && String(cr.id) === itemRangeId);
        const matchesByRawName = Boolean(itemRawPlaceNorm && crRawNorm && itemRawPlaceNorm === crRawNorm);
        const matchesByNormName = Boolean(
          itemNormPlaceNorm &&
          crNorm &&
          itemNormPlaceNorm === crNorm &&
          crNorm !== topPlaceNorm
        );

        if (matchesById || matchesByRawName || matchesByNormName) {
          return itemObj;
        }
      }

      const origSub =
        itemNormPlace && itemNormPlace.subPlace
          ? String(itemNormPlace.subPlace).trim()
          : (itemObj.subPlace ? String(itemObj.subPlace).trim() : '');
      let preservedSub = '';
      if (origSub && normalizeStr(origSub) !== topPlaceNorm) {
        preservedSub = origSub;
      } else if (itemNormPlaceNorm && itemNormPlaceNorm !== topPlaceNorm) {
        preservedSub = itemRawPlace;
      }

      return Object.assign({}, itemObj, {
        placeName: basePlaceName,
        city: basePlaceName,
        subPlace: preservedSub,
        region: topMeta.region || itemObj.region || '',
        country: topMeta.country || itemObj.country || '',
        countryCode: topMeta.countryCode || itemObj.countryCode || '',
        code: topMeta.code || itemObj.code || '',
        flag: topMeta.flag || itemObj.flag || ''
      });
    }

    const timelineItems = [];
    for (let i = 0; i < locatedPhotos.length; i++) {
      const p = locatedPhotos[i];
      let effectivePhoto = p;
      if (
        p.manualLock !== true &&
        !isManualLocationSource(p.locationSource) &&
        p.locationSource === 'itinerary_range' &&
        p.rangeId != null &&
        p.rangeId !== ''
      ) {
        const matchedRange = rangeById.get(String(p.rangeId));
        if (matchedRange && matchedRange.parentRangeId) {
          const parentRange = resolveTopParentRange(matchedRange, rangeById);
          const rangePlaceNorm = normalizeRangePlaceName(matchedRange);
          const photoPlaceNorm = normalizeStr(p.placeName || p.city || '');
          const parentPlaceNorm = parentRange ? normalizeRangePlaceName(parentRange) : '';
          if (
            parentPlaceNorm &&
            rangePlaceNorm &&
            rangePlaceNorm !== parentPlaceNorm &&
            photoPlaceNorm === parentPlaceNorm
          ) {
            const rangeCoords = resolveRangeCoords(matchedRange, itineraryRanges, 0);
            const refLat = rangeCoords ? rangeCoords.lat : Number(p.lat);
            const refLng = rangeCoords ? rangeCoords.lng : Number(p.lng);
            const fixedMeta = resolvePlaceMetadata(refLat, refLng, {
              placeName: matchedRange.placeName || matchedRange.city || matchedRange.name || matchedRange.label || '',
              subPlace: matchedRange.subPlace || '',
              region: matchedRange.region || (parentRange && parentRange.region) || '',
              country: matchedRange.country || (parentRange && parentRange.country) || '',
              countryCode: matchedRange.countryCode || (parentRange && parentRange.countryCode) || '',
              code: matchedRange.code || (parentRange && parentRange.code) || '',
              flag: matchedRange.flag || (parentRange && parentRange.flag) || ''
            });
            effectivePhoto = Object.assign({}, p, {
              placeName: fixedMeta.placeName,
              city: fixedMeta.placeName,
              subPlace: fixedMeta.subPlace || '',
              region: fixedMeta.region || p.region || '',
              country: fixedMeta.country || p.country || '',
              countryCode: fixedMeta.countryCode || p.countryCode || '',
              code: fixedMeta.code || p.code || '',
              flag: fixedMeta.flag || p.flag || ''
            });
          }
        }
      } else if (
        !isManualLocationSource(p.locationSource) &&
        p.manualLock !== true &&
        p.locationSource !== 'itinerary_range' &&
        (p.geocodeSource === 'local-fallback' || p.geocodeResolved === false)
      ) {
        const pLat = Number(p.lat);
        const pLng = Number(p.lng);
        const pTime = p.takenAt || p.rawTakenAt;
        const rangeMatch =
          itineraryRanges.length > 0 && pTime
            ? matchItineraryRange(pTime, itineraryRanges)
            : null;
        const rangeDist =
          rangeMatch && ViajeGeo
            ? ViajeGeo.distanceKm({ lat: pLat, lng: pLng }, rangeMatch)
            : Infinity;

        if (rangeMatch && Number.isFinite(rangeDist) && rangeDist <= 45) {
          effectivePhoto = Object.assign({}, p, {
            placeName: rangeMatch.placeName,
            city: rangeMatch.placeName,
            subPlace: rangeMatch.subPlace || p.subPlace || '',
            region: rangeMatch.region || p.region || '',
            country: rangeMatch.country || p.country || '',
            countryCode: rangeMatch.countryCode || p.countryCode || '',
            code: rangeMatch.code || p.code || '',
            flag: rangeMatch.flag || p.flag || ''
          });
        } else if (ViajeGeo && typeof ViajeGeo.findNearestCity === 'function') {
          const nearest = ViajeGeo.findNearestCity(pLat, pLng, 60, { excludeAirports: true });
          const nearCity = nearest && nearest.city ? nearest.city : null;
          if (nearCity && normalizeStr(nearCity.name) !== normalizeStr(p.placeName || p.city || '')) {
            effectivePhoto = Object.assign({}, p, {
              placeName: nearCity.name,
              city: nearCity.name,
              subPlace: p.subPlace || '',
              region: nearCity.region || p.region || '',
              country: nearCity.country || p.country || '',
              countryCode: nearCity.countryCode || p.countryCode || '',
              code: nearCity.code || p.code || '',
              flag: nearCity.flag || p.flag || ''
            });
          }
        }
      }
      const pTimeMs = parseDateMs(effectivePhoto.takenAt || effectivePhoto.rawTakenAt || effectivePhoto.createdAt);
      effectivePhoto = normalizeIntoActiveMetroRange(
        effectivePhoto,
        pTimeMs,
        Number(effectivePhoto.lat),
        Number(effectivePhoto.lng)
      );
      const normPlace = normalizeTimelinePlace(effectivePhoto);
      timelineItems.push({
        kind: 'photo',
        data: effectivePhoto,
        lat: Number(effectivePhoto.lat),
        lng: Number(effectivePhoto.lng),
        clusterLat: Number(effectivePhoto.lat),
        clusterLng: Number(effectivePhoto.lng),
        placeName: normPlace.placeName || '',
        subPlace: normPlace.subPlace || '',
        normMeta: normPlace,
        timeMs: parseDateMs(effectivePhoto.takenAt || effectivePhoto.rawTakenAt || effectivePhoto.createdAt),
        iso: effectivePhoto.takenAt || effectivePhoto.rawTakenAt || effectivePhoto.createdAt || '',
        seq: i
      });
    }

    const nonLocatedNotes = [];
    for (let i = 0; i < activeNotes.length; i++) {
      const n = activeNotes[i];
      if (hasValidCoords(n)) {
        const nTimeMs = parseDateMs(n.takenAt || n.createdAt);
        const effectiveNote = normalizeIntoActiveMetroRange(
          n,
          nTimeMs,
          Number(n.lat),
          Number(n.lng)
        );
        const normPlace = normalizeTimelinePlace(effectiveNote);
        timelineItems.push({
          kind: 'note',
          data: effectiveNote,
          lat: Number(n.lat),
          lng: Number(n.lng),
          clusterLat: Number(n.lat),
          clusterLng: Number(n.lng),
          placeName: normPlace.placeName || '',
          subPlace: normPlace.subPlace || '',
          normMeta: normPlace,
          timeMs: nTimeMs,
          iso: n.takenAt || n.createdAt || '',
          seq: locatedPhotos.length + i
        });
      } else {
        nonLocatedNotes.push(n);
      }
    }

    timelineItems.sort((a, b) => {
      const aValid = Number.isFinite(a.timeMs);
      const bValid = Number.isFinite(b.timeMs);
      if (aValid && bValid && a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
      if (aValid !== bValid) return aValid ? -1 : 1;
      return a.seq - b.seq;
    });

    const clusters = [];
    for (let i = 0; i < timelineItems.length; i++) {
      const item = timelineItems[i];
      const itemLat = item.clusterLat !== undefined ? item.clusterLat : item.lat;
      const itemLng = item.clusterLng !== undefined ? item.clusterLng : item.lng;
      const itemPlaceNorm = normalizeStr(item.placeName);
      const itemIsManualLocked = Boolean(
        item.data &&
        (isManualLocationSource(item.data.locationSource) || item.data.manualLock === true)
      );
      const lastCluster = clusters.length > 0 ? clusters[clusters.length - 1] : null;

      let belongsToLast = false;
      if (lastCluster) {
        const dist = ViajeGeo
          ? ViajeGeo.distanceKm(
              { lat: lastCluster.centroidLat, lng: lastCluster.centroidLng },
              { lat: itemLat, lng: itemLng }
            )
          : 0;
        const samePlace =
          itemPlaceNorm &&
          lastCluster.placeNorms.has(itemPlaceNorm);
        const blocksDistanceMerge = Boolean(
          itemPlaceNorm &&
          !samePlace &&
          lastCluster.placeNorms.size > 0 &&
          (itemIsManualLocked || lastCluster.hasManualLocked)
        );

        if (samePlace || (!blocksDistanceMerge && dist <= clusterRadiusKm)) {
          belongsToLast = true;
        }
      }

      if (!belongsToLast) {
        const lngRad = (itemLng * Math.PI) / 180;
        const cluster = {
          items: [item],
          sumLat: itemLat,
          sumLng: itemLng,
          sumSinLng: Math.sin(lngRad),
          sumCosLng: Math.cos(lngRad),
          centroidLat: itemLat,
          centroidLng: itemLng,
          placeNorms: new Set(itemPlaceNorm ? [itemPlaceNorm] : []),
          hasManualLocked: itemIsManualLocked
        };
        clusters.push(cluster);
      } else {
        const lngRad = (itemLng * Math.PI) / 180;
        lastCluster.items.push(item);
        lastCluster.sumLat += itemLat;
        lastCluster.sumLng += itemLng;
        lastCluster.sumSinLng += Math.sin(lngRad);
        lastCluster.sumCosLng += Math.cos(lngRad);
        lastCluster.centroidLat = lastCluster.sumLat / lastCluster.items.length;
        lastCluster.centroidLng =
          lastCluster.sumSinLng === 0 && lastCluster.sumCosLng === 0
            ? lastCluster.sumLng / lastCluster.items.length
            : (Math.atan2(lastCluster.sumSinLng, lastCluster.sumCosLng) * 180) / Math.PI;
        if (itemPlaceNorm) lastCluster.placeNorms.add(itemPlaceNorm);
        if (itemIsManualLocked) lastCluster.hasManualLocked = true;
      }
    }

    const occurrenceBySlug = {};
    let stops = clusters.map((cluster, idx) => {
      const index = idx + 1;
      const indexLabel = String(index).padStart(2, '0');
      const lat = Number(cluster.centroidLat.toFixed(6));
      const lng = Number(cluster.centroidLng.toFixed(6));

      // Pick dominant normalized place metadata from items
      const counts = new Map();
      let bestCandidate = null;
      for (let i = 0; i < cluster.items.length; i++) {
        const it = cluster.items[i];
        const candMeta = it.normMeta && it.normMeta.placeName ? it.normMeta : it.data;
        if (candMeta && candMeta.placeName) {
          const k = normalizeStr(candMeta.placeName);
          const prev = counts.get(k) || { count: 0, sample: candMeta };
          prev.count += 1;
          counts.set(k, prev);
          if (!bestCandidate || prev.count > bestCandidate.count) {
            bestCandidate = prev;
          }
        }
      }

      const meta = resolvePlaceMetadata(lat, lng, bestCandidate ? bestCandidate.sample : null);
      const baseSlug = slugify(meta.placeName);
      occurrenceBySlug[baseSlug] = (occurrenceBySlug[baseSlug] || 0) + 1;
      const key = `${baseSlug}-${occurrenceBySlug[baseSlug]}`;

      const override = stopOverrides[key] || stopOverrides[indexLabel] || {};

      const subPlaces = [];
      const seenSubPlaces = new Set();
      const metaPlaceNorm = normalizeStr(meta.placeName);
      let mainPhotoCount = 0;
      const subPhotoMap = new Map();

      for (let i = 0; i < cluster.items.length; i++) {
        const it = cluster.items[i];
        const sp = it.subPlace ? String(it.subPlace).trim() : '';
        const spNorm = normalizeStr(sp);

        if (it.kind === 'photo') {
          if (!spNorm || spNorm === metaPlaceNorm) {
            mainPhotoCount += 1;
          } else {
            const existing = subPhotoMap.get(spNorm);
            if (existing) {
              existing.count += 1;
            } else {
              subPhotoMap.set(spNorm, { label: sp, count: 1, isMain: false });
            }
          }
        }

        if (!sp) continue;
        if (!spNorm || spNorm === metaPlaceNorm || seenSubPlaces.has(spNorm)) continue;
        seenSubPlaces.add(spNorm);
        subPlaces.push(sp);
      }

      const subDestinations = [];
      if (subPhotoMap.size > 0) {
        if (mainPhotoCount > 0) {
          subDestinations.push({
            label: `${meta.placeName} ciudad`,
            count: mainPhotoCount,
            isMain: true
          });
        }
        subPhotoMap.forEach((entry) => {
          subDestinations.push({
            label: entry.label,
            count: entry.count,
            isMain: false
          });
        });
      }

      const stopPhotos = [];
      const stopNotes = [];
      let startAt = '';
      let endAt = '';
      let minMs = Infinity;
      let maxMs = -Infinity;

      for (let i = 0; i < cluster.items.length; i++) {
        const it = cluster.items[i];
        if (it.kind === 'photo') stopPhotos.push(it.data);
        if (it.kind === 'note') stopNotes.push(it.data);
        if (Number.isFinite(it.timeMs)) {
          if (it.timeMs < minMs) {
            minMs = it.timeMs;
            startAt = it.iso;
          }
          if (it.timeMs > maxMs) {
            maxMs = it.timeMs;
            endAt = it.iso;
          }
        } else if (!startAt && it.iso) {
          startAt = it.iso;
          endAt = it.iso;
        }
      }

      const title = override.customTitle ? String(override.customTitle).trim() : meta.placeName;
      const coverPhotoId =
        override.coverPhotoId && stopPhotos.some((p) => p.id === override.coverPhotoId)
          ? override.coverPhotoId
          : stopPhotos.length > 0
            ? stopPhotos[0].id
            : null;

      return {
        index,
        indexLabel,
        key,
        placeName: meta.placeName,
        subPlaces,
        subDestinations,
        title,
        customTitle: override.customTitle || null,
        region: meta.region,
        country: meta.country,
        countryCode: meta.countryCode,
        code: meta.code,
        flag: meta.flag,
        lat,
        lng,
        dms: ViajeGeo ? ViajeGeo.formatDMS(lat, lng) : '',
        startAt,
        endAt,
        startMs: Number.isFinite(minMs) ? minMs : null,
        endMs: Number.isFinite(maxMs) ? maxMs : null,
        photos: stopPhotos,
        notes: stopNotes,
        coverPhotoId,
        nextTransportOverride: override.nextTransport || null
      };
    });

    // Attach non-located notes to matching stop by stopKey or nearest timestamp
    const orphanNotes = [];
    for (let i = 0; i < nonLocatedNotes.length; i++) {
      const n = nonLocatedNotes[i];
      let targetStop = null;
      if (n.stopKey) {
        targetStop = stops.find((s) => s.key === n.stopKey || s.indexLabel === n.stopKey) || null;
      }
      if (!targetStop && stops.length > 0) {
        const nMs = parseDateMs(n.takenAt || n.createdAt);
        if (Number.isFinite(nMs)) {
          let bestDist = Infinity;
          for (let j = 0; j < stops.length; j++) {
            const s = stops[j];
            if (s.startMs != null && s.endMs != null) {
              if (nMs >= s.startMs && nMs <= s.endMs) {
                targetStop = s;
                break;
              }
              const d = Math.min(Math.abs(nMs - s.startMs), Math.abs(nMs - s.endMs));
              if (d < bestDist) {
                bestDist = d;
                targetStop = s;
              }
            }
          }
        }
      }
      if (targetStop) {
        targetStop.notes.push(n);
      } else {
        orphanNotes.push(n);
      }
    }

    const rawExInfoByStop = new Map();
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      const exInfo = findExcursionParentForStop(s, itineraryRanges, rangeById);
      if (exInfo && exInfo.parentMeta && exInfo.parentRange) {
        s.isExcursion = true;
        s.parentStopName = exInfo.parentMeta.placeName;
        s.parentRangeId = exInfo.parentRange.id != null ? exInfo.parentRange.id : null;
        rawExInfoByStop.set(s, exInfo);
      }
    }

    // Ensure every excursion stop has its base stop immediately before it (or earlier in the same parent range window)
    let reorderIdx = 0;
    while (reorderIdx < stops.length) {
      const exStop = stops[reorderIdx];
      const exInfo = rawExInfoByStop.get(exStop);
      if (!exInfo) {
        reorderIdx += 1;
        continue;
      }

      const parentRange = exInfo.parentRange;
      const parentMeta = exInfo.parentMeta;
      const parentNorm = normalizeStr(parentMeta.placeName);
      const parentBounds = exInfo.parentBounds || getRangeTimeBounds(parentRange);

      const isStopInParentWindow = (cand) => {
        if (!cand || cand.isExcursion || normalizeStr(cand.placeName) !== parentNorm) return false;
        if (!parentBounds) return true;
        const cStart = Number.isFinite(cand.startMs) ? cand.startMs : parseDateMs(cand.startAt);
        const cEnd = Number.isFinite(cand.endMs) ? cand.endMs : cStart;
        if (!Number.isFinite(cStart)) return true;
        const effEnd = Number.isFinite(cEnd) ? cEnd : cStart;
        return effEnd >= parentBounds.startMs && cStart <= parentBounds.endMs;
      };

      let hasEarlierBase = false;
      for (let j = reorderIdx - 1; j >= 0; j--) {
        if (isStopInParentWindow(stops[j])) {
          hasEarlierBase = true;
          break;
        }
        // Also treat an immediately preceding same-place base stop (only separated by excursions of this parent) as base
        const candEx = rawExInfoByStop.get(stops[j]);
        if (candEx && candEx.parentMeta && normalizeStr(candEx.parentMeta.placeName) === parentNorm) {
          continue;
        }
        if (!stops[j].isExcursion && normalizeStr(stops[j].placeName) === parentNorm) {
          hasEarlierBase = true;
        }
        break;
      }

      if (hasEarlierBase) {
        reorderIdx += 1;
        continue;
      }

      let laterBaseIdx = -1;
      for (let k = reorderIdx + 1; k < stops.length; k++) {
        if (isStopInParentWindow(stops[k])) {
          laterBaseIdx = k;
          break;
        }
      }

      if (laterBaseIdx !== -1) {
        // Case A: Move later base stop immediately before exStop
        const baseStop = stops.splice(laterBaseIdx, 1)[0];
        const rangeStartMs = parentBounds ? parentBounds.startMs : parseDateMs(parentRange.startAt);
        const baseStartMs = Number.isFinite(baseStop.startMs) ? baseStop.startMs : parseDateMs(baseStop.startAt);
        if (Number.isFinite(rangeStartMs) && (!Number.isFinite(baseStartMs) || rangeStartMs < baseStartMs)) {
          baseStop.startMs = rangeStartMs;
          baseStop.startAt = (parentBounds && parentBounds.startAt) || parentRange.startAt || msToWallIso(rangeStartMs);
        }
        stops.splice(reorderIdx, 0, baseStop);
        reorderIdx += 2;
        continue;
      }

      // Case B: 0 photos in base stop -> insert lightweight range-base stop before exStop
      const pCoords = exInfo.parentCoords || resolveRangeCoords(parentRange, itineraryRanges, 0);
      if (pCoords) {
        const pLat = Number(pCoords.lat.toFixed(6));
        const pLng = Number(pCoords.lng.toFixed(6));
        const rawStartMs = parentBounds ? parentBounds.startMs : parseDateMs(parentRange.startAt);
        const rawEndMs = parentBounds ? parentBounds.endMs : parseDateMs(parentRange.endAt);
        const baseStop = {
          index: 0,
          indexLabel: '',
          key: '',
          placeName: parentMeta.placeName,
          subPlaces: [],
          subDestinations: [],
          title: parentMeta.placeName,
          customTitle: null,
          region: parentMeta.region || '',
          country: parentMeta.country || '',
          countryCode: parentMeta.countryCode || '',
          code: parentMeta.code || '',
          flag: parentMeta.flag || '',
          lat: pLat,
          lng: pLng,
          dms: ViajeGeo ? ViajeGeo.formatDMS(pLat, pLng) : '',
          startAt: (parentBounds && parentBounds.startAt) || parentRange.startAt || '',
          endAt: (parentBounds && parentBounds.endAt) || parentRange.endAt || '',
          startMs: Number.isFinite(rawStartMs) ? rawStartMs : null,
          endMs: Number.isFinite(rawEndMs) ? rawEndMs : null,
          photos: [],
          notes: [],
          coverPhotoId: null,
          nextTransportOverride: null,
          isRangeBase: true
        };
        stops.splice(reorderIdx, 0, baseStop);
        reorderIdx += 2;
        continue;
      }

      reorderIdx += 1;
    }

    // Re-index stops cleanly after any base-before-excursion reordering/insertions
    const reindexOccurrenceBySlug = {};
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      const index = i + 1;
      const indexLabel = String(index).padStart(2, '0');
      const baseSlug = slugify(s.placeName);
      reindexOccurrenceBySlug[baseSlug] = (reindexOccurrenceBySlug[baseSlug] || 0) + 1;
      const key = `${baseSlug}-${reindexOccurrenceBySlug[baseSlug]}`;
      s.index = index;
      s.indexLabel = indexLabel;
      s.key = key;

      const override = stopOverrides[key] || stopOverrides[indexLabel] || {};
      s.customTitle = override.customTitle || null;
      s.title = override.customTitle ? String(override.customTitle).trim() : s.placeName;
      s.nextTransportOverride = override.nextTransport || null;
      const stopPhotos = Array.isArray(s.photos) ? s.photos : [];
      s.coverPhotoId =
        override.coverPhotoId && stopPhotos.some((p) => p.id === override.coverPhotoId)
          ? override.coverPhotoId
          : stopPhotos.length > 0
            ? stopPhotos[0].id
            : null;
    }

    const excursionInfoByStopObj = new Map();
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      const exInfo = rawExInfoByStop.get(s);
      if (exInfo && exInfo.parentMeta && exInfo.parentRange) {
        const parentNorm = normalizeStr(exInfo.parentMeta.placeName);
        let baseStop = null;
        for (let j = i - 1; j >= 0; j--) {
          if (normalizeStr(stops[j].placeName) === parentNorm) {
            baseStop = stops[j];
            break;
          }
        }
        s.isExcursion = true;
        s.parentStopName = exInfo.parentMeta.placeName;
        s.parentRangeId = exInfo.parentRange.id != null ? exInfo.parentRange.id : null;
        s.parentStopKey = baseStop ? baseStop.key : null;
        excursionInfoByStopObj.set(s, { exInfo, baseStop });
      }
    }

    if (stopLocks.length > 0) {
      let insertedPlaceholders = false;
      const usedStopKeys = new Set(stops.map((s) => s.key));
      for (let i = 0; i < stopLocks.length; i++) {
        const lock = stopLocks[i];
        if (!lock || typeof lock !== 'object') continue;
        if (!lock.isLocked || lock.unlockedAt) continue;
        const alreadyExists = stops.some((s) => Boolean(matchStopLock(s, [lock])));
        if (alreadyExists) continue;
        if (!hasValidCoords(lock)) continue;

        const lat = Number(lock.lat);
        const lng = Number(lock.lng);
        const displayTitle = lock.displayTitle || lock.placeNorm || '';
        const normKeyPart = normalizePlaceLockKey(lock.placeNorm || lock.displayTitle) || 'parada';
        const baseKey = lock.stopKey || `locked-${normKeyPart}`;
        let key = baseKey;
        if (usedStopKeys.has(key)) {
          const idSuffix = lock.id != null && String(lock.id).trim() !== '' ? slugify(String(lock.id)) : '';
          if (idSuffix && !usedStopKeys.has(`${baseKey}-${idSuffix}`)) {
            key = `${baseKey}-${idSuffix}`;
          } else {
            let suffix = 2;
            while (usedStopKeys.has(`${baseKey}-${suffix}`)) suffix += 1;
            key = `${baseKey}-${suffix}`;
          }
        }
        usedStopKeys.add(key);
        const startAt = lock.startAt || '';
        const parsedStartMs = parseDateMs(startAt);
        const startMs = Number.isFinite(parsedStartMs) ? parsedStartMs : null;
        const meta = resolvePlaceMetadata(lat, lng, {
          placeName: displayTitle,
          country: lock.country || '',
          countryCode: lock.countryCode || '',
          code: lock.code || '',
          flag: lock.flag || ''
        });

        stops.push({
          index: stops.length + 1,
          indexLabel: String(stops.length + 1).padStart(2, '0'),
          key,
          placeName: displayTitle,
          subPlaces: [],
          subDestinations: [],
          title: displayTitle,
          customTitle: null,
          region: lock.region || meta.region || '',
          country: lock.country || meta.country || '',
          countryCode: lock.countryCode || meta.countryCode || '',
          code: lock.code || meta.code || '',
          flag: lock.flag || meta.flag || '',
          lat,
          lng,
          dms: ViajeGeo ? ViajeGeo.formatDMS(lat, lng) : '',
          startAt,
          endAt: startAt,
          startMs,
          endMs: startMs,
          photos: [],
          notes: [],
          coverPhotoId: null,
          nextTransportOverride: null,
          isLockedPlaceholder: true,
          isLocked: true,
          lockInfo: {
            id: lock.id,
            isLocked: true,
            unlockedAt: null,
            clueText: lock.clueText || '',
            photoCount: Number(lock.photoCount) || 0,
            noteCount: Number(lock.noteCount) || 0,
            hasPendingRequest: Boolean(lock.hasPendingRequest),
            lastRequestStatus: lock.lastRequestStatus || null,
            lastRequestReviewedAt: lock.lastRequestReviewedAt || null,
            placeNorm: lock.placeNorm,
            displayTitle: lock.displayTitle,
            stopKey: lock.stopKey
          }
        });
        insertedPlaceholders = true;
      }

      if (insertedPlaceholders) {
        const hasFinitePlaceholder = stops.some((s) => s.isLockedPlaceholder && Number.isFinite(s.startMs));
        if (hasFinitePlaceholder) {
          const indexed = stops.map((s, idx) => ({ s, idx }));
          indexed.sort((a, b) => {
            const aMs = Number.isFinite(a.s.startMs) ? a.s.startMs : parseDateMs(a.s.startAt);
            const bMs = Number.isFinite(b.s.startMs) ? b.s.startMs : parseDateMs(b.s.startAt);
            const aFinite = Number.isFinite(aMs);
            const bFinite = Number.isFinite(bMs);
            if (aFinite && bFinite) {
              if (aMs !== bMs) return aMs - bMs;
              return a.idx - b.idx;
            }
            if (aFinite !== bFinite) return aFinite ? -1 : 1;
            return a.idx - b.idx;
          });
          stops = indexed.map((entry) => entry.s);
        } else {
          const withDate = [];
          const withoutDate = [];
          for (let i = 0; i < stops.length; i++) {
            const s = stops[i];
            const ms = Number.isFinite(s.startMs) ? s.startMs : parseDateMs(s.startAt);
            if (Number.isFinite(ms)) withDate.push(s);
            else withoutDate.push(s);
          }
          stops = withDate.concat(withoutDate);
        }
        for (let i = 0; i < stops.length; i++) {
          const index = i + 1;
          stops[i].index = index;
          stops[i].indexLabel = String(index).padStart(2, '0');
        }
      }

      for (let i = 0; i < stops.length; i++) {
        const stop = stops[i];
        const matchedLock = matchStopLock(stop, stopLocks);
        if (matchedLock) {
          stop.lockInfo = {
            id: matchedLock.id,
            isLocked: Boolean(matchedLock.isLocked),
            unlockedAt: matchedLock.unlockedAt || null,
            clueText: matchedLock.clueText || '',
            photoCount: Number(matchedLock.photoCount) || 0,
            noteCount: Number(matchedLock.noteCount) || 0,
            hasPendingRequest: Boolean(matchedLock.hasPendingRequest),
            lastRequestStatus: matchedLock.lastRequestStatus || null,
            lastRequestReviewedAt: matchedLock.lastRequestReviewedAt || null,
            placeNorm: matchedLock.placeNorm,
            displayTitle: matchedLock.displayTitle,
            stopKey: matchedLock.stopKey
          };
          stop.isLocked = Boolean(matchedLock.isLocked && !matchedLock.unlockedAt);
        }
      }
    }

    function toEndpointSummary(stop) {
      return {
        key: stop.key,
        index: stop.index,
        indexLabel: stop.indexLabel,
        placeName: stop.placeName,
        title: stop.title,
        code: stop.code,
        lat: stop.lat,
        lng: stop.lng
      };
    }

    function createSegmentObj(fromStop, toStop, rawKm, transport, extra) {
      const km = Math.round(rawKm);
      const stableKey = buildStableLegKey(fromStop.placeName, toStop.placeName);
      return Object.assign(
        {
          id: `seg-${fromStop.indexLabel}-${toStop.indexLabel}`,
          stableKey,
          from: toEndpointSummary(fromStop),
          to: toEndpointSummary(toStop),
          fromKey: fromStop.key,
          toKey: toStop.key,
          fromIndex: fromStop.index,
          toIndex: toStop.index,
          fromName: fromStop.title,
          toName: toStop.title,
          fromPlaceName: fromStop.placeName,
          toPlaceName: toStop.placeName,
          fromCode: fromStop.code,
          toCode: toStop.code,
          fromLatLng: { lat: fromStop.lat, lng: fromStop.lng },
          toLatLng: { lat: toStop.lat, lng: toStop.lng },
          km,
          transport,
          transportLabel: (TRANSPORT_MODES[transport] && TRANSPORT_MODES[transport].label) || 'Viaje'
        },
        extra || {}
      );
    }

    function resolveExplicitOverrideTransport(fromStop, toStop, extraFromStop, requireExactTarget = false) {
      const stableKey = buildStableLegKey(fromStop.placeName, toStop.placeName);
      const toPlaceKey = normalizeLegKeyPart(toStop.placeName);
      const stableOverride = stopOverrides[stableKey];
      if (stableOverride && stableOverride.nextTransport && TRANSPORT_MODES[stableOverride.nextTransport]) {
        return stableOverride.nextTransport;
      }

      const fromOverride = stopOverrides[fromStop.key] || stopOverrides[fromStop.indexLabel];
      const fromTargetMatches =
        fromOverride &&
        (requireExactTarget
          ? fromOverride.nextTransportTo === toPlaceKey
          : (!fromOverride.nextTransportTo || fromOverride.nextTransportTo === toPlaceKey));
      if (
        fromOverride &&
        fromOverride.nextTransport &&
        TRANSPORT_MODES[fromOverride.nextTransport] &&
        fromTargetMatches
      ) {
        return fromOverride.nextTransport;
      }

      if (extraFromStop) {
        const extraOverride = stopOverrides[extraFromStop.key] || stopOverrides[extraFromStop.indexLabel];
        if (
          extraOverride &&
          extraOverride.nextTransport &&
          TRANSPORT_MODES[extraOverride.nextTransport] &&
          extraOverride.nextTransportTo === toPlaceKey
        ) {
          return extraOverride.nextTransport;
        }
      }

      return null;
    }

    function resolveReturnExcursionTransport(excursionStop, exInfo, rawRetKm) {
      const childRangeTransport =
        exInfo &&
        exInfo.childRange &&
        exInfo.childRange.arrivalTransport &&
        TRANSPORT_MODES[String(exInfo.childRange.arrivalTransport).trim()]
          ? String(exInfo.childRange.arrivalTransport).trim()
          : null;
      const prevSeg = segments.length > 0 ? segments[segments.length - 1] : null;
      const prevExcursionLegTransport =
        prevSeg && prevSeg.toKey === excursionStop.key && prevSeg.transport && TRANSPORT_MODES[prevSeg.transport]
          ? prevSeg.transport
          : null;
      return (
        childRangeTransport ||
        prevExcursionLegTransport ||
        findArrivalTransportForStop(excursionStop, itineraryRanges) ||
        inferTransportMode(rawRetKm)
      );
    }

    const segments = [];
    let totalKm = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      const from = stops[i];
      const to = stops[i + 1];
      const exMeta = excursionInfoByStopObj.get(from);
      const baseStop = exMeta && exMeta.baseStop ? exMeta.baseStop : null;
      const exInfo = exMeta ? exMeta.exInfo : null;

      if (
        baseStop &&
        exInfo &&
        normalizeStr(to.placeName) !== normalizeStr(baseStop.placeName) &&
        (exInfo.viaParentRangeId || exInfo.parentContinuesAfter)
      ) {
        // 1. Return arc: excursion -> base stop (e.g. Toledo -> Madrid)
        const rawRetKm = ViajeGeo ? ViajeGeo.distanceKm(from, baseStop) : 0;
        const retTransport =
          resolveExplicitOverrideTransport(from, baseStop, null) ||
          resolveReturnExcursionTransport(from, exInfo, rawRetKm);
        const retSeg = createSegmentObj(from, baseStop, rawRetKm, retTransport, {
          id: `seg-${from.indexLabel}-${baseStop.indexLabel}-ret`,
          isReturnArc: true
        });
        totalKm += retSeg.km;
        segments.push(retSeg);

        // 2. Onward arc: base stop -> next stop (e.g. Madrid -> Londres)
        const rawOnwardKm = ViajeGeo ? ViajeGeo.distanceKm(baseStop, to) : 0;
        const onwardTransport =
          resolveExplicitOverrideTransport(baseStop, to, from, true) ||
          findArrivalTransportForStop(to, itineraryRanges) ||
          inferTransportMode(rawOnwardKm);

        const onwardSeg = createSegmentObj(baseStop, to, rawOnwardKm, onwardTransport, {
          fromBaseStop: baseStop.placeName
        });
        totalKm += onwardSeg.km;
        segments.push(onwardSeg);
        continue;
      }

      const rawKm = ViajeGeo ? ViajeGeo.distanceKm(from, to) : 0;
      let transport = resolveExplicitOverrideTransport(from, to, null);
      if (!transport) {
        const isDirectReturnLeg = Boolean(
          from.isExcursion &&
          from.parentStopName &&
          normalizeStr(to.placeName) === normalizeStr(from.parentStopName)
        );
        if (isDirectReturnLeg) {
          transport = resolveReturnExcursionTransport(from, exInfo, rawKm);
        } else {
          const rangeArrivalTransport = findArrivalTransportForStop(to, itineraryRanges);
          transport = rangeArrivalTransport || inferTransportMode(rawKm);
        }
      }

      const seg = createSegmentObj(from, to, rawKm, transport);
      totalKm += seg.km;
      segments.push(seg);
    }

    const countries = [];
    const seenCountries = new Set();
    for (let i = 0; i < stops.length; i++) {
      const c = stops[i].country;
      if (c && !seenCountries.has(c)) {
        seenCountries.add(c);
        countries.push(c);
      }
    }

    let globalMinMs = Infinity;
    let globalMaxMs = -Infinity;
    for (let i = 0; i < timelineItems.length; i++) {
      const t = timelineItems[i].timeMs;
      if (Number.isFinite(t)) {
        if (t < globalMinMs) globalMinMs = t;
        if (t > globalMaxMs) globalMaxMs = t;
      }
    }

    const daySpan =
      Number.isFinite(globalMinMs) && Number.isFinite(globalMaxMs)
        ? Math.max(1, Math.floor((globalMaxMs - globalMinMs) / 86400000) + 1)
        : 0;

    return {
      stops,
      segments,
      pendingPhotos,
      locatedPhotos,
      notes: activeNotes,
      orphanNotes,
      stats: {
        totalKm,
        stopCount: stops.length,
        countryCount: countries.length,
        countries,
        photoCount: activePhotos.length,
        locatedPhotoCount: locatedPhotos.length,
        pendingPhotoCount: pendingPhotos.length,
        noteCount: activeNotes.length,
        daySpan
      }
    };
  }

  function groupStopsByCountry(stops = [], segments = []) {
    const stopList = Array.isArray(stops) ? stops : [];
    const segList = Array.isArray(segments) ? segments : [];
    if (stopList.length === 0) return [];

    const chapters = [];

    for (let i = 0; i < stopList.length; i++) {
      const s = stopList[i];
      if (!s) continue;

      const rawCode = s.countryCode ? String(s.countryCode).trim().toUpperCase() : '';
      const rawCountry = s.country ? String(s.country).trim() : '';
      const groupKey = rawCode || normalizeStr(rawCountry) || '__unknown__';

      const lastChapter = chapters.length > 0 ? chapters[chapters.length - 1] : null;
      if (!lastChapter || lastChapter._groupKey !== groupKey) {
        const flag = s.flag || (ViajeGeo && rawCode ? ViajeGeo.countryCodeToFlag(rawCode) : '');
        chapters.push({
          _groupKey: groupKey,
          country: rawCountry || rawCode || 'Sin país',
          countryCode: rawCode,
          flag: flag || '',
          stops: [s]
        });
      } else {
        lastChapter.stops.push(s);
        if (!lastChapter.country && rawCountry) lastChapter.country = rawCountry;
        if (!lastChapter.countryCode && rawCode) lastChapter.countryCode = rawCode;
        if (!lastChapter.flag && s.flag) lastChapter.flag = s.flag;
      }
    }

    return chapters.map((ch) => {
      let photoCount = 0;
      let noteCount = 0;
      let minMs = Infinity;
      let maxMs = -Infinity;
      let startAt = '';
      let endAt = '';
      let fallbackStart = '';
      let fallbackEnd = '';

      const stopKeys = new Set();
      const stopIndices = new Set();
      const stopNames = new Set();

      for (let i = 0; i < ch.stops.length; i++) {
        const s = ch.stops[i];
        if (s.key) stopKeys.add(s.key);
        if (s.index !== undefined && s.index !== null) stopIndices.add(s.index);
        const sName = normalizeStr(s.title || s.placeName);
        if (sName) stopNames.add(sName);

        photoCount += Array.isArray(s.photos)
          ? s.photos.length
          : (Number.isFinite(Number(s.photoCount)) ? Number(s.photoCount) : 0);
        noteCount += Array.isArray(s.notes)
          ? s.notes.length
          : (Number.isFinite(Number(s.noteCount)) ? Number(s.noteCount) : 0);

        const sStart = s.startAt || '';
        const sEnd = s.endAt || s.startAt || '';
        if (!fallbackStart && sStart) fallbackStart = sStart;
        if (sEnd) fallbackEnd = sEnd;

        const sStartMs = Number.isFinite(s.startMs) ? s.startMs : parseDateMs(sStart);
        const sEndMs = Number.isFinite(s.endMs) ? s.endMs : parseDateMs(sEnd);

        if (Number.isFinite(sStartMs) && sStartMs < minMs) {
          minMs = sStartMs;
          startAt = sStart || msToWallIso(sStartMs);
        }
        if (Number.isFinite(sEndMs) && sEndMs > maxMs) {
          maxMs = sEndMs;
          endAt = sEnd || msToWallIso(sEndMs);
        }
      }

      if (!startAt) startAt = fallbackStart;
      if (!endAt) endAt = fallbackEnd || startAt;

      let internalKm = 0;
      if (ch.stops.length > 1 && segList.length > 0) {
        for (let i = 0; i < segList.length; i++) {
          const seg = segList[i];
          if (!seg) continue;
          const byKey =
            seg.fromKey &&
            seg.toKey &&
            stopKeys.has(seg.fromKey) &&
            stopKeys.has(seg.toKey);
          const byIndex =
            !byKey &&
            seg.fromIndex !== undefined &&
            seg.toIndex !== undefined &&
            stopIndices.has(seg.fromIndex) &&
            stopIndices.has(seg.toIndex);
          const byName =
            !byKey &&
            !byIndex &&
            seg.fromKey == null &&
            seg.fromIndex == null &&
            seg.fromName &&
            seg.toName &&
            stopNames.has(normalizeStr(seg.fromName)) &&
            stopNames.has(normalizeStr(seg.toName));

          if (byKey || byIndex || byName) {
            internalKm += Number(seg.km) || 0;
          }
        }
      }

      return {
        country: ch.country,
        countryCode: ch.countryCode,
        flag: ch.flag,
        stops: ch.stops,
        photoCount,
        noteCount,
        internalKm,
        startAt,
        endAt
      };
    });
  }

  const SENSITIVE_KEY_RE = /^(?:token|accessToken|refreshToken|apiKey|secret|password|privateKey|auth|credentials|editKey|shareSecret|writerToken|ownerKey|ownerId|owner_id|icloudSharedAlbumUrl|icloudLastSyncSummary|icloudLastSyncAt|icloudAlbumToken)$/i;

  function stripSensitiveRecursive(node, ancestors) {
    if (!node || typeof node !== 'object') {
      return node;
    }
    if (node instanceof Date) {
      return new Date(node.getTime());
    }
    const seen = ancestors || new WeakSet();
    if (seen.has(node)) {
      return undefined;
    }
    seen.add(node);
    try {
      if (Array.isArray(node)) {
        const out = [];
        for (let i = 0; i < node.length; i++) {
          const item = node[i];
          if (item && typeof item === 'object' && seen.has(item)) {
            out.push(null);
          } else {
            out.push(stripSensitiveRecursive(item, seen));
          }
        }
        return out;
      }
      const out = {};
      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (SENSITIVE_KEY_RE.test(k)) continue;
        const val = node[k];
        if (val && typeof val === 'object' && seen.has(val)) continue;
        out[k] = stripSensitiveRecursive(val, seen);
      }
      return out;
    } finally {
      seen.delete(node);
    }
  }

  function sanitizeTripForReadOnly(exportBundle) {
    if (!exportBundle || typeof exportBundle !== 'object') {
      return { readOnly: true };
    }
    const cleaned = stripSensitiveRecursive(exportBundle);
    cleaned.readOnly = true;
    if (cleaned.trip && typeof cleaned.trip === 'object') {
      cleaned.trip.readOnly = true;
    }
    return cleaned;
  }

  function svgToDataUrl(svg) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.trim());
  }

  function createEditorialPosterSvg(opts) {
    const { bgTop, bgBottom, sunColor, accent1, accent2, title, subtitle, badge, artwork } = opts;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 560" width="800" height="560">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${bgTop}"/>
      <stop offset="68%" stop-color="${bgBottom}"/>
      <stop offset="100%" stop-color="${accent1}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="46%">
      <stop offset="0%" stop-color="${sunColor}" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${sunColor}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="560" fill="url(#sky)"/>
  <circle cx="400" cy="215" r="195" fill="url(#glow)"/>
  ${artwork}
  <rect x="26" y="24" width="136" height="32" rx="16" fill="#0f172a" fill-opacity="0.58"/>
  <text x="94" y="45" text-anchor="middle" font-family="Georgia, serif" font-size="13" letter-spacing="2" fill="#f8fafc">${badge}</text>
  <rect x="0" y="468" width="800" height="92" fill="#0b1120" fill-opacity="0.52"/>
  <text x="36" y="512" font-family="Georgia, serif" font-size="30" font-weight="bold" fill="#fefce8">${title}</text>
  <text x="36" y="538" font-family="system-ui, sans-serif" font-size="14" letter-spacing="1.5" fill="${accent2}">${subtitle}</text>
</svg>`;
  }

  function createSampleTripData() {
    const posters = {
      talca: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#1e1b4b',
          bgBottom: '#f97316',
          sunColor: '#fde047',
          accent1: '#fb923c',
          accent2: '#fed7aa',
          badge: '01 · CHL',
          title: 'Talca · Cordillera al Alba',
          subtitle: 'VALLE DEL MAULE · KILÓMETRO CERO',
          artwork: `
            <circle cx="520" cy="185" r="56" fill="#fef08a"/>
            <polygon points="0,468 140,260 280,380 430,210 610,370 740,255 800,330 800,468" fill="#312e81"/>
            <polygon points="430,210 478,272 440,268 418,292 392,262" fill="#f8fafc" fill-opacity="0.86"/>
            <polygon points="140,260 176,312 145,305 122,324 106,304" fill="#f8fafc" fill-opacity="0.72"/>
            <path d="M0,415 Q220,385 420,425 T800,405 L800,468 L0,468 Z" fill="#1e293b"/>
            <path d="M80,468 C260,442 480,440 720,468 Z" fill="#475569" fill-opacity="0.65"/>
          `
        })
      ),
      curico: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#064e3b',
          bgBottom: '#eab308',
          sunColor: '#fef08a',
          accent1: '#f59e0b',
          accent2: '#fde68a',
          badge: '02 · CUQ',
          title: 'Curicó · Lomas de Ruta 5',
          subtitle: 'VIÑEDOS Y CERROS DEL VALLE CENTRAL',
          artwork: `
            <circle cx="240" cy="190" r="52" fill="#fde047"/>
            <path d="M0,340 Q180,270 360,330 T800,310 L800,468 L0,468 Z" fill="#065f46"/>
            <path d="M0,390 Q240,330 500,390 T800,375 L800,468 L0,468 Z" fill="#047857"/>
            <path d="M350,468 L392,360 L412,360 L465,468 Z" fill="#1e293b"/>
            <line x1="402" y1="368" x2="402" y2="462" stroke="#facc15" stroke-width="4" stroke-dasharray="14 10"/>
          `
        })
      ),
      santiago: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#0f172a',
          bgBottom: '#0284c7',
          sunColor: '#bae6fd',
          accent1: '#38bdf8',
          accent2: '#bae6fd',
          badge: '03 · SCL',
          title: 'Santiago · Despegue Transatlántico',
          subtitle: 'CRUCE DE LOS ANDES RUMBO AL MEDITERRÁNEO',
          artwork: `
            <polygon points="0,468 110,310 230,390 380,245 550,385 690,280 800,370 800,468" fill="#1e293b"/>
            <polygon points="380,245 426,306 392,298 370,320 344,292" fill="#e2e8f0"/>
            <path d="M135,235 Q360,180 610,128" fill="none" stroke="#f8fafc" stroke-width="3" stroke-dasharray="8 8" stroke-opacity="0.7"/>
            <path d="M585,134 L635,118 L612,142 L624,154 L596,144 Z" fill="#f8fafc"/>
          `
        })
      ),
      barcelonaSagrada: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#312e81',
          bgBottom: '#ec4899',
          sunColor: '#fde68a',
          accent1: '#f97316',
          accent2: '#fbcfe8',
          badge: '04 · BCN',
          title: 'Barcelona · Agujas de Gaudí',
          subtitle: 'TEMPLO EXPIATORIO DE LA SAGRADA FAMILIA',
          artwork: `
            <circle cx="610" cy="175" r="54" fill="#fde047" fill-opacity="0.88"/>
            <rect x="260" y="310" width="280" height="158" fill="#4c1d95"/>
            <polygon points="285,310 305,135 325,310" fill="#7c2d12"/>
            <polygon points="340,310 362,102 384,310" fill="#9a3412"/>
            <polygon points="416,310 438,102 460,310" fill="#9a3412"/>
            <polygon points="475,310 495,135 515,310" fill="#7c2d12"/>
            <circle cx="305" cy="130" r="8" fill="#fde047"/>
            <circle cx="362" cy="96" r="10" fill="#fde047"/>
            <circle cx="438" cy="96" r="10" fill="#fde047"/>
            <circle cx="495" cy="130" r="8" fill="#fde047"/>
          `
        })
      ),
      barcelonaBorn: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#134e4a',
          bgBottom: '#f59e0b',
          sunColor: '#fef3c7',
          accent1: '#d97706',
          accent2: '#fde68a',
          badge: '04 · BCN',
          title: 'El Born · Arcos de Piedra',
          subtitle: 'BARRIO GÓTICO Y PASEO DEL BORN',
          artwork: `
            <rect x="70" y="180" width="660" height="288" fill="#292524"/>
            <path d="M120,468 L120,300 A75,75 0 0 1 270,300 L270,468 Z" fill="#f59e0b" fill-opacity="0.78"/>
            <path d="M325,468 L325,300 A75,75 0 0 1 475,300 L475,468 Z" fill="#fbbf24" fill-opacity="0.86"/>
            <path d="M530,468 L530,300 A75,75 0 0 1 680,300 L680,468 Z" fill="#f59e0b" fill-opacity="0.78"/>
            <circle cx="400" cy="275" r="16" fill="#fef3c7"/>
          `
        })
      ),
      madrid: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#4c0519',
          bgBottom: '#fb7185',
          sunColor: '#fef08a',
          accent1: '#f43f5e',
          accent2: '#fecdd3',
          badge: '05 · MAD',
          title: 'Madrid · Puerta de Alcalá',
          subtitle: 'CREPÚSCULO SOBRE EL PARQUE DEL RETIRO',
          artwork: `
            <circle cx="400" cy="210" r="64" fill="#fde047" fill-opacity="0.9"/>
            <rect x="150" y="250" width="500" height="218" fill="#881337"/>
            <rect x="135" y="232" width="530" height="22" fill="#9f1239"/>
            <polygon points="340,232 400,190 460,232" fill="#be123c"/>
            <path d="M210,468 L210,335 A35,35 0 0 1 280,335 L280,468 Z" fill="#fef08a" fill-opacity="0.65"/>
            <path d="M350,468 L350,315 A50,50 0 0 1 450,315 L450,468 Z" fill="#fef08a" fill-opacity="0.85"/>
            <path d="M520,468 L520,335 A35,35 0 0 1 590,335 L590,468 Z" fill="#fef08a" fill-opacity="0.65"/>
          `
        })
      ),
      paris: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#0f172a',
          bgBottom: '#6366f1',
          sunColor: '#fda4af',
          accent1: '#a855f7',
          accent2: '#e9d5ff',
          badge: '06 · PAR',
          title: 'París · Torre Eiffel y el Sena',
          subtitle: 'HORA AZUL EN CHAMP DE MARS',
          artwork: `
            <circle cx="560" cy="175" r="48" fill="#fda4af"/>
            <polygon points="400,72 382,250 342,360 302,440 344,440 375,375 425,375 456,440 498,440 458,360 418,250" fill="#1e1b4b"/>
            <rect x="352" y="255" width="96" height="12" fill="#312e81"/>
            <rect x="330" y="348" width="140" height="14" fill="#312e81"/>
            <rect x="0" y="438" width="800" height="32" fill="#1e293b"/>
            <line x1="180" y1="452" x2="620" y2="452" stroke="#818cf8" stroke-width="3" stroke-opacity="0.6"/>
          `
        })
      ),
      roma: svgToDataUrl(
        createEditorialPosterSvg({
          bgTop: '#451a03',
          bgBottom: '#ea580c',
          sunColor: '#fde68a',
          accent1: '#c2410c',
          accent2: '#fed7aa',
          badge: '07 · ROM',
          title: 'Roma · Arcos de Terracota',
          subtitle: 'ANFITEATRO FLAVIO AL ATARDECER',
          artwork: `
            <circle cx="220" cy="168" r="56" fill="#fef08a"/>
            <rect x="115" y="235" width="570" height="233" rx="8" fill="#9a3412"/>
            <rect x="115" y="310" width="570" height="10" fill="#7c2d12"/>
            <rect x="115" y="388" width="570" height="10" fill="#7c2d12"/>
            <path d="M165,305 L165,265 A24,24 0 0 1 213,265 L213,305 Z" fill="#fed7aa" fill-opacity="0.72"/>
            <path d="M265,305 L265,265 A24,24 0 0 1 313,265 L313,305 Z" fill="#fed7aa" fill-opacity="0.72"/>
            <path d="M375,305 L375,265 A24,24 0 0 1 423,265 L423,305 Z" fill="#fed7aa" fill-opacity="0.72"/>
            <path d="M485,305 L485,265 A24,24 0 0 1 533,265 L533,305 Z" fill="#fed7aa" fill-opacity="0.72"/>
            <path d="M585,305 L585,265 A24,24 0 0 1 633,265 L633,305 Z" fill="#fed7aa" fill-opacity="0.72"/>
            <path d="M165,384 L165,342 A24,24 0 0 1 213,342 L213,384 Z" fill="#fdba74" fill-opacity="0.65"/>
            <path d="M265,384 L265,342 A24,24 0 0 1 313,342 L313,384 Z" fill="#fdba74" fill-opacity="0.65"/>
            <path d="M375,384 L375,342 A24,24 0 0 1 423,342 L423,384 Z" fill="#fdba74" fill-opacity="0.65"/>
            <path d="M485,384 L485,342 A24,24 0 0 1 533,342 L533,384 Z" fill="#fdba74" fill-opacity="0.65"/>
            <path d="M585,384 L585,342 A24,24 0 0 1 633,342 L633,384 Z" fill="#fdba74" fill-opacity="0.65"/>
          `
        })
      )
    };

    const photos = [
      {
        id: 'sample-talca-01',
        fileName: 'DSCF0104_Talca_Alba.RAF',
        title: 'Amanecer frente a la Cordillera desde Talca',
        caption: 'Primer café con las maletas listas antes de tomar la Ruta 5 Sur.',
        takenAt: '2026-12-10T06:45:00',
        rawTakenAt: '2026-12-10T06:45:00',
        timeShiftMs: 0,
        lat: -35.4680,
        lng: -71.6880,
        placeName: 'Talca',
        region: 'Maule',
        country: 'Chile',
        countryCode: 'CL',
        code: 'TLC',
        flag: '🇨🇱',
        camera: 'FUJIFILM X-T5',
        focalLength: 23,
        fNumber: 4.0,
        exposureTime: '1/250s',
        iso: 200,
        cameraSpecs: '23mm · f/4 · 1/250s · ISO 200',
        formatLabel: 'RAW (.RAF)',
        thumbDataUrl: posters.talca,
        fullDataUrl: posters.talca,
        fingerprint: buildPhotoFingerprint('DSCF0104_Talca_Alba.RAF', 48210340, '2026-12-10T06:45:00')
      },
      {
        id: 'sample-curico-02',
        fileName: 'IMG_20261210_081500_Curico.jpg',
        title: 'Parada en Curicó rumbo al norte',
        caption: 'Cielo despejado entre viñedos y cerros del Maule norte.',
        takenAt: '2026-12-10T08:15:00',
        rawTakenAt: '2026-12-10T08:15:00',
        timeShiftMs: 0,
        lat: -34.9780,
        lng: -71.2250,
        placeName: 'Curicó',
        region: 'Maule',
        country: 'Chile',
        countryCode: 'CL',
        code: 'CUQ',
        flag: '🇨🇱',
        camera: 'Apple iPhone 16 Pro',
        focalLength: 24,
        fNumber: 1.78,
        exposureTime: '1/1200s',
        iso: 64,
        cameraSpecs: '24mm · f/1.8 · 1/1200s · ISO 64',
        formatLabel: 'JPEG',
        thumbDataUrl: posters.curico,
        fullDataUrl: posters.curico,
        fingerprint: buildPhotoFingerprint('IMG_20261210_081500_Curico.jpg', 4120540, '2026-12-10T08:15:00')
      },
      {
        id: 'sample-santiago-03',
        fileName: 'IMG_20261210_194000_SCL.CR3',
        title: 'Despegue sobre los Andes desde Santiago',
        caption: 'Vuelo nocturno directo desde Arturo Merino Benítez cruzando la cordillera.',
        takenAt: '2026-12-10T19:40:00',
        rawTakenAt: '2026-12-10T19:40:00',
        timeShiftMs: 0,
        lat: -33.3930,
        lng: -70.7858,
        placeName: 'Santiago',
        region: 'Metropolitana',
        country: 'Chile',
        countryCode: 'CL',
        code: 'SCL',
        flag: '🇨🇱',
        camera: 'Canon EOS R6 Mark II',
        focalLength: 35,
        fNumber: 2.8,
        exposureTime: '1/500s',
        iso: 800,
        cameraSpecs: '35mm · f/2.8 · 1/500s · ISO 800',
        formatLabel: 'RAW (.CR3)',
        thumbDataUrl: posters.santiago,
        fullDataUrl: posters.santiago,
        fingerprint: buildPhotoFingerprint('IMG_20261210_194000_SCL.CR3', 31890210, '2026-12-10T19:40:00')
      },
      {
        id: 'sample-barcelona-04',
        fileName: 'DSC04812_SagradaFamilia.ARW',
        title: 'Luz de la tarde en la Sagrada Familia',
        caption: 'Las torres brillando con el sol oblicuo del Mediterráneo.',
        takenAt: '2026-12-11T17:10:00',
        rawTakenAt: '2026-12-11T17:10:00',
        timeShiftMs: 0,
        lat: 41.4036,
        lng: 2.1744,
        placeName: 'Barcelona',
        region: 'Cataluña',
        country: 'España',
        countryCode: 'ES',
        code: 'BCN',
        flag: '🇪🇸',
        camera: 'SONY ILCE-7M4',
        focalLength: 28,
        fNumber: 5.6,
        exposureTime: '1/320s',
        iso: 160,
        cameraSpecs: '28mm · f/5.6 · 1/320s · ISO 160',
        formatLabel: 'RAW (.ARW)',
        thumbDataUrl: posters.barcelonaSagrada,
        fullDataUrl: posters.barcelonaSagrada,
        fingerprint: buildPhotoFingerprint('DSC04812_SagradaFamilia.ARW', 36100420, '2026-12-11T17:10:00')
      },
      {
        id: 'sample-barcelona-05',
        fileName: 'DSC04845_ElBorn.ARW',
        title: 'Arcos medievales en El Born',
        caption: 'Caminata sin rumbo por calles estrechas y galerías antiguas.',
        takenAt: '2026-12-12T11:30:00',
        rawTakenAt: '2026-12-12T11:30:00',
        timeShiftMs: 0,
        lat: 41.3851,
        lng: 2.1833,
        placeName: 'Barcelona',
        region: 'Cataluña',
        country: 'España',
        countryCode: 'ES',
        code: 'BCN',
        flag: '🇪🇸',
        camera: 'SONY ILCE-7M4',
        focalLength: 50,
        fNumber: 2.0,
        exposureTime: '1/400s',
        iso: 250,
        cameraSpecs: '50mm · f/2 · 1/400s · ISO 250',
        formatLabel: 'RAW (.ARW)',
        thumbDataUrl: posters.barcelonaBorn,
        fullDataUrl: posters.barcelonaBorn,
        fingerprint: buildPhotoFingerprint('DSC04845_ElBorn.ARW', 35920100, '2026-12-12T11:30:00')
      },
      {
        id: 'sample-madrid-06',
        fileName: 'DSCF0512_PuertaAlcala.RAF',
        title: 'Puerta de Alcalá al anochecer',
        caption: 'Llegada en tren AVE desde Sants directo al corazón de Madrid.',
        takenAt: '2026-12-15T18:45:00',
        rawTakenAt: '2026-12-15T18:45:00',
        timeShiftMs: 0,
        lat: 40.4200,
        lng: -3.6887,
        placeName: 'Madrid',
        region: 'Comunidad de Madrid',
        country: 'España',
        countryCode: 'ES',
        code: 'MAD',
        flag: '🇪🇸',
        camera: 'FUJIFILM X-T5',
        focalLength: 35,
        fNumber: 2.8,
        exposureTime: '1/125s',
        iso: 640,
        cameraSpecs: '35mm · f/2.8 · 1/125s · ISO 640',
        formatLabel: 'RAW (.RAF)',
        thumbDataUrl: posters.madrid,
        fullDataUrl: posters.madrid,
        fingerprint: buildPhotoFingerprint('DSCF0512_PuertaAlcala.RAF', 47550810, '2026-12-15T18:45:00')
      },
      {
        id: 'sample-paris-07',
        fileName: 'IMG_20261219_175500_Eiffel.CR3',
        title: 'Hora azul frente al Sena y la Torre Eiffel',
        caption: 'Luces encendiéndose sobre Champ de Mars bajo un frío invernal.',
        takenAt: '2026-12-19T17:55:00',
        rawTakenAt: '2026-12-19T17:55:00',
        timeShiftMs: 0,
        lat: 48.8584,
        lng: 2.2945,
        placeName: 'París',
        region: 'Île-de-France',
        country: 'Francia',
        countryCode: 'FR',
        code: 'PAR',
        flag: '🇫🇷',
        camera: 'Canon EOS R6 Mark II',
        focalLength: 24,
        fNumber: 4.0,
        exposureTime: '1/60s',
        iso: 1250,
        cameraSpecs: '24mm · f/4 · 1/60s · ISO 1250',
        formatLabel: 'RAW (.CR3)',
        thumbDataUrl: posters.paris,
        fullDataUrl: posters.paris,
        fingerprint: buildPhotoFingerprint('IMG_20261219_175500_Eiffel.CR3', 32410900, '2026-12-19T17:55:00')
      },
      {
        id: 'sample-roma-08',
        fileName: 'DSC06190_Coliseo.ARW',
        title: 'Arcos del Coliseo en tono terracota',
        caption: 'Cierre de la ruta europea recorriendo el Foro Romano al caer el sol.',
        takenAt: '2026-12-23T16:50:00',
        rawTakenAt: '2026-12-23T16:50:00',
        timeShiftMs: 0,
        lat: 41.8902,
        lng: 12.4922,
        placeName: 'Roma',
        region: 'Lacio',
        country: 'Italia',
        countryCode: 'IT',
        code: 'ROM',
        flag: '🇮🇹',
        camera: 'SONY ILCE-7M4',
        focalLength: 35,
        fNumber: 5.6,
        exposureTime: '1/200s',
        iso: 320,
        cameraSpecs: '35mm · f/5.6 · 1/200s · ISO 320',
        formatLabel: 'RAW (.ARW)',
        thumbDataUrl: posters.roma,
        fullDataUrl: posters.roma,
        fingerprint: buildPhotoFingerprint('DSC06190_Coliseo.ARW', 36840220, '2026-12-23T16:50:00')
      }
    ];

    const notes = [
      {
        id: 'note-01',
        title: 'Salida desde el Maule',
        body: 'Salimos temprano en auto desde Talca pasando por Curicó para llegar con holgura al terminal y luego al aeropuerto SCL.',
        takenAt: '2026-12-10T07:10:00',
        lat: -35.4264,
        lng: -71.6554,
        placeName: 'Talca',
        stopKey: 'talca-1'
      },
      {
        id: 'note-02',
        title: 'Primeros días en Barcelona',
        body: 'Caminata larga desde la Sagrada Familia hasta El Born; el clima templado de diciembre invita a recorrer todo a pie.',
        takenAt: '2026-12-12T13:00:00',
        lat: 41.3874,
        lng: 2.1686,
        placeName: 'Barcelona',
        stopKey: 'barcelona-1'
      },
      {
        id: 'note-03',
        title: 'Tramo en tren de alta velocidad',
        body: 'Trayecto de 2 horas y media en AVE entre Barcelona Sants y Madrid Atocha: paisajes secos de Aragón y Castilla.',
        takenAt: '2026-12-15T16:00:00',
        lat: 40.4168,
        lng: -3.7038,
        placeName: 'Madrid',
        stopKey: 'madrid-1'
      },
      {
        id: 'note-04',
        title: 'Epílogo italiano',
        body: 'Últimos atardeceres entre espresso, piedra travertina y callecitas de Trastevere antes de emprender el regreso.',
        takenAt: '2026-12-23T19:15:00',
        lat: 41.9028,
        lng: 12.4964,
        placeName: 'Roma',
        stopKey: 'roma-1'
      }
    ];

    const stopOverrides = {
      'talca-1': { nextTransport: 'car' },
      'curico-1': { nextTransport: 'bus' },
      'santiago-1': { nextTransport: 'flight' },
      'barcelona-1': { nextTransport: 'train' },
      'madrid-1': { nextTransport: 'flight' },
      'paris-1': { nextTransport: 'flight' }
    };

    const trip = {
      id: 'viaje-europa-2026',
      title: 'Bitácora · Chile a Europa',
      subtitle: 'Talca · Curicó · Santiago · Barcelona · Madrid · París · Roma',
      createdAt: '2026-12-10T06:00:00',
      readOnly: false
    };

    return {
      trip,
      photos,
      notes,
      stopOverrides
    };
  }

  const api = {
    TRANSPORT_MODES,
    FUTURE_CLOCK_THRESHOLD_MS,
    inferTransportMode,
    normalizeLegKeyPart,
    buildStableLegKey,
    normalizePlaceLockKey,
    matchStopLock,
    parseDateMs,
    buildPhotoFingerprint,
    computeClockDeltaMs,
    formatDeltaHuman,
    isSuspiciousFutureDate,
    shouldShiftPhotoByClockOffset,
    applyClockOffsetToPhotos,
    revertClockOffsetForCamera,
    hasValidCoords,
    isManualLocationSource,
    selectPhotosInTimeWindow,
    suggestLocationFromNeighbors,
    matchItineraryRange,
    deriveRangesFromStops,
    findNearbyParentRange,
    groupStopsByCountry,
    buildJourney,
    sanitizeTripForReadOnly,
    createSampleTripData
  };

  global.ViajeEngine = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

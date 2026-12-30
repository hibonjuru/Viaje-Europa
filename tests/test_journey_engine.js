'use strict';

const assert = require('assert');

// Load browser-compatible UMD/IIFE modules in dependency order
const ViajeGeo = require('../js/geo-data.js');
const ViajeEngine = require('../js/journey-engine.js');
const ViajeRaw = require('../js/raw-extractor.js');
const ViajeExif = require('../js/exif-processor.js');
const ViajeDetector = require('../js/location-detector.js');
const ViajeStorage = require('../js/storage.js');
const ViajeZip = require('../js/zip-importer.js');

const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

// ============================================================================
// Binary & Synthetic Fixture Helpers for RAW / EXIF / JPEG Tests
// ============================================================================

function writeU16BE(arr, off, val) {
  arr[off] = (val >>> 8) & 0xff;
  arr[off + 1] = val & 0xff;
}

function writeU32BE(arr, off, val) {
  arr[off] = (val >>> 24) & 0xff;
  arr[off + 1] = (val >>> 16) & 0xff;
  arr[off + 2] = (val >>> 8) & 0xff;
  arr[off + 3] = val & 0xff;
}

function writeU16LE(arr, off, val) {
  arr[off] = val & 0xff;
  arr[off + 1] = (val >>> 8) & 0xff;
}

function writeU32LE(arr, off, val) {
  arr[off] = val & 0xff;
  arr[off + 1] = (val >>> 8) & 0xff;
  arr[off + 2] = (val >>> 16) & 0xff;
  arr[off + 3] = (val >>> 24) & 0xff;
}

function writeAscii(arr, off, str) {
  for (let i = 0; i < str.length; i++) {
    arr[off + i] = str.charCodeAt(i) & 0xff;
  }
}

/**
 * Builds a structurally valid synthetic JPEG of approximately `approxBytes` bytes
 * with SOI, APP0, SOS, entropy payload (free of 0xFF), and EOI.
 */
function buildSyntheticJpeg(approxBytes, fillByte) {
  const payloadLen = Math.max(32, approxBytes - 18);
  const out = new Uint8Array(18 + payloadLen);
  let p = 0;
  // SOI
  out[p++] = 0xff;
  out[p++] = 0xd8;
  // APP0 (length 6)
  out[p++] = 0xff;
  out[p++] = 0xe0;
  writeU16BE(out, p, 6);
  p += 2;
  writeAscii(out, p, 'JFIF');
  p += 4;
  // SOS (length 4)
  out[p++] = 0xff;
  out[p++] = 0xda;
  writeU16BE(out, p, 4);
  p += 2;
  out[p++] = 0x00;
  out[p++] = 0x00;
  // Entropy scan bytes (safe non-0xFF value)
  const byteVal = fillByte === undefined ? 0x2a : fillByte & 0x7f;
  for (let i = 0; i < payloadLen; i++) {
    out[p++] = byteVal;
  }
  // EOI
  out[p++] = 0xff;
  out[p++] = 0xd9;
  return out;
}

function buildIsoBox(type, payloadBytes) {
  const size = 8 + payloadBytes.length;
  const out = new Uint8Array(size);
  writeU32BE(out, 0, size);
  writeAscii(out, 4, type);
  out.set(payloadBytes, 8);
  return out;
}

function concatUint8(chunks) {
  let total = 0;
  for (let i = 0; i < chunks.length; i++) total += chunks[i].length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (let i = 0; i < chunks.length; i++) {
    out.set(chunks[i], pos);
    pos += chunks[i].length;
  }
  return out;
}

/**
 * Builds a synthetic little-endian TIFF block containing Make, Model,
 * DateTimeOriginal, exposure settings, and Southern/Western GPS coordinates.
 */
function buildSyntheticTiffExifBlock() {
  const buf = new Uint8Array(1024);
  // TIFF Header: 'II', 42, IFD0 offset = 8
  writeAscii(buf, 0, 'II');
  writeU16LE(buf, 2, 42);
  writeU32LE(buf, 4, 8);

  let dataCursor = 400;
  function allocAscii(str) {
    const start = dataCursor;
    writeAscii(buf, start, str);
    buf[start + str.length] = 0;
    dataCursor += str.length + 1;
    return { offset: start, count: str.length + 1 };
  }
  function allocRationals(pairs) {
    const start = dataCursor;
    for (let i = 0; i < pairs.length; i++) {
      writeU32LE(buf, start + i * 8, pairs[i][0]);
      writeU32LE(buf, start + i * 8 + 4, pairs[i][1]);
    }
    dataCursor += pairs.length * 8;
    return { offset: start, count: pairs.length };
  }
  function writeEntry(off, tag, type, count, valOrOffset) {
    writeU16LE(buf, off, tag);
    writeU16LE(buf, off + 2, type);
    writeU32LE(buf, off + 4, count);
    writeU32LE(buf, off + 8, valOrOffset);
  }
  function writeShortEntry(off, tag, val) {
    writeU16LE(buf, off, tag);
    writeU16LE(buf, off + 2, 3); // SHORT
    writeU32LE(buf, off + 4, 1);
    writeU16LE(buf, off + 8, val);
    writeU16LE(buf, off + 10, 0);
  }
  function writeInlineAsciiEntry(off, tag, charStr) {
    writeU16LE(buf, off, tag);
    writeU16LE(buf, off + 2, 2); // ASCII
    writeU32LE(buf, off + 4, 2);
    buf[off + 8] = charStr.charCodeAt(0);
    buf[off + 9] = 0;
  }

  // IFD0 at offset 8 (5 entries -> 2 + 60 + 4 = 66 bytes, ends at 74)
  const ifd0Off = 8;
  const exifIfdOff = 100;
  const gpsIfdOff = 220;

  const makeRef = allocAscii('FUJIFILM');
  const modelRef = allocAscii('X-T5');
  const dtRef = allocAscii('2026:12:10 06:45:00');
  const flRef = allocRationals([[23, 1]]);
  const fnRef = allocRationals([[40, 10]]);
  const expRef = allocRationals([[1, 250]]);
  // Talca: -35.4264 (35° 25' 35.04" S), -71.6554 (71° 39' 19.44" W)
  const latRef = allocRationals([[35, 1], [25, 1], [3504, 100]]);
  const lngRef = allocRationals([[71, 1], [39, 1], [1944, 100]]);

  writeU16LE(buf, ifd0Off, 5);
  writeEntry(ifd0Off + 2, 0x010f, 2, makeRef.count, makeRef.offset);
  writeEntry(ifd0Off + 14, 0x0110, 2, modelRef.count, modelRef.offset);
  writeShortEntry(ifd0Off + 26, 0x0112, 1);
  writeEntry(ifd0Off + 38, 0x8769, 4, 1, exifIfdOff);
  writeEntry(ifd0Off + 50, 0x8825, 4, 1, gpsIfdOff);
  writeU32LE(buf, ifd0Off + 62, 0);

  // ExifIFD at offset 100 (5 entries)
  writeU16LE(buf, exifIfdOff, 5);
  writeEntry(exifIfdOff + 2, 0x9003, 2, dtRef.count, dtRef.offset);
  writeEntry(exifIfdOff + 14, 0x920a, 5, 1, flRef.offset);
  writeEntry(exifIfdOff + 26, 0x829d, 5, 1, fnRef.offset);
  writeEntry(exifIfdOff + 38, 0x829a, 5, 1, expRef.offset);
  writeShortEntry(exifIfdOff + 50, 0x8827, 200);
  writeU32LE(buf, exifIfdOff + 62, 0);

  // GPSIFD at offset 220 (4 entries)
  writeU16LE(buf, gpsIfdOff, 4);
  writeInlineAsciiEntry(gpsIfdOff + 2, 0x0001, 'S');
  writeEntry(gpsIfdOff + 14, 0x0002, 5, 3, latRef.offset);
  writeInlineAsciiEntry(gpsIfdOff + 26, 0x0003, 'W');
  writeEntry(gpsIfdOff + 38, 0x0004, 5, 3, lngRef.offset);
  writeU32LE(buf, gpsIfdOff + 50, 0);

  return buf.subarray(0, dataCursor);
}

function buildSyntheticJpegWithExifAndXmp(xmpCity, xmpCountry) {
  const tiff = buildSyntheticTiffExifBlock();
  const app1ExifLen = 2 + 6 + tiff.length;
  const app1Exif = new Uint8Array(2 + app1ExifLen);
  app1Exif[0] = 0xff;
  app1Exif[1] = 0xe1;
  writeU16BE(app1Exif, 2, app1ExifLen);
  writeAscii(app1Exif, 4, 'Exif\0\0');
  app1Exif.set(tiff, 10);

  const xmpXml =
    'http://ns.adobe.com/xap/1.0/\0' +
    `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">` +
    `<rdf:Description xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/">` +
    `<photoshop:City>${xmpCity}</photoshop:City>` +
    `<photoshop:Country>${xmpCountry}</photoshop:Country>` +
    `</rdf:Description></rdf:RDF></x:xmpmeta>`;
  const xmpBytes = Buffer.from(xmpXml, 'utf8');
  const app1XmpLen = 2 + xmpBytes.length;
  const app1Xmp = new Uint8Array(2 + app1XmpLen);
  app1Xmp[0] = 0xff;
  app1Xmp[1] = 0xe1;
  writeU16BE(app1Xmp, 2, app1XmpLen);
  app1Xmp.set(xmpBytes, 4);

  const soi = new Uint8Array([0xff, 0xd8]);
  const eoi = new Uint8Array([0xff, 0xd9]);
  return concatUint8([soi, app1Exif, app1Xmp, eoi]);
}

// ============================================================================
// 1. js/geo-data.js
// ============================================================================

test('geo-data: Haversine distances for Chile & Europe segments', () => {
  const talca = ViajeGeo.findCityByName('Talca');
  const curico = ViajeGeo.findCityByName('Curicó');
  const santiago = ViajeGeo.findCityByName('Santiago');
  const barcelona = ViajeGeo.findCityByName('Barcelona');
  const madrid = ViajeGeo.findCityByName('Madrid');

  const dTalcaCurico = ViajeGeo.distanceKm(talca, curico);
  const dCuricoStgo = ViajeGeo.distanceKm(curico, santiago);
  const dStgoBcn = ViajeGeo.distanceKm(santiago, barcelona);
  const dBcnMad = ViajeGeo.distanceKm(barcelona, madrid);

  assert.ok(dTalcaCurico >= 60 && dTalcaCurico <= 75, `Talca→Curicó expected 60..75km, got ${dTalcaCurico}`);
  assert.ok(dCuricoStgo >= 175 && dCuricoStgo <= 205, `Curicó→Santiago expected 175..205km, got ${dCuricoStgo}`);
  assert.ok(dStgoBcn >= 11050 && dStgoBcn <= 11250, `Santiago→Barcelona expected 11050..11250km, got ${dStgoBcn}`);
  assert.ok(dBcnMad >= 490 && dBcnMad <= 520, `Barcelona→Madrid expected 490..520km, got ${dBcnMad}`);
});

test('geo-data: formatDMS for South/West (Chile) and North/East (Europe)', () => {
  const dmsChile = ViajeGeo.formatDMS(-35.4264, -71.6554);
  assert.strictEqual(dmsChile, "35°25'S · 71°39'W");

  const dmsBarcelona = ViajeGeo.formatDMS(41.3874, 2.1686);
  assert.strictEqual(dmsBarcelona, "41°23'N · 2°10'E");

  const dmsRoma = ViajeGeo.formatDMS(41.9028, 12.4964);
  assert.strictEqual(dmsRoma, "41°54'N · 12°29'E");
});

test('geo-data: searchCities accent-insensitive search & findCityByName', () => {
  const resCurico = ViajeGeo.searchCities('curico');
  assert.ok(resCurico.length > 0);
  assert.strictEqual(resCurico[0].name, 'Curicó');

  const resParis = ViajeGeo.searchCities('paris');
  assert.ok(resParis.length > 0);
  assert.strictEqual(resParis[0].name, 'París');

  assert.strictEqual(ViajeGeo.findCityByName('curico').name, 'Curicó');
  assert.strictEqual(ViajeGeo.findCityByName('paris').name, 'París');
  assert.strictEqual(ViajeGeo.findCityByName('Torre Eiffel').name, 'París');
  assert.strictEqual(ViajeGeo.findCityByName('BCN').name, 'Barcelona');
  assert.strictEqual(ViajeGeo.findCityByName('Atlántida Imaginaria'), null);
});

test('geo-data: findNearestCity & gridCellKey spatial bucketing', () => {
  const nearTalca = ViajeGeo.findNearestCity(-35.43, -71.66);
  assert.ok(nearTalca && nearTalca.city);
  assert.strictEqual(nearTalca.city.name, 'Talca');
  assert.ok(nearTalca.distanceKm < 5);

  const nearBcn = ViajeGeo.findNearestCity(41.4036, 2.1744);
  assert.strictEqual(nearBcn.city.name, 'Barcelona');

  assert.strictEqual(ViajeGeo.findNearestCity(0, 0, 90), null);

  const cellA = ViajeGeo.gridCellKey(-35.4264, -71.6554, 2);
  const cellB = ViajeGeo.gridCellKey(-35.4289, -71.6581, 2);
  assert.strictEqual(cellA, '-35.43,-71.66');
  assert.strictEqual(cellA, cellB);
  assert.strictEqual(ViajeGeo.gridCellKey(-0.0001, -0.0001, 2), '0.00,0.00');
});

// ============================================================================
// 2. js/journey-engine.js
// ============================================================================

test('journey-engine: buildJourney groups nearby consecutive photos and preserves round-trip stops', () => {
  const journey = ViajeEngine.buildJourney({
    photos: [
      { id: 'p1', takenAt: '2026-12-10T07:00:00', lat: -35.4264, lng: -71.6554, placeName: 'Talca' },
      { id: 'p2', takenAt: '2026-12-10T18:00:00', lat: -33.3930, lng: -70.7858, placeName: 'Santiago' },
      { id: 'p3', takenAt: '2026-12-11T17:00:00', lat: 41.4036, lng: 2.1744, placeName: 'Barcelona' },
      { id: 'p4', takenAt: '2026-12-12T11:00:00', lat: 41.3851, lng: 2.1833, placeName: 'Barcelona' },
      { id: 'p5', takenAt: '2026-12-24T09:30:00', lat: -35.4270, lng: -71.6540, placeName: 'Talca' }
    ]
  });

  assert.strictEqual(journey.stops.length, 4);
  assert.strictEqual(journey.stops[0].placeName, 'Talca');
  assert.strictEqual(journey.stops[0].key, 'talca-1');
  assert.strictEqual(journey.stops[1].placeName, 'Santiago');
  assert.strictEqual(journey.stops[2].placeName, 'Barcelona');
  assert.strictEqual(journey.stops[2].photos.length, 2);
  assert.strictEqual(journey.stops[3].placeName, 'Talca');
  assert.strictEqual(journey.stops[3].key, 'talca-2');
  assert.strictEqual(journey.segments.length, 3);
});

test('journey-engine: inferTransportMode and stopOverrides.nextTransport override', () => {
  assert.strictEqual(ViajeEngine.inferTransportMode(12), 'local');
  assert.strictEqual(ViajeEngine.inferTransportMode(65), 'car');
  assert.strictEqual(ViajeEngine.inferTransportMode(200), 'bus');
  assert.strictEqual(ViajeEngine.inferTransportMode(505), 'train');
  assert.strictEqual(ViajeEngine.inferTransportMode(11150), 'flight');

  const journey = ViajeEngine.buildJourney({
    photos: [
      { id: 'a1', takenAt: '2026-12-10T07:00:00', lat: -35.4264, lng: -71.6554, placeName: 'Talca' },
      { id: 'a2', takenAt: '2026-12-10T08:30:00', lat: -34.9828, lng: -71.2394, placeName: 'Curicó' }
    ],
    stopOverrides: {
      'talca-1': { nextTransport: 'bus' }
    }
  });

  assert.strictEqual(journey.segments.length, 1);
  assert.strictEqual(journey.segments[0].transport, 'bus');
  assert.strictEqual(journey.segments[0].transportLabel, 'Bus');
});

test('journey-engine: camera clock calibration, suspicious future date, apply & revert', () => {
  const deltaMs = ViajeEngine.computeClockDeltaMs('2027-02-26T20:01', '2026-12-28T20:01');
  assert.strictEqual(deltaMs, -60 * 86400000);
  assert.strictEqual(ViajeEngine.formatDeltaHuman(deltaMs), '−60 días, 0 h, 0 min');
  assert.strictEqual(ViajeEngine.formatDeltaHuman(0), '0 min');

  assert.strictEqual(ViajeEngine.FUTURE_CLOCK_THRESHOLD_MS, 8 * 3600 * 1000);
  const refNow = Date.parse('2026-12-28T12:00:00Z');
  assert.strictEqual(ViajeEngine.isSuspiciousFutureDate('2027-02-26T20:01:00', refNow), true);
  assert.strictEqual(ViajeEngine.isSuspiciousFutureDate('2026-12-28T20:01:00', refNow), true); // +8h 01m > 8h
  assert.strictEqual(ViajeEngine.isSuspiciousFutureDate('2026-12-28T16:00:00', refNow), false); // +4h tolerated

  const photos = [
    { id: 'f1', camera: 'FUJIFILM X-T5', takenAt: '2027-02-26T20:01:00', rawTakenAt: '2027-02-26T20:01:00' },
    { id: 'i1', camera: 'Apple iPhone 16 Pro', takenAt: '2026-12-28T20:05:00', rawTakenAt: '2026-12-28T20:05:00' }
  ];

  const applied = ViajeEngine.applyClockOffsetToPhotos(photos, 'FUJIFILM X-T5', deltaMs);
  assert.strictEqual(applied.updatedCount, 1);
  assert.strictEqual(applied.photos[0].rawTakenAt, '2027-02-26T20:01:00');
  assert.strictEqual(applied.photos[0].takenAt, '2026-12-28T20:01:00');
  assert.strictEqual(applied.photos[0].timeShiftMs, deltaMs);
  // iPhone untouched
  assert.strictEqual(applied.photos[1].takenAt, '2026-12-28T20:05:00');
  assert.strictEqual(applied.photos[1].timeShiftMs, undefined);

  const reverted = ViajeEngine.revertClockOffsetForCamera(applied.photos, 'FUJIFILM X-T5');
  assert.strictEqual(reverted.updatedCount, 1);
  assert.strictEqual(reverted.photos[0].takenAt, '2027-02-26T20:01:00');
  assert.strictEqual(reverted.photos[0].timeShiftMs, 0);
  assert.strictEqual(reverted.photos[1].takenAt, '2026-12-28T20:05:00');
});

test('journey-engine: suggestLocationFromNeighbors nearest-neighbor & midpoint interpolation', () => {
  // 1. Nearest neighbor after clock calibration
  const deltaMs = ViajeEngine.computeClockDeltaMs('2027-02-26T20:01', '2026-12-28T20:01');
  const rawFuji = { id: 'fuji1', camera: 'FUJIFILM X-T5', takenAt: '2027-02-26T20:15:00', rawTakenAt: '2027-02-26T20:15:00' };
  const calibrated = ViajeEngine.applyClockOffsetToPhotos([rawFuji], 'FUJIFILM X-T5', deltaMs).photos[0];
  const iphoneRef = {
    id: 'iph1',
    camera: 'Apple iPhone 16 Pro',
    takenAt: '2026-12-28T20:01:00',
    lat: 40.4168,
    lng: -3.7038,
    placeName: 'Madrid'
  };

  const inherited = ViajeEngine.suggestLocationFromNeighbors(calibrated, [iphoneRef], { maxHours: 6 });
  assert.ok(inherited);
  assert.strictEqual(inherited.placeName, 'Madrid');
  assert.strictEqual(inherited.deltaMinutes, 14);
  assert.strictEqual(inherited.sourcePhotoId, 'iph1');

  // 2. Midpoint interpolation when bracketed by two GPS photos
  const target = { id: 'mid', takenAt: '2026-12-11T11:00:00' };
  const before = { id: 'b1', takenAt: '2026-12-11T10:00:00', lat: 41.3800, lng: 2.1600, placeName: 'Barcelona' };
  const after = { id: 'b2', takenAt: '2026-12-11T12:00:00', lat: 41.4000, lng: 2.1800, placeName: 'Barcelona' };

  const interp = ViajeEngine.suggestLocationFromNeighbors(target, [before, after], { maxHours: 6 });
  assert.ok(interp);
  assert.strictEqual(interp.lat, 41.39);
  assert.strictEqual(interp.lng, 2.17);
  assert.strictEqual(interp.placeName, 'Barcelona');
  assert.ok(interp.reasoning.includes('Interpolado'));
});

test('journey-engine: buildPhotoFingerprint, sanitizeTripForReadOnly & createSampleTripData', () => {
  const fp = ViajeEngine.buildPhotoFingerprint('C:\\fotos\\DSCF0104.RAF', 48210340, '2026-12-10T06:45:00');
  assert.strictEqual(fp, 'dscf0104.raf::48210340::2026-12-10T06:45:00');

  const dirty = {
    trip: { id: 't1', title: 'Europa', apiKey: 'AIzaSecret', editKey: 'edit-123' },
    photos: [{ id: 'p1', token: 'tok-xyz', placeName: 'Roma' }],
    shareSecret: 'dont-leak'
  };
  const clean = ViajeEngine.sanitizeTripForReadOnly(dirty);
  assert.strictEqual(clean.readOnly, true);
  assert.strictEqual(clean.trip.readOnly, true);
  assert.strictEqual(clean.trip.apiKey, undefined);
  assert.strictEqual(clean.trip.editKey, undefined);
  assert.strictEqual(clean.photos[0].token, undefined);
  assert.strictEqual(clean.shareSecret, undefined);

  const sample = ViajeEngine.createSampleTripData();
  const journey = ViajeEngine.buildJourney(sample);
  assert.strictEqual(journey.stops.length, 7);
  assert.deepStrictEqual(
    journey.stops.map((s) => s.placeName),
    ['Talca', 'Curicó', 'Santiago', 'Barcelona', 'Madrid', 'París', 'Roma']
  );
  assert.deepStrictEqual(
    journey.segments.map((seg) => seg.transport),
    ['car', 'bus', 'flight', 'train', 'flight', 'flight']
  );
  assert.ok(journey.stats.totalKm > 11000);
  assert.strictEqual(journey.stats.countryCount, 4);
});

// ============================================================================
// 3. js/raw-extractor.js
// ============================================================================

test('raw-extractor: detectFormatFromBytes including extensionless filenames', () => {
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  assert.strictEqual(ViajeRaw.detectFormatFromBytes(jpegBytes, 'sin_extension').formatLabel, 'JPEG');

  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  assert.strictEqual(ViajeRaw.detectFormatFromBytes(pngBytes, 'sin_extension').formatLabel, 'PNG');

  const webpBytes = new Uint8Array(12);
  writeAscii(webpBytes, 0, 'RIFF');
  writeAscii(webpBytes, 8, 'WEBP');
  assert.strictEqual(ViajeRaw.detectFormatFromBytes(webpBytes, 'sin_extension').formatLabel, 'WEBP');

  const heicBytes = new Uint8Array(12);
  writeAscii(heicBytes, 4, 'ftypheic');
  assert.strictEqual(ViajeRaw.detectFormatFromBytes(heicBytes, 'sin_extension').formatLabel, 'HEIC');

  const cr3Bytes = new Uint8Array(12);
  writeAscii(cr3Bytes, 4, 'ftypcrx ');
  const cr3Fmt = ViajeRaw.detectFormatFromBytes(cr3Bytes, 'sin_extension');
  assert.strictEqual(cr3Fmt.formatLabel, 'RAW (.CR3)');
  assert.strictEqual(cr3Fmt.isRaw, true);

  const rafBytes = new Uint8Array(20);
  writeAscii(rafBytes, 0, 'FUJIFILMCCD-RAW');
  const rafFmt = ViajeRaw.detectFormatFromBytes(rafBytes, 'sin_extension');
  assert.strictEqual(rafFmt.formatLabel, 'RAW (.RAF)');
  assert.strictEqual(rafFmt.isRaw, true);

  const tiffBytes = new Uint8Array([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00]);
  assert.strictEqual(ViajeRaw.detectFormatFromBytes(tiffBytes, 'sin_extension').formatLabel, 'TIFF / RAW');
  const arwFmt = ViajeRaw.detectFormatFromBytes(tiffBytes, 'DSC04812.ARW');
  assert.strictEqual(arwFmt.formatLabel, 'RAW (.ARW)');
  assert.strictEqual(arwFmt.isRaw, true);
});

test('raw-extractor: extractEmbeddedJpeg on synthetic RAF, CR3 (PRVW box), and TIFF/ARW', () => {
  // 1. Synthetic Fujifilm .RAF
  const rafJpeg = buildSyntheticJpeg(3200, 0x33);
  const rafHeader = new Uint8Array(128);
  writeAscii(rafHeader, 0, 'FUJIFILMCCD-RAW');
  writeU32BE(rafHeader, 84, 128);
  writeU32BE(rafHeader, 88, rafJpeg.length);
  const rafFile = concatUint8([rafHeader, rafJpeg]);
  const extractedRaf = ViajeRaw.extractEmbeddedJpeg(rafFile);
  assert.ok(extractedRaf);
  assert.strictEqual(extractedRaf.length, rafJpeg.length);
  assert.strictEqual(extractedRaf[16], 0x33);

  // 2. Synthetic Canon .CR3 with THMB (smaller) and PRVW (larger) inside moov -> uuid
  const ftyp = buildIsoBox('ftyp', Buffer.from('crx \x00\x00\x00\x00crx ', 'latin1'));
  const smallThumb = buildSyntheticJpeg(2400, 0x11);
  const largePrvw = buildSyntheticJpeg(5200, 0x44);
  const thmbBox = buildIsoBox('THMB', smallThumb);
  const prvwBox = buildIsoBox('PRVW', largePrvw);
  const uuidPayload = concatUint8([new Uint8Array(16), thmbBox, prvwBox]);
  const uuidBox = buildIsoBox('uuid', uuidPayload);
  const moovBox = buildIsoBox('moov', uuidBox);
  const cr3File = concatUint8([ftyp, moovBox]);
  const extractedCr3 = ViajeRaw.extractEmbeddedJpeg(cr3File);
  assert.ok(extractedCr3);
  assert.strictEqual(extractedCr3.length, largePrvw.length);
  assert.strictEqual(extractedCr3[16], 0x44);

  // 3. Synthetic TIFF/ARW with small thumbnail + large embedded JPEG (must extract large preview!)
  const tiffHead = new Uint8Array([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const tinyThumb = buildSyntheticJpeg(700, 0x12);
  const mediumThumb = buildSyntheticJpeg(2500, 0x22);
  const fullPreview = buildSyntheticJpeg(6400, 0x55);
  const arwFile = concatUint8([tiffHead, tinyThumb, mediumThumb, fullPreview]);
  const extractedArw = ViajeRaw.extractEmbeddedJpeg(arwFile);
  assert.ok(extractedArw);
  assert.strictEqual(extractedArw.length, fullPreview.length);
  assert.strictEqual(extractedArw[16], 0x55);
});

function buildSyntheticJpegWithSof(approxBytes, sofMarker, precision, width, height, components, fillByte) {
  const sofPayloadLen = 8 + components * 3; // 2 (len) + 1 (prec) + 2 (H) + 2 (W) + 1 (comp) + comp*3
  const headerOverhead = 2 + 8 + (2 + sofPayloadLen) + 6 + 2; // SOI + APP0 + SOF + SOS + EOI
  const payloadLen = Math.max(32, approxBytes - headerOverhead);
  const out = new Uint8Array(headerOverhead + payloadLen);
  let p = 0;

  // SOI
  out[p++] = 0xff;
  out[p++] = 0xd8;
  // APP0
  out[p++] = 0xff;
  out[p++] = 0xe0;
  writeU16BE(out, p, 6);
  p += 2;
  writeAscii(out, p, 'JFIF');
  p += 4;
  // SOF marker (0xC0 = SOF0 Baseline, 0xC2 = SOF2 Progressive, 0xC3 = SOF3 Lossless Bayer)
  out[p++] = 0xff;
  out[p++] = sofMarker & 0xff;
  writeU16BE(out, p, sofPayloadLen);
  p += 2;
  out[p++] = precision & 0xff;
  writeU16BE(out, p, height);
  p += 2;
  writeU16BE(out, p, width);
  p += 2;
  out[p++] = components & 0xff;
  for (let c = 0; c < components; c++) {
    out[p++] = c + 1;
    out[p++] = 0x11;
    out[p++] = 0;
  }
  // SOS
  out[p++] = 0xff;
  out[p++] = 0xda;
  writeU16BE(out, p, 4);
  p += 2;
  out[p++] = 0x00;
  out[p++] = 0x00;

  const byteVal = fillByte === undefined ? 0x2a : fillByte & 0x7f;
  for (let i = 0; i < payloadLen; i++) {
    out[p++] = byteVal;
  }
  // EOI
  out[p++] = 0xff;
  out[p++] = 0xd9;
  return out;
}

test('raw-extractor: Canon .CR2 strictly skips huge SOF3 Bayer RAW strip and extracts SOF0 RGB preview', () => {
  const sof0Preview = buildSyntheticJpegWithSof(4096, 0xc0, 8, 1600, 1200, 3, 0x51);
  const sof0Thumb = buildSyntheticJpegWithSof(1536, 0xc0, 8, 160, 120, 3, 0x22);
  const sof3BayerStrip = buildSyntheticJpegWithSof(20480, 0xc3, 14, 5472, 3648, 4, 0x66);
  const sof0TwelveBit = buildSyntheticJpegWithSof(4096, 0xc0, 12, 800, 600, 3, 0x33);

  const previewInfo = ViajeRaw.inspectJpegCandidate(sof0Preview);
  assert.strictEqual(previewInfo.valid, true);
  assert.strictEqual(previewInfo.sofMarker, 0xc0);
  assert.strictEqual(previewInfo.width, 1600);
  assert.strictEqual(previewInfo.height, 1200);

  const bayerInfo = ViajeRaw.inspectJpegCandidate(sof3BayerStrip);
  assert.strictEqual(bayerInfo.valid, false);
  assert.strictEqual(bayerInfo.sofMarker, 0xc3);

  assert.strictEqual(ViajeRaw.inspectJpegCandidate(sof0TwelveBit).valid, false);

  // Build synthetic Canon .CR2 container:
  // Header (16 bytes): 'II', 42, ifd0=16, 'CR\x02\x00'
  // IFD0 at 16 -> StripOffsets (0x0111) & StripByteCounts (0x0117) -> sof0Preview
  // IFD1 at 64 -> JPEGInterchangeFormat (0x0201) & Length (0x0202) -> sof0Thumb
  // IFD3 at 112 -> StripOffsets (0x0111) & StripByteCounts (0x0117) -> sof3BayerStrip (20 KB!)
  const headerSize = 256;
  const previewOff = headerSize;
  const thumbOff = previewOff + sof0Preview.length;
  const bayerOff = thumbOff + sof0Thumb.length;
  const cr2 = new Uint8Array(bayerOff + sof3BayerStrip.length);

  writeAscii(cr2, 0, 'II');
  writeU16LE(cr2, 2, 42);
  writeU32LE(cr2, 4, 16);
  writeAscii(cr2, 8, 'CR');
  cr2[10] = 2;
  cr2[11] = 0;

  function writeLongEntry(off, tag, val) {
    writeU16LE(cr2, off, tag);
    writeU16LE(cr2, off + 2, 4); // LONG
    writeU32LE(cr2, off + 4, 1);
    writeU32LE(cr2, off + 8, val);
  }

  // IFD0 at 16 (2 entries -> 2 + 24 + 4 = 30 bytes)
  writeU16LE(cr2, 16, 2);
  writeLongEntry(18, 0x0111, previewOff);
  writeLongEntry(30, 0x0117, sof0Preview.length);
  writeU32LE(cr2, 42, 64); // next IFD -> IFD1

  // IFD1 at 64 (2 entries)
  writeU16LE(cr2, 64, 2);
  writeLongEntry(66, 0x0201, thumbOff);
  writeLongEntry(78, 0x0202, sof0Thumb.length);
  writeU32LE(cr2, 90, 112); // next IFD -> IFD3

  // IFD3 at 112 (2 entries)
  writeU16LE(cr2, 112, 2);
  writeLongEntry(114, 0x0111, bayerOff);
  writeLongEntry(126, 0x0117, sof3BayerStrip.length);
  writeU32LE(cr2, 138, 0);

  cr2.set(sof0Preview, previewOff);
  cr2.set(sof0Thumb, thumbOff);
  cr2.set(sof3BayerStrip, bayerOff);

  const fmt = ViajeRaw.detectFormatFromBytes(cr2, 'IMG_9352.jpeg');
  assert.strictEqual(fmt.formatLabel, 'RAW (.CR2)');
  assert.strictEqual(fmt.isRaw, true);

  const extracted = ViajeRaw.extractEmbeddedJpeg(cr2);
  assert.ok(extracted);
  assert.strictEqual(extracted.length, sof0Preview.length);
  assert.strictEqual(ViajeRaw.inspectJpegCandidate(extracted).sofMarker, 0xc0);
  assert.strictEqual(extracted[extracted.length - 3], 0x51);

  const candidates = ViajeRaw.extractEmbeddedJpegCandidates(cr2);
  assert.strictEqual(candidates.length, 2);
  assert.strictEqual(candidates[0].length, sof0Preview.length);
  assert.strictEqual(candidates[1].length, sof0Thumb.length);
});

test('raw-extractor: parseBasicExif on synthetic JPEG with TIFF EXIF (S/W GPS) and XMP City', () => {
  const jpegBytes = buildSyntheticJpegWithExifAndXmp('Talca', 'Chile');
  const exif = ViajeRaw.parseBasicExif(jpegBytes);

  assert.strictEqual(exif.make, 'FUJIFILM');
  assert.strictEqual(exif.model, 'X-T5');
  assert.strictEqual(exif.camera, 'FUJIFILM X-T5');
  assert.strictEqual(exif.takenAt, '2026-12-10T06:45:00');
  assert.strictEqual(exif.focalLength, 23);
  assert.strictEqual(exif.fNumber, 4);
  assert.strictEqual(exif.exposureTime, '1/250s');
  assert.strictEqual(exif.iso, 200);
  assert.ok(exif.lat < -35.42 && exif.lat > -35.43, `Expected Talca lat ~ -35.4264, got ${exif.lat}`);
  assert.ok(exif.lng < -71.65 && exif.lng > -71.66, `Expected Talca lng ~ -71.6554, got ${exif.lng}`);
  assert.strictEqual(exif.xmpCity, 'Talca');
  assert.strictEqual(exif.xmpCountry, 'Chile');
});

test('raw-extractor: parseFilenameHints dates and city names', () => {
  const h1 = ViajeRaw.parseFilenameHints('IDG_20261227_182623_680.jpg');
  assert.strictEqual(h1.takenAt, '2026-12-27T18:26:23');

  const h2 = ViajeRaw.parseFilenameHints('IMG_20261211_152010.jpg');
  assert.strictEqual(h2.takenAt, '2026-12-11T15:20:10');

  const h3 = ViajeRaw.parseFilenameHints('WhatsApp Image 2026-12-11 at 16.05.12.jpeg');
  assert.strictEqual(h3.takenAt, '2026-12-11T16:05:12');

  const h4 = ViajeRaw.parseFilenameHints('DSCF0512_Barcelona_2026-12-11.RAF');
  assert.strictEqual(h4.takenAt, '2026-12-11T12:00:00');
  assert.strictEqual(h4.cityHint, 'Barcelona');
  assert.strictEqual(h4.placeName, 'Barcelona');
  assert.strictEqual(h4.city.code, 'BCN');
});

// ============================================================================
// 4. js/location-detector.js
// ============================================================================

test('location-detector: Level 1 EXIF GPS (99%), XMP city (86%), & suspiciousFutureClock', async () => {
  const resExif = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-exif',
      lat: -35.4264,
      lng: -71.6554,
      takenAt: '2027-02-26T20:01:00'
    },
    {}
  );
  assert.strictEqual(resExif.resolved, true);
  assert.strictEqual(resExif.needsConfirmation, false);
  assert.strictEqual(resExif.level, 1);
  assert.strictEqual(resExif.candidate.confidence, 0.99);
  assert.strictEqual(resExif.candidate.locationSource, 'exif');
  assert.strictEqual(resExif.candidate.city, 'Talca');
  assert.strictEqual(resExif.suspiciousFutureClock, true);

  const resXmp = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-xmp',
      xmpCity: 'Barcelona',
      takenAt: '2026-12-11T17:10:00'
    },
    {}
  );
  assert.strictEqual(resXmp.resolved, true);
  assert.strictEqual(resXmp.needsConfirmation, false);
  assert.strictEqual(resXmp.level, 1);
  assert.strictEqual(resXmp.candidate.confidence, 0.86);
  assert.strictEqual(resXmp.candidate.locationSource, 'xmp');
  assert.strictEqual(resXmp.candidate.city, 'Barcelona');
  assert.strictEqual(resXmp.suspiciousFutureClock, false);
});

test('location-detector: Level 2 temporal resolution after camera clock calibration', async () => {
  const deltaMs = ViajeEngine.computeClockDeltaMs('2027-02-26T20:01', '2026-12-28T20:01');
  const rawFuji = {
    id: 'fuji-paris',
    camera: 'FUJIFILM X-T5',
    takenAt: '2027-02-26T20:01:00',
    rawTakenAt: '2027-02-26T20:01:00'
  };
  const calibrated = ViajeEngine.applyClockOffsetToPhotos([rawFuji], 'FUJIFILM X-T5', deltaMs).photos[0];
  const locatedPhotos = [
    {
      id: 'iphone-paris',
      camera: 'Apple iPhone 16 Pro',
      takenAt: '2026-12-28T19:45:00',
      lat: 48.8566,
      lng: 2.3522,
      placeName: 'París',
      country: 'Francia',
      countryCode: 'FR'
    }
  ];

  const res = await ViajeDetector.detectLocationCascade(calibrated, { locatedPhotos });
  assert.strictEqual(res.resolved, true);
  assert.strictEqual(res.level, 2);
  assert.strictEqual(res.candidate.locationSource, 'temporal');
  assert.strictEqual(res.candidate.city, 'París');
  assert.strictEqual(res.candidate.deltaMinutes, 16);
  assert.ok(res.candidate.confidence >= 0.85);
});

test('location-detector: Level 3 visual cosine similarity (>= 0.82) & mocked Gemini Flash Vision API', async () => {
  // 3A: Compute real visual signature via ViajeExif from synthetic ImageData and verify similarity >= 0.82
  const w = 48;
  const h = 48;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = y < 24 ? 40 : 210;
      rgba[idx + 1] = y < 24 ? 110 : 140;
      rgba[idx + 2] = y < 24 ? 220 : 80;
      rgba[idx + 3] = 255;
    }
  }
  const sig = ViajeExif.computeVisualSignature({ data: rgba, width: w, height: h });
  assert.strictEqual(sig.length, 16);
  assert.ok(ViajeExif.cosineSimilarity(sig, sig) >= 0.99);

  const resSim = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-sim',
      fileName: 'IMG_001.jpg',
      takenAt: '2026-12-10T18:00:00',
      visualSignature: sig
    },
    {
      locatedPhotos: [
        {
          id: 'ref-madrid',
          takenAt: '2026-12-10T12:00:00', // > 6h away so Level 2 misses
          lat: 40.4168,
          lng: -3.7038,
          city: 'Madrid',
          country: 'España',
          visualSignature: sig
        }
      ]
    }
  );
  assert.strictEqual(resSim.resolved, false);
  assert.strictEqual(resSim.needsConfirmation, true);
  assert.strictEqual(resSim.level, 3);
  assert.strictEqual(resSim.status, 'suggested');
  assert.strictEqual(resSim.candidate.locationSource, 'visual_similarity');
  assert.ok(resSim.candidate.similarity >= 0.82);
  assert.strictEqual(resSim.candidate.city, 'Madrid');

  // 3C: Mocked Gemini Flash Vision API structured JSON response
  const mockFetch = async (url, init) => {
    assert.ok(url.includes('generativelanguage.googleapis.com'));
    assert.strictEqual(init.method, 'POST');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    city: 'Roma',
                    country: 'Italia',
                    landmark: 'Coliseo',
                    lat: 41.8902,
                    lng: 12.4922,
                    confidence: 0.91,
                    visualClues: 'Arcos de travertino y estructura elíptica del Anfiteatro Flavio.'
                  })
                }
              ]
            }
          }
        ]
      })
    };
  };

  const resAi = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-ai',
      fileName: 'DSC09999.ARW',
      takenAt: '2026-12-23T16:50:00'
    },
    {
      enableVisionAI: true,
      geminiApiKey: 'test-gemini-key',
      aiThumbBase64: 'dGVzdA==',
      fetchFn: mockFetch
    }
  );
  assert.strictEqual(resAi.resolved, false);
  assert.strictEqual(resAi.needsConfirmation, true);
  assert.strictEqual(resAi.level, 3);
  assert.strictEqual(resAi.status, 'suggested');
  assert.strictEqual(resAi.candidate.locationSource, 'vision_ai');
  assert.strictEqual(resAi.candidate.city, 'Roma');
  assert.strictEqual(resAi.candidate.landmark, 'Coliseo');
  assert.strictEqual(resAi.candidate.editable, true);
});

test('location-detector: Level 4 ask_user fallback when all signals are absent', async () => {
  const res = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-unknown',
      fileName: 'sin_pistas.jpg',
      takenAt: '2026-12-22T10:00:00'
    },
    {
      locatedPhotos: [],
      tripStops: [{ city: 'Roma', country: 'Italia', countryCode: 'IT', lat: 41.9028, lng: 12.4964 }]
    }
  );
  assert.strictEqual(res.resolved, false);
  assert.strictEqual(res.needsConfirmation, true);
  assert.strictEqual(res.level, 4);
  assert.strictEqual(res.status, 'ask_user');
  assert.strictEqual(res.candidate, null);
  assert.ok(Array.isArray(res.quickCandidates) && res.quickCandidates.length > 0);
  assert.strictEqual(res.quickCandidates[0].city, 'Roma');
});

// ============================================================================
// 5. js/storage.js
// ============================================================================

test('storage: in-memory fallback round-trip, readOnly sanitization & backup import/export', async () => {
  await ViajeStorage.clearAll();

  await ViajeStorage.saveTrip({
    id: 'trip-test-1',
    title: 'Bitácora de Prueba',
    apiKey: 'secret-api-key',
    editKey: 'secret-edit-key',
    userId: 'user-123'
  });

  const thumbBytes = new Uint8Array([1, 2, 3, 4, 5]);
  const fullBytes = new Uint8Array([10, 20, 30, 40, 50, 60]);
  const thumbBlob = typeof Blob !== 'undefined'
    ? new Blob([thumbBytes], { type: 'image/webp' })
    : { type: 'image/webp', bytes: thumbBytes };
  const fullBlob = typeof Blob !== 'undefined'
    ? new Blob([fullBytes], { type: 'image/webp' })
    : { type: 'image/webp', bytes: fullBytes };

  await ViajeStorage.putPhoto(
    {
      id: 'photo-1',
      fileName: 'IMG_001.jpg',
      lat: 41.3874,
      lng: 2.1686,
      placeName: 'Barcelona',
      userId: 'user-123',
      token: 'leak-token'
    },
    { thumbBlob, fullBlob }
  );

  await ViajeStorage.putNote({
    id: 'note-public',
    title: 'Catedral del Mar',
    body: 'Entrada gratuita por la mañana.',
    isPrivate: false,
    userId: 'user-123'
  });
  await ViajeStorage.putNote({
    id: 'note-private',
    title: 'Clave candado maleta',
    body: '0000',
    isPrivate: true
  });

  const roBundle = await ViajeStorage.exportBackupBundle({ readOnly: true });
  assert.strictEqual(roBundle.readOnly, true);
  assert.strictEqual(roBundle.trip.apiKey, undefined);
  assert.strictEqual(roBundle.trip.editKey, undefined);
  assert.strictEqual(roBundle.trip.userId, undefined);
  assert.strictEqual(roBundle.photos.length, 1);
  assert.strictEqual(roBundle.photos[0].token, undefined);
  assert.strictEqual(roBundle.photos[0].userId, undefined);
  assert.strictEqual(roBundle.notes.length, 1);
  assert.strictEqual(roBundle.notes[0].id, 'note-public');
  assert.ok(roBundle.photoBlobs['photo-1'].thumbDataUrl.startsWith('data:image/webp;base64,'));
  assert.ok(roBundle.photoBlobs['photo-1'].fullDataUrl.startsWith('data:image/webp;base64,'));

  await ViajeStorage.clearAll();
  const emptyState = await ViajeStorage.loadAll();
  assert.strictEqual(emptyState.trip, null);
  assert.strictEqual(emptyState.photos.length, 0);

  const imported = await ViajeStorage.importBackupBundle(roBundle);
  assert.strictEqual(imported.trip.title, 'Bitácora de Prueba');
  assert.strictEqual(imported.photos.length, 1);
  assert.strictEqual(imported.photos[0].placeName, 'Barcelona');
  assert.strictEqual(imported.notes.length, 1);
  assert.strictEqual(imported.notes[0].id, 'note-public');

  const restoredBlobs = await ViajeStorage.getPhotoBlobs('photo-1');
  assert.ok(restoredBlobs && restoredBlobs.thumbBlob && restoredBlobs.fullBlob);
  const restoredThumbDataUrl = await ViajeStorage.blobToDataUrl(restoredBlobs.thumbBlob);
  assert.strictEqual(restoredThumbDataUrl, roBundle.photoBlobs['photo-1'].thumbDataUrl);
});

// ============================================================================
// 6. Wave 1A & 1B Capabilities
// ============================================================================

test('geo-data & journey-engine: metropolitan normalization + subPlace & Vatican/Rome stop merging', () => {
  const pudahuel = ViajeGeo.normalizePlaceResult({ placeName: 'Pudahuel', country: 'Chile' });
  assert.strictEqual(pudahuel.placeName, 'Santiago');
  assert.strictEqual(pudahuel.subPlace, 'Pudahuel');
  assert.strictEqual(pudahuel.code, 'SCL');
  assert.strictEqual(pudahuel.flag, '🇨🇱');

  const fiumicino = ViajeGeo.normalizePlaceResult({ placeName: 'Fiumicino', country: 'Italia' });
  assert.strictEqual(fiumicino.placeName, 'Roma');
  assert.strictEqual(fiumicino.subPlace, 'Fiumicino');
  assert.strictEqual(fiumicino.code, 'ROM');

  const vaticano = ViajeGeo.normalizePlaceResult({
    placeName: 'Ciudad del Vaticano',
    country: 'Ciudad del Vaticano'
  });
  assert.strictEqual(vaticano.placeName, 'Roma');
  assert.strictEqual(vaticano.subPlace, 'Ciudad del Vaticano');
  assert.strictEqual(vaticano.code, 'ROM');
  assert.strictEqual(vaticano.flag, '🇮🇹');

  const journey = ViajeEngine.buildJourney({
    photos: [
      {
        id: 'vat-1',
        takenAt: '2026-12-23T10:30:00',
        lat: 41.9029,
        lng: 12.4534,
        placeName: 'Ciudad del Vaticano',
        country: 'Ciudad del Vaticano'
      },
      {
        id: 'col-1',
        takenAt: '2026-12-23T16:50:00',
        lat: 41.8902,
        lng: 12.4922,
        placeName: 'Roma',
        country: 'Italia'
      }
    ]
  });

  assert.strictEqual(journey.stops.length, 1);
  assert.strictEqual(journey.stops[0].title, 'Roma');
  assert.strictEqual(journey.stops[0].placeName, 'Roma');
  assert.ok(journey.stops[0].subPlaces.includes('Ciudad del Vaticano'));
});

test('journey-engine & location-detector: itinerary date/time ranges (Level 2A, overlap specificity, clock calibration & deriveRangesFromStops)', async () => {
  const bcnRanges = [
    {
      id: 'range-bcn',
      placeName: 'Barcelona',
      country: 'España',
      countryCode: 'ES',
      lat: 41.3874,
      lng: 2.1686,
      startAt: '2026-12-11T08:00:00',
      endAt: '2026-12-13T22:00:00'
    }
  ];

  const rawRes = await ViajeDetector.detectLocationCascade(
    {
      id: 'raw-bcn-no-gps',
      fileName: 'DSC04812.ARW',
      takenAt: '2026-12-11T17:10:00'
    },
    { itineraryRanges: bcnRanges }
  );
  assert.strictEqual(rawRes.resolved, true);
  assert.strictEqual(rawRes.needsConfirmation, false);
  assert.strictEqual(rawRes.level, 2);
  assert.strictEqual(rawRes.candidate.locationSource, 'itinerary_range');
  assert.strictEqual(rawRes.candidate.confidence, 0.96);
  assert.strictEqual(rawRes.candidate.city, 'Barcelona');

  // Overlapping ranges: 5-day Roma vs 3-hour Ciudad del Vaticano -> picks most specific (3-hour)
  const overlapRanges = [
    {
      id: 'range-roma-5d',
      placeName: 'Roma',
      country: 'Italia',
      lat: 41.9028,
      lng: 12.4964,
      startAt: '2026-12-20T00:00:00',
      endAt: '2026-12-25T23:59:59'
    },
    {
      id: 'range-vaticano-3h',
      placeName: 'Ciudad del Vaticano',
      country: 'Ciudad del Vaticano',
      lat: 41.9029,
      lng: 12.4534,
      startAt: '2026-12-22T09:00:00',
      endAt: '2026-12-22T12:00:00'
    }
  ];
  const specificMatch = ViajeEngine.matchItineraryRange('2026-12-22T10:30:00', overlapRanges);
  assert.ok(specificMatch);
  assert.strictEqual(specificMatch.rangeId, 'range-vaticano-3h');
  assert.strictEqual(specificMatch.placeName, 'Roma');
  assert.strictEqual(specificMatch.subPlace, 'Ciudad del Vaticano');
  assert.strictEqual(specificMatch.confidence, 0.96);

  // Calibrated camera clock (-60 days: 2027-02-26 20:01 -> 2026-12-28 20:01) auto-resolves inside 2026-12-28 range
  const deltaMs = ViajeEngine.computeClockDeltaMs('2027-02-26T20:01:00', '2026-12-28T20:01:00');
  assert.strictEqual(deltaMs, -60 * 86400 * 1000);
  const rawFuture = {
    id: 'raw-clock-skew',
    fileName: 'DSCF9001.RAF',
    camera: 'FUJIFILM X-T5',
    takenAt: '2027-02-26T20:01:00',
    rawTakenAt: '2027-02-26T20:01:00'
  };
  const calibrated = ViajeEngine.applyClockOffsetToPhotos([rawFuture], 'FUJIFILM X-T5', deltaMs).photos[0];
  assert.strictEqual(calibrated.takenAt, '2026-12-28T20:01:00');

  const dec28Ranges = [
    {
      id: 'range-scl-dec28',
      placeName: 'Santiago',
      country: 'Chile',
      lat: -33.4489,
      lng: -70.6693,
      startAt: '2026-12-28T00:00:00',
      endAt: '2026-12-28T23:59:59'
    }
  ];
  const calRes = await ViajeDetector.detectLocationCascade(calibrated, { itineraryRanges: dec28Ranges });
  assert.strictEqual(calRes.resolved, true);
  assert.strictEqual(calRes.level, 2);
  assert.strictEqual(calRes.candidate.locationSource, 'itinerary_range');
  assert.strictEqual(calRes.candidate.city, 'Santiago');

  // deriveRangesFromStops produces non-overlapping chronological ranges
  const derived = ViajeEngine.deriveRangesFromStops(
    [
      {
        key: 'madrid-1',
        placeName: 'Madrid',
        country: 'España',
        lat: 40.4168,
        lng: -3.7038,
        startAt: '2026-12-13T18:00:00',
        endAt: '2026-12-15T12:00:00'
      },
      {
        key: 'barcelona-1',
        placeName: 'Barcelona',
        country: 'España',
        lat: 41.3874,
        lng: 2.1686,
        startAt: '2026-12-11T10:00:00',
        endAt: '2026-12-13T17:30:00'
      }
    ],
    2
  );
  assert.strictEqual(derived.length, 2);
  assert.strictEqual(derived[0].placeName, 'Barcelona');
  assert.strictEqual(derived[1].placeName, 'Madrid');
  assert.ok(derived[0].endMs <= derived[1].startMs);
});

test('geo-data & exif-processor: resilient reverseGeocodeOnline fallback & non-poisoned geocode_cache', async () => {
  // 1. Nominatim 429 -> BigDataCloud 200 (Siena, Italia)
  const sienaFetch = async (url) => {
    if (url.includes('nominatim.openstreetmap.org')) {
      return { ok: false, status: 429, json: async () => ({}) };
    }
    if (url.includes('api.bigdatacloud.net')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          city: 'Siena',
          locality: 'Centro Storico',
          principalSubdivision: 'Toscana',
          countryName: 'Italia',
          countryCode: 'IT'
        })
      };
    }
    throw new Error('Unexpected URL: ' + url);
  };

  const bdcRes = await ViajeGeo.reverseGeocodeOnline(43.3188, 11.3308, sienaFetch, { skipThrottle: true });
  assert.ok(bdcRes);
  assert.strictEqual(bdcRes.source, 'bigdatacloud');
  assert.strictEqual(bdcRes.placeName, 'Siena');
  assert.strictEqual(bdcRes.country, 'Italia');
  assert.strictEqual(bdcRes.cacheable, true);

  // 2. Both Nominatim & BigDataCloud fail -> batchReverseGeocode uses local fallback and NEVER writes to geocode_cache
  await ViajeStorage.clearAll();
  let setGeocodeCalled = 0;
  const storageSpy = {
    getGeocode: (k) => ViajeStorage.getGeocode(k),
    setGeocode: async (k, v) => {
      setGeocodeCalled += 1;
      return ViajeStorage.setGeocode(k, v);
    }
  };
  const failingFetch = async () => ({ ok: false, status: 503, json: async () => ({}) });

  const photos = [
    {
      id: 'p-fallback-only',
      lat: 41.3874,
      lng: 2.1686
    }
  ];
  const batchRes = await ViajeExif.batchReverseGeocode(photos, storageSpy, {
    fetchFn: failingFetch,
    throttleMs: 0
  });

  assert.strictEqual(batchRes.cellsProcessed, 1);
  assert.strictEqual(batchRes.fallbackCount, 1);
  assert.strictEqual(photos[0].geocodeSource, 'local-fallback');
  assert.strictEqual(photos[0].geocodeResolved, false);
  assert.strictEqual(photos[0].placeName, 'Barcelona');
  assert.strictEqual(setGeocodeCalled, 0);

  const cellKey = ViajeGeo.gridCellKey(41.3874, 2.1686, 2);
  const cachedAfterFailure = await ViajeStorage.getGeocode(cellKey);
  assert.strictEqual(cachedAfterFailure, null);
});

test('geo-data: searchCitiesOnline normalizes worldwide Nominatim results (Siena, Colmar, Olmué)', async () => {
  const mockSearchFetch = async (url) => {
    assert.ok(url.includes('nominatim.openstreetmap.org/search'));
    return {
      ok: true,
      status: 200,
      json: async () => [
        {
          lat: '43.3188',
          lon: '11.3308',
          display_name: 'Siena, Toscana, Italia',
          address: { city: 'Siena', state: 'Toscana', country: 'Italia', country_code: 'it' }
        },
        {
          lat: '48.0794',
          lon: '7.3585',
          display_name: 'Colmar, Grand Est, Francia',
          address: { town: 'Colmar', state: 'Grand Est', country: 'Francia', country_code: 'fr' }
        },
        {
          lat: '-32.9949',
          lon: '-71.1869',
          display_name: 'Olmué, Valparaíso, Chile',
          address: { town: 'Olmué', state: 'Valparaíso', country: 'Chile', country_code: 'cl' }
        }
      ]
    };
  };

  const results = await ViajeGeo.searchCitiesOnline('Siena Colmar Olmué', 6, mockSearchFetch);
  assert.strictEqual(results.length, 3);

  const expected = [
    { name: 'Siena', country: 'Italia', flag: '🇮🇹' },
    { name: 'Colmar', country: 'Francia', flag: '🇫🇷' },
    { name: 'Olmué', country: 'Chile', flag: '🇨🇱' }
  ];
  for (let i = 0; i < expected.length; i++) {
    const r = results[i];
    assert.strictEqual(r.placeName, expected[i].name);
    assert.strictEqual(r.country, expected[i].country);
    assert.strictEqual(r.flag, expected[i].flag);
    assert.strictEqual(r.source, 'online');
    assert.ok(Number.isFinite(r.lat) && Number.isFinite(r.lng));
  }
});

test('exif-processor & location-detector: EXIF wall-clock timezone consistency across iPhone + DSLR RAW', async () => {
  const iphoneTakenAt = ViajeExif.normalizeExifDate('2026:12:11 15:20:00');
  const dslrTakenAt = ViajeExif.normalizeExifDate('2026:12:11 15:25:00');

  assert.strictEqual(iphoneTakenAt, '2026-12-11T15:20:00');
  assert.strictEqual(dslrTakenAt, '2026-12-11T15:25:00');
  assert.ok(!iphoneTakenAt.endsWith('Z'));

  const res = await ViajeDetector.detectLocationCascade(
    {
      id: 'dslr-raw',
      fileName: 'DSCF1002.RAF',
      takenAt: dslrTakenAt
    },
    {
      locatedPhotos: [
        {
          id: 'iphone-gps',
          camera: 'Apple iPhone 16 Pro',
          takenAt: iphoneTakenAt,
          lat: 41.3874,
          lng: 2.1686,
          placeName: 'Barcelona',
          country: 'España',
          countryCode: 'ES'
        }
      ]
    }
  );

  assert.strictEqual(res.resolved, true);
  assert.strictEqual(res.level, 2);
  assert.strictEqual(res.candidate.locationSource, 'temporal');
  assert.strictEqual(res.candidate.city, 'Barcelona');
  assert.ok(res.candidate.deltaMinutes <= 5);
});

test('journey-engine & location-detector: anti null-island (0,0) & Gemini Vision coords/confidence guard', async () => {
  assert.strictEqual(ViajeEngine.hasValidCoords(0, 0), false);
  assert.strictEqual(ViajeEngine.hasValidCoords(null, null), false);
  assert.strictEqual(ViajeEngine.hasValidCoords(-35.42, -71.65), true);

  // Gemini returns city 'Siena' with lat/lng null -> resolves real coords via mocked searchCitiesOnline
  const sienaVisionFetch = async (url) => {
    if (url.includes('generativelanguage.googleapis.com')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      city: 'Siena',
                      country: 'Italia',
                      landmark: 'Piazza del Campo',
                      lat: null,
                      lng: null,
                      confidence: 0.85,
                      visualClues: 'Torre del Mangia y plaza en forma de abanico.'
                    })
                  }
                ]
              }
            }
          ]
        })
      };
    }
    if (url.includes('nominatim.openstreetmap.org/search')) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            lat: '43.3188',
            lon: '11.3308',
            display_name: 'Siena, Toscana, Italia',
            address: { city: 'Siena', state: 'Toscana', country: 'Italia', country_code: 'it' }
          }
        ]
      };
    }
    throw new Error('Unexpected URL: ' + url);
  };

  const sienaRes = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-siena-ai',
      fileName: 'DSC09001.ARW',
      takenAt: '2026-12-21T11:00:00'
    },
    {
      enableVisionAI: true,
      geminiApiKey: 'test-key',
      aiThumbBase64: 'dGVzdA==',
      fetchFn: sienaVisionFetch
    }
  );
  assert.strictEqual(sienaRes.level, 3);
  assert.strictEqual(sienaRes.candidate.locationSource, 'vision_ai');
  assert.strictEqual(sienaRes.candidate.city, 'Siena');
  assert.strictEqual(ViajeEngine.hasValidCoords(sienaRes.candidate.lat, sienaRes.candidate.lng), true);
  assert.ok(Math.abs(sienaRes.candidate.lat - 43.3188) < 0.01);
  assert.ok(Math.abs(sienaRes.candidate.lng - 11.3308) < 0.01);

  // Low-confidence Gemini (0.35) does NOT overwrite 0.86 filename suggestion
  const lowConfGeminiFetch = async (url) => {
    assert.ok(url.includes('generativelanguage.googleapis.com'));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    city: 'Madrid',
                    country: 'España',
                    landmark: null,
                    lat: 40.4168,
                    lng: -3.7038,
                    confidence: 0.35,
                    visualClues: 'Calle genérica poco nítida.'
                  })
                }
              ]
            }
          }
        ]
      })
    };
  };

  const guardRes = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-filename-guard',
      fileName: 'DSC0500_Barcelona_2026-12-11.ARW',
      takenAt: '2026-12-11T15:00:00'
    },
    {
      enableVisionAI: true,
      geminiApiKey: 'test-key',
      aiThumbBase64: 'dGVzdA==',
      fetchFn: lowConfGeminiFetch
    }
  );
  assert.strictEqual(guardRes.resolved, false);
  assert.strictEqual(guardRes.needsConfirmation, true);
  assert.strictEqual(guardRes.level, 1);
  assert.strictEqual(guardRes.candidate.locationSource, 'filename');
  assert.strictEqual(guardRes.candidate.confidence, 0.86);
  assert.strictEqual(guardRes.candidate.city, 'Barcelona');
});

test('location-detector & raw-extractor: OCR word-boundary hardening & CamelCase filenames', () => {
  assert.strictEqual(ViajeDetector.scanOcrTextForLocation('aroma de cafe'), null);
  assert.strictEqual(ViajeDetector.scanOcrTextForLocation('nice weather today'), null);

  const ocrHit = ViajeDetector.scanOcrTextForLocation('Entrada Sagrada Familia');
  assert.ok(ocrHit);
  assert.strictEqual(ocrHit.city, 'Barcelona');
  assert.strictEqual(ocrHit.placeName, 'Barcelona');

  const camelHint = ViajeRaw.parseFilenameHints('SagradaFamilia_01.ARW');
  assert.strictEqual(camelHint.placeName, 'Barcelona');
  assert.strictEqual(camelHint.cityHint, 'Barcelona');
  assert.strictEqual(camelHint.city.code, 'BCN');
});

test('location-detector: Level 3A visual similarity 48h window rejects 10-day gap & accepts 6h gap', async () => {
  const w = 48;
  const h = 48;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = y < 24 ? 30 : 220;
      rgba[idx + 1] = y < 24 ? 120 : 150;
      rgba[idx + 2] = y < 24 ? 210 : 70;
      rgba[idx + 3] = 255;
    }
  }
  const sig = ViajeExif.computeVisualSignature({ data: rgba, width: w, height: h });

  const refPhotos = [
    {
      id: 'ref-paris-win',
      takenAt: '2026-12-10T12:00:00',
      lat: 48.8566,
      lng: 2.3522,
      city: 'París',
      country: 'Francia',
      visualSignature: sig
    }
  ];

  // 10 days apart -> rejected (falls through to Level 4 ask_user)
  const tenDaysRes = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-10d',
      fileName: 'IMG_10D.jpg',
      takenAt: '2026-12-20T12:00:00',
      visualSignature: sig
    },
    { locatedPhotos: refPhotos }
  );
  assert.strictEqual(tenDaysRes.level, 4);
  assert.strictEqual(tenDaysRes.status, 'ask_user');
  assert.strictEqual(tenDaysRes.candidate, null);

  // 6 hours apart with >= 0.89 similarity -> suggested at Level 3
  const sixHoursRes = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-6h',
      fileName: 'IMG_6H.jpg',
      takenAt: '2026-12-10T18:00:00',
      visualSignature: sig
    },
    { locatedPhotos: refPhotos }
  );
  assert.strictEqual(sixHoursRes.resolved, false);
  assert.strictEqual(sixHoursRes.needsConfirmation, true);
  assert.strictEqual(sixHoursRes.level, 3);
  assert.strictEqual(sixHoursRes.status, 'suggested');
  assert.strictEqual(sixHoursRes.candidate.locationSource, 'visual_similarity');
  assert.ok(sixHoursRes.candidate.similarity >= 0.89);
  assert.strictEqual(sixHoursRes.candidate.city, 'París');
});

test('geo-data: offline gazetteer includes Düsseldorf (Dusseldorf), Toledo, Segovia, Siena, Como, Stuttgart, Dortmund, Bonn', () => {
  const dus = ViajeGeo.findCityByName('Dusseldorf');
  assert.ok(dus);
  assert.strictEqual(dus.name, 'Düsseldorf');
  assert.strictEqual(dus.country, 'Alemania');
  assert.strictEqual(dus.countryCode, 'DE');
  assert.strictEqual(dus.code, 'DUS');
  assert.strictEqual(dus.flag, '🇩🇪');

  const expectedCities = [
    ['Toledo', 'ES', '🇪🇸'],
    ['Segovia', 'ES', '🇪🇸'],
    ['Córdoba', 'ES', '🇪🇸'],
    ['Siena', 'IT', '🇮🇹'],
    ['Verona', 'IT', '🇮🇹'],
    ['Como', 'IT', '🇮🇹'],
    ['Stuttgart', 'DE', '🇩🇪'],
    ['Dortmund', 'DE', '🇩🇪'],
    ['Bonn', 'DE', '🇩🇪']
  ];
  for (const [q, cc, flag] of expectedCities) {
    const hit = ViajeGeo.findCityByName(q);
    assert.ok(hit, `Expected ${q} in offline gazetteer`);
    assert.strictEqual(hit.countryCode, cc);
    assert.strictEqual(hit.flag, flag);
  }
});

test('geo-data: normalizePlaceResult never mixes foreign flag/code across countries', () => {
  const romeGa = ViajeGeo.normalizePlaceResult({
    placeName: 'Rome',
    country: 'United States',
    countryCode: 'US',
    lat: 34.257,
    lng: -85.1647
  });
  assert.strictEqual(romeGa.placeName, 'Rome');
  assert.strictEqual(romeGa.country, 'United States');
  assert.strictEqual(romeGa.countryCode, 'US');
  assert.strictEqual(romeGa.flag, '🇺🇸');

  const westminsterCo = ViajeGeo.normalizePlaceResult({
    placeName: 'Westminster',
    country: 'United States',
    countryCode: 'US',
    lat: 39.8367,
    lng: -105.0372
  });
  assert.strictEqual(westminsterCo.placeName, 'Westminster');
  assert.strictEqual(westminsterCo.countryCode, 'US');
  assert.strictEqual(westminsterCo.flag, '🇺🇸');
});

test('geo-data: searchCitiesOnline ranks European Roma above Rome, GA and omits unrequested suburbs', async () => {
  const mockNominatimFetch = async (url) => {
    assert.ok(url.includes('nominatim.openstreetmap.org/search'));
    if (url.includes('Roma')) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            lat: '34.2570',
            lon: '-85.1647',
            importance: 0.72,
            addresstype: 'city',
            display_name: 'Rome, Floyd County, Georgia, Estados Unidos de América',
            address: {
              city: 'Rome',
              state: 'Georgia',
              country: 'Estados Unidos de América',
              country_code: 'us'
            }
          },
          {
            lat: '41.9028',
            lon: '12.4964',
            importance: 0.68,
            addresstype: 'city',
            display_name: 'Roma, Roma Capitale, Lacio, Italia',
            address: {
              city: 'Roma',
              suburb: 'Centro Storico',
              state: 'Lacio',
              country: 'Italia',
              country_code: 'it'
            }
          }
        ]
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => [
        {
          lat: '51.2277',
          lon: '6.7735',
          importance: 0.65,
          addresstype: 'city',
          display_name: 'Düsseldorf, Renania del Norte-Westfalia, Alemania',
          address: {
            city: 'Düsseldorf',
            suburb: 'Gerresheim',
            state: 'Renania del Norte-Westfalia',
            country: 'Alemania',
            country_code: 'de'
          }
        }
      ]
    };
  };

  const romaResults = await ViajeGeo.searchCitiesOnline('Roma', 6, mockNominatimFetch);
  assert.strictEqual(romaResults.length, 2);
  assert.strictEqual(romaResults[0].placeName, 'Roma');
  assert.strictEqual(romaResults[0].countryCode, 'IT');
  assert.strictEqual(romaResults[0].flag, '🇮🇹');
  assert.strictEqual(romaResults[0].subPlace, '');
  assert.strictEqual(romaResults[1].placeName, 'Rome');
  assert.strictEqual(romaResults[1].countryCode, 'US');
  assert.strictEqual(romaResults[1].flag, '🇺🇸');

  const dusResults = await ViajeGeo.searchCitiesOnline('Düsseldorf', 6, mockNominatimFetch);
  assert.strictEqual(dusResults.length, 1);
  assert.strictEqual(dusResults[0].placeName, 'Düsseldorf');
  assert.strictEqual(dusResults[0].subPlace, '');
  assert.strictEqual(dusResults[0].countryCode, 'DE');
  assert.strictEqual(dusResults[0].flag, '🇩🇪');
});

test('journey-engine: parent-child excursion keeps child stop visible without duplicating base stop and emits return + base departure arcs', () => {
  const madridRange = {
    id: 'r-madrid',
    placeName: 'Madrid',
    country: 'España',
    countryCode: 'ES',
    lat: 40.4168,
    lng: -3.7038,
    startAt: '2026-12-14T00:00:00',
    endAt: '2026-12-17T23:59:59'
  };
  const toledoRange = {
    id: 'r-toledo',
    placeName: 'Toledo',
    country: 'España',
    countryCode: 'ES',
    lat: 39.8628,
    lng: -4.0273,
    parentRangeId: 'r-madrid',
    arrivalTransport: 'train',
    startAt: '2026-12-15T09:00:00',
    endAt: '2026-12-15T19:00:00'
  };
  const ranges = [madridRange, toledoRange];

  const madridMatch = ViajeEngine.matchItineraryRange('2026-12-14T16:00:00', ranges);
  assert.ok(madridMatch);
  assert.strictEqual(madridMatch.placeName, 'Madrid');
  assert.strictEqual(madridMatch.city, 'Madrid');
  assert.strictEqual(madridMatch.subPlace, '');
  assert.strictEqual(madridMatch.parentRangeId, null);
  assert.strictEqual(madridMatch.parentPlaceName, null);

  const toledoMatch = ViajeEngine.matchItineraryRange('2026-12-15T12:30:00', ranges);
  assert.ok(toledoMatch);
  assert.strictEqual(toledoMatch.rangeId, 'r-toledo');
  assert.strictEqual(toledoMatch.parentRangeId, 'r-madrid');
  assert.strictEqual(toledoMatch.parentPlaceName, 'Madrid');
  assert.strictEqual(toledoMatch.placeName, 'Toledo');
  assert.strictEqual(toledoMatch.city, 'Toledo');
  assert.strictEqual(toledoMatch.subPlace, '');
  assert.ok(Math.abs(toledoMatch.lat - 39.8628) < 0.001);
  assert.ok(Math.abs(toledoMatch.lng - (-4.0273)) < 0.001);

  // Child without coordinates falls back to parent coordinates while keeping its own placeName
  const childNoCoords = [
    madridRange,
    {
      id: 'r-arcos',
      placeName: 'Excursión Sierra',
      parentRangeId: 'r-madrid',
      startAt: '2026-12-16T10:00:00',
      endAt: '2026-12-16T14:00:00'
    }
  ];
  const fallbackMatch = ViajeEngine.matchItineraryRange('2026-12-16T11:00:00', childNoCoords);
  assert.ok(fallbackMatch);
  assert.strictEqual(fallbackMatch.placeName, 'Excursión Sierra');
  assert.strictEqual(fallbackMatch.parentRangeId, 'r-madrid');
  assert.strictEqual(fallbackMatch.parentPlaceName, 'Madrid');
  assert.ok(Math.abs(fallbackMatch.lat - 40.4168) < 0.001);

  // buildJourney keeps Toledo visible, preserves subDestinations on Madrid, and emits return arc + Madrid -> Barcelona without duplicating Madrid
  const journey = ViajeEngine.buildJourney({
    itineraryRanges: ranges,
    photos: [
      {
        id: 'mad-1',
        takenAt: '2026-12-14T16:00:00',
        lat: madridMatch.lat,
        lng: madridMatch.lng,
        placeName: madridMatch.placeName,
        subPlace: madridMatch.subPlace,
        country: madridMatch.country,
        countryCode: madridMatch.countryCode
      },
      {
        id: 'mad-2',
        takenAt: '2026-12-14T18:30:00',
        lat: 40.4200,
        lng: -3.6887,
        placeName: 'Madrid',
        subPlace: 'Parque del Retiro',
        country: 'España',
        countryCode: 'ES'
      },
      {
        id: 'tol-1',
        takenAt: '2026-12-15T12:30:00',
        lat: toledoMatch.lat,
        lng: toledoMatch.lng,
        placeName: toledoMatch.placeName,
        subPlace: toledoMatch.subPlace,
        country: toledoMatch.country,
        countryCode: toledoMatch.countryCode,
        rangeId: toledoMatch.rangeId
      },
      {
        id: 'bcn-1',
        takenAt: '2026-12-18T11:00:00',
        lat: 41.3874,
        lng: 2.1686,
        placeName: 'Barcelona',
        country: 'España',
        countryCode: 'ES'
      }
    ]
  });

  assert.deepStrictEqual(
    journey.stops.map((s) => s.placeName),
    ['Madrid', 'Toledo', 'Barcelona']
  );

  const madridStop = journey.stops[0];
  assert.strictEqual(madridStop.placeName, 'Madrid');
  assert.strictEqual(madridStop.title, 'Madrid');
  assert.strictEqual(madridStop.photos.length, 2);
  assert.deepStrictEqual(madridStop.subDestinations, [
    { label: 'Madrid ciudad', count: 1, isMain: true },
    { label: 'Parque del Retiro', count: 1, isMain: false }
  ]);

  const toledoStop = journey.stops[1];
  assert.strictEqual(toledoStop.placeName, 'Toledo');
  assert.strictEqual(toledoStop.isExcursion, true);
  assert.strictEqual(toledoStop.parentStopName, 'Madrid');
  assert.strictEqual(toledoStop.parentRangeId, 'r-madrid');
  assert.strictEqual(toledoStop.parentStopKey, 'madrid-1');
  assert.strictEqual(toledoStop.photos.length, 1);

  // Single-place stop stays uncluttered
  const bcnStop = journey.stops[2];
  assert.strictEqual(bcnStop.placeName, 'Barcelona');
  assert.deepStrictEqual(bcnStop.subDestinations, []);

  // 3 arcs: Madrid->Toledo, Toledo->Madrid (isReturnArc), Madrid->Barcelona (fromBaseStop: Madrid)
  assert.strictEqual(journey.segments.length, 3);
  assert.strictEqual(journey.segments[0].fromPlaceName, 'Madrid');
  assert.strictEqual(journey.segments[0].toPlaceName, 'Toledo');
  assert.strictEqual(journey.segments[1].fromPlaceName, 'Toledo');
  assert.strictEqual(journey.segments[1].toPlaceName, 'Madrid');
  assert.strictEqual(journey.segments[1].isReturnArc, true);
  assert.strictEqual(journey.segments[2].fromPlaceName, 'Madrid');
  assert.strictEqual(journey.segments[2].toPlaceName, 'Barcelona');
  assert.strictEqual(journey.segments[2].fromBaseStop, 'Madrid');
});

test('journey-engine: groupStopsByCountry builds consecutive country chapters with photoCount & internalKm', () => {
  const journey = ViajeEngine.buildJourney({
    photos: [
      { id: 'cl-1', takenAt: '2026-12-10T07:00:00', lat: -35.4264, lng: -71.6554, placeName: 'Talca', country: 'Chile', countryCode: 'CL' },
      { id: 'cl-2', takenAt: '2026-12-10T18:00:00', lat: -33.4489, lng: -70.6693, placeName: 'Santiago', country: 'Chile', countryCode: 'CL' },
      { id: 'es-1', takenAt: '2026-12-11T17:00:00', lat: 41.3874, lng: 2.1686, placeName: 'Barcelona', country: 'España', countryCode: 'ES' },
      { id: 'es-2', takenAt: '2026-12-12T10:00:00', lat: 41.4036, lng: 2.1744, placeName: 'Barcelona', country: 'España', countryCode: 'ES' },
      { id: 'es-3', takenAt: '2026-12-14T15:00:00', lat: 40.4168, lng: -3.7038, placeName: 'Madrid', country: 'España', countryCode: 'ES' },
      { id: 'it-1', takenAt: '2026-12-18T12:00:00', lat: 41.9028, lng: 12.4964, placeName: 'Roma', country: 'Italia', countryCode: 'IT' },
      { id: 'cl-ret', takenAt: '2026-12-24T09:00:00', lat: -35.4264, lng: -71.6554, placeName: 'Talca', country: 'Chile', countryCode: 'CL' }
    ],
    notes: [
      { id: 'n-es', takenAt: '2026-12-14T16:00:00', lat: 40.4168, lng: -3.7038, placeName: 'Madrid' }
    ]
  });

  const chapters = ViajeEngine.groupStopsByCountry(journey.stops, journey.segments);
  assert.strictEqual(chapters.length, 4);

  // 1. Chile outbound
  assert.strictEqual(chapters[0].country, 'Chile');
  assert.strictEqual(chapters[0].countryCode, 'CL');
  assert.strictEqual(chapters[0].flag, '🇨🇱');
  assert.strictEqual(chapters[0].stops.length, 2);
  assert.strictEqual(chapters[0].photoCount, 2);
  assert.strictEqual(chapters[0].noteCount, 0);
  assert.ok(chapters[0].internalKm >= 230 && chapters[0].internalKm <= 250, `Expected Talca-Santiago ~240km, got ${chapters[0].internalKm}`);

  // 2. España (Barcelona -> Madrid)
  assert.strictEqual(chapters[1].country, 'España');
  assert.strictEqual(chapters[1].countryCode, 'ES');
  assert.strictEqual(chapters[1].flag, '🇪🇸');
  assert.strictEqual(chapters[1].stops.length, 2);
  assert.strictEqual(chapters[1].photoCount, 3);
  assert.strictEqual(chapters[1].noteCount, 1);
  assert.ok(chapters[1].internalKm >= 490 && chapters[1].internalKm <= 520, `Expected BCN-MAD ~505km, got ${chapters[1].internalKm}`);
  assert.strictEqual(chapters[1].startAt, '2026-12-11T17:00:00');
  assert.strictEqual(chapters[1].endAt, '2026-12-14T16:00:00');

  // 3. Italia
  assert.strictEqual(chapters[2].country, 'Italia');
  assert.strictEqual(chapters[2].countryCode, 'IT');
  assert.strictEqual(chapters[2].stops.length, 1);
  assert.strictEqual(chapters[2].photoCount, 1);
  assert.strictEqual(chapters[2].internalKm, 0);

  // 4. Chile return (separate consecutive visit)
  assert.strictEqual(chapters[3].country, 'Chile');
  assert.strictEqual(chapters[3].stops.length, 1);
  assert.strictEqual(chapters[3].photoCount, 1);
  assert.strictEqual(chapters[3].internalKm, 0);
});

test('journey-engine: findNearbyParentRange suggests Madrid for Toledo (<= 90km) and returns null for Barcelona (> 90km)', () => {
  const ranges = [
    {
      id: 'r-madrid',
      placeName: 'Madrid',
      lat: 40.4168,
      lng: -3.7038,
      startAt: '2026-12-14T00:00:00',
      endAt: '2026-12-17T23:59:59'
    },
    {
      id: 'r-child-segovia',
      placeName: 'Segovia',
      lat: 40.9429,
      lng: -4.1088,
      parentRangeId: 'r-madrid',
      startAt: '2026-12-16T09:00:00',
      endAt: '2026-12-16T18:00:00'
    },
    {
      id: 'r-toledo',
      placeName: 'Toledo',
      lat: 39.8628,
      lng: -4.0273,
      startAt: '2026-12-15T09:00:00',
      endAt: '2026-12-15T18:00:00'
    }
  ];

  // Toledo (~67 km from Madrid) suggests r-madrid (ignores r-toledo via excludeId & ignores child r-child-segovia)
  const nearMadrid = ViajeEngine.findNearbyParentRange(
    { lat: 39.8628, lng: -4.0273 },
    ranges,
    'r-toledo',
    90
  );
  assert.ok(nearMadrid);
  assert.strictEqual(nearMadrid.range.id, 'r-madrid');
  assert.ok(nearMadrid.distanceKm >= 60 && nearMadrid.distanceKm <= 75, `Expected ~67km, got ${nearMadrid.distanceKm}`);

  // Barcelona (~505 km from Madrid) -> null
  const nearBarcelona = ViajeEngine.findNearbyParentRange(
    { lat: 41.3874, lng: 2.1686 },
    ranges,
    null,
    90
  );
  assert.strictEqual(nearBarcelona, null);
});

test('journey-engine: excursion Toledo nested in Madrid keeps 3 stops [Madrid, Toledo, Londres] and emits return arc + Madrid->Londres flight', () => {
  const nestedRangesNoParentId = [
    {
      id: 'r-madrid',
      placeName: 'Madrid',
      country: 'España',
      countryCode: 'ES',
      lat: 40.4168,
      lng: -3.7038,
      startAt: '2026-12-12T10:00:00',
      endAt: '2026-12-15T16:20:00',
      arrivalTransport: 'train'
    },
    {
      id: 'r-toledo',
      placeName: 'Toledo',
      country: 'España',
      countryCode: 'ES',
      lat: 39.8628,
      lng: -4.0273,
      startAt: '2026-12-14T00:50:00',
      endAt: '2026-12-14T16:20:00',
      arrivalTransport: 'bus'
    },
    {
      id: 'r-londres',
      placeName: 'Londres',
      country: 'Reino Unido',
      countryCode: 'GB',
      lat: 51.5074,
      lng: -0.1278,
      startAt: '2026-12-15T18:50:00',
      endAt: '2026-12-21T15:04:00',
      arrivalTransport: 'flight'
    }
  ];

  const basePhotos = [
    {
      id: 'gps-madrid',
      takenAt: '2026-12-13T11:00:00',
      lat: 40.4168,
      lng: -3.7038,
      placeName: 'Madrid',
      country: 'España',
      countryCode: 'ES',
      locationSource: 'exif'
    },
    {
      id: 'gps-toledo',
      takenAt: '2026-12-14T12:00:00',
      lat: 39.8628,
      lng: -4.0273,
      placeName: 'Toledo',
      country: 'España',
      countryCode: 'ES',
      locationSource: 'exif'
    },
    {
      id: 'gps-londres',
      takenAt: '2026-12-16T10:00:00',
      lat: 51.5074,
      lng: -0.1278,
      placeName: 'Londres',
      country: 'Reino Unido',
      countryCode: 'GB',
      locationSource: 'exif'
    }
  ];

  // Case 1: Overlapping/nested range WITHOUT explicit parentRangeId and NO photo in Madrid after Toledo
  const jNested = ViajeEngine.buildJourney({
    itineraryRanges: nestedRangesNoParentId,
    photos: basePhotos
  });

  assert.deepStrictEqual(
    jNested.stops.map((s) => s.placeName),
    ['Madrid', 'Toledo', 'Londres']
  );
  assert.deepStrictEqual(
    jNested.stops.map((s) => s.indexLabel),
    ['01', '02', '03']
  );
  assert.deepStrictEqual(
    jNested.stops.map((s) => s.key),
    ['madrid-1', 'toledo-1', 'londres-1']
  );

  assert.strictEqual(jNested.stops[1].isExcursion, true);
  assert.strictEqual(jNested.stops[1].parentStopName, 'Madrid');
  assert.strictEqual(jNested.stops[1].parentRangeId, 'r-madrid');
  assert.strictEqual(jNested.stops[1].parentStopKey, 'madrid-1');

  assert.strictEqual(jNested.segments.length, 3);
  assert.strictEqual(jNested.segments[0].fromPlaceName, 'Madrid');
  assert.strictEqual(jNested.segments[0].toPlaceName, 'Toledo');
  assert.strictEqual(jNested.segments[0].transport, 'bus');
  assert.ok(!jNested.segments[0].isReturnArc);

  assert.strictEqual(jNested.segments[1].fromPlaceName, 'Toledo');
  assert.strictEqual(jNested.segments[1].toPlaceName, 'Madrid');
  assert.strictEqual(jNested.segments[1].transport, 'bus');
  assert.strictEqual(jNested.segments[1].isReturnArc, true);

  assert.strictEqual(jNested.segments[2].fromPlaceName, 'Madrid');
  assert.strictEqual(jNested.segments[2].from.placeName, 'Madrid');
  assert.strictEqual(jNested.segments[2].toPlaceName, 'Londres');
  assert.strictEqual(jNested.segments[2].transport, 'flight');
  assert.strictEqual(jNested.segments[2].fromBaseStop, 'Madrid');
  assert.strictEqual(jNested.segments[2].stableKey, 'leg:madrid->londres');

  const expectedTotalKm = jNested.segments.reduce((sum, seg) => sum + seg.km, 0);
  assert.strictEqual(jNested.stats.totalKm, expectedTotalKm);

  // Case 2: Explicit parentRangeId with photo taken back in Madrid after Toledo -> real return stop naturally exists
  const explicitRanges = nestedRangesNoParentId.map((r) =>
    r.id === 'r-toledo' ? Object.assign({}, r, { parentRangeId: 'r-madrid', arrivalTransport: 'train' }) : r
  );
  const jWithReturnPhoto = ViajeEngine.buildJourney({
    itineraryRanges: explicitRanges,
    photos: [
      ...basePhotos,
      {
        id: 'gps-madrid-after',
        takenAt: '2026-12-14T20:00:00',
        lat: 40.4168,
        lng: -3.7038,
        placeName: 'Madrid',
        country: 'España',
        countryCode: 'ES',
        locationSource: 'exif'
      }
    ]
  });

  assert.deepStrictEqual(
    jWithReturnPhoto.stops.map((s) => s.placeName),
    ['Madrid', 'Toledo', 'Madrid', 'Londres']
  );
  assert.ok(!jWithReturnPhoto.stops[2].isReturnToBase);
  assert.strictEqual(jWithReturnPhoto.stops[2].photos.length, 1);
  assert.strictEqual(jWithReturnPhoto.segments[0].transport, 'train');
  assert.strictEqual(jWithReturnPhoto.segments[1].transport, 'train');
  assert.strictEqual(jWithReturnPhoto.segments[2].fromPlaceName, 'Madrid');
  assert.strictEqual(jWithReturnPhoto.segments[2].toPlaceName, 'Londres');
  assert.strictEqual(jWithReturnPhoto.segments[2].transport, 'flight');
});

test('journey-engine & geo-data: stale local-fallback Colonia snap in Düsseldorf auto-heals to Düsseldorf and DUS airport normalizes cleanly', () => {
  const dusNorm = ViajeGeo.normalizePlaceResult({
    placeName: 'Düsseldorf Airport',
    country: 'Alemania',
    countryCode: 'DE',
    lat: 51.2895,
    lng: 6.7668
  });
  assert.strictEqual(dusNorm.placeName, 'Düsseldorf');
  assert.strictEqual(dusNorm.code, 'DUS');

  const journey = ViajeEngine.buildJourney({
    itineraryRanges: [
      {
        id: 'r-dus',
        placeName: 'Düsseldorf',
        country: 'Alemania',
        countryCode: 'DE',
        lat: 51.2277,
        lng: 6.7735,
        startAt: '2026-12-21T21:30:00',
        endAt: '2026-12-26T00:40:00'
      },
      {
        id: 'r-cgn',
        placeName: 'Colonia',
        country: 'Alemania',
        countryCode: 'DE',
        lat: 50.9375,
        lng: 6.9603,
        startAt: '2026-12-26T10:00:00',
        endAt: '2026-12-27T18:00:00'
      }
    ],
    photos: [
      {
        id: 'dus-airport-stale-fallback',
        takenAt: '2026-12-21T22:00:00',
        lat: 51.2895,
        lng: 6.7668,
        placeName: 'Colonia',
        country: 'Alemania',
        countryCode: 'DE',
        locationSource: 'exif',
        geocodeSource: 'local-fallback',
        geocodeResolved: false
      },
      {
        id: 'cgn-real',
        takenAt: '2026-12-26T12:00:00',
        lat: 50.9375,
        lng: 6.9603,
        placeName: 'Colonia',
        country: 'Alemania',
        countryCode: 'DE',
        locationSource: 'exif',
        geocodeSource: 'nominatim',
        geocodeResolved: true
      }
    ]
  });

  assert.deepStrictEqual(
    journey.stops.map((s) => s.placeName),
    ['Düsseldorf', 'Colonia']
  );
  assert.strictEqual(journey.stops[0].photos[0].id, 'dus-airport-stale-fallback');
  assert.strictEqual(journey.stops[1].photos[0].id, 'cgn-real');
});

test('journey-engine: arrivalTransport on itineraryRanges and stableLegKey in stopOverrides survive inserted stops', () => {
  const ranges = [
    {
      id: 'r-curico',
      placeName: 'Curicó',
      lat: -34.9828,
      lng: -71.2394,
      startAt: '2026-12-10T08:00:00',
      endAt: '2026-12-10T11:00:00',
      arrivalTransport: 'car'
    },
    {
      id: 'r-santiago',
      placeName: 'Santiago',
      lat: -33.4489,
      lng: -70.6693,
      startAt: '2026-12-10T13:00:00',
      endAt: '2026-12-10T22:00:00',
      arrivalTransport: 'bus'
    },
    {
      id: 'r-londres',
      placeName: 'Londres',
      lat: 51.5074,
      lng: -0.1278,
      startAt: '2026-12-11T15:00:00',
      endAt: '2026-12-14T20:00:00',
      arrivalTransport: 'flight'
    }
  ];

  const basePhotos = [
    { id: 'p-talca', takenAt: '2026-12-10T06:45:00', lat: -35.4264, lng: -71.6554, placeName: 'Talca' },
    { id: 'p-curico', takenAt: '2026-12-10T09:00:00', lat: -34.9828, lng: -71.2394, placeName: 'Curicó' },
    { id: 'p-santiago', takenAt: '2026-12-10T15:00:00', lat: -33.4489, lng: -70.6693, placeName: 'Santiago' },
    { id: 'p-londres', takenAt: '2026-12-11T17:00:00', lat: 51.5074, lng: -0.1278, placeName: 'Londres' },
    { id: 'p-paris', takenAt: '2026-12-15T10:00:00', lat: 48.8566, lng: 2.3522, placeName: 'París' }
  ];

  const legLondresParis = ViajeEngine.buildStableLegKey('Londres', 'París');
  assert.strictEqual(legLondresParis, 'leg:londres->paris');

  const stopOverrides = {
    [legLondresParis]: { nextTransport: 'train' }
  };

  const j1 = ViajeEngine.buildJourney({
    photos: basePhotos,
    itineraryRanges: ranges,
    stopOverrides
  });

  assert.deepStrictEqual(
    j1.segments.map((s) => s.transport),
    ['car', 'bus', 'flight', 'train']
  );

  // Insert an earlier stop (Linares before Talca, plus a second Santiago visit earlier) -> indices & keys shift!
  const withEarlierStops = [
    { id: 'p-linares', takenAt: '2026-12-09T18:00:00', lat: -35.8454, lng: -71.5979, placeName: 'Linares' },
    { id: 'p-stgo-pre', takenAt: '2026-12-09T21:00:00', lat: -33.4489, lng: -70.6693, placeName: 'Santiago' },
    ...basePhotos
  ];

  const j2 = ViajeEngine.buildJourney({
    photos: withEarlierStops,
    itineraryRanges: ranges,
    stopOverrides
  });

  assert.deepStrictEqual(
    j2.stops.map((s) => s.placeName),
    ['Linares', 'Santiago', 'Talca', 'Curicó', 'Santiago', 'Londres', 'París']
  );
  // Check exact transport modes on the shifted legs:
  // Talca->Curicó ('car' via range), Curicó->Santiago ('bus' via range),
  // Santiago->Londres ('flight' via range), Londres->París ('train' via stableLegKey)
  const segTalcaCurico = j2.segments.find((s) => s.fromPlaceName === 'Talca' && s.toPlaceName === 'Curicó');
  const segCuricoStgo = j2.segments.find((s) => s.fromPlaceName === 'Curicó' && s.toPlaceName === 'Santiago');
  const segStgoLondres = j2.segments.find((s) => s.fromPlaceName === 'Santiago' && s.toPlaceName === 'Londres');
  const segLondresParis = j2.segments.find((s) => s.fromPlaceName === 'Londres' && s.toPlaceName === 'París');

  assert.strictEqual(segTalcaCurico.transport, 'car');
  assert.strictEqual(segCuricoStgo.transport, 'bus');
  assert.strictEqual(segStgoLondres.transport, 'flight');
  assert.strictEqual(segLondresParis.transport, 'train');
});

test('journey-engine: excursion Colonia inside Düsseldorf range always places Düsseldorf before Colonia (Case A & Case B)', () => {
  const ranges = [
    {
      id: 'r-londres',
      placeName: 'Londres',
      country: 'Reino Unido',
      countryCode: 'GB',
      lat: 51.5074,
      lng: -0.1278,
      startAt: '2026-12-15T00:00:00',
      endAt: '2026-12-21T15:04:00'
    },
    {
      id: 'r-dusseldorf',
      placeName: 'Düsseldorf',
      country: 'Alemania',
      countryCode: 'DE',
      lat: 51.2277,
      lng: 6.7735,
      startAt: '2026-12-21T21:30:00',
      endAt: '2026-12-26T00:40:00',
      arrivalTransport: 'flight'
    },
    {
      id: 'r-roma',
      placeName: 'Roma',
      country: 'Italia',
      countryCode: 'IT',
      lat: 41.9028,
      lng: 12.4964,
      startAt: '2026-12-26T18:20:00',
      endAt: '2027-01-03T23:59:59',
      arrivalTransport: 'flight'
    }
  ];

  const photoLondres = {
    id: 'p-lon',
    takenAt: '2026-12-18T12:00:00',
    lat: 51.5074,
    lng: -0.1278,
    placeName: 'Londres',
    country: 'Reino Unido',
    countryCode: 'GB',
    locationSource: 'exif'
  };
  const photoColonia = {
    id: 'p-cgn',
    takenAt: '2026-12-22T14:00:00',
    lat: 50.9375,
    lng: 6.9603,
    placeName: 'Colonia',
    country: 'Alemania',
    countryCode: 'DE',
    locationSource: 'exif'
  };
  const photoDusseldorf = {
    id: 'p-dus',
    takenAt: '2026-12-24T19:00:00',
    lat: 51.2277,
    lng: 6.7735,
    placeName: 'Düsseldorf',
    country: 'Alemania',
    countryCode: 'DE',
    locationSource: 'exif'
  };
  const photoRoma = {
    id: 'p-rom',
    takenAt: '2026-12-27T10:00:00',
    lat: 41.9028,
    lng: 12.4964,
    placeName: 'Roma',
    country: 'Italia',
    countryCode: 'IT',
    locationSource: 'exif'
  };

  // Case A: Colonia photo (22 dic) is BEFORE first Düsseldorf photo (24 dic), with NO separate Colonia range
  const journeyA = ViajeEngine.buildJourney({
    itineraryRanges: ranges,
    photos: [photoLondres, photoColonia, photoDusseldorf, photoRoma]
  });

  assert.deepStrictEqual(
    journeyA.stops.map((s) => s.placeName),
    ['Londres', 'Düsseldorf', 'Colonia', 'Roma']
  );
  assert.deepStrictEqual(
    journeyA.stops.map((s) => s.indexLabel),
    ['01', '02', '03', '04']
  );
  assert.deepStrictEqual(
    journeyA.stops.map((s) => s.key),
    ['londres-1', 'dusseldorf-1', 'colonia-1', 'roma-1']
  );

  assert.strictEqual(journeyA.stops[1].startAt, '2026-12-21T21:30:00');
  assert.strictEqual(journeyA.stops[1].photos.length, 1);
  assert.strictEqual(journeyA.stops[2].isExcursion, true);
  assert.strictEqual(journeyA.stops[2].parentStopName, 'Düsseldorf');
  assert.strictEqual(journeyA.stops[2].parentRangeId, 'r-dusseldorf');
  assert.strictEqual(journeyA.stops[2].parentStopKey, 'dusseldorf-1');

  assert.strictEqual(journeyA.segments.length, 4);
  assert.strictEqual(journeyA.segments[0].fromPlaceName, 'Londres');
  assert.strictEqual(journeyA.segments[0].toPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyA.segments[0].transport, 'flight');

  assert.strictEqual(journeyA.segments[1].fromPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyA.segments[1].toPlaceName, 'Colonia');
  assert.ok(!journeyA.segments[1].isReturnArc);

  assert.strictEqual(journeyA.segments[2].fromPlaceName, 'Colonia');
  assert.strictEqual(journeyA.segments[2].toPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyA.segments[2].isReturnArc, true);

  assert.strictEqual(journeyA.segments[3].fromPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyA.segments[3].toPlaceName, 'Roma');
  assert.strictEqual(journeyA.segments[3].transport, 'flight');
  assert.strictEqual(journeyA.segments[3].fromBaseStop, 'Düsseldorf');

  // Case B: 0 photos in Düsseldorf, only Colonia (22 dic) inside Düsseldorf range
  const journeyB = ViajeEngine.buildJourney({
    itineraryRanges: ranges,
    photos: [photoLondres, photoColonia, photoRoma]
  });

  assert.deepStrictEqual(
    journeyB.stops.map((s) => s.placeName),
    ['Londres', 'Düsseldorf', 'Colonia', 'Roma']
  );
  assert.deepStrictEqual(
    journeyB.stops.map((s) => s.key),
    ['londres-1', 'dusseldorf-1', 'colonia-1', 'roma-1']
  );
  assert.strictEqual(journeyB.stops[1].isRangeBase, true);
  assert.strictEqual(journeyB.stops[1].photos.length, 0);
  assert.strictEqual(journeyB.stops[1].notes.length, 0);
  assert.strictEqual(journeyB.stops[1].startAt, '2026-12-21T21:30:00');
  assert.strictEqual(journeyB.stops[1].endAt, '2026-12-26T00:40:00');
  assert.strictEqual(journeyB.stops[2].isExcursion, true);
  assert.strictEqual(journeyB.stops[2].parentStopName, 'Düsseldorf');
  assert.strictEqual(journeyB.stops[2].parentStopKey, 'dusseldorf-1');

  assert.strictEqual(journeyB.segments.length, 4);
  assert.strictEqual(journeyB.segments[0].fromPlaceName, 'Londres');
  assert.strictEqual(journeyB.segments[0].toPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyB.segments[0].transport, 'flight');
  assert.strictEqual(journeyB.segments[1].fromPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyB.segments[1].toPlaceName, 'Colonia');
  assert.strictEqual(journeyB.segments[2].fromPlaceName, 'Colonia');
  assert.strictEqual(journeyB.segments[2].toPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyB.segments[2].isReturnArc, true);
  assert.strictEqual(journeyB.segments[3].fromPlaceName, 'Düsseldorf');
  assert.strictEqual(journeyB.segments[3].toPlaceName, 'Roma');
  assert.strictEqual(journeyB.segments[3].transport, 'flight');
  assert.strictEqual(journeyB.segments[3].fromBaseStop, 'Düsseldorf');

  // Guard: a far-away photo (> 120 km, e.g. París ~410 km from Düsseldorf) without its own range is NOT treated as an excursion
  const journeyFar = ViajeEngine.buildJourney({
    itineraryRanges: ranges,
    photos: [
      photoLondres,
      {
        id: 'p-par-far',
        takenAt: '2026-12-22T14:00:00',
        lat: 48.8566,
        lng: 2.3522,
        placeName: 'París',
        country: 'Francia',
        countryCode: 'FR',
        locationSource: 'exif'
      },
      photoDusseldorf,
      photoRoma
    ]
  });
  assert.deepStrictEqual(
    journeyFar.stops.map((s) => s.placeName),
    ['Londres', 'París', 'Düsseldorf', 'Roma']
  );
  assert.ok(!journeyFar.stops[1].isExcursion);
});

test('geo-data & journey-engine: London boroughs merge into ONE Londres stop with ZERO local walking legs while Colonia (~34km) and Toledo (~67km) stay excursions', () => {
  // 1. Verify METRO_ALIASES maps London boroughs cleanly to Londres with subPlace preserved
  const londonSamples = ['Southwark', 'Tower Hamlets', 'Canary Wharf', 'Lambeth', 'Soho', 'Greater London'];
  for (const area of londonSamples) {
    const norm = ViajeGeo.normalizePlaceResult({ placeName: area, countryCode: 'GB' });
    assert.strictEqual(norm.placeName, 'Londres', `${area} should normalize to Londres`);
    assert.strictEqual(norm.subPlace, area, `${area} should preserve subPlace`);
    assert.strictEqual(norm.code, 'LON');
    assert.strictEqual(norm.country, 'Reino Unido');
    assert.strictEqual(norm.countryCode, 'GB');
    assert.strictEqual(norm.flag, '🇬🇧');
  }

  // 2. Full journey with Madrid (+ Toledo day-trip), Londres (multiple boroughs + unlisted metro sub-area), and Düsseldorf (+ Colonia day-trip)
  const ranges = [
    {
      id: 'r-madrid',
      placeName: 'Madrid',
      country: 'España',
      countryCode: 'ES',
      lat: 40.4168,
      lng: -3.7038,
      startAt: '2026-12-12T08:00:00',
      endAt: '2026-12-15T16:00:00'
    },
    {
      id: 'r-londres',
      placeName: 'Londres',
      country: 'Reino Unido',
      countryCode: 'GB',
      lat: 51.5072,
      lng: -0.1276,
      startAt: '2026-12-15T18:00:00',
      endAt: '2026-12-21T15:00:00',
      arrivalTransport: 'flight'
    },
    {
      id: 'r-dusseldorf',
      placeName: 'Düsseldorf',
      country: 'Alemania',
      countryCode: 'DE',
      lat: 51.2277,
      lng: 6.7735,
      startAt: '2026-12-21T18:00:00',
      endAt: '2026-12-26T12:00:00',
      arrivalTransport: 'flight'
    }
  ];

  // Use a tight clusterRadiusKm (5 km) to ensure Canary Wharf (~7.2 km) & Heathrow (~23 km) still merge into ONE Londres stop
  const journey = ViajeEngine.buildJourney({
    clusterRadiusKm: 5,
    itineraryRanges: ranges,
    photos: [
      { id: 'mad-1', takenAt: '2026-12-13T10:00:00', lat: 40.4168, lng: -3.7038, placeName: 'Madrid', countryCode: 'ES', locationSource: 'exif' },
      { id: 'tol-1', takenAt: '2026-12-14T12:00:00', lat: 39.8628, lng: -4.0273, placeName: 'Toledo', countryCode: 'ES', locationSource: 'exif' },
      { id: 'lon-westminster', takenAt: '2026-12-16T10:00:00', lat: 51.4995, lng: -0.1248, placeName: 'Westminster', countryCode: 'GB', locationSource: 'exif' },
      { id: 'lon-southwark', takenAt: '2026-12-16T15:00:00', lat: 51.5055, lng: -0.0910, placeName: 'Southwark', countryCode: 'GB', locationSource: 'exif' },
      { id: 'lon-tower', takenAt: '2026-12-17T11:00:00', lat: 51.5150, lng: -0.0560, placeName: 'Tower Hamlets', countryCode: 'GB', locationSource: 'exif' },
      { id: 'lon-canary', takenAt: '2026-12-18T14:00:00', lat: 51.5054, lng: -0.0235, placeName: 'Canary Wharf', countryCode: 'GB', locationSource: 'exif' },
      { id: 'lon-unlisted', takenAt: '2026-12-19T16:00:00', lat: 51.5416, lng: -0.1462, placeName: 'Chalk Farm', countryCode: 'GB', locationSource: 'exif' },
      { id: 'dus-1', takenAt: '2026-12-22T11:00:00', lat: 51.2277, lng: 6.7735, placeName: 'Düsseldorf', countryCode: 'DE', locationSource: 'exif' },
      { id: 'cgn-1', takenAt: '2026-12-23T14:00:00', lat: 50.9375, lng: 6.9603, placeName: 'Colonia', countryCode: 'DE', locationSource: 'exif' }
    ]
  });

  assert.deepStrictEqual(
    journey.stops.map((s) => s.placeName),
    ['Madrid', 'Toledo', 'Londres', 'Düsseldorf', 'Colonia']
  );

  // Only ONE Londres stop, containing all 5 London borough photos & preserving subPlaces
  const londonStops = journey.stops.filter((s) => s.placeName === 'Londres');
  assert.strictEqual(londonStops.length, 1);
  assert.strictEqual(londonStops[0].photos.length, 5);
  for (const expectedSub of ['Westminster', 'Southwark', 'Tower Hamlets', 'Canary Wharf', 'Chalk Farm']) {
    assert.ok(londonStops[0].subPlaces.includes(expectedSub), `Expected subPlace ${expectedSub} in Londres`);
  }

  // ZERO 'local' walking legs anywhere in the journey
  const localLegs = journey.segments.filter((seg) => seg.transport === 'local');
  assert.strictEqual(localLegs.length, 0, `Expected 0 local walking legs, got ${JSON.stringify(localLegs)}`);

  // Toledo (~67 km) and Colonia (~34 km) remain visible day-trip excursions
  const toledoStop = journey.stops.find((s) => s.placeName === 'Toledo');
  assert.ok(toledoStop);
  assert.strictEqual(toledoStop.isExcursion, true);
  assert.strictEqual(toledoStop.parentStopName, 'Madrid');

  const coloniaStop = journey.stops.find((s) => s.placeName === 'Colonia');
  assert.ok(coloniaStop);
  assert.strictEqual(coloniaStop.isExcursion, true);
  assert.strictEqual(coloniaStop.parentStopName, 'Düsseldorf');

  // 3. Minimum excursion distance (< 25 km without parentRangeId): inner-city neighborhood range (~10 km) is NOT inferred as excursion
  const sub25kmJourney = ViajeEngine.buildJourney({
    clusterRadiusKm: 5,
    itineraryRanges: [
      {
        id: 'r-lon',
        placeName: 'Londres',
        country: 'Reino Unido',
        countryCode: 'GB',
        lat: 51.5072,
        lng: -0.1276,
        startAt: '2026-12-15T00:00:00',
        endAt: '2026-12-20T23:59:59'
      },
      {
        id: 'r-barrio',
        placeName: 'Barrio Cercano',
        country: 'Reino Unido',
        countryCode: 'GB',
        lat: 51.5500,
        lng: -0.0200, // ~8.8 km from Londres
        startAt: '2026-12-17T10:00:00',
        endAt: '2026-12-17T16:00:00'
      }
    ],
    photos: [
      { id: 'p-lon', takenAt: '2026-12-16T12:00:00', lat: 51.5072, lng: -0.1276, placeName: 'Londres', countryCode: 'GB', locationSource: 'exif' },
      { id: 'p-barrio', takenAt: '2026-12-17T12:00:00', lat: 51.5500, lng: -0.0200, placeName: 'Barrio Cercano', countryCode: 'GB', locationSource: 'exif' }
    ]
  });
  const barrioStop = sub25kmJourney.stops.find((s) => s.placeName === 'Barrio Cercano');
  assert.ok(barrioStop);
  assert.ok(!barrioStop.isExcursion, 'Stop < 25 km away without parentRangeId must not become an excursion');
});

test('exif-processor: shouldApplyCameraClockOffset guard, buildQuickPreFingerprint, and readFileBytes ICLOUD_TIMEOUT', async () => {
  const DAY = 86400000;
  const nowMs = Date.parse('2026-12-28T12:00:00Z');
  const minus60Days = -60 * DAY;

  // 1. Future EXIF clock (+60 days) with -60d offset -> apply (true)
  assert.strictEqual(
    ViajeExif.shouldApplyCameraClockOffset('2027-02-26T20:01:00', minus60Days, 'exif', nowMs),
    true
  );

  // 2. Camera already fixed / Lightroom export with current date -> do NOT shift backward (false)
  assert.strictEqual(
    ViajeExif.shouldApplyCameraClockOffset('2026-12-28T15:00:00', minus60Days, 'exif', nowMs),
    false
  );

  // 3. Non-EXIF dateSource (file_modified / import_time / filename) -> never apply camera clock offset
  assert.strictEqual(
    ViajeExif.shouldApplyCameraClockOffset('2027-02-26T20:01:00', minus60Days, 'file_modified', nowMs),
    false
  );
  assert.strictEqual(
    ViajeExif.shouldApplyCameraClockOffset('2027-02-26T20:01:00', minus60Days, 'import_time', nowMs),
    false
  );
  assert.strictEqual(
    ViajeExif.shouldApplyCameraClockOffset('2027-02-26T20:01:00', minus60Days, 'filename', nowMs),
    false
  );

  // End-to-end check in processPhotoFile: synthetic JPEG (2026-12-10, FUJIFILM X-T5) skips -60d offset
  const jpegBytes = buildSyntheticJpegWithExifAndXmp('Talca', 'Chile');
  const proc = await ViajeExif.processPhotoFile(jpegBytes, {
    fileName: 'DSCF0104.JPG',
    skipCompression: true,
    nowMs,
    cameraClockOffsets: { 'FUJIFILM X-T5': minus60Days }
  });
  assert.strictEqual(proc.photo.rawTakenAt, '2026-12-10T06:45:00');
  assert.strictEqual(proc.photo.takenAt, '2026-12-10T06:45:00');
  assert.strictEqual(proc.photo.timeShiftMs, 0);
  assert.strictEqual(proc.photo.skippedClockOffset, true);

  // buildQuickPreFingerprint normalizes basename, size and lastModified
  assert.strictEqual(
    ViajeExif.buildQuickPreFingerprint({ name: 'C:\\DCIM\\DSCF0104.RAF', size: 48210340, lastModified: 1735387200000 }),
    'dscf0104.raf::48210340::1735387200000'
  );
  assert.strictEqual(
    ViajeExif.buildQuickPreFingerprint({ name: 'IMG_001.JPG' }),
    'img_001.jpg::0::0'
  );

  // readFileBytes iCloud timeout guard
  const stalledFile = {
    arrayBuffer: () => new Promise(() => {})
  };
  await assert.rejects(
    () => ViajeExif.readFileBytes(stalledFile, { timeoutMs: 25 }),
    (err) => err && err.code === 'ICLOUD_TIMEOUT' && /ICLOUD_TIMEOUT/.test(err.message)
  );
});

test('journey-engine: buildJourney ignores far parentRangeId (Barcelona -> Roma ~860km) without reordering Roma to Stop 1 or return arc', () => {
  const ranges = [
    {
      id: 'r-bcn',
      placeName: 'Barcelona',
      country: 'España',
      countryCode: 'ES',
      lat: 41.3874,
      lng: 2.1686,
      startAt: '2026-12-11T08:00:00',
      endAt: '2026-12-14T20:00:00',
      parentRangeId: 'r-rom' // Invalid / bogus far parent (~860 km away)
    },
    {
      id: 'r-rom',
      placeName: 'Roma',
      country: 'Italia',
      countryCode: 'IT',
      lat: 41.9028,
      lng: 12.4964,
      startAt: '2026-12-20T10:00:00',
      endAt: '2026-12-25T20:00:00',
      arrivalTransport: 'flight'
    }
  ];

  const journey = ViajeEngine.buildJourney({
    itineraryRanges: ranges,
    photos: [
      {
        id: 'p-bcn',
        takenAt: '2026-12-12T11:00:00',
        lat: 41.3874,
        lng: 2.1686,
        placeName: 'Barcelona',
        country: 'España',
        countryCode: 'ES',
        rangeId: 'r-bcn',
        locationSource: 'exif'
      },
      {
        id: 'p-rom',
        takenAt: '2026-12-21T16:00:00',
        lat: 41.9028,
        lng: 12.4964,
        placeName: 'Roma',
        country: 'Italia',
        countryCode: 'IT',
        rangeId: 'r-rom',
        locationSource: 'exif'
      }
    ]
  });

  assert.deepStrictEqual(
    journey.stops.map((s) => s.placeName),
    ['Barcelona', 'Roma']
  );
  assert.ok(!journey.stops[0].isExcursion);
  assert.strictEqual(journey.segments.length, 1);
  assert.strictEqual(journey.segments[0].fromPlaceName, 'Barcelona');
  assert.strictEqual(journey.segments[0].toPlaceName, 'Roma');
  assert.ok(!journey.segments.some((seg) => seg.isReturnArc));
});

test('location-detector: Level 2B does NOT silently auto-resolve file_modified or import_time photos within <= 180 min', async () => {
  const romaRef = {
    id: 'rom-exif',
    takenAt: '2026-12-26T15:00:00',
    lat: 41.9028,
    lng: 12.4964,
    placeName: 'Roma',
    country: 'Italia',
    countryCode: 'IT',
    locationSource: 'exif'
  };

  const resFileMod = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-no-exif-mod',
      fileName: 'IMG_EXPORT.jpg',
      takenAt: '2026-12-26T16:00:00', // 60 min away (<= 180 min)
      dateSource: 'file_modified'
    },
    { locatedPhotos: [romaRef] }
  );

  assert.strictEqual(resFileMod.resolved, false);
  assert.strictEqual(resFileMod.needsConfirmation, true);
  assert.strictEqual(resFileMod.status, 'suggested');
  assert.strictEqual(resFileMod.level, 2);
  assert.ok(resFileMod.candidate);
  assert.strictEqual(resFileMod.candidate.placeName, 'Roma');
  assert.ok(/EXIF/i.test(resFileMod.candidate.reasoning || ''), 'Expected reasoning noting date is not from EXIF');

  const resImportTime = await ViajeDetector.detectLocationCascade(
    {
      id: 'p-no-exif-imp',
      fileName: 'IMG_IMPORT.jpg',
      takenAt: '2026-12-26T15:30:00',
      dateSource: 'import_time'
    },
    { locatedPhotos: [romaRef] }
  );

  assert.strictEqual(resImportTime.resolved, false);
  assert.strictEqual(resImportTime.needsConfirmation, true);
  assert.strictEqual(resImportTime.level, 2);
  assert.ok(/EXIF/i.test(resImportTime.candidate.reasoning || ''));
});

test('journey-engine & exif-processor: 8h future threshold filters mixed FUJIFILM X-T5 batch without touching real dates or +4h timezone shift', () => {
  const refNow = Date.parse('2026-12-28T22:00:00Z');
  const deltaMs = -60 * 86400000;

  const mixedBatch = [
    {
      id: 'fuji-future-2027',
      camera: 'FUJIFILM X-T5',
      dateSource: 'exif',
      rawTakenAt: '2027-02-26T20:01:00',
      takenAt: '2027-02-26T20:01:00'
    },
    {
      id: 'fuji-chile-tz-plus4h',
      camera: 'FUJIFILM X-T5',
      dateSource: 'exif',
      rawTakenAt: '2026-12-29T02:00:00Z', // +4h over refNow (regreso a Chile)
      takenAt: '2026-12-29T02:00:00Z'
    },
    {
      id: 'fuji-today-lightroom',
      camera: 'FUJIFILM X-T5',
      dateSource: 'exif',
      rawTakenAt: '2026-12-28T15:00:00',
      takenAt: '2026-12-28T15:00:00'
    },
    {
      id: 'fuji-yesterday-lightroom',
      camera: 'FUJIFILM X-T5',
      dateSource: 'exif',
      rawTakenAt: '2026-12-27T18:00:00',
      takenAt: '2026-12-27T18:00:00'
    }
  ];

  const res = ViajeEngine.applyClockOffsetToPhotos(mixedBatch, 'FUJIFILM X-T5', deltaMs, {
    nowMs: refNow,
    onlyOutOfRange: true
  });

  assert.strictEqual(res.updatedCount, 1);
  assert.strictEqual(res.skippedCount, 3);
  assert.strictEqual(res.count, 1);

  assert.strictEqual(res.photos[0].takenAt, '2026-12-28T20:01:00');
  assert.strictEqual(res.photos[0].timeShiftMs, deltaMs);

  assert.strictEqual(res.photos[1].takenAt, '2026-12-29T02:00:00Z');
  assert.strictEqual(res.photos[1].timeShiftMs, undefined);

  assert.strictEqual(res.photos[2].takenAt, '2026-12-28T15:00:00');
  assert.strictEqual(res.photos[2].timeShiftMs, undefined);

  assert.strictEqual(res.photos[3].takenAt, '2026-12-27T18:00:00');
  assert.strictEqual(res.photos[3].timeShiftMs, undefined);

  // shouldShiftPhotoByClockOffset direct checks
  assert.strictEqual(ViajeEngine.shouldShiftPhotoByClockOffset(mixedBatch[0], deltaMs, { nowMs: refNow }), true);
  assert.strictEqual(ViajeEngine.shouldShiftPhotoByClockOffset(mixedBatch[1], deltaMs, { nowMs: refNow }), false);
  assert.strictEqual(ViajeEngine.shouldShiftPhotoByClockOffset(mixedBatch[2], deltaMs, { nowMs: refNow }), false);
  assert.strictEqual(ViajeEngine.shouldShiftPhotoByClockOffset(mixedBatch[3], deltaMs, { nowMs: refNow }), false);

  // shouldApplyCameraClockOffset 8h margin checks (+4h -> false, +10h -> true)
  assert.strictEqual(
    ViajeExif.shouldApplyCameraClockOffset('2026-12-29T02:00:00Z', deltaMs, 'exif', refNow),
    false
  );
  assert.strictEqual(
    ViajeExif.shouldApplyCameraClockOffset('2026-12-29T08:00:00Z', deltaMs, 'exif', refNow),
    true
  );
});

test('zip-importer: detects zip files, filters macOS junk/non-photo entries, and extracts lazily 1-by-1', async () => {
  // isZipFile checks
  assert.strictEqual(ViajeZip.isZipFile({ name: 'viaje.zip' }), true);
  assert.strictEqual(ViajeZip.isZipFile({ name: 'EUROPA.ZIP' }), true);
  assert.strictEqual(ViajeZip.isZipFile({ name: 'archivo', type: 'application/zip' }), true);
  assert.strictEqual(ViajeZip.isZipFile({ name: 'archivo', type: 'application/x-zip-compressed' }), true);
  assert.strictEqual(ViajeZip.isZipFile({ name: 'foto.jpg', type: 'image/jpeg' }), false);
  assert.strictEqual(ViajeZip.isZipFile(null), false);

  // isSupportedPhotoEntry checks
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('DCIM/IMG_01.HEIC'), true);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('roma.CR2'), true);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('foto.JPG'), true);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('__MACOSX/IMG_01.JPG'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('DCIM/._IMG_01.JPG'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('._IMG_01.JPG'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('.DS_Store'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('Thumbs.db'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('desktop.ini'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('video.MOV'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('notas.txt'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry('DCIM/'), false);
  assert.strictEqual(ViajeZip.isSupportedPhotoEntry(''), false);

  // inferMimeFromName checks
  assert.strictEqual(ViajeZip.inferMimeFromName('IMG_01.JPG'), 'image/jpeg');
  assert.strictEqual(ViajeZip.inferMimeFromName('IMG_02.HEIC'), 'image/heic');
  assert.strictEqual(ViajeZip.inferMimeFromName('IMG_03.PNG'), 'image/png');
  assert.strictEqual(ViajeZip.inferMimeFromName('IMG_04.WEBP'), 'image/webp');
  assert.strictEqual(ViajeZip.inferMimeFromName('IMG_05.TIFF'), 'image/tiff');
  assert.strictEqual(ViajeZip.inferMimeFromName('roma.CR2'), 'application/octet-stream');

  // openZipEntries lazy extraction with mock JSZip
  let asyncCalls = [];
  const bytesPhoto2 = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const bytesPhoto1 = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
  const date1 = new Date('2026-12-15T10:20:30Z');
  const date2 = new Date('2026-12-16T11:00:00Z');

  const mockZipFiles = {
    'DCIM/': { dir: true, name: 'DCIM/' },
    'DCIM/IMG_0002.JPG': {
      dir: false,
      name: 'DCIM/IMG_0002.JPG',
      date: date2,
      _data: { uncompressedSize: bytesPhoto2.length },
      async: async (type) => {
        asyncCalls.push({ name: 'DCIM/IMG_0002.JPG', type });
        return bytesPhoto2;
      }
    },
    '__MACOSX/._IMG_0002.JPG': {
      dir: false,
      name: '__MACOSX/._IMG_0002.JPG',
      async: async () => {
        throw new Error('macOS junk must not be decompressed');
      }
    },
    'DCIM/.DS_Store': {
      dir: false,
      name: 'DCIM/.DS_Store',
      async: async () => {
        throw new Error('.DS_Store must not be decompressed');
      }
    },
    'DCIM/clip.MOV': {
      dir: false,
      name: 'DCIM/clip.MOV',
      async: async () => {
        throw new Error('video.MOV must not be decompressed');
      }
    },
    'DCIM/IMG_0001.HEIC': {
      dir: false,
      name: 'DCIM/IMG_0001.HEIC',
      date: date1,
      _data: { uncompressedSize: bytesPhoto1.length },
      async: async (type) => {
        asyncCalls.push({ name: 'DCIM/IMG_0001.HEIC', type });
        return bytesPhoto1;
      }
    }
  };

  let loadedBuffer = null;
  const mockJSZip = {
    loadAsync: async (buf) => {
      loadedBuffer = buf;
      return { files: mockZipFiles };
    }
  };

  const fakeZipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  const fakeZipFile = {
    name: 'viaje.zip',
    type: 'application/zip',
    lastModified: 1700000000000,
    arrayBuffer: async () => fakeZipBytes.buffer
  };

  const opened = await ViajeZip.openZipEntries(fakeZipFile, { jszip: mockJSZip });
  assert.strictEqual(loadedBuffer, fakeZipBytes.buffer);
  assert.strictEqual(asyncCalls.length, 0, 'entry.async MUST NOT be called when opening ZIP');
  assert.strictEqual(opened.totalEntries, 5);
  assert.strictEqual(opened.skippedEntries, 3);
  assert.strictEqual(opened.entries.length, 2);

  // Sorted alphabetically by basename: IMG_0001.HEIC then IMG_0002.JPG
  assert.strictEqual(opened.entries[0].name, 'IMG_0001.HEIC');
  assert.strictEqual(opened.entries[0].entryPath, 'DCIM/IMG_0001.HEIC');
  assert.strictEqual(opened.entries[0].size, bytesPhoto1.length);
  assert.strictEqual(opened.entries[0].lastModified, date1.getTime());
  assert.strictEqual(opened.entries[0].mime, 'image/heic');

  assert.strictEqual(opened.entries[1].name, 'IMG_0002.JPG');
  assert.strictEqual(opened.entries[1].mime, 'image/jpeg');

  // Lazy readBytes on entry 0 only
  const extractedBytes = await opened.entries[0].readBytes();
  assert.deepStrictEqual(extractedBytes, bytesPhoto1);
  assert.strictEqual(asyncCalls.length, 1);
  assert.strictEqual(asyncCalls[0].name, 'DCIM/IMG_0001.HEIC');
  assert.strictEqual(asyncCalls[0].type, 'uint8array');

  // Lazy readFile on entry 0 returns File/Blob with expected metadata and bytes
  const extractedFile = await opened.entries[0].readFile();
  assert.strictEqual(extractedFile.name, 'IMG_0001.HEIC');
  assert.strictEqual(extractedFile.lastModified, date1.getTime());
  assert.strictEqual(extractedFile.type, 'image/heic');
  const fileBuf = new Uint8Array(await extractedFile.arrayBuffer());
  assert.deepStrictEqual(fileBuf, bytesPhoto1);
  assert.strictEqual(asyncCalls.length, 2);
});

test('exif-processor: processPhotoFile honors opts.preReadBytes without re-reading file', async () => {
  const jpegBytes = buildSyntheticJpegWithExifAndXmp('Talca', 'Chile');
  let arrayBufferCalled = false;
  const unReadableFile = {
    name: 'DSCF0200.JPG',
    size: 0,
    type: 'image/jpeg',
    arrayBuffer: async () => {
      arrayBufferCalled = true;
      throw new Error('Should not re-read file.arrayBuffer() when preReadBytes is provided');
    }
  };

  const proc = await ViajeExif.processPhotoFile(unReadableFile, {
    preReadBytes: jpegBytes,
    skipCompression: true
  });

  assert.strictEqual(arrayBufferCalled, false);
  assert.strictEqual(proc.photo.fileName, 'DSCF0200.JPG');
  assert.strictEqual(proc.photo.fileSize, jpegBytes.byteLength);
  assert.strictEqual(proc.photo.xmpCity, 'Talca');
  assert.strictEqual(proc.photo.xmpCountry, 'Chile');
  assert.ok(Math.abs(proc.photo.lat - (-35.4264)) < 0.01);
  assert.ok(Math.abs(proc.photo.lng - (-71.6554)) < 0.01);

  // Also works when preReadBytes is an ArrayBuffer
  const abCopy = jpegBytes.buffer.slice(jpegBytes.byteOffset, jpegBytes.byteOffset + jpegBytes.byteLength);
  const procAb = await ViajeExif.processPhotoFile(unReadableFile, {
    preReadBytes: abCopy,
    skipCompression: true
  });
  assert.strictEqual(arrayBufferCalled, false);
  assert.strictEqual(procAb.photo.fileSize, jpegBytes.byteLength);
  assert.strictEqual(procAb.photo.xmpCity, 'Talca');
});

test('journey-engine: isManualLocationSource, manual/manualLock protection in metro range, and selectPhotosInTimeWindow', () => {
  // 1. isManualLocationSource helper
  assert.strictEqual(ViajeEngine.isManualLocationSource('manual'), true);
  assert.strictEqual(ViajeEngine.isManualLocationSource('manual_map'), true);
  assert.strictEqual(ViajeEngine.isManualLocationSource('manual_search'), true);
  assert.strictEqual(ViajeEngine.isManualLocationSource('manual_chip'), true);
  assert.strictEqual(ViajeEngine.isManualLocationSource(' MANUAL_SEARCH '), true);
  assert.strictEqual(ViajeEngine.isManualLocationSource('exif'), false);
  assert.strictEqual(ViajeEngine.isManualLocationSource('itinerary_range'), false);
  assert.strictEqual(ViajeEngine.isManualLocationSource(''), false);
  assert.strictEqual(ViajeEngine.isManualLocationSource(null), false);

  const dusRanges = [
    {
      id: 'r-dus',
      placeName: 'Düsseldorf',
      country: 'Alemania',
      countryCode: 'DE',
      lat: 51.2277,
      lng: 6.7735,
      startAt: '2026-12-21T21:30:00',
      endAt: '2026-12-26T00:40:00'
    }
  ];

  const dusExifPhoto = {
    id: 'dus-1',
    takenAt: '2026-12-22T10:00:00',
    lat: 51.2277,
    lng: 6.7735,
    placeName: 'Düsseldorf',
    country: 'Alemania',
    countryCode: 'DE',
    locationSource: 'exif'
  };

  // 2A. Photo moved manually (locationSource: 'manual_search') to Colonia with coords < 28 km from Düsseldorf (~23 km)
  const coloniaManualSearch = {
    id: 'cgn-manual-search',
    takenAt: '2026-12-22T14:00:00',
    lat: 51.05,
    lng: 6.95, // ~23.3 km from Düsseldorf (< 28 km metroMergeRadiusKm)
    placeName: 'Colonia',
    country: 'Alemania',
    countryCode: 'DE',
    locationSource: 'manual_search',
    geocodeSource: 'local-fallback',
    geocodeResolved: false
  };

  const jManualSearch = ViajeEngine.buildJourney({
    itineraryRanges: dusRanges,
    photos: [dusExifPhoto, coloniaManualSearch]
  });

  assert.deepStrictEqual(
    jManualSearch.stops.map((s) => s.placeName),
    ['Düsseldorf', 'Colonia']
  );
  assert.strictEqual(jManualSearch.stops[0].photos.length, 1);
  assert.strictEqual(jManualSearch.stops[1].photos.length, 1);
  assert.strictEqual(jManualSearch.stops[1].photos[0].id, 'cgn-manual-search');

  // Even when coords are inside clusterRadiusKm (< 22 km, ~16 km from Düsseldorf), manual_search is NOT merged into Düsseldorf
  const coloniaVeryCloseManual = {
    id: 'cgn-very-close-manual',
    takenAt: '2026-12-22T15:00:00',
    lat: 51.1,
    lng: 6.88, // ~16.0 km from Düsseldorf (< 22 km clusterRadiusKm)
    placeName: 'Colonia',
    country: 'Alemania',
    countryCode: 'DE',
    locationSource: 'manual_chip'
  };

  const jVeryClose = ViajeEngine.buildJourney({
    itineraryRanges: dusRanges,
    photos: [dusExifPhoto, coloniaVeryCloseManual]
  });

  assert.deepStrictEqual(
    jVeryClose.stops.map((s) => s.placeName),
    ['Düsseldorf', 'Colonia']
  );

  // 2B. Photo with manualLock: true (even with non-manual locationSource) stays protected in Colonia
  const coloniaManualLocked = {
    id: 'cgn-manual-lock',
    takenAt: '2026-12-22T16:00:00',
    lat: 51.05,
    lng: 6.95,
    placeName: 'Colonia',
    country: 'Alemania',
    countryCode: 'DE',
    locationSource: 'exif',
    manualLock: true,
    geocodeSource: 'local-fallback',
    geocodeResolved: false
  };

  const jManualLock = ViajeEngine.buildJourney({
    itineraryRanges: dusRanges,
    photos: [dusExifPhoto, coloniaManualLocked]
  });

  assert.deepStrictEqual(
    jManualLock.stops.map((s) => s.placeName),
    ['Düsseldorf', 'Colonia']
  );
  assert.strictEqual(jManualLock.stops[1].photos[0].id, 'cgn-manual-lock');

  // 3. selectPhotosInTimeWindow
  const anchor = { id: 'p-anchor', takenAt: '2026-12-22T12:00:00' };
  const pMinus5h = { id: 'p-0700', takenAt: '2026-12-22T07:00:00' };
  const pMinus3h = { id: 'p-0900', takenAt: '2026-12-22T09:00:00' };
  const pMinus1h45 = { id: 'p-1015', takenAt: '2026-12-22T10:15:00' };
  const pMinus30m = { id: 'p-1130', takenAt: '2026-12-22T11:30:00' };
  const pDeleted = { id: 'p-del', takenAt: '2026-12-22T12:15:00', deletedAt: '2026-12-28T10:00:00' };
  const pPlus1h = { id: 'p-1300', takenAt: '2026-12-22T13:00:00' };
  const pPlus2h = { id: 'p-1400', takenAt: '2026-12-22T14:00:00' };
  const pPlus3h30 = { id: 'p-1530', takenAt: '2026-12-22T15:30:00' };
  const pLateSameDay = { id: 'p-2300', rawTakenAt: '2026-12-22T23:00:00' };
  const pNextDay = { id: 'p-next-day', takenAt: '2026-12-23T00:10:00' };
  const pNoDate = { id: 'p-no-date' };

  // Intentionally unsorted input
  const pool = [
    pNextDay,
    pPlus3h30,
    pDeleted,
    pMinus3h,
    pPlus1h,
    pNoDate,
    pMinus30m,
    anchor,
    pLateSameDay,
    pMinus5h,
    pPlus2h,
    pMinus1h45
  ];

  assert.deepStrictEqual(ViajeEngine.selectPhotosInTimeWindow(pool, null, '1h'), []);
  assert.deepStrictEqual(
    ViajeEngine.selectPhotosInTimeWindow(pool, { id: 'bad-date', takenAt: 'not-a-date' }, '2h').map((p) => p.id),
    ['bad-date']
  );
  assert.deepStrictEqual(
    ViajeEngine.selectPhotosInTimeWindow(pool, anchor, 'single').map((p) => p.id),
    ['p-anchor']
  );
  assert.deepStrictEqual(
    ViajeEngine.selectPhotosInTimeWindow(pool, anchor, '1h').map((p) => p.id),
    ['p-1130', 'p-anchor', 'p-1300']
  );
  assert.deepStrictEqual(
    ViajeEngine.selectPhotosInTimeWindow(pool, anchor, '2h').map((p) => p.id),
    ['p-1015', 'p-1130', 'p-anchor', 'p-1300', 'p-1400']
  );
  assert.deepStrictEqual(
    ViajeEngine.selectPhotosInTimeWindow(pool, anchor, '4h').map((p) => p.id),
    ['p-0900', 'p-1015', 'p-1130', 'p-anchor', 'p-1300', 'p-1400', 'p-1530']
  );
  assert.deepStrictEqual(
    ViajeEngine.selectPhotosInTimeWindow(pool, anchor, 'day').map((p) => p.id),
    ['p-0700', 'p-0900', 'p-1015', 'p-1130', 'p-anchor', 'p-1300', 'p-1400', 'p-1530', 'p-2300']
  );

  // Anchor not present in pool -> still included and sorted chronologically
  const poolWithoutAnchor = [pPlus1h, pMinus30m, pDeleted];
  assert.deepStrictEqual(
    ViajeEngine.selectPhotosInTimeWindow(poolWithoutAnchor, anchor, '1h').map((p) => p.id),
    ['p-1130', 'p-anchor', 'p-1300']
  );
});

// ============================================================================
// 5. Cloud Schema Contract, Backup Merge & Cloud Worker
// ============================================================================

test('cloud: ViajeCloud exposes isolated viaje_* tables and matches schema.sql contract', () => {
  const fs = require('fs');
  const path = require('path');
  const ViajeCloud = require('../js/cloud.js');

  assert.deepStrictEqual(ViajeCloud.TABLES, {
    TRIPS: 'viaje_trips',
    PHOTOS: 'viaje_photos',
    NOTES: 'viaje_notes',
    STOP_LOCKS: 'viaje_stop_locks',
    UNLOCK_REQUESTS: 'viaje_unlock_requests'
  });

  assert.strictEqual(typeof ViajeCloud.downloadPhotoFullBlob, 'function');
  assert.strictEqual(typeof ViajeCloud.downloadPhotoThumbBlob, 'function');
  assert.strictEqual(typeof ViajeCloud.createSignedUrlForPath, 'function');
  assert.strictEqual(typeof ViajeCloud.uploadFilesToInbox, 'function');
  assert.strictEqual(typeof ViajeCloud.listInboxFiles, 'function');
  assert.strictEqual(typeof ViajeCloud.countInboxFiles, 'function');
  assert.strictEqual(typeof ViajeCloud.getWorkerConfig, 'function');
  assert.strictEqual(typeof ViajeCloud.saveWorkerConfig, 'function');
  assert.strictEqual(typeof ViajeCloud.clearWorkerConfig, 'function');
  assert.strictEqual(typeof ViajeCloud.triggerInboxWorker, 'function');

  const schemaPath = path.join(__dirname, '..', 'supabase', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  assert.ok(/create table if not exists public\.viaje_trips\b/i.test(schemaSql));
  assert.ok(/create table if not exists public\.viaje_photos\b/i.test(schemaSql));
  assert.ok(/create table if not exists public\.viaje_notes\b/i.test(schemaSql));
  assert.ok(/viaje_trip_photos_inbox_/i.test(schemaSql));
  assert.ok(/\(storage\.foldername\(name\)\)\[1\]\s*=\s*'inbox'/i.test(schemaSql));
});

test('cloud: loadSharedTripByToken uses batched createSignedUrls and keeps thumb/full paths without eager blob downloads', async () => {
  const ViajeCloud = require('../js/cloud.js');

  const prevCloudConfig = global.VIAJE_CLOUD_CONFIG;
  const prevSupabase = global.supabase;
  const prevViajeEngine = global.ViajeEngine;

  const photoRows = [];
  for (let i = 0; i < 120; i++) {
    const num = String(i + 1).padStart(3, '0');
    const id = `photo-${num}`;
    const thumbPath = `owner-1/${id}_thumb.webp`;
    const fullPath = `owner-1/${id}_full.webp`;
    const day = String(10 + (i % 15)).padStart(2, '0');
    const hour = String(8 + (i % 12)).padStart(2, '0');
    const min = String(i % 60).padStart(2, '0');
    photoRows.push({
      id,
      trip_id: 'trip-shared-120',
      thumb_path: thumbPath,
      full_path: fullPath,
      updated_at: '2026-12-28T10:00:00Z',
      deleted_at: null,
      data: {
        id,
        fileName: `IMG_${num}.JPG`,
        takenAt: `2026-12-${day}T${hour}:${min}:00`,
        lat: 48.8566,
        lng: 2.3522,
        placeName: 'París'
      }
    });
  }

  function buildMockSupabase({ failBatch, downloadHandler }) {
    const batchCalls = [];
    const singleCalls = [];
    const sb = {
      from(table) {
        if (table === 'viaje_trips') {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() {
              return {
                data: {
                  id: 'trip-shared-120',
                  title: 'Europa 120',
                  subtitle: 'Compartido',
                  is_public: true,
                  share_token: 'tok_share_120',
                  stop_overrides: {},
                  settings: { id: 'trip-shared-120', title: 'Europa 120' },
                  updated_at: '2026-12-28T10:00:00Z'
                },
                error: null
              };
            }
          };
        }
        if (table === 'viaje_photos') {
          return {
            select() { return this; },
            eq() { return this; },
            async is() {
              return { data: photoRows, error: null };
            }
          };
        }
        if (table === 'viaje_notes') {
          return {
            select() { return this; },
            eq() { return this; },
            async is() {
              return { data: [], error: null };
            }
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
      storage: {
        from(bucket) {
          assert.strictEqual(bucket, 'trip-photos');
          return {
            async download(path) {
              if (typeof downloadHandler === 'function') {
                return downloadHandler(path);
              }
              throw new Error(`Eager storage.download() must not be called in loadSharedTripByToken (${path})`);
            },
            async createSignedUrls(paths, expiresIn) {
              batchCalls.push({ size: paths.length, expiresIn, paths: paths.slice() });
              if (failBatch) {
                throw new Error('Transient signed URL batch failure');
              }
              return {
                data: paths.map((p) => ({
                  path: p,
                  signedUrl: `https://cdn.example.com/signed/${p}?ttl=${expiresIn}`,
                  error: null
                })),
                error: null
              };
            },
            async createSignedUrl(path, expiresIn) {
              singleCalls.push({ path, expiresIn });
              return {
                data: { signedUrl: `https://cdn.example.com/single/${path}?ttl=${expiresIn}` },
                error: null
              };
            }
          };
        }
      }
    };
    return { sb, batchCalls, singleCalls };
  }

  try {
    global.ViajeEngine = ViajeEngine;
    global.VIAJE_CLOUD_CONFIG = {
      url: 'https://mock-project.supabase.co',
      anonKey: 'mock-anon-key-1234567890',
      bucket: 'trip-photos'
    };

    // 1. Batched createSignedUrls (100 + 20) with 0 eager download() calls
    const okMock = buildMockSupabase({ failBatch: false });
    global.supabase = { createClient: () => okMock.sb };
    ViajeCloud.clearConfig();

    const shared = await ViajeCloud.loadSharedTripByToken('tok_share_120');
    assert.strictEqual(shared.readOnly, true);
    assert.strictEqual(shared.photos.length, 120);
    assert.strictEqual(okMock.batchCalls.length, 2);
    assert.deepStrictEqual(okMock.batchCalls.map((c) => c.size), [100, 20]);
    assert.ok(okMock.batchCalls.every((c) => c.expiresIn === 21600));

    for (const p of shared.photos) {
      assert.ok(p.thumbPath && p.thumbPath.endsWith('_thumb.webp'));
      assert.ok(p.fullPath && p.fullPath.endsWith('_full.webp'));
      assert.strictEqual(p.thumbUrl, `https://cdn.example.com/signed/${p.thumbPath}?ttl=21600`);
    }

    // Helper checks: createSignedUrlForPath & downloadPhotoThumbBlob
    const singleSigned = await ViajeCloud.createSignedUrlForPath('owner-1/photo-001_full.webp');
    assert.strictEqual(singleSigned, 'https://cdn.example.com/single/owner-1/photo-001_full.webp?ttl=21600');
    assert.strictEqual(okMock.singleCalls.length, 1);
    assert.strictEqual(okMock.singleCalls[0].expiresIn, 21600);

    // 2. Non-blocking fallback when createSignedUrls fails
    const failMock = buildMockSupabase({ failBatch: true });
    global.supabase = { createClient: () => failMock.sb };
    ViajeCloud.clearConfig();

    const fallbackShared = await ViajeCloud.loadSharedTripByToken('tok_share_120');
    assert.strictEqual(fallbackShared.readOnly, true);
    assert.strictEqual(fallbackShared.photos.length, 120);
    assert.strictEqual(failMock.batchCalls.length, 2);
    for (const p of fallbackShared.photos) {
      assert.strictEqual(p.thumbUrl, null);
      assert.ok(p.thumbPath && p.thumbPath.endsWith('_thumb.webp'));
      assert.ok(p.fullPath && p.fullPath.endsWith('_full.webp'));
    }

    // 3. downloadPhotoThumbBlob downloads thumbPath lazily when invoked explicitly
    const fakeThumbBlob = { size: 42, type: 'image/webp' };
    const thumbDownloadCalls = [];
    const dlMock = buildMockSupabase({
      failBatch: true,
      downloadHandler: async (path) => {
        thumbDownloadCalls.push(path);
        return { data: fakeThumbBlob, error: null };
      }
    });
    global.supabase = { createClient: () => dlMock.sb };
    ViajeCloud.clearConfig();

    const lazyBlob = await ViajeCloud.downloadPhotoThumbBlob({ thumbPath: 'owner-1/photo-001_thumb.webp' });
    assert.strictEqual(lazyBlob, fakeThumbBlob);
    assert.deepStrictEqual(thumbDownloadCalls, ['owner-1/photo-001_thumb.webp']);
  } finally {
    ViajeCloud.clearConfig();
    if (prevCloudConfig === undefined) delete global.VIAJE_CLOUD_CONFIG;
    else global.VIAJE_CLOUD_CONFIG = prevCloudConfig;
    if (prevSupabase === undefined) delete global.supabase;
    else global.supabase = prevSupabase;
    if (prevViajeEngine === undefined) delete global.ViajeEngine;
    else global.ViajeEngine = prevViajeEngine;
  }
});

test('storage: importBackupBundle mode=\'merge\' keeps existing photos/manualLock, merges ranges and skips duplicates', async () => {
  await ViajeStorage.clearAll();

  const existingTrip = {
    id: 'trip-merge-1',
    title: 'Viaje Original',
    itineraryRanges: [
      {
        id: 'r-1',
        placeName: 'Talca',
        country: 'Chile',
        countryCode: 'CL',
        lat: -35.4264,
        lng: -71.6554,
        startAt: '2026-12-10T06:00:00',
        endAt: '2026-12-10T18:00:00'
      }
    ],
    updatedAt: '2026-12-20T10:00:00.000Z'
  };
  await ViajeStorage.saveTrip(existingTrip);
  await ViajeStorage.saveStopOverrides({
    'talca-1': { customTitle: 'Talca Base' }
  });
  await ViajeStorage.saveCameraClockOffsets({
    'FUJIFILM X-T5': -60 * 86400000
  });

  const existingPhoto = {
    id: 'photo-1',
    tripId: 'trip-merge-1',
    fileName: 'IMG_0001.JPG',
    fileSize: 12345,
    takenAt: '2026-12-22T14:00:00',
    fingerprint: 'img_0001.jpg::12345::2026-12-22T14:00:00',
    lat: 50.9375,
    lng: 6.9603,
    city: 'Colonia',
    placeName: 'Colonia',
    country: 'Alemania',
    locationSource: 'manual_search',
    manualLock: true
  };
  await ViajeStorage.putPhoto(existingPhoto, null);

  await ViajeStorage.putNote({
    id: 'note-1',
    tripId: 'trip-merge-1',
    body: 'Nota existente',
    takenAt: '2026-12-10T10:00:00'
  });

  const incomingBundle = {
    version: 1,
    app: 'viaje-europa',
    trip: {
      id: 'trip-incoming',
      title: 'Otro Titulo',
      itineraryRanges: [
        {
          id: 'r-1',
          placeName: 'Talca Duplicado',
          lat: -35.4264,
          lng: -71.6554,
          startAt: '2026-12-10T06:00:00',
          endAt: '2026-12-10T18:00:00'
        },
        {
          id: 'r-2',
          placeName: 'Roma',
          country: 'Italia',
          countryCode: 'IT',
          lat: 41.9028,
          lng: 12.4964,
          startAt: '2026-12-15T08:00:00',
          endAt: '2026-12-18T20:00:00'
        }
      ]
    },
    stopOverrides: {
      'roma-1': { nextTransport: 'flight' }
    },
    cameraClockOffsets: {
      'Sony A7IV': 3600000
    },
    photos: [
      // Duplicate by id trying to overwrite manualLock & location
      {
        id: 'photo-1',
        fileName: 'IMG_0001.JPG',
        fingerprint: 'img_0001.jpg::12345::2026-12-22T14:00:00',
        placeName: 'Düsseldorf',
        manualLock: false
      },
      // Duplicate by fingerprint with different id
      {
        id: 'photo-1-dup-fp',
        fileName: 'IMG_0001.JPG',
        fingerprint: 'img_0001.jpg::12345::2026-12-22T14:00:00',
        placeName: 'París'
      },
      // New photo
      {
        id: 'photo-2',
        fileName: 'IMG_0002.JPG',
        fileSize: 54321,
        takenAt: '2026-12-16T10:30:00',
        fingerprint: 'img_0002.jpg::54321::2026-12-16T10:30:00',
        lat: 41.8902,
        lng: 12.4922,
        city: 'Roma',
        placeName: 'Roma'
      }
    ],
    notes: [
      { id: 'note-1', body: 'Nota duplicada' },
      { id: 'note-2', body: 'Nota nueva en Roma', takenAt: '2026-12-16T11:00:00' }
    ],
    photoBlobs: {}
  };

  const merged = await ViajeStorage.importBackupBundle(incomingBundle, { mode: 'merge' });
  assert.deepStrictEqual(merged._mergeStats, {
    mode: 'merge',
    addedPhotos: 1,
    skippedPhotos: 2,
    addedNotes: 1,
    skippedNotes: 1
  });

  assert.strictEqual(merged.trip.title, 'Viaje Original');
  assert.deepStrictEqual(
    merged.trip.itineraryRanges.map((r) => r.id),
    ['r-1', 'r-2']
  );
  assert.strictEqual(merged.stopOverrides['talca-1'].customTitle, 'Talca Base');
  assert.strictEqual(merged.stopOverrides['roma-1'].nextTransport, 'flight');
  assert.strictEqual(merged.cameraClockOffsets['FUJIFILM X-T5'], -60 * 86400000);
  assert.strictEqual(merged.cameraClockOffsets['Sony A7IV'], 3600000);

  assert.strictEqual(merged.photos.length, 2);
  const keptPhoto1 = merged.photos.find((p) => p.id === 'photo-1');
  assert.ok(keptPhoto1);
  assert.strictEqual(keptPhoto1.manualLock, true);
  assert.strictEqual(keptPhoto1.placeName, 'Colonia');
  assert.ok(merged.photos.find((p) => p.id === 'photo-2'));

  assert.strictEqual(merged.notes.length, 2);
  assert.strictEqual(merged.notes.find((n) => n.id === 'note-1').body, 'Nota existente');
  assert.ok(merged.notes.find((n) => n.id === 'note-2'));

  await ViajeStorage.clearAll();
});

test('cloud-worker: exports, image filter, inbox strip, and +8h clock guard', () => {
  const CloudWorker = require('../scripts/cloud-worker.js');

  assert.strictEqual(typeof CloudWorker.parseArgs, 'function');
  assert.strictEqual(typeof CloudWorker.isSupportedImageFile, 'function');
  assert.strictEqual(typeof CloudWorker.stripInboxPrefix, 'function');
  assert.strictEqual(typeof CloudWorker.normalizeInboxFileName, 'function');
  assert.strictEqual(typeof CloudWorker.buildPhotoObjectFromMeta, 'function');

  // Supported image filter
  assert.strictEqual(CloudWorker.isSupportedImageFile('IMG_1234.JPG'), true);
  assert.strictEqual(CloudWorker.isSupportedImageFile('foto.heic'), true);
  assert.strictEqual(CloudWorker.isSupportedImageFile('DSCF0100.RAF'), true);
  assert.strictEqual(CloudWorker.isSupportedImageFile('raw/IMG_9352.CR3'), true);
  assert.strictEqual(CloudWorker.isSupportedImageFile('DSC001.ARW'), true);
  assert.strictEqual(CloudWorker.isSupportedImageFile('.emptyFolderPlaceholder'), false);
  assert.strictEqual(CloudWorker.isSupportedImageFile('.DS_Store'), false);
  assert.strictEqual(CloudWorker.isSupportedImageFile('clip.mp4'), false);
  assert.strictEqual(CloudWorker.isSupportedImageFile('notas.txt'), false);
  assert.strictEqual(CloudWorker.isSupportedImageFile(null), false);

  // Inbox prefix strip & filename normalization
  assert.strictEqual(
    CloudWorker.stripInboxPrefix('inbox/user-abc/1735490000000_DSCF0100.RAF', 'user-abc'),
    '1735490000000_DSCF0100.RAF'
  );
  assert.strictEqual(
    CloudWorker.stripInboxPrefix('inbox/user-abc/DSCF0100.RAF'),
    'user-abc/DSCF0100.RAF'
  );
  assert.strictEqual(
    CloudWorker.normalizeInboxFileName('inbox/user-abc/1735490000000_DSCF0100.RAF', 'user-abc'),
    'DSCF0100.RAF'
  );

  // +8h clock guard: real date photo must NOT receive -60d offset; future +60d photo MUST receive -60d offset
  const refNowMs = Date.parse('2026-12-28T12:00:00Z');
  const minus60DaysMs = -60 * 86400000;
  const offsets = { 'FUJIFILM X-T5': minus60DaysMs };

  const realDatePhoto = CloudWorker.buildPhotoObjectFromMeta({
    fileName: 'inbox/user-abc/1735490000000_DSCF0201.RAF',
    ownerId: 'user-abc',
    fileSize: 45000000,
    nowMs: refNowMs,
    cameraClockOffsets: offsets,
    exif: {
      Make: 'FUJIFILM',
      Model: 'X-T5',
      DateTimeOriginal: '2026:12:27 18:00:00'
    }
  });
  assert.strictEqual(realDatePhoto.fileName, 'DSCF0201.RAF');
  assert.strictEqual(realDatePhoto.rawTakenAt, '2026-12-27T18:00:00');
  assert.strictEqual(realDatePhoto.takenAt, '2026-12-27T18:00:00');
  assert.strictEqual(realDatePhoto.timeShiftMs, 0);
  assert.strictEqual(realDatePhoto.skippedClockOffset, true);

  const futureDatePhoto = CloudWorker.buildPhotoObjectFromMeta({
    fileName: 'inbox/user-abc/1735490000000_DSCF0202.RAF',
    ownerId: 'user-abc',
    fileSize: 46000000,
    nowMs: refNowMs,
    cameraClockOffsets: offsets,
    exif: {
      Make: 'FUJIFILM',
      Model: 'X-T5',
      DateTimeOriginal: '2027:02:26 20:01:00'
    }
  });
  assert.strictEqual(futureDatePhoto.fileName, 'DSCF0202.RAF');
  assert.strictEqual(futureDatePhoto.rawTakenAt, '2027-02-26T20:01:00');
  assert.strictEqual(futureDatePhoto.takenAt, '2026-12-28T20:01:00');
  assert.strictEqual(futureDatePhoto.timeShiftMs, minus60DaysMs);
  assert.strictEqual(futureDatePhoto.skippedClockOffset, undefined);
});

test('cloud-worker: iCloud shared album token parser, host allowlist, HTTP 330 redirect and derivative picker', async () => {
  const CloudWorker = require('../scripts/cloud-worker.js');

  // 1. extractICloudAlbumToken
  assert.strictEqual(
    CloudWorker.extractICloudAlbumToken('https://www.icloud.com/sharedalbum/#B0zG4TcsmG8abc123'),
    'B0zG4TcsmG8abc123'
  );
  assert.strictEqual(
    CloudWorker.extractICloudAlbumToken('https://www.icloud.com/sharedalbum/es-es/#B0zG4TcsmG8abc123'),
    'B0zG4TcsmG8abc123'
  );
  assert.strictEqual(
    CloudWorker.extractICloudAlbumToken('#B0zG4TcsmG8abc123'),
    'B0zG4TcsmG8abc123'
  );
  assert.strictEqual(
    CloudWorker.extractICloudAlbumToken('B0zG4TcsmG8abc123'),
    'B0zG4TcsmG8abc123'
  );
  assert.strictEqual(CloudWorker.extractICloudAlbumToken('http://evil.com/sharedalbum/#B0zG4TcsmG8abc123'), null);
  assert.strictEqual(CloudWorker.extractICloudAlbumToken('https://icloud.com.evil.com/sharedalbum/#B0zG4TcsmG8abc123'), null);
  assert.strictEqual(CloudWorker.extractICloudAlbumToken('http://evil.com'), null);
  assert.strictEqual(CloudWorker.extractICloudAlbumToken('#short'), null);
  assert.strictEqual(CloudWorker.extractICloudAlbumToken(''), null);
  assert.strictEqual(CloudWorker.extractICloudAlbumToken(null), null);

  // 2. isAllowedAppleHost & isAllowedAppleAssetHost
  assert.strictEqual(CloudWorker.isAllowedAppleHost('p42-sharedstreams.icloud.com'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleHost('p01-sharedstreams.icloud.com'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleHost('cvws.icloud-content.com'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleHost('evil.com'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleHost('127.0.0.1'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleHost('localhost'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleHost('icloud.com.evil.com'), false);

  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('cvws.icloud-content.com'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('p42-sharedstreams.icloud.com'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('assets.apple-cloudkit.com'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('media.cdn-apple.com'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('evil.com'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('127.0.0.1'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('localhost'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('icloud.com.evil.com'), false);

  // 3. pickBestPhotoDerivative
  const best1 = CloudWorker.pickBestPhotoDerivative({
    '359': { checksum: 'chk-359', fileSize: 45000, width: 359, height: 269 },
    '2048': { checksum: 'chk-2048', fileSize: 950000, width: 2048, height: 1536 },
    PosterFrame: { checksum: 'chk-poster', fileSize: 1200000, width: 640, height: 480 },
    '720p': { checksum: 'chk-video', fileSize: 5000000, width: 1280, height: 720, mimeType: 'video/mp4' }
  });
  assert.deepStrictEqual(best1, {
    key: '2048',
    checksum: 'chk-2048',
    fileSize: 950000,
    width: 2048,
    height: 1536
  });

  // Tie-break on equal fileSize by width * height
  const best2 = CloudWorker.pickBestPhotoDerivative({
    small: { checksum: 'chk-small', fileSize: 100000, width: 800, height: 600 },
    large: { checksum: 'chk-large', fileSize: 100000, width: 1600, height: 1200 }
  });
  assert.strictEqual(best2.key, 'large');
  assert.strictEqual(best2.checksum, 'chk-large');
  assert.strictEqual(CloudWorker.pickBestPhotoDerivative(null), null);
  assert.strictEqual(CloudWorker.pickBestPhotoDerivative({}), null);

  // 4. fetchICloudSharedAlbumStream with HTTP 330 redirect -> 200
  const streamCalls = [];
  const mockStreamFetch = async (url, init) => {
    streamCalls.push({ url, method: init.method, body: JSON.parse(init.body) });
    if (url.startsWith('https://p01-sharedstreams.icloud.com/')) {
      return {
        status: 330,
        ok: false,
        json: async () => ({ 'X-Apple-MMe-Host': 'p42-sharedstreams.icloud.com' })
      };
    }
    if (url.startsWith('https://p42-sharedstreams.icloud.com/')) {
      return {
        status: 200,
        ok: true,
        json: async () => ({
          streamName: 'Europa 2026',
          photos: [
            { photoGuid: 'guid-1', derivatives: { '2048': { checksum: 'chk-1', fileSize: 200000, width: 2048, height: 1536 } } }
          ]
        })
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  const streamRes = await CloudWorker.fetchICloudSharedAlbumStream('B0zG4TcsmG8abc123', mockStreamFetch);
  assert.strictEqual(streamCalls.length, 2);
  assert.strictEqual(streamCalls[0].url, 'https://p01-sharedstreams.icloud.com/B0zG4TcsmG8abc123/sharedstreams/webstream');
  assert.deepStrictEqual(streamCalls[0].body, { streamCtag: null });
  assert.strictEqual(streamCalls[1].url, 'https://p42-sharedstreams.icloud.com/B0zG4TcsmG8abc123/sharedstreams/webstream');
  assert.strictEqual(streamRes.host, 'p42-sharedstreams.icloud.com');
  assert.strictEqual(streamRes.streamName, 'Europa 2026');
  assert.strictEqual(streamRes.photos.length, 1);

  // Rejects 330 redirect to disallowed host and masks full token
  await assert.rejects(
    () =>
      CloudWorker.fetchICloudSharedAlbumStream('B0zG4TcsmG8abc123', async () => ({
        status: 330,
        ok: false,
        json: async () => ({ 'X-Apple-MMe-Host': 'evil.com' })
      })),
    (err) => err instanceof Error && !err.message.includes('B0zG4TcsmG8abc123')
  );

  // 5. fetchICloudAssetUrls chunking by 25 & host allowlist filtering
  const guids30 = Array.from({ length: 30 }, (_, idx) => `guid-${idx + 1}`);
  const assetBatches = [];
  const mockAssetFetch = async (url, init) => {
    const parsedBody = JSON.parse(init.body);
    assetBatches.push({ url, count: parsedBody.photoGuids.length });
    if (assetBatches.length === 1) {
      return {
        status: 200,
        ok: true,
        json: async () => ({
          items: {
            'chk-valid': { url_location: 'cvws.icloud-content.com', url_path: '/B/img1.jpg?o=abc' },
            'chk-evil': { url_location: 'evil.com', url_path: '/steal' }
          }
        })
      };
    }
    return {
      status: 200,
      ok: true,
      json: async () => ({
        items: {
          'chk-valid-2': { url_location: 'p42-sharedstreams.icloud.com', url_path: '/B/img2.jpg?o=def' }
        }
      })
    };
  };

  const urlMap = await CloudWorker.fetchICloudAssetUrls('p42-sharedstreams.icloud.com', 'B0zG4TcsmG8abc123', guids30, mockAssetFetch);
  assert.strictEqual(assetBatches.length, 2);
  assert.strictEqual(assetBatches[0].count, 25);
  assert.strictEqual(assetBatches[1].count, 5);
  assert.strictEqual(urlMap.get('chk-valid'), 'https://cvws.icloud-content.com/B/img1.jpg?o=abc');
  assert.strictEqual(urlMap.get('chk-valid-2'), 'https://p42-sharedstreams.icloud.com/B/img2.jpg?o=def');
  assert.strictEqual(urlMap.has('chk-evil'), false);

  // 6. extractTripConfig & sanitizeTripForReadOnly
  const tripCfg = CloudWorker.extractTripConfig({
    settings: {
      itineraryRanges: [{ id: 'r1' }],
      icloudSharedAlbumUrl: 'https://www.icloud.com/sharedalbum/#B0zG4TcsmG8abc123'
    }
  });
  assert.strictEqual(tripCfg.icloudSharedAlbumUrl, 'https://www.icloud.com/sharedalbum/#B0zG4TcsmG8abc123');

  const dirtyBundle = {
    trip: {
      id: 't1',
      title: 'Europa',
      icloudSharedAlbumUrl: 'https://www.icloud.com/sharedalbum/#B0zG4TcsmG8abc123',
      icloudLastSyncAt: '2026-12-29T10:00:00Z',
      icloudLastSyncSummary: { processed: 5 },
      settings: {
        icloudSharedAlbumUrl: 'https://www.icloud.com/sharedalbum/#B0zG4TcsmG8abc123',
        icloudLastSyncSummary: { processed: 5 }
      }
    },
    photos: [{ id: 'p1', icloudPhotoGuid: 'guid-1', icloudAlbumToken: 'B0zG4TcsmG8abc123' }]
  };
  const sanitized = ViajeEngine.sanitizeTripForReadOnly(dirtyBundle);
  assert.strictEqual(sanitized.trip.icloudSharedAlbumUrl, undefined);
  assert.strictEqual(sanitized.trip.icloudLastSyncAt, undefined);
  assert.strictEqual(sanitized.trip.icloudLastSyncSummary, undefined);
  assert.strictEqual(sanitized.trip.settings.icloudSharedAlbumUrl, undefined);
  assert.strictEqual(sanitized.trip.settings.icloudLastSyncSummary, undefined);
  assert.strictEqual(sanitized.photos[0].icloudAlbumToken, undefined);
  assert.strictEqual(sanitized.photos[0].icloudPhotoGuid, 'guid-1');

  // 7. processICloudSharedAlbumForTrip end-to-end with mocks (skips deleted_at + video, imports new with icloud_metadata fallback)
  const invalidRes = await CloudWorker.processICloudSharedAlbumForTrip({
    tripRow: { id: 't1', owner_id: 'owner-1', settings: { icloudSharedAlbumUrl: 'http://evil.com/#bad' } }
  });
  assert.strictEqual(invalidRes.processed, 0);
  assert.strictEqual(invalidRes.failed, 0);
  assert.ok(invalidRes.error);

  const jpegBytes = buildSyntheticJpeg(256, 0x22);
  const uploadedPaths = [];
  const upsertedPhotos = [];
  let updatedTripPayload = null;

  const mockSupabase = {
    storage: {
      from: () => ({
        upload: async (path) => {
          uploadedPaths.push(path);
          return { error: null };
        }
      })
    },
    from: (table) => {
      if (table === 'viaje_photos') {
        return {
          upsert: async (row) => {
            upsertedPhotos.push(row);
            return { error: null };
          }
        };
      }
      if (table === 'viaje_trips') {
        return {
          update: (payload) => ({
            eq: async () => {
              updatedTripPayload = payload;
              return { error: null };
            }
          })
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    }
  };

  const mockSharp = (buf) => {
    const chain = {
      metadata: async () => ({ width: 1600, height: 1200, orientation: 1 }),
      rotate: () => chain,
      resize: () => chain,
      webp: () => chain,
      ensureAlpha: () => chain,
      raw: () => chain,
      toBuffer: async (opts) => {
        if (opts && opts.resolveWithObject) {
          return { data: Buffer.from(buf), info: { width: 360, height: 270 } };
        }
        return Buffer.alloc(48 * 48 * 4, 128);
      }
    };
    return chain;
  };

  const mockE2EFetch = async (url) => {
    if (url.endsWith('/sharedstreams/webstream')) {
      return {
        status: 200,
        ok: true,
        json: async () => ({
          streamName: 'Viaje Test',
          photos: [
            { photoGuid: 'guid-deleted', derivatives: { '2048': { checksum: 'chk-del', fileSize: 1000, width: 800, height: 600 } } },
            { photoGuid: 'guid-video', mediaAssetType: 'video', derivatives: {} },
            {
              photoGuid: 'guid-new-1',
              dateCreated: '2026-12-18T14:30:00Z',
              caption: 'Atardecer en Madrid',
              derivatives: { '2048': { checksum: 'chk-new-1', fileSize: 250000, width: 1600, height: 1200 } }
            }
          ]
        })
      };
    }
    if (url.endsWith('/sharedstreams/webasseturls')) {
      return {
        status: 200,
        ok: true,
        json: async () => ({
          items: {
            'chk-new-1': { url_location: 'cvws.icloud-content.com', url_path: '/B/new1.jpg?o=xyz' }
          }
        })
      };
    }
    if (url === 'https://cvws.icloud-content.com/B/new1.jpg?o=xyz') {
      return {
        status: 200,
        ok: true,
        arrayBuffer: async () => jpegBytes.buffer.slice(jpegBytes.byteOffset, jpegBytes.byteOffset + jpegBytes.byteLength)
      };
    }
    throw new Error(`Unexpected E2E fetch URL: ${url}`);
  };

  const syncRes = await CloudWorker.processICloudSharedAlbumForTrip({
    supabase: mockSupabase,
    bucket: 'trip-photos',
    tripRow: {
      id: 't1',
      owner_id: 'owner-1',
      settings: {
        icloudSharedAlbumUrl: 'https://www.icloud.com/sharedalbum/#B0zG4TcsmG8abc123',
        itineraryRanges: [
          {
            id: 'r-mad',
            placeName: 'Madrid',
            country: 'España',
            countryCode: 'ES',
            lat: 40.4168,
            lng: -3.7038,
            startAt: '2026-12-18T00:00:00',
            endAt: '2026-12-19T23:59:59'
          }
        ]
      }
    },
    existingRows: [
      { id: 'old-del', deleted_at: '2026-12-20T00:00:00Z', data: { icloudPhotoGuid: 'guid-deleted' } }
    ],
    sharp: mockSharp,
    fetchFn: mockE2EFetch
  });

  assert.strictEqual(syncRes.processed, 1);
  assert.strictEqual(syncRes.skippedExisting, 1);
  assert.strictEqual(syncRes.skippedVideos, 1);
  assert.strictEqual(syncRes.failed, 0);
  assert.strictEqual(uploadedPaths.length, 2);
  assert.strictEqual(upsertedPhotos.length, 1);
  const importedPhoto = upsertedPhotos[0].data;
  assert.strictEqual(importedPhoto.icloudPhotoGuid, 'guid-new-1');
  assert.strictEqual(importedPhoto.source, 'icloud_shared_album');
  assert.strictEqual(importedPhoto.icloudAlbumToken, undefined);
  assert.strictEqual(importedPhoto.caption, 'Atardecer en Madrid');
  assert.strictEqual(importedPhoto.dateSource, 'icloud_metadata');
  assert.strictEqual(importedPhoto.city, 'Madrid');
  assert.ok(updatedTripPayload && updatedTripPayload.settings.icloudLastSyncAt);
  assert.strictEqual(updatedTripPayload.settings.icloudLastSyncSummary.processed, 1);
});

test('cloud-worker: parseICloudAlbumLink, isAllowedCloudKitHost, parseCloudKitRecords, fetchICloudModernAlbum & E2E modern sync', async () => {
  const CloudWorker = require('../scripts/cloud-worker.js');
  const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

  // 1. parseICloudAlbumLink
  assert.deepStrictEqual(
    CloudWorker.parseICloudAlbumLink('https://photos.icloud.com/shared/album/0a0k-etPOSW321lKg14TF1PLg'),
    {
      kind: 'modern',
      albumId: '0a0k-etPOSW321lKg14TF1PLg',
      china: false,
      url: 'https://photos.icloud.com/shared/album/0a0k-etPOSW321lKg14TF1PLg'
    }
  );
  assert.deepStrictEqual(
    CloudWorker.parseICloudAlbumLink('https://photos.icloud.com/shared/gallery/0a0k-etPOSW321lKg14TF1PLg?foo=1'),
    {
      kind: 'modern',
      albumId: '0a0k-etPOSW321lKg14TF1PLg',
      china: false,
      url: 'https://photos.icloud.com/shared/album/0a0k-etPOSW321lKg14TF1PLg'
    }
  );
  assert.deepStrictEqual(
    CloudWorker.parseICloudAlbumLink('https://photos.icloud.com.cn/shared/album/0a0k-etPOSW321lKg14TF1PLg'),
    {
      kind: 'modern',
      albumId: '0a0k-etPOSW321lKg14TF1PLg',
      china: true,
      url: 'https://photos.icloud.com.cn/shared/album/0a0k-etPOSW321lKg14TF1PLg'
    }
  );
  assert.deepStrictEqual(
    CloudWorker.parseICloudAlbumLink('https://www.icloud.com/sharedalbum/#B0zG4Tcsm123'),
    {
      kind: 'legacy',
      albumId: 'B0zG4Tcsm123',
      china: false,
      url: 'https://www.icloud.com/sharedalbum/#B0zG4Tcsm123'
    }
  );
  assert.deepStrictEqual(
    CloudWorker.parseICloudAlbumLink('https://icloud.com.cn/sharedalbum/zh-cn/#B0zG4Tcsm123'),
    {
      kind: 'legacy',
      albumId: 'B0zG4Tcsm123',
      china: true,
      url: 'https://www.icloud.com.cn/sharedalbum/#B0zG4Tcsm123'
    }
  );
  assert.strictEqual(CloudWorker.parseICloudAlbumLink('https://evil.com/shared/album/12345678'), null);
  assert.strictEqual(CloudWorker.parseICloudAlbumLink('https://share.icloud.com/photos/12345678'), null);
  assert.strictEqual(CloudWorker.parseICloudAlbumLink('https://photos.icloud.com/shared/album/ab'), null);

  // 2. isAllowedCloudKitHost & updated sharedstreams/asset allowlists
  assert.strictEqual(CloudWorker.isAllowedCloudKitHost('ckdatabasews.icloud.com'), true);
  assert.strictEqual(CloudWorker.isAllowedCloudKitHost('p51-ckdatabasews.icloud.com'), true);
  assert.strictEqual(CloudWorker.isAllowedCloudKitHost('p01-ckdatabasews.icloud.com.cn'), true);
  assert.strictEqual(CloudWorker.isAllowedCloudKitHost('evilckdatabasews.icloud.com'), false);
  assert.strictEqual(CloudWorker.isAllowedCloudKitHost('ckdatabasews.icloud.com.evil.com'), false);
  assert.strictEqual(CloudWorker.isAllowedCloudKitHost('127.0.0.1'), false);
  assert.strictEqual(CloudWorker.isAllowedCloudKitHost('localhost'), false);

  assert.strictEqual(CloudWorker.isAllowedAppleHost('p01-sharedstreams.icloud.com.cn'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleHost('evilsharedstreams.icloud.com'), false);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('cvws.icloud-content.com.cn'), true);
  assert.strictEqual(CloudWorker.isAllowedAppleAssetHost('icloud.com.evil.com'), false);

  // 3. parseCloudKitRecords
  const assetEpoch = Date.UTC(2026, 11, 19, 15, 30, 0);
  const origEpoch = Date.UTC(2026, 11, 20, 10, 0, 0);
  const parsedRecords = CloudWorker.parseCloudKitRecords([
    // Deleted master -> ignored
    {
      recordName: 'master-deleted',
      recordType: 'CPLMaster',
      deleted: true,
      fields: {
        itemType: { value: 'public.jpeg' },
        resOriginalRes: { value: { downloadURL: 'https://cvws.icloud-content.com/deleted.jpg', size: 1000 } }
      }
    },
    // Photo master with HEIC Original + large JPEG + Live Photo vid + thumb/poster/square
    {
      recordName: 'master-photo-1',
      recordType: 'CPLMaster',
      fields: {
        itemType: { value: 'public.heic' },
        filenameEnc: { value: b64('IMG_4021.HEIC') },
        originalCreationDate: { value: origEpoch },
        resOriginalRes: { value: { downloadURL: 'https://cvws.icloud-content.com/orig.heic', size: 3200000 } },
        resOriginalWidth: { value: 4032 },
        resOriginalHeight: { value: 3024 },
        resOriginalFileType: { value: 'public.heic' },
        resJPEGFullRes: { value: { downloadURL: 'https://cvws.icloud-content.com/full.jpg', size: 1400000 } },
        resJPEGFullWidth: { value: 2048 },
        resJPEGFullHeight: { value: 1536 },
        resJPEGFullFileType: { value: 'public.jpeg' },
        resJPEGThumbRes: { value: { downloadURL: 'https://cvws.icloud-content.com/thumb.jpg', size: 25000 } },
        resPosterFrameRes: { value: { downloadURL: 'https://cvws.icloud-content.com/poster.jpg', size: 40000 } },
        resSquareRes: { value: { downloadURL: 'https://cvws.icloud-content.com/square.jpg', size: 20000 } },
        resVidSmallRes: { value: { downloadURL: 'https://cvws.icloud-content.com/live.mov', size: 900000 } }
      }
    },
    // Linked CPLAsset (appears after master) with captionEnc, assetDate & duplicate URL
    {
      recordName: 'asset-photo-1',
      recordType: 'CPLAsset',
      fields: {
        masterRef: { value: { recordName: 'master-photo-1' } },
        assetDate: { value: assetEpoch },
        captionEnc: { value: b64('Catedral de Toledo') },
        resJPEGFullRes: { value: { downloadURL: 'https://cvws.icloud-content.com/full.jpg', size: 1400000 } }
      }
    },
    // Photo with Signature caption filtered + valid extendedDescEnc + fallback filename
    {
      recordName: 'master-photo-2-abcdef',
      recordType: 'CPLMaster',
      fields: {
        itemType: { value: 'public.jpeg' },
        importDate: { value: origEpoch },
        resOriginalRes: { value: { downloadURL: 'https://cvws.icloud-content.com/p2.jpg', size: 850000 } },
        resOriginalWidth: { value: 1600 },
        resOriginalHeight: { value: 1200 },
        resOriginalFileType: { value: 'public.jpeg' }
      }
    },
    {
      recordName: 'asset-photo-2',
      recordType: 'CPLAsset',
      fields: {
        masterRef: { value: { recordName: 'master-photo-2-abcdef' } },
        captionEnc: { value: b64('Signature: 9a8b7c6d5e4f') },
        extendedDescEnc: { value: b64('Plaza Mayor') }
      }
    },
    // Video record -> isVideo: true (keeps video derivative)
    {
      recordName: 'master-video-1',
      recordType: 'CPLMaster',
      fields: {
        itemType: { value: 'com.apple.quicktime-movie' },
        filenameEnc: { value: b64('CLIP_01.MOV') },
        resVidMedRes: { value: { downloadURL: 'https://cvws.icloud-content.com/clip.mov', size: 6500000 } },
        resPosterFrameRes: { value: { downloadURL: 'https://cvws.icloud-content.com/vposter.jpg', size: 50000 } }
      }
    }
  ]);

  assert.strictEqual(parsedRecords.length, 3);
  assert.strictEqual(parsedRecords[0].guid, 'master-photo-1');
  assert.strictEqual(parsedRecords[0].isVideo, false);
  assert.strictEqual(parsedRecords[0].fileName, 'IMG_4021.HEIC');
  assert.strictEqual(parsedRecords[0].caption, 'Catedral de Toledo');
  assert.strictEqual(parsedRecords[0].capturedAt, new Date(assetEpoch).toISOString());
  // Ignores thumb, poster, square, vid, and deduplicates full.jpg; prefers large JPEG >= 1600px first
  assert.strictEqual(parsedRecords[0].derivatives.length, 2);
  assert.strictEqual(parsedRecords[0].derivatives[0].key, 'resJPEGFullRes');
  assert.strictEqual(parsedRecords[0].derivatives[0].downloadURL, 'https://cvws.icloud-content.com/full.jpg');

  assert.strictEqual(parsedRecords[1].guid, 'master-photo-2-abcdef');
  assert.strictEqual(parsedRecords[1].fileName, 'icloud_master-photo.jpg');
  assert.strictEqual(parsedRecords[1].caption, 'Plaza Mayor');
  assert.strictEqual(parsedRecords[1].capturedAt, new Date(origEpoch).toISOString());

  assert.strictEqual(parsedRecords[2].guid, 'master-video-1');
  assert.strictEqual(parsedRecords[2].isVideo, true);
  assert.strictEqual(parsedRecords[2].fileName, 'CLIP_01.MOV');
  assert.strictEqual(parsedRecords[2].derivatives.length, 1);

  // 4. fetchICloudModernAlbum with mocked fetchFn (resolve + 2 paginated query calls + malicious partition rejection)
  const modernCalls = [];
  const mockModernFetch = async (url, init) => {
    modernCalls.push({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body) });
    if (url.includes('/public/records/resolve')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              zoneID: { zoneName: 'SharedZone-1', ownerRecordName: '_owner1' },
              share: { fields: { 'cloudkit.title': { value: 'Europa 2026 Moderno' } } },
              anonymousPublicAccess: {
                token: 'tok-public-123',
                databasePartition: 'https://p51-ckdatabasews.icloud.com/'
              }
            }
          ]
        })
      };
    }
    if (url.startsWith('https://p51-ckdatabasews.icloud.com/database/1/com.apple.photos.cloud/production/shared/records/query')) {
      const body = JSON.parse(init.body);
      if (!body.continuationMarker) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            continuationMarker: 'marker-page-2',
            records: [
              {
                recordName: 'm-page-1',
                recordType: 'CPLMaster',
                fields: {
                  itemType: { value: 'public.jpeg' },
                  filenameEnc: { value: b64('P1.JPG') },
                  resJPEGFullRes: { value: { downloadURL: 'https://cvws.icloud-content.com/p1.jpg', size: 120000 } }
                }
              }
            ]
          })
        };
      }
      if (body.continuationMarker === 'marker-page-2') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            records: [
              {
                recordName: 'm-page-2',
                recordType: 'CPLMaster',
                fields: {
                  itemType: { value: 'public.jpeg' },
                  filenameEnc: { value: b64('P2.JPG') },
                  resJPEGFullRes: { value: { downloadURL: 'https://cvws.icloud-content.com/p2.jpg', size: 140000 } }
                }
              }
            ]
          })
        };
      }
    }
    throw new Error(`Unexpected modern fetch URL: ${url}`);
  };

  const modernRes = await CloudWorker.fetchICloudModernAlbum('0a0k-etPOSW321lKg14TF1PLg', { fetchFn: mockModernFetch });
  assert.strictEqual(modernCalls.length, 3);
  assert.ok(modernCalls[0].url.startsWith('https://ckdatabasews.icloud.com/database/1/com.apple.photos.cloud/production/public/records/resolve?'));
  assert.ok(modernCalls[1].url.includes('publicAccessAuthToken=tok-public-123'));
  assert.strictEqual(modernCalls[2].body.continuationMarker, 'marker-page-2');
  assert.strictEqual(modernRes.albumName, 'Europa 2026 Moderno');
  assert.strictEqual(modernRes.items.length, 2);
  assert.strictEqual(modernRes.items[0].fileName, 'P1.JPG');
  assert.strictEqual(modernRes.items[1].fileName, 'P2.JPG');

  // Rejects malicious databasePartition host
  await assert.rejects(
    () =>
      CloudWorker.fetchICloudModernAlbum('0a0k-etPOSW321lKg14TF1PLg', {
        fetchFn: async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            results: [
              {
                zoneID: { zoneName: 'Z1' },
                anonymousPublicAccess: {
                  token: 'tok-1',
                  databasePartition: 'https://evilckdatabasews.icloud.com'
                }
              }
            ]
          })
        })
      }),
    /no permitido/i
  );

  // Clear error when album requires Apple login
  await assert.rejects(
    () =>
      CloudWorker.fetchICloudModernAlbum('0a0k-etPOSW321lKg14TF1PLg', {
        fetchFn: async () => ({
          ok: true,
          status: 200,
          json: async () => ({
            results: [{ serverErrorCode: 'AUTHENTICATION_REQUIRED', requireAppleLogin: true }]
          })
        })
      }),
    /Sitio web público/
  );

  // 5. E2E processICloudSharedAlbumForTrip with modern URL
  const jpegBytesModern = buildSyntheticJpeg(256, 0x33);
  const uploadedModernPaths = [];
  const upsertedModernPhotos = [];
  let updatedModernTrip = null;

  const mockModernSupabase = {
    storage: {
      from: () => ({
        upload: async (p) => {
          uploadedModernPaths.push(p);
          return { error: null };
        }
      })
    },
    from: (table) => {
      if (table === 'viaje_photos') {
        return {
          upsert: async (row) => {
            upsertedModernPhotos.push(row);
            return { error: null };
          }
        };
      }
      if (table === 'viaje_trips') {
        return {
          update: (payload) => ({
            eq: async () => {
              updatedModernTrip = payload;
              return { error: null };
            }
          })
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    }
  };

  const mockModernSharp = (buf) => {
    const chain = {
      metadata: async () => ({ width: 2048, height: 1536, orientation: 1 }),
      rotate: () => chain,
      resize: () => chain,
      webp: () => chain,
      ensureAlpha: () => chain,
      raw: () => chain,
      toBuffer: async (opts) => {
        if (opts && opts.resolveWithObject) {
          return { data: Buffer.from(buf), info: { width: 360, height: 270 } };
        }
        return Buffer.alloc(48 * 48 * 4, 128);
      }
    };
    return chain;
  };

  const capturedAtMs = Date.UTC(2026, 11, 21, 17, 15, 0);
  const mockModernE2EFetch = async (url) => {
    if (url.includes('/public/records/resolve')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          results: [
            {
              zoneID: { zoneName: 'Z-Modern' },
              rootRecord: { fields: { albumNameEnc: { value: b64('Toledo Moderno') } } },
              anonymousPublicAccess: {
                token: 'tok-mod-e2e',
                databasePartition: 'https://p51-ckdatabasews.icloud.com'
              }
            }
          ]
        })
      };
    }
    if (url.includes('/shared/records/query')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          records: [
            {
              recordName: 'mod-guid-existing',
              recordType: 'CPLMaster',
              fields: {
                itemType: { value: 'public.jpeg' },
                resJPEGFullRes: { value: { downloadURL: 'https://cvws.icloud-content.com/existing.jpg', size: 1000 } }
              }
            },
            {
              recordName: 'mod-guid-video',
              recordType: 'CPLMaster',
              fields: {
                itemType: { value: 'video/mp4' },
                resVidMedRes: { value: { downloadURL: 'https://cvws.icloud-content.com/vid.mp4', size: 5000000 } }
              }
            },
            {
              recordName: 'mod-guid-new-1',
              recordType: 'CPLMaster',
              fields: {
                itemType: { value: 'public.heic' },
                filenameEnc: { value: b64('IMG_9001.HEIC') },
                resOriginalRes: { value: { downloadURL: 'https://cvws.icloud-content.com/orig9001.heic', size: 3000000 } },
                resOriginalWidth: { value: 4032 },
                resOriginalHeight: { value: 3024 },
                resOriginalFileType: { value: 'public.heic' },
                resJPEGFullRes: { value: { downloadURL: 'https://cvws.icloud-content.com/full9001.jpg', size: 1100000 } },
                resJPEGFullWidth: { value: 2048 },
                resJPEGFullHeight: { value: 1536 },
                resJPEGFullFileType: { value: 'public.jpeg' }
              }
            },
            {
              recordName: 'mod-asset-new-1',
              recordType: 'CPLAsset',
              fields: {
                masterRef: { value: { recordName: 'mod-guid-new-1' } },
                assetDate: { value: capturedAtMs },
                captionEnc: { value: b64('Alcázar de Toledo') }
              }
            }
          ]
        })
      };
    }
    if (url === 'https://cvws.icloud-content.com/full9001.jpg') {
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => jpegBytesModern.buffer.slice(jpegBytesModern.byteOffset, jpegBytesModern.byteOffset + jpegBytesModern.byteLength)
      };
    }
    throw new Error(`Unexpected modern E2E URL: ${url}`);
  };

  const modernSyncRes = await CloudWorker.processICloudSharedAlbumForTrip({
    supabase: mockModernSupabase,
    bucket: 'trip-photos',
    tripRow: {
      id: 'trip-modern-1',
      owner_id: 'owner-modern',
      settings: {
        icloudSharedAlbumUrl: 'https://photos.icloud.com/shared/album/0a0k-etPOSW321lKg14TF1PLg',
        itineraryRanges: [
          {
            id: 'r-tol',
            placeName: 'Toledo',
            country: 'España',
            countryCode: 'ES',
            lat: 39.8628,
            lng: -4.0273,
            startAt: '2026-12-21T00:00:00',
            endAt: '2026-12-22T23:59:59'
          }
        ]
      }
    },
    existingRows: [
      { id: 'old-mod', deleted_at: null, data: { icloudPhotoGuid: 'mod-guid-existing' } }
    ],
    sharp: mockModernSharp,
    fetchFn: mockModernE2EFetch
  });

  assert.strictEqual(modernSyncRes.processed, 1);
  assert.strictEqual(modernSyncRes.skippedExisting, 1);
  assert.strictEqual(modernSyncRes.skippedVideos, 1);
  assert.strictEqual(modernSyncRes.failed, 0);
  assert.strictEqual(modernSyncRes.streamName, 'Toledo Moderno');
  assert.strictEqual(uploadedModernPaths.length, 2);
  assert.strictEqual(upsertedModernPhotos.length, 1);

  const importedModern = upsertedModernPhotos[0].data;
  assert.strictEqual(importedModern.icloudPhotoGuid, 'mod-guid-new-1');
  assert.strictEqual(importedModern.source, 'icloud_shared_album');
  assert.strictEqual(importedModern.fileName, 'IMG_9001.HEIC');
  assert.strictEqual(importedModern.caption, 'Alcázar de Toledo');
  assert.strictEqual(importedModern.dateSource, 'icloud_metadata');
  assert.strictEqual(importedModern.city, 'Toledo');
  assert.strictEqual(importedModern.icloudAlbumToken, undefined);
  assert.strictEqual(importedModern.icloudSharedAlbumUrl, undefined);
  assert.ok(!JSON.stringify(importedModern).includes('0a0k-etPOSW321lKg14TF1PLg'));
  assert.ok(updatedModernTrip && updatedModernTrip.settings.icloudLastSyncAt);
  assert.strictEqual(updatedModernTrip.settings.icloudLastSyncSummary.processed, 1);
});

test('stop-locks: matchStopLock, locked placeholder stops, RPC load + PGRST202 fallback, and SQL contract', async () => {
  const fs = require('fs');
  const path = require('path');
  const ViajeCloud = require('../js/cloud.js');

  // 1. normalizePlaceLockKey & matchStopLock
  assert.strictEqual(ViajeEngine.normalizePlaceLockKey('Düsseldorf'), 'dusseldorf');

  const locks = [
    {
      id: 'trip1::tok::dusseldorf',
      stopKey: 'dusseldorf-1',
      placeNorm: 'dusseldorf',
      displayTitle: 'Düsseldorf',
      isLocked: true,
      unlockedAt: null
    },
    {
      id: 'trip1::tok::paris',
      stopKey: null,
      placeNorm: 'paris',
      displayTitle: 'París',
      isLocked: true,
      unlockedAt: null
    }
  ];

  const byKey = ViajeEngine.matchStopLock({ key: 'dusseldorf-1', placeName: 'Otro' }, locks);
  assert.ok(byKey);
  assert.strictEqual(byKey.id, 'trip1::tok::dusseldorf');

  const byAccentInsensitivePlace = ViajeEngine.matchStopLock({ key: 'otra-key', placeName: 'París' }, locks);
  assert.ok(byAccentInsensitivePlace);
  assert.strictEqual(byAccentInsensitivePlace.id, 'trip1::tok::paris');

  const byDusseldorfAccent = ViajeEngine.matchStopLock({ key: 'k-2', placeName: 'Düsseldorf' }, locks);
  assert.ok(byDusseldorfAccent);
  assert.strictEqual(byDusseldorfAccent.id, 'trip1::tok::dusseldorf');

  // 2. buildJourney with stopLocks (inserts locked placeholder chronologically & reindexes 01..NN)
  const basePhotos = [
    {
      id: 'p-mad',
      fileName: 'IMG_MAD.jpg',
      takenAt: '2026-12-12T10:00:00',
      lat: 40.4168,
      lng: -3.7038,
      placeName: 'Madrid',
      country: 'España',
      countryCode: 'ES'
    },
    {
      id: 'p-rom',
      fileName: 'IMG_ROM.jpg',
      takenAt: '2026-12-20T15:00:00',
      lat: 41.9028,
      lng: 12.4964,
      placeName: 'Roma',
      country: 'Italia',
      countryCode: 'IT'
    }
  ];

  const journeyEmptyLocks = ViajeEngine.buildJourney({
    photos: basePhotos,
    notes: [],
    stopLocks: []
  });
  assert.strictEqual(journeyEmptyLocks.stops.length, 2);
  assert.strictEqual(journeyEmptyLocks.stops[0].indexLabel, '01');
  assert.strictEqual(journeyEmptyLocks.stops[1].indexLabel, '02');
  assert.ok(journeyEmptyLocks.stops.every((s) => !s.isLocked && !s.isLockedPlaceholder));

  const journeyWithLockedMid = ViajeEngine.buildJourney({
    photos: basePhotos,
    notes: [],
    stopLocks: [
      {
        id: 'trip1::tok::madrid',
        stopKey: 'madrid-1',
        placeNorm: 'madrid',
        displayTitle: 'Madrid',
        country: 'España',
        isLocked: true,
        unlockedAt: null,
        photoCount: 1,
        noteCount: 0,
        hasPendingRequest: false,
        lastRequestStatus: 'rejected',
        lastRequestReviewedAt: '2026-12-28T08:00:00Z'
      },
      {
        id: 'trip1::tok::paris',
        stopKey: 'paris-locked',
        placeNorm: 'paris',
        displayTitle: 'París',
        country: 'Francia',
        lat: 48.8566,
        lng: 2.3522,
        startAt: '2026-12-16T12:00:00',
        clueText: 'Foto frente a la Torre Eiffel',
        isLocked: true,
        unlockedAt: null,
        photoCount: 6,
        noteCount: 2,
        hasPendingRequest: false,
        lastRequestStatus: 'rejected',
        lastRequestReviewedAt: '2026-12-28T09:15:00Z'
      }
    ]
  });

  assert.strictEqual(journeyWithLockedMid.stops.length, 3);
  assert.deepStrictEqual(
    journeyWithLockedMid.stops.map((s) => [s.indexLabel, s.title]),
    [
      ['01', 'Madrid'],
      ['02', 'París'],
      ['03', 'Roma']
    ]
  );
  const madridStop = journeyWithLockedMid.stops[0];
  assert.strictEqual(madridStop.isLocked, true);
  assert.strictEqual(Boolean(madridStop.isLockedPlaceholder), false);
  assert.strictEqual(madridStop.lockInfo.lastRequestStatus, 'rejected');
  assert.strictEqual(madridStop.lockInfo.lastRequestReviewedAt, '2026-12-28T08:00:00Z');

  const midStop = journeyWithLockedMid.stops[1];
  assert.strictEqual(midStop.isLocked, true);
  assert.strictEqual(midStop.isLockedPlaceholder, true);
  assert.strictEqual(midStop.lockInfo.clueText, 'Foto frente a la Torre Eiffel');
  assert.strictEqual(midStop.lockInfo.photoCount, 6);
  assert.strictEqual(midStop.lockInfo.lastRequestStatus, 'rejected');
  assert.strictEqual(midStop.lockInfo.lastRequestReviewedAt, '2026-12-28T09:15:00Z');

  // 3. sanitizeTripForReadOnly preserves stopLocks / isLocked / lockInfo and strips ownerId / owner_id
  const sanitized = ViajeEngine.sanitizeTripForReadOnly({
    trip: {
      id: 't1',
      title: 'Viaje',
      ownerId: 'owner-secret',
      owner_id: 'owner-secret-2'
    },
    photos: [],
    notes: [],
    stopLocks: [
      {
        id: 'lock-1',
        ownerId: 'owner-secret',
        owner_id: 'owner-secret-2',
        placeNorm: 'paris',
        displayTitle: 'París',
        isLocked: true,
        lockInfo: { id: 'lock-1', clueText: 'Pista' }
      }
    ],
    stops: [
      {
        key: 'paris-1',
        isLocked: true,
        lockInfo: { id: 'lock-1', clueText: 'Pista' },
        ownerId: 'owner-secret'
      }
    ]
  });
  assert.strictEqual(sanitized.trip.ownerId, undefined);
  assert.strictEqual(sanitized.trip.owner_id, undefined);
  assert.strictEqual(sanitized.stopLocks.length, 1);
  assert.strictEqual(sanitized.stopLocks[0].isLocked, true);
  assert.strictEqual(sanitized.stopLocks[0].ownerId, undefined);
  assert.strictEqual(sanitized.stopLocks[0].owner_id, undefined);
  assert.strictEqual(sanitized.stops[0].isLocked, true);
  assert.strictEqual(sanitized.stops[0].lockInfo.clueText, 'Pista');
  assert.strictEqual(sanitized.stops[0].ownerId, undefined);

  // 4. loadSharedTripByToken RPC path + PGRST202 fallback
  const prevCloudConfig = global.VIAJE_CLOUD_CONFIG;
  const prevSupabase = global.supabase;
  const prevViajeEngine = global.ViajeEngine;

  try {
    global.ViajeEngine = ViajeEngine;
    global.VIAJE_CLOUD_CONFIG = {
      url: 'https://mock-project.supabase.co',
      anonKey: 'mock-anon-key-1234567890',
      bucket: 'trip-photos'
    };

    const rpcCalls = [];
    const rpcSb = {
      async rpc(fnName, fnArgs) {
        rpcCalls.push({ fnName, fnArgs });
        return {
          data: {
            trip: {
              id: 'trip-rpc-1',
              title: 'Europa RPC',
              subtitle: '',
              is_public: true,
              share_token: 'tok_rpc_1',
              stop_overrides: {},
              settings: { id: 'trip-rpc-1', title: 'Europa RPC' },
              updated_at: '2026-12-28T10:00:00Z'
            },
            stop_overrides: {},
            photos: [
              {
                id: 'ph-1',
                trip_id: 'trip-rpc-1',
                thumb_path: 'owner/ph-1_thumb.webp',
                full_path: 'owner/ph-1_full.webp',
                updated_at: '2026-12-28T10:00:00Z',
                deleted_at: null,
                data: {
                  id: 'ph-1',
                  takenAt: '2026-12-12T10:00:00',
                  lat: 40.4168,
                  lng: -3.7038,
                  placeName: 'Madrid'
                }
              }
            ],
            notes: [],
            stop_locks: [
              {
                id: 'trip-rpc-1::tok_rpc_1::paris',
                trip_id: 'trip-rpc-1',
                share_token: 'tok_rpc_1',
                stop_key: 'paris-1',
                place_norm: 'paris',
                display_title: 'París',
                country: 'Francia',
                lat: 48.8566,
                lng: 2.3522,
                start_at: '2026-12-16T12:00:00',
                clue_text: 'Sube foto de un café',
                is_locked: true,
                unlocked_at: null,
                photo_count: 5,
                note_count: 1,
                has_pending_request: false,
                last_request_status: 'rejected',
                last_request_reviewed_at: '2026-12-28T09:45:00Z'
              }
            ]
          },
          error: null
        };
      },
      from() {
        throw new Error('Direct from() select should not be called when RPC succeeds');
      },
      storage: {
        from() {
          return {
            async createSignedUrls(paths) {
              return {
                data: paths.map((p) => ({ path: p, signedUrl: `https://cdn.example.com/${p}`, error: null })),
                error: null
              };
            }
          };
        }
      }
    };

    global.supabase = { createClient: () => rpcSb };
    ViajeCloud.clearConfig();

    const rpcLoaded = await ViajeCloud.loadSharedTripByToken('tok_rpc_1');
    assert.strictEqual(rpcCalls.length, 1);
    assert.strictEqual(rpcCalls[0].fnName, 'viaje_get_shared_trip');
    assert.deepStrictEqual(rpcCalls[0].fnArgs, { p_share_token: 'tok_rpc_1' });
    assert.strictEqual(rpcLoaded.stopLocks.length, 1);
    assert.strictEqual(rpcLoaded.stopLocks[0].placeNorm, 'paris');
    assert.strictEqual(rpcLoaded.stopLocks[0].clueText, 'Sube foto de un café');
    assert.strictEqual(rpcLoaded.stopLocks[0].photoCount, 5);
    assert.strictEqual(rpcLoaded.stopLocks[0].lastRequestStatus, 'rejected');
    assert.strictEqual(rpcLoaded.stopLocks[0].lastRequestReviewedAt, '2026-12-28T09:45:00Z');

    // Fallback on PGRST202
    let directSelectUsed = false;
    const pgrstSb = {
      async rpc() {
        return {
          data: null,
          error: { code: 'PGRST202', message: 'Could not find the function public.viaje_get_shared_trip' }
        };
      },
      from(table) {
        directSelectUsed = true;
        if (table === 'viaje_trips') {
          return {
            select() { return this; },
            eq() { return this; },
            async maybeSingle() {
              return {
                data: {
                  id: 'trip-fb-1',
                  title: 'Europa Fallback',
                  subtitle: '',
                  is_public: true,
                  share_token: 'tok_fb_1',
                  stop_overrides: {},
                  settings: { id: 'trip-fb-1', title: 'Europa Fallback' },
                  updated_at: '2026-12-28T10:00:00Z'
                },
                error: null
              };
            }
          };
        }
        return {
          select() { return this; },
          eq() { return this; },
          async is() { return { data: [], error: null }; }
        };
      },
      storage: {
        from() {
          return {
            async createSignedUrls() { return { data: [], error: null }; }
          };
        }
      }
    };

    global.supabase = { createClient: () => pgrstSb };
    ViajeCloud.clearConfig();

    const fbLoaded = await ViajeCloud.loadSharedTripByToken('tok_fb_1');
    assert.strictEqual(directSelectUsed, true);
    assert.strictEqual(fbLoaded.trip.id, 'trip-fb-1');
    assert.deepStrictEqual(fbLoaded.stopLocks, []);
  } finally {
    ViajeCloud.clearConfig();
    if (prevCloudConfig === undefined) delete global.VIAJE_CLOUD_CONFIG;
    else global.VIAJE_CLOUD_CONFIG = prevCloudConfig;
    if (prevSupabase === undefined) delete global.supabase;
    else global.supabase = prevSupabase;
    if (prevViajeEngine === undefined) delete global.ViajeEngine;
    else global.ViajeEngine = prevViajeEngine;
  }

  // 5. SQL contract verification
  const migrationPath = path.join(__dirname, '..', 'supabase', 'migrations_stop_locks.sql');
  const schemaPath = path.join(__dirname, '..', 'supabase', 'schema.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  assert.ok(/viaje_stop_locks/i.test(migrationSql));
  assert.ok(/viaje_unlock_requests/i.test(migrationSql));
  assert.ok(/viaje_get_shared_trip/i.test(migrationSql));
  assert.ok(/viaje_submit_unlock_request/i.test(migrationSql));
  assert.ok(/viaje_has_active_stop_lock/i.test(migrationSql));
  assert.ok(/unlocks\//i.test(migrationSql));
  assert.ok(/last_request_status/i.test(migrationSql));
  assert.ok(/last_request_reviewed_at/i.test(migrationSql));
  assert.ok(/last_request_status/i.test(schemaSql));
  assert.ok(/last_request_reviewed_at/i.test(schemaSql));
});

test('splash-and-auto-unlock-alerts: index.html & js/app.js contract', () => {
  const fs = require('fs');
  const path = require('path');

  const indexHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="app-splash"'), 'index.html must include #app-splash');
  assert.ok(indexHtml.includes('id="unlock-alert-banner"'), 'index.html must include #unlock-alert-banner');
  assert.ok(indexHtml.includes('app-booting'), 'index.html must include app-booting');
  assert.ok(indexHtml.includes('is-readonly-boot'), 'index.html must include is-readonly-boot');
  assert.ok(indexHtml.includes('?v=27'), 'index.html must include ?v=27 cache buster');

  const appJs = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  assert.ok(appJs.includes('function hideAppSplash('), 'js/app.js must define hideAppSplash');
  assert.ok(appJs.includes('function notifyInitialRejectedLocks('), 'js/app.js must define notifyInitialRejectedLocks');
  assert.ok(appJs.includes('function showUnlockAlertBanner('), 'js/app.js must define showUnlockAlertBanner');
  assert.ok(appJs.includes("'pageshow'"), 'js/app.js must listen to pageshow for bfcache');
  assert.ok(
    /function syncSharedLockPolling\(\)[\s\S]*?5000\);/.test(appJs),
    'js/app.js must poll shared trip every 5000 ms'
  );
  assert.ok(
    /else if\s*\(\s*refreshedLock\s*&&\s*refreshedLock\.hasPendingRequest\s*\)\s*\{\s*showToast\('Aún esperando confirmación'\);/.test(appJs),
    'js/app.js must only toast Aún esperando confirmación when refreshedLock.hasPendingRequest is true'
  );
});

// ============================================================================
// Runner
// ============================================================================

test('exif-processor & raw-extractor: basic DateTimeOriginal beats exifr ModifyDate and populates dateDebug', async () => {
  const synthJpeg = buildSyntheticJpegWithExifAndXmp({
    dateStr: '2026:12:29 13:03:00',
    lat: -35.4264,
    latRef: 'S',
    lng: -71.6554,
    lngRef: 'W',
    xmpCity: 'Talca',
    xmpCountry: 'Chile'
  });

  const prevExifr = globalThis.exifr;
  globalThis.exifr = {
    parse: async () => ({
      Make: 'Canon',
      Model: 'Canon PowerShot G15',
      ModifyDate: new Date(2026, 11, 30, 21, 28, 0)
    })
  };
  try {
    const basic = ViajeRaw.parseBasicExif(synthJpeg);
    assert.strictEqual(basic.dateTag, 'DateTimeOriginal');
    assert.strictEqual(basic.dateTimeOriginal, '2026-12-10T06:45:00');
    assert.strictEqual(basic.takenAt, '2026-12-10T06:45:00');

    const res = await ViajeExif.processPhotoFile(synthJpeg, {
      fileName: 'IMG_8415.jpeg',
      skipCompression: true,
      skipAiThumb: true,
      preReadBytes: synthJpeg
    });
    assert.strictEqual(res.photo.dateSource, 'exif');
    assert.strictEqual(res.photo.rawTakenAt, '2026-12-10T06:45:00');
    assert.strictEqual(res.photo.takenAt, '2026-12-10T06:45:00');
    assert.ok(res.photo.dateDebug, 'dateDebug should be populated');
    assert.strictEqual(res.photo.dateDebug.chosenFrom, 'basic.DateTimeOriginal');
    assert.strictEqual(res.photo.dateDebug.exifr.ModifyDate, '2026-12-30T21:28:00');
    assert.strictEqual(res.photo.dateDebug.basic.dateTimeOriginal, '2026-12-10T06:45:00');
  } finally {
    globalThis.exifr = prevExifr;
  }
});

test('cloud: unlock video helpers, mediaType unpacking, 50MB limit, and listUnlockRequests("all")', () => {
  assert.strictEqual(ViajeCloud.isVideoPathOrMime('unlocks/t1/req_1.mp4', ''), true);
  assert.strictEqual(ViajeCloud.isVideoPathOrMime('unlocks/t1/req_2.MOV', ''), true);
  assert.strictEqual(ViajeCloud.isVideoPathOrMime('unlocks/t1/req_3.bin', 'video/webm'), true);
  assert.strictEqual(ViajeCloud.isVideoPathOrMime('unlocks/t1/req_4.jpg', 'image/jpeg'), false);

  assert.strictEqual(ViajeCloud.detectMediaExt({ type: 'video/mp4', name: 'clip.bin' }, 'jpg'), 'mp4');
  assert.strictEqual(ViajeCloud.detectMediaExt({ type: 'video/quicktime', name: 'IMG_01.MOV' }, 'jpg'), 'mov');
  assert.strictEqual(ViajeCloud.detectMediaExt({ type: 'video/webm', name: '' }, 'jpg'), 'webm');
  assert.strictEqual(ViajeCloud.detectMediaExt({ type: '', name: 'video.m4v' }, 'jpg'), 'm4v');
  assert.strictEqual(ViajeCloud.detectMediaExt({ type: 'image/png', name: 'pic.png' }, 'jpg'), 'png');
  assert.strictEqual(ViajeCloud.MAX_UNLOCK_MEDIA_BYTES, 50 * 1024 * 1024);

  const fs = require('fs');
  const path = require('path');
  const cloudSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'cloud.js'), 'utf8');
  assert.ok(cloudSrc.includes("if (effectiveStatus === 'all') effectiveStatus = '';"), 'listUnlockRequests should support status=all');
  assert.ok(cloudSrc.includes("mediaType: isVideoPathOrMime("), 'unpackUnlockRequestRow/submitUnlockRequest should expose mediaType');

  const appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('accept="image/*,video/*"'), 'unlock input should accept videos');
  assert.ok(appSrc.includes('setTourMaxIndex(getFirstLockedStopIndex(stops))'), 'refreshAllUI should sync globe tour gate');
  assert.ok(appSrc.includes('owner-unlock-memories'), 'journal should include owner-only unlock memories section');
  assert.ok(appSrc.includes('data-unlock-tab="history"'), 'unlock modal should include history tab');
  assert.ok(appSrc.includes('[20000, 40000, 65000, 100000]'), 'iCloud auto-sync should use escalated shorter polling');
});

test('globe-view: setTourMaxIndex contract gates startTour, resumeTour, jumpTourStop, and auto-transit', () => {
  const fs = require('fs');
  const path = require('path');
  const globeSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'globe-view.js'), 'utf8');
  assert.ok(globeSrc.includes('setTourMaxIndex(maxIdx)'), 'GlobeViewController should expose setTourMaxIndex');
  assert.ok(globeSrc.includes("reason === 'locked_gate'"), 'pauseTour should emit gateBlocked on locked_gate');
  assert.ok(globeSrc.includes("this.pauseTour('locked_gate')"), 'auto-transit should pause at locked_gate');
  assert.ok(globeSrc.includes('this.tour.maxIndex >= 0 && this.tour.phase === \'stay\' && this.tour.legIndex >= this.tour.maxIndex'), 'resumeTour should stay paused at locked gate');
});

async function runAll() {
  let passed = 0;
  let failed = 0;

  for (let i = 0; i < tests.length; i++) {
    const t = tests[i];
    try {
      await t.fn();
      passed += 1;
      console.log(`PASS  ${t.name}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL  ${t.name}`);
      console.error(err && err.stack ? err.stack : err);
    }
  }

  console.log(`\nResumen: ${passed} pasaron, ${failed} fallaron (total ${tests.length}).`);
  process.exit(failed > 0 ? 1 : 0);
}

runAll();

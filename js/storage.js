/* ==========================================================================
   Viaje Europa · IndexedDB Storage, Sample Seeding & Backup Serialization
   Global API: globalThis.ViajeStorage
   Dependencies (optional/global): ViajeEngine, ViajeGeo, ViajeExif
   ========================================================================== */

(function (root) {
  'use strict';

  var DB_NAME = 'viaje_europa_db';
  var DB_VERSION = 1;
  var STORES = ['meta', 'photos', 'photo_blobs', 'notes', 'geocode_cache'];

  var dbPromise = null;

  // In-memory fallback when IndexedDB is unavailable (e.g. Node tests or restricted private mode)
  var memoryStore = {
    meta: new Map(),
    photos: new Map(),
    photo_blobs: new Map(),
    notes: new Map(),
    geocode_cache: new Map()
  };

  function getEngine() {
    return root.ViajeEngine || null;
  }

  function hasIndexedDB() {
    return typeof root.indexedDB !== 'undefined' && root.indexedDB !== null;
  }

  async function readBlobBytes(blob) {
    if (!blob) return new Uint8Array(0);
    if (blob instanceof Uint8Array) return blob;
    if (typeof ArrayBuffer !== 'undefined' && blob instanceof ArrayBuffer) {
      return new Uint8Array(blob);
    }
    if (root.ViajeExif && typeof root.ViajeExif.readFileBytes === 'function') {
      return root.ViajeExif.readFileBytes(blob);
    }
    if (typeof blob.arrayBuffer === 'function') {
      try {
        return new Uint8Array(await blob.arrayBuffer());
      } catch (_e1) {
        /* fallback */
      }
    }
    if (
      typeof Response !== 'undefined' &&
      ((typeof Blob !== 'undefined' && blob instanceof Blob) ||
        (typeof ReadableStream !== 'undefined' && blob instanceof ReadableStream))
    ) {
      try {
        return new Uint8Array(await new Response(blob).arrayBuffer());
      } catch (_e2) {
        /* fallback */
      }
    }
    if (typeof blob.stream === 'function') {
      try {
        var reader = blob.stream().getReader();
        var chunks = [];
        var total = 0;
        while (true) {
          var step = await reader.read();
          if (step.done) break;
          if (step.value) {
            var u8 = step.value instanceof Uint8Array ? step.value : new Uint8Array(step.value);
            chunks.push(u8);
            total += u8.byteLength;
          }
        }
        var out = new Uint8Array(total);
        var pos = 0;
        for (var i = 0; i < chunks.length; i++) {
          out.set(chunks[i], pos);
          pos += chunks[i].byteLength;
        }
        return out;
      } catch (_e3) {
        /* fallback */
      }
    }
    if (typeof FileReader !== 'undefined') {
      return new Promise(function (resolve, reject) {
        var fr = new FileReader();
        fr.onload = function () {
          resolve(new Uint8Array(fr.result));
        };
        fr.onerror = function () {
          reject(fr.error || new Error('FileReader failed to read blob.'));
        };
        fr.readAsArrayBuffer(blob);
      });
    }
    if (blob.bytes instanceof Uint8Array) {
      return blob.bytes;
    }
    throw new Error('Unable to read blob bytes.');
  }

  function uint8ToBase64(bytes) {
    if (!bytes || bytes.length === 0) return '';
    var chunkSize = 0x2000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += chunkSize) {
      var slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
      parts.push(String.fromCharCode.apply(null, slice));
    }
    var binary = parts.join('');
    if (typeof btoa === 'function') {
      return btoa(binary);
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    return '';
  }

  function base64ToUint8(b64) {
    if (!b64) return new Uint8Array(0);
    if (typeof atob === 'function') {
      var bin = atob(b64);
      var u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) {
        u8[i] = bin.charCodeAt(i);
      }
      return u8;
    }
    if (typeof Buffer !== 'undefined') {
      var buf = Buffer.from(b64, 'base64');
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    return new Uint8Array(0);
  }

  /**
   * Converts a Blob to a base64 data URL using Uint8Array + btoa without requiring FileReader.
   */
  async function blobToDataUrl(blob) {
    if (!blob) return null;
    if (typeof blob === 'string' && blob.indexOf('data:') === 0) return blob;
    var bytes = await readBlobBytes(blob);
    var mime = (blob && blob.type) || 'image/jpeg';
    var b64 = uint8ToBase64(bytes);
    return 'data:' + mime + ';base64,' + b64;
  }

  function dataUrlToBlob(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return null;
    var match = dataUrl.match(/^data:([^;]+);base64,([\s\S]*)$/);
    if (!match) return null;
    var mime = match[1] || 'application/octet-stream';
    var bytes = base64ToUint8(match[2]);
    if (typeof Blob !== 'undefined') {
      return new Blob([bytes], { type: mime });
    }
    return { size: bytes.length, type: mime, bytes: bytes, arrayBuffer: function () { return Promise.resolve(bytes.buffer); } };
  }

  function open() {
    if (!hasIndexedDB()) {
      return Promise.resolve(null);
    }
    if (dbPromise) return dbPromise;

    dbPromise = new Promise(function (resolve, reject) {
      var req;
      try {
        req = root.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (openErr) {
        dbPromise = null;
        reject(openErr);
        return;
      }

      req.onupgradeneeded = function (event) {
        var db = event.target.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('photos')) {
          db.createObjectStore('photos', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('photo_blobs')) {
          db.createObjectStore('photo_blobs', { keyPath: 'photoId' });
        }
        if (!db.objectStoreNames.contains('notes')) {
          db.createObjectStore('notes', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('geocode_cache')) {
          db.createObjectStore('geocode_cache', { keyPath: 'cellKey' });
        }
      };

      req.onsuccess = function (event) {
        var db = event.target.result;
        db.onversionchange = function () {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      req.onblocked = function () {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[ViajeStorage] Apertura de IndexedDB bloqueada por otra pestaña o conexión abierta.');
        }
      };

      req.onerror = function () {
        dbPromise = null;
        reject(req.error || new Error('Failed to open IndexedDB.'));
      };
    });

    return dbPromise;
  }

  function idbRequest(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () {
        resolve(req.result);
      };
      req.onerror = function () {
        reject(req.error || new Error('IndexedDB request failed.'));
      };
    });
  }

  function txComplete(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () {
        resolve();
      };
      tx.onerror = function () {
        reject(tx.error || new Error('IndexedDB transaction failed.'));
      };
      tx.onabort = function () {
        reject(tx.error || new Error('IndexedDB transaction aborted.'));
      };
    });
  }

  async function getOne(storeName, key) {
    var db = await open();
    if (!db) {
      return memoryStore[storeName].get(key) || null;
    }
    var tx = db.transaction([storeName], 'readonly');
    var store = tx.objectStore(storeName);
    var res = await idbRequest(store.get(key));
    return res === undefined ? null : res;
  }

  async function getAll(storeName) {
    var db = await open();
    if (!db) {
      return Array.from(memoryStore[storeName].values());
    }
    var tx = db.transaction([storeName], 'readonly');
    var store = tx.objectStore(storeName);
    var res = await idbRequest(store.getAll());
    return Array.isArray(res) ? res : [];
  }

  async function putOne(storeName, record, keyField) {
    var db = await open();
    if (!db) {
      memoryStore[storeName].set(record[keyField], record);
      return record;
    }
    var tx = db.transaction([storeName], 'readwrite');
    tx.objectStore(storeName).put(record);
    await txComplete(tx);
    return record;
  }

  async function deleteOne(storeName, key) {
    var db = await open();
    if (!db) {
      memoryStore[storeName].delete(key);
      return;
    }
    var tx = db.transaction([storeName], 'readwrite');
    tx.objectStore(storeName).delete(key);
    await txComplete(tx);
  }

  async function loadAll() {
    var metaRows = await getAll('meta');
    var photos = await getAll('photos');
    var notes = await getAll('notes');
    var geocodeRows = await getAll('geocode_cache');

    var trip = null;
    var stopOverrides = {};
    var cameraClockOffsets = {};

    for (var i = 0; i < metaRows.length; i++) {
      var row = metaRows[i];
      if (!row) continue;
      if (row.key === 'trip') trip = row.value || null;
      else if (row.key === 'stopOverrides') stopOverrides = row.value || {};
      else if (row.key === 'cameraClockOffsets') cameraClockOffsets = row.value || {};
    }

    var geocodeCache = {};
    for (var g = 0; g < geocodeRows.length; g++) {
      if (geocodeRows[g] && geocodeRows[g].cellKey) {
        geocodeCache[geocodeRows[g].cellKey] = geocodeRows[g];
      }
    }

    return {
      trip: trip,
      stopOverrides: stopOverrides,
      cameraClockOffsets: cameraClockOffsets,
      photos: photos,
      notes: notes,
      geocodeCache: geocodeCache
    };
  }

  async function saveTrip(trip) {
    return putOne('meta', {
      key: 'trip',
      value: trip || null,
      updatedAt: new Date().toISOString()
    }, 'key');
  }

  async function saveStopOverrides(overrides) {
    return putOne('meta', {
      key: 'stopOverrides',
      value: overrides || {},
      updatedAt: new Date().toISOString()
    }, 'key');
  }

  async function saveCameraClockOffsets(offsets) {
    return putOne('meta', {
      key: 'cameraClockOffsets',
      value: offsets || {},
      updatedAt: new Date().toISOString()
    }, 'key');
  }

  async function putPhoto(photo, blobs) {
    if (!photo || !photo.id) {
      throw new TypeError('photo.id is required in putPhoto.');
    }
    var db = await open();
    var blobRecord = blobs
      ? {
          photoId: photo.id,
          thumbBlob: blobs.thumbBlob || null,
          fullBlob: blobs.fullBlob || null
        }
      : null;

    if (!db) {
      memoryStore.photos.set(photo.id, photo);
      if (blobRecord) {
        memoryStore.photo_blobs.set(photo.id, blobRecord);
      }
      return photo;
    }

    var storesToOpen = blobRecord ? ['photos', 'photo_blobs'] : ['photos'];
    var tx = db.transaction(storesToOpen, 'readwrite');
    tx.objectStore('photos').put(photo);
    if (blobRecord) {
      tx.objectStore('photo_blobs').put(blobRecord);
    }
    await txComplete(tx);
    return photo;
  }

  async function updatePhoto(photo) {
    if (!photo || !photo.id) {
      throw new TypeError('photo.id is required in updatePhoto.');
    }
    return putOne('photos', photo, 'id');
  }

  async function deletePhoto(id) {
    if (!id) return;
    var db = await open();
    if (!db) {
      memoryStore.photos.delete(id);
      memoryStore.photo_blobs.delete(id);
      return;
    }
    var tx = db.transaction(['photos', 'photo_blobs'], 'readwrite');
    tx.objectStore('photos').delete(id);
    tx.objectStore('photo_blobs').delete(id);
    await txComplete(tx);
  }

  async function deletePhotoBlobs(id) {
    if (!id) return;
    return deleteOne('photo_blobs', id);
  }

  async function getPhotoBlobs(id) {
    if (!id) return null;
    return getOne('photo_blobs', id);
  }

  async function putNote(note) {
    if (!note || !note.id) {
      throw new TypeError('note.id is required in putNote.');
    }
    return putOne('notes', note, 'id');
  }

  async function deleteNote(id) {
    if (!id) return;
    return deleteOne('notes', id);
  }

  async function getGeocode(cellKey) {
    if (!cellKey) return null;
    return getOne('geocode_cache', cellKey);
  }

  async function setGeocode(cellKey, val) {
    if (!cellKey) return null;
    var record = Object.assign(
      {},
      val && typeof val === 'object' ? val : { value: val },
      { cellKey: cellKey, updatedAt: new Date().toISOString() }
    );
    return putOne('geocode_cache', record, 'cellKey');
  }

  async function clearAll() {
    var db = await open();
    if (!db) {
      for (var s = 0; s < STORES.length; s++) {
        memoryStore[STORES[s]].clear();
      }
      return;
    }
    var tx = db.transaction(STORES, 'readwrite');
    for (var i = 0; i < STORES.length; i++) {
      tx.objectStore(STORES[i]).clear();
    }
    await txComplete(tx);
  }

  async function seedSampleTrip() {
    var engine = getEngine();
    if (engine && typeof engine.createSampleTripData === 'function') {
      try {
        var engSample = engine.createSampleTripData();
        if (engSample && engSample.trip) {
          await clearAll();
          await saveTrip(engSample.trip);
          await saveStopOverrides(engSample.stopOverrides || {});
          var engPhotos = Array.isArray(engSample.photos) ? engSample.photos : [];
          for (var ep = 0; ep < engPhotos.length; ep++) {
            await putPhoto(engPhotos[ep], null);
          }
          var engNotes = Array.isArray(engSample.notes) ? engSample.notes : [];
          for (var en = 0; en < engNotes.length; en++) {
            await putNote(engNotes[en]);
          }
          return {
            trip: engSample.trip,
            stopOverrides: engSample.stopOverrides || {},
            photos: engPhotos,
            notes: engNotes
          };
        }
      } catch (sampleErr) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[ViajeStorage] Fallback en seedSampleTrip:', sampleErr && sampleErr.message ? sampleErr.message : sampleErr);
        }
      }
    }

    var now = new Date().toISOString();
    var sampleTrip = {
      id: 'trip_europa_sample_2026',
      title: 'Chile → Europa · Ruta Primavera 2026',
      subtitle: 'Santiago · Madrid · Barcelona · París · Roma',
      originCity: 'Santiago',
      originCountry: 'Chile',
      startDate: '2026-05-02',
      endDate: '2026-05-20',
      coverCity: 'Barcelona',
      isPublic: false,
      shareToken: null,
      createdAt: now,
      updatedAt: now
    };

    var samplePhotos = [
      {
        id: 'sample_photo_scl',
        tripId: sampleTrip.id,
        fileName: 'SCL_Despegue_Santiago.jpg',
        takenAt: '2026-05-02T21:30:00.000Z',
        rawTakenAt: '2026-05-02T21:30:00.000Z',
        timeShiftMs: 0,
        camera: 'iPhone 15 Pro',
        lat: -33.393,
        lng: -70.7858,
        city: 'Santiago',
        placeName: 'Santiago',
        country: 'Chile',
        countryCode: 'CL',
        placeLabel: 'Aeropuerto SCL · Santiago, Chile',
        locationSource: 'exif',
        locationConfidence: 0.99,
        caption: 'Embarque nocturno rumbo a Madrid.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'sample_photo_mad',
        tripId: sampleTrip.id,
        fileName: 'Madrid_Retiro_Sol.jpg',
        takenAt: '2026-05-03T16:15:00.000Z',
        rawTakenAt: '2026-05-03T16:15:00.000Z',
        timeShiftMs: 0,
        camera: 'Fujifilm X-T5',
        lat: 40.4153,
        lng: -3.6845,
        city: 'Madrid',
        placeName: 'Madrid',
        country: 'España',
        countryCode: 'ES',
        placeLabel: 'Parque del Retiro · Madrid, España',
        locationSource: 'exif',
        locationConfidence: 0.99,
        caption: 'Primera tarde caminando por El Retiro y Gran Vía.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'sample_photo_bcn',
        tripId: sampleTrip.id,
        fileName: 'Barcelona_Sagrada_Familia.jpg',
        takenAt: '2026-05-07T11:20:00.000Z',
        rawTakenAt: '2026-05-07T11:20:00.000Z',
        timeShiftMs: 0,
        camera: 'Fujifilm X-T5',
        lat: 41.4036,
        lng: 2.1744,
        city: 'Barcelona',
        placeName: 'Barcelona',
        country: 'España',
        countryCode: 'ES',
        placeLabel: 'Sagrada Família · Barcelona, España',
        locationSource: 'exif',
        locationConfidence: 0.99,
        caption: 'Luz de mañana entrando por los vitrales de Gaudí.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'sample_photo_par',
        tripId: sampleTrip.id,
        fileName: 'Paris_Sena_Atardecer.jpg',
        takenAt: '2026-05-12T18:45:00.000Z',
        rawTakenAt: '2026-05-12T18:45:00.000Z',
        timeShiftMs: 0,
        camera: 'iPhone 15 Pro',
        lat: 48.8584,
        lng: 2.2945,
        city: 'París',
        placeName: 'París',
        country: 'Francia',
        countryCode: 'FR',
        placeLabel: 'Champ de Mars · París, Francia',
        locationSource: 'exif',
        locationConfidence: 0.99,
        caption: 'Atardecer junto al Sena frente a la Torre Eiffel.',
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'sample_photo_rom',
        tripId: sampleTrip.id,
        fileName: 'Roma_Coliseo_Mañana.jpg',
        takenAt: '2026-05-16T09:10:00.000Z',
        rawTakenAt: '2026-05-16T09:10:00.000Z',
        timeShiftMs: 0,
        camera: 'Fujifilm X-T5',
        lat: 41.8902,
        lng: 12.4922,
        city: 'Roma',
        placeName: 'Roma',
        country: 'Italia',
        countryCode: 'IT',
        placeLabel: 'Coliseo · Roma, Italia',
        locationSource: 'exif',
        locationConfidence: 0.99,
        caption: 'Entrada temprana al Coliseo y Foro Romano.',
        createdAt: now,
        updatedAt: now
      }
    ];

    var sampleNotes = [
      {
        id: 'sample_note_1',
        tripId: sampleTrip.id,
        city: 'Madrid',
        country: 'España',
        date: '2026-05-04',
        title: 'Tren AVE Madrid → Barcelona',
        body: 'Salir desde Atocha con 40 minutos de anticipación para pasar control de equipaje. Llevar café del mercado.',
        tag: 'transporte',
        isPrivate: false,
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'sample_note_2',
        tripId: sampleTrip.id,
        city: 'Barcelona',
        country: 'España',
        date: '2026-05-07',
        title: 'Recorrido Barrio Gótico & El Born',
        body: 'Caminata desde Plaça Catalunya hacia la Catedral, pausa de tapas en El Born y subida al Mirador de Montjuïc.',
        tag: 'diario',
        isPrivate: false,
        createdAt: now,
        updatedAt: now
      },
      {
        id: 'sample_note_3',
        tripId: sampleTrip.id,
        city: 'París',
        country: 'Francia',
        date: '2026-05-12',
        title: 'Tarjeta Navigo & Museos',
        body: 'Reservar horario de Louvre y Sainte-Chapelle con QR descargado offline.',
        tag: 'tip',
        isPrivate: false,
        createdAt: now,
        updatedAt: now
      }
    ];

    await clearAll();
    await saveTrip(sampleTrip);
    await saveStopOverrides({});
    for (var i = 0; i < samplePhotos.length; i++) {
      await putPhoto(samplePhotos[i], null);
    }
    for (var n = 0; n < sampleNotes.length; n++) {
      await putNote(sampleNotes[n]);
    }

    return {
      trip: sampleTrip,
      stopOverrides: {},
      photos: samplePhotos,
      notes: sampleNotes
    };
  }

  function sanitizeReadOnlyFallback(bundle) {
    var trip = bundle.trip ? Object.assign({}, bundle.trip) : null;
    if (trip) {
      delete trip.geminiApiKey;
      delete trip.userId;
      delete trip.email;
    }
    var notes = (bundle.notes || []).filter(function (n) {
      return n && !n.isPrivate && !n.private;
    }).map(function (n) {
      var copy = Object.assign({}, n);
      delete copy.userId;
      return copy;
    });
    var photos = (bundle.photos || []).map(function (p) {
      var copy = Object.assign({}, p);
      delete copy.userId;
      return copy;
    });
    return {
      trip: trip,
      stopOverrides: bundle.stopOverrides || {},
      photos: photos,
      notes: notes
    };
  }

  async function exportBackupBundle(options) {
    var opts = options || {};
    var readOnly = Boolean(opts.readOnly);
    var state = await loadAll();

    var bundle = {
      trip: state.trip,
      stopOverrides: state.stopOverrides || {},
      photos: state.photos || [],
      notes: state.notes || []
    };

    if (readOnly) {
      var engine = getEngine();
      if (engine && typeof engine.sanitizeTripForReadOnly === 'function') {
        try {
          var sanitized = engine.sanitizeTripForReadOnly(bundle);
          if (sanitized && (sanitized.photos || sanitized.notes || sanitized.trip)) {
            bundle = {
              trip: sanitized.trip !== undefined ? sanitized.trip : bundle.trip,
              stopOverrides: sanitized.stopOverrides || bundle.stopOverrides,
              photos: sanitized.photos || bundle.photos,
              notes: sanitized.notes || bundle.notes
            };
          } else if (sanitized && bundle.trip) {
            bundle.trip = sanitized;
          }
        } catch (_err) {
          bundle = sanitizeReadOnlyFallback(bundle);
        }
      }
      bundle = sanitizeReadOnlyFallback(bundle);
    }

    var photoBlobs = {};
    for (var i = 0; i < bundle.photos.length; i++) {
      var p = bundle.photos[i];
      if (!p || !p.id) continue;
      var rec = await getPhotoBlobs(p.id);
      if (rec && (rec.thumbBlob || rec.fullBlob)) {
        photoBlobs[p.id] = {
          thumbDataUrl: rec.thumbBlob ? await blobToDataUrl(rec.thumbBlob) : null,
          fullDataUrl: rec.fullBlob ? await blobToDataUrl(rec.fullBlob) : null
        };
      }
    }

    return {
      version: 1,
      app: 'viaje-europa',
      exportedAt: new Date().toISOString(),
      readOnly: readOnly,
      trip: bundle.trip,
      stopOverrides: bundle.stopOverrides,
      cameraClockOffsets: readOnly ? {} : (state.cameraClockOffsets || {}),
      photos: bundle.photos,
      notes: bundle.notes,
      photoBlobs: photoBlobs
    };
  }

  async function importBackupBundle(jsonObj, opts) {
    var data = typeof jsonObj === 'string' ? JSON.parse(jsonObj) : jsonObj;
    if (!data || typeof data !== 'object') {
      throw new TypeError('Invalid backup bundle JSON.');
    }

    var mode = (opts && opts.mode === 'merge') ? 'merge' : 'replace';
    var blobsMap = data.photoBlobs || data.blobs || {};
    var photos = Array.isArray(data.photos) ? data.photos : [];
    var notes = Array.isArray(data.notes) ? data.notes : [];

    var addedPhotos = 0;
    var skippedPhotos = 0;
    var addedNotes = 0;
    var skippedNotes = 0;

    function extractBlobs(photoId) {
      var bEntry = blobsMap[photoId] || null;
      if (!bEntry) return null;
      return {
        thumbBlob: bEntry.thumbDataUrl ? dataUrlToBlob(bEntry.thumbDataUrl) : null,
        fullBlob: bEntry.fullDataUrl ? dataUrlToBlob(bEntry.fullDataUrl) : null
      };
    }

    if (mode === 'merge') {
      var existing = await loadAll();

      if (!existing.trip && data.trip) {
        await saveTrip(data.trip);
      } else if (existing.trip && data.trip) {
        var existingRanges = Array.isArray(existing.trip.itineraryRanges)
          ? existing.trip.itineraryRanges.slice()
          : [];
        var incomingRanges = Array.isArray(data.trip.itineraryRanges)
          ? data.trip.itineraryRanges
          : [];
        if (incomingRanges.length > 0) {
          var seenRangeIds = new Set();
          for (var rIdx = 0; rIdx < existingRanges.length; rIdx++) {
            if (existingRanges[rIdx] && existingRanges[rIdx].id != null) {
              seenRangeIds.add(String(existingRanges[rIdx].id));
            }
          }
          var mergedAnyRange = false;
          for (var irIdx = 0; irIdx < incomingRanges.length; irIdx++) {
            var incRange = incomingRanges[irIdx];
            if (!incRange) continue;
            var rid = incRange.id != null ? String(incRange.id) : '';
            if (rid && seenRangeIds.has(rid)) continue;
            if (rid) seenRangeIds.add(rid);
            existingRanges.push(incRange);
            mergedAnyRange = true;
          }
          if (mergedAnyRange) {
            var mergedTrip = Object.assign({}, existing.trip, {
              itineraryRanges: existingRanges,
              updatedAt: new Date().toISOString()
            });
            await saveTrip(mergedTrip);
          }
        }
      }

      if (
        data.stopOverrides &&
        typeof data.stopOverrides === 'object' &&
        Object.keys(data.stopOverrides).length > 0
      ) {
        await saveStopOverrides(Object.assign({}, existing.stopOverrides || {}, data.stopOverrides));
      }

      if (
        data.cameraClockOffsets &&
        typeof data.cameraClockOffsets === 'object' &&
        Object.keys(data.cameraClockOffsets).length > 0
      ) {
        await saveCameraClockOffsets(Object.assign({}, existing.cameraClockOffsets || {}, data.cameraClockOffsets));
      }

      var existingPhotos = Array.isArray(existing.photos) ? existing.photos : [];
      var existingPhotoById = new Map();
      var existingFingerprints = new Set();
      for (var ep = 0; ep < existingPhotos.length; ep++) {
        var exP = existingPhotos[ep];
        if (!exP || !exP.id) continue;
        existingPhotoById.set(exP.id, exP);
        var exFp = (exP.fingerprint !== undefined && exP.fingerprint !== null)
          ? String(exP.fingerprint).trim()
          : '';
        if (exFp) existingFingerprints.add(exFp);
      }

      for (var i = 0; i < photos.length; i++) {
        var photo = photos[i];
        if (!photo || !photo.id) continue;
        var localExisting = existingPhotoById.get(photo.id) || null;
        if (localExisting) {
          skippedPhotos++;
          continue;
        }
        var fp = (photo.fingerprint !== undefined && photo.fingerprint !== null)
          ? String(photo.fingerprint).trim()
          : '';
        if (fp && existingFingerprints.has(fp)) {
          skippedPhotos++;
          continue;
        }
        await putPhoto(photo, extractBlobs(photo.id));
        existingPhotoById.set(photo.id, photo);
        if (fp) existingFingerprints.add(fp);
        addedPhotos++;
      }

      var existingNotes = Array.isArray(existing.notes) ? existing.notes : [];
      var existingNoteIds = new Set();
      for (var en = 0; en < existingNotes.length; en++) {
        if (existingNotes[en] && existingNotes[en].id) {
          existingNoteIds.add(existingNotes[en].id);
        }
      }

      for (var n = 0; n < notes.length; n++) {
        var note = notes[n];
        if (!note || !note.id) continue;
        if (existingNoteIds.has(note.id)) {
          skippedNotes++;
          continue;
        }
        await putNote(note);
        existingNoteIds.add(note.id);
        addedNotes++;
      }
    } else {
      var predecodedBlobs = new Map();
      for (var preIdx = 0; preIdx < photos.length; preIdx++) {
        var prePhoto = photos[preIdx];
        if (!prePhoto || !prePhoto.id) continue;
        predecodedBlobs.set(prePhoto.id, extractBlobs(prePhoto.id));
      }

      await clearAll();

      if (data.trip) {
        await saveTrip(data.trip);
      }
      if (data.stopOverrides && typeof data.stopOverrides === 'object') {
        await saveStopOverrides(data.stopOverrides);
      }
      if (data.cameraClockOffsets && typeof data.cameraClockOffsets === 'object') {
        await saveCameraClockOffsets(data.cameraClockOffsets);
      }

      for (var ri = 0; ri < photos.length; ri++) {
        var rPhoto = photos[ri];
        if (!rPhoto || !rPhoto.id) continue;
        await putPhoto(rPhoto, predecodedBlobs.get(rPhoto.id) || null);
        addedPhotos++;
      }

      for (var rn = 0; rn < notes.length; rn++) {
        var rNote = notes[rn];
        if (!rNote || !rNote.id) continue;
        await putNote(rNote);
        addedNotes++;
      }
    }

    var result = await loadAll();
    result._mergeStats = {
      mode: mode,
      addedPhotos: addedPhotos,
      skippedPhotos: skippedPhotos,
      addedNotes: addedNotes,
      skippedNotes: skippedNotes
    };
    return result;
  }

  async function tryLoadStaticSharedTrip(options) {
    var opts = options || {};
    var fetchFn = opts.fetchFn || root.fetch;
    if (typeof fetchFn !== 'function') return null;

    if (!opts.force && root.location && typeof root.location.search === 'string') {
      var params = new URLSearchParams(root.location.search);
      if (params.get('mode') !== 'readonly') {
        return null;
      }
    }

    var url = opts.url || 'data/shared-trip.json';
    try {
      var res = await fetchFn(url, { cache: 'no-store' });
      if (!res || !res.ok) return null;
      var json = await res.json();
      if (!json || typeof json !== 'object') return null;
      return json;
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[ViajeStorage] Error cargando viaje compartido estático (' + url + '):', err && err.message ? err.message : err);
      }
      return null;
    }
  }

  var api = {
    DB_NAME: DB_NAME,
    DB_VERSION: DB_VERSION,
    open: open,
    loadAll: loadAll,
    saveTrip: saveTrip,
    saveStopOverrides: saveStopOverrides,
    saveCameraClockOffsets: saveCameraClockOffsets,
    putPhoto: putPhoto,
    updatePhoto: updatePhoto,
    deletePhoto: deletePhoto,
    deletePhotoBlobs: deletePhotoBlobs,
    getPhotoBlobs: getPhotoBlobs,
    putNote: putNote,
    deleteNote: deleteNote,
    getGeocode: getGeocode,
    setGeocode: setGeocode,
    clearAll: clearAll,
    seedSampleTrip: seedSampleTrip,
    blobToDataUrl: blobToDataUrl,
    dataUrlToBlob: dataUrlToBlob,
    exportBackupBundle: exportBackupBundle,
    importBackupBundle: importBackupBundle,
    tryLoadStaticSharedTrip: tryLoadStaticSharedTrip
  };

  root.ViajeStorage = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

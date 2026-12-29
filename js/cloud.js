/* ==========================================================================
   Viaje Europa · Optional Supabase JS v2 Cloud Sync, Inbox Upload & Worker Trigger
   Global API: globalThis.ViajeCloud
   Aligned 100% with supabase/schema.sql (viaje_* isolated schema).
   Dependencies (optional/global): supabase (v2 UMD), ViajeEngine
   ========================================================================== */

(function (root) {
  'use strict';

  var CONFIG_KEY = 'viaje_europa_supabase_cfg';
  var WORKER_CONFIG_KEY = 'viaje_europa_gh_worker_cfg';
  var DEFAULT_BUCKET = 'trip-photos';

  var TABLES = {
    TRIPS: 'viaje_trips',
    PHOTOS: 'viaje_photos',
    NOTES: 'viaje_notes'
  };

  var DEFAULT_WORKER_CFG = {
    owner: 'hibonjuru',
    repo: 'Viaje-Europa',
    workflow: 'process-inbox.yml',
    ref: 'main'
  };

  var MANUAL_LOCK_LOCATION_FIELDS = [
    'lat',
    'lng',
    'city',
    'placeName',
    'subPlace',
    'region',
    'country',
    'countryCode',
    'code',
    'flag',
    'placeLabel',
    'locationSource',
    'locationConfirmed',
    'manualLock',
    'rangeId'
  ];

  var client = null;
  var initError = null;

  function userError(message) {
    var error = new Error(message);
    error.userFacing = true;
    return error;
  }

  function readJSON(key, fallback) {
    try {
      if (!root.localStorage) return fallback;
      var raw = root.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      if (!root.localStorage) return false;
      root.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function removeStorageKey(key) {
    try {
      if (root.localStorage) {
        root.localStorage.removeItem(key);
      }
    } catch (_err) {
      /* noop */
    }
  }

  function isValidConfig(cfg) {
    if (!cfg || !cfg.url || !cfg.anonKey) return false;
    var url = String(cfg.url).trim();
    if (!/^https:\/\/[a-z0-9.-]+/i.test(url)) return false;
    return String(cfg.anonKey).trim().length >= 16;
  }

  function getConfig() {
    var base = root.VIAJE_CLOUD_CONFIG || {};
    var stored = readJSON(CONFIG_KEY, null) || {};
    var cfg = {
      url: String(stored.url || base.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(stored.anonKey || base.anonKey || '').trim(),
      bucket: String(stored.bucket || base.bucket || DEFAULT_BUCKET).trim() || DEFAULT_BUCKET
    };
    return isValidConfig(cfg) ? cfg : null;
  }

  function isConfigured() {
    return getConfig() !== null;
  }

  function saveConfig(configOrUrl, anonKeyArg, bucketArg) {
    var rawCfg = typeof configOrUrl === 'object' && configOrUrl !== null
      ? configOrUrl
      : { url: configOrUrl, anonKey: anonKeyArg, bucket: bucketArg };

    var cfg = {
      url: String(rawCfg.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(rawCfg.anonKey || '').trim(),
      bucket: String(rawCfg.bucket || DEFAULT_BUCKET).trim() || DEFAULT_BUCKET
    };

    if (!isValidConfig(cfg)) {
      throw userError('Revisa la URL de Supabase (https://...) y la anon public key.');
    }
    if (!writeJSON(CONFIG_KEY, cfg)) {
      throw userError('No se pudo guardar la configuración de Supabase en localStorage.');
    }
    client = null;
    initError = null;
    return cfg;
  }

  function clearConfig() {
    removeStorageKey(CONFIG_KEY);
    client = null;
    initError = null;
  }

  function getWorkerConfig() {
    var stored = readJSON(WORKER_CONFIG_KEY, null) || {};
    return {
      owner: String(stored.owner || DEFAULT_WORKER_CFG.owner).trim() || DEFAULT_WORKER_CFG.owner,
      repo: String(stored.repo || DEFAULT_WORKER_CFG.repo).trim() || DEFAULT_WORKER_CFG.repo,
      workflow: String(stored.workflow || DEFAULT_WORKER_CFG.workflow).trim() || DEFAULT_WORKER_CFG.workflow,
      token: String(stored.token || '').trim(),
      ref: String(stored.ref || DEFAULT_WORKER_CFG.ref).trim() || DEFAULT_WORKER_CFG.ref
    };
  }

  function saveWorkerConfig(rawCfg) {
    var input = rawCfg && typeof rawCfg === 'object' ? rawCfg : {};
    var cfg = {
      owner: String(input.owner || DEFAULT_WORKER_CFG.owner).trim() || DEFAULT_WORKER_CFG.owner,
      repo: String(input.repo || DEFAULT_WORKER_CFG.repo).trim() || DEFAULT_WORKER_CFG.repo,
      workflow: String(input.workflow || DEFAULT_WORKER_CFG.workflow).trim() || DEFAULT_WORKER_CFG.workflow,
      token: String(input.token || '').trim(),
      ref: String(input.ref || DEFAULT_WORKER_CFG.ref).trim() || DEFAULT_WORKER_CFG.ref
    };

    if (!cfg.owner || !cfg.repo || !cfg.workflow) {
      throw userError('Revisa owner, repo y nombre de workflow de GitHub Actions.');
    }
    if (!cfg.token) {
      throw userError('Ingresa un Personal Access Token (PAT) de GitHub con permiso Actions.');
    }
    if (!writeJSON(WORKER_CONFIG_KEY, cfg)) {
      throw userError('No se pudo guardar la configuración del worker de GitHub en localStorage.');
    }
    return cfg;
  }

  function clearWorkerConfig() {
    removeStorageKey(WORKER_CONFIG_KEY);
  }

  function initClient() {
    var cfg = getConfig();
    if (!cfg) {
      client = null;
      initError = null;
      return null;
    }

    var supa = root.supabase;
    if (!supa || typeof supa.createClient !== 'function') {
      client = null;
      initError = 'No se cargó el SDK de Supabase (supabase.createClient no disponible).';
      throw userError(initError);
    }

    try {
      client = supa.createClient(cfg.url, cfg.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      });
      initError = null;
      return client;
    } catch (err) {
      client = null;
      initError = err && err.message ? err.message : 'La configuración de Supabase no es válida.';
      throw userError(initError);
    }
  }

  function requireClient() {
    if (!client) {
      initClient();
    }
    if (!client) {
      throw userError('Supabase no está configurado todavía.');
    }
    return client;
  }

  async function signIn(email, password) {
    var sb = requireClient();
    var cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password) {
      throw userError('Ingresa tu correo y contraseña.');
    }
    var res = await sb.auth.signInWithPassword({
      email: cleanEmail,
      password: String(password)
    });
    if (res.error) throw res.error;
    return res.data;
  }

  async function signUp(email, password) {
    var sb = requireClient();
    var cleanEmail = String(email || '').trim();
    if (!cleanEmail || !password || String(password).length < 6) {
      throw userError('Ingresa un correo válido y una contraseña de al menos 6 caracteres.');
    }
    var res = await sb.auth.signUp({
      email: cleanEmail,
      password: String(password)
    });
    if (res.error) throw res.error;
    return res.data;
  }

  async function signOut() {
    if (!client) return;
    var res = await client.auth.signOut();
    if (res && res.error) throw res.error;
  }

  async function getSession() {
    if (!client) {
      if (!isConfigured()) return null;
      try {
        initClient();
      } catch (_err) {
        return null;
      }
    }
    if (!client) return null;
    var res = await client.auth.getSession();
    if (res.error) throw res.error;
    var session = res.data && res.data.session;
    if (!session || !session.user) return null;
    return {
      user: session.user,
      userId: session.user.id,
      email: session.user.email || '',
      accessToken: session.access_token || null,
      session: session
    };
  }

  function parseTimeMs(iso) {
    if (!iso) return 0;
    var ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  }

  function generateShareToken() {
    var chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var len = 22;
    var out = '';
    if (root.crypto && typeof root.crypto.getRandomValues === 'function') {
      var arr = new Uint8Array(len);
      root.crypto.getRandomValues(arr);
      for (var i = 0; i < len; i++) {
        out += chars[arr[i] % chars.length];
      }
      return out;
    }
    for (var j = 0; j < len; j++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function buildShareUrl(shareToken) {
    if (root.location && root.location.href) {
      try {
        var u = new URL(root.location.href);
        u.search = '';
        u.hash = '';
        u.searchParams.set('share', shareToken);
        return u.toString();
      } catch (_err) {
        /* fallback */
      }
    }
    return '?share=' + encodeURIComponent(shareToken);
  }

  function packTripSettings(trip) {
    var copy = trip && typeof trip === 'object' ? Object.assign({}, trip) : {};
    delete copy.geminiApiKey;
    delete copy.apiKey;
    delete copy.editKey;
    delete copy.userId;
    delete copy.email;
    return copy;
  }

  function unpackTripRow(row) {
    if (!row) return null;
    var base = row.settings && typeof row.settings === 'object' ? Object.assign({}, row.settings) : {};
    base.id = row.id || base.id;
    base.title = row.title || base.title || 'Viaje a Europa';
    base.subtitle = row.subtitle !== undefined && row.subtitle !== null ? row.subtitle : (base.subtitle || '');
    base.isPublic = Boolean(row.is_public);
    base.shareToken = row.share_token || base.shareToken || null;
    base.updatedAt = row.updated_at || base.updatedAt || new Date().toISOString();
    return base;
  }

  function unpackPhotoRow(row) {
    if (!row) return null;
    var base = row.data && typeof row.data === 'object' ? Object.assign({}, row.data) : {};
    base.id = row.id || base.id;
    base.tripId = row.trip_id || base.tripId || null;
    base.thumbPath = row.thumb_path || base.thumbPath || null;
    base.fullPath = row.full_path || base.fullPath || null;
    base.updatedAt = row.updated_at || base.updatedAt || new Date().toISOString();
    base.deletedAt = row.deleted_at || base.deletedAt || null;
    return base;
  }

  function unpackNoteRow(row) {
    if (!row) return null;
    var base = row.data && typeof row.data === 'object' ? Object.assign({}, row.data) : {};
    base.id = row.id || base.id;
    base.tripId = row.trip_id || base.tripId || null;
    base.isPrivate = Boolean(base.isPrivate || base.private);
    base.updatedAt = row.updated_at || base.updatedAt || new Date().toISOString();
    base.deletedAt = row.deleted_at || base.deletedAt || null;
    return base;
  }

  function preserveManualLockLocation(localPhoto, remotePhoto) {
    if (!localPhoto || localPhoto.manualLock !== true || !remotePhoto || remotePhoto.manualLock === true) {
      return remotePhoto;
    }
    var merged = Object.assign({}, remotePhoto);
    for (var i = 0; i < MANUAL_LOCK_LOCATION_FIELDS.length; i++) {
      var field = MANUAL_LOCK_LOCATION_FIELDS[i];
      if (Object.prototype.hasOwnProperty.call(localPhoto, field) && localPhoto[field] !== undefined) {
        merged[field] = localPhoto[field];
      } else {
        delete merged[field];
      }
    }
    merged.manualLock = true;
    return merged;
  }

  function detectImageExt(blob, fallbackExt) {
    var mime = blob && blob.type ? String(blob.type).toLowerCase() : '';
    if (mime.indexOf('webp') !== -1) return 'webp';
    if (mime.indexOf('png') !== -1) return 'png';
    if (mime.indexOf('avif') !== -1) return 'avif';
    if (mime.indexOf('jpeg') !== -1 || mime.indexOf('jpg') !== -1) return 'jpg';
    return fallbackExt || 'jpg';
  }

  function resolveUploadPath(userId, photoId, kind, existingPath, blob) {
    if (existingPath && /\.webp$/i.test(existingPath)) {
      return existingPath;
    }
    var ext = detectImageExt(blob, 'jpg');
    return userId + '/' + photoId + '_' + kind + '.' + ext;
  }

  async function uploadBlobIfPresent(sb, bucket, path, blob) {
    if (!blob) return false;
    var contentType = blob && blob.type
      ? String(blob.type)
      : (/\.webp$/i.test(path) ? 'image/webp' : 'image/jpeg');
    var res = await sb.storage.from(bucket).upload(path, blob, {
      upsert: true,
      contentType: contentType
    });
    if (res && res.error) throw res.error;
    return true;
  }

  async function downloadBlobSafe(sb, bucket, path) {
    if (!path) return null;
    try {
      var res = await sb.storage.from(bucket).download(path);
      if (res && !res.error && res.data) {
        return res.data;
      }
    } catch (_err) {
      /* ignore missing blob */
    }
    return null;
  }

  async function runWithConcurrency(items, concurrency, workerFn) {
    var list = Array.isArray(items) ? items : [];
    var limit = Math.max(1, Number(concurrency) || 3);
    var results = new Array(list.length);
    var cursor = 0;

    async function next() {
      while (cursor < list.length) {
        var idx = cursor++;
        results[idx] = await workerFn(list[idx], idx);
      }
    }

    var runners = [];
    var runnerCount = Math.min(limit, list.length);
    for (var i = 0; i < runnerCount; i++) {
      runners.push(next());
    }
    await Promise.all(runners);
    return results;
  }

  /**
   * Bidirectional sync between IndexedDB (storageApi) and Supabase Postgres + Storage.
   * Options:
   * - skipFullDownload (boolean, default true): when true, pulls only thumbBlob for remote photos;
   *   fullBlob is fetched lazily via downloadPhotoFullBlob(photo). Set explicitly to false to pull both.
   * - onProgress({ phase, message, done, total })
   */
  async function syncBidirectional(storageApi, opts) {
    if (!storageApi) {
      throw new TypeError('storageApi is required for syncBidirectional.');
    }
    var options = opts || {};
    var skipFullDownload = options.skipFullDownload !== false;
    var onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;

    function emitProgress(phase, message, done, total) {
      if (!onProgress) return;
      try {
        onProgress({
          phase: phase,
          message: message,
          done: Number.isFinite(done) ? done : 0,
          total: Number.isFinite(total) ? total : 0
        });
      } catch (_err) {
        /* ignore progress listener errors */
      }
    }

    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para sincronizar con la nube.');
    }

    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    var userId = sess.userId;

    emitProgress('init', 'Leyendo estado local...', 0, 1);
    var localState = await storageApi.loadAll();

    var stats = {
      ok: true,
      syncedAt: new Date().toISOString(),
      pushed: { trips: 0, photos: 0, blobs: 0, notes: 0 },
      pulled: { trips: 0, photos: 0, blobs: 0, notes: 0 }
    };

    // 1. Sync Trip (+ stop_overrides & camera_clock_offsets)
    emitProgress('trip', 'Sincronizando viaje y ajustes...', 0, 1);
    var localTrip = localState.trip;
    var remoteTripsRes = await sb
      .from(TABLES.TRIPS)
      .select('*')
      .eq('owner_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (remoteTripsRes.error) throw remoteTripsRes.error;
    var remoteTripRow = remoteTripsRes.data && remoteTripsRes.data[0] ? remoteTripsRes.data[0] : null;
    var activeTripId = (localTrip && localTrip.id) || (remoteTripRow && remoteTripRow.id) || null;

    if (localTrip && (!remoteTripRow || parseTimeMs(localTrip.updatedAt) >= parseTimeMs(remoteTripRow.updated_at))) {
      var tripUpsert = {
        id: localTrip.id,
        owner_id: userId,
        title: localTrip.title || 'Viaje a Europa',
        subtitle: localTrip.subtitle || '',
        settings: packTripSettings(localTrip),
        stop_overrides: localState.stopOverrides || {},
        camera_clock_offsets: localState.cameraClockOffsets || {},
        is_public: Boolean(localTrip.isPublic),
        share_token: localTrip.shareToken || null,
        updated_at: localTrip.updatedAt || new Date().toISOString()
      };
      var tUpRes = await sb.from(TABLES.TRIPS).upsert(tripUpsert, { onConflict: 'id' });
      if (tUpRes.error) throw tUpRes.error;
      stats.pushed.trips++;
      activeTripId = localTrip.id;
    } else if (remoteTripRow && (!localTrip || parseTimeMs(remoteTripRow.updated_at) > parseTimeMs(localTrip.updatedAt))) {
      var unpackedTrip = unpackTripRow(remoteTripRow);
      await storageApi.saveTrip(unpackedTrip);
      if (remoteTripRow.stop_overrides && typeof remoteTripRow.stop_overrides === 'object') {
        await storageApi.saveStopOverrides(remoteTripRow.stop_overrides);
      }
      if (
        remoteTripRow.camera_clock_offsets &&
        typeof remoteTripRow.camera_clock_offsets === 'object' &&
        typeof storageApi.saveCameraClockOffsets === 'function'
      ) {
        await storageApi.saveCameraClockOffsets(remoteTripRow.camera_clock_offsets);
      }
      localTrip = unpackedTrip;
      activeTripId = unpackedTrip.id;
      stats.pulled.trips++;
    }
    emitProgress('trip', 'Viaje sincronizado', 1, 1);

    // 2. Sync Photos & Blobs
    var remotePhotosQuery = sb.from(TABLES.PHOTOS).select('*').eq('owner_id', userId);
    if (activeTripId) {
      remotePhotosQuery = remotePhotosQuery.eq('trip_id', activeTripId);
    }
    var remotePhotosRes = await remotePhotosQuery;
    if (remotePhotosRes.error) throw remotePhotosRes.error;
    var remotePhotoRows = Array.isArray(remotePhotosRes.data) ? remotePhotosRes.data : [];

    var remotePhotoMap = new Map();
    for (var rpIdx = 0; rpIdx < remotePhotoRows.length; rpIdx++) {
      var rRow = remotePhotoRows[rpIdx];
      remotePhotoMap.set(rRow.id, rRow);
    }

    var localPhotos = Array.isArray(localState.photos) ? localState.photos : [];
    var localPhotoMap = new Map();
    for (var lpIdx = 0; lpIdx < localPhotos.length; lpIdx++) {
      var lPhoto = localPhotos[lpIdx];
      localPhotoMap.set(lPhoto.id, lPhoto);
    }

    // Push local photos newer than remote (or absent remotely)
    var photosToPush = [];
    for (var i = 0; i < localPhotos.length; i++) {
      var candidate = localPhotos[i];
      if (!candidate || !candidate.id) continue;
      var remRow = remotePhotoMap.get(candidate.id);
      var localTs = parseTimeMs(candidate.updatedAt);
      var remoteTs = remRow ? parseTimeMs(remRow.updated_at) : 0;
      if (!remRow || localTs > remoteTs) {
        photosToPush.push({ photo: candidate, remoteRow: remRow });
      }
    }

    for (var pi = 0; pi < photosToPush.length; pi++) {
      var pushEntry = photosToPush[pi];
      var photo = pushEntry.photo;
      var remoteRow = pushEntry.remoteRow;
      emitProgress('push_photos', 'Subiendo fotos (' + (pi + 1) + '/' + photosToPush.length + ')...', pi, photosToPush.length);

      var isDeleted = Boolean(photo.deletedAt);
      var thumbPath = photo.thumbPath || (remoteRow && remoteRow.thumb_path) || null;
      var fullPath = photo.fullPath || (remoteRow && remoteRow.full_path) || null;

      if (!isDeleted) {
        var blobs = await storageApi.getPhotoBlobs(photo.id);
        if (blobs && blobs.thumbBlob) {
          thumbPath = resolveUploadPath(userId, photo.id, 'thumb', photo.thumbPath, blobs.thumbBlob);
          await uploadBlobIfPresent(sb, bucket, thumbPath, blobs.thumbBlob);
          stats.pushed.blobs++;
        }
        if (blobs && blobs.fullBlob) {
          fullPath = resolveUploadPath(userId, photo.id, 'full', photo.fullPath, blobs.fullBlob);
          await uploadBlobIfPresent(sb, bucket, fullPath, blobs.fullBlob);
          stats.pushed.blobs++;
        }
      }

      var cleanData = Object.assign({}, photo, {
        tripId: photo.tripId || activeTripId,
        thumbPath: thumbPath,
        fullPath: fullPath,
        deletedAt: photo.deletedAt || null
      });
      var photoUpsert = {
        id: photo.id,
        owner_id: userId,
        trip_id: photo.tripId || activeTripId,
        data: cleanData,
        thumb_path: thumbPath,
        full_path: fullPath,
        updated_at: photo.updatedAt || new Date().toISOString(),
        deleted_at: photo.deletedAt || null
      };
      var pUpRes = await sb.from(TABLES.PHOTOS).upsert(photoUpsert, { onConflict: 'id' });
      if (pUpRes.error) throw pUpRes.error;
      stats.pushed.photos++;
      emitProgress('push_photos', 'Subiendo fotos (' + (pi + 1) + '/' + photosToPush.length + ')...', pi + 1, photosToPush.length);
    }

    // Pull remote photos newer than local, or backfill missing blobs locally
    for (var j = 0; j < remotePhotoRows.length; j++) {
      var rPhotoRow = remotePhotoRows[j];
      emitProgress('pull_photos', 'Descargando fotos (' + (j + 1) + '/' + remotePhotoRows.length + ')...', j, remotePhotoRows.length);

      var existingLocal = localPhotoMap.get(rPhotoRow.id);
      var rTs = parseTimeMs(rPhotoRow.updated_at);
      var lTs = existingLocal ? parseTimeMs(existingLocal.updatedAt) : 0;
      var remoteIsNewer = !existingLocal || rTs > lTs;
      var remoteDeleted = Boolean(rPhotoRow.deleted_at);

      if (remoteDeleted) {
        if (remoteIsNewer) {
          var deletedPhoto = unpackPhotoRow(rPhotoRow);
          deletedPhoto = preserveManualLockLocation(existingLocal, deletedPhoto);
          await storageApi.putPhoto(deletedPhoto, null);
          stats.pulled.photos++;
        }
        continue;
      }

      var localBlobs = existingLocal ? await storageApi.getPhotoBlobs(rPhotoRow.id) : null;
      var missingThumb = !(localBlobs && localBlobs.thumbBlob);
      var missingFull = !(localBlobs && localBlobs.fullBlob);
      var needsThumbDownload = Boolean(missingThumb && rPhotoRow.thumb_path);
      var needsFullDownload = Boolean(!skipFullDownload && missingFull && rPhotoRow.full_path);

      if (remoteIsNewer || needsThumbDownload || needsFullDownload) {
        var unpackedPhoto = unpackPhotoRow(rPhotoRow);
        unpackedPhoto = preserveManualLockLocation(existingLocal, unpackedPhoto);

        var downloadedThumb = needsThumbDownload
          ? await downloadBlobSafe(sb, bucket, rPhotoRow.thumb_path)
          : (localBlobs ? localBlobs.thumbBlob : null);
        var downloadedFull = needsFullDownload
          ? await downloadBlobSafe(sb, bucket, rPhotoRow.full_path)
          : (localBlobs ? localBlobs.fullBlob : null);

        if (downloadedThumb && needsThumbDownload) stats.pulled.blobs++;
        if (downloadedFull && needsFullDownload) stats.pulled.blobs++;

        var photoToStore = remoteIsNewer ? unpackedPhoto : existingLocal;
        var blobPayload = (downloadedThumb || downloadedFull)
          ? {
              thumbBlob: downloadedThumb || null,
              fullBlob: downloadedFull || null
            }
          : null;

        await storageApi.putPhoto(photoToStore, blobPayload);
        if (remoteIsNewer) {
          stats.pulled.photos++;
        }
      }
      emitProgress('pull_photos', 'Descargando fotos (' + (j + 1) + '/' + remotePhotoRows.length + ')...', j + 1, remotePhotoRows.length);
    }

    // 3. Sync Notes
    var remoteNotesQuery = sb.from(TABLES.NOTES).select('*').eq('owner_id', userId);
    if (activeTripId) {
      remoteNotesQuery = remoteNotesQuery.eq('trip_id', activeTripId);
    }
    var remoteNotesRes = await remoteNotesQuery;
    if (remoteNotesRes.error) throw remoteNotesRes.error;
    var remoteNoteRows = Array.isArray(remoteNotesRes.data) ? remoteNotesRes.data : [];

    var remoteNoteMap = new Map();
    for (var rnIdx = 0; rnIdx < remoteNoteRows.length; rnIdx++) {
      remoteNoteMap.set(remoteNoteRows[rnIdx].id, remoteNoteRows[rnIdx]);
    }

    var localNotes = Array.isArray(localState.notes) ? localState.notes : [];
    var localNoteMap = new Map();
    for (var lnIdx = 0; lnIdx < localNotes.length; lnIdx++) {
      localNoteMap.set(localNotes[lnIdx].id, localNotes[lnIdx]);
    }

    var totalNotesWork = localNotes.length + remoteNoteRows.length;
    var notesDone = 0;
    if (totalNotesWork > 0) {
      emitProgress('notes', 'Sincronizando notas...', 0, totalNotesWork);
    }

    for (var ni = 0; ni < localNotes.length; ni++) {
      var note = localNotes[ni];
      notesDone++;
      if (!note || !note.id) continue;
      var remNote = remoteNoteMap.get(note.id);
      if (!remNote || parseTimeMs(note.updatedAt) > parseTimeMs(remNote.updated_at)) {
        var noteData = Object.assign({}, note, {
          tripId: note.tripId || activeTripId,
          deletedAt: note.deletedAt || null
        });
        var noteUpsert = {
          id: note.id,
          owner_id: userId,
          trip_id: note.tripId || activeTripId,
          data: noteData,
          updated_at: note.updatedAt || new Date().toISOString(),
          deleted_at: note.deletedAt || null
        };
        var nUpRes = await sb.from(TABLES.NOTES).upsert(noteUpsert, { onConflict: 'id' });
        if (nUpRes.error) throw nUpRes.error;
        stats.pushed.notes++;
      }
      emitProgress('notes', 'Sincronizando notas...', notesDone, totalNotesWork);
    }

    for (var nj = 0; nj < remoteNoteRows.length; nj++) {
      var rNoteRow = remoteNoteRows[nj];
      notesDone++;
      var lNote = localNoteMap.get(rNoteRow.id);
      if (!lNote || parseTimeMs(rNoteRow.updated_at) > parseTimeMs(lNote.updatedAt)) {
        await storageApi.putNote(unpackNoteRow(rNoteRow));
        stats.pulled.notes++;
      }
      emitProgress('notes', 'Sincronizando notas...', notesDone, totalNotesWork);
    }

    emitProgress('done', 'Sincronización completada', 1, 1);
    return stats;
  }

  /**
   * Downloads a photo's full-resolution Blob from Supabase Storage (works for both owner and public shared trips via RLS).
   */
  async function downloadPhotoFullBlob(photo) {
    var path = typeof photo === 'string'
      ? photo
      : (photo && (photo.fullPath || photo.full_path));
    if (!path) return null;
    var sb = requireClient();
    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    return downloadBlobSafe(sb, bucket, path);
  }

  /**
   * Downloads a photo's thumbnail Blob from Supabase Storage (fallback for lazy thumb loading).
   */
  async function downloadPhotoThumbBlob(photo) {
    var path = typeof photo === 'string'
      ? photo
      : (photo && (photo.thumbPath || photo.thumb_path));
    if (!path) return null;
    var sb = requireClient();
    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    return downloadBlobSafe(sb, bucket, path);
  }

  /**
   * Generates a browser-cacheable signed URL for a Storage object path (defaults to 6 hours).
   */
  async function createSignedUrlForPath(path, expiresIn) {
    var cleanPath = String(path || '').trim();
    if (!cleanPath) return null;
    var ttl = Number(expiresIn) > 0 ? Number(expiresIn) : 21600;
    try {
      var sb = requireClient();
      var cfg = getConfig();
      var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
      var storageBucket = sb.storage.from(bucket);
      if (!storageBucket || typeof storageBucket.createSignedUrl !== 'function') {
        return null;
      }
      var res = await storageBucket.createSignedUrl(cleanPath, ttl);
      if (res && !res.error && res.data) {
        return res.data.signedUrl || res.data.signedURL || null;
      }
    } catch (_err) {
      /* non-blocking fallback */
    }
    return null;
  }

  function sanitizeInboxFileName(name, index) {
    var base = String(name || '').split(/[\\/]/).pop() || ('file_' + index);
    var cleaned = base
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!cleaned) cleaned = 'file_' + index;
    if (cleaned.length > 120) {
      var dot = cleaned.lastIndexOf('.');
      if (dot > 0 && cleaned.length - dot <= 12) {
        cleaned = cleaned.slice(0, 120 - (cleaned.length - dot)) + cleaned.slice(dot);
      } else {
        cleaned = cleaned.slice(0, 120);
      }
    }
    return cleaned;
  }

  /**
   * Uploads raw files untouched (no canvas/compression) to inbox/<userId>/<timestamp>_<index>_<safeName>.
   */
  async function uploadFilesToInbox(fileList, opts) {
    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para subir archivos al buzón.');
    }

    var options = opts || {};
    var concurrency = Math.max(1, Number(options.concurrency) || 3);
    var onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    var files = fileList ? Array.prototype.slice.call(fileList).filter(Boolean) : [];

    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    var userId = sess.userId;
    var batchTs = Date.now();

    var total = files.length;
    var done = 0;
    var uploaded = 0;
    var failed = 0;
    var paths = [];
    var errors = [];

    if (total === 0) {
      return { uploaded: 0, failed: 0, paths: [], errors: [] };
    }

    var indexed = files.map(function (file, idx) {
      return { file: file, idx: idx };
    });

    await runWithConcurrency(indexed, concurrency, async function (entry) {
      var file = entry.file;
      var idx = entry.idx;
      var rawName = (file && file.name) ? String(file.name) : ('archivo_' + idx);
      var safeName = sanitizeInboxFileName(rawName, idx);
      var path = 'inbox/' + userId + '/' + batchTs + '_' + idx + '_' + safeName;

      try {
        var res = await sb.storage.from(bucket).upload(path, file, {
          upsert: false,
          contentType: (file && file.type) || 'application/octet-stream'
        });
        if (res && res.error) {
          failed++;
          errors.push({ name: rawName, path: path, message: res.error.message || String(res.error) });
        } else {
          uploaded++;
          paths.push(path);
        }
      } catch (err) {
        failed++;
        errors.push({ name: rawName, path: path, message: err && err.message ? err.message : String(err) });
      } finally {
        done++;
        if (onProgress) {
          try {
            onProgress({
              done: done,
              total: total,
              currentName: rawName,
              uploaded: uploaded,
              failed: failed
            });
          } catch (_err) {
            /* ignore */
          }
        }
      }
    });

    return {
      uploaded: uploaded,
      failed: failed,
      paths: paths,
      errors: errors
    };
  }

  /**
   * Lists raw files waiting in inbox/<userId>/ (ignores .emptyFolderPlaceholder).
   */
  async function listInboxFiles() {
    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para consultar el buzón.');
    }

    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    var prefix = 'inbox/' + sess.userId;
    var out = [];
    var limit = 1000;
    var offset = 0;

    while (true) {
      var res = await sb.storage.from(bucket).list(prefix, {
        limit: limit,
        offset: offset,
        sortBy: { column: 'name', order: 'asc' }
      });
      if (res && res.error) throw res.error;
      var page = Array.isArray(res && res.data) ? res.data : [];
      for (var i = 0; i < page.length; i++) {
        var item = page[i];
        if (!item || !item.name || item.name === '.emptyFolderPlaceholder') continue;
        if (item.id === null && !item.metadata) continue;
        out.push({
          name: item.name,
          path: prefix + '/' + item.name,
          size: (item.metadata && typeof item.metadata.size === 'number')
            ? item.metadata.size
            : (typeof item.size === 'number' ? item.size : 0),
          createdAt: item.created_at || item.createdAt || null
        });
      }
      if (page.length < limit) break;
      offset += page.length;
    }

    return out;
  }

  async function countInboxFiles() {
    var files = await listInboxFiles();
    return files.length;
  }

  /**
   * Triggers GitHub Actions workflow_dispatch (BYOK PAT in localStorage) to process the inbox.
   */
  async function triggerInboxWorker(customCfg) {
    var base = getWorkerConfig();
    var override = customCfg && typeof customCfg === 'object' ? customCfg : {};
    var cfg = {
      owner: String(override.owner || base.owner || DEFAULT_WORKER_CFG.owner).trim(),
      repo: String(override.repo || base.repo || DEFAULT_WORKER_CFG.repo).trim(),
      workflow: String(override.workflow || base.workflow || DEFAULT_WORKER_CFG.workflow).trim(),
      token: String(override.token || base.token || '').trim(),
      ref: String(override.ref || base.ref || DEFAULT_WORKER_CFG.ref).trim() || DEFAULT_WORKER_CFG.ref
    };

    if (!cfg.owner || !cfg.repo || !cfg.workflow) {
      throw userError('Configura owner, repo y workflow de GitHub Actions antes de ejecutar.');
    }
    if (!cfg.token) {
      throw userError('Configura tu token (PAT) de GitHub Actions antes de ejecutar el worker.');
    }

    var fetchFn = root.fetch;
    if (typeof fetchFn !== 'function') {
      throw userError('fetch no está disponible en este entorno.');
    }

    var url = 'https://api.github.com/repos/' +
      encodeURIComponent(cfg.owner) + '/' +
      encodeURIComponent(cfg.repo) + '/actions/workflows/' +
      encodeURIComponent(cfg.workflow) + '/dispatches';

    var res;
    try {
      res = await fetchFn(url, {
        method: 'POST',
        headers: {
          'Accept': 'application/vnd.github+json',
          'Authorization': 'Bearer ' + cfg.token,
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28'
        },
        body: JSON.stringify({ ref: cfg.ref })
      });
    } catch (netErr) {
      throw userError('No se pudo conectar con la API de GitHub Actions: ' + (netErr && netErr.message ? netErr.message : String(netErr)));
    }

    if (!res.ok) {
      var errBody = null;
      try {
        errBody = await res.json();
      } catch (_e) {
        errBody = null;
      }
      var apiMsg = errBody && errBody.message ? String(errBody.message) : '';
      if (res.status === 401 || res.status === 403) {
        throw userError('Token de GitHub rechazado o sin permisos de Actions (workflow dispatch).' + (apiMsg ? ' (' + apiMsg + ')' : ''));
      }
      if (res.status === 404) {
        throw userError('No se encontró el repositorio o workflow "' + cfg.workflow + '" en ' + cfg.owner + '/' + cfg.repo + '.');
      }
      if (res.status === 422) {
        throw userError('GitHub rechazó la rama "' + cfg.ref + '" o los parámetros del workflow' + (apiMsg ? ': ' + apiMsg : '.'));
      }
      throw userError('GitHub Actions respondió HTTP ' + res.status + (apiMsg ? ': ' + apiMsg : ''));
    }

    return {
      ok: true,
      owner: cfg.owner,
      repo: cfg.repo,
      workflow: cfg.workflow,
      ref: cfg.ref,
      triggeredAt: new Date().toISOString()
    };
  }

  /**
   * Toggles public read-only sharing on Supabase for a trip and returns ?share=<token> URL.
   */
  async function togglePublicShare(trip, storageApi, makePublic) {
    if (!trip || !trip.id) {
      throw new TypeError('trip with id is required for togglePublicShare.');
    }
    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para compartir el viaje públicamente.');
    }

    var isPublic = Boolean(makePublic);
    var shareToken = trip.shareToken || generateShareToken();
    var updatedAt = new Date().toISOString();

    var updatedTrip = Object.assign({}, trip, {
      isPublic: isPublic,
      shareToken: shareToken,
      updatedAt: updatedAt
    });

    var upsertRow = {
      id: updatedTrip.id,
      owner_id: sess.userId,
      title: updatedTrip.title || 'Viaje a Europa',
      subtitle: updatedTrip.subtitle || '',
      settings: packTripSettings(updatedTrip),
      is_public: isPublic,
      share_token: shareToken,
      updated_at: updatedAt
    };

    if (storageApi && typeof storageApi.loadAll === 'function') {
      try {
        var curState = await storageApi.loadAll();
        if (curState) {
          upsertRow.stop_overrides = curState.stopOverrides || {};
          upsertRow.camera_clock_offsets = curState.cameraClockOffsets || {};
        }
      } catch (_err) {
        /* omit if unavailable */
      }
    }

    var res = await sb
      .from(TABLES.TRIPS)
      .upsert(upsertRow, { onConflict: 'id' });
    if (res.error) throw res.error;

    if (storageApi && typeof storageApi.saveTrip === 'function') {
      await storageApi.saveTrip(updatedTrip);
    }

    return {
      isPublic: isPublic,
      shareToken: shareToken,
      shareUrl: buildShareUrl(shareToken),
      trip: updatedTrip
    };
  }

  /**
   * Anonymous read-only fetch of a public trip + photos + notes
   * for ?share=<token> visitors.
   */
  async function loadSharedTripByToken(token, opts) {
    var cleanToken = String(token || '').trim();
    if (!cleanToken) {
      throw userError('Token de viaje compartido inválido.');
    }
    var options = opts || {};
    var expiresIn = Number(options.expiresIn) > 0 ? Number(options.expiresIn) : 21600;
    var sb = requireClient();
    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;

    var tripRes = await sb
      .from(TABLES.TRIPS)
      .select('*')
      .eq('share_token', cleanToken)
      .eq('is_public', true)
      .maybeSingle();

    if (tripRes.error) throw tripRes.error;
    if (!tripRes.data) {
      throw userError('Este viaje compartido no existe o ya no es público.');
    }

    var tripRow = tripRes.data;
    var trip = unpackTripRow(tripRow);
    var stopOverrides = tripRow.stop_overrides && typeof tripRow.stop_overrides === 'object'
      ? tripRow.stop_overrides
      : {};

    var photosRes = await sb
      .from(TABLES.PHOTOS)
      .select('*')
      .eq('trip_id', tripRow.id)
      .is('deleted_at', null);
    if (photosRes.error) throw photosRes.error;

    var notesRes = await sb
      .from(TABLES.NOTES)
      .select('*')
      .eq('trip_id', tripRow.id)
      .is('deleted_at', null);
    if (notesRes.error) throw notesRes.error;

    var photos = (Array.isArray(photosRes.data) ? photosRes.data : [])
      .map(unpackPhotoRow)
      .filter(function (p) { return p && !p.deletedAt; });

    photos.sort(function (a, b) {
      return parseTimeMs(a.takenAt) - parseTimeMs(b.takenAt);
    });

    var storageBucket = sb.storage.from(bucket);
    var uniqueThumbPaths = [];
    var seenThumbPaths = new Set();
    for (var pi = 0; pi < photos.length; pi++) {
      var thumbPath = photos[pi] && photos[pi].thumbPath;
      if (thumbPath && !seenThumbPaths.has(thumbPath)) {
        seenThumbPaths.add(thumbPath);
        uniqueThumbPaths.push(thumbPath);
      }
    }

    var signedUrlByPath = new Map();
    if (
      uniqueThumbPaths.length > 0 &&
      storageBucket &&
      typeof storageBucket.createSignedUrls === 'function'
    ) {
      var BATCH_SIZE = 100;
      for (var offset = 0; offset < uniqueThumbPaths.length; offset += BATCH_SIZE) {
        var chunk = uniqueThumbPaths.slice(offset, offset + BATCH_SIZE);
        try {
          var signedRes = await storageBucket.createSignedUrls(chunk, expiresIn);
          if (signedRes && !signedRes.error && Array.isArray(signedRes.data)) {
            for (var si = 0; si < signedRes.data.length; si++) {
              var item = signedRes.data[si];
              if (!item || item.error) continue;
              var signedUrl = item.signedUrl || item.signedURL || null;
              var itemPath = item.path || chunk[si] || null;
              if (signedUrl && itemPath) {
                signedUrlByPath.set(itemPath, signedUrl);
              }
            }
          }
        } catch (_signedErr) {
          /* non-blocking: leave thumbUrl = null so app.js lazy-loads visible thumbnails */
        }
      }
    }

    for (var pj = 0; pj < photos.length; pj++) {
      var ph = photos[pj];
      if (ph.thumbPath && signedUrlByPath.has(ph.thumbPath)) {
        ph.thumbUrl = signedUrlByPath.get(ph.thumbPath);
      } else if (ph.thumbPath) {
        ph.thumbUrl = null;
      }
    }

    var notes = (Array.isArray(notesRes.data) ? notesRes.data : [])
      .map(unpackNoteRow)
      .filter(function (n) {
        return n && !n.deletedAt && !n.isPrivate && !n.private;
      });

    var result = {
      trip: trip,
      stopOverrides: stopOverrides,
      photos: photos,
      notes: notes,
      readOnly: true
    };

    var engine = root.ViajeEngine;
    if (engine && typeof engine.sanitizeTripForReadOnly === 'function') {
      try {
        var sanitized = engine.sanitizeTripForReadOnly(result);
        if (sanitized && (sanitized.trip || sanitized.photos || sanitized.notes)) {
          result = Object.assign(result, sanitized, { readOnly: true });
        }
      } catch (_err) {
        /* keep already-sanitized result */
      }
    }

    return result;
  }

  var api = {
    TABLES: TABLES,
    CONFIG_KEY: CONFIG_KEY,
    WORKER_CONFIG_KEY: WORKER_CONFIG_KEY,
    DEFAULT_BUCKET: DEFAULT_BUCKET,
    isConfigured: isConfigured,
    getConfig: getConfig,
    saveConfig: saveConfig,
    clearConfig: clearConfig,
    getWorkerConfig: getWorkerConfig,
    saveWorkerConfig: saveWorkerConfig,
    clearWorkerConfig: clearWorkerConfig,
    triggerInboxWorker: triggerInboxWorker,
    initClient: initClient,
    getInitError: function () { return initError; },
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    getSession: getSession,
    syncBidirectional: syncBidirectional,
    downloadPhotoFullBlob: downloadPhotoFullBlob,
    downloadPhotoThumbBlob: downloadPhotoThumbBlob,
    createSignedUrlForPath: createSignedUrlForPath,
    uploadFilesToInbox: uploadFilesToInbox,
    listInboxFiles: listInboxFiles,
    countInboxFiles: countInboxFiles,
    togglePublicShare: togglePublicShare,
    loadSharedTripByToken: loadSharedTripByToken
  };

  root.ViajeCloud = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

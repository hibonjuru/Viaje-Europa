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
    NOTES: 'viaje_notes',
    STOP_LOCKS: 'viaje_stop_locks',
    UNLOCK_REQUESTS: 'viaje_unlock_requests'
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
      } catch (err) {
        console.warn('[ViajeCloud] initClient falló en getSession:', err && err.message ? err.message : err);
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

  function extractReturnedUpdatedAt(res, fallback) {
    if (!res || !res.data) return fallback;
    var row = Array.isArray(res.data) ? res.data[0] : res.data;
    if (row && typeof row.updated_at === 'string' && row.updated_at.trim()) {
      return row.updated_at;
    }
    return fallback;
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

  function unpackStopLockRow(row) {
    if (!row || typeof row !== 'object') return null;
    var rawLat = row.lat !== undefined && row.lat !== null && row.lat !== '' ? Number(row.lat) : null;
    var rawLng = row.lng !== undefined && row.lng !== null && row.lng !== '' ? Number(row.lng) : null;
    return {
      id: row.id || null,
      tripId: row.trip_id || row.tripId || null,
      shareToken: row.share_token || row.shareToken || null,
      stopKey: row.stop_key !== undefined ? row.stop_key : (row.stopKey !== undefined ? row.stopKey : null),
      placeNorm: row.place_norm || row.placeNorm || '',
      displayTitle: row.display_title || row.displayTitle || '',
      country: row.country !== undefined ? row.country : null,
      lat: Number.isFinite(rawLat) ? rawLat : null,
      lng: Number.isFinite(rawLng) ? rawLng : null,
      startAt: row.start_at !== undefined ? row.start_at : (row.startAt !== undefined ? row.startAt : null),
      clueText: row.clue_text !== undefined && row.clue_text !== null
        ? String(row.clue_text)
        : (row.clueText !== undefined && row.clueText !== null ? String(row.clueText) : ''),
      isLocked: row.is_locked !== undefined ? Boolean(row.is_locked) : Boolean(row.isLocked),
      unlockedAt: row.unlocked_at || row.unlockedAt || null,
      photoCount: Number.isFinite(Number(row.photo_count))
        ? Number(row.photo_count)
        : (Number.isFinite(Number(row.photoCount)) ? Number(row.photoCount) : 0),
      noteCount: Number.isFinite(Number(row.note_count))
        ? Number(row.note_count)
        : (Number.isFinite(Number(row.noteCount)) ? Number(row.noteCount) : 0),
      hasPendingRequest: row.has_pending_request !== undefined
        ? Boolean(row.has_pending_request)
        : Boolean(row.hasPendingRequest),
      lastRequestStatus: (row.last_request_status !== undefined && row.last_request_status !== null)
        ? String(row.last_request_status)
        : ((row.lastRequestStatus !== undefined && row.lastRequestStatus !== null) ? String(row.lastRequestStatus) : null),
      lastRequestReviewedAt: row.last_request_reviewed_at || row.lastRequestReviewedAt || null
    };
  }

  function unpackUnlockRequestRow(row, signedUrlByPath) {
    if (!row || typeof row !== 'object') return null;
    var photoPath = row.photo_path || row.photoPath || null;
    var photoUrl = null;
    if (photoPath && signedUrlByPath && signedUrlByPath.has(photoPath)) {
      photoUrl = signedUrlByPath.get(photoPath);
    } else if (row.photoUrl) {
      photoUrl = row.photoUrl;
    }
    return {
      id: row.id || null,
      lockId: row.lock_id || row.lockId || null,
      tripId: row.trip_id || row.tripId || null,
      ownerId: row.owner_id || row.ownerId || null,
      shareToken: row.share_token || row.shareToken || null,
      stopKey: row.stop_key !== undefined ? row.stop_key : (row.stopKey !== undefined ? row.stopKey : null),
      placeNorm: row.place_norm || row.placeNorm || '',
      message: row.message !== undefined && row.message !== null ? String(row.message) : '',
      photoPath: photoPath,
      photoUrl: photoUrl,
      mediaType: isVideoPathOrMime(photoPath, row.mimeType || row.mime_type) ? 'video' : 'image',
      status: row.status || 'pending',
      createdAt: row.created_at || row.createdAt || null,
      reviewedAt: row.reviewed_at || row.reviewedAt || null
    };
  }

  function isMissingRpcError(err) {
    if (!err) return false;
    var code = err.code ? String(err.code).toUpperCase() : '';
    var status = err.status !== undefined ? Number(err.status) : 0;
    var msg = err.message ? String(err.message) : String(err);
    return (
      code === 'PGRST202' ||
      code === '42883' ||
      status === 404 ||
      /does not exist|could not find the function|schema cache/i.test(msg)
    );
  }

  async function signStoragePathsBatch(sb, bucket, paths, expiresIn) {
    var signedUrlByPath = new Map();
    var uniquePaths = [];
    var seen = new Set();
    var list = Array.isArray(paths) ? paths : [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i] ? String(list[i]).trim() : '';
      if (p && !seen.has(p)) {
        seen.add(p);
        uniquePaths.push(p);
      }
    }
    var storageBucket = sb && sb.storage ? sb.storage.from(bucket) : null;
    if (
      uniquePaths.length === 0 ||
      !storageBucket ||
      typeof storageBucket.createSignedUrls !== 'function'
    ) {
      return signedUrlByPath;
    }
    var cfg = getConfig();
    var storageBase = cfg && cfg.url ? String(cfg.url).replace(/\/+$/, '') + '/storage/v1' : '';
    var ttl = Number(expiresIn) > 0 ? Number(expiresIn) : 21600;
    var BATCH_SIZE = 100;
    for (var offset = 0; offset < uniquePaths.length; offset += BATCH_SIZE) {
      var chunk = uniquePaths.slice(offset, offset + BATCH_SIZE);
      try {
        var signedRes = await storageBucket.createSignedUrls(chunk, ttl);
        if (signedRes && signedRes.error) {
          console.warn('[ViajeCloud] createSignedUrls devolvió error:', signedRes.error.message || signedRes.error);
        } else if (signedRes && Array.isArray(signedRes.data)) {
          var sameLength = signedRes.data.length === chunk.length;
          for (var si = 0; si < signedRes.data.length; si++) {
            var item = signedRes.data[si];
            if (!item || item.error) continue;
            var signedUrl = item.signedUrl || item.signedURL || null;
            if (signedUrl && typeof signedUrl === 'string' && signedUrl.charAt(0) === '/' && storageBase) {
              signedUrl = storageBase + signedUrl;
            }
            var itemPath = item.path || (sameLength ? chunk[si] : null) || null;
            if (signedUrl && itemPath) {
              signedUrlByPath.set(itemPath, signedUrl);
            }
          }
        }
      } catch (signedErr) {
        console.warn('[ViajeCloud] Error firmando lote de URLs:', signedErr && signedErr.message ? signedErr.message : signedErr);
      }
    }
    return signedUrlByPath;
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
    if (mime.indexOf('heic') !== -1) return 'heic';
    if (mime.indexOf('heif') !== -1) return 'heif';
    if (mime.indexOf('jpeg') !== -1 || mime.indexOf('jpg') !== -1) return 'jpg';
    var rawName = blob && blob.name ? String(blob.name).toLowerCase() : '';
    if (/\.webp$/.test(rawName)) return 'webp';
    if (/\.png$/.test(rawName)) return 'png';
    if (/\.avif$/.test(rawName)) return 'avif';
    if (/\.heic$/.test(rawName)) return 'heic';
    if (/\.heif$/.test(rawName)) return 'heif';
    if (/\.jpe?g$/.test(rawName)) return 'jpg';
    return fallbackExt || 'jpg';
  }

  var MAX_UNLOCK_MEDIA_BYTES = 50 * 1024 * 1024;

  function isVideoPathOrMime(pathOrName, mimeType) {
    var mime = mimeType ? String(mimeType).toLowerCase() : '';
    if (mime.indexOf('video/') === 0) return true;
    var raw = pathOrName ? String(pathOrName).toLowerCase().split('?')[0].split('#')[0] : '';
    return /\.(mp4|mov|webm|m4v)$/.test(raw);
  }

  function detectMediaExt(blob, fallbackExt) {
    var mime = blob && blob.type ? String(blob.type).toLowerCase() : '';
    if (mime.indexOf('video/mp4') !== -1) return 'mp4';
    if (mime.indexOf('video/quicktime') !== -1) return 'mov';
    if (mime.indexOf('video/webm') !== -1) return 'webm';
    if (mime.indexOf('video/x-m4v') !== -1 || mime.indexOf('video/m4v') !== -1) return 'm4v';
    var rawName = blob && blob.name ? String(blob.name).toLowerCase() : '';
    if (/\.mp4$/.test(rawName)) return 'mp4';
    if (/\.mov$/.test(rawName)) return 'mov';
    if (/\.webm$/.test(rawName)) return 'webm';
    if (/\.m4v$/.test(rawName)) return 'm4v';
    if (mime.indexOf('video/') === 0) return 'mp4';
    return detectImageExt(blob, fallbackExt || 'jpg');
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
      if (res && res.error) {
        console.warn('[ViajeCloud] Error descargando blob de Storage:', path, res.error.message || res.error);
      }
    } catch (err) {
      console.warn('[ViajeCloud] Excepción descargando blob de Storage:', path, err && err.message ? err.message : err);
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

    if (localTrip && (!remoteTripRow || parseTimeMs(localTrip.updatedAt) > parseTimeMs(remoteTripRow.updated_at))) {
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
      var tUpQuery = sb.from(TABLES.TRIPS).upsert(tripUpsert, { onConflict: 'id' });
      if (tUpQuery && typeof tUpQuery.select === 'function') {
        tUpQuery = tUpQuery.select('updated_at');
      }
      var tUpRes = await tUpQuery;
      if (tUpRes && tUpRes.error) throw tUpRes.error;
      var tripServerUpdatedAt = extractReturnedUpdatedAt(tUpRes, null);
      if (tripServerUpdatedAt && tripServerUpdatedAt !== localTrip.updatedAt) {
        localTrip.updatedAt = tripServerUpdatedAt;
        if (storageApi && typeof storageApi.saveTrip === 'function') {
          try {
            await storageApi.saveTrip(Object.assign({}, localTrip, { updatedAt: tripServerUpdatedAt }));
          } catch (_reconcileTripErr) {
            /* ignore local reconciliation failure on partial mocks */
          }
        }
      }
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
      var pUpQuery = sb.from(TABLES.PHOTOS).upsert(photoUpsert, { onConflict: 'id' });
      if (pUpQuery && typeof pUpQuery.select === 'function') {
        pUpQuery = pUpQuery.select('updated_at');
      }
      var pUpRes = await pUpQuery;
      if (pUpRes && pUpRes.error) throw pUpRes.error;
      var photoServerUpdatedAt = extractReturnedUpdatedAt(pUpRes, null);
      var needsLocalPhotoUpdate = false;
      if (thumbPath && thumbPath !== photo.thumbPath) {
        photo.thumbPath = thumbPath;
        needsLocalPhotoUpdate = true;
      }
      if (fullPath && fullPath !== photo.fullPath) {
        photo.fullPath = fullPath;
        needsLocalPhotoUpdate = true;
      }
      if (photoServerUpdatedAt && photoServerUpdatedAt !== photo.updatedAt) {
        photo.updatedAt = photoServerUpdatedAt;
        needsLocalPhotoUpdate = true;
      }
      if (needsLocalPhotoUpdate) {
        localPhotoMap.set(photo.id, photo);
        if (storageApi) {
          try {
            if (typeof storageApi.updatePhoto === 'function') {
              await storageApi.updatePhoto(photo);
            } else if (typeof storageApi.putPhoto === 'function') {
              await storageApi.putPhoto(photo, null);
            }
          } catch (reconcilePhotoErr) {
            console.warn('[ViajeCloud] No se pudo reconciliar foto local tras sync:', photo.id, reconcilePhotoErr);
          }
        }
      }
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
          if (typeof storageApi.deletePhotoBlobs === 'function') {
            await storageApi.deletePhotoBlobs(deletedPhoto.id);
          }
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
        var nUpQuery = sb.from(TABLES.NOTES).upsert(noteUpsert, { onConflict: 'id' });
        if (nUpQuery && typeof nUpQuery.select === 'function') {
          nUpQuery = nUpQuery.select('updated_at');
        }
        var nUpRes = await nUpQuery;
        if (nUpRes && nUpRes.error) throw nUpRes.error;
        var noteServerUpdatedAt = extractReturnedUpdatedAt(nUpRes, null);
        if (noteServerUpdatedAt && noteServerUpdatedAt !== note.updatedAt) {
          note.updatedAt = noteServerUpdatedAt;
          localNoteMap.set(note.id, note);
          if (storageApi && typeof storageApi.putNote === 'function') {
            try {
              await storageApi.putNote(note);
            } catch (_reconcileNoteErr) {
              /* ignore local reconciliation failure on partial mocks */
            }
          }
        }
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
   * Downloads any authorized object path (e.g. unlocks/<tripId>/...) using the active session.
   */
  async function downloadStoragePathBlob(path) {
    var cleanPath = String(path || '').trim();
    if (!cleanPath) return null;
    var sb = requireClient();
    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    return downloadBlobSafe(sb, bucket, cleanPath);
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
      if (res && res.error) {
        console.warn('[ViajeCloud] Error creando URL firmada:', cleanPath, res.error.message || res.error);
      }
    } catch (err) {
      console.warn('[ViajeCloud] Excepción creando URL firmada:', cleanPath, err && err.message ? err.message : err);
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
      } catch (err) {
        console.warn('[ViajeCloud] No se pudieron leer stopOverrides/cameraClockOffsets al compartir:', err && err.message ? err.message : err);
      }
    }

    var shareUpQuery = sb
      .from(TABLES.TRIPS)
      .upsert(upsertRow, { onConflict: 'id' });
    if (shareUpQuery && typeof shareUpQuery.select === 'function') {
      shareUpQuery = shareUpQuery.select('updated_at');
    }
    var res = await shareUpQuery;
    if (res && res.error) throw res.error;

    var shareServerUpdatedAt = extractReturnedUpdatedAt(res, null);
    if (shareServerUpdatedAt && shareServerUpdatedAt !== updatedTrip.updatedAt) {
      updatedTrip.updatedAt = shareServerUpdatedAt;
    }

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

  function finalizeSharedTripResult(trip, stopOverrides, photos, notes, stopLocks) {
    var result = {
      trip: trip,
      stopOverrides: stopOverrides,
      photos: photos,
      notes: notes,
      stopLocks: Array.isArray(stopLocks) ? stopLocks : [],
      readOnly: true
    };

    var engine = root.ViajeEngine;
    if (engine && typeof engine.sanitizeTripForReadOnly === 'function') {
      try {
        var sanitized = engine.sanitizeTripForReadOnly(result);
        if (sanitized && (sanitized.trip || sanitized.photos || sanitized.notes)) {
          result = Object.assign(result, sanitized, {
            stopLocks: Array.isArray(sanitized.stopLocks) ? sanitized.stopLocks : result.stopLocks,
            readOnly: true
          });
        }
      } catch (err) {
        console.warn('[ViajeCloud] Error en sanitizeTripForReadOnly:', err && err.message ? err.message : err);
      }
    }

    return result;
  }

  /**
   * Anonymous read-only fetch of a public trip + photos + notes + stopLocks
   * for ?share=<token> visitors (prefers server-side RPC, falls back to v23 direct select).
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

    var tripRow = null;
    var stopOverrides = {};
    var rawPhotoRows = null;
    var rawNoteRows = null;
    var stopLocks = [];
    var usedRpc = false;

    if (typeof sb.rpc === 'function') {
      var rpcRes = await sb.rpc('viaje_get_shared_trip', {
        p_share_token: cleanToken
      });
      if (!rpcRes.error) {
        var rpcData = rpcRes.data;
        if (!rpcData || !rpcData.trip) {
          throw userError('Este viaje compartido no existe o ya no es público.');
        }
        usedRpc = true;
        tripRow = rpcData.trip;
        stopOverrides = rpcData.stop_overrides && typeof rpcData.stop_overrides === 'object'
          ? rpcData.stop_overrides
          : (tripRow.stop_overrides && typeof tripRow.stop_overrides === 'object' ? tripRow.stop_overrides : {});
        rawPhotoRows = Array.isArray(rpcData.photos) ? rpcData.photos : [];
        rawNoteRows = Array.isArray(rpcData.notes) ? rpcData.notes : [];
        stopLocks = (Array.isArray(rpcData.stop_locks) ? rpcData.stop_locks : [])
          .map(unpackStopLockRow)
          .filter(Boolean);
      } else if (!isMissingRpcError(rpcRes.error)) {
        throw rpcRes.error;
      }
    }

    if (!usedRpc) {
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

      tripRow = tripRes.data;
      stopOverrides = tripRow.stop_overrides && typeof tripRow.stop_overrides === 'object'
        ? tripRow.stop_overrides
        : {};

      var photosRes = await sb
        .from(TABLES.PHOTOS)
        .select('*')
        .eq('trip_id', tripRow.id)
        .is('deleted_at', null);
      if (photosRes.error) throw photosRes.error;
      rawPhotoRows = Array.isArray(photosRes.data) ? photosRes.data : [];

      var notesRes = await sb
        .from(TABLES.NOTES)
        .select('*')
        .eq('trip_id', tripRow.id)
        .is('deleted_at', null);
      if (notesRes.error) throw notesRes.error;
      rawNoteRows = Array.isArray(notesRes.data) ? notesRes.data : [];
      stopLocks = [];
    }

    var trip = unpackTripRow(tripRow);

    var photos = (Array.isArray(rawPhotoRows) ? rawPhotoRows : [])
      .map(unpackPhotoRow)
      .filter(function (p) { return p && !p.deletedAt; });

    photos.sort(function (a, b) {
      return parseTimeMs(a.takenAt) - parseTimeMs(b.takenAt);
    });

    var thumbPaths = [];
    for (var pi = 0; pi < photos.length; pi++) {
      if (photos[pi] && photos[pi].thumbPath) {
        thumbPaths.push(photos[pi].thumbPath);
      }
    }
    var signedUrlByPath = await signStoragePathsBatch(sb, bucket, thumbPaths, expiresIn);

    for (var pj = 0; pj < photos.length; pj++) {
      var ph = photos[pj];
      if (ph.thumbPath && signedUrlByPath.has(ph.thumbPath)) {
        ph.thumbUrl = signedUrlByPath.get(ph.thumbPath);
      } else if (ph.thumbPath) {
        ph.thumbUrl = null;
      }
    }

    var notes = (Array.isArray(rawNoteRows) ? rawNoteRows : [])
      .map(unpackNoteRow)
      .filter(function (n) {
        return n && !n.deletedAt && !n.isPrivate && !n.private;
      });

    return finalizeSharedTripResult(trip, stopOverrides, photos, notes, stopLocks);
  }

  /**
   * Lists owner's stop locks for a trip (optionally scoped by shareToken).
   */
  async function loadOwnerStopLocks(tripId, shareToken) {
    var cleanTripId = String(tripId || '').trim();
    if (!cleanTripId) {
      throw new TypeError('tripId is required for loadOwnerStopLocks.');
    }
    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para consultar los candados.');
    }

    var query = sb
      .from(TABLES.STOP_LOCKS)
      .select('*')
      .eq('owner_id', sess.userId)
      .eq('trip_id', cleanTripId);

    var cleanShareToken = shareToken ? String(shareToken).trim() : '';
    if (cleanShareToken) {
      query = query.eq('share_token', cleanShareToken);
    }
    query = query.order('start_at', { ascending: true });

    var res = await query;
    if (res.error) throw res.error;
    return (Array.isArray(res.data) ? res.data : [])
      .map(unpackStopLockRow)
      .filter(Boolean);
  }

  /**
   * Creates or updates a stop lock for (tripId, shareToken, placeNorm).
   */
  async function upsertStopLock(params) {
    var input = params && typeof params === 'object' ? params : {};
    var cleanTripId = String(input.tripId || '').trim();
    var cleanShareToken = String(input.shareToken || '').trim();
    var cleanPlaceNorm = String(input.placeNorm || '').trim();
    if (!cleanTripId || !cleanShareToken || !cleanPlaceNorm) {
      throw userError('tripId, shareToken y placeNorm son obligatorios para guardar el candado.');
    }

    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para configurar candados.');
    }

    var lockId = cleanTripId + '::' + cleanShareToken + '::' + cleanPlaceNorm;
    var hasLat = input.lat !== undefined && input.lat !== null && input.lat !== '' && Number.isFinite(Number(input.lat));
    var hasLng = input.lng !== undefined && input.lng !== null && input.lng !== '' && Number.isFinite(Number(input.lng));

    var row = {
      id: lockId,
      trip_id: cleanTripId,
      owner_id: sess.userId,
      share_token: cleanShareToken,
      stop_key: input.stopKey !== undefined && input.stopKey !== null && input.stopKey !== '' ? String(input.stopKey) : null,
      place_norm: cleanPlaceNorm,
      display_title: String(input.displayTitle || cleanPlaceNorm).trim() || cleanPlaceNorm,
      country: input.country !== undefined && input.country !== null && input.country !== '' ? String(input.country) : null,
      lat: hasLat ? Number(input.lat) : null,
      lng: hasLng ? Number(input.lng) : null,
      start_at: input.startAt !== undefined && input.startAt !== null && input.startAt !== '' ? String(input.startAt) : null,
      clue_text: input.clueText !== undefined && input.clueText !== null ? String(input.clueText) : '',
      is_locked: input.isLocked !== undefined ? Boolean(input.isLocked) : true,
      unlocked_at: input.unlockedAt !== undefined ? (input.unlockedAt || null) : null,
      updated_at: new Date().toISOString()
    };

    var res = await sb
      .from(TABLES.STOP_LOCKS)
      .upsert(row, { onConflict: 'id' });
    if (res.error) throw res.error;

    return unpackStopLockRow(row);
  }

  /**
   * Unlocks all currently active stop locks for a trip (and optionally a specific shareToken).
   */
  async function releaseAllStopLocks(tripId, shareToken) {
    var cleanTripId = String(tripId || '').trim();
    if (!cleanTripId) {
      throw new TypeError('tripId is required for releaseAllStopLocks.');
    }
    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para liberar los candados.');
    }

    var nowIso = new Date().toISOString();
    var query = sb
      .from(TABLES.STOP_LOCKS)
      .update({
        unlocked_at: nowIso,
        updated_at: nowIso
      })
      .eq('owner_id', sess.userId)
      .eq('trip_id', cleanTripId)
      .eq('is_locked', true)
      .is('unlocked_at', null);

    var cleanShareToken = shareToken ? String(shareToken).trim() : '';
    if (cleanShareToken) {
      query = query.eq('share_token', cleanShareToken);
    }

    var res = await query;
    if (res.error) throw res.error;

    return {
      ok: true,
      tripId: cleanTripId,
      shareToken: cleanShareToken || null,
      unlockedAt: nowIso
    };
  }

  /**
   * Visitor action: uploads proof photo to unlocks/<tripId>/<reqId>.<ext> and calls viaje_submit_unlock_request RPC.
   */
  async function submitUnlockRequest(params) {
    var input = params && typeof params === 'object' ? params : {};
    var cleanShareToken = String(input.shareToken || '').trim();
    var cleanTripId = String(input.tripId || '').trim();
    var cleanLockId = String(input.lockId || '').trim();
    var photoBlob = input.photoBlob;

    if (!cleanShareToken || !cleanTripId || !cleanLockId) {
      throw userError('Faltan datos de la parada o del enlace compartido.');
    }
    if (!photoBlob || (typeof photoBlob.size === 'number' && photoBlob.size <= 0)) {
      throw userError('Adjunta una foto o video válido para enviar la solicitud de desbloqueo.');
    }
    if (typeof photoBlob.size === 'number' && photoBlob.size > MAX_UNLOCK_MEDIA_BYTES) {
      throw userError('El archivo supera el límite de 50 MB. Comprime o recorta el video e inténtalo de nuevo.');
    }

    var sb = requireClient();
    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;

    var reqId = 'req_' + Date.now().toString(36) + '_' + generateShareToken().slice(0, 10);
    var mime = photoBlob && photoBlob.type ? String(photoBlob.type).toLowerCase() : '';
    var ext = detectMediaExt(photoBlob, 'jpg');
    var defaultMimeMap = {
      webp: 'image/webp',
      png: 'image/png',
      avif: 'image/avif',
      heic: 'image/heic',
      heif: 'image/heif',
      jpg: 'image/jpeg',
      mp4: 'video/mp4',
      mov: 'video/quicktime',
      webm: 'video/webm',
      m4v: 'video/x-m4v'
    };
    var defaultMime = defaultMimeMap[ext] || 'image/jpeg';
    var photoPath = 'unlocks/' + cleanTripId + '/' + reqId + '.' + ext;

    var uploadRes = await sb.storage.from(bucket).upload(photoPath, photoBlob, {
      upsert: false,
      contentType: mime || defaultMime
    });
    if (uploadRes && uploadRes.error) throw uploadRes.error;

    var rpcRes = await sb.rpc('viaje_submit_unlock_request', {
      p_share_token: cleanShareToken,
      p_lock_id: cleanLockId,
      p_message: input.message !== undefined && input.message !== null ? String(input.message) : '',
      p_photo_path: photoPath
    });
    if (rpcRes && rpcRes.error) throw rpcRes.error;

    var rpcData = (rpcRes && rpcRes.data) || {};
    return {
      ok: rpcData.ok !== false,
      id: rpcData.id || reqId,
      status: rpcData.status || 'pending',
      photoPath: photoPath,
      mediaType: isVideoPathOrMime(photoPath, mime || defaultMime) ? 'video' : 'image'
    };
  }

  /**
   * Lists unlock requests owned by the signed-in user with 1-hour signed media URLs.
   * Pass status='all' or '' to fetch all statuses (pending, approved, rejected).
   */
  async function listUnlockRequests(tripId, status) {
    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para revisar solicitudes de desbloqueo.');
    }

    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    var cleanTripId = tripId ? String(tripId).trim() : '';
    var effectiveStatus = status === undefined ? 'pending' : (status ? String(status).trim() : '');
    if (effectiveStatus === 'all') effectiveStatus = '';

    var query = sb
      .from(TABLES.UNLOCK_REQUESTS)
      .select('*')
      .eq('owner_id', sess.userId);

    if (cleanTripId) {
      query = query.eq('trip_id', cleanTripId);
    }
    if (effectiveStatus) {
      query = query.eq('status', effectiveStatus);
    }
    query = query.order('created_at', { ascending: false });

    var res = await query;
    if (res.error) throw res.error;

    var rows = Array.isArray(res.data) ? res.data : [];
    var photoPaths = [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i] && rows[i].photo_path) {
        photoPaths.push(rows[i].photo_path);
      }
    }
    var signedUrlByPath = await signStoragePathsBatch(sb, bucket, photoPaths, 3600);

    return rows
      .map(function (row) {
        return unpackUnlockRequestRow(row, signedUrlByPath);
      })
      .filter(Boolean);
  }

  /**
   * Owner action: approves or rejects an unlock request and unlocks the corresponding stop lock on approval.
   */
  async function reviewUnlockRequest(requestId, decision, lockId) {
    var cleanRequestId = String(requestId || '').trim();
    if (!cleanRequestId) {
      throw new TypeError('requestId is required for reviewUnlockRequest.');
    }
    if (decision !== 'approved' && decision !== 'rejected') {
      throw userError('Decisión inválida: debe ser "approved" o "rejected".');
    }

    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para aprobar o rechazar solicitudes.');
    }

    var nowIso = new Date().toISOString();
    var reqRes = await sb
      .from(TABLES.UNLOCK_REQUESTS)
      .update({
        status: decision,
        reviewed_at: nowIso
      })
      .eq('id', cleanRequestId)
      .eq('owner_id', sess.userId);
    if (reqRes.error) throw reqRes.error;

    var cleanLockId = lockId ? String(lockId).trim() : '';
    if (decision === 'approved' && cleanLockId) {
      var lockRes = await sb
        .from(TABLES.STOP_LOCKS)
        .update({
          unlocked_at: nowIso,
          updated_at: nowIso
        })
        .eq('id', cleanLockId)
        .eq('owner_id', sess.userId);
      if (lockRes.error) throw lockRes.error;
    }

    return {
      ok: true,
      id: cleanRequestId,
      status: decision,
      reviewedAt: nowIso,
      lockId: cleanLockId || null,
      unlockedAt: decision === 'approved' ? nowIso : null
    };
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
    downloadStoragePathBlob: downloadStoragePathBlob,
    createSignedUrlForPath: createSignedUrlForPath,
    uploadFilesToInbox: uploadFilesToInbox,
    listInboxFiles: listInboxFiles,
    countInboxFiles: countInboxFiles,
    togglePublicShare: togglePublicShare,
    loadSharedTripByToken: loadSharedTripByToken,
    loadOwnerStopLocks: loadOwnerStopLocks,
    upsertStopLock: upsertStopLock,
    releaseAllStopLocks: releaseAllStopLocks,
    submitUnlockRequest: submitUnlockRequest,
    listUnlockRequests: listUnlockRequests,
    reviewUnlockRequest: reviewUnlockRequest,
    detectMediaExt: detectMediaExt,
    isVideoPathOrMime: isVideoPathOrMime,
    MAX_UNLOCK_MEDIA_BYTES: MAX_UNLOCK_MEDIA_BYTES
  };

  root.ViajeCloud = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

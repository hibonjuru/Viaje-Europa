/* ==========================================================================
   Viaje Europa · Optional Supabase JS v2 Cloud Sync & Public Read-Only Share
   Global API: globalThis.ViajeCloud
   Mirrors notas-utalca/cloud.js patterns.
   Dependencies (optional/global): supabase (v2 UMD), ViajeEngine
   ========================================================================== */

(function (root) {
  'use strict';

  var CONFIG_KEY = 'viaje_europa_supabase_cfg';
  var DEFAULT_BUCKET = 'trip-photos';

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
    try {
      if (root.localStorage) {
        root.localStorage.removeItem(CONFIG_KEY);
      }
    } catch (_err) {
      /* noop */
    }
    client = null;
    initError = null;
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

  function unpackTripRow(row) {
    if (!row) return null;
    var base = row.payload && typeof row.payload === 'object' ? Object.assign({}, row.payload) : {};
    base.id = row.id || base.id;
    base.title = row.title || base.title || 'Viaje a Europa';
    base.isPublic = Boolean(row.is_public);
    base.shareToken = row.share_token || base.shareToken || null;
    base.updatedAt = row.updated_at || base.updatedAt || new Date().toISOString();
    return base;
  }

  function unpackPhotoRow(row) {
    if (!row) return null;
    var base = row.payload && typeof row.payload === 'object' ? Object.assign({}, row.payload) : {};
    base.id = row.id || base.id;
    base.tripId = row.trip_id || base.tripId || null;
    base.thumbPath = row.thumb_path || base.thumbPath || null;
    base.fullPath = row.full_path || base.fullPath || null;
    base.takenAt = row.taken_at || base.takenAt || null;
    base.updatedAt = row.updated_at || base.updatedAt || new Date().toISOString();
    return base;
  }

  function unpackNoteRow(row) {
    if (!row) return null;
    var base = row.payload && typeof row.payload === 'object' ? Object.assign({}, row.payload) : {};
    base.id = row.id || base.id;
    base.tripId = row.trip_id || base.tripId || null;
    base.isPrivate = Boolean(row.is_private || base.isPrivate || base.private);
    base.updatedAt = row.updated_at || base.updatedAt || new Date().toISOString();
    return base;
  }

  async function uploadBlobIfPresent(sb, bucket, path, blob) {
    if (!blob) return false;
    var res = await sb.storage.from(bucket).upload(path, blob, {
      upsert: true,
      contentType: blob.type || 'image/jpeg'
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

  /**
   * Bidirectional sync between IndexedDB (storageApi) and Supabase Postgres + Storage.
   * Uploads local trip, photos, notes & compressed blobs to bucket:
   *   trip-photos/<userId>/<photoId>_{thumb|full}.jpg
   * Pulls remote records newer than local updatedAt and downloads missing blobs into IndexedDB.
   */
  async function syncBidirectional(storageApi) {
    if (!storageApi) {
      throw new TypeError('storageApi is required for syncBidirectional.');
    }
    var sb = requireClient();
    var sess = await getSession();
    if (!sess || !sess.userId) {
      throw userError('Inicia sesión para sincronizar con la nube.');
    }

    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;
    var userId = sess.userId;
    var localState = await storageApi.loadAll();

    var stats = {
      ok: true,
      syncedAt: new Date().toISOString(),
      pushed: { trips: 0, photos: 0, blobs: 0, notes: 0 },
      pulled: { trips: 0, photos: 0, blobs: 0, notes: 0 }
    };

    // 1. Sync Trip
    var localTrip = localState.trip;
    var remoteTripsRes = await sb
      .from('trips')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1);
    if (remoteTripsRes.error) throw remoteTripsRes.error;
    var remoteTripRow = remoteTripsRes.data && remoteTripsRes.data[0] ? remoteTripsRes.data[0] : null;
    var activeTripId = (localTrip && localTrip.id) || (remoteTripRow && remoteTripRow.id) || null;

    if (localTrip && (!remoteTripRow || parseTimeMs(localTrip.updatedAt) >= parseTimeMs(remoteTripRow.updated_at))) {
      var tripUpsert = {
        id: localTrip.id,
        user_id: userId,
        title: localTrip.title || 'Viaje a Europa',
        payload: localTrip,
        stop_overrides: localState.stopOverrides || {},
        is_public: Boolean(localTrip.isPublic),
        share_token: localTrip.shareToken || null,
        updated_at: localTrip.updatedAt || new Date().toISOString()
      };
      var tUpRes = await sb.from('trips').upsert(tripUpsert, { onConflict: 'id' });
      if (tUpRes.error) throw tUpRes.error;
      stats.pushed.trips++;
      activeTripId = localTrip.id;
    } else if (remoteTripRow && (!localTrip || parseTimeMs(remoteTripRow.updated_at) > parseTimeMs(localTrip.updatedAt))) {
      var unpackedTrip = unpackTripRow(remoteTripRow);
      await storageApi.saveTrip(unpackedTrip);
      if (remoteTripRow.stop_overrides && typeof remoteTripRow.stop_overrides === 'object') {
        await storageApi.saveStopOverrides(remoteTripRow.stop_overrides);
      }
      localTrip = unpackedTrip;
      activeTripId = unpackedTrip.id;
      stats.pulled.trips++;
    }

    // 2. Sync Photos & Blobs
    var remotePhotosQuery = sb.from('photos').select('*').eq('user_id', userId);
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
    for (var i = 0; i < localPhotos.length; i++) {
      var photo = localPhotos[i];
      if (!photo || !photo.id) continue;
      var remoteRow = remotePhotoMap.get(photo.id);
      var localTs = parseTimeMs(photo.updatedAt);
      var remoteTs = remoteRow ? parseTimeMs(remoteRow.updated_at) : 0;

      if (!remoteRow || localTs > remoteTs) {
        var thumbPath = userId + '/' + photo.id + '_thumb.jpg';
        var fullPath = userId + '/' + photo.id + '_full.jpg';
        var blobs = await storageApi.getPhotoBlobs(photo.id);

        if (blobs && blobs.thumbBlob) {
          await uploadBlobIfPresent(sb, bucket, thumbPath, blobs.thumbBlob);
          stats.pushed.blobs++;
        } else {
          thumbPath = photo.thumbPath || (remoteRow && remoteRow.thumb_path) || null;
        }

        if (blobs && blobs.fullBlob) {
          await uploadBlobIfPresent(sb, bucket, fullPath, blobs.fullBlob);
          stats.pushed.blobs++;
        } else {
          fullPath = photo.fullPath || (remoteRow && remoteRow.full_path) || null;
        }

        var cleanPayload = Object.assign({}, photo, {
          tripId: photo.tripId || activeTripId,
          thumbPath: thumbPath,
          fullPath: fullPath
        });
        var photoUpsert = {
          id: photo.id,
          user_id: userId,
          trip_id: photo.tripId || activeTripId,
          payload: cleanPayload,
          thumb_path: thumbPath,
          full_path: fullPath,
          taken_at: photo.takenAt || null,
          updated_at: photo.updatedAt || new Date().toISOString()
        };
        var pUpRes = await sb.from('photos').upsert(photoUpsert, { onConflict: 'id' });
        if (pUpRes.error) throw pUpRes.error;
        stats.pushed.photos++;
      }
    }

    // Pull remote photos newer than local, or backfill missing blobs locally
    for (var j = 0; j < remotePhotoRows.length; j++) {
      var rPhotoRow = remotePhotoRows[j];
      var existingLocal = localPhotoMap.get(rPhotoRow.id);
      var rTs = parseTimeMs(rPhotoRow.updated_at);
      var lTs = existingLocal ? parseTimeMs(existingLocal.updatedAt) : 0;
      var localBlobs = existingLocal ? await storageApi.getPhotoBlobs(rPhotoRow.id) : null;
      var missingThumb = !(localBlobs && localBlobs.thumbBlob);
      var missingFull = !(localBlobs && localBlobs.fullBlob);

      if (!existingLocal || rTs > lTs || (missingThumb && rPhotoRow.thumb_path) || (missingFull && rPhotoRow.full_path)) {
        var unpackedPhoto = unpackPhotoRow(rPhotoRow);
        var downloadedThumb = (missingThumb && rPhotoRow.thumb_path)
          ? await downloadBlobSafe(sb, bucket, rPhotoRow.thumb_path)
          : (localBlobs ? localBlobs.thumbBlob : null);
        var downloadedFull = (missingFull && rPhotoRow.full_path)
          ? await downloadBlobSafe(sb, bucket, rPhotoRow.full_path)
          : (localBlobs ? localBlobs.fullBlob : null);

        if (downloadedThumb && missingThumb) stats.pulled.blobs++;
        if (downloadedFull && missingFull) stats.pulled.blobs++;

        var photoToStore = (!existingLocal || rTs > lTs) ? unpackedPhoto : existingLocal;
        await storageApi.putPhoto(photoToStore, {
          thumbBlob: downloadedThumb || null,
          fullBlob: downloadedFull || null
        });
        if (!existingLocal || rTs > lTs) {
          stats.pulled.photos++;
        }
      }
    }

    // 3. Sync Notes
    var remoteNotesQuery = sb.from('notes').select('*').eq('user_id', userId);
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

    for (var ni = 0; ni < localNotes.length; ni++) {
      var note = localNotes[ni];
      if (!note || !note.id) continue;
      var remNote = remoteNoteMap.get(note.id);
      if (!remNote || parseTimeMs(note.updatedAt) > parseTimeMs(remNote.updated_at)) {
        var noteUpsert = {
          id: note.id,
          user_id: userId,
          trip_id: note.tripId || activeTripId,
          payload: Object.assign({}, note, { tripId: note.tripId || activeTripId }),
          is_private: Boolean(note.isPrivate || note.private),
          updated_at: note.updatedAt || new Date().toISOString()
        };
        var nUpRes = await sb.from('notes').upsert(noteUpsert, { onConflict: 'id' });
        if (nUpRes.error) throw nUpRes.error;
        stats.pushed.notes++;
      }
    }

    for (var nj = 0; nj < remoteNoteRows.length; nj++) {
      var rNoteRow = remoteNoteRows[nj];
      var lNote = localNoteMap.get(rNoteRow.id);
      if (!lNote || parseTimeMs(rNoteRow.updated_at) > parseTimeMs(lNote.updatedAt)) {
        await storageApi.putNote(unpackNoteRow(rNoteRow));
        stats.pulled.notes++;
      }
    }

    return stats;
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

    var res = await sb
      .from('trips')
      .upsert(
        {
          id: updatedTrip.id,
          user_id: sess.userId,
          title: updatedTrip.title || 'Viaje a Europa',
          payload: updatedTrip,
          is_public: isPublic,
          share_token: shareToken,
          updated_at: updatedAt
        },
        { onConflict: 'id' }
      );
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
   * Anonymous read-only fetch of a public trip + photos + notes + public storage URLs
   * for ?share=<token> visitors.
   */
  async function loadSharedTripByToken(token) {
    var cleanToken = String(token || '').trim();
    if (!cleanToken) {
      throw userError('Token de viaje compartido inválido.');
    }
    var sb = requireClient();
    var cfg = getConfig();
    var bucket = (cfg && cfg.bucket) || DEFAULT_BUCKET;

    var tripRes = await sb
      .from('trips')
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
      .from('photos')
      .select('*')
      .eq('trip_id', tripRow.id)
      .order('taken_at', { ascending: true });
    if (photosRes.error) throw photosRes.error;

    var notesRes = await sb
      .from('notes')
      .select('*')
      .eq('trip_id', tripRow.id);
    if (notesRes.error) throw notesRes.error;

    var photos = (Array.isArray(photosRes.data) ? photosRes.data : []).map(function (row) {
      var p = unpackPhotoRow(row);
      if (p.thumbPath) {
        var pubThumb = sb.storage.from(bucket).getPublicUrl(p.thumbPath);
        p.thumbUrl = pubThumb && pubThumb.data ? pubThumb.data.publicUrl : null;
      }
      if (p.fullPath) {
        var pubFull = sb.storage.from(bucket).getPublicUrl(p.fullPath);
        p.fullUrl = pubFull && pubFull.data ? pubFull.data.publicUrl : null;
      }
      return p;
    });

    var notes = (Array.isArray(notesRes.data) ? notesRes.data : [])
      .map(unpackNoteRow)
      .filter(function (n) {
        return n && !n.isPrivate && !n.private;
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
    CONFIG_KEY: CONFIG_KEY,
    DEFAULT_BUCKET: DEFAULT_BUCKET,
    isConfigured: isConfigured,
    getConfig: getConfig,
    saveConfig: saveConfig,
    clearConfig: clearConfig,
    initClient: initClient,
    getInitError: function () { return initError; },
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    getSession: getSession,
    syncBidirectional: syncBidirectional,
    togglePublicShare: togglePublicShare,
    loadSharedTripByToken: loadSharedTripByToken
  };

  root.ViajeCloud = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

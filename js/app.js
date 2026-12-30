/* ==========================================================================
   Viaje a Europa · Editorial UI & Full Application Orchestrator (js/app.js)
   Coordinates: ViajeGeo, ViajeRaw, ViajeEngine, ViajeExif, ViajeDetector,
                ViajeStorage, ViajeCloud, ViajeGlobeView
   ========================================================================== */
(function (global) {
  'use strict';

  const PALETTE_STORAGE_KEY = 'viaje_europa_palette';
  const AI_PREFS_STORAGE_KEY = 'viaje_europa_ai_prefs';
  const RADIUS_STORAGE_KEY = 'viaje_europa_cluster_radius';
  const JOURNAL_PAGE_SIZE = 24;
  const PALETTE_THEME_COLORS = {
    editorial: '#f7f3eb',
    nocturnal: '#0e1320',
    mediterranean: '#0c1926'
  };

  const ICONS = {
    car: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h18v-3l-2.5-4.5a2 2 0 0 0-1.7-1H7.2a2 2 0 0 0-1.7 1L3 11v3z"/><path d="M5 14v2.5M19 14v2.5"/><circle cx="7" cy="16.5" r="2"/><circle cx="17" cy="16.5" r="2"/></svg>',
    bus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="10" rx="2.5"/><path d="M3 11h18M8 6v5M13 6v5"/><circle cx="7.5" cy="17.5" r="1.75"/><circle cx="16.5" cy="17.5" r="1.75"/></svg>',
    train: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15h18l-2.4-6.4A2.5 2.5 0 0 0 16.3 7H5a2 2 0 0 0-2 2v6z"/><path d="M3 11.5h16.5M2 18.5h20"/><circle cx="7" cy="16.5" r="1.2"/><circle cx="15" cy="16.5" r="1.2"/></svg>',
    flight: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/></svg>',
    local: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12.5" cy="4.5" r="1.8"/><path d="m8.8 20 2.2-6 3.5 2.4V20"/><path d="M7.4 13.5 10 9.6l3.4.5 2.4 2.8H18"/></svg>',
    trash: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    star: '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    clock: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    chevronDown: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pause: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    playMobile: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pauseMobile: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
    checkSquare: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    check: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    lock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    lockLg: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
    unlock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
    camera: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    refresh: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    alertCircle: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    imagePlaceholder: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>'
  };

  const MONTHS_ES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];

  const SHORTCUT_GUIDE_TEXT = [
    'Cómo subir 50+ fotos de iCloud sin cortes (.ZIP con Atajos)',
    '',
    '1. En la app Atajos, toca + y añade Seleccionar fotos (activa Seleccionar varias).',
    '2. Añade Convertir imagen -> JPEG, calidad 88%, y en opciones activa Conservar metadatos (GPS y fecha).',
    '3. Añade Crear archivo -> formato .zip, nombre Viaje-Europa.',
    '4. Añade Guardar archivo (en Archivos) y súbelo en Viaje a Europa con Subir .ZIP o Archivos / RAW.'
  ].join('\n');

  let uploadAbortRequested = false;
  let lastFailedUploadFiles = [];
  let uploadInProgress = false;
  let uploadProgressHideTimer = null;
  let inboxProgressHideTimer = null;
  let uploadWakeLock = null;
  let appSplashHidden = false;
  let appSplashFailSafeTimer = null;
  let appSplashFadeTimer = null;
  const AI_THUMB_CACHE_MAX = 100;

  const state = {
    trip: null,
    photos: [],
    notes: [],
    stopOverrides: {},
    cameraClockOffsets: {},
    journey: null,
    activeStopKey: null,
    lastJournalStopKey: null,
    railView: 'chrono', // 'chrono' | 'country'
    collapsedCountries: new Set(),
    journalSubFilter: { stopKey: null, value: 'ALL' },
    journalVisibleCount: JOURNAL_PAGE_SIZE,
    journalSelectMode: false,
    selectedPhotoIds: new Set(),
    batchDateMode: 'shift', // 'shift' | 'fixed'
    batchChosenCity: null,
    mobileView: 'map', // 'map' | 'route' | 'journal'
    desktopPanels: { rail: true, journal: true },
    palette: 'editorial',
    clusterRadiusKm: 22,
    aiPrefs: { enableVisionAI: true, enableOcr: false },
    lockedReadOnly: false,
    previewReadOnly: false,
    readOnlyReason: null,
    shareToken: null,
    stopLocks: [],
    unlockRequests: [],
    ownerUnlockHistory: [],
    unlockModalTab: 'pending', // 'pending' | 'history'
    unlockSubmitting: false,
    _unlockDraftMessages: {},
    unlockPollTimer: null,
    unlockPollInFlight: false,
    sharedPollTimer: null,
    sharedPollInFlight: false,
    _unlockReqsLoadedOnce: false,
    _lastOwnerPollAt: 0,
    _lastSharedPollAt: 0,
    _dismissedUnlockAlerts: new Set(),
    _clientRejectedLocks: {},
    _unlockAlertActionHandler: null,
    _activeUnlockAlertDismissKey: null,
    _activeUnlockAlertLockId: null,
    unlockAlertTimer: null,
    globe: null,
    photoUrlCache: new Map(), // photoId -> { thumbUrl, fullUrl, ownedThumb, ownedFull }
    aiThumbCache: new Map(),  // photoId -> base64
    lightbox: { open: false, photoId: null, listIds: [] },
    lbRelocateScope: 'single', // 'single' | '1h' | '2h' | '4h' | 'day'
    lbDateScope: 'single',     // 'single' | '1h' | '2h' | '4h' | 'day'
    pickContext: null,        // { mode: 'pending'|'relocate'|'checkpoint', photoId, returnModal }
    checkpointCoords: null,   // { lat, lng, placeName, region, country, countryCode, code, flag }
    rangeDraftCity: null,
    editingRangeId: null,
    suggestedParentRange: null,
    sessionUploadedCount: 0,
    toastTimer: null
  };

  // =========================================================================
  // UTILITIES & FORMATTING
  // =========================================================================
  function $(id) {
    return document.getElementById(id);
  }

  function isMobile() {
    return global.innerWidth <= 820;
  }

  function isReadOnly() {
    return Boolean(state.lockedReadOnly || state.previewReadOnly);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function makeId(prefix) {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return `${prefix}_${global.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function parseIsoParts(iso) {
    if (!iso) return null;
    const str = String(iso).trim();
    const m = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    if (m && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
      return {
        year: Number(m[1]),
        month: Number(m[2]),
        day: Number(m[3]),
        hour: Number(m[4] || 0),
        min: Number(m[5] || 0)
      };
    }
    const d = new Date(str);
    if (Number.isNaN(d.getTime())) return null;
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
      hour: d.getUTCHours(),
      min: d.getUTCMinutes()
    };
  }

  function formatShortDateTime(iso) {
    const p = parseIsoParts(iso);
    if (!p) return '';
    const mon = MONTHS_ES[p.month - 1] || '';
    const dd = String(p.day).padStart(2, '0');
    const hh = String(p.hour).padStart(2, '0');
    const mm = String(p.min).padStart(2, '0');
    return `${dd} ${mon} · ${hh}:${mm}`;
  }

  function formatDateTimeWithYear(iso) {
    const p = parseIsoParts(iso);
    if (!p) return '';
    const mon = MONTHS_ES[p.month - 1] || '';
    const dd = String(p.day).padStart(2, '0');
    const hh = String(p.hour).padStart(2, '0');
    const mm = String(p.min).padStart(2, '0');
    return `${dd} ${mon} ${p.year} · ${hh}:${mm}`;
  }

  function formatLocationSourceLabel(source) {
    const key = String(source || '').trim().toLowerCase();
    if (!key) return '';
    const labels = {
      exif: 'GPS',
      exif_gps: 'GPS',
      gps: 'GPS',
      itinerary_range: 'Rango',
      temporal: 'Vecino',
      temporal_neighbor: 'Vecino',
      neighbor: 'Vecino',
      manual: 'Manual',
      manual_map: 'Manual',
      manual_search: 'Manual',
      manual_chip: 'Manual',
      vision_ai: 'IA',
      gemini_vision: 'IA',
      ai_vision: 'IA',
      ocr: 'OCR',
      filename: 'Archivo',
      xmp: 'XMP',
      visual_similarity: 'Visual'
    };
    return labels[key] || '';
  }

  function formatStopDateRange(startAt, endAt) {
    const a = parseIsoParts(startAt);
    const b = parseIsoParts(endAt);
    if (!a) return 'Sin fecha';
    if (!b || (a.year === b.year && a.month === b.month && a.day === b.day)) {
      return formatShortDateTime(startAt);
    }
    const monA = MONTHS_ES[a.month - 1] || '';
    const monB = MONTHS_ES[b.month - 1] || '';
    if (a.year === b.year && a.month === b.month) {
      return `${a.day}–${b.day} ${monA}`;
    }
    return `${a.day} ${monA} – ${b.day} ${monB}`;
  }

  function toDatetimeLocalValue(iso) {
    const p = parseIsoParts(iso);
    if (!p) {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }
    return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${String(p.hour).padStart(2, '0')}:${String(p.min).padStart(2, '0')}`;
  }

  function showToast(msg, durationMs) {
    const el = $('toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.hidden = true;
    }, durationMs || 3600);
  }

  function setAppSplashStatus(text) {
    const sub = $('app-splash-sub');
    if (sub && text != null) {
      sub.textContent = String(text);
    }
  }

  function hideAppSplash() {
    if (appSplashFailSafeTimer) {
      clearTimeout(appSplashFailSafeTimer);
      appSplashFailSafeTimer = null;
    }
    if (appSplashHidden) return;
    appSplashHidden = true;
    document.documentElement.classList.remove('app-booting');
    const splash = $('app-splash');
    if (!splash) return;
    splash.classList.add('is-hidden');
    if (appSplashFadeTimer) clearTimeout(appSplashFadeTimer);
    appSplashFadeTimer = setTimeout(() => {
      appSplashFadeTimer = null;
      if (splash) splash.hidden = true;
    }, 320);
  }

  function isClientRejectedLock(lockId) {
    return Boolean(lockId && state._clientRejectedLocks && state._clientRejectedLocks[lockId]);
  }

  function markClientRejectedLock(lockId) {
    if (!lockId) return false;
    state._clientRejectedLocks = state._clientRejectedLocks || {};
    if (state._clientRejectedLocks[lockId]) return false;
    state._clientRejectedLocks[lockId] = true;
    return true;
  }

  function clearClientRejectedLock(lockId) {
    if (!lockId) return;
    if (state._clientRejectedLocks) {
      delete state._clientRejectedLocks[lockId];
    }
    if (state._dismissedUnlockAlerts) {
      const prefix = `${lockId}:`;
      for (const key of Array.from(state._dismissedUnlockAlerts)) {
        if (key === lockId || String(key).startsWith(prefix)) {
          state._dismissedUnlockAlerts.delete(key);
        }
      }
    }
  }

  function hideUnlockAlertBanner(opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    if (state.unlockAlertTimer) {
      clearTimeout(state.unlockAlertTimer);
      state.unlockAlertTimer = null;
    }
    if (options.rememberDismiss && state._activeUnlockAlertDismissKey) {
      if (!state._dismissedUnlockAlerts) state._dismissedUnlockAlerts = new Set();
      state._dismissedUnlockAlerts.add(state._activeUnlockAlertDismissKey);
    }
    state._unlockAlertActionHandler = null;
    state._activeUnlockAlertDismissKey = null;
    state._activeUnlockAlertLockId = null;
    const banner = $('unlock-alert-banner');
    if (!banner) return;
    banner.hidden = true;
    banner.classList.remove('is-danger', 'is-success', 'is-info');
  }

  function showUnlockAlertBanner(opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const banner = $('unlock-alert-banner');
    if (!banner) return false;
    if (options.dismissKey && state._dismissedUnlockAlerts && state._dismissedUnlockAlerts.has(options.dismissKey)) {
      return false;
    }
    if (state.unlockAlertTimer) {
      clearTimeout(state.unlockAlertTimer);
      state.unlockAlertTimer = null;
    }

    const variant = options.variant === 'danger' || options.variant === 'success' ? options.variant : 'info';
    banner.classList.remove('is-danger', 'is-success', 'is-info');
    banner.classList.add(`is-${variant}`);

    const iconEl = $('unlock-alert-icon');
    const titleEl = $('unlock-alert-title');
    const textEl = $('unlock-alert-text');
    const actionBtn = $('btn-unlock-alert-action');

    if (iconEl) {
      iconEl.innerHTML = variant === 'danger'
        ? ICONS.alertCircle
        : (variant === 'success' ? ICONS.unlock : ICONS.lock);
    }
    if (titleEl) titleEl.textContent = options.title || '';
    if (textEl) textEl.textContent = options.text || '';

    state._unlockAlertActionHandler = typeof options.onAction === 'function' ? options.onAction : null;
    state._activeUnlockAlertDismissKey = options.dismissKey || null;
    state._activeUnlockAlertLockId = options.lockId || null;

    if (actionBtn) {
      if (options.actionLabel && state._unlockAlertActionHandler) {
        actionBtn.textContent = options.actionLabel;
        actionBtn.hidden = false;
      } else {
        actionBtn.hidden = true;
      }
    }

    banner.hidden = false;

    if (Number.isFinite(Number(options.autoHideMs)) && Number(options.autoHideMs) > 0) {
      state.unlockAlertTimer = setTimeout(() => {
        hideUnlockAlertBanner();
      }, Number(options.autoHideMs));
    }
    return true;
  }

  function showRejectedPhotoAlertBanner(lockInfo, stopKey, stopTitle, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    const lockId = (lockInfo && lockInfo.id) || stopKey;
    const reviewedAt = (lockInfo && lockInfo.lastRequestReviewedAt) || '';
    const dismissKey = `${lockId}:${reviewedAt || options.dismissFallback || 'rejected'}`;
    return showUnlockAlertBanner({
      variant: 'danger',
      title: 'Foto rechazada',
      text: options.text || `Tu foto anterior para ${stopTitle} fue rechazada. Sube otra foto.`,
      actionLabel: options.actionLabel || 'Subir otra',
      lockId,
      dismissKey,
      onAction: () => jumpToStopInJournal(stopKey)
    });
  }

  function readLocalPref(key, fallback) {
    try {
      const v = global.localStorage ? global.localStorage.getItem(key) : null;
      return v != null ? v : fallback;
    } catch (_err) {
      return fallback;
    }
  }

  function writeLocalPref(key, value) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, String(value));
    } catch (_err) {
      /* noop */
    }
  }

  // =========================================================================
  // PHOTO URL LIFECYCLE MANAGEMENT
  // =========================================================================
  const pendingThumbLoads = new Map();
  let lazyThumbRenderToken = 0;
  let photoUrlCacheEpoch = 0;

  function safeRevokeObjectUrl(url) {
    if (url && typeof url === 'string' && url.startsWith('blob:')) {
      try { URL.revokeObjectURL(url); } catch (_e) {}
    }
  }

  function setPhotoCacheEntry(photoId, updates) {
    const entry = state.photoUrlCache.get(photoId) || {
      thumbUrl: null,
      fullUrl: null,
      ownedThumb: false,
      ownedFull: false
    };
    if (Object.prototype.hasOwnProperty.call(updates, 'thumbUrl')) {
      if (entry.ownedThumb && entry.thumbUrl && entry.thumbUrl !== updates.thumbUrl) {
        safeRevokeObjectUrl(entry.thumbUrl);
      }
      entry.thumbUrl = updates.thumbUrl;
      entry.ownedThumb = Boolean(updates.ownedThumb);
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'fullUrl')) {
      if (entry.ownedFull && entry.fullUrl && entry.fullUrl !== updates.fullUrl) {
        safeRevokeObjectUrl(entry.fullUrl);
      }
      entry.fullUrl = updates.fullUrl;
      entry.ownedFull = Boolean(updates.ownedFull);
    }
    state.photoUrlCache.set(photoId, entry);
    return entry;
  }

  function revokePhotoUrls(photoId) {
    const entry = state.photoUrlCache.get(photoId);
    if (!entry) return;
    if (entry.ownedThumb) safeRevokeObjectUrl(entry.thumbUrl);
    if (entry.ownedFull) safeRevokeObjectUrl(entry.fullUrl);
    state.photoUrlCache.delete(photoId);
  }

  function clearAllPhotoUrls() {
    photoUrlCacheEpoch++;
    lazyThumbRenderToken++;
    pendingThumbLoads.clear();
    for (const id of Array.from(state.photoUrlCache.keys())) {
      revokePhotoUrls(id);
    }
  }

  function cachePhotoBlobs(photoId, blobs, options) {
    revokePhotoUrls(photoId);
    if (!blobs) return;
    const thumbOnly = Boolean(options && options.thumbOnly);
    const entry = {
      thumbUrl: null,
      fullUrl: null,
      ownedThumb: false,
      ownedFull: false
    };
    if (blobs.thumbBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      entry.thumbUrl = URL.createObjectURL(blobs.thumbBlob);
      entry.ownedThumb = true;
    }
    if ((!thumbOnly || !entry.thumbUrl) && blobs.fullBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      entry.fullUrl = URL.createObjectURL(blobs.fullBlob);
      entry.ownedFull = true;
    }
    if (entry.thumbUrl || entry.fullUrl) {
      state.photoUrlCache.set(photoId, entry);
    }
  }

  async function hydrateAllPhotoUrlsFromStorage() {
    clearAllPhotoUrls();
    const list = state.photos || [];
    const thumbOnly = isMobile() || list.length > 20;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || !p.id || p.deletedAt) continue;
      if (p.thumbDataUrl || p.thumbUrl) continue;
      try {
        const rec = await global.ViajeStorage.getPhotoBlobs(p.id);
        if (rec && (rec.thumbBlob || rec.fullBlob)) {
          cachePhotoBlobs(p.id, rec, { thumbOnly });
        }
      } catch (_err) {
        /* ignore */
      }
    }
  }

  function hydratePhotoUrlsFromBundleMap(photoBlobsMap) {
    if (!photoBlobsMap || typeof photoBlobsMap !== 'object') return;
    for (const p of state.photos) {
      if (!p || !p.id) continue;
      const entry = photoBlobsMap[p.id];
      if (!entry) continue;
      if (entry.thumbDataUrl && !p.thumbDataUrl) p.thumbDataUrl = entry.thumbDataUrl;
      if (entry.fullDataUrl && !p.fullDataUrl) p.fullDataUrl = entry.fullDataUrl;
    }
  }

  function getPhotoThumbUrl(photo) {
    if (!photo) return '';
    const cached = state.photoUrlCache.get(photo.id);
    if (cached && cached.thumbUrl) return cached.thumbUrl;
    if (photo.thumbUrl) return photo.thumbUrl;
    if (photo.thumbDataUrl) return photo.thumbDataUrl;
    if (cached && cached.fullUrl) return cached.fullUrl;
    if (photo.fullUrl) return photo.fullUrl;
    if (photo.fullDataUrl) return photo.fullDataUrl;
    return '';
  }

  function getPhotoFullUrl(photo) {
    if (!photo) return '';
    const cached = state.photoUrlCache.get(photo.id);
    if (cached && cached.fullUrl) return cached.fullUrl;
    if (photo.fullUrl) return photo.fullUrl;
    if (photo.fullDataUrl) return photo.fullDataUrl;
    return getPhotoThumbUrl(photo);
  }

  async function ensurePhotoThumbUrl(photoOrId) {
    const photo = (typeof photoOrId === 'string')
      ? state.photos.find((p) => p && p.id === photoOrId)
      : photoOrId;
    if (!photo || !photo.id) return '';
    const existingUrl = getPhotoThumbUrl(photo);
    if (existingUrl) return existingUrl;
    if (pendingThumbLoads.has(photo.id)) {
      return pendingThumbLoads.get(photo.id);
    }

    const epoch = photoUrlCacheEpoch;
    let task;
    task = (async () => {
      if (state.readOnlyReason !== 'share') {
        try {
          const rec = await global.ViajeStorage.getPhotoBlobs(photo.id);
          if (epoch !== photoUrlCacheEpoch) return '';
          if (rec && rec.thumbBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            const entry = setPhotoCacheEntry(photo.id, {
              thumbUrl: URL.createObjectURL(rec.thumbBlob),
              ownedThumb: true
            });
            return entry.thumbUrl;
          }
        } catch (_err) {
          /* continue to cloud lazy-load */
        }
        if (epoch !== photoUrlCacheEpoch) return '';
      }

      if (photo.thumbPath && global.ViajeCloud && global.ViajeCloud.isConfigured()) {
        if (typeof global.ViajeCloud.createSignedUrlForPath === 'function') {
          try {
            const signedThumbUrl = await global.ViajeCloud.createSignedUrlForPath(photo.thumbPath, 21600);
            if (epoch !== photoUrlCacheEpoch) return '';
            if (signedThumbUrl) {
              setPhotoCacheEntry(photo.id, {
                thumbUrl: signedThumbUrl,
                ownedThumb: false
              });
              return signedThumbUrl;
            }
          } catch (_signedErr) {
            /* fallback to downloadPhotoThumbBlob */
          }
          if (epoch !== photoUrlCacheEpoch) return '';
        }

        if (typeof global.ViajeCloud.downloadPhotoThumbBlob === 'function') {
          try {
            const thumbBlob = await global.ViajeCloud.downloadPhotoThumbBlob(photo);
            if (epoch !== photoUrlCacheEpoch) return '';
            if (
              thumbBlob &&
              (typeof Blob === 'undefined' || thumbBlob instanceof Blob || typeof thumbBlob.arrayBuffer === 'function') &&
              typeof URL !== 'undefined' &&
              typeof URL.createObjectURL === 'function'
            ) {
              const entry = setPhotoCacheEntry(photo.id, {
                thumbUrl: URL.createObjectURL(thumbBlob),
                ownedThumb: true
              });
              return entry.thumbUrl;
            }
          } catch (_blobErr) {
            /* ignore */
          }
        }
      }

      return '';
    })().finally(() => {
      if (pendingThumbLoads.get(photo.id) === task) {
        pendingThumbLoads.delete(photo.id);
      }
    });

    pendingThumbLoads.set(photo.id, task);
    return task;
  }

  function hydrateVisibleLazyThumbs(container, visiblePhotos) {
    if (!container || !Array.isArray(visiblePhotos) || visiblePhotos.length === 0) return;
    const targets = visiblePhotos.filter((p) => p && p.id && !getPhotoThumbUrl(p) && p.thumbPath);
    if (targets.length === 0) return;

    const imgById = new Map();
    container.querySelectorAll('img[data-lazy-thumb-id]').forEach((img) => {
      if (img.dataset.lazyThumbId) {
        imgById.set(img.dataset.lazyThumbId, img);
      }
    });
    if (imgById.size === 0) return;

    const token = ++lazyThumbRenderToken;
    const concurrency = 4;
    let cursor = 0;

    async function worker() {
      while (cursor < targets.length) {
        if (token !== lazyThumbRenderToken) return;
        const p = targets[cursor++];
        if (!p) continue;
        const url = await ensurePhotoThumbUrl(p);
        if (token !== lazyThumbRenderToken) return;
        if (!url) continue;
        const img = imgById.get(p.id);
        if (img && img.isConnected) {
          img.src = url;
          img.removeAttribute('data-lazy-thumb-id');
        }
      }
    }

    const workers = [];
    const count = Math.min(concurrency, targets.length);
    for (let i = 0; i < count; i++) {
      workers.push(worker());
    }
    Promise.all(workers).catch(() => {});
  }

  async function ensurePhotoFullUrl(photoOrId) {
    const photo = (typeof photoOrId === 'string')
      ? state.photos.find((p) => p && p.id === photoOrId)
      : photoOrId;
    if (!photo || !photo.id) return '';
    const cached = state.photoUrlCache.get(photo.id);
    if (cached && cached.fullUrl) return cached.fullUrl;
    if (photo.fullUrl) return photo.fullUrl;
    if (photo.fullDataUrl) return photo.fullDataUrl;

    const epoch = photoUrlCacheEpoch;
    let existing = null;
    if (state.readOnlyReason !== 'share') {
      try {
        existing = await global.ViajeStorage.getPhotoBlobs(photo.id);
        if (epoch !== photoUrlCacheEpoch) return '';
        if (existing && existing.fullBlob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          const patch = {
            fullUrl: URL.createObjectURL(existing.fullBlob),
            ownedFull: true
          };
          const prevEntry = state.photoUrlCache.get(photo.id);
          if ((!prevEntry || !prevEntry.thumbUrl) && existing.thumbBlob) {
            patch.thumbUrl = URL.createObjectURL(existing.thumbBlob);
            patch.ownedThumb = true;
          }
          const entry = setPhotoCacheEntry(photo.id, patch);
          return entry.fullUrl;
        }
      } catch (_err) {
        /* continue to cloud lazy-load or thumb fallback */
      }
      if (epoch !== photoUrlCacheEpoch) return '';
    }

    try {
      if (photo && photo.fullPath && global.ViajeCloud && global.ViajeCloud.isConfigured()) {
        if (typeof global.ViajeCloud.createSignedUrlForPath === 'function') {
          try {
            const signedFullUrl = await global.ViajeCloud.createSignedUrlForPath(photo.fullPath, 21600);
            if (epoch !== photoUrlCacheEpoch) return '';
            if (signedFullUrl) {
              setPhotoCacheEntry(photo.id, {
                fullUrl: signedFullUrl,
                ownedFull: false
              });
              return signedFullUrl;
            }
          } catch (_signedErr) {
            /* fallback to downloadPhotoFullBlob */
          }
          if (epoch !== photoUrlCacheEpoch) return '';
        }

        const fullBlob = await global.ViajeCloud.downloadPhotoFullBlob(photo);
        if (epoch !== photoUrlCacheEpoch) return '';
        if (fullBlob && (typeof Blob === 'undefined' || fullBlob instanceof Blob || typeof fullBlob.arrayBuffer === 'function')) {
          if (!isReadOnly()) {
            try {
              await global.ViajeStorage.putPhoto(photo, {
                thumbBlob: (existing && existing.thumbBlob) || null,
                fullBlob
              });
            } catch (_storeErr) {
              /* ignore IndexedDB write errors */
            }
            if (epoch !== photoUrlCacheEpoch) return '';
          }
          if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
            const patch = {
              fullUrl: URL.createObjectURL(fullBlob),
              ownedFull: true
            };
            const prevEntry = state.photoUrlCache.get(photo.id);
            if ((!prevEntry || !prevEntry.thumbUrl) && existing && existing.thumbBlob) {
              patch.thumbUrl = URL.createObjectURL(existing.thumbBlob);
              patch.ownedThumb = true;
            }
            const entry = setPhotoCacheEntry(photo.id, patch);
            return entry.fullUrl;
          }
        }
      }
    } catch (_cloudErr) {
      /* silent fallback to thumb */
    }

    if (epoch !== photoUrlCacheEpoch) return '';
    return getPhotoThumbUrl(photo);
  }

  function setAiThumbCache(photoId, base64) {
    if (!photoId || !base64) return;
    if (state.aiThumbCache.has(photoId)) {
      state.aiThumbCache.delete(photoId);
    }
    state.aiThumbCache.set(photoId, base64);
    while (state.aiThumbCache.size > AI_THUMB_CACHE_MAX) {
      const oldestKey = state.aiThumbCache.keys().next().value;
      if (oldestKey === undefined) break;
      state.aiThumbCache.delete(oldestKey);
    }
  }

  async function ensureAiThumbBase64(photo) {
    if (!photo) return null;
    if (state.aiThumbCache.has(photo.id)) {
      const cached = state.aiThumbCache.get(photo.id);
      setAiThumbCache(photo.id, cached);
      return cached;
    }
    try {
      let sourceBlob = null;
      const rec = await global.ViajeStorage.getPhotoBlobs(photo.id);
      if (rec && (rec.fullBlob || rec.thumbBlob)) {
        sourceBlob = rec.fullBlob || rec.thumbBlob;
      } else if (photo.fullDataUrl || photo.thumbDataUrl) {
        const res = await fetch(photo.fullDataUrl || photo.thumbDataUrl);
        sourceBlob = await res.blob();
      }
      if (!sourceBlob) return null;
      if (global.ViajeExif && typeof global.ViajeExif.compressImageToBlobs === 'function') {
        const comp = await global.ViajeExif.compressImageToBlobs(sourceBlob);
        if (comp && comp.aiThumbBase64) {
          setAiThumbCache(photo.id, comp.aiThumbBase64);
          return comp.aiThumbBase64;
        }
      }
    } catch (_err) {
      return null;
    }
    return null;
  }

  // =========================================================================
  // PALETTE & TRIP RECORD MANAGEMENT
  // =========================================================================
  function applyPalette(paletteName, persistTrip) {
    const valid = ['editorial', 'nocturnal', 'mediterranean'];
    const next = valid.includes(paletteName) ? paletteName : 'editorial';
    state.palette = next;
    document.documentElement.setAttribute('data-palette', next);
    writeLocalPref(PALETTE_STORAGE_KEY, next);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', PALETTE_THEME_COLORS[next] || '#f7f3eb');
    }
    const statusBarMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (statusBarMeta) {
      statusBarMeta.setAttribute('content', next === 'editorial' ? 'default' : 'black-translucent');
    }

    document.querySelectorAll('[data-set-palette]').forEach((card) => {
      card.classList.toggle('selected', card.dataset.setPalette === next);
    });

    if (persistTrip && !isReadOnly()) {
      ensureTripRecord().then((trip) => {
        trip.globeTheme = next;
        trip.updatedAt = new Date().toISOString();
        return global.ViajeStorage.saveTrip(trip);
      }).catch(() => {});
    }
  }

  async function ensureTripRecord() {
    if (!state.trip) {
      const now = new Date().toISOString();
      state.trip = {
        id: makeId('trip'),
        title: 'Viaje a Europa',
        subtitle: '',
        globeTheme: state.palette,
        clusterRadiusKm: state.clusterRadiusKm,
        itineraryRanges: [],
        isPublic: false,
        shareToken: null,
        createdAt: now,
        updatedAt: now
      };
      if (!isReadOnly()) {
        await global.ViajeStorage.saveTrip(state.trip);
      }
    } else if (!Array.isArray(state.trip.itineraryRanges)) {
      state.trip.itineraryRanges = [];
    }
    return state.trip;
  }

  async function touchTripUpdatedAt() {
    if (!state.trip || isReadOnly()) return;
    state.trip.updatedAt = new Date().toISOString();
    await global.ViajeStorage.saveTrip(state.trip);
  }

  // =========================================================================
  // JOURNEY REBUILD & UI SYNCHRONIZATION
  // =========================================================================
  function findOnwardSegmentForStop(stops, idx, segments) {
    if (!Array.isArray(stops) || !Array.isArray(segments) || idx < 0 || idx >= stops.length - 1) {
      return null;
    }
    const cur = stops[idx];
    const next = stops[idx + 1];
    return (
      segments.find((s) => s && !s.isReturnArc && s.fromKey === cur.key && s.toKey === next.key) ||
      segments.find((s) => s && !s.isReturnArc && s.toKey === next.key) ||
      null
    );
  }

  function buildEnrichedJourney() {
    const itineraryRanges = (state.trip && Array.isArray(state.trip.itineraryRanges))
      ? state.trip.itineraryRanges
      : [];
    const journey = global.ViajeEngine.buildJourney({
      photos: state.photos,
      notes: state.notes,
      stopOverrides: state.stopOverrides,
      clusterRadiusKm: state.clusterRadiusKm,
      itineraryRanges,
      stopLocks: state.stopLocks
    });

    journey.stops = journey.stops.map((stop, idx, allStops) => {
      const isLockedShareStop = Boolean(state.readOnlyReason === 'share' && stop.isLocked);
      const coverPhoto = isLockedShareStop
        ? null
        : ((stop.coverPhotoId && stop.photos.find((p) => p && p.id === stop.coverPhotoId)) ||
          stop.photos[0] ||
          null);
      const coverThumbUrl = coverPhoto ? getPhotoThumbUrl(coverPhoto) : '';
      const dateLabel = formatStopDateRange(stop.startAt, stop.endAt);
      const nextSeg = findOnwardSegmentForStop(allStops, idx, journey.segments);
      return Object.assign({}, stop, {
        coverThumbUrl,
        dateLabel,
        nextLeg: nextSeg
          ? {
              mode: nextSeg.transport,
              label: nextSeg.transportLabel,
              routeName: nextSeg.transportLabel,
              km: nextSeg.km,
              stableKey: nextSeg.stableKey || '',
              fromKey: nextSeg.fromKey || stop.key,
              fromPlaceName: nextSeg.fromPlaceName || (nextSeg.from && nextSeg.from.placeName) || stop.placeName || '',
              fromBaseStop: nextSeg.fromBaseStop || null,
              toName: nextSeg.toName || '',
              toPlaceName: nextSeg.toPlaceName || nextSeg.toName || ''
            }
          : null
      });
    });

    journey.segments = journey.segments.map((seg) =>
      Object.assign({}, seg, {
        mode: seg.transport,
        label: seg.transportLabel,
        routeName: seg.transportLabel
      })
    );

    return journey;
  }

  function getFirstLockedStopIndex(stops) {
    if (state.readOnlyReason !== 'share') return -1;
    const list = Array.isArray(stops) ? stops : (state.journey ? state.journey.stops : []);
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].isLocked) return i;
    }
    return -1;
  }

  function showLockedGateToast(lockedStop) {
    const label = (lockedStop && (lockedStop.title || lockedStop.city)) || 'la parada bloqueada';
    showToast(`Completa el reto de ${label} para seguir avanzando.`, 3600);
  }

  function canVisitStopIndex(idx, stops) {
    const list = Array.isArray(stops) ? stops : (state.journey ? state.journey.stops : []);
    const firstLocked = getFirstLockedStopIndex(list);
    if (firstLocked < 0) return true;
    return idx <= firstLocked;
  }

  function getUnlockedMediaForStop(stop) {
    if (isReadOnly() || !stop) return [];
    const history = Array.isArray(state.ownerUnlockHistory) ? state.ownerUnlockHistory : [];
    const approved = history.filter((r) => r && r.status === 'approved');
    if (approved.length === 0) return [];
    const stopPlaceNorm = (global.ViajeEngine && typeof global.ViajeEngine.normalizePlaceKey === 'function')
      ? global.ViajeEngine.normalizePlaceKey(stop.placeName || stop.city || stop.title || '')
      : String(stop.placeName || stop.city || stop.title || '').toLowerCase().trim();
    return approved.filter((r) => {
      if (r.stopKey && stop.key && r.stopKey === stop.key) return true;
      if (r.placeNorm && stopPlaceNorm && r.placeNorm === stopPlaceNorm) return true;
      if (global.ViajeEngine && typeof global.ViajeEngine.matchStopLock === 'function') {
        const fakeLock = {
          id: r.lockId,
          stopKey: r.stopKey || null,
          placeNorm: r.placeNorm || '',
          isLocked: true
        };
        return Boolean(global.ViajeEngine.matchStopLock(stop, [fakeLock]));
      }
      return false;
    });
  }

  function refreshAllUI(flyToActive) {
    state.journey = buildEnrichedJourney();
    const stops = state.journey.stops;

    if (stops.length === 0) {
      state.activeStopKey = null;
    } else if (!state.activeStopKey || !stops.some((s) => s.key === state.activeStopKey)) {
      state.activeStopKey = stops[0].key;
    }

    if (state.globe) {
      state.globe.setTourMaxIndex(getFirstLockedStopIndex(stops));
      state.globe.setJourney(state.journey, state.activeStopKey);
      if (flyToActive && state.activeStopKey) {
        state.globe.setActiveStop(state.activeStopKey, { fly: true });
      }
    }

    updateTopBarAndBadges();
    renderWelcomeCard();
    renderRail();
    renderJournal();
    renderMobilePeekCard();

    if ($('upload-modal').classList.contains('open')) {
      renderReviewTray();
      renderItineraryRanges();
    }
    syncSharedLockPolling();
  }

  function updateTopBarAndBadges() {
    const stats = state.journey ? state.journey.stats : { totalKm: 0, stopCount: 0, pendingPhotoCount: 0, daySpan: 0 };
    const title = (state.trip && state.trip.title) ? state.trip.title : 'Viaje a Europa';
    $('brand-title').textContent = title;
    $('brand-meta').textContent = `${stats.totalKm.toLocaleString('es-CL')} km · ${stats.stopCount} ${stats.stopCount === 1 ? 'parada' : 'paradas'}`;

    const pendingCount = stats.pendingPhotoCount || 0;
    const rangesCount = (state.trip && Array.isArray(state.trip.itineraryRanges)) ? state.trip.itineraryRanges.length : 0;
    const railToggleBadge = $('rail-toggle-badge');
    const railPendingBtn = $('btn-open-review-from-rail');
    const railPendingCount = $('rail-pending-count');
    const uploadDot = $('upload-pending-dot');
    const reviewTabBadge = $('review-tab-badge');
    const rangesCountBadge = $('ranges-count-badge');

    if (railToggleBadge) {
      railToggleBadge.textContent = String(pendingCount);
      railToggleBadge.hidden = pendingCount === 0 || isReadOnly();
    }
    if (railPendingBtn && railPendingCount) {
      railPendingCount.textContent = String(pendingCount);
      railPendingBtn.hidden = pendingCount === 0 || isReadOnly();
    }
    if (uploadDot) {
      uploadDot.hidden = pendingCount === 0 || isReadOnly();
    }
    if (reviewTabBadge) {
      reviewTabBadge.textContent = String(pendingCount);
      reviewTabBadge.hidden = pendingCount === 0;
    }
    if (rangesCountBadge) {
      rangesCountBadge.textContent = String(rangesCount);
    }

    const spanLabel = $('rail-span-label');
    if (spanLabel) {
      spanLabel.textContent = stats.daySpan > 0 ? `${stats.daySpan} DÍAS` : '';
    }

    const readOnly = isReadOnly();
    const roPill = $('readonly-pill');
    const exitPreviewBtn = $('btn-exit-readonly-preview');
    if (roPill) roPill.hidden = !readOnly;
    if (exitPreviewBtn) exitPreviewBtn.hidden = !(state.previewReadOnly && !state.lockedReadOnly);

    const uploadBtn = $('btn-open-upload');
    const cpBtn = $('btn-open-checkpoint');
    if (uploadBtn) uploadBtn.hidden = readOnly;
    if (cpBtn) cpBtn.hidden = readOnly;

    document.querySelectorAll('[data-editable-only]').forEach((el) => {
      el.hidden = readOnly;
    });

    const previewLabel = $('label-readonly-preview');
    if (previewLabel) {
      previewLabel.textContent = state.previewReadOnly ? 'Salir de Solo Lectura' : 'Previsualizar Solo Lectura';
    }
    updateUnlockRequestsBadge();
  }

  function renderWelcomeCard() {
    const card = $('welcome-card');
    if (!card) return;
    const activePhotos = state.photos.filter((p) => p && !p.deletedAt);
    const activeNotes = state.notes.filter((n) => n && !n.deletedAt);
    const isEmpty = activePhotos.length === 0 && activeNotes.length === 0;
    card.hidden = !isEmpty || isReadOnly();
  }

  function groupStopsByCountryFallback(stops) {
    const groups = new Map();
    for (const s of (stops || [])) {
      const country = s.country || s.region || 'Otros destinos';
      const key = (s.countryCode || country).toUpperCase();
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          country,
          countryCode: s.countryCode || '',
          flag: s.flag || '',
          stops: []
        });
      }
      groups.get(key).stops.push(s);
    }
    return Array.from(groups.values());
  }

  function renderStopItemHtml(s, showCountryInSub) {
    const fallbackGlyph = s.isReturnToBase ? '↩' : s.indexLabel;
    const thumbHtml = s.coverThumbUrl
      ? `<img class="stop-thumb-sm" src="${escapeHtml(s.coverThumbUrl)}" alt="" loading="lazy" />`
      : `<div class="stop-thumb-sm stop-thumb-fallback ${s.isReturnToBase ? 'is-return' : ''}">${escapeHtml(fallbackGlyph)}</div>`;
    const photoCount = Array.isArray(s.photos) ? s.photos.length : 0;
    const subParts = [];
    if (showCountryInSub) {
      subParts.push(s.country || s.region || 'Ruta');
    }
    if (s.dateLabel) subParts.push(s.dateLabel);
    if (!showCountryInSub && photoCount > 0) {
      subParts.push(`${photoCount} ${photoCount === 1 ? 'foto' : 'fotos'}`);
    }

    const isExcursionChrono = Boolean(showCountryInSub && s.isExcursion);
    const isReturn = Boolean(s.isReturnToBase);
    const isLocked = Boolean(s.isLocked);
    const allStopsList = state.journey ? state.journey.stops : [];
    const thisStopIdx = allStopsList.findIndex((st) => st && st.key === s.key);
    const firstLockedIdx = getFirstLockedStopIndex(allStopsList);
    const isGated = Boolean(firstLockedIdx >= 0 && thisStopIdx > firstLockedIdx);
    const itemClasses = [
      'stop-item',
      s.key === state.activeStopKey ? 'active' : '',
      isExcursionChrono ? 'is-excursion' : '',
      isReturn ? 'is-return-to-base' : '',
      isLocked ? 'is-locked' : '',
      isGated ? 'is-gated' : ''
    ].filter(Boolean).join(' ');

    let editorialSubHtml = '';
    if (isReturn) {
      editorialSubHtml = `<div class="stop-sub stop-editorial-sub">Regreso desde ${escapeHtml(s.returnFrom || 'excursión')}</div>`;
    } else if (isExcursionChrono) {
      editorialSubHtml = `<div class="stop-sub stop-editorial-sub">Excursión desde ${escapeHtml(s.parentStopName || 'base')}</div>`;
    }

    const subText = isLocked
      ? 'Bloqueada · Reto pendiente'
      : (isGated ? 'Completa el reto anterior' : (subParts.join(' · ') || 'Ruta'));

    return `
      <div class="${itemClasses}" data-stop-key="${escapeHtml(s.key)}">
        <div class="stop-num">${escapeHtml(s.indexLabel)}</div>
        ${thumbHtml}
        <div class="stop-info">
          <div class="stop-city">${escapeHtml(s.title)}</div>
          ${editorialSubHtml}
          ${(!isReturn || isLocked || isGated) ? `<div class="stop-sub">${escapeHtml(subText)}</div>` : ''}
        </div>
        ${(isLocked || isGated) ? `<span class="stop-lock-pill" title="Parada bloqueada" aria-label="Parada bloqueada">${ICONS.lock}</span>` : ''}
      </div>
    `;
  }

  function renderRail() {
    const el = $('rail-list');
    if (!el) return;
    const stops = state.journey ? state.journey.stops : [];

    document.querySelectorAll('#rail-view-switch [data-rail-view]').forEach((btn) => {
      const isAct = btn.dataset.railView === state.railView;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });

    if (stops.length === 0) {
      el.innerHTML = `
        <div class="review-empty">
          Aún no hay paradas en la ruta.<br/>
          Sube tus fotos o añade una parada manual para comenzar.
        </div>
      `;
      return;
    }

    if (state.railView === 'country') {
      const segments = state.journey ? state.journey.segments : [];
      const rawGroups = (global.ViajeEngine && typeof global.ViajeEngine.groupStopsByCountry === 'function')
        ? global.ViajeEngine.groupStopsByCountry(stops, segments)
        : groupStopsByCountryFallback(stops);

      el.innerHTML = rawGroups.map((g, idx) => {
        const groupStops = Array.isArray(g.stops)
          ? g.stops.map((item) => (typeof item === 'string' ? stops.find((st) => st.key === item) : item)).filter(Boolean)
          : [];
        const countryName = g.country || g.name || 'Otros destinos';
        const countryKey = String(g.key || `${g.countryCode || countryName}::${idx}`);
        const flag = g.flag || (groupStops[0] && groupStops[0].flag) || '';
        const stopCount = Number.isFinite(g.stopCount) ? g.stopCount : groupStops.length;
        const photoCount = Number.isFinite(g.photoCount)
          ? g.photoCount
          : groupStops.reduce((sum, st) => sum + (Array.isArray(st.photos) ? st.photos.length : 0), 0);
        const isCollapsed = state.collapsedCountries.has(countryKey);

        return `
          <section class="country-chapter ${isCollapsed ? 'is-collapsed' : ''}">
            <button class="country-chapter-head" type="button" data-toggle-country="${escapeHtml(countryKey)}" aria-expanded="${!isCollapsed}">
              <div class="country-chapter-info">
                <div class="country-chapter-title">
                  ${flag ? `<span>${escapeHtml(flag)}</span>` : ''}
                  <span class="country-chapter-name">${escapeHtml(countryName)}</span>
                </div>
                <div class="country-chapter-meta">${stopCount} ${stopCount === 1 ? 'parada' : 'paradas'} · ${photoCount} ${photoCount === 1 ? 'foto' : 'fotos'}</div>
              </div>
              <span class="country-chapter-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
            </button>
            <div class="country-chapter-stops" ${isCollapsed ? 'hidden' : ''}>
              ${groupStops.map((s) => renderStopItemHtml(s, false)).join('')}
            </div>
          </section>
        `;
      }).join('');

      el.querySelectorAll('[data-toggle-country]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.toggleCountry;
          if (state.collapsedCountries.has(key)) {
            state.collapsedCountries.delete(key);
          } else {
            state.collapsedCountries.add(key);
          }
          renderRail();
        });
      });
    } else {
      const readOnly = isReadOnly();
      el.innerHTML = stops.map((s) => {
        const leg = s.nextLeg;
        const legColor = leg ? `var(--route-${leg.mode}, var(--accent))` : '';
        const legFromSuffix = leg && leg.fromBaseStop ? ` desde ${escapeHtml(leg.fromBaseStop)}` : '';
        const legContent = leg ? `${ICONS[leg.mode] || ''} <span>${escapeHtml(leg.label)}${legFromSuffix} · ${leg.km.toLocaleString('es-CL')} km</span>` : '';
        return `
          ${renderStopItemHtml(s, true)}
          ${leg ? `
            <div class="leg-connector">
              <div class="leg-line" style="background:${legColor}"></div>
              ${!readOnly ? `
                <button class="leg-pill is-clickable" type="button"
                  data-cycle-leg="${escapeHtml(leg.fromKey || s.key)}"
                  data-stable-leg="${escapeHtml(leg.stableKey || '')}"
                  data-to-name="${escapeHtml(leg.toName || '')}"
                  data-to-place="${escapeHtml(leg.toPlaceName || leg.toName || '')}"
                  data-from-title="${escapeHtml(leg.fromBaseStop || s.title || s.placeName || '')}"
                  data-current-mode="${escapeHtml(leg.mode)}"
                  style="color:${legColor}"
                  title="Toca para cambiar vehículo">
                  ${legContent}
                </button>
              ` : `
                <span class="leg-pill" style="color:${legColor}">${legContent}</span>
              `}
            </div>
          ` : ''}
        `;
      }).join('');

      el.querySelectorAll('[data-cycle-leg]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (isReadOnly()) return;
          const TRANSPORT_CYCLE = ['car', 'bus', 'train', 'flight', 'local'];
          const fromKey = btn.dataset.cycleLeg;
          const stableKey = btn.dataset.stableLeg;
          const toName = btn.dataset.toName || '';
          const toPlaceName = btn.dataset.toPlace || toName;
          const fromTitle = btn.dataset.fromTitle || fromKey;
          const currentMode = btn.dataset.currentMode || '';
          const curIdx = TRANSPORT_CYCLE.indexOf(currentMode);
          const nextMode = TRANSPORT_CYCLE[(curIdx + 1) % TRANSPORT_CYCLE.length];

          if (stableKey) {
            const prevStable = state.stopOverrides[stableKey] || {};
            state.stopOverrides[stableKey] = Object.assign({}, prevStable, { nextTransport: nextMode });
          }
          if (fromKey) {
            const prevFrom = state.stopOverrides[fromKey] || {};
            const toPlaceKey = (toPlaceName && global.ViajeEngine && typeof global.ViajeEngine.normalizeLegKeyPart === 'function')
              ? global.ViajeEngine.normalizeLegKeyPart(toPlaceName)
              : undefined;
            state.stopOverrides[fromKey] = Object.assign({}, prevFrom, {
              nextTransport: nextMode,
              nextTransportTo: toPlaceKey
            });
          }

          await global.ViajeStorage.saveStopOverrides(state.stopOverrides);
          await touchTripUpdatedAt();
          refreshAllUI(false);

          const modeInfo = global.ViajeEngine && global.ViajeEngine.TRANSPORT_MODES && global.ViajeEngine.TRANSPORT_MODES[nextMode];
          const modeLabel = (modeInfo && modeInfo.label) || nextMode;
          showToast(`${fromTitle}${toName ? ' → ' + toName : ''}: ${modeLabel}`);
        });
      });
    }

    el.querySelectorAll('[data-stop-key]').forEach((row) => {
      row.addEventListener('click', () => {
        if (state.globe && state.globe.isTourPlaying()) state.globe.pauseTour('read-journal');
        selectStop(row.dataset.stopKey, true);
        if (isMobile()) setMobileView('map');
      });
    });
  }

  function renderMobilePeekCard() {
    const peekEl = $('mobile-peek-card');
    if (!peekEl) return;
    const stops = state.journey ? state.journey.stops : [];
    const s = stops.find((x) => x.key === state.activeStopKey) || stops[0] || null;
    const tourActive = state.globe ? state.globe.isTourActive() : false;

    if (!s) {
      peekEl.classList.add('hidden-peek');
      return;
    }

    const thumbEl = $('peek-thumb');
    const fallbackEl = $('peek-thumb-fallback');
    if (s.isLocked) {
      thumbEl.hidden = true;
      thumbEl.removeAttribute('src');
      fallbackEl.hidden = false;
      fallbackEl.innerHTML = ICONS.lock;
      $('peek-kicker').textContent = `PARADA ${s.indexLabel} · BLOQUEADA`;
      $('peek-city').textContent = s.title;
      $('peek-sub').textContent = 'Toca para ver el reto de desbloqueo';
    } else {
      if (s.coverThumbUrl) {
        thumbEl.src = s.coverThumbUrl;
        thumbEl.hidden = false;
        fallbackEl.hidden = true;
      } else {
        thumbEl.hidden = true;
        fallbackEl.hidden = false;
        fallbackEl.textContent = s.indexLabel;
      }

      $('peek-kicker').textContent = `PARADA ${s.indexLabel}${s.country ? ' · ' + s.country.toUpperCase() : ''}`;
      $('peek-city').textContent = s.title;
      $('peek-sub').textContent = s.isReturnToBase
        ? `Regreso desde ${s.returnFrom || 'excursión'}${s.dateLabel ? ' · ' + s.dateLabel : ''}`
        : (s.isExcursion && s.parentStopName
            ? `Excursión desde ${s.parentStopName} · ${s.photos.length} foto(s) · ${s.dateLabel}`
            : `${s.notes.length} relato(s) · ${s.photos.length} foto(s) · ${s.dateLabel}`);
    }

    const shouldHide = state.mobileView !== 'map' || tourActive;
    peekEl.classList.toggle('hidden-peek', shouldHide);
  }

  function buildJournalSubDestFilters(stop) {
    if (!stop || !Array.isArray(stop.photos) || stop.photos.length === 0) return [];
    const norm = (v) => (global.ViajeGeo && typeof global.ViajeGeo.normalizeText === 'function')
      ? global.ViajeGeo.normalizeText(v)
      : String(v || '').trim().toLowerCase();
    const stopPlace = stop.placeName || stop.title || 'Ciudad';
    const stopPlaceNorm = norm(stopPlace);
    const mainLabel = `${stopPlace} ciudad`;

    if (Array.isArray(stop.subDestinations) && stop.subDestinations.length > 0) {
      const chips = [];
      const seenKeys = new Set();
      stop.subDestinations.forEach((entry, idx) => {
        if (!entry) return;
        const isStr = typeof entry === 'string';
        const label = isStr ? entry.trim() : String(entry.label || entry.name || entry.subPlace || entry.key || '').trim();
        if (!label) return;
        const rawKey = isStr ? label : String(entry.key || entry.id || label);
        const key = `sd:${rawKey}:${idx}`;
        if (seenKeys.has(norm(label))) return;
        seenKeys.add(norm(label));

        const isMainEntry = !isStr && Boolean(entry.isMain || entry.isPrimary || entry.isCityCenter);
        const labelNorm = norm(label);
        const subNorm = !isStr && entry.subPlace ? norm(entry.subPlace) : labelNorm;
        let matchFn;
        if (!isStr && Array.isArray(entry.photoIds)) {
          const idSet = new Set(entry.photoIds);
          matchFn = (p) => idSet.has(p.id);
        } else if (isMainEntry || labelNorm === norm(mainLabel) || labelNorm === stopPlaceNorm) {
          matchFn = (p) => !p.subPlace || norm(p.subPlace) === stopPlaceNorm || norm(p.subPlace) === labelNorm;
        } else {
          matchFn = (p) => norm(p.subPlace) === subNorm || norm(p.placeName) === subNorm;
        }

        const matchedCount = stop.photos.filter(matchFn).length;
        const count = !isStr && Number.isFinite(Number(entry.count ?? entry.photoCount))
          ? Number(entry.count ?? entry.photoCount)
          : matchedCount;
        if (count > 0) {
          chips.push({ key, label, count, matchFn });
        }
      });

      const unmatchedPhotos = stop.photos.filter((p) => !chips.some((c) => c.matchFn(p)));
      if (chips.length === 1 && unmatchedPhotos.length > 0) {
        const prevMatchers = chips.slice();
        chips.unshift({
          key: '__MAIN__',
          label: mainLabel,
          count: unmatchedPhotos.length,
          matchFn: (p) => !prevMatchers.some((c) => c.matchFn(p))
        });
      }
      return chips.length >= 2 ? chips : [];
    }

    const mainPhotos = [];
    const subGroups = new Map();
    for (const p of stop.photos) {
      const sp = p && p.subPlace ? String(p.subPlace).trim() : '';
      const spNorm = norm(sp);
      if (!sp || spNorm === stopPlaceNorm) {
        mainPhotos.push(p);
      } else {
        if (!subGroups.has(spNorm)) {
          subGroups.set(spNorm, { key: `sub:${spNorm}`, label: sp, count: 0, spNorm });
        }
        subGroups.get(spNorm).count += 1;
      }
    }

    if (subGroups.size === 0) return [];

    const chips = [];
    if (mainPhotos.length > 0) {
      chips.push({
        key: '__MAIN__',
        label: mainLabel,
        count: mainPhotos.length,
        matchFn: (p) => !p.subPlace || norm(p.subPlace) === stopPlaceNorm
      });
    }
    for (const grp of subGroups.values()) {
      chips.push({
        key: grp.key,
        label: grp.label,
        count: grp.count,
        matchFn: (p) => norm(p.subPlace) === grp.spNorm
      });
    }
    return chips.length >= 2 ? chips : [];
  }

  function updateBatchBar() {
    const bar = $('journal-batch-bar');
    const sheet = $('journal-sheet');
    if (!bar) return;
    const journalVisible = isMobile()
      ? state.mobileView === 'journal'
      : Boolean(state.desktopPanels && state.desktopPanels.journal);
    const show = Boolean(state.journalSelectMode && !isReadOnly() && journalVisible);
    bar.hidden = !show;
    if (sheet) sheet.classList.toggle('has-batch-bar', show);
    const count = state.selectedPhotoIds.size;
    const countEl = $('batch-bar-count');
    if (countEl) countEl.textContent = `${count} sel.`;
    const disabled = count === 0;
    ['btn-batch-place', 'btn-batch-date', 'btn-batch-confirm', 'btn-batch-delete'].forEach((id) => {
      const btn = $(id);
      if (btn) btn.disabled = disabled;
    });
  }

  function exitJournalSelectMode() {
    state.journalSelectMode = false;
    state.selectedPhotoIds.clear();
    updateBatchBar();
  }

  function renderJournal() {
    const box = $('journal-content');
    if (!box) return;
    const stops = state.journey ? state.journey.stops : [];
    const s = stops.find((x) => x.key === state.activeStopKey) || stops[0] || null;

    if (!s) {
      state.lastJournalStopKey = null;
      state.journalVisibleCount = JOURNAL_PAGE_SIZE;
      exitJournalSelectMode();
      box.innerHTML = `
        <div class="stop-hero">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span class="eyebrow" style="color:var(--accent)">DIARIO EDITORIAL</span>
            <button class="btn btn-icon sheet-close-btn" type="button" data-close-sheets aria-label="Cerrar diario" style="width:34px;height:34px;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
          <h2 class="stop-hero-title" style="padding-right:0;">Sin paradas activas</h2>
          <p class="muted-text" style="margin:6px 0 0;">Sube fotografías o carga el viaje de ejemplo para explorar el diario parada por parada.</p>
        </div>
      `;
      box.querySelector('[data-close-sheets]')?.addEventListener('click', () => setMobileView('map'));
      return;
    }

    if (state.lastJournalStopKey !== s.key) {
      state.lastJournalStopKey = s.key;
      state.journalSelectMode = false;
      state.selectedPhotoIds.clear();
      state.journalVisibleCount = JOURNAL_PAGE_SIZE;
    }

    const totalStr = String(stops.length).padStart(2, '0');
    const readOnly = isReadOnly();
    const isLockedShareView = Boolean(readOnly && state.readOnlyReason === 'share' && s.isLocked);

    if (isLockedShareView) {
      exitJournalSelectMode();
      const lockInfo = s.lockInfo || {};
      const lockPhotoCount = Number(lockInfo.photoCount) || 0;
      const clueText = lockInfo.clueText || 'Envía una foto para solicitar el desbloqueo de esta parada.';
      const tile3Html = lockPhotoCount > 2
        ? `<div class="mystery-tile has-count">+${lockPhotoCount - 2}</div>`
        : `<div class="mystery-tile">${ICONS.imagePlaceholder}</div>`;
      const isRejected = !lockInfo.hasPendingRequest && (
        lockInfo.lastRequestStatus === 'rejected' ||
        isClientRejectedLock(lockInfo.id)
      );

      box.innerHTML = `
        <div class="stop-hero">
          <svg class="passport-stamp" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <circle cx="50" cy="50" r="44" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/>
            <circle cx="50" cy="50" r="36" stroke="currentColor" stroke-width="1"/>
            <text x="50" y="42" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="11" font-weight="700" letter-spacing="2">${escapeHtml(s.code || 'STP')}</text>
            <line x1="22" y1="50" x2="78" y2="50" stroke="currentColor" stroke-width="1"/>
            <text x="50" y="65" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="9" letter-spacing="1">PARADA ${escapeHtml(s.indexLabel)}</text>
          </svg>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div class="eyebrow" style="color:var(--accent);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              PARADA ${escapeHtml(s.indexLabel)}${s.country ? ' · ' + escapeHtml(s.country.toUpperCase()) : ''}
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
              <div class="journal-stepper" aria-label="Navegar paradas">
                <button type="button" class="stepper-btn" data-step-stop="-1" aria-label="Parada anterior">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
                </button>
                <span class="stepper-count">${escapeHtml(s.indexLabel)} / ${totalStr}</span>
                <button type="button" class="stepper-btn" data-step-stop="1" aria-label="Siguiente parada">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
                </button>
              </div>
              <button class="btn btn-icon sheet-close-btn" type="button" data-close-sheets aria-label="Cerrar diario" style="position:relative;z-index:2;width:34px;height:34px;">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
          </div>

          <div class="stop-title-row">
            <h2 class="stop-hero-title">${escapeHtml(s.title)}</h2>
          </div>

          <div class="coord-row">
            <span>${escapeHtml(s.dms || global.ViajeGeo.formatDMS(s.lat, s.lng))}</span>
            <span>·</span>
            <span>${escapeHtml(s.dateLabel)}</span>
          </div>
        </div>

        <section class="lock-card" aria-label="Parada bloqueada">
          <div class="lock-seal" aria-hidden="true">${ICONS.lockLg}</div>
          <h3 class="lock-heading">Esta parada está guardada bajo llave</h3>
          <p class="lock-clue">${escapeHtml(clueText)}</p>

          <div class="mystery-grid" aria-hidden="true">
            <div class="mystery-tile">${ICONS.imagePlaceholder}</div>
            <div class="mystery-tile">${ICONS.imagePlaceholder}</div>
            ${tile3Html}
          </div>

          ${lockInfo.hasPendingRequest ? `
            <div class="lock-waiting-note" role="status">
              <p class="lock-waiting-text">Solicitud enviada. Esperando confirmación para abrir ${escapeHtml(s.title)}.</p>
              <button id="btn-check-unlock-status" class="btn btn-sm" type="button">
                ${ICONS.refresh}
                <span>Comprobar estado</span>
              </button>
            </div>
          ` : (isRejected ? `
            <div class="lock-rejected-note" role="status">
              <div class="lock-rejected-head">
                <span class="lock-rejected-icon" aria-hidden="true">${ICONS.alertCircle}</span>
                <p class="lock-rejected-text">Tu foto anterior fue rechazada. Sube otra foto para intentar desbloquear ${escapeHtml(s.title)}.</p>
              </div>
              <button id="btn-check-unlock-status" class="btn btn-sm" type="button">
                ${ICONS.refresh}
                <span>Comprobar estado</span>
              </button>
            </div>
          ` : '')}

          <div class="lock-form">
            <input id="unlock-msg-input" class="input-clean" type="text" maxlength="500" value="${escapeHtml((lockInfo.id && state._unlockDraftMessages && state._unlockDraftMessages[lockInfo.id]) || '')}" placeholder="Añade un mensaje opcional..." ${state.unlockSubmitting ? 'disabled' : ''} />
            <label class="btn btn-primary file-overlay-btn">
              ${ICONS.camera}
              <span>${state.unlockSubmitting ? 'Enviando archivo...' : 'Subir foto o video para desbloquear'}</span>
              <input id="unlock-photo-input" type="file" accept="image/*,video/*" ${state.unlockSubmitting ? 'disabled' : ''} />
            </label>
          </div>
        </section>
      `;

      box.querySelectorAll('[data-step-stop]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          stepStop(Number(btn.dataset.stepStop));
        });
      });

      box.querySelector('[data-close-sheets]')?.addEventListener('click', () => setMobileView('map'));

      box.querySelector('#unlock-msg-input')?.addEventListener('input', (e) => {
        if (!lockInfo.id) return;
        state._unlockDraftMessages = state._unlockDraftMessages || {};
        const val = String(e.target.value || '');
        if (val) state._unlockDraftMessages[lockInfo.id] = val;
        else delete state._unlockDraftMessages[lockInfo.id];
      });

      box.querySelector('#btn-check-unlock-status')?.addEventListener('click', async () => {
        const btn = box.querySelector('#btn-check-unlock-status');
        if (btn) btn.disabled = true;
        const wasPending = Boolean(lockInfo.hasPendingRequest || lockInfo.lastRequestStatus === 'pending');
        try {
          const unlocked = await refreshSharedTripState(s);
          if (unlocked) {
            showToast(`¡Parada desbloqueada: ${s.title}!`);
          } else {
            const refreshedStop = state.journey && state.journey.stops
              ? state.journey.stops.find((x) => x && x.key === state.activeStopKey)
              : null;
            const refreshedLock = refreshedStop && refreshedStop.lockInfo ? refreshedStop.lockInfo : null;
            if (
              wasPending &&
              refreshedLock &&
              refreshedLock.id &&
              !refreshedLock.hasPendingRequest &&
              !refreshedLock.lastRequestStatus
            ) {
              markClientRejectedLock(refreshedLock.id);
              renderJournal();
            }
            const stopTitle = (refreshedStop && refreshedStop.title) || s.title;
            if (
              refreshedLock &&
              !refreshedLock.hasPendingRequest &&
              (refreshedLock.lastRequestStatus === 'rejected' || isClientRejectedLock(refreshedLock.id))
            ) {
              showRejectedPhotoAlertBanner(refreshedLock, refreshedStop ? refreshedStop.key : s.key, stopTitle);
              showToast(`Tu foto para ${stopTitle} fue rechazada · sube otra foto`, 4500);
            } else if (refreshedLock && refreshedLock.hasPendingRequest) {
              showToast('Aún esperando confirmación');
            } else {
              showToast('Esta parada sigue bloqueada · sube otra foto');
            }
          }
        } catch (err) {
          showToast(err && err.message ? err.message : 'No se pudo comprobar el estado', 4500);
        } finally {
          if (btn && btn.isConnected) btn.disabled = false;
        }
      });

      box.querySelector('#unlock-photo-input')?.addEventListener('change', async (e) => {
        const inputEl = e.target;
        const file = inputEl.files && inputEl.files[0];
        inputEl.value = '';
        if (!file || state.unlockSubmitting) return;
        if (!state.shareToken || !state.trip || !lockInfo.id) {
          showToast('No se encontró la información del candado.', 4500);
          return;
        }
        const maxBytes = (global.ViajeCloud && global.ViajeCloud.MAX_UNLOCK_MEDIA_BYTES) || (50 * 1024 * 1024);
        if (typeof file.size === 'number' && file.size > maxBytes) {
          showToast('El archivo supera el límite de 50 MB. Comprime o recorta el video e inténtalo de nuevo.', 5000);
          return;
        }
        const isVideoUpload = Boolean(
          global.ViajeCloud && typeof global.ViajeCloud.isVideoPathOrMime === 'function'
            ? global.ViajeCloud.isVideoPathOrMime(file.name, file.type)
            : /^video\//i.test(String(file.type || '')) || /\.(mp4|mov|webm|m4v)$/i.test(String(file.name || ''))
        );

        const msgVal = String(box.querySelector('#unlock-msg-input')?.value || '').trim();
        state._unlockDraftMessages = state._unlockDraftMessages || {};
        if (msgVal) state._unlockDraftMessages[lockInfo.id] = msgVal;
        else delete state._unlockDraftMessages[lockInfo.id];
        state.unlockSubmitting = true;
        renderJournal();

        try {
          let photoBlob = file;
          if (!isVideoUpload && global.ViajeExif && typeof global.ViajeExif.compressImageToBlobs === 'function') {
            try {
              const comp = await global.ViajeExif.compressImageToBlobs(file, {
                maxFullDim: 1200,
                skipAiThumb: true,
                rejectPureBlack: false
              });
              if (comp && comp.fullBlob && comp.fullBlob.size > 0) {
                photoBlob = comp.fullBlob;
              }
            } catch (_compErr) {
              if (typeof global.ViajeExif.processPhotoFile === 'function') {
                try {
                  const proc = await global.ViajeExif.processPhotoFile(file, {
                    skipAiThumb: true,
                    maxFullDim: 1200
                  });
                  if (proc && proc.fullBlob && proc.fullBlob.size > 0) {
                    photoBlob = proc.fullBlob;
                  }
                } catch (_procErr) {
                  photoBlob = file;
                }
              } else {
                photoBlob = file;
              }
            }
          }

          await global.ViajeCloud.submitUnlockRequest({
            shareToken: state.shareToken,
            lockId: lockInfo.id,
            tripId: state.trip.id,
            message: msgVal,
            photoBlob
          });

          if (state._unlockDraftMessages) {
            delete state._unlockDraftMessages[lockInfo.id];
          }
          clearClientRejectedLock(lockInfo.id);
          if (state._activeUnlockAlertLockId === lockInfo.id) {
            hideUnlockAlertBanner();
          }
          lockInfo.hasPendingRequest = true;
          lockInfo.lastRequestStatus = 'pending';
          const lockMatch = state.stopLocks.find((l) => l && l.id === lockInfo.id);
          if (lockMatch) {
            lockMatch.hasPendingRequest = true;
            lockMatch.lastRequestStatus = 'pending';
          }

          state.unlockSubmitting = false;
          renderJournal();
          syncSharedLockPolling();
          showToast(isVideoUpload ? 'Video enviado · Esperando confirmación' : 'Foto enviada · Esperando confirmación');
        } catch (err) {
          state.unlockSubmitting = false;
          renderJournal();
          showToast(err && err.message ? err.message : 'No se pudo enviar el archivo', 4500);
        }
      });

      updateBatchBar();
      return;
    }

    const visibleNotes = readOnly ? s.notes.filter((n) => !n.isPrivate && !n.private) : s.notes;
    const sIdx = stops.indexOf(s);
    const nextSeg = findOnwardSegmentForStop(stops, sIdx, state.journey.segments);
    const currentTransport = (nextSeg && nextSeg.transport) || (state.stopOverrides[s.key] && state.stopOverrides[s.key].nextTransport) || '';

    const hasPublicShare = Boolean(!readOnly && state.trip && state.trip.isPublic && state.trip.shareToken);
    const existingLock = (!readOnly && global.ViajeEngine && typeof global.ViajeEngine.matchStopLock === 'function')
      ? global.ViajeEngine.matchStopLock(s, state.stopLocks)
      : null;
    const isStopCurrentlyLocked = Boolean(existingLock && existingLock.isLocked && !existingLock.unlockedAt);
    const wasStopUnlocked = Boolean(existingLock && existingLock.isLocked && existingLock.unlockedAt);
    const lockStateLabel = isStopCurrentlyLocked ? 'Bloqueada' : (wasStopUnlocked ? 'Desbloqueada' : 'Abierta');
    const lockStateClass = isStopCurrentlyLocked ? 'is-locked' : (wasStopUnlocked ? 'is-unlocked' : '');

    const subFilters = buildJournalSubDestFilters(s);
    if (state.journalSubFilter.stopKey !== s.key) {
      state.journalSubFilter = { stopKey: s.key, value: 'ALL' };
      state.journalVisibleCount = JOURNAL_PAGE_SIZE;
    }
    const activeChip = subFilters.find((f) => f.key === state.journalSubFilter.value) || null;
    const activeFilterKey = activeChip ? activeChip.key : 'ALL';
    if (!activeChip && state.journalSubFilter.value !== 'ALL') {
      state.journalSubFilter.value = 'ALL';
      state.journalVisibleCount = JOURNAL_PAGE_SIZE;
    }
    const filteredPhotos = activeChip ? s.photos.filter(activeChip.matchFn) : s.photos;
    const totalFiltered = filteredPhotos.length;
    const visibleLimit = Math.max(JOURNAL_PAGE_SIZE, Number(state.journalVisibleCount) || JOURNAL_PAGE_SIZE);
    const visiblePhotos = filteredPhotos.slice(0, visibleLimit);

    const stopPhotoIds = new Set(s.photos.map((p) => p.id));
    for (const pid of Array.from(state.selectedPhotoIds)) {
      if (!stopPhotoIds.has(pid)) state.selectedPhotoIds.delete(pid);
    }
    if (readOnly || filteredPhotos.length === 0) {
      state.journalSelectMode = false;
      if (readOnly) state.selectedPhotoIds.clear();
    }
    const showSelectControls = !readOnly && filteredPhotos.length > 0;
    const allFilteredSelected = showSelectControls && filteredPhotos.every((p) => state.selectedPhotoIds.has(p.id));
    const remainingCount = Math.max(0, totalFiltered - visiblePhotos.length);
    const nextBatchCount = Math.min(JOURNAL_PAGE_SIZE, remainingCount);

    box.innerHTML = `
      <div class="stop-hero">
        <svg class="passport-stamp" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="50" cy="50" r="44" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/>
          <circle cx="50" cy="50" r="36" stroke="currentColor" stroke-width="1"/>
          <text x="50" y="42" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="11" font-weight="700" letter-spacing="2">${escapeHtml(s.code || 'STP')}</text>
          <line x1="22" y1="50" x2="78" y2="50" stroke="currentColor" stroke-width="1"/>
          <text x="50" y="65" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="9" letter-spacing="1">PARADA ${escapeHtml(s.indexLabel)}</text>
        </svg>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="eyebrow" style="color:var(--accent);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            PARADA ${escapeHtml(s.indexLabel)}${s.country ? ' · ' + escapeHtml(s.country.toUpperCase()) : ''}
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <div class="journal-stepper" aria-label="Navegar paradas">
              <button type="button" class="stepper-btn" data-step-stop="-1" aria-label="Parada anterior">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
              </button>
              <span class="stepper-count">${escapeHtml(s.indexLabel)} / ${totalStr}</span>
              <button type="button" class="stepper-btn" data-step-stop="1" aria-label="Siguiente parada">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
              </button>
            </div>
            <button class="btn btn-icon sheet-close-btn" type="button" data-close-sheets aria-label="Cerrar diario" style="position:relative;z-index:2;width:34px;height:34px;">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </div>

        <div class="stop-title-row">
          <h2 class="stop-hero-title">${escapeHtml(s.title)}</h2>
          ${!readOnly ? `
            <button id="btn-edit-stop-title" class="icon-inline-btn" type="button" title="Editar nombre de parada" aria-label="Editar nombre de parada">
              ${ICONS.edit}
            </button>
          ` : ''}
        </div>

        <div class="coord-row">
          <span>${escapeHtml(s.dms || global.ViajeGeo.formatDMS(s.lat, s.lng))}</span>
          <span>·</span>
          <span>${escapeHtml(s.dateLabel)}</span>
        </div>

        ${s.isReturnToBase ? `
          <div class="subplaces-row">
            <span class="subplace-chip">Regreso desde ${escapeHtml(s.returnFrom || 'excursión')}</span>
          </div>
        ` : (s.isExcursion && s.parentStopName ? `
          <div class="subplaces-row">
            <span class="subplace-chip">Excursión desde ${escapeHtml(s.parentStopName)}</span>
          </div>
        ` : '')}

        ${Array.isArray(s.subPlaces) && s.subPlaces.length > 0 ? `
          <div class="subplaces-row">
            <span class="subplaces-label">Lugares:</span>
            ${s.subPlaces.map((sp) => `<span class="subplace-chip">${escapeHtml(sp)}</span>`).join('')}
          </div>
        ` : ''}

        ${nextSeg ? `
          <div class="transport-bar">
            <span class="eyebrow">${nextSeg.fromBaseStop ? `Desde ${escapeHtml(nextSeg.fromBaseStop)} hacia ` : 'Hacia '}${escapeHtml(nextSeg.toName)} (${nextSeg.km.toLocaleString('es-CL')} km)</span>
            ${!readOnly ? `
              <select id="select-next-transport" class="transport-select" aria-label="Transporte del siguiente tramo">
                ${Object.entries(global.ViajeEngine.TRANSPORT_MODES).map(([modeKey, info]) => `
                  <option value="${modeKey}" ${currentTransport === modeKey ? 'selected' : ''}>${escapeHtml(info.label)}</option>
                `).join('')}
              </select>
            ` : `
              <span class="eyebrow" style="color:var(--accent)">${escapeHtml(nextSeg.transportLabel)}</span>
            `}
          </div>
        ` : ''}
      </div>

      ${!readOnly ? `
        <section class="owner-lock-section">
          <details class="owner-lock-box">
            <summary class="owner-lock-summary">
              <span class="owner-lock-summary-left">
                ${ICONS.lock}
                <span>Candado para compartir</span>
              </span>
              <span class="owner-lock-summary-right">
                <span class="owner-lock-state ${lockStateClass}">${escapeHtml(lockStateLabel)}</span>
                <span class="owner-lock-chevron" aria-hidden="true">${ICONS.chevronDown}</span>
              </span>
            </summary>
            <div class="owner-lock-body">
              ${hasPublicShare ? `
                <label class="owner-lock-switch-row" for="owner-stop-lock-toggle">
                  <span>Bloquear parada para tu pareja</span>
                  <input id="owner-stop-lock-toggle" class="owner-lock-switch" type="checkbox" ${isStopCurrentlyLocked ? 'checked' : ''} />
                </label>
                <textarea id="owner-stop-lock-clue" class="input-clean textarea-clean" rows="2" placeholder="Pista o reto para tu pareja (ej: Sácate una foto frente al monumento)...">${escapeHtml(existingLock ? (existingLock.clueText || '') : '')}</textarea>
                <div class="owner-lock-actions">
                  <button id="btn-save-stop-lock" class="btn btn-primary btn-sm" type="button">Guardar candado</button>
                </div>
              ` : `
                <p class="muted-text" style="margin:0;">Activa el Enlace público en <strong>Ajustes → Nube</strong> para usar candados.</p>
              `}
            </div>
          </details>
        </section>
      ` : ''}

      ${(() => {
        const stopMemories = !readOnly ? getUnlockedMediaForStop(s) : [];
        if (stopMemories.length === 0) return '';
        return `
          <section class="owner-unlock-memories" aria-label="Recuerdos enviados solo para ti">
            <details class="owner-lock-details">
              <summary class="owner-lock-summary">
                <span class="owner-lock-summary-left">
                  ${ICONS.lock}
                  <span>Solo para ti · Envíos de esta parada (${stopMemories.length})</span>
                </span>
              </summary>
              <div class="owner-memories-grid">
                ${stopMemories.map((m) => {
                  const isVid = m.mediaType === 'video' || (global.ViajeCloud && typeof global.ViajeCloud.isVideoPathOrMime === 'function' && global.ViajeCloud.isVideoPathOrMime(m.photoPath));
                  const dateTxt = formatShortDateTime(m.reviewedAt || m.createdAt) || '';
                  return `
                    <article class="owner-memory-card">
                      ${m.photoUrl ? (isVid
                        ? `<video class="owner-memory-media" controls playsinline preload="metadata" src="${escapeHtml(m.photoUrl)}"></video>`
                        : `<a href="${escapeHtml(m.photoUrl)}" target="_blank" rel="noopener noreferrer"><img class="owner-memory-media" loading="lazy" src="${escapeHtml(m.photoUrl)}" alt="Recuerdo enviado en ${escapeHtml(s.title)}" /></a>`
                      ) : ''}
                      <div class="owner-memory-meta">
                        ${dateTxt ? `<span class="eyebrow">${escapeHtml(dateTxt)}</span>` : ''}
                        ${m.message ? `<p class="owner-memory-msg">${escapeHtml(m.message)}</p>` : ''}
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            </details>
          </section>
        `;
      })()}

      <div class="journal-section">
        <div class="section-head">
          <span class="eyebrow">Diario de Viaje</span>
          <span class="eyebrow">${visibleNotes.length} relato(s)</span>
        </div>
        ${visibleNotes.length === 0 ? `<p class="muted-text" style="margin:0;">Sin relatos escritos aún en esta parada.</p>` : ''}
        ${visibleNotes.map((n) => `
          <article class="note-entry">
            <div class="note-date">${escapeHtml(formatShortDateTime(n.takenAt || n.createdAt) || 'NOTA DE VIAJE')}${n.isPrivate ? ' · PRIVADA' : ''}</div>
            ${n.title ? `<div class="note-title">${escapeHtml(n.title)}</div>` : ''}
            <p class="note-body">${escapeHtml(n.body || n.text || '')}</p>
            ${!readOnly ? `
              <button class="icon-inline-btn note-del-btn" type="button" data-del-note="${escapeHtml(n.id)}" title="Eliminar nota" aria-label="Eliminar nota">
                ${ICONS.trash}
              </button>
            ` : ''}
          </article>
        `).join('')}
        ${!readOnly ? `
          <form id="note-form" class="note-composer">
            <input id="note-input" class="input-clean" placeholder="Añadir un recuerdo de ${escapeHtml(s.title)}..." required />
            <button type="submit" class="btn btn-primary" style="border-radius:10px;padding:0 15px;">Guardar</button>
          </form>
        ` : ''}
      </div>

      <div class="journal-section">
        <div class="section-head journal-contact-head">
          <span class="eyebrow">Hoja de Contacto</span>
          <div class="journal-contact-right">
            <span class="eyebrow">${activeFilterKey !== 'ALL' ? `${filteredPhotos.length} de ${s.photos.length}` : `${s.photos.length}`} captura(s)</span>
            ${showSelectControls ? (!state.journalSelectMode ? `
              <button id="btn-journal-select-mode" class="btn btn-sm journal-select-btn" type="button">
                ${ICONS.checkSquare}
                <span>Seleccionar</span>
              </button>
            ` : `
              <button id="btn-journal-select-all" class="btn btn-sm journal-select-btn" type="button">${allFilteredSelected ? 'Ninguna' : 'Todas'}</button>
              <button id="btn-journal-select-done" class="btn btn-sm btn-primary journal-select-btn" type="button">Listo</button>
            `) : ''}
          </div>
        </div>
        ${subFilters.length >= 2 ? `
          <div class="subdest-filter-row" role="tablist" aria-label="Filtrar fotos por sub-destino">
            <button class="subdest-chip ${activeFilterKey === 'ALL' ? 'active' : ''}" type="button" role="tab" aria-selected="${activeFilterKey === 'ALL'}" data-subdest-filter="ALL">
              <span>Todo</span>
              <span class="subdest-chip-count">(${s.photos.length})</span>
            </button>
            ${subFilters.map((f) => `
              <button class="subdest-chip ${activeFilterKey === f.key ? 'active' : ''}" type="button" role="tab" aria-selected="${activeFilterKey === f.key}" data-subdest-filter="${escapeHtml(f.key)}">
                <span>${escapeHtml(f.label)}</span>
                <span class="subdest-chip-count">(${f.count})</span>
              </button>
            `).join('')}
          </div>
        ` : ''}
        ${filteredPhotos.length === 0 ? `<p class="muted-text" style="margin:0;">No hay fotografías asociadas a esta selección.</p>` : ''}
        <div class="photo-grid">
          ${visiblePhotos.map((p) => {
            const thumb = getPhotoThumbUrl(p);
            const titleText = p.title || p.caption || p.fileName || 'Captura';
            const formatText = p.formatLabel || p.format || (p.isRaw ? 'RAW' : 'IMG');
            const specsText = p.cameraSpecs || p.camera || formatShortDateTime(p.takenAt);
            const isCalibrated = Number(p.timeShiftMs) !== 0;
            const showSubPlace = Boolean(p.subPlace && p.subPlace !== p.placeName);
            const isSelectable = Boolean(state.journalSelectMode && !readOnly);
            const isSelected = isSelectable && state.selectedPhotoIds.has(p.id);
            return `
              <figure class="photo-frame ${isSelectable ? 'is-selectable' : ''} ${isSelected ? 'is-selected' : ''}" data-open-photo="${escapeHtml(p.id)}" style="margin:0;">
                <div class="photo-img-wrap">
                  ${thumb
                    ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(titleText)}" loading="lazy" decoding="async" />`
                    : (p.thumbPath
                      ? `<img data-lazy-thumb-id="${escapeHtml(p.id)}" alt="${escapeHtml(titleText)}" loading="lazy" decoding="async" />`
                      : '')}
                  ${isSelectable ? `<span class="photo-select-check" aria-hidden="true">${ICONS.check}</span>` : ''}
                  <span class="raw-tag">${escapeHtml(formatText)}</span>
                  ${(p.favorite || isCalibrated) ? `
                    <div class="photo-badge-tr">
                      ${p.favorite ? `<span class="photo-mini-badge" title="Favorita">${ICONS.star}</span>` : ''}
                      ${isCalibrated ? `<span class="photo-mini-badge" style="color:#7dd3fc;" title="Reloj calibrado">${ICONS.clock}</span>` : ''}
                    </div>
                  ` : ''}
                </div>
                <figcaption class="photo-caption">${escapeHtml(titleText)}</figcaption>
                ${showSubPlace ? `<div class="photo-subplace">${escapeHtml(p.subPlace)}</div>` : ''}
                <div class="photo-exif">${escapeHtml(specsText || '')}</div>
              </figure>
            `;
          }).join('')}
        </div>
        ${remainingCount > 0 ? `
          <div class="journal-load-more-wrap">
            <button id="btn-journal-load-more" class="btn journal-load-more-btn" type="button">
              Ver más fotos (${nextBatchCount} más · quedan ${remainingCount})
            </button>
            <button id="btn-journal-load-all" class="btn btn-sm journal-load-all-btn" type="button">
              Ver todas (${totalFiltered})
            </button>
          </div>
        ` : ''}
      </div>
    `;

    hydrateVisibleLazyThumbs(box, visiblePhotos);

    box.querySelector('#btn-journal-load-more')?.addEventListener('click', () => {
      const prevScroll = box.scrollTop;
      state.journalVisibleCount = (Number(state.journalVisibleCount) || JOURNAL_PAGE_SIZE) + JOURNAL_PAGE_SIZE;
      renderJournal();
      box.scrollTop = prevScroll;
    });

    box.querySelector('#btn-journal-load-all')?.addEventListener('click', () => {
      const prevScroll = box.scrollTop;
      state.journalVisibleCount = totalFiltered;
      renderJournal();
      box.scrollTop = prevScroll;
    });

    box.querySelector('#btn-journal-select-mode')?.addEventListener('click', () => {
      if (readOnly) return;
      const prevScroll = box.scrollTop;
      state.journalSelectMode = true;
      state.selectedPhotoIds.clear();
      renderJournal();
      box.scrollTop = prevScroll;
    });

    box.querySelector('#btn-journal-select-done')?.addEventListener('click', () => {
      const prevScroll = box.scrollTop;
      exitJournalSelectMode();
      renderJournal();
      box.scrollTop = prevScroll;
    });

    box.querySelector('#btn-journal-select-all')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const allNow = filteredPhotos.length > 0 && filteredPhotos.every((p) => state.selectedPhotoIds.has(p.id));
      if (allNow) {
        filteredPhotos.forEach((p) => state.selectedPhotoIds.delete(p.id));
      } else {
        filteredPhotos.forEach((p) => state.selectedPhotoIds.add(p.id));
      }
      box.querySelectorAll('.photo-frame[data-open-photo]').forEach((fig) => {
        fig.classList.toggle('is-selected', state.selectedPhotoIds.has(fig.dataset.openPhoto));
      });
      const nextAll = filteredPhotos.length > 0 && filteredPhotos.every((p) => state.selectedPhotoIds.has(p.id));
      btn.textContent = nextAll ? 'Ninguna' : 'Todas';
      updateBatchBar();
    });

    box.querySelectorAll('[data-subdest-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextVal = btn.dataset.subdestFilter || 'ALL';
        if (state.journalSubFilter.value !== nextVal || state.journalSubFilter.stopKey !== s.key) {
          state.journalVisibleCount = JOURNAL_PAGE_SIZE;
        }
        state.journalSubFilter = { stopKey: s.key, value: nextVal };
        renderJournal();
      });
    });

    box.querySelectorAll('[data-step-stop]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        stepStop(Number(btn.dataset.stepStop));
      });
    });

    box.querySelector('[data-close-sheets]')?.addEventListener('click', () => setMobileView('map'));

    box.querySelector('#btn-edit-stop-title')?.addEventListener('click', async () => {
      const nextName = global.prompt('Nombre personalizado de la parada:', s.title);
      if (nextName === null) return;
      const clean = nextName.trim();
      const prev = state.stopOverrides[s.key] || {};
      if (clean && clean !== s.placeName) {
        state.stopOverrides[s.key] = Object.assign({}, prev, { customTitle: clean });
      } else {
        const copy = Object.assign({}, prev);
        delete copy.customTitle;
        state.stopOverrides[s.key] = copy;
      }
      await global.ViajeStorage.saveStopOverrides(state.stopOverrides);
      await touchTripUpdatedAt();
      refreshAllUI(false);
    });

    box.querySelector('#select-next-transport')?.addEventListener('change', async (e) => {
      const mode = e.target.value;
      if (nextSeg && nextSeg.stableKey) {
        const prevStable = state.stopOverrides[nextSeg.stableKey] || {};
        state.stopOverrides[nextSeg.stableKey] = Object.assign({}, prevStable, { nextTransport: mode });
      }
      const targetFromKey = (nextSeg && nextSeg.fromKey) || s.key;
      const prev = state.stopOverrides[targetFromKey] || {};
      const toPlaceName = nextSeg ? (nextSeg.toPlaceName || nextSeg.toName || '') : '';
      const toPlaceKey = (toPlaceName && global.ViajeEngine && typeof global.ViajeEngine.normalizeLegKeyPart === 'function')
        ? global.ViajeEngine.normalizeLegKeyPart(toPlaceName)
        : undefined;
      state.stopOverrides[targetFromKey] = Object.assign({}, prev, {
        nextTransport: mode,
        nextTransportTo: toPlaceKey
      });
      await global.ViajeStorage.saveStopOverrides(state.stopOverrides);
      await touchTripUpdatedAt();
      refreshAllUI(false);
    });

    box.querySelectorAll('[data-del-note]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const noteId = btn.dataset.delNote;
        await global.ViajeStorage.deleteNote(noteId);
        state.notes = state.notes.filter((n) => n.id !== noteId);
        refreshAllUI(false);
        showToast('Nota eliminada');
      });
    });

    box.querySelector('#note-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = box.querySelector('#note-input');
      const text = inp.value.trim();
      if (!text) return;
      const trip = await ensureTripRecord();
      const nowIso = new Date().toISOString();
      const note = {
        id: makeId('note'),
        tripId: trip.id,
        title: '',
        body: text,
        takenAt: s.endAt || s.startAt || nowIso,
        lat: s.lat,
        lng: s.lng,
        placeName: s.placeName,
        stopKey: s.key,
        isPrivate: false,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await global.ViajeStorage.putNote(note);
      state.notes.push(note);
      inp.value = '';
      refreshAllUI(false);
    });

    box.querySelectorAll('[data-open-photo]').forEach((fig) => {
      fig.addEventListener('click', () => {
        if (state.journalSelectMode && !readOnly) {
          const pid = fig.dataset.openPhoto;
          if (state.selectedPhotoIds.has(pid)) {
            state.selectedPhotoIds.delete(pid);
          } else {
            state.selectedPhotoIds.add(pid);
          }
          fig.classList.toggle('is-selected', state.selectedPhotoIds.has(pid));
          const selectAllBtn = box.querySelector('#btn-journal-select-all');
          if (selectAllBtn) {
            const nextAll = filteredPhotos.length > 0 && filteredPhotos.every((p) => state.selectedPhotoIds.has(p.id));
            selectAllBtn.textContent = nextAll ? 'Ninguna' : 'Todas';
          }
          updateBatchBar();
          return;
        }
        openLightbox(fig.dataset.openPhoto, filteredPhotos.map((p) => p.id));
      });
    });

    box.querySelector('#btn-save-stop-lock')?.addEventListener('click', async () => {
      if (readOnly) return;
      if (!state.trip || !state.trip.isPublic || !state.trip.shareToken) {
        showToast('Activa el Enlace público en Ajustes → Nube para usar candados.', 4500);
        return;
      }
      if (!global.ViajeCloud || !global.ViajeCloud.isConfigured()) {
        showToast('Configura Supabase en Ajustes → Nube para guardar candados.', 4500);
        return;
      }

      const saveBtn = box.querySelector('#btn-save-stop-lock');
      const toggleEl = box.querySelector('#owner-stop-lock-toggle');
      const clueEl = box.querySelector('#owner-stop-lock-clue');
      const wantLocked = Boolean(toggleEl && toggleEl.checked);
      const clueText = String((clueEl && clueEl.value) || '').trim();
      const placeNorm = (global.ViajeEngine && typeof global.ViajeEngine.normalizePlaceLockKey === 'function')
        ? global.ViajeEngine.normalizePlaceLockKey(s.placeName || s.title)
        : String(s.placeName || s.title || '').trim().toLowerCase();

      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = 'Guardando...';
      }

      try {
        const sess = await global.ViajeCloud.getSession();
        if (!sess || !sess.userId) {
          showToast('Inicia sesión en Ajustes → Nube para guardar candados.', 4500);
          return;
        }

        const savedLock = await global.ViajeCloud.upsertStopLock({
          tripId: state.trip.id,
          shareToken: state.trip.shareToken,
          stopKey: s.key,
          placeNorm,
          displayTitle: s.title || s.placeName,
          country: s.country || null,
          lat: s.lat,
          lng: s.lng,
          startAt: s.startAt || null,
          clueText,
          isLocked: wantLocked,
          unlockedAt: wantLocked ? null : (existingLock ? existingLock.unlockedAt : null)
        });

        const nextLocks = Array.isArray(state.stopLocks) ? state.stopLocks.slice() : [];
        const matchIdx = nextLocks.findIndex((l) => l && ((savedLock.id && l.id === savedLock.id) || (l.placeNorm && l.placeNorm === savedLock.placeNorm)));
        if (matchIdx >= 0) {
          nextLocks[matchIdx] = savedLock;
        } else {
          nextLocks.push(savedLock);
        }
        state.stopLocks = nextLocks;

        refreshAllUI(false);
        showToast(wantLocked ? 'Parada bloqueada para tu pareja' : 'Candado actualizado');
      } catch (err) {
        showToast(err && err.message ? err.message : 'No se pudo guardar el candado', 4500);
      } finally {
        if (saveBtn && saveBtn.isConnected) {
          saveBtn.disabled = false;
          saveBtn.textContent = 'Guardar candado';
        }
      }
    });

    updateBatchBar();
  }

  // =========================================================================
  // NAVIGATION & PANEL CONTROLS
  // =========================================================================
  function selectStop(stopKey, shouldFly) {
    const stops = state.journey ? state.journey.stops : [];
    const targetIdx = stops.findIndex((s) => s && s.key === stopKey);
    if (targetIdx >= 0 && !canVisitStopIndex(targetIdx, stops)) {
      const gateIdx = getFirstLockedStopIndex(stops);
      showLockedGateToast(stops[gateIdx]);
      return;
    }
    if (stopKey !== state.activeStopKey) {
      state.journalSelectMode = false;
      state.selectedPhotoIds.clear();
      state.journalVisibleCount = JOURNAL_PAGE_SIZE;
    }
    state.activeStopKey = stopKey;
    if (state.globe) {
      state.globe.setActiveStop(stopKey, { fly: Boolean(shouldFly) });
    }
    renderRail();
    renderJournal();
    renderMobilePeekCard();
    syncSharedLockPolling();
  }

  function jumpToStopInJournal(stopKey) {
    if (!stopKey) return;
    selectStop(stopKey, true);
    if (isMobile()) {
      setMobileView('journal');
    } else {
      setDesktopPanels(state.desktopPanels.rail, true);
    }
  }

  function stepStop(delta) {
    if (state.globe && state.globe.isTourActive()) {
      state.globe.jumpTourStop(delta);
      return;
    }
    const stops = state.journey ? state.journey.stops : [];
    if (stops.length === 0) return;
    const idx = stops.findIndex((s) => s.key === state.activeStopKey);
    const cur = idx >= 0 ? idx : 0;
    const firstLocked = getFirstLockedStopIndex(stops);
    if (firstLocked >= 0) {
      if (delta > 0 && cur >= firstLocked) {
        showLockedGateToast(stops[firstLocked]);
        return;
      }
      const nextIdx = Math.max(0, Math.min(firstLocked, cur + delta));
      selectStop(stops[nextIdx].key, true);
      return;
    }
    const nextIdx = (cur + delta + stops.length) % stops.length;
    selectStop(stops[nextIdx].key, true);
  }

  function setDesktopPanels(showRail, showJournal) {
    state.desktopPanels = { rail: showRail, journal: showJournal };
    const rail = $('route-rail');
    const journal = $('journal-sheet');
    rail.classList.remove('sheet-dragging');
    journal.classList.remove('sheet-dragging');
    rail.style.transform = '';
    journal.style.transform = '';
    rail.classList.toggle('collapsed', !showRail);
    journal.classList.toggle('collapsed', !showJournal);
    $('btn-toggle-rail').classList.toggle('is-active', showRail);
    $('btn-toggle-journal').classList.toggle('is-active', showJournal);
    updateBatchBar();
  }

  function setMobileView(view) {
    state.mobileView = view;
    const tourPlaying = state.globe ? state.globe.isTourPlaying() : false;
    const tourPaused = state.globe ? state.globe.isTourPaused() : false;
    const tourActive = state.globe ? state.globe.isTourActive() : false;
    const rail = $('route-rail');
    const journal = $('journal-sheet');
    const tourEl = $('tour-overlay');
    rail.classList.remove('sheet-dragging');
    journal.classList.remove('sheet-dragging');
    rail.style.transform = '';
    journal.style.transform = '';
    rail.classList.toggle('collapsed', view !== 'route');
    journal.classList.toggle('collapsed', view !== 'journal');
    $('mobile-zoom-stack').classList.toggle('hidden-zoom', tourPlaying);

    if (tourEl) {
      if (tourPaused && view !== 'map') {
        tourEl.classList.remove('visible');
      } else if (tourActive && view === 'map') {
        tourEl.classList.add('visible');
      }
    }

    document.querySelectorAll('.m-tab[data-mtab]').forEach((btn) => {
      if (btn.dataset.mtab === 'tour') return;
      btn.classList.toggle('active', btn.dataset.mtab === view);
    });
    renderMobilePeekCard();
    updateBatchBar();
  }

  function attachSheetSwipeDismiss(sheetEl, onDismiss) {
    if (!sheetEl || typeof onDismiss !== 'function') return;

    let gesture = null;

    function isInteractiveTarget(target) {
      if (!target || typeof target.closest !== 'function') return false;
      if (target.closest('.sheet-handle')) return false;
      return Boolean(target.closest('button, a, input, select, textarea, label, [role="button"], .stepper-btn'));
    }

    function getScrollEl() {
      return sheetEl.querySelector('.rail-scroll, .journal-scroll');
    }

    function canStartAt(target) {
      if (!isMobile() || sheetEl.classList.contains('collapsed')) return null;
      if (isInteractiveTarget(target)) return null;
      const isHandle = Boolean(target && target.closest && target.closest('.sheet-handle'));
      const isHeader = Boolean(target && target.closest && target.closest('.panel-head, .stop-hero'));
      const scrollEl = getScrollEl();
      const scrollAtTop = !scrollEl || scrollEl.scrollTop <= 0;
      const insideScroll = Boolean(scrollEl && target && scrollEl.contains(target));

      if (!isHandle && !isHeader && !scrollAtTop) return null;
      if (!isHandle && insideScroll && !scrollAtTop) return null;

      return { isHandle, isHeader, scrollEl };
    }

    function beginGesture(clientX, clientY, target, meta) {
      const info = canStartAt(target);
      if (!info) return null;
      const now = performance.now();
      return Object.assign({
        startX: clientX,
        startY: clientY,
        lastY: clientY,
        lastTime: now,
        lastMoveTime: now,
        dx: 0,
        dy: 0,
        maxAbsDy: 0,
        vy: 0,
        dragging: false,
        cancelled: false,
        touchId: null,
        pointerId: null
      }, info, meta || {});
    }

    function updateMove(clientX, clientY, eventForPrevent) {
      if (!gesture || gesture.cancelled) return;
      const dx = clientX - gesture.startX;
      const dy = clientY - gesture.startY;
      gesture.dx = dx;
      gesture.dy = dy;
      if (Math.abs(dy) > gesture.maxAbsDy) gesture.maxAbsDy = Math.abs(dy);

      const scrollTopOk = !gesture.scrollEl || gesture.scrollEl.scrollTop <= 0 || !gesture.scrollEl.contains(gesture.target);

      if (!gesture.dragging) {
        if (!gesture.isHandle && (dy < -4 || (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8))) {
          gesture.cancelled = true;
          return;
        }
        if (dy > 0 && scrollTopOk && eventForPrevent && eventForPrevent.cancelable) {
          eventForPrevent.preventDefault();
        }
        const threshold = (gesture.isHandle || gesture.isHeader) ? 3 : 6;
        if (dy > threshold && dy >= Math.abs(dx) * 0.8 && scrollTopOk) {
          gesture.dragging = true;
          sheetEl.classList.add('sheet-dragging');
        }
      }

      if (gesture.dragging) {
        if (eventForPrevent && eventForPrevent.cancelable) {
          eventForPrevent.preventDefault();
        }
        const now = performance.now();
        const dt = now - gesture.lastTime;
        if (dt >= 4) {
          gesture.vy = (clientY - gesture.lastY) / dt;
          gesture.lastY = clientY;
          gesture.lastTime = now;
        }
        gesture.lastMoveTime = now;
        sheetEl.style.transform = `translateY(${Math.max(0, dy)}px)`;
      } else {
        gesture.lastY = clientY;
        gesture.lastTime = performance.now();
      }
    }

    function finishGesture(isCancel) {
      if (!gesture) return;
      const g = gesture;
      gesture = null;

      const wasDragging = g.dragging;
      const now = performance.now();
      const vy = (now - g.lastMoveTime) < 120 ? g.vy : 0;
      const dy = g.dy;

      sheetEl.classList.remove('sheet-dragging');
      if (wasDragging) {
        void sheetEl.offsetHeight;
      }
      sheetEl.style.transform = '';

      if (isCancel || g.cancelled) return;

      const isHandleTap = g.isHandle && g.maxAbsDy < 6 && Math.abs(g.dx) < 6;
      if (isHandleTap || dy > 85 || (dy > 35 && vy > 0.45)) {
        onDismiss();
      }
    }

    sheetEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) {
        gesture = null;
        return;
      }
      const t = e.touches[0];
      if (gesture && gesture.touchId == null && (performance.now() - gesture.lastTime) < 80) {
        gesture.touchId = t.identifier;
        return;
      }
      gesture = beginGesture(t.clientX, t.clientY, e.target, {
        touchId: t.identifier,
        target: e.target
      });
    }, { passive: true });

    sheetEl.addEventListener('touchmove', (e) => {
      if (!gesture || gesture.touchId == null) return;
      const t = Array.from(e.touches).find((item) => item.identifier === gesture.touchId);
      if (!t) return;
      updateMove(t.clientX, t.clientY, e);
    }, { passive: false });

    sheetEl.addEventListener('touchend', (e) => {
      if (!gesture || gesture.touchId == null) return;
      const t = Array.from(e.changedTouches).find((item) => item.identifier === gesture.touchId);
      if (!t) return;
      gesture.dx = t.clientX - gesture.startX;
      gesture.dy = t.clientY - gesture.startY;
      finishGesture(false);
    });

    sheetEl.addEventListener('touchcancel', () => {
      if (gesture && gesture.touchId != null) finishGesture(true);
    });

    sheetEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (gesture) return;
      gesture = beginGesture(e.clientX, e.clientY, e.target, {
        pointerId: e.pointerId,
        target: e.target
      });
    });

    global.addEventListener('pointermove', (e) => {
      if (!gesture || gesture.touchId != null || gesture.pointerId !== e.pointerId) return;
      updateMove(e.clientX, e.clientY, e);
    });

    global.addEventListener('pointerup', (e) => {
      if (!gesture || gesture.touchId != null || gesture.pointerId !== e.pointerId) return;
      gesture.dx = e.clientX - gesture.startX;
      gesture.dy = e.clientY - gesture.startY;
      finishGesture(false);
    });

    global.addEventListener('pointercancel', (e) => {
      if (!gesture || gesture.touchId != null || gesture.pointerId !== e.pointerId) return;
      finishGesture(true);
    });
  }

  function syncLayout() {
    if (state.globe) state.globe.resize();
    if (isMobile()) {
      setMobileView(state.mobileView);
    } else {
      setDesktopPanels(state.desktopPanels.rail, state.desktopPanels.journal);
    }
  }

  // =========================================================================
  // TOUR UI CALLBACKS
  // =========================================================================
  function handleTourUpdate(info) {
    const tourEl = $('tour-overlay');
    const zoomStackEl = $('mobile-zoom-stack');
    const peekEl = $('mobile-peek-card');
    const playLabelEl = $('label-play');
    const playIconEl = $('icon-play');
    const stopDockBtn = $('btn-tour-stop');
    const mTabTour = $('m-tab-tour');
    const mTourLabel = $('m-tour-label');
    const mTourIcon = $('m-tour-icon');
    const hudPauseBtn = $('tour-pause-btn');
    const kickerEl = $('tour-kicker');

    if (!info || info.state === 'idle' || info.phase === 'idle') {
      if (tourEl) tourEl.classList.remove('visible', 'is-paused');
      if (zoomStackEl) zoomStackEl.classList.remove('hidden-zoom');
      if (playLabelEl) playLabelEl.textContent = 'Reproducir';
      if (playIconEl) playIconEl.innerHTML = ICONS.play;
      if (stopDockBtn) stopDockBtn.hidden = true;
      if (mTourLabel) mTourLabel.textContent = 'Tour';
      if (mTabTour) mTabTour.classList.remove('playing', 'paused');
      if (mTourIcon) mTourIcon.innerHTML = ICONS.playMobile;
      if (hudPauseBtn) {
        hudPauseBtn.classList.remove('is-paused');
        hudPauseBtn.setAttribute('aria-label', 'Pausar tour');
        hudPauseBtn.setAttribute('title', 'Pausar tour');
        hudPauseBtn.innerHTML = ICONS.pause;
      }
      if (kickerEl) delete kickerEl.dataset.baseKicker;
      renderMobilePeekCard();
      return;
    }

    const isPaused = Boolean(info.paused || info.state === 'paused');

    if (tourEl) {
      tourEl.classList.toggle('is-paused', isPaused);
      if (isMobile() && state.mobileView !== 'map') {
        tourEl.classList.remove('visible');
      } else {
        tourEl.classList.add('visible');
      }
    }
    if (zoomStackEl) zoomStackEl.classList.toggle('hidden-zoom', !isPaused);
    if (peekEl) peekEl.classList.add('hidden-peek');
    if (stopDockBtn) stopDockBtn.hidden = false;

    if (isPaused) {
      if (playLabelEl) playLabelEl.textContent = 'Reanudar';
      if (playIconEl) playIconEl.innerHTML = ICONS.play;
      if (mTourLabel) mTourLabel.textContent = 'Reanudar';
      if (mTabTour) {
        mTabTour.classList.remove('playing');
        mTabTour.classList.add('paused');
      }
      if (mTourIcon) mTourIcon.innerHTML = ICONS.playMobile;
      if (hudPauseBtn) {
        hudPauseBtn.classList.add('is-paused');
        hudPauseBtn.setAttribute('aria-label', 'Reanudar tour');
        hudPauseBtn.setAttribute('title', 'Reanudar tour');
        hudPauseBtn.innerHTML = ICONS.play;
      }
    } else {
      if (playLabelEl) playLabelEl.textContent = 'Pausar';
      if (playIconEl) playIconEl.innerHTML = ICONS.pause;
      if (mTourLabel) mTourLabel.textContent = 'Pausar';
      if (mTabTour) {
        mTabTour.classList.add('playing');
        mTabTour.classList.remove('paused');
      }
      if (mTourIcon) mTourIcon.innerHTML = ICONS.pauseMobile;
      if (hudPauseBtn) {
        hudPauseBtn.classList.remove('is-paused');
        hudPauseBtn.setAttribute('aria-label', 'Pausar tour');
        hudPauseBtn.setAttribute('title', 'Pausar tour');
        hudPauseBtn.innerHTML = ICONS.pause;
      }
    }

    if (kickerEl && kickerEl.dataset.baseKicker) {
      kickerEl.textContent = isPaused
        ? `${kickerEl.dataset.baseKicker} · EN PAUSA`
        : kickerEl.dataset.baseKicker;
    }

    const fillEl = $('tour-progress-fill');
    if (fillEl) {
      fillEl.style.width = `${Math.min(100, Math.max(2, info.progress || 0)).toFixed(2)}%`;
    }

    if (info.gateBlocked && info.stop) {
      showLockedGateToast(info.stop);
    }

    if (!info.phaseChanged) return;

    const imgEl = $('tour-img');
    const badgeEl = $('tour-icon-badge');

    if (info.phase === 'stay' && info.stop) {
      const s = info.stop;
      state.activeStopKey = s.key;
      renderRail();
      renderJournal();

      const isLockedShareTour = Boolean(s.isLocked && state.readOnlyReason === 'share');
      const thumb = isLockedShareTour ? '' : (s.coverUrl || '');
      if (thumb) {
        imgEl.src = thumb;
        imgEl.style.display = 'block';
        badgeEl.style.display = 'none';
      } else {
        imgEl.removeAttribute('src');
        imgEl.style.display = 'none';
        badgeEl.style.display = 'grid';
        badgeEl.innerHTML = isLockedShareTour
          ? ICONS.lock
          : `<span style="font-family:var(--font-mono);font-weight:700;font-size:15px;">${escapeHtml(s.indexLabel)}</span>`;
        badgeEl.style.color = 'var(--accent)';
        badgeEl.style.borderColor = 'var(--accent)';
      }

      const baseKicker = `PARADA ${s.indexLabel} DE ${String(info.totalStops).padStart(2, '0')}`;
      kickerEl.style.color = 'var(--accent)';
      kickerEl.dataset.baseKicker = baseKicker;
      kickerEl.textContent = isPaused ? `${baseKicker} · EN PAUSA` : baseKicker;
      $('tour-coords').textContent = s.dms || '';
      $('tour-city').textContent = s.country ? `${s.city}, ${s.country}` : s.city;
      const firstNote = Array.isArray(s.notes) && s.notes[0] ? (s.notes[0].body || s.notes[0].text || '') : '';
      const firstCaption = Array.isArray(s.photos) && s.photos[0] ? (s.photos[0].caption || s.photos[0].title || '') : '';
      const rawStop = s.raw || {};
      const excursionHint = rawStop.isReturnToBase
        ? `Regreso desde ${rawStop.returnFrom || 'excursión'}`
        : (rawStop.isExcursion && rawStop.parentStopName ? `Excursión desde ${rawStop.parentStopName}` : '');
      const lockedTourHint = isLockedShareTour ? 'Parada bloqueada · Reto pendiente' : '';
      $('tour-quote').textContent = lockedTourHint || firstNote || firstCaption || excursionHint || s.dateLabel || '';
      if (fillEl) fillEl.style.background = 'var(--accent)';
      if (tourEl && !(isMobile() && state.mobileView !== 'map')) {
        tourEl.classList.add('visible');
      }
    } else if (info.phase === 'transit' && info.segment) {
      const leg = info.segment;
      const modeVar = `var(--route-${leg.mode}, var(--accent))`;
      imgEl.removeAttribute('src');
      imgEl.style.display = 'none';
      badgeEl.style.display = 'grid';
      badgeEl.innerHTML = ICONS[leg.mode] || ICONS.flight;
      badgeEl.style.color = modeVar;
      badgeEl.style.borderColor = modeVar;

      const isReturnArc = Boolean(leg.isReturnArc || (leg.raw && leg.raw.isReturnArc));
      const baseKicker = `${isReturnArc ? 'REGRESO A BASE' : 'EN RUTA'} · ${String(leg.label || 'VIAJE').toUpperCase()} · ${Math.round(leg.km).toLocaleString('es-CL')} KM`;
      kickerEl.style.color = modeVar;
      kickerEl.dataset.baseKicker = baseKicker;
      kickerEl.textContent = isPaused ? `${baseKicker} · EN PAUSA` : baseKicker;
      $('tour-coords').textContent = leg.routeName || leg.label;
      $('tour-city').textContent = `${info.fromStop.city} → ${info.toStop.city}`;
      $('tour-quote').textContent = isReturnArc
        ? `Regreso a ${info.toStop.city} tras excursión en ${info.fromStop.city}`
        : `Rumbo a ${info.toStop.city}${info.toStop.country ? ' (' + info.toStop.country + ')' : ''} · ${info.toStop.dateLabel || ''}`;
      if (fillEl) fillEl.style.background = modeVar;
      if (tourEl && !(isMobile() && state.mobileView !== 'map')) {
        tourEl.classList.add('visible');
      }
    }
  }

  function toggleTour() {
    if (!state.globe) return;
    if (state.globe.isTourPlaying()) {
      state.globe.pauseTour('manual');
      return;
    }
    if (state.globe.isTourPaused()) {
      if (isMobile()) setMobileView('map');
      state.globe.resumeTour();
      return;
    }
    const stops = state.journey ? state.journey.stops : [];
    if (stops.length === 0) {
      showToast('Agrega al menos una parada para iniciar el tour');
      return;
    }
    if (isMobile()) setMobileView('map');
    else setDesktopPanels(false, false);
    state.globe.startTour(0);
  }

  // =========================================================================
  // MODAL HELPERS
  // =========================================================================
  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add('open');
    if (id === 'upload-modal') {
      refreshCloudInboxStatus();
      refreshICloudAlbumCard();
    }
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('open');
    if (id === 'upload-modal' && !state.pickContext) {
      resetRangeForm({ skipPrefill: true });
    }
    if (id === 'unlock-requests-modal') {
      unlockModalRenderToken++;
      revokeUnlockReqObjectUrls();
    }
  }

  function closeAllModals() {
    ['upload-modal', 'clock-modal', 'checkpoint-modal', 'settings-modal', 'batch-edit-modal', 'unlock-requests-modal'].forEach(closeModal);
    closeLightbox();
  }

  // =========================================================================
  // PICK-ON-GLOBE FLOW
  // =========================================================================
  function startPickOnGlobe(context) {
    state.pickContext = context;
    if (context.returnModal) closeModal(context.returnModal);
    if (context.fromLightbox) $('lightbox-modal').classList.remove('open');
    if (isMobile()) setMobileView('map');

    $('pick-banner-text').textContent = context.bannerText || 'Toca un punto en el globo 3D para asignar ubicación';
    $('pick-banner').hidden = false;
    if (state.globe) {
      state.globe.setPickMode(true);
    }
  }

  function cancelPickOnGlobe(reopenModal) {
    const ctx = state.pickContext;
    state.pickContext = null;
    $('pick-banner').hidden = true;
    if (state.globe) state.globe.setPickMode(false);
    if (reopenModal && ctx) {
      if (ctx.returnModal) openModal(ctx.returnModal);
      if (ctx.fromLightbox) $('lightbox-modal').classList.add('open');
    }
  }

  async function resolvePickedCoordsMetadata(lat, lng) {
    let resolved = null;
    try {
      resolved = await global.ViajeGeo.reverseGeocodeNominatim(lat, lng);
    } catch (_err) {
      resolved = null;
    }
    if (!resolved) {
      const nearest = global.ViajeGeo.findNearestCity(lat, lng, 120);
      if (nearest && nearest.city) {
        const c = nearest.city;
        resolved = {
          placeName: c.name,
          region: c.region,
          country: c.country,
          countryCode: c.countryCode,
          code: c.code,
          flag: c.flag
        };
      }
    }
    return {
      lat,
      lng,
      placeName: (resolved && resolved.placeName) || global.ViajeGeo.formatDMS(lat, lng),
      region: (resolved && resolved.region) || '',
      country: (resolved && resolved.country) || '',
      countryCode: (resolved && resolved.countryCode) || '',
      code: (resolved && resolved.code) || 'MAP',
      flag: (resolved && resolved.flag) || ''
    };
  }

  async function handleGlobePickedCoords(coords) {
    const ctx = state.pickContext;
    if (!ctx) return;
    cancelPickOnGlobe(false);

    showToast('Identificando lugar seleccionado...');
    const loc = await resolvePickedCoordsMetadata(coords.lat, coords.lng);

    if (ctx.mode === 'pending' && ctx.photoId) {
      await assignLocationToPhoto(ctx.photoId, {
        lat: loc.lat,
        lng: loc.lng,
        placeName: loc.placeName,
        city: loc.placeName,
        region: loc.region,
        country: loc.country,
        countryCode: loc.countryCode,
        code: loc.code,
        flag: loc.flag,
        locationSource: 'manual_map',
        confidence: 1.0
      });
      openModal('upload-modal');
    } else if (ctx.mode === 'relocate' && ctx.photoId) {
      const anchor = state.photos.find((x) => x && x.id === ctx.photoId);
      const scoped = anchor ? getScopedLightboxPhotos(anchor, ctx.scope || 'single') : [];
      if (scoped.length > 0) {
        const applied = await applyManualLocationToPhotos(scoped, Object.assign({}, loc, { locationSource: 'manual_map' }));
        refreshAllUI(true);
        openLightbox(ctx.photoId, state.lightbox.listIds);
        if (applied.count > 0) {
          showToast(`${applied.count} foto(s) movidas a ${applied.placeName}`);
        }
      } else {
        openLightbox(ctx.photoId, state.lightbox.listIds);
      }
    } else if (ctx.mode === 'checkpoint') {
      state.checkpointCoords = loc;
      $('cp-selected-coords').hidden = false;
      $('cp-coords-text').textContent = `${loc.placeName}${loc.country ? ', ' + loc.country : ''} (${global.ViajeGeo.formatDMS(loc.lat, loc.lng)})`;
      if (!$('cp-title').value.trim()) {
        $('cp-title').value = loc.placeName;
      }
      openModal('checkpoint-modal');
    }
  }

  // =========================================================================
  // WORLDWIDE CITY SEARCH HELPER (OFFLINE + DEBOUNCED 380ms ONLINE)
  // =========================================================================
  function wireWorldwideCitySearch(inputEl, resultsEl, onSelectCity) {
    if (!inputEl || !resultsEl || typeof onSelectCity !== 'function') return;
    let debounceTimer = null;
    let reqCounter = 0;

    function dedupKeyForCity(c) {
      const norm = global.ViajeGeo && typeof global.ViajeGeo.normalizeText === 'function'
        ? global.ViajeGeo.normalizeText
        : (v) => String(v || '').trim().toLowerCase();
      const namePart = norm(c.placeName || c.name || c.city || '');
      const countryPart = (c.countryCode || norm(c.country || '')).toUpperCase();
      const subPart = norm(c.subPlace || '');
      return `${namePart}::${countryPart}::${subPart}`;
    }

    function renderDropdown(items, statusMsg) {
      if (!resultsEl.isConnected) return;
      const list = Array.isArray(items) ? items : [];
      if (list.length === 0 && !statusMsg) {
        resultsEl.hidden = true;
        resultsEl.innerHTML = '';
        return;
      }
      resultsEl.hidden = false;
      const rowsHtml = list.map((c, idx) => {
        const displayName = c.placeName || c.name || c.city || '';
        const subText = c.subPlace && c.subPlace !== displayName ? ` · ${c.subPlace}` : '';
        const countryText = [c.region, c.country].filter(Boolean).join(', ');
        const onlineBadge = c.source === 'online'
          ? '<span class="city-badge-online">Mapa mundial</span>'
          : '';
        return `
          <button class="city-result-btn" type="button" data-ww-city-idx="${idx}">
            <span class="city-result-main">${escapeHtml(c.flag || '')} ${escapeHtml(displayName)}${escapeHtml(subText)}</span>
            <span class="city-result-meta">
              <span class="muted-text" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(countryText)}</span>
              ${onlineBadge}
            </span>
          </button>
        `;
      }).join('');

      const statusHtml = statusMsg
        ? `<div class="city-result-status">${escapeHtml(statusMsg)}</div>`
        : '';

      resultsEl.innerHTML = rowsHtml + statusHtml;
      resultsEl.querySelectorAll('[data-ww-city-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = list[Number(btn.dataset.wwCityIdx)];
          if (picked) {
            onSelectCity(picked);
          }
        });
      });
    }

    inputEl.addEventListener('input', () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      reqCounter += 1;
      const myReq = reqCounter;
      const q = inputEl.value.trim();

      if (!q) {
        resultsEl.hidden = true;
        resultsEl.innerHTML = '';
        return;
      }

      const offlineMatches = (global.ViajeGeo && typeof global.ViajeGeo.searchCities === 'function')
        ? global.ViajeGeo.searchCities(q, 6)
        : [];

      const canSearchOnline = q.length >= 2 && global.ViajeGeo && typeof global.ViajeGeo.searchCitiesOnline === 'function';

      if (!canSearchOnline) {
        if (offlineMatches.length === 0) {
          renderDropdown([], q.length >= 2 ? `Sin resultados para "${q}"` : null);
        } else {
          renderDropdown(offlineMatches, null);
        }
        return;
      }

      renderDropdown(offlineMatches, 'Buscando en el mapa mundial...');

      debounceTimer = setTimeout(async () => {
        if (myReq !== reqCounter || !inputEl.isConnected || inputEl.value.trim() !== q) return;
        let onlineMatches = [];
        try {
          onlineMatches = await global.ViajeGeo.searchCitiesOnline(q, 6);
        } catch (_err) {
          onlineMatches = [];
        }
        if (myReq !== reqCounter || !inputEl.isConnected || inputEl.value.trim() !== q) return;

        const seen = new Set();
        const merged = [];
        for (const item of offlineMatches) {
          const k = dedupKeyForCity(item);
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(item);
          }
        }
        for (const item of (Array.isArray(onlineMatches) ? onlineMatches : [])) {
          const k = dedupKeyForCity(item);
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(item);
          }
        }

        if (merged.length === 0) {
          renderDropdown([], `Sin resultados para "${q}"`);
        } else {
          renderDropdown(merged, null);
        }
      }, 380);
    });
  }

  // =========================================================================
  // UPLOAD MODAL TABS & ITINERARY RANGES UI
  // =========================================================================
  function populateRangeParentSelect(excludeRangeId) {
    const select = $('range-parent-select');
    if (!select) return;
    const prevValue = select.value;
    const ranges = (state.trip && Array.isArray(state.trip.itineraryRanges))
      ? state.trip.itineraryRanges.slice()
      : [];
    const draft = state.rangeDraftCity;
    const hasDraftCoords = Boolean(draft && global.ViajeEngine.hasValidCoords(draft.lat, draft.lng));

    const topLevel = ranges
      .filter((r) => {
        if (!r || r.parentRangeId) return false;
        if (excludeRangeId && String(r.id) === String(excludeRangeId)) return false;
        if (hasDraftCoords && global.ViajeEngine.hasValidCoords(r.lat, r.lng) && global.ViajeGeo && typeof global.ViajeGeo.distanceKm === 'function') {
          const distKm = global.ViajeGeo.distanceKm(
            { lat: Number(draft.lat), lng: Number(draft.lng) },
            { lat: Number(r.lat), lng: Number(r.lng) }
          );
          if (Number.isFinite(distKm) && distKm > 150) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const aMs = Number.isFinite(a.startMs) ? a.startMs : global.ViajeEngine.parseDateMs(a.startAt);
        const bMs = Number.isFinite(b.startMs) ? b.startMs : global.ViajeEngine.parseDateMs(b.startAt);
        if (Number.isFinite(aMs) && Number.isFinite(bMs)) return aMs - bMs;
        return 0;
      });

    const optsHtml = ['<option value="">Ninguna (parada independiente)</option>'];
    for (const r of topLevel) {
      const name = r.placeName || r.city || 'Parada';
      const dateHint = formatShortDateTime(r.startAt);
      const label = `${r.flag ? r.flag + ' ' : ''}${name}${dateHint ? ' · ' + dateHint : ''}`;
      optsHtml.push(`<option value="${escapeHtml(r.id)}">${escapeHtml(label)}</option>`);
    }
    select.innerHTML = optsHtml.join('');

    if (prevValue && topLevel.some((r) => String(r.id) === String(prevValue))) {
      select.value = prevValue;
    } else {
      select.value = '';
    }
  }

  function findNearbyTopLevelRange(cityCandidate, excludeRangeId) {
    if (!cityCandidate || !global.ViajeEngine.hasValidCoords(cityCandidate.lat, cityCandidate.lng)) {
      return null;
    }
    const ranges = (state.trip && Array.isArray(state.trip.itineraryRanges))
      ? state.trip.itineraryRanges
      : [];
    const topLevel = ranges.filter(
      (r) => r && !r.parentRangeId && (!excludeRangeId || String(r.id) !== String(excludeRangeId))
    );
    if (topLevel.length === 0) return null;

    const cLat = Number(cityCandidate.lat);
    const cLng = Number(cityCandidate.lng);
    const cName = cityCandidate.placeName || cityCandidate.name || cityCandidate.city || '';
    const norm = (v) => (global.ViajeGeo && typeof global.ViajeGeo.normalizeText === 'function')
      ? global.ViajeGeo.normalizeText(v)
      : String(v || '').trim().toLowerCase();

    let hit = null;
    if (global.ViajeEngine && typeof global.ViajeEngine.findNearbyParentRange === 'function') {
      hit = global.ViajeEngine.findNearbyParentRange(
        { lat: cLat, lng: cLng },
        topLevel,
        excludeRangeId || null,
        90
      );
    } else if (global.ViajeGeo && typeof global.ViajeGeo.distanceKm === 'function') {
      let bestRange = null;
      let bestKm = Infinity;
      for (const r of topLevel) {
        if (!global.ViajeEngine.hasValidCoords(r.lat, r.lng)) continue;
        const km = global.ViajeGeo.distanceKm({ lat: cLat, lng: cLng }, { lat: Number(r.lat), lng: Number(r.lng) });
        if (km <= 90 && km < bestKm) {
          bestKm = km;
          bestRange = r;
        }
      }
      if (bestRange) {
        hit = { range: bestRange, distanceKm: Math.round(bestKm) };
      }
    }

    if (!hit) return null;
    const parentRange = hit.range || hit.parentRange || (hit.id ? hit : null);
    if (!parentRange || (excludeRangeId && String(parentRange.id) === String(excludeRangeId))) return null;

    let distKm = Number(hit.distanceKm ?? hit.km ?? hit.distance);
    if (!Number.isFinite(distKm) && global.ViajeGeo && typeof global.ViajeGeo.distanceKm === 'function') {
      distKm = global.ViajeGeo.distanceKm({ lat: cLat, lng: cLng }, { lat: Number(parentRange.lat), lng: Number(parentRange.lng) });
    }
    distKm = Number.isFinite(distKm) ? Math.max(0, Math.round(distKm)) : 0;

    if (norm(parentRange.placeName || parentRange.city) === norm(cName) && distKm < 1) {
      return null;
    }

    return { range: parentRange, distanceKm: distKm };
  }

  function updateRangeParentSuggestion(cityCandidate) {
    const wrapEl = $('range-parent-suggestion');
    const btnEl = $('btn-accept-parent-suggestion');
    const selectEl = $('range-parent-select');
    if (!wrapEl || !btnEl || !selectEl) return;

    const hit = findNearbyTopLevelRange(cityCandidate, state.editingRangeId);
    if (!hit || !hit.range) {
      state.suggestedParentRange = null;
      wrapEl.hidden = true;
      btnEl.textContent = '';
      return;
    }

    if (String(selectEl.value) === String(hit.range.id)) {
      state.suggestedParentRange = hit.range;
      wrapEl.hidden = true;
      return;
    }

    const parentName = hit.range.placeName || hit.range.city || 'esta parada';
    const distText = hit.distanceKm < 1 ? 'A menos de 1 km' : `A ${hit.distanceKm} km`;
    state.suggestedParentRange = hit.range;
    btnEl.textContent = `${distText} de ${parentName} · ¿Agrupar dentro de ${parentName}?`;
    wrapEl.hidden = false;
  }

  function resetRangeForm(options) {
    const opts = options || {};
    state.editingRangeId = null;
    state.rangeDraftCity = null;
    state.suggestedParentRange = null;

    if ($('range-city-search')) $('range-city-search').value = '';
    if ($('range-subplace')) $('range-subplace').value = '';
    if ($('range-city-results')) {
      $('range-city-results').hidden = true;
      $('range-city-results').innerHTML = '';
    }
    populateRangeParentSelect(null);
    if ($('range-parent-select')) $('range-parent-select').value = '';
    if ($('range-parent-suggestion')) $('range-parent-suggestion').hidden = true;
    if ($('btn-accept-parent-suggestion')) $('btn-accept-parent-suggestion').textContent = '';

    if ($('range-start-dt')) $('range-start-dt').value = '';
    if ($('range-end-dt')) $('range-end-dt').value = '';
    if ($('range-transport-select')) $('range-transport-select').value = '';
    if (!opts.skipPrefill) {
      prefillRangeDefaultDatesIfEmpty();
    }

    if ($('btn-add-range')) $('btn-add-range').textContent = 'Agregar rango';
    if ($('btn-cancel-range-edit')) $('btn-cancel-range-edit').hidden = true;
    $('range-form-card')?.classList.remove('is-editing');
  }

  function startEditRange(rangeId) {
    const ranges = (state.trip && Array.isArray(state.trip.itineraryRanges)) ? state.trip.itineraryRanges : [];
    const r = ranges.find((item) => String(item.id) === String(rangeId));
    if (!r) return;

    state.editingRangeId = r.id;
    state.rangeDraftCity = {
      placeName: r.placeName || r.city || '',
      subPlace: r.subPlace || '',
      region: r.region || '',
      country: r.country || '',
      countryCode: r.countryCode || '',
      code: r.code || '',
      flag: r.flag || '',
      lat: Number(r.lat),
      lng: Number(r.lng)
    };

    if ($('range-city-search')) $('range-city-search').value = r.placeName || r.city || '';
    if ($('range-subplace')) $('range-subplace').value = r.subPlace || '';
    if ($('range-city-results')) {
      $('range-city-results').hidden = true;
      $('range-city-results').innerHTML = '';
    }

    populateRangeParentSelect(r.id);
    if ($('range-parent-select')) {
      const pid = r.parentRangeId ? String(r.parentRangeId) : '';
      const hasOption = pid && Array.from($('range-parent-select').options).some((o) => o.value === pid);
      $('range-parent-select').value = hasOption ? pid : '';
    }

    if ($('range-start-dt')) $('range-start-dt').value = toDatetimeLocalValue(r.startAt);
    if ($('range-end-dt')) $('range-end-dt').value = toDatetimeLocalValue(r.endAt);
    if ($('range-transport-select')) $('range-transport-select').value = r.arrivalTransport || '';

    if ($('btn-add-range')) $('btn-add-range').textContent = 'Guardar cambios';
    if ($('btn-cancel-range-edit')) $('btn-cancel-range-edit').hidden = false;
    $('range-form-card')?.classList.add('is-editing');

    updateRangeParentSuggestion(state.rangeDraftCity);
    renderItineraryRanges();

    const formCard = $('range-form-card');
    if (formCard && typeof formCard.scrollIntoView === 'function') {
      formCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function activateUploadTab(tabName) {
    const valid = ['upload', 'review', 'ranges'];
    const target = valid.includes(tabName) ? tabName : 'upload';
    document.querySelectorAll('.u-tab').forEach((t) => t.classList.toggle('active', t.dataset.utab === target));
    document.querySelectorAll('.u-pane').forEach((p) => p.classList.toggle('active', p.dataset.upane === target));
    if (target === 'review') {
      renderReviewTray();
    } else if (target === 'ranges') {
      prefillRangeDefaultDatesIfEmpty();
      populateRangeParentSelect(state.editingRangeId);
      renderItineraryRanges();
    }
  }

  function prefillRangeDefaultDatesIfEmpty() {
    const startInp = $('range-start-dt');
    const endInp = $('range-end-dt');
    if (!startInp || !endInp) return;
    if (startInp.value && endInp.value) return;

    const pending = state.journey ? state.journey.pendingPhotos : [];
    const refPhoto = pending.find((p) => p && (p.takenAt || p.rawTakenAt)) ||
      state.photos.find((p) => p && !p.deletedAt && (p.takenAt || p.rawTakenAt));
    const baseIso = refPhoto ? (refPhoto.takenAt || refPhoto.rawTakenAt) : new Date().toISOString();
    const parts = parseIsoParts(baseIso);
    const yyyy = parts ? String(parts.year).padStart(4, '0') : String(new Date().getFullYear()).padStart(4, '0');
    const mm = parts ? String(parts.month).padStart(2, '0') : String(new Date().getMonth() + 1).padStart(2, '0');
    const dd = parts ? String(parts.day).padStart(2, '0') : String(new Date().getDate()).padStart(2, '0');

    if (!startInp.value) startInp.value = `${yyyy}-${mm}-${dd}T08:00`;
    if (!endInp.value) endInp.value = `${yyyy}-${mm}-${dd}T22:00`;
  }

  function countPhotosMatchingRange(range) {
    if (!range) return 0;
    const startMs = Number.isFinite(range.startMs) ? range.startMs : global.ViajeEngine.parseDateMs(range.startAt);
    const endMs = Number.isFinite(range.endMs) ? range.endMs : global.ViajeEngine.parseDateMs(range.endAt);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;

    let count = 0;
    for (const p of state.photos) {
      if (!p || p.deletedAt) continue;
      const tMs = global.ViajeEngine.parseDateMs(p.takenAt || p.rawTakenAt);
      if (Number.isFinite(tMs) && tMs >= startMs && tMs <= endMs) {
        count += 1;
      }
    }
    return count;
  }

  function renderItineraryRanges() {
    const listEl = $('ranges-list');
    const badgeEl = $('ranges-count-badge');
    const ranges = (state.trip && Array.isArray(state.trip.itineraryRanges))
      ? state.trip.itineraryRanges.slice()
      : [];

    const sortByStart = (a, b) => {
      const aMs = Number.isFinite(a.startMs) ? a.startMs : global.ViajeEngine.parseDateMs(a.startAt);
      const bMs = Number.isFinite(b.startMs) ? b.startMs : global.ViajeEngine.parseDateMs(b.startAt);
      if (Number.isFinite(aMs) && Number.isFinite(bMs)) return aMs - bMs;
      return 0;
    };

    populateRangeParentSelect(state.editingRangeId);
    if (badgeEl) badgeEl.textContent = String(ranges.length);
    if (!listEl) return;

    if (ranges.length === 0) {
      listEl.innerHTML = `<div class="review-empty">Aún no hay rangos guardados. Agrega una ciudad con fechas o usa «Auto-llenar desde fotos con GPS».</div>`;
      return;
    }

    const byId = new Map(ranges.map((r) => [String(r.id), r]));
    const childrenByParent = new Map();
    const topLevel = [];

    for (const r of ranges) {
      const pid = r.parentRangeId != null && r.parentRangeId !== '' ? String(r.parentRangeId) : '';
      if (pid && pid !== String(r.id) && byId.has(pid)) {
        if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
        childrenByParent.get(pid).push(r);
      } else {
        topLevel.push(r);
      }
    }

    topLevel.sort(sortByStart);
    const orderedEntries = [];
    for (const parent of topLevel) {
      orderedEntries.push({ range: parent, parentRange: null });
      const children = childrenByParent.get(String(parent.id));
      if (children && children.length > 0) {
        children.sort(sortByStart);
        for (const child of children) {
          orderedEntries.push({ range: child, parentRange: parent });
        }
      }
    }

    listEl.innerHTML = orderedEntries.map(({ range: r, parentRange }) => {
      const matchCount = countPhotosMatchingRange(r);
      const titlePlace = r.placeName || r.city || 'Ciudad';
      const countryPart = r.country ? `, ${r.country}` : '';
      const subPlacePart = (r.subPlace && r.subPlace !== titlePlace) ? r.subPlace : '';
      const startLbl = formatDateTimeWithYear(r.startAt) || '—';
      const endLbl = formatDateTimeWithYear(r.endAt) || '—';
      const isEditing = state.editingRangeId && String(state.editingRangeId) === String(r.id);
      const parentName = parentRange ? (parentRange.placeName || parentRange.city || 'Parada') : '';
      const transportModes = (global.ViajeEngine && global.ViajeEngine.TRANSPORT_MODES) || {};
      const tKey = (r.arrivalTransport && transportModes[r.arrivalTransport]) ? r.arrivalTransport : '';
      const tLabel = tKey ? transportModes[tKey].label : '';
      const transportBadgeHtml = tKey
        ? `<span class="range-transport-badge" style="color:var(--route-${escapeHtml(tKey)}, var(--accent))">${ICONS[tKey] || ''}<span>${escapeHtml(tLabel)}</span></span>`
        : '';

      return `
        <article class="range-card ${parentRange ? 'is-child' : ''} ${isEditing ? 'is-editing' : ''}">
          <div class="range-card-body">
            ${parentRange ? `<div class="range-parent-connector">↳ Excursión dentro de ${escapeHtml(parentName)}</div>` : ''}
            <div class="range-card-title">
              <span>${escapeHtml(r.flag ? r.flag + ' ' : '')}${escapeHtml(titlePlace)}${escapeHtml(countryPart)}</span>
              ${subPlacePart ? `<span class="range-card-subplace">· ${escapeHtml(subPlacePart)}</span>` : ''}
            </div>
            <div class="range-card-dates">${escapeHtml(startLbl)} → ${escapeHtml(endLbl)}</div>
          </div>
          <div class="range-card-meta">
            ${transportBadgeHtml}
            <span class="range-count-pill ${matchCount > 0 ? 'has-matches' : ''}">${matchCount} foto(s)</span>
            <button class="btn btn-sm range-edit-btn" type="button" data-edit-range="${escapeHtml(r.id)}" title="Editar rango" aria-label="Editar rango">
              ${ICONS.edit}
            </button>
            <button class="btn btn-sm btn-danger-soft" type="button" data-delete-range="${escapeHtml(r.id)}" title="Eliminar rango" aria-label="Eliminar rango">
              ${ICONS.trash}
            </button>
          </div>
        </article>
      `;
    }).join('');

    listEl.querySelectorAll('[data-edit-range]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (isReadOnly()) return;
        startEditRange(btn.dataset.editRange);
      });
    });

    listEl.querySelectorAll('[data-delete-range]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (isReadOnly()) return;
        const rangeId = btn.dataset.deleteRange;
        const trip = await ensureTripRecord();
        trip.itineraryRanges = (trip.itineraryRanges || [])
          .filter((r) => String(r.id) !== String(rangeId))
          .map((r) => {
            if (r && r.parentRangeId && String(r.parentRangeId) === String(rangeId)) {
              const copy = Object.assign({}, r);
              delete copy.parentRangeId;
              return copy;
            }
            return r;
          });
        trip.updatedAt = new Date().toISOString();
        await global.ViajeStorage.saveTrip(trip);
        if (state.editingRangeId && String(state.editingRangeId) === String(rangeId)) {
          resetRangeForm();
        }
        refreshAllUI(false);
        showToast('Rango eliminado');
      });
    });
  }

  async function addItineraryRangeAction() {
    if (isReadOnly()) return;
    const cityQuery = $('range-city-search').value.trim();
    const subPlaceInput = ($('range-subplace')?.value || '').trim();
    const startVal = $('range-start-dt').value;
    const endVal = $('range-end-dt').value;
    const rawParentId = $('range-parent-select') ? $('range-parent-select').value.trim() : '';
    const rawTransport = $('range-transport-select') ? $('range-transport-select').value.trim() : '';
    const transportModes = (global.ViajeEngine && global.ViajeEngine.TRANSPORT_MODES) || {};
    const arrivalTransport = (rawTransport && transportModes[rawTransport]) ? rawTransport : '';

    const startMs = global.ViajeEngine.parseDateMs(startVal);
    const endMs = global.ViajeEngine.parseDateMs(endVal);
    if (!startVal || !endVal || !Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
      showToast('Define un rango válido (la fecha Hasta debe ser posterior a Desde)');
      return;
    }

    let chosen = state.rangeDraftCity;
    if (!chosen || !global.ViajeEngine.hasValidCoords(chosen.lat, chosen.lng)) {
      if (cityQuery && global.ViajeGeo) {
        const offline = global.ViajeGeo.findCityByName(cityQuery);
        if (offline && global.ViajeEngine.hasValidCoords(offline.lat, offline.lng)) {
          chosen = offline;
        } else if (typeof global.ViajeGeo.searchCitiesOnline === 'function') {
          showToast('Buscando coordenadas de la ciudad...');
          try {
            const hits = await global.ViajeGeo.searchCitiesOnline(cityQuery, 1);
            if (Array.isArray(hits) && hits[0] && global.ViajeEngine.hasValidCoords(hits[0].lat, hits[0].lng)) {
              chosen = hits[0];
            }
          } catch (_e) {
            chosen = null;
          }
        }
      }
    }

    if (!chosen || !global.ViajeEngine.hasValidCoords(chosen.lat, chosen.lng)) {
      showToast('Selecciona una ciudad válida de la lista o escribe una ciudad reconocible');
      return;
    }

    const rawPlace = {
      placeName: chosen.placeName || chosen.name || cityQuery,
      subPlace: subPlaceInput,
      region: chosen.region || '',
      country: chosen.country || '',
      countryCode: chosen.countryCode || '',
      code: chosen.code || '',
      flag: chosen.flag || ''
    };
    const norm = (global.ViajeGeo && typeof global.ViajeGeo.normalizePlaceResult === 'function')
      ? global.ViajeGeo.normalizePlaceResult(rawPlace)
      : rawPlace;

    const trip = await ensureTripRecord();
    if (!Array.isArray(trip.itineraryRanges)) trip.itineraryRanges = [];

    const startAt = startVal.length === 16 ? `${startVal}:00` : startVal;
    const endAt = endVal.length === 16 ? `${endVal}:00` : endVal;
    const editingId = state.editingRangeId ? String(state.editingRangeId) : null;
    const parentRangeId = (rawParentId && rawParentId !== editingId) ? rawParentId : null;

    const payload = {
      placeName: norm.placeName || rawPlace.placeName,
      subPlace: subPlaceInput ? (norm.subPlace || subPlaceInput) : '',
      region: norm.region || rawPlace.region || '',
      country: norm.country || rawPlace.country || '',
      countryCode: norm.countryCode || rawPlace.countryCode || '',
      code: norm.code || rawPlace.code || '',
      flag: norm.flag || rawPlace.flag || '',
      lat: Number(chosen.lat),
      lng: Number(chosen.lng),
      parentRangeId,
      arrivalTransport,
      startAt,
      endAt,
      startMs,
      endMs
    };

    if (editingId) {
      const idx = trip.itineraryRanges.findIndex((r) => String(r.id) === editingId);
      if (idx >= 0) {
        trip.itineraryRanges[idx] = Object.assign({}, trip.itineraryRanges[idx], payload);
      } else {
        trip.itineraryRanges.push(Object.assign({ id: editingId }, payload));
      }
      if (parentRangeId) {
        trip.itineraryRanges.forEach((r) => {
          if (r && r.parentRangeId && String(r.parentRangeId) === editingId) {
            delete r.parentRangeId;
          }
        });
      }
    } else {
      trip.itineraryRanges.push(Object.assign({ id: makeId('range') }, payload));
    }

    trip.itineraryRanges.sort((a, b) => (a.startMs || 0) - (b.startMs || 0));
    trip.updatedAt = new Date().toISOString();
    await global.ViajeStorage.saveTrip(trip);

    resetRangeForm();
    refreshAllUI(false);
    showToast(`${editingId ? 'Rango actualizado' : 'Rango guardado'}: ${payload.placeName}`);
  }

  async function autoFillRangesFromStopsAction() {
    if (isReadOnly()) return;
    const stops = state.journey ? state.journey.stops : [];
    if (!stops || stops.length === 0) {
      showToast('Aún no hay paradas con GPS para derivar rangos');
      return;
    }

    const derived = global.ViajeEngine.deriveRangesFromStops(stops, 1);
    if (!derived || derived.length === 0) {
      showToast('No se pudieron derivar rangos con fecha desde las paradas');
      return;
    }

    const trip = await ensureTripRecord();
    if (!Array.isArray(trip.itineraryRanges)) trip.itineraryRanges = [];
    const existing = trip.itineraryRanges;
    const normStr = (v) => (global.ViajeGeo && typeof global.ViajeGeo.normalizeText === 'function')
      ? global.ViajeGeo.normalizeText(v)
      : String(v || '').trim().toLowerCase();

    let addedCount = 0;
    for (const d of derived) {
      const dStart = Number.isFinite(d.startMs) ? d.startMs : global.ViajeEngine.parseDateMs(d.startAt);
      const dEnd = Number.isFinite(d.endMs) ? d.endMs : global.ViajeEngine.parseDateMs(d.endAt);
      const isDuplicate = existing.some((r) => {
        if (r.id === d.id) return true;
        if (d.stopKey && r.stopKey && r.stopKey === d.stopKey) return true;
        const samePlace = normStr(r.placeName) === normStr(d.placeName);
        if (!samePlace) return false;
        const rStart = Number.isFinite(r.startMs) ? r.startMs : global.ViajeEngine.parseDateMs(r.startAt);
        const rEnd = Number.isFinite(r.endMs) ? r.endMs : global.ViajeEngine.parseDateMs(r.endAt);
        if (!Number.isFinite(rStart) || !Number.isFinite(rEnd) || !Number.isFinite(dStart) || !Number.isFinite(dEnd)) {
          return false;
        }
        return Math.abs(rStart - dStart) <= 3600000 && Math.abs(rEnd - dEnd) <= 3600000;
      });

      if (!isDuplicate) {
        existing.push(d);
        addedCount += 1;
      }
    }

    if (addedCount > 0) {
      existing.sort((a, b) => (a.startMs || 0) - (b.startMs || 0));
      trip.updatedAt = new Date().toISOString();
      await global.ViajeStorage.saveTrip(trip);
      refreshAllUI(false);
      showToast(`${addedCount} rango(s) agregado(s) desde tus paradas con GPS`);
    } else {
      showToast('Todos los rangos derivados de tus paradas ya están guardados');
    }
  }

  // =========================================================================
  // BULK UPLOAD + 4-LEVEL CASCADE + BANDEJA DE REVISIÓN
  // =========================================================================
  function buildDetectorContext(photo, extra) {
    const located = state.photos.filter(
      (p) => p && !p.deletedAt && p.id !== (photo && photo.id) &&
      global.ViajeEngine.hasValidCoords(p.lat, p.lng)
    );
    const stops = state.journey ? state.journey.stops : [];
    const itineraryRanges = (state.trip && Array.isArray(state.trip.itineraryRanges))
      ? state.trip.itineraryRanges
      : [];
    const aiThumbBase64 = (extra && extra.aiThumbBase64) || (photo && state.aiThumbCache.get(photo.id)) || null;
    const geminiKey = global.ViajeDetector.getStoredGeminiKey();

    return Object.assign({
      locatedPhotos: located,
      tripStops: stops,
      itineraryRanges,
      aiThumbBase64,
      enableOcr: false,
      enableVisionAI: Boolean(state.aiPrefs.enableVisionAI && geminiKey),
      geminiApiKey: geminiKey
    }, extra || {});
  }

  async function applyDetectionResultToPhoto(photo, result, visualData) {
    photo.detectionResult = result;
    photo.suspiciousFutureClock = Boolean(result && result.suspiciousFutureClock);

    if (result && result.resolved && result.candidate && global.ViajeEngine.hasValidCoords(result.candidate.lat, result.candidate.lng)) {
      const c = result.candidate;
      photo.lat = Number(c.lat);
      photo.lng = Number(c.lng);
      photo.city = c.city || c.placeName || photo.city || null;
      photo.placeName = c.placeName || c.city || photo.placeName || null;
      photo.subPlace = (c.subPlace && c.subPlace !== photo.placeName) ? c.subPlace : (c.subPlace || null);
      photo.region = c.region || photo.region || null;
      photo.country = c.country || photo.country || null;
      photo.countryCode = c.countryCode || photo.countryCode || null;
      photo.code = c.code || photo.code || null;
      photo.flag = c.flag || photo.flag || null;
      photo.placeLabel = photo.city && photo.country ? `${photo.city}, ${photo.country}` : (photo.city || null);
      photo.locationSource = c.locationSource || photo.locationSource || 'auto';
      photo.locationConfidence = c.confidence || 0.9;
      photo.rangeId = c.locationSource === 'itinerary_range' && c.rangeId ? c.rangeId : null;
      photo.needsConfirmation = false;
    } else {
      photo.lat = null;
      photo.lng = null;
      photo.city = null;
      photo.placeName = null;
      photo.subPlace = null;
      photo.placeLabel = null;
      photo.rangeId = null;
      photo.needsConfirmation = true;
      photo.locationSource = 'pending';
    }
    photo.updatedAt = new Date().toISOString();

    if (visualData && visualData.aiThumbBase64) {
      setAiThumbCache(photo.id, visualData.aiThumbBase64);
    }
    return photo;
  }

  async function acquireUploadWakeLock() {
    if (uploadWakeLock && !uploadWakeLock.released) return true;
    if (
      typeof navigator === 'undefined' ||
      !('wakeLock' in navigator) ||
      !navigator.wakeLock ||
      typeof navigator.wakeLock.request !== 'function'
    ) {
      return false;
    }
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      uploadWakeLock = sentinel;
      if (sentinel && typeof sentinel.addEventListener === 'function') {
        sentinel.addEventListener('release', () => {
          if (uploadWakeLock === sentinel) uploadWakeLock = null;
        });
      }
      return true;
    } catch (_err) {
      uploadWakeLock = null;
      return false;
    }
  }

  async function releaseUploadWakeLock() {
    const sentinel = uploadWakeLock;
    uploadWakeLock = null;
    if (!sentinel || typeof sentinel.release !== 'function') return;
    try {
      await sentinel.release();
    } catch (_err) {
      /* noop */
    }
  }

  function updateUploadSessionPill() {
    const pill = $('upload-session-pill');
    const pillText = $('upload-session-pill-text');
    if (!pill) return;
    const count = Number(state.sessionUploadedCount) || 0;
    if (count <= 0) {
      pill.hidden = true;
      return;
    }
    const noun = count === 1 ? 'foto guardada' : 'fotos guardadas';
    if (pillText) {
      pillText.textContent = `Sesión: ${count} ${noun} · Puedes sumar otra tanda`;
    }
    pill.hidden = false;
  }

  function updateUploadPhaseHint(modeLabel) {
    const hintEl = $('upload-phase-hint');
    if (!hintEl) return;
    if (!uploadInProgress) {
      hintEl.hidden = true;
      hintEl.textContent = '';
      return;
    }
    const parts = [];
    if (uploadWakeLock && !uploadWakeLock.released) {
      parts.push('Pantalla activa');
    }
    if (modeLabel) {
      parts.push(modeLabel);
    }
    if (parts.length === 0) {
      hintEl.hidden = true;
      hintEl.textContent = '';
    } else {
      hintEl.textContent = parts.join(' · ');
      hintEl.hidden = false;
    }
  }

  async function copyTextToClipboard(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_err) {
        /* fallback below */
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_err2) {
      return false;
    }
  }

  async function handleFileUpload(fileList) {
    if (isReadOnly()) return;
    if (uploadInProgress) {
      showToast('Ya hay una subida en curso');
      return;
    }
    const files = Array.from(fileList || []).filter((f) => f && f.size >= 0);
    if (files.length === 0) return;

    uploadInProgress = true;
    uploadAbortRequested = false;
    if (uploadProgressHideTimer) {
      clearTimeout(uploadProgressHideTimer);
      uploadProgressHideTimer = null;
    }

    const progWrap = $('upload-progress-wrap');
    const progLabel = $('upload-progress-label');
    const progPct = $('upload-progress-pct');
    const progFill = $('upload-progress-fill');
    const cancelBtn = $('btn-upload-cancel');
    const retryWrap = $('upload-retry-wrap');
    const retryText = $('upload-retry-text');

    const READ_CONCURRENCY = 3;
    const PREFETCH_MAX_BYTES = 12 * 1024 * 1024;
    const prefetchMap = new Map();
    let added = 0;

    try {
      const trip = await ensureTripRecord();
      if (!Array.isArray(trip.itineraryRanges)) trip.itineraryRanges = [];

      if (retryWrap) retryWrap.hidden = true;
      if (progWrap) progWrap.hidden = false;
      if (progPct) progPct.textContent = '0%';
      if (progFill) progFill.style.width = '0%';
      if (cancelBtn) {
        cancelBtn.hidden = false;
        cancelBtn.disabled = false;
        const cancelSpan = cancelBtn.querySelector('span');
        if (cancelSpan) cancelSpan.textContent = 'Detener y conservar';
      }

      await acquireUploadWakeLock();
      updateUploadPhaseHint('');

      const existingQuickKeys = new Set(
        state.photos
          .filter((p) => p && !p.deletedAt && p.quickPreFingerprint)
          .map((p) => p.quickPreFingerprint)
      );
      const existingFingerprints = new Set(
        state.photos
          .filter((p) => p && !p.deletedAt && p.fingerprint)
          .map((p) => p.fingerprint)
      );

      let skippedDuplicates = 0;
      let skippedNonPhoto = 0;
      let failedCount = 0;
      const failedFiles = [];
      const gpsPhotoIds = [];
      const unlocatedPhotoIds = [];
      const readTimeoutMs = isMobile() ? 25000 : 40000;

      // Separate .ZIP packages from regular photo / RAW files
      const zipFiles = [];
      const regularFiles = [];
      const hasZipApi = Boolean(
        global.ViajeZip &&
        typeof global.ViajeZip.isZipFile === 'function' &&
        typeof global.ViajeZip.openZipEntries === 'function'
      );
      for (const f of files) {
        if (hasZipApi && global.ViajeZip.isZipFile(f)) {
          zipFiles.push(f);
        } else {
          regularFiles.push(f);
        }
      }

      const queueItems = [];
      if (zipFiles.length > 0) {
        updateUploadPhaseHint('Extrayendo .ZIP');
        for (let zIdx = 0; zIdx < zipFiles.length; zIdx++) {
          if (uploadAbortRequested) break;
          const zf = zipFiles[zIdx];
          if (progLabel) {
            progLabel.textContent = zipFiles.length > 1
              ? `Abriendo paquete .ZIP (${zIdx + 1}/${zipFiles.length})...`
              : 'Abriendo paquete .ZIP...';
          }
          try {
            const zipRes = await global.ViajeZip.openZipEntries(zf);
            skippedNonPhoto += Number(zipRes && zipRes.skippedEntries) || 0;
            const entries = (zipRes && Array.isArray(zipRes.entries)) ? zipRes.entries : [];
            for (const entry of entries) {
              if (!entry) continue;
              queueItems.push({
                name: entry.name || 'photo.jpg',
                size: Number(entry.size) || 0,
                lastModified: Number(entry.lastModified) || 0,
                isZipEntry: true,
                readFile: entry.readFile,
                readBytes: entry.readBytes
              });
            }
          } catch (zipErr) {
            failedCount += 1;
            failedFiles.push(zf);
            console.warn('Error opening ZIP file:', zf && zf.name, zipErr);
          }
        }
      }

      for (const rf of regularFiles) {
        queueItems.push({
          file: rf,
          name: rf.name || 'photo.jpg',
          size: Number(rf.size) || 0,
          lastModified: Number(rf.lastModified) || 0,
          isZipEntry: false
        });
      }

      const totalItems = queueItems.length;
      const thumbOnlyCache = isMobile() || totalItems > 10;
      const canPrefetchBytes = Boolean(
        global.ViajeExif && typeof global.ViajeExif.readFileBytes === 'function'
      );
      const hasAnyPrefetchCandidate = canPrefetchBytes && queueItems.some(
        (it) => it && !it.isZipEntry && it.file && it.size > 0 && it.size <= PREFETCH_MAX_BYTES
      );

      function getQuickKeyForTarget(target) {
        if (!global.ViajeExif || typeof global.ViajeExif.buildQuickPreFingerprint !== 'function') return '';
        return global.ViajeExif.buildQuickPreFingerprint(target);
      }

      function isQuickDuplicateItem(it) {
        if (!it) return false;
        if (it.isZipEntry && !(it.size > 0)) return false;
        const target = it.isZipEntry
          ? { name: it.name, size: it.size, lastModified: it.lastModified }
          : it.file;
        const qk = getQuickKeyForTarget(target);
        return Boolean(qk && qk !== '::0::0' && existingQuickKeys.has(qk));
      }

      function isPrefetchEligible(idx) {
        if (!canPrefetchBytes) return false;
        const it = queueItems[idx];
        if (!it || it.isZipEntry || !it.file) return false;
        if (!(it.size > 0 && it.size <= PREFETCH_MAX_BYTES)) return false;
        if (isQuickDuplicateItem(it)) return false;
        return true;
      }

      function schedulePrefetch(startIdx) {
        if (!canPrefetchBytes || uploadAbortRequested) return;
        let nonDupAhead = 0;
        for (let j = startIdx; j < totalItems && prefetchMap.size < READ_CONCURRENCY; j++) {
          const candidate = queueItems[j];
          if (!candidate) continue;
          if (prefetchMap.has(j)) {
            nonDupAhead += 1;
            if (nonDupAhead >= READ_CONCURRENCY) break;
            continue;
          }
          if (isQuickDuplicateItem(candidate)) {
            continue;
          }
          nonDupAhead += 1;
          if (isPrefetchEligible(j)) {
            const p = global.ViajeExif.readFileBytes(candidate.file, { timeoutMs: readTimeoutMs })
              .then((bytes) => ({ ok: true, bytes }))
              .catch((err) => ({ ok: false, err }));
            prefetchMap.set(j, p);
          }
          if (nonDupAhead >= READ_CONCURRENCY) break;
        }
      }

      // ---------------------------------------------------------------------
      // PHASE A: Pre-filter, Controlled Parallel Prefetch (x3), Compress & IDB 1-by-1
      // ---------------------------------------------------------------------
      if (totalItems > 0 && !uploadAbortRequested) {
        schedulePrefetch(0);
      }

      for (let i = 0; i < totalItems; i++) {
        if (uploadAbortRequested) break;
        const item = queueItems[i];
        const pct = Math.round((i / totalItems) * 60);
        const activePrefetchMode = !item.isZipEntry && (
          prefetchMap.size > 0 ||
          (hasAnyPrefetchCandidate && item.size > 0 && item.size <= PREFETCH_MAX_BYTES)
        );
        updateUploadPhaseHint(
          item.isZipEntry ? 'Extrayendo .ZIP' : (activePrefetchMode ? 'Lectura x3' : '')
        );
        if (progLabel) {
          if (item.isZipEntry) {
            progLabel.textContent = `Guardadas ${added}/${totalItems} · Extrayendo .ZIP (${i + 1}/${totalItems})...`;
          } else if (activePrefetchMode) {
            progLabel.textContent = `Guardadas ${added}/${totalItems} · Leyendo iCloud (x3) (${i + 1}/${totalItems})...`;
          } else {
            progLabel.textContent = `Guardadas ${added}/${totalItems} · Leyendo ${i + 1}/${totalItems}...`;
          }
        }
        if (progPct) progPct.textContent = `${pct}%`;
        if (progFill) progFill.style.width = `${pct}%`;

        if (isQuickDuplicateItem(item)) {
          prefetchMap.delete(i);
          skippedDuplicates += 1;
          schedulePrefetch(i + 1);
          continue;
        }

        let entryFile = null;
        let preReadBytes = null;
        let quickKey = (!item.isZipEntry || item.size > 0)
          ? getQuickKeyForTarget(
            item.isZipEntry
              ? { name: item.name, size: item.size, lastModified: item.lastModified }
              : item.file
          )
          : '';

        try {
          let fileToProcess = null;
          if (item.isZipEntry) {
            entryFile = await item.readFile();
            if (!quickKey && entryFile && entryFile.size > 0) {
              quickKey = getQuickKeyForTarget(entryFile);
              if (quickKey && quickKey !== '::0::0' && existingQuickKeys.has(quickKey)) {
                skippedDuplicates += 1;
                entryFile = null;
                schedulePrefetch(i + 1);
                continue;
              }
            }
            fileToProcess = entryFile;
          } else {
            if (prefetchMap.has(i)) {
              const prefRes = await prefetchMap.get(i);
              prefetchMap.delete(i);
              schedulePrefetch(i + 1);
              if (!prefRes || !prefRes.ok) {
                throw (prefRes && prefRes.err) || new Error('Error leyendo archivo');
              }
              preReadBytes = prefRes.bytes;
            } else {
              schedulePrefetch(i + 1);
            }
            fileToProcess = item.file;
          }

          const processed = await global.ViajeExif.processPhotoFile(fileToProcess, {
            preReadBytes,
            cameraClockOffsets: state.cameraClockOffsets,
            tripId: trip.id,
            skipAiThumb: true,
            readTimeoutMs
          });
          preReadBytes = null;
          entryFile = null;
          fileToProcess = null;

          const photo = processed.photo;
          if (quickKey) {
            photo.quickPreFingerprint = quickKey;
          }

          if (photo.fingerprint && existingFingerprints.has(photo.fingerprint)) {
            skippedDuplicates += 1;
            if (quickKey && quickKey !== '::0::0') existingQuickKeys.add(quickKey);
            continue;
          }

          const cascade = await global.ViajeDetector.detectLocationCascade(
            photo,
            buildDetectorContext(photo, {
              enableOcr: false,
              enableVisionAI: false
            })
          );
          await applyDetectionResultToPhoto(photo, cascade);

          const blobs = (processed.thumbBlob || processed.fullBlob)
            ? { thumbBlob: processed.thumbBlob || null, fullBlob: processed.fullBlob || null }
            : null;
          await global.ViajeStorage.putPhoto(photo, blobs);
          if (blobs) {
            cachePhotoBlobs(photo.id, blobs, { thumbOnly: thumbOnlyCache });
          }

          state.photos.push(photo);
          if (photo.fingerprint) existingFingerprints.add(photo.fingerprint);
          if (quickKey && quickKey !== '::0::0') existingQuickKeys.add(quickKey);
          added += 1;

          if (global.ViajeEngine.hasValidCoords(photo.lat, photo.lng)) {
            gpsPhotoIds.push(photo.id);
          } else if (!cascade.resolved) {
            unlocatedPhotoIds.push(photo.id);
          }
        } catch (err) {
          preReadBytes = null;
          entryFile = null;
          prefetchMap.delete(i);
          failedCount += 1;
          if (!item.isZipEntry && item.file) {
            failedFiles.push(item.file);
          }
          console.warn('Error processing file:', item && item.name, err);
        }

        const donePct = Math.round(((i + 1) / totalItems) * 60);
        if (progLabel) {
          progLabel.textContent = `Guardadas ${added}/${totalItems}${skippedDuplicates ? ` · ${skippedDuplicates} omitidas` : ''}...`;
        }
        if (progPct) progPct.textContent = `${donePct}%`;
        if (progFill) progFill.style.width = `${donePct}%`;

        await new Promise((r) => setTimeout(r, 0));
        if (uploadAbortRequested) break;
      }

      // Immediate UI refresh so saved photos appear right away
      refreshAllUI(added > 0);

      // ---------------------------------------------------------------------
      // PHASE B: Deferred Reverse Geocoding for GPS Photos
      // ---------------------------------------------------------------------
      if (!uploadAbortRequested && gpsPhotoIds.length > 0) {
        updateUploadPhaseHint('');
        const gpsIdSet = new Set(gpsPhotoIds);
        const gpsPhotos = state.photos.filter((p) => p && !p.deletedAt && gpsIdSet.has(p.id));
        if (gpsPhotos.length > 0) {
          if (progLabel) progLabel.textContent = 'Detectando ciudades en el mapa...';
          if (progPct) progPct.textContent = '65%';
          if (progFill) progFill.style.width = '65%';
          await global.ViajeExif.batchReverseGeocode(gpsPhotos, global.ViajeStorage, {
            onProgress: (info) => {
              if (info && info.totalCells > 0) {
                const p = 65 + Math.round((info.completedCells / info.totalCells) * 15);
                if (progPct) progPct.textContent = `${p}%`;
                if (progFill) progFill.style.width = `${p}%`;
              }
            }
          });
          for (const gp of gpsPhotos) {
            await global.ViajeStorage.updatePhoto(gp);
          }
        }
      }

      // ---------------------------------------------------------------------
      // PHASE C: Deferred Level 3 (Vision AI / OCR) for Unlocated Photos
      // ---------------------------------------------------------------------
      const geminiKey = global.ViajeDetector.getStoredGeminiKey();
      const shouldRunLevel3 = Boolean(
        (state.aiPrefs.enableVisionAI && geminiKey) || state.aiPrefs.enableOcr
      );

      if (!uploadAbortRequested && unlocatedPhotoIds.length > 0 && shouldRunLevel3) {
        updateUploadPhaseHint('');
        for (let i = 0; i < unlocatedPhotoIds.length; i++) {
          if (uploadAbortRequested) break;
          const pid = unlocatedPhotoIds[i];
          const photo = state.photos.find((p) => p && !p.deletedAt && p.id === pid);
          if (!photo || global.ViajeEngine.hasValidCoords(photo.lat, photo.lng)) continue;

          if (progLabel) progLabel.textContent = `Analizando visualmente ${i + 1} / ${unlocatedPhotoIds.length}...`;
          const pct = 80 + Math.round(((i + 0.5) / unlocatedPhotoIds.length) * 18);
          if (progPct) progPct.textContent = `${pct}%`;
          if (progFill) progFill.style.width = `${pct}%`;

          let sourceBlob = null;
          let aiThumbBase64 = null;
          try {
            const rec = await global.ViajeStorage.getPhotoBlobs(pid);
            sourceBlob = rec ? (rec.fullBlob || rec.thumbBlob || null) : null;
            if (
              state.aiPrefs.enableVisionAI &&
              geminiKey &&
              sourceBlob &&
              global.ViajeExif &&
              typeof global.ViajeExif.generateAiThumbFromBlob === 'function'
            ) {
              aiThumbBase64 = await global.ViajeExif.generateAiThumbFromBlob(sourceBlob);
            }

            const cascade3 = await global.ViajeDetector.detectLocationCascade(
              photo,
              buildDetectorContext(photo, {
                aiThumbBase64,
                visualData: {
                  visualSignature: photo.visualSignature,
                  fullBlob: sourceBlob
                },
                enableOcr: Boolean(state.aiPrefs.enableOcr),
                enableVisionAI: Boolean(state.aiPrefs.enableVisionAI && geminiKey),
                geminiApiKey: geminiKey
              })
            );
            await applyDetectionResultToPhoto(photo, cascade3);
            await global.ViajeStorage.updatePhoto(photo);
          } catch (err3) {
            console.warn('Error in deferred Level 3 detection:', photo.fileName, err3);
          } finally {
            aiThumbBase64 = null;
            sourceBlob = null;
          }
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (cancelBtn) cancelBtn.hidden = true;
      if (progPct) progPct.textContent = '100%';
      if (progFill) progFill.style.width = '100%';
      if (progLabel) {
        if (uploadAbortRequested) {
          progLabel.textContent = `Detenido · ${added} guardadas${skippedDuplicates ? ` · ${skippedDuplicates} omitidas` : ''}`;
        } else if (added > 0 || skippedDuplicates > 0) {
          progLabel.textContent = `Completado · ${added} guardadas${skippedDuplicates ? ` · ${skippedDuplicates} omitidas` : ''}`;
        } else if (skippedNonPhoto > 0) {
          progLabel.textContent = `Sin fotos válidas · ${skippedNonPhoto} archivo(s) no-foto omitido(s)`;
        } else {
          progLabel.textContent = 'No se procesaron archivos válidos';
        }
      }
      uploadProgressHideTimer = setTimeout(() => {
        if (progWrap) progWrap.hidden = true;
        uploadProgressHideTimer = null;
      }, 2400);

      refreshAllUI(added > 0);
      renderReviewTray();
      renderItineraryRanges();

      if (failedFiles.length > 0) {
        lastFailedUploadFiles = failedFiles.slice();
        if (retryText) {
          retryText.textContent = `${added} guardadas · ${skippedDuplicates} omitidas · ${failedFiles.length} pendientes de iCloud`;
        }
        if (retryWrap) retryWrap.hidden = false;
      } else {
        lastFailedUploadFiles = [];
        if (retryWrap) retryWrap.hidden = true;
      }

      const nonPhotoNote = skippedNonPhoto > 0 ? ` · ${skippedNonPhoto} no-foto omitido(s)` : '';
      if (uploadAbortRequested) {
        showToast(`Subida detenida · ${added} foto(s) conservada(s)`);
      } else if (added > 0) {
        const pendingNow = state.journey ? state.journey.pendingPhotos.length : 0;
        if (pendingNow > 0 && failedFiles.length === 0) {
          activateUploadTab('review');
        }
        showToast(`${added} foto(s) importada(s)${pendingNow ? ` · ${pendingNow} en Bandeja de Revisión` : ''}${failedCount ? ` · ${failedCount} pendiente(s)` : ''}${nonPhotoNote}`);
      } else if (skippedDuplicates > 0 && failedFiles.length === 0) {
        showToast(`${skippedDuplicates} foto(s) ya existían en la bitácora${nonPhotoNote}`);
      } else if (failedFiles.length > 0) {
        showToast(`${failedFiles.length} archivo(s) fallaron o tardaron en descargar de iCloud`);
      } else if (skippedNonPhoto > 0) {
        showToast(`El paquete .ZIP no contenía fotos válidas (${skippedNonPhoto} omitido(s))`);
      }
    } finally {
      prefetchMap.clear();
      if (added > 0) {
        state.sessionUploadedCount += added;
        updateUploadSessionPill();
      }
      uploadInProgress = false;
      updateUploadPhaseHint('');
      await releaseUploadWakeLock();
      if (cancelBtn) cancelBtn.hidden = true;
    }
  }

  async function assignLocationToPhoto(photoId, loc) {
    const photo = state.photos.find((p) => p && p.id === photoId);
    if (!photo) return false;

    const resolvedLoc = Object.assign({}, loc || {});
    let lat = resolvedLoc.lat;
    let lng = resolvedLoc.lng;

    // Anti-Null-Island (0, 0) Guard
    if (!global.ViajeEngine.hasValidCoords(lat, lng)) {
      const queryName = String(resolvedLoc.placeName || resolvedLoc.city || '').trim();
      if (queryName && global.ViajeGeo) {
        const offlineCity = global.ViajeGeo.findCityByName(queryName);
        if (offlineCity && global.ViajeEngine.hasValidCoords(offlineCity.lat, offlineCity.lng)) {
          lat = offlineCity.lat;
          lng = offlineCity.lng;
          resolvedLoc.region = resolvedLoc.region || offlineCity.region;
          resolvedLoc.country = resolvedLoc.country || offlineCity.country;
          resolvedLoc.countryCode = resolvedLoc.countryCode || offlineCity.countryCode;
          resolvedLoc.code = resolvedLoc.code || offlineCity.code;
          resolvedLoc.flag = resolvedLoc.flag || offlineCity.flag;
        } else if (typeof global.ViajeGeo.searchCitiesOnline === 'function') {
          try {
            const qOnline = resolvedLoc.country ? `${queryName} ${resolvedLoc.country}` : queryName;
            const hits = await global.ViajeGeo.searchCitiesOnline(qOnline, 1);
            const hit = Array.isArray(hits) && hits[0] ? hits[0] : null;
            if (hit && global.ViajeEngine.hasValidCoords(hit.lat, hit.lng)) {
              lat = hit.lat;
              lng = hit.lng;
              resolvedLoc.placeName = resolvedLoc.placeName || hit.placeName || hit.name;
              resolvedLoc.city = resolvedLoc.city || hit.placeName || hit.name;
              resolvedLoc.subPlace = resolvedLoc.subPlace || hit.subPlace || '';
              resolvedLoc.region = resolvedLoc.region || hit.region || '';
              resolvedLoc.country = resolvedLoc.country || hit.country || '';
              resolvedLoc.countryCode = resolvedLoc.countryCode || hit.countryCode || '';
              resolvedLoc.code = resolvedLoc.code || hit.code || '';
              resolvedLoc.flag = resolvedLoc.flag || hit.flag || '';
            }
          } catch (_err) {
            /* handled below */
          }
        }
      }
    }

    if (!global.ViajeEngine.hasValidCoords(lat, lng)) {
      showToast('No se encontraron coordenadas válidas para ese lugar; búscalo o márcalo en el globo.');
      return false;
    }

    lat = Number(lat);
    lng = Number(lng);

    const meta = global.ViajeGeo
      ? (global.ViajeGeo.findNearestCity(lat, lng, 45)?.city || null)
      : null;

    const rawPlace = {
      placeName: resolvedLoc.placeName || resolvedLoc.city || (meta && meta.name) || photo.placeName || photo.city || 'Ubicación',
      subPlace: resolvedLoc.subPlace || resolvedLoc.landmark || '',
      region: resolvedLoc.region || (meta && meta.region) || '',
      country: resolvedLoc.country || (meta && meta.country) || '',
      countryCode: resolvedLoc.countryCode || (meta && meta.countryCode) || '',
      code: resolvedLoc.code || (meta && meta.code) || '',
      flag: resolvedLoc.flag || (meta && meta.flag) || ''
    };

    const norm = (global.ViajeGeo && typeof global.ViajeGeo.normalizePlaceResult === 'function')
      ? global.ViajeGeo.normalizePlaceResult(rawPlace)
      : rawPlace;

    photo.lat = lat;
    photo.lng = lng;
    photo.placeName = norm.placeName || rawPlace.placeName || 'Ubicación';
    photo.city = photo.placeName;
    photo.subPlace = (norm.subPlace && norm.subPlace !== photo.placeName)
      ? norm.subPlace
      : (rawPlace.subPlace && rawPlace.subPlace !== photo.placeName ? rawPlace.subPlace : null);
    photo.region = norm.region || rawPlace.region || '';
    photo.country = norm.country || rawPlace.country || '';
    photo.countryCode = norm.countryCode || rawPlace.countryCode || '';
    photo.code = norm.code || rawPlace.code || '';
    photo.flag = norm.flag || rawPlace.flag || '';
    photo.placeLabel = photo.city && photo.country ? `${photo.city}, ${photo.country}` : photo.city;
    photo.locationSource = resolvedLoc.locationSource || 'manual';
    photo.locationConfidence = resolvedLoc.confidence || 1.0;
    photo.needsConfirmation = false;
    photo.updatedAt = new Date().toISOString();

    await global.ViajeStorage.updatePhoto(photo);
    refreshAllUI(false);
    const matchingStop = state.journey.stops.find((st) => st.photos.some((sp) => sp.id === photo.id));
    if (matchingStop) {
      selectStop(matchingStop.key, true);
    }
    showToast(`Foto ubicada en ${photo.placeName}${photo.subPlace ? ' · ' + photo.subPlace : ''}`);
    return true;
  }

  async function runBatchTemporalMatch(silent, options) {
    const opts = options || {};
    const includeRangeAssigned = Boolean(opts.includeRangeAssigned);
    const pending = state.journey ? state.journey.pendingPhotos : [];
    const rangeAssigned = includeRangeAssigned
      ? state.photos.filter(
          (p) => p && !p.deletedAt && (p.locationSource === 'itinerary_range' || p.locationSource === 'temporal')
        )
      : [];
    const fallbackGpsPhotos = state.photos.filter(
      (p) =>
        p &&
        !p.deletedAt &&
        global.ViajeEngine.hasValidCoords(p.lat, p.lng) &&
        p.locationSource !== 'manual' &&
        p.locationSource !== 'itinerary_range' &&
        (p.geocodeSource === 'local-fallback' || !p.geocodeResolved)
    );

    if (pending.length === 0 && rangeAssigned.length === 0 && fallbackGpsPhotos.length === 0) {
      if (!silent) showToast('No hay fotos pendientes');
      return 0;
    }

    let resolvedCount = 0;
    let suggestedCount = 0;
    let reevaluatedCount = 0;
    const itineraryRanges = (state.trip && Array.isArray(state.trip.itineraryRanges))
      ? state.trip.itineraryRanges
      : [];

    for (const photo of fallbackGpsPhotos) {
      const pLat = Number(photo.lat);
      const pLng = Number(photo.lng);
      const pTime = photo.takenAt || photo.rawTakenAt;
      const rangeMatch =
        includeRangeAssigned && itineraryRanges.length > 0 && pTime
          ? global.ViajeEngine.matchItineraryRange(pTime, itineraryRanges)
          : null;
      const rangeDist =
        rangeMatch && global.ViajeGeo
          ? global.ViajeGeo.distanceKm({ lat: pLat, lng: pLng }, rangeMatch)
          : Infinity;

      let candidateMeta = null;
      if (rangeMatch && Number.isFinite(rangeDist) && rangeDist <= 45) {
        candidateMeta = rangeMatch;
      } else if (global.ViajeGeo && typeof global.ViajeGeo.findNearestCity === 'function') {
        const nearest = global.ViajeGeo.findNearestCity(pLat, pLng, 60, { excludeAirports: true });
        if (nearest && nearest.city) {
          candidateMeta = nearest.city;
        }
      }

      if (candidateMeta) {
        const rawMeta = {
          placeName: candidateMeta.placeName || candidateMeta.name || candidateMeta.city || '',
          subPlace: candidateMeta.subPlace || photo.subPlace || '',
          region: candidateMeta.region || photo.region || '',
          country: candidateMeta.country || photo.country || '',
          countryCode: candidateMeta.countryCode || photo.countryCode || '',
          code: candidateMeta.code || photo.code || '',
          flag: candidateMeta.flag || photo.flag || ''
        };
        const norm = (global.ViajeGeo && typeof global.ViajeGeo.normalizePlaceResult === 'function')
          ? global.ViajeGeo.normalizePlaceResult(rawMeta)
          : rawMeta;
        const nextPlace = norm.placeName || rawMeta.placeName;
        const nextCountry = norm.country || rawMeta.country || '';
        const normText = (v) => (global.ViajeGeo && typeof global.ViajeGeo.normalizeText === 'function')
          ? global.ViajeGeo.normalizeText(v)
          : String(v || '').trim().toLowerCase();

        if (
          nextPlace &&
          (normText(nextPlace) !== normText(photo.placeName || photo.city || '') ||
            normText(nextCountry) !== normText(photo.country || ''))
        ) {
          photo.placeName = nextPlace;
          photo.city = nextPlace;
          photo.region = norm.region || rawMeta.region || null;
          photo.country = nextCountry || null;
          photo.countryCode = norm.countryCode || rawMeta.countryCode || null;
          photo.code = norm.code || rawMeta.code || null;
          photo.flag = norm.flag || rawMeta.flag || null;
          photo.placeLabel = photo.city && photo.country ? `${photo.city}, ${photo.country}` : photo.city;
          photo.updatedAt = new Date().toISOString();
          await global.ViajeStorage.updatePhoto(photo);
          reevaluatedCount += 1;
        }
      }
    }

    for (const photo of pending) {
      const res = await global.ViajeDetector.detectLocationCascade(
        photo,
        buildDetectorContext(photo, { enableOcr: false, enableVisionAI: false })
      );
      const prevCand = photo.detectionResult && photo.detectionResult.candidate;
      const shouldOverwrite = Boolean(
        res.resolved === true ||
        !prevCand ||
        (res.candidate && (res.candidate.confidence || 0) >= (prevCand.confidence || 0))
      );

      if (shouldOverwrite) {
        await applyDetectionResultToPhoto(photo, res);
        await global.ViajeStorage.updatePhoto(photo);
      } else {
        photo.suspiciousFutureClock = Boolean(res.suspiciousFutureClock);
        if (photo.detectionResult) {
          photo.detectionResult.suspiciousFutureClock = photo.suspiciousFutureClock;
        }
      }

      if (res.resolved) resolvedCount += 1;
      else if (shouldOverwrite && res.candidate) suggestedCount += 1;
    }

    for (const photo of rangeAssigned) {
      const wasTemporalOnly = photo.locationSource === 'temporal';
      const probe = Object.assign({}, photo, {
        lat: null,
        lng: null,
        city: null,
        placeName: null,
        subPlace: null,
        region: null,
        country: null,
        countryCode: null,
        code: null,
        flag: null,
        rangeId: null
      });
      const res = await global.ViajeDetector.detectLocationCascade(
        probe,
        buildDetectorContext(photo, { enableOcr: false, enableVisionAI: false })
      );
      const nextCand = res && res.resolved ? res.candidate : null;
      if (wasTemporalOnly && (!nextCand || nextCand.locationSource !== 'itinerary_range')) {
        continue;
      }
      const changed = nextCand
        ? (
            Number(photo.lat) !== Number(nextCand.lat) ||
            Number(photo.lng) !== Number(nextCand.lng) ||
            (photo.placeName || '') !== (nextCand.placeName || nextCand.city || '') ||
            (photo.subPlace || '') !== (nextCand.subPlace || '') ||
            (photo.rangeId || null) !== (nextCand.rangeId || null) ||
            photo.locationSource !== (nextCand.locationSource || 'auto')
          )
        : true;

      if (changed) {
        await applyDetectionResultToPhoto(photo, res);
        await global.ViajeStorage.updatePhoto(photo);
        reevaluatedCount += 1;
      }
    }

    refreshAllUI(resolvedCount > 0 || reevaluatedCount > 0);
    renderReviewTray();
    renderItineraryRanges();
    if (!silent) {
      const parts = [`${resolvedCount} ubicada(s)`];
      if (reevaluatedCount > 0) parts.push(`${reevaluatedCount} reajustada(s)`);
      if (suggestedCount > 0) parts.push(`${suggestedCount} sugerida(s)`);
      showToast(`Nivel 2 (Rangos / Temporal): ${parts.join(', ')}`);
    }
    return resolvedCount + reevaluatedCount;
  }

  async function analyzePhotoVisualAI(photoId) {
    const photo = state.photos.find((p) => p && p.id === photoId);
    if (!photo) return;
    showToast('Analizando imagen (Visión IA / OCR)...');

    const aiThumb = await ensureAiThumbBase64(photo);
    const geminiKey = global.ViajeDetector.getStoredGeminiKey();
    let fullBlob = null;
    try {
      const rec = await global.ViajeStorage.getPhotoBlobs(photo.id);
      if (rec) fullBlob = rec.fullBlob || rec.thumbBlob || null;
    } catch (err) {
      console.warn('[Viaje] No se pudo leer blob local para análisis IA:', err);
    }

    const cascade = await global.ViajeDetector.detectLocationCascade(
      photo,
      buildDetectorContext(photo, {
        aiThumbBase64: aiThumb,
        visualData: { visualSignature: photo.visualSignature, fullBlob },
        enableOcr: true,
        enableVisionAI: Boolean(geminiKey),
        geminiApiKey: geminiKey
      })
    );

    await applyDetectionResultToPhoto(photo, cascade, { aiThumbBase64: aiThumb });
    await global.ViajeStorage.updatePhoto(photo);
    refreshAllUI(false);
    renderReviewTray();

    const visionErr = cascade.trace?.find((t) => t.level === 3)?.details?.visionAI?.error;
    if (cascade.candidate) {
      showToast(`Sugerencia visual: ${cascade.candidate.label || cascade.candidate.placeName}`);
    } else if (!geminiKey) {
      showToast('Sin coincidencia OCR local. Configura una Gemini API Key gratis en Ajustes → Visión IA.');
    } else if (visionErr && !cascade.resolved && !cascade.candidate) {
      showToast(`Visión IA: ${visionErr}`, 5500);
    } else {
      showToast('No se identificó un lugar claro en la imagen');
    }
  }

  async function renderReviewTray() {
    const listEl = $('review-tray-list');
    const countEl = $('review-tray-count');
    if (!listEl || !countEl) return;

    const pending = state.journey ? state.journey.pendingPhotos : [];
    countEl.textContent = `${pending.length} pendiente(s)`;

    if (pending.length === 0) {
      listEl.innerHTML = `<div class="review-empty">Todas tus fotografías tienen ubicación asignada en el globo 3D.</div>`;
      return;
    }

    // Ensure every pending photo has a trace object
    for (const p of pending) {
      if (!p.detectionResult) {
        p.detectionResult = await global.ViajeDetector.detectLocationCascade(
          p,
          buildDetectorContext(p, { enableOcr: false, enableVisionAI: false })
        );
        p.suspiciousFutureClock = Boolean(p.detectionResult.suspiciousFutureClock);
      }
    }

    const stops = state.journey ? state.journey.stops : [];

    listEl.innerHTML = pending.map((p) => {
      const det = p.detectionResult || { trace: [], candidate: null, quickCandidates: [] };
      const thumb = getPhotoThumbUrl(p);
      const trace = Array.isArray(det.trace) ? det.trace : [];
      const cand = det.candidate;
      const quickStops = stops.slice(0, 8);
      const quickCities = (det.quickCandidates || []).slice(0, 6);
      const dtVal = toDatetimeLocalValue(p.takenAt || p.rawTakenAt);
      const isNoExifDate = p.dateSource === 'file_modified' || p.dateSource === 'import_time';

      return `
        <article class="review-card" data-review-id="${escapeHtml(p.id)}">
          <div class="review-card-head">
            ${thumb ? `<img class="review-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" decoding="async" />` : `<div class="review-thumb stop-thumb-fallback">RAW</div>`}
            <div class="review-meta">
              <div class="review-filename">${escapeHtml(p.fileName || p.title || 'Fotografía')}</div>
              <div class="review-sub">
                <span>${escapeHtml(p.format || 'IMG')} · ${escapeHtml(p.camera || 'Cámara desconocida')} · ${escapeHtml(formatShortDateTime(p.takenAt || p.rawTakenAt) || 'Sin fecha')}</span>
                ${isNoExifDate ? '<span class="badge-no-exif">Fecha sin EXIF</span>' : ''}
              </div>
              <div class="toolbar-row" style="margin-top:6px;">
                <button class="btn btn-sm" type="button" data-analyze-ai="${escapeHtml(p.id)}">Analizar imagen (Visión IA / OCR)</button>
                <button class="btn btn-sm btn-danger-soft" type="button" data-delete-pending="${escapeHtml(p.id)}">Eliminar</button>
              </div>
            </div>
          </div>

          ${p.suspiciousFutureClock ? `
            <div class="future-clock-alert">
              <span>Fecha futura detectada en el reloj de la cámara (${escapeHtml(formatDateTimeWithYear(p.takenAt))}).</span>
              <button class="btn btn-sm btn-primary" type="button" data-calibrate-photo="${escapeHtml(p.id)}">Calibrar reloj de cámara</button>
            </div>
          ` : ''}

          <div class="trace-list">
            ${trace.map((st) => `
              <div class="trace-step is-${escapeHtml(st.status || 'missed')}">
                <div class="trace-step-title">${escapeHtml(st.title)}</div>
                <div class="trace-step-summary">${escapeHtml(st.summary)}</div>
              </div>
            `).join('')}
          </div>

          ${cand ? `
            <div class="suggestion-banner">
              <div style="min-width:0;">
                <div class="eyebrow" style="color:var(--accent)">Sugerencia Nivel ${det.level} · ${Math.round((cand.confidence || 0.75) * 100)}% confianza</div>
                <div style="font-weight:600;margin-top:2px;">${escapeHtml(cand.label || cand.placeName || 'Ubicación sugerida')}</div>
                ${cand.subPlace && cand.subPlace !== cand.placeName ? `<div class="muted-text" style="color:var(--accent);">${escapeHtml(cand.subPlace)}</div>` : ''}
                ${cand.visualClues ? `<div class="muted-text">${escapeHtml(cand.visualClues)}</div>` : ''}
              </div>
              <button class="btn btn-sm btn-primary" type="button" data-confirm-cand="${escapeHtml(p.id)}">Confirmar sugerencia</button>
            </div>
          ` : ''}

          <div class="field-group">
            <div class="field-label">Nivel 4 · Asignar parada o ciudad manualmente</div>
            <div class="quick-chips-row">
              ${quickStops.map((st) => `
                <button class="chip-city" type="button" data-assign-stop="${escapeHtml(p.id)}" data-stop-lat="${st.lat}" data-stop-lng="${st.lng}" data-stop-name="${escapeHtml(st.placeName)}" data-stop-country="${escapeHtml(st.country)}">
                  ${escapeHtml(st.indexLabel)} · ${escapeHtml(st.title)}
                </button>
              `).join('')}
              ${quickCities.filter((qc) => !quickStops.some((st) => st.placeName === qc.city)).slice(0, 5).map((qc) => `
                <button class="chip-city" type="button" data-assign-stop="${escapeHtml(p.id)}" data-stop-lat="${qc.lat}" data-stop-lng="${qc.lng}" data-stop-name="${escapeHtml(qc.city)}" data-stop-country="${escapeHtml(qc.country || '')}">
                  ${escapeHtml(qc.city)}
                </button>
              `).join('')}
            </div>

            <div class="city-search-row" style="margin-top:4px;">
              <input class="input-clean" type="text" placeholder="Buscar ciudad en el mundo..." data-city-query="${escapeHtml(p.id)}" />
              <button class="btn btn-sm" type="button" data-pick-pending="${escapeHtml(p.id)}">Marcar en el globo 3D</button>
            </div>
            <div class="city-results" data-city-results="${escapeHtml(p.id)}" hidden></div>

            <div class="field-grid-2" style="margin-top:6px;">
              <input class="input-clean input-dt" type="datetime-local" value="${escapeHtml(dtVal)}" data-pending-dt="${escapeHtml(p.id)}" aria-label="Fecha y hora" />
              <div style="display:flex;gap:6px;min-width:0;">
                <input class="input-clean" type="text" value="${escapeHtml(p.caption || '')}" placeholder="Nota opcional..." data-pending-note="${escapeHtml(p.id)}" />
                <button class="btn btn-sm" type="button" data-save-pending-meta="${escapeHtml(p.id)}">Guardar</button>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');

    // Wire events inside Review Tray cards
    listEl.querySelectorAll('[data-analyze-ai]').forEach((btn) => {
      btn.addEventListener('click', () => analyzePhotoVisualAI(btn.dataset.analyzeAi));
    });

    listEl.querySelectorAll('[data-delete-pending]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.deletePending;
        await global.ViajeStorage.deletePhoto(id);
        revokePhotoUrls(id);
        state.photos = state.photos.filter((p) => p.id !== id);
        refreshAllUI(false);
        showToast('Fotografía eliminada');
      });
    });

    listEl.querySelectorAll('[data-calibrate-photo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = state.photos.find((x) => x.id === btn.dataset.calibratePhoto);
        openClockCalibrator(p ? (p.camera || '__ALL__') : '__ALL__');
      });
    });

    listEl.querySelectorAll('[data-confirm-cand]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const p = state.photos.find((x) => x.id === btn.dataset.confirmCand);
        const cand = p && p.detectionResult && p.detectionResult.candidate;
        if (!p || !cand) return;
        await assignLocationToPhoto(p.id, {
          lat: cand.lat,
          lng: cand.lng,
          city: cand.city || cand.placeName,
          placeName: cand.placeName || cand.city,
          subPlace: cand.subPlace || cand.landmark || '',
          region: cand.region,
          country: cand.country,
          countryCode: cand.countryCode,
          code: cand.code,
          flag: cand.flag,
          locationSource: cand.locationSource || 'suggested',
          confidence: cand.confidence || 0.85
        });
      });
    });

    listEl.querySelectorAll('[data-assign-stop]').forEach((chip) => {
      chip.addEventListener('click', async () => {
        await assignLocationToPhoto(chip.dataset.assignStop, {
          lat: Number(chip.dataset.stopLat),
          lng: Number(chip.dataset.stopLng),
          placeName: chip.dataset.stopName,
          city: chip.dataset.stopName,
          country: chip.dataset.stopCountry,
          locationSource: 'manual_chip',
          confidence: 1.0
        });
      });
    });

    listEl.querySelectorAll('[data-city-query]').forEach((inp) => {
      const pid = inp.dataset.cityQuery;
      const resBox = listEl.querySelector(`[data-city-results="${pid}"]`);
      wireWorldwideCitySearch(inp, resBox, async (c) => {
        await assignLocationToPhoto(pid, {
          lat: c.lat,
          lng: c.lng,
          city: c.placeName || c.name,
          placeName: c.placeName || c.name,
          subPlace: c.subPlace || '',
          region: c.region,
          country: c.country,
          countryCode: c.countryCode,
          code: c.code,
          flag: c.flag,
          locationSource: 'manual_search',
          confidence: 1.0
        });
      });
    });

    listEl.querySelectorAll('[data-pick-pending]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = state.photos.find((x) => x.id === btn.dataset.pickPending);
        startPickOnGlobe({
          mode: 'pending',
          photoId: btn.dataset.pickPending,
          returnModal: 'upload-modal',
          bannerText: `Toca en el globo 3D para ubicar: ${p ? p.fileName : 'foto'}`
        });
      });
    });

    listEl.querySelectorAll('[data-save-pending-meta]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.dataset.savePendingMeta;
        const p = state.photos.find((x) => x.id === pid);
        if (!p) return;
        const dtInp = listEl.querySelector(`[data-pending-dt="${pid}"]`);
        const noteInp = listEl.querySelector(`[data-pending-note="${pid}"]`);
        if (dtInp && dtInp.value) {
          p.takenAt = dtInp.value.length === 16 ? `${dtInp.value}:00` : dtInp.value;
        }
        if (noteInp) {
          p.caption = noteInp.value.trim();
        }

        const cascade = await global.ViajeDetector.detectLocationCascade(
          p,
          buildDetectorContext(p, { enableOcr: false, enableVisionAI: false })
        );
        const prevCand = p.detectionResult && p.detectionResult.candidate;
        const shouldApply = Boolean(
          cascade.resolved === true ||
          !prevCand ||
          (cascade.candidate && (cascade.candidate.confidence || 0) >= (prevCand.confidence || 0))
        );

        if (shouldApply) {
          await applyDetectionResultToPhoto(p, cascade);
        } else {
          p.suspiciousFutureClock = Boolean(cascade.suspiciousFutureClock);
          if (p.detectionResult) {
            p.detectionResult.suspiciousFutureClock = p.suspiciousFutureClock;
          }
          p.updatedAt = new Date().toISOString();
        }

        await global.ViajeStorage.updatePhoto(p);
        refreshAllUI(cascade.resolved === true);
        renderReviewTray();

        if (cascade.resolved && cascade.candidate) {
          showToast(`Ubicada automáticamente: ${cascade.candidate.placeName || cascade.candidate.label}`);
        } else {
          showToast('Fecha y nota actualizadas');
        }
      });
    });
  }

  // =========================================================================
  // CAMERA CLOCK CALIBRATOR MODAL
  // =========================================================================
  function getUniqueCameras() {
    const set = new Set();
    for (const p of state.photos) {
      if (!p || p.deletedAt) continue;
      set.add(p.camera || 'Cámara desconocida');
    }
    return Array.from(set);
  }

  function updateClockDeltaPreview() {
    const camVal = $('cal-camera-select').value;
    const camDt = $('cal-camera-dt').value;
    const realDt = $('cal-real-dt').value;
    const deltaMs = global.ViajeEngine.computeClockDeltaMs(camDt, realDt);
    $('cal-delta-human').textContent = global.ViajeEngine.formatDeltaHuman(deltaMs);

    const matchesCam = (p) => p && !p.deletedAt && (camVal === '__ALL__' || (p.camera || 'Cámara desconocida') === camVal);
    const samplePhoto =
      state.photos.find((p) => matchesCam(p) && global.ViajeEngine.isSuspiciousFutureDate(p.rawTakenAt || p.takenAt)) ||
      state.photos.find(matchesCam);
    if (samplePhoto) {
      const before = samplePhoto.rawTakenAt || samplePhoto.takenAt;
      const preview = global.ViajeEngine.applyClockOffsetToPhotos([samplePhoto], camVal, deltaMs, { onlyOutOfRange: false });
      const after = preview.photos[0] ? preview.photos[0].takenAt : before;
      $('cal-example-line').textContent = `${formatShortDateTime(before)} → ${formatShortDateTime(after)}`;
    } else {
      $('cal-example-line').textContent = 'Ajuste listo para aplicar a nuevas fotos';
    }
  }

  function renderSavedClockOffsets() {
    const wrapEl = $('clock-saved-offsets-wrap');
    const listEl = $('clock-saved-offsets-list');
    if (!wrapEl || !listEl) return;

    const entries = Object.entries(state.cameraClockOffsets || {})
      .filter(([, delta]) => typeof delta === 'number' && Number.isFinite(delta) && delta !== 0);

    if (entries.length === 0) {
      wrapEl.hidden = true;
      listEl.innerHTML = '';
      return;
    }

    wrapEl.hidden = false;
    listEl.innerHTML = entries.map(([camera, deltaMs]) => {
      const camLabel = camera === '__ALL__' ? 'Todas las fotos RAW' : camera;
      const deltaLabel = global.ViajeEngine.formatDeltaHuman(deltaMs);
      return `
        <div class="saved-offset-item">
          <div class="saved-offset-info">
            <div class="saved-offset-cam">${escapeHtml(camLabel)}</div>
            <div class="saved-offset-delta">${escapeHtml(deltaLabel)}</div>
          </div>
          <div class="saved-offset-actions">
            <button class="btn btn-sm btn-warning-soft" type="button" data-repair-camera-offset="${escapeHtml(camera)}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
              <span>Reparar fotos con fecha real</span>
            </button>
            <button class="btn btn-sm saved-offset-clear-btn" type="button" data-clear-camera-offset="${escapeHtml(camera)}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              <span>Quitar desfase</span>
            </button>
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-repair-camera-offset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const camera = btn.dataset.repairCameraOffset;
        if (!camera) return;

        let restoredCount = 0;
        for (const p of state.photos) {
          if (!p || p.deletedAt) continue;
          const matchesCam = camera === '__ALL__' || (p.camera || 'Cámara desconocida') === camera;
          if (!matchesCam || (Number(p.timeShiftMs) || 0) === 0) continue;

          const shouldKeep = global.ViajeExif &&
            typeof global.ViajeExif.shouldApplyCameraClockOffset === 'function' &&
            global.ViajeExif.shouldApplyCameraClockOffset(p.rawTakenAt, p.timeShiftMs, p.dateSource || 'exif');

          if (!shouldKeep) {
            p.takenAt = p.rawTakenAt || p.takenAt;
            p.timeShiftMs = 0;
            p.suspiciousFutureClock = global.ViajeEngine.isSuspiciousFutureDate(p.takenAt);
            p.updatedAt = new Date().toISOString();
            await global.ViajeStorage.updatePhoto(p);
            restoredCount += 1;
          }
        }

        refreshAllUI(true);
        renderSavedClockOffsets();
        if (typeof $('cal-camera-select')?.onchange === 'function') {
          $('cal-camera-select').onchange();
        }
        showToast(`Se restauraron ${restoredCount} foto(s) con fecha real · el desfase sigue activo para fotos futuras.`);
      });
    });

    listEl.querySelectorAll('[data-clear-camera-offset]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const camera = btn.dataset.clearCameraOffset;
        if (!camera) return;

        delete state.cameraClockOffsets[camera];
        await global.ViajeStorage.saveCameraClockOffsets(state.cameraClockOffsets);
        await touchTripUpdatedAt();

        let restoredCount = 0;
        for (const p of state.photos) {
          if (!p || p.deletedAt) continue;
          const matchesCam = camera === '__ALL__' || (p.camera || 'Cámara desconocida') === camera;
          if (!matchesCam || (Number(p.timeShiftMs) || 0) === 0) continue;

          const shouldKeep = global.ViajeExif &&
            typeof global.ViajeExif.shouldApplyCameraClockOffset === 'function' &&
            global.ViajeExif.shouldApplyCameraClockOffset(p.rawTakenAt, p.timeShiftMs, p.dateSource || 'exif');

          if (!shouldKeep) {
            p.takenAt = p.rawTakenAt || p.takenAt;
            p.timeShiftMs = 0;
            p.suspiciousFutureClock = global.ViajeEngine.isSuspiciousFutureDate(p.takenAt);
            p.updatedAt = new Date().toISOString();
            await global.ViajeStorage.updatePhoto(p);
            restoredCount += 1;
          }
        }

        refreshAllUI(true);
        renderSavedClockOffsets();
        if (typeof $('cal-camera-select')?.onchange === 'function') {
          $('cal-camera-select').onchange();
        }
        const camLabel = camera === '__ALL__' ? 'Todas las fotos RAW' : camera;
        showToast(`Desfase quitado de ${camLabel} · ${restoredCount} foto(s) restaurada(s)`);
      });
    });
  }

  function openClockCalibrator(preferredCamera) {
    const select = $('cal-camera-select');
    const cameras = getUniqueCameras();

    const options = cameras.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`);
    options.push('<option value="__ALL__">Todas las fotos RAW</option>');
    select.innerHTML = options.join('');

    if (preferredCamera && (preferredCamera === '__ALL__' || cameras.includes(preferredCamera))) {
      select.value = preferredCamera;
    } else if (cameras.length > 0) {
      select.value = cameras[0];
    } else {
      select.value = '__ALL__';
    }

    const syncSampleForCamera = () => {
      const cam = select.value;
      const matchesCam = (p) => p && !p.deletedAt && (cam === '__ALL__' || (p.camera || 'Cámara desconocida') === cam);
      const sample =
        state.photos.find((p) => matchesCam(p) && global.ViajeEngine.isSuspiciousFutureDate(p.rawTakenAt || p.takenAt)) ||
        state.photos.find(matchesCam);
      $('cal-camera-dt').value = toDatetimeLocalValue(sample ? (sample.rawTakenAt || sample.takenAt) : '');
      const savedDelta = state.cameraClockOffsets[cam];
      if (typeof savedDelta === 'number' && savedDelta !== 0 && sample) {
        const applied = global.ViajeEngine.applyClockOffsetToPhotos([sample], cam, savedDelta, { onlyOutOfRange: false });
        $('cal-real-dt').value = toDatetimeLocalValue(applied.photos[0].takenAt);
      } else {
        $('cal-real-dt').value = toDatetimeLocalValue(new Date().toISOString());
      }
      updateClockDeltaPreview();
    };

    select.onchange = syncSampleForCamera;
    syncSampleForCamera();
    renderSavedClockOffsets();
    openModal('clock-modal');
  }

  async function applyClockCalibration() {
    const cam = $('cal-camera-select').value;
    const camDt = $('cal-camera-dt').value;
    const realDt = $('cal-real-dt').value;
    const deltaMs = global.ViajeEngine.computeClockDeltaMs(camDt, realDt);

    state.cameraClockOffsets[cam] = deltaMs;
    await global.ViajeStorage.saveCameraClockOffsets(state.cameraClockOffsets);
    await touchTripUpdatedAt();

    const prevPhotos = state.photos;
    const res = global.ViajeEngine.applyClockOffsetToPhotos(prevPhotos, cam, deltaMs, { onlyOutOfRange: true });
    state.photos = res.photos;

    for (let i = 0; i < state.photos.length; i++) {
      const p = state.photos[i];
      if (!p || p.deletedAt) continue;
      if (p !== prevPhotos[i]) {
        p.suspiciousFutureClock = global.ViajeEngine.isSuspiciousFutureDate(p.takenAt);
        p.updatedAt = new Date().toISOString();
        await global.ViajeStorage.updatePhoto(p);
      }
    }

    refreshAllUI(false);
    const matched = await runBatchTemporalMatch(true);
    closeModal('clock-modal');
    const deltaLabel = global.ViajeEngine.formatDeltaHuman(deltaMs);
    showToast(`Reloj calibrado (${deltaLabel}). ${res.updatedCount} foto(s) ajustada(s)${res.skippedCount ? ` · ${res.skippedCount} con fecha real intacta(s)` : ''}${matched ? `, ${matched} ubicada(s) por Nivel 2` : ''}.`);
  }

  async function revertClockCalibration() {
    const cam = $('cal-camera-select').value;
    delete state.cameraClockOffsets[cam];
    await global.ViajeStorage.saveCameraClockOffsets(state.cameraClockOffsets);
    await touchTripUpdatedAt();

    const res = global.ViajeEngine.revertClockOffsetForCamera(state.photos, cam);
    state.photos = res.photos;
    for (const p of state.photos) {
      if (!p || p.deletedAt) continue;
      if (cam === '__ALL__' || (p.camera || 'Cámara desconocida') === cam) {
        p.suspiciousFutureClock = global.ViajeEngine.isSuspiciousFutureDate(p.takenAt);
        p.updatedAt = new Date().toISOString();
        await global.ViajeStorage.updatePhoto(p);
      }
    }

    refreshAllUI(false);
    closeModal('clock-modal');
    showToast(`Se restauró la hora EXIF original en ${res.updatedCount} foto(s)`);
  }

  // =========================================================================
  // MANUAL CHECKPOINT / NOTE MODAL
  // =========================================================================
  function openCheckpointModal() {
    state.checkpointCoords = null;
    $('cp-city-search').value = '';
    $('cp-city-results').hidden = true;
    $('cp-selected-coords').hidden = true;
    $('cp-title').value = '';
    $('cp-body').value = '';
    $('cp-private').checked = false;
    $('cp-dt').value = toDatetimeLocalValue(new Date().toISOString());
    openModal('checkpoint-modal');
  }

  async function saveCheckpointModal() {
    const loc = state.checkpointCoords;
    if (!loc || !Number.isFinite(Number(loc.lat)) || !Number.isFinite(Number(loc.lng))) {
      showToast('Selecciona primero una ciudad o marca un punto en el globo 3D');
      return;
    }

    const trip = await ensureTripRecord();
    const nowIso = new Date().toISOString();
    const rawDt = $('cp-dt').value;
    const takenAt = rawDt ? (rawDt.length === 16 ? `${rawDt}:00` : rawDt) : nowIso;
    const title = $('cp-title').value.trim() || loc.placeName;
    const body = $('cp-body').value.trim() || `Parada registrada en ${loc.placeName}.`;

    const note = {
      id: makeId('note'),
      tripId: trip.id,
      title,
      body,
      takenAt,
      lat: Number(loc.lat),
      lng: Number(loc.lng),
      placeName: loc.placeName,
      subPlace: loc.subPlace || '',
      region: loc.region || '',
      country: loc.country || '',
      countryCode: loc.countryCode || '',
      code: loc.code || '',
      flag: loc.flag || '',
      isPrivate: Boolean($('cp-private').checked),
      createdAt: nowIso,
      updatedAt: nowIso
    };

    await global.ViajeStorage.putNote(note);
    state.notes.push(note);
    closeModal('checkpoint-modal');
    refreshAllUI(false);

    const stop = state.journey.stops.find((st) => st.notes.some((n) => n.id === note.id));
    if (stop) selectStop(stop.key, true);
    showToast(`Parada guardada en ${loc.placeName}`);
  }

  // =========================================================================
  // BATCH EDITING & TIME-WINDOW HELPERS (BOCETO A + BOCETO C)
  // =========================================================================
  function shiftWallIso(isoOrRaw, deltaMs) {
    const baseMs = global.ViajeEngine.parseDateMs(isoOrRaw);
    if (!Number.isFinite(baseMs)) return null;
    const shifted = new Date(baseMs + deltaMs);
    const str = String(isoOrRaw || '').trim();
    const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
    if (!hasTz && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str)) {
      return shifted.toISOString().slice(0, 19);
    }
    return shifted.toISOString();
  }

  function resolvePlacePayloadForBatch(loc) {
    if (!loc || !global.ViajeEngine.hasValidCoords(loc.lat, loc.lng)) return null;
    const lat = Number(loc.lat);
    const lng = Number(loc.lng);
    const meta = global.ViajeGeo
      ? (global.ViajeGeo.findNearestCity(lat, lng, 45)?.city || null)
      : null;

    const rawPlace = {
      placeName: loc.placeName || loc.city || loc.name || (meta && meta.name) || 'Ubicación',
      subPlace: '',
      region: loc.region || (meta && meta.region) || '',
      country: loc.country || (meta && meta.country) || '',
      countryCode: loc.countryCode || (meta && meta.countryCode) || '',
      code: loc.code || (meta && meta.code) || '',
      flag: loc.flag || (meta && meta.flag) || ''
    };

    const norm = (global.ViajeGeo && typeof global.ViajeGeo.normalizePlaceResult === 'function')
      ? global.ViajeGeo.normalizePlaceResult(rawPlace)
      : rawPlace;

    const placeName = norm.placeName || rawPlace.placeName || 'Ubicación';
    const region = norm.region || rawPlace.region || '';
    const country = norm.country || rawPlace.country || '';
    const countryCode = norm.countryCode || rawPlace.countryCode || '';
    const code = norm.code || rawPlace.code || '';
    const flag = norm.flag || rawPlace.flag || '';
    const placeLabel = placeName && country ? `${placeName}, ${country}` : placeName;

    return { lat, lng, city: placeName, placeName, region, country, countryCode, code, flag, placeLabel };
  }

  async function applyManualLocationToPhotos(photosList, loc) {
    const list = Array.isArray(photosList) ? photosList.filter((p) => p && !p.deletedAt) : [];
    if (list.length === 0) return { count: 0, placeName: '' };
    const resolved = resolvePlacePayloadForBatch(loc);
    if (!resolved) {
      showToast('Selecciona una ubicación con coordenadas válidas');
      return { count: 0, placeName: '' };
    }
    const nowIso = new Date().toISOString();
    const source = (loc && loc.locationSource) || 'manual_search';

    for (const p of list) {
      p.lat = resolved.lat;
      p.lng = resolved.lng;
      p.city = resolved.city;
      p.placeName = resolved.placeName;
      p.region = resolved.region;
      p.country = resolved.country;
      p.countryCode = resolved.countryCode;
      p.code = resolved.code;
      p.flag = resolved.flag;
      p.placeLabel = resolved.placeLabel;
      p.subPlace = null;
      p.rangeId = null;
      p.locationSource = source;
      p.locationConfidence = 1.0;
      p.locationConfirmed = true;
      p.manualLock = true;
      p.needsConfirmation = false;
      p.updatedAt = nowIso;
      await global.ViajeStorage.updatePhoto(p);
    }

    return { count: list.length, placeName: resolved.placeName };
  }

  async function applyManualDateToPhotos(photosList, computeTakenAtFn) {
    const list = Array.isArray(photosList) ? photosList.filter((p) => p && !p.deletedAt) : [];
    if (list.length === 0) return 0;
    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const p of list) {
      const nextTakenAt = computeTakenAtFn(p);
      if (!nextTakenAt) continue;
      p.takenAt = nextTakenAt;
      p.rawTakenAt = nextTakenAt;
      p.timeShiftMs = 0;
      p.dateSource = 'manual';
      p.suspiciousFutureClock = global.ViajeEngine.isSuspiciousFutureDate(nextTakenAt);
      p.updatedAt = nowIso;
      await global.ViajeStorage.updatePhoto(p);
      updatedCount += 1;
    }
    return updatedCount;
  }

  function getSelectedJournalPhotos() {
    if (!state.selectedPhotoIds || state.selectedPhotoIds.size === 0) return [];
    return state.photos.filter((p) => p && !p.deletedAt && state.selectedPhotoIds.has(p.id));
  }

  async function confirmSelectedPhotosAction() {
    if (isReadOnly()) return;
    const selected = getSelectedJournalPhotos();
    if (selected.length === 0) return;
    const nowIso = new Date().toISOString();
    for (const p of selected) {
      p.needsConfirmation = false;
      p.locationConfirmed = true;
      p.manualLock = true;
      p.updatedAt = nowIso;
      await global.ViajeStorage.updatePhoto(p);
    }
    const count = selected.length;
    exitJournalSelectMode();
    refreshAllUI(true);
    showToast(`${count} foto(s) confirmada(s)`);
  }

  async function deleteSelectedPhotosAction() {
    if (isReadOnly()) return;
    const selected = getSelectedJournalPhotos();
    if (selected.length === 0) return;
    if (!global.confirm(`¿Eliminar ${selected.length} foto(s) seleccionada(s) del viaje?`)) return;
    const idSet = new Set(selected.map((p) => p.id));
    for (const p of selected) {
      await global.ViajeStorage.deletePhoto(p.id);
      revokePhotoUrls(p.id);
    }
    state.photos = state.photos.filter((p) => p && !idSet.has(p.id));
    const count = selected.length;
    exitJournalSelectMode();
    refreshAllUI(true);
    showToast(`${count} foto(s) eliminada(s)`);
  }

  function renderBatchSelectedCity() {
    const box = $('batch-city-selected');
    const txt = $('batch-city-selected-text');
    const applyBtn = $('btn-batch-apply-place');
    const c = state.batchChosenCity;
    if (!box || !txt || !applyBtn) return;
    if (!c) {
      box.hidden = true;
      txt.textContent = '';
      applyBtn.disabled = true;
      return;
    }
    const name = c.placeName || c.name || c.city || 'Ubicación';
    const country = c.country ? `, ${c.country}` : '';
    txt.textContent = `${name}${country}`;
    box.hidden = false;
    applyBtn.disabled = false;
  }

  function activateBatchEditTab(mode) {
    const next = mode === 'date' ? 'date' : 'place';
    document.querySelectorAll('#batch-edit-modal .b-tab').forEach((t) => {
      const active = t.dataset.betab === next;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('#batch-edit-modal .be-pane').forEach((p) => {
      p.classList.toggle('active', p.dataset.bepane === next);
    });
  }

  function setBatchDateMode(mode) {
    const next = mode === 'fixed' ? 'fixed' : 'shift';
    state.batchDateMode = next;
    document.querySelectorAll('#batch-date-mode-switch [data-batch-datemode]').forEach((btn) => {
      const active = btn.dataset.batchDatemode === next;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if ($('batch-date-shift-pane')) $('batch-date-shift-pane').hidden = next !== 'shift';
    if ($('batch-date-fixed-pane')) $('batch-date-fixed-pane').hidden = next !== 'fixed';
  }

  function updateBatchShiftPreview() {
    const el = $('batch-date-shift-preview');
    if (!el) return;
    const days = Number($('batch-shift-days')?.value) || 0;
    const hours = Number($('batch-shift-hours')?.value) || 0;
    const mins = Number($('batch-shift-mins')?.value) || 0;
    const deltaMs = ((days * 24 + hours) * 60 + mins) * 60 * 1000;
    const selected = getSelectedJournalPhotos();
    const sample = selected.find((p) => p.takenAt || p.rawTakenAt);
    const beforeIso = (sample && (sample.takenAt || sample.rawTakenAt)) || '2026-12-17T14:15:00';
    const afterIso = shiftWallIso(beforeIso, deltaMs) || beforeIso;
    el.textContent = `Ej: ${formatDateTimeWithYear(beforeIso)} → ${formatDateTimeWithYear(afterIso)}`;
  }

  function openBatchEditModal(mode) {
    if (isReadOnly()) return;
    const selected = getSelectedJournalPhotos();
    if (selected.length === 0) {
      showToast('Selecciona al menos una fotografía');
      return;
    }
    const titleEl = $('batch-edit-modal-title');
    if (titleEl) {
      titleEl.textContent = `Editar ${selected.length} foto(s) seleccionada(s)`;
    }

    state.batchChosenCity = null;
    if ($('batch-city-search')) $('batch-city-search').value = '';
    if ($('batch-city-results')) {
      $('batch-city-results').hidden = true;
      $('batch-city-results').innerHTML = '';
    }
    renderBatchSelectedCity();

    if ($('batch-shift-days')) $('batch-shift-days').value = '0';
    if ($('batch-shift-hours')) $('batch-shift-hours').value = '0';
    if ($('batch-shift-mins')) $('batch-shift-mins').value = '0';

    const sample = selected.find((p) => p.takenAt || p.rawTakenAt);
    const sampleDt = toDatetimeLocalValue(sample ? (sample.takenAt || sample.rawTakenAt) : new Date().toISOString());
    if ($('batch-fixed-date')) $('batch-fixed-date').value = sampleDt.slice(0, 10);
    if ($('batch-keep-time')) $('batch-keep-time').checked = true;
    if ($('batch-fixed-time-wrap')) $('batch-fixed-time-wrap').hidden = true;
    if ($('batch-fixed-time')) $('batch-fixed-time').value = sampleDt.slice(11, 16) || '12:00';

    setBatchDateMode('shift');
    updateBatchShiftPreview();
    activateBatchEditTab(mode === 'date' ? 'date' : 'place');
    openModal('batch-edit-modal');
  }

  async function applyBatchPlaceAction() {
    if (isReadOnly()) return;
    const selected = getSelectedJournalPhotos();
    if (selected.length === 0) return;
    if (!state.batchChosenCity) {
      showToast('Elige una ciudad de la lista primero');
      return;
    }
    const res = await applyManualLocationToPhotos(
      selected,
      Object.assign({}, state.batchChosenCity, { locationSource: 'manual_search' })
    );
    if (res.count === 0) return;
    closeModal('batch-edit-modal');
    exitJournalSelectMode();
    refreshAllUI(true);
    showToast(`${res.count} foto(s) movidas a ${res.placeName}`);
  }

  async function applyBatchDateAction() {
    if (isReadOnly()) return;
    const selected = getSelectedJournalPhotos();
    if (selected.length === 0) return;

    let resolverFn = null;
    if (state.batchDateMode === 'fixed') {
      const dateVal = ($('batch-fixed-date')?.value || '').trim();
      if (!dateVal) {
        showToast('Elige una fecha válida');
        return;
      }
      const keepTime = Boolean($('batch-keep-time')?.checked);
      const fixedTimeVal = ($('batch-fixed-time')?.value || '12:00').trim() || '12:00';
      const normalizedFixedTime = fixedTimeVal.length === 5 ? `${fixedTimeVal}:00` : fixedTimeVal;

      resolverFn = (p) => {
        if (!keepTime) {
          return `${dateVal}T${normalizedFixedTime}`;
        }
        const origStr = String(p.takenAt || p.rawTakenAt || '');
        const parts = parseIsoParts(origStr);
        const secMatch = origStr.match(/T\d{2}:\d{2}:(\d{2})/);
        const hh = parts ? String(parts.hour).padStart(2, '0') : '12';
        const mm = parts ? String(parts.min).padStart(2, '0') : '00';
        const ss = secMatch ? secMatch[1] : '00';
        return `${dateVal}T${hh}:${mm}:${ss}`;
      };
    } else {
      const days = Number($('batch-shift-days')?.value) || 0;
      const hours = Number($('batch-shift-hours')?.value) || 0;
      const mins = Number($('batch-shift-mins')?.value) || 0;
      const deltaMs = ((days * 24 + hours) * 60 + mins) * 60 * 1000;
      if (deltaMs === 0) {
        showToast('Indica días, horas o minutos para desplazar');
        return;
      }
      const fallbackBase = new Date().toISOString().slice(0, 19);
      resolverFn = (p) => shiftWallIso(p.takenAt || p.rawTakenAt || fallbackBase, deltaMs);
    }

    const updated = await applyManualDateToPhotos(selected, resolverFn);
    closeModal('batch-edit-modal');
    exitJournalSelectMode();
    refreshAllUI(true);
    showToast(`Fecha actualizada en ${updated} foto(s)`);
  }

  function getScopedLightboxPhotos(anchorPhoto, mode) {
    if (!anchorPhoto) return [];
    const activePhotos = state.photos.filter((p) => p && !p.deletedAt);
    const m = mode || 'single';
    if (global.ViajeEngine && typeof global.ViajeEngine.selectPhotosInTimeWindow === 'function') {
      const res = global.ViajeEngine.selectPhotosInTimeWindow(activePhotos, anchorPhoto, m);
      if (Array.isArray(res) && res.length > 0) return res;
    }
    if (m === 'single') return [anchorPhoto];
    const anchorMs = global.ViajeEngine.parseDateMs(anchorPhoto.takenAt || anchorPhoto.rawTakenAt);
    if (!Number.isFinite(anchorMs)) return [anchorPhoto];
    if (m === 'day') {
      const ap = parseIsoParts(anchorPhoto.takenAt || anchorPhoto.rawTakenAt);
      if (!ap) return [anchorPhoto];
      const matches = activePhotos.filter((p) => {
        const pp = parseIsoParts(p.takenAt || p.rawTakenAt);
        return pp && pp.year === ap.year && pp.month === ap.month && pp.day === ap.day;
      });
      return matches.length > 0 ? matches : [anchorPhoto];
    }
    const hoursMap = { '1h': 1, '2h': 2, '4h': 4 };
    const windowMs = (hoursMap[m] || 0) * 3600 * 1000;
    if (!windowMs) return [anchorPhoto];
    const matches = activePhotos.filter((p) => {
      const t = global.ViajeEngine.parseDateMs(p.takenAt || p.rawTakenAt);
      return Number.isFinite(t) && Math.abs(t - anchorMs) <= windowMs;
    });
    return matches.length > 0 ? matches : [anchorPhoto];
  }

  function formatScopeSummary(scopedList) {
    const list = Array.isArray(scopedList) ? scopedList : [];
    if (list.length <= 1) return '1 foto seleccionada';
    let minMs = Infinity;
    let maxMs = -Infinity;
    let minIso = '';
    let maxIso = '';
    for (const p of list) {
      const iso = p && (p.takenAt || p.rawTakenAt);
      const ms = global.ViajeEngine.parseDateMs(iso);
      if (!Number.isFinite(ms)) continue;
      if (ms < minMs) { minMs = ms; minIso = iso; }
      if (ms > maxMs) { maxMs = ms; maxIso = iso; }
    }
    if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) {
      return `${list.length} fotos seleccionadas`;
    }
    const pa = parseIsoParts(minIso);
    const pb = parseIsoParts(maxIso);
    if (pa && pb && pa.year === pb.year && pa.month === pb.month && pa.day === pb.day) {
      const tA = `${String(pa.hour).padStart(2, '0')}:${String(pa.min).padStart(2, '0')}`;
      const tB = `${String(pb.hour).padStart(2, '0')}:${String(pb.min).padStart(2, '0')}`;
      return `${list.length} fotos entre ${tA} y ${tB}`;
    }
    return `${list.length} fotos (${formatShortDateTime(minIso)} – ${formatShortDateTime(maxIso)})`;
  }

  function setLightboxRelocateScope(mode) {
    const next = mode || 'single';
    state.lbRelocateScope = next;
    document.querySelectorAll('#lb-relocate-scope-row [data-lb-relocate-scope]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lbRelocateScope === next);
    });
    const infoEl = $('lb-relocate-scope-info');
    if (infoEl) {
      const p = state.photos.find((x) => x && x.id === state.lightbox.photoId);
      const scoped = getScopedLightboxPhotos(p, next);
      infoEl.textContent = formatScopeSummary(scoped);
    }
  }

  function setLightboxDateScope(mode) {
    const next = mode || 'single';
    state.lbDateScope = next;
    document.querySelectorAll('#lb-date-scope-row [data-lb-date-scope]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lbDateScope === next);
    });
    const infoEl = $('lb-date-scope-info');
    if (infoEl) {
      const p = state.photos.find((x) => x && x.id === state.lightbox.photoId);
      const scoped = getScopedLightboxPhotos(p, next);
      infoEl.textContent = formatScopeSummary(scoped);
    }
  }

  // =========================================================================
  // PHOTO LIGHTBOX
  // =========================================================================
  function openLightbox(photoId, stopPhotoIds) {
    if (state.globe && state.globe.isTourPlaying()) {
      state.globe.pauseTour('read-journal');
    }
    const allLocated = state.journey ? state.journey.locatedPhotos : state.photos.filter((p) => !p.deletedAt);
    const listIds = Array.isArray(stopPhotoIds) && stopPhotoIds.length > 0
      ? stopPhotoIds
      : allLocated.map((p) => p.id);

    state.lightbox = { open: true, photoId, listIds };
    renderLightbox();
    $('lightbox-modal').classList.add('open');
  }

  function hideLightboxDatePanel() {
    const panel = $('lb-date-panel');
    const toggleBtn = $('lb-date-btn');
    if (panel) panel.hidden = true;
    if (toggleBtn) {
      toggleBtn.classList.remove('is-active');
      toggleBtn.setAttribute('aria-expanded', 'false');
    }
    state.lbDateScope = 'single';
    document.querySelectorAll('#lb-date-scope-row [data-lb-date-scope]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lbDateScope === 'single');
    });
    const infoEl = $('lb-date-scope-info');
    if (infoEl) infoEl.textContent = '1 foto seleccionada';
  }

  function hideLightboxRelocatePanel() {
    const panel = $('lb-relocate-panel');
    const searchEl = $('lb-relocate-search');
    const resultsEl = $('lb-relocate-results');
    const toggleBtn = $('lb-relocate-btn');
    if (panel) panel.hidden = true;
    if (searchEl) searchEl.value = '';
    if (resultsEl) {
      resultsEl.hidden = true;
      resultsEl.innerHTML = '';
    }
    if (toggleBtn) {
      toggleBtn.classList.remove('is-active');
      toggleBtn.setAttribute('aria-expanded', 'false');
    }
    state.lbRelocateScope = 'single';
    document.querySelectorAll('#lb-relocate-scope-row [data-lb-relocate-scope]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lbRelocateScope === 'single');
    });
    const infoEl = $('lb-relocate-scope-info');
    if (infoEl) infoEl.textContent = '1 foto seleccionada';
    hideLightboxDatePanel();
  }

  function closeLightbox() {
    hideLightboxRelocatePanel();
    hideLightboxDatePanel();
    state.lightbox.open = false;
    $('lightbox-modal').classList.remove('open');
  }

  function stepLightbox(delta) {
    const ids = state.lightbox.listIds;
    if (!ids || ids.length === 0) return;
    const idx = ids.indexOf(state.lightbox.photoId);
    const cur = idx >= 0 ? idx : 0;
    const nextIdx = (cur + delta + ids.length) % ids.length;
    state.lightbox.photoId = ids[nextIdx];
    renderLightbox();
  }

  function renderLightbox() {
    hideLightboxRelocatePanel();
    hideLightboxDatePanel();
    const photo = state.photos.find((p) => p && p.id === state.lightbox.photoId);
    if (!photo) {
      closeLightbox();
      return;
    }

    const ids = state.lightbox.listIds;
    const pos = Math.max(0, ids.indexOf(photo.id)) + 1;
    $('lb-counter').textContent = `${String(pos).padStart(2, '0')} / ${String(ids.length).padStart(2, '0')}`;

    const imgEl = $('lb-img');
    imgEl.src = getPhotoFullUrl(photo);
    imgEl.alt = photo.title || photo.caption || photo.fileName || 'Fotografía';
    if (!photo.fullUrl && !photo.fullDataUrl) {
      const cached = state.photoUrlCache.get(photo.id);
      if (!cached || !cached.fullUrl) {
        const targetPhotoId = photo.id;
        ensurePhotoFullUrl(photo).then((fullUrl) => {
          if (fullUrl && state.lightbox.open && state.lightbox.photoId === targetPhotoId) {
            const curImg = $('lb-img');
            if (curImg && curImg.src !== fullUrl) {
              curImg.src = fullUrl;
            }
          }
        });
      }
    }

    const badges = [];
    badges.push(`<span class="lb-pill">${escapeHtml(photo.formatLabel || photo.format || 'IMG')}</span>`);
    if (photo.camera) badges.push(`<span class="lb-pill">${escapeHtml(photo.camera)}</span>`);
    if (Number(photo.timeShiftMs) !== 0) badges.push(`<span class="lb-pill">Reloj calibrado</span>`);
    const sourceLabel = formatLocationSourceLabel(photo.locationSource);
    if (sourceLabel) {
      badges.push(`<span class="lb-pill lb-pill-subtle" title="Origen de ubicación"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg><span>${escapeHtml(sourceLabel)}</span></span>`);
    }
    $('lb-badges').innerHTML = badges.join('');

    $('lb-title').textContent = photo.title || photo.placeLabel || photo.placeName || photo.fileName || 'Captura';
    $('lb-specs').textContent = photo.cameraSpecs || (photo.width && photo.height ? `${photo.width} × ${photo.height} px` : '');

    const takenLabel = formatDateTimeWithYear(photo.takenAt);
    const rawLabel = formatDateTimeWithYear(photo.rawTakenAt);
    $('lb-dates').textContent = (Number(photo.timeShiftMs) !== 0 && rawLabel)
      ? `Calibrada: ${takenLabel} · EXIF original: ${rawLabel}`
      : (takenLabel ? `Fecha: ${takenLabel}` : '');

    const placeDisplay = (photo.subPlace && photo.subPlace !== photo.placeName)
      ? `${photo.placeName || ''} · ${photo.subPlace}`
      : (photo.placeName || '');

    $('lb-coords').textContent = (photo.lat != null && photo.lng != null)
      ? `${placeDisplay} · ${global.ViajeGeo.formatDMS(photo.lat, photo.lng)}`
      : (placeDisplay || 'Sin coordenadas');

    const favBtn = $('lb-fav-btn');
    favBtn.classList.toggle('is-fav', Boolean(photo.favorite));
    favBtn.hidden = isReadOnly();

    const editArea = $('lb-edit-area');
    editArea.hidden = isReadOnly();
    $('lb-note-input').value = photo.caption || '';
  }

  // =========================================================================
  // SETTINGS, BACKUP & SUPABASE CLOUD
  // =========================================================================
  function openSettingsModal(tabName) {
    if (tabName) activateSettingsTab(tabName);
    $('cfg-trip-title').value = (state.trip && state.trip.title) || 'Viaje a Europa';
    $('cfg-cluster-radius').value = String(state.clusterRadiusKm);
    $('cfg-cluster-radius-val').textContent = `${state.clusterRadiusKm} km`;
    $('cfg-trip-title').disabled = isReadOnly();
    $('cfg-cluster-radius').disabled = isReadOnly();

    $('cfg-gemini-key').value = global.ViajeDetector.getStoredGeminiKey();
    $('cfg-enable-vision-ai').checked = Boolean(state.aiPrefs.enableVisionAI);
    $('cfg-enable-ocr').checked = Boolean(state.aiPrefs.enableOcr);

    refreshCloudSettingsUI();
    openModal('settings-modal');
  }

  function activateSettingsTab(tabName) {
    document.querySelectorAll('.s-tab').forEach((t) => t.classList.toggle('active', t.dataset.stab === tabName));
    document.querySelectorAll('.s-pane').forEach((p) => p.classList.toggle('active', p.dataset.spane === tabName));
  }

  function downloadJsonFile(obj, filename) {
    const json = JSON.stringify(obj, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => safeRevokeObjectUrl(url), 1000);
  }

  function isValidICloudSharedAlbumUrl(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;

    if (text.startsWith('#')) {
      const hashToken = text.slice(1).split(';')[0].replace(/\/+$/, '').trim();
      if (/^[A-Za-z0-9_-]{8,64}$/.test(hashToken)) {
        return `https://www.icloud.com/sharedalbum/#${hashToken}`;
      }
      return null;
    }

    if (/^[A-Za-z0-9_-]{8,64}$/.test(text)) {
      return `https://www.icloud.com/sharedalbum/#${text}`;
    }

    try {
      const candidate = /^https?:\/\//i.test(text) ? text : `https://${text}`;
      const parsed = new URL(candidate);
      const host = parsed.hostname.toLowerCase();

      if (host === 'photos.icloud.com' || host === 'photos.icloud.com.cn') {
        const china = host.endsWith('.cn');
        const pathMatch = parsed.pathname.match(/^\/shared\/(?:album|gallery)\/([A-Za-z0-9_-]{5,64})\/?$/i);
        if (pathMatch) {
          return `https://photos.icloud.${china ? 'com.cn' : 'com'}/shared/album/${pathMatch[1]}`;
        }
        return null;
      }

      if (
        host === 'icloud.com' ||
        host === 'www.icloud.com' ||
        host === 'icloud.com.cn' ||
        host === 'www.icloud.com.cn'
      ) {
        if (/^\/sharedalbum(?:\/[A-Za-z-]+)?\/?$/i.test(parsed.pathname)) {
          const china = host.endsWith('.cn');
          const hashToken = String(parsed.hash || '')
            .replace(/^#/, '')
            .split(';')[0]
            .replace(/\/+$/, '')
            .trim();
          if (/^[A-Za-z0-9_-]{5,64}$/.test(hashToken)) {
            return `https://www.icloud.${china ? 'com.cn' : 'com'}/sharedalbum/#${hashToken}`;
          }
        }
      }
    } catch (_err) {
      return null;
    }

    return null;
  }

  function formatICloudSyncSummary(summary) {
    if (summary === null || summary === undefined || summary === '') return '';
    if (typeof summary === 'number' && Number.isFinite(summary)) {
      return `+${summary} nueva(s)`;
    }
    if (typeof summary === 'string') {
      const trimmed = summary.trim();
      if (!trimmed) return '';
      if (/^\d+$/.test(trimmed)) return `+${trimmed} nueva(s)`;
      return trimmed;
    }
    if (typeof summary === 'object') {
      const count = [
        summary.added,
        summary.inserted,
        summary.newPhotos,
        summary.newCount,
        summary.created,
        summary.uploaded,
        summary.count
      ].find((v) => typeof v === 'number' && Number.isFinite(v));
      if (count !== undefined) return `+${count} nueva(s)`;
      if (typeof summary.message === 'string' && summary.message.trim()) return summary.message.trim();
      if (typeof summary.text === 'string' && summary.text.trim()) return summary.text.trim();
    }
    return '';
  }

  function setICloudAlbumStatus(statusEl, stateKey, text) {
    if (!statusEl) return;
    const iconSvg = stateKey === 'ready'
      ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>'
      : stateKey === 'warn'
        ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
        : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    statusEl.dataset.state = stateKey || 'idle';
    statusEl.innerHTML = `${iconSvg}<span>${escapeHtml(text)}</span>`;
  }

  async function refreshICloudAlbumCard() {
    const card = $('icloud-album-card');
    if (!card) return;
    const inputEl = $('icloud-album-url-input');
    const clearBtn = $('btn-icloud-album-clear');
    const triggerBtn = $('btn-icloud-album-trigger');
    const syncBtn = $('btn-icloud-album-sync');
    const actionsLink = $('btn-icloud-album-actions-link');
    const statusEl = $('icloud-album-status');

    const trip = state.trip || null;
    const savedUrl = (trip && trip.icloudSharedAlbumUrl) ? String(trip.icloudSharedAlbumUrl).trim() : '';
    const hasSaved = Boolean(savedUrl);

    if (inputEl) inputEl.value = savedUrl;
    if (clearBtn) clearBtn.hidden = !hasSaved;
    if (triggerBtn) triggerBtn.hidden = !hasSaved;
    if (syncBtn) syncBtn.hidden = !hasSaved;
    if (actionsLink) {
      actionsLink.hidden = !hasSaved;
      const wCfg = global.ViajeCloud && typeof global.ViajeCloud.getWorkerConfig === 'function'
        ? global.ViajeCloud.getWorkerConfig()
        : null;
      const owner = (wCfg && wCfg.owner) || 'hibonjuru';
      const repo = (wCfg && wCfg.repo) || 'Viaje-Europa';
      const wf = (wCfg && wCfg.workflow) || 'process-inbox.yml';
      actionsLink.href = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(wf)}`;
    }

    const lastAtRaw = trip && trip.icloudLastSyncAt ? String(trip.icloudLastSyncAt).trim() : '';
    const lastAtFormatted = lastAtRaw ? (formatDateTimeWithYear(lastAtRaw) || lastAtRaw) : '';
    const summaryFormatted = formatICloudSyncSummary(trip ? trip.icloudLastSyncSummary : null);
    let syncInfo = '';
    if (lastAtFormatted && summaryFormatted) {
      syncInfo = `Última revisión: ${lastAtFormatted} · ${summaryFormatted}`;
    } else if (lastAtFormatted) {
      syncInfo = `Última revisión: ${lastAtFormatted}`;
    } else if (summaryFormatted) {
      syncInfo = `Última revisión: ${summaryFormatted}`;
    }

    const configured = Boolean(global.ViajeCloud && global.ViajeCloud.isConfigured());
    let signedIn = false;
    if (configured) {
      try {
        const session = await global.ViajeCloud.getSession();
        signedIn = Boolean(session && session.userId);
      } catch (_err) {
        signedIn = false;
      }
    }

    if (!hasSaved) {
      if (!configured || !signedIn) {
        setICloudAlbumStatus(statusEl, 'warn', 'Sin enlace guardado · Conecta Supabase e inicia sesión para sincronizar en la nube.');
      } else {
        setICloudAlbumStatus(statusEl, 'idle', 'Sin enlace guardado · Pega el enlace público de tu Álbum compartido.');
      }
      return;
    }

    if (!configured || !signedIn) {
      const msg = syncInfo
        ? `Guardado localmente (falta sesión Supabase) · ${syncInfo}`
        : 'Guardado localmente · Conecta Supabase e inicia sesión en Ajustes → Nube.';
      setICloudAlbumStatus(statusEl, 'warn', msg);
      return;
    }

    const readyMsg = syncInfo
      ? `Álbum guardado · ${syncInfo}`
      : 'Álbum guardado · Sincronización automática cada 30 min.';
    setICloudAlbumStatus(statusEl, 'ready', readyMsg);
  }

  async function refreshCloudInboxStatus() {
    const card = $('cloud-inbox-card');
    if (!card) return;
    const setupRow = $('cloud-inbox-setup-row');
    const readyBox = $('cloud-inbox-ready-box');
    const statusEl = $('cloud-inbox-status');

    const configured = Boolean(global.ViajeCloud && global.ViajeCloud.isConfigured());
    let session = null;
    if (configured) {
      try {
        session = await global.ViajeCloud.getSession();
      } catch (_err) {
        session = null;
      }
    }
    const signedIn = Boolean(configured && session && session.userId);

    if (setupRow) setupRow.hidden = signedIn;
    if (readyBox) readyBox.hidden = !signedIn;
    if (statusEl) statusEl.hidden = !signedIn;

    if (!signedIn) return;

    if (statusEl && !statusEl.dataset.loadedOnce) {
      statusEl.textContent = 'Consultando...';
    }
    try {
      const count = await global.ViajeCloud.countInboxFiles();
      if (statusEl) {
        statusEl.textContent = `${count} ${count === 1 ? 'archivo' : 'archivos'} en buzón`;
        statusEl.dataset.loadedOnce = '1';
      }
    } catch (_err) {
      if (statusEl) {
        statusEl.textContent = 'Buzón conectado';
      }
    }
  }

  async function syncCloudAction(triggerBtn) {
    const btnSpan = triggerBtn ? triggerBtn.querySelector('span') : null;
    const origLabel = btnSpan ? btnSpan.textContent : '';
    const statusEl = $('cloud-sync-status');

    if (triggerBtn) triggerBtn.disabled = true;
    if (btnSpan) btnSpan.textContent = 'Sincronizando...';
    if (statusEl) {
      statusEl.textContent = 'Iniciando sincronización...';
      statusEl.hidden = false;
    }

    try {
      await ensureTripRecord();
      const stats = await global.ViajeCloud.syncBidirectional(global.ViajeStorage, {
        skipFullDownload: isMobile(),
        onProgress: (prog) => {
          if (!prog) return;
          const msg = prog.message || 'Sincronizando...';
          if (statusEl) {
            statusEl.textContent = msg;
            statusEl.hidden = false;
          }
          if (btnSpan) {
            btnSpan.textContent = msg;
          }
        }
      });

      const reloaded = await global.ViajeStorage.loadAll();
      state.trip = reloaded.trip;
      if (state.trip && !Array.isArray(state.trip.itineraryRanges)) {
        state.trip.itineraryRanges = [];
      }
      state.stopOverrides = reloaded.stopOverrides || {};
      state.cameraClockOffsets = reloaded.cameraClockOffsets || {};
      state.photos = reloaded.photos || [];
      state.notes = reloaded.notes || [];
      await hydrateAllPhotoUrlsFromStorage();
      refreshAllUI(false);
      await refreshCloudSettingsUI();
      await refreshCloudInboxStatus();
      await refreshICloudAlbumCard();
      await refreshOwnerLocksAndRequests();

      const pushedCount = (stats.pushed.photos || 0) + (stats.pushed.notes || 0);
      const pulledCount = (stats.pulled.photos || 0) + (stats.pulled.notes || 0);
      if (statusEl) {
        statusEl.textContent = `Listo: ${pushedCount} subidos · ${pulledCount} descargados`;
        statusEl.hidden = false;
      }
      showToast(`Sincronizado (${pushedCount} subidos, ${pulledCount} descargados)`);
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = err.message || 'Error al sincronizar';
        statusEl.hidden = false;
      }
      showToast(err.message || 'Error al sincronizar con Supabase');
    } finally {
      if (triggerBtn) triggerBtn.disabled = false;
      if (btnSpan) btnSpan.textContent = origLabel;
    }
  }

  function updateUnlockRequestsBadge() {
    const btn = $('btn-open-unlock-requests');
    const badge = $('unlock-req-badge');
    if (!btn || !badge) return;
    if (isReadOnly()) {
      btn.hidden = true;
      badge.hidden = true;
      return;
    }
    const pendingCount = Array.isArray(state.unlockRequests) ? state.unlockRequests.length : 0;
    const hasAnyLocks = Array.isArray(state.stopLocks) && state.stopLocks.length > 0;
    btn.hidden = !(pendingCount > 0 || hasAnyLocks);
    badge.textContent = String(pendingCount);
    badge.hidden = pendingCount === 0;
  }

  let ownerPollEpoch = 0;

  async function refreshOwnerLocksAndRequests(opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    if (isReadOnly() || !state.trip || !global.ViajeCloud || !global.ViajeCloud.isConfigured()) {
      updateUnlockRequestsBadge();
      return;
    }
    if (state.unlockPollInFlight && options.silent) {
      return;
    }
    const reqEpoch = ++ownerPollEpoch;
    const reqTripId = state.trip.id;
    const reqShareToken = state.trip.shareToken || null;
    const isStale = () => (
      reqEpoch !== ownerPollEpoch ||
      isReadOnly() ||
      !global.ViajeCloud ||
      !global.ViajeCloud.isConfigured() ||
      !state.trip ||
      state.trip.id !== reqTripId ||
      (state.trip.shareToken || null) !== reqShareToken
    );
    state.unlockPollInFlight = true;
    state._lastOwnerPollAt = Date.now();

    try {
      let sess = null;
      try {
        sess = await global.ViajeCloud.getSession();
      } catch (_err) {
        sess = null;
      }
      if (isStale()) return;
      if (!sess || !sess.userId) {
        const btn = $('btn-open-unlock-requests');
        const badge = $('unlock-req-badge');
        if (btn) btn.hidden = true;
        if (badge) badge.hidden = true;
        return;
      }

      const prevSig = JSON.stringify(state.stopLocks || []);
      const prevActiveLocksCount = (state.stopLocks || []).filter((l) => l && l.isLocked && !l.unlockedAt).length;
      const prevPendingIds = new Set((state.unlockRequests || []).map((r) => r && r.id).filter(Boolean));
      const prevReqSig = JSON.stringify(
        (state.unlockRequests || []).map((r) => (r ? `${r.id || ''}:${r.status || 'pending'}` : ''))
      );
      const prevHadInitialLoad = Boolean(state._unlockReqsLoadedOnce);

      let nextLocks = Array.isArray(state.stopLocks) ? state.stopLocks : [];
      let nextReqs = Array.isArray(state.unlockRequests) ? state.unlockRequests : [];
      let reqsLoadedOk = false;

      try {
        nextLocks = await global.ViajeCloud.loadOwnerStopLocks(
          reqTripId,
          reqShareToken || undefined
        );
      } catch (err) {
        console.warn('[Viaje] Error cargando candados del dueño:', err);
        nextLocks = Array.isArray(state.stopLocks) ? state.stopLocks : [];
      }
      if (isStale()) return;

      let nextHistory = Array.isArray(state.ownerUnlockHistory) ? state.ownerUnlockHistory : [];
      try {
        const allReqs = await global.ViajeCloud.listUnlockRequests(reqTripId, 'all');
        const safeAll = Array.isArray(allReqs) ? allReqs : [];
        nextReqs = safeAll.filter((r) => r && r.status === 'pending');
        nextHistory = safeAll.filter((r) => r && r.status !== 'pending');
        reqsLoadedOk = true;
      } catch (err) {
        console.warn('[Viaje] Error listando solicitudes de desbloqueo:', err);
        nextReqs = Array.isArray(state.unlockRequests) ? state.unlockRequests : [];
      }
      if (isStale()) return;

      state.stopLocks = Array.isArray(nextLocks) ? nextLocks : [];
      state.unlockRequests = Array.isArray(nextReqs) ? nextReqs : [];
      state.ownerUnlockHistory = Array.isArray(nextHistory) ? nextHistory : [];
      updateUnlockRequestsBadge();

      if (reqsLoadedOk) {
        const newReqs = state.unlockRequests.filter((r) => r && r.id && !prevPendingIds.has(r.id));
        if (prevHadInitialLoad && newReqs.length > 0 && options.notifyNew !== false) {
          const firstReq = newReqs[0];
          const firstLock = firstReq && state.stopLocks.find(
            (l) => l && (l.id === firstReq.lockId || (l.placeNorm && l.placeNorm === firstReq.placeNorm))
          );
          const stopLabel = (firstReq && firstReq.displayTitle) || (firstLock && firstLock.displayTitle) || '';
          const bannerShown = showUnlockAlertBanner({
            variant: 'info',
            title: newReqs.length === 1
              ? 'Nueva solicitud de desbloqueo'
              : `${newReqs.length} nuevas solicitudes de desbloqueo`,
            text: newReqs.length === 1
              ? (stopLabel
                ? `Tu pareja envió una foto para ${stopLabel}.`
                : 'Tu pareja envió una foto para desbloquear una parada.')
              : 'Hay nuevas fotos esperando tu revisión.',
            actionLabel: 'Revisar',
            onAction: openUnlockRequestsModal,
            autoHideMs: 8000
          });
          if (!bannerShown) {
            showToast(
              newReqs.length === 1
                ? 'Nueva solicitud de desbloqueo'
                : `${newReqs.length} nuevas solicitudes de desbloqueo`
            );
          }
        }
        state._unlockReqsLoadedOnce = true;
      }

      if (JSON.stringify(state.stopLocks) !== prevSig) {
        refreshAllUI(false);
      }

      const nextReqSig = JSON.stringify(
        state.unlockRequests.map((r) => (r ? `${r.id || ''}:${r.status || 'pending'}` : ''))
      );
      const nextActiveLocksCount = state.stopLocks.filter((l) => l && l.isLocked && !l.unlockedAt).length;
      const modalChanged = prevReqSig !== nextReqSig || prevActiveLocksCount !== nextActiveLocksCount;

      if ($('unlock-requests-modal')?.classList.contains('open') && modalChanged) {
        renderUnlockRequestsModal();
      }
    } finally {
      if (reqEpoch === ownerPollEpoch) {
        state.unlockPollInFlight = false;
      }
    }
  }

  function stopUnlockLivePolling() {
    if (state.unlockPollTimer) {
      clearInterval(state.unlockPollTimer);
      state.unlockPollTimer = null;
    }
  }

  function startUnlockLivePolling() {
    stopUnlockLivePolling();
    if (isReadOnly()) return;
    if (!global.ViajeCloud || !global.ViajeCloud.isConfigured()) return;
    state.unlockPollTimer = setInterval(() => {
      if (document.hidden || isReadOnly()) return;
      if (!state.trip || !global.ViajeCloud || !global.ViajeCloud.isConfigured()) return;
      if (state.unlockPollInFlight) return;
      refreshOwnerLocksAndRequests({ silent: true, notifyNew: true }).catch(() => {});
    }, 8000);
  }

  function triggerOwnerUnlockPoll(force) {
    if (document.hidden || isReadOnly()) return;
    if (!state.trip || !global.ViajeCloud || !global.ViajeCloud.isConfigured()) return;
    if (state.unlockPollInFlight) return;
    const now = Date.now();
    if (!force && now - (state._lastOwnerPollAt || 0) < 3000) return;
    refreshOwnerLocksAndRequests({ silent: true, notifyNew: true }).catch(() => {});
  }

  function hasPendingOrActiveLockedView() {
    if (!isReadOnly() || state.readOnlyReason !== 'share' || !state.shareToken) return false;
    if (!global.ViajeCloud || !global.ViajeCloud.isConfigured()) return false;
    const locks = Array.isArray(state.stopLocks) ? state.stopLocks : [];
    if (locks.some((l) => l && l.isLocked && !l.unlockedAt)) return true;
    const stops = state.journey && Array.isArray(state.journey.stops) ? state.journey.stops : [];
    return stops.some((x) => Boolean(x && x.isLocked));
  }

  function stopSharedLockPolling() {
    if (state.sharedPollTimer) {
      clearInterval(state.sharedPollTimer);
      state.sharedPollTimer = null;
    }
  }

  async function pollSharedTripSilently() {
    if (document.hidden || !hasPendingOrActiveLockedView() || state.sharedPollInFlight) return;
    state.sharedPollInFlight = true;
    state._lastSharedPollAt = Date.now();
    try {
      const stops = state.journey && Array.isArray(state.journey.stops) ? state.journey.stops : [];
      const activeStop = stops.find((x) => x && x.key === state.activeStopKey) || null;
      await refreshSharedTripState(activeStop, { silent: true, notifyTransitions: true });
    } catch (_err) {
      /* silent background poll */
    } finally {
      state.sharedPollInFlight = false;
      syncSharedLockPolling();
    }
  }

  function syncSharedLockPolling() {
    if (!hasPendingOrActiveLockedView()) {
      stopSharedLockPolling();
      return;
    }
    if (state.sharedPollTimer) return;
    state.sharedPollTimer = setInterval(() => {
      if (document.hidden) return;
      if (!hasPendingOrActiveLockedView()) {
        stopSharedLockPolling();
        return;
      }
      if (state.sharedPollInFlight) return;
      pollSharedTripSilently();
    }, 5000);
  }

  function triggerSharedLockPoll(force) {
    if (document.hidden || !hasPendingOrActiveLockedView()) return;
    if (state.sharedPollInFlight) return;
    const now = Date.now();
    if (!force && now - (state._lastSharedPollAt || 0) < 3000) return;
    pollSharedTripSilently();
  }

  function notifyInitialRejectedLocks() {
    if (!isReadOnly() || state.readOnlyReason !== 'share' || !state.shareToken) return;
    const stops = state.journey && Array.isArray(state.journey.stops) ? state.journey.stops : [];
    const rejectedStops = stops.filter(
      (s) => s && s.isLocked && s.lockInfo && !s.lockInfo.hasPendingRequest && s.lockInfo.lastRequestStatus === 'rejected'
    );
    if (rejectedStops.length === 0) return;
    const preferred = rejectedStops.find((s) => s.key === state.activeStopKey) || rejectedStops[0];
    if (!preferred || !preferred.lockInfo) return;
    showRejectedPhotoAlertBanner(preferred.lockInfo, preferred.key, preferred.title, {
      text: `Tu foto anterior para ${preferred.title} fue rechazada. Sube otra para desbloquearla.`,
      actionLabel: 'Ver parada',
      dismissFallback: preferred.lockInfo.lastRequestStatus || 'rejected'
    });
  }

  let sharedRefreshSeq = 0;

  async function refreshSharedTripState(prevStop, opts) {
    const options = opts && typeof opts === 'object' ? opts : {};
    if (!state.shareToken || !global.ViajeCloud || !global.ViajeCloud.isConfigured()) {
      return false;
    }
    const reqSeq = ++sharedRefreshSeq;
    const reqToken = state.shareToken;
    state._lastSharedPollAt = Date.now();

    const targetStop = prevStop || (state.journey && state.journey.stops
      ? state.journey.stops.find((x) => x.key === state.activeStopKey)
      : null);
    const prevKey = targetStop ? targetStop.key : state.activeStopKey;
    const prevPlaceNorm = (targetStop && global.ViajeEngine && typeof global.ViajeEngine.normalizePlaceLockKey === 'function')
      ? global.ViajeEngine.normalizePlaceLockKey(targetStop.placeName || targetStop.title)
      : '';

    const prevStopsList = state.journey && Array.isArray(state.journey.stops) ? state.journey.stops : [];
    const prevStopsSnapshot = prevStopsList.map((st) => {
      const li = st.lockInfo || null;
      const lockId = li ? li.id : null;
      return {
        key: st.key,
        placeNorm: (global.ViajeEngine && typeof global.ViajeEngine.normalizePlaceLockKey === 'function')
          ? global.ViajeEngine.normalizePlaceLockKey(st.placeName || st.title)
          : '',
        lockId,
        title: st.title || st.placeName || 'Parada',
        wasLocked: Boolean(st.isLocked),
        prevPending: Boolean(li && (li.hasPendingRequest || li.lastRequestStatus === 'pending')),
        prevLastStatus: li ? (li.lastRequestStatus || null) : null,
        prevReviewedAt: li ? (li.lastRequestReviewedAt || null) : null,
        prevClientRejectedHint: isClientRejectedLock(lockId)
      };
    });

    const prevLocksSig = JSON.stringify(state.stopLocks || []);
    const prevPhotosSig = `${(state.photos || []).length}:${(state.photos || []).map((p) => (p ? `${p.id}:${p.updatedAt || ''}` : '')).join(',')}`;
    const prevNotesSig = `${(state.notes || []).length}:${(state.notes || []).map((n) => (n ? `${n.id}:${n.updatedAt || ''}` : '')).join(',')}`;
    const prevOverridesSig = JSON.stringify(state.stopOverrides || {});
    const prevTripUpdatedAt = (state.trip && state.trip.updatedAt) || '';

    const shared = await global.ViajeCloud.loadSharedTripByToken(reqToken);
    if (reqSeq !== sharedRefreshSeq || state.readOnlyReason !== 'share' || state.shareToken !== reqToken) {
      return false;
    }
    state.trip = shared.trip;
    if (state.trip && !Array.isArray(state.trip.itineraryRanges)) {
      state.trip.itineraryRanges = [];
    }
    state.stopOverrides = shared.stopOverrides || {};
    state.photos = shared.photos || [];
    state.notes = shared.notes || [];
    state.stopLocks = Array.isArray(shared.stopLocks) ? shared.stopLocks : [];

    for (const lockItem of state.stopLocks) {
      if (!lockItem || !lockItem.id) continue;
      if (!lockItem.isLocked || lockItem.unlockedAt || lockItem.hasPendingRequest || lockItem.lastRequestStatus === 'pending') {
        clearClientRejectedLock(lockItem.id);
      }
    }

    const nextLocksSig = JSON.stringify(state.stopLocks);
    const nextPhotosSig = `${state.photos.length}:${state.photos.map((p) => (p ? `${p.id}:${p.updatedAt || ''}` : '')).join(',')}`;
    const nextNotesSig = `${state.notes.length}:${state.notes.map((n) => (n ? `${n.id}:${n.updatedAt || ''}` : '')).join(',')}`;
    const nextOverridesSig = JSON.stringify(state.stopOverrides);
    const nextTripUpdatedAt = (state.trip && state.trip.updatedAt) || '';

    const hasStateChanged = (
      prevLocksSig !== nextLocksSig ||
      prevPhotosSig !== nextPhotosSig ||
      prevNotesSig !== nextNotesSig ||
      prevOverridesSig !== nextOverridesSig ||
      prevTripUpdatedAt !== nextTripUpdatedAt
    );

    const rebuilt = buildEnrichedJourney();
    const matchedStop = (prevKey && rebuilt.stops.find((x) => x.key === prevKey)) ||
      (prevPlaceNorm && rebuilt.stops.find((x) => {
        const pNorm = (global.ViajeEngine && typeof global.ViajeEngine.normalizePlaceLockKey === 'function')
          ? global.ViajeEngine.normalizePlaceLockKey(x.placeName || x.title)
          : '';
        return pNorm && pNorm === prevPlaceNorm;
      })) ||
      null;
    if (matchedStop) {
      state.activeStopKey = matchedStop.key;
    }

    let unlockedMatch = null;
    let rejectedMatch = null;
    let fallbackRejectedMarked = false;

    for (const prev of prevStopsSnapshot) {
      const nextStop = rebuilt.stops.find((x) => {
        if (!x) return false;
        if (prev.lockId && x.lockInfo && x.lockInfo.id === prev.lockId) return true;
        if (prev.key && x.key === prev.key) return true;
        if (prev.placeNorm && global.ViajeEngine && typeof global.ViajeEngine.normalizePlaceLockKey === 'function') {
          return global.ViajeEngine.normalizePlaceLockKey(x.placeName || x.title) === prev.placeNorm;
        }
        return false;
      }) || null;

      if (prev.wasLocked && nextStop && !nextStop.isLocked) {
        if (prev.lockId) clearClientRejectedLock(prev.lockId);
        if (nextStop.lockInfo && nextStop.lockInfo.id) clearClientRejectedLock(nextStop.lockInfo.id);
        if (!unlockedMatch) {
          unlockedMatch = { stop: nextStop, title: nextStop.title || prev.title };
        }
      } else if (nextStop && nextStop.isLocked && nextStop.lockInfo && !nextStop.lockInfo.hasPendingRequest) {
        const explicitRejected = Boolean(
          nextStop.lockInfo.lastRequestStatus === 'rejected' &&
          (
            prev.prevPending ||
            prev.prevLastStatus !== 'rejected' ||
            (nextStop.lockInfo.lastRequestReviewedAt && prev.prevReviewedAt !== nextStop.lockInfo.lastRequestReviewedAt)
          )
        );
        const fallbackRejected = Boolean(
          prev.prevPending &&
          !nextStop.lockInfo.lastRequestStatus &&
          !prev.prevClientRejectedHint
        );
        if (fallbackRejected && markClientRejectedLock(nextStop.lockInfo.id)) {
          fallbackRejectedMarked = true;
        }
        if ((explicitRejected || fallbackRejected) && !rejectedMatch) {
          rejectedMatch = {
            stop: nextStop,
            title: nextStop.title || prev.title,
            lockInfo: nextStop.lockInfo
          };
        }
      }
    }

    if (!options.silent || hasStateChanged || fallbackRejectedMarked) {
      refreshAllUI(false);
    } else {
      syncSharedLockPolling();
    }

    if (options.notifyTransitions) {
      if (unlockedMatch) {
        showUnlockAlertBanner({
          variant: 'success',
          title: '¡Parada desbloqueada!',
          text: `${unlockedMatch.title} ya está disponible para ver.`,
          actionLabel: 'Abrir',
          autoHideMs: 9000,
          onAction: () => jumpToStopInJournal(unlockedMatch.stop.key)
        });
      } else if (rejectedMatch) {
        showRejectedPhotoAlertBanner(rejectedMatch.lockInfo, rejectedMatch.stop.key, rejectedMatch.title);
      }
    }

    return Boolean(matchedStop && !matchedStop.isLocked);
  }

  let unlockModalRenderToken = 0;

  function revokeUnlockReqObjectUrls() {
    if (Array.isArray(state._unlockReqObjectUrls)) {
      for (const u of state._unlockReqObjectUrls) {
        safeRevokeObjectUrl(u);
      }
    }
    state._unlockReqObjectUrls = [];
  }

  function openUnlockRequestsModal() {
    renderUnlockRequestsModal();
    openModal('unlock-requests-modal');
    refreshOwnerLocksAndRequests().catch(() => {});
  }

  function renderUnlockRequestsModal() {
    const listEl = $('unlock-requests-list');
    const releaseBtn = $('btn-release-all-locks');
    if (!listEl) return;

    const renderToken = ++unlockModalRenderToken;
    revokeUnlockReqObjectUrls();

    const locks = Array.isArray(state.stopLocks) ? state.stopLocks : [];
    const activeLocksCount = locks.filter((l) => l && l.isLocked && !l.unlockedAt).length;
    if (releaseBtn) {
      releaseBtn.disabled = activeLocksCount === 0;
    }

    const pendingReqs = Array.isArray(state.unlockRequests) ? state.unlockRequests : [];
    const historyReqs = Array.isArray(state.ownerUnlockHistory) ? state.ownerUnlockHistory : [];
    const activeTab = state.unlockModalTab === 'history' ? 'history' : 'pending';
    const reqs = activeTab === 'history' ? historyReqs : pendingReqs;
    const tabsHtml = `
      <div class="segmented-switch unlock-modal-tabs" role="tablist" aria-label="Solicitudes de desbloqueo" style="margin-bottom:12px;">
        <button type="button" role="tab" aria-selected="${activeTab === 'pending'}" class="${activeTab === 'pending' ? 'active' : ''}" data-unlock-tab="pending">Pendientes (${pendingReqs.length})</button>
        <button type="button" role="tab" aria-selected="${activeTab === 'history'}" class="${activeTab === 'history' ? 'active' : ''}" data-unlock-tab="history">Historial (${historyReqs.length})</button>
      </div>
    `;
    const wireTabs = () => {
      listEl.querySelectorAll('[data-unlock-tab]').forEach((tBtn) => {
        tBtn.addEventListener('click', () => {
          state.unlockModalTab = tBtn.dataset.unlockTab === 'history' ? 'history' : 'pending';
          renderUnlockRequestsModal();
        });
      });
    };

    if (reqs.length === 0) {
      listEl.innerHTML = `${tabsHtml}
        <div class="unlock-empty">
          <div class="unlock-empty-icon" aria-hidden="true">${ICONS.lockLg}</div>
          <div class="modal-title" style="font-size:18px;">${activeTab === 'history' ? 'Sin historial aún' : 'Sin solicitudes pendientes'}</div>
          <p class="muted-text" style="margin:0;">${activeTab === 'history'
            ? 'Cuando apruebes o pidas otra foto/video, quedará guardado aquí solo para ti.'
            : (activeLocksCount > 0
              ? `Tienes ${activeLocksCount} ${activeLocksCount === 1 ? 'parada bloqueada' : 'paradas bloqueadas'}. Cuando tu pareja envíe una foto o video para desbloquear, aparecerá aquí.`
              : 'No hay solicitudes de desbloqueo pendientes por revisar.')}</p>
        </div>
      `;
      wireTabs();
      return;
    }

    listEl.innerHTML = `${tabsHtml}` + reqs.map((r) => {
      const lock = locks.find((l) => l && (l.id === r.lockId || (l.placeNorm && l.placeNorm === r.placeNorm))) || null;
      const stopTitle = r.displayTitle || (lock && lock.displayTitle) || r.placeNorm || 'Parada';
      const clueText = r.clueText || (lock && lock.clueText) || '';
      const dateText = formatShortDateTime(r.reviewedAt || r.createdAt) || '';
      const hasMediaRef = Boolean(r.photoUrl || r.photoPath);
      const isVid = r.mediaType === 'video' || (global.ViajeCloud && typeof global.ViajeCloud.isVideoPathOrMime === 'function' && global.ViajeCloud.isVideoPathOrMime(r.photoPath));
      const statusBadge = activeTab === 'history'
        ? `<span class="eyebrow" style="color:${r.status === 'approved' ? 'var(--ok)' : 'var(--danger, #d46b5c)'};">${r.status === 'approved' ? 'APROBADA' : 'RECHAZADA'}</span>`
        : '';
      return `
        <article class="unlock-req-card" data-req-id="${escapeHtml(r.id)}">
          ${hasMediaRef ? `
            <div class="unlock-req-photo-wrap" data-photo-wrap="${escapeHtml(r.id)}">
              ${isVid
                ? `<video class="unlock-req-photo unlock-req-video" controls playsinline preload="metadata" ${r.photoUrl ? `src="${escapeHtml(r.photoUrl)}"` : ''} data-unlock-photo-path="${escapeHtml(r.photoPath || '')}" data-unlock-fallback-url="${escapeHtml(r.photoUrl || '')}" aria-label="Video enviado para ${escapeHtml(stopTitle)}"></video>`
                : `<img class="unlock-req-photo" decoding="async" ${r.photoUrl ? `src="${escapeHtml(r.photoUrl)}"` : ''} data-unlock-photo-path="${escapeHtml(r.photoPath || '')}" data-unlock-fallback-url="${escapeHtml(r.photoUrl || '')}" alt="Foto enviada para ${escapeHtml(stopTitle)}" />`}
            </div>
          ` : ''}
          <div class="unlock-req-body">
            <div class="unlock-req-head">
              <h3 class="unlock-req-stop">${escapeHtml(stopTitle)}</h3>
              <div style="display:flex;align-items:center;gap:8px;">
                ${statusBadge}
                ${dateText ? `<span class="eyebrow">${escapeHtml(dateText)}</span>` : ''}
              </div>
            </div>
            ${clueText ? `<div class="unlock-req-clue">Pista: ${escapeHtml(clueText)}</div>` : ''}
            ${r.message ? `<p class="unlock-req-msg">${escapeHtml(r.message)}</p>` : ''}
          </div>
          ${activeTab === 'pending' ? `
            <div class="unlock-req-actions">
              <button class="btn btn-primary btn-sm" type="button" data-approve-req="${escapeHtml(r.id)}" data-lock-id="${escapeHtml(r.lockId || '')}">
                ${ICONS.check}
                <span>Aprobar y desbloquear</span>
              </button>
              <button class="btn btn-sm" type="button" data-reject-req="${escapeHtml(r.id)}" data-lock-id="${escapeHtml(r.lockId || '')}">
                ${ICONS.camera}
                <span>Pedir otra foto/video</span>
              </button>
            </div>
          ` : ''}
        </article>
      `;
    }).join('');
    wireTabs();

    listEl.querySelectorAll('.unlock-req-photo').forEach((mediaEl) => {
      const isVid = mediaEl.tagName === 'VIDEO';
      const photoPath = mediaEl.dataset.unlockPhotoPath || '';
      const fallbackUrl = mediaEl.dataset.unlockFallbackUrl || '';
      if (!isVid) {
        mediaEl.title = 'Toca para ver la foto completa en una pestaña nueva';
        mediaEl.addEventListener('click', () => {
          if (mediaEl.src) {
            global.open(mediaEl.src, '_blank', 'noopener,noreferrer');
          }
        });
      }
      const renderPhotoFallback = (hrefUrl) => {
        const wrap = mediaEl.closest('.unlock-req-photo-wrap');
        if (!wrap) return;
        const safeHref = hrefUrl && /^https?:|^blob:/i.test(hrefUrl) ? escapeHtml(hrefUrl) : '';
        wrap.innerHTML = `
          <div class="unlock-empty" style="padding:18px 14px;border-bottom:1px solid var(--border-hairline);">
            <div class="muted-text" style="margin:0;">No se pudo previsualizar este ${isVid ? 'video' : 'archivo'} en el navegador.</div>
            ${safeHref ? `<a class="btn btn-sm" href="${safeHref}" target="_blank" rel="noopener noreferrer">Abrir ${isVid ? 'video' : 'foto'}</a>` : ''}
          </div>
        `;
      };

      const loadViaAuthDownload = async () => {
        if (mediaEl.dataset.authFallbackTried === '1') {
          renderPhotoFallback(fallbackUrl);
          return;
        }
        mediaEl.dataset.authFallbackTried = '1';
        if (!photoPath || !global.ViajeCloud || typeof global.ViajeCloud.downloadStoragePathBlob !== 'function') {
          renderPhotoFallback(fallbackUrl);
          return;
        }
        try {
          const blob = await global.ViajeCloud.downloadStoragePathBlob(photoPath);
          if (renderToken !== unlockModalRenderToken || !mediaEl.isConnected) return;
          if (!blob || blob.size <= 0) {
            renderPhotoFallback(fallbackUrl);
            return;
          }
          const objUrl = URL.createObjectURL(blob);
          state._unlockReqObjectUrls.push(objUrl);
          mediaEl.src = objUrl;
        } catch (_err) {
          if (renderToken !== unlockModalRenderToken || !mediaEl.isConnected) return;
          renderPhotoFallback(fallbackUrl);
        }
      };

      mediaEl.addEventListener('error', () => {
        if (mediaEl.dataset.authFallbackTried === '1') {
          renderPhotoFallback(mediaEl.src || fallbackUrl);
        } else {
          loadViaAuthDownload();
        }
      });

      if (!mediaEl.getAttribute('src') && photoPath) {
        loadViaAuthDownload();
      }
    });

    async function handleReviewDecision(btn, decision) {
      const reqId = decision === 'approved' ? btn.dataset.approveReq : btn.dataset.rejectReq;
      const lockId = btn.dataset.lockId || '';
      if (!reqId) return;
      const card = btn.closest('.unlock-req-card');
      card?.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      try {
        const res = await global.ViajeCloud.reviewUnlockRequest(reqId, decision, lockId || undefined);
        const reviewedItem = state.unlockRequests.find((item) => item && item.id === reqId);
        state.unlockRequests = state.unlockRequests.filter((item) => item && item.id !== reqId);
        if (reviewedItem) {
          const updatedItem = Object.assign({}, reviewedItem, {
            status: decision,
            reviewedAt: (res && res.reviewedAt) || new Date().toISOString()
          });
          state.ownerUnlockHistory = [updatedItem].concat(
            (state.ownerUnlockHistory || []).filter((item) => item && item.id !== reqId)
          );
        }
        if (decision === 'approved' && lockId) {
          const targetLock = state.stopLocks.find((l) => l && l.id === lockId);
          if (targetLock) {
            targetLock.unlockedAt = (res && res.unlockedAt) || new Date().toISOString();
          }
        }
        renderUnlockRequestsModal();
        refreshAllUI(false);
        showToast(decision === 'approved'
          ? 'Parada desbloqueada para tu pareja'
          : 'Se pidió otra foto · la parada sigue bloqueada');
      } catch (err) {
        card?.querySelectorAll('button').forEach((b) => { b.disabled = false; });
        showToast(err && err.message ? err.message : 'No se pudo procesar la solicitud', 4500);
      }
    }

    listEl.querySelectorAll('[data-approve-req]').forEach((btn) => {
      btn.addEventListener('click', () => handleReviewDecision(btn, 'approved'));
    });
    listEl.querySelectorAll('[data-reject-req]').forEach((btn) => {
      btn.addEventListener('click', () => handleReviewDecision(btn, 'rejected'));
    });
  }

  async function refreshCloudSettingsUI() {
    const cfg = global.ViajeCloud.getConfig();
    if (cfg) {
      $('cloud-url').value = cfg.url;
      $('cloud-anon-key').value = cfg.anonKey;
      $('cloud-cfg-status').textContent = 'Configurado';
      $('cloud-cfg-status').style.color = 'var(--ok)';
    } else {
      $('cloud-cfg-status').textContent = 'Opcional · sin configurar';
      $('cloud-cfg-status').style.color = 'var(--ink-muted)';
    }

    if (global.ViajeCloud && typeof global.ViajeCloud.getWorkerConfig === 'function') {
      const wCfg = global.ViajeCloud.getWorkerConfig();
      if ($('gh-worker-owner')) $('gh-worker-owner').value = wCfg.owner || 'hibonjuru';
      if ($('gh-worker-repo')) $('gh-worker-repo').value = wCfg.repo || 'Viaje-Europa';
      if ($('gh-worker-workflow')) $('gh-worker-workflow').value = wCfg.workflow || 'process-inbox.yml';
      if ($('gh-worker-token')) $('gh-worker-token').value = wCfg.token || '';
      if ($('gh-worker-status')) {
        $('gh-worker-status').textContent = wCfg.token ? 'Token configurado' : 'Opcional · sin token';
        $('gh-worker-status').style.color = wCfg.token ? 'var(--ok)' : 'var(--ink-muted)';
      }
    }

    let session = null;
    try {
      session = await global.ViajeCloud.getSession();
    } catch (_err) {
      session = null;
    }

    const signedIn = Boolean(session && session.userId);
    $('cloud-session-info').textContent = signedIn
      ? `Conectado como ${session.email || session.userId}`
      : 'Sin sesión activa';
    $('cloud-auth-form').hidden = signedIn;
    $('btn-cloud-signin').hidden = signedIn;
    $('btn-cloud-signup').hidden = signedIn;
    $('btn-cloud-signout').hidden = !signedIn;
    $('btn-cloud-sync').hidden = !signedIn || isReadOnly();
    $('cloud-share-box').hidden = !signedIn || isReadOnly();
    if (!signedIn && $('cloud-sync-status')) {
      $('cloud-sync-status').hidden = true;
    }

    if (signedIn && state.trip) {
      const isPub = Boolean(state.trip.isPublic && state.trip.shareToken);
      $('cloud-public-toggle').checked = isPub;
      $('cloud-share-url-row').hidden = !isPub;
      if (isPub) {
        const u = new URL(global.location.href);
        u.search = '';
        u.hash = '';
        u.searchParams.set('share', state.trip.shareToken);
        $('cloud-share-url-input').value = u.toString();
      }
    }
  }

  // =========================================================================
  // BOOT & INITIALIZATION
  // =========================================================================
  function resetTripUiState() {
    ownerPollEpoch++;
    state.unlockPollInFlight = false;
    clearAllPhotoUrls();
    state.aiThumbCache.clear();
    state.stopLocks = [];
    state.unlockRequests = [];
    state._unlockReqsLoadedOnce = false;
    state._clientRejectedLocks = {};
    state._dismissedUnlockAlerts = new Set();
    state._unlockDraftMessages = {};
    hideUnlockAlertBanner();
    state.cameraClockOffsets = {};
    state.activeStopKey = null;
    state.lastJournalStopKey = null;
    state.journalSelectMode = false;
    state.selectedPhotoIds.clear();
    state.journalSubFilter = { stopKey: null, value: 'ALL' };
    state.journalVisibleCount = JOURNAL_PAGE_SIZE;
    state.sessionUploadedCount = 0;
    updateUploadSessionPill();
    resetRangeForm({ skipPrefill: true });
  }

  async function loadSampleTripAction() {
    const seeded = await global.ViajeStorage.seedSampleTrip();
    resetTripUiState();
    state.trip = seeded.trip;
    if (state.trip && !Array.isArray(state.trip.itineraryRanges)) {
      state.trip.itineraryRanges = [];
    }
    state.stopOverrides = seeded.stopOverrides || {};
    state.photos = seeded.photos || [];
    state.notes = seeded.notes || [];

    if (state.trip && state.trip.globeTheme) {
      applyPalette(state.trip.globeTheme, false);
    }
    refreshAllUI(false);
    if (state.globe) state.globe.focusRegion('atlantic');
    showToast('Viaje de ejemplo cargado (Talca → Roma)');
  }

  async function clearTripAction() {
    await global.ViajeStorage.clearAll();
    resetTripUiState();
    state.trip = null;
    state.stopOverrides = {};
    state.photos = [];
    state.notes = [];
    refreshAllUI(false);
    if (state.globe) state.globe.focusRegion('atlantic');
    showToast('Bitácora vaciada');
  }

  async function bootData() {
    const params = new URLSearchParams(global.location.search || '');
    const shareToken = params.get('share');
    const urlReadOnly = params.get('mode') === 'readonly';
    state.shareToken = shareToken || null;
    state.stopLocks = [];
    state.unlockRequests = [];

    // Load local prefs
    const savedPalette = readLocalPref(PALETTE_STORAGE_KEY, 'editorial');
    applyPalette(savedPalette, false);

    const savedRadius = Number(readLocalPref(RADIUS_STORAGE_KEY, '22'));
    if (Number.isFinite(savedRadius) && savedRadius >= 5 && savedRadius <= 80) {
      state.clusterRadiusKm = savedRadius;
    }

    try {
      const rawAi = readLocalPref(AI_PREFS_STORAGE_KEY, '');
      if (rawAi) state.aiPrefs = Object.assign(state.aiPrefs, JSON.parse(rawAi));
    } catch (_e) {}

    if (shareToken) {
      state.lockedReadOnly = true;
      state.readOnlyReason = 'share';
      try {
        const shared = await global.ViajeCloud.loadSharedTripByToken(shareToken);
        state.trip = shared.trip;
        state.stopOverrides = shared.stopOverrides || {};
        state.photos = shared.photos || [];
        state.notes = shared.notes || [];
        state.stopLocks = Array.isArray(shared.stopLocks) ? shared.stopLocks : [];
      } catch (err) {
        showToast(err && err.userFacing ? err.message : 'No se pudo cargar el viaje compartido', 5000);
      }
    } else if (urlReadOnly) {
      state.lockedReadOnly = true;
      state.readOnlyReason = 'static';
      const localData = await global.ViajeStorage.loadAll();
      const hasLocalContent = (localData.photos && localData.photos.length > 0) || (localData.notes && localData.notes.length > 0);
      if (hasLocalContent) {
        state.trip = localData.trip;
        state.stopOverrides = localData.stopOverrides || {};
        state.photos = localData.photos || [];
        state.notes = localData.notes || [];
        await hydrateAllPhotoUrlsFromStorage();
      } else {
        const staticBundle = await global.ViajeStorage.tryLoadStaticSharedTrip();
        if (staticBundle) {
          state.trip = staticBundle.trip || null;
          state.stopOverrides = staticBundle.stopOverrides || {};
          state.photos = staticBundle.photos || [];
          state.notes = staticBundle.notes || [];
          hydratePhotoUrlsFromBundleMap(staticBundle.photoBlobs || staticBundle.blobs);
        }
      }
    } else {
      const localData = await global.ViajeStorage.loadAll();
      state.trip = localData.trip;
      state.stopOverrides = localData.stopOverrides || {};
      state.cameraClockOffsets = localData.cameraClockOffsets || {};
      state.photos = localData.photos || [];
      state.notes = localData.notes || [];
      if (!isReadOnly() && global.ViajeExif && typeof global.ViajeExif.shouldApplyCameraClockOffset === 'function') {
        let autoHealedCount = 0;
        for (const p of state.photos) {
          if (!p || p.deletedAt || Number(p.timeShiftMs) === 0 || !p.rawTakenAt) continue;
          const stillNeedsOffset = global.ViajeExif.shouldApplyCameraClockOffset(
            p.rawTakenAt,
            p.timeShiftMs,
            p.dateSource || 'exif'
          );
          if (!stillNeedsOffset) {
            p.takenAt = p.rawTakenAt;
            p.timeShiftMs = 0;
            p.suspiciousFutureClock = global.ViajeEngine.isSuspiciousFutureDate(p.takenAt);
            p.updatedAt = new Date().toISOString();
            try {
              await global.ViajeStorage.updatePhoto(p);
              autoHealedCount += 1;
            } catch (err) {
              console.warn('[Viaje] No se pudo persistir auto-reparación de reloj:', err);
            }
          }
        }
        if (autoHealedCount > 0) {
          state._autoHealedClockCount = autoHealedCount;
        }
      }
      await hydrateAllPhotoUrlsFromStorage();
      if (global.ViajeCloud && global.ViajeCloud.isConfigured()) {
        try {
          refreshOwnerLocksAndRequests().catch((err) => {
            console.warn('[Viaje] Error en sincronización inicial de candados:', err);
          });
        } catch (err) {
          console.warn('[Viaje] Error iniciando sincronización inicial de candados:', err);
        }
      }
    }

    if (state.trip && !Array.isArray(state.trip.itineraryRanges)) {
      state.trip.itineraryRanges = [];
    }
    if (state.trip && state.trip.globeTheme) {
      applyPalette(state.trip.globeTheme, false);
    }
    if (state.trip && Number.isFinite(Number(state.trip.clusterRadiusKm))) {
      state.clusterRadiusKm = Number(state.trip.clusterRadiusKm);
    }
  }

  function bindEvents() {
    // Desktop & Mobile Navigation
    $('btn-toggle-rail').addEventListener('click', () => {
      setDesktopPanels($('route-rail').classList.contains('collapsed'), !$('journal-sheet').classList.contains('collapsed'));
    });
    document.querySelectorAll('#rail-view-switch [data-rail-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextView = btn.dataset.railView === 'country' ? 'country' : 'chrono';
        if (state.railView === nextView) return;
        state.railView = nextView;
        renderRail();
      });
    });
    $('btn-toggle-journal').addEventListener('click', () => {
      const openingJournal = $('journal-sheet').classList.contains('collapsed');
      if (openingJournal && state.globe && state.globe.isTourPlaying()) {
        state.globe.pauseTour('read-journal');
      }
      setDesktopPanels(!$('route-rail').classList.contains('collapsed'), openingJournal);
    });
    $('btn-cinema').addEventListener('click', () => {
      const any = !$('route-rail').classList.contains('collapsed') || !$('journal-sheet').classList.contains('collapsed');
      setDesktopPanels(!any, !any);
    });

    document.querySelectorAll('.m-tab[data-mtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.mtab;
        if (k === 'tour') { toggleTour(); return; }
        if ((k === 'journal' || k === 'route') && state.globe && state.globe.isTourPlaying()) {
          state.globe.pauseTour('read-journal');
        }
        setMobileView(k);
      });
    });

    $('mobile-peek-card').addEventListener('click', () => setMobileView('journal'));
    $('peek-prev').addEventListener('click', (e) => { e.stopPropagation(); stepStop(-1); });
    $('peek-next').addEventListener('click', (e) => { e.stopPropagation(); stepStop(1); });
    $('dock-prev').addEventListener('click', () => {
      if (state.globe && state.globe.isTourActive()) state.globe.jumpTourStop(-1);
      else stepStop(-1);
    });
    $('dock-next').addEventListener('click', () => {
      if (state.globe && state.globe.isTourActive()) state.globe.jumpTourStop(1);
      else stepStop(1);
    });
    $('tour-prev').addEventListener('click', (e) => { e.stopPropagation(); state.globe?.jumpTourStop(-1); });
    $('tour-next').addEventListener('click', (e) => { e.stopPropagation(); state.globe?.jumpTourStop(1); });
    $('tour-pause-btn').addEventListener('click', (e) => { e.stopPropagation(); toggleTour(); });
    $('tour-stop-btn').addEventListener('click', (e) => { e.stopPropagation(); state.globe?.stopTour('manual'); });
    $('tour-open-journal-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.globe && state.globe.isTourPlaying()) {
        state.globe.pauseTour('read-journal');
      }
      if (isMobile()) {
        setMobileView('journal');
      } else {
        setDesktopPanels(state.desktopPanels.rail, true);
      }
    });
    $('btn-play').addEventListener('click', toggleTour);
    $('btn-tour-stop').addEventListener('click', () => state.globe?.stopTour('manual'));

    document.querySelectorAll('[data-close-sheets]').forEach((b) => {
      b.addEventListener('click', () => setMobileView('map'));
    });

    attachSheetSwipeDismiss($('route-rail'), () => setMobileView('map'));
    attachSheetSwipeDismiss($('journal-sheet'), () => setMobileView('map'));

    document.querySelectorAll('[data-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.globe) {
          state.globe.focusRegion(btn.dataset.region);
        }
        if (isMobile()) setMobileView('map');
      });
    });

    ['btn-zoom-in', 'm-zoom-in'].forEach((id) => {
      $(id).addEventListener('click', () => state.globe?.zoomIn());
    });
    ['btn-zoom-out', 'm-zoom-out'].forEach((id) => {
      $(id).addEventListener('click', () => state.globe?.zoomOut());
    });

    // Global Keyboard Shortcuts
    global.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.pickContext) { cancelPickOnGlobe(true); return; }
        closeAllModals();
        return;
      }
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;

      if (state.lightbox.open) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (state.globe && state.globe.isTourActive()) state.globe.jumpTourStop(-1);
        else stepStop(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (state.globe && state.globe.isTourActive()) state.globe.jumpTourStop(1);
        else stepStop(1);
      }
    });

    // Top-level action triggers
    $('btn-open-upload').addEventListener('click', () => {
      activateUploadTab('upload');
      renderReviewTray();
      renderItineraryRanges();
      openModal('upload-modal');
    });
    $('btn-open-review-from-rail').addEventListener('click', () => {
      activateUploadTab('review');
      renderReviewTray();
      renderItineraryRanges();
      openModal('upload-modal');
    });
    $('btn-open-unlock-requests')?.addEventListener('click', openUnlockRequestsModal);
    $('btn-unlock-alert-close')?.addEventListener('click', () => {
      hideUnlockAlertBanner({ rememberDismiss: true });
    });
    $('btn-unlock-alert-action')?.addEventListener('click', () => {
      const fn = state._unlockAlertActionHandler;
      hideUnlockAlertBanner({ rememberDismiss: true });
      if (typeof fn === 'function') {
        fn();
      }
    });
    $('btn-refresh-unlock-requests')?.addEventListener('click', async () => {
      const btn = $('btn-refresh-unlock-requests');
      if (btn) btn.disabled = true;
      try {
        await refreshOwnerLocksAndRequests();
        renderUnlockRequestsModal();
        showToast('Solicitudes actualizadas');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
    $('btn-release-all-locks')?.addEventListener('click', async () => {
      if (isReadOnly() || !state.trip || !global.ViajeCloud || !global.ViajeCloud.isConfigured()) return;
      if (!global.confirm('¿Liberar todas las paradas bloqueadas para que tu pareja pueda verlas ahora?')) return;
      const btn = $('btn-release-all-locks');
      if (btn) btn.disabled = true;
      try {
        const res = await global.ViajeCloud.releaseAllStopLocks(
          state.trip.id,
          state.trip.shareToken || undefined
        );
        const nowIso = (res && res.unlockedAt) || new Date().toISOString();
        state.stopLocks = (state.stopLocks || []).map((l) => (
          l && l.isLocked && !l.unlockedAt
            ? Object.assign({}, l, { unlockedAt: nowIso })
            : l
        ));
        renderUnlockRequestsModal();
        refreshAllUI(false);
        showToast('Todas las paradas fueron desbloqueadas');
      } catch (err) {
        showToast(err && err.message ? err.message : 'No se pudieron liberar las paradas', 4500);
      } finally {
        if (btn) btn.disabled = !state.stopLocks.some((l) => l && l.isLocked && !l.unlockedAt);
      }
    });
    $('btn-open-settings').addEventListener('click', () => openSettingsModal('design'));
    $('btn-open-checkpoint').addEventListener('click', openCheckpointModal);
    $('btn-cancel-pick').addEventListener('click', () => cancelPickOnGlobe(true));

    $('btn-welcome-upload').addEventListener('click', () => {
      activateUploadTab('upload');
      renderReviewTray();
      renderItineraryRanges();
      openModal('upload-modal');
    });
    $('btn-welcome-sample').addEventListener('click', loadSampleTripAction);

    $('btn-exit-readonly-preview').addEventListener('click', () => {
      state.previewReadOnly = false;
      refreshAllUI(false);
      startUnlockLivePolling();
      refreshOwnerLocksAndRequests({ silent: true, notifyNew: false }).catch(() => {});
    });

    // Close modals by backdrop or [data-close-modal]
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal(backdrop.id);
      });
    });

    // Upload modal tabs & Itinerary Ranges events
    document.querySelectorAll('.u-tab').forEach((tab) => {
      tab.addEventListener('click', () => activateUploadTab(tab.dataset.utab));
    });
    $('btn-open-ranges-from-review').addEventListener('click', () => activateUploadTab('ranges'));
    $('btn-add-range').addEventListener('click', addItineraryRangeAction);
    $('btn-cancel-range-edit').addEventListener('click', () => {
      resetRangeForm();
      renderItineraryRanges();
    });
    $('btn-accept-parent-suggestion').addEventListener('click', () => {
      if (!state.suggestedParentRange) return;
      const selectEl = $('range-parent-select');
      if (selectEl) {
        selectEl.value = String(state.suggestedParentRange.id);
      }
      if ($('range-parent-suggestion')) $('range-parent-suggestion').hidden = true;
    });
    $('range-parent-select').addEventListener('change', () => {
      updateRangeParentSuggestion(state.rangeDraftCity);
    });
    $('btn-auto-ranges').addEventListener('click', autoFillRangesFromStopsAction);
    $('btn-apply-ranges').addEventListener('click', () => runBatchTemporalMatch(false, { includeRangeAssigned: true }));

    $('range-city-search').addEventListener('input', () => {
      if (state.rangeDraftCity) {
        const cur = $('range-city-search').value.trim();
        const prevName = state.rangeDraftCity.placeName || state.rangeDraftCity.name || '';
        if (cur !== prevName) {
          state.rangeDraftCity = null;
          populateRangeParentSelect(state.editingRangeId);
          updateRangeParentSuggestion(null);
        }
      }
    });
    wireWorldwideCitySearch($('range-city-search'), $('range-city-results'), (c) => {
      state.rangeDraftCity = c;
      const selectedName = c.placeName || c.name || '';
      $('range-city-search').value = selectedName;
      const subEl = $('range-subplace');
      const norm = global.ViajeGeo && typeof global.ViajeGeo.normalizeText === 'function'
        ? global.ViajeGeo.normalizeText
        : (v) => String(v || '').trim().toLowerCase();
      if (subEl && !subEl.value.trim() && c.subPlace && norm(c.subPlace) !== norm(selectedName)) {
        subEl.value = c.subPlace;
      }
      $('range-city-results').hidden = true;
      populateRangeParentSelect(state.editingRangeId);
      updateRangeParentSuggestion(c);
    });

    // Upload inputs + drag-and-drop + cancel/retry
    $('btn-upload-cancel')?.addEventListener('click', () => {
      if (!uploadInProgress) return;
      uploadAbortRequested = true;
      const btn = $('btn-upload-cancel');
      if (btn) {
        btn.disabled = true;
        const lbl = btn.querySelector('span');
        if (lbl) lbl.textContent = 'Deteniendo...';
      }
      const progLbl = $('upload-progress-label');
      if (progLbl) progLbl.textContent = 'Deteniendo y conservando guardadas...';
    });
    $('btn-upload-retry')?.addEventListener('click', () => {
      if (uploadInProgress || lastFailedUploadFiles.length === 0) return;
      const retryList = lastFailedUploadFiles.slice();
      handleFileUpload(retryList);
    });
    $('input-upload-gallery').addEventListener('change', (e) => {
      handleFileUpload(e.target.files);
      e.target.value = '';
    });
    $('input-upload-files').addEventListener('change', (e) => {
      handleFileUpload(e.target.files);
      e.target.value = '';
    });

    const dz = $('upload-dropzone');
    ['dragenter', 'dragover'].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.remove('drag-over');
      });
    });
    dz.addEventListener('drop', (e) => {
      if (e.dataTransfer && e.dataTransfer.files) {
        handleFileUpload(e.dataTransfer.files);
      }
    });

    $('btn-copy-shortcut-guide')?.addEventListener('click', async () => {
      const ok = await copyTextToClipboard(SHORTCUT_GUIDE_TEXT);
      showToast(ok ? 'Guía del Atajo copiada al portapapeles' : 'No se pudo copiar automáticamente');
    });

    // Cloud Inbox Card events
    $('btn-open-cloud-settings')?.addEventListener('click', () => {
      closeModal('upload-modal');
      openSettingsModal('cloud');
    });

    $('input-upload-inbox')?.addEventListener('change', async (e) => {
      const inputEl = e.target;
      const files = inputEl.files ? Array.from(inputEl.files) : [];
      inputEl.value = '';
      if (files.length === 0) return;

      const progWrap = $('cloud-inbox-progress');
      const progLabel = $('cloud-inbox-progress-label');
      const progPct = $('cloud-inbox-progress-pct');
      const progFill = $('cloud-inbox-progress-fill');

      inputEl.disabled = true;
      if (inboxProgressHideTimer) {
        clearTimeout(inboxProgressHideTimer);
        inboxProgressHideTimer = null;
      }
      if (progWrap) progWrap.hidden = false;
      if (progLabel) progLabel.textContent = `Subiendo 0/${files.length}...`;
      if (progPct) progPct.textContent = '0%';
      if (progFill) progFill.style.width = '0%';

      try {
        const res = await global.ViajeCloud.uploadFilesToInbox(files, {
          concurrency: 3,
          onProgress: (info) => {
            const done = info && Number.isFinite(info.done) ? info.done : 0;
            const total = info && Number.isFinite(info.total) && info.total > 0 ? info.total : files.length;
            const pct = Math.round((done / Math.max(1, total)) * 100);
            if (progLabel) {
              progLabel.textContent = `Subiendo ${done}/${total}${info && info.currentName ? ' · ' + info.currentName : ''}`;
            }
            if (progPct) progPct.textContent = `${pct}%`;
            if (progFill) progFill.style.width = `${pct}%`;
          }
        });

        await refreshCloudInboxStatus();

        if (res.uploaded > 0) {
          const failNote = res.failed > 0 ? ` (${res.failed} fallaron)` : '';
          showToast(`${res.uploaded} archivo(s) subidos al buzón · El worker los procesará en ≤30 min o pulsa Procesar ahora${failNote}`, 5200);
        } else if (res.failed > 0) {
          showToast(`No se pudieron subir ${res.failed} archivo(s) al buzón`, 4500);
        }
      } catch (err) {
        if (progWrap) progWrap.hidden = true;
        showToast(err.message || 'Error al subir al buzón en la nube', 4500);
      } finally {
        inputEl.disabled = false;
        if (inboxProgressHideTimer) clearTimeout(inboxProgressHideTimer);
        inboxProgressHideTimer = setTimeout(() => {
          inboxProgressHideTimer = null;
          if (progWrap) progWrap.hidden = true;
        }, 1400);
      }
    });

    $('btn-inbox-refresh-trip')?.addEventListener('click', () => {
      syncCloudAction($('btn-inbox-refresh-trip'));
    });

    $('btn-inbox-trigger-worker')?.addEventListener('click', async () => {
      const btn = $('btn-inbox-trigger-worker');
      const cfg = global.ViajeCloud && typeof global.ViajeCloud.getWorkerConfig === 'function'
        ? global.ViajeCloud.getWorkerConfig()
        : null;
      if (!cfg || !cfg.token) {
        showToast('Configura el token opcional de GitHub en Ajustes → Nube para procesar al instante', 4500);
        return;
      }

      const span = btn ? btn.querySelector('span') : null;
      const origLabel = span ? span.textContent : 'Procesar ahora';
      if (btn) btn.disabled = true;
      if (span) span.textContent = 'Enviando...';

      try {
        const res = await global.ViajeCloud.triggerInboxWorker();
        showToast(`Worker iniciado en ${res.owner}/${res.repo} · En ~1-2 min pulsa Sincronizar viaje`, 5200);
      } catch (err) {
        showToast(err.message || 'No se pudo iniciar el worker de GitHub Actions', 4500);
      } finally {
        if (btn) btn.disabled = false;
        if (span) span.textContent = origLabel;
      }
    });

    // iCloud Shared Album Card events
    $('icloud-album-url-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('btn-icloud-album-save')?.click();
      }
    });

    $('btn-icloud-album-save')?.addEventListener('click', async () => {
      if (isReadOnly()) {
        showToast('Modo solo lectura activo');
        return;
      }
      const inputEl = $('icloud-album-url-input');
      const saveBtn = $('btn-icloud-album-save');
      const rawVal = inputEl ? inputEl.value : '';
      const normalizedUrl = isValidICloudSharedAlbumUrl(rawVal);
      if (!normalizedUrl) {
        showToast('Pega un enlace válido de Álbum compartido de iCloud (photos.icloud.com/shared/album/... o icloud.com/sharedalbum/#...)', 4500);
        inputEl?.focus();
        return;
      }

      const btnSpan = saveBtn ? saveBtn.querySelector('span') : null;
      const origLabel = btnSpan ? btnSpan.textContent : 'Guardar y sincronizar';
      if (saveBtn) saveBtn.disabled = true;
      if (btnSpan) btnSpan.textContent = 'Guardando...';

      try {
        const trip = await ensureTripRecord();
        trip.icloudSharedAlbumUrl = normalizedUrl;
        trip.updatedAt = new Date().toISOString();
        state.trip = trip;
        await global.ViajeStorage.saveTrip(trip);
        if (inputEl) inputEl.value = normalizedUrl;

        const configured = Boolean(global.ViajeCloud && global.ViajeCloud.isConfigured());
        let signedIn = false;
        if (configured) {
          try {
            const session = await global.ViajeCloud.getSession();
            signedIn = Boolean(session && session.userId);
          } catch (_err) {
            signedIn = false;
          }
        }

        if (configured && signedIn) {
          await syncCloudAction(saveBtn);
        } else {
          await refreshICloudAlbumCard();
        }

        showToast('Álbum compartido guardado · GitHub Actions lo procesará en ≤30 min (o pulsa Procesar ahora)', 5200);
      } catch (err) {
        showToast(err && err.message ? err.message : 'No se pudo guardar el Álbum compartido', 4500);
      } finally {
        if (saveBtn) saveBtn.disabled = false;
        if (btnSpan) btnSpan.textContent = origLabel;
      }
    });

    $('btn-icloud-album-clear')?.addEventListener('click', async () => {
      if (isReadOnly()) {
        showToast('Modo solo lectura activo');
        return;
      }
      const clearBtn = $('btn-icloud-album-clear');
      const btnSpan = clearBtn ? clearBtn.querySelector('span') : null;
      const origLabel = btnSpan ? btnSpan.textContent : 'Quitar';
      if (clearBtn) clearBtn.disabled = true;

      try {
        const trip = await ensureTripRecord();
        delete trip.icloudSharedAlbumUrl;
        trip.updatedAt = new Date().toISOString();
        state.trip = trip;
        await global.ViajeStorage.saveTrip(trip);

        const configured = Boolean(global.ViajeCloud && global.ViajeCloud.isConfigured());
        let signedIn = false;
        if (configured) {
          try {
            const session = await global.ViajeCloud.getSession();
            signedIn = Boolean(session && session.userId);
          } catch (_err) {
            signedIn = false;
          }
        }

        if (configured && signedIn) {
          await syncCloudAction(clearBtn);
        } else {
          await refreshICloudAlbumCard();
        }

        showToast('Enlace de Álbum compartido quitado');
      } catch (err) {
        showToast(err && err.message ? err.message : 'No se pudo quitar el Álbum compartido', 4500);
      } finally {
        if (clearBtn) clearBtn.disabled = false;
        if (btnSpan) btnSpan.textContent = origLabel;
      }
    });

    let icloudAutoSyncTimers = [];
    const clearICloudAutoSyncTimers = () => {
      for (const t of icloudAutoSyncTimers) clearTimeout(t);
      icloudAutoSyncTimers = [];
    };

    $('btn-icloud-album-sync')?.addEventListener('click', async () => {
      const syncBtn = $('btn-icloud-album-sync');
      await syncCloudAction(syncBtn);
    });

    $('btn-icloud-album-trigger')?.addEventListener('click', async () => {
      const btn = $('btn-icloud-album-trigger');
      const cfg = global.ViajeCloud && typeof global.ViajeCloud.getWorkerConfig === 'function'
        ? global.ViajeCloud.getWorkerConfig()
        : null;
      const owner = (cfg && cfg.owner) || 'hibonjuru';
      const repo = (cfg && cfg.repo) || 'Viaje-Europa';
      const wf = (cfg && cfg.workflow) || 'process-inbox.yml';
      const workflowUrl = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${encodeURIComponent(wf)}`;

      if (!cfg || !cfg.token) {
        window.open(workflowUrl, '_blank', 'noopener,noreferrer');
        showToast('Abriendo GitHub Actions → toca "Run workflow" y luego "Sincronizar nube".', 5200);
        return;
      }

      const span = btn ? btn.querySelector('span') : null;
      const origLabel = span ? span.textContent : 'Procesar ahora';
      if (btn) btn.disabled = true;
      if (span) span.textContent = 'Enviando...';

      try {
        const prevSyncAt = (state.trip && state.trip.icloudLastSyncAt) ? String(state.trip.icloudLastSyncAt) : '';
        await global.ViajeCloud.triggerInboxWorker();
        clearICloudAutoSyncTimers();
        showToast('Worker disparado · Comprobando novedades en 20 s...', 4800);
        [20000, 40000, 65000, 100000].forEach((delayMs) => {
          const timer = setTimeout(async () => {
            if (isReadOnly() || !global.ViajeCloud || !global.ViajeCloud.isConfigured()) {
              clearICloudAutoSyncTimers();
              return;
            }
            await syncCloudAction(null);
            const curSyncAt = (state.trip && state.trip.icloudLastSyncAt) ? String(state.trip.icloudLastSyncAt) : '';
            if (curSyncAt && curSyncAt !== prevSyncAt) {
              clearICloudAutoSyncTimers();
            }
          }, delayMs);
          icloudAutoSyncTimers.push(timer);
        });
      } catch (err) {
        showToast(err && err.message ? err.message : 'No se pudo iniciar el worker de GitHub Actions', 4500);
      } finally {
        if (btn) btn.disabled = false;
        if (span) span.textContent = origLabel;
      }
    });

    $('btn-open-clock-from-upload').addEventListener('click', () => openClockCalibrator());
    $('btn-batch-temporal-match').addEventListener('click', () => runBatchTemporalMatch(false));

    // Clock Calibrator events
    $('cal-camera-dt').addEventListener('input', updateClockDeltaPreview);
    $('cal-real-dt').addEventListener('input', updateClockDeltaPreview);
    $('btn-cal-use-now').addEventListener('click', () => {
      $('cal-real-dt').value = toDatetimeLocalValue(new Date().toISOString());
      updateClockDeltaPreview();
    });
    $('btn-cal-apply').addEventListener('click', applyClockCalibration);
    $('btn-cal-revert').addEventListener('click', revertClockCalibration);

    // Manual Checkpoint modal events (Worldwide Search)
    wireWorldwideCitySearch($('cp-city-search'), $('cp-city-results'), (c) => {
      const placeName = c.placeName || c.name || '';
      state.checkpointCoords = {
        lat: c.lat,
        lng: c.lng,
        placeName,
        subPlace: c.subPlace || '',
        region: c.region || '',
        country: c.country || '',
        countryCode: c.countryCode || '',
        code: c.code || '',
        flag: c.flag || ''
      };
      $('cp-selected-coords').hidden = false;
      $('cp-coords-text').textContent = `${placeName}${c.subPlace ? ' · ' + c.subPlace : ''}${c.country ? ', ' + c.country : ''} (${global.ViajeGeo.formatDMS(c.lat, c.lng)})`;
      if (!$('cp-title').value.trim()) $('cp-title').value = c.subPlace || placeName;
      $('cp-city-results').hidden = true;
    });

    $('btn-cp-pick-globe').addEventListener('click', () => {
      startPickOnGlobe({
        mode: 'checkpoint',
        returnModal: 'checkpoint-modal',
        bannerText: 'Toca en el globo 3D para marcar la nueva parada'
      });
    });
    $('btn-cp-save').addEventListener('click', saveCheckpointModal);

    // Floating Batch Bar & Batch Edit Modal events
    $('btn-batch-place')?.addEventListener('click', () => openBatchEditModal('place'));
    $('btn-batch-date')?.addEventListener('click', () => openBatchEditModal('date'));
    $('btn-batch-confirm')?.addEventListener('click', confirmSelectedPhotosAction);
    $('btn-batch-delete')?.addEventListener('click', deleteSelectedPhotosAction);

    document.querySelectorAll('#batch-edit-modal .b-tab').forEach((tab) => {
      tab.addEventListener('click', () => activateBatchEditTab(tab.dataset.betab));
    });
    wireWorldwideCitySearch($('batch-city-search'), $('batch-city-results'), (c) => {
      state.batchChosenCity = c;
      $('batch-city-search').value = c.placeName || c.name || c.city || '';
      $('batch-city-results').hidden = true;
      renderBatchSelectedCity();
    });
    $('btn-batch-clear-city')?.addEventListener('click', () => {
      state.batchChosenCity = null;
      if ($('batch-city-search')) {
        $('batch-city-search').value = '';
        $('batch-city-search').focus();
      }
      renderBatchSelectedCity();
    });
    $('btn-batch-apply-place')?.addEventListener('click', applyBatchPlaceAction);

    document.querySelectorAll('#batch-date-mode-switch [data-batch-datemode]').forEach((btn) => {
      btn.addEventListener('click', () => setBatchDateMode(btn.dataset.batchDatemode));
    });
    ['batch-shift-days', 'batch-shift-hours', 'batch-shift-mins'].forEach((id) => {
      $(id)?.addEventListener('input', updateBatchShiftPreview);
    });
    $('batch-keep-time')?.addEventListener('change', (e) => {
      const wrap = $('batch-fixed-time-wrap');
      if (wrap) wrap.hidden = Boolean(e.target.checked);
    });
    $('btn-batch-apply-date')?.addEventListener('click', applyBatchDateAction);

    // Lightbox events
    $('lb-close-btn').addEventListener('click', closeLightbox);
    $('lightbox-modal').addEventListener('click', (e) => {
      if (e.target === $('lightbox-modal')) closeLightbox();
    });
    $('lb-prev-btn').addEventListener('click', () => stepLightbox(-1));
    $('lb-next-btn').addEventListener('click', () => stepLightbox(1));

    $('lb-fav-btn').addEventListener('click', async () => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      p.favorite = !p.favorite;
      p.updatedAt = new Date().toISOString();
      await global.ViajeStorage.updatePhoto(p);
      renderLightbox();
      renderJournal();
    });

    $('lb-save-note-btn').addEventListener('click', async () => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      p.caption = $('lb-note-input').value.trim();
      p.updatedAt = new Date().toISOString();
      await global.ViajeStorage.updatePhoto(p);
      renderLightbox();
      renderJournal();
      showToast('Nota de fotografía guardada');
    });

    $('lb-relocate-btn').addEventListener('click', () => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      const panel = $('lb-relocate-panel');
      if (!panel) return;
      if (panel.hidden) {
        hideLightboxDatePanel();
        panel.hidden = false;
        $('lb-relocate-btn').classList.add('is-active');
        $('lb-relocate-btn').setAttribute('aria-expanded', 'true');
        setLightboxRelocateScope('single');
        const resultsEl = $('lb-relocate-results');
        if (resultsEl) {
          resultsEl.hidden = true;
          resultsEl.innerHTML = '';
        }
        const searchEl = $('lb-relocate-search');
        if (searchEl) {
          searchEl.value = '';
          searchEl.focus();
        }
      } else {
        hideLightboxRelocatePanel();
      }
    });

    document.querySelectorAll('#lb-relocate-scope-row [data-lb-relocate-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setLightboxRelocateScope(btn.dataset.lbRelocateScope);
      });
    });

    wireWorldwideCitySearch($('lb-relocate-search'), $('lb-relocate-results'), async (c) => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      const scoped = getScopedLightboxPhotos(p, state.lbRelocateScope);
      const placeName = c.placeName || c.name || '';
      const res = await applyManualLocationToPhotos(scoped, {
        lat: c.lat,
        lng: c.lng,
        placeName,
        city: placeName,
        region: c.region || '',
        country: c.country || '',
        countryCode: c.countryCode || '',
        code: c.code || '',
        flag: c.flag || '',
        locationSource: 'manual_search'
      });
      if (res.count === 0) return;
      hideLightboxRelocatePanel();
      refreshAllUI(true);
      if (state.lightbox.open) {
        renderLightbox();
      }
      showToast(`${res.count} foto(s) movidas a ${res.placeName || placeName || 'nueva ciudad'}`);
    });

    $('lb-confirm-loc-btn')?.addEventListener('click', async () => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      const scoped = getScopedLightboxPhotos(p, state.lbRelocateScope);
      const nowIso = new Date().toISOString();
      for (const sp of scoped) {
        sp.manualLock = true;
        sp.locationConfirmed = true;
        sp.needsConfirmation = false;
        sp.updatedAt = nowIso;
        await global.ViajeStorage.updatePhoto(sp);
      }
      hideLightboxRelocatePanel();
      refreshAllUI(false);
      if (state.lightbox.open) {
        renderLightbox();
      }
      showToast(`${scoped.length} foto(s) confirmada(s) en ${p.placeName || 'esta ubicación'}`);
    });

    $('lb-relocate-globe-btn').addEventListener('click', () => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      const activeScope = state.lbRelocateScope || 'single';
      hideLightboxRelocatePanel();
      startPickOnGlobe({
        mode: 'relocate',
        photoId: p.id,
        scope: activeScope,
        fromLightbox: true,
        bannerText: `Toca el nuevo punto en el globo 3D para: ${p.title || p.fileName}`
      });
    });

    $('lb-relocate-cancel-btn').addEventListener('click', () => {
      hideLightboxRelocatePanel();
    });

    $('lb-date-btn')?.addEventListener('click', () => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      const panel = $('lb-date-panel');
      if (!panel) return;
      if (panel.hidden) {
        hideLightboxRelocatePanel();
        panel.hidden = false;
        $('lb-date-btn').classList.add('is-active');
        $('lb-date-btn').setAttribute('aria-expanded', 'true');
        const dateInp = $('lb-date-input');
        if (dateInp) {
          dateInp.value = toDatetimeLocalValue(p.takenAt || p.rawTakenAt);
        }
        setLightboxDateScope('single');
      } else {
        hideLightboxDatePanel();
      }
    });

    document.querySelectorAll('#lb-date-scope-row [data-lb-date-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setLightboxDateScope(btn.dataset.lbDateScope);
      });
    });

    $('lb-date-apply-btn')?.addEventListener('click', async () => {
      if (isReadOnly()) return;
      const p = state.photos.find((x) => x.id === state.lightbox.photoId);
      if (!p) return;
      const rawVal = ($('lb-date-input')?.value || '').trim();
      if (!rawVal) {
        showToast('Elige una fecha y hora válida');
        return;
      }
      const newAnchorTakenAt = rawVal.length === 16 ? `${rawVal}:00` : rawVal;
      const scoped = getScopedLightboxPhotos(p, state.lbDateScope);
      const anchorMs = global.ViajeEngine.parseDateMs(p.takenAt || p.rawTakenAt);
      const targetMs = global.ViajeEngine.parseDateMs(newAnchorTakenAt);
      const useSingleDirect = state.lbDateScope === 'single' || scoped.length <= 1 || !Number.isFinite(anchorMs) || !Number.isFinite(targetMs);
      const deltaMs = useSingleDirect ? 0 : (targetMs - anchorMs);

      const updated = await applyManualDateToPhotos(scoped, (sp) => {
        if (useSingleDirect || sp.id === p.id) {
          return newAnchorTakenAt;
        }
        const spBase = sp.takenAt || sp.rawTakenAt;
        return shiftWallIso(spBase, deltaMs) || newAnchorTakenAt;
      });

      hideLightboxDatePanel();
      refreshAllUI(false);
      if (state.lightbox.open) {
        renderLightbox();
      }
      showToast(`Fecha actualizada en ${updated} foto(s)`);
    });

    $('lb-date-cancel-btn')?.addEventListener('click', () => {
      hideLightboxDatePanel();
    });

    $('lb-delete-btn').addEventListener('click', async () => {
      if (isReadOnly()) return;
      const pid = state.lightbox.photoId;
      if (!pid) return;
      if (!global.confirm('¿Eliminar esta fotografía del viaje?')) return;
      await global.ViajeStorage.deletePhoto(pid);
      revokePhotoUrls(pid);
      state.photos = state.photos.filter((p) => p.id !== pid);
      state.lightbox.listIds = state.lightbox.listIds.filter((id) => id !== pid);
      if (state.lightbox.listIds.length === 0) closeLightbox();
      else stepLightbox(0);
      refreshAllUI(false);
      showToast('Fotografía eliminada');
    });

    // Settings tabs & controls
    document.querySelectorAll('.s-tab').forEach((tab) => {
      tab.addEventListener('click', () => activateSettingsTab(tab.dataset.stab));
    });

    document.querySelectorAll('[data-set-palette]').forEach((card) => {
      card.addEventListener('click', () => applyPalette(card.dataset.setPalette, true));
    });

    $('cfg-trip-title').addEventListener('change', async () => {
      if (isReadOnly()) return;
      const trip = await ensureTripRecord();
      trip.title = $('cfg-trip-title').value.trim() || 'Viaje a Europa';
      trip.updatedAt = new Date().toISOString();
      await global.ViajeStorage.saveTrip(trip);
      updateTopBarAndBadges();
    });

    $('cfg-cluster-radius').addEventListener('input', () => {
      const val = Number($('cfg-cluster-radius').value) || 22;
      state.clusterRadiusKm = val;
      $('cfg-cluster-radius-val').textContent = `${val} km`;
      writeLocalPref(RADIUS_STORAGE_KEY, val);
      refreshAllUI(false);
    });
    $('cfg-cluster-radius').addEventListener('change', async () => {
      if (isReadOnly()) return;
      const trip = await ensureTripRecord();
      trip.clusterRadiusKm = state.clusterRadiusKm;
      trip.updatedAt = new Date().toISOString();
      await global.ViajeStorage.saveTrip(trip);
    });

    $('btn-load-sample-trip').addEventListener('click', async () => {
      if (isReadOnly()) return;
      if (state.photos.length > 0 && !global.confirm('Esto reemplazará los datos actuales con el viaje de ejemplo. ¿Continuar?')) return;
      await loadSampleTripAction();
      closeModal('settings-modal');
    });

    $('btn-clear-trip').addEventListener('click', async () => {
      if (isReadOnly()) return;
      if (!global.confirm('¿Vaciar todas las fotos y notas locales? Esta acción no se puede deshacer.')) return;
      await clearTripAction();
      closeModal('settings-modal');
    });

    // AI Tab
    $('btn-save-gemini-key').addEventListener('click', () => {
      const key = $('cfg-gemini-key').value.trim();
      global.ViajeDetector.setStoredGeminiKey(key);
      showToast(key ? 'Gemini API Key guardada en este navegador' : 'Gemini API Key eliminada');
    });
    $('cfg-enable-vision-ai').addEventListener('change', () => {
      state.aiPrefs.enableVisionAI = $('cfg-enable-vision-ai').checked;
      writeLocalPref(AI_PREFS_STORAGE_KEY, JSON.stringify(state.aiPrefs));
    });
    $('cfg-enable-ocr').addEventListener('change', () => {
      state.aiPrefs.enableOcr = $('cfg-enable-ocr').checked;
      writeLocalPref(AI_PREFS_STORAGE_KEY, JSON.stringify(state.aiPrefs));
    });

    // Backup & Share Tab
    $('btn-export-full').addEventListener('click', async () => {
      const bundle = await global.ViajeStorage.exportBackupBundle({ readOnly: false });
      downloadJsonFile(bundle, `viaje-europa-respaldo-${new Date().toISOString().slice(0, 10)}.viaje.json`);
      showToast('Respaldo .viaje.json descargado');
    });

    $('btn-export-shared-static').addEventListener('click', async () => {
      const bundle = await global.ViajeStorage.exportBackupBundle({ readOnly: true });
      downloadJsonFile(bundle, 'shared-trip.json');
      showToast('shared-trip.json (solo lectura) descargado');
    });

    $('input-import-backup').addEventListener('change', async (e) => {
      if (isReadOnly()) return;
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const modeEl = document.querySelector('input[name="backup-import-mode"]:checked');
        const mode = (modeEl && modeEl.value === 'replace') ? 'replace' : 'merge';
        const text = await file.text();
        const json = JSON.parse(text);
        const loaded = await global.ViajeStorage.importBackupBundle(json, { mode });
        ownerPollEpoch++;
        state.unlockPollInFlight = false;
        state.trip = loaded.trip;
        if (state.trip && !Array.isArray(state.trip.itineraryRanges)) {
          state.trip.itineraryRanges = [];
        }
        state.stopOverrides = loaded.stopOverrides || {};
        state.cameraClockOffsets = loaded.cameraClockOffsets || {};
        state.photos = loaded.photos || [];
        state.notes = loaded.notes || [];
        await hydrateAllPhotoUrlsFromStorage();
        if (state.trip && state.trip.globeTheme) applyPalette(state.trip.globeTheme, false);
        refreshAllUI(true);
        closeModal('settings-modal');
        const ms = loaded._mergeStats;
        if (mode === 'merge' && ms) {
          showToast(`Fusión lista: +${ms.addedPhotos} foto(s), ${ms.skippedPhotos} omitida(s), +${ms.addedNotes} nota(s)`);
        } else {
          showToast('Respaldo importado correctamente');
        }
      } catch (err) {
        showToast('Error al importar respaldo JSON');
      }
    });

    $('btn-toggle-readonly-preview').addEventListener('click', () => {
      if (state.lockedReadOnly) return;
      state.previewReadOnly = !state.previewReadOnly;
      refreshAllUI(false);
      if (state.previewReadOnly) {
        ownerPollEpoch++;
        state.unlockPollInFlight = false;
        stopUnlockLivePolling();
      } else {
        startUnlockLivePolling();
        refreshOwnerLocksAndRequests({ silent: true, notifyNew: false }).catch(() => {});
      }
      closeModal('settings-modal');
      showToast(state.previewReadOnly ? 'Vista previa de solo lectura activada' : 'Modo edición restaurado');
    });

    // Cloud (Supabase) Tab
    $('btn-cloud-save-cfg').addEventListener('click', () => {
      try {
        global.ViajeCloud.saveConfig({
          url: $('cloud-url').value.trim(),
          anonKey: $('cloud-anon-key').value.trim()
        });
        refreshCloudSettingsUI();
        refreshCloudInboxStatus();
        refreshICloudAlbumCard();
        startUnlockLivePolling();
        showToast('Configuración de Supabase guardada');
      } catch (err) {
        showToast(err.message || 'Configuración inválida');
      }
    });

    $('btn-cloud-clear-cfg').addEventListener('click', () => {
      global.ViajeCloud.clearConfig();
      ownerPollEpoch++;
      state.unlockPollInFlight = false;
      $('cloud-url').value = '';
      $('cloud-anon-key').value = '';
      state.stopLocks = [];
      state.unlockRequests = [];
      state._unlockReqsLoadedOnce = false;
      stopUnlockLivePolling();
      refreshAllUI(false);
      refreshCloudSettingsUI();
      refreshCloudInboxStatus();
      refreshICloudAlbumCard();
      showToast('Configuración de Supabase borrada');
    });

    $('btn-cloud-signin').addEventListener('click', async () => {
      try {
        await global.ViajeCloud.signIn($('cloud-email').value, $('cloud-password').value);
        await refreshCloudSettingsUI();
        await refreshCloudInboxStatus();
        await refreshICloudAlbumCard();
        await refreshOwnerLocksAndRequests();
        startUnlockLivePolling();
        showToast('Sesión iniciada en Supabase');
      } catch (err) {
        showToast(err.message || 'Error al iniciar sesión');
      }
    });

    $('btn-cloud-signup').addEventListener('click', async () => {
      try {
        await global.ViajeCloud.signUp($('cloud-email').value, $('cloud-password').value);
        await refreshCloudSettingsUI();
        await refreshCloudInboxStatus();
        await refreshICloudAlbumCard();
        showToast('Cuenta creada. Revisa tu correo si requiere confirmación.');
      } catch (err) {
        showToast(err.message || 'Error al crear cuenta');
      }
    });

    $('btn-cloud-signout').addEventListener('click', async () => {
      try {
        await global.ViajeCloud.signOut();
        ownerPollEpoch++;
        state.unlockPollInFlight = false;
        state.stopLocks = [];
        state.unlockRequests = [];
        state._unlockReqsLoadedOnce = false;
        stopUnlockLivePolling();
        refreshAllUI(false);
        await refreshCloudSettingsUI();
        await refreshCloudInboxStatus();
        await refreshICloudAlbumCard();
        showToast('Sesión cerrada');
      } catch (err) {
        showToast(err.message || 'Error al cerrar sesión');
      }
    });

    $('btn-cloud-sync').addEventListener('click', () => {
      syncCloudAction($('btn-cloud-sync'));
    });

    $('btn-gh-worker-save')?.addEventListener('click', () => {
      try {
        global.ViajeCloud.saveWorkerConfig({
          owner: $('gh-worker-owner').value.trim(),
          repo: $('gh-worker-repo').value.trim(),
          workflow: $('gh-worker-workflow').value.trim(),
          token: $('gh-worker-token').value.trim()
        });
        refreshCloudSettingsUI();
        showToast('Configuración de GitHub Actions guardada');
      } catch (err) {
        showToast(err.message || 'Revisa los datos del worker');
      }
    });

    $('btn-gh-worker-clear')?.addEventListener('click', () => {
      global.ViajeCloud.clearWorkerConfig();
      refreshCloudSettingsUI();
      showToast('Configuración de GitHub Actions borrada');
    });

    $('cloud-public-toggle').addEventListener('change', async (e) => {
      try {
        const trip = await ensureTripRecord();
        const res = await global.ViajeCloud.togglePublicShare(trip, global.ViajeStorage, e.target.checked);
        state.trip = res.trip;
        refreshAllUI(false);
        await refreshCloudSettingsUI();
        await refreshOwnerLocksAndRequests();
        showToast(res.isPublic ? 'Enlace público activado' : 'Enlace público desactivado');
      } catch (err) {
        e.target.checked = !e.target.checked;
        showToast(err.message || 'No se pudo cambiar el enlace público');
      }
    });

    $('btn-copy-share-url').addEventListener('click', async () => {
      const val = $('cloud-share-url-input').value;
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        showToast('Enlace copiado al portapapeles');
      } catch (_err) {
        $('cloud-share-url-input').select();
        showToast('Selecciona y copia el enlace');
      }
    });

    global.addEventListener('resize', syncLayout);

    function handleResumeVisibilityOrFocus(forceShared) {
      if (document.hidden) return;
      if (!isReadOnly()) {
        triggerOwnerUnlockPoll(false);
      } else if (state.readOnlyReason === 'share' && state.shareToken) {
        triggerSharedLockPoll(Boolean(forceShared));
      }
    }

    global.addEventListener('focus', () => handleResumeVisibilityOrFocus(false));
    global.addEventListener('pageshow', () => {
      if (document.hidden) return;
      if (!isReadOnly()) {
        triggerOwnerUnlockPoll(false);
      } else if (state.readOnlyReason === 'share' && state.shareToken) {
        triggerSharedLockPoll(true);
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        handleResumeVisibilityOrFocus(false);
      }
      if (uploadInProgress && document.visibilityState === 'visible') {
        acquireUploadWakeLock().then(() => {
          const hintEl = $('upload-phase-hint');
          if (hintEl && uploadInProgress && uploadWakeLock && !uploadWakeLock.released) {
            const cur = hintEl.textContent || '';
            if (!cur.includes('Pantalla activa')) {
              hintEl.textContent = cur ? `Pantalla activa · ${cur}` : 'Pantalla activa';
              hintEl.hidden = false;
            }
          }
        });
      }
    });
  }

  async function init() {
    if (appSplashFailSafeTimer) {
      clearTimeout(appSplashFailSafeTimer);
    }
    appSplashFailSafeTimer = setTimeout(hideAppSplash, 15000);

    try {
      const bootParams = new URLSearchParams(global.location.search || '');
      setAppSplashStatus(
        bootParams.get('share')
          ? 'Cargando viaje compartido...'
          : 'Cargando tu bitácora...'
      );

      state.globe = global.ViajeGlobeView.createGlobeView({
        stageEl: $('app-stage'),
        canvas: $('globe-canvas'),
        pinsLayer: $('pins-layer'),
        vehicleEl: $('tour-vehicle'),
        onSelectStop: (stopKey) => {
          selectStop(stopKey, false);
        },
        onPickCoords: handleGlobePickedCoords,
        onTourUpdate: handleTourUpdate
      });

      bindEvents();
      await bootData();
      setAppSplashStatus('Preparando el mapa...');
      refreshAllUI(false);
      syncLayout();

      if (!isReadOnly()) {
        startUnlockLivePolling();
      } else if (state.readOnlyReason === 'share') {
        syncSharedLockPolling();
        notifyInitialRejectedLocks();
      }

      if (state.journey && state.journey.stops.length > 0) {
        state.globe.focusRegion('atlantic');
      }

      if (state._autoHealedClockCount > 0) {
        showToast(`Se repararon ${state._autoHealedClockCount} foto(s) con fecha real (sin tocar las antiguas)`);
        state._autoHealedClockCount = 0;
      }
    } finally {
      hideAppSplash();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

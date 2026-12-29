/* ==========================================================================
   Viaje Europa · 4-Level Cascading Location Detection System
   Global API: globalThis.ViajeDetector
   Dependencies (optional/global): ViajeGeo, ViajeEngine, ViajeRaw, ViajeExif, Tesseract
   ========================================================================== */

(function (root) {
  'use strict';

  var GEMINI_STORAGE_KEY = 'viaje_europa_gemini_key';
  var TESSERACT_CDN_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  var tesseractLoaderPromise = null;

  var TRANSIT_TERM_MAP = [
    { term: 'sagrada familia', city: 'Barcelona', country: 'España', countryCode: 'ES', lat: 41.4036, lng: 2.1744, landmark: 'Basílica de la Sagrada Família' },
    { term: 'el prat', city: 'Barcelona', country: 'España', countryCode: 'ES', lat: 41.2974, lng: 2.0833, landmark: 'Aeropuerto de Barcelona-El Prat' },
    { term: 'barajas', city: 'Madrid', country: 'España', countryCode: 'ES', lat: 40.4983, lng: -3.5676, landmark: 'Aeropuerto Adolfo Suárez Madrid-Barajas' },
    { term: 'puerta de alcala', city: 'Madrid', country: 'España', countryCode: 'ES', lat: 40.4200, lng: -3.6887, landmark: 'Puerta de Alcalá' },
    { term: 'colosseo', city: 'Roma', country: 'Italia', countryCode: 'IT', lat: 41.8902, lng: 12.4922, landmark: 'Coliseo de Roma' },
    { term: 'vaticano', city: 'Roma', country: 'Italia', countryCode: 'IT', lat: 41.9029, lng: 12.4534, landmark: 'Ciudad del Vaticano' },
    { term: 'fiumicino', city: 'Roma', country: 'Italia', countryCode: 'IT', lat: 41.8003, lng: 12.2389, landmark: 'Aeropuerto de Roma-Fiumicino' },
    { term: 'aeropuerto scl', city: 'Santiago', country: 'Chile', countryCode: 'CL', lat: -33.3930, lng: -70.7858, landmark: 'Aeropuerto Internacional Arturo Merino Benítez' },
    { term: 'terminal sur', city: 'Santiago', country: 'Chile', countryCode: 'CL', lat: -33.4551, lng: -70.6921, landmark: 'Terminal Sur de Buses' },
    { term: 'torre eiffel', city: 'París', country: 'Francia', countryCode: 'FR', lat: 48.8584, lng: 2.2945, landmark: 'Torre Eiffel' },
    { term: 'louvre', city: 'París', country: 'Francia', countryCode: 'FR', lat: 48.8606, lng: 2.3376, landmark: 'Museo del Louvre' },
    { term: 'charles de gaulle', city: 'París', country: 'Francia', countryCode: 'FR', lat: 49.0097, lng: 2.5479, landmark: 'Aeropuerto de París-Charles de Gaulle' }
  ];

  // Single-word city/alias tokens that are common words in English/Spanish/French and cause OCR false positives
  var AMBIGUOUS_OCR_TOKENS = {
    nice: true,
    split: true,
    pest: true,
    corral: true,
    niebla: true,
    colonia: true,
    como: true
  };

  var DEFAULT_QUICK_CITIES = [
    { city: 'Santiago', country: 'Chile', countryCode: 'CL', lat: -33.4489, lng: -70.6693 },
    { city: 'Madrid', country: 'España', countryCode: 'ES', lat: 40.4168, lng: -3.7038 },
    { city: 'Barcelona', country: 'España', countryCode: 'ES', lat: 41.3874, lng: 2.1686 },
    { city: 'París', country: 'Francia', countryCode: 'FR', lat: 48.8566, lng: 2.3522 },
    { city: 'Roma', country: 'Italia', countryCode: 'IT', lat: 41.9028, lng: 12.4964 },
    { city: 'Londres', country: 'Reino Unido', countryCode: 'GB', lat: 51.5074, lng: -0.1278 },
    { city: 'Ámsterdam', country: 'Países Bajos', countryCode: 'NL', lat: 52.3676, lng: 4.9041 },
    { city: 'Lisboa', country: 'Portugal', countryCode: 'PT', lat: 38.7223, lng: -9.1393 },
    { city: 'Berlín', country: 'Alemania', countryCode: 'DE', lat: 52.52, lng: 13.405 },
    { city: 'Praga', country: 'República Checa', countryCode: 'CZ', lat: 50.0755, lng: 14.4378 },
    { city: 'Viena', country: 'Austria', countryCode: 'AT', lat: 48.2082, lng: 16.3738 },
    { city: 'Zúrich', country: 'Suiza', countryCode: 'CH', lat: 47.3769, lng: 8.5417 }
  ];

  function warnDetector(context, err) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('[ViajeDetector] ' + context + ':', err && err.message ? err.message : err);
    }
  }

  function getGeo() {
    return root.ViajeGeo || null;
  }

  function getEngine() {
    return root.ViajeEngine || null;
  }

  function getRaw() {
    return root.ViajeRaw || null;
  }

  function getExif() {
    return root.ViajeExif || null;
  }

  function getStoredGeminiKey() {
    try {
      if (!root.localStorage) return '';
      return String(root.localStorage.getItem(GEMINI_STORAGE_KEY) || '').trim();
    } catch (err) {
      warnDetector('localStorage read failed', err);
      return '';
    }
  }

  function setStoredGeminiKey(key) {
    try {
      if (!root.localStorage) return false;
      var trimmed = String(key || '').trim();
      if (!trimmed) {
        root.localStorage.removeItem(GEMINI_STORAGE_KEY);
      } else {
        root.localStorage.setItem(GEMINI_STORAGE_KEY, trimmed);
      }
      return true;
    } catch (err) {
      warnDetector('localStorage write failed', err);
      return false;
    }
  }

  function isValidCoords(lat, lng) {
    if (lat === null || lat === undefined || lng === null || lng === undefined || lat === '' || lng === '') {
      return false;
    }
    if (typeof lat !== 'number' || typeof lng !== 'number') return false;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
    if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return false;
    var geo = getGeo();
    if (geo && typeof geo.isValidCoords === 'function') {
      return geo.isValidCoords(lat, lng);
    }
    var engine = getEngine();
    if (engine && typeof engine.hasValidCoords === 'function') {
      return engine.hasValidCoords({ lat: lat, lng: lng });
    }
    return true;
  }

  function hasValidCoords(lat, lng) {
    return isValidCoords(lat, lng);
  }

  function parsePhotoTimeMs(photo) {
    if (!photo) return NaN;
    var rawVal = photo.takenAt || photo.rawTakenAt;
    if (!rawVal) return NaN;
    var engine = getEngine();
    if (engine && typeof engine.parseDateMs === 'function') {
      return engine.parseDateMs(rawVal);
    }
    return Date.parse(String(rawVal));
  }

  function isAirportCityEntry(c) {
    if (!c) return false;
    if (c.isAirport || c.type === 'airport') return true;
    var name = String(c.name || c.city || '').toLowerCase();
    return name.indexOf('aeropuerto') === 0 || /\bairport\b/.test(name);
  }

  function findNearestNonAirportCity(geo, lat, lng) {
    if (!geo) return null;
    var maxKm = typeof geo.DEFAULT_NEAREST_MAX_KM === 'number' ? geo.DEFAULT_NEAREST_MAX_KM : 60;
    if (typeof geo.findNearestCity === 'function') {
      var nearest = geo.findNearestCity(lat, lng, maxKm, { excludeAirports: true });
      var nearCity = nearest && nearest.city && typeof nearest.city === 'object' ? nearest.city : nearest;
      if (nearCity && !isAirportCityEntry(nearCity)) {
        return nearest;
      }
    }
    if (Array.isArray(geo.CITIES) && typeof geo.distanceKm === 'function') {
      var bestCity = null;
      var bestDist = Infinity;
      var target = { lat: lat, lng: lng };
      for (var i = 0; i < geo.CITIES.length; i++) {
        var c = geo.CITIES[i];
        if (isAirportCityEntry(c)) continue;
        var d = geo.distanceKm(target, c);
        if (d < bestDist) {
          bestDist = d;
          bestCity = c;
        }
      }
      if (bestCity && bestDist <= maxKm) {
        return { city: bestCity, distanceKm: Number(bestDist.toFixed(2)) };
      }
    }
    return null;
  }

  function normalizePlaceFields(rawObj, lat, lng) {
    var src = rawObj || {};
    var geo = getGeo();
    var base = {
      city: src.city || src.placeName || src.name || null,
      placeName: src.placeName || src.city || src.name || null,
      subPlace: src.subPlace !== undefined ? src.subPlace : (src.landmark || null),
      region: src.region || null,
      country: src.country || null,
      countryCode: src.countryCode || null,
      code: src.code || null,
      flag: src.flag || null
    };
    if (geo && typeof geo.normalizePlaceResult === 'function') {
      try {
        var norm = geo.normalizePlaceResult(base, lat, lng);
        if (norm && typeof norm === 'object') {
          base.placeName = norm.placeName || norm.city || base.placeName || null;
          base.city = norm.placeName || norm.city || base.city || null;
          base.subPlace = (norm.subPlace !== undefined && norm.subPlace !== null && norm.subPlace !== '') ? norm.subPlace : (base.subPlace || null);
          base.region = norm.region || base.region || null;
          base.country = norm.country || base.country || null;
          base.countryCode = norm.countryCode || base.countryCode || null;
          base.code = norm.code || base.code || null;
          base.flag = norm.flag || base.flag || null;
        }
      } catch (normErr) {
        warnDetector('normalizePlaceResult failed', normErr);
      }
    }
    if (!base.flag && base.countryCode && geo && typeof geo.countryCodeToFlag === 'function') {
      base.flag = geo.countryCodeToFlag(base.countryCode);
    }
    return base;
  }

  function cosineSimilarityLocal(vecA, vecB) {
    var exif = getExif();
    if (exif && typeof exif.cosineSimilarity === 'function') {
      return exif.cosineSimilarity(vecA, vecB);
    }
    if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
      return 0;
    }
    var dot = 0;
    var nA = 0;
    var nB = 0;
    for (var i = 0; i < vecA.length; i++) {
      var a = Number(vecA[i]) || 0;
      var b = Number(vecB[i]) || 0;
      dot += a * b;
      nA += a * a;
      nB += b * b;
    }
    if (nA <= 0 || nB <= 0) return 0;
    return Math.max(0, Math.min(1, dot / (Math.sqrt(nA) * Math.sqrt(nB))));
  }

  function loadTesseract() {
    if (root.Tesseract && typeof root.Tesseract.recognize === 'function') {
      return Promise.resolve(root.Tesseract);
    }
    if (tesseractLoaderPromise) return tesseractLoaderPromise;
    if (typeof document === 'undefined' || !document.head) {
      return Promise.reject(new Error('Tesseract.js requires a browser DOM to lazy-load.'));
    }

    tesseractLoaderPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = TESSERACT_CDN_URL;
      script.async = true;
      var settled = false;
      var timeoutId = setTimeout(function () {
        if (settled) return;
        settled = true;
        script.onload = null;
        script.onerror = null;
        if (script.parentNode) {
          script.parentNode.removeChild(script);
        }
        tesseractLoaderPromise = null;
        reject(new Error('Timed out loading Tesseract.js from jsDelivr.'));
      }, 20000);
      script.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        script.onload = null;
        script.onerror = null;
        if (root.Tesseract && typeof root.Tesseract.recognize === 'function') {
          resolve(root.Tesseract);
        } else {
          tesseractLoaderPromise = null;
          reject(new Error('Tesseract loaded but global API is missing.'));
        }
      };
      script.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        script.onload = null;
        script.onerror = null;
        tesseractLoaderPromise = null;
        reject(new Error('Failed to load Tesseract.js from jsDelivr.'));
      };
      document.head.appendChild(script);
    });

    return tesseractLoaderPromise;
  }

  function normalizeText(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function hasWordBoundaryMatch(normText, term) {
    if (!normText || !term) return false;
    var re = new RegExp('(?:^|\\W)' + escapeRegex(term) + '(?:$|\\W)');
    return re.test(normText);
  }

  function matchCityViaGeo(query) {
    var geo = getGeo();
    if (!query || !geo || typeof geo.findCityByName !== 'function') return null;
    var found = geo.findCityByName(String(query).trim());
    if (!found) return null;
    return {
      city: found.city || found.name || String(query).trim(),
      placeName: found.name || found.city || String(query).trim(),
      region: found.region || null,
      country: found.country || null,
      countryCode: found.countryCode || null,
      code: found.code || null,
      flag: found.flag || null,
      lat: typeof found.lat === 'number' ? found.lat : null,
      lng: typeof found.lng === 'number' ? found.lng : null
    };
  }

  function makeStep(level, title, status, summary, details) {
    return {
      level: level,
      title: title,
      status: status,
      summary: summary,
      details: details || {}
    };
  }

  function skippedStep(level, title, reason) {
    return makeStep(level, title, 'skipped', reason || 'Omitido porque un nivel anterior ya resolvió la ubicación.', {});
  }

  function buildQuickCandidates(context) {
    var seen = new Set();
    var out = [];
    var pushCity = function (item, sourceTag) {
      if (!item || !item.city) return;
      var key = normalizeText(item.city);
      if (!key || seen.has(key)) return;
      if (!isValidCoords(item.lat, item.lng)) return;
      seen.add(key);
      out.push({
        city: item.city,
        country: item.country || null,
        countryCode: item.countryCode || null,
        lat: item.lat,
        lng: item.lng,
        source: sourceTag
      });
    };

    var stops = Array.isArray(context.tripStops) ? context.tripStops : [];
    for (var i = 0; i < stops.length; i++) {
      var st = stops[i];
      pushCity({
        city: st.city || st.name,
        country: st.country,
        countryCode: st.countryCode,
        lat: st.lat,
        lng: st.lng
      }, 'trip_stop');
    }

    var located = Array.isArray(context.locatedPhotos) ? context.locatedPhotos : [];
    for (var j = 0; j < located.length; j++) {
      var lp = located[j];
      if (lp && lp.city && isValidCoords(lp.lat, lp.lng)) {
        pushCity(lp, 'trip_photo');
      }
    }

    var geo = getGeo();
    if (geo && Array.isArray(geo.CITIES)) {
      for (var c = 0; c < geo.CITIES.length && out.length < 18; c++) {
        var gc = geo.CITIES[c];
        pushCity({
          city: gc.city || gc.name,
          country: gc.country,
          countryCode: gc.countryCode,
          lat: gc.lat,
          lng: gc.lng
        }, 'geo_catalog');
      }
    }

    for (var d = 0; d < DEFAULT_QUICK_CITIES.length && out.length < 18; d++) {
      pushCity(DEFAULT_QUICK_CITIES[d], 'default');
    }

    return out;
  }

  function scanOcrTextForLocation(rawText) {
    var norm = normalizeText(rawText);
    if (!norm) return null;
    var geo = getGeo();

    // 1. Check unambiguous transit / landmark terms first with strict word boundaries
    for (var t = 0; t < TRANSIT_TERM_MAP.length; t++) {
      var entry = TRANSIT_TERM_MAP[t];
      if (hasWordBoundaryMatch(norm, entry.term)) {
        if (entry.city && isValidCoords(entry.lat, entry.lng)) {
          return {
            city: entry.city,
            placeName: entry.city,
            subPlace: entry.landmark || null,
            country: entry.country,
            countryCode: entry.countryCode,
            lat: entry.lat,
            lng: entry.lng,
            landmark: entry.landmark,
            matchedKeyword: entry.term,
            confidence: 0.78
          };
        }
      }
    }

    // 2. Scan ViajeGeo.CITIES with strict word boundaries & ambiguous-word guard
    if (geo && Array.isArray(geo.CITIES)) {
      for (var i = 0; i < geo.CITIES.length; i++) {
        var cityObj = geo.CITIES[i];
        var names = [cityObj.city || cityObj.name].concat(cityObj.aliases || []);
        for (var n = 0; n < names.length; n++) {
          var cand = normalizeText(names[n]);
          if (cand.length >= 4 && !AMBIGUOUS_OCR_TOKENS[cand] && hasWordBoundaryMatch(norm, cand)) {
            return {
              city: cityObj.city || cityObj.name,
              placeName: cityObj.name || cityObj.city,
              subPlace: null,
              region: cityObj.region || null,
              country: cityObj.country || null,
              countryCode: cityObj.countryCode || null,
              code: cityObj.code || null,
              flag: cityObj.flag || null,
              lat: cityObj.lat,
              lng: cityObj.lng,
              landmark: null,
              matchedKeyword: names[n],
              confidence: 0.76
            };
          }
        }
      }
    }

    // 3. Fallback default cities with strict word boundaries
    for (var d = 0; d < DEFAULT_QUICK_CITIES.length; d++) {
      var dc = DEFAULT_QUICK_CITIES[d];
      var dcNorm = normalizeText(dc.city);
      if (dcNorm.length >= 4 && !AMBIGUOUS_OCR_TOKENS[dcNorm] && hasWordBoundaryMatch(norm, dcNorm)) {
        return {
          city: dc.city,
          placeName: dc.city,
          subPlace: null,
          country: dc.country,
          countryCode: dc.countryCode,
          lat: dc.lat,
          lng: dc.lng,
          landmark: null,
          matchedKeyword: dc.city,
          confidence: 0.74
        };
      }
    }

    return null;
  }

  function stripBase64DataUrlPrefix(b64) {
    var s = String(b64 || '').trim();
    var idx = s.indexOf('base64,');
    if (s.indexOf('data:') === 0 && idx !== -1) {
      return s.slice(idx + 7);
    }
    return s;
  }

  function parseGeminiJsonSafe(text) {
    if (!text) return null;
    var trimmed = String(text).trim();
    try {
      return JSON.parse(trimmed);
    } catch (_err1) {
      var fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
      if (fenced && fenced[1]) {
        try {
          return JSON.parse(fenced[1].trim());
        } catch (_err2) {
          /* continue */
        }
      }
      var braceStart = trimmed.indexOf('{');
      var braceEnd = trimmed.lastIndexOf('}');
      if (braceStart !== -1 && braceEnd > braceStart) {
        try {
          return JSON.parse(trimmed.slice(braceStart, braceEnd + 1));
        } catch (_err3) {
          return null;
        }
      }
      return null;
    }
  }

  async function queryGeminiVision(aiThumbBase64, apiKey, fetchFn, timeoutMs) {
    var cleanBase64 = stripBase64DataUrlPrefix(aiThumbBase64);
    if (!cleanBase64 || !apiKey || typeof fetchFn !== 'function') {
      return {
        error: !apiKey
          ? 'Gemini API Key no configurada.'
          : (!cleanBase64 ? 'Miniatura no disponible para Visión IA.' : 'fetch no disponible para Visión IA.')
      };
    }

    var effectiveTimeoutMs =
      typeof timeoutMs === 'number' && isFinite(timeoutMs) && timeoutMs > 0
        ? timeoutMs
        : 20000;

    var geo = getGeo();
    var promptText =
      'Identify the geographic location shown in this travel photo (typically in Chile or Europe). ' +
      'Respond ONLY with a valid JSON object matching this exact schema: ' +
      '{"city": string|null, "country": string|null, "landmark": string|null, ' +
      '"lat": number|null, "lng": number|null, "confidence": number, "visualClues": string}. ' +
      'Use confidence between 0 and 1. If unsure, set uncertain fields to null and explain visualClues.';

    var payload = {
      contents: [
        {
          parts: [
            { text: promptText },
            {
              inline_data: {
                mime_type: 'image/jpeg',
                data: cleanBase64
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json'
      }
    };

    var models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    var lastError = null;

    for (var m = 0; m < models.length; m++) {
      var model = models[m];
      var url =
        'https://generativelanguage.googleapis.com/v1beta/models/' +
        model +
        ':generateContent?key=' +
        encodeURIComponent(apiKey);
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timeoutId = controller ? setTimeout(() => controller.abort(), effectiveTimeoutMs) : null;
      try {
        var fetchInit = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        };
        if (controller) {
          fetchInit.signal = controller.signal;
        }
        var res = await fetchFn(url, fetchInit);
        if (!res || !res.ok) {
          var errDetail = '';
          if (res && typeof res.json === 'function') {
            try {
              var errJson = await res.json();
              if (errJson && errJson.error && errJson.error.message) {
                errDetail = ': ' + errJson.error.message;
              }
            } catch (_jsonErr) {
              /* noop */
            }
          }
          var status = res ? res.status : 0;
          lastError = new Error('Gemini HTTP ' + (status || 'unknown') + ' on ' + model + errDetail);
          if (status === 400 || status === 401 || status === 403) {
            break;
          }
          continue;
        }
        var data = await res.json();
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
        var parts =
          data &&
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          Array.isArray(data.candidates[0].content.parts)
            ? data.candidates[0].content.parts
            : [];
        var candidateText = parts
          .map(function (p) { return p && typeof p.text === 'string' ? p.text : ''; })
          .filter(Boolean)
          .join('\n');
        var parsedRaw = parseGeminiJsonSafe(candidateText);
        var parsed = (parsedRaw && typeof parsedRaw === 'object' && !Array.isArray(parsedRaw)) ? parsedRaw : null;
        var parsedCity = parsed && typeof parsed.city === 'string' ? parsed.city.trim() : '';
        var parsedCountry = parsed && typeof parsed.country === 'string' ? parsed.country.trim() : '';
        var parsedLandmark = parsed && typeof parsed.landmark === 'string' ? parsed.landmark.trim() : '';
        var parsedVisualClues = parsed && typeof parsed.visualClues === 'string' ? parsed.visualClues.trim() : '';
        var rawLat = parsed && parsed.lat !== null && parsed.lat !== undefined && parsed.lat !== '' ? Number(parsed.lat) : null;
        var rawLng = parsed && parsed.lng !== null && parsed.lng !== undefined && parsed.lng !== '' ? Number(parsed.lng) : null;
        var coordsValid = hasValidCoords(rawLat, rawLng);

        if (parsed && (parsedCity || parsedLandmark || coordsValid)) {
          var lat = coordsValid ? rawLat : null;
          var lng = coordsValid ? rawLng : null;
          var geoMatch = parsedCity ? matchCityViaGeo(parsedCity) : null;

          if (!hasValidCoords(lat, lng) && geoMatch && hasValidCoords(geoMatch.lat, geoMatch.lng)) {
            lat = geoMatch.lat;
            lng = geoMatch.lng;
          }

          if (!hasValidCoords(lat, lng) && parsedCity && geo && typeof geo.searchCitiesOnline === 'function') {
            try {
              var queryStr = (parsedCity + (parsedCountry ? ' ' + parsedCountry : '')).trim();
              var onlineHits = await geo.searchCitiesOnline(queryStr, 1, fetchFn);
              var hit0 = Array.isArray(onlineHits) && onlineHits[0] ? onlineHits[0] : null;
              if (hit0 && hasValidCoords(Number(hit0.lat), Number(hit0.lng))) {
                lat = Number(hit0.lat);
                lng = Number(hit0.lng);
                geoMatch = Object.assign({}, hit0, {
                  city: hit0.city || hit0.name || parsedCity,
                  placeName: hit0.placeName || hit0.name || hit0.city || parsedCity
                });
              }
            } catch (onlineSearchErr) {
              warnDetector('searchCitiesOnline failed in queryGeminiVision', onlineSearchErr);
            }
          }

          if (!hasValidCoords(lat, lng)) {
            lat = null;
            lng = null;
          }

          var normVision = normalizePlaceFields({
            city: parsedCity || (geoMatch && geoMatch.city) || null,
            placeName: parsedCity || (geoMatch && (geoMatch.placeName || geoMatch.city)) || null,
            subPlace: parsedLandmark || null,
            region: (geoMatch && geoMatch.region) || null,
            country: parsedCountry || (geoMatch && geoMatch.country) || null,
            countryCode: (geoMatch && geoMatch.countryCode) || null,
            code: (geoMatch && geoMatch.code) || null,
            flag: (geoMatch && geoMatch.flag) || null
          }, lat, lng);

          var rawConf = (parsed.confidence !== null && parsed.confidence !== undefined && parsed.confidence !== '')
            ? Number(parsed.confidence)
            : NaN;
          var conf = Number.isFinite(rawConf) ? Math.max(0.1, Math.min(0.95, rawConf)) : 0.72;

          return {
            city: normVision.city,
            placeName: normVision.placeName,
            subPlace: normVision.subPlace || parsedLandmark || null,
            region: normVision.region,
            country: normVision.country,
            countryCode: normVision.countryCode,
            code: normVision.code,
            flag: normVision.flag,
            landmark: parsedLandmark || normVision.subPlace || null,
            lat: lat,
            lng: lng,
            confidence: conf,
            visualClues: parsedVisualClues,
            model: model,
            error: null
          };
        }
        lastError = new Error('Respuesta sin ubicación reconocible en ' + model);
      } catch (err) {
        if (err && err.name === 'AbortError') {
          lastError = new Error('Gemini timeout (' + effectiveTimeoutMs + 'ms) en ' + model);
        } else {
          lastError = err;
        }
      } finally {
        if (timeoutId !== null) {
          clearTimeout(timeoutId);
          timeoutId = null;
        }
      }
    }

    return {
      error: (lastError && lastError.message) ? lastError.message : 'Gemini Vision request failed'
    };
  }

  /**
   * 4-Level Cascading Location Detection System:
   * Nivel 1: Metadatos (EXIF GPS / XMP / Archivo) + suspiciousFutureClock check
   * Nivel 2A: Rangos de itinerario del usuario (ViajeEngine.matchItineraryRange)
   * Nivel 2B: Contexto Temporal (ViajeEngine.suggestLocationFromNeighbors <= 6h)
   * Nivel 3: Identificación Visual (Local similarity >= 0.89 within <= 48h, hardened OCR, Gemini Flash Vision)
   * Nivel 4: Último Recurso (Preguntar al usuario con candidatos rápidos)
   */
  async function detectLocationCascade(photo, context) {
    var ctx = context || {};
    var geo = getGeo();
    var engine = getEngine();
    var raw = getRaw();

    var locatedPhotos = Array.isArray(ctx.locatedPhotos) ? ctx.locatedPhotos : [];
    var fetchFn = ctx.fetchFn || root.fetch;
    var suspiciousFutureClock = Boolean(
      engine &&
      typeof engine.isSuspiciousFutureDate === 'function' &&
      photo &&
      photo.takenAt &&
      engine.isSuspiciousFutureDate(photo.takenAt)
    );

    var bestSuggestion = null;
    var bestLevel = 0;

    // -----------------------------------------------------------------------
    // Nivel 1 · Metadatos (EXIF / GPS / XMP / Archivo)
    // -----------------------------------------------------------------------
    var step1 = null;
    if (photo && isValidCoords(photo.lat, photo.lng)) {
      var nearest = findNearestNonAirportCity(geo, photo.lat, photo.lng);
      var nearCityObj = nearest && nearest.city && typeof nearest.city === 'object' ? nearest.city : nearest;
      var nearCityName = nearCityObj ? (nearCityObj.name || (typeof nearCityObj.city === 'string' ? nearCityObj.city : null)) : null;
      var norm1 = normalizePlaceFields({
        placeName: photo.placeName || photo.city || nearCityName || null,
        city: photo.city || photo.placeName || nearCityName || null,
        subPlace: photo.subPlace || null,
        region: photo.region || (nearCityObj && nearCityObj.region) || null,
        country: photo.country || (nearCityObj && nearCityObj.country) || null,
        countryCode: photo.countryCode || (nearCityObj && nearCityObj.countryCode) || null,
        code: photo.code || (nearCityObj && nearCityObj.code) || null,
        flag: photo.flag || (nearCityObj && nearCityObj.flag) || null
      }, photo.lat, photo.lng);

      var candidate1 = {
        lat: photo.lat,
        lng: photo.lng,
        city: norm1.city,
        placeName: norm1.placeName,
        subPlace: norm1.subPlace,
        region: norm1.region,
        country: norm1.country,
        countryCode: norm1.countryCode,
        code: norm1.code,
        flag: norm1.flag,
        confidence: 0.99,
        locationSource: 'exif',
        label: norm1.placeName
          ? (norm1.country ? norm1.placeName + ', ' + norm1.country : norm1.placeName)
          : 'Coordenadas EXIF GPS'
      };
      step1 = makeStep(
        1,
        'Nivel 1 · Metadatos (EXIF / GPS / XMP / Archivo)',
        'matched',
        'Ubicación exacta encontrada en EXIF GPS' + (norm1.placeName ? ' (' + norm1.placeName + ')' : '') + '.',
        {
          locationSource: 'exif',
          coords: { lat: photo.lat, lng: photo.lng },
          city: norm1.city,
          placeName: norm1.placeName,
          country: norm1.country,
          suspiciousFutureClock: suspiciousFutureClock
        }
      );
      return {
        resolved: true,
        needsConfirmation: false,
        level: 1,
        status: 'resolved',
        suspiciousFutureClock: suspiciousFutureClock,
        candidate: candidate1,
        trace: [
          step1,
          skippedStep(2, 'Nivel 2 · Contexto Temporal'),
          skippedStep(3, 'Nivel 3 · Identificación Visual'),
          skippedStep(4, 'Nivel 4 · Selección Manual')
        ]
      };
    }

    // Check XMP city/location
    var xmpCandidates = [photo && photo.xmpCity, photo && photo.xmpLocation, photo && photo.xmpCountry].filter(Boolean);
    var xmpMatch = null;
    for (var xi = 0; xi < xmpCandidates.length; xi++) {
      var xm = matchCityViaGeo(xmpCandidates[xi]);
      if (xm && isValidCoords(xm.lat, xm.lng)) {
        xmpMatch = xm;
        break;
      }
    }
    if (xmpMatch) {
      var normXmp = normalizePlaceFields(xmpMatch, xmpMatch.lat, xmpMatch.lng);
      var xmpCandidate = {
        lat: xmpMatch.lat,
        lng: xmpMatch.lng,
        city: normXmp.city,
        placeName: normXmp.placeName,
        subPlace: normXmp.subPlace,
        region: normXmp.region,
        country: normXmp.country,
        countryCode: normXmp.countryCode,
        code: normXmp.code,
        flag: normXmp.flag,
        confidence: 0.86,
        locationSource: 'xmp',
        label: normXmp.country ? normXmp.placeName + ', ' + normXmp.country : normXmp.placeName
      };
      step1 = makeStep(
        1,
        'Nivel 1 · Metadatos (EXIF / GPS / XMP / Archivo)',
        'matched',
        'Ciudad detectada en metadatos XMP/IPTC: ' + xmpCandidate.label + '.',
        {
          locationSource: 'xmp',
          city: normXmp.city,
          country: normXmp.country,
          suspiciousFutureClock: suspiciousFutureClock
        }
      );
      return {
        resolved: true,
        needsConfirmation: false,
        level: 1,
        status: 'resolved',
        suspiciousFutureClock: suspiciousFutureClock,
        candidate: xmpCandidate,
        trace: [
          step1,
          skippedStep(2, 'Nivel 2 · Contexto Temporal'),
          skippedStep(3, 'Nivel 3 · Identificación Visual'),
          skippedStep(4, 'Nivel 4 · Selección Manual')
        ]
      };
    }

    // Check filename hints via ViajeRaw.parseFilenameHints + ViajeGeo.findCityByName
    var hints = (photo && photo.filenameHints) ||
      (raw && typeof raw.parseFilenameHints === 'function' && photo && photo.fileName
        ? raw.parseFilenameHints(photo.fileName)
        : null);
    var fileMatch = null;
    var fileCityQuery = null;
    if (hints) {
      if (hints.city && typeof hints.city === 'object' && isValidCoords(hints.city.lat, hints.city.lng)) {
        fileMatch = {
          city: hints.city.name || hints.placeName || hints.cityHint,
          placeName: hints.city.name || hints.placeName || hints.cityHint,
          region: hints.city.region || null,
          country: hints.city.country || null,
          countryCode: hints.city.countryCode || null,
          code: hints.city.code || null,
          flag: hints.city.flag || null,
          lat: hints.city.lat,
          lng: hints.city.lng
        };
        fileCityQuery = hints.cityHint || hints.placeName || fileMatch.city;
      } else {
        fileCityQuery = hints.cityHint || hints.placeName || (typeof hints.city === 'string' ? hints.city : null) || hints.location || hints.place;
        fileMatch = fileCityQuery ? matchCityViaGeo(fileCityQuery) : null;
      }
    }

    if (fileMatch && isValidCoords(fileMatch.lat, fileMatch.lng)) {
      var normFile = normalizePlaceFields(fileMatch, fileMatch.lat, fileMatch.lng);
      bestSuggestion = {
        lat: fileMatch.lat,
        lng: fileMatch.lng,
        city: normFile.city,
        placeName: normFile.placeName,
        subPlace: normFile.subPlace,
        region: normFile.region,
        country: normFile.country,
        countryCode: normFile.countryCode,
        code: normFile.code,
        flag: normFile.flag,
        confidence: 0.86,
        locationSource: 'filename',
        label: normFile.country ? normFile.placeName + ', ' + normFile.country : normFile.placeName
      };
      bestLevel = 1;
      step1 = makeStep(
        1,
        'Nivel 1 · Metadatos (EXIF / GPS / XMP / Archivo)',
        'suggested',
        'Posible ciudad detectada en el nombre de archivo: ' + bestSuggestion.label + '.',
        {
          locationSource: 'filename',
          matchedText: fileCityQuery,
          suspiciousFutureClock: suspiciousFutureClock
        }
      );
    } else {
      step1 = makeStep(
        1,
        'Nivel 1 · Metadatos (EXIF / GPS / XMP / Archivo)',
        'missed',
        suspiciousFutureClock
          ? 'Sin GPS ni ciudad en archivo. Alerta: fecha futura sospechosa en el reloj de cámara.'
          : 'Sin coordenadas GPS, XMP ni ciudad reconocible en el nombre del archivo.',
        {
          suspiciousFutureClock: suspiciousFutureClock
        }
      );
    }

    // -----------------------------------------------------------------------
    // Nivel 2A · Rango de itinerario & Nivel 2B · Contexto Temporal
    // -----------------------------------------------------------------------
    var step2 = null;
    var rangeMatch = null;
    if (
      Array.isArray(ctx.itineraryRanges) &&
      ctx.itineraryRanges.length > 0 &&
      engine &&
      typeof engine.matchItineraryRange === 'function' &&
      photo &&
      (photo.takenAt || photo.rawTakenAt) &&
      (!suspiciousFutureClock || Boolean(photo.timeShiftMs))
    ) {
      try {
        rangeMatch = engine.matchItineraryRange(photo.takenAt || photo.rawTakenAt, ctx.itineraryRanges);
      } catch (rangeErr) {
        warnDetector('matchItineraryRange failed', rangeErr);
        rangeMatch = null;
      }
    }

    if (rangeMatch) {
      var rLat = rangeMatch.lat !== null && rangeMatch.lat !== undefined ? Number(rangeMatch.lat) : null;
      var rLng = rangeMatch.lng !== null && rangeMatch.lng !== undefined ? Number(rangeMatch.lng) : null;
      if (!isValidCoords(rLat, rLng) && (rangeMatch.city || rangeMatch.placeName)) {
        var rCityGeo = matchCityViaGeo(rangeMatch.city || rangeMatch.placeName);
        if (rCityGeo && isValidCoords(rCityGeo.lat, rCityGeo.lng)) {
          rLat = rCityGeo.lat;
          rLng = rCityGeo.lng;
        }
      }
      if (isValidCoords(rLat, rLng)) {
        var norm2A = normalizePlaceFields(rangeMatch, rLat, rLng);
        var candidate2A = {
          lat: rLat,
          lng: rLng,
          city: norm2A.city,
          placeName: norm2A.placeName,
          subPlace: norm2A.subPlace,
          region: norm2A.region,
          country: norm2A.country,
          countryCode: norm2A.countryCode,
          code: norm2A.code,
          flag: norm2A.flag,
          confidence: 0.96,
          locationSource: 'itinerary_range',
          rangeId: rangeMatch.rangeId || rangeMatch.id || null,
          parentRangeId: rangeMatch.parentRangeId || null,
          reasoning: rangeMatch.reasoning || ('Coincide con rango de itinerario' + (norm2A.placeName ? ' (' + norm2A.placeName + ')' : '') + '.'),
          label: norm2A.placeName
            ? (norm2A.country ? norm2A.placeName + ', ' + norm2A.country : norm2A.placeName)
            : 'Rango de itinerario'
        };
        var step2A = makeStep(
          2,
          'Nivel 2A · Rango de itinerario',
          'matched',
          candidate2A.reasoning,
          {
            locationSource: 'itinerary_range',
            rangeId: candidate2A.rangeId,
            city: candidate2A.city,
            country: candidate2A.country,
            confidence: 0.96
          }
        );
        return {
          resolved: true,
          needsConfirmation: false,
          level: 2,
          status: 'resolved',
          suspiciousFutureClock: suspiciousFutureClock,
          candidate: candidate2A,
          trace: [
            step1,
            step2A,
            skippedStep(3, 'Nivel 3 · Identificación Visual'),
            skippedStep(4, 'Nivel 4 · Selección Manual')
          ]
        };
      }
    }

    var temporalResult = null;
    if (engine && typeof engine.suggestLocationFromNeighbors === 'function' && photo && photo.takenAt) {
      try {
        temporalResult = engine.suggestLocationFromNeighbors(photo, locatedPhotos, { maxHours: 6 });
      } catch (tempErr) {
        warnDetector('suggestLocationFromNeighbors failed', tempErr);
        temporalResult = null;
      }
    }

    if (temporalResult && isValidCoords(temporalResult.lat, temporalResult.lng)) {
      var deltaMinutes = typeof temporalResult.deltaMinutes === 'number'
        ? Math.abs(temporalResult.deltaMinutes)
        : (typeof temporalResult.deltaHours === 'number' ? Math.abs(temporalResult.deltaHours) * 60 : 999);
      var norm2B = normalizePlaceFields(temporalResult, temporalResult.lat, temporalResult.lng);
      var tempCity = norm2B.placeName || norm2B.city || null;
      var hasUnreliableFileDate = Boolean(
        photo && (photo.dateSource === 'file_modified' || photo.dateSource === 'import_time')
      );
      var fileDateNote = hasUnreliableFileDate
        ? (photo.dateSource === 'import_time'
            ? 'La fecha proviene del momento de importación y no del EXIF; requiere confirmación.'
            : 'La fecha proviene del archivo y no del EXIF; requiere confirmación.')
        : null;

      if (deltaMinutes <= 180 && !hasUnreliableFileDate) {
        var conf2 = Math.max(0.85, Math.min(0.92, Number((0.92 - (deltaMinutes / 180) * 0.07).toFixed(3))));
        var candidate2 = {
          lat: temporalResult.lat,
          lng: temporalResult.lng,
          city: norm2B.city || tempCity,
          placeName: tempCity,
          subPlace: norm2B.subPlace || null,
          region: norm2B.region || null,
          country: norm2B.country || null,
          countryCode: norm2B.countryCode || null,
          code: norm2B.code || null,
          flag: norm2B.flag || null,
          confidence: conf2,
          locationSource: 'temporal',
          deltaMinutes: Math.round(deltaMinutes),
          neighborId: temporalResult.sourcePhotoId || temporalResult.neighborId || temporalResult.photoId || null,
          reasoning: temporalResult.reasoning || null,
          label: tempCity
            ? (norm2B.country ? tempCity + ', ' + norm2B.country : tempCity)
            : 'Vecina temporal (' + Math.round(deltaMinutes) + ' min)'
        };
        step2 = makeStep(
          2,
          'Nivel 2 · Contexto Temporal',
          'matched',
          temporalResult.reasoning || ('Foto georreferenciada tomada a ' + Math.round(deltaMinutes) + ' min de distancia temporal.'),
          {
            deltaMinutes: Math.round(deltaMinutes),
            confidence: conf2,
            neighborId: candidate2.neighborId
          }
        );
        return {
          resolved: true,
          needsConfirmation: false,
          level: 2,
          status: 'resolved',
          suspiciousFutureClock: suspiciousFutureClock,
          candidate: candidate2,
          trace: [
            step1,
            step2,
            skippedStep(3, 'Nivel 3 · Identificación Visual'),
            skippedStep(4, 'Nivel 4 · Selección Manual')
          ]
        };
      }

      if (deltaMinutes <= 360) {
        var sugConf2 = typeof temporalResult.confidence === 'number'
          ? Math.max(0.68, Math.min(0.84, temporalResult.confidence))
          : 0.78;
        var sugReasoning = hasUnreliableFileDate
          ? ((temporalResult.reasoning ? temporalResult.reasoning + ' ' : '') + fileDateNote)
          : (temporalResult.reasoning || null);
        var temporalSuggestion = {
          lat: temporalResult.lat,
          lng: temporalResult.lng,
          city: norm2B.city || tempCity,
          placeName: tempCity,
          subPlace: norm2B.subPlace || null,
          region: norm2B.region || null,
          country: norm2B.country || null,
          countryCode: norm2B.countryCode || null,
          code: norm2B.code || null,
          flag: norm2B.flag || null,
          confidence: sugConf2,
          locationSource: 'temporal',
          deltaMinutes: Math.round(deltaMinutes),
          neighborId: temporalResult.sourcePhotoId || temporalResult.neighborId || temporalResult.photoId || null,
          reasoning: sugReasoning,
          label: tempCity
            ? (norm2B.country ? tempCity + ', ' + norm2B.country : tempCity)
            : 'Vecina temporal (' + Math.round(deltaMinutes) + ' min)'
        };
        if (!bestSuggestion || temporalSuggestion.confidence > bestSuggestion.confidence) {
          bestSuggestion = temporalSuggestion;
          bestLevel = 2;
        }
        var step2Msg = hasUnreliableFileDate
          ? ('Foto vecina encontrada a ' + Math.round(deltaMinutes) + ' min, pero ' + fileDateNote)
          : (temporalResult.reasoning || ('Foto vecina encontrada a ' + Math.round(deltaMinutes) + ' min (requiere confirmación rápida).'));
        step2 = makeStep(
          2,
          'Nivel 2 · Contexto Temporal',
          'suggested',
          step2Msg,
          {
            deltaMinutes: Math.round(deltaMinutes),
            confidence: sugConf2,
            neighborId: temporalSuggestion.neighborId,
            dateSource: photo && photo.dateSource ? photo.dateSource : undefined
          }
        );
      } else {
        step2 = makeStep(
          2,
          'Nivel 2 · Contexto Temporal',
          'missed',
          'Sin fotos georreferenciadas dentro de ±6 horas.',
          { deltaMinutes: Math.round(deltaMinutes) }
        );
      }
    } else {
      step2 = makeStep(
        2,
        'Nivel 2 · Contexto Temporal',
        'missed',
        'Sin vecinas temporales georreferenciadas dentro de ±6 horas.',
        {}
      );
    }

    // -----------------------------------------------------------------------
    // Nivel 3 · Identificación Visual en Base a la Imagen (Híbrido)
    // -----------------------------------------------------------------------
    var step3 = null;
    var visualSuggestions = [];
    var level3Details = {
      localSimilarity: null,
      ocr: null,
      visionAI: null
    };

    // 3A. Local Visual Similarity (threshold >= 0.89 & within 48h when both timestamps valid)
    var sig = (photo && photo.visualSignature) || (ctx.visualData && ctx.visualData.visualSignature) || null;
    var simThreshold = typeof ctx.visualSimilarityThreshold === 'number' ? ctx.visualSimilarityThreshold : 0.89;
    var maxSimHours = typeof ctx.visualSimilarityMaxHours === 'number' ? ctx.visualSimilarityMaxHours : 48;
    var maxSimMs = maxSimHours * 3600 * 1000;
    var photoTimeMs = parsePhotoTimeMs(photo);

    if (Array.isArray(sig) && sig.length === 16) {
      var topSim = 0;
      var topPhoto = null;
      for (var li = 0; li < locatedPhotos.length; li++) {
        var lp = locatedPhotos[li];
        if (!lp || !Array.isArray(lp.visualSignature) || lp.visualSignature.length !== 16) continue;
        if (!isValidCoords(lp.lat, lp.lng)) continue;
        var lpTimeMs = parsePhotoTimeMs(lp);
        if (Number.isFinite(photoTimeMs) && Number.isFinite(lpTimeMs)) {
          if (Math.abs(photoTimeMs - lpTimeMs) > maxSimMs) continue;
        }
        var sim = cosineSimilarityLocal(sig, lp.visualSignature);
        if (sim > topSim) {
          topSim = sim;
          topPhoto = lp;
        }
      }
      level3Details.localSimilarity = {
        topSimilarity: Number(topSim.toFixed(4)),
        matchedPhotoId: topPhoto ? topPhoto.id : null,
        threshold: simThreshold,
        maxHours: maxSimHours
      };
      if (topSim >= simThreshold && topPhoto) {
        var norm3A = normalizePlaceFields(topPhoto, topPhoto.lat, topPhoto.lng);
        visualSuggestions.push({
          lat: topPhoto.lat,
          lng: topPhoto.lng,
          city: norm3A.city,
          placeName: norm3A.placeName,
          subPlace: norm3A.subPlace,
          region: norm3A.region,
          country: norm3A.country,
          countryCode: norm3A.countryCode,
          code: norm3A.code,
          flag: norm3A.flag,
          confidence: Number(Math.min(0.84, topSim).toFixed(3)),
          locationSource: 'visual_similarity',
          matchedPhotoId: topPhoto.id,
          similarity: Number(topSim.toFixed(3)),
          label: norm3A.placeName
            ? (norm3A.country ? norm3A.placeName + ', ' + norm3A.country : norm3A.placeName)
            : 'Similitud visual (' + Math.round(topSim * 100) + '%)'
        });
      }
    }

    // 3B. Optional Client-Side OCR (spa+eng+ita+fra)
    var ocrImage = (ctx.visualData && (ctx.visualData.fullBlob || ctx.visualData.thumbBlob)) ||
      (ctx.aiThumbBase64 ? (String(ctx.aiThumbBase64).indexOf('data:') === 0 ? ctx.aiThumbBase64 : 'data:image/jpeg;base64,' + ctx.aiThumbBase64) : null);

    if (ctx.enableOcr && ocrImage) {
      try {
        var tess = root.Tesseract || await loadTesseract();
        var ocrRes = await tess.recognize(ocrImage, 'spa+eng+ita+fra');
        var ocrText = ocrRes && ocrRes.data ? ocrRes.data.text : '';
        var ocrHit = scanOcrTextForLocation(ocrText);
        level3Details.ocr = {
          ran: true,
          textSnippet: String(ocrText || '').slice(0, 140),
          match: ocrHit
        };
        if (ocrHit) {
          var norm3B = normalizePlaceFields(ocrHit, ocrHit.lat, ocrHit.lng);
          visualSuggestions.push({
            lat: ocrHit.lat,
            lng: ocrHit.lng,
            city: norm3B.city,
            placeName: norm3B.placeName,
            subPlace: norm3B.subPlace || ocrHit.landmark || null,
            region: norm3B.region,
            country: norm3B.country,
            countryCode: norm3B.countryCode,
            code: norm3B.code,
            flag: norm3B.flag,
            landmark: ocrHit.landmark,
            matchedKeyword: ocrHit.matchedKeyword,
            confidence: ocrHit.confidence,
            locationSource: 'ocr',
            label: ocrHit.landmark
              ? ocrHit.landmark + (norm3B.city ? ' (' + norm3B.city + ')' : '')
              : (norm3B.placeName ? norm3B.placeName + (norm3B.country ? ', ' + norm3B.country : '') : ocrHit.matchedKeyword)
          });
        }
      } catch (ocrErr) {
        level3Details.ocr = { ran: false, error: ocrErr ? ocrErr.message : 'OCR error' };
      }
    }

    // 3C. Optional Gemini Flash Vision API
    var effectiveGeminiKey = String(ctx.geminiApiKey || getStoredGeminiKey() || '').trim();
    var aiThumb = ctx.aiThumbBase64 || (ctx.visualData && ctx.visualData.aiThumbBase64) || null;
    if (ctx.enableVisionAI) {
      if (!effectiveGeminiKey || !aiThumb) {
        level3Details.visionAI = {
          error: !effectiveGeminiKey
            ? 'Gemini API Key no configurada.'
            : 'Miniatura de imagen no disponible para Visión IA.'
        };
      } else {
        var aiRes = await queryGeminiVision(aiThumb, effectiveGeminiKey, fetchFn);
        if (!aiRes) {
          level3Details.visionAI = { error: 'Respuesta vacía de Gemini Vision.' };
        } else {
          level3Details.visionAI = Object.assign({}, aiRes, { error: aiRes.error || null });
        }
        if (aiRes && !aiRes.error && (aiRes.city || aiRes.landmark || isValidCoords(aiRes.lat, aiRes.lng))) {
          var norm3C = normalizePlaceFields(aiRes, aiRes.lat, aiRes.lng);
          var visionCand = {
            lat: hasValidCoords(aiRes.lat, aiRes.lng) ? aiRes.lat : null,
            lng: hasValidCoords(aiRes.lat, aiRes.lng) ? aiRes.lng : null,
            city: norm3C.city,
            placeName: norm3C.placeName,
            subPlace: norm3C.subPlace || aiRes.landmark || null,
            region: norm3C.region,
            country: norm3C.country,
            countryCode: norm3C.countryCode,
            code: norm3C.code,
            flag: norm3C.flag,
            landmark: aiRes.landmark,
            visualClues: aiRes.visualClues,
            confidence: aiRes.confidence,
            locationSource: 'vision_ai',
            model: aiRes.model,
            editable: true,
            label: aiRes.landmark
              ? aiRes.landmark + (norm3C.city ? ' · ' + norm3C.city : '')
              : (norm3C.placeName ? norm3C.placeName + (norm3C.country ? ', ' + norm3C.country : '') : 'Sugerencia Gemini Vision')
          };
          visualSuggestions.push(visionCand);
        }
      }
    }

    if (visualSuggestions.length > 0) {
      // Highest confidence wins; tie-breaker vision_ai > ocr > visual_similarity
      var sourceWeight = { vision_ai: 3, ocr: 2, visual_similarity: 1 };
      visualSuggestions.sort(function (a, b) {
        var diff = (b.confidence || 0) - (a.confidence || 0);
        if (Math.abs(diff) > 0.02) return diff;
        return (sourceWeight[b.locationSource] || 0) - (sourceWeight[a.locationSource] || 0);
      });
      var topVisual = visualSuggestions[0];
      var canOverrideBest = false;
      if (!bestSuggestion) {
        canOverrideBest = true;
      } else if (topVisual.locationSource === 'vision_ai') {
        canOverrideBest = topVisual.confidence >= 0.55 && topVisual.confidence >= bestSuggestion.confidence;
      } else {
        canOverrideBest = topVisual.confidence > bestSuggestion.confidence;
      }
      if (canOverrideBest) {
        bestSuggestion = topVisual;
        bestLevel = 3;
      }
      step3 = makeStep(
        3,
        'Nivel 3 · Identificación Visual (Híbrido)',
        'suggested',
        'Coincidencia visual (' + topVisual.locationSource + '): ' + topVisual.label + '.',
        level3Details
      );
    } else {
      var ranAnyVisual = Boolean(
        (Array.isArray(sig) && locatedPhotos.length > 0) ||
        (ctx.enableOcr && ocrImage) ||
        (ctx.enableVisionAI && effectiveGeminiKey && aiThumb)
      );
      step3 = makeStep(
        3,
        'Nivel 3 · Identificación Visual (Híbrido)',
        ranAnyVisual ? 'missed' : 'skipped',
        ranAnyVisual
          ? 'No hubo coincidencias visuales suficientemente confiables.'
          : 'Análisis visual avanzado no activado o sin firma/miniatura disponible.',
        level3Details
      );
    }

    var quickCandidates = buildQuickCandidates(ctx);

    if (bestSuggestion) {
      var step4Skipped = makeStep(
        4,
        'Nivel 4 · Selección Manual',
        'skipped',
        'Pendiente confirmación de sugerencia (Nivel ' + bestLevel + '), con ciudades rápidas disponibles.',
        { quickCandidates: quickCandidates }
      );
      return {
        resolved: false,
        needsConfirmation: true,
        level: bestLevel,
        status: 'suggested',
        suspiciousFutureClock: suspiciousFutureClock,
        candidate: bestSuggestion,
        quickCandidates: quickCandidates,
        trace: [step1, step2, step3, step4Skipped]
      };
    }

    // -----------------------------------------------------------------------
    // Nivel 4 · Último Recurso (Preguntar al Usuario)
    // -----------------------------------------------------------------------
    var step4Ask = makeStep(
      4,
      'Nivel 4 · Selección Manual',
      'ask',
      'No se pudo inferir ubicación automática; elige una parada o ciudad en el mapa.',
      { quickCandidates: quickCandidates }
    );

    return {
      resolved: false,
      needsConfirmation: true,
      level: 4,
      status: 'ask_user',
      suspiciousFutureClock: suspiciousFutureClock,
      candidate: null,
      quickCandidates: quickCandidates,
      trace: [step1, step2, step3, step4Ask]
    };
  }

  var api = {
    detectLocationCascade: detectLocationCascade,
    scanOcrTextForLocation: scanOcrTextForLocation,
    getStoredGeminiKey: getStoredGeminiKey,
    setStoredGeminiKey: setStoredGeminiKey
  };

  root.ViajeDetector = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

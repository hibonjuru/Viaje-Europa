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
    { term: 'sortida', city: 'Barcelona', country: 'España', countryCode: 'ES', lat: 41.3874, lng: 2.1686, landmark: 'Señalética Metro/Estación (Sortida)' },
    { term: 'terminal sur', city: 'Santiago', country: 'Chile', countryCode: 'CL', lat: -33.4551, lng: -70.6921, landmark: 'Terminal Sur de Buses' },
    { term: 'barajas', city: 'Madrid', country: 'España', countryCode: 'ES', lat: 40.4983, lng: -3.5676, landmark: 'Aeropuerto Adolfo Suárez Madrid-Barajas' },
    { term: 'aeropuerto', city: null, country: null, countryCode: null, lat: null, lng: null, landmark: 'Aeropuerto' },
    { term: 'gare', city: 'París', country: 'Francia', countryCode: 'FR', lat: 48.8566, lng: 2.3522, landmark: 'Estación ferroviaria (Gare)' },
    { term: 'piazza', city: 'Roma', country: 'Italia', countryCode: 'IT', lat: 41.9028, lng: 12.4964, landmark: 'Piazza italiana' }
  ];

  var DEFAULT_QUICK_CITIES = [
    { city: 'Santiago', country: 'Chile', countryCode: 'CL', lat: -33.4489, lng: -70.6693 },
    { city: 'Madrid', country: 'España', countryCode: 'ES', lat: 40.4168, lng: -3.7038 },
    { city: 'Barcelona', country: 'España', countryCode: 'ES', lat: 41.3874, lng: 2.1686 },
    { city: 'París', country: 'Francia', countryCode: 'FR', lat: 48.8566, lng: 2.3522 },
    { city: 'Roma', country: 'Italia', countryCode: 'IT', lat: 41.9028, lng: 12.4964 },
    { city: 'Londres', country: 'Reino Unido', countryCode: 'GB', lat: 51.5074, lng: -0.1278 },
    { city: 'Ámsterdam', country: 'Países Bajos', countryCode: 'NL', lat: 52.3676, lng: 4.9041 },
    { term: 'Lisboa', city: 'Lisboa', country: 'Portugal', countryCode: 'PT', lat: 38.7223, lng: -9.1393 },
    { city: 'Berlín', country: 'Alemania', countryCode: 'DE', lat: 52.52, lng: 13.405 },
    { city: 'Praga', country: 'República Checa', countryCode: 'CZ', lat: 50.0755, lng: 14.4378 },
    { city: 'Viena', country: 'Austria', countryCode: 'AT', lat: 48.2082, lng: 16.3738 },
    { city: 'Zúrich', country: 'Suiza', countryCode: 'CH', lat: 47.3769, lng: 8.5417 }
  ];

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
    } catch (_err) {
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
    } catch (_err) {
      return false;
    }
  }

  function isValidCoords(lat, lng) {
    if (typeof lat !== 'number' || typeof lng !== 'number') return false;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
    if (Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6) return false;
    var geo = getGeo();
    if (geo && typeof geo.isValidCoords === 'function') {
      return geo.isValidCoords(lat, lng);
    }
    return true;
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
      script.onload = function () {
        if (root.Tesseract && typeof root.Tesseract.recognize === 'function') {
          resolve(root.Tesseract);
        } else {
          tesseractLoaderPromise = null;
          reject(new Error('Tesseract loaded but global API is missing.'));
        }
      };
      script.onerror = function () {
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

  function matchCityViaGeo(query) {
    var geo = getGeo();
    if (!query || !geo || typeof geo.findCityByName !== 'function') return null;
    var found = geo.findCityByName(String(query).trim());
    if (!found) return null;
    return {
      city: found.city || found.name || String(query).trim(),
      country: found.country || null,
      countryCode: found.countryCode || null,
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

    // 1. Check transit / landmark terms first
    for (var t = 0; t < TRANSIT_TERM_MAP.length; t++) {
      var entry = TRANSIT_TERM_MAP[t];
      if (norm.indexOf(entry.term) !== -1) {
        if (entry.city && isValidCoords(entry.lat, entry.lng)) {
          return {
            city: entry.city,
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

    // 2. Scan ViajeGeo.CITIES
    if (geo && Array.isArray(geo.CITIES)) {
      for (var i = 0; i < geo.CITIES.length; i++) {
        var cityObj = geo.CITIES[i];
        var names = [cityObj.city || cityObj.name].concat(cityObj.aliases || []);
        for (var n = 0; n < names.length; n++) {
          var cand = normalizeText(names[n]);
          if (cand.length >= 4 && norm.indexOf(cand) !== -1) {
            return {
              city: cityObj.city || cityObj.name,
              country: cityObj.country || null,
              countryCode: cityObj.countryCode || null,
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

    // 3. Fallback default cities
    for (var d = 0; d < DEFAULT_QUICK_CITIES.length; d++) {
      var dc = DEFAULT_QUICK_CITIES[d];
      var dcNorm = normalizeText(dc.city);
      if (dcNorm.length >= 4 && norm.indexOf(dcNorm) !== -1) {
        return {
          city: dc.city,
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

  async function queryGeminiVision(aiThumbBase64, apiKey, fetchFn) {
    var cleanBase64 = stripBase64DataUrlPrefix(aiThumbBase64);
    if (!cleanBase64 || !apiKey || typeof fetchFn !== 'function') {
      return null;
    }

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
      try {
        var res = await fetchFn(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res || !res.ok) {
          lastError = new Error('Gemini HTTP ' + (res ? res.status : 'unknown') + ' on ' + model);
          continue;
        }
        var data = await res.json();
        var candidateText =
          data &&
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts &&
          data.candidates[0].content.parts[0] &&
          data.candidates[0].content.parts[0].text;
        var parsed = parseGeminiJsonSafe(candidateText);
        if (parsed && (parsed.city || parsed.landmark || isValidCoords(Number(parsed.lat), Number(parsed.lng)))) {
          var lat = parsed.lat !== null && parsed.lat !== undefined ? Number(parsed.lat) : null;
          var lng = parsed.lng !== null && parsed.lng !== undefined ? Number(parsed.lng) : null;
          if (!isValidCoords(lat, lng) && parsed.city) {
            var geoMatch = matchCityViaGeo(parsed.city);
            if (geoMatch) {
              lat = geoMatch.lat;
              lng = geoMatch.lng;
            } else {
              lat = null;
              lng = null;
            }
          }
          return {
            city: parsed.city || null,
            country: parsed.country || null,
            landmark: parsed.landmark || null,
            lat: lat,
            lng: lng,
            confidence: Math.max(0.1, Math.min(0.95, Number(parsed.confidence) || 0.72)),
            visualClues: parsed.visualClues || '',
            model: model
          };
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (lastError) {
      return { error: lastError.message || 'Gemini Vision request failed' };
    }
    return null;
  }

  /**
   * 4-Level Cascading Location Detection System:
   * Nivel 1: Metadatos (EXIF GPS / XMP / Archivo) + suspiciousFutureClock check
   * Nivel 2: Contexto Temporal (ViajeEngine.suggestLocationFromNeighbors <= 6h)
   * Nivel 3: Identificación Visual (Local similarity >= 0.82, optional OCR, optional Gemini Flash Vision)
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
      var nearest = (geo && typeof geo.findNearestCity === 'function')
        ? geo.findNearestCity(photo.lat, photo.lng)
        : null;
      var nearCityObj = nearest && nearest.city && typeof nearest.city === 'object' ? nearest.city : nearest;
      var nearCityName = nearCityObj ? (nearCityObj.name || (typeof nearCityObj.city === 'string' ? nearCityObj.city : null)) : null;
      var city1 = photo.city || photo.placeName || nearCityName || null;
      var country1 = photo.country || (nearCityObj && nearCityObj.country) || null;
      var countryCode1 = photo.countryCode || (nearCityObj && nearCityObj.countryCode) || null;
      var candidate1 = {
        lat: photo.lat,
        lng: photo.lng,
        city: city1,
        placeName: city1,
        country: country1,
        countryCode: countryCode1,
        confidence: 0.99,
        locationSource: 'exif',
        label: city1 ? (country1 ? city1 + ', ' + country1 : city1) : 'Coordenadas EXIF GPS'
      };
      step1 = makeStep(
        1,
        'Nivel 1 · Metadatos (EXIF / GPS / XMP / Archivo)',
        'matched',
        'Ubicación exacta encontrada en EXIF GPS' + (city1 ? ' (' + city1 + ')' : '') + '.',
        {
          locationSource: 'exif',
          coords: { lat: photo.lat, lng: photo.lng },
          city: city1,
          country: country1,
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
      var xmpCandidate = {
        lat: xmpMatch.lat,
        lng: xmpMatch.lng,
        city: xmpMatch.city,
        placeName: xmpMatch.city,
        country: xmpMatch.country,
        countryCode: xmpMatch.countryCode,
        confidence: 0.86,
        locationSource: 'xmp',
        label: xmpMatch.country ? xmpMatch.city + ', ' + xmpMatch.country : xmpMatch.city
      };
      step1 = makeStep(
        1,
        'Nivel 1 · Metadatos (EXIF / GPS / XMP / Archivo)',
        'matched',
        'Ciudad detectada en metadatos XMP/IPTC: ' + xmpCandidate.label + '.',
        {
          locationSource: 'xmp',
          city: xmpMatch.city,
          country: xmpMatch.country,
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
          country: hints.city.country || null,
          countryCode: hints.city.countryCode || null,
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
      bestSuggestion = {
        lat: fileMatch.lat,
        lng: fileMatch.lng,
        city: fileMatch.city,
        placeName: fileMatch.city,
        country: fileMatch.country,
        countryCode: fileMatch.countryCode,
        confidence: 0.86,
        locationSource: 'filename',
        label: fileMatch.country ? fileMatch.city + ', ' + fileMatch.country : fileMatch.city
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
    // Nivel 2 · Contexto Temporal
    // -----------------------------------------------------------------------
    var step2 = null;
    var temporalResult = null;
    if (engine && typeof engine.suggestLocationFromNeighbors === 'function' && photo && photo.takenAt) {
      try {
        temporalResult = engine.suggestLocationFromNeighbors(photo, locatedPhotos, { maxHours: 6 });
      } catch (_tempErr) {
        temporalResult = null;
      }
    }

    if (temporalResult && isValidCoords(temporalResult.lat, temporalResult.lng)) {
      var deltaMinutes = typeof temporalResult.deltaMinutes === 'number'
        ? Math.abs(temporalResult.deltaMinutes)
        : (typeof temporalResult.deltaHours === 'number' ? Math.abs(temporalResult.deltaHours) * 60 : 999);
      var tempCity = temporalResult.placeName || temporalResult.city || null;

      if (deltaMinutes <= 180) {
        var conf2 = Math.max(0.85, Math.min(0.92, Number((0.92 - (deltaMinutes / 180) * 0.07).toFixed(3))));
        var candidate2 = {
          lat: temporalResult.lat,
          lng: temporalResult.lng,
          city: tempCity,
          placeName: tempCity,
          region: temporalResult.region || null,
          country: temporalResult.country || null,
          countryCode: temporalResult.countryCode || null,
          code: temporalResult.code || null,
          flag: temporalResult.flag || null,
          confidence: conf2,
          locationSource: 'temporal',
          deltaMinutes: Math.round(deltaMinutes),
          neighborId: temporalResult.sourcePhotoId || temporalResult.neighborId || temporalResult.photoId || null,
          reasoning: temporalResult.reasoning || null,
          label: tempCity
            ? (temporalResult.country ? tempCity + ', ' + temporalResult.country : tempCity)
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
        var temporalSuggestion = {
          lat: temporalResult.lat,
          lng: temporalResult.lng,
          city: tempCity,
          placeName: tempCity,
          region: temporalResult.region || null,
          country: temporalResult.country || null,
          countryCode: temporalResult.countryCode || null,
          code: temporalResult.code || null,
          flag: temporalResult.flag || null,
          confidence: sugConf2,
          locationSource: 'temporal',
          deltaMinutes: Math.round(deltaMinutes),
          neighborId: temporalResult.sourcePhotoId || temporalResult.neighborId || temporalResult.photoId || null,
          reasoning: temporalResult.reasoning || null,
          label: tempCity
            ? (temporalResult.country ? tempCity + ', ' + temporalResult.country : tempCity)
            : 'Vecina temporal (' + Math.round(deltaMinutes) + ' min)'
        };
        if (!bestSuggestion || temporalSuggestion.confidence > bestSuggestion.confidence) {
          bestSuggestion = temporalSuggestion;
          bestLevel = 2;
        }
        step2 = makeStep(
          2,
          'Nivel 2 · Contexto Temporal',
          'suggested',
          temporalResult.reasoning || ('Foto vecina encontrada a ' + Math.round(deltaMinutes) + ' min (requiere confirmación rápida).'),
          {
            deltaMinutes: Math.round(deltaMinutes),
            confidence: sugConf2,
            neighborId: temporalSuggestion.neighborId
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

    // 3A. Local Visual Similarity
    var sig = (photo && photo.visualSignature) || (ctx.visualData && ctx.visualData.visualSignature) || null;
    if (Array.isArray(sig) && sig.length === 16) {
      var topSim = 0;
      var topPhoto = null;
      for (var li = 0; li < locatedPhotos.length; li++) {
        var lp = locatedPhotos[li];
        if (!lp || !Array.isArray(lp.visualSignature) || lp.visualSignature.length !== 16) continue;
        if (!isValidCoords(lp.lat, lp.lng)) continue;
        var sim = cosineSimilarityLocal(sig, lp.visualSignature);
        if (sim > topSim) {
          topSim = sim;
          topPhoto = lp;
        }
      }
      level3Details.localSimilarity = { topSimilarity: Number(topSim.toFixed(4)), matchedPhotoId: topPhoto ? topPhoto.id : null };
      if (topSim >= 0.82 && topPhoto) {
        visualSuggestions.push({
          lat: topPhoto.lat,
          lng: topPhoto.lng,
          city: topPhoto.city || null,
          country: topPhoto.country || null,
          countryCode: topPhoto.countryCode || null,
          confidence: Number(Math.min(0.84, topSim).toFixed(3)),
          locationSource: 'visual_similarity',
          matchedPhotoId: topPhoto.id,
          similarity: Number(topSim.toFixed(3)),
          label: topPhoto.city
            ? (topPhoto.country ? topPhoto.city + ', ' + topPhoto.country : topPhoto.city)
            : 'Similitud visual (' + Math.round(topSim * 100) + '%)'
        });
      }
    }

    // 3B. Optional Client-Side OCR
    var ocrImage = (ctx.visualData && (ctx.visualData.fullBlob || ctx.visualData.thumbBlob)) ||
      (ctx.aiThumbBase64 ? (String(ctx.aiThumbBase64).indexOf('data:') === 0 ? ctx.aiThumbBase64 : 'data:image/jpeg;base64,' + ctx.aiThumbBase64) : null);

    if (ctx.enableOcr && ocrImage) {
      try {
        var tess = root.Tesseract || await loadTesseract();
        var ocrRes = await tess.recognize(ocrImage, 'spa+eng');
        var ocrText = ocrRes && ocrRes.data ? ocrRes.data.text : '';
        var ocrHit = scanOcrTextForLocation(ocrText);
        level3Details.ocr = {
          ran: true,
          textSnippet: String(ocrText || '').slice(0, 140),
          match: ocrHit
        };
        if (ocrHit) {
          visualSuggestions.push({
            lat: ocrHit.lat,
            lng: ocrHit.lng,
            city: ocrHit.city,
            country: ocrHit.country,
            countryCode: ocrHit.countryCode,
            landmark: ocrHit.landmark,
            matchedKeyword: ocrHit.matchedKeyword,
            confidence: ocrHit.confidence,
            locationSource: 'ocr',
            label: ocrHit.landmark
              ? ocrHit.landmark + (ocrHit.city ? ' (' + ocrHit.city + ')' : '')
              : (ocrHit.city ? ocrHit.city + (ocrHit.country ? ', ' + ocrHit.country : '') : ocrHit.matchedKeyword)
          });
        }
      } catch (ocrErr) {
        level3Details.ocr = { ran: false, error: ocrErr ? ocrErr.message : 'OCR error' };
      }
    }

    // 3C. Optional Gemini Flash Vision API
    var effectiveGeminiKey = String(ctx.geminiApiKey || getStoredGeminiKey() || '').trim();
    var aiThumb = ctx.aiThumbBase64 || (ctx.visualData && ctx.visualData.aiThumbBase64) || null;
    if (ctx.enableVisionAI && effectiveGeminiKey && aiThumb) {
      var aiRes = await queryGeminiVision(aiThumb, effectiveGeminiKey, fetchFn);
      level3Details.visionAI = aiRes;
      if (aiRes && !aiRes.error && (aiRes.city || aiRes.landmark || isValidCoords(aiRes.lat, aiRes.lng))) {
        visualSuggestions.push({
          lat: aiRes.lat,
          lng: aiRes.lng,
          city: aiRes.city,
          country: aiRes.country,
          countryCode: null,
          landmark: aiRes.landmark,
          visualClues: aiRes.visualClues,
          confidence: aiRes.confidence,
          locationSource: 'vision_ai',
          model: aiRes.model,
          editable: true,
          label: aiRes.landmark
            ? aiRes.landmark + (aiRes.city ? ' · ' + aiRes.city : '')
            : (aiRes.city ? aiRes.city + (aiRes.country ? ', ' + aiRes.country : '') : 'Sugerencia Gemini Vision')
        });
      }
    }

    if (visualSuggestions.length > 0) {
      // Prefer vision_ai > ocr > visual_similarity if tied, otherwise highest confidence
      var sourceWeight = { vision_ai: 3, ocr: 2, visual_similarity: 1 };
      visualSuggestions.sort(function (a, b) {
        var diff = (b.confidence || 0) - (a.confidence || 0);
        if (Math.abs(diff) > 0.05) return diff;
        return (sourceWeight[b.locationSource] || 0) - (sourceWeight[a.locationSource] || 0);
      });
      var topVisual = visualSuggestions[0];
      if (!bestSuggestion || topVisual.locationSource === 'vision_ai' || topVisual.confidence > bestSuggestion.confidence) {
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
    getStoredGeminiKey: getStoredGeminiKey,
    setStoredGeminiKey: setStoredGeminiKey
  };

  root.ViajeDetector = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

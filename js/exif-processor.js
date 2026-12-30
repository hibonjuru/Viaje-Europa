/* ==========================================================================
   Viaje Europa · EXIF Processor, Image Compression & Visual Fingerprinting
   Global API: globalThis.ViajeExif
   Dependencies (optional/global): ViajeGeo, ViajeEngine, ViajeRaw, exifr, heic2any
   ========================================================================== */

(function (root) {
  'use strict';

  var HEIC_CDN_URL = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
  var heicLoaderPromise = null;
  var webpSupportCached = null;
  var lastNetworkTime = 0;

  function getGeo() {
    return root.ViajeGeo || null;
  }

  function getEngine() {
    return root.ViajeEngine || null;
  }

  function getRaw() {
    return root.ViajeRaw || null;
  }

  function generateId(prefix) {
    var p = prefix || 'photo';
    if (root.crypto && typeof root.crypto.randomUUID === 'function') {
      return p + '_' + root.crypto.randomUUID();
    }
    return p + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function warnExif(context, err) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('[ViajeExif] ' + context + ':', err && err.message ? err.message : err);
    }
  }

  async function readFileBytesAsync(file, cancelState) {
    if (cancelState && cancelState.aborted) {
      throw new Error('ICLOUD_TIMEOUT');
    }

    if (typeof file.arrayBuffer === 'function') {
      try {
        var ab1 = await file.arrayBuffer();
        return new Uint8Array(ab1);
      } catch (_err1) {
        /* fallback below */
      }
    }

    if (cancelState && cancelState.aborted) {
      throw new Error('ICLOUD_TIMEOUT');
    }

    if (
      typeof Response !== 'undefined' &&
      ((typeof Blob !== 'undefined' && file instanceof Blob) ||
        (typeof ReadableStream !== 'undefined' && file instanceof ReadableStream))
    ) {
      try {
        var ab2 = await new Response(file).arrayBuffer();
        return new Uint8Array(ab2);
      } catch (_err2) {
        /* fallback below */
      }
    }

    if (cancelState && cancelState.aborted) {
      throw new Error('ICLOUD_TIMEOUT');
    }

    if (typeof file.stream === 'function') {
      var reader = null;
      try {
        reader = file.stream().getReader();
        if (cancelState) {
          cancelState.cancel = function () {
            try {
              var cancelPromise = reader.cancel();
              if (cancelPromise && typeof cancelPromise.catch === 'function') {
                cancelPromise.catch(function () {});
              }
            } catch (_cancelErr) {
              /* noop */
            }
          };
        }
        var chunks = [];
        var total = 0;
        while (true) {
          if (cancelState && cancelState.aborted) {
            throw new Error('ICLOUD_TIMEOUT');
          }
          var res = await reader.read();
          if (res.done) break;
          if (res.value) {
            var u8 = res.value instanceof Uint8Array ? res.value : new Uint8Array(res.value);
            chunks.push(u8);
            total += u8.byteLength;
          }
        }
        if (cancelState && cancelState.aborted) {
          throw new Error('ICLOUD_TIMEOUT');
        }
        var out = new Uint8Array(total);
        var offset = 0;
        for (var i = 0; i < chunks.length; i++) {
          out.set(chunks[i], offset);
          offset += chunks[i].byteLength;
        }
        return out;
      } catch (_err3) {
        if (cancelState && cancelState.aborted) {
          throw _err3;
        }
        /* fallback below */
      } finally {
        if (cancelState) cancelState.cancel = null;
        if (reader) {
          try {
            reader.releaseLock();
          } catch (_relErr) {
            /* noop */
          }
        }
      }
    }

    if (cancelState && cancelState.aborted) {
      throw new Error('ICLOUD_TIMEOUT');
    }

    if (typeof FileReader !== 'undefined') {
      return new Promise(function (resolve, reject) {
        if (cancelState && cancelState.aborted) {
          reject(new Error('ICLOUD_TIMEOUT'));
          return;
        }
        var fr = new FileReader();
        var cleanupFr = function () {
          fr.onload = null;
          fr.onerror = null;
          fr.onabort = null;
          if (cancelState) cancelState.cancel = null;
        };
        if (cancelState) {
          cancelState.cancel = function () {
            try {
              fr.abort();
            } catch (_abortErr) {
              /* noop */
            }
          };
        }
        fr.onload = function () {
          var result = fr.result;
          cleanupFr();
          resolve(new Uint8Array(result));
        };
        fr.onerror = function () {
          var err = fr.error || new Error('FileReader failed to read file bytes.');
          cleanupFr();
          reject(err);
        };
        fr.onabort = function () {
          cleanupFr();
          reject(new Error('FileReader aborted.'));
        };
        fr.readAsArrayBuffer(file);
      });
    }

    throw new Error('Unable to read file bytes in this environment.');
  }

  /**
   * Resiliently reads a File or Blob into a Uint8Array without relying on bare FileReader.
   * Order: Uint8Array/ArrayBuffer -> file.arrayBuffer() -> Response(file).arrayBuffer()
   *        -> file.stream() -> guarded FileReader.
   * Guarded by a timeout (25s mobile / 40s desktop by default) for stalled iCloud downloads.
   */
  async function readFileBytes(file, opts) {
    if (!file) {
      throw new TypeError('No file or blob provided to readFileBytes.');
    }
    if (file instanceof Uint8Array) {
      return file;
    }
    if (typeof ArrayBuffer !== 'undefined' && file instanceof ArrayBuffer) {
      return new Uint8Array(file);
    }
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(file)) {
      return new Uint8Array(file.buffer, file.byteOffset, file.byteLength);
    }

    var options = opts || {};
    var defaultTimeoutMs = isMobileDevice() ? 25000 : 40000;
    var timeoutMs = (typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0)
      ? options.timeoutMs
      : defaultTimeoutMs;

    var cancelState = { aborted: false, cancel: null };
    var timerId = null;
    var timeoutPromise = new Promise(function (_resolve, reject) {
      timerId = setTimeout(function () {
        cancelState.aborted = true;
        if (typeof cancelState.cancel === 'function') {
          try {
            cancelState.cancel();
          } catch (_cancelErr) {
            /* noop */
          }
        }
        var err = new Error('ICLOUD_TIMEOUT: El archivo tardó demasiado en descargarse (posiblemente en iCloud)');
        err.code = 'ICLOUD_TIMEOUT';
        reject(err);
      }, timeoutMs);
    });

    var readPromise = readFileBytesAsync(file, cancelState);
    readPromise.catch(function () { /* prevent unhandled rejection after timeout */ });

    try {
      return await Promise.race([readPromise, timeoutPromise]);
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    }
  }

  function buildQuickPreFingerprint(file) {
    if (!file) return '::0::0';
    var rawName = file.name || file.fileName || '';
    var cleanName = String(rawName)
      .split(/[\\/]/)
      .pop()
      .trim()
      .toLowerCase();
    var rawSize = file.size !== undefined ? file.size : file.fileSize;
    var sizeNum = Number(rawSize);
    var cleanSize = Number.isFinite(sizeNum) ? Math.max(0, Math.round(sizeNum)) : 0;
    var modNum = Number(file.lastModified);
    var cleanMod = (file.lastModified && Number.isFinite(modNum)) ? Math.round(modNum) : 0;
    return cleanName + '::' + cleanSize + '::' + cleanMod;
  }

  function releaseCanvas(canvas) {
    if (!canvas) return;
    try {
      canvas.width = 0;
      canvas.height = 0;
    } catch (_err) {
      /* noop */
    }
  }

  /**
   * Computes pure math cosine similarity in [0, 1] between two numeric vectors.
   */
  function cosineSimilarity(vecA, vecB) {
    if (!Array.isArray(vecA) || !Array.isArray(vecB)) return 0;
    if (vecA.length === 0 || vecA.length !== vecB.length) return 0;
    var dot = 0;
    var normA = 0;
    var normB = 0;
    for (var i = 0; i < vecA.length; i++) {
      var a = Number(vecA[i]) || 0;
      var b = Number(vecB[i]) || 0;
      dot += a * b;
      normA += a * a;
      normB += b * b;
    }
    if (normA <= 0 || normB <= 0) return 0;
    var sim = dot / (Math.sqrt(normA) * Math.sqrt(normB));
    if (!Number.isFinite(sim)) return 0;
    return Math.max(0, Math.min(1, sim));
  }

  function createCanvas(width, height) {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      var canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas;
    }
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(width, height);
    }
    return null;
  }

  function extractRgbaPixels48(imgOrCanvas) {
    if (!imgOrCanvas) return null;

    // Direct ImageData-like object support (useful for pure Node tests)
    if (
      imgOrCanvas.data &&
      typeof imgOrCanvas.width === 'number' &&
      typeof imgOrCanvas.height === 'number' &&
      typeof imgOrCanvas.getContext !== 'function'
    ) {
      return {
        data: imgOrCanvas.data,
        width: imgOrCanvas.width,
        height: imgOrCanvas.height
      };
    }

    var size = 48;
    var canvas = createCanvas(size, size);
    if (!canvas) return null;
    try {
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      ctx.drawImage(imgOrCanvas, 0, 0, size, size);
      var imgData = ctx.getImageData(0, 0, size, size);
      return {
        data: imgData.data,
        width: size,
        height: size
      };
    } finally {
      releaseCanvas(canvas);
    }
  }

  /**
   * Computes a compact L2-normalized 16-number visual fingerprint:
   * - 12 RGB/HSV color & luminance bins:
   *   [0..5]   6 saturation-weighted Hue bins (0-60..300-360 deg)
   *   [6..8]   Mean normalized R, G, B
   *   [9..11]  3 Luminance distribution bins (dark, midtone, bright)
   * - 4 spatial / edge contrast features:
   *   [12]     Mean horizontal gradient (edge strength)
   *   [13]     Mean vertical gradient (edge strength)
   *   [14]     Vertical luminance balance (upper half vs lower half)
   *   [15]     Global luminance standard deviation (contrast)
   */
  function computeVisualSignature(imgOrCanvas) {
    var pixels = extractRgbaPixels48(imgOrCanvas);
    if (!pixels || !pixels.data || !pixels.width || !pixels.height) {
      return new Array(16).fill(0);
    }

    var data = pixels.data;
    var w = pixels.width;
    var h = pixels.height;
    var n = w * h;
    if (n === 0) return new Array(16).fill(0);

    var vec = new Array(16).fill(0);
    var lumGrid = new Float32Array(n);

    var sumR = 0;
    var sumG = 0;
    var sumB = 0;
    var sumLum = 0;
    var topLum = 0;
    var bottomLum = 0;
    var halfH = Math.floor(h / 2) || 1;
    var hueWeightSum = 0;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var idx = (y * w + x) * 4;
        var r = data[idx] / 255;
        var g = data[idx + 1] / 255;
        var b = data[idx + 2] / 255;

        sumR += r;
        sumG += g;
        sumB += b;

        var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lumGrid[y * w + x] = lum;
        sumLum += lum;
        if (y < halfH) topLum += lum;
        else bottomLum += lum;

        if (lum < 0.33) vec[9] += 1;
        else if (lum < 0.67) vec[10] += 1;
        else vec[11] += 1;

        var maxC = Math.max(r, g, b);
        var minC = Math.min(r, g, b);
        var delta = maxC - minC;
        var sat = maxC > 0 ? delta / maxC : 0;

        if (delta > 0.02 && sat > 0.08) {
          var hue = 0;
          if (maxC === r) hue = ((g - b) / delta) % 6;
          else if (maxC === g) hue = (b - r) / delta + 2;
          else hue = (r - g) / delta + 4;
          hue = (hue * 60 + 360) % 360;
          var bin = Math.min(5, Math.floor(hue / 60));
          vec[bin] += sat;
          hueWeightSum += sat;
        }
      }
    }

    if (hueWeightSum > 0) {
      for (var hb = 0; hb < 6; hb++) {
        vec[hb] = vec[hb] / hueWeightSum;
      }
    }

    vec[6] = sumR / n;
    vec[7] = sumG / n;
    vec[8] = sumB / n;
    vec[9] = vec[9] / n;
    vec[10] = vec[10] / n;
    vec[11] = vec[11] / n;

    // Spatial & edge contrast features
    var horizGrad = 0;
    var vertGrad = 0;
    var horizCount = 0;
    var vertCount = 0;
    var meanLum = sumLum / n;
    var lumVar = 0;

    for (var py = 0; py < h; py++) {
      for (var px = 0; px < w; px++) {
        var cur = lumGrid[py * w + px];
        var diff = cur - meanLum;
        lumVar += diff * diff;
        if (px + 1 < w) {
          horizGrad += Math.abs(lumGrid[py * w + (px + 1)] - cur);
          horizCount++;
        }
        if (py + 1 < h) {
          vertGrad += Math.abs(lumGrid[(py + 1) * w + px] - cur);
          vertCount++;
        }
      }
    }

    var topCount = halfH * w || 1;
    var bottomCount = (h - halfH) * w || 1;
    var topMean = topLum / topCount;
    var bottomMean = bottomLum / bottomCount;

    vec[12] = horizCount > 0 ? horizGrad / horizCount : 0;
    vec[13] = vertCount > 0 ? vertGrad / vertCount : 0;
    vec[14] = (topMean - bottomMean + 1) * 0.5;
    vec[15] = Math.sqrt(lumVar / n);

    // L2-normalize the 16-number signature
    var normSq = 0;
    for (var k = 0; k < 16; k++) {
      normSq += vec[k] * vec[k];
    }
    var norm = Math.sqrt(normSq);
    if (norm <= 0) return new Array(16).fill(0);

    for (var m = 0; m < 16; m++) {
      vec[m] = Math.round((vec[m] / norm) * 100000) / 100000;
    }
    return vec;
  }

  function supportsWebP() {
    if (webpSupportCached !== null) return webpSupportCached;
    var canvas = null;
    try {
      canvas = createCanvas(2, 2);
      if (!canvas || typeof canvas.toDataURL !== 'function') {
        webpSupportCached = false;
        return false;
      }
      var dataUrl = canvas.toDataURL('image/webp');
      webpSupportCached = typeof dataUrl === 'string' && dataUrl.indexOf('data:image/webp') === 0;
    } catch (_err) {
      webpSupportCached = false;
    } finally {
      releaseCanvas(canvas);
    }
    return webpSupportCached;
  }

  function isHeicBytes(bytes) {
    if (!bytes || bytes.length < 12) return false;
    var ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (ftyp !== 'ftyp') return false;
    var brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
    return (
      brand === 'heic' ||
      brand === 'heix' ||
      brand === 'hevc' ||
      brand === 'hevx' ||
      brand === 'mif1' ||
      brand === 'msf1' ||
      brand === 'heis'
    );
  }

  function loadHeic2Any() {
    if (typeof root.heic2any === 'function') {
      return Promise.resolve(root.heic2any);
    }
    if (heicLoaderPromise) return heicLoaderPromise;
    if (typeof document === 'undefined' || !document.head) {
      return Promise.reject(new Error('Cannot load heic2any without DOM document.'));
    }

    heicLoaderPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = HEIC_CDN_URL;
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
        heicLoaderPromise = null;
        reject(new Error('Timed out loading heic2any from jsDelivr.'));
      }, 20000);
      script.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        script.onload = null;
        script.onerror = null;
        if (typeof root.heic2any === 'function') {
          resolve(root.heic2any);
        } else {
          heicLoaderPromise = null;
          reject(new Error('heic2any loaded but global function is missing.'));
        }
      };
      script.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        script.onload = null;
        script.onerror = null;
        heicLoaderPromise = null;
        reject(new Error('Failed to load heic2any from jsDelivr.'));
      };
      document.head.appendChild(script);
    });

    return heicLoaderPromise;
  }

  function isMobileDevice() {
    if (typeof navigator === 'undefined') return false;
    var ua = navigator.userAgent || '';
    return (
      /iPad|iPhone|iPod|Android|Mobile/i.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  }

  function isCanvasPureBlack(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return true;
    try {
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return false;
      var w = canvas.width;
      var h = canvas.height;
      var imgData = ctx.getImageData(0, 0, w, h);
      var data = imgData.data;
      for (var i = 0; i < data.length; i += 4) {
        if (data[i] > 0 || data[i + 1] > 0 || data[i + 2] > 0) {
          return false;
        }
      }
      return true;
    } catch (err) {
      warnExif('isCanvasPureBlack failed', err);
      return false;
    }
  }

  function isFullCanvasBlackSampled(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return true;
    try {
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return false;
      var w = canvas.width;
      var h = canvas.height;
      var rows = [
        Math.floor(h * 0.2),
        Math.floor(h * 0.5),
        Math.floor(h * 0.8)
      ];
      for (var rIdx = 0; rIdx < rows.length; rIdx++) {
        var y = Math.max(0, Math.min(h - 1, rows[rIdx]));
        var strip = ctx.getImageData(0, y, w, 1).data;
        for (var i = 0; i < strip.length; i += 4) {
          if (strip[i] > 0 || strip[i + 1] > 0 || strip[i + 2] > 0) {
            return false;
          }
        }
      }
      return true;
    } catch (err) {
      warnExif('isFullCanvasBlackSampled failed', err);
      return false;
    }
  }

  async function decodeWithImageElement(blob) {
    if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      throw new Error('Image decoding is unavailable in this environment.');
    }
    var objectUrl = URL.createObjectURL(blob);
    var imgEl = null;
    var revoked = false;
    var revokeUrl = function () {
      if (!revoked) {
        revoked = true;
        if (imgEl) {
          try {
            imgEl.onload = null;
            imgEl.onerror = null;
            imgEl.src = '';
          } catch (_imgErr) {
            /* noop */
          }
          imgEl = null;
        }
        try {
          URL.revokeObjectURL(objectUrl);
        } catch (_err) {
          /* noop */
        }
      }
    };
    try {
      var img = await new Promise(function (resolve, reject) {
        var el = new Image();
        imgEl = el;
        el.onload = function () {
          el.onload = null;
          el.onerror = null;
          resolve(el);
        };
        el.onerror = function () {
          el.onload = null;
          el.onerror = null;
          reject(new Error('Native Image() failed to decode blob.'));
        };
        el.src = objectUrl;
      });
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch (_decErr) {
          /* onload already succeeded; proceed */
        }
      }
      var width = img.naturalWidth || img.width;
      var height = img.naturalHeight || img.height;
      if (!width || !height) {
        throw new Error('Decoded Image() has zero dimensions.');
      }
      return {
        drawable: img,
        width: width,
        height: height,
        method: 'image',
        cleanup: revokeUrl
      };
    } catch (err) {
      revokeUrl();
      throw err;
    }
  }

  async function decodeSourceBlob(sourceBlob, forceImageElement) {
    var tryNative = async function (blob) {
      if (!forceImageElement && typeof createImageBitmap === 'function') {
        try {
          var bitmap = await createImageBitmap(blob);
          if (bitmap && bitmap.width > 0 && bitmap.height > 0) {
            return {
              drawable: bitmap,
              width: bitmap.width,
              height: bitmap.height,
              method: 'bitmap',
              cleanup: function () {
                if (typeof bitmap.close === 'function') bitmap.close();
              }
            };
          }
          if (bitmap && typeof bitmap.close === 'function') bitmap.close();
        } catch (_bitmapErr) {
          /* fallback to Image() */
        }
      }
      return decodeWithImageElement(blob);
    };

    try {
      return await tryNative(sourceBlob);
    } catch (nativeErr) {
      var name = String(sourceBlob && sourceBlob.name ? sourceBlob.name : '').toLowerCase();
      var mime = String(sourceBlob && sourceBlob.type ? sourceBlob.type : '').toLowerCase();
      var looksHeic = mime.indexOf('heic') !== -1 || mime.indexOf('heif') !== -1 || /\.(heic|heif)$/i.test(name);

      if (!looksHeic) {
        try {
          var headBytes = await readFileBytes(sourceBlob.slice ? sourceBlob.slice(0, 32) : sourceBlob, { timeoutMs: 5000 });
          looksHeic = isHeicBytes(headBytes);
        } catch (_sliceErr) {
          looksHeic = false;
        }
      }

      if (!looksHeic) {
        throw nativeErr;
      }

      var converter = await loadHeic2Any();
      var converted = await converter({
        blob: sourceBlob,
        toType: 'image/jpeg',
        quality: 0.92
      });
      var jpegBlob = Array.isArray(converted) ? converted[0] : converted;
      return tryNative(jpegBlob);
    }
  }

  function dataUrlToBlobFallback(dataUrl, mime) {
    var parts = String(dataUrl).split(',');
    var b64 = parts[1] || '';
    var bin = atob(b64);
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) {
      u8[i] = bin.charCodeAt(i);
    }
    return new Blob([u8], { type: mime });
  }

  function canvasToBlob(canvas, mime, quality) {
    if (typeof canvas.convertToBlob === 'function') {
      return canvas.convertToBlob({ type: mime, quality: quality });
    }
    if (typeof canvas.toBlob === 'function') {
      return new Promise(function (resolve, reject) {
        canvas.toBlob(
          function (blob) {
            if (blob) {
              resolve(blob);
            } else if (typeof canvas.toDataURL === 'function') {
              try {
                resolve(dataUrlToBlobFallback(canvas.toDataURL(mime, quality), mime));
              } catch (err) {
                reject(err);
              }
            } else {
              reject(new Error('canvas.toBlob returned null.'));
            }
          },
          mime,
          quality
        );
      });
    }
    if (typeof canvas.toDataURL === 'function') {
      return Promise.resolve(dataUrlToBlobFallback(canvas.toDataURL(mime, quality), mime));
    }
    return Promise.reject(new Error('Canvas serialization is not available.'));
  }

  function renderResizedCanvas(drawable, srcW, srcH, maxDim) {
    var scale = 1;
    var maxSide = Math.max(srcW, srcH);
    if (maxSide > maxDim && maxSide > 0) {
      scale = maxDim / maxSide;
    }
    var targetW = Math.max(1, Math.round(srcW * scale));
    var targetH = Math.max(1, Math.round(srcH * scale));
    var canvas = createCanvas(targetW, targetH);
    if (!canvas) {
      throw new Error('Canvas 2D is not available in this environment.');
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) {
      releaseCanvas(canvas);
      throw new Error('Canvas 2D context is unavailable.');
    }
    ctx.drawImage(drawable, 0, 0, targetW, targetH);
    return canvas;
  }

  /**
   * Decodes sourceBlob (with lazy heic2any fallback for HEIC on desktop Chrome),
   * renders thumbBlob (<=360px), fullBlob (<=1600px on mobile / <=1920px desktop),
   * aiThumbBase64 (<=512px JPEG), plus 16-number visualSignature, width, and height.
   */
  async function compressImageToBlobs(sourceBlob, options) {
    if (!sourceBlob) {
      throw new TypeError('sourceBlob is required for compressImageToBlobs.');
    }
    var opts = options || {};
    var rejectPureBlack = opts.rejectPureBlack !== false;
    var skipAiThumb = Boolean(opts.skipAiThumb);
    var defaultMaxFull = isMobileDevice() ? 1600 : 1920;
    var maxFullDim = (typeof opts.maxFullDim === 'number' && Number.isFinite(opts.maxFullDim) && opts.maxFullDim > 0)
      ? Math.max(1, Math.min(1920, Math.round(opts.maxFullDim)))
      : defaultMaxFull;

    async function renderWithMode(forceImageElement) {
      var decoded = await decodeSourceBlob(sourceBlob, forceImageElement);
      var thumbCanvas = null;
      var fullCanvas = null;
      var aiCanvas = null;
      try {
        var width = decoded.width;
        var height = decoded.height;
        var useWebP = supportsWebP();
        var outputMime = useWebP ? 'image/webp' : 'image/jpeg';

        thumbCanvas = renderResizedCanvas(decoded.drawable, width, height, 360);
        if (rejectPureBlack && isCanvasPureBlack(thumbCanvas)) {
          var errThumbBlack = new Error('Decoded thumbnail rendered as pure black.');
          errThumbBlack.code = 'PURE_BLACK_DECODE';
          errThumbBlack.method = decoded.method;
          throw errThumbBlack;
        }

        fullCanvas = renderResizedCanvas(decoded.drawable, width, height, maxFullDim);
        if (rejectPureBlack && isFullCanvasBlackSampled(fullCanvas)) {
          var errFullBlack = new Error('Decoded full canvas rendered as pure black.');
          errFullBlack.code = 'PURE_BLACK_DECODE';
          errFullBlack.method = decoded.method;
          throw errFullBlack;
        }

        var visualSignature = computeVisualSignature(thumbCanvas);
        var thumbBlob = await canvasToBlob(thumbCanvas, outputMime, 0.80);
        releaseCanvas(thumbCanvas);
        thumbCanvas = null;

        var aiThumbBase64 = null;
        if (!skipAiThumb) {
          aiCanvas = renderResizedCanvas(fullCanvas, fullCanvas.width, fullCanvas.height, 512);
          var aiBlob = await canvasToBlob(aiCanvas, 'image/jpeg', 0.72);
          releaseCanvas(aiCanvas);
          aiCanvas = null;
          var aiBytes = await readFileBytes(aiBlob);
          aiThumbBase64 = uint8ToBase64(aiBytes);
        }

        var fullBlob = await canvasToBlob(fullCanvas, outputMime, 0.82);
        releaseCanvas(fullCanvas);
        fullCanvas = null;

        return {
          thumbBlob: thumbBlob,
          fullBlob: fullBlob,
          aiThumbBase64: aiThumbBase64,
          visualSignature: visualSignature,
          width: width,
          height: height
        };
      } finally {
        releaseCanvas(aiCanvas);
        releaseCanvas(thumbCanvas);
        releaseCanvas(fullCanvas);
        if (decoded && typeof decoded.cleanup === 'function') {
          try {
            decoded.cleanup();
          } catch (_cleanupErr) {
            /* noop */
          }
        } else if (decoded && decoded.drawable && typeof decoded.drawable.close === 'function') {
          try {
            decoded.drawable.close();
          } catch (_closeErr) {
            /* noop */
          }
        }
      }
    }

    try {
      return await renderWithMode(false);
    } catch (firstErr) {
      if (firstErr && firstErr.method === 'bitmap') {
        return await renderWithMode(true);
      }
      throw firstErr;
    }
  }

  async function generateAiThumbFromBlob(blob) {
    if (!blob) return null;

    async function renderAi(forceImageElement) {
      var decoded = await decodeSourceBlob(blob, forceImageElement);
      var aiCanvas = null;
      try {
        aiCanvas = renderResizedCanvas(decoded.drawable, decoded.width, decoded.height, 512);
        var aiBlob = await canvasToBlob(aiCanvas, 'image/jpeg', 0.72);
        releaseCanvas(aiCanvas);
        aiCanvas = null;
        var aiBytes = await readFileBytes(aiBlob);
        return uint8ToBase64(aiBytes);
      } finally {
        releaseCanvas(aiCanvas);
        if (decoded && typeof decoded.cleanup === 'function') {
          try {
            decoded.cleanup();
          } catch (_cleanupErr) {
            /* noop */
          }
        } else if (decoded && decoded.drawable && typeof decoded.drawable.close === 'function') {
          try {
            decoded.drawable.close();
          } catch (_closeErr) {
            /* noop */
          }
        }
      }
    }

    try {
      return await renderAi(false);
    } catch (firstErr) {
      if (firstErr && firstErr.method === 'bitmap') {
        return await renderAi(true);
      }
      throw firstErr;
    }
  }

  function uint8ToBase64(bytes) {
    if (!bytes || bytes.length === 0) return '';
    var chunkSize = 0x8000;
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

  function formatWallClockDate(d) {
    var yyyy = String(d.getFullYear()).padStart(4, '0');
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var dd = String(d.getDate()).padStart(2, '0');
    var hh = String(d.getHours()).padStart(2, '0');
    var mi = String(d.getMinutes()).padStart(2, '0');
    var ss = String(d.getSeconds()).padStart(2, '0');
    return yyyy + '-' + mm + '-' + dd + 'T' + hh + ':' + mi + ':' + ss;
  }

  function normalizeExifDate(val) {
    if (!val) return null;
    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? null : formatWallClockDate(val);
    }
    if (typeof val === 'number' && Number.isFinite(val)) {
      var dNum = new Date(val);
      return Number.isNaN(dNum.getTime()) ? null : formatWallClockDate(dNum);
    }
    if (typeof val === 'string') {
      var s = val.replace(/\0/g, '').trim();
      if (!s) return null;
      // Match EXIF "YYYY:MM:DD HH:MM:SS" or ISO "YYYY-MM-DDTHH:MM:SS" with optional fractional seconds & optional TZ
      var m = s.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?([Zz]|[+-]\d{2}:?\d{2})?$/);
      if (m) {
        var yr = m[1];
        var mo = m[2];
        var da = m[3];
        var hh = m[4] || '00';
        var mi = m[5] || '00';
        var ss = m[6] || '00';
        var tz = m[7] || '';
        var yrN = Number(yr);
        var moN = Number(mo);
        var daN = Number(da);
        var hhN = Number(hh);
        var miN = Number(mi);
        var ssN = Number(ss);
        if (moN < 1 || moN > 12 || daN < 1 || daN > 31 || hhN > 23 || miN > 59 || ssN > 59) {
          return null;
        }
        var calCheck = new Date(Date.UTC(yrN, moN - 1, daN));
        if (
          calCheck.getUTCFullYear() !== yrN ||
          calCheck.getUTCMonth() !== moN - 1 ||
          calCheck.getUTCDate() !== daN
        ) {
          return null;
        }
        if (!tz) {
          return yr + '-' + mo + '-' + da + 'T' + hh + ':' + mi + ':' + ss;
        }
        var dTz = new Date(yr + '-' + mo + '-' + da + 'T' + hh + ':' + mi + ':' + ss + tz);
        return Number.isNaN(dTz.getTime()) ? null : dTz.toISOString();
      }
      var d = new Date(s);
      if (!Number.isNaN(d.getTime())) {
        return formatWallClockDate(d);
      }
    }
    return null;
  }

  function shiftTimestampConsistent(rawTakenAt, timeShiftMs) {
    if (!rawTakenAt) return rawTakenAt;
    var shift = Number(timeShiftMs) || 0;
    if (shift === 0) return rawTakenAt;
    var str = String(rawTakenAt).trim();
    var hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
    var baseMs = parseWallOrIsoMs(str);
    if (!Number.isFinite(baseMs)) return rawTakenAt;
    var shifted = new Date(baseMs + shift);
    if (!hasTz && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(str)) {
      return shifted.toISOString().slice(0, 19);
    }
    return shifted.toISOString();
  }

  function parseWallOrIsoMs(rawTakenAt) {
    if (rawTakenAt == null || rawTakenAt === '') return NaN;
    if (typeof rawTakenAt === 'number') return Number.isFinite(rawTakenAt) ? rawTakenAt : NaN;
    if (rawTakenAt instanceof Date) return rawTakenAt.getTime();
    var engine = getEngine();
    var str = String(rawTakenAt).trim();
    if (!str) return NaN;
    var ms = (engine && typeof engine.parseDateMs === 'function')
      ? engine.parseDateMs(str)
      : NaN;
    if (!Number.isFinite(ms)) {
      var hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(str);
      if (!hasTz) {
        var m = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/);
        if (m) {
          ms = Date.UTC(
            Number(m[1]),
            Number(m[2]) - 1,
            Number(m[3]),
            Number(m[4] || 0),
            Number(m[5] || 0),
            Number(m[6] || 0),
            Number((m[7] || '0').padEnd(3, '0'))
          );
        }
      }
      if (!Number.isFinite(ms)) {
        ms = Date.parse(str);
      }
    }
    return ms;
  }

  function shouldApplyCameraClockOffset(rawTakenAt, offsetMs, dateSource, nowMs) {
    if (!offsetMs || !Number.isFinite(offsetMs) || Math.abs(offsetMs) < 60000) {
      return false;
    }
    if (dateSource && dateSource !== 'exif') {
      return false;
    }
    var rawMs = parseWallOrIsoMs(rawTakenAt);
    if (!Number.isFinite(rawMs)) {
      return false;
    }
    var refNow = Number.isFinite(nowMs) ? nowMs : Date.now();
    var DAY_MS = 86400000;
    var engine = getEngine();
    var FUTURE_MARGIN_MS = (engine && Number.isFinite(engine.FUTURE_CLOCK_THRESHOLD_MS))
      ? engine.FUTURE_CLOCK_THRESHOLD_MS
      : 8 * 3600 * 1000;
    if (offsetMs < -DAY_MS) {
      return rawMs > refNow + FUTURE_MARGIN_MS;
    }
    if (offsetMs > DAY_MS * 30) {
      return rawMs < refNow - DAY_MS * 30;
    }
    return true;
  }

  function cleanCameraName(make, model) {
    var mk = make ? String(make).trim() : '';
    var md = model ? String(model).trim() : '';
    if (!mk && !md) return '';
    if (!mk) return md;
    if (!md) return mk;
    if (md.toLowerCase().indexOf(mk.toLowerCase()) === 0) {
      return md;
    }
    return mk + ' ' + md;
  }

  function isValidLatLng(lat, lng) {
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

  function isAirportCityEntry(c) {
    if (!c) return false;
    if (c.isAirport || c.type === 'airport') return true;
    var name = String(c.name || c.city || '').toLowerCase();
    return name.indexOf('aeropuerto') === 0 || /\bairport\b/.test(name);
  }

  function findNearestNonAirportCity(geo, lat, lng, maxKm) {
    if (!geo) return null;
    var limitKm = typeof maxKm === 'number'
      ? maxKm
      : (typeof geo.DEFAULT_NEAREST_MAX_KM === 'number' ? geo.DEFAULT_NEAREST_MAX_KM : 60);
    if (typeof geo.findNearestCity === 'function') {
      var nearest = geo.findNearestCity(lat, lng, limitKm, { excludeAirports: true });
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
      if (bestCity && bestDist <= limitKm) {
        return { city: bestCity, distanceKm: Number(bestDist.toFixed(2)) };
      }
    }
    return null;
  }

  function normalizePlaceRecord(geo, rawRes, lat, lng) {
    var src = rawRes || {};
    var placeName = src.placeName || src.city || src.name || src.town || src.village || null;
    var city = src.city || src.placeName || src.name || src.town || src.village || null;
    var base = {
      placeName: placeName,
      city: city,
      subPlace: src.subPlace || null,
      region: src.region || null,
      country: src.country || null,
      countryCode: src.countryCode || null,
      code: src.code || null,
      flag: src.flag || null,
      source: src.source || null,
      cacheable: src.cacheable
    };
    if (geo && typeof geo.normalizePlaceResult === 'function') {
      try {
        var norm = geo.normalizePlaceResult(src, lat, lng);
        if (norm && typeof norm === 'object') {
          base.placeName = norm.placeName || norm.city || base.placeName || null;
          base.city = norm.placeName || norm.city || base.city || null;
          base.subPlace = (norm.subPlace !== undefined && norm.subPlace !== null && norm.subPlace !== '') ? norm.subPlace : (base.subPlace || null);
          base.region = norm.region || base.region || null;
          base.country = norm.country || base.country || null;
          base.countryCode = norm.countryCode || base.countryCode || null;
          base.code = norm.code || base.code || null;
          base.flag = norm.flag || base.flag || null;
          if (norm.source && !base.source) base.source = norm.source;
          if (norm.cacheable !== undefined && base.cacheable === undefined) base.cacheable = norm.cacheable;
        }
      } catch (_normErr) {
        /* fallback to base */
      }
    }
    if (!base.flag && base.countryCode && geo && typeof geo.countryCodeToFlag === 'function') {
      base.flag = geo.countryCodeToFlag(base.countryCode);
    }
    base.placeLabel = base.placeName && base.country
      ? base.placeName + ', ' + base.country
      : (base.placeName || base.country || null);
    return base;
  }

  function computeFallbackFingerprint(fileName, fileSize, rawTakenAt, bytes) {
    var engine = getEngine();
    if (engine && typeof engine.buildPhotoFingerprint === 'function') {
      try {
        return engine.buildPhotoFingerprint(fileName, fileSize, rawTakenAt);
      } catch (_err) {
        /* fallback */
      }
    }
    var hash = 2166136261;
    var sampleLen = Math.min(bytes ? bytes.length : 0, 2048);
    for (var i = 0; i < sampleLen; i++) {
      hash ^= bytes[i];
      hash = Math.imul(hash, 16777619);
    }
    var tailStart = Math.max(0, (bytes ? bytes.length : 0) - 1024);
    if (bytes && tailStart > sampleLen) {
      for (var j = tailStart; j < bytes.length; j++) {
        hash ^= bytes[j];
        hash = Math.imul(hash, 16777619);
      }
    }
    var str = String(fileName || '') + '|' + String(fileSize || 0) + '|' + String(rawTakenAt || '');
    for (var k = 0; k < str.length; k++) {
      hash ^= str.charCodeAt(k);
      hash = Math.imul(hash, 16777619);
    }
    return 'fp_' + (hash >>> 0).toString(16) + '_' + String(fileSize || 0);
  }

  function mergeExifData(primary, fallback) {
    var p = primary || {};
    var f = fallback || {};
    var out = {};
    var keys = Object.keys(f).concat(Object.keys(p));
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (p[k] !== undefined && p[k] !== null && p[k] !== '') {
        out[k] = p[k];
      } else if (f[k] !== undefined && f[k] !== null && f[k] !== '') {
        out[k] = f[k];
      }
    }
    return out;
  }

  /**
   * Processes a photo File/Blob:
   * - Detects format via ViajeRaw.detectFormatFromBytes, extracts embedded JPEG if RAW
   * - Extracts EXIF via exifr.parse with fallback to ViajeRaw.parseBasicExif + filename hints
   * - Applies saved camera clock offsets from options.cameraClockOffsets[camera]
   * - Compresses blobs + computes visualSignature & fingerprint
   * - Returns { photo, thumbBlob, fullBlob, aiThumbBase64, rawMeta }
   */
  async function processPhotoFile(file, options) {
    var opts = options || {};
    var raw = getRaw();
    var geo = getGeo();
    var fileName = (file && file.name) || opts.fileName || 'photo.jpg';
    var fileSize = (file && typeof file.size === 'number') ? file.size : 0;

    var bytes;
    if (opts.preReadBytes instanceof Uint8Array) {
      bytes = opts.preReadBytes;
    } else if (typeof ArrayBuffer !== 'undefined' && opts.preReadBytes instanceof ArrayBuffer) {
      bytes = new Uint8Array(opts.preReadBytes);
    } else if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(opts.preReadBytes)) {
      bytes = new Uint8Array(opts.preReadBytes.buffer, opts.preReadBytes.byteOffset, opts.preReadBytes.byteLength);
    } else {
      bytes = await readFileBytes(file, { timeoutMs: opts.readTimeoutMs });
    }
    if (!fileSize) fileSize = bytes.byteLength;

    var formatInfo = (raw && typeof raw.detectFormatFromBytes === 'function')
      ? raw.detectFormatFromBytes(bytes, fileName, file && file.type)
      : { formatLabel: 'JPEG', ext: 'jpg', mime: (file && file.type) || 'image/jpeg', isRaw: false };

    var isRaw = Boolean(formatInfo && (formatInfo.isRaw || formatInfo.raw));
    var isTiffContainer = Boolean(
      formatInfo &&
      (formatInfo.ext === 'tif' || formatInfo.ext === 'tiff' || formatInfo.formatLabel === 'TIFF / RAW')
    );
    var shouldExtractEmbedded = isRaw || isTiffContainer || !formatInfo.ext;

    var embeddedCandidates = [];
    if (shouldExtractEmbedded && raw) {
      try {
        if (typeof raw.extractEmbeddedJpegCandidates === 'function') {
          var cands = raw.extractEmbeddedJpegCandidates(bytes);
          if (Array.isArray(cands)) {
            for (var ci = 0; ci < cands.length; ci++) {
              if (cands[ci] && cands[ci].length > 0) {
                embeddedCandidates.push(
                  cands[ci] instanceof Uint8Array ? cands[ci] : new Uint8Array(cands[ci])
                );
              }
            }
          }
        } else if (typeof raw.extractEmbeddedJpeg === 'function') {
          var extracted = raw.extractEmbeddedJpeg(bytes);
          if (extracted && extracted.length > 0) {
            embeddedCandidates.push(
              extracted instanceof Uint8Array ? extracted : new Uint8Array(extracted)
            );
          }
        }
      } catch (rawErr) {
        warnExif('RAW embedded JPEG extraction failed (' + fileName + ')', rawErr);
        embeddedCandidates = [];
      }
    }
    var embeddedJpegBytes = embeddedCandidates.length > 0 ? embeddedCandidates[0] : null;

    var exifrRawMeta = null;
    var exifrEmbMeta = null;
    var exifrMeta = null;
    if (root.exifr && typeof root.exifr.parse === 'function') {
      try {
        exifrRawMeta = await root.exifr.parse(bytes, {
          tiff: true,
          exif: true,
          gps: true,
          xmp: true,
          iptc: true,
          translateValues: true
        });
      } catch (exifrErr) {
        warnExif('exifr.parse failed (' + fileName + ')', exifrErr);
        exifrRawMeta = null;
      }
      var exifrHasCaptureDate = Boolean(
        exifrRawMeta && (
          exifrRawMeta.DateTimeOriginal ||
          exifrRawMeta.CreateDate ||
          exifrRawMeta.DateTimeDigitized
        )
      );
      if ((!exifrRawMeta || !exifrHasCaptureDate) && embeddedJpegBytes) {
        try {
          exifrEmbMeta = await root.exifr.parse(embeddedJpegBytes, {
            tiff: true,
            exif: true,
            gps: true,
            xmp: true,
            iptc: true,
            translateValues: true
          });
        } catch (exifrEmbErr) {
          warnExif('exifr.parse on embedded JPEG failed (' + fileName + ')', exifrEmbErr);
          exifrEmbMeta = null;
        }
      }
      exifrMeta = exifrRawMeta && exifrEmbMeta
        ? mergeExifData(exifrRawMeta, exifrEmbMeta)
        : (exifrRawMeta || exifrEmbMeta);
    }

    var basicRawExif = null;
    var embBasicExif = null;
    var basicExif = null;
    if (raw && typeof raw.parseBasicExif === 'function') {
      try {
        basicRawExif = raw.parseBasicExif(bytes);
        basicExif = basicRawExif;
      } catch (basicErr) {
        warnExif('parseBasicExif failed (' + fileName + ')', basicErr);
        basicRawExif = null;
        basicExif = null;
      }
      if ((!basicRawExif || (!basicRawExif.lat && !basicRawExif.dateTimeOriginal && !basicRawExif.takenAt && !basicRawExif.DateTimeOriginal)) && embeddedJpegBytes) {
        try {
          embBasicExif = raw.parseBasicExif(embeddedJpegBytes);
          basicExif = mergeExifData(basicRawExif, embBasicExif);
        } catch (embBasicErr) {
          warnExif('parseBasicExif on embedded JPEG failed (' + fileName + ')', embBasicErr);
        }
      }
    }

    var mergedExif = mergeExifData(exifrMeta, basicExif);
    var filenameHints = (raw && typeof raw.parseFilenameHints === 'function')
      ? (raw.parseFilenameHints(fileName) || {})
      : {};

    var rawLat = mergedExif.latitude !== undefined ? mergedExif.latitude : mergedExif.lat;
    var rawLng = mergedExif.longitude !== undefined ? mergedExif.longitude : mergedExif.lng;
    var lat = typeof rawLat === 'number' ? rawLat : (rawLat !== undefined && rawLat !== null ? Number(rawLat) : null);
    var lng = typeof rawLng === 'number' ? rawLng : (rawLng !== undefined && rawLng !== null ? Number(rawLng) : null);
    if (!isValidLatLng(lat, lng)) {
      lat = null;
      lng = null;
    }

    var camera = cleanCameraName(
      mergedExif.Make || mergedExif.make,
      mergedExif.Model || mergedExif.model
    ) || mergedExif.camera || '';

    var dateCandidates = [
      ['exifr.DateTimeOriginal', mergedExif.DateTimeOriginal],
      ['basic.DateTimeOriginal', (basicRawExif && basicRawExif.dateTimeOriginal) || (embBasicExif && embBasicExif.dateTimeOriginal)],
      ['exifr.CreateDate', mergedExif.CreateDate],
      ['basic.CreateDate', (basicRawExif && basicRawExif.createDate) || (embBasicExif && embBasicExif.createDate)],
      ['exifr.DateTimeDigitized', mergedExif.DateTimeDigitized],
      ['xmp.CreateDate', (basicRawExif && basicRawExif.xmpCreateDate) || (embBasicExif && embBasicExif.xmpCreateDate)],
      ['exifr.ModifyDate', mergedExif.ModifyDate],
      ['basic.ModifyDate', (basicRawExif && basicRawExif.modifyDate) || (embBasicExif && embBasicExif.modifyDate)],
      ['basic.takenAt', mergedExif.takenAt]
    ];
    var exifDate = null;
    var exifChosenFrom = null;
    for (var dci = 0; dci < dateCandidates.length; dci++) {
      var candNorm = normalizeExifDate(dateCandidates[dci][1]);
      if (candNorm) {
        exifDate = candNorm;
        exifChosenFrom = dateCandidates[dci][0];
        break;
      }
    }

    var exifOffset = mergedExif.OffsetTimeOriginal || mergedExif.OffsetTime || mergedExif.offsetTime || null;
    var hintDate = normalizeExifDate(filenameHints.date || filenameHints.takenAt);
    var fileModDate = (file && file.lastModified) ? normalizeExifDate(file.lastModified) : null;

    var rawTakenAt = exifDate || hintDate || fileModDate || formatWallClockDate(new Date());
    var dateSource = exifDate ? 'exif' : (hintDate ? 'filename' : (fileModDate ? 'file_modified' : 'import_time'));
    var chosenFrom = exifDate ? exifChosenFrom : (hintDate ? 'filename' : (fileModDate ? 'file.lastModified' : 'import_time'));

    var offsets = opts.cameraClockOffsets || {};
    var candidateOffset = (camera && typeof offsets[camera] === 'number' && Number.isFinite(offsets[camera]))
      ? offsets[camera]
      : 0;
    var timeShiftMs = 0;
    var skippedClockOffset = false;
    if (candidateOffset) {
      if (shouldApplyCameraClockOffset(rawTakenAt, candidateOffset, dateSource, opts.nowMs)) {
        timeShiftMs = candidateOffset;
      } else {
        skippedClockOffset = true;
      }
    }

    var takenAt = timeShiftMs ? shiftTimestampConsistent(rawTakenAt, timeShiftMs) : rawTakenAt;

    var pickDateDebug = function (obj) {
      if (!obj) return null;
      var out = {};
      var fields = ['DateTimeOriginal', 'CreateDate', 'DateTimeDigitized', 'ModifyDate', 'OffsetTimeOriginal', 'OffsetTime'];
      var hasAny = false;
      for (var fi = 0; fi < fields.length; fi++) {
        var f = fields[fi];
        if (obj[f] !== undefined && obj[f] !== null && obj[f] !== '') {
          out[f] = (f.indexOf('Offset') === 0) ? String(obj[f]) : (normalizeExifDate(obj[f]) || String(obj[f]));
          hasAny = true;
        }
      }
      return hasAny ? out : null;
    };
    var pickBasicDebug = function (obj) {
      if (!obj) return null;
      var out = {};
      var fields = ['takenAt', 'dateTag', 'dateTimeOriginal', 'createDate', 'modifyDate', 'xmpCreateDate', 'offsetTime'];
      var hasAny = false;
      for (var fi = 0; fi < fields.length; fi++) {
        var f = fields[fi];
        if (obj[f] !== undefined && obj[f] !== null && obj[f] !== '') {
          out[f] = String(obj[f]);
          hasAny = true;
        }
      }
      return hasAny ? out : null;
    };
    var dateDebug = {
      dateSource: dateSource,
      chosenFrom: chosenFrom,
      rawTakenAt: rawTakenAt,
      takenAt: takenAt,
      detectedFormat: (formatInfo.formatLabel || formatInfo.ext || 'JPEG') + (isRaw ? ' (RAW)' : ''),
      exifr: pickDateDebug(exifrRawMeta),
      exifrEmbedded: pickDateDebug(exifrEmbMeta),
      basic: pickBasicDebug(basicRawExif),
      basicEmbedded: pickBasicDebug(embBasicExif),
      filename: hintDate || null,
      fileModified: fileModDate || null
    };

    var xmpCity = mergedExif.xmpCity || mergedExif.City || mergedExif.city || mergedExif['photoshop:City'] || null;
    var xmpCountry = mergedExif.xmpCountry || mergedExif.Country || mergedExif.country || mergedExif['photoshop:Country'] || null;
    var xmpLocation = mergedExif.xmpLocation || mergedExif.Location || mergedExif.Sublocation || mergedExif['Iptc4xmpCore:Location'] || null;

    // Decode & compress visual image:
    // For RAW / TIFF containers, ALWAYS try validated embedded JPEG previews FIRST before native file fallback.
    var nativeSourceBlob = (typeof Blob !== 'undefined' && file instanceof Blob)
      ? file
      : new Blob([bytes], { type: formatInfo.mime || 'image/jpeg' });
    var decodeCandidates = [];
    for (var dc = 0; dc < embeddedCandidates.length; dc++) {
      decodeCandidates.push(new Blob([embeddedCandidates[dc]], { type: 'image/jpeg' }));
    }
    decodeCandidates.push(nativeSourceBlob);

    var thumbBlob = null;
    var fullBlob = null;
    var aiThumbBase64 = null;
    var visualSignature = new Array(16).fill(0);
    var width = mergedExif.ExifImageWidth || mergedExif.ImageWidth || null;
    var height = mergedExif.ExifImageHeight || mergedExif.ImageHeight || null;
    var compressionError = null;
    var skipAiThumb = Boolean(opts.skipAiThumb);

    if (!opts.skipCompression) {
      var compressed = null;
      var lastCompErr = null;
      for (var cIdx = 0; cIdx < decodeCandidates.length; cIdx++) {
        try {
          compressed = await compressImageToBlobs(decodeCandidates[cIdx], {
            rejectPureBlack: true,
            skipAiThumb: skipAiThumb
          });
          break;
        } catch (compErr) {
          lastCompErr = compErr;
        }
      }

      if (!compressed && !shouldExtractEmbedded && lastCompErr && lastCompErr.code === 'PURE_BLACK_DECODE') {
        try {
          compressed = await compressImageToBlobs(nativeSourceBlob, {
            rejectPureBlack: false,
            skipAiThumb: skipAiThumb
          });
        } catch (fallbackErr) {
          lastCompErr = fallbackErr;
        }
      }

      if (compressed) {
        thumbBlob = compressed.thumbBlob;
        fullBlob = compressed.fullBlob;
        aiThumbBase64 = compressed.aiThumbBase64;
        visualSignature = compressed.visualSignature;
        width = compressed.width || width;
        height = compressed.height || height;
      } else {
        compressionError = lastCompErr ? lastCompErr.message : 'Image decode failed';
      }
    }

    var city = null;
    var placeName = null;
    var subPlace = null;
    var country = null;
    var countryCode = null;
    var region = null;
    var code = null;
    var flag = null;
    var placeLabel = null;
    if (lat !== null && lng !== null && geo) {
      var maxNearestKm = typeof geo.DEFAULT_NEAREST_MAX_KM === 'number' ? geo.DEFAULT_NEAREST_MAX_KM : 60;
      var nearest = findNearestNonAirportCity(geo, lat, lng, maxNearestKm);
      var nearCity = nearest && nearest.city && typeof nearest.city === 'object' ? nearest.city : nearest;
      if (nearCity && (!nearest || nearest.distanceKm === undefined || nearest.distanceKm <= maxNearestKm)) {
        var normNear = normalizePlaceRecord(geo, nearCity, lat, lng);
        city = normNear.city || null;
        placeName = normNear.placeName || city || null;
        subPlace = normNear.subPlace || null;
        country = normNear.country || null;
        countryCode = normNear.countryCode || null;
        region = normNear.region || null;
        code = normNear.code || null;
        flag = normNear.flag || null;
        placeLabel = normNear.placeLabel || null;
      }
    }

    var nowIso = new Date().toISOString();
    var fingerprint = computeFallbackFingerprint(fileName, fileSize, rawTakenAt, bytes);

    var photo = {
      id: opts.id || generateId('photo'),
      tripId: opts.tripId || null,
      fileName: fileName,
      fileSize: fileSize,
      mimeType: (file && file.type) || formatInfo.mime || 'image/jpeg',
      format: formatInfo.formatLabel || formatInfo.format || formatInfo.ext || 'JPEG',
      ext: formatInfo.ext || 'jpg',
      isRaw: isRaw,
      width: width,
      height: height,
      takenAt: takenAt,
      rawTakenAt: rawTakenAt,
      exifOffset: exifOffset,
      timeShiftMs: timeShiftMs,
      dateSource: dateSource,
      dateDebug: dateDebug,
      camera: camera,
      cameraSpecs: mergedExif.cameraSpecs || null,
      lens: mergedExif.LensModel || mergedExif.lens || null,
      iso: mergedExif.ISO !== undefined ? mergedExif.ISO : (mergedExif.iso || null),
      fNumber: mergedExif.FNumber !== undefined ? mergedExif.FNumber : (mergedExif.fNumber || null),
      exposureTime: mergedExif.ExposureTime !== undefined ? mergedExif.ExposureTime : (mergedExif.exposureTime || null),
      focalLength: mergedExif.FocalLength !== undefined ? mergedExif.FocalLength : (mergedExif.focalLength || null),
      lat: lat,
      lng: lng,
      altitude: typeof mergedExif.GPSAltitude === 'number' ? mergedExif.GPSAltitude : null,
      xmpCity: xmpCity,
      xmpCountry: xmpCountry,
      xmpLocation: xmpLocation,
      filenameHints: filenameHints,
      locationSource: lat !== null && lng !== null ? 'exif' : 'unknown',
      locationConfidence: lat !== null && lng !== null ? 0.99 : 0,
      city: city,
      placeName: placeName || city || null,
      subPlace: subPlace,
      region: region,
      country: country,
      countryCode: countryCode,
      code: code,
      flag: flag,
      placeLabel: placeLabel || (city && country ? city + ', ' + country : (city || null)),
      visualSignature: visualSignature,
      fingerprint: fingerprint,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    if (skippedClockOffset) {
      photo.skippedClockOffset = true;
    }

    return {
      photo: photo,
      thumbBlob: thumbBlob,
      fullBlob: fullBlob,
      aiThumbBase64: aiThumbBase64,
      rawMeta: {
        formatInfo: formatInfo,
        hadEmbeddedJpeg: Boolean(embeddedJpegBytes),
        exifr: exifrMeta,
        basicExif: basicExif,
        filenameHints: filenameHints,
        compressionError: compressionError
      }
    };
  }

  function fallbackGridCellKey(lat, lng, precision) {
    var p = typeof precision === 'number' ? precision : 2;
    var factor = Math.pow(10, p);
    return (Math.round(lat * factor) / factor).toFixed(p) + ',' + (Math.round(lng * factor) / factor).toFixed(p);
  }

  /**
   * Batch reverse-geocodes photos grouped by ViajeGeo.gridCellKey(lat, lng, 2):
   * - Checks IndexedDB geocode_cache via storageApi.getGeocode(cellKey) (ignoring any local-fallback)
   * - Prefers ViajeGeo.reverseGeocodeOnline (falls back to reverseGeocodeNominatim) with >= 1100ms module-scope throttle
   * - Never writes local-fallback or cacheable===false results to geocode_cache
   * - Falls back to ViajeGeo.findNearestCity (excluding airports)
   */
  async function batchReverseGeocode(photos, storageApi, options) {
    var opts = options || {};
    var list = Array.isArray(photos) ? photos : [];
    var geo = getGeo();
    var groups = new Map();

    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (!p || !isValidLatLng(p.lat, p.lng)) continue;
      if (!opts.force && (p.city || p.placeName) && p.country && p.geocodeResolved && p.geocodeSource !== 'local-fallback') continue;

      var cellKey = (geo && typeof geo.gridCellKey === 'function')
        ? geo.gridCellKey(p.lat, p.lng, 2)
        : fallbackGridCellKey(p.lat, p.lng, 2);

      if (!groups.has(cellKey)) {
        groups.set(cellKey, {
          cellKey: cellKey,
          lat: p.lat,
          lng: p.lng,
          photos: []
        });
      }
      groups.get(cellKey).photos.push(p);
    }

    var cacheHits = 0;
    var networkCalls = 0;
    var fallbackCount = 0;
    var throttleMs = typeof opts.throttleMs === 'number' ? Math.max(0, opts.throttleMs) : 1100;
    var fetchFn = opts.fetchFn || root.fetch;
    var hasOnline = Boolean(geo && typeof geo.reverseGeocodeOnline === 'function');
    var hasNominatim = Boolean(geo && typeof geo.reverseGeocodeNominatim === 'function');

    var entries = Array.from(groups.values());
    for (var gIdx = 0; gIdx < entries.length; gIdx++) {
      var group = entries[gIdx];
      var resolved = null;
      var fromCache = false;

      if (storageApi && typeof storageApi.getGeocode === 'function') {
        try {
          var cached = await storageApi.getGeocode(group.cellKey);
          if (
            cached &&
            (cached.city || cached.placeName || cached.country) &&
            cached.source !== 'local-fallback' &&
            cached.cacheable !== false
          ) {
            resolved = normalizePlaceRecord(geo, cached, group.lat, group.lng);
            resolved.source = cached.source || resolved.source || 'cache';
            resolved.cacheable = cached.cacheable !== false;
            fromCache = true;
            cacheHits++;
          }
        } catch (cacheReadErr) {
          warnExif('geocode cache read failed (' + group.cellKey + ')', cacheReadErr);
          resolved = null;
        }
      }

      if (!resolved && (hasOnline || hasNominatim)) {
        if (throttleMs > 0) {
          var nowMs = Date.now();
          var nextSlot = Math.max(nowMs, lastNetworkTime + throttleMs);
          lastNetworkTime = nextSlot;
          var waitMs = nextSlot - nowMs;
          if (waitMs > 0) {
            await sleep(waitMs);
          }
        } else {
          lastNetworkTime = Math.max(lastNetworkTime, Date.now());
        }
        try {
          networkCalls++;
          var geoCallOpts = throttleMs === 0 ? { skipThrottle: true } : undefined;
          var apiRes = hasOnline
            ? await geo.reverseGeocodeOnline(group.lat, group.lng, fetchFn, geoCallOpts)
            : await geo.reverseGeocodeNominatim(group.lat, group.lng, fetchFn, geoCallOpts);
          if (apiRes && (apiRes.placeName || apiRes.city || apiRes.country)) {
            resolved = normalizePlaceRecord(geo, apiRes, group.lat, group.lng);
            resolved.source = apiRes.source || resolved.source || 'nominatim';
            if (apiRes.cacheable !== undefined) {
              resolved.cacheable = apiRes.cacheable;
            } else {
              resolved.cacheable = resolved.source !== 'local-fallback';
            }
            if (resolved.source === 'local-fallback') {
              fallbackCount++;
            }
          }
        } catch (nomErr) {
          warnExif('reverse geocode online failed (' + group.cellKey + ')', nomErr);
          resolved = null;
        }
      }

      if (!resolved && geo) {
        var maxKm = typeof geo.DEFAULT_NEAREST_MAX_KM === 'number' ? geo.DEFAULT_NEAREST_MAX_KM : 60;
        var near = findNearestNonAirportCity(geo, group.lat, group.lng, maxKm) ||
          (typeof geo.findNearestCity === 'function' ? geo.findNearestCity(group.lat, group.lng) : null);
        var nearCity = near && near.city && typeof near.city === 'object' ? near.city : near;
        if (nearCity) {
          fallbackCount++;
          resolved = normalizePlaceRecord(geo, nearCity, group.lat, group.lng);
          resolved.source = 'local-fallback';
          resolved.cacheable = false;
        }
      }

      if (resolved) {
        var isLocalFallback = resolved.source === 'local-fallback' || resolved.source === 'nearest_city';
        if (
          !fromCache &&
          !isLocalFallback &&
          resolved.cacheable !== false &&
          storageApi &&
          typeof storageApi.setGeocode === 'function'
        ) {
          try {
            await storageApi.setGeocode(group.cellKey, resolved);
          } catch (cacheWriteErr) {
            warnExif('geocode cache write failed (' + group.cellKey + ')', cacheWriteErr);
          }
        }

        for (var j = 0; j < group.photos.length; j++) {
          var photo = group.photos[j];
          var resolvedPlace = resolved.placeName || resolved.city || photo.placeName || photo.city || null;
          var resolvedCity = resolved.city || resolved.placeName || photo.city || photo.placeName || null;
          photo.placeName = resolvedPlace;
          photo.city = resolvedCity;
          photo.subPlace = resolved.subPlace !== undefined && resolved.subPlace !== null
            ? resolved.subPlace
            : (photo.subPlace || null);
          photo.region = resolved.region || photo.region || null;
          photo.country = resolved.country || photo.country || null;
          photo.countryCode = resolved.countryCode || photo.countryCode || null;
          photo.code = resolved.code || photo.code || null;
          photo.flag = resolved.flag || photo.flag || null;
          photo.placeLabel = resolved.placeLabel ||
            (photo.placeName && photo.country ? photo.placeName + ', ' + photo.country : photo.placeName || photo.country || null);
          photo.geocodeCellKey = group.cellKey;
          if (isLocalFallback) {
            photo.geocodeResolved = false;
            photo.geocodeSource = 'local-fallback';
          } else {
            photo.geocodeResolved = true;
            photo.geocodeSource = resolved.source || 'nominatim';
          }
          photo.updatedAt = new Date().toISOString();
        }
      }

      if (typeof opts.onProgress === 'function') {
        opts.onProgress({
          completedCells: gIdx + 1,
          totalCells: entries.length,
          cellKey: group.cellKey
        });
      }
    }

    return {
      photos: list,
      cellsProcessed: entries.length,
      cacheHits: cacheHits,
      networkCalls: networkCalls,
      fallbackCount: fallbackCount
    };
  }

  /**
   * Re-attempts reverse geocoding for any photos still carrying geocodeSource === 'local-fallback'.
   */
  async function retryFallbackGeocodes(photos, storageApi, opts) {
    var list = Array.isArray(photos) ? photos : [];
    var targets = [];
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      if (!p || p.deletedAt || !isValidLatLng(p.lat, p.lng)) continue;
      if (p.geocodeSource === 'local-fallback') {
        targets.push(p);
      }
    }
    if (targets.length === 0) {
      return {
        photos: list,
        retriedCount: 0,
        resolvedCount: 0,
        cellsProcessed: 0,
        cacheHits: 0,
        networkCalls: 0,
        fallbackCount: 0
      };
    }

    var retryOpts = Object.assign({}, opts || {}, { force: true });
    var res = await batchReverseGeocode(targets, storageApi, retryOpts);
    var resolvedCount = 0;
    for (var j = 0; j < targets.length; j++) {
      if (targets[j].geocodeResolved && targets[j].geocodeSource !== 'local-fallback') {
        resolvedCount++;
      }
    }

    return {
      photos: list,
      retriedCount: targets.length,
      resolvedCount: resolvedCount,
      cellsProcessed: res.cellsProcessed,
      cacheHits: res.cacheHits,
      networkCalls: res.networkCalls,
      fallbackCount: res.fallbackCount
    };
  }

  var api = {
    readFileBytes: readFileBytes,
    buildQuickPreFingerprint: buildQuickPreFingerprint,
    computeVisualSignature: computeVisualSignature,
    cosineSimilarity: cosineSimilarity,
    compressImageToBlobs: compressImageToBlobs,
    generateAiThumbFromBlob: generateAiThumbFromBlob,
    shouldApplyCameraClockOffset: shouldApplyCameraClockOffset,
    processPhotoFile: processPhotoFile,
    batchReverseGeocode: batchReverseGeocode,
    retryFallbackGeocodes: retryFallbackGeocodes,
    normalizeExifDate: normalizeExifDate
  };

  root.ViajeExif = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

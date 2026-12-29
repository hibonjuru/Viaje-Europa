/* ==========================================================================
   Viaje Europa · ZIP Importer (Lazy JSZip Entry Reader)
   Global API: globalThis.ViajeZip
   ========================================================================== */

(function (root) {
  'use strict';

  var JSZIP_CDN_URL = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';
  var jsZipLoaderPromise = null;

  var SUPPORTED_PHOTO_EXTENSIONS = {
    jpg: true,
    jpeg: true,
    heic: true,
    heif: true,
    png: true,
    webp: true,
    avif: true,
    tif: true,
    tiff: true,
    cr2: true,
    cr3: true,
    nef: true,
    arw: true,
    raf: true,
    dng: true,
    orf: true,
    rw2: true,
    pef: true,
    srw: true
  };

  var MIME_BY_EXT = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    heic: 'image/heic',
    heif: 'image/heic',
    png: 'image/png',
    webp: 'image/webp',
    avif: 'image/avif',
    tif: 'image/tiff',
    tiff: 'image/tiff'
  };

  function getExtension(fileName) {
    if (!fileName || typeof fileName !== 'string') return '';
    var base = fileName.split(/[\\/]/).pop().trim();
    var dotIdx = base.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === base.length - 1) return '';
    return base.slice(dotIdx + 1).toLowerCase();
  }

  function isZipFile(file) {
    if (!file) return false;
    var name = String(file.name || file.fileName || '').trim();
    if (/\.zip$/i.test(name)) return true;
    var mime = String(file.type || '').trim().toLowerCase();
    return (
      mime === 'application/zip' ||
      mime === 'application/x-zip-compressed' ||
      mime === 'multipart/x-zip'
    );
  }

  function isSupportedPhotoEntry(entryPath) {
    if (!entryPath || typeof entryPath !== 'string') return false;
    var normalized = entryPath.trim();
    if (!normalized) return false;
    if (normalized.slice(-1) === '/' || normalized.slice(-1) === '\\') return false;
    if (/(?:^|[\\/])__MACOSX(?:[\\/]|$)/i.test(normalized)) return false;

    var parts = normalized.split(/[\\/]/);
    var base = parts[parts.length - 1];
    if (!base) return false;

    var lowerBase = base.toLowerCase();
    if (
      lowerBase.indexOf('._') === 0 ||
      lowerBase === '.ds_store' ||
      lowerBase === 'thumbs.db' ||
      lowerBase === 'desktop.ini'
    ) {
      return false;
    }

    var ext = getExtension(base);
    return Boolean(ext && SUPPORTED_PHOTO_EXTENSIONS[ext]);
  }

  function inferMimeFromName(fileName) {
    var ext = getExtension(fileName);
    if (ext && MIME_BY_EXT[ext]) {
      return MIME_BY_EXT[ext];
    }
    return 'application/octet-stream';
  }

  function loadJSZip(customLoader) {
    if (customLoader) {
      if (typeof customLoader.loadAsync === 'function') {
        return Promise.resolve(customLoader);
      }
      if (typeof customLoader === 'object' && customLoader.jszip && typeof customLoader.jszip.loadAsync === 'function') {
        return Promise.resolve(customLoader.jszip);
      }
      if (typeof customLoader === 'function') {
        return Promise.resolve(customLoader());
      }
    }

    if (root.JSZip && (typeof root.JSZip === 'function' || typeof root.JSZip.loadAsync === 'function')) {
      return Promise.resolve(root.JSZip);
    }
    if (jsZipLoaderPromise) return jsZipLoaderPromise;
    if (typeof document === 'undefined' || !document.head) {
      return Promise.reject(new Error('Cannot load JSZip without DOM document.'));
    }

    jsZipLoaderPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = JSZIP_CDN_URL;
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
        jsZipLoaderPromise = null;
        reject(new Error('Timed out loading JSZip from jsDelivr.'));
      }, 20000);
      script.onload = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        script.onload = null;
        script.onerror = null;
        if (root.JSZip && (typeof root.JSZip === 'function' || typeof root.JSZip.loadAsync === 'function')) {
          resolve(root.JSZip);
        } else {
          jsZipLoaderPromise = null;
          reject(new Error('JSZip loaded but global JSZip is missing.'));
        }
      };
      script.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        script.onload = null;
        script.onerror = null;
        jsZipLoaderPromise = null;
        reject(new Error('Failed to load JSZip from jsDelivr.'));
      };
      document.head.appendChild(script);
    });

    return jsZipLoaderPromise;
  }

  async function readZipBuffer(zipFile) {
    if (typeof ArrayBuffer !== 'undefined') {
      if (zipFile instanceof ArrayBuffer) return zipFile;
      if (zipFile instanceof Uint8Array || (ArrayBuffer.isView && ArrayBuffer.isView(zipFile))) {
        return zipFile;
      }
    }
    if (typeof zipFile.arrayBuffer === 'function') {
      return await zipFile.arrayBuffer();
    }
    if (typeof Response !== 'undefined') {
      return await new Response(zipFile).arrayBuffer();
    }
    throw new Error('Unable to read ZIP file buffer in this environment.');
  }

  function buildLazyEntry(entry, entryPath, zipFile) {
    var cleanBaseName = String(entryPath || '').split(/[\\/]/).pop().trim();
    var uncompressedSize = (entry._data && typeof entry._data.uncompressedSize === 'number')
      ? entry._data.uncompressedSize
      : 0;
    var lastMod = (entry.date instanceof Date && !isNaN(entry.date.getTime()))
      ? entry.date.getTime()
      : ((zipFile && typeof zipFile.lastModified === 'number' && Number.isFinite(zipFile.lastModified))
        ? zipFile.lastModified
        : Date.now());
    var mime = inferMimeFromName(cleanBaseName);

    return {
      entryPath: entryPath,
      name: cleanBaseName,
      size: uncompressedSize,
      lastModified: lastMod,
      mime: mime,
      readFile: async function () {
        var u8 = await entry.async('uint8array');
        if (typeof Blob !== 'undefined') {
          var blob = new Blob([u8], { type: mime });
          if (typeof File === 'function') {
            try {
              return new File([blob], cleanBaseName, { type: mime, lastModified: lastMod });
            } catch (_e) {
              /* fallback below */
            }
          }
          blob.name = cleanBaseName;
          blob.lastModified = lastMod;
          return blob;
        }
        return {
          name: cleanBaseName,
          type: mime,
          size: u8 ? u8.byteLength : uncompressedSize,
          lastModified: lastMod,
          arrayBuffer: async function () {
            return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
          }
        };
      },
      readBytes: async function () {
        return entry.async('uint8array');
      }
    };
  }

  async function openZipEntries(zipFile, opts) {
    if (!zipFile) {
      throw new TypeError('No ZIP file provided to openZipEntries.');
    }
    var options = opts || {};
    var JSZipLib = options.jszip || (await loadJSZip(options.jszipLoader));
    if (!JSZipLib || typeof JSZipLib.loadAsync !== 'function') {
      throw new Error('JSZip library with loadAsync() is required.');
    }

    var buffer = await readZipBuffer(zipFile);
    var zip = await JSZipLib.loadAsync(buffer);
    var fileMap = (zip && zip.files) ? zip.files : {};
    var keys = Object.keys(fileMap);

    var totalEntries = 0;
    var skippedEntries = 0;
    var entries = [];

    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var entry = fileMap[key];
      if (!entry || entry.dir) continue;

      var entryPath = entry.name || key;
      totalEntries += 1;

      if (!isSupportedPhotoEntry(entryPath)) {
        skippedEntries += 1;
        continue;
      }

      entries.push(buildLazyEntry(entry, entryPath, zipFile));
    }

    entries.sort(function (a, b) {
      var cmp = String(a.name || '').localeCompare(String(b.name || ''));
      if (cmp !== 0) return cmp;
      return String(a.entryPath || '').localeCompare(String(b.entryPath || ''));
    });

    return {
      totalEntries: totalEntries,
      skippedEntries: skippedEntries,
      entries: entries
    };
  }

  var api = {
    isZipFile: isZipFile,
    isSupportedPhotoEntry: isSupportedPhotoEntry,
    inferMimeFromName: inferMimeFromName,
    loadJSZip: loadJSZip,
    openZipEntries: openZipEntries,
    JSZIP_CDN_URL: JSZIP_CDN_URL
  };

  root.ViajeZip = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.ViajeZip;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

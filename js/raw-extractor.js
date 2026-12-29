(function (global) {
  'use strict';

  const ViajeGeo =
    global.ViajeGeo ||
    (typeof require === 'function' ? require('./geo-data.js') : null);

  const RAW_EXTENSIONS = [
    'cr2',
    'cr3',
    'nef',
    'arw',
    'dng',
    'raf',
    'orf',
    'rw2',
    'pef',
    'srw'
  ];

  function toUint8Array(input) {
    if (!input) return new Uint8Array(0);
    if (input instanceof Uint8Array) return input;
    if (typeof ArrayBuffer !== 'undefined') {
      if (input instanceof ArrayBuffer) return new Uint8Array(input);
      if (ArrayBuffer.isView(input)) {
        return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
      }
    }
    if (Array.isArray(input)) return new Uint8Array(input);
    return new Uint8Array(0);
  }

  function getFileExtension(name) {
    if (!name || typeof name !== 'string') return '';
    const base = name.split(/[\\/]/).pop().trim();
    const dotIdx = base.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === base.length - 1) return '';
    return base.slice(dotIdx + 1).toLowerCase();
  }

  function isRawFilename(name) {
    const ext = getFileExtension(name);
    return RAW_EXTENSIONS.includes(ext);
  }

  function asciiAt(bytes, offset, length) {
    if (offset < 0 || offset + length > bytes.length) return '';
    let out = '';
    for (let i = 0; i < length; i++) {
      out += String.fromCharCode(bytes[offset + i]);
    }
    return out;
  }

  function readU16BE(bytes, off) {
    return (bytes[off] << 8) | bytes[off + 1];
  }

  function readU16LE(bytes, off) {
    return bytes[off] | (bytes[off + 1] << 8);
  }

  function readU32BE(bytes, off) {
    return (
      ((bytes[off] << 24) >>> 0) |
      (bytes[off + 1] << 16) |
      (bytes[off + 2] << 8) |
      bytes[off + 3]
    ) >>> 0;
  }

  function readU32LE(bytes, off) {
    return (
      bytes[off] |
      (bytes[off + 1] << 8) |
      (bytes[off + 2] << 16) |
      ((bytes[off + 3] << 24) >>> 0)
    ) >>> 0;
  }

  function detectFormatFromBytes(rawBytes, fileName, mimeType) {
    const bytes = toUint8Array(rawBytes);
    const extHint = getFileExtension(fileName || '');
    const mimeHint = String(mimeType || '').toLowerCase();

    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { formatLabel: 'JPEG', ext: 'jpg', isRaw: false, mime: 'image/jpeg' };
    }

    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return { formatLabel: 'PNG', ext: 'png', isRaw: false, mime: 'image/png' };
    }

    if (
      bytes.length >= 12 &&
      asciiAt(bytes, 0, 4) === 'RIFF' &&
      asciiAt(bytes, 8, 4) === 'WEBP'
    ) {
      return { formatLabel: 'WEBP', ext: 'webp', isRaw: false, mime: 'image/webp' };
    }

    if (bytes.length >= 15 && asciiAt(bytes, 0, 15) === 'FUJIFILMCCD-RAW') {
      return {
        formatLabel: 'RAW (.RAF)',
        ext: 'raf',
        isRaw: true,
        mime: 'image/x-fuji-raf'
      };
    }

    if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') {
      const brand = asciiAt(bytes, 8, 4);
      if (brand === 'crx ') {
        return {
          formatLabel: 'RAW (.CR3)',
          ext: 'cr3',
          isRaw: true,
          mime: 'image/x-canon-cr3'
        };
      }
      const brandLower = brand.toLowerCase();
      if (['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heis'].includes(brandLower)) {
        return { formatLabel: 'HEIC', ext: 'heic', isRaw: false, mime: 'image/heic' };
      }
      if (brandLower === 'avif' || brandLower === 'avis') {
        return { formatLabel: 'AVIF', ext: 'avif', isRaw: false, mime: 'image/avif' };
      }
    }

    // TIFF-based RAWs and standard TIFF
    const isTiffLE =
      bytes.length >= 4 &&
      bytes[0] === 0x49 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x2a &&
      bytes[3] === 0x00;
    const isTiffBE =
      bytes.length >= 4 &&
      bytes[0] === 0x4d &&
      bytes[1] === 0x4d &&
      bytes[2] === 0x00 &&
      bytes[3] === 0x2a;
    const isOrf =
      bytes.length >= 4 &&
      bytes[0] === 0x49 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x52 &&
      (bytes[3] === 0x4f || bytes[3] === 0x53);
    const isRw2 =
      bytes.length >= 4 &&
      bytes[0] === 0x49 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x55 &&
      bytes[3] === 0x00;

    if (isTiffLE && bytes.length >= 12 && asciiAt(bytes, 8, 2) === 'CR' && bytes[10] === 2) {
      return { formatLabel: 'RAW (.CR2)', ext: 'cr2', isRaw: true, mime: 'image/x-canon-cr2' };
    }
    if (isOrf) {
      return { formatLabel: 'RAW (.ORF)', ext: 'orf', isRaw: true, mime: 'image/x-olympus-orf' };
    }
    if (isRw2) {
      return { formatLabel: 'RAW (.RW2)', ext: 'rw2', isRaw: true, mime: 'image/x-panasonic-rw2' };
    }
    if (isTiffLE || isTiffBE) {
      if (RAW_EXTENSIONS.includes(extHint)) {
        return {
          formatLabel: `RAW (.${extHint.toUpperCase()})`,
          ext: extHint,
          isRaw: true,
          mime: mimeHint || `image/x-${extHint}`
        };
      }
      return {
        formatLabel: 'TIFF / RAW',
        ext: extHint || 'tif',
        isRaw: false,
        mime: 'image/tiff'
      };
    }

    if (RAW_EXTENSIONS.includes(extHint)) {
      return {
        formatLabel: `RAW (.${extHint.toUpperCase()})`,
        ext: extHint,
        isRaw: true,
        mime: mimeHint || `image/x-${extHint}`
      };
    }

    if (extHint === 'jpg' || extHint === 'jpeg' || mimeHint.includes('jpeg')) {
      return { formatLabel: 'JPEG', ext: 'jpg', isRaw: false, mime: 'image/jpeg' };
    }
    if (extHint === 'png' || mimeHint.includes('png')) {
      return { formatLabel: 'PNG', ext: 'png', isRaw: false, mime: 'image/png' };
    }
    if (extHint === 'webp' || mimeHint.includes('webp')) {
      return { formatLabel: 'WEBP', ext: 'webp', isRaw: false, mime: 'image/webp' };
    }
    if (extHint === 'heic' || extHint === 'heif' || mimeHint.includes('heic')) {
      return { formatLabel: 'HEIC', ext: 'heic', isRaw: false, mime: 'image/heic' };
    }

    return {
      formatLabel: extHint ? extHint.toUpperCase() : 'DESCONOCIDO',
      ext: extHint,
      isRaw: false,
      mime: mimeHint || 'application/octet-stream'
    };
  }

  function findJpegEndStructured(bytes, start) {
    if (
      start + 3 >= bytes.length ||
      bytes[start] !== 0xff ||
      bytes[start + 1] !== 0xd8 ||
      bytes[start + 2] !== 0xff
    ) {
      return -1;
    }

    let cur = start + 2;
    const len = bytes.length;

    while (cur + 1 < len) {
      while (cur < len && bytes[cur] === 0xff) {
        cur += 1;
      }
      if (cur >= len) break;

      const marker = bytes[cur];
      cur += 1;

      if (marker === 0xd9) {
        return cur;
      }
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0xd8) {
        continue;
      }

      if (cur + 2 > len) break;
      const segLen = readU16BE(bytes, cur);
      if (segLen < 2 || cur + segLen > len) {
        return -1;
      }
      cur += segLen;

      if (marker === 0xda) {
        // Entropy-coded scan data until unescaped 0xFF marker
        while (cur + 1 < len) {
          if (bytes[cur] === 0xff) {
            const next = bytes[cur + 1];
            if (next === 0x00 || next === 0xff || (next >= 0xd0 && next <= 0xd7)) {
              cur += next === 0xff ? 1 : 2;
              continue;
            }
            if (next === 0xd9) {
              return cur + 2;
            }
            break;
          }
          cur += 1;
        }
      } else if (cur < len && bytes[cur] !== 0xff) {
        return -1;
      }
    }

    return -1;
  }

  function findJpegEndDepthTracked(bytes, start) {
    if (
      start + 3 >= bytes.length ||
      bytes[start] !== 0xff ||
      bytes[start + 1] !== 0xd8 ||
      bytes[start + 2] !== 0xff
    ) {
      return -1;
    }

    let depth = 1;
    let i = start + 3;
    const len = bytes.length;

    while (i + 1 < len) {
      if (bytes[i] === 0xff) {
        const m = bytes[i + 1];
        if (m === 0xd8 && i + 2 < len && bytes[i + 2] === 0xff) {
          depth += 1;
          i += 3;
          continue;
        }
        if (m === 0xd9) {
          depth -= 1;
          if (depth === 0) {
            return i + 2;
          }
          i += 2;
          continue;
        }
      }
      i += 1;
    }

    return -1;
  }

  function inspectJpegCandidate(rawSlice) {
    const slice = toUint8Array(rawSlice);
    const base = {
      valid: false,
      hasSof: false,
      structurallyValid: false,
      sofMarker: null,
      precision: null,
      width: 0,
      height: 0,
      components: 0,
      pixels: 0,
      byteLength: slice.length
    };
    if (slice.length < 12 || slice[0] !== 0xff || slice[1] !== 0xd8 || slice[2] !== 0xff) {
      return base;
    }

    let pos = 2;
    while (pos + 1 < slice.length) {
      if (slice[pos] !== 0xff) {
        return base;
      }
      while (pos < slice.length && slice[pos] === 0xff) {
        pos += 1;
      }
      if (pos >= slice.length) break;

      const marker = slice[pos++];
      if (marker === 0x00 || marker === 0x01 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (marker === 0xd9 || marker === 0xda) {
        return Object.assign({}, base, { structurallyValid: true });
      }
      if (pos + 2 > slice.length) {
        return base;
      }
      const segLen = readU16BE(slice, pos);
      if (segLen < 2 || pos + segLen > slice.length) {
        return base;
      }

      const isSof =
        marker >= 0xc0 &&
        marker <= 0xcf &&
        marker !== 0xc4 &&
        marker !== 0xc8 &&
        marker !== 0xcc;

      if (isSof) {
        if (segLen < 8 || pos + 8 > slice.length) {
          return Object.assign({}, base, { hasSof: true, sofMarker: marker });
        }
        const precision = slice[pos + 2];
        const height = readU16BE(slice, pos + 3);
        const width = readU16BE(slice, pos + 5);
        const components = slice[pos + 7];
        const isBrowserSof = marker === 0xc0 || marker === 0xc1 || marker === 0xc2;
        const valid =
          isBrowserSof &&
          precision === 8 &&
          (components === 3 || components === 1) &&
          width > 0 &&
          height > 0;

        return {
          valid,
          hasSof: true,
          structurallyValid: true,
          sofMarker: marker,
          precision,
          width,
          height,
          components,
          pixels: width * height,
          byteLength: slice.length
        };
      }

      pos += segLen;
    }

    return base;
  }

  function scanJpegCandidatesInRange(bytes, startOffset, endOffset, minBytes) {
    const start = Math.max(0, startOffset || 0);
    const end = Math.min(bytes.length, endOffset === undefined ? bytes.length : endOffset);
    const minFallbackLen = minBytes === undefined ? 2048 : minBytes;
    const candidates = [];

    for (let i = start; i + 4 < end; i++) {
      if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) {
        let jpegEnd = findJpegEndStructured(bytes, i);
        if (jpegEnd < 0 || jpegEnd > end) {
          jpegEnd = findJpegEndDepthTracked(bytes, i);
        }
        if (jpegEnd > i && jpegEnd <= end) {
          const slice = bytes.subarray(i, jpegEnd);
          const info = inspectJpegCandidate(slice);

          if (info.hasSof && !info.valid) {
            // Strictly reject SOF3 lossless Bayer RAW / 12-16bit / non-browser JPEGs and skip past stream
            if (slice.length > 256) {
              i = jpegEnd - 1;
            }
            continue;
          }

          const minRequired = info.valid ? 256 : minFallbackLen;
          if (slice.length > minRequired && (info.valid || info.structurallyValid)) {
            candidates.push({
              bytes: slice,
              startOffset: i,
              endOffset: jpegEnd,
              source: 'scan',
              info
            });
          }

          if (slice.length > minFallbackLen) {
            i = jpegEnd - 1;
          }
        }
      }
    }

    return candidates;
  }

  function rankJpegCandidates(candidates) {
    if (!Array.isArray(candidates) || candidates.length === 0) return [];
    const seenOffsets = new Set();
    const unique = [];

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!c || !c.bytes || c.bytes.length < 16) continue;
      const info = c.info || inspectJpegCandidate(c.bytes);
      if (info.hasSof && !info.valid) continue;
      if (!info.valid && !info.structurallyValid) continue;
      const key = c.startOffset >= 0 ? `${c.startOffset}:${c.bytes.length}` : `len:${c.bytes.length}:${unique.length}`;
      if (seenOffsets.has(key)) continue;
      seenOffsets.add(key);
      unique.push({
        bytes: c.bytes,
        startOffset: c.startOffset,
        endOffset: c.endOffset,
        source: c.source || 'scan',
        info
      });
    }

    const sofValid = unique.filter((c) => c.info.valid);
    const pool = sofValid.length > 0 ? sofValid : unique;

    pool.sort((a, b) => {
      const pxDiff = (b.info.pixels || 0) - (a.info.pixels || 0);
      if (pxDiff !== 0) return pxDiff;
      return b.bytes.length - a.bytes.length;
    });

    return pool;
  }

  function parseIfdWithNext(bytes, tiffStart, ifdRelOffset, le) {
    const tags = {};
    let nextIfdOffset = 0;
    const absOffset = tiffStart + ifdRelOffset;
    if (absOffset < tiffStart || absOffset + 2 > bytes.length) {
      return { tags, nextIfdOffset };
    }

    const entryCount = le ? readU16LE(bytes, absOffset) : readU16BE(bytes, absOffset);
    if (entryCount > 512) {
      return { tags, nextIfdOffset };
    }

    for (let i = 0; i < entryCount; i++) {
      const entryOffset = absOffset + 2 + i * 12;
      if (entryOffset + 12 > bytes.length) break;
      const tagId = le ? readU16LE(bytes, entryOffset) : readU16BE(bytes, entryOffset);
      tags[tagId] = readExifValue(bytes, tiffStart, entryOffset, le);
    }

    const nextOffPos = absOffset + 2 + entryCount * 12;
    if (nextOffPos + 4 <= bytes.length) {
      nextIfdOffset = le ? readU32LE(bytes, nextOffPos) : readU32BE(bytes, nextOffPos);
    }

    return { tags, nextIfdOffset };
  }

  function sliceTiffJpegCandidate(bytes, absStart, hintedLen, source) {
    if (
      absStart < 0 ||
      absStart + 12 > bytes.length ||
      bytes[absStart] !== 0xff ||
      bytes[absStart + 1] !== 0xd8 ||
      bytes[absStart + 2] !== 0xff
    ) {
      return null;
    }

    let absEnd = -1;
    if (typeof hintedLen === 'number' && hintedLen > 12 && absStart + hintedLen <= bytes.length) {
      absEnd = absStart + hintedLen;
    } else {
      absEnd = findJpegEndStructured(bytes, absStart);
      if (absEnd < 0) absEnd = findJpegEndDepthTracked(bytes, absStart);
    }

    if (absEnd <= absStart + 12 || absEnd > bytes.length) return null;
    const slice = bytes.subarray(absStart, absEnd);
    const info = inspectJpegCandidate(slice);
    if (info.hasSof && !info.valid) return null;
    if (!info.valid && !info.structurallyValid) return null;

    return {
      bytes: slice,
      startOffset: absStart,
      endOffset: absEnd,
      source,
      info
    };
  }

  function extractTiffIfdJpegCandidates(rawBytes) {
    const bytes = toUint8Array(rawBytes);
    if (bytes.length < 16) return [];

    const endian = asciiAt(bytes, 0, 2);
    if (endian !== 'II' && endian !== 'MM') return [];
    const le = endian === 'II';
    const magic = le ? readU16LE(bytes, 2) : readU16BE(bytes, 2);
    const isOrfMagic = endian === 'II' && (magic === 0x4f52 || magic === 0x5352);
    if (magic !== 42 && !isOrfMagic) return [];

    const ifd0Rel = le ? readU32LE(bytes, 4) : readU32BE(bytes, 4);
    const queue = [ifd0Rel];
    const visited = new Set();
    const candidates = [];

    while (queue.length > 0 && visited.size < 32) {
      const relOff = queue.shift();
      if (typeof relOff !== 'number' || relOff <= 0 || relOff >= bytes.length || visited.has(relOff)) {
        continue;
      }
      visited.add(relOff);

      const { tags, nextIfdOffset } = parseIfdWithNext(bytes, 0, relOff, le);
      if (nextIfdOffset > 0 && nextIfdOffset < bytes.length && !visited.has(nextIfdOffset)) {
        queue.push(nextIfdOffset);
      }

      // Walk SubIFDs (0x014A)
      if (tags[0x014a] !== undefined && tags[0x014a] !== null) {
        const subOffsets = Array.isArray(tags[0x014a]) ? tags[0x014a] : [tags[0x014a]];
        for (let s = 0; s < subOffsets.length; s++) {
          const subOff = subOffsets[s];
          if (typeof subOff === 'number' && subOff > 0 && subOff < bytes.length && !visited.has(subOff)) {
            queue.push(subOff);
          }
        }
      }

      // Check JPEGInterchangeFormat (0x0201) + JPEGInterchangeFormatLength (0x0202)
      if (typeof tags[0x0201] === 'number') {
        const jpegLen = typeof tags[0x0202] === 'number' ? tags[0x0202] : 0;
        const cand = sliceTiffJpegCandidate(bytes, tags[0x0201], jpegLen, 'tiff-jpeg-ifd');
        if (cand) candidates.push(cand);
      }

      // Check StripOffsets (0x0111) + StripByteCounts (0x0117)
      if (tags[0x0111] !== undefined && tags[0x0111] !== null) {
        const offsets = Array.isArray(tags[0x0111]) ? tags[0x0111] : [tags[0x0111]];
        const counts = Array.isArray(tags[0x0117])
          ? tags[0x0117]
          : (typeof tags[0x0117] === 'number' ? [tags[0x0117]] : []);

        if (offsets.length > 0 && typeof offsets[0] === 'number') {
          let totalLen = counts.length > 0 && typeof counts[0] === 'number' ? counts[0] : 0;
          if (offsets.length > 1 && counts.length === offsets.length) {
            let contiguous = true;
            let sum = counts[0] || 0;
            for (let k = 1; k < offsets.length; k++) {
              if (offsets[k] !== offsets[k - 1] + counts[k - 1]) {
                contiguous = false;
                break;
              }
              sum += counts[k] || 0;
            }
            if (contiguous) totalLen = sum;
          }
          const cand = sliceTiffJpegCandidate(bytes, offsets[0], totalLen, 'tiff-strip-ifd');
          if (cand) candidates.push(cand);
        }
      }
    }

    return rankJpegCandidates(candidates);
  }

  function findCr3PreviewCandidates(bytes) {
    const MAX_CR3_BOX_DEPTH = 32;
    const containerTypes = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'uuid', 'meta']);
    const collected = [];

    function walkBoxes(start, end, depth) {
      if (depth > MAX_CR3_BOX_DEPTH) return;
      let pos = start;
      while (pos + 8 <= end) {
        let boxSize = readU32BE(bytes, pos);
        const boxType = asciiAt(bytes, pos + 4, 4);
        let headerSize = 8;

        if (boxSize === 1) {
          if (pos + 16 > end) break;
          const hi = readU32BE(bytes, pos + 8);
          const lo = readU32BE(bytes, pos + 12);
          boxSize = hi * 4294967296 + lo;
          headerSize = 16;
        } else if (boxSize === 0) {
          boxSize = end - pos;
        }

        if (boxSize < headerSize || pos + boxSize > end) break;

        const payloadStart = pos + headerSize;
        const payloadEnd = pos + boxSize;

        if (boxType === 'PRVW' || boxType === 'THMB') {
          const found = scanJpegCandidatesInRange(bytes, payloadStart, payloadEnd, 2048);
          for (let i = 0; i < found.length; i++) {
            collected.push(found[i]);
          }
        } else if (containerTypes.has(boxType)) {
          let childStart = payloadStart;
          if (boxType === 'uuid') childStart += 16;
          else if (boxType === 'meta') childStart += 4;
          if (childStart + 8 <= payloadEnd) {
            walkBoxes(childStart, payloadEnd, depth + 1);
          }
        }

        pos += boxSize;
      }
    }

    walkBoxes(0, bytes.length, 0);
    return rankJpegCandidates(collected);
  }

  function extractEmbeddedJpegCandidates(rawBytes) {
    const bytes = toUint8Array(rawBytes);
    if (bytes.length < 64) return [];

    // 1. Fujifilm .RAF direct JPEG header offset (bytes 84..91)
    if (bytes.length >= 92 && asciiAt(bytes, 0, 15) === 'FUJIFILMCCD-RAW') {
      const jpegOffset = readU32BE(bytes, 84);
      const jpegLen = readU32BE(bytes, 88);
      const rafCand = sliceTiffJpegCandidate(bytes, jpegOffset, jpegLen, 'raf-header');
      if (rafCand && rafCand.bytes.length > 512) {
        return [rafCand.bytes];
      }
    }

    // 2. Canon .CR3 ISO BMFF PRVW/THMB boxes
    if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp' && asciiAt(bytes, 8, 4) === 'crx ') {
      const cr3Candidates = findCr3PreviewCandidates(bytes);
      if (cr3Candidates.length > 0) {
        return cr3Candidates.map((c) => c.bytes);
      }
    }

    // 3. TIFF IFD reader (Canon .CR2 IFD0/IFD1, DNG SubIFDs, NEF, ARW, etc.) + full-range SOF-validated scan
    const ifdCandidates = extractTiffIfdJpegCandidates(bytes);
    const scanCandidates = scanJpegCandidatesInRange(bytes, 0, bytes.length, 2048);
    const ranked = rankJpegCandidates(ifdCandidates.concat(scanCandidates));
    return ranked.map((c) => c.bytes);
  }

  function extractEmbeddedJpeg(rawBytes) {
    const candidates = extractEmbeddedJpegCandidates(rawBytes);
    return candidates.length > 0 ? candidates[0] : null;
  }

  function readExifValue(bytes, tiffStart, entryOffset, le) {
    const type = le ? readU16LE(bytes, entryOffset + 2) : readU16BE(bytes, entryOffset + 2);
    const count = le ? readU32LE(bytes, entryOffset + 4) : readU32BE(bytes, entryOffset + 4);
    const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
    const unitSize = typeSizes[type] || 1;
    const totalBytes = count * unitSize;

    let valueOffset = entryOffset + 8;
    if (totalBytes > 4) {
      const relOffset = le ? readU32LE(bytes, entryOffset + 8) : readU32BE(bytes, entryOffset + 8);
      valueOffset = tiffStart + relOffset;
    }

    if (valueOffset < 0 || valueOffset + totalBytes > bytes.length) return null;

    if (type === 2) {
      // ASCII
      let str = '';
      for (let i = 0; i < count; i++) {
        const ch = bytes[valueOffset + i];
        if (ch === 0) break;
        str += String.fromCharCode(ch);
      }
      return str.trim();
    }

    if (type === 3) {
      // SHORT
      if (count === 1) return le ? readU16LE(bytes, valueOffset) : readU16BE(bytes, valueOffset);
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push(le ? readU16LE(bytes, valueOffset + i * 2) : readU16BE(bytes, valueOffset + i * 2));
      }
      return arr;
    }

    if (type === 4) {
      // LONG
      if (count === 1) return le ? readU32LE(bytes, valueOffset) : readU32BE(bytes, valueOffset);
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push(le ? readU32LE(bytes, valueOffset + i * 4) : readU32BE(bytes, valueOffset + i * 4));
      }
      return arr;
    }

    if (type === 5 || type === 10) {
      // RATIONAL / SRATIONAL
      const readVal = (off) => {
        let num = le ? readU32LE(bytes, off) : readU32BE(bytes, off);
        let den = le ? readU32LE(bytes, off + 4) : readU32BE(bytes, off + 4);
        if (type === 10) {
          num = num | 0;
          den = den | 0;
        }
        return { num, den, value: den ? num / den : 0 };
      };
      if (count === 1) return readVal(valueOffset);
      const arr = [];
      for (let i = 0; i < count; i++) {
        arr.push(readVal(valueOffset + i * 8));
      }
      return arr;
    }

    return null;
  }

  function parseIfd(bytes, tiffStart, ifdRelOffset, le) {
    return parseIfdWithNext(bytes, tiffStart, ifdRelOffset, le).tags;
  }

  function formatExifDate(str, tzOffset) {
    if (!str || typeof str !== 'string') return null;
    const m = str.trim().match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (!m) return null;
    const year = Number(m[1]);
    if (year < 1990 || year > 2099) return null;
    const base = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
    if (tzOffset && /^[+-]\d{2}:\d{2}$/.test(String(tzOffset).trim())) {
      return `${base}${String(tzOffset).trim()}`;
    }
    return base;
  }

  function formatExposure(rat) {
    if (!rat || typeof rat.value !== 'number' || rat.value <= 0) return null;
    if (rat.value >= 1) {
      return `${Number(rat.value.toFixed(1))}s`;
    }
    const inv = Math.round(1 / rat.value);
    return inv > 1 ? `1/${inv}s` : `${Number(rat.value.toFixed(2))}s`;
  }

  function dmsArrayToDecimal(arr, ref) {
    if (!Array.isArray(arr) || arr.length < 3) return null;
    const d = Number(arr[0].value);
    const m = Number(arr[1].value);
    const s = Number(arr[2].value);
    if (!Number.isFinite(d) || !Number.isFinite(m) || !Number.isFinite(s)) return null;
    let dec = d + m / 60 + s / 3600;
    const r = String(ref || '').toUpperCase();
    if (r === 'S' || r === 'W') dec = -Math.abs(dec);
    return Number(dec.toFixed(6));
  }

  function parseTiffHeaderAt(bytes, tiffStart) {
    if (tiffStart < 0 || tiffStart + 8 > bytes.length) return null;
    const endian = asciiAt(bytes, tiffStart, 2);
    if (endian !== 'II' && endian !== 'MM') return null;
    const le = endian === 'II';
    const magic = le ? readU16LE(bytes, tiffStart + 2) : readU16BE(bytes, tiffStart + 2);
    if (magic !== 42) return null;

    const ifd0Rel = le ? readU32LE(bytes, tiffStart + 4) : readU32BE(bytes, tiffStart + 4);
    const ifd0 = parseIfd(bytes, tiffStart, ifd0Rel, le);

    let exifIfd = {};
    if (typeof ifd0[0x8769] === 'number') {
      exifIfd = parseIfd(bytes, tiffStart, ifd0[0x8769], le);
    }

    let gpsIfd = {};
    if (typeof ifd0[0x8825] === 'number') {
      gpsIfd = parseIfd(bytes, tiffStart, ifd0[0x8825], le);
    }

    return { ifd0, exifIfd, gpsIfd };
  }

  function findTiffRegions(bytes) {
    const regions = [];

    // 1. Direct TIFF header at byte 0
    if (
      bytes.length >= 8 &&
      ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
        (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
    ) {
      regions.push(0);
    }

    // 2. JPEG APP1 Exif header
    if (bytes.length >= 16 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let cur = 2;
      while (cur + 4 < bytes.length) {
        if (bytes[cur] !== 0xff) break;
        const marker = bytes[cur + 1];
        if (marker === 0xda || marker === 0xd9) break;
        const segLen = readU16BE(bytes, cur + 2);
        if (segLen < 2 || cur + 2 + segLen > bytes.length) break;
        if (marker === 0xe1 && asciiAt(bytes, cur + 4, 6) === 'Exif\0\0') {
          regions.push(cur + 10);
        }
        cur += 2 + segLen;
      }
    }

    // 3. Scan for 'Exif\0\0' or CR3 'CMT1'..'CMT4' inside first 512 KB
    const scanLimit = Math.min(bytes.length - 14, 524288);
    for (let i = 0; i < scanLimit; i++) {
      if (
        bytes[i] === 0x45 &&
        bytes[i + 1] === 0x78 &&
        bytes[i + 2] === 0x69 &&
        bytes[i + 3] === 0x66 &&
        bytes[i + 4] === 0x00 &&
        bytes[i + 5] === 0x00
      ) {
        const candidate = i + 6;
        if (!regions.includes(candidate)) regions.push(candidate);
      } else if (
        bytes[i] === 0x43 &&
        bytes[i + 1] === 0x4d &&
        bytes[i + 2] === 0x54 &&
        bytes[i + 3] >= 0x31 &&
        bytes[i + 3] <= 0x34
      ) {
        const candidate = i + 4;
        if (!regions.includes(candidate)) regions.push(candidate);
      }
    }

    return regions;
  }

  function decodeXmlEntities(str) {
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
  }

  function extractXmpTag(xml, tagName) {
    const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const elemRe = new RegExp(`<${escaped}(?:\\s[^>]*)?>([^<]+)<\\/${escaped}>`, 'i');
    const elemMatch = xml.match(elemRe);
    if (elemMatch && elemMatch[1]) {
      return decodeXmlEntities(elemMatch[1].trim());
    }
    const attrRe = new RegExp(`${escaped}\\s*=\\s*["']([^"']+)["']`, 'i');
    const attrMatch = xml.match(attrRe);
    if (attrMatch && attrMatch[1]) {
      return decodeXmlEntities(attrMatch[1].trim());
    }
    return null;
  }

  function decodeUtf8Slice(bytes, start, end) {
    const slice = bytes.subarray(start, end);
    if (typeof TextDecoder !== 'undefined') {
      try {
        return new TextDecoder('utf-8', { fatal: false }).decode(slice);
      } catch (_err) {
        // fallback below
      }
    }
    let out = '';
    for (let i = 0; i < slice.length; i++) {
      const b = slice[i];
      out += b >= 9 && b <= 126 ? String.fromCharCode(b) : ' ';
    }
    return out;
  }

  function parseXmpMetadata(bytes) {
    const maxHead = Math.min(bytes.length, 524288);
    let text = decodeUtf8Slice(bytes, 0, maxHead);
    if (bytes.length > maxHead) {
      const tailStart = Math.max(maxHead, bytes.length - 262144);
      text += ' ' + decodeUtf8Slice(bytes, tailStart, bytes.length);
    }

    if (
      !text.includes('photoshop:') &&
      !text.includes('Iptc4xmpCore:') &&
      !text.includes('xmp:CreateDate') &&
      !text.includes('x:xmpmeta')
    ) {
      return null;
    }

    const city = extractXmpTag(text, 'photoshop:City');
    const country = extractXmpTag(text, 'photoshop:Country');
    const location = extractXmpTag(text, 'Iptc4xmpCore:Location');
    const createDate = extractXmpTag(text, 'xmp:CreateDate');

    if (!city && !country && !location && !createDate) return null;
    return { city, country, location, createDate };
  }

  function parseBasicExif(rawBytes) {
    const bytes = toUint8Array(rawBytes);
    const result = {
      takenAt: null,
      make: null,
      model: null,
      camera: null,
      focalLength: null,
      fNumber: null,
      exposureTime: null,
      iso: null,
      cameraSpecs: null,
      lat: null,
      lng: null,
      orientation: null,
      xmpCity: null,
      xmpCountry: null,
      xmpLocation: null,
      dateTag: null,
      dateTimeOriginal: null,
      createDate: null,
      modifyDate: null,
      xmpCreateDate: null,
      offsetTime: null
    };

    if (bytes.length < 16) return result;

    const regions = findTiffRegions(bytes);
    for (let i = 0; i < regions.length; i++) {
      const parsed = parseTiffHeaderAt(bytes, regions[i]);
      if (!parsed) continue;
      const { ifd0, exifIfd, gpsIfd } = parsed;

      if (!result.make && typeof ifd0[0x010f] === 'string' && ifd0[0x010f]) {
        result.make = ifd0[0x010f];
      }
      if (!result.model && typeof ifd0[0x0110] === 'string' && ifd0[0x0110]) {
        result.model = ifd0[0x0110];
      }
      if (result.orientation == null && typeof ifd0[0x0112] === 'number') {
        result.orientation = ifd0[0x0112];
      }

      const offsetTime = exifIfd[0x9011] || exifIfd[0x9010] || null;
      if (!result.offsetTime && typeof offsetTime === 'string') {
        result.offsetTime = offsetTime;
      }
      if (!result.dateTimeOriginal && typeof exifIfd[0x9003] === 'string') {
        result.dateTimeOriginal = formatExifDate(exifIfd[0x9003], exifIfd[0x9011] || null);
      }
      if (!result.createDate && typeof exifIfd[0x9004] === 'string') {
        result.createDate = formatExifDate(exifIfd[0x9004], exifIfd[0x9011] || offsetTime);
      }
      if (!result.modifyDate && typeof ifd0[0x0132] === 'string') {
        result.modifyDate = formatExifDate(ifd0[0x0132], exifIfd[0x9010] || null);
      }

      const rawDateTag = exifIfd[0x9003]
        ? 'DateTimeOriginal'
        : (exifIfd[0x9004] ? 'CreateDate' : (ifd0[0x0132] ? 'ModifyDate' : null));
      const rawDate = exifIfd[0x9003] || exifIfd[0x9004] || ifd0[0x0132];
      if (!result.takenAt && typeof rawDate === 'string') {
        const formatted = formatExifDate(rawDate, offsetTime);
        if (formatted) {
          result.takenAt = formatted;
          result.dateTag = rawDateTag;
        }
      }

      if (result.focalLength == null) {
        const fl = exifIfd[0x920a];
        if (fl && typeof fl.value === 'number' && fl.value > 0) {
          result.focalLength = Math.round(fl.value * 10) / 10;
        } else if (typeof exifIfd[0xa405] === 'number' && exifIfd[0xa405] > 0) {
          result.focalLength = exifIfd[0xa405];
        }
      }

      if (result.fNumber == null && exifIfd[0x829d] && exifIfd[0x829d].value > 0) {
        result.fNumber = Math.round(exifIfd[0x829d].value * 10) / 10;
      }

      if (!result.exposureTime && exifIfd[0x829a]) {
        result.exposureTime = formatExposure(exifIfd[0x829a]);
      }

      if (result.iso == null) {
        const isoVal = exifIfd[0x8827];
        if (typeof isoVal === 'number' && isoVal > 0) {
          result.iso = isoVal;
        } else if (Array.isArray(isoVal) && isoVal.length > 0 && isoVal[0] > 0) {
          result.iso = isoVal[0];
        }
      }

      if (result.lat == null && result.lng == null && gpsIfd[0x0002] && gpsIfd[0x0004]) {
        const lat = dmsArrayToDecimal(gpsIfd[0x0002], gpsIfd[0x0001]);
        const lng = dmsArrayToDecimal(gpsIfd[0x0004], gpsIfd[0x0003]);
        if (
          lat != null &&
          lng != null &&
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180 &&
          !(Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6)
        ) {
          result.lat = lat;
          result.lng = lng;
        }
      }
    }

    const xmp = parseXmpMetadata(bytes);
    if (xmp) {
      result.xmpCity = xmp.city || null;
      result.xmpCountry = xmp.country || null;
      result.xmpLocation = xmp.location || null;
      if (xmp.createDate) {
        const formattedXmpDate = formatExifDate(xmp.createDate, null);
        if (formattedXmpDate) {
          result.xmpCreateDate = formattedXmpDate;
        } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(xmp.createDate)) {
          result.xmpCreateDate = xmp.createDate;
        }
      }
      if (!result.takenAt && result.xmpCreateDate) {
        result.takenAt = result.xmpCreateDate;
        result.dateTag = 'xmp:CreateDate';
      }
    }

    if (result.make && result.model) {
      const mNorm = result.make.toLowerCase();
      const modNorm = result.model.toLowerCase();
      result.camera = modNorm.startsWith(mNorm)
        ? result.model
        : `${result.make} ${result.model}`;
    } else {
      result.camera = result.model || result.make || null;
    }

    const specParts = [];
    if (result.focalLength != null) specParts.push(`${result.focalLength}mm`);
    if (result.fNumber != null) specParts.push(`f/${result.fNumber}`);
    if (result.exposureTime) specParts.push(result.exposureTime);
    if (result.iso != null) specParts.push(`ISO ${result.iso}`);
    result.cameraSpecs = specParts.length > 0 ? specParts.join(' · ') : null;

    return result;
  }

  function isValidDateParts(y, mo, d, h, mi, s) {
    return (
      y >= 1990 &&
      y <= 2099 &&
      mo >= 1 &&
      mo <= 12 &&
      d >= 1 &&
      d <= 31 &&
      h >= 0 &&
      h <= 23 &&
      mi >= 0 &&
      mi <= 59 &&
      s >= 0 &&
      s <= 59
    );
  }

  function parseFilenameHints(fileName) {
    const base = String(fileName || '').split(/[\\/]/).pop().trim();
    const out = {
      takenAt: null,
      cityHint: null,
      placeName: null,
      city: null
    };
    if (!base) return out;

    // 1. Compact date-time: IMG_20261211_152010, IDG_20261227_182623_680, PXL_20261215_143022123
    let m = base.match(/(?:^|[^0-9])(20\d{2}|19\d{2})(\d{2})(\d{2})[_-](\d{2})(\d{2})(\d{2})(?:[^0-9]|$)/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      const h = Number(m[4]), mi = Number(m[5]), s = Number(m[6]);
      if (isValidDateParts(y, mo, d, h, mi, s)) {
        out.takenAt = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
      }
    }

    // 2. Separated date-time: WhatsApp Image 2026-12-11 at 16.05.12.jpeg, 2026-12-10_08-15-00.png
    if (!out.takenAt) {
      m = base.match(
        /(?:^|[^0-9])(20\d{2}|19\d{2})[-_. ](\d{2})[-_. ](\d{2})(?:[T _-]+| +at +)(\d{2})[-_.:](\d{2})[-_.:](\d{2})(?:[^0-9]|$)/i
      );
      if (m) {
        const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
        const h = Number(m[4]), mi = Number(m[5]), s = Number(m[6]);
        if (isValidDateParts(y, mo, d, h, mi, s)) {
          out.takenAt = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
        }
      }
    }

    // 3. Date only fallback: 2026-12-11
    if (!out.takenAt) {
      m = base.match(/(?:^|[^0-9])(20\d{2}|19\d{2})[-_.](\d{2})[-_.](\d{2})(?:[^0-9]|$)/);
      if (m) {
        const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
        if (isValidDateParts(y, mo, d, 12, 0, 0)) {
          out.takenAt = `${m[1]}-${m[2]}-${m[3]}T12:00:00`;
        }
      }
    }

    // 4. Match known city names and landmark aliases in filename
    if (ViajeGeo && Array.isArray(ViajeGeo.CITIES)) {
      const LANDMARK_ALIASES = [
        { term: 'sagrada familia', city: 'Barcelona' },
        { term: 'park guell', city: 'Barcelona' },
        { term: 'parc guell', city: 'Barcelona' },
        { term: 'la rambla', city: 'Barcelona' },
        { term: 'el born', city: 'Barcelona' },
        { term: 'coliseo', city: 'Roma' },
        { term: 'colosseo', city: 'Roma' },
        { term: 'vaticano', city: 'Roma' },
        { term: 'vatican', city: 'Roma' },
        { term: 'trastevere', city: 'Roma' },
        { term: 'fontana di trevi', city: 'Roma' },
        { term: 'torre eiffel', city: 'París' },
        { term: 'eiffel', city: 'París' },
        { term: 'louvre', city: 'París' },
        { term: 'montmartre', city: 'París' },
        { term: 'notre dame', city: 'París' },
        { term: 'retiro', city: 'Madrid' },
        { term: 'puerta del sol', city: 'Madrid' },
        { term: 'puerta de alcala', city: 'Madrid' },
        { term: 'big ben', city: 'Londres' },
        { term: 'westminster', city: 'Londres' },
        { term: 'tower bridge', city: 'Londres' }
      ];

      const stem = base.replace(/\.[^.]+$/, '');
      const splitStem = stem
        .replace(/[_\-]+/g, ' ')
        .replace(/([a-z\u00C0-\u024F])([A-Z\u00C0-\u024F])/g, '$1 $2')
        .replace(/([A-Z\u00C0-\u024F]+)([A-Z\u00C0-\u024F][a-z\u00C0-\u024F])/g, '$1 $2')
        .replace(/([a-zA-Z\u00C0-\u024F])(\d)/g, '$1 $2')
        .replace(/(\d)([a-zA-Z\u00C0-\u024F])/g, '$1 $2');
      const normStem = ViajeGeo.normalizeText(splitStem).replace(/[^a-z0-9]+/g, ' ').trim();
      const paddedStem = ` ${normStem} `;
      let bestMatch = null;
      let bestTermLen = 0;

      for (let i = 0; i < ViajeGeo.CITIES.length; i++) {
        const city = ViajeGeo.CITIES[i];
        const terms = [city.name].concat(city.aliases || []);
        for (let j = 0; j < terms.length; j++) {
          const normTerm = ViajeGeo.normalizeText(terms[j]).replace(/[^a-z0-9]+/g, ' ').trim();
          if (normTerm.length < 4) continue;
          if (paddedStem.includes(` ${normTerm} `) && normTerm.length > bestTermLen) {
            bestMatch = city;
            bestTermLen = normTerm.length;
          }
        }
      }

      for (let i = 0; i < LANDMARK_ALIASES.length; i++) {
        const entry = LANDMARK_ALIASES[i];
        const normTerm = ViajeGeo.normalizeText(entry.term).replace(/[^a-z0-9]+/g, ' ').trim();
        if (normTerm.length < 4) continue;
        if (paddedStem.includes(` ${normTerm} `) && normTerm.length > bestTermLen) {
          const targetCity =
            typeof ViajeGeo.findCityByName === 'function'
              ? ViajeGeo.findCityByName(entry.city)
              : null;
          if (targetCity) {
            bestMatch = targetCity;
            bestTermLen = normTerm.length;
          }
        }
      }

      if (bestMatch && bestMatch.isAirport && bestMatch.metroCity && typeof ViajeGeo.findCityByName === 'function') {
        const metro = ViajeGeo.findCityByName(bestMatch.metroCity);
        if (metro) bestMatch = metro;
      }

      if (bestMatch) {
        out.city = bestMatch;
        out.cityHint = bestMatch.name;
        out.placeName = bestMatch.name;
      }
    }

    return out;
  }

  const api = {
    RAW_EXTENSIONS,
    getFileExtension,
    isRawFilename,
    detectFormatFromBytes,
    inspectJpegCandidate,
    extractTiffIfdJpegCandidates,
    extractEmbeddedJpegCandidates,
    extractEmbeddedJpeg,
    parseBasicExif,
    parseFilenameHints
  };

  global.ViajeRaw = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);

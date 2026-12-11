(function (root) {
  'use strict';

  const NS = (root.OpenSignJpgToPdf = root.OpenSignJpgToPdf || {});

  const LIMITS = {
    maxFileBytes: 25 * 1024 * 1024,      // 25 MB per image
    maxBatchCount: 60,                    // Up to 60 images per PDF
    maxTotalBytes: 150 * 1024 * 1024,     // 150 MB combined batch limit
    maxDimensionPx: 14000,                // Max single edge pixels
    maxMegapixels: 80,                    // 80 MP ceiling to protect browser RAM
    allowedMimes: new Set(['image/jpeg', 'image/jpg', 'image/pjpeg', '']),
  };

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  /**
   * Verify JPEG SOI + marker header bytes (FF D8 FF).
   * Prevents renamed PNG, WebP, HEIC, or text files from passing as JPG.
   */
  function hasJpegMagicBytes(uint8) {
    return Boolean(
      uint8 &&
      uint8.length >= 4 &&
      uint8[0] === 0xFF &&
      uint8[1] === 0xD8 &&
      uint8[2] === 0xFF
    );
  }

  /**
   * Parse JPEG APP0 (JFIF DPI) and APP1 (EXIF Orientation + X/Y DPI).
   * Returns { orientation: 1..8, dpiX: number|null, dpiY: number|null }.
   */
  function parseJpegMetadata(buffer) {
    const meta = { orientation: 1, dpiX: null, dpiY: null };
    if (!buffer || buffer.byteLength < 12) return meta;

    try {
      const view = new DataView(buffer);
      if (view.getUint16(0, false) !== 0xFFD8) return meta;

      let offset = 2;
      const len = view.byteLength;

      while (offset + 4 <= len) {
        const marker = view.getUint16(offset, false);
        offset += 2;

        // Start of Scan (0xFFDA) or EOI (0xFFD9) — metadata ends here
        if (marker === 0xFFDA || marker === 0xFFD9) break;
        if ((marker & 0xFF00) !== 0xFF00) break;

        const segLen = view.getUint16(offset, false);
        if (segLen < 2 || offset + segLen > len) break;

        // APP0 — JFIF density
        if (marker === 0xFFE0 && segLen >= 14) {
          if (
            view.getUint8(offset + 2) === 0x4A && // 'J'
            view.getUint8(offset + 3) === 0x46 && // 'F'
            view.getUint8(offset + 4) === 0x49 && // 'I'
            view.getUint8(offset + 5) === 0x46 && // 'F'
            view.getUint8(offset + 6) === 0x00
          ) {
            const units = view.getUint8(offset + 9);
            const xDen = view.getUint16(offset + 10, false);
            const yDen = view.getUint16(offset + 12, false);
            if (units === 1 && xDen >= 36 && xDen <= 1200) {
              meta.dpiX = xDen;
              meta.dpiY = yDen >= 36 && yDen <= 1200 ? yDen : xDen;
            } else if (units === 2 && xDen >= 14 && xDen <= 480) {
              meta.dpiX = Math.round(xDen * 2.54);
              meta.dpiY = Math.round((yDen >= 14 ? yDen : xDen) * 2.54);
            }
          }
        }

        // APP1 — EXIF
        if (marker === 0xFFE1 && segLen >= 18) {
          if (
            view.getUint8(offset + 2) === 0x45 && // 'E'
            view.getUint8(offset + 3) === 0x78 && // 'x'
            view.getUint8(offset + 4) === 0x69 && // 'i'
            view.getUint8(offset + 5) === 0x66 && // 'f'
            view.getUint16(offset + 6, false) === 0x0000
          ) {
            const tiffStart = offset + 8;
            if (tiffStart + 8 <= len) {
              const byteOrder = view.getUint16(tiffStart, false);
              const little = byteOrder === 0x4949;
              if (little || byteOrder === 0x4D4D) {
                const firstIfdOffset = view.getUint32(tiffStart + 4, little);
                const ifdStart = tiffStart + firstIfdOffset;
                if (ifdStart + 2 <= len) {
                  const entries = view.getUint16(ifdStart, little);
                  let exifResUnit = 2; // default inches
                  let rawX = null;
                  let rawY = null;

                  for (let i = 0; i < entries; i++) {
                    const entOff = ifdStart + 2 + i * 12;
                    if (entOff + 12 > len) break;
                    const tag = view.getUint16(entOff, little);
                    if (tag === 0x0112) {
                      const val = view.getUint16(entOff + 8, little);
                      if (val >= 1 && val <= 8) meta.orientation = val;
                    } else if (tag === 0x0128) {
                      exifResUnit = view.getUint16(entOff + 8, little);
                    } else if (tag === 0x011A || tag === 0x011B) {
                      const valOff = tiffStart + view.getUint32(entOff + 8, little);
                      if (valOff + 8 <= len) {
                        const num = view.getUint32(valOff, little);
                        const den = view.getUint32(valOff + 4, little);
                        if (den > 0) {
                          const v = num / den;
                          if (tag === 0x011A) rawX = v;
                          else rawY = v;
                        }
                      }
                    }
                  }

                  if (rawX && rawX > 0) {
                    const factor = exifResUnit === 3 ? 2.54 : 1; // 3 = pixels/cm
                    const dx = Math.round(rawX * factor);
                    const dy = Math.round((rawY || rawX) * factor);
                    if (dx >= 36 && dx <= 1200) {
                      meta.dpiX = dx;
                      meta.dpiY = dy >= 36 && dy <= 1200 ? dy : dx;
                    }
                  }
                }
              }
            }
          }
        }

        offset += segLen;
      }
    } catch (_) {
      // Fallback safely to defaults on malformed EXIF segments
    }

    return meta;
  }

  /**
   * Decode an image Blob/File via HTMLImageElement to verify it is not corrupted
   * and retrieve its intrinsic pixel dimensions.
   */
  function decodeImageDimensions(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const w = img.naturalWidth || img.width || 0;
        const h = img.naturalHeight || img.height || 0;
        URL.revokeObjectURL(url);
        if (!w || !h) reject(new Error('Image dimensions could not be read.'));
        else resolve({ width: w, height: h });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Corrupted or unreadable JPEG image data.'));
      };
      img.src = url;
    });
  }

  /**
   * Validate a single File against all rules (zero-byte, size, MIME, magic bytes,
   * dimensions, corruption) and return metadata if valid.
   */
  async function validateJpgFile(file, existingCount, existingTotalBytes) {
    const name = file?.name || 'image.jpg';

    if (!file || typeof file.size !== 'number') {
      return { valid: false, error: `"${name}": Invalid file object.` };
    }
    if (file.size === 0) {
      return { valid: false, error: `"${name}" is empty (0 bytes) and cannot be converted.` };
    }
    if (existingCount >= LIMITS.maxBatchCount) {
      return { valid: false, error: `Batch limit reached (${LIMITS.maxBatchCount} images maximum). Remove some images to add more.` };
    }
    if (file.size > LIMITS.maxFileBytes) {
      return { valid: false, error: `"${name}" (${formatBytes(file.size)}) exceeds the ${formatBytes(LIMITS.maxFileBytes)} per-image limit.` };
    }
    if (existingTotalBytes + file.size > LIMITS.maxTotalBytes) {
      return { valid: false, error: `"${name}" would exceed the ${formatBytes(LIMITS.maxTotalBytes)} total workspace limit.` };
    }

    const mime = String(file.type || '').toLowerCase().trim();
    if (mime && !LIMITS.allowedMimes.has(mime)) {
      return { valid: false, error: `"${name}": Unsupported file format. Please upload a JPG or JPEG image.` };
    }

    let buffer;
    try {
      buffer = await file.arrayBuffer();
    } catch (_) {
      return { valid: false, error: `"${name}" could not be read from disk.` };
    }

    const bytes = new Uint8Array(buffer);
    if (!hasJpegMagicBytes(bytes)) {
      return { valid: false, error: `"${name}": Unsupported file format. Please upload a JPG or JPEG image.` };
    }

    const meta = parseJpegMetadata(buffer);

    let dims;
    try {
      dims = await decodeImageDimensions(file);
    } catch (err) {
      return { valid: false, error: `"${name}": ${err.message || 'Corrupted JPEG image.'}` };
    }

    if (dims.width > LIMITS.maxDimensionPx || dims.height > LIMITS.maxDimensionPx) {
      return { valid: false, error: `"${name}" (${dims.width}×${dims.height}px) exceeds the maximum ${LIMITS.maxDimensionPx}px edge limit.` };
    }
    const mp = (dims.width * dims.height) / 1e6;
    if (mp > LIMITS.maxMegapixels) {
      return { valid: false, error: `"${name}" (${mp.toFixed(1)} MP) exceeds the ${LIMITS.maxMegapixels} MP browser memory safeguard.` };
    }

    // Modern browsers auto-orient img.naturalWidth/Height using EXIF orientation,
    // so dims already reflect displayed visual dimensions. We still retain meta.orientation
    // so pdf-lib embedding applies exact EXIF normalization when embedding raw bytes.
    return {
      valid: true,
      name,
      size: file.size,
      width: dims.width,
      height: dims.height,
      orientation: meta.orientation,
      dpiX: meta.dpiX,
      dpiY: meta.dpiY,
    };
  }

  function sanitizeFilename(raw) {
    let clean = String(raw || '').trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').replace(/\s+/g, '-');
    if (!clean) clean = 'converted-images';
    if (!/\.pdf$/i.test(clean)) clean += '.pdf';
    return clean;
  }

  function validateCustomMargin(valuePt, pageW, pageH) {
    const n = Number(valuePt);
    if (!Number.isFinite(n) || n < 0) {
      return { valid: false, error: 'Custom margin must be 0 or a positive number.' };
    }
    const maxAllowed = Math.floor(Math.min(pageW, pageH) * 0.35);
    if (n > maxAllowed) {
      return { valid: false, error: `Custom margin is too large (maximum ${Math.round(maxAllowed / 2.83465)} mm for this page size).` };
    }
    return { valid: true, valuePt: n };
  }

  NS.Validation = {
    LIMITS,
    formatBytes,
    hasJpegMagicBytes,
    parseJpegMetadata,
    validateJpgFile,
    sanitizeFilename,
    validateCustomMargin,
  };
})(typeof window !== 'undefined' ? window : globalThis);

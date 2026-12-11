(function (root) {
  'use strict';

  const NS = (root.OpenSignJpgToPdf = root.OpenSignJpgToPdf || {});

  const QUALITY_PRESETS = {
    standard: { jpegQ: 0.72, maxEdge: 1800, label: 'Standard (Smaller PDF)' },
    high: { jpegQ: 0.88, maxEdge: 2600, label: 'High (Recommended)' },
    original: { jpegQ: 0.96, maxEdge: Infinity, label: 'Original Quality' },
  };

  function loadHtmlImage(srcUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode JPEG image in browser memory.'));
      img.src = srcUrl;
    });
  }

  /**
   * Create a lightweight thumbnail data URL for the Image Management list
   * so large 10-20 MB mobile photos never bloat the DOM.
   */
  async function createThumbnailUrl(file, maxThumbPx = 220) {
    const objUrl = URL.createObjectURL(file);
    try {
      const img = await loadHtmlImage(objUrl);
      const w = img.naturalWidth || 1;
      const h = img.naturalHeight || 1;
      const scale = Math.min(1, maxThumbPx / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));

      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);

      const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.78));
      canvas.width = 0;
      canvas.height = 0;
      return blob ? URL.createObjectURL(blob) : URL.createObjectURL(file);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  /**
   * Prepare final JPEG bytes for pdf-lib embedding:
   * - If Original Quality AND no EXIF rotation correction needed AND no Fill-Page crop:
   *   passes original File bytes directly with ZERO recompression!
   * - Otherwise decodes via browser (which applies EXIF orientation automatically),
   *   applies Fill-Page centre crop if active, scales responsibly for Standard/High,
   *   and encodes clean baseline JPEG bytes.
   */
  async function prepareImageBytesForPdf(item, layout, qualityKey = 'high', bgHex = '#FFFFFF') {
    const preset = QUALITY_PRESETS[qualityKey] || QUALITY_PRESETS.high;
    const needsCrop = Boolean(layout.cropSrc);
    const needsOrientFix = Number(item.orientation || 1) !== 1;

    // Passthrough path: Original Quality with upright orientation and no crop -> zero recompression
    if (qualityKey === 'original' && !needsCrop && !needsOrientFix) {
      const buf = await item.file.arrayBuffer();
      return new Uint8Array(buf);
    }

    const objUrl = URL.createObjectURL(item.file);
    try {
      const img = await loadHtmlImage(objUrl);
      const srcW = img.naturalWidth || item.width;
      const srcH = img.naturalHeight || item.height;

      const sx = needsCrop ? Math.max(0, Math.round(layout.cropSrc.sx)) : 0;
      const sy = needsCrop ? Math.max(0, Math.round(layout.cropSrc.sy)) : 0;
      const sw = needsCrop ? Math.max(1, Math.min(srcW - sx, Math.round(layout.cropSrc.sw))) : srcW;
      const sh = needsCrop ? Math.max(1, Math.min(srcH - sy, Math.round(layout.cropSrc.sh))) : srcH;

      const maxEdge = preset.maxEdge;
      const scale = Math.max(sw, sh) > maxEdge ? maxEdge / Math.max(sw, sh) : 1;
      const outW = Math.max(1, Math.round(sw * scale));
      const outH = Math.max(1, Math.round(sh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser canvas memory limit exceeded.');

      ctx.fillStyle = bgHex || '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode JPEG image.'))), 'image/jpeg', preset.jpegQ);
      });

      // Immediately release GPU/RAM backing store
      canvas.width = 0;
      canvas.height = 0;

      const outBuf = await blob.arrayBuffer();
      return new Uint8Array(outBuf);
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  NS.Processing = {
    QUALITY_PRESETS,
    loadHtmlImage,
    createThumbnailUrl,
    prepareImageBytesForPdf,
  };
})(typeof window !== 'undefined' ? window : globalThis);

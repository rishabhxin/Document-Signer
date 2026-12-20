(function (root) {
  'use strict';

  const BGR = (root.OpenSignBGR = root.OpenSignBGR || {});

  const PRESETS = [
    { id: 'soft-neutral', label: 'Soft Neutral', color: '#F3F4F6' },
    { id: 'warm-beige', label: 'Warm Beige', color: '#F5EFE6' },
    { id: 'light-blue', label: 'Light Blue', color: '#E8F2FC' },
    { id: 'light-pink', label: 'Light Pink', color: '#FBEAF0' },
    { id: 'dark-charcoal', label: 'Dark Charcoal', color: '#1F2430' },
  ];

  const SOLIDS = [
    { label: 'White', color: '#FFFFFF' },
    { label: 'Black', color: '#111827' },
    { label: 'Light Grey', color: '#E5E7EB' },
  ];

  function drawCheckerboard(ctx, w, h, cell = 14) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E5E7EB';
    for (let y = 0; y < h; y += cell) {
      const startX = (Math.floor(y / cell) % 2) * cell;
      for (let x = startX; x < w; x += cell * 2) {
        ctx.fillRect(x, y, Math.min(cell, w - x), Math.min(cell, h - y));
      }
    }
  }

  function drawBackgroundLayer(ctx, w, h, bgState, bgImageEl, { forExport = false, forceOpaqueFallback = false } = {}) {
    if (bgState.type === 'transparent') {
      if (!forExport) {
        drawCheckerboard(ctx, w, h, Math.max(10, Math.round(Math.min(w, h) / 40)));
      } else if (forceOpaqueFallback) {
        ctx.fillStyle = bgState.jpgFallbackColor || '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
      return;
    }

    if (bgState.type === 'solid' || bgState.type === 'preset') {
      ctx.fillStyle = bgState.color || '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (bgState.type === 'image' && bgImageEl) {
      if (forceOpaqueFallback) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
      } else if (!forExport) {
        drawCheckerboard(ctx, w, h, 14);
      }
      const iw = bgImageEl.naturalWidth || bgImageEl.width || 1;
      const ih = bgImageEl.naturalHeight || bgImageEl.height || 1;
      const baseScale = bgState.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
      const scale = baseScale * (Number(bgState.scale) || 1);
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (w - dw) / 2 + ((Number(bgState.offsetX) || 0) / 100) * w;
      const dy = (h - dh) / 2 + ((Number(bgState.offsetY) || 0) / 100) * h;
      ctx.drawImage(bgImageEl, dx, dy, dw, dh);
    }
  }

  /**
   * Build the transparent cutout subject offscreen canvas (Original RGB × Refined Alpha Mask).
   * Original image pixels are NEVER mutated destructively!
   */
  function buildSubjectCanvas(origPixels, mask, w, h, subjectCanvas = null) {
    const cvs = subjectCanvas || document.createElement('canvas');
    if (cvs.width !== w || cvs.height !== h) {
      cvs.width = w;
      cvs.height = h;
    }
    const ctx = cvs.getContext('2d');
    const out = ctx.createImageData(w, h);
    const dst = out.data;
    const len = w * h;
    for (let i = 0; i < len; i++) {
      const p = i * 4;
      dst[p] = origPixels[p];
      dst[p + 1] = origPixels[p + 1];
      dst[p + 2] = origPixels[p + 2];
      dst[p + 3] = mask ? Math.round(mask[i] * origPixels[p + 3] / 255) : origPixels[p + 3];
    }
    ctx.putImageData(out, 0, 0);
    return cvs;
  }

  /**
   * Render interactive preview onto displayCanvas (supports Result, Original, Split Compare & Mask Overlay).
   */
  function renderComposite(targetCanvas, {
    origCanvas,
    subjectCanvas,
    mask,
    bgState,
    bgImageEl,
    viewMode = 'result', // result | original | split
    splitPct = 50,
    showMaskOverlay = false,
  }) {
    if (!targetCanvas || !origCanvas) return;
    const w = origCanvas.width;
    const h = origCanvas.height;
    if (targetCanvas.width !== w || targetCanvas.height !== h) {
      targetCanvas.width = w;
      targetCanvas.height = h;
    }
    const ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    if (viewMode === 'original' || !subjectCanvas) {
      drawCheckerboard(ctx,w,h);
      ctx.drawImage(origCanvas, 0, 0);
      return;
    }

    // Draw processed result layer
    drawBackgroundLayer(ctx, w, h, bgState, bgImageEl, { forExport: false });
    if (subjectCanvas) {
      ctx.drawImage(subjectCanvas, 0, 0);
    }

    // Optional translucent crimson mask preview overlay to inspect fine hair/edge alpha
    if (showMaskOverlay && mask) {
      const ov = document.createElement('canvas');
      ov.width = w; ov.height = h;
      const octx = ov.getContext('2d');
      const img = octx.createImageData(w, h);
      const d = img.data;
      for (let i = 0; i < w * h; i++) {
        const inv = 255 - mask[i];
        if (inv > 4) {
          const p = i * 4;
          d[p] = 225;
          d[p + 1] = 45;
          d[p + 2] = 75;
          d[p + 3] = Math.round(inv * 0.45);
        }
      }
      octx.putImageData(img, 0, 0);
      ctx.drawImage(ov, 0, 0);
    }

    // Before/After split overlay: Left = Original, Right = Removed Background
    if (viewMode === 'split') {
      const splitX = Math.round((Math.max(0, Math.min(100, splitPct)) / 100) * w);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, h);
      ctx.clip();
      drawCheckerboard(ctx,w,h);
      ctx.drawImage(origCanvas, 0, 0);
      ctx.restore();
    }
  }

  /**
   * Full-Resolution Clean Export (NEVER draws checkerboard into PNG/WebP!)
   */
  async function exportFinalBlob({ origPixels, mask, width, height, bgState, bgImageEl, format = 'png', quality = 0.92, outputWidth = width, outputHeight = height }) {
    const expCanvas = document.createElement('canvas');
    expCanvas.width = width;
    expCanvas.height = height;
    const ctx = expCanvas.getContext('2d');

    const isJpg = format === 'jpg' || format === 'jpeg';
    drawBackgroundLayer(ctx, width, height, bgState, bgImageEl, {
      forExport: true,
      forceOpaqueFallback: isJpg,
    });

    const subject = buildSubjectCanvas(origPixels, mask, width, height);
    ctx.drawImage(subject, 0, 0);

    let finalCanvas = expCanvas;
    if (outputWidth !== width || outputHeight !== height) {
      finalCanvas = document.createElement('canvas');
      finalCanvas.width = outputWidth; finalCanvas.height = outputHeight;
      const finalCtx = finalCanvas.getContext('2d');
      finalCtx.imageSmoothingQuality = 'high';
      finalCtx.drawImage(expCanvas,0,0,outputWidth,outputHeight);
    }
    const mime = isJpg ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    return new Promise((resolve, reject) => {
      finalCanvas.toBlob(
        (blob) => {
          expCanvas.width = 0;
          expCanvas.height = 0;
          finalCanvas.width = 0; finalCanvas.height = 0;
          subject.width = 0;
          subject.height = 0;
          if (!blob) return reject(new Error(`Browser could not encode ${format.toUpperCase()} export.`));
          if (blob.type !== mime) return reject(new Error('Your browser cannot encode this format. Choose PNG or JPG.'));
          resolve(blob);
        },
        mime,
        isJpg || format === 'webp' ? quality : undefined
      );
    });
  }

  BGR.Compositor = {
    PRESETS,
    SOLIDS,
    drawCheckerboard,
    buildSubjectCanvas,
    renderComposite,
    exportFinalBlob,
  };
})(typeof window !== 'undefined' ? window : globalThis);

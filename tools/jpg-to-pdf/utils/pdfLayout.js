(function (root) {
  'use strict';

  const NS = (root.OpenSignJpgToPdf = root.OpenSignJpgToPdf || {});

  const MM_TO_PT = 72 / 25.4;

  // Standard ISO & North American page dimensions in PDF points (portrait width x height)
  const PAGE_SIZES_PT = {
    a4: { w: 595.28, h: 841.89, label: 'A4 (210 × 297 mm)' },
    a3: { w: 841.89, h: 1190.55, label: 'A3 (297 × 420 mm)' },
    a5: { w: 419.53, h: 595.28, label: 'A5 (148 × 210 mm)' },
    letter: { w: 612, h: 792, label: 'Letter (8.5 × 11 in)' },
    legal: { w: 612, h: 1008, label: 'Legal (8.5 × 14 in)' },
    fit: { w: 0, h: 0, label: 'Fit to Image' },
  };

  // Margin presets in mm -> converted to points
  const MARGIN_PRESETS_MM = {
    none: 0,
    small: 10,
    medium: 20,
    large: 32,
  };

  function getMarginPt(settings) {
    const preset = settings.marginPreset || 'small';
    if (preset === 'custom') {
      const mm = Math.max(0, Math.min(80, Number(settings.customMarginMm) || 0));
      return mm * MM_TO_PT;
    }
    const mm = MARGIN_PRESETS_MM[preset] ?? MARGIN_PRESETS_MM.small;
    return mm * MM_TO_PT;
  }

  /**
   * Compute physical dimensions of an image in PDF points using EXIF/JFIF DPI
   * with a sensible 96 DPI fallback when metadata is absent or unreliable.
   */
  function getPhysicalImagePoints(img) {
    const dpiX = img.dpiX && img.dpiX >= 36 && img.dpiX <= 1200 ? img.dpiX : 96;
    const dpiY = img.dpiY && img.dpiY >= 36 && img.dpiY <= 1200 ? img.dpiY : dpiX;
    return {
      wPt: (img.width / dpiX) * 72,
      hPt: (img.height / dpiY) * 72,
      dpiX,
      dpiY,
    };
  }

  /**
   * Compute exact PDF page size, margin box, and image placement rect (in PDF points,
   * top-down origin for preview and bottom-up yPdf for pdf-lib).
   */
  function computePageLayout(img, settings) {
    const imgW = Math.max(1, Number(img.width) || 1);
    const imgH = Math.max(1, Number(img.height) || 1);
    const sizeKey = settings.pageSize || 'a4';
    const orientMode = settings.orientation || 'auto';
    const scaling = settings.scaling || 'fit';
    const spacingPt = Math.max(0, Math.min(40, Number(settings.pageSpacingMm) || 0)) * MM_TO_PT;
    const hasFooterBar = Boolean(settings.addPageNumbers || (settings.footerText && settings.footerText.trim()));
    const footerReservePt = hasFooterBar ? 22 : 0;

    let pageW;
    let pageH;
    let resolvedOrientation = 'portrait';

    if (sizeKey === 'fit') {
      const phys = getPhysicalImagePoints(img);
      const baseMargin = getMarginPt(settings);
      // Cap Fit-to-Image max dimension to 2000pt (~705mm) while preserving aspect ratio
      const maxEdge = 1600;
      const scaleDown = Math.max(phys.wPt, phys.hPt) > maxEdge ? maxEdge / Math.max(phys.wPt, phys.hPt) : 1;
      pageW = Math.max(72, phys.wPt * scaleDown + (baseMargin + spacingPt) * 2);
      pageH = Math.max(72, phys.hPt * scaleDown + (baseMargin + spacingPt) * 2 + footerReservePt);
      resolvedOrientation = pageW > pageH ? 'landscape' : 'portrait';
    } else {
      const base = PAGE_SIZES_PT[sizeKey] || PAGE_SIZES_PT.a4;
      if (orientMode === 'landscape') {
        pageW = base.h;
        pageH = base.w;
        resolvedOrientation = 'landscape';
      } else if (orientMode === 'portrait') {
        pageW = base.w;
        pageH = base.h;
        resolvedOrientation = 'portrait';
      } else {
        // Auto: align page orientation to this individual image's aspect ratio
        if (imgW > imgH) {
          pageW = base.h;
          pageH = base.w;
          resolvedOrientation = 'landscape';
        } else {
          pageW = base.w;
          pageH = base.h;
          resolvedOrientation = 'portrait';
        }
      }
    }

    const rawMargin = getMarginPt(settings) + spacingPt;
    const maxSafeMargin = Math.min(pageW, pageH) * 0.35;
    const marginPt = Math.min(rawMargin, maxSafeMargin);

    const boxX = marginPt;
    const boxYTop = marginPt;
    const boxW = Math.max(24, pageW - marginPt * 2);
    const boxH = Math.max(24, pageH - marginPt * 2 - footerReservePt);

    const imgAspect = imgW / imgH;
    const boxAspect = boxW / boxH;

    let drawW;
    let drawH;
    let drawX;
    let drawYTop;
    let cropSrc = null; // Normalized source crop [sx, sy, sw, sh] for Fill Page

    if (scaling === 'fill' && sizeKey !== 'fit') {
      // Fill entire inner content box, cropping excess symmetrically around centre
      drawX = boxX;
      drawYTop = boxYTop;
      drawW = boxW;
      drawH = boxH;

      if (imgAspect > boxAspect) {
        // Image wider than box -> crop left & right
        const srcW = imgH * boxAspect;
        const srcX = (imgW - srcW) / 2;
        cropSrc = { sx: srcX, sy: 0, sw: srcW, sh: imgH };
      } else {
        // Image taller than box -> crop top & bottom
        const srcH = imgW / boxAspect;
        const srcY = (imgH - srcH) / 2;
        cropSrc = { sx: 0, sy: srcY, sw: imgW, sh: srcH };
      }
    } else if (scaling === 'original' && sizeKey !== 'fit') {
      const phys = getPhysicalImagePoints(img);
      // Place at calculated physical size, gently clamping only if larger than inner box so it never clips unexpectedly
      const clamp = Math.min(1, boxW / phys.wPt, boxH / phys.hPt);
      drawW = phys.wPt * clamp;
      drawH = phys.hPt * clamp;
      drawX = boxX + (boxW - drawW) / 2;
      drawYTop = boxYTop + (boxH - drawH) / 2;
    } else {
      // Fit to Page (preserve full image within bounds, zero cropping)
      if (imgAspect > boxAspect) {
        drawW = boxW;
        drawH = boxW / imgAspect;
      } else {
        drawH = boxH;
        drawW = boxH * imgAspect;
      }
      drawX = boxX + (boxW - drawW) / 2;
      drawYTop = boxYTop + (boxH - drawH) / 2;
    }

    // Convert top-down drawYTop to PDF bottom-up Y coordinate
    const drawYPdf = pageH - drawYTop - drawH;

    return {
      pageW,
      pageH,
      resolvedOrientation,
      marginPt,
      boxX,
      boxYTop,
      boxW,
      boxH,
      drawX,
      drawYTop,
      drawYPdf,
      drawW,
      drawH,
      cropSrc,
      footerReservePt,
    };
  }

  function hexToRgb01(hex) {
    const clean = String(hex || '#FFFFFF').replace('#', '').trim();
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, 'F').slice(0, 6);
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return { r: 1, g: 1, b: 1 };
    return {
      r: ((num >> 16) & 255) / 255,
      g: ((num >> 8) & 255) / 255,
      b: (num & 255) / 255,
    };
  }

  NS.Layout = {
    MM_TO_PT,
    PAGE_SIZES_PT,
    MARGIN_PRESETS_MM,
    getMarginPt,
    getPhysicalImagePoints,
    computePageLayout,
    hexToRgb01,
  };
})(typeof window !== 'undefined' ? window : globalThis);

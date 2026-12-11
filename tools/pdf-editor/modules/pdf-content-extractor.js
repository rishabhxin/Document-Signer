(function (root) {
  'use strict';

  const NS = (root.OpenSignPdfEditor = root.OpenSignPdfEditor || {});

  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      '#' +
      [clamp(r), clamp(g), clamp(b)]
        .map((x) => x.toString(16).padStart(2, '0'))
        .join('')
    );
  }

  function classifyPdfFont(rawFontName, styleObj) {
    const raw = String(rawFontName || '');
    const cssFamily = String(styleObj?.fontFamily || '');
    const combined = `${raw} ${cssFamily}`;

    const isSubsetted = /^[A-Z]{6}\+/.test(raw);
    const cleanName = raw.replace(/^[A-Z]{6}\+/, '');

    const bold = /bold|black|heavy|semibold|demi|700|800/i.test(combined);
    const italic = /italic|oblique|slant/i.test(combined);

    let mappedFamily = 'Helvetica';
    let isExactStandard = false;

    if (/courier|mono|consolas|menlo|monaco/i.test(combined)) {
      mappedFamily = 'Courier New';
      isExactStandard = /courier/i.test(cleanName);
    } else if (/times|georgia|garamond|palatino|cambria|serif/i.test(combined) && !/sans/i.test(combined)) {
      mappedFamily = /georgia/i.test(combined) ? 'Georgia' : 'Times New Roman';
      isExactStandard = /times/i.test(cleanName);
    } else if (/roboto/i.test(combined)) {
      mappedFamily = 'Roboto';
    } else if (/open\s*sans/i.test(combined)) {
      mappedFamily = 'Open Sans';
    } else if (/verdana/i.test(combined)) {
      mappedFamily = 'Verdana';
    } else if (/arial/i.test(combined)) {
      mappedFamily = 'Arial';
      isExactStandard = true;
    } else {
      mappedFamily = 'Helvetica';
      isExactStandard = /helvetica/i.test(cleanName);
    }

    return {
      rawFontName: cleanName || 'Embedded Font',
      mappedFamily,
      bold,
      italic,
      isSubsetted,
      requiresFallbackNotice: !isExactStandard && Boolean(cleanName) && !/^g_d\d+_f\d+$/i.test(cleanName),
    };
  }

  function sampleRegionColors(ctx, canvasW, canvasH, rect, scale) {
    const fallback = { bgColor: '#ffffff', textColor: '#0b132b' };
    if (!ctx || !canvasW || !canvasH) return fallback;

    try {
      const x = Math.max(0, Math.floor(rect.x * scale));
      const y = Math.max(0, Math.floor(rect.y * scale));
      const w = Math.max(2, Math.min(canvasW - x, Math.ceil(rect.w * scale)));
      const h = Math.max(2, Math.min(canvasH - y, Math.ceil(rect.h * scale)));

      const pad = Math.max(2, Math.round(2 * scale));
      const bx0 = Math.max(0, x - pad);
      const by0 = Math.max(0, y - pad);
      const bx1 = Math.min(canvasW - 1, x + w + pad);
      const by1 = Math.min(canvasH - 1, y + h + pad);

      const bgSamples = [];
      const addSample = (px, py) => {
        const d = ctx.getImageData(px, py, 1, 1).data;
        if (d[3] > 200) bgSamples.push([d[0], d[1], d[2]]);
      };

      const steps = 6;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const sx = Math.round(bx0 + (bx1 - bx0) * t);
        const sy = Math.round(by0 + (by1 - by0) * t);
        addSample(sx, by0);
        addSample(sx, by1);
        addSample(bx0, sy);
        addSample(bx1, sy);
      }

      let bgR = 255, bgG = 255, bgB = 255;
      if (bgSamples.length) {
        const sortedR = bgSamples.map((s) => s[0]).sort((a, b) => a - b);
        const sortedG = bgSamples.map((s) => s[1]).sort((a, b) => a - b);
        const sortedB = bgSamples.map((s) => s[2]).sort((a, b) => a - b);
        const mid = Math.floor(bgSamples.length / 2);
        bgR = sortedR[mid];
        bgG = sortedG[mid];
        bgB = sortedB[mid];
      }

      const inner = ctx.getImageData(x, y, w, h).data;
      let bestDist = -1;
      let fgR = 11, fgG = 19, fgB = 43;
      const stride = Math.max(4, Math.floor(inner.length / 4 / 240) * 4);
      for (let p = 0; p + 3 < inner.length; p += stride) {
        if (inner[p + 3] < 180) continue;
        const dr = inner[p] - bgR;
        const dg = inner[p + 1] - bgG;
        const db = inner[p + 2] - bgB;
        const dist = dr * dr + dg * dg + db * db;
        if (dist > bestDist) {
          bestDist = dist;
          fgR = inner[p];
          fgG = inner[p + 1];
          fgB = inner[p + 2];
        }
      }

      return {
        bgColor: rgbToHex(bgR, bgG, bgB),
        textColor: bestDist > 900 ? rgbToHex(fgR, fgG, fgB) : (bgR + bgG + bgB < 380 ? '#ffffff' : '#0b132b'),
      };
    } catch (_) {
      return fallback;
    }
  }

  class PDFContentExtractor {
    static async renderReferenceCanvas(pdfPage, scale = 1.35, pageRot = 0) {
      const vp = pdfPage.getViewport({ scale, rotation: (pdfPage.rotate + pageRot) % 360 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
      return { canvas, ctx, scale };
    }

    static async extractTextElements(pdfPage, refRender, pageRot = 0) {
      const vp = pdfPage.getViewport({ scale: 1, rotation: (pdfPage.rotate + pageRot) % 360 });
      const tc = await pdfPage.getTextContent();
      const styles = tc.styles || {};
      const rawSpans = [];

      for (const item of tc.items) {
        if (!item.str || !item.str.trim()) continue;
        const tx = root.pdfjsLib.Util.transform(vp.transform, item.transform);
        const fontSize = Math.hypot(tx[2], tx[3]) || 12;
        const x = tx[4];
        const y = tx[5] - fontSize * 0.84;
        const w = Math.max(item.width || fontSize * item.str.length * 0.48, 8);
        const h = fontSize * 1.24;
        const fontMeta = classifyPdfFont(item.fontName, styles[item.fontName]);

        rawSpans.push({
          text: item.str,
          x,
          y,
          w,
          h,
          fontSize,
          fontName: item.fontName || '',
          fontMeta,
        });
      }

      rawSpans.sort((a, b) => (Math.abs(a.y - b.y) < 3.5 ? a.x - b.x : a.y - b.y));

      const lines = [];
      for (const sp of rawSpans) {
        const prev = lines[lines.length - 1];
        const sameBaseline =
          prev &&
          Math.abs(prev.y - sp.y) <= Math.max(3.5, prev.fontSize * 0.35) &&
          Math.abs(prev.fontSize - sp.fontSize) <= 2.5;
        const gap = prev ? sp.x - (prev.x + prev.w) : Infinity;
        const maxInlineGap = Math.max(18, sp.fontSize * 2.1);

        if (sameBaseline && gap >= -4 && gap <= maxInlineGap) {
          const needsSpace = gap > sp.fontSize * 0.22 && !prev.text.endsWith(' ') && !sp.text.startsWith(' ');
          prev.text += (needsSpace ? ' ' : '') + sp.text;
          const right = Math.max(prev.x + prev.w, sp.x + sp.w);
          const bottom = Math.max(prev.y + prev.h, sp.y + sp.h);
          prev.y = Math.min(prev.y, sp.y);
          prev.w = right - prev.x;
          prev.h = bottom - prev.y;
        } else {
          lines.push({
            ...sp,
            isTableCell: Boolean(prev && sameBaseline && gap > maxInlineGap),
          });
        }
      }

      for (let i = 1; i < lines.length; i++) {
        if (lines[i].isTableCell) lines[i - 1].isTableCell = true;
      }

      const enriched = lines.map((ln, idx) => {
        const colors = refRender
          ? sampleRegionColors(refRender.ctx, refRender.canvas.width, refRender.canvas.height, ln, refRender.scale)
          : { bgColor: '#ffffff', textColor: '#0b132b' };
        return {
          id: `txt_${idx}_${Math.round(ln.x)}_${Math.round(ln.y)}`,
          text: ln.text,
          x: ln.x,
          y: ln.y,
          w: ln.w,
          h: ln.h,
          fontSize: Math.max(7, Math.round(ln.fontSize * 10) / 10),
          fontMeta: ln.fontMeta,
          bgColor: colors.bgColor,
          textColor: colors.textColor,
          isTableCell: Boolean(ln.isTableCell),
        };
      });

      return { spans: rawSpans, lines: enriched };
    }

    static async extractVisualElements(pdfPage, refRender, pageRot = 0) {
      const OPS = root.pdfjsLib.OPS;
      const vp = pdfPage.getViewport({ scale: 1, rotation: (pdfPage.rotate + pageRot) % 360 });
      const opList = await pdfPage.getOperatorList();
      const Mapper = NS.PDFCoordinateMapper;

      let ctm = [1, 0, 0, 1, 0, 0];
      const stack = [];
      const images = [];
      const shapes = [];
      let pathCount = 0;

      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];

        if (fn === OPS.save) {
          stack.push(ctm.slice());
        } else if (fn === OPS.restore) {
          if (stack.length) ctm = stack.pop();
        } else if (fn === OPS.transform) {
          ctm = Mapper.multiplyMatrix(ctm, args);
        } else if (fn === OPS.constructPath) {
          pathCount++;
          const ops = args?.[0] || [];
          const coords = args?.[1] || [];
          if (ops.length && coords.length >= 4) {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            const fullMat = Mapper.multiplyMatrix(vp.transform, ctm);
            for (let k = 0; k + 1 < coords.length; k += 2) {
              const p = Mapper.applyMatrix(fullMat, coords[k], coords[k + 1]);
              minX = Math.min(minX, p.x);
              maxX = Math.max(maxX, p.x);
              minY = Math.min(minY, p.y);
              maxY = Math.max(maxY, p.y);
            }
            const sw = maxX - minX;
            const sh = maxY - minY;
            const isReasonableBox =
              (sw >= 20 && sh >= 10 && sw < vp.width * 0.94 && sh < vp.height * 0.92) ||
              (sw >= 40 && sh <= 6 && sw < vp.width * 0.95);
            if (isReasonableBox && shapes.length < 40) {
              const rect = { x: minX, y: minY, w: Math.max(4, sw), h: Math.max(2, sh) };
              const colors = refRender
                ? sampleRegionColors(refRender.ctx, refRender.canvas.width, refRender.canvas.height, rect, refRender.scale)
                : { bgColor: '#ffffff', textColor: '#056cb8' };
              shapes.push({
                id: `shp_${shapes.length}_${Math.round(rect.x)}_${Math.round(rect.y)}`,
                kind: sh <= 6 ? 'line' : 'rect',
                ...rect,
                strokeColor: colors.textColor,
                fillColor: sh <= 6 ? 'transparent' : colors.bgColor,
                bgMaskColor: colors.bgColor,
              });
            }
          }
        } else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageXObjectRepeat) {
          const box = Mapper.transformUnitBoxToViewport(ctm, vp.transform);
          if (box.w >= 14 && box.h >= 14) {
            const objName = typeof args?.[0] === 'string' ? args[0] : null;
            let dataUrl = null;
            let natW = Math.round(box.w * 2);
            let natH = Math.round(box.h * 2);

            if (refRender) {
              try {
                const s = refRender.scale;
                const sx = Math.max(0, Math.floor(box.x * s));
                const sy = Math.max(0, Math.floor(box.y * s));
                const sw = Math.max(1, Math.min(refRender.canvas.width - sx, Math.ceil(box.w * s)));
                const sh = Math.max(1, Math.min(refRender.canvas.height - sy, Math.ceil(box.h * s)));
                const tmp = document.createElement('canvas');
                tmp.width = sw;
                tmp.height = sh;
                tmp.getContext('2d').drawImage(refRender.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
                dataUrl = tmp.toDataURL('image/png');
                natW = sw;
                natH = sh;
                tmp.width = 0;
                tmp.height = 0;
              } catch (_) {}
            }

            const bgSample = refRender
              ? sampleRegionColors(refRender.ctx, refRender.canvas.width, refRender.canvas.height, box, refRender.scale)
              : { bgColor: '#ffffff' };

            images.push({
              id: `img_${images.length}_${Math.round(box.x)}_${Math.round(box.y)}`,
              xObjectName: objName,
              x: box.x,
              y: box.y,
              w: box.w,
              h: box.h,
              rotation: box.rotation || 0,
              natW,
              natH,
              dataUrl,
              bgMaskColor: bgSample.bgColor,
              isFullPageScan: box.w >= vp.width * 0.85 && box.h >= vp.height * 0.85,
            });
          }
        }
      }

      return { images, shapes, pathCount };
    }

    static async analyzePage(pdfPage, pageRot = 0) {
      let refRender = null;
      try {
        refRender = await this.renderReferenceCanvas(pdfPage, 1.35, pageRot);
      } catch (_) {}

      const [{ spans, lines }, { images, shapes, pathCount }] = await Promise.all([
        this.extractTextElements(pdfPage, refRender, pageRot),
        this.extractVisualElements(pdfPage, refRender, pageRot),
      ]);

      if (refRender?.canvas) {
        refRender.canvas.width = 0;
        refRender.canvas.height = 0;
      }

      const totalChars = spans.reduce((sum, s) => sum + s.text.trim().length, 0);
      const hasFullScan = images.some((im) => im.isFullPageScan);

      let pageType = 'digital';
      if (totalChars < 15 && hasFullScan) {
        pageType = 'scanned';
      } else if (totalChars < 15 && pathCount > 25) {
        pageType = 'flattened';
      } else if (totalChars === 0 && images.length === 0 && pathCount === 0) {
        pageType = 'blank';
      }

      return {
        pageType,
        textSpans: spans,
        textLines: lines,
        detectedImages: images.filter((im) => !im.isFullPageScan || pageType !== 'scanned'),
        detectedShapes: shapes,
      };
    }
  }

  NS.PDFContentExtractor = PDFContentExtractor;
  NS.classifyPdfFont = classifyPdfFont;
})(typeof window !== 'undefined' ? window : globalThis);

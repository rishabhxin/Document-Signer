(function (root) {
  'use strict';

  const NS = (root.OpenSignPdfEditor = root.OpenSignPdfEditor || {});

  class PDFTextEditor {
    static createFromDetectedLine(line, uidFn) {
      const meta = line.fontMeta || {};
      const pad = 2;
      return {
        id: uidFn('obj'),
        type: 'text',
        sourceLineId: line.id,
        isInPlaceEdit: true,
        isTableCell: Boolean(line.isTableCell),
        isOcrReconstructed: Boolean(line.isOcrReconstructed),
        originalText: line.text,
        originalFontMeta: { ...meta },
        originalStyle: {
          fontFamily: meta.mappedFamily || 'Helvetica',
          fontSize: Math.max(7, Math.round((line.fontSize || 12) * 10) / 10),
          bold: Boolean(meta.bold),
          italic: Boolean(meta.italic),
          underline: false,
          strike: false,
          scriptMode: 'normal',
          listStyle: 'none',
          color: line.textColor || '#0b132b',
          textHighlightColor: 'transparent',
          bgColor: line.bgColor || '#ffffff',
          align: 'left',
          lineHeight: 1.28,
          letterSpacing: 0,
          opacity: 1,
        },
        maskRect: {
          x: Math.max(0, line.x - 1.5),
          y: Math.max(0, line.y - 1.5),
          w: line.w + 3,
          h: line.h + 3,
          bgColor: line.bgColor || '#ffffff',
        },
        x: line.x,
        y: line.y,
        w: Math.max(line.w + 8, 44),
        h: Math.max(line.h + 4, 18),
        rotation: 0,
        text: line.text,
        fontFamily: meta.mappedFamily || 'Helvetica',
        fontSize: Math.max(7, Math.round((line.fontSize || 12) * 10) / 10),
        bold: Boolean(meta.bold),
        italic: Boolean(meta.italic),
        underline: false,
        strike: false,
        scriptMode: 'normal',
        listStyle: 'none',
        color: line.textColor || '#0b132b',
        textHighlightColor: 'transparent',
        bgColor: line.bgColor || '#ffffff',
        borderWidth: 0,
        borderColor: '#056cb8',
        borderStyle: 'solid',
        align: 'left',
        lineHeight: 1.28,
        letterSpacing: 0,
        padding: pad,
        opacity: 1,
      };
    }

    static applyListFormatting(obj, mode) {
      const nextMode = obj.listStyle === mode ? 'none' : mode;
      obj.listStyle = nextMode;
      const lines = String(obj.text || '').split('\n');
      const stripped = lines.map((ln) => ln.replace(/^(?:•\s+|\d+\.\s+)/, ''));
      if (nextMode === 'bullet') {
        obj.text = stripped.map((ln) => (ln.trim() ? `• ${ln}` : ln)).join('\n');
      } else if (nextMode === 'number') {
        let num = 1;
        obj.text = stripped.map((ln) => (ln.trim() ? `${num++}. ${ln}` : ln)).join('\n');
      } else {
        obj.text = stripped.join('\n');
      }
    }

    static resetFormatting(obj) {
      if (obj.originalStyle) {
        Object.assign(obj, JSON.parse(JSON.stringify(obj.originalStyle)));
        if (typeof obj.originalText === 'string') {
          obj.text = obj.originalText;
        }
      } else {
        obj.fontFamily = 'Helvetica';
        obj.fontSize = 14;
        obj.bold = false;
        obj.italic = false;
        obj.underline = false;
        obj.strike = false;
        obj.scriptMode = 'normal';
        obj.listStyle = 'none';
        obj.color = '#0b132b';
        obj.textHighlightColor = 'transparent';
        obj.align = 'left';
        obj.lineHeight = 1.35;
        obj.letterSpacing = 0;
        obj.opacity = 1;
      }
    }
  }

  class PDFImageEditor {
    static createFromDetectedImage(detImg, uidFn) {
      return {
        id: uidFn('obj'),
        type: 'image',
        sourceImageId: detImg.id,
        xObjectName: detImg.xObjectName || null,
        isExistingPdfImage: true,
        maskRect: {
          x: Math.max(0, detImg.x - 1),
          y: Math.max(0, detImg.y - 1),
          w: detImg.w + 2,
          h: detImg.h + 2,
          bgColor: detImg.bgMaskColor || '#ffffff',
        },
        origX: detImg.x,
        origY: detImg.y,
        origW: detImg.w,
        origH: detImg.h,
        x: detImg.x,
        y: detImg.y,
        w: detImg.w,
        h: detImg.h,
        natW: detImg.natW || Math.round(detImg.w * 2),
        natH: detImg.natH || Math.round(detImg.h * 2),
        rotation: detImg.rotation || 0,
        flipX: false,
        flipY: false,
        lockAspect: true,
        opacity: 1,
        crop: { t: 0, r: 0, b: 0, l: 0 },
        dataUrl: detImg.dataUrl,
      };
    }

    static replaceImagePreservingLayout(obj, newDataUrl, newNatW, newNatH) {
      obj.dataUrl = newDataUrl;
      obj.natW = newNatW || obj.natW;
      obj.natH = newNatH || obj.natH;
    }

    static restoreOriginalDimensions(obj) {
      if (obj.origW && obj.origH) {
        obj.w = obj.origW;
        obj.h = obj.origH;
        obj.crop = { t: 0, r: 0, b: 0, l: 0 };
        obj.flipX = false;
        obj.flipY = false;
      } else if (obj.natW && obj.natH) {
        const aspect = obj.natH / Math.max(1, obj.natW);
        obj.h = Math.round(obj.w * aspect);
        obj.crop = { t: 0, r: 0, b: 0, l: 0 };
      }
    }

    static async bakeImageForPdfExport(obj) {
      const crop = obj.crop || { t: 0, r: 0, b: 0, l: 0 };
      const hasCrop = crop.t > 0 || crop.r > 0 || crop.b > 0 || crop.l > 0;
      const hasFlip = Boolean(obj.flipX || obj.flipY);
      const isPng = /^data:image\/png;base64,/i.test(obj.dataUrl || '');

      if (isPng && !hasCrop && !hasFlip) {
        const b64 = obj.dataUrl.split(',')[1] || '';
        const bin = atob(b64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }

      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('Image decode failed during PDF export.'));
        im.src = obj.dataUrl;
      });

      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      const sx = Math.round((crop.l / 100) * nw);
      const sy = Math.round((crop.t / 100) * nh);
      const sw = Math.max(1, Math.round(nw * (1 - (crop.l + crop.r) / 100)));
      const sh = Math.max(1, Math.round(nh * (1 - (crop.t + crop.b) / 100)));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      ctx.save();
      ctx.translate(obj.flipX ? sw : 0, obj.flipY ? sh : 0);
      ctx.scale(obj.flipX ? -1 : 1, obj.flipY ? -1 : 1);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      ctx.restore();

      const pngUrl = canvas.toDataURL('image/png');
      canvas.width = 0;
      canvas.height = 0;

      const b64 = pngUrl.split(',')[1] || '';
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
  }

  class PDFShapeEditor {
    static createFromDetectedShape(shp, uidFn) {
      return {
        id: uidFn('obj'),
        type: shp.kind === 'line' ? 'line' : 'rect',
        sourceShapeId: shp.id,
        isExistingPdfShape: true,
        maskRect: {
          x: Math.max(0, shp.x - 2),
          y: Math.max(0, shp.y - 2),
          w: shp.w + 4,
          h: shp.h + 4,
          bgColor: shp.bgMaskColor || '#ffffff',
        },
        x: shp.x,
        y: shp.y,
        w: shp.w,
        h: shp.kind === 'line' ? 0 : shp.h,
        rotation: 0,
        strokeColor: shp.strokeColor || '#056cb8',
        fillColor: shp.kind === 'line' ? 'transparent' : (shp.fillColor || 'transparent'),
        strokeWidth: 2,
        borderStyle: 'solid',
        opacity: 1,
      };
    }
  }

  class OCRProcessor {
    static async ensureTesseract() {
      if (root.Tesseract) return root.Tesseract;
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
        s.onload = resolve;
        s.onerror = () => reject(new Error('Could not load browser OCR engine (Tesseract.js).'));
        document.head.appendChild(s);
      });
      return root.Tesseract;
    }

    static async recognizePageLines(pg, sourceDoc) {
      const Tesseract = await this.ensureTesseract();
      const pdfPage = await sourceDoc.pdfjsDoc.getPage(pg.sourcePageIndex + 1);
      const scale = 2.0;
      const rot = (((pg.rotation || 0) % 360) + 360) % 360;
      const vp = pdfPage.getViewport({ scale, rotation: (pdfPage.rotate + rot) % 360 });

      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;

      const res = await Tesseract.recognize(canvas, 'eng');
      const rawLines = res?.data?.lines || [];
      const detectedLines = [];

      for (let i = 0; i < rawLines.length; i++) {
        const ln = rawLines[i];
        const text = String(ln.text || '').replace(/\s+/g, ' ').trim();
        if (!text || (ln.confidence !== undefined && ln.confidence < 35)) continue;
        const b = ln.bbox || {};
        const x = (b.x0 || 0) / scale;
        const y = (b.y0 || 0) / scale;
        const w = Math.max(16, ((b.x1 || 0) - (b.x0 || 0)) / scale);
        const h = Math.max(10, ((b.y1 || 0) - (b.y0 || 0)) / scale);
        const fontSize = Math.max(8, Math.round(h * 0.78));

        detectedLines.push({
          id: `ocr_${i}_${Math.round(x)}_${Math.round(y)}`,
          text,
          x,
          y,
          w,
          h,
          fontSize,
          isOcrReconstructed: true,
          fontMeta: {
            rawFontName: 'OCR Reconstructed',
            mappedFamily: 'Helvetica',
            bold: false,
            italic: false,
            isSubsetted: false,
            requiresFallbackNotice: false,
          },
          bgColor: '#ffffff',
          textColor: '#0b132b',
        });
      }

      canvas.width = 0;
      canvas.height = 0;

      return {
        fullText: res?.data?.text || '',
        lines: detectedLines,
      };
    }
  }

  NS.PDFTextEditor = PDFTextEditor;
  NS.PDFImageEditor = PDFImageEditor;
  NS.PDFShapeEditor = PDFShapeEditor;
  NS.OCRProcessor = OCRProcessor;
})(typeof window !== 'undefined' ? window : globalThis);

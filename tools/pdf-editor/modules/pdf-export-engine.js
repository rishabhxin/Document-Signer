(function (root) {
  'use strict';

  const NS = (root.OpenSignPdfEditor = root.OpenSignPdfEditor || {});

  function hexToRgbPdf(hex, rgbFn) {
    const clean = String(hex || '#0b132b').replace('#', '').trim();
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return rgbFn(0.04, 0.07, 0.17);
    return rgbFn(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
  }

  function sanitizePdfStr(str) {
    return String(str ?? '').replace(/[^\x20-\xFF\n]/g, '?');
  }

  function dataUrlToUint8(dataUrl) {
    const b64 = String(dataUrl || '').split(',')[1] || '';
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  class PDFExportEngine {
    static async buildEditedPdfBytes(state, fontFamilies, uidFn, pageList = null, options = { flattenForms: false }) {
      const { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFString } = root.PDFLib;
      const outDoc = await PDFDocument.create();
      const targetPages = pageList || state.pages;

      const loadedSources = {};
      const fontCache = {};
      let usedFallbackFont = false;
      const warnings = [];

      const getFont = async (familyLabel, bold, italic) => {
        const fDef = fontFamilies.find((f) => f.label === familyLabel) || fontFamilies[0];
        if (!['Helvetica', 'Times New Roman', 'Courier New'].includes(fDef.label)) {
          usedFallbackFont = true;
        }
        const key = `${fDef.pdfBase}_${bold ? 'B' : ''}${italic ? 'I' : ''}`;
        if (fontCache[key]) return fontCache[key];

        let stdName = StandardFonts.Helvetica;
        if (fDef.pdfBase === 'TimesRoman') {
          stdName = bold && italic ? StandardFonts.TimesRomanBoldItalic : bold ? StandardFonts.TimesRomanBold : italic ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman;
        } else if (fDef.pdfBase === 'Courier') {
          stdName = bold && italic ? StandardFonts.CourierBoldOblique : bold ? StandardFonts.CourierBold : italic ? StandardFonts.CourierOblique : StandardFonts.Courier;
        } else {
          stdName = bold && italic ? StandardFonts.HelveticaBoldOblique : bold ? StandardFonts.HelveticaBold : italic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica;
        }
        fontCache[key] = await outDoc.embedFont(stdName);
        return fontCache[key];
      };

      const form = outDoc.getForm();
      const totalOutPages = targetPages.length;

      for (let idx = 0; idx < targetPages.length; idx++) {
        const pg = targetPages[idx];
        const statusEl = document.getElementById('peExportStatus');
        if (statusEl) statusEl.textContent = `Exporting page ${idx + 1} of ${totalOutPages}...`;

        let pdfPage;
        if (pg.blank || !pg.sourceDocId || !state.sourceDocs[pg.sourceDocId]) {
          pdfPage = outDoc.addPage([pg.width, pg.height]);
        } else {
          if (!loadedSources[pg.sourceDocId]) {
            loadedSources[pg.sourceDocId] = await PDFDocument.load(state.sourceDocs[pg.sourceDocId].bytes, {
              ignoreEncryption: true,
            });
          }
          const [copied] = await outDoc.copyPages(loadedSources[pg.sourceDocId], [pg.sourcePageIndex]);
          outDoc.addPage(copied);
          pdfPage = copied;
        }

        if (pg.rotation) {
          const curRot = pdfPage.getRotation().angle || 0;
          pdfPage.setRotation(degrees((curRot + pg.rotation) % 360));
        }

        const { width: pw, height: ph } = pdfPage.getSize();
        if (pg.crop && (pg.crop.t || pg.crop.r || pg.crop.b || pg.crop.l)) {
          const cl = (pg.crop.l / 100) * pw;
          const cb = (pg.crop.b / 100) * ph;
          const cw = Math.max(50, pw - cl - (pg.crop.r / 100) * pw);
          const ch = Math.max(50, ph - cb - (pg.crop.t / 100) * ph);
          pdfPage.setCropBox(cl, cb, cw, ch);
        }

        // 1. Watermark
        const wm = state.watermark;
        if (wm.enabled && (wm.scope === 'all' || state.selectedPageIds.has(pg.id))) {
          if (wm.type === 'image' && wm.imageDataUrl) {
            try {
              const img = await outDoc.embedPng(dataUrlToUint8(wm.imageDataUrl));
              const iw = pw * (wm.imageScale || 0.4);
              const ih = iw * (img.height / Math.max(1, img.width));
              pdfPage.drawImage(img, {
                x: (pw - iw) / 2,
                y: (ph - ih) / 2,
                width: iw,
                height: ih,
                opacity: wm.opacity,
                rotate: degrees(-(wm.rotation || 0)),
              });
            } catch (_) {}
          } else {
            const wf = await getFont(wm.font || 'Helvetica', true, false);
            const wt = sanitizePdfStr(wm.text || 'CONFIDENTIAL');
            const wSize = Number(wm.size) || 48;
            const tw = wf.widthOfTextAtSize(wt, wSize);
            pdfPage.drawText(wt, {
              x: Math.max(20, (pw - tw) / 2),
              y: wm.position === 'top' ? ph - 90 : wm.position === 'bottom' ? 60 : ph / 2,
              size: wSize,
              font: wf,
              color: hexToRgbPdf(wm.color, rgb),
              opacity: wm.opacity,
              rotate: degrees(-(wm.rotation || 0)),
            });
          }
        }

        // 2. Header, Footer & Page Numbers
        const hf = state.headerFooter;
        if (hf.enabled || hf.pageNumbers) {
          const hFont = await getFont('Helvetica', false, false);
          const hSize = Number(hf.fontSize) || 10;
          const hCol = hexToRgbPdf(hf.color, rgb);
          const m = Number(hf.margin) || 24;
          const pNum = idx + 1;
          const pnStr =
            hf.pageNumbers && pNum >= (hf.startPage || 1)
              ? (hf.pageNumFormat || 'Page {n} of {total}').replace('{n}', String(pNum)).replace('{total}', String(totalOutPages))
              : '';

          const drawSlot = (txt, pos) => {
            const clean = sanitizePdfStr(txt).trim();
            if (!clean) return;
            const tw = hFont.widthOfTextAtSize(clean, hSize);
            const x = pos.endsWith('left') ? m : pos.endsWith('right') ? pw - m - tw : (pw - tw) / 2;
            const y = pos.startsWith('top') ? ph - m : m * 0.65;
            pdfPage.drawText(clean, { x, y, size: hSize, font: hFont, color: hCol });
          };

          drawSlot(hf.headerLeft || (hf.pageNumPos === 'top-left' ? pnStr : ''), 'top-left');
          drawSlot(hf.headerCenter || (hf.pageNumPos === 'top-center' ? pnStr : ''), 'top-center');
          drawSlot(hf.headerRight || (hf.pageNumPos === 'top-right' ? pnStr : ''), 'top-right');
          drawSlot(hf.footerLeft || (hf.pageNumPos === 'bottom-left' ? pnStr : ''), 'bottom-left');
          drawSlot(hf.footerCenter || (hf.pageNumPos === 'bottom-center' ? pnStr : ''), 'bottom-center');
          drawSlot(hf.footerRight || (hf.pageNumPos === 'bottom-right' ? pnStr : ''), 'bottom-right');
        }

        // 3. Mask deleted native elements
        for (const dm of pg.deletedNativeMasks || []) {
          pdfPage.drawRectangle({
            x: dm.x,
            y: ph - dm.y - dm.h,
            width: dm.w,
            height: dm.h,
            color: hexToRgbPdf(dm.bgColor || '#ffffff', rgb),
          });
        }

        // 4. Mask original footprints of moved/edited native PDF elements
        for (const obj of pg.objects || []) {
          if (obj.maskRect) {
            pdfPage.drawRectangle({
              x: obj.maskRect.x,
              y: ph - obj.maskRect.y - obj.maskRect.h,
              width: obj.maskRect.w,
              height: obj.maskRect.h,
              color: hexToRgbPdf(obj.maskRect.bgColor || '#ffffff', rgb),
            });
          }
        }

        // 5. Render All Interactive & Edited Page Elements
        for (const obj of pg.objects || []) {
          const pdfY = ph - obj.y - (obj.h || 0);

          if (obj.type === 'whiteout' || obj.type === 'highlight') {
            pdfPage.drawRectangle({
              x: obj.x,
              y: pdfY,
              width: obj.w,
              height: obj.h,
              color: hexToRgbPdf(obj.fillColor || (obj.type === 'whiteout' ? '#ffffff' : '#fed600'), rgb),
              opacity: obj.opacity ?? 1,
            });
          } else if (obj.type === 'underline' || obj.type === 'strike') {
            pdfPage.drawRectangle({
              x: obj.x,
              y: pdfY,
              width: obj.w,
              height: Math.max(1.5, obj.h || 2),
              color: hexToRgbPdf(obj.strokeColor || '#056cb8', rgb),
              opacity: obj.opacity ?? 1,
            });
          } else if (obj.type === 'rect' || obj.type === 'polygon') {
            pdfPage.drawRectangle({
              x: obj.x,
              y: pdfY,
              width: obj.w,
              height: obj.h,
              color: obj.fillColor && obj.fillColor !== 'transparent' ? hexToRgbPdf(obj.fillColor, rgb) : undefined,
              borderColor: hexToRgbPdf(obj.strokeColor || '#056cb8', rgb),
              borderWidth: obj.strokeWidth || 2,
              opacity: obj.opacity ?? 1,
            });
          } else if (obj.type === 'circle') {
            pdfPage.drawEllipse({
              x: obj.x + obj.w / 2,
              y: pdfY + obj.h / 2,
              xScale: obj.w / 2,
              yScale: obj.h / 2,
              color: obj.fillColor && obj.fillColor !== 'transparent' ? hexToRgbPdf(obj.fillColor, rgb) : undefined,
              borderColor: hexToRgbPdf(obj.strokeColor || '#056cb8', rgb),
              borderWidth: obj.strokeWidth || 2,
              opacity: obj.opacity ?? 1,
            });
          } else if (obj.type === 'line' || obj.type === 'arrow') {
            pdfPage.drawLine({
              start: { x: obj.x, y: ph - obj.y },
              end: { x: obj.x + obj.w, y: ph - (obj.y + obj.h) },
              thickness: obj.strokeWidth || 2,
              color: hexToRgbPdf(obj.strokeColor || '#056cb8', rgb),
              opacity: obj.opacity ?? 1,
            });
            if (obj.type === 'arrow') {
              const ang = Math.atan2(obj.h, obj.w);
              const headLen = Math.max(8, (obj.strokeWidth || 2) * 4);
              const ex = obj.x + obj.w;
              const ey = ph - (obj.y + obj.h);
              for (const side of [-0.45, 0.45]) {
                pdfPage.drawLine({
                  start: { x: ex, y: ey },
                  end: {
                    x: ex - headLen * Math.cos(ang + side),
                    y: ey + headLen * Math.sin(ang + side),
                  },
                  thickness: obj.strokeWidth || 2,
                  color: hexToRgbPdf(obj.strokeColor || '#056cb8', rgb),
                  opacity: obj.opacity ?? 1,
                });
              }
            }
          } else if (obj.type === 'draw' && Array.isArray(obj.points) && obj.points.length > 1) {
            const col = hexToRgbPdf(obj.strokeColor || '#e42527', rgb);
            const sw = obj.strokeWidth || 2.5;
            for (let k = 1; k < obj.points.length; k++) {
              pdfPage.drawLine({
                start: { x: obj.points[k - 1].x, y: ph - obj.points[k - 1].y },
                end: { x: obj.points[k].x, y: ph - obj.points[k].y },
                thickness: sw,
                color: col,
                opacity: obj.opacity ?? 1,
              });
            }
          } else if (obj.type === 'image' || obj.type === 'signature' || obj.type === 'stamp') {
            try {
              const pngBytes = await NS.PDFImageEditor.bakeImageForPdfExport(obj);
              const img = await outDoc.embedPng(pngBytes);
              pdfPage.drawImage(img, {
                x: obj.x,
                y: pdfY,
                width: obj.w,
                height: obj.h,
                opacity: obj.opacity ?? 1,
                rotate: degrees(-(obj.rotation || 0)),
              });
            } catch (_) {
              warnings.push(`Could not embed one image on page ${idx + 1}.`);
            }
          } else if (obj.type === 'link') {
            // Clickable PDF URI Link Annotation + styled link label
            const linkFont = await getFont('Helvetica', false, false);
            const fSize = Number(obj.fontSize) || 12;
            const label = sanitizePdfStr(obj.text || obj.url || 'https://www.opensign.in');
            const linkCol = hexToRgbPdf(obj.color || '#056cb8', rgb);
            pdfPage.drawText(label, {
              x: obj.x + 2,
              y: ph - obj.y - fSize - 2,
              size: fSize,
              font: linkFont,
              color: linkCol,
            });
            pdfPage.drawRectangle({
              x: obj.x + 2,
              y: ph - obj.y - fSize - 4,
              width: Math.min(obj.w, linkFont.widthOfTextAtSize(label, fSize)),
              height: 1,
              color: linkCol,
            });
            try {
              const linkAnnot = outDoc.context.obj({
                Type: 'Annot',
                Subtype: 'Link',
                Rect: [obj.x, pdfY, obj.x + obj.w, pdfY + obj.h],
                Border: [0, 0, 0],
                A: {
                  Type: 'Action',
                  S: 'URI',
                  URI: PDFString.of(String(obj.url || 'https://www.opensign.in')),
                },
              });
              const linkRef = outDoc.context.register(linkAnnot);
              const existingAnnots = pdfPage.node.lookupMaybe(PDFName.of('Annots'), root.PDFLib.PDFArray);
              if (existingAnnots) existingAnnots.push(linkRef);
              else pdfPage.node.set(PDFName.of('Annots'), outDoc.context.obj([linkRef]));
            } catch (_) {}
          } else if (obj.type === 'text' || obj.type === 'comment' || obj.type === 'sticky') {
            const bg = obj.type === 'sticky' ? '#fef08a' : obj.bgColor;
            if (bg && bg !== 'transparent') {
              pdfPage.drawRectangle({
                x: obj.x,
                y: pdfY,
                width: obj.w,
                height: obj.h,
                color: hexToRgbPdf(bg, rgb),
                borderColor: obj.borderWidth > 0 ? hexToRgbPdf(obj.borderColor || '#056cb8', rgb) : undefined,
                borderWidth: obj.borderWidth || 0,
                opacity: obj.opacity ?? 1,
              });
            }

            const tf = await getFont(obj.fontFamily || 'Helvetica', Boolean(obj.bold), Boolean(obj.italic));
            const baseSize = Number(obj.fontSize) || (obj.type === 'sticky' ? 11 : 14);
            const fSize = obj.scriptMode === 'super' || obj.scriptMode === 'sub' ? Math.max(6, baseSize * 0.68) : baseSize;
            const scriptShift = obj.scriptMode === 'super' ? baseSize * 0.28 : obj.scriptMode === 'sub' ? -baseSize * 0.16 : 0;

            const pad = Number(obj.padding) || 2;
            const maxInnerW = Math.max(12, obj.w - pad * 2);
            const rawText = sanitizePdfStr(obj.text || '');
            const wrappedLines = NS.PDFLayoutEngine
              ? NS.PDFLayoutEngine.wrapTextLines(rawText, { ...obj, fontSize: fSize }, maxInnerW)
              : rawText.split('\n');

            const textCol = hexToRgbPdf(obj.color || '#0b132b', rgb);
            const lh = obj.lineHeight || 1.3;

            wrappedLines.forEach((ln, li) => {
              const lineW = tf.widthOfTextAtSize(ln, fSize);
              let lx = obj.x + pad;
              if (obj.align === 'center') lx = obj.x + Math.max(pad, (obj.w - lineW) / 2);
              else if (obj.align === 'right') lx = obj.x + Math.max(pad, obj.w - pad - lineW);

              const ly = ph - obj.y - pad - fSize - li * (fSize * lh) + scriptShift;

              if (obj.textHighlightColor && obj.textHighlightColor !== 'transparent' && ln.trim()) {
                pdfPage.drawRectangle({
                  x: lx - 1,
                  y: ly - fSize * 0.2,
                  width: lineW + 2,
                  height: fSize * 1.15,
                  color: hexToRgbPdf(obj.textHighlightColor, rgb),
                  opacity: obj.opacity ?? 1,
                });
              }

              pdfPage.drawText(ln, {
                x: lx,
                y: ly,
                size: fSize,
                font: tf,
                color: textCol,
                opacity: obj.opacity ?? 1,
              });

              if (obj.underline && ln.trim()) {
                pdfPage.drawRectangle({
                  x: lx,
                  y: ly - Math.max(1.2, fSize * 0.1),
                  width: lineW,
                  height: Math.max(0.8, fSize * 0.07),
                  color: textCol,
                  opacity: obj.opacity ?? 1,
                });
              }
              if (obj.strike && ln.trim()) {
                pdfPage.drawRectangle({
                  x: lx,
                  y: ly + fSize * 0.3,
                  width: lineW,
                  height: Math.max(0.8, fSize * 0.07),
                  color: textCol,
                  opacity: obj.opacity ?? 1,
                });
              }
            });
          } else if (obj.type.startsWith('form_')) {
            try {
              const fname = `${obj.fieldName || obj.type}_${idx}_${uidFn('f')}`;
              if (obj.type === 'form_check') {
                const cb = form.createCheckBox(fname);
                cb.addToPage(pdfPage, { x: obj.x, y: pdfY, width: obj.w, height: obj.h });
              } else if (obj.type === 'form_select') {
                const dd = form.createDropdown(fname);
                dd.addOptions(['Option 1', 'Option 2', 'Option 3']);
                dd.addToPage(pdfPage, { x: obj.x, y: pdfY, width: obj.w, height: obj.h });
              } else if (obj.type === 'form_radio') {
                const rg = form.createRadioGroup(fname);
                rg.addOptionToPage('Choice 1', pdfPage, { x: obj.x, y: pdfY, width: obj.w, height: obj.h });
              } else {
                const tf = form.createTextField(fname);
                tf.setText(obj.type === 'form_date' ? new Date().toISOString().slice(0, 10) : '');
                tf.addToPage(pdfPage, { x: obj.x, y: pdfY, width: obj.w, height: obj.h });
              }
            } catch (_) {}
          }
        }

        if (idx % 3 === 2) await new Promise((r) => setTimeout(r, 0));
      }

      if (state.existingFormFields.length) {
        try {
          const outForm = outDoc.getForm();
          state.existingFormFields.forEach((ff) => {
            try {
              if (ff.type === 'PDFTextField') outForm.getTextField(ff.name).setText(String(ff.value || ''));
              else if (ff.type === 'PDFCheckBox') {
                if (ff.value) outForm.getCheckBox(ff.name).check();
                else outForm.getCheckBox(ff.name).uncheck();
              } else if (ff.type === 'PDFDropdown' && ff.value) {
                outForm.getDropdown(ff.name).select(ff.value);
              } else if (ff.type === 'PDFRadioGroup' && ff.value) {
                outForm.getRadioGroup(ff.name).select(ff.value);
              }
            } catch (_) {}
          });
          if (options.flattenForms) outForm.flatten();
        } catch (_) {}
      } else if (options.flattenForms) {
        try {
          form.flatten();
        } catch (_) {}
      }

      if (state.metadata.title) outDoc.setTitle(state.metadata.title);
      if (state.metadata.author) outDoc.setAuthor(state.metadata.author);
      if (state.metadata.subject) outDoc.setSubject(state.metadata.subject);
      if (state.metadata.keywords) {
        outDoc.setKeywords(state.metadata.keywords.split(',').map((s) => s.trim()).filter(Boolean));
      }
      if (state.metadata.creator) outDoc.setCreator(state.metadata.creator);
      if (state.metadata.producer) outDoc.setProducer(state.metadata.producer);

      const bytes = await outDoc.save({ useObjectStreams: true });
      return { bytes, usedFallbackFont, warnings };
    }
  }

  class PDFComparisonEngine {
    static summarizeChanges(state) {
      const items = [];
      (state.pages || []).forEach((pg, pIdx) => {
        const pNum = pIdx + 1;
        if (pg.rotation) {
          items.push({ page: pNum, kind: 'Page', desc: `Page rotated ${pg.rotation}°` });
        }
        for (const dm of pg.deletedNativeMasks || []) {
          items.push({ page: pNum, kind: 'Deleted', desc: `Removed existing ${dm.label || 'element'}` });
        }
        for (const obj of pg.objects || []) {
          if (obj.isInPlaceEdit) {
            items.push({
              page: pNum,
              kind: obj.isOcrReconstructed ? 'OCR Text' : 'Text Edit',
              desc: `"${(obj.originalText || '').slice(0, 22)}" → "${(obj.text || '').slice(0, 26)}"`,
            });
          } else if (obj.isExistingPdfImage) {
            items.push({ page: pNum, kind: 'Image Edit', desc: 'Modified / replaced existing PDF image' });
          } else if (obj.isExistingPdfShape) {
            items.push({ page: pNum, kind: 'Vector Edit', desc: 'Modified existing PDF shape/border' });
          } else {
            items.push({
              page: pNum,
              kind: 'Inserted',
              desc: `Added ${obj.type}${obj.text ? `: "${obj.text.slice(0, 24)}"` : ''}`,
            });
          }
        }
      });
      return items;
    }

    static async renderBeforeAfterCanvases(state, pg, fontFamilies, uidFn, beforeCanvas, afterCanvas) {
      const Mapper = NS.PDFCoordinateMapper;
      const { baseW, baseH } = Mapper.getDisplayDimensions(pg);
      const maxW = 440;
      const scale = Math.min(1.2, maxW / Math.max(1, baseW));

      beforeCanvas.width = Math.round(baseW * scale);
      beforeCanvas.height = Math.round(baseH * scale);
      const bCtx = beforeCanvas.getContext('2d');
      bCtx.fillStyle = '#ffffff';
      bCtx.fillRect(0, 0, beforeCanvas.width, beforeCanvas.height);

      if (!pg.blank && pg.sourceDocId && state.sourceDocs[pg.sourceDocId]) {
        const srcPage = await state.sourceDocs[pg.sourceDocId].pdfjsDoc.getPage(pg.sourcePageIndex + 1);
        const vp = srcPage.getViewport({ scale });
        await srcPage.render({ canvasContext: bCtx, viewport: vp }).promise;
      }

      const { bytes } = await PDFExportEngine.buildEditedPdfBytes(state, fontFamilies, uidFn, [pg], { flattenForms: false });
      const editedDoc = await root.pdfjsLib.getDocument({ data: bytes }).promise;
      const editedPage = await editedDoc.getPage(1);
      const evp = editedPage.getViewport({ scale });
      afterCanvas.width = Math.round(evp.width);
      afterCanvas.height = Math.round(evp.height);
      const aCtx = afterCanvas.getContext('2d');
      aCtx.fillStyle = '#ffffff';
      aCtx.fillRect(0, 0, afterCanvas.width, afterCanvas.height);
      await editedPage.render({ canvasContext: aCtx, viewport: evp }).promise;
      editedDoc.destroy();
    }
  }

  NS.PDFExportEngine = PDFExportEngine;
  NS.PDFComparisonEngine = PDFComparisonEngine;
})(typeof window !== 'undefined' ? window : globalThis);

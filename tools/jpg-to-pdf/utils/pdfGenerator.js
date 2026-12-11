(function (root) {
  'use strict';

  const NS = (root.OpenSignJpgToPdf = root.OpenSignJpgToPdf || {});

  function safePdfAscii(str) {
    return String(str ?? '').replace(/[^\x20-\x7E]/g, ' ').trim();
  }

  function yieldFrame() {
    return new Promise((resolve) => setTimeout(resolve, 16));
  }

  /**
   * Generate a valid PDF Uint8Array from ordered JPG items and PDF settings.
   * Calls onProgress({ stage, current, total, percent }) with real sequential progress.
   */
  async function generatePdfFromImages(images, settings, onProgress) {
    if (!root.PDFLib) {
      throw new Error('PDF generation library failed to load. Please refresh the page and try again.');
    }
    if (!Array.isArray(images) || images.length === 0) {
      throw new Error('Please upload at least one JPG image to continue.');
    }

    const { PDFDocument, StandardFonts, rgb } = root.PDFLib;
    const total = images.length;
    const emit = (stage, current, percent) => {
      if (typeof onProgress === 'function') {
        onProgress({ stage, current, total, percent: Math.max(0, Math.min(100, Math.round(percent))) });
      }
    };

    emit('Preparing images...', 0, 5);
    await yieldFrame();

    const pdfDoc = await PDFDocument.create();
    const filename = NS.Validation.sanitizeFilename(settings.filename || 'converted-images.pdf');
    pdfDoc.setTitle(filename.replace(/\.pdf$/i, ''));
    pdfDoc.setCreator('Open Sign JPG to PDF Converter (https://www.opensign.in/tools/jpg-to-pdf)');
    pdfDoc.setProducer('Open Sign');

    const wantFooterText = safePdfAscii(settings.footerText || '');
    const wantPageNums = Boolean(settings.addPageNumbers);
    const font = (wantPageNums || wantFooterText) ? await pdfDoc.embedFont(StandardFonts.Helvetica) : null;

    const bgRgb = NS.Layout.hexToRgb01(settings.backgroundColor || '#FFFFFF');
    const isWhiteBg = bgRgb.r > 0.99 && bgRgb.g > 0.99 && bgRgb.b > 0.99;
    // Choose readable footer ink based on background luminance
    const luma = 0.2126 * bgRgb.r + 0.7152 * bgRgb.g + 0.0722 * bgRgb.b;
    const footerInk = luma < 0.48 ? rgb(0.92, 0.93, 0.96) : rgb(0.32, 0.36, 0.44);

    for (let i = 0; i < total; i++) {
      const item = images[i];
      const stepPct = 10 + ((i + 0.5) / total) * 76;
      emit(`Creating PDF pages... (${i + 1} of ${total})`, i + 1, stepPct);
      await yieldFrame();

      const layout = NS.Layout.computePageLayout(item, settings);
      let jpegBytes;
      try {
        jpegBytes = await NS.Processing.prepareImageBytesForPdf(
          item,
          layout,
          settings.quality || 'high',
          settings.backgroundColor || '#FFFFFF'
        );
      } catch (err) {
        throw new Error(`Could not process "${item.name}" (page ${i + 1}): ${err.message || 'Image encoding failed.'}`);
      }

      const embeddedImg = await pdfDoc.embedJpg(jpegBytes);
      const page = pdfDoc.addPage([layout.pageW, layout.pageH]);

      if (!isWhiteBg) {
        page.drawRectangle({
          x: 0,
          y: 0,
          width: layout.pageW,
          height: layout.pageH,
          color: rgb(bgRgb.r, bgRgb.g, bgRgb.b),
        });
      }

      page.drawImage(embeddedImg, {
        x: layout.drawX,
        y: layout.drawYPdf,
        width: layout.drawW,
        height: layout.drawH,
      });

      // Optional Footer Text & Page Numbering
      if (font && (wantPageNums || wantFooterText)) {
        const fontSize = 9.5;
        const padX = Math.max(20, layout.marginPt);
        const pos = settings.pageNumberPosition || 'bottom-center';

        if (wantFooterText) {
          const footerY = 12;
          const drawFooterX = pos === 'bottom-left' && wantPageNums
            ? Math.max(padX, layout.pageW - padX - font.widthOfTextAtSize(wantFooterText, fontSize))
            : padX;
          page.drawText(wantFooterText.slice(0, 90), {
            x: drawFooterX,
            y: footerY,
            size: fontSize,
            font,
            color: footerInk,
          });
        }

        if (wantPageNums) {
          const label = `Page ${i + 1} of ${total}`;
          const textW = font.widthOfTextAtSize(label, fontSize);
          let numX = (layout.pageW - textW) / 2;
          let numY = 12;

          if (pos === 'bottom-left') {
            numX = padX;
          } else if (pos === 'bottom-right') {
            numX = Math.max(padX, layout.pageW - padX - textW);
          } else if (pos === 'top-right') {
            numX = Math.max(padX, layout.pageW - padX - textW);
            numY = layout.pageH - 18;
          }

          page.drawText(label, {
            x: numX,
            y: numY,
            size: fontSize,
            font,
            color: footerInk,
          });
        }
      }

      // Drop reference immediately for garbage collection on large batches
      jpegBytes = null;
    }

    emit('Generating document...', total, 91);
    await yieldFrame();

    const pdfBytes = await pdfDoc.save({ useObjectStreams: true });

    emit('Finalising PDF...', total, 100);
    await yieldFrame();

    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    return {
      blob,
      size: blob.size,
      pageCount: total,
      filename,
    };
  }

  NS.Generator = {
    generatePdfFromImages,
  };
})(typeof window !== 'undefined' ? window : globalThis);

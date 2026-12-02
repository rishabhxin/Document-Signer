(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const TESSERACT_CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
  const MIN_TEXT_CHARS_FOR_NATIVE = 18;
  let tesseractScriptPromise = null;

  function loadTesseractLibrary() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractScriptPromise) return tesseractScriptPromise;

    tesseractScriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_CDN;
      s.async = true;
      s.onload = () =>
        window.Tesseract ? resolve(window.Tesseract) : reject(new Error("Tesseract failed to initialize."));
      s.onerror = () => reject(new Error("Unable to load local OCR engine (Tesseract.js)."));
      document.head.appendChild(s);
    });
    return tesseractScriptPromise;
  }

  function multiplyTransform(m1, m2) {
    return [
      m1[0] * m2[0] + m1[2] * m2[1],
      m1[1] * m2[0] + m1[3] * m2[1],
      m1[0] * m2[2] + m1[2] * m2[3],
      m1[1] * m2[2] + m1[3] * m2[3],
      m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
      m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ];
  }

  function applyPoint(m, x, y) {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  }

  async function extractVectorGeometry(page, viewport) {
    const CoordinateMapper = NS.CoordinateMapper;
    const lines = [];
    const vLines = [];
    const boxes = [];
    const OPS = window.pdfjsLib.OPS;

    let opList;
    try {
      opList = await page.getOperatorList();
    } catch (_) {
      return { lines, vLines, boxes, hasLargeImage: false };
    }

    let ctm = [1, 0, 0, 1, 0, 0];
    const stack = [];
    let curX = 0;
    let curY = 0;
    let hasLargeImage = false;

    const pushSegment = (x1, y1, x2, y2) => {
      const [px1, py1] = applyPoint(ctm, x1, y1);
      const [px2, py2] = applyPoint(ctm, x2, y2);
      const p1 = CoordinateMapper.pdfPointToNormalized(px1, py1, viewport);
      const p2 = CoordinateMapper.pdfPointToNormalized(px2, py2, viewport);
      const dx = Math.abs(p2.x - p1.x);
      const dy = Math.abs(p2.y - p1.y);
      if (dx >= 0.055 && dy <= 0.008) {
        lines.push({
          x: Math.min(p1.x, p2.x),
          y: (p1.y + p2.y) / 2,
          width: dx,
          height: Math.max(0.002, dy),
          source: "vector",
        });
      } else if (dy >= 0.025 && dx <= 0.008) {
        vLines.push({
          x: (p1.x + p2.x) / 2,
          y: Math.min(p1.y, p2.y),
          width: Math.max(0.002, dx),
          height: dy,
          source: "vector-v",
        });
      }
    };

    const pushRect = (rx, ry, rw, rh) => {
      const [px1, py1] = applyPoint(ctm, rx, ry);
      const [px2, py2] = applyPoint(ctm, rx + rw, ry + rh);
      const norm = CoordinateMapper.pdfRectToNormalized([px1, py1, px2, py2], viewport);
      if (norm.width >= 0.055 && norm.height <= 0.009) {
        lines.push({ ...norm, source: "vector-rect" });
      } else if (norm.height >= 0.025 && norm.width <= 0.009) {
        vLines.push({ ...norm, source: "vector-vrect" });
      } else if (norm.width >= 0.05 && norm.width <= 0.9 && norm.height >= 0.016 && norm.height <= 0.2) {
        boxes.push({ ...norm, source: "vector-box" });
      }
    };

    const { fnArray, argsArray } = opList;
    for (let i = 0; i < fnArray.length; i++) {
      const fn = fnArray[i];
      const args = argsArray[i];

      if (fn === OPS.save) {
        stack.push(ctm.slice());
      } else if (fn === OPS.restore) {
        ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      } else if (fn === OPS.transform && args && args.length === 6) {
        ctm = multiplyTransform(ctm, args);
      } else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
        const imgW = Math.hypot(ctm[0], ctm[1]);
        const imgH = Math.hypot(ctm[2], ctm[3]);
        if (imgW >= viewport.width * 0.45 && imgH >= viewport.height * 0.35) {
          hasLargeImage = true;
        }
      } else if (fn === OPS.moveTo && args) {
        curX = args[0];
        curY = args[1];
      } else if (fn === OPS.lineTo && args) {
        pushSegment(curX, curY, args[0], args[1]);
        curX = args[0];
        curY = args[1];
      } else if (fn === OPS.rectangle && args) {
        pushRect(args[0], args[1], args[2], args[3]);
      } else if (fn === OPS.constructPath && args && args.length >= 2) {
        const ops = args[0];
        const vals = args[1];
        let vi = 0;
        for (let j = 0; j < ops.length; j++) {
          const sub = ops[j];
          if (sub === OPS.moveTo) {
            curX = vals[vi++];
            curY = vals[vi++];
          } else if (sub === OPS.lineTo) {
            const nx = vals[vi++];
            const ny = vals[vi++];
            pushSegment(curX, curY, nx, ny);
            curX = nx;
            curY = ny;
          } else if (sub === OPS.curveTo) {
            vi += 4;
            curX = vals[vi++];
            curY = vals[vi++];
          } else if (sub === OPS.curveTo2 || sub === OPS.curveTo3) {
            vi += 2;
            curX = vals[vi++];
            curY = vals[vi++];
          } else if (sub === OPS.rectangle) {
            const rx = vals[vi++];
            const ry = vals[vi++];
            const rw = vals[vi++];
            const rh = vals[vi++];
            pushRect(rx, ry, rw, rh);
          }
        }
      }
    }

    return { lines, vLines, boxes, hasLargeImage };
  }

  async function extractFormWidgets(page, viewport) {
    const CoordinateMapper = NS.CoordinateMapper;
    const widgets = [];
    let annots = [];
    try {
      annots = await page.getAnnotations();
    } catch (_) {
      return widgets;
    }

    for (const a of annots) {
      if (a.subtype !== "Widget" || !a.rect) continue;
      const ft = a.fieldType;
      if (ft !== "Sig" && ft !== "Tx") continue;
      const box = CoordinateMapper.pdfRectToNormalized(a.rect, viewport);
      if (box.width < 0.02 || box.height < 0.01) continue;
      widgets.push({
        ...box,
        fieldType: ft,
        fieldName: (a.fieldName || "").trim(),
        altText: (a.alternativeText || "").trim(),
        readOnly: !!a.readOnly,
      });
    }
    return widgets;
  }

  function detectCanvasVisualElements(canvas) {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h).data;
    const lines = [];
    const vLines = [];
    const boxes = [];
    const minRunPx = Math.floor(w * 0.085);

    const isDarkAt = (x, y) => {
      const idx = (y * w + x) * 4;
      return img[idx] * 0.299 + img[idx + 1] * 0.587 + img[idx + 2] * 0.114 < 170;
    };

    for (let y = 3; y < h - 3; y += 2) {
      let runStart = -1;
      let darkCount = 0;
      let gap = 0;
      for (let x = 0; x < w; x++) {
        if (isDarkAt(x, y)) {
          if (runStart === -1) runStart = x;
          darkCount++;
          gap = 0;
        } else if (runStart !== -1) {
          gap++;
          if (gap > 7) {
            const runLen = x - gap - runStart;
            if (runLen >= minRunPx && darkCount / Math.max(1, runLen) >= 0.22) {
              lines.push({
                x: runStart / w,
                y: y / h,
                width: runLen / w,
                height: 0.003,
                source: darkCount / runLen < 0.65 ? "ocr-dotted-line" : "ocr-line",
              });
            }
            runStart = -1;
            darkCount = 0;
            gap = 0;
          }
        }
      }
      if (runStart !== -1) {
        const runLen = w - runStart;
        if (runLen >= minRunPx && darkCount / Math.max(1, runLen) >= 0.22) {
          lines.push({
            x: runStart / w,
            y: y / h,
            width: runLen / w,
            height: 0.003,
            source: darkCount / runLen < 0.65 ? "ocr-dotted-line" : "ocr-line",
          });
        }
      }
    }

    const minVRunPx = Math.floor(h * 0.025);
    for (let x = 3; x < w - 3; x += 4) {
      let runStart = -1;
      let gap = 0;
      for (let y = 0; y < h; y += 2) {
        if (isDarkAt(x, y)) {
          if (runStart === -1) runStart = y;
          gap = 0;
        } else if (runStart !== -1) {
          gap += 2;
          if (gap > 4) {
            const runLen = y - gap - runStart;
            if (runLen >= minVRunPx) {
              vLines.push({ x: x / w, y: runStart / h, width: 0.003, height: runLen / h, source: "ocr-vline" });
            }
            runStart = -1;
            gap = 0;
          }
        }
      }
    }

    const mergedH = [];
    for (const ln of lines) {
      const prev = mergedH.find(
        (m) => Math.abs(m.y - ln.y) < 0.008 && Math.abs(m.x - ln.x) < 0.03 && Math.abs(m.width - ln.width) < 0.05
      );
      if (!prev) mergedH.push(ln);
    }

    for (let i = 0; i < mergedH.length; i++) {
      const top = mergedH[i];
      if (top.width < 0.08 || top.width > 0.85) continue;
      for (let j = i + 1; j < mergedH.length; j++) {
        const bot = mergedH[j];
        const dy = bot.y - top.y;
        if (dy < 0.022 || dy > 0.16) continue;
        if (Math.abs(bot.x - top.x) > 0.02 || Math.abs(bot.width - top.width) > 0.03) continue;
        const hasLeft = vLines.some((v) => Math.abs(v.x - top.x) < 0.02 && v.y <= top.y + 0.015 && v.y + v.height >= bot.y - 0.015);
        const hasRight = vLines.some((v) => Math.abs(v.x - (top.x + top.width)) < 0.02 && v.y <= top.y + 0.015 && v.y + v.height >= bot.y - 0.015);
        if (hasLeft && hasRight) {
          boxes.push({ x: top.x, y: top.y, width: top.width, height: dy, source: "ocr-box" });
          break;
        }
      }
    }

    return { lines: mergedH, vLines, boxes };
  }

  async function extractPageWithOcr(page, pageIndex, totalPages, ocrHolder, signal, onProgress) {
    const CoordinateMapper = NS.CoordinateMapper;
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    onProgress?.({
      stage: "ocr",
      message: `Running local OCR on page ${pageIndex + 1} of ${totalPages}...`,
      progress: 0.14 + ((pageIndex + 0.25) / totalPages) * 0.56,
    });

    const baseVp = page.getViewport({ scale: 1 });
    const maxDim = 2000;
    const scale = Math.min(2.0, maxDim / Math.max(baseVp.width, baseVp.height));
    const vp = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext("2d", { alpha: false });
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const visual = detectCanvasVisualElements(canvas);
    const items = [];

    try {
      const Tesseract = await loadTesseractLibrary();
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      if (!ocrHolder.worker) {
        ocrHolder.worker = await Tesseract.createWorker("eng", 1, {
          logger: (m) => {
            if (m.status === "recognizing text" && typeof m.progress === "number") {
              const pct = Math.round(m.progress * 100);
              onProgress?.({
                stage: "ocr",
                message: `Running local OCR on page ${pageIndex + 1} of ${totalPages} (${pct}%)...`,
                progress: 0.14 + ((pageIndex + m.progress) / totalPages) * 0.56,
              });
            }
          },
        });
      }

      const { data } = await ocrHolder.worker.recognize(canvas);
      const words = data?.words || [];
      for (const w of words) {
        const text = (w.text || "").trim();
        if (!text || (w.confidence != null && w.confidence < 22)) continue;
        const box = CoordinateMapper.ocrBoxToNormalized(w.bbox, canvas.width, canvas.height);
        items.push({ text, x: box.x, y: box.y, width: box.width, height: box.height, fontSize: box.height, source: "ocr" });
      }
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      return { items: [], lines: visual.lines, vLines: visual.vLines, boxes: visual.boxes, ocrFailed: true };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }

    return { items, lines: visual.lines, vLines: visual.vLines, boxes: visual.boxes, ocrFailed: false };
  }

  NS.extractDocumentPages = async function extractDocumentPages(pdfBytes, { signal, onProgress } = {}) {
    const pdfjsLib = window.pdfjsLib;
    if (!pdfjsLib) throw new Error("PDF.js is not loaded.");

    onProgress?.({ stage: "reading", message: "Reading full multi-page PDF...", progress: 0.05 });

    let pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: pdfBytes.slice() }).promise;
    } catch (err) {
      if (err?.name === "PasswordException") {
        throw Object.assign(new Error("This PDF is encrypted or password-protected."), { code: "ENCRYPTED" });
      }
      throw Object.assign(new Error("Unsupported or unreadable PDF document."), { code: "UNSUPPORTED" });
    }

    const totalPages = pdf.numPages;
    const pagesData = [];
    const ocrHolder = { worker: null };
    let hadScannedPages = false;
    let hadOcrErrors = false;

    const cleanupOcr = async () => {
      if (ocrHolder.worker) {
        const w = ocrHolder.worker;
        ocrHolder.worker = null;
        try { await w.terminate(); } catch (_) {}
      }
    };

    const onAbort = () => {
      cleanupOcr();
      try { pdf.destroy?.(); } catch (_) {}
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      for (let i = 1; i <= totalPages; i++) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

        onProgress?.({
          stage: "extracting",
          message: `Analysing page ${i} of ${totalPages}...`,
          progress: 0.08 + ((i - 1) / totalPages) * 0.58,
        });

        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1 });
        const textContent = await page.getTextContent();
        const { lines, vLines, boxes, hasLargeImage } = await extractVectorGeometry(page, viewport);
        const widgets = await extractFormWidgets(page, viewport);

        const items = [];
        let alphaNumCount = 0;

        for (const raw of textContent.items) {
          const str = raw.str;
          if (!str || !str.trim()) continue;
          alphaNumCount += (str.match(/[a-zA-Z0-9\u0900-\u097F]/g) || []).length;

          const tx = pdfjsLib.Util.transform(viewport.transform, raw.transform);
          const fontHeight = Math.hypot(tx[2], tx[3]) || Math.abs(raw.height) || 10;
          const itemWidth = Math.abs(raw.width) || fontHeight * str.length * 0.5;
          const vx = tx[4];
          const vy = tx[5] - fontHeight * 0.85;

          const vw = viewport.width || 1;
          const vh = viewport.height || 1;
          const x = Math.min(1, Math.max(0, vx / vw));
          const y = Math.min(1, Math.max(0, vy / vh));
          const width = Math.min(1 - x, Math.max(0.002, itemWidth / vw));
          const height = Math.min(1 - y, Math.max(0.004, fontHeight / vh));

          items.push({ text: str, x, y, width, height, fontSize: height, source: "pdf" });
        }

        let isScanned = false;
        let combinedLines = lines;
        let combinedVLines = vLines;
        let combinedBoxes = boxes;

        if ((alphaNumCount < MIN_TEXT_CHARS_FOR_NATIVE || (hasLargeImage && alphaNumCount < 45)) && widgets.length === 0) {
          isScanned = true;
          hadScannedPages = true;
          const ocrRes = await extractPageWithOcr(page, i - 1, totalPages, ocrHolder, signal, onProgress);
          if (ocrRes.ocrFailed) hadOcrErrors = true;
          items.push(...ocrRes.items);
          combinedLines = lines.concat(ocrRes.lines);
          combinedVLines = vLines.concat(ocrRes.vLines);
          combinedBoxes = boxes.concat(ocrRes.boxes);
        }

        pagesData.push({
          pageIndex: i - 1,
          width: viewport.width,
          height: viewport.height,
          rotation: page.rotate || 0,
          isScanned,
          items,
          lines: combinedLines,
          vLines: combinedVLines,
          boxes: combinedBoxes,
          widgets,
        });

        page.cleanup?.();
        await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      signal?.removeEventListener("abort", onAbort);
      await cleanupOcr();
      try { await pdf.destroy?.(); } catch (_) {}
    }

    return { totalPages, pages: pagesData, hadScannedPages, hadOcrErrors };
  };
})(typeof self !== "undefined" ? self : window);

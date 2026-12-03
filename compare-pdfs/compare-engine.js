(function (root) {
  "use strict";

  const NS = (root.OpenSignCompare = root.OpenSignCompare || {});
  const TESSERACT_CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
  let tesseractPromise = null;

  function loadTesseract() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (tesseractPromise) return tesseractPromise;
    tesseractPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = TESSERACT_CDN;
      s.async = true;
      s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error("OCR engine failed to load.")));
      s.onerror = () => reject(new Error("Could not load Tesseract.js OCR library."));
      document.head.appendChild(s);
    });
    return tesseractPromise;
  }

  /* =========================================================
     1. PDFLoader
     ========================================================= */
  const PDFLoader = {
    async load(bytes, password = "") {
      const pdfjsLib = window.pdfjsLib;
      if (!pdfjsLib) throw new Error("PDF.js library is not available.");
      try {
        const task = pdfjsLib.getDocument({
          data: bytes.slice(),
          password: password || undefined,
        });
        const pdf = await task.promise;
        if (!pdf || pdf.numPages < 1) {
          throw Object.assign(new Error("This PDF contains no pages."), { code: "EMPTY" });
        }
        return pdf;
      } catch (err) {
        if (err?.name === "PasswordException") {
          throw Object.assign(
            new Error(err.code === 2 ? "Incorrect PDF password." : "This PDF is password-protected."),
            { code: "PASSWORD_REQUIRED", incorrect: err.code === 2 }
          );
        }
        throw Object.assign(new Error("Corrupt or unreadable PDF file."), { code: "CORRUPT" });
      }
    },

    parsePageRange(rangeStr, totalPages) {
      const clean = String(rangeStr || "").trim();
      if (!clean) return Array.from({ length: totalPages }, (_, i) => i + 1);
      const out = new Set();
      for (const part of clean.split(",")) {
        const p = part.trim();
        if (!p) continue;
        if (p.includes("-")) {
          const [a, b] = p.split("-").map((n) => parseInt(n.trim(), 10));
          if (!Number.isNaN(a) && !Number.isNaN(b)) {
            const start = Math.max(1, Math.min(a, b));
            const end = Math.min(totalPages, Math.max(a, b));
            for (let k = start; k <= end; k++) out.add(k);
          }
        } else {
          const n = parseInt(p, 10);
          if (!Number.isNaN(n) && n >= 1 && n <= totalPages) out.add(n);
        }
      }
      const arr = Array.from(out).sort((a, b) => a - b);
      return arr.length ? arr : Array.from({ length: totalPages }, (_, i) => i + 1);
    },
  };

  /* =========================================================
     2. OCRProcessor (Local Browser Tesseract.js)
     ========================================================= */
  const OCRProcessor = {
    async recognizePage(page, pageNum, totalPages, ocrHolder, onProgress, signal) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const Tesseract = await loadTesseract();
      if (!ocrHolder.worker) {
        ocrHolder.worker = await Tesseract.createWorker("eng", 1, {
          logger: (m) => {
            if (m.status === "recognizing text" && typeof m.progress === "number") {
              onProgress?.(`Running local OCR on page ${pageNum} of ${totalPages} (${Math.round(m.progress * 100)}%)...`);
            }
          },
        });
      }

      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(1.9, 1800 / Math.max(baseVp.width, baseVp.height));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext("2d", { alpha: false });
      await page.render({ canvasContext: ctx, viewport: vp }).promise;

      try {
        const { data } = await ocrHolder.worker.recognize(canvas);
        const words = [];
        for (const w of data?.words || []) {
          const txt = (w.text || "").trim();
          if (!txt || (w.confidence != null && w.confidence < 25)) continue;
          const b = w.bbox;
          words.push({
            text: txt,
            page: pageNum,
            x: Math.max(0, Math.min(1, b.x0 / canvas.width)),
            y: Math.max(0, Math.min(1, b.y0 / canvas.height)),
            width: Math.max(0.004, Math.min(1, (b.x1 - b.x0) / canvas.width)),
            height: Math.max(0.006, Math.min(1, (b.y1 - b.y0) / canvas.height)),
            font: "ocr",
            fromOcr: true,
          });
        }
        return words;
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    },
  };

  /* =========================================================
     3. PDFTextExtractor
     ========================================================= */
  const PDFTextExtractor = {
    async extract(pdf, pageNumbers, { enableOcr = false, docLabel = "A", onProgress, signal } = {}) {
      const pdfjsLib = window.pdfjsLib;
      const pages = [];
      const ocrHolder = { worker: null };
      let ocrUsedPages = [];
      let scannedWithoutOcr = 0;

      try {
        for (let idx = 0; idx < pageNumbers.length; idx++) {
          if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
          const pageNum = pageNumbers[idx];
          onProgress?.(`Extracting Document ${docLabel}: page ${pageNum} (${idx + 1}/${pageNumbers.length})...`, (idx + 1) / pageNumbers.length);

          const page = await pdf.getPage(pageNum);
          const vp = page.getViewport({ scale: 1 });
          const content = await page.getTextContent();

          let words = [];
          let alphaCount = 0;

          for (const item of content.items) {
            const rawStr = String(item.str || "");
            if (!rawStr.trim()) continue;
            alphaCount += (rawStr.match(/[a-zA-Z0-9\u0900-\u097F]/g) || []).length;

            const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
            const fh = Math.hypot(tx[2], tx[3]) || Math.abs(item.height) || 10;
            const totalW = Math.abs(item.width) || fh * rawStr.length * 0.5;
            const vx = tx[4];
            const vy = tx[5] - fh * 0.85;

            const vw = vp.width || 1;
            const vh = vp.height || 1;
            const parts = rawStr.match(/\S+/g) || [];
            let cursor = 0;

            for (const part of parts) {
              const pos = rawStr.indexOf(part, cursor);
              cursor = pos + part.length;
              const fracStart = rawStr.length ? pos / rawStr.length : 0;
              const fracLen = rawStr.length ? part.length / rawStr.length : 1;

              const nx = Math.max(0, Math.min(1, (vx + totalW * fracStart) / vw));
              const ny = Math.max(0, Math.min(1, vy / vh));
              const nw = Math.max(0.003, Math.min(1 - nx, (totalW * fracLen) / vw));
              const nh = Math.max(0.006, Math.min(1 - ny, fh / vh));

              words.push({
                text: part,
                page: pageNum,
                x: nx,
                y: ny,
                width: nw,
                height: nh,
                font: item.fontName || "",
                fromOcr: false,
              });
            }
          }

          let isScanned = alphaCount < 15;
          if (isScanned) {
            if (enableOcr) {
              try {
                const ocrWords = await OCRProcessor.recognizePage(page, pageNum, pageNumbers.length, ocrHolder, onProgress, signal);
                if (ocrWords.length) {
                  words = ocrWords;
                  ocrUsedPages.push(pageNum);
                }
              } catch (err) {
                if (err?.name === "AbortError") throw err;
              }
            } else {
              scannedWithoutOcr++;
            }
          }

          const paragraphs = groupWordsIntoParagraphs(words, pageNum);
          pages.push({
            pageNum,
            width: vp.width,
            height: vp.height,
            rotation: page.rotate || 0,
            isScanned,
            words,
            paragraphs,
          });
          page.cleanup?.();
          await new Promise((r) => setTimeout(r, 0));
        }
      } finally {
        if (ocrHolder.worker) {
          try { await ocrHolder.worker.terminate(); } catch (_) {}
        }
      }

      return { pages, ocrUsedPages, scannedWithoutOcr };
    },
  };

  function groupWordsIntoParagraphs(words, pageNum) {
    if (!words.length) return [];
    const sorted = [...words].sort((a, b) => a.y - b.y || a.x - b.x);
    const lines = [];

    for (const w of sorted) {
      const midY = w.y + w.height / 2;
      let line = lines.find((l) => Math.abs(l.midY - midY) <= Math.max(l.avgH, w.height) * 0.65);
      if (!line) {
        line = { words: [], midY, avgH: w.height, minY: w.y, maxY: w.y + w.height };
        lines.push(line);
      }
      line.words.push(w);
      line.minY = Math.min(line.minY, w.y);
      line.maxY = Math.max(line.maxY, w.y + w.height);
      line.avgH = line.words.reduce((s, t) => s + t.height, 0) / line.words.length;
      line.midY = line.words.reduce((s, t) => s + t.y + t.height / 2, 0) / line.words.length;
    }

    lines.sort((a, b) => a.minY - b.minY);
    lines.forEach((l) => l.words.sort((a, b) => a.x - b.x));

    const paragraphs = [];
    let cur = null;

    for (const line of lines) {
      const gap = cur ? line.minY - cur.maxY : 999;
      const lineGapThreshold = Math.max(0.016, line.avgH * 1.45);
      if (!cur || gap > lineGapThreshold) {
        if (cur) paragraphs.push(finalizePara(cur, pageNum));
        cur = { words: [...line.words], minY: line.minY, maxY: line.maxY };
      } else {
        cur.words.push(...line.words);
        cur.maxY = Math.max(cur.maxY, line.maxY);
      }
    }
    if (cur) paragraphs.push(finalizePara(cur, pageNum));
    return paragraphs;
  }

  function finalizePara(cur, pageNum) {
    const text = cur.words.map((w) => w.text).join(" ").trim();
    const x1 = Math.min(...cur.words.map((w) => w.x));
    const y1 = Math.min(...cur.words.map((w) => w.y));
    const x2 = Math.max(...cur.words.map((w) => w.x + w.width));
    const y2 = Math.max(...cur.words.map((w) => w.y + w.height));
    return {
      page: pageNum,
      text,
      words: cur.words,
      box: { x: x1, y: y1, width: Math.max(0.01, x2 - x1), height: Math.max(0.01, y2 - y1) },
    };
  }

  /* =========================================================
     4. TextNormalizer
     ========================================================= */
  const TextNormalizer = {
    normalizeToken(tok, opts) {
      let s = String(tok || "");
      if (opts.ignoreCase) s = s.toLowerCase();
      if (opts.ignorePunctuation) s = s.replace(/[.,;:!?'"()\[\]{}\-–—/\\]/g, "");
      if (opts.ignoreWhitespace || opts.ignoreLineBreaks) s = s.replace(/\s+/g, " ").trim();
      return s;
    },

    normalizeParagraphText(text, opts) {
      let s = String(text || "");
      if (opts.ignoreCase) s = s.toLowerCase();
      if (opts.ignorePunctuation) s = s.replace(/[.,;:!?'"()\[\]{}\-–—/\\]/g, " ");
      if (opts.ignoreWhitespace || opts.ignoreLineBreaks || opts.ignoreFormatting) {
        s = s.replace(/\s+/g, " ").trim();
      }
      return s;
    },
  };

  /* =========================================================
     5. DiffEngine (Myers O(ND) Algorithm)
     ========================================================= */
  function myersDiff(aKeys, bKeys) {
    const N = aKeys.length;
    const M = bKeys.length;
    const MAX = N + M;
    if (MAX === 0) return [];

    // Guard for extremely large token arrays: chunked LCS fallback if > 6000 combined tokens
    if (MAX > 6000) {
      return fastWindowDiff(aKeys, bKeys);
    }

    const offset = MAX;
    let v = new Int32Array(2 * MAX + 1);
    const trace = [];

    for (let d = 0; d <= MAX; d++) {
      trace.push(v.slice());
      for (let k = -d; k <= d; k += 2) {
        let x;
        if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
          x = v[offset + k + 1];
        } else {
          x = v[offset + k - 1] + 1;
        }
        let y = x - k;
        while (x < N && y < M && aKeys[x] === bKeys[y]) {
          x++;
          y++;
        }
        v[offset + k] = x;
        if (x >= N && y >= M) {
          return backtrackMyers(trace, aKeys, bKeys, offset);
        }
      }
    }
    return [];
  }

  function backtrackMyers(trace, aKeys, bKeys, offset) {
    let x = aKeys.length;
    let y = bKeys.length;
    const ops = [];

    for (let d = trace.length - 1; d > 0; d--) {
      const v = trace[d];
      const k = x - y;
      let prevK;
      if (k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])) {
        prevK = k + 1;
      } else {
        prevK = k - 1;
      }
      const prevX = v[offset + prevK];
      const prevY = prevX - prevK;

      while (x > prevX && y > prevY) {
        ops.push({ op: "equal", aIdx: x - 1, bIdx: y - 1 });
        x--;
        y--;
      }
      if (x === prevX) {
        ops.push({ op: "insert", bIdx: y - 1 });
        y--;
      } else {
        ops.push({ op: "delete", aIdx: x - 1 });
        x--;
      }
    }
    while (x > 0 && y > 0) {
      ops.push({ op: "equal", aIdx: x - 1, bIdx: y - 1 });
      x--;
      y--;
    }
    ops.reverse();
    return ops;
  }

  function fastWindowDiff(aKeys, bKeys) {
    const ops = [];
    let i = 0, j = 0;
    const WIN = 60;
    while (i < aKeys.length && j < bKeys.length) {
      if (aKeys[i] === bKeys[j]) {
        ops.push({ op: "equal", aIdx: i++, bIdx: j++ });
      } else {
        let foundA = -1, foundB = -1;
        for (let d = 1; d <= WIN; d++) {
          if (i + d < aKeys.length && aKeys[i + d] === bKeys[j]) { foundA = i + d; break; }
          if (j + d < bKeys.length && aKeys[i] === bKeys[j + d]) { foundB = j + d; break; }
        }
        if (foundA !== -1 && (foundB === -1 || foundA - i <= foundB - j)) {
          while (i < foundA) ops.push({ op: "delete", aIdx: i++ });
        } else if (foundB !== -1) {
          while (j < foundB) ops.push({ op: "insert", bIdx: j++ });
        } else {
          ops.push({ op: "delete", aIdx: i++ });
          ops.push({ op: "insert", bIdx: j++ });
        }
      }
    }
    while (i < aKeys.length) ops.push({ op: "delete", aIdx: i++ });
    while (j < bKeys.length) ops.push({ op: "insert", bIdx: j++ });
    return ops;
  }

  function tokenJaccard(strA, strB) {
    const setA = new Set(strA.toLowerCase().split(/\s+/).filter((w) => w.length > 1));
    const setB = new Set(strB.toLowerCase().split(/\s+/).filter((w) => w.length > 1));
    if (!setA.size || !setB.size) return 0;
    let inter = 0;
    for (const w of setA) if (setB.has(w)) inter++;
    return inter / (setA.size + setB.size - inter);
  }

  function mergeWordBoxes(words) {
    if (!words || !words.length) return [];
    const byPage = new Map();
    for (const w of words) {
      if (!byPage.has(w.page)) byPage.set(w.page, []);
      byPage.get(w.page).push(w);
    }
    const boxes = [];
    for (const [page, list] of byPage.entries()) {
      const sorted = [...list].sort((a, b) => a.y - b.y || a.x - b.x);
      let cur = null;
      for (const w of sorted) {
        if (
          cur &&
          Math.abs(w.y - cur.y) <= Math.max(cur.height, w.height) * 0.65 &&
          w.x <= cur.x + cur.width + 0.025
        ) {
          const right = Math.max(cur.x + cur.width, w.x + w.width);
          const bottom = Math.max(cur.y + cur.height, w.y + w.height);
          cur.x = Math.min(cur.x, w.x);
          cur.y = Math.min(cur.y, w.y);
          cur.width = right - cur.x;
          cur.height = bottom - cur.y;
        } else {
          if (cur) boxes.push(cur);
          cur = { page, x: w.x, y: w.y, width: w.width, height: w.height };
        }
      }
      if (cur) boxes.push(cur);
    }
    return boxes;
  }

  /* =========================================================
     6. ImportantChangeDetector (Rule-Based)
     ========================================================= */
  const ImportantChangeDetector = {
    CURRENCY_RE: /(?:₹|Rs\.?|INR|\$|USD|€|EUR|£|GBP|AED)\s*\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s*(?:%|percent|lakhs?|crores?|days?|months?|years?|hours?)\b/i,
    DATE_RE: /\b(?:\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{4}[/.-]\d{1,2}[/.-]\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{2,4})\b/i,
    ID_RE: /\b(?:[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]|[A-Z]{5}[0-9]{4}[A-Z]|(?:INV|PO|REF|EMP|AGMT)[-/#]?\d[\w-]*)\b/,
    CRITICAL_WORDS_RE: /\b(must|shall|may|will|not|unless|except|required|optional|approved|terminated|cancelled|canceled|non-?refundable|indemnify|liability|exclusive|sole|penalty|interest|deadline|expiry|renewal)\b/i,
    NEGATION_RE: /\b(not|no|never|without|except|unless)\b/i,
    NUMBER_RE: /\b\d[\d,]*(?:\.\d+)?\b/,

    analyze(change) {
      const orig = String(change.originalText || "");
      const rev = String(change.revisedText || "");
      const combined = `${orig} ${rev}`;
      const flags = [];
      let category = "";
      let severity = "normal";

      // Check negation flip ("eligible" -> "not eligible")
      const origNeg = this.NEGATION_RE.test(orig);
      const revNeg = this.NEGATION_RE.test(rev);
      if (origNeg !== revNeg) {
        flags.push("Negation / Obligation Flip");
        category = "Critical Language";
        severity = "high";
      }

      if (this.CURRENCY_RE.test(combined)) {
        flags.push("Amount / Terms Changed");
        category = category || (/\b\d+\s*(?:days?|months?|years?)\b/i.test(combined) ? "Payment Terms / Duration" : "Monetary Value / Rate");
        severity = "high";
      } else if (this.DATE_RE.test(combined)) {
        flags.push("Date / Deadline Changed");
        category = category || "Dates & Deadlines";
        severity = "high";
      } else if (this.ID_RE.test(combined)) {
        flags.push("Identifier / Reference Changed");
        category = category || "Identifiers & Numbers";
        severity = "high";
      } else if (this.CRITICAL_WORDS_RE.test(combined)) {
        flags.push("Key Clause Wording");
        category = category || "Obligations & Clauses";
        severity = severity === "high" ? "high" : "high";
      } else if (this.NUMBER_RE.test(orig) && this.NUMBER_RE.test(rev) && orig.match(/\d[\d,.]*/g)?.join("|") !== rev.match(/\d[\d,.]*/g)?.join("|")) {
        flags.push("Numeric Value Changed");
        category = category || "Numbers & Quantities";
        severity = "high";
      }

      return {
        isImportant: severity === "high",
        severity,
        category: category || (change.type === "moved" ? "Moved Paragraph" : "Content Change"),
        reason: flags.join(" · "),
      };
    },
  };

  /* =========================================================
     7. PageAligner & Full Text Comparison Pipeline
     ========================================================= */
  const PageAligner = {
    compareDocuments(docA, docB, opts) {
      const parasA = docA.pages.flatMap((p) => p.paragraphs);
      const parasB = docB.pages.flatMap((p) => p.paragraphs);

      const keysA = parasA.map((p) => TextNormalizer.normalizeParagraphText(p.text, opts));
      const keysB = parasB.map((p) => TextNormalizer.normalizeParagraphText(p.text, opts));

      // Align paragraphs across pages using Myers diff so inserting a paragraph doesn't cascade errors
      const paraOps = myersDiff(keysA, keysB);

      const changes = [];
      let changeSeq = 1;

      const unmatchedDeletedParas = [];
      const unmatchedInsertedParas = [];

      // Group contiguous delete + insert paragraph runs
      let i = 0;
      while (i < paraOps.length) {
        if (paraOps[i].op === "equal") {
          i++;
          continue;
        }
        const dels = [];
        const ins = [];
        while (i < paraOps.length && paraOps[i].op !== "equal") {
          if (paraOps[i].op === "delete") dels.push(parasA[paraOps[i].aIdx]);
          else if (paraOps[i].op === "insert") ins.push(parasB[paraOps[i].bIdx]);
          i++;
        }

        // Pair similar paragraphs inside this hunk for fine word-level diffing
        const usedIns = new Set();
        const usedDels = new Set();

        for (let dIdx = 0; dIdx < dels.length; dIdx++) {
          let bestJ = -1;
          let bestSim = 0;
          for (let jIdx = 0; jIdx < ins.length; jIdx++) {
            if (usedIns.has(jIdx)) continue;
            const sim = tokenJaccard(
              TextNormalizer.normalizeParagraphText(dels[dIdx].text, opts),
              TextNormalizer.normalizeParagraphText(ins[jIdx].text, opts)
            );
            if (sim > bestSim) {
              bestSim = sim;
              bestJ = jIdx;
            }
          }

          if (bestJ !== -1 && bestSim >= 0.28) {
            usedDels.add(dIdx);
            usedIns.add(bestJ);
            const wordChanges = diffParagraphWords(dels[dIdx], ins[bestJ], opts, () => `CHG-${String(changeSeq++).padStart(3, "0")}`);
            changes.push(...wordChanges);
          }
        }

        dels.forEach((p, idx) => { if (!usedDels.has(idx)) unmatchedDeletedParas.push(p); });
        ins.forEach((p, idx) => { if (!usedIns.has(idx)) unmatchedInsertedParas.push(p); });
      }

      // Moved Content Detection across different pages/locations
      const movedDelSet = new Set();
      const movedInsSet = new Set();

      if (opts.detectMoved) {
        for (let dIdx = 0; dIdx < unmatchedDeletedParas.length; dIdx++) {
          const pA = unmatchedDeletedParas[dIdx];
          if (pA.words.length < 5) continue;
          const normA = TextNormalizer.normalizeParagraphText(pA.text, opts);
          let bestJ = -1;
          let bestSim = 0;

          for (let jIdx = 0; jIdx < unmatchedInsertedParas.length; jIdx++) {
            if (movedInsSet.has(jIdx)) continue;
            const pB = unmatchedInsertedParas[jIdx];
            if (pB.words.length < 5) continue;
            const sim = tokenJaccard(normA, TextNormalizer.normalizeParagraphText(pB.text, opts));
            if (sim > bestSim) {
              bestSim = sim;
              bestJ = jIdx;
            }
          }

          if (bestJ !== -1 && bestSim >= 0.78) {
            movedDelSet.add(dIdx);
            movedInsSet.add(bestJ);
            const pB = unmatchedInsertedParas[bestJ];
            changes.push({
              id: `CHG-${String(changeSeq++).padStart(3, "0")}`,
              type: "moved",
              pageA: pA.page,
              pageB: pB.page,
              originalText: pA.text,
              revisedText: pB.text,
              boxesA: mergeWordBoxes(pA.words),
              boxesB: mergeWordBoxes(pB.words),
              confidence: Math.round(bestSim * 100),
            });
          }
        }
      }

      // Emit remaining pure deletions and additions
      unmatchedDeletedParas.forEach((pA, idx) => {
        if (movedDelSet.has(idx)) return;
        changes.push({
          id: `CHG-${String(changeSeq++).padStart(3, "0")}`,
          type: "deleted",
          pageA: pA.page,
          pageB: null,
          originalText: pA.text,
          revisedText: "",
          boxesA: mergeWordBoxes(pA.words),
          boxesB: [],
          confidence: 95,
        });
      });

      unmatchedInsertedParas.forEach((pB, idx) => {
        if (movedInsSet.has(idx)) return;
        changes.push({
          id: `CHG-${String(changeSeq++).padStart(3, "0")}`,
          type: "added",
          pageA: null,
          pageB: pB.page,
          originalText: "",
          revisedText: pB.text,
          boxesA: [],
          boxesB: mergeWordBoxes(pB.words),
          confidence: 95,
        });
      });

      // Annotate Important Changes (rule-based) and sort by page order
      const enriched = changes.map((c) => {
        const imp = opts.detectImportant
          ? ImportantChangeDetector.analyze(c)
          : { isImportant: false, severity: "normal", category: "Content Change", reason: "" };
        return { ...c, ...imp };
      });

      enriched.sort((a, b) => {
        const pa = a.pageA ?? a.pageB ?? 9999;
        const pb = b.pageA ?? b.pageB ?? 9999;
        if (pa !== pb) return pa - pb;
        const ya = a.boxesA[0]?.y ?? a.boxesB[0]?.y ?? 0;
        const yb = b.boxesA[0]?.y ?? b.boxesB[0]?.y ?? 0;
        return ya - yb;
      });

      return enriched;
    },
  };

  function diffParagraphWords(pA, pB, opts, nextIdFn) {
    const wordsA = pA.words.filter((w) => TextNormalizer.normalizeToken(w.text, opts) !== "");
    const wordsB = pB.words.filter((w) => TextNormalizer.normalizeToken(w.text, opts) !== "");
    const keysA = wordsA.map((w) => TextNormalizer.normalizeToken(w.text, opts));
    const keysB = wordsB.map((w) => TextNormalizer.normalizeToken(w.text, opts));

    const ops = myersDiff(keysA, keysB);
    const out = [];
    let i = 0;

    while (i < ops.length) {
      if (ops[i].op === "equal") { i++; continue; }
      const delWords = [];
      const addWords = [];
      while (i < ops.length && ops[i].op !== "equal") {
        if (ops[i].op === "delete") delWords.push(wordsA[ops[i].aIdx]);
        else if (ops[i].op === "insert") addWords.push(wordsB[ops[i].bIdx]);
        i++;
      }

      if (delWords.length && addWords.length) {
        out.push({
          id: nextIdFn(),
          type: "modified",
          pageA: pA.page,
          pageB: pB.page,
          originalText: delWords.map((w) => w.text).join(" "),
          revisedText: addWords.map((w) => w.text).join(" "),
          boxesA: mergeWordBoxes(delWords),
          boxesB: mergeWordBoxes(addWords),
          confidence: 96,
        });
      } else if (delWords.length) {
        out.push({
          id: nextIdFn(),
          type: "deleted",
          pageA: pA.page,
          pageB: pB.page,
          originalText: delWords.map((w) => w.text).join(" "),
          revisedText: "",
          boxesA: mergeWordBoxes(delWords),
          boxesB: [],
          confidence: 96,
        });
      } else if (addWords.length) {
        out.push({
          id: nextIdFn(),
          type: "added",
          pageA: pA.page,
          pageB: pB.page,
          originalText: "",
          revisedText: addWords.map((w) => w.text).join(" "),
          boxesA: [],
          boxesB: mergeWordBoxes(addWords),
          confidence: 96,
        });
      }
    }
    return out;
  }

  /* =========================================================
     8. VisualComparisonEngine (Canvas Pixel Diffing)
     ========================================================= */
  const VisualComparisonEngine = {
    async comparePages(pdfA, pdfB, pagesA, pagesB, { onProgress, signal } = {}) {
      const count = Math.max(pagesA.length, pagesB.length);
      const results = [];

      for (let i = 0; i < count; i++) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const pNumA = pagesA[i] || null;
        const pNumB = pagesB[i] || null;
        onProgress?.(`Running visual comparison: page pair ${i + 1} of ${count}...`, (i + 1) / count);

        if (!pNumA || !pNumB) {
          results.push({
            index: i,
            pageA: pNumA,
            pageB: pNumB,
            diffPct: 100,
            scaled: false,
            overlayDataUrl: null,
            note: !pNumA ? "Extra page in Revised PDF" : "Page missing in Revised PDF",
          });
          continue;
        }

        const pageA = await pdfA.getPage(pNumA);
        const pageB = await pdfB.getPage(pNumB);
        const vpA1 = pageA.getViewport({ scale: 1 });
        const vpB1 = pageB.getViewport({ scale: 1 });

        const targetW = 720;
        const scaleA = targetW / vpA1.width;
        const targetH = Math.round(vpA1.height * scaleA);
        const dimsDiffer = Math.abs(vpA1.width - vpB1.width) > 2 || Math.abs(vpA1.height - vpB1.height) > 2;

        const cA = document.createElement("canvas");
        cA.width = targetW;
        cA.height = targetH;
        await pageA.render({ canvasContext: cA.getContext("2d", { alpha: false }), viewport: pageA.getViewport({ scale: scaleA }) }).promise;

        // Normalize Document B preserving aspect ratio
        const cB = document.createElement("canvas");
        cB.width = targetW;
        cB.height = targetH;
        const ctxB = cB.getContext("2d", { alpha: false });
        ctxB.fillStyle = "#FFFFFF";
        ctxB.fillRect(0, 0, targetW, targetH);
        const scaleB = Math.min(targetW / vpB1.width, targetH / vpB1.height);
        await pageB.render({ canvasContext: ctxB, viewport: pageB.getViewport({ scale: scaleB }) }).promise;

        const dA = cA.getContext("2d").getImageData(0, 0, targetW, targetH).data;
        const dB = ctxB.getImageData(0, 0, targetW, targetH).data;

        const cDiff = document.createElement("canvas");
        cDiff.width = targetW;
        cDiff.height = targetH;
        const ctxD = cDiff.getContext("2d");
        const outImg = ctxD.createImageData(targetW, targetH);
        const out = outImg.data;

        let diffPixels = 0;
        const totalPixels = targetW * targetH;

        for (let p = 0; p < dA.length; p += 4) {
          const dr = Math.abs(dA[p] - dB[p]);
          const dg = Math.abs(dA[p + 1] - dB[p + 1]);
          const db = Math.abs(dA[p + 2] - dB[p + 2]);
          if (dr + dg + db > 42) {
            diffPixels++;
            const lumA = dA[p] * 0.3 + dA[p + 1] * 0.59 + dA[p + 2] * 0.11;
            const lumB = dB[p] * 0.3 + dB[p + 1] * 0.59 + dB[p + 2] * 0.11;
            if (lumA < lumB - 18) {
              // Darker in A -> visually removed (Red)
              out[p] = 222; out[p + 1] = 85; out[p + 2] = 95; out[p + 3] = 175;
            } else if (lumB < lumA - 18) {
              // Darker in B -> visually added (Green)
              out[p] = 49; out[p + 1] = 185; out[p + 2] = 149; out[p + 3] = 175;
            } else {
              // Changed colour/region (Amber)
              out[p] = 234; out[p + 1] = 179; out[p + 2] = 60; out[p + 3] = 180;
            }
          }
        }

        ctxD.putImageData(outImg, 0, 0);
        const diffPct = Number(((diffPixels / Math.max(1, totalPixels)) * 100).toFixed(2));
        const overlayDataUrl = diffPixels > 0 ? cDiff.toDataURL("image/png") : null;

        cA.width = 0; cB.width = 0; cDiff.width = 0;
        pageA.cleanup?.(); pageB.cleanup?.();

        results.push({
          index: i,
          pageA: pNumA,
          pageB: pNumB,
          diffPct,
          scaled: dimsDiffer,
          overlayDataUrl,
          note: dimsDiffer ? "Page dimensions differed; aspect-ratio normalized." : "",
        });
        await new Promise((r) => setTimeout(r, 0));
      }

      return results;
    },
  };

  /* =========================================================
     9. ReportGenerator (PDF Report, Marked-up PDF, CSV)
     ========================================================= */
  function sanitizePdfTxt(s) {
    return String(s || "")
      .replace(/₹/g, "Rs. ").replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
      .replace(/[^\x20-\x7E\n]/g, " ");
  }

  function wrapLines(text, font, size, maxW) {
    const words = sanitizePdfTxt(text).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(t, size) > maxW && cur) { lines.push(cur); cur = w; }
      else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  const ReportGenerator = {
    async buildReportPdf({ fileNameA, fileNameB, changes, visualResults, ocrUsed }) {
      const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
      const doc = await PDFDocument.create();
      const fontReg = await doc.embedFont(StandardFonts.Helvetica);
      const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

      const W = 595.28, H = 841.89, M = 40, CW = W - M * 2;
      const COL_ACC = rgb(0.506, 0.463, 0.851);
      const COL_INK = rgb(0.098, 0.098, 0.145);
      const COL_MUTED = rgb(0.46, 0.47, 0.54);
      const COL_LINE = rgb(0.88, 0.88, 0.92);
      const COL_BG = rgb(0.96, 0.96, 0.99);

      let page = doc.addPage([W, H]);
      let y = H - 44;

      const ensure = (need) => {
        if (y - need < 48) {
          page = doc.addPage([W, H]);
          y = H - 44;
        }
      };

      // Header
      page.drawText("OPEN SIGN - PDF COMPARISON REPORT", { x: M, y, size: 14, font: fontBold, color: COL_ACC });
      y -= 16;
      page.drawText(`Generated: ${new Date().toLocaleString()}`, { x: M, y, size: 8.5, font: fontReg, color: COL_MUTED });
      y -= 18;

      page.drawRectangle({ x: M, y: y - 42, width: CW, height: 42, color: COL_BG, borderColor: COL_LINE, borderWidth: 0.7 });
      page.drawText(`Document A (Original): ${sanitizePdfTxt(fileNameA).slice(0, 74)}`, { x: M + 10, y: y - 16, size: 9, font: fontBold, color: COL_INK });
      page.drawText(`Document B (Revised):  ${sanitizePdfTxt(fileNameB).slice(0, 74)}`, { x: M + 10, y: y - 31, size: 9, font: fontBold, color: COL_INK });
      y -= 56;

      const counts = {
        total: changes.length,
        added: changes.filter((c) => c.type === "added").length,
        deleted: changes.filter((c) => c.type === "deleted").length,
        modified: changes.filter((c) => c.type === "modified").length,
        moved: changes.filter((c) => c.type === "moved").length,
        important: changes.filter((c) => c.isImportant).length,
      };

      page.drawText(
        `Summary: ${counts.total} Total  |  +${counts.added} Added  |  -${counts.deleted} Deleted  |  ~${counts.modified} Modified  |  ${counts.moved} Moved  |  ${counts.important} Important`,
        { x: M, y, size: 9, font: fontBold, color: COL_INK }
      );
      y -= 16;

      if (ocrUsed) {
        page.drawText("Note: Local OCR was used on scanned pages. Verify numbers, dates, and punctuation carefully.", { x: M, y, size: 8, font: fontReg, color: rgb(0.55, 0.38, 0.08) });
        y -= 14;
      }

      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: COL_LINE });
      y -= 16;

      if (!changes.length) {
        page.drawText("No text differences were detected between the two documents.", { x: M, y, size: 10, font: fontReg, color: COL_MUTED });
        y -= 18;
      } else {
        for (const c of changes) {
          const origLines = c.originalText ? wrapLines(`Original: ${c.originalText.slice(0, 260)}`, fontReg, 8.3, CW - 16) : [];
          const revLines = c.revisedText ? wrapLines(`Revised:  ${c.revisedText.slice(0, 260)}`, fontReg, 8.3, CW - 16) : [];
          const blockH = 22 + (origLines.length + revLines.length) * 10.5 + 10;
          ensure(blockH);

          const typeColor =
            c.type === "added" ? rgb(0.08, 0.45, 0.35)
              : c.type === "deleted" ? rgb(0.7, 0.22, 0.25)
                : c.type === "moved" ? COL_ACC
                  : rgb(0.54, 0.38, 0.07);

          page.drawText(
            `${c.id}  [${c.type.toUpperCase()}]${c.isImportant ? "  *IMPORTANT*" : ""}   Orig P${c.pageA || "-"} -> Rev P${c.pageB || "-"}   (${c.category})`,
            { x: M, y, size: 8.5, font: fontBold, color: typeColor }
          );
          y -= 13;

          for (const ln of origLines) {
            page.drawText(ln, { x: M + 8, y, size: 8.3, font: fontReg, color: COL_INK });
            y -= 10.5;
          }
          for (const ln of revLines) {
            page.drawText(ln, { x: M + 8, y, size: 8.3, font: fontReg, color: COL_INK });
            y -= 10.5;
          }

          y -= 5;
          page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: COL_LINE });
          y -= 10;
        }
      }

      if (visualResults && visualResults.length) {
        ensure(36);
        y -= 6;
        page.drawText("VISUAL COMPARISON SUMMARY", { x: M, y, size: 10, font: fontBold, color: COL_ACC });
        y -= 14;
        for (const vr of visualResults) {
          ensure(14);
          page.drawText(
            `Page A:${vr.pageA || "-"} vs B:${vr.pageB || "-"} — Visual pixel difference: ${vr.diffPct}% ${vr.note ? `(${vr.note})` : ""}`,
            { x: M, y, size: 8.5, font: fontReg, color: COL_INK }
          );
          y -= 12;
        }
      }

      return await doc.save();
    },

    async buildMarkedPdf({ bytesA, bytesB, changes, mode = "revised" }) {
      const { PDFDocument, rgb } = window.PDFLib;
      const drawHighlightsOnDoc = (pdfDoc, side) => {
        const pages = pdfDoc.getPages();
        for (const c of changes) {
          const boxes = side === "a" ? c.boxesA : c.boxesB;
          if (!boxes || !boxes.length) continue;
          const color =
            c.type === "deleted" ? rgb(0.87, 0.35, 0.39)
              : c.type === "added" ? rgb(0.19, 0.72, 0.58)
                : c.type === "moved" ? rgb(0.51, 0.46, 0.85)
                  : rgb(0.92, 0.76, 0.42);
          for (const b of boxes) {
            const pg = pages[(b.page || 1) - 1];
            if (!pg) continue;
            const { width: pw, height: ph } = pg.getSize();
            pg.drawRectangle({
              x: b.x * pw,
              y: (1 - b.y - b.height) * ph,
              width: b.width * pw,
              height: b.height * ph,
              color,
              opacity: 0.32,
            });
          }
        }
      };

      if (mode === "original") {
        const docA = await PDFDocument.load(bytesA.slice());
        drawHighlightsOnDoc(docA, "a");
        return await docA.save();
      }
      if (mode === "revised") {
        const docB = await PDFDocument.load(bytesB.slice());
        drawHighlightsOnDoc(docB, "b");
        return await docB.save();
      }
      // Combined: copy pages from annotated A and annotated B into a single comparison PDF
      const docA = await PDFDocument.load(bytesA.slice());
      const docB = await PDFDocument.load(bytesB.slice());
      drawHighlightsOnDoc(docA, "a");
      drawHighlightsOnDoc(docB, "b");
      const combined = await PDFDocument.create();
      const maxP = Math.max(docA.getPageCount(), docB.getPageCount());
      for (let i = 0; i < maxP; i++) {
        if (i < docA.getPageCount()) {
          const [pA] = await combined.copyPages(docA, [i]);
          combined.addPage(pA);
        }
        if (i < docB.getPageCount()) {
          const [pB] = await combined.copyPages(docB, [i]);
          combined.addPage(pB);
        }
      }
      return await combined.save();
    },

    buildCsv(changes) {
      const escCsv = (v) => (/[",\r\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
      const rows = [
        ["Change ID", "Change Type", "Original Page", "Revised Page", "Original Text", "Revised Text", "Importance", "Category"],
        ...changes.map((c) => [
          c.id,
          c.type,
          c.pageA ?? "",
          c.pageB ?? "",
          c.originalText || "",
          c.revisedText || "",
          c.isImportant ? "High" : "Normal",
          c.category || "",
        ]),
      ];
      return rows.map((r) => r.map(escCsv).join(",")).join("\n");
    },
  };

  NS.PDFLoader = PDFLoader;
  NS.OCRProcessor = OCRProcessor;
  NS.PDFTextExtractor = PDFTextExtractor;
  NS.TextNormalizer = TextNormalizer;
  NS.PageAligner = PageAligner;
  NS.ImportantChangeDetector = ImportantChangeDetector;
  NS.VisualComparisonEngine = VisualComparisonEngine;
  NS.ReportGenerator = ReportGenerator;
})(typeof window !== "undefined" ? window : globalThis);

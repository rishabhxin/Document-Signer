(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const NS = window.OpenSignPdfEditor || {};

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  const MAX_PDF_BYTES = 80 * 1024 * 1024; // 80 MB safe browser memory guard

  const FONT_FAMILIES = [
    { label: "Helvetica", css: "Helvetica, Arial, sans-serif", pdfBase: "Helvetica" },
    { label: "Arial", css: "Arial, Helvetica, sans-serif", pdfBase: "Helvetica" },
    { label: "Times New Roman", css: "'Times New Roman', Times, serif", pdfBase: "TimesRoman" },
    { label: "Courier New", css: "'Courier New', Courier, monospace", pdfBase: "Courier" },
    { label: "Georgia", css: "Georgia, 'Times New Roman', serif", pdfBase: "TimesRoman" },
    { label: "Verdana", css: "Verdana, Geneva, sans-serif", pdfBase: "Helvetica" },
    { label: "Open Sans", css: "'Open Sans', Arial, sans-serif", pdfBase: "Helvetica" },
    { label: "Roboto", css: "'Roboto', Arial, sans-serif", pdfBase: "Helvetica" },
  ];

  let uidSeq = 1;
  const uid = (p) => `${p}_${Date.now()}_${uidSeq++}`;

  // Volatile in-memory state (never persisted to browser storage or uploaded)
  let state = {
    fileName: "",
    sourceDocs: {}, // [docId]: { id, bytes: Uint8Array, pdfjsDoc }
    pages: [],
    originalPagesSnapshot: null,
    currentPageIdx: 0,
    selectedPageIds: new Set(),
    zoom: 1.0,
    thumbZoom: 116,
    activeTool: "select", // select, pan, edit_text, edit_image, text, shapes, link, comment, highlight, underline, strike, draw, whiteout, eraser, sticky, rect, circle, line, arrow, polygon, form_*
    selectedObjId: null,
    clipboardObj: null,
    sessionSignatures: [],
    hasUnsavedChanges: false,
    watermark: {
      enabled: false,
      type: "text",
      text: "CONFIDENTIAL",
      font: "Helvetica",
      size: 48,
      color: "#e42527",
      opacity: 0.22,
      rotation: -35,
      position: "center",
      scope: "all",
      imageDataUrl: null,
      imageScale: 0.4,
    },
    headerFooter: {
      enabled: false,
      headerLeft: "",
      headerCenter: "",
      headerRight: "",
      footerLeft: "",
      footerCenter: "",
      footerRight: "",
      pageNumbers: false,
      pageNumPos: "bottom-right",
      pageNumFormat: "Page {n} of {total}",
      startPage: 1,
      fontSize: 10,
      color: "#4a5568",
      margin: 24,
    },
    metadata: {
      title: "",
      author: "",
      subject: "",
      keywords: "",
      creator: "Open Sign PDF Editor",
      producer: "Open Sign",
    },
    existingFormFields: [],
    search: {
      query: "",
      matches: [],
      currentHit: -1,
    },
    undoStack: [],
    redoStack: [],
    isExporting: false,
  };

  let activeObjectUrls = [];
  function trackUrl(url) {
    activeObjectUrls.push(url);
    return url;
  }
  function revokeTrackedUrls() {
    activeObjectUrls.forEach((u) => URL.revokeObjectURL(u));
    activeObjectUrls = [];
  }

  window.addEventListener("beforeunload", (e) => {
    if (state.hasUnsavedChanges && state.pages.length > 0) {
      e.preventDefault();
      e.returnValue = "";
    }
    revokeTrackedUrls();
  });

  /* ---------- Toast & Layout Warning Banner ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3400);
  }

  function showLayoutWarning(msg, actions = [], tone = "warn") {
    const bar = $("peLayoutWarningBar");
    const txt = $("peLayoutWarningMsg");
    const actBox = $("peLayoutWarningActions");
    if (!bar || !txt || !actBox) return;
    bar.dataset.tone = tone;
    txt.textContent = msg;
    actBox.innerHTML = "";
    for (const act of actions) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pe-tool-btn";
      b.textContent = act.label;
      b.addEventListener("click", act.onClick);
      actBox.appendChild(b);
    }
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "pe-tool-btn";
    dismiss.textContent = "Dismiss";
    dismiss.addEventListener("click", clearLayoutWarning);
    actBox.appendChild(dismiss);
    bar.hidden = false;
  }

  function clearLayoutWarning() {
    const bar = $("peLayoutWarningBar");
    if (bar) bar.hidden = true;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function currentPage() {
    return state.pages[state.currentPageIdx] || null;
  }

  function getSelectedObj() {
    const pg = currentPage();
    if (!pg || !state.selectedObjId) return null;
    return pg.objects.find((o) => o.id === state.selectedObjId) || null;
  }

  function setDirty(dirty) {
    state.hasUnsavedChanges = Boolean(dirty);
    const badge = $("peDirtyBadge");
    if (badge) badge.hidden = !state.hasUnsavedChanges;
  }

  /* ---------- Undo / Redo Snapshot Engine (Lightweight Metadata + Objects) ---------- */
  function takeSnapshot() {
    return JSON.stringify({
      pages: state.pages.map((p) => ({
        id: p.id,
        sourceDocId: p.sourceDocId,
        sourcePageIndex: p.sourcePageIndex,
        width: p.width,
        height: p.height,
        rotation: p.rotation,
        crop: { ...p.crop },
        blank: p.blank,
        analyzed: p.analyzed,
        pageType: p.pageType,
        objects: p.objects,
        deletedNativeMasks: p.deletedNativeMasks || [],
        textSpans: p.textSpans || [],
        textLines: p.textLines || [],
        detectedImages: p.detectedImages || [],
        detectedShapes: p.detectedShapes || [],
      })),
      currentPageIdx: state.currentPageIdx,
      watermark: state.watermark,
      headerFooter: state.headerFooter,
      metadata: state.metadata,
    });
  }

  function pushUndo() {
    state.undoStack.push(takeSnapshot());
    if (state.undoStack.length > 35) state.undoStack.shift();
    state.redoStack = [];
    setDirty(true);
    updateHistoryButtons();
  }

  function restoreSnapshot(snapStr) {
    const snap = JSON.parse(snapStr);
    state.pages = snap.pages;
    state.currentPageIdx = Math.min(snap.currentPageIdx, Math.max(0, state.pages.length - 1));
    state.watermark = snap.watermark;
    state.headerFooter = snap.headerFooter;
    state.metadata = snap.metadata;
    state.selectedObjId = null;
    clearLayoutWarning();
    renderThumbnails();
    renderCurrentPage();
    renderPropertiesPanel();
    updateHistoryButtons();
  }

  function undo() {
    if (!state.undoStack.length) return;
    state.redoStack.push(takeSnapshot());
    restoreSnapshot(state.undoStack.pop());
    if (state.undoStack.length === 0) setDirty(false);
    toast("Undid last action.");
  }

  function redo() {
    if (!state.redoStack.length) return;
    state.undoStack.push(takeSnapshot());
    restoreSnapshot(state.redoStack.pop());
    setDirty(true);
    toast("Redid action.");
  }

  function updateHistoryButtons() {
    if ($("peUndoBtn")) $("peUndoBtn").disabled = state.undoStack.length === 0;
    if ($("peRedoBtn")) $("peRedoBtn").disabled = state.redoStack.length === 0;
  }

  /* ---------- Load PDF (Single, Merge, Insert, Replace, or Blank) ---------- */
  async function loadPdfFile(file, mode = "open") {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      toast("Please upload a valid PDF file.", "error");
      return;
    }
    if (file.size === 0) {
      toast("The uploaded PDF file is empty (0 bytes).", "error");
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      toast("PDF exceeds the 80 MB browser memory limit.", "error");
      return;
    }
    const buf = await file.arrayBuffer();
    await loadPdfBytes(new Uint8Array(buf), file.name, mode);
  }

  async function loadPdfBytes(bytes, fileName, mode = "open", password = undefined) {
    if (!window.pdfjsLib || !window.PDFLib) {
      toast("PDF libraries failed to load. Refresh the page and try again.", "error");
      return;
    }

    try {
      const loadingTask = window.pdfjsLib.getDocument({ data: bytes.slice(0), password });
      const pdfjsDoc = await loadingTask.promise;

      const docId = uid("src");
      state.sourceDocs[docId] = { id: docId, bytes: bytes.slice(0), pdfjsDoc };

      const newPages = [];
      for (let i = 1; i <= pdfjsDoc.numPages; i++) {
        const pg = await pdfjsDoc.getPage(i);
        const vp = pg.getViewport({ scale: 1 });
        newPages.push({
          id: uid("pg"),
          sourceDocId: docId,
          sourcePageIndex: i - 1,
          width: vp.width,
          height: vp.height,
          rotation: 0,
          crop: { t: 0, r: 0, b: 0, l: 0 },
          blank: false,
          analyzed: false,
          pageType: "digital",
          objects: [],
          deletedNativeMasks: [],
          textSpans: [],
          textLines: [],
          detectedImages: [],
          detectedShapes: [],
        });
      }

      if (mode === "open") {
        revokeTrackedUrls();
        state.fileName = fileName;
        state.pages = newPages;
        state.currentPageIdx = 0;
        state.selectedPageIds = new Set();
        state.selectedObjId = null;
        state.undoStack = [];
        state.redoStack = [];
        state.search = { query: "", matches: [], currentHit: -1 };
        setDirty(false);
        clearLayoutWarning();
        await inspectPdfLibMetadataAndForms(bytes);
        openWorkspaceView();
        toast(`Opened "${fileName}" (${newPages.length} page${newPages.length === 1 ? "" : "s"}).`);
      } else if (mode === "merge") {
        pushUndo();
        state.pages.push(...newPages);
        toast(`Merged ${newPages.length} page(s) from "${fileName}".`);
      } else if (mode === "insert") {
        pushUndo();
        state.pages.splice(state.currentPageIdx + 1, 0, ...newPages);
        toast(`Inserted ${newPages.length} page(s) after Page ${state.currentPageIdx + 1}.`);
      } else if (mode === "replace") {
        pushUndo();
        state.pages.splice(state.currentPageIdx, 1, newPages[0]);
        toast(`Replaced Page ${state.currentPageIdx + 1} with page 1 of "${fileName}".`);
      }

      renderThumbnails();
      await renderCurrentPage();
      if (mode === "open") {
        state.originalPagesSnapshot = takeSnapshot();
      }
      renderPropertiesPanel();
      updateHistoryButtons();
    } catch (err) {
      if (err && (err.name === "PasswordException" || /password/i.test(err.message || ""))) {
        const pw = window.prompt("This PDF is password-protected. Enter the valid document password to open it:");
        if (pw !== null && pw !== "") {
          return loadPdfBytes(bytes, fileName, mode, pw);
        }
        toast("Password required to open encrypted PDF. Open Sign never bypasses password protection.", "error");
        return;
      }
      toast(err?.message || "Failed to open PDF. The file may be corrupted or unsupported.", "error");
    }
  }

  async function inspectPdfLibMetadataAndForms(bytes) {
    state.existingFormFields = [];
    try {
      const pdfDoc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
      state.metadata = {
        title: pdfDoc.getTitle() || "",
        author: pdfDoc.getAuthor() || "",
        subject: pdfDoc.getSubject() || "",
        keywords: "",
        creator: pdfDoc.getCreator() || "Open Sign PDF Editor",
        producer: pdfDoc.getProducer() || "Open Sign",
      };

      const form = pdfDoc.getForm();
      const fields = form.getFields();
      state.existingFormFields = fields.map((f) => {
        const typeName = f.constructor.name;
        const name = f.getName();
        let value = "";
        let options = [];
        try {
          if (typeName === "PDFTextField") value = f.getText() || "";
          else if (typeName === "PDFCheckBox") value = f.isChecked();
          else if (typeName === "PDFDropdown") {
            options = f.getOptions() || [];
            value = (f.getSelected() || [])[0] || "";
          } else if (typeName === "PDFRadioGroup") {
            options = f.getOptions() || [];
            value = f.getSelected() || "";
          }
        } catch (_) {}
        return { name, type: typeName, value, options };
      });
    } catch (_) {}
    const fBtn = $("peFormsBtn");
    if (fBtn) {
      fBtn.textContent = state.existingFormFields.length
        ? `Fill Forms (${state.existingFormFields.length})`
        : "Fill Forms";
    }
  }

  async function createBlankPdfDocument() {
    const doc = await window.PDFLib.PDFDocument.create();
    doc.addPage([595.28, 841.89]);
    const bytes = await doc.save();
    await loadPdfBytes(bytes, "Untitled_Document.pdf", "open");
  }

  function openWorkspaceView() {
    $("peLandingView").hidden = true;
    $("peWorkspaceShell").hidden = false;
    $("peFileNameLbl").textContent = state.fileName || "Document.pdf";
  }

  /* ---------- Render Page Thumbnails (Left Sidebar) ---------- */
  let dragSrcIdx = null;
  function renderThumbnails() {
    const list = $("peThumbList");
    if (!list) return;
    list.innerHTML = "";

    state.pages.forEach((pg, idx) => {
      const card = document.createElement("div");
      card.className = `pe-thumb-card${idx === state.currentPageIdx ? " active" : ""}`;
      card.draggable = true;
      card.dataset.idx = String(idx);

      const canvas = document.createElement("canvas");
      canvas.className = "pe-thumb-canvas";
      canvas.style.width = `${state.thumbZoom}px`;
      renderPageToCanvas(pg, canvas, 0.24);

      const foot = document.createElement("div");
      foot.className = "pe-thumb-foot";

      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.className = "pe-thumb-check";
      chk.checked = state.selectedPageIds.has(pg.id);
      chk.title = `Select page ${idx + 1}`;
      chk.addEventListener("click", (e) => {
        e.stopPropagation();
        if (chk.checked) state.selectedPageIds.add(pg.id);
        else state.selectedPageIds.delete(pg.id);
        updateBulkPageButtons();
      });

      const lbl = document.createElement("span");
      lbl.textContent = `Page ${idx + 1}`;

      foot.append(chk, lbl);
      card.append(canvas, foot);

      card.addEventListener("click", () => {
        state.currentPageIdx = idx;
        state.selectedObjId = null;
        clearLayoutWarning();
        renderThumbnails();
        renderCurrentPage();
        renderPropertiesPanel();
      });

      card.addEventListener("dragstart", () => {
        dragSrcIdx = idx;
        card.classList.add("is-dragging");
      });
      card.addEventListener("dragend", () => {
        card.classList.remove("is-dragging");
      });
      card.addEventListener("dragover", (e) => e.preventDefault());
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        if (dragSrcIdx === null || dragSrcIdx === idx) return;
        pushUndo();
        const [moved] = state.pages.splice(dragSrcIdx, 1);
        state.pages.splice(idx, 0, moved);
        state.currentPageIdx = idx;
        dragSrcIdx = null;
        renderThumbnails();
        renderCurrentPage();
      });

      list.appendChild(card);
    });

    updateBulkPageButtons();
  }

  function updateBulkPageButtons() {
    const hasSel = state.selectedPageIds.size > 0;
    if ($("peExtractPagesBtn")) $("peExtractPagesBtn").disabled = !hasSel;
  }

  async function renderPageToCanvas(pg, canvas, scale) {
    const ctx = canvas.getContext("2d");
    const { baseW: dispW, baseH: dispH, normRot: rot } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(dispW * scale * dpr));
    canvas.height = Math.max(1, Math.round(dispH * scale * dpr));

    if (pg.blank || !pg.sourceDocId || !state.sourceDocs[pg.sourceDocId]) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }

    try {
      const pdfPage = await state.sourceDocs[pg.sourceDocId].pdfjsDoc.getPage(pg.sourcePageIndex + 1);
      const vp = pdfPage.getViewport({ scale: scale * dpr, rotation: (pdfPage.rotate + rot) % 360 });
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
    } catch (_) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }

  /* ---------- Render Main Editing Canvas, Masks, Detected Elements & Objects ---------- */
  async function renderCurrentPage() {
    const pg = currentPage();
    if (!pg) return;

    const { baseW, baseH, normRot } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);

    const stage = $("pePageStage");
    const pdfCanvas = $("pePdfCanvas");
    const dispW = Math.round(baseW * state.zoom);
    const dispH = Math.round(baseH * state.zoom);

    stage.style.width = `${dispW}px`;
    stage.style.height = `${dispH}px`;

    await renderPageToCanvas(pg, pdfCanvas, state.zoom);

    // Lazy deep analysis of page content (text lines, table cells, embedded images, shapes, page type)
    if (!pg.blank && pg.sourceDocId && !pg.analyzed) {
      await analyzeCurrentPageContent(pg, normRot);
    }

    updatePageTypeBadge(pg);
    renderMaskLayer(pg);
    renderDetectedLayer(pg);
    renderSvgLayer(pg, baseW, baseH);
    renderObjectLayer(pg);
    renderDocOverlay(pg, baseW, baseH);
    renderFloatingToolbar();
    updateBottomBar();
  }

  async function analyzeCurrentPageContent(pg, normRot = 0) {
    const src = state.sourceDocs[pg.sourceDocId];
    if (!src || !NS.PDFContentExtractor) return;
    try {
      const pdfPage = await src.pdfjsDoc.getPage(pg.sourcePageIndex + 1);
      const info = await NS.PDFContentExtractor.analyzePage(pdfPage, normRot);
      pg.analyzed = true;
      pg.pageType = info.pageType;
      pg.textSpans = info.textSpans;
      pg.textLines = info.textLines;
      pg.detectedImages = info.detectedImages;
      pg.detectedShapes = info.detectedShapes;

      if (pg.pageType === "scanned") {
        showLayoutWarning(
          "Scanned PDF detected (page contains a bitmap image without selectable text). Use OCR (Scanned) to detect and reconstruct editable text lines.",
          [{ label: "Run OCR Now", onClick: runOcrOnCurrentPage }],
          "info"
        );
      } else if (pg.pageType === "flattened") {
        showLayoutWarning(
          "Flattened vector PDF detected (text characters were converted into vector outlines). Use OCR (Scanned) or Whiteout + Add Text to reconstruct regions.",
          [{ label: "Run OCR Reconstruction", onClick: runOcrOnCurrentPage }],
          "info"
        );
      }
    } catch (_) {
      pg.analyzed = true;
    }
  }

  function updatePageTypeBadge(pg) {
    const badge = $("pePageTypeBadge");
    if (!badge || !pg) return;
    const labels = {
      digital: "Digital PDF",
      scanned: "Scanned PDF (OCR Available)",
      flattened: "Flattened Outlines",
      blank: "Blank Page",
    };
    badge.dataset.ptype = pg.pageType || "digital";
    badge.textContent = labels[pg.pageType] || "Digital PDF";
  }

  /**
   * Render background-matched masks immediately on the live canvas for deleted
   * native elements and moved/edited native PDF text lines or images.
   */
  function renderMaskLayer(pg) {
    const layer = $("peMaskLayer");
    if (!layer) return;
    layer.innerHTML = "";

    const addMask = (rect) => {
      if (!rect) return;
      const div = document.createElement("div");
      div.className = "pe-native-mask";
      div.style.left = `${rect.x * state.zoom}px`;
      div.style.top = `${rect.y * state.zoom}px`;
      div.style.width = `${rect.w * state.zoom}px`;
      div.style.height = `${rect.h * state.zoom}px`;
      div.style.backgroundColor = rect.bgColor || "#ffffff";
      layer.appendChild(div);
    };

    for (const dm of pg.deletedNativeMasks || []) addMask(dm);
    for (const obj of pg.objects || []) {
      if (obj.maskRect) addMask(obj.maskRect);
    }
  }

  /**
   * Render interactive overlays for detected PDF text lines/cells, embedded images/logos,
   * and vector borders so users can click any native element directly on the PDF.
   */
  function renderDetectedLayer(pg) {
    const layer = $("peDetectedLayer");
    if (!layer) return;
    layer.innerHTML = "";

    const tool = state.activeTool;
    layer.classList.toggle("mode-edit-text", tool === "edit_text");
    layer.classList.toggle("mode-edit-image", tool === "edit_image");
    layer.classList.toggle("mode-shapes", tool === "shapes");

    const replacedLineIds = new Set((pg.objects || []).map((o) => o.sourceLineId).filter(Boolean));
    const replacedImgIds = new Set((pg.objects || []).map((o) => o.sourceImageId).filter(Boolean));
    const replacedShapeIds = new Set((pg.objects || []).map((o) => o.sourceShapeId).filter(Boolean));
    const deletedIds = new Set((pg.deletedNativeMasks || []).map((d) => d.sourceId).filter(Boolean));

    const hits = state.search.matches.filter((m) => m.pageIdx === state.currentPageIdx);
    const curMatch = state.search.matches[state.search.currentHit];

    // 1. Detected Text Lines & Table Cells
    (pg.textLines || []).forEach((ln, lIdx) => {
      if (replacedLineIds.has(ln.id) || deletedIds.has(ln.id)) return;
      const hitObj = hits.find((h) => h.spanIdx === lIdx);
      const interactive = tool === "select" || tool === "edit_text";
      if (!interactive && !hitObj) return;

      const el = document.createElement("div");
      el.className = `pe-det-text${ln.isTableCell ? " is-table-cell" : ""}`;
      if (hitObj) el.classList.add("is-search-hit");
      if (curMatch && curMatch.pageIdx === state.currentPageIdx && curMatch.spanIdx === lIdx) {
        el.classList.add("is-search-current");
      }

      el.style.left = `${ln.x * state.zoom}px`;
      el.style.top = `${ln.y * state.zoom}px`;
      el.style.width = `${ln.w * state.zoom}px`;
      el.style.height = `${ln.h * state.zoom}px`;
      el.title = `Click to edit text${ln.isTableCell ? " cell" : ""}: "${ln.text}"`;

      el.addEventListener("pointerdown", (e) => {
        if (tool !== "select" && tool !== "edit_text") return;
        e.stopPropagation();
        promoteTextLineToInPlaceEditor(pg, ln, true);
      });

      layer.appendChild(el);
    });

    // 2. Detected Embedded Images & Logos
    (pg.detectedImages || []).forEach((im) => {
      if (replacedImgIds.has(im.id) || deletedIds.has(im.id)) return;
      if (tool !== "select" && tool !== "edit_image") return;

      const el = document.createElement("div");
      el.className = "pe-det-image";
      el.style.left = `${im.x * state.zoom}px`;
      el.style.top = `${im.y * state.zoom}px`;
      el.style.width = `${im.w * state.zoom}px`;
      el.style.height = `${im.h * state.zoom}px`;
      el.title = `Click to edit or replace embedded image (${Math.round(im.w)} × ${Math.round(im.h)} pt)`;

      el.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        pushUndo();
        const obj = NS.PDFImageEditor.createFromDetectedImage(im, uid);
        pg.objects.push(obj);
        state.selectedObjId = obj.id;
        setActiveTool("select");
        renderMaskLayer(pg);
        renderDetectedLayer(pg);
        renderObjectLayer(pg);
        renderFloatingToolbar();
        renderPropertiesPanel();
        toast("Embedded image selected. Resize, crop, move, or click Replace Image.");
      });

      layer.appendChild(el);
    });

    // 3. Detected Vector Shapes & Borders
    (pg.detectedShapes || []).forEach((shp) => {
      if (replacedShapeIds.has(shp.id) || deletedIds.has(shp.id)) return;
      if (tool !== "shapes") return;

      const el = document.createElement("div");
      el.className = "pe-det-shape";
      el.style.left = `${shp.x * state.zoom}px`;
      el.style.top = `${shp.y * state.zoom}px`;
      el.style.width = `${shp.w * state.zoom}px`;
      el.style.height = `${shp.h * state.zoom}px`;
      el.title = "Click to edit vector shape/border";

      el.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        pushUndo();
        const obj = NS.PDFShapeEditor.createFromDetectedShape(shp, uid);
        pg.objects.push(obj);
        state.selectedObjId = obj.id;
        setActiveTool("select");
        renderMaskLayer(pg);
        renderDetectedLayer(pg);
        renderObjectLayer(pg);
        renderFloatingToolbar();
        renderPropertiesPanel();
      });

      layer.appendChild(el);
    });
  }

  function promoteTextLineToInPlaceEditor(pg, ln, focusInline = true) {
    pushUndo();
    const obj = NS.PDFTextEditor.createFromDetectedLine(ln, uid);
    pg.objects.push(obj);
    state.selectedObjId = obj.id;
    setActiveTool("select");

    if (ln.fontMeta?.requiresFallbackNotice) {
      showLayoutWarning(
        `Original font "${ln.fontMeta.rawFontName}"${ln.fontMeta.isSubsetted ? " (subsetted in PDF)" : ""} is mapped to ${obj.fontFamily} for clean glyph editing. You can switch fonts in the toolbar.`,
        [],
        "info"
      );
    } else {
      clearLayoutWarning();
    }

    renderMaskLayer(pg);
    renderDetectedLayer(pg);
    renderObjectLayer(pg);
    renderFloatingToolbar();
    renderPropertiesPanel();

    if (focusInline) {
      requestAnimationFrame(() => {
        const node = document.querySelector(`.pe-obj[data-obj-id="${obj.id}"] .pe-obj-text-content`);
        if (node) {
          node.focus();
          // Place caret at end of text
          const range = document.createRange();
          range.selectNodeContents(node);
          range.collapse(false);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
      });
    }
  }

  function renderSvgLayer(pg, baseW, baseH) {
    const svg = $("peSvgLayer");
    if (!svg) return;
    svg.setAttribute("viewBox", `0 0 ${baseW} ${baseH}`);
    svg.innerHTML = "";

    const ns = "http://www.w3.org/2000/svg";
    const defs = document.createElementNS(ns, "defs");
    defs.innerHTML = `<marker id="peArrowHead" markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" fill="#056cb8"/></marker>`;
    svg.appendChild(defs);

    for (const obj of pg.objects) {
      if (obj.type === "draw" && Array.isArray(obj.points) && obj.points.length > 1) {
        const poly = document.createElementNS(ns, "polyline");
        poly.setAttribute("fill", "none");
        poly.setAttribute("stroke", obj.strokeColor || "#e42527");
        poly.setAttribute("stroke-width", String(obj.strokeWidth || 2.5));
        poly.setAttribute("stroke-linecap", "round");
        poly.setAttribute("stroke-linejoin", "round");
        poly.setAttribute("opacity", String(obj.opacity ?? 1));
        poly.setAttribute("points", obj.points.map((p) => `${p.x},${p.y}`).join(" "));
        svg.appendChild(poly);
      } else if (obj.type === "line" || obj.type === "arrow") {
        const line = document.createElementNS(ns, "line");
        line.setAttribute("x1", String(obj.x));
        line.setAttribute("y1", String(obj.y));
        line.setAttribute("x2", String(obj.x + obj.w));
        line.setAttribute("y2", String(obj.y + obj.h));
        line.setAttribute("stroke", obj.strokeColor || "#056cb8");
        line.setAttribute("stroke-width", String(obj.strokeWidth || 2));
        line.setAttribute("opacity", String(obj.opacity ?? 1));
        if (obj.type === "arrow") line.setAttribute("marker-end", "url(#peArrowHead)");
        svg.appendChild(line);
      }
    }
  }

  function renderSnapGuides(guides) {
    const layer = $("peSnapLayer");
    if (!layer) return;
    layer.innerHTML = "";
    for (const g of guides || []) {
      const div = document.createElement("div");
      if (g.axis === "x") {
        div.className = "pe-snap-line-x";
        div.style.left = `${g.pos * state.zoom}px`;
      } else {
        div.className = "pe-snap-line-y";
        div.style.top = `${g.pos * state.zoom}px`;
      }
      layer.appendChild(div);
    }
  }

  function checkAndReportObjectLayout(obj, pg) {
    if (!obj || !pg) return;
    if (obj.type === "text") {
      const fit = NS.PDFLayoutEngine.measureTextFit(obj);
      const conflicts = NS.PDFCollisionDetector.detectConflicts(obj, pg);
      const node = document.querySelector(`.pe-obj[data-obj-id="${obj.id}"]`);
      if (node) node.classList.toggle("is-overflowing", fit.overflows || conflicts.length > 0);

      if (fit.overflows) {
        showLayoutWarning(
          "Replacement text exceeds the original text box boundaries. Reduce font size or widen the box to avoid overlapping surrounding content.",
          [
            {
              label: "Auto-Fit Font",
              onClick: () => {
                pushUndo();
                NS.PDFLayoutEngine.autoFitTextToBox(obj);
                clearLayoutWarning();
                renderObjectLayer(pg);
                renderFloatingToolbar();
                renderPropertiesPanel();
              },
            },
            {
              label: "Wrap / Expand Box",
              onClick: () => {
                pushUndo();
                const latest = NS.PDFLayoutEngine.measureTextFit(obj);
                obj.w = Math.ceil(Math.max(obj.w, latest.requiredW));
                obj.h = Math.ceil(Math.max(obj.h, latest.requiredH));
                clearLayoutWarning();
                renderObjectLayer(pg);
                renderFloatingToolbar();
                renderPropertiesPanel();
              },
            },
          ],
          "warn"
        );
      } else if (conflicts.length > 0) {
        showLayoutWarning(
          `Layout overlap detected with ${conflicts[0].label}. Reposition or resize to keep surrounding content clear.`,
          [
            {
              label: "Nudge Below",
              onClick: () => {
                pushUndo();
                obj.y = Math.round(conflicts[0].rect.y + conflicts[0].rect.h + 4);
                clearLayoutWarning();
                renderMaskLayer(pg);
                renderObjectLayer(pg);
                renderFloatingToolbar();
                renderPropertiesPanel();
              },
            },
          ],
          "warn"
        );
      } else {
        clearLayoutWarning();
      }
    } else {
      const conflicts = NS.PDFCollisionDetector.detectConflicts(obj, pg);
      if (conflicts.length > 0) {
        showLayoutWarning(
          `Element overlaps ${conflicts[0].label}. Drag or resize if unintended.`,
          [],
          "warn"
        );
      } else {
        clearLayoutWarning();
      }
    }
  }

  function renderObjectLayer(pg) {
    const layer = $("peObjLayer");
    if (!layer) return;
    layer.innerHTML = "";

    pg.objects.forEach((obj) => {
      if (obj.type === "draw") return;

      const el = document.createElement("div");
      el.className = `pe-obj${obj.id === state.selectedObjId ? " is-selected" : ""}`;
      el.dataset.objId = obj.id;
      el.style.left = `${obj.x * state.zoom}px`;
      el.style.top = `${obj.y * state.zoom}px`;
      el.style.width = `${Math.max(12, obj.w) * state.zoom}px`;
      el.style.height = `${Math.max(12, obj.h) * state.zoom}px`;
      el.style.opacity = String(obj.opacity ?? 1);
      el.style.transform = `rotate(${obj.rotation || 0}deg)`;

      if (obj.isOcrReconstructed && obj.id === state.selectedObjId) {
        const b = document.createElement("span");
        b.className = "pe-obj-badge";
        b.textContent = "OCR Reconstructed";
        el.appendChild(b);
      }

      if (obj.type === "text" || obj.type === "comment") {
        const inner = document.createElement("div");
        inner.className = "pe-obj-text-content";
        inner.contentEditable = "true";
        inner.spellcheck = false;
        inner.textContent = obj.text || "";
        const fMeta = FONT_FAMILIES.find((f) => f.label === obj.fontFamily) || FONT_FAMILIES[0];
        inner.style.fontFamily = fMeta.css;
        const basePx = (obj.fontSize || 14) * state.zoom;
        inner.style.fontSize = `${obj.scriptMode === "super" || obj.scriptMode === "sub" ? basePx * 0.72 : basePx}px`;
        inner.style.verticalAlign = obj.scriptMode === "super" ? "super" : obj.scriptMode === "sub" ? "sub" : "baseline";
        inner.style.fontWeight = obj.bold ? "700" : "400";
        inner.style.fontStyle = obj.italic ? "italic" : "normal";
        const decos = [];
        if (obj.underline) decos.push("underline");
        if (obj.strike) decos.push("line-through");
        inner.style.textDecoration = decos.join(" ") || "none";
        inner.style.color = obj.color || "#0b132b";
        inner.style.textAlign = obj.align || "left";
        inner.style.lineHeight = String(obj.lineHeight || 1.3);
        inner.style.letterSpacing = `${(obj.letterSpacing || 0) * state.zoom}px`;
        inner.style.backgroundColor =
          obj.textHighlightColor && obj.textHighlightColor !== "transparent"
            ? obj.textHighlightColor
            : obj.bgColor && obj.bgColor !== "transparent"
              ? obj.bgColor
              : "transparent";
        inner.style.padding = `${(obj.padding || 2) * state.zoom}px`;
        if (obj.borderWidth > 0) {
          inner.style.border = `${obj.borderWidth}px ${obj.borderStyle || "solid"} ${obj.borderColor || "#056cb8"}`;
          inner.style.borderRadius = "4px";
        }

        inner.addEventListener("input", () => {
          obj.text = inner.textContent;
          setDirty(true);
          checkAndReportObjectLayout(obj, pg);
        });
        inner.addEventListener("focus", () => {
          state.selectedObjId = obj.id;
          renderFloatingToolbar();
          renderPropertiesPanel();
        });
        el.appendChild(inner);
      } else if (obj.type === "link") {
        const linkBox = document.createElement("div");
        linkBox.className = "pe-obj-link-box";
        linkBox.style.fontSize = `${(obj.fontSize || 12) * state.zoom}px`;
        linkBox.style.color = obj.color || "#056cb8";
        linkBox.textContent = obj.text || obj.url || "https://www.opensign.in";
        el.appendChild(linkBox);
      } else if (obj.type === "image" || obj.type === "signature" || obj.type === "stamp") {
        const img = document.createElement("img");
        img.className = "pe-obj-img";
        img.src = obj.dataUrl;
        img.alt = obj.type === "signature" ? "Signature" : obj.type === "stamp" ? "Stamp" : "Document image";
        if (obj.crop) {
          img.style.clipPath = `inset(${obj.crop.t || 0}% ${obj.crop.r || 0}% ${obj.crop.b || 0}% ${obj.crop.l || 0}%)`;
        }
        const sx = obj.flipX ? -1 : 1;
        const sy = obj.flipY ? -1 : 1;
        if (sx !== 1 || sy !== 1) {
          img.style.transform = `scale(${sx}, ${sy})`;
        }
        el.appendChild(img);
      } else if (obj.type === "sticky") {
        const note = document.createElement("div");
        note.className = "pe-obj-sticky";
        note.contentEditable = "true";
        note.textContent = obj.text || "Note...";
        note.addEventListener("input", () => {
          obj.text = note.textContent;
          setDirty(true);
        });
        el.appendChild(note);
      } else if (obj.type === "whiteout") {
        el.style.backgroundColor = obj.fillColor || "#ffffff";
        el.style.border = obj.id === state.selectedObjId ? "" : "1px dashed rgba(11,19,43,0.18)";
      } else if (obj.type === "highlight") {
        el.style.backgroundColor = obj.fillColor || "#fed600";
        el.style.mixBlendMode = "multiply";
      } else if (obj.type === "underline" || obj.type === "strike") {
        el.style.backgroundColor = obj.strokeColor || "#056cb8";
      } else if (obj.type === "rect" || obj.type === "circle" || obj.type === "polygon") {
        el.style.backgroundColor = obj.fillColor && obj.fillColor !== "transparent" ? obj.fillColor : "transparent";
        el.style.border = `${obj.strokeWidth || 2}px ${obj.borderStyle || "solid"} ${obj.strokeColor || "#056cb8"}`;
        if (obj.type === "circle") el.style.borderRadius = "50%";
        if (obj.type === "polygon") el.style.clipPath = "polygon(50% 0%, 100% 100%, 0% 100%)";
      } else if (obj.type === "line" || obj.type === "arrow") {
        el.style.border = obj.id === state.selectedObjId ? "1px dashed rgba(5,108,184,0.45)" : "none";
      } else if (obj.type.startsWith("form_")) {
        el.style.backgroundColor = "rgba(5, 108, 184, 0.08)";
        el.style.border = "1.5px dashed #056cb8";
        el.style.borderRadius = "4px";
        el.style.padding = "3px 6px";
        el.style.fontSize = `${11 * state.zoom}px`;
        el.style.fontWeight = "700";
        el.style.color = "#056cb8";
        el.style.display = "flex";
        el.style.alignItems = "center";
        el.textContent = obj.fieldLabel || obj.type.replace("form_", "Form ");
      }

      // Click select, drag with snapping guides, or erase
      el.addEventListener("pointerdown", (e) => {
        if (e.target.classList.contains("pe-resize-handle") || e.target.classList.contains("pe-rotate-handle")) return;
        e.stopPropagation();

        if (state.activeTool === "eraser") {
          deleteObjectWithMask(pg, obj.id);
          return;
        }

        state.selectedObjId = obj.id;
        renderFloatingToolbar();
        renderPropertiesPanel();
        layer.querySelectorAll(".pe-obj").forEach((node) => node.classList.toggle("is-selected", node.dataset.objId === obj.id));

        if (e.target.isContentEditable && document.activeElement === e.target) return;

        const { baseW, baseH } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);
        const startX = e.clientX;
        const startY = e.clientY;
        const origX = obj.x;
        const origY = obj.y;
        let moved = false;

        const onMove = (me) => {
          const dx = (me.clientX - startX) / state.zoom;
          const dy = (me.clientY - startY) / state.zoom;
          if (!moved && Math.hypot(dx, dy) > 3) {
            pushUndo();
            moved = true;
          }
          if (moved) {
            const rawX = origX + dx;
            const rawY = origY + dy;
            const snapped = NS.PDFLayoutEngine.computeSnapGuides(
              { x: rawX, y: rawY, w: obj.w || 20, h: obj.h || 20 },
              pg,
              baseW,
              baseH,
              obj.id
            );
            obj.x = Math.round(snapped.x);
            obj.y = Math.round(snapped.y);
            el.style.left = `${obj.x * state.zoom}px`;
            el.style.top = `${obj.y * state.zoom}px`;
            renderSnapGuides(snapped.guides);
            if (obj.type === "line" || obj.type === "arrow") {
              renderSvgLayer(pg, baseW, baseH);
            }
            renderFloatingToolbar();
          }
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          renderSnapGuides([]);
          if (moved) {
            checkAndReportObjectLayout(obj, pg);
            renderPropertiesPanel();
          }
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });

      // Resize & Rotate Handles when selected
      if (obj.id === state.selectedObjId) {
        const res = document.createElement("div");
        res.className = "pe-resize-handle";
        res.title = "Drag to resize";
        res.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          pushUndo();
          const sx = e.clientX;
          const sy = e.clientY;
          const ow = obj.w;
          const oh = obj.h;
          const aspect = ow / Math.max(1, oh);

          const onMove = (me) => {
            const nw = Math.max(16, Math.round(ow + (me.clientX - sx) / state.zoom));
            const nh = obj.lockAspect
              ? Math.max(12, Math.round(nw / aspect))
              : Math.max(8, Math.round(oh + (me.clientY - sy) / state.zoom));
            obj.w = nw;
            obj.h = nh;
            el.style.width = `${nw * state.zoom}px`;
            el.style.height = `${nh * state.zoom}px`;
            renderFloatingToolbar();
          };
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            checkAndReportObjectLayout(obj, pg);
            renderPropertiesPanel();
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        });

        const rotH = document.createElement("div");
        rotH.className = "pe-rotate-handle";
        rotH.title = "Drag to rotate";
        rotH.addEventListener("pointerdown", (e) => {
          e.stopPropagation();
          pushUndo();
          const rect = el.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const onMove = (me) => {
            const deg = Math.round((Math.atan2(me.clientY - cy, me.clientX - cx) * 180) / Math.PI + 90);
            obj.rotation = deg;
            el.style.transform = `rotate(${deg}deg)`;
          };
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            renderPropertiesPanel();
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        });

        el.append(res, rotH);
      }

      layer.appendChild(el);
    });
  }

  /* ---------- Contextual Floating Toolbar (Section 4C & 10F) ---------- */
  function renderFloatingToolbar() {
    const bar = $("peFloatingToolbar");
    const pg = currentPage();
    const obj = getSelectedObj();
    if (!bar || !pg || !obj) {
      if (bar) bar.hidden = true;
      return;
    }

    const { baseW, baseH } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);
    const stageW = baseW * state.zoom;
    const stageH = baseH * state.zoom;

    const topPx = obj.y * state.zoom;
    const botPx = (obj.y + (obj.h || 24)) * state.zoom;
    const placeAbove = topPx > 58;
    const yPos = placeAbove ? Math.max(6, topPx - 46) : Math.min(stageH - 44, botPx + 10);
    const xPos = Math.max(6, Math.min(stageW - 340, obj.x * state.zoom));

    bar.style.left = `${xPos}px`;
    bar.style.top = `${yPos}px`;
    bar.hidden = false;

    const refreshAll = () => {
      renderMaskLayer(pg);
      renderObjectLayer(pg);
      renderFloatingToolbar();
      renderPropertiesPanel();
      checkAndReportObjectLayout(obj, pg);
    };

    if (obj.type === "text" || obj.type === "comment") {
      const fOpts = FONT_FAMILIES.map(
        (f) => `<option value="${f.label}"${obj.fontFamily === f.label ? " selected" : ""}>${f.label}</option>`
      ).join("");

      bar.innerHTML = `
        <select class="pe-ft-select" id="ftFont" title="Font family">${fOpts}</select>
        <button type="button" class="pe-ft-btn" id="ftSizeDec" title="Decrease font size">A−</button>
        <span style="font-size:11.5px;font-weight:700;min-width:26px;text-align:center">${Math.round(obj.fontSize || 14)}</span>
        <button type="button" class="pe-ft-btn" id="ftSizeInc" title="Increase font size">A+</button>
        <button type="button" class="pe-ft-btn${obj.bold ? " active" : ""}" id="ftBold" title="Bold">B</button>
        <button type="button" class="pe-ft-btn${obj.italic ? " active" : ""}" id="ftItalic" title="Italic"><em>I</em></button>
        <button type="button" class="pe-ft-btn${obj.underline ? " active" : ""}" id="ftUnder" title="Underline"><u>U</u></button>
        <button type="button" class="pe-ft-btn${obj.strike ? " active" : ""}" id="ftStrike" title="Strikethrough"><s>S</s></button>
        <input type="color" class="pe-ft-color" id="ftColor" value="${obj.color || "#0b132b"}" title="Text colour" />
        <input type="color" class="pe-ft-color" id="ftHiColor" value="${obj.textHighlightColor && obj.textHighlightColor !== "transparent" ? obj.textHighlightColor : "#fef08a"}" title="Text highlight colour" />
        <button type="button" class="pe-ft-btn${obj.align === "left" ? " active" : ""}" id="ftAlL" title="Align left">L</button>
        <button type="button" class="pe-ft-btn${obj.align === "center" ? " active" : ""}" id="ftAlC" title="Align center">C</button>
        <button type="button" class="pe-ft-btn${obj.align === "right" ? " active" : ""}" id="ftAlR" title="Align right">R</button>
        <button type="button" class="pe-ft-btn${obj.scriptMode === "super" ? " active" : ""}" id="ftSup" title="Superscript">x²</button>
        <button type="button" class="pe-ft-btn${obj.scriptMode === "sub" ? " active" : ""}" id="ftSub" title="Subscript">x₂</button>
        <button type="button" class="pe-ft-btn${obj.listStyle === "bullet" ? " active" : ""}" id="ftBullet" title="Bullet list">•</button>
        <button type="button" class="pe-ft-btn${obj.listStyle === "number" ? " active" : ""}" id="ftNum" title="Numbered list">1.</button>
        <button type="button" class="pe-ft-btn" id="ftFit" title="Auto-fit text to box">Fit</button>
        <button type="button" class="pe-ft-btn" id="ftReset" title="Reset formatting">Reset</button>
        <button type="button" class="pe-ft-btn danger" id="ftDel" title="Delete">✕</button>
      `;

      $("ftFont")?.addEventListener("change", (e) => { pushUndo(); obj.fontFamily = e.target.value; refreshAll(); });
      $("ftSizeDec")?.addEventListener("click", () => { pushUndo(); obj.fontSize = Math.max(7, +(Number(obj.fontSize || 14) - 1).toFixed(1)); refreshAll(); });
      $("ftSizeInc")?.addEventListener("click", () => { pushUndo(); obj.fontSize = Math.min(120, +(Number(obj.fontSize || 14) + 1).toFixed(1)); refreshAll(); });
      $("ftBold")?.addEventListener("click", () => { pushUndo(); obj.bold = !obj.bold; refreshAll(); });
      $("ftItalic")?.addEventListener("click", () => { pushUndo(); obj.italic = !obj.italic; refreshAll(); });
      $("ftUnder")?.addEventListener("click", () => { pushUndo(); obj.underline = !obj.underline; refreshAll(); });
      $("ftStrike")?.addEventListener("click", () => { pushUndo(); obj.strike = !obj.strike; refreshAll(); });
      $("ftColor")?.addEventListener("input", (e) => { obj.color = e.target.value; setDirty(true); renderObjectLayer(pg); renderPropertiesPanel(); });
      $("ftHiColor")?.addEventListener("input", (e) => { obj.textHighlightColor = e.target.value; setDirty(true); renderObjectLayer(pg); renderPropertiesPanel(); });
      $("ftAlL")?.addEventListener("click", () => { pushUndo(); obj.align = "left"; refreshAll(); });
      $("ftAlC")?.addEventListener("click", () => { pushUndo(); obj.align = "center"; refreshAll(); });
      $("ftAlR")?.addEventListener("click", () => { pushUndo(); obj.align = "right"; refreshAll(); });
      $("ftSup")?.addEventListener("click", () => { pushUndo(); obj.scriptMode = obj.scriptMode === "super" ? "normal" : "super"; refreshAll(); });
      $("ftSub")?.addEventListener("click", () => { pushUndo(); obj.scriptMode = obj.scriptMode === "sub" ? "normal" : "sub"; refreshAll(); });
      $("ftBullet")?.addEventListener("click", () => { pushUndo(); NS.PDFTextEditor.applyListFormatting(obj, "bullet"); refreshAll(); });
      $("ftNum")?.addEventListener("click", () => { pushUndo(); NS.PDFTextEditor.applyListFormatting(obj, "number"); refreshAll(); });
      $("ftFit")?.addEventListener("click", () => { pushUndo(); NS.PDFLayoutEngine.autoFitTextToBox(obj); refreshAll(); });
      $("ftReset")?.addEventListener("click", () => { pushUndo(); NS.PDFTextEditor.resetFormatting(obj); refreshAll(); toast("Reset to original formatting."); });
      $("ftDel")?.addEventListener("click", () => deleteSelectedObject());
    } else if (obj.type === "image" || obj.type === "signature" || obj.type === "stamp") {
      bar.innerHTML = `
        <span style="font-size:11px;font-weight:700;color:var(--muted);padding:0 4px">${Math.round(obj.w)}×${Math.round(obj.h)}pt</span>
        <label class="pe-ft-btn" for="peFtReplaceImg" title="Replace image preserving dimensions">Replace<input type="file" id="peFtReplaceImg" class="sr-only" accept="image/png,image/jpeg,image/webp" /></label>
        <button type="button" class="pe-ft-btn" id="ftFlipH" title="Flip horizontally">Flip H</button>
        <button type="button" class="pe-ft-btn" id="ftFlipV" title="Flip vertically">Flip V</button>
        <button type="button" class="pe-ft-btn" id="ftRot90" title="Rotate 90°">↻ 90°</button>
        <button type="button" class="pe-ft-btn" id="ftRestoreDim" title="Restore original dimensions">1:1</button>
        <button type="button" class="pe-ft-btn" id="ftFwd" title="Bring forward">↑</button>
        <button type="button" class="pe-ft-btn" id="ftBack" title="Send backward">↓</button>
        <button type="button" class="pe-ft-btn danger" id="ftDel" title="Delete">✕</button>
      `;

      $("peFtReplaceImg")?.addEventListener("change", (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        readImageAsPngDataUrl(f, (dataUrl, nw, nh) => {
          pushUndo();
          NS.PDFImageEditor.replaceImagePreservingLayout(obj, dataUrl, nw, nh);
          refreshAll();
          toast("Image replaced while preserving original position & dimensions.");
        });
      });
      $("ftFlipH")?.addEventListener("click", () => { pushUndo(); obj.flipX = !obj.flipX; refreshAll(); });
      $("ftFlipV")?.addEventListener("click", () => { pushUndo(); obj.flipY = !obj.flipY; refreshAll(); });
      $("ftRot90")?.addEventListener("click", () => { pushUndo(); obj.rotation = ((obj.rotation || 0) + 90) % 360; refreshAll(); });
      $("ftRestoreDim")?.addEventListener("click", () => { pushUndo(); NS.PDFImageEditor.restoreOriginalDimensions(obj); refreshAll(); toast("Restored original dimensions."); });
      $("ftFwd")?.addEventListener("click", () => shiftObjectLayer(pg, obj.id, 1));
      $("ftBack")?.addEventListener("click", () => shiftObjectLayer(pg, obj.id, -1));
      $("ftDel")?.addEventListener("click", () => deleteSelectedObject());
    } else {
      bar.innerHTML = `
        <span style="font-size:11px;font-weight:700;color:var(--muted);padding:0 4px">${esc(obj.type.toUpperCase())}</span>
        ${obj.type === "link" ? `<button type="button" class="pe-ft-btn" id="ftEditUrl">Edit URL</button>` : ""}
        <input type="color" class="pe-ft-color" id="ftStroke" value="${obj.strokeColor || obj.color || "#056cb8"}" title="Stroke / accent colour" />
        <button type="button" class="pe-ft-btn" id="ftFwd" title="Bring forward">↑</button>
        <button type="button" class="pe-ft-btn" id="ftBack" title="Send backward">↓</button>
        <button type="button" class="pe-ft-btn danger" id="ftDel" title="Delete">✕</button>
      `;

      $("ftEditUrl")?.addEventListener("click", () => {
        const u = window.prompt("Enter destination URL:", obj.url || "https://");
        if (u && u.trim()) {
          pushUndo();
          obj.url = u.trim();
          if (!obj.text || obj.text.startsWith("http")) obj.text = u.trim();
          refreshAll();
        }
      });
      $("ftStroke")?.addEventListener("input", (e) => {
        obj.strokeColor = e.target.value;
        obj.color = e.target.value;
        setDirty(true);
        const { baseW: bw, baseH: bh } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);
        renderSvgLayer(pg, bw, bh);
        renderObjectLayer(pg);
        renderPropertiesPanel();
      });
      $("ftFwd")?.addEventListener("click", () => shiftObjectLayer(pg, obj.id, 1));
      $("ftBack")?.addEventListener("click", () => shiftObjectLayer(pg, obj.id, -1));
      $("ftDel")?.addEventListener("click", () => deleteSelectedObject());
    }
  }

  function shiftObjectLayer(pg, objId, delta) {
    const idx = pg.objects.findIndex((x) => x.id === objId);
    const next = idx + delta;
    if (idx < 0 || next < 0 || next >= pg.objects.length) return;
    pushUndo();
    [pg.objects[idx], pg.objects[next]] = [pg.objects[next], pg.objects[idx]];
    renderObjectLayer(pg);
    renderFloatingToolbar();
    renderPropertiesPanel();
  }

  /* ---------- Live Watermark + Header/Footer/Page Numbers Preview ---------- */
  function renderDocOverlay(pg, baseW, baseH) {
    const ov = $("peDocOverlay");
    if (!ov) return;
    ov.innerHTML = "";

    const wm = state.watermark;
    if (wm.enabled && (wm.scope === "all" || state.selectedPageIds.has(pg.id))) {
      const el = document.createElement("div");
      el.style.position = "absolute";
      el.style.left = "50%";
      el.style.top = wm.position === "top" ? "16%" : wm.position === "bottom" ? "84%" : "50%";
      el.style.transform = `translate(-50%, -50%) rotate(${wm.rotation}deg)`;
      el.style.opacity = String(wm.opacity);
      el.style.fontWeight = "800";
      el.style.fontSize = `${wm.size * state.zoom}px`;
      el.style.color = wm.color;
      el.style.whiteSpace = "nowrap";
      if (wm.type === "image" && wm.imageDataUrl) {
        const img = document.createElement("img");
        img.src = wm.imageDataUrl;
        img.style.width = `${baseW * (wm.imageScale || 0.4) * state.zoom}px`;
        el.appendChild(img);
      } else {
        el.textContent = wm.text || "CONFIDENTIAL";
      }
      ov.appendChild(el);
    }

    const hf = state.headerFooter;
    if (hf.enabled || hf.pageNumbers) {
      const pNum = state.currentPageIdx + 1;
      const total = state.pages.length;
      const pnStr =
        hf.pageNumbers && pNum >= (hf.startPage || 1)
          ? (hf.pageNumFormat || "Page {n} of {total}").replace("{n}", String(pNum)).replace("{total}", String(total))
          : "";

      const addHf = (txt, pos) => {
        if (!txt) return;
        const d = document.createElement("div");
        d.style.position = "absolute";
        d.style.fontSize = `${(hf.fontSize || 10) * state.zoom}px`;
        d.style.color = hf.color || "#4a5568";
        d.style.fontWeight = "600";
        const m = (hf.margin || 24) * state.zoom;
        if (pos.startsWith("top")) d.style.top = `${m * 0.6}px`;
        else d.style.bottom = `${m * 0.6}px`;

        if (pos.endsWith("left")) d.style.left = `${m}px`;
        else if (pos.endsWith("right")) d.style.right = `${m}px`;
        else {
          d.style.left = "50%";
          d.style.transform = "translateX(-50%)";
        }
        d.textContent = txt;
        ov.appendChild(d);
      };

      addHf(hf.headerLeft || (hf.pageNumPos === "top-left" ? pnStr : ""), "top-left");
      addHf(hf.headerCenter || (hf.pageNumPos === "top-center" ? pnStr : ""), "top-center");
      addHf(hf.headerRight || (hf.pageNumPos === "top-right" ? pnStr : ""), "top-right");
      addHf(hf.footerLeft || (hf.pageNumPos === "bottom-left" ? pnStr : ""), "bottom-left");
      addHf(hf.footerCenter || (hf.pageNumPos === "bottom-center" ? pnStr : ""), "bottom-center");
      addHf(hf.footerRight || (hf.pageNumPos === "bottom-right" ? pnStr : ""), "bottom-right");
    }
  }

  /* ---------- Create Default Objects ---------- */
  function createDefaultTextObj(x, y, initialText = "Double-click to edit text") {
    return {
      id: uid("obj"),
      type: "text",
      x: Math.round(x),
      y: Math.round(y),
      w: 200,
      h: 34,
      rotation: 0,
      text: initialText,
      fontFamily: "Helvetica",
      fontSize: 14,
      bold: false,
      italic: false,
      underline: false,
      strike: false,
      scriptMode: "normal",
      listStyle: "none",
      color: "#0b132b",
      textHighlightColor: "transparent",
      bgColor: "transparent",
      borderWidth: 0,
      borderColor: "#056cb8",
      borderStyle: "solid",
      align: "left",
      lineHeight: 1.35,
      letterSpacing: 0,
      padding: 4,
      opacity: 1,
    };
  }

  function createStampDataUrl(label, colorHex) {
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 110;
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 344, 94);
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 332, 82);
    ctx.fillStyle = colorHex;
    ctx.font = "800 32px 'Plus Jakarta Sans', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label.toUpperCase(), 180, 56);
    const url = canvas.toDataURL("image/png");
    canvas.width = 0;
    canvas.height = 0;
    return url;
  }

  /* ---------- Right Sidebar: Context-Sensitive Properties Panel ---------- */
  function renderPropertiesPanel() {
    const body = $("pePropsBody");
    if (!body) return;
    const obj = getSelectedObj();
    const pg = currentPage();

    if (!obj) {
      const editsCount = NS.PDFComparisonEngine ? NS.PDFComparisonEngine.summarizeChanges(state).length : 0;
      body.innerHTML = `
        <div class="pe-prop-sec">
          <p class="pe-prop-title">Document Properties</p>
          <p style="margin:0;font-size:12.5px;color:var(--muted)">
            Page ${state.currentPageIdx + 1} of ${state.pages.length}<br/>
            Dimensions: ${pg ? `${Math.round(pg.width)} × ${Math.round(pg.height)} pt` : "—"}<br/>
            Rotation: ${pg ? `${pg.rotation}°` : "0°"}<br/>
            Detected text lines: ${pg?.textLines?.length || 0}<br/>
            Detected images: ${pg?.detectedImages?.length || 0}<br/>
            Edits in session: <strong>${editsCount}</strong>
          </p>
          <p style="margin:0;font-size:12px;color:var(--muted)">
            Click any existing text line, table cell, embedded image, or added object on the canvas to inspect and edit its properties.
          </p>
        </div>
        <div class="pe-prop-sec">
          <p class="pe-prop-title">Quick Page Orientation &amp; Size</p>
          <div class="pe-grid-2">
            <button type="button" class="pe-tool-btn" id="pePropRotCw">Rotate CW</button>
            <button type="button" class="pe-tool-btn" id="pePropRotCcw">Rotate CCW</button>
            <button type="button" class="pe-tool-btn" id="pePropSizeA4">Set A4</button>
            <button type="button" class="pe-tool-btn" id="pePropSizeLetter">Set Letter</button>
          </div>
        </div>
      `;
      $("pePropRotCw")?.addEventListener("click", () => rotateCurrentPage(90));
      $("pePropRotCcw")?.addEventListener("click", () => rotateCurrentPage(-90));
      $("pePropSizeA4")?.addEventListener("click", () => resizeCurrentPage(595.28, 841.89));
      $("pePropSizeLetter")?.addEventListener("click", () => resizeCurrentPage(612, 792));
      return;
    }

    let html = `
      <div class="pe-prop-sec">
        <p class="pe-prop-title">Selected: ${esc(obj.isInPlaceEdit ? (obj.isTableCell ? "TABLE CELL" : "IN-PLACE TEXT") : obj.isExistingPdfImage ? "PDF IMAGE" : obj.type.toUpperCase())}</p>
        <div class="pe-grid-2">
          <div class="pe-field"><label>X (pt)</label><input type="number" class="pe-input" id="prX" value="${Math.round(obj.x)}" /></div>
          <div class="pe-field"><label>Y (pt)</label><input type="number" class="pe-input" id="prY" value="${Math.round(obj.y)}" /></div>
          <div class="pe-field"><label>Width</label><input type="number" class="pe-input" id="prW" value="${Math.round(obj.w || 0)}" /></div>
          <div class="pe-field"><label>Height</label><input type="number" class="pe-input" id="prH" value="${Math.round(obj.h || 0)}" /></div>
        </div>
        <div class="pe-grid-2">
          <div class="pe-field"><label>Rotate (°)</label><input type="number" class="pe-input" id="prRot" value="${obj.rotation || 0}" /></div>
          <div class="pe-field"><label>Opacity</label><input type="range" id="prOp" min="0.1" max="1" step="0.05" value="${obj.opacity ?? 1}" /></div>
        </div>
      </div>
    `;

    if (obj.type === "text" || obj.type === "comment") {
      const fOpts = FONT_FAMILIES.map(
        (f) => `<option value="${f.label}"${obj.fontFamily === f.label ? " selected" : ""}>${f.label}</option>`
      ).join("");
      html += `
        <div class="pe-prop-sec">
          <p class="pe-prop-title">Text Content &amp; Typography</p>
          <div class="pe-field"><label>Content</label><textarea class="pe-textarea" id="prTextContent" rows="3">${esc(obj.text || "")}</textarea></div>
          <div class="pe-field"><label>Font Family</label><select class="pe-select" id="prFont">${fOpts}</select></div>
          <div class="pe-grid-2">
            <div class="pe-field"><label>Font Size (pt)</label><input type="number" class="pe-input" id="prSize" min="6" max="120" step="0.5" value="${obj.fontSize || 14}" /></div>
            <div class="pe-field"><label>Text Color</label><input type="color" class="pe-input" style="height:34px;padding:2px" id="prColor" value="${obj.color || "#0b132b"}" /></div>
          </div>
          <div class="pe-style-row">
            <button type="button" class="pe-tool-btn${obj.bold ? " active" : ""}" id="prBold">B</button>
            <button type="button" class="pe-tool-btn${obj.italic ? " active" : ""}" id="prItalic">I</button>
            <button type="button" class="pe-tool-btn${obj.underline ? " active" : ""}" id="prUnder">U</button>
            <button type="button" class="pe-tool-btn${obj.strike ? " active" : ""}" id="prStrike">S</button>
            <button type="button" class="pe-tool-btn${obj.align === "left" ? " active" : ""}" id="prAlL">L</button>
            <button type="button" class="pe-tool-btn${obj.align === "center" ? " active" : ""}" id="prAlC">C</button>
            <button type="button" class="pe-tool-btn${obj.align === "right" ? " active" : ""}" id="prAlR">R</button>
          </div>
          <div class="pe-grid-2">
            <div class="pe-field"><label>Line Spacing</label><input type="number" class="pe-input" id="prLh" step="0.05" min="0.8" max="3" value="${obj.lineHeight || 1.3}" /></div>
            <div class="pe-field"><label>Char Spacing</label><input type="number" class="pe-input" id="prLs" step="0.5" min="-2" max="12" value="${obj.letterSpacing || 0}" /></div>
          </div>
          <div class="pe-grid-2">
            <div class="pe-field"><label>Box Background</label><input type="color" class="pe-input" style="height:34px;padding:2px" id="prBgColor" value="${obj.bgColor && obj.bgColor !== "transparent" ? obj.bgColor : "#ffffff"}" /></div>
            <div class="pe-field"><label>Border (px)</label><input type="number" class="pe-input" id="prBw" min="0" max="8" value="${obj.borderWidth || 0}" /></div>
          </div>
          <div class="pe-grid-2">
            <button type="button" class="pe-tool-btn" id="prAutoFit">Auto-Fit Box</button>
            <button type="button" class="pe-tool-btn" id="prResetFmt">Reset Original</button>
          </div>
        </div>
      `;
    } else if (obj.type === "link") {
      html += `
        <div class="pe-prop-sec">
          <p class="pe-prop-title">Hyperlink Properties</p>
          <div class="pe-field"><label>Link Label</label><input type="text" class="pe-input" id="prLinkText" value="${esc(obj.text || "")}" /></div>
          <div class="pe-field"><label>Destination URL</label><input type="url" class="pe-input" id="prLinkUrl" value="${esc(obj.url || "https://www.opensign.in")}" /></div>
        </div>
      `;
    } else if (obj.type === "image" || obj.type === "signature" || obj.type === "stamp") {
      const c = obj.crop || { t: 0, r: 0, b: 0, l: 0 };
      html += `
        <div class="pe-prop-sec">
          <p class="pe-prop-title">Image, Crop &amp; Transform</p>
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600">
            <input type="checkbox" id="prLockAspect" ${obj.lockAspect ? "checked" : ""} /> Maintain aspect ratio
          </label>
          <div class="pe-grid-2">
            <div class="pe-field"><label>Crop Top %</label><input type="number" class="pe-input" id="prCt" min="0" max="45" value="${c.t}" /></div>
            <div class="pe-field"><label>Crop Right %</label><input type="number" class="pe-input" id="prCr" min="0" max="45" value="${c.r}" /></div>
            <div class="pe-field"><label>Crop Bottom %</label><input type="number" class="pe-input" id="prCb" min="0" max="45" value="${c.b}" /></div>
            <div class="pe-field"><label>Crop Left %</label><input type="number" class="pe-input" id="prCl" min="0" max="45" value="${c.l}" /></div>
          </div>
          <div class="pe-grid-2">
            <button type="button" class="pe-tool-btn" id="prFlipH">Flip Horizontal</button>
            <button type="button" class="pe-tool-btn" id="prFlipV">Flip Vertical</button>
          </div>
          <button type="button" class="pe-tool-btn" id="prRestoreImgDim" style="width:100%">Restore Original Dimensions</button>
          <label class="pe-tool-btn primary" for="peReplaceImgInput" style="width:100%">Replace Image</label>
          <input type="file" id="peReplaceImgInput" class="sr-only" accept="image/png,image/jpeg,image/webp" />
        </div>
      `;
    } else if (["rect", "circle", "polygon", "line", "arrow", "highlight", "whiteout", "draw", "underline", "strike"].includes(obj.type)) {
      html += `
        <div class="pe-prop-sec">
          <p class="pe-prop-title">Shape &amp; Stroke</p>
          <div class="pe-grid-2">
            <div class="pe-field"><label>Stroke Color</label><input type="color" class="pe-input" style="height:34px;padding:2px" id="prStroke" value="${obj.strokeColor || "#056cb8"}" /></div>
            <div class="pe-field"><label>Fill Color</label><input type="color" class="pe-input" style="height:34px;padding:2px" id="prFill" value="${obj.fillColor && obj.fillColor !== "transparent" ? obj.fillColor : "#ffffff"}" /></div>
          </div>
          <div class="pe-grid-2">
            <div class="pe-field"><label>Thickness</label><input type="number" class="pe-input" id="prSw" min="1" max="24" value="${obj.strokeWidth || 2}" /></div>
            <div class="pe-field"><label>Style</label><select class="pe-select" id="prBs"><option value="solid"${obj.borderStyle === "solid" ? " selected" : ""}>Solid</option><option value="dashed"${obj.borderStyle === "dashed" ? " selected" : ""}>Dashed</option><option value="dotted"${obj.borderStyle === "dotted" ? " selected" : ""}>Dotted</option></select></div>
          </div>
        </div>
      `;
    }

    html += `
      <div class="pe-prop-sec">
        <p class="pe-prop-title">Arrange &amp; Actions</p>
        <div class="pe-grid-2">
          <button type="button" class="pe-tool-btn" id="prFwd">Bring Forward</button>
          <button type="button" class="pe-tool-btn" id="prBack">Send Backward</button>
          <button type="button" class="pe-tool-btn" id="prDup">Duplicate</button>
          <button type="button" class="pe-tool-btn danger" id="prDel">Delete</button>
        </div>
      </div>
    `;

    body.innerHTML = html;

    const refresh = () => {
      const p = currentPage();
      if (!p) return;
      const { baseW, baseH } = NS.PDFCoordinateMapper.getDisplayDimensions(p);
      renderMaskLayer(p);
      renderSvgLayer(p, baseW, baseH);
      renderObjectLayer(p);
      renderFloatingToolbar();
    };

    const bindNum = (id, key) => {
      $(id)?.addEventListener("input", (e) => {
        obj[key] = Number(e.target.value) || 0;
        setDirty(true);
        refresh();
        checkAndReportObjectLayout(obj, pg);
      });
    };
    bindNum("prX", "x");
    bindNum("prY", "y");
    bindNum("prW", "w");
    bindNum("prH", "h");
    bindNum("prRot", "rotation");
    $("prOp")?.addEventListener("input", (e) => {
      obj.opacity = Number(e.target.value);
      setDirty(true);
      refresh();
    });

    // Typography bindings
    $("prTextContent")?.addEventListener("input", (e) => {
      obj.text = e.target.value;
      setDirty(true);
      refresh();
      checkAndReportObjectLayout(obj, pg);
    });
    $("prFont")?.addEventListener("change", (e) => { pushUndo(); obj.fontFamily = e.target.value; refresh(); });
    bindNum("prSize", "fontSize");
    $("prColor")?.addEventListener("input", (e) => { obj.color = e.target.value; setDirty(true); refresh(); });
    $("prBold")?.addEventListener("click", () => { pushUndo(); obj.bold = !obj.bold; refresh(); renderPropertiesPanel(); });
    $("prItalic")?.addEventListener("click", () => { pushUndo(); obj.italic = !obj.italic; refresh(); renderPropertiesPanel(); });
    $("prUnder")?.addEventListener("click", () => { pushUndo(); obj.underline = !obj.underline; refresh(); renderPropertiesPanel(); });
    $("prStrike")?.addEventListener("click", () => { pushUndo(); obj.strike = !obj.strike; refresh(); renderPropertiesPanel(); });
    $("prAlL")?.addEventListener("click", () => { pushUndo(); obj.align = "left"; refresh(); renderPropertiesPanel(); });
    $("prAlC")?.addEventListener("click", () => { pushUndo(); obj.align = "center"; refresh(); renderPropertiesPanel(); });
    $("prAlR")?.addEventListener("click", () => { pushUndo(); obj.align = "right"; refresh(); renderPropertiesPanel(); });
    bindNum("prLh", "lineHeight");
    bindNum("prLs", "letterSpacing");
    $("prBgColor")?.addEventListener("input", (e) => { obj.bgColor = e.target.value; setDirty(true); refresh(); });
    bindNum("prBw", "borderWidth");
    $("prAutoFit")?.addEventListener("click", () => {
      pushUndo();
      NS.PDFLayoutEngine.autoFitTextToBox(obj);
      clearLayoutWarning();
      refresh();
      renderPropertiesPanel();
    });
    $("prResetFmt")?.addEventListener("click", () => {
      pushUndo();
      NS.PDFTextEditor.resetFormatting(obj);
      clearLayoutWarning();
      refresh();
      renderPropertiesPanel();
      toast("Reset to original formatting.");
    });

    // Link bindings
    $("prLinkText")?.addEventListener("input", (e) => { obj.text = e.target.value; setDirty(true); refresh(); });
    $("prLinkUrl")?.addEventListener("input", (e) => { obj.url = e.target.value; setDirty(true); });

    // Image & crop bindings
    $("prLockAspect")?.addEventListener("change", (e) => { obj.lockAspect = e.target.checked; });
    ["t", "r", "b", "l"].forEach((side) => {
      $(`prC${side}`)?.addEventListener("input", (e) => {
        if (!obj.crop) obj.crop = { t: 0, r: 0, b: 0, l: 0 };
        obj.crop[side] = Math.max(0, Math.min(45, Number(e.target.value) || 0));
        setDirty(true);
        refresh();
      });
    });
    $("prFlipH")?.addEventListener("click", () => { pushUndo(); obj.flipX = !obj.flipX; refresh(); });
    $("prFlipV")?.addEventListener("click", () => { pushUndo(); obj.flipY = !obj.flipY; refresh(); });
    $("prRestoreImgDim")?.addEventListener("click", () => {
      pushUndo();
      NS.PDFImageEditor.restoreOriginalDimensions(obj);
      refresh();
      renderPropertiesPanel();
    });
    $("peReplaceImgInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      readImageAsPngDataUrl(f, (dataUrl, nw, nh) => {
        pushUndo();
        NS.PDFImageEditor.replaceImagePreservingLayout(obj, dataUrl, nw, nh);
        refresh();
        toast("Image replaced while preserving original dimensions.");
      });
    });

    // Shape bindings
    $("prStroke")?.addEventListener("input", (e) => { obj.strokeColor = e.target.value; setDirty(true); refresh(); });
    $("prFill")?.addEventListener("input", (e) => { obj.fillColor = e.target.value; setDirty(true); refresh(); });
    bindNum("prSw", "strokeWidth");
    $("prBs")?.addEventListener("change", (e) => { obj.borderStyle = e.target.value; setDirty(true); refresh(); });

    // Arrange bindings
    $("prFwd")?.addEventListener("click", () => shiftObjectLayer(pg, obj.id, 1));
    $("prBack")?.addEventListener("click", () => shiftObjectLayer(pg, obj.id, -1));
    $("prDup")?.addEventListener("click", duplicateSelectedObject);
    $("prDel")?.addEventListener("click", deleteSelectedObject);
  }

  function duplicateSelectedObject() {
    const pg = currentPage();
    const obj = getSelectedObj();
    if (!pg || !obj) return;
    pushUndo();
    const copy = JSON.parse(JSON.stringify(obj));
    copy.id = uid("obj");
    delete copy.maskRect;
    delete copy.sourceLineId;
    delete copy.sourceImageId;
    delete copy.sourceShapeId;
    copy.isInPlaceEdit = false;
    copy.isExistingPdfImage = false;
    copy.x += 16;
    copy.y += 16;
    pg.objects.push(copy);
    state.selectedObjId = copy.id;
    renderObjectLayer(pg);
    renderFloatingToolbar();
    renderPropertiesPanel();
    renderThumbnails();
  }

  function deleteObjectWithMask(pg, objId) {
    if (!pg) return;
    const target = pg.objects.find((x) => x.id === objId);
    if (!target) return;
    pushUndo();

    // If this object was an edited native PDF element, preserve its mask in deletedNativeMasks
    // so deleting it cleanly removes the underlying native text/image/shape on export!
    if (target.maskRect) {
      if (!Array.isArray(pg.deletedNativeMasks)) pg.deletedNativeMasks = [];
      pg.deletedNativeMasks.push({
        ...target.maskRect,
        sourceId: target.sourceLineId || target.sourceImageId || target.sourceShapeId || null,
        label: target.isInPlaceEdit ? "text" : target.isExistingPdfImage ? "image" : "element",
      });
    }

    pg.objects = pg.objects.filter((x) => x.id !== objId);
    if (state.selectedObjId === objId) state.selectedObjId = null;
    clearLayoutWarning();
    renderMaskLayer(pg);
    renderDetectedLayer(pg);
    renderObjectLayer(pg);
    renderFloatingToolbar();
    renderPropertiesPanel();
    renderThumbnails();
  }

  function deleteSelectedObject() {
    const pg = currentPage();
    if (!pg || !state.selectedObjId) return;
    deleteObjectWithMask(pg, state.selectedObjId);
  }

  /* ---------- Canvas Tool Pointer Interaction & Mobile Pinch-to-Zoom ---------- */
  function wireCanvasInteractions() {
    const stage = $("pePageStage");
    const center = $("peCenterPane");

    // Two-finger pinch-to-zoom on mobile/tablet touchscreens
    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    center.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        pinchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchStartZoom = state.zoom;
      }
    }, { passive: true });

    center.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && pinchStartDist > 10) {
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const nextZoom = Math.max(0.4, Math.min(2.5, +(pinchStartZoom * (dist / pinchStartDist)).toFixed(2)));
        if (Math.abs(nextZoom - state.zoom) >= 0.04) {
          state.zoom = nextZoom;
          renderCurrentPage();
        }
      }
    }, { passive: true });

    // Pan tool on center pane
    center.addEventListener("pointerdown", (e) => {
      if (state.activeTool !== "pan") return;
      center.classList.add("is-panning");
      const sx = e.clientX;
      const sy = e.clientY;
      const sl = center.scrollLeft;
      const st = center.scrollTop;
      const onMove = (me) => {
        center.scrollLeft = sl - (me.clientX - sx);
        center.scrollTop = st - (me.clientY - sy);
      };
      const onUp = () => {
        center.classList.remove("is-panning");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });

    stage.addEventListener("pointerdown", (e) => {
      if (
        e.target.closest(".pe-obj") ||
        e.target.closest(".pe-det-text") ||
        e.target.closest(".pe-det-image") ||
        e.target.closest(".pe-det-shape") ||
        e.target.closest(".pe-floating-toolbar")
      ) {
        return;
      }
      const pg = currentPage();
      if (!pg) return;

      const pt = NS.PDFCoordinateMapper.clientToEditorPoint(e.clientX, e.clientY, stage, state.zoom);
      const x = pt.x;
      const y = pt.y;
      const tool = state.activeTool;

      if (["select", "edit_text", "edit_image", "shapes"].includes(tool)) {
        state.selectedObjId = null;
        clearLayoutWarning();
        renderObjectLayer(pg);
        renderFloatingToolbar();
        renderPropertiesPanel();
        return;
      }

      if (tool === "text" || tool === "comment") {
        pushUndo();
        const obj = createDefaultTextObj(x, y, tool === "comment" ? "Comment..." : "New text");
        if (tool === "comment") {
          obj.type = "comment";
          obj.bgColor = "#eef2ff";
          obj.borderWidth = 1;
          obj.borderColor = "#056cb8";
        }
        pg.objects.push(obj);
        state.selectedObjId = obj.id;
        setActiveTool("select");
        renderObjectLayer(pg);
        renderFloatingToolbar();
        renderPropertiesPanel();
        renderThumbnails();
        return;
      }

      if (tool === "link") {
        const url = window.prompt("Enter link URL (e.g. https://www.opensign.in):", "https://");
        if (!url || !url.trim()) return;
        const label = window.prompt("Enter link display text:", url.trim()) || url.trim();
        pushUndo();
        const obj = {
          id: uid("obj"),
          type: "link",
          x: Math.round(x),
          y: Math.round(y),
          w: Math.max(110, Math.round(label.length * 6.8)),
          h: 22,
          rotation: 0,
          opacity: 1,
          text: label.trim(),
          url: url.trim(),
          fontSize: 12,
          color: "#056cb8",
        };
        pg.objects.push(obj);
        state.selectedObjId = obj.id;
        setActiveTool("select");
        renderObjectLayer(pg);
        renderFloatingToolbar();
        renderPropertiesPanel();
        renderThumbnails();
        toast("Clickable PDF link added.");
        return;
      }

      if (tool === "sticky") {
        pushUndo();
        const obj = { id: uid("obj"), type: "sticky", x: Math.round(x), y: Math.round(y), w: 150, h: 110, rotation: 0, opacity: 1, text: "Sticky note..." };
        pg.objects.push(obj);
        state.selectedObjId = obj.id;
        setActiveTool("select");
        renderObjectLayer(pg);
        renderFloatingToolbar();
        renderPropertiesPanel();
        renderThumbnails();
        return;
      }

      if (tool.startsWith("form_")) {
        pushUndo();
        const labelMap = {
          form_text: "Text Field",
          form_check: "Checkbox",
          form_radio: "Radio Option",
          form_select: "Dropdown",
          form_date: "Date Field",
        };
        const obj = {
          id: uid("obj"),
          type: tool,
          fieldName: `${tool}_${pg.objects.length + 1}`,
          fieldLabel: labelMap[tool] || "Form Field",
          x: Math.round(x),
          y: Math.round(y),
          w: tool === "form_check" || tool === "form_radio" ? 24 : 160,
          h: tool === "form_check" || tool === "form_radio" ? 24 : 28,
          rotation: 0,
          opacity: 1,
        };
        pg.objects.push(obj);
        state.selectedObjId = obj.id;
        setActiveTool("select");
        renderObjectLayer(pg);
        renderFloatingToolbar();
        renderPropertiesPanel();
        renderThumbnails();
        return;
      }

      if (tool === "draw") {
        pushUndo();
        const drawObj = {
          id: uid("obj"),
          type: "draw",
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          strokeColor: "#e42527",
          strokeWidth: 2.5,
          opacity: 1,
          points: [{ x, y }],
        };
        pg.objects.push(drawObj);
        const { baseW: bw, baseH: bh } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);

        const onMove = (me) => {
          const mp = NS.PDFCoordinateMapper.clientToEditorPoint(me.clientX, me.clientY, stage, state.zoom);
          drawObj.points.push({ x: mp.x, y: mp.y });
          renderSvgLayer(pg, bw, bh);
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          renderThumbnails();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        return;
      }

      if (["rect", "circle", "polygon", "line", "arrow", "highlight", "whiteout", "underline", "strike"].includes(tool)) {
        pushUndo();
        const obj = {
          id: uid("obj"),
          type: tool,
          x: Math.round(x),
          y: Math.round(y),
          w: 10,
          h: tool === "underline" || tool === "strike" ? 3 : 10,
          rotation: 0,
          opacity: tool === "highlight" ? 0.45 : 1,
          strokeColor: tool === "strike" ? "#e42527" : "#056cb8",
          fillColor: tool === "whiteout" ? "#ffffff" : tool === "highlight" ? "#fed600" : "transparent",
          strokeWidth: 2.5,
          borderStyle: "solid",
        };
        pg.objects.push(obj);
        state.selectedObjId = obj.id;

        const { baseW: bw, baseH: bh } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);

        const onMove = (me) => {
          const mp = NS.PDFCoordinateMapper.clientToEditorPoint(me.clientX, me.clientY, stage, state.zoom);
          if (tool === "line" || tool === "arrow") {
            obj.w = Math.round(mp.x - obj.x);
            obj.h = Math.round(mp.y - obj.y);
            renderSvgLayer(pg, bw, bh);
          } else {
            obj.w = Math.max(12, Math.round(mp.x - obj.x));
            if (tool !== "underline" && tool !== "strike") {
              obj.h = Math.max(10, Math.round(mp.y - obj.y));
            }
            renderObjectLayer(pg);
          }
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          renderFloatingToolbar();
          renderPropertiesPanel();
          renderThumbnails();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      }
    });
  }

  /* ---------- Image Insertion Helper ---------- */
  function readImageAsPngDataUrl(file, cb) {
    if (!/\.(png|jpe?g|webp)$/i.test(file.name || "")) {
      toast("Upload PNG, JPG, JPEG, or WebP.", "error");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      const dataUrl = c.toDataURL("image/png");
      c.width = 0;
      c.height = 0;
      URL.revokeObjectURL(url);
      cb(dataUrl, img.naturalWidth, img.naturalHeight);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast("Could not decode image file.", "error");
    };
    img.src = url;
  }

  function insertImageToCurrentPage(dataUrl, natW, natH, type = "image") {
    const pg = currentPage();
    if (!pg) return;
    pushUndo();
    const maxW = type === "signature" ? 170 : type === "stamp" ? 160 : 200;
    const ratio = natH / Math.max(1, natW);
    const w = Math.min(maxW, natW);
    const h = Math.max(24, Math.round(w * ratio));
    const obj = {
      id: uid("obj"),
      type,
      x: 90,
      y: 120,
      w,
      h,
      natW,
      natH,
      rotation: 0,
      flipX: false,
      flipY: false,
      lockAspect: true,
      opacity: 1,
      crop: { t: 0, r: 0, b: 0, l: 0 },
      dataUrl,
    };
    pg.objects.push(obj);
    state.selectedObjId = obj.id;
    setActiveTool("select");
    renderObjectLayer(pg);
    renderFloatingToolbar();
    renderPropertiesPanel();
    renderThumbnails();
  }

  /* ---------- Page Management Operations ---------- */
  function rotateCurrentPage(delta) {
    const pg = currentPage();
    if (!pg) return;
    pushUndo();
    pg.rotation = (((pg.rotation + delta) % 360) + 360) % 360;
    pg.analyzed = false;
    renderThumbnails();
    renderCurrentPage();
    renderPropertiesPanel();
  }

  function resizeCurrentPage(w, h) {
    const pg = currentPage();
    if (!pg) return;
    pushUndo();
    pg.width = w;
    pg.height = h;
    pg.rotation = 0;
    renderThumbnails();
    renderCurrentPage();
    renderPropertiesPanel();
    toast("Updated page dimensions.");
  }

  function addBlankPage() {
    pushUndo();
    const cur = currentPage();
    state.pages.splice(state.currentPageIdx + 1, 0, {
      id: uid("pg"),
      sourceDocId: null,
      sourcePageIndex: -1,
      width: cur ? cur.width : 595.28,
      height: cur ? cur.height : 841.89,
      rotation: 0,
      crop: { t: 0, r: 0, b: 0, l: 0 },
      blank: true,
      analyzed: true,
      pageType: "blank",
      objects: [],
      deletedNativeMasks: [],
      textSpans: [],
      textLines: [],
      detectedImages: [],
      detectedShapes: [],
    });
    state.currentPageIdx++;
    state.selectedObjId = null;
    renderThumbnails();
    renderCurrentPage();
    renderPropertiesPanel();
    toast("Added blank page.");
  }

  function duplicateCurrentPage() {
    const cur = currentPage();
    if (!cur) return;
    pushUndo();
    const dup = JSON.parse(JSON.stringify(cur));
    dup.id = uid("pg");
    dup.objects.forEach((o) => (o.id = uid("obj")));
    state.pages.splice(state.currentPageIdx + 1, 0, dup);
    state.currentPageIdx++;
    renderThumbnails();
    renderCurrentPage();
    toast("Duplicated page.");
  }

  function deleteCurrentOrSelectedPages() {
    if (state.pages.length <= 1) {
      toast("Cannot delete the only remaining page.", "error");
      return;
    }
    pushUndo();
    if (state.selectedPageIds.size > 0 && state.selectedPageIds.size < state.pages.length) {
      state.pages = state.pages.filter((p) => !state.selectedPageIds.has(p.id));
      state.selectedPageIds.clear();
    } else {
      state.pages.splice(state.currentPageIdx, 1);
    }
    state.currentPageIdx = Math.min(state.currentPageIdx, state.pages.length - 1);
    state.selectedObjId = null;
    renderThumbnails();
    renderCurrentPage();
    renderPropertiesPanel();
    toast("Deleted page(s).");
  }

  /* ---------- Search Across Document ---------- */
  async function runDocumentSearch() {
    const q = ($("peSearchInput")?.value || "").trim().toLowerCase();
    state.search = { query: q, matches: [], currentHit: -1 };
    if (!q) {
      $("peSearchStatus").textContent = "";
      renderCurrentPage();
      return;
    }

    for (let pIdx = 0; pIdx < state.pages.length; pIdx++) {
      const pg = state.pages[pIdx];
      if (!pg.blank && pg.sourceDocId && !pg.analyzed) {
        const { normRot } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);
        await analyzeCurrentPageContent(pg, normRot);
      }
      (pg.textLines || []).forEach((ln, sIdx) => {
        if (ln.text.toLowerCase().includes(q)) {
          state.search.matches.push({ pageIdx: pIdx, spanIdx: sIdx });
        }
      });
    }

    if (!state.search.matches.length) {
      $("peSearchStatus").textContent = "0 matches";
      renderCurrentPage();
      return;
    }
    jumpToSearchHit(0);
  }

  function jumpToSearchHit(idx) {
    if (!state.search.matches.length) return;
    state.search.currentHit = idx;
    const hit = state.search.matches[idx];
    state.currentPageIdx = hit.pageIdx;
    $("peSearchStatus").textContent = `${idx + 1} of ${state.search.matches.length}`;
    renderThumbnails();
    renderCurrentPage();
  }

  /* ---------- Optional Browser OCR (Tesseract.js) ---------- */
  async function runOcrOnCurrentPage() {
    const pg = currentPage();
    if (!pg || pg.blank || !pg.sourceDocId) {
      toast("Open a PDF page to run OCR.");
      return;
    }
    const src = state.sourceDocs[pg.sourceDocId];
    if (!src) return;

    toast("Running browser OCR on current page (first run downloads language model)...");
    try {
      const res = await NS.OCRProcessor.recognizePageLines(pg, src);
      if (res.lines.length > 0) {
        pg.textLines = res.lines;
        pg.analyzed = true;
        renderDetectedLayer(pg);
        toast(`OCR detected ${res.lines.length} editable text line(s) on this page.`);
      }
      $("peOcrOutput").value = res.fullText || "No text recognized.";
      $("peOcrDialog").showModal();
    } catch (err) {
      toast(err?.message || "OCR could not complete.", "error");
    }
  }

  /* ---------- PDF Export & Before/After Comparison ---------- */
  async function buildEditedPdfBytes(pageList = null, options = { flattenForms: false }) {
    return await NS.PDFExportEngine.buildEditedPdfBytes(state, FONT_FAMILIES, uid, pageList, options);
  }

  async function exportEditedPdf(flattenForms = false, customFileName = null) {
    if (state.isExporting || !state.pages.length) return;
    state.isExporting = true;
    $("peExportProgress").hidden = false;

    try {
      const { bytes, usedFallbackFont, warnings } = await buildEditedPdfBytes(null, { flattenForms });
      const blob = new Blob([bytes], { type: "application/pdf" });
      const url = trackUrl(URL.createObjectURL(blob));
      const baseName = (state.fileName || "document.pdf").replace(/\.pdf$/i, "");
      const outName = customFileName || (flattenForms ? `${baseName}-flattened.pdf` : `${baseName}-edited.pdf`);

      const a = document.createElement("a");
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();

      setDirty(false);
      if (warnings.length) {
        toast(`Downloaded "${outName}" (${warnings[0]})`);
      } else if (usedFallbackFont) {
        toast(`Downloaded "${outName}" (standard font embedding applied for non-standard fonts).`);
      } else {
        toast(`Downloaded "${outName}"!`);
      }
    } catch (err) {
      toast(err?.message || "Failed to export PDF.", "error");
    } finally {
      state.isExporting = false;
      $("peExportProgress").hidden = true;
    }
  }

  async function openBeforeAfterComparison() {
    const pg = currentPage();
    if (!pg) return;
    const dlg = $("peCompareDialog");
    const summaryEl = $("peCompareSummary");
    const changes = NS.PDFComparisonEngine.summarizeChanges(state);

    summaryEl.textContent = changes.length
      ? `${changes.length} recorded edit(s): ${changes.slice(0, 4).map((c) => `Page ${c.page} (${c.desc})`).join(" • ")}${changes.length > 4 ? ` (+${changes.length - 4} more)` : ""}`
      : "No modifications applied yet — showing original page preview.";

    dlg.showModal();
    try {
      await NS.PDFComparisonEngine.renderBeforeAfterCanvases(
        state,
        pg,
        FONT_FAMILIES,
        uid,
        $("peBeforeCanvas"),
        $("peAfterCanvas")
      );
    } catch (err) {
      toast(err?.message || "Could not render comparison preview.", "error");
    }
  }

  async function extractSelectedPagesPdf() {
    const chosen = state.pages.filter((p) => state.selectedPageIds.has(p.id));
    if (!chosen.length) return;
    await exportEditedPdfWithList(chosen, `${(state.fileName || "document").replace(/\.pdf$/i, "")}-extracted.pdf`);
  }

  async function exportEditedPdfWithList(list, outName) {
    state.isExporting = true;
    $("peExportProgress").hidden = false;
    try {
      const { bytes } = await buildEditedPdfBytes(list, { flattenForms: false });
      const url = trackUrl(URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })));
      const a = document.createElement("a");
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(`Downloaded "${outName}".`);
    } finally {
      state.isExporting = false;
      $("peExportProgress").hidden = true;
    }
  }

  async function splitAllPagesZip() {
    if (!window.JSZip || !state.pages.length) return;
    state.isExporting = true;
    $("peExportProgress").hidden = false;
    try {
      const zip = new window.JSZip();
      const base = (state.fileName || "document").replace(/\.pdf$/i, "");
      for (let i = 0; i < state.pages.length; i++) {
        $("peExportStatus").textContent = `Splitting page ${i + 1} of ${state.pages.length}...`;
        const { bytes } = await buildEditedPdfBytes([state.pages[i]], { flattenForms: false });
        zip.file(`${base}-page-${i + 1}.pdf`, bytes);
      }
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = trackUrl(URL.createObjectURL(zipBlob));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${base}-pages.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast(`Downloaded ${state.pages.length} split PDFs in ZIP.`);
    } finally {
      state.isExporting = false;
      $("peExportProgress").hidden = true;
    }
  }

  /* ---------- Tool & Bottom Bar State Helpers ---------- */
  function setActiveTool(toolName) {
    state.activeTool = toolName;
    document.querySelectorAll("[data-tool]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tool === toolName);
    });
    const center = $("peCenterPane");
    if (center) center.classList.toggle("is-pan", toolName === "pan");

    const hints = {
      select: "Tip: Click any text line, table cell, or image on the PDF to edit in place",
      edit_text: "Edit Text Mode: Click any highlighted text line or table cell to edit directly",
      edit_image: "Edit Image Mode: Click any highlighted image or logo to replace, crop, or resize",
      text: "Add Text Mode: Click anywhere on the page to place a new text box",
      shapes: "Shapes Mode: Click existing PDF borders to edit, or drag on canvas to draw",
      link: "Link Mode: Click anywhere on the page to insert a clickable PDF link",
      comment: "Comment Mode: Click anywhere on the page to place a comment box",
    };
    if ($("peCanvasHint")) {
      $("peCanvasHint").textContent = hints[toolName] || "Drag on the page to place your element";
    }

    const pg = currentPage();
    if (pg) renderDetectedLayer(pg);
  }

  function updateBottomBar() {
    const lbl = $("pePageIndicator");
    if (lbl) lbl.textContent = `Page ${state.currentPageIdx + 1} of ${state.pages.length}`;
    const zLbl = $("peZoomLbl");
    if (zLbl) zLbl.textContent = `${Math.round(state.zoom * 100)}%`;
    if ($("pePrevPageBtn")) $("pePrevPageBtn").disabled = state.currentPageIdx <= 0;
    if ($("peNextPageBtn")) $("peNextPageBtn").disabled = state.currentPageIdx >= state.pages.length - 1;
  }

  /* ---------- Signature Modal Wiring ---------- */
  function wireSignatureModal() {
    const canvas = $("peSigCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "#0b132b";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    let drawing = false;
    let hasStroke = false;

    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    };

    canvas.addEventListener("pointerdown", (e) => {
      drawing = true;
      hasStroke = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drawing) return;
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    window.addEventListener("pointerup", () => (drawing = false));

    $("peSigClearBtn").addEventListener("click", () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasStroke = false;
    });

    $("peSigInsertDrawBtn").addEventListener("click", () => {
      if (!hasStroke) {
        toast("Draw your signature on the pad first.", "error");
        return;
      }
      const dataUrl = canvas.toDataURL("image/png");
      state.sessionSignatures.push({ id: uid("sig"), label: `Signature ${state.sessionSignatures.length + 1}`, dataUrl });
      renderSavedSignatures();
      insertImageToCurrentPage(dataUrl, canvas.width, canvas.height, "signature");
      $("peSigDialog").close();
    });

    $("peSigInsertTypeBtn").addEventListener("click", () => {
      const txt = ($("peSigTypeInput").value || "").trim();
      if (!txt) {
        toast("Enter your name to generate a signature.", "error");
        return;
      }
      const tc = document.createElement("canvas");
      tc.width = 480;
      tc.height = 120;
      const tctx = tc.getContext("2d");
      tctx.fillStyle = "#0b132b";
      tctx.font = "600 54px 'Dancing Script', 'Caveat', cursive";
      tctx.textBaseline = "middle";
      tctx.fillText(txt, 16, 62);
      const dataUrl = tc.toDataURL("image/png");
      state.sessionSignatures.push({ id: uid("sig"), label: txt, dataUrl });
      renderSavedSignatures();
      insertImageToCurrentPage(dataUrl, tc.width, tc.height, "signature");
      $("peSigDialog").close();
    });

    $("peSigUploadInput").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      readImageAsPngDataUrl(f, (dataUrl, w, h) => {
        state.sessionSignatures.push({ id: uid("sig"), label: f.name, dataUrl });
        renderSavedSignatures();
        insertImageToCurrentPage(dataUrl, w, h, "signature");
        $("peSigDialog").close();
      });
    });

    $("peSigCloseTop").addEventListener("click", () => $("peSigDialog").close());
  }

  function renderSavedSignatures() {
    const tray = $("peSavedSigsTray");
    if (!tray) return;
    tray.innerHTML = "";
    state.sessionSignatures.forEach((s) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pe-tool-btn";
      btn.textContent = `Reuse: ${s.label}`;
      btn.addEventListener("click", () => {
        insertImageToCurrentPage(s.dataUrl, 240, 80, "signature");
        $("peSigDialog").close();
      });
      tray.appendChild(btn);
    });
  }

  /* ---------- Init & Event Wiring ---------- */
  function init() {
    const fileInput = $("peFileInput");
    const dropzone = $("peDropzone");
    fileInput.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (f) loadPdfFile(f, "open");
    });
    dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("is-over"); });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("is-over"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("is-over");
      const f = e.dataTransfer?.files?.[0];
      if (f) loadPdfFile(f, "open");
    });
    $("peCreateBlankBtn").addEventListener("click", createBlankPdfDocument);

    // Tool Buttons (Rail + Sub-ribbon)
    document.querySelectorAll("[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => setActiveTool(btn.dataset.tool));
    });

    // Toggle Pages Sidebar
    $("peTogglePagesBtn")?.addEventListener("click", () => {
      const body = $("peBody");
      const pane = $("pePagesPane");
      if (window.innerWidth <= 1120) {
        pane?.classList.toggle("is-drawer-open");
      } else {
        const collapsed = body?.classList.toggle("is-pages-collapsed");
        $("peTogglePagesBtn").classList.toggle("active", !collapsed);
      }
    });

    // More Options Dropdown
    const moreBtn = $("peMoreOptionsBtn");
    const moreMenu = $("peMoreOptionsMenu");
    moreBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = moreMenu.hidden;
      moreMenu.hidden = !willOpen;
      moreBtn.setAttribute("aria-expanded", String(willOpen));
    });
    document.addEventListener("click", (e) => {
      if (moreMenu && !moreMenu.hidden && !e.target.closest(".pe-more-wrap")) {
        moreMenu.hidden = true;
        moreBtn?.setAttribute("aria-expanded", "false");
      }
    });

    // Save as New File & Restore Original
    $("peSaveAsNewBtn")?.addEventListener("click", () => {
      moreMenu.hidden = true;
      const custom = window.prompt("Save edited PDF as:", "edited-document.pdf");
      if (custom && custom.trim()) {
        const fname = /\.pdf$/i.test(custom.trim()) ? custom.trim() : `${custom.trim()}.pdf`;
        exportEditedPdf(false, fname);
      }
    });

    $("peRestoreOrigBtn")?.addEventListener("click", () => {
      moreMenu.hidden = true;
      if (!state.originalPagesSnapshot) return;
      if (!window.confirm("Restore the original PDF and discard all edits?")) return;
      state.undoStack = [];
      state.redoStack = [];
      restoreSnapshot(state.originalPagesSnapshot);
      setDirty(false);
      toast("Restored original PDF document.");
    });

    // Before / After Comparison Modal
    $("pePreviewCompareBtn")?.addEventListener("click", openBeforeAfterComparison);
    $("peCompareCloseTop")?.addEventListener("click", () => $("peCompareDialog").close());

    // Image & Stamp & Page Number Insert
    $("peAddImageInput").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (f) readImageAsPngDataUrl(f, (url, w, h) => insertImageToCurrentPage(url, w, h, "image"));
    });

    $("peInsertStampBtn")?.addEventListener("click", () => {
      const label = window.prompt("Enter stamp text (e.g. APPROVED, CONFIDENTIAL, DRAFT, PAID):", "APPROVED");
      if (!label || !label.trim()) return;
      const color = /confid|urgent|reject/i.test(label) ? "#e42527" : "#089949";
      const dataUrl = createStampDataUrl(label.trim(), color);
      insertImageToCurrentPage(dataUrl, 360, 110, "stamp");
      toast(`Inserted "${label.trim().toUpperCase()}" stamp.`);
    });

    $("peInsertPageNumBtn")?.addEventListener("click", () => {
      const pg = currentPage();
      if (!pg) return;
      const { baseW, baseH } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);
      pushUndo();
      const obj = createDefaultTextObj(
        Math.round(baseW / 2 - 45),
        Math.round(baseH - 36),
        `Page ${state.currentPageIdx + 1} of ${state.pages.length}`
      );
      obj.w = 96;
      obj.h = 22;
      obj.fontSize = 10;
      obj.align = "center";
      obj.color = "#4a5568";
      pg.objects.push(obj);
      state.selectedObjId = obj.id;
      setActiveTool("select");
      renderObjectLayer(pg);
      renderFloatingToolbar();
      renderPropertiesPanel();
      toast("Inserted page number.");
    });

    // Signature Modal Trigger
    $("peOpenSigBtn").addEventListener("click", () => $("peSigDialog").showModal());
    wireSignatureModal();

    // OCR Button & Modal
    $("peOcrBtn").addEventListener("click", runOcrOnCurrentPage);
    $("peOcrCloseTop").addEventListener("click", () => $("peOcrDialog").close());
    $("peOcrCopyBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("peOcrOutput").value);
        toast("OCR text copied.");
      } catch (_) {}
    });

    // Page Management Controls
    $("peAddBlankBtn").addEventListener("click", addBlankPage);
    $("peDupPageBtn").addEventListener("click", duplicateCurrentPage);
    $("peDelPageBtn").addEventListener("click", deleteCurrentOrSelectedPages);
    $("peRotCwBtn").addEventListener("click", () => rotateCurrentPage(90));
    $("peRotCcwBtn").addEventListener("click", () => rotateCurrentPage(-90));
    $("peExtractPagesBtn").addEventListener("click", extractSelectedPagesPdf);
    $("peSplitZipBtn").addEventListener("click", splitAllPagesZip);
    $("peMergePdfInput").addEventListener("change", (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (f) loadPdfFile(f, "merge");
    });
    $("peInsertPdfInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (f) loadPdfFile(f, "insert");
    });
    $("peReplacePdfInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (f) loadPdfFile(f, "replace");
    });
    $("peCropPageBtn").addEventListener("click", () => {
      const pg = currentPage();
      if (!pg) return;
      $("peCropT").value = pg.crop.t;
      $("peCropR").value = pg.crop.r;
      $("peCropB").value = pg.crop.b;
      $("peCropL").value = pg.crop.l;
      $("peCropDialog").showModal();
    });
    $("peCropApplyBtn").addEventListener("click", () => {
      const pg = currentPage();
      if (!pg) return;
      pushUndo();
      pg.crop = {
        t: Number($("peCropT").value) || 0,
        r: Number($("peCropR").value) || 0,
        b: Number($("peCropB").value) || 0,
        l: Number($("peCropL").value) || 0,
      };
      $("peCropDialog").close();
      toast("Crop margins saved (applied on PDF export).");
    });
    $("peCropCloseTop").addEventListener("click", () => $("peCropDialog").close());

    // Watermark Dialog
    $("peWatermarkBtn").addEventListener("click", () => {
      $("peWmEnabled").checked = state.watermark.enabled;
      $("peWmText").value = state.watermark.text;
      $("peWmSize").value = state.watermark.size;
      $("peWmColor").value = state.watermark.color;
      $("peWmOpacity").value = state.watermark.opacity;
      $("peWmRot").value = state.watermark.rotation;
      $("peWmPos").value = state.watermark.position;
      $("peWmScope").value = state.watermark.scope;
      $("peWmDialog").showModal();
    });
    document.querySelectorAll("[data-wm-preset]").forEach((b) => {
      b.addEventListener("click", () => { $("peWmText").value = b.dataset.wmPreset; });
    });
    $("peWmImgInput").addEventListener("change", (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (f) readImageAsPngDataUrl(f, (url) => { state.watermark.imageDataUrl = url; state.watermark.type = "image"; toast("Watermark image loaded."); });
    });
    $("peWmApplyBtn").addEventListener("click", () => {
      pushUndo();
      state.watermark.enabled = $("peWmEnabled").checked;
      state.watermark.text = $("peWmText").value;
      state.watermark.size = Number($("peWmSize").value) || 48;
      state.watermark.color = $("peWmColor").value;
      state.watermark.opacity = Number($("peWmOpacity").value) || 0.22;
      state.watermark.rotation = Number($("peWmRot").value) || -35;
      state.watermark.position = $("peWmPos").value;
      state.watermark.scope = $("peWmScope").value;
      if ($("peWmText").value.trim()) state.watermark.type = "text";
      $("peWmDialog").close();
      renderCurrentPage();
      toast("Watermark settings applied.");
    });
    $("peWmCloseTop").addEventListener("click", () => $("peWmDialog").close());

    // Header / Footer / Page Numbers Dialog
    $("peHfBtn").addEventListener("click", () => {
      const hf = state.headerFooter;
      $("peHfEnabled").checked = hf.enabled;
      $("peHfHL").value = hf.headerLeft;
      $("peHfHC").value = hf.headerCenter;
      $("peHfHR").value = hf.headerRight;
      $("peHfFL").value = hf.footerLeft;
      $("peHfFC").value = hf.footerCenter;
      $("peHfFR").value = hf.footerRight;
      $("peHfPn").checked = hf.pageNumbers;
      $("peHfPnPos").value = hf.pageNumPos;
      $("peHfPnFmt").value = hf.pageNumFormat;
      $("peHfStart").value = hf.startPage;
      $("peHfSize").value = hf.fontSize;
      $("peHfColor").value = hf.color;
      $("peHfDialog").showModal();
    });
    $("peHfApplyBtn").addEventListener("click", () => {
      pushUndo();
      Object.assign(state.headerFooter, {
        enabled: $("peHfEnabled").checked,
        headerLeft: $("peHfHL").value,
        headerCenter: $("peHfHC").value,
        headerRight: $("peHfHR").value,
        footerLeft: $("peHfFL").value,
        footerCenter: $("peHfFC").value,
        footerRight: $("peHfFR").value,
        pageNumbers: $("peHfPn").checked,
        pageNumPos: $("peHfPnPos").value,
        pageNumFormat: $("peHfPnFmt").value,
        startPage: Math.max(1, Number($("peHfStart").value) || 1),
        fontSize: Number($("peHfSize").value) || 10,
        color: $("peHfColor").value,
      });
      $("peHfDialog").close();
      renderCurrentPage();
      toast("Header, footer & page numbers updated.");
    });
    $("peHfCloseTop").addEventListener("click", () => $("peHfDialog").close());

    // Metadata & Security Dialog
    $("peMetaBtn").addEventListener("click", () => {
      $("peMetaTitle").value = state.metadata.title;
      $("peMetaAuthor").value = state.metadata.author;
      $("peMetaSubject").value = state.metadata.subject;
      $("peMetaKeywords").value = state.metadata.keywords;
      $("peMetaCreator").value = state.metadata.creator;
      $("peMetaProducer").value = state.metadata.producer;
      $("peMetaDialog").showModal();
    });
    $("peMetaApplyBtn").addEventListener("click", () => {
      pushUndo();
      state.metadata = {
        title: $("peMetaTitle").value,
        author: $("peMetaAuthor").value,
        subject: $("peMetaSubject").value,
        keywords: $("peMetaKeywords").value,
        creator: $("peMetaCreator").value,
        producer: $("peMetaProducer").value,
      };
      $("peMetaDialog").close();
      toast("Document metadata updated.");
    });
    $("peMetaCloseTop").addEventListener("click", () => $("peMetaDialog").close());

    // Fill Existing PDF Forms Dialog
    $("peFormsBtn").addEventListener("click", () => {
      const box = $("peFormsList");
      box.innerHTML = "";
      if (!state.existingFormFields.length) {
        box.innerHTML = `<p style="margin:0;font-size:13px;color:var(--muted)">No existing AcroForm fields detected in this PDF.</p>`;
      } else {
        state.existingFormFields.forEach((ff, i) => {
          const wrap = document.createElement("div");
          wrap.className = "pe-field";
          if (ff.type === "PDFCheckBox") {
            wrap.innerHTML = `<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" data-ff-idx="${i}" ${ff.value ? "checked" : ""} /> ${esc(ff.name)}</label>`;
          } else if (ff.type === "PDFDropdown" || ff.type === "PDFRadioGroup") {
            const opts = ff.options.map((o) => `<option value="${esc(o)}"${ff.value === o ? " selected" : ""}>${esc(o)}</option>`).join("");
            wrap.innerHTML = `<label>${esc(ff.name)}</label><select class="pe-select" data-ff-idx="${i}"><option value="">— Select —</option>${opts}</select>`;
          } else {
            wrap.innerHTML = `<label>${esc(ff.name)}</label><input type="text" class="pe-input" data-ff-idx="${i}" value="${esc(ff.value)}" />`;
          }
          box.appendChild(wrap);
        });
      }
      $("peFormsDialog").showModal();
    });
    $("peFormsSaveBtn").addEventListener("click", () => {
      $("peFormsList").querySelectorAll("[data-ff-idx]").forEach((el) => {
        const ff = state.existingFormFields[Number(el.dataset.ffIdx)];
        if (!ff) return;
        ff.value = el.type === "checkbox" ? el.checked : el.value;
      });
      setDirty(true);
      $("peFormsDialog").close();
      toast("Form field values saved for PDF export.");
    });
    $("peFormsClearBtn").addEventListener("click", () => {
      state.existingFormFields.forEach((ff) => (ff.value = ff.type === "PDFCheckBox" ? false : ""));
      $("peFormsDialog").close();
      toast("Cleared all form field values.");
    });
    $("peFormsCloseTop").addEventListener("click", () => $("peFormsDialog").close());

    // Search Controls
    $("peToggleSearchBtn").addEventListener("click", () => {
      moreMenu.hidden = true;
      const bar = $("peSearchBar");
      bar.hidden = !bar.hidden;
      if (!bar.hidden) $("peSearchInput").focus();
    });
    $("peSearchGoBtn").addEventListener("click", runDocumentSearch);
    $("peSearchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") runDocumentSearch(); });
    $("peSearchPrevBtn").addEventListener("click", () => {
      if (!state.search.matches.length) return;
      jumpToSearchHit((state.search.currentHit - 1 + state.search.matches.length) % state.search.matches.length);
    });
    $("peSearchNextBtn").addEventListener("click", () => {
      if (!state.search.matches.length) return;
      jumpToSearchHit((state.search.currentHit + 1) % state.search.matches.length);
    });
    $("peSearchClearBtn").addEventListener("click", () => {
      $("peSearchInput").value = "";
      state.search = { query: "", matches: [], currentHit: -1 };
      $("peSearchStatus").textContent = "";
      renderCurrentPage();
    });

    // Zoom & Page Navigation
    $("peZoomInBtn").addEventListener("click", () => { state.zoom = Math.min(2.5, +(state.zoom + 0.15).toFixed(2)); renderCurrentPage(); });
    $("peZoomOutBtn").addEventListener("click", () => { state.zoom = Math.max(0.4, +(state.zoom - 0.15).toFixed(2)); renderCurrentPage(); });
    $("peFitWidthBtn").addEventListener("click", () => {
      const pg = currentPage();
      const paneW = $("peCenterPane").clientWidth - 48;
      if (pg && paneW > 100) {
        const { baseW } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);
        state.zoom = Math.max(0.4, Math.min(2.2, +(paneW / baseW).toFixed(2)));
        renderCurrentPage();
      }
    });
    $("peFitPageBtn").addEventListener("click", () => {
      const pg = currentPage();
      const paneW = $("peCenterPane").clientWidth - 48;
      const paneH = $("peCenterPane").clientHeight - 48;
      if (pg && paneW > 100 && paneH > 100) {
        const { baseW, baseH } = NS.PDFCoordinateMapper.getDisplayDimensions(pg);
        state.zoom = Math.max(0.4, Math.min(2.0, +Math.min(paneW / baseW, paneH / baseH).toFixed(2)));
        renderCurrentPage();
      }
    });
    $("pePrevPageBtn").addEventListener("click", () => {
      if (state.currentPageIdx > 0) {
        state.currentPageIdx--;
        state.selectedObjId = null;
        clearLayoutWarning();
        renderThumbnails();
        renderCurrentPage();
        renderPropertiesPanel();
      }
    });
    $("peNextPageBtn").addEventListener("click", () => {
      if (state.currentPageIdx < state.pages.length - 1) {
        state.currentPageIdx++;
        state.selectedObjId = null;
        clearLayoutWarning();
        renderThumbnails();
        renderCurrentPage();
        renderPropertiesPanel();
      }
    });

    // Undo / Redo / Export / Print / Open Another
    $("peUndoBtn").addEventListener("click", undo);
    $("peRedoBtn").addEventListener("click", redo);
    $("peDownloadBtn").addEventListener("click", () => exportEditedPdf(false));
    $("peDownloadFlatBtn").addEventListener("click", () => { moreMenu.hidden = true; exportEditedPdf(true); });
    $("pePrintBtn").addEventListener("click", async () => {
      moreMenu.hidden = true;
      const { bytes } = await buildEditedPdfBytes(null, { flattenForms: true });
      const url = trackUrl(URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })));
      const w = window.open(url, "_blank");
      if (w) w.addEventListener("load", () => w.print());
    });
    $("peOpenNewBtn").addEventListener("click", () => fileInput.click());

    // Mobile Panel Switcher
    document.querySelectorAll("[data-mob-pane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.mobPane;
        $("peBody").dataset.mobPane = p;
        document.querySelectorAll("[data-mob-pane]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    // Keyboard Shortcuts (Safely bypassed when typing in inputs, selects, or contenteditable)
    document.addEventListener("keydown", (e) => {
      if ($("peWorkspaceShell").hidden) return;
      const active = document.activeElement;
      const isEditingText =
        active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT" || active.isContentEditable);

      if (e.key === "Escape") {
        if (isEditingText && active.blur) active.blur();
        state.selectedObjId = null;
        setActiveTool("select");
        const pg = currentPage();
        if (pg) {
          renderObjectLayer(pg);
          renderFloatingToolbar();
          renderPropertiesPanel();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        exportEditedPdf(false);
        return;
      }
      if (isEditingText) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
        const obj = getSelectedObj();
        if (obj) {
          state.clipboardObj = JSON.parse(JSON.stringify(obj));
          toast("Copied element.");
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "x") {
        const obj = getSelectedObj();
        if (obj) {
          state.clipboardObj = JSON.parse(JSON.stringify(obj));
          deleteSelectedObject();
          toast("Cut element.");
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") {
        const pg = currentPage();
        if (pg && state.clipboardObj) {
          pushUndo();
          const pasted = JSON.parse(JSON.stringify(state.clipboardObj));
          pasted.id = uid("obj");
          delete pasted.maskRect;
          delete pasted.sourceLineId;
          delete pasted.sourceImageId;
          delete pasted.sourceShapeId;
          pasted.isInPlaceEdit = false;
          pasted.isExistingPdfImage = false;
          pasted.x += 18;
          pasted.y += 18;
          pg.objects.push(pasted);
          state.selectedObjId = pasted.id;
          renderObjectLayer(pg);
          renderFloatingToolbar();
          renderPropertiesPanel();
          toast("Pasted element.");
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicateSelectedObject();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (state.selectedObjId) {
          e.preventDefault();
          deleteSelectedObject();
        }
      }
    });

    wireCanvasInteractions();
  }

  init();

  /* ---------- Preload Exported PDF from OpenDocs by Open Sign ---------- */
  try {
    const rawOd = sessionStorage.getItem("opensign:openDocsPdf");
    if (rawOd) {
      sessionStorage.removeItem("opensign:openDocsPdf");
      const parsed = JSON.parse(rawOd);
      if (parsed && typeof parsed.base64 === "string" && parsed.base64.length > 50) {
        const bin = atob(parsed.base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loadPdfBytes(bytes, parsed.fileName || "opendocs-document.pdf", "open");
      }
    }
  } catch (_) {}
})();

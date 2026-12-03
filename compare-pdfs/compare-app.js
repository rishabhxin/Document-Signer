(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const Engine = window.OpenSignCompare;
  if (!Engine) return;

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB

  const state = {
    docA: null, // { file, name, size, bytes, pdf, numPages, sig }
    docB: null,
    changes: [],
    visualResults: [],
    extractedA: null,
    extractedB: null,
    ocrUsed: false,
    filter: "all",
    search: "",
    selectedChangeId: null,
    syncScroll: true,
    visualOpacity: 0.65,
    mode: "text",
    zoomA: 1.0,
    zoomB: 1.0,
    curPageA: 1,
    curPageB: 1,
    abortCtrl: null,
    isSyncingScroll: false,
  };

  /* ---------- UI Helpers ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  function showAlert(msg, kind = "danger") {
    const el = $("cpAlert");
    const txt = $("cpAlertMsg");
    if (!el || !txt) return;
    if (!msg) { el.hidden = true; txt.textContent = ""; return; }
    el.className = `cp-alert${kind === "warn" ? " is-warn" : kind === "info" ? " is-info" : ""}`;
    txt.textContent = msg;
    el.hidden = false;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function fmtSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function downloadBlob(blob, filename) {
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  /* ---------- Password Prompt Modal ---------- */
  function askPassword(fileName, incorrect = false) {
    const dlg = $("cpPasswordModal");
    if (!dlg) return Promise.resolve(null);
    $("cpPwTitle").textContent = `Password Required`;
    $("cpPwSub").textContent = incorrect
      ? `Incorrect password for "${fileName}". Try again.`
      : `"${fileName}" is password-protected. Enter the password to unlock it locally.`;
    $("cpPwInput").value = "";
    return new Promise((resolve) => {
      const form = $("cpPwForm");
      const cancel = $("cpPwCancel");
      const closeTop = $("cpPwCloseTop");
      const done = (val) => {
        form.removeEventListener("submit", onSub);
        cancel.removeEventListener("click", onCan);
        closeTop.removeEventListener("click", onCan);
        if (dlg.open) dlg.close();
        resolve(val);
      };
      const onSub = (e) => { e.preventDefault(); done($("cpPwInput").value); };
      const onCan = () => done(null);
      form.addEventListener("submit", onSub);
      cancel.addEventListener("click", onCan);
      closeTop.addEventListener("click", onCan);
      dlg.showModal();
      $("cpPwInput").focus();
    });
  }

  /* ---------- Upload & Validation ---------- */
  async function handleFileSelect(side, file) {
    if (!file) return;
    showAlert("");

    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
    if (!isPdf) {
      showAlert("Only PDF files (.pdf) are supported.");
      return;
    }
    if (file.size === 0) {
      showAlert("The selected PDF file is empty.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      showAlert("File exceeds the 50 MB browser limit.");
      return;
    }

    const progWrap = $(side === "a" ? "cpProgWrapA" : "cpProgWrapB");
    const progFill = $(side === "a" ? "cpProgFillA" : "cpProgFillB");
    if (progWrap) progWrap.hidden = false;
    if (progFill) progFill.style.width = "35%";

    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (progFill) progFill.style.width = "70%";

      let pdf = null;
      let password = "";
      while (!pdf) {
        try {
          pdf = await Engine.PDFLoader.load(bytes, password);
        } catch (err) {
          if (err?.code === "PASSWORD_REQUIRED") {
            const pw = await askPassword(file.name, !!err.incorrect);
            if (pw === null) {
              if (progWrap) progWrap.hidden = true;
              return;
            }
            password = pw;
          } else {
            throw err;
          }
        }
      }

      if (progFill) progFill.style.width = "100%";
      const headSig = Array.from(bytes.slice(0, 64)).join(",");
      const fileSig = `${file.size}:${bytes.length}:${headSig}`;

      const prevDoc = side === "a" ? state.docA : state.docB;
      if (prevDoc?.pdf) { try { prevDoc.pdf.destroy(); } catch (_) {} }

      const docObj = { file, name: file.name, size: file.size, bytes, pdf, numPages: pdf.numPages, sig: fileSig };
      if (side === "a") state.docA = docObj;
      else state.docB = docObj;

      if (state.docA && state.docB && state.docA.sig === state.docB.sig) {
        showAlert("Document A and Document B appear to be identical files. Replace one document to find differences.", "warn");
      }

      renderUploadSlot(side);
      updateCompareBtn();
      toast(`Loaded ${file.name} (${pdf.numPages} ${pdf.numPages === 1 ? "page" : "pages"}).`);
    } catch (err) {
      showAlert(err?.message || "Could not open PDF. Ensure the file is a valid PDF.");
    } finally {
      if (progWrap) setTimeout(() => { progWrap.hidden = true; if (progFill) progFill.style.width = "0%"; }, 260);
    }
  }

  function removeFile(side) {
    const d = side === "a" ? state.docA : state.docB;
    if (d?.pdf) { try { d.pdf.destroy(); } catch (_) {} }
    if (side === "a") state.docA = null;
    else state.docB = null;
    showAlert("");
    renderUploadSlot(side);
    updateCompareBtn();
  }

  function renderUploadSlot(side) {
    const doc = side === "a" ? state.docA : state.docB;
    const drop = $(side === "a" ? "cpDropA" : "cpDropB");
    const loaded = $(side === "a" ? "cpLoadedA" : "cpLoadedB");
    if (!drop || !loaded) return;

    if (!doc) {
      drop.hidden = false;
      loaded.hidden = true;
      return;
    }

    drop.hidden = true;
    loaded.hidden = false;
    $(side === "a" ? "cpNameA" : "cpNameB").textContent = doc.name;
    $(side === "a" ? "cpStatsA" : "cpStatsB").textContent = `${fmtSize(doc.size)} · ${doc.numPages} ${doc.numPages === 1 ? "page" : "pages"}`;
  }

  function updateCompareBtn() {
    const btn = $("cpCompareBtn");
    if (!btn) return;
    const ready = Boolean(state.docA && state.docB);
    btn.disabled = !ready;
  }

  /* ---------- Run Full Comparison Pipeline ---------- */
  async function runComparison() {
    if (!state.docA || !state.docB) return;

    if (state.docA.sig === state.docB.sig) {
      showAlert("Both files are identical. Upload a revised version to compare differences.", "warn");
      return;
    }

    showAlert("");
    state.abortCtrl = new AbortController();
    const { signal } = state.abortCtrl;

    const opts = {
      mode: $("cpModeSelect")?.value || "text",
      ignoreCase: $("cpIgnCase")?.checked || false,
      ignorePunctuation: $("cpIgnPunct")?.checked || false,
      ignoreWhitespace: $("cpIgnSpace")?.checked || false,
      ignoreLineBreaks: $("cpIgnBreaks")?.checked || false,
      ignoreFormatting: $("cpIgnFormat")?.checked || false,
      pageRangeA: $("cpRangeMode")?.value === "range" ? $("cpRangeA")?.value || "" : "",
      pageRangeB: $("cpRangeMode")?.value === "range" ? $("cpRangeB")?.value || "" : "",
      enableOcr: $("cpEnableOcr")?.checked || false,
      detectMoved: $("cpDetectMoved")?.checked !== false,
      detectImportant: $("cpDetectImportant")?.checked !== false,
    };
    state.mode = opts.mode;

    $("cpUploadView").hidden = true;
    $("cpResultsView").hidden = true;
    $("cpProgressView").hidden = false;

    const setProg = (msg, pct) => {
      if ($("cpProgMsg")) $("cpProgMsg").textContent = msg;
      if ($("cpProgBarFill")) $("cpProgBarFill").style.width = `${Math.max(6, Math.min(100, Math.round(pct * 100)))}%`;
    };

    try {
      const pagesA = Engine.PDFLoader.parsePageRange(opts.pageRangeA, state.docA.numPages);
      const pagesB = Engine.PDFLoader.parsePageRange(opts.pageRangeB, state.docB.numPages);

      let changes = [];
      let visualResults = [];
      let ocrUsed = false;
      let scannedWithoutOcr = 0;

      if (opts.mode === "text" || opts.mode === "combined") {
        setProg("Extracting text from Original PDF...", 0.12);
        const exA = await Engine.PDFTextExtractor.extract(state.docA.pdf, pagesA, {
          enableOcr: opts.enableOcr,
          docLabel: "A",
          signal,
          onProgress: (m, p) => setProg(m, 0.1 + p * 0.28),
        });

        const exB = await Engine.PDFTextExtractor.extract(state.docB.pdf, pagesB, {
          enableOcr: opts.enableOcr,
          docLabel: "B",
          signal,
          onProgress: (m, p) => setProg(m, 0.38 + p * 0.28),
        });

        state.extractedA = exA;
        state.extractedB = exB;
        ocrUsed = exA.ocrUsedPages.length > 0 || exB.ocrUsedPages.length > 0;
        scannedWithoutOcr = exA.scannedWithoutOcr + exB.scannedWithoutOcr;

        setProg("Aligning pages and computing word-level differences...", 0.72);
        await new Promise((r) => setTimeout(r, 20));
        changes = Engine.PageAligner.compareDocuments(exA, exB, opts);
      }

      if (opts.mode === "visual" || opts.mode === "combined") {
        setProg("Running pixel-level visual comparison...", 0.8);
        visualResults = await Engine.VisualComparisonEngine.comparePages(
          state.docA.pdf,
          state.docB.pdf,
          pagesA,
          pagesB,
          { signal, onProgress: (m, p) => setProg(m, 0.78 + p * 0.2) }
        );

        // If pure visual mode, add page-level visual diff records into the change list
        if (opts.mode === "visual") {
          changes = visualResults
            .filter((v) => v.diffPct > 0.05)
            .map((v, i) => ({
              id: `VIS-${String(i + 1).padStart(3, "0")}`,
              type: "modified",
              pageA: v.pageA,
              pageB: v.pageB,
              originalText: `Visual region difference (${v.diffPct}% pixels changed)`,
              revisedText: v.note || `Page ${v.pageB || "-"} visual change`,
              boxesA: [],
              boxesB: [],
              isImportant: v.diffPct >= 3,
              category: "Visual Difference",
              reason: `${v.diffPct}% visual pixel change`,
            }));
        }
      }

      state.changes = changes;
      state.visualResults = visualResults;
      state.ocrUsed = ocrUsed;
      state.filter = "all";
      state.search = "";
      state.selectedChangeId = changes[0]?.id || null;

      setProg("Preparing results workspace...", 1);
      $("cpProgressView").hidden = true;
      $("cpResultsView").hidden = false;

      if (ocrUsed) {
        showAlert("Local OCR was used on scanned pages. OCR can occasionally misread characters, numbers, or formatting — verify critical values.", "warn");
      } else if (scannedWithoutOcr > 0) {
        showAlert(`Detected ${scannedWithoutOcr} scanned page(s) without selectable text. Enable OCR in Comparison Settings to extract text from scans.`, "info");
      } else if (changes.length === 0) {
        showAlert("No differences detected with the current comparison settings.", "info");
      }

      renderResultsWorkspace(pagesA, pagesB);
    } catch (err) {
      if (err?.name === "AbortError") {
        $("cpProgressView").hidden = true;
        $("cpUploadView").hidden = false;
        toast("Comparison cancelled.");
        return;
      }
      $("cpProgressView").hidden = true;
      $("cpUploadView").hidden = false;
      showAlert(err?.message || "Comparison failed. Please check both PDFs and try again.");
    }
  }

  /* ---------- Results Workspace Rendering & On-Demand PDF Viewer ---------- */
  const renderedPagesA = new Set();
  const renderedPagesB = new Set();
  let observerA = null;
  let observerB = null;

  function renderResultsWorkspace(pagesA, pagesB) {
    $("cpResNameA").textContent = state.docA.name;
    $("cpResNameB").textContent = state.docB.name;
    $("cpPaneTitleA").textContent = state.docA.name;
    $("cpPaneTitleB").textContent = state.docB.name;

    const visCtrl = $("cpVisualOpacityWrap");
    if (visCtrl) visCtrl.hidden = state.mode === "text";

    updateKpis();
    renderChangesList();
    setupDocViewer("a", state.docA.pdf, pagesA);
    setupDocViewer("b", state.docB.pdf, pagesB);

    if (state.changes.length) {
      selectChange(state.changes[0].id, false);
    }
  }

  function updateKpis() {
    const ch = state.changes;
    $("cpKpiTotal").textContent = String(ch.length);
    $("cpKpiAdded").textContent = String(ch.filter((c) => c.type === "added").length);
    $("cpKpiDeleted").textContent = String(ch.filter((c) => c.type === "deleted").length);
    $("cpKpiModified").textContent = String(ch.filter((c) => c.type === "modified").length);
    $("cpKpiMoved").textContent = String(ch.filter((c) => c.type === "moved").length);
    $("cpKpiImportant").textContent = String(ch.filter((c) => c.isImportant).length);

    document.querySelectorAll(".cp-kpi[data-filter]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.filter === state.filter);
    });
    document.querySelectorAll(".cp-fpill[data-filter]").forEach((el) => {
      el.classList.toggle("active", el.dataset.filter === state.filter);
    });
  }

  function getFilteredChanges() {
    const q = state.search.trim().toLowerCase();
    return state.changes.filter((c) => {
      if (state.filter === "important" && !c.isImportant) return false;
      if (state.filter !== "all" && state.filter !== "important" && c.type !== state.filter) return false;
      if (q && !`${c.id} ${c.originalText} ${c.revisedText} ${c.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function renderChangesList() {
    const list = $("cpChangesList");
    if (!list) return;
    const filtered = getFilteredChanges();

    if ($("cpChangePosLbl")) {
      const idx = filtered.findIndex((c) => c.id === state.selectedChangeId);
      $("cpChangePosLbl").textContent = filtered.length ? `${idx >= 0 ? idx + 1 : 0} / ${filtered.length}` : "0 / 0";
    }

    if (!filtered.length) {
      list.innerHTML = `<div style="padding:28px 14px;text-align:center;color:var(--cp-text-2);font-size:12.5px">No changes match this filter.</div>`;
      return;
    }

    list.innerHTML = "";
    filtered.forEach((c) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cp-change-item${c.id === state.selectedChangeId ? " is-selected" : ""}`;
      btn.dataset.chgId = c.id;

      const pillCls = c.type === "added" ? "is-added" : c.type === "deleted" ? "is-deleted" : c.type === "moved" ? "is-moved" : "is-modified";
      const preview =
        c.type === "modified"
          ? `<span class="cp-del-inline">${esc(c.originalText.slice(0, 75))}</span> → <span class="cp-add-inline">${esc(c.revisedText.slice(0, 75))}</span>`
          : c.type === "deleted"
            ? `<span class="cp-del-inline">${esc(c.originalText.slice(0, 120))}</span>`
            : c.type === "added"
              ? `<span class="cp-add-inline">${esc(c.revisedText.slice(0, 120))}</span>`
              : `${esc(c.originalText.slice(0, 110))}`;

      btn.innerHTML = `
        <div class="cp-ci-top">
          <span class="cp-pill ${pillCls}">${esc(c.type)}</span>
          <span class="cp-ci-pages">A:P${c.pageA || "—"} · B:P${c.pageB || "—"}</span>
        </div>
        ${c.isImportant ? `<span class="cp-imp-tag">${esc(c.category)}</span>` : ""}
        <div class="cp-ci-text">${preview}</div>
      `;

      btn.addEventListener("click", () => selectChange(c.id, true));
      list.appendChild(btn);
    });
  }

  function selectChange(changeId, jump = true) {
    state.selectedChangeId = changeId;
    const ch = state.changes.find((c) => c.id === changeId);
    renderChangesList();

    document.querySelectorAll(".cp-hl").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.chgId === changeId);
    });

    if (!ch || !jump) return;

    if (ch.pageA) scrollViewerTo("a", ch.pageA, ch.boxesA[0]?.y ?? 0);
    if (ch.pageB) scrollViewerTo("b", ch.pageB, ch.boxesB[0]?.y ?? 0);
  }

  function setupDocViewer(side, pdf, pageNumbers) {
    const scrollEl = $(side === "a" ? "cpScrollA" : "cpScrollB");
    if (!scrollEl) return;
    scrollEl.innerHTML = "";

    const renderedSet = side === "a" ? renderedPagesA : renderedPagesB;
    renderedSet.clear();
    if (side === "a" && observerA) observerA.disconnect();
    if (side === "b" && observerB) observerB.disconnect();

    const zoom = side === "a" ? state.zoomA : state.zoomB;
    const baseW = Math.max(260, Math.floor((scrollEl.clientWidth - 40) * zoom));

    for (const pNum of pageNumbers) {
      const wrap = document.createElement("div");
      wrap.className = "cp-page-wrap";
      wrap.dataset.side = side;
      wrap.dataset.page = String(pNum);
      wrap.style.width = `${baseW}px`;
      wrap.style.height = `${Math.round(baseW * 1.414)}px`;

      wrap.innerHTML = `
        <span class="cp-page-badge">P${pNum}</span>
        <canvas class="cp-page-canvas"></canvas>
        <img class="cp-visual-overlay" alt="" hidden />
        <div class="cp-hl-layer"></div>
      `;
      scrollEl.appendChild(wrap);
    }

    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const pNum = parseInt(entry.target.dataset.page, 10);
            renderSinglePdfPage(side, pdf, pNum, entry.target);
            if (side === "a") { state.curPageA = pNum; updatePageLabel("a", pNum, pageNumbers.length); }
            else { state.curPageB = pNum; updatePageLabel("b", pNum, pageNumbers.length); }
          }
        }
      },
      { root: scrollEl, rootMargin: "450px 0px" }
    );

    scrollEl.querySelectorAll(".cp-page-wrap").forEach((w) => obs.observe(w));
    if (side === "a") observerA = obs;
    else observerB = obs;

    updatePageLabel(side, pageNumbers[0] || 1, pageNumbers.length);
  }

  async function renderSinglePdfPage(side, pdf, pageNum, wrap) {
    const renderedSet = side === "a" ? renderedPagesA : renderedPagesB;
    if (renderedSet.has(pageNum)) return;
    renderedSet.add(pageNum);

    try {
      const page = await pdf.getPage(pageNum);
      const scrollEl = $(side === "a" ? "cpScrollA" : "cpScrollB");
      const zoom = side === "a" ? state.zoomA : state.zoomB;
      const vp1 = page.getViewport({ scale: 1 });
      const targetW = Math.max(240, (scrollEl.clientWidth - 40) * zoom);
      const scale = targetW / vp1.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = page.getViewport({ scale: scale * dpr });

      const canvas = wrap.querySelector(".cp-page-canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const cssW = Math.ceil(vp.width / dpr);
      const cssH = Math.ceil(vp.height / dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      wrap.style.width = `${cssW}px`;
      wrap.style.height = `${cssH}px`;

      await page.render({ canvasContext: canvas.getContext("2d", { alpha: false }), viewport: vp }).promise;

      // Visual overlay if visual/combined mode
      const visImg = wrap.querySelector(".cp-visual-overlay");
      const visRec = state.visualResults.find((v) => (side === "a" ? v.pageA === pageNum : v.pageB === pageNum));
      if (visImg && visRec?.overlayDataUrl && state.mode !== "text") {
        visImg.src = visRec.overlayDataUrl;
        visImg.style.opacity = String(state.visualOpacity);
        visImg.hidden = false;
      }

      // Render clickable text-diff highlights for this page
      const hlLayer = wrap.querySelector(".cp-hl-layer");
      hlLayer.innerHTML = "";
      for (const c of state.changes) {
        const boxes = side === "a" ? c.boxesA : c.boxesB;
        if (!boxes || !boxes.length) continue;
        for (const b of boxes) {
          if (b.page !== pageNum) continue;
          const div = document.createElement("div");
          div.className = `cp-hl t-${c.type}${c.id === state.selectedChangeId ? " is-active" : ""}`;
          div.dataset.chgId = c.id;
          div.style.left = `${b.x * 100}%`;
          div.style.top = `${b.y * 100}%`;
          div.style.width = `${Math.max(0.8, b.width * 100)}%`;
          div.style.height = `${Math.max(1.2, b.height * 100)}%`;
          div.title = `${c.type.toUpperCase()}: ${c.originalText || c.revisedText}`;
          div.addEventListener("click", (e) => {
            e.stopPropagation();
            selectChange(c.id, false);
          });
          hlLayer.appendChild(div);
        }
      }
      page.cleanup?.();
    } catch (_) {}
  }

  function scrollViewerTo(side, pageNum, normY = 0) {
    const scrollEl = $(side === "a" ? "cpScrollA" : "cpScrollB");
    if (!scrollEl) return;
    const wrap = scrollEl.querySelector(`.cp-page-wrap[data-page="${pageNum}"]`);
    if (!wrap) return;
    const targetTop = Math.max(0, wrap.offsetTop + normY * wrap.clientHeight - 90);
    scrollEl.scrollTo({ top: targetTop, behavior: "smooth" });
  }

  function updatePageLabel(side, cur, total) {
    const el = $(side === "a" ? "cpPageLblA" : "cpPageLblB");
    if (el) el.textContent = `${cur} / ${total}`;
  }

  function rerenderSide(side) {
    const doc = side === "a" ? state.docA : state.docB;
    if (!doc) return;
    const rangeStr = $("cpRangeMode")?.value === "range" ? $(side === "a" ? "cpRangeA" : "cpRangeB")?.value || "" : "";
    const pages = Engine.PDFLoader.parsePageRange(rangeStr, doc.numPages);
    setupDocViewer(side, doc.pdf, pages);
  }

  function searchInDocument(side, query) {
    const extracted = side === "a" ? state.extractedA : state.extractedB;
    const scrollEl = $(side === "a" ? "cpScrollA" : "cpScrollB");
    if (!extracted || !scrollEl) return;
    scrollEl.querySelectorAll(".cp-hl.t-search").forEach((n) => n.remove());

    const q = query.trim().toLowerCase();
    if (q.length < 2) return;

    let firstHit = null;
    for (const p of extracted.pages) {
      const wrap = scrollEl.querySelector(`.cp-page-wrap[data-page="${p.pageNum}"]`);
      const layer = wrap?.querySelector(".cp-hl-layer");
      if (!layer) continue;
      for (const w of p.words) {
        if (w.text.toLowerCase().includes(q)) {
          if (!firstHit) firstHit = { page: p.pageNum, y: w.y };
          const d = document.createElement("div");
          d.className = "cp-hl t-search";
          d.style.left = `${w.x * 100}%`;
          d.style.top = `${w.y * 100}%`;
          d.style.width = `${w.width * 100}%`;
          d.style.height = `${w.height * 100}%`;
          layer.appendChild(d);
        }
      }
    }
    if (firstHit) scrollViewerTo(side, firstHit.page, firstHit.y);
  }

  /* ---------- Event Wiring ---------- */
  function wireDropzone(side) {
    const drop = $(side === "a" ? "cpDropA" : "cpDropB");
    const input = $(side === "a" ? "cpFileA" : "cpFileB");
    const replaceBtn = $(side === "a" ? "cpReplaceA" : "cpReplaceB");
    const removeBtn = $(side === "a" ? "cpRemoveA" : "cpRemoveB");

    drop?.addEventListener("click", () => input?.click());
    drop?.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("is-dragover"); });
    drop?.addEventListener("dragleave", () => drop.classList.remove("is-dragover"));
    drop?.addEventListener("drop", (e) => {
      e.preventDefault();
      drop.classList.remove("is-dragover");
      const f = e.dataTransfer?.files?.[0];
      if (f) handleFileSelect(side, f);
    });

    input?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (f) handleFileSelect(side, f);
    });

    replaceBtn?.addEventListener("click", () => input?.click());
    removeBtn?.addEventListener("click", () => removeFile(side));
  }

  function init() {
    // Workspace Navigation Tabs (Overview / Compare PDF / How It Works)
    document.querySelectorAll("[data-cp-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.cpTab;
        document.querySelectorAll("[data-cp-tab]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
          b.setAttribute("aria-selected", String(b === btn));
        });
        $("cpViewCompare").hidden = target !== "compare";
        $("cpViewOverview").hidden = target !== "overview";
        $("cpViewHow").hidden = target !== "how";
      });
    });

    $("cpOvStartBtn")?.addEventListener("click", () => {
      document.querySelector('[data-cp-tab="compare"]')?.click();
    });

    $("cpHelpBtn")?.addEventListener("click", () => $("cpHelpModal")?.showModal());
    $("cpHelpCloseTop")?.addEventListener("click", () => $("cpHelpModal")?.close());
    $("cpHelpOk")?.addEventListener("click", () => $("cpHelpModal")?.close());
    $("cpAlertClose")?.addEventListener("click", () => showAlert(""));

    wireDropzone("a");
    wireDropzone("b");

    $("cpRangeMode")?.addEventListener("change", (e) => {
      $("cpRangeInputs").hidden = e.target.value !== "range";
    });

    $("cpCompareBtn")?.addEventListener("click", runComparison);
    $("cpCancelProgBtn")?.addEventListener("click", () => state.abortCtrl?.abort());

    $("cpClearAllBtn")?.addEventListener("click", () => {
      removeFile("a");
      removeFile("b");
      state.changes = [];
      state.visualResults = [];
      $("cpResultsView").hidden = true;
      $("cpUploadView").hidden = false;
      toast("Cleared uploaded documents and results.");
    });

    $("cpNewCompBtn")?.addEventListener("click", () => {
      $("cpResultsView").hidden = true;
      $("cpUploadView").hidden = false;
      showAlert("");
    });

    // KPI & Filter Pill Clicks
    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filter = btn.dataset.filter;
        updateKpis();
        renderChangesList();
      });
    });

    $("cpChangeSearch")?.addEventListener("input", (e) => {
      state.search = e.target.value;
      renderChangesList();
    });

    // Prev / Next Change Navigation
    const stepChange = (dir) => {
      const filtered = getFilteredChanges();
      if (!filtered.length) return;
      const curIdx = filtered.findIndex((c) => c.id === state.selectedChangeId);
      const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + filtered.length) % filtered.length;
      selectChange(filtered[nextIdx].id, true);
    };
    $("cpPrevChangeBtn")?.addEventListener("click", () => stepChange(-1));
    $("cpNextChangeBtn")?.addEventListener("click", () => stepChange(1));

    // Synchronized Scrolling
    $("cpSyncScrollChk")?.addEventListener("change", (e) => { state.syncScroll = e.target.checked; });
    const scrollA = $("cpScrollA"), scrollB = $("cpScrollB");
    const syncPair = (src, dst) => {
      if (!state.syncScroll || state.isSyncingScroll) return;
      state.isSyncingScroll = true;
      const ratio = src.scrollHeight > src.clientHeight ? src.scrollTop / (src.scrollHeight - src.clientHeight) : 0;
      dst.scrollTop = ratio * Math.max(0, dst.scrollHeight - dst.clientHeight);
      requestAnimationFrame(() => { state.isSyncingScroll = false; });
    };
    scrollA?.addEventListener("scroll", () => syncPair(scrollA, scrollB), { passive: true });
    scrollB?.addEventListener("scroll", () => syncPair(scrollB, scrollA), { passive: true });

    // Visual Overlay Opacity Slider
    $("cpVisualOpacity")?.addEventListener("input", (e) => {
      state.visualOpacity = Number(e.target.value) / 100;
      document.querySelectorAll(".cp-visual-overlay").forEach((img) => { img.style.opacity = String(state.visualOpacity); });
    });

    // Viewer Zoom, Fit, Page Nav & Search
    const bindViewerControls = (side) => {
      const S = side.toUpperCase();
      $(`cpZoomIn${S}`)?.addEventListener("click", () => {
        if (side === "a") state.zoomA = Math.min(2.0, +(state.zoomA + 0.15).toFixed(2));
        else state.zoomB = Math.min(2.0, +(state.zoomB + 0.15).toFixed(2));
        rerenderSide(side);
      });
      $(`cpZoomOut${S}`)?.addEventListener("click", () => {
        if (side === "a") state.zoomA = Math.max(0.55, +(state.zoomA - 0.15).toFixed(2));
        else state.zoomB = Math.max(0.55, +(state.zoomB - 0.15).toFixed(2));
        rerenderSide(side);
      });
      $(`cpFitW${S}`)?.addEventListener("click", () => {
        if (side === "a") state.zoomA = 1.0; else state.zoomB = 1.0;
        rerenderSide(side);
      });
      $(`cpFitP${S}`)?.addEventListener("click", () => {
        if (side === "a") state.zoomA = 0.72; else state.zoomB = 0.72;
        rerenderSide(side);
      });
      $(`cpPrevP${S}`)?.addEventListener("click", () => {
        const cur = side === "a" ? state.curPageA : state.curPageB;
        if (cur > 1) scrollViewerTo(side, cur - 1, 0);
      });
      $(`cpNextP${S}`)?.addEventListener("click", () => {
        const cur = side === "a" ? state.curPageA : state.curPageB;
        const max = (side === "a" ? state.docA?.numPages : state.docB?.numPages) || 1;
        if (cur < max) scrollViewerTo(side, cur + 1, 0);
      });
      $(`cpSearch${S}`)?.addEventListener("input", (e) => searchInDocument(side, e.target.value));
    };
    bindViewerControls("a");
    bindViewerControls("b");

    // Mobile & Tablet Tabs
    document.querySelectorAll(".cp-mob-tabs [data-mob-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.mobTab;
        document.querySelectorAll(".cp-mob-tabs [data-mob-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        const ws = $("cpResultsWorkspace");
        if (ws) {
          ws.dataset.mobileTab = t;
          if (t === "a" || t === "b") ws.dataset.tabletDoc = t;
        }
      });
    });

    // Exports: PDF Report, Marked-up PDF Modal, CSV, Print
    $("cpExportReportBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const bytes = await Engine.ReportGenerator.buildReportPdf({
          fileNameA: state.docA.name,
          fileNameB: state.docB.name,
          changes: state.changes,
          visualResults: state.visualResults,
          ocrUsed: state.ocrUsed,
        });
        downloadBlob(new Blob([bytes], { type: "application/pdf" }), "opensign-comparison-report.pdf");
        toast("Downloaded PDF Comparison Report.");
      } catch (err) {
        toast(err?.message || "Could not generate PDF report.", "error");
      } finally {
        btn.disabled = false;
      }
    });

    $("cpExportMarkedBtn")?.addEventListener("click", () => $("cpMarkedModal")?.showModal());
    $("cpMarkedCloseTop")?.addEventListener("click", () => $("cpMarkedModal")?.close());
    $("cpMarkedCancel")?.addEventListener("click", () => $("cpMarkedModal")?.close());
    $("cpMarkedDownloadBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const mode = $("cpMarkedMode")?.value || "revised";
      try {
        const bytes = await Engine.ReportGenerator.buildMarkedPdf({
          bytesA: state.docA.bytes,
          bytesB: state.docB.bytes,
          changes: state.changes,
          mode,
        });
        downloadBlob(new Blob([bytes], { type: "application/pdf" }), `opensign-marked-${mode}.pdf`);
        $("cpMarkedModal")?.close();
        toast("Downloaded Marked-up PDF.");
      } catch (err) {
        toast(err?.message || "Marked PDF export failed (encrypted PDFs may restrict modification).", "error");
      } finally {
        btn.disabled = false;
      }
    });

    $("cpExportCsvBtn")?.addEventListener("click", () => {
      const csv = Engine.ReportGenerator.buildCsv(state.changes);
      downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "opensign-comparison-changes.csv");
      toast("Exported CSV report.");
    });

    $("cpPrintBtn")?.addEventListener("click", () => window.print());
  }

  init();
})();

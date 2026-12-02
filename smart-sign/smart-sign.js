(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});
  const { CoordinateMapper, DocumentAnalyzer, DetectionOverlay, ReviewPanel } = NS;
  if (CoordinateMapper) window.__openSignCoordMapper = CoordinateMapper;

  function initSmartSign() {
    const bridge = window.__openSignBridge;
    const btn = document.getElementById("smartSignBtn");
    if (!bridge || !btn || !DocumentAnalyzer || !DetectionOverlay || !ReviewPanel) return;

    const analyzer = new DocumentAnalyzer();
    let state = "idle", guidedCursor = -1, lastAnalysis = null, initialPredictions = [];
    const setBtnActive = (on) => btn.classList.toggle("ss-active", !!on);

    const panel = new ReviewPanel({
      onCancelAnalysis: () => { analyzer.cancel(); resetSmartSign(); bridge.toast("Smart Sign analysis cancelled."); },
      onConfirmAll: () => {
        const confirmed = overlay.getFields();
        if (!confirmed.length) return;
        if (NS.TrainingPipeline && lastAnalysis) {
          const fb = NS.TrainingPipeline.recordSessionFeedback({ docContext: lastAnalysis.docContext, pageDimensions: lastAnalysis.pageDimensions, initialPredictions, finalFields: confirmed });
          bridge.toast(fb.saved > 0 ? `Fields confirmed. Saved ${fb.saved} local calibration records.` : "Fields confirmed. Click each field to sign or fill it.");
        } else bridge.toast("Fields confirmed. Click each field to sign or fill it.");
        state = "guided"; guidedCursor = -1; overlay.setGuidedFields(confirmed); goToNextField();
      },
      onSelectFromList: (id) => overlay.select(id, { scroll: true }),
      onPromoteLowConfidence: (lowId) => {
        if (!lastAnalysis) return;
        const idx = lastAnalysis.lowConfidenceFields.findIndex((f) => f.id === lowId);
        if (idx === -1) return;
        const [item] = lastAnalysis.lowConfidenceFields.splice(idx, 1);
        panel.setAnalysisMeta({ lowConfidenceFields: lastAnalysis.lowConfidenceFields });
        overlay.addPromotedField(item);
        bridge.toast(`Added low-confidence ${item.type} field on page ${item.page + 1}.`);
      },
      onExportTrainingData: () => {
        if (!NS.TrainingPipeline) return;
        const ds = NS.TrainingPipeline.loadDataset();
        const u = URL.createObjectURL(new Blob([JSON.stringify(ds, null, 2)], { type: "application/json" }));
        const a = document.createElement("a"); a.href = u; a.download = "opensign-smart-sign-training-dataset.json";
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000);
        bridge.toast(`Exported ${ds.length} training records.`);
      },
      onRemoveSelected: () => { const sel = overlay.getSelectedId(); if (sel) overlay.removeField(sel); },
      onStartAddField: (type) => { overlay.setAddingType(type); panel.renderReview(overlay.getFields(), overlay.getSelectedId(), type); if (type) bridge.toast(`Click anywhere on a page to place a ${type} field.`); },
      onCancelReview: () => resetSmartSign(),
      onNextField: () => goToNextField(),
      onApproveDetails: (info) => {
        let filledCount = 0;
        for (const f of overlay.getFields().filter((x) => x.status !== "completed")) {
          const val = f.type === "name" ? info.name : f.type === "initials" ? info.initials : f.type === "date" ? info.date : f.type === "designation" ? info.designation : f.type === "company" ? info.company : f.type === "email" ? info.email : "";
          if (val) { placeTextSlot(f, val, false); filledCount++; }
        }
        if (filledCount > 0) bridge.toast(`Filled ${filledCount} approved ${filledCount === 1 ? "field" : "fields"}.`);
        panel.renderGuided(overlay.getFields(), overlay.getSelectedId());
      },
      onExitGuided: () => resetSmartSign(),
    });

    const overlay = new DetectionOverlay({
      getPageEls: () => bridge.getPageEls(),
      goToPage: (p) => bridge.goToPage(p),
      onChange: (fields) => { if (state === "review") panel.renderReview(fields, overlay.getSelectedId(), overlay.addingType); else if (state === "guided") panel.renderGuided(fields, overlay.getSelectedId()); },
      onSelect: (id) => { if (state === "review") panel.renderReview(overlay.getFields(), id, overlay.addingType); else if (state === "guided") panel.renderGuided(overlay.getFields(), id); },
      onSlotActivate: (field) => activateGuidedSlot(field),
    });

    function resetSmartSign() { analyzer.cancel(); overlay.clear(); panel.hide(); state = "idle"; guidedCursor = -1; lastAnalysis = null; initialPredictions = []; setBtnActive(false); }
    function placeTextSlot(field, initialText, focusText) {
      const wrap = bridge.getPageEls()[field.page]; if (!wrap) return;
      const dom = CoordinateMapper.normalizedToDom(field, wrap);
      bridge.placeFieldItem({ page: field.page, kind: field.type === "date" ? "date" : "text", x: dom.x, y: dom.y, w: dom.w, h: dom.h, text: initialText, focusText });
      overlay.markCompleted(field.id);
    }

    function activateGuidedSlot(field) {
      const wrap = bridge.getPageEls()[field.page]; if (!wrap) return;
      const dom = CoordinateMapper.normalizedToDom(field, wrap);
      if (field.type === "signature") {
        if (!bridge.getSignatureDataUrl()) { bridge.openSignatureModal(() => { overlay.select(field.id, { scroll: true }); bridge.toast("Signature saved. Click the highlighted signature field to apply it."); }); return; }
        bridge.placeFieldItem({ page: field.page, kind: "sig", x: dom.x, y: dom.y, w: dom.w, h: dom.h });
        overlay.markCompleted(field.id); panel.renderGuided(overlay.getFields(), null); return;
      }
      const info = panel.getApprovedInfo();
      const val = info.approved ? (field.type === "name" ? info.name : field.type === "initials" ? info.initials : field.type === "date" ? info.date : field.type === "designation" ? info.designation : field.type === "company" ? info.company : field.type === "email" ? info.email : "") : "";
      placeTextSlot(field, val, !val);
    }

    function goToNextField() {
      const remaining = overlay.getFields().filter((f) => f.status !== "completed");
      if (!remaining.length) { panel.renderGuided(overlay.getFields(), null); bridge.toast("All confirmed fields are complete. Click Download when ready."); return; }
      guidedCursor = (guidedCursor + 1) % remaining.length;
      const target = remaining[guidedCursor];
      overlay.select(target.id, { scroll: true }); panel.renderGuided(overlay.getFields(), target.id);
    }

    async function startSmartSign() {
      const pdfBytes = bridge.getPdfBytes();
      if (!pdfBytes || state === "analyzing") return;
      if (state === "review" || state === "guided") { resetSmartSign(); return; }
      bridge.clearSelection(); state = "analyzing"; setBtnActive(true); panel.showProgress("Reading full document...", 0.05);

      try {
        const result = await analyzer.analyze(pdfBytes, { onProgress: ({ message, progress }) => { if (state === "analyzing") panel.showProgress(message, progress); } });
        if (state !== "analyzing") return;
        if (result.hadOcrErrors) bridge.toast("Local OCR could not read one or more scanned pages. You can still place fields manually.", "error");
        lastAnalysis = result; initialPredictions = result.fields.map((f) => ({ ...f }));
        panel.setAnalysisMeta({ docTypeLabel: result.docContext?.docTypeLabel || "", totalPages: result.totalPages, lowConfidenceFields: result.lowConfidenceFields || [] });
        if (!result.fields.length && !(result.lowConfidenceFields || []).length) { resetSmartSign(); bridge.toast("No signing fields detected across all pages. Place fields manually using the toolbar."); return; }
        state = "review"; overlay.setReviewFields(result.fields);
        if (result.fields.length) overlay.select(result.fields[0].id, { scroll: true });
        else { panel.lowConfOpen = true; panel.renderReview([], null, null); bridge.toast("Only low-confidence candidates found. Review them before placing."); }
      } catch (err) {
        if (err?.name === "AbortError") return;
        resetSmartSign(); bridge.toast(err?.message || "Smart Sign could not analyse this PDF. Please sign manually.", "error");
      }
    }

    btn.addEventListener("click", startSmartSign);
    window.addEventListener("opensign:document-closed", resetSmartSign);
    window.addEventListener("opensign:document-loaded", resetSmartSign);
    document.addEventListener("keydown", (e) => {
      if (state !== "review" || document.querySelector("dialog[open]")) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") { if (overlay.addingType) { overlay.setAddingType(null); panel.renderReview(overlay.getFields(), overlay.getSelectedId(), null); } else overlay.select(null); }
      else if ((e.key === "Delete" || e.key === "Backspace") && overlay.getSelectedId()) { e.preventDefault(); overlay.removeField(overlay.getSelectedId()); }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSmartSign, { once: true });
  else initSmartSign();
})(typeof self !== "undefined" ? self : window);

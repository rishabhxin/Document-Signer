(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const TYPE_LABELS = { signature: "Signature", initials: "Initials", date: "Date", name: "Full Name", designation: "Designation", company: "Company", email: "Email", witness: "Witness" };

  class ReviewPanel {
    constructor(callbacks) {
      this.cb = callbacks;
      this.root = document.createElement("div"); this.root.id = "smartSignUi"; document.body.appendChild(this.root);
      this.mode = "hidden"; this.listOpen = false; this.addMenuOpen = false; this.lowConfOpen = false; this.trainOpen = false; this.fillOpen = false;
      this.meta = { docTypeLabel: "", totalPages: 1, lowConfidenceFields: [] };
      this.approvedInfo = { name: "", initials: "", date: new Date().toLocaleDateString("en-GB"), designation: "", company: "", email: "", approved: false };
    }
    setAnalysisMeta(meta) { this.meta = { ...this.meta, ...(meta || {}) }; }
    hide() { this.mode = "hidden"; this.listOpen = false; this.addMenuOpen = false; this.lowConfOpen = false; this.trainOpen = false; this.fillOpen = false; this.root.innerHTML = ""; }

    showProgress(message, progress = 0.1) {
      if (this.mode !== "progress") {
        this.mode = "progress";
        this.root.innerHTML = `
          <div class="ss-progress" role="status" aria-live="polite">
            <span class="ss-spinner" aria-hidden="true"></span>
            <div class="ss-progress-copy"><span class="ss-progress-msg" id="ssProgMsg"></span><div class="ss-progress-bar"><div class="ss-progress-fill" id="ssProgFill"></div></div></div>
            <button type="button" class="ss-btn ghost" id="ssCancelProg">Cancel</button>
          </div>`;
        this.root.querySelector("#ssCancelProg").onclick = () => this.cb.onCancelAnalysis?.();
      }
      const msgEl = this.root.querySelector("#ssProgMsg"), fillEl = this.root.querySelector("#ssProgFill");
      if (msgEl && message) msgEl.textContent = message;
      if (fillEl) fillEl.style.width = `${Math.max(4, Math.min(100, Math.round(progress * 100)))}%`;
    }

    renderReview(fields, selectedId, addingType) {
      this.mode = "review";
      const counts = { total: fields.length, signature: 0, review: 0, unassigned: 0 };
      const pagesCovered = new Set();
      for (const f of fields) {
        if (f.type === "signature") counts.signature++;
        if (f.confidence < 85) counts.review++;
        if (f.needsSignerAssignment || f.signer === "Unassigned") counts.unassigned++;
        pagesCovered.add(f.page + 1);
      }
      const lowList = this.meta.lowConfidenceFields || [];

      this.root.innerHTML = `
        <div class="ss-bar" role="region" aria-label="Smart Sign review">
          <div class="ss-summary">
            <span class="ss-summary-title">${counts.total} detected</span>
            ${this.meta.docTypeLabel ? `<span class="ss-chip">${this.escapeAttr(this.meta.docTypeLabel)}</span>` : ""}
            <span class="ss-chip">Sig: ${counts.signature}</span>
            <span class="ss-chip">Pages: ${pagesCovered.size}/${this.meta.totalPages || 1}</span>
            ${counts.unassigned > 0 ? `<span class="ss-chip is-warn">${counts.unassigned} assign signer</span>` : ""}
            ${counts.review > 0 ? `<span class="ss-chip is-warn">${counts.review} review</span>` : ""}
          </div>
          <div class="ss-actions">
            <button type="button" class="ss-btn primary" id="ssConfirmAll" ${counts.total === 0 ? "disabled" : ""}>Confirm All</button>
            <button type="button" class="ss-btn ${this.listOpen ? "active" : ""}" id="ssToggleList">Fields (${counts.total})</button>
            ${lowList.length ? `<button type="button" class="ss-btn ${this.lowConfOpen ? "active" : ""}" id="ssToggleLow">Low Conf (${lowList.length})</button>` : ""}
            <button type="button" class="ss-btn danger" id="ssRemoveSel" ${selectedId ? "" : "disabled"}>Remove</button>
            <button type="button" class="ss-btn ${this.addMenuOpen || addingType ? "active" : ""}" id="ssAddMissing">${addingType ? `Click page (${TYPE_LABELS[addingType]})` : "+ Field"}</button>
            <button type="button" class="ss-btn ${this.trainOpen ? "active" : ""}" id="ssToggleTrain">Training</button>
            <button type="button" class="ss-btn ghost" id="ssCancelReview">Cancel</button>
          </div>
        </div>`;

      if (this.listOpen) {
        const pop = document.createElement("div"); pop.className = "ss-popover";
        const ul = document.createElement("ul"); ul.className = "ss-list";
        if (!fields.length) ul.innerHTML = `<li class="ss-list-item"><span>No fields detected. Click "+ Field" to add manually.</span></li>`;
        else {
          for (const f of fields) {
            const li = document.createElement("li"); li.className = `ss-list-item ${f.id === selectedId ? "selected" : ""}`;
            const lvl = f.confidence >= 85 ? "high" : "medium";
            const signerTxt = f.needsSignerAssignment || f.signer === "Unassigned" ? "Assign Signer" : f.signer;
            const meta = document.createElement("div"); meta.className = "ss-list-meta";
            const typeSpan = document.createElement("span"); typeSpan.className = "ss-list-type"; typeSpan.textContent = `${TYPE_LABELS[f.type] || f.type} · ${signerTxt}`;
            const subSpan = document.createElement("span"); subSpan.className = "ss-list-sub"; subSpan.textContent = `Page ${f.page + 1}${f.reason ? ` — ${f.reason}` : ""}`;
            meta.append(typeSpan, subSpan);
            const pill = document.createElement("span"); pill.className = `ss-conf-pill ${lvl}`; pill.textContent = `${f.confidence}%`;
            li.append(meta, pill); li.onclick = () => this.cb.onSelectFromList?.(f.id); ul.appendChild(li);
          }
        }
        pop.appendChild(ul); this.root.appendChild(pop);
      }

      if (this.lowConfOpen && lowList.length) {
        const pop = document.createElement("div"); pop.className = "ss-popover";
        const ul = document.createElement("ul"); ul.className = "ss-list";
        for (const lf of lowList) {
          const li = document.createElement("li"); li.className = "ss-list-item";
          li.innerHTML = `<div class="ss-list-meta"><span class="ss-list-type">${this.escapeAttr(TYPE_LABELS[lf.type] || lf.type)} (Page ${lf.page + 1})</span><span class="ss-list-sub">${this.escapeAttr(lf.reason || "Low-confidence candidate")} · ${lf.confidence}%</span></div><button type="button" class="ss-btn" data-promote="${this.escapeAttr(lf.id)}">+ Add</button>`;
          li.querySelector("[data-promote]").onclick = (e) => { e.stopPropagation(); this.cb.onPromoteLowConfidence?.(lf.id); };
          ul.appendChild(li);
        }
        pop.appendChild(ul); this.root.appendChild(pop);
      }

      if (this.addMenuOpen) {
        const pop = document.createElement("div"); pop.className = "ss-popover";
        pop.innerHTML = `<div class="ss-actions" style="justify-content:center;padding:4px">${Object.entries(TYPE_LABELS).map(([k, lbl]) => `<button type="button" class="ss-btn" data-add-type="${k}">+ ${lbl}</button>`).join("")}</div>`;
        pop.querySelectorAll("[data-add-type]").forEach((btn) => { btn.onclick = () => { this.addMenuOpen = false; this.cb.onStartAddField?.(btn.dataset.addType); }; });
        this.root.appendChild(pop);
      }

      if (this.trainOpen && NS.TrainingPipeline) {
        const consent = NS.TrainingPipeline.hasConsent(), totalRecs = NS.TrainingPipeline.loadDataset().length;
        const pop = document.createElement("div"); pop.className = "ss-popover";
        pop.innerHTML = `
          <div class="ss-fill-form" style="gap:10px">
            <label style="flex-direction:row;align-items:center;gap:8px;cursor:pointer"><input type="checkbox" id="ssTrainConsentChk" ${consent ? "checked" : ""} /><span>Opt-in: Save my field corrections locally in this browser to calibrate Smart Sign accuracy</span></label>
            <span class="ss-list-sub">Private documents are never uploaded or stored without your consent. Saved local examples: <strong>${totalRecs}</strong></span>
            <div class="ss-actions" style="justify-content:flex-end">
              <button type="button" class="ss-btn" id="ssExportTrainBtn" ${totalRecs ? "" : "disabled"}>Export Dataset JSON</button>
              <button type="button" class="ss-btn danger" id="ssClearTrainBtn" ${totalRecs ? "" : "disabled"}>Clear Data</button>
            </div>
          </div>`;
        pop.querySelector("#ssTrainConsentChk").onchange = (e) => { NS.TrainingPipeline.setConsent(e.target.checked); this.renderReview(fields, selectedId, addingType); };
        pop.querySelector("#ssExportTrainBtn").onclick = () => this.cb.onExportTrainingData?.();
        pop.querySelector("#ssClearTrainBtn").onclick = () => { NS.TrainingPipeline.clearDataset(); this.renderReview(fields, selectedId, addingType); };
        this.root.appendChild(pop);
      }

      this.root.querySelector("#ssConfirmAll").onclick = () => this.cb.onConfirmAll?.();
      this.root.querySelector("#ssToggleList").onclick = () => { this.addMenuOpen = false; this.lowConfOpen = false; this.trainOpen = false; this.listOpen = !this.listOpen; this.renderReview(fields, selectedId, addingType); };
      const lowBtn = this.root.querySelector("#ssToggleLow");
      if (lowBtn) lowBtn.onclick = () => { this.addMenuOpen = false; this.listOpen = false; this.trainOpen = false; this.lowConfOpen = !this.lowConfOpen; this.renderReview(fields, selectedId, addingType); };
      this.root.querySelector("#ssRemoveSel").onclick = () => this.cb.onRemoveSelected?.();
      this.root.querySelector("#ssAddMissing").onclick = () => { if (addingType) { this.cb.onStartAddField?.(null); return; } this.listOpen = false; this.lowConfOpen = false; this.trainOpen = false; this.addMenuOpen = !this.addMenuOpen; this.renderReview(fields, selectedId, addingType); };
      this.root.querySelector("#ssToggleTrain").onclick = () => { this.listOpen = false; this.lowConfOpen = false; this.addMenuOpen = false; this.trainOpen = !this.trainOpen; this.renderReview(fields, selectedId, addingType); };
      this.root.querySelector("#ssCancelReview").onclick = () => this.cb.onCancelReview?.();
    }

    renderGuided(fields, activeId) {
      this.mode = "guided";
      const remaining = fields.filter((f) => f.status !== "completed");
      const completed = fields.length - remaining.length;
      const active = remaining.find((f) => f.id === activeId) || remaining[0] || null;
      const hasTextFields = remaining.some((f) => f.type !== "signature");

      this.root.innerHTML = `
        <div class="ss-bar" role="region" aria-label="Smart Sign guided signing">
          <div class="ss-summary">
            <span class="ss-summary-title">${completed} / ${fields.length} completed</span>
            ${active ? `<span class="ss-chip">Next: ${TYPE_LABELS[active.type] || active.type} · Page ${active.page + 1}</span>` : `<span class="ss-chip">All fields completed</span>`}
          </div>
          <div class="ss-actions">
            ${remaining.length > 0 ? `<button type="button" class="ss-btn primary" id="ssNextField">Next Field →</button>` : ""}
            ${hasTextFields ? `<button type="button" class="ss-btn ${this.fillOpen ? "active" : ""}" id="ssFillDetails">Your Details</button>` : ""}
            <button type="button" class="ss-btn ghost" id="ssDoneGuided">${remaining.length ? "Exit Guide" : "Done"}</button>
          </div>
        </div>`;

      if (this.fillOpen && hasTextFields) {
        const pop = document.createElement("div"); pop.className = "ss-popover";
        pop.innerHTML = `
          <form class="ss-fill-form" id="ssFillForm">
            <label>Full Name<input type="text" name="name" value="${this.escapeAttr(this.approvedInfo.name)}" placeholder="e.g. Aarav Sharma" /></label>
            <label>Initials<input type="text" name="initials" value="${this.escapeAttr(this.approvedInfo.initials)}" placeholder="e.g. AS" maxlength="6" /></label>
            <label>Date<input type="text" name="date" value="${this.escapeAttr(this.approvedInfo.date)}" placeholder="DD/MM/YYYY" /></label>
            <label>Designation<input type="text" name="designation" value="${this.escapeAttr(this.approvedInfo.designation)}" placeholder="e.g. Director" /></label>
            <label>Company Name<input type="text" name="company" value="${this.escapeAttr(this.approvedInfo.company)}" placeholder="e.g. Acme Pvt. Ltd." /></label>
            <label>Email<input type="email" name="email" value="${this.escapeAttr(this.approvedInfo.email)}" placeholder="name@company.com" /></label>
            <div class="ss-actions" style="justify-content:flex-end">
              <button type="button" class="ss-btn ghost" id="ssCloseFill">Cancel</button>
              <button type="submit" class="ss-btn primary">Approve &amp; Fill Fields</button>
            </div>
          </form>`;
        this.root.appendChild(pop);
        pop.querySelector("#ssCloseFill").onclick = () => { this.fillOpen = false; this.renderGuided(fields, activeId); };
        pop.querySelector("#ssFillForm").onsubmit = (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          this.approvedInfo = { name: String(fd.get("name") || "").trim(), initials: String(fd.get("initials") || "").trim(), date: String(fd.get("date") || "").trim(), designation: String(fd.get("designation") || "").trim(), company: String(fd.get("company") || "").trim(), email: String(fd.get("email") || "").trim(), approved: true };
          this.fillOpen = false;
          this.cb.onApproveDetails?.(this.approvedInfo);
        };
      }

      const nextBtn = this.root.querySelector("#ssNextField"); if (nextBtn) nextBtn.onclick = () => this.cb.onNextField?.();
      const fillBtn = this.root.querySelector("#ssFillDetails"); if (fillBtn) fillBtn.onclick = () => { this.fillOpen = !this.fillOpen; this.renderGuided(fields, activeId); };
      this.root.querySelector("#ssDoneGuided").onclick = () => this.cb.onExitGuided?.();
    }

    getApprovedInfo() { return this.approvedInfo; }
    escapeAttr(s) { return String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  }

  NS.ReviewPanel = ReviewPanel;
})(typeof self !== "undefined" ? self : window);

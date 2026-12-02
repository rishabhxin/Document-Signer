(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const TYPE_LABELS = { signature: "Signature", initials: "Initials", date: "Date", name: "Full Name", designation: "Designation", company: "Company", email: "Email", witness: "Witness" };
  const SIGNER_OPTIONS = ["Unassigned", "Employer", "Employee", "Client", "Vendor", "Witness", "Company Representative", "First Party", "Second Party", "Party A", "Party B", "Landlord", "Tenant", "Buyer", "Seller", "Applicant"];
  const DEFAULT_ADD_SIZES = {
    signature: { width: 0.27, height: 0.044 }, initials: { width: 0.09, height: 0.028 },
    date: { width: 0.16, height: 0.026 }, name: { width: 0.24, height: 0.026 },
    designation: { width: 0.22, height: 0.026 }, company: { width: 0.24, height: 0.026 },
    email: { width: 0.24, height: 0.026 }, witness: { width: 0.24, height: 0.026 },
  };
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

  class DetectionOverlay {
    constructor({ getPageEls, goToPage, onChange, onSelect, onSlotActivate }) {
      this.getPageEls = getPageEls; this.goToPage = goToPage; this.onChange = onChange; this.onSelect = onSelect; this.onSlotActivate = onSlotActivate;
      this.mode = "idle"; this.fields = []; this.selectedId = null; this.addingType = null; this.nodes = new Map(); this.pageClickHandlers = new Map();
      this.onResize = () => this.repositionAll();
      window.addEventListener("resize", this.onResize, { passive: true });
    }
    clear() { this.setAddingType(null); this.nodes.forEach((el) => el.remove()); this.nodes.clear(); this.fields = []; this.selectedId = null; this.mode = "idle"; }
    getFields() { return this.fields; }
    getSelectedId() { return this.selectedId; }
    setReviewFields(fields) { this.clear(); this.mode = "review"; this.fields = fields.map((f) => ({ ...f })); for (const f of this.fields) this.mountReviewNode(f); this.onChange?.(this.fields); }
    addPromotedField(field) { if (this.mode !== "review") return; const promoted = { ...field, status: "suggested" }; this.fields.push(promoted); this.mountReviewNode(promoted); this.select(promoted.id, { scroll: true }); this.onChange?.(this.fields); }
    setGuidedFields(confirmedFields) { this.clear(); this.mode = "guided"; this.fields = confirmedFields.map((f) => ({ ...f, status: "confirmed" })); for (const f of this.fields) this.mountGuidedSlot(f); this.onChange?.(this.fields); }

    select(id, { scroll = false } = {}) {
      this.selectedId = id;
      this.nodes.forEach((el, k) => { el.classList.toggle("selected", k === id); el.classList.toggle("active-focus", k === id); });
      if (scroll && id) {
        const f = this.fields.find((x) => x.id === id), el = this.nodes.get(id);
        if (f) this.goToPage?.(f.page);
        if (el) requestAnimationFrame(() => { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus?.({ preventScroll: true }); });
      }
      this.onSelect?.(id);
    }

    removeField(id) {
      const idx = this.fields.findIndex((f) => f.id === id);
      if (idx === -1) return;
      this.fields.splice(idx, 1);
      const el = this.nodes.get(id);
      if (el) { el.remove(); this.nodes.delete(id); }
      if (this.selectedId === id) this.select(null);
      this.onChange?.(this.fields);
    }

    markCompleted(id) {
      const f = this.fields.find((x) => x.id === id);
      if (!f) return;
      f.status = "completed";
      this.nodes.get(id)?.classList.add("completed");
      this.onChange?.(this.fields);
    }

    setAddingType(type) {
      const CoordinateMapper = NS.CoordinateMapper;
      this.addingType = type;
      const pages = this.getPageEls();
      this.pageClickHandlers.forEach((fn, wrap) => { wrap.removeEventListener("click", fn, true); wrap.classList.remove("ss-adding"); });
      this.pageClickHandlers.clear();
      if (!type || this.mode !== "review") return;

      for (const wrap of pages) {
        wrap.classList.add("ss-adding");
        const handler = (ev) => {
          if (ev.target.closest(".ss-field")) return;
          ev.preventDefault(); ev.stopPropagation();
          const rect = wrap.getBoundingClientRect();
          const def = DEFAULT_ADD_SIZES[type] || DEFAULT_ADD_SIZES.signature;
          const wPx = def.width * wrap.clientWidth, hPx = def.height * wrap.clientHeight;
          const norm = CoordinateMapper.domToNormalized({ x: ev.clientX - rect.left - wPx / 2, y: ev.clientY - rect.top - hPx / 2, w: wPx, h: hPx }, wrap);
          const newField = {
            id: `ss-manual-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, type, page: +wrap.dataset.page, pageNumber: +wrap.dataset.page + 1,
            x: Number(norm.x.toFixed(4)), y: Number(norm.y.toFixed(4)), width: Number(norm.width.toFixed(4)), height: Number(norm.height.toFixed(4)),
            confidence: 100, confidenceTier: "very-high", signer: "Unassigned", needsSignerAssignment: true, reason: "Manually placed by user", status: "suggested",
          };
          this.fields.push(newField); this.mountReviewNode(newField); this.setAddingType(null); this.select(newField.id); this.onChange?.(this.fields);
        };
        wrap.addEventListener("click", handler, true);
        this.pageClickHandlers.set(wrap, handler);
      }
    }

    repositionAll() {
      const pages = this.getPageEls();
      for (const f of this.fields) { const el = this.nodes.get(f.id), wrap = pages[f.page]; if (el && wrap) this.applyBoxPosition(el, f, wrap); }
    }

    applyBoxPosition(el, field, wrap) {
      const dom = NS.CoordinateMapper.normalizedToDom(field, wrap);
      el.style.left = dom.x + "px"; el.style.top = dom.y + "px"; el.style.width = dom.w + "px"; el.style.height = dom.h + "px";
    }

    mountReviewNode(field) {
      const CoordinateMapper = NS.CoordinateMapper;
      const wrap = this.getPageEls()[field.page];
      if (!wrap) return;

      const el = document.createElement("div");
      el.className = `ss-field conf-${field.confidence >= 85 ? "high" : "medium"}`;
      el.tabIndex = 0; el.dataset.fieldId = field.id; el.title = field.reason || ""; el.setAttribute("role", "group");

      const tag = document.createElement("span"); tag.className = "ss-field-tag";
      const tagMain = document.createElement("span"), tagConf = document.createElement("span"); tagConf.className = "ss-field-tag-conf";
      tag.append(tagMain, tagConf);

      const updateTag = () => {
        const typeLabel = TYPE_LABELS[field.type] || field.type;
        const tierTxt = field.confidence >= 95 ? "Very High" : field.confidence >= 85 ? "High" : "Review";
        const signerText = field.needsSignerAssignment || field.signer === "Unassigned" ? " · Assign Signer" : ` · ${field.signer}`;
        tagMain.textContent = `${typeLabel}${signerText}`;
        tagConf.textContent = `P${field.page + 1} · ${field.confidence}% (${tierTxt})`;
      };
      updateTag();

      const controls = document.createElement("div"); controls.className = "ss-field-controls";
      const selectEl = document.createElement("select"); selectEl.className = "ss-type-select"; selectEl.setAttribute("aria-label", "Change field type");
      for (const [val, label] of Object.entries(TYPE_LABELS)) {
        const opt = document.createElement("option"); opt.value = val; opt.textContent = label;
        if (val === field.type) opt.selected = true;
        selectEl.appendChild(opt);
      }
      selectEl.addEventListener("pointerdown", (e) => e.stopPropagation());
      selectEl.addEventListener("change", () => { field.type = selectEl.value; updateTag(); this.onChange?.(this.fields); });

      const signerSel = document.createElement("select"); signerSel.className = "ss-type-select"; signerSel.setAttribute("aria-label", "Assign recipient");
      const opts = SIGNER_OPTIONS.includes(field.signer) ? SIGNER_OPTIONS : [field.signer, ...SIGNER_OPTIONS];
      for (const sName of opts) {
        const opt = document.createElement("option"); opt.value = sName; opt.textContent = sName === "Unassigned" ? "Assign Signer..." : sName;
        if (sName === field.signer) opt.selected = true;
        signerSel.appendChild(opt);
      }
      signerSel.addEventListener("pointerdown", (e) => e.stopPropagation());
      signerSel.addEventListener("change", () => { field.signer = signerSel.value; field.needsSignerAssignment = signerSel.value === "Unassigned"; updateTag(); this.onChange?.(this.fields); });

      const delBtn = document.createElement("button"); delBtn.type = "button"; delBtn.className = "ss-field-del"; delBtn.textContent = "×";
      delBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
      delBtn.addEventListener("click", (e) => { e.stopPropagation(); this.removeField(field.id); });

      controls.append(selectEl, signerSel, delBtn);
      const rz = document.createElement("div"); rz.className = "ss-field-rz"; rz.setAttribute("aria-hidden", "true");
      el.append(tag, controls, rz); wrap.appendChild(el); this.nodes.set(field.id, el); this.applyBoxPosition(el, field, wrap);

      const startDrag = (e, mode) => {
        if (e.button !== undefined && e.button > 0) return;
        e.preventDefault(); e.stopPropagation(); this.select(field.id);
        const startX = e.clientX, startY = e.clientY, orig = CoordinateMapper.normalizedToDom(field, wrap), pw = wrap.clientWidth, ph = wrap.clientHeight;
        const onMove = (ev) => {
          const next = { ...orig };
          if (mode === "move") { next.x = clamp(orig.x + ev.clientX - startX, 0, pw - orig.w); next.y = clamp(orig.y + ev.clientY - startY, 0, ph - orig.h); }
          else { next.w = clamp(orig.w + ev.clientX - startX, 36, pw - orig.x); next.h = clamp(orig.h + ev.clientY - startY, 18, ph - orig.y); }
          const norm = CoordinateMapper.domToNormalized(next, wrap);
          field.x = Number(norm.x.toFixed(4)); field.y = Number(norm.y.toFixed(4)); field.width = Number(norm.width.toFixed(4)); field.height = Number(norm.height.toFixed(4));
          this.applyBoxPosition(el, field, wrap);
        };
        const onUp = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp); };
        window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
      };

      el.addEventListener("pointerdown", (e) => { if (!e.target.closest(".ss-field-controls") && !e.target.closest(".ss-field-rz")) startDrag(e, "move"); });
      rz.addEventListener("pointerdown", (e) => startDrag(e, "resize"));
      el.addEventListener("focus", () => this.select(field.id));
    }

    mountGuidedSlot(field) {
      const wrap = this.getPageEls()[field.page];
      if (!wrap) return;
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "ss-slot"; btn.dataset.fieldId = field.id;
      const typeLabel = TYPE_LABELS[field.type] || field.type;
      const signerTag = field.signer && field.signer !== "Unassigned" ? ` (${field.signer})` : "";
      btn.textContent = `${field.type === "signature" ? "Click to sign" : `Add ${typeLabel.toLowerCase()}`}${signerTag}`;
      btn.title = `${typeLabel} · Page ${field.page + 1}`;
      btn.addEventListener("click", (e) => { e.stopPropagation(); this.select(field.id); this.onSlotActivate?.(field); });
      wrap.appendChild(btn); this.nodes.set(field.id, btn); this.applyBoxPosition(btn, field, wrap);
    }
  }

  NS.DetectionOverlay = DetectionOverlay;
})(typeof self !== "undefined" ? self : window);

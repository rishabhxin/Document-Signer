(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const WA = window.OpenSignWhatsApp;
  if (!WA) return;

  const REC_COLORS = ["#1A9F4D", "#8176D9", "#056CB8", "#D97706", "#C85A64", "#0F766E"];
  const FIELD_LABELS = {
    signature: "Signature",
    name: "Full Name",
    date: "Date",
    initials: "Initials",
    text: "Text",
  };
  const DEFAULT_SIZES = {
    signature: { w: 0.25, h: 0.055 },
    name: { w: 0.22, h: 0.032 },
    date: { w: 0.16, h: 0.032 },
    initials: { w: 0.09, h: 0.036 },
    text: { w: 0.22, h: 0.032 },
  };

  let nextRecSeq = 1;
  let nextFieldSeq = 1;

  const state = {
    recipients: [],
    assignedFields: [],
    assignMode: false,
    armedFieldType: "signature",
    activeRecipientId: null,
  };

  const fieldNodes = new Map();
  const pageHandlers = new Map();

  function bridge() {
    return window.__openSignBridge;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function makeDefaultRecipient(order = 1) {
    const id = `rec_${nextRecSeq++}`;
    return {
      recipientId: id,
      name: "",
      countryCode: "+91",
      phone: "",
      order,
      color: REC_COLORS[(order - 1) % REC_COLORS.length],
    };
  }

  function ensureAtLeastOneRecipient() {
    if (!state.recipients.length) {
      state.recipients.push(makeDefaultRecipient(1));
    }
    if (!state.activeRecipientId || !state.recipients.some((r) => r.recipientId === state.activeRecipientId)) {
      state.activeRecipientId = state.recipients[0].recipientId;
    }
  }

  /* =========================================================================
     1. ON-CANVAS RECIPIENT FIELD ASSIGNMENT OVERLAY
     ========================================================================= */
  function clearFieldOverlays() {
    fieldNodes.forEach((el) => el.remove());
    fieldNodes.clear();
  }

  function detachPageClickHandlers() {
    pageHandlers.forEach((fn, wrap) => {
      wrap.removeEventListener("click", fn, true);
      wrap.style.cursor = "";
    });
    pageHandlers.clear();
  }

  function setAssignMode(on) {
    state.assignMode = !!on;
    const bar = $("waAssignBar");
    if (bar) bar.hidden = !state.assignMode;

    detachPageClickHandlers();
    if (!state.assignMode) return;

    ensureAtLeastOneRecipient();
    renderAssignBarSelect();

    const pages = bridge()?.getPageEls?.() || [];
    for (const wrap of pages) {
      wrap.style.cursor = "crosshair";
      const handler = (ev) => {
        if (ev.target.closest(".wa-assigned-field")) return;
        ev.preventDefault();
        ev.stopPropagation();

        const rect = wrap.getBoundingClientRect();
        const def = DEFAULT_SIZES[state.armedFieldType] || DEFAULT_SIZES.signature;
        const pw = wrap.clientWidth || 1;
        const ph = wrap.clientHeight || 1;
        const nx = Math.max(0.01, Math.min(0.99 - def.w, (ev.clientX - rect.left) / pw - def.w / 2));
        const ny = Math.max(0.01, Math.min(0.99 - def.h, (ev.clientY - rect.top) / ph - def.h / 2));

        const f = {
          id: `waf_${nextFieldSeq++}`,
          recipientId: state.activeRecipientId,
          type: state.armedFieldType,
          page: +wrap.dataset.page || 0,
          x: Number(nx.toFixed(4)),
          y: Number(ny.toFixed(4)),
          width: def.w,
          height: def.h,
          required: true,
        };
        state.assignedFields.push(f);
        mountAssignedField(f);
        updateAssignCountUI();
      };
      wrap.addEventListener("click", handler, true);
      pageHandlers.set(wrap, handler);
    }
  }

  function mountAssignedField(field) {
    const pages = bridge()?.getPageEls?.() || [];
    const wrap = pages[field.page];
    if (!wrap) return;

    const rec = state.recipients.find((r) => r.recipientId === field.recipientId) || state.recipients[0];
    const col = rec?.color || "#1A9F4D";
    const recLabel = rec?.name?.trim() || `Signer ${rec?.order || 1}`;

    const el = document.createElement("div");
    el.className = "wa-assigned-field";
    el.style.setProperty("--wa-field-col", col);
    el.dataset.waFieldId = field.id;

    const applyPos = () => {
      const pw = wrap.clientWidth || 1;
      const ph = wrap.clientHeight || 1;
      el.style.left = `${field.x * pw}px`;
      el.style.top = `${field.y * ph}px`;
      el.style.width = `${field.width * pw}px`;
      el.style.height = `${field.height * ph}px`;
    };

    const tag = document.createElement("span");
    tag.className = "wa-assigned-tag";
    tag.textContent = `${recLabel} · ${FIELD_LABELS[field.type] || field.type}`;

    const lbl = document.createElement("span");
    lbl.className = "wa-assigned-label";
    lbl.textContent = FIELD_LABELS[field.type] || field.type;

    const del = document.createElement("button");
    del.type = "button";
    del.className = "wa-assigned-del";
    del.textContent = "×";
    del.setAttribute("aria-label", "Remove assigned field");
    del.addEventListener("pointerdown", (e) => e.stopPropagation());
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      state.assignedFields = state.assignedFields.filter((x) => x.id !== field.id);
      el.remove();
      fieldNodes.delete(field.id);
      updateAssignCountUI();
    });

    const rz = document.createElement("div");
    rz.className = "wa-assigned-rz";

    el.append(tag, lbl, del, rz);
    wrap.appendChild(el);
    fieldNodes.set(field.id, el);
    applyPos();

    const startDrag = (e, mode) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const pw = wrap.clientWidth || 1;
      const ph = wrap.clientHeight || 1;
      const orig = { x: field.x * pw, y: field.y * ph, w: field.width * pw, h: field.height * ph };

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (mode === "move") {
          const nx = Math.max(0, Math.min(pw - orig.w, orig.x + dx));
          const ny = Math.max(0, Math.min(ph - orig.h, orig.y + dy));
          field.x = Number((nx / pw).toFixed(4));
          field.y = Number((ny / ph).toFixed(4));
        } else {
          const nw = Math.max(46, Math.min(pw - orig.x, orig.w + dx));
          const nh = Math.max(22, Math.min(ph - orig.y, orig.h + dy));
          field.width = Number((nw / pw).toFixed(4));
          field.height = Number((nh / ph).toFixed(4));
        }
        applyPos();
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    };

    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".wa-assigned-del") || e.target.closest(".wa-assigned-rz")) return;
      startDrag(e, "move");
    });
    rz.addEventListener("pointerdown", (e) => startDrag(e, "resize"));
  }

  function remountAllAssignedFields() {
    clearFieldOverlays();
    for (const f of state.assignedFields) mountAssignedField(f);
    updateAssignCountUI();
  }

  function renderAssignBarSelect() {
    const sel = $("waAssignRecSelect");
    if (!sel) return;
    sel.innerHTML = state.recipients
      .map((r, i) => `<option value="${esc(r.recipientId)}"${r.recipientId === state.activeRecipientId ? " selected" : ""}>Signer ${i + 1}: ${esc(r.name.trim() || "Unnamed")}</option>`)
      .join("");
  }

  function updateAssignCountUI() {
    if ($("waAssignCount")) {
      $("waAssignCount").textContent = `${state.assignedFields.length} field${state.assignedFields.length === 1 ? "" : "s"}`;
    }
    if ($("waModalFieldSummary")) {
      $("waModalFieldSummary").textContent = state.assignedFields.length
        ? `${state.assignedFields.length} recipient field(s) placed on PDF`
        : "No fields placed yet (a default signature field will be placed on the last page if none are assigned)";
    }
  }

  /* =========================================================================
     2. SENDER MODAL: MANUAL WHATSAPP SHARE (METHOD A)
     ========================================================================= */
  function openWhatsAppModal() {
    const b = bridge();
    if (!b?.getPdfBytes?.()) {
      b?.toast?.("Upload a PDF first before sharing via WhatsApp.", "error");
      return;
    }
    ensureAtLeastOneRecipient();
    setAssignMode(false);

    $("waStepSetup").hidden = false;
    $("waStepLinks").hidden = true;
    $("waDocNameLbl").textContent = b.getFileName?.() || "Document.pdf";

    const defaultMsg = WA.buildDefaultMessage(b.getFileName?.() || "Document.pdf", "{signing_link}");
    if (!$("waCustomMsg").value.trim()) {
      $("waCustomMsg").value = defaultMsg;
    }

    renderRecipientsEditor();
    updateAssignCountUI();
    $("waShareDialog").showModal();
  }

  function renderRecipientsEditor() {
    const list = $("waRecipientsList");
    if (!list) return;
    const isSeq = $("waSigningOrder")?.value === "sequential";

    list.innerHTML = "";
    state.recipients.forEach((rec, idx) => {
      rec.order = idx + 1;
      const fCount = state.assignedFields.filter((f) => f.recipientId === rec.recipientId).length;
      const card = document.createElement("div");
      card.className = "wa-rec-card";
      card.innerHTML = `
        <div class="wa-rec-top">
          <span class="wa-rec-badge">
            <span class="wa-rec-dot" style="background:${rec.color}"></span>
            <span>${isSeq ? `Step ${idx + 1}` : `Signer ${idx + 1}`}</span>
            <span class="wa-pill is-neutral">${fCount} field${fCount === 1 ? "" : "s"}</span>
          </span>
          <div style="display:flex;gap:6px;align-items:center">
            <button type="button" class="btn" style="min-height:28px;padding:0 9px;font-size:11.5px" data-rec-assign="${esc(rec.recipientId)}">Assign Fields on PDF</button>
            ${state.recipients.length > 1 ? `<button type="button" class="btn ghost" style="min-height:28px;padding:0 8px;font-size:11.5px;color:var(--wa-danger-ink)" data-rec-del="${esc(rec.recipientId)}">Remove</button>` : ""}
          </div>
        </div>
        <div class="wa-grid-3">
          <div class="wa-field">
            <label>Recipient Name *</label>
            <input type="text" class="wa-input" data-rf="name" value="${esc(rec.name)}" placeholder="e.g. Priya Nair" />
          </div>
          <div class="wa-field">
            <label>Country Code *</label>
            <select class="wa-select" data-rf="countryCode">
              ${WA.COUNTRY_CODES.map((c) => `<option value="${c.code}"${c.code === rec.countryCode ? " selected" : ""}>${esc(c.label)}</option>`).join("")}
            </select>
          </div>
          <div class="wa-field">
            <label>WhatsApp Number *</label>
            <input type="tel" class="wa-input" data-rf="phone" value="${esc(rec.phone)}" placeholder="98201 00000" inputmode="numeric" />
          </div>
        </div>
      `;

      card.querySelectorAll("[data-rf]").forEach((el) => {
        const ev = el.tagName === "SELECT" ? "change" : "input";
        el.addEventListener(ev, () => {
          const k = el.dataset.rf;
          rec[k] = el.value;
          if (k === "name") remountAllAssignedFields();
        });
      });

      card.querySelector("[data-rec-assign]")?.addEventListener("click", () => {
        state.activeRecipientId = rec.recipientId;
        $("waShareDialog").close();
        setAssignMode(true);
        bridge()?.toast?.(`Click anywhere on the PDF to place fields for ${rec.name.trim() || `Signer ${idx + 1}`}.`);
      });

      card.querySelector("[data-rec-del]")?.addEventListener("click", () => {
        state.recipients = state.recipients.filter((r) => r.recipientId !== rec.recipientId);
        state.assignedFields = state.assignedFields.filter((f) => f.recipientId !== rec.recipientId);
        remountAllAssignedFields();
        renderRecipientsEditor();
      });

      list.appendChild(card);
    });
  }

  async function submitWhatsAppEnvelope() {
    const b = bridge();
    const pdfBytes = b?.getPdfBytes?.();
    if (!pdfBytes) return;

    for (let i = 0; i < state.recipients.length; i++) {
      const r = state.recipients[i];
      if (!r.name.trim()) {
        b.toast(`Enter a name for Signer ${i + 1}.`, "error");
        return;
      }
      const v = WA.validatePhone(r.countryCode, r.phone);
      if (!v.valid) {
        b.toast(`Signer ${i + 1}: ${v.error}`, "error");
        return;
      }
    }

    const pages = b.getPageEls?.() || [];
    const lastPage = Math.max(0, pages.length - 1);
    const finalFields = [...state.assignedFields];
    state.recipients.forEach((r, idx) => {
      if (!finalFields.some((f) => f.recipientId === r.recipientId)) {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        finalFields.push({
          id: `waf_auto_${idx + 1}`,
          recipientId: r.recipientId,
          type: "signature",
          page: lastPage,
          x: col === 0 ? 0.1 : 0.56,
          y: Math.max(0.15, 0.78 - row * 0.12),
          width: 0.28,
          height: 0.06,
          required: true,
        });
      }
    });

    const submitBtn = $("waSubmitBtn");
    submitBtn.disabled = true;
    const origHtml = submitBtn.innerHTML;
    submitBtn.textContent = "Generating secure link…";

    try {
      const pdfBase64 = WA.uint8ToBase64(pdfBytes);
      const res = await WA.createEnvelope({
        documentName: b.getFileName?.() || "Document.pdf",
        senderName: ($("waSenderName")?.value || "").trim() || "Open Sign Sender",
        pdfBase64,
        recipients: state.recipients,
        fields: finalFields,
        signingOrder: $("waSigningOrder")?.value || "parallel",
        expiryHours: Number($("waExpirySelect")?.value) || 0,
        otpEnabled: $("waOtpChk")?.checked || false,
      });

      renderGeneratedLinksStep(res);
      $("waStepSetup").hidden = true;
      $("waStepLinks").hidden = false;
      b.toast("Secure WhatsApp signing link ready to share.");
    } catch (err) {
      b.toast(err?.message || "Could not create signing link.", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origHtml;
    }
  }

  function renderGeneratedLinksStep({ envelope, senderOtps, transport }) {
    const container = $("waGeneratedLinksList");
    if (!container) return;
    const customTemplate = ($("waCustomMsg")?.value || "").trim();

    container.innerHTML = "";

    if (transport === "local") {
      const note = document.createElement("div");
      note.className = "wa-note-box";
      note.innerHTML = `<strong>Local Preview Mode:</strong> Running without Vercel API — links open in this browser via local IndexedDB for testing. Deploy on Vercel to share links across mobile devices.`;
      container.appendChild(note);
    }

    envelope.recipients.forEach((rec) => {
      const link = WA.buildSigningLink(rec.token, transport === "local");
      const msg = customTemplate
        ? customTemplate.replace(/\{document_name\}/g, envelope.documentName).replace(/\{signing_link\}/g, link)
        : WA.buildDefaultMessage(envelope.documentName, link);
      const waUrl = WA.buildWhatsAppClickToChatUrl(rec.countryCode + rec.phone, msg);
      const otpCode = senderOtps?.[rec.recipientId] || "";

      const card = document.createElement("div");
      card.className = "wa-share-result-card";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <strong style="font-size:14px">${esc(rec.name)}</strong>
            <span style="font-size:12px;color:var(--wa-text-2);margin-left:6px">${esc(rec.e164)}</span>
          </div>
          <span class="wa-pill is-wa">Ready to Share</span>
        </div>

        ${otpCode ? `<div class="wa-otp-box">6-Digit OTP Verification Code: <strong style="font-family:ui-monospace,monospace;font-size:14px">${esc(otpCode)}</strong> <span style="font-weight:400">(Share separately with recipient)</span></div>` : ""}

        <div style="display:flex;gap:6px;align-items:center">
          <input type="text" class="wa-input" value="${esc(link)}" readonly style="font-size:12px;font-family:ui-monospace,monospace" />
          <button type="button" class="btn" data-copy-url>Copy</button>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
          <a class="btn btn-wa" href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m5.79 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.2-1.18-1.57-1.18-3 0-1.42.74-2.12 1.01-2.41.27-.29.59-.36.79-.36h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.14.12.31.02.51-.1.19-.15.31-.29.48-.15.17-.31.38-.44.51-.15.14-.3.3-.13.59.17.29.76 1.26 1.63 2.03 1.12 1 2.07 1.31 2.36 1.46.29.14.46.12.63-.07.17-.2.73-.85.92-1.14.19-.29.39-.24.65-.15.27.1 1.69.8 1.98.94.29.15.49.22.56.34.07.12.07.7-.17 1.38"/></svg>
            Open in WhatsApp
          </a>
          <a class="btn" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Preview Signing Link</a>
        </div>
      `;

      card.querySelector("[data-copy-url]").addEventListener("click", () => {
        navigator.clipboard?.writeText(link);
        bridge()?.toast?.("Signing link copied.");
      });

      container.appendChild(card);
    });
  }

  /* =========================================================================
     3. INIT & WIRING
     ========================================================================= */
  function init() {
    const waBtn = $("waShareBtn");

    const syncEditorBtn = () => {
      if (waBtn) waBtn.disabled = !bridge()?.getPdfBytes?.();
    };
    window.addEventListener("opensign:document-loaded", () => {
      state.assignedFields = [];
      clearFieldOverlays();
      setAssignMode(false);
      syncEditorBtn();
    });
    window.addEventListener("opensign:document-closed", () => {
      state.assignedFields = [];
      clearFieldOverlays();
      setAssignMode(false);
      syncEditorBtn();
    });
    window.addEventListener("resize", () => {
      if (state.assignedFields.length) remountAllAssignedFields();
    }, { passive: true });
    syncEditorBtn();

    waBtn?.addEventListener("click", openWhatsAppModal);

    $("waAssignRecSelect")?.addEventListener("change", (e) => { state.activeRecipientId = e.target.value; });
    document.querySelectorAll(".wa-field-tool").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.armedFieldType = btn.dataset.waFtype;
        document.querySelectorAll(".wa-field-tool").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });
    $("waAssignDoneBtn")?.addEventListener("click", () => {
      setAssignMode(false);
      openWhatsAppModal();
    });
    $("waAssignCancelBtn")?.addEventListener("click", () => setAssignMode(false));

    $("waShareCloseTop")?.addEventListener("click", () => $("waShareDialog").close());
    $("waShareCancelBtn")?.addEventListener("click", () => $("waShareDialog").close());
    $("waAddRecipientBtn")?.addEventListener("click", () => {
      if (state.recipients.length >= 10) return bridge()?.toast?.("Maximum 10 recipients.");
      state.recipients.push(makeDefaultRecipient(state.recipients.length + 1));
      renderRecipientsEditor();
    });
    $("waSigningOrder")?.addEventListener("change", renderRecipientsEditor);
    $("waSubmitBtn")?.addEventListener("click", submitWhatsAppEnvelope);
    $("waLinksBackBtn")?.addEventListener("click", () => {
      $("waStepLinks").hidden = true;
      $("waStepSetup").hidden = false;
    });
    $("waLinksDoneBtn")?.addEventListener("click", () => $("waShareDialog").close());
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();

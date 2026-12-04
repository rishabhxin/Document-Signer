(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const WA = window.OpenSignWhatsApp;
  if (!WA) return;

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  let token = "";
  let session = null;
  let pdfDoc = null;
  let zoom = 1.0;
  let activeFieldId = null;
  let savedSigDataUrl = null;
  let sigTab = "draw";
  let uploadedSigUrl = null;
  const values = new Map(); // fieldId -> { kind: 'sig'|'text', value }

  function toast(msg) {
    const el = $("sgToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2800);
  }

  function extractToken() {
    const mPath = window.location.pathname.match(/\/sign\/([A-Za-z0-9_-]+)/);
    if (mPath && mPath[1] !== "index.html") return decodeURIComponent(mPath[1]);
    return new URLSearchParams(window.location.search).get("token") || "";
  }

  function showStateCard(title, msg, kind = "info", actionsHtml = "") {
    $("sgStateView").classList.remove("hidden");
    $("sgOtpView").classList.add("hidden");
    $("sgSignView").classList.add("hidden");
    $("sgBottomBar").classList.add("hidden");

    const icon = $("sgStateIcon");
    icon.className = `sg-state-icon${kind === "success" ? " is-success" : kind === "danger" ? " is-danger" : ""}`;
    $("sgStateTitle").textContent = title;
    $("sgStateMsg").textContent = msg;
    $("sgStateActions").innerHTML = actionsHtml;
  }

  function downloadPdfBase64(b64, name) {
    const bytes = WA.base64ToUint8(b64);
    const u = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  async function loadSession() {
    token = extractToken();
    if (!token) {
      showStateCard("Invalid Signing Link", "No signing token was found in this URL.", "danger", `<a class="sg-btn primary full" href="/">Go to Open Sign</a>`);
      return;
    }

    try {
      const data = await WA.loadRecipientSession(token);
      session = data;

      if (data.documentName) $("sgDocName").textContent = data.documentName;
      if (data.senderName) $("sgSenderMeta").textContent = `From ${data.senderName} · Signing as ${data.recipient?.name || data.recipientName || "Recipient"}`;

      if (data.status === "otp_required") {
        $("sgStateView").classList.add("hidden");
        $("sgOtpView").classList.remove("hidden");
        $("sgOtpSub").textContent = `Enter the 6-digit code provided by ${data.senderName || "the sender"} for ${data.maskedPhone || "your WhatsApp number"}.`;
        $("sgOtpInput").focus();
        return;
      }

      if (data.status === "waiting_turn") {
        showStateCard(
          "Waiting for Earlier Signer",
          `This document uses sequential signing. Please wait until ${data.waitingForName} completes signing first, then refresh this link.`,
          "info",
          `<button type="button" class="sg-btn primary full" onclick="location.reload()">Refresh Status</button>`
        );
        return;
      }

      if (data.status === "already_signed") {
        showStateCard(
          "Document Signed",
          `Thank you, ${data.recipientName}. Your signature was recorded on ${new Date(data.signedAt).toLocaleString()}.`,
          "success",
          data.completedPdfBase64
            ? `<button type="button" class="sg-btn wa full" id="sgDlAlreadyBtn">Download Signed PDF</button>`
            : ""
        );
        $("sgDlAlreadyBtn")?.addEventListener("click", () => {
          downloadPdfBase64(data.completedPdfBase64, (data.documentName || "document").replace(/\.pdf$/i, "") + "-signed.pdf");
        });
        return;
      }

      if (data.status === "declined") {
        showStateCard("Signing Declined", `You previously declined to sign this document (${data.declineReason || "No reason provided"}).`, "danger");
        return;
      }

      // Ready to sign!
      $("sgStateView").classList.add("hidden");
      $("sgOtpView").classList.add("hidden");
      $("sgSignView").classList.remove("hidden");
      $("sgBottomBar").classList.remove("hidden");

      const bytes = WA.base64ToUint8(data.pdfBase64);
      pdfDoc = await window.pdfjsLib.getDocument({ data: bytes }).promise;
      await renderAllPages();
      updateProgress();
    } catch (err) {
      const kind = err?.status === "expired" || err?.status === "revoked" ? "danger" : "danger";
      const title = err?.status === "expired" ? "Signing Link Expired" : err?.status === "revoked" ? "Signing Link Revoked" : "Unable to Open Document";
      showStateCard(title, err?.message || "This signing link is invalid or unavailable.", kind);
    }
  }

  async function renderAllPages() {
    const container = $("sgPagesContainer");
    if (!container || !pdfDoc) return;
    container.innerHTML = "";
    const maxW = Math.min(820, Math.max(300, window.innerWidth - 28));

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = (maxW / vp1.width) * zoom;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = page.getViewport({ scale: scale * dpr });

      const wrap = document.createElement("div");
      wrap.className = "sg-page-wrap";
      wrap.dataset.pageIndex = String(p - 1);
      const cssW = Math.round(vp.width / dpr);
      const cssH = Math.round(vp.height / dpr);
      wrap.style.width = `${cssW}px`;

      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      await page.render({ canvasContext: canvas.getContext("2d", { alpha: false }), viewport: vp }).promise;
      wrap.appendChild(canvas);

      // Mount recipient's assigned fields on this page
      const pageFields = (session.fields || []).filter((f) => f.page === p - 1);
      for (const f of pageFields) {
        const slot = document.createElement("button");
        slot.type = "button";
        slot.className = "sg-field-slot";
        slot.dataset.fid = f.id;
        slot.style.left = `${f.x * 100}%`;
        slot.style.top = `${f.y * 100}%`;
        slot.style.width = `${f.width * 100}%`;
        slot.style.height = `${f.height * 100}%`;
        renderSlotInner(slot, f);
        slot.addEventListener("click", () => onFieldClick(f));
        wrap.appendChild(slot);
      }

      container.appendChild(wrap);
      page.cleanup?.();
    }
    $("sgZoomLbl").textContent = `${Math.round(zoom * 100)}%`;
  }

  function renderSlotInner(slot, f) {
    const val = values.get(f.id);
    slot.classList.toggle("is-filled", !!val);
    slot.classList.remove("is-missing");
    if (!val) {
      const labels = { signature: "Tap to Sign *", name: "Full Name *", date: "Date *", initials: "Initials *", text: "Enter Text *" };
      slot.innerHTML = `<span class="sg-slot-label">${labels[f.type] || "Fill Field *"}</span>`;
    } else if (val.kind === "sig") {
      slot.innerHTML = `<img class="sg-slot-img" src="${val.value}" alt="Your signature" />`;
    } else {
      slot.innerHTML = `<span class="sg-slot-val"></span>`;
      slot.querySelector(".sg-slot-val").textContent = val.value;
    }
  }

  function updateProgress() {
    const total = (session?.fields || []).length;
    const filled = (session?.fields || []).filter((f) => values.has(f.id)).length;
    $("sgProgressPill").textContent = `${filled} / ${total} completed`;
    $("sgBottomStatus").textContent =
      filled >= total ? "All required fields completed. Ready to submit." : `${total - filled} required field(s) remaining.`;
  }

  function onFieldClick(f) {
    activeFieldId = f.id;

    if (f.type === "signature") {
      if (savedSigDataUrl && !values.has(f.id)) {
        values.set(f.id, { kind: "sig", value: savedSigDataUrl });
        refreshSlot(f);
        updateProgress();
        toast("Applied your signature. Tap again to change.");
        return;
      }
      openSigModal();
      return;
    }

    const cur = values.get(f.id)?.value || "";
    const defVal =
      cur ||
      (f.type === "date" ? new Date().toLocaleDateString("en-GB") : f.type === "name" ? session.recipient?.name || "" : "");
    const titles = { name: "Enter Full Name", date: "Confirm Signing Date", initials: "Enter Your Initials", text: "Enter Text" };
    $("sgTextModalTitle").textContent = titles[f.type] || "Enter Field Value";
    $("sgTextModalInput").value = defVal;
    $("sgTextModal").showModal();
    $("sgTextModalInput").focus();
  }

  function refreshSlot(f) {
    const slot = document.querySelector(`.sg-field-slot[data-fid="${f.id}"]`);
    if (slot) renderSlotInner(slot, f);
  }

  /* ---------- Signature Capture Pad (Draw / Type / Upload) ---------- */
  const drawStrokes = [];
  function initSignaturePad() {
    const pad = $("sgPad");
    const ctx = pad.getContext("2d");
    let down = false;
    let cur = [];

    const pos = (e) => {
      const r = pad.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (pad.width / r.width), y: (e.clientY - r.top) * (pad.height / r.height) };
    };
    const redraw = () => {
      ctx.clearRect(0, 0, pad.width, pad.height);
      ctx.strokeStyle = "#191925";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const pts of drawStrokes) {
        if (!pts.length) continue;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
    };

    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      pad.setPointerCapture(e.pointerId);
      down = true;
      cur = [pos(e)];
      drawStrokes.push(cur);
      redraw();
    });
    pad.addEventListener("pointermove", (e) => { if (!down) return; cur.push(pos(e)); redraw(); });
    const stop = () => { down = false; };
    pad.addEventListener("pointerup", stop);
    pad.addEventListener("pointercancel", stop);

    const renderTyped = () => {
      const tc = $("sgTypeCanvas");
      const tctx = tc.getContext("2d");
      tctx.clearRect(0, 0, tc.width, tc.height);
      const txt = ($("sgTypeInput").value || "").trim();
      if (!txt) return;
      tctx.fillStyle = "#191925";
      tctx.font = '600 72px "Dancing Script", "Caveat", cursive';
      tctx.textAlign = "center";
      tctx.textBaseline = "middle";
      tctx.fillText(txt, tc.width / 2, tc.height / 2);
    };
    $("sgTypeInput").addEventListener("input", renderTyped);

    $("sgUploadInput").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      const u = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        const uc = $("sgUploadCanvas");
        const uctx = uc.getContext("2d");
        uctx.clearRect(0, 0, uc.width, uc.height);
        const sc = Math.min((uc.width - 20) / img.width, (uc.height - 20) / img.height, 1);
        const w = img.width * sc, h = img.height * sc;
        uctx.drawImage(img, (uc.width - w) / 2, (uc.height - h) / 2, w, h);
        uploadedSigUrl = uc.toDataURL("image/png");
        URL.revokeObjectURL(u);
      };
      img.src = u;
    });

    document.querySelectorAll("[data-sg-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sigTab = btn.dataset.sgTab;
        document.querySelectorAll("[data-sg-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        $("sgTabDraw").classList.toggle("hidden", sigTab !== "draw");
        $("sgTabType").classList.toggle("hidden", sigTab !== "type");
        $("sgTabUpload").classList.toggle("hidden", sigTab !== "upload");
        if (sigTab === "type") renderTyped();
      });
    });

    $("sgSigClear").addEventListener("click", () => {
      drawStrokes.length = 0;
      redraw();
      $("sgTypeInput").value = "";
      renderTyped();
      uploadedSigUrl = null;
      $("sgUploadCanvas").getContext("2d").clearRect(0, 0, 680, 180);
    });

    $("sgSigClose").addEventListener("click", () => $("sgSigModal").close());

    $("sgSigApply").addEventListener("click", () => {
      let dataUrl = null;
      if (sigTab === "draw") {
        if (!drawStrokes.length) return toast("Draw your signature first.");
        dataUrl = pad.toDataURL("image/png");
      } else if (sigTab === "type") {
        if (!$("sgTypeInput").value.trim()) return toast("Type your name first.");
        renderTyped();
        dataUrl = $("sgTypeCanvas").toDataURL("image/png");
      } else if (sigTab === "upload") {
        if (!uploadedSigUrl) return toast("Upload a signature image first.");
        dataUrl = uploadedSigUrl;
      }
      if (!dataUrl || !activeFieldId) return;
      savedSigDataUrl = dataUrl;
      const f = (session.fields || []).find((x) => x.id === activeFieldId);
      if (f) {
        values.set(f.id, { kind: "sig", value: dataUrl });
        refreshSlot(f);
        updateProgress();
      }
      $("sgSigModal").close();
    });
  }

  function openSigModal() {
    if (!$("sgTypeInput").value && session?.recipient?.name) {
      $("sgTypeInput").value = session.recipient.name;
    }
    $("sgSigModal").showModal();
  }

  /* ---------- Bake Signatures & Audit Certificate into Completed PDF ---------- */
  async function bakeSignedPdfBase64() {
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const rawBytes = WA.base64ToUint8(session.pdfBase64);
    const doc = await PDFDocument.load(rawBytes);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();

    for (const f of session.fields || []) {
      const val = values.get(f.id);
      const pg = pages[f.page];
      if (!val || !pg) continue;
      const { width: pw, height: ph } = pg.getSize();
      const x = f.x * pw;
      const y = (1 - f.y - f.height) * ph;
      const w = f.width * pw;
      const h = f.height * ph;

      if (val.kind === "sig") {
        const b64 = val.value.split(",")[1];
        const img = await doc.embedPng(WA.base64ToUint8(b64));
        const sc = Math.min(w / img.width, h / img.height);
        const dw = img.width * sc, dh = img.height * sc;
        pg.drawImage(img, { x: x + (w - dw) / 2, y: y + (h - dh) / 2, width: dw, height: dh });
      } else {
        const cleanTxt = String(val.value || "").replace(/[^\x20-\x7E]/g, " ");
        pg.drawText(cleanTxt, { x: x + 3, y: y + h * 0.3, size: Math.min(13, Math.max(9, h * 0.55)), font: fontBold, color: rgb(0.098, 0.098, 0.145) });
      }
    }

    // Append concise signature certificate line on a clean footer of the last page
    const lastPg = pages[pages.length - 1];
    if (lastPg) {
      const stamp = `Signed via Open Sign (WhatsApp) by ${session.recipient?.name || "Recipient"} (${session.recipient?.maskedPhone || ""}) on ${new Date().toISOString()}`;
      lastPg.drawText(stamp.replace(/[^\x20-\x7E]/g, " ").slice(0, 110), {
        x: 24, y: 12, size: 7.5, font: fontReg, color: rgb(0.45, 0.45, 0.52),
      });
    }

    const outBytes = await doc.save();
    return WA.uint8ToBase64(outBytes);
  }

  /* ---------- Wire Global Events ---------- */
  function init() {
    initSignaturePad();

    $("sgOtpForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const otp = ($("sgOtpInput").value || "").trim();
      const errEl = $("sgOtpErr");
      errEl.classList.add("hidden");
      $("sgOtpVerifyBtn").disabled = true;
      try {
        await WA.verifyRecipientOtp(token, otp);
        await loadSession();
      } catch (err) {
        errEl.textContent = err?.message || "Invalid OTP code.";
        errEl.classList.remove("hidden");
      } finally {
        $("sgOtpVerifyBtn").disabled = false;
      }
    });

    $("sgTextCancel").addEventListener("click", () => $("sgTextModal").close());
    $("sgTextSave").addEventListener("click", () => {
      const val = ($("sgTextModalInput").value || "").trim();
      if (!val) return toast("Please enter a value.");
      const f = (session.fields || []).find((x) => x.id === activeFieldId);
      if (f) {
        values.set(f.id, { kind: "text", value: val });
        refreshSlot(f);
        updateProgress();
      }
      $("sgTextModal").close();
    });

    $("sgZoomIn").addEventListener("click", () => { zoom = Math.min(1.6, +(zoom + 0.15).toFixed(2)); renderAllPages(); });
    $("sgZoomOut").addEventListener("click", () => { zoom = Math.max(0.7, +(zoom - 0.15).toFixed(2)); renderAllPages(); });

    $("sgNextFieldBtn").addEventListener("click", () => {
      const missing = (session?.fields || []).find((f) => !values.has(f.id));
      const target = missing || session?.fields?.[0];
      if (!target) return;
      const el = document.querySelector(`.sg-field-slot[data-fid="${target.id}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });

    $("sgDeclineBtn").addEventListener("click", async () => {
      const reason = prompt("Optional reason for declining to sign:");
      if (reason === null) return;
      try {
        await WA.declineRecipientSigning(token, reason);
        showStateCard("Signing Declined", "The sender has been notified that you declined to sign this document.", "danger");
      } catch (err) {
        toast(err?.message || "Could not decline.");
      }
    });

    $("sgSubmitBtn").addEventListener("click", async () => {
      const missing = (session?.fields || []).filter((f) => f.required !== false && !values.has(f.id));
      if (missing.length) {
        missing.forEach((f) => document.querySelector(`.sg-field-slot[data-fid="${f.id}"]`)?.classList.add("is-missing"));
        const firstEl = document.querySelector(`.sg-field-slot[data-fid="${missing[0].id}"]`);
        firstEl?.scrollIntoView({ behavior: "smooth", block: "center" });
        toast(`Please complete ${missing.length} remaining required field(s).`);
        return;
      }

      const btn = $("sgSubmitBtn");
      btn.disabled = true;
      btn.textContent = "Finalizing signed PDF…";
      try {
        const signedB64 = await bakeSignedPdfBase64();
        const res = await WA.submitRecipientSignature(token, signedB64);
        showStateCard(
          "Signature Submitted",
          res.envelopeStatus === "completed"
            ? "All required signers have completed this document. You can download your signed copy below."
            : "Your signature has been recorded securely. The sender has been notified.",
          "success",
          `<button type="button" class="sg-btn wa full" id="sgDlDoneBtn">Download Signed PDF</button>`
        );
        $("sgDlDoneBtn")?.addEventListener("click", () => {
          downloadPdfBase64(signedB64, (session.documentName || "document").replace(/\.pdf$/i, "") + "-signed.pdf");
        });
      } catch (err) {
        toast(err?.message || "Submission failed. Please try again.");
        btn.disabled = false;
        btn.textContent = "Complete & Submit Signature";
      }
    });

    loadSession();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

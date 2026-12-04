(function (root) {
  "use strict";

  const NS = (root.OpenSignWhatsApp = root.OpenSignWhatsApp || {});
  const DB_NAME = "OpenSignWhatsAppDB";
  const STORE_ENVS = "envelopes";
  const STORE_TOKENS = "tokens";

  const COUNTRY_CODES = [
    { code: "+91", label: "India (+91)" },
    { code: "+1", label: "US / Canada (+1)" },
    { code: "+44", label: "United Kingdom (+44)" },
    { code: "+971", label: "UAE (+971)" },
    { code: "+65", label: "Singapore (+65)" },
    { code: "+61", label: "Australia (+61)" },
    { code: "+49", label: "Germany (+49)" },
    { code: "+33", label: "France (+33)" },
    { code: "+60", label: "Malaysia (+60)" },
    { code: "+966", label: "Saudi Arabia (+966)" },
    { code: "+27", label: "South Africa (+27)" },
    { code: "+55", label: "Brazil (+55)" },
  ];

  function randToken(bytes = 24) {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    let bin = "";
    arr.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  async function sha256Hex(str) {
    if (window.crypto?.subtle) {
      const data = new TextEncoder().encode(String(str || ""));
      const hash = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
    }
    return "local-" + String(str || "").length;
  }

  function validatePhone(countryCode, rawPhone) {
    const cc = String(countryCode || "").replace(/[^\d]/g, "");
    const num = String(rawPhone || "").replace(/[^\d]/g, "");
    if (!cc || cc.length < 1 || cc.length > 4) return { valid: false, error: "Select a valid country code." };
    if (!num || num.length < 6 || num.length > 14) return { valid: false, error: "Enter a valid mobile number (6–14 digits without country code)." };
    const fullDigits = `${cc}${num}`;
    if (fullDigits.length < 8 || fullDigits.length > 15) return { valid: false, error: "Total phone number must be 8–15 digits." };
    return { valid: true, cc, num, digits: fullDigits, e164: `+${fullDigits}` };
  }

  function buildDefaultMessage(docName, signingLink) {
    return `You have received a document for signature through Open Sign.\n\nDocument: ${docName}\n\nReview and sign securely:\n${signingLink}`;
  }

  function buildWhatsAppClickToChatUrl(digits, message) {
    const cleanDigits = String(digits || "").replace(/[^\d]/g, "");
    return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
  }

  function buildSigningLink(token, localMode = false) {
    const isHttp = /^https?:$/.test(window.location.protocol);
    if (isHttp && !window.location.pathname.endsWith(".html") && !localMode) {
      return `${window.location.origin}/sign/${encodeURIComponent(token)}`;
    }
    const baseDir = window.location.pathname.replace(/\/[^/]*$/, "");
    const prefix = baseDir.endsWith("/sign") ? baseDir : `${baseDir}/sign`;
    return `${window.location.origin === "null" ? "" : window.location.origin}${prefix}/index.html?token=${encodeURIComponent(token)}`;
  }

  function uint8ToBase64(bytes) {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToUint8(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  let dbPromise = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_ENVS)) db.createObjectStore(STORE_ENVS, { keyPath: "envelopeId" });
        if (!db.objectStoreNames.contains(STORE_TOKENS)) db.createObjectStore(STORE_TOKENS, { keyPath: "token" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbGet(storeName, key) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction(storeName, "readonly").objectStore(storeName).get(key);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  }

  async function idbPut(storeName, val) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(val);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async function tryApiPost(payload) {
    if (!/^https?:$/.test(window.location.protocol)) return { available: false };
    try {
      const res = await fetch("/api/whatsapp-sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const ct = res.headers.get("content-type") || "";
      if (!ct.includes("application/json")) return { available: false };
      const data = await res.json();
      return { available: true, ok: res.ok, status: res.status, data };
    } catch {
      return { available: false };
    }
  }

  async function tryApiGet(qs) {
    if (!/^https?:$/.test(window.location.protocol)) return { available: false };
    try {
      const res = await fetch(`/api/whatsapp-sign?${qs}`);
      const ct = res.headers.get("content-type") || "";
      if (!ct.includes("application/json")) return { available: false };
      const data = await res.json();
      return { available: true, ok: res.ok, status: res.status, data };
    } catch {
      return { available: false };
    }
  }

  async function createEnvelope(payload) {
    const apiRes = await tryApiPost({ action: "create", ...payload });
    if (apiRes.available) {
      if (!apiRes.ok) throw new Error(apiRes.data?.error || "Failed to generate signing link.");
      const { envelope, senderOtps } = apiRes.data;
      return { envelope, senderOtps, transport: "cloud" };
    }

    // Local browser fallback for file:// or static preview
    const envelopeId = `env_${randToken(8)}`;
    const now = Date.now();
    const expHrs = Number(payload.expiryHours) > 0 ? Number(payload.expiryHours) : 0;
    const expiresAt = expHrs ? now + expHrs * 3600 * 1000 : null;
    const senderOtps = {};

    const recipients = [];
    for (let i = 0; i < payload.recipients.length; i++) {
      const raw = payload.recipients[i];
      const v = validatePhone(raw.countryCode, raw.phone);
      if (!v.valid) throw new Error(v.error);
      const recId = raw.recipientId || `rec_${i + 1}`;
      const token = randToken(24);
      const otpPlain = payload.otpEnabled ? String(Math.floor(100000 + Math.random() * 900000)) : "";
      const otpSalt = payload.otpEnabled ? randToken(8) : "";
      const otpHash = payload.otpEnabled ? await sha256Hex(`${otpSalt}:${otpPlain}`) : "";
      if (payload.otpEnabled) senderOtps[recId] = otpPlain;

      recipients.push({
        recipientId: recId,
        name: raw.name.trim(),
        countryCode: v.cc,
        phone: v.num,
        e164: v.e164,
        digits: v.digits,
        order: Number(raw.order) || i + 1,
        token,
        status: "pending",
        otpRequired: Boolean(payload.otpEnabled),
        otpSalt,
        otpHash,
        otpAttempts: 0,
        otpVerified: false,
        signedAt: null,
        declinedAt: null,
        declineReason: "",
      });
    }

    const env = {
      envelopeId,
      documentName: payload.documentName || "Document.pdf",
      senderName: payload.senderName || "Open Sign Sender",
      signingOrder: payload.signingOrder === "sequential" ? "sequential" : "parallel",
      otpEnabled: Boolean(payload.otpEnabled),
      createdAt: now,
      expiresAt,
      status: "pending",
      pdfBase64: payload.pdfBase64,
      completedPdfBase64: null,
      fields: payload.fields || [],
      recipients,
    };

    await idbPut(STORE_ENVS, env);
    for (const r of recipients) {
      await idbPut(STORE_TOKENS, { token: r.token, envelopeId, recipientId: r.recipientId });
    }
    return { envelope: env, senderOtps, transport: "local" };
  }

  async function loadRecipientSession(token) {
    const qs = new URLSearchParams({ action: "session", token });
    const apiRes = await tryApiGet(qs.toString());
    if (apiRes.available) {
      if (!apiRes.ok) throw Object.assign(new Error(apiRes.data?.error || "Invalid link."), { status: apiRes.data?.status || "error" });
      return { ...apiRes.data, transport: "cloud" };
    }

    const ref = await idbGet(STORE_TOKENS, token);
    if (!ref) throw Object.assign(new Error("This signing link is invalid or was created on another device without server sync."), { status: "error" });
    const env = await idbGet(STORE_ENVS, ref.envelopeId);
    if (!env) throw Object.assign(new Error("Document session not found."), { status: "error" });

    const rec = env.recipients.find((r) => r.recipientId === ref.recipientId && r.token === token);
    if (!rec) throw Object.assign(new Error("Token mismatch."), { status: "error" });
    if (env.expiresAt && Date.now() > env.expiresAt && rec.status !== "signed") {
      throw Object.assign(new Error("This signing link has expired."), { status: "expired" });
    }

    if (env.signingOrder === "sequential") {
      const waitPrev = env.recipients.filter((r) => r.order < rec.order).sort((a, b) => a.order - b.order).find((r) => r.status !== "signed");
      if (waitPrev && rec.status !== "signed" && rec.status !== "declined") {
        return { status: "waiting_turn", waitingForName: waitPrev.name, documentName: env.documentName, senderName: env.senderName, recipientName: rec.name, order: rec.order };
      }
    }

    if (rec.status === "signed") {
      return { status: "already_signed", documentName: env.documentName, senderName: env.senderName, recipientName: rec.name, signedAt: rec.signedAt, envelopeStatus: env.status, completedPdfBase64: env.completedPdfBase64 || env.pdfBase64 };
    }
    if (rec.status === "declined") {
      return { status: "declined", documentName: env.documentName, senderName: env.senderName, recipientName: rec.name, declineReason: rec.declineReason };
    }
    if (rec.otpRequired && !rec.otpVerified) {
      return { status: "otp_required", documentName: env.documentName, senderName: env.senderName, recipientName: rec.name, maskedPhone: `${rec.e164.slice(0, 4)}••••${rec.e164.slice(-3)}`, expiresAt: env.expiresAt };
    }

    return {
      status: "ready",
      transport: "local",
      envelopeId: env.envelopeId,
      documentName: env.documentName,
      senderName: env.senderName,
      expiresAt: env.expiresAt,
      recipient: { recipientId: rec.recipientId, name: rec.name, maskedPhone: `${rec.e164.slice(0, 4)}••••${rec.e164.slice(-3)}`, order: rec.order },
      fields: (env.fields || []).filter((f) => f.recipientId === rec.recipientId),
      pdfBase64: env.completedPdfBase64 || env.pdfBase64,
    };
  }

  async function verifyRecipientOtp(token, otp) {
    const apiRes = await tryApiPost({ action: "verify_otp", token, otp });
    if (apiRes.available) {
      if (!apiRes.ok) throw new Error(apiRes.data?.error || "Incorrect OTP.");
      return true;
    }
    const ref = await idbGet(STORE_TOKENS, token);
    const env = ref ? await idbGet(STORE_ENVS, ref.envelopeId) : null;
    const rec = env?.recipients.find((r) => r.recipientId === ref.recipientId);
    if (!rec) throw new Error("Invalid session.");
    if ((rec.otpAttempts || 0) >= 5) throw new Error("Maximum OTP attempts exceeded.");
    rec.otpAttempts = (rec.otpAttempts || 0) + 1;
    const calc = await sha256Hex(`${rec.otpSalt}:${String(otp || "").trim()}`);
    if (calc !== rec.otpHash) {
      await idbPut(STORE_ENVS, env);
      throw new Error(`Incorrect verification code (${5 - rec.otpAttempts} attempt(s) left).`);
    }
    rec.otpVerified = true;
    await idbPut(STORE_ENVS, env);
    return true;
  }

  async function submitRecipientSignature(token, signedPdfBase64) {
    const apiRes = await tryApiPost({ action: "submit_signature", token, signedPdfBase64 });
    if (apiRes.available) {
      if (!apiRes.ok) throw new Error(apiRes.data?.error || "Failed to submit signature.");
      return apiRes.data;
    }
    const ref = await idbGet(STORE_TOKENS, token);
    const env = ref ? await idbGet(STORE_ENVS, ref.envelopeId) : null;
    const rec = env?.recipients.find((r) => r.recipientId === ref.recipientId);
    if (!rec) throw new Error("Session not found.");
    if (rec.status === "signed") throw new Error("Already signed.");

    rec.status = "signed";
    rec.signedAt = Date.now();
    env.completedPdfBase64 = signedPdfBase64;
    env.status = env.recipients.every((r) => r.status === "signed") ? "completed" : "in_progress";
    if (env.status === "completed") env.completedAt = Date.now();
    await idbPut(STORE_ENVS, env);
    return { ok: true, envelopeStatus: env.status, signedAt: rec.signedAt };
  }

  async function declineRecipientSigning(token, reason) {
    const apiRes = await tryApiPost({ action: "decline", token, reason });
    if (apiRes.available) {
      if (!apiRes.ok) throw new Error(apiRes.data?.error || "Could not record decline.");
      return true;
    }
    const ref = await idbGet(STORE_TOKENS, token);
    const env = ref ? await idbGet(STORE_ENVS, ref.envelopeId) : null;
    const rec = env?.recipients.find((r) => r.recipientId === ref.recipientId);
    if (!rec) throw new Error("Session not found.");
    rec.status = "declined";
    rec.declinedAt = Date.now();
    rec.declineReason = reason || "No reason provided";
    env.status = "declined";
    await idbPut(STORE_ENVS, env);
    return true;
  }

  NS.COUNTRY_CODES = COUNTRY_CODES;
  NS.validatePhone = validatePhone;
  NS.buildDefaultMessage = buildDefaultMessage;
  NS.buildWhatsAppClickToChatUrl = buildWhatsAppClickToChatUrl;
  NS.buildSigningLink = buildSigningLink;
  NS.uint8ToBase64 = uint8ToBase64;
  NS.base64ToUint8 = base64ToUint8;
  NS.createEnvelope = createEnvelope;
  NS.loadRecipientSession = loadRecipientSession;
  NS.verifyRecipientOtp = verifyRecipientOtp;
  NS.submitRecipientSignature = submitRecipientSignature;
  NS.declineRecipientSigning = declineRecipientSigning;
})(typeof window !== "undefined" ? window : globalThis);

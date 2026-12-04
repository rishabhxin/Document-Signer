/**
 * Open Sign — Sign via WhatsApp Serverless API (Streamlined Method A)
 * Route: /api/whatsapp-sign
 *
 * Handles:
 * - Envelope creation with cryptographically secure recipient-bound signing tokens
 * - Multi-signer Parallel & Sequential signing order
 * - Optional 6-digit OTP verification (salted SHA-256, max 5 attempts)
 * - Configurable link expiry & single-use token protection after signing
 * - IP rate limiting & optional Vercel KV / Upstash Redis persistence
 */

const crypto = require("crypto");

const MEM_ENVS = globalThis.__openSignWaEnvs || (globalThis.__openSignWaEnvs = new Map());
const MEM_TOKENS = globalThis.__openSignWaTokens || (globalThis.__openSignWaTokens = new Map());
const RATE_MAP = globalThis.__openSignWaRate || (globalThis.__openSignWaRate = new Map());

const MAX_OTP_ATTEMPTS = 5;

function randToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString("base64url");
}

function hashOtp(salt, code) {
  return crypto.createHash("sha256").update(`${salt}:${String(code || "").trim()}`).digest("hex");
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function cleanStr(v, max = 180) {
  return String(v || "").replace(/[<>]/g, "").trim().slice(0, max);
}

function cleanPhone(countryCode, phone) {
  const cc = String(countryCode || "").replace(/[^\d]/g, "").slice(0, 4);
  const num = String(phone || "").replace(/[^\d]/g, "").slice(0, 15);
  return { cc, num, e164: cc && num ? `+${cc}${num}` : "", digits: `${cc}${num}` };
}

function maskPhone(e164) {
  if (!e164 || e164.length < 6) return e164 || "";
  return e164.slice(0, 4) + "••••" + e164.slice(-3);
}

function getClientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  return (Array.isArray(xf) ? xf[0] : String(xf || "")).split(",")[0].trim() || "unknown";
}

function checkRateLimit(ip, bucket, maxReq, windowMs) {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const rec = RATE_MAP.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > rec.resetAt) {
    rec.count = 0;
    rec.resetAt = now + windowMs;
  }
  rec.count += 1;
  RATE_MAP.set(key, rec);
  return rec.count <= maxReq;
}

async function storeGet(key) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (url && token) {
    try {
      const r = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (r.ok) {
        const j = await r.json();
        if (j && j.result) return JSON.parse(j.result);
      }
    } catch (_) {}
  }
  if (key.startsWith("waenv:")) return MEM_ENVS.get(key) || null;
  if (key.startsWith("watok:")) return MEM_TOKENS.get(key) || null;
  return null;
}

async function storeSet(key, val, ttlSec = 30 * 86400) {
  if (key.startsWith("waenv:")) MEM_ENVS.set(key, val);
  else if (key.startsWith("watok:")) MEM_TOKENS.set(key, val);

  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (url && token) {
    try {
      await fetch(`${url}/set/${encodeURIComponent(key)}?EX=${Math.max(300, Math.floor(ttlSec))}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(JSON.stringify(val)),
      });
    } catch (_) {}
  }
}

function isSequentialBlocked(env, rec) {
  if (env.signingOrder !== "sequential") return null;
  const earlier = env.recipients.filter((r) => r.order < rec.order).sort((a, b) => a.order - b.order);
  return earlier.find((r) => r.status !== "signed") || null;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const ip = getClientIp(req);
  if (!checkRateLimit(ip, "global", 180, 60 * 1000)) {
    return res.status(429).json({ error: "Rate limit exceeded. Please wait a moment and try again." });
  }

  try {
    if (req.method === "GET") {
      const { action, token } = req.query || {};
      if (action !== "session" || !token) {
        return res.status(400).json({ error: "Invalid signing request." });
      }
      if (!checkRateLimit(ip, "session", 60, 60 * 1000)) {
        return res.status(429).json({ error: "Too many signing link lookups." });
      }

      const tokRef = await storeGet(`watok:${token}`);
      if (!tokRef) return res.status(404).json({ error: "This signing link is invalid or no longer exists." });

      const env = await storeGet(`waenv:${tokRef.envelopeId}`);
      if (!env) return res.status(404).json({ error: "Document session not found." });

      const rec = env.recipients.find((r) => r.recipientId === tokRef.recipientId && r.token === token);
      if (!rec) return res.status(403).json({ error: "Invalid recipient token binding." });

      if (env.expiresAt && Date.now() > env.expiresAt && rec.status !== "signed") {
        return res.status(410).json({ error: "This signing link has expired.", status: "expired" });
      }

      const waitingOn = isSequentialBlocked(env, rec);
      if (waitingOn && rec.status !== "signed" && rec.status !== "declined") {
        return res.status(200).json({
          status: "waiting_turn",
          waitingForName: waitingOn.name,
          documentName: env.documentName,
          senderName: env.senderName,
          recipientName: rec.name,
          order: rec.order,
        });
      }

      if (rec.status === "signed") {
        return res.status(200).json({
          status: "already_signed",
          documentName: env.documentName,
          senderName: env.senderName,
          recipientName: rec.name,
          signedAt: rec.signedAt,
          envelopeStatus: env.status,
          completedPdfBase64: env.completedPdfBase64 || env.pdfBase64,
        });
      }

      if (rec.status === "declined") {
        return res.status(200).json({
          status: "declined",
          documentName: env.documentName,
          senderName: env.senderName,
          recipientName: rec.name,
          declineReason: rec.declineReason,
        });
      }

      if (rec.otpRequired && !rec.otpVerified) {
        return res.status(200).json({
          status: "otp_required",
          documentName: env.documentName,
          senderName: env.senderName,
          recipientName: rec.name,
          maskedPhone: maskPhone(rec.e164),
          expiresAt: env.expiresAt,
        });
      }

      const recipientFields = (env.fields || []).filter((f) => f.recipientId === rec.recipientId);
      return res.status(200).json({
        status: "ready",
        envelopeId: env.envelopeId,
        documentName: env.documentName,
        senderName: env.senderName,
        expiresAt: env.expiresAt,
        recipient: {
          recipientId: rec.recipientId,
          name: rec.name,
          maskedPhone: maskPhone(rec.e164),
          order: rec.order,
        },
        fields: recipientFields,
        pdfBase64: env.completedPdfBase64 || env.pdfBase64,
      });
    }

    if (req.method !== "POST") {
      return res.status(405).json({ error: "Method not allowed." });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const { action } = body;

    if (action === "create") {
      if (!checkRateLimit(ip, "create", 25, 10 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many links created recently. Please wait." });
      }
      const { documentName, senderName, pdfBase64, recipients, fields, signingOrder, expiryHours, otpEnabled } = body;
      if (!pdfBase64 || typeof pdfBase64 !== "string" || pdfBase64.length < 40) {
        return res.status(400).json({ error: "Valid PDF document data is required." });
      }
      if (pdfBase64.length > 4.2 * 1024 * 1024) {
        return res.status(413).json({ error: "PDF exceeds serverless size limit (3 MB raw). Compress it first with Open Sign PDF Compressor." });
      }
      if (!Array.isArray(recipients) || recipients.length === 0 || recipients.length > 10) {
        return res.status(400).json({ error: "Add between 1 and 10 recipients." });
      }

      const envelopeId = `env_${crypto.randomBytes(6).toString("hex")}`;
      const now = Date.now();
      const expHrs = Number(expiryHours) > 0 ? Math.min(720, Number(expiryHours)) : 0;
      const expiresAt = expHrs ? now + expHrs * 3600 * 1000 : null;

      const builtRecipients = [];
      const senderOtps = {};

      for (let i = 0; i < recipients.length; i++) {
        const raw = recipients[i];
        const ph = cleanPhone(raw.countryCode, raw.phone);
        if (!raw.name || !ph.digits || ph.digits.length < 8 || ph.digits.length > 15) {
          return res.status(400).json({ error: `Invalid WhatsApp mobile number for recipient #${i + 1}.` });
        }
        const recId = cleanStr(raw.recipientId || `rec_${i + 1}`, 32);
        const token = randToken(24);
        const useOtp = Boolean(otpEnabled);
        const otpPlain = useOtp ? generateOtp() : "";
        const otpSalt = useOtp ? crypto.randomBytes(8).toString("hex") : "";
        if (useOtp) senderOtps[recId] = otpPlain;

        builtRecipients.push({
          recipientId: recId,
          name: cleanStr(raw.name, 80),
          countryCode: ph.cc,
          phone: ph.num,
          e164: ph.e164,
          digits: ph.digits,
          order: Number(raw.order) || i + 1,
          token,
          status: "pending",
          otpRequired: useOtp,
          otpSalt,
          otpHash: useOtp ? hashOtp(otpSalt, otpPlain) : "",
          otpAttempts: 0,
          otpVerified: false,
          signedAt: null,
          declinedAt: null,
          declineReason: "",
        });
      }

      const env = {
        envelopeId,
        documentName: cleanStr(documentName || "Document.pdf", 140),
        senderName: cleanStr(senderName || "Open Sign Sender", 80),
        signingOrder: signingOrder === "sequential" ? "sequential" : "parallel",
        otpEnabled: Boolean(otpEnabled),
        createdAt: now,
        expiresAt,
        completedAt: null,
        status: "pending",
        pdfBase64,
        completedPdfBase64: null,
        fields: Array.isArray(fields) ? fields.slice(0, 120) : [],
        recipients: builtRecipients,
      };

      const ttlSec = expiresAt ? Math.max(86400, Math.ceil((expiresAt - now) / 1000) + 86400) : 30 * 86400;
      await storeSet(`waenv:${envelopeId}`, env, ttlSec);
      for (const r of env.recipients) {
        await storeSet(`watok:${r.token}`, { envelopeId, recipientId: r.recipientId }, ttlSec);
      }

      return res.status(201).json({
        envelope: {
          envelopeId: env.envelopeId,
          documentName: env.documentName,
          senderName: env.senderName,
          signingOrder: env.signingOrder,
          expiresAt: env.expiresAt,
          recipients: env.recipients.map((r) => ({
            recipientId: r.recipientId,
            name: r.name,
            countryCode: r.countryCode,
            phone: r.phone,
            e164: r.e164,
            digits: r.digits,
            order: r.order,
            token: r.token,
          })),
        },
        senderOtps,
      });
    }

    if (action === "verify_otp") {
      if (!checkRateLimit(ip, "otp", 15, 5 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many OTP attempts. Please wait 5 minutes." });
      }
      const tokRef = await storeGet(`watok:${body.token}`);
      if (!tokRef) return res.status(404).json({ error: "Invalid link." });
      const env = await storeGet(`waenv:${tokRef.envelopeId}`);
      if (!env) return res.status(404).json({ error: "Document session not found." });
      const rec = env.recipients.find((r) => r.recipientId === tokRef.recipientId && r.token === body.token);
      if (!rec) return res.status(403).json({ error: "Invalid token." });
      if (rec.otpAttempts >= MAX_OTP_ATTEMPTS) {
        return res.status(429).json({ error: "Maximum OTP attempts exceeded. Ask the sender for a new link." });
      }
      rec.otpAttempts += 1;
      if (hashOtp(rec.otpSalt, body.otp) !== rec.otpHash) {
        await storeSet(`waenv:${env.envelopeId}`, env);
        return res.status(401).json({ error: `Incorrect verification code (${MAX_OTP_ATTEMPTS - rec.otpAttempts} attempt(s) left).` });
      }
      rec.otpVerified = true;
      await storeSet(`waenv:${env.envelopeId}`, env);
      return res.status(200).json({ ok: true });
    }

    if (action === "submit_signature") {
      if (!checkRateLimit(ip, "submit", 20, 5 * 60 * 1000)) {
        return res.status(429).json({ error: "Too many submission attempts." });
      }
      const tokRef = await storeGet(`watok:${body.token}`);
      if (!tokRef) return res.status(404).json({ error: "Invalid signing link." });
      const env = await storeGet(`waenv:${tokRef.envelopeId}`);
      if (!env) return res.status(404).json({ error: "Document session not found." });
      const rec = env.recipients.find((r) => r.recipientId === tokRef.recipientId && r.token === body.token);
      if (!rec) return res.status(403).json({ error: "Token mismatch." });
      if (env.expiresAt && Date.now() > env.expiresAt) return res.status(410).json({ error: "This signing link has expired." });
      if (rec.status === "signed") return res.status(409).json({ error: "This signing link has already been used." });
      if (rec.otpRequired && !rec.otpVerified) return res.status(403).json({ error: "OTP verification required." });
      if (isSequentialBlocked(env, rec)) return res.status(409).json({ error: "Waiting for an earlier signer first." });
      if (!body.signedPdfBase64 || typeof body.signedPdfBase64 !== "string") {
        return res.status(400).json({ error: "Signed PDF data missing." });
      }

      rec.status = "signed";
      rec.signedAt = Date.now();
      env.completedPdfBase64 = body.signedPdfBase64;
      env.status = env.recipients.every((r) => r.status === "signed") ? "completed" : "in_progress";
      if (env.status === "completed") env.completedAt = Date.now();

      await storeSet(`waenv:${env.envelopeId}`, env);
      return res.status(200).json({ ok: true, envelopeStatus: env.status, signedAt: rec.signedAt });
    }

    if (action === "decline") {
      const tokRef = await storeGet(`watok:${body.token}`);
      if (!tokRef) return res.status(404).json({ error: "Invalid link." });
      const env = await storeGet(`waenv:${tokRef.envelopeId}`);
      if (!env) return res.status(404).json({ error: "Document session not found." });
      const rec = env.recipients.find((r) => r.recipientId === tokRef.recipientId && r.token === body.token);
      if (!rec || rec.status === "signed") return res.status(400).json({ error: "Cannot decline after signing." });

      rec.status = "declined";
      rec.declinedAt = Date.now();
      rec.declineReason = cleanStr(body.reason || "No reason provided", 240);
      env.status = "declined";
      await storeSet(`waenv:${env.envelopeId}`, env);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: "Unknown action." });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Server error processing WhatsApp signing request." });
  }
};

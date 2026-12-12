/**
 * OpenDocs by Open Sign — Document Storage, Auth, RBAC Sharing & Real-Time Presence API
 * Deployed automatically by Vercel at /api/open-docs
 *
 * Supports:
 * - Salted PBKDF2-SHA256 user accounts, sessions, full data export & account deletion
 * - Persistent documents with server-enforced RBAC (owner, editor, commenter, viewer)
 * - Share links, collaborator invites, and immediate access revocation
 * - Comments, threaded replies, @mentions, and version snapshots (auto + named)
 * - Live collaborator presence & cursor telemetry with IP rate limiting
 * - Automatic Vercel KV / Upstash Redis backing when KV_REST_API_URL & KV_REST_API_TOKEN are set
 */

const crypto = require("crypto");

const MEM_STORE = globalThis.__openDocsStore || (globalThis.__openDocsStore = new Map());
const RATE_MAP = globalThis.__openDocsRate || (globalThis.__openDocsRate = new Map());
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT = 300;

function randId(bytes = 12) {
  return crypto.randomBytes(bytes).toString("base64url");
}

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(String(password), salt, 12000, 32, "sha256").toString("hex");
}

function cleanStr(v, max = 240) {
  return String(v ?? "").replace(/[<>]/g, "").trim().slice(0, max);
}

function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  return (Array.isArray(fwd) ? fwd[0] : String(fwd || "")).split(",")[0].trim() || "anon";
}

function checkRateLimit(ip) {
  const now = Date.now();
  const rec = RATE_MAP.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > rec.resetAt) {
    rec.count = 0;
    rec.resetAt = now + RATE_WINDOW_MS;
  }
  rec.count += 1;
  RATE_MAP.set(ip, rec);
  return rec.count <= RATE_LIMIT;
}

async function kvGet(key) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return MEM_STORE.get(key) || null;
  try {
    const r = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return MEM_STORE.get(key) || null;
    const j = await r.json();
    return j?.result ? JSON.parse(j.result) : null;
  } catch (_) {
    return MEM_STORE.get(key) || null;
  }
}

async function kvSet(key, value) {
  MEM_STORE.set(key, value);
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return;
  try {
    await fetch(`${url}/set/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(value)),
    });
  } catch (_) {}
}

async function kvDel(key) {
  MEM_STORE.delete(key);
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return;
  try {
    await fetch(`${url}/del/${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (_) {}
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

async function getAuthUser(req) {
  const auth = String(req.headers.authorization || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;
  const sess = await kvGet(`od:sess:${token}`);
  if (!sess || sess.expiresAt < Date.now()) return null;
  const user = await kvGet(`od:user:${sess.email}`);
  if (!user) return null;
  return { email: user.email, name: user.name, id: user.id, token };
}

function resolveDocRole(doc, user, shareToken) {
  if (!doc) return null;
  if (user && doc.ownerEmail && doc.ownerEmail === user.email) return "owner";
  if (user && Array.isArray(doc.collaborators)) {
    const col = doc.collaborators.find((c) => c.email === user.email);
    if (col) return col.role;
  }
  if (doc.shareLink?.enabled && shareToken && doc.shareLink.token === shareToken) {
    return doc.shareLink.role || "viewer";
  }
  if (!doc.ownerEmail && doc.publicLocalAccess) return "editor";
  return null;
}

function canEdit(role) {
  return role === "owner" || role === "editor";
}

function canComment(role) {
  return role === "owner" || role === "editor" || role === "commenter";
}

module.exports = async (req, res) => {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");

  if (!checkRateLimit(getClientIp(req))) {
    return sendJson(res, 429, { error: "Too many requests. Please slow down." });
  }

  const method = (req.method || "GET").toUpperCase();
  let body = {};
  if (method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE") {
    if (typeof req.body === "object" && req.body !== null) {
      body = req.body;
    } else if (typeof req.body === "string" && req.body.trim()) {
      try {
        body = JSON.parse(req.body);
      } catch (_) {
        return sendJson(res, 400, { error: "Invalid JSON payload." });
      }
    }
  }

  const query = req.query || {};
  const action = cleanStr(query.action || body.action || "", 40).toLowerCase();
  const user = await getAuthUser(req);

  /* ==================== 1. AUTHENTICATION ==================== */
  if (action === "signup" && method === "POST") {
    const email = cleanStr(body.email, 120).toLowerCase();
    const name = cleanStr(body.name, 80) || email.split("@")[0];
    const password = String(body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendJson(res, 400, { error: "Enter a valid email address." });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: "Password must be at least 6 characters." });
    }
    const existing = await kvGet(`od:user:${email}`);
    if (existing) {
      return sendJson(res, 409, { error: "An account with this email already exists." });
    }
    const salt = randId(16);
    const newUser = {
      id: `usr_${randId(8)}`,
      email,
      name,
      salt,
      pwHash: hashPassword(password, salt),
      docIds: [],
      createdAt: Date.now(),
    };
    await kvSet(`od:user:${email}`, newUser);
    const token = randId(24);
    await kvSet(`od:sess:${token}`, { email, expiresAt: Date.now() + 30 * 86400 * 1000 });
    return sendJson(res, 201, {
      token,
      user: { id: newUser.id, email: newUser.email, name: newUser.name },
    });
  }

  if (action === "login" && method === "POST") {
    const email = cleanStr(body.email, 120).toLowerCase();
    const password = String(body.password || "");
    const u = await kvGet(`od:user:${email}`);
    if (!u || hashPassword(password, u.salt) !== u.pwHash) {
      return sendJson(res, 401, { error: "Invalid email or password." });
    }
    const token = randId(24);
    await kvSet(`od:sess:${token}`, { email, expiresAt: Date.now() + 30 * 86400 * 1000 });
    return sendJson(res, 200, {
      token,
      user: { id: u.id, email: u.email, name: u.name },
    });
  }

  if (action === "me") {
    if (!user) return sendJson(res, 200, { authenticated: false, user: null });
    return sendJson(res, 200, {
      authenticated: true,
      user: { id: user.id, email: user.email, name: user.name },
    });
  }

  if (action === "logout" && method === "POST") {
    if (user?.token) await kvDel(`od:sess:${user.token}`);
    return sendJson(res, 200, { ok: true });
  }

  if (action === "export-account" && user) {
    const u = await kvGet(`od:user:${user.email}`);
    const docs = [];
    for (const id of u?.docIds || []) {
      const d = await kvGet(`od:doc:${id}`);
      if (d) docs.push(d);
    }
    return sendJson(res, 200, {
      exportedAt: new Date().toISOString(),
      user: { id: user.id, email: user.email, name: user.name },
      documents: docs,
    });
  }

  if (action === "delete-account" && method === "POST") {
    if (!user) return sendJson(res, 401, { error: "Authentication required." });
    const u = await kvGet(`od:user:${user.email}`);
    for (const id of u?.docIds || []) {
      const d = await kvGet(`od:doc:${id}`);
      if (d && d.ownerEmail === user.email) await kvDel(`od:doc:${id}`);
    }
    await kvDel(`od:user:${user.email}`);
    await kvDel(`od:sess:${user.token}`);
    return sendJson(res, 200, { deleted: true });
  }

  /* ==================== 2. DOCUMENT CRUD & RBAC ==================== */
  if (action === "list") {
    if (!user) return sendJson(res, 200, { documents: [] });
    const u = await kvGet(`od:user:${user.email}`);
    const list = [];
    for (const id of u?.docIds || []) {
      const d = await kvGet(`od:doc:${id}`);
      if (!d) continue;
      list.push({
        id: d.id,
        title: d.title,
        ownerName: d.ownerName,
        ownerEmail: d.ownerEmail,
        updatedAt: d.updatedAt,
        createdAt: d.createdAt,
        starred: Boolean(d.starred),
        trashed: Boolean(d.trashed),
        folder: d.folder || "My Documents",
        wordCount: d.wordCount || 0,
        shared: Boolean(d.shareLink?.enabled || (d.collaborators || []).length > 0),
        role: resolveDocRole(d, user, null),
        previewText: d.previewText || "",
      });
    }
    return sendJson(res, 200, { documents: list });
  }

  if (action === "get") {
    const id = cleanStr(query.id || body.id, 64);
    const shareToken = cleanStr(query.share || body.share, 64);
    if (!id) return sendJson(res, 400, { error: "Document id is required." });
    const doc = await kvGet(`od:doc:${id}`);
    if (!doc) return sendJson(res, 404, { error: "Document not found." });
    const role = resolveDocRole(doc, user, shareToken);
    if (!role) return sendJson(res, 403, { error: "Access denied. Request permission from the document owner." });
    return sendJson(res, 200, { document: doc, role });
  }

  if (action === "save" && method === "POST") {
    const incoming = body.document || {};
    const id = cleanStr(incoming.id, 64) || `doc_${randId(9)}`;
    const shareToken = cleanStr(body.share, 64);
    const existing = await kvGet(`od:doc:${id}`);

    if (existing) {
      const role = resolveDocRole(existing, user, shareToken);
      if (!canEdit(role)) {
        return sendJson(res, 403, { error: "You have read-only or comment-only access to this document." });
      }
    }

    const now = Date.now();
    const saved = {
      id,
      title: cleanStr(incoming.title, 180) || "Untitled document",
      html: String(incoming.html || "").slice(0, 2 * 1024 * 1024),
      pageSetup: incoming.pageSetup || existing?.pageSetup || {},
      headerHtml: String(incoming.headerHtml || "").slice(0, 8000),
      footerHtml: String(incoming.footerHtml || "").slice(0, 8000),
      previewText: cleanStr(incoming.previewText, 240),
      wordCount: Number(incoming.wordCount) || 0,
      starred: Boolean(incoming.starred),
      trashed: Boolean(incoming.trashed),
      folder: cleanStr(incoming.folder, 60) || "My Documents",
      ownerEmail: existing ? existing.ownerEmail : user ? user.email : null,
      ownerName: existing ? existing.ownerName : user ? user.name : cleanStr(incoming.ownerName, 60) || "You",
      publicLocalAccess: existing ? existing.publicLocalAccess : !user,
      collaborators: existing?.collaborators || [],
      shareLink: existing?.shareLink || { enabled: false, token: randId(16), role: "viewer" },
      comments: Array.isArray(incoming.comments) ? incoming.comments.slice(0, 200) : existing?.comments || [],
      versions: existing?.versions || [],
      presence: existing?.presence || {},
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      revision: (existing?.revision || 0) + 1,
    };

    if (body.createVersion) {
      saved.versions.unshift({
        id: `ver_${randId(6)}`,
        name: cleanStr(body.versionName, 80) || null,
        savedAt: now,
        author: user?.name || saved.ownerName || "You",
        wordCount: saved.wordCount,
        html: saved.html,
      });
      saved.versions = saved.versions.slice(0, 25);
    }

    await kvSet(`od:doc:${id}`, saved);

    if (user) {
      const u = await kvGet(`od:user:${user.email}`);
      if (u && !u.docIds.includes(id)) {
        u.docIds.unshift(id);
        await kvSet(`od:user:${user.email}`, u);
      }
    }

    return sendJson(res, 200, {
      ok: true,
      id: saved.id,
      revision: saved.revision,
      updatedAt: saved.updatedAt,
      versionsCount: saved.versions.length,
    });
  }

  /* ==================== 3. SHARING, COLLABORATORS & REVOCATION ==================== */
  if (action === "share" && method === "POST") {
    const id = cleanStr(body.id, 64);
    const doc = await kvGet(`od:doc:${id}`);
    if (!doc) return sendJson(res, 404, { error: "Document not found." });
    const role = resolveDocRole(doc, user, body.share);
    if (role !== "owner" && !(role === "editor" && !doc.ownerEmail)) {
      return sendJson(res, 403, { error: "Only the document owner can modify sharing permissions." });
    }

    if (body.inviteEmail) {
      const email = cleanStr(body.inviteEmail, 120).toLowerCase();
      const inviteRole = ["viewer", "commenter", "editor"].includes(body.inviteRole) ? body.inviteRole : "viewer";
      doc.collaborators = (doc.collaborators || []).filter((c) => c.email !== email);
      doc.collaborators.push({ email, role: inviteRole, addedAt: Date.now() });
      const targetUser = await kvGet(`od:user:${email}`);
      if (targetUser && !targetUser.docIds.includes(id)) {
        targetUser.docIds.unshift(id);
        await kvSet(`od:user:${email}`, targetUser);
      }
    }

    if (body.removeEmail) {
      const rm = cleanStr(body.removeEmail, 120).toLowerCase();
      doc.collaborators = (doc.collaborators || []).filter((c) => c.email !== rm);
    }

    if (typeof body.linkEnabled === "boolean") {
      doc.shareLink = {
        enabled: body.linkEnabled,
        token: body.rotateToken ? randId(16) : doc.shareLink?.token || randId(16),
        role: ["viewer", "commenter", "editor"].includes(body.linkRole) ? body.linkRole : doc.shareLink?.role || "viewer",
      };
    }

    doc.updatedAt = Date.now();
    await kvSet(`od:doc:${id}`, doc);
    return sendJson(res, 200, {
      ok: true,
      collaborators: doc.collaborators,
      shareLink: doc.shareLink,
    });
  }

  /* ==================== 4. COMMENTS & LIVE PRESENCE SYNC ==================== */
  if (action === "comment" && method === "POST") {
    const id = cleanStr(body.id, 64);
    const doc = await kvGet(`od:doc:${id}`);
    if (!doc) return sendJson(res, 404, { error: "Document not found." });
    const role = resolveDocRole(doc, user, body.share);
    if (!canComment(role)) {
      return sendJson(res, 403, { error: "Comment permission required." });
    }
    doc.comments = Array.isArray(body.comments) ? body.comments.slice(0, 200) : doc.comments;
    doc.updatedAt = Date.now();
    await kvSet(`od:doc:${id}`, doc);
    return sendJson(res, 200, { ok: true, comments: doc.comments });
  }

  if (action === "presence" && method === "POST") {
    const id = cleanStr(body.id, 64);
    const doc = await kvGet(`od:doc:${id}`);
    if (!doc) return sendJson(res, 404, { error: "Document not found." });
    const role = resolveDocRole(doc, user, body.share);
    if (!role) return sendJson(res, 403, { error: "Access denied." });

    const clientId = cleanStr(body.clientId, 48) || randId(6);
    const now = Date.now();
    doc.presence = doc.presence || {};
    doc.presence[clientId] = {
      name: cleanStr(body.name, 50) || user?.name || "Guest",
      color: cleanStr(body.color, 16) || "#0F766E",
      cursorOffset: Number(body.cursorOffset) || 0,
      role,
      seenAt: now,
    };

    // Prune stale collaborators (> 25 seconds inactive)
    Object.keys(doc.presence).forEach((k) => {
      if (now - (doc.presence[k]?.seenAt || 0) > 25000) delete doc.presence[k];
    });
    await kvSet(`od:doc:${id}`, doc);

    const sinceRev = Number(body.revision) || 0;
    return sendJson(res, 200, {
      ok: true,
      presence: doc.presence,
      revision: doc.revision || 1,
      updatedHtml: doc.revision > sinceRev ? doc.html : null,
      comments: doc.comments || [],
    });
  }

  return sendJson(res, 400, { error: "Unsupported OpenDocs API action." });
};

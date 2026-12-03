/**
 * Open Sign — Collaborative Whiteboard Serverless Room & Sync API
 * Deployed automatically by Vercel at /api/whiteboard
 *
 * Responsibilities:
 * - Room creation & 24-hour TTL expiry for anonymous rooms
 * - Optional password protection (SHA-256 salted verification)
 * - Rate-limiting per IP to prevent abuse
 * - Host-controlled room lock, permissions, & session deletion
 * - Operation log (CRDT LWW object sync), live cursors, chat, reactions, and snapshots
 * - Optional Upstash / Vercel KV persistence when KV_REST_API_URL & KV_REST_API_TOKEN are set
 */

const crypto = require("crypto");

const ROOM_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_PARTICIPANTS = 30;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT = 240;

// Warm-instance in-memory store (automatically backed by Vercel KV when configured)
const memRooms = globalThis.__openSignWbRooms || (globalThis.__openSignWbRooms = new Map());
const rateMap = globalThis.__openSignWbRate || (globalThis.__openSignWbRate = new Map());

function hashPassword(roomId, password) {
  if (!password) return "";
  return crypto.createHash("sha256").update(`${roomId}:${String(password)}`).digest("hex");
}

function cleanRoomId(id) {
  return String(id || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  return (Array.isArray(fwd) ? fwd[0] : String(fwd || "")).split(",")[0].trim() || "anon";
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = rateMap.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + RATE_WINDOW_MS;
  }
  entry.count += 1;
  rateMap.set(ip, entry);
  return entry.count <= RATE_LIMIT;
}

async function kvGet(key) {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return memRooms.get(key) || null;
  try {
    const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    return json?.result ? JSON.parse(json.result) : null;
  } catch (_) {
    return memRooms.get(key) || null;
  }
}

async function kvSet(key, val) {
  memRooms.set(key, val);
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return;
  try {
    await fetch(`${url}/set/${encodeURIComponent(key)}?EX=${Math.floor(ROOM_TTL_MS / 1000)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(JSON.stringify(val)),
    });
  } catch (_) {}
}

async function kvDel(key) {
  memRooms.delete(key);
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

function pruneStaleParticipants(room) {
  const cutoff = Date.now() - 45000;
  for (const [uid, p] of Object.entries(room.participants || {})) {
    if ((p.lastSeen || 0) < cutoff) delete room.participants[uid];
  }
}

function applyOpToRoom(room, op) {
  if (!op || !op.opId) return;
  if (room.seenOpIds.includes(op.opId)) return; // Idempotent duplicate handling
  room.seenOpIds.push(op.opId);
  if (room.seenOpIds.length > 800) room.seenOpIds.shift();

  room.seq += 1;
  const stamped = { ...op, seq: room.seq, serverTs: Date.now() };
  room.ops.push(stamped);
  if (room.ops.length > 600) room.ops.shift();

  if (op.kind === "upsert" && op.object?.id) {
    const existing = room.objects[op.object.id];
    if (!existing || (op.object.updatedAt || 0) >= (existing.updatedAt || 0)) {
      room.objects[op.object.id] = op.object;
    }
  } else if (op.kind === "delete" && Array.isArray(op.ids)) {
    for (const id of op.ids) delete room.objects[id];
  } else if (op.kind === "clear") {
    room.objects = {};
  } else if (op.kind === "meta" && op.meta) {
    room.title = op.meta.title ?? room.title;
    room.background = op.meta.background ?? room.background;
  } else if (op.kind === "chat" && op.message) {
    room.chat.push(op.message);
    if (room.chat.length > 200) room.chat.shift();
  } else if (op.kind === "comment" && op.comment) {
    room.comments[op.comment.id] = op.comment;
  } else if (op.kind === "presenter" && op.presenter) {
    room.presenter = op.presenter;
  } else if (op.kind === "timer" && op.timer) {
    room.timer = op.timer;
  } else if (op.kind === "announce" && op.text) {
    room.announcement = { text: String(op.text).slice(0, 200), at: Date.now() };
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: "Too many requests. Please wait a moment." });
  }

  try {
    if (req.method === "GET") {
      const roomId = cleanRoomId(req.query.room);
      const since = Math.max(0, parseInt(req.query.since, 10) || 0);
      const userId = String(req.query.userId || "").slice(0, 40);
      const password = String(req.query.password || "");

      if (!roomId) return res.status(400).json({ error: "Room code is required." });
      const room = await kvGet(`wb:${roomId}`);
      if (!room) return res.status(404).json({ error: "Room not found or expired." });
      if (Date.now() > room.expiresAt) {
        await kvDel(`wb:${roomId}`);
        return res.status(410).json({ error: "This room has expired." });
      }
      if (room.passwordHash && hashPassword(roomId, password) !== room.passwordHash) {
        return res.status(401).json({ error: "Password required.", passwordRequired: true });
      }

      pruneStaleParticipants(room);
      if (userId && room.participants[userId]) {
        room.participants[userId].lastSeen = Date.now();
      }

      const deltaOps = since > 0 ? room.ops.filter((o) => o.seq > since) : [];
      const needsFull = since === 0 || (room.ops.length > 0 && since < room.ops[0].seq - 1);

      return res.status(200).json({
        roomId: room.roomId,
        title: room.title,
        background: room.background,
        locked: room.locked,
        defaultRole: room.defaultRole,
        hostId: room.hostId,
        seq: room.seq,
        expiresAt: room.expiresAt,
        participants: room.participants,
        presenter: room.presenter,
        timer: room.timer,
        announcement: room.announcement,
        fullState: needsFull ? { objects: room.objects, chat: room.chat, comments: room.comments } : null,
        ops: needsFull ? [] : deltaOps,
      });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const action = body.action;
      const roomId = cleanRoomId(body.roomId);
      const userId = String(body.userId || "").slice(0, 40);

      if (!roomId) return res.status(400).json({ error: "Valid roomId is required." });

      if (action === "create") {
        const now = Date.now();
        const room = {
          roomId,
          title: String(body.title || "Untitled Whiteboard").slice(0, 80),
          background: "dots",
          hostId: userId,
          defaultRole: body.defaultRole === "viewer" ? "viewer" : "editor",
          locked: false,
          passwordHash: hashPassword(roomId, body.password || ""),
          createdAt: now,
          expiresAt: now + ROOM_TTL_MS,
          seq: 0,
          seenOpIds: [],
          ops: [],
          objects: body.initialObjects || {},
          chat: [],
          comments: {},
          participants: {
            [userId]: {
              id: userId,
              name: String(body.userName || "Host").slice(0, 32),
              color: String(body.userColor || "#8176D9").slice(0, 16),
              role: "host",
              handRaised: false,
              cursor: null,
              lastSeen: now,
            },
          },
          presenter: null,
          timer: null,
          announcement: null,
        };
        await kvSet(`wb:${roomId}`, room);
        return res.status(201).json({ ok: true, roomId, role: "host", seq: 0, expiresAt: room.expiresAt });
      }

      const room = await kvGet(`wb:${roomId}`);
      if (!room) return res.status(404).json({ error: "Room not found or expired." });
      if (Date.now() > room.expiresAt) {
        await kvDel(`wb:${roomId}`);
        return res.status(410).json({ error: "This room has expired." });
      }

      if (action === "join") {
        if (room.passwordHash && hashPassword(roomId, body.password || "") !== room.passwordHash) {
          return res.status(401).json({ error: "Incorrect room password.", passwordRequired: true });
        }
        pruneStaleParticipants(room);
        if (room.locked && userId !== room.hostId && !room.participants[userId]) {
          return res.status(403).json({ error: "This room is locked by the host." });
        }
        if (Object.keys(room.participants).length >= MAX_PARTICIPANTS && !room.participants[userId]) {
          return res.status(403).json({ error: "Room is at maximum capacity (30 participants)." });
        }
        const forcedReadOnly = body.readOnly === true;
        const assignedRole =
          userId === room.hostId
            ? "host"
            : forcedReadOnly
              ? "viewer"
              : room.participants[userId]?.role || room.defaultRole;

        room.participants[userId] = {
          id: userId,
          name: String(body.userName || "Guest").slice(0, 32),
          color: String(body.userColor || "#31B995").slice(0, 16),
          role: assignedRole,
          handRaised: false,
          cursor: null,
          lastSeen: Date.now(),
        };
        await kvSet(`wb:${roomId}`, room);
        return res.status(200).json({
          ok: true,
          roomId,
          title: room.title,
          background: room.background,
          role: assignedRole,
          locked: room.locked,
          hostId: room.hostId,
          seq: room.seq,
          participants: room.participants,
          fullState: { objects: room.objects, chat: room.chat, comments: room.comments },
          presenter: room.presenter,
          timer: room.timer,
        });
      }

      const actor = room.participants[userId];
      if (!actor) return res.status(403).json({ error: "Join the room before sending updates." });
      actor.lastSeen = Date.now();

      if (action === "cursor") {
        actor.cursor = body.cursor || null;
        if (typeof body.handRaised === "boolean") actor.handRaised = body.handRaised;
        await kvSet(`wb:${roomId}`, room);
        return res.status(200).json({ ok: true, seq: room.seq });
      }

      if (action === "ops") {
        const incoming = Array.isArray(body.ops) ? body.ops : [];
        for (const op of incoming) {
          const isBoardMutation = ["upsert", "delete", "clear", "meta", "presenter", "timer", "announce"].includes(op.kind);
          if (isBoardMutation && actor.role === "viewer") continue;
          if ((op.kind === "clear" || op.kind === "announce") && actor.role !== "host") continue;
          applyOpToRoom(room, op);
        }
        await kvSet(`wb:${roomId}`, room);
        return res.status(200).json({ ok: true, seq: room.seq });
      }

      if (action === "hostControl") {
        if (actor.role !== "host") return res.status(403).json({ error: "Host permission required." });
        if (typeof body.locked === "boolean") room.locked = body.locked;
        if (body.defaultRole === "editor" || body.defaultRole === "viewer") room.defaultRole = body.defaultRole;
        if (typeof body.newPassword === "string") room.passwordHash = hashPassword(roomId, body.newPassword);
        if (body.setRole && room.participants[body.setRole.targetId] && body.setRole.targetId !== room.hostId) {
          room.participants[body.setRole.targetId].role = body.setRole.role === "viewer" ? "viewer" : "editor";
        }
        if (body.kickUserId && body.kickUserId !== room.hostId) {
          delete room.participants[body.kickUserId];
        }
        if (body.endSession) {
          await kvDel(`wb:${roomId}`);
          return res.status(200).json({ ok: true, ended: true });
        }
        await kvSet(`wb:${roomId}`, room);
        return res.status(200).json({ ok: true, locked: room.locked, participants: room.participants });
      }

      if (action === "leave") {
        delete room.participants[userId];
        await kvSet(`wb:${roomId}`, room);
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ error: "Unknown action." });
    }

    return res.status(405).json({ error: "Method not allowed." });
  } catch (err) {
    return res.status(500).json({ error: err?.message || "Server error." });
  }
};

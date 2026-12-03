(function (root) {
  "use strict";

  const NS = (root.OpenSignWB = root.OpenSignWB || {});
  const BOARDS_INDEX_KEY = "opensign:wbBoardsIndexV1";
  const BOARD_PREFIX = "opensign:wbBoardV1:";
  const USER_COLORS = ["#8176D9", "#31B995", "#E07A5F", "#3B82F6", "#D97706", "#EC4899", "#0F766E"];

  function randCode(len = 6) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    const arr = new Uint8Array(len);
    (window.crypto || { getRandomValues: (a) => a.forEach((_, i) => (a[i] = Math.floor(Math.random() * 256))) }).getRandomValues(arr);
    for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
    return out;
  }

  function makeUserId() {
    try {
      let id = sessionStorage.getItem("opensign:wbUserId");
      if (!id) {
        id = `u_${Date.now().toString(36)}_${randCode(4)}`;
        sessionStorage.setItem("opensign:wbUserId", id);
      }
      return id;
    } catch (_) {
      return `u_${Date.now().toString(36)}_${randCode(4)}`;
    }
  }

  /* =========================================================
     BoardPersistence & VersionHistory (Local + Auto-save)
     ========================================================= */
  const BoardPersistence = {
    listRecentBoards() {
      try {
        const list = JSON.parse(localStorage.getItem(BOARDS_INDEX_KEY) || "[]");
        return Array.isArray(list) ? list : [];
      } catch (_) {
        return [];
      }
    },

    saveBoard(roomId, snapshot) {
      try {
        localStorage.setItem(BOARD_PREFIX + roomId, JSON.stringify(snapshot));
        const list = this.listRecentBoards().filter((b) => b.roomId !== roomId);
        list.unshift({
          roomId,
          title: snapshot.title || "Untitled Whiteboard",
          updatedAt: Date.now(),
          objectCount: Object.keys(snapshot.objects || {}).length,
        });
        localStorage.setItem(BOARDS_INDEX_KEY, JSON.stringify(list.slice(0, 12)));
        return true;
      } catch (_) {
        return false;
      }
    },

    loadBoard(roomId) {
      try {
        const raw = localStorage.getItem(BOARD_PREFIX + roomId);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    },

    deleteBoard(roomId) {
      try {
        localStorage.removeItem(BOARD_PREFIX + roomId);
        const list = this.listRecentBoards().filter((b) => b.roomId !== roomId);
        localStorage.setItem(BOARDS_INDEX_KEY, JSON.stringify(list));
      } catch (_) {}
    },
  };

  /* =========================================================
     PermissionManager
     ========================================================= */
  const PermissionManager = {
    canEdit(role) {
      return role === "host" || role === "editor";
    },
    canManageRoom(role) {
      return role === "host";
    },
  };

  /* =========================================================
     CollaborationManager (Hybrid: WebRTC PeerJS + Vercel API + BroadcastChannel)
     ========================================================= */
  class CollaborationManager {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this.userId = makeUserId();
      this.userName = "Host";
      this.userColor = USER_COLORS[Math.floor(Math.random() * USER_COLORS.length)];
      this.roomId = null;
      this.role = "host";
      this.password = "";
      this.locked = false;
      this.defaultRole = "editor";
      this.participants = {};
      this.seq = 0;
      this.seenOps = new Set();

      this.bc = null;
      this.peer = null;
      this.hostConn = null;
      this.guestConns = new Map();
      this.apiAvailable = false;
      this.pollTimer = null;
      this.cursorThrottle = 0;
      this.transportMode = "local"; // webrtc | cloud | local
    }

    getInviteUrl(readOnly = false) {
      const base = `${window.location.origin}${window.location.pathname}`;
      const qs = new URLSearchParams({ room: this.roomId });
      if (readOnly) qs.set("mode", "view");
      return `${base}?${qs.toString()}`;
    }

    updateTransportBadge() {
      const hasP2P = this.role === "host" ? this.guestConns.size > 0 : Boolean(this.hostConn?.open);
      const label = hasP2P
        ? "Live P2P (WebRTC)"
        : this.apiAvailable
          ? "Live Cloud Sync"
          : "Live Room (Ready)";
      this.cb.onTransportChange?.({ label, isOnline: hasP2P || this.apiAvailable });
    }

    async createRoom({ roomId, title, userName, defaultRole, password, initialObjects }) {
      this.leave();
      this.roomId = roomId || randCode(6);
      this.userName = (userName || "Host").trim() || "Host";
      this.role = "host";
      this.defaultRole = defaultRole === "viewer" ? "viewer" : "editor";
      this.password = password || "";
      this.locked = false;
      this.participants = {
        [this.userId]: { id: this.userId, name: this.userName, color: this.userColor, role: "host", handRaised: false, cursor: null },
      };

      // Layer 1: BroadcastChannel for instant local multi-tab collaboration
      this.setupBroadcastChannel();

      // Layer 2: Vercel Serverless API (if hosted on Vercel / HTTP server)
      if (/^https?:$/.test(window.location.protocol)) {
        try {
          const res = await fetch("/api/whiteboard", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "create",
              roomId: this.roomId,
              title,
              userId: this.userId,
              userName: this.userName,
              userColor: this.userColor,
              defaultRole: this.defaultRole,
              password: this.password,
              initialObjects: initialObjects || {},
            }),
          });
          if (res.ok) {
            this.apiAvailable = true;
            this.startApiPolling();
          }
        } catch (_) {
          this.apiAvailable = false;
        }
      }

      // Layer 3: WebRTC DataChannels via PeerJS (cross-device P2P real-time hub)
      this.setupPeerHost();
      this.updateTransportBadge();
      this.cb.onParticipantsChange?.(this.participants);
      return { roomId: this.roomId, role: this.role };
    }

    async joinRoom({ roomId, userName, password, readOnly = false }) {
      this.leave();
      this.roomId = String(roomId || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!this.roomId || this.roomId.length < 4) {
        throw new Error("Enter a valid room code.");
      }
      this.userName = (userName || "Guest").trim() || "Guest";
      this.password = password || "";
      this.role = readOnly ? "viewer" : "editor";
      this.participants = {
        [this.userId]: { id: this.userId, name: this.userName, color: this.userColor, role: this.role, handRaised: false, cursor: null },
      };

      this.setupBroadcastChannel();

      let joinedCloud = false;
      if (/^https?:$/.test(window.location.protocol)) {
        try {
          const res = await fetch("/api/whiteboard", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "join",
              roomId: this.roomId,
              userId: this.userId,
              userName: this.userName,
              userColor: this.userColor,
              password: this.password,
              readOnly,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401 && data.passwordRequired) {
            throw Object.assign(new Error(data.error || "Room password required."), { code: "PASSWORD_REQUIRED" });
          }
          if (res.status === 403 || res.status === 410) {
            throw new Error(data.error || "Unable to join room.");
          }
          if (res.ok && data.ok) {
            joinedCloud = true;
            this.apiAvailable = true;
            this.role = data.role || this.role;
            this.locked = !!data.locked;
            this.seq = data.seq || 0;
            this.participants = data.participants || this.participants;
            if (data.fullState) this.cb.onFullState?.(data.fullState, { title: data.title, background: data.background, presenter: data.presenter, timer: data.timer });
            this.startApiPolling();
          }
        } catch (err) {
          if (err?.code === "PASSWORD_REQUIRED" || /locked|expired|capacity/i.test(err?.message || "")) throw err;
          this.apiAvailable = false;
        }
      }

      // Connect via PeerJS WebRTC DataChannel to room host
      this.setupPeerGuest(readOnly);

      // Request full state from same-browser host tab via BroadcastChannel if open
      this.postLocal({ type: "join-req", user: this.participants[this.userId], password: this.password, readOnly });

      this.updateTransportBadge();
      this.cb.onParticipantsChange?.(this.participants);
      return { roomId: this.roomId, role: this.role, joinedCloud };
    }

    setupBroadcastChannel() {
      if (typeof BroadcastChannel === "undefined") return;
      try {
        this.bc = new BroadcastChannel(`opensign-wb-${this.roomId}`);
        this.bc.onmessage = (ev) => this.handleIncomingPacket(ev.data, "bc");
      } catch (_) {}
    }

    postLocal(packet) {
      if (this.bc) {
        try { this.bc.postMessage({ ...packet, from: this.userId }); } catch (_) {}
      }
    }

    setupPeerHost() {
      if (!window.Peer) return;
      try {
        const hostPeerId = `opensign-wb-room-${this.roomId}`;
        this.peer = new window.Peer(hostPeerId, { debug: 0 });
        this.peer.on("open", () => this.updateTransportBadge());
        this.peer.on("connection", (conn) => {
          conn.on("open", () => {
            this.guestConns.set(conn.peer, conn);
            this.updateTransportBadge();
          });
          conn.on("data", (pkt) => this.handleIncomingPacket(pkt, "webrtc", conn));
          conn.on("close", () => {
            this.guestConns.delete(conn.peer);
            if (conn._wbUserId && this.participants[conn._wbUserId]) {
              const leftName = this.participants[conn._wbUserId].name;
              delete this.participants[conn._wbUserId];
              this.cb.onParticipantsChange?.(this.participants);
              this.cb.onNotice?.(`${leftName} left the board.`);
              this.broadcastWebRTC({ type: "participants", participants: this.participants });
            }
            this.updateTransportBadge();
          });
        });
        this.peer.on("error", () => {});
      } catch (_) {}
    }

    setupPeerGuest(readOnly) {
      if (!window.Peer) return;
      try {
        this.peer = new window.Peer(undefined, { debug: 0 });
        this.peer.on("open", () => {
          const hostPeerId = `opensign-wb-room-${this.roomId}`;
          const conn = this.peer.connect(hostPeerId, { reliable: true });
          this.hostConn = conn;
          conn.on("open", () => {
            conn.send({
              type: "join-req",
              from: this.userId,
              user: this.participants[this.userId],
              password: this.password,
              readOnly,
            });
            this.updateTransportBadge();
          });
          conn.on("data", (pkt) => this.handleIncomingPacket(pkt, "webrtc", conn));
          conn.on("close", () => {
            this.updateTransportBadge();
            this.cb.onNotice?.("P2P connection closed. Attempting to reconnect...");
          });
        });
        this.peer.on("error", () => {});
      } catch (_) {}
    }

    broadcastWebRTC(packet, excludeConn = null) {
      const payload = { ...packet, from: this.userId };
      if (this.role === "host") {
        this.guestConns.forEach((conn) => {
          if (conn !== excludeConn && conn.open) {
            try { conn.send(payload); } catch (_) {}
          }
        });
      } else if (this.hostConn?.open) {
        try { this.hostConn.send(payload); } catch (_) {}
      }
    }

    handleIncomingPacket(pkt, via, conn = null) {
      if (!pkt || pkt.from === this.userId) return;

      if (pkt.type === "join-req" && this.role === "host") {
        if (this.password && pkt.password !== this.password) {
          const reject = { type: "join-rejected", reason: "Incorrect room password." };
          if (conn?.open) conn.send(reject);
          else this.postLocal({ ...reject, to: pkt.from });
          return;
        }
        if (this.locked) {
          const reject = { type: "join-rejected", reason: "This room is locked by the host." };
          if (conn?.open) conn.send(reject);
          else this.postLocal({ ...reject, to: pkt.from });
          return;
        }
        const assignedRole = pkt.readOnly ? "viewer" : this.defaultRole;
        const userObj = { ...pkt.user, role: assignedRole, lastSeen: Date.now() };
        this.participants[userObj.id] = userObj;
        if (conn) conn._wbUserId = userObj.id;

        const full = this.cb.getFullSnapshot?.() || {};
        const welcome = {
          type: "welcome",
          to: userObj.id,
          role: assignedRole,
          locked: this.locked,
          participants: this.participants,
          fullState: full,
        };
        if (conn?.open) conn.send(welcome);
        else this.postLocal(welcome);

        this.broadcastWebRTC({ type: "participants", participants: this.participants }, conn);
        this.postLocal({ type: "participants", participants: this.participants });
        this.cb.onParticipantsChange?.(this.participants);
        this.cb.onNotice?.(`${userObj.name} joined as ${assignedRole}.`);
        return;
      }

      if (pkt.type === "join-rejected" && (!pkt.to || pkt.to === this.userId)) {
        this.cb.onRejected?.(pkt.reason || "Unable to join room.");
        return;
      }

      if (pkt.type === "welcome" && (!pkt.to || pkt.to === this.userId)) {
        this.role = pkt.role || this.role;
        this.locked = !!pkt.locked;
        if (pkt.participants) this.participants = pkt.participants;
        this.cb.onRoleChange?.(this.role);
        this.cb.onParticipantsChange?.(this.participants);
        if (pkt.fullState) this.cb.onFullState?.(pkt.fullState, pkt.fullState);
        return;
      }

      if (pkt.type === "participants" && pkt.participants) {
        this.participants = pkt.participants;
        const me = this.participants[this.userId];
        if (!me && this.role !== "host") {
          this.cb.onRejected?.("You were removed from the room by the host.");
          return;
        }
        if (me && me.role !== this.role) {
          this.role = me.role;
          this.cb.onRoleChange?.(this.role);
        }
        this.cb.onParticipantsChange?.(this.participants);
        return;
      }

      if (pkt.type === "session-ended") {
        this.cb.onRejected?.("The host has ended this whiteboard session.");
        return;
      }

      if (pkt.type === "cursor" && pkt.userId) {
        if (!this.participants[pkt.userId]) {
          this.participants[pkt.userId] = { id: pkt.userId, name: pkt.name || "Guest", color: pkt.color || "#31B995", role: "editor" };
        }
        this.participants[pkt.userId].cursor = pkt.cursor;
        this.participants[pkt.userId].handRaised = !!pkt.handRaised;
        this.cb.onCursorUpdate?.(this.participants);
        if (this.role === "host" && via === "webrtc") this.broadcastWebRTC(pkt, conn);
        return;
      }

      if (pkt.type === "reaction" && pkt.emoji) {
        this.cb.onReaction?.(pkt.emoji, pkt.name || "Participant");
        if (this.role === "host" && via === "webrtc") this.broadcastWebRTC(pkt, conn);
        return;
      }

      if (pkt.type === "op" && pkt.op) {
        if (this.seenOps.has(pkt.op.opId)) return;
        this.seenOps.add(pkt.op.opId);
        this.cb.onRemoteOp?.(pkt.op);
        if (this.role === "host" && via === "webrtc") this.broadcastWebRTC(pkt, conn);
      }
    }

    sendOp(op) {
      const fullOp = {
        ...op,
        opId: op.opId || `${this.userId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: this.userId,
        authorName: this.userName,
        ts: Date.now(),
      };
      this.seenOps.add(fullOp.opId);
      const pkt = { type: "op", op: fullOp };
      this.postLocal(pkt);
      this.broadcastWebRTC(pkt);

      if (this.apiAvailable && this.roomId) {
        fetch("/api/whiteboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "ops", roomId: this.roomId, userId: this.userId, ops: [fullOp] }),
        }).catch(() => {});
      }
    }

    sendCursor(worldX, worldY, handRaised = false) {
      const now = Date.now();
      if (now - this.cursorThrottle < 45) return;
      this.cursorThrottle = now;
      const cursor = { x: Math.round(worldX), y: Math.round(worldY), ts: now };
      const pkt = { type: "cursor", userId: this.userId, name: this.userName, color: this.userColor, cursor, handRaised };
      this.postLocal(pkt);
      this.broadcastWebRTC(pkt);
    }

    sendReaction(emoji) {
      const pkt = { type: "reaction", emoji, name: this.userName };
      this.postLocal(pkt);
      this.broadcastWebRTC(pkt);
      this.cb.onReaction?.(emoji, this.userName);
    }

    async hostUpdate(changes) {
      if (this.role !== "host") return;
      if (typeof changes.locked === "boolean") this.locked = changes.locked;
      if (changes.defaultRole) this.defaultRole = changes.defaultRole;
      if (typeof changes.newPassword === "string") this.password = changes.newPassword;
      if (changes.setRole && this.participants[changes.setRole.targetId]) {
        this.participants[changes.setRole.targetId].role = changes.setRole.role;
      }
      if (changes.kickUserId) {
        delete this.participants[changes.kickUserId];
      }
      if (changes.endSession) {
        this.postLocal({ type: "session-ended" });
        this.broadcastWebRTC({ type: "session-ended" });
      } else {
        this.postLocal({ type: "participants", participants: this.participants });
        this.broadcastWebRTC({ type: "participants", participants: this.participants });
        this.cb.onParticipantsChange?.(this.participants);
      }

      if (this.apiAvailable) {
        await fetch("/api/whiteboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "hostControl", roomId: this.roomId, userId: this.userId, ...changes }),
        }).catch(() => {});
      }
    }

    startApiPolling() {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(async () => {
        if (!this.apiAvailable || !this.roomId) return;
        try {
          const qs = new URLSearchParams({ room: this.roomId, since: String(this.seq), userId: this.userId, password: this.password });
          const res = await fetch(`/api/whiteboard?${qs.toString()}`);
          if (res.status === 404 || res.status === 410) {
            this.cb.onRejected?.("Session ended or expired.");
            return;
          }
          if (!res.ok) return;
          const data = await res.json();
          if (typeof data.seq === "number") this.seq = Math.max(this.seq, data.seq);
          if (data.participants) {
            this.participants = data.participants;
            this.cb.onParticipantsChange?.(this.participants);
          }
          if (data.fullState) {
            this.cb.onFullState?.(data.fullState, data);
          } else if (Array.isArray(data.ops)) {
            for (const op of data.ops) {
              if (!this.seenOps.has(op.opId)) {
                this.seenOps.add(op.opId);
                this.cb.onRemoteOp?.(op);
              }
            }
          }
        } catch (_) {}
      }, 2200);
    }

    leave() {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
      if (this.apiAvailable && this.roomId) {
        fetch("/api/whiteboard", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "leave", roomId: this.roomId, userId: this.userId }),
        }).catch(() => {});
      }
      if (this.bc) { try { this.bc.close(); } catch (_) {} this.bc = null; }
      if (this.hostConn) { try { this.hostConn.close(); } catch (_) {} this.hostConn = null; }
      this.guestConns.forEach((c) => { try { c.close(); } catch (_) {} });
      this.guestConns.clear();
      if (this.peer) { try { this.peer.destroy(); } catch (_) {} this.peer = null; }
      this.apiAvailable = false;
    }
  }

  NS.randCode = randCode;
  NS.BoardPersistence = BoardPersistence;
  NS.PermissionManager = PermissionManager;
  NS.CollaborationManager = CollaborationManager;
})(typeof window !== "undefined" ? window : globalThis);

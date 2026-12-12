(function (root) {
  'use strict';

  const COLORS = ['#0F766E', '#056CB8', '#7C3AED', '#D97706', '#BE123C', '#0369A1'];

  class OpenDocsCollab {
    constructor() {
      this.clientId = `cli_${Math.random().toString(36).slice(2, 10)}`;
      this.color = COLORS[Math.floor(Math.random() * COLORS.length)];
      this.channel = null;
      this.pollTimer = null;
      this.docId = null;
      this.shareToken = null;
      this.lastRevision = 0;
      this.onRemoteState = null;
      this.localPeers = new Map();
    }

    connect(docId, { shareToken = null, revision = 1, onRemoteState = null } = {}) {
      this.disconnect();
      this.docId = docId;
      this.shareToken = shareToken;
      this.lastRevision = revision;
      this.onRemoteState = onRemoteState;

      // 1. Instant multi-tab collaboration sync via BroadcastChannel
      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this.channel = new BroadcastChannel(`opendocs:${docId}`);
          this.channel.onmessage = (ev) => {
            const msg = ev.data || {};
            if (msg.clientId === this.clientId) return;
            if (msg.type === 'presence' || msg.type === 'edit') {
              this.localPeers.set(msg.clientId, {
                name: msg.name || 'Collaborator',
                color: msg.color || '#056CB8',
                cursorOffset: msg.cursorOffset || 0,
                seenAt: Date.now(),
              });
              if (typeof this.onRemoteState === 'function') {
                this.onRemoteState({
                  peers: this.collectPeers({}),
                  updatedHtml: msg.type === 'edit' ? msg.html : null,
                  comments: msg.comments || null,
                });
              }
            }
          };
        } catch (_) {}
      }

      // 2. Server-side presence & sync heartbeat (every 6 seconds when online)
      this.sendHeartbeat(0);
      this.pollTimer = setInterval(() => this.sendHeartbeat(0), 6000);
    }

    disconnect() {
      if (this.pollTimer) {
        clearInterval(this.pollTimer);
        this.pollTimer = null;
      }
      if (this.channel) {
        try { this.channel.close(); } catch (_) {}
        this.channel = null;
      }
      this.localPeers.clear();
      this.docId = null;
    }

    broadcastEdit(html, comments, cursorOffset = 0) {
      const user = root.OpenDocsStorage.getAuthSession()?.user;
      if (this.channel) {
        try {
          this.channel.postMessage({
            type: 'edit',
            clientId: this.clientId,
            name: user?.name || 'Collaborator',
            color: this.color,
            html,
            comments,
            cursorOffset,
          });
        } catch (_) {}
      }
    }

    collectPeers(serverPresence = {}) {
      const now = Date.now();
      const merged = [];
      for (const [k, v] of this.localPeers.entries()) {
        if (now - (v.seenAt || 0) < 25000) merged.push({ id: k, ...v });
      }
      for (const [k, v] of Object.entries(serverPresence || {})) {
        if (k === this.clientId) continue;
        if (!merged.some((p) => p.id === k)) merged.push({ id: k, ...v });
      }
      return merged;
    }

    async sendHeartbeat(cursorOffset = 0) {
      if (!this.docId) return;
      const user = root.OpenDocsStorage.getAuthSession()?.user;
      const name = user?.name || 'You';
      if (this.channel) {
        try {
          this.channel.postMessage({
            type: 'presence',
            clientId: this.clientId,
            name,
            color: this.color,
            cursorOffset,
          });
        } catch (_) {}
      }
      if (!navigator.onLine) return;
      const res = await root.OpenDocsStorage.apiCall('presence', 'POST', {
        id: this.docId,
        clientId: this.clientId,
        name,
        color: this.color,
        cursorOffset,
        revision: this.lastRevision,
        share: this.shareToken,
      });
      if (res?.ok && typeof this.onRemoteState === 'function') {
        if (res.revision > this.lastRevision) this.lastRevision = res.revision;
        this.onRemoteState({
          peers: this.collectPeers(res.presence),
          updatedHtml: res.updatedHtml || null,
          comments: res.comments || null,
        });
      }
    }
  }

  root.OpenDocsCollab = new OpenDocsCollab();
})(typeof window !== 'undefined' ? window : globalThis);

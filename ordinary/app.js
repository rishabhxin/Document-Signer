/* Open Sign Collab — Browser-First Collaboration Engine
 * Zero authentication, zero mandatory server storage.
 * Uses IndexedDB, LocalStorage, SessionStorage, BroadcastChannel, and WebRTC DataChannels.
 */
(() => {
  'use strict';

  // =========================================================================
  // 1. UTILITIES & SANITIZATION
  // =========================================================================
  const $ = (id) => document.getElementById(id);
  const AVATAR_COLORS = ['#8176D9', '#3AA690', '#D9768A', '#4F86D9', '#D99B4F', '#6B5EC9'];

  function cryptoRandomId(len = 16) {
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const arr = new Uint8Array(8);
    crypto.getRandomValues(arr);
    const raw = Array.from(arr, (b) => chars[b % chars.length]).join('');
    return raw.slice(0, 4) + '-' + raw.slice(4);
  }

  function escapeHTML(str = '') {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeHTML(html = '') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    doc.querySelectorAll('script, iframe, object, embed, link, style').forEach((el) => el.remove());
    doc.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        if (attr.name.startsWith('on') || String(attr.value).trim().toLowerCase().startsWith('javascript:')) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return doc.body.innerHTML;
  }

  function initials(name = 'U') {
    return name.trim().split(/\s+/).map((p) => p[0]).join('').toUpperCase().slice(0, 2) || 'U';
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // =========================================================================
  // 2. INDEXEDDB STORAGE LAYER
  // =========================================================================
  const DB_NAME = 'OpenSignCollabDB';
  const DB_STORE = 'workspaces';

  const Storage = {
    db: null,
    async init() {
      if (!('indexedDB' in window)) {
        showToast('IndexedDB unavailable — using temporary memory only.');
        return null;
      }
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(DB_STORE)) {
            db.createObjectStore(DB_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => { this.db = req.result; resolve(this.db); };
        req.onerror = () => reject(req.error);
      });
    },
    async save(workspace) {
      if (!this.db) return;
      workspace.updatedAt = Date.now();
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(workspace);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
    async get(id) {
      if (!this.db) return null;
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    },
    async getAll() {
      if (!this.db) return [];
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).getAll();
        req.onsuccess = () => resolve((req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
        req.onerror = () => reject(req.error);
      });
    },
    async remove(id) {
      if (!this.db) return;
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    },
    async clearAll() {
      if (!this.db) return;
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  };

  // =========================================================================
  // 3. APPLICATION STATE
  // =========================================================================
  function createDefaultWorkspace(roomCode, title = 'Untitled Workspace') {
    return {
      id: 'ws_' + cryptoRandomId(8),
      roomCode: roomCode || generateRoomCode(),
      title,
      locked: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      whiteboard: {
        objects: [],
        gridMode: 'dots'
      },
      document: {
        html: '<h1>' + escapeHTML(title) + '</h1><p>Start collaborating in real time. All changes stay in your browser and sync with connected peers.</p>',
        comments: []
      },
      project: {
        name: title,
        status: 'In Progress',
        targetDate: '',
        milestones: [
          { id: 'm1', title: 'Kickoff & Alignment', done: true },
          { id: 'm2', title: 'Design Review', done: false }
        ]
      },
      tasks: [
        {
          id: 't1',
          title: 'Define sprint scope',
          desc: 'Outline deliverables on the collaborative whiteboard.',
          status: 'inprogress',
          priority: 'High',
          dueDate: '',
          assignee: '',
          labels: ['planning'],
          checklist: [{ text: 'Share invite link', done: true }, { text: 'Confirm milestones', done: false }]
        }
      ],
      meetings: {
        agenda: '1. Quick check-in\n2. Review whiteboard architecture\n3. Assign next steps',
        notes: '',
        decisions: '',
        actionItems: []
      },
      polls: [],
      pdfAnnotations: {}
    };
  }

  let workspace = null;
  let me = null; // { id, name, color, role: 'host'|'editor'|'viewer' }
  let participants = new Map();
  let followHost = false;

  // =========================================================================
  // 4. SYNC ENGINE (BroadcastChannel + Direct WebRTC DataChannel)
  // =========================================================================
  const Sync = {
    bc: null,
    pc: null,
    dc: null,

    connect(roomCode) {
      this.disconnect();
      if ('BroadcastChannel' in window) {
        this.bc = new BroadcastChannel('opensign_collab_' + roomCode);
        this.bc.onmessage = (e) => this.handleMessage(e.data);
      }
      this.send({ type: 'presence:join', participant: me });
      this.updateConnUI();
    },

    disconnect() {
      if (this.bc) {
        try { this.send({ type: 'presence:leave', id: me?.id }); } catch {}
        this.bc.close();
        this.bc = null;
      }
      if (this.dc) { this.dc.close(); this.dc = null; }
      if (this.pc) { this.pc.close(); this.pc = null; }
    },

    send(msg) {
      if (!msg || !me) return;
      msg.senderId = me.id;
      msg.ts = Date.now();
      if (this.bc) this.bc.postMessage(msg);
      if (this.dc && this.dc.readyState === 'open') {
        try { this.dc.send(JSON.stringify(msg)); } catch {}
      }
    },

    updateConnUI() {
      const ind = $('conn-indicator');
      const label = $('conn-label');
      const banner = $('status-banner');
      ind.classList.remove('offline', 'error');

      if (!navigator.onLine) {
        ind.classList.add('offline');
        label.textContent = 'Offline (Local Only)';
        banner.textContent = 'You are offline. Local editing & IndexedDB autosave continue working, but changes will not reach remote peers until connectivity is restored.';
        banner.classList.remove('hidden');
      } else if (this.dc && this.dc.readyState === 'open') {
        label.textContent = 'WebRTC P2P Connected';
        banner.classList.add('hidden');
      } else if (participants.size > 1) {
        label.textContent = `Connected (${participants.size} peers)`;
        banner.classList.add('hidden');
      } else {
        label.textContent = 'Local / P2P Ready';
        banner.classList.add('hidden');
      }

      if (me && me.role === 'viewer') {
        banner.textContent = 'Viewer Mode: You can view, navigate, and follow the presentation, but editing is disabled.';
        banner.classList.remove('hidden');
      }
    },

    handleMessage(msg) {
      if (!msg || msg.senderId === me?.id || !workspace) return;
      if (typeof msg.type === 'string' && msg.type.startsWith('chat:')) {
        if (window.__osTeamChat?.handleIncomingSync?.(msg)) return;
      }
      if (typeof msg.type === 'string' && msg.type.startsWith('ord:')) {
        if (window.__osOrdinary?.handleIncomingSync?.(msg)) return;
      }

      switch (msg.type) {
        case 'presence:join': {
          if (workspace.locked && me.role === 'host') {
            this.send({ type: 'room:rejected', targetId: msg.participant.id, reason: 'Room is locked by host.' });
            return;
          }
          participants.set(msg.participant.id, msg.participant);
          renderParticipants();
          this.send({ type: 'presence:ack', participant: me });
          if (me.role === 'host') {
            this.send({ type: 'state:full', targetId: msg.participant.id, workspace });
          }
          this.updateConnUI();
          break;
        }
        case 'presence:ack':
          participants.set(msg.participant.id, msg.participant);
          renderParticipants();
          this.updateConnUI();
          break;
        case 'presence:leave':
          participants.delete(msg.id);
          removeRemoteCursor(msg.id);
          renderParticipants();
          this.updateConnUI();
          break;
        case 'room:rejected':
          if (msg.targetId === me.id) {
            showToast(msg.reason || 'Room is locked.');
            leaveWorkspace();
          }
          break;
        case 'room:removed':
          if (msg.targetId === me.id) {
            showToast('You were removed from the room by the host.');
            leaveWorkspace();
          }
          break;
        case 'room:role':
          if (msg.targetId === me.id) {
            me.role = msg.role;
            sessionStorage.setItem('osc_me', JSON.stringify(me));
            $('role-badge').textContent = msg.role[0].toUpperCase() + msg.role.slice(1);
            this.updateConnUI();
            showToast('Your role was updated to ' + msg.role);
          }
          if (participants.has(msg.targetId)) {
            participants.get(msg.targetId).role = msg.role;
            renderParticipants();
          }
          break;
        case 'state:full':
          if (!msg.targetId || msg.targetId === me.id) {
            workspace = msg.workspace;
            hydrateAllModules();
            Storage.save(workspace);
          }
          break;
        case 'cursor:move':
          updateRemoteCursor(msg.senderId, msg.x, msg.y, msg.name, msg.color);
          break;
        case 'wb:sync':
          workspace.whiteboard.objects = msg.objects;
          WB.render();
          scheduleAutosave();
          break;
        case 'wb:viewport':
          if (followHost && msg.isHost) {
            WB.cam.x = msg.cam.x;
            WB.cam.y = msg.cam.y;
            WB.cam.zoom = msg.cam.zoom;
            WB.render();
          }
          break;
        case 'doc:sync':
          workspace.document.html = sanitizeHTML(msg.html);
          $('doc-editor').innerHTML = workspace.document.html;
          updateWordCount();
          scheduleAutosave();
          break;
        case 'doc:comments':
          workspace.document.comments = msg.comments;
          renderDocComments();
          scheduleAutosave();
          break;
        case 'tasks:sync':
          workspace.tasks = msg.tasks;
          workspace.project = msg.project;
          renderProjectAndTasks();
          scheduleAutosave();
          break;
        case 'meetings:sync':
          workspace.meetings = msg.meetings;
          renderMeetings();
          scheduleAutosave();
          break;
        case 'polls:sync':
          workspace.polls = msg.polls;
          renderPolls();
          scheduleAutosave();
          break;
        case 'files:sync':
          workspace.files = msg.files || [];
          window.__osCollabUI?.refreshAll?.();
          scheduleAutosave();
          break;
        case 'pdf:annot':
          workspace.pdfAnnotations = msg.pdfAnnotations;
          PDFMod.renderAnnotations();
          scheduleAutosave();
          break;
        case 'meta:title':
          workspace.title = msg.title;
          $('workspace-title-input').value = msg.title;
          scheduleAutosave();
          break;
      }
    },

    // Direct WebRTC DataChannel (Manual SDP Exchange — Zero Signaling Server)
    initPeerConnection() {
      if (!('RTCPeerConnection' in window)) {
        showToast('WebRTC is not supported in this browser.');
        return null;
      }
      this.pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });
      this.pc.onconnectionstatechange = () => {
        $('rtc-status-text').textContent = 'WebRTC DataChannel: ' + this.pc.connectionState;
        this.updateConnUI();
      };
      this.pc.ondatachannel = (ev) => this.bindDataChannel(ev.channel);
      return this.pc;
    },

    bindDataChannel(channel) {
      this.dc = channel;
      this.dc.onopen = () => {
        $('rtc-status-text').textContent = 'WebRTC DataChannel: Connected (Direct P2P)';
        this.updateConnUI();
        this.send({ type: 'presence:join', participant: me });
        showToast('Direct WebRTC P2P connected!');
      };
      this.dc.onclose = () => {
        $('rtc-status-text').textContent = 'WebRTC DataChannel: Closed';
        this.updateConnUI();
      };
      this.dc.onmessage = (ev) => {
        try { this.handleMessage(JSON.parse(ev.data)); } catch {}
      };
    },

    async createOffer() {
      const pc = this.initPeerConnection();
      if (!pc) return;
      this.bindDataChannel(pc.createDataChannel('opensign-collab'));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this.waitIceComplete(pc);
      $('rtc-sdp-box').value = JSON.stringify(pc.localDescription);
      $('rtc-status-text').textContent = 'Offer ready — share this text with your peer.';
    },

    async acceptOffer() {
      const raw = $('rtc-sdp-box').value.trim();
      if (!raw) return showToast('Paste an Offer SDP first.');
      const pc = this.initPeerConnection();
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(raw)));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this.waitIceComplete(pc);
      $('rtc-sdp-box').value = JSON.stringify(pc.localDescription);
      $('rtc-status-text').textContent = 'Answer ready — send this text back to the host.';
    },

    async acceptAnswer() {
      const raw = $('rtc-sdp-box').value.trim();
      if (!raw || !this.pc) return showToast('Create an Offer first, then paste the Answer.');
      await this.pc.setRemoteDescription(new RTCSessionDescription(JSON.parse(raw)));
      $('rtc-status-text').textContent = 'Connecting directly peer-to-peer...';
    },

    waitIceComplete(pc) {
      return new Promise((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const check = () => {
          if (pc.iceGatheringState === 'complete') {
            pc.removeEventListener('icegatheringstatechange', check);
            resolve();
          }
        };
        pc.addEventListener('icegatheringstatechange', check);
        setTimeout(resolve, 2500);
      });
    }
  };

  function canEdit() {
    if (me && me.role === 'viewer') {
      showToast('Viewers cannot edit content.');
      return false;
    }
    return true;
  }

  let saveTimer = null;
  function scheduleAutosave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (!workspace) return;
      await Storage.save(workspace);
      const info = $('last-saved-info');
      if (info) info.textContent = 'Last saved locally at ' + new Date().toLocaleTimeString();
    }, 500);
  }

  // =========================================================================
  // 5. WHITEBOARD ENGINE (Infinite Canvas, All Tools, Undo/Redo, Export)
  // =========================================================================
  const WB = {
    canvas: null,
    ctx: null,
    mini: null,
    mctx: null,
    tool: 'select',
    color: '#191925',
    size: 4,
    cam: { x: 0, y: 0, zoom: 1 },
    drawing: false,
    panning: false,
    draggingObj: null,
    selectedId: null,
    currentObj: null,
    dragOffset: { x: 0, y: 0 },
    lastPointer: { x: 0, y: 0 },
    laserPoints: [],
    undoStack: [],
    redoStack: [],
    imgCache: new Map(),

    init() {
      this.canvas = $('wb-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.mini = $('wb-minimap');
      this.mctx = this.mini.getContext('2d');

      const resize = () => {
        const rect = $('wb-stage').getBoundingClientRect();
        this.canvas.width = rect.width || window.innerWidth;
        this.canvas.height = rect.height || (window.innerHeight - 110);
        this.render();
      };
      window.addEventListener('resize', resize);
      setTimeout(resize, 50);

      // Tool buttons
      document.querySelectorAll('.wb-toolbar .tool-btn[data-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = btn.dataset.tool;
          if (t === 'image') {
            if (!canEdit()) return;
            $('wb-image-input').click();
            return;
          }
          this.setTool(t);
        });
      });

      $('wb-color').addEventListener('input', (e) => { this.color = e.target.value; });
      $('wb-size').addEventListener('change', (e) => { this.size = Number(e.target.value); });
      $('wb-grid-toggle').addEventListener('click', () => {
        const modes = ['dots', 'grid', 'blank'];
        const idx = modes.indexOf(workspace.whiteboard.gridMode || 'dots');
        workspace.whiteboard.gridMode = modes[(idx + 1) % modes.length];
        this.render();
        scheduleAutosave();
      });

      $('wb-undo').addEventListener('click', () => this.undo());
      $('wb-redo').addEventListener('click', () => this.redo());
      $('wb-copy').addEventListener('click', () => this.duplicateSelected());
      $('wb-delete').addEventListener('click', () => this.deleteSelected());
      $('wb-clear').addEventListener('click', () => {
        if (!canEdit()) return;
        if (!confirm('Clear all whiteboard objects?')) return;
        this.pushHistory();
        workspace.whiteboard.objects = [];
        this.selectedId = null;
        this.commit();
      });

      $('wb-zoom-in').addEventListener('click', () => this.setZoom(this.cam.zoom * 1.2));
      $('wb-zoom-out').addEventListener('click', () => this.setZoom(this.cam.zoom / 1.2));
      $('wb-zoom-reset').addEventListener('click', () => { this.cam = { x: 0, y: 0, zoom: 1 }; this.render(); });

      $('wb-export-png').addEventListener('click', () => this.exportRaster('image/png', 'png'));
      $('wb-export-jpg').addEventListener('click', () => this.exportRaster('image/jpeg', 'jpg'));
      $('wb-export-svg').addEventListener('click', () => this.exportSVG());

      $('wb-image-input').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 4 * 1024 * 1024) return showToast('Image too large (max 4 MB).');
        const reader = new FileReader();
        reader.onload = () => {
          this.pushHistory();
          const pt = this.screenToWorld(this.canvas.width / 2, this.canvas.height / 2);
          workspace.whiteboard.objects.push({
            id: 'obj_' + cryptoRandomId(6),
            type: 'image',
            x: pt.x - 120,
            y: pt.y - 90,
            w: 240,
            h: 180,
            src: reader.result
          });
          this.commit();
        };
        reader.readAsDataURL(file);
        e.target.value = '';
      });

      // Pointer Events
      this._ptrs = new Map();
      this._pinchDist = null;
      this._pinchMid = null;
      this.canvas.addEventListener('pointerdown', (e) => {
        this._ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this._ptrs.size === 2) {
          const pts = Array.from(this._ptrs.values());
          this._pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          this._pinchMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
          this.isDown = false;
          this.activeObj = null;
          return;
        }
        this.onDown(e);
      });
      window.addEventListener('pointermove', (e) => {
        if (this._ptrs.has(e.pointerId)) {
          this._ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }
        if (this._ptrs.size === 2 && this._pinchDist) {
          const pts = Array.from(this._ptrs.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
          this.cam.x += mid.x - this._pinchMid.x;
          this.cam.y += mid.y - this._pinchMid.y;
          if (dist > 10 && this._pinchDist > 10) {
            this.zoomBy(dist / this._pinchDist, mid.x, mid.y);
          }
          this._pinchDist = dist;
          this._pinchMid = mid;
          this.render();
          return;
        }
        this.onMove(e);
      });
      const clearPtr = (e) => {
        if (e && this._ptrs.has(e.pointerId)) this._ptrs.delete(e.pointerId);
        if (this._ptrs.size < 2) { this._pinchDist = null; this._pinchMid = null; }
        this.onUp();
      };
      window.addEventListener('pointerup', clearPtr);
      window.addEventListener('pointercancel', clearPtr);
      this.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        this.setZoom(this.cam.zoom * factor);
      }, { passive: false });

      // Keyboard shortcuts
      window.addEventListener('keydown', (e) => {
        if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); this.undo(); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); }
        if (e.key === 'Delete' || e.key === 'Backspace') this.deleteSelected();
      });
    },

    setTool(t) {
      this.tool = t;
      document.querySelectorAll('.wb-toolbar .tool-btn[data-tool]').forEach((b) => {
        b.classList.toggle('active', b.dataset.tool === t);
      });
      this.canvas.style.cursor = t === 'pan' ? 'grab' : (t === 'select' ? 'default' : 'crosshair');
    },

    setZoom(z) {
      this.cam.zoom = Math.max(0.25, Math.min(3, z));
      $('wb-zoom-label').textContent = Math.round(this.cam.zoom * 100) + '%';
      this.render();
      if (me?.role === 'host') Sync.send({ type: 'wb:viewport', cam: this.cam, isHost: true });
    },

    screenToWorld(sx, sy) {
      return {
        x: (sx - this.cam.x) / this.cam.zoom,
        y: (sy - this.cam.y) / this.cam.zoom
      };
    },

    pushHistory() {
      this.undoStack.push(JSON.stringify(workspace.whiteboard.objects));
      if (this.undoStack.length > 40) this.undoStack.shift();
      this.redoStack = [];
    },

    undo() {
      if (!canEdit() || !this.undoStack.length) return;
      this.redoStack.push(JSON.stringify(workspace.whiteboard.objects));
      workspace.whiteboard.objects = JSON.parse(this.undoStack.pop());
      this.commit();
    },

    redo() {
      if (!canEdit() || !this.redoStack.length) return;
      this.undoStack.push(JSON.stringify(workspace.whiteboard.objects));
      workspace.whiteboard.objects = JSON.parse(this.redoStack.pop());
      this.commit();
    },

    commit() {
      this.render();
      Sync.send({ type: 'wb:sync', objects: workspace.whiteboard.objects });
      scheduleAutosave();
    },

    hitTest(wx, wy) {
      const objs = workspace.whiteboard.objects;
      for (let i = objs.length - 1; i >= 0; i--) {
        const o = objs[i];
        if (o.type === 'stroke') {
          for (const p of o.points) {
            if (Math.hypot(p.x - wx, p.y - wy) < (o.size || 4) + 8) return o;
          }
        } else if (o.type === 'arrow') {
          const minX = Math.min(o.x, o.x2) - 8, maxX = Math.max(o.x, o.x2) + 8;
          const minY = Math.min(o.y, o.y2) - 8, maxY = Math.max(o.y, o.y2) + 8;
          if (wx >= minX && wx <= maxX && wy >= minY && wy <= maxY) return o;
        } else {
          const x = o.w < 0 ? o.x + o.w : o.x;
          const y = o.h < 0 ? o.y + o.h : o.y;
          const w = Math.abs(o.w || 140), h = Math.abs(o.h || 40);
          if (wx >= x && wx <= x + w && wy >= y && wy <= y + h) return o;
        }
      }
      return null;
    },

    onDown(e) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const pt = this.screenToWorld(sx, sy);
      this.lastPointer = { x: sx, y: sy };

      if (this.tool === 'pan' || e.button === 1) {
        this.panning = true;
        return;
      }
      if (this.tool === 'laser') {
        this.drawing = true;
        this.laserPoints = [pt];
        return;
      }
      if (!canEdit()) return;

      if (this.tool === 'select') {
        const hit = this.hitTest(pt.x, pt.y);
        this.selectedId = hit ? hit.id : null;
        if (hit && hit.type !== 'stroke') {
          this.draggingObj = hit;
          this.dragOffset = { x: pt.x - hit.x, y: pt.y - hit.y };
          this.pushHistory();
        }
        this.render();
        return;
      }

      if (this.tool === 'eraser') {
        const hit = this.hitTest(pt.x, pt.y);
        if (hit) {
          this.pushHistory();
          workspace.whiteboard.objects = workspace.whiteboard.objects.filter((o) => o.id !== hit.id);
          this.commit();
        }
        return;
      }

      if (this.tool === 'sticky' || this.tool === 'text' || this.tool === 'comment') {
        const label = this.tool === 'sticky' ? 'Sticky note text:' : (this.tool === 'comment' ? 'Comment:' : 'Text:');
        const txt = prompt(label, this.tool === 'sticky' ? 'Idea...' : '');
        if (!txt) return;
        this.pushHistory();
        workspace.whiteboard.objects.push({
          id: 'obj_' + cryptoRandomId(6),
          type: this.tool,
          x: pt.x,
          y: pt.y,
          w: this.tool === 'sticky' ? 160 : (this.tool === 'comment' ? 28 : Math.max(120, txt.length * 9)),
          h: this.tool === 'sticky' ? 120 : 32,
          text: txt,
          color: this.tool === 'sticky' ? '#FFF6B8' : this.color
        });
        this.commit();
        return;
      }

      this.drawing = true;
      this.pushHistory();
      if (['pen', 'pencil', 'marker', 'highlighter'].includes(this.tool)) {
        const opacity = this.tool === 'highlighter' ? 0.35 : (this.tool === 'pencil' ? 0.75 : 1);
        const width = this.tool === 'highlighter' ? this.size * 3.5 : (this.tool === 'marker' ? this.size * 2 : this.size);
        this.currentObj = {
          id: 'obj_' + cryptoRandomId(6),
          type: 'stroke',
          points: [pt],
          color: this.tool === 'highlighter' ? '#FFE066' : this.color,
          size: width,
          opacity
        };
      } else if (this.tool === 'arrow') {
        this.currentObj = {
          id: 'obj_' + cryptoRandomId(6),
          type: 'arrow',
          x: pt.x, y: pt.y, x2: pt.x, y2: pt.y,
          color: this.color,
          size: this.size
        };
      } else {
        this.currentObj = {
          id: 'obj_' + cryptoRandomId(6),
          type: this.tool,
          x: pt.x, y: pt.y, w: 0, h: 0,
          color: this.color,
          size: this.size
        };
      }
      workspace.whiteboard.objects.push(this.currentObj);
      this.render();
    },

    onMove(e) {
      if (!workspace || !$('tab-whiteboard').classList.contains('active')) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const pt = this.screenToWorld(sx, sy);

      // Broadcast live cursor throttled
      if (me && (!this._lastCursor || Date.now() - this._lastCursor > 50)) {
        this._lastCursor = Date.now();
        Sync.send({ type: 'cursor:move', x: sx, y: sy, name: me.name, color: me.color });
      }

      if (this.panning) {
        this.cam.x += sx - this.lastPointer.x;
        this.cam.y += sy - this.lastPointer.y;
        this.lastPointer = { x: sx, y: sy };
        this.render();
        if (me?.role === 'host') Sync.send({ type: 'wb:viewport', cam: this.cam, isHost: true });
        return;
      }

      if (this.draggingObj) {
        const dx = pt.x - this.dragOffset.x - this.draggingObj.x;
        const dy = pt.y - this.dragOffset.y - this.draggingObj.y;
        this.draggingObj.x += dx;
        this.draggingObj.y += dy;
        if (this.draggingObj.type === 'arrow') {
          this.draggingObj.x2 += dx;
          this.draggingObj.y2 += dy;
        }
        this.render();
        return;
      }

      if (!this.drawing) return;
      if (this.tool === 'laser') {
        this.laserPoints.push(pt);
        if (this.laserPoints.length > 20) this.laserPoints.shift();
        this.render();
        return;
      }

      if (!this.currentObj) return;
      if (this.currentObj.type === 'stroke') {
        this.currentObj.points.push(pt);
      } else if (this.currentObj.type === 'arrow') {
        this.currentObj.x2 = pt.x;
        this.currentObj.y2 = pt.y;
      } else {
        this.currentObj.w = pt.x - this.currentObj.x;
        this.currentObj.h = pt.y - this.currentObj.y;
      }
      this.render();
    },

    onUp() {
      if (this.panning) { this.panning = false; return; }
      if (this.draggingObj) {
        this.draggingObj = null;
        this.commit();
        return;
      }
      if (this.tool === 'laser' && this.drawing) {
        this.drawing = false;
        setTimeout(() => { this.laserPoints = []; this.render(); }, 350);
        return;
      }
      if (this.drawing) {
        this.drawing = false;
        this.currentObj = null;
        this.commit();
      }
    },

    duplicateSelected() {
      if (!canEdit() || !this.selectedId) return;
      const orig = workspace.whiteboard.objects.find((o) => o.id === this.selectedId);
      if (!orig) return;
      this.pushHistory();
      const copy = JSON.parse(JSON.stringify(orig));
      copy.id = 'obj_' + cryptoRandomId(6);
      if (copy.type === 'stroke') {
        copy.points = copy.points.map((p) => ({ x: p.x + 24, y: p.y + 24 }));
      } else {
        copy.x += 24; copy.y += 24;
        if (copy.type === 'arrow') { copy.x2 += 24; copy.y2 += 24; }
      }
      workspace.whiteboard.objects.push(copy);
      this.selectedId = copy.id;
      this.commit();
    },

    deleteSelected() {
      if (!canEdit() || !this.selectedId) return;
      this.pushHistory();
      workspace.whiteboard.objects = workspace.whiteboard.objects.filter((o) => o.id !== this.selectedId);
      this.selectedId = null;
      this.commit();
    },

    drawBackground(ctx, w, h) {
      ctx.fillStyle = '#F7F7FC';
      ctx.fillRect(0, 0, w, h);
      const mode = workspace?.whiteboard?.gridMode || 'dots';
      if (mode === 'blank') return;

      const step = 28 * this.cam.zoom;
      if (step < 8) return;
      const ox = ((this.cam.x % step) + step) % step;
      const oy = ((this.cam.y % step) + step) % step;

      if (mode === 'dots') {
        ctx.fillStyle = '#D4D2E3';
        for (let x = ox; x < w; x += step) {
          for (let y = oy; y < h; y += step) {
            ctx.fillRect(x, y, 1.5, 1.5);
          }
        }
      } else if (mode === 'grid') {
        ctx.strokeStyle = '#E8E7EF';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = ox; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
        for (let y = oy; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
        ctx.stroke();
      }
    },

    drawObject(ctx, o) {
      ctx.save();
      ctx.globalAlpha = o.opacity ?? 1;
      ctx.strokeStyle = o.color || '#191925';
      ctx.fillStyle = o.color || '#191925';
      ctx.lineWidth = o.size || 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (o.type === 'stroke' && o.points.length) {
        ctx.beginPath();
        ctx.moveTo(o.points[0].x, o.points[0].y);
        for (let i = 1; i < o.points.length; i++) ctx.lineTo(o.points[i].x, o.points[i].y);
        ctx.stroke();
      } else if (o.type === 'rect') {
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      } else if (o.type === 'circle') {
        ctx.beginPath();
        ctx.ellipse(o.x + o.w / 2, o.y + o.h / 2, Math.abs(o.w / 2), Math.abs(o.h / 2), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (o.type === 'diamond') {
        const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
        ctx.beginPath();
        ctx.moveTo(cx, o.y);
        ctx.lineTo(o.x + o.w, cy);
        ctx.lineTo(cx, o.y + o.h);
        ctx.lineTo(o.x, cy);
        ctx.closePath();
        ctx.stroke();
      } else if (o.type === 'arrow') {
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x2, o.y2);
        ctx.stroke();
        const angle = Math.atan2(o.y2 - o.y, o.x2 - o.x);
        const head = 12;
        ctx.beginPath();
        ctx.moveTo(o.x2, o.y2);
        ctx.lineTo(o.x2 - head * Math.cos(angle - Math.PI / 6), o.y2 - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(o.x2 - head * Math.cos(angle + Math.PI / 6), o.y2 - head * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      } else if (o.type === 'sticky') {
        ctx.fillStyle = o.color || '#FFF6B8';
        ctx.strokeStyle = '#E6D98A';
        ctx.lineWidth = 1.5;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        ctx.fillStyle = '#191925';
        ctx.font = '14px Inter, sans-serif';
        this.wrapText(ctx, o.text || '', o.x + 10, o.y + 24, o.w - 20, 18);
      } else if (o.type === 'text') {
        ctx.font = '600 18px Inter, sans-serif';
        ctx.fillText(o.text || '', o.x, o.y + 20);
      } else if (o.type === 'comment') {
        ctx.fillStyle = '#8176D9';
        ctx.beginPath();
        ctx.arc(o.x + 14, o.y + 14, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.fillText('💬', o.x + 6, o.y + 18);
        ctx.fillStyle = '#191925';
        ctx.font = '12px Inter, sans-serif';
        ctx.fillText(o.text || '', o.x + 34, o.y + 18);
      } else if (o.type === 'image' && o.src) {
        let img = this.imgCache.get(o.id);
        if (!img) {
          img = new Image();
          img.onload = () => this.render();
          img.src = o.src;
          this.imgCache.set(o.id, img);
        }
        if (img.complete) ctx.drawImage(img, o.x, o.y, o.w, o.h);
      }

      if (o.id === this.selectedId) {
        ctx.strokeStyle = '#8176D9';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        if (o.type !== 'stroke' && o.type !== 'arrow') {
          ctx.strokeRect(o.x - 4, o.y - 4, (o.w || 100) + 8, (o.h || 32) + 8);
        }
      }
      ctx.restore();
    },

    wrapText(ctx, text, x, y, maxW, lh) {
      const words = String(text).split(' ');
      let line = '';
      for (const w of words) {
        const test = line + w + ' ';
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, x, y);
          line = w + ' ';
          y += lh;
        } else {
          line = test;
        }
      }
      ctx.fillText(line, x, y);
    },

    render() {
      if (!this.ctx || !workspace) return;
      const w = this.canvas.width, h = this.canvas.height;
      this.drawBackground(this.ctx, w, h);

      this.ctx.save();
      this.ctx.translate(this.cam.x, this.cam.y);
      this.ctx.scale(this.cam.zoom, this.cam.zoom);

      for (const obj of workspace.whiteboard.objects) {
        this.drawObject(this.ctx, obj);
      }

      if (this.laserPoints.length > 1) {
        this.ctx.strokeStyle = '#FF3B5C';
        this.ctx.lineWidth = 4;
        this.ctx.beginPath();
        this.ctx.moveTo(this.laserPoints[0].x, this.laserPoints[0].y);
        for (let i = 1; i < this.laserPoints.length; i++) {
          this.ctx.lineTo(this.laserPoints[i].x, this.laserPoints[i].y);
        }
        this.ctx.stroke();
      }
      this.ctx.restore();
      this.renderMiniMap();
    },

    renderMiniMap() {
      const mc = this.mctx;
      if (!mc || !workspace) return;
      mc.clearRect(0, 0, this.mini.width, this.mini.height);
      mc.fillStyle = '#F0EFFB';
      mc.fillRect(0, 0, this.mini.width, this.mini.height);
      mc.save();
      mc.scale(0.08, 0.08);
      mc.translate(200, 120);
      for (const o of workspace.whiteboard.objects) {
        mc.fillStyle = '#8176D9';
        if (o.type === 'stroke' && o.points.length) {
          mc.fillRect(o.points[0].x, o.points[0].y, 24, 24);
        } else {
          mc.fillRect(o.x, o.y, Math.max(24, Math.abs(o.w || 40)), Math.max(24, Math.abs(o.h || 40)));
        }
      }
      mc.restore();
    },

    exportRaster(mime, ext) {
      this.canvas.toBlob((blob) => {
        if (blob) downloadBlob(blob, `${workspace.title || 'whiteboard'}.${ext}`);
      }, mime, 0.92);
    },

    exportSVG() {
      const parts = workspace.whiteboard.objects.map((o) => {
        if (o.type === 'stroke' && o.points.length) {
          const d = o.points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
          return `<path d="${d}" fill="none" stroke="${o.color}" stroke-width="${o.size}" stroke-linecap="round" opacity="${o.opacity ?? 1}" />`;
        }
        if (o.type === 'rect') {
          return `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="none" stroke="${o.color}" stroke-width="${o.size}" />`;
        }
        if (o.type === 'sticky') {
          return `<g><rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="${o.color}" stroke="#E6D98A" /><text x="${o.x + 10}" y="${o.y + 24}" font-family="Inter,sans-serif" font-size="14">${escapeHTML(o.text)}</text></g>`;
        }
        if (o.type === 'text') {
          return `<text x="${o.x}" y="${o.y + 20}" fill="${o.color}" font-family="Inter,sans-serif" font-size="18">${escapeHTML(o.text)}</text>`;
        }
        return '';
      }).join('\n');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="900" viewBox="0 0 1400 900"><rect width="100%" height="100%" fill="#F7F7FC"/>${parts}</svg>`;
      downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${workspace.title || 'whiteboard'}.svg`);
    }
  };

  // Remote cursors
  function updateRemoteCursor(id, x, y, name, color) {
    const wrap = $('remote-cursors');
    let el = wrap.querySelector(`[data-pid="${id}"]`);
    if (!el) {
      el = document.createElement('div');
      el.className = 'remote-cursor';
      el.dataset.pid = id;
      el.innerHTML = `<span style="color:${color}">▲</span><span class="remote-cursor-tag" style="background:${color}">${escapeHTML(name)}</span>`;
      wrap.appendChild(el);
    }
    el.style.left = x + 'px';
    el.style.top = y + 'px';
  }
  function removeRemoteCursor(id) {
    const el = $('remote-cursors')?.querySelector(`[data-pid="${id}"]`);
    if (el) el.remove();
  }

  // =========================================================================
  // 6. COLLABORATIVE DOCUMENT MODULE
  // =========================================================================
  function initDocumentModule() {
    const editor = $('doc-editor');
    document.querySelectorAll('.doc-toolbar .tool-btn[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!canEdit()) return;
        document.execCommand(btn.dataset.cmd, false, btn.dataset.val || null);
        editor.focus();
        onDocInput();
      });
    });

    $('doc-insert-table').addEventListener('click', () => {
      if (!canEdit()) return;
      document.execCommand('insertHTML', false, '<table><tr><th>Column 1</th><th>Column 2</th></tr><tr><td>Data</td><td>Data</td></tr></table><p></p>');
      onDocInput();
    });

    $('doc-insert-link').addEventListener('click', () => {
      if (!canEdit()) return;
      const url = prompt('Enter URL (https://...):', 'https://');
      if (url && /^https?:\/\//i.test(url)) {
        document.execCommand('createLink', false, url);
        onDocInput();
      }
    });

    $('doc-insert-img').addEventListener('click', () => {
      if (!canEdit()) return;
      const url = prompt('Enter image URL (https://...):');
      if (url && /^https?:\/\//i.test(url)) {
        document.execCommand('insertImage', false, url);
        onDocInput();
      }
    });

    let docDebounce = null;
    function onDocInput() {
      if (!canEdit()) return;
      updateWordCount();
      clearTimeout(docDebounce);
      docDebounce = setTimeout(() => {
        workspace.document.html = sanitizeHTML(editor.innerHTML);
        Sync.send({ type: 'doc:sync', html: workspace.document.html });
        scheduleAutosave();
      }, 220);
    }
    editor.addEventListener('input', onDocInput);

    $('btn-add-doc-comment').addEventListener('click', () => {
      const inp = $('doc-comment-input');
      const txt = inp.value.trim();
      if (!txt) return;
      workspace.document.comments.push({
        id: 'c_' + cryptoRandomId(4),
        author: me.name,
        text: txt,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
      inp.value = '';
      renderDocComments();
      Sync.send({ type: 'doc:comments', comments: workspace.document.comments });
      scheduleAutosave();
    });

    $('doc-export-docx').addEventListener('click', () => {
      const html = `<html><head><meta charset="utf-8"><title>${escapeHTML(workspace.title)}</title></head><body>${workspace.document.html}</body></html>`;
      downloadBlob(new Blob(['\ufeff', html], { type: 'application/msword' }), `${workspace.title || 'document'}.doc`);
    });

    $('doc-export-pdf').addEventListener('click', () => {
      const w = window.open('', '_blank');
      if (!w) return showToast('Allow popups to print/export PDF.');
      w.document.write(`<html><head><title>${escapeHTML(workspace.title)}</title><style>body{font-family:Inter,sans-serif;padding:40px;max-width:780px;margin:auto;color:#191925}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ddd;padding:8px}</style></head><body>${workspace.document.html}</body></html>`);
      w.document.close();
      w.focus();
      w.print();
    });
  }

  function updateWordCount() {
    const txt = ($('doc-editor').innerText || '').trim();
    const count = txt ? txt.split(/\s+/).length : 0;
    $('doc-word-count').textContent = `${count} words`;
  }

  function renderDocComments() {
    const list = $('doc-comments-list');
    if (!workspace.document.comments.length) {
      list.innerHTML = '<div class="empty-state">No comments yet.</div>';
      return;
    }
    list.innerHTML = workspace.document.comments.map((c) => `
      <div class="comment-item">
        <div class="comment-meta"><b>${escapeHTML(c.author)}</b><span>${escapeHTML(c.time)}</span></div>
        <div>${escapeHTML(c.text)}</div>
      </div>
    `).join('');
  }

  // =========================================================================
  // 7. PROJECT PLANNER & KANBAN TASKS MODULE
  // =========================================================================
  function initTasksModule() {
    $('proj-name').addEventListener('input', (e) => {
      if (!canEdit()) return;
      workspace.project.name = e.target.value;
      syncTasks();
    });
    $('proj-status').addEventListener('change', (e) => {
      if (!canEdit()) return;
      workspace.project.status = e.target.value;
      syncTasks();
    });
    $('proj-date').addEventListener('change', (e) => {
      if (!canEdit()) return;
      workspace.project.targetDate = e.target.value;
      syncTasks();
    });

    $('btn-new-milestone').addEventListener('click', () => {
      if (!canEdit()) return;
      const title = prompt('Milestone title:');
      if (!title) return;
      workspace.project.milestones.push({ id: 'm_' + cryptoRandomId(4), title, done: false });
      renderProjectAndTasks();
      syncTasks();
    });

    $('btn-new-task').addEventListener('click', () => {
      if (!canEdit()) return;
      $('task-assignee-in').value = me.name;
      $('modal-task').classList.remove('hidden');
    });

    $('btn-save-task').addEventListener('click', () => {
      const title = $('task-title-in').value.trim();
      if (!title) return showToast('Enter a task title.');
      const checklist = $('task-check-in').value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((text) => ({ text, done: false }));
      const labels = $('task-labels-in').value
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      workspace.tasks.push({
        id: 't_' + cryptoRandomId(5),
        title,
        desc: $('task-desc-in').value.trim(),
        status: 'backlog',
        priority: $('task-prio-in').value,
        dueDate: $('task-due-in').value,
        assignee: $('task-assignee-in').value.trim(),
        labels,
        checklist
      });

      $('task-title-in').value = '';
      $('task-desc-in').value = '';
      $('task-labels-in').value = '';
      $('task-check-in').value = '';
      $('modal-task').classList.add('hidden');
      renderProjectAndTasks();
      syncTasks();
    });

    // Drag and drop on columns
    document.querySelectorAll('.kanban-cards').forEach((col) => {
      col.addEventListener('dragover', (e) => e.preventDefault());
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!canEdit()) return;
        const tid = e.dataTransfer.getData('text/plain');
        const task = workspace.tasks.find((t) => t.id === tid);
        if (task) {
          task.status = col.dataset.status;
          renderProjectAndTasks();
          syncTasks();
        }
      });
    });
  }

  function syncTasks() {
    Sync.send({ type: 'tasks:sync', tasks: workspace.tasks, project: workspace.project });
    scheduleAutosave();
    window.__osOrdinary?.renderDashboardAll?.();
  }

  function renderProjectAndTasks() {
    $('proj-name').value = workspace.project.name || '';
    $('proj-status').value = workspace.project.status || 'In Progress';
    $('proj-date').value = workspace.project.targetDate || '';

    const ml = $('milestones-list');
    ml.innerHTML = (workspace.project.milestones || []).map((m) => `
      <span class="milestone-chip ${m.done ? 'done' : ''}" data-mid="${m.id}">
        ${m.done ? '✓' : '○'} ${escapeHTML(m.title)}
      </span>
    `).join('');
    ml.querySelectorAll('.milestone-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        if (!canEdit()) return;
        const m = workspace.project.milestones.find((x) => x.id === chip.dataset.mid);
        if (m) { m.done = !m.done; renderProjectAndTasks(); syncTasks(); }
      });
    });

    const statuses = ['backlog', 'inprogress', 'review', 'done'];
    statuses.forEach((st) => {
      const container = document.querySelector(`.kanban-cards[data-status="${st}"]`);
      const items = workspace.tasks.filter((t) => t.status === st);
      $('cnt-' + st).textContent = items.length;
      container.innerHTML = items.map((t) => `
        <div class="task-card" draggable="true" data-tid="${t.id}">
          <div class="task-card-top">
            <span class="prio-tag prio-${t.priority}">${escapeHTML(t.priority)}</span>
            <button class="icon-btn-sm del-task" data-tid="${t.id}" title="Delete Task">✕</button>
          </div>
          <div class="task-title">${escapeHTML(t.title)}</div>
          ${t.desc ? `<div class="task-desc">${escapeHTML(t.desc)}</div>` : ''}
          ${t.labels?.length ? `<div class="task-labels">${t.labels.map((l) => `<span class="label-tag">${escapeHTML(l)}</span>`).join('')}</div>` : ''}
          ${t.checklist?.length ? `<div class="task-checklist">${t.checklist.map((c, idx) => `
            <label><input type="checkbox" class="chk-sub" data-tid="${t.id}" data-idx="${idx}" ${c.done ? 'checked' : ''} /><span>${escapeHTML(c.text)}</span></label>
          `).join('')}</div>` : ''}
          <div class="task-footer">
            <span>${escapeHTML(t.assignee || 'Unassigned')}</span>
            <span>${escapeHTML(t.dueDate || '')}</span>
          </div>
        </div>
      `).join('');

      container.querySelectorAll('.task-card').forEach((card) => {
        card.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', card.dataset.tid));
      });
      container.querySelectorAll('.del-task').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!canEdit()) return;
          workspace.tasks = workspace.tasks.filter((x) => x.id !== btn.dataset.tid);
          renderProjectAndTasks();
          syncTasks();
        });
      });
      container.querySelectorAll('.chk-sub').forEach((chk) => {
        chk.addEventListener('change', () => {
          if (!canEdit()) return;
          const t = workspace.tasks.find((x) => x.id === chk.dataset.tid);
          if (t) { t.checklist[Number(chk.dataset.idx)].done = chk.checked; syncTasks(); }
        });
      });
    });
  }

  // =========================================================================
  // 8. MEETING NOTES & LIVE POLLS MODULE
  // =========================================================================
  function initMeetingsAndPolls() {
    const syncMeet = () => {
      Sync.send({ type: 'meetings:sync', meetings: workspace.meetings });
      scheduleAutosave();
    };
    ['meet-agenda', 'meet-notes', 'meet-decisions'].forEach((id) => {
      const key = id.replace('meet-', '');
      $(id).addEventListener('input', (e) => {
        if (!canEdit()) return;
        workspace.meetings[key] = e.target.value;
        syncMeet();
      });
    });

    $('btn-add-action').addEventListener('click', () => {
      if (!canEdit()) return;
      const inp = $('action-item-input');
      const text = inp.value.trim();
      if (!text) return;
      workspace.meetings.actionItems.push({ id: 'a_' + cryptoRandomId(4), text, done: false });
      inp.value = '';
      renderMeetings();
      syncMeet();
    });

    $('btn-export-notes').addEventListener('click', () => {
      const m = workspace.meetings;
      const md = `# Meeting Notes — ${workspace.title}\n\n## Agenda\n${m.agenda}\n\n## Shared Notes\n${m.notes}\n\n## Key Decisions\n${m.decisions}\n\n## Action Items\n${m.actionItems.map((a) => `- [${a.done ? 'x' : ' '}] ${a.text}`).join('\n')}\n`;
      downloadBlob(new Blob([md], { type: 'text/markdown' }), `${workspace.title || 'meeting-notes'}.md`);
    });

    // Polls
    $('btn-create-poll-toggle').addEventListener('click', () => {
      if (!canEdit()) return;
      $('poll-creator').classList.toggle('hidden');
    });
    $('btn-cancel-poll').addEventListener('click', () => $('poll-creator').classList.add('hidden'));
    $('btn-save-poll').addEventListener('click', () => {
      const q = $('poll-question').value.trim();
      const opts = $('poll-options').value.split(',').map((s) => s.trim()).filter(Boolean);
      if (!q || opts.length < 2) return showToast('Enter a question and at least 2 comma-separated options.');
      workspace.polls.unshift({
        id: 'p_' + cryptoRandomId(4),
        question: q,
        type: $('poll-type').value,
        options: opts.map((label) => ({ label, votes: 0 })),
        voters: []
      });
      $('poll-question').value = '';
      $('poll-options').value = '';
      $('poll-creator').classList.add('hidden');
      renderPolls();
      Sync.send({ type: 'polls:sync', polls: workspace.polls });
      scheduleAutosave();
    });
  }

  function renderMeetings() {
    $('meet-agenda').value = workspace.meetings.agenda || '';
    $('meet-notes').value = workspace.meetings.notes || '';
    $('meet-decisions').value = workspace.meetings.decisions || '';

    const list = $('action-items-list');
    list.innerHTML = (workspace.meetings.actionItems || []).map((a) => `
      <div class="action-item ${a.done ? 'done' : ''}">
        <label><input type="checkbox" data-aid="${a.id}" ${a.done ? 'checked' : ''} /><span>${escapeHTML(a.text)}</span></label>
        <button class="icon-btn-sm del-action" data-aid="${a.id}">✕</button>
      </div>
    `).join('');

    list.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const item = workspace.meetings.actionItems.find((x) => x.id === chk.dataset.aid);
        if (item) {
          item.done = chk.checked;
          renderMeetings();
          Sync.send({ type: 'meetings:sync', meetings: workspace.meetings });
          scheduleAutosave();
        }
      });
    });
    list.querySelectorAll('.del-action').forEach((btn) => {
      btn.addEventListener('click', () => {
        workspace.meetings.actionItems = workspace.meetings.actionItems.filter((x) => x.id !== btn.dataset.aid);
        renderMeetings();
        Sync.send({ type: 'meetings:sync', meetings: workspace.meetings });
        scheduleAutosave();
      });
    });
  }

  function renderPolls() {
    const list = $('polls-list');
    if (!workspace.polls.length) {
      list.innerHTML = '<div class="empty-state">No polls yet. Click <b>+ New Poll</b> to launch an anonymous vote.</div>';
      return;
    }
    list.innerHTML = workspace.polls.map((p) => {
      const total = p.options.reduce((s, o) => s + o.votes, 0);
      return `
        <div class="poll-box">
          <div class="poll-q">${escapeHTML(p.question)} <span class="hint">(${p.type === 'ranking' ? 'Ranking' : 'Single Choice'} · ${total} votes)</span></div>
          ${p.options.map((o, idx) => {
            const pct = total ? Math.round((o.votes / total) * 100) : 0;
            return `
              <div class="poll-opt" data-pid="${p.id}" data-idx="${idx}">
                <div class="poll-bar" style="width:${pct}%"></div>
                <span>${escapeHTML(o.label)}</span>
                <span><b>${o.votes}</b> (${pct}%)</span>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }).join('');

    list.querySelectorAll('.poll-opt').forEach((el) => {
      el.addEventListener('click', () => {
        const p = workspace.polls.find((x) => x.id === el.dataset.pid);
        if (!p) return;
        const idx = Number(el.dataset.idx);
        if (p.type === 'single' && p.voters.includes(me.id)) {
          return showToast('You already voted anonymously in this poll.');
        }
        p.options[idx].votes += 1;
        if (!p.voters.includes(me.id)) p.voters.push(me.id);
        renderPolls();
        Sync.send({ type: 'polls:sync', polls: workspace.polls });
        scheduleAutosave();
      });
    });
  }

  // =========================================================================
  // 9. CLIENT-SIDE PDF ANNOTATOR (PDF.js + pdf-lib)
  // =========================================================================
  const PDFMod = {
    pdfDoc: null,
    rawBytes: null,
    pageNum: 1,
    totalPages: 0,
    tool: 'highlight',
    color: '#8176D9',
    drawing: false,
    current: null,

    init() {
      if (window.pdfjsLib) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }

      document.querySelectorAll('.pdf-tool').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.tool = btn.dataset.pdftool;
          document.querySelectorAll('.pdf-tool').forEach((b) => b.classList.toggle('active', b === btn));
        });
      });
      $('pdf-color').addEventListener('input', (e) => { this.color = e.target.value; });

      $('pdf-file-input').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.size > 20 * 1024 * 1024) return showToast('PDF too large (max 20 MB).');
        const buf = await file.arrayBuffer();
        await this.loadBytes(new Uint8Array(buf));
        e.target.value = '';
      });

      $('pdf-load-sample').addEventListener('click', () => this.loadSamplePDF());
      $('pdf-prev').addEventListener('click', () => { if (this.pageNum > 1) { this.pageNum--; this.renderPage(); } });
      $('pdf-next').addEventListener('click', () => { if (this.pageNum < this.totalPages) { this.pageNum++; this.renderPage(); } });
      $('pdf-undo').addEventListener('click', () => {
        const list = workspace.pdfAnnotations[this.pageNum];
        if (list && list.length) {
          list.pop();
          this.renderAnnotations();
          Sync.send({ type: 'pdf:annot', pdfAnnotations: workspace.pdfAnnotations });
          scheduleAutosave();
        }
      });
      $('pdf-export').addEventListener('click', () => this.exportAnnotatedPDF());

      const ac = $('pdf-annot-canvas');
      ac.addEventListener('pointerdown', (e) => this.onDown(e));
      window.addEventListener('pointermove', (e) => this.onMove(e));
      window.addEventListener('pointerup', () => this.onUp());
    },

    async loadSamplePDF() {
      if (!window.PDFLib) return showToast('pdf-lib is still loading or offline.');
      const doc = await PDFLib.PDFDocument.create();
      const page1 = doc.addPage([600, 780]);
      page1.drawText('Ordinary by Open Sign — Sample Local PDF', { x: 50, y: 720, size: 22 });
      page1.drawText('This PDF was generated 100% locally in your browser.', { x: 50, y: 685, size: 13 });
      page1.drawText('Use Highlight, Draw, Arrow, Text, or Comment tools above.', { x: 50, y: 655, size: 13 });
      const page2 = doc.addPage([600, 780]);
      page2.drawText('Page 2 — Export Annotated PDF', { x: 50, y: 720, size: 20 });
      page2.drawText('Click Export Annotated PDF to download with your markups baked in.', { x: 50, y: 685, size: 13 });
      const bytes = await doc.save();
      await this.loadBytes(bytes);
    },

    async loadBytes(bytes) {
      if (!window.pdfjsLib) return showToast('PDF.js unavailable (offline without cached CDN).');
      this.rawBytes = bytes;
      this.pdfDoc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      this.totalPages = this.pdfDoc.numPages;
      this.pageNum = 1;
      $('pdf-empty-msg').classList.add('hidden');
      await this.renderPage();
    },

    async renderPage() {
      if (!this.pdfDoc) return;
      const page = await this.pdfDoc.getPage(this.pageNum);
      const viewport = page.getViewport({ scale: 1.25 });
      const rc = $('pdf-render-canvas');
      const ac = $('pdf-annot-canvas');
      rc.width = ac.width = viewport.width;
      rc.height = ac.height = viewport.height;
      await page.render({ canvasContext: rc.getContext('2d'), viewport }).promise;
      $('pdf-page-label').textContent = `${this.pageNum} / ${this.totalPages}`;
      this.renderAnnotations();
    },

    onDown(e) {
      if (!this.pdfDoc || !canEdit()) return;
      const rect = $('pdf-annot-canvas').getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (!workspace.pdfAnnotations[this.pageNum]) workspace.pdfAnnotations[this.pageNum] = [];

      if (this.tool === 'text' || this.tool === 'comment') {
        const text = prompt(this.tool === 'comment' ? 'PDF Comment:' : 'Text annotation:');
        if (!text) return;
        workspace.pdfAnnotations[this.pageNum].push({ type: this.tool, x, y, text, color: this.color });
        this.renderAnnotations();
        Sync.send({ type: 'pdf:annot', pdfAnnotations: workspace.pdfAnnotations });
        scheduleAutosave();
        return;
      }

      this.drawing = true;
      if (this.tool === 'draw') {
        this.current = { type: 'draw', points: [{ x, y }], color: this.color };
      } else if (this.tool === 'highlight') {
        this.current = { type: 'highlight', x, y, w: 0, h: 0, color: '#FFE066' };
      } else if (this.tool === 'arrow') {
        this.current = { type: 'arrow', x, y, x2: x, y2: y, color: this.color };
      }
      workspace.pdfAnnotations[this.pageNum].push(this.current);
      this.renderAnnotations();
    },

    onMove(e) {
      if (!this.drawing || !this.current) return;
      const rect = $('pdf-annot-canvas').getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (this.current.type === 'draw') this.current.points.push({ x, y });
      else if (this.current.type === 'highlight') { this.current.w = x - this.current.x; this.current.h = y - this.current.y; }
      else if (this.current.type === 'arrow') { this.current.x2 = x; this.current.y2 = y; }
      this.renderAnnotations();
    },

    onUp() {
      if (!this.drawing) return;
      this.drawing = false;
      this.current = null;
      Sync.send({ type: 'pdf:annot', pdfAnnotations: workspace.pdfAnnotations });
      scheduleAutosave();
    },

    renderAnnotations() {
      const ac = $('pdf-annot-canvas');
      const ctx = ac.getContext('2d');
      ctx.clearRect(0, 0, ac.width, ac.height);
      const list = workspace?.pdfAnnotations?.[this.pageNum] || [];
      for (const a of list) {
        ctx.save();
        if (a.type === 'highlight') {
          ctx.fillStyle = a.color || '#FFE066';
          ctx.globalAlpha = 0.35;
          ctx.fillRect(a.x, a.y, a.w, a.h);
        } else if (a.type === 'draw' && a.points.length) {
          ctx.strokeStyle = a.color;
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.points[0].x, a.points[0].y);
          for (let i = 1; i < a.points.length; i++) ctx.lineTo(a.points[i].x, a.points[i].y);
          ctx.stroke();
        } else if (a.type === 'arrow') {
          ctx.strokeStyle = a.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.x2, a.y2);
          ctx.stroke();
        } else if (a.type === 'text' || a.type === 'comment') {
          ctx.fillStyle = a.color || '#8176D9';
          ctx.font = '600 14px Inter, sans-serif';
          ctx.fillText((a.type === 'comment' ? '💬 ' : '') + a.text, a.x, a.y);
        }
        ctx.restore();
      }
    },

    async exportAnnotatedPDF() {
      if (!this.rawBytes || !window.PDFLib) return showToast('Load a PDF first.');
      const pdfDoc = await PDFLib.PDFDocument.load(this.rawBytes);
      const ac = $('pdf-annot-canvas');
      const pngUrl = ac.toDataURL('image/png');
      const pngImg = await pdfDoc.embedPng(pngUrl);
      const page = pdfDoc.getPages()[this.pageNum - 1];
      const { width, height } = page.getSize();
      page.drawImage(pngImg, { x: 0, y: 0, width, height });
      const out = await pdfDoc.save();
      downloadBlob(new Blob([out], { type: 'application/pdf' }), `${workspace.title || 'annotated'}.pdf`);
    }
  };

  // =========================================================================
  // 10. PARTICIPANTS, ROOM ENTRY & STORAGE MODALS
  // =========================================================================
  function renderParticipants() {
    window.__osTeamChat?.onParticipantsUpdated?.();
    const stack = $('participant-avatars');
    const modalList = $('participants-modal-list');
    const all = Array.from(participants.values());

    stack.innerHTML = all.slice(0, 5).map((p) => `
      <div class="avatar" style="background:${p.color}" title="${escapeHTML(p.name)} (${p.role})">${initials(p.name)}</div>
    `).join('');

    modalList.innerHTML = all.map((p) => `
      <div class="participant-row">
        <div class="participant-info">
          <div class="avatar" style="background:${p.color};margin:0">${initials(p.name)}</div>
          <div>
            <b>${escapeHTML(p.name)}</b> ${p.id === me.id ? '<span class="hint">(You)</span>' : ''}
            <div class="hint">${p.role}</div>
          </div>
        </div>
        ${me.role === 'host' && p.id !== me.id ? `
          <div class="btn-row">
            <select class="select-sm role-select" data-pid="${p.id}">
              <option value="editor" ${p.role === 'editor' ? 'selected' : ''}>Editor</option>
              <option value="viewer" ${p.role === 'viewer' ? 'selected' : ''}>Viewer</option>
            </select>
            <button class="btn btn-ghost btn-xs text-danger kick-btn" data-pid="${p.id}">Remove</button>
          </div>
        ` : ''}
      </div>
    `).join('');

    modalList.querySelectorAll('.role-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        const pid = sel.dataset.pid;
        if (participants.has(pid)) participants.get(pid).role = sel.value;
        Sync.send({ type: 'room:role', targetId: pid, role: sel.value });
        renderParticipants();
      });
    });
    modalList.querySelectorAll('.kick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.pid;
        participants.delete(pid);
        Sync.send({ type: 'room:removed', targetId: pid });
        renderParticipants();
      });
    });
  }

  function hydrateAllModules() {
    $('workspace-title-input').value = workspace.title || 'Untitled Workspace';
    $('room-code-badge').textContent = workspace.roomCode;
    $('role-badge').textContent = me.role[0].toUpperCase() + me.role.slice(1);
    $('chk-lock-room').checked = !!workspace.locked;
    $('host-controls').style.display = me.role === 'host' ? 'block' : 'none';

    $('doc-editor').innerHTML = sanitizeHTML(workspace.document.html || '');
    updateWordCount();
    renderDocComments();
    renderProjectAndTasks();
    renderMeetings();
    renderPolls();
    WB.render();
    PDFMod.renderAnnotations();
    window.__osCollabUI?.refreshAll?.();
    window.__osTeamChat?.onWorkspaceReady?.();
    window.__osOrdinary?.renderDashboardAll?.();
  }

  async function enterWorkspace(ws, displayName, role) {
    workspace = ws;
    const savedName = displayName.trim() || localStorage.getItem('osc_display_name') || 'Guest';
    localStorage.setItem('osc_display_name', savedName);

    me = {
      id: 'p_' + cryptoRandomId(6),
      name: savedName,
      color: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      role
    };
    sessionStorage.setItem('osc_me', JSON.stringify(me));
    sessionStorage.setItem('osc_room', workspace.roomCode);

    participants.clear();
    participants.set(me.id, me);

    $('landing-view').classList.add('hidden');
    $('workspace-view').classList.remove('hidden');

    document.body.classList.add('ws-lock-scroll');
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (robotsMeta) robotsMeta.setAttribute('content', 'noindex, nofollow, noarchive');
    window.__osCollabUI?.onEnterRoom?.(workspace.roomCode);
    await Storage.save(workspace);
    hydrateAllModules();
    renderParticipants();
    Sync.connect(workspace.roomCode);
    window.dispatchEvent(new Event('resize'));
  }

  function leaveWorkspace() {
    Sync.disconnect();
    workspace = null;
    $('workspace-view').classList.add('hidden');
    $('landing-view').classList.remove('hidden');
    document.body.classList.remove('ws-lock-scroll');
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (robotsMeta) robotsMeta.setAttribute('content', 'index, follow');
    window.__osCollabUI?.onLeaveRoom?.();
    refreshSavedList();
  }

  async function refreshSavedList() {
    const list = $('saved-workspaces-list');
    const items = await Storage.getAll();
    if (!items.length) {
      list.innerHTML = '<div class="empty-state">No local workspaces saved yet. Create one above to get started.</div>';
      return;
    }
    list.innerHTML = items.map((w) => `
      <div class="saved-item">
        <div class="saved-item-meta">
          <span class="saved-item-title">${escapeHTML(w.title)}</span>
          <span class="hint">Room ${escapeHTML(w.roomCode)} · Updated ${new Date(w.updatedAt).toLocaleString()}</span>
        </div>
        <div class="saved-item-actions">
          <button class="btn btn-primary btn-xs open-ws" data-id="${w.id}">Open</button>
          <button class="btn btn-ghost btn-xs text-danger del-ws" data-id="${w.id}">Delete</button>
        </div>
      </div>
    `).join('');

    list.querySelectorAll('.open-ws').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ws = await Storage.get(btn.dataset.id);
        if (!ws) return;
        const name = $('create-name').value.trim() || localStorage.getItem('osc_display_name') || 'Host';
        enterWorkspace(ws, name, 'host');
      });
    });
    list.querySelectorAll('.del-ws').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await Storage.remove(btn.dataset.id);
        refreshSavedList();
      });
    });
  }

  function openInviteModal() {
    const inviteUrl = window.__osCollabUI?.buildInviteUrl ? window.__osCollabUI.buildInviteUrl(workspace.roomCode) : `${window.location.origin}/ordinary/w/${encodeURIComponent(workspace.roomCode)}`;
    $('invite-link-input').value = inviteUrl;
    $('invite-code-input').value = workspace.roomCode;
    const qr = $('qr-container');
    qr.innerHTML = '';
    if (window.QRCode) {
      new QRCode(qr, { text: inviteUrl, width: 120, height: 120, colorDark: '#191925', colorLight: '#F7F7FC' });
    } else {
      qr.textContent = workspace.roomCode;
    }
    $('modal-invite').classList.remove('hidden');
  }

  function handleImportJSON(file) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) return showToast('File too large.');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!parsed || typeof parsed !== 'object' || !parsed.whiteboard || !parsed.document) {
          return showToast('Invalid Ordinary workspace file.');
        }
        parsed.id = 'ws_' + cryptoRandomId(8);
        parsed.document.html = sanitizeHTML(parsed.document.html || '');
        await Storage.save(parsed);
        showToast('Workspace imported!');
        if (workspace) {
          workspace = parsed;
          hydrateAllModules();
          Sync.send({ type: 'state:full', workspace });
        } else {
          refreshSavedList();
        }
      } catch {
        showToast('Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
  }

  // =========================================================================
  // 11. BOOTSTRAP
  // =========================================================================
  async function boot() {
    await Storage.init();

    // Register Service Worker for offline support
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    const savedName = localStorage.getItem('osc_display_name') || '';
    $('create-name').value = savedName;
    $('join-name').value = savedName;

    // Check URL hash for room invitation
    const hashMatch = window.location.hash.match(/room=([A-Za-z0-9-]+)/);
    if (hashMatch) {
      $('join-code').value = decodeURIComponent(hashMatch[1]);
    }

    await refreshSavedList();

    // Landing actions
    $('btn-create-room').addEventListener('click', () => {
      const name = $('create-name').value.trim();
      if (!name) return showToast('Please enter a display name.');
      const title = $('create-title').value.trim() || 'Untitled Workspace';
      enterWorkspace(createDefaultWorkspace(generateRoomCode(), title), name, 'host');
    });

    $('btn-join-room').addEventListener('click', () => {
      const name = $('join-name').value.trim();
      let code = $('join-code').value.trim();
      if (!name) return showToast('Please enter a display name.');
      const m = code.match(/(?:room=|\/w\/)([A-Za-z0-9-]+)/);
      if (m) code = decodeURIComponent(m[1]);
      if (!code) return showToast('Enter a room code or invite link.');
      enterWorkspace(createDefaultWorkspace(code.toUpperCase(), 'Shared Workspace'), name, 'editor');
    });

    $('btn-import-landing').addEventListener('click', () => $('import-json-input').click());
    $('btn-clear-all-data').addEventListener('click', async () => {
      if (!confirm('Delete all locally saved workspaces and preferences?')) return;
      await Storage.clearAll();
      localStorage.clear();
      sessionStorage.clear();
      refreshSavedList();
      showToast('All browser data cleared.');
    });

    // Topbar & navigation
    $('btn-back-home').addEventListener('click', leaveWorkspace);
    $('workspace-title-input').addEventListener('input', (e) => {
      if (!canEdit()) return;
      workspace.title = e.target.value;
      Sync.send({ type: 'meta:title', title: workspace.title });
      scheduleAutosave();
    });
    $('room-code-badge').addEventListener('click', () => {
      navigator.clipboard?.writeText(workspace.roomCode);
      showToast('Room code copied: ' + workspace.roomCode);
    });

    document.querySelectorAll('.module-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll('.module-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.module-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tab));
        if (tab === 'whiteboard') window.dispatchEvent(new Event('resize'));
      });
    });

    // Modals
    $('btn-open-invite').addEventListener('click', openInviteModal);
    $('btn-open-storage').addEventListener('click', () => $('modal-storage').classList.remove('hidden'));
    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
    });

    $('btn-copy-link').addEventListener('click', () => {
      navigator.clipboard?.writeText($('invite-link-input').value);
      showToast('Invitation link copied.');
    });
    $('btn-copy-code').addEventListener('click', () => {
      navigator.clipboard?.writeText($('invite-code-input').value);
      showToast('Room code copied.');
    });
    $('chk-lock-room').addEventListener('change', (e) => {
      workspace.locked = e.target.checked;
      scheduleAutosave();
      showToast(workspace.locked ? 'Room locked.' : 'Room unlocked.');
    });
    $('btn-follow-toggle').addEventListener('click', () => {
      followHost = !followHost;
      $('btn-follow-toggle').textContent = `Follow Host Viewport: ${followHost ? 'On' : 'Off'}`;
    });

    // WebRTC manual P2P buttons
    $('btn-rtc-create-offer').addEventListener('click', () => Sync.createOffer());
    $('btn-rtc-accept-offer').addEventListener('click', () => Sync.acceptOffer());
    $('btn-rtc-accept-answer').addEventListener('click', () => Sync.acceptAnswer());

    // Storage modal actions
    $('btn-save-now').addEventListener('click', async () => {
      await Storage.save(workspace);
      showToast('Snapshot saved to IndexedDB.');
    });
    $('btn-duplicate-ws').addEventListener('click', async () => {
      const copy = JSON.parse(JSON.stringify(workspace));
      copy.id = 'ws_' + cryptoRandomId(8);
      copy.title = (workspace.title || 'Workspace') + ' (Copy)';
      copy.roomCode = generateRoomCode();
      await Storage.save(copy);
      showToast('Workspace duplicated locally.');
    });
    $('btn-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' });
      downloadBlob(blob, `${workspace.title || 'workspace'}.json`);
    });
    $('btn-export-zip').addEventListener('click', async () => {
      if (!window.JSZip) return showToast('JSZip unavailable offline.');
      const zip = new JSZip();
      zip.file('workspace.json', JSON.stringify(workspace, null, 2));
      zip.file('document.html', workspace.document.html || '');
      const m = workspace.meetings;
      zip.file('meeting-notes.md', `# ${workspace.title}\n\n## Agenda\n${m.agenda}\n\n## Notes\n${m.notes}\n\n## Decisions\n${m.decisions}\n`);
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, `${workspace.title || 'workspace'}-bundle.zip`);
    });
    $('import-json-input').addEventListener('change', (e) => {
      handleImportJSON(e.target.files[0]);
      e.target.value = '';
    });
    $('btn-delete-ws').addEventListener('click', async () => {
      if (!confirm('Delete this local workspace from IndexedDB?')) return;
      await Storage.remove(workspace.id);
      $('modal-storage').classList.add('hidden');
      leaveWorkspace();
      showToast('Workspace deleted.');
    });

    // Online / Offline listeners
    window.addEventListener('online', () => {
      if ($('landing-offline-badge')) $('landing-offline-badge').textContent = 'Local-First & Private';
      Sync.updateConnUI();
    });
    window.addEventListener('offline', () => {
      if ($('landing-offline-badge')) $('landing-offline-badge').textContent = 'Offline Mode (Local Only)';
      Sync.updateConnUI();
    });

    // Init all feature modules
    WB.init();
    initDocumentModule();
    initTasksModule();
    initMeetingsAndPolls();
    PDFMod.init();

    // Expose safe internal hook for responsive workspace UI & routing enhancer
    window.__osCollabCore = {
      getWorkspace: () => workspace,
      getMe: () => me,
      setMeName: (newName) => {
        if (!me) return;
        me.name = newName;
        localStorage.setItem('osc_display_name', newName);
        sessionStorage.setItem('osc_me', JSON.stringify(me));
        participants.set(me.id, me);
        renderParticipants();
        Sync.send({ type: 'presence', user: me });
      },
      getParticipants: () => Array.from(participants.values()),
      canEdit,
      Storage,
      Sync,
      WB,
      enterWorkspace,
      leaveWorkspace,
      createDefaultWorkspace,
      generateRoomCode,
      scheduleAutosave,
      showToast,
      hydrateAllModules,
      escapeHTML,
      sanitizeHTML,
    };
    window.dispatchEvent(new CustomEvent('opensign:collab-ready'));
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
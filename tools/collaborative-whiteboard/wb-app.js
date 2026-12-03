(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const WB = window.OpenSignWB;
  if (!WB) return;

  const STROKE_PALETTE = ["#191925", "#8176D9", "#31B995", "#DE8B91", "#EAC36C", "#056CB8", "#77788A"];
  const FILL_PALETTE = ["transparent", "#FFFFFF", "#EAE8FA", "#EAF7F3", "#FEF08A", "#FCE7F3", "#E0F2FE"];

  const state = {
    view: "landing", // landing | workspace | present
    roomId: "",
    title: "Untitled Whiteboard",
    background: "dots", // plain | dots | grid | ruled
    gridSnap: false,
    tool: "select", // select | hand | pen | pencil | marker | highlighter | eraser | text | shape | connector | sticky | frame | comment | laser
    shapeType: "roundrect",
    stickyColor: "#FEF08A",
    stroke: "#191925",
    fill: "#FFFFFF",
    strokeWidth: 2,
    opacity: 1,
    fontSize: 15,
    fontFamily: "Inter",
    textAlign: "left",
    lineStyle: "solid",

    // Infinite canvas camera
    camX: 0,
    camY: 0,
    zoom: 1,

    // Board state (CRDT LWW object map)
    objects: {},
    selectedIds: new Set(),
    chat: [],
    comments: {},
    versions: [],
    clipboard: [],

    // Collaborator-safe per-user undo/redo stacks (storing inverse ops)
    undoStack: [],
    redoStack: [],

    // Live interaction
    isDragging: false,
    dragMode: null, // pan | draw | shape | move | resize | marquee | connector | laser
    dragStartWorld: null,
    dragStartScreen: null,
    dragOrigMap: null,
    activeDraftObj: null,
    marqueeRect: null,
    laserTrail: [],
    spaceDown: false,
    handRaised: false,

    // Presentation & Timer
    presentFrameIdx: 0,
    followPresenter: false,
    timerEndAt: null,
    timerInterval: null,
    drawerOpen: false,
    drawerTab: "people", // people | chat | comments | frames | versions
    autosaveTimer: null,
    pendingPdf: null,
  };

  /* ---------- Utilities ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
  }

  function esc(str) {
    return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\x22/g, "&quot;").replace(/\x27/g, "&#39;");
  }

  function downloadBlob(blob, filename) {
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  function snapVal(v) {
    return state.gridSnap ? Math.round(v / 24) * 24 : v;
  }

  function screenToWorld(sx, sy) {
    return { x: (sx - state.camX) / state.zoom, y: (sy - state.camY) / state.zoom };
  }

  function worldToScreen(wx, wy) {
    return { x: wx * state.zoom + state.camX, y: wy * state.zoom + state.camY };
  }

  function canEdit() {
    return WB.PermissionManager.canEdit(collab.role);
  }

  function getFrames() {
    return Object.values(state.objects)
      .filter((o) => o.type === "frame")
      .sort((a, b) => (a.order ?? a.z ?? 0) - (b.order ?? b.z ?? 0));
  }

  /* ---------- Collaboration Instance ---------- */
  const collab = new WB.CollaborationManager({
    getFullSnapshot: () => ({
      title: state.title,
      background: state.background,
      objects: state.objects,
      chat: state.chat,
      comments: state.comments,
      versions: state.versions,
    }),

    onTransportChange: ({ label, isOnline }) => {
      if ($("wbSyncStatusLbl")) $("wbSyncStatusLbl").textContent = label;
      if ($("wbSyncDot")) $("wbSyncDot").classList.toggle("is-local", !isOnline);
    },

    onParticipantsChange: (parts) => {
      renderAvatars(parts);
      renderDrawer();
      renderRemoteCursors(parts);
    },

    onCursorUpdate: (parts) => {
      renderRemoteCursors(parts);
    },

    onRoleChange: (newRole) => {
      applyRolePermissions();
      toast(`Your role is now ${newRole}.`);
    },

    onNotice: (msg) => toast(msg),

    onRejected: (reason) => {
      toast(reason, "error");
      exitToLanding();
    },

    onReaction: (emoji) => {
      const layer = $("wbReactionsLayer");
      if (!layer) return;
      const el = document.createElement("span");
      el.className = "wb-reaction-float";
      el.textContent = emoji;
      el.style.left = `${18 + Math.random() * 64}%`;
      layer.appendChild(el);
      setTimeout(() => el.remove(), 2200);
    },

    onFullState: (full, meta) => {
      if (meta?.title) { state.title = meta.title; if ($("wbTitleInput")) $("wbTitleInput").value = state.title; }
      if (meta?.background) state.background = meta.background;
      if (full?.objects) state.objects = { ...full.objects };
      if (Array.isArray(full?.chat)) state.chat = [...full.chat];
      if (full?.comments) state.comments = { ...full.comments };
      if (meta?.timer) applyRemoteTimer(meta.timer);
      if (meta?.presenter && state.followPresenter) applyPresenterViewport(meta.presenter);
      requestRender();
      renderDrawer();
    },

    onRemoteOp: (op) => {
      applyOpLocally(op, false);
    },
  });

  /* ---------- Board Mutation Engine (LWW + Collaborator-Safe Undo) ---------- */
  function commitUpsert(objs, recordUndo = true) {
    if (!canEdit()) { toast("Viewer mode: editing is disabled.", "error"); return; }
    const list = Array.isArray(objs) ? objs : [objs];
    const prevList = [];
    const nextList = [];

    for (const o of list) {
      prevList.push(state.objects[o.id] ? JSON.parse(JSON.stringify(state.objects[o.id])) : null);
      const stamped = { ...o, updatedAt: Date.now(), authorId: collab.userId };
      state.objects[stamped.id] = stamped;
      nextList.push(JSON.parse(JSON.stringify(stamped)));
      collab.sendOp({ kind: "upsert", object: stamped });
    }

    if (recordUndo) {
      state.undoStack.push({ kind: "batch", prev: prevList, next: nextList });
      if (state.undoStack.length > 60) state.undoStack.shift();
      state.redoStack = [];
      updateUndoButtons();
    }

    scheduleAutoSave();
    requestRender();
    if (state.drawerOpen) renderDrawer();
  }

  function commitDelete(ids, recordUndo = true) {
    if (!canEdit()) return;
    const valid = ids.filter((id) => state.objects[id] && !state.objects[id].locked);
    if (!valid.length) return;

    const prevList = valid.map((id) => JSON.parse(JSON.stringify(state.objects[id])));
    for (const id of valid) {
      delete state.objects[id];
      state.selectedIds.delete(id);
    }
    collab.sendOp({ kind: "delete", ids: valid });

    if (recordUndo) {
      state.undoStack.push({ kind: "batch", prev: prevList, next: valid.map(() => null) });
      state.redoStack = [];
      updateUndoButtons();
    }

    updatePropertyBar();
    scheduleAutoSave();
    requestRender();
    if (state.drawerOpen) renderDrawer();
  }

  function applyOpLocally(op, broadcast = false) {
    if (op.kind === "upsert" && op.object?.id) {
      const cur = state.objects[op.object.id];
      if (!cur || (op.object.updatedAt || 0) >= (cur.updatedAt || 0)) {
        state.objects[op.object.id] = op.object;
      }
    } else if (op.kind === "delete" && Array.isArray(op.ids)) {
      for (const id of op.ids) { delete state.objects[id]; state.selectedIds.delete(id); }
    } else if (op.kind === "clear") {
      state.objects = {};
      state.selectedIds.clear();
    } else if (op.kind === "meta" && op.meta) {
      if (op.meta.title !== undefined) { state.title = op.meta.title; if ($("wbTitleInput")) $("wbTitleInput").value = state.title; }
      if (op.meta.background) state.background = op.meta.background;
    } else if (op.kind === "chat" && op.message) {
      state.chat.push(op.message);
      if (state.drawerTab === "chat" && state.drawerOpen) renderDrawer();
      else toast(`${op.message.sender}: ${op.message.text.slice(0, 48)}`);
    } else if (op.kind === "comment" && op.comment) {
      state.comments[op.comment.id] = op.comment;
      if (state.drawerOpen) renderDrawer();
    } else if (op.kind === "presenter" && op.presenter) {
      if (state.followPresenter || state.view === "present") applyPresenterViewport(op.presenter);
    } else if (op.kind === "timer" && op.timer) {
      applyRemoteTimer(op.timer);
    } else if (op.kind === "announce" && op.text) {
      showAnnouncement(op.text);
    }
    if (broadcast) collab.sendOp(op);
    requestRender();
  }

  function doUndo() {
    if (!canEdit() || !state.undoStack.length) return;
    const entry = state.undoStack.pop();
    state.redoStack.push(entry);
    for (let i = 0; i < entry.prev.length; i++) {
      const prev = entry.prev[i];
      const next = entry.next[i];
      if (prev) {
        const restored = { ...prev, updatedAt: Date.now() };
        state.objects[restored.id] = restored;
        collab.sendOp({ kind: "upsert", object: restored });
      } else if (next) {
        delete state.objects[next.id];
        state.selectedIds.delete(next.id);
        collab.sendOp({ kind: "delete", ids: [next.id] });
      }
    }
    updateUndoButtons();
    updatePropertyBar();
    scheduleAutoSave();
    requestRender();
  }

  function doRedo() {
    if (!canEdit() || !state.redoStack.length) return;
    const entry = state.redoStack.pop();
    state.undoStack.push(entry);
    for (let i = 0; i < entry.next.length; i++) {
      const prev = entry.prev[i];
      const next = entry.next[i];
      if (next) {
        const restored = { ...next, updatedAt: Date.now() };
        state.objects[restored.id] = restored;
        collab.sendOp({ kind: "upsert", object: restored });
      } else if (prev) {
        delete state.objects[prev.id];
        state.selectedIds.delete(prev.id);
        collab.sendOp({ kind: "delete", ids: [prev.id] });
      }
    }
    updateUndoButtons();
    updatePropertyBar();
    scheduleAutoSave();
    requestRender();
  }

  function updateUndoButtons() {
    if ($("wbUndoBtn")) $("wbUndoBtn").disabled = !canEdit() || state.undoStack.length === 0;
    if ($("wbRedoBtn")) $("wbRedoBtn").disabled = !canEdit() || state.redoStack.length === 0;
  }

  /* ---------- Auto-Save & Version Snapshots ---------- */
  function scheduleAutoSave() {
    if (!state.roomId) return;
    if ($("wbSaveStatus")) $("wbSaveStatus").textContent = "Saving...";
    clearTimeout(state.autosaveTimer);
    state.autosaveTimer = setTimeout(() => {
      const ok = WB.BoardPersistence.saveBoard(state.roomId, {
        title: state.title,
        background: state.background,
        objects: state.objects,
        chat: state.chat,
        comments: state.comments,
        versions: state.versions,
      });
      if ($("wbSaveStatus")) $("wbSaveStatus").textContent = ok ? "Saved" : "Storage full";
    }, 600);
  }

  function createVersionSnapshot(label = "") {
    const snap = {
      id: WB.uid("ver"),
      label: label || `Snapshot ${state.versions.length + 1}`,
      contributor: collab.userName,
      at: Date.now(),
      objects: JSON.parse(JSON.stringify(state.objects)),
    };
    state.versions.unshift(snap);
    if (state.versions.length > 20) state.versions.length = 20;
    scheduleAutoSave();
    if (state.drawerOpen && state.drawerTab === "versions") renderDrawer();
    toast(`Saved version "${snap.label}".`);
  }

  /* =========================================================
     INFINITE CANVAS RENDERING & MINI-MAP
     ========================================================= */
  let rafId = null;
  function requestRender() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      renderCanvas();
    });
  }

  function resizeCanvas() {
    const c = $("wbCanvas");
    if (!c || state.view === "landing") return;
    const rect = c.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.max(1, Math.round(rect.width * dpr));
    c.height = Math.max(1, Math.round(rect.height * dpr));
    requestRender();
  }

  function drawBackground(ctx, width, height) {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    if (state.background === "plain") return;

    const step = 24 * state.zoom;
    if (step < 6) return;
    const offX = ((state.camX % step) + step) % step;
    const offY = ((state.camY % step) + step) % step;

    ctx.save();
    if (state.background === "dots") {
      ctx.fillStyle = "#D5D3E4";
      for (let x = offX; x < width; x += step) {
        for (let y = offY; y < height; y += step) {
          ctx.fillRect(x, y, 1.8, 1.8);
        }
      }
    } else if (state.background === "grid") {
      ctx.strokeStyle = "#EFEFF7";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = offX; x < width; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
      for (let y = offY; y < height; y += step) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
      ctx.stroke();
    } else if (state.background === "ruled") {
      ctx.strokeStyle = "#ECEBF5";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = offY; y < height; y += step * 1.4) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
      ctx.stroke();
    }
    ctx.restore();
  }

  function renderCanvas() {
    const c = $("wbCanvas");
    if (!c) return;
    const ctx = c.getContext("2d");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = c.width / dpr;
    const cssH = c.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);
    drawBackground(ctx, cssW, cssH);

    ctx.save();
    ctx.translate(state.camX, state.camY);
    ctx.scale(state.zoom, state.zoom);

    const allObjs = Object.values(state.objects).sort((a, b) => {
      if (a.type === "frame" && b.type !== "frame") return -1;
      if (b.type === "frame" && a.type !== "frame") return 1;
      return (a.z || 0) - (b.z || 0);
    });

    for (const obj of allObjs) {
      WB.drawSingleObject(ctx, obj, state.objects, requestRender);
    }
    if (state.activeDraftObj) {
      WB.drawSingleObject(ctx, state.activeDraftObj, state.objects, requestRender);
    }

    // Draw selection bounding boxes + resize handle
    if (state.selectedIds.size > 0 && state.view === "workspace") {
      for (const id of state.selectedIds) {
        const obj = state.objects[id];
        if (!obj) continue;
        const b = WB.getObjectBounds(obj, state.objects);
        ctx.save();
        ctx.strokeStyle = obj.locked ? "#EAC36C" : "#8176D9";
        ctx.lineWidth = 1.6 / state.zoom;
        ctx.setLineDash(obj.locked ? [4 / state.zoom, 3 / state.zoom] : []);
        ctx.strokeRect(b.x - 3 / state.zoom, b.y - 3 / state.zoom, b.w + 6 / state.zoom, b.h + 6 / state.zoom);

        if (!obj.locked && state.selectedIds.size === 1 && obj.type !== "path" && obj.type !== "connector") {
          const hs = 8 / state.zoom;
          ctx.fillStyle = "#FFFFFF";
          ctx.strokeStyle = "#8176D9";
          ctx.fillRect(b.x + b.w - hs / 2, b.y + b.h - hs / 2, hs, hs);
          ctx.strokeRect(b.x + b.w - hs / 2, b.y + b.h - hs / 2, hs, hs);
        }
        ctx.restore();
      }
    }

    // Marquee box
    if (state.marqueeRect) {
      const m = state.marqueeRect;
      ctx.save();
      ctx.fillStyle = "rgba(129, 118, 217, 0.12)";
      ctx.strokeStyle = "#8176D9";
      ctx.lineWidth = 1.2 / state.zoom;
      ctx.fillRect(m.x, m.y, m.w, m.h);
      ctx.strokeRect(m.x, m.y, m.w, m.h);
      ctx.restore();
    }

    // Laser pointer fading trail
    if (state.laserTrail.length > 1) {
      const now = Date.now();
      state.laserTrail = state.laserTrail.filter((p) => now - p.t < 750);
      if (state.laserTrail.length > 1) {
        ctx.save();
        ctx.lineCap = "round";
        for (let i = 1; i < state.laserTrail.length; i++) {
          const p0 = state.laserTrail[i - 1], p1 = state.laserTrail[i];
          const alpha = Math.max(0, 1 - (now - p1.t) / 750);
          ctx.strokeStyle = `rgba(222, 65, 80, ${alpha})`;
          ctx.lineWidth = (5 * alpha) / state.zoom;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
        requestRender();
      }
    }

    ctx.restore();
    ctx.restore();

    if ($("wbZoomLbl")) $("wbZoomLbl").textContent = `${Math.round(state.zoom * 100)}%`;
    renderMinimap(cssW, cssH);
  }

  function renderMinimap(viewW, viewH) {
    const mm = $("wbMinimap");
    const boxEl = $("wbMinimapBox");
    if (!mm || !boxEl || boxEl.hidden) return;
    const ctx = mm.getContext("2d");
    const mw = mm.width = 180, mh = mm.height = 112;
    ctx.fillStyle = "#FAF9FE";
    ctx.fillRect(0, 0, mw, mh);

    const objs = Object.values(state.objects);
    const bounds = WB.ExportManager.computeExportBox(objs);
    const sc = Math.min((mw - 12) / bounds.w, (mh - 12) / bounds.h);
    const ox = (mw - bounds.w * sc) / 2 - bounds.x * sc;
    const oy = (mh - bounds.h * sc) / 2 - bounds.y * sc;

    for (const o of objs) {
      const b = WB.getObjectBounds(o, state.objects);
      ctx.fillStyle = o.type === "sticky" ? (o.fill || "#FEF08A") : o.type === "frame" ? "#EAE8FA" : "#8176D9";
      ctx.fillRect(b.x * sc + ox, b.y * sc + oy, Math.max(3, b.w * sc), Math.max(2, b.h * sc));
    }

    // Current viewport rectangle
    const vx = (-state.camX / state.zoom) * sc + ox;
    const vy = (-state.camY / state.zoom) * sc + oy;
    const vw = (viewW / state.zoom) * sc;
    const vh = (viewH / state.zoom) * sc;
    ctx.strokeStyle = "#8176D9";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx, vy, vw, vh);
  }

  /* ---------- Camera Helpers ---------- */
  function zoomAt(factor, clientX, clientY) {
    const c = $("wbCanvas");
    if (!c) return;
    const r = c.getBoundingClientRect();
    const sx = (clientX ?? r.left + r.width / 2) - r.left;
    const sy = (clientY ?? r.top + r.height / 2) - r.top;
    const before = screenToWorld(sx, sy);
    state.zoom = Math.max(0.2, Math.min(4, +(state.zoom * factor).toFixed(3)));
    state.camX = sx - before.x * state.zoom;
    state.camY = sy - before.y * state.zoom;
    requestRender();
    renderRemoteCursors(collab.participants);
  }

  function fitBoxToScreen(box, pad = 64) {
    const c = $("wbCanvas");
    if (!c) return;
    const r = c.getBoundingClientRect();
    const sc = Math.min(2.2, Math.max(0.25, Math.min((r.width - pad * 2) / Math.max(100, box.w), (r.height - pad * 2) / Math.max(100, box.h))));
    state.zoom = sc;
    state.camX = r.width / 2 - (box.x + box.w / 2) * sc;
    state.camY = r.height / 2 - (box.y + box.h / 2) * sc;
    requestRender();
  }

  function fitEntireBoard() {
    const objs = Object.values(state.objects);
    if (!objs.length) { state.camX = 0; state.camY = 0; state.zoom = 1; requestRender(); return; }
    fitBoxToScreen(WB.ExportManager.computeExportBox(objs));
  }

  /* ---------- Inline Text Editing on Double-Click ---------- */
  function openInlineTextEditor(obj) {
    if (!canEdit() || obj.locked) return;
    const existing = $("wbInlineEditor");
    if (existing) existing.remove();

    const b = WB.getObjectBounds(obj, state.objects);
    const tl = worldToScreen(b.x, b.y);
    const ta = document.createElement("textarea");
    ta.id = "wbInlineEditor";
    ta.className = "wb-text-editor";
    ta.value = obj.text || "";
    ta.style.left = `${Math.max(8, tl.x)}px`;
    ta.style.top = `${Math.max(8, tl.y)}px`;
    ta.style.width = `${Math.max(140, b.w * state.zoom)}px`;
    ta.style.height = `${Math.max(46, b.h * state.zoom)}px`;
    ta.style.fontSize = `${Math.max(12, (obj.fontSize || 15) * state.zoom)}px`;
    $("wbCanvasArea").appendChild(ta);
    ta.focus();
    ta.select();

    const finish = () => {
      const val = ta.value;
      ta.remove();
      if (val !== (obj.text || "")) {
        commitUpsert({ ...obj, text: val });
      }
    };
    ta.addEventListener("blur", finish, { once: true });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { ta.value = obj.text || ""; ta.blur(); }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") ta.blur();
    });
  }

  /* ---------- Tool Selection & Property Bar ---------- */
  function setTool(toolName) {
    state.tool = toolName;
    document.querySelectorAll("[data-wb-tool]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.wbTool === toolName);
    });
    const c = $("wbCanvas");
    if (c) {
      c.style.cursor = toolName === "hand" ? "grab" : toolName === "select" ? "default" : "crosshair";
    }
    $("wbShapeFlyout").hidden = true;
    $("wbPenFlyout").hidden = true;
    $("wbStickyFlyout").hidden = true;
    updatePropertyBar();
  }

  function updatePropertyBar() {
    const bar = $("wbPropBar");
    if (!bar) return;
    const sel = Array.from(state.selectedIds).map((id) => state.objects[id]).filter(Boolean);
    const drawTools = ["pen", "pencil", "marker", "highlighter", "shape", "connector", "sticky", "text"];
    bar.hidden = !canEdit() || (sel.length === 0 && !drawTools.includes(state.tool));
    if ($("wbSelOnlyControls")) $("wbSelOnlyControls").hidden = sel.length === 0;
  }

  /* ---------- Canvas Pointer + Pinch-to-Zoom Touch Gestures ---------- */
  function initCanvasPointerEvents() {
    const c = $("wbCanvas");
    if (!c) return;
    const activePointers = new Map();
    let lastPinchDist = null;
    let lastPinchMid = null;

    c.addEventListener("pointerdown", (e) => {
      if (e.button === 2) return;
      hideContextMenu();
      c.setPointerCapture(e.pointerId);
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Two-finger touch pan & pinch zoom
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        lastPinchMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        state.isDragging = false;
        state.activeDraftObj = null;
        return;
      }

      const rect = c.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const w = screenToWorld(sx, sy);

      state.isDragging = true;
      state.dragStartScreen = { x: sx, y: sy };
      state.dragStartWorld = w;

      if (state.tool === "hand" || state.spaceDown || e.button === 1 || !canEdit()) {
        state.dragMode = "pan";
        state.dragOrigMap = { camX: state.camX, camY: state.camY };
        c.style.cursor = "grabbing";
        return;
      }

      if (state.tool === "laser") {
        state.dragMode = "laser";
        state.laserTrail.push({ x: w.x, y: w.y, t: Date.now() });
        requestRender();
        return;
      }

      if (state.tool === "eraser") {
        state.dragMode = "eraser";
        eraseAt(w.x, w.y);
        return;
      }

      if (["pen", "pencil", "marker", "highlighter"].includes(state.tool)) {
        state.dragMode = "draw";
        const widths = { pencil: 1.5, pen: state.strokeWidth, marker: Math.max(5, state.strokeWidth * 2), highlighter: 18 };
        state.activeDraftObj = WB.makeObj({
          type: "path",
          brush: state.tool,
          points: [{ x: w.x, y: w.y }],
          stroke: state.tool === "highlighter" ? "#FEF08A" : state.stroke,
          strokeWidth: widths[state.tool] || state.strokeWidth,
          opacity: state.tool === "highlighter" ? 0.36 : state.opacity,
        });
        requestRender();
        return;
      }

      if (state.tool === "text") {
        const obj = WB.makeObj({ type: "text", x: snapVal(w.x), y: snapVal(w.y), w: 200, h: 40, text: "", stroke: state.stroke, fontSize: state.fontSize, fontFamily: state.fontFamily, textAlign: state.textAlign });
        commitUpsert(obj);
        state.selectedIds = new Set([obj.id]);
        setTool("select");
        openInlineTextEditor(obj);
        state.isDragging = false;
        return;
      }

      if (state.tool === "sticky") {
        const obj = WB.makeObj({ type: "sticky", x: snapVal(w.x - 85), y: snapVal(w.y - 75), w: 175, h: 150, fill: state.stickyColor, text: "", fontSize: 14, votes: 0 });
        commitUpsert(obj);
        state.selectedIds = new Set([obj.id]);
        setTool("select");
        openInlineTextEditor(obj);
        state.isDragging = false;
        return;
      }

      if (state.tool === "comment") {
        const msg = window.prompt("Add a comment at this location:");
        state.isDragging = false;
        if (!msg || !msg.trim()) return;
        const pin = WB.makeObj({ type: "comment-pin", x: w.x - 14, y: w.y - 14, w: 28, h: 28, text: msg.trim() });
        commitUpsert(pin);
        const comment = { id: pin.id, author: collab.userName, text: msg.trim(), at: Date.now(), x: pin.x, y: pin.y };
        applyOpLocally({ kind: "comment", comment }, true);
        setTool("select");
        openDrawer("comments");
        return;
      }

      if (state.tool === "shape" || state.tool === "frame") {
        state.dragMode = "shape";
        const isLine = ["line", "arrow", "double-arrow"].includes(state.shapeType) && state.tool === "shape";
        state.activeDraftObj = WB.makeObj({
          type: state.tool === "frame" ? "frame" : state.shapeType,
          x: snapVal(w.x), y: snapVal(w.y),
          w: 20, h: 20,
          x2: snapVal(w.x), y2: snapVal(w.y),
          stroke: state.stroke, fill: state.fill, strokeWidth: state.strokeWidth, opacity: state.opacity, lineStyle: state.lineStyle,
          text: state.tool === "frame" ? `Frame ${getFrames().length + 1}` : "",
          notes: "",
          order: getFrames().length + 1,
        });
        if (isLine) { state.activeDraftObj.w = 0; state.activeDraftObj.h = 0; }
        requestRender();
        return;
      }

      if (state.tool === "connector") {
        state.dragMode = "connector";
        const hitStart = findTopHit(w.x, w.y);
        state.activeDraftObj = WB.makeObj({
          type: "connector",
          fromId: hitStart?.id || null,
          toId: null,
          x: w.x, y: w.y, x2: w.x, y2: w.y,
          stroke: state.stroke, strokeWidth: state.strokeWidth, lineStyle: state.lineStyle,
        });
        requestRender();
        return;
      }

      // SELECT TOOL
      // 1. Check resize handle of single selected object
      if (state.selectedIds.size === 1) {
        const selObj = state.objects[Array.from(state.selectedIds)[0]];
        if (selObj && !selObj.locked && selObj.type !== "path" && selObj.type !== "connector") {
          const b = WB.getObjectBounds(selObj, state.objects);
          const tol = 12 / state.zoom;
          if (Math.abs(w.x - (b.x + b.w)) <= tol && Math.abs(w.y - (b.y + b.h)) <= tol) {
            state.dragMode = "resize";
            state.dragOrigMap = { [selObj.id]: JSON.parse(JSON.stringify(selObj)) };
            return;
          }
        }
      }

      const hit = findTopHit(w.x, w.y);
      if (hit) {
        // Select whole group if grouped
        const groupIds = hit.groupId
          ? Object.values(state.objects).filter((o) => o.groupId === hit.groupId).map((o) => o.id)
          : [hit.id];
        if (e.shiftKey) {
          groupIds.forEach((id) => (state.selectedIds.has(id) ? state.selectedIds.delete(id) : state.selectedIds.add(id)));
        } else if (!state.selectedIds.has(hit.id)) {
          state.selectedIds = new Set(groupIds);
        }
        state.dragMode = "move";
        state.dragOrigMap = {};
        for (const id of state.selectedIds) {
          if (state.objects[id] && !state.objects[id].locked) {
            state.dragOrigMap[id] = JSON.parse(JSON.stringify(state.objects[id]));
          }
        }
        updatePropertyBar();
        requestRender();
      } else {
        if (!e.shiftKey) state.selectedIds.clear();
        state.dragMode = "marquee";
        state.marqueeRect = { x: w.x, y: w.y, w: 0, h: 0 };
        updatePropertyBar();
        requestRender();
      }
    });

    c.addEventListener("pointermove", (e) => {
      const rect = c.getBoundingClientRect();
      const sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      const w = screenToWorld(sx, sy);

      // Broadcast live cursor to collaborators
      if (state.view === "workspace") collab.sendCursor(w.x, w.y, state.handRaised);

      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointers.size === 2 && lastPinchDist !== null) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        state.camX += mid.x - lastPinchMid.x;
        state.camY += mid.y - lastPinchMid.y;
        if (dist > 10 && lastPinchDist > 10) zoomAt(dist / lastPinchDist, mid.x, mid.y);
        lastPinchDist = dist;
        lastPinchMid = mid;
        return;
      }

      if (!state.isDragging) return;

      if (state.dragMode === "pan") {
        state.camX = state.dragOrigMap.camX + (sx - state.dragStartScreen.x);
        state.camY = state.dragOrigMap.camY + (sy - state.dragStartScreen.y);
        requestRender();
      } else if (state.dragMode === "laser") {
        state.laserTrail.push({ x: w.x, y: w.y, t: Date.now() });
        requestRender();
      } else if (state.dragMode === "eraser") {
        eraseAt(w.x, w.y);
      } else if (state.dragMode === "draw" && state.activeDraftObj) {
        const pts = state.activeDraftObj.points;
        const last = pts[pts.length - 1];
        if (Math.hypot(w.x - last.x, w.y - last.y) >= 2.5 / state.zoom) {
          pts.push({ x: w.x, y: w.y });
          requestRender();
        }
      } else if (state.dragMode === "shape" && state.activeDraftObj) {
        const d = state.activeDraftObj;
        if (["line", "arrow", "double-arrow"].includes(d.type)) {
          d.x2 = snapVal(w.x);
          d.y2 = snapVal(w.y);
        } else {
          d.x = Math.min(state.dragStartWorld.x, w.x);
          d.y = Math.min(state.dragStartWorld.y, w.y);
          d.w = Math.max(24, Math.abs(w.x - state.dragStartWorld.x));
          d.h = Math.max(24, Math.abs(w.y - state.dragStartWorld.y));
        }
        requestRender();
      } else if (state.dragMode === "connector" && state.activeDraftObj) {
        state.activeDraftObj.x2 = w.x;
        state.activeDraftObj.y2 = w.y;
        requestRender();
      } else if (state.dragMode === "move" && state.dragOrigMap) {
        const dx = w.x - state.dragStartWorld.x;
        const dy = w.y - state.dragStartWorld.y;
        for (const [id, orig] of Object.entries(state.dragOrigMap)) {
          const obj = state.objects[id];
          if (!obj) continue;
          if (obj.type === "path" && Array.isArray(orig.points)) {
            obj.points = orig.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy }));
          } else if (["line", "arrow", "double-arrow", "connector"].includes(obj.type)) {
            obj.x = snapVal(orig.x + dx);
            obj.y = snapVal(orig.y + dy);
            obj.x2 = snapVal((orig.x2 ?? orig.x) + dx);
            obj.y2 = snapVal((orig.y2 ?? orig.y) + dy);
          } else {
            obj.x = snapVal(orig.x + dx);
            obj.y = snapVal(orig.y + dy);
          }
        }
        requestRender();
      } else if (state.dragMode === "resize" && state.dragOrigMap) {
        const [id, orig] = Object.entries(state.dragOrigMap)[0];
        const obj = state.objects[id];
        if (obj) {
          const dx = w.x - state.dragStartWorld.x;
          const dy = w.y - state.dragStartWorld.y;
          obj.w = Math.max(40, snapVal((orig.w || 120) + dx));
          obj.h = Math.max(30, snapVal((orig.h || 80) + dy));
          if ((obj.type === "image" || obj.type === "pdf-page") && orig.w && orig.h) {
            obj.h = Math.round(obj.w * (orig.h / orig.w));
          }
          requestRender();
        }
      } else if (state.dragMode === "marquee" && state.marqueeRect) {
        state.marqueeRect = {
          x: Math.min(state.dragStartWorld.x, w.x),
          y: Math.min(state.dragStartWorld.y, w.y),
          w: Math.abs(w.x - state.dragStartWorld.x),
          h: Math.abs(w.y - state.dragStartWorld.y),
        };
        requestRender();
      }
    });

    const onUp = (e) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) { lastPinchDist = null; lastPinchMid = null; }
      if (!state.isDragging) return;
      state.isDragging = false;
      if (state.dragMode === "pan") c.style.cursor = state.tool === "hand" ? "grab" : "default";

      if (state.dragMode === "draw" && state.activeDraftObj) {
        if (state.activeDraftObj.points.length >= 2) commitUpsert(state.activeDraftObj);
        state.activeDraftObj = null;
      } else if (state.dragMode === "shape" && state.activeDraftObj) {
        const d = state.activeDraftObj;
        if (!["line", "arrow", "double-arrow"].includes(d.type) && d.w < 30 && d.h < 30) { d.w = 160; d.h = 90; }
        commitUpsert(d);
        state.selectedIds = new Set([d.id]);
        state.activeDraftObj = null;
        setTool("select");
      } else if (state.dragMode === "connector" && state.activeDraftObj) {
        const d = state.activeDraftObj;
        const hitEnd = findTopHit(d.x2, d.y2);
        if (hitEnd && hitEnd.id !== d.fromId) d.toId = hitEnd.id;
        commitUpsert(d);
        state.activeDraftObj = null;
        setTool("select");
      } else if ((state.dragMode === "move" || state.dragMode === "resize") && state.dragOrigMap) {
        const moved = Object.keys(state.dragOrigMap).map((id) => state.objects[id]).filter(Boolean);
        const prevs = Object.values(state.dragOrigMap);
        if (moved.length) {
          for (const o of moved) { o.updatedAt = Date.now(); collab.sendOp({ kind: "upsert", object: o }); }
          state.undoStack.push({ kind: "batch", prev: prevs, next: moved.map((m) => JSON.parse(JSON.stringify(m))) });
          state.redoStack = [];
          updateUndoButtons();
          scheduleAutoSave();
        }
      } else if (state.dragMode === "marquee" && state.marqueeRect) {
        const m = state.marqueeRect;
        for (const o of Object.values(state.objects)) {
          const b = WB.getObjectBounds(o, state.objects);
          if (b.x + b.w >= m.x && b.x <= m.x + m.w && b.y + b.h >= m.y && b.y <= m.y + m.h) {
            state.selectedIds.add(o.id);
          }
        }
        state.marqueeRect = null;
        updatePropertyBar();
      }
      state.dragMode = null;
      state.dragOrigMap = null;
      requestRender();
    };

    c.addEventListener("pointerup", onUp);
    c.addEventListener("pointercancel", onUp);

    // Double-click to edit text / sticky / shape label / frame title
    c.addEventListener("dblclick", (e) => {
      const r = c.getBoundingClientRect();
      const w = screenToWorld(e.clientX - r.left, e.clientY - r.top);
      const hit = findTopHit(w.x, w.y);
      if (hit && hit.type !== "path" && hit.type !== "image" && hit.type !== "pdf-page") {
        openInlineTextEditor(hit);
      }
    });

    // Mouse wheel zoom & pan
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 4) {
        zoomAt(e.deltaY < 0 ? 1.1 : 0.91, e.clientX, e.clientY);
      } else {
        state.camX -= e.deltaX;
        state.camY -= e.deltaY;
        requestRender();
      }
    }, { passive: false });

    // Right-click context menu
    c.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const w = screenToWorld(e.clientX - r.left, e.clientY - r.top);
      const hit = findTopHit(w.x, w.y);
      if (hit && !state.selectedIds.has(hit.id)) {
        state.selectedIds = new Set([hit.id]);
        updatePropertyBar();
        requestRender();
      }
      showContextMenu(e.clientX, e.clientY);
    });

    // Drag & Drop Images or PDFs directly onto canvas
    c.addEventListener("dragover", (e) => e.preventDefault());
    c.addEventListener("drop", async (e) => {
      e.preventDefault();
      const f = e.dataTransfer?.files?.[0];
      if (!f || !canEdit()) return;
      if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") openPdfImportModal(f);
      else await importImageFile(f);
    });
  }

  function findTopHit(wx, wy) {
    const sorted = Object.values(state.objects).sort((a, b) => (b.z || 0) - (a.z || 0));
    for (const o of sorted) {
      if (WB.hitTestObject(wx, wy, o, state.objects)) return o;
    }
    return null;
  }

  function eraseAt(wx, wy) {
    const hit = findTopHit(wx, wy);
    if (hit && !hit.locked && hit.type !== "frame") {
      commitDelete([hit.id]);
    }
  }

  /* ---------- Context Menu & Object Actions ---------- */
  function showContextMenu(x, y) {
    const menu = $("wbCtxMenu");
    if (!menu) return;
    menu.hidden = false;
    menu.style.left = `${Math.min(window.innerWidth - 200, x)}px`;
    menu.style.top = `${Math.min(window.innerHeight - 260, y)}px`;
  }

  function hideContextMenu() {
    if ($("wbCtxMenu")) $("wbCtxMenu").hidden = true;
  }

  function getSelectedObjs() {
    return Array.from(state.selectedIds).map((id) => state.objects[id]).filter(Boolean);
  }

  function duplicateSelected() {
    const sel = getSelectedObjs();
    if (!sel.length) return;
    const clones = sel.map((o) => {
      const c = JSON.parse(JSON.stringify(o));
      c.id = WB.uid(c.type);
      c.locked = false;
      c.z = Date.now() + Math.random();
      if (c.type === "path" && Array.isArray(c.points)) c.points = c.points.map((p) => ({ x: p.x + 28, y: p.y + 28 }));
      else { c.x = (c.x || 0) + 28; c.y = (c.y || 0) + 28; if (c.x2 !== undefined) { c.x2 += 28; c.y2 += 28; } }
      return c;
    });
    commitUpsert(clones);
    state.selectedIds = new Set(clones.map((c) => c.id));
    requestRender();
  }

  function groupSelected(ungroup = false) {
    const sel = getSelectedObjs();
    if (sel.length < (ungroup ? 1 : 2)) return;
    const gid = ungroup ? null : WB.uid("grp");
    commitUpsert(sel.map((o) => ({ ...o, groupId: gid })));
    toast(ungroup ? "Ungrouped objects." : `Grouped ${sel.length} objects.`);
  }

  function toggleLockSelected() {
    const sel = getSelectedObjs();
    if (!sel.length) return;
    const lock = !sel.every((o) => o.locked);
    commitUpsert(sel.map((o) => ({ ...o, locked: lock })));
    toast(lock ? "Locked selection." : "Unlocked selection.");
  }

  function reorderSelected(toFront) {
    const sel = getSelectedObjs();
    if (!sel.length) return;
    const zs = Object.values(state.objects).map((o) => o.z || 0);
    const targetZ = toFront ? (Math.max(0, ...zs) + 10) : (Math.min(0, ...zs) - 10);
    commitUpsert(sel.map((o, i) => ({ ...o, z: targetZ + i })));
  }

  function alignSelected(mode) {
    const sel = getSelectedObjs().filter((o) => !o.locked);
    if (sel.length < 2) return;
    const boxes = sel.map((o) => ({ o, b: WB.getObjectBounds(o, state.objects) }));
    const minX = Math.min(...boxes.map((x) => x.b.x));
    const minY = Math.min(...boxes.map((x) => x.b.y));
    const avgCx = boxes.reduce((s, x) => s + x.b.x + x.b.w / 2, 0) / boxes.length;
    const updated = boxes.map(({ o, b }) => {
      if (mode === "left") return { ...o, x: minX };
      if (mode === "top") return { ...o, y: minY };
      if (mode === "center") return { ...o, x: Math.round(avgCx - b.w / 2) };
      return o;
    });
    commitUpsert(updated);
  }

  /* ---------- Media & PDF Importers ---------- */
  async function importImageFile(file) {
    try {
      const { dataUrl, w, h } = await WB.MediaImporter.fileToDataUrl(file);
      const c = $("wbCanvas").getBoundingClientRect();
      const center = screenToWorld(c.width / 2, c.height / 2);
      const obj = WB.makeObj({ type: "image", x: Math.round(center.x - w / 2), y: Math.round(center.y - h / 2), w, h, dataUrl });
      commitUpsert(obj);
      state.selectedIds = new Set([obj.id]);
      toast("Image added to board.");
    } catch (err) {
      toast(err.message || "Image upload failed.", "error");
    }
  }

  async function openPdfImportModal(file) {
    try {
      const pdf = await WB.PDFImporter.loadPdf(file);
      state.pendingPdf = pdf;
      $("wbPdfInfo").textContent = `${file.name} (${pdf.numPages} ${pdf.numPages === 1 ? "page" : "pages"})`;
      $("wbPdfPagesInput").value = pdf.numPages <= 3 ? `1-${pdf.numPages}` : "1";
      $("wbPdfModal").showModal();
    } catch (err) {
      toast(err.message || "Could not load PDF.", "error");
    }
  }

  /* ---------- Avatars, Cursors, Drawer & Presentation ---------- */
  function renderAvatars(parts) {
    const wrap = $("wbAvatars");
    if (!wrap) return;
    const list = Object.values(parts || {});
    wrap.innerHTML = list
      .slice(0, 5)
      .map((p) => `<span class="wb-avatar" style="background:${esc(p.color || "#8176D9")}" title="${esc(p.name)} (${esc(p.role)})${p.handRaised ? " · Hand Raised" : ""}">${esc((p.name || "?").slice(0, 2).toUpperCase())}</span>`)
      .join("") + (list.length > 5 ? `<span class="wb-avatar" style="background:#77788A">+${list.length - 5}</span>` : "");
  }

  function renderRemoteCursors(parts) {
    const layer = $("wbCursorsLayer");
    if (!layer) return;
    layer.innerHTML = "";
    const now = Date.now();
    for (const p of Object.values(parts || {})) {
      if (p.id === collab.userId || !p.cursor || now - p.cursor.ts > 20000) continue;
      const scr = worldToScreen(p.cursor.x, p.cursor.y);
      const el = document.createElement("div");
      el.className = "wb-remote-cursor";
      el.style.transform = `translate(${scr.x}px, ${scr.y}px)`;
      el.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 16 16" fill="${esc(p.color || "#8176D9")}"><path d="M1 1l13 5-6 2-2 6z"/></svg>
        <span class="wb-remote-cursor-tag" style="background:${esc(p.color || "#8176D9")}">${esc(p.name)}${p.handRaised ? " ✋" : ""}</span>
      `;
      layer.appendChild(el);
    }
  }

  function openDrawer(tab) {
    state.drawerOpen = true;
    state.drawerTab = tab || state.drawerTab;
    $("wbSideDrawer").hidden = false;
    document.querySelectorAll(".wb-dtab").forEach((b) => b.classList.toggle("is-active", b.dataset.dtab === state.drawerTab));
    renderDrawer();
  }

  function renderDrawer() {
    if (!state.drawerOpen) return;
    const body = $("wbDrawerBody");
    const foot = $("wbDrawerFoot");
    if (!body || !foot) return;
    body.innerHTML = "";
    foot.innerHTML = "";

    if (state.drawerTab === "people") {
      const list = Object.values(collab.participants || {});
      list.forEach((p) => {
        const isMe = p.id === collab.userId;
        const item = document.createElement("div");
        item.className = "wb-list-item";
        item.innerHTML = `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong>${esc(p.name)}${isMe ? " (You)" : ""}${p.handRaised ? " · Hand Raised" : ""}</strong>
            <span class="wb-pill ${p.role === "host" ? "is-lav" : p.role === "editor" ? "is-mint" : "is-neutral"}">${esc(p.role)}</span>
          </div>
          ${collab.role === "host" && !isMe ? `
          <div style="display:flex;gap:6px;margin-top:4px">
            <button type="button" class="wb-btn sm" data-role-toggle="${esc(p.id)}">${p.role === "editor" ? "Make Viewer" : "Make Editor"}</button>
            <button type="button" class="wb-btn sm danger" data-kick="${esc(p.id)}">Remove</button>
          </div>` : ""}
        `;
        item.querySelector("[data-role-toggle]")?.addEventListener("click", () => {
          collab.hostUpdate({ setRole: { targetId: p.id, role: p.role === "editor" ? "viewer" : "editor" } });
        });
        item.querySelector("[data-kick]")?.addEventListener("click", () => {
          collab.hostUpdate({ kickUserId: p.id });
        });
        body.appendChild(item);
      });

      if (collab.role === "host") {
        foot.innerHTML = `<input type="text" id="wbAnnounceInput" class="wb-input" style="height:32px" placeholder="Host announcement..." /><button type="button" class="wb-btn sm primary" id="wbSendAnnounce">Send</button>`;
        $("wbSendAnnounce").onclick = () => {
          const txt = $("wbAnnounceInput").value.trim();
          if (!txt) return;
          applyOpLocally({ kind: "announce", text: txt }, true);
          $("wbAnnounceInput").value = "";
        };
      }
    } else if (state.drawerTab === "chat") {
      if (!state.chat.length) {
        body.innerHTML = `<span style="font-size:12.5px;color:var(--wb-text-2)">No chat messages yet.</span>`;
      } else {
        state.chat.forEach((m) => {
          const d = document.createElement("div");
          d.className = "wb-list-item";
          d.innerHTML = `<div style="display:flex;justify-content:space-between"><strong>${esc(m.sender)}</strong><span style="font-size:10.5px;color:var(--wb-muted)">${new Date(m.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div><span>${esc(m.text)}</span>`;
          body.appendChild(d);
        });
        body.scrollTop = body.scrollHeight;
      }
      foot.innerHTML = `<input type="text" id="wbChatInput" class="wb-input" style="height:32px" placeholder="Type message..." /><button type="button" class="wb-btn sm primary" id="wbChatSend">Send</button>`;
      const sendChat = () => {
        const txt = $("wbChatInput").value.trim();
        if (!txt) return;
        const message = { id: WB.uid("msg"), sender: collab.userName, text: txt, at: Date.now() };
        applyOpLocally({ kind: "chat", message }, true);
        $("wbChatInput").value = "";
      };
      $("wbChatSend").onclick = sendChat;
      $("wbChatInput").addEventListener("keydown", (e) => { if (e.key === "Enter") sendChat(); });
    } else if (state.drawerTab === "comments") {
      const list = Object.values(state.comments);
      if (!list.length) {
        body.innerHTML = `<span style="font-size:12.5px;color:var(--wb-text-2)">Use the Comment tool to pin feedback on the canvas.</span>`;
      } else {
        list.forEach((cm) => {
          const d = document.createElement("div");
          d.className = "wb-list-item";
          d.style.cursor = "pointer";
          d.innerHTML = `<strong>${esc(cm.author)}</strong><span>${esc(cm.text)}</span>`;
          d.onclick = () => fitBoxToScreen({ x: cm.x - 160, y: cm.y - 120, w: 360, h: 260 });
          body.appendChild(d);
        });
      }
    } else if (state.drawerTab === "frames") {
      const frames = getFrames();
      if (!frames.length) {
        body.innerHTML = `<span style="font-size:12.5px;color:var(--wb-text-2)">Add Frames with the Frame tool to build presentation slides.</span>`;
      } else {
        frames.forEach((f, idx) => {
          const d = document.createElement("div");
          d.className = "wb-list-item";
          d.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong>${idx + 1}. ${esc(f.text || "Frame")}</strong>
              <div style="display:flex;gap:4px">
                <button type="button" class="wb-btn sm" data-fr-go>View</button>
                <button type="button" class="wb-btn sm" data-fr-note>Notes</button>
              </div>
            </div>
          `;
          d.querySelector("[data-fr-go]").onclick = () => fitBoxToScreen({ x: f.x, y: f.y, w: f.w, h: f.h });
          d.querySelector("[data-fr-note]").onclick = () => {
            const note = window.prompt(`Speaker notes for ${f.text}:`, f.notes || "");
            if (note !== null) commitUpsert({ ...f, notes: note });
          };
          body.appendChild(d);
        });
      }
      foot.innerHTML = `<button type="button" class="wb-btn sm primary" style="width:100%" id="wbDrawerStartPresent">Start Presentation</button>`;
      $("wbDrawerStartPresent").onclick = startPresentation;
    } else if (state.drawerTab === "versions") {
      if (!state.versions.length) {
        body.innerHTML = `<span style="font-size:12.5px;color:var(--wb-text-2)">Create snapshots to restore earlier board states anytime.</span>`;
      } else {
        state.versions.forEach((v) => {
          const d = document.createElement("div");
          d.className = "wb-list-item";
          d.innerHTML = `
            <strong>${esc(v.label)}</strong>
            <span style="font-size:11px;color:var(--wb-muted)">${esc(v.contributor)} · ${new Date(v.at).toLocaleTimeString()}</span>
            <button type="button" class="wb-btn sm soft" data-v-rest>Restore Version</button>
          `;
          d.querySelector("[data-v-rest]").onclick = () => {
            if (!canEdit()) return;
            state.objects = JSON.parse(JSON.stringify(v.objects));
            applyOpLocally({ kind: "clear" }, true);
            commitUpsert(Object.values(state.objects));
            toast(`Restored "${v.label}".`);
          };
          body.appendChild(d);
        });
      }
      foot.innerHTML = `<button type="button" class="wb-btn sm primary" style="width:100%" id="wbSaveSnapBtn">+ Save Snapshot</button>`;
      $("wbSaveSnapBtn").onclick = () => createVersionSnapshot();
    }
  }

  /* ---------- Presentation Mode & Follow Presenter ---------- */
  function startPresentation() {
    const frames = getFrames();
    if (!frames.length) {
      toast("Add at least one Frame to start Presentation Mode.", "error");
      return;
    }
    state.view = "present";
    state.presentFrameIdx = 0;
    $("wbLeftDock").hidden = true;
    $("wbPropBar").hidden = true;
    $("wbBottomLeft").hidden = true;
    $("wbBottomRight").hidden = true;
    $("wbSideDrawer").hidden = true;
    $("wbPresentBar").hidden = false;
    goToPresentFrame(0);
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  function goToPresentFrame(idx) {
    const frames = getFrames();
    if (!frames.length) return;
    state.presentFrameIdx = Math.max(0, Math.min(frames.length - 1, idx));
    const f = frames[state.presentFrameIdx];
    fitBoxToScreen({ x: f.x, y: f.y, w: f.w, h: f.h }, 36);
    $("wbPresFrameLbl").textContent = `${state.presentFrameIdx + 1} / ${frames.length} · ${f.text || "Frame"}`;
    const notesBox = $("wbPresentNotes");
    if (f.notes) { notesBox.hidden = false; notesBox.innerHTML = `<strong>Speaker Notes</strong><p style="margin:6px 0 0">${esc(f.notes)}</p>`; }
    else notesBox.hidden = true;
    collab.sendOp({ kind: "presenter", presenter: { frameId: f.id, x: f.x, y: f.y, w: f.w, h: f.h } });
  }

  function applyPresenterViewport(p) {
    if (!p) return;
    fitBoxToScreen({ x: p.x, y: p.y, w: p.w, h: p.h }, 36);
  }

  function exitPresentation() {
    state.view = "workspace";
    $("wbPresentBar").hidden = true;
    $("wbPresentNotes").hidden = true;
    $("wbLeftDock").hidden = false;
    $("wbBottomLeft").hidden = false;
    $("wbBottomRight").hidden = false;
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    resizeCanvas();
  }

  /* ---------- Timer & Announcements ---------- */
  function applyRemoteTimer(t) {
    clearInterval(state.timerInterval);
    if (!t || !t.endAt || t.endAt <= Date.now()) {
      $("wbTimerPill").hidden = true;
      return;
    }
    state.timerEndAt = t.endAt;
    $("wbTimerPill").hidden = false;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((state.timerEndAt - Date.now()) / 1000));
      const m = Math.floor(rem / 60), s = rem % 60;
      $("wbTimerTxt").textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      if (rem <= 0) { clearInterval(state.timerInterval); toast("Brainstorming timer finished!"); }
    };
    tick();
    state.timerInterval = setInterval(tick, 500);
  }

  function showAnnouncement(text) {
    const el = $("wbAnnouncement");
    if (!el) return;
    $("wbAnnounceTxt").textContent = text;
    el.hidden = false;
    clearTimeout(showAnnouncement._t);
    showAnnouncement._t = setTimeout(() => { el.hidden = true; }, 6500);
  }

  /* ---------- Room Entry / Exit ---------- */
  function enterWorkspace(roomId) {
    state.roomId = roomId;
    state.view = "workspace";
    document.body.classList.add("wb-active-mode");
    $("wbLanding").hidden = true;
    $("wbWorkspace").hidden = false;
    $("wbTitleInput").value = state.title;
    $("wbRoomCodeTxt").textContent = roomId;

    // Prevent private room URLs from being indexed
    const metaRobots = document.querySelector('meta[name="robots"]');
    if (metaRobots) metaRobots.setAttribute("content", "noindex, nofollow");

    const url = new URL(window.location.href);
    url.searchParams.set("room", roomId);
    history.replaceState(null, "", url.toString());

    applyRolePermissions();
    resizeCanvas();
    fitEntireBoard();
  }

  function exitToLanding() {
    collab.leave();
    state.view = "landing";
    document.body.classList.remove("wb-active-mode");
    $("wbWorkspace").hidden = true;
    $("wbLanding").hidden = false;
    const url = new URL(window.location.href);
    url.searchParams.delete("room");
    url.searchParams.delete("mode");
    history.replaceState(null, "", url.toString());
    renderRecentBoards();
  }

  function applyRolePermissions() {
    const editable = canEdit();
    $("wbLeftDock").style.opacity = editable ? "1" : "0.45";
    $("wbLeftDock").style.pointerEvents = editable ? "auto" : "none";
    $("wbRoleBadge").textContent = collab.role.toUpperCase();
    $("wbHostControlsWrap").hidden = collab.role !== "host";
    updateUndoButtons();
  }

  function renderRecentBoards() {
    const list = WB.BoardPersistence.listRecentBoards();
    const wrap = $("wbRecentSection");
    const grid = $("wbRecentGrid");
    if (!wrap || !grid) return;
    if (!list.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    grid.innerHTML = "";
    list.forEach((b) => {
      const card = document.createElement("div");
      card.className = "wb-recent-card";
      card.innerHTML = `
        <strong>${esc(b.title)}</strong>
        <span>Room ${esc(b.roomId)} · ${b.objectCount} objects</span>
        <div style="display:flex;gap:6px;margin-top:4px">
          <button type="button" class="wb-btn sm soft" data-open>Open</button>
          <button type="button" class="wb-btn sm danger" data-del>Delete</button>
        </div>
      `;
      card.querySelector("[data-open]").onclick = async () => {
        const saved = WB.BoardPersistence.loadBoard(b.roomId);
        if (saved) {
          state.title = saved.title || b.title;
          state.background = saved.background || "dots";
          state.objects = saved.objects || {};
          state.chat = saved.chat || [];
          state.comments = saved.comments || {};
          state.versions = saved.versions || [];
        }
        await collab.createRoom({ roomId: b.roomId, title: state.title, userName: $("wbCreateName")?.value || "Host", initialObjects: state.objects });
        enterWorkspace(b.roomId);
      };
      card.querySelector("[data-del]").onclick = () => { WB.BoardPersistence.deleteBoard(b.roomId); renderRecentBoards(); };
      grid.appendChild(card);
    });
  }

  function renderShareQr(url) {
    const canvas = $("wbShareQr");
    if (!canvas || !window.qrcode) return;
    try {
      const qr = window.qrcode(0, "M");
      qr.addData(url);
      qr.make();
      const n = qr.getModuleCount(), sz = 160, pad = 10, cell = (sz - pad * 2) / n;
      canvas.width = sz; canvas.height = sz;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, sz, sz);
      ctx.fillStyle = "#191925";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(pad + c * cell, pad + r * cell, Math.ceil(cell), Math.ceil(cell));
    } catch (_) {}
  }

  /* =========================================================
     INIT & EVENT WIRING
     ========================================================= */
  function init() {
    renderRecentBoards();
    initCanvasPointerEvents();
    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("click", hideContextMenu);

    // Populate Stroke & Fill Swatches
    const stRow = $("wbStrokeSwatches"), flRow = $("wbFillSwatches");
    STROKE_PALETTE.forEach((hex) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = `wb-swatch${hex === state.stroke ? " is-active" : ""}`; b.style.background = hex; b.title = `Stroke ${hex}`;
      b.onclick = () => {
        state.stroke = hex;
        stRow.querySelectorAll(".wb-swatch").forEach((x) => x.classList.toggle("is-active", x === b));
        const sel = getSelectedObjs();
        if (sel.length) commitUpsert(sel.map((o) => ({ ...o, stroke: hex })));
      };
      stRow.appendChild(b);
    });
    FILL_PALETTE.forEach((hex) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = `wb-swatch${hex === state.fill ? " is-active" : ""}`;
      b.style.background = hex === "transparent" ? "linear-gradient(135deg,#fff 45%,#DE8B91 50%,#fff 55%)" : hex;
      b.title = `Fill ${hex}`;
      b.onclick = () => {
        state.fill = hex;
        flRow.querySelectorAll(".wb-swatch").forEach((x) => x.classList.toggle("is-active", x === b));
        const sel = getSelectedObjs();
        if (sel.length) commitUpsert(sel.map((o) => ({ ...o, fill: hex })));
      };
      flRow.appendChild(b);
    });

    // Landing: Create New Whiteboard
    $("wbCreateBtn").onclick = async () => {
      state.title = ($("wbCreateTitle").value || "Untitled Whiteboard").trim();
      state.objects = {}; state.chat = []; state.comments = {}; state.versions = []; state.selectedIds.clear();
      const res = await collab.createRoom({
        title: state.title,
        userName: $("wbCreateName").value || "Host",
        defaultRole: $("wbCreatePerm").value,
        password: $("wbCreatePass").value,
      });
      enterWorkspace(res.roomId);
      toast(`Created room ${res.roomId}. Click Share to invite collaborators.`);
    };

    // Landing: Join Existing Whiteboard
    $("wbJoinBtn").onclick = async () => {
      const code = ($("wbJoinCode").value || "").trim().toUpperCase();
      if (!code) { toast("Enter a room code to join.", "error"); return; }
      try {
        const res = await collab.joinRoom({
          roomId: code,
          userName: $("wbJoinName").value || "Guest",
          password: $("wbJoinPass").value,
        });
        enterWorkspace(res.roomId);
        toast(`Joined room ${res.roomId} as ${res.role}.`);
      } catch (err) {
        toast(err.message || "Could not join room.", "error");
      }
    };

    // Left Toolbar Buttons
    document.querySelectorAll("[data-wb-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.wbTool;
        if (t === "shape-menu") { $("wbShapeFlyout").hidden = !$("wbShapeFlyout").hidden; $("wbPenFlyout").hidden = true; $("wbStickyFlyout").hidden = true; return; }
        if (t === "pen-menu") { $("wbPenFlyout").hidden = !$("wbPenFlyout").hidden; $("wbShapeFlyout").hidden = true; $("wbStickyFlyout").hidden = true; return; }
        if (t === "sticky-menu") { $("wbStickyFlyout").hidden = !$("wbStickyFlyout").hidden; $("wbShapeFlyout").hidden = true; $("wbPenFlyout").hidden = true; return; }
        setTool(t);
      });
    });

    document.querySelectorAll("[data-shape-type]").forEach((b) => {
      b.onclick = () => { state.shapeType = b.dataset.shapeType; setTool("shape"); };
    });
    document.querySelectorAll("[data-pen-type]").forEach((b) => {
      b.onclick = () => setTool(b.dataset.penType);
    });
    document.querySelectorAll("[data-sticky-color]").forEach((b) => {
      b.onclick = () => { state.stickyColor = b.dataset.stickyColor; setTool("sticky"); };
    });

    // Mobile Bottom Bar Buttons
    $("wbMobToolsBtn")?.addEventListener("click", () => $("wbLeftDock").classList.toggle("is-mobile-open"));
    $("wbMobSelectBtn")?.addEventListener("click", () => setTool("select"));
    $("wbMobPenBtn")?.addEventListener("click", () => setTool("pen"));
    $("wbMobStickyBtn")?.addEventListener("click", () => setTool("sticky"));
    $("wbMobDrawerBtn")?.addEventListener("click", () => { state.drawerOpen ? ($("wbSideDrawer").hidden = true, state.drawerOpen = false) : openDrawer("people"); });

    // Property Bar Controls
    $("wbStrokeW")?.addEventListener("change", (e) => {
      state.strokeWidth = Number(e.target.value) || 2;
      const sel = getSelectedObjs();
      if (sel.length) commitUpsert(sel.map((o) => ({ ...o, strokeWidth: state.strokeWidth })));
    });
    $("wbOpacity")?.addEventListener("input", (e) => {
      state.opacity = Number(e.target.value) / 100;
      const sel = getSelectedObjs();
      if (sel.length) commitUpsert(sel.map((o) => ({ ...o, opacity: state.opacity })));
    });
    $("wbLineStyle")?.addEventListener("change", (e) => {
      state.lineStyle = e.target.value;
      const sel = getSelectedObjs();
      if (sel.length) commitUpsert(sel.map((o) => ({ ...o, lineStyle: state.lineStyle })));
    });
    $("wbFontSize")?.addEventListener("change", (e) => {
      state.fontSize = Number(e.target.value) || 15;
      const sel = getSelectedObjs();
      if (sel.length) commitUpsert(sel.map((o) => ({ ...o, fontSize: state.fontSize })));
    });
    $("wbVoteBtn")?.addEventListener("click", () => {
      const stickies = getSelectedObjs().filter((o) => o.type === "sticky");
      if (!stickies.length) { toast("Select a sticky note to add a vote."); return; }
      commitUpsert(stickies.map((s) => ({ ...s, votes: (s.votes || 0) + 1 })));
    });
    $("wbPropDupBtn")?.addEventListener("click", duplicateSelected);
    $("wbPropLockBtn")?.addEventListener("click", toggleLockSelected);
    $("wbPropDelBtn")?.addEventListener("click", () => commitDelete(Array.from(state.selectedIds)));

    // Context Menu Actions
    $("ctxDup").onclick = duplicateSelected;
    $("ctxFront").onclick = () => reorderSelected(true);
    $("ctxBack").onclick = () => reorderSelected(false);
    $("ctxGroup").onclick = () => groupSelected(false);
    $("ctxUngroup").onclick = () => groupSelected(true);
    $("ctxAlignL").onclick = () => alignSelected("left");
    $("ctxAlignC").onclick = () => alignSelected("center");
    $("ctxLock").onclick = toggleLockSelected;
    $("ctxDel").onclick = () => commitDelete(Array.from(state.selectedIds));

    // Top Bar Controls
    $("wbBackLandingBtn").onclick = exitToLanding;
    $("wbTitleInput").addEventListener("change", (e) => {
      state.title = e.target.value.trim() || "Untitled Whiteboard";
      applyOpLocally({ kind: "meta", meta: { title: state.title } }, true);
      scheduleAutoSave();
    });
    $("wbUndoBtn").onclick = doUndo;
    $("wbRedoBtn").onclick = doRedo;
    $("wbPresentBtn").onclick = startPresentation;

    // Share & Room Security Modal
    const openShare = () => {
      const editUrl = collab.getInviteUrl(false);
      const viewUrl = collab.getInviteUrl(true);
      $("wbShareCode").textContent = collab.roomId;
      $("wbShareEditLink").value = editUrl;
      $("wbShareViewLink").value = viewUrl;
      $("wbLockRoomChk").checked = collab.locked;
      renderShareQr(editUrl);
      $("wbShareModal").showModal();
    };
    $("wbShareBtn").onclick = openShare;
    $("wbRoomCodeBadge").onclick = openShare;
    $("wbShareClose").onclick = () => $("wbShareModal").close();
    $("wbCopyEditLink").onclick = () => { navigator.clipboard?.writeText($("wbShareEditLink").value); toast("Edit invite link copied."); };
    $("wbCopyViewLink").onclick = () => { navigator.clipboard?.writeText($("wbShareViewLink").value); toast("Read-only link copied."); };
    $("wbLockRoomChk").onchange = (e) => { collab.hostUpdate({ locked: e.target.checked }); toast(e.target.checked ? "Room locked." : "Room unlocked."); };
    $("wbClearBoardBtn").onclick = () => {
      if (!window.confirm("Clear all objects on this whiteboard for everyone?")) return;
      applyOpLocally({ kind: "clear" }, true);
      scheduleAutoSave();
      $("wbShareModal").close();
    };
    $("wbEndRoomBtn").onclick = async () => {
      if (!window.confirm("End this collaborative session for all participants?")) return;
      await collab.hostUpdate({ endSession: true });
      $("wbShareModal").close();
      exitToLanding();
    };

    // Bottom Left Controls (Background, Grid Snap, Templates, AI, Timer, Reactions, Hand Raise, Search)
    $("wbBgSelect").onchange = (e) => { state.background = e.target.value; applyOpLocally({ kind: "meta", meta: { background: state.background } }, true); requestRender(); };
    $("wbSnapBtn").onclick = (e) => { state.gridSnap = !state.gridSnap; e.currentTarget.classList.toggle("is-active", state.gridSnap); toast(state.gridSnap ? "Grid snap enabled." : "Grid snap off."); };
    $("wbHandBtn").onclick = (e) => { state.handRaised = !state.handRaised; e.currentTarget.classList.toggle("is-active", state.handRaised); collab.sendCursor(0, 0, state.handRaised); toast(state.handRaised ? "Hand raised." : "Hand lowered."); };
    $("wbReactBtn").onclick = () => { const emojis = ["👍", "👏", "💡", "🎉", "❤️"]; collab.sendReaction(emojis[Math.floor(Math.random() * emojis.length)]); };
    $("wbTimerBtn").onclick = () => {
      const mins = parseFloat(window.prompt("Set brainstorming countdown timer (minutes):", "5"));
      if (!mins || mins <= 0) return;
      applyOpLocally({ kind: "timer", timer: { endAt: Date.now() + mins * 60000 } }, true);
    };
    $("wbStopTimerBtn").onclick = () => applyOpLocally({ kind: "timer", timer: { endAt: 0 } }, true);

    $("wbSearchBtn").onclick = () => {
      const q = (window.prompt("Search text or sticky notes on board:") || "").trim().toLowerCase();
      if (!q) return;
      const hit = Object.values(state.objects).find((o) => (o.text || "").toLowerCase().includes(q));
      if (!hit) { toast("No matching object found."); return; }
      state.selectedIds = new Set([hit.id]);
      fitBoxToScreen(WB.getObjectBounds(hit, state.objects), 120);
      toast(`Found "${(hit.text || "").slice(0, 32)}".`);
    };

    // Zoom & Mini-map
    $("wbZoomInBtn").onclick = () => zoomAt(1.2);
    $("wbZoomOutBtn").onclick = () => zoomAt(0.82);
    $("wbFitBtn").onclick = fitEntireBoard;
    $("wbResetViewBtn").onclick = () => { state.camX = 0; state.camY = 0; state.zoom = 1; requestRender(); };
    $("wbMinimapToggle").onclick = (e) => { $("wbMinimapBox").hidden = !$("wbMinimapBox").hidden; e.currentTarget.classList.toggle("is-active", !$("wbMinimapBox").hidden); requestRender(); };

    // Right Drawer Tabs
    $("wbToggleDrawerBtn").onclick = () => {
      if (state.drawerOpen) { state.drawerOpen = false; $("wbSideDrawer").hidden = true; }
      else openDrawer(state.drawerTab);
    };
    $("wbDrawerClose").onclick = () => { state.drawerOpen = false; $("wbSideDrawer").hidden = true; };
    document.querySelectorAll(".wb-dtab").forEach((b) => { b.onclick = () => openDrawer(b.dataset.dtab); });

    // Templates Modal
    const tplGrid = $("wbTplGrid");
    WB.TemplatesEngine.catalog.forEach((tpl) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "wb-tpl-card";
      card.innerHTML = `<span class="wb-pill is-lav" style="align-self:flex-start;font-size:10px">${esc(tpl.cat)}</span><strong>${esc(tpl.name)}</strong><span>${esc(tpl.desc)}</span>`;
      card.onclick = () => {
        const c = $("wbCanvas").getBoundingClientRect();
        const origin = screenToWorld(c.width * 0.15, c.height * 0.15);
        const created = WB.TemplatesEngine.generate(tpl.id, Math.round(origin.x), Math.round(origin.y));
        commitUpsert(created);
        $("wbTemplatesModal").close();
        fitBoxToScreen(WB.ExportManager.computeExportBox(created));
        toast(`Inserted ${tpl.name} template.`);
      };
      tplGrid.appendChild(card);
    });
    $("wbTemplatesBtn").onclick = () => $("wbTemplatesModal").showModal();
    $("wbTplClose").onclick = () => $("wbTemplatesModal").close();

    // AI Tools Modal
    $("wbAiBtn").onclick = () => { $("wbAiSummaryOut").hidden = true; $("wbAiModal").showModal(); };
    $("wbAiClose").onclick = () => $("wbAiModal").close();
    $("wbAiSketchBtn").onclick = () => {
      const paths = getSelectedObjs().filter((o) => o.type === "path");
      if (!paths.length) { toast("Select a hand-drawn path first.", "error"); return; }
      const converted = paths.map((p) => WB.AITools.sketchToShape(p)).filter(Boolean);
      commitDelete(paths.map((p) => p.id), false);
      commitUpsert(converted);
      $("wbAiModal").close();
      toast(`Converted ${converted.length} sketch(es) to clean shape(s).`);
    };
    $("wbAiFlowBtn").onclick = () => {
      const txt = $("wbAiPrompt").value.trim();
      const created = WB.AITools.textToFlowchart(txt || "Receive Request -> Review -> Approved? -> Deliver");
      commitUpsert(created);
      $("wbAiModal").close();
      fitBoxToScreen(WB.ExportManager.computeExportBox(created));
      toast("Generated editable flowchart.");
    };
    $("wbAiMindBtn").onclick = () => {
      const txt = $("wbAiPrompt").value.trim();
      const created = WB.AITools.textToMindMap(txt || "Product Launch, Marketing, Sales, Design, Engineering");
      commitUpsert(created);
      $("wbAiModal").close();
      fitBoxToScreen(WB.ExportManager.computeExportBox(created));
      toast("Generated editable mind map.");
    };
    $("wbAiClusterBtn").onclick = () => {
      const updates = WB.AITools.clusterStickyNotes(Object.values(state.objects));
      if (!updates.length) { toast("Add at least 2 sticky notes to group."); return; }
      commitUpsert(updates);
      $("wbAiModal").close();
      toast("Grouped sticky notes into neat clusters.");
    };
    $("wbAiSummaryBtn").onclick = () => {
      const sum = WB.AITools.summarizeBoard(Object.values(state.objects), Object.values(state.comments));
      const box = $("wbAiSummaryOut");
      box.hidden = false;
      box.innerHTML = `
        <strong>Board Summary (${sum.totalObjects} objects · ${sum.stickyCount} notes · ${sum.commentCount} comments)</strong>
        ${sum.topTopics.length ? `<div style="margin-top:6px"><strong>Recurring Topics:</strong> ${esc(sum.topTopics.join(", "))}</div>` : ""}
        ${sum.duplicates.length ? `<div style="margin-top:4px;color:var(--wb-warn-ink)"><strong>Duplicate Notes:</strong> ${esc(sum.duplicates.join("; "))}</div>` : ""}
        ${sum.bullets.length ? `<ul style="margin:6px 0 0;padding-left:18px">${sum.bullets.map((b) => `<li>${esc(b.slice(0, 90))}</li>`).join("")}</ul>` : ""}
      `;
    };
    $("wbAiHandwriteBtn").onclick = async (e) => {
      const btn = e.currentTarget;
      const paths = getSelectedObjs().filter((o) => o.type === "path");
      if (!paths.length) { toast("Select handwritten drawing paths first.", "error"); return; }
      btn.disabled = true;
      btn.textContent = "Recognizing...";
      try {
        const txtObj = await WB.AITools.recognizeHandwriting(paths, state.objects);
        commitUpsert(txtObj);
        $("wbAiModal").close();
        toast(`Converted handwriting: "${txtObj.text}"`);
      } catch (err) {
        toast(err.message || "Handwriting recognition failed.", "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Handwriting to Text (OCR)";
      }
    };

    // Image & PDF Import Controls
    $("wbImgInput").onchange = async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) await importImageFile(f); };
    $("wbPdfInput").onchange = async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) await openPdfImportModal(f); };
    $("wbPdfClose").onclick = () => $("wbPdfModal").close();
    $("wbPdfImportConfirm").onclick = async (e) => {
      if (!state.pendingPdf) return;
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const raw = $("wbPdfPagesInput").value.trim() || "1";
        const nums = new Set();
        raw.split(",").forEach((p) => {
          if (p.includes("-")) {
            const [a, b] = p.split("-").map((n) => parseInt(n, 10));
            for (let k = Math.max(1, a); k <= Math.min(state.pendingPdf.numPages, b); k++) nums.add(k);
          } else {
            const n = parseInt(p, 10);
            if (n >= 1 && n <= state.pendingPdf.numPages) nums.add(n);
          }
        });
        const pages = Array.from(nums).slice(0, 8);
        const created = [];
        for (let i = 0; i < pages.length; i++) {
          const { dataUrl, w, h } = await WB.PDFImporter.renderPageToDataUrl(state.pendingPdf, pages[i]);
          created.push(WB.makeObj({ type: "pdf-page", x: 100 + i * (w + 30), y: 100, w, h, dataUrl }));
        }
        commitUpsert(created);
        $("wbPdfModal").close();
        fitBoxToScreen(WB.ExportManager.computeExportBox(created));
        toast(`Imported ${created.length} PDF page(s) to canvas.`);
      } catch (err) {
        toast(err.message || "PDF import failed.", "error");
      } finally {
        btn.disabled = false;
      }
    };

    // Clipboard Image Paste
    window.addEventListener("paste", async (e) => {
      if (state.view !== "workspace" || !canEdit()) return;
      const item = Array.from(e.clipboardData?.items || []).find((it) => it.type.startsWith("image/"));
      if (item) {
        const f = item.getAsFile();
        if (f) await importImageFile(f);
      }
    });

    // Export Modal
    $("wbExportBtn").onclick = () => $("wbExportModal").showModal();
    $("wbExportClose").onclick = () => $("wbExportModal").close();
    $("wbDoExportBtn").onclick = async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      const fmt = $("wbExpFmt").value;
      const scope = $("wbExpScope").value;
      const scale = Number($("wbExpScale").value) || 2;
      const transparent = $("wbExpTrans").checked;
      const pageSize = $("wbExpPdfSize").value;
      const orient = $("wbExpPdfOrient").value;

      const list = scope === "selected" && state.selectedIds.size ? getSelectedObjs() : Object.values(state.objects);
      const slug = (state.title || "whiteboard").toLowerCase().replace(/[^a-z0-9]+/g, "-");

      try {
        if (fmt === "png" || fmt === "jpg") {
          const canvas = WB.ExportManager.renderToCanvas(list, state.objects, { scale, transparent: fmt === "png" && transparent });
          canvas.toBlob((blob) => {
            downloadBlob(blob, `${slug}.${fmt}`);
            toast(`Exported ${slug}.${fmt}`);
          }, fmt === "png" ? "image/png" : "image/jpeg", 0.92);
        } else if (fmt === "svg") {
          const svg = WB.ExportManager.buildSvg(list, state.objects);
          downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${slug}.svg`);
          toast(`Exported ${slug}.svg`);
        } else if (fmt === "pdf") {
          const frames = scope === "frames" ? getFrames() : null;
          const bytes = await WB.ExportManager.buildPdfBytes(list, state.objects, { pageSize, orientation: orient, frames });
          downloadBlob(new Blob([bytes], { type: "application/pdf" }), `${slug}.pdf`);
          toast(`Exported ${slug}.pdf`);
        } else if (fmt === "json") {
          const data = JSON.stringify({ title: state.title, background: state.background, objects: state.objects }, null, 2);
          downloadBlob(new Blob([data], { type: "application/json" }), `${slug}.json`);
          toast(`Exported ${slug}.json`);
        }
        $("wbExportModal").close();
      } catch (err) {
        toast(err.message || "Export failed.", "error");
      } finally {
        btn.disabled = false;
      }
    };

    $("wbCopyImgBtn").onclick = async () => {
      try {
        const canvas = WB.ExportManager.renderToCanvas(Object.values(state.objects), state.objects, { scale: 2, transparent: false });
        const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast("Board copied as PNG image.");
      } catch (_) {
        toast("Clipboard image copy not supported in this browser; use Download PNG.", "error");
      }
    };

    // Presentation Controls
    $("wbPresPrev").onclick = () => goToPresentFrame(state.presentFrameIdx - 1);
    $("wbPresNext").onclick = () => goToPresentFrame(state.presentFrameIdx + 1);
    $("wbPresExit").onclick = exitPresentation;
    $("wbFollowChk").onchange = (e) => { state.followPresenter = e.target.checked; };

    // Keyboard Shortcuts
    window.addEventListener("keydown", (e) => {
      if (state.view === "landing") return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space") { state.spaceDown = true; $("wbCanvas").style.cursor = "grab"; }
      if (e.key === "Escape") {
        if (state.view === "present") exitPresentation();
        else { setTool("select"); state.selectedIds.clear(); updatePropertyBar(); requestRender(); }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); duplicateSelected(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") { state.clipboard = getSelectedObjs().map((o) => JSON.parse(JSON.stringify(o))); toast("Copied."); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v" && state.clipboard.length) {
        const pasted = state.clipboard.map((o) => ({ ...JSON.parse(JSON.stringify(o)), id: WB.uid(o.type), x: (o.x || 0) + 32, y: (o.y || 0) + 32 }));
        commitUpsert(pasted);
      }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); state.selectedIds = new Set(Object.keys(state.objects)); updatePropertyBar(); requestRender(); }
      else if (e.key === "Delete" || e.key === "Backspace") { commitDelete(Array.from(state.selectedIds)); }
      else if (e.key === "+" || e.key === "=") zoomAt(1.15);
      else if (e.key === "-") zoomAt(0.85);
      else if (state.view === "present" && e.key === "ArrowRight") goToPresentFrame(state.presentFrameIdx + 1);
      else if (state.view === "present" && e.key === "ArrowLeft") goToPresentFrame(state.presentFrameIdx - 1);
    });
    window.addEventListener("keyup", (e) => {
      if (e.code === "Space") { state.spaceDown = false; $("wbCanvas").style.cursor = state.tool === "hand" ? "grab" : "default"; }
    });

    // Auto-join room from URL (?room=CODE&mode=view)
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get("room");
    if (urlRoom) {
      $("wbJoinCode").value = urlRoom.toUpperCase();
      const readOnly = params.get("mode") === "view";
      const savedLocal = WB.BoardPersistence.loadBoard(urlRoom.toUpperCase());
      if (savedLocal) {
        state.title = savedLocal.title || "Untitled Whiteboard";
        state.background = savedLocal.background || "dots";
        state.objects = savedLocal.objects || {};
      }
      collab.joinRoom({ roomId: urlRoom, userName: "Guest", readOnly }).then((res) => {
        enterWorkspace(res.roomId);
      }).catch((err) => {
        toast(err.message || "Enter password to join this room.", "error");
      });
    }
  }

  init();
})();

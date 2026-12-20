(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  /* =========================================================================
     CONFIGURABLE LIMITS & PRESETS
     ========================================================================= */
  const CONFIG = {
    maxFileSizeBytes: 25 * 1024 * 1024, // 25 MB configurable starting limit
    supportedMime: new Set(['image/jpeg', 'image/png', 'image/webp']),
    supportedExt: new Set(['jpg', 'jpeg', 'png', 'webp']),
    maxHistory: 24,
  };

  const COLOR_PRESETS = [
    { label: 'Pure White', color: '#FFFFFF' },
    { label: 'Soft Light', color: '#F8F9FB' },
    { label: 'Cool Grey', color: '#E2E8F0' },
    { label: 'Open Sign Navy', color: '#0B132B' },
    { label: 'Open Sign Blue', color: '#056CB8' },
    { label: 'Open Sign Green', color: '#089949' },
    { label: 'Open Sign Red', color: '#E42527' },
    { label: 'Open Sign Yellow', color: '#FED600' },
  ];

  /* =========================================================================
     BROWSER CAPABILITIES, VALIDATION & RESOURCE CLEANUP
     ========================================================================= */
  const resourceUrls = new Set();
  const resourceDisposables = new Set();

  function trackUrl(u) { if (u) resourceUrls.add(u); return u; }
  function revokeUrl(u) { if (!u) return; try { URL.revokeObjectURL(u); } catch (_) {} resourceUrls.delete(u); }
  function releaseTrackedResources() {
    resourceUrls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} });
    resourceUrls.clear();
    resourceDisposables.forEach((fn) => { try { fn(); } catch (_) {} });
    resourceDisposables.clear();
  }

  function formatBytes(b) {
    if (!Number.isFinite(b) || b <= 0) return '0 B';
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function detectCapabilities() {
    let webgpu = false;
    if (typeof navigator !== 'undefined' && navigator.gpu) {
      try { webgpu = Boolean(await navigator.gpu.requestAdapter()); } catch (_) {}
    }
    const wasm = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
    const worker = typeof Worker === 'function';
    const deviceMemory = Number(navigator.deviceMemory) || 4;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || window.innerWidth <= 767;
    let webpExport = false;
    try {
      const c = document.createElement('canvas');
      c.width = 2; c.height = 2;
      webpExport = c.toDataURL('image/webp').startsWith('data:image/webp');
    } catch (_) {}

    return {
      webgpu,
      wasm,
      worker,
      webpExport,
      deviceMemory,
      isMobile,
      maxSafePixels: isMobile || deviceMemory <= 2 ? 12_000_000 : 25_000_000,
      maxSafeEdge: isMobile || deviceMemory <= 2 ? 3200 : 5000,
      defaultModel: isMobile || deviceMemory <= 2 ? 'modnet' : 'ormbg',
    };
  }

  async function validateImageFile(file) {
    if (!file || !(file instanceof Blob)) throw new Error('Please choose a valid image file.');
    if (file.size === 0) throw new Error('The selected file is empty (0 bytes).');
    if (file.size > CONFIG.maxFileSizeBytes) {
      throw new Error(`File exceeds the ${Math.round(CONFIG.maxFileSizeBytes / (1024 * 1024))} MB upload limit (${formatBytes(file.size)}). Please compress or resize the image first.`);
    }
    const name = file.name || 'pasted-image.png';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();
    if (!CONFIG.supportedMime.has(mime) && !CONFIG.supportedExt.has(ext)) {
      throw new Error(`Unsupported file format "${ext || mime || 'unknown'}". Upload JPG, JPEG, PNG, or WebP.`);
    }
    const hdr = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isJpg = hdr[0] === 0xFF && hdr[1] === 0xD8 && hdr[2] === 0xFF;
    const isPng = hdr[0] === 0x89 && hdr[1] === 0x50 && hdr[2] === 0x4E && hdr[3] === 0x47;
    const isWebp = hdr[0] === 0x52 && hdr[1] === 0x49 && hdr[2] === 0x46 && hdr[3] === 0x46 &&
      hdr[8] === 0x57 && hdr[9] === 0x45 && hdr[10] === 0x42 && hdr[11] === 0x50;
    if (!isJpg && !isPng && !isWebp) {
      throw new Error('The file header does not match a valid JPG, PNG, or WebP image (the file may be corrupted).');
    }
    return { name, size: file.size, format: isPng ? 'PNG' : isWebp ? 'WebP' : 'JPG' };
  }

  async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
        return { width: bmp.width, height: bmp.height, source: bmp, dispose: () => { try { bmp.close(); } catch (_) {} } };
      } catch (_) {}
    }
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({ width: img.naturalWidth, height: img.naturalHeight, source: img, dispose: () => { img.src = ''; } });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Browser could not decode this image file.'));
      };
      img.src = url;
    });
  }

  /* =========================================================================
     INDEPENDENT NON-DESTRUCTIVE ALPHA MASK ENGINE
     ========================================================================= */
  function upsampleMaskBilinear(src, sw, sh, dw, dh) {
    if (sw === dw && sh === dh) return new Uint8ClampedArray(src);
    const out = new Uint8ClampedArray(dw * dh);
    const sxScale = (sw - 1) / Math.max(1, dw - 1);
    const syScale = (sh - 1) / Math.max(1, dh - 1);
    for (let y = 0; y < dh; y++) {
      const sy = y * syScale;
      const y0 = Math.floor(sy), y1 = Math.min(sh - 1, y0 + 1), fy = sy - y0;
      const r0 = y0 * sw, r1 = y1 * sw, ro = y * dw;
      for (let x = 0; x < dw; x++) {
        const sx = x * sxScale;
        const x0 = Math.floor(sx), x1 = Math.min(sw - 1, x0 + 1), fx = sx - x0;
        const top = src[r0 + x0] + (src[r0 + x1] - src[r0 + x0]) * fx;
        const bot = src[r1 + x0] + (src[r1 + x1] - src[r1 + x0]) * fx;
        out[ro + x] = Math.round(top + (bot - top) * fy);
      }
    }
    return out;
  }

  function applyMorphology(src, w, h, radius) {
    const r = Math.min(12, Math.abs(Math.round(radius)));
    if (r === 0) return new Uint8ClampedArray(src);
    const dilate = radius > 0;
    const tmp = new Uint8ClampedArray(w * h);
    const out = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let best = dilate ? 0 : 255;
        const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
        for (let k = x0; k <= x1; k++) {
          const v = src[row + k];
          if (dilate ? v > best : v < best) best = v;
        }
        tmp[row + x] = best;
      }
    }
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        let best = dilate ? 0 : 255;
        const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
        for (let k = y0; k <= y1; k++) {
          const v = tmp[k * w + x];
          if (dilate ? v > best : v < best) best = v;
        }
        out[y * w + x] = best;
      }
    }
    return out;
  }

  function separableBoxBlur(src, w, h, radius) {
    const r = Math.min(14, Math.max(0, Math.round(radius)));
    if (r === 0) return new Uint8ClampedArray(src);
    const tmp = new Uint8ClampedArray(w * h);
    const out = new Uint8ClampedArray(w * h);
    const span = r * 2 + 1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[row + Math.max(0, Math.min(w - 1, k))];
      for (let x = 0; x < w; x++) {
        tmp[row + x] = Math.round(sum / span);
        sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += tmp[Math.max(0, Math.min(h - 1, k)) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = Math.round(sum / span);
        sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
      }
    }
    return out;
  }

  function applyAlphaThreshold(src, thresholdShift) {
    if (!thresholdShift) return src;
    const out = new Uint8ClampedArray(src.length);
    // thresholdShift in [-50..+50]: shifts alpha midpoint & gently sharpens transition
    const bias = thresholdShift * 2.1;
    for (let i = 0; i < src.length; i++) {
      const v = src[i];
      if (v === 0 || v === 255) { out[i] = v; continue; }
      out[i] = Math.max(0, Math.min(255, Math.round(v - bias)));
    }
    return out;
  }

  const maskStore = {
    w: 0, h: 0,
    autoMask: null,
    editMask: null,
    refinedMask: null,
    params: { softness: 0, expand: 0, threshold: 0 },
    history: [],
    hIdx: -1,

    init(rawMask, mw, mh, w, h, bgSnap) {
      this.w = w; this.h = h;
      const up = upsampleMaskBilinear(rawMask, mw, mh, w, h);
      this.autoMask = new Uint8ClampedArray(up);
      this.editMask = new Uint8ClampedArray(up);
      this.params = { softness: 0, expand: 0, threshold: 0 };
      this.recompute();
      this.history = [];
      this.hIdx = -1;
      this.pushHistory(bgSnap);
    },

    recompute() {
      if (!this.editMask) return;
      let cur = this.editMask;
      if (this.params.threshold !== 0) cur = applyAlphaThreshold(cur, this.params.threshold);
      if (this.params.expand !== 0) cur = applyMorphology(cur, this.w, this.h, this.params.expand);
      if (this.params.softness > 0) cur = separableBoxBlur(cur, this.w, this.h, this.params.softness);
      this.refinedMask = cur === this.editMask ? new Uint8ClampedArray(cur) : cur;
    },

    paint(x0, y0, x1, y1, { mode, radius, hardness }) {
      if (!this.editMask) return;
      const r = Math.max(1, radius);
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const step = Math.max(1, r * 0.25);
      const steps = Math.max(1, Math.ceil(dist / step));
      const innerR = r * Math.max(0, Math.min(0.98, hardness / 100));
      const falloff = Math.max(0.001, r - innerR);
      const w = this.w, h = this.h, m = this.editMask;

      for (let s = 0; s <= steps; s++) {
        const t = steps === 0 ? 1 : s / steps;
        const cx = x0 + (x1 - x0) * t;
        const cy = y0 + (y1 - y0) * t;
        const minX = Math.max(0, Math.floor(cx - r)), maxX = Math.min(w - 1, Math.ceil(cx + r));
        const minY = Math.max(0, Math.floor(cy - r)), maxY = Math.min(h - 1, Math.ceil(cy + r));
        for (let y = minY; y <= maxY; y++) {
          const dy = y - cy, row = y * w;
          for (let x = minX; x <= maxX; x++) {
            const d = Math.hypot(x - cx, dy);
            if (d > r) continue;
            const alphaFactor = d <= innerR ? 1 : Math.pow(1 - (d - innerR) / falloff, 1.4);
            const idx = row + x;
            const cur = m[idx];
            if (mode === 'erase') {
              const next = Math.round(cur * (1 - alphaFactor));
              if (next < cur) m[idx] = next;
            } else {
              const next = Math.round(cur + (255 - cur) * alphaFactor);
              if (next > cur) m[idx] = next;
            }
          }
        }
      }
      this.recompute();
    },

    pushHistory(bgSnap) {
      if (!this.editMask) return;
      if (this.hIdx < this.history.length - 1) this.history = this.history.slice(0, this.hIdx + 1);
      this.history.push({
        mask: new Uint8ClampedArray(this.editMask),
        params: { ...this.params },
        bg: bgSnap ? JSON.parse(JSON.stringify(bgSnap)) : null,
      });
      if (this.history.length > CONFIG.maxHistory) this.history.shift();
      this.hIdx = this.history.length - 1;
    },

    canUndo() { return this.hIdx > 0; },
    canRedo() { return this.hIdx >= 0 && this.hIdx < this.history.length - 1; },

    undo() {
      if (!this.canUndo()) return null;
      this.hIdx--;
      const s = this.history[this.hIdx];
      this.editMask = new Uint8ClampedArray(s.mask);
      this.params = { ...s.params };
      this.recompute();
      return s.bg ? JSON.parse(JSON.stringify(s.bg)) : null;
    },

    redo() {
      if (!this.canRedo()) return null;
      this.hIdx++;
      const s = this.history[this.hIdx];
      this.editMask = new Uint8ClampedArray(s.mask);
      this.params = { ...s.params };
      this.recompute();
      return s.bg ? JSON.parse(JSON.stringify(s.bg)) : null;
    },

    resetToAuto(bgSnap) {
      if (!this.autoMask) return;
      this.editMask = new Uint8ClampedArray(this.autoMask);
      this.params = { softness: 0, expand: 0, threshold: 0 };
      this.recompute();
      this.pushHistory(bgSnap);
    },

    clear() {
      this.autoMask = null; this.editMask = null; this.refinedMask = null;
      this.history = []; this.hIdx = -1; this.w = 0; this.h = 0;
    },
  };

  /* =========================================================================
     ON-DEVICE STUDIO SAMPLE GENERATOR (ZERO EXTERNAL NETWORK CALLS)
     ========================================================================= */
  function buildSampleCanvas(kind, w = 640, h = 640) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (kind === 'product') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#DBEAFE'); g.addColorStop(0.68, '#E2E8F0'); g.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(11,19,43,0.14)';
      ctx.beginPath(); ctx.ellipse(w * 0.5, h * 0.83, w * 0.2, h * 0.03, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0B132B';
      ctx.beginPath(); ctx.roundRect(w * 0.44, h * 0.14, w * 0.12, h * 0.12, 14); ctx.fill();
      ctx.fillStyle = '#334155'; ctx.fillRect(w * 0.41, h * 0.25, w * 0.18, h * 0.05);
      ctx.fillStyle = '#056CB8';
      ctx.beginPath(); ctx.roundRect(w * 0.32, h * 0.30, w * 0.36, h * 0.52, [40, 40, 20, 20]); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.roundRect(w * 0.36, h * 0.44, w * 0.28, h * 0.26, 8); ctx.fill();
      ctx.fillStyle = '#0B132B'; ctx.font = `700 ${Math.round(w * 0.04)}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('STUDIO', w * 0.5, h * 0.56);
      ctx.fillStyle = '#4A5568'; ctx.font = `500 ${Math.round(w * 0.025)}px sans-serif`;
      ctx.fillText('SAMPLE BOTTLE', w * 0.5, h * 0.62);
    } else {
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#FEF3C7'); g.addColorStop(1, '#FDE68A');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#0B132B'; ctx.lineWidth = w * 0.065; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, w * 0.26, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke();
      ctx.fillStyle = '#0B132B';
      ctx.beginPath(); ctx.roundRect(w * 0.185, h * 0.47, w * 0.15, h * 0.28, 32); ctx.fill();
      ctx.beginPath(); ctx.roundRect(w * 0.665, h * 0.47, w * 0.15, h * 0.28, 32); ctx.fill();
      ctx.fillStyle = '#E42527';
      ctx.beginPath(); ctx.roundRect(w * 0.215, h * 0.52, w * 0.09, h * 0.18, 18); ctx.fill();
      ctx.beginPath(); ctx.roundRect(w * 0.695, h * 0.52, w * 0.09, h * 0.18, 18); ctx.fill();
    }
    return c;
  }

  /* =========================================================================
     APPLICATION STATE MACHINE
     States: empty | decoding | loading-model | ready | removing-background |
             refining | success | exporting | cancelled | error
     ========================================================================= */
  const app = {
    caps: null,
    worker: null,
    jobSeq: 0,
    activeJobId: 0,
    machineState: 'empty',
    modelKey: 'ormbg',

    // Source & Working Data (strictly in memory)
    fileName: '',
    fileSize: 0,
    origW: 0,
    origH: 0,
    workW: 0,
    workH: 0,
    origCanvas: null,
    origPixels: null,
    subjectCanvas: null,
    pendingLargeFile: null,
    downscaledNotice: false,

    // Active UI Tabs & View
    activeTab: 'removed', // original | removed | edit | background
    compareMode: 'slider', // slider | side-by-side
    splitPct: 50,
    zoom: 1,
    fitZoom: 1,
    panX: 0,
    panY: 0,
    tool: 'erase', // erase | restore | pan
    brushSize: 28,
    brushHardness: 65,
    showMaskOverlay: false,

    // Background Replacement Layer
    bg: {
      mode: 'transparent', // transparent | white | color | image
      color: '#FFFFFF',
      fit: 'cover',
      scale: 1,
      offsetX: 0,
      offsetY: 0,
    },
    bgImageEl: null,

    // Export Options
    exportFormat: 'png', // png | webp | jpeg
    exportW: 0,
    exportH: 0,
    lockAspect: true,
    exportQuality: 0.92,
  };

  let toastTimer = null;
  function showToast(msg) {
    const el = $('bgrToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function showAlert(msg, kind = 'error', buttonsHtml = '') {
    const box = $('bgrAlert');
    if (!box) return;
    box.dataset.kind = kind;
    $('bgrAlertMsg').textContent = msg;
    $('bgrAlertActions').innerHTML = buttonsHtml;
    box.hidden = false;
  }

  function hideAlert() {
    if ($('bgrAlert')) $('bgrAlert').hidden = true;
  }

  function setMachineState(nextState, statusText = '') {
    app.machineState = nextState;
    const pill = $('bgrStatePill');
    const labels = {
      empty: 'Ready for image',
      decoding: 'Decoding image',
      'loading-model': 'Loading AI model',
      ready: 'Model ready',
      'removing-background': 'Removing background',
      refining: 'Refining edges',
      success: 'Ready',
      exporting: 'Exporting',
      cancelled: 'Cancelled',
      error: 'Error',
    };
    if (pill) {
      pill.dataset.state = nextState;
      pill.textContent = labels[nextState] || nextState;
    }
    if (statusText && $('bgrStatusText')) {
      $('bgrStatusText').textContent = statusText;
    }
    const busy = ['decoding', 'loading-model', 'removing-background', 'refining', 'exporting'].includes(nextState);
    if ($('bgrCancelBtn')) $('bgrCancelBtn').hidden = !['loading-model', 'removing-background', 'refining'].includes(nextState);
    if ($('bgrRetryBtn')) $('bgrRetryBtn').hidden = !['cancelled', 'error'].includes(nextState);
    ['bgrDownloadPrimaryBtn', 'bgrExportDownloadBtn', 'bgrReprocessBtn', 'bgrResetMaskBtn'].forEach((id) => {
      if ($(id)) $(id).disabled = busy || !maskStore.refinedMask;
    });
  }

  function showProcOverlay(title, msg, { loaded = null, total = null } = {}) {
    const ov = $('bgrProcOverlay');
    if (!ov) return;
    ov.hidden = false;
    $('bgrProcTitle').textContent = title;
    $('bgrProcMsg').textContent = msg;
    const fill = $('bgrProgFill');
    const detail = $('bgrProgDetail');
    if (loaded !== null && total !== null && total > 0) {
      const pct = Math.min(100, Math.round((loaded / total) * 100));
      fill.classList.remove('is-indeterminate');
      fill.style.width = `${pct}%`;
      detail.textContent = `${formatBytes(loaded)} / ${formatBytes(total)} (${pct}%) — cached locally in browser`;
    } else {
      fill.classList.add('is-indeterminate');
      detail.textContent = 'Running locally on your device — your image is never uploaded.';
    }
  }

  function hideProcOverlay() {
    if ($('bgrProcOverlay')) $('bgrProcOverlay').hidden = true;
  }

  /* =========================================================================
     WORKER LIFECYCLE, CANCELLATION & REAL AI SEGMENTATION
     ========================================================================= */
  function ensureWorker() {
    if (app.worker) return app.worker;
    const url = new URL('./background-worker.js', window.location.href);
    const w = new Worker(url, { type: 'module' });
    w.addEventListener('message', onWorkerMessage);
    w.addEventListener('error', (err) => {
      hideProcOverlay();
      setMachineState('error', 'Local AI worker encountered an error.');
      showAlert(err.message || 'Could not initialize the background processing worker.', 'error',
        '<button type="button" class="bgr-btn-secondary bgr-btn-sm" id="bgrAlertRetry">Retry</button>');
      $('bgrAlertRetry')?.addEventListener('click', () => { hideAlert(); startSegmentation(); });
    });
    app.worker = w;
    return w;
  }

  function cancelActiveJob() {
    if (!['loading-model', 'removing-background', 'refining'].includes(app.machineState)) return;
    app.activeJobId = ++app.jobSeq;
    // Safely terminate hung/running worker and spin up fresh one next time
    if (app.worker) {
      try { app.worker.terminate(); } catch (_) {}
      app.worker = null;
    }
    hideProcOverlay();
    setMachineState('cancelled', 'Background removal cancelled. Click Retry or choose another image.');
    showToast('Processing cancelled.');
  }

  function onWorkerMessage(ev) {
    const msg = ev.data || {};
    if (msg.jobId && msg.jobId !== app.activeJobId) return; // Discard stale jobs

    if (msg.type === 'status') {
      setMachineState(msg.state || 'removing-background', msg.message || '');
      const titleMap = {
        'loading-model': 'Loading AI model',
        ready: 'Model ready',
        'removing-background': 'Removing background',
      };
      showProcOverlay(titleMap[msg.state] || 'Processing', msg.message || '');
    } else if (msg.type === 'download-progress') {
      setMachineState('loading-model', `Downloading ${msg.file}…`);
      showProcOverlay('Loading AI model', `Downloading ${msg.file} to browser cache…`, { loaded: msg.loaded, total: msg.total });
    } else if (msg.type === 'result') {
      setMachineState('refining', 'Refining edges and compositing alpha channel…');
      showProcOverlay('Refining edges', 'Resampling foreground alpha mask to full resolution…');
      requestAnimationFrame(() => {
        try {
          const raw = new Uint8Array(msg.maskBuffer);
          maskStore.init(raw, msg.maskWidth, msg.maskHeight, app.workW, app.workH, app.bg);
          rebuildSubjectCanvas();
          syncAllUi();
          hideProcOverlay();
          setMachineState('success', `Ready · Processed locally via ${(msg.device || 'WASM').toUpperCase()} (${msg.modelLabel}) in ${(msg.elapsedMs / 1000).toFixed(1)}s`);
          estimateExportSize();
          showToast('Background removed locally.');
        } catch (err) {
          hideProcOverlay();
          setMachineState('error', err.message || 'Could not apply mask.');
          showAlert(err.message || 'Mask compositing failed.', 'error');
        }
      });
    } else if (msg.type === 'error') {
      hideProcOverlay();
      setMachineState('error', msg.error || 'Inference failed.');
      showAlert(
        msg.error || 'Local AI processing failed on this device.',
        'error',
        `<button type="button" class="bgr-btn-red bgr-btn-sm" id="bgrErrRetry">Retry</button>
         <button type="button" class="bgr-btn-secondary bgr-btn-sm" id="bgrErrModnet">Switch to Fast MODNet</button>`
      );
      $('bgrErrRetry')?.addEventListener('click', () => { hideAlert(); startSegmentation(); });
      $('bgrErrModnet')?.addEventListener('click', () => {
        hideAlert();
        app.modelKey = 'modnet';
        if ($('bgrModelSelect')) $('bgrModelSelect').value = 'modnet';
        startSegmentation();
      });
    }
  }

  function startSegmentation() {
    if (!app.origCanvas || !app.origPixels) return;
    if (!app.caps?.wasm) {
      setMachineState('error', 'WebAssembly is not supported in this browser.');
      showAlert('This browser does not support WebAssembly, which is required for local AI segmentation.', 'error');
      return;
    }
    hideAlert();
    app.activeJobId = ++app.jobSeq;
    setMachineState('removing-background', 'Preparing input tensor locally…');
    showProcOverlay('Preparing image', 'Sending decoded pixels to local browser worker…');

    const inferEdge = app.modelKey === 'modnet' ? 768 : 1024;
    const sc = Math.min(1, inferEdge / Math.max(app.workW, app.workH));
    const iw = Math.max(32, Math.round(app.workW * sc));
    const ih = Math.max(32, Math.round(app.workH * sc));
    const tmp = document.createElement('canvas');
    tmp.width = iw; tmp.height = ih;
    const ctx = tmp.getContext('2d');
    ctx.drawImage(app.origCanvas, 0, 0, iw, ih);
    const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, iw, ih).data);
    tmp.width = 0; tmp.height = 0;

    const w = ensureWorker();
    w.postMessage(
      {
        type: 'segment',
        jobId: app.activeJobId,
        rgbaBuffer: rgba.buffer,
        width: iw,
        height: ih,
        modelKey: app.modelKey,
        preferWebGPU: Boolean(app.caps?.webgpu),
      },
      [rgba.buffer]
    );
  }

  /* =========================================================================
     IMAGE UPLOAD, DECODING & MEMORY SAFETY
     ========================================================================= */
  function releaseCurrentImage() {
    maskStore.clear();
    if (app.origCanvas) { app.origCanvas.width = 0; app.origCanvas.height = 0; app.origCanvas = null; }
    if (app.subjectCanvas) { app.subjectCanvas.width = 0; app.subjectCanvas.height = 0; app.subjectCanvas = null; }
    app.origPixels = null;
    app.bgImageEl = null;
    releaseTrackedResources();
  }

  async function loadImageFile(file, { allowMaxEdge = null } = {}) {
    hideAlert();
    if (!file) return;
    setMachineState('decoding', 'Validating and decoding image locally…');
    try {
      const meta = await validateImageFile(file);
      const dec = await decodeImage(file);
      const px = dec.width * dec.height;
      const edge = Math.max(dec.width, dec.height);

      if (!allowMaxEdge && (px > app.caps.maxSafePixels || edge > app.caps.maxSafeEdge)) {
        app.pendingLargeFile = file;
        dec.dispose();
        setMachineState('empty', 'Awaiting resolution confirmation for large image.');
        showAlert(
          `Large image detected (${dec.width} × ${dec.height} px, ${formatBytes(meta.size)}). Choose whether to process a memory-safe 2048 px copy or retain full original dimensions.`,
          'warn',
          `<button type="button" class="bgr-btn-red bgr-btn-sm" id="bgrLargeScale">Process 2048 px Copy</button>
           <button type="button" class="bgr-btn-secondary bgr-btn-sm" id="bgrLargeFull">Keep Original ${dec.width}×${dec.height}</button>`
        );
        $('bgrLargeScale')?.addEventListener('click', () => {
          const f = app.pendingLargeFile; app.pendingLargeFile = null;
          loadImageFile(f, { allowMaxEdge: 2048 });
        });
        $('bgrLargeFull')?.addEventListener('click', () => {
          const f = app.pendingLargeFile; app.pendingLargeFile = null;
          loadImageFile(f, { allowMaxEdge: Infinity });
        });
        return;
      }

      releaseCurrentImage();
      let tw = dec.width, th = dec.height;
      app.downscaledNotice = false;
      if (allowMaxEdge && Number.isFinite(allowMaxEdge) && Math.max(tw, th) > allowMaxEdge) {
        const sc = allowMaxEdge / Math.max(tw, th);
        tw = Math.round(tw * sc); th = Math.round(th * sc);
        app.downscaledNotice = true;
      }

      const oCvs = document.createElement('canvas');
      oCvs.width = tw; oCvs.height = th;
      const octx = oCvs.getContext('2d', { willReadFrequently: true });
      octx.drawImage(dec.source, 0, 0, tw, th);
      dec.dispose();

      app.fileName = meta.name;
      app.fileSize = meta.size;
      app.origW = dec.width;
      app.origH = dec.height;
      app.workW = tw;
      app.workH = th;
      app.origCanvas = oCvs;
      app.origPixels = octx.getImageData(0, 0, tw, th).data;
      app.subjectCanvas = document.createElement('canvas');
      app.exportW = tw;
      app.exportH = th;
      app.activeTab = 'removed';
      app.bg = { mode: 'transparent', color: '#FFFFFF', fit: 'cover', scale: 1, offsetX: 0, offsetY: 0 };
      app.bgImageEl = null;
      app.showMaskOverlay = false;

      $('bgrUploadPanel').hidden = true;
      $('bgrEditorWrap').hidden = false;
      $('bgrDimW').value = app.exportW;
      $('bgrDimH').value = app.exportH;
      if ($('bgrFileMeta')) {
        $('bgrFileMeta').textContent = `${app.fileName} · ${app.workW} × ${app.workH} px · ${formatBytes(app.fileSize)}`;
      }
      fitToView();
      syncAllUi();
      renderStage();
      startSegmentation();
    } catch (err) {
      setMachineState('error', err.message || 'Invalid image file.');
      showAlert(err.message || 'Could not load image.', 'error');
    }
  }

  /* =========================================================================
     COMPOSITING, PREVIEW RENDERING & FULL-RESOLUTION EXPORT
     ========================================================================= */
  function drawCheckerboard(ctx, w, h, cell = 14) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E2E8F0';
    for (let y = 0; y < h; y += cell) {
      const sx = (Math.floor(y / cell) % 2) * cell;
      for (let x = sx; x < w; x += cell * 2) {
        ctx.fillRect(x, y, Math.min(cell, w - x), Math.min(cell, h - y));
      }
    }
  }

  function drawBackground(ctx, w, h, { forExport = false, forceOpaque = false } = {}) {
    if (app.bg.mode === 'transparent') {
      if (!forExport) drawCheckerboard(ctx, w, h, Math.max(10, Math.round(Math.min(w, h) / 42)));
      else if (forceOpaque) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); }
      else ctx.clearRect(0, 0, w, h);
      return;
    }
    if (app.bg.mode === 'white') {
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); return;
    }
    if (app.bg.mode === 'color') {
      ctx.fillStyle = app.bg.color || '#FFFFFF'; ctx.fillRect(0, 0, w, h); return;
    }
    if (app.bg.mode === 'image' && app.bgImageEl) {
      if (forceOpaque) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); }
      else if (!forExport) drawCheckerboard(ctx, w, h, 14);
      const iw = app.bgImageEl.naturalWidth || app.bgImageEl.width || 1;
      const ih = app.bgImageEl.naturalHeight || app.bgImageEl.height || 1;
      const base = app.bg.fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
      const sc = base * (Number(app.bg.scale) || 1);
      const dw = iw * sc, dh = ih * sc;
      const dx = (w - dw) / 2 + ((Number(app.bg.offsetX) || 0) / 100) * w;
      const dy = (h - dh) / 2 + ((Number(app.bg.offsetY) || 0) / 100) * h;
      ctx.drawImage(app.bgImageEl, dx, dy, dw, dh);
    }
  }

  function rebuildSubjectCanvas() {
    if (!app.origPixels || !maskStore.refinedMask) return;
    const c = app.subjectCanvas || document.createElement('canvas');
    if (c.width !== app.workW || c.height !== app.workH) { c.width = app.workW; c.height = app.workH; }
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(app.workW, app.workH);
    const dst = img.data, src = app.origPixels, m = maskStore.refinedMask;
    const n = app.workW * app.workH;
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      dst[p] = src[p];
      dst[p + 1] = src[p + 1];
      dst[p + 2] = src[p + 2];
      dst[p + 3] = m[i];
    }
    ctx.putImageData(img, 0, 0);
    app.subjectCanvas = c;
  }

  function renderStage() {
    if (!app.origCanvas) return;
    const isSbs = app.activeTab === 'removed' && app.compareMode === 'side-by-side';
    $('bgrSideBySide').hidden = !isSbs;
    $('bgrSingleViewport').hidden = isSbs;
    $('bgrCompareBar').hidden = !(app.activeTab === 'removed' && app.compareMode === 'slider');

    if (isSbs) {
      const cOrig = $('bgrSbsOrig'), cRes = $('bgrSbsRes');
      cOrig.width = app.workW; cOrig.height = app.workH;
      cOrig.getContext('2d').drawImage(app.origCanvas, 0, 0);
      cRes.width = app.workW; cRes.height = app.workH;
      const rctx = cRes.getContext('2d');
      drawBackground(rctx, app.workW, app.workH, { forExport: false });
      if (app.subjectCanvas) rctx.drawImage(app.subjectCanvas, 0, 0);
      return;
    }

    const cvs = $('bgrMainCanvas');
    if (cvs.width !== app.workW || cvs.height !== app.workH) { cvs.width = app.workW; cvs.height = app.workH; }
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, app.workW, app.workH);

    if (app.activeTab === 'original') {
      ctx.drawImage(app.origCanvas, 0, 0);
    } else {
      drawBackground(ctx, app.workW, app.workH, { forExport: false });
      if (app.subjectCanvas) ctx.drawImage(app.subjectCanvas, 0, 0);

      if (app.showMaskOverlay && maskStore.refinedMask) {
        const ov = document.createElement('canvas');
        ov.width = app.workW; ov.height = app.workH;
        const octx = ov.getContext('2d');
        const idata = octx.createImageData(app.workW, app.workH);
        const d = idata.data, m = maskStore.refinedMask;
        for (let i = 0; i < app.workW * app.workH; i++) {
          const inv = 255 - m[i];
          if (inv > 4) {
            const p = i * 4;
            d[p] = 228; d[p + 1] = 37; d[p + 2] = 39; d[p + 3] = Math.round(inv * 0.42);
          }
        }
        octx.putImageData(idata, 0, 0);
        ctx.drawImage(ov, 0, 0);
      }

      if (app.activeTab === 'removed' && app.compareMode === 'slider') {
        const sx = Math.round((app.splitPct / 100) * app.workW);
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, sx, app.workH); ctx.clip();
        ctx.drawImage(app.origCanvas, 0, 0);
        ctx.restore();
      }
    }

    const holder = $('bgrCanvasHolder');
    holder.style.width = `${app.workW}px`;
    holder.style.height = `${app.workH}px`;
    holder.style.transform = `translate(${app.panX}px, ${app.panY}px) scale(${app.zoom})`;

    const showSplit = app.activeTab === 'removed' && app.compareMode === 'slider';
    $('bgrSplitLine').hidden = !showSplit;
    $('bgrSplitLine').style.left = `${app.splitPct}%`;
    $('bgrSplitLine').setAttribute('aria-valuenow', String(Math.round(app.splitPct)));
    $('bgrSplitLabels').hidden = !showSplit;
    if ($('bgrCompareRange')) $('bgrCompareRange').value = Math.round(app.splitPct);
    if ($('bgrZoomReadout')) $('bgrZoomReadout').textContent = `${Math.round(app.zoom * 100)}%`;
  }

  function fitToView() {
    const vp = $('bgrSingleViewport');
    if (!vp || !app.workW || !app.workH) return;
    const pad = window.innerWidth <= 767 ? 20 : 40;
    const aw = Math.max(120, vp.clientWidth - pad);
    const ah = Math.max(120, vp.clientHeight - pad);
    app.fitZoom = Math.min(aw / app.workW, ah / app.workH, 1);
    app.zoom = app.fitZoom;
    app.panX = 0; app.panY = 0;
    renderStage();
  }

  function clientToImagePt(clientX, clientY) {
    const rect = $('bgrMainCanvas').getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((clientX - rect.left) / rect.width) * app.workW;
    const y = ((clientY - rect.top) / rect.height) * app.workH;
    return { x, y, inside: x >= 0 && y >= 0 && x <= app.workW && y <= app.workH };
  }

  async function buildExportBlob() {
    const w = Math.max(16, Math.min(8192, parseInt($('bgrDimW').value, 10) || app.workW));
    const h = Math.max(16, Math.min(8192, parseInt($('bgrDimH').value, 10) || app.workH));
    const exp = document.createElement('canvas');
    exp.width = w; exp.height = h;
    const ctx = exp.getContext('2d');
    const isJpeg = app.exportFormat === 'jpeg';
    drawBackground(ctx, w, h, { forExport: true, forceOpaque: isJpeg });
    if (app.subjectCanvas) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(app.subjectCanvas, 0, 0, w, h);
    }
    const mime = isJpeg ? 'image/jpeg' : app.exportFormat === 'webp' ? 'image/webp' : 'image/png';
    return new Promise((resolve, reject) => {
      exp.toBlob((blob) => {
        exp.width = 0; exp.height = 0;
        if (!blob) return reject(new Error(`Browser could not export ${app.exportFormat.toUpperCase()}.`));
        resolve({ blob, w, h });
      }, mime, isJpeg || app.exportFormat === 'webp' ? app.exportQuality : undefined);
    });
  }

  let estTimer = null;
  function estimateExportSize() {
    clearTimeout(estTimer);
    if (!app.subjectCanvas || !maskStore.refinedMask) return;
    estTimer = setTimeout(async () => {
      try {
        const { blob } = await buildExportBlob();
        if ($('bgrEstSize')) $('bgrEstSize').textContent = `Generated size: ${formatBytes(blob.size)}`;
      } catch (_) {}
    }, 260);
  }

  async function triggerDownload() {
    if (!app.subjectCanvas || !maskStore.refinedMask) return;
    setMachineState('exporting', 'Generating full-resolution download…');
    try {
      const { blob, w, h } = await buildExportBlob();
      const base = (app.fileName || 'image').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-');
      const ext = app.exportFormat === 'jpeg' ? 'jpg' : app.exportFormat;
      const outName = `${base}-background-removed.${ext}`;
      const url = trackUrl(URL.createObjectURL(blob));
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => revokeUrl(url), 4000);
      setMachineState('success', `Exported ${outName} (${w} × ${h} px, ${formatBytes(blob.size)})`);
      showToast(`Downloaded ${outName}`);
    } catch (err) {
      setMachineState('error', err.message || 'Export failed.');
      showAlert(err.message || 'Could not export image.', 'error');
    }
  }

  /* =========================================================================
     UI SYNCHRONIZATION & POINTER EVENTS
     ========================================================================= */
  function syncAllUi() {
    document.querySelectorAll('[data-tab]').forEach((b) => {
      b.setAttribute('aria-selected', String(b.dataset.tab === app.activeTab));
    });
    document.querySelectorAll('[data-compare-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.compareMode === app.compareMode);
    });
    document.querySelectorAll('[data-edit-tool]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.editTool === app.tool);
    });
    document.querySelectorAll('[data-bg-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.bgMode === app.bg.mode);
    });
    document.querySelectorAll('[data-color-swatch]').forEach((b) => {
      b.classList.toggle('is-active', app.bg.mode === 'color' && app.bg.color.toUpperCase() === b.dataset.colorSwatch.toUpperCase());
    });

    $('bgrCompareGroup').hidden = app.activeTab !== 'removed';
    $('bgrEditPanelBox').hidden = app.activeTab !== 'edit';
    $('bgrBgPanelBox').hidden = app.activeTab !== 'background';
    $('bgrBgColorWrap').hidden = app.bg.mode !== 'color';
    $('bgrBgImgWrap').hidden = app.bg.mode !== 'image';
    $('bgrBgImgPosControls').hidden = !(app.bg.mode === 'image' && app.bgImageEl);
    $('bgrQualityField').hidden = app.exportFormat === 'png';
    $('bgrJpegNotice').hidden = !(app.exportFormat === 'jpeg' && app.bg.mode === 'transparent');

    if ($('bgrUndoBtn')) $('bgrUndoBtn').disabled = !maskStore.canUndo();
    if ($('bgrRedoBtn')) $('bgrRedoBtn').disabled = !maskStore.canRedo();
    if ($('bgrSoftVal')) { $('bgrSoftRange').value = maskStore.params.softness; $('bgrSoftVal').textContent = `${maskStore.params.softness} px`; }
    if ($('bgrExpandVal')) { $('bgrExpandRange').value = maskStore.params.expand; $('bgrExpandVal').textContent = `${maskStore.params.expand > 0 ? '+' : ''}${maskStore.params.expand} px`; }
    if ($('bgrThreshVal')) { $('bgrThreshRange').value = maskStore.params.threshold; $('bgrThreshVal').textContent = `${maskStore.params.threshold}`; }

    const vp = $('bgrSingleViewport');
    if (vp) {
      const brushActive = app.activeTab === 'edit' && (app.tool === 'erase' || app.tool === 'restore');
      vp.style.cursor = app.tool === 'pan' ? 'grab' : brushActive ? 'none' : 'default';
      if (!brushActive && $('bgrBrushRing')) $('bgrBrushRing').hidden = true;
    }

    const fmtLabel = app.exportFormat === 'jpeg' ? 'JPG' : app.exportFormat.toUpperCase();
    if ($('bgrDownloadPrimaryBtn')) $('bgrDownloadPrimaryBtn').textContent = `Download ${fmtLabel}`;
    if ($('bgrExportDownloadBtn')) $('bgrExportDownloadBtn').textContent = `Download ${fmtLabel}`;
  }

  function bindCanvasInteractions() {
    const vp = $('bgrSingleViewport');
    const splitLine = $('bgrSplitLine');
    const ring = $('bgrBrushRing');
    let mode = null; // 'brush' | 'pan' | 'split'
    let lastPt = null;
    let panStart = null;

    const showRing = (cx, cy) => {
      const brushActive = app.activeTab === 'edit' && (app.tool === 'erase' || app.tool === 'restore');
      if (!brushActive || !app.origCanvas) { ring.hidden = true; return; }
      const vRect = vp.getBoundingClientRect();
      const cRect = $('bgrMainCanvas').getBoundingClientRect();
      const dispScale = cRect.width / Math.max(1, app.workW);
      const diam = Math.max(8, app.brushSize * 2 * dispScale);
      ring.hidden = false;
      ring.classList.toggle('is-erase', app.tool === 'erase');
      ring.style.width = `${diam}px`;
      ring.style.height = `${diam}px`;
      ring.style.left = `${cx - vRect.left}px`;
      ring.style.top = `${cy - vRect.top}px`;
    };

    splitLine?.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      mode = 'split';
      splitLine.setPointerCapture?.(e.pointerId);
    });

    splitLine?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); app.splitPct = Math.max(0, app.splitPct - 4); renderStage(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); app.splitPct = Math.min(100, app.splitPct + 4); renderStage(); }
      else if (e.key === 'Home') { e.preventDefault(); app.splitPct = 0; renderStage(); }
      else if (e.key === 'End') { e.preventDefault(); app.splitPct = 100; renderStage(); }
    });

    vp?.addEventListener('pointerdown', (e) => {
      if (!app.origCanvas || e.target.closest('#bgrSplitLine')) return;
      vp.setPointerCapture?.(e.pointerId);
      if (app.tool === 'pan' || e.button === 1) {
        mode = 'pan';
        panStart = { x: e.clientX, y: e.clientY, px: app.panX, py: app.panY };
        vp.style.cursor = 'grabbing';
        return;
      }
      if (app.activeTab === 'edit' && (app.tool === 'erase' || app.tool === 'restore') && maskStore.editMask) {
        const pt = clientToImagePt(e.clientX, e.clientY);
        if (!pt || !pt.inside) return;
        mode = 'brush';
        lastPt = pt;
        maskStore.paint(pt.x, pt.y, pt.x, pt.y, { mode: app.tool, radius: app.brushSize, hardness: app.brushHardness });
        rebuildSubjectCanvas();
        renderStage();
        showRing(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointermove', (e) => {
      const vRect = vp.getBoundingClientRect();
      const insideVp = e.clientX >= vRect.left && e.clientX <= vRect.right && e.clientY >= vRect.top && e.clientY <= vRect.bottom;
      if (insideVp) showRing(e.clientX, e.clientY);
      else if (ring) ring.hidden = true;

      if (!mode) return;
      if (mode === 'split') {
        const cRect = $('bgrMainCanvas').getBoundingClientRect();
        if (cRect.width > 10) {
          app.splitPct = Math.max(0, Math.min(100, ((e.clientX - cRect.left) / cRect.width) * 100));
          renderStage();
        }
      } else if (mode === 'pan' && panStart) {
        app.panX = panStart.px + (e.clientX - panStart.x);
        app.panY = panStart.py + (e.clientY - panStart.y);
        renderStage();
      } else if (mode === 'brush' && lastPt) {
        const pt = clientToImagePt(e.clientX, e.clientY);
        if (!pt) return;
        maskStore.paint(lastPt.x, lastPt.y, pt.x, pt.y, { mode: app.tool, radius: app.brushSize, hardness: app.brushHardness });
        lastPt = pt;
        rebuildSubjectCanvas();
        renderStage();
      }
    });

    window.addEventListener('pointerup', () => {
      if (mode === 'brush') {
        maskStore.pushHistory(app.bg);
        syncAllUi();
        estimateExportSize();
      }
      if (mode === 'pan') vp.style.cursor = 'grab';
      mode = null; lastPt = null; panStart = null;
    });
  }

  /* =========================================================================
     BOOTSTRAP
     ========================================================================= */
  async function init() {
    app.caps = await detectCapabilities();
    app.modelKey = app.caps.defaultModel;
    if ($('bgrModelSelect')) $('bgrModelSelect').value = app.modelKey;
    if (!app.caps.webpExport && $('bgrOptWebp')) $('bgrOptWebp').disabled = true;

    // Populate neutral + Open Sign color presets
    const swBox = $('bgrColorSwatches');
    if (swBox) {
      swBox.innerHTML = COLOR_PRESETS.map((p) =>
        `<button type="button" class="bgr-swatch" style="background:${p.color}" data-color-swatch="${p.color}" title="${p.label}" aria-label="${p.label} background"></button>`
      ).join('');
      swBox.querySelectorAll('[data-color-swatch]').forEach((b) => {
        b.addEventListener('click', () => {
          app.bg.mode = 'color';
          app.bg.color = b.dataset.colorSwatch;
          if ($('bgrColorNative')) $('bgrColorNative').value = app.bg.color;
          if ($('bgrColorHex')) $('bgrColorHex').value = app.bg.color;
          maskStore.pushHistory(app.bg);
          syncAllUi(); renderStage(); estimateExportSize();
        });
      });
    }

    // Build 2 instant on-device example buttons
    const sBar = $('bgrSamplesBar');
    if (sBar) {
      [
        { id: 'product', label: 'Try Product Example', file: 'sample-product.png' },
        { id: 'headphones', label: 'Try Object Example', file: 'sample-headphones.png' },
      ].forEach((s) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bgr-sample-btn';
        const thumb = buildSampleCanvas(s.id, 120, 120).toDataURL('image/png');
        btn.innerHTML = `<img src="${thumb}" alt="${s.label}" width="34" height="34" /><span>${s.label}</span>`;
        btn.addEventListener('click', () => {
          buildSampleCanvas(s.id, 768, 768).toBlob((blob) => {
            if (blob) loadImageFile(new File([blob], s.file, { type: 'image/png' }));
          }, 'image/png');
        });
        sBar.appendChild(btn);
      });
    }

    // File Picker, Drag & Drop, and Clipboard Paste
    const dz = $('bgrDropzone');
    const fileInp = $('bgrFileInput');
    dz?.addEventListener('click', (e) => { if (!e.target.closest('button')) fileInp?.click(); });
    dz?.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInp?.click(); } });
    dz?.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('is-dragover'); });
    dz?.addEventListener('dragleave', () => dz.classList.remove('is-dragover'));
    dz?.addEventListener('drop', (e) => {
      e.preventDefault(); dz.classList.remove('is-dragover');
      const f = e.dataTransfer?.files?.[0];
      if (f) loadImageFile(f);
    });
    fileInp?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) loadImageFile(f);
    });
    $('bgrUploadBtn')?.addEventListener('click', () => fileInp?.click());
    $('bgrUploadNewBtn')?.addEventListener('click', () => fileInp?.click());

    // Clipboard Image Paste when page is focused
    window.addEventListener('paste', (e) => {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
      if (imgItem) {
        const f = imgItem.getAsFile();
        if (f) {
          e.preventDefault();
          loadImageFile(f);
        }
      }
    });

    // Model Selection, Cancel, Retry & Reprocess
    $('bgrModelSelect')?.addEventListener('change', (e) => {
      app.modelKey = e.target.value;
      if (app.origCanvas && !['loading-model', 'removing-background'].includes(app.machineState)) {
        startSegmentation();
      }
    });
    $('bgrCancelBtn')?.addEventListener('click', cancelActiveJob);
    $('bgrRetryBtn')?.addEventListener('click', () => startSegmentation());
    $('bgrReprocessBtn')?.addEventListener('click', () => startSegmentation());

    // Tabs & Compare Mode
    document.querySelectorAll('[data-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        app.activeTab = b.dataset.tab;
        syncAllUi();
        renderStage();
      });
    });
    document.querySelectorAll('[data-compare-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        app.compareMode = b.dataset.compareMode;
        syncAllUi();
        renderStage();
      });
    });
    $('bgrCompareRange')?.addEventListener('input', (e) => {
      app.splitPct = parseFloat(e.target.value);
      renderStage();
    });

    // Zoom, 100%, Fit, Pan, Fullscreen
    $('bgrZoomInBtn')?.addEventListener('click', () => { app.zoom = Math.min(4, app.zoom * 1.2); renderStage(); });
    $('bgrZoomOutBtn')?.addEventListener('click', () => { app.zoom = Math.max(0.2, app.zoom / 1.2); renderStage(); });
    $('bgrZoom100Btn')?.addEventListener('click', () => { app.zoom = 1; app.panX = 0; app.panY = 0; renderStage(); });
    $('bgrFitBtn')?.addEventListener('click', fitToView);
    $('bgrFullscreenBtn')?.addEventListener('click', () => {
      const sh = $('bgrViewportShell');
      if (!document.fullscreenElement) sh?.requestFullscreen?.();
      else document.exitFullscreen?.();
    });

    // Manual Edit Tools, Brush Sliders, Edge Refinement & Undo/Redo
    document.querySelectorAll('[data-edit-tool]').forEach((b) => {
      b.addEventListener('click', () => { app.tool = b.dataset.editTool; syncAllUi(); });
    });
    $('bgrBrushSize')?.addEventListener('input', (e) => {
      app.brushSize = parseInt(e.target.value, 10) || 24;
      $('bgrBrushSizeVal').textContent = `${app.brushSize} px`;
    });
    $('bgrBrushHard')?.addEventListener('input', (e) => {
      app.brushHardness = parseInt(e.target.value, 10) || 60;
      $('bgrBrushHardVal').textContent = `${app.brushHardness}%`;
    });

    const onEdgeChange = () => {
      maskStore.params = {
        softness: parseInt($('bgrSoftRange').value, 10) || 0,
        expand: parseInt($('bgrExpandRange').value, 10) || 0,
        threshold: parseInt($('bgrThreshRange').value, 10) || 0,
      };
      maskStore.recompute();
      rebuildSubjectCanvas();
      syncAllUi();
      renderStage();
    };
    ['bgrSoftRange', 'bgrExpandRange', 'bgrThreshRange'].forEach((id) => {
      $(id)?.addEventListener('input', onEdgeChange);
      $(id)?.addEventListener('change', () => { maskStore.pushHistory(app.bg); syncAllUi(); estimateExportSize(); });
    });
    $('bgrMaskOverlayChk')?.addEventListener('change', (e) => { app.showMaskOverlay = e.target.checked; renderStage(); });
    $('bgrResetMaskBtn')?.addEventListener('click', () => {
      maskStore.resetToAuto(app.bg);
      rebuildSubjectCanvas();
      syncAllUi(); renderStage(); estimateExportSize();
      showToast('Reset to automatic AI mask.');
    });

    const runUndo = () => {
      const b = maskStore.undo();
      if (b) app.bg = b;
      rebuildSubjectCanvas(); syncAllUi(); renderStage(); estimateExportSize();
    };
    const runRedo = () => {
      const b = maskStore.redo();
      if (b) app.bg = b;
      rebuildSubjectCanvas(); syncAllUi(); renderStage(); estimateExportSize();
    };
    $('bgrUndoBtn')?.addEventListener('click', runUndo);
    $('bgrRedoBtn')?.addEventListener('click', runRedo);

    document.addEventListener('keydown', (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || $('bgrEditorWrap').hidden) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); runRedo(); }
      else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); runUndo(); }
    });

    // Background Replacement Controls
    document.querySelectorAll('[data-bg-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        app.bg.mode = b.dataset.bgMode;
        maskStore.pushHistory(app.bg);
        syncAllUi(); renderStage(); estimateExportSize();
      });
    });
    $('bgrColorNative')?.addEventListener('input', (e) => {
      app.bg.mode = 'color'; app.bg.color = e.target.value;
      if ($('bgrColorHex')) $('bgrColorHex').value = app.bg.color.toUpperCase();
      syncAllUi(); renderStage();
    });
    $('bgrColorNative')?.addEventListener('change', () => { maskStore.pushHistory(app.bg); syncAllUi(); estimateExportSize(); });
    $('bgrColorHex')?.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(val)) {
        app.bg.mode = 'color'; app.bg.color = val;
        if (val.length === 7 && $('bgrColorNative')) $('bgrColorNative').value = val;
        syncAllUi(); renderStage(); estimateExportSize();
      }
    });

    const bgFileInp = $('bgrBgFileInput');
    $('bgrBgUploadBtn')?.addEventListener('click', () => bgFileInp?.click());
    bgFileInp?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      try {
        await validateImageFile(f);
        const dec = await decodeImage(f);
        resourceDisposables.add(dec.dispose);
        app.bgImageEl = dec.source;
        app.bg.mode = 'image'; app.bg.scale = 1; app.bg.offsetX = 0; app.bg.offsetY = 0;
        maskStore.pushHistory(app.bg);
        syncAllUi(); renderStage(); estimateExportSize();
        showToast('Custom background image applied.');
      } catch (err) {
        showAlert(err.message || 'Invalid replacement background image.', 'error');
      }
    });
    $('bgrBgFit')?.addEventListener('change', (e) => { app.bg.fit = e.target.value; renderStage(); estimateExportSize(); });
    $('bgrBgScale')?.addEventListener('input', (e) => { app.bg.scale = parseFloat(e.target.value); $('bgrBgScaleVal').textContent = `${Math.round(app.bg.scale * 100)}%`; renderStage(); });
    $('bgrBgOffX')?.addEventListener('input', (e) => { app.bg.offsetX = parseFloat(e.target.value); renderStage(); });
    $('bgrBgOffY')?.addEventListener('input', (e) => { app.bg.offsetY = parseFloat(e.target.value); renderStage(); });
    $('bgrBgResetBtn')?.addEventListener('click', () => {
      app.bg.scale = 1; app.bg.offsetX = 0; app.bg.offsetY = 0; app.bg.fit = 'cover';
      $('bgrBgScale').value = 1; $('bgrBgScaleVal').textContent = '100%';
      $('bgrBgOffX').value = 0; $('bgrBgOffY').value = 0; $('bgrBgFit').value = 'cover';
      renderStage();
    });

    // Export Format, Aspect-Locked Dimensions & Download
    $('bgrExportFmt')?.addEventListener('change', (e) => {
      app.exportFormat = e.target.value;
      syncAllUi(); estimateExportSize();
    });
    $('bgrExportQuality')?.addEventListener('input', (e) => {
      app.exportQuality = parseInt(e.target.value, 10) / 100;
      $('bgrExportQualityVal').textContent = `${e.target.value}%`;
      estimateExportSize();
    });
    $('bgrLockAspect')?.addEventListener('change', (e) => { app.lockAspect = e.target.checked; });
    $('bgrDimW')?.addEventListener('input', () => {
      const w = parseInt($('bgrDimW').value, 10);
      if (app.lockAspect && w > 0 && app.workW > 0) {
        $('bgrDimH').value = Math.max(1, Math.round((w / app.workW) * app.workH));
      }
      estimateExportSize();
    });
    $('bgrDimH')?.addEventListener('input', () => {
      const h = parseInt($('bgrDimH').value, 10);
      if (app.lockAspect && h > 0 && app.workH > 0) {
        $('bgrDimW').value = Math.max(1, Math.round((h / app.workH) * app.workW));
      }
      estimateExportSize();
    });
    $('bgrResetDimBtn')?.addEventListener('click', () => {
      $('bgrDimW').value = app.workW; $('bgrDimH').value = app.workH;
      estimateExportSize();
    });

    $('bgrDownloadPrimaryBtn')?.addEventListener('click', triggerDownload);
    $('bgrExportDownloadBtn')?.addEventListener('click', triggerDownload);

    bindCanvasInteractions();
    window.addEventListener('resize', () => { if (app.origCanvas) fitToView(); });
    window.addEventListener('beforeunload', () => {
      releaseCurrentImage();
      app.worker?.terminate?.();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();

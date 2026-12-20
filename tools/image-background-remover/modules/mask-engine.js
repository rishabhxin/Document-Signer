(function (root) {
  'use strict';

  const BGR = (root.OpenSignBGR = root.OpenSignBGR || {});

  /**
   * High-quality bilinear upsampling from model mask (srcW x srcH) to full image (dstW x dstH).
   */
  function upsampleMaskBilinear(srcMask, srcW, srcH, dstW, dstH) {
    if (srcW === dstW && srcH === dstH) {
      return new Uint8ClampedArray(srcMask);
    }
    const out = new Uint8ClampedArray(dstW * dstH);
    const scaleX = (srcW - 1) / Math.max(1, dstW - 1);
    const scaleY = (srcH - 1) / Math.max(1, dstH - 1);

    for (let y = 0; y < dstH; y++) {
      const sy = y * scaleY;
      const y0 = Math.floor(sy);
      const y1 = Math.min(srcH - 1, y0 + 1);
      const fy = sy - y0;
      const row0 = y0 * srcW;
      const row1 = y1 * srcW;
      const outRow = y * dstW;

      for (let x = 0; x < dstW; x++) {
        const sx = x * scaleX;
        const x0 = Math.floor(sx);
        const x1 = Math.min(srcW - 1, x0 + 1);
        const fx = sx - x0;

        const v00 = srcMask[row0 + x0];
        const v10 = srcMask[row0 + x1];
        const v01 = srcMask[row1 + x0];
        const v11 = srcMask[row1 + x1];

        const top = v00 + (v10 - v00) * fx;
        const bot = v01 + (v11 - v01) * fx;
        out[outRow + x] = Math.round(top + (bot - top) * fy);
      }
    }
    return out;
  }

  /**
   * Separable horizontal + vertical 1D morphological dilate (expand > 0) or erode (expand < 0).
   */
  function applyMorphology(src, w, h, radius) {
    const r = Math.min(12, Math.abs(Math.round(radius)));
    if (r === 0) return new Uint8ClampedArray(src);
    const dilate = radius > 0;
    const tmp = new Uint8ClampedArray(w * h);
    const out = new Uint8ClampedArray(w * h);

    // Horizontal pass
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        let best = dilate ? 0 : 255;
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(w - 1, x + r);
        for (let k = x0; k <= x1; k++) {
          const v = src[row + k];
          if (dilate ? v > best : v < best) best = v;
        }
        tmp[row + x] = best;
      }
    }
    // Vertical pass
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        let best = dilate ? 0 : 255;
        const y0 = Math.max(0, y - r);
        const y1 = Math.min(h - 1, y + r);
        for (let k = y0; k <= y1; k++) {
          const v = tmp[k * w + x];
          if (dilate ? v > best : v < best) best = v;
        }
        out[y * w + x] = best;
      }
    }
    return out;
  }

  /**
   * Fast separable O(W*H) sliding-window box blur (2 passes approximate Gaussian cleanly).
   */
  function separableBoxBlur(src, w, h, radius) {
    const r = Math.min(16, Math.max(0, Math.round(radius)));
    if (r === 0) return new Uint8ClampedArray(src);
    const tmp = new Uint8ClampedArray(w * h);
    const out = new Uint8ClampedArray(w * h);
    const span = r * 2 + 1;

    // Horizontal sliding sum
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        sum += src[row + Math.max(0, Math.min(w - 1, k))];
      }
      for (let x = 0; x < w; x++) {
        tmp[row + x] = Math.round(sum / span);
        const outIdx = Math.max(0, x - r);
        const inIdx = Math.min(w - 1, x + r + 1);
        sum += src[row + inIdx] - src[row + outIdx];
      }
    }

    // Vertical sliding sum
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        sum += tmp[Math.max(0, Math.min(h - 1, k)) * w + x];
      }
      for (let y = 0; y < h; y++) {
        out[y * w + x] = Math.round(sum / span);
        const outY = Math.max(0, y - r);
        const inY = Math.min(h - 1, y + r + 1);
        sum += tmp[inY * w + x] - tmp[outY * w + x];
      }
    }
    return out;
  }

  /**
   * Gentle S-curve contrast cleanup on edge smoothing so edges stay crisp rather than muddy.
   */
  function applyEdgeSmoothing(src, w, h, amount) {
    const r = Math.min(5, Math.max(0, Math.round(amount)));
    if (r === 0) return new Uint8ClampedArray(src);
    const blurred = separableBoxBlur(src, w, h, r);
    const out = new Uint8ClampedArray(w * h);
    for (let i = 0; i < out.length; i++) {
      const orig = src[i];
      // Preserve solid interior and clear exterior; smooth only transition band
      if (orig <= 4 || orig >= 251) {
        const b = blurred[i];
        out[i] = Math.abs(b - orig) > 22 ? Math.round((orig + b) * 0.5) : orig;
      } else {
        // Gentle contrast tightening so edges don't look blurry
        const t = blurred[i] / 255;
        const s = t * t * (3 - 2 * t);
        out[i] = Math.round(s * 255);
      }
    }
    return out;
  }

  class MaskEngine {
    constructor() {
      this.width = 0;
      this.height = 0;
      this.rawAiMask = null;
      this.editMask = null;
      this.refinedMask = null;
      this.edge = { expand: 0, smooth: 0, feather: 0, threshold: 0 };
      this.history = [];
      this.historyIdx = -1;
      this.maxHistory = 25;
    }

    initFromAiMask(maskData, maskW, maskH, targetW, targetH, bgSnapshot = null) {
      this.width = targetW;
      this.height = targetH;
      const upsampled = upsampleMaskBilinear(maskData, maskW, maskH, targetW, targetH);
      this.rawAiMask = new Uint8ClampedArray(upsampled);
      this.editMask = new Uint8ClampedArray(upsampled);
      this.edge = { expand: 0, smooth: 0, feather: 0, threshold: 0 };
      this.recomputeRefined();
      this.history = [];
      this.historyIdx = -1;
      this.pushHistory(bgSnapshot);
    }

    setEdgeParams(patch) {
      this.edge = { ...this.edge, ...patch };
      this.recomputeRefined();
    }

    recomputeRefined() {
      if (!this.editMask) return;
      let cur = this.editMask;
      if (this.edge.expand !== 0) {
        cur = applyMorphology(cur, this.width, this.height, this.edge.expand);
      }
      if (this.edge.smooth > 0) {
        cur = applyEdgeSmoothing(cur, this.width, this.height, this.edge.smooth);
      }
      if (this.edge.feather > 0) {
        cur = separableBoxBlur(cur, this.width, this.height, this.edge.feather);
        if (this.edge.feather >= 3) {
          cur = separableBoxBlur(cur, this.width, this.height, Math.max(1, Math.round(this.edge.feather * 0.6)));
        }
      }
      if (this.edge.threshold > 0) {
        const cutoff = this.edge.threshold * 2.54;
        const next = new Uint8ClampedArray(cur.length);
        for (let i=0;i<cur.length;i++) next[i]=Math.max(0,(cur[i]-cutoff)*255/(255-cutoff));
        cur=next;
      }
      this.refinedMask = cur === this.editMask ? new Uint8ClampedArray(cur) : cur;
    }

    /**
     * Paint an interpolated soft circular brush dab along segment (x0,y0)->(x1,y1) in image coordinates.
     * Modifies ONLY the independent editMask (never alters original RGB pixels!).
     */
    paintStroke(x0, y0, x1, y1, { mode = 'erase', radius = 24, softness = 0.35 } = {}) {
      if (!this.editMask) return;
      const r = Math.max(0.5, radius);
      const dist = Math.hypot(x1 - x0, y1 - y0);
      const step = Math.max(1.5, r * 0.25);
      const steps = Math.max(1, Math.ceil(dist / step));
      const targetVal = mode === 'restore' ? 255 : 0;
      const innerR = r * (1 - Math.max(0, Math.min(0.95, softness)));
      const falloffSpan = Math.max(0.001, r - innerR);
      const w = this.width;
      const h = this.height;
      const mask = this.editMask;

      for (let s = 0; s <= steps; s++) {
        const t = steps === 0 ? 1 : s / steps;
        const cx = x0 + (x1 - x0) * t;
        const cy = y0 + (y1 - y0) * t;
        const minX = Math.max(0, Math.floor(cx - r));
        const maxX = Math.min(w - 1, Math.ceil(cx + r));
        const minY = Math.max(0, Math.floor(cy - r));
        const maxY = Math.min(h - 1, Math.ceil(cy + r));

        for (let y = minY; y <= maxY; y++) {
          const dy = y - cy;
          const row = y * w;
          for (let x = minX; x <= maxX; x++) {
            const dx = x - cx;
            const d = Math.hypot(dx, dy);
            if (d > r) continue;
            const strength = d <= innerR ? 1 : Math.pow(1 - (d - innerR) / falloffSpan, 1.5);
            const idx = row + x;
            const cur = mask[idx];
            if (mode === 'erase') {
              const next = Math.round(cur * (1 - strength));
              if (next < cur) mask[idx] = next;
            } else {
              const next = Math.round(cur + (targetVal - cur) * strength);
              if (next > cur) mask[idx] = next;
            }
          }
        }
      }
      this.recomputeRefined();
    }

    resetMask(bgSnapshot = null) {
      if (!this.rawAiMask) return;
      this.editMask = new Uint8ClampedArray(this.rawAiMask);
      this.edge = { expand: 0, smooth: 0, feather: 0, threshold: 0 };
      this.recomputeRefined();
      this.pushHistory(bgSnapshot);
    }

    pushHistory(bgSnapshot = null) {
      if (!this.editMask) return;
      if (this.historyIdx < this.history.length - 1) {
        this.history = this.history.slice(0, this.historyIdx + 1);
      }
      this.history.push({
        mask: new Uint8ClampedArray(this.editMask),
        edge: { ...this.edge },
        bg: bgSnapshot ? {...bgSnapshot} : null,
      });
      const limit=Math.max(2,Math.min(this.maxHistory,Math.floor(48*1024*1024/this.editMask.length)));
      if (this.history.length > limit) {
        this.history.shift();
      }
      this.historyIdx = this.history.length - 1;
    }

    canUndo() { return this.historyIdx > 0; }
    canRedo() { return this.historyIdx >= 0 && this.historyIdx < this.history.length - 1; }

    undo() {
      if (!this.canUndo()) return null;
      this.historyIdx--;
      const snap = this.history[this.historyIdx];
      this.editMask = new Uint8ClampedArray(snap.mask);
      this.edge = { ...snap.edge };
      this.recomputeRefined();
      return snap.bg ? {...snap.bg} : null;
    }

    redo() {
      if (!this.canRedo()) return null;
      this.historyIdx++;
      const snap = this.history[this.historyIdx];
      this.editMask = new Uint8ClampedArray(snap.mask);
      this.edge = { ...snap.edge };
      this.recomputeRefined();
      return snap.bg ? {...snap.bg} : null;
    }

    clear() {
      this.rawAiMask = null;
      this.editMask = null;
      this.refinedMask = null;
      this.history = [];
      this.historyIdx = -1;
      this.width = 0;
      this.height = 0;
    }
  }

  BGR.MaskEngine = MaskEngine;
})(typeof window !== 'undefined' ? window : globalThis);

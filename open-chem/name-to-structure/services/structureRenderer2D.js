(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OC = root.OpenChem;

  function escXml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /**
   * Generate crisp scientific 2D SVG directly from a validated OpenChem scene.
   * Supports skeletal vs explicit atom labels, bond orders, wedges/hashes, charges, isotopes & background mode.
   */
  function buildSvgString(scene, { showAllLabels = false, bgMode = 'white', width = 640, height = 420 } = {}) {
    if (!scene?.atoms?.length) return '';
    const aMap = new Map(scene.atoms.map((a) => [a.id, a]));
    const adj = OC.MolGraph.buildAdjacency(scene);

    const xs = scene.atoms.map((a) => a.x);
    const ys = scene.atoms.map((a) => a.y);
    const pad = 54;
    const minX = Math.min(...xs) - pad;
    const maxX = Math.max(...xs) + pad;
    const minY = Math.min(...ys) - pad;
    const maxY = Math.max(...ys) + pad;
    const vbW = Math.max(160, maxX - minX);
    const vbH = Math.max(130, maxY - minY);

    let out = '';
    if (bgMode === 'white') {
      out += `<rect x="${minX.toFixed(1)}" y="${minY.toFixed(1)}" width="${vbW.toFixed(1)}" height="${vbH.toFixed(1)}" fill="#FFFFFF"/>`;
    }

    // Bonds
    for (const b of scene.bonds || []) {
      const u = aMap.get(b.a1), v = aMap.get(b.a2);
      if (!u || !v) continue;
      const dx = v.x - u.x, dy = v.y - u.y, d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;

      if (b.stereo === 'wedge') {
        const w = 4.6;
        out += `<polygon points="${u.x.toFixed(1)},${u.y.toFixed(1)} ${(v.x + nx * w).toFixed(1)},${(v.y + ny * w).toFixed(1)} ${(v.x - nx * w).toFixed(1)},${(v.y - ny * w).toFixed(1)}" fill="#20212B"/>`;
      } else if (b.stereo === 'hash') {
        const steps = 6;
        for (let s = 1; s <= steps; s++) {
          const t = s / (steps + 0.5);
          const hw = 4.4 * t;
          const cx = u.x + dx * t, cy = u.y + dy * t;
          out += `<line x1="${(cx + nx * hw).toFixed(1)}" y1="${(cy + ny * hw).toFixed(1)}" x2="${(cx - nx * hw).toFixed(1)}" y2="${(cy - ny * hw).toFixed(1)}" stroke="#20212B" stroke-width="1.8" stroke-linecap="round"/>`;
        }
      } else if (b.order === 2 || b.order === 4) {
        const off = 3.2;
        const dash = b.order === 4 ? ' stroke-dasharray="4.5 3.5"' : '';
        out += `<line x1="${(u.x + nx * off).toFixed(1)}" y1="${(u.y + ny * off).toFixed(1)}" x2="${(v.x + nx * off).toFixed(1)}" y2="${(v.y + ny * off).toFixed(1)}" stroke="#20212B" stroke-width="2.1" stroke-linecap="round"/>`;
        out += `<line x1="${(u.x - nx * off).toFixed(1)}" y1="${(u.y - ny * off).toFixed(1)}" x2="${(v.x - nx * off).toFixed(1)}" y2="${(v.y - ny * off).toFixed(1)}" stroke="${b.order === 4 ? '#6756D9' : '#20212B'}" stroke-width="1.9"${dash} stroke-linecap="round"/>`;
      } else if (b.order === 3) {
        [-4.2, 0, 4.2].forEach((off) => {
          out += `<line x1="${(u.x + nx * off).toFixed(1)}" y1="${(u.y + ny * off).toFixed(1)}" x2="${(v.x + nx * off).toFixed(1)}" y2="${(v.y + ny * off).toFixed(1)}" stroke="#20212B" stroke-width="1.9" stroke-linecap="round"/>`;
        });
      } else {
        out += `<line x1="${u.x.toFixed(1)}" y1="${u.y.toFixed(1)}" x2="${v.x.toFixed(1)}" y2="${v.y.toFixed(1)}" stroke="#20212B" stroke-width="2.1" stroke-linecap="round"/>`;
      }
    }

    // Atom Labels (preserve heteroatoms, terminal carbons if toggled, formal charges & isotopes!)
    for (const a of scene.atoms) {
      const deg = (adj.get(a.id) || []).length;
      const hasSpecial = (a.charge && a.charge !== 0) || (a.isotope && a.isotope > 0);
      const shouldDraw = showAllLabels || a.el !== 'C' || deg === 0 || hasSpecial;
      if (!shouldDraw) continue;

      const elInfo = OC.Elements.getElement(a.el);
      const col = elInfo?.color || '#20212B';
      const impH = OC.MolGraph.getImplicitHydrogens(a, adj);
      const isoPrefix = a.isotope > 0 ? String(a.isotope) : '';
      const hSuffix = impH > 0 ? (impH === 1 ? 'H' : `H${impH}`) : '';
      const chgStr = a.charge > 0 ? (a.charge === 1 ? '+' : `${a.charge}+`) : a.charge < 0 ? (a.charge === -1 ? '−' : `${Math.abs(a.charge)}−`) : '';
      const fullTxt = `${isoPrefix}${a.el}${hSuffix}${chgStr}`;
      const boxW = Math.max(20, fullTxt.length * 8.4 + 8);

      if (bgMode === 'white') {
        out += `<rect x="${(a.x - boxW / 2).toFixed(1)}" y="${(a.y - 10).toFixed(1)}" width="${boxW.toFixed(1)}" height="20" rx="5" fill="#FFFFFF"/>`;
      } else {
        out += `<rect x="${(a.x - boxW / 2).toFixed(1)}" y="${(a.y - 10).toFixed(1)}" width="${boxW.toFixed(1)}" height="20" rx="5" fill="#FFFFFF" fill-opacity="0.88"/>`;
      }

      let tspan = '';
      if (isoPrefix) tspan += `<tspan baseline-shift="super" font-size="9">${escXml(isoPrefix)}</tspan>`;
      tspan += escXml(a.el);
      if (impH === 1) tspan += 'H';
      else if (impH > 1) tspan += `H<tspan baseline-shift="sub" font-size="9.5">${impH}</tspan>`;
      if (chgStr) tspan += `<tspan baseline-shift="super" font-size="9.5" fill="#6756D9">${escXml(chgStr)}</tspan>`;

      out += `<text x="${a.x.toFixed(1)}" y="${(a.y + 4.8).toFixed(1)}" text-anchor="middle" font-family="Inter, Plus Jakarta Sans, sans-serif" font-size="14" font-weight="700" fill="${col}">${tspan}</text>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}" width="${width}" height="${height}">${out}</svg>`;
  }

  /**
   * Interactive 2D viewport controller (Zoom, Pan via mouse/touch, Fit, Reset, Labels & Background Toggle).
   */
  class Viewer2D {
    constructor(stageEl) {
      this.stage = stageEl;
      this.scene = null;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.showAllLabels = false;
      this.bgMode = 'white'; // 'white' | 'transparent'
      this.dragging = false;
      this.lastX = 0;
      this.lastY = 0;
      this.bindEvents();
    }

    bindEvents() {
      if (!this.stage) return;
      this.stage.addEventListener('pointerdown', (e) => {
        if (!this.scene) return;
        this.dragging = true;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.stage.setPointerCapture?.(e.pointerId);
        this.stage.style.cursor = 'grabbing';
      });
      this.stage.addEventListener('pointermove', (e) => {
        if (!this.dragging) return;
        this.panX += e.clientX - this.lastX;
        this.panY += e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.applyTransform();
      });
      const stop = () => {
        this.dragging = false;
        this.stage.style.cursor = 'grab';
      };
      this.stage.addEventListener('pointerup', stop);
      this.stage.addEventListener('pointercancel', stop);
      this.stage.addEventListener('wheel', (e) => {
        if (!this.scene) return;
        e.preventDefault();
        this.zoom = Math.max(0.35, Math.min(4, this.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
        this.applyTransform();
      }, { passive: false });
    }

    setScene(scene) {
      this.scene = scene;
      this.resetView();
      this.render();
    }

    setOptions({ showAllLabels, bgMode }) {
      if (typeof showAllLabels === 'boolean') this.showAllLabels = showAllLabels;
      if (bgMode) this.bgMode = bgMode;
      this.render();
    }

    zoomBy(factor) {
      this.zoom = Math.max(0.35, Math.min(4, this.zoom * factor));
      this.applyTransform();
    }

    resetView() {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.applyTransform();
    }

    applyTransform() {
      const inner = this.stage?.querySelector('.n2s-2d-inner');
      if (inner) {
        inner.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${this.zoom})`;
      }
    }

    render() {
      if (!this.stage || !this.scene) return;
      this.stage.classList.toggle('is-checker', this.bgMode === 'transparent');
      const svg = buildSvgString(this.scene, {
        showAllLabels: this.showAllLabels,
        bgMode: this.bgMode,
        width: 720,
        height: 440,
      });
      this.stage.innerHTML = `<div class="n2s-2d-inner">${svg}</div>`;
      this.applyTransform();
    }
  }

  N2S.Renderer2D = {
    buildSvgString,
    Viewer2D,
  };
})(typeof window !== 'undefined' ? window : globalThis);

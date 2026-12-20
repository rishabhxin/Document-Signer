(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OC = root.OpenChem;

  // Standard CPK Atom Visual Properties (Colour + Highlight + van der Waals radius in Å)
  const CPK = {
    H: { fill: '#D9DCE5', hi: '#FFFFFF', vdw: 1.20 },
    C: { fill: '#333645', hi: '#7B8199', vdw: 1.70 },
    N: { fill: '#3B6EE8', hi: '#8FB2FF', vdw: 1.55 },
    O: { fill: '#DC3B44', hi: '#FA9CA2', vdw: 1.52 },
    F: { fill: '#22A861', hi: '#8AE3B2', vdw: 1.47 },
    Cl: { fill: '#1E9E56', hi: '#7CE0A6', vdw: 1.75 },
    Br: { fill: '#A8382B', hi: '#E68E83', vdw: 1.85 },
    I: { fill: '#7B2CBF', hi: '#C38CF2', vdw: 1.98 },
    S: { fill: '#D9A404', hi: '#FCE181', vdw: 1.80 },
    P: { fill: '#E86F1F', hi: '#FAB889', vdw: 1.80 },
    B: { fill: '#E3809E', hi: '#F9C4D4', vdw: 1.92 },
    Si: { fill: '#C29B6B', hi: '#EAD1B1', vdw: 2.10 },
    DEFAULT: { fill: '#6756D9', hi: '#B4AAFA', vdw: 1.65 },
  };

  /**
   * Generate an approximate 3D conformer from a validated 2D OpenChem scene
   * when PubChem 3D coordinates are unavailable (e.g., OPSIN-only or local SMILES).
   * Preserves wedge/hash z-bias and applies lightweight spring-repulsion relaxation.
   */
  function generateApproximate3D(scene) {
    if (!scene?.atoms?.length) return null;
    const idToIdx = new Map();
    const cx = scene.atoms.reduce((s, a) => s + a.x, 0) / scene.atoms.length;
    const cy = scene.atoms.reduce((s, a) => s + a.y, 0) / scene.atoms.length;
    const scaleA = 1.50 / (OC.MolGraph.BOND_LEN || 48); // ~1.50 Å per bond

    const atoms = scene.atoms.map((a, i) => {
      idToIdx.set(a.id, i);
      return {
        el: a.el,
        x: (a.x - cx) * scaleA,
        y: -(a.y - cy) * scaleA,
        z: ((i % 3) - 1) * 0.14,
      };
    });

    const bonds = [];
    for (const b of scene.bonds || []) {
      const i1 = idToIdx.get(b.a1), i2 = idToIdx.get(b.a2);
      if (i1 === undefined || i2 === undefined) continue;
      bonds.push({ a1: i1, a2: i2, order: b.order || 1 });
      // Respect wedge/hash stereo direction along Z axis
      if (b.stereo === 'wedge') atoms[i2].z += 0.65;
      else if (b.stereo === 'hash') atoms[i2].z -= 0.65;
    }

    // Light distance-geometry relaxation (40 iterations) to maintain plausible ~1.48 Å bond lengths & non-bonded separation
    for (let iter = 0; iter < 40; iter++) {
      for (const b of bonds) {
        const u = atoms[b.a1], v = atoms[b.a2];
        const target = b.order === 3 ? 1.22 : b.order === 2 ? 1.36 : 1.50;
        const dx = v.x - u.x, dy = v.y - u.y, dz = v.z - u.z;
        const d = Math.hypot(dx, dy, dz) || 0.001;
        const diff = (d - target) * 0.16;
        const ux = dx / d, uy = dy / d, uz = dz / d;
        u.x += ux * diff; u.y += uy * diff; u.z += uz * diff;
        v.x -= ux * diff; v.y -= uy * diff; v.z -= uz * diff;
      }
      for (let i = 0; i < atoms.length; i++) {
        for (let j = i + 1; j < atoms.length; j++) {
          const u = atoms[i], v = atoms[j];
          const dx = v.x - u.x, dy = v.y - u.y, dz = v.z - u.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 2.2 && d2 > 0.0001) {
            const d = Math.sqrt(d2);
            const push = (1.5 - d) * 0.03;
            if (push > 0) {
              u.x -= (dx / d) * push; u.y -= (dy / d) * push; u.z -= (dz / d) * push;
              v.x += (dx / d) * push; v.y += (dy / d) * push; v.z += (dz / d) * push;
            }
          }
        }
      }
    }

    return { atoms, bonds, source: 'Approximate local 3D model (not energy-minimised)' };
  }

  /**
   * Resolve best available 3D conformer: PubChem MMFF94 3D SDF first, then local approximation.
   */
  async function loadConformerForRecord(record) {
    if (record.conformer3D) return record.conformer3D;

    if (record.pubchemCid) {
      const sdf3d = await N2S.PubChemService.fetch3DSdf(record.pubchemCid);
      if (sdf3d) {
        const parsed = N2S.StructureParser.parse3DMolBlock(sdf3d);
        if (parsed && parsed.atoms.length > 0) {
          record.conformer3D = {
            ...parsed,
            source: 'PubChem 3D Conformer (MMFF94 computed model — not experimental crystal geometry)',
          };
          return record.conformer3D;
        }
      }
    }

    const approx = generateApproximate3D(record.scene);
    if (approx) {
      record.conformer3D = approx;
      return approx;
    }
    return null;
  }

  class Viewer3D {
    constructor(canvasEl) {
      this.canvas = canvasEl;
      this.data = null;
      this.rotX = 0.32;
      this.rotY = 0.45;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.style = 'ball-stick'; // 'ball-stick' | 'space-fill'
      this.showBonds = true;
      this.mode = null; // 'rotate' | 'pan'
      this.lx = 0;
      this.ly = 0;
      this.bindEvents();
    }

    bindEvents() {
      if (!this.canvas) return;
      this.canvas.addEventListener('pointerdown', (e) => {
        if (!this.data) return;
        this.mode = e.shiftKey || e.button === 2 ? 'pan' : 'rotate';
        this.lx = e.clientX;
        this.ly = e.clientY;
        this.canvas.setPointerCapture?.(e.pointerId);
        this.canvas.style.cursor = 'grabbing';
      });
      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.mode) return;
        const dx = e.clientX - this.lx;
        const dy = e.clientY - this.ly;
        this.lx = e.clientX;
        this.ly = e.clientY;
        if (this.mode === 'pan') {
          this.panX += dx;
          this.panY += dy;
        } else {
          this.rotY += dx * 0.011;
          this.rotX += dy * 0.011;
        }
        this.render();
      });
      const stop = () => {
        this.mode = null;
        this.canvas.style.cursor = 'grab';
      };
      this.canvas.addEventListener('pointerup', stop);
      this.canvas.addEventListener('pointercancel', stop);
      this.canvas.addEventListener('wheel', (e) => {
        if (!this.data) return;
        e.preventDefault();
        this.zoom = Math.max(0.35, Math.min(3.5, this.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
        this.render();
      }, { passive: false });
    }

    setData(conformer) {
      if (!conformer?.atoms?.length) {
        this.data = null;
        return;
      }
      // Center coordinates around centroid & compute bounding radius
      const cx = conformer.atoms.reduce((s, a) => s + a.x, 0) / conformer.atoms.length;
      const cy = conformer.atoms.reduce((s, a) => s + a.y, 0) / conformer.atoms.length;
      const cz = conformer.atoms.reduce((s, a) => s + a.z, 0) / conformer.atoms.length;
      const centered = conformer.atoms.map((a) => ({ el: a.el, x: a.x - cx, y: a.y - cy, z: a.z - cz }));
      const maxR = Math.max(1.5, ...centered.map((a) => Math.hypot(a.x, a.y, a.z)));
      this.data = { atoms: centered, bonds: conformer.bonds || [], maxR };
      this.resetCamera();
    }

    resetCamera() {
      this.rotX = 0.32;
      this.rotY = 0.45;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.render();
    }

    setStyle(style) {
      this.style = style;
      this.render();
    }

    setShowBonds(flag) {
      this.showBonds = Boolean(flag);
      this.render();
    }

    zoomBy(f) {
      this.zoom = Math.max(0.35, Math.min(3.5, this.zoom * f));
      this.render();
    }

    render() {
      const cvs = this.canvas;
      if (!cvs || !this.data) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = cvs.getBoundingClientRect();
      const W = Math.max(260, rect.width || 640);
      const H = Math.max(240, rect.height || 420);
      if (cvs.width !== Math.round(W * dpr) || cvs.height !== Math.round(H * dpr)) {
        cvs.width = Math.round(W * dpr);
        cvs.height = Math.round(H * dpr);
      }

      const ctx = cvs.getContext('2d');
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.fillStyle = '#F8F9FC';
      ctx.fillRect(0, 0, W, H);

      const baseScale = (Math.min(W, H) * 0.36 / this.data.maxR) * this.zoom;
      const cx = W / 2 + this.panX;
      const cy = H / 2 + this.panY;
      const cosY = Math.cos(this.rotY), sinY = Math.sin(this.rotY);
      const cosX = Math.cos(this.rotX), sinX = Math.sin(this.rotX);

      const proj = this.data.atoms.map((a) => {
        const x1 = a.x * cosY + a.z * sinY;
        const z1 = -a.x * sinY + a.z * cosY;
        const y2 = a.y * cosX - z1 * sinX;
        const z2 = a.y * sinX + z1 * cosX;
        const persp = 1 / (1 - z2 * 0.045);
        return { el: a.el, sx: cx + x1 * baseScale * persp, sy: cy - y2 * baseScale * persp, z: z2, persp };
      });

      const queue = [];
      if (this.showBonds && this.style !== 'space-fill') {
        for (const b of this.data.bonds) {
          const a = proj[b.a1], c = proj[b.a2];
          if (!a || !c) continue;
          queue.push({ type: 'bond', z: (a.z + c.z) / 2 - 0.05, a, b: c, ord: b.order });
        }
      }
      proj.forEach((p) => queue.push({ type: 'atom', z: p.z, p }));
      queue.sort((u, v) => u.z - v.z);

      for (const item of queue) {
        if (item.type === 'bond') {
          const { a, b, ord } = item;
          const dx = b.sx - a.sx, dy = b.sy - a.sy, d = Math.hypot(dx, dy) || 1;
          const nx = -dy / d, ny = dx / d;
          ctx.strokeStyle = '#6B7280';
          ctx.lineCap = 'round';
          if (ord === 2 || ord === 4) {
            ctx.lineWidth = Math.max(2, baseScale * 0.08);
            const off = Math.max(2.5, baseScale * 0.085);
            [-off, off].forEach((o) => {
              ctx.beginPath();
              ctx.moveTo(a.sx + nx * o, a.sy + ny * o);
              ctx.lineTo(b.sx + nx * o, b.sy + ny * o);
              ctx.stroke();
            });
          } else if (ord === 3) {
            ctx.lineWidth = Math.max(1.8, baseScale * 0.065);
            const off = Math.max(3.5, baseScale * 0.11);
            [-off, 0, off].forEach((o) => {
              ctx.beginPath();
              ctx.moveTo(a.sx + nx * o, a.sy + ny * o);
              ctx.lineTo(b.sx + nx * o, b.sy + ny * o);
              ctx.stroke();
            });
          } else {
            ctx.lineWidth = Math.max(2.8, baseScale * 0.12);
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        } else {
          const { p } = item;
          const st = CPK[p.el] || CPK.DEFAULT;
          const r = (this.style === 'space-fill' ? st.vdw * 0.82 : st.vdw * 0.28) * baseScale * p.persp;
          const clampedR = Math.max(4, r);
          const g = ctx.createRadialGradient(p.sx - clampedR * 0.32, p.sy - clampedR * 0.32, clampedR * 0.1, p.sx, p.sy, clampedR);
          g.addColorStop(0, st.hi);
          g.addColorStop(1, st.fill);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, clampedR, 0, Math.PI * 2);
          ctx.fill();
          if (this.style === 'ball-stick' && clampedR >= 9) {
            ctx.fillStyle = p.el === 'H' ? '#20212B' : '#FFFFFF';
            ctx.font = `700 ${Math.max(8, Math.round(clampedR * 0.72))}px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.el, p.sx, p.sy + 0.5);
          }
        }
      }
      ctx.restore();
    }
  }

  N2S.Renderer3D = {
    generateApproximate3D,
    loadConformerForRecord,
    Viewer3D,
  };
})(typeof window !== 'undefined' ? window : globalThis);

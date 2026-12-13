(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});

  class ChemCanvas {
    constructor(svgEl, opts = {}) {
      this.svg = svgEl;
      this.onChange = opts.onChange || (() => {});
      this.onSelectChange = opts.onSelectChange || (() => {});
      this.onZoomChange = opts.onZoomChange || (() => {});

      this.scene = NS.MolGraph.createEmptyScene();
      this.style = NS.Storage.getPrefs();
      this.tool = 'bond-single'; // select | pan | erase | bond-* | atom | charge-plus | charge-minus | ring-* | arrow-* | bracket | fg
      this.activeElement = 'C';
      this.activeFg = null;

      this.selectedAtoms = new Set();
      this.selectedBonds = new Set();
      this.selectedArrows = new Set();

      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;

      this.history = [];
      this.future = [];
      this.clipboard = null;

      this.dragState = null; // { mode, startWorld, origCoords, fromAtomId, previewEnd, marquee }
      this.spaceHeld = false;
      this.touchPointers = new Map();
      this.lastPinchDist = null;

      this.bindEvents();
      this.render();
    }

    setScene(scene, { resetHistory = true } = {}) {
      this.scene = NS.MolGraph.cloneScene(scene || NS.MolGraph.createEmptyScene());
      this.selectedAtoms.clear();
      this.selectedBonds.clear();
      this.selectedArrows.clear();
      if (resetHistory) {
        this.history = [NS.MolGraph.cloneScene(this.scene)];
        this.future = [];
      }
      this.render();
      this.onSelectChange(this.getSelectionInfo());
    }

    getScene() {
      return this.scene;
    }

    setStyle(patch) {
      this.style = { ...this.style, ...patch };
      this.render();
    }

    setTool(tool, extra = {}) {
      this.tool = tool;
      if (extra.element) this.activeElement = extra.element;
      if (extra.fg) this.activeFg = extra.fg;
      this.svg.style.cursor = tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : 'crosshair';
    }

    pushHistory() {
      this.history.push(NS.MolGraph.cloneScene(this.scene));
      if (this.history.length > 50) this.history.shift();
      this.future = [];
      this.onChange(this.scene);
    }

    undo() {
      if (this.history.length <= 1) return false;
      const cur = this.history.pop();
      this.future.push(cur);
      this.scene = NS.MolGraph.cloneScene(this.history[this.history.length - 1]);
      this.selectedAtoms.clear();
      this.selectedBonds.clear();
      this.selectedArrows.clear();
      this.render();
      this.onChange(this.scene);
      this.onSelectChange(this.getSelectionInfo());
      return true;
    }

    redo() {
      if (!this.future.length) return false;
      const next = this.future.pop();
      this.history.push(NS.MolGraph.cloneScene(next));
      this.scene = NS.MolGraph.cloneScene(next);
      this.render();
      this.onChange(this.scene);
      this.onSelectChange(this.getSelectionInfo());
      return true;
    }

    setZoom(nextZoom) {
      this.zoom = Math.max(0.35, Math.min(2.8, Number(nextZoom) || 1));
      this.render();
      this.onZoomChange(Math.round(this.zoom * 100));
    }

    resetView() {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.render();
      this.onZoomChange(100);
    }

    clientToWorld(clientX, clientY) {
      const rect = this.svg.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        x: (sx - this.panX) / this.zoom,
        y: (sy - this.panY) / this.zoom,
      };
    }

    findAtomAt(x, y, radius = 16) {
      let best = null;
      let bestD = radius;
      for (const a of this.scene.atoms) {
        const d = Math.hypot(a.x - x, a.y - y);
        if (d < bestD) { bestD = d; best = a; }
      }
      return best;
    }

    findBondAt(x, y, tol = 10) {
      const aMap = new Map(this.scene.atoms.map((a) => [a.id, a]));
      for (const b of this.scene.bonds) {
        const u = aMap.get(b.a1), v = aMap.get(b.a2);
        if (!u || !v) continue;
        const dx = v.x - u.x, dy = v.y - u.y;
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0.15, Math.min(0.85, ((x - u.x) * dx + (y - u.y) * dy) / l2));
        const px = u.x + t * dx, py = u.y + t * dy;
        if (Math.hypot(x - px, y - py) <= tol) return b;
      }
      return null;
    }

    findArrowAt(x, y, tol = 14) {
      for (const arr of this.scene.arrows || []) {
        const dx = arr.x2 - arr.x1, dy = arr.y2 - arr.y1;
        const l2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - arr.x1) * dx + (y - arr.y1) * dy) / l2));
        const px = arr.x1 + t * dx, py = arr.y1 + t * dy;
        if (Math.hypot(x - px, y - py) <= tol) return arr;
      }
      return null;
    }

    getSelectionInfo() {
      const selAtoms = this.scene.atoms.filter((a) => this.selectedAtoms.has(a.id));
      const selBonds = this.scene.bonds.filter((b) => this.selectedBonds.has(b.id));
      const selArrows = (this.scene.arrows || []).filter((ar) => this.selectedArrows.has(ar.id));
      return { atoms: selAtoms, bonds: selBonds, arrows: selArrows };
    }

    /* ---------- Editing Commands ---------- */
    deleteSelection() {
      if (!this.selectedAtoms.size && !this.selectedBonds.size && !this.selectedArrows.size) return;
      this.scene.atoms = this.scene.atoms.filter((a) => !this.selectedAtoms.has(a.id));
      this.scene.bonds = this.scene.bonds.filter(
        (b) => !this.selectedBonds.has(b.id) && !this.selectedAtoms.has(b.a1) && !this.selectedAtoms.has(b.a2)
      );
      this.scene.arrows = (this.scene.arrows || []).filter((ar) => !this.selectedArrows.has(ar.id));
      this.selectedAtoms.clear();
      this.selectedBonds.clear();
      this.selectedArrows.clear();
      this.pushHistory();
      this.render();
      this.onSelectChange(this.getSelectionInfo());
    }

    copySelection() {
      const atomSet = this.selectedAtoms.size ? this.selectedAtoms : new Set(this.scene.atoms.map((a) => a.id));
      const atoms = this.scene.atoms.filter((a) => atomSet.has(a.id));
      const bonds = this.scene.bonds.filter((b) => atomSet.has(b.a1) && atomSet.has(b.a2));
      if (!atoms.length) return false;
      this.clipboard = JSON.parse(JSON.stringify({ atoms, bonds }));
      return true;
    }

    pasteClipboard(offset = 36) {
      if (!this.clipboard || !this.clipboard.atoms.length) return false;
      const idMap = new Map();
      this.selectedAtoms.clear();
      this.selectedBonds.clear();
      for (const a of this.clipboard.atoms) {
        const na = { ...a, id: NS.MolGraph.uid('a'), x: a.x + offset, y: a.y + offset };
        idMap.set(a.id, na.id);
        this.scene.atoms.push(na);
        this.selectedAtoms.add(na.id);
      }
      for (const b of this.clipboard.bonds) {
        const a1 = idMap.get(b.a1), a2 = idMap.get(b.a2);
        if (a1 && a2) {
          const nb = { ...b, id: NS.MolGraph.uid('b'), a1, a2 };
          this.scene.bonds.push(nb);
          this.selectedBonds.add(nb.id);
        }
      }
      this.pushHistory();
      this.render();
      this.onSelectChange(this.getSelectionInfo());
      return true;
    }

    rotateSelection(deg = 30) {
      const ids = this.selectedAtoms.size ? this.selectedAtoms : new Set(this.scene.atoms.map((a) => a.id));
      const targets = this.scene.atoms.filter((a) => ids.has(a.id));
      if (targets.length < 2) return;
      const cx = targets.reduce((s, a) => s + a.x, 0) / targets.length;
      const cy = targets.reduce((s, a) => s + a.y, 0) / targets.length;
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad), sin = Math.sin(rad);
      for (const a of targets) {
        const dx = a.x - cx, dy = a.y - cy;
        a.x = Math.round((cx + dx * cos - dy * sin) * 10) / 10;
        a.y = Math.round((cy + dx * sin + dy * cos) * 10) / 10;
      }
      this.pushHistory();
      this.render();
    }

    cleanCurrentStructure() {
      this.scene = NS.MolGraph.cleanStructure(this.scene);
      this.pushHistory();
      this.render();
    }

    insertFragment(frag, { attachToAtom = null, x = 360, y = 240 } = {}) {
      if (!frag || !frag.atoms || !frag.atoms.length) return;
      const idMap = new Map();
      const xs = frag.atoms.map((a) => a.x);
      const ys = frag.atoms.map((a) => a.y);
      const fcx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const fcy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const dx = attachToAtom ? attachToAtom.x + NS.MolGraph.BOND_LEN - frag.atoms[0].x : x - fcx;
      const dy = attachToAtom ? attachToAtom.y - frag.atoms[0].y : y - fcy;

      let firstNewId = null;
      this.selectedAtoms.clear();
      for (const a of frag.atoms) {
        const na = { ...a, id: NS.MolGraph.uid('a'), x: Math.round((a.x + dx) * 10) / 10, y: Math.round((a.y + dy) * 10) / 10 };
        if (!firstNewId) firstNewId = na.id;
        idMap.set(a.id, na.id);
        this.scene.atoms.push(na);
        this.selectedAtoms.add(na.id);
      }
      for (const b of frag.bonds || []) {
        const a1 = idMap.get(b.a1), a2 = idMap.get(b.a2);
        if (a1 && a2) this.scene.bonds.push({ ...b, id: NS.MolGraph.uid('b'), a1, a2 });
      }
      if (attachToAtom && firstNewId) {
        this.scene.bonds.push({ id: NS.MolGraph.uid('b'), a1: attachToAtom.id, a2: firstNewId, order: 1, stereo: 'none' });
      }
      if (frag.arrows?.length) {
        for (const ar of frag.arrows) this.scene.arrows.push({ ...ar, id: NS.MolGraph.uid('arr') });
      }
      if (frag.brackets?.length) {
        for (const bk of frag.brackets) this.scene.brackets.push({ ...bk, id: NS.MolGraph.uid('brk') });
      }
      this.pushHistory();
      this.render();
      this.onSelectChange(this.getSelectionInfo());
    }

    /**
     * Place or fuse a regular n-membered ring onto an existing bond, atom, or blank canvas.
     */
    placeRing(sides, aromatic, worldPt) {
      const hitBond = this.findBondAt(worldPt.x, worldPt.y, 12);
      const hitAtom = this.findAtomAt(worldPt.x, worldPt.y, 16);
      const BL = this.style.bondLength || NS.MolGraph.BOND_LEN;

      if (hitBond) {
        // Fuse ring seamlessly along existing bond!
        const aMap = new Map(this.scene.atoms.map((a) => [a.id, a]));
        const u = aMap.get(hitBond.a1), v = aMap.get(hitBond.a2);
        const mx = (u.x + v.x) / 2, my = (u.y + v.y) / 2;
        const dx = v.x - u.x, dy = v.y - u.y;
        const d = Math.hypot(dx, dy) || BL;
        // Pick outward normal away from center of existing connected component
        const nx = -dy / d, ny = dx / d;
        const apothem = (d / 2) / Math.tan(Math.PI / sides);
        const cx = mx + nx * apothem;
        const cy = my + ny * apothem;
        const r = (d / 2) / Math.sin(Math.PI / sides);
        const startAng = Math.atan2(v.y - cy, v.x - cx);

        const ringIds = [u.id, v.id];
        for (let k = 1; k < sides - 1; k++) {
          const ang = startAng + (k * 2 * Math.PI) / sides;
          const na = {
            id: NS.MolGraph.uid('a'),
            el: 'C',
            x: Math.round((cx + r * Math.cos(ang)) * 10) / 10,
            y: Math.round((cy + r * Math.sin(ang)) * 10) / 10,
            charge: 0, isotope: 0, radical: 0, lonePairs: 0, atomMap: 0,
          };
          this.scene.atoms.push(na);
          ringIds.push(na.id);
        }
        for (let i = 1; i < ringIds.length; i++) {
          const a1 = ringIds[i];
          const a2 = ringIds[(i + 1) % ringIds.length];
          const ord = aromatic ? (i % 2 === 1 ? 2 : 1) : 1;
          this.scene.bonds.push({ id: NS.MolGraph.uid('b'), a1, a2, order: ord, stereo: 'none' });
        }
        this.pushHistory();
        this.render();
        return;
      }

      if (hitAtom) {
        const ring = NS.MolGraph.buildRingGeometry(sides, { cx: hitAtom.x + BL * 1.4, cy: hitAtom.y, bondLen: BL, aromatic });
        this.insertFragment(ring, { attachToAtom: hitAtom });
        return;
      }

      const ring = NS.MolGraph.buildRingGeometry(sides, { cx: worldPt.x, cy: worldPt.y, bondLen: BL, aromatic });
      this.insertFragment(ring, { x: worldPt.x, y: worldPt.y });
    }

    bondToolSpec() {
      const map = {
        'bond-single': { order: 1, stereo: 'none' },
        'bond-double': { order: 2, stereo: 'none' },
        'bond-triple': { order: 3, stereo: 'none' },
        'bond-aromatic': { order: 4, stereo: 'none' },
        'bond-wedge': { order: 1, stereo: 'wedge' },
        'bond-hash': { order: 1, stereo: 'hash' },
        'bond-dashed': { order: 1, stereo: 'dashed' },
        'bond-dative': { order: 1, stereo: 'dative' },
      };
      return map[this.tool] || null;
    }

    /* ---------- Pointer & Touch Events ---------- */
    bindEvents() {
      const svg = this.svg;

      svg.addEventListener('pointerdown', (e) => {
        if (e.button === 2) return;
        svg.setPointerCapture?.(e.pointerId);
        this.touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        // Two-finger touch pinch-to-zoom & pan
        if (this.touchPointers.size === 2) {
          const pts = Array.from(this.touchPointers.values());
          this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          this.dragState = null;
          return;
        }

        const pt = this.clientToWorld(e.clientX, e.clientY);

        // Pan mode (or Space+drag / middle mouse)
        if (this.tool === 'pan' || this.spaceHeld || e.button === 1) {
          this.dragState = { mode: 'pan', startX: e.clientX, startY: e.clientY, origPanX: this.panX, origPanY: this.panY };
          svg.style.cursor = 'grabbing';
          return;
        }

        const hitAtom = this.findAtomAt(pt.x, pt.y);
        const hitBond = hitAtom ? null : this.findBondAt(pt.x, pt.y);
        const hitArrow = (!hitAtom && !hitBond) ? this.findArrowAt(pt.x, pt.y) : null;

        // Erase tool
        if (this.tool === 'erase') {
          if (hitAtom) {
            this.scene.atoms = this.scene.atoms.filter((a) => a.id !== hitAtom.id);
            this.scene.bonds = this.scene.bonds.filter((b) => b.a1 !== hitAtom.id && b.a2 !== hitAtom.id);
            this.pushHistory();
            this.render();
          } else if (hitBond) {
            this.scene.bonds = this.scene.bonds.filter((b) => b.id !== hitBond.id);
            this.pushHistory();
            this.render();
          } else if (hitArrow) {
            this.scene.arrows = this.scene.arrows.filter((ar) => ar.id !== hitArrow.id);
            this.pushHistory();
            this.render();
          }
          return;
        }

        // Formal Charge Tools
        if (this.tool === 'charge-plus' || this.tool === 'charge-minus') {
          if (hitAtom) {
            hitAtom.charge = Math.max(-4, Math.min(4, (Number(hitAtom.charge) || 0) + (this.tool === 'charge-plus' ? 1 : -1)));
            this.pushHistory();
            this.render();
            this.onSelectChange(this.getSelectionInfo());
          }
          return;
        }

        // Atom Element Tool
        if (this.tool === 'atom') {
          if (hitAtom) {
            hitAtom.el = this.activeElement;
            this.selectedAtoms = new Set([hitAtom.id]);
            this.selectedBonds.clear();
            this.selectedArrows.clear();
            this.pushHistory();
            this.render();
            this.onSelectChange(this.getSelectionInfo());
          } else {
            const na = { id: NS.MolGraph.uid('a'), el: this.activeElement, x: Math.round(pt.x), y: Math.round(pt.y), charge: 0, isotope: 0, radical: 0, lonePairs: 0, atomMap: 0 };
            this.scene.atoms.push(na);
            this.selectedAtoms = new Set([na.id]);
            this.pushHistory();
            this.render();
            this.onSelectChange(this.getSelectionInfo());
          }
          return;
        }

        // Ring Tools (3..8, benzene, cyclohexane)
        if (this.tool.startsWith('ring-')) {
          const spec = this.tool.slice(5);
          if (spec === 'benzene') this.placeRing(6, true, pt);
          else if (spec === 'cyclohexane') this.placeRing(6, false, pt);
          else this.placeRing(parseInt(spec, 10) || 6, false, pt);
          return;
        }

        // Functional Group insertion
        if (this.tool === 'fg' && this.activeFg) {
          const parsed = NS.Formats.parseSmiles(this.activeFg.smiles);
          this.insertFragment(parsed, { attachToAtom: hitAtom, x: pt.x, y: pt.y });
          return;
        }

        // Reaction Arrow drawing
        if (this.tool.startsWith('arrow-')) {
          const kind = this.tool.slice(6);
          this.dragState = { mode: 'draw-arrow', kind, x1: pt.x, y1: pt.y, x2: pt.x + 96, y2: pt.y };
          return;
        }

        // Polymer Bracket tool
        if (this.tool === 'bracket') {
          const bk = { id: NS.MolGraph.uid('brk'), x: pt.x - 45, y: pt.y - 40, w: 90, h: 80, repeatLabel: 'n' };
          this.scene.brackets = this.scene.brackets || [];
          this.scene.brackets.push(bk);
          this.pushHistory();
          this.render();
          return;
        }

        // Bond Drawing Tools
        const bSpec = this.bondToolSpec();
        if (bSpec) {
          if (hitBond) {
            // Clicking an existing bond applies the selected bond type (or cycles 1->2->3->1 if single tool)
            if (this.tool === 'bond-single' && hitBond.stereo === 'none') {
              hitBond.order = hitBond.order === 1 ? 2 : hitBond.order === 2 ? 3 : 1;
            } else {
              hitBond.order = bSpec.order;
              hitBond.stereo = bSpec.stereo;
            }
            this.selectedBonds = new Set([hitBond.id]);
            this.selectedAtoms.clear();
            this.selectedArrows.clear();
            this.pushHistory();
            this.render();
            this.onSelectChange(this.getSelectionInfo());
            return;
          }
          let startAtom = hitAtom;
          let createdStart = false;
          if (!startAtom) {
            startAtom = { id: NS.MolGraph.uid('a'), el: 'C', x: Math.round(pt.x), y: Math.round(pt.y), charge: 0, isotope: 0, radical: 0, lonePairs: 0, atomMap: 0 };
            this.scene.atoms.push(startAtom);
            createdStart = true;
          }
          this.dragState = {
            mode: 'draw-bond',
            fromAtom: startAtom,
            createdStart,
            bSpec,
            endX: startAtom.x,
            endY: startAtom.y,
            moved: false,
          };
          this.render();
          return;
        }

        // Select / Move / Marquee
        if (this.tool === 'select') {
          if (hitAtom) {
            if (!e.shiftKey && !this.selectedAtoms.has(hitAtom.id)) {
              this.selectedAtoms = new Set([hitAtom.id]);
              this.selectedBonds.clear();
              this.selectedArrows.clear();
            } else {
              this.selectedAtoms.add(hitAtom.id);
            }
            // Double-click selects entire connected molecule!
            if (e.detail === 2) {
              const comps = NS.MolGraph.getConnectedComponents(this.scene);
              const comp = comps.find((c) => c.atomIds.has(hitAtom.id));
              if (comp) {
                this.selectedAtoms = new Set(comp.atomIds);
                this.selectedBonds = new Set(comp.bonds.map((b) => b.id));
              }
            }
            const origCoords = new Map();
            for (const a of this.scene.atoms) {
              if (this.selectedAtoms.has(a.id)) origCoords.set(a.id, { x: a.x, y: a.y });
            }
            this.dragState = { mode: 'move-atoms', startWorld: pt, origCoords, moved: false };
            this.render();
            this.onSelectChange(this.getSelectionInfo());
          } else if (hitBond) {
            this.selectedAtoms.clear();
            this.selectedArrows.clear();
            this.selectedBonds = new Set([hitBond.id]);
            this.render();
            this.onSelectChange(this.getSelectionInfo());
          } else if (hitArrow) {
            this.selectedAtoms.clear();
            this.selectedBonds.clear();
            this.selectedArrows = new Set([hitArrow.id]);
            this.dragState = { mode: 'move-arrow', arrow: hitArrow, startWorld: pt, orig: { x1: hitArrow.x1, y1: hitArrow.y1, x2: hitArrow.x2, y2: hitArrow.y2 }, moved: false };
            this.render();
            this.onSelectChange(this.getSelectionInfo());
          } else {
            this.selectedAtoms.clear();
            this.selectedBonds.clear();
            this.selectedArrows.clear();
            this.dragState = { mode: 'marquee', x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
            this.render();
            this.onSelectChange(this.getSelectionInfo());
          }
        }
      });

      svg.addEventListener('pointermove', (e) => {
        if (this.touchPointers.has(e.pointerId)) {
          this.touchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (this.touchPointers.size === 2 && this.lastPinchDist) {
            const pts = Array.from(this.touchPointers.values());
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            const scaleFactor = dist / this.lastPinchDist;
            this.lastPinchDist = dist;
            this.setZoom(this.zoom * scaleFactor);
            return;
          }
        }

        if (!this.dragState) return;
        const pt = this.clientToWorld(e.clientX, e.clientY);

        if (this.dragState.mode === 'pan') {
          this.panX = this.dragState.origPanX + (e.clientX - this.dragState.startX);
          this.panY = this.dragState.origPanY + (e.clientY - this.dragState.startY);
          this.render();
        } else if (this.dragState.mode === 'move-atoms') {
          const dx = pt.x - this.dragState.startWorld.x;
          const dy = pt.y - this.dragState.startWorld.y;
          if (Math.hypot(dx, dy) > 2) this.dragState.moved = true;
          for (const a of this.scene.atoms) {
            const orig = this.dragState.origCoords.get(a.id);
            if (orig) {
              a.x = Math.round((orig.x + dx) * 10) / 10;
              a.y = Math.round((orig.y + dy) * 10) / 10;
            }
          }
          this.render();
        } else if (this.dragState.mode === 'move-arrow') {
          const dx = pt.x - this.dragState.startWorld.x;
          const dy = pt.y - this.dragState.startWorld.y;
          this.dragState.moved = true;
          this.dragState.arrow.x1 = this.dragState.orig.x1 + dx;
          this.dragState.arrow.y1 = this.dragState.orig.y1 + dy;
          this.dragState.arrow.x2 = this.dragState.orig.x2 + dx;
          this.dragState.arrow.y2 = this.dragState.orig.y2 + dy;
          this.render();
        } else if (this.dragState.mode === 'marquee') {
          this.dragState.x2 = pt.x;
          this.dragState.y2 = pt.y;
          this.render();
        } else if (this.dragState.mode === 'draw-arrow') {
          this.dragState.x2 = pt.x;
          this.dragState.y2 = Math.abs(pt.y - this.dragState.y1) < 12 ? this.dragState.y1 : pt.y;
          this.render();
        } else if (this.dragState.mode === 'draw-bond') {
          const d = Math.hypot(pt.x - this.dragState.fromAtom.x, pt.y - this.dragState.fromAtom.y);
          if (d > 10) this.dragState.moved = true;
          const snapAtom = this.findAtomAt(pt.x, pt.y, 18);
          if (snapAtom && snapAtom.id !== this.dragState.fromAtom.id) {
            this.dragState.endX = snapAtom.x;
            this.dragState.endY = snapAtom.y;
            this.dragState.snapAtom = snapAtom;
          } else {
            this.dragState.snapAtom = null;
            const ang = Math.atan2(pt.y - this.dragState.fromAtom.y, pt.x - this.dragState.fromAtom.x);
            const snappedAng = this.style.snapToGrid ? Math.round(ang / (Math.PI / 6)) * (Math.PI / 6) : ang;
            const len = this.style.bondLength || NS.MolGraph.BOND_LEN;
            this.dragState.endX = this.dragState.fromAtom.x + len * Math.cos(snappedAng);
            this.dragState.endY = this.dragState.fromAtom.y + len * Math.sin(snappedAng);
          }
          this.render();
        }
      });

      const finishPointer = (e) => {
        this.touchPointers.delete(e.pointerId);
        if (this.touchPointers.size < 2) this.lastPinchDist = null;
        if (!this.dragState) return;
        const ds = this.dragState;
        this.dragState = null;

        if (ds.mode === 'pan') {
          svg.style.cursor = this.tool === 'pan' ? 'grab' : 'default';
          return;
        }

        if ((ds.mode === 'move-atoms' || ds.mode === 'move-arrow') && ds.moved) {
          this.pushHistory();
        } else if (ds.mode === 'marquee') {
          const x0 = Math.min(ds.x1, ds.x2), x1 = Math.max(ds.x1, ds.x2);
          const y0 = Math.min(ds.y1, ds.y2), y1 = Math.max(ds.y1, ds.y2);
          for (const a of this.scene.atoms) {
            if (a.x >= x0 && a.x <= x1 && a.y >= y0 && a.y <= y1) this.selectedAtoms.add(a.id);
          }
          for (const b of this.scene.bonds) {
            if (this.selectedAtoms.has(b.a1) && this.selectedAtoms.has(b.a2)) this.selectedBonds.add(b.id);
          }
          this.onSelectChange(this.getSelectionInfo());
        } else if (ds.mode === 'draw-arrow') {
          const len = Math.hypot(ds.x2 - ds.x1, ds.y2 - ds.y1);
          const arr = {
            id: NS.MolGraph.uid('arr'),
            x1: Math.round(ds.x1),
            y1: Math.round(ds.y1),
            x2: Math.round(len < 24 ? ds.x1 + 110 : ds.x2),
            y2: Math.round(len < 24 ? ds.y1 : ds.y2),
            kind: ds.kind || 'forward',
            aboveText: '', belowText: '', catalyst: '', solvent: '', temp: '', pressure: '', time: '', yieldPct: '',
          };
          this.scene.arrows.push(arr);
          this.selectedArrows = new Set([arr.id]);
          this.pushHistory();
          this.onSelectChange(this.getSelectionInfo());
        } else if (ds.mode === 'draw-bond') {
          const BL = this.style.bondLength || NS.MolGraph.BOND_LEN;
          let targetAtom = ds.snapAtom;
          if (!ds.moved) {
            // Smart click-to-sprout new bond at clean 120° angle!
            const adj = NS.MolGraph.buildAdjacency(this.scene);
            const edges = adj.get(ds.fromAtom.id) || [];
            const aMap = new Map(this.scene.atoms.map((a) => [a.id, a]));
            let ang = -Math.PI / 6;
            if (edges.length === 1) {
              const nb = aMap.get(edges[0].neighborId);
              const inAng = Math.atan2(ds.fromAtom.y - nb.y, ds.fromAtom.x - nb.x);
              ang = inAng + (edges.length % 2 === 1 ? -Math.PI / 3 : Math.PI / 3);
            } else if (edges.length >= 2) {
              const mx = edges.reduce((s, ed) => s + aMap.get(ed.neighborId).x, 0) / edges.length;
              const my = edges.reduce((s, ed) => s + aMap.get(ed.neighborId).y, 0) / edges.length;
              ang = Math.atan2(ds.fromAtom.y - my, ds.fromAtom.x - mx);
            }
            const nx = Math.round((ds.fromAtom.x + BL * Math.cos(ang)) * 10) / 10;
            const ny = Math.round((ds.fromAtom.y + BL * Math.sin(ang)) * 10) / 10;
            targetAtom = { id: NS.MolGraph.uid('a'), el: 'C', x: nx, y: ny, charge: 0, isotope: 0, radical: 0, lonePairs: 0, atomMap: 0 };
            this.scene.atoms.push(targetAtom);
          } else if (!targetAtom) {
            targetAtom = { id: NS.MolGraph.uid('a'), el: 'C', x: Math.round(ds.endX * 10) / 10, y: Math.round(ds.endY * 10) / 10, charge: 0, isotope: 0, radical: 0, lonePairs: 0, atomMap: 0 };
            this.scene.atoms.push(targetAtom);
          }

          if (targetAtom && targetAtom.id !== ds.fromAtom.id) {
            const exists = this.scene.bonds.find(
              (b) => (b.a1 === ds.fromAtom.id && b.a2 === targetAtom.id) || (b.a2 === ds.fromAtom.id && b.a1 === targetAtom.id)
            );
            if (!exists) {
              this.scene.bonds.push({
                id: NS.MolGraph.uid('b'),
                a1: ds.fromAtom.id,
                a2: targetAtom.id,
                order: ds.bSpec.order,
                stereo: ds.bSpec.stereo,
              });
            }
          }
          this.pushHistory();
          this.onSelectChange(this.getSelectionInfo());
        }

        this.render();
      };

      svg.addEventListener('pointerup', finishPointer);
      svg.addEventListener('pointercancel', finishPointer);

      // Mouse wheel zoom
      svg.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.1 : 0.91;
          this.setZoom(this.zoom * factor);
        }
      }, { passive: false });

      window.addEventListener('keydown', (e) => {
        if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
          this.spaceHeld = true;
        }
      });
      window.addEventListener('keyup', (e) => {
        if (e.code === 'Space') this.spaceHeld = false;
      });
    }

    /* ---------- High-Precision Scientific SVG Renderer (Live Canvas + Standalone Export) ---------- */
    buildExportSvg({ transparent = false, width = 960, height = 540 } = {}) {
      const s = this.style;
      const aMap = new Map(this.scene.atoms.map((a) => [a.id, a]));
      const adj = NS.MolGraph.buildAdjacency(this.scene);

      // Compute tight bounding box for clean standalone export
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const a of this.scene.atoms) {
        minX = Math.min(minX, a.x - 36);
        maxX = Math.max(maxX, a.x + 36);
        minY = Math.min(minY, a.y - 36);
        maxY = Math.max(maxY, a.y + 36);
      }
      for (const ar of this.scene.arrows || []) {
        minX = Math.min(minX, ar.x1 - 24, ar.x2 - 24);
        maxX = Math.max(maxX, ar.x1 + 24, ar.x2 + 24);
        minY = Math.min(minY, ar.y1 - 36, ar.y2 - 36);
        maxY = Math.max(maxY, ar.y1 + 36, ar.y2 + 36);
      }
      if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = width; maxY = height; }
      const vbW = Math.max(240, maxX - minX + 40);
      const vbH = Math.max(180, maxY - minY + 40);

      const inner = this.renderScenePrimitives(aMap, adj, { showSelection: false });
      const bg = transparent ? '' : `<rect x="${minX - 20}" y="${minY - 20}" width="${vbW}" height="${vbH}" fill="${s.bgColor || '#FFFFFF'}"/>`;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(minX - 20).toFixed(1)} ${(minY - 20).toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}" width="${width}" height="${height}">${bg}${inner}</svg>`;
    }

    renderScenePrimitives(aMap, adj, { showSelection = true } = {}) {
      const s = this.style;
      const strokeCol = s.bondColor || '#171A22';
      const sw = Number(s.bondThickness) || 2;
      const fs = Number(s.fontSize) || 14;
      const ff = s.fontFamily || 'Inter, system-ui, sans-serif';
      const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

      let out = '';

      // 1. Polymer Brackets
      for (const bk of this.scene.brackets || []) {
        const { x, y, w, h, repeatLabel } = bk;
        out += `<path d="M ${x + 10} ${y} H ${x} V ${y + h} H ${x + 10} M ${x + w - 10} ${y} H ${x + w} V ${y + h} H ${x + w - 10}" fill="none" stroke="#6757D9" stroke-width="${sw}" stroke-linecap="round"/>`;
        out += `<text x="${x + w + 6}" y="${y + h + 4}" font-family="${ff}" font-size="${fs}" font-style="italic" font-weight="600" fill="#6757D9">${esc(repeatLabel || 'n')}</text>`;
      }

      // 2. Bonds
      for (const b of this.scene.bonds) {
        const u = aMap.get(b.a1), v = aMap.get(b.a2);
        if (!u || !v) continue;
        const dx = v.x - u.x, dy = v.y - u.y;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d;
        const nx = -uy, ny = ux;
        const isSel = showSelection && this.selectedBonds.has(b.id);
        const col = isSel ? '#6757D9' : strokeCol;

        if (isSel) {
          out += `<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="#F0EDFF" stroke-width="11" stroke-linecap="round"/>`;
        }

        if (b.stereo === 'wedge') {
          const p1x = v.x + nx * 5.2, p1y = v.y + ny * 5.2;
          const p2x = v.x - nx * 5.2, p2y = v.y - ny * 5.2;
          out += `<polygon points="${u.x},${u.y} ${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)}" fill="${col}"/>`;
        } else if (b.stereo === 'hash') {
          const steps = 6;
          for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            const cx = u.x + dx * t, cy = u.y + dy * t;
            const hw = 5 * t;
            out += `<line x1="${(cx + nx * hw).toFixed(1)}" y1="${(cy + ny * hw).toFixed(1)}" x2="${(cx - nx * hw).toFixed(1)}" y2="${(cy - ny * hw).toFixed(1)}" stroke="${col}" stroke-width="${Math.max(1.5, sw * 0.85)}" stroke-linecap="round"/>`;
          }
        } else if (b.stereo === 'dashed') {
          out += `<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="${col}" stroke-width="${sw}" stroke-dasharray="5 4" stroke-linecap="round"/>`;
        } else if (b.stereo === 'dative') {
          const ax = v.x - ux * 10, ay = v.y - uy * 10;
          out += `<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
          out += `<polyline points="${(ax + nx * 5).toFixed(1)},${(ay + ny * 5).toFixed(1)} ${v.x},${v.y} ${(ax - nx * 5).toFixed(1)},${(ay - ny * 5).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
        } else if (b.order === 2) {
          const off = 3.2;
          out += `<line x1="${(u.x + nx * off).toFixed(1)}" y1="${(u.y + ny * off).toFixed(1)}" x2="${(v.x + nx * off).toFixed(1)}" y2="${(v.y + ny * off).toFixed(1)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
          out += `<line x1="${(u.x - nx * off).toFixed(1)}" y1="${(u.y - ny * off).toFixed(1)}" x2="${(v.x - nx * off).toFixed(1)}" y2="${(v.y - ny * off).toFixed(1)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
        } else if (b.order === 3) {
          const off = 4.6;
          out += `<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
          out += `<line x1="${(u.x + nx * off).toFixed(1)}" y1="${(u.y + ny * off).toFixed(1)}" x2="${(v.x + nx * off).toFixed(1)}" y2="${(v.y + ny * off).toFixed(1)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
          out += `<line x1="${(u.x - nx * off).toFixed(1)}" y1="${(u.y - ny * off).toFixed(1)}" x2="${(v.x - nx * off).toFixed(1)}" y2="${(v.y - ny * off).toFixed(1)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
        } else if (b.order === 4) {
          const off = 3.4;
          out += `<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
          out += `<line x1="${(u.x + nx * off).toFixed(1)}" y1="${(u.y + ny * off).toFixed(1)}" x2="${(v.x + nx * off).toFixed(1)}" y2="${(v.y + ny * off).toFixed(1)}" stroke="${col}" stroke-width="${Math.max(1.4, sw * 0.8)}" stroke-dasharray="4 3" stroke-linecap="round"/>`;
        } else {
          out += `<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
        }
      }

      // 3. Reaction Arrows & Conditions
      for (const ar of this.scene.arrows || []) {
        const dx = ar.x2 - ar.x1, dy = ar.y2 - ar.y1;
        const d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
        const isSel = showSelection && this.selectedArrows.has(ar.id);
        const col = isSel ? '#6757D9' : '#171A22';
        const mx = (ar.x1 + ar.x2) / 2, my = (ar.y1 + ar.y2) / 2;

        if (ar.kind === 'equilibrium') {
          const o = 3.5;
          out += `<line x1="${(ar.x1 + nx * o).toFixed(1)}" y1="${(ar.y1 + ny * o).toFixed(1)}" x2="${(ar.x2 + nx * o).toFixed(1)}" y2="${(ar.y2 + ny * o).toFixed(1)}" stroke="${col}" stroke-width="${sw}"/>`;
          out += `<polyline points="${(ar.x2 - ux * 10 + nx * (o + 5)).toFixed(1)},${(ar.y2 - uy * 10 + ny * (o + 5)).toFixed(1)} ${(ar.x2 + nx * o).toFixed(1)},${(ar.y2 + ny * o).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
          out += `<line x1="${(ar.x1 - nx * o).toFixed(1)}" y1="${(ar.y1 - ny * o).toFixed(1)}" x2="${(ar.x2 - nx * o).toFixed(1)}" y2="${(ar.y2 - ny * o).toFixed(1)}" stroke="${col}" stroke-width="${sw}"/>`;
          out += `<polyline points="${(ar.x1 + ux * 10 - nx * (o + 5)).toFixed(1)},${(ar.y1 + uy * 10 - ny * (o + 5)).toFixed(1)} ${(ar.x1 - nx * o).toFixed(1)},${(ar.y1 - ny * o).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
        } else if (ar.kind === 'curved') {
          const cx = mx + nx * 28, cy = my + ny * 28;
          out += `<path d="M ${ar.x1} ${ar.y1} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ar.x2} ${ar.y2}" fill="none" stroke="#6757D9" stroke-width="${sw}" stroke-linecap="round"/>`;
          out += `<circle cx="${ar.x2}" cy="${ar.y2}" r="3.5" fill="#6757D9"/>`;
        } else {
          out += `<line x1="${ar.x1}" y1="${ar.y1}" x2="${ar.x2}" y2="${ar.y2}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>`;
          out += `<polyline points="${(ar.x2 - ux * 10 + nx * 5.5).toFixed(1)},${(ar.y2 - uy * 10 + ny * 5.5).toFixed(1)} ${ar.x2},${ar.y2} ${(ar.x2 - ux * 10 - nx * 5.5).toFixed(1)},${(ar.y2 - uy * 10 - ny * 5.5).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
          if (ar.kind === 'reversible' || ar.kind === 'resonance') {
            out += `<polyline points="${(ar.x1 + ux * 10 + nx * 5.5).toFixed(1)},${(ar.y1 + uy * 10 + ny * 5.5).toFixed(1)} ${ar.x1},${ar.y1} ${(ar.x1 + ux * 10 - nx * 5.5).toFixed(1)},${(ar.y1 + uy * 10 - ny * 5.5).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
          }
        }

        const topTxt = ar.aboveText || [ar.catalyst, ar.solvent].filter(Boolean).join(', ');
        const botTxt = ar.belowText || [ar.temp, ar.yieldPct].filter(Boolean).join(' · ');
        if (topTxt) {
          out += `<text x="${mx.toFixed(1)}" y="${(my - 12).toFixed(1)}" text-anchor="middle" font-family="${ff}" font-size="11.5" font-weight="600" fill="#6757D9">${esc(topTxt)}</text>`;
        }
        if (botTxt) {
          out += `<text x="${mx.toFixed(1)}" y="${(my + 22).toFixed(1)}" text-anchor="middle" font-family="${ff}" font-size="11" fill="#737B89">${esc(botTxt)}</text>`;
        }
      }

      // 4. Atoms (Skeletal convention: hide neutral interior carbon with >=2 bonds; show terminal/heteroatoms/charged/isotopes)
      this.scene.atoms.forEach((a, idx) => {
        const edges = adj.get(a.id) || [];
        const isSel = showSelection && this.selectedAtoms.has(a.id);
        const charge = Number(a.charge) || 0;
        const iso = Number(a.isotope) || 0;
        const rad = Number(a.radical) || 0;
        const amap = Number(a.atomMap) || 0;
        const showLabel = a.el !== 'C' || edges.length === 0 || charge !== 0 || iso > 0 || rad > 0 || amap > 0;

        if (isSel) {
          out += `<circle cx="${a.x}" cy="${a.y}" r="13" fill="#F0EDFF" stroke="#6757D9" stroke-width="1.6"/>`;
        }

        if (showLabel) {
          const elInfo = NS.Elements.getElement(a.el);
          const col = s.colorHeteroatoms !== false && elInfo ? elInfo.color : strokeCol;
          const impH = NS.MolGraph.getImplicitHydrogens(a, adj);
          const hLabel = a.el !== 'H' && impH > 0 ? (impH === 1 ? 'H' : `H${impH}`) : '';
          const fullW = (a.el.length + hLabel.length) * (fs * 0.62) + 8;

          out += `<rect x="${(a.x - fullW / 2).toFixed(1)}" y="${(a.y - fs * 0.65).toFixed(1)}" width="${fullW.toFixed(1)}" height="${(fs * 1.3).toFixed(1)}" rx="5" fill="${s.bgColor || '#FFFFFF'}"/>`;
          let tspan = `${esc(a.el)}`;
          if (impH > 0 && a.el !== 'H') {
            tspan += `H${impH > 1 ? `<tspan dy="3.5" font-size="${Math.round(fs * 0.72)}">${impH}</tspan><tspan dy="-3.5"></tspan>` : ''}`;
          }
          out += `<text x="${a.x}" y="${(a.y + fs * 0.36).toFixed(1)}" text-anchor="middle" font-family="${ff}" font-size="${fs}" font-weight="700" fill="${col}">${tspan}</text>`;

          if (charge !== 0) {
            const cTxt = (Math.abs(charge) > 1 ? Math.abs(charge) : '') + (charge > 0 ? '+' : '−');
            out += `<text x="${(a.x + fullW / 2 + 1).toFixed(1)}" y="${(a.y - fs * 0.32).toFixed(1)}" font-family="${ff}" font-size="${Math.round(fs * 0.72)}" font-weight="700" fill="${charge > 0 ? '#6757D9' : '#D65D65'}">${cTxt}</text>`;
          }
          if (iso > 0) {
            out += `<text x="${(a.x - fullW / 2 - 2).toFixed(1)}" y="${(a.y - fs * 0.32).toFixed(1)}" text-anchor="end" font-family="${ff}" font-size="${Math.round(fs * 0.68)}" font-weight="600" fill="#737B89">${iso}</text>`;
          }
          if (rad > 0) {
            out += `<circle cx="${(a.x + fullW / 2 + 4).toFixed(1)}" cy="${a.y}" r="2.2" fill="#D65D65"/>`;
          }
          if (amap > 0) {
            out += `<text x="${a.x}" y="${(a.y + fs + 6).toFixed(1)}" text-anchor="middle" font-family="${ff}" font-size="9.5" font-weight="700" fill="#168C83">:${amap}</text>`;
          }
        }

        if (s.showAtomNumbers) {
          out += `<text x="${(a.x + 10).toFixed(1)}" y="${(a.y + 12).toFixed(1)}" font-family="${ff}" font-size="9.5" fill="#737B89">${idx + 1}</text>`;
        }
      });

      return out;
    }

    render() {
      const s = this.style;
      const aMap = new Map(this.scene.atoms.map((a) => [a.id, a]));
      const adj = NS.MolGraph.buildAdjacency(this.scene);

      let gridDef = '';
      if (s.showGrid !== false) {
        gridDef = `<defs><pattern id="ocDotGrid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1" fill="#D8DCE6"/></pattern></defs><rect width="100%" height="100%" fill="${s.bgColor || '#FFFFFF'}"/><rect width="100%" height="100%" fill="url(#ocDotGrid)"/>`;
      } else {
        gridDef = `<rect width="100%" height="100%" fill="${s.bgColor || '#FFFFFF'}"/>`;
      }

      let overlay = '';
      if (this.dragState?.mode === 'draw-bond') {
        overlay += `<line x1="${this.dragState.fromAtom.x}" y1="${this.dragState.fromAtom.y}" x2="${this.dragState.endX}" y2="${this.dragState.endY}" stroke="#6757D9" stroke-width="2.2" stroke-dasharray="5 3" stroke-linecap="round"/>`;
      } else if (this.dragState?.mode === 'draw-arrow') {
        overlay += `<line x1="${this.dragState.x1}" y1="${this.dragState.y1}" x2="${this.dragState.x2}" y2="${this.dragState.y2}" stroke="#6757D9" stroke-width="2.2" stroke-dasharray="5 3"/>`;
      } else if (this.dragState?.mode === 'marquee') {
        const x = Math.min(this.dragState.x1, this.dragState.x2);
        const y = Math.min(this.dragState.y1, this.dragState.y2);
        const w = Math.abs(this.dragState.x2 - this.dragState.x1);
        const h = Math.abs(this.dragState.y2 - this.dragState.y1);
        overlay += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="rgba(103,87,217,0.08)" stroke="#6757D9" stroke-width="1.2" stroke-dasharray="4 3"/>`;
      }

      const primitives = this.renderScenePrimitives(aMap, adj, { showSelection: true });
      this.svg.innerHTML = `${gridDef}<g transform="translate(${this.panX.toFixed(1)}, ${this.panY.toFixed(1)}) scale(${this.zoom.toFixed(3)})">${primitives}${overlay}</g>`;
    }
  }

  NS.ChemCanvas = ChemCanvas;
})(typeof window !== 'undefined' ? window : globalThis);

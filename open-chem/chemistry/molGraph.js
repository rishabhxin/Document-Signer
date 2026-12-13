(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});

  const BOND_LEN = 48; // Standard canvas bond length (px)

  let idSeq = 1;
  function uid(prefix = 'a') {
    return `${prefix}_${Date.now().toString(36)}_${(idSeq++).toString(36)}`;
  }

  function createEmptyScene() {
    return {
      atoms: [],
      bonds: [],
      arrows: [],
      brackets: [],
    };
  }

  function cloneScene(scene) {
    return JSON.parse(JSON.stringify(scene || createEmptyScene()));
  }

  /**
   * Build adjacency lookup: atomId -> [{ bond, neighborId }]
   */
  function buildAdjacency(scene) {
    const adj = new Map();
    for (const a of scene.atoms) adj.set(a.id, []);
    for (const b of scene.bonds) {
      if (adj.has(b.a1) && adj.has(b.a2)) {
        adj.get(b.a1).push({ bond: b, neighborId: b.a2 });
        adj.get(b.a2).push({ bond: b, neighborId: b.a1 });
      }
    }
    return adj;
  }

  /**
   * Bond order numeric contribution (aromatic = 1.5)
   */
  function bondOrderVal(bond) {
    if (!bond) return 1;
    if (bond.order === 4) return 1.5;
    return Math.max(1, Number(bond.order) || 1);
  }

  /**
   * Compute explicit bond order sum for an atom.
   */
  function getExplicitBondSum(atomId, adj) {
    const edges = adj.get(atomId) || [];
    let sum = 0;
    let hasAromatic = false;
    for (const e of edges) {
      if (e.bond.order === 4) hasAromatic = true;
      sum += bondOrderVal(e.bond);
    }
    // Aromatic atoms with 2 aromatic bonds have 3.0 bond order sum -> 1 implicit H (benzene!)
    return hasAromatic ? Math.ceil(sum) : sum;
  }

  /**
   * Calculate implicit hydrogens using IUPAC standard valences, formal charge & radicals.
   */
  function getImplicitHydrogens(atom, adj) {
    const el = NS.Elements.getElement(atom.el);
    if (!el || !el.valences || !el.valences.length) return 0;
    // Metals / noble gases / explicit hydrogen don't auto-fill implicit H
    if (atom.el === 'H' || ['am', 'ae', 'tm', 'la', 'ac', 'ng'].includes(el.category)) return 0;

    const charge = Number(atom.charge) || 0;
    const radical = Number(atom.radical) || 0;
    const bondSum = getExplicitBondSum(atom.id, adj);

    // Effective target valence adjustment for common organic heteroatoms & carbon
    const adjValences = el.valences.map((v) => {
      if (atom.el === 'C') return Math.max(0, v - Math.abs(charge));
      if (atom.el === 'N' || atom.el === 'P') return Math.max(0, v + charge);
      if (atom.el === 'O' || atom.el === 'S') return Math.max(0, v + charge);
      if (atom.el === 'B') return Math.max(0, v - charge);
      if (['F', 'Cl', 'Br', 'I'].includes(atom.el)) return Math.max(0, v + charge);
      return v;
    });

    const target = adjValences.find((v) => v >= bondSum + radical);
    if (target === undefined) return 0;
    return Math.max(0, Math.round(target - bondSum - radical));
  }

  /**
   * Decompose scene into connected molecular components (fragments/molecules).
   */
  function getConnectedComponents(scene) {
    const adj = buildAdjacency(scene);
    const visited = new Set();
    const atomById = new Map(scene.atoms.map((a) => [a.id, a]));
    const comps = [];

    for (const a of scene.atoms) {
      if (visited.has(a.id)) continue;
      const compAtomIds = new Set();
      const q = [a.id];
      visited.add(a.id);
      while (q.length) {
        const cur = q.shift();
        compAtomIds.add(cur);
        for (const e of adj.get(cur) || []) {
          if (!visited.has(e.neighborId)) {
            visited.add(e.neighborId);
            q.push(e.neighborId);
          }
        }
      }
      const atoms = Array.from(compAtomIds).map((id) => atomById.get(id));
      const bonds = scene.bonds.filter((b) => compAtomIds.has(b.a1) && compAtomIds.has(b.a2));
      const xs = atoms.map((x) => x.x);
      const ys = atoms.map((x) => x.y);
      comps.push({
        atoms,
        bonds,
        atomIds: compAtomIds,
        bbox: {
          minX: Math.min(...xs),
          maxX: Math.max(...xs),
          minY: Math.min(...ys),
          maxY: Math.max(...ys),
          cx: (Math.min(...xs) + Math.max(...xs)) / 2,
          cy: (Math.min(...ys) + Math.max(...ys)) / 2,
        },
      });
    }
    return comps;
  }

  /**
   * Detect rings (fundamental cycles) and return ring count (Euler formula E - V + C)
   * plus the set of atom IDs and bond IDs that participate in at least one ring.
   */
  function perceiveRings(atoms, bonds) {
    const atomIds = new Set(atoms.map((a) => a.id));
    const localAdj = new Map();
    for (const a of atoms) localAdj.set(a.id, []);
    for (const b of bonds) {
      if (atomIds.has(b.a1) && atomIds.has(b.a2)) {
        localAdj.get(b.a1).push({ bond: b, to: b.a2 });
        localAdj.get(b.a2).push({ bond: b, to: b.a1 });
      }
    }

    // Connected components count
    const vis = new Set();
    let compCount = 0;
    for (const a of atoms) {
      if (vis.has(a.id)) continue;
      compCount++;
      const q = [a.id];
      vis.add(a.id);
      while (q.length) {
        const u = q.shift();
        for (const e of localAdj.get(u) || []) {
          if (!vis.has(e.to)) { vis.add(e.to); q.push(e.to); }
        }
      }
    }

    const ringCount = Math.max(0, bonds.length - atoms.length + compCount);
    const ringAtomIds = new Set();
    const ringBondIds = new Set();

    // A bond (u,v) is in a ring iff removing it leaves a path between u and v
    for (const b of bonds) {
      const seen = new Set([b.a1]);
      const q = [b.a1];
      let found = false;
      while (q.length && !found) {
        const u = q.shift();
        for (const e of localAdj.get(u) || []) {
          if (e.bond.id === b.id) continue;
          if (e.to === b.a2) { found = true; break; }
          if (!seen.has(e.to)) { seen.add(e.to); q.push(e.to); }
        }
      }
      if (found) {
        ringBondIds.add(b.id);
        ringAtomIds.add(b.a1);
        ringAtomIds.add(b.a2);
      }
    }

    return { ringCount, ringAtomIds, ringBondIds, compCount };
  }

  /**
   * Insert a regular n-membered ring at (cx, cy) or fused/attached to an existing atom/bond.
   */
  function buildRingGeometry(sides, { cx = 320, cy = 220, bondLen = BOND_LEN, aromatic = false, startAngle = -Math.PI / 2 } = {}) {
    const r = bondLen / (2 * Math.sin(Math.PI / sides));
    const atoms = [];
    const bonds = [];
    for (let i = 0; i < sides; i++) {
      const ang = startAngle + (i * 2 * Math.PI) / sides;
      atoms.push({
        id: uid('a'),
        el: 'C',
        x: Math.round((cx + r * Math.cos(ang)) * 10) / 10,
        y: Math.round((cy + r * Math.sin(ang)) * 10) / 10,
        charge: 0,
        isotope: 0,
        radical: 0,
        lonePairs: 0,
        atomMap: 0,
      });
    }
    for (let i = 0; i < sides; i++) {
      const a1 = atoms[i];
      const a2 = atoms[(i + 1) % sides];
      const order = aromatic ? (i % 2 === 0 ? 2 : 1) : 1;
      bonds.push({ id: uid('b'), a1: a1.id, a2: a2.id, order, stereo: 'none' });
    }
    return { atoms, bonds };
  }

  /**
   * Clean Structure Engine:
   * Improves 2D visual layout (standard bond lengths, snapped angles, non-overlapping fragments)
   * strictly WITHOUT altering atom elements, bond orders, connectivity, or stereochemistry.
   */
  function cleanStructure(scene) {
    const next = cloneScene(scene);
    if (!next.atoms.length) return next;

    const comps = getConnectedComponents(next);
    const atomById = new Map(next.atoms.map((a) => [a.id, a]));
    const adj = buildAdjacency(next);

    // 1. Normalize average bond length per component to standard BOND_LEN (48px)
    for (const comp of comps) {
      if (comp.bonds.length > 0) {
        let lenSum = 0;
        let lenCnt = 0;
        for (const b of comp.bonds) {
          const u = atomById.get(b.a1);
          const v = atomById.get(b.a2);
          const d = Math.hypot(v.x - u.x, v.y - u.y);
          if (d > 4) { lenSum += d; lenCnt++; }
        }
        const avgLen = lenCnt ? lenSum / lenCnt : BOND_LEN;
        const scale = avgLen > 1 ? BOND_LEN / avgLen : 1;
        const cx = comp.bbox.cx;
        const cy = comp.bbox.cy;
        for (const a of comp.atoms) {
          a.x = cx + (a.x - cx) * scale;
          a.y = cy + (a.y - cy) * scale;
        }
      }

      // 2. Relax spring forces lightly (12 iterations) to enforce standard bond length & avoid atom collisions
      for (let iter = 0; iter < 14; iter++) {
        const disp = new Map(comp.atoms.map((a) => [a.id, { dx: 0, dy: 0 }]));
        for (const b of comp.bonds) {
          const u = atomById.get(b.a1);
          const v = atomById.get(b.a2);
          let dx = v.x - u.x;
          let dy = v.y - u.y;
          let d = Math.hypot(dx, dy) || 0.01;
          const diff = (d - BOND_LEN) * 0.28;
          const ux = (dx / d) * diff;
          const uy = (dy / d) * diff;
          disp.get(u.id).dx += ux;
          disp.get(u.id).dy += uy;
          disp.get(v.id).dx -= ux;
          disp.get(v.id).dy -= uy;
        }
        // Soft repulsion between non-bonded close atoms (< 32px)
        for (let i = 0; i < comp.atoms.length; i++) {
          for (let j = i + 1; j < comp.atoms.length; j++) {
            const u = comp.atoms[i];
            const v = comp.atoms[j];
            const dx = v.x - u.x;
            const dy = v.y - u.y;
            const d = Math.hypot(dx, dy) || 0.01;
            if (d < 34) {
              const push = (34 - d) * 0.25;
              const rx = (dx / d) * push;
              const ry = (dy / d) * push;
              disp.get(u.id).dx -= rx;
              disp.get(u.id).dy -= ry;
              disp.get(v.id).dx += rx;
              disp.get(v.id).dy += ry;
            }
          }
        }
        for (const a of comp.atoms) {
          const dp = disp.get(a.id);
          a.x += Math.max(-14, Math.min(14, dp.dx));
          a.y += Math.max(-14, Math.min(14, dp.dy));
        }
      }

      // Snap terminal single-degree atoms cleanly to 30-degree multiples
      for (const a of comp.atoms) {
        const edges = adj.get(a.id) || [];
        if (edges.length === 1) {
          const nb = atomById.get(edges[0].neighborId);
          const ang = Math.atan2(a.y - nb.y, a.x - nb.x);
          const snapped = Math.round(ang / (Math.PI / 6)) * (Math.PI / 6);
          a.x = Math.round((nb.x + BOND_LEN * Math.cos(snapped)) * 10) / 10;
          a.y = Math.round((nb.y + BOND_LEN * Math.sin(snapped)) * 10) / 10;
        } else {
          a.x = Math.round(a.x * 10) / 10;
          a.y = Math.round(a.y * 10) / 10;
        }
      }
    }

    return next;
  }

  /**
   * Detect chiral tetrahedral centers and E/Z double-bond stereocenters,
   * flagging ambiguous centers honestly rather than guessing R/S assignments.
   */
  function analyzeStereochemistry(atoms, bonds) {
    const localAdj = new Map();
    for (const a of atoms) localAdj.set(a.id, []);
    for (const b of bonds) {
      if (localAdj.has(b.a1) && localAdj.has(b.a2)) {
        localAdj.get(b.a1).push({ bond: b, to: b.a2 });
        localAdj.get(b.a2).push({ bond: b, to: b.a1 });
      }
    }
    const atomById = new Map(atoms.map((a) => [a.id, a]));
    const tetrahedralCenters = [];
    const ezBonds = [];
    const warnings = [];

    for (const a of atoms) {
      if (a.el !== 'C') continue;
      const edges = localAdj.get(a.id) || [];
      if (edges.some((e) => e.bond.order !== 1)) continue;
      const impH = getImplicitHydrogens(a, localAdj);
      if (edges.length + impH !== 4) continue;
      // Distinct neighbor signatures (element + degree) to flag likely stereocentres
      const sigs = edges.map((e) => {
        const nb = atomById.get(e.to);
        return `${nb.el}:${(localAdj.get(nb.id) || []).length}`;
      });
      if (impH === 1) sigs.push('H:0');
      const uniqueCount = new Set(sigs).size;
      const hasStereoBond = edges.some((e) => e.bond.stereo === 'wedge' || e.bond.stereo === 'hash');
      if (hasStereoBond || uniqueCount === 4) {
        tetrahedralCenters.push({ atomId: a.id, specified: hasStereoBond });
        if (!hasStereoBond && uniqueCount === 4) {
          warnings.push(`Potential tetrahedral stereocentre at carbon (${a.id.slice(0, 6)}) lacks wedge/dash bond notation (ambiguous stereochemistry).`);
        }
      }
    }

    for (const b of bonds) {
      if (b.order !== 2) continue;
      const u = atomById.get(b.a1);
      const v = atomById.get(b.a2);
      if (!u || !v || u.el !== 'C' || v.el !== 'C') continue;
      const uSubs = (localAdj.get(u.id) || []).filter((e) => e.bond.id !== b.id);
      const vSubs = (localAdj.get(v.id) || []).filter((e) => e.bond.id !== b.id);
      if (uSubs.length >= 1 && vSubs.length >= 1) {
        // Compute geometric side of main substituents relative to double bond axis
        const s1 = atomById.get(uSubs[0].to);
        const s2 = atomById.get(vSubs[0].to);
        const vx = v.x - u.x, vy = v.y - u.y;
        const c1 = vx * (s1.y - u.y) - vy * (s1.x - u.x);
        const c2 = vx * (s2.y - u.y) - vy * (s2.x - u.x);
        const geom = Math.abs(c1) < 1e-2 || Math.abs(c2) < 1e-2 ? 'ambiguous' : (c1 * c2 > 0 ? 'cis / Z (geometric)' : 'trans / E (geometric)');
        ezBonds.push({ bondId: b.id, config: geom });
      }
    }

    return { tetrahedralCenters, ezBonds, warnings };
  }

  NS.MolGraph = {
    BOND_LEN,
    uid,
    createEmptyScene,
    cloneScene,
    buildAdjacency,
    bondOrderVal,
    getExplicitBondSum,
    getImplicitHydrogens,
    getConnectedComponents,
    perceiveRings,
    buildRingGeometry,
    cleanStructure,
    analyzeStereochemistry,
  };
})(typeof window !== 'undefined' ? window : globalThis);

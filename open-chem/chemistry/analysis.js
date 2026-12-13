(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});

  /**
   * Format a chemical formula count map (Hill system: C first, H second, then alphabetical)
   * into both plain text and rich HTML with <sub> / <sup> for isotopes & net charge.
   */
  function formatFormula(counts, netCharge = 0) {
    const keys = Object.keys(counts).filter((k) => counts[k] > 0);
    if (!keys.length) return { plain: '—', html: '—' };

    const ordered = [];
    if (counts.C > 0) {
      ordered.push('C');
      if (counts.H > 0) ordered.push('H');
      ordered.push(...keys.filter((k) => k !== 'C' && k !== 'H').sort());
    } else {
      ordered.push(...keys.sort());
    }

    let plain = '';
    let html = '';
    for (const el of ordered) {
      const n = counts[el];
      plain += el + (n > 1 ? String(n) : '');
      html += el + (n > 1 ? `<sub>${n}</sub>` : '');
    }

    if (netCharge !== 0) {
      const abs = Math.abs(netCharge);
      const sign = netCharge > 0 ? '+' : '−';
      const chgPlain = (abs > 1 ? String(abs) : '') + (netCharge > 0 ? '+' : '-');
      const chgHtml = `<sup>${abs > 1 ? abs : ''}${sign}</sup>`;
      plain += chgPlain;
      html += chgHtml;
    }

    return { plain, html };
  }

  /**
   * Identify common functional groups from the molecular graph.
   */
  function identifyFunctionalGroups(atoms, bonds, adj, ringInfo) {
    const found = new Set();
    const atomById = new Map(atoms.map((a) => [a.id, a]));

    for (const a of atoms) {
      const edges = adj.get(a.id) || [];
      const impH = NS.MolGraph.getImplicitHydrogens(a, adj);

      if (a.el === 'O') {
        if (edges.length === 1 && edges[0].bond.order === 1 && impH === 1) {
          const nb = atomById.get(edges[0].neighborId);
          if (nb?.el === 'C') {
            const nbEdges = adj.get(nb.id) || [];
            const hasCeqO = nbEdges.some((e) => e.bond.order === 2 && atomById.get(e.neighborId)?.el === 'O');
            if (hasCeqO) found.add('Carboxylic acid (–COOH)');
            else if (ringInfo.ringAtomIds.has(nb.id)) found.add('Phenol (Ar–OH)');
            else found.add('Hydroxyl / Alcohol (–OH)');
          }
        } else if (edges.length === 2 && edges.every((e) => e.bond.order === 1)) {
          const n1 = atomById.get(edges[0].neighborId);
          const n2 = atomById.get(edges[1].neighborId);
          if (n1?.el === 'C' && n2?.el === 'C') {
            const isEster = [n1, n2].some((c) => (adj.get(c.id) || []).some((e) => e.bond.order === 2 && atomById.get(e.neighborId)?.el === 'O'));
            found.add(isEster ? 'Ester (–COO–)' : 'Ether (R–O–R′)');
          }
        }
      }

      if (a.el === 'C') {
        const dblO = edges.find((e) => e.bond.order === 2 && atomById.get(e.neighborId)?.el === 'O');
        if (dblO) {
          const other = edges.filter((e) => e.bond.id !== dblO.bond.id);
          const hasOH = other.some((e) => {
            const o = atomById.get(e.neighborId);
            return o?.el === 'O' && NS.MolGraph.getImplicitHydrogens(o, adj) === 1;
          });
          const hasOR = other.some((e) => {
            const o = atomById.get(e.neighborId);
            return o?.el === 'O' && (adj.get(o.id) || []).length === 2;
          });
          const hasN = other.some((e) => atomById.get(e.neighborId)?.el === 'N');
          if (hasOH) found.add('Carboxylic acid (–COOH)');
          else if (hasOR) found.add('Ester (–COO–)');
          else if (hasN) found.add('Amide (–CONR₂)');
          else if (impH >= 1) found.add('Aldehyde (–CHO)');
          else if (other.every((e) => atomById.get(e.neighborId)?.el === 'C')) found.add('Ketone (R₂C=O)');
          else found.add('Carbonyl (C=O)');
        }
        if (edges.some((e) => e.bond.order === 3 && atomById.get(e.neighborId)?.el === 'N')) {
          found.add('Nitrile (–C≡N)');
        }
      }

      if (a.el === 'N') {
        const dblOs = edges.filter((e) => atomById.get(e.neighborId)?.el === 'O');
        if (dblOs.length >= 2) found.add('Nitro (–NO₂)');
        else if (edges.every((e) => e.bond.order === 1)) {
          const isAmide = edges.some((e) => {
            const nb = atomById.get(e.neighborId);
            return nb?.el === 'C' && (adj.get(nb.id) || []).some((x) => x.bond.order === 2 && atomById.get(x.neighborId)?.el === 'O');
          });
          if (!isAmide && edges.some((e) => atomById.get(e.neighborId)?.el === 'C')) {
            found.add('Amine (–NH₂ / –NR₂)');
          }
        }
      }

      if (a.el === 'S') {
        const oCount = edges.filter((e) => atomById.get(e.neighborId)?.el === 'O').length;
        if (oCount >= 2) found.add('Sulfonyl (–SO₂–)');
        else if (edges.length === 1 && impH === 1) found.add('Thiol (–SH)');
      }

      if (a.el === 'P') {
        const oCount = edges.filter((e) => atomById.get(e.neighborId)?.el === 'O').length;
        if (oCount >= 3) found.add('Phosphate (–PO₄)');
      }

      if (['F', 'Cl', 'Br', 'I'].includes(a.el) && edges.some((e) => atomById.get(e.neighborId)?.el === 'C')) {
        found.add(`Organohalide (–${a.el})`);
      }
    }

    for (const b of bonds) {
      const u = atomById.get(b.a1);
      const v = atomById.get(b.a2);
      if (u?.el === 'C' && v?.el === 'C') {
        if (b.order === 4) found.add('Aromatic ring');
        else if (b.order === 3) found.add('Alkyne (–C≡C–)');
        else if (b.order === 2 && !ringInfo.ringBondIds.has(b.id)) found.add('Alkene (C=C)');
      }
    }
    if (ringInfo.ringCount > 0 && bonds.some((b) => ringInfo.ringBondIds.has(b.id) && (b.order === 2 || b.order === 4))) {
      found.add('Aromatic / Conjugated Ring');
    }

    return Array.from(found);
  }

  /**
   * Compute full molecular properties, descriptors, validation warnings & ADME screening
   * for a given molecular fragment (or entire scene).
   */
  function analyzeMolecule(atoms, bonds) {
    if (!atoms || !atoms.length) {
      return {
        empty: true,
        formula: { plain: '—', html: '—' },
        mw: 0,
        exactMass: 0,
        atomCount: 0,
        heavyAtomCount: 0,
        bondCount: 0,
        ringCount: 0,
        netCharge: 0,
        hbd: 0,
        hba: 0,
        rotatableBonds: 0,
        tpsa: 0,
        logP: 0,
        functionalGroups: [],
        warnings: [],
        lipinski: null,
        stereo: { tetrahedralCenters: [], ezBonds: [], warnings: [] },
      };
    }

    const tempScene = { atoms, bonds };
    const adj = NS.MolGraph.buildAdjacency(tempScene);
    const ringInfo = NS.MolGraph.perceiveRings(atoms, bonds);
    const stereo = NS.MolGraph.analyzeStereochemistry(atoms, bonds);
    const atomById = new Map(atoms.map((a) => [a.id, a]));

    const counts = {};
    let mw = 0;
    let exactMass = 0;
    let netCharge = 0;
    let totalImplicitH = 0;
    let heavyAtomCount = 0;
    let hbd = 0;
    let hba = 0;
    let tpsa = 0;
    let logP = 0;
    const warnings = [];

    const hEl = NS.Elements.getElement('H');

    for (const a of atoms) {
      const el = NS.Elements.getElement(a.el);
      const sym = el ? el.symbol : a.el;
      counts[sym] = (counts[sym] || 0) + 1;
      netCharge += Number(a.charge) || 0;

      if (sym !== 'H') heavyAtomCount++;

      // Isotopic mass override if user specified isotope (e.g., 13C, 2H)
      const iso = Number(a.isotope) || 0;
      mw += iso > 0 ? iso : (el ? el.mass : 12.011);
      exactMass += iso > 0 ? iso : (el ? el.exactMass : 12.0);

      const impH = NS.MolGraph.getImplicitHydrogens(a, adj);
      totalImplicitH += impH;
      if (impH > 0) {
        counts.H = (counts.H || 0) + impH;
        mw += impH * hEl.mass;
        exactMass += impH * hEl.exactMass;
      }

      const edges = adj.get(a.id) || [];
      const bondSum = NS.MolGraph.getExplicitBondSum(a.id, adj);

      // Structure Validation: Valence check
      if (el && el.valences && !['am', 'ae', 'tm', 'la', 'ac'].includes(el.category)) {
        const maxV = Math.max(...el.valences) + Math.abs(Number(a.charge) || 0);
        if (bondSum > maxV) {
          warnings.push(`Invalid valence on ${sym} (bond order sum ${bondSum} exceeds max standard valence ${maxV}).`);
        }
      }
      if (Math.abs(Number(a.charge) || 0) > 3) {
        warnings.push(`Unusual formal charge (${a.charge > 0 ? '+' : ''}${a.charge}) on ${sym}.`);
      }

      // HBD / HBA & Ertl-style TPSA contribution
      const explicitH = edges.filter((e) => atomById.get(e.neighborId)?.el === 'H').length;
      const totalHOnAtom = impH + explicitH;

      if (sym === 'O' || sym === 'N') {
        hba++;
        if (totalHOnAtom > 0) hbd++;
        if (sym === 'O') {
          if (totalHOnAtom >= 1) tpsa += 20.23; // -OH
          else if (edges.some((e) => e.bond.order === 2)) tpsa += 17.07; // =O
          else tpsa += 9.23; // -O-
          logP -= 0.45;
        } else if (sym === 'N') {
          if (totalHOnAtom >= 2) tpsa += 26.02;
          else if (totalHOnAtom === 1) tpsa += 12.03;
          else if (edges.some((e) => e.bond.order === 3)) tpsa += 23.79;
          else tpsa += 3.24;
          logP -= 0.55;
        }
      } else if (sym === 'C') {
        logP += ringInfo.ringAtomIds.has(a.id) ? 0.34 : 0.38;
      } else if (sym === 'F') {
        logP += 0.14;
      } else if (sym === 'Cl') {
        logP += 0.68;
      } else if (sym === 'Br') {
        logP += 0.88;
      } else if (sym === 'I') {
        logP += 1.15;
      } else if (sym === 'S') {
        tpsa += 25.3;
        logP += 0.45;
      } else if (sym === 'P') {
        tpsa += 13.59;
      }
    }

    // Check overlapping atoms (< 12px)
    for (let i = 0; i < atoms.length; i++) {
      for (let j = i + 1; j < atoms.length; j++) {
        if (Math.hypot(atoms[i].x - atoms[j].x, atoms[i].y - atoms[j].y) < 12) {
          warnings.push(`Overlapping atoms detected (${atoms[i].el} & ${atoms[j].el}). Try Clean Structure.`);
          break;
        }
      }
    }

    // Rotatable bonds: single, non-ring, non-terminal heavy-atom bonds (excluding amides)
    let rotatableBonds = 0;
    for (const b of bonds) {
      if (b.order !== 1 || ringInfo.ringBondIds.has(b.id)) continue;
      const u = atomById.get(b.a1);
      const v = atomById.get(b.a2);
      if (!u || !v || u.el === 'H' || v.el === 'H') continue;
      const degU = (adj.get(u.id) || []).filter((e) => atomById.get(e.neighborId)?.el !== 'H').length;
      const degV = (adj.get(v.id) || []).filter((e) => atomById.get(e.neighborId)?.el !== 'H').length;
      if (degU > 1 && degV > 1) rotatableBonds++;
    }

    if (ringInfo.compCount > 1) {
      warnings.push(`Canvas contains ${ringInfo.compCount} disconnected fragments.`);
    }
    stereo.warnings.forEach((w) => warnings.push(w));

    const formula = formatFormula(counts, netCharge);
    const functionalGroups = identifyFunctionalGroups(atoms, bonds, adj, ringInfo);

    // Lipinski Rule of 5 Computational Screening
    const violations = [];
    if (mw > 500) violations.push('MW > 500 Da');
    if (logP > 5) violations.push('Est. LogP > 5');
    if (hbd > 5) violations.push('HBD > 5');
    if (hba > 10) violations.push('HBA > 10');

    return {
      empty: false,
      formula,
      counts,
      mw: Number(mw.toFixed(4)),
      exactMass: Number(exactMass.toFixed(4)),
      atomCount: atoms.length + totalImplicitH,
      explicitAtomCount: atoms.length,
      heavyAtomCount,
      bondCount: bonds.length,
      ringCount: ringInfo.ringCount,
      netCharge,
      hbd,
      hba,
      rotatableBonds,
      tpsa: Number(tpsa.toFixed(2)),
      logP: Number(logP.toFixed(2)),
      functionalGroups,
      warnings,
      stereo,
      lipinski: {
        violations,
        passed: violations.length <= 1,
        disclaimer: 'Computational screening estimate (Rule of 5) — not clinical evidence or laboratory proof.',
      },
    };
  }

  /**
   * Parse a chemical formula string like "Ca(OH)2", "Fe2(SO4)3", "C6H12O6" into element counts.
   */
  function parseFormulaString(str) {
    const s = String(str || '').trim().replace(/\s+/g, '');
    if (!s) throw new Error('Enter a chemical formula.');
    let i = 0;
    function parseGroup() {
      const map = {};
      while (i < s.length) {
        if (s[i] === '(' || s[i] === '[') {
          const close = s[i] === '(' ? ')' : ']';
          i++;
          const sub = parseGroup();
          if (s[i] !== close) throw new Error(`Unclosed "${close}" in formula "${str}".`);
          i++;
          const mult = readNum();
          for (const [el, c] of Object.entries(sub)) map[el] = (map[el] || 0) + c * mult;
        } else if (s[i] === ')' || s[i] === ']') {
          break;
        } else if (/[A-Z]/.test(s[i])) {
          let sym = s[i++];
          if (i < s.length && /[a-z]/.test(s[i])) sym += s[i++];
          if (!NS.Elements.getElement(sym)) throw new Error(`Unknown element "${sym}" in "${str}".`);
          const cnt = readNum();
          map[sym] = (map[sym] || 0) + cnt;
        } else {
          throw new Error(`Unexpected character "${s[i]}" in formula "${str}".`);
        }
      }
      return map;
    }
    function readNum() {
      let numStr = '';
      while (i < s.length && /[0-9]/.test(s[i])) numStr += s[i++];
      return numStr ? parseInt(numStr, 10) : 1;
    }
    const counts = parseGroup();
    if (i < s.length) throw new Error(`Unexpected trailing character in "${str}".`);
    let mw = 0;
    let exactMass = 0;
    for (const [el, c] of Object.entries(counts)) {
      const info = NS.Elements.getElement(el);
      mw += info.mass * c;
      exactMass += info.exactMass * c;
    }
    return { counts, mw: Number(mw.toFixed(4)), exactMass: Number(exactMass.toFixed(4)), formatted: formatFormula(counts) };
  }

  /**
   * Exact Rational Gaussian Elimination Chemical Equation Balancer
   * Supports equations like "Fe + O2 -> Fe2O3" or "C3H8 + O2 = CO2 + H2O"
   */
  function balanceEquation(eqStr) {
    const clean = String(eqStr || '').replace(/→|=>|==/g, '=').replace(/->/g, '=');
    const sides = clean.split('=');
    if (sides.length !== 2) throw new Error('Use "->" or "=" to separate reactants and products (e.g., Fe + O2 -> Fe2O3).');

    const leftTerms = sides[0].split('+').map((t) => t.trim().replace(/^\d+\s*/, '')).filter(Boolean);
    const rightTerms = sides[1].split('+').map((t) => t.trim().replace(/^\d+\s*/, '')).filter(Boolean);
    if (!leftTerms.length || !rightTerms.length) throw new Error('Provide at least one reactant and one product.');

    const allTerms = [...leftTerms, ...rightTerms];
    const parsed = allTerms.map((t) => parseFormulaString(t).counts);
    const elems = Array.from(new Set(parsed.flatMap((c) => Object.keys(c))));
    const nCols = allTerms.length;
    const nRows = elems.length;

    const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { const t = b; b = a % b; a = t; } return a || 1; };
    const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);
    const mkFrac = (n, d = 1) => {
      if (d < 0) { n = -n; d = -d; }
      const g = gcd(n, d);
      return [n / g, d / g];
    };
    const subF = (a, b) => mkFrac(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
    const mulF = (a, b) => mkFrac(a[0] * b[0], a[1] * b[1]);
    const divF = (a, b) => mkFrac(a[0] * b[1], a[1] * b[0]);

    // Build matrix A (rows = elements, cols = species; reactants +, products -)
    const M = elems.map((el) =>
      allTerms.map((_, j) => mkFrac((j < leftTerms.length ? 1 : -1) * (parsed[j][el] || 0), 1))
    );

    // RREF
    let pivotRow = 0;
    const pivotCols = [];
    for (let col = 0; col < nCols && pivotRow < nRows; col++) {
      let r = pivotRow;
      while (r < nRows && M[r][col][0] === 0) r++;
      if (r === nRows) continue;
      [M[pivotRow], M[r]] = [M[r], M[pivotRow]];
      const pv = M[pivotRow][col];
      for (let c = col; c < nCols; c++) M[pivotRow][c] = divF(M[pivotRow][c], pv);
      for (let row = 0; row < nRows; row++) {
        if (row === pivotRow || M[row][col][0] === 0) continue;
        const factor = M[row][col];
        for (let c = col; c < nCols; c++) M[row][c] = subF(M[row][c], mulF(factor, M[pivotRow][c]));
      }
      pivotCols.push(col);
      pivotRow++;
    }

    const freeCols = [];
    for (let c = 0; c < nCols; c++) if (!pivotCols.includes(c)) freeCols.push(c);
    if (freeCols.length !== 1) {
      throw new Error('Equation has no unique integer balance (check element symbols on both sides).');
    }

    const freeCol = freeCols[0];
    const sol = Array(nCols).fill(null).map(() => mkFrac(0, 1));
    sol[freeCol] = mkFrac(1, 1);
    pivotCols.forEach((pc, r) => {
      sol[pc] = mkFrac(-M[r][freeCol][0], M[r][freeCol][1]);
    });

    let commonDen = 1;
    for (const f of sol) commonDen = lcm(commonDen, f[1]);
    let coeffs = sol.map((f) => Math.round((f[0] * commonDen) / f[1]));
    if (coeffs.some((c) => c <= 0)) {
      if (coeffs.every((c) => c < 0)) coeffs = coeffs.map((c) => -c);
      else throw new Error('Could not find strictly positive stoichiometric coefficients.');
    }
    const gAll = coeffs.reduce((a, b) => gcd(a, b));
    coeffs = coeffs.map((c) => c / gAll);

    const fmtSide = (terms, offset) =>
      terms.map((t, i) => {
        const k = coeffs[offset + i];
        return (k > 1 ? `${k} ` : '') + parseFormulaString(t).formatted.html;
      }).join(' + ');

    return {
      coefficients: coeffs,
      left: leftTerms.map((t, i) => ({ formula: t, coeff: coeffs[i] })),
      right: rightTerms.map((t, i) => ({ formula: t, coeff: coeffs[leftTerms.length + i] })),
      html: `${fmtSide(leftTerms, 0)} &rarr; ${fmtSide(rightTerms, leftTerms.length)}`,
    };
  }

  /**
   * Build an interactive SVG NMR Spectrum from experimental or estimated peaks.
   */
  function renderNmrSpectrumSvg(peaks, nucleus = '1H') {
    const is13C = nucleus === '13C';
    const maxPpm = is13C ? 220 : 12;
    const W = 540, H = 190, padL = 24, padR = 24, baseY = 154;
    const xFor = (ppm) => padL + ((maxPpm - Math.max(0, Math.min(maxPpm, ppm))) / maxPpm) * (W - padL - padR);

    let ticks = '';
    const step = is13C ? 20 : 1;
    for (let p = 0; p <= maxPpm; p += step) {
      const x = xFor(p);
      ticks += `<line x1="${x.toFixed(1)}" y1="${baseY}" x2="${x.toFixed(1)}" y2="${baseY + 5}" stroke="#737B89" stroke-width="1"/>`;
      ticks += `<text x="${x.toFixed(1)}" y="${baseY + 18}" text-anchor="middle" font-size="9.5" fill="#737B89" font-family="Inter, sans-serif">${p}</text>`;
    }

    let lines = '';
    for (const pk of peaks || []) {
      const ppm = Number(pk.shift);
      if (Number.isNaN(ppm)) continue;
      const x = xFor(ppm);
      const mult = (pk.multiplicity || 's').toLowerCase();
      const integ = Math.max(1, Math.min(9, Number(pk.integration) || 1));
      const h = Math.min(108, 36 + integ * 10);

      // Draw multiplet pattern cleanly
      const subPeaks = mult === 'd' ? [[-2, 0.9], [2, 0.9]]
        : mult === 't' ? [[-3.5, 0.55], [0, 1], [3.5, 0.55]]
        : mult === 'q' ? [[-4.5, 0.4], [-1.5, 1], [1.5, 1], [4.5, 0.4]]
        : mult === 'm' ? [[-4, 0.5], [-2, 0.85], [0, 1], [2, 0.8], [4, 0.45]]
        : [[0, 1]];

      for (const [dx, frac] of subPeaks) {
        lines += `<line x1="${(x + dx).toFixed(1)}" y1="${baseY}" x2="${(x + dx).toFixed(1)}" y2="${(baseY - h * frac).toFixed(1)}" stroke="${is13C ? '#168C83' : '#6757D9'}" stroke-width="1.8" stroke-linecap="round"/>`;
      }
      lines += `<text x="${x.toFixed(1)}" y="${(baseY - h - 6).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="600" fill="#171A22" font-family="Inter, sans-serif">${ppm.toFixed(2)}</text>`;
    }

    return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${nucleus} NMR spectrum">
      <rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#FFFFFF" stroke="#E7E9EF"/>
      <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="#171A22" stroke-width="1.3"/>
      ${ticks}${lines}
      <text x="${W / 2}" y="${H - 4}" text-anchor="middle" font-size="9.5" fill="#737B89" font-family="Inter, sans-serif">Chemical Shift δ (ppm) — ${is13C ? '¹³C NMR' : '¹H NMR'}</text>
    </svg>`;
  }

  /**
   * Clearly-labeled Heuristic NMR Shift Estimates from current graph (never presented as experimental!)
   */
  function estimateNmrPeaks(atoms, bonds, nucleus = '1H') {
    if (!atoms?.length) return [];
    const adj = NS.MolGraph.buildAdjacency({ atoms, bonds });
    const ringInfo = NS.MolGraph.perceiveRings(atoms, bonds);
    const atomById = new Map(atoms.map((a) => [a.id, a]));
    const peaks = [];

    for (const a of atoms) {
      if (a.el !== 'C') continue;
      const edges = adj.get(a.id) || [];
      const impH = NS.MolGraph.getImplicitHydrogens(a, adj);
      const hasO = edges.some((e) => atomById.get(e.neighborId)?.el === 'O');
      const hasCeqO = edges.some((e) => e.bond.order === 2 && atomById.get(e.neighborId)?.el === 'O');
      const isArom = ringInfo.ringAtomIds.has(a.id) && edges.some((e) => e.bond.order === 2 || e.bond.order === 4);

      if (nucleus === '13C') {
        const shift = hasCeqO ? 174.5 : isArom ? 128.4 : hasO ? 62.1 : 24.8;
        peaks.push({ shift, integration: 1, multiplicity: 's', jHz: '', note: hasCeqO ? 'Est. Carbonyl C' : isArom ? 'Est. Aromatic C' : hasO ? 'Est. C–O' : 'Est. Aliphatic C' });
      } else if (impH > 0) {
        const shift = hasCeqO ? 9.8 : isArom ? 7.32 : hasO ? 3.68 : 1.35;
        peaks.push({ shift, integration: impH, multiplicity: isArom ? 'm' : 's', jHz: isArom ? '7.5' : '', note: isArom ? 'Est. Aromatic H' : hasO ? 'Est. α-O CH' : 'Est. Alkyl CH' });
      }
    }
    return peaks.slice(0, 12);
  }

  /**
   * Structure Comparison & Canonical Fingerprint
   */
  function compareTwoFragments(compA, compB) {
    const a = analyzeMolecule(compA.atoms, compA.bonds);
    const b = analyzeMolecule(compB.atoms, compB.bonds);
    const sameFormula = a.formula.plain === b.formula.plain;
    const sameGraphCounts = a.heavyAtomCount === b.heavyAtomCount && a.bondCount === b.bondCount && a.ringCount === b.ringCount;
    return {
      formulaA: a.formula.plain,
      formulaB: b.formula.plain,
      sameFormula,
      likelyDuplicate: sameFormula && sameGraphCounts && Math.abs(a.tpsa - b.tpsa) < 0.01,
      mwDiff: Number((b.mw - a.mw).toFixed(4)),
    };
  }

  /**
   * Deterministic, Scientifically Honest Local Chemistry Assistant
   * Never invents references, never claims experimental proof, never silently alters canvas.
   */
  function askLocalAssistant(question, scene) {
    const q = String(question || '').trim().toLowerCase();
    const comps = NS.MolGraph.getConnectedComponents(scene);
    const analysis = analyzeMolecule(scene.atoms, scene.bonds);

    if (!scene.atoms.length) {
      return {
        answer: 'Your canvas is currently empty. Insert a template (e.g., Benzene, Aspirin, or Glucose) from the Templates tab or draw atoms on the canvas, and I can explain its formula, functional groups, connectivity, or calculation steps.',
        sourceType: 'Local deterministic analysis',
      };
    }

    if (q.includes('functional') || q.includes('group')) {
      const fgs = analysis.functionalGroups;
      return {
        answer: fgs.length
          ? `Identified functional groups from your drawn molecular graph: ${fgs.join(', ')}. (Calculated from explicit atom connectivity and bond orders.)`
          : 'No heteroatom functional groups were detected — your structure currently consists of a hydrocarbon skeleton.',
        sourceType: 'Calculated from molecular graph',
      };
    }

    if (q.includes('formula') || q.includes('weight') || q.includes('mass')) {
      return {
        answer: `Current structure formula: ${analysis.formula.plain}. IUPAC Molecular Weight: ${analysis.mw.toFixed(2)} g/mol (Monoisotopic Exact Mass: ${analysis.exactMass.toFixed(4)} Da) across ${analysis.heavyAtomCount} heavy atoms, ${analysis.bondCount} bonds, and ${analysis.ringCount} ring(s).`,
        sourceType: 'Calculated using IUPAC atomic masses',
      };
    }

    if (q.includes('reaction') || q.includes('arrow')) {
      const nArr = (scene.arrows || []).length;
      return {
        answer: nArr > 0
          ? `Your canvas contains ${nArr} reaction arrow(s) and ${comps.length} molecular fragment(s). Structures to the left of an arrow are treated as reactants and structures to the right as products. Note: drawn reaction schemes are not experimentally validated.`
          : 'No reaction arrow is on the canvas yet. Select the Reaction Arrow tool in the toolbar or load a Reaction template from the left sidebar to build a scheme.',
        sourceType: 'Scene graph inspection',
      };
    }

    if (q.includes('lipinski') || q.includes('adme') || q.includes('drug')) {
      return {
        answer: `Computational Lipinski screening (not clinical evidence): MW ${analysis.mw.toFixed(1)} Da, Est. LogP ${analysis.logP}, HBD ${analysis.hbd}, HBA ${analysis.hba}, TPSA ${analysis.tpsa} Å², Rotatable bonds ${analysis.rotatableBonds}. ${analysis.lipinski.violations.length ? `Rule alerts: ${analysis.lipinski.violations.join(', ')}.` : '0 Lipinski Rule-of-5 violations.'}`,
        sourceType: 'Model-based computational estimate',
      };
    }

    return {
      answer: `Structure summary (${analysis.formula.plain}, MW ${analysis.mw.toFixed(2)} g/mol): ${comps.length} molecule(s), ${analysis.ringCount} ring(s), ${analysis.functionalGroups.length ? `functional groups: ${analysis.functionalGroups.join(', ')}` : 'hydrocarbon framework'}. ${analysis.warnings.length ? `Validation notes: ${analysis.warnings[0]}` : 'No valence warnings detected.'} Ask me about functional groups, molecular weight, Lipinski screening, or reaction notation.`,
      sourceType: 'Calculated locally (zero external transmission)',
    };
  }

  NS.Analysis = {
    formatFormula,
    identifyFunctionalGroups,
    analyzeMolecule,
    parseFormulaString,
    balanceEquation,
    renderNmrSpectrumSvg,
    estimateNmrPeaks,
    compareTwoFragments,
    askLocalAssistant,
  };
})(typeof window !== 'undefined' ? window : globalThis);

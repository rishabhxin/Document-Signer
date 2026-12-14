(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});
  const $ = (id) => document.getElementById(id);

  /* ---------- Scientifically Plausible 3D Molecular Coordinates ---------- */
  // Caffeine (C8H10N4O2) — Fused pyrimidinedione + imidazole ring + 2 carbonyl O + 3 methyl C
  const CAFFEINE_3D = {
    atoms: [
      { el: 'N', x: -1.32, y: 0.72, z: 0.05 },   // 0 N1
      { el: 'C', x: -1.36, y: -0.66, z: -0.04 }, // 1 C2(=O)
      { el: 'N', x: -0.18, y: -1.35, z: -0.06 }, // 2 N3
      { el: 'C', x: 0.98, y: -0.64, z: 0.02 },   // 3 C4
      { el: 'C', x: 1.02, y: 0.74, z: 0.08 },    // 4 C5
      { el: 'C', x: -0.14, y: 1.49, z: 0.10 },   // 5 C6(=O)
      { el: 'N', x: 2.34, y: 1.12, z: 0.14 },    // 6 N7
      { el: 'C', x: 3.04, y: -0.02, z: 0.10 },   // 7 C8
      { el: 'N', x: 2.25, y: -1.11, z: 0.02 },   // 8 N9
      { el: 'O', x: -2.44, y: -1.26, z: -0.11 }, // 9 O2
      { el: 'O', x: -0.18, y: 2.71, z: 0.18 },   // 10 O6
      { el: 'C', x: -2.56, y: 1.48, z: 0.14 },   // 11 CH3 on N1
      { el: 'C', x: -0.22, y: -2.81, z: -0.18 }, // 12 CH3 on N3
      { el: 'C', x: 2.86, y: 2.48, z: 0.28 },    // 13 CH3 on N7
      { el: 'H', x: 4.11, y: -0.06, z: 0.14 },   // 14 H on C8
    ],
    bonds: [
      [0, 1, 1], [1, 2, 1], [2, 3, 1], [3, 4, 2], [4, 5, 1], [5, 0, 1],
      [4, 6, 1], [6, 7, 1], [7, 8, 2], [8, 3, 1],
      [1, 9, 2], [5, 10, 2], [0, 11, 1], [2, 12, 1], [6, 13, 1], [7, 14, 1],
    ],
  };

  // Ethanol (C2H6O) — Clean tetrahedral 3D geometry for Bento Visualisation Card
  const ETHANOL_3D = {
    atoms: [
      { el: 'C', x: -1.25, y: -0.25, z: 0.0 },
      { el: 'C', x: 0.18, y: 0.25, z: 0.0 },
      { el: 'O', x: 1.08, y: -0.82, z: 0.22 },
      { el: 'H', x: 1.96, y: -0.46, z: 0.24 },
      { el: 'H', x: -1.94, y: 0.58, z: 0.18 },
      { el: 'H', x: -1.42, y: -0.98, z: 0.80 },
      { el: 'H', x: -1.45, y: -0.72, z: -0.96 },
      { el: 'H', x: 0.36, y: 0.98, z: -0.80 },
      { el: 'H', x: 0.36, y: 0.72, z: 0.96 },
    ],
    bonds: [[0, 1, 1], [1, 2, 1], [2, 3, 1], [0, 4, 1], [0, 5, 1], [0, 6, 1], [1, 7, 1], [1, 8, 1]],
  };

  const ATOM_STYLES = {
    C: { fill: '#2D3040', hi: '#6B728A', r: 12 },
    N: { fill: '#477EDB', hi: '#93B8F7', r: 12.5 },
    O: { fill: '#D65D65', hi: '#F5A5AA', r: 12.5 },
    H: { fill: '#47B8B0', hi: '#9EE4DF', r: 8.5 },
  };

  function mount3DMolecule(canvasEl, mol, { scale = 25, autoSpeed = 0.008 } = {}) {
    if (!canvasEl) return;
    let rotY = 0.35, rotX = 0.26, dragging = false, lx = 0, ly = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    canvasEl.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      rotY += (e.clientX - lx) * 0.012;
      rotX += (e.clientY - ly) * 0.012;
      lx = e.clientX; ly = e.clientY;
    });

    function draw() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width > 20) {
        const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
        if (canvasEl.width !== cw || canvasEl.height !== ch) { canvasEl.width = cw; canvasEl.height = ch; }
        const ctx = canvasEl.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, rect.width, rect.height);
        const cx = rect.width / 2, cy = rect.height / 2;
        const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
        const cosX = Math.cos(rotX), sinX = Math.sin(rotX);

        const proj = mol.atoms.map((a, idx) => {
          const x1 = a.x * cosY + a.z * sinY;
          const z1 = -a.x * sinY + a.z * cosY;
          const y2 = a.y * cosX - z1 * sinX;
          const z2 = a.y * sinX + z1 * cosX;
          const persp = 1 / (1 - z2 * 0.06);
          return { idx, el: a.el, sx: cx + x1 * scale * persp, sy: cy - y2 * scale * persp, z: z2, persp };
        });

        // Build depth-sorted draw queue (bonds + atoms)
        const queue = [];
        mol.bonds.forEach(([i, j, ord]) => {
          const a = proj[i], b = proj[j];
          queue.push({ type: 'bond', z: (a.z + b.z) / 2 - 0.05, a, b, ord });
        });
        proj.forEach((p) => queue.push({ type: 'atom', z: p.z, p }));
        queue.sort((u, v) => u.z - v.z);

        for (const item of queue) {
          if (item.type === 'bond') {
            const { a, b, ord } = item;
            const dx = b.sx - a.sx, dy = b.sy - a.sy, d = Math.hypot(dx, dy) || 1;
            const nx = -dy / d, ny = dx / d;
            ctx.strokeStyle = 'rgba(73, 59, 170, 0.38)';
            ctx.lineCap = 'round';
            if (ord === 2) {
              ctx.lineWidth = 2.6;
              [-2.8, 2.8].forEach((off) => {
                ctx.beginPath();
                ctx.moveTo(a.sx + nx * off, a.sy + ny * off);
                ctx.lineTo(b.sx + nx * off, b.sy + ny * off);
                ctx.stroke();
              });
            } else {
              ctx.lineWidth = 3.2;
              ctx.beginPath();
              ctx.moveTo(a.sx, a.sy);
              ctx.lineTo(b.sx, b.sy);
              ctx.stroke();
            }
          } else {
            const { p } = item;
            const st = ATOM_STYLES[p.el] || ATOM_STYLES.C;
            const r = st.r * p.persp * (scale / 25);
            const g = ctx.createRadialGradient(p.sx - r * 0.32, p.sy - r * 0.32, r * 0.12, p.sx, p.sy, r);
            g.addColorStop(0, st.hi);
            g.addColorStop(1, st.fill);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `700 ${Math.max(8, Math.round(r * 0.78))}px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.el, p.sx, p.sy + 0.5);
          }
        }
        ctx.restore();
      }
      if (!dragging && !reduced) rotY += autoSpeed;
      if (!$('ocLandingView')?.classList.contains('op-hidden') && !$('ocLandingView')?.classList.contains('oc-hidden')) {
        requestAnimationFrame(draw);
      } else {
        setTimeout(() => requestAnimationFrame(draw), 400);
      }
    }
    requestAnimationFrame(draw);
  }

  /* ---------- Interactive Product Showcase (Uses Real OpenChem Engine!) ---------- */
  const SHOWCASE_MOLS = [
    { id: 'tpl-aspirin', label: 'Aspirin', formula: 'C₉H₈O₄', smiles: 'CC(=O)Oc1ccccc1C(=O)O' },
    { id: 'tpl-caffeine', label: 'Caffeine', formula: 'C₈H₁₀N₄O₂', smiles: 'Cn1cnc2c1c(=O)n(C)c(=O)n2C' },
    { id: 'tpl-glucose', label: 'D-Glucose', formula: 'C₆H₁₂O₆', smiles: 'OCC1OC(O)C(O)C(O)C1O' },
    { id: 'tpl-benzene', label: 'Benzene', formula: 'C₆H₆', smiles: 'c1ccccc1' },
  ];

  function renderPreviewSvgFromScene(scene) {
    if (!scene?.atoms?.length) return '';
    const aMap = new Map(scene.atoms.map((a) => [a.id, a]));
    const adj = NS.MolGraph.buildAdjacency(scene);
    const xs = scene.atoms.map((a) => a.x), ys = scene.atoms.map((a) => a.y);
    const minX = Math.min(...xs) - 42, maxX = Math.max(...xs) + 42;
    const minY = Math.min(...ys) - 42, maxY = Math.max(...ys) + 42;
    const w = Math.max(220, maxX - minX), h = Math.max(160, maxY - minY);
    let prim = '';

    for (const b of scene.bonds || []) {
      const u = aMap.get(b.a1), v = aMap.get(b.a2);
      if (!u || !v) continue;
      const dx = v.x - u.x, dy = v.y - u.y, d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      if (b.order === 2 || b.order === 4) {
        const dash = b.order === 4 ? ' stroke-dasharray="4 3"' : '';
        prim += `<line x1="${(u.x + nx * 2.8).toFixed(1)}" y1="${(u.y + ny * 2.8).toFixed(1)}" x2="${(v.x + nx * 2.8).toFixed(1)}" y2="${(v.y + ny * 2.8).toFixed(1)}" stroke="#20212B" stroke-width="2" stroke-linecap="round"/>`;
        prim += `<line x1="${(u.x - nx * 2.8).toFixed(1)}" y1="${(u.y - ny * 2.8).toFixed(1)}" x2="${(v.x - nx * 2.8).toFixed(1)}" y2="${(v.y - ny * 2.8).toFixed(1)}" stroke="#6756D9" stroke-width="1.8"${dash} stroke-linecap="round"/>`;
      } else {
        prim += `<line x1="${u.x}" y1="${u.y}" x2="${v.x}" y2="${v.y}" stroke="#20212B" stroke-width="2" stroke-linecap="round"/>`;
      }
    }

    for (const ar of scene.arrows || []) {
      const mx = (ar.x1 + ar.x2) / 2, my = (ar.y1 + ar.y2) / 2;
      prim += `<line x1="${ar.x1}" y1="${ar.y1}" x2="${ar.x2}" y2="${ar.y2}" stroke="#6756D9" stroke-width="2.4" stroke-linecap="round"/>`;
      prim += `<polyline points="${ar.x2 - 9},${ar.y2 - 5} ${ar.x2},${ar.y2} ${ar.x2 - 9},${ar.y2 + 5}" fill="none" stroke="#6756D9" stroke-width="2.4" stroke-linecap="round"/>`;
      if (ar.aboveText) prim += `<text x="${mx}" y="${my - 11}" text-anchor="middle" font-size="11" font-weight="700" fill="#6756D9" font-family="Inter, sans-serif">${ar.aboveText}</text>`;
      if (ar.belowText) prim += `<text x="${mx}" y="${my + 19}" text-anchor="middle" font-size="10.5" fill="#777987" font-family="Inter, sans-serif">${ar.belowText}</text>`;
    }

    for (const a of scene.atoms) {
      if (a.el === 'C' && (adj.get(a.id) || []).length >= 2) continue;
      const elInfo = NS.Elements.getElement(a.el);
      const col = elInfo ? elInfo.color : '#20212B';
      const impH = NS.MolGraph.getImplicitHydrogens(a, adj);
      const lbl = a.el + (impH > 0 ? (impH === 1 ? 'H' : `H${impH}`) : '');
      prim += `<rect x="${(a.x - 13).toFixed(1)}" y="${(a.y - 9).toFixed(1)}" width="26" height="18" rx="5" fill="#FFFFFF"/>`;
      prim += `<text x="${a.x}" y="${(a.y + 4.5).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${col}" font-family="Inter, sans-serif">${lbl}</text>`;
    }

    return `<svg viewBox="${minX.toFixed(1)} ${minY.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}" width="100%" height="265" xmlns="http://www.w3.org/2000/svg">${prim}</svg>`;
  }

  function initShowcase() {
    let activeTab = 'editor'; // editor | reaction | nmr
    let activeMolIdx = 0;

    const render = () => {
      document.querySelectorAll('[data-sc-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.scTab === activeTab));
      const mol = SHOWCASE_MOLS[activeMolIdx] || SHOWCASE_MOLS[0];
      const leftEl = $('ocScLeft'), canvasEl = $('ocScCanvas'), rightEl = $('ocScRight'), labelEl = $('ocScFileLabel');
      if (!leftEl || !canvasEl || !rightEl) return;

      if (activeTab === 'reaction') {
        const tpl = NS.Templates.getById('tpl-rxn-esterification');
        const scene = NS.Templates.instantiateTemplate(tpl, { centerX: 340, centerY: 160 });
        if (labelEl) labelEl.textContent = 'Reaction Designer · Fischer Esterification';
        leftEl.innerHTML = `<span class="oc-pill is-teal" style="margin-bottom:4px">Scheme</span>
          <button type="button" class="oc-sc-mol-btn is-active"><span>Fischer Ester.</span></button>
          <button type="button" class="oc-sc-mol-btn" data-sc-open-tpl="tpl-rxn-hydrogenation"><span>Hydrogenation ↗</span></button>
          <button type="button" class="oc-sc-mol-btn" data-sc-open-tpl="tpl-rxn-sn2"><span>SN2 Substit. ↗</span></button>`;
        canvasEl.innerHTML = renderPreviewSvgFromScene(scene);
        rightEl.innerHTML = `
          <div class="oc-sc-metric"><span>Reaction Type</span><strong>Equilibrium Esterification</strong></div>
          <div class="oc-sc-metric"><span>Catalyst / Solvent</span><strong>H₂SO₄ · Ethanol</strong></div>
          <div class="oc-sc-metric"><span>Conditions</span><strong>Reflux, 78 °C · 82%</strong></div>
          <button type="button" class="oc-btn op-btn-sm oc-btn-primary" id="ocScLaunchCur" style="margin-top:auto">Edit Reaction in Workspace →</button>`;
        $('ocScLaunchCur')?.addEventListener('click', () => openTemplateInEditor('tpl-rxn-esterification'));
        leftEl.querySelectorAll('[data-sc-open-tpl]').forEach((b) => b.addEventListener('click', () => openTemplateInEditor(b.dataset.scOpenTpl)));
        return;
      }

      const parsed = NS.Formats.parseSmiles(mol.smiles);
      const scene = { atoms: parsed.atoms, bonds: parsed.bonds, arrows: [], brackets: [] };
      const an = NS.Analysis.analyzeMolecule(scene.atoms, scene.bonds);

      leftEl.innerHTML = `<span class="oc-pill" style="margin-bottom:4px">Structures</span>` +
        SHOWCASE_MOLS.map((m, i) => `<button type="button" class="oc-sc-mol-btn${i === activeMolIdx ? ' is-active' : ''}" data-sc-mol="${i}"><span>${m.label}</span><small>${m.formula}</small></button>`).join('');
      leftEl.querySelectorAll('[data-sc-mol]').forEach((b) => b.addEventListener('click', () => { activeMolIdx = Number(b.dataset.scMol); render(); }));

      if (activeTab === 'nmr') {
        if (labelEl) labelEl.textContent = `¹H NMR Workbench (Heuristic Estimate) · ${mol.label}`;
        const peaks = NS.Analysis.estimateNmrPeaks(scene.atoms, scene.bonds, '1H');
        canvasEl.innerHTML = `<div style="width:100%;max-width:520px">${NS.Analysis.renderNmrSpectrumSvg(peaks, '1H')}<p style="margin:6px 0 0;font-size:11px;color:var(--oc-muted);text-align:center">Heuristic shift estimates from live molecular graph — not experimental measurements.</p></div>`;
      } else {
        if (labelEl) labelEl.textContent = `Molecular Structure Editor · ${mol.label}`;
        canvasEl.innerHTML = renderPreviewSvgFromScene(scene);
      }

      rightEl.innerHTML = `
        <div class="oc-sc-metric"><span>Molecular Formula</span><strong>${an.formula.html}</strong></div>
        <div class="oc-sc-metric"><span>IUPAC Mol. Weight</span><strong>${an.mw.toFixed(2)} g/mol</strong></div>
        <div class="oc-sc-metric"><span>Exact Mass / TPSA</span><strong>${an.exactMass.toFixed(4)} Da · ${an.tpsa} Å²</strong></div>
        <div class="oc-sc-metric"><span>Functional Groups</span><strong>${an.functionalGroups.slice(0, 2).join(', ') || 'Hydrocarbon'}</strong></div>
        <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocScLaunchCur" style="margin-top:auto">Open ${mol.label} in Editor →</button>`;
      $('ocScLaunchCur')?.addEventListener('click', () => openTemplateInEditor(mol.id));
    };

    document.querySelectorAll('[data-sc-tab]').forEach((b) => b.addEventListener('click', () => { activeTab = b.dataset.scTab; render(); }));
    render();
  }

  async function openTemplateInEditor(tplId) {
    const tpl = NS.Templates.getById(tplId);
    if (!tpl) return NS.App.navigate('/open-chem/editor');
    const proj = await NS.Storage.createProject({ title: tpl.title, scene: NS.Templates.instantiateTemplate(tpl) });
    NS.App.navigate(`/open-chem/editor/${proj.id}`);
  }

  /* ---------- Connected Chemical Formats Interactive Arc (Reference 00:07–00:10) ---------- */
  const FORMAT_TILES = [
    { code: 'MOL', sub: 'V2000', title: 'MDL Molfile (MOL V2000)', desc: 'Import and export 2D coordinates, bond orders, wedge/hash stereochemistry, formal charges and isotopes.' },
    { code: 'SDF', sub: 'Multi-Record', title: 'Structure Data File (SDF)', desc: 'Batch import and export multi-molecule libraries with embedded formula, molecular weight and SMILES fields.' },
    { code: 'SMILES', sub: 'Graph String', title: 'SMILES Notation', desc: 'Chemistry-aware ring and branch parser with 2D coordinate generation and canonical DFS serialization.' },
    { code: 'InChI', sub: 'PubChem', title: 'IUPAC InChI Lookup', desc: 'Explicit user-initiated compound resolution and structure retrieval via PubChem PUG REST API.' },
    { code: 'RXN', sub: 'Reactions', title: 'MDL Reaction File (RXN V2000)', desc: 'Export and re-import complete reactant and product schemes cleanly across chemistry workflows.' },
    { code: 'CDXML', sub: 'XML Schema', title: 'ChemDraw XML (CDXML)', desc: 'Preserve atom coordinates, element numbers, charges and bond display styles in standard XML.' },
  ];

  function initFormatsArc() {
    const arc = $('ocFmtArc'), detail = $('ocFmtDetail');
    if (!arc || !detail) return;
    let idx = 2; // Start centred on SMILES

    const render = () => {
      arc.innerHTML = FORMAT_TILES.map((f, i) => `
        <button type="button" class="oc-fmt-tile${i === idx ? ' is-active' : ''}" data-fmt-i="${i}" aria-pressed="${i === idx}">
          <span class="oc-fmt-badge-code">${f.code}</span>
          <small>${f.sub}</small>
        </button>
      `).join('');
      const cur = FORMAT_TILES[idx];
      detail.innerHTML = `<strong>${cur.title}</strong><span>${cur.desc}</span>`;
      arc.querySelectorAll('[data-fmt-i]').forEach((b) => b.addEventListener('click', () => { idx = Number(b.dataset.fmtI); render(); }));
    };
    render();
  }

  /* ---------- Editorial Chemistry Use-Case Deck (Reference 00:11–00:14 — Zero Fake Quotes!) ---------- */
  const USE_CASES = [
    { badge: 'Organic Synthesis', title: 'Design Multi-Step Reaction Schemes', body: 'Draw reactants and products, add forward, reversible or equilibrium arrows, annotate catalysts, solvents and temperatures, and export crisp SVG, PNG or RXN files.', tpl: 'tpl-rxn-esterification', cta: 'Open Synthesis Example →' },
    { badge: 'Medicinal Chemistry', title: 'Instant Molecular Descriptors & Screening', body: 'Inspect Hill formula, IUPAC molecular weight, monoisotopic exact mass, HBD/HBA, rotatable bonds, TPSA and Rule-of-5 screening live as you edit every bond.', tpl: 'tpl-aspirin', cta: 'Analyse Aspirin Structure →' },
    { badge: 'Lab Documentation', title: 'Pair Structures with Experiment Notes & NMR', body: 'Record experimental ¹H and ¹³C NMR peaks, format subscripted equations in the Notes panel, and export a combined PDF lab sheet directly from your browser.', tpl: 'tpl-caffeine', cta: 'Explore Caffeine in Editor →' },
    { badge: 'Teaching & Study', title: 'Interactive Templates & 118-Element Periodic Table', body: 'Start from editable organic, biochemistry, inorganic and polymer templates or click any element in the interactive periodic table to build structures in seconds.', tpl: 'tpl-glucose', cta: 'Open D-Glucose Template →' },
  ];

  function initUseCaseDeck() {
    const wrap = $('ocDeckWrap');
    if (!wrap) return;
    let idx = 0;

    const render = () => {
      const prevIdx = (idx - 1 + USE_CASES.length) % USE_CASES.length;
      const nextIdx = (idx + 1) % USE_CASES.length;
      const cur = USE_CASES[idx], prev = USE_CASES[prevIdx], next = USE_CASES[nextIdx];
      wrap.innerHTML = `
        <div class="oc-deck-side-card is-left" data-deck-go="${prevIdx}">
          <span class="oc-pill" style="width:fit-content">${prev.badge}</span>
          <strong>${prev.title}</strong>
          <span>${prev.body.slice(0, 74)}…</span>
        </div>
        <article class="oc-deck-main-card">
          <span class="oc-pill is-teal">${cur.badge}</span>
          <h3>${cur.title}</h3>
          <p>${cur.body}</p>
          <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocDeckTryBtn">${cur.cta}</button>
        </article>
        <div class="oc-deck-side-card is-right" data-deck-go="${nextIdx}">
          <span class="oc-pill" style="width:fit-content">${next.badge}</span>
          <strong>${next.title}</strong>
          <span>${next.body.slice(0, 74)}…</span>
        </div>
      `;
      wrap.querySelectorAll('[data-deck-go]').forEach((el) => el.addEventListener('click', () => { idx = Number(el.dataset.deckGo); render(); }));
      $('ocDeckTryBtn')?.addEventListener('click', () => openTemplateInEditor(cur.tpl));
    };

    $('ocDeckPrev')?.addEventListener('click', () => { idx = (idx - 1 + USE_CASES.length) % USE_CASES.length; render(); });
    $('ocDeckNext')?.addEventListener('click', () => { idx = (idx + 1) % USE_CASES.length; render(); });
    render();
  }

  /* ---------- Floating Nav Scroll Elevation & Dropdowns ---------- */
  function initNavInteractions() {
    const pill = $('ocNavPill');
    if (pill) {
      window.addEventListener('scroll', () => {
        pill.classList.toggle('is-scrolled', window.scrollY > 18);
      }, { passive: true });
    }
    const drops = Array.from(document.querySelectorAll('.oc-nav-drop'));
    const closeDrops = () => drops.forEach((d) => {
      d.classList.remove('is-open');
      const m = d.querySelector('.oc-nav-drop-menu');
      if (m) m.hidden = true;
      d.querySelector('.oc-nav-drop-btn')?.setAttribute('aria-expanded', 'false');
    });
    drops.forEach((d) => {
      const btn = d.querySelector('.oc-nav-drop-btn');
      const menu = d.querySelector('.oc-nav-drop-menu');
      if (!btn || !menu) return;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = menu.hidden;
        closeDrops();
        menu.hidden = !willOpen;
        d.classList.toggle('is-open', willOpen);
        btn.setAttribute('aria-expanded', String(willOpen));
      });
      menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeDrops));
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.oc-nav-drop')) closeDrops(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrops(); });
  }

  function initLanding() {
    mount3DMolecule($('ocHeroMolCanvas'), CAFFEINE_3D, { scale: 23, autoSpeed: 0.007 });
    mount3DMolecule($('ocBento3DCanvas'), ETHANOL_3D, { scale: 28, autoSpeed: 0.01 });
    initShowcase();
    initFormatsArc();
    initUseCaseDeck();
    initNavInteractions();
  }

  document.addEventListener('DOMContentLoaded', initLanding);
})(typeof window !== 'undefined' ? window : globalThis);

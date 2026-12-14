(function (root) {
  'use strict';

  const OP = (root.OpenPhysics = root.OpenPhysics || {});
  const $ = (id) => document.getElementById(id);

  const state = {
    route: 'landing', // landing | workspace | simulations | labs | calculators | solver | graphs | formulas | vectors | units | saved
    activeSimId: 'sim-projectile',
    simCat: 'All',
    simRunning: true,
    simDark: false,
    simParams: {},
    simRuntime: null,
    activeCalcId: 'calc-projectile',
    calcCat: 'All',
    activeLabId: 'lab-gravity',
    labRows: [],
    formulaSubj: 'All',
    formulaQuery: '',
    vecA: { x: 4, y: 3, z: 0 },
    vecB: { x: -2, y: 4, z: 0 },
    vecOp: 'add',
    vec3D: false,
    graphCfg: { title: 'Position–Time (Uniform Accel.)', xLabel: 'Time t (s)', yLabel: 'Position x (m)', fnExpr: '2*x + 0.5*3*x^2', fn2Expr: '', csvText: '0, 0\n2, 10\n4, 32\n6, 66\n8, 112', xMin: 0, xMax: 10, showTrend: true },
  };

  let simRafId = null;
  let lastFrameTs = 0;
  let heroRafId = null;
  let heroT = 0;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('opToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  /* =========================================================================
     1. SPA ROUTER (/open-physics, /workspace, /simulations, /labs, /calculators, /solver, /graphs, /formulas)
     ========================================================================= */
  function parseRoute(pathname) {
    const clean = String(pathname || '/open-physics').replace(/\/+$/, '') || '/open-physics';
    const map = {
      '/open-physics/workspace': 'workspace',
      '/open-physics/simulations': 'simulations',
      '/open-physics/labs': 'labs',
      '/open-physics/calculators': 'calculators',
      '/open-physics/solver': 'solver',
      '/open-physics/graphs': 'graphs',
      '/open-physics/formulas': 'formulas',
      '/open-physics/vectors': 'vectors',
      '/open-physics/units': 'units',
      '/open-physics/saved': 'saved',
    };
    for (const [suffix, view] of Object.entries(map)) {
      if (clean.endsWith(suffix)) return view;
    }
    return 'landing';
  }

  function navigate(path, opts = {}) {
    if (opts.simId) state.activeSimId = opts.simId;
    if (opts.calcId) state.activeCalcId = opts.calcId;
    if (opts.labId) { state.activeLabId = opts.labId; state.labRows = []; }
    if (window.location.protocol !== 'file:') {
      window.history.pushState({}, '', path);
    }
    handleRoute(path);
  }

  function stopSimLoop() {
    if (simRafId) { cancelAnimationFrame(simRafId); simRafId = null; }
  }

  function stopHeroLoop() {
    if (heroRafId) { cancelAnimationFrame(heroRafId); heroRafId = null; }
  }

  function closeWsDrawer() {
    $('opWsSide')?.classList.remove('is-open');
    if ($('opWsScrim')) $('opWsScrim').hidden = true;
    if ($('opMobMoreSheet')) $('opMobMoreSheet').hidden = true;
    if ($('opMobMoreBg')) $('opMobMoreBg').hidden = true;
  }

  function handleRoute(overridePath = null) {
    const view = parseRoute(overridePath !== null ? overridePath : window.location.pathname);
    state.route = view;
    closeWsDrawer();
    stopSimLoop();

    const lp = $('opLandingView');
    const ws = $('opWorkspaceView');

    if (view === 'landing') {
      ws.classList.add('op-hidden');
      lp.classList.remove('op-hidden');
      startHeroLivePreview();
      return;
    }

    stopHeroLoop();
    lp.classList.add('op-hidden');
    ws.classList.remove('op-hidden');

    document.querySelectorAll('[data-ws-route]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.wsRoute === view);
    });
    document.querySelectorAll('[data-mob-route]').forEach((b) => {
      const mr = b.dataset.mobRoute;
      const act = mr === view || (mr === 'tools' && ['calculators', 'solver', 'graphs', 'vectors', 'units'].includes(view));
      b.classList.toggle('is-active', act);
    });

    if (view === 'workspace') renderDashboard();
    else if (view === 'simulations') renderSimulationsView();
    else if (view === 'labs') renderLabsView();
    else if (view === 'calculators') renderCalculatorsView();
    else if (view === 'solver') renderSolverView();
    else if (view === 'graphs') renderGraphsView();
    else if (view === 'formulas') renderFormulasView();
    else if (view === 'vectors') renderVectorsView();
    else if (view === 'units') renderUnitsView();
    else if (view === 'saved') renderSavedView();
  }

  /* =========================================================================
     2. LANDING PAGE LIVE INTERACTIVE PROJECTILE HERO
     ========================================================================= */
  function startHeroLivePreview() {
    const cvs = $('opHeroCanvas');
    if (!cvs) return;
    stopHeroLoop();
    const sim = OP.Simulations.getById('sim-projectile');

    const readHeroParams = () => ({
      v0: Number($('opHeroV0')?.value) || 26,
      angle: Number($('opHeroAng')?.value) || 45,
      h0: 0,
      g: 9.81,
      drag: Number($('opHeroDrag')?.value) || 0,
    });

    let heroParams = readHeroParams();
    let heroSt = sim.init(heroParams);

    const syncHero = () => {
      heroParams = readHeroParams();
      if ($('opHeroV0Val')) $('opHeroV0Val').textContent = `${heroParams.v0} m/s`;
      if ($('opHeroAngVal')) $('opHeroAngVal').textContent = `${heroParams.angle}°`;
      if ($('opHeroDragVal')) $('opHeroDragVal').textContent = `${heroParams.drag.toFixed(3)}`;
      heroSt = sim.init(heroParams);
    };

    ['opHeroV0', 'opHeroAng', 'opHeroDrag'].forEach((id) => {
      const el = $(id);
      if (el && !el.dataset.bound) {
        el.dataset.bound = '1';
        el.addEventListener('input', syncHero);
      }
    });
    syncHero();

    const frame = () => {
      if (state.route !== 'landing') return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = cvs.getBoundingClientRect();
      if (rect.width > 40) {
        const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
        if (cvs.width !== cw || cvs.height !== ch) { cvs.width = cw; cvs.height = ch; }
        const ctx = cvs.getContext('2d');
        ctx.save();
        ctx.scale(dpr, dpr);
        sim.step(heroSt, heroParams, 0.022);
        const telem = sim.render(ctx, rect.width, rect.height, heroSt, heroParams, false);
        ctx.restore();
        if ($('opHeroMetrics') && telem) {
          $('opHeroMetrics').innerHTML = telem.slice(0, 4).map((m) => `<div class="op-metric-mini"><span>${esc(m.label)}</span><strong>${esc(m.value)}</strong></div>`).join('');
        }
      }
      heroRafId = requestAnimationFrame(frame);
    };
    heroRafId = requestAnimationFrame(frame);
  }

  /* =========================================================================
     3. WORKSPACE VIEWS
     ========================================================================= */
  async function renderDashboard() {
    const main = $('opWsMain');
    const saved = await OP.Storage.listItems();
    main.innerHTML = `
      <div class="op-ws-head">
        <div>
          <span class="op-pill">OPENPHYSICS WORKSPACE &middot; EXPLORE. EXPERIMENT. UNDERSTAND.</span>
          <h1 style="margin-top:6px">Physics Dashboard</h1>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="op-btn op-btn-primary op-btn-sm" data-go="/open-physics/simulations">Launch Simulations</button>
          <button type="button" class="op-btn op-btn-sm" data-go="/open-physics/labs">Open Virtual Lab</button>
          <button type="button" class="op-btn op-btn-sm" id="opRunValidTestsBtn">Run Scientific Tests</button>
        </div>
      </div>

      <div class="op-grid-3">
        <div class="op-card"><span class="op-pill">12 Interactive Models</span><h3 style="margin:8px 0 4px">Simulation Studio</h3><p style="margin:0 0 12px;font-size:13px;color:var(--op-muted)">Mechanics, E&amp;M, Optics, Waves, Thermodynamics &amp; Modern Physics with live RK4 &amp; analytical engines.</p><button type="button" class="op-btn op-btn-sm op-btn-primary" data-go="/open-physics/simulations">Explore Simulations →</button></div>
        <div class="op-card"><span class="op-pill is-cyan">Guided Experiments</span><h3 style="margin:8px 0 4px">Virtual Physics Lab</h3><p style="margin:0 0 12px;font-size:13px;color:var(--op-muted)">Run structured trials, plot regression graphs, analyse error % &amp; export PDF lab reports.</p><button type="button" class="op-btn op-btn-sm op-btn-cyan" data-go="/open-physics/labs">Enter Virtual Lab →</button></div>
        <div class="op-card"><span class="op-pill is-green">Deterministic Math</span><h3 style="margin:8px 0 4px">Calculators &amp; Solver</h3><p style="margin:0 0 12px;font-size:13px;color:var(--op-muted)">SI-unit calculators, step-by-step problem solver, Graph Studio, 2D/3D vectors &amp; 18-quantity unit converter.</p><button type="button" class="op-btn op-btn-sm" data-go="/open-physics/solver">Open Solver →</button></div>
      </div>

      <div class="op-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
          <strong style="font-size:15px">Quick-Launch Popular Simulations</strong>
          <button type="button" class="op-btn op-btn-sm" data-go="/open-physics/simulations">View all 12</button>
        </div>
        <div class="op-grid-3">
          ${OP.Simulations.LIST.slice(0, 6).map((s) => `
            <button type="button" class="op-card" style="text-align:left;cursor:pointer" data-launch-sim="${s.id}">
              <span class="op-pill" style="margin-bottom:6px">${esc(s.category)}</span>
              <strong style="display:block;font-size:14px;color:var(--op-ink)">${esc(s.title)}</strong>
              <span style="font-size:12px;color:var(--op-muted)">${esc(s.shortDesc)}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="op-card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <strong style="font-size:15px">Saved Experiments &amp; Notes (${saved.length})</strong>
          <button type="button" class="op-btn op-btn-sm" data-go="/open-physics/saved">Manage Workspace</button>
        </div>
        ${saved.length
          ? `<div class="op-grid-2">${saved.slice(0, 4).map((it) => `<div style="padding:10px 12px;border:1px solid var(--op-border);border-radius:10px;background:var(--op-bg)"><strong>${esc(it.title)}</strong><div style="font-size:11.5px;color:var(--op-muted);margin-top:3px">${esc(it.kind)} &middot; ${esc(it.summary || '')}</div></div>`).join('')}</div>`
          : '<p style="margin:0;font-size:13px;color:var(--op-muted)">No saved experiments yet. Save any simulation, lab observation set, or graph locally to IndexedDB (stored privately in this browser).</p>'}
      </div>
    `;

    main.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.go)));
    main.querySelectorAll('[data-launch-sim]').forEach((b) => b.addEventListener('click', () => navigate('/open-physics/simulations', { simId: b.dataset.launchSim })));
    $('opRunValidTestsBtn')?.addEventListener('click', openTestsModal);
  }

  /* ---------- SIMULATION STUDIO (/open-physics/simulations) ---------- */
  function renderSimulationsView() {
    const main = $('opWsMain');
    const sim = OP.Simulations.getById(state.activeSimId);
    const filtered = state.simCat === 'All' ? OP.Simulations.LIST : OP.Simulations.LIST.filter((s) => s.category === state.simCat);

    state.simParams = {};
    sim.controls.forEach((c) => { state.simParams[c.key] = c.def; });
    state.simRuntime = sim.init(state.simParams);
    state.simRunning = true;

    main.innerHTML = `
      <div class="op-ws-head">
        <div>
          <span class="op-pill">${esc(sim.category)} &middot; ${esc(sim.modelType)}</span>
          <h1 style="margin-top:6px">${esc(sim.title)}</h1>
        </div>
        <div class="op-chip-row">
          ${OP.Simulations.CATEGORIES.map((c) => `<button type="button" class="op-btn op-btn-sm ${state.simCat === c ? 'op-btn-primary' : ''}" data-sim-cat="${esc(c)}">${esc(c)}</button>`).join('')}
        </div>
      </div>

      <div class="op-chip-row">
        ${filtered.map((s) => `<button type="button" class="op-btn op-btn-sm ${s.id === sim.id ? 'op-btn-cyan' : ''}" data-pick-sim="${s.id}">${esc(s.title)}</button>`).join('')}
      </div>

      <div class="op-sim-layout">
        <div class="op-sim-stage${state.simDark ? ' is-dark-canvas' : ''}" id="opSimStage">
          <div class="op-sim-bar">
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" id="opSimPlayBtn" class="op-btn op-btn-sm op-btn-primary">Pause</button>
              <button type="button" id="opSimStepBtn" class="op-btn op-btn-sm">Step +dt</button>
              <button type="button" id="opSimResetBtn" class="op-btn op-btn-sm">Reset</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" id="opSimDarkBtn" class="op-btn op-btn-sm">${state.simDark ? 'Light Canvas' : 'Dark Canvas'}</button>
              <button type="button" id="opSimSaveBtn" class="op-btn op-btn-sm op-btn-cyan">Save Snapshot</button>
            </div>
          </div>
          <div class="op-sim-canvas-box">
            <canvas id="opSimCanvas" class="op-sim-canvas" role="img" aria-label="${esc(sim.title)} interactive simulation"></canvas>
          </div>
          <div class="op-sim-telemetry" id="opSimTelemetry"></div>
        </div>

        <aside class="op-sim-controls">
          <strong style="font-size:14px">Physical Parameters</strong>
          ${sim.controls.map((c) => `
            <div class="op-field" style="margin:0">
              <label for="simCtrl_${c.key}"><span>${esc(c.label)}</span><strong id="simVal_${c.key}">${c.def} ${esc(c.unit)}</strong></label>
              <input type="range" id="simCtrl_${c.key}" class="op-range" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.def}" />
            </div>
          `).join('')}

          <div style="padding:10px 12px;border-radius:10px;background:var(--op-bg);border:1px solid var(--op-border)">
            <small style="font-size:10.5px;font-weight:700;text-transform:uppercase;color:var(--op-indigo)">Governing Equations</small>
            <div class="op-math" style="font-size:13px;margin-top:4px">${esc(sim.formula)}</div>
            <p style="margin:6px 0 0;font-size:11.5px;color:var(--op-muted);line-height:1.45">${esc(sim.assumptions)}</p>
          </div>

          <div class="op-guided-box">${esc(sim.guided)}</div>
        </aside>
      </div>
    `;

    main.querySelectorAll('[data-sim-cat]').forEach((b) => b.addEventListener('click', () => { state.simCat = b.dataset.simCat; renderSimulationsView(); }));
    main.querySelectorAll('[data-pick-sim]').forEach((b) => b.addEventListener('click', () => { state.activeSimId = b.dataset.pickSim; renderSimulationsView(); }));

    sim.controls.forEach((c) => {
      $(`simCtrl_${c.key}`)?.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        state.simParams[c.key] = val;
        if ($(`simVal_${c.key}`)) $(`simVal_${c.key}`).textContent = `${val} ${c.unit}`;
        state.simRuntime = sim.init(state.simParams);
      });
    });

    $('opSimPlayBtn')?.addEventListener('click', () => {
      state.simRunning = !state.simRunning;
      $('opSimPlayBtn').textContent = state.simRunning ? 'Pause' : 'Play';
    });
    $('opSimStepBtn')?.addEventListener('click', () => {
      state.simRunning = false;
      $('opSimPlayBtn').textContent = 'Play';
      sim.step(state.simRuntime, state.simParams, 0.04);
      drawSimFrame(sim);
    });
    $('opSimResetBtn')?.addEventListener('click', () => {
      state.simRuntime = sim.init(state.simParams);
      drawSimFrame(sim);
    });
    $('opSimDarkBtn')?.addEventListener('click', () => {
      state.simDark = !state.simDark;
      $('opSimStage')?.classList.toggle('is-dark-canvas', state.simDark);
      $('opSimDarkBtn').textContent = state.simDark ? 'Light Canvas' : 'Dark Canvas';
    });
    $('opSimSaveBtn')?.addEventListener('click', async () => {
      await OP.Storage.saveItem({
        kind: 'simulation',
        title: `${sim.title} Snapshot`,
        summary: Object.entries(state.simParams).map(([k, v]) => `${k}=${v}`).join(', '),
        payload: { simId: sim.id, params: state.simParams },
      });
      toast('Saved simulation snapshot to My Workspace.');
    });

    lastFrameTs = performance.now();
    const loop = (now) => {
      if (state.route !== 'simulations') return;
      const dt = Math.min(0.04, Math.max(0.004, (now - lastFrameTs) / 1000));
      lastFrameTs = now;
      if (state.simRunning && !document.hidden) {
        sim.step(state.simRuntime, state.simParams, dt);
      }
      drawSimFrame(sim);
      simRafId = requestAnimationFrame(loop);
    };
    simRafId = requestAnimationFrame(loop);
  }

  function drawSimFrame(sim) {
    const cvs = $('opSimCanvas');
    if (!cvs) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = cvs.getBoundingClientRect();
    if (rect.width < 30) return;
    const cw = Math.round(rect.width * dpr), ch = Math.round(rect.height * dpr);
    if (cvs.width !== cw || cvs.height !== ch) { cvs.width = cw; cvs.height = ch; }
    const ctx = cvs.getContext('2d');
    ctx.save();
    ctx.scale(dpr, dpr);
    const telem = sim.render(ctx, rect.width, rect.height, state.simRuntime, state.simParams, state.simDark) || [];
    ctx.restore();
    if ($('opSimTelemetry')) {
      $('opSimTelemetry').innerHTML = telem.map((t) => `<div class="op-telem-box"><span>${esc(t.label)}</span><strong>${esc(t.value)}</strong></div>`).join('');
    }
  }

  /* ---------- VIRTUAL PHYSICS LABORATORY (/open-physics/labs) ---------- */
  function renderLabsView() {
    const main = $('opWsMain');
    const lab = OP.Labs.getById(state.activeLabId);
    const rows = state.labRows;
    const summary = rows.length >= 2 ? lab.summarize(rows) : null;
    const plot = rows.length >= 2 ? OP.Graphs.renderGraphSvg({
      title: `${lab.yName} vs ${lab.xName} (Simulated)`,
      xLabel: lab.xName,
      yLabel: lab.yName,
      dataPts: rows.map((r) => ({ x: r.x, y: r.y })),
      xMin: Math.min(...rows.map((r) => r.x)) * 0.85,
      xMax: Math.max(...rows.map((r) => r.x)) * 1.15,
      showTrend: true,
    }) : null;

    main.innerHTML = `
      <div class="op-ws-head">
        <div>
          <span class="op-pill is-warn">SIMULATED VIRTUAL LABORATORY &middot; ${esc(lab.category)}</span>
          <h1 style="margin-top:6px">${esc(lab.title)}</h1>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" id="opLabSaveBtn" class="op-btn op-btn-sm op-btn-cyan">Save Experiment</button>
          <button type="button" id="opLabPdfBtn" class="op-btn op-btn-sm op-btn-primary">Export PDF Report</button>
        </div>
      </div>

      <div class="op-chip-row">
        ${OP.Labs.LIST.map((l) => `<button type="button" class="op-btn op-btn-sm ${l.id === lab.id ? 'op-btn-primary' : ''}" data-pick-lab="${l.id}">${esc(l.title.split('(')[0].trim())}</button>`).join('')}
      </div>

      <div class="op-grid-2">
        <div class="op-card" style="display:flex;flex-direction:column;gap:10px">
          <div><strong style="font-size:13px">1. Objective</strong><p style="margin:4px 0 0;font-size:13px;color:var(--op-muted)">${esc(lab.objective)}</p></div>
          <div><strong style="font-size:13px">2. Theory</strong><p style="margin:4px 0 0;font-size:13px;color:var(--op-muted)">${esc(lab.theory)}</p></div>
          <div><strong style="font-size:13px">3. Procedure</strong><ol style="margin:4px 0 0;padding-left:18px;font-size:12.5px;color:var(--op-muted)">${lab.procedure.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>
        </div>

        <div class="op-card" style="display:flex;flex-direction:column;gap:12px">
          <strong style="font-size:14px">Interactive Simulated Apparatus</strong>
          <div class="op-field" style="margin:0">
            <label for="opLabParam"><span>${esc(lab.paramLabel)}</span><strong id="opLabParamVal">${lab.paramDef}</strong></label>
            <input type="range" id="opLabParam" class="op-range" min="${lab.paramMin}" max="${lab.paramMax}" step="${lab.paramStep}" value="${lab.paramDef}" />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" id="opLabRunTrialBtn" class="op-btn op-btn-primary op-btn-sm">+ Run Simulated Trial</button>
            <button type="button" id="opLabAutoBtn" class="op-btn op-btn-sm">Auto-Run 5 Trials</button>
            <button type="button" id="opLabClearBtn" class="op-btn op-btn-sm op-btn-danger">Clear Table</button>
          </div>
          <p style="margin:0;font-size:11.5px;color:var(--op-muted)">Disclaimer: All observations below are computer-simulated using analytical physics equations with bounded synthetic measurement noise, not physical laboratory equipment.</p>
          ${summary ? `<div style="padding:10px 12px;border-radius:10px;background:var(--op-success-soft);font-size:12.5px"><strong>Result:</strong> ${esc(summary.result)}<br/><span>${esc(summary.conclusion)}</span></div>` : ''}
        </div>
      </div>

      <div class="op-grid-2">
        <div class="op-card">
          <strong style="font-size:14px;display:block;margin-bottom:8px">Observation Table (${rows.length} simulated trials)</strong>
          <div class="op-table-wrap">
            <table class="op-table">
              <thead><tr><th>#</th><th>${esc(lab.xName)}</th><th>${esc(lab.yName)}</th><th>Derived (${esc(rows[0]?.derivedUnit || '')})</th><th>Note</th></tr></thead>
              <tbody>
                ${rows.length ? rows.map((r, i) => `<tr><td>${i + 1}</td><td>${r.x}</td><td>${r.y}</td><td><strong>${r.derived.toFixed(3)}</strong></td><td>${esc(r.extra)}</td></tr>`).join('') : '<tr><td colspan="5" style="color:var(--op-muted);text-align:center">Click "Run Simulated Trial" or "Auto-Run 5 Trials" to collect data.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
        <div class="op-card">
          <strong style="font-size:14px;display:block;margin-bottom:8px">Experimental Regression Graph</strong>
          ${plot ? plot.svg : '<p style="font-size:13px;color:var(--op-muted)">Record at least 2 trials to generate the linear trendline plot.</p>'}
        </div>
      </div>
    `;

    main.querySelectorAll('[data-pick-lab]').forEach((b) => b.addEventListener('click', () => { state.activeLabId = b.dataset.pickLab; state.labRows = []; renderLabsView(); }));
    $('opLabParam')?.addEventListener('input', (e) => { if ($('opLabParamVal')) $('opLabParamVal').textContent = e.target.value; });
    $('opLabRunTrialBtn')?.addEventListener('click', () => {
      const val = parseFloat($('opLabParam').value);
      state.labRows.push(lab.measure(val));
      renderLabsView();
    });
    $('opLabAutoBtn')?.addEventListener('click', () => {
      state.labRows = [];
      for (let i = 0; i < 5; i++) {
        const v = lab.paramMin + (i / 4) * (lab.paramMax - lab.paramMin);
        state.labRows.push(lab.measure(Number(v.toFixed(2))));
      }
      renderLabsView();
      toast('Collected 5 simulated measurement trials.');
    });
    $('opLabClearBtn')?.addEventListener('click', () => { state.labRows = []; renderLabsView(); });
    $('opLabSaveBtn')?.addEventListener('click', async () => {
      await OP.Storage.saveItem({
        kind: 'experiment',
        title: lab.title,
        summary: summary ? summary.result : `${rows.length} trials recorded`,
        payload: { labId: lab.id, rows },
      });
      toast('Saved virtual experiment to My Workspace.');
    });
    $('opLabPdfBtn')?.addEventListener('click', async () => {
      try {
        const blob = await OP.Storage.exportExperimentPdf({
          title: lab.title,
          objective: lab.objective,
          theory: lab.theory,
          rows,
          result: summary ? summary.result : 'Collect 2+ trials for summary.',
          conclusion: summary ? summary.conclusion : '',
        });
        OP.Storage.triggerDownload(blob, `${lab.id}-report.pdf`);
        toast('Exported PDF experiment report.');
      } catch (err) { toast(err.message); }
    });
  }

  /* ---------- SCIENTIFIC CALCULATORS (/open-physics/calculators) ---------- */
  function renderCalculatorsView() {
    const main = $('opWsMain');
    const calc = OP.Calculators.getById(state.activeCalcId);
    const list = state.calcCat === 'All' ? OP.Calculators.LIST : OP.Calculators.LIST.filter((c) => c.category === state.calcCat);

    main.innerHTML = `
      <div class="op-ws-head">
        <div>
          <span class="op-pill">${esc(calc.category)}</span>
          <h1 style="margin-top:6px">Scientific Physics Calculators</h1>
        </div>
        <div class="op-chip-row">
          ${OP.Calculators.CATEGORIES.map((cat) => `<button type="button" class="op-btn op-btn-sm ${state.calcCat === cat ? 'op-btn-primary' : ''}" data-ccat="${esc(cat)}">${esc(cat)}</button>`).join('')}
        </div>
      </div>

      <div class="op-chip-row">
        ${list.map((c) => `<button type="button" class="op-btn op-btn-sm ${c.id === calc.id ? 'op-btn-cyan' : ''}" data-pick-calc="${c.id}">${esc(c.title)}</button>`).join('')}
      </div>

      <div class="op-grid-2">
        <div class="op-card">
          <h2 style="margin:0 0 4px;font-size:17px">${esc(calc.title)}</h2>
          <p style="margin:0 0 12px;font-size:13px;color:var(--op-muted)">${esc(calc.desc)}</p>
          <div style="padding:10px 12px;border-radius:9px;background:var(--op-indigo-soft);margin-bottom:14px">
            <div class="op-math">${esc(calc.formula)}</div>
            <div style="font-size:11.5px;color:var(--op-muted);margin-top:4px">${esc(calc.assumptions)}</div>
          </div>
          ${calc.fields.map((f) => {
            const units = f.qty && OP.Units.QUANTITIES[f.qty] ? Object.keys(OP.Units.QUANTITIES[f.qty].units) : [f.unit || ''];
            return `<div class="op-field">
              <label for="cf_${f.key}">${esc(f.label)}</label>
              <div style="display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:6px">
                <input type="number" step="any" inputmode="decimal" id="cf_${f.key}" class="op-input" value="${f.def}" />
                <select id="cu_${f.key}" class="op-select">${units.map((u) => `<option value="${esc(u)}"${u === f.unit ? ' selected' : ''}>${esc(u || '—')}</option>`).join('')}</select>
              </div>
            </div>`;
          }).join('')}
          <div style="display:flex;gap:8px;margin-top:12px">
            <button type="button" id="opCalcRunBtn" class="op-btn op-btn-primary">Calculate</button>
            <button type="button" id="opCalcResetBtn" class="op-btn">Reset</button>
            <button type="button" id="opCalcCopyBtn" class="op-btn">Copy Result</button>
          </div>
        </div>

        <div class="op-card" id="opCalcOutBox">
          <strong style="font-size:14px">Calculated Result &amp; Steps</strong>
          <div id="opCalcOutput" style="margin-top:12px"></div>
        </div>
      </div>
    `;

    let lastResultText = '';
    const runCalc = () => {
      const vals = {};
      try {
        for (const f of calc.fields) {
          const raw = parseFloat($(`cf_${f.key}`).value);
          if (!Number.isFinite(raw)) throw new Error(`Enter a valid number for ${f.label}.`);
          const u = $(`cu_${f.key}`).value;
          vals[f.key] = f.qty && OP.Units.QUANTITIES[f.qty] ? OP.Units.convert(f.qty, raw, u, OP.Units.QUANTITIES[f.qty].si) : raw;
        }
        const out = calc.compute(vals);
        lastResultText = `${calc.title}: ${out.primary} (${out.secondary})`;
        $('opCalcOutput').innerHTML = `
          <div style="padding:14px;border-radius:11px;background:var(--op-success-soft);margin-bottom:12px">
            <div style="font-size:20px;font-weight:800;color:var(--op-ink)">${esc(out.primary)}</div>
            <div style="font-size:13px;color:var(--op-muted);margin-top:4px">${esc(out.secondary)}</div>
          </div>
          <strong style="font-size:12px;text-transform:uppercase;color:var(--op-indigo)">Step-by-Step Working (SI Units)</strong>
          <ol style="margin:6px 0 12px;padding-left:18px;font-size:13px;line-height:1.65">${out.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
          ${out.related?.length ? `<div class="op-chip-row">${out.related.map((rid) => `<button type="button" class="op-btn op-btn-sm" data-rel-calc="${rid}">Related: ${esc(OP.Calculators.getById(rid).title)}</button>`).join('')}</div>` : ''}
        `;
        $('opCalcOutput').querySelectorAll('[data-rel-calc]').forEach((b) => b.addEventListener('click', () => { state.activeCalcId = b.dataset.relCalc; renderCalculatorsView(); }));
      } catch (err) {
        $('opCalcOutput').innerHTML = `<div style="padding:12px;border-radius:10px;background:var(--op-danger-soft);color:var(--op-danger);font-size:13px">${esc(err.message)}</div>`;
      }
    };

    main.querySelectorAll('[data-ccat]').forEach((b) => b.addEventListener('click', () => { state.calcCat = b.dataset.ccat; renderCalculatorsView(); }));
    main.querySelectorAll('[data-pick-calc]').forEach((b) => b.addEventListener('click', () => { state.activeCalcId = b.dataset.pickCalc; renderCalculatorsView(); }));
    $('opCalcRunBtn')?.addEventListener('click', runCalc);
    $('opCalcResetBtn')?.addEventListener('click', renderCalculatorsView);
    $('opCalcCopyBtn')?.addEventListener('click', async () => {
      if (!lastResultText) return;
      try { await navigator.clipboard.writeText(lastResultText); toast('Copied result to clipboard.'); } catch (_) {}
    });
    runCalc();
  }

  /* ---------- PHYSICS PROBLEM SOLVER (/open-physics/solver) ---------- */
  function renderSolverView() {
    const main = $('opWsMain');
    main.innerHTML = `
      <div class="op-ws-head">
        <div>
          <span class="op-pill is-green">DETERMINISTIC STEP-BY-STEP ENGINE</span>
          <h1 style="margin-top:6px">Physics Problem Solver</h1>
        </div>
      </div>

      <div class="op-card" style="display:flex;flex-direction:column;gap:12px">
        <label for="opSolverInput" style="font-size:13px;font-weight:700">Enter a numerical Physics problem with SI units:</label>
        <textarea id="opSolverInput" class="op-textarea" rows="3" placeholder="e.g. A ball is thrown at 25 m/s at 45 degrees. Find the range and maximum height.">${esc(OP.Solver.SAMPLE_PROBLEMS[1])}</textarea>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" id="opSolveGoBtn" class="op-btn op-btn-primary">Solve Step-by-Step</button>
          <button type="button" id="opSolveClearBtn" class="op-btn">Clear</button>
        </div>
        <div class="op-chip-row">
          ${OP.Solver.SAMPLE_PROBLEMS.map((q, i) => `<button type="button" class="op-btn op-btn-sm" data-sample-q="${i}">Example ${i + 1}</button>`).join('')}
        </div>
      </div>

      <div id="opSolverResult" style="display:flex;flex-direction:column;gap:10px"></div>
    `;

    const doSolve = () => {
      const res = OP.Solver.solveQuestion($('opSolverInput').value);
      const box = $('opSolverResult');
      if (!res.ok) {
        box.innerHTML = `<div class="op-card" style="background:var(--op-warn-soft);border-color:var(--op-warn)"><strong>Clarification Needed</strong><p style="margin:6px 0 0;font-size:13px">${esc(res.clarification)}</p></div>`;
        return;
      }
      box.innerHTML = `
        <div class="op-solver-step"><small>Topic Identified</small><strong>${esc(res.topic)}</strong></div>
        <div class="op-grid-2">
          <div class="op-solver-step"><small>Given</small><ul style="margin:4px 0 0;padding-left:18px;font-size:13px">${res.given.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>
          <div class="op-solver-step"><small>Required</small><span style="font-size:13.5px;font-weight:600">${esc(res.required)}</span></div>
        </div>
        <div class="op-solver-step"><small>Concept &amp; Principle</small><span style="font-size:13px">${esc(res.concept)}</span></div>
        <div class="op-solver-step"><small>Formula</small><span class="op-math">${esc(res.formula)}</span></div>
        <div class="op-solver-step"><small>Substitution &amp; Calculation</small><span style="font-size:13px">${esc(res.substitution)}</span><span style="font-size:13px;font-weight:600;margin-top:3px">${esc(res.calculation)}</span></div>
        <div class="op-solver-step" style="background:var(--op-success-soft);border-color:var(--op-success)"><small>Final Answer</small><strong style="font-size:16px">${esc(res.answer)}</strong><span style="font-size:12px;color:var(--op-muted)">${esc(res.dimCheck)}</span></div>
        <div class="op-solver-step"><small>Conceptual Explanation</small><span style="font-size:13px;color:var(--op-muted)">${esc(res.explanation)}</span></div>
      `;
    };

    $('opSolveGoBtn')?.addEventListener('click', doSolve);
    $('opSolveClearBtn')?.addEventListener('click', () => { $('opSolverInput').value = ''; $('opSolverResult').innerHTML = ''; });
    main.querySelectorAll('[data-sample-q]').forEach((b) => b.addEventListener('click', () => {
      $('opSolverInput').value = OP.Solver.SAMPLE_PROBLEMS[Number(b.dataset.sampleQ)];
      doSolve();
    }));
    doSolve();
  }

  /* ---------- GRAPH STUDIO (/open-physics/graphs) ---------- */
  function renderGraphsView() {
    const main = $('opWsMain');
    const cfg = state.graphCfg;

    main.innerHTML = `
      <div class="op-ws-head">
        <div>
          <span class="op-pill is-cyan">SCIENTIFIC PLOTTING &amp; REGRESSION</span>
          <h1 style="margin-top:6px">Graph Studio</h1>
        </div>
        <div class="op-chip-row">
          ${OP.Graphs.PRESETS.map((pr, i) => `<button type="button" class="op-btn op-btn-sm" data-g-preset="${i}">${esc(pr.name)}</button>`).join('')}
        </div>
      </div>

      <div class="op-sim-layout">
        <div class="op-card" style="display:flex;flex-direction:column;gap:12px">
          <div id="opGraphSvgBox"></div>
          <div class="op-sim-telemetry" id="opGraphStats" style="border-radius:10px;border:1px solid var(--op-border)"></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" id="opGraphExportSvgBtn" class="op-btn op-btn-sm op-btn-primary">Export SVG</button>
            <button type="button" id="opGraphSaveBtn" class="op-btn op-btn-sm op-btn-cyan">Save Graph</button>
          </div>
        </div>

        <aside class="op-sim-controls">
          <div class="op-field"><label for="gTitle">Title</label><input type="text" id="gTitle" class="op-input" value="${esc(cfg.title)}" /></div>
          <div class="op-grid-2">
            <div class="op-field"><label for="gXlbl">X Axis</label><input type="text" id="gXlbl" class="op-input" value="${esc(cfg.xLabel)}" /></div>
            <div class="op-field"><label for="gYlbl">Y Axis</label><input type="text" id="gYlbl" class="op-input" value="${esc(cfg.yLabel)}" /></div>
          </div>
          <div class="op-field"><label for="gFn1">Function f₁(x)</label><input type="text" id="gFn1" class="op-input" value="${esc(cfg.fnExpr)}" placeholder="e.g. sin(x) or 2*x^2" /></div>
          <div class="op-field"><label for="gFn2">Function f₂(x) (optional)</label><input type="text" id="gFn2" class="op-input" value="${esc(cfg.fn2Expr)}" placeholder="e.g. 5*x" /></div>
          <div class="op-grid-2">
            <div class="op-field"><label for="gXmin">X Min</label><input type="number" step="any" id="gXmin" class="op-input" value="${cfg.xMin}" /></div>
            <div class="op-field"><label for="gXmax">X Max</label><input type="number" step="any" id="gXmax" class="op-input" value="${cfg.xMax}" /></div>
          </div>
          <div class="op-field"><label for="gCsv">Experimental Data (CSV x, y)</label><textarea id="gCsv" class="op-textarea" rows="4">${esc(cfg.csvText)}</textarea></div>
          <label style="font-size:12.5px"><input type="checkbox" id="gTrend" ${cfg.showTrend ? 'checked' : ''} /> Fit linear trendline to data</label>
          <button type="button" id="opGraphPlotBtn" class="op-btn op-btn-primary">Update Plot</button>
        </aside>
      </div>
    `;

    let lastSvg = '';
    const redraw = () => {
      cfg.title = $('gTitle').value; cfg.xLabel = $('gXlbl').value; cfg.yLabel = $('gYlbl').value;
      cfg.fnExpr = $('gFn1').value; cfg.fn2Expr = $('gFn2').value;
      cfg.xMin = parseFloat($('gXmin').value) || 0; cfg.xMax = parseFloat($('gXmax').value) || 10;
      cfg.csvText = $('gCsv').value; cfg.showTrend = $('gTrend').checked;
      const pts = OP.Graphs.parseCsvPoints(cfg.csvText);
      const res = OP.Graphs.renderGraphSvg({ ...cfg, dataPts: pts });
      lastSvg = res.svg;
      $('opGraphSvgBox').innerHTML = res.svg;
      $('opGraphStats').innerHTML = `
        <div class="op-telem-box"><span>Area Under Curve</span><strong>${OP.Units.formatNumber(res.area)}</strong></div>
        <div class="op-telem-box"><span>Midpoint Gradient</span><strong>${Number.isFinite(res.midSlope) ? OP.Units.formatNumber(res.midSlope) : '—'}</strong></div>
        <div class="op-telem-box"><span>Linear Fit Slope</span><strong>${res.regression ? OP.Units.formatNumber(res.regression.slope) : '—'}</strong></div>
        <div class="op-telem-box"><span>Trend R²</span><strong>${res.regression ? res.regression.r2.toFixed(4) : '—'}</strong></div>
      `;
    };

    main.querySelectorAll('[data-g-preset]').forEach((b) => b.addEventListener('click', () => {
      const pr = OP.Graphs.PRESETS[Number(b.dataset.gPreset)];
      Object.assign(cfg, { title: pr.name, xLabel: pr.xLabel, yLabel: pr.yLabel, fnExpr: pr.fn, xMin: pr.xMin, xMax: pr.xMax });
      renderGraphsView();
    }));
    $('opGraphPlotBtn')?.addEventListener('click', redraw);
    $('opGraphExportSvgBtn')?.addEventListener('click', () => {
      OP.Storage.triggerDownload(new Blob([lastSvg], { type: 'image/svg+xml' }), 'openphysics-graph.svg');
      toast('Exported graph SVG.');
    });
    $('opGraphSaveBtn')?.addEventListener('click', async () => {
      await OP.Storage.saveItem({ kind: 'graph', title: cfg.title || 'Saved Graph', summary: `f(x) = ${cfg.fnExpr}`, payload: { ...cfg } });
      toast('Saved graph to My Workspace.');
    });
    redraw();
  }

  /* ---------- FORMULA EXPLORER (/open-physics/formulas) ---------- */
  function renderFormulasView() {
    const main = $('opWsMain');
    const q = state.formulaQuery.trim().toLowerCase();
    const list = OP.Formulas.LIST.filter((f) =>
      (state.formulaSubj === 'All' || f.subject === state.formulaSubj) &&
      (!q || `${f.name} ${f.subject} ${f.expr} ${f.vars} ${f.explanation}`.toLowerCase().includes(q))
    );

    main.innerHTML = `
      <div class="op-ws-head">
        <div>
          <span class="op-pill">12 PHYSICS SUBJECTS</span>
          <h1 style="margin-top:6px">Formula Explorer &amp; Concept Library</h1>
        </div>
        <input type="search" id="opFormulaSearch" class="op-input" style="max-width:280px" placeholder="Search formula, variable, topic..." value="${esc(state.formulaQuery)}" />
      </div>

      <div class="op-chip-row">
        ${OP.Formulas.SUBJECTS.map((s) => `<button type="button" class="op-btn op-btn-sm ${state.formulaSubj === s ? 'op-btn-primary' : ''}" data-fsubj="${esc(s)}">${esc(s)}</button>`).join('')}
      </div>

      <div class="op-grid-2">
        ${list.map((f) => `
          <article class="op-card" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <span class="op-pill">${esc(f.subject)}</span>
              ${f.calcId ? `<button type="button" class="op-btn op-btn-sm" data-open-calc="${f.calcId}">Calculator →</button>` : ''}
            </div>
            <h3 style="margin:0;font-size:15.5px">${esc(f.name)}</h3>
            <div class="op-math" style="padding:8px 10px;border-radius:8px;background:var(--op-bg)">${esc(f.expr)}</div>
            <p style="margin:0;font-size:13px;color:var(--op-muted)">${esc(f.explanation)}</p>
            <div style="font-size:12px;color:var(--op-ink)"><strong>SI Variables:</strong> ${esc(f.vars)}</div>
            <div style="font-size:12px;color:var(--op-muted)"><strong>Conditions:</strong> ${esc(f.conditions)}</div>
            <div style="font-size:12px;color:var(--op-success)"><strong>Example:</strong> ${esc(f.example)}</div>
          </article>
        `).join('')}
      </div>
    `;

    $('opFormulaSearch')?.addEventListener('input', (e) => { state.formulaQuery = e.target.value; renderFormulasView(); });
    main.querySelectorAll('[data-fsubj]').forEach((b) => b.addEventListener('click', () => { state.formulaSubj = b.dataset.fsubj; renderFormulasView(); }));
    main.querySelectorAll('[data-open-calc]').forEach((b) => b.addEventListener('click', () => navigate('/open-physics/calculators', { calcId: b.dataset.openCalc })));
  }

  /* ---------- VECTOR VISUALISER (/open-physics/vectors) ---------- */
  function renderVectorsView() {
    const main = $('opWsMain');
    const res = OP.Vectors.renderVectorSvg(state.vecA, state.vecB, state.vecOp, state.vec3D);
    const st = res.stats;

    main.innerHTML = `
      <div class="op-ws-head">
        <div><span class="op-pill is-cyan">2D &amp; 3D PROJECTION</span><h1 style="margin-top:6px">Vector Visualiser</h1></div>
        <div style="display:flex;gap:6px">
          <button type="button" id="opVecOpBtn" class="op-btn op-btn-sm">${state.vecOp === 'add' ? 'Mode: A + B' : 'Mode: A − B'}</button>
          <button type="button" id="opVec3DBtn" class="op-btn op-btn-sm ${state.vec3D ? 'op-btn-primary' : ''}">${state.vec3D ? '3D Mode On' : 'Enable 3D Mode'}</button>
        </div>
      </div>
      <div class="op-sim-layout">
        <div class="op-card">${res.svg}
          <div class="op-sim-telemetry" style="margin-top:12px;border-radius:10px;border:1px solid var(--op-border)">
            <div class="op-telem-box"><span>Resultant R</span><strong>(${st.resultant.x}, ${st.resultant.y}, ${st.resultant.z})</strong></div>
            <div class="op-telem-box"><span>|R| &amp; Direction</span><strong>${st.resultant.mag.toFixed(2)} @ ${st.resultant.dirDeg.toFixed(1)}°</strong></div>
            <div class="op-telem-box"><span>Dot Product A·B</span><strong>${st.dot.toFixed(2)} (θ = ${st.angleDeg.toFixed(1)}°)</strong></div>
            <div class="op-telem-box"><span>Cross Product A×B</span><strong>(${st.cross.x}, ${st.cross.y}, ${st.cross.z})</strong></div>
          </div>
        </div>
        <aside class="op-sim-controls">
          <strong>Vector A</strong>
          <div class="op-grid-3">
            <div class="op-field"><label>Ax</label><input type="number" id="vAx" class="op-input" value="${state.vecA.x}"/></div>
            <div class="op-field"><label>Ay</label><input type="number" id="vAy" class="op-input" value="${state.vecA.y}"/></div>
            <div class="op-field"><label>Az</label><input type="number" id="vAz" class="op-input" value="${state.vecA.z}"/></div>
          </div>
          <strong>Vector B</strong>
          <div class="op-grid-3">
            <div class="op-field"><label>Bx</label><input type="number" id="vBx" class="op-input" value="${state.vecB.x}"/></div>
            <div class="op-field"><label>By</label><input type="number" id="vBy" class="op-input" value="${state.vecB.y}"/></div>
            <div class="op-field"><label>Bz</label><input type="number" id="vBz" class="op-input" value="${state.vecB.z}"/></div>
          </div>
          <button type="button" id="opVecApplyBtn" class="op-btn op-btn-primary">Update Vectors</button>
        </aside>
      </div>
    `;

    $('opVecOpBtn')?.addEventListener('click', () => { state.vecOp = state.vecOp === 'add' ? 'sub' : 'add'; renderVectorsView(); });
    $('opVec3DBtn')?.addEventListener('click', () => { state.vec3D = !state.vec3D; renderVectorsView(); });
    $('opVecApplyBtn')?.addEventListener('click', () => {
      state.vecA = { x: parseFloat($('vAx').value) || 0, y: parseFloat($('vAy').value) || 0, z: parseFloat($('vAz').value) || 0 };
      state.vecB = { x: parseFloat($('vBx').value) || 0, y: parseFloat($('vBy').value) || 0, z: parseFloat($('vBz').value) || 0 };
      renderVectorsView();
    });
  }

  /* ---------- UNIT CONVERTER & DIMENSIONAL ANALYSIS (/open-physics/units) ---------- */
  function renderUnitsView() {
    const main = $('opWsMain');
    const qKeys = Object.keys(OP.Units.QUANTITIES);
    main.innerHTML = `
      <div class="op-ws-head"><div><span class="op-pill">18 SI &amp; DERIVED QUANTITIES</span><h1 style="margin-top:6px">Unit Converter &amp; Dimensional Analysis</h1></div></div>
      <div class="op-grid-2">
        <div class="op-card">
          <div class="op-field"><label for="uQtySel">Physical Quantity</label><select id="uQtySel" class="op-select">${qKeys.map((k) => `<option value="${k}">${esc(OP.Units.QUANTITIES[k].label)} — ${esc(OP.Units.QUANTITIES[k].dim)}</option>`).join('')}</select></div>
          <div class="op-grid-3">
            <div class="op-field"><label for="uValInp">Value</label><input type="number" step="any" id="uValInp" class="op-input" value="100"/></div>
            <div class="op-field"><label for="uFromSel">From</label><select id="uFromSel" class="op-select"></select></div>
            <div class="op-field"><label for="uToSel">To</label><select id="uToSel" class="op-select"></select></div>
          </div>
          <div id="uOutBox" style="padding:14px;border-radius:10px;background:var(--op-indigo-soft);margin-top:10px"></div>
        </div>
        <div class="op-card">
          <strong style="font-size:14px;display:block;margin-bottom:8px">Dimensional Formula Reference</strong>
          <div class="op-table-wrap"><table class="op-table"><thead><tr><th>Quantity</th><th>SI Unit</th><th>Dimension</th></tr></thead><tbody>
            ${qKeys.map((k) => `<tr><td>${esc(OP.Units.QUANTITIES[k].label)}</td><td>${esc(OP.Units.QUANTITIES[k].si)}</td><td><strong>${esc(OP.Units.QUANTITIES[k].dim)}</strong></td></tr>`).join('')}
          </tbody></table></div>
        </div>
      </div>
    `;

    const populateUnits = () => {
      const q = OP.Units.QUANTITIES[$('uQtySel').value];
      const uList = Object.keys(q.units);
      $('uFromSel').innerHTML = uList.map((u, i) => `<option value="${esc(u)}"${i === 0 ? ' selected' : ''}>${esc(u)}</option>`).join('');
      $('uToSel').innerHTML = uList.map((u, i) => `<option value="${esc(u)}"${i === Math.min(1, uList.length - 1) ? ' selected' : ''}>${esc(u)}</option>`).join('');
      calcUnit();
    };
    const calcUnit = () => {
      try {
        const qk = $('uQtySel').value, v = parseFloat($('uValInp').value), fr = $('uFromSel').value, to = $('uToSel').value;
        const out = OP.Units.convert(qk, v, fr, to);
        $('uOutBox').innerHTML = `<strong style="font-size:18px">${OP.Units.formatNumber(out, 6)} ${esc(to)}</strong><div style="font-size:12px;color:var(--op-muted);margin-top:4px">Scientific: ${out.toExponential(4)} &middot; Engineering: ${OP.Units.toEngineeringNotation(out)} &middot; Dim: ${esc(OP.Units.QUANTITIES[qk].dim)}</div>`;
      } catch (err) { $('uOutBox').innerHTML = `<span style="color:var(--op-danger)">${esc(err.message)}</span>`; }
    };
    $('uQtySel').addEventListener('change', populateUnits);
    ['uValInp', 'uFromSel', 'uToSel'].forEach((id) => $(id).addEventListener('input', calcUnit));
    populateUnits();
  }

  /* ---------- MY WORKSPACE: SAVED EXPERIMENTS, NOTES & BACKUP (/open-physics/saved) ---------- */
  async function renderSavedView() {
    const main = $('opWsMain');
    const items = await OP.Storage.listItems();
    main.innerHTML = `
      <div class="op-ws-head">
        <div><span class="op-pill">LOCAL INDEXEDDB STORAGE</span><h1 style="margin-top:6px">My Experiments &amp; Notes</h1></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" id="opNewNoteBtn" class="op-btn op-btn-primary op-btn-sm">+ New Note</button>
          <button type="button" id="opExpBackupBtn" class="op-btn op-btn-sm">Export JSON Backup</button>
          <button type="button" id="opImpBackupBtn" class="op-btn op-btn-sm">Import Backup</button>
          <button type="button" id="opClearLocalBtn" class="op-btn op-btn-sm op-btn-danger">Clear Local Data</button>
        </div>
      </div>
      <p style="margin:0;font-size:12.5px;color:var(--op-muted)">All saved items stay private in your browser’s IndexedDB and do not automatically sync across devices. Export a JSON backup anytime.</p>
      <div class="op-grid-2">
        ${items.length ? items.map((it) => `
          <article class="op-card" style="display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;justify-content:space-between;align-items:center"><span class="op-pill">${esc(it.kind)}</span><small style="color:var(--op-muted)">${new Date(it.updatedAt).toLocaleDateString()}</small></div>
            <strong>${esc(it.title)}</strong>
            <p style="margin:0;font-size:12.5px;color:var(--op-muted)">${esc(it.summary || it.notes || '')}</p>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="op-btn op-btn-sm" data-dup-item="${esc(it.id)}">Duplicate</button>
              <button type="button" class="op-btn op-btn-sm op-btn-danger" data-del-item="${esc(it.id)}">Delete</button>
            </div>
          </article>
        `).join('') : '<div class="op-card"><p style="margin:0;color:var(--op-muted)">Your local Physics notebook is empty. Save simulations, lab trials, graphs, or create a note above.</p></div>'}
      </div>
    `;

    $('opNewNoteBtn')?.addEventListener('click', async () => {
      const title = window.prompt('Experiment note title:', 'Kinematics Lab Observations');
      if (!title || !title.trim()) return;
      const notes = window.prompt('Enter your observation / note:', 'Recorded range vs launch angle.');
      await OP.Storage.saveItem({ kind: 'note', title: title.trim(), notes: notes || '', summary: notes || '' });
      toast('Saved note locally.');
      renderSavedView();
    });
    $('opExpBackupBtn')?.addEventListener('click', async () => {
      const dump = await OP.Storage.exportBackup();
      OP.Storage.triggerDownload(new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' }), 'openphysics-backup.json');
      toast('Exported OpenPhysics backup JSON.');
    });
    $('opImpBackupBtn')?.addEventListener('click', () => $('opBackupFileInp')?.click());
    $('opClearLocalBtn')?.addEventListener('click', async () => {
      if (!window.confirm('Delete all locally stored OpenPhysics experiments and notes?')) return;
      await OP.Storage.clearAll();
      toast('Cleared local OpenPhysics data.');
      renderSavedView();
    });
    main.querySelectorAll('[data-dup-item]').forEach((b) => b.addEventListener('click', async () => {
      const it = items.find((x) => x.id === b.dataset.dupItem);
      if (!it) return;
      await OP.Storage.saveItem({ ...it, id: null, title: `Copy of ${it.title}` });
      renderSavedView();
    }));
    main.querySelectorAll('[data-del-item]').forEach((b) => b.addEventListener('click', async () => {
      await OP.Storage.deleteItem(b.dataset.delItem);
      renderSavedView();
    }));
  }

  function openTestsModal() {
    const res = OP.Tests.runAll();
    const passed = res.filter((r) => r.passed).length;
    if ($('opTestsBody')) {
      $('opTestsBody').innerHTML = `<strong>Validation Suite: ${passed}/${res.length} Passed</strong>` +
        res.map((r) => `<div style="padding:8px 10px;border-radius:8px;margin-top:6px;background:${r.passed ? 'var(--op-success-soft)' : 'var(--op-danger-soft)'};font-size:12.5px"><strong>${r.passed ? '✓' : '✗'} ${esc(r.name)}</strong><br/>${esc(r.detail)}</div>`).join('');
    }
    $('opTestsDialog')?.showModal();
  }

  /* =========================================================================
     4. INITIALIZE GLOBAL NAVIGATION, MOBILE BARS & LANDING SHOWCASE
     ========================================================================= */
  function init() {
    // Landing showcase simulation cards
    const scBox = $('opLpShowcase');
    if (scBox) {
      const picks = ['sim-projectile', 'sim-pendulum', 'sim-efield', 'sim-optics', 'sim-waves', 'sim-circuit'];
      scBox.innerHTML = picks.map((id) => {
        const s = OP.Simulations.getById(id);
        return `<article class="op-showcase-card">
          <div><span class="op-pill">${esc(s.category)}</span><h3>${esc(s.title)}</h3><p>${esc(s.shortDesc)}</p></div>
          <button type="button" class="op-btn op-btn-sm op-btn-primary" data-lp-sim="${s.id}">Open Simulation →</button>
        </article>`;
      }).join('');
      scBox.querySelectorAll('[data-lp-sim]').forEach((b) => b.addEventListener('click', () => navigate('/open-physics/simulations', { simId: b.dataset.lpSim })));
    }

    // Landing FAQ
    document.querySelectorAll('.op-faq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = $(btn.getAttribute('aria-controls'));
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        p?.classList.toggle('is-open', open);
      });
    });

    // Landing mobile drawer
    const closeLpMob = () => { if ($('opLpDrawer')) $('opLpDrawer').hidden = true; if ($('opLpDrawerBg')) $('opLpDrawerBg').hidden = true; };
    $('opLpMobOpen')?.addEventListener('click', () => { $('opLpDrawer').hidden = false; $('opLpDrawerBg').hidden = false; });
    $('opLpMobClose')?.addEventListener('click', closeLpMob);
    $('opLpDrawerBg')?.addEventListener('click', closeLpMob);

    // SPA links
    document.querySelectorAll('[data-op-nav]').forEach((el) => el.addEventListener('click', (e) => {
      e.preventDefault();
      closeLpMob();
      navigate(el.dataset.opNav);
    }));
    document.querySelectorAll('[data-ws-route]').forEach((b) => b.addEventListener('click', () => navigate(`/open-physics/${b.dataset.wsRoute}`)));

    // Workspace tablet sidebar drawer
    $('opWsMobToggle')?.addEventListener('click', () => {
      $('opWsSide')?.classList.add('is-open');
      if ($('opWsScrim')) $('opWsScrim').hidden = false;
    });
    $('opWsScrim')?.addEventListener('click', closeWsDrawer);

    // Mobile 5-Tab App Bottom Navigation (Home | Explore | Lab | Tools | More)
    document.querySelectorAll('[data-mob-route]').forEach((b) => b.addEventListener('click', () => {
      const r = b.dataset.mobRoute;
      if (r === 'more') {
        $('opMobMoreSheet').hidden = false;
        $('opMobMoreBg').hidden = false;
      } else if (r === 'tools') {
        navigate('/open-physics/calculators');
      } else {
        navigate(`/open-physics/${r}`);
      }
    }));
    $('opMobMoreBg')?.addEventListener('click', closeWsDrawer);
    $('opMobMoreClose')?.addEventListener('click', closeWsDrawer);
    document.querySelectorAll('[data-more-go]').forEach((b) => b.addEventListener('click', () => navigate(b.dataset.moreGo)));

    // Backup import file handler
    $('opBackupFileInp')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      try {
        const cnt = await OP.Storage.importBackup(JSON.parse(await f.text()));
        toast(`Imported ${cnt} saved item(s).`);
        if (state.route === 'saved') renderSavedView();
      } catch (err) { toast('Invalid OpenPhysics backup JSON.'); }
    });

    $('opTestsCloseBtn')?.addEventListener('click', () => $('opTestsDialog')?.close());
    window.addEventListener('popstate', () => handleRoute());
    handleRoute();
  }

  OP.App = { navigate, toast, openTestsModal };
  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);

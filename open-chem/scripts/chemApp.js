(function (root) {
  'use strict';

  const NS = (root.OpenChem = root.OpenChem || {});
  const $ = (id) => document.getElementById(id);

  let canvas = null;
  let currentProject = null;
  let saveTimer = null;

  const uiState = {
    wsTab: 'recent', // recent | my-projects | favourites | templates | imported
    wsQuery: '',
    wsSort: 'modified',
    leftTab: 'draw', // draw | templates | library | reactions | projects
    rightTab: 'properties', // properties | structure | analysis | notes
    tplCat: 'All',
    nmrNucleus: '1H',
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('ocToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function setSaveState(label, tone = 'is-green') {
    const el = $('ocSaveStatus');
    if (!el) return;
    el.textContent = label;
    el.className = `oc-pill ${tone}`;
  }

  function scheduleAutosave() {
    if (!currentProject || !canvas) return;
    setSaveState('Saving...', 'is-blue');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        currentProject.scene = NS.MolGraph.cloneScene(canvas.getScene());
        currentProject.title = ($('ocProjTitleInp')?.value || '').trim() || 'Untitled Structure';
        await NS.Storage.saveProject(currentProject);
        setSaveState('Saved locally', 'is-green');
      } catch (_) {
        setSaveState('Save failed', 'is-warn');
      }
    }, 800);
  }

  /* =========================================================================
     1. SPA ROUTER (/open-chem, /workspace, /editor, /editor/:id)
     ========================================================================= */
  function parseRoute(pathname) {
    const clean = String(pathname || '/open-chem').replace(/\/+$/, '') || '/open-chem';
    if (/\/open-chem\/editor\/([^/]+)$/.test(clean)) return { view: 'editor', projectId: RegExp.$1 };
    if (clean.endsWith('/open-chem/editor')) return { view: 'editor', projectId: null };
    if (clean.endsWith('/open-chem/workspace')) return { view: 'workspace' };
    if (clean.endsWith('/open-chem/features')) return { view: 'landing', section: 'features' };
    if (clean.endsWith('/open-chem/templates')) return { view: 'landing', section: 'templates' };
    if (clean.endsWith('/open-chem/about')) return { view: 'landing', section: 'about' };
    return { view: 'landing', section: null };
  }

  function navigate(path) {
    if (window.location.protocol !== 'file:') {
      window.history.pushState({}, '', path);
    }
    handleRoute(path);
  }

  async function handleRoute(overridePath = null) {
    const r = parseRoute(overridePath !== null ? overridePath : window.location.pathname);
    const lp = $('ocLandingView');
    const ws = $('ocWorkspaceView');
    const ed = $('ocEditorView');

    if (r.view === 'editor') {
      lp.classList.add('oc-hidden');
      ws.classList.add('oc-hidden');
      ed.classList.remove('oc-hidden');
      let proj = r.projectId ? await NS.Storage.getProject(r.projectId) : null;
      if (!proj) {
        const existing = await NS.Storage.listProjects();
        proj = existing[0] || await NS.Storage.createProject({
          title: 'Aspirin — Starter Structure',
          scene: NS.Templates.instantiateTemplate(NS.Templates.getById('tpl-aspirin')),
        });
      }
      openProjectInEditor(proj);
      return;
    }

    if (r.view === 'workspace') {
      lp.classList.add('oc-hidden');
      ed.classList.add('oc-hidden');
      ws.classList.remove('oc-hidden');
      await renderWorkspaceDashboard();
      return;
    }

    ws.classList.add('oc-hidden');
    ed.classList.add('oc-hidden');
    lp.classList.remove('oc-hidden');
    if (r.section) {
      const target = document.getElementById(`oc-lp-${r.section}`);
      if (target) setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }

  /* =========================================================================
     2. PROJECT DASHBOARD (/open-chem/workspace)
     ========================================================================= */
  async function renderWorkspaceDashboard() {
    const projects = await NS.Storage.listProjects();
    document.querySelectorAll('[data-ws-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.wsTab === uiState.wsTab);
    });

    const area = $('ocWsArea');
    if (!area) return;

    if (uiState.wsTab === 'templates') {
      const custom = await NS.Storage.listCustomTemplates();
      const all = [...custom, ...NS.Templates.TEMPLATES];
      const filtered = uiState.tplCat === 'All' ? all : all.filter((t) => t.category === uiState.tplCat);
      area.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">
          ${NS.Templates.CATEGORIES.map((c) => `<button type="button" class="oc-btn oc-btn-sm ${uiState.tplCat === c ? 'oc-btn-primary' : ''}" data-ws-tcat="${c}">${c}</button>`).join('')}
        </div>
        <div class="oc-proj-grid">
          ${filtered.map((t) => `
            <article class="oc-proj-card">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="oc-pill">${esc(t.category)}</span>
                <span style="font-size:11.5px;font-weight:700;color:var(--oc-teal)">${esc(t.formula || '')}</span>
              </div>
              <strong style="font-size:14.5px">${esc(t.title)}</strong>
              <p style="margin:0;font-size:12.5px;color:var(--oc-muted)">${esc(t.desc || '')}</p>
              <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" data-ws-use-tpl="${esc(t.id)}">Open in Editor →</button>
            </article>
          `).join('')}
        </div>
      `;
      area.querySelectorAll('[data-ws-tcat]').forEach((b) => {
        b.addEventListener('click', () => { uiState.tplCat = b.dataset.wsTcat; renderWorkspaceDashboard(); });
      });
      area.querySelectorAll('[data-ws-use-tpl]').forEach((b) => {
        b.addEventListener('click', async () => {
          const tpl = all.find((x) => x.id === b.dataset.wsUseTpl);
          if (!tpl) return;
          const proj = await NS.Storage.createProject({ title: tpl.title, scene: NS.Templates.instantiateTemplate(tpl) });
          navigate(`/open-chem/editor/${proj.id}`);
        });
      });
      return;
    }

    let list = projects.filter((p) => {
      if (uiState.wsTab === 'favourites') return Boolean(p.favourite);
      if (uiState.wsTab === 'imported') return Boolean(p.imported);
      return true;
    });

    if (uiState.wsQuery) {
      const q = uiState.wsQuery.toLowerCase();
      list = list.filter((p) => (p.title || '').toLowerCase().includes(q) || (p.formula || '').toLowerCase().includes(q));
    }

    list.sort((a, b) => uiState.wsSort === 'name'
      ? (a.title || '').localeCompare(b.title || '')
      : (b.updatedAt || 0) - (a.updatedAt || 0)
    );

    if (!list.length) {
      area.innerHTML = `
        <div style="padding:44px 20px;text-align:center;background:#ffffff;border:1px dashed var(--oc-border);border-radius:14px">
          <p style="margin:0 0 12px;font-weight:600">No chemistry projects here yet.</p>
          <button type="button" class="oc-btn oc-btn-primary" id="ocWsEmptyNew">+ Create New Structure</button>
        </div>
      `;
      $('ocWsEmptyNew')?.addEventListener('click', createBlankAndOpen);
      return;
    }

    area.innerHTML = `
      <div class="oc-proj-grid">
        ${list.map((p) => `
          <article class="oc-proj-card">
            <div class="oc-proj-preview" data-open-proj="${esc(p.id)}">
              <div style="text-align:center">
                <strong style="font-size:18px;color:var(--oc-accent)">${esc(p.formula || 'Empty')}</strong>
                <div style="font-size:11.5px;color:var(--oc-muted);margin-top:4px">${p.mw ? `${Number(p.mw).toFixed(2)} g/mol` : 'Blank canvas'} · ${(p.scene?.atoms || []).length} atoms</div>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <strong style="font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer" data-open-proj="${esc(p.id)}">${esc(p.title)}</strong>
              <button type="button" class="oc-btn oc-btn-sm" data-fav-proj="${esc(p.id)}" title="Favourite">${p.favourite ? '★' : '☆'}</button>
            </div>
            <span style="font-size:11.5px;color:var(--oc-muted)">Updated ${new Date(p.updatedAt).toLocaleDateString()}</span>
            <div style="display:flex;flex-wrap:wrap;gap:5px">
              <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" data-open-proj="${esc(p.id)}">Open</button>
              <button type="button" class="oc-btn oc-btn-sm" data-dup-proj="${esc(p.id)}">Duplicate</button>
              <button type="button" class="oc-btn oc-btn-sm" data-ren-proj="${esc(p.id)}">Rename</button>
              <button type="button" class="oc-btn oc-btn-sm oc-btn-danger" data-del-proj="${esc(p.id)}">Delete</button>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    area.querySelectorAll('[data-open-proj]').forEach((el) => el.addEventListener('click', () => navigate(`/open-chem/editor/${el.dataset.openProj}`)));
    area.querySelectorAll('[data-fav-proj]').forEach((b) => b.addEventListener('click', async () => {
      const p = await NS.Storage.getProject(b.dataset.favProj);
      if (!p) return;
      p.favourite = !p.favourite;
      await NS.Storage.saveProject(p);
      renderWorkspaceDashboard();
    }));
    area.querySelectorAll('[data-dup-proj]').forEach((b) => b.addEventListener('click', async () => {
      const p = await NS.Storage.getProject(b.dataset.dupProj);
      if (!p) return;
      await NS.Storage.createProject({ title: `Copy of ${p.title}`, scene: p.scene });
      toast('Project duplicated.');
      renderWorkspaceDashboard();
    }));
    area.querySelectorAll('[data-ren-proj]').forEach((b) => b.addEventListener('click', async () => {
      const p = await NS.Storage.getProject(b.dataset.renProj);
      if (!p) return;
      const nm = window.prompt('Rename project:', p.title);
      if (!nm || !nm.trim()) return;
      p.title = nm.trim();
      await NS.Storage.saveProject(p);
      renderWorkspaceDashboard();
    }));
    area.querySelectorAll('[data-del-proj]').forEach((b) => b.addEventListener('click', async () => {
      if (!window.confirm('Delete this project from browser storage?')) return;
      await NS.Storage.deleteProject(b.dataset.delProj);
      toast('Project deleted.');
      renderWorkspaceDashboard();
    }));
  }

  async function createBlankAndOpen() {
    const proj = await NS.Storage.createProject({ title: 'Untitled Structure' });
    navigate(`/open-chem/editor/${proj.id}`);
  }

  /* =========================================================================
     3. EDITOR MOUNTING, LEFT/RIGHT PANELS & LIVE ANALYSIS
     ========================================================================= */
  function openProjectInEditor(proj) {
    currentProject = proj;
    if ($('ocProjTitleInp')) $('ocProjTitleInp').value = proj.title || 'Untitled Structure';
    if (!canvas) {
      canvas = new NS.ChemCanvas($('ocCanvasSvg'), {
        onChange: () => {
          scheduleAutosave();
          renderRightSidebar();
          updateStatusBar();
        },
        onSelectChange: () => {
          renderRightSidebar();
          updateStatusBar();
        },
        onZoomChange: (pct) => {
          if ($('ocZoomLbl')) $('ocZoomLbl').textContent = `${pct}%`;
        },
      });
    }
    canvas.setStyle(proj.style || NS.Storage.getPrefs());
    canvas.setScene(proj.scene, { resetHistory: true });
    setSaveState('Saved locally', 'is-green');
    renderLeftSidebar();
    renderRightSidebar();
    updateStatusBar();
  }

  function updateStatusBar() {
    if (!canvas) return;
    const sc = canvas.getScene();
    const an = NS.Analysis.analyzeMolecule(sc.atoms, sc.bonds);
    const sel = canvas.getSelectionInfo();
    if ($('ocStatusInfo')) {
      $('ocStatusInfo').innerHTML = `Formula: <strong>${an.formula.html}</strong> &middot; MW: <strong>${an.mw.toFixed(2)} g/mol</strong> &middot; Atoms: ${an.heavyAtomCount} &middot; Bonds: ${an.bondCount} &middot; Rings: ${an.ringCount}`;
    }
    if ($('ocStatusSel')) {
      const selCount = sel.atoms.length + sel.bonds.length + sel.arrows.length;
      $('ocStatusSel').textContent = selCount ? `${selCount} selected` : `Tool: ${canvas.tool}`;
    }
  }

  function setActiveToolUI(tool, extra = {}) {
    if (!canvas) return;
    canvas.setTool(tool, extra);
    document.querySelectorAll('[data-oc-tool]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.ocTool === tool && (!extra.element || b.dataset.el === extra.element));
    });
    updateStatusBar();
  }

  async function renderLeftSidebar() {
    const box = $('ocLeftBody');
    if (!box) return;
    document.querySelectorAll('[data-left-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.leftTab === uiState.leftTab));

    if (uiState.leftTab === 'draw') {
      const commonEls = ['C', 'H', 'O', 'N', 'S', 'P', 'F', 'Cl', 'Br', 'I'];
      box.innerHTML = `
        <div>
          <strong style="font-size:11.5px;color:var(--oc-muted);text-transform:uppercase;display:block;margin-bottom:6px">Common Elements</strong>
          <div class="oc-elem-grid">
            ${commonEls.map((el) => `<button type="button" class="oc-elem-btn" data-el-pick="${el}">${el}</button>`).join('')}
          </div>
          <button type="button" class="oc-btn oc-btn-sm" id="ocLeftPTableBtn" style="width:100%;margin-top:7px">Full Periodic Table (118)...</button>
        </div>
        <div>
          <strong style="font-size:11.5px;color:var(--oc-muted);text-transform:uppercase;display:block;margin-bottom:6px">Rings &amp; Cycles</strong>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:5px">
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="ring-benzene">Benzene</button>
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="ring-cyclohexane">Cyclohexane</button>
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="ring-3">3-Ring</button>
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="ring-4">4-Ring</button>
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="ring-5">5-Ring</button>
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="ring-7">7-Ring</button>
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="ring-8">8-Ring</button>
            <button type="button" class="oc-btn oc-btn-sm" data-ring-pick="bracket">Polymer [ ]ₙ</button>
          </div>
        </div>
        <div>
          <strong style="font-size:11.5px;color:var(--oc-muted);text-transform:uppercase;display:block;margin-bottom:6px">Functional Groups (14)</strong>
          <input type="search" id="ocFgSearch" class="oc-input" style="margin-bottom:6px;padding:6px 9px" placeholder="Filter functional groups..." />
          <div id="ocFgList" style="display:flex;flex-direction:column;gap:4px">
            ${NS.Templates.FUNCTIONAL_GROUPS.map((fg) => `<button type="button" class="oc-btn oc-btn-sm" style="justify-content:space-between" data-fg-id="${fg.id}"><span>${esc(fg.name)}</span><span style="color:var(--oc-teal)">${esc(fg.formula)}</span></button>`).join('')}
          </div>
        </div>
      `;
      box.querySelectorAll('[data-el-pick]').forEach((b) => b.addEventListener('click', () => {
        setActiveToolUI('atom', { element: b.dataset.elPick });
        toast(`Element tool: ${b.dataset.elPick}`);
      }));
      box.querySelectorAll('[data-ring-pick]').forEach((b) => b.addEventListener('click', () => {
        setActiveToolUI(b.dataset.ringPick);
        toast(`Click canvas, atom, or bond to place ${b.textContent}.`);
      }));
      $('ocLeftPTableBtn')?.addEventListener('click', openPeriodicTableModal);
      $('ocFgSearch')?.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        box.querySelectorAll('[data-fg-id]').forEach((btn) => {
          btn.hidden = !btn.textContent.toLowerCase().includes(q);
        });
      });
      box.querySelectorAll('[data-fg-id]').forEach((b) => b.addEventListener('click', () => {
        const fg = NS.Templates.FUNCTIONAL_GROUPS.find((x) => x.id === b.dataset.fgId);
        if (!fg) return;
        setActiveToolUI('fg', { fg });
        toast(`Click an atom to attach ${fg.name} (${fg.formula}), or click blank canvas.`);
      }));
      return;
    }

    if (uiState.leftTab === 'templates') {
      const custom = await NS.Storage.listCustomTemplates();
      const all = [...custom, ...NS.Templates.TEMPLATES];
      box.innerHTML = `
        <input type="search" id="ocTplLeftSearch" class="oc-input" style="padding:6px 9px" placeholder="Search templates..." />
        <button type="button" class="oc-btn oc-btn-sm oc-btn-teal" id="ocSaveCustomTplBtn">+ Save Current as Template</button>
        <div style="display:flex;flex-direction:column;gap:5px" id="ocTplLeftList">
          ${all.map((t) => `<button type="button" class="oc-btn oc-btn-sm" style="justify-content:space-between;height:auto;padding:7px 10px" data-ins-tpl="${esc(t.id)}"><span>${esc(t.title)}</span><span style="color:var(--oc-muted);font-size:11px">${esc(t.formula || t.category)}</span></button>`).join('')}
        </div>
      `;
      $('ocTplLeftSearch')?.addEventListener('input', (e) => {
        const q = e.target.value.toLowerCase();
        box.querySelectorAll('[data-ins-tpl]').forEach((b) => { b.hidden = !b.textContent.toLowerCase().includes(q); });
      });
      $('ocSaveCustomTplBtn')?.addEventListener('click', async () => {
        const nm = window.prompt('Template name:', currentProject?.title || 'My Template');
        if (!nm || !nm.trim()) return;
        await NS.Storage.saveCustomTemplate({ title: nm.trim(), scene: canvas.getScene() });
        toast(`Saved custom template "${nm.trim()}".`);
        renderLeftSidebar();
      });
      box.querySelectorAll('[data-ins-tpl]').forEach((b) => b.addEventListener('click', () => {
        const tpl = all.find((x) => x.id === b.dataset.insTpl);
        if (!tpl) return;
        const frag = NS.Templates.instantiateTemplate(tpl, { centerX: 380, centerY: 240 });
        canvas.insertFragment(frag, { x: 380, y: 240 });
        toast(`Inserted ${tpl.title}.`);
      }));
      return;
    }

    if (uiState.leftTab === 'library') {
      box.innerHTML = `
        <p style="margin:0;font-size:12px;color:var(--oc-muted)">Explicit PubChem lookup (never auto-sends private structures).</p>
        <div style="display:flex;gap:5px">
          <input type="search" id="ocPubChemQuery" class="oc-input" style="padding:6px 9px" placeholder="e.g. Aspirin, Caffeine..." />
          <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocPubChemGo">Find</button>
        </div>
        <div id="ocPubChemResults" style="display:flex;flex-direction:column;gap:7px">
          ${NS.Research.CURATED_COMPOUNDS.slice(0, 8).map((c) => `
            <div style="padding:9px;border:1px solid var(--oc-border);border-radius:9px;background:var(--oc-bg);font-size:12px;display:flex;flex-direction:column;gap:4px">
              <strong>${esc(c.name)} <span style="color:var(--oc-teal)">${esc(c.formula)}</span></strong>
              <span style="color:var(--oc-muted);font-size:11px">MW ${c.mw} · CID ${c.cid}</span>
              <button type="button" class="oc-btn oc-btn-sm" data-ins-curated="${esc(c.name)}">Insert Structure</button>
            </div>
          `).join('')}
        </div>
      `;
      const wireCurated = () => {
        box.querySelectorAll('[data-ins-curated]').forEach((b) => b.addEventListener('click', () => {
          const c = NS.Research.CURATED_COMPOUNDS.find((x) => x.name === b.dataset.insCurated);
          if (!c) return;
          const parsed = NS.Formats.parseSmiles(c.smiles);
          canvas.insertFragment(parsed, { x: 380, y: 240 });
          toast(`Inserted ${c.name} (${c.formula}).`);
        }));
      };
      wireCurated();
      $('ocPubChemGo')?.addEventListener('click', async () => {
        const q = ($('ocPubChemQuery')?.value || '').trim();
        if (!q) return;
        const resBox = $('ocPubChemResults');
        resBox.innerHTML = '<p style="font-size:12px;color:var(--oc-muted)">Querying PubChem PUG REST API...</p>';
        try {
          const { results } = await NS.Research.searchPubChem(q, 'name');
          if (!results.length) {
            resBox.innerHTML = '<p style="font-size:12px;color:var(--oc-muted)">No matching compound found.</p>';
            return;
          }
          resBox.innerHTML = results.map((c, idx) => `
            <div style="padding:9px;border:1px solid var(--oc-border);border-radius:9px;background:var(--oc-bg);font-size:12px;display:flex;flex-direction:column;gap:4px">
              <strong>${esc(c.name)}</strong>
              <span style="color:var(--oc-muted);font-size:11px">${esc(c.formula)} · MW ${c.mw} · ${esc(c.source)}</span>
              <div style="display:flex;gap:5px;margin-top:2px">
                <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" data-pc-ins="${idx}">Insert</button>
                <a href="${esc(c.pubchemUrl)}" target="_blank" rel="noopener noreferrer" class="oc-btn oc-btn-sm">PubChem ↗</a>
              </div>
            </div>
          `).join('');
          resBox.querySelectorAll('[data-pc-ins]').forEach((btn) => btn.addEventListener('click', async () => {
            const cmp = results[Number(btn.dataset.pcIns)];
            try {
              const st = await NS.Research.loadCompoundStructure(cmp);
              canvas.insertFragment(st, { x: 380, y: 240 });
              toast(`Inserted ${cmp.name} from ${cmp.source}.`);
            } catch (err) { toast(err.message); }
          }));
        } catch (err) {
          resBox.innerHTML = `<p style="font-size:12px;color:var(--oc-error)">${esc(err.message)}</p>`;
        }
      });
      return;
    }

    if (uiState.leftTab === 'reactions') {
      const rxns = NS.Templates.TEMPLATES.filter((t) => t.category === 'Reactions');
      box.innerHTML = `
        <strong style="font-size:11.5px;color:var(--oc-muted);text-transform:uppercase">Reaction Arrows</strong>
        <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:5px">
          <button type="button" class="oc-btn oc-btn-sm" data-arr-tool="arrow-forward">→ Forward</button>
          <button type="button" class="oc-btn oc-btn-sm" data-arr-tool="arrow-reversible">⇄ Reversible</button>
          <button type="button" class="oc-btn oc-btn-sm" data-arr-tool="arrow-equilibrium">⇌ Equilibrium</button>
          <button type="button" class="oc-btn oc-btn-sm" data-arr-tool="arrow-curved">↷ Electron</button>
        </div>
        <strong style="font-size:11.5px;color:var(--oc-muted);text-transform:uppercase;margin-top:6px">Reaction Schemes</strong>
        ${rxns.map((r) => `<button type="button" class="oc-btn oc-btn-sm" style="justify-content:space-between;height:auto;padding:8px 10px" data-load-rxn="${r.id}"><span>${esc(r.title)}</span><span style="color:var(--oc-accent);font-size:10.5px">Load</span></button>`).join('')}
        <p style="margin:6px 0 0;font-size:11px;color:var(--oc-muted)">Note: Drawn reaction schemes are visual/stoichiometric models and are not experimentally validated.</p>
      `;
      box.querySelectorAll('[data-arr-tool]').forEach((b) => b.addEventListener('click', () => {
        setActiveToolUI(b.dataset.arrTool);
        toast('Drag across canvas to draw reaction arrow.');
      }));
      box.querySelectorAll('[data-load-rxn]').forEach((b) => b.addEventListener('click', () => {
        const tpl = NS.Templates.getById(b.dataset.loadRxn);
        if (!tpl) return;
        canvas.setScene(NS.Templates.instantiateTemplate(tpl), { resetHistory: false });
        canvas.pushHistory();
        toast(`Loaded ${tpl.title}.`);
      }));
      return;
    }

    if (uiState.leftTab === 'projects') {
      const list = await NS.Storage.listProjects();
      box.innerHTML = `
        <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocSideNewProj">+ New Project</button>
        <div style="display:flex;flex-direction:column;gap:5px">
          ${list.map((p) => `<button type="button" class="oc-btn oc-btn-sm ${p.id === currentProject?.id ? 'oc-btn-teal' : ''}" style="justify-content:space-between" data-sw-proj="${esc(p.id)}"><span style="overflow:hidden;text-overflow:ellipsis">${esc(p.title)}</span><span style="font-size:11px">${esc(p.formula || '')}</span></button>`).join('')}
        </div>
      `;
      $('ocSideNewProj')?.addEventListener('click', createBlankAndOpen);
      box.querySelectorAll('[data-sw-proj]').forEach((b) => b.addEventListener('click', () => navigate(`/open-chem/editor/${b.dataset.swProj}`)));
    }
  }

  function renderRightSidebar() {
    const box = $('ocRightBody');
    if (!box || !canvas) return;
    document.querySelectorAll('[data-right-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.rightTab === uiState.rightTab));

    const sc = canvas.getScene();
    const sel = canvas.getSelectionInfo();
    const targetAtoms = sel.atoms.length ? sel.atoms : sc.atoms;
    const targetIds = new Set(targetAtoms.map((a) => a.id));
    const targetBonds = sc.bonds.filter((b) => targetIds.has(b.a1) && targetIds.has(b.a2));
    const an = NS.Analysis.analyzeMolecule(targetAtoms, targetBonds);

    if (uiState.rightTab === 'properties') {
      // Selected Atom / Arrow Inspector + Live Molecular Properties
      let inspector = '';
      if (sel.atoms.length === 1) {
        const a = sel.atoms[0];
        inspector = `
          <div style="padding:10px;border:1px solid var(--oc-accent);border-radius:10px;background:var(--oc-purple-soft);display:flex;flex-direction:column;gap:8px">
            <strong style="font-size:12px;color:var(--oc-accent)">Selected Atom Inspector</strong>
            <div class="oc-grid-2">
              <div class="oc-field" style="margin:0"><label>Element</label><input type="text" id="ocInspEl" class="oc-input" value="${esc(a.el)}" maxlength="2"/></div>
              <div class="oc-field" style="margin:0"><label>Charge</label><input type="number" id="ocInspChg" class="oc-input" value="${a.charge || 0}" min="-4" max="4"/></div>
              <div class="oc-field" style="margin:0"><label>Isotope</label><input type="number" id="ocInspIso" class="oc-input" value="${a.isotope || 0}" min="0" max="300"/></div>
              <div class="oc-field" style="margin:0"><label>Atom Map</label><input type="number" id="ocInspMap" class="oc-input" value="${a.atomMap || 0}" min="0" max="99"/></div>
            </div>
          </div>`;
      } else if (sel.arrows.length === 1) {
        const ar = sel.arrows[0];
        inspector = `
          <div style="padding:10px;border:1px solid var(--oc-teal);border-radius:10px;background:var(--oc-teal-soft);display:flex;flex-direction:column;gap:6px">
            <strong style="font-size:12px;color:var(--oc-teal)">Reaction Arrow Conditions</strong>
            <input type="text" id="ocArrAbove" class="oc-input" placeholder="Catalyst / Reagent (above arrow)" value="${esc(ar.aboveText || '')}"/>
            <input type="text" id="ocArrBelow" class="oc-input" placeholder="Solvent, Temp, Yield (below arrow)" value="${esc(ar.belowText || '')}"/>
          </div>`;
      }

      box.innerHTML = `
        ${inspector}
        <span class="oc-pill is-teal" style="width:fit-content">${sel.atoms.length ? 'Selected Fragment' : 'Full Structure'} · Calculated</span>
        <div class="oc-prop-grid">
          <div class="oc-prop-tile"><span>Formula</span><strong>${an.formula.html}</strong></div>
          <div class="oc-prop-tile"><span>Mol. Weight</span><strong>${an.mw.toFixed(2)} g/mol</strong></div>
          <div class="oc-prop-tile"><span>Exact Mass</span><strong>${an.exactMass.toFixed(4)} Da</strong></div>
          <div class="oc-prop-tile"><span>Net Charge</span><strong>${an.netCharge > 0 ? `+${an.netCharge}` : an.netCharge}</strong></div>
          <div class="oc-prop-tile"><span>Atoms / Bonds</span><strong>${an.atomCount} / ${an.bondCount}</strong></div>
          <div class="oc-prop-tile"><span>Rings / Rot.</span><strong>${an.ringCount} / ${an.rotatableBonds}</strong></div>
          <div class="oc-prop-tile"><span>HBD / HBA</span><strong>${an.hbd} / ${an.hba}</strong></div>
          <div class="oc-prop-tile"><span>TPSA / Est. LogP</span><strong>${an.tpsa} Å² / ${an.logP}</strong></div>
        </div>
        <div class="oc-field" style="margin-top:4px">
          <label>Generated SMILES</label>
          <input type="text" class="oc-input" readonly value="${esc(NS.Formats.exportSmiles(targetAtoms, targetBonds))}" />
        </div>
      `;

      if (sel.atoms.length === 1) {
        const a = sel.atoms[0];
        const syncA = () => {
          const elObj = NS.Elements.getElement($('ocInspEl').value.trim());
          if (elObj) a.el = elObj.symbol;
          a.charge = parseInt($('ocInspChg').value, 10) || 0;
          a.isotope = parseInt($('ocInspIso').value, 10) || 0;
          a.atomMap = parseInt($('ocInspMap').value, 10) || 0;
          canvas.pushHistory();
          canvas.render();
          updateStatusBar();
        };
        ['ocInspEl', 'ocInspChg', 'ocInspIso', 'ocInspMap'].forEach((id) => $(id)?.addEventListener('change', syncA));
      } else if (sel.arrows.length === 1) {
        const ar = sel.arrows[0];
        const syncAr = () => {
          ar.aboveText = $('ocArrAbove').value;
          ar.belowText = $('ocArrBelow').value;
          canvas.pushHistory();
          canvas.render();
        };
        $('ocArrAbove')?.addEventListener('input', syncAr);
        $('ocArrBelow')?.addEventListener('input', syncAr);
      }
      return;
    }

    if (uiState.rightTab === 'structure') {
      box.innerHTML = `
        <strong style="font-size:12px">Structure Validation</strong>
        ${an.warnings.length
          ? `<ul style="margin:0;padding-left:18px;font-size:12px;color:#92400e;display:flex;flex-direction:column;gap:5px">${an.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`
          : '<p style="margin:0;font-size:12.5px;color:var(--oc-green)">✓ No valence or geometry issues detected.</p>'}
        <strong style="font-size:12px;margin-top:8px">Functional Groups Identified</strong>
        <div style="display:flex;flex-wrap:wrap;gap:5px">
          ${an.functionalGroups.length
            ? an.functionalGroups.map((f) => `<span class="oc-pill is-blue">${esc(f)}</span>`).join('')
            : '<span style="font-size:12px;color:var(--oc-muted)">Hydrocarbon skeleton / none detected.</span>'}
        </div>
        <strong style="font-size:12px;margin-top:8px">Stereochemistry</strong>
        <p style="margin:0;font-size:12px;color:var(--oc-muted)">
          Tetrahedral centres: <strong>${an.stereo.tetrahedralCenters.length}</strong> &middot; Double-bond centres: <strong>${an.stereo.ezBonds.length}</strong>
        </p>
        <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocRightCleanBtn" style="margin-top:6px">Clean Structure (2D Layout)</button>
      `;
      $('ocRightCleanBtn')?.addEventListener('click', () => {
        canvas.cleanCurrentStructure();
        toast('Structure cleaned (connectivity preserved).');
      });
      return;
    }

    if (uiState.rightTab === 'analysis') {
      const comps = NS.MolGraph.getConnectedComponents(sc);
      const dupHtml = comps.length >= 2
        ? (() => {
            const cmp = NS.Analysis.compareTwoFragments(comps[0], comps[1]);
            return `<div style="padding:9px;border:1px solid var(--oc-border);border-radius:9px;background:var(--oc-bg);font-size:12px">
              <strong>Fragment 1 vs Fragment 2</strong><br/>
              ${esc(cmp.formulaA)} vs ${esc(cmp.formulaB)} (&Delta;MW: ${cmp.mwDiff} g/mol)<br/>
              ${cmp.likelyDuplicate ? '<span style="color:var(--oc-accent);font-weight:700">Matching formula &amp; topology</span>' : 'Distinct structures'}
            </div>`;
          })()
        : '';

      box.innerHTML = `
        <strong style="font-size:12px">ADME &amp; Rule-of-5 Screening</strong>
        <div style="padding:10px;border:1px solid var(--oc-border);border-radius:10px;background:var(--oc-bg);font-size:12px;display:flex;flex-direction:column;gap:4px">
          <span class="oc-pill ${an.lipinski?.passed ? 'is-green' : 'is-warn'}" style="width:fit-content">${an.lipinski?.passed ? '0–1 Violations (Pass)' : `${an.lipinski?.violations.length || 0} Rule Alerts`}</span>
          <span>MW: ${an.mw.toFixed(1)} &middot; Est. LogP: ${an.logP} &middot; TPSA: ${an.tpsa} Å²</span>
          <span style="font-size:11px;color:var(--oc-muted)">Computational screening estimate only — not clinical or experimental evidence.</span>
        </div>
        ${dupHtml}
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px">
          <button type="button" class="oc-btn oc-btn-sm" id="ocOpenNmrBtn">Open ¹H / ¹³C NMR Workbench</button>
          <button type="button" class="oc-btn oc-btn-sm" id="ocOpenCalcBtn">Stoichiometry &amp; Lab Calculators</button>
          <button type="button" class="oc-btn oc-btn-sm oc-btn-teal" id="ocOpenAssistBtn">Ask Local Chem Assistant</button>
        </div>
      `;
      $('ocOpenNmrBtn')?.addEventListener('click', openNmrModal);
      $('ocOpenCalcBtn')?.addEventListener('click', () => $('ocCalcDialog')?.showModal());
      $('ocOpenAssistBtn')?.addEventListener('click', () => $('ocAssistDialog')?.showModal());
      return;
    }

    if (uiState.rightTab === 'notes') {
      box.innerHTML = `
        <div style="display:flex;gap:4px;flex-wrap:wrap">
          <button type="button" class="oc-btn oc-btn-sm" id="ocNoteSub">X₂</button>
          <button type="button" class="oc-btn oc-btn-sm" id="ocNoteSup">X²</button>
          <button type="button" class="oc-btn oc-btn-sm" id="ocNoteAttach">Attach Formula</button>
        </div>
        <div id="ocNotesEditable" contenteditable="true" style="min-height:240px;padding:10px;border:1px solid var(--oc-border);border-radius:10px;background:var(--oc-bg);font-size:13px;line-height:1.55;outline:none">${currentProject?.notesHtml || ''}</div>
        <p style="margin:0;font-size:11px;color:var(--oc-muted)">Notes export alongside your structure when downloading PDF.</p>
      `;
      const ed = $('ocNotesEditable');
      ed?.addEventListener('input', () => {
        if (currentProject) {
          currentProject.notesHtml = ed.innerHTML;
          scheduleAutosave();
        }
      });
      $('ocNoteSub')?.addEventListener('click', () => { ed.focus(); document.execCommand('subscript'); });
      $('ocNoteSup')?.addEventListener('click', () => { ed.focus(); document.execCommand('superscript'); });
      $('ocNoteAttach')?.addEventListener('click', () => {
        ed.focus();
        document.execCommand('insertHTML', false, ` <strong>${an.formula.html}</strong> (MW ${an.mw.toFixed(2)} g/mol) `);
        if (currentProject) { currentProject.notesHtml = ed.innerHTML; scheduleAutosave(); }
      });
    }
  }

  /* =========================================================================
     4. INTERACTIVE MODALS (Periodic Table, Converter, Calculators, NMR, Export, Assistant)
     ========================================================================= */
  function openPeriodicTableModal() {
    const grid = $('ocPTableGrid');
    const info = $('ocPTInfo');
    if (grid && !grid.children.length) {
      grid.innerHTML = NS.Elements.LIST.map((el) => `
        <button type="button" class="oc-pt-cell" data-pt-sym="${el.symbol}" style="grid-column:${el.group};grid-row:${el.period}" title="${esc(el.name)} (${el.mass})">
          <small>${el.z}</small>
          <strong style="color:${el.color}">${el.symbol}</strong>
        </button>
      `).join('');
      grid.querySelectorAll('[data-pt-sym]').forEach((b) => {
        b.addEventListener('click', () => {
          const el = NS.Elements.getElement(b.dataset.ptSym);
          if (!el) return;
          if (info) {
            info.innerHTML = `<strong>${el.z} ${el.name} (${el.symbol})</strong> &middot; Mass: ${el.mass} &middot; ${el.categoryName} &middot; Config: ${el.config} &middot; Ox: ${el.oxStates} <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocPTUseBtn" style="margin-left:8px">Select for Drawing</button>`;
            $('ocPTUseBtn')?.addEventListener('click', () => {
              setActiveToolUI('atom', { element: el.symbol });
              $('ocPTDialog').close();
              toast(`Active element set to ${el.name} (${el.symbol}).`);
            });
          }
        });
      });
    }
    $('ocPTDialog')?.showModal();
  }

  function openNmrModal() {
    renderNmrModalContent();
    $('ocNmrDialog')?.showModal();
  }

  function renderNmrModalContent() {
    const key = uiState.nmrNucleus === '13C' ? 'nmr13C' : 'nmr1H';
    const peaks = currentProject?.[key] || [];
    if ($('ocNmrSvgWrap')) $('ocNmrSvgWrap').innerHTML = NS.Analysis.renderNmrSpectrumSvg(peaks, uiState.nmrNucleus);
    if ($('ocNmrTableBody')) {
      $('ocNmrTableBody').innerHTML = peaks.length
        ? peaks.map((p, i) => `<tr><td>${Number(p.shift).toFixed(2)}</td><td>${p.integration || 1}</td><td>${esc(p.multiplicity || 's')}</td><td>${esc(p.jHz || '—')}</td><td>${esc(p.note || '')}</td><td><button type="button" class="oc-btn oc-btn-sm oc-btn-danger" data-rm-pk="${i}">&times;</button></td></tr>`).join('')
        : '<tr><td colspan="6" style="text-align:center;color:var(--oc-muted)">No experimental peaks entered yet. Add a peak below or generate heuristic estimates.</td></tr>';
      $('ocNmrTableBody').querySelectorAll('[data-rm-pk]').forEach((b) => b.addEventListener('click', () => {
        currentProject[key].splice(Number(b.dataset.rmPk), 1);
        scheduleAutosave();
        renderNmrModalContent();
      }));
    }
  }

  /* =========================================================================
     5. BOOTSTRAP & EVENT WIRING
     ========================================================================= */
  function init() {
    // Render featured templates on Landing Page
    const lpTpl = $('ocLpTplGrid');
    if (lpTpl) {
      const feats = NS.Templates.TEMPLATES.filter((t) => t.featured);
      lpTpl.innerHTML = feats.map((t) => `
        <article class="oc-tpl-card">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="oc-pill">${esc(t.category)}</span>
              <span style="font-size:12px;font-weight:700;color:var(--oc-teal)">${esc(t.formula)}</span>
            </div>
            <h3>${esc(t.title)}</h3>
            <p>${esc(t.desc)}</p>
          </div>
          <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" data-lp-tpl="${esc(t.id)}">Open Template →</button>
        </article>
      `).join('');
      lpTpl.querySelectorAll('[data-lp-tpl]').forEach((b) => b.addEventListener('click', async () => {
        const tpl = NS.Templates.getById(b.dataset.lpTpl);
        if (!tpl) return;
        const proj = await NS.Storage.createProject({ title: tpl.title, scene: NS.Templates.instantiateTemplate(tpl) });
        navigate(`/open-chem/editor/${proj.id}`);
      }));
    }

    // Landing FAQ Accordion
    document.querySelectorAll('.oc-faq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = $(btn.getAttribute('aria-controls'));
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        p?.classList.toggle('is-open', open);
      });
    });

    // Landing Mobile Menu
    const closeLpMob = () => {
      if ($('ocMobDrawer')) $('ocMobDrawer').hidden = true;
      if ($('ocMobBackdrop')) $('ocMobBackdrop').hidden = true;
      document.body.classList.remove('oc-locked');
    };
    $('ocLpMobOpen')?.addEventListener('click', () => {
      $('ocMobDrawer').hidden = false;
      $('ocMobBackdrop').hidden = false;
      document.body.classList.add('oc-locked');
    });
    $('ocLpMobClose')?.addEventListener('click', closeLpMob);
    $('ocMobBackdrop')?.addEventListener('click', closeLpMob);
    $('ocMobDrawer')?.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeLpMob));

    // SPA links
    document.querySelectorAll('[data-oc-nav]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        closeLpMob();
        navigate(el.dataset.ocNav);
      });
    });

    // Workspace Dashboard events
    document.querySelectorAll('[data-ws-tab]').forEach((b) => b.addEventListener('click', () => {
      uiState.wsTab = b.dataset.wsTab;
      renderWorkspaceDashboard();
    }));
    $('ocWsNewBtn')?.addEventListener('click', createBlankAndOpen);
    $('ocWsSearch')?.addEventListener('input', (e) => { uiState.wsQuery = e.target.value; renderWorkspaceDashboard(); });
    $('ocWsSort')?.addEventListener('change', (e) => { uiState.wsSort = e.target.value; renderWorkspaceDashboard(); });
    $('ocWsImportBtn')?.addEventListener('click', () => $('ocChemFileInput')?.click());
    $('ocWsBackupBtn')?.addEventListener('click', async () => {
      const dump = await NS.Storage.exportAllBackup();
      NS.Formats.triggerDownload(new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' }), 'openchem-backup.json');
      toast('Exported Open Chem backup JSON.');
    });
    $('ocWsClearDataBtn')?.addEventListener('click', async () => {
      if (!window.confirm('Delete all locally stored Open Chem projects and preferences?')) return;
      await NS.Storage.clearAllLocalData();
      toast('All local Open Chem data cleared.');
      renderWorkspaceDashboard();
    });

    // Chemical File Import (.mol, .sdf, .smi, .rxn, .cdxml, .json backup)
    $('ocChemFileInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const text = await f.text();
      try {
        if (ext === 'json') {
          const cnt = await NS.Storage.importBackup(JSON.parse(text));
          toast(`Restored ${cnt} project(s) from backup.`);
          renderWorkspaceDashboard();
          return;
        }
        let parsed;
        if (ext === 'mol') parsed = NS.Formats.parseMolV2000(text);
        else if (ext === 'sdf') parsed = NS.Formats.parseSdf(text);
        else if (ext === 'rxn') parsed = NS.Formats.parseRxnV2000(text);
        else if (ext === 'cdxml') parsed = NS.Formats.parseCdxml(text);
        else parsed = NS.Formats.parseSmiles(text);

        const scene = { atoms: parsed.atoms || [], bonds: parsed.bonds || [], arrows: parsed.arrows || [], brackets: [] };
        const proj = await NS.Storage.createProject({ title: parsed.title || f.name.replace(/\.[^.]+$/, ''), scene, imported: true });
        navigate(`/open-chem/editor/${proj.id}`);
        toast(`Imported ${f.name}.`);
      } catch (err) {
        toast(err.message || 'Could not parse chemical file.');
      }
    });

    // Editor Top Bar, Menus & Toolbar
    $('ocProjTitleInp')?.addEventListener('input', scheduleAutosave);
    $('ocUndoBtn')?.addEventListener('click', () => canvas?.undo());
    $('ocRedoBtn')?.addEventListener('click', () => canvas?.redo());
    $('ocZoomOutBtn')?.addEventListener('click', () => canvas?.setZoom(canvas.zoom * 0.88));
    $('ocZoomInBtn')?.addEventListener('click', () => canvas?.setZoom(canvas.zoom * 1.14));
    $('ocCleanBtn')?.addEventListener('click', () => { canvas?.cleanCurrentStructure(); toast('Structure cleaned.'); });
    $('ocExportOpenBtn')?.addEventListener('click', () => $('ocExportDialog')?.showModal());

    document.querySelectorAll('[data-oc-tool]').forEach((b) => {
      b.addEventListener('click', () => setActiveToolUI(b.dataset.ocTool, { element: b.dataset.el }));
    });
    document.querySelectorAll('[data-left-tab]').forEach((b) => {
      b.addEventListener('click', () => { uiState.leftTab = b.dataset.leftTab; renderLeftSidebar(); });
    });
    document.querySelectorAll('[data-right-tab]').forEach((b) => {
      b.addEventListener('click', () => { uiState.rightTab = b.dataset.rightTab; renderRightSidebar(); });
    });

    // Mobile bottom bar panel drawers
    $('ocMobLeftBtn')?.addEventListener('click', () => {
      $('ocEdGrid')?.classList.toggle('mob-left-open');
      $('ocEdGrid')?.classList.remove('mob-right-open');
    });
    $('ocMobRightBtn')?.addEventListener('click', () => {
      $('ocEdGrid')?.classList.toggle('mob-right-open');
      $('ocEdGrid')?.classList.remove('mob-left-open');
    });
    $('ocMobCleanBtn')?.addEventListener('click', () => { canvas?.cleanCurrentStructure(); toast('Cleaned.'); });
    $('ocMobExportBtn')?.addEventListener('click', () => $('ocExportDialog')?.showModal());

    // Dropdown Menubar
    const closeMenus = () => {
      document.querySelectorAll('.oc-menu-drop').forEach((d) => (d.hidden = true));
      document.querySelectorAll('.oc-menu-btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    };
    document.querySelectorAll('.oc-menu-btn').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const d = b.nextElementSibling;
        const willOpen = d.hidden;
        closeMenus();
        d.hidden = !willOpen;
        b.setAttribute('aria-expanded', String(willOpen));
      });
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.oc-menu-wrap')) closeMenus(); });

    document.querySelectorAll('[data-oc-act]').forEach((b) => {
      b.addEventListener('click', async () => {
        const act = b.dataset.ocAct;
        closeMenus();
        if (act === 'new') createBlankAndOpen();
        else if (act === 'workspace') navigate('/open-chem/workspace');
        else if (act === 'save') { scheduleAutosave(); toast('Saved locally to IndexedDB.'); }
        else if (act === 'import') $('ocChemFileInput')?.click();
        else if (act === 'export') $('ocExportDialog')?.showModal();
        else if (act === 'undo') canvas?.undo();
        else if (act === 'redo') canvas?.redo();
        else if (act === 'copy') { if (canvas?.copySelection()) toast('Copied selection.'); }
        else if (act === 'paste') { if (canvas?.pasteClipboard()) toast('Pasted fragment.'); }
        else if (act === 'rotate') canvas?.rotateSelection(30);
        else if (act === 'delete') canvas?.deleteSelection();
        else if (act === 'toggle-grid') {
          const next = !(canvas.style.showGrid !== false);
          canvas.setStyle({ showGrid: next });
          NS.Storage.savePrefs({ showGrid: next });
        } else if (act === 'toggle-nums') {
          canvas.setStyle({ showAtomNumbers: !canvas.style.showAtomNumbers });
        } else if (act === 'toggle-left') $('ocEdGrid')?.classList.toggle('no-left');
        else if (act === 'toggle-right') $('ocEdGrid')?.classList.toggle('no-right');
        else if (act === 'reset-view') canvas?.resetView();
        else if (act === 'clean') { canvas?.cleanCurrentStructure(); toast('Structure cleaned.'); }
        else if (act === 'convert-name') $('ocConvertDialog')?.showModal();
        else if (act === 'ptable') openPeriodicTableModal();
        else if (act === 'calcs') $('ocCalcDialog')?.showModal();
        else if (act === 'nmr') openNmrModal();
        else if (act === 'assistant') $('ocAssistDialog')?.showModal();
        else if (act === 'style') $('ocStyleDialog')?.showModal();
        else if (act === 'shortcuts') $('ocShortcutsDialog')?.showModal();
        else if (act === 'run-tests') {
          const res = NS.ChemTests.runAll();
          const pass = res.filter((x) => x.passed).length;
          $('ocTestOutput').innerHTML = `<strong>Scientific Validation Suite: ${pass}/${res.length} Passed</strong>` +
            res.map((r) => `<div style="padding:8px 10px;border-radius:8px;margin-top:6px;background:${r.passed ? 'var(--oc-green-soft)' : '#fff1f2'};color:${r.passed ? '#166534' : '#991b1b'};font-size:12.5px"><strong>${r.passed ? '✓' : '✗'} ${esc(r.name)}</strong><br/>${esc(r.detail)}</div>`).join('');
          $('ocTestsDialog')?.showModal();
        }
      });
    });

    // Modal Close Buttons
    document.querySelectorAll('[data-close-dlg]').forEach((b) => {
      b.addEventListener('click', () => $(b.dataset.closeDlg)?.close());
    });

    // Name / SMILES / InChI Converter Modal
    $('ocConvRunBtn')?.addEventListener('click', async () => {
      const mode = $('ocConvMode').value;
      const val = ($('ocConvInput').value || '').trim();
      const out = $('ocConvResult');
      if (!val) return;
      try {
        if (mode === 'smiles') {
          const parsed = NS.Formats.parseSmiles(val);
          const an = NS.Analysis.analyzeMolecule(parsed.atoms, parsed.bonds);
          out.innerHTML = `<div style="padding:10px;border-radius:9px;background:var(--oc-green-soft);font-size:12.5px"><strong>Valid SMILES:</strong> ${an.formula.html} (MW ${an.mw.toFixed(2)} g/mol) <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocConvInsBtn" style="margin-left:8px">Insert into Canvas</button></div>`;
          $('ocConvInsBtn')?.addEventListener('click', () => {
            canvas.insertFragment(parsed, { x: 380, y: 240 });
            $('ocConvertDialog').close();
            toast('Inserted SMILES structure.');
          });
        } else {
          out.innerHTML = '<p style="font-size:12.5px;color:var(--oc-muted)">Resolving compound identifier...</p>';
          const { results } = await NS.Research.searchPubChem(val, mode);
          if (!results.length) {
            out.innerHTML = '<p style="font-size:12.5px;color:var(--oc-error)">No unambiguous match found. Check spelling or try SMILES.</p>';
            return;
          }
          const top = results[0];
          out.innerHTML = `<div style="padding:10px;border-radius:9px;background:var(--oc-purple-soft);font-size:12.5px;display:flex;flex-direction:column;gap:6px">
            <strong>${esc(top.name)} (${esc(top.formula)})</strong>
            <span>Source: ${esc(top.source)} &middot; Confidence: ${esc(top.confidence)} &middot; CID ${top.cid}</span>
            <span>SMILES: <code>${esc(top.smiles)}</code></span>
            <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="ocConvConfirmBtn" style="width:fit-content">Confirm &amp; Insert Structure</button>
          </div>`;
          $('ocConvConfirmBtn')?.addEventListener('click', async () => {
            const st = await NS.Research.loadCompoundStructure(top);
            canvas.insertFragment(st, { x: 380, y: 240 });
            $('ocConvertDialog').close();
            toast(`Inserted ${top.name}.`);
          });
        }
      } catch (err) {
        out.innerHTML = `<p style="font-size:12.5px;color:var(--oc-error)">${esc(err.message)}</p>`;
      }
    });

    // Calculators & Equation Balancer Modal
    $('ocBalBtn')?.addEventListener('click', () => {
      try {
        const res = NS.Analysis.balanceEquation($('ocBalInput').value);
        $('ocBalOut').innerHTML = `<span style="color:var(--oc-green);font-weight:700">${res.html}</span>`;
      } catch (err) {
        $('ocBalOut').innerHTML = `<span style="color:var(--oc-error)">${esc(err.message)}</span>`;
      }
    });
    $('ocFormulaCalcBtn')?.addEventListener('click', () => {
      try {
        const r = NS.Analysis.parseFormulaString($('ocFormulaCalcInp').value);
        $('ocFormulaCalcOut').innerHTML = `<strong>${r.formatted.html}</strong> &middot; MW: <strong>${r.mw.toFixed(4)} g/mol</strong> &middot; Exact Mass: <strong>${r.exactMass.toFixed(4)} Da</strong>`;
      } catch (err) {
        $('ocFormulaCalcOut').innerHTML = `<span style="color:var(--oc-error)">${esc(err.message)}</span>`;
      }
    });
    $('ocMolCalcBtn')?.addEventListener('click', () => {
      const mass = parseFloat($('ocCalcMass').value) || 0;
      const mw = parseFloat($('ocCalcMw').value) || 1;
      const volL = parseFloat($('ocCalcVol').value) || 1;
      const moles = mass / mw;
      const molarity = moles / volL;
      $('ocMolCalcOut').textContent = `Moles: ${moles.toFixed(4)} mol  |  Molarity: ${molarity.toFixed(4)} M`;
    });
    $('ocDilCalcBtn')?.addEventListener('click', () => {
      const c1 = parseFloat($('ocDilC1').value) || 1;
      const c2 = parseFloat($('ocDilC2').value) || 0.1;
      const v2 = parseFloat($('ocDilV2').value) || 100;
      const v1 = (c2 * v2) / c1;
      $('ocDilCalcOut').textContent = `Stock volume V₁ needed: ${v1.toFixed(2)} mL + ${(v2 - v1).toFixed(2)} mL solvent (simplified dilution C₁V₁ = C₂V₂)`;
    });
    $('ocYieldCalcBtn')?.addEventListener('click', () => {
      const actual = parseFloat($('ocYieldAct').value) || 0;
      const theo = parseFloat($('ocYieldTheo').value) || 1;
      $('ocYieldCalcOut').textContent = `Percentage Yield: ${((actual / theo) * 100).toFixed(2)}%`;
    });

    // NMR Workbench Modal
    document.querySelectorAll('[data-nmr-nuc]').forEach((b) => b.addEventListener('click', () => {
      uiState.nmrNucleus = b.dataset.nmrNuc;
      document.querySelectorAll('[data-nmr-nuc]').forEach((x) => x.classList.toggle('oc-btn-primary', x === b));
      renderNmrModalContent();
    }));
    $('ocNmrAddBtn')?.addEventListener('click', () => {
      if (!currentProject) return;
      const key = uiState.nmrNucleus === '13C' ? 'nmr13C' : 'nmr1H';
      currentProject[key] = currentProject[key] || [];
      currentProject[key].push({
        shift: parseFloat($('ocNmrShift').value) || 0,
        integration: parseInt($('ocNmrInt').value, 10) || 1,
        multiplicity: $('ocNmrMult').value || 's',
        jHz: $('ocNmrJ').value.trim(),
        note: $('ocNmrNote').value.trim(),
      });
      scheduleAutosave();
      renderNmrModalContent();
    });
    $('ocNmrEstBtn')?.addEventListener('click', () => {
      if (!currentProject || !canvas) return;
      const key = uiState.nmrNucleus === '13C' ? 'nmr13C' : 'nmr1H';
      currentProject[key] = NS.Analysis.estimateNmrPeaks(canvas.getScene().atoms, canvas.getScene().bonds, uiState.nmrNucleus);
      scheduleAutosave();
      renderNmrModalContent();
      toast('Generated heuristic shift estimates (not experimental measurements).');
    });

    // Diagram Style Presets Modal
    $('ocStylePresetSel')?.addEventListener('change', (e) => {
      const presets = {
        minimal: { bondThickness: 2, fontSize: 14, bondColor: '#171A22', colorHeteroatoms: true },
        'acs-inspired': { bondThickness: 1.6, fontSize: 12, bondColor: '#000000', colorHeteroatoms: false },
        presentation: { bondThickness: 2.8, fontSize: 16, bondColor: '#171A22', colorHeteroatoms: true },
        teaching: { bondThickness: 2.4, fontSize: 15, bondColor: '#5143B8', colorHeteroatoms: true },
        research: { bondThickness: 1.8, fontSize: 13, bondColor: '#171A22', colorHeteroatoms: true },
      };
      const patch = presets[e.target.value] || presets.minimal;
      canvas?.setStyle({ preset: e.target.value, ...patch });
      NS.Storage.savePrefs({ preset: e.target.value, ...patch });
      toast(`Applied ${e.target.value} diagram preset.`);
    });

    // Export Modal (MOL, SDF, SMILES, RXN, CDXML, SVG, PNG, PDF)
    document.querySelectorAll('[data-exp-fmt]').forEach((b) => {
      b.addEventListener('click', async () => {
        if (!canvas || !currentProject) return;
        const fmt = b.dataset.expFmt;
        const sc = canvas.getScene();
        const base = (currentProject.title || 'openchem-structure').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const transparent = Boolean($('ocExpTrans')?.checked);
        const scale = Number($('ocExpScale')?.value) || 2;
        try {
          if (fmt === 'mol') {
            NS.Formats.triggerDownload(new Blob([NS.Formats.exportMolV2000(sc.atoms, sc.bonds, currentProject.title)], { type: 'chemical/x-mdl-molfile' }), `${base}.mol`);
          } else if (fmt === 'sdf') {
            NS.Formats.triggerDownload(new Blob([NS.Formats.exportSdf(sc, currentProject.title)], { type: 'chemical/x-mdl-sdfile' }), `${base}.sdf`);
          } else if (fmt === 'smiles') {
            const sm = NS.Formats.exportSmiles(sc.atoms, sc.bonds);
            NS.Formats.triggerDownload(new Blob([`${sm}\t${currentProject.title}\n`], { type: 'text/plain' }), `${base}.smi`);
          } else if (fmt === 'rxn') {
            NS.Formats.triggerDownload(new Blob([NS.Formats.exportRxnV2000(sc, currentProject.title)], { type: 'chemical/x-mdl-rxnfile' }), `${base}.rxn`);
          } else if (fmt === 'cdxml') {
            NS.Formats.triggerDownload(new Blob([NS.Formats.exportCdxml(sc, currentProject.title)], { type: 'application/xml' }), `${base}.cdxml`);
          } else if (fmt === 'svg') {
            const svgStr = canvas.buildExportSvg({ transparent });
            NS.Formats.triggerDownload(new Blob([svgStr], { type: 'image/svg+xml' }), `${base}.svg`);
          } else if (fmt === 'png') {
            const svgStr = canvas.buildExportSvg({ transparent });
            const pngUrl = await NS.Formats.svgToPngDataUrl(svgStr, { scale, transparent });
            const res = await fetch(pngUrl);
            NS.Formats.triggerDownload(await res.blob(), `${base}.png`);
          } else if (fmt === 'pdf') {
            const svgStr = canvas.buildExportSvg({ transparent: false });
            const an = NS.Analysis.analyzeMolecule(sc.atoms, sc.bonds);
            const notesDiv = document.createElement('div');
            notesDiv.innerHTML = currentProject.notesHtml || '';
            const blob = await NS.Formats.exportPdfDocument({
              title: currentProject.title,
              svgString: svgStr,
              analysis: an,
              notesText: notesDiv.textContent || '',
              includeNotes: Boolean($('ocExpIncNotes')?.checked),
            });
            NS.Formats.triggerDownload(blob, `${base}.pdf`);
          }
          toast(`Exported ${base}.${fmt === 'smiles' ? 'smi' : fmt}`);
        } catch (err) {
          toast(err.message || 'Export failed.');
        }
      });
    });

    // Optional Local Chemistry Assistant
    $('ocAssistAskBtn')?.addEventListener('click', () => {
      const q = ($('ocAssistInp')?.value || '').trim();
      if (!q || !canvas) return;
      const resp = NS.Analysis.askLocalAssistant(q, canvas.getScene());
      $('ocAssistOut').innerHTML = `<div style="padding:10px;border-radius:10px;background:var(--oc-purple-soft);font-size:13px;line-height:1.55"><strong>${esc(resp.sourceType)}</strong><p style="margin:6px 0 0">${esc(resp.answer)}</p></div>`;
    });

    // Global Keyboard Shortcuts (Never hijack text inputs!)
    document.addEventListener('keydown', (e) => {
      if ($('ocEditorView')?.classList.contains('oc-hidden')) return;
      const inField = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
      if (inField) return;
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); scheduleAutosave(); toast('Saved locally.'); }
      else if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); createBlankAndOpen(); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); canvas?.redo(); }
      else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); canvas?.undo(); }
      else if (mod && e.key.toLowerCase() === 'c') { e.preventDefault(); if (canvas?.copySelection()) toast('Copied.'); }
      else if (mod && e.key.toLowerCase() === 'v') { e.preventDefault(); if (canvas?.pasteClipboard()) toast('Pasted.'); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); canvas?.deleteSelection(); }
      else if (e.key === 'Escape') {
        canvas.selectedAtoms.clear(); canvas.selectedBonds.clear(); canvas.selectedArrows.clear();
        canvas.render();
        renderRightSidebar();
      } else if (e.key === '+' || e.key === '=') { canvas?.setZoom(canvas.zoom * 1.12); }
      else if (e.key === '-') { canvas?.setZoom(canvas.zoom * 0.89); }
    });

    window.addEventListener('popstate', () => handleRoute());
    handleRoute();
  }

  NS.App = { navigate, toast };
  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);

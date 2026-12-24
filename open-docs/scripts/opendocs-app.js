(function (root) {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const wsState = {
    tab: 'recent', // recent | my-documents | shared | starred | templates | archive | trash | settings | folder
    activeFolder: null,
    viewMode: 'list', // list (Mintday rows default) | grid
    query: '',
    activityQuery: '',
    sort: 'modified',
    tplCat: 'All',
    tplQuery: '',
    activeTag: null,
    selectedIds: new Set(),
    docs: [],
    lastFocusedEl: null,
  };

  let toastTimer = null;
  function toast(msg) {
    const el = $('odToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtDate(ts) {
    if (!ts) return 'Just now';
    return new Date(ts).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function fmtRelative(ts) {
    if (!ts) return 'Just now';
    const diff = Math.max(0, Date.now() - ts);
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'Just now';
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const days = Math.floor(hr / 24);
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days}d ago`;
    return fmtDate(ts);
  }

  function getGreetingPrefix() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  function getInitials(name = 'You') {
    const parts = String(name || 'You').trim().split(/\s+/);
    return parts.map((p) => p[0]).join('').toUpperCase().slice(0, 2) || 'OD';
  }

  /* ---------- Layered SVG Helpers (File Tiles, Empty Folder & Template Miniatures) ---------- */
  function renderFileTileSvg(tone) {
    const fillMap = {
      green: { back: '#BEE69D', accent: '#123F35', fold: '#E5F3D7' },
      blue: { back: '#C4E2FE', accent: '#1958B0', fold: '#E8F3FE' },
      peach: { back: '#FFCEAF', accent: '#B8542C', fold: '#FFF0E6' },
    };
    const c = fillMap[tone] || fillMap.green;
    return `<svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <path d="M7 3h9l6 6v14a2.5 2.5 0 0 1-2.5 2.5h-12A2.5 2.5 0 0 1 5 23V5.5A2.5 2.5 0 0 1 7.5 3Z" fill="#FFFFFF" stroke="${c.accent}" stroke-opacity="0.22" stroke-width="1.2"/>
      <path d="M16 3v4.5A1.5 1.5 0 0 0 17.5 9H22L16 3Z" fill="${c.fold}"/>
      <rect x="8.5" y="11" width="7.5" height="2.2" rx="1.1" fill="${c.accent}"/>
      <rect x="8.5" y="15.2" width="10.5" height="1.8" rx="0.9" fill="${c.back}"/>
      <rect x="8.5" y="18.8" width="8.2" height="1.8" rx="0.9" fill="${c.back}"/>
    </svg>`;
  }

  function renderEmptyFolderSvg() {
    return `<svg viewBox="0 0 96 76" width="82" height="64" fill="none" aria-hidden="true">
      <ellipse cx="48" cy="70" rx="34" ry="5" fill="#123F35" fill-opacity="0.1"/>
      <path d="M14 20a8 8 0 0 1 8-8h16a6 6 0 0 1 5 2.5L47 20h27a8 8 0 0 1 8 8v32a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10V20Z" fill="#123F35"/>
      <rect x="26" y="16" width="44" height="34" rx="7" fill="#FFFFFF" stroke="#DCE5DF" stroke-width="1.5"/>
      <rect x="33" y="24" width="22" height="3.5" rx="1.7" fill="#123F35"/>
      <rect x="33" y="31" width="28" height="3" rx="1.5" fill="#D5DFD9"/>
      <path d="M10 36a8 8 0 0 1 8-8h60a8 8 0 0 1 8 8l-5 24a10 10 0 0 1-10 8H25a10 10 0 0 1-10-8l-5-24Z" fill="#BEE69D"/>
    </svg>`;
  }

  function renderTemplateMiniature(t) {
    const id = String(t.id || '').toLowerCase();
    const cat = String(t.category || '');
    const titleLow = String(t.title || '').toLowerCase();

    if (id.includes('meeting-minutes') || titleLow.includes('meeting notes')) {
      return `<div class="od-tpl-mini-sheet">
        <div class="od-tpl-mini-head"><span class="od-tpl-mini-title">Meeting Notes</span><span class="od-tpl-mini-badge is-blue">Decisions</span></div>
        <span class="od-tpl-mini-line is-strong" style="width:52%"></span>
        <span class="od-tpl-mini-line" style="width:88%"></span>
        <div class="od-tpl-mini-table">
          <span class="is-th"></span><span class="is-th"></span><span class="is-th"></span>
          <span></span><span></span><span></span>
          <span></span><span></span><span></span>
        </div>
      </div>`;
    }

    if (id.includes('business-proposal') || titleLow.includes('business proposal')) {
      return `<div class="od-tpl-mini-sheet">
        <div class="od-tpl-mini-head"><span class="od-tpl-mini-title">Executive Summary</span><span class="od-tpl-mini-badge">Proposal</span></div>
        <span class="od-tpl-mini-line" style="width:94%"></span>
        <span class="od-tpl-mini-line" style="width:76%"></span>
        <span class="od-tpl-mini-line is-strong" style="width:38%;margin-top:3px"></span>
        <div class="od-tpl-mini-timeline"><i></i><i></i><i></i></div>
        <span class="od-tpl-mini-line" style="width:82%"></span>
      </div>`;
    }

    if (cat === 'Legal' || titleLow.includes('agreement') || titleLow.includes('nda')) {
      return `<div class="od-tpl-mini-sheet">
        <div class="od-tpl-mini-head"><span class="od-tpl-mini-title">${esc(t.title)}</span><span class="od-tpl-mini-badge is-peach">Clauses</span></div>
        <span class="od-tpl-mini-line is-strong" style="width:44%"></span>
        <span class="od-tpl-mini-line" style="width:95%"></span>
        <span class="od-tpl-mini-line" style="width:90%"></span>
        <span class="od-tpl-mini-line is-strong" style="width:36%;margin-top:2px"></span>
        <div style="display:flex;justify-content:space-between;margin-top:auto;padding-top:4px;border-top:1px dashed #d5dfd9">
          <span class="od-tpl-mini-line" style="width:38%"></span>
          <span class="od-tpl-mini-line is-accent" style="width:32%"></span>
        </div>
      </div>`;
    }

    if (cat === 'HR' || titleLow.includes('letter')) {
      return `<div class="od-tpl-mini-sheet">
        <div class="od-tpl-mini-head"><span class="od-tpl-mini-title">${esc(t.title)}</span><span class="od-tpl-mini-badge">HR</span></div>
        <span class="od-tpl-mini-line" style="width:34%"></span>
        <span class="od-tpl-mini-line" style="width:92%;margin-top:2px"></span>
        <span class="od-tpl-mini-line" style="width:88%"></span>
        <span class="od-tpl-mini-line" style="width:70%"></span>
        <span class="od-tpl-mini-line is-strong" style="width:28%;margin-top:auto"></span>
      </div>`;
    }

    if (id.includes('resume') || id.includes('planner') || cat === 'Education') {
      return `<div class="od-tpl-mini-sheet">
        <div class="od-tpl-mini-head"><span class="od-tpl-mini-title">${esc(t.title)}</span><span class="od-tpl-mini-badge is-blue">${esc(cat)}</span></div>
        <div style="display:grid;grid-template-columns:1fr 1.5fr;gap:8px;flex:1;margin-top:2px">
          <div style="background:#f6f7f4;border-radius:6px;padding:5px;display:flex;flex-direction:column;gap:4px">
            <span class="od-tpl-mini-line is-strong" style="width:76%"></span>
            <span class="od-tpl-mini-line" style="width:90%"></span>
            <span class="od-tpl-mini-line is-accent" style="width:66%"></span>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;padding-top:2px">
            <span class="od-tpl-mini-line is-strong" style="width:62%"></span>
            <span class="od-tpl-mini-line" style="width:96%"></span>
            <span class="od-tpl-mini-line" style="width:84%"></span>
            <span class="od-tpl-mini-line" style="width:74%"></span>
          </div>
        </div>
      </div>`;
    }

    return `<div class="od-tpl-mini-sheet">
      <div class="od-tpl-mini-head"><span class="od-tpl-mini-title">${esc(t.title)}</span><span class="od-tpl-mini-badge">${esc(cat)}</span></div>
      <span class="od-tpl-mini-line" style="width:94%"></span>
      <span class="od-tpl-mini-line" style="width:82%"></span>
      <div class="od-tpl-mini-table">
        <span class="is-th"></span><span class="is-th"></span><span class="is-th"></span>
        <span></span><span></span><span></span>
      </div>
    </div>`;
  }

  /* ---------- Client-Side SPA Router ---------- */
  function parseRoute(pathname, search) {
    const clean = String(pathname || '/open-docs').replace(/\/+$/, '') || '/open-docs';
    const qs = new URLSearchParams(search || '');
    const shareToken = qs.get('share') || null;

    if (/\/open-docs\/document\/([^/]+)$/.test(clean)) {
      return { view: 'editor', docId: RegExp.$1, shareToken };
    }
    if (clean.endsWith('/open-docs/workspace/new')) return { view: 'new-doc' };
    const wsMatch = clean.match(/\/open-docs\/workspace(?:\/([^/]+))?$/);
    if (wsMatch) {
      return { view: 'workspace', tab: wsMatch[1] || 'recent' };
    }
    if (clean.endsWith('/open-docs/features')) return { view: 'landing', section: 'features' };
    if (clean.endsWith('/open-docs/templates')) return { view: 'landing', section: 'templates' };
    if (clean.endsWith('/open-docs/about')) return { view: 'landing', section: 'about' };
    return { view: 'landing', section: null };
  }

  function navigate(path) {
    if (window.location.protocol !== 'file:') {
      window.history.pushState({}, '', path);
    }
    handleRoute(path, '');
  }

  async function handleRoute(overridePath = null, overrideSearch = null) {
    const route = parseRoute(
      overridePath !== null ? overridePath : window.location.pathname,
      overrideSearch !== null ? overrideSearch : window.location.search
    );

    const lp = $('odLandingView');
    const ws = $('odWorkspaceView');
    const ed = $('odEditorView');

    if (route.view === 'new-doc') {
      const doc = await root.OpenDocsStorage.createDocument({
        title: 'Untitled document',
        html: '<h1>Untitled Document</h1><p>Start writing here...</p>',
        folder: wsState.activeFolder || 'My Documents',
      });
      return navigate(`/open-docs/document/${doc.id}`);
    }

    if (route.view === 'editor') {
      lp.classList.add('od-hidden');
      ws.classList.add('od-hidden');
      ed.classList.remove('od-hidden');
      $('odEdBody')?.classList.add('no-side');
      let doc = await root.OpenDocsStorage.getDocument(route.docId, route.shareToken);
      if (doc?.accessDenied) {
        toast(doc.error || 'Access denied.');
        return navigate('/open-docs/workspace');
      }
      if (!doc) {
        doc = await root.OpenDocsStorage.createDocument({ title: 'Untitled document', html: '<p></p>' });
      }
      await root.OpenDocsEditor.openDocument(doc, { shareToken: route.shareToken });
      return;
    }

    if (route.view === 'workspace') {
      root.OpenDocsCollab.disconnect();
      lp.classList.add('od-hidden');
      ed.classList.add('od-hidden');
      ws.classList.remove('od-hidden');
      wsState.tab = route.tab || 'recent';
      if (wsState.tab !== 'folder') wsState.activeFolder = null;
      await renderWorkspace();
      return;
    }

    root.OpenDocsCollab.disconnect();
    ws.classList.add('od-hidden');
    ed.classList.add('od-hidden');
    lp.classList.remove('od-hidden');
    if (route.section) {
      const target = document.getElementById(`od-lp-${route.section}`);
      if (target) setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }

  /* ---------- Sidebar Folders & Real Activity Panel ---------- */
  function renderSidebarFolders() {
    const box = $('odWsFoldersList');
    if (!box) return;
    const folders = root.OpenDocsStorage.getFolders();
    const recentDocs = wsState.docs.filter((d) => !d.trashed && !d.archived).slice(0, 3);

    let html = folders.map((f) => `
      <button type="button" class="od-ws-nav-btn${wsState.tab === 'folder' && wsState.activeFolder === f ? ' is-active' : ''}" data-open-folder="${esc(f)}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/></svg>
        <span class="od-ws-side-label">${esc(f)}</span>
      </button>
    `).join('');

    if (recentDocs.length) {
      html += '<div class="od-ws-divider"></div><p class="od-ws-sec-title">Recently Opened</p>';
      html += recentDocs.map((d) => `
        <button type="button" class="od-ws-nav-btn" data-quick-open="${esc(d.id)}" title="${esc(d.title)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>
          <span class="od-ws-side-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(d.title || 'Untitled')}</span>
        </button>
      `).join('');
    }

    box.innerHTML = html;
    box.querySelectorAll('[data-open-folder]').forEach((b) => {
      b.addEventListener('click', () => {
        wsState.tab = 'folder';
        wsState.activeFolder = b.dataset.openFolder;
        closeWsDrawers();
        renderWorkspace();
      });
    });
    box.querySelectorAll('[data-quick-open]').forEach((b) => {
      b.addEventListener('click', () => {
        closeWsDrawers();
        navigate(`/open-docs/document/${b.dataset.quickOpen}`);
      });
    });
  }

  function renderActivityPanel() {
    const list = $('odActivityList');
    if (!list) return;

    const events = [];
    for (const d of wsState.docs) {
      if (d.trashed) continue;
      events.push({
        docId: d.id,
        title: d.title || 'Untitled document',
        desc: d.shared ? 'Shared document · Ready for collaboration' : `Edited · ${d.wordCount || 0} words`,
        author: d.ownerName || 'You',
        ts: d.updatedAt || d.createdAt,
      });
      for (const c of (d.comments || []).slice(0, 2)) {
        events.push({
          docId: d.id,
          title: d.title || 'Untitled document',
          desc: `Comment: "${String(c.text || '').slice(0, 56)}"`,
          author: c.author || 'You',
          ts: c.createdAt || d.updatedAt,
        });
      }
    }

    events.sort((a, b) => (b.ts || 0) - (a.ts || 0));

    const q = (wsState.activityQuery || '').trim().toLowerCase();
    const filtered = q
      ? events.filter((e) => e.title.toLowerCase().includes(q) || e.desc.toLowerCase().includes(q) || e.author.toLowerCase().includes(q))
      : events;

    if (!filtered.length) {
      list.innerHTML = `<div style="padding:20px 12px;text-align:center;font-size:13px;color:var(--od-muted);border:1px dashed var(--od-border);border-radius:16px">No recent activity yet. Create or edit a document to see updates here.</div>`;
      return;
    }

    list.innerHTML = filtered.slice(0, 12).map((ev) => `
      <article class="od-act-item" data-act-open="${esc(ev.docId)}" tabindex="0" role="button">
        <strong>${esc(ev.title)}</strong>
        <p>${esc(ev.desc)}</p>
        <div class="od-act-meta">
          <span class="od-act-mini-av" title="${esc(ev.author)}">${esc(getInitials(ev.author))}</span>
          <span>${fmtRelative(ev.ts)}</span>
        </div>
      </article>
    `).join('');

    list.querySelectorAll('[data-act-open]').forEach((card) => {
      const openDoc = () => {
        closeWsDrawers();
        navigate(`/open-docs/document/${card.dataset.actOpen}`);
      };
      card.addEventListener('click', openDoc);
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDoc(); } });
    });
  }

  /* ---------- Overflow Menu Helpers ---------- */
  function closeAllOverflowMenus(restoreFocus = false) {
    document.querySelectorAll('.od-overflow-menu').forEach((m) => { m.hidden = true; });
    document.querySelectorAll('.od-overflow-btn[aria-expanded="true"]').forEach((b) => {
      b.setAttribute('aria-expanded', 'false');
      if (restoreFocus) b.focus();
    });
  }

  /* ---------- Templates View (Preserves Search Input Focus While Filtering!) ---------- */
  async function renderTemplatesGallery(mainArea) {
    const customTpls = await root.OpenDocsStorage.listCustomTemplates();
    const allTpls = [...customTpls, ...root.OpenDocsTemplates.TEMPLATES];
    const totalCount = allTpls.length;

    // Update dynamic count on quick card too
    if ($('odQuickTplCount')) $('odQuickTplCount').textContent = `${totalCount} layouts ready`;

    // Build shell once if not already mounted so typing in #odTplSearchInp NEVER loses focus!
    if (!$('odTplShell')) {
      mainArea.innerHTML = `
        <div id="odTplShell">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:16px">
            <div id="odTplCatRow" style="display:flex;flex-wrap:wrap;gap:6px"></div>
            <input type="search" id="odTplSearchInp" class="od-input" style="max-width:250px;height:38px;border-radius:999px" placeholder="Search ${totalCount} templates..." value="${esc(wsState.tplQuery)}" aria-label="Search templates" />
          </div>
          <div id="odTplGridWrap"></div>
        </div>
      `;
      $('odTplSearchInp')?.addEventListener('input', (e) => {
        wsState.tplQuery = e.target.value;
        updateTemplatesGrid(allTpls);
      });
    } else if ($('odTplSearchInp')) {
      $('odTplSearchInp').placeholder = `Search ${totalCount} templates...`;
    }

    const catRow = $('odTplCatRow');
    if (catRow) {
      catRow.innerHTML = root.OpenDocsTemplates.CATEGORIES.map((cat) =>
        `<button type="button" class="od-btn od-btn-sm ${wsState.tplCat === cat ? 'od-btn-primary' : ''}" data-tpl-cat="${esc(cat)}">${esc(cat)}</button>`
      ).join('');
      catRow.querySelectorAll('[data-tpl-cat]').forEach((b) => {
        b.addEventListener('click', () => {
          wsState.tplCat = b.dataset.tplCat;
          renderTemplatesGallery(mainArea);
        });
      });
    }

    updateTemplatesGrid(allTpls);
  }

  function updateTemplatesGrid(allTpls) {
    const wrap = $('odTplGridWrap');
    if (!wrap) return;
    const tq = (wsState.tplQuery || '').trim().toLowerCase();
    const filtered = allTpls.filter((t) =>
      (wsState.tplCat === 'All' || t.category === wsState.tplCat) &&
      (!tq || `${t.title} ${t.category} ${t.desc || ''}`.toLowerCase().includes(tq))
    );

    if (!filtered.length) {
      wrap.innerHTML = `
        <div class="od-empty-state">
          ${renderEmptyFolderSvg()}
          <p>No templates match your search.</p>
          <button type="button" class="od-btn od-btn-primary od-btn-sm" id="odTplClearFiltersBtn">Clear filters</button>
        </div>
      `;
      $('odTplClearFiltersBtn')?.addEventListener('click', () => {
        wsState.tplCat = 'All';
        wsState.tplQuery = '';
        if ($('odTplSearchInp')) { $('odTplSearchInp').value = ''; $('odTplSearchInp').focus(); }
        renderTemplatesGallery($('odWsContentArea'));
      });
      return;
    }

    wrap.innerHTML = `
      <div class="od-tpl-grid">
        ${filtered.map((t) => `
          <article class="od-tpl-card">
            <button type="button" class="od-tpl-thumb" data-preview-tpl="${esc(t.id)}" aria-label="Preview ${esc(t.title)} template" style="cursor:pointer;width:100%">
              ${renderTemplateMiniature(t)}
            </button>
            <div class="od-tpl-foot">
              <div>
                <span class="od-tpl-cat">${esc(t.category)}${t.custom ? ' · Custom' : ''}</span>
                <h3>${esc(t.title)}</h3>
              </div>
              <div style="display:flex;gap:6px">
                <button type="button" class="od-btn od-btn-sm" data-preview-tpl="${esc(t.id)}">Preview</button>
                <button type="button" class="od-btn od-btn-sm od-btn-primary" data-use-tpl="${esc(t.id)}">Use</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    `;

    wrap.querySelectorAll('[data-preview-tpl]').forEach((b) => {
      b.addEventListener('click', () => {
        wsState.lastFocusedEl = b;
        const tpl = allTpls.find((t) => t.id === b.dataset.previewTpl);
        if (!tpl) return;
        if ($('odTplPrevTitle')) $('odTplPrevTitle').textContent = `${tpl.title} (${tpl.category})`;
        if ($('odTplPrevBody')) $('odTplPrevBody').innerHTML = root.OpenDocsIO.sanitizeHtml(tpl.html || '<p></p>');
        const useBtn = $('odTplPrevUseBtn');
        if (useBtn) {
          useBtn.onclick = async () => {
            $('odTplPrevDialog').close();
            const doc = await root.OpenDocsStorage.createDocument({ title: tpl.title, html: tpl.html, templateId: tpl.id });
            navigate(`/open-docs/document/${doc.id}`);
          };
        }
        $('odTplPrevDialog')?.showModal();
      });
    });

    wrap.querySelectorAll('[data-use-tpl]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tpl = allTpls.find((t) => t.id === b.dataset.useTpl);
        if (!tpl) return;
        const doc = await root.OpenDocsStorage.createDocument({ title: tpl.title, html: tpl.html, templateId: tpl.id });
        navigate(`/open-docs/document/${doc.id}`);
      });
    });
  }

  /* ---------- Render Central Workspace Dashboard ---------- */
  async function renderWorkspace() {
    wsState.docs = await root.OpenDocsStorage.listDocuments();
    const customTpls = await root.OpenDocsStorage.listCustomTemplates();
    const totalTemplates = (root.OpenDocsTemplates?.TEMPLATES?.length || 0) + customTpls.length;

    updateAccountUI();
    renderSidebarFolders();
    renderActivityPanel();

    document.querySelectorAll('[data-ws-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.wsTab === wsState.tab);
    });

    // Greeting inside green Blank Document card + Dynamic template total
    const user = root.OpenDocsStorage.getAuthSession()?.user;
    const firstName = user?.name ? user.name.split(/\s+/)[0] : '';
    if ($('odWsGreetingTitle')) {
      $('odWsGreetingTitle').textContent = firstName ? `${getGreetingPrefix()}, ${firstName}` : getGreetingPrefix();
    }
    if ($('odQuickTplCount')) {
      $('odQuickTplCount').textContent = `${totalTemplates} layouts ready`;
    }

    // Read-only Starred & Shared counts using EXACT workspace filter rules; hide strip for empty workspace
    const sessEmail = user?.email || null;
    const activeDocs = wsState.docs.filter((d) => !d.trashed && !d.archived);
    const starredCount = activeDocs.filter((d) => Boolean(d.starred)).length;
    const sharedCount = activeDocs.filter((d) => Boolean(d.shared || (sessEmail && d.ownerEmail && d.ownerEmail !== sessEmail))).length;
    if ($('odStatStarred')) $('odStatStarred').textContent = String(starredCount);
    if ($('odStatShared')) $('odStatShared').textContent = String(sharedCount);
    if ($('odQuickStatsStrip')) $('odQuickStatsStrip').hidden = activeDocs.length === 0;

    // Show the 3 pastel cards ONLY on Home when search is clear
    const showQuickCards = wsState.tab === 'recent' && !wsState.query.trim();
    if ($('odWsQuickGrid')) $('odWsQuickGrid').hidden = !showQuickCards;

    // Sync view mode buttons
    $('odWsListBtn')?.classList.toggle('is-active', wsState.viewMode === 'list');
    $('odWsGridBtn')?.classList.toggle('is-active', wsState.viewMode === 'grid');

    // Sync Mobile Bottom Bar active tab state
    document.querySelectorAll('[data-mob-tab]').forEach((b) => {
      const mTab = b.dataset.mobTab;
      const isAct = (mTab === 'recent' && wsState.tab === 'recent') ||
        (mTab === 'my-documents' && (wsState.tab === 'my-documents' || wsState.tab === 'folder')) ||
        (mTab === 'templates' && wsState.tab === 'templates');
      b.classList.toggle('is-active', isAct);
    });

    const headingMap = {
      recent: wsState.query.trim() ? 'Search results' : 'Recent documents',
      'my-documents': 'My Documents',
      shared: 'Shared With Me',
      starred: 'Starred',
      templates: 'Templates',
      archive: 'Archive',
      trash: 'Trash',
      settings: 'Workspace Settings',
      folder: `Folder: ${wsState.activeFolder || 'My Folders'}`,
    };
    if ($('odWsHeading')) $('odWsHeading').textContent = headingMap[wsState.tab] || 'Recent documents';

    const mainArea = $('odWsContentArea');
    const filterBar = $('odWsFilterBar');
    if (!mainArea) return;

    if (wsState.tab === 'templates') {
      if (filterBar) filterBar.hidden = true;
      if ($('odBulkBar')) $('odBulkBar').hidden = true;
      if ($('odTagFilterBar')) $('odTagFilterBar').hidden = true;
      await renderTemplatesGallery(mainArea);
      return;
    }

    if (wsState.tab === 'settings') {
      if (filterBar) filterBar.hidden = true;
      if ($('odBulkBar')) $('odBulkBar').hidden = true;
      if ($('odTagFilterBar')) $('odTagFilterBar').hidden = true;
      const cfg = root.OpenDocsStorage.getWorkspaceSettings();
      const sess = root.OpenDocsStorage.getAuthSession();
      mainArea.innerHTML = `
        <div style="max-width:620px;background:var(--od-panel);border:1px solid var(--od-border);border-radius:22px;padding:24px;display:flex;flex-direction:column;gap:14px">
          <h3 style="margin:0;font-family:var(--od-font-head);font-size:18px">Editor Preferences</h3>
          <div class="od-grid-2">
            <div class="od-field"><label for="wsSetFont">Default Font</label>
              <select id="wsSetFont" class="od-select">
                ${['Inter', 'Arial', 'Calibri', 'Times New Roman', 'Georgia', 'Roboto', 'Open Sans', 'Lato'].map((f) => `<option value="${f}"${cfg.defaultFont === f ? ' selected' : ''}>${f}</option>`).join('')}
              </select>
            </div>
            <div class="od-field"><label for="wsSetPage">Default Page Size</label>
              <select id="wsSetPage" class="od-select">
                ${['a4', 'letter', 'legal', 'a3', 'a5'].map((p) => `<option value="${p}"${cfg.defaultPageSize === p ? ' selected' : ''}>${p.toUpperCase()}</option>`).join('')}
              </select>
            </div>
          </div>
          <label style="font-size:14px;display:flex;align-items:center;gap:8px"><input type="checkbox" id="wsSetSpell" ${cfg.spellCheck ? 'checked' : ''} /> Enable browser spell check by default</label>
          <div class="od-ws-divider"></div>
          <h3 style="margin:0;font-family:var(--od-font-head);font-size:18px">Account &amp; Data Controls</h3>
          <p style="margin:0;font-size:14px;color:var(--od-muted)">
            ${sess?.user ? `Signed in as <strong>${esc(sess.user.name)}</strong> (${esc(sess.user.email)}). Documents persist in IndexedDB and sync to OpenDocs.` : 'Using local IndexedDB persistence. Sign in or create an account anytime for cloud sync and shared permissions.'}
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" class="od-btn od-btn-sm" id="wsExportDataBtn">Export All Data (JSON)</button>
            ${sess?.user ? '<button type="button" class="od-btn od-btn-sm" id="wsLogoutBtn">Sign Out</button><button type="button" class="od-btn od-btn-sm od-btn-danger" id="wsDeleteAccBtn">Delete Account</button>' : '<button type="button" class="od-btn od-btn-sm od-btn-primary" id="wsOpenAuthBtn">Sign In / Create Account</button>'}
          </div>
        </div>
      `;
      const saveCfg = () => {
        root.OpenDocsStorage.saveWorkspaceSettings({
          defaultFont: $('wsSetFont').value,
          defaultPageSize: $('wsSetPage').value,
          spellCheck: $('wsSetSpell').checked,
        });
        toast('Settings saved.');
      };
      $('wsSetFont')?.addEventListener('change', saveCfg);
      $('wsSetPage')?.addEventListener('change', saveCfg);
      $('wsSetSpell')?.addEventListener('change', saveCfg);
      $('wsOpenAuthBtn')?.addEventListener('click', () => { wsState.lastFocusedEl = $('wsOpenAuthBtn'); $('odAuthDialog')?.showModal(); });
      $('wsExportDataBtn')?.addEventListener('click', async () => {
        const dump = await root.OpenDocsStorage.exportAllLocalData();
        root.OpenDocsIO.triggerDownload(new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' }), 'opendocs-export.json');
        toast('Exported workspace data.');
      });
      $('wsLogoutBtn')?.addEventListener('click', async () => {
        await root.OpenDocsStorage.apiCall('logout', 'POST');
        root.OpenDocsStorage.setAuthSession(null);
        toast('Signed out.');
        renderWorkspace();
      });
      $('wsDeleteAccBtn')?.addEventListener('click', async () => {
        if (!window.confirm('Permanently delete your account and all local documents?')) return;
        await root.OpenDocsStorage.apiCall('delete-account', 'POST');
        await root.OpenDocsStorage.clearAllLocalData();
        root.OpenDocsStorage.setAuthSession(null);
        toast('Account and local documents deleted.');
        renderWorkspace();
      });
      return;
    }

    if (filterBar) filterBar.hidden = false;

    // Collect user tags for tag-pill filtering
    const allTags = Array.from(new Set(wsState.docs.filter((d) => !d.trashed).flatMap((d) => d.tags || []))).sort();
    const tagBar = $('odTagFilterBar');
    if (tagBar) {
      tagBar.hidden = !allTags.length;
      if (allTags.length) {
        tagBar.innerHTML = `<button type="button" class="od-tag-pill${!wsState.activeTag ? ' is-active' : ''}" data-filter-tag="">All tags</button>` +
          allTags.map((tg) => `<button type="button" class="od-tag-pill${wsState.activeTag === tg ? ' is-active' : ''}" data-filter-tag="${esc(tg)}">#${esc(tg)}</button>`).join('');
        tagBar.querySelectorAll('[data-filter-tag]').forEach((b) => b.addEventListener('click', () => {
          wsState.activeTag = b.dataset.filterTag || null;
          renderWorkspace();
        }));
      }
    }

    let items = wsState.docs.filter((d) => {
      if (wsState.tab === 'trash') return Boolean(d.trashed);
      if (d.trashed) return false;
      if (wsState.tab === 'archive') return Boolean(d.archived);
      if (d.archived) return false;
      if (wsState.activeTag && !(d.tags || []).includes(wsState.activeTag)) return false;
      if (wsState.tab === 'folder' && wsState.activeFolder) return (d.folder || 'My Documents') === wsState.activeFolder;
      if (wsState.tab === 'starred') return Boolean(d.starred);
      if (wsState.tab === 'shared') return Boolean(d.shared || (sessEmail && d.ownerEmail && d.ownerEmail !== sessEmail));
      if (wsState.tab === 'my-documents') return !sessEmail || !d.ownerEmail || d.ownerEmail === sessEmail;
      return true;
    });

    const bulkBar = $('odBulkBar');
    if (bulkBar) {
      bulkBar.hidden = wsState.selectedIds.size === 0;
      if ($('odBulkCount')) $('odBulkCount').textContent = `${wsState.selectedIds.size} selected`;
    }

    if (wsState.query) {
      const q = wsState.query.toLowerCase();
      items = items.filter((d) =>
        (d.title || '').toLowerCase().includes(q) ||
        (d.previewText || '').toLowerCase().includes(q) ||
        (d.ownerName || '').toLowerCase().includes(q) ||
        (d.folder || '').toLowerCase().includes(q) ||
        fmtDate(d.updatedAt).toLowerCase().includes(q)
      );
    }

    items.sort((a, b) => {
      if (wsState.sort === 'alpha') return (a.title || '').localeCompare(b.title || '');
      if (wsState.sort === 'created') return (b.createdAt || 0) - (a.createdAt || 0);
      if (wsState.sort === 'owner') return (a.ownerName || '').localeCompare(b.ownerName || '');
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    if (!items.length) {
      const isSearchEmpty = Boolean(wsState.query.trim() || wsState.activeTag);
      const emptyMsg = wsState.tab === 'trash'
        ? 'Trash is empty.'
        : isSearchEmpty
          ? 'No documents match your filter.'
          : 'Your first document will appear here.';
      mainArea.innerHTML = `
        <div class="od-empty-state">
          ${renderEmptyFolderSvg()}
          <p>${emptyMsg}</p>
          ${isSearchEmpty
            ? '<button type="button" class="od-btn od-btn-sm" id="odClearSearchBtn">Clear filters</button>'
            : wsState.tab !== 'trash'
              ? '<button type="button" class="od-btn od-btn-primary od-btn-sm" id="odEmptyCreateBtn">Blank Document</button>'
              : ''}
        </div>
      `;
      $('odEmptyCreateBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/new'));
      $('odClearSearchBtn')?.addEventListener('click', () => {
        wsState.query = '';
        wsState.activeTag = null;
        if ($('odWsSearch')) $('odWsSearch').value = '';
        if ($('odWsSearchClear')) $('odWsSearchClear').hidden = true;
        renderWorkspace();
      });
      return;
    }

    const tones = ['green', 'blue', 'peach'];

    const buildMenuHtml = (d) => {
      if (wsState.tab === 'trash') {
        return `
          <button type="button" class="od-overflow-item" role="menuitem" data-act-restore="${esc(d.id)}">Restore</button>
          <button type="button" class="od-overflow-item is-danger" role="menuitem" data-act-purge="${esc(d.id)}">Delete permanently</button>
        `;
      }
      if (wsState.tab === 'archive') {
        return `
          <button type="button" class="od-overflow-item" role="menuitem" data-act-unarchive="${esc(d.id)}">Restore from archive</button>
          <button type="button" class="od-overflow-item" role="menuitem" data-open-doc="${esc(d.id)}">Open</button>
          <button type="button" class="od-overflow-item is-danger" role="menuitem" data-act-trash="${esc(d.id)}">Move to trash</button>
        `;
      }
      return `
        <button type="button" class="od-overflow-item" role="menuitem" data-act-rename="${esc(d.id)}">Rename</button>
        <button type="button" class="od-overflow-item" role="menuitem" data-act-move="${esc(d.id)}">Move to folder</button>
        <button type="button" class="od-overflow-item" role="menuitem" data-act-dup="${esc(d.id)}">Make a copy</button>
        <button type="button" class="od-overflow-item" role="menuitem" data-act-tag="${esc(d.id)}">Edit tags</button>
        <button type="button" class="od-overflow-item" role="menuitem" data-act-star="${esc(d.id)}">${d.starred ? 'Remove star' : 'Star document'}</button>
        <button type="button" class="od-overflow-item" role="menuitem" data-act-archive="${esc(d.id)}">Archive</button>
        <button type="button" class="od-overflow-item" role="menuitem" data-act-dl="${esc(d.id)}">Download DOCX</button>
        <button type="button" class="od-overflow-item is-danger" role="menuitem" data-act-trash="${esc(d.id)}">Move to trash</button>
      `;
    };

    if (wsState.viewMode === 'list') {
      mainArea.innerHTML = `
        <div class="od-doc-list" role="list">
          ${items.map((d, idx) => {
            const isSel = wsState.selectedIds.has(d.id);
            const tone = tones[idx % tones.length];
            const signSt = d.signing?.status && d.signing.status !== 'Draft' ? d.signing.status : '';
            const contextLabel = d.folder && d.folder !== 'My Documents' ? d.folder : (d.ownerName || 'You');
            return `
              <article class="od-doc-row${isSel ? ' is-selected' : ''}" role="listitem">
                <input type="checkbox" class="od-doc-check" data-sel-doc="${esc(d.id)}" ${isSel ? 'checked' : ''} aria-label="Select ${esc(d.title || 'Untitled document')}" />
                <button type="button" class="od-doc-row-main" data-open-doc="${esc(d.id)}" title="${esc(d.title || 'Untitled document')}">
                  <span class="od-doc-tile t-${tone}">${renderFileTileSvg(tone)}</span>
                  <span class="od-doc-row-copy">
                    <span class="od-doc-row-title">${esc(d.title || 'Untitled document')}</span>
                    <span class="od-doc-row-sub">
                      <span>${esc(contextLabel)}</span>
                      <span>&middot;</span>
                      <span>${fmtRelative(d.updatedAt)}</span>
                      ${d.shared ? '<span class="od-chip">Shared</span>' : ''}
                      ${signSt ? `<span class="od-sign-chip" data-sign="${esc(signSt)}">${esc(signSt)}</span>` : ''}
                      ${(d.tags || []).map((tg) => `<span class="od-sign-chip">#${esc(tg)}</span>`).join('')}
                    </span>
                  </span>
                </button>
                <div class="od-doc-row-end">
                  ${d.starred ? '<span class="od-row-star-mark" aria-label="Starred" title="Starred">★</span>' : ''}
                  <div class="od-overflow-wrap">
                    <button type="button" class="od-overflow-btn" data-menu-toggle="${esc(d.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(d.title || 'Untitled document')}">⋯</button>
                    <div class="od-overflow-menu" role="menu" data-menu-panel="${esc(d.id)}" hidden>
                      ${buildMenuHtml(d)}
                    </div>
                  </div>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    } else {
      mainArea.innerHTML = `
        <div class="od-doc-grid">
          ${items.map((d) => {
            const isSel = wsState.selectedIds.has(d.id);
            const signSt = d.signing?.status && d.signing.status !== 'Draft' ? d.signing.status : '';
            const contextLabel = d.folder && d.folder !== 'My Documents' ? d.folder : (d.ownerName || 'You');
            return `
              <article class="od-doc-card${isSel ? ' is-selected' : ''}">
                <button type="button" class="od-doc-thumb" data-open-doc="${esc(d.id)}" aria-label="Open ${esc(d.title || 'Untitled document')}">${esc(d.previewText || 'Blank page — click to write.')}</button>
                <div class="od-doc-card-head">
                  <input type="checkbox" class="od-doc-check" data-sel-doc="${esc(d.id)}" ${isSel ? 'checked' : ''} aria-label="Select ${esc(d.title || 'Untitled document')}" />
                  <button type="button" class="od-doc-card-title" data-open-doc="${esc(d.id)}" title="${esc(d.title || 'Untitled document')}">${esc(d.title || 'Untitled document')}</button>
                  <div class="od-overflow-wrap">
                    <button type="button" class="od-overflow-btn" data-menu-toggle="${esc(d.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="More actions for ${esc(d.title || 'Untitled document')}">⋯</button>
                    <div class="od-overflow-menu" role="menu" data-menu-panel="${esc(d.id)}" hidden>
                      ${buildMenuHtml(d)}
                    </div>
                  </div>
                </div>
                <div class="od-doc-row-sub">
                  <span>${esc(contextLabel)}</span>
                  <span>&middot;</span>
                  <span>${fmtRelative(d.updatedAt)}</span>
                  ${d.starred ? '<span class="od-row-star-mark" aria-label="Starred">★</span>' : ''}
                  ${d.shared ? '<span class="od-chip">Shared</span>' : ''}
                  ${signSt ? `<span class="od-sign-chip" data-sign="${esc(signSt)}">${esc(signSt)}</span>` : ''}
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    }

    // Bind overflow menus cleanly
    mainArea.querySelectorAll('[data-menu-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.menuToggle;
        const panel = mainArea.querySelector(`[data-menu-panel="${CSS.escape(id)}"]`);
        const willOpen = panel?.hidden;
        closeAllOverflowMenus(false);
        if (panel && willOpen) {
          panel.hidden = false;
          btn.setAttribute('aria-expanded', 'true');
          panel.querySelector('button')?.focus();
        }
      });
    });

    mainArea.querySelectorAll('[data-sel-doc]').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) wsState.selectedIds.add(cb.dataset.selDoc);
        else wsState.selectedIds.delete(cb.dataset.selDoc);
        renderWorkspace();
      });
    });

    mainArea.querySelectorAll('[data-open-doc]').forEach((el) => {
      el.addEventListener('click', () => navigate(`/open-docs/document/${el.dataset.openDoc}`));
    });
    mainArea.querySelectorAll('[data-act-tag]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actTag);
        if (!d) return;
        const raw = window.prompt('Enter comma-separated tags (e.g. legal, q4, client):', (d.tags || []).join(', '));
        if (raw === null) return;
        d.tags = raw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
        await root.OpenDocsStorage.saveDocument(d);
        toast('Updated document tags.');
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-archive]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actArchive);
        if (!d) return;
        d.archived = true;
        await root.OpenDocsStorage.saveDocument(d);
        toast('Moved to Archive.');
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-unarchive]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actUnarchive);
        if (!d) return;
        d.archived = false;
        await root.OpenDocsStorage.saveDocument(d);
        toast('Restored from Archive.');
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-star]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actStar);
        if (!d) return;
        d.starred = !d.starred;
        await root.OpenDocsStorage.saveDocument(d);
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-rename]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actRename);
        if (!d) return;
        const nm = window.prompt('Rename document:', d.title);
        if (!nm || !nm.trim()) return;
        d.title = nm.trim();
        await root.OpenDocsStorage.saveDocument(d);
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-move]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actMove);
        if (!d) return;
        const folders = root.OpenDocsStorage.getFolders();
        const hint = folders.length ? `Available folders: ${folders.join(', ')}` : 'Type a new folder name';
        const target = window.prompt(`Move "${d.title}" to folder (${hint}):`, d.folder || 'My Documents');
        if (!target || !target.trim()) return;
        const clean = target.trim();
        if (clean !== 'My Documents') root.OpenDocsStorage.createFolder(clean);
        d.folder = clean;
        await root.OpenDocsStorage.saveDocument(d);
        toast(`Moved to "${clean}".`);
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-dup]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actDup);
        if (!d) return;
        await root.OpenDocsStorage.createDocument({ title: `Copy of ${d.title}`, html: d.html, folder: d.folder || 'My Documents' });
        toast('Document duplicated.');
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-dl]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actDl);
        if (!d) return;
        const { blob, filename } = await root.OpenDocsIO.exportDocx(d);
        root.OpenDocsIO.triggerDownload(blob, filename);
        toast(`Downloaded ${filename}`);
      });
    });
    mainArea.querySelectorAll('[data-act-trash]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actTrash);
        if (!d) return;
        d.trashed = true;
        await root.OpenDocsStorage.saveDocument(d);
        toast('Moved to Trash.');
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-restore]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actRestore);
        if (!d) return;
        d.trashed = false;
        await root.OpenDocsStorage.saveDocument(d);
        toast('Restored document.');
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-purge]').forEach((b) => {
      b.addEventListener('click', async () => {
        closeAllOverflowMenus(false);
        if (!window.confirm('Permanently delete this document?')) return;
        await root.OpenDocsStorage.deleteDocumentPermanently(b.dataset.actPurge);
        toast('Deleted permanently.');
        renderWorkspace();
      });
    });
  }

  function updateAccountUI() {
    const sess = root.OpenDocsStorage.getAuthSession();
    const name = sess?.user?.name || 'Guest Writer';
    const sub = sess?.user?.email || 'Sign in to sync';
    const initials = getInitials(name);
    if ($('odProfileAv')) $('odProfileAv').textContent = initials;
    if ($('odMobProfileAv')) $('odMobProfileAv').textContent = initials;
    if ($('odProfileName')) $('odProfileName').textContent = name;
    if ($('odProfileSub')) $('odProfileSub').textContent = sub;
  }

  function closeWsDrawers() {
    $('odWsSide')?.classList.remove('is-drawer-open');
    $('odWsActivity')?.classList.remove('is-drawer-open');
    if ($('odWsDrawerScrim')) $('odWsDrawerScrim').hidden = true;
  }

  /* ---------- Render Recognisable Templates on Landing Page ---------- */
  function renderLandingTemplates() {
    const grid = $('odLpTplGrid');
    if (!grid) return;
    const allBuiltIn = root.OpenDocsTemplates.TEMPLATES;
    if ($('odLpBrowseTplsLink')) {
      $('odLpBrowseTplsLink').textContent = `Browse All ${allBuiltIn.length} Templates →`;
    }
    const featured = allBuiltIn.filter((t) => t.featured);
    grid.innerHTML = featured.map((t) => `
      <article class="od-tpl-card">
        <button type="button" class="od-tpl-thumb" data-lp-preview="${esc(t.id)}" aria-label="Preview ${esc(t.title)} template" style="cursor:pointer;width:100%">
          ${renderTemplateMiniature(t)}
        </button>
        <div class="od-tpl-foot">
          <div>
            <span class="od-tpl-cat">${esc(t.category)}</span>
            <h3>${esc(t.title)}</h3>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" class="od-btn od-btn-sm" data-lp-preview="${esc(t.id)}">Preview</button>
            <button type="button" class="od-btn od-btn-sm od-btn-primary" data-lp-tpl="${esc(t.id)}">Use</button>
          </div>
        </div>
      </article>
    `).join('');

    grid.querySelectorAll('[data-lp-preview]').forEach((b) => {
      b.addEventListener('click', () => {
        wsState.lastFocusedEl = b;
        const tpl = root.OpenDocsTemplates.getById(b.dataset.lpPreview);
        if (!tpl) return;
        if ($('odTplPrevTitle')) $('odTplPrevTitle').textContent = `${tpl.title} (${tpl.category})`;
        if ($('odTplPrevBody')) $('odTplPrevBody').innerHTML = root.OpenDocsIO.sanitizeHtml(tpl.html || '<p></p>');
        const useBtn = $('odTplPrevUseBtn');
        if (useBtn) {
          useBtn.onclick = async () => {
            $('odTplPrevDialog').close();
            const doc = await root.OpenDocsStorage.createDocument({ title: tpl.title, html: tpl.html, templateId: tpl.id });
            navigate(`/open-docs/document/${doc.id}`);
          };
        }
        $('odTplPrevDialog')?.showModal();
      });
    });

    grid.querySelectorAll('[data-lp-tpl]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tpl = root.OpenDocsTemplates.getById(b.dataset.lpTpl);
        if (!tpl) return;
        const doc = await root.OpenDocsStorage.createDocument({ title: tpl.title, html: tpl.html, templateId: tpl.id });
        navigate(`/open-docs/document/${doc.id}`);
      });
    });
  }

  /* ---------- Bootstrap & Event Wiring ---------- */
  function init() {
    renderLandingTemplates();
    root.OpenDocsEditor?.initEditor?.({
      toastFn: toast,
      backFn: () => navigate('/open-docs/workspace'),
    });

    // Restore focus cleanly whenever any modal <dialog> closes
    document.querySelectorAll('dialog.od-dialog').forEach((dlg) => {
      dlg.addEventListener('close', () => {
        if (wsState.lastFocusedEl && typeof wsState.lastFocusedEl.focus === 'function') {
          try { wsState.lastFocusedEl.focus(); } catch (_) {}
          wsState.lastFocusedEl = null;
        }
      });
    });

    document.querySelectorAll('[data-od-nav]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(el.dataset.odNav);
      });
    });

    document.querySelectorAll('[data-ws-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        closeWsDrawers();
        navigate(`/open-docs/workspace/${b.dataset.wsTab}`);
      });
    });

    $('odWsCollapseBtn')?.addEventListener('click', () => {
      $('odWsFrame')?.classList.toggle('is-side-collapsed');
    });
    $('odWsCreateFolderBtn')?.addEventListener('click', () => {
      const name = window.prompt('New folder name:');
      if (!name || !name.trim()) return;
      root.OpenDocsStorage.createFolder(name.trim());
      toast(`Created folder "${name.trim()}".`);
      renderSidebarFolders();
    });

    const toggleActivityPanel = () => {
      if (window.innerWidth <= 1180) {
        $('odWsActivity')?.classList.toggle('is-drawer-open');
        if ($('odWsDrawerScrim')) $('odWsDrawerScrim').hidden = !$('odWsActivity')?.classList.contains('is-drawer-open');
      } else {
        $('odWsFrame')?.classList.toggle('is-activity-collapsed');
      }
    };

    $('odWsMobNavBtn')?.addEventListener('click', () => {
      $('odWsSide')?.classList.add('is-drawer-open');
      if ($('odWsDrawerScrim')) $('odWsDrawerScrim').hidden = false;
    });
    $('odWsActToggleBtn')?.addEventListener('click', toggleActivityPanel);
    $('odWsMobActBtn')?.addEventListener('click', toggleActivityPanel);
    $('odActCloseMobBtn')?.addEventListener('click', closeWsDrawers);
    $('odWsDrawerScrim')?.addEventListener('click', closeWsDrawers);

    // Quick Actions, Search, Sort & View Toggle
    $('odWsSearch')?.addEventListener('input', (e) => {
      wsState.query = e.target.value;
      if ($('odWsSearchClear')) $('odWsSearchClear').hidden = !wsState.query.length;
      renderWorkspace();
    });
    $('odWsSearchClear')?.addEventListener('click', () => {
      wsState.query = '';
      if ($('odWsSearch')) { $('odWsSearch').value = ''; $('odWsSearch').focus(); }
      if ($('odWsSearchClear')) $('odWsSearchClear').hidden = true;
      renderWorkspace();
    });
    $('odActivitySearch')?.addEventListener('input', (e) => { wsState.activityQuery = e.target.value; renderActivityPanel(); });
    $('odWsSort')?.addEventListener('change', (e) => { wsState.sort = e.target.value; renderWorkspace(); });
    $('odWsGridBtn')?.addEventListener('click', () => { wsState.viewMode = 'grid'; renderWorkspace(); });
    $('odWsListBtn')?.addEventListener('click', () => { wsState.viewMode = 'list'; renderWorkspace(); });
    $('odQuickBlankBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/new'));
    $('odQuickTplBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/templates'));
    $('odQuickImportBtn')?.addEventListener('click', () => $('odImportDocInput')?.click());
    $('odActNewDocBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/new'));

    const openProfileAction = (triggerEl) => {
      closeWsDrawers();
      wsState.lastFocusedEl = triggerEl;
      if (root.OpenDocsStorage.getAuthSession()?.user) navigate('/open-docs/workspace/settings');
      else $('odAuthDialog')?.showModal();
    };
    $('odWsProfileBtn')?.addEventListener('click', () => openProfileAction($('odWsProfileBtn')));
    $('odWsMobProfileBtn')?.addEventListener('click', () => openProfileAction($('odWsMobProfileBtn')));

    // Import DOCX/ODT/MD/TXT/HTML/RTF
    $('odImportDocInput')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (!f) return;
      try {
        const imported = await root.OpenDocsIO.importFile(f);
        const doc = await root.OpenDocsStorage.createDocument({ title: imported.title, html: imported.html });
        if (imported.warnings?.length) toast(imported.warnings[0]);
        else toast(`Imported "${imported.title}".`);
        navigate(`/open-docs/document/${doc.id}`);
      } catch (err) {
        toast(err.message || 'Could not import file.');
      }
    });

    // Auth Modal
    $('odAuthCloseBtn')?.addEventListener('click', () => $('odAuthDialog').close());
    $('odAuthSubmitBtn')?.addEventListener('click', async () => {
      const mode = $('odAuthMode').value;
      const name = ($('odAuthName')?.value || '').trim();
      const email = ($('odAuthEmail')?.value || '').trim();
      const password = $('odAuthPass')?.value || '';
      const res = await root.OpenDocsStorage.apiCall(mode, 'POST', { name, email, password });
      if (res?.offline) {
        root.OpenDocsStorage.setAuthSession({ token: 'local', user: { id: 'local', email: email || 'local@opensign.in', name: name || 'Local Writer' } });
        $('odAuthDialog').close();
        toast('Profile saved locally.');
        renderWorkspace();
        return;
      }
      if (res?.error) { toast(res.error); return; }
      if (res?.token && res?.user) {
        root.OpenDocsStorage.setAuthSession({ token: res.token, user: res.user });
        $('odAuthDialog').close();
        toast(`Welcome, ${res.user.name}.`);
        renderWorkspace();
      }
    });

    // Landing Mobile & Tablet Slide-Out Menu
    const mobBtn = $('odLpMobBtn');
    const mobClose = $('odLpMobClose');
    const mobDrawer = $('odLpMobDrawer');
    const mobBackdrop = $('odLpMobBackdrop');

    const closeMobMenu = (restoreFocus = false) => {
      if (!mobDrawer || mobDrawer.hidden) return;
      mobDrawer.hidden = true;
      if (mobBackdrop) mobBackdrop.hidden = true;
      document.body.classList.remove('od-menu-open');
      mobBtn?.setAttribute('aria-expanded', 'false');
      if (restoreFocus) mobBtn?.focus();
    };
    const openMobMenu = () => {
      if (!mobDrawer) return;
      mobDrawer.hidden = false;
      if (mobBackdrop) mobBackdrop.hidden = false;
      document.body.classList.add('od-menu-open');
      mobBtn?.setAttribute('aria-expanded', 'true');
      mobClose?.focus();
    };
    mobBtn?.addEventListener('click', () => (mobDrawer?.hidden ? openMobMenu() : closeMobMenu(false)));
    mobClose?.addEventListener('click', () => closeMobMenu(true));
    mobBackdrop?.addEventListener('click', () => closeMobMenu(false));
    mobDrawer?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => closeMobMenu(false)));

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.od-overflow-wrap')) closeAllOverflowMenus(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeAllOverflowMenus(true);
        if (mobDrawer && !mobDrawer.hidden) closeMobMenu(true);
        closeWsDrawers();
      }
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth >= 1024 && mobDrawer && !mobDrawer.hidden) closeMobMenu(false);
    });

    // Bulk Actions Bar
    const runBulk = async (fn, msg) => {
      for (const id of Array.from(wsState.selectedIds)) {
        const d = await root.OpenDocsStorage.getDocument(id);
        if (d) { fn(d); await root.OpenDocsStorage.saveDocument(d); }
      }
      wsState.selectedIds.clear();
      toast(msg);
      renderWorkspace();
    };
    $('odBulkStarBtn')?.addEventListener('click', () => runBulk((d) => { d.starred = true; }, 'Starred selected documents.'));
    $('odBulkArchiveBtn')?.addEventListener('click', () => runBulk((d) => { d.archived = true; }, 'Archived selected documents.'));
    $('odBulkTrashBtn')?.addEventListener('click', () => runBulk((d) => { d.trashed = true; }, 'Moved selected documents to Trash.'));
    $('odBulkClearBtn')?.addEventListener('click', () => { wsState.selectedIds.clear(); renderWorkspace(); });

    // Mobile 5-Tab Bottom Navigation & More Sheet
    const closeMoreSheet = () => {
      if ($('odMobMoreSheet')) $('odMobMoreSheet').hidden = true;
      if ($('odMobMoreBackdrop')) $('odMobMoreBackdrop').hidden = true;
    };
    document.querySelectorAll('[data-mob-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        closeMoreSheet();
        const t = b.dataset.mobTab;
        if (t === 'create') navigate('/open-docs/workspace/new');
        else if (t === 'more') {
          if ($('odMobMoreSheet')) $('odMobMoreSheet').hidden = false;
          if ($('odMobMoreBackdrop')) $('odMobMoreBackdrop').hidden = false;
        } else {
          navigate(`/open-docs/workspace/${t}`);
        }
      });
    });
    $('odMobMoreBackdrop')?.addEventListener('click', closeMoreSheet);
    $('odMobMoreClose')?.addEventListener('click', closeMoreSheet);
    document.querySelectorAll('[data-more-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        closeMoreSheet();
        navigate(`/open-docs/workspace/${b.dataset.moreTab}`);
      });
    });
    $('odMobMoreActivityBtn')?.addEventListener('click', () => {
      closeMoreSheet();
      toggleActivityPanel();
    });

    window.addEventListener('popstate', () => handleRoute());
    handleRoute();
  }

  root.OpenDocsApp = { navigate, toast };
  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);

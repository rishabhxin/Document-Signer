(function (root) {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const wsState = {
    tab: 'recent', // recent | my-documents | shared | starred | templates | trash | settings | folder
    activeFolder: null,
    viewMode: 'grid', // grid | list
    query: '',
    activityQuery: '',
    sort: 'modified',
    tplCat: 'All',
    tplQuery: '',
    activeTag: null,
    selectedIds: new Set(),
    docs: [],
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
      // Keep side panels collapsed by default so the document sheet stays focused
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

  /* ---------- Render Sidebar Folders & Real Recent Activity Panel ---------- */
  function renderSidebarFolders() {
    const box = $('odWsFoldersList');
    if (!box) return;
    const folders = root.OpenDocsStorage.getFolders();
    const recentDocs = wsState.docs.filter((d) => !d.trashed).slice(0, 3);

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

    // Build genuine activity stream strictly from real user documents, comments & sharing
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
      list.innerHTML = `<div style="padding:20px 12px;text-align:center;font-size:12.5px;color:var(--od-muted);border:1px dashed var(--od-border);border-radius:12px">No recent activity yet. Create or edit a document to see updates here.</div>`;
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

  /* ---------- Render Central Workspace Dashboard ---------- */
  async function renderWorkspace() {
    wsState.docs = await root.OpenDocsStorage.listDocuments();
    updateAccountUI();
    renderSidebarFolders();
    renderActivityPanel();

    document.querySelectorAll('[data-ws-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.wsTab === wsState.tab);
    });

    const user = root.OpenDocsStorage.getAuthSession()?.user;
    const firstName = user?.name ? user.name.split(/\s+/)[0] : 'there';
    if ($('odWsGreetingTitle')) $('odWsGreetingTitle').textContent = `${getGreetingPrefix()}, ${firstName}.`;

    const showGreeting = wsState.tab === 'recent';
    if ($('odWsGreetingWrap')) $('odWsGreetingWrap').hidden = !showGreeting;
    if ($('odWsQuickGrid')) $('odWsQuickGrid').hidden = !showGreeting;

    const headingMap = {
      recent: 'Recent documents',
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
      const customTpls = await root.OpenDocsStorage.listCustomTemplates();
      const allTpls = [...customTpls, ...root.OpenDocsTemplates.TEMPLATES];
      const tq = (wsState.tplQuery || '').trim().toLowerCase();
      const filtered = allTpls.filter((t) =>
        (wsState.tplCat === 'All' || t.category === wsState.tplCat) &&
        (!tq || `${t.title} ${t.category} ${t.desc || ''}`.toLowerCase().includes(tq))
      );

      mainArea.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px">
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${root.OpenDocsTemplates.CATEGORIES.map((cat) => `<button type="button" class="od-btn od-btn-sm ${wsState.tplCat === cat ? 'od-btn-primary' : ''}" data-tpl-cat="${cat}">${cat}</button>`).join('')}
          </div>
          <input type="search" id="odTplSearchInp" class="od-input" style="max-width:240px;height:34px;border-radius:999px" placeholder="Search 28 templates..." value="${esc(wsState.tplQuery)}" />
        </div>
        <div class="od-tpl-grid">
          ${filtered.map((t) => `
            <article class="od-tpl-card">
              <div class="od-tpl-thumb" data-preview-tpl="${esc(t.id)}" style="cursor:pointer" title="Preview template">
                <i class="is-title"></i>
                <i style="width:92%"></i>
                <i style="width:84%"></i>
                <i style="width:72%"></i>
              </div>
              <div class="od-tpl-foot">
                <div>
                  <span class="od-tpl-cat">${esc(t.category)}${t.custom ? ' · Custom' : ''}</span>
                  <h3>${esc(t.title)}</h3>
                </div>
                <div style="display:flex;gap:5px">
                  <button type="button" class="od-btn od-btn-sm" data-preview-tpl="${esc(t.id)}">Preview</button>
                  <button type="button" class="od-btn od-btn-sm od-btn-primary" data-use-tpl="${esc(t.id)}">Use</button>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `;
      $('odTplSearchInp')?.addEventListener('input', (e) => { wsState.tplQuery = e.target.value; renderWorkspace(); });
      mainArea.querySelectorAll('[data-preview-tpl]').forEach((b) => {
        b.addEventListener('click', () => {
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
      mainArea.querySelectorAll('[data-tpl-cat]').forEach((b) => {
        b.addEventListener('click', () => { wsState.tplCat = b.dataset.tplCat; renderWorkspace(); });
      });
      mainArea.querySelectorAll('[data-use-tpl]').forEach((b) => {
        b.addEventListener('click', async () => {
          const tpl = allTpls.find((t) => t.id === b.dataset.useTpl);
          if (!tpl) return;
          const doc = await root.OpenDocsStorage.createDocument({ title: tpl.title, html: tpl.html, templateId: tpl.id });
          navigate(`/open-docs/document/${doc.id}`);
        });
      });
      return;
    }

    if (wsState.tab === 'settings') {
      if (filterBar) filterBar.hidden = true;
      const cfg = root.OpenDocsStorage.getWorkspaceSettings();
      const sess = root.OpenDocsStorage.getAuthSession();
      mainArea.innerHTML = `
        <div style="max-width:620px;background:#ffffff;border:1px solid var(--od-border);border-radius:16px;padding:22px;display:flex;flex-direction:column;gap:14px">
          <h3 style="margin:0;font-size:16px">Editor Preferences</h3>
          <div class="od-grid-2">
            <div class="od-field"><label>Default Font</label>
              <select id="wsSetFont" class="od-select">
                ${['Inter', 'Arial', 'Calibri', 'Times New Roman', 'Georgia', 'Roboto', 'Open Sans', 'Lato'].map((f) => `<option value="${f}"${cfg.defaultFont === f ? ' selected' : ''}>${f}</option>`).join('')}
              </select>
            </div>
            <div class="od-field"><label>Default Page Size</label>
              <select id="wsSetPage" class="od-select">
                ${['a4', 'letter', 'legal', 'a3', 'a5'].map((p) => `<option value="${p}"${cfg.defaultPageSize === p ? ' selected' : ''}>${p.toUpperCase()}</option>`).join('')}
              </select>
            </div>
          </div>
          <label style="font-size:13px;display:flex;align-items:center;gap:8px"><input type="checkbox" id="wsSetSpell" ${cfg.spellCheck ? 'checked' : ''} /> Enable browser spell check by default</label>
          <div class="od-ws-divider"></div>
          <h3 style="margin:0;font-size:16px">Account &amp; Data Controls</h3>
          <p style="margin:0;font-size:13px;color:var(--od-muted)">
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
      $('wsOpenAuthBtn')?.addEventListener('click', () => $('odAuthDialog')?.showModal());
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

    // Sync Mobile Bottom Bar active tab state
    document.querySelectorAll('[data-mob-tab]').forEach((b) => {
      const mTab = b.dataset.mobTab;
      const isAct = (mTab === 'recent' && wsState.tab === 'recent') ||
        (mTab === 'my-documents' && (wsState.tab === 'my-documents' || wsState.tab === 'folder')) ||
        (mTab === 'templates' && wsState.tab === 'templates');
      b.classList.toggle('is-active', isAct);
    });

    // Collect all user tags for quick tag-pill filtering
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

    const sessEmail = root.OpenDocsStorage.getAuthSession()?.user?.email || null;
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
      mainArea.innerHTML = `
        <div style="padding:44px 20px;text-align:center;background:#ffffff;border:1px dashed var(--od-grey-soft);border-radius:16px">
          <p style="margin:0 0 12px;font-size:14.5px;font-weight:600;color:var(--od-ink)">${wsState.tab === 'trash' ? 'Trash is empty.' : 'No documents here yet.'}</p>
          ${wsState.tab !== 'trash' ? '<button type="button" class="od-btn od-btn-primary od-btn-sm" id="odEmptyCreateBtn">+ Blank Document</button>' : ''}
        </div>
      `;
      $('odEmptyCreateBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/new'));
      return;
    }

    mainArea.innerHTML = `
      <div class="od-doc-grid${wsState.viewMode === 'list' ? ' is-list' : ''}">
        ${items.map((d) => {
          const isSel = wsState.selectedIds.has(d.id);
          const signSt = d.signing?.status && d.signing.status !== 'Draft' ? d.signing.status : '';
          return `
          <article class="od-doc-card${isSel ? ' is-selected' : ''}">
            <div class="od-doc-thumb" data-open-doc="${esc(d.id)}">${esc(d.previewText || 'Blank page — click to write.')}</div>
            <div class="od-doc-meta">
              <div class="od-doc-select-row">
                <div class="od-doc-title" data-open-doc="${esc(d.id)}" title="${esc(d.title)}">${esc(d.title || 'Untitled document')}</div>
                <input type="checkbox" data-sel-doc="${esc(d.id)}" ${isSel ? 'checked' : ''} aria-label="Select ${esc(d.title)}" />
              </div>
              <div class="od-doc-sub">
                <span>${fmtDate(d.updatedAt)}</span>
                <span>${esc(d.ownerName || 'You')}</span>
                ${d.folder && d.folder !== 'My Documents' ? `<span>${esc(d.folder)}</span>` : ''}
                ${d.shared ? '<span class="od-chip">Shared</span>' : ''}
                ${signSt ? `<span class="od-sign-chip" data-sign="${esc(signSt)}">${esc(signSt)}</span>` : ''}
                ${(d.tags || []).map((tg) => `<span class="od-sign-chip">#${esc(tg)}</span>`).join('')}
              </div>
            </div>
            <div class="od-doc-actions">
              ${wsState.tab === 'trash'
                ? `<button type="button" class="od-btn od-btn-sm od-btn-primary" data-act-restore="${esc(d.id)}">Restore</button>
                   <button type="button" class="od-btn od-btn-sm od-btn-danger" data-act-purge="${esc(d.id)}">Delete</button>`
                : wsState.tab === 'archive'
                  ? `<button type="button" class="od-btn od-btn-sm od-btn-primary" data-act-unarchive="${esc(d.id)}">Unarchive</button>
                     <button type="button" class="od-btn od-btn-sm" data-open-doc="${esc(d.id)}">Open</button>
                     <button type="button" class="od-btn od-btn-sm od-btn-danger" data-act-trash="${esc(d.id)}">Trash</button>`
                  : `<button type="button" class="od-btn od-btn-sm" data-open-doc="${esc(d.id)}">Open</button>
                     <button type="button" class="od-btn od-btn-sm" data-act-star="${esc(d.id)}" title="Star">${d.starred ? '★' : '☆'}</button>
                     <button type="button" class="od-btn od-btn-sm" data-act-tag="${esc(d.id)}">Tag</button>
                     <button type="button" class="od-btn od-btn-sm" data-act-archive="${esc(d.id)}">Archive</button>
                     <button type="button" class="od-btn od-btn-sm" data-act-rename="${esc(d.id)}">Rename</button>
                     <button type="button" class="od-btn od-btn-sm" data-act-move="${esc(d.id)}">Move</button>
                     <button type="button" class="od-btn od-btn-sm" data-act-dup="${esc(d.id)}">Copy</button>
                     <button type="button" class="od-btn od-btn-sm" data-act-dl="${esc(d.id)}">DOCX</button>
                     <button type="button" class="od-btn od-btn-sm od-btn-danger" data-act-trash="${esc(d.id)}">Trash</button>`}
            </div>
          </article>`;
        }).join('')}
      </div>
    `;

    mainArea.querySelectorAll('[data-sel-doc]').forEach((cb) => {
      cb.addEventListener('change', () => {
        if (cb.checked) wsState.selectedIds.add(cb.dataset.selDoc);
        else wsState.selectedIds.delete(cb.dataset.selDoc);
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-tag]').forEach((b) => {
      b.addEventListener('click', async () => {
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
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actUnarchive);
        if (!d) return;
        d.archived = false;
        await root.OpenDocsStorage.saveDocument(d);
        toast('Restored from Archive.');
        renderWorkspace();
      });
    });

    mainArea.querySelectorAll('[data-open-doc]').forEach((el) => {
      el.addEventListener('click', () => navigate(`/open-docs/document/${el.dataset.openDoc}`));
    });
    mainArea.querySelectorAll('[data-act-star]').forEach((b) => {
      b.addEventListener('click', async () => {
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actStar);
        if (!d) return;
        d.starred = !d.starred;
        await root.OpenDocsStorage.saveDocument(d);
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-rename]').forEach((b) => {
      b.addEventListener('click', async () => {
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
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actDup);
        if (!d) return;
        await root.OpenDocsStorage.createDocument({ title: `Copy of ${d.title}`, html: d.html, folder: d.folder || 'My Documents' });
        toast('Document duplicated.');
        renderWorkspace();
      });
    });
    mainArea.querySelectorAll('[data-act-dl]').forEach((b) => {
      b.addEventListener('click', async () => {
        const d = await root.OpenDocsStorage.getDocument(b.dataset.actDl);
        if (!d) return;
        const { blob, filename } = await root.OpenDocsIO.exportDocx(d);
        root.OpenDocsIO.triggerDownload(blob, filename);
        toast(`Downloaded ${filename}`);
      });
    });
    mainArea.querySelectorAll('[data-act-trash]').forEach((b) => {
      b.addEventListener('click', async () => {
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
    if ($('odProfileAv')) $('odProfileAv').textContent = getInitials(name);
    if ($('odProfileName')) $('odProfileName').textContent = name;
    if ($('odProfileSub')) $('odProfileSub').textContent = sub;
  }

  function closeWsDrawers() {
    $('odWsSide')?.classList.remove('is-drawer-open');
    $('odWsActivity')?.classList.remove('is-drawer-open');
    if ($('odWsDrawerScrim')) $('odWsDrawerScrim').hidden = true;
  }

  /* ---------- Render Monochrome Templates on Landing Page ---------- */
  function renderLandingTemplates() {
    const grid = $('odLpTplGrid');
    if (!grid) return;
    const featured = root.OpenDocsTemplates.TEMPLATES.filter((t) => t.featured);
    grid.innerHTML = featured.map((t) => `
      <article class="od-tpl-card">
        <div class="od-tpl-thumb" aria-hidden="true">
          <i class="is-title"></i>
          <i style="width:94%"></i>
          <i style="width:82%"></i>
          <i style="width:68%"></i>
        </div>
        <div class="od-tpl-foot">
          <div>
            <span class="od-tpl-cat">${esc(t.category)}</span>
            <h3>${esc(t.title)}</h3>
          </div>
          <button type="button" class="od-btn od-btn-sm od-btn-primary" data-lp-tpl="${esc(t.id)}">Use Template</button>
        </div>
      </article>
    `).join('');
    grid.querySelectorAll('[data-lp-tpl]').forEach((b) => {
      b.addEventListener('click', async () => {
        const tpl = root.OpenDocsTemplates.getById(b.dataset.lpTpl);
        if (!tpl) return;
        const doc = await root.OpenDocsStorage.createDocument({ title: tpl.title, html: tpl.html, templateId: tpl.id });
        navigate(`/open-docs/document/${doc.id}`);
      });
    });
  }

  /* ---------- Bootstrap Application ---------- */
  function init() {
    renderLandingTemplates();
    root.OpenDocsEditor?.initEditor?.({
      toastFn: toast,
      backFn: () => navigate('/open-docs/workspace'),
    });

    document.querySelectorAll('[data-od-nav]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(el.dataset.odNav);
      });
    });

    // Workspace Sidebar Navigation & Collapse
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

    // Tablet / Mobile Workspace Side & Activity Drawers
    $('odWsMobNavBtn')?.addEventListener('click', () => {
      $('odWsSide')?.classList.add('is-drawer-open');
      if ($('odWsDrawerScrim')) $('odWsDrawerScrim').hidden = false;
    });
    $('odWsActToggleBtn')?.addEventListener('click', () => {
      if (window.innerWidth <= 1180) {
        $('odWsActivity')?.classList.toggle('is-drawer-open');
        if ($('odWsDrawerScrim')) $('odWsDrawerScrim').hidden = !$('odWsActivity')?.classList.contains('is-drawer-open');
      } else {
        $('odWsFrame')?.classList.toggle('is-activity-collapsed');
      }
    });
    $('odWsDrawerScrim')?.addEventListener('click', closeWsDrawers);

    // Quick Actions, Search, Sort & Activity Filter
    $('odWsSearch')?.addEventListener('input', (e) => { wsState.query = e.target.value; renderWorkspace(); });
    $('odActivitySearch')?.addEventListener('input', (e) => { wsState.activityQuery = e.target.value; renderActivityPanel(); });
    $('odWsSort')?.addEventListener('change', (e) => { wsState.sort = e.target.value; renderWorkspace(); });
    $('odWsGridBtn')?.addEventListener('click', () => { wsState.viewMode = 'grid'; renderWorkspace(); });
    $('odWsListBtn')?.addEventListener('click', () => { wsState.viewMode = 'list'; renderWorkspace(); });
    $('odQuickBlankBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/new'));
    $('odQuickTplBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/templates'));
    $('odQuickImportBtn')?.addEventListener('click', () => $('odImportDocInput')?.click());
    $('odActNewDocBtn')?.addEventListener('click', () => navigate('/open-docs/workspace/new'));

    // Profile Card -> Account or Settings
    $('odWsProfileBtn')?.addEventListener('click', () => {
      closeWsDrawers();
      if (root.OpenDocsStorage.getAuthSession()?.user) navigate('/open-docs/workspace/settings');
      else $('odAuthDialog')?.showModal();
    });

    // Import DOCX/TXT/HTML/RTF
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
        toast('Profile saved.');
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
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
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
      $('odWsActToggleBtn')?.click();
    });

    window.addEventListener('popstate', () => handleRoute());
    handleRoute();
  }

  root.OpenDocsApp = { navigate, toast };
  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);

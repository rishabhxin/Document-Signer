(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const MODULE_TO_SLUG = {
    home: 'home',
    chat: 'chat',
    whiteboard: 'whiteboard',
    document: 'documents',
    tasks: 'projects',
    meetings: 'notes',
    polls: 'polls',
    files: 'files',
    pdf: 'pdf',
    calendar: 'calendar',
    spreadsheets: 'spreadsheets',
    presentations: 'presentations',
    dashboard: 'home',
    calendar: 'calendar',
    spreadsheets: 'spreadsheets',
    presentations: 'presentations',
    slides: 'presentations',
    settings: 'settings',
  };

  const SLUG_TO_MODULE = {
    home: 'home',
    chat: 'chat',
    'team-chat': 'chat',
    whiteboard: 'whiteboard',
    whiteboards: 'whiteboard',
    documents: 'document',
    document: 'document',
    projects: 'tasks',
    tasks: 'tasks',
    notes: 'meetings',
    meetings: 'meetings',
    polls: 'polls',
    files: 'files',
    pdf: 'pdf',
    settings: 'settings',
  };

  let activeModule = 'whiteboard';
  const activityLog = [];

  function logActivity(text) {
    activityLog.unshift({ text, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
    if (activityLog.length > 25) activityLog.length = 25;
    renderNotifications();
  }

  function isHttpCleanRouting() {
    return /^https?:$/.test(window.location.protocol) && !window.location.pathname.endsWith('.html');
  }

  function parseRoute() {
    const path = window.location.pathname;
    const mPath = path.match(/\/(?:ordinary|opensign-collab)\/w\/([A-Za-z0-9-]+)(?:\/([a-z-]+))?/i);
    if (mPath) {
      return {
        roomCode: decodeURIComponent(mPath[1]).toUpperCase(),
        module: SLUG_TO_MODULE[(mPath[2] || '').toLowerCase()] || 'home',
      };
    }
    const mHash = window.location.hash.match(/room=([A-Za-z0-9-]+)(?:&tab=([a-z-]+))?/i);
    if (mHash) {
      return {
        roomCode: decodeURIComponent(mHash[1]).toUpperCase(),
        module: SLUG_TO_MODULE[(mHash[2] || '').toLowerCase()] || 'home',
      };
    }
    return { roomCode: null, module: null };
  }

  function buildRouteUrl(roomCode, mod) {
    const slug = MODULE_TO_SLUG[mod] || 'home';
    if (isHttpCleanRouting()) {
      return `/ordinary/w/${encodeURIComponent(roomCode)}/${slug}`;
    }
    return `${window.location.pathname}#room=${encodeURIComponent(roomCode)}&tab=${slug}`;
  }

  function buildInviteUrl(roomCode) {
    if (isHttpCleanRouting()) {
      return `${window.location.origin}/ordinary/w/${encodeURIComponent(roomCode)}`;
    }
    return `${window.location.origin}${window.location.pathname}#room=${encodeURIComponent(roomCode)}`;
  }

  function switchModule(modName, { pushUrl = true, routeAlias = null } = {}) {
    const mod = SLUG_TO_MODULE[modName] || modName || 'home';
    const targetPanel = $('tab-' + mod);
    if (!targetPanel) return;

    activeModule = mod;

    // Activate module panel
    document.querySelectorAll('.module-panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + mod));

    // Sync desktop sidebar & mobile bottom nav + more sheet
    document.querySelectorAll('[data-ws-nav]').forEach((btn) => {
      const btnAlias = btn.dataset.routeAlias;
      const isMatch = routeAlias && btnAlias ? btnAlias === routeAlias : btn.dataset.wsNav === mod && (!btnAlias || btnAlias === MODULE_TO_SLUG[mod]);
      btn.classList.toggle('active', isMatch);
    });

    // Close overlays on navigation
    closeTabletDrawer();
    $('ws-more-sheet')?.classList.add('hidden');
    $('ord-more-popover')?.classList.add('hidden');

    // Push clean URL if inside a room
    const core = window.__osCollabCore;
    const ws = core?.getWorkspace?.();
    if (ws && pushUrl) {
      const nextUrl = buildRouteUrl(ws.roomCode, routeAlias || mod);
      if (window.location.pathname + window.location.hash !== nextUrl) {
        history.pushState({ roomCode: ws.roomCode, module: mod }, '', nextUrl);
      }
    }

    if (mod === 'whiteboard') {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 40);
    } else if (mod === 'home' || mod === 'calendar' || mod === 'spreadsheets' || mod === 'presentations') {
      refreshHomeAndBadges();
      window.__osOrdinary?.renderDashboardAll?.();
    } else if (mod === 'files') {
      renderFilesModule();
    } else if (mod === 'chat') {
      window.__osTeamChat?.onTabOpened?.();
    } else if (mod === 'settings') {
      const me = core?.getMe?.();
      if ($('ws-set-display-name') && me) $('ws-set-display-name').value = me.name || '';
    }
  }

  function openTabletDrawer() {
    $('ws-sidebar')?.classList.add('is-drawer-open');
    $('ws-sidebar-backdrop')?.classList.remove('hidden');
  }

  function closeTabletDrawer() {
    $('ws-sidebar')?.classList.remove('is-drawer-open');
    $('ws-sidebar-backdrop')?.classList.add('hidden');
  }

  function refreshHomeAndBadges() {
    const core = window.__osCollabCore;
    const ws = core?.getWorkspace?.();
    if (!ws) return;

    const wbCount = (ws.whiteboard?.objects || []).length;
    const taskCount = (ws.tasks || []).length;
    const pollCount = (ws.polls || []).length;
    const fileCount = (ws.files || []).length;

    if ($('ws-home-title')) $('ws-home-title').textContent = ws.title || 'Workspace Overview';
    if ($('home-stat-wb')) $('home-stat-wb').textContent = String(wbCount);
    if ($('home-stat-tasks')) $('home-stat-tasks').textContent = String(taskCount);
    if ($('home-stat-polls')) $('home-stat-polls').textContent = String(pollCount);
    if ($('home-stat-files')) $('home-stat-files').textContent = String(fileCount);

    if ($('side-badge-tasks')) $('side-badge-tasks').textContent = String(taskCount);
    if ($('side-badge-polls')) $('side-badge-polls').textContent = String(pollCount);
    if ($('side-badge-files')) $('side-badge-files').textContent = String(fileCount);
  }

  function renderNotifications() {
    const list = $('ws-notif-list');
    if (!list) return;
    if (!activityLog.length) {
      list.innerHTML = '<div class="hint" style="padding:8px">No recent notifications yet.</div>';
      return;
    }
    const esc = window.__osCollabCore?.escapeHTML || ((s) => String(s));
    list.innerHTML = activityLog.slice(0, 10).map((a) => `
      <div style="padding:7px 8px;border-radius:8px;background:var(--bg-secondary);font-size:12px">
        <div>${esc(a.text)}</div>
        <div style="font-size:10.5px;color:var(--text-muted);margin-top:2px">${esc(a.time)}</div>
      </div>
    `).join('');
  }

  /* ---------- Shared Files Module (Client-Side IndexedDB + Peer Sync) ---------- */
  function sanitizeSvgString(raw) {
    const doc = new DOMParser().parseFromString(String(raw || ''), 'image/svg+xml');
    doc.querySelectorAll('script, foreignObject, iframe, object, embed').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((el) => {
      for (const a of Array.from(el.attributes)) {
        if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) el.removeAttribute(a.name);
      }
    });
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  function renderFilesModule() {
    const grid = $('ws-files-grid');
    const core = window.__osCollabCore;
    const ws = core?.getWorkspace?.();
    if (!grid || !ws) return;
    if (!Array.isArray(ws.files)) ws.files = [];

    if (!ws.files.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1">No files added to this workspace yet. Upload PDFs, images, or JSON/CSV files above.</div>';
      return;
    }

    const esc = core.escapeHTML;
    grid.innerHTML = ws.files.map((f) => {
      const isImg = /^image\/(png|jpeg|webp|svg\+xml)/.test(f.mime || '');
      const kb = (Number(f.size || 0) / 1024).toFixed(1);
      return `
        <div class="file-card">
          <div class="file-preview-box">
            ${isImg ? `<img src="${esc(f.dataUrl)}" alt="${esc(f.name)}" loading="lazy" />` : `<span class="pill pill-lavender">${esc((f.name.split('.').pop() || 'FILE').toUpperCase())}</span>`}
          </div>
          <div style="min-width:0">
            <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(f.name)}</div>
            <div class="hint">${kb} KB · ${esc(f.author || 'Guest')}</div>
          </div>
          <div class="btn-row">
            <a class="btn btn-secondary btn-xs" href="${esc(f.dataUrl)}" download="${esc(f.name)}">Download</a>
            ${core.canEdit() ? `<button type="button" class="btn btn-ghost btn-xs text-danger" data-del-file="${esc(f.id)}">Remove</button>` : ''}
          </div>
        </div>`;
    }).join('');

    grid.querySelectorAll('[data-del-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ws.files = ws.files.filter((x) => x.id !== btn.dataset.delFile);
        core.Sync.send({ type: 'files:sync', files: ws.files });
        core.scheduleAutosave();
        renderFilesModule();
        refreshHomeAndBadges();
        core.showToast('File removed.');
      });
    });
  }

  /* ---------- Global Workspace Search ---------- */
  function runWorkspaceSearch(query) {
    const pop = $('ws-search-popover');
    const core = window.__osCollabCore;
    const ws = core?.getWorkspace?.();
    if (!pop || !ws) return;

    const q = query.trim().toLowerCase();
    if (q.length < 2) { pop.classList.add('hidden'); return; }

    const hits = [];
    (ws.tasks || []).forEach((t) => {
      if (`${t.title} ${t.desc || ''}`.toLowerCase().includes(q)) hits.push({ label: t.title, type: 'Task', mod: 'tasks' });
    });
    (ws.polls || []).forEach((p) => {
      if ((p.question || '').toLowerCase().includes(q)) hits.push({ label: p.question, type: 'Poll', mod: 'polls' });
    });
    (ws.chat?.messages || []).forEach((m) => {
      if (!m.deletedAt && (m.content || '').toLowerCase().includes(q)) {
        hits.push({ label: `${m.senderDisplayName}: ${m.content.slice(0, 48)}`, type: 'Chat', mod: 'chat' });
      }
    });
    (ws.files || []).forEach((f) => {
      if ((f.name || '').toLowerCase().includes(q)) hits.push({ label: f.name, type: 'File', mod: 'files' });
    });
    if ((ws.document?.html || '').toLowerCase().includes(q)) {
      hits.push({ label: 'Match in Shared Document', type: 'Doc', mod: 'document' });
    }
    if (`${ws.meetings?.agenda || ''} ${ws.meetings?.notes || ''} ${ws.meetings?.decisions || ''}`.toLowerCase().includes(q)) {
      hits.push({ label: 'Match in Meeting Notes', type: 'Notes', mod: 'meetings' });
    }

    const esc = core.escapeHTML;
    pop.classList.remove('hidden');
    if (!hits.length) {
      pop.innerHTML = '<div class="hint" style="padding:8px">No matching items found.</div>';
      return;
    }

    pop.innerHTML = hits.slice(0, 8).map((h) => `
      <button type="button" class="ws-pop-item" data-search-jump="${h.mod}">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(h.label)}</span>
        <span class="pill pill-neutral" style="font-size:10px">${h.type}</span>
      </button>
    `).join('');

    pop.querySelectorAll('[data-search-jump]').forEach((b) => {
      b.addEventListener('click', () => {
        pop.classList.add('hidden');
        switchModule(b.dataset.searchJump);
      });
    });
  }

  /* ---------- Wire Landing & Workspace UI ---------- */
  function initEnhancements() {
    const core = window.__osCollabCore;
    if (!core) return;

    // Register UI callbacks used by app.js
    window.__osCollabUI = {
      buildInviteUrl,
      switchModule,
      onEnterRoom: (roomCode) => {
        const parsed = parseRoute();
        const startMod = parsed.module || 'home';
        const url = buildRouteUrl(roomCode, startMod);
        history.replaceState({ roomCode, module: startMod }, '', url);
        switchModule(startMod, { pushUrl: false });
        logActivity(`Joined workspace room ${roomCode}`);
      },
      onLeaveRoom: () => {
        const base = isHttpCleanRouting() ? '/ordinary' : window.location.pathname;
        history.replaceState({}, '', base);
      },
      refreshAll: () => {
        refreshHomeAndBadges();
        renderFilesModule();
      },
      pushNotification: (text) => logActivity(text),
    };

    // Landing Page CTAs -> Scroll cleanly & focus Create or Join input
    document.querySelectorAll('[data-lp-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('lp-mob-drawer')?.classList.add('hidden');
        const mode = btn.dataset.lpAction;
        const targetCard = $(mode === 'join' ? 'entry-join-card' : 'entry-create-card');
        const focusEl = $(mode === 'join' ? 'join-code' : 'create-name');
        targetCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => focusEl?.focus(), 320);
      });
    });

    // Landing Mobile Drawer
    $('lp-mob-menu-btn')?.addEventListener('click', () => $('lp-mob-drawer')?.classList.remove('hidden'));
    $('lp-mob-close-btn')?.addEventListener('click', () => $('lp-mob-drawer')?.classList.add('hidden'));
    $('lp-mob-drawer')?.addEventListener('click', (e) => {
      if (e.target.id === 'lp-mob-drawer') $('lp-mob-drawer').classList.add('hidden');
    });
    document.querySelectorAll('[data-lp-mob-link]').forEach((a) => {
      a.addEventListener('click', () => $('lp-mob-drawer')?.classList.add('hidden'));
    });

    // Sidebar / Bottom Nav / More Sheet / Home Quick-Jump Switching
    document.querySelectorAll('[data-ws-nav]').forEach((btn) => {
      btn.addEventListener('click', () => switchModule(btn.dataset.wsNav, { routeAlias: btn.dataset.routeAlias || null }));
    });
    document.querySelectorAll('[data-ws-jump]').forEach((btn) => {
      btn.addEventListener('click', () => switchModule(btn.dataset.wsJump));
    });

    // Desktop Sidebar Collapse Toggle
    $('ws-sidebar-collapse')?.addEventListener('click', () => {
      $('ws-sidebar')?.classList.toggle('is-collapsed');
      setTimeout(() => window.dispatchEvent(new Event('resize')), 200);
    });

    // Tablet Slide-Over Drawer
    $('ws-drawer-toggle')?.addEventListener('click', openTabletDrawer);
    $('ws-sidebar-backdrop')?.addEventListener('click', closeTabletDrawer);

    // Mobile "More" Bottom Sheet
    $('ws-mob-more-btn')?.addEventListener('click', () => $('ws-more-sheet')?.classList.remove('hidden'));
    $('ws-more-close')?.addEventListener('click', () => $('ws-more-sheet')?.classList.add('hidden'));
    $('ws-more-sheet')?.addEventListener('click', (e) => {
      if (e.target.id === 'ws-more-sheet') $('ws-more-sheet').classList.add('hidden');
    });
    $('ws-more-storage')?.addEventListener('click', () => {
      $('ws-more-sheet')?.classList.add('hidden');
      $('modal-storage')?.classList.remove('hidden');
    });

    // Mobile Whiteboard Floating Dock
    document.querySelectorAll('[data-mob-wb-tool]').forEach((b) => {
      b.addEventListener('click', () => {
        const t = b.dataset.mobWbTool;
        document.querySelector(`.wb-toolbar .tool-btn[data-tool="${t}"]`)?.click();
        document.querySelectorAll('[data-mob-wb-tool]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });
    $('wb-mob-undo')?.addEventListener('click', () => $('wb-undo')?.click());
    $('wb-mob-redo')?.addEventListener('click', () => $('wb-redo')?.click());
    $('wb-mob-expand-tools')?.addEventListener('click', () => {
      $('wb-toolbar')?.classList.toggle('is-mob-expanded');
    });

    // Collapsible Document Comments Panel (Tablet Drawer / Mobile Bottom Sheet)
    $('doc-toggle-comments')?.addEventListener('click', () => $('doc-sidebar')?.classList.toggle('is-open'));
    $('doc-close-comments')?.addEventListener('click', () => $('doc-sidebar')?.classList.remove('is-open'));

    // Global Search, Quick Create & Notifications Popovers
    $('ws-search-input')?.addEventListener('input', (e) => runWorkspaceSearch(e.target.value));
    $('ws-quick-create-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $('ws-notif-popover')?.classList.add('hidden');
      $('ws-create-popover')?.classList.toggle('hidden');
    });
    $('ws-notif-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $('ws-create-popover')?.classList.add('hidden');
      renderNotifications();
      $('ws-notif-popover')?.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#ws-create-popover') && !e.target.closest('#ws-quick-create-btn')) $('ws-create-popover')?.classList.add('hidden');
      if (!e.target.closest('#ws-notif-popover') && !e.target.closest('#ws-notif-btn')) $('ws-notif-popover')?.classList.add('hidden');
      if (!e.target.closest('.ws-search-box')) $('ws-search-popover')?.classList.add('hidden');
    });

    document.querySelectorAll('[data-quick-create]').forEach((b) => {
      b.addEventListener('click', () => {
        $('ws-create-popover')?.classList.add('hidden');
        const act = b.dataset.quickCreate;
        if (act === 'whiteboard') { switchModule('whiteboard'); document.querySelector('.wb-toolbar [data-tool="sticky"]')?.click(); }
        else if (act === 'task') { switchModule('tasks'); $('btn-new-task')?.click(); }
        else if (act === 'poll') { switchModule('polls'); $('btn-create-poll-toggle')?.click(); }
        else if (act === 'file') { switchModule('files'); $('ws-file-upload')?.click(); }
        else if (act === 'pdf') { switchModule('pdf'); $('pdf-file-input')?.click(); }
      });
    });

    // Shared Files Upload Handler
    $('ws-file-upload')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      if (!core.canEdit()) return core.showToast('Viewer mode: cannot upload files.');
      if (file.size > 5 * 1024 * 1024) return core.showToast('File exceeds 5 MB browser limit.');

      const ws = core.getWorkspace();
      if (!ws) return;
      if (!Array.isArray(ws.files)) ws.files = [];

      let dataUrl = '';
      if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
        const clean = sanitizeSvgString(await file.text());
        dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(clean);
      } else {
        dataUrl = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = rej;
          r.readAsDataURL(file);
        });
      }

      ws.files.unshift({
        id: 'f_' + Date.now().toString(36),
        name: file.name,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
        author: core.getMe()?.name || 'Guest',
        at: Date.now(),
      });
      core.Sync.send({ type: 'files:sync', files: ws.files });
      core.scheduleAutosave();
      renderFilesModule();
      refreshHomeAndBadges();
      logActivity(`Added file "${file.name}"`);
      core.showToast(`Uploaded "${file.name}" to workspace.`);
    });

    // Settings: Update Display Name Mid-Session
    $('ws-set-save-name')?.addEventListener('click', () => {
      const next = ($('ws-set-display-name')?.value || '').trim();
      if (!next) return core.showToast('Enter a display name.');
      core.setMeName(next);
      logActivity(`Display name updated to ${next}`);
      core.showToast('Display name updated.');
    });

    // Browser Back/Forward Navigation Support
    window.addEventListener('popstate', () => {
      const route = parseRoute();
      if (route.roomCode && core.getWorkspace()) {
        switchModule(route.module || 'home', { pushUrl: false });
      }
    });

    // Auto-restore active room on browser refresh OR prefill invite code from /ordinary/w/:roomId
    (async () => {
      const route = parseRoute();
      if (!route.roomCode) return;

      // Pre-fill Join Room input immediately for direct invite links
      if ($('join-code')) $('join-code').value = route.roomCode;

      // If this tab already had an active session for this exact room, restore seamlessly on refresh!
      const prevRoom = sessionStorage.getItem('osc_room');
      const prevMeRaw = sessionStorage.getItem('osc_me');
      if (prevRoom && prevRoom.toUpperCase() === route.roomCode && prevMeRaw) {
        try {
          const prevMe = JSON.parse(prevMeRaw);
          const allLocal = await core.Storage.getAll();
          const match = allLocal.find((w) => (w.roomCode || '').toUpperCase() === route.roomCode);
          const wsObj = match || core.createDefaultWorkspace(route.roomCode, 'Shared Workspace');
          await core.enterWorkspace(wsObj, prevMe.name || 'Guest', prevMe.role || 'editor');
          switchModule(route.module || 'home', { pushUrl: false });
        } catch (_) {}
      } else {
        // Scroll directly to Join card so invited guest can type display name & join in 1 click
        setTimeout(() => {
          $('entry-join-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          $('join-name')?.focus();
        }, 200);
      }
    })();
  }

  if (window.__osCollabCore) initEnhancements();
  else window.addEventListener('opensign:collab-ready', initEnhancements, { once: true });
})();

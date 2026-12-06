(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const state = {
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    selectedDateIso: new Date().toISOString().slice(0, 10),
    tlMode: 'week',
    tlOffsetDays: 0,
    tlOwnerFilter: '',
    dashChatConvId: 'ch_general',
    activeSlideIdx: 0,
    showcaseActive: 'chat',
  };

  function core() {
    return window.__osCollabCore;
  }

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;')
      .replace(/\x27/g, '&#39;');
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function addDaysIso(baseIso, delta) {
    const d = new Date(baseIso + 'T00:00:00');
    d.setDate(d.getDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  function formatPrettyDate(d = new Date()) {
    const day = d.getDate();
    const suf = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th';
    const mon = d.toLocaleDateString('en-US', { month: 'short' });
    return `${day}${suf} ${mon} ${d.getFullYear()}`;
  }

  function getGreeting() {
    const hr = new Date().getHours();
    if (hr < 12) return 'Good morning!';
    if (hr < 17) return 'Good afternoon!';
    return 'Good evening!';
  }

  /* =========================================================================
     1. EXTENDED WORKSPACE DATA MODEL (Projects, Meetings, Sheets, Slides)
     ========================================================================= */
  function ensureOrdinaryData(ws) {
    if (!ws) return null;
    const today = todayIso();

    if (!Array.isArray(ws.projectsList) || !ws.projectsList.length) {
      ws.projectsList = [
        {
          id: 'prj_main',
          name: ws.project?.name || ws.title || 'Workspace Launch',
          owner: core()?.getMe?.()?.name || 'Host',
          startDate: addDaysIso(today, -2),
          endDate: ws.project?.targetDate || addDaysIso(today, 5),
          status: ws.project?.status || 'In Progress',
        },
      ];
    }

    if (!Array.isArray(ws.scheduledMeetings)) ws.scheduledMeetings = [];
    if (!Array.isArray(ws.approvals)) ws.approvals = [];

    if (!ws.spreadsheet || !Array.isArray(ws.spreadsheet.rows)) {
      ws.spreadsheet = {
        title: 'Workspace Sheet',
        cols: ['Item', 'Owner', 'Quantity', 'Unit Cost', 'Total'],
        rows: [
          ['Design Sprint', 'Team', '1', '0', '=C1*D1'],
          ['QA Review', 'Team', '1', '0', '=C2*D2'],
          ['Total', '', '', '', '=SUM(E1:E2)'],
          ['', '', '', '', ''],
          ['', '', '', '', ''],
        ],
      };
    }

    if (!Array.isArray(ws.slides) || !ws.slides.length) {
      ws.slides = [
        {
          id: 'sl_1',
          title: ws.title || 'Ordinary Workspace Deck',
          subtitle: 'Collaborative presentation built in Ordinary by Open Sign',
          bullets: 'Key objective for this workspace\nMilestones & next deliverables\nOpen questions for the team',
        },
      ];
    }

    return ws;
  }

  /* =========================================================================
     2. LANDING PAGE ILLUSTRATION MOUNTING & 8-MODULE SHOWCASE
     ========================================================================= */
  const SHOWCASE_DATA = {
    chat: {
      eyebrow: 'Communication',
      cls: 'is-pink',
      title: 'Team Chat built directly into your workspace',
      desc: 'Channels, direct messages, threads, emoji reactions, @mentions, and peer-to-peer file sharing without switching apps.',
      bullets: ['Public, private & announcement channels', 'Threaded replies & pinned updates', 'Real-time presence & unread badges'],
      illusKey: 'chat',
    },
    whiteboard: {
      eyebrow: 'Visual Ideation',
      cls: '',
      title: 'Infinite Whiteboard for live brainstorming',
      desc: 'Sketch flows, drop sticky notes, draw connectors, and watch teammates collaborate across an infinite dotted canvas.',
      bullets: ['Pen, highlighter, shapes, arrows & sticky notes', 'Two-finger touch pan & pinch zoom', 'Export crisp PNG, JPG, or SVG'],
      illusKey: 'creation',
    },
    documents: {
      eyebrow: 'Creation',
      cls: 'is-blue',
      title: 'Collaborative Documents with live comments',
      desc: 'Draft specs, proposals, and briefs together with rich formatting, tables, comments, and one-click PDF & DOC export.',
      bullets: ['Headings, lists, tables, links & images', 'Collapsible comment panel', 'Local autosave & PDF/DOC export'],
      illusKey: 'creation',
    },
    projects: {
      eyebrow: 'Project Management',
      cls: 'is-warn',
      title: 'Projects, Kanban Boards & Gantt Timeline',
      desc: 'Track milestones, priorities, assignees, and deadlines in both Kanban columns and an interactive pastel timeline.',
      bullets: ['Drag-and-drop Kanban stages', 'Project timeline with pastel bars', 'Circular completion donut chart'],
      illusKey: 'projects',
    },
    notes: {
      eyebrow: 'Alignment',
      cls: 'is-mint',
      title: 'Notes & Meeting Minutes with action checklists',
      desc: 'Capture every meeting agenda, key decision, and owner action item cleanly and export as Markdown anytime.',
      bullets: ['Structured agenda, notes & decisions', 'Checkable action item list', 'Instant Markdown export'],
      illusKey: 'collaboration',
    },
    polls: {
      eyebrow: 'Decisions',
      cls: 'is-pink',
      title: 'Anonymous Polls & Priority Voting',
      desc: 'Resolve team decisions faster with single-choice or priority ranking polls and live synced percentage bars.',
      bullets: ['Single-vote & priority ranking modes', 'Anonymous per-session voting', 'Live synced result bars'],
      illusKey: 'collaboration',
    },
    pdf: {
      eyebrow: 'Document Review',
      cls: 'is-blue',
      title: 'Client-Side PDF Annotation & Export',
      desc: 'Review contracts and decks directly in your browser with highlights, freehand markups, arrows, and comments.',
      bullets: ['Powered locally by PDF.js & pdf-lib', 'Highlight, draw, arrow, text & comment tools', 'Download annotated PDF with markups baked in'],
      illusKey: 'collaboration',
    },
    calendar: {
      eyebrow: 'Scheduling',
      cls: 'is-mint',
      title: 'Shared Workspace Calendar & Deadlines',
      desc: 'See task due dates and scheduled team meetings on one interactive pastel monthly schedule.',
      bullets: ['Task deadline & meeting indicators', 'Click any date to inspect or schedule', 'Synced directly with Dashboard cards'],
      illusKey: 'projects',
    },
  };

  function initLandingInteractions() {
    const ILL = window.OrdinaryIllustrations || {};

    // Inject custom cohesive SVG illustrations across landing page slots
    const mountSlot = (id, key) => {
      const el = $(id);
      if (el && ILL[key]) el.innerHTML = ILL[key];
    };
    mountSlot('ord-hero-illus', 'hero');
    mountSlot('ord-illus-comm', 'chat');
    mountSlot('ord-illus-create', 'creation');
    mountSlot('ord-illus-proj', 'projects');
    mountSlot('ord-illus-collab', 'collaboration');
    mountSlot('ord-step-illus-1', 'step1');
    mountSlot('ord-step-illus-2', 'step2');
    mountSlot('ord-step-illus-3', 'step3');

    const renderShowcase = (key) => {
      const item = SHOWCASE_DATA[key] || SHOWCASE_DATA.chat;
      state.showcaseActive = key;
      document.querySelectorAll('.ord-sc-tab').forEach((t) => {
        t.classList.toggle('is-active', t.dataset.scTab === key);
        t.setAttribute('aria-selected', String(t.dataset.scTab === key));
      });
      const stage = $('ord-showcase-stage');
      if (!stage) return;
      stage.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px">
          <span class="ord-story-eyebrow ${item.cls}">${esc(item.eyebrow)}</span>
          <h3 style="font-family:var(--ord-font-head);font-size:22px;font-weight:800;line-height:1.22">${esc(item.title)}</h3>
          <p style="font-size:14px;color:var(--ord-text-2);line-height:1.6">${esc(item.desc)}</p>
          <ul style="list-style:none;display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ord-text)">
            ${item.bullets.map((b) => `<li style="display:flex;align-items:center;gap:7px"><span style="color:#31B995;font-weight:700">✓</span><span>${esc(b)}</span></li>`).join('')}
          </ul>
          <div>
            <button type="button" class="btn btn-primary btn-sm" data-sc-try>Try ${esc(item.eyebrow)} in Workspace</button>
          </div>
        </div>
        <div class="ord-story-illus">${ILL[item.illusKey] || ''}</div>`;
      stage.querySelector('[data-sc-try]')?.addEventListener('click', () => {
        $('entry-create-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => $('create-name')?.focus(), 300);
      });
    };

    document.querySelectorAll('.ord-sc-tab').forEach((btn) => {
      btn.addEventListener('click', () => renderShowcase(btn.dataset.scTab));
    });
    window.__ordSelectShowcase = renderShowcase;
    renderShowcase('chat');
  }

  /* =========================================================================
     3. NIOND-INSPIRED WORKSPACE DASHBOARD (100% REAL WORKSPACE DATA)
     ========================================================================= */
  function renderDashboardAll() {
    const c = core();
    const ws = c?.getWorkspace?.();
    if (!ws) return;
    ensureOrdinaryData(ws);

    // Header greeting & live date
    if ($('ord-greeting-h')) $('ord-greeting-h').textContent = getGreeting();
    if ($('ord-today-date')) $('ord-today-date').textContent = formatPrettyDate();
    if ($('ord-mob-ws-name')) $('ord-mob-ws-name').textContent = ws.title || 'Ordinary';

    // Update participant profile in sidebar bottom & mobile topbar
    const me = c.getMe?.();
    if (me) {
      const init = (me.name || 'G').slice(0, 2).toUpperCase();
      if ($('ord-sb-av')) { $('ord-sb-av').textContent = init; $('ord-sb-av').style.background = me.color || '#8176D9'; }
      if ($('ord-sb-name')) $('ord-sb-name').textContent = me.name || 'Guest';
      if ($('ord-sb-role')) $('ord-sb-role').textContent = (me.role ? me.role[0].toUpperCase() + me.role.slice(1) : 'Host') + ' · Active Session';
      if ($('ord-mob-av')) { $('ord-mob-av').textContent = init; $('ord-mob-av').style.background = me.color || '#8176D9'; }
    }

    renderPastelSummaryCards(ws);
    renderMyTasksWidget(ws);
    renderProgressRingWidget(ws);
    renderWhiteboardThumbWidget(ws);
    renderTimelineWidget(ws);
    renderRecentDocsWidget(ws);
    renderCalendarWidget(ws, 'ord-cal-grid', 'ord-cal-month-lbl', 'ord-cal-agenda');
    renderDashboardChatWidget(ws);
    renderTeamActivityWidget(ws);

    renderFullCalendarModule(ws);
    renderSpreadsheetModule(ws);
    renderPresentationModule(ws);
  }

  /* ---------- 4 Colourful Pastel Summary Cards ---------- */
  function renderPastelSummaryCards(ws) {
    const projects = ws.projectsList || [];
    const activeProjects = projects.filter((p) => p.status !== 'Completed').length;
    const tasks = ws.tasks || [];
    const doneTasks = tasks.filter((t) => t.status === 'done').length;
    const pendingTasks = tasks.length - doneTasks;
    const pct = tasks.length ? Math.round((doneTasks / tasks.length) * 100) : 0;

    const chatCnt = (ws.chat?.messages || []).filter((m) => !m.deletedAt).length;
    const wbCnt = (ws.whiteboard?.objects || []).length;
    const pollCnt = (ws.polls || []).length;
    const activityTotal = chatCnt + wbCnt + tasks.length + pollCnt;

    const today = todayIso();
    const upcoming = (ws.scheduledMeetings || [])
      .filter((m) => (m.date || '') >= today)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
    const nextMeet = upcoming[0];

    // Card 1: Active Projects (Soft Lavender)
    if ($('ord-kpi-projects')) $('ord-kpi-projects').textContent = String(activeProjects);
    if ($('ord-kpi-projects-sub')) $('ord-kpi-projects-sub').textContent = `${projects.length} total · ${pct}% tasks done`;
    if ($('ord-kpi-projects-bar')) $('ord-kpi-projects-bar').style.width = `${pct}%`;

    // Card 2: My Tasks (Soft Sky Blue)
    if ($('ord-kpi-tasks')) $('ord-kpi-tasks').textContent = String(tasks.length);
    if ($('ord-kpi-tasks-sub')) $('ord-kpi-tasks-sub').textContent = `${doneTasks} completed · ${pendingTasks} pending`;

    // Card 3: Team Activity (Soft Mint)
    if ($('ord-kpi-activity')) $('ord-kpi-activity').textContent = String(activityTotal);
    if ($('ord-kpi-activity-sub')) $('ord-kpi-activity-sub').textContent = `${chatCnt} messages · ${wbCnt} board items`;

    // Card 4: Upcoming Meetings (Soft Pink)
    if ($('ord-kpi-meetings')) $('ord-kpi-meetings').textContent = nextMeet ? nextMeet.title : 'None scheduled';
    if ($('ord-kpi-meetings-sub')) {
      const partCnt = (core()?.getParticipants?.() || []).length;
      $('ord-kpi-meetings-sub').textContent = nextMeet
        ? `${nextMeet.date}${nextMeet.time ? ` · ${nextMeet.time}` : ''} · ${partCnt} member${partCnt === 1 ? '' : 's'}`
        : 'Click to schedule a team meeting';
    }
  }

  /* ---------- Widget 1: My Tasks (with Working Quick-Complete Toggle) ---------- */
  function renderMyTasksWidget(ws) {
    const list = $('ord-my-tasks-list');
    if (!list) return;
    const tasks = (ws.tasks || []).slice(0, 6);
    const projName = ws.projectsList?.[0]?.name || ws.project?.name || 'Workspace';

    if (!tasks.length) {
      list.innerHTML = `<div class="empty-state" style="padding:20px">${window.OrdinaryIllustrations?.empty || ''}<div>No tasks yet. Click <strong>+ New Task</strong> to create your first task.</div></div>`;
      return;
    }

    list.innerHTML = tasks.map((t) => {
      const isDone = t.status === 'done';
      const pr = t.priority || 'Medium';
      const prCls = pr === 'High' ? 'prio-High' : pr === 'Low' ? 'prio-Low' : 'prio-Medium';
      return `
        <div class="ord-task-row${isDone ? ' is-done' : ''}">
          <input type="checkbox" class="ord-task-chk" data-dash-tchk="${esc(t.id)}" ${isDone ? 'checked' : ''} aria-label="Mark ${esc(t.title)} complete" />
          <div class="ord-task-info">
            <strong>${esc(t.title)}</strong>
            <span>${esc(projName)}${t.assignee ? ` · ${esc(t.assignee)}` : ''}</span>
          </div>
          <span class="pill ${prCls}" style="font-size:10.5px">${esc(pr)}</span>
          <span class="ord-task-due hint" style="font-size:11.5px;white-space:nowrap">${esc(t.dueDate || (isDone ? 'Done' : t.status))}</span>
        </div>`;
    }).join('');

    list.querySelectorAll('[data-dash-tchk]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const c = core();
        if (!c?.canEdit?.()) { cb.checked = !cb.checked; return; }
        const t = (ws.tasks || []).find((x) => x.id === cb.dataset.dashTchk);
        if (!t) return;
        t.status = cb.checked ? 'done' : 'inprogress';
        c.Sync.send({ type: 'tasks:sync', tasks: ws.tasks, project: ws.project });
        c.scheduleAutosave();
        c.hydrateAllModules();
      });
    });
  }

  /* ---------- Widget 2: Project Progress Donut Chart ---------- */
  function renderProgressRingWidget(ws) {
    const tasks = ws.tasks || [];
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const inprog = tasks.filter((t) => t.status === 'inprogress' || t.status === 'review').length;
    const pending = Math.max(0, total - done - inprog);
    const pct = total ? Math.round((done / total) * 100) : 0;

    const R = 50;
    const C = 2 * Math.PI * R;
    const doneLen = total ? (done / total) * C : 0;
    const progLen = total ? (inprog / total) * C : 0;
    const pendLen = total ? (pending / total) * C : 0;

    if ($('ord-ring-pct')) $('ord-ring-pct').textContent = `${pct}%`;
    if ($('ord-ring-sub')) $('ord-ring-sub').textContent = `${done}/${total} done`;
    if ($('ord-leg-done')) $('ord-leg-done').textContent = String(done);
    if ($('ord-leg-prog')) $('ord-leg-prog').textContent = String(inprog);
    if ($('ord-leg-pend')) $('ord-leg-pend').textContent = String(pending);

    const setSeg = (id, len, off) => {
      const el = $(id);
      if (!el) return;
      el.setAttribute('stroke-dasharray', `${len} ${C}`);
      el.setAttribute('stroke-dashoffset', String(off));
    };
    setSeg('ord-seg-done', doneLen, 0);
    setSeg('ord-seg-prog', progLen, -doneLen);
    setSeg('ord-seg-pend', pendLen, -(doneLen + progLen));
  }

  /* ---------- Widget 7: Live Recent Whiteboards Thumbnail ---------- */
  function renderWhiteboardThumbWidget(ws) {
    const box = $('ord-wb-thumb');
    const meta = $('ord-wb-thumb-meta');
    if (!box) return;
    const objs = ws.whiteboard?.objects || [];
    const partCnt = (core()?.getParticipants?.() || []).length;

    if (meta) {
      meta.textContent = `${objs.length} item${objs.length === 1 ? '' : 's'} · ${partCnt} participant${partCnt === 1 ? '' : 's'} · ${new Date(ws.updatedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }

    if (!objs.length) {
      box.innerHTML = `<span class="hint" style="padding:10px;text-align:center">Blank infinite canvas · Click to start sketching</span>`;
      return;
    }

    // Compute live SVG bounding box from real whiteboard objects
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const shapes = [];
    for (const o of objs.slice(0, 60)) {
      if (o.type === 'path' && Array.isArray(o.points) && o.points.length) {
        o.points.forEach((p) => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
        const d = o.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join(' ');
        shapes.push(`<path d="${d}" fill="none" stroke="${esc(o.color || '#8176D9')}" stroke-width="4" stroke-linecap="round"/>`);
      } else {
        const x = Number(o.x) || 0, y = Number(o.y) || 0, w = Math.max(24, Number(o.w) || 120), h = Math.max(24, Number(o.h) || 80);
        minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + h);
        const fill = o.type === 'sticky' ? '#F7E8B1' : '#E7DDFB';
        shapes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${esc(o.color || '#8176D9')}" stroke-width="2.5"/>`);
      }
    }
    const pad = 40;
    const vbX = (Number.isFinite(minX) ? minX : 0) - pad;
    const vbY = (Number.isFinite(minY) ? minY : 0) - pad;
    const vbW = Math.max(260, (Number.isFinite(maxX) ? maxX - minX : 300) + pad * 2);
    const vbH = Math.max(160, (Number.isFinite(maxY) ? maxY - minY : 180) + pad * 2);
    box.innerHTML = `<svg viewBox="${vbX} ${vbY} ${vbW} ${vbH}" preserveAspectRatio="xMidYMid meet">${shapes.join('')}</svg>`;
  }

  /* ---------- Widget 6: Project Timeline ---------- */
  function renderTimelineWidget(ws) {
    const wrap = $('ord-tl-grid');
    const rangeLbl = $('ord-tl-range-lbl');
    const ownerSel = $('ord-tl-owner-filter');
    if (!wrap) return;

    const today = todayIso();
    const spanDays = state.tlMode === 'month' ? 28 : 7;
    const startIso = addDaysIso(today, state.tlOffsetDays - (state.tlMode === 'month' ? 5 : 2));
    const endIso = addDaysIso(startIso, spanDays - 1);

    if (rangeLbl) {
      const sD = new Date(startIso + 'T00:00:00');
      const eD = new Date(endIso + 'T00:00:00');
      rangeLbl.textContent = `${sD.toLocaleDateString([], { month: 'short', day: 'numeric' })} – ${eD.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
    }

    const totalTasks = (ws.tasks || []).length;
    const doneTasks = (ws.tasks || []).filter((t) => t.status === 'done').length;
    const overallPct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;

    const rows = [];
    for (const p of ws.projectsList || []) {
      rows.push({
        id: p.id, name: p.name, owner: p.owner || 'Host',
        start: p.startDate || today, end: p.endDate || addDaysIso(p.startDate || today, 5),
        status: p.status || 'In Progress', pct: p.status === 'Completed' ? 100 : overallPct,
      });
    }
    for (const t of (ws.tasks || []).slice(0, 5)) {
      const due = t.dueDate || addDaysIso(today, 3);
      rows.push({
        id: t.id, name: t.title, owner: t.assignee || 'Team',
        start: addDaysIso(due, -2), end: due,
        status: t.status === 'done' ? 'Completed' : t.status === 'review' ? 'Review' : t.priority === 'High' ? 'At Risk' : 'In Progress',
        pct: t.status === 'done' ? 100 : t.status === 'review' ? 80 : t.status === 'inprogress' ? 50 : 15,
      });
    }

    if (ownerSel) {
      const owners = Array.from(new Set(rows.map((r) => r.owner).filter(Boolean)));
      ownerSel.innerHTML = `<option value="">All Owners</option>` + owners.map((o) => `<option value="${esc(o)}"${o === state.tlOwnerFilter ? ' selected' : ''}>${esc(o)}</option>`).join('');
    }

    const filtered = state.tlOwnerFilter ? rows.filter((r) => r.owner === state.tlOwnerFilter) : rows;
    const ticks = 7;
    const step = spanDays / ticks;
    const axisLabels = [];
    for (let i = 0; i < ticks; i++) {
      const d = new Date(addDaysIso(startIso, Math.round(i * step)) + 'T00:00:00');
      axisLabels.push(d.toLocaleDateString([], { weekday: state.tlMode === 'week' ? 'short' : undefined, month: state.tlMode === 'month' ? 'short' : undefined, day: 'numeric' }));
    }

    const startMs = new Date(startIso + 'T00:00:00').getTime();
    const totalMs = spanDays * 86400000;
    const todayPct = ((new Date(today + 'T00:00:00').getTime() - startMs) / totalMs) * 100;
    const stClass = (st) => (/completed|done/i.test(st) ? 'st-done' : /risk/i.test(st) ? 'st-risk' : /review/i.test(st) ? 'st-review' : 'st-planned');

    wrap.innerHTML = `
      <div class="ord-tl-days">
        <span>Project / Task</span>
        <div class="ord-tl-axis" style="grid-template-columns:repeat(${ticks},1fr)">${axisLabels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>
      </div>
      ${filtered.map((r) => {
        const sMs = new Date(r.start + 'T00:00:00').getTime();
        const eMs = new Date(r.end + 'T00:00:00').getTime() + 86400000;
        const leftPct = Math.max(0, Math.min(90, ((sMs - startMs) / totalMs) * 100));
        const rightPct = Math.max(leftPct + 10, Math.min(100, ((eMs - startMs) / totalMs) * 100));
        return `
          <div class="ord-tl-row">
            <div class="ord-tl-label" data-tl-go="tasks" title="${esc(r.name)} (${esc(r.start)} → ${esc(r.end)})">
              <strong>${esc(r.name)}</strong>
              <span>${esc(r.owner)} · ${esc(r.status)}</span>
            </div>
            <div class="ord-tl-track">
              ${todayPct >= 0 && todayPct <= 100 ? `<div class="ord-tl-today" style="left:${todayPct.toFixed(1)}%"></div>` : ''}
              <div class="ord-tl-bar ${stClass(r.status)}" style="left:${leftPct.toFixed(1)}%;width:${Math.max(12, rightPct - leftPct).toFixed(1)}%" data-tl-go="tasks">
                <span>${esc(r.status)}</span>
                <span>${r.pct}%</span>
              </div>
            </div>
          </div>`;
      }).join('')}`;

    wrap.querySelectorAll('[data-tl-go]').forEach((el) => el.addEventListener('click', () => window.__osCollabUI?.switchModule?.(el.dataset.tlGo)));
  }

  /* ---------- Widget 5: Recent Documents ---------- */
  function renderRecentDocsWidget(ws) {
    const list = $('ord-recent-docs-list');
    if (!list) return;
    const partCnt = (core()?.getParticipants?.() || []).length;
    const updated = new Date(ws.updatedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const items = [
      { ic: 'DOC', cls: '', name: `${ws.title || 'Workspace'} — Document`, meta: `Rich Doc · ${partCnt} collaborator${partCnt === 1 ? '' : 's'} · ${updated}`, mod: 'document' },
      { ic: 'XLS', cls: 'is-sheet', name: ws.spreadsheet?.title || 'Workspace Sheet', meta: `${(ws.spreadsheet?.rows || []).length} rows · Formula Sheet`, mod: 'spreadsheets' },
      ...(ws.files || []).slice(0, 2).map((f) => ({
        ic: (f.name.split('.').pop() || 'FILE').toUpperCase().slice(0, 4),
        cls: /\.pdf$/i.test(f.name) ? 'is-pdf' : '',
        name: f.name,
        meta: `Shared by ${f.author || 'Guest'}`,
        mod: 'files',
      })),
    ];

    list.innerHTML = items.map((d) => `
      <div class="ord-doc-row">
        <div style="display:flex;align-items:center;gap:10px;min-width:0">
          <span class="ord-doc-ic ${d.cls}">${esc(d.ic)}</span>
          <div style="min-width:0">
            <strong style="display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(d.name)}</strong>
            <span class="hint" style="font-size:11.2px">${esc(d.meta)}</span>
          </div>
        </div>
        <button type="button" class="btn btn-secondary btn-xs" data-doc-go="${d.mod}">Open</button>
      </div>`).join('');

    list.querySelectorAll('[data-doc-go]').forEach((b) => b.addEventListener('click', () => window.__osCollabUI?.switchModule?.(b.dataset.docGo)));
  }

  /* ---------- Widget 3 & Full Module: Monthly Calendar ---------- */
  function renderCalendarWidget(ws, gridId, labelId, agendaId) {
    const grid = $(gridId);
    const lbl = $(labelId);
    const agenda = $(agendaId);
    if (!grid || !lbl) return;

    const first = new Date(state.calYear, state.calMonth, 1);
    lbl.textContent = first.toLocaleDateString([], { month: 'long', year: 'numeric' });
    const startOffset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
    const today = todayIso();

    const taskDates = new Set((ws.tasks || []).map((t) => t.dueDate).filter(Boolean));
    const meetDates = new Set((ws.scheduledMeetings || []).map((m) => m.date).filter(Boolean));

    const cells = [];
    for (let i = 0; i < startOffset; i++) cells.push(`<button type="button" class="ord-cal-day is-out" disabled></button>`);
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${state.calYear}-${String(state.calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasT = taskDates.has(iso);
      const hasM = meetDates.has(iso);
      cells.push(`
        <button type="button" class="ord-cal-day${iso === today ? ' is-today' : ''}${iso === state.selectedDateIso ? ' is-selected' : ''}" data-cal-iso="${iso}">
          <span>${d}</span>
          ${hasT || hasM ? `<span class="ord-cal-dots">${hasT ? '<span class="ord-cal-dot task"></span>' : ''}${hasM ? '<span class="ord-cal-dot meet"></span>' : ''}</span>` : ''}
        </button>`);
    }
    grid.innerHTML = cells.join('');

    grid.querySelectorAll('[data-cal-iso]').forEach((b) => {
      b.addEventListener('click', () => {
        state.selectedDateIso = b.dataset.calIso;
        renderCalendarWidget(ws, 'ord-cal-grid', 'ord-cal-month-lbl', 'ord-cal-agenda');
        renderFullCalendarModule(ws);
      });
    });

    if (agenda) {
      const dayTasks = (ws.tasks || []).filter((t) => t.dueDate === state.selectedDateIso);
      const dayMeets = (ws.scheduledMeetings || []).filter((m) => m.date === state.selectedDateIso);
      const rows = [
        ...dayMeets.map((m) => `<div style="display:flex;justify-content:space-between;padding:6px 9px;border-radius:8px;background:var(--ord-mint-soft);color:var(--ord-mint-ink)"><strong>${esc(m.title)}</strong><span>${esc(m.time || 'Meeting')}</span></div>`),
        ...dayTasks.map((t) => `<div style="display:flex;justify-content:space-between;padding:6px 9px;border-radius:8px;background:var(--ord-yellow-soft);color:var(--ord-yellow-ink)"><strong>${esc(t.title)}</strong><span>${esc(t.status)}</span></div>`),
      ].join('');

      agenda.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="font-size:12px">${esc(state.selectedDateIso)}</strong>
          <div style="display:flex;gap:4px">
            <button type="button" class="btn btn-secondary btn-xs" data-cal-add-task>+ Task</button>
            <button type="button" class="btn btn-secondary btn-xs" data-cal-add-meet>+ Meeting</button>
          </div>
        </div>
        ${rows || '<span class="hint">No tasks or meetings on this date.</span>'}`;

      agenda.querySelector('[data-cal-add-task]')?.addEventListener('click', () => {
        if ($('task-due-in')) $('task-due-in').value = state.selectedDateIso;
        $('btn-new-task')?.click();
      });
      agenda.querySelector('[data-cal-add-meet]')?.addEventListener('click', () => openMeetingModal(state.selectedDateIso));
    }
  }

  /* ---------- Widget 4: Integrated Dashboard Team Chat ---------- */
  function renderDashboardChatWidget(ws) {
    const sel = $('ord-dchat-channel');
    const list = $('ord-dchat-list');
    if (!sel || !list) return;

    window.__osTeamChat?.ensureChatData?.(ws);
    const convs = (ws.chat?.conversations || []).filter((cv) => cv.type !== 'dm' && !cv.archivedAt);
    if (convs.length && !convs.some((cv) => cv.conversationId === state.dashChatConvId)) {
      state.dashChatConvId = convs[0].conversationId;
    }

    sel.innerHTML = convs.map((cv) => `<option value="${esc(cv.conversationId)}"${cv.conversationId === state.dashChatConvId ? ' selected' : ''}>#${esc(cv.name)}</option>`).join('');

    const msgs = (ws.chat?.messages || [])
      .filter((m) => m.conversationId === state.dashChatConvId && !m.deletedAt && !m.replyToMessageId)
      .slice(-8);

    if (!msgs.length) {
      list.innerHTML = `<div class="empty-state" style="padding:16px 12px">No messages in this channel yet. Start a conversation below.</div>`;
    } else {
      list.innerHTML = msgs.map((m) => `
        <div class="ord-dchat-msg">
          <span class="ord-dchat-av" style="background:${esc(m.senderColor || '#8176D9')}">${esc((m.senderDisplayName || 'G').slice(0, 2).toUpperCase())}</span>
          <div style="flex:1;min-width:0">
            <div style="display:flex;justify-content:space-between;gap:6px;font-size:11.5px">
              <strong>${esc(m.senderDisplayName)}</strong>
              <span style="color:var(--ord-muted)">${new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <div style="margin-top:2px;color:var(--ord-text);word-break:break-word">${esc(m.content || (m.attachments?.length ? `Shared ${m.attachments.length} file(s)` : ''))}</div>
          </div>
        </div>`).join('');
      list.scrollTop = list.scrollHeight;
    }
  }

  function sendDashboardChatMessage() {
    const c = core();
    const ws = c?.getWorkspace?.();
    const me = c?.getMe?.();
    const inp = $('ord-dchat-input');
    if (!ws || !me || !inp || !c.canEdit()) return;
    const text = inp.value.trim();
    if (!text) return;

    window.__osTeamChat?.ensureChatData?.(ws);
    const msg = {
      messageId: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      workspaceId: ws.id,
      conversationId: state.dashChatConvId,
      senderId: me.id,
      senderDisplayName: me.name,
      senderColor: me.color,
      content: text,
      contentType: 'markdown',
      createdAt: Date.now(),
      editedAt: null,
      replyToMessageId: null,
      attachments: [],
      reactions: {},
      mentions: [],
      pinned: false,
      deletedAt: null,
      deliveryStatus: navigator.onLine ? 'sent' : 'failed',
    };
    ws.chat.messages.push(msg);
    c.Sync.send({ type: 'chat:msg', message: msg });
    c.scheduleAutosave();
    inp.value = '';
    renderDashboardChatWidget(ws);
    renderPastelSummaryCards(ws);
    renderTeamActivityWidget(ws);
    window.__osTeamChat?.onWorkspaceReady?.();
  }

  /* ---------- Widget 8: Team Activity & Active Members (NiOnd Right Rail) ---------- */
  function renderTeamActivityWidget(ws) {
    const actList = $('ord-activity-list');
    const memList = $('ord-members-list');
    const parts = core()?.getParticipants?.() || [];

    if (memList) {
      memList.innerHTML = parts.map((p) => `
        <div class="ord-member-row">
          <div style="display:flex;align-items:center;gap:8px;min-width:0">
            <span class="ord-dchat-av" style="border-radius:50%;background:${esc(p.color || '#8176D9')}">${esc((p.name || 'G').slice(0, 2).toUpperCase())}</span>
            <div style="min-width:0">
              <strong style="display:block;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</strong>
              <span class="hint" style="font-size:11px">${esc(p.role)}</span>
            </div>
          </div>
          <span class="pill pill-mint" style="font-size:10px">Online</span>
        </div>`).join('');
    }

    if (actList) {
      const events = [];
      (ws.chat?.messages || []).filter((m) => !m.deletedAt).slice(-3).reverse().forEach((m) => {
        events.push({ col: '#F5D5E5', txt: `<strong>${esc(m.senderDisplayName)}</strong> sent a message`, time: new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      });
      (ws.tasks || []).filter((t) => t.status === 'done').slice(-2).forEach((t) => {
        events.push({ col: '#31B995', txt: `Task completed: <strong>${esc(t.title)}</strong>`, time: 'Done' });
      });
      (ws.scheduledMeetings || []).slice(-2).forEach((m) => {
        events.push({ col: '#8176D9', txt: `Meeting scheduled: <strong>${esc(m.title)}</strong>`, time: m.date });
      });

      actList.innerHTML = events.length
        ? events.slice(0, 5).map((e) => `
            <div class="ord-act-row">
              <span class="ord-act-dot" style="background:${e.col}"></span>
              <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${e.txt}</span>
              <span style="font-size:10.5px;color:var(--ord-muted)">${esc(e.time)}</span>
            </div>`).join('')
        : '<div class="hint">Recent tasks, messages and meetings will appear here.</div>';
    }
  }

  /* =========================================================================
     4. FULL CALENDAR, SPREADSHEETS & PRESENTATIONS MODULES
     ========================================================================= */
  function renderFullCalendarModule(ws) {
    renderCalendarWidget(ws, 'ord-fullcal-grid', 'ord-fullcal-lbl', 'ord-fullcal-agenda');
  }

  function evaluateSheetFormula(raw, rows) {
    const str = String(raw ?? '').trim();
    if (!str.startsWith('=')) return str;
    try {
      const expr = str.slice(1).toUpperCase();
      const getVal = (colLetter, rowNum) => {
        const cIdx = colLetter.charCodeAt(0) - 65;
        const rIdx = parseInt(rowNum, 10) - 1;
        const v = rows[rIdx]?.[cIdx];
        const evaluated = String(v ?? '').startsWith('=') ? evaluateSheetFormula(v, rows) : v;
        return parseFloat(evaluated) || 0;
      };
      const sumMatch = expr.match(/^(SUM|AVG)\(([A-Z])(\d+):([A-Z])(\d+)\)$/);
      if (sumMatch) {
        const [, fn, c1, r1, c2, r2] = sumMatch;
        let sum = 0, cnt = 0;
        for (let r = parseInt(r1, 10); r <= parseInt(r2, 10); r++) {
          for (let c = c1.charCodeAt(0); c <= c2.charCodeAt(0); c++) {
            sum += getVal(String.fromCharCode(c), r);
            cnt++;
          }
        }
        return String(fn === 'AVG' && cnt ? +(sum / cnt).toFixed(2) : +sum.toFixed(2));
      }
      const opMatch = expr.match(/^([A-Z])(\d+)\s*([+\-*/])\s*([A-Z])(\d+)$/);
      if (opMatch) {
        const a = getVal(opMatch[1], opMatch[2]);
        const b = getVal(opMatch[4], opMatch[5]);
        const op = opMatch[3];
        const res = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : b ? a / b : 0;
        return String(+res.toFixed(2));
      }
      return str;
    } catch {
      return '#ERR';
    }
  }

  function renderSpreadsheetModule(ws) {
    const tbl = $('ord-sheet-table');
    if (!tbl || !ws.spreadsheet) return;
    const { cols, rows } = ws.spreadsheet;
    const head = `<tr><th style="width:40px">#</th>${cols.map((c, ci) => `<th>${String.fromCharCode(65 + ci)} · ${esc(c)}</th>`).join('')}</tr>`;
    const body = rows.map((row, ri) => `
      <tr>
        <th style="width:40px">${ri + 1}</th>
        ${cols.map((_, ci) => {
          const raw = row[ci] ?? '';
          const disp = evaluateSheetFormula(raw, rows);
          return `<td><input class="ord-sheet-cell" data-r="${ri}" data-c="${ci}" value="${esc(disp)}" data-raw="${esc(raw)}" /></td>`;
        }).join('')}
      </tr>`).join('');
    tbl.innerHTML = `<thead>${head}</thead><tbody>${body}</tbody>`;

    tbl.querySelectorAll('.ord-sheet-cell').forEach((inp) => {
      inp.addEventListener('focus', () => { inp.value = inp.dataset.raw || ''; });
      inp.addEventListener('blur', () => {
        if (!core()?.canEdit?.()) return;
        ws.spreadsheet.rows[Number(inp.dataset.r)][Number(inp.dataset.c)] = inp.value;
        core().Sync.send({ type: 'ord:sheet', spreadsheet: ws.spreadsheet });
        core().scheduleAutosave();
        renderSpreadsheetModule(ws);
      });
    });
  }

  function renderPresentationModule(ws) {
    const rail = $('ord-slides-rail');
    if (!rail || !ws.slides?.length) return;
    if (state.activeSlideIdx >= ws.slides.length) state.activeSlideIdx = ws.slides.length - 1;
    const cur = ws.slides[state.activeSlideIdx];

    rail.innerHTML = ws.slides.map((s, i) => `
      <button type="button" class="ord-slide-thumb${i === state.activeSlideIdx ? ' active' : ''}" data-sl-idx="${i}">
        <span style="font-size:10.5px;color:var(--ord-muted);font-weight:700">Slide ${i + 1}</span>
        <div style="font-size:13px;font-weight:700;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.title || 'Untitled')}</div>
      </button>`).join('');

    rail.querySelectorAll('[data-sl-idx]').forEach((b) => {
      b.addEventListener('click', () => { state.activeSlideIdx = Number(b.dataset.slIdx); renderPresentationModule(ws); });
    });

    if ($('ord-slide-title')) $('ord-slide-title').value = cur.title || '';
    if ($('ord-slide-sub')) $('ord-slide-sub').value = cur.subtitle || '';
    if ($('ord-slide-bullets')) $('ord-slide-bullets').value = cur.bullets || '';
  }

  function openProjectModal() {
    $('ord-prj-name').value = '';
    $('ord-prj-owner').value = core()?.getMe?.()?.name || '';
    $('ord-prj-start').value = todayIso();
    $('ord-prj-end').value = addDaysIso(todayIso(), 7);
    $('ord-prj-status').value = 'In Progress';
    $('modal-ord-project').classList.remove('hidden');
    $('ord-prj-name').focus();
  }

  function openMeetingModal(prefillDate = null) {
    $('ord-meet-title').value = '';
    $('ord-meet-date').value = prefillDate || state.selectedDateIso || todayIso();
    $('ord-meet-time').value = '14:00';
    $('modal-ord-meeting').classList.remove('hidden');
    $('ord-meet-title').focus();
  }

  /* =========================================================================
     5. BOOT & WIRING
     ========================================================================= */
  function initDashboard() {
    const c = core();
    if (!c) return;

    window.__osOrdinary = {
      ensureOrdinaryData,
      renderDashboardAll,
      handleIncomingSync: (msg) => {
        const ws = c.getWorkspace?.();
        if (!ws || !msg) return false;
        if (msg.type === 'ord:sync') {
          if (msg.projectsList) ws.projectsList = msg.projectsList;
          if (msg.scheduledMeetings) ws.scheduledMeetings = msg.scheduledMeetings;
          if (msg.approvals) ws.approvals = msg.approvals;
          c.scheduleAutosave();
          renderDashboardAll();
          return true;
        }
        if (msg.type === 'ord:sheet') {
          ws.spreadsheet = msg.spreadsheet;
          c.scheduleAutosave();
          renderSpreadsheetModule(ws);
          return true;
        }
        if (msg.type === 'ord:slides') {
          ws.slides = msg.slides;
          c.scheduleAutosave();
          renderPresentationModule(ws);
          return true;
        }
        return false;
      },
    };

    // Sidebar Collapsible Groups + Collapse Toggle + Tablet Drawer
    document.querySelectorAll('.ord-sb-group-head').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.closest('.ord-sb-group')?.classList.toggle('is-folded');
      });
    });

    $('ord-sb-collapse-btn')?.addEventListener('click', () => {
      $('ord-sidebar')?.classList.toggle('is-collapsed');
      setTimeout(() => window.dispatchEvent(new Event('resize')), 200);
    });

    const openTabletSb = () => {
      $('ord-sidebar')?.classList.add('is-tablet-open');
      $('ord-sb-backdrop')?.classList.remove('hidden');
    };
    const closeTabletSb = () => {
      $('ord-sidebar')?.classList.remove('is-tablet-open');
      $('ord-sb-backdrop')?.classList.add('hidden');
    };
    $('ord-tablet-menu-btn')?.addEventListener('click', openTabletSb);
    $('ord-sb-backdrop')?.addEventListener('click', closeTabletSb);
    document.querySelectorAll('.ord-sidebar [data-ws-nav]').forEach((b) => b.addEventListener('click', closeTabletSb));

    // Add New Dropdown
    $('ord-dash-add-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $('ord-add-popover')?.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#ord-add-popover') && !e.target.closest('#ord-dash-add-btn')) $('ord-add-popover')?.classList.add('hidden');
    });

    document.querySelectorAll('[data-ord-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('ord-add-popover')?.classList.add('hidden');
        const what = btn.dataset.ordAdd;
        if (what === 'project') openProjectModal();
        else if (what === 'task') { window.__osCollabUI?.switchModule?.('tasks'); $('btn-new-task')?.click(); }
        else if (what === 'document') window.__osCollabUI?.switchModule?.('document');
        else if (what === 'whiteboard') window.__osCollabUI?.switchModule?.('whiteboard');
        else if (what === 'note') window.__osCollabUI?.switchModule?.('meetings');
        else if (what === 'meeting') openMeetingModal();
        else if (what === 'poll') { window.__osCollabUI?.switchModule?.('polls'); $('btn-create-poll-toggle')?.click(); }
      });
    });

    // Dashboard Widget Actions
    $('ord-tl-prev')?.addEventListener('click', () => { state.tlOffsetDays -= (state.tlMode === 'month' ? 14 : 7); renderTimelineWidget(c.getWorkspace()); });
    $('ord-tl-next')?.addEventListener('click', () => { state.tlOffsetDays += (state.tlMode === 'month' ? 14 : 7); renderTimelineWidget(c.getWorkspace()); });
    $('ord-tl-mode')?.addEventListener('change', (e) => { state.tlMode = e.target.value; state.tlOffsetDays = 0; renderTimelineWidget(c.getWorkspace()); });
    $('ord-tl-owner-filter')?.addEventListener('change', (e) => { state.tlOwnerFilter = e.target.value; renderTimelineWidget(c.getWorkspace()); });

    const stepMonth = (delta) => {
      state.calMonth += delta;
      if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
      else if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
      const ws = c.getWorkspace();
      if (ws) {
        renderCalendarWidget(ws, 'ord-cal-grid', 'ord-cal-month-lbl', 'ord-cal-agenda');
        renderFullCalendarModule(ws);
      }
    };
    $('ord-cal-prev')?.addEventListener('click', () => stepMonth(-1));
    $('ord-cal-next')?.addEventListener('click', () => stepMonth(1));
    $('ord-fullcal-prev')?.addEventListener('click', () => stepMonth(-1));
    $('ord-fullcal-next')?.addEventListener('click', () => stepMonth(1));
    $('ord-fullcal-add-meet')?.addEventListener('click', () => openMeetingModal());

    $('ord-progress-click')?.addEventListener('click', () => window.__osCollabUI?.switchModule?.('tasks'));
    $('ord-wb-thumb')?.addEventListener('click', () => window.__osCollabUI?.switchModule?.('whiteboard'));
    $('ord-dchat-channel')?.addEventListener('change', (e) => { state.dashChatConvId = e.target.value; renderDashboardChatWidget(c.getWorkspace()); });
    $('ord-dchat-send')?.addEventListener('click', sendDashboardChatMessage);
    $('ord-dchat-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendDashboardChatMessage(); } });
    $('ord-dchat-expand')?.addEventListener('click', () => window.__osCollabUI?.switchModule?.('chat'));
    $('ord-help-btn')?.addEventListener('click', () => $('modal-ord-help')?.classList.remove('hidden'));
    $('ord-sb-help-btn')?.addEventListener('click', () => $('modal-ord-help')?.classList.remove('hidden'));
    $('ord-kpi-meet-card')?.addEventListener('click', () => openMeetingModal());
    $('ord-dash-new-task')?.addEventListener('click', () => $('btn-new-task')?.click());
    $('ord-invite-member-btn')?.addEventListener('click', () => $('btn-open-invite')?.click());

    // Save Project & Meeting Modals
    $('ord-prj-save-btn')?.addEventListener('click', () => {
      const ws = c.getWorkspace();
      if (!ws || !c.canEdit()) return;
      const name = ($('ord-prj-name').value || '').trim();
      if (!name) return c.showToast('Enter a project name.');
      ensureOrdinaryData(ws);
      ws.projectsList.push({
        id: 'prj_' + Date.now().toString(36),
        name,
        owner: ($('ord-prj-owner').value || '').trim() || c.getMe()?.name || 'Host',
        startDate: $('ord-prj-start').value || todayIso(),
        endDate: $('ord-prj-end').value || addDaysIso(todayIso(), 7),
        status: $('ord-prj-status').value || 'In Progress',
      });
      c.Sync.send({ type: 'ord:sync', projectsList: ws.projectsList, scheduledMeetings: ws.scheduledMeetings, approvals: ws.approvals });
      c.scheduleAutosave();
      $('modal-ord-project').classList.add('hidden');
      renderDashboardAll();
      c.showToast(`Added project "${name}".`);
    });

    $('ord-meet-save-btn')?.addEventListener('click', () => {
      const ws = c.getWorkspace();
      if (!ws || !c.canEdit()) return;
      const title = ($('ord-meet-title').value || '').trim();
      if (!title) return c.showToast('Enter a meeting title.');
      ensureOrdinaryData(ws);
      ws.scheduledMeetings.push({
        id: 'mt_' + Date.now().toString(36),
        title,
        date: $('ord-meet-date').value || todayIso(),
        time: $('ord-meet-time').value || '',
      });
      c.Sync.send({ type: 'ord:sync', projectsList: ws.projectsList, scheduledMeetings: ws.scheduledMeetings, approvals: ws.approvals });
      c.scheduleAutosave();
      $('modal-ord-meeting').classList.add('hidden');
      renderDashboardAll();
      c.showToast(`Scheduled "${title}".`);
    });

    // Spreadsheets & Presentations
    $('ord-sheet-add-row')?.addEventListener('click', () => {
      const ws = c.getWorkspace();
      if (!ws || !c.canEdit()) return;
      ws.spreadsheet.rows.push(ws.spreadsheet.cols.map(() => ''));
      c.Sync.send({ type: 'ord:sheet', spreadsheet: ws.spreadsheet });
      c.scheduleAutosave();
      renderSpreadsheetModule(ws);
    });
    $('ord-sheet-add-col')?.addEventListener('click', () => {
      const ws = c.getWorkspace();
      if (!ws || !c.canEdit()) return;
      const title = prompt('New column name:', `Col ${ws.spreadsheet.cols.length + 1}`);
      if (!title) return;
      ws.spreadsheet.cols.push(title.trim());
      ws.spreadsheet.rows.forEach((r) => r.push(''));
      c.Sync.send({ type: 'ord:sheet', spreadsheet: ws.spreadsheet });
      c.scheduleAutosave();
      renderSpreadsheetModule(ws);
    });
    $('ord-sheet-export-csv')?.addEventListener('click', () => {
      const ws = c.getWorkspace();
      if (!ws?.spreadsheet) return;
      const { cols, rows } = ws.spreadsheet;
      const escCsv = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
      const lines = [cols.map(escCsv).join(','), ...rows.map((r) => r.map((v) => escCsv(evaluateSheetFormula(v, rows))).join(','))];
      const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const u = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = u; a.download = 'ordinary-spreadsheet.csv'; a.click();
      setTimeout(() => URL.revokeObjectURL(u), 3000);
    });

    const syncSlideEdit = () => {
      const ws = c.getWorkspace();
      if (!ws || !c.canEdit() || !ws.slides?.[state.activeSlideIdx]) return;
      const cur = ws.slides[state.activeSlideIdx];
      cur.title = $('ord-slide-title').value;
      cur.subtitle = $('ord-slide-sub').value;
      cur.bullets = $('ord-slide-bullets').value;
      c.Sync.send({ type: 'ord:slides', slides: ws.slides });
      c.scheduleAutosave();
      renderPresentationModule(ws);
    };
    ['ord-slide-title', 'ord-slide-sub', 'ord-slide-bullets'].forEach((id) => $(id)?.addEventListener('change', syncSlideEdit));
    $('ord-slide-add')?.addEventListener('click', () => {
      const ws = c.getWorkspace();
      if (!ws || !c.canEdit()) return;
      ws.slides.push({ id: 'sl_' + Date.now().toString(36), title: `Slide ${ws.slides.length + 1}`, subtitle: '', bullets: '' });
      state.activeSlideIdx = ws.slides.length - 1;
      c.Sync.send({ type: 'ord:slides', slides: ws.slides });
      c.scheduleAutosave();
      renderPresentationModule(ws);
    });
    $('ord-slide-del')?.addEventListener('click', () => {
      const ws = c.getWorkspace();
      if (!ws || !c.canEdit() || ws.slides.length <= 1) return;
      ws.slides.splice(state.activeSlideIdx, 1);
      state.activeSlideIdx = Math.max(0, state.activeSlideIdx - 1);
      c.Sync.send({ type: 'ord:slides', slides: ws.slides });
      c.scheduleAutosave();
      renderPresentationModule(ws);
    });
    $('ord-slide-present')?.addEventListener('click', () => {
      $('ord-slide-stage')?.requestFullscreen?.().catch(() => {});
    });

    if (c.getWorkspace?.()) renderDashboardAll();
  }

  document.addEventListener('DOMContentLoaded', initLandingInteractions);
  if (window.__osCollabCore) initDashboard();
  else window.addEventListener('opensign:collab-ready', initDashboard, { once: true });
})();

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const WIDGET_PREFS_KEY = 'ordinary:dashboardWidgetsV1';

  const DEFAULT_EXTRA_WIDGETS = {
    recentDocs: true,
    myTasks: true,
    upcomingMeetings: true,
    recentWhiteboards: false,
    announcements: false,
    pendingApprovals: false,
    teamActivity: false,
  };

  const state = {
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    selectedDateIso: new Date().toISOString().slice(0, 10),
    tlMode: 'week', // 'week' | 'month'
    tlOffsetDays: 0,
    tlOwnerFilter: '',
    dashChatConvId: 'ch_general',
    activeSlideIdx: 0,
    extraWidgets: loadWidgetPrefs(),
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

  function loadWidgetPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(WIDGET_PREFS_KEY) || 'null');
      return saved ? { ...DEFAULT_EXTRA_WIDGETS, ...saved } : { ...DEFAULT_EXTRA_WIDGETS };
    } catch {
      return { ...DEFAULT_EXTRA_WIDGETS };
    }
  }

  function saveWidgetPrefs() {
    try { localStorage.setItem(WIDGET_PREFS_KEY, JSON.stringify(state.extraWidgets)); } catch {}
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function addDaysIso(baseIso, delta) {
    const d = new Date(baseIso + 'T00:00:00');
    d.setDate(d.getDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  /* =========================================================================
     1. EXTENDED WORKSPACE DATA MODEL (Projects, Schedule, Spreadsheets, Slides)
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

    if (!Array.isArray(ws.scheduledMeetings)) {
      ws.scheduledMeetings = [];
    }

    if (!Array.isArray(ws.approvals)) {
      ws.approvals = [];
    }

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
     2. LANDING PAGE DROPDOWNS & INTERACTIVE 8-MODULE SHOWCASE
     ========================================================================= */
  const SHOWCASE_DATA = {
    chat: {
      eyebrow: 'Communication',
      title: 'Team Chat built directly into your workspace',
      desc: 'Channels, direct messages, threads, emoji reactions, @mentions, and peer-to-peer file sharing without switching tabs.',
      bullets: ['Public, private & announcement channels', 'Threaded replies & pinned updates', 'Real-time presence & unread counts'],
      preview: `
        <div style="background:#fff;border:1px solid var(--ord-border);border-radius:14px;padding:14px;display:grid;grid-template-columns:130px 1fr;gap:12px">
          <div style="border-right:1px solid var(--ord-border);padding-right:10px;display:flex;flex-direction:column;gap:5px;font-size:11.5px">
            <div style="font-size:10px;font-weight:700;color:var(--ord-muted);text-transform:uppercase">Channels</div>
            <div style="padding:4px 8px;border-radius:7px;background:var(--ord-accent-soft);color:var(--ord-accent-hover);font-weight:600"># general</div>
            <div style="padding:4px 8px;color:var(--ord-text-2)"># announcements</div>
            <div style="padding:4px 8px;color:var(--ord-text-2)"># design-review</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;font-size:12px">
            <div style="padding:8px 10px;border-radius:10px;background:var(--ord-bg-2)"><strong>Priya</strong> <span style="color:var(--ord-muted);font-size:10.5px">10:14 AM</span><div>Uploaded the Q4 brief to Documents. Ready for review @Alex</div></div>
            <div style="padding:8px 10px;border-radius:10px;background:var(--ord-bg-2)"><strong>Alex</strong> <span style="color:var(--ord-muted);font-size:10.5px">10:16 AM</span><div>Added milestones to Project Timeline — let's vote on launch date in Polls.</div><span class="pill pill-lavender" style="margin-top:4px;font-size:10px">👍 3 · 2 replies</span></div>
          </div>
        </div>`,
    },
    whiteboard: {
      eyebrow: 'Visual Ideation',
      title: 'Infinite Whiteboard for live brainstorming',
      desc: 'Sketch flows, drop sticky notes, draw connectors, and watch teammates move across an infinite dotted canvas.',
      bullets: ['Pen, highlighter, shapes, arrows & sticky notes', 'Two-finger touch pan & pinch zoom', 'Export crisp PNG, JPG, or SVG'],
      preview: `
        <div style="background-color:#fff;background-image:radial-gradient(#D9D7E8 1.2px,transparent 1.2px);background-size:16px 16px;border:1px solid var(--ord-border);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;gap:10px;align-items:center">
            <div style="flex:1;padding:12px;border-radius:10px;background:#FEF08A;font-size:12px;font-weight:600">User Research Insights</div>
            <span style="font-weight:700;color:var(--ord-accent)">→</span>
            <div style="flex:1;padding:12px;border-radius:10px;background:#EAE8FA;border:1.5px solid var(--ord-accent);font-size:12px;font-weight:600">Wireframe Sprint</div>
            <span style="font-weight:700;color:#31B995">→</span>
            <div style="flex:1;padding:12px;border-radius:10px;background:#EAF7F3;font-size:12px;font-weight:600">Ship v1.0</div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="pill pill-lavender">Maya · Drawing</span>
            <span class="pill pill-mint">100% · Infinite Canvas</span>
          </div>
        </div>`,
    },
    documents: {
      eyebrow: 'Creation',
      title: 'Collaborative Documents with live comments',
      desc: 'Draft specs, proposals, and briefs together with rich formatting, tables, comments, and one-click PDF & DOC export.',
      bullets: ['Headings, lists, tables, links & images', 'Sidebar comment threads', 'Local autosave & PDF/DOC export'],
      preview: `
        <div style="background:#fff;border:1px solid var(--ord-border);border-radius:14px;padding:16px;display:grid;grid-template-columns:1.3fr 0.8fr;gap:12px">
          <div style="display:flex;flex-direction:column;gap:6px">
            <strong style="font-size:14px">Product Launch Brief</strong>
            <div style="height:6px;border-radius:4px;background:var(--ord-border);width:92%"></div>
            <div style="height:6px;border-radius:4px;background:var(--ord-accent-soft);width:78%"></div>
            <div style="height:6px;border-radius:4px;background:var(--ord-border);width:84%"></div>
          </div>
          <div style="border-left:1px solid var(--ord-border);padding-left:10px;font-size:11px;display:flex;flex-direction:column;gap:6px">
            <strong>Comments</strong>
            <div style="padding:6px;border-radius:8px;background:var(--ord-bg-2)">Clarify timeline in section 2.</div>
          </div>
        </div>`,
    },
    projects: {
      eyebrow: 'Organisation',
      title: 'Projects, Kanban Boards & Gantt Timeline',
      desc: 'Track milestones, priorities, assignees, and deadlines in both Kanban columns and an interactive timeline view.',
      bullets: ['Drag-and-drop Kanban stages', 'Project timeline with status bars', 'Circular completion progress chart'],
      preview: `
        <div style="background:#fff;border:1px solid var(--ord-border);border-radius:14px;padding:14px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:11px">
          <div style="padding:8px;border-radius:10px;background:var(--ord-bg-2)"><strong>Backlog</strong><div style="margin-top:6px;padding:7px;border-radius:8px;background:#fff;border:1px solid var(--ord-border)">Audit mobile UI</div></div>
          <div style="padding:8px;border-radius:10px;background:var(--ord-bg-2)"><strong>In Progress</strong><div style="margin-top:6px;padding:7px;border-radius:8px;background:#fff;border:1px solid var(--ord-accent)">Launch Ordinary</div></div>
          <div style="padding:8px;border-radius:10px;background:var(--ord-bg-2)"><strong>Done</strong><div style="margin-top:6px;padding:7px;border-radius:8px;background:#EAF7F3">Setup Team Chat</div></div>
        </div>`,
    },
    notes: {
      eyebrow: 'Alignment',
      title: 'Notes & Meeting Minutes with action checklists',
      desc: 'Keep every meeting agenda, key decision, and owner action item organized and exportable as clean Markdown.',
      bullets: ['Structured agenda, notes & decisions', 'Checkable action item list', 'Instant Markdown export'],
      preview: `
        <div style="background:#fff;border:1px solid var(--ord-border);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:8px;font-size:12px">
          <strong>Weekly Sync Minutes</strong>
          <div style="color:var(--ord-text-2)">Decision: Ship Ordinary unified dashboard this sprint.</div>
          <div style="display:flex;gap:8px;align-items:center"><span style="color:#31B995;font-weight:700">✓</span><span>Confirm brand wordmark &amp; favicon</span></div>
          <div style="display:flex;gap:8px;align-items:center"><span style="color:var(--ord-accent);font-weight:700">○</span><span>Share room link with reviewers</span></div>
        </div>`,
    },
    polls: {
      eyebrow: 'Decisions',
      title: 'Anonymous Polls & Priority Voting',
      desc: 'Resolve team decisions quickly with single-choice or ranking polls and live percentage bars.',
      bullets: ['Single-vote & priority ranking modes', 'Anonymous per-session voting', 'Live synced result bars'],
      preview: `
        <div style="background:#fff;border:1px solid var(--ord-border);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:8px;font-size:12px">
          <strong>Which feature should ship next?</strong>
          <div style="padding:7px 10px;border-radius:8px;background:var(--ord-accent-soft);display:flex;justify-content:space-between;font-weight:600"><span>Calendar &amp; Timeline</span><span>68%</span></div>
          <div style="padding:7px 10px;border-radius:8px;background:var(--ord-bg-2);display:flex;justify-content:space-between"><span>Presentation Slides</span><span>32%</span></div>
        </div>`,
    },
    pdf: {
      eyebrow: 'Document Review',
      title: 'Client-Side PDF Annotation & Export',
      desc: 'Review contracts and decks directly in your browser with highlights, freehand markups, arrows, and comments.',
      bullets: ['Powered by PDF.js & pdf-lib locally', 'Highlight, draw, arrow, text & comment tools', 'Download annotated PDF with markups baked in'],
      preview: `
        <div style="background:#fff;border:1px solid var(--ord-border);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;font-size:11.5px"><strong>Master_Agreement.pdf</strong><span class="pill pill-mint">Local Browser PDF</span></div>
          <div style="height:6px;border-radius:3px;background:var(--ord-border);width:85%"></div>
          <div style="height:12px;border-radius:4px;background:#FEF08A;width:90%"></div>
          <div style="height:6px;border-radius:3px;background:var(--ord-border);width:68%"></div>
        </div>`,
    },
    calendar: {
      eyebrow: 'Scheduling',
      title: 'Shared Workspace Calendar & Deadlines',
      desc: 'See task due dates and scheduled team meetings on one interactive monthly schedule.',
      bullets: ['Task deadline & meeting dot indicators', 'Click any date to schedule or inspect', 'Synced directly with Dashboard & Spotlight'],
      preview: `
        <div style="background:#fff;border:1px solid var(--ord-border);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px;font-size:11.5px">
          <div style="display:flex;justify-content:space-between"><strong>December 2026</strong><span class="pill pill-lavender">2 upcoming</span></div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;color:var(--ord-text-2)">
            <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>
            <span>1</span><span>2</span><span style="background:var(--ord-accent);color:#fff;border-radius:6px;font-weight:700">3</span><span>4</span><span style="background:var(--ord-mint-soft);border-radius:6px;font-weight:700">5</span><span>6</span><span>7</span>
          </div>
        </div>`,
    },
  };

  function initLandingInteractions() {
    // Accessible Dropdowns on Desktop Header
    const drops = document.querySelectorAll('.ord-drop');
    const closeDrops = () => drops.forEach((d) => {
      d.classList.remove('is-open');
      d.querySelector('.ord-drop-btn')?.setAttribute('aria-expanded', 'false');
    });

    drops.forEach((drop) => {
      const btn = drop.querySelector('.ord-drop-btn');
      btn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !drop.classList.contains('is-open');
        closeDrops();
        if (willOpen) {
          drop.classList.add('is-open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });

    document.addEventListener('click', closeDrops);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrops(); });

    // Interactive Product Showcase Tabs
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
          <span class="ord-story-eyebrow">${esc(item.eyebrow)}</span>
          <h3 style="font-family:var(--ord-font-head);font-size:22px;font-weight:700;line-height:1.22">${esc(item.title)}</h3>
          <p style="font-size:14px;color:var(--ord-text-2);line-height:1.6">${esc(item.desc)}</p>
          <ul style="list-style:none;display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ord-text)">
            ${item.bullets.map((b) => `<li style="display:flex;align-items:center;gap:7px"><span style="color:#31B995;font-weight:700">✓</span><span>${esc(b)}</span></li>`).join('')}
          </ul>
          <div>
            <button type="button" class="btn btn-primary btn-sm" data-sc-try>Try ${esc(item.eyebrow)} in Workspace</button>
          </div>
        </div>
        <div>${item.preview}</div>`;
      stage.querySelector('[data-sc-try]')?.addEventListener('click', () => {
        $('entry-create-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => $('create-name')?.focus(), 300);
      });
    };

    document.querySelectorAll('.ord-sc-tab').forEach((btn) => {
      btn.addEventListener('click', () => renderShowcase(btn.dataset.scTab));
    });
    renderShowcase('chat');
  }

  /* =========================================================================
     3. TRACKPRO-INSPIRED WORKSPACE DASHBOARD RENDERING (REAL DATA ONLY)
     ========================================================================= */
  function renderDashboardAll() {
    const c = core();
    const ws = c?.getWorkspace?.();
    if (!ws) return;
    ensureOrdinaryData(ws);

    renderSummaryMetrics(ws);
    renderSpotlightWidget(ws);
    renderTimelineWidget(ws);
    renderCalendarWidget(ws, 'ord-cal-grid', 'ord-cal-month-lbl', 'ord-cal-agenda');
    renderProgressRingWidget(ws);
    renderDashboardChatWidget(ws);
    renderExtraWidgets(ws);
    renderFullCalendarModule(ws);
    renderSpreadsheetModule(ws);
    renderPresentationModule(ws);

    // Update top participant avatar pill
    const me = c.getMe?.();
    if (me) {
      const av = $('ord-me-av');
      const nm = $('ord-me-name');
      if (av) {
        av.textContent = (me.name || 'G').slice(0, 2).toUpperCase();
        av.style.background = me.color || '#8176D9';
      }
      if (nm) nm.textContent = me.name || 'Guest';
    }
  }

  function renderSummaryMetrics(ws) {
    const activeProjects = (ws.projectsList || []).filter((p) => p.status !== 'Completed').length;
    const pendingTasks = (ws.tasks || []).filter((t) => t.status !== 'done').length;
    const today = todayIso();
    const upcomingMeetings = (ws.scheduledMeetings || []).filter((m) => (m.date || '') >= today).length;
    const teamActivity =
      (ws.chat?.messages || []).filter((m) => !m.deletedAt).length +
      (ws.whiteboard?.objects || []).length +
      (ws.tasks || []).length +
      (ws.polls || []).length;

    if ($('ord-kpi-projects')) $('ord-kpi-projects').textContent = String(activeProjects);
    if ($('ord-kpi-tasks')) $('ord-kpi-tasks').textContent = String(pendingTasks);
    if ($('ord-kpi-meetings')) $('ord-kpi-meetings').textContent = String(upcomingMeetings);
    if ($('ord-kpi-activity')) $('ord-kpi-activity').textContent = String(teamActivity);
  }

  function renderSpotlightWidget(ws) {
    const slot = $('ord-spot-content');
    if (!slot) return;
    const today = todayIso();
    const nextMeet = (ws.scheduledMeetings || [])
      .filter((m) => (m.date || '') >= today)
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0];
    const nextTask = (ws.tasks || []).find((t) => t.status !== 'done');
    const pinnedMsg = (ws.chat?.messages || []).filter((m) => m.pinned && !m.deletedAt).slice(-1)[0];

    if (nextMeet) {
      slot.innerHTML = `
        <div class="ord-spot-card">
          <span style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.8">Upcoming Meeting</span>
          <strong>${esc(nextMeet.title)}</strong>
          <span>${esc(nextMeet.date)}${nextMeet.time ? ` · ${esc(nextMeet.time)}` : ''}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="ord-spot-btn" data-spot-go="meetings">Open Meeting Notes</button>
          <button type="button" class="ord-spot-btn ghost" data-spot-go="calendar">Calendar</button>
        </div>`;
    } else if (pinnedMsg) {
      slot.innerHTML = `
        <div class="ord-spot-card">
          <span style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.8">Pinned Announcement</span>
          <strong>${esc(pinnedMsg.senderDisplayName)}</strong>
          <span>${esc((pinnedMsg.content || '').slice(0, 90))}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="ord-spot-btn" data-spot-go="chat">Open Team Chat</button>
          <button type="button" class="ord-spot-btn ghost" id="ord-spot-sched-btn">+ Schedule Meeting</button>
        </div>`;
    } else if (nextTask) {
      slot.innerHTML = `
        <div class="ord-spot-card">
          <span style="font-size:10.5px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.8">Priority Focus</span>
          <strong>${esc(nextTask.title)}</strong>
          <span>${esc(nextTask.priority || 'Medium')} priority${nextTask.dueDate ? ` · Due ${esc(nextTask.dueDate)}` : ''}</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="ord-spot-btn" data-spot-go="tasks">Open Tasks</button>
          <button type="button" class="ord-spot-btn ghost" id="ord-spot-sched-btn">+ Schedule Meeting</button>
        </div>`;
    } else {
      slot.innerHTML = `
        <div class="ord-spot-card">
          <strong>All caught up</strong>
          <span>No pending tasks or upcoming meetings scheduled yet.</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="ord-spot-btn" id="ord-spot-sched-btn">+ Schedule Meeting</button>
          <button type="button" class="ord-spot-btn ghost" data-spot-go="whiteboard">Open Whiteboard</button>
        </div>`;
    }

    slot.querySelectorAll('[data-spot-go]').forEach((b) => {
      b.addEventListener('click', () => window.__osCollabUI?.switchModule?.(b.dataset.spotGo));
    });
    slot.querySelector('#ord-spot-sched-btn')?.addEventListener('click', () => openMeetingModal());
  }

  /* ---------- WIDGET 2: Project Timeline (Gantt) ---------- */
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

    // Build rows from real projects + tasks with due dates
    const rows = [];
    const totalTasks = (ws.tasks || []).length;
    const doneTasks = (ws.tasks || []).filter((t) => t.status === 'done').length;
    const overallPct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;

    for (const p of ws.projectsList || []) {
      rows.push({
        id: p.id,
        name: p.name,
        owner: p.owner || 'Unassigned',
        start: p.startDate || today,
        end: p.endDate || addDaysIso(p.startDate || today, 5),
        status: p.status || 'In Progress',
        pct: p.status === 'Completed' ? 100 : overallPct,
        targetMod: 'tasks',
      });
    }
    for (const t of (ws.tasks || []).slice(0, 6)) {
      const due = t.dueDate || addDaysIso(today, 3);
      rows.push({
        id: t.id,
        name: t.title,
        owner: t.assignee || 'Team',
        start: addDaysIso(due, -2),
        end: due,
        status: t.status === 'done' ? 'Completed' : t.status === 'review' ? 'Review' : t.priority === 'High' ? 'At Risk' : 'In Progress',
        pct: t.status === 'done' ? 100 : t.status === 'review' ? 80 : t.status === 'inprogress' ? 50 : 15,
        targetMod: 'tasks',
      });
    }

    // Populate owner filter
    if (ownerSel) {
      const owners = Array.from(new Set(rows.map((r) => r.owner).filter(Boolean)));
      const curVal = state.tlOwnerFilter;
      ownerSel.innerHTML = `<option value="">All Owners</option>` + owners.map((o) => `<option value="${esc(o)}"${o === curVal ? ' selected' : ''}>${esc(o)}</option>`).join('');
    }

    const filtered = state.tlOwnerFilter ? rows.filter((r) => r.owner === state.tlOwnerFilter) : rows;
    const ticks = state.tlMode === 'month' ? 7 : 7;
    const step = spanDays / ticks;
    const axisLabels = [];
    for (let i = 0; i < ticks; i++) {
      const d = new Date(addDaysIso(startIso, Math.round(i * step)) + 'T00:00:00');
      axisLabels.push(d.toLocaleDateString([], { weekday: state.tlMode === 'week' ? 'short' : undefined, month: state.tlMode === 'month' ? 'short' : undefined, day: 'numeric' }));
    }

    const startMs = new Date(startIso + 'T00:00:00').getTime();
    const totalMs = spanDays * 86400000;
    const todayPct = ((new Date(today + 'T00:00:00').getTime() - startMs) / totalMs) * 100;

    const statusClass = (st) => {
      if (/completed|done/i.test(st)) return 'st-done';
      if (/risk/i.test(st)) return 'st-risk';
      if (/review/i.test(st)) return 'st-review';
      return 'st-planned';
    };

    wrap.innerHTML = `
      <div class="ord-tl-days">
        <span>Project / Task</span>
        <div class="ord-tl-axis" style="grid-template-columns:repeat(${ticks},1fr)">${axisLabels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>
      </div>
      ${filtered.length ? filtered.map((r) => {
        const sMs = new Date(r.start + 'T00:00:00').getTime();
        const eMs = new Date(r.end + 'T00:00:00').getTime() + 86400000;
        const leftPct = Math.max(0, Math.min(92, ((sMs - startMs) / totalMs) * 100));
        const rightPct = Math.max(leftPct + 8, Math.min(100, ((eMs - startMs) / totalMs) * 100));
        const widthPct = Math.max(10, rightPct - leftPct);
        return `
          <div class="ord-tl-row">
            <div class="ord-tl-label" data-tl-open="${r.targetMod}" title="${esc(r.name)} (${esc(r.start)} → ${esc(r.end)})">
              <strong>${esc(r.name)}</strong>
              <span>${esc(r.owner)} · ${esc(r.status)}</span>
            </div>
            <div class="ord-tl-track">
              ${todayPct >= 0 && todayPct <= 100 ? `<div class="ord-tl-today" style="left:${todayPct.toFixed(1)}%" title="Today"></div>` : ''}
              <div class="ord-tl-bar ${statusClass(r.status)}" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%" data-tl-open="${r.targetMod}" title="${esc(r.name)} · ${r.pct}% (${esc(r.start)} to ${esc(r.end)})">
                <span>${esc(r.status)}</span>
                <span>${r.pct}%</span>
              </div>
            </div>
          </div>`;
      }).join('') : '<div class="empty-state">No projects or dated tasks yet. Click "+ Project" or "+ Add New" to add one.</div>'}`;

    wrap.querySelectorAll('[data-tl-open]').forEach((el) => {
      el.addEventListener('click', () => window.__osCollabUI?.switchModule?.(el.dataset.tlOpen));
    });
  }

  /* ---------- WIDGET 3 & FULL MODULE: Monthly Task Schedule Calendar ---------- */
  function renderCalendarWidget(ws, gridId, labelId, agendaId) {
    const grid = $(gridId);
    const lbl = $(labelId);
    const agenda = $(agendaId);
    if (!grid || !lbl) return;

    const first = new Date(state.calYear, state.calMonth, 1);
    lbl.textContent = first.toLocaleDateString([], { month: 'long', year: 'numeric' });

    const startOffset = (first.getDay() + 6) % 7; // Mon = 0
    const daysInMonth = new Date(state.calYear, state.calMonth + 1, 0).getDate();
    const today = todayIso();

    const taskDates = new Set((ws.tasks || []).map((t) => t.dueDate).filter(Boolean));
    const meetDates = new Set((ws.scheduledMeetings || []).map((m) => m.date).filter(Boolean));

    const cells = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push(`<button type="button" class="ord-cal-day is-out" disabled></button>`);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${state.calYear}-${String(state.calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasTask = taskDates.has(iso);
      const hasMeet = meetDates.has(iso);
      const cls = `ord-cal-day${iso === today ? ' is-today' : ''}${iso === state.selectedDateIso ? ' is-selected' : ''}`;
      cells.push(`
        <button type="button" class="${cls}" data-cal-iso="${iso}" aria-label="${iso}">
          <span>${d}</span>
          ${hasTask || hasMeet ? `<span class="ord-cal-dots">${hasTask ? '<span class="ord-cal-dot task"></span>' : ''}${hasMeet ? '<span class="ord-cal-dot meet"></span>' : ''}</span>` : ''}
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
      const itemsHtml = [
        ...dayMeets.map((m) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border-radius:8px;background:var(--ord-mint-soft);color:var(--ord-mint-ink)"><strong>${esc(m.title)}</strong><span>${esc(m.time || 'Meeting')}</span></div>`),
        ...dayTasks.map((t) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 8px;border-radius:8px;background:var(--ord-warn-soft);color:var(--ord-warn-ink)"><strong>${esc(t.title)}</strong><span>${esc(t.status)}</span></div>`),
      ].join('');

      agenda.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="font-size:12px">${esc(state.selectedDateIso)}</strong>
          <div style="display:flex;gap:4px">
            <button type="button" class="btn btn-secondary btn-xs" data-cal-add-task>+ Task</button>
            <button type="button" class="btn btn-secondary btn-xs" data-cal-add-meet>+ Meeting</button>
          </div>
        </div>
        ${itemsHtml || '<span class="hint">No tasks or meetings on this date.</span>'}`;

      agenda.querySelector('[data-cal-add-task]')?.addEventListener('click', () => {
        if ($('task-due-in')) $('task-due-in').value = state.selectedDateIso;
        $('btn-new-task')?.click();
      });
      agenda.querySelector('[data-cal-add-meet]')?.addEventListener('click', () => openMeetingModal(state.selectedDateIso));
    }
  }

  /* ---------- WIDGET 4: Circular Project Progress Chart ---------- */
  function renderProgressRingWidget(ws) {
    const tasks = ws.tasks || [];
    const total = tasks.length;
    const done = tasks.filter((t) => t.status === 'done').length;
    const inprog = tasks.filter((t) => t.status === 'inprogress' || t.status === 'review').length;
    const pending = Math.max(0, total - done - inprog);
    const pct = total ? Math.round((done / total) * 100) : 0;

    const R = 56;
    const C = 2 * Math.PI * R;
    const doneLen = total ? (done / total) * C : 0;
    const progLen = total ? (inprog / total) * C : 0;
    const pendLen = total ? (pending / total) * C : 0;

    if ($('ord-ring-pct')) $('ord-ring-pct').textContent = `${pct}%`;
    if ($('ord-ring-sub')) $('ord-ring-sub').textContent = `${done}/${total} done`;
    if ($('ord-leg-done')) $('ord-leg-done').textContent = String(done);
    if ($('ord-leg-prog')) $('ord-leg-prog').textContent = String(inprog);
    if ($('ord-leg-pend')) $('ord-leg-pend').textContent = String(pending);

    const segDone = $('ord-seg-done');
    const segProg = $('ord-seg-prog');
    const segPend = $('ord-seg-pend');
    if (segDone) {
      segDone.setAttribute('stroke-dasharray', `${doneLen} ${C}`);
      segDone.setAttribute('stroke-dashoffset', '0');
    }
    if (segProg) {
      segProg.setAttribute('stroke-dasharray', `${progLen} ${C}`);
      segProg.setAttribute('stroke-dashoffset', String(-doneLen));
    }
    if (segPend) {
      segPend.setAttribute('stroke-dasharray', `${pendLen} ${C}`);
      segPend.setAttribute('stroke-dashoffset', String(-(doneLen + progLen)));
    }
  }

  /* ---------- WIDGET 5: Integrated Live Team Chat Widget ---------- */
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
      .slice(-12);

    if (!msgs.length) {
      list.innerHTML = `<div class="empty-state" style="padding:18px 12px">No messages in this channel yet. Say hello below!</div>`;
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
    if (!ws || !me || !inp) return;
    if (!c.canEdit()) return;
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
    window.__osTeamChat?.onWorkspaceReady?.();
  }

  /* ---------- OPTIONAL CUSTOMIZABLE DASHBOARD WIDGETS ---------- */
  function renderExtraWidgets(ws) {
    const grid = $('ord-extra-widgets');
    if (!grid) return;
    const cards = [];

    if (state.extraWidgets.recentDocs) {
      const plain = (ws.document?.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      cards.push(`
        <div class="ord-widget">
          <div class="ord-widget-head">
            <span class="ord-widget-title">Recent Documents</span>
            <button type="button" class="btn btn-secondary btn-xs" data-ew-go="document">Open</button>
          </div>
          <div style="padding:10px;border-radius:10px;background:var(--ord-bg-2);border:1px solid var(--ord-border)">
            <strong style="font-size:13px">${esc(ws.title || 'Workspace Document')}</strong>
            <p class="hint" style="margin-top:3px">${esc(plain.slice(0, 90) || 'Start drafting in Documents.')}</p>
          </div>
          ${(ws.files || []).slice(0, 2).map((f) => `<div style="font-size:12px;display:flex;justify-content:space-between"><span>${esc(f.name)}</span><span class="hint">${esc(f.author || '')}</span></div>`).join('')}
        </div>`);
    }

    if (state.extraWidgets.myTasks) {
      const openTasks = (ws.tasks || []).filter((t) => t.status !== 'done').slice(0, 4);
      cards.push(`
        <div class="ord-widget">
          <div class="ord-widget-head">
            <span class="ord-widget-title">My Tasks</span>
            <button type="button" class="btn btn-secondary btn-xs" data-ew-go="tasks">View All</button>
          </div>
          ${openTasks.length ? openTasks.map((t) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 9px;border-radius:9px;background:var(--ord-bg-2);font-size:12.5px">
              <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(t.title)}</span>
              <span class="pill prio-${esc(t.priority || 'Medium')}" style="font-size:10px">${esc(t.priority || 'Medium')}</span>
            </div>`).join('') : '<div class="hint">No pending tasks.</div>'}
        </div>`);
    }

    if (state.extraWidgets.upcomingMeetings) {
      const meets = (ws.scheduledMeetings || []).slice(0, 3);
      cards.push(`
        <div class="ord-widget">
          <div class="ord-widget-head">
            <span class="ord-widget-title">Upcoming Meetings</span>
            <button type="button" class="btn btn-secondary btn-xs" id="ord-ew-add-meet">+ Schedule</button>
          </div>
          ${meets.length ? meets.map((m) => `
            <div style="padding:8px 10px;border-radius:9px;background:var(--ord-mint-soft);color:var(--ord-mint-ink);font-size:12.5px;display:flex;justify-content:space-between">
              <strong>${esc(m.title)}</strong>
              <span>${esc(m.date)} ${esc(m.time || '')}</span>
            </div>`).join('') : '<div class="hint">No meetings scheduled yet.</div>'}
        </div>`);
    }

    if (state.extraWidgets.recentWhiteboards) {
      const count = (ws.whiteboard?.objects || []).length;
      cards.push(`
        <div class="ord-widget">
          <div class="ord-widget-head">
            <span class="ord-widget-title">Recent Whiteboards</span>
            <button type="button" class="btn btn-secondary btn-xs" data-ew-go="whiteboard">Open</button>
          </div>
          <div style="padding:10px;border-radius:10px;background:var(--ord-bg-2);font-size:12.5px">
            <strong>${esc(ws.title || 'Workspace Board')}</strong>
            <div class="hint">${count} object(s) · Updated ${new Date(ws.updatedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
        </div>`);
    }

    if (state.extraWidgets.announcements) {
      const pins = (ws.chat?.messages || []).filter((m) => m.pinned && !m.deletedAt).slice(-3).reverse();
      cards.push(`
        <div class="ord-widget">
          <div class="ord-widget-head">
            <span class="ord-widget-title">Announcements</span>
            <button type="button" class="btn btn-secondary btn-xs" data-ew-go="chat">Chat</button>
          </div>
          ${pins.length ? pins.map((p) => `<div style="padding:7px 9px;border-radius:9px;background:var(--ord-warn-soft);color:var(--ord-warn-ink);font-size:12px"><strong>${esc(p.senderDisplayName)}:</strong> ${esc((p.content || '').slice(0, 80))}</div>`).join('') : '<div class="hint">Pin any message in Team Chat to feature it here.</div>'}
        </div>`);
    }

    if (state.extraWidgets.pendingApprovals) {
      const list = ws.approvals || [];
      cards.push(`
        <div class="ord-widget">
          <div class="ord-widget-head">
            <span class="ord-widget-title">Pending Approvals</span>
            <button type="button" class="btn btn-secondary btn-xs" id="ord-ew-add-appr">+ Request</button>
          </div>
          ${list.length ? list.map((a, idx) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px 9px;border-radius:9px;background:var(--ord-bg-2);font-size:12px">
              <span><strong>${esc(a.doc)}</strong> · ${esc(a.owner)}</span>
              <button type="button" class="btn btn-secondary btn-xs" data-appr-toggle="${idx}">${esc(a.status)}</button>
            </div>`).join('') : '<div class="hint">No pending document approvals.</div>'}
        </div>`);
    }

    if (state.extraWidgets.teamActivity) {
      const recentChat = (ws.chat?.messages || []).filter((m) => !m.deletedAt).slice(-3).reverse();
      cards.push(`
        <div class="ord-widget">
          <div class="ord-widget-head"><span class="ord-widget-title">Team Activity</span></div>
          ${recentChat.length ? recentChat.map((m) => `<div style="font-size:12px;color:var(--ord-text-2)"><strong>${esc(m.senderDisplayName)}</strong> posted in chat · ${new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>`).join('') : '<div class="hint">Workspace activity will appear here as teammates collaborate.</div>'}
        </div>`);
    }

    grid.innerHTML = cards.join('');
    grid.classList.toggle('hidden', cards.length === 0);

    grid.querySelectorAll('[data-ew-go]').forEach((b) => b.addEventListener('click', () => window.__osCollabUI?.switchModule?.(b.dataset.ewGo)));
    grid.querySelector('#ord-ew-add-meet')?.addEventListener('click', () => openMeetingModal());
    grid.querySelector('#ord-ew-add-appr')?.addEventListener('click', () => {
      const doc = prompt('Document name for approval:', ws.title || 'Proposal.pdf');
      if (!doc || !doc.trim()) return;
      ws.approvals.unshift({ doc: doc.trim(), owner: core()?.getMe?.()?.name || 'Host', status: 'Pending' });
      core()?.Sync.send({ type: 'ord:sync', projectsList: ws.projectsList, scheduledMeetings: ws.scheduledMeetings, approvals: ws.approvals });
      core()?.scheduleAutosave();
      renderExtraWidgets(ws);
    });
    grid.querySelectorAll('[data-appr-toggle]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = ws.approvals[Number(b.dataset.apprToggle)];
        if (!it) return;
        it.status = it.status === 'Approved' ? 'Pending' : 'Approved';
        core()?.Sync.send({ type: 'ord:sync', projectsList: ws.projectsList, scheduledMeetings: ws.scheduledMeetings, approvals: ws.approvals });
        core()?.scheduleAutosave();
        renderExtraWidgets(ws);
      });
    });
  }

  /* =========================================================================
     4. NEW FULL MODULES: CALENDAR, SPREADSHEETS & PRESENTATIONS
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
      const multMatch = expr.match(/^([A-Z])(\d+)\s*([+\-*/])\s*([A-Z])(\d+)$/);
      if (multMatch) {
        const a = getVal(multMatch[1], multMatch[2]);
        const b = getVal(multMatch[4], multMatch[5]);
        const op = multMatch[3];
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
        const r = Number(inp.dataset.r), c = Number(inp.dataset.c);
        ws.spreadsheet.rows[r][c] = inp.value;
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

  /* ---------- Modals: New Project, Schedule Meeting, Customize Dashboard ---------- */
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

  function openCustomizeModal() {
    const body = $('ord-cust-list');
    const items = [
      ['recentDocs', 'Recent Documents'],
      ['myTasks', 'My Tasks'],
      ['upcomingMeetings', 'Upcoming Meetings'],
      ['recentWhiteboards', 'Recent Whiteboards'],
      ['announcements', 'Announcements (Pinned Chat)'],
      ['pendingApprovals', 'Pending Approvals'],
      ['teamActivity', 'Team Activity Feed'],
    ];
    body.innerHTML = items.map(([k, lbl]) => `
      <label class="checkbox-row" style="padding:8px 10px;border-radius:10px;background:var(--ord-bg-2);border:1px solid var(--ord-border)">
        <input type="checkbox" data-ew-chk="${k}" ${state.extraWidgets[k] ? 'checked' : ''} />
        <span>${lbl}</span>
      </label>`).join('');

    body.querySelectorAll('[data-ew-chk]').forEach((cb) => {
      cb.addEventListener('change', () => {
        state.extraWidgets[cb.dataset.ewChk] = cb.checked;
        saveWidgetPrefs();
        renderExtraWidgets(core()?.getWorkspace?.());
      });
    });
    $('modal-ord-customize').classList.remove('hidden');
  }

  /* =========================================================================
     5. BOOT & EVENT WIRING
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

    // Timeline Controls
    $('ord-tl-prev')?.addEventListener('click', () => { state.tlOffsetDays -= (state.tlMode === 'month' ? 14 : 7); renderTimelineWidget(c.getWorkspace()); });
    $('ord-tl-next')?.addEventListener('click', () => { state.tlOffsetDays += (state.tlMode === 'month' ? 14 : 7); renderTimelineWidget(c.getWorkspace()); });
    $('ord-tl-mode')?.addEventListener('change', (e) => { state.tlMode = e.target.value; state.tlOffsetDays = 0; renderTimelineWidget(c.getWorkspace()); });
    $('ord-tl-owner-filter')?.addEventListener('change', (e) => { state.tlOwnerFilter = e.target.value; renderTimelineWidget(c.getWorkspace()); });

    // Calendar Prev / Next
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

    // Progress Ring Click -> Open Projects & Tasks
    $('ord-progress-click')?.addEventListener('click', () => window.__osCollabUI?.switchModule?.('tasks'));

    // Dashboard Chat Widget Events
    $('ord-dchat-channel')?.addEventListener('change', (e) => { state.dashChatConvId = e.target.value; renderDashboardChatWidget(c.getWorkspace()); });
    $('ord-dchat-send')?.addEventListener('click', sendDashboardChatMessage);
    $('ord-dchat-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendDashboardChatMessage(); } });
    $('ord-dchat-expand')?.addEventListener('click', () => window.__osCollabUI?.switchModule?.('chat'));

    // Top-Nav More Dropdown & Add New Menu
    $('ord-more-pill-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $('ord-more-popover')?.classList.toggle('hidden');
    });
    $('ord-dash-add-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      $('ord-add-popover')?.classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#ord-more-popover') && !e.target.closest('#ord-more-pill-btn')) $('ord-more-popover')?.classList.add('hidden');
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

    $('ord-customize-btn')?.addEventListener('click', openCustomizeModal);
    $('ord-help-btn')?.addEventListener('click', () => $('modal-ord-help')?.classList.remove('hidden'));

    // Save New Project Modal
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

    // Save Scheduled Meeting Modal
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

    // Spreadsheet Controls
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

    // Presentations Controls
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

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;')
      .replace(/\x27/g, '&#39;');
  }

  const isUpdatesPage = /whats-new/i.test(window.location.pathname);
  const hashHref = (hash) => (isUpdatesPage ? `index.html${hash}` : hash);

  /* =========================================================================
     1. STRUCTURED NAVIGATION DATA (Single Source of Truth)
     ========================================================================= */
  const MEGA_DATA = {
    product: {
      columns: [
        {
          heading: 'COMMUNICATE',
          items: [
            { title: 'Team Chat', desc: 'Have conversations and work together.', href: hashHref('#showcase'), showcase: 'chat', isNew: true },
            { title: 'Channels', desc: 'Organise discussions by team, topic or project.', href: hashHref('#story-comm') },
            { title: 'Direct Messages', desc: 'Connect with your teammates privately.', href: hashHref('#story-comm') },
            { title: 'Meetings', desc: 'Meet, discuss and collaborate with your team.', href: hashHref('#story-comm') },
            { title: 'Announcements', desc: 'Share important updates with everyone.', href: hashHref('#story-comm') },
            { title: 'Shared Files', desc: 'Find and access files shared by your team.', href: hashHref('#story-comm') },
          ],
        },
        {
          heading: 'CREATE',
          items: [
            { title: 'Documents', desc: 'Create, edit and share documents.', href: hashHref('#showcase'), showcase: 'documents' },
            { title: 'Whiteboard', desc: 'Turn ideas into collaborative visual boards.', href: hashHref('#showcase'), showcase: 'whiteboard' },
            { title: 'Spreadsheets', desc: 'Organise information and work with data.', href: hashHref('#story-create'), isNew: true },
            { title: 'Presentations', desc: 'Build and share presentations.', href: hashHref('#story-create'), isNew: true },
            { title: 'Diagrams', desc: 'Create flowcharts, mind maps and workflows.', href: hashHref('#story-create') },
            { title: 'Templates', desc: 'Start faster with ready-to-use templates.', href: hashHref('#story-create') },
          ],
        },
        {
          heading: 'MANAGE',
          items: [
            { title: 'Projects', desc: 'Plan and manage projects in one place.', href: hashHref('#showcase'), showcase: 'projects' },
            { title: 'Tasks', desc: 'Assign work and track progress.', href: hashHref('#story-org') },
            { title: 'Calendar', desc: "Keep your team's schedule organised.", href: hashHref('#showcase'), showcase: 'calendar', isNew: true },
            { title: 'Timeline', desc: 'Visualise project schedules and milestones.', href: hashHref('#story-org') },
            { title: 'Workflows', desc: 'Organise recurring processes and activities.', href: hashHref('#story-org') },
          ],
        },
        {
          heading: 'COLLABORATE',
          items: [
            { title: 'Notes', desc: 'Capture ideas and important information.', href: hashHref('#showcase'), showcase: 'notes' },
            { title: 'Meeting Minutes', desc: 'Record decisions and action items.', href: hashHref('#story-collab') },
            { title: 'Polls & Voting', desc: 'Make decisions together.', href: hashHref('#showcase'), showcase: 'polls' },
            { title: 'PDF Annotation', desc: 'Review, highlight and comment on PDFs.', href: hashHref('#showcase'), showcase: 'pdf' },
            { title: 'Approvals', desc: 'Review and approve shared work.', href: hashHref('#story-collab') },
          ],
        },
      ],
      promos: [
        {
          kind: 'whats-new',
          title: "What's New",
          desc: 'Discover the latest features and improvements in Ordinary.',
          cta: 'Explore updates →',
          href: 'whats-new.html',
        },
        {
          kind: 'workspace',
          title: 'Your workspace, all together.',
          desc: 'Explore everything Ordinary brings into one place.',
          cta: 'Explore Ordinary →',
          href: hashHref('#showcase'),
        },
      ],
      footer: {
        left: [
          { label: 'Watch Product Tour', href: hashHref('#showcase') },
          { label: 'Explore Workspace', href: hashHref('#launch-workspace') },
        ],
        right: { label: 'See all features →', href: hashHref('#story-comm') },
      },
    },

    solutions: {
      columns: [
        {
          heading: 'BY TEAM',
          items: [
            { title: 'Small Teams', desc: 'Replace scattered tools with one calm hub.', href: hashHref('#solutions') },
            { title: 'Startups', desc: 'Launch sprints and specs with zero seat fees.', href: hashHref('#solutions') },
            { title: 'Marketing Teams', desc: 'Plan campaigns, calendars and approvals.', href: hashHref('#solutions') },
            { title: 'Design Teams', desc: 'Sketch whiteboards and gather feedback live.', href: hashHref('#solutions') },
            { title: 'Development Teams', desc: 'Track milestones, issues and release notes.', href: hashHref('#solutions') },
            { title: 'Remote Teams', desc: 'Collaborate asynchronously or live in browser.', href: hashHref('#solutions') },
          ],
        },
        {
          heading: 'BY INDUSTRY',
          items: [
            { title: 'Technology', desc: 'Ship product specs, boards and timelines.', href: hashHref('#solutions') },
            { title: 'Education', desc: 'Group whiteboards and notes with no login.', href: hashHref('#solutions') },
            { title: 'Consulting', desc: 'Review client PDFs and deliverables together.', href: hashHref('#solutions') },
            { title: 'Creative Agencies', desc: 'Present decks, gather votes and sign off.', href: hashHref('#solutions') },
            { title: 'Professional Services', desc: 'Organise meetings, actions and client docs.', href: hashHref('#solutions') },
          ],
        },
        {
          heading: 'BY USE CASE',
          items: [
            { title: 'Team Communication', desc: 'Channels, DMs, threads and quick polls.', href: hashHref('#story-comm') },
            { title: 'Project Management', desc: 'Kanban boards, timelines and progress rings.', href: hashHref('#story-org') },
            { title: 'Document Collaboration', desc: 'Co-edit docs, sheets and annotate PDFs.', href: hashHref('#story-create') },
            { title: 'Remote Work', desc: 'Instant room links for distributed teams.', href: hashHref('#how-it-works') },
            { title: 'Meeting Management', desc: 'Agendas, decisions, minutes and checklists.', href: hashHref('#story-collab') },
            { title: 'Team Planning', desc: 'Shared calendars and milestone scheduling.', href: hashHref('#story-org') },
          ],
        },
        {
          heading: 'WHY ORDINARY',
          items: [
            { title: 'One Connected Workspace', desc: 'Less tab switching across everyday work.', href: hashHref('#why-ordinary') },
            { title: 'Browser-Based Collaboration', desc: 'No software downloads or desktop installs.', href: hashHref('#why-ordinary') },
            { title: 'No Mandatory Login', desc: 'Create a room and invite guests immediately.', href: hashHref('#why-ordinary') },
            { title: 'Simple Team Collaboration', desc: 'Local IndexedDB autosave plus P2P sync.', href: hashHref('#why-ordinary') },
          ],
        },
      ],
      promos: [
        {
          kind: 'workspace',
          title: "Find your team's way of working.",
          desc: "Discover how Ordinary can bring your team's daily work together.",
          cta: 'Create Free Workspace →',
          href: hashHref('#launch-workspace'),
          action: 'create',
        },
      ],
      footer: {
        left: [
          { label: 'How Ordinary Works', href: hashHref('#how-it-works') },
          { label: 'Why Ordinary', href: hashHref('#why-ordinary') },
        ],
        right: { label: 'Start a workspace →', href: hashHref('#launch-workspace') },
      },
    },

    resources: {
      colsClass: 'is-cols-3',
      columns: [
        {
          heading: 'LEARN',
          items: [
            { title: 'Getting Started', desc: 'Create your first workspace in three steps.', href: hashHref('#how-it-works') },
            { title: 'Guides & Articles', desc: 'Practical workflows on Open Sign Articles.', href: '../articles/index.html' },
            { title: 'Tutorials', desc: 'Walk through Ordinary modules interactively.', href: hashHref('#showcase') },
            { title: 'Help Centre', desc: 'Reach the Open Sign support team.', href: '../contact.html' },
          ],
        },
        {
          heading: 'EXPLORE',
          items: [
            { title: 'Product Updates', desc: 'Recent launches and changelog highlights.', href: 'whats-new.html' },
            { title: "What's New", desc: 'Latest Ordinary workspace capabilities.', href: hashHref('#whats-new') },
            { title: 'Open Sign Tools', desc: 'Free PDF signing, compare, payslip & invoice tools.', href: '../index.html' },
            { title: 'Developer Utilities', desc: 'JSON/XML formatter, QR & metadata tools.', href: '../tools/json-xml-formatter/index.html' },
          ],
        },
        {
          heading: 'COMPANY',
          items: [
            { title: 'About Ordinary', desc: 'Our minimalist browser-first workspace vision.', href: hashHref('#why-ordinary') },
            { title: 'About Open Sign', desc: 'Learn about the privacy-first parent platform.', href: '../about.html' },
            { title: 'Privacy & Security', desc: 'How local browser storage keeps files private.', href: '../about.html#security' },
            { title: 'Contact Us', desc: 'Questions, feedback, or partnership inquiries.', href: '../contact.html' },
          ],
        },
      ],
      promos: [
        {
          kind: 'help',
          title: 'Need a little help?',
          desc: 'Find answers and learn how to get more from Ordinary.',
          cta: 'Visit Help Centre →',
          href: '../contact.html',
        },
      ],
      footer: {
        left: [
          { label: 'Open Sign Articles', href: '../articles/index.html' },
          { label: 'Privacy & Security', href: '../about.html#security' },
        ],
        right: { label: 'Explore Open Sign Home →', href: '../index.html' },
      },
    },

    whatsNew: {
      updates: [
        {
          title: 'Unified Workspace Dashboard',
          desc: 'Horizontal pill navigation, Workspace Spotlight, Gantt Project Timeline, Monthly Schedule Calendar, and live Progress Ring.',
          date: 'Dec 2026',
          isNew: true,
          href: '/ordinary/whats-new.html#rel-dashboard',
        },
        {
          title: 'Integrated Team Chat',
          desc: 'Full 3-panel messaging with public/private channels, direct messages, threads, reactions, mentions, search and P2P file sharing.',
          date: 'Dec 2026',
          isNew: true,
          href: '/ordinary/whats-new.html#rel-chat',
        },
        {
          title: 'Spreadsheets & Presentations',
          desc: 'Formula-powered collaborative spreadsheets with CSV export alongside built-in slide decks and fullscreen presenting.',
          date: 'Dec 2026',
          isNew: true,
          href: '/ordinary/whats-new.html#rel-create',
        },
        {
          title: 'Seamless Room Compatibility',
          desc: 'Existing Open Sign Collab IndexedDB workspaces and room links migrate cleanly into Ordinary with zero data loss.',
          date: 'Dec 2026',
          isNew: false,
          href: '/ordinary/whats-new.html#rel-compat',
        },
      ],
      footer: {
        left: [
          { label: 'Try Latest Release', href: hashHref('#launch-workspace') },
          { label: 'Explore Modules', href: hashHref('#showcase') },
        ],
        right: { label: 'View all updates →', href: 'whats-new.html' },
      },
    },
  };

  /* Build flat search index from MEGA_DATA + real Open Sign docs/guides */
  const SEARCH_INDEX = [];
  for (const [sectionKey, section] of Object.entries(MEGA_DATA)) {
    if (section.columns) {
      for (const col of section.columns) {
        for (const item of col.items) {
          SEARCH_INDEX.push({
            title: item.title,
            desc: item.desc,
            category: `${sectionKey[0].toUpperCase() + sectionKey.slice(1)} · ${col.heading}`,
            href: item.href,
            showcase: item.showcase || null,
          });
        }
      }
    }
    if (section.updates) {
      for (const up of section.updates) {
        SEARCH_INDEX.push({
          title: up.title,
          desc: up.desc,
          category: `What's New · ${up.date}`,
          href: up.href,
          showcase: null,
        });
      }
    }
  }
  SEARCH_INDEX.push(
    { title: 'Sign PDF Online', desc: 'Open Sign privacy-first browser PDF signing tool.', category: 'Open Sign', href: '../index.html', showcase: null },
    { title: 'JPG to PDF Converter', desc: 'Convert one or multiple JPG/JPEG images into a single PDF free in your browser.', category: 'Open Sign', href: '/tools/jpg-to-pdf', showcase: null },
    { title: 'WordPress to HTML Converter', desc: 'Convert WordPress XML exports, themes, backups and SQL dumps into standalone HTML, CSS & JS.', category: 'Open Sign', href: '/tools/wordpress-to-html', showcase: null },
    { title: 'Compare PDF', desc: 'Find word-level and visual differences between two PDFs.', category: 'Open Sign', href: '../compare-pdfs/index.html', showcase: null },
    { title: 'Smart Sign Engineering Guide', desc: 'How local layout analysis detects signature fields in browser memory.', category: 'Article', href: '../articles/behind-opensign-smart-sign-engineering.html', showcase: null }
  );

  const SUGGESTED_SEARCHES = ['Team Chat', 'Whiteboard', 'PDF Annotation', 'Calendar', 'Spreadsheets', "What's New"];

  /* =========================================================================
     2. COMPONENT RENDERERS
     ========================================================================= */
  function renderPromoVisual(kind) {
    if (kind === 'whats-new') {
      return `
        <div class="ord-mm-promo-visual is-lav" aria-hidden="true">
          <div class="ord-mm-mini-strip">
            <span class="ord-mm-mini-tile">💬</span>
            <span class="ord-mm-mini-tile">✎</span>
            <span class="ord-mm-mini-tile is-center">o.</span>
            <span class="ord-mm-mini-tile">📊</span>
            <span class="ord-mm-mini-tile">📅</span>
          </div>
        </div>`;
    }
    if (kind === 'help') {
      return `
        <div class="ord-mm-promo-visual is-mint" aria-hidden="true">
          <div class="ord-mm-mini-strip">
            <span class="ord-mm-mini-tile">?</span>
            <span class="ord-mm-mini-tile is-center" style="background:#31B995;border-color:#31B995">✓</span>
            <span class="ord-mm-mini-tile">📄</span>
          </div>
        </div>`;
    }
    return `
      <div class="ord-mm-promo-visual is-mint" aria-hidden="true">
        <div class="ord-mm-mini-ws">
          <div class="ord-mm-mini-pills">
            <span class="ord-mm-mini-pill on">Chat</span>
            <span class="ord-mm-mini-pill">Board</span>
            <span class="ord-mm-mini-pill">Docs</span>
            <span class="ord-mm-mini-pill">Projects</span>
            <span class="ord-mm-mini-pill">Cal</span>
          </div>
          <div class="ord-mm-mini-grid">
            <div class="ord-mm-mini-card" style="background:#EAE8FA;color:#6E62C9"><span>Timeline</span><span>68%</span></div>
            <div class="ord-mm-mini-card" style="background:#EAF7F3;color:#167960"><span>Chat</span><span>Live</span></div>
            <div class="ord-mm-mini-card" style="background:#FDF6E4;color:#8A6112"><span>Board</span><span>3+</span></div>
          </div>
        </div>
      </div>`;
  }

  function renderMegaMenuPanel(key) {
    const panel = $('ord-mm-panel');
    if (!panel) return;
    const data = MEGA_DATA[key];
    if (!data) return;

    const footerHtml = `
      <div class="ord-mm-footer">
        <div class="ord-mm-footer-left">
          ${(data.footer?.left || []).map((l) => `<a class="ord-mm-foot-link" href="${esc(l.href)}" data-mm-close>${esc(l.label)}</a>`).join('')}
        </div>
        ${data.footer?.right ? `<a class="ord-mm-foot-link" href="${esc(data.footer.right.href)}" data-mm-close>${esc(data.footer.right.label)}</a>` : ''}
      </div>`;

    if (key === 'whatsNew') {
      panel.innerHTML = `
        <div class="ord-mm-inner">
          <div class="ord-mm-col-head" style="padding-left:0">LATEST ORDINARY RELEASES</div>
          <div class="ord-mm-updates-grid">
            ${data.updates.map((u) => `
              <a class="ord-mm-update-item" href="${esc(u.href)}" data-mm-close>
                <div class="ord-mm-update-meta">
                  <span>${esc(u.date)}</span>
                  ${u.isNew ? '<span class="ord-mm-new-badge">New</span>' : ''}
                </div>
                <strong>${esc(u.title)}</strong>
                <p>${esc(u.desc)}</p>
              </a>`).join('')}
          </div>
          ${footerHtml}
        </div>`;
    } else {
      const colsHtml = data.columns.map((col) => `
        <div class="ord-mm-col">
          <div class="ord-mm-col-head">${esc(col.heading)}</div>
          ${col.items.map((it) => `
            <a class="ord-mm-link" href="${esc(it.href)}" ${it.showcase ? `data-mm-showcase="${esc(it.showcase)}"` : ''} data-mm-close>
              <div class="ord-mm-link-top">
                <span class="ord-mm-link-title">${esc(it.title)}</span>
                ${it.isNew ? '<span class="ord-mm-new-badge">New</span>' : ''}
              </div>
              <span class="ord-mm-link-desc">${esc(it.desc)}</span>
            </a>`).join('')}
        </div>`).join('');

      const promosHtml = (data.promos || []).map((p) => `
        <a class="ord-mm-promo-card" href="${esc(p.href)}" ${p.action ? `data-lp-action="${esc(p.action)}"` : ''} data-mm-close>
          ${renderPromoVisual(p.kind)}
          <div class="ord-mm-promo-body">
            <strong>${esc(p.title)}</strong>
            <span>${esc(p.desc)}</span>
            <span class="ord-mm-promo-cta">${esc(p.cta)}</span>
          </div>
        </a>`).join('');

      panel.innerHTML = `
        <div class="ord-mm-inner">
          <div class="ord-mm-layout">
            <div class="ord-mm-cols ${data.colsClass || ''}">${colsHtml}</div>
            <div class="ord-mm-promo-col">${promosHtml}</div>
          </div>
          ${footerHtml}
        </div>`;
    }

    wirePanelLinks(panel);
  }

  function renderMobileAccordions() {
    const body = $('ord-mob-nav-scroll');
    if (!body) return;

    const chev = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>`;
    const sections = [
      { key: 'product', label: 'Product' },
      { key: 'solutions', label: 'Solutions' },
      { key: 'resources', label: 'Resources' },
    ];

    const accHtml = sections.map((sec, idx) => {
      const data = MEGA_DATA[sec.key];
      return `
        <details class="ord-mob-acc"${idx === 0 ? ' open' : ''}>
          <summary><span>${sec.label}</span>${chev}</summary>
          <div class="ord-mob-acc-body">
            ${data.columns.map((col) => `
              <div>
                <span class="ord-mob-cat-label">${esc(col.heading)}</span>
                ${col.items.map((it) => `
                  <a class="ord-mob-link" href="${esc(it.href)}" ${it.showcase ? `data-mm-showcase="${esc(it.showcase)}"` : ''} data-mm-mob-close>
                    <strong>${esc(it.title)}${it.isNew ? ' <span class="ord-mm-new-badge">New</span>' : ''}</strong>
                    <span>${esc(it.desc)}</span>
                  </a>`).join('')}
              </div>`).join('')}
          </div>
        </details>`;
    }).join('');

    const wnHtml = `
      <details class="ord-mob-acc">
        <summary><span>What's New</span>${chev}</summary>
        <div class="ord-mob-acc-body">
          ${MEGA_DATA.whatsNew.updates.map((u) => `
            <a class="ord-mob-link" href="${esc(u.href)}" data-mm-mob-close>
              <strong>${esc(u.title)} ${u.isNew ? '<span class="ord-mm-new-badge">New</span>' : ''}</strong>
              <span>${esc(u.desc)}</span>
            </a>`).join('')}
          <a class="ord-mob-link" href="whats-new.html" data-mm-mob-close><strong>View all updates →</strong></a>
        </div>
      </details>`;

    body.innerHTML = accHtml + wnHtml;
    wirePanelLinks(body);
  }

  function wirePanelLinks(container) {
    container.querySelectorAll('[data-mm-close], [data-mm-mob-close]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const sc = el.dataset.mmShowcase;
        const action = el.dataset.lpAction;
        closeMegaMenu();
        closeMobileNav();

        if (action && !isUpdatesPage) {
          e.preventDefault();
          const targetCard = $(action === 'join' ? 'entry-join-card' : 'entry-create-card');
          const focusEl = $(action === 'join' ? 'join-code' : 'create-name');
          targetCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setTimeout(() => focusEl?.focus(), 300);
          return;
        }
        if (sc && typeof window.__ordSelectShowcase === 'function') {
          window.__ordSelectShowcase(sc);
        }
      });
    });
  }

  /* =========================================================================
     3. DESKTOP HOVER + CLICK, TABLET CLICK & MOBILE ACCORDION CONTROLLERS
     ========================================================================= */
  let openMenuKey = null;
  let closeTimer = null;

  function isDesktopHover() {
    return window.innerWidth >= 1200 && window.matchMedia('(hover: hover)').matches;
  }

  function openMegaMenu(key) {
    clearTimeout(closeTimer);
    if (openMenuKey !== key) {
      openMenuKey = key;
      renderMegaMenuPanel(key);
    }
    $('ord-mm-panel')?.classList.add('is-open');
    $('ord-mm-scrim')?.classList.add('is-open');
    document.querySelectorAll('.ord-mm-trigger').forEach((btn) => {
      const on = btn.dataset.mmMenu === key;
      btn.classList.toggle('is-open', on);
      btn.setAttribute('aria-expanded', String(on));
    });
  }

  function closeMegaMenu() {
    clearTimeout(closeTimer);
    openMenuKey = null;
    $('ord-mm-panel')?.classList.remove('is-open');
    $('ord-mm-scrim')?.classList.remove('is-open');
    document.querySelectorAll('.ord-mm-trigger').forEach((btn) => {
      btn.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    });
  }

  function scheduleCloseMegaMenu() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(closeMegaMenu, 140);
  }

  function openMobileNav() {
    closeMegaMenu();
    $('ord-mob-nav-overlay')?.classList.remove('hidden');
    $('lp-mob-menu-btn')?.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  }

  function closeMobileNav() {
    $('ord-mob-nav-overlay')?.classList.add('hidden');
    $('lp-mob-menu-btn')?.setAttribute('aria-expanded', 'false');
    if (!document.body.classList.contains('ws-lock-scroll')) {
      document.body.style.overflow = '';
    }
  }

  /* =========================================================================
     4. SEARCH OVERLAY (LIVE RESULTS + KEYBOARD NAVIGATION)
     ========================================================================= */
  let searchSelectedIdx = -1;
  let searchCurrentHits = [];

  function openSearchOverlay() {
    closeMegaMenu();
    closeMobileNav();
    const ov = $('ord-search-overlay');
    if (!ov) return;
    ov.classList.remove('hidden');
    const inp = $('ord-search-input');
    if (inp) {
      inp.value = '';
      renderSearchResults('');
      setTimeout(() => inp.focus(), 40);
    }
  }

  function closeSearchOverlay() {
    $('ord-search-overlay')?.classList.add('hidden');
    searchSelectedIdx = -1;
  }

  function renderSearchResults(rawQuery) {
    const body = $('ord-search-body');
    if (!body) return;
    const q = String(rawQuery || '').trim().toLowerCase();

    if (!q) {
      searchCurrentHits = [];
      searchSelectedIdx = -1;
      body.innerHTML = `
        <div class="ord-mm-col-head" style="padding:2px 2px 6px">SUGGESTED SEARCHES</div>
        <div class="ord-search-chips">
          ${SUGGESTED_SEARCHES.map((s) => `<button type="button" class="ord-search-chip" data-suggest="${esc(s)}">${esc(s)}</button>`).join('')}
        </div>`;
      body.querySelectorAll('[data-suggest]').forEach((b) => {
        b.addEventListener('click', () => {
          const inp = $('ord-search-input');
          if (inp) { inp.value = b.dataset.suggest; renderSearchResults(inp.value); inp.focus(); }
        });
      });
      return;
    }

    const hits = SEARCH_INDEX.filter((it) => `${it.title} ${it.desc} ${it.category}`.toLowerCase().includes(q)).slice(0, 10);
    searchCurrentHits = hits;
    searchSelectedIdx = hits.length ? 0 : -1;

    if (!hits.length) {
      body.innerHTML = `
        <div class="empty-state" style="padding:26px 16px">
          No results found for <strong>"${esc(rawQuery)}"</strong>. Try searching for Team Chat, Whiteboard, Calendar, or PDF Annotation.
        </div>`;
      return;
    }

    const safeRe = new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const hl = (s) => esc(s).replace(safeRe, '<mark>$1</mark>');

    body.innerHTML = hits.map((h, i) => `
      <a class="ord-search-item${i === searchSelectedIdx ? ' is-selected' : ''}" href="${esc(h.href)}" data-sr-idx="${i}" ${h.showcase ? `data-mm-showcase="${esc(h.showcase)}"` : ''}>
        <div>
          <strong>${hl(h.title)}</strong>
          <span>${hl(h.desc)}</span>
        </div>
        <span class="pill pill-neutral" style="font-size:10.5px">${esc(h.category)}</span>
      </a>`).join('');

    body.querySelectorAll('.ord-search-item').forEach((a) => {
      a.addEventListener('click', () => {
        const sc = a.dataset.mmShowcase;
        closeSearchOverlay();
        if (sc && typeof window.__ordSelectShowcase === 'function') window.__ordSelectShowcase(sc);
      });
    });
  }

  function updateSearchHighlight() {
    document.querySelectorAll('#ord-search-body .ord-search-item').forEach((el, i) => {
      el.classList.toggle('is-selected', i === searchSelectedIdx);
      if (i === searchSelectedIdx) el.scrollIntoView({ block: 'nearest' });
    });
  }

  /* =========================================================================
     5. INITIALIZATION
     ========================================================================= */
  function initMegaMenu() {
    const header = $('ord-mm-header');
    if (!header) return;

    renderMobileAccordions();

    document.querySelectorAll('.ord-mm-trigger').forEach((btn) => {
      const key = btn.dataset.mmMenu;
      btn.addEventListener('mouseenter', () => {
        if (isDesktopHover()) openMegaMenu(key);
      });
      btn.addEventListener('mouseleave', () => {
        if (isDesktopHover()) scheduleCloseMegaMenu();
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (openMenuKey === key) closeMegaMenu();
        else openMegaMenu(key);
      });
    });

    const panel = $('ord-mm-panel');
    panel?.addEventListener('mouseenter', () => {
      if (isDesktopHover()) clearTimeout(closeTimer);
    });
    panel?.addEventListener('mouseleave', () => {
      if (isDesktopHover()) scheduleCloseMegaMenu();
    });

    $('ord-mm-scrim')?.addEventListener('click', closeMegaMenu);

    document.addEventListener('click', (e) => {
      if (openMenuKey && !e.target.closest('#ord-mm-header')) closeMegaMenu();
    });

    $('lp-mob-menu-btn')?.addEventListener('click', openMobileNav);
    $('ord-mob-nav-close')?.addEventListener('click', closeMobileNav);
    $('ord-mob-search-btn')?.addEventListener('click', openSearchOverlay);

    $('ord-mm-search-btn')?.addEventListener('click', openSearchOverlay);
    $('ord-search-close')?.addEventListener('click', closeSearchOverlay);
    $('ord-search-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'ord-search-overlay') closeSearchOverlay();
    });
    $('ord-search-input')?.addEventListener('input', (e) => renderSearchResults(e.target.value));
    $('ord-search-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' && searchCurrentHits.length) {
        e.preventDefault();
        searchSelectedIdx = (searchSelectedIdx + 1) % searchCurrentHits.length;
        updateSearchHighlight();
      } else if (e.key === 'ArrowUp' && searchCurrentHits.length) {
        e.preventDefault();
        searchSelectedIdx = (searchSelectedIdx - 1 + searchCurrentHits.length) % searchCurrentHits.length;
        updateSearchHighlight();
      } else if (e.key === 'Enter' && searchSelectedIdx >= 0) {
        e.preventDefault();
        document.querySelector(`#ord-search-body .ord-search-item[data-sr-idx="${searchSelectedIdx}"]`)?.click();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeMegaMenu();
        closeSearchOverlay();
        closeMobileNav();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        const wsView = $('workspace-view');
        if (!wsView || wsView.classList.contains('hidden')) {
          e.preventDefault();
          openSearchOverlay();
        }
      }
    });

    if (isUpdatesPage) {
      document.querySelectorAll('[data-lp-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.lpAction === 'join' ? '#entry-join-card' : '#entry-create-card';
          window.location.href = `index.html${target}`;
        });
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initMegaMenu);
})();

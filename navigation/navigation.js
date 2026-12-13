(() => {
  'use strict';

  if (window.__osNavInitialized) return;
  window.__osNavInitialized = true;

  /* Configurable Desktop Interaction Timings */
  const CONFIG = {
    openDelayMs: 120,
    closeDelayMs: 220,
    hoverToClickGraceMs: 450,
    desktopBreakpointPx: 1024,
  };

  /* Single Source of Truth State Model */
  const state = {
    activeMenu: null,             // string | null
    openedBy: null,               // 'hover' | 'click' | 'keyboard' | null
    openedAt: 0,                  // timestamp (ms)
    isMobileMenuOpen: false,      // boolean
    expandedMobileCategory: null, // string | null
  };

  let openTimer = null;
  let closeTimer = null;

  const header = document.querySelector('.site-header.os-hdr');
  const backdrop = document.getElementById('osMegaBackdrop');
  const navItems = Array.from(document.querySelectorAll('.os-nav-item[data-mega]'));
  const panels = new Map();

  document.querySelectorAll('.os-mega-panel[data-mega-panel]').forEach((p) => {
    panels.set(p.dataset.megaPanel, p);
  });

  function isDesktopViewport() {
    return window.innerWidth >= CONFIG.desktopBreakpointPx;
  }

  function clearTimers() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    openTimer = null;
    closeTimer = null;
  }

  /* Keep panel top aligned dynamically with actual sticky header height */
  function syncHeaderHeightVar() {
    if (!header) return;
    const h = Math.round(header.getBoundingClientRect().height);
    if (h >= 48) {
      document.documentElement.style.setProperty('--os-nav-h', `${h}px`);
    }
  }

  function closeAllMega({ restoreFocus = false } = {}) {
    clearTimers();
    const prevKey = state.activeMenu;
    state.activeMenu = null;
    state.openedBy = null;
    state.openedAt = 0;

    navItems.forEach((it) => {
      it.classList.remove('is-open');
      const trig = it.querySelector('.os-nav-trigger');
      if (trig) trig.setAttribute('aria-expanded', 'false');
    });
    panels.forEach((p) => {
      p.classList.remove('is-open');
      p.setAttribute('aria-hidden', 'true');
    });
    backdrop?.classList.remove('is-open');

    if (restoreFocus && prevKey) {
      const prevItem = navItems.find((i) => i.dataset.mega === prevKey);
      prevItem?.querySelector('.os-nav-trigger')?.focus({ preventScroll: true });
    }
  }

  function openMega(key, source = 'click') {
    clearTimers();
    if (!panels.has(key) || !isDesktopViewport()) return;
    if (document.body.dataset.view === 'editor' || document.body.dataset.view === 'processing') return;

    syncHeaderHeightVar();

    if (state.activeMenu === key) {
      // Upgrade hover-open to click-locked cleanly
      if (source === 'click') state.openedBy = 'click';
      return;
    }

    state.activeMenu = key;
    state.openedBy = source;
    state.openedAt = Date.now();

    navItems.forEach((it) => {
      const isTarget = it.dataset.mega === key;
      it.classList.toggle('is-open', isTarget);
      const trig = it.querySelector('.os-nav-trigger');
      if (trig) trig.setAttribute('aria-expanded', String(isTarget));
    });
    panels.forEach((p, k) => {
      const isTarget = k === key;
      p.classList.toggle('is-open', isTarget);
      p.setAttribute('aria-hidden', String(!isTarget));
    });
    backdrop?.classList.add('is-open');
  }

  function scheduleClose() {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      closeAllMega({ restoreFocus: false });
    }, CONFIG.closeDelayMs);
  }

  /* ---------- Continuous Hover Boundary (Mouse Pointer Only — Zero Touch Interference) ---------- */
  if (header) {
    header.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !isDesktopViewport()) return;
      if (state.activeMenu) clearTimeout(closeTimer);
    });
    header.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || !isDesktopViewport()) return;
      if (state.activeMenu) scheduleClose();
    });
  }

  navItems.forEach((item) => {
    const key = item.dataset.mega;
    const trigger = item.querySelector('.os-nav-trigger');
    const panel = panels.get(key);
    if (!key || !panel) return;

    panel.setAttribute('aria-hidden', 'true');

    item.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !isDesktopViewport()) return;
      clearTimeout(closeTimer);
      if (state.activeMenu) {
        // Already open -> switch category immediately with zero flicker
        openMega(key, 'hover');
      } else {
        clearTimeout(openTimer);
        openTimer = setTimeout(() => openMega(key, 'hover'), CONFIG.openDelayMs);
      }
    });

    panel.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || !isDesktopViewport()) return;
      clearTimeout(closeTimer);
    });

    panel.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse' || !isDesktopViewport()) return;
      scheduleClose();
    });

    // Reliable Chevron / Solo-Category Click (Fixes Hover-Then-Click Double-Toggle Bug!)
    trigger?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (state.activeMenu === key) {
        // If menu was just opened by hover <450ms ago, lock it open instead of closing it!
        const justHoverOpened =
          state.openedBy === 'hover' && (Date.now() - state.openedAt) < CONFIG.hoverToClickGraceMs;
        if (justHoverOpened) {
          state.openedBy = 'click';
          clearTimeout(closeTimer);
          return;
        }
        closeAllMega({ restoreFocus: false });
      } else {
        openMega(key, 'click');
      }
    });

    trigger?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        openMega(key, 'keyboard');
        panel.querySelector('a[href]')?.focus();
      } else if (e.key === 'Escape' && state.activeMenu) {
        e.preventDefault();
        closeAllMega({ restoreFocus: true });
      }
    });

    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAllMega({ restoreFocus: true });
      }
    });

    // Clicking inside the panel must NEVER trigger outside-click close;
    // clicking an anchor link allows normal browser navigation without preventDefault!
    panel.addEventListener('click', (e) => {
      e.stopPropagation();
      const link = e.target.closest('a[href]');
      if (link) {
        // Defer visual hide slightly so target="_blank" or hash links complete cleanly
        const href = link.getAttribute('href') || '';
        if (href.includes('#') || link.target === '_blank') {
          setTimeout(() => closeAllMega({ restoreFocus: false }), 40);
        }
      }
    });
  });

  // Outside Click Handling (Header + Panels form one continuous interactive zone)
  backdrop?.addEventListener('click', () => closeAllMega({ restoreFocus: false }));
  document.addEventListener('click', (e) => {
    if (!state.activeMenu) return;
    if (e.target.closest('.site-header.os-hdr') || e.target.closest('.os-mega-panel')) return;
    closeAllMega({ restoreFocus: false });
  });

  /* ---------- Dedicated Mobile & Tablet Accordion Drawer (Smooth, Scroll-Locked, Focus-Trapped) ---------- */
  const mobToggle = document.getElementById('navToggle');
  const mobDrawer = document.getElementById('sideNav');
  const mobBackdrop = document.getElementById('sideNavBackdrop');
  const mobClose = document.getElementById('sideNavClose');
  const mobGroups = Array.from(mobDrawer?.querySelectorAll('.os-mob-group') || []);
  const FOCUSABLE_SEL = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

  let savedScrollY = 0;
  let mobCloseTimer = null;
  let lastToggleAt = 0;

  function lockBodyScroll() {
    if (document.body.classList.contains('os-nav-locked')) return;
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.classList.add('os-nav-locked');
    document.body.classList.add('os-nav-locked');
    document.body.style.top = `-${savedScrollY}px`;
  }

  function unlockBodyScroll() {
    if (!document.body.classList.contains('os-nav-locked')) return;
    document.documentElement.classList.remove('os-nav-locked');
    document.body.classList.remove('os-nav-locked');
    document.body.style.top = '';
    window.scrollTo({ top: savedScrollY, left: 0, behavior: 'auto' });
  }

  // Assign deterministic IDs and aria-controls to every accordion panel for screen readers
  mobGroups.forEach((grp) => {
    const gKey = grp.dataset.mobGroup || 'group';
    const sub = grp.querySelector('.os-mob-sub');
    if (sub && !sub.id) sub.id = `osMobSub-${gKey}`;
    if (sub) {
      grp.querySelector('.os-mob-expand-btn')?.setAttribute('aria-controls', sub.id);
      grp.querySelector('.os-mob-parent-btn')?.setAttribute('aria-controls', sub.id);
    }
  });

  function syncMobileAccordion() {
    mobGroups.forEach((grp) => {
      const gKey = grp.dataset.mobGroup;
      const isExp = state.expandedMobileCategory === gKey;
      grp.classList.toggle('is-open', isExp);
      grp.querySelector('.os-mob-expand-btn')?.setAttribute('aria-expanded', String(isExp));
      grp.querySelector('.os-mob-parent-btn')?.setAttribute('aria-expanded', String(isExp));
    });
  }

  function closeMobile({ restoreFocus = false, immediate = false } = {}) {
    if (!state.isMobileMenuOpen || !mobDrawer) return;
    clearTimeout(mobCloseTimer);
    state.isMobileMenuOpen = false;

    mobDrawer.classList.remove('is-open');
    mobBackdrop?.classList.remove('is-open');
    mobToggle?.setAttribute('aria-expanded', 'false');
    mobToggle?.classList.remove('is-open');

    // Only unlock body scroll if search modal is not currently open
    const searchEl = document.getElementById('osSearchModal');
    if (!searchEl || searchEl.hidden) unlockBodyScroll();

    const finishHide = () => {
      if (!state.isMobileMenuOpen) {
        mobDrawer.hidden = true;
        if (mobBackdrop) mobBackdrop.hidden = true;
      }
    };

    const reduceMotion = immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) finishHide();
    else mobCloseTimer = setTimeout(finishHide, 220);

    if (restoreFocus) mobToggle?.focus({ preventScroll: true });
  }

  function openMobile() {
    if (!mobDrawer || state.isMobileMenuOpen) return;
    clearTimeout(mobCloseTimer);
    closeAllMega({ restoreFocus: false });
    state.isMobileMenuOpen = true;

    mobDrawer.hidden = false;
    if (mobBackdrop) mobBackdrop.hidden = false;
    mobToggle?.setAttribute('aria-expanded', 'true');
    mobToggle?.classList.add('is-open');
    lockBodyScroll();
    syncMobileAccordion();

    // Force layout flush so CSS slide-in transition always runs reliably
    void mobDrawer.offsetWidth;
    mobDrawer.classList.add('is-open');
    mobBackdrop?.classList.add('is-open');

    setTimeout(() => {
      if (state.isMobileMenuOpen) mobClose?.focus({ preventScroll: true });
    }, 40);
  }

  mobToggle?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    // Guard against accidental 150ms double-taps on touch devices
    const now = Date.now();
    if (now - lastToggleAt < 180) return;
    lastToggleAt = now;

    if (state.isMobileMenuOpen) closeMobile({ restoreFocus: false });
    else openMobile();
  });

  mobClose?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeMobile({ restoreFocus: true });
  });

  mobBackdrop?.addEventListener('click', (e) => {
    e.preventDefault();
    closeMobile({ restoreFocus: false });
  });

  mobGroups.forEach((grp) => {
    const gKey = grp.dataset.mobGroup;
    const expBtn = grp.querySelector('.os-mob-expand-btn');
    const parentBtn = grp.querySelector('.os-mob-parent-btn');
    const toggleGroup = (e) => {
      e.preventDefault();
      e.stopPropagation();
      state.expandedMobileCategory = state.expandedMobileCategory === gKey ? null : gKey;
      syncMobileAccordion();
    };
    expBtn?.addEventListener('click', toggleGroup);
    parentBtn?.addEventListener('click', toggleGroup);
  });

  // Clicking a link inside the mobile drawer closes cleanly without blocking navigation
  mobDrawer?.addEventListener('click', (e) => {
    e.stopPropagation();
    const link = e.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    if (href.includes('#') || link.target === '_blank') {
      setTimeout(() => closeMobile({ restoreFocus: false, immediate: true }), 40);
    } else {
      unlockBodyScroll();
    }
  });

  // Keyboard Focus Trap inside Mobile Drawer (Tab / Shift+Tab)
  mobDrawer?.addEventListener('keydown', (e) => {
    if (!state.isMobileMenuOpen || e.key !== 'Tab') return;
    const focusables = Array.from(mobDrawer.querySelectorAll(FOCUSABLE_SEL)).filter(
      (el) => el.offsetParent !== null && !el.closest('[hidden]')
    );
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  /* ---------- Universal Search Modal (Cmd/Ctrl + K) ---------- */
  const searchBtn = document.getElementById('osSearchBtn');
  const searchModal = document.getElementById('osSearchModal');
  const searchInput = document.getElementById('osSearchInput');
  const searchResults = document.getElementById('osSearchResults');
  const searchClose = document.getElementById('osSearchClose');
  const basePrefix = header?.dataset.navBase || '';

  let focusedIdx = -1;

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSearch(query = '') {
    if (!searchResults || !window.OpenSignNavData) return;
    const { SEARCH_ITEMS, ICONS, resolveUrl } = window.OpenSignNavData;
    const q = String(query || '').trim().toLowerCase();

    const matched = q
      ? SEARCH_ITEMS.filter((it) =>
          `${it.label} ${it.desc} ${it.category} ${it.keywords || ''}`.toLowerCase().includes(q)
        )
      : SEARCH_ITEMS.slice(0, 14);

    if (!matched.length) {
      searchResults.innerHTML = '<div style="padding:26px 14px;text-align:center;font-size:13.5px;color:#64748b">No matching Open Sign tools, products, or articles found.</div>';
      focusedIdx = -1;
      return;
    }

    const grouped = new Map();
    matched.forEach((it) => {
      if (!grouped.has(it.category)) grouped.set(it.category, []);
      grouped.get(it.category).push(it);
    });

    let html = '';
    for (const [cat, list] of grouped.entries()) {
      html += `<div class="os-search-cat">${escHtml(cat)}</div>`;
      for (const it of list) {
        const href = resolveUrl(it.path, basePrefix);
        const target = it.newTab ? ' target="_blank" rel="noopener noreferrer"' : '';
        const ic = ICONS[it.icon] || ICONS.doc;
        const tone = it.tone || 'dev';
        html += `<a class="os-search-row" data-tone="${escHtml(tone)}" href="${escHtml(href)}"${target}>
          <div class="os-search-row-left">
            <span class="os-mega-ic">${ic}</span>
            <div><strong>${escHtml(it.label)}</strong><span>${escHtml(it.desc)}</span></div>
          </div>
          <span aria-hidden="true">${it.newTab ? '↗' : '→'}</span>
        </a>`;
      }
    }
    searchResults.innerHTML = html;
    focusedIdx = -1;
  }

  function openSearch() {
    if (!searchModal) return;
    closeAllMega({ restoreFocus: false });
    closeMobile({ restoreFocus: false });
    searchModal.hidden = false;
    lockBodyScroll();
    renderSearch(searchInput?.value || '');
    setTimeout(() => {
      searchInput?.focus();
      searchInput?.select();
    }, 20);
  }

  function closeSearch() {
    if (!searchModal || searchModal.hidden) return;
    searchModal.hidden = true;
    if (!state.isMobileMenuOpen) unlockBodyScroll();
    searchBtn?.focus({ preventScroll: true });
  }

  searchBtn?.addEventListener('click', openSearch);
  searchClose?.addEventListener('click', closeSearch);
  searchModal?.addEventListener('click', (e) => {
    if (e.target === searchModal) closeSearch();
  });
  searchInput?.addEventListener('input', (e) => renderSearch(e.target.value));
  searchInput?.addEventListener('keydown', (e) => {
    const rows = Array.from(searchResults?.querySelectorAll('.os-search-row') || []);
    if (!rows.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusedIdx = (focusedIdx + 1) % rows.length;
      rows.forEach((r, i) => r.classList.toggle('is-focused', i === focusedIdx));
      rows[focusedIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusedIdx = focusedIdx <= 0 ? rows.length - 1 : focusedIdx - 1;
      rows.forEach((r, i) => r.classList.toggle('is-focused', i === focusedIdx));
      rows[focusedIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && focusedIdx >= 0 && rows[focusedIdx]) {
      e.preventDefault();
      rows[focusedIdx].click();
    }
  });

  /* ---------- Global Keyboard, Resize & Document-Loaded Hooks ---------- */
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      if (document.body.dataset.view === 'editor' || document.body.dataset.view === 'processing') return;
      e.preventDefault();
      if (searchModal?.hidden) openSearch();
      else closeSearch();
    } else if (e.key === 'Escape') {
      if (searchModal && !searchModal.hidden) closeSearch();
      else if (state.isMobileMenuOpen) closeMobile({ restoreFocus: true });
      else if (state.activeMenu) closeAllMega({ restoreFocus: true });
    }
  });

  window.addEventListener('resize', () => {
    syncHeaderHeightVar();
    if (isDesktopViewport() && state.isMobileMenuOpen) closeMobile({ restoreFocus: false });
    if (!isDesktopViewport() && state.activeMenu) closeAllMega({ restoreFocus: false });
  });

  window.addEventListener('opensign:document-loaded', () => {
    closeAllMega({ restoreFocus: false });
    closeMobile({ restoreFocus: false });
    closeSearch();
  });

  syncHeaderHeightVar();
})();

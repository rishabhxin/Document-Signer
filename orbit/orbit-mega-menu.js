(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\x22/g, '&quot;');
  }

  const ORBIT_MENUS = {
    product: {
      columns: [
        {
          heading: 'MANAGE PEOPLE',
          items: [
            { title: 'HR Dashboard', desc: 'Daily snapshot of team, leave & payroll.', action: 'ws:dashboard' },
            { title: 'Employee Management', desc: 'Directory, profiles, org chart & CSV import.', action: 'ws:employees' },
            { title: 'Recruitment Tracking', desc: 'Openings, candidates & 6-stage pipeline.', action: 'ws:recruitment' },
            { title: 'Performance & KPI/KRA', desc: 'Goals, reviews, ratings & appraisals.', action: 'ws:performance' },
          ],
        },
        {
          heading: 'ATTENDANCE & LEAVE',
          items: [
            { title: 'Daily Attendance', desc: 'Manual marking, check-ins & overtime.', action: 'ws:attendance' },
            { title: 'Shift Management', desc: 'Day, flexible & night shift schedules.', action: 'ws:shifts' },
            { title: 'Leave Management', desc: 'Policies, balances, approvals & calendar.', action: 'ws:leave' },
            { title: 'Attendance Sheet Tool', desc: 'Classic monthly register PDF & Excel.', href: '../tools/attendance-sheet-generator/index.html' },
          ],
        },
        {
          heading: 'PAYROLL & COMPENSATION',
          items: [
            { title: 'Payroll Dashboard', desc: 'Monthly salary runs, LOP & adjustments.', action: 'ws:payroll' },
            { title: 'Salary & CTC Calculator', desc: 'Indian statutory EPF, ESI, PT & TDS estimates.', action: 'gen:ctc-calculator' },
            { title: 'Bulk Payslip Generator', desc: 'CSV upload to bulk PDF payslips in ZIP.', action: 'gen:bulk-payslip' },
            { title: 'Full & Final Settlement', desc: 'Notice pay, leave encashment & gratuity.', action: 'gen:fnf-calculator' },
          ],
        },
        {
          heading: 'HR GENERATORS',
          items: [
            { title: 'Payslip Generator', desc: 'Clean PDF salary slips in seconds.', action: 'gen:payslip-generator' },
            { title: 'Offer Letter Generator', desc: 'Branded PDF & DOCX job offer letters.', action: 'gen:offer-letter' },
            { title: 'Appointment Letter', desc: 'Formal employment appointment drafts.', action: 'gen:appointment-letter' },
            { title: 'Experience & Relieving', desc: 'Exit letters with reference numbers.', action: 'gen:experience-letter' },
          ],
        },
        {
          heading: 'DOCUMENTS & TEMPLATES',
          items: [
            { title: 'HR Document Library', desc: 'Saved letters, policies & employee docs.', action: 'ws:documents' },
            { title: 'HR Forms & Checklists', desc: 'Joining, exit, clearance & NDA forms.', action: 'ws:generators' },
            { title: 'HR Reports & Exports', desc: 'Employee, attendance, leave & payroll CSVs.', action: 'ws:reports' },
            { title: 'Sign via Open Sign', desc: 'Send generated HR PDFs to eSignature.', href: '../index.html' },
          ],
        },
      ],
      promo: {
        title: 'Free Browser HR Workspace',
        desc: 'No login, no employee accounts, no paid tiers. Open Orbit and start managing HR work right away.',
        cta: 'Open Orbit Workspace →',
        action: 'open',
      },
      footer: {
        left: [
          { label: 'Browse All 77 HR Generators', action: 'ws:generators' },
          { label: 'How Orbit Works', href: '#sec-how' },
        ],
        right: { label: 'Open Workspace →', action: 'open' },
      },
    },

    tools: {
      colsClass: 'cols-3',
      columns: [
        {
          heading: 'PAYROLL & SALARY TOOLS',
          items: [
            { title: 'Payslip Generator', desc: 'Create & download branded PDF salary slips.', action: 'gen:payslip-generator' },
            { title: 'Bulk Payslip Generator', desc: 'Import CSV & generate ZIP of PDF payslips.', action: 'gen:bulk-payslip' },
            { title: 'Salary Calculator', desc: 'Break down gross, deductions & net pay.', action: 'gen:salary-calculator' },
            { title: 'CTC Calculator', desc: 'Estimate annual CTC to monthly in-hand pay.', action: 'gen:ctc-calculator' },
            { title: 'Leave & Gratuity Calculators', desc: 'Leave balance, encashment & gratuity estimates.', action: 'gen:leave-balance-calc' },
          ],
        },
        {
          heading: 'EMPLOYEE LETTERS',
          items: [
            { title: 'Offer Letter Generator', desc: 'Editable offer letters with PDF/DOCX export.', action: 'gen:offer-letter' },
            { title: 'Appointment Letter Generator', desc: 'Complete terms, probation & CTC annexure.', action: 'gen:appointment-letter' },
            { title: 'Experience Letter Generator', desc: 'Tenure & role confirmation certificates.', action: 'gen:experience-letter' },
            { title: 'Relieving & Increment Letters', desc: 'Formal relieving, promotion & revision letters.', action: 'gen:relieving-letter' },
            { title: 'HR Document Templates', desc: 'NDAs, ID cards, forms & warning notices.', action: 'ws:generators' },
          ],
        },
        {
          heading: 'CLASSIC STANDALONE TOOLS',
          items: [
            { title: 'Classic Payslip Generator', desc: 'Standalone full-page Indian payslip tool.', href: '../payslip-generator.html' },
            { title: 'Classic Bulk Payslip Tool', desc: 'Standalone batch payslip CSV processor.', href: '../tools/bulk-payslip-generator/index.html' },
            { title: 'Attendance Sheet Generator', desc: 'Monthly attendance sheet PDF & Excel.', href: '../tools/attendance-sheet-generator/index.html' },
            { title: 'KPI & KRA Calculator', desc: 'Standalone weighted performance calculator.', href: '../tools/kpi-kra-calculator/index.html' },
          ],
        },
      ],
      promo: {
        title: '77 Built-in HR Generators',
        desc: 'Auto-fill directly from your Orbit Employee Directory, preview live, and export PDF or DOCX.',
        cta: 'Explore HR Generators →',
        action: 'ws:generators',
      },
      footer: {
        left: [{ label: 'Salary & Payroll Tools', action: 'ws:generators' }, { label: 'Letter Generators', action: 'ws:generators' }],
        right: { label: 'Open Generator Library →', action: 'ws:generators' },
      },
    },

    resources: {
      colsClass: 'cols-3',
      columns: [
        {
          heading: 'GUIDES & TEMPLATES',
          items: [
            { title: 'HR Guides', desc: 'Salary structure, CTC vs net pay & HR workflows.', href: '../articles/index.html' },
            { title: 'HR Templates', desc: 'Ready-to-use letters, policies & HR forms.', action: 'ws:generators' },
            { title: 'FAQs', desc: 'Answers on local storage, backups & payroll.', href: '#sec-faq' },
          ],
        },
        {
          heading: 'SUPPORT & UPDATES',
          items: [
            { title: 'Help Centre', desc: 'Reach the Open Sign support team.', href: '../contact.html' },
            { title: "What's New", desc: 'Latest Open Sign & Ordinary releases.', href: '../ordinary/whats-new.html' },
            { title: 'Browser-First Privacy', desc: 'How local IndexedDB keeps HR records private.', href: '#sec-benefits' },
          ],
        },
        {
          heading: 'OPEN SIGN ECOSYSTEM',
          items: [
            { title: 'Open Sign eSignature', desc: 'Sign PDFs locally in your browser.', href: '../index.html' },
            { title: 'Ordinary Workspace', desc: 'Team chat, whiteboard, docs & project boards.', href: '../ordinary/index.html' },
            { title: 'Invoice & Quotation Tools', desc: 'GST invoices & business quotation PDFs.', href: '../invoice-generator.html' },
          ],
        },
      ],
      promo: {
        title: 'Local-First & Zero Sign-Up',
        desc: 'Export a portable JSON backup anytime and restore on another browser in one click.',
        cta: 'Open Orbit Workspace →',
        action: 'open',
      },
      footer: {
        left: [{ label: 'Open Sign Articles', href: '../articles/index.html' }, { label: 'Contact Support', href: '../contact.html' }],
        right: { label: 'Open Workspace →', action: 'open' },
      },
    },

    about: {
      colsClass: 'cols-3',
      columns: [
        {
          heading: 'ORBIT',
          items: [
            { title: 'About Orbit', desc: 'Free, browser-based HR workspace for everyday work.', href: '#sec-value' },
            { title: 'Who Can Use Orbit?', desc: 'Built for HR pros, founders & small teams.', href: '#sec-who' },
          ],
        },
        {
          heading: 'OPEN SIGN',
          items: [
            { title: 'About Open Sign', desc: 'Privacy-first PDF signing & business utilities.', href: '../about.html' },
            { title: 'Privacy & Security', desc: 'Zero-retention local browser processing.', href: '../about.html#security' },
          ],
        },
        {
          heading: 'CONTACT',
          items: [
            { title: 'Contact Us', desc: 'Questions, feedback, or feature ideas.', href: '../contact.html' },
            { title: 'Open Sign Home', desc: 'Explore all free document tools.', href: '../index.html' },
          ],
        },
      ],
      promo: {
        title: 'HR work, all in one orbit.',
        desc: 'Free forever. No employee accounts or complicated setup.',
        cta: 'Open Orbit →',
        action: 'open',
      },
      footer: {
        left: [{ label: 'Open Sign Home', href: '../index.html' }, { label: 'Ordinary by Open Sign', href: '../ordinary/index.html' }],
        right: { label: 'Open Workspace →', action: 'open' },
      },
    },
  };

  let openKey = null;
  let timer = null;
  const isDesktopHover = () => window.innerWidth >= 1200 && window.matchMedia('(hover: hover)').matches;

  function renderPanel(key) {
    const panel = $('orb-mm-panel');
    const data = ORBIT_MENUS[key];
    if (!panel || !data) return;

    const colsHtml = data.columns.map((col) => `
      <div>
        <div class="orb-mm-col-head">${esc(col.heading)}</div>
        ${col.items.map((it) => `
          <a class="orb-mm-link" href="${esc(it.href || '#')}" ${it.action ? `data-orb-nav="${esc(it.action)}"` : ''} data-mm-close>
            <strong>${esc(it.title)}</strong>
            <span>${esc(it.desc)}</span>
          </a>`).join('')}
      </div>`).join('');

    const promo = data.promo;
    const promoHtml = `
      <a class="orb-mm-promo" href="${esc(promo.href || '#')}" ${promo.action ? `data-orb-nav="${esc(promo.action)}"` : ''} data-mm-close>
        <div style="padding:12px;background:#F3EBDD;border-bottom:1px solid #EAE6DE">
          <div style="background:#fff;border:1px solid #EAE6DE;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:6px">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;font-weight:700">
              <span>orbit<span style="color:#E88763">.</span></span>
              <span class="pill pill-sage" style="font-size:9px;padding:1px 6px">Free · Local</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px">
              <div style="padding:5px 4px;border-radius:6px;background:#F8E1D6;font-size:8.5px;font-weight:700;color:#C96C4E;text-align:center">People</div>
              <div style="padding:5px 4px;border-radius:6px;background:#E5EEE2;font-size:8.5px;font-weight:700;color:#345431;text-align:center">Payroll</div>
              <div style="padding:5px 4px;border-radius:6px;background:#FBF3DE;font-size:8.5px;font-weight:700;color:#7F5A10;text-align:center">77 Tools</div>
            </div>
          </div>
        </div>
        <div style="padding:13px 14px;display:flex;flex-direction:column;gap:4px">
          <strong style="font-size:14px">${esc(promo.title)}</strong>
          <span style="font-size:12px;color:var(--orb-text-2);line-height:1.45">${esc(promo.desc)}</span>
          <span style="margin-top:5px;font-size:12.5px;font-weight:700;color:var(--orb-accent-deep)">${esc(promo.cta)}</span>
        </div>
      </a>`;

    panel.innerHTML = `
      <div class="orb-mm-content">
        <div class="orb-mm-layout">
          <div class="orb-mm-cols ${data.colsClass || ''}">${colsHtml}</div>
          ${promoHtml}
        </div>
        <div class="orb-mm-foot">
          <div class="btn-row" style="gap:20px">
            ${(data.footer.left || []).map((l) => `<a href="${esc(l.href || '#')}" ${l.action ? `data-orb-nav="${esc(l.action)}"` : ''} data-mm-close>${esc(l.label)}</a>`).join('')}
          </div>
          <a href="${esc(data.footer.right.href || '#')}" ${data.footer.right.action ? `data-orb-nav="${esc(data.footer.right.action)}"` : ''} data-mm-close>${esc(data.footer.right.label)}</a>
        </div>
      </div>`;

    wireLinks(panel);
  }

  function renderMobileDrawer() {
    const scroll = $('orb-mob-lp-scroll');
    if (!scroll) return;
    const chev = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>`;
    scroll.innerHTML = Object.entries(ORBIT_MENUS).map(([key, sec], idx) => `
      <details class="orb-mob-acc"${idx === 0 ? ' open' : ''}>
        <summary><span>${key[0].toUpperCase() + key.slice(1)}</span>${chev}</summary>
        <div style="padding:4px 0 12px;display:flex;flex-direction:column;gap:10px">
          ${sec.columns.map((c) => `
            <div>
              <div class="orb-mm-col-head" style="padding:2px 4px 4px">${esc(c.heading)}</div>
              ${c.items.map((it) => `
                <a class="orb-mm-link" href="${esc(it.href || '#')}" ${it.action ? `data-orb-nav="${esc(it.action)}"` : ''} data-mm-close>
                  <strong>${esc(it.title)}</strong><span>${esc(it.desc)}</span>
                </a>`).join('')}
            </div>`).join('')}
        </div>
      </details>`).join('');
    wireLinks(scroll);
  }

  function wireLinks(container) {
    container.querySelectorAll('[data-mm-close]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const nav = el.dataset.orbNav;
        closeMenu();
        $('orb-mob-lp-drawer')?.classList.add('hidden');
        if (nav && window.__orbitOpenIntent) {
          e.preventDefault();
          window.__orbitOpenIntent(nav);
        }
      });
    });
  }

  function openMenu(key) {
    clearTimeout(timer);
    if (openKey !== key) { openKey = key; renderPanel(key); }
    $('orb-mm-panel')?.classList.add('is-open');
    $('orb-mm-scrim')?.classList.add('is-open');
    document.querySelectorAll('.orb-mm-trigger[data-orb-menu]').forEach((b) => {
      const on = b.dataset.orbMenu === key;
      b.classList.toggle('is-open', on);
      b.setAttribute('aria-expanded', String(on));
    });
  }

  function closeMenu() {
    clearTimeout(timer);
    openKey = null;
    $('orb-mm-panel')?.classList.remove('is-open');
    $('orb-mm-scrim')?.classList.remove('is-open');
    document.querySelectorAll('.orb-mm-trigger[data-orb-menu]').forEach((b) => {
      b.classList.remove('is-open');
      b.setAttribute('aria-expanded', 'false');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderMobileDrawer();
    document.querySelectorAll('.orb-mm-trigger[data-orb-menu]').forEach((btn) => {
      const key = btn.dataset.orbMenu;
      btn.addEventListener('mouseenter', () => { if (isDesktopHover()) openMenu(key); });
      btn.addEventListener('mouseleave', () => { if (isDesktopHover()) timer = setTimeout(closeMenu, 140); });
      btn.addEventListener('click', (e) => { e.stopPropagation(); if (openKey === key) closeMenu(); else openMenu(key); });
    });
    const panel = $('orb-mm-panel');
    panel?.addEventListener('mouseenter', () => { if (isDesktopHover()) clearTimeout(timer); });
    panel?.addEventListener('mouseleave', () => { if (isDesktopHover()) timer = setTimeout(closeMenu, 140); });
    $('orb-mm-scrim')?.addEventListener('click', closeMenu);
    $('orb-lp-mob-btn')?.addEventListener('click', () => { closeMenu(); $('orb-mob-lp-drawer')?.classList.remove('hidden'); });
    $('orb-mob-lp-close')?.addEventListener('click', () => $('orb-mob-lp-drawer')?.classList.add('hidden'));
    document.addEventListener('click', (e) => { if (openKey && !e.target.closest('#orb-mm-header')) closeMenu(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); $('orb-mob-lp-drawer')?.classList.add('hidden'); } });
  });
})();

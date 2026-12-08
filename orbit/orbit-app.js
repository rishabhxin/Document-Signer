(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const E = window.OrbitEngine;
  const G = window.OrbitGenerators;
  if (!E || !G) return;

  const state = {
    ws: null,
    allWorkspaces: [],
    activeMod: 'dashboard',
    activeGenId: null,
    genCat: 'all',
    genSearch: '',
    empSearch: '',
    empDept: '',
    empStatus: '',
    empSort: 'name',
    attDate: E.todayIso(),
    pendingIntent: null,
    bulkRows: [],
    bulkErrors: [],
  };

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;')
      .replace(/\x27/g, '&#39;');
  }

  function toast(msg) {
    const el = $('orb-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
  }

  function money(n) {
    const sym = state.ws?.payrollConfig?.currencySymbol || '₹';
    return `${sym}${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
  }

  function empFullName(id) {
    const e = (state.ws?.employees || []).find((x) => x.id === id);
    return e ? `${e.firstName} ${e.lastName}`.trim() : 'Employee';
  }

  async function save(activityText = '') {
    if (!state.ws) return;
    if (activityText) {
      if (!Array.isArray(state.ws.activities)) state.ws.activities = [];
      state.ws.activities.unshift({ id: E.uid('act'), text: activityText, at: Date.now() });
      if (state.ws.activities.length > 200) state.ws.activities.length = 200;
    }
    await E.saveWorkspace(state.ws);
    state.allWorkspaces = await E.listWorkspaces();
    window.__orbitSearch?.onWorkspaceChanged?.(state.ws);
  }

  function dlCsv(filename, lines) {
    E.downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), filename);
  }

  /* =========================================================================
     1. LANDING ENTRY & DIRECT WORKSPACE LAUNCH (ZERO LOGIN!)
     ========================================================================= */
  async function handleOpenIntent(intent = 'open') {
    state.allWorkspaces = await E.listWorkspaces();
    const activeId = E.getActiveWsId();
    let ws = activeId ? state.allWorkspaces.find((w) => w.id === activeId) : state.allWorkspaces[0];

    let targetMod = 'dashboard';
    let targetGen = null;
    if (intent.startsWith('ws:')) targetMod = intent.slice(3);
    else if (intent.startsWith('gen:')) { targetMod = 'generators'; targetGen = intent.slice(4); }

    if (!ws) {
      state.pendingIntent = { mod: targetMod, genId: targetGen };
      openFirstVisitSetup();
      return;
    }
    enterWorkspace(ws, targetMod, targetGen);
  }

  function openFirstVisitSetup() {
    $('orb-setup-overlay')?.classList.remove('hidden');
    $('setup-org-name')?.focus();
  }

  function enterWorkspace(ws, mod = 'dashboard', genId = null) {
    state.ws = ws;
    state.activeMod = mod || 'dashboard';
    state.activeGenId = genId || null;
    E.setActiveWsId(ws.id);

    $('orb-setup-overlay')?.classList.add('hidden');
    $('orb-landing-view')?.classList.add('hidden');
    $('orb-workspace-view')?.classList.remove('hidden');
    document.body.classList.add('orb-ws-lock');

    window.__orbitSearch?.onWorkspaceChanged?.(ws);
    syncWorkspaceChrome();
    renderActiveView();
  }

  function backToLanding() {
    $('orb-workspace-view')?.classList.add('hidden');
    $('orb-setup-overlay')?.classList.add('hidden');
    $('orb-landing-view')?.classList.remove('hidden');
    document.body.classList.remove('orb-ws-lock');
  }

  function syncWorkspaceChrome() {
    const ws = state.ws;
    if (!ws) return;

    $('orb-sample-banner')?.classList.toggle('hidden', !ws.isSample);
    const hr = new Date().getHours();
    const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    if ($('orb-ws-greeting')) $('orb-ws-greeting').textContent = `${greet}, ${ws.hrName || 'HR Manager'}.`;
    if ($('orb-ws-date')) $('orb-ws-date').textContent = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    if ($('orb-mob-org-name')) $('orb-mob-org-name').textContent = ws.orgName;

    // Org Switcher
    const sw = $('orb-org-switcher');
    if (sw) {
      sw.innerHTML = state.allWorkspaces.map((w) => `<option value="${esc(w.id)}"${w.id === ws.id ? ' selected' : ''}>${esc(w.orgName)}</option>`).join('') + `<option value="__new__">+ New Local Workspace…</option>`;
    }

    // Sidebar active state & live counts
    document.querySelectorAll('.orb-sb-item[data-mod]').forEach((b) => {
      const isGenDirect = b.dataset.genId;
      const active = isGenDirect
        ? (state.activeMod === 'generators' && state.activeGenId === isGenDirect)
        : (b.dataset.mod === state.activeMod && !b.dataset.genId);
      b.classList.toggle('active', active);
    });
    document.querySelectorAll('.orb-mob-nav-btn[data-mod]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mod === state.activeMod);
    });

    if ($('orb-b-emp')) $('orb-b-emp').textContent = String((ws.employees || []).filter((e) => e.status !== 'Archived').length);
    if ($('orb-b-leave')) $('orb-b-leave').textContent = String((ws.leaveRequests || []).filter((l) => l.status === 'Pending').length);
    if ($('orb-b-gen')) $('orb-b-gen').textContent = String(G.GENERATORS.length);
    if ($('orb-b-rec')) $('orb-b-rec').textContent = String((ws.candidates || []).length);

    const unread = (ws.notifications || []).filter((n) => !n.read).length;
    $('orb-notif-dot')?.classList.toggle('hidden', unread === 0);
  }

  function switchMod(mod, genId = null) {
    state.activeMod = mod;
    state.activeGenId = genId;
    $('orb-sidebar')?.classList.remove('is-tablet-open');
    $('orb-sb-backdrop')?.classList.add('hidden');
    $('orb-mob-more-sheet')?.classList.add('hidden');
    if (mod === 'generators' && genId && state.ws?.id) {
      const g = G.GENERATORS.find((x) => x.id === genId);
      if (g) window.__orbitSearch?.recordUsage?.(state.ws.id, { id: `gen:${g.id}`, title: g.name, category: 'generators', action: { type: 'generator', genId: g.id } });
    }
    syncWorkspaceChrome();
    renderActiveView();
  }

  /* =========================================================================
     2. WORKSPACE VIEWS
     ========================================================================= */
  function renderActiveView() {
    const vp = $('orb-ws-viewport');
    if (!vp || !state.ws) return;
    const m = state.activeMod;
    if (m === 'dashboard') renderDashboard(vp);
    else if (m === 'company') renderCompanyProfile(vp);
    else if (m === 'orgchart') renderOrgChart(vp);
    else if (m === 'employees' || m === 'records') renderEmployees(vp);
    else if (m === 'departments') renderDepartments(vp);
    else if (m === 'attendance' || m === 'att-calendar') renderAttendance(vp);
    else if (m === 'shifts') renderShifts(vp);
    else if (m === 'timesheets') renderTimesheets(vp);
    else if (m === 'leave') renderLeave(vp);
    else if (m === 'payroll') renderPayroll(vp);
    else if (m === 'generators') renderGeneratorsModule(vp);
    else if (m === 'recruitment') renderRecruitment(vp);
    else if (m === 'performance') renderPerformance(vp);
    else if (m === 'documents') renderDocuments(vp);
    else if (m === 'reports') renderReports(vp);
    else if (m === 'settings') renderSettings(vp);
    else if (m === 'search') window.__orbitSearch?.renderFullResultsPage?.(vp);
    else renderDashboard(vp);
  }

  /* ---------- DASHBOARD (6 REAL-DATA SUMMARY CARDS + 7 WIDGETS) ---------- */
  function renderDashboard(vp) {
    const ws = state.ws;
    const today = E.todayIso();
    const emps = (ws.employees || []).filter((e) => e.status !== 'Archived');
    const attToday = (ws.attendance || []).filter((a) => a.date === today);
    const present = attToday.filter((a) => a.status === 'Present' || a.status === 'Half Day').length;
    const lateCnt = attToday.filter((a) => a.late).length;
    const onLeave = attToday.filter((a) => a.status === 'On Leave').length;
    const absent = Math.max(0, emps.length - present - onLeave);
    const pendLeaves = (ws.leaveRequests || []).filter((l) => l.status === 'Pending');
    const pendReimb = (ws.reimbursements || []).filter((r) => r.status === 'Pending');
    const totalPend = pendLeaves.length + pendReimb.length;

    const thisMonth = today.slice(5, 7);
    const upcomingBdays = emps.filter((e) => e.dob && e.dob.slice(5, 7) === thisMonth);
    const latestRun = (ws.payrollRuns || [])[0];

    vp.innerHTML = `
      <!-- 6 REAL-DATA SUMMARY CARDS -->
      <div class="orb-kpi-grid-6">
        <button type="button" class="orb-kpi is-peach" data-go="employees">
          <span>Total Employees</span><strong>${emps.length}</strong><small>${(ws.departments || []).length} departments</small>
        </button>
        <button type="button" class="orb-kpi is-sage" data-go="attendance">
          <span>Present Today</span><strong>${present}</strong><small>${lateCnt} late · ${absent} unmarked</small>
        </button>
        <button type="button" class="orb-kpi is-cream" data-go="leave">
          <span>On Leave</span><strong>${onLeave}</strong><small>${(ws.leavePolicies || []).length} leave types</small>
        </button>
        <button type="button" class="orb-kpi is-mustard" data-go="leave">
          <span>Pending Requests</span><strong>${totalPend}</strong><small>${pendLeaves.length} leave · ${pendReimb.length} claims</small>
        </button>
        <button type="button" class="orb-kpi" data-go="employees">
          <span>Upcoming Birthdays</span><strong>${upcomingBdays.length}</strong><small>This month</small>
        </button>
        <button type="button" class="orb-kpi is-pink" data-go="payroll">
          <span>Payroll Overview</span><strong style="font-size:17px">${latestRun ? money(latestRun.totalNet) : 'No Run'}</strong><small>${latestRun ? esc(latestRun.period) : 'Ready to calculate'}</small>
        </button>
      </div>

      <div class="orb-dash-grid">
        <div class="orb-col-stack">
          <!-- Widget 1: Attendance Overview -->
          <div class="orb-widget">
            <div class="orb-w-head"><span class="orb-w-title">Attendance Overview (${today})</span><button type="button" class="btn btn-secondary btn-xs" data-go="attendance">Mark Attendance</button></div>
            ${emps.length ? `
              <div style="display:flex;flex-direction:column;gap:9px">
                <div class="orb-bar-row"><span>Present</span><div class="orb-bar-track"><div class="orb-bar-fill is-sage" style="width:${Math.round((present / emps.length) * 100)}%"></div></div><strong>${present}</strong></div>
                <div class="orb-bar-row"><span>Absent / Unmarked</span><div class="orb-bar-track"><div class="orb-bar-fill" style="width:${Math.round((absent / emps.length) * 100)}%"></div></div><strong>${absent}</strong></div>
                <div class="orb-bar-row"><span>Late Arrivals</span><div class="orb-bar-track"><div class="orb-bar-fill is-mustard" style="width:${Math.round((lateCnt / emps.length) * 100)}%"></div></div><strong>${lateCnt}</strong></div>
                <div class="orb-bar-row"><span>On Leave</span><div class="orb-bar-track"><div class="orb-bar-fill" style="background:var(--orb-pink-ink);width:${Math.round((onLeave / emps.length) * 100)}%"></div></div><strong>${onLeave}</strong></div>
              </div>` : `<div class="orb-empty">${window.OrbitIllustrations?.empty || ''}<div>No employees added yet. Add your team to start marking attendance.</div><button type="button" class="btn btn-primary btn-sm" id="dash-add-first-emp">+ Add Employee</button></div>`}
          </div>

          <!-- Widget 2: Employee Directory Preview -->
          <div class="orb-widget">
            <div class="orb-w-head">
              <span class="orb-w-title">Employee Directory Preview</span>
              <div class="btn-row"><button type="button" class="btn btn-secondary btn-xs" data-go="employees">View All</button><button type="button" class="btn btn-primary btn-xs" id="dash-add-emp-btn">+ Add Employee</button></div>
            </div>
            ${emps.length ? `
              <div class="orb-table-wrap">
                <table class="orb-table">
                  <thead><tr><th>Employee</th><th>Department</th><th>Designation</th><th>Joining Date</th></tr></thead>
                  <tbody>
                    ${emps.slice(0, 5).map((e) => `<tr><td><strong>${esc(e.firstName)} ${esc(e.lastName)}</strong> <span class="hint">${esc(e.code)}</span></td><td>${esc(e.department)}</td><td>${esc(e.designation)}</td><td>${esc(e.joiningDate || '—')}</td></tr>`).join('')}
                  </tbody>
                </table>
              </div>` : '<span class="hint">Your employee records will appear here once added.</span>'}
          </div>

          <!-- Widget 4: Pending HR Activities -->
          <div class="orb-widget">
            <div class="orb-w-head"><span class="orb-w-title">Pending HR Activities</span><span class="pill pill-mustard">${totalPend} open</span></div>
            ${totalPend ? `
              <div class="form-stack" style="gap:8px">
                ${pendLeaves.map((lr) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;background:var(--orb-ws-bg);flex-wrap:wrap">
                    <div><strong style="font-size:13px">${esc(empFullName(lr.employeeId))}</strong><div class="hint">${esc(lr.type)} Leave · ${esc(lr.startDate)} (${lr.days}d)</div></div>
                    <div class="btn-row"><button type="button" class="btn btn-sage btn-xs" data-lr-dec="Approved" data-lr-id="${lr.id}">Approve</button><button type="button" class="btn btn-danger-soft btn-xs" data-lr-dec="Rejected" data-lr-id="${lr.id}">Reject</button></div>
                  </div>`).join('')}
                ${pendReimb.map((rb) => `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 11px;border-radius:10px;background:var(--orb-ws-bg);flex-wrap:wrap">
                    <div><strong style="font-size:13px">${esc(empFullName(rb.employeeId))}</strong><div class="hint">Expense Claim · ${esc(rb.category)} · ${money(rb.amount)}</div></div>
                    <button type="button" class="btn btn-sage btn-xs" data-rb-app="${rb.id}">Approve</button>
                  </div>`).join('')}
              </div>` : '<span class="hint">No pending leave or reimbursement requests.</span>'}
          </div>
        </div>

        <div class="orb-col-stack">
          <!-- Widget 6: Quick HR Generators -->
          <div class="orb-widget">
            <div class="orb-w-head"><span class="orb-w-title">Quick HR Generators</span><button type="button" class="btn btn-secondary btn-xs" data-go="generators">All 77 →</button></div>
            <div class="two-col" style="gap:8px">
              <button type="button" class="btn btn-primary btn-sm" data-open-gen="payslip-generator">Create Payslip</button>
              <button type="button" class="btn btn-peach btn-sm" data-open-gen="offer-letter">Offer Letter</button>
              <button type="button" class="btn btn-secondary btn-sm" data-open-gen="ctc-calculator">Calculate CTC</button>
              <button type="button" class="btn btn-secondary btn-sm" data-open-gen="experience-letter">Experience Letter</button>
            </div>
          </div>

          <!-- Widget 5: Payroll Overview -->
          <div class="orb-widget">
            <div class="orb-w-head"><span class="orb-w-title">Payroll Overview</span><button type="button" class="btn btn-secondary btn-xs" data-go="payroll">Open</button></div>
            ${latestRun ? `
              <div style="padding:12px;border-radius:11px;background:var(--orb-pink);color:var(--orb-pink-ink)">
                <div style="font-size:11.5px;font-weight:600">${esc(latestRun.period)}</div>
                <div style="font-family:var(--orb-font-head);font-size:21px;font-weight:800;margin-top:2px">${money(latestRun.totalNet)}</div>
                <div style="font-size:11.5px;margin-top:3px">Gross: ${money(latestRun.totalGross)} · ${latestRun.payslips.length} payslips ready</div>
              </div>` : '<span class="hint">No payroll run calculated yet. Open Payroll to run this month\'s salaries.</span>'}
          </div>

          <!-- Widget 3: Upcoming Events -->
          <div class="orb-widget">
            <div class="orb-w-head"><span class="orb-w-title">Upcoming Events</span></div>
            <div class="form-stack" style="gap:6px;font-size:12.5px">
              ${(ws.holidays || []).slice(0, 3).map((h) => `<div style="display:flex;justify-content:space-between;padding:7px 9px;border-radius:9px;background:var(--orb-sage-soft);color:var(--orb-sage-ink)"><strong>${esc(h.name)}</strong><span>${esc(h.date)}</span></div>`).join('')}
              ${upcomingBdays.map((e) => `<div style="display:flex;justify-content:space-between;padding:7px 9px;border-radius:9px;background:var(--orb-cream)"><span>🎂 ${esc(e.firstName)} ${esc(e.lastName)}</span><span class="hint">${esc(e.dob.slice(5))}</span></div>`).join('')}
            </div>
          </div>

          <!-- Widget 7: Recent Activity -->
          <div class="orb-widget">
            <div class="orb-w-head"><span class="orb-w-title">Recent Activity</span></div>
            <div class="form-stack" style="gap:6px;font-size:12px">
              ${(ws.activities || []).slice(0, 5).map((a) => `<div style="padding-bottom:6px;border-bottom:1px solid var(--orb-border)">${esc(a.text)} <span class="hint">· ${new Date(a.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>`).join('')}
            </div>
          </div>
        </div>
      </div>`;

    vp.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => switchMod(b.dataset.go)));
    vp.querySelectorAll('[data-open-gen]').forEach((b) => b.addEventListener('click', () => switchMod('generators', b.dataset.openGen)));
    $('dash-add-first-emp')?.addEventListener('click', () => openEmployeeModal());
    $('dash-add-emp-btn')?.addEventListener('click', () => openEmployeeModal());
    vp.querySelectorAll('[data-lr-dec]').forEach((b) => b.addEventListener('click', async () => { await decideLeave(b.dataset.lrId, b.dataset.lrDec); renderActiveView(); }));
    vp.querySelectorAll('[data-rb-app]').forEach((b) => b.addEventListener('click', async () => {
      const r = ws.reimbursements.find((x) => x.id === b.dataset.rbApp);
      if (r) { r.status = 'Approved'; await save(`Approved ${r.category} claim (${money(r.amount)})`); renderActiveView(); }
    }));
  }

  /* ---------- EMPLOYEE MANAGEMENT (DIRECTORY, SORT, 5-TAB PROFILE, CSV) ---------- */
  function renderEmployees(vp) {
    const ws = state.ws;
    const all = ws.employees || [];
    const list = all.filter((e) => {
      if (state.empStatus ? e.status !== state.empStatus : e.status === 'Archived') return false;
      if (state.empDept && e.department !== state.empDept) return false;
      const q = state.empSearch.toLowerCase();
      if (q && !`${e.firstName} ${e.lastName} ${e.code} ${e.email} ${e.designation} ${e.department}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => state.empSort === 'date' ? String(b.joiningDate || '').localeCompare(String(a.joiningDate || '')) : `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));

    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">Employee Directory</h2><p class="hint">Manage employee profiles, compensation, documents &amp; history locally in your browser.</p></div>
        <div class="btn-row">
          <label class="btn btn-secondary btn-sm" style="cursor:pointer">Import CSV<input type="file" id="emp-csv-in" accept=".csv" class="hidden" /></label>
          <button type="button" class="btn btn-secondary btn-sm" id="emp-csv-out">Export CSV</button>
          <button type="button" class="btn btn-primary btn-sm" id="emp-add-btn">+ Add Employee</button>
        </div>
      </div>

      <div class="btn-row">
        <input type="search" id="emp-q" class="input input-sm" style="max-width:250px" placeholder="Search name, ID, role…" value="${esc(state.empSearch)}" />
        <select id="emp-dept" class="select select-sm"><option value="">All Departments</option>${(ws.departments || []).map((d) => `<option value="${esc(d)}"${d === state.empDept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>
        <select id="emp-status" class="select select-sm"><option value="">Active Employees</option><option value="Active"${state.empStatus === 'Active' ? ' selected' : ''}>Active Only</option><option value="Probation"${state.empStatus === 'Probation' ? ' selected' : ''}>Probation</option><option value="Archived"${state.empStatus === 'Archived' ? ' selected' : ''}>Archived</option></select>
        <select id="emp-sort" class="select select-sm"><option value="name"${state.empSort === 'name' ? ' selected' : ''}>Sort: Name</option><option value="date"${state.empSort === 'date' ? ' selected' : ''}>Sort: Newest Joined</option></select>
      </div>

      ${list.length ? `
        <div class="orb-table-wrap">
          <table class="orb-table">
            <thead><tr><th>Employee</th><th>ID</th><th>Department</th><th>Designation</th><th>Joining Date</th><th>CTC</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${list.map((e) => `
                <tr>
                  <td><div style="display:flex;align-items:center;gap:9px"><span class="orb-avatar" style="width:30px;height:30px;font-size:11px">${esc((e.firstName[0] || '') + (e.lastName[0] || ''))}</span><div><strong>${esc(e.firstName)} ${esc(e.lastName)}</strong><div class="hint">${esc(e.email || e.phone || '')}</div></div></div></td>
                  <td><code>${esc(e.code)}</code></td>
                  <td>${esc(e.department)}</td>
                  <td>${esc(e.designation)}</td>
                  <td>${esc(e.joiningDate || '—')}</td>
                  <td><strong>${money(e.annualCtc)}</strong></td>
                  <td><span class="pill ${e.status === 'Active' ? 'pill-sage' : e.status === 'Archived' ? 'pill-cream' : 'pill-mustard'}">${esc(e.status)}</span></td>
                  <td><div class="btn-row"><button type="button" class="btn btn-secondary btn-xs" data-prof="${e.id}">Profile</button><button type="button" class="btn btn-ghost btn-xs" data-edit-emp="${e.id}">Edit</button></div></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>` : `<div class="orb-empty">${window.OrbitIllustrations?.empty || ''}<div>No employees found.</div><button type="button" class="btn btn-primary btn-sm" id="emp-empty-add">+ Add Employee</button></div>`}`;

    $('emp-q')?.addEventListener('input', (e) => { state.empSearch = e.target.value; renderEmployees(vp); });
    $('emp-dept')?.addEventListener('change', (e) => { state.empDept = e.target.value; renderEmployees(vp); });
    $('emp-status')?.addEventListener('change', (e) => { state.empStatus = e.target.value; renderEmployees(vp); });
    $('emp-sort')?.addEventListener('change', (e) => { state.empSort = e.target.value; renderEmployees(vp); });
    $('emp-add-btn')?.addEventListener('click', () => openEmployeeModal());
    $('emp-empty-add')?.addEventListener('click', () => openEmployeeModal());
    vp.querySelectorAll('[data-prof]').forEach((b) => b.addEventListener('click', () => openEmployeeProfile(b.dataset.prof)));
    vp.querySelectorAll('[data-edit-emp]').forEach((b) => b.addEventListener('click', () => openEmployeeModal(b.dataset.editEmp)));

    $('emp-csv-out')?.addEventListener('click', () => {
      const rows = ['Code,FirstName,LastName,Email,Phone,Department,Designation,JoiningDate,AnnualCTC,Status', ...all.map((e) => [e.code, e.firstName, e.lastName, e.email, e.phone, e.department, e.designation, e.joiningDate, e.annualCtc, e.status].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))];
      dlCsv('orbit-employees.csv', rows);
    });

    $('emp-csv-in')?.addEventListener('change', async (ev) => {
      const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return;
      const lines = (await f.text()).split(/\r?\n/).filter((l) => l.trim());
      let added = 0;
      for (let i = 1; i < lines.length; i++) {
        const [code, fn, ln, email, phone, dept, desig, join, ctc] = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        if (!fn) continue;
        ws.employees.push({
          id: E.uid('e'), code: code || `EMP-${String(ws.employees.length + 1).padStart(3, '0')}`,
          firstName: fn, lastName: ln || '', email: email || '', phone: phone || '', department: dept || ws.departments[0] || 'General',
          designation: desig || 'Associate', joiningDate: join || E.todayIso(), annualCtc: Number(ctc) || 600000,
          type: 'Full-Time', status: 'Active', leaveBalances: { EL: 18, CL: 8, SL: 10, CO: 0 }, history: [{ date: E.todayIso(), event: 'Imported via CSV' }],
        });
        added++;
      }
      await save(`Imported ${added} employee(s) from CSV`);
      syncWorkspaceChrome();
      renderEmployees(vp);
      toast(`Imported ${added} employee(s).`);
    });
  }

  function openEmployeeProfile(empId, tab = 'personal') {
    const ws = state.ws;
    const emp = ws.employees.find((x) => x.id === empId);
    if (!emp) return;
    const slip = E.calculateSalary(emp, ws.payrollConfig);
    const docs = (ws.generatedDocs || []).filter((d) => d.employeeId === emp.id || d.title.includes(emp.firstName));

    const tabs = [['personal', 'Personal'], ['employment', 'Employment'], ['comp', 'Compensation'], ['docs', 'Documents'], ['history', 'History']];
    let bodyHtml = '';
    if (tab === 'personal') {
      bodyHtml = `<div class="two-col" style="font-size:13px"><div><strong>Full Name:</strong> ${esc(emp.firstName)} ${esc(emp.lastName)}</div><div><strong>DOB:</strong> ${esc(emp.dob || '—')}</div><div><strong>Email:</strong> ${esc(emp.email || '—')}</div><div><strong>Phone:</strong> ${esc(emp.phone || '—')}</div><div><strong>Address:</strong> ${esc(emp.address || '—')}</div><div><strong>Emergency Contact:</strong> ${esc(emp.emergencyContact || '—')}</div></div>`;
    } else if (tab === 'employment') {
      bodyHtml = `<div class="two-col" style="font-size:13px"><div><strong>Employee ID:</strong> ${esc(emp.code)}</div><div><strong>Department:</strong> ${esc(emp.department)}</div><div><strong>Designation:</strong> ${esc(emp.designation)}</div><div><strong>Manager:</strong> ${esc(emp.manager || '—')}</div><div><strong>Joining Date:</strong> ${esc(emp.joiningDate || '—')}</div><div><strong>Type:</strong> ${esc(emp.type || 'Full-Time')}</div><div><strong>Location:</strong> ${esc(emp.location || 'Office')}</div><div><strong>Status:</strong> ${esc(emp.status)}</div></div>`;
    } else if (tab === 'comp') {
      bodyHtml = `<div class="two-col" style="font-size:13px"><div><strong>Annual CTC:</strong> ${money(emp.annualCtc)}</div><div><strong>Monthly Gross:</strong> ${money(slip.grossPay)}</div><div><strong>Basic:</strong> ${money(slip.earnings.basic)}</div><div><strong>HRA:</strong> ${money(slip.earnings.hra)}</div><div><strong>Special Allowance:</strong> ${money(slip.earnings.special)}</div><div><strong>Est. Net Pay:</strong> <strong>${money(slip.netPay)}</strong></div></div><p class="hint">Estimated deductions based on configured payroll settings.</p>`;
    } else if (tab === 'docs') {
      bodyHtml = `<div class="form-stack">${docs.length ? docs.map((d) => `<div style="display:flex;justify-content:space-between;padding:8px 10px;border-radius:9px;background:var(--orb-ws-bg)"><strong>${esc(d.title)}</strong><span class="hint">${esc(d.date)}</span></div>`).join('') : '<span class="hint">No generated documents saved for this employee yet.</span>'}<div class="btn-row"><button type="button" class="btn btn-primary btn-xs" id="prof-gen-ps">Generate Payslip</button><button type="button" class="btn btn-peach btn-xs" id="prof-gen-exp">Experience Letter</button></div></div>`;
    } else {
      bodyHtml = `<div class="form-stack">${(emp.history || []).map((h) => `<div style="padding:7px 10px;border-radius:9px;background:var(--orb-ws-bg);font-size:12.5px"><strong>${esc(h.date)}</strong> · ${esc(h.event)}</div>`).join('') || '<span class="hint">No history entries yet.</span>'}</div>`;
    }

    $('m-prof-body').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:12px"><span class="orb-avatar" style="width:44px;height:44px;font-size:15px">${esc((emp.firstName[0] || '') + (emp.lastName[0] || ''))}</span><div><h3 style="font-size:17px">${esc(emp.firstName)} ${esc(emp.lastName)}</h3><div class="hint">${esc(emp.code)} · ${esc(emp.designation)}</div></div></div>
        <button type="button" class="btn btn-danger-soft btn-xs" id="prof-archive">${emp.status === 'Archived' ? 'Restore Active' : 'Archive Employee'}</button>
      </div>
      <div class="orb-tabs">${tabs.map(([k, l]) => `<button type="button" class="orb-tab-btn${k === tab ? ' active' : ''}" data-ptab="${k}">${l}</button>`).join('')}</div>
      <div>${bodyHtml}</div>`;

    $('m-prof-body').querySelectorAll('[data-ptab]').forEach((b) => b.addEventListener('click', () => openEmployeeProfile(empId, b.dataset.ptab)));
    $('prof-gen-ps')?.addEventListener('click', () => { $('orb-modal-profile').classList.add('hidden'); switchMod('generators', 'payslip-generator'); });
    $('prof-gen-exp')?.addEventListener('click', () => { $('orb-modal-profile').classList.add('hidden'); switchMod('generators', 'experience-letter'); });
    $('prof-archive')?.addEventListener('click', async () => {
      emp.status = emp.status === 'Archived' ? 'Active' : 'Archived';
      emp.history = emp.history || [];
      emp.history.unshift({ date: E.todayIso(), event: `Status changed to ${emp.status}` });
      await save(`${emp.status === 'Archived' ? 'Archived' : 'Restored'} ${emp.firstName} ${emp.lastName}`);
      $('orb-modal-profile').classList.add('hidden');
      syncWorkspaceChrome();
      renderActiveView();
    });
    $('orb-modal-profile')?.classList.remove('hidden');
  }

  /* ---------- COMPANY, ORG CHART, DEPARTMENTS ---------- */
  function renderCompanyProfile(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head"><div><h2 style="font-family:var(--orb-font-head);font-size:20px">Company Profile</h2><p class="hint">Used automatically to brand generated payslips, letters &amp; HR forms.</p></div></div>
      <div class="orb-widget" style="max-width:720px">
        <div class="two-col">
          <div><label class="field-label">Organisation Name</label><input id="cp-name" class="input" value="${esc(ws.orgName)}" /></div>
          <div><label class="field-label">HR Manager / Signatory Name</label><input id="cp-hr" class="input" value="${esc(ws.hrName)}" /></div>
          <div><label class="field-label">Country</label><input id="cp-country" class="input" value="${esc(ws.country)}" /></div>
          <div><label class="field-label">Financial Year</label><input id="cp-fy" class="input" value="${esc(ws.financialYear)}" /></div>
        </div>
        <div><label class="field-label">Registered Office Address</label><input id="cp-addr" class="input" value="${esc(ws.address || '')}" placeholder="Street, City, State, PIN" /></div>
        <div>
          <label class="field-label">Organisation Logo (Optional — embedded in PDFs)</label>
          <div class="btn-row">
            <label class="btn btn-secondary btn-sm" style="cursor:pointer">Upload PNG / JPG<input type="file" id="cp-logo-in" accept="image/png,image/jpeg" class="hidden" /></label>
            ${ws.logoDataUrl ? `<img src="${ws.logoDataUrl}" alt="Organisation logo" style="height:34px;border-radius:6px;border:1px solid var(--orb-border)" /><button type="button" class="btn btn-ghost btn-xs" id="cp-logo-rm">Remove</button>` : '<span class="hint">No logo uploaded</span>'}
          </div>
        </div>
        <button type="button" class="btn btn-primary" style="width:fit-content" id="cp-save">Save Company Profile</button>
      </div>`;

    $('cp-logo-in')?.addEventListener('change', (ev) => {
      const f = ev.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = async () => { ws.logoDataUrl = r.result; await save('Updated organisation logo'); renderCompanyProfile(vp); toast('Logo saved locally.'); };
      r.readAsDataURL(f);
    });
    $('cp-logo-rm')?.addEventListener('click', async () => { ws.logoDataUrl = ''; await save('Removed organisation logo'); renderCompanyProfile(vp); });
    $('cp-save')?.addEventListener('click', async () => {
      ws.orgName = $('cp-name').value.trim() || ws.orgName;
      ws.hrName = $('cp-hr').value.trim() || ws.hrName;
      ws.country = $('cp-country').value.trim() || ws.country;
      ws.financialYear = $('cp-fy').value.trim() || ws.financialYear;
      ws.address = $('cp-addr').value.trim();
      await save('Updated Company Profile');
      syncWorkspaceChrome();
      toast('Company profile saved.');
    });
  }

  function renderOrgChart(vp) {
    const ws = state.ws;
    const byDept = {};
    (ws.employees || []).filter((e) => e.status !== 'Archived').forEach((e) => {
      const d = e.department || 'General';
      if (!byDept[d]) byDept[d] = [];
      byDept[d].push(e);
    });
    vp.innerHTML = `
      <div class="orb-w-head"><div><h2 style="font-family:var(--orb-font-head);font-size:20px">Organisation Chart</h2><p class="hint">Department structure and reporting lines across ${esc(ws.orgName)}.</p></div></div>
      <div class="orb-widget" style="align-items:center;text-align:center">
        <div style="padding:14px 24px;border-radius:14px;background:var(--orb-peach);border:1px solid var(--orb-accent)"><strong>${esc(ws.orgName)}</strong><div class="hint">${esc(ws.hrName)} · HR &amp; Operations</div></div>
        <div class="orb-grid-3" style="width:100%;text-align:left;margin-top:8px">
          ${Object.entries(byDept).map(([d, list]) => `
            <div style="padding:14px;border-radius:12px;background:var(--orb-ws-bg);border:1px solid var(--orb-border);display:flex;flex-direction:column;gap:8px">
              <div style="display:flex;justify-content:space-between"><strong>${esc(d)}</strong><span class="pill pill-sage">${list.length}</span></div>
              ${list.map((e) => `<div style="padding:7px 9px;border-radius:8px;background:#fff;border:1px solid var(--orb-border);font-size:12.5px"><strong>${esc(e.firstName)} ${esc(e.lastName)}</strong><div class="hint">${esc(e.designation)}</div></div>`).join('')}
            </div>`).join('') || '<span class="hint">Add employees to populate the organisation chart.</span>'}
        </div>
      </div>`;
  }

  function renderDepartments(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">Departments &amp; Designations</h2></div>
        <div class="btn-row"><button type="button" class="btn btn-primary btn-sm" id="add-dept">+ Department</button><button type="button" class="btn btn-secondary btn-sm" id="add-desig">+ Designation</button></div>
      </div>
      <div class="two-col">
        <div class="orb-widget"><span class="orb-w-title">Departments</span>${(ws.departments || []).map((d) => `<div style="display:flex;justify-content:space-between;padding:9px 11px;border-radius:9px;background:var(--orb-ws-bg)"><strong>${esc(d)}</strong><span class="pill pill-peach">${(ws.employees || []).filter((e) => e.department === d && e.status !== 'Archived').length} staff</span></div>`).join('')}</div>
        <div class="orb-widget"><span class="orb-w-title">Designations</span><div class="orb-chip-list">${(ws.designations || []).map((t) => `<span class="orb-chip">${esc(t)}</span>`).join('')}</div></div>
      </div>`;
    $('add-dept')?.addEventListener('click', async () => { const n = prompt('Department Name:'); if (!n?.trim()) return; ws.departments.push(n.trim()); await save(`Added department ${n.trim()}`); renderDepartments(vp); });
    $('add-desig')?.addEventListener('click', async () => { const n = prompt('Designation Title:'); if (!n?.trim()) return; ws.designations.push(n.trim()); await save(`Added designation ${n.trim()}`); renderDepartments(vp); });
  }

  /* ---------- ATTENDANCE, SHIFTS & TIMESHEETS ---------- */
  function renderAttendance(vp) {
    const ws = state.ws;
    const emps = (ws.employees || []).filter((e) => e.status !== 'Archived');
    const dt = state.attDate;
    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">Daily Attendance Sheet</h2><p class="hint">Mark Present, Absent, Half Day, On Leave, late arrivals &amp; overtime manually. No hidden GPS tracking.</p></div>
        <div class="btn-row">
          <input type="date" id="att-date-pick" class="input input-sm" style="width:auto" value="${esc(dt)}" />
          <button type="button" class="btn btn-sage btn-sm" id="att-all-present">Mark All Present</button>
          <button type="button" class="btn btn-secondary btn-sm" id="att-exp-csv">Export CSV</button>
          <a class="btn btn-peach btn-sm" href="../tools/attendance-sheet-generator/index.html" target="_blank" rel="noopener">Printable Monthly Sheet ↗</a>
        </div>
      </div>
      ${emps.length ? `
        <div class="orb-table-wrap">
          <table class="orb-table">
            <thead><tr><th>Employee</th><th>Status</th><th>Check In</th><th>Check Out</th><th>OT (Mins)</th><th>Late</th></tr></thead>
            <tbody>
              ${emps.map((e) => {
                const rec = (ws.attendance || []).find((a) => a.employeeId === e.id && a.date === dt) || { status: 'Unmarked', checkIn: '09:30', checkOut: '18:30', overtimeMins: 0, late: false };
                return `
                  <tr>
                    <td><strong>${esc(e.firstName)} ${esc(e.lastName)}</strong><div class="hint">${esc(e.department)}</div></td>
                    <td><select class="select select-sm" data-att-st="${e.id}">${['Unmarked', 'Present', 'Absent', 'Half Day', 'On Leave'].map((s) => `<option value="${s}"${rec.status === s ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
                    <td><input type="time" class="input input-sm" style="width:118px" data-att-in="${e.id}" value="${esc(rec.checkIn || '')}" /></td>
                    <td><input type="time" class="input input-sm" style="width:118px" data-att-out="${e.id}" value="${esc(rec.checkOut || '')}" /></td>
                    <td><input type="number" class="input input-sm" style="width:82px" min="0" data-att-ot="${e.id}" value="${Number(rec.overtimeMins || 0)}" /></td>
                    <td><input type="checkbox" data-att-late="${e.id}" ${rec.late ? 'checked' : ''} /></td>
                  </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>` : `<div class="orb-empty">${window.OrbitIllustrations?.empty || ''}<div>Add employees first to mark daily attendance.</div></div>`}`;

    $('att-date-pick')?.addEventListener('change', (e) => { state.attDate = e.target.value; renderAttendance(vp); });
    const upsertAtt = async (empId, patch) => {
      let rec = ws.attendance.find((a) => a.employeeId === empId && a.date === dt);
      if (!rec) { rec = { id: E.uid('a'), employeeId: empId, date: dt, status: 'Present', checkIn: '09:30', checkOut: '18:30', overtimeMins: 0, late: false }; ws.attendance.unshift(rec); }
      Object.assign(rec, patch);
      await save();
    };
    vp.querySelectorAll('[data-att-st]').forEach((el) => el.addEventListener('change', () => upsertAtt(el.dataset.attSt, { status: el.value })));
    vp.querySelectorAll('[data-att-in]').forEach((el) => el.addEventListener('change', () => upsertAtt(el.dataset.attIn, { checkIn: el.value })));
    vp.querySelectorAll('[data-att-out]').forEach((el) => el.addEventListener('change', () => upsertAtt(el.dataset.attOut, { checkOut: el.value })));
    vp.querySelectorAll('[data-att-ot]').forEach((el) => el.addEventListener('change', () => upsertAtt(el.dataset.attOt, { overtimeMins: Number(el.value) || 0 })));
    vp.querySelectorAll('[data-att-late]').forEach((el) => el.addEventListener('change', () => upsertAtt(el.dataset.attLate, { late: el.checked })));

    $('att-all-present')?.addEventListener('click', async () => {
      for (const e of emps) await upsertAtt(e.id, { status: 'Present', checkIn: '09:30', checkOut: '18:30' });
      await save(`Marked ${emps.length} employees Present for ${dt}`);
      renderAttendance(vp);
      toast(`Marked all Present for ${dt}.`);
    });
    $('att-exp-csv')?.addEventListener('click', () => {
      const lines = ['Date,Employee,Status,CheckIn,CheckOut,OvertimeMins,Late', ...(ws.attendance || []).map((a) => `${a.date},"${empFullName(a.employeeId)}",${a.status},${a.checkIn},${a.checkOut},${a.overtimeMins},${a.late}`)];
      dlCsv(`orbit-attendance-${dt}.csv`, lines);
    });
  }

  function renderShifts(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head"><div><h2 style="font-family:var(--orb-font-head);font-size:20px">Shift Management</h2></div><button type="button" class="btn btn-primary btn-sm" id="sh-add">+ Add Shift</button></div>
      <div class="orb-grid-3">${(ws.shifts || []).map((s) => `<div class="orb-widget"><strong>${esc(s.name)}</strong><div style="font-size:16px;font-weight:700">${esc(s.start)} – ${esc(s.end)}</div><span class="hint">Grace period: ${s.graceMins} mins</span></div>`).join('')}</div>`;
    $('sh-add')?.addEventListener('click', async () => {
      const name = prompt('Shift Name:'); if (!name?.trim()) return;
      ws.shifts.push({ id: E.uid('sh'), name: name.trim(), start: prompt('Start (HH:MM):', '09:00') || '09:00', end: prompt('End (HH:MM):', '18:00') || '18:00', graceMins: 15 });
      await save(`Created shift ${name.trim()}`); renderShifts(vp);
    });
  }

  function renderTimesheets(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head"><div><h2 style="font-family:var(--orb-font-head);font-size:20px">Timesheets &amp; Overtime</h2></div><button type="button" class="btn btn-primary btn-sm" id="ts-add">+ Log Entry</button></div>
      ${(ws.timesheets || []).length ? `<div class="orb-table-wrap"><table class="orb-table"><thead><tr><th>Employee</th><th>Date</th><th>Project / Task</th><th>Hours</th></tr></thead><tbody>${ws.timesheets.map((t) => `<tr><td><strong>${esc(empFullName(t.employeeId))}</strong></td><td>${esc(t.date)}</td><td>${esc(t.project)}</td><td><strong>${t.hours}h</strong></td></tr>`).join('')}</tbody></table></div>` : `<div class="orb-empty">${window.OrbitIllustrations?.empty || ''}<div>No timesheet entries logged yet.</div></div>`}`;
    $('ts-add')?.addEventListener('click', async () => {
      const emp = ws.employees?.[0]; if (!emp) return toast('Add an employee first.');
      const project = prompt('Project / Work Description:', 'Operations'); if (!project?.trim()) return;
      const hours = parseFloat(prompt('Hours:', '8')) || 8;
      ws.timesheets.unshift({ id: E.uid('ts'), employeeId: emp.id, date: E.todayIso(), project: project.trim(), hours });
      await save(`Logged ${hours}h timesheet for ${emp.firstName}`); renderTimesheets(vp);
    });
  }

  /* ---------- LEAVE MANAGEMENT ---------- */
  async function decideLeave(id, decision) {
    const ws = state.ws;
    const lr = ws.leaveRequests.find((x) => x.id === id);
    if (!lr || lr.status !== 'Pending') return;
    lr.status = decision;
    if (decision === 'Approved') {
      const emp = ws.employees.find((e) => e.id === lr.employeeId);
      if (emp?.leaveBalances && typeof emp.leaveBalances[lr.type] === 'number') {
        emp.leaveBalances[lr.type] = Math.max(0, emp.leaveBalances[lr.type] - Number(lr.days || 1));
      }
    }
    await save(`${decision} ${lr.days}d ${lr.type} leave for ${empFullName(lr.employeeId)}`);
    syncWorkspaceChrome();
  }

  function renderLeave(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">Leave Management &amp; Holidays</h2><p class="hint">Record employee leave requests on their behalf, track balances &amp; configure leave policies.</p></div>
        <div class="btn-row"><button type="button" class="btn btn-secondary btn-sm" id="lv-add-pol">+ Custom Policy</button><button type="button" class="btn btn-primary btn-sm" id="lv-record-btn">+ Record Leave Request</button></div>
      </div>
      <div class="orb-grid-5">
        ${(ws.leavePolicies || []).map((p) => `<div class="orb-widget"><div class="orb-w-head"><strong>${esc(p.code)}</strong><span class="pill ${p.paid ? 'pill-sage' : 'pill-cream'}">${p.paid ? 'Paid' : 'LWP'}</span></div><div style="font-size:13px;font-weight:600">${esc(p.name)}</div><span class="hint">${p.quota} days / year</span></div>`).join('')}
      </div>
      ${(ws.leaveRequests || []).length ? `
        <div class="orb-table-wrap"><table class="orb-table">
          <thead><tr><th>Employee</th><th>Category</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            ${ws.leaveRequests.map((l) => `<tr><td><strong>${esc(empFullName(l.employeeId))}</strong></td><td>${esc(l.type)}</td><td>${esc(l.startDate)} → ${esc(l.endDate)}</td><td>${l.days}</td><td>${esc(l.reason || '—')}</td><td><span class="pill ${l.status === 'Approved' ? 'pill-sage' : l.status === 'Rejected' ? 'pill-danger' : 'pill-mustard'}">${esc(l.status)}</span></td><td>${l.status === 'Pending' ? `<div class="btn-row"><button type="button" class="btn btn-sage btn-xs" data-lv-d="Approved" data-lv-i="${l.id}">Approve</button><button type="button" class="btn btn-danger-soft btn-xs" data-lv-d="Rejected" data-lv-i="${l.id}">Reject</button></div>` : '—'}</td></tr>`).join('')}
          </tbody>
        </table></div>` : `<div class="orb-empty">${window.OrbitIllustrations?.empty || ''}<div>No leave requests recorded yet.</div></div>`}`;
    $('lv-record-btn')?.addEventListener('click', openLeaveModal);
    $('lv-add-pol')?.addEventListener('click', async () => {
      const name = prompt('Leave Category Name (e.g. Paternity Leave):'); if (!name?.trim()) return;
      const code = (prompt('Short Code (e.g. PL):', name.slice(0, 2).toUpperCase()) || 'LV').toUpperCase();
      const quota = Number(prompt('Annual Quota (Days):', '10')) || 10;
      ws.leavePolicies.push({ id: E.uid('lp'), code, name: name.trim(), quota, paid: true });
      await save(`Added leave policy ${name.trim()}`); renderLeave(vp);
    });
    vp.querySelectorAll('[data-lv-d]').forEach((b) => b.addEventListener('click', async () => { await decideLeave(b.dataset.lvI, b.dataset.lvD); renderLeave(vp); }));
  }

  /* ---------- PAYROLL MANAGEMENT (CONFIGURABLE INDIAN STATUTORY + BULK ZIP) ---------- */
  function renderPayroll(vp) {
    const ws = state.ws;
    const cfg = ws.payrollConfig;
    const run = (ws.payrollRuns || [])[0];
    vp.innerHTML = `
      <div class="orb-w-head">
        <div>
          <h2 style="font-family:var(--orb-font-head);font-size:20px">Payroll Management</h2>
          <p class="hint">Configurable statutory estimates (${esc(cfg.financialYear)} · ${cfg.regime.toUpperCase()} Regime · Effective ${esc(cfg.effectiveDate)}). Verify statutory compliance before filing.</p>
        </div>
        <div class="btn-row">
          <button type="button" class="btn btn-secondary btn-sm" id="pay-cfg-btn">Statutory Settings</button>
          <button type="button" class="btn btn-peach btn-sm" id="pay-reimb-btn">+ Reimbursement</button>
          <button type="button" class="btn btn-primary btn-sm" id="pay-run-btn">+ Calculate Monthly Payroll</button>
        </div>
      </div>

      ${run ? `
        <div class="orb-grid-3">
          <div class="orb-kpi is-peach"><span>Gross Payroll (${esc(run.period)})</span><strong>${money(run.totalGross)}</strong><small>${run.payslips.length} employees</small></div>
          <div class="orb-kpi is-mustard"><span>Estimated Deductions</span><strong>${money(run.totalDeductions)}</strong><small>EPF · ESI · PT · TDS</small></div>
          <div class="orb-kpi is-sage"><span>Net Payable</span><strong>${money(run.totalNet)}</strong><small>Ready for distribution</small></div>
        </div>
        <div class="orb-widget">
          <div class="orb-w-head">
            <span class="orb-w-title">${esc(run.period)} — Salary Sheet &amp; Payslips</span>
            <div class="btn-row">
              <button type="button" class="btn btn-primary btn-sm" id="pay-dl-zip">Download Bulk Payslips (ZIP)</button>
              <button type="button" class="btn btn-secondary btn-sm" id="pay-exp-csv">Export Payroll CSV</button>
            </div>
          </div>
          <div class="orb-table-wrap"><table class="orb-table">
            <thead><tr><th>Employee</th><th>Paid Days</th><th>Gross</th><th>EPF</th><th>PT</th><th>Est. TDS</th><th>Net Pay</th><th>Payslip</th></tr></thead>
            <tbody>
              ${run.payslips.map((ps) => `<tr><td><strong>${esc(ps.employeeName)}</strong><div class="hint">${esc(ps.employeeCode)}</div></td><td>${ps.paidDays}</td><td>${money(ps.grossPay)}</td><td>${money(ps.deductions.epf)}</td><td>${money(ps.deductions.pt)}</td><td>${money(ps.deductions.tds)}</td><td><strong>${money(ps.netPay)}</strong></td><td><button type="button" class="btn btn-secondary btn-xs" data-ps-dl="${ps.employeeId}">PDF ↓</button></td></tr>`).join('')}
            </tbody>
          </table></div>
        </div>` : `<div class="orb-empty">${window.OrbitIllustrations?.empty || ''}<div>No payroll runs calculated yet. Add employees and click <strong>+ Calculate Monthly Payroll</strong>.</div></div>`}`;

    $('pay-cfg-btn')?.addEventListener('click', openPayrollCfgModal);
    $('pay-reimb-btn')?.addEventListener('click', async () => {
      const emp = ws.employees?.[0]; if (!emp) return toast('Add an employee first.');
      const cat = prompt('Expense Category:', 'Travel'); const amt = Number(prompt('Amount:', '2000'));
      if (!cat || !amt) return;
      ws.reimbursements.unshift({ id: E.uid('rm'), employeeId: emp.id, category: cat.trim(), amount: amt, date: E.todayIso(), status: 'Approved' });
      await save(`Recorded ${cat} reimbursement (${money(amt)}) for ${emp.firstName}`);
      toast('Approved reimbursement will be included in the next payroll run.');
    });
    $('pay-run-btn')?.addEventListener('click', async () => {
      const active = (ws.employees || []).filter((e) => e.status !== 'Archived');
      if (!active.length) return toast('Add active employees first.');
      const period = prompt('Payroll Month / Period:', new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
      if (!period?.trim()) return;
      const slips = active.map((e) => {
        const lop = (ws.leaveRequests || []).filter((l) => l.employeeId === e.id && l.status === 'Approved' && l.type === 'UL').reduce((s, l) => s + Number(l.days || 0), 0);
        const reimb = (ws.reimbursements || []).filter((r) => r.employeeId === e.id && r.status === 'Approved').reduce((s, r) => s + Number(r.amount || 0), 0);
        return E.calculateSalary(e, cfg, { totalDays: 30, lopDays: lop, reimbursements: reimb });
      });
      ws.payrollRuns.unshift({
        id: E.uid('pr'), period: period.trim(), createdAt: Date.now(),
        totalGross: slips.reduce((s, x) => s + x.grossPay, 0),
        totalDeductions: slips.reduce((s, x) => s + x.totalDeductions, 0),
        totalNet: slips.reduce((s, x) => s + x.netPay, 0),
        payslips: slips,
      });
      await save(`Calculated ${period.trim()} payroll (${slips.length} payslips)`);
      renderPayroll(vp);
      toast(`Payroll calculated for ${period.trim()}.`);
    });
    $('pay-exp-csv')?.addEventListener('click', () => {
      const lines = ['Code,Name,PaidDays,Gross,EPF,ESI,PT,EstTDS,NetPay', ...run.payslips.map((p) => `${p.employeeCode},"${p.employeeName}",${p.paidDays},${p.grossPay},${p.deductions.epf},${p.deductions.esi},${p.deductions.pt},${p.deductions.tds},${p.netPay}`)];
      dlCsv(`orbit-payroll-${run.period.replace(/\s+/g, '-')}.csv`, lines);
    });
    $('pay-dl-zip')?.addEventListener('click', async () => {
      if (!window.JSZip) return toast('ZIP library still loading.');
      const zip = new window.JSZip();
      toast('Generating bulk PDF payslips…');
      for (const ps of run.payslips) {
        const bytes = await E.buildPayslipPdfBytes(ws, ps, run.period);
        zip.file(`payslip-${ps.employeeCode}-${ps.employeeName.replace(/[^a-z0-9]+/gi, '_')}.pdf`, bytes);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      E.downloadBlob(blob, `orbit-payslips-${run.period.replace(/\s+/g, '-')}.zip`);
      toast('Downloaded bulk payslips ZIP.');
    });
    vp.querySelectorAll('[data-ps-dl]').forEach((b) => b.addEventListener('click', async () => {
      const ps = run.payslips.find((x) => x.employeeId === b.dataset.psDl);
      if (!ps) return;
      const bytes = await E.buildPayslipPdfBytes(ws, ps, run.period);
      E.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `payslip-${ps.employeeCode}.pdf`);
    }));
  }

  /* =========================================================================
     3. COMPLETE 77-TOOL HR GENERATOR LIBRARY & SPLIT STUDIO
     ========================================================================= */
  function renderGeneratorsModule(vp) {
    if (state.activeGenId) {
      const gen = G.GENERATORS.find((x) => x.id === state.activeGenId);
      if (gen) return renderGeneratorStudio(vp, gen);
    }

    const q = state.genSearch.toLowerCase();
    const list = G.GENERATORS.filter((g) => {
      if (state.genCat !== 'all' && g.cat !== state.genCat) return false;
      if (q && !`${g.name} ${g.desc} ${g.cat}`.toLowerCase().includes(q)) return false;
      return true;
    });

    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">HR Generator Library (${G.GENERATORS.length} Tools)</h2><p class="hint">Every HR calculator, letter, form, payslip &amp; recruitment template in one place — PDF, DOCX, Print &amp; Open Sign eSign ready.</p></div>
        <input type="search" id="gen-search-in" class="input input-sm" style="max-width:280px" placeholder="Search 77 HR generators…" value="${esc(state.genSearch)}" />
      </div>

      <div class="orb-gen-cats">
        ${G.CATEGORIES.map((c) => `<button type="button" class="orb-cat-pill${state.genCat === c.key ? ' active' : ''}" data-gcat="${c.key}">${esc(c.label)}</button>`).join('')}
      </div>

      <div class="orb-gen-grid">
        ${list.map((g) => `
          <button type="button" class="orb-gen-card" data-open-g="${g.id}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
              <span class="pill ${g.cat === 'payroll' ? 'pill-pink' : g.cat === 'letters' ? 'pill-peach' : g.cat === 'forms' ? 'pill-cream' : g.cat === 'recruitment' ? 'pill-mustard' : 'pill-sage'}" style="font-size:10px">${esc(g.cat.toUpperCase())}</span>
              <span class="hint" style="font-size:11px">Open →</span>
            </div>
            <strong style="font-size:14px">${esc(g.name)}</strong>
            <span class="hint">${esc(g.desc)}</span>
          </button>`).join('') || '<div class="orb-empty">No matching HR generators found.</div>'}
      </div>`;

    $('gen-search-in')?.addEventListener('input', (e) => { state.genSearch = e.target.value; renderGeneratorsModule(vp); });
    vp.querySelectorAll('[data-gcat]').forEach((b) => b.addEventListener('click', () => { state.genCat = b.dataset.gcat; renderGeneratorsModule(vp); }));
    vp.querySelectorAll('[data-open-g]').forEach((b) => b.addEventListener('click', () => { state.activeGenId = b.dataset.openG; syncWorkspaceChrome(); renderGeneratorsModule(vp); }));
  }

  function renderGeneratorStudio(vp, gen) {
    const ws = state.ws;
    const headerBar = `
      <div class="orb-w-head no-print">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary btn-sm" id="gen-back-btn">← All Generators</button>
          <div><h2 style="font-family:var(--orb-font-head);font-size:19px">${esc(gen.name)}</h2><p class="hint">${esc(gen.desc)}</p></div>
        </div>
        ${gen.classicUrl ? `<a class="btn btn-peach btn-sm" href="${esc(gen.classicUrl)}" target="_blank" rel="noopener">Open Full Standalone Tool ↗</a>` : ''}
      </div>`;

    /* --- Mode 1: Bulk Payslip Generator (CSV -> Validation -> Preview -> ZIP) --- */
    if (gen.kind === 'bulk_payslip') {
      vp.innerHTML = `${headerBar}
        <div class="orb-widget">
          <div class="orb-w-head">
            <span class="orb-w-title">Bulk CSV / Workspace Payslip Batch Processor</span>
            <div class="btn-row">
              <button type="button" class="btn btn-secondary btn-sm" id="bp-dl-sample">Sample CSV</button>
              <label class="btn btn-peach btn-sm" style="cursor:pointer">Import CSV<input type="file" id="bp-csv-in" accept=".csv" class="hidden" /></label>
              <button type="button" class="btn btn-secondary btn-sm" id="bp-load-ws">Load Workspace Employees</button>
              <button type="button" class="btn btn-primary btn-sm" id="bp-dl-zip" ${state.bulkRows.length ? '' : 'disabled'}>Download All as ZIP</button>
            </div>
          </div>
          <div class="two-col" style="max-width:460px">
            <div><label class="field-label">Payroll Period</label><input id="bp-period" class="input input-sm" value="December 2026" /></div>
          </div>
          ${state.bulkErrors.length ? `<div style="padding:10px 12px;border-radius:10px;background:var(--orb-danger-soft);color:var(--orb-danger);font-size:12.5px"><strong>Validation Error Report (${state.bulkErrors.length}):</strong><br/>${state.bulkErrors.map((er) => esc(er)).join('<br/>')}</div>` : ''}
          ${state.bulkRows.length ? `
            <div class="orb-table-wrap"><table class="orb-table">
              <thead><tr><th>Code</th><th>Employee</th><th>Gross</th><th>Deductions</th><th>Net Pay</th><th>PDF</th></tr></thead>
              <tbody>${state.bulkRows.map((s, i) => `<tr><td>${esc(s.employeeCode)}</td><td><strong>${esc(s.employeeName)}</strong></td><td>${money(s.grossPay)}</td><td>${money(s.totalDeductions)}</td><td><strong>${money(s.netPay)}</strong></td><td><button type="button" class="btn btn-secondary btn-xs" data-bp-one="${i}">PDF ↓</button></td></tr>`).join('')}</tbody>
            </table></div>` : '<div class="hint">Upload a CSV (Code,Name,Department,Designation,AnnualCTC,LOPDays) or click <strong>Load Workspace Employees</strong>.</div>'}
        </div>`;

      $('gen-back-btn')?.addEventListener('click', () => { state.activeGenId = null; renderGeneratorsModule(vp); });
      $('bp-dl-sample')?.addEventListener('click', () => dlCsv('orbit-bulk-payslip-sample.csv', ['Code,Name,Department,Designation,AnnualCTC,LOPDays', 'EMP-101,Aarav Sharma,Engineering,Developer,1200000,0', 'EMP-102,Sneha Nair,Design,UI Designer,960000,1']));
      $('bp-load-ws')?.addEventListener('click', () => {
        const active = (ws.employees || []).filter((e) => e.status !== 'Archived');
        if (!active.length) return toast('No employees in this workspace yet.');
        state.bulkErrors = [];
        state.bulkRows = active.map((e) => E.calculateSalary(e, ws.payrollConfig));
        renderGeneratorStudio(vp, gen);
      });
      $('bp-csv-in')?.addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return;
        const lines = (await f.text()).split(/\r?\n/).filter((l) => l.trim());
        state.bulkRows = []; state.bulkErrors = [];
        for (let i = 1; i < lines.length; i++) {
          const [code, name, dept, desig, ctc, lop] = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
          if (!name || !(Number(ctc) > 0)) { state.bulkErrors.push(`Row ${i + 1}: Missing employee name or valid positive AnnualCTC.`); continue; }
          state.bulkRows.push(E.calculateSalary({ code: code || `EMP-${i}`, firstName: name, lastName: '', department: dept || 'General', designation: desig || 'Staff', annualCtc: Number(ctc) }, ws.payrollConfig, { lopDays: Number(lop) || 0 }));
        }
        renderGeneratorStudio(vp, gen);
      });
      vp.querySelectorAll('[data-bp-one]').forEach((b) => b.addEventListener('click', async () => {
        const s = state.bulkRows[Number(b.dataset.bpOne)];
        const bytes = await E.buildPayslipPdfBytes(ws, s, $('bp-period')?.value || 'December 2026');
        E.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `payslip-${s.employeeCode}.pdf`);
      }));
      $('bp-dl-zip')?.addEventListener('click', async () => {
        if (!window.JSZip) return toast('ZIP library still loading.');
        const zip = new window.JSZip();
        const per = $('bp-period')?.value || 'December 2026';
        for (const s of state.bulkRows) zip.file(`payslip-${s.employeeCode}.pdf`, await E.buildPayslipPdfBytes(ws, s, per));
        E.downloadBlob(await zip.generateAsync({ type: 'blob' }), `orbit-bulk-payslips-${per.replace(/\s+/g, '-')}.zip`);
      });
      return;
    }

    /* --- Mode 2: Interactive HR Calculator --- */
    if (gen.kind === 'calc') {
      const spec = G.getCalcSpec(gen.calcType, ws);
      vp.innerHTML = `${headerBar}
        <div class="orb-studio-grid">
          <div class="orb-widget orb-studio-form-col">
            <span class="orb-w-title">Inputs</span>
            ${spec.fields.map((f) => `
              <div>
                <label class="field-label" for="cf-${f.id}">${esc(f.label)}</label>
                ${f.type === 'select'
                  ? `<select id="cf-${f.id}" class="select" data-cf="${f.id}">${f.options.map((o) => `<option value="${o}"${o === f.val ? ' selected' : ''}>${o.toUpperCase()}</option>`).join('')}</select>`
                  : `<input id="cf-${f.id}" class="input" type="${f.type}" value="${esc(f.val)}" data-cf="${f.id}" />`}
              </div>`).join('')}
            <div class="btn-row"><button type="button" class="btn btn-secondary btn-sm" id="cf-reset">Reset</button><button type="button" class="btn btn-primary btn-sm" id="cf-pdf">Download Summary PDF</button></div>
          </div>
          <div class="orb-widget">
            <span class="orb-w-title">Live Calculation Result</span>
            <div id="cf-results" class="form-stack"></div>
            ${spec.note ? `<p class="hint" style="margin-top:6px">${esc(spec.note)}</p>` : ''}
          </div>
        </div>`;

      const readVals = () => {
        const obj = {};
        spec.fields.forEach((f) => { obj[f.id] = $(`cf-${f.id}`)?.value; });
        return obj;
      };
      const updateCalc = () => {
        const rows = spec.compute(readVals());
        $('cf-results').innerHTML = rows.map(([k, v, hi]) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:${hi ? '14px 15px' : '9px 12px'};border-radius:10px;background:${hi ? 'var(--orb-sage-soft)' : 'var(--orb-ws-bg)'};color:${hi ? 'var(--orb-sage-ink)' : 'var(--orb-text)'}">
            <span style="font-size:${hi ? '13.5px' : '12.5px'};font-weight:${hi ? '700' : '500'}">${esc(k)}</span>
            <strong style="font-family:var(--orb-font-head);font-size:${hi ? '19px' : '14px'}">${esc(v)}</strong>
          </div>`).join('');
        return rows;
      };
      vp.querySelectorAll('[data-cf]').forEach((el) => el.addEventListener('input', updateCalc));
      $('cf-reset')?.addEventListener('click', () => { spec.fields.forEach((f) => { if ($(`cf-${f.id}`)) $(`cf-${f.id}`).value = f.val; }); updateCalc(); });
      $('cf-pdf')?.addEventListener('click', async () => {
        const rows = updateCalc();
        const body = rows.map(([k, v]) => `${k}: ${v}`).join('\n') + (spec.note ? `\n\n${spec.note}` : '');
        const bytes = await E.buildLetterPdfBytes(ws, { title: gen.name, refNo: `CALC-${Date.now().toString().slice(-4)}`, date: E.todayIso(), body });
        E.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${gen.id}.pdf`);
      });
      $('gen-back-btn')?.addEventListener('click', () => { state.activeGenId = null; renderGeneratorsModule(vp); });
      updateCalc();
      return;
    }

    /* --- Mode 3: Single Payslip Generator OR Any Letter / HR Form Generator --- */
    const emps = (ws.employees || []).filter((e) => e.status !== 'Archived');
    const isPs = gen.kind === 'payslip';
    const refDefault = `ORB-${gen.id.slice(0, 3).toUpperCase()}-${String(Date.now()).slice(-4)}`;

    vp.innerHTML = `${headerBar}
      <div class="orb-studio-grid">
        <div class="orb-widget orb-studio-form-col">
          <div class="orb-w-head">
            <span class="orb-w-title">Document Details</span>
            ${emps.length ? `<select id="gs-pick-emp" class="select select-sm"><option value="">Auto-fill from Employee…</option>${emps.map((e) => `<option value="${e.id}">${esc(e.firstName)} ${esc(e.lastName)} (${esc(e.code)})</option>`).join('')}</select>` : ''}
          </div>
          <div class="two-col">
            <div><label class="field-label">Employee / Candidate Name *</label><input id="gs-name" class="input input-sm" value="${emps[0] ? esc(`${emps[0].firstName} ${emps[0].lastName}`) : 'Rohan Deshmukh'}" /></div>
            <div><label class="field-label">Employee ID / Code</label><input id="gs-code" class="input input-sm" value="${emps[0] ? esc(emps[0].code) : 'EMP-001'}" /></div>
            <div><label class="field-label">Designation</label><input id="gs-desig" class="input input-sm" value="${emps[0] ? esc(emps[0].designation) : 'Senior Executive'}" /></div>
            <div><label class="field-label">Department</label><input id="gs-dept" class="input input-sm" value="${emps[0] ? esc(emps[0].department) : 'Operations'}" /></div>
            <div><label class="field-label">${isPs ? 'Payroll Month / Period' : 'Effective / Issue Date'}</label><input id="gs-date" class="input input-sm" type="${isPs ? 'text' : 'date'}" value="${isPs ? 'December 2026' : E.todayIso()}" /></div>
            <div><label class="field-label">Reference No.</label><input id="gs-ref" class="input input-sm" value="${refDefault}" /></div>
            <div><label class="field-label">Annual CTC / Amount (${esc(ws.payrollConfig?.currencySymbol || '₹')})</label><input id="gs-amt" class="input input-sm" type="number" value="${emps[0]?.annualCtc || 960000}" /></div>
            <div><label class="field-label">${isPs ? 'LOP Days' : 'Work Location'}</label><input id="gs-extra" class="input input-sm" type="${isPs ? 'number' : 'text'}" value="${isPs ? '0' : esc(ws.address || 'Mumbai / Hybrid')}" /></div>
          </div>
          ${!isPs ? `<div><label class="field-label">Custom Clauses / Notes (Optional)</label><textarea id="gs-notes" class="textarea" rows="3" placeholder="Add role-specific terms, probation notes, or remarks…"></textarea></div>` : ''}
          <div class="btn-row">
            <button type="button" class="btn btn-primary btn-sm" id="gs-dl-pdf">Download PDF</button>
            ${!isPs ? `<button type="button" class="btn btn-secondary btn-sm" id="gs-dl-doc">Download DOCX</button>` : ''}
            <button type="button" class="btn btn-peach btn-sm" id="gs-esign">Send to Open Sign eSign</button>
            <button type="button" class="btn btn-sage btn-sm" id="gs-save-local">Save to Workspace</button>
            <button type="button" class="btn btn-ghost btn-sm" id="gs-print">Print</button>
            <button type="button" class="btn btn-ghost btn-sm" id="gs-reset">Reset</button>
          </div>
        </div>

        <div class="orb-doc-sheet" id="gs-preview-sheet">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--orb-border);padding-bottom:12px">
            <div style="display:flex;align-items:center;gap:10px">
              ${ws.logoDataUrl ? `<img src="${ws.logoDataUrl}" alt="Logo" style="height:36px;border-radius:6px" />` : ''}
              <div><strong style="font-family:var(--orb-font-head);font-size:17px">${esc(ws.orgName)}</strong><div class="hint">${esc(ws.address || ws.country)}</div></div>
            </div>
            <div style="text-align:right;font-size:11.5px;color:var(--orb-text-2)"><div id="gs-p-ref">${refDefault}</div><div id="gs-p-date">${E.todayIso()}</div></div>
          </div>
          <strong style="font-family:var(--orb-font-head);font-size:15px;color:var(--orb-accent-deep);letter-spacing:0.02em">${esc(gen.name.replace(' Generator', '').toUpperCase())}</strong>
          <div id="gs-p-body" class="orb-doc-sheet-editable" contenteditable="${!isPs}" aria-label="Editable document preview"></div>
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--orb-border);display:flex;justify-content:space-between;font-size:12px">
            <div><strong>For ${esc(ws.orgName)}</strong><div style="margin-top:24px;border-top:1px solid var(--orb-text-2);padding-top:4px">${esc(ws.hrName)} · Human Resources</div></div>
            <div style="text-align:right"><strong>Acknowledgement</strong><div style="margin-top:24px;border-top:1px solid var(--orb-text-2);padding-top:4px">Employee Signature</div></div>
          </div>
        </div>
      </div>`;

    const refreshPreview = () => {
      const f = {
        employeeName: $('gs-name').value.trim(), employeeCode: $('gs-code').value.trim(),
        designation: $('gs-desig').value.trim(), department: $('gs-dept').value.trim(),
        effectiveDate: $('gs-date').value, amount: Number($('gs-amt').value) || 0,
        location: $('gs-extra').value, customNotes: $('gs-notes')?.value || '',
      };
      $('gs-p-ref').textContent = $('gs-ref').value;
      $('gs-p-date').textContent = $('gs-date').value;
      if (isPs) {
        const s = E.calculateSalary({ code: f.employeeCode, firstName: f.employeeName, lastName: '', department: f.department, designation: f.designation, annualCtc: f.amount }, ws.payrollConfig, { lopDays: Number($('gs-extra').value) || 0 });
        $('gs-p-body').innerHTML = `
          <div class="two-col" style="margin-bottom:10px;font-size:12.5px">
            <div><strong>Employee:</strong> ${esc(s.employeeName)} (${esc(s.employeeCode)})</div>
            <div><strong>Paid Days:</strong> ${s.paidDays} / ${s.totalDays} (LOP ${s.lopDays})</div>
          </div>
          <div class="two-col" style="gap:10px;font-size:12.5px">
            <div style="padding:10px;border-radius:10px;background:var(--orb-ws-bg)"><strong>Earnings</strong><br/>Basic: ${money(s.earnings.basic)}<br/>HRA: ${money(s.earnings.hra)}<br/>Conveyance: ${money(s.earnings.conveyance)}<br/>Special: ${money(s.earnings.special)}<br/><strong>Gross: ${money(s.grossPay)}</strong></div>
            <div style="padding:10px;border-radius:10px;background:var(--orb-ws-bg)"><strong>Deductions (Est.)</strong><br/>EPF: ${money(s.deductions.epf)}<br/>ESI: ${money(s.deductions.esi)}<br/>Prof. Tax: ${money(s.deductions.pt)}<br/>Est. TDS: ${money(s.deductions.tds)}<br/><strong>Total: ${money(s.totalDeductions)}</strong></div>
          </div>
          <div style="margin-top:10px;padding:12px;border-radius:10px;background:var(--orb-sage-soft);color:var(--orb-sage-ink);display:flex;justify-content:space-between"><strong>Net Payable</strong><strong style="font-size:17px">${money(s.netPay)}</strong></div>`;
      } else {
        $('gs-p-body').textContent = G.buildTemplateText(gen, f, ws);
      }
    };

    $('gs-pick-emp')?.addEventListener('change', (e) => {
      const emp = emps.find((x) => x.id === e.target.value);
      if (!emp) return;
      $('gs-name').value = `${emp.firstName} ${emp.lastName}`.trim();
      $('gs-code').value = emp.code;
      $('gs-desig').value = emp.designation;
      $('gs-dept').value = emp.department;
      $('gs-amt').value = emp.annualCtc || 0;
      refreshPreview();
    });

    ['gs-name', 'gs-code', 'gs-desig', 'gs-dept', 'gs-date', 'gs-ref', 'gs-amt', 'gs-extra', 'gs-notes'].forEach((id) => $(id)?.addEventListener('input', refreshPreview));

    const getPdfBytes = async () => {
      if (isPs) {
        const s = E.calculateSalary({ code: $('gs-code').value, firstName: $('gs-name').value, lastName: '', department: $('gs-dept').value, designation: $('gs-desig').value, annualCtc: Number($('gs-amt').value) || 0 }, ws.payrollConfig, { lopDays: Number($('gs-extra').value) || 0 });
        return await E.buildPayslipPdfBytes(ws, s, $('gs-date').value || 'December 2026');
      }
      return await E.buildLetterPdfBytes(ws, { title: gen.name.replace(' Generator', ''), refNo: $('gs-ref').value, date: $('gs-date').value, body: $('gs-p-body').textContent, signerName: ws.hrName });
    };

    $('gs-dl-pdf')?.addEventListener('click', async () => {
      const bytes = await getPdfBytes();
      E.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${gen.id}-${($('gs-name').value || 'doc').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
      toast('PDF downloaded.');
    });
    $('gs-dl-doc')?.addEventListener('click', () => {
      E.exportDocx(ws, { title: gen.name.replace(' Generator', ''), refNo: $('gs-ref').value, date: $('gs-date').value, body: $('gs-p-body').textContent, signerName: ws.hrName });
      toast('DOCX-compatible document downloaded.');
    });
    $('gs-esign')?.addEventListener('click', async () => {
      const bytes = await getPdfBytes();
      await E.sendPdfToOpenSign(bytes, `${gen.id}.pdf`);
      toast('Opened document inside Open Sign eSignature.');
    });
    $('gs-save-local')?.addEventListener('click', async () => {
      ws.generatedDocs.unshift({ id: E.uid('gd'), genId: gen.id, title: `${gen.name.replace(' Generator', '')} — ${$('gs-name').value}`, date: E.todayIso(), refNo: $('gs-ref').value, body: $('gs-p-body').textContent });
      await save(`Saved generated ${gen.name} for ${$('gs-name').value}`);
      toast('Saved to Workspace Generated Documents.');
    });
    $('gs-print')?.addEventListener('click', () => window.print());
    $('gs-reset')?.addEventListener('click', () => { if ($('gs-notes')) $('gs-notes').value = ''; refreshPreview(); });
    $('gen-back-btn')?.addEventListener('click', () => { state.activeGenId = null; syncWorkspaceChrome(); renderGeneratorsModule(vp); });

    refreshPreview();
  }

  /* ---------- RECRUITMENT, PERFORMANCE, DOCUMENTS, REPORTS, SETTINGS ---------- */
  function renderRecruitment(vp) {
    const ws = state.ws;
    const stages = ['Applied', 'Screening', 'Interview', 'Selected', 'Offer', 'Hired'];
    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">Recruitment Tracker</h2><p class="hint">HR-managed job openings, candidate pipeline &amp; interview notes.</p></div>
        <div class="btn-row"><button type="button" class="btn btn-secondary btn-sm" id="rec-job">+ Job Opening</button><button type="button" class="btn btn-primary btn-sm" id="rec-cand">+ Add Candidate</button></div>
      </div>
      <div class="orb-ats-board">
        ${stages.map((st) => {
          const cards = (ws.candidates || []).filter((c) => c.stage === st);
          const next = stages[stages.indexOf(st) + 1];
          return `<div class="orb-ats-col"><div style="display:flex;justify-content:space-between"><strong>${st}</strong><span class="pill pill-cream">${cards.length}</span></div>
            ${cards.map((c) => `<div class="orb-ats-card"><strong style="font-size:13px">${esc(c.name)}</strong><span class="hint">${esc(c.notes || c.email)}</span><div class="btn-row">${next ? `<button type="button" class="btn btn-peach btn-xs" data-c-mv="${c.id}" data-c-nx="${next}">→ ${next}</button>` : ''}${st === 'Offer' ? `<button type="button" class="btn btn-secondary btn-xs" data-open-offer>Offer Letter</button>` : ''}</div></div>`).join('')}
          </div>`;
        }).join('')}
      </div>`;
    $('rec-job')?.addEventListener('click', async () => { const t = prompt('Job Opening Title:'); if (!t?.trim()) return; ws.jobs.unshift({ id: E.uid('j'), title: t.trim(), department: ws.departments[0], openings: 1, status: 'Open' }); await save(`Added job opening ${t.trim()}`); renderRecruitment(vp); });
    $('rec-cand')?.addEventListener('click', async () => { const n = prompt('Candidate Name:'); if (!n?.trim()) return; ws.candidates.unshift({ id: E.uid('c'), jobId: ws.jobs[0]?.id || '', name: n.trim(), email: '', stage: 'Applied', notes: prompt('Interview / Screening Notes:', '') || '' }); await save(`Added candidate ${n.trim()}`); syncWorkspaceChrome(); renderRecruitment(vp); });
    vp.querySelectorAll('[data-c-mv]').forEach((b) => b.addEventListener('click', async () => {
      const c = ws.candidates.find((x) => x.id === b.dataset.cMv);
      if (c) { c.stage = b.dataset.cNx; await save(`Moved ${c.name} to ${c.stage}`); renderRecruitment(vp); }
    }));
    vp.querySelectorAll('[data-open-offer]').forEach((b) => b.addEventListener('click', () => switchMod('generators', 'offer-letter')));
  }

  function renderPerformance(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">Performance, KPI &amp; KRA</h2></div>
        <div class="btn-row"><a class="btn btn-peach btn-sm" href="../tools/kpi-kra-calculator/index.html" target="_blank" rel="noopener">KPI/KRA Calculator ↗</a><button type="button" class="btn btn-primary btn-sm" id="perf-add">+ Add Goal / Review</button></div>
      </div>
      <div class="orb-widget">
        ${(ws.goals || []).map((g) => `<div style="padding:10px;border-radius:10px;background:var(--orb-ws-bg);display:flex;flex-direction:column;gap:6px"><div style="display:flex;justify-content:space-between"><strong>${esc(g.title)}</strong><span class="pill pill-sage">${g.progress}% · Rating ${g.rating || '—'}/5</span></div><div class="hint">${esc(empFullName(g.employeeId))} · ${esc(g.cycle)} · Weight ${g.weight}%</div><input type="range" min="0" max="100" value="${g.progress}" data-g-rng="${g.id}" /></div>`).join('') || '<span class="hint">No performance goals recorded yet.</span>'}
      </div>`;
    $('perf-add')?.addEventListener('click', async () => {
      const emp = ws.employees?.[0]; if (!emp) return toast('Add an employee first.');
      const t = prompt('Goal / KRA Title:'); if (!t?.trim()) return;
      ws.goals.unshift({ id: E.uid('g'), employeeId: emp.id, title: t.trim(), cycle: ws.financialYear, weight: 25, progress: 20, rating: 4.0 });
      await save(`Added goal "${t.trim()}"`); renderPerformance(vp);
    });
    vp.querySelectorAll('[data-g-rng]').forEach((r) => r.addEventListener('change', async () => {
      const g = ws.goals.find((x) => x.id === r.dataset.gRng);
      if (g) { g.progress = Number(r.value); await save(`Updated goal progress to ${g.progress}%`); renderPerformance(vp); }
    }));
  }

  function renderDocuments(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head">
        <div><h2 style="font-family:var(--orb-font-head);font-size:20px">HR Document Library &amp; Policies</h2></div>
        <button type="button" class="btn btn-primary btn-sm" data-go-gens>+ Generate New Document</button>
      </div>
      <div class="two-col">
        <div class="orb-widget">
          <span class="orb-w-title">Generated HR Documents (${(ws.generatedDocs || []).length})</span>
          ${(ws.generatedDocs || []).map((d) => `<div style="padding:10px;border-radius:10px;background:var(--orb-ws-bg);display:flex;justify-content:space-between;align-items:center"><div><strong>${esc(d.title)}</strong><div class="hint">${esc(d.refNo)} · ${esc(d.date)}</div></div><button type="button" class="btn btn-secondary btn-xs" data-gd-pdf="${d.id}">PDF ↓</button></div>`).join('') || '<span class="hint">Save any generated letter from HR Generators to keep it here.</span>'}
        </div>
        <div class="orb-widget">
          <div class="orb-w-head"><span class="orb-w-title">Company Policies</span><button type="button" class="btn btn-secondary btn-xs" id="pol-add">+ Policy</button></div>
          ${(ws.policies || []).map((p) => `<div style="padding:10px;border-radius:10px;background:var(--orb-cream)"><strong>${esc(p.title)}</strong><p class="hint" style="margin-top:4px">${esc(p.content)}</p></div>`).join('')}
        </div>
      </div>`;
    vp.querySelector('[data-go-gens]')?.addEventListener('click', () => switchMod('generators'));
    $('pol-add')?.addEventListener('click', async () => {
      const t = prompt('Policy Title:'); const c = prompt('Policy Summary:'); if (!t?.trim()) return;
      ws.policies.unshift({ id: E.uid('pol'), title: t.trim(), updatedAt: E.todayIso(), content: c || '' });
      await save(`Added company policy "${t.trim()}"`); renderDocuments(vp);
    });
    vp.querySelectorAll('[data-gd-pdf]').forEach((b) => b.addEventListener('click', async () => {
      const d = ws.generatedDocs.find((x) => x.id === b.dataset.gdPdf); if (!d) return;
      const bytes = await E.buildLetterPdfBytes(ws, { title: d.title, refNo: d.refNo, date: d.date, body: d.body });
      E.downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${d.refNo}.pdf`);
    }));
  }

  function renderReports(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head"><div><h2 style="font-family:var(--orb-font-head);font-size:20px">HR Reports &amp; CSV Exports</h2><p class="hint">All counts are derived directly from your local workspace records.</p></div></div>
      <div class="orb-grid-3">
        <div class="orb-widget"><strong>Employee Roster Report</strong><span class="hint">${(ws.employees || []).length} total employee records</span><button type="button" class="btn btn-secondary btn-sm" id="rep-emp">Download CSV</button></div>
        <div class="orb-widget"><strong>Attendance Register</strong><span class="hint">${(ws.attendance || []).length} daily records logged</span><button type="button" class="btn btn-secondary btn-sm" id="rep-att">Download CSV</button></div>
        <div class="orb-widget"><strong>Leave Summary</strong><span class="hint">${(ws.leaveRequests || []).length} leave applications</span><button type="button" class="btn btn-secondary btn-sm" id="rep-lv">Download CSV</button></div>
        <div class="orb-widget"><strong>Payroll Register</strong><span class="hint">${(ws.payrollRuns || []).length} payroll cycle(s)</span><button type="button" class="btn btn-secondary btn-sm" id="rep-pay">Download CSV</button></div>
        <div class="orb-widget"><strong>Department Headcount</strong><span class="hint">${(ws.departments || []).length} departments</span><button type="button" class="btn btn-secondary btn-sm" id="rep-dept">Download CSV</button></div>
      </div>`;
    $('rep-emp')?.addEventListener('click', () => dlCsv('orbit-employees-report.csv', ['Code,Name,Dept,Designation,CTC,Status', ...(ws.employees || []).map((e) => `${e.code},"${e.firstName} ${e.lastName}",${e.department},${e.designation},${e.annualCtc},${e.status}`)]));
    $('rep-att')?.addEventListener('click', () => dlCsv('orbit-attendance-report.csv', ['Date,Employee,Status,In,Out,OT', ...(ws.attendance || []).map((a) => `${a.date},"${empFullName(a.employeeId)}",${a.status},${a.checkIn},${a.checkOut},${a.overtimeMins}`)]));
    $('rep-lv')?.addEventListener('click', () => dlCsv('orbit-leave-report.csv', ['Employee,Type,Start,End,Days,Status', ...(ws.leaveRequests || []).map((l) => `"${empFullName(l.employeeId)}",${l.type},${l.startDate},${l.endDate},${l.days},${l.status}`)]));
    $('rep-pay')?.addEventListener('click', () => {
      const r = ws.payrollRuns?.[0]; if (!r) return toast('No payroll run to export yet.');
      dlCsv('orbit-payroll-report.csv', ['Period,Code,Employee,Gross,Deductions,Net', ...r.payslips.map((p) => `"${r.period}",${p.employeeCode},"${p.employeeName}",${p.grossPay},${p.totalDeductions},${p.netPay}`)]);
    });
    $('rep-dept')?.addEventListener('click', () => dlCsv('orbit-department-report.csv', ['Department,ActiveCount', ...(ws.departments || []).map((d) => `"${d}",${(ws.employees || []).filter((e) => e.department === d && e.status !== 'Archived').length}`)]));
  }

  function renderSettings(vp) {
    const ws = state.ws;
    vp.innerHTML = `
      <div class="orb-w-head"><div><h2 style="font-family:var(--orb-font-head);font-size:20px">Workspace Settings, Data &amp; Backup</h2><p class="hint">Manage local browser storage, export portable JSON backups, switch or create workspaces.</p></div></div>
      <div class="two-col">
        <div class="orb-widget">
          <span class="orb-w-title">Data &amp; Backup (Local IndexedDB)</span>
          <div style="padding:11px 13px;border-radius:10px;background:var(--orb-mustard-soft);color:var(--orb-mustard-ink);font-size:12.5px">
            <strong>Important Storage Notice:</strong> All HR records are stored locally in this browser's IndexedDB — not on a cloud server. Clearing browser site data or switching devices removes local records unless you export and restore a backup file.
          </div>
          <div class="btn-row">
            <button type="button" class="btn btn-primary btn-sm" id="set-export">Export Workspace Backup (JSON)</button>
            <label class="btn btn-secondary btn-sm" style="cursor:pointer">Import / Restore Backup<input type="file" id="set-import" accept=".json" class="hidden" /></label>
          </div>
          <div class="btn-row" style="margin-top:4px">
            <button type="button" class="btn btn-peach btn-sm" id="set-load-sample">Open Isolated Sample Workspace</button>
            <button type="button" class="btn btn-danger-soft btn-sm" id="set-clear-ws">Clear This Workspace</button>
          </div>
        </div>
        <div class="orb-widget">
          <span class="orb-w-title">About Orbit by Open Sign</span>
          <p class="hint"><strong>HR work, all in one orbit.</strong> Free, browser-first HR workspace and 77-tool HR generator library built within the Open Sign ecosystem. No login, no employee accounts, no paid tiers.</p>
          <div class="btn-row">
            <button type="button" class="btn btn-secondary btn-sm" id="set-new-ws">+ Create Another Workspace</button>
            <a class="btn btn-ghost btn-sm" href="../index.html">Open Sign Home ↗</a>
          </div>
        </div>
      </div>`;

    $('set-export')?.addEventListener('click', async () => {
      ws.lastBackupAt = Date.now();
      await save('Exported local workspace JSON backup');
      E.downloadBlob(new Blob([JSON.stringify(ws, null, 2)], { type: 'application/json' }), `orbit-backup-${ws.orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${E.todayIso()}.json`);
      toast('Workspace backup downloaded.');
    });
    $('set-import')?.addEventListener('change', async (ev) => {
      const f = ev.target.files?.[0]; ev.target.value = ''; if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed?.id || !parsed?.orgName) throw new Error('Invalid backup file.');
        await E.saveWorkspace(parsed);
        state.allWorkspaces = await E.listWorkspaces();
        enterWorkspace(parsed, 'dashboard');
        toast(`Restored workspace "${parsed.orgName}".`);
      } catch (err) { toast(err?.message || 'Could not import JSON backup.'); }
    });
    $('set-load-sample')?.addEventListener('click', async () => {
      let s = await E.loadWorkspace('ws_orbit_sample');
      if (!s) { s = E.createSampleWorkspace(); await E.saveWorkspace(s); }
      state.allWorkspaces = await E.listWorkspaces();
      enterWorkspace(s, 'dashboard');
      toast('Opened isolated sample workspace.');
    });
    $('set-clear-ws')?.addEventListener('click', async () => {
      if (!confirm(`Permanently delete local workspace "${ws.orgName}" from this browser? Export a backup first if needed.`)) return;
      await E.deleteWorkspace(ws.id);
      state.allWorkspaces = await E.listWorkspaces();
      if (state.allWorkspaces.length) enterWorkspace(state.allWorkspaces[0], 'dashboard');
      else { E.setActiveWsId(''); openFirstVisitSetup(); }
      toast('Workspace removed from local browser storage.');
    });
    $('set-new-ws')?.addEventListener('click', openFirstVisitSetup);
  }

  /* =========================================================================
     4. MODALS (ADD/EDIT EMPLOYEE, RECORD LEAVE, STATUTORY CONFIG)
     ========================================================================= */
  let editingEmpId = null;
  function openEmployeeModal(empId = null) {
    const ws = state.ws;
    editingEmpId = empId;
    const emp = empId ? ws.employees.find((x) => x.id === empId) : null;
    $('m-emp-title').textContent = emp ? `Edit ${emp.firstName} ${emp.lastName}` : 'Add New Employee';
    $('m-emp-dept').innerHTML = (ws.departments || []).map((d) => `<option value="${esc(d)}"${emp?.department === d ? ' selected' : ''}>${esc(d)}</option>`).join('');
    $('m-emp-fn').value = emp?.firstName || '';
    $('m-emp-ln').value = emp?.lastName || '';
    $('m-emp-email').value = emp?.email || '';
    $('m-emp-phone').value = emp?.phone || '';
    $('m-emp-desig').value = emp?.designation || '';
    $('m-emp-dob').value = emp?.dob || '';
    $('m-emp-join').value = emp?.joiningDate || E.todayIso();
    $('m-emp-ctc').value = emp?.annualCtc ?? 900000;
    $('orb-modal-employee')?.classList.remove('hidden');
  }

  function openLeaveModal() {
    const ws = state.ws;
    if (!ws.employees?.length) return toast('Add an employee first to record a leave request.');
    $('m-lv-emp').innerHTML = ws.employees.filter((e) => e.status !== 'Archived').map((e) => `<option value="${e.id}">${esc(e.firstName)} ${esc(e.lastName)}</option>`).join('');
    $('m-lv-type').innerHTML = (ws.leavePolicies || []).map((p) => `<option value="${esc(p.code)}">${esc(p.name)} (${esc(p.code)})</option>`).join('');
    $('m-lv-start').value = E.todayIso();
    $('m-lv-end').value = E.todayIso();
    $('orb-modal-leave')?.classList.remove('hidden');
  }

  function openPayrollCfgModal() {
    const cfg = state.ws.payrollConfig;
    $('m-tax-fy').value = cfg.financialYear;
    $('m-tax-regime').value = cfg.regime;
    $('m-tax-state').value = cfg.ptState;
    $('m-tax-pt').value = cfg.ptMonthlyFlat;
    $('m-tax-epf').checked = !!cfg.epfEnabled;
    $('m-tax-esi').checked = !!cfg.esiEnabled;
    $('orb-modal-tax')?.classList.remove('hidden');
  }

  /* =========================================================================
     5. BOOT & GLOBAL WIRING
     ========================================================================= */
  async function boot() {
    // Mount landing page SVG illustrations
    const ILL = window.OrbitIllustrations || {};
    const m = (id, k) => { const el = $(id); if (el && ILL[k]) el.innerHTML = ILL[k]; };
    m('orb-hero-illus', 'hero');
    m('orb-illus-people', 'people');
    m('orb-illus-att', 'attendance');
    m('orb-illus-pay', 'payroll');

    window.__orbitOpenIntent = handleOpenIntent;
    document.querySelectorAll('[data-orb-open]').forEach((el) => {
      el.addEventListener('click', (e) => { e.preventDefault(); handleOpenIntent(el.dataset.orbOpen || 'open'); });
    });

    // First-Visit Local Workspace Setup Form
    let setupLogoUrl = '';
    $('setup-logo-in')?.addEventListener('change', (ev) => {
      const f = ev.target.files?.[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => { setupLogoUrl = r.result; toast('Organisation logo attached.'); };
      r.readAsDataURL(f);
    });
    $('orb-setup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ws = E.createWorkspace({
        orgName: ($('setup-org-name').value || '').trim() || 'My Organisation',
        hrName: ($('setup-hr-name').value || '').trim() || 'HR Manager',
        logoDataUrl: setupLogoUrl,
        country: $('setup-country').value || 'India',
        currency: $('setup-currency').value || 'INR',
        financialYear: $('setup-fy').value || 'FY 2026-27',
      });
      await E.saveWorkspace(ws);
      state.allWorkspaces = await E.listWorkspaces();
      const intent = state.pendingIntent || { mod: 'dashboard', genId: null };
      state.pendingIntent = null;
      enterWorkspace(ws, intent.mod, intent.genId);
      toast(`Workspace "${ws.orgName}" created locally.`);
    });
    $('setup-sample-btn')?.addEventListener('click', async () => {
      let s = await E.loadWorkspace('ws_orbit_sample');
      if (!s) { s = E.createSampleWorkspace(); await E.saveWorkspace(s); }
      state.allWorkspaces = await E.listWorkspaces();
      const intent = state.pendingIntent || { mod: 'dashboard', genId: null };
      state.pendingIntent = null;
      enterWorkspace(s, intent.mod, intent.genId);
      toast('Opened sample HR workspace.');
    });
    $('setup-cancel-btn')?.addEventListener('click', () => {
      $('orb-setup-overlay')?.classList.add('hidden');
      if (!state.ws) backToLanding();
    });

    // Workspace Navigation & Org Switcher
    document.querySelectorAll('.orb-sb-ghead').forEach((b) => b.addEventListener('click', () => b.closest('.orb-sb-group')?.classList.toggle('is-folded')));
    document.querySelectorAll('[data-mod]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.mod === 'add-emp') openEmployeeModal();
      else switchMod(b.dataset.mod, b.dataset.genId || null);
    }));
    $('orb-org-switcher')?.addEventListener('change', async (e) => {
      if (e.target.value === '__new__') { openFirstVisitSetup(); syncWorkspaceChrome(); return; }
      const target = await E.loadWorkspace(e.target.value);
      if (target) enterWorkspace(target, 'dashboard');
    });
    $('orb-sb-collapse')?.addEventListener('click', () => $('orb-sidebar')?.classList.toggle('is-collapsed'));
    $('orb-tablet-menu')?.addEventListener('click', () => { $('orb-sidebar')?.classList.add('is-tablet-open'); $('orb-sb-backdrop')?.classList.remove('hidden'); });
    $('orb-sb-backdrop')?.addEventListener('click', () => { $('orb-sidebar')?.classList.remove('is-tablet-open'); $('orb-sb-backdrop')?.classList.add('hidden'); });
    $('orb-mob-more-btn')?.addEventListener('click', () => $('orb-mob-more-sheet')?.classList.remove('hidden'));
    $('orb-mob-more-close')?.addEventListener('click', () => $('orb-mob-more-sheet')?.classList.add('hidden'));
    $('orb-back-landing')?.addEventListener('click', backToLanding);
    $('orb-sample-new-btn')?.addEventListener('click', openFirstVisitSetup);

    // Expose App Bridge for Universal Search (orbit-search.js)
    window.__orbitAppBridge = {
      getWorkspace: () => state.ws,
      switchMod: (mod, genId = null) => switchMod(mod, genId),
      openEmployeeProfile: (empId, tab = 'personal') => openEmployeeProfile(empId, tab),
      setAttendanceDate: (dateIso) => { if (dateIso) state.attDate = dateIso; },
      openPayrollCfgModal: () => openPayrollCfgModal(),
      openEmployeeModal: (empId = null) => openEmployeeModal(empId),
      openLeaveModal: () => openLeaveModal(),
      toast,
    };
    $('orb-notif-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = $('orb-notif-pop');
      pop?.classList.toggle('hidden');
      if (pop && !pop.classList.contains('hidden')) {
        (state.ws?.notifications || []).forEach((n) => (n.read = true));
        $('orb-notif-list').innerHTML = (state.ws?.notifications || []).map((n) => `<div style="padding:7px 9px;border-radius:8px;background:var(--orb-ws-bg);font-size:12px">${esc(n.text)}</div>`).join('') || '<div class="hint" style="padding:8px">No notifications.</div>';
        syncWorkspaceChrome();
      }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('#orb-notif-pop') && !e.target.closest('#orb-notif-btn')) $('orb-notif-pop')?.classList.add('hidden'); });

    // Modal Forms
    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', () => $(b.dataset.closeModal)?.classList.add('hidden')));

    $('orb-emp-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ws = state.ws;
      const fn = $('m-emp-fn').value.trim();
      if (!fn) return toast('Enter employee first name.');
      if (editingEmpId) {
        const emp = ws.employees.find((x) => x.id === editingEmpId);
        if (emp) {
          Object.assign(emp, { firstName: fn, lastName: $('m-emp-ln').value.trim(), email: $('m-emp-email').value.trim(), phone: $('m-emp-phone').value.trim(), department: $('m-emp-dept').value, designation: $('m-emp-desig').value.trim() || emp.designation, dob: $('m-emp-dob').value, joiningDate: $('m-emp-join').value, annualCtc: Number($('m-emp-ctc').value) || 0 });
          await save(`Updated employee ${fn}`);
        }
      } else {
        ws.employees.push({
          id: E.uid('e'), code: `EMP-${String(ws.employees.length + 1).padStart(3, '0')}`,
          firstName: fn, lastName: $('m-emp-ln').value.trim(), email: $('m-emp-email').value.trim(), phone: $('m-emp-phone').value.trim(),
          department: $('m-emp-dept').value, designation: $('m-emp-desig').value.trim() || 'Associate',
          dob: $('m-emp-dob').value, joiningDate: $('m-emp-join').value || E.todayIso(), annualCtc: Number($('m-emp-ctc').value) || 0,
          type: 'Full-Time', status: 'Active', leaveBalances: { EL: 18, CL: 8, SL: 10, CO: 0 }, history: [{ date: E.todayIso(), event: 'Added to Orbit Directory' }],
        });
        await save(`Added employee ${fn}`);
      }
      $('orb-modal-employee')?.classList.add('hidden');
      syncWorkspaceChrome();
      renderActiveView();
      toast('Employee record saved locally.');
    });

    $('orb-leave-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ws = state.ws;
      const empId = $('m-lv-emp').value;
      const startDate = $('m-lv-start').value;
      const endDate = $('m-lv-end').value || startDate;
      const days = $('m-lv-half').checked ? 0.5 : Math.max(1, Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1);
      ws.leaveRequests.unshift({ id: E.uid('lr'), employeeId: empId, type: $('m-lv-type').value, startDate, endDate, days, reason: $('m-lv-reason').value.trim(), status: 'Pending' });
      await save(`Recorded ${days}d leave for ${empFullName(empId)}`);
      $('orb-modal-leave')?.classList.add('hidden');
      syncWorkspaceChrome();
      renderActiveView();
      toast('Leave request recorded.');
    });

    $('orb-tax-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const cfg = state.ws.payrollConfig;
      cfg.financialYear = $('m-tax-fy').value.trim() || 'FY 2026-27';
      cfg.regime = $('m-tax-regime').value;
      cfg.ptState = $('m-tax-state').value.trim() || 'Maharashtra';
      cfg.ptMonthlyFlat = Number($('m-tax-pt').value) || 0;
      cfg.epfEnabled = $('m-tax-epf').checked;
      cfg.esiEnabled = $('m-tax-esi').checked;
      await save(`Updated statutory payroll config (${cfg.financialYear})`);
      $('orb-modal-tax')?.classList.add('hidden');
      renderActiveView();
      toast('Statutory settings updated.');
    });

    // Support direct URL parameters (?workspace=1 or ?gen=offer-letter)
    const params = new URLSearchParams(window.location.search);
    if (params.get('gen')) handleOpenIntent(`gen:${params.get('gen')}`);
    else if (params.get('workspace') === '1' || /\/orbit\/(workspace|generators)/i.test(window.location.pathname)) {
      handleOpenIntent(/generators/i.test(window.location.pathname) ? 'ws:generators' : 'open');
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

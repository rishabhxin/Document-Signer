(function (root) {
  'use strict';

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\x22/g, '&quot;')
      .replace(/\x27/g, '&#39;');
  }

  /* =========================================================================
     1. SEARCH CATEGORIES (Warm Orbit Palette + Lucide-Style Icons)
     ========================================================================= */
  const SearchCategory = {
    ORDER: ['top', 'employees', 'generators', 'documents', 'attendance', 'leave', 'payroll', 'recruitment', 'reports', 'settings'],
    META: {
      top: { label: 'Top Results', short: 'Top' },
      employees: {
        label: 'Employees', short: 'Employees',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/></svg>',
      },
      generators: {
        label: 'HR Generators', short: 'Generators',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/></svg>',
      },
      documents: {
        label: 'Documents', short: 'Documents',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>',
      },
      attendance: {
        label: 'Attendance', short: 'Attendance',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
      },
      leave: {
        label: 'Leave', short: 'Leave',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
      },
      payroll: {
        label: 'Payroll', short: 'Payroll',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>',
      },
      recruitment: {
        label: 'Recruitment', short: 'Recruitment',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>',
      },
      reports: {
        label: 'Reports', short: 'Reports',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>',
      },
      settings: {
        label: 'Settings', short: 'Settings',
        icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
      },
    },
  };

  /* =========================================================================
     2. SYNONYM DICTIONARY & LIGHTWEIGHT FUZZY MATCHER
     ========================================================================= */
  const SYNONYM_MAP = {
    staff: ['employee', 'employees', 'directory', 'team'],
    people: ['employee', 'employees', 'directory', 'org chart'],
    team: ['employee', 'employees', 'department'],
    worker: ['employee', 'employees'],
    roster: ['employee', 'attendance', 'report'],
    'salary slip': ['payslip', 'salary slip'],
    'pay slip': ['payslip', 'salary slip'],
    paystub: ['payslip', 'payroll'],
    wage: ['salary', 'payroll', 'ctc'],
    compensation: ['salary', 'ctc', 'payroll'],
    'time off': ['leave', 'holiday', 'vacation'],
    pto: ['leave', 'earned leave'],
    vacation: ['leave', 'holiday'],
    sick: ['leave', 'sick leave'],
    'joining letter': ['offer letter', 'appointment letter', 'joining form'],
    'job offer': ['offer letter', 'job offer'],
    'work hours': ['attendance', 'shift', 'timesheet', 'overtime'],
    punch: ['attendance', 'check in', 'daily attendance'],
    'clock in': ['attendance', 'daily attendance'],
    hiring: ['recruitment', 'candidate', 'job opening', 'interview'],
    applicant: ['candidate', 'recruitment'],
    vacancy: ['job opening', 'recruitment'],
    resign: ['resignation', 'relieving', 'exit', 'notice period'],
    exit: ['relieving', 'experience', 'fnf', 'exit form'],
    fnf: ['full & final', 'settlement', 'relieving'],
    tax: ['statutory', 'tds', 'payroll', 'ctc'],
    pf: ['epf', 'statutory', 'payroll'],
    backup: ['data backup', 'export', 'import', 'settings'],
    restore: ['import', 'data backup', 'settings'],
    appraisal: ['performance', 'kpi', 'kra', 'increment'],
    okr: ['performance', 'goals'],
  };

  function normalizeText(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9@._\-\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function levenshtein(a, b, maxDist) {
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > maxDist) return maxDist + 1;
    let prev = new Array(lb + 1);
    let curr = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      curr[0] = i;
      let rowMin = curr[0];
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && ca === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === b.charCodeAt(j - 1)) {
          val = Math.min(val, prev[j - 1]); // transposition tolerance
        }
        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxDist) return maxDist + 1;
      const tmp = prev; prev = curr; curr = tmp;
    }
    return prev[lb];
  }

  function expandQueryTokens(rawQuery) {
    const norm = normalizeText(rawQuery);
    if (!norm) return { raw: '', tokens: [], expanded: [] };
    const tokens = norm.split(' ').filter(Boolean);
    const expandedSet = new Set();

    // Phrase-level synonyms
    for (const [phrase, targets] of Object.entries(SYNONYM_MAP)) {
      if (norm.includes(phrase)) {
        targets.forEach((t) => expandedSet.add(t));
      }
    }
    // Single-token synonyms
    for (const tok of tokens) {
      if (SYNONYM_MAP[tok]) {
        SYNONYM_MAP[tok].forEach((t) => expandedSet.add(t));
      }
    }
    return { raw: norm, tokens, expanded: Array.from(expandedSet) };
  }

  /* =========================================================================
     3. SEARCH HISTORY & FREQUENTLY USED TOOLS (Workspace-Isolated, Privacy-Safe)
     ========================================================================= */
  const SearchHistory = {
    _recentKey(wsId) { return `orbit:searchRecent:${wsId || 'default'}`; },
    _usageKey(wsId) { return `orbit:toolUsage:${wsId || 'default'}`; },

    isSensitiveQuery(q) {
      const s = String(q || '').trim();
      if (!s || s.length < 2) return true;
      if (/@/.test(s)) return true; // email address
      if (/\d{7,}/.test(s.replace(/[\s\-+()]/g, ''))) return true; // phone / account / ID numbers
      if (/(pan|aadhaar|bank|ifsc|account|password|salary\s*\d)/i.test(s)) return true;
      return false;
    },

    getRecent(wsId) {
      try {
        const arr = JSON.parse(localStorage.getItem(this._recentKey(wsId)) || '[]');
        return Array.isArray(arr) ? arr.slice(0, 6) : [];
      } catch { return []; }
    },

    addRecent(wsId, query) {
      const clean = String(query || '').trim().slice(0, 60);
      if (this.isSensitiveQuery(clean)) return;
      const list = this.getRecent(wsId).filter((q) => q.toLowerCase() !== clean.toLowerCase());
      list.unshift(clean);
      try { localStorage.setItem(this._recentKey(wsId), JSON.stringify(list.slice(0, 6))); } catch {}
    },

    clearRecent(wsId) {
      try { localStorage.removeItem(this._recentKey(wsId)); } catch {}
    },

    recordUsage(wsId, item) {
      if (!item || !item.id || !item.title) return;
      try {
        const map = JSON.parse(localStorage.getItem(this._usageKey(wsId)) || '{}');
        const prev = map[item.id] || { id: item.id, title: item.title, category: item.category, action: item.action, count: 0, lastAt: 0 };
        prev.count += 1;
        prev.lastAt = Date.now();
        prev.title = item.title;
        prev.action = item.action;
        map[item.id] = prev;
        localStorage.setItem(this._usageKey(wsId), JSON.stringify(map));
      } catch {}
    },

    getFrequent(wsId, limit = 4) {
      try {
        const map = JSON.parse(localStorage.getItem(this._usageKey(wsId)) || '{}');
        return Object.values(map)
          .sort((a, b) => (b.count - a.count) || (b.lastAt - a.lastAt))
          .slice(0, limit);
      } catch { return []; }
    },
  };

  /* =========================================================================
     4. IN-MEMORY SEARCH INDEX (Rebuilt on Workspace Load / Mutation)
     ========================================================================= */
  const SearchIndex = {
    wsId: null,
    items: [],

    rebuild(ws) {
      this.items = [];
      this.wsId = ws?.id || null;
      if (!ws) return;

      const empById = new Map();
      (ws.employees || []).forEach((e) => empById.set(e.id, e));
      const empLabel = (id) => {
        const e = empById.get(id);
        return e ? `${e.firstName || ''} ${e.lastName || ''}`.trim() : 'Employee';
      };

      const push = (entry) => {
        const titleNorm = normalizeText(entry.title);
        const descNorm = normalizeText(entry.desc);
        const kwNorm = normalizeText((entry.keywords || []).join(' '));
        const catNorm = normalizeText(SearchCategory.META[entry.category]?.label || entry.category);
        const words = `${titleNorm} ${descNorm} ${kwNorm} ${catNorm}`.split(' ').filter(Boolean);
        this.items.push({
          ...entry,
          _title: titleNorm,
          _desc: descNorm,
          _kw: kwNorm,
          _cat: catNorm,
          _haystack: `${titleNorm} ${descNorm} ${kwNorm} ${catNorm}`,
          _words: Array.from(new Set(words)),
        });
      };

      /* --- A. EMPLOYEES (Privacy-safe: never exposes CTC/salary) --- */
      for (const e of ws.employees || []) {
        const fullName = `${e.firstName || ''} ${e.lastName || ''}`.trim() || 'Unnamed Employee';
        const initials = `${(e.firstName || 'E')[0] || ''}${(e.lastName || '')[0] || ''}`.toUpperCase() || 'EM';
        const phoneMasked = e.phone ? e.phone.replace(/.(?=.{4})/g, '•') : '';
        push({
          id: `emp:${e.id}`,
          category: 'employees',
          title: fullName,
          desc: `${e.designation || 'Team Member'} · ${e.department || 'General'}${e.email ? ` · ${e.email}` : ''}`,
          meta: e.code || e.status || 'Active',
          avatarText: initials,
          keywords: [e.code, e.department, e.designation, e.email, e.phone, phoneMasked, e.location, e.status, 'employee', 'staff', 'profile'],
          action: { type: 'employee_profile', empId: e.id },
        });
      }

      /* --- B. ALL 77 HR GENERATORS --- */
      const gens = root.OrbitGenerators?.GENERATORS || [];
      for (const g of gens) {
        push({
          id: `gen:${g.id}`,
          category: 'generators',
          title: g.name,
          desc: g.desc,
          meta: g.cat.toUpperCase(),
          keywords: [g.id.replace(/-/g, ' '), g.cat, 'generator', 'tool', 'template', g.kind === 'calc' ? 'calculator' : 'document'],
          action: { type: 'generator', genId: g.id },
        });
      }

      /* --- C. DOCUMENTS (Generated HR Docs & Company Policies — no sensitive body dump) --- */
      for (const d of ws.generatedDocs || []) {
        push({
          id: `doc:${d.id}`,
          category: 'documents',
          title: d.title || 'Generated HR Document',
          desc: `HR Document · Ref ${d.refNo || 'N/A'} · ${d.date || ''}`,
          meta: d.refNo || 'Document',
          keywords: [d.refNo, d.date, d.genId, 'document', 'letter', 'pdf'],
          action: { type: 'module', mod: 'documents' },
        });
      }
      for (const p of ws.policies || []) {
        push({
          id: `pol:${p.id}`,
          category: 'documents',
          title: p.title || 'Company Policy',
          desc: `Company Policy · Updated ${p.updatedAt || ''}`,
          meta: 'Policy',
          keywords: ['policy', 'handbook', 'hr document', p.updatedAt],
          action: { type: 'module', mod: 'documents' },
        });
      }

      /* --- D. ATTENDANCE, SHIFTS & TIMESHEETS --- */
      for (const a of (ws.attendance || []).slice(0, 120)) {
        const e = empById.get(a.employeeId);
        const name = empLabel(a.employeeId);
        push({
          id: `att:${a.id}`,
          category: 'attendance',
          title: `${name} — ${a.status || 'Attendance'}`,
          desc: `Date: ${a.date}${a.checkIn ? ` · In ${a.checkIn}` : ''}${a.checkOut ? ` · Out ${a.checkOut}` : ''}${a.late ? ' · Late' : ''}`,
          meta: a.date,
          keywords: [name, e?.code, a.date, a.status, a.late ? 'late' : '', a.overtimeMins ? 'overtime' : '', 'attendance', 'punch'],
          action: { type: 'attendance_date', date: a.date },
        });
      }
      for (const s of ws.shifts || []) {
        push({
          id: `shift:${s.id}`,
          category: 'attendance',
          title: `${s.name} (${s.start} – ${s.end})`,
          desc: `Shift Schedule · Grace period ${s.graceMins || 0} mins`,
          meta: 'Shift',
          keywords: [s.name, s.start, s.end, 'shift', 'schedule', 'attendance', 'work hours'],
          action: { type: 'module', mod: 'shifts' },
        });
      }
      push({
        id: 'mod:timesheets',
        category: 'attendance',
        title: 'Timesheets & Overtime',
        desc: `Log project hours and overtime (${(ws.timesheets || []).length} entries)`,
        meta: 'Module',
        keywords: ['timesheets', 'overtime', 'work hours', 'hours', 'attendance'],
        action: { type: 'module', mod: 'timesheets' },
      });

      /* --- E. LEAVE REQUESTS, POLICIES & HOLIDAYS --- */
      for (const l of ws.leaveRequests || []) {
        const e = empById.get(l.employeeId);
        const name = empLabel(l.employeeId);
        push({
          id: `lv:${l.id}`,
          category: 'leave',
          title: `${name} — ${l.type} Leave (${l.days}d)`,
          desc: `${l.startDate} to ${l.endDate} · Status: ${l.status}`,
          meta: l.status,
          keywords: [name, e?.code, l.type, l.status, l.startDate, l.endDate, l.id, 'leave', 'time off', 'request'],
          action: { type: 'module', mod: 'leave' },
        });
      }
      for (const lp of ws.leavePolicies || []) {
        push({
          id: `lpol:${lp.id}`,
          category: 'leave',
          title: `${lp.name} (${lp.code})`,
          desc: `Leave Policy · ${lp.quota} days/year · ${lp.paid ? 'Paid' : 'Unpaid (LWP)'}`,
          meta: lp.code,
          keywords: [lp.code, lp.name, 'leave policy', 'leave', 'balance'],
          action: { type: 'module', mod: 'leave' },
        });
      }
      for (const h of ws.holidays || []) {
        push({
          id: `hol:${h.id}`,
          category: 'leave',
          title: `${h.name} (Holiday)`,
          desc: `Company Holiday Calendar · ${h.date}`,
          meta: h.date,
          keywords: [h.name, h.date, 'holiday', 'calendar', 'leave'],
          action: { type: 'module', mod: 'leave' },
        });
      }

      /* --- F. PAYROLL (Privacy-Safe: NEVER exposes salary/net amounts in search results) --- */
      push({
        id: 'mod:payroll',
        category: 'payroll',
        title: 'Payroll Dashboard & Monthly Runs',
        desc: `Manage monthly salary cycles, statutory rules & bulk ZIP payslips (${ws.payrollConfig?.financialYear || 'FY 2026-27'})`,
        meta: 'Module',
        keywords: ['payroll', 'salary', 'payslip', 'epf', 'esi', 'tds', 'professional tax', 'reimbursement'],
        action: { type: 'module', mod: 'payroll' },
      });
      for (const r of ws.payrollRuns || []) {
        push({
          id: `pr:${r.id}`,
          category: 'payroll',
          title: `Payroll Run — ${r.period}`,
          desc: `Calculated monthly payroll · ${(r.payslips || []).length} employee payslip(s) ready`,
          meta: 'Calculated',
          keywords: [r.period, r.id, 'payroll', 'payslip', 'salary sheet', 'zip'],
          action: { type: 'module', mod: 'payroll' },
        });
        for (const ps of r.payslips || []) {
          push({
            id: `ps:${r.id}:${ps.employeeId}`,
            category: 'payroll',
            title: `Payslip — ${ps.employeeName} (${r.period})`,
            desc: `Employee ID ${ps.employeeCode} · Paid days: ${ps.paidDays} · Open Payroll to view or download PDF`,
            meta: ps.employeeCode,
            keywords: [ps.employeeName, ps.employeeCode, r.period, 'payslip', 'salary slip', 'payroll'],
            action: { type: 'module', mod: 'payroll' },
          });
        }
      }

      /* --- G. RECRUITMENT --- */
      for (const j of ws.jobs || []) {
        push({
          id: `job:${j.id}`,
          category: 'recruitment',
          title: j.title,
          desc: `Job Opening · ${j.department || 'General'} · ${j.openings || 1} opening(s) · ${j.status || 'Open'}`,
          meta: j.status || 'Open',
          keywords: [j.title, j.department, j.status, 'job', 'opening', 'recruitment', 'hiring'],
          action: { type: 'module', mod: 'recruitment' },
        });
      }
      for (const c of ws.candidates || []) {
        push({
          id: `cand:${c.id}`,
          category: 'recruitment',
          title: c.name,
          desc: `Candidate · Stage: ${c.stage}${c.interviewDate ? ` · Interview ${c.interviewDate}` : ''}`,
          meta: c.stage,
          keywords: [c.name, c.stage, c.interviewDate, 'candidate', 'applicant', 'interview', 'recruitment'],
          action: { type: 'module', mod: 'recruitment' },
        });
      }

      /* --- H. REPORTS --- */
      const reports = [
        { id: 'rep:emp', title: 'Employee Roster Report (CSV)', desc: `Export ${(ws.employees || []).length} employee records`, kw: ['employee', 'roster', 'csv', 'export', 'report'] },
        { id: 'rep:att', title: 'Attendance Register Report (CSV)', desc: `Export ${(ws.attendance || []).length} attendance entries`, kw: ['attendance', 'register', 'csv', 'export', 'report'] },
        { id: 'rep:lv', title: 'Leave Summary Report (CSV)', desc: `Export ${(ws.leaveRequests || []).length} leave applications`, kw: ['leave', 'summary', 'csv', 'export', 'report'] },
        { id: 'rep:pay', title: 'Payroll Register Report (CSV)', desc: `Export ${(ws.payrollRuns || []).length} payroll run(s)`, kw: ['payroll', 'register', 'csv', 'export', 'report'] },
        { id: 'rep:dept', title: 'Department Headcount Report (CSV)', desc: `Export headcount across ${(ws.departments || []).length} departments`, kw: ['department', 'headcount', 'csv', 'export', 'report'] },
      ];
      for (const rep of reports) {
        push({
          id: rep.id,
          category: 'reports',
          title: rep.title,
          desc: rep.desc,
          meta: 'CSV Report',
          keywords: rep.kw,
          action: { type: 'module', mod: 'reports' },
        });
      }

      /* --- I. SETTINGS & WORKSPACE CONFIGURATION --- */
      const settingsItems = [
        { id: 'set:org', title: 'Organisation Profile & Logo', desc: `${ws.orgName} · ${ws.country || 'India'} · Update branding & address`, meta: 'Company', kw: ['organisation profile', 'company profile', 'logo', 'address', 'currency', 'financial year'], action: { type: 'module', mod: 'company' } },
        { id: 'set:curr', title: `Currency & Financial Year (${ws.currency || 'INR'} · ${ws.financialYear || 'FY 2026-27'})`, desc: 'Configure workspace country, financial year and statutory rules', meta: 'Config', kw: ['currency', 'financial year', 'fy', 'country', 'settings'], action: { type: 'module', mod: 'company' } },
        { id: 'set:statutory', title: 'Statutory Payroll Settings (EPF, ESI, PT, TDS)', desc: 'Edit versioned tax regime, state PT & EPF/ESI rules', meta: 'Payroll', kw: ['statutory', 'epf', 'esi', 'pt', 'tds', 'tax', 'payroll settings'], action: { type: 'payroll_cfg' } },
        { id: 'set:leavepol', title: 'Leave Policies & Holiday Calendar', desc: 'Manage custom leave types, annual quotas & holidays', meta: 'Leave', kw: ['leave policies', 'holiday calendar', 'leave settings'], action: { type: 'module', mod: 'leave' } },
        { id: 'set:att', title: 'Attendance & Shift Settings', desc: 'Configure general, flexible & custom work shifts', meta: 'Attendance', kw: ['attendance settings', 'shifts', 'grace period'], action: { type: 'module', mod: 'shifts' } },
        { id: 'set:depts', title: 'Departments & Designations', desc: 'Add or organise company departments and job titles', meta: 'People', kw: ['departments', 'designations', 'roles', 'org chart'], action: { type: 'module', mod: 'departments' } },
        { id: 'set:orgchart', title: 'Organisation Chart', desc: 'Visual reporting structure across departments', meta: 'People', kw: ['organisation chart', 'org chart', 'hierarchy'], action: { type: 'module', mod: 'orgchart' } },
        { id: 'set:perf', title: 'Performance, KPI & KRA Goals', desc: 'Track employee goals, appraisal ratings & reviews', meta: 'Growth', kw: ['performance', 'kpi', 'kra', 'goals', 'appraisal'], action: { type: 'module', mod: 'performance' } },
        { id: 'set:backup', title: 'Data Backup & Export Workspace (JSON)', desc: 'Download a portable local JSON backup of this workspace', meta: 'Backup', kw: ['data backup', 'export data', 'json', 'backup', 'settings'], action: { type: 'module', mod: 'settings' } },
        { id: 'set:import', title: 'Import / Restore Workspace Data', desc: 'Restore a JSON backup or switch local workspaces', meta: 'Import', kw: ['import data', 'restore backup', 'json', 'settings'], action: { type: 'module', mod: 'settings' } },
      ];
      for (const st of settingsItems) {
        push({ ...st, category: 'settings', keywords: [...st.kw, 'settings', 'configuration'] });
      }
    },
  };

  /* =========================================================================
     5. SEARCH PROVIDER (SCORING, FUZZY TYPO TOLERANCE, SYNONYMS & HIGHLIGHT)
     ========================================================================= */
  const SearchProvider = {
    scoreItem(item, queryObj) {
      const { raw, tokens, expanded } = queryObj;
      if (!raw) return 0;

      let score = 0;

      // Exact & prefix title boosts
      if (item._title === raw) score += 160;
      else if (item._title.startsWith(raw)) score += 110;
      else if (item._title.includes(raw)) score += 75;

      // Category direct match
      if (item._cat.includes(raw)) score += 45;

      // Token-by-token scoring (every token must match directly, fuzzily, or via synonym)
      let matchedTokens = 0;
      for (const tok of tokens) {
        if (item._title.includes(tok)) {
          score += item._title.startsWith(tok) ? 38 : 26;
          matchedTokens++;
          continue;
        }
        if (item._kw.includes(tok) || item._desc.includes(tok) || item._cat.includes(tok)) {
          score += 18;
          matchedTokens++;
          continue;
        }
        // Typo tolerance on tokens >= 4 chars
        if (tok.length >= 4) {
          const maxD = tok.length >= 7 ? 2 : 1;
          let bestFuzzy = maxD + 1;
          for (const w of item._words) {
            if (Math.abs(w.length - tok.length) > maxD) continue;
            const d = levenshtein(tok, w, maxD);
            if (d < bestFuzzy) {
              bestFuzzy = d;
              if (d === 1) break;
            }
          }
          if (bestFuzzy <= maxD) {
            score += bestFuzzy === 1 ? 14 : 9;
            matchedTokens++;
          }
        }
      }

      // Synonym bonus
      let synonymHits = 0;
      for (const syn of expanded) {
        if (item._haystack.includes(syn)) {
          score += 24;
          synonymHits++;
        }
      }

      // Require all query tokens to match unless a strong synonym phrase matched
      if (matchedTokens < tokens.length && synonymHits === 0) {
        return 0;
      }

      // Mild category priority tie-breaker (Employees & Generators surface cleanly)
      if (item.category === 'employees') score += 4;
      if (item.category === 'generators') score += 3;

      return score;
    },

    query(rawQuery, categoryFilter = 'all') {
      const qObj = expandQueryTokens(rawQuery);
      if (!qObj.raw) return { all: [], grouped: {}, counts: {}, total: 0 };

      const scored = [];
      for (const item of SearchIndex.items) {
        const s = this.scoreItem(item, qObj);
        if (s > 0) scored.push({ ...item, _score: s });
      }
      scored.sort((a, b) => (b._score - a._score) || a.title.localeCompare(b.title));

      const counts = { all: scored.length };
      const grouped = {};
      for (const it of scored) {
        counts[it.category] = (counts[it.category] || 0) + 1;
        if (!grouped[it.category]) grouped[it.category] = [];
        grouped[it.category].push(it);
      }

      const filtered = categoryFilter === 'all' ? scored : (grouped[categoryFilter] || []);
      return { all: filtered, fullAll: scored, grouped, counts, total: scored.length, qObj };
    },

    highlight(text, rawQuery) {
      const safe = esc(text);
      const tokens = normalizeText(rawQuery).split(' ').filter((t) => t.length >= 2);
      if (!tokens.length) return safe;
      const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length);
      try {
        const re = new RegExp(`(${escaped.join('|')})`, 'gi');
        return safe.replace(re, '<mark>$1</mark>');
      } catch {
        return safe;
      }
    },
  };

  /* =========================================================================
     6. SEARCH SERVICE (COMMAND PALETTE, KEYBOARD NAV, MOBILE VIEW & SRP)
     ========================================================================= */
  const INITIAL_SHORTCUTS = [
    { id: 'sc:emp', title: 'Find an Employee', sub: 'Search directory & profiles', category: 'employees', queryPrefill: 'employee', action: { type: 'module', mod: 'employees' } },
    { id: 'sc:ps', title: 'Generate a Payslip', sub: 'Instant branded PDF salary slip', category: 'generators', action: { type: 'generator', genId: 'payslip-generator' } },
    { id: 'sc:offer', title: 'Create an Offer Letter', sub: 'Editable PDF, DOCX & eSign', category: 'generators', action: { type: 'generator', genId: 'offer-letter' } },
    { id: 'sc:ctc', title: 'Calculate CTC', sub: 'In-hand & statutory breakdown', category: 'generators', action: { type: 'generator', genId: 'ctc-calculator' } },
    { id: 'sc:att', title: 'View Attendance', sub: 'Daily sheet, shifts & overtime', category: 'attendance', action: { type: 'module', mod: 'attendance' } },
    { id: 'sc:lv', title: 'Open Leave Management', sub: 'Requests, balances & policies', category: 'leave', action: { type: 'module', mod: 'leave' } },
  ];

  const ui = {
    isOpen: false,
    query: '',
    overlayCat: 'all',
    selectedIdx: -1,
    flatSelectable: [],
    debounceTimer: null,
    // Dedicated Search Results Page state
    srpQuery: '',
    srpCat: 'all',
    srpSort: 'relevance',
  };

  function bridge() {
    return root.__orbitAppBridge;
  }

  function isMac() {
    return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
  }

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    if (el.isContentEditable) return true;
    return Boolean(el.closest && el.closest('[contenteditable="true"]'));
  }

  function isWorkspaceActive() {
    const wsView = $('orb-workspace-view');
    return Boolean(wsView && !wsView.classList.contains('hidden'));
  }

  function renderIconHtml(item) {
    if (item.category === 'employees' && item.avatarText) {
      return `<span class="orb-us-ic cat-employees" aria-hidden="true">${esc(item.avatarText)}</span>`;
    }
    const meta = SearchCategory.META[item.category] || SearchCategory.META.settings;
    return `<span class="orb-us-ic cat-${esc(item.category)}" aria-hidden="true">${meta.icon || ''}</span>`;
  }

  function executeAction(action, metaItem = null, recordQuery = '') {
    const b = bridge();
    if (!b || !action) return;
    const ws = b.getWorkspace?.();

    if (recordQuery && ws?.id) SearchHistory.addRecent(ws.id, recordQuery);
    if (metaItem && ws?.id) SearchHistory.recordUsage(ws.id, metaItem);

    closeOverlay();

    if (action.type === 'employee_profile') {
      b.switchMod('employees');
      setTimeout(() => b.openEmployeeProfile(action.empId, 'personal'), 40);
    } else if (action.type === 'generator') {
      b.switchMod('generators', action.genId);
    } else if (action.type === 'attendance_date') {
      b.setAttendanceDate(action.date);
      b.switchMod('attendance');
    } else if (action.type === 'payroll_cfg') {
      b.switchMod('payroll');
      setTimeout(() => b.openPayrollCfgModal(), 40);
    } else if (action.type === 'module') {
      b.switchMod(action.mod);
    }
  }

  function openFullResultsPage(query, category = 'all') {
    const b = bridge();
    if (!b) return;
    const ws = b.getWorkspace?.();
    const cleanQ = String(query || '').trim();
    if (cleanQ && ws?.id) SearchHistory.addRecent(ws.id, cleanQ);
    ui.srpQuery = cleanQ;
    ui.srpCat = category || 'all';
    closeOverlay();
    b.switchMod('search');
  }

  /* ---------- Overlay Open / Close ---------- */
  function openOverlay(prefill = '') {
    if (!isWorkspaceActive()) return;
    const ws = bridge()?.getWorkspace?.();
    if (ws && SearchIndex.wsId !== ws.id) SearchIndex.rebuild(ws);

    ui.isOpen = true;
    ui.overlayCat = 'all';
    ui.selectedIdx = -1;

    $('orb-search-trigger')?.classList.add('is-active');
    $('orb-search-trigger')?.setAttribute('aria-expanded', 'true');
    const ov = $('orb-us-overlay');
    ov?.classList.add('is-open');
    ov?.setAttribute('aria-hidden', 'false');

    const inp = $('orb-us-input');
    if (inp) {
      if (typeof prefill === 'string' && prefill) inp.value = prefill;
      ui.query = inp.value;
      renderOverlayContent();
      requestAnimationFrame(() => {
        inp.focus();
        inp.select();
      });
    }
    syncMobileViewportHeight();
  }

  function closeOverlay() {
    if (!ui.isOpen) return;
    ui.isOpen = false;
    $('orb-search-trigger')?.classList.remove('is-active');
    $('orb-search-trigger')?.setAttribute('aria-expanded', 'false');
    const ov = $('orb-us-overlay');
    ov?.classList.remove('is-open');
    ov?.setAttribute('aria-hidden', 'true');
  }

  /* ---------- Render Overlay (Initial State / Live Results / Empty State) ---------- */
  function renderOverlayContent() {
    const body = $('orb-us-body');
    const chipsBar = $('orb-us-chips-bar');
    const clearBtn = $('orb-us-clear');
    const viewAllBtn = $('orb-us-view-all');
    if (!body) return;

    const q = String(ui.query || '').trim();
    const wsId = bridge()?.getWorkspace?.()?.id || 'default';
    clearBtn?.classList.toggle('hidden', q.length === 0);

    ui.flatSelectable = [];

    // 1. INITIAL STATE (No Query)
    if (!q) {
      chipsBar?.classList.add('hidden');
      viewAllBtn?.classList.add('hidden');

      const recent = SearchHistory.getRecent(wsId);
      const frequent = SearchHistory.getFrequent(wsId, 4);

      let html = `
        <div class="orb-us-intro">
          <h3>What are you looking for?</h3>
          <p>Search anything in Orbit: employees, all 77 HR generators, documents, attendance, leave, payroll &amp; settings.</p>
        </div>`;

      if (recent.length) {
        html += `
          <div class="orb-us-sec">
            <div class="orb-us-sec-head">
              <span class="orb-us-sec-title">Recent Searches</span>
              <button type="button" class="orb-us-sec-more" id="orb-us-clear-recent">Clear</button>
            </div>
            <div class="orb-us-recent-wrap">
              ${recent.map((rq) => `<button type="button" class="orb-us-recent-pill" data-run-recent="${esc(rq)}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>${esc(rq)}</span></button>`).join('')}
            </div>
          </div>`;
      }

      if (frequent.length) {
        html += `
          <div class="orb-us-sec">
            <div class="orb-us-sec-head"><span class="orb-us-sec-title">Frequently Used</span></div>
            ${frequent.map((f) => {
              const idx = ui.flatSelectable.length;
              ui.flatSelectable.push({ item: f, action: f.action });
              return `
                <button type="button" class="orb-us-item" data-us-idx="${idx}" role="option">
                  ${renderIconHtml(f)}
                  <span class="orb-us-item-main">
                    <span class="orb-us-item-title">${esc(f.title)}</span>
                    <span class="orb-us-item-desc">Used ${f.count} time${f.count === 1 ? '' : 's'} recently</span>
                  </span>
                  <span class="orb-us-item-meta"><span class="orb-us-meta-tag">${esc(SearchCategory.META[f.category]?.short || 'Tool')}</span><span class="orb-us-enter-ind">↵</span></span>
                </button>`;
            }).join('')}
          </div>`;
      }

      html += `
        <div class="orb-us-sec">
          <div class="orb-us-sec-head"><span class="orb-us-sec-title">Suggested Shortcuts</span></div>
          <div class="orb-us-shortcut-grid">
            ${INITIAL_SHORTCUTS.map((sc) => {
              const idx = ui.flatSelectable.length;
              ui.flatSelectable.push({ item: sc, action: sc.action });
              return `
                <button type="button" class="orb-us-shortcut" data-us-idx="${idx}" role="option">
                  ${renderIconHtml(sc)}
                  <span style="min-width:0">
                    <span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sc.title)}</span>
                    <span class="orb-us-shortcut-sub">${esc(sc.sub)}</span>
                  </span>
                </button>`;
            }).join('')}
          </div>
        </div>`;

      body.innerHTML = html;
      ui.selectedIdx = ui.flatSelectable.length ? 0 : -1;
      applySelectionHighlight();
      bindOverlayEvents(body, wsId);
      return;
    }

    // 2. ACTIVE QUERY — RUN SEARCH PROVIDER
    const res = SearchProvider.query(q, ui.overlayCat);

    // Render Category Filter Chips (only categories with matches)
    if (res.total > 0 && chipsBar) {
      chipsBar.classList.remove('hidden');
      const activeCats = SearchCategory.ORDER.filter((c) => c !== 'top' && res.counts[c] > 0);
      chipsBar.innerHTML = `
        <button type="button" class="orb-us-chip${ui.overlayCat === 'all' ? ' is-active' : ''}" data-us-cat="all">All <span class="orb-us-chip-cnt">${res.total}</span></button>
        ${activeCats.map((c) => `<button type="button" class="orb-us-chip${ui.overlayCat === c ? ' is-active' : ''}" data-us-cat="${c}">${esc(SearchCategory.META[c].short)} <span class="orb-us-chip-cnt">${res.counts[c]}</span></button>`).join('')}`;
      chipsBar.querySelectorAll('[data-us-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ui.overlayCat = btn.dataset.usCat;
          renderOverlayContent();
        });
      });
    } else {
      chipsBar?.classList.add('hidden');
    }

    // 3. NO RESULTS STATE
    if (res.total === 0) {
      viewAllBtn?.classList.add('hidden');
      const fallbackSugs = ['Payslip Generator', 'Offer Letter', 'CTC Calculator', 'Attendance', 'Leave', 'Data Backup'];
      body.innerHTML = `
        <div class="orb-us-empty">
          <strong>No results found.</strong>
          <p>Try another name, keyword or HR tool.</p>
          <div class="orb-us-recent-wrap" style="justify-content:center;margin-top:8px">
            ${fallbackSugs.map((s) => `<button type="button" class="orb-us-recent-pill" data-run-recent="${esc(s)}">${esc(s)}</button>`).join('')}
          </div>
        </div>`;
      ui.selectedIdx = -1;
      bindOverlayEvents(body, wsId);
      return;
    }

    // 4. GROUPED RESULTS (Top Results + Non-Empty Categories, Max 5 per Category)
    viewAllBtn?.classList.remove('hidden');
    if (viewAllBtn) viewAllBtn.textContent = `View all ${res.total} results →`;

    const sectionsHtml = [];
    const renderRow = (it) => {
      const idx = ui.flatSelectable.length;
      ui.flatSelectable.push({ item: it, action: it.action });
      return `
        <button type="button" class="orb-us-item" data-us-idx="${idx}" role="option">
          ${renderIconHtml(it)}
          <span class="orb-us-item-main">
            <span class="orb-us-item-title">${SearchProvider.highlight(it.title, q)}</span>
            <span class="orb-us-item-desc">${SearchProvider.highlight(it.desc, q)}</span>
          </span>
          <span class="orb-us-item-meta">
            ${it.meta ? `<span class="orb-us-meta-tag">${esc(it.meta)}</span>` : ''}
            <span class="orb-us-enter-ind" aria-hidden="true">↵</span>
          </span>
        </button>`;
    };

    if (ui.overlayCat === 'all') {
      const matchedCats = SearchCategory.ORDER.filter((c) => c !== 'top' && (res.grouped[c]?.length || 0) > 0);
      const topIds = new Set();

      // Show "Top Results" when results span multiple categories
      if (matchedCats.length >= 2) {
        const topItems = res.fullAll.slice(0, 3);
        topItems.forEach((t) => topIds.add(t.id));
        sectionsHtml.push(`
          <div class="orb-us-sec">
            <div class="orb-us-sec-head"><span class="orb-us-sec-title">Top Results</span></div>
            ${topItems.map(renderRow).join('')}
          </div>`);
      }

      for (const catKey of matchedCats) {
        const catItems = (res.grouped[catKey] || []).filter((it) => !topIds.has(it.id));
        if (!catItems.length) continue;
        const shown = catItems.slice(0, 5);
        const totalInCat = res.grouped[catKey].length;
        sectionsHtml.push(`
          <div class="orb-us-sec">
            <div class="orb-us-sec-head">
              <span class="orb-us-sec-title">${esc(SearchCategory.META[catKey].label)}</span>
              ${totalInCat > 5 ? `<button type="button" class="orb-us-sec-more" data-view-cat="${catKey}">View all ${totalInCat}</button>` : ''}
            </div>
            ${shown.map(renderRow).join('')}
          </div>`);
      }
    } else {
      const catItems = res.all;
      const shown = catItems.slice(0, 12);
      sectionsHtml.push(`
        <div class="orb-us-sec">
          <div class="orb-us-sec-head">
            <span class="orb-us-sec-title">${esc(SearchCategory.META[ui.overlayCat]?.label || ui.overlayCat)} (${catItems.length})</span>
            ${catItems.length > 12 ? `<button type="button" class="orb-us-sec-more" data-view-cat="${ui.overlayCat}">View all ${catItems.length}</button>` : ''}
          </div>
          ${shown.map(renderRow).join('')}
        </div>`);
    }

    body.innerHTML = sectionsHtml.join('');
    ui.selectedIdx = ui.flatSelectable.length ? 0 : -1;
    applySelectionHighlight();
    bindOverlayEvents(body, wsId);
  }

  function applySelectionHighlight() {
    const nodes = document.querySelectorAll('#orb-us-body [data-us-idx]');
    nodes.forEach((n) => {
      const active = Number(n.dataset.usIdx) === ui.selectedIdx;
      n.classList.toggle('is-selected', active);
      n.setAttribute('aria-selected', String(active));
      if (active) n.scrollIntoView({ block: 'nearest' });
    });
  }

  function bindOverlayEvents(body, wsId) {
    body.querySelectorAll('[data-us-idx]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        ui.selectedIdx = Number(btn.dataset.usIdx);
        applySelectionHighlight();
      });
      btn.addEventListener('click', () => {
        const picked = ui.flatSelectable[Number(btn.dataset.usIdx)];
        if (picked) executeAction(picked.action, picked.item, ui.query);
      });
    });

    body.querySelectorAll('[data-run-recent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = $('orb-us-input');
        if (inp) {
          inp.value = btn.dataset.runRecent;
          ui.query = inp.value;
          ui.overlayCat = 'all';
          renderOverlayContent();
          inp.focus();
        }
      });
    });

    body.querySelector('#orb-us-clear-recent')?.addEventListener('click', () => {
      SearchHistory.clearRecent(wsId);
      renderOverlayContent();
    });

    body.querySelectorAll('[data-view-cat]').forEach((btn) => {
      btn.addEventListener('click', () => openFullResultsPage(ui.query, btn.dataset.viewCat));
    });
  }

  /* ---------- Dedicated Search Results View (Full Page inside Workspace Viewport) ---------- */
  function renderFullResultsPage(vp) {
    const ws = bridge()?.getWorkspace?.();
    if (ws && SearchIndex.wsId !== ws.id) SearchIndex.rebuild(ws);

    const q = String(ui.srpQuery || '').trim();
    const res = q ? SearchProvider.query(q, ui.srpCat) : { all: [], counts: { all: 0 }, total: 0 };
    let list = [...res.all];

    if (ui.srpSort === 'alpha') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (ui.srpSort === 'category') {
      list.sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title));
    }

    const filterCats = ['all', 'employees', 'generators', 'documents', 'attendance', 'leave', 'payroll', 'recruitment', 'reports', 'settings'];

    vp.innerHTML = `
      <div class="orb-srp-header">
        <div>
          <h2 style="font-family:var(--orb-font-head);font-size:20px">Search Results${q ? ` for “${esc(q)}”` : ''}</h2>
          <p class="hint">${q ? `${res.total} total match${res.total === 1 ? '' : 'es'} across your local Orbit workspace` : 'Enter a query below to search across all Orbit modules.'}</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="orb-srp-back">← Back to Dashboard</button>
      </div>

      <div class="orb-srp-bar">
        <input id="orb-srp-input" class="input input-sm" style="flex:1;min-width:200px" type="search" value="${esc(q)}" placeholder="Search employees, tools, documents…" aria-label="Refine search query" />
        <select id="orb-srp-sort" class="select select-sm" aria-label="Sort search results">
          <option value="relevance"${ui.srpSort === 'relevance' ? ' selected' : ''}>Sort: Relevance</option>
          <option value="alpha"${ui.srpSort === 'alpha' ? ' selected' : ''}>Sort: Title A–Z</option>
          <option value="category"${ui.srpSort === 'category' ? ' selected' : ''}>Sort: Category</option>
        </select>
        ${q ? `<button type="button" class="btn btn-ghost btn-sm" id="orb-srp-clear">Clear search</button>` : ''}
      </div>

      <div class="orb-srp-chips" role="tablist" aria-label="Filter results by category">
        ${filterCats.map((c) => {
          const cnt = c === 'all' ? (res.total || 0) : (res.counts[c] || 0);
          if (c !== 'all' && cnt === 0 && ui.srpCat !== c) return '';
          const lbl = c === 'all' ? 'All' : (SearchCategory.META[c]?.short || c);
          return `<button type="button" class="orb-us-chip${ui.srpCat === c ? ' is-active' : ''}" data-srp-cat="${c}">${esc(lbl)} <span class="orb-us-chip-cnt">${cnt}</span></button>`;
        }).join('')}
      </div>

      <div class="orb-srp-list">
        ${list.length ? list.map((it, idx) => `
          <button type="button" class="orb-srp-card" data-srp-idx="${idx}">
            ${renderIconHtml(it)}
            <span class="orb-us-item-main">
              <span class="orb-us-item-title">${SearchProvider.highlight(it.title, q)}</span>
              <span class="orb-us-item-desc">${SearchProvider.highlight(it.desc, q)}</span>
            </span>
            <span class="orb-us-item-meta">
              <span class="orb-us-meta-tag">${esc(SearchCategory.META[it.category]?.short || it.category)}</span>
              ${it.meta ? `<span class="pill pill-cream" style="font-size:10.5px">${esc(it.meta)}</span>` : ''}
            </span>
          </button>`).join('') : `
          <div class="orb-empty">
            ${root.OrbitIllustrations?.empty || ''}
            <strong>${q ? 'No results found.' : 'Search anything in Orbit.'}</strong>
            <span class="hint">${q ? 'Try another name, keyword or HR tool.' : 'Type an employee name, generator, leave status, or setting above.'}</span>
          </div>`}
      </div>`;

    $('orb-srp-back')?.addEventListener('click', () => bridge()?.switchMod?.('dashboard'));
    $('orb-srp-clear')?.addEventListener('click', () => { ui.srpQuery = ''; ui.srpCat = 'all'; renderFullResultsPage(vp); });
    $('orb-srp-sort')?.addEventListener('change', (e) => { ui.srpSort = e.target.value; renderFullResultsPage(vp); });

    let srpDeb = null;
    $('orb-srp-input')?.addEventListener('input', (e) => {
      clearTimeout(srpDeb);
      srpDeb = setTimeout(() => { ui.srpQuery = e.target.value; renderFullResultsPage(vp); }, 100);
    });

    vp.querySelectorAll('[data-srp-cat]').forEach((b) => {
      b.addEventListener('click', () => { ui.srpCat = b.dataset.srpCat; renderFullResultsPage(vp); });
    });

    vp.querySelectorAll('[data-srp-idx]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = list[Number(b.dataset.srpIdx)];
        if (it) executeAction(it.action, it, ui.srpQuery);
      });
    });
  }

  /* ---------- Mobile VisualViewport Sync (Keyboard Resilience) ---------- */
  function syncMobileViewportHeight() {
    const ov = $('orb-us-overlay');
    if (!ov) return;
    if (window.innerWidth <= 767 && window.visualViewport) {
      ov.style.height = `${window.visualViewport.height}px`;
    } else {
      ov.style.height = '';
    }
  }

  /* =========================================================================
     7. INIT & EVENT LISTENERS
     ========================================================================= */
  function init() {
    // OS-aware keyboard shortcut label
    const kbd = $('orb-search-kbd');
    if (kbd) kbd.textContent = isMac() ? '⌘ K' : 'Ctrl + K';

    $('orb-search-trigger')?.addEventListener('click', () => openOverlay());
    $('orb-us-close')?.addEventListener('click', closeOverlay);
    $('orb-us-back')?.addEventListener('click', closeOverlay);
    $('orb-us-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'orb-us-overlay') closeOverlay();
    });

    $('orb-us-clear')?.addEventListener('click', () => {
      const inp = $('orb-us-input');
      if (inp) { inp.value = ''; ui.query = ''; ui.overlayCat = 'all'; renderOverlayContent(); inp.focus(); }
    });

    $('orb-us-view-all')?.addEventListener('click', () => openFullResultsPage(ui.query, ui.overlayCat));

    $('orb-us-input')?.addEventListener('input', (e) => {
      ui.query = e.target.value;
      clearTimeout(ui.debounceTimer);
      ui.debounceTimer = setTimeout(() => {
        ui.overlayCat = 'all';
        renderOverlayContent();
      }, 85);
    });

    $('orb-us-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeOverlay();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (ui.flatSelectable.length) {
          ui.selectedIdx = (ui.selectedIdx + 1) % ui.flatSelectable.length;
          applySelectionHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (ui.flatSelectable.length) {
          ui.selectedIdx = (ui.selectedIdx - 1 + ui.flatSelectable.length) % ui.flatSelectable.length;
          applySelectionHighlight();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey && ui.query.trim()) {
          openFullResultsPage(ui.query, ui.overlayCat);
          return;
        }
        if (ui.selectedIdx >= 0 && ui.flatSelectable[ui.selectedIdx]) {
          const picked = ui.flatSelectable[ui.selectedIdx];
          executeAction(picked.action, picked.item, ui.query);
        } else if (ui.query.trim()) {
          openFullResultsPage(ui.query, ui.overlayCat);
        }
      }
    });

    // Global Ctrl+K / Cmd+K & Escape (strictly non-interfering with text editors, inputs & forms)
    document.addEventListener('keydown', (e) => {
      if (!isWorkspaceActive()) return;

      if (e.key === 'Escape' && ui.isOpen) {
        e.preventDefault();
        closeOverlay();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        // Do not hijack shortcuts inside text editors, inputs, textareas, or forms (except toggling from our own search bar)
        if (!ui.isOpen && isEditableTarget(e.target)) return;
        e.preventDefault();
        if (ui.isOpen) closeOverlay();
        else openOverlay();
      }
    });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncMobileViewportHeight, { passive: true });
    }
    window.addEventListener('resize', syncMobileViewportHeight, { passive: true });

    // Expose public SearchService API for orbit-app.js & automated testing
    root.__orbitSearch = {
      SearchCategory,
      SearchIndex,
      SearchProvider,
      SearchHistory,
      open: openOverlay,
      close: closeOverlay,
      onWorkspaceChanged: (ws) => SearchIndex.rebuild(ws),
      renderFullResultsPage,
      recordUsage: (wsId, item) => SearchHistory.recordUsage(wsId, item),
    };

    const existingWs = bridge()?.getWorkspace?.();
    if (existingWs) SearchIndex.rebuild(existingWs);
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);

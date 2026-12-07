(function (root) {
  'use strict';

  const DB_NAME = 'OrbitWorkspacesDB_v2';
  const STORE_WS = 'workspaces';
  const PREFS_KEY = 'orbit:uiPrefsV2';
  const SESS_WS_KEY = 'orbit:activeWsIdV2';

  function uid(prefix = 'id') {
    const b = new Uint8Array(5);
    crypto.getRandomValues(b);
    return `${prefix}_${Date.now().toString(36)}_${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`;
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  /* =========================================================================
     1. CONFIGURABLE, DATE-VERSIONED INDIAN PAYROLL ENGINE (ESTIMATE LABELED)
     ========================================================================= */
  function createDefaultPayrollConfig(fy = 'FY 2026-27', currency = 'INR') {
    const symMap = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SGD: 'S$' };
    return {
      financialYear: fy,
      effectiveDate: '2026-04-01',
      currency,
      currencySymbol: symMap[currency] || '₹',
      regime: 'new',
      epfEnabled: currency === 'INR',
      epfEmployeePct: 12,
      epfEmployerPct: 12,
      epfWageCeiling: 15000,
      esiEnabled: currency === 'INR',
      esiEmployeePct: 0.75,
      esiEmployerPct: 3.25,
      esiGrossThreshold: 21000,
      ptEnabled: currency === 'INR',
      ptState: 'Maharashtra',
      ptMonthlyFlat: 200,
      lwfEnabled: false,
      lwfMonthly: 25,
      standardDeduction: 75000,
      cessPct: 4,
      newSlabs: [
        { upto: 400000, rate: 0 },
        { upto: 800000, rate: 5 },
        { upto: 1200000, rate: 10 },
        { upto: 1600000, rate: 15 },
        { upto: 2000000, rate: 20 },
        { upto: 2400000, rate: 25 },
        { upto: Infinity, rate: 30 },
      ],
      oldSlabs: [
        { upto: 250000, rate: 0 },
        { upto: 500000, rate: 5 },
        { upto: 1000000, rate: 20 },
        { upto: Infinity, rate: 30 },
      ],
    };
  }

  function estimateAnnualTax(taxable, cfg) {
    const slabs = cfg.regime === 'old' ? cfg.oldSlabs : cfg.newSlabs;
    let prev = 0, tax = 0;
    for (const s of slabs) {
      if (taxable <= prev) break;
      const band = Math.min(taxable, s.upto) - prev;
      if (band > 0) tax += band * (s.rate / 100);
      prev = s.upto;
    }
    if (cfg.regime === 'new' && taxable <= 1200000) tax = 0;
    return Math.round(tax * (1 + (cfg.cessPct || 4) / 100));
  }

  function calculateSalary(emp, cfgInput, adj = {}) {
    const cfg = cfgInput || createDefaultPayrollConfig();
    const annualCtc = Math.max(0, Number(emp.annualCtc) || 0);
    const totalDays = Math.max(1, Number(adj.totalDays) || 30);
    const lopDays = Math.max(0, Math.min(totalDays, Number(adj.lopDays) || 0));
    const paidDays = totalDays - lopDays;
    const ratio = paidDays / totalDays;

    const monthlyFull = annualCtc / 12;
    const basic = Math.round((emp.basicMonthly || monthlyFull * 0.45) * ratio);
    const hra = Math.round((emp.hraMonthly || basic * 0.40) * (emp.hraMonthly ? ratio : 1));
    const conveyance = Math.round((emp.conveyanceMonthly || Math.min(1600, monthlyFull * 0.05)) * ratio);
    const special = Math.max(0, Math.round(monthlyFull * ratio - basic - hra - conveyance));
    const overtimeHrs = Math.max(0, Number(adj.overtimeHrs) || 0);
    const overtimePay = Math.round(overtimeHrs * (monthlyFull / (totalDays * 8)) * 1.5);
    const bonus = Math.round(Number(adj.bonus) || 0);
    const arrears = Math.round(Number(adj.arrears) || 0);
    const reimbursements = Math.round(Number(adj.reimbursements) || 0);
    const gross = basic + hra + conveyance + special + overtimePay + bonus + arrears;

    const epfBase = Math.min(basic, cfg.epfWageCeiling || 15000);
    const epfEmp = cfg.epfEnabled ? Math.round(epfBase * ((cfg.epfEmployeePct || 12) / 100)) : 0;
    const epfEr = cfg.epfEnabled ? Math.round(epfBase * ((cfg.epfEmployerPct || 12) / 100)) : 0;
    const esiElig = cfg.esiEnabled && gross > 0 && gross <= (cfg.esiGrossThreshold || 21000);
    const esiEmp = esiElig ? Math.ceil(gross * ((cfg.esiEmployeePct || 0.75) / 100)) : 0;
    const esiEr = esiElig ? Math.ceil(gross * ((cfg.esiEmployerPct || 3.25) / 100)) : 0;
    const pt = cfg.ptEnabled && gross >= 10000 ? Math.round(cfg.ptMonthlyFlat || 200) : 0;
    const lwf = cfg.lwfEnabled ? Math.round(cfg.lwfMonthly || 25) : 0;
    const loanEmi = Math.round(Number(adj.loanEmi) || 0);

    const annualTaxable = Math.max(0, annualCtc - (cfg.standardDeduction || 75000));
    const tds = cfg.currency === 'INR' ? Math.round(estimateAnnualTax(annualTaxable, cfg) / 12) : 0;

    const deductions = { epf: epfEmp, esi: esiEmp, pt, tds, lwf, loanEmi };
    const totalDeductions = Object.values(deductions).reduce((a, b) => a + b, 0);
    const netPay = Math.max(0, gross - totalDeductions + reimbursements);

    return {
      employeeId: emp.id || '',
      employeeCode: emp.code || 'EMP-001',
      employeeName: `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || 'Employee',
      department: emp.department || 'General',
      designation: emp.designation || 'Associate',
      totalDays,
      paidDays,
      lopDays,
      earnings: { basic, hra, conveyance, special, overtimePay, bonus, arrears, reimbursements },
      deductions,
      employerContributions: { epf: epfEr, esi: esiEr },
      grossPay: gross,
      totalDeductions,
      netPay,
      financialYear: cfg.financialYear,
      regime: cfg.regime,
      isEstimate: true,
    };
  }

  /* =========================================================================
     2. CLEAN LOCAL WORKSPACE & ISOLATED SAMPLE WORKSPACE
     ========================================================================= */
  function createWorkspace({ orgName = 'My Organisation', hrName = 'HR Manager', logoDataUrl = '', country = 'India', currency = 'INR', financialYear = 'FY 2026-27' } = {}) {
    return {
      id: uid('ws'),
      orgName,
      hrName,
      logoDataUrl,
      country,
      currency,
      financialYear,
      isSample: false,
      address: '',
      website: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      lastBackupAt: null,
      payrollConfig: createDefaultPayrollConfig(financialYear, currency),
      departments: ['Engineering', 'People & HR', 'Finance', 'Operations', 'Design'],
      designations: ['Manager', 'Senior Executive', 'Engineer', 'HR Specialist', 'Associate'],
      customFields: [],
      holidays: [
        { id: 'h1', name: 'New Year Day', date: '2027-01-01' },
        { id: 'h2', name: 'Republic Day', date: '2027-01-26' },
      ],
      shifts: [
        { id: 's1', name: 'General Shift', start: '09:30', end: '18:30', graceMins: 15 },
        { id: 's2', name: 'Flexible Shift', start: '10:00', end: '19:00', graceMins: 30 },
      ],
      leavePolicies: [
        { id: 'lp1', code: 'EL', name: 'Earned / Privilege Leave', quota: 18, paid: true },
        { id: 'lp2', code: 'CL', name: 'Casual Leave', quota: 8, paid: true },
        { id: 'lp3', code: 'SL', name: 'Sick Leave', quota: 10, paid: true },
        { id: 'lp4', code: 'UL', name: 'Unpaid Leave (LWP)', quota: 365, paid: false },
        { id: 'lp5', code: 'CO', name: 'Compensatory Off', quota: 12, paid: true },
      ],
      employees: [],
      attendance: [],
      timesheets: [],
      leaveRequests: [],
      payrollRuns: [],
      reimbursements: [],
      loans: [],
      jobs: [],
      candidates: [],
      goals: [],
      reviews: [],
      policies: [
        { id: 'pol1', title: 'Leave & Attendance Policy', updatedAt: todayIso(), content: 'Standard working hours are 9:30 AM to 6:30 PM with a 15-minute grace window. Employees accrue Earned, Casual, and Sick leave annually.' },
      ],
      generatedDocs: [],
      savedTemplates: [],
      activities: [
        { id: uid('act'), text: `Created local HR workspace "${orgName}"`, at: Date.now() },
      ],
      notifications: [
        { id: uid('n'), text: 'Your HR workspace is stored locally in IndexedDB. Export a JSON backup regularly.', read: false, at: Date.now() },
      ],
    };
  }

  function createSampleWorkspace() {
    const today = todayIso();
    const ws = createWorkspace({ orgName: 'Terracotta Studio (Sample)', hrName: 'Meera Kulkarni', country: 'India', currency: 'INR', financialYear: 'FY 2026-27' });
    ws.id = 'ws_orbit_sample';
    ws.isSample = true;
    ws.address = 'Lower Parel, Mumbai, Maharashtra 400013';
    ws.employees = [
      { id: 'e1', code: 'EMP-001', firstName: 'Rohan', lastName: 'Deshmukh', email: 'rohan@terracotta.sample', phone: '+91 98201 33445', dob: '1993-12-11', address: 'Bandra West, Mumbai', emergencyContact: 'Neha Deshmukh (+91 98201 00112)', department: 'Engineering', designation: 'Senior Engineer', manager: 'Meera Kulkarni', location: 'Mumbai HQ', joiningDate: '2024-04-15', probationMonths: 3, type: 'Full-Time', status: 'Active', annualCtc: 1800000, leaveBalances: { EL: 14, CL: 6, SL: 9, CO: 2 }, history: [{ date: '2024-04-15', event: 'Joined as Senior Engineer' }] },
      { id: 'e2', code: 'EMP-002', firstName: 'Ananya', lastName: 'Iyer', email: 'ananya@terracotta.sample', phone: '+91 98450 77881', dob: '1995-12-18', address: 'Indiranagar, Bengaluru', emergencyContact: 'Suresh Iyer (+91 98450 11002)', department: 'Design', designation: 'Lead Designer', manager: 'Meera Kulkarni', location: 'Bengaluru Studio', joiningDate: '2024-09-01', probationMonths: 3, type: 'Full-Time', status: 'Active', annualCtc: 1440000, leaveBalances: { EL: 16, CL: 7, SL: 8, CO: 1 }, history: [{ date: '2024-09-01', event: 'Joined as Lead Designer' }] },
      { id: 'e3', code: 'EMP-003', firstName: 'Kabir', lastName: 'Verma', email: 'kabir@terracotta.sample', phone: '+91 98111 44552', dob: '1990-05-03', address: 'Andheri East, Mumbai', emergencyContact: 'Ritu Verma (+91 98111 88771)', department: 'Finance', designation: 'Finance Manager', manager: 'Meera Kulkarni', location: 'Mumbai HQ', joiningDate: '2023-11-20', probationMonths: 6, type: 'Full-Time', status: 'Active', annualCtc: 1620000, leaveBalances: { EL: 15, CL: 8, SL: 10, CO: 0 }, history: [{ date: '2023-11-20', event: 'Joined as Finance Manager' }] },
      { id: 'e4', code: 'EMP-004', firstName: 'Devika', lastName: 'Menon', email: 'devika@terracotta.sample', phone: '+91 98451 66772', dob: '1997-02-14', address: 'Kochi, Kerala', emergencyContact: 'Rajesh Menon (+91 98451 11220)', department: 'Operations', designation: 'HR Specialist', manager: 'Meera Kulkarni', location: 'Remote', joiningDate: '2026-10-05', probationMonths: 3, type: 'Full-Time', status: 'Active', annualCtc: 840000, leaveBalances: { EL: 18, CL: 8, SL: 10, CO: 0 }, history: [{ date: '2026-10-05', event: 'Joined as HR Specialist' }] },
    ];
    ws.attendance = [
      { id: 'a1', employeeId: 'e1', date: today, status: 'Present', checkIn: '09:26', checkOut: '18:35', late: false, overtimeMins: 0, note: '' },
      { id: 'a2', employeeId: 'e2', date: today, status: 'Present', checkIn: '09:52', checkOut: '', late: true, overtimeMins: 0, note: 'Traffic delay' },
      { id: 'a3', employeeId: 'e3', date: today, status: 'Present', checkIn: '09:18', checkOut: '', late: false, overtimeMins: 30, note: '' },
      { id: 'a4', employeeId: 'e4', date: today, status: 'On Leave', checkIn: '', checkOut: '', late: false, overtimeMins: 0, note: 'Casual Leave' },
    ];
    ws.leaveRequests = [
      { id: 'lr1', employeeId: 'e1', type: 'EL', startDate: '2026-12-21', endDate: '2026-12-22', days: 2, reason: 'Family travel', status: 'Pending' },
      { id: 'lr2', employeeId: 'e4', type: 'CL', startDate: today, endDate: today, days: 1, reason: 'Personal work', status: 'Approved' },
    ];
    ws.reimbursements = [
      { id: 'rm1', employeeId: 'e2', category: 'Travel', amount: 3400, date: '2026-12-03', status: 'Pending' },
    ];
    ws.jobs = [
      { id: 'j1', title: 'Frontend Developer', department: 'Engineering', openings: 1, status: 'Open' },
      { id: 'j2', title: 'Operations Coordinator', department: 'Operations', openings: 1, status: 'Open' },
    ];
    ws.candidates = [
      { id: 'c1', jobId: 'j1', name: 'Nikhil Joshi', email: 'nikhil@example.com', stage: 'Interview', interviewDate: '2026-12-09', notes: 'Strong JS & CSS portfolio' },
      { id: 'c2', jobId: 'j1', name: 'Tanvi Shah', email: 'tanvi@example.com', stage: 'Offer', interviewDate: '2026-12-04', notes: 'Recommended by tech panel' },
      { id: 'c3', jobId: 'j2', name: 'Arjun Nair', email: 'arjun@example.com', stage: 'Screening', interviewDate: '', notes: '3 yrs operations background' },
    ];
    ws.goals = [
      { id: 'g1', employeeId: 'e1', title: 'Reduce release turnaround by 30%', cycle: 'Q4 2026', weight: 50, progress: 80, rating: 4.5 },
      { id: 'g2', employeeId: 'e2', title: 'Refresh client onboarding templates', cycle: 'Q4 2026', weight: 40, progress: 90, rating: 4.7 },
    ];
    const slips = ws.employees.map((e) => calculateSalary(e, ws.payrollConfig, { totalDays: 31, lopDays: 0 }));
    ws.payrollRuns = [{
      id: 'pr1', period: 'December 2026', createdAt: Date.now() - 86400000,
      totalGross: slips.reduce((s, x) => s + x.grossPay, 0),
      totalDeductions: slips.reduce((s, x) => s + x.totalDeductions, 0),
      totalNet: slips.reduce((s, x) => s + x.netPay, 0),
      payslips: slips,
    }];
    ws.activities.unshift({ id: uid('act'), text: 'Sample workspace populated with 4 employees & Dec 2026 payroll preview', at: Date.now() });
    return ws;
  }

  /* =========================================================================
     3. INDEXEDDB STORAGE + PREFS (LOCALSTORAGE) + SESSION (SESSIONSTORAGE)
     ========================================================================= */
  let dbProm = null;
  function openDb() {
    if (dbProm) return dbProm;
    dbProm = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_WS)) db.createObjectStore(STORE_WS, { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbProm;
  }

  async function saveWorkspace(ws) {
    ws.updatedAt = Date.now();
    const db = await openDb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE_WS, 'readwrite');
      tx.objectStore(STORE_WS).put(ws);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async function loadWorkspace(id) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction(STORE_WS, 'readonly').objectStore(STORE_WS).get(id);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  }

  async function listWorkspaces() {
    const db = await openDb();
    return new Promise((res, rej) => {
      const r = db.transaction(STORE_WS, 'readonly').objectStore(STORE_WS).getAll();
      r.onsuccess = () => res((r.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      r.onerror = () => rej(r.error);
    });
  }

  async function deleteWorkspace(id) {
    const db = await openDb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE_WS, 'readwrite');
      tx.objectStore(STORE_WS).delete(id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async function clearAllWorkspaces() {
    const db = await openDb();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE_WS, 'readwrite');
      tx.objectStore(STORE_WS).clear();
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  function getPrefs() {
    try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch { return {}; }
  }
  function savePrefs(patch) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ ...getPrefs(), ...patch })); } catch {}
  }
  function getActiveWsId() {
    try { return sessionStorage.getItem(SESS_WS_KEY) || getPrefs().lastWorkspaceId || ''; } catch { return ''; }
  }
  function setActiveWsId(id) {
    try {
      if (id) { sessionStorage.setItem(SESS_WS_KEY, id); savePrefs({ lastWorkspaceId: id }); }
      else { sessionStorage.removeItem(SESS_WS_KEY); }
    } catch {}
  }

  /* =========================================================================
     4. CLIENT-SIDE PDF, DOCX, ZIP & OPEN SIGN ESIGNATURE EXPORTERS
     ========================================================================= */
  function safeAscii(str) {
    return String(str ?? '').replace(/₹/g, 'INR ').replace(/[^\x20-\x7E\n]/g, ' ');
  }

  async function buildLetterPdfBytes(ws, { title, refNo, date, body, signerName, signerTitle }) {
    if (!window.PDFLib) throw new Error('PDF library still loading.');
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const doc = await PDFDocument.create();
    let page = doc.addPage([595, 842]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const reg = await doc.embedFont(StandardFonts.Helvetica);

    // Header band
    page.drawRectangle({ x: 0, y: 760, width: 595, height: 82, color: rgb(0.973, 0.965, 0.949) });
    let titleX = 46;
    if (ws?.logoDataUrl && ws.logoDataUrl.startsWith('data:image/')) {
      try {
        const b64 = ws.logoDataUrl.split(',')[1];
        const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const img = ws.logoDataUrl.includes('png') ? await doc.embedPng(raw) : await doc.embedJpg(raw);
        const sc = Math.min(44 / img.height, 110 / img.width);
        page.drawImage(img, { x: 46, y: 778, width: img.width * sc, height: img.height * sc });
        titleX = 46 + img.width * sc + 14;
      } catch (_) {}
    }
    page.drawText(safeAscii(ws?.orgName || 'Organisation'), { x: titleX, y: 804, size: 16, font: bold, color: rgb(0.16, 0.15, 0.13) });
    if (ws?.address) page.drawText(safeAscii(ws.address).slice(0, 74), { x: titleX, y: 786, size: 8.5, font: reg, color: rgb(0.47, 0.45, 0.43) });
    page.drawText(`Ref: ${safeAscii(refNo || 'ORB-DOC')}   |   Date: ${safeAscii(date || todayIso())}`, { x: 46, y: 738, size: 9, font: reg, color: rgb(0.47, 0.45, 0.43) });
    page.drawText(safeAscii(title).toUpperCase(), { x: 46, y: 712, size: 13.5, font: bold, color: rgb(0.79, 0.42, 0.31) });
    page.drawLine({ start: { x: 46, y: 702 }, end: { x: 549, y: 702 }, thickness: 1, color: rgb(0.91, 0.90, 0.87) });

    // Wrapped body paragraphs
    let y = 680;
    const maxChars = 84;
    for (const para of safeAscii(body).split('\n')) {
      if (!para.trim()) { y -= 12; continue; }
      const words = para.split(/\s+/);
      let line = '';
      for (const w of words) {
        if ((line + ' ' + w).trim().length > maxChars) {
          if (y < 95) { page = doc.addPage([595, 842]); y = 790; }
          page.drawText(line.trim(), { x: 46, y, size: 10.5, font: reg, color: rgb(0.16, 0.15, 0.13) });
          y -= 16;
          line = w;
        } else {
          line = (line + ' ' + w).trim();
        }
      }
      if (line) {
        if (y < 95) { page = doc.addPage([595, 842]); y = 790; }
        page.drawText(line, { x: 46, y, size: 10.5, font: reg, color: rgb(0.16, 0.15, 0.13) });
        y -= 17;
      }
    }

    if (y < 140) { page = doc.addPage([595, 842]); y = 760; }
    y = Math.min(y - 24, 175);
    page.drawText('For ' + safeAscii(ws?.orgName || 'Organisation'), { x: 46, y, size: 10, font: bold, color: rgb(0.16, 0.15, 0.13) });
    page.drawLine({ start: { x: 46, y: y - 34 }, end: { x: 220, y: y - 34 }, thickness: 1, color: rgb(0.45, 0.43, 0.41) });
    page.drawText(safeAscii(signerName || ws?.hrName || 'Authorised Signatory'), { x: 46, y: y - 48, size: 10, font: bold, color: rgb(0.16, 0.15, 0.13) });
    page.drawText(safeAscii(signerTitle || 'Human Resources'), { x: 46, y: y - 61, size: 9, font: reg, color: rgb(0.47, 0.45, 0.43) });
    page.drawText('Generated locally with Orbit by Open Sign (opensign.in/orbit)', { x: 46, y: 34, size: 8, font: reg, color: rgb(0.6, 0.58, 0.55) });

    return await doc.save();
  }

  async function buildPayslipPdfBytes(ws, slip, period) {
    if (!window.PDFLib) throw new Error('PDF library still loading.');
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const cur = (n) => `${ws?.currency || 'INR'} ${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

    page.drawRectangle({ x: 0, y: 760, width: 595, height: 82, color: rgb(0.973, 0.965, 0.949) });
    page.drawText(safeAscii(ws?.orgName || 'Organisation'), { x: 44, y: 806, size: 17, font: bold, color: rgb(0.16, 0.15, 0.13) });
    page.drawText(`SALARY SLIP FOR ${safeAscii(period).toUpperCase()}  |  Orbit by Open Sign`, { x: 44, y: 782, size: 9.5, font: reg, color: rgb(0.47, 0.45, 0.43) });

    let y = 728;
    const meta = [
      ['Employee Name', slip.employeeName, 'Employee ID', slip.employeeCode],
      ['Department', slip.department, 'Designation', slip.designation],
      ['Paid Days', `${slip.paidDays} / ${slip.totalDays} (LOP ${slip.lopDays})`, 'Financial Year', `${slip.financialYear} (${String(slip.regime || 'new').toUpperCase()})`],
    ];
    for (const [k1, v1, k2, v2] of meta) {
      page.drawText(k1, { x: 44, y, size: 9, font: bold, color: rgb(0.47, 0.45, 0.43) });
      page.drawText(safeAscii(v1), { x: 145, y, size: 10, font: reg, color: rgb(0.16, 0.15, 0.13) });
      page.drawText(k2, { x: 324, y, size: 9, font: bold, color: rgb(0.47, 0.45, 0.43) });
      page.drawText(safeAscii(v2), { x: 418, y, size: 10, font: reg, color: rgb(0.16, 0.15, 0.13) });
      y -= 22;
    }

    y -= 12;
    page.drawRectangle({ x: 44, y: y - 4, width: 244, height: 22, color: rgb(0.95, 0.92, 0.87) });
    page.drawRectangle({ x: 308, y: y - 4, width: 244, height: 22, color: rgb(0.95, 0.92, 0.87) });
    page.drawText('EARNINGS', { x: 54, y: y + 3, size: 9.5, font: bold, color: rgb(0.16, 0.15, 0.13) });
    page.drawText('DEDUCTIONS (ESTIMATED)', { x: 318, y: y + 3, size: 9.5, font: bold, color: rgb(0.16, 0.15, 0.13) });

    const er = [
      ['Basic Salary', slip.earnings.basic],
      ['House Rent Allowance (HRA)', slip.earnings.hra],
      ['Conveyance Allowance', slip.earnings.conveyance],
      ['Special Allowance', slip.earnings.special],
      ['Overtime / Bonus / Arrears', (slip.earnings.overtimePay || 0) + (slip.earnings.bonus || 0) + (slip.earnings.arrears || 0)],
      ['Reimbursements', slip.earnings.reimbursements || 0],
    ];
    const dd = [
      ['Provident Fund (EPF)', slip.deductions.epf],
      ['ESI Contribution', slip.deductions.esi],
      ['Professional Tax', slip.deductions.pt],
      ['Estimated TDS', slip.deductions.tds],
      ['Loan / Advance EMI', slip.deductions.loanEmi],
      ['Labour Welfare Fund', slip.deductions.lwf],
    ];

    let ry = y - 26;
    for (let i = 0; i < er.length; i++) {
      page.drawText(er[i][0], { x: 54, y: ry, size: 9.5, font: reg, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(cur(er[i][1]), { x: 204, y: ry, size: 9.5, font: bold, color: rgb(0.16, 0.15, 0.13) });
      page.drawText(dd[i][0], { x: 318, y: ry, size: 9.5, font: reg, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(cur(dd[i][1]), { x: 468, y: ry, size: 9.5, font: bold, color: rgb(0.16, 0.15, 0.13) });
      ry -= 22;
    }

    ry -= 14;
    page.drawRectangle({ x: 44, y: ry - 14, width: 508, height: 46, color: rgb(0.898, 0.933, 0.886) });
    page.drawText(`Gross Pay: ${cur(slip.grossPay)}   |   Total Deductions: ${cur(slip.totalDeductions)}`, { x: 56, y: ry + 14, size: 9.5, font: reg, color: rgb(0.2, 0.33, 0.19) });
    page.drawText(`NET PAYABLE: ${cur(slip.netPay)}`, { x: 56, y: ry - 4, size: 13.5, font: bold, color: rgb(0.16, 0.15, 0.13) });

    page.drawText('Note: Statutory deductions (EPF, ESI, PT, TDS) are estimates based on configured rules; verify before filing.', { x: 44, y: 42, size: 8, font: reg, color: rgb(0.55, 0.53, 0.5) });
    return await doc.save();
  }

  function downloadBlob(blob, filename) {
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  function exportDocx(ws, { title, refNo, date, body, signerName, signerTitle }) {
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head><body style="font-family:Calibri,Arial,sans-serif;padding:36px;color:#292722;line-height:1.6">
      <h2 style="margin:0">${ws?.orgName || 'Organisation'}</h2>
      <p style="color:#77736D;font-size:12px;margin:4px 0 18px">Ref: ${refNo || 'ORB-DOC'} | Date: ${date || todayIso()}</p>
      <h3 style="color:#C96C4E;border-bottom:1px solid #EAE6DE;padding-bottom:6px">${title}</h3>
      <div style="white-space:pre-wrap;margin:18px 0">${String(body || '').replace(/</g, '&lt;')}</div>
      <p style="margin-top:42px"><strong>For ${ws?.orgName || 'Organisation'}</strong><br/><br/>________________________<br/><strong>${signerName || ws?.hrName || 'Authorised Signatory'}</strong><br/>${signerTitle || 'Human Resources'}</p>
    </body></html>`;
    downloadBlob(new Blob([html], { type: 'application/msword;charset=utf-8' }), `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.doc`);
  }

  async function sendPdfToOpenSign(bytes, filename) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    sessionStorage.setItem('opensign:generatedInvoicePdf', JSON.stringify({ fileName: filename, base64: btoa(bin) }));
    window.open('../index.html', '_blank', 'noopener');
  }

  root.OrbitEngine = {
    uid,
    todayIso,
    createDefaultPayrollConfig,
    calculateSalary,
    createWorkspace,
    createSampleWorkspace,
    saveWorkspace,
    loadWorkspace,
    listWorkspaces,
    deleteWorkspace,
    clearAllWorkspaces,
    getPrefs,
    savePrefs,
    getActiveWsId,
    setActiveWsId,
    buildLetterPdfBytes,
    buildPayslipPdfBytes,
    downloadBlob,
    exportDocx,
    sendPdfToOpenSign,
  };
})(typeof window !== 'undefined' ? window : globalThis);

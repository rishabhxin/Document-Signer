(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------- Storage Keys (Preserving All Existing Local Storage Keys) ---------- */
  const DRAFT_KEY = "opensign:payslipDraftV1";
  const PROFILES_KEY = "opensign:payslipProfilesV1";
  const HISTORY_KEY = "opensign:payslipHistoryV1";
  const STRUCTURES_KEY = "opensign:payslipCustomStructuresV1";
  const FORMULAS_KEY = "opensign:payslipSavedFormulasV1";
  const COMPANY_KEY = "opensign:payslipCompanyV1";

  const CURRENCIES = {
    INR: { symbol: "₹", pdfSymbol: "Rs. ", name: "Rupees", sub: "Paise", indianNum: true },
    USD: { symbol: "$", pdfSymbol: "$", name: "Dollars", sub: "Cents", indianNum: false },
    EUR: { symbol: "€", pdfSymbol: "EUR ", name: "Euros", sub: "Cents", indianNum: false },
    GBP: { symbol: "£", pdfSymbol: "GBP ", name: "Pounds", sub: "Pence", indianNum: false },
    AED: { symbol: "AED ", pdfSymbol: "AED ", name: "Dirhams", sub: "Fils", indianNum: false },
    SGD: { symbol: "S$", pdfSymbol: "S$", name: "Singapore Dollars", sub: "Cents", indianNum: false },
  };

  const BRAND_SWATCHES = [
    { name: "Lavender Accent", hex: "#8176D9" },
    { name: "Inkwell", hex: "#191925" },
    { name: "Mint Teal", hex: "#31B995" },
    { name: "Enterprise Blue", hex: "#056CB8" },
    { name: "Slate", hex: "#475569" },
    { name: "Coral Rose", hex: "#C85A64" },
  ];

  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  // Clean inline SVG line icons (zero emojis)
  const SVG_GRIP = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="4" r="1.1"/><circle cx="10.5" cy="4" r="1.1"/><circle cx="5.5" cy="8" r="1.1"/><circle cx="10.5" cy="8" r="1.1"/><circle cx="5.5" cy="12" r="1.1"/><circle cx="10.5" cy="12" r="1.1"/></svg>`;
  const SVG_EYE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const SVG_EYE_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2"/><path d="M9.9 5.2A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.3 4.3"/><path d="M6.6 6.6A18.3 18.3 0 0 0 2 12s3.5 7 10 7c1.6 0 3-.4 4.2-1"/></svg>`;
  const SVG_DUP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  const SVG_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>`;
  const SVG_UP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>`;
  const SVG_DOWN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;

  const BUILTIN_STRUCTURES = [
    {
      id: "builtin_standard",
      builtin: true,
      name: "Standard Salary",
      calcType: "Formula + Fixed",
      updatedAt: "Built-in",
      earnings: [
        { label: "Basic Salary", mode: "fixed", amount: 0 },
        { label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0, description: "40% of Basic" },
        { label: "Special Allowance", mode: "fixed", amount: 0 },
      ],
      deductions: [
        { label: "Employee Provident Fund (EPF)", mode: "formula", formula: "Basic * 12%", amount: 0 },
        { label: "Professional Tax", mode: "fixed", amount: 0 },
        { label: "TDS", mode: "fixed", amount: 0 },
      ],
    },
    {
      id: "builtin_management",
      builtin: true,
      name: "Management Salary",
      calcType: "Formula + Fixed",
      updatedAt: "Built-in",
      earnings: [
        { label: "Basic Salary", mode: "fixed", amount: 0 },
        { label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 50%", amount: 0, description: "50% Metro HRA" },
        { label: "Dearness Allowance (DA)", mode: "formula", formula: "Basic * 10%", amount: 0, description: "10% of Basic" },
        { label: "Conveyance Allowance", mode: "fixed", amount: 0 },
        { label: "Special Allowance", mode: "fixed", amount: 0 },
      ],
      deductions: [
        { label: "Employee Provident Fund (EPF)", mode: "formula", formula: "Basic * 12%", amount: 0 },
        { label: "Professional Tax", mode: "fixed", amount: 0 },
        { label: "TDS", mode: "fixed", amount: 0 },
      ],
    },
    {
      id: "builtin_sales",
      builtin: true,
      name: "Sales Salary",
      calcType: "Formula + Variable",
      updatedAt: "Built-in",
      earnings: [
        { label: "Basic Salary", mode: "fixed", amount: 0 },
        { label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0 },
        { label: "Conveyance Allowance", mode: "fixed", amount: 0 },
        { label: "Incentives", mode: "fixed", amount: 0, variable: true },
        { label: "Performance Bonus", mode: "formula", formula: "Basic * 15%", amount: 0, variable: true },
      ],
      deductions: [
        { label: "Employee Provident Fund (EPF)", mode: "formula", formula: "Basic * 12%", amount: 0 },
        { label: "Professional Tax", mode: "fixed", amount: 0 },
        { label: "TDS", mode: "fixed", amount: 0 },
      ],
    },
  ];

  const COMPONENT_LIBRARY = [
    // Earnings (14)
    { category: "earning", label: "Basic Salary", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Core fixed salary" },
    { category: "earning", label: "House Rent Allowance", mode: "formula", formula: "Basic * 40%", amount: 0, taxable: true, variable: false, desc: "40%–50% of Basic" },
    { category: "earning", label: "Dearness Allowance", mode: "formula", formula: "Basic * 10%", amount: 0, taxable: true, variable: false, desc: "10% of Basic" },
    { category: "earning", label: "Special Allowance", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Balancing allowance" },
    { category: "earning", label: "Conveyance Allowance", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Commute allowance" },
    { category: "earning", label: "Medical Allowance", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Medical allowance" },
    { category: "earning", label: "Internet Allowance", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "Remote connectivity" },
    { category: "earning", label: "Food Allowance", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "Meal allowance" },
    { category: "earning", label: "Overtime", mode: "formula", formula: "HourlyRate * OvertimeHours", amount: 0, taxable: true, variable: true, desc: "Overtime hours pay" },
    { category: "earning", label: "Incentives", mode: "fixed", amount: 0, taxable: true, variable: true, desc: "Sales or milestone incentive" },
    { category: "earning", label: "Performance Bonus", mode: "formula", formula: "Basic * 15%", amount: 0, taxable: true, variable: true, desc: "Variable bonus" },
    { category: "earning", label: "Arrears", mode: "fixed", amount: 0, taxable: true, variable: true, desc: "Back-dated pay" },
    { category: "earning", label: "Reimbursements", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Approved expenses" },
    { category: "earning", label: "Other Earnings", mode: "fixed", amount: 0, taxable: true, variable: true, desc: "Custom earning" },
    // Deductions (9)
    { category: "deduction", label: "Employee Provident Fund", mode: "formula", formula: "Basic * 12%", amount: 0, taxable: false, variable: false, desc: "Employee EPF share" },
    { category: "deduction", label: "Employee State Insurance", mode: "formula", formula: "Gross * 0.75%", amount: 0, taxable: false, variable: false, desc: "Employee ESI" },
    { category: "deduction", label: "Professional Tax", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "State PT" },
    { category: "deduction", label: "TDS", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "Income tax at source" },
    { category: "deduction", label: "Labour Welfare Fund", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "State LWF" },
    { category: "deduction", label: "Salary Advance", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Advance recovery" },
    { category: "deduction", label: "Loan Recovery", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Loan EMI" },
    { category: "deduction", label: "Leave Without Pay", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Manual LOP" },
    { category: "deduction", label: "Other Deductions", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Custom deduction" },
  ];

  const MAX_LOGO_BYTES = 1 * 1024 * 1024;
  const ALLOWED_LOGO_RE = /\.(png|jpe?g|gif|bmp|webp)$/i;

  let nextId = 80;
  const uid = () => nextId++;

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const fmtDisplayDate = (isoStr) => {
    if (!isoStr) return "—";
    const parts = isoStr.split("-");
    if (parts.length !== 3) return isoStr;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  function daysInCalendarMonth(monthName, year) {
    const idx = MONTHS.indexOf(monthName);
    const y = Number(year) || new Date().getFullYear();
    if (idx < 0) return 30;
    return new Date(y, idx + 1, 0).getDate();
  }

  function computeFinancialYear(monthName, year) {
    const idx = MONTHS.indexOf(monthName);
    const y = Number(year) || new Date().getFullYear();
    const startY = idx >= 3 ? y : y - 1;
    return `FY ${startY}-${String(startY + 1).slice(-2)}`;
  }

  function normalizeComponent(raw, isEarning) {
    const label = String(raw?.label ?? (isEarning ? "Earning" : "Deduction"));
    const isLikelyVar = /\b(bonus|incentive|overtime|arrear|reimburse|advance|loan|lop|leave\s+without\s+pay)\b/i.test(label);
    return {
      id: raw?.id || uid(),
      label,
      amount: Math.max(0, Number(raw?.amount) || 0),
      mode: raw?.mode === "percent" || raw?.mode === "formula" ? raw.mode : "fixed",
      percentVal: Number(raw?.percentVal) || 0,
      percentBase: raw?.percentBase || "Basic",
      formula: String(raw?.formula || ""),
      description: String(raw?.description || ""),
      taxable: raw?.taxable !== undefined ? Boolean(raw.taxable) : isEarning,
      variable: raw?.variable !== undefined ? Boolean(raw.variable) : isLikelyVar,
      visible: raw?.visible !== undefined ? Boolean(raw.visible) : true,
    };
  }

  function loadSavedCompanyDefaults() {
    try { return JSON.parse(localStorage.getItem(COMPANY_KEY) || "null"); } catch (_) { return null; }
  }

  function createDefaultState(applySavedCompany = true) {
    const now = new Date();
    const mName = MONTHS[now.getMonth()];
    const y = now.getFullYear();
    const calDays = daysInCalendarMonth(mName, y);
    const co = applySavedCompany ? loadSavedCompanyDefaults() : null;

    return {
      payMonth: mName,
      payYear: y,
      finYear: computeFinancialYear(mName, y),
      currency: "INR",
      template: "classic",
      accent: "#8176D9",
      logoPosition: "left",
      fontFamily: "Inter",
      headerSubtitle: "Payslip For the Month",
      watermarkText: "",
      refNumber: "",
      customPdfName: "",
      showEmpSummary: true,
      showEmployerContrib: true,
      showCompDesc: true,
      logoDataUrl: co?.logoDataUrl || null,
      stampDataUrl: co?.stampDataUrl || null,
      companyName: co?.companyName || "",
      companyCountry: co?.companyCountry || "",
      companyAddress: co?.companyAddress || "",
      companyCity: co?.companyCity || "",
      companyEmail: co?.companyEmail || "",
      companyPhone: co?.companyPhone || "",
      companyWebsite: co?.companyWebsite || "",
      companyGstin: co?.companyGstin || "",
      empName: "",
      empId: "",
      empDesignation: "",
      empDepartment: "",
      empPan: "",
      empUan: "",
      empBank: "",
      empEmail: "",
      empPhone: "",
      joiningDate: "",
      exitDate: "",
      workDaysBasis: "calendar",
      customWorkDays: calDays,
      paidDays: "",
      lopDays: "",
      lopPolicy: "manual",
      otRate: "",
      otHours: "",
      payDate: "",
      customFields: [],
      activePreset: "",
      autoEpf: false,
      epfRate: 12,
      epfCap: false,
      earnings: [
        normalizeComponent({ id: 101, label: "Basic Salary", amount: 0, mode: "fixed", description: "" }, true),
        normalizeComponent({ id: 102, label: "House Rent Allowance (HRA)", amount: 0, mode: "fixed", description: "" }, true),
        normalizeComponent({ id: 103, label: "Special Allowance", amount: 0, mode: "fixed", description: "" }, true),
      ],
      deductions: [
        normalizeComponent({ id: 201, label: "Employee Provident Fund (EPF)", amount: 0, mode: "fixed", description: "" }, false),
        normalizeComponent({ id: 202, label: "Professional Tax", amount: 0, mode: "fixed", description: "" }, false),
        normalizeComponent({ id: 203, label: "Income Tax (TDS)", amount: 0, mode: "fixed", description: "" }, false),
      ],
      employerContributions: [],
      signatoryName: co?.signatoryName || "",
      signatoryRole: co?.signatoryRole || "",
      sigDataUrl: co?.sigDataUrl || null,
      customNotes: "",
      footerNote: "",
    };
  }

  let state = createDefaultState(true);
  let activeTab = "overview";
  let previewZoom = 1.0;
  let lastPayroll = null;
  let undoStack = [];
  let redoStack = [];
  let autosaveTimer = null;
  let editingEmployeeId = null;

  /* ---------- Backward-Compatible Migration for Legacy Drafts ---------- */
  function migrateState(raw) {
    const def = createDefaultState(false);
    const merged = { ...def, ...(raw || {}) };
    merged.earnings = (Array.isArray(raw?.earnings) && raw.earnings.length ? raw.earnings : def.earnings).map((r) => normalizeComponent(r, true));
    merged.deductions = (Array.isArray(raw?.deductions) ? raw.deductions : def.deductions).map((r) => normalizeComponent(r, false));
    merged.employerContributions = (Array.isArray(raw?.employerContributions) ? raw.employerContributions : def.employerContributions).map((r) => normalizeComponent(r, false));

    // Migrate legacy customFields (Designation, Department, PAN, UAN, Bank) cleanly into dedicated inputs while keeping extra custom fields
    const extraCustom = [];
    (Array.isArray(raw?.customFields) ? raw.customFields : []).forEach((cf) => {
      const lbl = String(cf?.label || "").trim();
      const val = String(cf?.value || "").trim();
      if (/^designation$/i.test(lbl) && !merged.empDesignation) { merged.empDesignation = val; }
      else if (/^department$/i.test(lbl) && !merged.empDepartment) { merged.empDepartment = val; }
      else if (/^pan$/i.test(lbl) && !merged.empPan) { merged.empPan = val; }
      else if (/^uan$/i.test(lbl) && !merged.empUan) { merged.empUan = val; }
      else if (/^bank\s*account/i.test(lbl) && !merged.empBank) { merged.empBank = val; }
      else if (lbl || val) { extraCustom.push({ id: cf.id || uid(), label: lbl, value: val }); }
    });
    merged.customFields = extraCustom;
    if (!merged.finYear) merged.finYear = computeFinancialYear(merged.payMonth, merged.payYear);
    return merged;
  }

  /* ---------- Toast, Caution Banner & Confirm Modal ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
  }

  function showAlert(msg) {
    const el = $("psAlert");
    const txt = $("psAlertMsg");
    if (!el || !txt) return;
    if (!msg) { el.hidden = true; txt.textContent = ""; return; }
    txt.textContent = msg;
    el.hidden = false;
  }

  function confirmAction(title, msg) {
    const dlg = $("psConfirmDialog");
    if (!dlg) return Promise.resolve(window.confirm(msg));
    $("psConfirmTitle").textContent = title;
    $("psConfirmMsg").textContent = msg;
    return new Promise((resolve) => {
      const ok = $("psConfirmOk");
      const cancel = $("psConfirmCancel");
      const top = $("psConfirmCloseTop");
      const done = (ans) => {
        ok.removeEventListener("click", onOk);
        cancel.removeEventListener("click", onCancel);
        top.removeEventListener("click", onCancel);
        if (dlg.open) dlg.close();
        resolve(ans);
      };
      const onOk = () => done(true);
      const onCancel = () => done(false);
      ok.addEventListener("click", onOk);
      cancel.addEventListener("click", onCancel);
      top.addEventListener("click", onCancel);
      dlg.showModal();
    });
  }

  /* ---------- Navigation Between 5 Workspace Tabs ---------- */
  function switchTab(tabName) {
    const allowed = ["overview", "create", "employees", "structures", "history"];
    if (!allowed.includes(tabName)) tabName = "overview";
    activeTab = tabName;

    document.querySelectorAll("[data-pw-tab]").forEach((btn) => {
      const on = btn.dataset.pwTab === tabName;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", String(on));
    });

    const map = {
      overview: "pwViewOverview",
      create: "pwViewCreate",
      employees: "pwViewEmployees",
      structures: "pwViewStructures",
      history: "pwViewHistory",
    };
    Object.entries(map).forEach(([k, id]) => {
      const el = $(id);
      if (el) el.hidden = k !== tabName;
    });

    if (tabName === "overview") renderOverview();
    else if (tabName === "create") renderPreview();
    else if (tabName === "employees") renderEmployeesView();
    else if (tabName === "structures") renderStructuresView();
    else if (tabName === "history") renderHistoryView();
  }

  /* ---------- Undo / Redo & Autosave ---------- */
  function pushUndo() {
    try {
      undoStack.push(JSON.stringify(state));
      if (undoStack.length > 30) undoStack.shift();
      redoStack = [];
      updateUndoBtns();
    } catch (_) {}
  }

  function updateUndoBtns() {
    if ($("psUndoBtn")) $("psUndoBtn").disabled = undoStack.length === 0;
    if ($("psRedoBtn")) $("psRedoBtn").disabled = redoStack.length === 0;
  }

  function doUndo() {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(state));
    state = migrateState(JSON.parse(undoStack.pop()));
    updateUndoBtns();
    syncFormFromState();
    toast("Undid change.");
  }

  function doRedo() {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(state));
    state = migrateState(JSON.parse(redoStack.pop()));
    updateUndoBtns();
    syncFormFromState();
    toast("Redid change.");
  }

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
        const st = $("psAutosaveStatus");
        if (st) {
          const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          st.innerHTML = `<span class="pw-dot-live" aria-hidden="true"></span><span>Saved ${t}</span>`;
        }
      } catch (_) {}
    }, 500);
  }

  /* ---------- Decimal-Safe Currency & Words ---------- */
  const toCents = (n) => Math.round((Number(n) || 0) * 100);
  const fromCents = (c) => Math.round(c) / 100;

  function fmtMoney(amount, currencyCode, forPdf = false) {
    const cur = CURRENCIES[currencyCode] || CURRENCIES.INR;
    const n = Number(amount) || 0;
    const abs = Math.abs(n);
    const fixed = abs.toFixed(2);
    const [intPart, decPart] = fixed.split(".");
    let grouped;
    if (cur.indianNum) {
      grouped = intPart.length <= 3 ? intPart : `${intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${intPart.slice(-3)}`;
    } else {
      grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }
    const sym = forPdf ? cur.pdfSymbol : cur.symbol;
    return `${n < 0 ? "-" : ""}${sym}${grouped}.${decPart}`;
  }

  const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function twoDigitsToWords(n) {
    if (n < 20) return ONES[n];
    const t = Math.floor(n / 10), o = n % 10;
    return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
  }
  function threeDigitsToWords(n) {
    const h = Math.floor(n / 100), rem = n % 100;
    if (h && rem) return `${ONES[h]} Hundred ${twoDigitsToWords(rem)}`;
    if (h) return `${ONES[h]} Hundred`;
    return twoDigitsToWords(rem);
  }
  function intToWordsIndian(num) {
    if (num === 0) return "Zero";
    const parts = [];
    const crore = Math.floor(num / 10000000); num %= 10000000;
    const lakh = Math.floor(num / 100000); num %= 100000;
    const thousand = Math.floor(num / 1000); num %= 1000;
    if (crore) parts.push(`${threeDigitsToWords(crore)} Crore`);
    if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
    if (num) parts.push(threeDigitsToWords(num));
    return parts.join(" ");
  }
  function intToWordsIntl(num) {
    if (num === 0) return "Zero";
    const scales = ["", "Thousand", "Million", "Billion"];
    const parts = [];
    let idx = 0;
    while (num > 0 && idx < scales.length) {
      const chunk = num % 1000;
      if (chunk) parts.unshift(scales[idx] ? `${threeDigitsToWords(chunk)} ${scales[idx]}` : threeDigitsToWords(chunk));
      num = Math.floor(num / 1000);
      idx++;
    }
    return parts.join(" ");
  }
  function amountInWords(amount, currencyCode) {
    const n = Number(amount) || 0;
    if (n <= 0) return "Amount is less than or equal to zero.";
    const cur = CURRENCIES[currencyCode] || CURRENCIES.INR;
    const whole = Math.floor(n);
    const frac = Math.round((n - whole) * 100);
    const words = cur.indianNum ? intToWordsIndian(whole) : intToWordsIntl(whole);
    const prefix = cur.indianNum ? "Indian Rupees " : `${cur.name} `;
    return frac > 0 ? `${prefix}${words} and ${twoDigitsToWords(frac)} ${cur.sub} Only` : `${prefix}${words} Only`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function initialsOf(name) {
    const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : (parts[0]?.slice(0, 2) || "OS").toUpperCase();
  }

  /* =========================================================
     SAFE ARITHMETIC FORMULA PARSER (RECURSIVE-DESCENT SANDBOX)
     ========================================================= */
  function normalizeKey(name) {
    return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  }

  function tokenizeFormula(expr) {
    const tokens = [];
    let i = 0;
    const s = String(expr || "");
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if ("+-*/()%".includes(ch)) { tokens.push({ type: "op", value: ch }); i++; continue; }
      if (ch === "×") { tokens.push({ type: "op", value: "*" }); i++; continue; }
      if (ch === "÷") { tokens.push({ type: "op", value: "/" }); i++; continue; }
      if (/[0-9.]/.test(ch)) {
        let num = "";
        while (i < s.length && /[0-9.]/.test(s[i])) num += s[i++];
        if (!/^\d*\.?\d+$/.test(num)) throw new Error(`Invalid number "${num}"`);
        tokens.push({ type: "num", value: parseFloat(num) });
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let id = "";
        while (i < s.length && /[A-Za-z0-9_]/.test(s[i])) id += s[i++];
        tokens.push({ type: "id", value: id });
        continue;
      }
      throw new Error(`Unsupported character "${ch}"`);
    }
    return tokens;
  }

  function extractFormulaReferences(expr) {
    try { return tokenizeFormula(expr).filter((t) => t.type === "id").map((t) => normalizeKey(t.value)); }
    catch (_) { return []; }
  }

  function evaluateSafeFormula(expr, resolveVar) {
    const tokens = tokenizeFormula(expr);
    if (!tokens.length) throw new Error("Formula cannot be empty");
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }
    function parseTerm() {
      let left = parseUnary();
      while (peek() && peek().type === "op" && (peek().value === "*" || peek().value === "/")) {
        const op = consume().value;
        const right = parseUnary();
        if (op === "/") {
          if (right === 0) throw new Error("Division by zero");
          left = left / right;
        } else left = left * right;
      }
      return left;
    }
    function parseUnary() {
      if (peek() && peek().type === "op" && (peek().value === "+" || peek().value === "-")) {
        const op = consume().value;
        const val = parseUnary();
        return op === "-" ? -val : val;
      }
      return parsePostfix();
    }
    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && peek().type === "op" && peek().value === "%") { consume(); val = val / 100; }
      return val;
    }
    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error("Unexpected end of formula");
      if (t.type === "num") { consume(); return t.value; }
      if (t.type === "id") { consume(); return resolveVar(normalizeKey(t.value), t.value); }
      if (t.type === "op" && t.value === "(") {
        consume();
        const inner = parseExpr();
        if (!peek() || peek().value !== ")") throw new Error("Missing ')'");
        consume();
        return inner;
      }
      throw new Error(`Unexpected token "${t.value}"`);
    }

    const result = parseExpr();
    if (pos < tokens.length) throw new Error(`Unexpected token "${tokens[pos].value}"`);
    if (!Number.isFinite(result)) throw new Error("Invalid formula result");
    return result;
  }

  /* =========================================================
     CENTRALIZED DECIMAL-SAFE PAYROLL ENGINE
     ========================================================= */
  function getWorkingDaysForMonth(st = state) {
    const cal = daysInCalendarMonth(st.payMonth, st.payYear);
    if (st.workDaysBasis === "30") return 30;
    if (st.workDaysBasis === "26") return 26;
    if (st.workDaysBasis === "custom") return Math.max(1, Math.min(31, Number(st.customWorkDays) || cal));
    return cal;
  }

  function aliasListForLabel(label) {
    const k = normalizeKey(label);
    const aliases = [k];
    if (/\bbasic\b/i.test(label)) aliases.push("basic", "basicsalary");
    if (/\bhra\b|house\s+rent/i.test(label)) aliases.push("hra", "houserentallowance");
    if (/\bda\b|dearness/i.test(label)) aliases.push("da", "dearnessallowance");
    if (/\bspecial\b/i.test(label)) aliases.push("special", "specialallowance");
    if (/\bconveyance\b/i.test(label)) aliases.push("conveyance", "conveyanceallowance");
    if (/\bmedical\b/i.test(label)) aliases.push("medical", "medicalallowance");
    if (/\bovertime\b/i.test(label)) aliases.push("overtime", "ot");
    if (/\b(epf|provident\s+fund|pf)\b/i.test(label)) aliases.push("epf", "pf");
    if (/\b(esi|state\s+insurance)\b/i.test(label)) aliases.push("esi");
    if (/\bprofessional\s+tax\b|\bpt\b/i.test(label)) aliases.push("pt", "professionaltax");
    if (/\btds\b|income\s+tax/i.test(label)) aliases.push("tds", "incometax");
    return Array.from(new Set(aliases));
  }

  function calculatePayrollFor(st = state) {
    const workingDays = getWorkingDaysForMonth(st);
    const paidDays = Math.max(0, Number(st.paidDays) || 0);
    const lopDays = Math.max(0, Number(st.lopDays) || 0);
    const otRate = Math.max(0, Number(st.otRate) || 0);
    const otHours = Math.max(0, Number(st.otHours) || 0);

    const allComps = [
      ...st.earnings.map((c) => ({ comp: c, kind: "earning" })),
      ...st.deductions.map((c) => ({ comp: c, kind: "deduction" })),
    ];

    const aliasToNode = new Map();
    const nodeById = new Map();
    allComps.forEach((entry) => {
      nodeById.set(entry.comp.id, entry);
      aliasListForLabel(entry.comp.label).forEach((al) => {
        if (!aliasToNode.has(al)) aliasToNode.set(al, entry);
      });
    });

    const computedCents = new Map();
    const formulaErrors = new Map();
    const visiting = new Set();

    const builtinVars = {
      workingdays: workingDays, paiddays: paidDays, lopdays: lopDays,
      hourlyrate: otRate, overtimehours: otHours, otrate: otRate, othours: otHours,
    };

    const evalComponent = (entry) => {
      const c = entry.comp;
      if (computedCents.has(c.id)) return fromCents(computedCents.get(c.id));
      if (visiting.has(c.id)) {
        formulaErrors.set(c.id, "Circular dependency detected");
        return 0;
      }

      visiting.add(c.id);
      let val = Math.max(0, Number(c.amount) || 0);
      const isAutoEpfRow = entry.kind === "deduction" && st.autoEpf && /\b(epf|provident\s+fund|pf)\b/i.test(c.label || "");

      if (isAutoEpfRow) {
        const basicNode = aliasToNode.get("basic");
        const basicAmt = basicNode ? evalComponent(basicNode) : 0;
        const wageBase = st.epfCap ? Math.min(15000, basicAmt) : basicAmt;
        val = (wageBase * Math.max(0, Number(st.epfRate) || 0)) / 100;
      } else if (c.mode === "percent") {
        const baseKey = normalizeKey(c.percentBase || "Basic");
        const baseVal = resolveIdentifier(baseKey, c.percentBase || "Basic", c.id);
        val = (baseVal * (Number(c.percentVal) || 0)) / 100;
      } else if (c.mode === "formula" && c.formula.trim()) {
        try {
          val = evaluateSafeFormula(c.formula, (normKey, rawName) => resolveIdentifier(normKey, rawName, c.id));
          if (val < 0) val = 0;
        } catch (err) {
          formulaErrors.set(c.id, err.message);
          val = 0;
        }
      }

      visiting.delete(c.id);
      const cents = toCents(Math.max(0, val));
      computedCents.set(c.id, cents);
      return fromCents(cents);
    };

    function resolveIdentifier(normKey, rawName, callerId) {
      if (Object.prototype.hasOwnProperty.call(builtinVars, normKey)) return builtinVars[normKey];
      if (normKey === "gross" || normKey === "grossearnings" || normKey === "basegross") {
        let gSum = 0;
        for (const e of st.earnings) {
          if (e.id === callerId || visiting.has(e.id)) continue;
          gSum += evalComponent(nodeById.get(e.id));
        }
        return gSum;
      }
      const target = aliasToNode.get(normKey);
      if (!target) throw new Error(`Unknown reference "${rawName}"`);
      if (target.comp.id === callerId || visiting.has(target.comp.id)) throw new Error(`Circular reference "${rawName}"`);
      return evalComponent(target);
    }

    const earningsOut = st.earnings.map((c) => {
      const baseVal = evalComponent(nodeById.get(c.id));
      let effectiveVal = baseVal;
      let prorated = false;
      if (st.lopPolicy === "prorata" && !c.variable && workingDays > 0 && paidDays > 0 && paidDays < workingDays) {
        effectiveVal = fromCents(toCents((baseVal * paidDays) / workingDays));
        prorated = true;
      }
      if (c.mode !== "fixed") c.amount = baseVal;
      return { comp: c, baseAmount: baseVal, amount: effectiveVal, cents: toCents(effectiveVal), prorated, error: formulaErrors.get(c.id) || "" };
    });

    const grossCents = earningsOut.reduce((acc, r) => acc + r.cents, 0);

    const deductionsOut = st.deductions.map((c) => {
      const val = evalComponent(nodeById.get(c.id));
      if (c.mode !== "fixed" || (st.autoEpf && /\b(epf|provident\s+fund|pf)\b/i.test(c.label || ""))) c.amount = val;
      return { comp: c, amount: val, cents: toCents(val), error: formulaErrors.get(c.id) || "" };
    });

    const hasManualLopRow = deductionsOut.some((d) => /\b(lop|loss\s+of\s+pay|leave\s+without\s+pay)\b/i.test(d.comp.label || "") && d.cents > 0);
    let autoLopCents = 0;
    let lopSkippedDuplicate = false;
    if (st.lopPolicy === "deduction" && lopDays > 0 && workingDays > 0) {
      if (hasManualLopRow) lopSkippedDuplicate = true;
      else autoLopCents = toCents((fromCents(grossCents) / workingDays) * lopDays);
    }

    const totalEmployeeDedCents = deductionsOut.reduce((acc, r) => acc + r.cents, 0) + autoLopCents;
    const netPayCents = grossCents - totalEmployeeDedCents;

    const employerContribOut = (st.employerContributions || []).map((c) => ({
      comp: c,
      amount: Math.max(0, Number(c.amount) || 0),
      cents: toCents(Math.max(0, Number(c.amount) || 0)),
    }));
    const totalEmployerContribCents = employerContribOut.reduce((acc, r) => acc + r.cents, 0);

    return {
      workingDays, paidDays, lopDays,
      earnings: earningsOut, deductions: deductionsOut,
      autoLopAmount: fromCents(autoLopCents), autoLopCents, lopSkippedDuplicate,
      employerContributions: employerContribOut,
      totalEmployerContrib: fromCents(totalEmployerContribCents),
      gross: fromCents(grossCents),
      totalDeductions: fromCents(totalEmployeeDedCents),
      netPay: fromCents(netPayCents),
      formulaErrors,
    };
  }

  const calculatePayroll = () => calculatePayrollFor(state);

  function validateDays() {
    const workingDays = getWorkingDaysForMonth();
    const paid = Math.max(0, Number(state.paidDays) || 0);
    const lop = Math.max(0, Number(state.lopDays) || 0);
    const sum = paid + lop;
    const badge = $("psDaysCheckBadge");
    if (badge) {
      badge.textContent = `Paid + LOP: ${sum} / ${workingDays}`;
      badge.className = `pw-pill ${sum > 31 ? "is-danger" : "is-lavender"}`;
    }
    if (sum > 31) {
      showAlert("Loss of Pay Days + Paid Days must be 31 days or fewer.");
      return false;
    }
    if (state.payYear && (state.payYear < 2000 || state.payYear > 2100)) {
      showAlert("Enter a valid payslip year between 2000 and 2100.");
      return false;
    }
    showAlert("");
    return true;
  }

  /* =========================================================
     LOCAL STORAGE DATA HELPERS (PROFILES, HISTORY, STRUCTURES)
     ========================================================= */
  function getProfiles() { try { return JSON.parse(localStorage.getItem(PROFILES_KEY) || "[]"); } catch (_) { return []; } }
  function setProfiles(arr) { localStorage.setItem(PROFILES_KEY, JSON.stringify(arr)); updateNavCounts(); }

  function getHistory() { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_) { return []; } }
  function setHistory(arr) { localStorage.setItem(HISTORY_KEY, JSON.stringify(arr)); updateNavCounts(); }

  function getCustomStructures() { try { return JSON.parse(localStorage.getItem(STRUCTURES_KEY) || "[]"); } catch (_) { return []; } }
  function setCustomStructures(arr) { localStorage.setItem(STRUCTURES_KEY, JSON.stringify(arr)); }

  function loadSavedFormulas() { try { return JSON.parse(localStorage.getItem(FORMULAS_KEY) || "[]"); } catch (_) { return []; } }

  function updateNavCounts() {
    const emps = getProfiles();
    const hist = getHistory();
    if ($("pwTabEmpCount")) $("pwTabEmpCount").textContent = String(emps.length);
    if ($("pwTabHistCount")) $("pwTabHistCount").textContent = String(hist.length);
    refreshQuickEmployeeDropdown();
  }

  function refreshQuickEmployeeDropdown() {
    const sel = $("pwQuickLoadEmp");
    if (!sel) return;
    const list = getProfiles();
    sel.innerHTML = `<option value="">Load Profile (${list.length})...</option>`;
    list.forEach((p) => {
      const o = document.createElement("option");
      o.value = p.profileId;
      o.textContent = `${p.empName} (${p.empId})`;
      sel.appendChild(o);
    });
  }

  /* =========================================================
     VIEW 1: OVERVIEW DASHBOARD (100% REAL DATA, ZERO FAKE STATS)
     ========================================================= */
  function renderOverview() {
    const hist = getHistory();
    const profiles = getProfiles();
    const structures = getCustomStructures();
    const curPeriod = `${state.payMonth} ${state.payYear}`;

    // KPI 1: Total Payslips
    $("pwKpiPayslipsVal").textContent = String(hist.length);
    $("pwKpiPayslipsPill").textContent = hist.length ? `${hist.length} saved` : "No records";
    $("pwKpiPayslipsPill").className = `pw-pill ${hist.length ? "is-mint" : "is-neutral"}`;
    $("pwKpiPayslipsMeta").textContent = hist.length ? "Available in History" : "Create your first payslip";

    // KPI 2: Employees
    $("pwKpiEmpVal").textContent = String(profiles.length);
    $("pwKpiEmpPill").textContent = profiles.length ? "Active" : "Empty";
    $("pwKpiEmpPill").className = `pw-pill ${profiles.length ? "is-lavender" : "is-neutral"}`;
    $("pwKpiEmpMeta").textContent = profiles.length ? "Reusable local profiles" : "Add reusable profiles";

    // KPI 3: Current Payroll (actual gross across saved records for selected period, or active draft if > 0)
    const periodRecords = hist.filter((h) => h.payMonth === state.payMonth && Number(h.payYear) === Number(state.payYear));
    const draftP = calculatePayroll();
    if (periodRecords.length > 0) {
      const totalGross = periodRecords.reduce((acc, h) => acc + calculatePayrollFor(migrateState(h)).gross, 0);
      $("pwKpiPayrollVal").textContent = fmtMoney(totalGross, state.currency);
      $("pwKpiPayrollPill").textContent = curPeriod;
      $("pwKpiPayrollPill").className = "pw-pill is-mint";
      $("pwKpiPayrollMeta").textContent = `${periodRecords.length} payslip(s) in period`;
    } else if (draftP.gross > 0) {
      $("pwKpiPayrollVal").textContent = fmtMoney(draftP.gross, state.currency);
      $("pwKpiPayrollPill").textContent = "Draft";
      $("pwKpiPayrollPill").className = "pw-pill is-warn";
      $("pwKpiPayrollMeta").textContent = `Current unsaved draft (${curPeriod})`;
    } else {
      $("pwKpiPayrollVal").textContent = fmtMoney(0, state.currency);
      $("pwKpiPayrollPill").textContent = curPeriod;
      $("pwKpiPayrollPill").className = "pw-pill is-neutral";
      $("pwKpiPayrollMeta").textContent = "No payroll recorded yet";
    }

    // KPI 4: Recent Activity
    if (hist.length > 0) {
      const latest = hist[0];
      const dt = latest.savedAt ? new Date(latest.savedAt).toLocaleDateString([], { day: "2-digit", month: "short" }) : "";
      $("pwKpiActVal").textContent = latest.empName || "Payslip Saved";
      $("pwKpiActPill").textContent = dt || "Recent";
      $("pwKpiActPill").className = "pw-pill is-lavender";
      $("pwKpiActMeta").textContent = `${latest.payMonth} ${latest.payYear}`;
    } else if (state.empName.trim() || state.companyName.trim()) {
      $("pwKpiActVal").textContent = state.empName.trim() || state.companyName.trim();
      $("pwKpiActPill").textContent = "Draft";
      $("pwKpiActPill").className = "pw-pill is-warn";
      $("pwKpiActMeta").textContent = "Editing in Create Payslip";
    } else {
      $("pwKpiActVal").textContent = "No activity";
      $("pwKpiActPill").textContent = "Idle";
      $("pwKpiActPill").className = "pw-pill is-neutral";
      $("pwKpiActMeta").textContent = "No payslips created yet";
    }

    // Active Draft Banner
    const draftWrap = $("pwOvDraftRow");
    if (state.empName.trim() || draftP.gross > 0) {
      draftWrap.hidden = false;
      draftWrap.innerHTML = `
        <div class="pw-list-row" style="padding:10px 12px;border-radius:10px;background:var(--pw-accent-soft);border:1px solid rgba(129,118,217,0.3)">
          <div class="pw-row-main">
            <span class="pw-avatar" style="background:#fff">${esc(initialsOf(state.empName || "DR"))}</span>
            <div class="pw-row-text">
              <strong>Current Draft: ${esc(state.empName.trim() || "Untitled Payslip")}</strong>
              <span>${esc(curPeriod)} · Net ${fmtMoney(draftP.netPay, state.currency)}</span>
            </div>
          </div>
          <button type="button" class="pw-btn sm primary" id="pwOvResumeDraftBtn">Resume</button>
        </div>
      `;
      $("pwOvResumeDraftBtn").addEventListener("click", () => switchTab("create"));
    } else {
      draftWrap.hidden = true;
      draftWrap.innerHTML = "";
    }

    // Recent Payslips List
    const recEl = $("pwOvRecentList");
    if (!hist.length) {
      recEl.innerHTML = `
        <div class="pw-empty">
          <strong>No payslips created yet.</strong>
          <p>Start a blank payslip or load a sample to see real payroll records here.</p>
          <button type="button" class="pw-btn sm primary" id="pwEmptyCreateBtn">Create New Payslip</button>
        </div>
      `;
      $("pwEmptyCreateBtn").addEventListener("click", () => switchTab("create"));
    } else {
      recEl.innerHTML = `<div class="pw-list-rows"></div>`;
      const rowsBox = recEl.querySelector(".pw-list-rows");
      hist.slice(0, 6).forEach((h) => {
        const calc = calculatePayrollFor(migrateState(h));
        const row = document.createElement("div");
        row.className = "pw-list-row";
        row.innerHTML = `
          <div class="pw-row-main">
            <span class="pw-avatar">${esc(initialsOf(h.empName))}</span>
            <div class="pw-row-text">
              <strong>${esc(h.empName || "Employee")}</strong>
              <span>${esc(h.empId || "—")} · ${esc(h.payMonth)} ${esc(h.payYear)}</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-shrink:0">
            <strong style="font-size:13px;font-variant-numeric:tabular-nums">${fmtMoney(calc.netPay, h.currency || "INR")}</strong>
            <button type="button" class="pw-btn sm" data-ov-open="${esc(h.historyId)}">Open</button>
          </div>
        `;
        row.querySelector("[data-ov-open]").addEventListener("click", () => loadHistoryRecordIntoEditor(h.historyId));
        rowsBox.appendChild(row);
      });
    }

    // Recently Used / Saved Salary Structures
    const stBox = $("pwOvStructList");
    const previewStructs = [...structures.slice(0, 3), ...BUILTIN_STRUCTURES.slice(0, Math.max(0, 3 - structures.length))];
    stBox.innerHTML = `<div class="pw-list-rows"></div>`;
    const sRows = stBox.querySelector(".pw-list-rows");
    previewStructs.forEach((st) => {
      const row = document.createElement("div");
      row.className = "pw-list-row";
      row.innerHTML = `
        <div class="pw-row-text">
          <strong>${esc(st.name)}</strong>
          <span>${(st.earnings || []).length} earnings · ${(st.deductions || []).length} deductions</span>
        </div>
        <button type="button" class="pw-btn sm soft">Apply</button>
      `;
      row.querySelector("button").addEventListener("click", () => {
        applyStructureObject(st);
        switchTab("create");
      });
      sRows.appendChild(row);
    });
  }

  /* =========================================================
     VIEW 3: EMPLOYEES DIRECTORY
     ========================================================= */
  function renderEmployeesView() {
    const all = getProfiles();
    const hist = getHistory();
    const q = ($("psProfSearch")?.value || "").trim().toLowerCase();
    const deptF = $("pwEmpDeptFilter")?.value || "";
    const sortBy = $("pwEmpSort")?.value || "recent";

    // Populate department filter options cleanly
    const deptSel = $("pwEmpDeptFilter");
    if (deptSel) {
      const depts = Array.from(new Set(all.map((p) => getProfileField(p, "empDepartment", /department/i)).filter(Boolean))).sort();
      const cur = deptSel.value;
      deptSel.innerHTML = `<option value="">All Departments</option>` + depts.map((d) => `<option value="${esc(d)}"${d === cur ? " selected" : ""}>${esc(d)}</option>`).join("");
    }

    let list = all.filter((p) => {
      const desig = getProfileField(p, "empDesignation", /designation/i);
      const dept = getProfileField(p, "empDepartment", /department/i);
      if (deptF && dept !== deptF) return false;
      if (q && !`${p.empName} ${p.empId} ${desig} ${dept}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === "name_asc") list.sort((a, b) => (a.empName || "").localeCompare(b.empName || ""));
    else if (sortBy === "name_desc") list.sort((a, b) => (b.empName || "").localeCompare(a.empName || ""));
    else list.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));

    const container = $("pwEmpTableContainer");
    if (!list.length) {
      container.innerHTML = `
        <div class="pw-empty">
          <strong>${all.length ? "No matching employees." : "No saved employees yet."}</strong>
          <p>${all.length ? "Try clearing your search or department filter." : "Add reusable employee records to populate payslips in one click."}</p>
          ${!all.length ? `<button type="button" class="pw-btn sm primary" id="pwEmpEmptyAddBtn">+ Add Employee</button>` : ""}
        </div>
      `;
      $("pwEmpEmptyAddBtn")?.addEventListener("click", () => openEmployeeModal(null));
      return;
    }

    container.innerHTML = `
      <div class="pw-table-wrap">
        <table class="pw-table">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Employee ID</th>
              <th>Designation</th>
              <th>Department</th>
              <th>Last Payslip</th>
              <th class="num">Actions</th>
            </tr>
          </thead>
          <tbody id="pwEmpTbody"></tbody>
        </table>
      </div>
    `;
    const tbody = $("pwEmpTbody");
    list.forEach((prof) => {
      const desig = getProfileField(prof, "empDesignation", /designation/i) || "—";
      const dept = getProfileField(prof, "empDepartment", /department/i) || "—";
      const lastPs = hist.find((h) => (h.empId || "").toLowerCase() === (prof.empId || "").toLowerCase());
      const lastLabel = lastPs ? `${lastPs.payMonth} ${lastPs.payYear}` : "None";

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td data-label="Employee">
          <div class="pw-row-main">
            <span class="pw-avatar">${esc(initialsOf(prof.empName))}</span>
            <div class="pw-row-text">
              <strong>${esc(prof.empName)}</strong>
              <span>${esc(prof.empEmail || prof.empPhone || "Local profile")}</span>
            </div>
          </div>
        </td>
        <td data-label="Employee ID"><span class="pw-pill is-neutral">${esc(prof.empId)}</span></td>
        <td data-label="Designation">${esc(desig)}</td>
        <td data-label="Department">${esc(dept)}</td>
        <td data-label="Last Payslip"><span class="pw-pill ${lastPs ? "is-mint" : "is-neutral"}">${esc(lastLabel)}</span></td>
        <td data-label="Actions" class="num">
          <div class="pw-row-acts">
            <button type="button" class="pw-btn sm soft" data-emp-use="${esc(prof.profileId)}">Create Payslip</button>
            <button type="button" class="pw-btn sm" data-emp-edit="${esc(prof.profileId)}">Edit</button>
            <button type="button" class="pw-btn sm danger" data-emp-del="${esc(prof.profileId)}">Delete</button>
          </div>
        </td>
      `;
      tr.querySelector("[data-emp-use]").addEventListener("click", () => {
        loadEmployeeProfileIntoState(prof);
        switchTab("create");
        toast(`Loaded ${prof.empName} into Create Payslip.`);
      });
      tr.querySelector("[data-emp-edit]").addEventListener("click", () => openEmployeeModal(prof));
      tr.querySelector("[data-emp-del]").addEventListener("click", async () => {
        const ok = await confirmAction("Delete Employee Profile?", `Remove ${prof.empName} (${prof.empId}) from local browser storage?`);
        if (!ok) return;
        setProfiles(getProfiles().filter((x) => x.profileId !== prof.profileId));
        renderEmployeesView();
        toast("Employee deleted.");
      });
      tbody.appendChild(tr);
    });
  }

  function getProfileField(prof, propName, legacyRegex) {
    if (prof[propName]) return prof[propName];
    const cf = (prof.customFields || []).find((f) => legacyRegex.test(f.label || ""));
    return cf?.value || "";
  }

  function openEmployeeModal(prof = null) {
    editingEmployeeId = prof ? prof.profileId : null;
    $("pwEmpModalTitle").textContent = prof ? `Edit Employee: ${prof.empName}` : "Add Employee";
    $("pwEmName").value = prof ? prof.empName || "" : "";
    $("pwEmId").value = prof ? prof.empId || "" : "";
    $("pwEmDesig").value = prof ? getProfileField(prof, "empDesignation", /designation/i) : "";
    $("pwEmDept").value = prof ? getProfileField(prof, "empDepartment", /department/i) : "";
    $("pwEmJoin").value = prof ? prof.joiningDate || "" : "";
    $("pwEmPan").value = prof ? getProfileField(prof, "empPan", /^pan$/i) : "";
    $("pwEmUan").value = prof ? getProfileField(prof, "empUan", /^uan$/i) : "";
    $("pwEmBank").value = prof ? getProfileField(prof, "empBank", /bank/i) : "";
    $("pwEmEmail").value = prof ? prof.empEmail || "" : "";
    $("pwEmPhone").value = prof ? prof.empPhone || "" : "";
    $("pwEmpModal").showModal();
  }

  function loadEmployeeProfileIntoState(prof) {
    pushUndo();
    state.empName = prof.empName || "";
    state.empId = prof.empId || "";
    state.empDesignation = getProfileField(prof, "empDesignation", /designation/i);
    state.empDepartment = getProfileField(prof, "empDepartment", /department/i);
    state.empPan = getProfileField(prof, "empPan", /^pan$/i);
    state.empUan = getProfileField(prof, "empUan", /^uan$/i);
    state.empBank = getProfileField(prof, "empBank", /bank/i);
    state.empEmail = prof.empEmail || "";
    state.empPhone = prof.empPhone || "";
    state.joiningDate = prof.joiningDate || "";
    state.exitDate = prof.exitDate || "";
    if (Array.isArray(prof.earnings) && prof.earnings.length) {
      state.earnings = prof.earnings.map((e) => normalizeComponent(e, true));
    }
    if (Array.isArray(prof.deductions) && prof.deductions.length) {
      state.deductions = prof.deductions.map((d) => normalizeComponent(d, false));
    }
    if (Array.isArray(prof.employerContributions)) {
      state.employerContributions = prof.employerContributions.map((ec) => normalizeComponent(ec, false));
    }
    syncFormFromState();
    scheduleAutosave();
  }

  /* =========================================================
     VIEW 4: SALARY STRUCTURES
     ========================================================= */
  function applyStructureObject(st) {
    pushUndo();
    state.earnings = (st.earnings || []).map((r) => normalizeComponent({ ...r, id: uid() }, true));
    state.deductions = (st.deductions || []).map((r) => normalizeComponent({ ...r, id: uid() }, false));
    state.employerContributions = (st.employerContributions || []).map((r) => normalizeComponent({ ...r, id: uid() }, false));
    renderAllIncomeLists();
    renderPreview();
    scheduleAutosave();
    toast(`Applied "${st.name}" structure.`);
  }

  function renderStructuresView() {
    const grid = $("pwStructGrid");
    if (!grid) return;
    const all = [...getCustomStructures(), ...BUILTIN_STRUCTURES];
    grid.innerHTML = "";

    all.forEach((st) => {
      const hasFormula = [...(st.earnings || []), ...(st.deductions || [])].some((c) => c.mode === "formula" || c.mode === "percent");
      const calcType = st.calcType || (hasFormula ? "Formula + Fixed" : "Fixed Amounts");
      const updated = st.updatedAt === "Built-in" ? "Built-in" : st.updatedAt ? new Date(st.updatedAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }) : "Saved";

      const card = document.createElement("article");
      card.className = "pw-struct-card";
      card.innerHTML = `
        <div class="pw-struct-card-head">
          <div>
            <h3>${esc(st.name)}</h3>
            <span style="font-size:11.5px;color:var(--pw-muted)">Updated: ${esc(updated)}</span>
          </div>
          <span class="pw-pill ${st.builtin ? "is-neutral" : "is-lavender"}">${esc(calcType)}</span>
        </div>
        <div class="pw-struct-tags">
          ${(st.earnings || []).map((e) => `<span class="pw-pill is-mint">${esc(e.label)}</span>`).join("")}
          ${(st.deductions || []).map((d) => `<span class="pw-pill is-danger">${esc(d.label)}</span>`).join("")}
        </div>
        <div class="pw-struct-foot">
          <button type="button" class="pw-btn sm primary" data-st-apply>Apply to Payslip</button>
          <div class="pw-row-acts">
            <button type="button" class="pw-btn sm" data-st-dup>Duplicate</button>
            ${!st.builtin ? `<button type="button" class="pw-btn sm danger" data-st-del>Delete</button>` : ""}
          </div>
        </div>
      `;

      card.querySelector("[data-st-apply]").addEventListener("click", () => {
        applyStructureObject(st);
        switchTab("create");
      });
      card.querySelector("[data-st-dup]").addEventListener("click", () => {
        const list = getCustomStructures();
        list.unshift({
          id: `str_${Date.now()}`,
          name: `${st.name} (Copy)`,
          updatedAt: Date.now(),
          earnings: JSON.parse(JSON.stringify(st.earnings || [])),
          deductions: JSON.parse(JSON.stringify(st.deductions || [])),
          employerContributions: JSON.parse(JSON.stringify(st.employerContributions || [])),
        });
        setCustomStructures(list);
        refreshSavedStructuresDropdown();
        renderStructuresView();
        toast(`Duplicated "${st.name}".`);
      });
      card.querySelector("[data-st-del]")?.addEventListener("click", async () => {
        const ok = await confirmAction("Delete Salary Structure?", `Delete custom structure "${st.name}"?`);
        if (!ok) return;
        setCustomStructures(getCustomStructures().filter((x) => x.id !== st.id));
        refreshSavedStructuresDropdown();
        renderStructuresView();
        toast("Structure deleted.");
      });

      grid.appendChild(card);
    });
  }

  /* =========================================================
     VIEW 5: PAYSLIP HISTORY
     ========================================================= */
  function loadHistoryRecordIntoEditor(historyId) {
    const found = getHistory().find((h) => h.historyId === historyId);
    if (!found) return;
    pushUndo();
    state = migrateState(JSON.parse(JSON.stringify(found)));
    syncFormFromState();
    switchTab("create");
    toast(`Opened ${state.empName} (${state.payMonth} ${state.payYear}).`);
  }

  function renderHistoryView() {
    const all = getHistory();
    const q = ($("pwHistSearch")?.value || "").trim().toLowerCase();
    const mF = $("pwHistMonthFilter")?.value || "";
    const eF = $("pwHistEmpFilter")?.value || "";
    const sortBy = $("pwHistSort")?.value || "newest";

    // Populate Employee filter
    const empSel = $("pwHistEmpFilter");
    if (empSel) {
      const names = Array.from(new Set(all.map((h) => h.empName).filter(Boolean))).sort();
      const cur = empSel.value;
      empSel.innerHTML = `<option value="">All Employees</option>` + names.map((n) => `<option value="${esc(n)}"${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
    }

    let list = all.map((h) => ({ rec: h, calc: calculatePayrollFor(migrateState(h)) })).filter(({ rec }) => {
      if (mF && rec.payMonth !== mF) return false;
      if (eF && rec.empName !== eF) return false;
      if (q && !`${rec.refNumber || ""} ${rec.empName || ""} ${rec.empId || ""} ${rec.payMonth}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === "oldest") list.sort((a, b) => (a.rec.savedAt || 0) - (b.rec.savedAt || 0));
    else if (sortBy === "net_desc") list.sort((a, b) => b.calc.netPay - a.calc.netPay);
    else if (sortBy === "net_asc") list.sort((a, b) => a.calc.netPay - b.calc.netPay);
    else list.sort((a, b) => (b.rec.savedAt || 0) - (a.rec.savedAt || 0));

    const container = $("pwHistTableContainer");
    if (!list.length) {
      container.innerHTML = `
        <div class="pw-empty">
          <strong>${all.length ? "No matching payslips." : "No payslip history yet."}</strong>
          <p>${all.length ? "Adjust your search or filters." : "Payslips appear here automatically when you save or download PDFs."}</p>
          ${!all.length ? `<button type="button" class="pw-btn sm primary" id="pwHistEmptyBtn">Create First Payslip</button>` : ""}
        </div>
      `;
      $("pwHistEmptyBtn")?.addEventListener("click", () => switchTab("create"));
      return;
    }

    container.innerHTML = `
      <div class="pw-table-wrap">
        <table class="pw-table">
          <thead>
            <tr>
              <th>Reference</th>
              <th>Employee</th>
              <th>Salary Month</th>
              <th class="num">Net Salary</th>
              <th>Created</th>
              <th>Status</th>
              <th class="num">Actions</th>
            </tr>
          </thead>
          <tbody id="pwHistTbody"></tbody>
        </table>
      </div>
    `;

    const tbody = $("pwHistTbody");
    list.forEach(({ rec, calc }) => {
      const created = rec.savedAt ? new Date(rec.savedAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }) : "—";
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td data-label="Reference"><span style="font-family:ui-monospace,monospace;font-size:12px">${esc(rec.refNumber || "—")}</span></td>
        <td data-label="Employee">
          <div class="pw-row-main">
            <span class="pw-avatar">${esc(initialsOf(rec.empName))}</span>
            <div class="pw-row-text">
              <strong>${esc(rec.empName || "Employee")}</strong>
              <span>${esc(rec.empId || "No ID")}</span>
            </div>
          </div>
        </td>
        <td data-label="Salary Month">${esc(rec.payMonth)} ${esc(rec.payYear)}</td>
        <td data-label="Net Salary" class="num"><strong>${fmtMoney(calc.netPay, rec.currency || "INR")}</strong></td>
        <td data-label="Created">${esc(created)}</td>
        <td data-label="Status"><span class="pw-pill is-mint">Saved</span></td>
        <td data-label="Actions" class="num">
          <div class="pw-row-acts">
            <button type="button" class="pw-btn sm" data-h-view>View</button>
            <button type="button" class="pw-btn sm soft" data-h-pdf>PDF</button>
            <button type="button" class="pw-btn sm" data-h-dup>Duplicate</button>
            <button type="button" class="pw-btn sm danger" data-h-del>Delete</button>
          </div>
        </td>
      `;

      tr.querySelector("[data-h-view]").addEventListener("click", () => loadHistoryRecordIntoEditor(rec.historyId));
      tr.querySelector("[data-h-pdf]").addEventListener("click", async () => {
        const snap = migrateState(JSON.parse(JSON.stringify(rec)));
        try {
          const bytes = await generatePayslipPdfBytesFor(snap);
          const fname = makePayslipFilenameFor(snap, "pdf");
          downloadBlob(new Blob([bytes], { type: "application/pdf" }), fname);
          toast(`Downloaded ${fname}`);
        } catch (err) {
          toast(err.message || "PDF export failed.", "error");
        }
      });
      tr.querySelector("[data-h-dup]").addEventListener("click", () => openDuplicatePreviousModal(rec.historyId));
      tr.querySelector("[data-h-del]").addEventListener("click", async () => {
        const ok = await confirmAction("Delete Payslip Record?", `Delete saved payslip for ${rec.empName} (${rec.payMonth} ${rec.payYear})?`);
        if (!ok) return;
        setHistory(getHistory().filter((x) => x.historyId !== rec.historyId));
        renderHistoryView();
        toast("Payslip deleted from history.");
      });
      tbody.appendChild(tr);
    });
  }

  /* =========================================================
     CREATE PAYSLIP: PRESETS, CTC, COMPONENT LISTS & LIVE PREVIEW
     ========================================================= */
  function applySalaryPreset(presetKey) {
    pushUndo();
    state.activePreset = presetKey;
    document.querySelectorAll(".pw-preset-pill").forEach((b) => b.classList.toggle("active", b.dataset.preset === presetKey));

    const existingBasic = state.earnings.find((e) => /\bbasic\b/i.test(e.label || ""));
    const keepBasic = existingBasic ? Math.max(0, Number(existingBasic.amount) || 0) : 0;

    if (presetKey === "basic_hra_special") {
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0, description: "40% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: 0, mode: "fixed" }, true),
      ];
    } else if (presetKey === "basic_hra_da_special") {
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0, description: "40% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Dearness Allowance (DA)", mode: "formula", formula: "Basic * 10%", amount: 0, description: "10% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: 0, mode: "fixed" }, true),
      ];
    } else if (presetKey === "standard_indian_5") {
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0, description: "40% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Conveyance Allowance", amount: 0, mode: "fixed" }, true),
        normalizeComponent({ id: uid(), label: "Medical Allowance", amount: 0, mode: "fixed" }, true),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: 0, mode: "fixed" }, true),
      ];
    } else if (presetKey === "custom") {
      state.earnings = [normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed" }, true)];
    }

    renderAllIncomeLists();
    renderPreview();
    scheduleAutosave();
    toast("Preset applied.");
  }

  function computeCtcBreakdown() {
    const annualCtc = Math.max(0, Number($("psCtcAnnual")?.value) || 0);
    const basicPct = Math.max(0, Math.min(100, Number($("psCtcBasicPct")?.value) || 0));
    const hraPct = Math.max(0, Math.min(100, Number($("psCtcHraPct")?.value) || 0));
    const empPfAnn = Math.max(0, Number($("psCtcEmpPfAnnual")?.value) || 0);
    const otherEmpAnn = Math.max(0, Number($("psCtcOtherEmpAnnual")?.value) || 0);
    const extraAllowMo = Math.max(0, Number($("psCtcExtraAllowMo")?.value) || 0);
    const bonusAnn = Math.max(0, Number($("psCtcBonusAnnual")?.value) || 0);
    const bonusFreq = $("psCtcBonusFreq")?.value || "annual";
    const estDedMo = Math.max(0, Number($("psCtcEstDedMo")?.value) || 0);

    const annEmployerContrib = empPfAnn + otherEmpAnn;
    const moEmployerContrib = fromCents(toCents(annEmployerContrib / 12));
    const nonMonthlyBonusAnn = bonusFreq === "annual" ? bonusAnn : 0;
    const annGross = Math.max(0, annualCtc - annEmployerContrib - nonMonthlyBonusAnn);
    const moGross = fromCents(toCents(annGross / 12));
    const moBasic = fromCents(toCents((moGross * basicPct) / 100));
    const moHra = fromCents(toCents((moBasic * hraPct) / 100));
    const moBonus = bonusFreq === "monthly" ? fromCents(toCents(bonusAnn / 12)) : 0;
    const moSpecial = Math.max(0, fromCents(toCents(moGross - moBasic - moHra - extraAllowMo - moBonus)));
    const estNetMo = Math.max(0, fromCents(toCents(moGross - estDedMo)));

    return {
      annualCtc, annEmployerContrib, moEmployerContrib, annGross, moGross,
      moBasic, moHra, extraAllowMo, moBonus, moSpecial, estDedMo, estNetMo,
      empPfMo: fromCents(toCents(empPfAnn / 12)), otherEmpMo: fromCents(toCents(otherEmpAnn / 12)), hraPct,
    };
  }

  function renderCtcBreakdown() {
    const box = $("psCtcBreakdownBox");
    if (!box) return;
    const c = computeCtcBreakdown();
    const cur = state.currency;
    box.innerHTML = `
      <div class="ps-ctc-row"><span>Annual Gross</span><strong>${fmtMoney(c.annGross, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Monthly Gross</span><strong>${fmtMoney(c.moGross, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Employer Contrib (Mo)</span><strong>${fmtMoney(c.moEmployerContrib, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Est. Monthly Net</span><strong style="color:var(--pw-accent-hover)">${fmtMoney(c.estNetMo, cur)}</strong></div>
    `;
  }

  function renderCustomFieldsEditor() {
    const list = $("psCustomFieldsList");
    if (!list) return;
    list.innerHTML = "";
    state.customFields.forEach((cf, idx) => {
      const row = document.createElement("div");
      row.className = "ps-custom-row";
      row.innerHTML = `
        <input type="text" class="pw-input" data-cf="label" value="${esc(cf.label)}" placeholder="Label" />
        <input type="text" class="pw-input" data-cf="value" value="${esc(cf.value)}" placeholder="Value" />
        <button type="button" class="pw-mini-act del" title="Remove">${SVG_TRASH}</button>
      `;
      row.querySelector('[data-cf="label"]').addEventListener("input", (e) => { cf.label = e.target.value; renderPreview(); scheduleAutosave(); });
      row.querySelector('[data-cf="value"]').addEventListener("input", (e) => { cf.value = e.target.value; renderPreview(); scheduleAutosave(); });
      row.querySelector(".del").addEventListener("click", () => { pushUndo(); state.customFields.splice(idx, 1); renderCustomFieldsEditor(); renderPreview(); scheduleAutosave(); });
      list.appendChild(row);
    });
  }

  let dragMeta = null;

  function renderIncomeColumn(containerId, arr, isEarning) {
    const list = $(containerId);
    if (!list) return;
    list.innerHTML = "";
    const p = lastPayroll || calculatePayroll();
    const evalMap = new Map((isEarning ? p.earnings : p.deductions).map((r) => [r.comp.id, r]));

    arr.forEach((rowObj, idx) => {
      const ev = evalMap.get(rowObj.id);
      const isAutoLockedEpf = !isEarning && state.autoEpf && /\b(epf|provident\s+fund|pf)\b/i.test(rowObj.label || "");
      const card = document.createElement("div");
      card.className = `ps-comp-card${rowObj.visible ? "" : " is-hidden-comp"}`;
      card.draggable = true;

      const amtVal = rowObj.mode === "fixed" && !isAutoLockedEpf ? rowObj.amount : ev ? ev.amount : rowObj.amount;
      const hint = isAutoLockedEpf
        ? `Auto EPF (${state.epfRate}%${state.epfCap ? " cap ₹15k" : ""})`
        : rowObj.mode === "formula"
          ? rowObj.formula
          : rowObj.mode === "percent"
            ? `${rowObj.percentVal}% of ${rowObj.percentBase}`
            : "";

      card.innerHTML = `
        <div class="ps-comp-row">
          <span class="ps-drag-handle" title="Drag to reorder">${SVG_GRIP}</span>
          <input type="text" class="pw-input" style="height:31px;font-size:12.5px" data-k="label" value="${esc(rowObj.label)}" placeholder="${isEarning ? "Earning" : "Deduction"}" />
          <select class="pw-select" style="height:31px;padding:0 6px;font-size:11.5px" data-k="mode" ${isAutoLockedEpf ? "disabled" : ""}>
            <option value="fixed"${rowObj.mode === "fixed" ? " selected" : ""}>Fixed</option>
            <option value="percent"${rowObj.mode === "percent" ? " selected" : ""}>% Based</option>
            <option value="formula"${rowObj.mode === "formula" ? " selected" : ""}>Formula</option>
          </select>
          <input type="number" class="pw-input" style="height:31px;font-size:12.5px" data-k="amount" value="${Number(amtVal || 0) > 0 ? Number(amtVal).toFixed(2).replace(/\.00$/, "") : ""}" placeholder="0" min="0" step="any" ${isAutoLockedEpf || rowObj.mode !== "fixed" ? "readonly" : ""} />
          <div class="ps-comp-actions">
            <button type="button" class="pw-mini-act" data-act="formula" title="Edit formula">f(x)</button>
            <button type="button" class="pw-mini-act" data-act="vis" title="${rowObj.visible ? "Hide" : "Show"}">${rowObj.visible ? SVG_EYE : SVG_EYE_OFF}</button>
            <button type="button" class="pw-mini-act" data-act="dup" title="Duplicate">${SVG_DUP}</button>
            <button type="button" class="pw-mini-act del" data-act="del" title="Remove" ${arr.length <= 1 && isEarning ? "disabled" : ""}>${SVG_TRASH}</button>
          </div>
        </div>
        ${hint || rowObj.variable || ev?.error ? `
        <div class="ps-comp-meta">
          <div class="ps-comp-badges">
            ${hint ? `<span class="pw-pill is-lavender" style="font-size:10px;padding:1px 7px">${esc(hint)}</span>` : ""}
            ${rowObj.variable ? `<span class="pw-pill is-warn" style="font-size:10px;padding:1px 7px">Variable</span>` : ""}
            ${ev?.error ? `<span class="pw-pill is-danger" style="font-size:10px;padding:1px 7px">${esc(ev.error)}</span>` : ""}
          </div>
          <div style="display:inline-flex;gap:3px">
            <button type="button" class="pw-mini-act" style="width:22px;height:22px" data-act="up" ${idx === 0 ? "disabled" : ""} title="Move up">${SVG_UP}</button>
            <button type="button" class="pw-mini-act" style="width:22px;height:22px" data-act="down" ${idx === arr.length - 1 ? "disabled" : ""} title="Move down">${SVG_DOWN}</button>
          </div>
        </div>` : ""}
      `;

      card.addEventListener("dragstart", () => { dragMeta = { isEarning, idx }; card.classList.add("is-dragging"); });
      card.addEventListener("dragend", () => card.classList.remove("is-dragging"));
      card.addEventListener("dragover", (e) => e.preventDefault());
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        if (!dragMeta || dragMeta.isEarning !== isEarning || dragMeta.idx === idx) return;
        pushUndo();
        const [moved] = arr.splice(dragMeta.idx, 1);
        arr.splice(idx, 0, moved);
        dragMeta = null;
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });

      card.querySelector('[data-k="label"]').addEventListener("input", (e) => { rowObj.label = e.target.value; renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-k="mode"]').addEventListener("change", (e) => {
        pushUndo();
        rowObj.mode = e.target.value;
        if (rowObj.mode === "percent" && !rowObj.percentVal) { rowObj.percentVal = 10; rowObj.percentBase = "Basic"; }
        if (rowObj.mode === "formula") { openFormulaModal(rowObj, isEarning ? "earning" : "deduction"); return; }
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });
      card.querySelector('[data-k="amount"]').addEventListener("input", (e) => {
        const v = parseFloat(e.target.value);
        rowObj.amount = Number.isFinite(v) && v >= 0 ? v : 0;
        renderPreview();
        refreshDependentInputs(rowObj.id);
        scheduleAutosave();
      });

      card.querySelector('[data-act="formula"]').addEventListener("click", () => openFormulaModal(rowObj, isEarning ? "earning" : "deduction"));
      card.querySelector('[data-act="vis"]').addEventListener("click", () => { pushUndo(); rowObj.visible = !rowObj.visible; renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-act="dup"]').addEventListener("click", () => { pushUndo(); arr.splice(idx + 1, 0, normalizeComponent({ ...rowObj, id: uid(), label: `${rowObj.label} (Copy)` }, isEarning)); renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-act="del"]').addEventListener("click", () => { if (isEarning && arr.length <= 1) return; pushUndo(); arr.splice(idx, 1); renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-act="up"]')?.addEventListener("click", () => { if (idx === 0) return; pushUndo(); [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]]; renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-act="down"]')?.addEventListener("click", () => { if (idx >= arr.length - 1) return; pushUndo(); [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]]; renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });

      list.appendChild(card);
    });
  }

  function refreshDependentInputs(excludeId) {
    const p = lastPayroll || calculatePayroll();
    const syncList = (cid, evalArr) => {
      const cards = $(cid)?.querySelectorAll(".ps-comp-card");
      if (!cards) return;
      evalArr.forEach((ev, idx) => {
        if (ev.comp.id === excludeId) return;
        const inp = cards[idx]?.querySelector('[data-k="amount"]');
        if (inp && inp.readOnly) inp.value = Number(ev.amount || 0) > 0 ? Number(ev.amount).toFixed(2).replace(/\.00$/, "") : "";
      });
    };
    syncList("psEarningsList", p.earnings);
    syncList("psDeductionsList", p.deductions);
  }

  function renderEmployerContributions() {
    const list = $("psEmployerContribList");
    if (!list) return;
    list.innerHTML = "";
    state.employerContributions.forEach((c, idx) => {
      const row = document.createElement("div");
      row.className = "ps-custom-row";
      row.innerHTML = `
        <input type="text" class="pw-input" data-ec="label" value="${esc(c.label)}" placeholder="Contribution" />
        <input type="number" class="pw-input" data-ec="amount" value="${c.amount > 0 ? c.amount : ""}" placeholder="0" min="0" step="any" />
        <button type="button" class="pw-mini-act del" title="Remove">${SVG_TRASH}</button>
      `;
      row.querySelector('[data-ec="label"]').addEventListener("input", (e) => { c.label = e.target.value; renderPreview(); scheduleAutosave(); });
      row.querySelector('[data-ec="amount"]').addEventListener("input", (e) => { c.amount = Math.max(0, parseFloat(e.target.value) || 0); renderPreview(); scheduleAutosave(); });
      row.querySelector(".del").addEventListener("click", () => { pushUndo(); state.employerContributions.splice(idx, 1); renderEmployerContributions(); renderPreview(); scheduleAutosave(); });
      list.appendChild(row);
    });
  }

  function renderAllIncomeLists() {
    lastPayroll = calculatePayroll();
    renderIncomeColumn("psEarningsList", state.earnings, true);
    renderIncomeColumn("psDeductionsList", state.deductions, false);
    renderEmployerContributions();
  }

  function getEmployeeSummaryRows(st) {
    const payPeriodStr = `${st.payMonth} ${st.payYear || ""}`.trim();
    const rows = [
      { label: "Employee Name", value: st.empName.trim() || "Employee Name" },
      { label: "Employee ID", value: st.empId.trim() || "—" },
      { label: "Pay Period", value: st.finYear ? `${payPeriodStr} (${st.finYear})` : payPeriodStr },
      { label: "Pay Date", value: fmtDisplayDate(st.payDate) },
    ];
    if (st.empDesignation?.trim()) rows.push({ label: "Designation", value: st.empDesignation.trim() });
    if (st.empDepartment?.trim()) rows.push({ label: "Department", value: st.empDepartment.trim() });
    if (st.joiningDate) rows.push({ label: "Date of Joining", value: fmtDisplayDate(st.joiningDate) });
    if (st.exitDate) rows.push({ label: "Exit Date", value: fmtDisplayDate(st.exitDate) });
    if (st.empPan?.trim()) rows.push({ label: "PAN", value: st.empPan.trim() });
    if (st.empUan?.trim()) rows.push({ label: "UAN", value: st.empUan.trim() });
    if (st.empBank?.trim()) rows.push({ label: "Bank Account", value: st.empBank.trim() });
    (st.customFields || []).filter((cf) => cf.label.trim() && cf.value.trim()).forEach((cf) => rows.push({ label: cf.label.trim(), value: cf.value.trim() }));
    return rows;
  }

  function getCompanyMetaLine(st) {
    const addr = [st.companyAddress?.trim(), st.companyCity?.trim(), st.companyCountry?.trim()].filter(Boolean).join(", ");
    const contact = [
      st.companyEmail?.trim(),
      st.companyPhone?.trim(),
      st.companyWebsite?.trim(),
      st.companyGstin?.trim() ? `GSTIN: ${st.companyGstin.trim()}` : "",
    ].filter(Boolean).join(" · ");
    return { addr, contact };
  }

  function updateEditorTotals(p) {
    const cur = state.currency;
    if ($("psGrossEarningsVal")) $("psGrossEarningsVal").textContent = fmtMoney(p.gross, cur);
    if ($("psTotalDeductionsVal")) $("psTotalDeductionsVal").textContent = fmtMoney(p.totalDeductions, cur);
    if ($("psSumGross")) $("psSumGross").textContent = fmtMoney(p.gross, cur);
    if ($("psSumDed")) $("psSumDed").textContent = fmtMoney(p.totalDeductions, cur);
    if ($("psNetPayEditorVal")) $("psNetPayEditorVal").textContent = fmtMoney(p.netPay, cur);
    if ($("psWordsEditorVal")) $("psWordsEditorVal").textContent = amountInWords(p.netPay, cur);
    if ($("psPreviewNetStrip")) $("psPreviewNetStrip").textContent = `Net: ${fmtMoney(p.netPay, cur)}`;
    if ($("psEmpContribTotalTag")) $("psEmpContribTotalTag").textContent = fmtMoney(p.totalEmployerContrib, cur);

    const bd = $("psCalcBreakdownBody");
    if (bd) {
      bd.innerHTML = [
        `<div class="ps-ctc-row"><span>Working Days (${state.workDaysBasis})</span><strong>${p.workingDays} (Paid: ${p.paidDays}, LOP: ${p.lopDays})</strong></div>`,
        ...p.earnings.map((e) => `<div class="ps-ctc-row"><span>+ ${esc(e.comp.label)}</span><strong>${fmtMoney(e.amount, cur)}</strong></div>`),
        `<div class="ps-ctc-row"><span><strong>Gross Earnings</strong></span><strong>${fmtMoney(p.gross, cur)}</strong></div>`,
        ...p.deductions.map((d) => `<div class="ps-ctc-row"><span>− ${esc(d.comp.label)}</span><strong>${fmtMoney(d.amount, cur)}</strong></div>`),
        ...(p.autoLopCents > 0 ? [`<div class="ps-ctc-row"><span>− Auto LOP (${p.lopDays}d)</span><strong>${fmtMoney(p.autoLopAmount, cur)}</strong></div>`] : []),
        ...(p.lopSkippedDuplicate ? [`<div class="pw-note-box">Auto LOP skipped (manual LOP row already entered).</div>`] : []),
        `<div class="ps-ctc-row"><span><strong>Net Salary</strong></span><strong style="color:var(--pw-accent-hover)">${fmtMoney(p.netPay, cur)}</strong></div>`,
      ].join("");
    }
  }

  function renderPreview() {
    const paper = $("psPaper");
    if (!paper) return;
    validateDays();
    const p = calculatePayroll();
    lastPayroll = p;
    updateEditorTotals(p);

    const cur = state.currency;
    const payPeriodStr = `${state.payMonth} ${state.payYear || ""}`.trim();
    if ($("psPeriodBadge")) $("psPeriodBadge").textContent = payPeriodStr;

    paper.dataset.template = state.template;
    paper.style.setProperty("--ps-accent", state.accent);
    paper.style.setProperty("--ps-font", `'${state.fontFamily || "Inter"}', system-ui, sans-serif`);

    const { addr, contact } = getCompanyMetaLine(state);
    const empRows = getEmployeeSummaryRows(state);

    const visEarn = p.earnings.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    const visDed = p.deductions.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    if (p.autoLopCents > 0) visDed.push({ comp: { label: `Loss of Pay (${p.lopDays} days)`, description: "" }, amount: p.autoLopAmount });
    const maxRows = Math.max(visEarn.length, visDed.length, 1);

    let tableBodyHtml = "";
    for (let i = 0; i < maxRows; i++) {
      const e = visEarn[i], d = visDed[i];
      tableBodyHtml += `
        <tr>
          <td>${e ? `${esc(e.comp.label || "Earning")}${state.showCompDesc && e.comp.description ? `<span class="ps-comp-desc-sub">${esc(e.comp.description)}</span>` : ""}` : ""}</td>
          <td class="num mid-div">${e ? fmtMoney(e.amount, cur) : ""}</td>
          <td>${d ? `${esc(d.comp.label || "Deduction")}${state.showCompDesc && d.comp.description ? `<span class="ps-comp-desc-sub">${esc(d.comp.description)}</span>` : ""}` : ""}</td>
          <td class="num">${d ? fmtMoney(d.amount, cur) : ""}</td>
        </tr>
      `;
    }

    const logoCls = state.logoPosition === "center" ? "logo-center" : state.logoPosition === "right" ? "logo-right" : "";
    const showEmpContribBox = (state.template === "detailed" || state.showEmployerContrib) && p.totalEmployerContrib > 0;

    paper.innerHTML = `
      ${state.watermarkText.trim() ? `<div class="ps-watermark-layer" aria-hidden="true"><span>${esc(state.watermarkText.trim())}</span></div>` : ""}
      <header class="ps-paper-head ${logoCls}">
        <div class="ps-brand-col">
          ${state.logoDataUrl ? `<img class="ps-paper-logo" src="${state.logoDataUrl}" alt="Company Logo" />` : ""}
          <div>
            <h2 class="ps-co-name">${esc(state.companyName.trim() || "Your Company Name")}</h2>
            ${addr ? `<div class="ps-head-muted">${esc(addr)}</div>` : ""}
            ${contact ? `<div class="ps-head-muted">${esc(contact)}</div>` : ""}
          </div>
        </div>
        <div class="ps-period-col">
          <span class="ps-period-label">${esc(state.headerSubtitle.trim() || "Payslip For the Month")}</span>
          <span class="ps-period-val">${esc(payPeriodStr)}</span>
          ${state.refNumber.trim() ? `<span class="ps-ref-badge">Ref: ${esc(state.refNumber.trim())}</span>` : ""}
        </div>
      </header>

      <div class="ps-paper-body">
        ${state.showEmpSummary ? `
        <div class="ps-summary-band">
          <div class="ps-emp-card">
            <span class="ps-section-cap">Employee Pay Summary</span>
            <div class="ps-emp-grid">
              ${empRows.map((r) => `<div class="ps-emp-kv"><span>${esc(r.label)}</span><strong>${esc(r.value)}</strong></div>`).join("")}
            </div>
          </div>
          <div class="ps-net-hero">
            <div class="ps-net-hero-top">
              <div class="ps-net-hero-val">${fmtMoney(p.netPay, cur)}</div>
              <div class="ps-net-hero-lbl">Net Pay</div>
            </div>
            <div class="ps-days-split">
              <div><span>Paid Days</span><strong>${state.paidDays === "" ? "—" : `${p.paidDays}/${p.workingDays}`}</strong></div>
              <div><span>LOP Days</span><strong>${p.lopDays}</strong></div>
            </div>
          </div>
        </div>` : ""}

        <div class="ps-pay-table-wrap">
          <table class="ps-pay-table">
            <thead>
              <tr><th>Earnings</th><th class="num mid-div">Amount</th><th>Deductions</th><th class="num">Amount</th></tr>
            </thead>
            <tbody>
              ${tableBodyHtml}
              <tr class="ps-tot-row">
                <td>Gross Earnings</td><td class="num mid-div">${fmtMoney(p.gross, cur)}</td>
                <td>Total Deductions</td><td class="num">${fmtMoney(p.totalDeductions, cur)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        ${showEmpContribBox ? `
        <div class="ps-employer-strip">
          <span><strong>Employer Contributions:</strong> ${p.employerContributions.filter((x) => x.amount > 0).map((x) => `${esc(x.comp.label)}: ${fmtMoney(x.amount, cur)}`).join(" · ")}</span>
          <strong>Total: ${fmtMoney(p.totalEmployerContrib, cur)}</strong>
        </div>` : ""}

        <div class="ps-net-banner">
          <div class="ps-net-banner-left"><strong>TOTAL NET PAYABLE</strong><span>Gross Earnings − Employee Deductions</span></div>
          <div class="ps-net-banner-val">${fmtMoney(p.netPay, cur)}</div>
        </div>

        <div class="ps-words-line"><strong>Amount In Words:</strong> ${esc(amountInWords(p.netPay, cur))}</div>
        ${state.customNotes.trim() ? `<div style="font-size:10px;color:#4A4B5C;padding:6px 9px;border-left:2px solid var(--ps-accent);background:#FAFAFD">${esc(state.customNotes.trim())}</div>` : ""}

        <div class="ps-paper-foot">
          <p class="ps-system-note">${esc(state.footerNote.trim())}</p>
          ${state.sigDataUrl || state.stampDataUrl || state.signatoryName.trim() ? `
            <div class="ps-sig-stamp-wrap">
              ${state.stampDataUrl ? `<img class="ps-stamp-preview" src="${state.stampDataUrl}" alt="Company stamp" />` : ""}
              <div class="inv-sig-block">
                ${state.sigDataUrl ? `<img src="${state.sigDataUrl}" alt="Authorized signature" />` : `<div style="height:24px"></div>`}
                <div class="inv-sig-line"></div>
                ${state.signatoryName.trim() ? `<span class="inv-sig-name">${esc(state.signatoryName.trim())}</span>` : ""}
                <span class="inv-sig-role">${esc(state.signatoryRole.trim() || "Authorized Signatory")}</span>
              </div>
            </div>` : ""}
        </div>
      </div>
    `;
  }

  /* =========================================================
     VECTOR A4 PDF EXPORT (pdf-lib) + EXCEL (.xlsx) + CSV
     ========================================================= */
  function hexToRgbTuple(hex) {
    const clean = (hex || "#8176D9").replace("#", "");
    const n = parseInt(clean.length === 6 ? clean : "8176D9", 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/₹/g, "Rs. ").replace(/€|£/g, "").replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2022|\u00B7/g, "|").replace(/\u2212/g, "-").replace(/[^\x20-\x7E\n]/g, " ");
  }

  function wrapPdfLines(text, font, size, maxWidth) {
    const words = sanitizePdfText(text).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > maxWidth && cur) { lines.push(cur); cur = w; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  async function generatePayslipPdfBytesFor(st) {
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const p = calculatePayrollFor(st);
    const cur = st.currency;
    const payPeriodStr = `${st.payMonth} ${st.payYear || ""}`.trim();

    const doc = await PDFDocument.create();
    const isSerif = st.fontFamily === "Georgia";
    const fontReg = await doc.embedFont(isSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(isSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);

    const PAGE_W = 595.28, PAGE_H = 841.89, M = 40, W = PAGE_W - M * 2;
    const [ar, ag, ab] = hexToRgbTuple(st.accent);
    const COL_ACCENT = rgb(ar, ag, ab);
    const COL_INK = rgb(0.098, 0.098, 0.145);
    const COL_MUTED = rgb(0.46, 0.47, 0.54);
    const COL_LINE = rgb(0.88, 0.88, 0.92);
    const COL_TINT = rgb(0.97, 0.97, 0.99);
    const COL_GREEN = rgb(0.19, 0.72, 0.58);
    const COL_GREEN_BG = rgb(0.945, 0.985, 0.965);
    const COL_WHITE = rgb(1, 1, 1);

    const page = doc.addPage([PAGE_W, PAGE_H]);

    if (st.watermarkText?.trim()) {
      page.drawText(sanitizePdfText(st.watermarkText.trim()).toUpperCase(), {
        x: PAGE_W * 0.22, y: PAGE_H * 0.42, size: 52, font: fontBold, color: COL_ACCENT, opacity: 0.09, rotate: degrees(32),
      });
    }

    const drawRight = (txt, rightX, yy, size, font, color) => {
      const clean = sanitizePdfText(txt);
      page.drawText(clean, { x: rightX - font.widthOfTextAtSize(clean, size), y: yy, size, font, color });
    };

    const embedDataUrlImage = async (dataUrl) => {
      if (!dataUrl || !dataUrl.includes(",")) return null;
      try {
        const bin = atob(dataUrl.split(",")[1]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return dataUrl.startsWith("data:image/jpeg") ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
      } catch (_) { return null; }
    };

    const logoImg = await embedDataUrlImage(st.logoDataUrl);
    const sigImg = await embedDataUrlImage(st.sigDataUrl);
    const stampImg = await embedDataUrlImage(st.stampDataUrl);

    const isDarkHeader = st.template === "modern" || st.template === "detailed";
    const headH = 100;

    if (st.template === "modern") {
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH, color: COL_ACCENT });
    } else if (st.template === "detailed") {
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH, color: COL_INK });
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: 3, color: COL_ACCENT });
    } else if (st.template === "professional") {
      page.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: COL_ACCENT });
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH - 6, color: COL_TINT });
      page.drawLine({ start: { x: M, y: PAGE_H - headH }, end: { x: PAGE_W - M, y: PAGE_H - headH }, thickness: 1, color: COL_LINE });
    } else {
      page.drawLine({ start: { x: M, y: PAGE_H - headH }, end: { x: PAGE_W - M, y: PAGE_H - headH }, thickness: st.template === "minimal" ? 0.8 : 2, color: st.template === "minimal" ? COL_LINE : COL_ACCENT });
    }

    const headInk = isDarkHeader ? COL_WHITE : COL_INK;
    const headMuted = isDarkHeader ? rgb(0.9, 0.9, 0.96) : COL_MUTED;
    const headAccent = st.template === "detailed" ? rgb(0.92, 0.76, 0.42) : isDarkHeader ? COL_WHITE : COL_ACCENT;

    let textStartX = M;
    if (logoImg) {
      const sc = Math.min(54 / logoImg.width, 44 / logoImg.height, 1);
      const lw = logoImg.width * sc, lh = logoImg.height * sc;
      const ly = PAGE_H - 22 - lh;
      const lx = st.logoPosition === "center" ? (PAGE_W - lw) / 2 : M;
      if (isDarkHeader) page.drawRectangle({ x: lx - 3, y: ly - 3, width: lw + 6, height: lh + 6, color: COL_WHITE });
      page.drawImage(logoImg, { x: lx, y: ly, width: lw, height: lh });
      if (st.logoPosition !== "center") textStartX = M + lw + 12;
    }

    page.drawText(sanitizePdfText(st.companyName?.trim() || "Your Company Name").slice(0, 44), { x: textStartX, y: PAGE_H - 34, size: 14, font: fontBold, color: headInk });
    const { addr, contact } = getCompanyMetaLine(st);
    let ay = PAGE_H - 48;
    for (const ln of wrapPdfLines(addr, fontReg, 8.2, W * 0.54).slice(0, 2)) {
      page.drawText(ln, { x: textStartX, y: ay, size: 8.2, font: fontReg, color: headMuted }); ay -= 10.5;
    }
    if (contact) {
      page.drawText(sanitizePdfText(contact).slice(0, 68), { x: textStartX, y: ay, size: 7.8, font: fontReg, color: headMuted });
    }

    drawRight(sanitizePdfText(st.headerSubtitle?.trim() || "Payslip For the Month").toUpperCase(), PAGE_W - M, PAGE_H - 32, 8, fontBold, headMuted);
    drawRight(payPeriodStr, PAGE_W - M, PAGE_H - 50, 15, fontBold, headAccent);
    if (st.refNumber?.trim()) drawRight(`Ref: ${st.refNumber.trim()}`, PAGE_W - M, PAGE_H - 65, 8, fontReg, headMuted);

    let y = PAGE_H - headH - 18;

    if (st.showEmpSummary) {
      const empRows = getEmployeeSummaryRows(st);
      const leftW = W * 0.66, rightX = M + leftW + 12, rightW = W - leftW - 12;
      const pairRows = Math.ceil(empRows.length / 2);
      const summaryH = Math.max(92, 32 + pairRows * 16);

      page.drawRectangle({ x: M, y: y - summaryH, width: leftW, height: summaryH, color: COL_TINT, borderColor: COL_LINE, borderWidth: 0.7 });
      page.drawText("EMPLOYEE PAY SUMMARY", { x: M + 12, y: y - 16, size: 8, font: fontBold, color: COL_ACCENT });

      const halfW = (leftW - 26) / 2;
      empRows.forEach((r, idx) => {
        const col = idx % 2, row = Math.floor(idx / 2);
        const rx = M + 12 + col * (halfW + 6), ry = y - 32 - row * 16;
        page.drawText(`${sanitizePdfText(r.label).slice(0, 18)}:`, { x: rx, y: ry, size: 8, font: fontReg, color: COL_MUTED });
        drawRight(sanitizePdfText(r.value).slice(0, 22), rx + halfW - 2, ry, 8, fontBold, COL_INK);
      });

      page.drawRectangle({ x: rightX, y: y - summaryH, width: rightW, height: summaryH, color: COL_GREEN_BG, borderColor: rgb(0.66, 0.86, 0.8), borderWidth: 0.9 });
      page.drawRectangle({ x: rightX + 10, y: y - 48, width: 3, height: 34, color: COL_GREEN });
      page.drawText(fmtMoney(p.netPay, cur, true), { x: rightX + 20, y: y - 28, size: 13.5, font: fontBold, color: COL_INK });
      page.drawText("EMPLOYEE NET PAY", { x: rightX + 20, y: y - 42, size: 7.5, font: fontBold, color: COL_GREEN });
      page.drawLine({ start: { x: rightX + 10, y: y - 58 }, end: { x: rightX + rightW - 10, y: y - 58 }, thickness: 0.6, color: rgb(0.75, 0.89, 0.84) });
      page.drawText("Paid Days", { x: rightX + 12, y: y - 72, size: 7.5, font: fontReg, color: COL_MUTED });
      page.drawText(st.paidDays === "" ? "-" : `${p.paidDays} / ${p.workingDays}`, { x: rightX + 12, y: y - 85, size: 9.2, font: fontBold, color: COL_INK });
      page.drawText("LOP Days", { x: rightX + rightW / 2 + 4, y: y - 72, size: 7.5, font: fontReg, color: COL_MUTED });
      page.drawText(String(p.lopDays), { x: rightX + rightW / 2 + 4, y: y - 85, size: 9.2, font: fontBold, color: COL_INK });

      y -= summaryH + 16;
    }

    const visEarn = p.earnings.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    const visDed = p.deductions.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    if (p.autoLopCents > 0) visDed.push({ comp: { label: `Loss of Pay (${p.lopDays} days)` }, amount: p.autoLopAmount });
    const maxRows = Math.max(visEarn.length, visDed.length, 1);
    const midX = M + W / 2;

    const isMinimal = st.template === "minimal";
    const thBg = isMinimal ? COL_TINT : st.template === "detailed" ? COL_INK : COL_ACCENT;
    const thCol = isMinimal ? COL_INK : COL_WHITE;

    page.drawRectangle({ x: M, y: y - 24, width: W, height: 24, color: thBg });
    page.drawText("EARNINGS", { x: M + 10, y: y - 15, size: 8.5, font: fontBold, color: thCol });
    drawRight("AMOUNT", midX - 10, y - 15, 8.5, fontBold, thCol);
    page.drawText("DEDUCTIONS", { x: midX + 10, y: y - 15, size: 8.5, font: fontBold, color: thCol });
    drawRight("AMOUNT", PAGE_W - M - 10, y - 15, 8.5, fontBold, thCol);
    const tableTopY = y;
    y -= 24;

    for (let i = 0; i < maxRows; i++) {
      const e = visEarn[i], d = visDed[i], rowH = 21;
      if (i % 2 === 1 && !isMinimal) page.drawRectangle({ x: M, y: y - rowH, width: W, height: rowH, color: COL_TINT });
      if (e) {
        page.drawText(sanitizePdfText(e.comp.label || "Earning").slice(0, 32), { x: M + 10, y: y - 14, size: 9, font: fontReg, color: COL_INK });
        drawRight(fmtMoney(e.amount, cur, true), midX - 10, y - 14, 9, fontReg, COL_INK);
      }
      if (d) {
        page.drawText(sanitizePdfText(d.comp.label || "Deduction").slice(0, 32), { x: midX + 10, y: y - 14, size: 9, font: fontReg, color: COL_INK });
        drawRight(fmtMoney(d.amount, cur, true), PAGE_W - M - 10, y - 14, 9, fontReg, COL_INK);
      }
      y -= rowH;
      page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.45, color: COL_LINE });
    }

    page.drawRectangle({ x: M, y: y - 24, width: W, height: 24, color: COL_TINT });
    page.drawText("Gross Earnings", { x: M + 10, y: y - 15, size: 9, font: fontBold, color: COL_INK });
    drawRight(fmtMoney(p.gross, cur, true), midX - 10, y - 15, 9, fontBold, COL_INK);
    page.drawText("Total Deductions", { x: midX + 10, y: y - 15, size: 9, font: fontBold, color: COL_INK });
    drawRight(fmtMoney(p.totalDeductions, cur, true), PAGE_W - M - 10, y - 15, 9, fontBold, COL_INK);
    y -= 24;

    page.drawRectangle({ x: M, y, width: W, height: tableTopY - y, borderColor: COL_LINE, borderWidth: 0.8 });
    page.drawLine({ start: { x: midX, y: tableTopY }, end: { x: midX, y }, thickness: 0.6, color: COL_LINE });
    y -= 14;

    if ((st.template === "detailed" || st.showEmployerContrib) && p.totalEmployerContrib > 0) {
      const ecText = `Employer Contributions: ${p.employerContributions.filter((x) => x.amount > 0).map((x) => `${sanitizePdfText(x.comp.label)}: ${fmtMoney(x.amount, cur, true)}`).join(" | ")} [Total: ${fmtMoney(p.totalEmployerContrib, cur, true)}]`;
      page.drawRectangle({ x: M, y: y - 22, width: W, height: 22, color: COL_TINT, borderColor: COL_LINE, borderWidth: 0.6 });
      page.drawText(sanitizePdfText(ecText).slice(0, 96), { x: M + 10, y: y - 14, size: 8, font: fontReg, color: COL_MUTED });
      y -= 32;
    }

    page.drawRectangle({ x: M, y: y - 42, width: W, height: 42, color: COL_TINT, borderColor: COL_ACCENT, borderWidth: 1.1 });
    page.drawText("TOTAL NET PAYABLE", { x: M + 14, y: y - 18, size: 9.5, font: fontBold, color: COL_INK });
    page.drawText("Gross Earnings - Employee Deductions", { x: M + 14, y: y - 31, size: 8, font: fontReg, color: COL_MUTED });
    drawRight(fmtMoney(p.netPay, cur, true), PAGE_W - M - 14, y - 26, 15, fontBold, COL_ACCENT);
    y -= 54;

    for (const wl of wrapPdfLines(`Amount In Words: ${amountInWords(p.netPay, cur)}`, fontBold, 8.6, W - 20)) {
      page.drawText(wl, { x: (PAGE_W - fontBold.widthOfTextAtSize(wl, 8.6)) / 2, y, size: 8.6, font: fontBold, color: COL_INK });
      y -= 12;
    }

    if (st.customNotes?.trim()) {
      y -= 6;
      for (const cl of wrapPdfLines(st.customNotes.trim(), fontReg, 8.2, W - 16).slice(0, 2)) {
        page.drawText(cl, { x: M, y, size: 8.2, font: fontReg, color: COL_MUTED }); y -= 11;
      }
    }

    const footY = Math.max(82, y - 36);
    page.drawLine({ start: { x: M, y: footY + 26 }, end: { x: PAGE_W - M, y: footY + 26 }, thickness: 0.6, color: COL_LINE });

    let ny = footY + 12;
    for (const nl of wrapPdfLines(st.footerNote?.trim() || "", fontReg, 8, W * 0.56).slice(0, 3)) {
      page.drawText(nl, { x: M, y: ny, size: 8, font: fontReg, color: COL_MUTED }); ny -= 10;
    }

    if (stampImg) {
      const sc = Math.min(54 / stampImg.width, 46 / stampImg.height, 1);
      page.drawImage(stampImg, { x: PAGE_W - M - 195, y: footY - 8, width: stampImg.width * sc, height: stampImg.height * sc });
    }

    if (sigImg || st.signatoryName?.trim()) {
      if (sigImg) {
        const sc = Math.min(120 / sigImg.width, 36 / sigImg.height, 1);
        page.drawImage(sigImg, { x: PAGE_W - M - sigImg.width * sc, y: footY - 2, width: sigImg.width * sc, height: sigImg.height * sc });
      }
      page.drawLine({ start: { x: PAGE_W - M - 135, y: footY - 6 }, end: { x: PAGE_W - M, y: footY - 6 }, thickness: 0.7, color: COL_LINE });
      if (st.signatoryName?.trim()) drawRight(st.signatoryName.trim(), PAGE_W - M, footY - 18, 8.8, fontBold, COL_INK);
      drawRight(st.signatoryRole?.trim() || "Authorized Signatory", PAGE_W - M, footY - 29, 7.6, fontReg, COL_MUTED);
    }

    return await doc.save();
  }

  const generatePayslipPdfBytes = () => generatePayslipPdfBytesFor(state);

  function exportSalaryCsv() {
    const p = lastPayroll || calculatePayroll();
    const escCsv = (v) => (/[",\r\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
    const rows = [
      ["Open Sign Payslip Export"],
      ["Company", state.companyName || "—", "Period", `${state.payMonth} ${state.payYear}`],
      ["Employee", state.empName || "—", "ID", state.empId || "—"],
      ["Reference", state.refNumber || "—", "Pay Date", state.payDate || "—"],
      ["Working Days", p.workingDays, "Paid Days", p.paidDays, "LOP Days", p.lopDays],
      [],
      ["Category", "Component", "Mode", "Amount"],
      ...p.earnings.map((e) => ["Earning", e.comp.label, e.comp.mode, e.amount.toFixed(2)]),
      ...p.deductions.map((d) => ["Deduction", d.comp.label, d.comp.mode, d.amount.toFixed(2)]),
      ...(p.autoLopCents > 0 ? [["Deduction", "Auto LOP Deduction", "policy", p.autoLopAmount.toFixed(2)]] : []),
      [],
      ["Gross Earnings", p.gross.toFixed(2)],
      ["Total Deductions", p.totalDeductions.toFixed(2)],
      ["Net Salary", p.netPay.toFixed(2)],
    ];
    downloadBlob(new Blob([rows.map((r) => r.map(escCsv).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }), makePayslipFilenameFor(state, "csv"));
    toast("Exported CSV.");
  }

  function exportSalaryExcel() {
    if (!window.XLSX) { toast("Excel export library unavailable.", "error"); return; }
    const XLSX = window.XLSX;
    const p = lastPayroll || calculatePayroll();
    const wb = XLSX.utils.book_new();
    const aoa = [
      ["Open Sign — Employee Payslip"],
      ["Company", state.companyName || "—", "Period", `${state.payMonth} ${state.payYear}`],
      ["Employee", state.empName || "—", "ID", state.empId || "—"],
      ["Working Days", p.workingDays, "Paid / LOP", `${p.paidDays} / ${p.lopDays}`],
      [],
      ["Category", "Component", "Mode", "Formula / Note", "Amount"],
      ...p.earnings.map((e) => ["Earning", e.comp.label, e.comp.mode, e.comp.formula || e.comp.description || "", Number(e.amount.toFixed(2))]),
      ...p.deductions.map((d) => ["Deduction", d.comp.label, d.comp.mode, d.comp.formula || d.comp.description || "", Number(d.amount.toFixed(2))]),
      ...(p.autoLopCents > 0 ? [["Deduction", "Auto LOP", "policy", `${p.lopDays}d`, Number(p.autoLopAmount.toFixed(2))]] : []),
      [],
      ["Gross Earnings", "", "", "", Number(p.gross.toFixed(2))],
      ["Total Deductions", "", "", "", Number(p.totalDeductions.toFixed(2))],
      ["Net Salary", "", "", amountInWords(p.netPay, state.currency), Number(p.netPay.toFixed(2))],
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 20 }, { wch: 28 }, { wch: 14 }, { wch: 28 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, ws, "Payslip");
    XLSX.writeFile(wb, makePayslipFilenameFor(state, "xlsx"));
    toast("Exported Excel (.xlsx).");
  }

  /* =========================================================
     MODALS: FORMULA BUILDER, LIBRARY, DUPLICATE & SIGNATURE
     ========================================================= */
  let editingFormulaComp = null;

  function openFormulaModal(existingComp = null, defaultCat = "earning") {
    editingFormulaComp = existingComp;
    $("psFormulaDlgTitle").textContent = existingComp ? `Edit Component: ${existingComp.label}` : "Custom Salary Formula Builder";
    $("psFmLabel").value = existingComp ? existingComp.label : "";
    $("psFmCategory").value = defaultCat;
    $("psFmCategory").disabled = Boolean(existingComp);
    $("psFmDesc").value = existingComp ? existingComp.description : "";
    $("psFmTaxable").value = existingComp && !existingComp.taxable ? "non-taxable" : "taxable";
    $("psFmExpr").value = existingComp
      ? existingComp.mode === "formula"
        ? existingComp.formula
        : existingComp.mode === "percent"
          ? `${existingComp.percentBase} * ${existingComp.percentVal}%`
          : String(existingComp.amount)
      : "Basic * 10%";
    $("psFmVariable").checked = existingComp ? existingComp.variable : false;
    $("psFmSaveReusable").checked = false;

    const refChips = $("psFmRefChips");
    refChips.innerHTML = "";
    const refs = [
      ...state.earnings.map((e) => e.label.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, "")),
      "Gross", "HourlyRate", "OvertimeHours", "PaidDays", "WorkingDays", "LOPDays",
    ];
    Array.from(new Set(refs.filter(Boolean))).forEach((r) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ps-ref-chip";
      b.textContent = r;
      b.addEventListener("click", () => {
        const inp = $("psFmExpr");
        inp.value = `${inp.value}${inp.value && !inp.value.endsWith(" ") ? " " : ""}${r}`;
        previewModalFormula();
        inp.focus();
      });
      refChips.appendChild(b);
    });

    const savedFm = loadSavedFormulas();
    const wrap = $("psSavedFormulasWrap"), bar = $("psSavedFormulasBar");
    bar.innerHTML = "";
    if (savedFm.length) {
      wrap.hidden = false;
      savedFm.forEach((sf) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ps-ref-chip";
        b.textContent = `${sf.label}: ${sf.formula}`;
        b.addEventListener("click", () => { $("psFmLabel").value = sf.label; $("psFmExpr").value = sf.formula; previewModalFormula(); });
        bar.appendChild(b);
      });
    } else wrap.hidden = true;

    previewModalFormula();
    $("psFormulaDialog").showModal();
  }

  function previewModalFormula() {
    const expr = $("psFmExpr").value.trim();
    const box = $("psFmPreviewBox");
    const label = $("psFmLabel").value.trim();
    const p = lastPayroll || calculatePayroll();

    if (!expr) {
      box.className = "pw-note-box";
      box.textContent = "Enter a formula (e.g. Basic * 40% or 1600).";
      return { valid: false, value: 0 };
    }

    const valMap = new Map([
      ["workingdays", p.workingDays], ["paiddays", p.paidDays], ["lopdays", p.lopDays],
      ["hourlyrate", Math.max(0, Number(state.otRate) || 0)], ["overtimehours", Math.max(0, Number(state.otHours) || 0)],
      ["gross", p.gross], ["grossearnings", p.gross],
    ]);
    p.earnings.forEach((e) => aliasListForLabel(e.comp.label).forEach((al) => valMap.set(al, e.amount)));
    p.deductions.forEach((d) => aliasListForLabel(d.comp.label).forEach((al) => valMap.set(al, d.amount)));

    const selfAliases = new Set(aliasListForLabel(label || editingFormulaComp?.label || ""));
    const refs = extractFormulaReferences(expr);
    if (refs.some((r) => selfAliases.has(r))) {
      box.className = "pw-note-box";
      box.textContent = "Circular dependency detected: component cannot reference itself.";
      return { valid: false, value: 0 };
    }

    if (editingFormulaComp) {
      const allMap = new Map();
      [...state.earnings, ...state.deductions].forEach((c) => {
        if (c.id === editingFormulaComp.id) return;
        const cRefs = c.mode === "formula" ? extractFormulaReferences(c.formula) : c.mode === "percent" ? [normalizeKey(c.percentBase)] : [];
        aliasListForLabel(c.label).forEach((al) => allMap.set(al, cRefs));
      });
      const visited = new Set(), stack = [...refs];
      while (stack.length) {
        const cur = stack.pop();
        if (selfAliases.has(cur)) { box.className = "pw-note-box"; box.textContent = "Circular dependency detected across chained formulas."; return { valid: false, value: 0 }; }
        if (visited.has(cur)) continue;
        visited.add(cur);
        (allMap.get(cur) || []).forEach((nxt) => stack.push(nxt));
      }
    }

    try {
      const val = evaluateSafeFormula(expr, (k, raw) => { if (!valMap.has(k)) throw new Error(`Unknown "${raw}"`); return valMap.get(k); });
      box.className = "pw-note-box is-info";
      box.innerHTML = `Calculated Amount: <strong>${fmtMoney(val, state.currency)}</strong>`;
      return { valid: true, value: fromCents(toCents(Math.max(0, val))) };
    } catch (err) {
      box.className = "pw-note-box";
      box.textContent = `Formula Error: ${err.message}`;
      return { valid: false, value: 0 };
    }
  }

  function renderComponentLibrary() {
    const q = ($("psLibSearch")?.value || "").trim().toLowerCase();
    const filt = $("psLibFilter")?.value || "all";
    const list = $("psLibList");
    if (!list) return;
    list.innerHTML = "";

    COMPONENT_LIBRARY.filter((it) => (filt === "all" || it.category === filt) && (!q || `${it.label} ${it.desc}`.toLowerCase().includes(q))).forEach((it) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ps-lib-item";
      b.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
          <strong>${esc(it.label)}</strong>
          <span class="pw-pill ${it.category === "earning" ? "is-mint" : "is-danger"}" style="font-size:10px">${it.category === "earning" ? "Earning" : "Deduction"}</span>
        </div>
        <span>${esc(it.desc)}${it.formula ? ` · ${esc(it.formula)}` : ""}</span>
      `;
      b.addEventListener("click", () => {
        pushUndo();
        const isEarning = it.category === "earning";
        (isEarning ? state.earnings : state.deductions).push(
          normalizeComponent({ id: uid(), label: it.label, mode: it.mode, formula: it.formula || "", amount: 0, description: it.desc, taxable: it.taxable, variable: it.variable }, isEarning)
        );
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
        toast(`Added "${it.label}".`);
      });
      list.appendChild(b);
    });
  }

  function saveCurrentPayslipToHistory(silent = false) {
    if (!state.empName.trim()) {
      if (!silent) toast("Enter Employee Name before saving to history.", "error");
      return;
    }
    const hist = getHistory();
    const dupKey = `${state.empId.trim().toLowerCase()}|${state.payMonth}|${state.payYear}`;
    const existingIdx = hist.findIndex((h) => `${(h.empId || "").trim().toLowerCase()}|${h.payMonth}|${h.payYear}` === dupKey);
    const snap = { ...JSON.parse(JSON.stringify(state)), historyId: existingIdx >= 0 ? hist[existingIdx].historyId : `ps_${Date.now()}`, savedAt: Date.now() };
    if (existingIdx >= 0) hist[existingIdx] = snap;
    else hist.unshift(snap);
    if (hist.length > 50) hist.length = 50;
    setHistory(hist);
    if (!silent) toast(`Saved ${state.empName} (${state.payMonth} ${state.payYear}) to history.`);
  }

  function openDuplicatePreviousModal(preselectHistoryId = null) {
    const hist = getHistory();
    const sel = $("psDupSourceSelect");
    sel.innerHTML = "";
    if (!hist.length) { toast("No saved payslips in history yet.", "error"); return; }
    hist.forEach((h) => {
      const o = document.createElement("option");
      o.value = h.historyId;
      o.textContent = `${h.empName || "Employee"} (${h.empId || "No ID"}) — ${h.payMonth} ${h.payYear}`;
      sel.appendChild(o);
    });
    if (preselectHistoryId) sel.value = preselectHistoryId;
    const src = hist.find((h) => h.historyId === sel.value) || hist[0];
    const mIdx = MONTHS.indexOf(src.payMonth);
    $("psDupNewMonth").value = MONTHS[(mIdx + 1) % 12];
    $("psDupNewYear").value = String(mIdx === 11 ? Number(src.payYear) + 1 : Number(src.payYear));
    renderDupVariableReview();
    $("psDuplicateDialog").showModal();
  }

  function renderDupVariableReview() {
    const src = getHistory().find((h) => h.historyId === $("psDupSourceSelect").value);
    const box = $("psDupVariableBox"), list = $("psDupVariableList");
    list.innerHTML = "";
    if (!src) { box.hidden = true; return; }
    const vars = [
      ...(src.earnings || []).filter((e) => e.variable && Number(e.amount) > 0).map((e) => ({ ...e, kind: "Earning" })),
      ...(src.deductions || []).filter((d) => d.variable && Number(d.amount) > 0).map((d) => ({ ...d, kind: "Deduction" })),
    ];
    if (!vars.length) { box.hidden = true; return; }
    box.hidden = false;
    vars.forEach((v) => {
      const lbl = document.createElement("label");
      lbl.className = "pw-check-lbl";
      lbl.style.cssText = "padding:6px 10px;border:1px solid var(--pw-border);border-radius:8px;background:#fff";
      lbl.innerHTML = `<input type="checkbox" data-keep-var="${v.id}" /><span><strong>${esc(v.label)}</strong> (${v.kind}: ${fmtMoney(v.amount, src.currency || "INR")})</span>`;
      list.appendChild(lbl);
    });
  }

  function refreshSavedStructuresDropdown() {
    const sel = $("psSavedStructuresSelect");
    if (!sel) return;
    const list = getCustomStructures();
    sel.innerHTML = `<option value="">Saved (${list.length})...</option>`;
    list.forEach((st) => {
      const o = document.createElement("option");
      o.value = st.id;
      o.textContent = st.name;
      sel.appendChild(o);
    });
  }

  /* ---------- Utilities ---------- */
  function fileToPngDataUrl(file, removeWhiteBg = false) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, 520 / img.width, 260 / img.height);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * ratio));
        c.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        if (removeWhiteBg) {
          const imgData = ctx.getImageData(0, 0, c.width, c.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) { if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) d[i + 3] = 0; }
          ctx.putImageData(imgData, 0, 0);
        }
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/png"));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Unable to read image.")); };
      img.src = url;
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function makePayslipFilenameFor(st, ext) {
    if (ext === "pdf" && st.customPdfName?.trim()) {
      const clean = st.customPdfName.trim().replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/\.pdf$/i, "");
      if (clean) return `${clean}.pdf`;
    }
    const emp = (st.empName || "employee").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const period = `${st.payMonth}-${st.payYear}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return `payslip-${emp || "employee"}-${period}.${ext}`;
  }

  /* ---------- Sync Form Controls From State ---------- */
  function syncFormFromState() {
    const setVal = (id, v) => { const el = $(id); if (el) el.value = v ?? ""; };
    const setChk = (id, v) => { const el = $(id); if (el) el.checked = Boolean(v); };

    setVal("psPayMonth", state.payMonth);
    setVal("psPayYear", state.payYear);
    setVal("psFinYear", state.finYear);
    setVal("psCurrency", state.currency);
    setVal("psRefNumber", state.refNumber);
    setVal("psCustomColorPicker", state.accent);
    setVal("psLogoPosition", state.logoPosition);
    setVal("psFontFamily", state.fontFamily);
    setVal("psWatermarkText", state.watermarkText);
    setVal("psHeaderSubtitle", state.headerSubtitle);
    setVal("psCustomPdfName", state.customPdfName);
    setChk("psShowEmpSummary", state.showEmpSummary);
    setChk("psShowEmployerContrib", state.showEmployerContrib);
    setChk("psShowCompDesc", state.showCompDesc);

    setVal("psCompanyName", state.companyName);
    setVal("psCompanyGstin", state.companyGstin);
    setVal("psCompanyCountry", state.companyCountry);
    setVal("psCompanyAddress", state.companyAddress);
    setVal("psCompanyCity", state.companyCity);
    setVal("psCompanyEmail", state.companyEmail);
    setVal("psCompanyPhone", state.companyPhone);
    setVal("psCompanyWebsite", state.companyWebsite);

    setVal("psEmpName", state.empName);
    setVal("psEmpId", state.empId);
    setVal("psEmpDesignation", state.empDesignation);
    setVal("psEmpDepartment", state.empDepartment);
    setVal("psEmpPan", state.empPan);
    setVal("psEmpUan", state.empUan);
    setVal("psEmpBank", state.empBank);
    setVal("psEmpEmail", state.empEmail);
    setVal("psEmpPhone", state.empPhone);
    setVal("psJoiningDate", state.joiningDate);
    setVal("psExitDate", state.exitDate);

    setVal("psWorkDaysBasis", state.workDaysBasis);
    setVal("psCustomWorkDays", getWorkingDaysForMonth());
    if ($("psCustomWorkDays")) $("psCustomWorkDays").readOnly = state.workDaysBasis !== "custom";
    setVal("psPaidDays", state.paidDays);
    setVal("psLopDays", state.lopDays);
    setVal("psLopPolicy", state.lopPolicy);
    setVal("psOtRate", state.otRate);
    setVal("psOtHours", state.otHours);
    setVal("psPayDate", state.payDate);

    setChk("psAutoEpf", state.autoEpf);
    setVal("psEpfRate", state.epfRate);
    setChk("psEpfCap", state.epfCap);

    setVal("psSignatoryName", state.signatoryName);
    setVal("psSignatoryRole", state.signatoryRole);
    setVal("psCustomNotes", state.customNotes);
    setVal("psFooterNote", state.footerNote);

    document.querySelectorAll("#psTemplateRow .ig-tpl-btn").forEach((b) => {
      const on = b.dataset.tpl === state.template;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
    document.querySelectorAll(".pw-preset-pill").forEach((b) => b.classList.toggle("active", b.dataset.preset === state.activePreset));
    document.querySelectorAll("#psSwatches .ig-swatch").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.hex.toLowerCase() === (state.accent || "").toLowerCase())));

    if (state.logoDataUrl) { $("psLogoThumb").src = state.logoDataUrl; $("psLogoThumb").hidden = false; $("psLogoPlaceholder").hidden = true; $("psRemoveLogoBtn").hidden = false; }
    else { $("psLogoThumb").hidden = true; $("psLogoPlaceholder").hidden = false; $("psRemoveLogoBtn").hidden = true; }

    if (state.sigDataUrl) { $("psSigMiniPreview").src = state.sigDataUrl; $("psSigMiniPreview").hidden = false; $("psClearSigBtn").hidden = false; }
    else { $("psSigMiniPreview").hidden = true; $("psClearSigBtn").hidden = true; }

    if (state.stampDataUrl) { $("psStampMiniPreview").src = state.stampDataUrl; $("psStampMiniPreview").hidden = false; $("psClearStampBtn").hidden = false; }
    else { $("psStampMiniPreview").hidden = true; $("psClearStampBtn").hidden = true; }

    renderCustomFieldsEditor();
    renderAllIncomeLists();
    renderCtcBreakdown();
    renderPreview();
    refreshSavedStructuresDropdown();
    updateNavCounts();
  }

  /* ---------- Quick Draw Signature Modal ---------- */
  function initSignatureModal() {
    const dlg = $("psSigDialog"), canvas = $("psSigCanvas"), ctx = canvas?.getContext("2d"), applyBtn = $("psSigApply");
    if (!dlg || !canvas || !ctx) return;
    let drawing = false, strokes = [], current = [];
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) }; };
    const redraw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#191925"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (const pts of strokes) {
        if (!pts.length) continue;
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      applyBtn.disabled = strokes.length === 0;
    };
    canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = true; current = [pos(e)]; strokes.push(current); redraw(); });
    canvas.addEventListener("pointermove", (e) => { if (!drawing) return; current.push(pos(e)); redraw(); });
    const end = () => { drawing = false; current = []; };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    $("psDrawSigBtn").onclick = () => { strokes = []; redraw(); dlg.showModal(); };
    $("psSigClearPad").onclick = () => { strokes = []; redraw(); };
    $("psSigCancel").onclick = () => dlg.close();
    $("psSigCloseTop").onclick = () => dlg.close();
    applyBtn.onclick = () => {
      if (!strokes.length) return;
      pushUndo();
      state.sigDataUrl = canvas.toDataURL("image/png");
      dlg.close();
      syncFormFromState();
      scheduleAutosave();
      toast("Signature applied.");
    };
  }

  /* =========================================================
     INIT & EVENT WIRING
     ========================================================= */
  function loadSampleData() {
    pushUndo();
    state = migrateState({
      ...createDefaultState(false),
      template: state.template,
      accent: state.accent,
      refNumber: `OS/PS/${state.payYear}/${String(MONTHS.indexOf(state.payMonth) + 1).padStart(2, "0")}/042`,
      payDate: todayISO(),
      companyName: "Creative Nerds Digital Pvt. Ltd.",
      companyGstin: "27AABCC1234K1Z5",
      companyCountry: "India",
      companyAddress: "402, Trade Tower, Lower Parel",
      companyCity: "Mumbai, Maharashtra 400013",
      companyEmail: "payroll@creativenerds.in",
      companyPhone: "+91 22 4890 6200",
      companyWebsite: "creativenerds.in",
      empName: "Aarav Kulkarni",
      empId: "CN-EMP-042",
      empDesignation: "Senior Product Designer",
      empDepartment: "Design",
      empPan: "ABCPK4821F",
      empUan: "101458923410",
      empBank: "XXXX XXXX 4829",
      empEmail: "aarav@creativenerds.in",
      paidDays: getWorkingDaysForMonth(),
      lopDays: 0,
      autoEpf: true,
      earnings: [
        { id: uid(), label: "Basic Salary", amount: 42000, mode: "fixed", description: "Core fixed pay" },
        { id: uid(), label: "House Rent Allowance (HRA)", amount: 21000, mode: "formula", formula: "Basic * 50%", description: "50% of Basic" },
        { id: uid(), label: "Special Allowance", amount: 17000, mode: "fixed", description: "Balancing allowance" },
        { id: uid(), label: "Performance Bonus", amount: 5000, mode: "fixed", variable: true, description: "Quarterly incentive" },
      ],
      deductions: [
        { id: uid(), label: "Employee Provident Fund (EPF)", amount: 5040, mode: "fixed" },
        { id: uid(), label: "Professional Tax", amount: 200, mode: "fixed" },
        { id: uid(), label: "Income Tax (TDS)", amount: 4200, mode: "fixed" },
      ],
      employerContributions: [{ id: uid(), label: "Employer PF Contribution", amount: 1800, mode: "fixed" }],
      signatoryName: "Rishabh Sharma",
      signatoryRole: "Director · HR & Payroll",
      footerNote: "This is a system-generated payslip and does not require a physical signature.",
      logoDataUrl: state.logoDataUrl,
      sigDataUrl: state.sigDataUrl,
      stampDataUrl: state.stampDataUrl,
    });
    syncFormFromState();
    scheduleAutosave();
    switchTab("create");
    toast("Sample payslip loaded.");
  }

  function init() {
    // Workspace Top Navigation Tabs
    document.querySelectorAll("[data-pw-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.pwTab));
    });

    // Overview Quick Actions & Buttons
    $("pwOvNewBtn")?.addEventListener("click", () => switchTab("create"));
    $("pwOvSampleBtn")?.addEventListener("click", loadSampleData);
    $("pwOvViewAllHistBtn")?.addEventListener("click", () => switchTab("history"));
    $("pwOvManageStructBtn")?.addEventListener("click", () => switchTab("structures"));
    $("pwQaCreate")?.addEventListener("click", () => switchTab("create"));
    $("pwQaAddEmp")?.addEventListener("click", () => { switchTab("employees"); openEmployeeModal(null); });
    $("pwQaStructure")?.addEventListener("click", () => switchTab("structures"));
    $("pwQaHistory")?.addEventListener("click", () => switchTab("history"));
    $("pwHistNewBtn")?.addEventListener("click", () => switchTab("create"));

    // Help & Settings Modals
    $("pwHelpBtn")?.addEventListener("click", () => $("pwHelpDialog").showModal());
    $("pwHelpCloseTop")?.addEventListener("click", () => $("pwHelpDialog").close());
    $("pwHelpOk")?.addEventListener("click", () => $("pwHelpDialog").close());
    $("pwSettingsBtn")?.addEventListener("click", () => $("pwSettingsDialog").showModal());
    $("pwSettingsCloseTop")?.addEventListener("click", () => $("pwSettingsDialog").close());
    $("pwSettingsClose")?.addEventListener("click", () => $("pwSettingsDialog").close());

    // Accent Swatches
    const swEl = $("psSwatches");
    BRAND_SWATCHES.forEach((sw) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ig-swatch";
      b.style.background = sw.hex;
      b.dataset.hex = sw.hex;
      b.title = sw.name;
      b.setAttribute("role", "radio");
      b.setAttribute("aria-label", sw.name);
      b.onclick = () => { pushUndo(); state.accent = sw.hex; $("psCustomColorPicker").value = sw.hex; syncFormFromState(); scheduleAutosave(); };
      swEl.appendChild(b);
    });

    $("psCustomColorPicker")?.addEventListener("input", (e) => {
      state.accent = e.target.value;
      document.querySelectorAll("#psSwatches .ig-swatch").forEach((b) => b.setAttribute("aria-checked", "false"));
      renderPreview();
      scheduleAutosave();
    });

    // Template Selector
    document.querySelectorAll("#psTemplateRow .ig-tpl-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        pushUndo();
        state.template = btn.dataset.tpl;
        document.querySelectorAll("#psTemplateRow .ig-tpl-btn").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-checked", String(b === btn));
        });
        renderPreview();
        scheduleAutosave();
      });
    });

    // Preview Desktop / Print & Zoom Controls
    document.querySelectorAll("[data-prev-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const isPrint = btn.dataset.prevView === "print";
        document.querySelectorAll("[data-prev-view]").forEach((b) => b.classList.toggle("active", b === btn));
        $("pwPaperViewport").classList.toggle("is-print-mode", isPrint);
      });
    });
    $("pwZoomIn")?.addEventListener("click", () => { previewZoom = Math.min(1.3, +(previewZoom + 0.1).toFixed(2)); $("pwPaperZoom").style.transform = `scale(${previewZoom})`; $("pwZoomLbl").textContent = `${Math.round(previewZoom * 100)}%`; });
    $("pwZoomOut")?.addEventListener("click", () => { previewZoom = Math.max(0.7, +(previewZoom - 0.1).toFixed(2)); $("pwPaperZoom").style.transform = `scale(${previewZoom})`; $("pwZoomLbl").textContent = `${Math.round(previewZoom * 100)}%`; });

    // Mobile Edit / Preview Switcher
    const ws = $("psWorkspace");
    document.querySelectorAll(".pw-mobile-switch [data-pane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ws.dataset.mobilePane = btn.dataset.pane;
        document.querySelectorAll(".pw-mobile-switch [data-pane]").forEach((b) => { b.classList.toggle("active", b === btn); b.setAttribute("aria-selected", String(b === btn)); });
      });
    });

    $("psAlertClose")?.addEventListener("click", () => showAlert(""));

    // Save Company Details Default
    $("pwSaveCompanyBtn")?.addEventListener("click", () => {
      const co = {
        companyName: state.companyName, companyGstin: state.companyGstin, companyAddress: state.companyAddress,
        companyCity: state.companyCity, companyCountry: state.companyCountry, companyEmail: state.companyEmail,
        companyPhone: state.companyPhone, companyWebsite: state.companyWebsite,
        signatoryName: state.signatoryName, signatoryRole: state.signatoryRole,
        logoDataUrl: state.logoDataUrl, sigDataUrl: state.sigDataUrl, stampDataUrl: state.stampDataUrl,
      };
      try { localStorage.setItem(COMPANY_KEY, JSON.stringify(co)); toast("Company defaults saved locally."); }
      catch (_) { toast("Unable to save company defaults.", "error"); }
    });

    // Quick Load Employee in Section B
    $("pwQuickLoadEmp")?.addEventListener("change", (e) => {
      const prof = getProfiles().find((p) => p.profileId === e.target.value);
      e.target.value = "";
      if (!prof) return;
      loadEmployeeProfileIntoState(prof);
      toast(`Loaded ${prof.empName}.`);
    });

    // Save Current Employee Profile from Section B
    $("psQuickSaveProfileBtn")?.addEventListener("click", async () => {
      const name = state.empName.trim(), id = state.empId.trim();
      if (!name || !id) { toast("Enter Employee Name and Employee ID first.", "error"); return; }
      const profiles = getProfiles();
      const idx = profiles.findIndex((p) => (p.empId || "").toLowerCase() === id.toLowerCase());
      if (idx >= 0) {
        const ok = await confirmAction("Update Employee Profile?", `Overwrite saved profile for ${id} (${profiles[idx].empName})?`);
        if (!ok) return;
      }
      const obj = {
        profileId: idx >= 0 ? profiles[idx].profileId : `prof_${Date.now()}`,
        savedAt: Date.now(),
        empName: name, empId: id, empDesignation: state.empDesignation, empDepartment: state.empDepartment,
        empPan: state.empPan, empUan: state.empUan, empBank: state.empBank,
        empEmail: state.empEmail, empPhone: state.empPhone, joiningDate: state.joiningDate, exitDate: state.exitDate,
        customFields: JSON.parse(JSON.stringify(state.customFields)),
        earnings: JSON.parse(JSON.stringify(state.earnings)),
        deductions: JSON.parse(JSON.stringify(state.deductions)),
        employerContributions: JSON.parse(JSON.stringify(state.employerContributions)),
      };
      if (idx >= 0) profiles[idx] = obj; else profiles.unshift(obj);
      setProfiles(profiles);
      toast(`Saved profile for ${name}.`);
    });

    // Employees Tab & Modal Events
    $("pwAddEmpBtn")?.addEventListener("click", () => openEmployeeModal(null));
    $("pwEmpCloseTop")?.addEventListener("click", () => $("pwEmpModal").close());
    $("pwEmpCancel")?.addEventListener("click", () => $("pwEmpModal").close());
    $("pwEmpSaveBtn")?.addEventListener("click", () => {
      const name = $("pwEmName").value.trim(), id = $("pwEmId").value.trim();
      if (!name || !id) { toast("Employee Name and ID are required.", "error"); return; }
      const profiles = getProfiles();
      const existing = editingEmployeeId ? profiles.findIndex((p) => p.profileId === editingEmployeeId) : profiles.findIndex((p) => (p.empId || "").toLowerCase() === id.toLowerCase());
      const prev = existing >= 0 ? profiles[existing] : {};
      const obj = {
        ...prev,
        profileId: prev.profileId || `prof_${Date.now()}`,
        savedAt: Date.now(),
        empName: name, empId: id,
        empDesignation: $("pwEmDesig").value.trim(),
        empDepartment: $("pwEmDept").value.trim(),
        joiningDate: $("pwEmJoin").value,
        empPan: $("pwEmPan").value.trim(),
        empUan: $("pwEmUan").value.trim(),
        empBank: $("pwEmBank").value.trim(),
        empEmail: $("pwEmEmail").value.trim(),
        empPhone: $("pwEmPhone").value.trim(),
      };
      if (existing >= 0) profiles[existing] = obj; else profiles.unshift(obj);
      setProfiles(profiles);
      $("pwEmpModal").close();
      renderEmployeesView();
      toast(`Saved employee ${name}.`);
    });
    $("psProfSearch")?.addEventListener("input", renderEmployeesView);
    $("pwEmpDeptFilter")?.addEventListener("change", renderEmployeesView);
    $("pwEmpSort")?.addEventListener("change", renderEmployeesView);

    // Export / Import Profiles & Delete All Local Data
    $("psExportProfilesBtn")?.addEventListener("click", () => {
      const data = { profiles: getProfiles(), structures: getCustomStructures(), formulas: loadSavedFormulas() };
      downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "opensign-employees-backup.json");
      toast("Exported employee profiles backup.");
    });
    $("psImportProfilesInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (Array.isArray(parsed.profiles)) setProfiles(parsed.profiles);
        if (Array.isArray(parsed.structures)) setCustomStructures(parsed.structures);
        if (Array.isArray(parsed.formulas)) localStorage.setItem(FORMULAS_KEY, JSON.stringify(parsed.formulas));
        renderEmployeesView();
        refreshSavedStructuresDropdown();
        toast("Imported backup.");
      } catch (_) { toast("Invalid backup file.", "error"); }
    });
    $("psDeleteAllLocalBtn")?.addEventListener("click", async () => {
      const ok = await confirmAction("Delete All Local Data?", "Permanently wipe drafts, saved employees, company defaults, structures, formulas, and history from this browser?");
      if (!ok) return;
      [DRAFT_KEY, PROFILES_KEY, HISTORY_KEY, STRUCTURES_KEY, FORMULAS_KEY, COMPANY_KEY].forEach((k) => { try { localStorage.removeItem(k); } catch (_) {} });
      state = createDefaultState(false);
      $("pwSettingsDialog").close();
      syncFormFromState();
      if (activeTab === "overview") renderOverview();
      else if (activeTab === "employees") renderEmployeesView();
      else if (activeTab === "history") renderHistoryView();
      toast("All local data deleted.");
    });

    // History Filters
    ["pwHistSearch", "pwHistMonthFilter", "pwHistEmpFilter", "pwHistSort"].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener(el.tagName === "SELECT" ? "change" : "input", renderHistoryView);
    });

    // Create New Structure from Structures Tab
    $("pwCreateStructBtn")?.addEventListener("click", () => {
      const name = window.prompt("Name for the new salary structure (copies your current Create Payslip components):");
      if (!name || !name.trim()) return;
      const list = getCustomStructures();
      list.unshift({
        id: `str_${Date.now()}`,
        name: name.trim(),
        updatedAt: Date.now(),
        earnings: JSON.parse(JSON.stringify(state.earnings)),
        deductions: JSON.parse(JSON.stringify(state.deductions)),
        employerContributions: JSON.parse(JSON.stringify(state.employerContributions)),
      });
      setCustomStructures(list);
      refreshSavedStructuresDropdown();
      renderStructuresView();
      toast(`Saved structure "${name.trim()}".`);
    });

    // Standard Field Bindings
    const bindField = (id, key, opts = {}) => {
      const el = $(id);
      if (!el) return;
      const ev = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(ev, () => {
        if (ev === "change") pushUndo();
        state[key] = el.type === "checkbox" ? el.checked : opts.num ? (el.value === "" ? "" : Number(el.value) || 0) : el.value;
        if (opts.onAfter) opts.onAfter();
        renderPreview();
        scheduleAutosave();
      });
    };

    const onMonthYearChange = () => {
      const wd = getWorkingDaysForMonth();
      if ($("psCustomWorkDays")) $("psCustomWorkDays").value = wd;
      state.finYear = computeFinancialYear(state.payMonth, state.payYear);
      if ($("psFinYear")) $("psFinYear").value = state.finYear;
      if (state.paidDays !== "" && Number(state.lopDays || 0) === 0) {
        state.paidDays = wd;
        if ($("psPaidDays")) $("psPaidDays").value = wd;
      }
      renderAllIncomeLists();
    };

    bindField("psPayMonth", "payMonth", { onAfter: onMonthYearChange });
    bindField("psPayYear", "payYear", { num: true, onAfter: onMonthYearChange });
    bindField("psFinYear", "finYear");
    bindField("psCurrency", "currency", { onAfter: () => { renderCtcBreakdown(); renderAllIncomeLists(); } });
    bindField("psRefNumber", "refNumber");
    bindField("psLogoPosition", "logoPosition");
    bindField("psFontFamily", "fontFamily");
    bindField("psWatermarkText", "watermarkText");
    bindField("psHeaderSubtitle", "headerSubtitle");
    bindField("psCustomPdfName", "customPdfName");
    bindField("psShowEmpSummary", "showEmpSummary");
    bindField("psShowEmployerContrib", "showEmployerContrib");
    bindField("psShowCompDesc", "showCompDesc");

    bindField("psCompanyName", "companyName");
    bindField("psCompanyGstin", "companyGstin");
    bindField("psCompanyCountry", "companyCountry");
    bindField("psCompanyAddress", "companyAddress");
    bindField("psCompanyCity", "companyCity");
    bindField("psCompanyEmail", "companyEmail");
    bindField("psCompanyPhone", "companyPhone");
    bindField("psCompanyWebsite", "companyWebsite");

    bindField("psEmpName", "empName");
    bindField("psEmpId", "empId");
    bindField("psEmpDesignation", "empDesignation");
    bindField("psEmpDepartment", "empDepartment");
    bindField("psEmpPan", "empPan");
    bindField("psEmpUan", "empUan");
    bindField("psEmpBank", "empBank");
    bindField("psEmpEmail", "empEmail");
    bindField("psEmpPhone", "empPhone");
    bindField("psJoiningDate", "joiningDate");
    bindField("psExitDate", "exitDate");
    bindField("psPaidDays", "paidDays", { num: true, onAfter: renderAllIncomeLists });
    bindField("psLopDays", "lopDays", { num: true, onAfter: renderAllIncomeLists });
    bindField("psPayDate", "payDate");
    bindField("psOtRate", "otRate", { num: true, onAfter: renderAllIncomeLists });
    bindField("psOtHours", "otHours", { num: true, onAfter: renderAllIncomeLists });
    bindField("psLopPolicy", "lopPolicy", {
      onAfter: () => {
        if ($("psAttPolicyTag")) $("psAttPolicyTag").textContent = state.lopPolicy === "deduction" ? "Auto LOP" : state.lopPolicy === "prorata" ? "Pro-Rata" : "Manual";
        renderAllIncomeLists();
      },
    });
    bindField("psSignatoryName", "signatoryName");
    bindField("psSignatoryRole", "signatoryRole");
    bindField("psCustomNotes", "customNotes");
    bindField("psFooterNote", "footerNote");

    $("psWorkDaysBasis")?.addEventListener("change", (e) => {
      pushUndo();
      state.workDaysBasis = e.target.value;
      const cw = $("psCustomWorkDays");
      cw.readOnly = state.workDaysBasis !== "custom";
      const wd = getWorkingDaysForMonth();
      cw.value = wd;
      if (state.paidDays !== "" && Number(state.lopDays || 0) === 0) { state.paidDays = wd; $("psPaidDays").value = wd; }
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
    });
    $("psCustomWorkDays")?.addEventListener("input", (e) => { state.customWorkDays = Math.max(1, Math.min(31, Number(e.target.value) || 30)); renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });

    $("psCalcProrationBtn")?.addEventListener("click", () => {
      const mIdx = MONTHS.indexOf(state.payMonth), y = Number(state.payYear) || new Date().getFullYear(), calDays = daysInCalendarMonth(state.payMonth, y);
      let startDay = 1, endDay = calDays, applied = false;
      if (state.joiningDate) { const [jy, jm, jd] = state.joiningDate.split("-").map(Number); if (jy === y && jm - 1 === mIdx && jd >= 1 && jd <= calDays) { startDay = jd; applied = true; } }
      if (state.exitDate) { const [ey, em, ed] = state.exitDate.split("-").map(Number); if (ey === y && em - 1 === mIdx && ed >= 1 && ed <= calDays) { endDay = ed; applied = true; } }
      if (!applied) { toast("Set a Joining or Exit Date within the selected salary month.", "error"); return; }
      pushUndo();
      const eligible = Math.max(0, endDay - startDay + 1);
      state.paidDays = eligible;
      state.lopDays = Math.max(0, calDays - eligible);
      state.lopPolicy = "prorata";
      syncFormFromState();
      scheduleAutosave();
      toast(`Prorated for ${eligible} of ${calDays} days.`);
    });

    $("psSyncOtBtn")?.addEventListener("click", () => {
      const rate = Math.max(0, Number(state.otRate) || 0), hrs = Math.max(0, Number(state.otHours) || 0);
      if (rate <= 0 || hrs <= 0) { toast("Enter Overtime Rate and Hours > 0.", "error"); return; }
      pushUndo();
      let otRow = state.earnings.find((e) => /\bovertime\b/i.test(e.label));
      if (!otRow) { otRow = normalizeComponent({ id: uid(), label: "Overtime", mode: "formula", formula: "HourlyRate * OvertimeHours", description: `${hrs}h @ ${rate}/h`, variable: true }, true); state.earnings.push(otRow); }
      else { otRow.mode = "formula"; otRow.formula = "HourlyRate * OvertimeHours"; otRow.description = `${hrs}h @ ${rate}/h`; }
      renderAllIncomeLists(); renderPreview(); scheduleAutosave();
      toast("Overtime synced.");
    });

    $("psGenRefBtn")?.addEventListener("click", () => {
      pushUndo();
      const mNum = String(MONTHS.indexOf(state.payMonth) + 1).padStart(2, "0");
      state.refNumber = `OS/PS/${state.payYear}/${mNum}/${String(getHistory().length + 1).padStart(3, "0")}`;
      $("psRefNumber").value = state.refNumber;
      renderPreview(); scheduleAutosave();
    });

    const onEpfChange = () => {
      state.autoEpf = $("psAutoEpf").checked;
      state.epfRate = Math.max(0, Number($("psEpfRate").value) || 0);
      state.epfCap = $("psEpfCap").checked;
      if (state.autoEpf && !state.deductions.some((d) => /\b(epf|provident\s+fund|pf)\b/i.test(d.label))) {
        state.deductions.unshift(normalizeComponent({ id: uid(), label: "Employee Provident Fund (EPF)", amount: 0 }, false));
      }
      renderAllIncomeLists(); renderPreview(); scheduleAutosave();
    };
    $("psAutoEpf")?.addEventListener("change", onEpfChange);
    $("psEpfRate")?.addEventListener("input", onEpfChange);
    $("psEpfCap")?.addEventListener("change", onEpfChange);

    $("psApplyLopBtn")?.addEventListener("click", () => {
      const paid = Math.max(0, Number(state.paidDays) || 0), lop = Math.max(0, Number(state.lopDays) || 0), total = getWorkingDaysForMonth();
      if (lop <= 0 || total <= 0) { toast("Enter LOP Days > 0 first.", "error"); return; }
      pushUndo();
      const factor = Math.min(1, paid / total);
      state.earnings.forEach((e) => { if (e.mode === "fixed" && !e.variable) e.amount = Math.round(e.amount * factor); });
      renderAllIncomeLists(); renderPreview(); scheduleAutosave();
      toast(`Fixed earnings pro-rated (${paid}/${total} days).`);
    });

    document.querySelectorAll(".pw-preset-pill").forEach((btn) => btn.addEventListener("click", () => applySalaryPreset(btn.dataset.preset)));

    $("psSaveStructureBtn")?.addEventListener("click", () => {
      const name = window.prompt("Name this custom salary structure:");
      if (!name || !name.trim()) return;
      const list = getCustomStructures();
      list.unshift({
        id: `str_${Date.now()}`, name: name.trim(), updatedAt: Date.now(),
        earnings: JSON.parse(JSON.stringify(state.earnings)),
        deductions: JSON.parse(JSON.stringify(state.deductions)),
        employerContributions: JSON.parse(JSON.stringify(state.employerContributions)),
      });
      setCustomStructures(list);
      refreshSavedStructuresDropdown();
      toast(`Saved structure "${name.trim()}".`);
    });

    $("psSavedStructuresSelect")?.addEventListener("change", (e) => {
      const found = getCustomStructures().find((s) => s.id === e.target.value);
      e.target.value = "";
      if (found) applyStructureObject(found);
    });

    ["psCtcAnnual", "psCtcBasicPct", "psCtcHraPct", "psCtcEmpPfAnnual", "psCtcOtherEmpAnnual", "psCtcExtraAllowMo", "psCtcBonusAnnual", "psCtcBonusFreq", "psCtcEstDedMo"].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener(el.tagName === "SELECT" ? "change" : "input", renderCtcBreakdown);
    });

    $("psApplyCtcBtn")?.addEventListener("click", () => {
      const c = computeCtcBreakdown();
      pushUndo();
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: c.moBasic, mode: "fixed" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", amount: c.moHra, mode: "formula", formula: `Basic * ${c.hraPct}%`, description: `${c.hraPct}% of Basic` }, true),
        ...(c.extraAllowMo > 0 ? [normalizeComponent({ id: uid(), label: "Additional Allowances", amount: c.extraAllowMo, mode: "fixed" }, true)] : []),
        ...(c.moBonus > 0 ? [normalizeComponent({ id: uid(), label: "Performance Bonus", amount: c.moBonus, mode: "fixed", variable: true }, true)] : []),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: c.moSpecial, mode: "fixed" }, true),
      ];
      state.employerContributions = [
        ...(c.empPfMo > 0 ? [normalizeComponent({ id: uid(), label: "Employer PF Contribution", amount: c.empPfMo, mode: "fixed" }, false)] : []),
        ...(c.otherEmpMo > 0 ? [normalizeComponent({ id: uid(), label: "Other Employer Contributions", amount: c.otherEmpMo, mode: "fixed" }, false)] : []),
      ];
      renderAllIncomeLists(); renderPreview(); scheduleAutosave();
      toast("Applied CTC breakdown.");
    });

    $("psAddCustomFieldBtn")?.addEventListener("click", () => { pushUndo(); state.customFields.push({ id: uid(), label: "", value: "" }); renderCustomFieldsEditor(); });
    $("psAddEarningBtn")?.addEventListener("click", () => { pushUndo(); state.earnings.push(normalizeComponent({ id: uid(), label: "Other Allowance", amount: 0 }, true)); renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });
    $("psAddDeductionBtn")?.addEventListener("click", () => { pushUndo(); state.deductions.push(normalizeComponent({ id: uid(), label: "Other Deduction", amount: 0 }, false)); renderAllIncomeLists(); renderPreview(); scheduleAutosave(); });
    $("psAddEmployerContribBtn")?.addEventListener("click", () => { pushUndo(); state.employerContributions.push(normalizeComponent({ id: uid(), label: "Employer Contribution", amount: 0 }, false)); renderEmployerContributions(); renderPreview(); scheduleAutosave(); });

    // Formula Modal Wiring
    $("psOpenFormulaBtn")?.addEventListener("click", () => openFormulaModal(null, "earning"));
    $("psFormulaCloseTop")?.addEventListener("click", () => $("psFormulaDialog").close());
    $("psFormulaCancel")?.addEventListener("click", () => $("psFormulaDialog").close());
    $("psFmExpr")?.addEventListener("input", previewModalFormula);
    $("psFmLabel")?.addEventListener("input", previewModalFormula);
    document.querySelectorAll("[data-fm-ex]").forEach((b) => b.addEventListener("click", () => { $("psFmExpr").value = b.dataset.fmEx; previewModalFormula(); }));
    $("psFormulaSaveBtn")?.addEventListener("click", () => {
      const label = $("psFmLabel").value.trim(), expr = $("psFmExpr").value.trim();
      if (!label) { toast("Enter a component name.", "error"); return; }
      const check = previewModalFormula();
      if (!check.valid) { toast("Fix formula error first.", "error"); return; }
      pushUndo();
      const isNumOnly = /^\d*\.?\d+$/.test(expr), isEarning = $("psFmCategory").value === "earning";
      const fields = { label, description: $("psFmDesc").value.trim(), taxable: $("psFmTaxable").value === "taxable", variable: $("psFmVariable").checked, mode: isNumOnly ? "fixed" : "formula", formula: isNumOnly ? "" : expr, amount: check.value };
      if (editingFormulaComp) Object.assign(editingFormulaComp, fields);
      else (isEarning ? state.earnings : state.deductions).push(normalizeComponent({ id: uid(), ...fields }, isEarning));
      if ($("psFmSaveReusable").checked && !isNumOnly) { const list = loadSavedFormulas(); list.unshift({ label, formula: expr }); localStorage.setItem(FORMULAS_KEY, JSON.stringify(list.slice(0, 20))); }
      $("psFormulaDialog").close();
      renderAllIncomeLists(); renderPreview(); scheduleAutosave();
      toast(`Saved "${label}".`);
    });

    // Component Library Modal
    $("psOpenLibraryBtn")?.addEventListener("click", () => { renderComponentLibrary(); $("psLibraryDialog").showModal(); });
    $("psLibCloseTop")?.addEventListener("click", () => $("psLibraryDialog").close());
    $("psLibDoneBtn")?.addEventListener("click", () => $("psLibraryDialog").close());
    $("psLibSearch")?.addEventListener("input", renderComponentLibrary);
    $("psLibFilter")?.addEventListener("change", renderComponentLibrary);

    // Duplicate Previous Modal
    $("psDuplicatePrevBtn")?.addEventListener("click", () => openDuplicatePreviousModal(null));
    $("psDupCloseTop")?.addEventListener("click", () => $("psDuplicateDialog").close());
    $("psDupCancel")?.addEventListener("click", () => $("psDuplicateDialog").close());
    $("psDupSourceSelect")?.addEventListener("change", renderDupVariableReview);
    $("psDupApplyBtn")?.addEventListener("click", () => {
      const src = getHistory().find((h) => h.historyId === $("psDupSourceSelect").value);
      if (!src) return;
      const keepIds = new Set(Array.from($("psDupVariableList").querySelectorAll("input:checked")).map((cb) => Number(cb.dataset.keepVar)));
      pushUndo();
      const newMonth = $("psDupNewMonth").value, newYear = Number($("psDupNewYear").value) || new Date().getFullYear();
      const cloned = migrateState(JSON.parse(JSON.stringify(src)));
      cloned.payMonth = newMonth; cloned.payYear = newYear; cloned.finYear = computeFinancialYear(newMonth, newYear);
      cloned.paidDays = daysInCalendarMonth(newMonth, newYear); cloned.lopDays = 0; cloned.otHours = 0; cloned.payDate = todayISO();
      cloned.refNumber = `OS/PS/${newYear}/${String(MONTHS.indexOf(newMonth) + 1).padStart(2, "0")}/${String(getHistory().length + 1).padStart(3, "0")}`;
      cloned.earnings.forEach((e) => { if (e.variable && !keepIds.has(e.id)) e.amount = 0; });
      cloned.deductions.forEach((d) => { if (d.variable && !keepIds.has(d.id)) d.amount = 0; });
      state = cloned;
      $("psDuplicateDialog").close();
      syncFormFromState();
      scheduleAutosave();
      switchTab("create");
      toast(`Duplicated for ${newMonth} ${newYear}.`);
    });

    // Logo, Signature & Stamp Uploads
    $("psLogoInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      if (!ALLOWED_LOGO_RE.test(f.name || "")) { showAlert("Supported formats: PNG, JPG, JPEG, GIF, BMP, WebP."); return; }
      if (f.size > MAX_LOGO_BYTES) { showAlert("Logo must be under 1 MB."); return; }
      showAlert("");
      try { pushUndo(); state.logoDataUrl = await fileToPngDataUrl(f, false); syncFormFromState(); scheduleAutosave(); toast("Logo uploaded."); }
      catch (err) { showAlert(err.message); }
    });
    $("psRemoveLogoBtn")?.addEventListener("click", () => { pushUndo(); state.logoDataUrl = null; syncFormFromState(); scheduleAutosave(); });
    $("psUploadSigInput")?.addEventListener("change", async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { pushUndo(); state.sigDataUrl = await fileToPngDataUrl(f, true); syncFormFromState(); scheduleAutosave(); toast("Signature uploaded."); } catch (err) { toast(err.message, "error"); } });
    $("psClearSigBtn")?.addEventListener("click", () => { pushUndo(); state.sigDataUrl = null; syncFormFromState(); scheduleAutosave(); });
    $("psUploadStampInput")?.addEventListener("change", async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { pushUndo(); state.stampDataUrl = await fileToPngDataUrl(f, true); syncFormFromState(); scheduleAutosave(); toast("Stamp uploaded."); } catch (err) { toast(err.message, "error"); } });
    $("psClearStampBtn")?.addEventListener("click", () => { pushUndo(); state.stampDataUrl = null; syncFormFromState(); scheduleAutosave(); });

    // Toolbar Actions
    $("psSampleBtn")?.addEventListener("click", loadSampleData);
    $("psSaveDraftBtn")?.addEventListener("click", () => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); saveCurrentPayslipToHistory(true); toast("Draft saved locally."); } catch (_) { toast("Storage full.", "error"); } });
    $("psSaveHistoryBtn")?.addEventListener("click", () => saveCurrentPayslipToHistory(false));

    const doReset = async () => {
      const ok = await confirmAction("Reset Current Payslip?", "Clear the current payslip form? Saved employees and history remain untouched.");
      if (!ok) return;
      pushUndo();
      state = createDefaultState(true);
      try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
      ["psCtcAnnual", "psCtcBasicPct", "psCtcHraPct", "psCtcEmpPfAnnual", "psCtcOtherEmpAnnual", "psCtcExtraAllowMo", "psCtcBonusAnnual", "psCtcEstDedMo"].forEach((id) => { if ($(id)) $(id).value = ""; });
      showAlert("");
      syncFormFromState();
      toast("Payslip cleared.");
    };
    $("psResetBtn")?.addEventListener("click", doReset);
    $("psResetBottomBtn")?.addEventListener("click", doReset);

    $("psExportJsonBtn")?.addEventListener("click", () => { downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }), makePayslipFilenameFor(state, "json")); toast("Backup exported."); });
    $("psImportJsonInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed || !Array.isArray(parsed.earnings)) throw new Error("Invalid payslip JSON.");
        pushUndo(); state = migrateState(parsed); syncFormFromState(); scheduleAutosave();
        $("pwSettingsDialog")?.close(); switchTab("create"); toast("Payslip restored.");
      } catch (err) { toast(err.message || "Import failed.", "error"); }
    });

    $("psUndoBtn")?.addEventListener("click", doUndo);
    $("psRedoBtn")?.addEventListener("click", doRedo);
    document.addEventListener("keydown", (e) => {
      const a = document.activeElement;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); doRedo(); }
    });

    $("psPrintBtn")?.addEventListener("click", () => window.print());
    $("psExportCsvBtn")?.addEventListener("click", exportSalaryCsv);
    $("psExportExcelBtn")?.addEventListener("click", exportSalaryExcel);

    const doDownloadPdf = async (btn) => {
      if (!validateDays()) return;
      btn.disabled = true;
      try {
        const bytes = await generatePayslipPdfBytes();
        const fname = makePayslipFilenameFor(state, "pdf");
        downloadBlob(new Blob([bytes], { type: "application/pdf" }), fname);
        saveCurrentPayslipToHistory(true);
        toast(`Downloaded ${fname}`);
      } catch (err) { toast(err.message || "PDF export failed.", "error"); }
      finally { btn.disabled = false; }
    };
    $("psDownloadPdfBtn")?.addEventListener("click", (e) => doDownloadPdf(e.currentTarget));
    $("psGenerateBtn")?.addEventListener("click", (e) => doDownloadPdf(e.currentTarget));

    $("psSignInOpenSignBtn")?.addEventListener("click", async () => {
      if (!validateDays()) return;
      const btn = $("psSignInOpenSignBtn");
      btn.disabled = true;
      try {
        const bytes = await generatePayslipPdfBytes();
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        sessionStorage.setItem("opensign:generatedInvoicePdf", JSON.stringify({ fileName: makePayslipFilenameFor(state, "pdf"), base64: btoa(bin) }));
        window.location.href = "index.html?loadInvoice=1";
      } catch (_) { toast("Unable to open in Open Sign PDF editor.", "error"); btn.disabled = false; }
    });

    initSignatureModal();

    // Restore backward-compatible saved draft
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.earnings) && parsed.earnings.length) state = migrateState(parsed);
      }
    } catch (_) {}

    // Pick up signature from Signature Generator handoff if present
    try {
      const genSig = sessionStorage.getItem("opensign:generatedSignature");
      if (genSig && !state.sigDataUrl) {
        const parsed = JSON.parse(genSig);
        if (parsed?.dataUrl) state.sigDataUrl = parsed.dataUrl;
      }
    } catch (_) {}

    syncFormFromState();
    updateUndoBtns();
    renderOverview();
  }

  init();
})();

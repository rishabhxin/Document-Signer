(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------- Constants & Storage Keys (Preserving Existing DRAFT_KEY) ---------- */
  const DRAFT_KEY = "opensign:payslipDraftV1";
  const PROFILES_KEY = "opensign:payslipProfilesV1";
  const HISTORY_KEY = "opensign:payslipHistoryV1";
  const STRUCTURES_KEY = "opensign:payslipCustomStructuresV1";
  const FORMULAS_KEY = "opensign:payslipSavedFormulasV1";

  const CURRENCIES = {
    INR: { symbol: "₹", pdfSymbol: "Rs. ", name: "Rupees", sub: "Paise", indianNum: true },
    USD: { symbol: "$", pdfSymbol: "$", name: "Dollars", sub: "Cents", indianNum: false },
    EUR: { symbol: "€", pdfSymbol: "EUR ", name: "Euros", sub: "Cents", indianNum: false },
    GBP: { symbol: "£", pdfSymbol: "GBP ", name: "Pounds", sub: "Pence", indianNum: false },
    AED: { symbol: "AED ", pdfSymbol: "AED ", name: "Dirhams", sub: "Fils", indianNum: false },
    SGD: { symbol: "S$", pdfSymbol: "S$", name: "Singapore Dollars", sub: "Cents", indianNum: false },
  };

  const BRAND_SWATCHES = [
    { name: "Enterprise Blue", hex: "#056CB8" },
    { name: "Inkwell Navy", hex: "#0B132B" },
    { name: "Cobalt", hex: "#4C00FF" },
    { name: "Emerald", hex: "#089949" },
    { name: "Slate", hex: "#334155" },
    { name: "Crimson", hex: "#E42527" },
  ];

  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];

  const COMPONENT_LIBRARY = [
    // Earnings (14)
    { category: "earning", label: "Basic Salary", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Core fixed salary component" },
    { category: "earning", label: "House Rent Allowance", mode: "formula", formula: "Basic * 40%", amount: 0, taxable: true, variable: false, desc: "40%–50% of Basic Salary" },
    { category: "earning", label: "Dearness Allowance", mode: "formula", formula: "Basic * 10%", amount: 0, taxable: true, variable: false, desc: "Cost-of-living adjustment" },
    { category: "earning", label: "Special Allowance", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Fixed balancing allowance" },
    { category: "earning", label: "Conveyance Allowance", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Monthly commute allowance" },
    { category: "earning", label: "Medical Allowance", mode: "fixed", amount: 0, taxable: true, variable: false, desc: "Monthly medical allowance" },
    { category: "earning", label: "Internet Allowance", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "Work-from-home connectivity" },
    { category: "earning", label: "Food Allowance", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "Meal / food coupon allowance" },
    { category: "earning", label: "Overtime", mode: "formula", formula: "HourlyRate * OvertimeHours", amount: 0, taxable: true, variable: true, desc: "Calculated from overtime hours" },
    { category: "earning", label: "Incentives", mode: "fixed", amount: 0, taxable: true, variable: true, desc: "Sales or milestone incentive" },
    { category: "earning", label: "Performance Bonus", mode: "formula", formula: "Basic * 15%", amount: 0, taxable: true, variable: true, desc: "Variable performance bonus" },
    { category: "earning", label: "Arrears", mode: "fixed", amount: 0, taxable: true, variable: true, desc: "Back-dated salary adjustment" },
    { category: "earning", label: "Reimbursements", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Approved expense reimbursement" },
    { category: "earning", label: "Other Earnings", mode: "fixed", amount: 0, taxable: true, variable: true, desc: "Custom earning component" },
    // Deductions (9)
    { category: "deduction", label: "Employee Provident Fund", mode: "formula", formula: "Basic * 12%", amount: 0, taxable: false, variable: false, desc: "Configurable employee EPF" },
    { category: "deduction", label: "Employee State Insurance", mode: "formula", formula: "Gross * 0.75%", amount: 0, taxable: false, variable: false, desc: "Configurable ESI deduction" },
    { category: "deduction", label: "Professional Tax", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "State-applicable PT" },
    { category: "deduction", label: "TDS", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "Monthly income tax deducted at source" },
    { category: "deduction", label: "Labour Welfare Fund", mode: "fixed", amount: 0, taxable: false, variable: false, desc: "State LWF contribution" },
    { category: "deduction", label: "Salary Advance", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Advance recovery" },
    { category: "deduction", label: "Loan Recovery", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Employee loan EMI deduction" },
    { category: "deduction", label: "Leave Without Pay", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Manual LOP deduction" },
    { category: "deduction", label: "Other Deductions", mode: "fixed", amount: 0, taxable: false, variable: true, desc: "Custom deduction item" },
  ];

  const MAX_LOGO_BYTES = 1 * 1024 * 1024; // 1 MB
  const ALLOWED_LOGO_RE = /\.(png|jpe?g|gif|bmp|webp)$/i;

  let nextId = 50;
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

  function createDefaultState() {
    const now = new Date();
    const mName = MONTHS[now.getMonth()];
    const y = now.getFullYear();
    const calDays = daysInCalendarMonth(mName, y);

    return {
      payMonth: mName,
      payYear: y,
      currency: "INR",
      template: "classic", // classic | professional | modern | minimal | detailed
      accent: "#056CB8",
      logoPosition: "left",
      fontFamily: "Plus Jakarta Sans",
      headerSubtitle: "Payslip For the Month",
      watermarkText: "",
      refNumber: "",
      customPdfName: "",
      showEmpSummary: true,
      showEmployerContrib: true,
      showCompDesc: true,
      logoDataUrl: null,
      stampDataUrl: null,
      companyName: "",
      companyCountry: "",
      companyAddress: "",
      companyCity: "",
      empName: "",
      empId: "",
      empEmail: "",
      empPhone: "",
      joiningDate: "",
      exitDate: "",
      workDaysBasis: "calendar", // calendar | 30 | 26 | custom
      customWorkDays: calDays,
      paidDays: "",
      lopDays: "",
      lopPolicy: "manual", // manual | deduction | prorata
      otRate: "",
      otHours: "",
      payDate: "",
      customFields: [
        { id: 1, label: "Designation", value: "" },
        { id: 2, label: "Department", value: "" },
        { id: 3, label: "PAN", value: "" },
        { id: 4, label: "UAN", value: "" },
        { id: 5, label: "Bank Account No.", value: "" },
      ],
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
      signatoryName: "",
      signatoryRole: "",
      sigDataUrl: null,
      customNotes: "",
      footerNote: "",
    };
  }

  let state = createDefaultState();
  let lastPayroll = null;
  let undoStack = [];
  let redoStack = [];
  let autosaveTimer = null;

  /* ---------- Toast, Caution Banner & Confirm Modal ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  function showAlert(msg) {
    const el = $("psAlert");
    const txt = $("psAlertMsg");
    if (!el || !txt) return;
    if (!msg) {
      el.hidden = true;
      txt.textContent = "";
      return;
    }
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
    toast("Undid last change.");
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
          st.innerHTML = `<span class="ps-autosave-dot" aria-hidden="true"></span><span>Autosaved locally at ${t}</span>`;
        }
      } catch (_) {}
    }, 550);
  }

  function migrateState(raw) {
    const def = createDefaultState();
    const merged = { ...def, ...(raw || {}) };
    merged.earnings = (Array.isArray(raw?.earnings) && raw.earnings.length ? raw.earnings : def.earnings).map((r) => normalizeComponent(r, true));
    merged.deductions = (Array.isArray(raw?.deductions) ? raw.deductions : def.deductions).map((r) => normalizeComponent(r, false));
    merged.employerContributions = (Array.isArray(raw?.employerContributions) ? raw.employerContributions : def.employerContributions).map((r) => normalizeComponent(r, false));
    if (!Array.isArray(merged.customFields)) merged.customFields = def.customFields;
    return merged;
  }

  /* ---------- Decimal-Safe Currency & Words Formatting ---------- */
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
      if (intPart.length <= 3) grouped = intPart;
      else grouped = `${intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${intPart.slice(-3)}`;
    } else {
      grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    }

    const sym = forPdf ? cur.pdfSymbol : cur.symbol;
    return `${n < 0 ? "-" : ""}${sym}${grouped}.${decPart}`;
  }

  const ONES = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

  function twoDigitsToWords(n) {
    if (n < 20) return ONES[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
  }

  function threeDigitsToWords(n) {
    const h = Math.floor(n / 100);
    const rem = n % 100;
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
    if (frac > 0) return `${prefix}${words} and ${twoDigitsToWords(frac)} ${cur.sub} Only`;
    return `${prefix}${words} Only`;
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  /* =========================================================
     SAFE ARITHMETIC FORMULA PARSER (RECURSIVE-DESCENT SANDBOX)
     Supports: numbers, %, +, -, *, /, (), component aliases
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
      if ("+-*/()%".includes(ch)) {
        tokens.push({ type: "op", value: ch });
        i++;
        continue;
      }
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
      throw new Error(`Unsupported character "${ch}" in formula`);
    }
    return tokens;
  }

  function extractFormulaReferences(expr) {
    try {
      return tokenizeFormula(expr)
        .filter((t) => t.type === "id")
        .map((t) => normalizeKey(t.value));
    } catch (_) {
      return [];
    }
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
        } else {
          left = left * right;
        }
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
      while (peek() && peek().type === "op" && peek().value === "%") {
        consume();
        val = val / 100;
      }
      return val;
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error("Unexpected end of formula");
      if (t.type === "num") {
        consume();
        return t.value;
      }
      if (t.type === "id") {
        consume();
        return resolveVar(normalizeKey(t.value), t.value);
      }
      if (t.type === "op" && t.value === "(") {
        consume();
        const inner = parseExpr();
        if (!peek() || peek().value !== ")") throw new Error("Missing closing parenthesis ')'");
        consume();
        return inner;
      }
      throw new Error(`Unexpected token "${t.value}"`);
    }

    const result = parseExpr();
    if (pos < tokens.length) throw new Error(`Unexpected token "${tokens[pos].value}"`);
    if (!Number.isFinite(result)) throw new Error("Formula resulted in an invalid number");
    return result;
  }

  /* =========================================================
     CENTRALIZED DECIMAL-SAFE SALARY CALCULATION ENGINE
     ========================================================= */
  function getWorkingDaysForMonth() {
    const cal = daysInCalendarMonth(state.payMonth, state.payYear);
    if (state.workDaysBasis === "30") return 30;
    if (state.workDaysBasis === "26") return 26;
    if (state.workDaysBasis === "custom") return Math.max(1, Math.min(31, Number(state.customWorkDays) || cal));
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

  function calculatePayroll() {
    const workingDays = getWorkingDaysForMonth();
    const paidDays = Math.max(0, Number(state.paidDays) || 0);
    const lopDays = Math.max(0, Number(state.lopDays) || 0);
    const otRate = Math.max(0, Number(state.otRate) || 0);
    const otHours = Math.max(0, Number(state.otHours) || 0);

    const allComps = [
      ...state.earnings.map((c) => ({ comp: c, kind: "earning" })),
      ...state.deductions.map((c) => ({ comp: c, kind: "deduction" })),
    ];

    // Map aliases -> component wrapper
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
      workingdays: workingDays,
      paiddays: paidDays,
      lopdays: lopDays,
      hourlyrate: otRate,
      overtimehours: otHours,
      otrate: otRate,
      othours: otHours,
    };

    const evalComponent = (entry) => {
      const c = entry.comp;
      if (computedCents.has(c.id)) return fromCents(computedCents.get(c.id));
      if (visiting.has(c.id)) {
        formulaErrors.set(c.id, "Circular dependency detected in formula");
        return 0;
      }

      visiting.add(c.id);
      let val = Math.max(0, Number(c.amount) || 0);

      // Auto-EPF override if enabled and this is the EPF deduction row
      const isAutoEpfRow = entry.kind === "deduction" && state.autoEpf && /\b(epf|provident\s+fund|pf)\b/i.test(c.label || "");
      if (isAutoEpfRow) {
        const basicNode = aliasToNode.get("basic");
        const basicAmt = basicNode ? evalComponent(basicNode) : 0;
        const wageBase = state.epfCap ? Math.min(15000, basicAmt) : basicAmt;
        const rate = Math.max(0, Number(state.epfRate) || 0);
        val = (wageBase * rate) / 100;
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
      if (Object.prototype.hasOwnProperty.call(builtinVars, normKey)) {
        return builtinVars[normKey];
      }
      if (normKey === "gross" || normKey === "grossearnings" || normKey === "basegross") {
        // Compute sum of non-self earnings safely
        let gSum = 0;
        for (const e of state.earnings) {
          if (e.id === callerId || visiting.has(e.id)) continue;
          gSum += evalComponent(nodeById.get(e.id));
        }
        return gSum;
      }
      const target = aliasToNode.get(normKey);
      if (!target) {
        throw new Error(`Unknown reference "${rawName}"`);
      }
      if (target.comp.id === callerId || visiting.has(target.comp.id)) {
        throw new Error(`Circular dependency referencing "${rawName}"`);
      }
      return evalComponent(target);
    }

    // Evaluate all earnings & deductions
    const earningsOut = state.earnings.map((c) => {
      const baseVal = evalComponent(nodeById.get(c.id));
      let effectiveVal = baseVal;
      let prorated = false;

      // Pro-Rata policy applies only to fixed non-variable earnings when paidDays < workingDays
      if (state.lopPolicy === "prorata" && !c.variable && workingDays > 0 && paidDays < workingDays) {
        effectiveVal = fromCents(toCents((baseVal * paidDays) / workingDays));
        prorated = true;
      }

      // Sync computed value back onto dynamic/auto rows so legacy exports stay consistent
      if (c.mode !== "fixed") c.amount = baseVal;
      return {
        comp: c,
        baseAmount: baseVal,
        amount: effectiveVal,
        cents: toCents(effectiveVal),
        prorated,
        error: formulaErrors.get(c.id) || "",
      };
    });

    const grossCents = earningsOut.reduce((acc, r) => acc + r.cents, 0);

    const deductionsOut = state.deductions.map((c) => {
      const val = evalComponent(nodeById.get(c.id));
      if (c.mode !== "fixed" || (state.autoEpf && /\b(epf|provident\s+fund|pf)\b/i.test(c.label || ""))) {
        c.amount = val;
      }
      return {
        comp: c,
        amount: val,
        cents: toCents(val),
        error: formulaErrors.get(c.id) || "",
      };
    });

    // Auto LOP Deduction Policy — strictly prevent double-counting if manual LOP deduction > 0 exists!
    const hasManualLopRow = deductionsOut.some(
      (d) => /\b(lop|loss\s+of\s+pay|leave\s+without\s+pay)\b/i.test(d.comp.label || "") && d.cents > 0
    );
    let autoLopCents = 0;
    let lopSkippedDuplicate = false;
    if (state.lopPolicy === "deduction" && lopDays > 0 && workingDays > 0) {
      if (hasManualLopRow) {
        lopSkippedDuplicate = true;
      } else {
        autoLopCents = toCents((fromCents(grossCents) / workingDays) * lopDays);
      }
    }

    const totalEmployeeDedCents = deductionsOut.reduce((acc, r) => acc + r.cents, 0) + autoLopCents;
    const netPayCents = grossCents - totalEmployeeDedCents;

    const employerContribOut = state.employerContributions.map((c) => ({
      comp: c,
      amount: Math.max(0, Number(c.amount) || 0),
      cents: toCents(Math.max(0, Number(c.amount) || 0)),
    }));
    const totalEmployerContribCents = employerContribOut.reduce((acc, r) => acc + r.cents, 0);

    return {
      workingDays,
      paidDays,
      lopDays,
      earnings: earningsOut,
      deductions: deductionsOut,
      autoLopAmount: fromCents(autoLopCents),
      autoLopCents,
      lopSkippedDuplicate,
      employerContributions: employerContribOut,
      totalEmployerContrib: fromCents(totalEmployerContribCents),
      gross: fromCents(grossCents),
      totalDeductions: fromCents(totalEmployeeDedCents),
      netPay: fromCents(netPayCents),
      formulaErrors,
    };
  }

  function validateDays() {
    const workingDays = getWorkingDaysForMonth();
    const paid = Math.max(0, Number(state.paidDays) || 0);
    const lop = Math.max(0, Number(state.lopDays) || 0);
    const sum = paid + lop;
    const badge = $("psDaysCheckBadge");
    if (badge) {
      badge.textContent = `Paid + LOP: ${sum} / ${workingDays} days`;
      badge.style.color = sum > Math.max(31, workingDays) ? "#b42318" : "var(--muted)";
    }
    if (sum > 31) {
      showAlert("Loss of Pay Days + Paid Days should be less than or equal to 31 days.");
      return false;
    }
    if (state.payYear && (state.payYear < 2000 || state.payYear > 2100)) {
      showAlert("Please enter a valid payslip year between 2000 and 2100.");
      return false;
    }
    showAlert("");
    return true;
  }

  /* =========================================================
     SALARY STRUCTURE PRESETS & CTC CALCULATOR
     ========================================================= */
  function applySalaryPreset(presetKey) {
    pushUndo();
    state.activePreset = presetKey;
    document.querySelectorAll(".ps-preset-btn").forEach((b) => b.classList.toggle("active", b.dataset.preset === presetKey));

    const existingBasic = state.earnings.find((e) => /\bbasic\b/i.test(e.label || ""));
    const keepBasic = existingBasic ? Math.max(0, Number(existingBasic.amount) || 0) : 0;

    if (presetKey === "basic_hra_special") {
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed", description: "" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0, description: "40% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: 0, mode: "fixed", description: "" }, true),
      ];
    } else if (presetKey === "basic_hra_da_special") {
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed", description: "" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0, description: "40% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Dearness Allowance (DA)", mode: "formula", formula: "Basic * 10%", amount: 0, description: "10% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: 0, mode: "fixed", description: "" }, true),
      ];
    } else if (presetKey === "standard_indian_5") {
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed", description: "" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", mode: "formula", formula: "Basic * 40%", amount: 0, description: "40% of Basic" }, true),
        normalizeComponent({ id: uid(), label: "Conveyance Allowance", amount: 0, mode: "fixed", description: "" }, true),
        normalizeComponent({ id: uid(), label: "Medical Allowance", amount: 0, mode: "fixed", description: "" }, true),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: 0, mode: "fixed", description: "" }, true),
      ];
    } else if (presetKey === "custom") {
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: keepBasic, mode: "fixed", description: "" }, true),
      ];
    }

    renderAllIncomeLists();
    renderPreview();
    scheduleAutosave();
    toast("Salary structure preset applied.");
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
      annualCtc,
      annEmployerContrib,
      moEmployerContrib,
      nonMonthlyBonusAnn,
      annGross,
      moGross,
      moBasic,
      moHra,
      extraAllowMo,
      moBonus,
      moSpecial,
      estDedMo,
      estNetMo,
      empPfMo: fromCents(toCents(empPfAnn / 12)),
      otherEmpMo: fromCents(toCents(otherEmpAnn / 12)),
      hraPct,
    };
  }

  function renderCtcBreakdown() {
    const box = $("psCtcBreakdownBox");
    if (!box) return;
    const c = computeCtcBreakdown();
    const cur = state.currency;
    box.innerHTML = `
      <div class="ps-ctc-row"><span>Annual CTC</span><strong>${fmtMoney(c.annualCtc, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Annual Employer Contributions</span><strong>${fmtMoney(c.annEmployerContrib, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Annual Gross Salary</span><strong>${fmtMoney(c.annGross, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Monthly Employer Contributions</span><strong>${fmtMoney(c.moEmployerContrib, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Monthly Gross Salary</span><strong>${fmtMoney(c.moGross, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Monthly Basic + HRA</span><strong>${fmtMoney(c.moBasic + c.moHra, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Special + Extra Allowances</span><strong>${fmtMoney(c.moSpecial + c.extraAllowMo + c.moBonus, cur)}</strong></div>
      <div class="ps-ctc-row"><span>Est. Monthly Deductions</span><strong>${fmtMoney(c.estDedMo, cur)}</strong></div>
      <div class="ps-ctc-row" style="grid-column:1/-1;border-bottom:0;padding-top:4px"><span style="font-weight:700;color:var(--ink)">Estimated Monthly Take-Home (Net Salary)</span><strong style="color:var(--accent);font-size:14.5px">${fmtMoney(c.estNetMo, cur)}</strong></div>
    `;
  }

  /* =========================================================
     DYNAMIC EDITOR RENDERING (DRAG-AND-DROP, DUPLICATE, FORMULAS)
     ========================================================= */
  function renderCustomFieldsEditor() {
    const list = $("psCustomFieldsList");
    if (!list) return;
    list.innerHTML = "";

    state.customFields.forEach((cf, idx) => {
      const row = document.createElement("div");
      row.className = "ps-custom-row";
      row.innerHTML = `
        <input type="text" class="ig-input" data-cf="label" value="${esc(cf.label)}" placeholder="Field Name (e.g. PAN)" aria-label="Custom field label" />
        <input type="text" class="ig-input" data-cf="value" value="${esc(cf.value)}" placeholder="Value" aria-label="Custom field value" />
        <button type="button" class="ig-icon-mini del" title="Remove field" aria-label="Remove custom field">&times;</button>
      `;

      row.querySelector('[data-cf="label"]').addEventListener("input", (e) => { cf.label = e.target.value; renderPreview(); scheduleAutosave(); });
      row.querySelector('[data-cf="value"]').addEventListener("input", (e) => { cf.value = e.target.value; renderPreview(); scheduleAutosave(); });
      row.querySelector(".del").addEventListener("click", () => {
        pushUndo();
        state.customFields.splice(idx, 1);
        renderCustomFieldsEditor();
        renderPreview();
        scheduleAutosave();
      });

      list.appendChild(row);
    });
  }

  let dragMeta = null;

  function renderIncomeColumn(containerId, arr, isEarning) {
    const list = $(containerId);
    if (!list) return;
    list.innerHTML = "";

    const payroll = lastPayroll || calculatePayroll();
    const evalMap = new Map(
      (isEarning ? payroll.earnings : payroll.deductions).map((r) => [r.comp.id, r])
    );

    arr.forEach((rowObj, idx) => {
      const ev = evalMap.get(rowObj.id);
      const isAutoLockedEpf = !isEarning && state.autoEpf && /\b(epf|provident\s+fund|pf)\b/i.test(rowObj.label || "");

      const card = document.createElement("div");
      card.className = `ps-comp-card${rowObj.visible ? "" : " is-hidden-comp"}`;
      card.draggable = true;

      const amtVal = rowObj.mode === "fixed" && !isAutoLockedEpf ? rowObj.amount : ev ? ev.amount : rowObj.amount;
      const formulaHint = isAutoLockedEpf
        ? `Auto EPF (${state.epfRate}%${state.epfCap ? " capped at ₹15k" : ""})`
        : rowObj.mode === "formula"
          ? `Formula: ${rowObj.formula}`
          : rowObj.mode === "percent"
            ? `${rowObj.percentVal}% of ${rowObj.percentBase}`
            : rowObj.description || "";

      card.innerHTML = `
        <div class="ps-comp-row">
          <span class="ps-drag-handle" title="Drag to reorder" aria-hidden="true">⋮⋮</span>
          <input type="text" class="ig-input" data-k="label" value="${esc(rowObj.label)}" placeholder="${isEarning ? "Earning name" : "Deduction name"}" aria-label="Component label" />
          <select class="ig-select" data-k="mode" style="padding:7px 6px;font-size:12px" ${isAutoLockedEpf ? "disabled" : ""} aria-label="Calculation mode">
            <option value="fixed"${rowObj.mode === "fixed" ? " selected" : ""}>Fixed</option>
            <option value="percent"${rowObj.mode === "percent" ? " selected" : ""}>% Based</option>
            <option value="formula"${rowObj.mode === "formula" ? " selected" : ""}>Formula</option>
          </select>
          <input type="number" class="ig-input" data-k="amount" value="${Number(amtVal || 0) > 0 ? Number(amtVal).toFixed(2).replace(/\.00$/, "") : ""}" placeholder="0" min="0" step="any" ${isAutoLockedEpf || rowObj.mode !== "fixed" ? "readonly" : ""} aria-label="Component amount" />
          <div class="ps-comp-actions">
            <button type="button" class="ig-icon-mini" data-act="formula" title="Edit formula / details">f(x)</button>
            <button type="button" class="ig-icon-mini" data-act="vis" title="${rowObj.visible ? "Hide on payslip" : "Show on payslip"}">${rowObj.visible ? "👁" : "⊘"}</button>
            <button type="button" class="ig-icon-mini" data-act="dup" title="Duplicate component">⧉</button>
            <button type="button" class="ig-icon-mini del" data-act="del" title="Delete component" ${arr.length <= 1 && isEarning ? "disabled" : ""}>&times;</button>
          </div>
        </div>

        <div class="ps-comp-meta">
          <div class="ps-comp-badges">
            ${formulaHint ? `<span class="ps-tag-chip is-formula">${esc(formulaHint)}</span>` : ""}
            <span class="ps-tag-chip">${rowObj.taxable ? "Taxable" : "Exempt"}</span>
            ${rowObj.variable ? `<span class="ps-tag-chip is-var">Variable</span>` : ""}
            ${ev?.error ? `<span class="ps-tag-chip is-err">${esc(ev.error)}</span>` : ""}
          </div>
          <div style="display:inline-flex;gap:4px">
            <button type="button" class="ig-icon-mini" style="width:22px;height:22px;font-size:11px" data-act="up" ${idx === 0 ? "disabled" : ""} title="Move up">↑</button>
            <button type="button" class="ig-icon-mini" style="width:22px;height:22px;font-size:11px" data-act="down" ${idx === arr.length - 1 ? "disabled" : ""} title="Move down">↓</button>
          </div>
        </div>
      `;

      // Drag and drop reordering
      card.addEventListener("dragstart", () => {
        dragMeta = { isEarning, idx };
        card.classList.add("is-dragging");
      });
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

      card.querySelector('[data-k="label"]').addEventListener("input", (e) => {
        rowObj.label = e.target.value;
        renderPreview();
        scheduleAutosave();
      });

      card.querySelector('[data-k="mode"]').addEventListener("change", (e) => {
        pushUndo();
        rowObj.mode = e.target.value;
        if (rowObj.mode === "percent" && !rowObj.percentVal) {
          rowObj.percentVal = 10;
          rowObj.percentBase = "Basic";
        }
        if (rowObj.mode === "formula") {
          openFormulaModal(rowObj, isEarning ? "earning" : "deduction");
          return;
        }
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });

      card.querySelector('[data-k="amount"]').addEventListener("input", (e) => {
        const val = parseFloat(e.target.value);
        rowObj.amount = Number.isFinite(val) && val >= 0 ? val : 0;
        renderPreview();
        // Refresh dependent formula/percentage readouts without losing focus on current input
        refreshDependentInputs(rowObj.id);
        scheduleAutosave();
      });

      card.querySelector('[data-act="formula"]').addEventListener("click", () => {
        openFormulaModal(rowObj, isEarning ? "earning" : "deduction");
      });
      card.querySelector('[data-act="vis"]').addEventListener("click", () => {
        pushUndo();
        rowObj.visible = !rowObj.visible;
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });
      card.querySelector('[data-act="dup"]').addEventListener("click", () => {
        pushUndo();
        const copy = normalizeComponent({ ...rowObj, id: uid(), label: `${rowObj.label} (Copy)` }, isEarning);
        arr.splice(idx + 1, 0, copy);
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });
      card.querySelector('[data-act="del"]').addEventListener("click", () => {
        if (isEarning && arr.length <= 1) return;
        pushUndo();
        arr.splice(idx, 1);
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });
      card.querySelector('[data-act="up"]').addEventListener("click", () => {
        if (idx === 0) return;
        pushUndo();
        [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });
      card.querySelector('[data-act="down"]').addEventListener("click", () => {
        if (idx >= arr.length - 1) return;
        pushUndo();
        [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
      });

      list.appendChild(card);
    });
  }

  function refreshDependentInputs(excludeId) {
    const p = lastPayroll || calculatePayroll();
    const syncList = (containerId, evalArr) => {
      const cards = $(containerId)?.querySelectorAll(".ps-comp-card");
      if (!cards) return;
      evalArr.forEach((ev, idx) => {
        if (ev.comp.id === excludeId) return;
        const inp = cards[idx]?.querySelector('[data-k="amount"]');
        if (inp && inp.readOnly) {
          inp.value = Number(ev.amount || 0) > 0 ? Number(ev.amount).toFixed(2).replace(/\.00$/, "") : "";
        }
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
        <input type="text" class="ig-input" data-ec="label" value="${esc(c.label)}" placeholder="Employer Contribution Name" />
        <input type="number" class="ig-input" data-ec="amount" value="${c.amount}" min="0" step="any" placeholder="Amount" />
        <button type="button" class="ig-icon-mini del" title="Remove">&times;</button>
      `;
      row.querySelector('[data-ec="label"]').addEventListener("input", (e) => { c.label = e.target.value; renderPreview(); scheduleAutosave(); });
      row.querySelector('[data-ec="amount"]').addEventListener("input", (e) => { c.amount = Math.max(0, parseFloat(e.target.value) || 0); renderPreview(); scheduleAutosave(); });
      row.querySelector(".del").addEventListener("click", () => {
        pushUndo();
        state.employerContributions.splice(idx, 1);
        renderEmployerContributions();
        renderPreview();
        scheduleAutosave();
      });
      list.appendChild(row);
    });
  }

  function renderAllIncomeLists() {
    lastPayroll = calculatePayroll();
    renderIncomeColumn("psEarningsList", state.earnings, true);
    renderIncomeColumn("psDeductionsList", state.deductions, false);
    renderEmployerContributions();
  }

  /* =========================================================
     UPDATE TOTALS, BREAKDOWN & LIVE A4 PREVIEW (5 TEMPLATES)
     ========================================================= */
  function updateEditorTotals(p) {
    const cur = state.currency;
    if ($("psGrossEarningsVal")) $("psGrossEarningsVal").textContent = fmtMoney(p.gross, cur);
    if ($("psTotalDeductionsVal")) $("psTotalDeductionsVal").textContent = fmtMoney(p.totalDeductions, cur);
    if ($("psNetPayEditorVal")) $("psNetPayEditorVal").textContent = fmtMoney(p.netPay, cur);
    if ($("psWordsEditorVal")) $("psWordsEditorVal").textContent = amountInWords(p.netPay, cur);
    if ($("psPreviewNetStrip")) $("psPreviewNetStrip").textContent = `Net Pay: ${fmtMoney(p.netPay, cur)}`;
    if ($("psEmpContribTotalTag")) $("psEmpContribTotalTag").textContent = fmtMoney(p.totalEmployerContrib, cur);

    // Compact summary strip
    if ($("psSumEarn")) $("psSumEarn").textContent = fmtMoney(p.gross, cur);
    if ($("psSumDed")) $("psSumDed").textContent = fmtMoney(p.totalDeductions, cur);
    if ($("psSumGross")) $("psSumGross").textContent = fmtMoney(p.gross, cur);
    if ($("psSumNet")) $("psSumNet").textContent = fmtMoney(p.netPay, cur);
    if ($("psSumPaid")) $("psSumPaid").textContent = state.paidDays === "" ? "—" : String(p.paidDays);
    if ($("psSumLop")) $("psSumLop").textContent = state.lopDays === "" ? "0" : String(p.lopDays);

    // Structure summary bar
    const fmCount = [...state.earnings, ...state.deductions].filter((c) => c.mode !== "fixed").length;
    if ($("psStructSummary")) {
      $("psStructSummary").innerHTML = `<span>Structure: <strong>${state.earnings.length} Earnings · ${state.deductions.length} Deductions</strong></span><span>Formula / % Rows: <strong>${fmCount}</strong> · Employer Contrib: <strong>${fmtMoney(p.totalEmployerContrib, cur)}</strong></span>`;
    }

    // Full Calculation Breakdown Panel
    const bd = $("psCalcBreakdownBody");
    if (bd) {
      const lines = [
        `<div class="ps-ctc-row"><span>Working Days Basis (${state.workDaysBasis})</span><strong>${p.workingDays} days (Paid: ${p.paidDays}, LOP: ${p.lopDays})</strong></div>`,
        ...p.earnings.map((e) => `<div class="ps-ctc-row"><span>+ ${esc(e.comp.label)}${e.comp.mode === "formula" ? ` (${esc(e.comp.formula)})` : e.prorated ? ` (Pro-rated)` : ""}</span><strong>${fmtMoney(e.amount, cur)}</strong></div>`),
        `<div class="ps-ctc-row"><span><strong>Gross Earnings</strong></span><strong>${fmtMoney(p.gross, cur)}</strong></div>`,
        ...p.deductions.map((d) => `<div class="ps-ctc-row"><span>− ${esc(d.comp.label)}${d.comp.mode === "formula" ? ` (${esc(d.comp.formula)})` : ""}</span><strong>${fmtMoney(d.amount, cur)}</strong></div>`),
        ...(p.autoLopCents > 0 ? [`<div class="ps-ctc-row"><span>− Auto LOP Deduction (${fmtMoney(p.gross, cur)} ÷ ${p.workingDays} × ${p.lopDays})</span><strong>${fmtMoney(p.autoLopAmount, cur)}</strong></div>`] : []),
        ...(p.lopSkippedDuplicate ? [`<div class="ps-notice">Auto LOP deduction skipped because a manual Leave Without Pay / LOP deduction row is already entered (prevented double-counting).</div>`] : []),
        `<div class="ps-ctc-row"><span><strong>Total Employee Deductions</strong></span><strong>${fmtMoney(p.totalDeductions, cur)}</strong></div>`,
        `<div class="ps-ctc-row"><span><strong>Net Take-Home Salary</strong></span><strong style="color:var(--accent)">${fmtMoney(p.netPay, cur)}</strong></div>`,
        `<div class="ps-ctc-row"><span>Employer Contributions (Informational — not deducted from Net)</span><strong>${fmtMoney(p.totalEmployerContrib, cur)}</strong></div>`,
      ];
      bd.innerHTML = lines.join("");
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
    paper.style.setProperty("--ps-font", `'${state.fontFamily || "Plus Jakarta Sans"}', system-ui, sans-serif`);

    const companyAddr = [state.companyAddress.trim(), state.companyCity.trim(), state.companyCountry.trim()]
      .filter(Boolean)
      .join(", ");

    const empRows = [
      { label: "Employee Name", value: state.empName.trim() || "Employee Name" },
      { label: "Employee ID", value: state.empId.trim() || "—" },
      { label: "Pay Period", value: payPeriodStr },
      { label: "Pay Date", value: fmtDisplayDate(state.payDate) },
      ...(state.joiningDate ? [{ label: "Date of Joining", value: fmtDisplayDate(state.joiningDate) }] : []),
      ...(state.exitDate ? [{ label: "Exit Date", value: fmtDisplayDate(state.exitDate) }] : []),
      ...state.customFields
        .filter((cf) => cf.label.trim() && cf.value.trim())
        .map((cf) => ({ label: cf.label.trim(), value: cf.value.trim() })),
    ];

    const visEarn = p.earnings.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    const visDed = p.deductions.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    if (p.autoLopCents > 0) {
      visDed.push({ comp: { label: `Loss of Pay (${p.lopDays} days)`, description: "Auto LOP deduction" }, amount: p.autoLopAmount });
    }
    const maxRows = Math.max(visEarn.length, visDed.length, 1);

    let tableBodyHtml = "";
    for (let i = 0; i < maxRows; i++) {
      const e = visEarn[i];
      const d = visDed[i];
      tableBodyHtml += `
        <tr>
          <td>${e ? `${esc(e.comp.label || "Earning")}${state.showCompDesc && e.comp.description ? `<span class="ps-comp-desc-sub">${esc(e.comp.description)}</span>` : ""}` : ""}</td>
          <td class="num mid-div">${e ? fmtMoney(e.amount, cur) : ""}</td>
          <td>${d ? `${esc(d.comp.label || "Deduction")}${state.showCompDesc && d.comp.description ? `<span class="ps-comp-desc-sub">${esc(d.comp.description)}</span>` : ""}` : ""}</td>
          <td class="num">${d ? fmtMoney(d.amount, cur) : ""}</td>
        </tr>
      `;
    }

    const wordsStr = amountInWords(p.netPay, cur);
    const logoCls = state.logoPosition === "center" ? "logo-center" : state.logoPosition === "right" ? "logo-right" : "";
    const showEmpContribBox = (state.template === "detailed" || state.showEmployerContrib) && p.totalEmployerContrib > 0;

    paper.innerHTML = `
      ${state.watermarkText.trim() ? `<div class="ps-watermark-layer" aria-hidden="true"><span>${esc(state.watermarkText.trim())}</span></div>` : ""}

      <header class="ps-paper-head ${logoCls}">
        <div class="ps-brand-col">
          ${state.logoDataUrl ? `<img class="ps-paper-logo" src="${state.logoDataUrl}" alt="Company Logo" />` : ""}
          <div>
            <h2 class="ps-co-name">${esc(state.companyName.trim() || "Your Company Name")}</h2>
            ${companyAddr ? `<div class="ps-head-muted">${esc(companyAddr)}</div>` : ""}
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
              <div class="ps-net-hero-lbl">Employee Net Pay</div>
            </div>
            <div class="ps-days-split">
              <div><span>Paid Days</span><strong>${p.paidDays} / ${p.workingDays}</strong></div>
              <div><span>LOP Days</span><strong>${p.lopDays}</strong></div>
            </div>
          </div>
        </div>` : ""}

        <div class="ps-pay-table-wrap">
          <table class="ps-pay-table">
            <thead>
              <tr>
                <th>Earnings</th>
                <th class="num mid-div">Amount</th>
                <th>Deductions</th>
                <th class="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${tableBodyHtml}
              <tr class="ps-tot-row">
                <td>Gross Earnings</td>
                <td class="num mid-div">${fmtMoney(p.gross, cur)}</td>
                <td>Total Deductions</td>
                <td class="num">${fmtMoney(p.totalDeductions, cur)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        ${showEmpContribBox ? `
        <div class="ps-employer-strip">
          <span><strong>Employer Contributions (Not deducted from Net Pay):</strong> ${p.employerContributions.filter((x) => x.amount > 0).map((x) => `${esc(x.comp.label)}: ${fmtMoney(x.amount, cur)}`).join(" · ")}</span>
          <strong>Total: ${fmtMoney(p.totalEmployerContrib, cur)}</strong>
        </div>` : ""}

        <div class="ps-net-banner">
          <div class="ps-net-banner-left">
            <strong>TOTAL NET PAYABLE</strong>
            <span>Gross Earnings − Employee Deductions</span>
          </div>
          <div class="ps-net-banner-val">${fmtMoney(p.netPay, cur)}</div>
        </div>

        <div class="ps-words-line">
          <strong>Amount In Words:</strong> ${esc(wordsStr)}
        </div>

        ${state.customNotes.trim() ? `<div style="font-size:10.5px;color:#334155;padding:6px 10px;border-left:2.5px solid var(--ps-accent);background:#f8fafc">${esc(state.customNotes.trim())}</div>` : ""}

        <div class="ps-paper-foot">
          <p class="ps-system-note">${esc(state.footerNote.trim())}</p>
          ${
            state.sigDataUrl || state.stampDataUrl || state.signatoryName.trim()
              ? `<div class="ps-sig-stamp-wrap">
                  ${state.stampDataUrl ? `<img class="ps-stamp-preview" src="${state.stampDataUrl}" alt="Company stamp" />` : ""}
                  <div class="inv-sig-block">
                    ${state.sigDataUrl ? `<img src="${state.sigDataUrl}" alt="Authorized signature" />` : `<div style="height:26px"></div>`}
                    <div class="inv-sig-line"></div>
                    ${state.signatoryName.trim() ? `<span class="inv-sig-name">${esc(state.signatoryName.trim())}</span>` : ""}
                    <span class="inv-sig-role">${esc(state.signatoryRole.trim() || "Authorized Signatory")}</span>
                  </div>
                </div>`
              : ""
          }
        </div>
      </div>
    `;
  }

  /* =========================================================
     VECTOR A4 PDF EXPORT (pdf-lib) + EXCEL (.xlsx) + CSV
     ========================================================= */
  function hexToRgbTuple(hex) {
    const clean = (hex || "#056CB8").replace("#", "");
    const n = parseInt(clean.length === 6 ? clean : "056CB8", 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }

  function sanitizePdfText(str) {
    return String(str || "")
      .replace(/₹/g, "Rs. ")
      .replace(/€|£/g, "")
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2022|\u00B7/g, "|")
      .replace(/\u2212/g, "-")
      .replace(/[^\x20-\x7E\n]/g, " ");
  }

  function wrapPdfLines(text, font, size, maxWidth) {
    const words = sanitizePdfText(text).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    const lines = [];
    let cur = "";
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  async function generatePayslipPdfBytes() {
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const p = calculatePayroll();
    const cur = state.currency;
    const payPeriodStr = `${state.payMonth} ${state.payYear || ""}`.trim();

    const doc = await PDFDocument.create();
    const isSerif = state.fontFamily === "Georgia";
    const fontReg = await doc.embedFont(isSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(isSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold);

    const PAGE_W = 595.28;
    const PAGE_H = 841.89;
    const M = 40;
    const W = PAGE_W - M * 2;

    const [ar, ag, ab] = hexToRgbTuple(state.accent);
    const COL_ACCENT = rgb(ar, ag, ab);
    const COL_INK = rgb(0.043, 0.075, 0.169);
    const COL_MUTED = rgb(0.32, 0.36, 0.44);
    const COL_LINE = rgb(0.84, 0.87, 0.91);
    const COL_TINT = rgb(0.965, 0.972, 0.985);
    const COL_GREEN = rgb(0.031, 0.6, 0.286);
    const COL_GREEN_BG = rgb(0.945, 0.985, 0.955);
    const COL_WHITE = rgb(1, 1, 1);

    const page = doc.addPage([PAGE_W, PAGE_H]);

    // Optional Watermark
    if (state.watermarkText.trim()) {
      const wt = sanitizePdfText(state.watermarkText.trim()).toUpperCase();
      page.drawText(wt, {
        x: PAGE_W * 0.22,
        y: PAGE_H * 0.42,
        size: 52,
        font: fontBold,
        color: COL_ACCENT,
        opacity: 0.09,
        rotate: degrees(32),
      });
    }

    const drawRight = (txt, rightX, yy, size, font, color) => {
      const clean = sanitizePdfText(txt);
      const tw = font.widthOfTextAtSize(clean, size);
      page.drawText(clean, { x: rightX - tw, y: yy, size, font, color });
    };

    const embedDataUrlImage = async (dataUrl) => {
      if (!dataUrl || !dataUrl.includes(",")) return null;
      try {
        const b64 = dataUrl.split(",")[1];
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return dataUrl.startsWith("data:image/jpeg") ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
      } catch (_) {
        return null;
      }
    };

    const logoImg = await embedDataUrlImage(state.logoDataUrl);
    const sigImg = await embedDataUrlImage(state.sigDataUrl);
    const stampImg = await embedDataUrlImage(state.stampDataUrl);

    const isDarkHeader = state.template === "modern" || state.template === "detailed";
    const headH = 96;

    if (state.template === "modern") {
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH, color: COL_ACCENT });
    } else if (state.template === "detailed") {
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH, color: COL_INK });
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: 3, color: COL_ACCENT });
    } else if (state.template === "professional") {
      page.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: COL_ACCENT });
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH - 6, color: COL_TINT });
      page.drawLine({ start: { x: M, y: PAGE_H - headH }, end: { x: PAGE_W - M, y: PAGE_H - headH }, thickness: 1.2, color: COL_LINE });
    } else {
      page.drawLine({
        start: { x: M, y: PAGE_H - headH },
        end: { x: PAGE_W - M, y: PAGE_H - headH },
        thickness: state.template === "minimal" ? 0.8 : 2,
        color: state.template === "minimal" ? COL_LINE : COL_ACCENT,
      });
    }

    const headInk = isDarkHeader ? COL_WHITE : COL_INK;
    const headMuted = isDarkHeader ? rgb(0.88, 0.92, 0.98) : COL_MUTED;
    const headAccent = state.template === "detailed" ? rgb(0.996, 0.839, 0) : isDarkHeader ? COL_WHITE : COL_ACCENT;

    let textStartX = M;
    if (logoImg) {
      const sc = Math.min(54 / logoImg.width, 44 / logoImg.height, 1);
      const lw = logoImg.width * sc;
      const lh = logoImg.height * sc;
      const ly = PAGE_H - 22 - lh;
      const lx = state.logoPosition === "center" ? (PAGE_W - lw) / 2 : M;
      if (isDarkHeader) {
        page.drawRectangle({ x: lx - 3, y: ly - 3, width: lw + 6, height: lh + 6, color: COL_WHITE });
      }
      page.drawImage(logoImg, { x: lx, y: ly, width: lw, height: lh });
      if (state.logoPosition !== "center") textStartX = M + lw + 12;
    }

    page.drawText(sanitizePdfText(state.companyName.trim() || "Your Company Name").slice(0, 44), {
      x: textStartX,
      y: PAGE_H - 36,
      size: 14.5,
      font: fontBold,
      color: headInk,
    });

    const companyAddr = [state.companyAddress.trim(), state.companyCity.trim(), state.companyCountry.trim()].filter(Boolean).join(", ");
    const addrLines = wrapPdfLines(companyAddr, fontReg, 8.5, W * 0.52);
    let ay = PAGE_H - 50;
    for (const ln of addrLines.slice(0, 2)) {
      page.drawText(ln, { x: textStartX, y: ay, size: 8.5, font: fontReg, color: headMuted });
      ay -= 11;
    }

    drawRight(sanitizePdfText(state.headerSubtitle.trim() || "Payslip For the Month").toUpperCase(), PAGE_W - M, PAGE_H - 32, 8, fontBold, headMuted);
    drawRight(payPeriodStr, PAGE_W - M, PAGE_H - 51, 15.5, fontBold, headAccent);
    if (state.refNumber.trim()) {
      drawRight(`Ref: ${state.refNumber.trim()}`, PAGE_W - M, PAGE_H - 66, 8, fontReg, headMuted);
    }

    let y = PAGE_H - headH - 20;

    // Employee Summary Band
    if (state.showEmpSummary) {
      const empRows = [
        { label: "Employee Name", value: state.empName.trim() || "Employee Name" },
        { label: "Employee ID", value: state.empId.trim() || "-" },
        { label: "Pay Period", value: payPeriodStr },
        { label: "Pay Date", value: fmtDisplayDate(state.payDate) },
        ...(state.joiningDate ? [{ label: "Date of Joining", value: fmtDisplayDate(state.joiningDate) }] : []),
        ...(state.exitDate ? [{ label: "Exit Date", value: fmtDisplayDate(state.exitDate) }] : []),
        ...state.customFields.filter((cf) => cf.label.trim() && cf.value.trim()).map((cf) => ({ label: cf.label.trim(), value: cf.value.trim() })),
      ];

      const leftW = W * 0.66;
      const rightX = M + leftW + 12;
      const rightW = W - leftW - 12;
      const pairRows = Math.ceil(empRows.length / 2);
      const summaryH = Math.max(92, 32 + pairRows * 16);

      page.drawRectangle({ x: M, y: y - summaryH, width: leftW, height: summaryH, color: COL_TINT, borderColor: COL_LINE, borderWidth: 0.7 });
      page.drawText("EMPLOYEE PAY SUMMARY", { x: M + 12, y: y - 16, size: 8, font: fontBold, color: COL_ACCENT });

      const halfW = (leftW - 26) / 2;
      empRows.forEach((r, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const rx = M + 12 + col * (halfW + 6);
        const ry = y - 32 - row * 16;
        page.drawText(`${sanitizePdfText(r.label).slice(0, 18)}:`, { x: rx, y: ry, size: 8, font: fontReg, color: COL_MUTED });
        drawRight(sanitizePdfText(r.value).slice(0, 22), rx + halfW - 2, ry, 8, fontBold, COL_INK);
      });

      page.drawRectangle({ x: rightX, y: y - summaryH, width: rightW, height: summaryH, color: COL_GREEN_BG, borderColor: rgb(0.72, 0.88, 0.76), borderWidth: 0.9 });
      page.drawRectangle({ x: rightX + 10, y: y - 48, width: 3, height: 34, color: COL_GREEN });
      page.drawText(fmtMoney(p.netPay, cur, true), { x: rightX + 20, y: y - 28, size: 14, font: fontBold, color: COL_INK });
      page.drawText("EMPLOYEE NET PAY", { x: rightX + 20, y: y - 42, size: 7.5, font: fontBold, color: COL_GREEN });
      page.drawLine({ start: { x: rightX + 10, y: y - 58 }, end: { x: rightX + rightW - 10, y: y - 58 }, thickness: 0.6, color: rgb(0.75, 0.89, 0.79) });
      page.drawText("Paid Days", { x: rightX + 12, y: y - 72, size: 7.5, font: fontReg, color: COL_MUTED });
      page.drawText(`${p.paidDays} / ${p.workingDays}`, { x: rightX + 12, y: y - 85, size: 9.5, font: fontBold, color: COL_INK });
      page.drawText("LOP Days", { x: rightX + rightW / 2 + 4, y: y - 72, size: 7.5, font: fontReg, color: COL_MUTED });
      page.drawText(String(p.lopDays), { x: rightX + rightW / 2 + 4, y: y - 85, size: 9.5, font: fontBold, color: COL_INK });

      y -= summaryH + 18;
    }

    // Earnings & Deductions Table
    const visEarn = p.earnings.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    const visDed = p.deductions.filter((r) => r.comp.visible && (r.comp.label.trim() || r.amount > 0));
    if (p.autoLopCents > 0) {
      visDed.push({ comp: { label: `Loss of Pay (${p.lopDays} days)`, description: "" }, amount: p.autoLopAmount });
    }
    const maxRows = Math.max(visEarn.length, visDed.length, 1);
    const midX = M + W / 2;

    const isMinimal = state.template === "minimal";
    const thBg = isMinimal ? COL_TINT : state.template === "detailed" ? COL_INK : COL_ACCENT;
    const thCol = isMinimal ? COL_INK : COL_WHITE;

    page.drawRectangle({ x: M, y: y - 24, width: W, height: 24, color: thBg });
    page.drawText("EARNINGS", { x: M + 10, y: y - 15, size: 8.5, font: fontBold, color: thCol });
    drawRight("AMOUNT", midX - 10, y - 15, 8.5, fontBold, thCol);
    page.drawText("DEDUCTIONS", { x: midX + 10, y: y - 15, size: 8.5, font: fontBold, color: thCol });
    drawRight("AMOUNT", PAGE_W - M - 10, y - 15, 8.5, fontBold, thCol);
    const tableTopY = y;
    y -= 24;

    for (let i = 0; i < maxRows; i++) {
      const e = visEarn[i];
      const d = visDed[i];
      const rowH = 21;
      if (i % 2 === 1 && !isMinimal) {
        page.drawRectangle({ x: M, y: y - rowH, width: W, height: rowH, color: COL_TINT });
      }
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

    // Gross & Total Deductions row
    page.drawRectangle({ x: M, y: y - 24, width: W, height: 24, color: COL_TINT });
    page.drawText("Gross Earnings", { x: M + 10, y: y - 15, size: 9, font: fontBold, color: COL_INK });
    drawRight(fmtMoney(p.gross, cur, true), midX - 10, y - 15, 9, fontBold, COL_INK);
    page.drawText("Total Deductions", { x: midX + 10, y: y - 15, size: 9, font: fontBold, color: COL_INK });
    drawRight(fmtMoney(p.totalDeductions, cur, true), PAGE_W - M - 10, y - 15, 9, fontBold, COL_INK);
    y -= 24;

    page.drawRectangle({ x: M, y, width: W, height: tableTopY - y, borderColor: COL_LINE, borderWidth: 0.8 });
    page.drawLine({ start: { x: midX, y: tableTopY }, end: { x: midX, y }, thickness: 0.6, color: COL_LINE });

    y -= 14;

    // Employer Contributions Strip if enabled
    if ((state.template === "detailed" || state.showEmployerContrib) && p.totalEmployerContrib > 0) {
      const ecText = `Employer Contributions (Not deducted from Net): ${p.employerContributions
        .filter((x) => x.amount > 0)
        .map((x) => `${sanitizePdfText(x.comp.label)}: ${fmtMoney(x.amount, cur, true)}`)
        .join(" | ")}  [Total: ${fmtMoney(p.totalEmployerContrib, cur, true)}]`;
      page.drawRectangle({ x: M, y: y - 22, width: W, height: 22, color: COL_TINT, borderColor: COL_LINE, borderWidth: 0.6 });
      page.drawText(sanitizePdfText(ecText).slice(0, 96), { x: M + 10, y: y - 14, size: 8, font: fontReg, color: COL_MUTED });
      y -= 32;
    }

    // Total Net Payable Banner
    page.drawRectangle({ x: M, y: y - 42, width: W, height: 42, color: COL_TINT, borderColor: COL_ACCENT, borderWidth: 1.1 });
    page.drawText("TOTAL NET PAYABLE", { x: M + 14, y: y - 18, size: 9.5, font: fontBold, color: COL_INK });
    page.drawText("Gross Earnings - Employee Deductions", { x: M + 14, y: y - 31, size: 8, font: fontReg, color: COL_MUTED });
    drawRight(fmtMoney(p.netPay, cur, true), PAGE_W - M - 14, y - 26, 15, fontBold, COL_ACCENT);
    y -= 56;

    // Amount in Words
    const wordsText = `Amount In Words: ${amountInWords(p.netPay, cur)}`;
    const wordLines = wrapPdfLines(wordsText, fontBold, 8.6, W - 20);
    for (const wl of wordLines) {
      const tw = fontBold.widthOfTextAtSize(wl, 8.6);
      page.drawText(wl, { x: (PAGE_W - tw) / 2, y, size: 8.6, font: fontBold, color: COL_INK });
      y -= 12;
    }

    if (state.customNotes.trim()) {
      y -= 6;
      const cnLines = wrapPdfLines(state.customNotes.trim(), fontReg, 8.2, W - 16);
      for (const cl of cnLines.slice(0, 2)) {
        page.drawText(cl, { x: M, y, size: 8.2, font: fontReg, color: COL_MUTED });
        y -= 11;
      }
    }

    // Footer Note, Company Stamp & Signatory
    const footY = Math.max(82, y - 36);
    page.drawLine({ start: { x: M, y: footY + 26 }, end: { x: PAGE_W - M, y: footY + 26 }, thickness: 0.6, color: COL_LINE });

    const noteLines = wrapPdfLines(state.footerNote.trim(), fontReg, 8, W * 0.56);
    let ny = footY + 12;
    for (const nl of noteLines.slice(0, 3)) {
      page.drawText(nl, { x: M, y: ny, size: 8, font: fontReg, color: COL_MUTED });
      ny -= 10;
    }

    if (stampImg) {
      const sc = Math.min(54 / stampImg.width, 46 / stampImg.height, 1);
      page.drawImage(stampImg, {
        x: PAGE_W - M - 195,
        y: footY - 8,
        width: stampImg.width * sc,
        height: stampImg.height * sc,
      });
    }

    if (sigImg || state.signatoryName.trim()) {
      if (sigImg) {
        const sc = Math.min(120 / sigImg.width, 36 / sigImg.height, 1);
        const sw = sigImg.width * sc;
        const sh = sigImg.height * sc;
        page.drawImage(sigImg, { x: PAGE_W - M - sw, y: footY - 2, width: sw, height: sh });
      }
      page.drawLine({ start: { x: PAGE_W - M - 135, y: footY - 6 }, end: { x: PAGE_W - M, y: footY - 6 }, thickness: 0.7, color: COL_LINE });
      if (state.signatoryName.trim()) {
        drawRight(state.signatoryName.trim(), PAGE_W - M, footY - 18, 8.8, fontBold, COL_INK);
      }
      drawRight(state.signatoryRole.trim() || "Authorized Signatory", PAGE_W - M, footY - 29, 7.6, fontReg, COL_MUTED);
    }

    return await doc.save();
  }

  function exportSalaryCsv() {
    const p = lastPayroll || calculatePayroll();
    const escCsv = (v) => (/[",\r\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
    const rows = [
      ["Open Sign Payslip Export"],
      ["Company", state.companyName || "—", "Pay Period", `${state.payMonth} ${state.payYear}`],
      ["Employee Name", state.empName || "—", "Employee ID", state.empId || "—"],
      ["Reference No", state.refNumber || "—", "Pay Date", state.payDate || "—"],
      ["Working Days", p.workingDays, "Paid Days", p.paidDays, "LOP Days", p.lopDays],
      [],
      ["Category", "Component", "Mode", "Taxable", "Amount"],
      ...p.earnings.map((e) => ["Earning", e.comp.label, e.comp.mode, e.comp.taxable ? "Taxable" : "Exempt", e.amount.toFixed(2)]),
      ...p.deductions.map((d) => ["Employee Deduction", d.comp.label, d.comp.mode, "N/A", d.amount.toFixed(2)]),
      ...(p.autoLopCents > 0 ? [["Employee Deduction", "Auto LOP Deduction", "policy", "N/A", p.autoLopAmount.toFixed(2)]] : []),
      ...p.employerContributions.map((ec) => ["Employer Contribution", ec.comp.label, "fixed", "Employer", ec.amount.toFixed(2)]),
      [],
      ["Gross Earnings", p.gross.toFixed(2)],
      ["Total Employee Deductions", p.totalDeductions.toFixed(2)],
      ["Net Take-Home Salary", p.netPay.toFixed(2)],
    ];
    const csv = rows.map((r) => r.map(escCsv).join(",")).join("\n");
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), makePayslipFilename("csv"));
    toast("Exported payslip salary details as CSV.");
  }

  function exportSalaryExcel() {
    if (!window.XLSX) {
      toast("Excel export library (SheetJS) failed to load.", "error");
      return;
    }
    const XLSX = window.XLSX;
    const p = lastPayroll || calculatePayroll();
    const wb = XLSX.utils.book_new();

    const aoa = [
      ["Open Sign — Employee Payslip Summary"],
      [],
      ["Company Name", state.companyName || "—", "Pay Period", `${state.payMonth} ${state.payYear}`],
      ["Employee Name", state.empName || "—", "Employee ID", state.empId || "—"],
      ["Reference No.", state.refNumber || "—", "Pay Date", state.payDate || "—"],
      ["Working Days", p.workingDays, "Paid Days", p.paidDays],
      ["LOP Days", p.lopDays, "Currency", state.currency],
      [],
      ["Category", "Component Name", "Calculation Mode", "Formula / Notes", "Amount"],
      ...p.earnings.map((e) => ["Earning", e.comp.label, e.comp.mode, e.comp.formula || e.comp.description || "", Number(e.amount.toFixed(2))]),
      ...p.deductions.map((d) => ["Employee Deduction", d.comp.label, d.comp.mode, d.comp.formula || d.comp.description || "", Number(d.amount.toFixed(2))]),
      ...(p.autoLopCents > 0 ? [["Employee Deduction", "Auto LOP Deduction", "policy", `${p.lopDays} days`, Number(p.autoLopAmount.toFixed(2))]] : []),
      ...p.employerContributions.map((ec) => ["Employer Contribution", ec.comp.label, "fixed", "Not deducted from Net", Number(ec.amount.toFixed(2))]),
      [],
      ["Gross Earnings", "", "", "", Number(p.gross.toFixed(2))],
      ["Total Employee Deductions", "", "", "", Number(p.totalDeductions.toFixed(2))],
      ["Net Salary Payable", "", "", amountInWords(p.netPay, state.currency), Number(p.netPay.toFixed(2))],
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 24 }, { wch: 28 }, { wch: 16 }, { wch: 32 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, ws, "Payslip");
    XLSX.writeFile(wb, makePayslipFilename("xlsx"));
    toast("Exported payslip as Excel (.xlsx).");
  }

  /* =========================================================
     MODALS: FORMULA BUILDER, LIBRARY, PROFILES & DUPLICATE
     ========================================================= */
  let editingFormulaComp = null;

  function loadSavedFormulas() {
    try { return JSON.parse(localStorage.getItem(FORMULAS_KEY) || "[]"); } catch (_) { return []; }
  }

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

    // Populate clickable reference chips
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

    // Saved reusable formulas
    const savedFm = loadSavedFormulas();
    const wrap = $("psSavedFormulasWrap");
    const bar = $("psSavedFormulasBar");
    bar.innerHTML = "";
    if (savedFm.length) {
      wrap.hidden = false;
      savedFm.forEach((sf) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ps-ref-chip";
        b.textContent = `${sf.label}: ${sf.formula}`;
        b.addEventListener("click", () => {
          $("psFmLabel").value = sf.label;
          $("psFmExpr").value = sf.formula;
          previewModalFormula();
        });
        bar.appendChild(b);
      });
    } else {
      wrap.hidden = true;
    }

    previewModalFormula();
    $("psFormulaDialog").showModal();
  }

  function previewModalFormula() {
    const expr = $("psFmExpr").value.trim();
    const box = $("psFmPreviewBox");
    const label = $("psFmLabel").value.trim();
    const p = lastPayroll || calculatePayroll();

    if (!expr) {
      box.className = "ps-notice";
      box.textContent = "Enter a formula expression (e.g. Basic * 40% or 1600).";
      return { valid: false, value: 0 };
    }

    // Build lookup map of current values & check direct/indirect self-reference cycle
    const valMap = new Map([
      ["workingdays", p.workingDays],
      ["paiddays", p.paidDays],
      ["lopdays", p.lopDays],
      ["hourlyrate", Math.max(0, Number(state.otRate) || 0)],
      ["overtimehours", Math.max(0, Number(state.otHours) || 0)],
      ["gross", p.gross],
      ["grossearnings", p.gross],
    ]);
    p.earnings.forEach((e) => aliasListForLabel(e.comp.label).forEach((al) => valMap.set(al, e.amount)));
    p.deductions.forEach((d) => aliasListForLabel(d.comp.label).forEach((al) => valMap.set(al, d.amount)));

    // Check cycle against self aliases
    const selfAliases = new Set(aliasListForLabel(label || editingFormulaComp?.label || ""));
    const refs = extractFormulaReferences(expr);
    if (refs.some((r) => selfAliases.has(r))) {
      box.className = "ps-notice";
      box.style.color = "#b42318";
      box.textContent = "Circular dependency detected: this component cannot reference itself.";
      return { valid: false, value: 0 };
    }

    // Also detect indirect 2-step cycle if editing existing component
    if (editingFormulaComp) {
      const allMap = new Map();
      [...state.earnings, ...state.deductions].forEach((c) => {
        if (c.id === editingFormulaComp.id) return;
        const cRefs = c.mode === "formula" ? extractFormulaReferences(c.formula) : c.mode === "percent" ? [normalizeKey(c.percentBase)] : [];
        aliasListForLabel(c.label).forEach((al) => allMap.set(al, cRefs));
      });
      const visited = new Set();
      const stack = [...refs];
      while (stack.length) {
        const cur = stack.pop();
        if (selfAliases.has(cur)) {
          box.className = "ps-notice";
          box.style.color = "#b42318";
          box.textContent = "Circular dependency detected across chained formulas.";
          return { valid: false, value: 0 };
        }
        if (visited.has(cur)) continue;
        visited.add(cur);
        (allMap.get(cur) || []).forEach((nxt) => stack.push(nxt));
      }
    }

    try {
      const val = evaluateSafeFormula(expr, (k, raw) => {
        if (!valMap.has(k)) throw new Error(`Unknown component reference "${raw}"`);
        return valMap.get(k);
      });
      box.className = "ps-notice is-info";
      box.style.color = "";
      box.innerHTML = `Valid formula · Calculated Amount: <strong>${fmtMoney(val, state.currency)}</strong>`;
      return { valid: true, value: fromCents(toCents(Math.max(0, val))) };
    } catch (err) {
      box.className = "ps-notice";
      box.style.color = "#b42318";
      box.textContent = `Formula Error: ${err.message}`;
      return { valid: false, value: 0 };
    }
  }

  /* Component Library Modal */
  function renderComponentLibrary() {
    const q = ($("psLibSearch")?.value || "").trim().toLowerCase();
    const filt = $("psLibFilter")?.value || "all";
    const list = $("psLibList");
    if (!list) return;
    list.innerHTML = "";

    const items = COMPONENT_LIBRARY.filter((it) => {
      if (filt !== "all" && it.category !== filt) return false;
      if (q && !`${it.label} ${it.desc} ${it.category}`.toLowerCase().includes(q)) return false;
      return true;
    });

    items.forEach((it) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "ps-lib-item";
      b.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:6px;align-items:center">
          <strong>${esc(it.label)}</strong>
          <span class="ps-tag-chip ${it.mode === "formula" ? "is-formula" : ""}">${it.category === "earning" ? "Earning" : "Deduction"}</span>
        </div>
        <span>${esc(it.desc)}${it.formula ? ` · ${esc(it.formula)}` : ""}</span>
      `;
      b.addEventListener("click", () => {
        pushUndo();
        const isEarning = it.category === "earning";
        const targetArr = isEarning ? state.earnings : state.deductions;
        targetArr.push(
          normalizeComponent(
            {
              id: uid(),
              label: it.label,
              mode: it.mode,
              formula: it.formula || "",
              amount: it.amount,
              description: it.desc,
              taxable: it.taxable,
              variable: it.variable,
            },
            isEarning
          )
        );
        renderAllIncomeLists();
        renderPreview();
        scheduleAutosave();
        toast(`Added "${it.label}" to ${isEarning ? "Earnings" : "Deductions"}.`);
      });
      list.appendChild(b);
    });
  }

  /* Employee Profiles (Local Storage) */
  function getProfiles() {
    try { return JSON.parse(localStorage.getItem(PROFILES_KEY) || "[]"); } catch (_) { return []; }
  }

  function setProfiles(arr) {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(arr));
  }

  async function saveCurrentEmployeeProfile() {
    const name = state.empName.trim();
    const id = state.empId.trim();
    if (!name || !id) {
      toast("Enter Employee Name and Employee ID before saving a profile.", "error");
      return;
    }

    const profiles = getProfiles();
    const existingIdx = profiles.findIndex((p) => p.empId.toLowerCase() === id.toLowerCase());
    if (existingIdx >= 0) {
      const ok = await confirmAction("Update Existing Employee Profile?", `An employee profile for ID "${id}" (${profiles[existingIdx].empName}) already exists. Overwrite it with current details and salary structure?`);
      if (!ok) return;
    }

    const profileObj = {
      profileId: existingIdx >= 0 ? profiles[existingIdx].profileId : `prof_${Date.now()}`,
      savedAt: Date.now(),
      empName: name,
      empId: id,
      empEmail: state.empEmail,
      empPhone: state.empPhone,
      joiningDate: state.joiningDate,
      exitDate: state.exitDate,
      customFields: JSON.parse(JSON.stringify(state.customFields)),
      earnings: JSON.parse(JSON.stringify(state.earnings)),
      deductions: JSON.parse(JSON.stringify(state.deductions)),
      employerContributions: JSON.parse(JSON.stringify(state.employerContributions)),
    };

    if (existingIdx >= 0) profiles[existingIdx] = profileObj;
    else profiles.unshift(profileObj);
    setProfiles(profiles);
    renderProfilesList();
    toast(`Saved profile for ${name} (${id}) locally.`);
  }

  function renderProfilesList() {
    const list = $("psProfList");
    if (!list) return;
    const q = ($("psProfSearch")?.value || "").trim().toLowerCase();
    const profiles = getProfiles().filter((p) => {
      if (!q) return true;
      const dept = (p.customFields || []).find((f) => /dept|department/i.test(f.label))?.value || "";
      return `${p.empName} ${p.empId} ${dept}`.toLowerCase().includes(q);
    });

    list.innerHTML = "";
    if (!profiles.length) {
      list.innerHTML = `<p style="margin:0;font-size:13px;color:var(--muted);text-align:center;padding:16px">No saved employee profiles found on this browser.</p>`;
      return;
    }

    profiles.forEach((prof) => {
      const desig = (prof.customFields || []).find((f) => /designation/i.test(f.label))?.value || "";
      const dept = (prof.customFields || []).find((f) => /department/i.test(f.label))?.value || "";
      const item = document.createElement("div");
      item.className = "ps-profile-item";
      item.innerHTML = `
        <div>
          <strong style="font-size:13.5px;color:var(--ink)">${esc(prof.empName)}</strong>
          <span style="font-size:12px;color:var(--accent);font-weight:700;margin-left:6px">${esc(prof.empId)}</span>
          <div style="font-size:11.5px;color:var(--muted)">${esc([desig, dept, `${(prof.earnings || []).length} earnings`].filter(Boolean).join(" · "))}</div>
        </div>
        <div style="display:flex;gap:6px">
          <button type="button" class="ig-tool-btn accent-soft" style="min-height:28px;font-size:12px" data-p-load="${esc(prof.profileId)}">Load into Payslip</button>
          <button type="button" class="ig-tool-btn danger" style="min-height:28px;font-size:12px" data-p-del="${esc(prof.profileId)}">Delete</button>
        </div>
      `;
      item.querySelector("[data-p-load]").addEventListener("click", () => {
        pushUndo();
        state.empName = prof.empName;
        state.empId = prof.empId;
        state.empEmail = prof.empEmail || "";
        state.empPhone = prof.empPhone || "";
        state.joiningDate = prof.joiningDate || "";
        state.exitDate = prof.exitDate || "";
        state.customFields = JSON.parse(JSON.stringify(prof.customFields || []));
        state.earnings = (prof.earnings || []).map((e) => normalizeComponent(e, true));
        state.deductions = (prof.deductions || []).map((d) => normalizeComponent(d, false));
        state.employerContributions = (prof.employerContributions || []).map((ec) => normalizeComponent(ec, false));
        $("psProfilesDialog").close();
        syncFormFromState();
        scheduleAutosave();
        toast(`Loaded employee profile: ${prof.empName}`);
      });
      item.querySelector("[data-p-del]").addEventListener("click", async () => {
        const ok = await confirmAction("Delete Employee Profile", `Permanently delete local profile for ${prof.empName} (${prof.empId})?`);
        if (!ok) return;
        setProfiles(getProfiles().filter((x) => x.profileId !== prof.profileId));
        renderProfilesList();
        toast("Employee profile deleted.");
      });
      list.appendChild(item);
    });
  }

  /* Saved Payslip History & Duplicate Previous Payslip */
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_) { return []; }
  }

  function saveCurrentPayslipToHistory(silent = false) {
    if (!state.empName.trim()) {
      if (!silent) toast("Enter Employee Name before saving to payslip history.", "error");
      return;
    }
    const hist = getHistory();
    const dupKey = `${state.empId.trim().toLowerCase()}|${state.payMonth}|${state.payYear}`;
    const existingIdx = hist.findIndex((h) => `${(h.empId || "").trim().toLowerCase()}|${h.payMonth}|${h.payYear}` === dupKey);
    const snap = { ...JSON.parse(JSON.stringify(state)), historyId: existingIdx >= 0 ? hist[existingIdx].historyId : `ps_${Date.now()}`, savedAt: Date.now() };
    if (existingIdx >= 0) hist[existingIdx] = snap;
    else hist.unshift(snap);
    if (hist.length > 40) hist.length = 40;
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(hist)); } catch (_) {}
    if (!silent) toast(`Saved ${state.empName} (${state.payMonth} ${state.payYear}) to local payslip history.`);
  }

  function openDuplicatePreviousModal() {
    const hist = getHistory();
    const sel = $("psDupSourceSelect");
    sel.innerHTML = "";
    if (!hist.length) {
      toast("No saved payslips in history yet. Click 'Save to History' or download a payslip first.", "error");
      return;
    }

    hist.forEach((h) => {
      const o = document.createElement("option");
      o.value = h.historyId;
      o.textContent = `${h.empName || "Employee"} (${h.empId || "No ID"}) — ${h.payMonth} ${h.payYear}`;
      sel.appendChild(o);
    });

    // Default to next calendar month
    const first = hist[0];
    const mIdx = MONTHS.indexOf(first.payMonth);
    const nextM = (mIdx + 1) % 12;
    const nextY = mIdx === 11 ? Number(first.payYear) + 1 : Number(first.payYear);
    $("psDupNewMonth").value = MONTHS[nextM];
    $("psDupNewYear").value = String(nextY);

    renderDupVariableReview();
    $("psDuplicateDialog").showModal();
  }

  function renderDupVariableReview() {
    const hist = getHistory();
    const src = hist.find((h) => h.historyId === $("psDupSourceSelect").value);
    const box = $("psDupVariableBox");
    const list = $("psDupVariableList");
    list.innerHTML = "";
    if (!src) { box.hidden = true; return; }

    const vars = [
      ...(src.earnings || []).filter((e) => e.variable && Number(e.amount) > 0).map((e) => ({ ...e, kind: "Earning" })),
      ...(src.deductions || []).filter((d) => d.variable && Number(d.amount) > 0).map((d) => ({ ...d, kind: "Deduction" })),
    ];

    if (!vars.length) {
      box.hidden = true;
      return;
    }

    box.hidden = false;
    vars.forEach((v) => {
      const lbl = document.createElement("label");
      lbl.className = "ig-toggle-row";
      lbl.style.cssText = "padding:6px 10px;border:1px solid var(--line);border-radius:7px;background:#fff";
      lbl.innerHTML = `<input type="checkbox" data-keep-var="${v.id}" /><span><strong>${esc(v.label)}</strong> (${v.kind}: ${fmtMoney(v.amount, src.currency || "INR")})</span>`;
      list.appendChild(lbl);
    });
  }

  /* Custom Saved Salary Structures */
  function getCustomStructures() {
    try { return JSON.parse(localStorage.getItem(STRUCTURES_KEY) || "[]"); } catch (_) { return []; }
  }

  function refreshSavedStructuresDropdown() {
    const sel = $("psSavedStructuresSelect");
    if (!sel) return;
    const list = getCustomStructures();
    sel.innerHTML = `<option value="">Saved Structures (${list.length})...</option>`;
    list.forEach((st) => {
      const o = document.createElement("option");
      o.value = st.id;
      o.textContent = st.name;
      sel.appendChild(o);
    });
  }

  /* ---------- Utilities: File Upload, Download, Filename ---------- */
  function fileToPngDataUrl(file, removeWhiteBg = false) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const maxW = 520;
        const maxH = 260;
        const ratio = Math.min(1, maxW / img.width, maxH / img.height);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * ratio));
        c.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        if (removeWhiteBg) {
          const imgData = ctx.getImageData(0, 0, c.width, c.height);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) d[i + 3] = 0;
          }
          ctx.putImageData(imgData, 0, 0);
        }
        URL.revokeObjectURL(url);
        resolve(c.toDataURL("image/png"));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Unable to read image file.")); };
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

  function makePayslipFilename(ext) {
    if (ext === "pdf" && state.customPdfName.trim()) {
      const clean = state.customPdfName.trim().replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/\.pdf$/i, "");
      if (clean) return `${clean}.pdf`;
    }
    const emp = (state.empName || "employee").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const period = `${state.payMonth}-${state.payYear}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return `payslip-${emp || "employee"}-${period}.${ext}`;
  }

  /* ---------- Sync Form Controls From State ---------- */
  function syncFormFromState() {
    const setVal = (id, v) => { const el = $(id); if (el) el.value = v ?? ""; };
    const setChk = (id, v) => { const el = $(id); if (el) el.checked = Boolean(v); };

    setVal("psPayMonth", state.payMonth);
    setVal("psPayYear", state.payYear);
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
    setVal("psCompanyCountry", state.companyCountry);
    setVal("psCompanyAddress", state.companyAddress);
    setVal("psCompanyCity", state.companyCity);

    setVal("psEmpName", state.empName);
    setVal("psEmpId", state.empId);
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
      b.setAttribute("aria-checked", String(b.dataset.tpl === state.template));
    });
    document.querySelectorAll(".ps-preset-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.preset === state.activePreset);
    });
    document.querySelectorAll("#psSwatches .ig-swatch").forEach((b) => {
      b.setAttribute("aria-checked", String(b.dataset.hex.toLowerCase() === (state.accent || "").toLowerCase()));
    });

    // Logo, Signature & Stamp previews
    if (state.logoDataUrl) {
      $("psLogoThumb").src = state.logoDataUrl;
      $("psLogoThumb").hidden = false;
      $("psLogoPlaceholder").hidden = true;
      $("psRemoveLogoBtn").hidden = false;
    } else {
      $("psLogoThumb").hidden = true;
      $("psLogoPlaceholder").hidden = false;
      $("psRemoveLogoBtn").hidden = true;
    }

    if (state.sigDataUrl) {
      $("psSigMiniPreview").src = state.sigDataUrl;
      $("psSigMiniPreview").hidden = false;
      $("psClearSigBtn").hidden = false;
    } else {
      $("psSigMiniPreview").hidden = true;
      $("psClearSigBtn").hidden = true;
    }

    if (state.stampDataUrl) {
      $("psStampMiniPreview").src = state.stampDataUrl;
      $("psStampMiniPreview").hidden = false;
      $("psClearStampBtn").hidden = false;
    } else {
      $("psStampMiniPreview").hidden = true;
      $("psClearStampBtn").hidden = true;
    }

    renderCustomFieldsEditor();
    renderAllIncomeLists();
    renderCtcBreakdown();
    renderPreview();
    refreshSavedStructuresDropdown();
  }

  /* ---------- Existing Quick Draw Signature Modal ---------- */
  function initSignatureModal() {
    const dlg = $("psSigDialog");
    const canvas = $("psSigCanvas");
    const ctx = canvas?.getContext("2d");
    const applyBtn = $("psSigApply");
    if (!dlg || !canvas || !ctx) return;

    let drawing = false;
    let strokes = [];
    let current = [];

    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
    };

    const redraw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#0b132b";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const pts of strokes) {
        if (!pts.length) continue;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      applyBtn.disabled = strokes.length === 0;
    };

    canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      drawing = true;
      current = [pos(e)];
      strokes.push(current);
      redraw();
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!drawing) return;
      current.push(pos(e));
      redraw();
    });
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
      toast("Authorized signature added to payslip.");
    };
  }

  /* =========================================================
     INIT & EVENT WIRING
     ========================================================= */
  function init() {
    // Render Accent Swatches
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
      b.onclick = () => {
        pushUndo();
        state.accent = sw.hex;
        $("psCustomColorPicker").value = sw.hex;
        syncFormFromState();
        scheduleAutosave();
      };
      swEl.appendChild(b);
    });

    $("psCustomColorPicker")?.addEventListener("input", (e) => {
      state.accent = e.target.value;
      document.querySelectorAll("#psSwatches .ig-swatch").forEach((b) => b.setAttribute("aria-checked", "false"));
      renderPreview();
      scheduleAutosave();
    });

    // Template Selector (5 templates)
    document.querySelectorAll("#psTemplateRow .ig-tpl-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        pushUndo();
        state.template = btn.dataset.tpl;
        document.querySelectorAll("#psTemplateRow .ig-tpl-btn").forEach((b) => b.setAttribute("aria-checked", String(b === btn)));
        renderPreview();
        scheduleAutosave();
      });
    });

    // Mobile Edit / Preview Switcher
    const ws = $("psWorkspace");
    document.querySelectorAll(".ig-mobile-switcher [data-pane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ws.dataset.mobilePane = btn.dataset.pane;
        document.querySelectorAll(".ig-mobile-switcher [data-pane]").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-selected", String(b === btn));
        });
      });
    });

    $("psAlertClose")?.addEventListener("click", () => showAlert(""));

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
      if (state.paidDays !== "" && Number(state.lopDays || 0) === 0) {
        state.paidDays = wd;
        if ($("psPaidDays")) $("psPaidDays").value = wd;
      }
      renderAllIncomeLists();
    };

    bindField("psPayMonth", "payMonth", { onAfter: onMonthYearChange });
    bindField("psPayYear", "payYear", { num: true, onAfter: onMonthYearChange });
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
    bindField("psCompanyCountry", "companyCountry");
    bindField("psCompanyAddress", "companyAddress");
    bindField("psCompanyCity", "companyCity");

    bindField("psEmpName", "empName");
    bindField("psEmpId", "empId");
    bindField("psEmpEmail", "empEmail");
    bindField("psEmpPhone", "empPhone");
    bindField("psJoiningDate", "joiningDate");
    bindField("psExitDate", "exitDate");
    bindField("psPaidDays", "paidDays", { num: true, onAfter: renderAllIncomeLists });
    bindField("psLopDays", "lopDays", { num: true, onAfter: renderAllIncomeLists });
    bindField("psPayDate", "payDate");
    bindField("psOtRate", "otRate", { num: true, onAfter: renderAllIncomeLists });
    bindField("psOtHours", "otHours", { num: true, onAfter: renderAllIncomeLists });
    bindField("psLopPolicy", "lopPolicy", { onAfter: renderAllIncomeLists });

    $("psWorkDaysBasis")?.addEventListener("change", (e) => {
      pushUndo();
      state.workDaysBasis = e.target.value;
      const cw = $("psCustomWorkDays");
      cw.readOnly = state.workDaysBasis !== "custom";
      const wd = getWorkingDaysForMonth();
      cw.value = wd;
      if (state.lopDays === 0) {
        state.paidDays = wd;
        $("psPaidDays").value = wd;
      }
      if ($("psAttPolicyTag")) $("psAttPolicyTag").textContent = `${wd} Working Days`;
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
    });

    $("psCustomWorkDays")?.addEventListener("input", (e) => {
      state.customWorkDays = Math.max(1, Math.min(31, Number(e.target.value) || 30));
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
    });

    // Joining / Exit Month Auto-Proration Button
    $("psCalcProrationBtn")?.addEventListener("click", () => {
      const mIdx = MONTHS.indexOf(state.payMonth);
      const y = Number(state.payYear) || new Date().getFullYear();
      const calDays = daysInCalendarMonth(state.payMonth, y);
      let startDay = 1;
      let endDay = calDays;
      let applied = false;

      if (state.joiningDate) {
        const [jy, jm, jd] = state.joiningDate.split("-").map(Number);
        if (jy === y && jm - 1 === mIdx && jd >= 1 && jd <= calDays) {
          startDay = jd;
          applied = true;
        }
      }
      if (state.exitDate) {
        const [ey, em, ed] = state.exitDate.split("-").map(Number);
        if (ey === y && em - 1 === mIdx && ed >= 1 && ed <= calDays) {
          endDay = ed;
          applied = true;
        }
      }
      if (!applied) {
        toast("Enter a Joining Date or Exit Date inside the selected payslip month/year first.", "error");
        return;
      }
      pushUndo();
      const eligibleDays = Math.max(0, endDay - startDay + 1);
      state.paidDays = eligibleDays;
      state.lopDays = Math.max(0, calDays - eligibleDays);
      state.lopPolicy = "prorata";
      syncFormFromState();
      scheduleAutosave();
      toast(`Prorated salary for ${eligibleDays} of ${calDays} days (${startDay}–${endDay} ${state.payMonth}).`);
    });

    // Overtime Sync Button
    $("psSyncOtBtn")?.addEventListener("click", () => {
      const rate = Math.max(0, Number(state.otRate) || 0);
      const hrs = Math.max(0, Number(state.otHours) || 0);
      if (rate <= 0 || hrs <= 0) {
        toast("Enter Overtime Hourly Rate and Overtime Hours > 0 first.", "error");
        return;
      }
      pushUndo();
      let otRow = state.earnings.find((e) => /\bovertime\b/i.test(e.label));
      if (!otRow) {
        otRow = normalizeComponent({ id: uid(), label: "Overtime", mode: "formula", formula: "HourlyRate * OvertimeHours", description: `${hrs} hrs @ ${rate}/hr`, variable: true }, true);
        state.earnings.push(otRow);
      } else {
        otRow.mode = "formula";
        otRow.formula = "HourlyRate * OvertimeHours";
        otRow.description = `${hrs} hrs @ ${rate}/hr`;
      }
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
      toast("Overtime formula synced to Earnings.");
    });

    // Auto-Generate Unique Reference Number
    $("psGenRefBtn")?.addEventListener("click", () => {
      pushUndo();
      const mNum = String(MONTHS.indexOf(state.payMonth) + 1).padStart(2, "0");
      const seq = String(getHistory().length + 1).padStart(3, "0");
      state.refNumber = `OS/PS/${state.payYear}/${mNum}/${seq}`;
      $("psRefNumber").value = state.refNumber;
      renderPreview();
      scheduleAutosave();
    });

    // Auto-EPF Controls
    const onEpfChange = () => {
      state.autoEpf = $("psAutoEpf").checked;
      state.epfRate = Math.max(0, Number($("psEpfRate").value) || 0);
      state.epfCap = $("psEpfCap").checked;
      if (state.autoEpf && !state.deductions.some((d) => /\b(epf|provident\s+fund|pf)\b/i.test(d.label))) {
        state.deductions.unshift(normalizeComponent({ id: uid(), label: "Employee Provident Fund (EPF)", amount: 0 }, false));
      }
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
    };
    $("psAutoEpf")?.addEventListener("change", onEpfChange);
    $("psEpfRate")?.addEventListener("input", onEpfChange);
    $("psEpfCap")?.addEventListener("change", onEpfChange);

    // Apply LOP Pro-Rata Button
    $("psApplyLopBtn")?.addEventListener("click", () => {
      const paid = Math.max(0, Number(state.paidDays) || 0);
      const lop = Math.max(0, Number(state.lopDays) || 0);
      const total = getWorkingDaysForMonth();
      if (lop <= 0 || total <= 0) {
        toast("Enter LOP Days (> 0) first to apply pro-rata adjustment.", "error");
        return;
      }
      pushUndo();
      const factor = Math.min(1, paid / total);
      state.earnings.forEach((e) => {
        if (e.mode === "fixed" && !e.variable) {
          e.amount = Math.round(e.amount * factor);
        }
      });
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
      toast(`Fixed earnings pro-rated for ${paid} of ${total} days.`);
    });

    // Salary Structure Presets & Saved Structures
    document.querySelectorAll(".ps-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => applySalaryPreset(btn.dataset.preset));
    });

    $("psSaveStructureBtn")?.addEventListener("click", () => {
      const name = window.prompt("Name this custom salary structure (e.g. Senior Engineer Band):");
      if (!name || !name.trim()) return;
      const list = getCustomStructures();
      list.unshift({
        id: `str_${Date.now()}`,
        name: name.trim(),
        earnings: JSON.parse(JSON.stringify(state.earnings)),
        deductions: JSON.parse(JSON.stringify(state.deductions)),
        employerContributions: JSON.parse(JSON.stringify(state.employerContributions)),
      });
      localStorage.setItem(STRUCTURES_KEY, JSON.stringify(list));
      refreshSavedStructuresDropdown();
      toast(`Saved custom structure "${name.trim()}".`);
    });

    $("psSavedStructuresSelect")?.addEventListener("change", (e) => {
      const found = getCustomStructures().find((s) => s.id === e.target.value);
      e.target.value = "";
      if (!found) return;
      pushUndo();
      state.earnings = found.earnings.map((r) => normalizeComponent(r, true));
      state.deductions = found.deductions.map((r) => normalizeComponent(r, false));
      state.employerContributions = (found.employerContributions || []).map((r) => normalizeComponent(r, false));
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
      toast(`Loaded saved structure "${found.name}".`);
    });

    // CTC Calculator Live Bindings & Apply
    ["psCtcAnnual", "psCtcBasicPct", "psCtcHraPct", "psCtcEmpPfAnnual", "psCtcOtherEmpAnnual", "psCtcExtraAllowMo", "psCtcBonusAnnual", "psCtcBonusFreq", "psCtcEstDedMo"].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener(el.tagName === "SELECT" ? "change" : "input", renderCtcBreakdown);
    });

    $("psApplyCtcBtn")?.addEventListener("click", () => {
      const c = computeCtcBreakdown();
      pushUndo();
      state.earnings = [
        normalizeComponent({ id: uid(), label: "Basic Salary", amount: c.moBasic, mode: "fixed", description: "From CTC breakdown" }, true),
        normalizeComponent({ id: uid(), label: "House Rent Allowance (HRA)", amount: c.moHra, mode: "formula", formula: `Basic * ${c.hraPct}%`, description: `${c.hraPct}% of Basic` }, true),
        ...(c.extraAllowMo > 0 ? [normalizeComponent({ id: uid(), label: "Conveyance & Medical Allowance", amount: c.extraAllowMo, mode: "fixed", description: "Additional monthly allowances" }, true)] : []),
        ...(c.moBonus > 0 ? [normalizeComponent({ id: uid(), label: "Performance Bonus", amount: c.moBonus, mode: "fixed", variable: true, description: "Monthly bonus share" }, true)] : []),
        normalizeComponent({ id: uid(), label: "Special Allowance", amount: c.moSpecial, mode: "fixed", description: "Balancing gross allowance" }, true),
      ];
      state.employerContributions = [
        ...(c.empPfMo > 0 ? [normalizeComponent({ id: uid(), label: "Employer PF Contribution", amount: c.empPfMo, mode: "fixed" }, false)] : []),
        ...(c.otherEmpMo > 0 ? [normalizeComponent({ id: uid(), label: "Other Employer Contributions", amount: c.otherEmpMo, mode: "fixed" }, false)] : []),
      ];
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
      toast("Applied CTC monthly breakdown to payslip!");
    });

    // Dynamic Add Buttons
    $("psAddCustomFieldBtn")?.addEventListener("click", () => {
      pushUndo();
      state.customFields.push({ id: uid(), label: "", value: "" });
      renderCustomFieldsEditor();
    });
    $("psAddEarningBtn")?.addEventListener("click", () => {
      pushUndo();
      state.earnings.push(normalizeComponent({ id: uid(), label: "Other Allowance", amount: 0 }, true));
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
    });
    $("psAddDeductionBtn")?.addEventListener("click", () => {
      pushUndo();
      state.deductions.push(normalizeComponent({ id: uid(), label: "Other Deduction", amount: 0 }, false));
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
    });
    $("psAddEmployerContribBtn")?.addEventListener("click", () => {
      pushUndo();
      state.employerContributions.push(normalizeComponent({ id: uid(), label: "Employer Contribution", amount: 0 }, false));
      renderEmployerContributions();
      renderPreview();
      scheduleAutosave();
    });

    // Formula Builder Modal Wiring
    $("psOpenFormulaBtn")?.addEventListener("click", () => openFormulaModal(null, "earning"));
    $("psFormulaCloseTop")?.addEventListener("click", () => $("psFormulaDialog").close());
    $("psFormulaCancel")?.addEventListener("click", () => $("psFormulaDialog").close());
    $("psFmExpr")?.addEventListener("input", previewModalFormula);
    $("psFmLabel")?.addEventListener("input", previewModalFormula);
    document.querySelectorAll("[data-fm-ex]").forEach((b) => {
      b.addEventListener("click", () => {
        $("psFmExpr").value = b.dataset.fmEx;
        previewModalFormula();
      });
    });

    $("psFormulaSaveBtn")?.addEventListener("click", () => {
      const label = $("psFmLabel").value.trim();
      const expr = $("psFmExpr").value.trim();
      if (!label) { toast("Enter a component name.", "error"); return; }
      const check = previewModalFormula();
      if (!check.valid) { toast("Fix the formula error before saving.", "error"); return; }

      pushUndo();
      const isNumOnly = /^\d*\.?\d+$/.test(expr);
      const isEarning = $("psFmCategory").value === "earning";
      const updatedFields = {
        label,
        description: $("psFmDesc").value.trim(),
        taxable: $("psFmTaxable").value === "taxable",
        variable: $("psFmVariable").checked,
        mode: isNumOnly ? "fixed" : "formula",
        formula: isNumOnly ? "" : expr,
        amount: check.value,
      };

      if (editingFormulaComp) {
        Object.assign(editingFormulaComp, updatedFields);
      } else {
        const targetArr = isEarning ? state.earnings : state.deductions;
        targetArr.push(normalizeComponent({ id: uid(), ...updatedFields }, isEarning));
      }

      if ($("psFmSaveReusable").checked && !isNumOnly) {
        const list = loadSavedFormulas();
        list.unshift({ label, formula: expr });
        localStorage.setItem(FORMULAS_KEY, JSON.stringify(list.slice(0, 20)));
      }

      $("psFormulaDialog").close();
      renderAllIncomeLists();
      renderPreview();
      scheduleAutosave();
      toast(`Saved formula component "${label}".`);
    });

    // Component Library Modal Wiring
    $("psOpenLibraryBtn")?.addEventListener("click", () => { renderComponentLibrary(); $("psLibraryDialog").showModal(); });
    $("psLibCloseTop")?.addEventListener("click", () => $("psLibraryDialog").close());
    $("psLibDoneBtn")?.addEventListener("click", () => $("psLibraryDialog").close());
    $("psLibSearch")?.addEventListener("input", renderComponentLibrary);
    $("psLibFilter")?.addEventListener("change", renderComponentLibrary);

    // Employee Profiles Modal Wiring
    $("psProfilesBtn")?.addEventListener("click", () => { renderProfilesList(); $("psProfilesDialog").showModal(); });
    $("psProfCloseTop")?.addEventListener("click", () => $("psProfilesDialog").close());
    $("psProfCloseBtn")?.addEventListener("click", () => $("psProfilesDialog").close());
    $("psProfSearch")?.addEventListener("input", renderProfilesList);
    $("psQuickSaveProfileBtn")?.addEventListener("click", saveCurrentEmployeeProfile);
    $("psSaveCurrentProfileBtn")?.addEventListener("click", saveCurrentEmployeeProfile);

    $("psExportProfilesBtn")?.addEventListener("click", () => {
      const data = { profiles: getProfiles(), structures: getCustomStructures(), formulas: loadSavedFormulas() };
      downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), "opensign-payslip-profiles-backup.json");
      toast("Exported employee profiles backup.");
    });

    $("psImportProfilesInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (Array.isArray(parsed.profiles)) setProfiles(parsed.profiles);
        if (Array.isArray(parsed.structures)) localStorage.setItem(STRUCTURES_KEY, JSON.stringify(parsed.structures));
        if (Array.isArray(parsed.formulas)) localStorage.setItem(FORMULAS_KEY, JSON.stringify(parsed.formulas));
        renderProfilesList();
        refreshSavedStructuresDropdown();
        toast("Imported employee profiles backup.");
      } catch (_) {
        toast("Invalid profiles backup file.", "error");
      }
    });

    $("psDeleteAllLocalBtn")?.addEventListener("click", async () => {
      const ok = await confirmAction("Delete All Locally Saved Data?", "This permanently removes all saved employee profiles, payslip history, custom structures, reusable formulas, and drafts from this browser.");
      if (!ok) return;
      [DRAFT_KEY, PROFILES_KEY, HISTORY_KEY, STRUCTURES_KEY, FORMULAS_KEY].forEach((k) => {
        try { localStorage.removeItem(k); } catch (_) {}
      });
      renderProfilesList();
      refreshSavedStructuresDropdown();
      toast("All locally saved payslip data deleted.");
    });

    // Duplicate Previous Payslip Modal Wiring
    $("psDuplicatePrevBtn")?.addEventListener("click", openDuplicatePreviousModal);
    $("psDupCloseTop")?.addEventListener("click", () => $("psDuplicateDialog").close());
    $("psDupCancel")?.addEventListener("click", () => $("psDuplicateDialog").close());
    $("psDupSourceSelect")?.addEventListener("change", renderDupVariableReview);
    $("psDupApplyBtn")?.addEventListener("click", () => {
      const src = getHistory().find((h) => h.historyId === $("psDupSourceSelect").value);
      if (!src) return;
      const keepIds = new Set(
        Array.from($("psDupVariableList").querySelectorAll("input:checked")).map((cb) => Number(cb.dataset.keepVar))
      );

      pushUndo();
      const newMonth = $("psDupNewMonth").value;
      const newYear = Number($("psDupNewYear").value) || new Date().getFullYear();
      const newDays = daysInCalendarMonth(newMonth, newYear);

      const cloned = migrateState(JSON.parse(JSON.stringify(src)));
      cloned.payMonth = newMonth;
      cloned.payYear = newYear;
      cloned.paidDays = newDays;
      cloned.lopDays = 0;
      cloned.otHours = 0;
      cloned.payDate = todayISO();
      const mNum = String(MONTHS.indexOf(newMonth) + 1).padStart(2, "0");
      cloned.refNumber = `OS/PS/${newYear}/${mNum}/${String(getHistory().length + 1).padStart(3, "0")}`;

      // Reset unchecked variable items to 0 so bonuses/overtime/arrears/advances are never blindly carried forward!
      cloned.earnings.forEach((e) => {
        if (e.variable && !keepIds.has(e.id)) {
          e.amount = 0;
          if (e.mode === "fixed") e.amount = 0;
        }
      });
      cloned.deductions.forEach((d) => {
        if (d.variable && !keepIds.has(d.id)) d.amount = 0;
      });

      state = cloned;
      $("psDuplicateDialog").close();
      syncFormFromState();
      scheduleAutosave();
      toast(`Duplicated payslip for ${newMonth} ${newYear}. Variable items reviewed.`);
    });

    // Logo, Signature & Company Stamp Uploads
    $("psLogoInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      if (!ALLOWED_LOGO_RE.test(f.name || "")) { showAlert("Supported logo formats: PNG, JPG, JPEG, GIF, BMP, WebP."); return; }
      if (f.size > MAX_LOGO_BYTES) { showAlert("Logo file size must be less than 1 MB."); return; }
      showAlert("");
      try {
        pushUndo();
        state.logoDataUrl = await fileToPngDataUrl(f, false);
        syncFormFromState();
        scheduleAutosave();
        toast("Company logo uploaded.");
      } catch (err) { showAlert(err.message); }
    });
    $("psRemoveLogoBtn")?.addEventListener("click", () => { pushUndo(); state.logoDataUrl = null; syncFormFromState(); scheduleAutosave(); });

    $("psUploadSigInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      try { pushUndo(); state.sigDataUrl = await fileToPngDataUrl(f, true); syncFormFromState(); scheduleAutosave(); toast("Signature added."); }
      catch (err) { toast(err.message, "error"); }
    });
    $("psClearSigBtn")?.addEventListener("click", () => { pushUndo(); state.sigDataUrl = null; syncFormFromState(); scheduleAutosave(); });

    $("psUploadStampInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      try { pushUndo(); state.stampDataUrl = await fileToPngDataUrl(f, true); syncFormFromState(); scheduleAutosave(); toast("Company stamp added."); }
      catch (err) { toast(err.message, "error"); }
    });
    $("psClearStampBtn")?.addEventListener("click", () => { pushUndo(); state.stampDataUrl = null; syncFormFromState(); scheduleAutosave(); });

    // Signatory & Notes fields
    bindField("psSignatoryName", "signatoryName");
    bindField("psSignatoryRole", "signatoryRole");
    bindField("psCustomNotes", "customNotes");
    bindField("psFooterNote", "footerNote");

    // Sample, Save Draft, Save History, Reset, Backup JSON, Import JSON
    $("psSampleBtn")?.addEventListener("click", () => {
      pushUndo();
      state = migrateState({
        ...createDefaultState(),
        template: state.template,
        accent: state.accent,
        refNumber: `OS/PS/${state.payYear}/${String(MONTHS.indexOf(state.payMonth) + 1).padStart(2, "0")}/042`,
        payDate: todayISO(),
        footerNote: "This is a system-generated payslip and does not require a physical signature.",
        companyName: "Creative Nerds Digital Pvt. Ltd.",
        companyCountry: "India",
        companyAddress: "402, Trade Tower, Lower Parel",
        companyCity: "Mumbai, Maharashtra 400013",
        empName: "Aarav Kulkarni",
        empId: "CN-EMP-042",
        empEmail: "aarav@example.com",
        paidDays: getWorkingDaysForMonth(),
        lopDays: 0,
        customFields: [
          { id: uid(), label: "Designation", value: "Senior Product Designer" },
          { id: uid(), label: "Department", value: "Creative & Web" },
          { id: uid(), label: "PAN", value: "ABCPK4821F" },
          { id: uid(), label: "UAN", value: "101458923410" },
          { id: uid(), label: "Bank Account No.", value: "XXXX XXXX 4829" },
        ],
        autoEpf: true,
        earnings: [
          { id: uid(), label: "Basic Salary", amount: 42000, mode: "fixed", description: "Core fixed pay" },
          { id: uid(), label: "House Rent Allowance (HRA)", amount: 21000, mode: "formula", formula: "Basic * 50%", description: "50% of Basic (Metro)" },
          { id: uid(), label: "Special Allowance", amount: 17000, mode: "fixed", description: "Balancing allowance" },
          { id: uid(), label: "Performance Bonus", amount: 5000, mode: "fixed", variable: true, description: "Quarterly incentive" },
        ],
        deductions: [
          { id: uid(), label: "Employee Provident Fund (EPF)", amount: 5040, mode: "fixed", description: "12% of Basic" },
          { id: uid(), label: "Professional Tax", amount: 200, mode: "fixed", description: "Maharashtra PT" },
          { id: uid(), label: "Income Tax (TDS)", amount: 4200, mode: "fixed", description: "Monthly TDS" },
        ],
        employerContributions: [
          { id: uid(), label: "Employer PF Contribution", amount: 1800, mode: "fixed" },
        ],
        signatoryName: "Rishabh Sharma",
        signatoryRole: "Director · HR & Payroll",
        logoDataUrl: state.logoDataUrl,
        sigDataUrl: state.sigDataUrl,
        stampDataUrl: state.stampDataUrl,
      });
      syncFormFromState();
      scheduleAutosave();
      toast("Loaded sample Indian salary slip.");
    });

    $("psSaveDraftBtn")?.addEventListener("click", () => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(state));
        saveCurrentPayslipToHistory(true);
        toast("Payslip draft saved locally in your browser.");
      } catch (_) {
        toast("Unable to save draft in browser storage.", "error");
      }
    });

    $("psSaveHistoryBtn")?.addEventListener("click", () => saveCurrentPayslipToHistory(false));

    const doReset = async () => {
      const ok = await confirmAction("Reset Payslip?", "Clear the current payslip form back to defaults? Saved Employee Profiles and History will not be deleted.");
      if (!ok) return;
      pushUndo();
      state = createDefaultState();
      try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
      ["psCtcAnnual", "psCtcBasicPct", "psCtcHraPct", "psCtcEmpPfAnnual", "psCtcOtherEmpAnnual", "psCtcExtraAllowMo", "psCtcBonusAnnual", "psCtcEstDedMo"].forEach((id) => {
        if ($(id)) $(id).value = "";
      });
      showAlert("");
      syncFormFromState();
      toast("Payslip cleared.");
    };
    $("psResetBtn")?.addEventListener("click", doReset);
    $("psResetBottomBtn")?.addEventListener("click", doReset);

    $("psExportJsonBtn")?.addEventListener("click", () => {
      downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }), makePayslipFilename("json"));
      toast("Exported payslip JSON backup.");
    });

    $("psImportJsonInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = "";
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed || !Array.isArray(parsed.earnings)) throw new Error("Invalid payslip JSON file.");
        pushUndo();
        state = migrateState(parsed);
        syncFormFromState();
        scheduleAutosave();
        toast("Payslip restored from JSON backup.");
      } catch (err) { toast(err.message || "Could not import JSON file.", "error"); }
    });

    // Undo / Redo Buttons & Shortcuts
    $("psUndoBtn")?.addEventListener("click", doUndo);
    $("psRedoBtn")?.addEventListener("click", doRedo);
    document.addEventListener("keydown", (e) => {
      const active = document.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); doRedo(); }
    });

    // Print, CSV, Excel, PDF & Sign in Open Sign
    $("psPrintBtn")?.addEventListener("click", () => window.print());
    $("psExportCsvBtn")?.addEventListener("click", exportSalaryCsv);
    $("psExportExcelBtn")?.addEventListener("click", exportSalaryExcel);

    const doDownloadPdf = async (triggerBtn) => {
      if (!validateDays()) return;
      triggerBtn.disabled = true;
      const origTxt = triggerBtn.textContent;
      try {
        const bytes = await generatePayslipPdfBytes();
        const fname = makePayslipFilename("pdf");
        downloadBlob(new Blob([bytes], { type: "application/pdf" }), fname);
        saveCurrentPayslipToHistory(true);
        toast(`Payslip PDF downloaded (${fname}).`);
      } catch (err) {
        toast(err.message || "Unable to generate payslip PDF.", "error");
      } finally {
        triggerBtn.disabled = false;
        if (origTxt) triggerBtn.textContent = origTxt;
      }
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
        sessionStorage.setItem(
          "opensign:generatedInvoicePdf",
          JSON.stringify({ fileName: makePayslipFilename("pdf"), base64: btoa(bin) })
        );
        window.location.href = "index.html?loadInvoice=1";
      } catch (_) {
        toast("Unable to open payslip in Open Sign PDF editor.", "error");
        btn.disabled = false;
      }
    });

    initSignatureModal();

    // Restore backward-compatible saved draft if present
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.earnings) && parsed.earnings.length) {
          state = migrateState(parsed);
        }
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
  }

  init();
})();

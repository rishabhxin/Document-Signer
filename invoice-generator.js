(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  /* ---------- Storage Keys (Preserving Existing DRAFT_KEY & Handoff Keys) ---------- */
  const DRAFT_KEY = "opensign:invoiceDraftV1";
  const HISTORY_KEY = "opensign:invoiceHistoryV1";
  const CLIENTS_KEY = "opensign:invoiceClientsV1";
  const PRODUCTS_KEY = "opensign:invoiceProductsV1";
  const COMPANY_KEY = "opensign:invoiceCompanyV1";
  const NUM_CFG_KEY = "opensign:invoiceNumCfgV1";

  const INDIAN_STATES = [
    "27 - Maharashtra", "29 - Karnataka", "07 - Delhi", "33 - Tamil Nadu",
    "24 - Gujarat", "36 - Telangana", "19 - West Bengal", "09 - Uttar Pradesh",
    "08 - Rajasthan", "06 - Haryana", "32 - Kerala", "23 - Madhya Pradesh",
    "03 - Punjab", "37 - Andhra Pradesh", "10 - Bihar", "21 - Odisha",
    "18 - Assam", "22 - Chhattisgarh", "20 - Jharkhand", "05 - Uttarakhand",
    "02 - Himachal Pradesh", "30 - Goa", "04 - Chandigarh", "01 - Jammu & Kashmir",
    "34 - Puducherry", "16 - Tripura", "17 - Meghalaya", "14 - Manipur",
    "13 - Nagaland", "12 - Arunachal Pradesh", "15 - Mizoram", "11 - Sikkim",
    "35 - Andaman & Nicobar Islands", "26 - Dadra & Nagar Haveli and Daman & Diu",
    "38 - Ladakh", "31 - Lakshadweep", "97 - Other Territory / International",
  ];

  const CURRENCIES = {
    INR: { symbol: "₹", pdfSymbol: "Rs. ", name: "Rupees", sub: "Paise", indianNum: true },
    USD: { symbol: "$", pdfSymbol: "$", name: "Dollars", sub: "Cents", indianNum: false },
    EUR: { symbol: "€", pdfSymbol: "EUR ", name: "Euros", sub: "Cents", indianNum: false },
    GBP: { symbol: "£", pdfSymbol: "GBP ", name: "Pounds", sub: "Pence", indianNum: false },
    AED: { symbol: "AED ", pdfSymbol: "AED ", name: "Dirhams", sub: "Fils", indianNum: false },
    SGD: { symbol: "S$", pdfSymbol: "S$", name: "Singapore Dollars", sub: "Cents", indianNum: false },
    AUD: { symbol: "A$", pdfSymbol: "A$", name: "Australian Dollars", sub: "Cents", indianNum: false },
    CAD: { symbol: "C$", pdfSymbol: "C$", name: "Canadian Dollars", sub: "Cents", indianNum: false },
  };

  const BRAND_SWATCHES = [
    { name: "Lavender", hex: "#8176D9" },
    { name: "Inkwell", hex: "#191925" },
    { name: "Mint Teal", hex: "#31B995" },
    { name: "Blue", hex: "#056CB8" },
    { name: "Slate", hex: "#475569" },
    { name: "Coral", hex: "#C85A64" },
  ];

  const UNITS = ["pcs", "hrs", "days", "nos", "mo", "kg", "pkg", "service"];

  const TERM_PRESETS = {
    standard: "Payment is due within 15 days from the invoice date. Quote the invoice number on your bank transfer or UPI reference.",
    freelance: "50% advance due upon confirmation and balance due upon delivery. Late payments beyond 15 days may attract 1.5% monthly interest.",
    gst: "Certified that the particulars given above are true and correct. Subject to local jurisdiction. E. & O.E.",
  };

  const TEMPLATES_META = [
    { id: "minimal", name: "Minimal", desc: "Light borders, clean grid" },
    { id: "professional", name: "Professional", desc: "Accent top rule, structured" },
    { id: "modern", name: "Modern", desc: "Lavender header band" },
    { id: "corporate", name: "Corporate", desc: "Dark ink header, formal" },
    { id: "premium", name: "Premium", desc: "Framed executive layout" },
  ];

  const SVG_GRIP = `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="4" r="1.1"/><circle cx="10.5" cy="4" r="1.1"/><circle cx="5.5" cy="8" r="1.1"/><circle cx="10.5" cy="8" r="1.1"/><circle cx="5.5" cy="12" r="1.1"/><circle cx="10.5" cy="12" r="1.1"/></svg>`;
  const SVG_DUP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  const SVG_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>`;
  const SVG_UP = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>`;
  const SVG_DOWN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`;

  let nextId = 100;
  const uid = () => nextId++;

  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const addDaysISO = (isoStr, days) => {
    const base = isoStr ? new Date(isoStr + "T00:00:00") : new Date();
    if (Number.isNaN(base.getTime())) return todayISO();
    base.setDate(base.getDate() + Number(days || 0));
    return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
  };

  const fmtDisplayDate = (isoStr) => {
    if (!isoStr) return "—";
    const parts = isoStr.split("-");
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoStr;
  };

  /* ---------- Numbering Config & Saved Business Defaults ---------- */
  function getNumConfig() {
    try {
      const parsed = JSON.parse(localStorage.getItem(NUM_CFG_KEY) || "null");
      if (parsed && typeof parsed.prefix === "string") {
        return { prefix: parsed.prefix, nextNum: Math.max(1, parseInt(parsed.nextNum, 10) || 1) };
      }
    } catch (_) {}
    return { prefix: `INV-${new Date().getFullYear()}-`, nextNum: 1 };
  }

  function setNumConfig(cfg) {
    localStorage.setItem(NUM_CFG_KEY, JSON.stringify(cfg));
  }

  function formatInvoiceNumber(cfg) {
    return `${cfg.prefix}${String(cfg.nextNum).padStart(3, "0")}`;
  }

  function loadSavedBizDefaults() {
    try { return JSON.parse(localStorage.getItem(COMPANY_KEY) || "null"); } catch (_) { return null; }
  }

  function normalizeItem(raw) {
    return {
      id: raw?.id || uid(),
      name: String(raw?.name ?? ""),
      desc: String(raw?.desc ?? ""),
      hsn: String(raw?.hsn ?? ""),
      qty: raw?.qty === "" ? "" : Math.max(0, Number(raw?.qty ?? 1)),
      unit: UNITS.includes(raw?.unit) ? raw.unit : "pcs",
      rate: raw?.rate === "" ? "" : Math.max(0, Number(raw?.rate ?? 0)),
      discVal: raw?.discVal === "" ? "" : Math.max(0, Number(raw?.discVal ?? 0)),
      discType: raw?.discType === "flat" ? "flat" : "pct",
      tax: raw?.tax === "" ? "" : Math.max(0, Math.min(100, Number(raw?.tax ?? 18))),
    };
  }

  function createDefaultState(applyBiz = true) {
    const issue = todayISO();
    const biz = applyBiz ? loadSavedBizDefaults() : null;
    const numCfg = getNumConfig();

    return {
      historyId: null,
      status: "draft", // draft | sent | paid | cancelled
      docType: "TAX INVOICE",
      currency: "INR",
      taxMode: "gst", // gst | simple | none
      template: "professional", // minimal | professional | modern | corporate | premium
      accent: "#8176D9",
      logoPos: "left",
      fontFamily: "Inter",
      tableStyle: "clean",
      sigPos: "right",
      footerText: "",
      showHsn: true,
      taxInclusive: false,
      showShipTo: false,
      roundOff: true,
      logoDataUrl: biz?.logoDataUrl || null,
      stampDataUrl: biz?.stampDataUrl || null,
      sellerName: biz?.sellerName || "",
      sellerGstin: biz?.sellerGstin || "",
      sellerPan: biz?.sellerPan || "",
      sellerState: biz?.sellerState || "27 - Maharashtra",
      sellerEmail: biz?.sellerEmail || "",
      sellerPhone: biz?.sellerPhone || "",
      sellerWebsite: biz?.sellerWebsite || "",
      sellerAddress: biz?.sellerAddress || "",
      clientName: "",
      clientCompany: "",
      clientGstin: "",
      placeOfSupply: biz?.sellerState || "27 - Maharashtra",
      clientEmail: "",
      clientPhone: "",
      clientAddress: "",
      shipToAddress: "",
      invoiceNum: formatInvoiceNumber(numCfg),
      issueDate: issue,
      paymentTerms: "15",
      dueDate: addDaysISO(issue, 15),
      poNumber: "",
      refNumber: "",
      items: [normalizeItem({ id: uid(), name: "", desc: "", hsn: "", qty: 1, unit: "pcs", rate: "", discVal: "", discType: "pct", tax: 18 })],
      discountVal: "",
      discountType: "pct",
      shipping: "",
      additionalCharges: "",
      amountPaid: "",
      payments: [],
      upiId: biz?.upiId || "",
      bankName: biz?.bankName || "",
      accountNo: biz?.accountNo || "",
      ifsc: biz?.ifsc || "",
      payInstructions: biz?.payInstructions || "",
      signatoryName: biz?.signatoryName || "",
      signatoryRole: biz?.signatoryRole || "",
      sigDataUrl: biz?.sigDataUrl || null,
      notes: "",
      terms: "",
    };
  }

  function migrateState(raw) {
    const def = createDefaultState(false);
    const m = { ...def, ...(raw || {}) };
    // Map legacy template names gracefully
    if (m.template === "classic") m.template = "professional";
    if (m.template === "spreadsheet") m.template = "corporate";
    if (raw?.sellerContact && !raw?.sellerEmail && !raw?.sellerPhone) {
      if (raw.sellerContact.includes("@")) m.sellerEmail = raw.sellerContact;
      else m.sellerPhone = raw.sellerContact;
    }
    if (raw?.clientContact && !raw?.clientEmail && !raw?.clientPhone) {
      if (raw.clientContact.includes("@")) m.clientEmail = raw.clientContact;
      else m.clientPhone = raw.clientContact;
    }
    m.items = (Array.isArray(raw?.items) && raw.items.length ? raw.items : def.items).map(normalizeItem);
    m.payments = Array.isArray(raw?.payments) ? raw.payments : [];
    return m;
  }

  let state = createDefaultState(true);
  let activeTab = "overview";
  let previewZoom = 1.0;
  let undoStack = [];
  let redoStack = [];
  let autosaveTimer = null;
  let editingClientId = null;
  let editingProdId = null;
  let payingHistoryId = null;

  /* ---------- Toast & Confirm ---------- */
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

  function confirmAction(title, msg) {
    const dlg = $("ivConfirmDialog");
    if (!dlg) return Promise.resolve(window.confirm(msg));
    $("ivConfirmTitle").textContent = title;
    $("ivConfirmMsg").textContent = msg;
    return new Promise((resolve) => {
      const ok = $("ivConfirmOk"), cancel = $("ivConfirmCancel"), top = $("ivConfirmCloseTop");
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

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;").replace(/\x27/g, "&#39;");
  }

  function initialsOf(name) {
    const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
    return parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : (parts[0]?.slice(0, 2) || "CL").toUpperCase();
  }

  /* ---------- Decimal-Safe Currency & Words ---------- */
  const toCents = (n) => Math.round((Number(n) || 0) * 100);
  const fromCents = (c) => Math.round(c) / 100;

  function fmtMoney(amount, currencyCode, forPdf = false) {
    const cur = CURRENCIES[currencyCode] || CURRENCIES.INR;
    const n = Number(amount) || 0;
    const abs = Math.abs(n);
    const [intPart, decPart] = abs.toFixed(2).split(".");
    const grouped = cur.indianNum
      ? (intPart.length <= 3 ? intPart : `${intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${intPart.slice(-3)}`)
      : intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return `${n < 0 ? "-" : ""}${forPdf ? cur.pdfSymbol : cur.symbol}${grouped}.${decPart}`;
  }

  const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const twoDigitsToWords = (n) => (n < 20 ? ONES[n] : (n % 10 ? `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}` : TENS[Math.floor(n / 10)]));
  const threeDigitsToWords = (n) => {
    const h = Math.floor(n / 100), rem = n % 100;
    return h && rem ? `${ONES[h]} Hundred ${twoDigitsToWords(rem)}` : h ? `${ONES[h]} Hundred` : twoDigitsToWords(rem);
  };
  function intToWordsIndian(num) {
    if (num === 0) return "Zero";
    const p = [];
    const cr = Math.floor(num / 10000000); num %= 10000000;
    const lk = Math.floor(num / 100000); num %= 100000;
    const th = Math.floor(num / 1000); num %= 1000;
    if (cr) p.push(`${threeDigitsToWords(cr)} Crore`);
    if (lk) p.push(`${twoDigitsToWords(lk)} Lakh`);
    if (th) p.push(`${twoDigitsToWords(th)} Thousand`);
    if (num) p.push(threeDigitsToWords(num));
    return p.join(" ");
  }
  function intToWordsIntl(num) {
    if (num === 0) return "Zero";
    const scales = ["", "Thousand", "Million", "Billion"];
    const p = []; let idx = 0;
    while (num > 0 && idx < scales.length) {
      const c = num % 1000;
      if (c) p.unshift(scales[idx] ? `${threeDigitsToWords(c)} ${scales[idx]}` : threeDigitsToWords(c));
      num = Math.floor(num / 1000); idx++;
    }
    return p.join(" ");
  }
  function amountInWords(amount, currencyCode) {
    const cur = CURRENCIES[currencyCode] || CURRENCIES.INR;
    const abs = Math.max(0, Number(amount) || 0);
    const whole = Math.floor(abs), frac = Math.round((abs - whole) * 100);
    const words = cur.indianNum ? intToWordsIndian(whole) : intToWordsIntl(whole);
    const prefix = cur.indianNum ? "Indian Rupees " : `${cur.name} `;
    return frac > 0 ? `${prefix}${words} and ${twoDigitsToWords(frac)} ${cur.sub} Only` : `${prefix}${words} Only`;
  }

  /* =========================================================
     CENTRALIZED DECIMAL-SAFE INVOICE CALCULATION ENGINE
     ========================================================= */
  function calculateTotalsFor(st = state) {
    const isGst = st.taxMode === "gst";
    const isNoTax = st.taxMode === "none";
    const isIntraState = isGst && st.sellerState === st.placeOfSupply;

    let rawSubtotalCents = 0;
    let itemDiscountsCents = 0;
    let totalLineTaxCents = 0;

    const lineCalcs = (st.items || []).map((it) => {
      const qty = Math.max(0, Number(it.qty) || 0);
      const rate = Math.max(0, Number(it.rate) || 0);
      const taxPct = isNoTax ? 0 : Math.max(0, Math.min(100, Number(it.tax) || 0));
      const grossBeforeDisc = qty * rate;

      const dVal = Math.max(0, Number(it.discVal) || 0);
      const itemDisc = it.discType === "flat" ? Math.min(grossBeforeDisc, dVal) : (grossBeforeDisc * Math.min(100, dVal)) / 100;
      const afterItemDisc = Math.max(0, grossBeforeDisc - itemDisc);

      let taxableAmt = afterItemDisc;
      let taxAmt = 0;
      if (taxPct > 0) {
        if (st.taxInclusive) {
          taxableAmt = afterItemDisc / (1 + taxPct / 100);
          taxAmt = afterItemDisc - taxableAmt;
        } else {
          taxAmt = (taxableAmt * taxPct) / 100;
        }
      }

      const taxableCents = toCents(taxableAmt);
      const taxCents = toCents(taxAmt);
      const discCents = toCents(itemDisc);
      rawSubtotalCents += taxableCents;
      itemDiscountsCents += discCents;
      totalLineTaxCents += taxCents;

      return {
        ...it,
        qty, rate, taxPct,
        itemDiscount: fromCents(discCents),
        taxable: fromCents(taxableCents),
        taxAmt: fromCents(taxCents),
        lineTotal: fromCents(taxableCents + taxCents),
      };
    });

    const rawSubtotal = fromCents(rawSubtotalCents);
    const invDiscInput = Math.max(0, Number(st.discountVal) || 0);
    const invDiscountCents = st.discountType === "flat"
      ? Math.min(rawSubtotalCents, toCents(invDiscInput))
      : toCents((rawSubtotal * Math.min(100, invDiscInput)) / 100);

    const discFactor = rawSubtotalCents > 0 ? Math.max(0, (rawSubtotalCents - invDiscountCents) / rawSubtotalCents) : 1;
    const totalTaxCents = Math.round(totalLineTaxCents * discFactor);
    const cgstCents = isGst && isIntraState ? Math.round(totalTaxCents / 2) : 0;
    const sgstCents = isGst && isIntraState ? totalTaxCents - cgstCents : 0;
    const igstCents = isGst && !isIntraState ? totalTaxCents : 0;

    const shippingCents = toCents(Math.max(0, Number(st.shipping) || 0));
    const additionalCents = toCents(Math.max(0, Number(st.additionalCharges) || 0));
    const unroundedCents = Math.max(0, rawSubtotalCents - invDiscountCents + totalTaxCents + shippingCents + additionalCents);
    const grandTotalCents = st.roundOff ? Math.round(unroundedCents / 100) * 100 : unroundedCents;
    const roundOffCents = grandTotalCents - unroundedCents;

    const amountPaidCents = toCents(Math.max(0, Number(st.amountPaid) || 0));
    const balanceDueCents = Math.max(0, grandTotalCents - amountPaidCents);

    return {
      isGst, isNoTax, isIntraState, lineCalcs,
      subtotal: fromCents(rawSubtotalCents),
      itemDiscounts: fromCents(itemDiscountsCents),
      discountAmt: fromCents(invDiscountCents),
      totalTax: fromCents(totalTaxCents),
      cgst: fromCents(cgstCents),
      sgst: fromCents(sgstCents),
      igst: fromCents(igstCents),
      shipping: fromCents(shippingCents),
      additionalCharges: fromCents(additionalCents),
      roundOffDelta: fromCents(roundOffCents),
      grandTotal: fromCents(grandTotalCents),
      amountPaid: fromCents(amountPaidCents),
      balanceDue: fromCents(balanceDueCents),
    };
  }

  const calculateTotals = () => calculateTotalsFor(state);

  function computeInvoiceStatus(rec, calc) {
    if (rec.status === "cancelled") return { key: "cancelled", label: "Cancelled", pill: "is-neutral" };
    if (calc.grandTotal > 0 && calc.balanceDue <= 0) return { key: "paid", label: "Paid", pill: "is-mint" };
    if (calc.amountPaid > 0 && calc.balanceDue > 0) return { key: "partial", label: "Partially Paid", pill: "is-lavender" };
    if (rec.status === "draft") return { key: "draft", label: "Draft", pill: "is-neutral" };
    if (rec.dueDate && rec.dueDate < todayISO() && calc.balanceDue > 0) return { key: "overdue", label: "Overdue", pill: "is-danger" };
    return { key: "sent", label: "Sent", pill: "is-warn" };
  }

  /* ---------- Local Storage Helpers ---------- */
  const getHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_) { return []; } };
  const setHistory = (arr) => { localStorage.setItem(HISTORY_KEY, JSON.stringify(arr)); updateNavCounts(); };
  const getClients = () => { try { return JSON.parse(localStorage.getItem(CLIENTS_KEY) || "[]"); } catch (_) { return []; } };
  const setClients = (arr) => { localStorage.setItem(CLIENTS_KEY, JSON.stringify(arr)); updateNavCounts(); };
  const getProducts = () => { try { return JSON.parse(localStorage.getItem(PRODUCTS_KEY) || "[]"); } catch (_) { return []; } };
  const setProducts = (arr) => { localStorage.setItem(PRODUCTS_KEY, JSON.stringify(arr)); updateNavCounts(); };

  function updateNavCounts() {
    if ($("ivTabClientCount")) $("ivTabClientCount").textContent = String(getClients().length);
    if ($("ivTabProdCount")) $("ivTabProdCount").textContent = String(getProducts().length);
    if ($("ivTabHistCount")) $("ivTabHistCount").textContent = String(getHistory().length);
    refreshQuickDropdowns();
  }

  function refreshQuickDropdowns() {
    const clSel = $("ivQuickLoadClient");
    if (clSel) {
      const cls = getClients();
      clSel.innerHTML = `<option value="">Select Client (${cls.length})...</option>`;
      cls.forEach((c) => {
        const o = document.createElement("option");
        o.value = c.clientId;
        o.textContent = c.company ? `${c.name} — ${c.company}` : c.name;
        clSel.appendChild(o);
      });
    }
    const prSel = $("ivQuickAddProd");
    if (prSel) {
      const prods = getProducts();
      prSel.innerHTML = `<option value="">Insert Product (${prods.length})...</option>`;
      prods.forEach((p) => {
        const o = document.createElement("option");
        o.value = p.prodId;
        o.textContent = `${p.name} (${fmtMoney(p.price, state.currency)})`;
        prSel.appendChild(o);
      });
    }
  }

  /* ---------- Undo / Redo & Autosave ---------- */
  function pushUndo() {
    try { undoStack.push(JSON.stringify(state)); if (undoStack.length > 30) undoStack.shift(); redoStack = []; updateUndoBtns(); } catch (_) {}
  }
  function updateUndoBtns() {
    if ($("ivUndoBtn")) $("ivUndoBtn").disabled = undoStack.length === 0;
    if ($("ivRedoBtn")) $("ivRedoBtn").disabled = redoStack.length === 0;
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
        const st = $("ivAutosaveStatus");
        if (st) {
          const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          st.innerHTML = `<span class="iv-dot-live" aria-hidden="true"></span><span>Saved ${t}</span>`;
        }
      } catch (_) {}
    }, 500);
  }

  /* ---------- Tab Navigation ---------- */
  function switchTab(tabName) {
    const allowed = ["overview", "create", "clients", "products", "history"];
    if (!allowed.includes(tabName)) tabName = "overview";
    activeTab = tabName;

    document.querySelectorAll("[data-iv-tab]").forEach((b) => {
      const on = b.dataset.ivTab === tabName;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", String(on));
    });

    const map = {
      overview: "ivViewOverview",
      create: "ivViewCreate",
      clients: "ivViewClients",
      products: "ivViewProducts",
      history: "ivViewHistory",
    };
    Object.entries(map).forEach(([k, id]) => { if ($(id)) $(id).hidden = k !== tabName; });

    if (tabName === "overview") renderOverview();
    else if (tabName === "create") renderPreview();
    else if (tabName === "clients") renderClientsView();
    else if (tabName === "products") renderProductsView();
    else if (tabName === "history") renderHistoryView();
  }

  /* =========================================================
     VIEW 1: OVERVIEW DASHBOARD (100% REAL DATA)
     ========================================================= */
  function renderOverview() {
    const hist = getHistory();
    const clients = getClients();
    let paidCnt = 0, pendCnt = 0, totalRev = 0, totalPendingAmt = 0;

    const enriched = hist.map((rec) => {
      const m = migrateState(rec);
      const calc = calculateTotalsFor(m);
      const st = computeInvoiceStatus(m, calc);
      if (st.key === "paid") paidCnt++;
      else if (st.key !== "cancelled") { pendCnt++; totalPendingAmt += calc.balanceDue; }
      if (st.key !== "cancelled") totalRev += calc.amountPaid > 0 ? calc.amountPaid : (st.key === "paid" ? calc.grandTotal : 0);
      return { rec: m, calc, st };
    });

    $("ivKpiTotalVal").textContent = String(hist.length);
    $("ivKpiTotalPill").textContent = hist.length ? `${hist.length} saved` : "Empty";
    $("ivKpiTotalMeta").textContent = hist.length ? "Stored locally" : "Create your first invoice";

    $("ivKpiPaidVal").textContent = String(paidCnt);
    const pctPaid = hist.length ? Math.round((paidCnt / hist.length) * 100) : 0;
    $("ivKpiPaidMeta").textContent = `${pctPaid}% paid`;

    $("ivKpiPendVal").textContent = String(pendCnt);
    $("ivKpiPendPill").className = `iv-pill ${pendCnt > 0 ? "is-warn" : "is-neutral"}`;
    $("ivKpiPendMeta").textContent = `${fmtMoney(totalPendingAmt, state.currency)} balance due`;

    $("ivKpiRevVal").textContent = fmtMoney(totalRev, state.currency);
    $("ivKpiRevMeta").textContent = totalRev > 0 ? "Collected payments" : "No payments recorded";

    // Active Draft Banner
    const draftP = calculateTotals();
    const draftRow = $("ivOvDraftRow");
    if (state.clientName.trim() || draftP.grandTotal > 0) {
      draftRow.hidden = false;
      draftRow.innerHTML = `
        <div class="iv-list-row" style="padding:10px 12px;border-radius:10px;background:var(--iv-accent-soft);border:1px solid rgba(129,118,217,0.3)">
          <div class="iv-row-main">
            <span class="iv-avatar" style="background:#fff">${esc(initialsOf(state.clientName || "DR"))}</span>
            <div class="iv-row-text">
              <strong>Current Draft: ${esc(state.invoiceNum || "Untitled")}</strong>
              <span>${esc(state.clientName || "No client")} · ${fmtMoney(draftP.grandTotal, state.currency)}</span>
            </div>
          </div>
          <button type="button" class="iv-btn sm primary" id="ivOvResumeBtn">Resume</button>
        </div>
      `;
      $("ivOvResumeBtn").addEventListener("click", () => switchTab("create"));
    } else {
      draftRow.hidden = true;
      draftRow.innerHTML = "";
    }

    // Recent Invoices
    const recEl = $("ivOvRecentList");
    if (!enriched.length) {
      recEl.innerHTML = `
        <div class="iv-empty">
          <strong>No invoices saved yet.</strong>
          <p>Create an invoice or load a sample to track billing and payments here.</p>
          <button type="button" class="iv-btn sm primary" id="ivOvEmptyCreate">Create Invoice</button>
        </div>
      `;
      $("ivOvEmptyCreate").addEventListener("click", () => switchTab("create"));
    } else {
      recEl.innerHTML = `<div class="iv-list-rows"></div>`;
      const box = recEl.querySelector(".iv-list-rows");
      enriched.slice(0, 5).forEach(({ rec, calc, st }) => {
        const row = document.createElement("div");
        row.className = "iv-list-row";
        row.innerHTML = `
          <div class="iv-row-main">
            <span class="iv-avatar">${esc(initialsOf(rec.clientName || rec.clientCompany))}</span>
            <div class="iv-row-text">
              <strong>${esc(rec.invoiceNum)} · ${esc(rec.clientName || rec.clientCompany || "Client")}</strong>
              <span>Due ${fmtDisplayDate(rec.dueDate)} · ${fmtMoney(calc.grandTotal, rec.currency)}</span>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0">
            <span class="iv-pill ${st.pill}">${esc(st.label)}</span>
            <button type="button" class="iv-btn sm">Open</button>
          </div>
        `;
        row.querySelector("button").addEventListener("click", () => loadHistoryIntoEditor(rec.historyId));
        box.appendChild(row);
      });
    }

    // Recent Clients
    const clEl = $("ivOvClientsList");
    if (!clients.length) {
      clEl.innerHTML = `<div class="iv-empty"><strong>No saved clients yet.</strong><p>Save clients to auto-fill billing details on future invoices.</p></div>`;
    } else {
      clEl.innerHTML = `<div class="iv-list-rows"></div>`;
      const box = clEl.querySelector(".iv-list-rows");
      clients.slice(0, 4).forEach((c) => {
        const row = document.createElement("div");
        row.className = "iv-list-row";
        row.innerHTML = `
          <div class="iv-row-main">
            <span class="iv-avatar">${esc(initialsOf(c.name))}</span>
            <div class="iv-row-text">
              <strong>${esc(c.name)}</strong>
              <span>${esc(c.company || c.email || c.phone || "Client")}</span>
            </div>
          </div>
          <button type="button" class="iv-btn sm soft">New Invoice</button>
        `;
        row.querySelector("button").addEventListener("click", () => { loadClientIntoState(c); switchTab("create"); });
        box.appendChild(row);
      });
    }

    // Templates Quick Launcher
    const tplEl = $("ivOvTemplatesList");
    tplEl.innerHTML = "";
    TEMPLATES_META.forEach((t) => {
      const row = document.createElement("div");
      row.className = "iv-list-row";
      row.innerHTML = `
        <div class="iv-row-text"><strong>${esc(t.name)}</strong><span>${esc(t.desc)}</span></div>
        <button type="button" class="iv-btn sm">Use</button>
      `;
      row.querySelector("button").addEventListener("click", () => {
        state.template = t.id;
        syncFormFromState();
        switchTab("create");
      });
      tplEl.appendChild(row);
    });
  }

  /* =========================================================
     VIEW 3: CLIENTS DIRECTORY
     ========================================================= */
  function renderClientsView() {
    const all = getClients();
    const hist = getHistory().map((h) => ({ rec: migrateState(h), calc: calculateTotalsFor(migrateState(h)) }));
    const q = ($("ivClientSearch")?.value || "").trim().toLowerCase();
    const sortBy = $("ivClientSort")?.value || "recent";

    let list = all.map((c) => {
      const invs = hist.filter(({ rec }) => (rec.clientName || "").toLowerCase() === (c.name || "").toLowerCase());
      const outstanding = invs.reduce((acc, x) => acc + (x.rec.status === "cancelled" ? 0 : x.calc.balanceDue), 0);
      return { c, count: invs.length, outstanding };
    }).filter(({ c }) => !q || `${c.name} ${c.company} ${c.email} ${c.phone}`.toLowerCase().includes(q));

    if (sortBy === "name_asc") list.sort((a, b) => (a.c.name || "").localeCompare(b.c.name || ""));
    else if (sortBy === "outstanding_desc") list.sort((a, b) => b.outstanding - a.outstanding);
    else list.sort((a, b) => (b.c.savedAt || 0) - (a.c.savedAt || 0));

    const wrap = $("ivClientsTableWrap");
    if (!list.length) {
      wrap.innerHTML = `<div class="iv-empty"><strong>${all.length ? "No matching clients." : "No clients added yet."}</strong><p>Add clients to reuse billing addresses, GSTINs, and contacts.</p>${!all.length ? `<button type="button" class="iv-btn sm primary" id="ivClEmptyAdd">+ Add Client</button>` : ""}</div>`;
      $("ivClEmptyAdd")?.addEventListener("click", () => openClientModal(null));
      return;
    }

    wrap.innerHTML = `
      <div class="iv-table-wrap">
        <table class="iv-table">
          <thead><tr><th>Client</th><th>Company</th><th>Email / Phone</th><th class="num">Invoices</th><th class="num">Outstanding</th><th class="num">Actions</th></tr></thead>
          <tbody id="ivClTbody"></tbody>
        </table>
      </div>
    `;
    const tbody = $("ivClTbody");
    list.forEach(({ c, count, outstanding }) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td data-label="Client"><div class="iv-row-main"><span class="iv-avatar">${esc(initialsOf(c.name))}</span><strong>${esc(c.name)}</strong></div></td>
        <td data-label="Company">${esc(c.company || "—")}</td>
        <td data-label="Contact">${esc([c.email, c.phone].filter(Boolean).join(" · ") || "—")}</td>
        <td data-label="Invoices" class="num">${count}</td>
        <td data-label="Outstanding" class="num"><strong>${fmtMoney(outstanding, state.currency)}</strong></td>
        <td data-label="Actions" class="num">
          <div class="iv-row-acts">
            <button type="button" class="iv-btn sm soft" data-cl-inv>Create Invoice</button>
            <button type="button" class="iv-btn sm" data-cl-edit>Edit</button>
            <button type="button" class="iv-btn sm danger" data-cl-del>Delete</button>
          </div>
        </td>
      `;
      tr.querySelector("[data-cl-inv]").addEventListener("click", () => { loadClientIntoState(c); switchTab("create"); toast(`Loaded ${c.name}.`); });
      tr.querySelector("[data-cl-edit]").addEventListener("click", () => openClientModal(c));
      tr.querySelector("[data-cl-del]").addEventListener("click", async () => {
        const ok = await confirmAction("Delete Client?", `Delete ${c.name} from your local client directory?`);
        if (!ok) return;
        setClients(getClients().filter((x) => x.clientId !== c.clientId));
        renderClientsView();
        toast("Client deleted.");
      });
      tbody.appendChild(tr);
    });
  }

  function openClientModal(c = null) {
    editingClientId = c ? c.clientId : null;
    $("ivClientModalTitle").textContent = c ? `Edit Client: ${c.name}` : "Add Client";
    $("ivClName").value = c?.name || "";
    $("ivClCompany").value = c?.company || "";
    $("ivClEmail").value = c?.email || "";
    $("ivClPhone").value = c?.phone || "";
    $("ivClGstin").value = c?.gstin || "";
    $("ivClSupply").value = c?.placeOfSupply || state.sellerState;
    $("ivClAddress").value = c?.address || "";
    $("ivClientModal").showModal();
  }

  function loadClientIntoState(c) {
    pushUndo();
    state.clientName = c.name || "";
    state.clientCompany = c.company || "";
    state.clientEmail = c.email || "";
    state.clientPhone = c.phone || "";
    state.clientGstin = c.gstin || "";
    state.placeOfSupply = c.placeOfSupply || state.sellerState;
    state.clientAddress = c.address || "";
    syncFormFromState();
    scheduleAutosave();
  }

  /* =========================================================
     VIEW 4: PRODUCTS & SERVICES LIBRARY
     ========================================================= */
  function renderProductsView() {
    const all = getProducts();
    const q = ($("ivProdSearch")?.value || "").trim().toLowerCase();
    const list = all.filter((p) => !q || `${p.name} ${p.sku} ${p.desc}`.toLowerCase().includes(q));
    const wrap = $("ivProdGridWrap");

    if (!list.length) {
      wrap.innerHTML = `<div class="iv-empty"><strong>${all.length ? "No matching products." : "No saved products or services yet."}</strong><p>Save common items with price, unit, SKU/HSN, and tax rate.</p>${!all.length ? `<button type="button" class="iv-btn sm primary" id="ivPrEmptyAdd">+ Add Product</button>` : ""}</div>`;
      $("ivPrEmptyAdd")?.addEventListener("click", () => openProductModal(null));
      return;
    }

    wrap.innerHTML = `<div class="iv-prod-grid" id="ivProdGrid"></div>`;
    const grid = $("ivProdGrid");
    list.forEach((p) => {
      const card = document.createElement("article");
      card.className = "iv-prod-card";
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
          <div><h3>${esc(p.name)}</h3><span style="font-size:11.5px;color:var(--iv-muted)">${esc(p.sku ? `SKU/HSN: ${p.sku}` : p.unit)}</span></div>
          <span class="iv-pill is-lavender">${fmtMoney(p.price, state.currency)} / ${esc(p.unit)}</span>
        </div>
        ${p.desc ? `<p style="margin:0;font-size:12px;color:var(--iv-text-2)">${esc(p.desc)}</p>` : ""}
        <div class="iv-prod-foot">
          <button type="button" class="iv-btn sm soft" data-pr-add>Add to Invoice</button>
          <div class="iv-row-acts">
            <button type="button" class="iv-btn sm" data-pr-edit>Edit</button>
            <button type="button" class="iv-btn sm" data-pr-dup>Duplicate</button>
            <button type="button" class="iv-btn sm danger" data-pr-del>Delete</button>
          </div>
        </div>
      `;
      card.querySelector("[data-pr-add]").addEventListener("click", () => {
        pushUndo();
        state.items.push(normalizeItem({ id: uid(), name: p.name, desc: p.desc, hsn: p.sku, qty: 1, unit: p.unit, rate: p.price, tax: p.tax }));
        renderItemsEditor(); renderPreview(); scheduleAutosave();
        switchTab("create");
        toast(`Added "${p.name}" to invoice.`);
      });
      card.querySelector("[data-pr-edit]").addEventListener("click", () => openProductModal(p));
      card.querySelector("[data-pr-dup]").addEventListener("click", () => {
        const prods = getProducts();
        prods.unshift({ ...p, prodId: `prod_${Date.now()}`, name: `${p.name} (Copy)` });
        setProducts(prods); renderProductsView(); toast("Product duplicated.");
      });
      card.querySelector("[data-pr-del]").addEventListener("click", async () => {
        const ok = await confirmAction("Delete Product?", `Remove "${p.name}" from your library?`);
        if (!ok) return;
        setProducts(getProducts().filter((x) => x.prodId !== p.prodId));
        renderProductsView(); toast("Product deleted.");
      });
      grid.appendChild(card);
    });
  }

  function openProductModal(p = null) {
    editingProdId = p ? p.prodId : null;
    $("ivProdModalTitle").textContent = p ? `Edit: ${p.name}` : "Add Product / Service";
    $("ivPrName").value = p?.name || "";
    $("ivPrSku").value = p?.sku || "";
    $("ivPrDesc").value = p?.desc || "";
    $("ivPrUnit").value = p?.unit || "pcs";
    $("ivPrPrice").value = p?.price ?? "";
    $("ivPrTax").value = p?.tax ?? 18;
    $("ivProdModal").showModal();
  }

  /* =========================================================
     VIEW 5: INVOICE HISTORY & PAYMENT RECORDING
     ========================================================= */
  function saveCurrentInvoiceToHistory(silent = false) {
    const hist = getHistory();
    const id = state.historyId || `inv_${Date.now()}`;
    state.historyId = id;
    const snap = { ...JSON.parse(JSON.stringify(state)), historyId: id, savedAt: Date.now() };
    const idx = hist.findIndex((h) => h.historyId === id);
    if (idx >= 0) hist[idx] = snap;
    else {
      hist.unshift(snap);
      // Increment auto-numbering sequence when saving a new invoice matching current next number
      const cfg = getNumConfig();
      if (state.invoiceNum === formatInvoiceNumber(cfg)) {
        cfg.nextNum += 1;
        setNumConfig(cfg);
      }
    }
    if (hist.length > 60) hist.length = 60;
    setHistory(hist);
    if (!silent) toast(`Saved invoice ${state.invoiceNum} to history.`);
  }

  function loadHistoryIntoEditor(historyId) {
    const found = getHistory().find((h) => h.historyId === historyId);
    if (!found) return;
    pushUndo();
    state = migrateState(JSON.parse(JSON.stringify(found)));
    syncFormFromState();
    switchTab("create");
    toast(`Opened ${state.invoiceNum}.`);
  }

  function duplicateInvoiceRecord(srcRec) {
    pushUndo();
    const cfg = getNumConfig();
    const cloned = migrateState(JSON.parse(JSON.stringify(srcRec)));
    cloned.historyId = null;
    cloned.status = "draft";
    cloned.invoiceNum = formatInvoiceNumber(cfg);
    cloned.issueDate = todayISO();
    cloned.dueDate = cloned.paymentTerms !== "custom" ? addDaysISO(cloned.issueDate, Number(cloned.paymentTerms) || 15) : addDaysISO(cloned.issueDate, 15);
    cloned.amountPaid = "";
    cloned.payments = [];
    state = cloned;
    syncFormFromState();
    scheduleAutosave();
    switchTab("create");
    toast(`Duplicated as ${state.invoiceNum}.`);
  }

  function openRecordPaymentModal(historyId) {
    const rec = getHistory().find((h) => h.historyId === historyId);
    if (!rec) return;
    payingHistoryId = historyId;
    const m = migrateState(rec);
    const calc = calculateTotalsFor(m);
    $("ivPayModalSub").textContent = `${m.invoiceNum} · ${m.clientName || "Client"} · Balance: ${fmtMoney(calc.balanceDue, m.currency)}`;
    $("ivPayAmount").value = calc.balanceDue > 0 ? calc.balanceDue.toFixed(2) : "";
    $("ivPayDate").value = todayISO();
    $("ivPayRef").value = "";

    const histWrap = $("ivPayHistWrap"), histList = $("ivPayHistList");
    histList.innerHTML = "";
    if (m.payments.length) {
      histWrap.hidden = false;
      m.payments.forEach((pay) => {
        const row = document.createElement("div");
        row.className = "iv-list-row";
        row.innerHTML = `
          <div class="iv-row-text"><strong>${fmtMoney(pay.amount, m.currency)} · ${esc(pay.method)}</strong><span>${fmtDisplayDate(pay.date)}${pay.ref ? ` · Ref: ${esc(pay.ref)}` : ""}</span></div>
        `;
        histList.appendChild(row);
      });
    } else histWrap.hidden = true;

    $("ivPayModal").showModal();
  }

  function renderHistoryView() {
    const all = getHistory();
    const q = ($("ivHistSearch")?.value || "").trim().toLowerCase();
    const stF = $("ivHistStatusFilter")?.value || "";
    const dtF = $("ivHistDateFilter")?.value || "";
    const sortBy = $("ivHistSort")?.value || "newest";

    let list = all.map((h) => {
      const rec = migrateState(h);
      const calc = calculateTotalsFor(rec);
      const st = computeInvoiceStatus(rec, calc);
      return { rec, calc, st };
    }).filter(({ rec, st }) => {
      if (stF && st.key !== stF) return false;
      if (dtF && !(rec.issueDate || "").startsWith(dtF)) return false;
      if (q && !`${rec.invoiceNum} ${rec.clientName} ${rec.clientCompany}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortBy === "oldest") list.sort((a, b) => (a.rec.savedAt || 0) - (b.rec.savedAt || 0));
    else if (sortBy === "total_desc") list.sort((a, b) => b.calc.grandTotal - a.calc.grandTotal);
    else if (sortBy === "bal_desc") list.sort((a, b) => b.calc.balanceDue - a.calc.balanceDue);
    else list.sort((a, b) => (b.rec.savedAt || 0) - (a.rec.savedAt || 0));

    const wrap = $("ivHistTableWrap");
    if (!list.length) {
      wrap.innerHTML = `<div class="iv-empty"><strong>${all.length ? "No matching invoices." : "No saved invoices yet."}</strong><p>Save or download an invoice to track payments and history here.</p>${!all.length ? `<button type="button" class="iv-btn sm primary" id="ivHistEmptyCreate">Create Invoice</button>` : ""}</div>`;
      $("ivHistEmptyCreate")?.addEventListener("click", () => switchTab("create"));
      return;
    }

    wrap.innerHTML = `
      <div class="iv-table-wrap">
        <table class="iv-table">
          <thead><tr><th>Invoice #</th><th>Client</th><th>Date</th><th>Due Date</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Balance</th><th>Status</th><th class="num">Actions</th></tr></thead>
          <tbody id="ivHistTbody"></tbody>
        </table>
      </div>
    `;
    const tbody = $("ivHistTbody");
    list.forEach(({ rec, calc, st }) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td data-label="Invoice #"><strong style="font-family:ui-monospace,monospace;font-size:12px">${esc(rec.invoiceNum)}</strong></td>
        <td data-label="Client"><strong>${esc(rec.clientName || rec.clientCompany || "—")}</strong></td>
        <td data-label="Date">${fmtDisplayDate(rec.issueDate)}</td>
        <td data-label="Due Date">${fmtDisplayDate(rec.dueDate)}</td>
        <td data-label="Total" class="num"><strong>${fmtMoney(calc.grandTotal, rec.currency)}</strong></td>
        <td data-label="Paid" class="num">${fmtMoney(calc.amountPaid, rec.currency)}</td>
        <td data-label="Balance" class="num"><strong>${fmtMoney(calc.balanceDue, rec.currency)}</strong></td>
        <td data-label="Status"><span class="iv-pill ${st.pill}">${esc(st.label)}</span></td>
        <td data-label="Actions" class="num">
          <div class="iv-row-acts">
            <button type="button" class="iv-btn sm" data-h-edit>Edit</button>
            <button type="button" class="iv-btn sm soft" data-h-pay>Pay</button>
            <button type="button" class="iv-btn sm" data-h-pdf>PDF</button>
            <button type="button" class="iv-btn sm" data-h-dup>Dup</button>
            <button type="button" class="iv-btn sm danger" data-h-del>Del</button>
          </div>
        </td>
      `;
      tr.querySelector("[data-h-edit]").addEventListener("click", () => loadHistoryIntoEditor(rec.historyId));
      tr.querySelector("[data-h-pay]").addEventListener("click", () => openRecordPaymentModal(rec.historyId));
      tr.querySelector("[data-h-pdf]").addEventListener("click", async () => {
        try {
          const bytes = await generateInvoicePdfBytesFor(rec);
          const slug = (rec.invoiceNum || "invoice").replace(/[^a-z0-9-_]+/gi, "-");
          downloadBlob(new Blob([bytes], { type: "application/pdf" }), `${slug}.pdf`);
          toast(`Downloaded ${slug}.pdf`);
        } catch (err) { toast(err.message || "PDF export failed.", "error"); }
      });
      tr.querySelector("[data-h-dup]").addEventListener("click", () => duplicateInvoiceRecord(rec));
      tr.querySelector("[data-h-del]").addEventListener("click", async () => {
        const ok = await confirmAction("Delete Invoice?", `Delete ${rec.invoiceNum} from local history?`);
        if (!ok) return;
        setHistory(getHistory().filter((x) => x.historyId !== rec.historyId));
        renderHistoryView(); toast("Invoice deleted.");
      });
      tbody.appendChild(tr);
    });
  }

  /* =========================================================
     ITEMS EDITOR & LIVE DOCUMENT PREVIEW (5 TEMPLATES + UPI QR)
     ========================================================= */
  let dragItemIdx = null;

  function renderItemsEditor() {
    const list = $("igItemsList");
    if (!list) return;
    list.innerHTML = "";
    const showHsn = state.showHsn && state.taxMode !== "none";
    const hideTax = state.taxMode === "none";
    const calc = calculateTotals();

    state.items.forEach((item, idx) => {
      const lc = calc.lineCalcs[idx] || { lineTotal: 0 };
      const card = document.createElement("div");
      card.className = "iv-item-card";
      card.draggable = true;

      card.innerHTML = `
        <div class="iv-item-top">
          <span class="iv-drag-handle" title="Drag to reorder">${SVG_GRIP}</span>
          <input type="text" class="iv-input" style="height:32px" data-f="name" value="${esc(item.name)}" placeholder="Item or service name" />
          <input type="text" class="iv-input" style="height:32px" data-f="desc" value="${esc(item.desc)}" placeholder="Description (optional)" />
          <div style="display:inline-flex;gap:3px">
            <button type="button" class="iv-mini-act" data-act="up" ${idx === 0 ? "disabled" : ""} title="Move up">${SVG_UP}</button>
            <button type="button" class="iv-mini-act" data-act="down" ${idx === state.items.length - 1 ? "disabled" : ""} title="Move down">${SVG_DOWN}</button>
            <button type="button" class="iv-mini-act" data-act="dup" title="Duplicate">${SVG_DUP}</button>
            <button type="button" class="iv-mini-act del" data-act="del" ${state.items.length <= 1 ? "disabled" : ""} title="Remove">${SVG_TRASH}</button>
          </div>
        </div>

        <div class="iv-item-nums${showHsn ? "" : " no-hsn"}">
          ${showHsn ? `<div class="iv-field"><label>HSN/SAC</label><input type="text" class="iv-input" style="height:30px;font-size:12px" data-f="hsn" value="${esc(item.hsn)}" placeholder="9983" /></div>` : ""}
          <div class="iv-field"><label>Qty</label><input type="number" class="iv-input" style="height:30px;font-size:12px" data-f="qty" value="${item.qty}" min="0" step="any" placeholder="1" /></div>
          <div class="iv-field"><label>Unit</label><select class="iv-select" style="height:30px;font-size:12px;padding:0 6px" data-f="unit">${UNITS.map((u) => `<option value="${u}"${u === item.unit ? " selected" : ""}>${u}</option>`).join("")}</select></div>
          <div class="iv-field"><label>Rate</label><input type="number" class="iv-input" style="height:30px;font-size:12px" data-f="rate" value="${item.rate}" min="0" step="any" placeholder="0" /></div>
          <div class="iv-field"><label>Discount</label>
            <div style="display:flex;gap:3px">
              <input type="number" class="iv-input" style="height:30px;font-size:12px;padding:0 6px" data-f="discVal" value="${item.discVal}" min="0" step="any" placeholder="0" />
              <select class="iv-select" style="height:30px;width:46px;font-size:11px;padding:0 2px" data-f="discType"><option value="pct"${item.discType === "pct" ? " selected" : ""}>%</option><option value="flat"${item.discType === "flat" ? " selected" : ""}>₹</option></select>
            </div>
          </div>
          <div class="iv-field"><label>Tax %</label><input type="number" class="iv-input" style="height:30px;font-size:12px" data-f="tax" value="${hideTax ? 0 : item.tax}" min="0" max="100" step="any" ${hideTax ? "disabled" : ""} /></div>
        </div>

        <div class="iv-item-foot">
          <span>Item #${idx + 1}</span>
          <span>Amount: <strong data-line-total>${fmtMoney(lc.lineTotal, state.currency)}</strong></span>
        </div>
      `;

      card.addEventListener("dragstart", () => { dragItemIdx = idx; card.classList.add("is-dragging"); });
      card.addEventListener("dragend", () => card.classList.remove("is-dragging"));
      card.addEventListener("dragover", (e) => e.preventDefault());
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        if (dragItemIdx === null || dragItemIdx === idx) return;
        pushUndo();
        const [moved] = state.items.splice(dragItemIdx, 1);
        state.items.splice(idx, 0, moved);
        dragItemIdx = null;
        renderItemsEditor(); renderPreview(); scheduleAutosave();
      });

      card.querySelectorAll("[data-f]").forEach((el) => {
        const ev = el.tagName === "SELECT" ? "change" : "input";
        el.addEventListener(ev, () => {
          const k = el.dataset.f;
          item[k] = ["qty", "rate", "discVal", "tax"].includes(k) ? (el.value === "" ? "" : Math.max(0, Number(el.value) || 0)) : el.value;
          const updated = calculateTotals().lineCalcs[idx];
          if (updated && card.querySelector("[data-line-total]")) {
            card.querySelector("[data-line-total]").textContent = fmtMoney(updated.lineTotal, state.currency);
          }
          renderPreview();
          scheduleAutosave();
        });
      });

      card.querySelector('[data-act="up"]').addEventListener("click", () => { if (idx === 0) return; pushUndo(); [state.items[idx - 1], state.items[idx]] = [state.items[idx], state.items[idx - 1]]; renderItemsEditor(); renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-act="down"]').addEventListener("click", () => { if (idx >= state.items.length - 1) return; pushUndo(); [state.items[idx + 1], state.items[idx]] = [state.items[idx], state.items[idx + 1]]; renderItemsEditor(); renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-act="dup"]').addEventListener("click", () => { pushUndo(); state.items.splice(idx + 1, 0, normalizeItem({ ...item, id: uid() })); renderItemsEditor(); renderPreview(); scheduleAutosave(); });
      card.querySelector('[data-act="del"]').addEventListener("click", () => { if (state.items.length <= 1) return; pushUndo(); state.items.splice(idx, 1); renderItemsEditor(); renderPreview(); scheduleAutosave(); });

      list.appendChild(card);
    });
  }

  function renderUpiQr(canvasEl, upiId, payeeName, amount, note) {
    if (!canvasEl || !window.qrcode) return;
    const cleanUpi = upiId.trim();
    if (!cleanUpi.includes("@")) return;
    const params = new URLSearchParams();
    params.set("pa", cleanUpi);
    params.set("pn", (payeeName || "Merchant").slice(0, 40));
    if (amount > 0) params.set("am", amount.toFixed(2));
    params.set("cu", "INR");
    if (note) params.set("tn", note.slice(0, 40));
    try {
      const qr = window.qrcode(0, "M");
      qr.addData(`upi://pay?${params.toString()}`);
      qr.make();
      const n = qr.getModuleCount(), sz = 180, pad = 10, cell = (sz - pad * 2) / n;
      canvasEl.width = sz; canvasEl.height = sz;
      const ctx = canvasEl.getContext("2d");
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, sz, sz);
      ctx.fillStyle = "#191925";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(pad + c * cell, pad + r * cell, Math.ceil(cell), Math.ceil(cell));
    } catch (_) {}
  }

  function renderPreview() {
    const paper = $("invPaper");
    if (!paper) return;
    const calc = calculateTotals();
    const cur = state.currency;
    const showHsn = state.showHsn && !calc.isNoTax;

    if ($("igTaxModeBadge")) {
      $("igTaxModeBadge").textContent = calc.isNoTax ? "No Tax" : calc.isGst ? (calc.isIntraState ? "Intra-State · CGST + SGST" : "Inter-State · IGST") : "Simple Tax / VAT";
    }
    if ($("ivSumSubtotal")) $("ivSumSubtotal").textContent = fmtMoney(calc.subtotal, cur);
    if ($("ivSumTax")) $("ivSumTax").textContent = fmtMoney(calc.totalTax, cur);
    if ($("ivSumBalance")) $("ivSumBalance").textContent = fmtMoney(calc.balanceDue, cur);
    if ($("igPreviewSummaryTotal")) $("igPreviewSummaryTotal").textContent = `Total: ${fmtMoney(calc.grandTotal, cur)}`;

    paper.dataset.template = state.template;
    paper.style.setProperty("--inv-accent", state.accent);
    paper.style.setProperty("--inv-font", `'${state.fontFamily || "Inter"}', system-ui, sans-serif`);

    const sellerLines = [
      state.sellerAddress.trim(),
      [state.sellerEmail.trim(), state.sellerPhone.trim(), state.sellerWebsite.trim()].filter(Boolean).join(" · "),
      [state.sellerGstin.trim() ? `GSTIN: ${state.sellerGstin.trim()}` : "", state.sellerPan.trim() ? `PAN: ${state.sellerPan.trim()}` : ""].filter(Boolean).join(" · "),
    ].filter(Boolean);

    const clientLines = [
      state.clientCompany.trim(),
      state.clientAddress.trim(),
      [state.clientEmail.trim(), state.clientPhone.trim()].filter(Boolean).join(" · "),
      state.clientGstin.trim() ? `GSTIN: ${state.clientGstin.trim()}` : "",
      calc.isGst && state.placeOfSupply ? `Place of Supply: ${state.placeOfSupply}` : "",
    ].filter(Boolean);

    const tblCls = state.tableStyle === "bordered" ? "tbl-bordered" : state.tableStyle === "striped" ? "tbl-striped" : "";
    const logoCls = state.logoPos === "center" ? "logo-center" : state.logoPos === "right" ? "logo-right" : "";
    const hasBank = state.bankName.trim() || state.accountNo.trim() || state.ifsc.trim() || state.payInstructions.trim();
    const hasUpi = state.upiId.trim().includes("@") && cur === "INR";

    const totLines = [
      `<div class="inv-tot-line"><span>Subtotal</span><strong>${fmtMoney(calc.subtotal, cur)}</strong></div>`,
      ...(calc.itemDiscounts > 0 ? [`<div class="inv-tot-line"><span>Item Discounts</span><span>−${fmtMoney(calc.itemDiscounts, cur)}</span></div>`] : []),
      ...(calc.discountAmt > 0 ? [`<div class="inv-tot-line"><span>Invoice Discount</span><span>−${fmtMoney(calc.discountAmt, cur)}</span></div>`] : []),
      ...(calc.isGst && calc.isIntraState && calc.totalTax > 0 ? [
        `<div class="inv-tot-line"><span>CGST</span><span>${fmtMoney(calc.cgst, cur)}</span></div>`,
        `<div class="inv-tot-line"><span>SGST</span><span>${fmtMoney(calc.sgst, cur)}</span></div>`,
      ] : calc.isGst && !calc.isIntraState && calc.totalTax > 0 ? [
        `<div class="inv-tot-line"><span>IGST</span><span>${fmtMoney(calc.igst, cur)}</span></div>`,
      ] : !calc.isNoTax && calc.totalTax > 0 ? [
        `<div class="inv-tot-line"><span>Tax</span><span>${fmtMoney(calc.totalTax, cur)}</span></div>`,
      ] : []),
      ...(calc.shipping > 0 ? [`<div class="inv-tot-line"><span>Shipping</span><span>${fmtMoney(calc.shipping, cur)}</span></div>`] : []),
      ...(calc.additionalCharges > 0 ? [`<div class="inv-tot-line"><span>Additional Charges</span><span>${fmtMoney(calc.additionalCharges, cur)}</span></div>`] : []),
      ...(Math.abs(calc.roundOffDelta) >= 0.005 ? [`<div class="inv-tot-line"><span>Round Off</span><span>${calc.roundOffDelta > 0 ? "+" : ""}${fmtMoney(calc.roundOffDelta, cur)}</span></div>`] : []),
      `<div class="inv-tot-line is-grand"><span>Total</span><span>${fmtMoney(calc.grandTotal, cur)}</span></div>`,
      ...(calc.amountPaid > 0 ? [
        `<div class="inv-tot-line"><span>Amount Paid</span><span>${fmtMoney(calc.amountPaid, cur)}</span></div>`,
        `<div class="inv-tot-line is-bal"><span>Balance Due</span><span>${fmtMoney(calc.balanceDue, cur)}</span></div>`,
      ] : []),
    ].join("");

    paper.innerHTML = `
      <header class="inv-head ${logoCls}">
        <div class="inv-head-left">
          ${state.logoDataUrl ? `<img class="inv-logo" src="${state.logoDataUrl}" alt="Business logo" />` : ""}
          <div>
            <h2 class="inv-seller-name">${esc(state.sellerName.trim() || "Your Business Name")}</h2>
            ${sellerLines.map((l) => `<div class="inv-muted-txt">${esc(l)}</div>`).join("")}
          </div>
        </div>
        <div class="inv-head-right">
          <div class="inv-doc-title">${esc(state.docType)}</div>
          <div class="inv-num-txt"># ${esc(state.invoiceNum || "INV-001")}</div>
          ${state.poNumber.trim() ? `<div class="inv-muted-txt">PO: ${esc(state.poNumber.trim())}</div>` : ""}
          ${state.refNumber.trim() ? `<div class="inv-muted-txt">Ref: ${esc(state.refNumber.trim())}</div>` : ""}
        </div>
      </header>

      <div class="inv-body">
        <div class="inv-parties">
          <div class="inv-party-box">
            <span class="inv-cap">Bill To</span>
            <strong style="font-size:11.5px">${esc(state.clientName.trim() || state.clientCompany.trim() || "Client Name")}</strong>
            ${clientLines.map((l) => `<div class="inv-muted-txt">${esc(l)}</div>`).join("")}
          </div>
          ${state.showShipTo ? `
            <div class="inv-party-box">
              <span class="inv-cap">Ship To</span>
              <div class="inv-muted-txt">${esc(state.shipToAddress.trim() || "Same as billing address")}</div>
            </div>` : `
            <div class="inv-party-box">
              <span class="inv-cap">Invoice Summary</span>
              <div class="inv-muted-txt">Issue Date: <strong>${fmtDisplayDate(state.issueDate)}</strong></div>
              <div class="inv-muted-txt">Due Date: <strong>${fmtDisplayDate(state.dueDate)}</strong></div>
              <div class="inv-muted-txt">Balance Due: <strong>${fmtMoney(calc.balanceDue, cur)}</strong></div>
            </div>`}
        </div>

        <div class="inv-meta-strip">
          <div class="inv-meta-cell"><span>Invoice Date</span><strong>${fmtDisplayDate(state.issueDate)}</strong></div>
          <div class="inv-meta-cell"><span>Due Date</span><strong>${fmtDisplayDate(state.dueDate)}</strong></div>
          <div class="inv-meta-cell"><span>Currency</span><strong>${esc(cur)}</strong></div>
          <div class="inv-meta-cell"><span>Amount Due</span><strong>${fmtMoney(calc.balanceDue, cur)}</strong></div>
        </div>

        <div class="inv-table-wrap">
          <table class="inv-table ${tblCls}">
            <thead>
              <tr>
                <th>Item &amp; Description</th>
                ${showHsn ? `<th>HSN</th>` : ""}
                <th class="num">Qty</th>
                <th class="num">Rate</th>
                ${!calc.isNoTax ? `<th class="num">Tax</th>` : ""}
                <th class="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${calc.lineCalcs.map((lc) => `
                <tr>
                  <td><strong>${esc(lc.name || "Untitled item")}</strong>${lc.desc ? `<span class="inv-item-sub">${esc(lc.desc)}</span>` : ""}${lc.itemDiscount > 0 ? `<span class="inv-item-sub">Disc: −${fmtMoney(lc.itemDiscount, cur)}</span>` : ""}</td>
                  ${showHsn ? `<td>${esc(lc.hsn || "—")}</td>` : ""}
                  <td class="num">${lc.qty} ${esc(lc.unit)}</td>
                  <td class="num">${fmtMoney(lc.rate, cur)}</td>
                  ${!calc.isNoTax ? `<td class="num">${lc.taxPct}%</td>` : ""}
                  <td class="num"><strong>${fmtMoney(lc.lineTotal, cur)}</strong></td>
                </tr>`).join("")}
            </tbody>
          </table>
        </div>

        <div class="inv-bottom-grid">
          <div style="display:flex;flex-direction:column;gap:8px">
            <div class="inv-words-box"><strong>Amount in Words:</strong> ${esc(amountInWords(calc.grandTotal, cur))}</div>
            ${hasBank || hasUpi ? `
              <div class="inv-bank-box">
                ${hasUpi ? `<canvas id="invLiveQrCanvas" class="inv-qr-canvas" aria-label="UPI QR Code"></canvas>` : ""}
                <div>
                  <span class="inv-cap">Payment Details</span>
                  ${state.bankName.trim() ? `<div>Bank: <strong>${esc(state.bankName.trim())}</strong></div>` : ""}
                  ${state.accountNo.trim() ? `<div>A/C: <strong>${esc(state.accountNo.trim())}</strong></div>` : ""}
                  ${state.ifsc.trim() ? `<div>IFSC: <strong>${esc(state.ifsc.trim())}</strong></div>` : ""}
                  ${hasUpi ? `<div>UPI: <strong>${esc(state.upiId.trim())}</strong></div>` : ""}
                  ${state.payInstructions.trim() ? `<div style="margin-top:3px">${esc(state.payInstructions.trim())}</div>` : ""}
                </div>
              </div>` : ""}
          </div>
          <div class="inv-totals-box">${totLines}</div>
        </div>

        <div class="inv-foot" style="${state.sigPos === "left" ? "flex-direction:row-reverse" : ""}">
          <div class="inv-foot-notes">
            ${state.notes.trim() ? `<div><strong>Notes:</strong> ${esc(state.notes.trim())}</div>` : ""}
            ${state.terms.trim() ? `<div><strong>Terms:</strong> ${esc(state.terms.trim())}</div>` : ""}
            ${state.footerText.trim() ? `<div>${esc(state.footerText.trim())}</div>` : ""}
          </div>
          ${state.sigDataUrl || state.stampDataUrl || state.signatoryName.trim() ? `
            <div class="inv-sig-stamp-wrap">
              ${state.stampDataUrl ? `<img class="inv-stamp-preview" src="${state.stampDataUrl}" alt="Company stamp" />` : ""}
              <div class="inv-sig-block ${state.sigPos === "left" ? "align-left" : ""}">
                ${state.sigDataUrl ? `<img src="${state.sigDataUrl}" alt="Signature" />` : `<div style="height:24px"></div>`}
                <div class="inv-sig-line"></div>
                ${state.signatoryName.trim() ? `<span class="inv-sig-name">${esc(state.signatoryName.trim())}</span>` : ""}
                <span class="inv-sig-role">${esc(state.signatoryRole.trim() || "Authorized Signatory")}</span>
              </div>
            </div>` : ""}
        </div>
      </div>
    `;

    if (hasUpi) {
      renderUpiQr($("invLiveQrCanvas"), state.upiId, state.sellerName, calc.balanceDue || calc.grandTotal, state.invoiceNum);
    }
  }

  /* =========================================================
     VECTOR A4 PDF EXPORT (pdf-lib — MATCHES ALL 5 TEMPLATES)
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
    const out = [];
    for (const para of sanitizePdfText(text).split("\n")) {
      const words = para.trim().split(/\s+/).filter(Boolean);
      let cur = "";
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (font.widthOfTextAtSize(test, size) > maxWidth && cur) { out.push(cur); cur = w; }
        else cur = test;
      }
      if (cur) out.push(cur);
    }
    return out;
  }

  async function generateInvoicePdfBytesFor(st) {
    const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
    const calc = calculateTotalsFor(st);
    const cur = st.currency;
    const showHsn = st.showHsn && !calc.isNoTax;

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
    const COL_WHITE = rgb(1, 1, 1);

    let page = doc.addPage([PAGE_W, PAGE_H]);
    let y = PAGE_H;

    const ensureSpace = (needed) => {
      if (y - needed < 56) { page = doc.addPage([PAGE_W, PAGE_H]); y = PAGE_H - 46; return true; }
      return false;
    };
    const drawRight = (txt, rightX, yy, size, font, color) => {
      const clean = sanitizePdfText(txt);
      page.drawText(clean, { x: rightX - font.widthOfTextAtSize(clean, size), y: yy, size, font, color });
    };
    const embedImg = async (dataUrl) => {
      if (!dataUrl || !dataUrl.includes(",")) return null;
      try {
        const bin = atob(dataUrl.split(",")[1]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return dataUrl.startsWith("data:image/jpeg") ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
      } catch (_) { return null; }
    };

    const logoImg = await embedImg(st.logoDataUrl);
    const sigImg = await embedImg(st.sigDataUrl);
    const stampImg = await embedImg(st.stampDataUrl);

    let qrImg = null;
    if (st.upiId?.trim().includes("@") && cur === "INR" && window.qrcode) {
      const c = document.createElement("canvas");
      renderUpiQr(c, st.upiId, st.sellerName, calc.balanceDue || calc.grandTotal, st.invoiceNum);
      qrImg = await embedImg(c.toDataURL("image/png"));
    }

    const headH = 104;
    const isDark = st.template === "modern" || st.template === "corporate";
    if (st.template === "modern") {
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH, color: COL_ACCENT });
    } else if (st.template === "corporate") {
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH, color: COL_INK });
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: 3, color: COL_ACCENT });
    } else if (st.template === "professional") {
      page.drawRectangle({ x: 0, y: PAGE_H - 5, width: PAGE_W, height: 5, color: COL_ACCENT });
      page.drawRectangle({ x: 0, y: PAGE_H - headH, width: PAGE_W, height: headH - 5, color: COL_TINT });
      page.drawLine({ start: { x: M, y: PAGE_H - headH }, end: { x: PAGE_W - M, y: PAGE_H - headH }, thickness: 1, color: COL_LINE });
    } else {
      page.drawLine({ start: { x: M, y: PAGE_H - headH }, end: { x: PAGE_W - M, y: PAGE_H - headH }, thickness: st.template === "minimal" ? 0.8 : 2, color: st.template === "minimal" ? COL_LINE : COL_INK });
    }

    const headInk = isDark ? COL_WHITE : COL_INK;
    const headMuted = isDark ? rgb(0.9, 0.9, 0.96) : COL_MUTED;
    const headAcc = isDark ? COL_WHITE : COL_ACCENT;

    let tx = M;
    if (logoImg) {
      const sc = Math.min(60 / logoImg.width, 40 / logoImg.height, 1);
      const lw = logoImg.width * sc, lh = logoImg.height * sc, ly = PAGE_H - 22 - lh;
      if (isDark) page.drawRectangle({ x: M - 3, y: ly - 3, width: lw + 6, height: lh + 6, color: COL_WHITE });
      page.drawImage(logoImg, { x: M, y: ly, width: lw, height: lh });
      tx = M + lw + 12;
    }

    page.drawText(sanitizePdfText(st.sellerName?.trim() || "Your Business Name").slice(0, 44), { x: tx, y: PAGE_H - 34, size: 14, font: fontBold, color: headInk });
    const sellerSub = [
      st.sellerAddress?.trim(),
      [st.sellerEmail?.trim(), st.sellerPhone?.trim(), st.sellerWebsite?.trim()].filter(Boolean).join(" | "),
      [st.sellerGstin?.trim() ? `GSTIN: ${st.sellerGstin.trim()}` : "", st.sellerPan?.trim() ? `PAN: ${st.sellerPan.trim()}` : ""].filter(Boolean).join(" | "),
    ].filter(Boolean).join("\n");
    let sy = PAGE_H - 48;
    for (const ln of wrapPdfLines(sellerSub, fontReg, 8, W * 0.56).slice(0, 3)) {
      page.drawText(ln, { x: tx, y: sy, size: 8, font: fontReg, color: headMuted }); sy -= 10.5;
    }

    drawRight(st.docType || "INVOICE", PAGE_W - M, PAGE_H - 36, 15, fontBold, headAcc);
    drawRight(`# ${st.invoiceNum || "INV-001"}`, PAGE_W - M, PAGE_H - 52, 9.5, fontBold, headInk);
    if (st.poNumber?.trim()) drawRight(`PO: ${st.poNumber.trim()}`, PAGE_W - M, PAGE_H - 66, 8, fontReg, headMuted);

    y = PAGE_H - headH - 20;

    // Bill To & Invoice Meta
    page.drawText("BILL TO", { x: M, y, size: 8, font: fontBold, color: COL_ACCENT });
    page.drawText(sanitizePdfText(st.clientName?.trim() || st.clientCompany?.trim() || "Client Name").slice(0, 40), { x: M, y: y - 14, size: 10.5, font: fontBold, color: COL_INK });
    const billLines = wrapPdfLines([
      st.clientCompany?.trim(),
      st.clientAddress?.trim(),
      [st.clientEmail?.trim(), st.clientPhone?.trim()].filter(Boolean).join(" | "),
      st.clientGstin?.trim() ? `GSTIN: ${st.clientGstin.trim()}` : "",
      calc.isGst && st.placeOfSupply ? `Place of Supply: ${st.placeOfSupply}` : "",
    ].filter(Boolean).join("\n"), fontReg, 8.2, W * 0.52);
    let by = y - 27;
    for (const ln of billLines.slice(0, 4)) { page.drawText(ln, { x: M, y: by, size: 8.2, font: fontReg, color: COL_MUTED }); by -= 11; }

    drawRight(`Invoice Date: ${fmtDisplayDate(st.issueDate)}`, PAGE_W - M, y - 10, 8.5, fontReg, COL_INK);
    drawRight(`Due Date: ${fmtDisplayDate(st.dueDate)}`, PAGE_W - M, y - 23, 8.5, fontReg, COL_INK);
    drawRight(`Balance Due: ${fmtMoney(calc.balanceDue, cur, true)}`, PAGE_W - M, y - 38, 10, fontBold, COL_ACCENT);

    y = Math.min(by, y - 54) - 14;

    // Items Table Header
    const drawHead = () => {
      const thBg = st.template === "minimal" ? COL_TINT : (st.template === "corporate" || st.template === "premium") ? COL_INK : COL_ACCENT;
      const thCol = st.template === "minimal" ? COL_INK : COL_WHITE;
      page.drawRectangle({ x: M, y: y - 22, width: W, height: 22, color: thBg });
      page.drawText("ITEM & DESCRIPTION", { x: M + 8, y: y - 14, size: 8, font: fontBold, color: thCol });
      if (showHsn) page.drawText("HSN", { x: M + 225, y: y - 14, size: 8, font: fontBold, color: thCol });
      drawRight("QTY", M + 320, y - 14, 8, fontBold, thCol);
      drawRight("RATE", M + 395, y - 14, 8, fontBold, thCol);
      if (!calc.isNoTax) drawRight("TAX", M + 440, y - 14, 8, fontBold, thCol);
      drawRight("AMOUNT", PAGE_W - M - 8, y - 14, 8, fontBold, thCol);
      y -= 22;
    };
    drawHead();

    for (let i = 0; i < calc.lineCalcs.length; i++) {
      const lc = calc.lineCalcs[i];
      const nameLns = wrapPdfLines(lc.name || "Untitled item", fontBold, 9, showHsn ? 205 : 250);
      const descLns = lc.desc ? wrapPdfLines(lc.desc, fontReg, 8, showHsn ? 205 : 250) : [];
      const rowH = Math.max(22, nameLns.length * 11 + descLns.length * 10 + 10);
      if (ensureSpace(rowH + 24)) drawHead();
      if (i % 2 === 1 && st.tableStyle === "striped") page.drawRectangle({ x: M, y: y - rowH, width: W, height: rowH, color: COL_TINT });

      let ry = y - 13;
      nameLns.forEach((nl) => { page.drawText(nl, { x: M + 8, y: ry, size: 9, font: fontBold, color: COL_INK }); ry -= 11; });
      descLns.forEach((dl) => { page.drawText(dl, { x: M + 8, y: ry, size: 8, font: fontReg, color: COL_MUTED }); ry -= 10; });

      if (showHsn) page.drawText(sanitizePdfText(lc.hsn || "-").slice(0, 10), { x: M + 225, y: y - 13, size: 8.5, font: fontReg, color: COL_MUTED });
      drawRight(`${lc.qty} ${lc.unit}`, M + 320, y - 13, 8.5, fontReg, COL_INK);
      drawRight(fmtMoney(lc.rate, cur, true), M + 395, y - 13, 8.5, fontReg, COL_INK);
      if (!calc.isNoTax) drawRight(`${lc.taxPct}%`, M + 440, y - 13, 8.5, fontReg, COL_INK);
      drawRight(fmtMoney(lc.lineTotal, cur, true), PAGE_W - M - 8, y - 13, 9, fontBold, COL_INK);

      y -= rowH;
      page.drawLine({ start: { x: M, y }, end: { x: PAGE_W - M, y }, thickness: 0.5, color: COL_LINE });
    }

    y -= 16;
    ensureSpace(160);

    // Totals Right + Words & Bank/QR Left
    const startSumY = y;
    const leftW = W * 0.52;
    const wordsLines = wrapPdfLines(`Amount in Words: ${amountInWords(calc.grandTotal, cur)}`, fontReg, 8.2, leftW - 14);
    const wordsH = Math.max(30, wordsLines.length * 11 + 14);
    page.drawRectangle({ x: M, y: y - wordsH, width: leftW, height: wordsH, color: COL_TINT, borderColor: COL_LINE, borderWidth: 0.6 });
    let wy = y - 13;
    wordsLines.forEach((wl) => { page.drawText(wl, { x: M + 8, y: wy, size: 8.2, font: fontReg, color: COL_INK }); wy -= 11; });

    let ly = y - wordsH - 10;
    const bankLines = [
      st.bankName?.trim() ? `Bank: ${st.bankName.trim()}` : "",
      st.accountNo?.trim() ? `A/C: ${st.accountNo.trim()}` : "",
      st.ifsc?.trim() ? `IFSC: ${st.ifsc.trim()}` : "",
      st.upiId?.trim() ? `UPI: ${st.upiId.trim()}` : "",
      st.payInstructions?.trim() || "",
    ].filter(Boolean);
    if (bankLines.length || qrImg) {
      const boxH = Math.max(qrImg ? 74 : 20 + bankLines.length * 11, 52);
      page.drawRectangle({ x: M, y: ly - boxH, width: leftW, height: boxH, color: COL_TINT, borderColor: COL_LINE, borderWidth: 0.6 });
      let btx = M + 8;
      if (qrImg) { page.drawImage(qrImg, { x: M + 8, y: ly - 66, width: 58, height: 58 }); btx = M + 74; }
      let bty = ly - 15;
      bankLines.slice(0, 5).forEach((bl) => { page.drawText(sanitizePdfText(bl).slice(0, 42), { x: btx, y: bty, size: 8, font: fontReg, color: COL_INK }); bty -= 11; });
      ly -= boxH + 10;
    }

    const totX = M + W * 0.56, totW = W * 0.44;
    const tRows = [["Subtotal", fmtMoney(calc.subtotal, cur, true)]];
    if (calc.itemDiscounts > 0) tRows.push(["Item Discounts", `-${fmtMoney(calc.itemDiscounts, cur, true)}`]);
    if (calc.discountAmt > 0) tRows.push(["Invoice Discount", `-${fmtMoney(calc.discountAmt, cur, true)}`]);
    if (calc.isGst && calc.isIntraState && calc.totalTax > 0) { tRows.push(["CGST", fmtMoney(calc.cgst, cur, true)], ["SGST", fmtMoney(calc.sgst, cur, true)]); }
    else if (calc.isGst && !calc.isIntraState && calc.totalTax > 0) { tRows.push(["IGST", fmtMoney(calc.igst, cur, true)]); }
    else if (!calc.isNoTax && calc.totalTax > 0) { tRows.push(["Tax", fmtMoney(calc.totalTax, cur, true)]); }
    if (calc.shipping > 0) tRows.push(["Shipping", fmtMoney(calc.shipping, cur, true)]);
    if (calc.additionalCharges > 0) tRows.push(["Additional Charges", fmtMoney(calc.additionalCharges, cur, true)]);

    let ty = startSumY;
    tRows.forEach(([k, v]) => {
      page.drawText(k, { x: totX + 8, y: ty - 12, size: 8.5, font: fontReg, color: COL_MUTED });
      drawRight(v, PAGE_W - M - 8, ty - 12, 8.5, fontBold, COL_INK);
      ty -= 16;
    });
    page.drawRectangle({ x: totX, y: ty - 26, width: totW, height: 26, color: st.template === "minimal" ? COL_TINT : COL_ACCENT });
    page.drawText("TOTAL", { x: totX + 8, y: ty - 17, size: 9.5, font: fontBold, color: st.template === "minimal" ? COL_INK : COL_WHITE });
    drawRight(fmtMoney(calc.grandTotal, cur, true), PAGE_W - M - 8, ty - 17, 11, fontBold, st.template === "minimal" ? COL_INK : COL_WHITE);
    ty -= 28;
    if (calc.amountPaid > 0) {
      page.drawText("Amount Paid", { x: totX + 8, y: ty - 12, size: 8.5, font: fontReg, color: COL_MUTED });
      drawRight(fmtMoney(calc.amountPaid, cur, true), PAGE_W - M - 8, ty - 12, 8.5, fontReg, COL_INK);
      ty -= 16;
      page.drawText("Balance Due", { x: totX + 8, y: ty - 12, size: 9, font: fontBold, color: COL_INK });
      drawRight(fmtMoney(calc.balanceDue, cur, true), PAGE_W - M - 8, ty - 12, 9.5, fontBold, COL_ACCENT);
      ty -= 18;
    }

    // Footer, Notes, Stamp & Signature
    const footY = Math.max(74, Math.min(ly, ty) - 24);
    let ny = footY + 12;
    if (st.notes?.trim()) { wrapPdfLines(`Notes: ${st.notes.trim()}`, fontReg, 8, W * 0.56).slice(0, 2).forEach((l) => { page.drawText(l, { x: M, y: ny, size: 8, font: fontReg, color: COL_MUTED }); ny -= 10; }); }
    if (st.terms?.trim()) { wrapPdfLines(`Terms: ${st.terms.trim()}`, fontReg, 8, W * 0.56).slice(0, 2).forEach((l) => { page.drawText(l, { x: M, y: ny, size: 8, font: fontReg, color: COL_MUTED }); ny -= 10; }); }

    if (stampImg) {
      const sc = Math.min(50 / stampImg.width, 42 / stampImg.height, 1);
      page.drawImage(stampImg, { x: PAGE_W - M - 190, y: footY - 8, width: stampImg.width * sc, height: stampImg.height * sc });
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

  /* ---------- CSV & Tally XML Exports ---------- */
  function buildTallyXml() {
    const calc = calculateTotals();
    const xmlEsc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const tallyDate = (state.issueDate || todayISO()).replace(/-/g, "");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA><TALLYMESSAGE><VOUCHER VCHTYPE="Sales" ACTION="Create"><DATE>${tallyDate}</DATE><VOUCHERNUMBER>${xmlEsc(state.invoiceNum)}</VOUCHERNUMBER><PARTYLEDGERNAME>${xmlEsc(state.clientName || state.clientCompany || "Client")}</PARTYLEDGERNAME><AMOUNT>${calc.grandTotal.toFixed(2)}</AMOUNT></VOUCHER></TALLYMESSAGE></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
  }

  function exportCsv() {
    const calc = calculateTotals();
    const escC = (v) => (/[",\r\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
    const rows = [
      ["Invoice Number", state.invoiceNum, "Date", state.issueDate, "Due Date", state.dueDate],
      ["Business", state.sellerName, "Client", state.clientName || state.clientCompany, "Currency", state.currency],
      [],
      ["Item", "Description", "HSN/SAC", "Qty", "Unit", "Rate", "Discount", "Tax %", "Amount"],
      ...calc.lineCalcs.map((lc) => [lc.name, lc.desc, lc.hsn, lc.qty, lc.unit, lc.rate.toFixed(2), lc.itemDiscount.toFixed(2), lc.taxPct, lc.lineTotal.toFixed(2)]),
      [],
      ["Subtotal", calc.subtotal.toFixed(2)],
      ["Total Tax", calc.totalTax.toFixed(2)],
      ["Grand Total", calc.grandTotal.toFixed(2)],
      ["Amount Paid", calc.amountPaid.toFixed(2)],
      ["Balance Due", calc.balanceDue.toFixed(2)],
    ];
    const slug = (state.invoiceNum || "invoice").replace(/[^a-z0-9-_]+/gi, "-");
    downloadBlob(new Blob([rows.map((r) => r.map(escC).join(",")).join("\n")], { type: "text/csv;charset=utf-8" }), `${slug}.csv`);
    toast(`Exported ${slug}.csv`);
  }

  function downloadBlob(blob, filename) {
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }

  function fileToPngDataUrl(file, removeWhiteBg = false) {
    return new Promise((resolve, reject) => {
      const u = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, 600 / img.width, 260 / img.height);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * ratio));
        c.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, c.width, c.height);
        if (removeWhiteBg) {
          const id = ctx.getImageData(0, 0, c.width, c.height);
          for (let i = 0; i < id.data.length; i += 4) if (id.data[i] > 235 && id.data[i + 1] > 235 && id.data[i + 2] > 235) id.data[i + 3] = 0;
          ctx.putImageData(id, 0, 0);
        }
        URL.revokeObjectURL(u);
        resolve(c.toDataURL("image/png"));
      };
      img.onerror = () => { URL.revokeObjectURL(u); reject(new Error("Invalid image file.")); };
      img.src = u;
    });
  }

  /* ---------- Sync Form Controls From State ---------- */
  function syncFormFromState() {
    const setV = (id, v) => { if ($(id)) $(id).value = v ?? ""; };
    const setC = (id, v) => { if ($(id)) $(id).checked = Boolean(v); };

    setV("ivStatusSelect", state.status);
    setV("igDocType", state.docType);
    setV("igCurrency", state.currency);
    setV("igTaxMode", state.taxMode);
    setV("ivCustomColor", state.accent);
    setV("ivLogoPos", state.logoPos);
    setV("ivFontFamily", state.fontFamily);
    setV("ivTableStyle", state.tableStyle);
    setV("ivSigPos", state.sigPos);
    setV("ivFooterText", state.footerText);
    setC("igShowHsn", state.showHsn);
    setC("igTaxInclusive", state.taxInclusive);
    setC("igShowShipTo", state.showShipTo);
    setC("igRoundOff", state.roundOff);
    if ($("igShipToWrap")) $("igShipToWrap").hidden = !state.showShipTo;

    setV("igSellerName", state.sellerName);
    setV("igSellerGstin", state.sellerGstin);
    setV("igSellerPan", state.sellerPan);
    setV("igSellerState", state.sellerState);
    setV("igSellerEmail", state.sellerEmail);
    setV("igSellerPhone", state.sellerPhone);
    setV("igSellerWebsite", state.sellerWebsite);
    setV("igSellerAddress", state.sellerAddress);

    setV("igClientName", state.clientName);
    setV("igClientCompany", state.clientCompany);
    setV("igClientGstin", state.clientGstin);
    setV("igPlaceOfSupply", state.placeOfSupply);
    setV("igClientEmail", state.clientEmail);
    setV("igClientPhone", state.clientPhone);
    setV("igClientAddress", state.clientAddress);
    setV("igShipToAddress", state.shipToAddress);

    setV("igInvoiceNum", state.invoiceNum);
    setV("igIssueDate", state.issueDate);
    setV("igPaymentTerms", state.paymentTerms);
    setV("igDueDate", state.dueDate);
    setV("igPoNumber", state.poNumber);
    setV("igRefNumber", state.refNumber);

    setV("igDiscountVal", state.discountVal);
    setV("igDiscountType", state.discountType);
    setV("igShipping", state.shipping);
    setV("igAdditionalCharges", state.additionalCharges);
    setV("igAmountPaid", state.amountPaid);

    setV("igUpiId", state.upiId);
    setV("igBankName", state.bankName);
    setV("igAccountNo", state.accountNo);
    setV("igIfsc", state.ifsc);
    setV("igPayInstructions", state.payInstructions);
    setV("igSignatoryName", state.signatoryName);
    setV("igSignatoryRole", state.signatoryRole);
    setV("igNotes", state.notes);
    setV("igTerms", state.terms);

    document.querySelectorAll("#igTemplateRow .ig-tpl-btn").forEach((b) => {
      const on = b.dataset.tpl === state.template;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
    document.querySelectorAll("#igSwatches .ig-swatch").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.hex.toLowerCase() === (state.accent || "").toLowerCase())));

    if (state.logoDataUrl) { $("igLogoThumb").src = state.logoDataUrl; $("igLogoThumb").hidden = false; $("igLogoPlaceholder").hidden = true; $("igRemoveLogoBtn").hidden = false; }
    else { $("igLogoThumb").hidden = true; $("igLogoPlaceholder").hidden = false; $("igRemoveLogoBtn").hidden = true; }

    if (state.sigDataUrl) { $("igSigMiniPreview").src = state.sigDataUrl; $("igSigMiniPreview").hidden = false; $("igClearSigBtn").hidden = false; }
    else { $("igSigMiniPreview").hidden = true; $("igClearSigBtn").hidden = true; }

    if (state.stampDataUrl) { $("igStampMiniPreview").src = state.stampDataUrl; $("igStampMiniPreview").hidden = false; $("igClearStampBtn").hidden = false; }
    else { $("igStampMiniPreview").hidden = true; $("igClearStampBtn").hidden = true; }

    renderItemsEditor();
    renderPreview();
    updateNavCounts();
  }

  /* ---------- Draw Signature Modal ---------- */
  function initSignatureModal() {
    const dlg = $("igSigDialog"), canvas = $("igSigCanvas"), ctx = canvas?.getContext("2d"), applyBtn = $("igSigApply");
    if (!dlg || !canvas || !ctx) return;
    let drawing = false, strokes = [], cur = [];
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
    canvas.addEventListener("pointerdown", (e) => { e.preventDefault(); canvas.setPointerCapture(e.pointerId); drawing = true; cur = [pos(e)]; strokes.push(cur); redraw(); });
    canvas.addEventListener("pointermove", (e) => { if (!drawing) return; cur.push(pos(e)); redraw(); });
    const end = () => { drawing = false; cur = []; };
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
    $("igDrawSigBtn").onclick = () => { strokes = []; redraw(); dlg.showModal(); };
    $("igSigClearPad").onclick = () => { strokes = []; redraw(); };
    $("igSigCancel").onclick = () => dlg.close();
    $("igSigCloseTop").onclick = () => dlg.close();
    applyBtn.onclick = () => {
      if (!strokes.length) return;
      pushUndo(); state.sigDataUrl = canvas.toDataURL("image/png"); dlg.close(); syncFormFromState(); scheduleAutosave(); toast("Signature applied.");
    };
  }

  /* =========================================================
     INIT & EVENT WIRING
     ========================================================= */
  function loadSampleInvoice() {
    pushUndo();
    const issue = todayISO();
    state = migrateState({
      ...createDefaultState(false),
      template: state.template,
      accent: state.accent,
      status: "sent",
      sellerName: "Creative Nerds Digital Pvt. Ltd.",
      sellerGstin: "27AABCC1234K1Z5",
      sellerPan: "AABCC1234K",
      sellerState: "27 - Maharashtra",
      sellerEmail: "billing@creativenerds.in",
      sellerPhone: "+91 22 4890 6200",
      sellerWebsite: "creativenerds.in",
      sellerAddress: "402, Trade Tower, Lower Parel, Mumbai 400013",
      clientName: "Rohan Deshmukh",
      clientCompany: "Meridian Retail Labs",
      clientGstin: "27AADCM8821R1Z2",
      placeOfSupply: "27 - Maharashtra",
      clientEmail: "accounts@meridianlabs.in",
      clientPhone: "+91 98201 55410",
      clientAddress: "Bandra Kurla Complex, Mumbai 400051",
      invoiceNum: "INV-2026-014",
      issueDate: issue,
      paymentTerms: "15",
      dueDate: addDaysISO(issue, 15),
      poNumber: "PO-2026-88",
      items: [
        { id: uid(), name: "UI/UX Product Redesign", desc: "Responsive web app design system", hsn: "998314", qty: 1, unit: "pkg", rate: 45000, discVal: 0, discType: "pct", tax: 18 },
        { id: uid(), name: "Frontend Engineering", desc: "Implementation & QA testing", hsn: "998313", qty: 20, unit: "hrs", rate: 1800, discVal: 5, discType: "pct", tax: 18 },
      ],
      upiId: "creativenerds@okhdfcbank",
      bankName: "HDFC Bank",
      accountNo: "50200012349876",
      ifsc: "HDFC0000240",
      signatoryName: "Rishabh Sharma",
      signatoryRole: "Director · Creative Nerds",
      notes: "Thank you for working with us.",
      terms: TERM_PRESETS.gst,
    });
    syncFormFromState();
    scheduleAutosave();
    switchTab("create");
    toast("Sample invoice loaded.");
  }

  function init() {
    // Populate State & Unit Dropdowns
    ["igSellerState", "igPlaceOfSupply", "ivClSupply"].forEach((id) => {
      const sel = $(id);
      if (!sel) return;
      INDIAN_STATES.forEach((st) => { const o = document.createElement("option"); o.value = st; o.textContent = st; sel.appendChild(o); });
    });
    const unitSel = $("ivPrUnit");
    if (unitSel) UNITS.forEach((u) => { const o = document.createElement("option"); o.value = u; o.textContent = u; unitSel.appendChild(o); });

    // Top Navigation Tabs
    document.querySelectorAll("[data-iv-tab]").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.ivTab)));

    // Overview Buttons
    $("ivOvNewBtn")?.addEventListener("click", () => switchTab("create"));
    $("ivOvSampleBtn")?.addEventListener("click", loadSampleInvoice);
    $("ivOvViewHistBtn")?.addEventListener("click", () => switchTab("history"));
    $("ivOvViewClientsBtn")?.addEventListener("click", () => switchTab("clients"));
    $("ivQaCreate")?.addEventListener("click", () => switchTab("create"));
    $("ivQaAddClient")?.addEventListener("click", () => { switchTab("clients"); openClientModal(null); });
    $("ivQaAddProd")?.addEventListener("click", () => { switchTab("products"); openProductModal(null); });
    $("ivQaHistory")?.addEventListener("click", () => switchTab("history"));
    $("ivHistNewBtn")?.addEventListener("click", () => switchTab("create"));

    // Help & Settings Modals
    $("ivHelpBtn")?.addEventListener("click", () => $("ivHelpDialog").showModal());
    $("ivHelpCloseTop")?.addEventListener("click", () => $("ivHelpDialog").close());
    $("ivHelpOk")?.addEventListener("click", () => $("ivHelpDialog").close());
    $("ivSettingsBtn")?.addEventListener("click", () => {
      const cfg = getNumConfig();
      $("ivNumPrefix").value = cfg.prefix;
      $("ivNumNext").value = String(cfg.nextNum);
      $("ivSettingsDialog").showModal();
    });
    $("ivSettingsCloseTop")?.addEventListener("click", () => $("ivSettingsDialog").close());
    $("ivSettingsClose")?.addEventListener("click", () => $("ivSettingsDialog").close());
    $("ivSaveNumCfgBtn")?.addEventListener("click", () => {
      const cfg = { prefix: $("ivNumPrefix").value || "INV-", nextNum: Math.max(1, parseInt($("ivNumNext").value, 10) || 1) };
      setNumConfig(cfg);
      toast(`Saved numbering (${formatInvoiceNumber(cfg)}).`);
    });

    // Swatches & Template Buttons
    const swEl = $("igSwatches");
    BRAND_SWATCHES.forEach((sw) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "ig-swatch"; b.style.background = sw.hex; b.dataset.hex = sw.hex; b.title = sw.name;
      b.setAttribute("role", "radio"); b.setAttribute("aria-label", sw.name);
      b.onclick = () => { pushUndo(); state.accent = sw.hex; $("ivCustomColor").value = sw.hex; syncFormFromState(); scheduleAutosave(); };
      swEl.appendChild(b);
    });
    $("ivCustomColor")?.addEventListener("input", (e) => { state.accent = e.target.value; renderPreview(); scheduleAutosave(); });

    document.querySelectorAll("#igTemplateRow .ig-tpl-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        pushUndo(); state.template = btn.dataset.tpl;
        document.querySelectorAll("#igTemplateRow .ig-tpl-btn").forEach((b) => { b.classList.toggle("active", b === btn); b.setAttribute("aria-checked", String(b === btn)); });
        renderPreview(); scheduleAutosave();
      });
    });

    // Preview Mode & Zoom
    document.querySelectorAll("[data-prev-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-prev-view]").forEach((b) => b.classList.toggle("active", b === btn));
        $("ivPaperViewport").classList.toggle("is-print-mode", btn.dataset.prevView === "print");
      });
    });
    $("ivZoomIn")?.addEventListener("click", () => { previewZoom = Math.min(1.3, +(previewZoom + 0.1).toFixed(2)); $("ivPaperZoom").style.transform = `scale(${previewZoom})`; $("ivZoomLbl").textContent = `${Math.round(previewZoom * 100)}%`; });
    $("ivZoomOut")?.addEventListener("click", () => { previewZoom = Math.max(0.7, +(previewZoom - 0.1).toFixed(2)); $("ivPaperZoom").style.transform = `scale(${previewZoom})`; $("ivZoomLbl").textContent = `${Math.round(previewZoom * 100)}%`; });

    // Mobile Edit / Preview Switch
    const ws = $("igWorkspace");
    document.querySelectorAll(".iv-mobile-switch [data-pane]").forEach((btn) => {
      btn.addEventListener("click", () => {
        ws.dataset.mobilePane = btn.dataset.pane;
        document.querySelectorAll(".iv-mobile-switch [data-pane]").forEach((b) => { b.classList.toggle("active", b === btn); b.setAttribute("aria-selected", String(b === btn)); });
      });
    });

    // Standard Field Bindings
    const bind = (id, key, opts = {}) => {
      const el = $(id);
      if (!el) return;
      const ev = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(ev, () => {
        if (ev === "change") pushUndo();
        state[key] = el.type === "checkbox" ? el.checked : opts.num ? (el.value === "" ? "" : Math.max(0, Number(el.value) || 0)) : el.value;
        if (opts.onAfter) opts.onAfter();
        renderPreview();
        scheduleAutosave();
      });
    };

    bind("ivStatusSelect", "status");
    bind("igDocType", "docType");
    bind("igCurrency", "currency", { onAfter: renderItemsEditor });
    bind("igTaxMode", "taxMode", { onAfter: renderItemsEditor });
    bind("ivLogoPos", "logoPos");
    bind("ivFontFamily", "fontFamily");
    bind("ivTableStyle", "tableStyle");
    bind("ivSigPos", "sigPos");
    bind("ivFooterText", "footerText");
    bind("igShowHsn", "showHsn", { onAfter: renderItemsEditor });
    bind("igTaxInclusive", "taxInclusive", { onAfter: renderItemsEditor });
    bind("igShowShipTo", "showShipTo", { onAfter: () => { $("igShipToWrap").hidden = !state.showShipTo; } });
    bind("igRoundOff", "roundOff");

    bind("igSellerName", "sellerName");
    bind("igSellerGstin", "sellerGstin");
    bind("igSellerPan", "sellerPan");
    bind("igSellerState", "sellerState");
    bind("igSellerEmail", "sellerEmail");
    bind("igSellerPhone", "sellerPhone");
    bind("igSellerWebsite", "sellerWebsite");
    bind("igSellerAddress", "sellerAddress");

    bind("igClientName", "clientName");
    bind("igClientCompany", "clientCompany");
    bind("igClientGstin", "clientGstin");
    bind("igPlaceOfSupply", "placeOfSupply");
    bind("igClientEmail", "clientEmail");
    bind("igClientPhone", "clientPhone");
    bind("igClientAddress", "clientAddress");
    bind("igShipToAddress", "shipToAddress");

    bind("igInvoiceNum", "invoiceNum");
    bind("igIssueDate", "issueDate", { onAfter: () => { if (state.paymentTerms !== "custom") { state.dueDate = addDaysISO(state.issueDate, Number(state.paymentTerms) || 0); $("igDueDate").value = state.dueDate; } } });
    bind("igPaymentTerms", "paymentTerms", { onAfter: () => { if (state.paymentTerms !== "custom") { state.dueDate = addDaysISO(state.issueDate, Number(state.paymentTerms) || 0); $("igDueDate").value = state.dueDate; } } });
    bind("igDueDate", "dueDate", { onAfter: () => { state.paymentTerms = "custom"; $("igPaymentTerms").value = "custom"; } });
    bind("igPoNumber", "poNumber");
    bind("igRefNumber", "refNumber");

    bind("igDiscountVal", "discountVal", { num: true });
    bind("igDiscountType", "discountType");
    bind("igShipping", "shipping", { num: true });
    bind("igAdditionalCharges", "additionalCharges", { num: true });
    bind("igAmountPaid", "amountPaid", { num: true });

    bind("igUpiId", "upiId");
    bind("igBankName", "bankName");
    bind("igAccountNo", "accountNo");
    bind("igIfsc", "ifsc");
    bind("igPayInstructions", "payInstructions");
    bind("igSignatoryName", "signatoryName");
    bind("igSignatoryRole", "signatoryRole");
    bind("igNotes", "notes");
    bind("igTerms", "terms");

    document.querySelectorAll("[data-term-preset]").forEach((btn) => {
      btn.addEventListener("click", () => { pushUndo(); state.terms = TERM_PRESETS[btn.dataset.termPreset] || ""; $("igTerms").value = state.terms; renderPreview(); scheduleAutosave(); });
    });

    // Save Business Defaults
    $("ivSaveBizBtn")?.addEventListener("click", () => {
      const biz = {
        sellerName: state.sellerName, sellerGstin: state.sellerGstin, sellerPan: state.sellerPan, sellerState: state.sellerState,
        sellerEmail: state.sellerEmail, sellerPhone: state.sellerPhone, sellerWebsite: state.sellerWebsite, sellerAddress: state.sellerAddress,
        upiId: state.upiId, bankName: state.bankName, accountNo: state.accountNo, ifsc: state.ifsc, payInstructions: state.payInstructions,
        signatoryName: state.signatoryName, signatoryRole: state.signatoryRole,
        logoDataUrl: state.logoDataUrl, sigDataUrl: state.sigDataUrl, stampDataUrl: state.stampDataUrl,
      };
      try { localStorage.setItem(COMPANY_KEY, JSON.stringify(biz)); toast("Business defaults saved locally."); } catch (_) { toast("Storage full.", "error"); }
    });

    // Quick Client Load & Save
    $("ivQuickLoadClient")?.addEventListener("change", (e) => {
      const c = getClients().find((x) => x.clientId === e.target.value); e.target.value = "";
      if (c) { loadClientIntoState(c); toast(`Loaded ${c.name}.`); }
    });
    $("ivQuickSaveClientBtn")?.addEventListener("click", () => {
      const name = state.clientName.trim();
      if (!name) { toast("Enter Client Name first.", "error"); return; }
      const clients = getClients();
      const idx = clients.findIndex((c) => c.name.toLowerCase() === name.toLowerCase());
      const obj = {
        clientId: idx >= 0 ? clients[idx].clientId : `cl_${Date.now()}`, savedAt: Date.now(),
        name, company: state.clientCompany.trim(), email: state.clientEmail.trim(), phone: state.clientPhone.trim(),
        gstin: state.clientGstin.trim(), placeOfSupply: state.placeOfSupply, address: state.clientAddress.trim(),
      };
      if (idx >= 0) clients[idx] = obj; else clients.unshift(obj);
      setClients(clients); toast(`Saved client "${name}".`);
    });

    // Quick Insert Saved Product & Add Item
    $("ivQuickAddProd")?.addEventListener("change", (e) => {
      const p = getProducts().find((x) => x.prodId === e.target.value); e.target.value = "";
      if (!p) return;
      pushUndo();
      state.items.push(normalizeItem({ id: uid(), name: p.name, desc: p.desc, hsn: p.sku, qty: 1, unit: p.unit, rate: p.price, tax: p.tax }));
      renderItemsEditor(); renderPreview(); scheduleAutosave();
      toast(`Added "${p.name}".`);
    });
    $("igAddItemBtn")?.addEventListener("click", () => {
      pushUndo();
      state.items.push(normalizeItem({ id: uid(), name: "", desc: "", hsn: "", qty: 1, unit: "pcs", rate: "", discVal: "", discType: "pct", tax: state.taxMode === "none" ? 0 : 18 }));
      renderItemsEditor(); renderPreview(); scheduleAutosave();
    });

    // Auto Invoice Number Button
    $("ivNextNumBtn")?.addEventListener("click", () => {
      pushUndo();
      state.invoiceNum = formatInvoiceNumber(getNumConfig());
      $("igInvoiceNum").value = state.invoiceNum;
      renderPreview(); scheduleAutosave();
    });

    // Clients Modal & Filters
    $("ivAddClientBtn")?.addEventListener("click", () => openClientModal(null));
    $("ivClientCloseTop")?.addEventListener("click", () => $("ivClientModal").close());
    $("ivClientCancel")?.addEventListener("click", () => $("ivClientModal").close());
    $("ivClientSaveBtn")?.addEventListener("click", () => {
      const name = $("ivClName").value.trim();
      if (!name) { toast("Client Name is required.", "error"); return; }
      const clients = getClients();
      const idx = editingClientId ? clients.findIndex((c) => c.clientId === editingClientId) : -1;
      const obj = {
        clientId: idx >= 0 ? clients[idx].clientId : `cl_${Date.now()}`, savedAt: Date.now(),
        name, company: $("ivClCompany").value.trim(), email: $("ivClEmail").value.trim(), phone: $("ivClPhone").value.trim(),
        gstin: $("ivClGstin").value.trim(), placeOfSupply: $("ivClSupply").value, address: $("ivClAddress").value.trim(),
      };
      if (idx >= 0) clients[idx] = obj; else clients.unshift(obj);
      setClients(clients); $("ivClientModal").close(); renderClientsView(); toast(`Saved client ${name}.`);
    });
    $("ivClientSearch")?.addEventListener("input", renderClientsView);
    $("ivClientSort")?.addEventListener("change", renderClientsView);

    // Products Modal & Filter
    $("ivAddProdBtn")?.addEventListener("click", () => openProductModal(null));
    $("ivProdCloseTop")?.addEventListener("click", () => $("ivProdModal").close());
    $("ivProdCancel")?.addEventListener("click", () => $("ivProdModal").close());
    $("ivProdSaveBtn")?.addEventListener("click", () => {
      const name = $("ivPrName").value.trim();
      if (!name) { toast("Product Name is required.", "error"); return; }
      const prods = getProducts();
      const idx = editingProdId ? prods.findIndex((p) => p.prodId === editingProdId) : -1;
      const obj = {
        prodId: idx >= 0 ? prods[idx].prodId : `prod_${Date.now()}`,
        name, sku: $("ivPrSku").value.trim(), desc: $("ivPrDesc").value.trim(),
        unit: $("ivPrUnit").value, price: Math.max(0, Number($("ivPrPrice").value) || 0),
        tax: Math.max(0, Math.min(100, Number($("ivPrTax").value) || 0)),
      };
      if (idx >= 0) prods[idx] = obj; else prods.unshift(obj);
      setProducts(prods); $("ivProdModal").close(); renderProductsView(); toast(`Saved product ${name}.`);
    });
    $("ivProdSearch")?.addEventListener("input", renderProductsView);

    // Record Payment Modal
    $("ivPayCloseTop")?.addEventListener("click", () => $("ivPayModal").close());
    $("ivPayCancel")?.addEventListener("click", () => $("ivPayModal").close());
    $("ivPaySaveBtn")?.addEventListener("click", () => {
      const amt = Math.max(0, Number($("ivPayAmount").value) || 0);
      if (amt <= 0) { toast("Enter a payment amount > 0.", "error"); return; }
      const hist = getHistory();
      const idx = hist.findIndex((h) => h.historyId === payingHistoryId);
      if (idx < 0) return;
      const rec = migrateState(hist[idx]);
      rec.payments.unshift({ id: `pay_${Date.now()}`, amount: amt, date: $("ivPayDate").value || todayISO(), method: $("ivPayMethod").value, ref: $("ivPayRef").value.trim() });
      rec.amountPaid = fromCents(toCents(Number(rec.amountPaid || 0) + amt));
      const calc = calculateTotalsFor(rec);
      if (calc.balanceDue <= 0) rec.status = "paid";
      else if (rec.status === "draft") rec.status = "sent";
      hist[idx] = { ...rec, savedAt: Date.now() };
      setHistory(hist);
      if (state.historyId === rec.historyId) { state = migrateState(rec); syncFormFromState(); }
      $("ivPayModal").close();
      renderHistoryView();
      toast(`Recorded payment of ${fmtMoney(amt, rec.currency)}.`);
    });

    // History Filters
    ["ivHistSearch", "ivHistStatusFilter", "ivHistDateFilter", "ivHistSort"].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener(el.tagName === "SELECT" || el.type === "month" ? "change" : "input", renderHistoryView);
    });

    // Logo, Signature & Stamp Uploads
    $("igLogoInput")?.addEventListener("change", async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { pushUndo(); state.logoDataUrl = await fileToPngDataUrl(f, false); syncFormFromState(); scheduleAutosave(); toast("Logo uploaded."); } catch (err) { toast(err.message, "error"); } });
    $("igRemoveLogoBtn")?.addEventListener("click", () => { pushUndo(); state.logoDataUrl = null; syncFormFromState(); scheduleAutosave(); });
    $("igUploadSigInput")?.addEventListener("change", async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { pushUndo(); state.sigDataUrl = await fileToPngDataUrl(f, true); syncFormFromState(); scheduleAutosave(); toast("Signature uploaded."); } catch (err) { toast(err.message, "error"); } });
    $("igClearSigBtn")?.addEventListener("click", () => { pushUndo(); state.sigDataUrl = null; syncFormFromState(); scheduleAutosave(); });
    $("igUploadStampInput")?.addEventListener("change", async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { pushUndo(); state.stampDataUrl = await fileToPngDataUrl(f, true); syncFormFromState(); scheduleAutosave(); toast("Stamp uploaded."); } catch (err) { toast(err.message, "error"); } });
    $("igClearStampBtn")?.addEventListener("click", () => { pushUndo(); state.stampDataUrl = null; syncFormFromState(); scheduleAutosave(); });

    // Toolbar Actions
    $("ivUndoBtn")?.addEventListener("click", doUndo);
    $("ivRedoBtn")?.addEventListener("click", doRedo);
    document.addEventListener("keydown", (e) => {
      const a = document.activeElement;
      if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); doRedo(); }
    });

    $("igSampleBtn")?.addEventListener("click", loadSampleInvoice);
    $("igSaveDraftBtn")?.addEventListener("click", () => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(state)); toast("Draft saved locally."); } catch (_) { toast("Storage full.", "error"); } });
    $("ivSaveHistoryBtn")?.addEventListener("click", () => saveCurrentInvoiceToHistory(false));
    $("ivDuplicateCurBtn")?.addEventListener("click", () => duplicateInvoiceRecord(state));

    $("igResetBtn")?.addEventListener("click", async () => {
      const ok = await confirmAction("Reset Current Invoice?", "Clear the current invoice form? Saved clients, products, and history remain intact.");
      if (!ok) return;
      pushUndo(); state = createDefaultState(true);
      try { localStorage.removeItem(DRAFT_KEY); } catch (_) {}
      syncFormFromState(); toast("Invoice cleared.");
    });

    $("ivExportCsvBtn")?.addEventListener("click", exportCsv);
    $("igExportXmlBtn")?.addEventListener("click", () => {
      const slug = (state.invoiceNum || "invoice").replace(/[^a-z0-9-_]+/gi, "-");
      downloadBlob(new Blob([buildTallyXml()], { type: "application/xml" }), `${slug}-tally.xml`);
      toast("Exported Tally XML.");
    });
    $("igExportJsonBtn")?.addEventListener("click", () => {
      const slug = (state.invoiceNum || "invoice").replace(/[^a-z0-9-_]+/gi, "-");
      downloadBlob(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }), `${slug}.json`);
      toast("Exported JSON backup.");
    });
    $("igImportJsonInput")?.addEventListener("change", async (e) => {
      const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed || !Array.isArray(parsed.items)) throw new Error("Invalid invoice JSON.");
        pushUndo(); state = migrateState(parsed); syncFormFromState(); scheduleAutosave();
        $("ivSettingsDialog")?.close(); switchTab("create"); toast("Invoice restored.");
      } catch (err) { toast(err.message || "Import failed.", "error"); }
    });
    $("ivDeleteAllBtn")?.addEventListener("click", async () => {
      const ok = await confirmAction("Delete All Local Invoice Data?", "Wipe all saved drafts, clients, products, company defaults, and invoice history from this browser?");
      if (!ok) return;
      [DRAFT_KEY, HISTORY_KEY, CLIENTS_KEY, PRODUCTS_KEY, COMPANY_KEY, NUM_CFG_KEY].forEach((k) => { try { localStorage.removeItem(k); } catch (_) {} });
      state = createDefaultState(false);
      $("ivSettingsDialog").close();
      syncFormFromState();
      renderOverview();
      toast("All local invoice data deleted.");
    });

    $("igPrintBtn")?.addEventListener("click", () => window.print());

    $("igDownloadPdfBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const bytes = await generateInvoicePdfBytesFor(state);
        const slug = (state.invoiceNum || "invoice").replace(/[^a-z0-9-_]+/gi, "-");
        downloadBlob(new Blob([bytes], { type: "application/pdf" }), `${slug}.pdf`);
        saveCurrentInvoiceToHistory(true);
        toast(`Downloaded ${slug}.pdf`);
      } catch (err) { toast(err.message || "PDF export failed.", "error"); }
      finally { btn.disabled = false; }
    });

    $("igSignInOpenSignBtn")?.addEventListener("click", async () => {
      const btn = $("igSignInOpenSignBtn"); btn.disabled = true;
      try {
        const bytes = await generateInvoicePdfBytesFor(state);
        let bin = ""; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const slug = (state.invoiceNum || "invoice").replace(/[^a-z0-9-_]+/gi, "-");
        sessionStorage.setItem("opensign:generatedInvoicePdf", JSON.stringify({ fileName: `${slug}.pdf`, base64: btoa(bin) }));
        window.location.href = "index.html?loadInvoice=1";
      } catch (_) { toast("Unable to open in Open Sign PDF editor.", "error"); btn.disabled = false; }
    });

    initSignatureModal();

    // Restore backward-compatible draft
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.items) && parsed.items.length) state = migrateState(parsed);
      }
    } catch (_) {}

    // Pick up signature from Signature Generator handoff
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

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const INDIAN_STATES = [
    "", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu & Kashmir",
    "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Madhya Pradesh", "Maharashtra",
    "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry",
    "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
    "Uttar Pradesh", "Uttarakhand", "West Bengal", "Outside India",
  ];

  const CURRENCIES = {
    INR: { code: "INR", symbol: "₹", pdfSym: "Rs. ", locale: "en-IN", unit: "Rupees", subunit: "Paise", indianWords: true },
    USD: { code: "USD", symbol: "$", pdfSym: "$", locale: "en-US", unit: "Dollars", subunit: "Cents", indianWords: false },
    EUR: { code: "EUR", symbol: "€", pdfSym: "EUR ", locale: "en-IE", unit: "Euros", subunit: "Cents", indianWords: false },
    GBP: { code: "GBP", symbol: "£", pdfSym: "GBP ", locale: "en-GB", unit: "Pounds", subunit: "Pence", indianWords: false },
    AED: { code: "AED", symbol: "د.إ ", pdfSym: "AED ", locale: "en-AE", unit: "Dirhams", subunit: "Fils", indianWords: false },
    SGD: { code: "SGD", symbol: "S$", pdfSym: "SGD ", locale: "en-SG", unit: "Dollars", subunit: "Cents", indianWords: false },
  };

  const UNITS = ["Nos", "Hours", "Days", "Months", "Kg", "Set", "Custom"];

  const DEFAULT_TERMS = [
    "This quotation is valid until the mentioned expiry date.",
    "Work will commence after confirmation from the customer.",
    "Payment terms will be mutually agreed upon.",
    "Any additional work outside the agreed scope will be quoted separately.",
    "Prices are subject to the stated taxes.",
    "Delivery timelines will be confirmed after approval.",
  ];

  const IDB_NAME = "OpenSignQuotationDB";
  const IDB_VERSION = 1;
  const STORE_QUOTES = "savedQuotations";
  const STORE_COMPANY = "companyProfile";

  let uidSeq = 1;
  const uid = (p) => `${p}_${Date.now()}_${uidSeq++}`;

  function todayIso(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function createDefaultQuotation(nextSeq = 1) {
    const yr = new Date().getFullYear();
    return {
      id: uid("quo"),
      company: {
        name: "Acme Digital Solutions Pvt. Ltd.",
        logoDataUrl: null,
        address: "Senapati Bapat Marg, Lower Parel, Mumbai 400013",
        email: "quotes@example.com",
        phone: "+91 22 4890 6200",
        website: "https://example.com",
        gstin: "",
        pan: "",
        state: "Maharashtra",
        authorizedPerson: "Meera Nair",
      },
      customer: {
        type: "business", // 'individual' | 'business'
        name: "Rohan Verma",
        companyName: "Verma Retail Ventures",
        address: "Bandra Kurla Complex, Mumbai, Maharashtra 400051",
        email: "rohan@example.com",
        phone: "+91 98201 55443",
        gstin: "",
        state: "Maharashtra",
        placeOfSupply: "Maharashtra",
      },
      details: {
        number: `OS/QUO/${yr}/${String(nextSeq).padStart(3, "0")}`,
        date: todayIso(0),
        validUntil: todayIso(15),
        referenceNo: "",
        projectName: "Corporate Website & Brand Identity",
        subject: "Quotation for Website Design, SEO & Logo Identity",
        preparedBy: "Meera Nair",
        currency: "INR",
        status: "Draft", // Draft | Sent | Accepted | Rejected | Expired
      },
      taxConfig: {
        mode: "gst", // 'none' | 'gst' | 'custom'
        gstType: "intra", // 'intra' (CGST+SGST) | 'inter' (IGST)
        gstTypeManual: false,
        customTaxLabel: "Tax",
      },
      items: [
        {
          id: uid("it"),
          name: "Website Design",
          description: "Responsive 8-page business website with CMS setup",
          hsn: "998314",
          qty: "1",
          unit: "Nos",
          customUnit: "",
          rate: "25000",
          discType: "pct", // 'pct' | 'fixed'
          discVal: "10",
          taxRate: "18",
        },
        {
          id: uid("it"),
          name: "SEO Services",
          description: "Technical SEO audit, on-page optimization & monthly reporting",
          hsn: "998361",
          qty: "3",
          unit: "Months",
          customUnit: "",
          rate: "5000",
          discType: "pct",
          discVal: "0",
          taxRate: "18",
        },
        {
          id: uid("it"),
          name: "Logo Design",
          description: "Primary logo, monochrome lockups & vector source files",
          hsn: "998391",
          qty: "1",
          unit: "Set",
          customUnit: "",
          rate: "8000",
          discType: "fixed",
          discVal: "500",
          taxRate: "18",
        },
      ],
      charges: [], // { id, label, amount, taxable, taxRate }
      adjustments: {
        docDiscType: "pct", // 'pct' | 'fixed'
        docDiscVal: "0",
        roundOff: false,
        advanceAmount: "0",
      },
      terms: [...DEFAULT_TERMS],
      paymentInstructions: "50% advance upon quotation approval and 50% upon final delivery.",
      includeBankDetails: false,
      bankDetails: {
        accountName: "",
        bankName: "",
        accountNumber: "",
        ifsc: "",
        upiId: "",
      },
      notes: {
        customerNotes: "Thank you for considering our proposal. Please reach out if you would like to adjust any deliverable.",
        projectScope: "",
        deliveryTimeline: "3 to 4 weeks from advance confirmation",
        warrantyInfo: "30 days post-launch technical support included",
        paymentTerms: "NEFT / IMPS / UPI within 7 days of milestone sign-off",
        specialInstructions: "",
        customEndMessage: "We look forward to working with you!",
      },
      design: {
        template: "modern", // 'modern' | 'corporate' | 'creative'
        primaryColor: "#056cb8",
        secondaryColor: "#0b132b",
        fontFamily: "Plus Jakarta Sans",
        logoSize: "42",
        tableStyle: "striped", // 'striped' | 'bordered' | 'minimal'
        headerLayout: "split", // 'split' | 'centered'
        footerText: "This is a computer-generated quotation.",
      },
    };
  }

  let state = createDefaultQuotation(1);
  let savedQuotations = [];
  let lastCalc = null;

  /* ---------- IndexedDB Local Storage Helpers ---------- */
  function openDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("IndexedDB unavailable"));
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_QUOTES)) {
          db.createObjectStore(STORE_QUOTES, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_COMPANY)) {
          db.createObjectStore(STORE_COMPANY);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbGetAllQuotes() {
    try {
      const db = await openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_QUOTES, "readonly");
        const req = tx.objectStore(STORE_QUOTES).getAll();
        req.onsuccess = () => {
          db.close();
          const arr = req.result || [];
          arr.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
          resolve(arr);
        };
        req.onerror = () => { db.close(); resolve([]); };
      });
    } catch (_) {
      return [];
    }
  }

  async function idbPutQuote(record) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUOTES, "readwrite");
      tx.objectStore(STORE_QUOTES).put(record);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function idbDeleteQuote(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUOTES, "readwrite");
      tx.objectStore(STORE_QUOTES).delete(id);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function idbClearAllQuotes() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUOTES, "readwrite");
      tx.objectStore(STORE_QUOTES).clear();
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function idbGetCompanyProfile() {
    try {
      const db = await openDb();
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_COMPANY, "readonly");
        const req = tx.objectStore(STORE_COMPANY).get("default");
        req.onsuccess = () => { db.close(); resolve(req.result || null); };
        req.onerror = () => { db.close(); resolve(null); };
      });
    } catch (_) {
      return null;
    }
  }

  async function idbSaveCompanyProfile(profile) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COMPANY, "readwrite");
      tx.objectStore(STORE_COMPANY).put(profile, "default");
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function idbClearCompanyProfile() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_COMPANY, "readwrite");
      tx.objectStore(STORE_COMPANY).delete("default");
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  /* ---------- Toast & Confirmation ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3400);
  }

  function confirmAction(title, msg) {
    const dlg = $("qgConfirmDialog");
    if (!dlg) return Promise.resolve(window.confirm(msg));
    $("qgConfirmTitle").textContent = title;
    $("qgConfirmMsg").textContent = msg;
    return new Promise((resolve) => {
      const ok = $("qgConfirmOk");
      const cancel = $("qgConfirmCancel");
      const top = $("qgConfirmCloseTop");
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
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function toCents(n) {
    return Math.round(Number(n) * 100);
  }

  function fromCents(c) {
    return Math.round(c) / 100;
  }

  function parseNonNeg(raw, allowEmpty = true) {
    const s = String(raw ?? "").trim();
    if (s === "") return allowEmpty ? { ok: true, val: 0, cents: 0 } : { ok: false, val: 0, cents: 0 };
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0) return { ok: false, val: 0, cents: 0 };
    return { ok: true, val: n, cents: toCents(n) };
  }

  function formatMoney(amount, forPdf = false) {
    const cur = CURRENCIES[state.details.currency] || CURRENCIES.INR;
    const sym = forPdf ? cur.pdfSym : cur.symbol;
    const abs = Math.abs(amount);
    const hasDec = Math.abs(abs - Math.round(abs)) > 0.001;
    const numStr = abs.toLocaleString(cur.locale, {
      minimumFractionDigits: hasDec ? 2 : 0,
      maximumFractionDigits: 2,
    });
    return `${amount < 0 ? "-" : ""}${sym}${numStr}`;
  }

  function amountToWords(amount) {
    const cur = CURRENCIES[state.details.currency] || CURRENCIES.INR;
    const isNeg = amount < 0;
    const totalCents = Math.abs(toCents(amount));
    const whole = Math.floor(totalCents / 100);
    const sub = totalCents % 100;

    const ones = [
      "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
      "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
      "Seventeen", "Eighteen", "Nineteen",
    ];
    const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

    const twoD = (n) => (n < 20 ? ones[n] : tens[Math.floor(n / 10)] + (n % 10 ? `-${ones[n % 10]}` : ""));
    const threeD = (n) => {
      const h = Math.floor(n / 100);
      const r = n % 100;
      if (h && r) return `${ones[h]} Hundred ${twoD(r)}`;
      if (h) return `${ones[h]} Hundred`;
      return twoD(r);
    };

    let words = "";
    if (whole === 0) {
      words = "Zero";
    } else if (cur.indianWords) {
      const parts = [];
      const cr = Math.floor(whole / 10000000);
      const lk = Math.floor((whole % 10000000) / 100000);
      const th = Math.floor((whole % 100000) / 1000);
      const hd = whole % 1000;
      if (cr) parts.push(`${twoD(cr)} Crore`);
      if (lk) parts.push(`${twoD(lk)} Lakh`);
      if (th) parts.push(`${twoD(th)} Thousand`);
      if (hd) parts.push(threeD(hd));
      words = parts.join(" ");
    } else {
      const parts = [];
      const bil = Math.floor(whole / 1000000000);
      const mil = Math.floor((whole % 1000000000) / 1000000);
      const th = Math.floor((whole % 1000000) / 1000);
      const hd = whole % 1000;
      if (bil) parts.push(`${threeD(bil)} Billion`);
      if (mil) parts.push(`${threeD(mil)} Million`);
      if (th) parts.push(`${threeD(th)} Thousand`);
      if (hd) parts.push(threeD(hd));
      words = parts.join(" ");
    }

    const negPrefix = isNeg ? "Minus " : "";
    if (cur.code === "INR") {
      return `${negPrefix}Rupees ${words}${sub > 0 ? ` and ${twoD(sub)} Paise` : ""} Only.`;
    }
    return `${negPrefix}${words} ${cur.unit}${sub > 0 ? ` and ${twoD(sub)} ${cur.subunit}` : ""} Only.`;
  }

  /* ---------- Core Decimal-Safe Calculation & Validation Engine ---------- */
  function calculateQuotation() {
    const errors = [];

    if (!state.company.name.trim()) errors.push("Company Name is required (Step 1).");
    if (!state.customer.name.trim()) errors.push("Customer Name is required (Step 2).");
    if (!state.details.date) errors.push("Valid Quotation Date is required.");
    if (!state.details.validUntil) {
      errors.push("Valid Expiry Date (Valid Until) is required.");
    } else if (state.details.date && state.details.validUntil < state.details.date) {
      errors.push("Expiry date (Valid Until) cannot be earlier than Quotation Date.");
    }
    if (!state.items.length) errors.push("Add at least one product or service line item.");

    // Duplicate quotation number check in saved records
    const qNoLow = state.details.number.trim().toLowerCase();
    if (!qNoLow) {
      errors.push("Quotation Number is required.");
    } else if (savedQuotations.some((q) => q.id !== state.id && (q.details?.number || "").trim().toLowerCase() === qNoLow)) {
      errors.push(`Quotation Number "${state.details.number}" already exists in your saved quotations.`);
    }

    const taxMode = state.taxConfig.mode; // 'none' | 'gst' | 'custom'
    const isIntra = state.taxConfig.gstType === "intra";

    let totalBaseCents = 0;
    let totalLineDiscountCents = 0;
    let taxableSubtotalCents = 0;
    let totalTaxCents = 0;
    let cgstCents = 0;
    let sgstCents = 0;
    let igstCents = 0;

    const evaluatedItems = state.items.map((it, idx) => {
      const qP = parseNonNeg(it.qty, false);
      const rP = parseNonNeg(it.rate, false);
      const dP = parseNonNeg(it.discVal, true);
      const tP = parseNonNeg(it.taxRate, true);

      const rowErrs = [];
      if (!it.name.trim()) rowErrs.push("Item name required");
      if (!qP.ok || qP.val <= 0) rowErrs.push("Qty must be > 0");
      if (!rP.ok) rowErrs.push("Invalid rate");
      if (!dP.ok) rowErrs.push("Invalid discount");
      if (!tP.ok || tP.val > 100) rowErrs.push("Tax must be 0–100%");

      const baseCents = qP.ok && rP.ok ? Math.round(qP.val * rP.val * 100) : 0;
      let discCents = 0;
      if (dP.ok) {
        if (it.discType === "pct") {
          if (dP.val > 100) rowErrs.push("Discount % cannot exceed 100%");
          discCents = Math.round((baseCents * Math.min(100, dP.val)) / 100);
        } else {
          if (dP.cents > baseCents) rowErrs.push("Fixed discount cannot exceed line base amount");
          discCents = Math.min(baseCents, dP.cents);
        }
      }

      const taxableCents = Math.max(0, baseCents - discCents);
      const effTaxRate = taxMode === "none" ? 0 : tP.ok ? tP.val : 0;
      const lineTaxCents = Math.round((taxableCents * effTaxRate) / 100);
      const lineTotalCents = taxableCents + lineTaxCents;

      totalBaseCents += baseCents;
      totalLineDiscountCents += discCents;
      taxableSubtotalCents += taxableCents;
      totalTaxCents += lineTaxCents;

      if (taxMode === "gst") {
        if (isIntra) {
          const half = Math.round(lineTaxCents / 2);
          cgstCents += half;
          sgstCents += lineTaxCents - half;
        } else {
          igstCents += lineTaxCents;
        }
      }

      if (rowErrs.length) {
        errors.push(`Item #${idx + 1} (${it.name.trim() || "Untitled"}): ${rowErrs.join(", ")}`);
      }

      return {
        item: it,
        rowErrs,
        baseAmount: fromCents(baseCents),
        discountAmount: fromCents(discCents),
        taxableAmount: fromCents(taxableCents),
        taxRate: effTaxRate,
        taxAmount: fromCents(lineTaxCents),
        lineTotal: fromCents(lineTotalCents),
      };
    });

    // Additional Charges (each explicitly taxable or non-taxable)
    let chargesBaseCents = 0;
    let chargesTaxCents = 0;
    const evaluatedCharges = state.charges.map((ch, idx) => {
      const aP = parseNonNeg(ch.amount, true);
      const tP = parseNonNeg(ch.taxRate, true);
      if (!aP.ok) errors.push(`Additional Charge #${idx + 1}: invalid amount.`);
      const amtCents = aP.ok ? aP.cents : 0;
      const effRate = ch.taxable && taxMode !== "none" && tP.ok ? tP.val : 0;
      const cTaxCents = Math.round((amtCents * effRate) / 100);

      chargesBaseCents += amtCents;
      chargesTaxCents += cTaxCents;
      totalTaxCents += cTaxCents;

      if (taxMode === "gst" && cTaxCents > 0) {
        if (isIntra) {
          const half = Math.round(cTaxCents / 2);
          cgstCents += half;
          sgstCents += cTaxCents - half;
        } else {
          igstCents += cTaxCents;
        }
      }

      return {
        charge: ch,
        amount: fromCents(amtCents),
        taxRate: effRate,
        taxAmount: fromCents(cTaxCents),
        total: fromCents(amtCents + cTaxCents),
      };
    });

    // Document-level discount (applied once, never double-counted)
    const docDiscP = parseNonNeg(state.adjustments.docDiscVal, true);
    let docDiscountCents = 0;
    if (!docDiscP.ok) {
      errors.push("Document-level discount must be a valid non-negative number.");
    } else if (state.adjustments.docDiscType === "pct") {
      if (docDiscP.val > 100) errors.push("Document discount % cannot exceed 100%.");
      docDiscountCents = Math.round((taxableSubtotalCents * Math.min(100, docDiscP.val)) / 100);
    } else {
      if (docDiscP.cents > taxableSubtotalCents) errors.push("Document fixed discount cannot exceed taxable subtotal.");
      docDiscountCents = Math.min(taxableSubtotalCents, docDiscP.cents);
    }

    const totalDiscountCents = totalLineDiscountCents + docDiscountCents;

    // Grand Total = Taxable Subtotal + Total Tax + Additional Charges - Document-Level Discount
    let preRoundGrandCents = Math.max(0, taxableSubtotalCents + totalTaxCents + chargesBaseCents - docDiscountCents);
    let roundOffCents = 0;
    let grandTotalCents = preRoundGrandCents;

    if (state.adjustments.roundOff) {
      grandTotalCents = Math.round(preRoundGrandCents / 100) * 100;
      roundOffCents = grandTotalCents - preRoundGrandCents;
    }

    const advP = parseNonNeg(state.adjustments.advanceAmount, true);
    if (!advP.ok) errors.push("Advance Amount must be a valid non-negative number.");
    const advanceCents = advP.ok ? Math.min(grandTotalCents, advP.cents) : 0;
    const balancePayableCents = Math.max(0, grandTotalCents - advanceCents);

    return {
      valid: errors.length === 0,
      errors,
      evaluatedItems,
      evaluatedCharges,
      subtotal: fromCents(taxableSubtotalCents),
      lineDiscount: fromCents(totalLineDiscountCents),
      docDiscount: fromCents(docDiscountCents),
      totalDiscount: fromCents(totalDiscountCents),
      totalTax: fromCents(totalTaxCents),
      cgst: fromCents(cgstCents),
      sgst: fromCents(sgstCents),
      igst: fromCents(igstCents),
      chargesTotal: fromCents(chargesBaseCents),
      roundOff: fromCents(roundOffCents),
      grandTotal: fromCents(grandTotalCents),
      advanceAmount: fromCents(advanceCents),
      balancePayable: fromCents(balancePayableCents),
    };
  }

  /* ---------- Render Dynamic Line Items, Charges & Terms ---------- */
  function renderLineItems() {
    const list = $("qgItemsList");
    if (!list) return;
    list.innerHTML = "";

    state.items.forEach((it, idx) => {
      const card = document.createElement("div");
      card.className = "qg-item-card";

      const unitOpts = UNITS.map((u) => `<option value="${u}"${it.unit === u ? " selected" : ""}>${u}</option>`).join("");
      const taxDisabled = state.taxConfig.mode === "none" ? " disabled" : "";

      card.innerHTML = `
        <div class="qg-item-top">
          <div class="qg-field">
            <label>Item #${idx + 1} Name *</label>
            <input type="text" class="qg-input" placeholder="e.g. Website Design" value="${esc(it.name)}" data-it-field="name" />
          </div>
          <div class="qg-field">
            <label>HSN / SAC (Opt.)</label>
            <input type="text" class="qg-input" placeholder="998314" value="${esc(it.hsn)}" data-it-field="hsn" />
          </div>
          <div style="display:inline-flex;gap:4px">
            <button type="button" class="qg-icon-btn" data-it-up title="Move up" ${idx === 0 ? "disabled" : ""}>↑</button>
            <button type="button" class="qg-icon-btn" data-it-down title="Move down" ${idx === state.items.length - 1 ? "disabled" : ""}>↓</button>
            <button type="button" class="qg-icon-btn" data-it-dup title="Duplicate">⧉</button>
            <button type="button" class="qg-icon-btn danger" data-it-del title="Delete" ${state.items.length <= 1 ? "disabled" : ""}>×</button>
          </div>
        </div>

        <div class="qg-field">
          <input type="text" class="qg-input" placeholder="Optional item description or deliverables..." value="${esc(it.description)}" data-it-field="description" />
        </div>

        <div class="qg-item-nums">
          <div class="qg-field">
            <label>Qty</label>
            <input type="number" class="qg-input" min="0" step="any" value="${esc(it.qty)}" data-it-field="qty" />
          </div>
          <div class="qg-field">
            <label>Unit</label>
            <select class="qg-select" data-it-field="unit">${unitOpts}</select>
          </div>
          <div class="qg-field">
            <label>Rate</label>
            <input type="number" class="qg-input" min="0" step="any" value="${esc(it.rate)}" data-it-field="rate" />
          </div>
          <div class="qg-field">
            <label>Discount</label>
            <div class="qg-disc-combo">
              <input type="number" class="qg-input" min="0" step="any" value="${esc(it.discVal)}" data-it-field="discVal" />
              <select class="qg-select" data-it-field="discType" aria-label="Discount type">
                <option value="pct"${it.discType === "pct" ? " selected" : ""}>%</option>
                <option value="fixed"${it.discType === "fixed" ? " selected" : ""}>Amt</option>
              </select>
            </div>
          </div>
          <div class="qg-field">
            <label>Tax %</label>
            <input type="number" class="qg-input" min="0" max="100" step="any" value="${esc(it.taxRate)}" data-it-field="taxRate"${taxDisabled} />
          </div>
          <div class="qg-field">
            <label>Amount</label>
            <div class="qg-item-total-box" id="qg_it_tot_${it.id}">₹0</div>
          </div>
        </div>

        <div class="qg-field" id="qg_cust_u_${it.id}" ${it.unit === "Custom" ? "" : "hidden"}>
          <input type="text" class="qg-input" placeholder="Enter custom unit (e.g. Sq.ft, License)" value="${esc(it.customUnit)}" data-it-field="customUnit" />
        </div>
      `;

      card.querySelectorAll("[data-it-field]").forEach((el) => {
        const f = el.dataset.itField;
        const ev = el.tagName === "SELECT" ? "change" : "input";
        el.addEventListener(ev, () => {
          it[f] = el.value;
          if (f === "unit") {
            const cuWrap = $(`qg_cust_u_${it.id}`);
            if (cuWrap) cuWrap.hidden = el.value !== "Custom";
          }
          refreshCalculationAndPreview();
        });
      });

      card.querySelector("[data-it-up]").addEventListener("click", () => {
        if (idx === 0) return;
        [state.items[idx - 1], state.items[idx]] = [state.items[idx], state.items[idx - 1]];
        renderLineItems();
        refreshCalculationAndPreview();
      });
      card.querySelector("[data-it-down]").addEventListener("click", () => {
        if (idx >= state.items.length - 1) return;
        [state.items[idx + 1], state.items[idx]] = [state.items[idx], state.items[idx + 1]];
        renderLineItems();
        refreshCalculationAndPreview();
      });
      card.querySelector("[data-it-dup]").addEventListener("click", () => {
        const copy = { ...it, id: uid("it") };
        state.items.splice(idx + 1, 0, copy);
        renderLineItems();
        refreshCalculationAndPreview();
      });
      card.querySelector("[data-it-del]").addEventListener("click", () => {
        if (state.items.length <= 1) return;
        state.items = state.items.filter((x) => x.id !== it.id);
        renderLineItems();
        refreshCalculationAndPreview();
      });

      list.appendChild(card);
    });
  }

  function renderCharges() {
    const list = $("qgChargesList");
    if (!list) return;
    list.innerHTML = "";

    if (!state.charges.length) {
      list.innerHTML = `<p class="qg-hint">No additional charges added. Add shipping, delivery, packaging, or installation charges if needed.</p>`;
      return;
    }

    state.charges.forEach((ch) => {
      const row = document.createElement("div");
      row.className = "qg-charge-row";
      row.innerHTML = `
        <input type="text" class="qg-input" placeholder="Shipping / Delivery / Installation" value="${esc(ch.label)}" data-ch="label" />
        <input type="number" class="qg-input" min="0" step="any" placeholder="Amount" value="${esc(ch.amount)}" data-ch="amount" />
        <label class="qg-toggle-label" style="font-size:12px"><input type="checkbox" data-ch="taxable" ${ch.taxable ? "checked" : ""} /> Taxable</label>
        <input type="number" class="qg-input" min="0" max="100" step="any" placeholder="Tax %" value="${esc(ch.taxRate)}" data-ch="taxRate" ${ch.taxable && state.taxConfig.mode !== "none" ? "" : "disabled"} />
        <button type="button" class="qg-icon-btn danger" data-ch-del title="Remove">×</button>
      `;

      row.querySelector('[data-ch="label"]').addEventListener("input", (e) => { ch.label = e.target.value; refreshCalculationAndPreview(); });
      row.querySelector('[data-ch="amount"]').addEventListener("input", (e) => { ch.amount = e.target.value; refreshCalculationAndPreview(); });
      row.querySelector('[data-ch="taxable"]').addEventListener("change", (e) => {
        ch.taxable = e.target.checked;
        renderCharges();
        refreshCalculationAndPreview();
      });
      row.querySelector('[data-ch="taxRate"]').addEventListener("input", (e) => { ch.taxRate = e.target.value; refreshCalculationAndPreview(); });
      row.querySelector("[data-ch-del]").addEventListener("click", () => {
        state.charges = state.charges.filter((x) => x.id !== ch.id);
        renderCharges();
        refreshCalculationAndPreview();
      });

      list.appendChild(row);
    });
  }

  function renderTerms() {
    const list = $("qgTermsList");
    if (!list) return;
    list.innerHTML = "";

    state.terms.forEach((t, idx) => {
      const row = document.createElement("div");
      row.className = "qg-term-row";
      row.innerHTML = `
        <input type="text" class="qg-input" value="${esc(t)}" aria-label="Term ${idx + 1}" />
        <button type="button" class="qg-icon-btn" data-t-up ${idx === 0 ? "disabled" : ""} title="Move up">↑</button>
        <button type="button" class="qg-icon-btn" data-t-down ${idx === state.terms.length - 1 ? "disabled" : ""} title="Move down">↓</button>
        <button type="button" class="qg-icon-btn danger" data-t-del title="Remove">×</button>
      `;
      row.querySelector("input").addEventListener("input", (e) => {
        state.terms[idx] = e.target.value;
        renderLivePreview();
      });
      row.querySelector("[data-t-up]").addEventListener("click", () => {
        if (idx === 0) return;
        [state.terms[idx - 1], state.terms[idx]] = [state.terms[idx], state.terms[idx - 1]];
        renderTerms();
        renderLivePreview();
      });
      row.querySelector("[data-t-down]").addEventListener("click", () => {
        if (idx >= state.terms.length - 1) return;
        [state.terms[idx + 1], state.terms[idx]] = [state.terms[idx], state.terms[idx + 1]];
        renderTerms();
        renderLivePreview();
      });
      row.querySelector("[data-t-del]").addEventListener("click", () => {
        state.terms.splice(idx, 1);
        renderTerms();
        renderLivePreview();
      });
      list.appendChild(row);
    });
  }

  /* ---------- Refresh Summary Panel & Full Live Quotation Preview ---------- */
  function refreshCalculationAndPreview() {
    const calc = calculateQuotation();
    lastCalc = calc;

    // Inline row totals
    calc.evaluatedItems.forEach((ev) => {
      const box = $(`qg_it_tot_${ev.item.id}`);
      if (box) box.textContent = formatMoney(ev.lineTotal);
    });

    // Right Sticky Summary Card
    $("qgSumGrand").textContent = formatMoney(calc.grandTotal);
    $("qgSumWords").textContent = amountToWords(calc.grandTotal);
    $("qgSumSub").textContent = formatMoney(calc.subtotal);
    $("qgSumDisc").textContent = calc.totalDiscount > 0 ? `− ${formatMoney(calc.totalDiscount)}` : formatMoney(0);

    const taxRows = $("qgSumTaxRows");
    if (state.taxConfig.mode === "none") {
      taxRows.innerHTML = `<div class="qg-sum-row"><span>Tax</span><strong>No Tax</strong></div>`;
    } else if (state.taxConfig.mode === "gst") {
      taxRows.innerHTML =
        state.taxConfig.gstType === "intra"
          ? `<div class="qg-sum-row"><span>CGST</span><strong>${esc(formatMoney(calc.cgst))}</strong></div>
             <div class="qg-sum-row"><span>SGST</span><strong>${esc(formatMoney(calc.sgst))}</strong></div>`
          : `<div class="qg-sum-row"><span>IGST</span><strong>${esc(formatMoney(calc.igst))}</strong></div>`;
    } else {
      taxRows.innerHTML = `<div class="qg-sum-row"><span>${esc(state.taxConfig.customTaxLabel || "Tax")}</span><strong>${esc(formatMoney(calc.totalTax))}</strong></div>`;
    }

    $("qgSumCharges").textContent = formatMoney(calc.chargesTotal);
    $("qgSumRoundRow").hidden = !state.adjustments.roundOff;
    $("qgSumRound").textContent = `${calc.roundOff >= 0 ? "+" : ""}${formatMoney(calc.roundOff)}`;

    $("qgSumAdvRow").hidden = calc.advanceAmount <= 0;
    $("qgSumAdv").textContent = `− ${formatMoney(calc.advanceAmount)}`;
    $("qgSumBalRow").hidden = calc.advanceAmount <= 0;
    $("qgSumBal").textContent = formatMoney(calc.balancePayable);

    // Inline Validation Alerts
    const alertUl = $("qgValAlerts");
    alertUl.innerHTML = "";
    if (calc.errors.length) {
      alertUl.hidden = false;
      calc.errors.forEach((msg) => {
        const li = document.createElement("li");
        li.textContent = msg;
        alertUl.appendChild(li);
      });
    } else {
      alertUl.hidden = true;
    }

    renderLivePreview();
  }

  function renderLivePreview() {
    const stage = $("qgPreviewStage");
    if (!stage || !lastCalc) return;
    const calc = lastCalc;
    const co = state.company;
    const cu = state.customer;
    const dt = state.details;
    const ds = state.design;
    const showTax = state.taxConfig.mode !== "none";
    const hasHsn = state.items.some((i) => i.hsn.trim());

    const rowsHtml = calc.evaluatedItems
      .map((ev, idx) => {
        const unitLabel = ev.item.unit === "Custom" ? ev.item.customUnit || "Unit" : ev.item.unit;
        const discText =
          Number(ev.item.discVal) > 0
            ? ev.item.discType === "pct"
              ? `${ev.item.discVal}%`
              : formatMoney(ev.discountAmount)
            : "—";
        return `
          <tr>
            <td>${idx + 1}</td>
            <td>
              <strong>${esc(ev.item.name || "Untitled Item")}</strong>
              ${ev.item.description ? `<div style="font-size:11.5px;color:#64748b;margin-top:2px">${esc(ev.item.description)}</div>` : ""}
            </td>
            ${hasHsn ? `<td>${esc(ev.item.hsn || "—")}</td>` : ""}
            <td class="num">${esc(ev.item.qty)} ${esc(unitLabel)}</td>
            <td class="num">${esc(formatMoney(Number(ev.item.rate) || 0))}</td>
            <td class="num">${esc(discText)}</td>
            ${showTax ? `<td class="num">${ev.taxRate}%</td>` : ""}
            <td class="num"><strong>${esc(formatMoney(ev.lineTotal))}</strong></td>
          </tr>
        `;
      })
      .join("");

    const chargesHtml = calc.evaluatedCharges
      .map(
        (c) =>
          `<div class="qg-doc-tot-row"><span>${esc(c.charge.label || "Additional Charge")}${c.taxRate ? ` (+${c.taxRate}% tax)` : ""}</span><strong>${esc(formatMoney(c.amount))}</strong></div>`
      )
      .join("");

    let taxSummaryHtml = "";
    if (state.taxConfig.mode === "gst") {
      taxSummaryHtml =
        state.taxConfig.gstType === "intra"
          ? `<div class="qg-doc-tot-row"><span>CGST</span><strong>${esc(formatMoney(calc.cgst))}</strong></div>
             <div class="qg-doc-tot-row"><span>SGST</span><strong>${esc(formatMoney(calc.sgst))}</strong></div>`
          : `<div class="qg-doc-tot-row"><span>IGST</span><strong>${esc(formatMoney(calc.igst))}</strong></div>`;
    } else if (state.taxConfig.mode === "custom") {
      taxSummaryHtml = `<div class="qg-doc-tot-row"><span>${esc(state.taxConfig.customTaxLabel || "Tax")}</span><strong>${esc(formatMoney(calc.totalTax))}</strong></div>`;
    }

    const extraNotes = [
      ["Project Scope", state.notes.projectScope],
      ["Delivery Timeline", state.notes.deliveryTimeline],
      ["Warranty", state.notes.warrantyInfo],
      ["Payment Terms", state.notes.paymentTerms],
      ["Special Instructions", state.notes.specialInstructions],
      ["Notes", state.notes.customerNotes],
    ].filter(([, v]) => v && v.trim());

    const tblCls = ds.tableStyle === "bordered" ? "is-bordered" : ds.tableStyle === "striped" ? "is-striped" : "";

    stage.innerHTML = `
      <div class="qg-doc tpl-${esc(ds.template)}" style="--qg-primary:${esc(ds.primaryColor)};--qg-secondary:${esc(ds.secondaryColor)};--qg-font:'${esc(ds.fontFamily)}', sans-serif">
        <div class="qg-doc-head${ds.headerLayout === "centered" ? " is-centered" : ""}">
          <div class="qg-doc-brand">
            ${co.logoDataUrl ? `<img src="${co.logoDataUrl}" style="max-height:${esc(ds.logoSize)}px;max-width:150px;object-fit:contain" alt="Company logo" />` : ""}
            <div>
              <h3 class="qg-doc-co">${esc(co.name || "Your Company Name")}</h3>
              ${co.address ? `<div class="qg-doc-meta">${esc(co.address)}</div>` : ""}
              <div class="qg-doc-meta">${esc([co.phone, co.email, co.website].filter(Boolean).join(" · "))}</div>
              ${co.gstin || co.pan ? `<div class="qg-doc-meta">${esc([co.gstin ? `GSTIN: ${co.gstin}` : "", co.pan ? `PAN: ${co.pan}` : ""].filter(Boolean).join(" · "))}</div>` : ""}
            </div>
          </div>

          <div style="${ds.headerLayout === "centered" ? "text-align:center" : "text-align:right"}">
            <h4 class="qg-doc-title">QUOTATION</h4>
            <div class="qg-doc-meta"><strong>${esc(dt.number)}</strong></div>
            <div class="qg-doc-meta">Date: ${esc(dt.date)} · Valid Until: <strong>${esc(dt.validUntil)}</strong></div>
            ${dt.referenceNo ? `<div class="qg-doc-meta">Ref: ${esc(dt.referenceNo)}</div>` : ""}
            ${dt.projectName ? `<div class="qg-doc-meta">Project: ${esc(dt.projectName)}</div>` : ""}
          </div>
        </div>

        <div class="qg-doc-body">
          <div class="qg-doc-parties">
            <div>
              <div style="font-size:10.5px;font-weight:800;text-transform:uppercase;color:#64748b;margin-bottom:4px">Quotation For</div>
              <strong style="font-size:14px">${esc(cu.name || "Customer Name")}</strong>
              ${cu.type === "business" && cu.companyName ? `<div class="qg-doc-meta"><strong>${esc(cu.companyName)}</strong></div>` : ""}
              ${cu.address ? `<div class="qg-doc-meta">${esc(cu.address)}</div>` : ""}
              <div class="qg-doc-meta">${esc([cu.phone, cu.email].filter(Boolean).join(" · "))}</div>
              ${cu.gstin ? `<div class="qg-doc-meta">GSTIN: ${esc(cu.gstin)}</div>` : ""}
            </div>
            <div>
              <div style="font-size:10.5px;font-weight:800;text-transform:uppercase;color:#64748b;margin-bottom:4px">Quotation Details</div>
              ${dt.subject ? `<div class="qg-doc-meta"><strong>Subject:</strong> ${esc(dt.subject)}</div>` : ""}
              ${dt.preparedBy ? `<div class="qg-doc-meta"><strong>Prepared By:</strong> ${esc(dt.preparedBy)}</div>` : ""}
              ${cu.placeOfSupply ? `<div class="qg-doc-meta"><strong>Place of Supply:</strong> ${esc(cu.placeOfSupply)}</div>` : ""}
              <div class="qg-doc-meta"><strong>Currency:</strong> ${esc(dt.currency)} · <strong>Status:</strong> ${esc(dt.status)}</div>
            </div>
          </div>

          <table class="qg-doc-table ${tblCls}">
            <thead>
              <tr>
                <th style="width:32px">#</th>
                <th>Item &amp; Description</th>
                ${hasHsn ? "<th>HSN/SAC</th>" : ""}
                <th class="num">Qty</th>
                <th class="num">Rate</th>
                <th class="num">Discount</th>
                ${showTax ? '<th class="num">Tax</th>' : ""}
                <th class="num">Amount</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>

          <div class="qg-doc-totals-wrap">
            <div class="qg-doc-totals">
              <div class="qg-doc-tot-row"><span>Taxable Subtotal</span><strong>${esc(formatMoney(calc.subtotal))}</strong></div>
              ${calc.docDiscount > 0 ? `<div class="qg-doc-tot-row"><span>Additional Discount</span><strong>− ${esc(formatMoney(calc.docDiscount))}</strong></div>` : ""}
              ${chargesHtml}
              ${taxSummaryHtml}
              ${state.adjustments.roundOff ? `<div class="qg-doc-tot-row"><span>Round Off</span><strong>${calc.roundOff >= 0 ? "+" : ""}${esc(formatMoney(calc.roundOff))}</strong></div>` : ""}
              <div class="qg-doc-tot-row is-grand"><span>Grand Total</span><span>${esc(formatMoney(calc.grandTotal))}</span></div>
              ${calc.advanceAmount > 0 ? `<div class="qg-doc-tot-row"><span>Advance Requested</span><strong>− ${esc(formatMoney(calc.advanceAmount))}</strong></div><div class="qg-doc-tot-row"><span>Balance Payable</span><strong>${esc(formatMoney(calc.balancePayable))}</strong></div>` : ""}
            </div>
          </div>

          <div class="qg-doc-words">
            <strong>Amount in Words:</strong> ${esc(amountToWords(calc.grandTotal))}
          </div>

          ${extraNotes.length ? `<div class="qg-doc-terms">${extraNotes.map(([k, v]) => `<div><strong>${esc(k)}:</strong> ${esc(v)}</div>`).join("")}</div>` : ""}

          ${state.terms.filter((t) => t.trim()).length ? `
            <div class="qg-doc-terms">
              <strong style="font-size:12.5px;color:#0b132b">Terms &amp; Conditions</strong>
              <ol>${state.terms.filter((t) => t.trim()).map((t) => `<li>${esc(t)}</li>`).join("")}</ol>
            </div>` : ""}

          ${state.paymentInstructions.trim() ? `<div class="qg-doc-terms"><strong>Payment Instructions:</strong> ${esc(state.paymentInstructions)}</div>` : ""}

          ${state.includeBankDetails ? `
            <div class="qg-doc-terms" style="padding:10px 12px;border-radius:7px;background:#f8fafc;border:1px solid #e2e8f0">
              <strong>Bank Details:</strong>
              ${esc([state.bankDetails.accountName, state.bankDetails.bankName, state.bankDetails.accountNumber ? `A/c: ${state.bankDetails.accountNumber}` : "", state.bankDetails.ifsc ? `IFSC: ${state.bankDetails.ifsc}` : "", state.bankDetails.upiId ? `UPI: ${state.bankDetails.upiId}` : ""].filter(Boolean).join(" · "))}
            </div>` : ""}

          ${state.notes.customEndMessage.trim() ? `<div style="font-size:12.5px;font-weight:600;color:#0b132b">${esc(state.notes.customEndMessage)}</div>` : ""}

          <div class="qg-doc-foot">
            <span>${esc(ds.footerText || "This is a computer-generated quotation.")}</span>
            <div style="text-align:right">
              <div style="border-top:1px solid #94a3b8;padding-top:4px;min-width:150px;font-weight:700;color:#0b132b">${esc(co.authorizedPerson || "Authorized Signatory")}</div>
              <div>For ${esc(co.name || "Company")}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- Multi-Page A4 PDF Export (jsPDF + AutoTable) ---------- */
  function hexToRgbArr(hex) {
    const c = String(hex || "#056cb8").replace("#", "");
    if (c.length !== 6) return [5, 108, 184];
    return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
  }

  function downloadQuotationPdf(targetQuotation = null) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      toast("PDF library (jsPDF) failed to load. Refresh and try again.", "error");
      return;
    }

    const prevState = state;
    if (targetQuotation) {
      state = JSON.parse(JSON.stringify(targetQuotation));
    }
    const calc = calculateQuotation();
    if (!targetQuotation && !calc.valid) {
      toast("Please fix the validation errors highlighted in the summary before downloading.", "error");
      return;
    }

    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const M = 36;
      const co = state.company;
      const cu = state.customer;
      const dt = state.details;
      const ds = state.design;
      const primaryRgb = ds.template === "corporate" ? [11, 19, 43] : hexToRgbArr(ds.primaryColor);
      const secondaryRgb = hexToRgbArr(ds.secondaryColor);

      let y = M;

      // Template Header Styling
      if (ds.template === "creative") {
        doc.setFillColor(...primaryRgb);
        doc.rect(0, 0, pageW, 102, "F");
        y = 32;
      } else if (ds.template === "modern") {
        doc.setFillColor(...primaryRgb);
        doc.rect(0, 0, pageW, 7, "F");
        y = 34;
      } else {
        y = 34;
      }

      const headInk = ds.template === "creative" ? [255, 255, 255] : [11, 19, 43];
      const headSub = ds.template === "creative" ? [235, 242, 252] : [74, 85, 104];

      let leftX = M;
      if (co.logoDataUrl) {
        try {
          const lh = Math.min(44, Number(ds.logoSize) || 38);
          doc.addImage(co.logoDataUrl, "PNG", M, y - 6, lh * 2.2, lh, undefined, "FAST");
          leftX = M + lh * 2.2 + 12;
        } catch (_) {}
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(...headInk);
      doc.text(String(co.name || "Company Name").slice(0, 44), leftX, y + 6);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...headSub);
      if (co.address) doc.text(String(co.address).slice(0, 68), leftX, y + 20);
      const coMeta = [co.phone, co.email, co.website].filter(Boolean).join(" | ");
      if (coMeta) doc.text(coMeta.slice(0, 68), leftX, y + 32);
      const coTax = [co.gstin ? `GSTIN: ${co.gstin}` : "", co.pan ? `PAN: ${co.pan}` : ""].filter(Boolean).join(" | ");
      if (coTax) doc.text(coTax, leftX, y + 44);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(...(ds.template === "creative" ? [255, 255, 255] : primaryRgb));
      doc.text("QUOTATION", pageW - M, y + 6, { align: "right" });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(...headInk);
      doc.text(dt.number || "", pageW - M, y + 20, { align: "right" });

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...headSub);
      doc.text(`Date: ${dt.date}  |  Valid Until: ${dt.validUntil}`, pageW - M, y + 33, { align: "right" });
      if (dt.projectName) doc.text(`Project: ${dt.projectName.slice(0, 34)}`, pageW - M, y + 45, { align: "right" });

      y = ds.template === "creative" ? 118 : y + 60;
      if (ds.template !== "creative") {
        doc.setDrawColor(226, 232, 240);
        doc.line(M, y - 6, pageW - M, y - 6);
      }

      // Customer & Quotation Meta Box
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(M, y, pageW - M * 2, 74, 4, 4, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("QUOTATION FOR", M + 12, y + 14);
      doc.text("QUOTATION DETAILS", pageW / 2 + 6, y + 14);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(11, 19, 43);
      doc.text(String(cu.name || "").slice(0, 40), M + 12, y + 28);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(74, 85, 104);
      let cy = y + 40;
      if (cu.type === "business" && cu.companyName) {
        doc.text(cu.companyName.slice(0, 44), M + 12, cy);
        cy += 11;
      }
      if (cu.address) {
        doc.text(cu.address.slice(0, 48), M + 12, cy);
        cy += 11;
      }
      const cuContact = [cu.phone, cu.email, cu.gstin ? `GSTIN: ${cu.gstin}` : ""].filter(Boolean).join(" | ");
      if (cuContact) doc.text(cuContact.slice(0, 52), M + 12, cy);

      let ry = y + 28;
      if (dt.subject) {
        doc.text(`Subject: ${dt.subject.slice(0, 40)}`, pageW / 2 + 6, ry);
        ry += 12;
      }
      if (dt.preparedBy) {
        doc.text(`Prepared By: ${dt.preparedBy}`, pageW / 2 + 6, ry);
        ry += 12;
      }
      if (cu.placeOfSupply) {
        doc.text(`Place of Supply: ${cu.placeOfSupply}`, pageW / 2 + 6, ry);
        ry += 12;
      }
      doc.text(`Currency: ${dt.currency}  |  Status: ${dt.status}`, pageW / 2 + 6, ry);

      y += 88;

      // Line Items AutoTable (Repeats Header on Multi-Page Output Automatically)
      const showTax = state.taxConfig.mode !== "none";
      const hasHsn = state.items.some((i) => i.hsn.trim());
      const headCols = ["#", "Item & Description"];
      if (hasHsn) headCols.push("HSN/SAC");
      headCols.push("Qty", "Rate", "Discount");
      if (showTax) headCols.push("Tax");
      headCols.push("Amount");

      const bodyRows = calc.evaluatedItems.map((ev, idx) => {
        const unitLabel = ev.item.unit === "Custom" ? ev.item.customUnit || "Unit" : ev.item.unit;
        const desc = ev.item.description ? `\n${ev.item.description}` : "";
        const discText =
          Number(ev.item.discVal) > 0
            ? ev.item.discType === "pct"
              ? `${ev.item.discVal}%`
              : formatMoney(ev.discountAmount, true)
            : "-";
        const row = [String(idx + 1), `${ev.item.name || "Item"}${desc}`];
        if (hasHsn) row.push(ev.item.hsn || "-");
        row.push(`${ev.item.qty} ${unitLabel}`, formatMoney(Number(ev.item.rate) || 0, true), discText);
        if (showTax) row.push(`${ev.taxRate}%`);
        row.push(formatMoney(ev.lineTotal, true));
        return row;
      });

      doc.autoTable({
        startY: y,
        head: [headCols],
        body: bodyRows,
        margin: { left: M, right: M },
        theme: ds.tableStyle === "bordered" ? "grid" : ds.tableStyle === "minimal" ? "plain" : "striped",
        headStyles: { fillColor: primaryRgb, textColor: [255, 255, 255], fontSize: 8.5, fontStyle: "bold" },
        bodyStyles: { fontSize: 8.5, textColor: [11, 19, 43], cellPadding: 6 },
        showHead: "everyPage",
      });

      y = doc.lastAutoTable.finalY + 16;

      const ensureSpace = (needed) => {
        if (y + needed > pageH - 52) {
          doc.addPage();
          y = M + 10;
        }
      };

      // Totals Block
      ensureSpace(120);
      const totX = pageW - M - 210;
      const drawTot = (label, val, bold = false) => {
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.setFontSize(bold ? 10 : 9);
        doc.setTextColor(11, 19, 43);
        doc.text(label, totX, y);
        doc.text(val, pageW - M, y, { align: "right" });
        y += 15;
      };

      drawTot("Taxable Subtotal", formatMoney(calc.subtotal, true));
      if (calc.docDiscount > 0) drawTot("Additional Discount", `- ${formatMoney(calc.docDiscount, true)}`);
      calc.evaluatedCharges.forEach((c) => drawTot(c.charge.label || "Additional Charge", formatMoney(c.amount, true)));
      if (state.taxConfig.mode === "gst") {
        if (state.taxConfig.gstType === "intra") {
          drawTot("CGST", formatMoney(calc.cgst, true));
          drawTot("SGST", formatMoney(calc.sgst, true));
        } else {
          drawTot("IGST", formatMoney(calc.igst, true));
        }
      } else if (state.taxConfig.mode === "custom") {
        drawTot(state.taxConfig.customTaxLabel || "Tax", formatMoney(calc.totalTax, true));
      }
      if (state.adjustments.roundOff) drawTot("Round Off", formatMoney(calc.roundOff, true));

      // Grand Total Bar
      doc.setFillColor(...primaryRgb);
      doc.roundedRect(totX - 8, y - 11, 218, 22, 3, 3, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(255, 255, 255);
      doc.text("GRAND TOTAL", totX, y + 3);
      doc.text(formatMoney(calc.grandTotal, true), pageW - M - 4, y + 3, { align: "right" });
      y += 24;

      if (calc.advanceAmount > 0) {
        drawTot("Advance Requested", `- ${formatMoney(calc.advanceAmount, true)}`);
        drawTot("Balance Payable", formatMoney(calc.balancePayable, true), true);
      }

      // Amount in Words
      ensureSpace(36);
      doc.setFillColor(248, 250, 252);
      doc.rect(M, y - 4, pageW - M * 2, 22, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(11, 19, 43);
      doc.text(`Amount in Words: ${amountToWords(calc.grandTotal)}`, M + 8, y + 10);
      y += 30;

      // Terms & Conditions
      const activeTerms = state.terms.filter((t) => t.trim());
      if (activeTerms.length) {
        ensureSpace(activeTerms.length * 13 + 28);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(11, 19, 43);
        doc.text("Terms & Conditions", M, y);
        y += 14;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(51, 65, 85);
        activeTerms.forEach((term, idx) => {
          const wrapped = doc.splitTextToSize(`${idx + 1}. ${term}`, pageW - M * 2);
          ensureSpace(wrapped.length * 12);
          doc.text(wrapped, M, y);
          y += wrapped.length * 11 + 3;
        });
        y += 6;
      }

      if (state.paymentInstructions.trim()) {
        ensureSpace(26);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(11, 19, 43);
        const pwLines = doc.splitTextToSize(`Payment Instructions: ${state.paymentInstructions}`, pageW - M * 2);
        doc.text(pwLines, M, y);
        y += pwLines.length * 11 + 8;
      }

      if (state.includeBankDetails) {
        const bText = [
          state.bankDetails.accountName,
          state.bankDetails.bankName,
          state.bankDetails.accountNumber ? `A/c: ${state.bankDetails.accountNumber}` : "",
          state.bankDetails.ifsc ? `IFSC: ${state.bankDetails.ifsc}` : "",
          state.bankDetails.upiId ? `UPI: ${state.bankDetails.upiId}` : "",
        ].filter(Boolean).join(" | ");
        if (bText) {
          ensureSpace(26);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(8.5);
          doc.text(`Bank Details: ${bText}`, M, y);
          y += 18;
        }
      }

      // Signatory
      ensureSpace(46);
      y += 12;
      doc.setDrawColor(148, 163, 184);
      doc.line(pageW - M - 150, y, pageW - M, y);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(11, 19, 43);
      doc.text(co.authorizedPerson || "Authorized Signatory", pageW - M, y + 12, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`For ${co.name || "Company"}`, pageW - M, y + 23, { align: "right" });

      // Page Numbers & Footer on Every Page
      const totalPages = doc.internal.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(ds.footerText || "This is a computer-generated quotation.", M, pageH - 20);
        if (totalPages > 1) {
          doc.text(`Page ${p} of ${totalPages}`, pageW - M, pageH - 20, { align: "right" });
        }
      }

      const safeNo = (dt.number || "Quotation").replace(/[^A-Za-z0-9_-]+/g, "_");
      doc.save(`${safeNo}.pdf`);
      toast(`Downloaded ${safeNo}.pdf`);
    } catch (err) {
      toast(err?.message || "Could not generate PDF.", "error");
    } finally {
      if (targetQuotation) state = prevState;
    }
  }

  /* ---------- Saved Quotations History & Customer Copy ---------- */
  function renderSavedHistory() {
    const tbody = $("qgHistBody");
    const copySel = $("qgCopyCustSelect");
    const qSearch = ($("qgHistSearch")?.value || "").trim().toLowerCase();
    const dFilter = $("qgHistDateFilter")?.value || "";

    // Populate "Copy customer from saved quotation" dropdown
    if (copySel) {
      copySel.innerHTML = `<option value="">Copy customer from saved quotation...</option>`;
      savedQuotations.forEach((q) => {
        const o = document.createElement("option");
        o.value = q.id;
        o.textContent = `${q.customer?.name || "Customer"} (${q.details?.number || ""})`;
        copySel.appendChild(o);
      });
      copySel.disabled = savedQuotations.length === 0;
    }

    if (!tbody) return;
    tbody.innerHTML = "";

    const filtered = savedQuotations.filter((q) => {
      if (qSearch) {
        const hay = `${q.details?.number || ""} ${q.customer?.name || ""} ${q.customer?.companyName || ""}`.toLowerCase();
        if (!hay.includes(qSearch)) return false;
      }
      if (dFilter && (q.details?.date || "") !== dFilter) return false;
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--muted);padding:16px">No saved quotations found on this browser. Click "Save Quotation" to store one locally.</td></tr>`;
      return;
    }

    filtered.forEach((q) => {
      const tr = document.createElement("tr");
      const curSym = (CURRENCIES[q.details?.currency] || CURRENCIES.INR).symbol;
      tr.innerHTML = `
        <td><strong>${esc(q.details?.number || "—")}</strong></td>
        <td>${esc(q.customer?.name || "—")}${q.customer?.companyName ? `<div style="font-size:11px;color:var(--muted)">${esc(q.customer.companyName)}</div>` : ""}</td>
        <td>${esc(q.details?.date || "—")}</td>
        <td><strong>${esc(curSym)}${Number(q.grandTotal || 0).toLocaleString("en-IN")}</strong></td>
        <td><span class="qg-status-pill" data-st="${esc(q.details?.status || "Draft")}">${esc(q.details?.status || "Draft")}</span></td>
        <td>
          <div style="display:inline-flex;flex-wrap:wrap;gap:5px">
            <button type="button" class="qg-mini-btn" style="min-height:28px;padding:0 9px;font-size:11.5px" data-h-edit="${esc(q.id)}">Edit</button>
            <button type="button" class="qg-mini-btn" style="min-height:28px;padding:0 9px;font-size:11.5px" data-h-dup="${esc(q.id)}">Duplicate</button>
            <button type="button" class="qg-mini-btn" style="min-height:28px;padding:0 9px;font-size:11.5px" data-h-pdf="${esc(q.id)}">PDF</button>
            <button type="button" class="qg-mini-btn danger" style="min-height:28px;padding:0 9px;font-size:11.5px" data-h-del="${esc(q.id)}">Delete</button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll("[data-h-edit]").forEach((b) => {
      b.addEventListener("click", () => {
        const q = savedQuotations.find((x) => x.id === b.dataset.hEdit);
        if (!q) return;
        state = JSON.parse(JSON.stringify(q));
        syncAllInputs();
        renderAll();
        window.scrollTo({ top: 0, behavior: "smooth" });
        toast(`Loaded ${q.details?.number} for editing.`);
      });
    });

    tbody.querySelectorAll("[data-h-dup]").forEach((b) => {
      b.addEventListener("click", () => {
        const q = savedQuotations.find((x) => x.id === b.dataset.hDup);
        if (!q) return;
        duplicateFromRecord(q);
      });
    });

    tbody.querySelectorAll("[data-h-pdf]").forEach((b) => {
      b.addEventListener("click", () => {
        const q = savedQuotations.find((x) => x.id === b.dataset.hPdf);
        if (q) downloadQuotationPdf(q);
      });
    });

    tbody.querySelectorAll("[data-h-del]").forEach((b) => {
      b.addEventListener("click", async () => {
        const ok = await confirmAction("Delete Saved Quotation", "Remove this saved quotation from local browser storage?");
        if (!ok) return;
        await idbDeleteQuote(b.dataset.hDel);
        savedQuotations = await idbGetAllQuotes();
        renderSavedHistory();
        refreshCalculationAndPreview();
        toast("Deleted saved quotation.");
      });
    });
  }

  function nextSequenceNumber() {
    let maxSeq = savedQuotations.length;
    savedQuotations.forEach((q) => {
      const m = String(q.details?.number || "").match(/(\d+)\s*$/);
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    });
    return maxSeq + 1;
  }

  function duplicateFromRecord(src) {
    const copy = JSON.parse(JSON.stringify(src));
    const yr = new Date().getFullYear();
    copy.id = uid("quo");
    copy.details.number = `OS/QUO/${yr}/${String(nextSequenceNumber()).padStart(3, "0")}`;
    copy.details.date = todayIso(0);
    copy.details.validUntil = todayIso(15);
    copy.details.status = "Draft";
    state = copy;
    syncAllInputs();
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast(`Duplicated as ${copy.details.number}.`);
  }

  /* ---------- Sharing Summary Helpers ---------- */
  function buildShareSummaryText() {
    const totalStr = formatMoney(lastCalc ? lastCalc.grandTotal : 0);
    return `Hello, please find the quotation details for your project. Quotation No: ${state.details.number}. Total Amount: ${totalStr}. Valid Until: ${state.details.validUntil}. Thank you!`;
  }

  /* ---------- Auto-Suggest Intra / Inter-State GST ---------- */
  function autoUpdateGstType() {
    if (state.taxConfig.gstTypeManual) return;
    const coSt = (state.company.state || "").trim().toLowerCase();
    const pos = (state.customer.placeOfSupply || state.customer.state || "").trim().toLowerCase();
    if (coSt && pos) {
      state.taxConfig.gstType = coSt === pos ? "intra" : "inter";
      $("qgGstType").value = state.taxConfig.gstType;
    }
  }

  /* ---------- Sync Form Controls & Init ---------- */
  function populateStateDropdown(id) {
    const sel = $(id);
    if (!sel) return;
    sel.innerHTML = INDIAN_STATES.map((s) => `<option value="${esc(s)}">${esc(s || "— Select State —")}</option>`).join("");
  }

  function syncAllInputs() {
    $("qgCoName").value = state.company.name;
    $("qgCoAddress").value = state.company.address;
    $("qgCoEmail").value = state.company.email;
    $("qgCoPhone").value = state.company.phone;
    $("qgCoWebsite").value = state.company.website;
    $("qgCoGstin").value = state.company.gstin;
    $("qgCoPan").value = state.company.pan;
    $("qgCoState").value = state.company.state;
    $("qgCoAuth").value = state.company.authorizedPerson;

    $("qgLogoThumb").hidden = !state.company.logoDataUrl;
    if (state.company.logoDataUrl) $("qgLogoThumb").src = state.company.logoDataUrl;
    $("qgRemoveLogoBtn").hidden = !state.company.logoDataUrl;

    document.querySelectorAll("[data-cust-type]").forEach((b) => b.classList.toggle("active", b.dataset.custType === state.customer.type));
    $("qgCustCoWrap").hidden = state.customer.type !== "business";
    $("qgCustName").value = state.customer.name;
    $("qgCustCo").value = state.customer.companyName;
    $("qgCustAddress").value = state.customer.address;
    $("qgCustEmail").value = state.customer.email;
    $("qgCustPhone").value = state.customer.phone;
    $("qgCustGstin").value = state.customer.gstin;
    $("qgCustState").value = state.customer.state;
    $("qgCustPos").value = state.customer.placeOfSupply;

    $("qgNumber").value = state.details.number;
    $("qgDate").value = state.details.date;
    $("qgValidUntil").value = state.details.validUntil;
    $("qgRefNo").value = state.details.referenceNo;
    $("qgProject").value = state.details.projectName;
    $("qgSubject").value = state.details.subject;
    $("qgPreparedBy").value = state.details.preparedBy;
    $("qgCurrency").value = state.details.currency;
    $("qgStatus").value = state.details.status;

    $("qgTaxMode").value = state.taxConfig.mode;
    $("qgGstType").value = state.taxConfig.gstType;
    $("qgGstTypeWrap").hidden = state.taxConfig.mode !== "gst";
    $("qgCustomTaxWrap").hidden = state.taxConfig.mode !== "custom";
    $("qgCustomTaxLbl").value = state.taxConfig.customTaxLabel;

    $("qgDocDiscType").value = state.adjustments.docDiscType;
    $("qgDocDiscVal").value = state.adjustments.docDiscVal;
    $("qgRoundOff").checked = state.adjustments.roundOff;
    $("qgAdvance").value = state.adjustments.advanceAmount;

    $("qgPayInstr").value = state.paymentInstructions;
    $("qgIncludeBank").checked = state.includeBankDetails;
    $("qgBankFields").hidden = !state.includeBankDetails;
    $("qgBankAccName").value = state.bankDetails.accountName;
    $("qgBankName").value = state.bankDetails.bankName;
    $("qgBankAccNo").value = state.bankDetails.accountNumber;
    $("qgBankIfsc").value = state.bankDetails.ifsc;
    $("qgBankUpi").value = state.bankDetails.upiId;

    $("qgNoteCust").value = state.notes.customerNotes;
    $("qgNoteScope").value = state.notes.projectScope;
    $("qgNoteDelivery").value = state.notes.deliveryTimeline;
    $("qgNoteWarranty").value = state.notes.warrantyInfo;
    $("qgNotePayTerms").value = state.notes.paymentTerms;
    $("qgNoteSpecial").value = state.notes.specialInstructions;
    $("qgNoteEndMsg").value = state.notes.customEndMessage;

    $("qgTplSelect").value = state.design.template;
    $("qgPrimaryCol").value = state.design.primaryColor;
    $("qgSecondaryCol").value = state.design.secondaryColor;
    $("qgFontSelect").value = state.design.fontFamily;
    $("qgLogoSize").value = state.design.logoSize;
    $("qgTableStyle").value = state.design.tableStyle;
    $("qgHeaderLayout").value = state.design.headerLayout;
    $("qgFooterText").value = state.design.footerText;
  }

  function renderAll() {
    renderLineItems();
    renderCharges();
    renderTerms();
    refreshCalculationAndPreview();
  }

  function init() {
    populateStateDropdown("qgCoState");
    populateStateDropdown("qgCustState");
    populateStateDropdown("qgCustPos");

    // Bind Step 1 Company Fields
    const bindCo = (id, key) => {
      $(id)?.addEventListener("input", (e) => {
        state.company[key] = e.target.value;
        if (key === "state") autoUpdateGstType();
        refreshCalculationAndPreview();
      });
    };
    bindCo("qgCoName", "name");
    bindCo("qgCoAddress", "address");
    bindCo("qgCoEmail", "email");
    bindCo("qgCoPhone", "phone");
    bindCo("qgCoWebsite", "website");
    bindCo("qgCoGstin", "gstin");
    bindCo("qgCoPan", "pan");
    bindCo("qgCoState", "state");
    bindCo("qgCoAuth", "authorizedPerson");

    // Logo Upload
    $("qgLogoInput").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f || !/\.(png|jpe?g|webp)$/i.test(f.name || "")) {
        if (f) toast("Upload a PNG, JPG, JPEG, or WebP logo.", "error");
        return;
      }
      const u = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 360 / img.naturalWidth, 160 / img.naturalHeight);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * sc));
        c.height = Math.max(1, Math.round(img.naturalHeight * sc));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        state.company.logoDataUrl = c.toDataURL("image/png");
        URL.revokeObjectURL(u);
        $("qgLogoThumb").src = state.company.logoDataUrl;
        $("qgLogoThumb").hidden = false;
        $("qgRemoveLogoBtn").hidden = false;
        renderLivePreview();
        toast("Company logo uploaded.");
      };
      img.src = u;
    });
    $("qgRemoveLogoBtn").addEventListener("click", () => {
      state.company.logoDataUrl = null;
      $("qgLogoThumb").hidden = true;
      $("qgRemoveLogoBtn").hidden = true;
      renderLivePreview();
    });

    // Save / Clear Company Profile with Explicit Consent
    $("qgSaveCoBtn").addEventListener("click", async () => {
      if (!$("qgCoConsent").checked) {
        toast("Check the consent box first to save company details in this browser.", "error");
        return;
      }
      await idbSaveCompanyProfile(JSON.parse(JSON.stringify(state.company)));
      toast("Company details saved locally in this browser.");
    });
    $("qgClearCoBtn").addEventListener("click", async () => {
      await idbClearCompanyProfile();
      toast("Cleared saved company details from browser storage.");
    });

    // Bind Step 2 Customer & Quotation Details
    document.querySelectorAll("[data-cust-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.customer.type = btn.dataset.custType;
        document.querySelectorAll("[data-cust-type]").forEach((b) => b.classList.toggle("active", b === btn));
        $("qgCustCoWrap").hidden = state.customer.type !== "business";
        renderLivePreview();
      });
    });

    const bindCust = (id, key) => {
      $(id)?.addEventListener("input", (e) => {
        state.customer[key] = e.target.value;
        if (key === "state" || key === "placeOfSupply") autoUpdateGstType();
        refreshCalculationAndPreview();
      });
    };
    bindCust("qgCustName", "name");
    bindCust("qgCustCo", "companyName");
    bindCust("qgCustAddress", "address");
    bindCust("qgCustEmail", "email");
    bindCust("qgCustPhone", "phone");
    bindCust("qgCustGstin", "gstin");
    bindCust("qgCustState", "state");
    bindCust("qgCustPos", "placeOfSupply");

    $("qgCopyCustSelect").addEventListener("change", (e) => {
      const q = savedQuotations.find((x) => x.id === e.target.value);
      if (!q || !q.customer) return;
      state.customer = JSON.parse(JSON.stringify(q.customer));
      syncAllInputs();
      autoUpdateGstType();
      refreshCalculationAndPreview();
      toast(`Copied customer details from ${q.details?.number}.`);
    });

    const bindDet = (id, key) => {
      $(id)?.addEventListener("input", (e) => {
        state.details[key] = e.target.value;
        refreshCalculationAndPreview();
      });
    };
    bindDet("qgNumber", "number");
    bindDet("qgDate", "date");
    bindDet("qgValidUntil", "validUntil");
    bindDet("qgRefNo", "referenceNo");
    bindDet("qgProject", "projectName");
    bindDet("qgSubject", "subject");
    bindDet("qgPreparedBy", "preparedBy");
    bindDet("qgCurrency", "currency");
    bindDet("qgStatus", "status");

    // Step 3: Line Items, Tax, Charges, Global Discount
    $("qgAddItemBtn").addEventListener("click", () => {
      state.items.push({
        id: uid("it"),
        name: "",
        description: "",
        hsn: "",
        qty: "1",
        unit: "Nos",
        customUnit: "",
        rate: "0",
        discType: "pct",
        discVal: "0",
        taxRate: state.taxConfig.mode === "none" ? "0" : "18",
      });
      renderLineItems();
      refreshCalculationAndPreview();
    });

    $("qgTaxMode").addEventListener("change", (e) => {
      state.taxConfig.mode = e.target.value;
      $("qgGstTypeWrap").hidden = state.taxConfig.mode !== "gst";
      $("qgCustomTaxWrap").hidden = state.taxConfig.mode !== "custom";
      renderLineItems();
      renderCharges();
      refreshCalculationAndPreview();
    });

    $("qgGstType").addEventListener("change", (e) => {
      state.taxConfig.gstType = e.target.value;
      state.taxConfig.gstTypeManual = true;
      refreshCalculationAndPreview();
    });

    $("qgCustomTaxLbl").addEventListener("input", (e) => {
      state.taxConfig.customTaxLabel = e.target.value;
      refreshCalculationAndPreview();
    });

    $("qgAddChargeBtn").addEventListener("click", () => {
      state.charges.push({ id: uid("ch"), label: "Shipping Charges", amount: "0", taxable: false, taxRate: "18" });
      renderCharges();
      refreshCalculationAndPreview();
    });

    $("qgDocDiscType").addEventListener("change", (e) => { state.adjustments.docDiscType = e.target.value; refreshCalculationAndPreview(); });
    $("qgDocDiscVal").addEventListener("input", (e) => { state.adjustments.docDiscVal = e.target.value; refreshCalculationAndPreview(); });
    $("qgRoundOff").addEventListener("change", (e) => { state.adjustments.roundOff = e.target.checked; refreshCalculationAndPreview(); });
    $("qgAdvance").addEventListener("input", (e) => { state.adjustments.advanceAmount = e.target.value; refreshCalculationAndPreview(); });

    // Step 4: Terms, Bank Details, Notes & Customization
    $("qgAddTermBtn").addEventListener("click", () => {
      state.terms.push("");
      renderTerms();
    });
    $("qgPayInstr").addEventListener("input", (e) => { state.paymentInstructions = e.target.value; renderLivePreview(); });
    $("qgIncludeBank").addEventListener("change", (e) => {
      state.includeBankDetails = e.target.checked;
      $("qgBankFields").hidden = !e.target.checked;
      renderLivePreview();
    });
    const bindBank = (id, key) => $(id)?.addEventListener("input", (e) => { state.bankDetails[key] = e.target.value; renderLivePreview(); });
    bindBank("qgBankAccName", "accountName");
    bindBank("qgBankName", "bankName");
    bindBank("qgBankAccNo", "accountNumber");
    bindBank("qgBankIfsc", "ifsc");
    bindBank("qgBankUpi", "upiId");

    const bindNote = (id, key) => $(id)?.addEventListener("input", (e) => { state.notes[key] = e.target.value; renderLivePreview(); });
    bindNote("qgNoteCust", "customerNotes");
    bindNote("qgNoteScope", "projectScope");
    bindNote("qgNoteDelivery", "deliveryTimeline");
    bindNote("qgNoteWarranty", "warrantyInfo");
    bindNote("qgNotePayTerms", "paymentTerms");
    bindNote("qgNoteSpecial", "specialInstructions");
    bindNote("qgNoteEndMsg", "customEndMessage");

    const bindDes = (id, key) => {
      $(id)?.addEventListener("input", (e) => {
        state.design[key] = e.target.value;
        renderLivePreview();
      });
    };
    bindDes("qgTplSelect", "template");
    bindDes("qgPrimaryCol", "primaryColor");
    bindDes("qgSecondaryCol", "secondaryColor");
    bindDes("qgFontSelect", "fontFamily");
    bindDes("qgLogoSize", "logoSize");
    bindDes("qgTableStyle", "tableStyle");
    bindDes("qgHeaderLayout", "headerLayout");
    bindDes("qgFooterText", "footerText");

    // Step 5 Actions: Preview, Download PDF, Print, Save, New, Duplicate, Reset, Share
    $("qgJumpPreviewBtn").addEventListener("click", () => $("step5").scrollIntoView({ behavior: "smooth" }));
    $("qgDownloadPdfBtn").addEventListener("click", () => downloadQuotationPdf(null));
    $("qgDownloadPdfBtn2").addEventListener("click", () => downloadQuotationPdf(null));
    $("qgPrintBtn").addEventListener("click", () => window.print());

    $("qgSaveBtn").addEventListener("click", async () => {
      const calc = calculateQuotation();
      if (!calc.valid) {
        toast("Fix validation errors before saving this quotation.", "error");
        return;
      }
      const record = { ...JSON.parse(JSON.stringify(state)), grandTotal: calc.grandTotal, savedAt: Date.now() };
      await idbPutQuote(record);
      savedQuotations = await idbGetAllQuotes();
      renderSavedHistory();
      refreshCalculationAndPreview();
      toast(`Saved quotation ${record.details.number} locally.`);
    });

    $("qgNewBtn").addEventListener("click", async () => {
      const ok = await confirmAction("Create New Quotation", "Start a new quotation with the next sequence number? Unsaved edits will be replaced.");
      if (!ok) return;
      const savedCo = await idbGetCompanyProfile();
      state = createDefaultQuotation(nextSequenceNumber());
      if (savedCo) state.company = savedCo;
      syncAllInputs();
      renderAll();
      toast(`Started new quotation ${state.details.number}.`);
    });

    $("qgDupBtn").addEventListener("click", () => duplicateFromRecord(state));

    $("qgResetBtn").addEventListener("click", async () => {
      const ok = await confirmAction("Reset Form", "Reset all fields in the current quotation form to default values?");
      if (!ok) return;
      state = createDefaultQuotation(nextSequenceNumber());
      syncAllInputs();
      renderAll();
      toast("Quotation form reset.");
    });

    // Sharing Controls
    $("qgCopySummaryBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(buildShareSummaryText());
        toast("Quotation summary copied to clipboard.");
      } catch (_) {
        toast("Unable to copy summary.", "error");
      }
    });

    $("qgWhatsappBtn").addEventListener("click", () => {
      const text = encodeURIComponent(buildShareSummaryText());
      window.open(`https://wa.me/?text=${text}`, "_blank", "noopener,noreferrer");
    });

    $("qgNativeShareBtn").addEventListener("click", async () => {
      if (!navigator.share) {
        toast("Native share is not supported in this browser. Use Copy Summary or WhatsApp Share.", "error");
        return;
      }
      try {
        await navigator.share({
          title: `Quotation ${state.details.number}`,
          text: buildShareSummaryText(),
        });
      } catch (_) {}
    });

    // Saved History Search, Filter & Clear All
    $("qgHistSearch").addEventListener("input", renderSavedHistory);
    $("qgHistDateFilter").addEventListener("change", renderSavedHistory);
    $("qgClearAllQuotesBtn").addEventListener("click", async () => {
      const ok = await confirmAction("Clear All Saved Quotations", "Permanently delete all saved quotations stored in this browser?");
      if (!ok) return;
      await idbClearAllQuotes();
      savedQuotations = [];
      renderSavedHistory();
      refreshCalculationAndPreview();
      toast("Cleared all saved quotations.");
    });

    // Boot: load saved company profile (only if user previously saved it) and saved quotations
    Promise.all([idbGetAllQuotes(), idbGetCompanyProfile()]).then(([quotes, coProfile]) => {
      savedQuotations = quotes;
      if (coProfile && coProfile.name) {
        state.company = coProfile;
        $("qgCoConsent").checked = true;
      }
      if (savedQuotations.length) {
        const yr = new Date().getFullYear();
        state.details.number = `OS/QUO/${yr}/${String(nextSequenceNumber()).padStart(3, "0")}`;
      }
      syncAllInputs();
      renderAll();
      renderSavedHistory();
    });
  }

  init();
})();

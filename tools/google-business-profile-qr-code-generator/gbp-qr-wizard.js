(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // 30 Distinct Templates across 6 Categories
  const TEMPLATES = [
    // Minimal & Professional
    { id: "clean-white", name: "Clean White", cat: "Minimal & Professional", variant: "clean", bg: "#ffffff", bg2: "#f8fafc", text: "#0b132b", accent: "#056cb8", qrFg: "#0b132b", qrBg: "#ffffff", font: "Inter", border: true, radius: 22, headline: "Scan to Review Us", sub: "Share your honest experience on Google.", cta: "Scan to leave us a Google review." },
    { id: "minimal-black", name: "Minimal Black", cat: "Minimal & Professional", variant: "minimal_dark", bg: "#111318", bg2: "#1d212b", text: "#ffffff", accent: "#38bdf8", qrFg: "#0b132b", qrBg: "#ffffff", font: "Montserrat", border: true, radius: 16, headline: "Share Your Experience", sub: "Your honest feedback helps us improve.", cta: "Scan to leave us a Google review." },
    { id: "modern-corporate", name: "Modern Corporate", cat: "Minimal & Professional", variant: "corp_band", bg: "#ffffff", bg2: "#eef4fb", text: "#0b132b", accent: "#056cb8", qrFg: "#0b132b", qrBg: "#ffffff", font: "Plus Jakarta Sans", border: false, radius: 14, headline: "Your Feedback Matters", sub: "We appreciate every review on Google.", cta: "Scan to leave us a Google review." },
    { id: "elegant-grey", name: "Elegant Grey", cat: "Minimal & Professional", variant: "grey_split", bg: "#f1f5f9", bg2: "#e2e8f0", text: "#1e293b", accent: "#475569", qrFg: "#0f172a", qrBg: "#ffffff", font: "Lato", border: true, radius: 16, headline: "We'd Love Your Feedback", sub: "Leave an honest review on Google.", cta: "Scan to leave us a Google review." },
    { id: "blue-professional", name: "Blue Professional", cat: "Minimal & Professional", variant: "blue_header", bg: "#ffffff", bg2: "#056cb8", text: "#0b132b", accent: "#056cb8", qrFg: "#003d7a", qrBg: "#ffffff", font: "Roboto", border: false, radius: 20, headline: "Scan to Review Us", sub: "Quick, easy, and genuinely appreciated.", cta: "Scan to leave us a Google review." },

    // Premium & Luxury
    { id: "black-gold", name: "Black & Gold", cat: "Premium & Luxury", variant: "gold_frame", bg: "#0f0f12", bg2: "#1c1917", text: "#faf5e6", accent: "#d4af37", qrFg: "#0f0f12", qrBg: "#ffffff", font: "Playfair Display", border: true, radius: 10, headline: "Share Your Experience", sub: "Tell others about your visit on Google.", cta: "Scan to leave us a Google review." },
    { id: "white-gold", name: "White & Gold", cat: "Premium & Luxury", variant: "white_gold", bg: "#fffdf8", bg2: "#f7f1e3", text: "#1c1917", accent: "#b8892a", qrFg: "#1c1917", qrBg: "#ffffff", font: "Playfair Display", border: true, radius: 12, headline: "Your Feedback Matters", sub: "We welcome your honest review on Google.", cta: "Scan to leave us a Google review." },
    { id: "luxury-marble", name: "Luxury Marble", cat: "Premium & Luxury", variant: "marble", bg: "#f8f7f5", bg2: "#e7e5e4", text: "#1c1917", accent: "#a16207", qrFg: "#1c1917", qrBg: "#ffffff", font: "Playfair Display", border: true, radius: 16, headline: "Enjoyed Your Experience?", sub: "Help others discover our business.", cta: "Scan to leave us a Google review." },
    { id: "premium-navy", name: "Premium Navy", cat: "Premium & Luxury", variant: "navy_crest", bg: "#0b1d3a", bg2: "#16325c", text: "#ffffff", accent: "#f0c850", qrFg: "#0b1d3a", qrBg: "#ffffff", font: "Montserrat", border: true, radius: 14, headline: "Share Your Experience", sub: "Your honest feedback guides our standards.", cta: "Scan to leave us a Google review." },
    { id: "elegant-beige", name: "Elegant Beige", cat: "Premium & Luxury", variant: "beige_arch", bg: "#f5efe6", bg2: "#ebe1d3", text: "#2c241e", accent: "#9a6b43", qrFg: "#2c241e", qrBg: "#ffffff", font: "Playfair Display", border: false, radius: 22, headline: "We'd Love Your Feedback", sub: "Leave a candid note on our Google profile.", cta: "Scan to leave us a Google review." },

    // Restaurant & Cafe
    { id: "restaurant-review", name: "Restaurant Review Card", cat: "Restaurant & Cafe", variant: "dining_badge", bg: "#fffaf5", bg2: "#7c2d12", text: "#271710", accent: "#c2410c", qrFg: "#271710", qrBg: "#ffffff", font: "Poppins", border: true, radius: 20, headline: "Enjoyed Your Experience?", sub: "Tell fellow diners about your visit today.", cta: "Scan to leave us a Google review." },
    { id: "coffee-shop", name: "Coffee Shop Style", cat: "Restaurant & Cafe", variant: "coffee_band", bg: "#f8f3ec", bg2: "#4a2e1b", text: "#2b1b12", accent: "#8c5327", qrFg: "#2b1b12", qrBg: "#ffffff", font: "Lato", border: false, radius: 22, headline: "Scan to Review Us", sub: "Share a quick Google review while you sip.", cta: "Scan to leave us a Google review." },
    { id: "food-menu", name: "Food Menu Style", cat: "Restaurant & Cafe", variant: "menu_double", bg: "#fefce8", bg2: "#fef3c7", text: "#1c1917", accent: "#b45309", qrFg: "#1c1917", qrBg: "#ffffff", font: "Playfair Display", border: true, radius: 8, headline: "Your Feedback Matters", sub: "Our kitchen values your honest review.", cta: "Scan to leave us a Google review." },
    { id: "rustic-cafe", name: "Rustic Cafe", cat: "Restaurant & Cafe", variant: "rustic_kraft", bg: "#efe5d5", bg2: "#dfd0ba", text: "#332216", accent: "#6b4226", qrFg: "#2b1b12", qrBg: "#ffffff", font: "Montserrat", border: true, radius: 14, headline: "Help Us Grow", sub: "Let your neighbors know about your visit.", cta: "Scan to leave us a Google review." },
    { id: "modern-dining", name: "Modern Dining", cat: "Restaurant & Cafe", variant: "modern_dining", bg: "#18181b", bg2: "#27272a", text: "#fafafa", accent: "#f97316", qrFg: "#18181b", qrBg: "#ffffff", font: "Plus Jakarta Sans", border: false, radius: 18, headline: "Share Your Experience", sub: "Leave an honest dining review on Google.", cta: "Scan to leave us a Google review." },

    // Retail & Shopping
    { id: "retail-store", name: "Retail Store", cat: "Retail & Shopping", variant: "retail_tag", bg: "#ffffff", bg2: "#fef2f2", text: "#111827", accent: "#e42527", qrFg: "#111827", qrBg: "#ffffff", font: "Poppins", border: true, radius: 18, headline: "Enjoyed Your Experience?", sub: "Tell other shoppers about your visit today.", cta: "Scan to leave us a Google review." },
    { id: "boutique-style", name: "Boutique Style", cat: "Retail & Shopping", variant: "boutique_oval", bg: "#fdf2f8", bg2: "#fce7f3", text: "#3b1729", accent: "#be185d", qrFg: "#3b1729", qrBg: "#ffffff", font: "Playfair Display", border: true, radius: 24, headline: "We'd Love Your Feedback", sub: "Share your boutique visit on Google.", cta: "Scan to leave us a Google review." },
    { id: "modern-shopping", name: "Modern Shopping", cat: "Retail & Shopping", variant: "shopping_pill", bg: "#f8fafc", bg2: "#0f766e", text: "#0f172a", accent: "#0f766e", qrFg: "#0f172a", qrBg: "#ffffff", font: "Inter", border: false, radius: 20, headline: "Scan to Review Us", sub: "Your honest feedback helps our store grow.", cta: "Scan to leave us a Google review." },
    { id: "fashion-brand", name: "Fashion Brand", cat: "Retail & Shopping", variant: "fashion_editorial", bg: "#ffffff", bg2: "#f4f4f5", text: "#09090b", accent: "#18181b", qrFg: "#09090b", qrBg: "#ffffff", font: "Montserrat", border: true, radius: 4, headline: "YOUR FEEDBACK MATTERS", sub: "Share your shopping experience on Google.", cta: "Scan to leave us a Google review." },
    { id: "colorful-retail", name: "Colorful Retail", cat: "Retail & Shopping", variant: "colorful_confetti", bg: "#ffffff", bg2: "#eff6ff", text: "#0f172a", accent: "#2563eb", qrFg: "#0f172a", qrBg: "#ffffff", font: "Poppins", border: false, radius: 24, headline: "Help Us Grow", sub: "Drop a quick, honest Google review!", cta: "Scan to leave us a Google review." },

    // Creative & Modern
    { id: "gradient-modern", name: "Gradient Modern", cat: "Creative & Modern", variant: "gradient_wave", bg: "#0f172a", bg2: "#056cb8", text: "#ffffff", accent: "#38bdf8", qrFg: "#0f172a", qrBg: "#ffffff", font: "Plus Jakarta Sans", border: false, radius: 24, headline: "Share Your Experience", sub: "Scan in seconds to review us on Google.", cta: "Scan to leave us a Google review." },
    { id: "geometric-design", name: "Geometric Design", cat: "Creative & Modern", variant: "geometric_diag", bg: "#ffffff", bg2: "#f1f5f9", text: "#0b132b", accent: "#7c3aed", qrFg: "#0b132b", qrBg: "#ffffff", font: "Montserrat", border: false, radius: 18, headline: "Your Feedback Matters", sub: "Honest feedback powers everything we do.", cta: "Scan to leave us a Google review." },
    { id: "vibrant-pop", name: "Vibrant Pop", cat: "Creative & Modern", variant: "vibrant_pop", bg: "#fed600", bg2: "#fffbeb", text: "#0b132b", accent: "#e42527", qrFg: "#0b132b", qrBg: "#ffffff", font: "Poppins", border: true, radius: 22, headline: "Scan to Review Us", sub: "Takes 30 seconds and helps our local team.", cta: "Scan to leave us a Google review." },
    { id: "glassmorphism", name: "Glassmorphism", cat: "Creative & Modern", variant: "glass_card", bg: "#e0f2fe", bg2: "#ede9fe", text: "#0f172a", accent: "#0284c7", qrFg: "#0f172a", qrBg: "#ffffff", font: "Inter", border: true, radius: 24, headline: "We'd Love Your Feedback", sub: "Share your candid thoughts on Google.", cta: "Scan to leave us a Google review." },
    { id: "bold-typography", name: "Bold Typography", cat: "Creative & Modern", variant: "bold_typo", bg: "#056cb8", bg2: "#003d7a", text: "#ffffff", accent: "#fed600", qrFg: "#0b132b", qrBg: "#ffffff", font: "Montserrat", border: false, radius: 16, headline: "SCAN TO REVIEW US", sub: "Help others discover our business.", cta: "Scan to leave us a Google review." },

    // Service Businesses
    { id: "salon-spa", name: "Salon & Spa", cat: "Service Businesses", variant: "salon_floral", bg: "#faf5f0", bg2: "#f3e8e2", text: "#3d2c2e", accent: "#a86464", qrFg: "#3d2c2e", qrBg: "#ffffff", font: "Playfair Display", border: true, radius: 22, headline: "Enjoyed Your Experience?", sub: "Share your salon & spa review on Google.", cta: "Scan to leave us a Google review." },
    { id: "healthcare-clinic", name: "Healthcare & Clinic", cat: "Service Businesses", variant: "clinic_cross", bg: "#ffffff", bg2: "#ecfdf5", text: "#064e3b", accent: "#059669", qrFg: "#064e3b", qrBg: "#ffffff", font: "Open Sans", border: true, radius: 18, headline: "Your Feedback Matters", sub: "Your honest review helps us improve care.", cta: "Scan to leave us a Google review." },
    { id: "hotel-hospitality", name: "Hotel & Hospitality", cat: "Service Businesses", variant: "hotel_crest", bg: "#0f2922", bg2: "#163d33", text: "#f8fafc", accent: "#d4af37", qrFg: "#0f2922", qrBg: "#ffffff", font: "Playfair Display", border: true, radius: 14, headline: "Share Your Experience", sub: "Thank you for staying with us—review on Google.", cta: "Scan to leave us a Google review." },
    { id: "real-estate", name: "Real Estate", cat: "Service Businesses", variant: "realestate_frame", bg: "#ffffff", bg2: "#f8fafc", text: "#1e293b", accent: "#1d4ed8", qrFg: "#0f172a", qrBg: "#ffffff", font: "Lato", border: true, radius: 12, headline: "We'd Love Your Feedback", sub: "Help future clients discover us on Google.", cta: "Scan to leave us a Google review." },
    { id: "professional-services", name: "Professional Services", cat: "Service Businesses", variant: "pro_services", bg: "#ffffff", bg2: "#f1f5f9", text: "#0b132b", accent: "#056cb8", qrFg: "#0b132b", qrBg: "#ffffff", font: "Inter", border: true, radius: 14, headline: "Help Us Grow", sub: "Leave an honest review of our services.", cta: "Scan to leave us a Google review." },
  ];

  // Ready-Made Formats (Intelligently Rearranged Layouts)
  const FORMATS = {
    square_card:   { id: "square_card",   label: "Square Card",                 w: 840,  h: 840,  mmW: 120, mmH: 120, layout: "square",     twoSided: false },
    table_tent:    { id: "table_tent",    label: "Table Tent (Front + Back)",   w: 720,  h: 960,  mmW: 105, mmH: 148, layout: "vertical",   twoSided: true  },
    counter:       { id: "counter",       label: "Counter Display",             w: 760,  h: 1020, mmW: 127, mmH: 178, layout: "vertical",   twoSided: false },
    sticker:       { id: "sticker",       label: "Window Sticker",              w: 840,  h: 840,  mmW: 100, mmH: 100, layout: "square",     twoSided: false },
    business_card: { id: "business_card", label: "Business Card (3.5×2 in)",    w: 1050, h: 600,  mmW: 89,  mmH: 51,  layout: "horizontal", twoSided: false },
    a4_poster:     { id: "a4_poster",     label: "A4 Poster (210×297 mm)",      w: 840,  h: 1188, mmW: 210, mmH: 297, layout: "vertical",   twoSided: false },
    a5_poster:     { id: "a5_poster",     label: "A5 Poster (148×210 mm)",      w: 740,  h: 1050, mmW: 148, mmH: 210, layout: "vertical",   twoSided: false },
    ig_post:       { id: "ig_post",       label: "Instagram Post – 1080 × 1080", w: 1080, h: 1080, mmW: 150, mmH: 150, layout: "square",     twoSided: false },
    ig_portrait:   { id: "ig_portrait",   label: "Instagram Portrait – 1080 × 1350", w: 1080, h: 1350, mmW: 150, mmH: 187.5, layout: "vertical", twoSided: false },
    ig_story:      { id: "ig_story",      label: "Instagram Story – 1080 × 1920", w: 1080, h: 1920, mmW: 108, mmH: 192, layout: "tall",       twoSided: false },
  };

  const HEADLINE_SUGGESTIONS = [
    "Scan to Review Us",
    "Share Your Experience",
    "Your Feedback Matters",
    "Enjoyed Your Experience?",
    "We'd Love Your Feedback",
    "Help Us Grow",
  ];

  function createFreshState() {
    return {
      currentStep: 1,
      visitedMaxStep: 1,
      business: {
        name: "",
        reviewUrl: "",
        category: "",
        address: "",
        phone: "",
        website: "",
        tagline: "",
        logoDataUrl: null,
        brandColor: "#056cb8",
      },
      qr: {
        ecLevel: "H",
        sizePx: 1024,
        basicColorPreset: "black", // black | darkblue | brand
        fgColor: "#0b132b",
        bgColor: "#ffffff",
        dotStyle: "square",       // square | rounded | dots
        finderStyle: "square",    // square | rounded
        centerLogo: true,
        logoSizePct: 20,
        logoWhiteBg: true,
        qrScale: 1.0,
        qrPosition: "center",     // upper | center | lower
      },
      selectedTemplateId: null, // User MUST select a template in Step 3!
      templateCategory: "All",
      templateSearch: "",
      formatId: "counter",
      design: {
        headline: "Scan to Review Us",
        subtitle: "Share your honest experience on Google.",
        ctaText: "Scan to leave us a Google review.",
        bgColor: "#ffffff",
        bgColor2: "#f8fafc",
        textColor: "#0b132b",
        accentColor: "#056cb8",
        fontFamily: "Inter",
        fontScale: 1.0,
        fontWeight: "800",
        textAlign: "center",
        showBorder: true,
        cornerRadius: 20,
        spacing: 1.0,
        showDecor: true,
        showAddress: true,
        showContact: true,
        showTagline: true,
        headlineOffsetY: 0,
        ctaOffsetY: 0,
      },
      previewMode: "desktop", // desktop | mobile | print | qr_only
      previewZoom: 1.0,
      exportSettings: {
        printPaper: "match", // match | a4 | a5 | custom
        customMmW: 150,
        customMmH: 200,
        quality: "high",     // standard | high | print
      },
    };
  }

  let state = createFreshState();
  let qrMatrix = null;
  let lastScanResult = { st: "untested", msg: "Waiting for QR code" };
  let undoStack = [];
  let redoStack = [];
  let trackedUrls = [];

  function trackUrl(u) {
    trackedUrls.push(u);
    return u;
  }

  function revokeAllUrls() {
    trackedUrls.forEach((u) => URL.revokeObjectURL(u));
    trackedUrls = [];
  }

  window.addEventListener("beforeunload", revokeAllUrls);

  /* ---------- Toast & Utils ---------- */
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

  function escXml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function safeSlug(s) {
    return String(s || "business").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "business";
  }

  /* ---------- Step-by-Step Validation ---------- */
  function validateUrlString(raw) {
    const val = String(raw || "").trim();
    if (!val) return { valid: false, kind: "empty", message: "Google Review URL is required." };
    try {
      const u = new URL(val);
      if (u.protocol !== "https:" && u.protocol !== "http:") {
        return { valid: false, kind: "invalid", message: "URL must start with https:// or http://" };
      }
      if (!u.hostname || !u.hostname.includes(".")) {
        return { valid: false, kind: "invalid", message: "Enter a complete public URL (e.g. https://g.page/r/.../review)." };
      }
      const isDirectReview = /g\.page\/r\/.+\/review/i.test(val) || /writereview/i.test(val);
      const isMapsOrProfile = /google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|g\.page/i.test(val) && !isDirectReview;
      if (isDirectReview) {
        return { valid: true, kind: "direct", url: val, message: "Valid direct Google review link detected." };
      }
      if (isMapsOrProfile) {
        return {
          valid: true,
          kind: "maps",
          url: val,
          message: "Google Maps / Business Profile URL detected. Note: this link may open your business listing rather than the direct review submission screen.",
        };
      }
      return {
        valid: true,
        kind: "generic",
        url: val,
        message: "Valid URL. Verify it points to your Google Business Profile or review page.",
      };
    } catch (_) {
      return { valid: false, kind: "invalid", message: "Invalid URL format. Include https:// at the start." };
    }
  }

  function isStep1Valid() {
    const nameOk = state.business.name.trim().length > 0;
    const urlCheck = validateUrlString(state.business.reviewUrl);
    return nameOk && urlCheck.valid;
  }

  function isStep2Valid() {
    return isStep1Valid() && Boolean(qrMatrix);
  }

  function isStep3Valid() {
    return isStep2Valid() && Boolean(state.selectedTemplateId);
  }

  function isStep4Valid() {
    return isStep3Valid();
  }

  function isStepCompleted(stepNum) {
    if (stepNum === 1) return isStep1Valid() && state.visitedMaxStep > 1;
    if (stepNum === 2) return isStep2Valid() && state.visitedMaxStep > 2;
    if (stepNum === 3) return isStep3Valid() && state.visitedMaxStep > 3;
    if (stepNum === 4) return isStep4Valid() && state.visitedMaxStep > 4;
    return false;
  }

  function canAccessStep(targetStep) {
    if (targetStep === 1) return true;
    if (targetStep === 2) return isStep1Valid();
    if (targetStep === 3) return isStep2Valid();
    if (targetStep === 4) return isStep3Valid();
    if (targetStep === 5) return isStep4Valid();
    return false;
  }

  /* ---------- Navigate Between Wizard Steps ---------- */
  function goToStep(stepNum) {
    if (!canAccessStep(stepNum)) {
      if (stepNum === 2) toast("Enter your Business Name and a valid Google Review URL first.", "error");
      else if (stepNum === 4 || stepNum === 5) toast("Select a design template in Step 3 before continuing.", "error");
      return;
    }

    state.currentStep = stepNum;
    if (stepNum > state.visitedMaxStep) state.visitedMaxStep = stepNum;

    for (let s = 1; s <= 5; s++) {
      const panel = $(`wizStep${s}`);
      if (panel) panel.hidden = s !== stepNum;
    }

    updateProgressBar();

    if (stepNum === 2) {
      rebuildQrAndRenderStep2();
    } else if (stepNum === 3) {
      renderStep3Gallery();
    } else if (stepNum === 4) {
      syncStep4Controls();
      renderStep4Preview();
    } else if (stepNum === 5) {
      renderStep5Preview();
    }

    const wizTop = $("gwProgressShell");
    if (wizTop) wizTop.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function updateProgressBar() {
    const pct = (state.currentStep / 5) * 100;
    $("gwProgressFill").style.width = `${pct}%`;

    for (let s = 1; s <= 5; s++) {
      const btn = $(`gwStepNav${s}`);
      const circle = $(`gwStepCirc${s}`);
      if (!btn || !circle) continue;
      const active = state.currentStep === s;
      const done = isStepCompleted(s) && !active;
      btn.classList.toggle("is-active", active);
      btn.classList.toggle("is-done", done);
      btn.disabled = !canAccessStep(s);
      btn.setAttribute("aria-current", active ? "step" : "false");
      circle.textContent = done ? "✓" : `0${s}`;
    }
  }

  /* ---------- QR Matrix & Vector SVG Builder ---------- */
  function buildQrMatrixFromState() {
    const urlCheck = validateUrlString(state.business.reviewUrl);
    if (!urlCheck.valid || !window.qrcode) {
      qrMatrix = null;
      return null;
    }
    const ec = state.qr.centerLogo && state.business.logoDataUrl ? "H" : state.qr.ecLevel || "H";
    try {
      const qr = window.qrcode(0, ec);
      qr.addData(urlCheck.url);
      qr.make();
      const count = qr.getModuleCount();
      const modules = [];
      for (let r = 0; r < count; r++) {
        const row = [];
        for (let c = 0; c < count; c++) row.push(qr.isDark(r, c));
        modules.push(row);
      }
      qrMatrix = { count, modules, ec, url: urlCheck.url };
      return qrMatrix;
    } catch (_) {
      qrMatrix = null;
      return null;
    }
  }

  function isFinder(r, c, n) {
    return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  }

  function buildQrSvgInner(matrix, boxSize, includeLogo = true) {
    if (!matrix) return "";
    const n = matrix.count;
    const quiet = 4;
    const totalMods = n + quiet * 2;
    const cell = boxSize / totalMods;
    const fg = escXml(state.qr.fgColor || "#0b132b");
    const bg = escXml(state.qr.bgColor || "#ffffff");

    const parts = [`<rect x="0" y="0" width="${boxSize}" height="${boxSize}" rx="${Math.round(boxSize * 0.03)}" fill="${bg}"/>`];

    const hasLogo = Boolean(includeLogo && state.qr.centerLogo && state.business.logoDataUrl);
    const logoFrac = Math.min(0.24, Math.max(0.12, (Number(state.qr.logoSizePct) || 20) / 100));
    const logoPx = boxSize * logoFrac;
    const padPx = logoPx + cell * 1.4;
    const lo = (boxSize - padPx) / 2;
    const hi = (boxSize + padPx) / 2;

    const fRounded = state.qr.finderStyle === "rounded";
    [
      [quiet, quiet],
      [quiet, quiet + n - 7],
      [quiet + n - 7, quiet],
    ].forEach(([fr, fc]) => {
      const fx = fc * cell;
      const fy = fr * cell;
      parts.push(`<rect x="${fx.toFixed(2)}" y="${fy.toFixed(2)}" width="${(7 * cell).toFixed(2)}" height="${(7 * cell).toFixed(2)}" rx="${(fRounded ? cell * 1.6 : 0).toFixed(2)}" fill="${fg}"/>`);
      parts.push(`<rect x="${(fx + cell).toFixed(2)}" y="${(fy + cell).toFixed(2)}" width="${(5 * cell).toFixed(2)}" height="${(5 * cell).toFixed(2)}" rx="${(fRounded ? cell * 1.1 : 0).toFixed(2)}" fill="${bg}"/>`);
      parts.push(`<rect x="${(fx + 2 * cell).toFixed(2)}" y="${(fy + 2 * cell).toFixed(2)}" width="${(3 * cell).toFixed(2)}" height="${(3 * cell).toFixed(2)}" rx="${(fRounded ? cell * 0.7 : 0).toFixed(2)}" fill="${fg}"/>`);
    });

    const dotStyle = state.qr.dotStyle;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!matrix.modules[r][c] || isFinder(r, c, n)) continue;
        const x = (c + quiet) * cell;
        const y = (r + quiet) * cell;
        if (hasLogo && state.qr.logoWhiteBg) {
          const cx = x + cell / 2;
          const cy = y + cell / 2;
          if (cx >= lo && cx <= hi && cy >= lo && cy <= hi) continue;
        }
        if (dotStyle === "dots") {
          parts.push(`<circle cx="${(x + cell / 2).toFixed(2)}" cy="${(y + cell / 2).toFixed(2)}" r="${(cell * 0.43).toFixed(2)}" fill="${fg}"/>`);
        } else if (dotStyle === "rounded") {
          parts.push(`<rect x="${(x + cell * 0.06).toFixed(2)}" y="${(y + cell * 0.06).toFixed(2)}" width="${(cell * 0.88).toFixed(2)}" height="${(cell * 0.88).toFixed(2)}" rx="${(cell * 0.28).toFixed(2)}" fill="${fg}"/>`);
        } else {
          parts.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(cell + 0.15).toFixed(2)}" height="${(cell + 0.15).toFixed(2)}" fill="${fg}"/>`);
        }
      }
    }

    if (hasLogo) {
      const lx = (boxSize - logoPx) / 2;
      const ly = (boxSize - logoPx) / 2;
      if (state.qr.logoWhiteBg) {
        parts.push(`<rect x="${lo.toFixed(2)}" y="${lo.toFixed(2)}" width="${padPx.toFixed(2)}" height="${padPx.toFixed(2)}" rx="${(cell * 1.1).toFixed(2)}" fill="#ffffff"/>`);
      }
      parts.push(`<image href="${state.business.logoDataUrl}" x="${lx.toFixed(2)}" y="${ly.toFixed(2)}" width="${logoPx.toFixed(2)}" height="${logoPx.toFixed(2)}" preserveAspectRatio="xMidYMid meet"/>`);
    }

    return `<g>${parts.join("")}</g>`;
  }

  async function verifyQrCodeWithJsQr(matrix) {
    const updateBadges = (st, msg) => {
      lastScanResult = { st, msg };
      ["gwStep2Verify", "gwStep4Verify", "gwStep5Verify"].forEach((id) => {
        const el = $(id);
        if (el) { el.dataset.st = st; el.textContent = msg; }
      });
    };

    if (!matrix || !matrix.url) {
      updateBadges("untested", "QR not generated");
      return;
    }
    if (!window.jsQR) {
      updateBadges("untested", "Browser scanner check unavailable");
      return;
    }

    const sz = 400;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}">${buildQrSvgInner(matrix, sz, true)}</svg>`;
    try {
      const canvas = await svgToCanvas(svg, sz, sz, "#ffffff");
      const data = canvas.getContext("2d").getImageData(0, 0, sz, sz);
      const decoded = window.jsQR(data.data, sz, sz);
      if (decoded && decoded.data === matrix.url) {
        updateBadges("verified", "Verified Scannable (Exact Destination)");
      } else {
        updateBadges("failed", "Warning: QR Scan Check Failed — Increase contrast or reduce logo size");
      }
    } catch (_) {
      updateBadges("untested", "Unable to verify scan");
    }
  }

  /* ---------- Poster Vector SVG Renderer (30 Templates × 10 Ready-Made Formats) ---------- */
  function wrapText(text, maxChars) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    const out = [];
    let cur = "";
    for (const w of words) {
      if ((cur + " " + w).trim().length <= maxChars) cur = (cur + " " + w).trim();
      else { if (cur) out.push(cur); cur = w; }
    }
    if (cur) out.push(cur);
    return out.slice(0, 3);
  }

  function buildDecorBg(tpl, d, W, H, uidSuffix) {
    const v = tpl.variant;
    const rx = Math.min(48, Number(d.cornerRadius) || 16);
    const bg = escXml(d.bgColor);
    const bg2 = escXml(d.bgColor2);
    const acc = escXml(d.accentColor);
    let g = `<rect x="0" y="0" width="${W}" height="${H}" rx="${rx}" fill="${bg}"/>`;

    if (d.showDecor) {
      if (["corp_band", "blue_header", "shopping_pill", "dining_badge", "coffee_band"].includes(v)) {
        const bh = Math.round(H * 0.21);
        g += `<path d="M 0 ${rx} Q 0 0 ${rx} 0 H ${W - rx} Q ${W} 0 ${W} ${rx} V ${bh} H 0 Z" fill="${v === "corp_band" ? bg2 : acc}"/>`;
      } else if (v === "gradient_wave") {
        g += `<defs><linearGradient id="g_${uidSuffix}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${bg}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>`;
        g += `<rect x="0" y="0" width="${W}" height="${H}" rx="${rx}" fill="url(#g_${uidSuffix})"/>`;
        g += `<circle cx="${Math.round(W * 0.9)}" cy="${Math.round(H * 0.1)}" r="${Math.round(W * 0.26)}" fill="${acc}" fill-opacity="0.16"/>`;
      } else if (["gold_frame", "white_gold", "hotel_crest", "navy_crest"].includes(v)) {
        g += `<rect x="20" y="20" width="${W - 40}" height="${H - 40}" rx="${Math.max(4, rx - 4)}" fill="none" stroke="${acc}" stroke-width="2.5"/>`;
        g += `<rect x="30" y="30" width="${W - 60}" height="${H - 60}" rx="${Math.max(2, rx - 6)}" fill="none" stroke="${acc}" stroke-width="1" stroke-opacity="0.55"/>`;
      } else if (v === "marble") {
        g += `<path d="M 0 ${Math.round(H * 0.2)} Q ${Math.round(W * 0.4)} ${Math.round(H * 0.12)}, ${W} ${Math.round(H * 0.25)}" stroke="${bg2}" stroke-width="16" fill="none" opacity="0.7"/>`;
      } else if (["beige_arch", "salon_floral", "boutique_oval"].includes(v)) {
        const m = Math.round(W * 0.06);
        g += `<path d="M ${m} ${H - m} V ${Math.round(H * 0.28)} A ${Math.round((W - m * 2) / 2)} ${Math.round(H * 0.22)} 0 0 1 ${W - m} ${Math.round(H * 0.28)} V ${H - m} Z" fill="${bg2}" opacity="0.72"/>`;
      } else if (v === "geometric_diag") {
        g += `<polygon points="0,0 ${W},0 ${W},${Math.round(H * 0.18)} 0,${Math.round(H * 0.3)}" fill="${acc}" opacity="0.12"/>`;
        g += `<polygon points="0,${H} ${W},${Math.round(H * 0.84)} ${W},${H}" fill="${acc}" opacity="0.16"/>`;
      } else if (v === "vibrant_pop") {
        g += `<rect x="24" y="24" width="${W - 48}" height="${H - 48}" rx="${rx}" fill="${bg2}" stroke="#0b132b" stroke-width="4"/>`;
      } else if (v === "glass_card") {
        g += `<defs><linearGradient id="gl_${uidSuffix}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${bg}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>`;
        g += `<rect x="0" y="0" width="${W}" height="${H}" rx="${rx}" fill="url(#gl_${uidSuffix})"/>`;
        g += `<rect x="32" y="32" width="${W - 64}" height="${H - 64}" rx="${rx}" fill="#ffffff" fill-opacity="0.74" stroke="#ffffff" stroke-width="2"/>`;
      } else if (v === "colorful_confetti") {
        g += `<circle cx="${Math.round(W * 0.12)}" cy="${Math.round(H * 0.1)}" r="15" fill="#e42527" opacity="0.75"/>`;
        g += `<circle cx="${Math.round(W * 0.88)}" cy="${Math.round(H * 0.14)}" r="18" fill="#fed600" opacity="0.85"/>`;
        g += `<circle cx="${Math.round(W * 0.14)}" cy="${Math.round(H * 0.88)}" r="16" fill="#089949" opacity="0.75"/>`;
      } else if (v === "clinic_cross") {
        g += `<rect x="0" y="0" width="${W}" height="14" fill="${acc}"/>`;
        g += `<rect x="0" y="${H - 14}" width="${W}" height="14" fill="${acc}"/>`;
        g += `<rect x="${W - 68}" y="36" width="32" height="10" rx="3" fill="${acc}" opacity="0.22"/>`;
        g += `<rect x="${W - 57}" y="25" width="10" height="32" rx="3" fill="${acc}" opacity="0.22"/>`;
      } else if (["bold_typo", "modern_dining", "minimal_dark"].includes(v)) {
        g += `<rect x="0" y="0" width="${W}" height="12" fill="${acc}"/>`;
        g += `<rect x="0" y="${H - 12}" width="${W}" height="12" fill="${acc}"/>`;
      } else if (["menu_double", "rustic_kraft"].includes(v)) {
        g += `<rect x="22" y="22" width="${W - 44}" height="${H - 44}" rx="8" fill="none" stroke="${acc}" stroke-width="2" stroke-dasharray="8 6"/>`;
      } else if (["retail_tag", "realestate_frame", "pro_services", "grey_split"].includes(v)) {
        g += `<rect x="0" y="0" width="18" height="${H}" fill="${acc}"/>`;
      }
    }

    if (d.showBorder && !["gold_frame", "white_gold", "hotel_crest", "navy_crest", "vibrant_pop"].includes(v)) {
      g += `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="${rx}" fill="none" stroke="${acc}" stroke-opacity="0.32" stroke-width="3"/>`;
    }
    return g;
  }

  function fiveStars(cx, cy, size) {
    const gap = size * 1.32;
    let out = "";
    for (let i = 0; i < 5; i++) {
      out += `<text x="${(cx - gap * 2 + i * gap).toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" font-size="${size}" fill="#f59e0b" font-family="Arial, sans-serif">★</text>`;
    }
    return out;
  }

  function renderPosterSvg(tpl, fmt, matrix, opts = { side: "front", isThumb: false, uidSuffix: "main" }) {
    const W = fmt.w;
    const H = fmt.h;
    const d = opts.isThumb
      ? {
          headline: tpl.headline,
          subtitle: tpl.sub,
          ctaText: tpl.cta,
          bgColor: tpl.bg,
          bgColor2: tpl.bg2,
          textColor: tpl.text,
          accentColor: tpl.accent,
          fontFamily: tpl.font,
          fontScale: 1,
          fontWeight: "800",
          textAlign: "center",
          showBorder: tpl.border,
          cornerRadius: tpl.radius,
          spacing: 1,
          showDecor: true,
          showAddress: false,
          showContact: false,
          showTagline: false,
          headlineOffsetY: 0,
          ctaOffsetY: 0,
        }
      : state.design;

    const bizName = opts.isThumb ? state.business.name.trim() || tpl.name : state.business.name.trim() || "Your Business";
    const font = `${escXml(d.fontFamily)}, 'Plus Jakarta Sans', Arial, sans-serif`;
    const fs = Number(d.fontScale) || 1;
    const fw = escXml(d.fontWeight || "800");
    const sp = Number(d.spacing) || 1;
    const isBand = d.showDecor && ["blue_header", "shopping_pill", "dining_badge", "coffee_band"].includes(tpl.variant);
    const topCol = isBand ? "#ffffff" : escXml(d.textColor);
    const bodyCol = escXml(d.textColor);
    const acc = escXml(d.accentColor);
    const bgSvg = buildDecorBg(tpl, d, W, H, opts.uidSuffix);

    // Table Tent Back Layout
    if (opts.side === "back") {
      const cx = W / 2;
      const qrBox = Math.round(Math.min(W, H) * 0.42);
      const qrX = Math.round(cx - qrBox / 2);
      const qrY = Math.round(H * 0.36);
      const qrG = matrix ? `<g transform="translate(${qrX}, ${qrY})">${buildQrSvgInner(matrix, qrBox, true)}</g>` : "";
      return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        ${bgSvg}
        <text x="${cx}" y="${Math.round(H * 0.14)}" text-anchor="middle" font-family="${font}" font-weight="${fw}" font-size="${Math.round(30 * fs)}" fill="${topCol}">${escXml(bizName)}</text>
        <text x="${cx}" y="${Math.round(H * 0.25)}" text-anchor="middle" font-family="${font}" font-weight="${fw}" font-size="${Math.round(38 * fs)}" fill="${bodyCol}">Thank You for Visiting!</text>
        <text x="${cx}" y="${Math.round(H * 0.31)}" text-anchor="middle" font-family="${font}" font-size="${Math.round(19 * fs)}" fill="${bodyCol}" opacity="0.82">${escXml(state.business.tagline || "We appreciate honest customer feedback.")}</text>
        <rect x="${qrX - 14}" y="${qrY - 14}" width="${qrBox + 28}" height="${qrBox + 28}" rx="18" fill="#ffffff" stroke="${acc}" stroke-width="2.5"/>
        ${qrG}
        <text x="${cx}" y="${qrY + qrBox + 52}" text-anchor="middle" font-family="${font}" font-weight="700" font-size="${Math.round(21 * fs)}" fill="${acc}">${escXml(d.ctaText)}</text>
      </svg>`;
    }

    // Horizontal Layout (Business Card)
    if (fmt.layout === "horizontal") {
      const qrBox = Math.round(H * 0.62 * (state.qr.qrScale || 1));
      const qrX = W - qrBox - 54;
      const qrY = Math.round((H - qrBox) / 2);
      const qrG = matrix ? `<g transform="translate(${qrX}, ${qrY})">${buildQrSvgInner(matrix, qrBox, true)}</g>` : "";
      const lx = 54;
      const hLines = wrapText(d.headline, 24);
      const contactStr = [state.business.phone, state.business.website].filter(Boolean).join(" · ");

      return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
        ${bgSvg}
        ${state.business.logoDataUrl ? `<image href="${state.business.logoDataUrl}" x="${lx}" y="42" width="120" height="52" preserveAspectRatio="xMinYMid meet"/>` : ""}
        <text x="${lx}" y="${state.business.logoDataUrl ? 128 : 90}" font-family="${font}" font-weight="${fw}" font-size="${Math.round(28 * fs)}" fill="${bodyCol}">${escXml(bizName)}</text>
        ${hLines.map((ln, i) => `<text x="${lx}" y="${Math.round(202 + (d.headlineOffsetY || 0) + i * 42 * fs)}" font-family="${font}" font-weight="${fw}" font-size="${Math.round(35 * fs)}" fill="${acc}">${escXml(ln)}</text>`).join("")}
        <text x="${lx}" y="${Math.round(310 + (d.ctaOffsetY || 0))}" font-family="${font}" font-weight="700" font-size="${Math.round(20 * fs)}" fill="${bodyCol}">${escXml(d.ctaText)}</text>
        ${d.showDecor ? fiveStars(lx + 78, 370, 24) : ""}
        ${d.showAddress && state.business.address ? `<text x="${lx}" y="454" font-family="${font}" font-size="16" fill="${bodyCol}" opacity="0.74">${escXml(state.business.address)}</text>` : ""}
        ${d.showContact && contactStr ? `<text x="${lx}" y="486" font-family="${font}" font-size="16" fill="${bodyCol}" opacity="0.74">${escXml(contactStr)}</text>` : ""}
        <rect x="${qrX - 16}" y="${qrY - 16}" width="${qrBox + 32}" height="${qrBox + 32}" rx="18" fill="#ffffff" stroke="${acc}" stroke-width="3"/>
        ${qrG}
      </svg>`;
    }

    // Vertical / Square / Tall Layouts
    const align = d.textAlign || "center";
    const anchor = align === "left" ? "start" : align === "right" ? "end" : "middle";
    const tx = align === "left" ? Math.round(W * 0.09) : align === "right" ? Math.round(W * 0.91) : Math.round(W / 2);

    const isSquare = fmt.layout === "square";
    const isTall = fmt.layout === "tall";
    const qrRatio = isSquare ? 0.43 : isTall ? 0.54 : 0.46;
    const qrBox = Math.round(Math.min(W, H) * qrRatio * (opts.isThumb ? 1 : state.qr.qrScale || 1));
    const qrX = Math.round((W - qrBox) / 2);
    const posShift = opts.isThumb ? 0 : state.qr.qrPosition === "upper" ? -28 : state.qr.qrPosition === "lower" ? 28 : 0;
    const qrY = Math.round(H * (isSquare ? 0.36 : 0.38)) + posShift;

    const qrG = opts.isThumb
      ? `<g transform="translate(${qrX}, ${qrY})"><rect width="${qrBox}" height="${qrBox}" rx="8" fill="#ffffff"/><rect x="${qrBox*0.1}" y="${qrBox*0.1}" width="${qrBox*0.24}" height="${qrBox*0.24}" fill="${escXml(tpl.qrFg)}"/><rect x="${qrBox*0.66}" y="${qrBox*0.1}" width="${qrBox*0.24}" height="${qrBox*0.24}" fill="${escXml(tpl.qrFg)}"/><rect x="${qrBox*0.1}" y="${qrBox*0.66}" width="${qrBox*0.24}" height="${qrBox*0.24}" fill="${escXml(tpl.qrFg)}"/><rect x="${qrBox*0.42}" y="${qrBox*0.42}" width="${qrBox*0.16}" height="${qrBox*0.16}" fill="${acc}"/><rect x="${qrBox*0.64}" y="${qrBox*0.64}" width="${qrBox*0.22}" height="${qrBox*0.22}" fill="${escXml(tpl.qrFg)}"/></g>`
      : matrix
        ? `<g transform="translate(${qrX}, ${qrY})">${buildQrSvgInner(matrix, qrBox, true)}</g>`
        : "";

    const logoBlock =
      !opts.isThumb && state.business.logoDataUrl
        ? `<image href="${state.business.logoDataUrl}" x="${Math.round(W / 2 - 75)}" y="${Math.round(H * 0.045)}" width="150" height="54" preserveAspectRatio="xMidYMid meet"/>`
        : `<g transform="translate(${Math.round(W / 2 - 24)}, ${Math.round(H * 0.048)})"><circle cx="24" cy="24" r="24" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.5"/><text x="24" y="33" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-weight="800" font-size="26" fill="#4285F4">G</text></g>`;

    const bizY = Math.round(H * (isSquare ? 0.165 : 0.155));
    const headY = Math.round(H * (isSquare ? 0.24 : 0.255)) + (d.headlineOffsetY || 0);
    const subY = headY + Math.round(W * 0.055 * sp);
    const ctaY = qrY + qrBox + Math.round(H * 0.068 * sp) + (d.ctaOffsetY || 0);
    const starsY = ctaY + Math.round(H * 0.048);

    const hLines = wrapText(d.headline, 24);
    const sLines = wrapText(d.subtitle, 40);
    const contactStr = [state.business.phone, state.business.website].filter(Boolean).join(" · ");

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      ${bgSvg}
      ${logoBlock}
      <text x="${tx}" y="${bizY}" text-anchor="${anchor}" font-family="${font}" font-weight="${fw}" font-size="${Math.round(W * 0.036 * fs)}" fill="${topCol}">${escXml(bizName)}</text>
      ${hLines.map((ln, i) => `<text x="${tx}" y="${Math.round(headY + i * W * 0.052 * fs)}" text-anchor="${anchor}" font-family="${font}" font-weight="${fw}" font-size="${Math.round(W * 0.05 * fs)}" fill="${bodyCol}">${escXml(ln)}</text>`).join("")}
      ${!opts.isThumb ? sLines.map((ln, i) => `<text x="${tx}" y="${Math.round(subY + i * W * 0.029)}" text-anchor="${anchor}" font-family="${font}" font-size="${Math.round(W * 0.023 * fs)}" fill="${bodyCol}" opacity="0.82">${escXml(ln)}</text>`).join("") : ""}
      <rect x="${qrX - 16}" y="${qrY - 16}" width="${qrBox + 32}" height="${qrBox + 32}" rx="20" fill="#ffffff" stroke="${acc}" stroke-width="3"/>
      ${qrG}
      <text x="${tx}" y="${ctaY}" text-anchor="${anchor}" font-family="${font}" font-weight="800" font-size="${Math.round(W * 0.027 * fs)}" fill="${acc}">${escXml(d.ctaText)}</text>
      ${d.showDecor ? fiveStars(Math.round(W / 2), starsY, Math.round(W * 0.033)) : ""}
      ${!opts.isThumb && d.showTagline && state.business.tagline ? `<text x="${tx}" y="${H - Math.round(H * 0.088)}" text-anchor="${anchor}" font-family="${font}" font-size="${Math.round(W * 0.019)}" fill="${bodyCol}" opacity="0.72">${escXml(state.business.tagline)}</text>` : ""}
      ${!opts.isThumb && d.showAddress && state.business.address ? `<text x="${tx}" y="${H - Math.round(H * 0.058)}" text-anchor="${anchor}" font-family="${font}" font-size="${Math.round(W * 0.018)}" fill="${bodyCol}" opacity="0.72">${escXml(state.business.address)}</text>` : ""}
      ${!opts.isThumb && d.showContact && contactStr ? `<text x="${tx}" y="${H - Math.round(H * 0.03)}" text-anchor="${anchor}" font-family="${font}" font-size="${Math.round(W * 0.018)}" fill="${bodyCol}" opacity="0.72">${escXml(contactStr)}</text>` : ""}
    </svg>`;
  }

  /* ---------- STEP 1 UI Validation & Sync ---------- */
  function validateStep1UI() {
    const nameVal = state.business.name.trim();
    const urlCheck = validateUrlString(state.business.reviewUrl);

    const nameErr = $("gwNameErr");
    const urlAlert = $("gwUrlAlert");
    const nameInp = $("gwBizName");
    const urlInp = $("gwReviewUrl");

    nameInp.classList.toggle("is-invalid", !nameVal && state.business.name !== "");
    nameErr.hidden = Boolean(nameVal) || state.business.name === "";

    if (!state.business.reviewUrl.trim()) {
      urlAlert.hidden = true;
      urlInp.classList.remove("is-invalid");
    } else {
      urlAlert.hidden = false;
      urlAlert.textContent = urlCheck.message;
      urlAlert.className = `gw-alert ${urlCheck.valid ? (urlCheck.kind === "direct" ? "is-ok" : "is-warn") : "is-err"}`;
      urlInp.classList.toggle("is-invalid", !urlCheck.valid);
    }

    $("gwStep1NextBtn").disabled = !(nameVal && urlCheck.valid);
    updateProgressBar();
  }

  /* ---------- STEP 2 Render ---------- */
  function rebuildQrAndRenderStep2() {
    const m = buildQrMatrixFromState();
    $("gwStep2BizName").textContent = state.business.name.trim() || "Your Business";
    $("gwStep2EncodedUrl").textContent = m ? m.url : "—";
    $("gwStep2Status").textContent = m
      ? `QR Code Ready (${m.count}×${m.count} modules · Error Correction ${m.ec})`
      : "Failed to generate QR code. Check your URL in Step 1.";

    const frame = $("gwStep2QrFrame");
    if (m) {
      const sz = 260;
      frame.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}">${buildQrSvgInner(m, sz, true)}</svg>`;
      verifyQrCodeWithJsQr(m);
    } else {
      frame.innerHTML = `<p style="color:#b42318;font-size:13px">Could not generate QR code.</p>`;
    }

    $("gwStep2NextBtn").disabled = !m;
    updateProgressBar();
  }

  /* ---------- STEP 3 Template Gallery Render ---------- */
  function renderStep3Gallery() {
    const grid = $("gwTplGrid");
    const q = state.templateSearch.trim().toLowerCase();
    const list = TEMPLATES.filter((t) => {
      if (state.templateCategory !== "All" && t.cat !== state.templateCategory) return false;
      if (q && !`${t.name} ${t.cat}`.toLowerCase().includes(q)) return false;
      return true;
    });

    grid.innerHTML = "";
    const thumbFmt = { w: 320, h: 400, layout: "vertical" };
    list.forEach((tpl) => {
      const sel = state.selectedTemplateId === tpl.id;
      const card = document.createElement("article");
      card.className = `gw-tpl-card${sel ? " is-selected" : ""}`;
      card.innerHTML = `
        ${sel ? `<span class="gw-tpl-selected-tag">Selected ✓</span>` : ""}
        <div class="gw-tpl-thumb">${renderPosterSvg(tpl, thumbFmt, null, { side: "front", isThumb: true, uidSuffix: `t3_${tpl.id}` })}</div>
        <div>
          <strong style="font-size:13.5px;color:var(--ink);display:block">${escXml(tpl.name)}</strong>
          <span style="font-size:11.5px;color:var(--muted)">${escXml(tpl.cat)}</span>
        </div>
        <button type="button" class="gw-btn ${sel ? "blue" : ""}" style="width:100%;min-height:33px;font-size:12px">${sel ? "Selected Template" : "Select Template"}</button>
      `;
      card.querySelector("button").addEventListener("click", () => selectTemplateInStep3(tpl.id));
      grid.appendChild(card);
    });

    const prevBanner = $("gwStep3SelectedPreview");
    const selTpl = TEMPLATES.find((t) => t.id === state.selectedTemplateId);
    if (selTpl) {
      prevBanner.hidden = false;
      $("gwStep3PreviewThumb").innerHTML = renderPosterSvg(selTpl, FORMATS[state.formatId] || FORMATS.counter, qrMatrix, { side: "front", isThumb: false, uidSuffix: "s3p" });
      $("gwStep3PreviewName").textContent = selTpl.name;
      $("gwStep3PreviewCat").textContent = `${selTpl.cat} · Your business details and QR code are already applied.`;
    } else {
      prevBanner.hidden = true;
    }

    $("gwStep3NextBtn").disabled = !state.selectedTemplateId;
    $("gwStep3Err").hidden = Boolean(state.selectedTemplateId);
    updateProgressBar();
  }

  function selectTemplateInStep3(templateId) {
    const tpl = TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    state.selectedTemplateId = tpl.id;
    // Apply template visual styling while preserving business details & QR destination
    Object.assign(state.design, {
      headline: tpl.headline,
      subtitle: tpl.sub,
      ctaText: tpl.cta,
      bgColor: tpl.bg,
      bgColor2: tpl.bg2,
      textColor: tpl.text,
      accentColor: tpl.accent,
      fontFamily: tpl.font,
      showBorder: tpl.border,
      cornerRadius: tpl.radius,
      headlineOffsetY: 0,
      ctaOffsetY: 0,
    });
    state.qr.fgColor = tpl.qrFg;
    state.qr.bgColor = tpl.qrBg;
    renderStep3Gallery();
    toast(`Selected "${tpl.name}" template.`);
  }

  /* ---------- STEP 4 Customize Undo/Redo & Live Preview ---------- */
  function pushUndo() {
    undoStack.push(JSON.stringify({ business: state.business, design: state.design, qr: state.qr, formatId: state.formatId }));
    if (undoStack.length > 25) undoStack.shift();
    redoStack = [];
    updateStep4UndoBtns();
  }

  function updateStep4UndoBtns() {
    $("gwUndoBtn").disabled = undoStack.length === 0;
    $("gwRedoBtn").disabled = redoStack.length === 0;
  }

  function syncStep4Controls() {
    $("gwC4BizName").value = state.business.name;
    $("gwC4Tagline").value = state.business.tagline;
    $("gwC4Address").value = state.business.address;
    $("gwC4Phone").value = state.business.phone;
    $("gwC4Website").value = state.business.website;

    $("gwC4Headline").value = state.design.headline;
    $("gwC4Subtitle").value = state.design.subtitle;
    $("gwC4Cta").value = state.design.ctaText;
    $("gwC4HeadOff").value = String(state.design.headlineOffsetY);
    $("gwC4CtaOff").value = String(state.design.ctaOffsetY);

    $("gwC4QrFg").value = state.qr.fgColor;
    $("gwC4QrBg").value = state.qr.bgColor;
    $("gwC4DotStyle").value = state.qr.dotStyle;
    $("gwC4FinderStyle").value = state.qr.finderStyle;
    $("gwC4QrScale").value = String(state.qr.qrScale);
    $("gwC4QrPos").value = state.qr.qrPosition;
    $("gwC4CenterLogo").checked = state.qr.centerLogo;
    $("gwC4LogoSize").value = String(state.qr.logoSizePct);
    $("gwC4LogoWhite").checked = state.qr.logoWhiteBg;

    $("gwC4Font").value = state.design.fontFamily;
    $("gwC4FontSize").value = String(state.design.fontScale);
    $("gwC4FontWeight").value = state.design.fontWeight;
    $("gwC4TextCol").value = state.design.textColor;
    $("gwC4Align").value = state.design.textAlign;

    $("gwC4BgCol").value = state.design.bgColor;
    $("gwC4AccentCol").value = state.design.accentColor;
    $("gwC4Radius").value = String(state.design.cornerRadius);
    $("gwC4Spacing").value = String(state.design.spacing);
    $("gwC4Border").checked = state.design.showBorder;
    $("gwC4Decor").checked = state.design.showDecor;
    $("gwC4ShowAddr").checked = state.design.showAddress;
    $("gwC4ShowContact").checked = state.design.showContact;
    $("gwC4ShowTag").checked = state.design.showTagline;
    $("gwC4Format").value = state.formatId;
    updateStep4UndoBtns();
  }

  function renderStep4Preview() {
    const tpl = TEMPLATES.find((t) => t.id === state.selectedTemplateId) || TEMPLATES[0];
    const fmt = FORMATS[state.formatId] || FORMATS.counter;
    const inner = $("gwStep4StageInner");
    const frontSvg = renderPosterSvg(tpl, fmt, qrMatrix, { side: "front", isThumb: false, uidSuffix: "s4f" });

    if (fmt.twoSided) {
      const backSvg = renderPosterSvg(tpl, fmt, qrMatrix, { side: "back", isThumb: false, uidSuffix: "s4b" });
      inner.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:11px;font-weight:700;color:var(--muted)">FRONT</span>${frontSvg}</div><div style="display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:11px;font-weight:700;color:var(--muted)">BACK</span>${backSvg}</div>`;
    } else {
      inner.innerHTML = frontSvg;
    }
    verifyQrCodeWithJsQr(qrMatrix);
  }

  /* ---------- STEP 5 Preview & Export ---------- */
  function renderStep5Preview() {
    const tpl = TEMPLATES.find((t) => t.id === state.selectedTemplateId) || TEMPLATES[0];
    const fmt = FORMATS[state.formatId] || FORMATS.counter;
    const outer = $("gwStep5Stage");
    const inner = $("gwStep5StageInner");

    outer.classList.toggle("is-print", state.previewMode === "print");
    inner.classList.toggle("is-mobile-frame", state.previewMode === "mobile");
    inner.style.transform = `scale(${state.previewZoom})`;
    $("gwStep5ZoomLbl").textContent = `${Math.round(state.previewZoom * 100)}%`;

    if (state.previewMode === "qr_only") {
      const sz = 400;
      inner.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}">${buildQrSvgInner(qrMatrix, sz, true)}</svg>`;
    } else {
      const frontSvg = renderPosterSvg(tpl, fmt, qrMatrix, { side: "front", isThumb: false, uidSuffix: "s5f" });
      if (fmt.twoSided) {
        const backSvg = renderPosterSvg(tpl, fmt, qrMatrix, { side: "back", isThumb: false, uidSuffix: "s5b" });
        inner.innerHTML = `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:11px;font-weight:700;color:var(--muted)">FRONT</span>${frontSvg}</div><div style="display:flex;flex-direction:column;align-items:center;gap:6px"><span style="font-size:11px;font-weight:700;color:var(--muted)">BACK</span>${backSvg}</div>`;
      } else {
        inner.innerHTML = frontSvg;
      }
    }

    $("gwStep5Summary").textContent = `${tpl.name} · ${fmt.label} · ${state.business.name}`;
    verifyQrCodeWithJsQr(qrMatrix);
  }

  function svgToCanvas(svgStr, widthPx, heightPx, fillBg = null) {
    return new Promise((resolve, reject) => {
      const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
      const u = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = widthPx;
        c.height = heightPx;
        const ctx = c.getContext("2d");
        if (fillBg) { ctx.fillStyle = fillBg; ctx.fillRect(0, 0, widthPx, heightPx); }
        ctx.drawImage(img, 0, 0, widthPx, heightPx);
        URL.revokeObjectURL(u);
        resolve(c);
      };
      img.onerror = () => { URL.revokeObjectURL(u); reject(new Error("SVG raster export failed.")); };
      img.src = u;
    });
  }

  function triggerDownload(blob, filename) {
    const u = trackUrl(URL.createObjectURL(blob));
    const a = document.createElement("a");
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function downloadQrOnly(ext) {
    if (!qrMatrix) return;
    const sz = Number(state.qr.sizePx) || 1024;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${sz}" height="${sz}" viewBox="0 0 ${sz} ${sz}">${buildQrSvgInner(qrMatrix, sz, true)}</svg>`;
    const fname = `${safeSlug(state.business.name)}-google-review-qr.${ext}`;
    if (ext === "svg") {
      triggerDownload(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), fname);
    } else {
      const c = await svgToCanvas(svg, sz, sz, null);
      const blob = await new Promise((res) => c.toBlob(res, "image/png"));
      triggerDownload(blob, fname);
    }
    toast(`Exported ${fname} successfully!`);
  }

  async function downloadDesign(ext) {
    if (!qrMatrix) return;
    const tpl = TEMPLATES.find((t) => t.id === state.selectedTemplateId) || TEMPLATES[0];
    const fmt = FORMATS[state.formatId] || FORMATS.counter;
    const frontSvg = renderPosterSvg(tpl, fmt, qrMatrix, { side: "front", isThumb: false, uidSuffix: "dlF" });
    const base = `${safeSlug(state.business.name)}-${fmt.id}-google-review`;

    if (ext === "svg") {
      triggerDownload(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${frontSvg}`], { type: "image/svg+xml;charset=utf-8" }), `${base}.svg`);
      toast(`Exported ${base}.svg successfully!`);
      return;
    }

    const mult = state.exportSettings.quality === "print" ? 3 : state.exportSettings.quality === "high" ? 2 : 1;
    const pxW = Math.min(3600, Math.round(fmt.w * mult));
    const pxH = Math.min(4800, Math.round(fmt.h * mult));

    if (ext === "png" || ext === "jpg") {
      const c = await svgToCanvas(frontSvg, pxW, pxH, ext === "jpg" ? "#ffffff" : null);
      const blob = await new Promise((res) => c.toBlob(res, ext === "jpg" ? "image/jpeg" : "image/png", 0.95));
      triggerDownload(blob, `${base}.${ext}`);
      toast(`Exported ${base}.${ext} successfully!`);
      return;
    }

    if (ext === "pdf") {
      if (!window.jspdf || !window.jspdf.jsPDF) {
        toast("PDF library failed to load.", "error");
        return;
      }
      const { jsPDF } = window.jspdf;
      let mmW = fmt.mmW;
      let mmH = fmt.mmH;
      if (state.exportSettings.printPaper === "a4") { mmW = 210; mmH = 297; }
      else if (state.exportSettings.printPaper === "a5") { mmW = 148; mmH = 210; }
      else if (state.exportSettings.printPaper === "custom") {
        mmW = Math.max(40, Math.min(600, Number(state.exportSettings.customMmW) || 150));
        mmH = Math.max(40, Math.min(600, Number(state.exportSettings.customMmH) || 200));
      }

      const orient = mmW > mmH ? "landscape" : "portrait";
      const doc = new jsPDF({ orientation: orient, unit: "mm", format: [mmW, mmH] });
      const margin = Math.min(8, mmW * 0.04);
      const availW = mmW - margin * 2;
      const availH = mmH - margin * 2;
      const aspect = fmt.w / fmt.h;
      let drawW = availW;
      let drawH = drawW / aspect;
      if (drawH > availH) {
        drawH = availH;
        drawW = drawH * aspect;
      }
      const offX = (mmW - drawW) / 2;
      const offY = (mmH - drawH) / 2;

      const cFront = await svgToCanvas(frontSvg, pxW, pxH, "#ffffff");
      doc.addImage(cFront.toDataURL("image/png"), "PNG", offX, offY, drawW, drawH, undefined, "FAST");

      if (fmt.twoSided) {
        const backSvg = renderPosterSvg(tpl, fmt, qrMatrix, { side: "back", isThumb: false, uidSuffix: "dlB" });
        const cBack = await svgToCanvas(backSvg, pxW, pxH, "#ffffff");
        doc.addPage([mmW, mmH], orient);
        doc.addImage(cBack.toDataURL("image/png"), "PNG", offX, offY, drawW, drawH, undefined, "FAST");
      }

      doc.save(`${base}.pdf`);
      toast(`Exported ${base}.pdf successfully!`);
    }
  }

  /* ---------- Event Wiring ---------- */
  function init() {
    // Populate Step 4 Format Selector
    const fmtSel = $("gwC4Format");
    Object.values(FORMATS).forEach((f) => {
      const o = document.createElement("option");
      o.value = f.id;
      o.textContent = f.label;
      fmtSel.appendChild(o);
    });

    // Populate Step 4 Headline Suggestion Chips
    const chipRow = $("gwHeadChips");
    HEADLINE_SUGGESTIONS.forEach((h) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gw-chip-btn";
      b.textContent = h;
      b.addEventListener("click", () => {
        pushUndo();
        state.design.headline = h;
        $("gwC4Headline").value = h;
        renderStep4Preview();
      });
      chipRow.appendChild(b);
    });

    // Top Progress Bar Step Navigation
    for (let s = 1; s <= 5; s++) {
      $(`gwStepNav${s}`)?.addEventListener("click", () => goToStep(s));
    }

    // STEP 1 Bindings
    const bindS1 = (id, key) => {
      $(id)?.addEventListener("input", (e) => {
        state.business[key] = e.target.value;
        if (key === "reviewUrl" && qrMatrix) buildQrMatrixFromState();
        validateStep1UI();
      });
    };
    bindS1("gwBizName", "name");
    bindS1("gwReviewUrl", "reviewUrl");
    bindS1("gwBizCat", "category");
    bindS1("gwAddress", "address");
    bindS1("gwPhone", "phone");
    bindS1("gwWebsite", "website");
    bindS1("gwTagline", "tagline");

    $("gwHelpToggleLink").addEventListener("click", () => {
      const box = $("gwHelpBox");
      box.hidden = !box.hidden;
    });

    // Logo upload (shared in Step 1 & Step 4)
    const handleLogoFile = (file) => {
      if (!file) return;
      if (!/\.(png|jpe?g|webp)$/i.test(file.name || "")) {
        toast("Upload a PNG, JPG, JPEG, or WebP logo.", "error");
        return;
      }
      const u = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const sc = Math.min(1, 360 / img.naturalWidth, 360 / img.naturalHeight);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * sc));
        c.height = Math.max(1, Math.round(img.naturalHeight * sc));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        state.business.logoDataUrl = c.toDataURL("image/png");
        state.qr.ecLevel = "H";
        URL.revokeObjectURL(u);
        $("gwLogoThumb").src = state.business.logoDataUrl;
        $("gwLogoThumb").hidden = false;
        $("gwRemoveLogoBtn").hidden = false;
        if (state.currentStep === 2) rebuildQrAndRenderStep2();
        if (state.currentStep === 4) renderStep4Preview();
        toast("Business logo uploaded (Error Correction set to High).");
      };
      img.onerror = () => { URL.revokeObjectURL(u); toast("Could not load image file.", "error"); };
      img.src = u;
    };

    $("gwLogoInput").addEventListener("change", (e) => { const f = e.target.files?.[0]; e.target.value = ""; handleLogoFile(f); });
    $("gwC4LogoInput").addEventListener("change", (e) => { const f = e.target.files?.[0]; e.target.value = ""; handleLogoFile(f); });
    $("gwRemoveLogoBtn").addEventListener("click", () => {
      state.business.logoDataUrl = null;
      $("gwLogoThumb").hidden = true;
      $("gwRemoveLogoBtn").hidden = true;
      toast("Logo removed.");
    });

    $("gwStep1NextBtn").addEventListener("click", () => goToStep(2));

    // STEP 2 Bindings
    $("gwStep2Ec").addEventListener("change", (e) => { state.qr.ecLevel = e.target.value; rebuildQrAndRenderStep2(); });
    $("gwStep2Size").addEventListener("change", (e) => { state.qr.sizePx = Number(e.target.value) || 1024; });
    document.querySelectorAll("[data-basic-col]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.basicCol;
        state.qr.basicColorPreset = mode;
        document.querySelectorAll("[data-basic-col]").forEach((b) => b.classList.toggle("active", b === btn));
        state.qr.fgColor = mode === "black" ? "#0b132b" : mode === "darkblue" ? "#003d7a" : state.business.brandColor || "#056cb8";
        state.qr.bgColor = "#ffffff";
        rebuildQrAndRenderStep2();
      });
    });
    $("gwStep2BrandPick").addEventListener("input", (e) => {
      state.business.brandColor = e.target.value;
      if (state.qr.basicColorPreset === "brand") {
        state.qr.fgColor = e.target.value;
        rebuildQrAndRenderStep2();
      }
    });
    $("gwStep2TestBtn").addEventListener("click", () => {
      if (qrMatrix?.url) window.open(qrMatrix.url, "_blank", "noopener,noreferrer");
    });
    $("gwStep2BackBtn").addEventListener("click", () => goToStep(1));
    $("gwStep2NextBtn").addEventListener("click", () => goToStep(3));

    // STEP 3 Bindings
    document.querySelectorAll(".gw-cat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.templateCategory = btn.dataset.cat;
        document.querySelectorAll(".gw-cat-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderStep3Gallery();
      });
    });
    $("gwTplSearch").addEventListener("input", (e) => {
      state.templateSearch = e.target.value;
      renderStep3Gallery();
    });
    $("gwStep3BackBtn").addEventListener("click", () => goToStep(2));
    $("gwStep3NextBtn").addEventListener("click", () => goToStep(4));

    // STEP 4 Customization Tabs & Controls
    document.querySelectorAll(".gw-cust-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        const key = tab.dataset.ctab;
        document.querySelectorAll(".gw-cust-tab").forEach((t) => t.classList.toggle("active", t === tab));
        document.querySelectorAll(".gw-cust-pane").forEach((p) => p.classList.toggle("active", p.dataset.cpane === key));
      });
    });

    const bindC4 = (id, target, key, isNum = false) => {
      const el = $(id);
      if (!el) return;
      const ev = el.type === "checkbox" || el.tagName === "SELECT" ? "change" : "input";
      el.addEventListener(ev, () => {
        if (ev === "change") pushUndo();
        target[key] = el.type === "checkbox" ? el.checked : isNum ? Number(el.value) : el.value;
        if (target === state.business && key === "name") $("gwBizName").value = el.value;
        renderStep4Preview();
      });
    };

    bindC4("gwC4BizName", state.business, "name");
    bindC4("gwC4Tagline", state.business, "tagline");
    bindC4("gwC4Address", state.business, "address");
    bindC4("gwC4Phone", state.business, "phone");
    bindC4("gwC4Website", state.business, "website");

    bindC4("gwC4Headline", state.design, "headline");
    bindC4("gwC4Subtitle", state.design, "subtitle");
    bindC4("gwC4Cta", state.design, "ctaText");
    bindC4("gwC4HeadOff", state.design, "headlineOffsetY", true);
    bindC4("gwC4CtaOff", state.design, "ctaOffsetY", true);

    bindC4("gwC4QrFg", state.qr, "fgColor");
    bindC4("gwC4QrBg", state.qr, "bgColor");
    bindC4("gwC4DotStyle", state.qr, "dotStyle");
    bindC4("gwC4FinderStyle", state.qr, "finderStyle");
    bindC4("gwC4QrScale", state.qr, "qrScale", true);
    bindC4("gwC4QrPos", state.qr, "qrPosition");
    bindC4("gwC4CenterLogo", state.qr, "centerLogo");
    bindC4("gwC4LogoSize", state.qr, "logoSizePct", true);
    bindC4("gwC4LogoWhite", state.qr, "logoWhiteBg");

    bindC4("gwC4Font", state.design, "fontFamily");
    bindC4("gwC4FontSize", state.design, "fontScale", true);
    bindC4("gwC4FontWeight", state.design, "fontWeight");
    bindC4("gwC4TextCol", state.design, "textColor");
    bindC4("gwC4Align", state.design, "textAlign");

    bindC4("gwC4BgCol", state.design, "bgColor");
    bindC4("gwC4AccentCol", state.design, "accentColor");
    bindC4("gwC4Radius", state.design, "cornerRadius", true);
    bindC4("gwC4Spacing", state.design, "spacing", true);
    bindC4("gwC4Border", state.design, "showBorder");
    bindC4("gwC4Decor", state.design, "showDecor");
    bindC4("gwC4ShowAddr", state.design, "showAddress");
    bindC4("gwC4ShowContact", state.design, "showContact");
    bindC4("gwC4ShowTag", state.design, "showTagline");

    fmtSel.addEventListener("change", (e) => {
      pushUndo();
      state.formatId = e.target.value;
      renderStep4Preview();
    });

    $("gwUndoBtn").addEventListener("click", () => {
      if (!undoStack.length) return;
      redoStack.push(JSON.stringify({ business: state.business, design: state.design, qr: state.qr, formatId: state.formatId }));
      const p = JSON.parse(undoStack.pop());
      Object.assign(state, { business: p.business, design: p.design, qr: p.qr, formatId: p.formatId });
      syncStep4Controls();
      renderStep4Preview();
    });
    $("gwRedoBtn").addEventListener("click", () => {
      if (!redoStack.length) return;
      undoStack.push(JSON.stringify({ business: state.business, design: state.design, qr: state.qr, formatId: state.formatId }));
      const p = JSON.parse(redoStack.pop());
      Object.assign(state, { business: p.business, design: p.design, qr: p.qr, formatId: p.formatId });
      syncStep4Controls();
      renderStep4Preview();
    });
    $("gwRestoreTplBtn").addEventListener("click", () => {
      if (!state.selectedTemplateId) return;
      pushUndo();
      selectTemplateInStep3(state.selectedTemplateId);
      syncStep4Controls();
      renderStep4Preview();
      toast("Restored default template design.");
    });

    $("gwStep4BackBtn").addEventListener("click", () => goToStep(3));
    $("gwStep4NextBtn").addEventListener("click", () => goToStep(5));

    // STEP 5 Preview & Downloads
    document.querySelectorAll("[data-prev-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.previewMode = btn.dataset.prevMode;
        document.querySelectorAll("[data-prev-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        renderStep5Preview();
      });
    });

    $("gwZoomInBtn").addEventListener("click", () => { state.previewZoom = Math.min(1.5, +(state.previewZoom + 0.15).toFixed(2)); renderStep5Preview(); });
    $("gwZoomOutBtn").addEventListener("click", () => { state.previewZoom = Math.max(0.5, +(state.previewZoom - 0.15).toFixed(2)); renderStep5Preview(); });
    $("gwZoomResetBtn").addEventListener("click", () => { state.previewZoom = 1.0; renderStep5Preview(); });
    $("gwStep5TestBtn").addEventListener("click", () => { if (qrMatrix?.url) window.open(qrMatrix.url, "_blank", "noopener,noreferrer"); });
    $("gwStep5EditBtn").addEventListener("click", () => goToStep(4));

    $("gwPrintPaper").addEventListener("change", (e) => {
      state.exportSettings.printPaper = e.target.value;
      $("gwCustomPaperRow").hidden = e.target.value !== "custom";
    });
    $("gwCustomMmW").addEventListener("input", (e) => { state.exportSettings.customMmW = Number(e.target.value) || 150; });
    $("gwCustomMmH").addEventListener("input", (e) => { state.exportSettings.customMmH = Number(e.target.value) || 200; });
    $("gwExportQual").addEventListener("change", (e) => { state.exportSettings.quality = e.target.value; });

    $("gwDlQrPng").addEventListener("click", () => downloadQrOnly("png"));
    $("gwDlQrSvg").addEventListener("click", () => downloadQrOnly("svg"));
    $("gwDlDesPng").addEventListener("click", () => downloadDesign("png"));
    $("gwDlDesJpg").addEventListener("click", () => downloadDesign("jpg"));
    $("gwDlDesPdf").addEventListener("click", () => downloadDesign("pdf"));
    $("gwDlDesSvg").addEventListener("click", () => downloadDesign("svg"));

    $("gwStep5BackBtn").addEventListener("click", () => goToStep(4));
    $("gwMainDlQrBtn").addEventListener("click", () => downloadQrOnly("png"));
    $("gwMainDlDesBtn").addEventListener("click", () => downloadDesign("pdf"));
    $("gwStartNewBtn").addEventListener("click", () => {
      revokeAllUrls();
      state = createFreshState();
      qrMatrix = null;
      undoStack = [];
      redoStack = [];
      ["gwBizName", "gwReviewUrl", "gwBizCat", "gwAddress", "gwPhone", "gwWebsite", "gwTagline"].forEach((id) => { if ($(id)) $(id).value = ""; });
      $("gwLogoThumb").hidden = true;
      $("gwRemoveLogoBtn").hidden = true;
      validateStep1UI();
      goToStep(1);
      toast("Started a new Google Business Profile QR Code.");
    });

    validateStep1UI();
    updateProgressBar();
  }

  init();
})();

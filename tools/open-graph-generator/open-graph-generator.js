(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const SAMPLES = {
    business: {
      title: "",
      description: "",
      url: "",
      siteName: "",
      type: "website",
      locale: "en_US",
      canonical: "",
      imageUrl: "",
      imageAlt: "",
      imageWidth: "1200",
      imageHeight: "630",
      imageType: "image/png",
      twitterCard: "summary_large_image",
      twitterSite: "",
      twitterCreator: "",
      useOgForTwitter: true,
      twTitle: "",
      twDesc: "",
      twImage: "",
      twImageAlt: "",
      fbAppId: "",
      articlePublished: "",
      articleModified: "",
      articleAuthor: "",
      articleSection: "",
      articleTags: "",
      productPrice: "",
      productCurrency: "INR",
      productAvailability: "in stock",
    },
    article: {
      title: "How Browser-First Privacy Protects Modern HR & Legal Teams",
      description: "Learn why zero-upload browser tools eliminate third-party document retention risks for contracts, payslips, and employee records.",
      url: "https://example.com/blog/browser-first-privacy-guide",
      siteName: "Acme Engineering Blog",
      type: "article",
      locale: "en_US",
      canonical: "https://example.com/blog/browser-first-privacy-guide",
      imageUrl: "https://example.com/images/privacy-guide-og.jpg",
      imageAlt: "Illustration of local browser-first document privacy",
      imageWidth: "1200",
      imageHeight: "630",
      imageType: "image/jpeg",
      twitterCard: "summary_large_image",
      twitterSite: "@acmedev",
      twitterCreator: "@meeranair",
      useOgForTwitter: true,
      twTitle: "",
      twDesc: "",
      twImage: "",
      twImageAlt: "",
      fbAppId: "",
      articlePublished: "2026-11-20T09:00:00+05:30",
      articleModified: "2026-11-29T14:30:00+05:30",
      articleAuthor: "Meera Nair",
      articleSection: "Security & Privacy",
      articleTags: "privacy, web-security, hr-tech",
      productPrice: "",
      productCurrency: "INR",
      productAvailability: "in stock",
    },
    product: {
      title: "Pro Mechanical Wireless Keyboard – Tactile Low-Profile",
      description: "Ultra-slim anodized aluminum wireless mechanical keyboard with hot-swappable switches, USB-C fast charging, and multi-device Bluetooth.",
      url: "https://store.example.com/products/pro-mechanical-keyboard",
      siteName: "CraftDesk Store",
      type: "product",
      locale: "en_IN",
      canonical: "https://store.example.com/products/pro-mechanical-keyboard",
      imageUrl: "https://store.example.com/media/keyboard-og-1200x630.webp",
      imageAlt: "Pro Mechanical Wireless Keyboard top view",
      imageWidth: "1200",
      imageHeight: "630",
      imageType: "image/webp",
      twitterCard: "summary_large_image",
      twitterSite: "@craftdesk",
      twitterCreator: "",
      useOgForTwitter: true,
      twTitle: "",
      twDesc: "",
      twImage: "",
      twImageAlt: "",
      fbAppId: "",
      articlePublished: "",
      articleModified: "",
      articleAuthor: "",
      articleSection: "",
      articleTags: "",
      productPrice: "4999.00",
      productCurrency: "INR",
      productAvailability: "in stock",
    },
    saas: {
      title: "Ship Signed Contracts & Invoices in Seconds | CloudFlow",
      description: "Automate agreements, team quotes, and client onboarding with a lightweight workspace built for high-velocity startups.",
      url: "https://cloudflow.example.com/",
      siteName: "CloudFlow",
      type: "website",
      locale: "en_US",
      canonical: "https://cloudflow.example.com/",
      imageUrl: "https://cloudflow.example.com/og-cover.png",
      imageAlt: "CloudFlow SaaS workspace dashboard",
      imageWidth: "1200",
      imageHeight: "630",
      imageType: "image/png",
      twitterCard: "summary_large_image",
      twitterSite: "@cloudflowhq",
      twitterCreator: "@cloudflowhq",
      useOgForTwitter: false,
      twTitle: "Ship Signed Contracts & Invoices in Seconds",
      twDesc: "Lightweight agreement & billing workspace for high-velocity startups.",
      twImage: "https://cloudflow.example.com/og-cover.png",
      twImageAlt: "CloudFlow dashboard preview",
      fbAppId: "",
      articlePublished: "",
      articleModified: "",
      articleAuthor: "",
      articleSection: "",
      articleTags: "",
      productPrice: "",
      productCurrency: "USD",
      productAvailability: "in stock",
    },
  };

  let state = {
    ...SAMPLES.business,
    uploadedBlobUrl: null,
    uploadedFileName: "",
    uploadedFileSize: 0,
    detectedWidth: 0,
    detectedHeight: 0,
    imageLoadError: false,
    importedSourceNote: "",
    previewPlatform: "facebook", // facebook | linkedin | whatsapp | twitter | generic
    previewDevice: "desktop",    // desktop | mobile
    outputScope: "both",         // both | og | twitter | complete
    codeMode: "formatted",       // formatted | editable
    userModified: false,
  };

  let lastGeneratedHtml = "";

  function revokeUploadedUrl() {
    if (state.uploadedBlobUrl) {
      URL.revokeObjectURL(state.uploadedBlobUrl);
      state.uploadedBlobUrl = null;
    }
  }

  window.addEventListener("beforeunload", revokeUploadedUrl);

  /* ---------- Toast & Confirm ---------- */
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

  function confirmAction(title, msg) {
    const dlg = $("ogConfirmDialog");
    if (!dlg) return Promise.resolve(window.confirm(msg));
    $("ogConfirmTitle").textContent = title;
    $("ogConfirmMsg").textContent = msg;
    return new Promise((resolve) => {
      const ok = $("ogConfirmOk");
      const cancel = $("ogConfirmCancel");
      const top = $("ogConfirmCloseTop");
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

  /* ---------- Safe Escaping & URL Validation ---------- */
  function escAttr(str) {
    return String(str ?? "")
      .replace(/[\r\n]+/g, " ")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .trim();
  }

  function validateHttpUrl(raw) {
    const val = String(raw ?? "").trim();
    if (!val) return { valid: false, empty: true, url: null };
    if (/^(blob:|file:|data:)/i.test(val)) {
      return { valid: false, empty: false, url: null, reason: "Local or blob URLs cannot be crawled by social platforms. Use a public https:// URL." };
    }
    try {
      const u = new URL(val);
      if (u.protocol !== "https:" && u.protocol !== "http:") {
        return { valid: false, empty: false, url: null, reason: "URL must start with https:// or http://" };
      }
      if (!u.hostname || !u.hostname.includes(".")) {
        return { valid: false, empty: false, url: null, reason: "Enter a full public domain (e.g. https://example.com)" };
      }
      return { valid: true, empty: false, url: u };
    } catch (_) {
      return { valid: false, empty: false, url: null, reason: "Invalid URL format" };
    }
  }

  function extractDomain(rawUrl) {
    const chk = validateHttpUrl(rawUrl);
    if (chk.valid) return chk.url.hostname.replace(/^www\./, "");
    return "example.com";
  }

  function formatBytes(b) {
    if (!b) return "—";
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  /* ---------- Build HTML Meta Tag Blocks ---------- */
  function metaProp(prop, val) {
    const clean = escAttr(val);
    return clean ? `<meta property="${prop}" content="${clean}">` : "";
  }

  function metaName(name, val) {
    const clean = escAttr(val);
    return clean ? `<meta name="${name}" content="${clean}">` : "";
  }

  function buildOpenGraphBlock() {
    const lines = [];
    const urlCheck = validateHttpUrl(state.url);
    const imgCheck = validateHttpUrl(state.imageUrl);

    const push = (tag) => { if (tag) lines.push(tag); };

    push(metaProp("og:title", state.title));
    push(metaProp("og:description", state.description));
    push(metaProp("og:type", state.type));
    if (urlCheck.valid) push(metaProp("og:url", urlCheck.url.href));
    push(metaProp("og:site_name", state.siteName));
    push(metaProp("og:locale", state.locale));

    // Only emit public HTTP(S) image URL — NEVER blob: or local file URLs
    if (imgCheck.valid) {
      push(metaProp("og:image", imgCheck.url.href));
      push(metaProp("og:image:alt", state.imageAlt));
      const w = parseInt(state.imageWidth, 10);
      const h = parseInt(state.imageHeight, 10);
      if (w > 0) push(metaProp("og:image:width", String(w)));
      if (h > 0) push(metaProp("og:image:height", String(h)));
      if (state.imageType) push(metaProp("og:image:type", state.imageType));
    }

    if (state.fbAppId.trim()) {
      push(metaProp("fb:app_id", state.fbAppId));
    }

    // Article-specific tags ONLY when content type === 'article'
    if (state.type === "article") {
      push(metaProp("article:published_time", state.articlePublished));
      push(metaProp("article:modified_time", state.articleModified));
      push(metaProp("article:author", state.articleAuthor));
      push(metaProp("article:section", state.articleSection));
      String(state.articleTags || "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((tag) => push(metaProp("article:tag", tag)));
    }

    // Product-specific tags ONLY when content type === 'product'
    if (state.type === "product") {
      if (state.productPrice.trim()) {
        push(metaProp("product:price:amount", state.productPrice));
        if (state.productCurrency) push(metaProp("product:price:currency", state.productCurrency));
      }
      if (state.productAvailability && state.productPrice.trim()) {
        push(metaProp("product:availability", state.productAvailability));
      }
    }

    return lines;
  }

  function buildTwitterBlock() {
    const lines = [];
    const push = (tag) => { if (tag) lines.push(tag); };

    const effTitle = state.useOgForTwitter ? state.title : state.twTitle;
    const effDesc = state.useOgForTwitter ? state.description : state.twDesc;
    const effImgRaw = state.useOgForTwitter ? state.imageUrl : state.twImage;
    const effAlt = state.useOgForTwitter ? state.imageAlt : state.twImageAlt;
    const effImgCheck = validateHttpUrl(effImgRaw);

    push(metaName("twitter:card", state.twitterCard || "summary_large_image"));
    push(metaName("twitter:title", effTitle));
    push(metaName("twitter:description", effDesc));
    if (effImgCheck.valid) {
      push(metaName("twitter:image", effImgCheck.url.href));
      push(metaName("twitter:image:alt", effAlt));
    }
    push(metaName("twitter:site", state.twitterSite));
    push(metaName("twitter:creator", state.twitterCreator));

    return lines;
  }

  function generateCodeForScope(scope) {
    const ogLines = buildOpenGraphBlock();
    const twLines = buildTwitterBlock();
    const out = [];

    if (scope === "og") {
      out.push("<!-- Open Graph / Facebook / LinkedIn / WhatsApp -->", ...ogLines);
    } else if (scope === "twitter") {
      out.push("<!-- Twitter / X Card Metadata -->", ...twLines);
    } else if (scope === "both") {
      out.push("<!-- Open Graph Metadata -->", ...ogLines, "", "<!-- Twitter / X Card Metadata -->", ...twLines);
    } else {
      // Complete Social Metadata Block
      out.push("<!-- Complete Social Metadata (Generated by Open Sign) -->");
      const canCheck = validateHttpUrl(state.canonical || state.url);
      if (canCheck.valid) {
        out.push(`<link rel="canonical" href="${escAttr(canCheck.url.href)}">`);
      }
      if (state.title.trim()) {
        out.push(`<title>${escAttr(state.title)}</title>`);
      }
      if (state.description.trim()) {
        out.push(metaName("description", state.description));
      }
      out.push("", "<!-- Open Graph / Facebook / LinkedIn / WhatsApp -->", ...ogLines, "", "<!-- Twitter / X Card Metadata -->", ...twLines);
    }

    return out.join("\n");
  }

  /* ---------- Real-Time SEO & Metadata Validator ---------- */
  function validateMetadata() {
    const issues = [];
    const add = (severity, title, detail) => issues.push({ severity, title, detail });

    // Required / Technical Errors
    if (!state.title.trim()) {
      add("error", "Missing Page Title", "Add a clear og:title so social cards display a headline.");
    } else if (state.title.trim().length > 70) {
      add("warning", "Editorial Guideline: Title Length", `Your title is ${state.title.trim().length} characters (editorial guideline: ~50–60 chars). Some platforms may truncate longer titles.`);
    }

    if (!state.description.trim()) {
      add("error", "Missing Page Description", "Add an og:description summarizing the page for social sharing cards.");
    } else if (state.description.trim().length > 200) {
      add("warning", "Editorial Guideline: Description Length", `Your description is ${state.description.trim().length} characters (editorial guideline: ~150–200 chars).`);
    }

    if (!state.type.trim()) {
      add("error", "Missing og:type", "Select a content type such as website, article, or product.");
    }

    const urlChk = validateHttpUrl(state.url);
    if (urlChk.empty) {
      add("error", "Missing Page URL (og:url)", "Enter the full public https:// URL of the page.");
    } else if (!urlChk.valid) {
      add("error", "Invalid Page URL", urlChk.reason);
    }

    if (state.canonical.trim()) {
      const canChk = validateHttpUrl(state.canonical);
      if (!canChk.valid) add("error", "Invalid Canonical URL", canChk.reason);
    }

    // Image Validation
    const imgChk = validateHttpUrl(state.imageUrl);
    if (imgChk.empty) {
      if (state.uploadedBlobUrl) {
        add("warning", "Local Image Is Preview-Only", "You uploaded a local image for preview. Host it publicly and paste its https:// URL into Image URL so og:image is included in the generated HTML.");
      } else {
        add("warning", "Missing Open Graph Image", "Adding a 1200 × 630 public og:image URL significantly improves social sharing engagement.");
      }
    } else if (!imgChk.valid) {
      add("error", "Invalid Open Graph Image URL", imgChk.reason);
    }

    if ((imgChk.valid || state.uploadedBlobUrl) && !state.imageAlt.trim()) {
      add("warning", "Missing Image Alt Text", "Add og:image:alt to describe the image for accessibility and screen readers.");
    }

    const w = state.detectedWidth || parseInt(state.imageWidth, 10) || 0;
    const h = state.detectedHeight || parseInt(state.imageHeight, 10) || 0;
    if (w > 0 && h > 0) {
      if (w < 600 || h < 315) {
        add("warning", "Image Dimensions Below Minimum", `Current image is ${w} × ${h}px. Social platforms recommend at least 1200 × 630px (minimum 600 × 315px for large cards).`);
      } else if (w < 1200 || h < 630) {
        add("warning", "Image Below Recommended 1200 × 630px", `Image is ${w} × ${h}px. For crisp high-DPI cards across Facebook, LinkedIn, and X, 1200 × 630px is recommended.`);
      }
      const ratio = w / h;
      if (Math.abs(ratio - 1.91) > 0.25) {
        add("warning", "Aspect Ratio Differs From 1.91:1", `Detected aspect ratio is ${ratio.toFixed(2)}:1. Cards may crop the top/bottom or sides compared to the 1.91:1 recommendation.`);
      }
    }

    // Twitter/X Validation
    const handleRe = /^@[A-Za-z0-9_]{1,15}$/;
    if (state.twitterSite.trim() && !handleRe.test(state.twitterSite.trim())) {
      add("error", "Invalid Twitter/X Site Username", 'Use "@username" format (1–15 letters, numbers, or underscores).');
    }
    if (state.twitterCreator.trim() && !handleRe.test(state.twitterCreator.trim())) {
      add("error", "Invalid Twitter/X Creator Username", 'Use "@username" format (1–15 letters, numbers, or underscores).');
    }

    if (!state.useOgForTwitter) {
      if (!state.twTitle.trim() || !state.twDesc.trim()) {
        add("warning", "Empty Custom Twitter/X Fields", "Some custom Twitter/X title or description fields are empty. Fill them in or enable 'Use Open Graph defaults'.");
      }
      if (state.twImage.trim()) {
        const twImgChk = validateHttpUrl(state.twImage);
        if (!twImgChk.valid) add("error", "Invalid Twitter/X Image URL", twImgChk.reason);
      }
      if (state.twTitle.trim() && state.title.trim() && state.twTitle.trim() !== state.title.trim()) {
        add("warning", "Different Open Graph & Twitter Titles", "Twitter/X title differs from og:title. Confirm this variation is intentional.");
      }
    }

    // Check duplicate tags if user edited raw code
    if (state.codeMode === "editable") {
      const raw = $("ogRawEditor").value;
      const seen = new Set();
      const dupes = new Set();
      const re = /<meta\s+(?:property|name)="([^"]+)"/gi;
      let m;
      while ((m = re.exec(raw)) !== null) {
        const k = m[1].toLowerCase();
        if (k === "article:tag") continue;
        if (seen.has(k)) dupes.add(k);
        seen.add(k);
      }
      if (dupes.size) {
        add("warning", "Duplicate Meta Tags in Code", `Duplicate tags detected: ${Array.from(dupes).join(", ")}.`);
      }
    }

    const hasErr = issues.some((i) => i.severity === "error");
    const hasWarn = issues.some((i) => i.severity === "warning");
    return { status: hasErr ? "error" : hasWarn ? "warning" : "valid", issues };
  }

  /* ---------- Safe DOM-Based Live Social Previews (Zero Raw HTML Injection) ---------- */
  function getPreviewImageSrc() {
    if (state.uploadedBlobUrl) return state.uploadedBlobUrl;
    const effImg = state.previewPlatform === "twitter" && !state.useOgForTwitter ? state.twImage : state.imageUrl;
    const chk = validateHttpUrl(effImg);
    return chk.valid ? chk.url.href : "";
  }

  function makeImageNode(src, alt) {
    const box = document.createElement("div");
    box.className = "og-card-img-box";
    if (!src) {
      box.textContent = "1200 × 630 Social Preview Image";
      return box;
    }
    const img = document.createElement("img");
    img.src = src;
    img.alt = alt || "Social preview";
    img.onerror = () => {
      box.textContent = "Preview image unavailable (check public URL)";
    };
    box.appendChild(img);
    return box;
  }

  function renderSocialPreview() {
    const wrap = $("ogPreviewWrap");
    if (!wrap) return;
    wrap.className = `og-preview-wrap${state.previewDevice === "mobile" ? " is-mobile" : ""}`;
    wrap.innerHTML = "";

    const isTw = state.previewPlatform === "twitter";
    const title = (isTw && !state.useOgForTwitter ? state.twTitle : state.title).trim() || "Your Page Title Appears Here";
    const desc = (isTw && !state.useOgForTwitter ? state.twDesc : state.description).trim() || "Your page description summary appears here when shared on social media.";
    const domain = extractDomain(state.url);
    const imgSrc = getPreviewImageSrc();
    const alt = isTw && !state.useOgForTwitter ? state.twImageAlt : state.imageAlt;

    if (state.previewPlatform === "facebook") {
      const card = document.createElement("div");
      card.className = "og-card-fb";
      card.appendChild(makeImageNode(imgSrc, alt));
      const body = document.createElement("div");
      body.className = "og-card-fb-body";
      const dEl = document.createElement("div"); dEl.className = "og-fb-domain"; dEl.textContent = domain.toUpperCase();
      const tEl = document.createElement("div"); tEl.className = "og-fb-title"; tEl.textContent = title;
      const pEl = document.createElement("div"); pEl.className = "og-fb-desc"; pEl.textContent = desc;
      body.append(dEl, tEl, pEl);
      card.appendChild(body);
      wrap.appendChild(card);
    } else if (state.previewPlatform === "linkedin") {
      const card = document.createElement("div");
      card.className = "og-card-li";
      card.appendChild(makeImageNode(imgSrc, alt));
      const body = document.createElement("div");
      body.className = "og-card-li-body";
      const tEl = document.createElement("div"); tEl.className = "og-li-title"; tEl.textContent = title;
      const dEl = document.createElement("div"); dEl.className = "og-li-domain"; dEl.textContent = domain;
      body.append(tEl, dEl);
      card.appendChild(body);
      wrap.appendChild(card);
    } else if (state.previewPlatform === "whatsapp") {
      const outer = document.createElement("div");
      outer.className = "og-card-wa-wrap";
      const bubble = document.createElement("div");
      bubble.className = "og-card-wa";
      const inner = document.createElement("div");
      inner.className = "og-card-wa-inner";
      inner.appendChild(makeImageNode(imgSrc, alt));
      const body = document.createElement("div");
      body.className = "og-card-wa-body";
      const tEl = document.createElement("div"); tEl.className = "og-wa-title"; tEl.textContent = title;
      const pEl = document.createElement("div"); pEl.className = "og-wa-desc"; pEl.textContent = desc;
      const uEl = document.createElement("div"); uEl.className = "og-wa-url"; uEl.textContent = domain;
      body.append(tEl, pEl, uEl);
      inner.appendChild(body);
      bubble.appendChild(inner);
      outer.appendChild(bubble);
      wrap.appendChild(outer);
    } else if (state.previewPlatform === "twitter") {
      const isSummary = state.twitterCard === "summary";
      const card = document.createElement("div");
      card.className = `og-card-tw${isSummary ? " is-summary" : ""}`;
      card.appendChild(makeImageNode(imgSrc, alt));
      const body = document.createElement("div");
      body.className = "og-card-tw-body";
      const dEl = document.createElement("div"); dEl.className = "og-fb-domain"; dEl.style.textTransform = "none"; dEl.textContent = domain;
      const tEl = document.createElement("div"); tEl.className = "og-fb-title"; tEl.style.fontSize = "14.5px"; tEl.textContent = title;
      const pEl = document.createElement("div"); pEl.className = "og-fb-desc"; pEl.textContent = desc;
      body.append(dEl, tEl, pEl);
      card.appendChild(body);
      wrap.appendChild(card);
    } else {
      const card = document.createElement("div");
      card.className = "og-card-gen";
      card.appendChild(makeImageNode(imgSrc, alt));
      const body = document.createElement("div");
      body.className = "og-card-fb-body";
      body.style.background = "#ffffff";
      const dEl = document.createElement("div"); dEl.className = "og-fb-domain"; dEl.textContent = `${state.siteName || domain} · ${domain}`;
      const tEl = document.createElement("div"); tEl.className = "og-fb-title"; tEl.textContent = title;
      const pEl = document.createElement("div"); pEl.className = "og-fb-desc"; pEl.textContent = desc;
      body.append(dEl, tEl, pEl);
      card.appendChild(body);
      wrap.appendChild(card);
    }
  }

  /* ---------- Image Guidance Box Renderer ---------- */
  function renderImageGuideBox() {
    const frame = $("ogImgFrame");
    const specs = $("ogImgSpecs");
    const src = state.uploadedBlobUrl || (validateHttpUrl(state.imageUrl).valid ? validateHttpUrl(state.imageUrl).url.href : "");

    frame.innerHTML = "";
    if (!src) {
      frame.innerHTML = `<div class="og-img-placeholder"><strong>Recommended: 1200 × 630 px (1.91:1)</strong>Upload a local preview image or enter a public https:// image URL above.</div>`;
    } else {
      const img = document.createElement("img");
      img.src = src;
      img.alt = state.imageAlt || "OG image preview";
      img.onload = () => {
        state.detectedWidth = img.naturalWidth;
        state.detectedHeight = img.naturalHeight;
        state.imageLoadError = false;
        updateImageSpecLine();
      };
      img.onerror = () => {
        state.imageLoadError = true;
        frame.innerHTML = `<div class="og-img-placeholder"><strong>Image could not be loaded</strong>Ensure the external URL is public and allows browser image loading.</div>`;
      };
      frame.appendChild(img);
    }

    $("ogRemoveUploadBtn").hidden = !state.uploadedBlobUrl;
    updateImageSpecLine();
  }

  function updateImageSpecLine() {
    const specs = $("ogImgSpecs");
    const w = state.detectedWidth || parseInt(state.imageWidth, 10) || 0;
    const h = state.detectedHeight || parseInt(state.imageHeight, 10) || 0;
    const ratio = w > 0 && h > 0 ? `${(w / h).toFixed(2)}:1` : "—";
    specs.innerHTML = `
      <span>Actual: <strong>${w && h ? `${w} × ${h} px` : "Not detected"}</strong></span>
      <span>Recommended: <strong>1200 × 630 px (1.91:1)</strong></span>
      <span>Aspect Ratio: <strong>${ratio}</strong></span>
      ${state.uploadedFileSize ? `<span>File Size: <strong>${formatBytes(state.uploadedFileSize)}</strong></span>` : ""}
    `;
  }

  /* ---------- Syntax-Highlighted HTML Code Renderer ---------- */
  function renderSyntaxHighlightedHtml(codeText) {
    const wrap = $("ogCodeScroll");
    if (!wrap) return;
    const lines = codeText.split("\n");
    wrap.innerHTML = "";

    lines.forEach((line, idx) => {
      const row = document.createElement("div");
      row.className = "og-code-line";

      const ln = document.createElement("span");
      ln.className = "og-ln";
      ln.textContent = String(idx + 1);

      const lc = document.createElement("span");
      lc.className = "og-lc";

      const trimmed = line.trim();
      if (!trimmed) {
        lc.textContent = " ";
      } else if (trimmed.startsWith("<!--")) {
        const sp = document.createElement("span");
        sp.className = "ht-cmt";
        sp.textContent = line;
        lc.appendChild(sp);
      } else {
        // Safely highlight tags/attributes/values via textContent nodes
        const escaped = escAttr(line);
        lc.innerHTML = escaped
          .replace(/(&lt;\/?[a-z0-9]+)/gi, '<span class="ht-tag">$1</span>')
          .replace(/(&gt;)/g, '<span class="ht-tag">$1</span>')
          .replace(/\b(property|name|content|rel|href)=/g, '<span class="ht-attr">$1</span>=')
          .replace(/(&quot;[^&]*(?:&(?!quot;)[^&]*)*&quot;)/g, '<span class="ht-val">$1</span>');
      }

      row.append(ln, lc);
      wrap.appendChild(row);
    });
  }

  /* ---------- Paste Existing <head> HTML Metadata Importer ---------- */
  function importMetadataFromPastedHtml(htmlStr) {
    const doc = new DOMParser().parseFromString(String(htmlStr || ""), "text/html");
    const metas = Array.from(doc.querySelectorAll("meta"));
    let count = 0;

    const getMeta = (attr, key) => {
      const el = metas.find((m) => (m.getAttribute(attr) || "").toLowerCase() === key);
      return el ? (el.getAttribute("content") || "").trim() : "";
    };

    const setIf = (field, val) => {
      if (val) {
        state[field] = val;
        count++;
      }
    };

    setIf("title", getMeta("property", "og:title") || doc.querySelector("title")?.textContent?.trim() || "");
    setIf("description", getMeta("property", "og:description") || getMeta("name", "description") || "");
    setIf("url", getMeta("property", "og:url"));
    setIf("siteName", getMeta("property", "og:site_name"));
    setIf("type", getMeta("property", "og:type"));
    setIf("locale", getMeta("property", "og:locale"));
    setIf("imageUrl", getMeta("property", "og:image"));
    setIf("imageAlt", getMeta("property", "og:image:alt"));
    setIf("imageWidth", getMeta("property", "og:image:width"));
    setIf("imageHeight", getMeta("property", "og:image:height"));
    setIf("imageType", getMeta("property", "og:image:type"));

    const can = doc.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() || "";
    setIf("canonical", can);

    const twCard = getMeta("name", "twitter:card");
    if (twCard === "summary" || twCard === "summary_large_image") setIf("twitterCard", twCard);
    setIf("twitterSite", getMeta("name", "twitter:site"));
    setIf("twitterCreator", getMeta("name", "twitter:creator"));

    const twT = getMeta("name", "twitter:title");
    const twD = getMeta("name", "twitter:description");
    const twI = getMeta("name", "twitter:image");
    if ((twT && twT !== state.title) || (twD && twD !== state.description) || (twI && twI !== state.imageUrl)) {
      state.useOgForTwitter = false;
      state.twTitle = twT;
      state.twDesc = twD;
      state.twImage = twI;
      state.twImageAlt = getMeta("name", "twitter:image:alt");
    }

    if (count === 0) {
      toast("No Open Graph or Twitter meta tags found in the pasted HTML.", "error");
      return;
    }

    state.importedSourceNote = `Imported ${count} metadata field(s) from pasted HTML. Review and edit any field below.`;
    syncAllInputs();
    renderAll();
    toast(`Imported ${count} metadata field(s).`);
  }

  /* ---------- Master Refresh ---------- */
  function updateCharCounters() {
    const tLen = state.title.trim().length;
    const dLen = state.description.trim().length;

    const tEl = $("ogTitleCount");
    tEl.textContent = `${tLen} chars (guideline: 50–60)`;
    tEl.className = `og-char-count ${tLen >= 30 && tLen <= 65 ? "is-good" : tLen > 65 ? "is-warn" : ""}`;

    const dEl = $("ogDescCount");
    dEl.textContent = `${dLen} chars (guideline: 150–200)`;
    dEl.className = `og-char-count ${dLen >= 80 && dLen <= 200 ? "is-good" : dLen > 200 ? "is-warn" : ""}`;
  }

  function renderAll() {
    updateCharCounters();

    // Conditional advanced fields visibility
    $("ogArticleFields").hidden = state.type !== "article";
    $("ogProductFields").hidden = state.type !== "product";
    $("ogCustomTwFields").hidden = state.useOgForTwitter;

    const impNote = $("ogImportedBanner");
    if (state.importedSourceNote) {
      impNote.textContent = state.importedSourceNote;
      impNote.hidden = false;
    } else {
      impNote.hidden = true;
    }

    // Generate HTML
    if (state.codeMode === "formatted") {
      lastGeneratedHtml = generateCodeForScope(state.outputScope);
      $("ogRawEditor").value = lastGeneratedHtml;
    } else {
      lastGeneratedHtml = $("ogRawEditor").value;
    }
    renderSyntaxHighlightedHtml(lastGeneratedHtml);

    // Previews
    renderSocialPreview();

    // Validation
    const val = validateMetadata();
    const badge = $("ogValBadge");
    badge.dataset.state = val.status;
    badge.textContent =
      val.status === "valid"
        ? "Valid"
        : val.status === "warning"
          ? `Warning (${val.issues.length})`
          : `Error (${val.issues.filter((i) => i.severity === "error").length})`;

    const list = $("ogValList");
    list.innerHTML = "";
    if (!val.issues.length) {
      const li = document.createElement("li");
      li.className = "og-val-item is-valid";
      li.innerHTML = `<strong>All Open Graph &amp; Twitter/X checks passed</strong>Your social metadata is properly formatted and ready for your &lt;head&gt; tag.`;
      list.appendChild(li);
    } else {
      val.issues.forEach((iss) => {
        const li = document.createElement("li");
        li.className = `og-val-item is-${iss.severity}`;
        const strong = document.createElement("strong");
        strong.textContent = iss.title;
        const div = document.createElement("div");
        div.textContent = iss.detail;
        li.append(strong, div);
        list.appendChild(li);
      });
    }
  }

  function syncAllInputs() {
    $("ogTitle").value = state.title;
    $("ogDesc").value = state.description;
    $("ogUrl").value = state.url;
    $("ogSiteName").value = state.siteName;
    $("ogType").value = state.type;
    $("ogLocale").value = state.locale;
    $("ogCanonical").value = state.canonical;

    $("ogImageUrl").value = state.imageUrl;
    $("ogImageAlt").value = state.imageAlt;
    $("ogImageW").value = state.imageWidth;
    $("ogImageH").value = state.imageHeight;
    $("ogImageType").value = state.imageType;

    $("ogTwCard").value = state.twitterCard;
    $("ogTwSite").value = state.twitterSite;
    $("ogTwCreator").value = state.twitterCreator;
    $("ogUseOgTw").checked = state.useOgForTwitter;
    $("ogTwTitle").value = state.twTitle;
    $("ogTwDesc").value = state.twDesc;
    $("ogTwImage").value = state.twImage;
    $("ogTwImageAlt").value = state.twImageAlt;

    $("ogFbAppId").value = state.fbAppId;
    $("ogArtPub").value = state.articlePublished;
    $("ogArtMod").value = state.articleModified;
    $("ogArtAuthor").value = state.articleAuthor;
    $("ogArtSec").value = state.articleSection;
    $("ogArtTags").value = state.articleTags;
    $("ogProdPrice").value = state.productPrice;
    $("ogProdCur").value = state.productCurrency;
    $("ogProdAvail").value = state.productAvailability;

    renderImageGuideBox();
  }

  /* ---------- Copy & Download ---------- */
  async function copyText(txt, label) {
    if (!txt.trim()) {
      toast("Nothing to copy yet.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(txt);
      toast(`${label} copied to clipboard.`);
    } catch (_) {
      toast("Unable to access clipboard. Switch to Editable mode to copy manually.", "error");
    }
  }

  function downloadHtmlFile() {
    const htmlDoc = `<!-- Generated locally with Open Sign Open Graph Generator -->\n${lastGeneratedHtml}\n`;
    const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "opensign-social-metadata.html";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast("Downloaded opensign-social-metadata.html");
  }

  /* ---------- Event Wiring ---------- */
  function init() {
    const bind = (id, key, refreshImg = false) => {
      const el = $(id);
      if (!el) return;
      const ev = el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input";
      el.addEventListener(ev, () => {
        state[key] = el.type === "checkbox" ? el.checked : el.value;
        state.userModified = true;
        if (refreshImg) {
          state.detectedWidth = 0;
          state.detectedHeight = 0;
          renderImageGuideBox();
        }
        renderAll();
      });
    };

    bind("ogTitle", "title");
    bind("ogDesc", "description");
    bind("ogUrl", "url");
    bind("ogSiteName", "siteName");
    bind("ogType", "type");
    bind("ogLocale", "locale");
    bind("ogCanonical", "canonical");

    bind("ogImageUrl", "imageUrl", true);
    bind("ogImageAlt", "imageAlt");
    bind("ogImageW", "imageWidth");
    bind("ogImageH", "imageHeight");
    bind("ogImageType", "imageType");

    bind("ogTwCard", "twitterCard");
    bind("ogTwSite", "twitterSite");
    bind("ogTwCreator", "twitterCreator");
    bind("ogUseOgTw", "useOgForTwitter");
    bind("ogTwTitle", "twTitle");
    bind("ogTwDesc", "twDesc");
    bind("ogTwImage", "twImage");
    bind("ogTwImageAlt", "twImageAlt");

    bind("ogFbAppId", "fbAppId");
    bind("ogArtPub", "articlePublished");
    bind("ogArtMod", "articleModified");
    bind("ogArtAuthor", "articleAuthor");
    bind("ogArtSec", "articleSection");
    bind("ogArtTags", "articleTags");
    bind("ogProdPrice", "productPrice");
    bind("ogProdCur", "productCurrency");
    bind("ogProdAvail", "productAvailability");

    // Local Image Upload (Preview-Only)
    $("ogImageUpload").addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (!f) return;
      if (!/\.(png|jpe?g|webp)$/i.test(f.name || "")) {
        toast("Upload PNG, JPG, JPEG, or WebP.", "error");
        return;
      }
      revokeUploadedUrl();
      state.uploadedBlobUrl = URL.createObjectURL(f);
      state.uploadedFileName = f.name;
      state.uploadedFileSize = f.size;

      // Auto-populate MIME type & dimensions for preview convenience
      const ext = f.name.split(".").pop().toLowerCase();
      state.imageType = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
      $("ogImageType").value = state.imageType;

      const probe = new Image();
      probe.onload = () => {
        state.detectedWidth = probe.naturalWidth;
        state.detectedHeight = probe.naturalHeight;
        state.imageWidth = String(probe.naturalWidth);
        state.imageHeight = String(probe.naturalHeight);
        $("ogImageW").value = state.imageWidth;
        $("ogImageH").value = state.imageHeight;
        renderImageGuideBox();
        renderAll();
      };
      probe.src = state.uploadedBlobUrl;
      toast(`Loaded "${f.name}" for local preview. Enter a public https:// URL above to include og:image in HTML.`);
    });

    $("ogRemoveUploadBtn").addEventListener("click", () => {
      revokeUploadedUrl();
      state.uploadedFileName = "";
      state.uploadedFileSize = 0;
      state.detectedWidth = 0;
      state.detectedHeight = 0;
      renderImageGuideBox();
      renderAll();
      toast("Removed local preview image.");
    });

    // Platform & Device Preview Tabs
    document.querySelectorAll("[data-plat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.previewPlatform = btn.dataset.plat;
        document.querySelectorAll("[data-plat]").forEach((b) => b.classList.toggle("active", b === btn));
        renderSocialPreview();
      });
    });

    document.querySelectorAll("[data-dev]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.previewDevice = btn.dataset.dev;
        document.querySelectorAll("[data-dev]").forEach((b) => b.classList.toggle("active", b === btn));
        renderSocialPreview();
      });
    });

    // Code Output Scope & Editable Toggle
    $("ogScopeSelect").addEventListener("change", (e) => {
      state.outputScope = e.target.value;
      state.codeMode = "formatted";
      $("ogCodeScroll").hidden = false;
      $("ogRawEditor").hidden = true;
      document.querySelectorAll("[data-code-mode]").forEach((b) => b.classList.toggle("active", b.dataset.codeMode === "formatted"));
      renderAll();
    });

    document.querySelectorAll("[data-code-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.codeMode = btn.dataset.codeMode;
        document.querySelectorAll("[data-code-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        $("ogCodeScroll").hidden = state.codeMode !== "formatted";
        $("ogRawEditor").hidden = state.codeMode !== "editable";
        if (state.codeMode === "editable") $("ogRawEditor").value = lastGeneratedHtml;
        renderAll();
      });
    });

    $("ogRawEditor").addEventListener("input", () => {
      state.codeMode = "editable";
      renderAll();
    });

    // Export Buttons
    $("ogCopyOgBtn").addEventListener("click", () => copyText(generateCodeForScope("og"), "Open Graph tags"));
    $("ogCopyTwBtn").addEventListener("click", () => copyText(generateCodeForScope("twitter"), "Twitter/X tags"));
    $("ogCopyAllBtn").addEventListener("click", () => copyText(lastGeneratedHtml, "All social metadata"));
    $("ogDownloadBtn").addEventListener("click", downloadHtmlFile);

    // Sample Loader with Confirmation
    $("ogSampleSelect").addEventListener("change", async (e) => {
      const key = e.target.value;
      e.target.value = "";
      if (!key || !SAMPLES[key]) return;
      if (state.userModified) {
        const ok = await confirmAction("Load Sample Metadata", "Replace your current metadata fields with the selected sample?");
        if (!ok) return;
      }
      revokeUploadedUrl();
      Object.assign(state, SAMPLES[key], {
        uploadedBlobUrl: null,
        uploadedFileName: "",
        uploadedFileSize: 0,
        detectedWidth: 0,
        detectedHeight: 0,
        importedSourceNote: "",
        userModified: false,
      });
      syncAllInputs();
      renderAll();
      toast(`Loaded ${key} sample metadata.`);
    });

    // Optional Paste-HTML Importer
    $("ogImportBtn").addEventListener("click", () => {
      const raw = $("ogImportHtml").value.trim();
      if (!raw) {
        toast("Paste existing <meta> tags or <head> HTML first.", "error");
        return;
      }
      importMetadataFromPastedHtml(raw);
    });

    // Reset Generator
    const doReset = async () => {
      const ok = await confirmAction("Reset Open Graph Generator", "Clear all entered metadata and reset back to a blank form?");
      if (!ok) return;
      revokeUploadedUrl();
      Object.assign(state, {
        title: "",
        description: "",
        url: "",
        siteName: "",
        type: "website",
        locale: "en_US",
        canonical: "",
        imageUrl: "",
        imageAlt: "",
        imageWidth: "",
        imageHeight: "",
        imageType: "image/jpeg",
        twitterCard: "summary_large_image",
        twitterSite: "",
        twitterCreator: "",
        useOgForTwitter: true,
        twTitle: "",
        twDesc: "",
        twImage: "",
        twImageAlt: "",
        fbAppId: "",
        articlePublished: "",
        articleModified: "",
        articleAuthor: "",
        articleSection: "",
        articleTags: "",
        productPrice: "",
        productCurrency: "INR",
        productAvailability: "in stock",
        uploadedFileName: "",
        uploadedFileSize: 0,
        detectedWidth: 0,
        detectedHeight: 0,
        importedSourceNote: "",
        userModified: false,
      });
      syncAllInputs();
      renderAll();
      toast("Generator reset.");
    };
    $("ogResetTopBtn").addEventListener("click", doReset);
    $("ogResetCodeBtn").addEventListener("click", doReset);

    syncAllInputs();
    renderAll();
  }

  init();
})();

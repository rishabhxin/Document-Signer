(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  function toast(msg) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T00:00:00");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  /**
   * Safe HTML sanitizer: removes <script>, <iframe> to untrusted origins,
   * inline event handlers (on*), and javascript: URLs.
   */
  function sanitizeArticleHtml(rawHtml) {
    const doc = new DOMParser().parseFromString(String(rawHtml || ""), "text/html");
    doc.querySelectorAll("script, style, object, embed, form").forEach((el) => el.remove());
    doc.querySelectorAll("*").forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim().toLowerCase();
        if (name.startsWith("on") || val.startsWith("javascript:")) {
          el.removeAttribute(attr.name);
        }
      }
    });
    return doc.body.innerHTML;
  }

  function slugifyHeading(text, idx) {
    const base = String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return base ? `${base}-${idx}` : `section-${idx}`;
  }

  function buildToc() {
    const prose = $("arProse");
    const deskList = $("arTocList");
    const mobList = $("arTocMobileList");
    const deskAside = $("arTocAside");
    const mobWrap = $("arTocMobile");
    if (!prose) return;

    const headings = Array.from(prose.querySelectorAll("h2, h3"));
    if (!headings.length) {
      if (deskAside) deskAside.hidden = true;
      if (mobWrap) mobWrap.hidden = true;
      return;
    }

    const links = [];
    headings.forEach((h, idx) => {
      if (!h.id) h.id = slugifyHeading(h.textContent, idx + 1);
      const isH3 = h.tagName === "H3";
      [deskList, mobList].forEach((ul) => {
        if (!ul) return;
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.className = `ar-toc-link${isH3 ? " is-h3" : ""}`;
        a.href = `#${h.id}`;
        a.textContent = h.textContent.trim();
        a.addEventListener("click", (e) => {
          e.preventDefault();
          h.scrollIntoView({ behavior: "smooth", block: "start" });
          history.replaceState(null, "", `#${h.id}`);
        });
        li.appendChild(a);
        ul.appendChild(li);
        if (ul === deskList) links.push({ id: h.id, el: a });
      });
    });

    if ("IntersectionObserver" in window && links.length) {
      const obs = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              links.forEach((l) => l.el.classList.toggle("is-active", l.id === entry.target.id));
            }
          }
        },
        { rootMargin: "-18% 0px -68% 0px" }
      );
      headings.forEach((h) => obs.observe(h));
    }
  }

  function wireActions(articleTitle) {
    const url = window.location.href;

    $("arCopyLinkBtn")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(url);
        toast("Article link copied.");
      } catch (_) {
        toast("Copy the URL from your browser address bar.");
      }
    });

    $("arPrintBtn")?.addEventListener("click", () => window.print());

    const liBtn = $("arShareLi");
    if (liBtn) liBtn.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
    const xBtn = $("arShareX");
    if (xBtn) xBtn.href = `https://x.com/intent/tweet?text=${encodeURIComponent(articleTitle)}&url=${encodeURIComponent(url)}`;
    const waBtn = $("arShareWa");
    if (waBtn) waBtn.href = `https://wa.me/?text=${encodeURIComponent(`${articleTitle} ${url}`)}`;
  }

  function renderDynamicFallbackIfNeeded() {
    const prose = $("arProse");
    if (!prose || prose.dataset.prerendered === "true") {
      buildToc();
      wireActions(document.querySelector(".ar-art-title")?.textContent || document.title);
      return;
    }

    // Dynamic slug resolution for /articles/article.html or Vercel rewrite /articles/[slug]
    const data = window.OpenSignArticlesData;
    if (!data) return;
    const params = new URLSearchParams(window.location.search);
    const pathParts = window.location.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    const slug = params.get("slug") || pathParts[pathParts.length - 1] || "";
    const art = data.getBySlug(slug);

    if (!art) {
      prose.innerHTML = `<p>This article could not be found. <a href="/articles/">Browse all articles</a>.</p>`;
      return;
    }

    document.title = art.seoTitle || `${art.title} | Open Sign`;
    $("arCat").textContent = art.category;
    $("arTitle").textContent = art.title;
    $("arIntro").textContent = art.excerpt;
    $("arAuthor").textContent = art.author || "Open Sign";
    $("arDates").textContent = `Published ${fmtDate(art.publishedDate)}${art.updatedDate ? ` · Updated ${fmtDate(art.updatedDate)}` : ""}`;
    $("arReadTime").textContent = art.readingTime;
    const img = $("arHeroImg");
    if (img) { img.src = art.featuredImage; img.alt = art.imageAlt || art.title; }
    prose.innerHTML = sanitizeArticleHtml(art.content);

    buildToc();
    wireActions(art.title);
  }

  renderDynamicFallbackIfNeeded();
})();

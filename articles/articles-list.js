(() => {
  "use strict";

  const data = window.OpenSignArticlesData;
  if (!data) return;

  const PER_PAGE = 6;
  const published = data.getPublished();

  const state = {
    category: "All",
    query: "",
    page: 1,
  };

  const $ = (id) => document.getElementById(id);

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + "T00:00:00");
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function renderCategories() {
    const wrap = $("arCats");
    if (!wrap) return;
    const cats = ["All", ...data.categories];
    wrap.innerHTML = "";
    cats.forEach((cat) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `ar-cat-btn${state.category === cat ? " is-active" : ""}`;
      btn.textContent = cat === "All" ? "All Articles" : cat;
      btn.setAttribute("aria-pressed", String(state.category === cat));
      btn.addEventListener("click", () => {
        state.category = cat;
        state.page = 1;
        renderCategories();
        renderGrid();
      });
      wrap.appendChild(btn);
    });
  }

  function getFiltered() {
    const q = state.query.trim().toLowerCase();
    return published.filter((a) => {
      if (state.category !== "All" && a.category !== state.category) return false;
      if (q) {
        const hay = `${a.title} ${a.excerpt} ${a.category} ${(a.keywords || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderGrid() {
    const grid = $("arGrid");
    const empty = $("arEmpty");
    const pag = $("arPagination");
    if (!grid) return;

    const filtered = getFiltered();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
    if (state.page > totalPages) state.page = totalPages;

    const start = (state.page - 1) * PER_PAGE;
    const slice = filtered.slice(start, start + PER_PAGE);

    if (!slice.length) {
      grid.innerHTML = "";
      grid.hidden = true;
      if (empty) empty.hidden = false;
      if (pag) pag.innerHTML = "";
      return;
    }

    grid.hidden = false;
    if (empty) empty.hidden = true;

    grid.innerHTML = slice
      .map((a, idx) => {
        const lazyAttr = idx >= 3 ? ' loading="lazy"' : "";
        const imgSrc = a.featuredImage.replace(/^\/articles\//, "");
        return `
          <a class="ar-card" href="${esc(a.slug)}/index.html">
            <div class="ar-card-media">
              <img src="${esc(imgSrc)}" alt="${esc(a.imageAlt || a.title)}" width="1200" height="630"${lazyAttr} />
            </div>
            <div class="ar-card-body">
              <span class="ar-cat-tag">${esc(a.category)}</span>
              <h2 class="ar-card-title">${esc(a.title)}</h2>
              <p class="ar-card-excerpt">${esc(a.excerpt)}</p>
              <div class="ar-card-foot">
                <span>${esc(fmtDate(a.publishedDate))} · ${esc(a.readingTime)}</span>
                <span class="ar-read-more">Read Article →</span>
              </div>
            </div>
          </a>`;
      })
      .join("");

    // Render Pagination
    if (!pag) return;
    pag.innerHTML = "";
    if (totalPages <= 1) return;

    const prev = document.createElement("button");
    prev.type = "button";
    prev.className = "ar-page-btn";
    prev.textContent = "← Prev";
    prev.disabled = state.page <= 1;
    prev.addEventListener("click", () => { state.page--; renderGrid(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    pag.appendChild(prev);

    for (let p = 1; p <= totalPages; p++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `ar-page-btn${p === state.page ? " is-active" : ""}`;
      b.textContent = String(p);
      b.setAttribute("aria-current", p === state.page ? "page" : "false");
      b.addEventListener("click", () => { state.page = p; renderGrid(); window.scrollTo({ top: 0, behavior: "smooth" }); });
      pag.appendChild(b);
    }

    const next = document.createElement("button");
    next.type = "button";
    next.className = "ar-page-btn";
    next.textContent = "Next →";
    next.disabled = state.page >= totalPages;
    next.addEventListener("click", () => { state.page++; renderGrid(); window.scrollTo({ top: 0, behavior: "smooth" }); });
    pag.appendChild(next);
  }

  function init() {
    renderCategories();
    renderGrid();

    const search = $("arSearchInput");
    if (search) {
      search.addEventListener("input", (e) => {
        state.query = e.target.value;
        state.page = 1;
        renderGrid();
      });
    }

    const clearBtn = $("arClearFiltersBtn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.category = "All";
        state.query = "";
        state.page = 1;
        if (search) search.value = "";
        renderCategories();
        renderGrid();
      });
    }
  }

  init();
})();

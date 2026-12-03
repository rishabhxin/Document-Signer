(function (root) {
  "use strict";

  const CATEGORIES = [
    "eSignature",
    "PDF & Documents",
    "HR & Payroll",
    "Business",
    "Productivity",
    "Technology",
    "SEO & Marketing",
    "Guides & Tutorials"
  ];


  root.OpenSignArticlesData = {
    categories: CATEGORIES,
    articles: ARTICLES,
    getPublished() {
      return ARTICLES.filter((a) => a.published === true).sort((a, b) => (b.publishedDate || "").localeCompare(a.publishedDate || ""));
    },
    getBySlug(slug) {
      return ARTICLES.find((a) => a.published === true && a.slug === slug) || null;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);

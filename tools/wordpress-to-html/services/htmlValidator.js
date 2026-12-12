(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  // Hard PHP Leakage Signatures (checked OUTSIDE <code>/<pre> blocks!)
  const PHP_LEAKAGE_PATTERNS = [
    { re: /<\?php\b/i, label: 'PHP opening tag (<?php)' },
    { re: /<\?=/, label: 'PHP short echo tag (<?=)' },
    { re: /\?>/, label: 'PHP closing tag (?>)' },
    { re: /\b(?:private|protected|public)\s+(?:static\s+)?function\s+[a-zA-Z_]/, label: 'PHP method declaration' },
    { re: /\bclass\s+[A-Z][a-zA-Z0-9_]*\s*(?:extends\s+[a-zA-Z0-9_\\]+)?\s*\{/, label: 'PHP class declaration' },
    { re: /\b(?:get_user_meta|get_current_user_id|is_plugin_active|get_plugins|wp_get_theme|register_assets|add_action|add_filter|wp_enqueue_style|wp_enqueue_script)\s*\(/, label: 'WordPress backend PHP function call' },
    { re: /\$this\s*->\s*[a-zA-Z_]/, label: 'PHP object reference ($this->)' },
    { re: /\bnamespace\s+[A-Z][a-zA-Z0-9_\\]+\s*;/, label: 'PHP namespace statement' },
    { re: /\brequire_once\s*\(|\binclude_once\s*\(/, label: 'PHP include/require statement' },
  ];

  /**
   * Validate a single generated HTML document:
   * - Detects any PHP source leakage (critical failure!)
   * - Checks for <title>, duplicate IDs, broken relative links, missing images/CSS/JS
   */
  function validateGeneratedHtml(filePath, htmlContent, filesMap) {
    const issues = [];
    const phpLeaks = [];
    const src = String(htmlContent || '');

    // 1. Strip intentional <pre>/<code> blocks so technical blog posts about PHP aren't false positives,
    //    then scan visible HTML text & markup for any leaked PHP source!
    const doc = new DOMParser().parseFromString(src, 'text/html');
    const clone = doc.documentElement.cloneNode(true);
    clone.querySelectorAll('pre, code').forEach((n) => n.remove());
    const strippedHtml = clone.outerHTML;
    const visibleText = clone.textContent || '';

    for (const pat of PHP_LEAKAGE_PATTERNS) {
      if (pat.re.test(strippedHtml) || pat.re.test(visibleText)) {
        const match = (strippedHtml.match(pat.re) || visibleText.match(pat.re) || [''])[0];
        phpLeaks.push({ file: filePath, pattern: pat.label, sample: match.slice(0, 60) });
      }
    }

    // Also check raw HTML string directly for literal <?php or ?> outside code blocks
    const rawWithoutCode = src.replace(/<(pre|code)\b[\s\S]*?<\/\1>/gi, '');
    if (/<\?php|\?>/i.test(rawWithoutCode) && !phpLeaks.some((l) => l.pattern.includes('PHP opening') || l.pattern.includes('PHP closing'))) {
      phpLeaks.push({ file: filePath, pattern: 'Raw PHP tag in HTML source', sample: '<?php / ?>' });
    }

    // 2. Missing <title>
    const titleText = (doc.querySelector('title')?.textContent || '').trim();
    if (!titleText) {
      issues.push({ severity: 'warn', kind: 'missing-title', message: 'Missing <title> tag.' });
    }

    // 3. Duplicate element IDs
    const seenIds = new Set();
    const dupIds = new Set();
    doc.querySelectorAll('[id]').forEach((el) => {
      const id = el.getAttribute('id');
      if (id && seenIds.has(id)) dupIds.add(id);
      else if (id) seenIds.add(id);
    });
    if (dupIds.size > 0) {
      issues.push({ severity: 'warn', kind: 'duplicate-id', message: `Duplicate HTML id(s): ${Array.from(dupIds).slice(0, 5).join(', ')}` });
    }

    // 4. Verify local relative links, CSS, JS, and image references resolve inside filesMap
    const dir = filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/') + 1) : '';
    const resolveRel = (raw) => {
      if (!raw || /^https?:\/\/|^data:|^mailto:|^tel:|^#/i.test(raw)) return null;
      const clean = raw.split('?')[0].split('#')[0];
      if (!clean) return null;
      const parts = (dir + clean).split('/');
      const out = [];
      for (const p of parts) {
        if (!p || p === '.') continue;
        if (p === '..') out.pop();
        else out.push(p);
      }
      return out.join('/');
    };

    let brokenLinks = 0;
    let missingImages = 0;
    let missingAssets = 0;

    doc.querySelectorAll('a[href]').forEach((a) => {
      const r = resolveRel(a.getAttribute('href'));
      if (r && !filesMap.has(r) && !filesMap.has(`${r}/index.html`)) brokenLinks++;
    });
    doc.querySelectorAll('img[src]').forEach((im) => {
      const orig = im.getAttribute('src') || '';
      if (/^https?:\/\//i.test(orig)) { missingImages++; return; }
      const r = resolveRel(orig);
      if (r && !filesMap.has(r)) missingImages++;
    });
    doc.querySelectorAll('link[rel="stylesheet"][href], script[src]').forEach((el) => {
      const r = resolveRel(el.getAttribute('href') || el.getAttribute('src'));
      if (r && !filesMap.has(r)) missingAssets++;
    });

    if (brokenLinks > 0) issues.push({ severity: 'warn', kind: 'broken-link', message: `${brokenLinks} unresolved internal link(s).` });
    if (missingImages > 0) issues.push({ severity: 'warn', kind: 'missing-image', message: `${missingImages} missing/external image(s).` });
    if (missingAssets > 0) issues.push({ severity: 'warn', kind: 'missing-asset', message: `${missingAssets} missing stylesheet/script reference(s).` });

    return {
      filePath,
      passed: phpLeaks.length === 0,
      phpLeaks,
      issues,
      counts: { brokenLinks, missingImages, missingAssets },
    };
  }

  /**
   * Compute a transparent, measurable Conversion Confidence Score (0–100%) per page
   * based on PHP cleanliness, content availability, asset resolution, unsupported features, and links.
   */
  function scorePageConfidence(validation, { hasRealContent = true, unsupportedCount = 0, parseErrorCount = 0 } = {}) {
    if (!validation.passed || validation.phpLeaks.length > 0) return 0;
    let score = 100;
    if (!hasRealContent) score -= 28;
    score -= Math.min(25, validation.counts.missingImages * 5);
    score -= Math.min(20, validation.counts.missingAssets * 8);
    score -= Math.min(15, validation.counts.brokenLinks * 4);
    score -= Math.min(24, unsupportedCount * 4);
    score -= Math.min(30, parseErrorCount * 15);
    return Math.max(10, Math.min(100, Math.round(score)));
  }

  /**
   * Validate all generated HTML files in a converted project before enabling Preview/Download.
   */
  function validateProject(filesMap, { hasRealContent = true, unsupportedCount = 0, parseErrorCount = 0 } = {}) {
    const perPage = [];
    const allPhpLeaks = [];
    let totalBrokenLinks = 0;

    for (const [path, fObj] of filesMap.entries()) {
      if (fObj.kind !== 'text' || !path.endsWith('.html')) continue;
      const v = validateGeneratedHtml(path, fObj.content, filesMap);
      const confidence = scorePageConfidence(v, { hasRealContent, unsupportedCount, parseErrorCount });
      v.confidence = confidence;
      perPage.push(v);
      allPhpLeaks.push(...v.phpLeaks);
      totalBrokenLinks += v.counts.brokenLinks;
    }

    const avgConfidence = perPage.length
      ? Math.round(perPage.reduce((s, p) => s + p.confidence, 0) / perPage.length)
      : 0;

    return {
      passed: allPhpLeaks.length === 0,
      hasPhpLeakage: allPhpLeaks.length > 0,
      phpLeaks: allPhpLeaks,
      perPage,
      avgConfidence,
      totalBrokenLinks,
    };
  }

  NS.HtmlValidator = {
    PHP_LEAKAGE_PATTERNS,
    validateGeneratedHtml,
    scorePageConfidence,
    validateProject,
  };
})(typeof window !== 'undefined' ? window : globalThis);

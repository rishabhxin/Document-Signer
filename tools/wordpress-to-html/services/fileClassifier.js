(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  const TEMPLATE_BASENAMES = new Set([
    'front-page.php', 'home.php', 'index.php', 'header.php', 'footer.php',
    'page.php', 'single.php', 'singular.php', 'archive.php', 'category.php',
    'tag.php', 'author.php', 'date.php', 'search.php', '404.php',
    'sidebar.php', 'comments.php'
  ]);

  const BACKEND_DIR_RE = /(?:^|\/)(?:inc|includes|admin|classes|class|core|src|lib|libs|vendor|helpers|modules|plugins|wp-admin|wp-includes|customizer|metaboxes|widgets|shortcodes|api|rest|ajax|notices|tgmpa|setup|migrations)\//i;
  const BACKEND_FILE_RE = /^(?:functions|wp-config|class-[^/]+|admin-[^/]+|plugin-[^/]+|notice[^/]*|customizer[^/]*|tgm[^/]*|autoload|bootstrap|install|uninstall|activate|deactivate|ajax[^/]*|rest[^/]*|hooks|setup|enqueue|assets)\.php$/i;
  const BACKEND_JS_RE = /(?:^|\/)(?:admin|customizer|editor|block-editor|gutenberg|notice|dismiss|wp-admin|backend)[^/]*\.js$/i;

  /**
   * Determine whether a PHP file is a frontend template, backend logic file,
   * or configuration file by combining path heuristics AND parsed PHP AST analysis.
   */
  function classifyPhpFile(safePath, phpText) {
    const ast = NS.PhpAstParser.parsePhpFile(phpText, safePath);
    const lowerPath = safePath.toLowerCase();
    const base = safePath.split('/').pop();
    const lowerBase = base.toLowerCase();

    // 1. Explicit configuration files
    if (lowerBase === 'wp-config.php' || lowerBase === 'wp-config-sample.php') {
      return {
        role: 'php_config',
        reason: 'WordPress core configuration file (excluded from static output)',
        ast,
      };
    }

    // 2. Analyze AST signals: class declarations, backend function calls, inline HTML presence
    let backendCallCount = 0;
    let templateCallCount = 0;
    let assetCallCount = 0;
    const recognizedCalls = [];

    for (const c of ast.calls) {
      const info = NS.WpFunctionRegistry.lookupFunction(c.name);
      recognizedCalls.push(info);
      if (info.category === 'backend_only' || info.category === 'unsupported') backendCallCount++;
      else if (info.category === 'template_render' || info.category === 'database_dependent') templateCallCount++;
      else if (info.category === 'asset_related') assetCallCount++;
    }

    const hasClassDecl = ast.classes.length > 0;
    const hasSignificantHtml = ast.htmlCharCount >= 18 && /<[a-zA-Z][a-zA-Z0-9-]*[\s>]/.test(
      ast.nodes.filter((n) => n.type === 'InlineHtml').map((n) => n.value).join('')
    );

    // 3. Explicit backend directories or filenames (functions.php, inc/, classes/, admin/, class-*.php)
    if (BACKEND_DIR_RE.test(lowerPath) || BACKEND_FILE_RE.test(lowerBase)) {
      return {
        role: 'php_backend',
        reason: lowerBase === 'functions.php'
          ? 'Theme functions.php (analyzed for enqueued assets & hooks; excluded from HTML output)'
          : `Backend/helper PHP file (${hasClassDecl ? `defines class ${ast.classes.map((c) => c.name).join(', ')}` : 'server-side logic'}) — excluded from HTML output`,
        ast,
        recognizedCalls,
      };
    }

    // 4. AST-driven detection of backend PHP classes / plugin notice handlers anywhere in the ZIP
    //    (Handles the exact regression case regardless of filename or folder!)
    if (hasClassDecl && !hasSignificantHtml) {
      return {
        role: 'php_backend',
        reason: `PHP class file (${ast.classes.map((c) => c.name).join(', ')}) with backend/admin logic — excluded from HTML output`,
        ast,
        recognizedCalls,
      };
    }

    if (hasClassDecl && backendCallCount >= 2 && templateCallCount === 0) {
      return {
        role: 'php_backend',
        reason: `Administrative PHP class (${ast.classes.map((c) => c.name).join(', ')}) — excluded from HTML output`,
        ast,
        recognizedCalls,
      };
    }

    // Pure PHP file with zero HTML and zero template-rendering calls (e.g., "Silence is golden" index.php or config helper)
    if (!hasSignificantHtml && templateCallCount === 0) {
      return {
        role: assetCallCount > 0 ? 'php_config' : 'php_backend',
        reason: ast.functions.length > 0 || backendCallCount > 0
          ? 'Pure PHP backend logic with no frontend HTML markup — excluded from HTML output'
          : 'Empty/guard PHP file (no frontend markup)',
        ast,
        recognizedCalls,
      };
    }

    // 5. Frontend PHP Templates (root hierarchy templates or template-parts / patterns)
    const isTemplatePart = /(?:^|\/)(?:template-parts|parts|templates|patterns|views)\//i.test(lowerPath);
    const isKnownTemplate = TEMPLATE_BASENAMES.has(lowerBase) || /^header-[a-z0-9_-]+\.php$|^footer-[a-z0-9_-]+\.php$|^page-[a-z0-9_-]+\.php$|^single-[a-z0-9_-]+\.php$|^archive-[a-z0-9_-]+\.php$|^template-[a-z0-9_-]+\.php$/i.test(lowerBase);

    if (isKnownTemplate || isTemplatePart) {
      return {
        role: 'php_template',
        templateKind: isTemplatePart ? 'template_part' : lowerBase,
        reason: isTemplatePart ? 'WordPress reusable template part' : `WordPress theme template (${lowerBase})`,
        ast,
        recognizedCalls,
      };
    }

    // Fallback: PHP file outside backend folders that actually renders HTML + WP template tags
    if (hasSignificantHtml && templateCallCount > 0 && !hasClassDecl) {
      return {
        role: 'php_template',
        templateKind: 'custom_template',
        reason: 'Custom WordPress PHP template containing frontend markup',
        ast,
        recognizedCalls,
      };
    }

    return {
      role: 'php_backend',
      reason: 'Non-template PHP source file — safely excluded from HTML output',
      ast,
      recognizedCalls,
    };
  }

  /**
   * Classify JavaScript files into frontend vs backend/admin scripts.
   */
  function classifyJsFile(safePath, jsText) {
    const isBackendName = BACKEND_JS_RE.test(safePath);
    const usesWpAdminRuntime = /\bwp\.customize\b|\bwp\.blocks\b|\bwp\.editor\b|\bajaxurl\b|\bwp_ajax_/i.test(String(jsText || ''));
    if (isBackendName || usesWpAdminRuntime) {
      return {
        role: 'js_backend',
        reason: 'WordPress admin/editor/AJAX script (requires WordPress runtime)',
      };
    }
    return { role: 'js_frontend', reason: 'Frontend JavaScript asset' };
  }

  NS.FileClassifier = {
    TEMPLATE_BASENAMES,
    classifyPhpFile,
    classifyJsFile,
  };
})(typeof window !== 'undefined' ? window : globalThis);

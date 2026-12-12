(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  /**
   * Parse Theme metadata header from WordPress style.css (Theme Name, Description, Author, Version).
   */
  function parseThemeStyleHeader(cssText) {
    const head = String(cssText || '').slice(0, 2000);
    const pick = (key) => {
      const m = head.match(new RegExp(`^\\s*\\*?\\s*${key}\\s*:\\s*(.+)$`, 'im'));
      return m ? m[1].trim() : '';
    };
    return {
      themeName: pick('Theme Name'),
      description: pick('Description'),
      author: pick('Author'),
      version: pick('Version'),
    };
  }

  /**
   * Static AST-based conversion of a single PHP template file.
   * Never outputs raw PHP source, comments, or backend classes.
   */
  function convertPhpTemplate(phpSource, fileName, ctx = {}) {
    const cls = NS.FileClassifier.classifyPhpFile(fileName, phpSource);
    const diagnostics = {
      recognizedFunctions: new Set(),
      unsupportedFunctions: [],
      backendExcludedCalls: [],
      templateDependencies: [],
      unresolvedTemplates: [],
      missingContentFields: new Set(),
      parseErrors: [],
      warnings: [],
    };

    if (cls.role !== 'php_template') {
      return {
        role: cls.role,
        excluded: true,
        reason: cls.reason,
        html: '',
        ast: cls.ast,
        diagnostics,
      };
    }

    const templateEntry = { path: fileName, ast: cls.ast, text: phpSource };
    const renderCtx = {
      siteTitle: ctx.siteTitle || 'My Website',
      siteDescription: ctx.siteDescription || '',
      rootPrefix: ctx.rootPrefix || './',
      currentPost: ctx.currentPost || null,
      loopPosts: ctx.loopPosts || [],
      navHtml: ctx.navHtml || '',
      headCssLinksHtml: ctx.headCssLinksHtml || '',
      footerJsScriptsHtml: ctx.footerJsScriptsHtml || '',
      templateMap: ctx.templateMap || new Map(),
      includedSections: new Set(),
      includeStack: new Set(),
    };

    const rawOut = NS.TemplateReconstructor.renderTemplateAst(templateEntry, renderCtx, diagnostics);
    return {
      role: 'php_template',
      excluded: false,
      reason: cls.reason,
      html: NS.Utils.sanitizeContentHtml(rawOut),
      ast: cls.ast,
      diagnostics,
    };
  }

  NS.PhpAnalyzer = { parseThemeStyleHeader, convertPhpTemplate };
})(typeof window !== 'undefined' ? window : globalThis);

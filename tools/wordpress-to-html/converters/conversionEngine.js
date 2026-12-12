(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  function rewriteLinksAndMedia(html, filePath, { siteUrl, slugRouteMap, assetNameMap, customMediaMap, missingMedia }) {
    const U = NS.Utils;
    const prefix = U.rootPrefixForPath(filePath);
    const doc = new DOMParser().parseFromString(`<div>${String(html || '')}</div>`, 'text/html');
    const wrap = doc.body.firstElementChild || doc.body;
    let brokenInternalCount = 0;

    wrap.querySelectorAll('img[src]').forEach((img) => {
      const orig = (img.getAttribute('src') || '').trim();
      if (!orig || orig.startsWith('data:')) return;
      if (!img.getAttribute('alt')) img.setAttribute('alt', 'Website image');

      if (customMediaMap && customMediaMap[orig]) {
        img.setAttribute('src', customMediaMap[orig]);
        return;
      }
      const fname = orig.split('/').pop().split('?')[0].toLowerCase();
      if (assetNameMap.has(fname)) {
        img.setAttribute('src', `${prefix}${assetNameMap.get(fname)}`);
      } else if (/^https?:\/\//i.test(orig)) {
        missingMedia.add(orig);
      }
    });

    const cleanSite = (siteUrl || '').replace(/\/+$/, '').toLowerCase();
    wrap.querySelectorAll('a[href]').forEach((a) => {
      const origHref = (a.getAttribute('href') || '').trim();
      if (!origHref || origHref.startsWith('#') || origHref.startsWith('mailto:') || origHref.startsWith('tel:')) return;

      let relSlug = null;
      if (cleanSite && origHref.toLowerCase().startsWith(cleanSite)) {
        const tail = origHref.slice(cleanSite.length).split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
        if (!tail) { a.setAttribute('href', `${prefix}index.html`); return; }
        relSlug = tail.split('/').pop().toLowerCase();
      } else if (origHref.startsWith('/') && !origHref.startsWith('//')) {
        const tail = origHref.split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
        relSlug = tail ? tail.split('/').pop().toLowerCase() : '';
      }

      if (relSlug !== null) {
        if (relSlug === '') a.setAttribute('href', `${prefix}index.html`);
        else if (slugRouteMap.has(relSlug)) a.setAttribute('href', `${prefix}${slugRouteMap.get(relSlug)}`);
        else brokenInternalCount++;
      }
    });

    return { html: wrap.innerHTML, brokenInternalCount };
  }

  /**
   * Extract only the inner body markup if a reconstructed PHP template included a full <html>/<body> shell,
   * preserving theme classes and avoiding nested <html> tags inside our final validated HTML5 wrapper.
   */
  function extractBodyFragment(rawHtml) {
    const str = String(rawHtml || '').trim();
    if (!str) return '';
    if (/<body\b/i.test(str)) {
      const doc = new DOMParser().parseFromString(str, 'text/html');
      return (doc.body?.innerHTML || '').trim();
    }
    return str;
  }

  async function convertProject(analyzedFiles, settings, customMediaMap = {}, onProgress = null) {
    const U = NS.Utils;
    const G = NS.HtmlGenerator;
    const R = NS.TemplateReconstructor;
    const emit = (msg, pct) => { if (typeof onProgress === 'function') onProgress(msg, pct); };

    emit('Stage 1/6: Classifying WordPress files & structure...', 10);

    const files = new Map();
    const addText = (path, content) => {
      files.set(path, { path, kind: 'text', content: String(content ?? ''), mime: U.guessMimeType(path) });
    };
    const addBin = (path, uint8) => {
      files.set(path, { path, kind: 'binary', uint8, mime: U.guessMimeType(path) });
    };

    const diagnostics = {
      filesScanned: 0,
      fileClassifications: [],
      phpTemplatesDetected: [],
      backendPhpExcluded: [],
      backendJsExcluded: [],
      enqueuedAssets: { styles: [], scripts: [] },
      recognizedFunctions: new Set(),
      unsupportedFunctions: [],
      backendExcludedCalls: [],
      templateDependencies: [],
      unresolvedTemplates: [],
      missingContentFields: new Set(),
      gutenbergBlocks: new Set(),
      pageBuilders: new Set(),
      parseErrors: [],
      warnings: [],
    };

    const report = {
      status: 'Fully converted',
      previewBlocked: false,
      blockReason: '',
      projectName: settings.projectName || 'my-website',
      detectedInputs: analyzedFiles.map((f) => `${f.file.name} (${f.detection.label})`),
      metrics: {
        totalFilesScanned: 0,
        phpTemplatesDetected: 0,
        backendPhpExcluded: 0,
        pages: 0,
        posts: 0,
        images: 0,
        fonts: 0,
        cssFiles: 0,
        jsFiles: 0,
        recognizedFunctionsCount: 0,
        unsupportedCount: 0,
        avgConfidence: 100,
      },
      convertedFeatures: [],
      unsupportedItems: [],
      warnings: [],
      missingMedia: [],
      validation: null,
      diagnostics: null,
    };

    const contentModel = {
      siteTitle: '',
      siteUrl: '',
      siteDescription: '',
      pages: [],
      posts: [],
      customTypes: [],
      navItems: [],
      attachments: [],
    };

    const collectedCss = [];
    const collectedJs = [];
    const collectedImages = [];
    const collectedFonts = [];
    const collectedStaticHtml = [];
    const themeTemplateMap = new Map(); // lower relPath -> templateEntry
    const missingMediaSet = new Set();

    // Stage 1: Aggregate inputs cleanly by strict role classification
    for (const item of analyzedFiles) {
      const det = item.detection;
      diagnostics.filesScanned++;

      if (det.type === 'wxr-xml' && item.parsed) {
        const p = item.parsed;
        diagnostics.fileClassifications.push({ path: item.file.name, role: 'content_wxr', reason: det.label });
        if (!contentModel.siteTitle) contentModel.siteTitle = p.siteTitle;
        if (!contentModel.siteUrl) contentModel.siteUrl = p.siteUrl;
        if (!contentModel.siteDescription) contentModel.siteDescription = p.siteDescription;
        contentModel.pages.push(...p.pages);
        contentModel.posts.push(...p.posts);
        contentModel.customTypes.push(...p.customTypes);
        contentModel.navItems.push(...p.navItems);
        contentModel.attachments.push(...p.attachments);
        p.warnings.forEach((w) => report.warnings.push(w));
        report.convertedFeatures.push(`Parsed WordPress WXR XML (${p.pages.length} page(s), ${p.posts.length} post(s))`);
      } else if (det.type === 'sql-dump' && item.parsed) {
        const p = item.parsed;
        diagnostics.fileClassifications.push({ path: item.file.name, role: 'content_sql', reason: det.label });
        if (!contentModel.siteTitle) contentModel.siteTitle = p.siteTitle;
        if (!contentModel.siteUrl) contentModel.siteUrl = p.siteUrl;
        if (!contentModel.siteDescription) contentModel.siteDescription = p.siteDescription;
        contentModel.pages.push(...p.pages);
        contentModel.posts.push(...p.posts);
        contentModel.customTypes.push(...p.customTypes);
        contentModel.attachments.push(...p.attachments);
        p.warnings.forEach((w) => report.warnings.push(w));
        report.convertedFeatures.push(`Parsed SQL database dump (prefix "${p.tablePrefix}", ${p.pages.length} page(s), ${p.posts.length} post(s))`);
      } else if (det.type === 'php_template' && item.parsed) {
        const cls = item.parsed.classification;
        diagnostics.fileClassifications.push({ path: item.file.name, role: 'php_template', reason: cls.reason });
        diagnostics.phpTemplatesDetected.push(item.file.name);
        themeTemplateMap.set(item.file.name.toLowerCase(), { path: item.file.name, baseName: item.file.name.toLowerCase(), ast: cls.ast, text: item.parsed.text });
      } else if ((det.type === 'php_backend' || det.type === 'php_config') && item.parsed) {
        const cls = item.parsed.classification;
        diagnostics.fileClassifications.push({ path: item.file.name, role: det.type, reason: cls.reason });
        diagnostics.backendPhpExcluded.push({ path: item.file.name, reason: cls.reason });
        if (cls.ast) {
          const enq = R.extractEnqueuedAssetsFromAst(cls.ast);
          diagnostics.enqueuedAssets.styles.push(...enq.enqueuedStyles);
          diagnostics.enqueuedAssets.scripts.push(...enq.enqueuedScripts);
          if (cls.ast.parseErrors?.length) {
            cls.ast.parseErrors.forEach((e) => diagnostics.parseErrors.push({ file: item.file.name, line: e.line, message: e.message }));
          }
          for (const c of cls.ast.calls || []) {
            const info = NS.WpFunctionRegistry.lookupFunction(c.name);
            diagnostics.recognizedFunctions.add(`${c.name} (${info.category})`);
            if (info.category === 'unsupported') {
              report.unsupportedItems.push({ feature: `${c.name}()`, detail: `${info.desc} in ${item.file.name}:${c.line}` });
            }
          }
        }
        report.warnings.push({
          level: 'info',
          category: 'Backend PHP Excluded',
          message: `Excluded "${item.file.name}" (${cls.reason}) — backend PHP code is not needed in a static website.`,
        });
      } else if ((det.type === 'theme-zip' || det.type === 'backup-zip' || det.type === 'static-zip') && item.parsed) {
        const z = item.parsed;
        diagnostics.filesScanned += Math.max(0, z.totalFilesScanned - 1);
        diagnostics.fileClassifications.push(...z.fileClassifications);

        if (z.skippedTraversal > 0) {
          report.warnings.push({ level: 'warn', category: 'Security', message: `Blocked ${z.skippedTraversal} unsafe path traversal entry(ies) in ${item.file.name}.` });
        }
        if (z.themeMeta?.themeName && !contentModel.siteTitle) {
          contentModel.siteTitle = z.themeMeta.themeName;
          if (z.themeMeta.description && !contentModel.siteDescription) contentModel.siteDescription = z.themeMeta.description;
        }
        if (z.pluginsDetected.length) {
          report.unsupportedItems.push({
            feature: `WordPress Plugins (${z.pluginsDetected.length})`,
            detail: `Detected plugin folder(s): ${z.pluginsDetected.slice(0, 8).join(', ')}. Server-side plugins cannot execute in static HTML.`,
          });
        }

        // Register ONLY verified frontend PHP templates into themeTemplateMap
        for (const tpl of z.phpTemplates) {
          diagnostics.phpTemplatesDetected.push(tpl.path);
          themeTemplateMap.set(tpl.path.toLowerCase(), tpl);
          if (tpl.ast?.parseErrors?.length) {
            tpl.ast.parseErrors.forEach((e) => diagnostics.parseErrors.push({ file: tpl.path, line: e.line, message: e.message }));
          }
        }

        // Audit excluded backend PHP files (extract enqueued assets, never insert into HTML!)
        for (const bf of [...z.phpBackendFiles, ...z.phpConfigFiles]) {
          diagnostics.backendPhpExcluded.push({ path: bf.path, reason: bf.reason });
          if (bf.ast) {
            const enq = R.extractEnqueuedAssetsFromAst(bf.ast);
            diagnostics.enqueuedAssets.styles.push(...enq.enqueuedStyles);
            diagnostics.enqueuedAssets.scripts.push(...enq.enqueuedScripts);
            if (bf.ast.parseErrors?.length) {
              bf.ast.parseErrors.forEach((e) => diagnostics.parseErrors.push({ file: bf.path, line: e.line, message: e.message }));
            }
            for (const c of bf.ast.calls || []) {
              const info = NS.WpFunctionRegistry.lookupFunction(c.name);
              diagnostics.recognizedFunctions.add(`${c.name} (${info.category})`);
              if (info.category === 'unsupported') {
                report.unsupportedItems.push({ feature: `${c.name}()`, detail: `${info.desc} in ${bf.path}:${c.line}` });
              }
            }
          }
        }

        for (const bjs of z.jsBackendFiles || []) {
          diagnostics.backendJsExcluded.push(bjs);
        }

        // Parse embedded WXR XML / SQL inside Backup ZIP
        for (const xf of z.xmlFiles) {
          try {
            const px = NS.XmlParser.parseWxrXml(xf.text);
            if (!contentModel.siteTitle) contentModel.siteTitle = px.siteTitle;
            if (!contentModel.siteUrl) contentModel.siteUrl = px.siteUrl;
            contentModel.pages.push(...px.pages);
            contentModel.posts.push(...px.posts);
            contentModel.navItems.push(...px.navItems);
            px.warnings.forEach((w) => report.warnings.push(w));
          } catch (_) {}
        }
        for (const sf of z.sqlFiles) {
          try {
            const ps = NS.SqlParser.parseWordPressSql(sf.text);
            if (!contentModel.siteTitle) contentModel.siteTitle = ps.siteTitle;
            if (!contentModel.siteUrl) contentModel.siteUrl = ps.siteUrl;
            contentModel.pages.push(...ps.pages);
            contentModel.posts.push(...ps.posts);
            ps.warnings.forEach((w) => report.warnings.push(w));
            report.convertedFeatures.push(`Parsed SQL dump "${sf.name}" from backup ZIP (prefix "${ps.tablePrefix}")`);
          } catch (_) {}
        }

        collectedCss.push(...z.cssFiles);
        collectedJs.push(...z.jsFrontendFiles);
        collectedImages.push(...z.images);
        collectedFonts.push(...z.fonts);
        collectedStaticHtml.push(...z.htmlFiles);
      } else if (det.type === 'static-html') {
        collectedStaticHtml.push({ path: item.file.name, name: item.file.name, text: await item.file.text() });
      } else if (det.type === 'static-css') {
        collectedCss.push({ path: item.file.name, name: item.file.name, text: await item.file.text() });
      } else if (det.type === 'js_frontend') {
        collectedJs.push({ path: item.file.name, name: item.file.name, text: item.parsed?.text || await item.file.text() });
      } else if (det.type === 'js_backend') {
        diagnostics.backendJsExcluded.push({ path: item.file.name, reason: det.explanation });
      } else if (det.type === 'media-image') {
        collectedImages.push({ path: item.file.name, name: item.file.name, uint8: new Uint8Array(await item.file.arrayBuffer()), ext: U.getExt(item.file.name) });
      } else if (det.type === 'media-font') {
        collectedFonts.push({ path: item.file.name, name: item.file.name, uint8: new Uint8Array(await item.file.arrayBuffer()), ext: U.getExt(item.file.name) });
      }
    }

    // Detect Gutenberg blocks & page builders in content
    for (const entry of [...contentModel.pages, ...contentModel.posts]) {
      const bb = NS.WpFunctionRegistry.detectBlocksAndBuilders(entry.contentHtml);
      bb.gutenbergBlocks.forEach((b) => diagnostics.gutenbergBlocks.add(b));
      bb.pageBuilders.forEach((pb) => diagnostics.pageBuilders.add(pb));
    }
    if (diagnostics.pageBuilders.size > 0) {
      report.warnings.push({
        level: 'warn',
        category: 'Page Builders',
        message: `Detected page-builder markup (${Array.from(diagnostics.pageBuilders).join(', ')}). Complex page-builder layouts may require their exported CSS stylesheets to match visually.`,
      });
    }

    const siteTitle = (settings.siteTitle || contentModel.siteTitle || 'My Static Website').trim();
    const siteDesc = (settings.siteDescription || contentModel.siteDescription || `${siteTitle} — standalone static website.`).trim();
    const siteUrl = contentModel.siteUrl || '';

    // Stage 2: Extract Images, Icons & Fonts + Process CSS (with URL rewriting) & Frontend JS
    emit('Stage 2/6: Processing images, fonts, CSS and frontend JS...', 30);
    const assetNameMap = new Map();
    const fontNameMap = new Map();
    const usedImgNames = new Set();

    if (settings.includeImages) {
      for (const im of collectedImages) {
        const cleanName = U.sanitizeRelativePath(im.name) || `image-${usedImgNames.size + 1}.${im.ext || 'png'}`;
        const finalName = usedImgNames.has(cleanName.toLowerCase())
          ? `${cleanName.replace(/\.[^.]+$/, '')}-${usedImgNames.size + 1}.${im.ext || 'png'}`
          : cleanName;
        usedImgNames.add(finalName.toLowerCase());
        const outPath = im.ext === 'svg' && im.path.toLowerCase().includes('icon')
          ? `assets/icons/${finalName}`
          : `assets/images/${finalName}`;
        addBin(outPath, im.uint8);
        assetNameMap.set(im.name.toLowerCase(), outPath);
        report.metrics.images++;
      }
    }

    const usedFontNames = new Set();
    for (const ft of collectedFonts) {
      const cleanName = U.sanitizeRelativePath(ft.name) || `font-${usedFontNames.size + 1}.${ft.ext || 'woff2'}`;
      if (!usedFontNames.has(cleanName.toLowerCase())) {
        usedFontNames.add(cleanName.toLowerCase());
        const outPath = `assets/fonts/${cleanName}`;
        addBin(outPath, ft.uint8);
        fontNameMap.set(ft.name.toLowerCase(), outPath);
        report.metrics.fonts++;
      }
    }

    const extraCssPaths = [];
    if (settings.includeCss) {
      addText('assets/css/style.css', G.buildBaseStylesheet());
      report.metrics.cssFiles++;
      if (settings.includeResponsiveCss) {
        addText('assets/css/responsive.css', G.buildResponsiveStylesheet());
        report.metrics.cssFiles++;
      }
      if (settings.preserveSuppliedCss) {
        const seenCss = new Set();
        for (const cf of collectedCss) {
          let fname = (cf.name || 'theme.css').replace(/[^a-zA-Z0-9._-]/g, '-');
          if (fname === 'style.css' || fname === 'responsive.css') fname = `theme-${fname}`;
          if (seenCss.has(fname.toLowerCase())) fname = `extra-${seenCss.size}-${fname}`;
          seenCss.add(fname.toLowerCase());
          const outPath = `assets/css/${fname}`;
          const rewrittenCss = R.rewriteCssAssetUrls(cf.text, assetNameMap, fontNameMap, missingMediaSet);
          addText(outPath, rewrittenCss);
          extraCssPaths.push(outPath);
          report.metrics.cssFiles++;
        }
      }
    }

    const extraJsPaths = [];
    if (settings.includeJs) {
      addText('assets/js/script.js', G.buildInteractionScript());
      report.metrics.jsFiles++;
      if (settings.includeSuppliedJs) {
        const seenJs = new Set();
        for (const jf of collectedJs) {
          let fname = (jf.name || 'theme.js').replace(/[^a-zA-Z0-9._-]/g, '-');
          if (fname === 'script.js') fname = `theme-${fname}`;
          if (seenJs.has(fname.toLowerCase())) fname = `extra-${seenJs.size}-${fname}`;
          seenJs.add(fname.toLowerCase());
          const outPath = `assets/js/${fname}`;
          addText(outPath, jf.text);
          extraJsPaths.push(outPath);
          report.metrics.jsFiles++;
        }
      }
    }

    // Stage 3: Assign Clean Unique URL Slugs & Build Navigation
    emit('Stage 3/6: Mapping content & navigation hierarchy...', 50);
    const usedPageSlugs = new Set(['blog', 'assets', 'index']);
    const usedPostSlugs = new Set(['index']);
    const slugRouteMap = new Map();
    const idRouteMap = new Map();

    const resolvedPages = contentModel.pages.map((pg) => {
      const base = U.slugify(settings.preserveSlugs ? (pg.slug || pg.title) : pg.title, 'page');
      const slug = U.uniqueSlug(base, usedPageSlugs);
      const outPath = `${slug}/index.html`;
      slugRouteMap.set((pg.slug || slug).toLowerCase(), outPath);
      if (pg.id) idRouteMap.set(pg.id, outPath);
      return { ...pg, finalSlug: slug, outPath };
    });

    const resolvedPosts = contentModel.posts
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
      .map((po) => {
        const base = U.slugify(settings.preserveSlugs ? (po.slug || po.title) : po.title, 'post');
        const slug = U.uniqueSlug(base, usedPostSlugs);
        const outPath = `blog/${slug}/index.html`;
        slugRouteMap.set((po.slug || slug).toLowerCase(), outPath);
        if (po.id) idRouteMap.set(po.id, outPath);
        return { ...po, finalSlug: slug, outPath };
      });

    const navLinks = [{ label: 'Home', href: 'index.html', external: false }];
    if (contentModel.navItems.length > 0) {
      for (const ni of contentModel.navItems.slice(0, 8)) {
        if (ni.targetId && idRouteMap.has(ni.targetId)) {
          navLinks.push({ label: ni.label, href: idRouteMap.get(ni.targetId), external: false });
        } else if (ni.url) {
          navLinks.push({ label: ni.label, href: ni.url, external: /^https?:\/\//i.test(ni.url) });
        }
      }
    } else {
      for (const pg of resolvedPages.slice(0, 5)) {
        navLinks.push({ label: pg.title, href: pg.outPath, external: false });
      }
    }
    if (resolvedPosts.length > 0 && !navLinks.some((n) => n.href === 'blog/index.html')) {
      navLinks.push({ label: 'Blog', href: 'blog/index.html', external: false });
    }

    const buildNavHtmlForPrefix = (prefix) =>
      `<nav class="site-nav" aria-label="Main navigation">${navLinks.map((n) => `<a href="${U.escHtml(n.external ? n.href : `${prefix}${n.href}`)}">${U.escHtml(n.label)}</a>`).join('')}</nav>`;

    const hasThemeTemplates = themeTemplateMap.size > 0;

    // Helper: render a page/post through the active theme's PHP AST template if available!
    const renderWithThemeTemplate = (hierarchyKind, filePath, currentPost, loopPosts) => {
      const tpl = R.selectHierarchyTemplate(themeTemplateMap, hierarchyKind);
      if (!tpl) return null;
      const prefix = U.rootPrefixForPath(filePath);
      const rawHtml = R.renderTemplateAst(tpl, {
        siteTitle,
        siteDescription: siteDesc,
        rootPrefix: prefix,
        currentPost,
        loopPosts: loopPosts || [],
        navHtml: buildNavHtmlForPrefix(prefix),
        headCssLinksHtml: '',
        footerJsScriptsHtml: '',
        templateMap: themeTemplateMap,
        includedSections: new Set(),
        includeStack: new Set(),
      }, diagnostics);
      const bodyFrag = U.sanitizeContentHtml(extractBodyFragment(rawHtml));
      return bodyFrag.trim() ? bodyFrag : null;
    };

    // Stage 4: Generate Static HTML Pages & Blog Posts
    emit('Stage 4/6: Reconstructing templates & generating HTML5...', 68);
    let totalBrokenLinks = 0;

    for (const pg of resolvedPages) {
      const rw = rewriteLinksAndMedia(pg.contentHtml, pg.outPath, {
        siteUrl, slugRouteMap, assetNameMap, customMediaMap, missingMedia: missingMediaSet,
      });
      totalBrokenLinks += rw.brokenInternalCount;

      let resolvedFeaturedImg = '';
      if (pg.featuredImage) {
        const matched = assetNameMap.get(pg.featuredImage.filename.toLowerCase()) || customMediaMap[pg.featuredImage.url];
        if (matched) resolvedFeaturedImg = matched.startsWith('http') || matched.startsWith('data:') ? matched : `${U.rootPrefixForPath(pg.outPath)}${matched}`;
        else if (pg.featuredImage.url) missingMediaSet.add(pg.featuredImage.url);
      }

      const pageObj = { ...pg, contentHtml: rw.html, resolvedFeaturedImg };
      const themedBody = hasThemeTemplates ? renderWithThemeTemplate('page', pg.outPath, pageObj, [pageObj]) : null;

      const bodyHtml = themedBody || `
      <article class="article-wrap">
        <header class="article-head"><h1>${U.escHtml(pg.title)}</h1></header>
        ${resolvedFeaturedImg ? `<figure class="featured-figure"><img src="${U.escHtml(resolvedFeaturedImg)}" alt="${U.escHtml(pg.featuredImage?.alt || pg.title)}" /></figure>` : ''}
        <div class="entry-content">${rw.html || '<p>No content available for this page.</p>'}</div>
      </article>`;

      addText(pg.outPath, G.buildHtmlDocument({
        filePath: pg.outPath,
        pageTitle: pg.title,
        siteTitle,
        metaDesc: pg.metaDescription || pg.excerpt || siteDesc,
        canonicalUrl: siteUrl ? `${siteUrl}/${pg.finalSlug}/` : '',
        navLinks,
        bodyHtml,
        settings,
        extraCssPaths,
        extraJsPaths,
      }));
      report.metrics.pages++;
    }

    for (const po of resolvedPosts) {
      const rw = rewriteLinksAndMedia(po.contentHtml, po.outPath, {
        siteUrl, slugRouteMap, assetNameMap, customMediaMap, missingMedia: missingMediaSet,
      });
      totalBrokenLinks += rw.brokenInternalCount;

      let resolvedFeaturedImg = '';
      if (po.featuredImage) {
        const matched = assetNameMap.get(po.featuredImage.filename.toLowerCase()) || customMediaMap[po.featuredImage.url];
        if (matched) resolvedFeaturedImg = matched.startsWith('http') || matched.startsWith('data:') ? matched : `${U.rootPrefixForPath(po.outPath)}${matched}`;
        else if (po.featuredImage.url) missingMediaSet.add(po.featuredImage.url);
      }

      const postObj = { ...po, contentHtml: rw.html, resolvedFeaturedImg };
      const themedBody = hasThemeTemplates ? renderWithThemeTemplate('single', po.outPath, postObj, [postObj]) : null;
      const chips = [...po.categories, ...po.tags].map((t) => `<span class="tag-chip">${U.escHtml(t)}</span>`).join(' ');

      const bodyHtml = themedBody || `
      <article class="article-wrap">
        <header class="article-head">
          <h1>${U.escHtml(po.title)}</h1>
          <div class="post-meta">
            ${po.author ? `<span>By ${U.escHtml(po.author)}</span>` : ''}
            ${po.date ? `<span>&middot; ${U.escHtml(G.formatDateDisplay(po.date))}</span>` : ''}
          </div>
          ${chips ? `<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px">${chips}</div>` : ''}
        </header>
        ${resolvedFeaturedImg ? `<figure class="featured-figure"><img src="${U.escHtml(resolvedFeaturedImg)}" alt="${U.escHtml(po.featuredImage?.alt || po.title)}" /></figure>` : ''}
        <div class="entry-content">${rw.html || '<p>No content available for this post.</p>'}</div>
      </article>`;

      addText(po.outPath, G.buildHtmlDocument({
        filePath: po.outPath,
        pageTitle: po.title,
        siteTitle,
        metaDesc: po.metaDescription || po.excerpt || siteDesc,
        canonicalUrl: siteUrl ? `${siteUrl}/blog/${po.finalSlug}/` : '',
        navLinks,
        bodyHtml,
        settings,
        extraCssPaths,
        extraJsPaths,
      }));
      report.metrics.posts++;
    }

    // Blog Archive Page
    if (resolvedPosts.length > 0) {
      const themedArchive = hasThemeTemplates ? renderWithThemeTemplate('archive', 'blog/index.html', resolvedPosts[0], resolvedPosts) : null;
      const postCards = resolvedPosts.map((po) => {
        const snippet = (po.excerpt || po.contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 145);
        return `<article class="post-card"><div class="post-meta"><span>${U.escHtml(G.formatDateDisplay(po.date))}</span><span>${U.escHtml(po.author)}</span></div><h3><a href="../${po.outPath}">${U.escHtml(po.title)}</a></h3><p>${U.escHtml(snippet)}${snippet.length >= 145 ? '…' : ''}</p></article>`;
      }).join('\n');

      addText('blog/index.html', G.buildHtmlDocument({
        filePath: 'blog/index.html',
        pageTitle: 'Blog',
        siteTitle,
        metaDesc: `All blog posts from ${siteTitle}.`,
        navLinks,
        bodyHtml: themedArchive || `<section class="hero"><h1>Blog</h1><p>Archive of ${resolvedPosts.length} converted WordPress post${resolvedPosts.length === 1 ? '' : 's'}.</p></section><div class="post-grid">${postCards}</div>`,
        settings,
        extraCssPaths,
        extraJsPaths,
      }));
    }

    // Static HTML files uploaded directly
    for (const sh of collectedStaticHtml) {
      const safeP = U.sanitizeRelativePath(sh.name) || 'page.html';
      if (!files.has(safeP)) {
        addText(safeP, U.sanitizeContentHtml(sh.text));
        report.metrics.pages++;
      }
    }

    // Homepage (index.html)
    if (!files.has('index.html')) {
      const themedFront = hasThemeTemplates
        ? renderWithThemeTemplate('front', 'index.html', resolvedPages[0] || resolvedPosts[0] || null, resolvedPosts.slice(0, 6))
        : null;

      let homeBody = '';
      if (themedFront) {
        homeBody = themedFront;
        report.convertedFeatures.push('Reconstructed homepage from WordPress theme template hierarchy via static PHP AST');
      } else {
        const pageCards = resolvedPages.map((pg) => {
          const sn = (pg.excerpt || pg.contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 120);
          return `<article class="post-card"><h3><a href="./${pg.outPath}">${U.escHtml(pg.title)}</a></h3><p>${U.escHtml(sn || 'View converted static page.')}</p></article>`;
        }).join('\n');
        const recentPosts = resolvedPosts.slice(0, 6).map((po) => {
          const sn = (po.excerpt || po.contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 130);
          return `<article class="post-card"><div class="post-meta"><span>${U.escHtml(G.formatDateDisplay(po.date))}</span></div><h3><a href="./${po.outPath}">${U.escHtml(po.title)}</a></h3><p>${U.escHtml(sn)}</p></article>`;
        }).join('\n');

        const noContentNotice = !resolvedPages.length && !resolvedPosts.length && diagnostics.backendPhpExcluded.length > 0
          ? `<div class="hero"><h1>${U.escHtml(siteTitle)}</h1><p>Backend PHP logic files (${diagnostics.backendPhpExcluded.length}) were safely excluded from HTML output. Upload a WordPress WXR XML export, SQL dump, or frontend theme templates to populate site pages.</p></div>`
          : `<section class="hero"><h1>${U.escHtml(siteTitle)}</h1><p>${U.escHtml(siteDesc)}</p></section>`;

        homeBody = `
        ${noContentNotice}
        ${resolvedPages.length ? `<section style="margin-bottom:40px"><h2 class="section-title">Pages</h2><div class="post-grid">${pageCards}</div></section>` : ''}
        ${resolvedPosts.length ? `<section><h2 class="section-title">Latest Posts</h2><div class="post-grid">${recentPosts}</div></section>` : ''}
        `;
      }

      addText('index.html', G.buildHtmlDocument({
        filePath: 'index.html',
        pageTitle: siteTitle,
        siteTitle,
        metaDesc: siteDesc,
        canonicalUrl: siteUrl ? `${siteUrl}/` : '',
        navLinks,
        bodyHtml: homeBody,
        settings,
        extraCssPaths,
        extraJsPaths,
      }));
    }

    if (settings.generate404) {
      addText('404.html', G.buildHtmlDocument({
        filePath: '404.html',
        pageTitle: 'Page Not Found (404)',
        siteTitle,
        metaDesc: 'The requested page could not be found.',
        navLinks,
        bodyHtml: `<section class="hero" style="text-align:center"><h1>404 — Page Not Found</h1><p style="margin:0 auto 18px">The page you are looking for does not exist on this static site.</p><a class="wp-block-button__link" href="./index.html">Return to Homepage</a></section>`,
        settings,
        extraCssPaths,
        extraJsPaths,
      }));
    }

    const htmlPaths = Array.from(files.keys()).filter((p) => p.endsWith('.html'));
    if (settings.generateSitemap) addText('sitemap.xml', G.buildSitemapXml(siteUrl, htmlPaths));
    if (settings.generateRobots) addText('robots.txt', G.buildRobotsTxt(siteUrl));

    // Stage 5: Deduplicate diagnostics & run Pre-Preview HTML Validation + PHP Leakage Gate!
    emit('Stage 5/6: Running HTML validation & PHP leakage security gate...', 86);

    for (const u of diagnostics.unsupportedFunctions) {
      if (!report.unsupportedItems.some((x) => x.feature === u.name && x.detail.includes(u.file))) {
        report.unsupportedItems.push({ feature: u.name, detail: `${u.reason} (${u.file})` });
      }
    }
    for (const w of diagnostics.warnings) {
      report.warnings.push({ level: 'warn', category: 'Template Reconstruction', message: w });
    }
    if (diagnostics.parseErrors.length > 0) {
      report.warnings.push({
        level: 'warn',
        category: 'PHP Syntax Error',
        message: `Encountered ${diagnostics.parseErrors.length} PHP syntax error(s) during static parsing. Malformed PHP blocks were safely skipped with zero source leakage.`,
      });
    }
    if (diagnostics.missingContentFields.size > 0 && resolvedPages.length === 0 && resolvedPosts.length === 0) {
      report.warnings.push({
        level: 'info',
        category: 'Missing Source Data',
        message: `Theme templates call content functions (${Array.from(diagnostics.missingContentFields).join(', ')}), but no WordPress XML/SQL content export was supplied.`,
      });
    }

    report.missingMedia = Array.from(missingMediaSet);
    if (report.missingMedia.length > 0) {
      report.warnings.push({
        level: 'warn',
        category: 'Missing Media',
        message: `${report.missingMedia.length} remote asset URL(s) were not included in your upload. Supply them via Missing Media to bundle locally.`,
      });
    }

    const hasRealContent = resolvedPages.length > 0 || resolvedPosts.length > 0 || collectedStaticHtml.length > 0 || themeTemplateMap.size > 0;
    const validation = NS.HtmlValidator.validateProject(files, {
      hasRealContent,
      unsupportedCount: report.unsupportedItems.length,
      parseErrorCount: diagnostics.parseErrors.length,
    });

    report.validation = validation;
    report.metrics.totalFilesScanned = diagnostics.filesScanned;
    report.metrics.phpTemplatesDetected = diagnostics.phpTemplatesDetected.length;
    report.metrics.backendPhpExcluded = diagnostics.backendPhpExcluded.length;
    report.metrics.recognizedFunctionsCount = diagnostics.recognizedFunctions.size;
    report.metrics.unsupportedCount = report.unsupportedItems.length;
    report.metrics.avgConfidence = validation.avgConfidence;

    if (validation.hasPhpLeakage) {
      report.status = 'Failed — PHP leakage detected';
      report.previewBlocked = true;
      report.blockReason = `Validation blocked preview: detected raw PHP source in ${validation.phpLeaks.map((l) => `${l.file} (${l.pattern})`).join(', ')}.`;
    } else if (diagnostics.parseErrors.length > 0) {
      report.status = 'Partially converted';
    } else if (!hasRealContent && diagnostics.backendPhpExcluded.length > 0) {
      report.status = 'Missing source data';
    } else if (report.unsupportedItems.length > 0 || report.missingMedia.length > 0) {
      report.status = 'Partially converted';
    } else {
      report.status = 'Fully converted';
    }

    report.diagnostics = {
      filesScanned: diagnostics.filesScanned,
      fileClassifications: diagnostics.fileClassifications,
      phpTemplatesDetected: diagnostics.phpTemplatesDetected,
      backendPhpExcluded: diagnostics.backendPhpExcluded,
      backendJsExcluded: diagnostics.backendJsExcluded,
      enqueuedAssets: diagnostics.enqueuedAssets,
      recognizedFunctions: Array.from(diagnostics.recognizedFunctions),
      unsupportedFunctions: diagnostics.unsupportedFunctions,
      templateDependencies: diagnostics.templateDependencies,
      unresolvedTemplates: diagnostics.unresolvedTemplates,
      gutenbergBlocks: Array.from(diagnostics.gutenbergBlocks),
      pageBuilders: Array.from(diagnostics.pageBuilders),
      parseErrors: diagnostics.parseErrors,
      perPageConfidence: validation.perPage.map((p) => ({ file: p.filePath, confidence: p.confidence, issues: p.issues })),
    };

    emit('Stage 6/6: Packaging report & diagnostics...', 96);
    addText('CONVERSION-REPORT.md', buildMarkdownReport(report));
    emit('Conversion complete!', 100);

    return { files, report };
  }

  function buildMarkdownReport(report) {
    const m = report.metrics;
    const lines = [
      `# WordPress to HTML Conversion Report`,
      ``,
      `- **Project:** ${report.projectName}`,
      `- **Status:** ${report.status}`,
      `- **Average Conversion Confidence:** ${m.avgConfidence}%`,
      `- **PHP Leakage Validation:** ${report.validation?.hasPhpLeakage ? 'FAILED' : 'PASSED (0 PHP leaks)'}`,
      `- **Generated:** ${new Date().toISOString()}`,
      ``,
      `## Scan & Conversion Metrics`,
      `- Total files scanned: ${m.totalFilesScanned}`,
      `- Frontend PHP templates reconstructed: ${m.phpTemplatesDetected}`,
      `- Backend PHP files safely excluded: ${m.backendPhpExcluded}`,
      `- Pages generated: ${m.pages}`,
      `- Blog posts generated: ${m.posts}`,
      `- Images extracted: ${m.images}`,
      `- Fonts extracted: ${m.fonts}`,
      `- CSS files included: ${m.cssFiles}`,
      `- Frontend JS files included: ${m.jsFiles}`,
      `- WordPress functions recognised: ${m.recognizedFunctionsCount}`,
      `- Unsupported features identified: ${m.unsupportedCount}`,
      ``,
    ];
    if (report.diagnostics?.backendPhpExcluded?.length) {
      lines.push(`## Excluded Backend PHP Files`, ...report.diagnostics.backendPhpExcluded.map((b) => `- \`${b.path}\` — ${b.reason}`), ``);
    }
    if (report.unsupportedItems.length) {
      lines.push(`## Unsupported / Manual Implementation Required`, ...report.unsupportedItems.map((u) => `- **${u.feature}:** ${u.detail}`), ``);
    }
    if (report.warnings.length) {
      lines.push(`## Warnings`, ...report.warnings.map((w) => `- [${w.category}] ${w.message}`), ``);
    }
    if (report.diagnostics?.perPageConfidence?.length) {
      lines.push(`## Per-Page Confidence & Validation`, ...report.diagnostics.perPageConfidence.map((p) => `- \`${p.file}\`: **${p.confidence}%**${p.issues.length ? ` (${p.issues.map((i) => i.message).join('; ')})` : ''}`), ``);
    }
    return lines.join('\n');
  }

  NS.ConversionEngine = { convertProject, buildMarkdownReport };
})(typeof window !== 'undefined' ? window : globalThis);

(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  /**
   * Extract frontend stylesheet & script file references registered via
   * wp_enqueue_style / wp_enqueue_script / wp_register_style / wp_register_script
   * inside functions.php or backend setup files — strictly read-only from AST.
   */
  function extractEnqueuedAssetsFromAst(ast) {
    const enqueuedStyles = [];
    const enqueuedScripts = [];
    for (const call of ast.calls || []) {
      const low = String(call.name || '').toLowerCase();
      if (low === 'wp_enqueue_style' || low === 'wp_register_style') {
        const handle = call.args?.[0]?.value || call.args?.[0]?.strings?.[0] || 'style';
        const srcExpr = call.args?.[1];
        const pathHint = srcExpr?.value || (srcExpr?.strings || []).join('') || '';
        enqueuedStyles.push({ handle, pathHint, line: call.line });
      } else if (low === 'wp_enqueue_script' || low === 'wp_register_script') {
        const handle = call.args?.[0]?.value || call.args?.[0]?.strings?.[0] || 'script';
        const srcExpr = call.args?.[1];
        const pathHint = srcExpr?.value || (srcExpr?.strings || []).join('') || '';
        enqueuedScripts.push({ handle, pathHint, line: call.line });
      }
    }
    return { enqueuedStyles, enqueuedScripts };
  }

  /**
   * Rewrite relative url(...) asset references inside theme CSS files
   * to point cleanly to assets/images/ or assets/fonts/.
   */
  function rewriteCssAssetUrls(cssText, assetNameMap, fontNameMap, missingAssets) {
    return String(cssText || '').replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (full, q, rawUrl) => {
      const u = String(rawUrl || '').trim();
      if (!u || /^data:|^https?:\/\/|^#/i.test(u)) return full;
      const fname = u.split('/').pop().split('?')[0].split('#')[0].toLowerCase();
      if (assetNameMap.has(fname)) {
        // From assets/css/*.css -> ../images/filename
        const rel = assetNameMap.get(fname).replace(/^assets\//, '../');
        return `url("${rel}")`;
      }
      if (fontNameMap.has(fname)) {
        const rel = fontNameMap.get(fname).replace(/^assets\//, '../');
        return `url("${rel}")`;
      }
      if (fname && /\.(png|jpe?g|webp|gif|svg|woff2?|ttf|otf|eot)$/i.test(fname)) {
        missingAssets.add(u);
      }
      return full;
    });
  }

  /**
   * Resolve a template part or named header/footer inside the theme's template map.
   */
  function resolveTemplateKey(templateMap, baseName, variant = '') {
    const cleanVar = String(variant || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const candidates = [];
    if (cleanVar) {
      candidates.push(`${baseName}-${cleanVar}.php`);
      candidates.push(`${baseName}/${cleanVar}.php`);
    }
    candidates.push(`${baseName}.php`);

    for (const cand of candidates) {
      const low = cand.toLowerCase();
      if (templateMap.has(low)) return templateMap.get(low);
      // Match suffix inside theme root (e.g. "my-theme/template-parts/content.php")
      for (const [key, val] of templateMap.entries()) {
        if (key.endsWith(`/${low}`) || key === low) return val;
      }
    }
    return null;
  }

  /**
   * Evaluate a single AST CallExpression or EchoStatement inside a PHP template
   * using real WordPress site/post data. NEVER emits raw PHP code or function names!
   */
  function evaluateCallNode(callNode, ctx, renderTemplateFn, diagnostics) {
    const U = NS.Utils;
    const regInfo = NS.WpFunctionRegistry.lookupFunction(callNode.name);
    const low = String(callNode.name || '').toLowerCase();

    diagnostics.recognizedFunctions.add(`${callNode.name} (${regInfo.category})`);

    // Helper: extract first literal string argument
    const arg0 = callNode.args?.[0]?.value ?? callNode.args?.[0]?.strings?.[0] ?? '';
    const arg1 = callNode.args?.[1]?.value ?? callNode.args?.[1]?.strings?.[0] ?? '';

    const siteTitle = U.escHtml(ctx.siteTitle || 'My Website');
    const siteDesc = U.escHtml(ctx.siteDescription || '');
    const rootPrefix = ctx.rootPrefix || './';
    const post = ctx.currentPost || null;

    // 1. Site info (static_value)
    if (low === 'bloginfo' || low === 'get_bloginfo') {
      const key = String(arg0 || 'name').toLowerCase();
      if (key === 'description') return siteDesc;
      if (key === 'charset') return 'UTF-8';
      if (key === 'url' || key === 'wpurl') return `${rootPrefix}index.html`;
      if (key === 'stylesheet_url') return `${rootPrefix}assets/css/style.css`;
      return siteTitle;
    }
    if (low === 'home_url' || low === 'site_url') {
      const sub = String(arg0 || '').replace(/^\/+|\/+$/g, '');
      return sub ? `${rootPrefix}${sub}/index.html` : `${rootPrefix}index.html`;
    }
    if (low === 'get_template_directory_uri' || low === 'get_stylesheet_directory_uri' || low === 'get_theme_file_uri') {
      const sub = String(arg0 || '').replace(/^\/+/, '');
      return sub ? `${rootPrefix}assets/${sub}` : `${rootPrefix}assets`;
    }
    if (low === 'language_attributes') return 'lang="en"';
    if (low === 'body_class') return 'class="wp-static-body"';
    if (low === 'post_class') return 'class="wp-static-post"';
    if (low === 'wp_title' || low === 'wp_get_document_title') {
      return post ? `${U.escHtml(post.title)} | ${siteTitle}` : siteTitle;
    }
    if (['esc_html', 'esc_attr', 'esc_url', '__', '_e', 'esc_html__', 'esc_html_e', 'esc_attr__', 'esc_attr_e'].includes(low)) {
      // Only output safe literal text if explicitly passed as a string literal
      return arg0 ? U.escHtml(arg0) : '';
    }

    // 2. Content functions (database_dependent)
    if (low === 'the_title' || low === 'get_the_title') {
      if (post) return U.escHtml(post.title);
      diagnostics.missingContentFields.add('the_title()');
      return siteTitle;
    }
    if (low === 'the_content' || low === 'get_the_content') {
      if (post && post.contentHtml) return post.contentHtml;
      diagnostics.missingContentFields.add('the_content()');
      return '';
    }
    if (low === 'the_excerpt' || low === 'get_the_excerpt') {
      if (post && (post.excerpt || post.contentHtml)) {
        const txt = post.excerpt || post.contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
        return `<p>${U.escHtml(txt)}</p>`;
      }
      diagnostics.missingContentFields.add('the_excerpt()');
      return '';
    }
    if (low === 'the_permalink' || low === 'get_permalink') {
      return post?.outPath ? `${rootPrefix}${post.outPath}` : `${rootPrefix}index.html`;
    }
    if (low === 'the_post_thumbnail' || low === 'get_the_post_thumbnail') {
      if (post?.resolvedFeaturedImg) {
        return `<img src="${U.escHtml(post.resolvedFeaturedImg)}" alt="${U.escHtml(post.title || 'Featured image')}" class="wp-post-image" />`;
      }
      return '';
    }
    if (low === 'the_date' || low === 'get_the_date' || low === 'the_time') {
      return post?.date ? U.escHtml(NS.HtmlGenerator.formatDateDisplay(post.date)) : '';
    }
    if (low === 'the_author' || low === 'get_the_author') {
      return post?.author ? U.escHtml(post.author) : '';
    }
    if (low === 'the_category') {
      return post?.categories?.length ? post.categories.map((c) => `<span class="tag-chip">${U.escHtml(c)}</span>`).join(' ') : '';
    }
    if (low === 'the_tags') {
      return post?.tags?.length ? post.tags.map((t) => `<span class="tag-chip">${U.escHtml(t)}</span>`).join(' ') : '';
    }
    if (low === 'the_id' || low === 'get_the_id') {
      return post?.id ? U.escHtml(String(post.id)) : '';
    }
    if (low === 'have_posts' || low === 'the_post' || low === 'has_post_thumbnail' || low === 'has_custom_logo') {
      return '';
    }

    // 3. Template rendering functions (resolve template hierarchy + prevent duplicates & cycles)
    if (low === 'get_header') {
      if (ctx.includedSections.has('header')) return '';
      ctx.includedSections.add('header');
      const tpl = resolveTemplateKey(ctx.templateMap, 'header', arg0);
      if (tpl) {
        diagnostics.templateDependencies.push(`${ctx.currentTemplatePath} -> ${tpl.path}`);
        return renderTemplateFn(tpl, ctx, diagnostics);
      }
      diagnostics.unresolvedTemplates.push(`get_header(${arg0 || ''})`);
      return '';
    }
    if (low === 'get_footer') {
      if (ctx.includedSections.has('footer')) return '';
      ctx.includedSections.add('footer');
      const tpl = resolveTemplateKey(ctx.templateMap, 'footer', arg0);
      if (tpl) {
        diagnostics.templateDependencies.push(`${ctx.currentTemplatePath} -> ${tpl.path}`);
        return renderTemplateFn(tpl, ctx, diagnostics);
      }
      diagnostics.unresolvedTemplates.push(`get_footer(${arg0 || ''})`);
      return '';
    }
    if (low === 'get_sidebar') {
      if (ctx.includedSections.has(`sidebar:${arg0}`)) return '';
      ctx.includedSections.add(`sidebar:${arg0}`);
      const tpl = resolveTemplateKey(ctx.templateMap, 'sidebar', arg0);
      if (tpl) {
        diagnostics.templateDependencies.push(`${ctx.currentTemplatePath} -> ${tpl.path}`);
        return renderTemplateFn(tpl, ctx, diagnostics);
      }
      diagnostics.unsupportedFunctions.push({ name: 'get_sidebar()', file: ctx.currentTemplatePath, reason: 'Dynamic WordPress sidebar widget area' });
      return '';
    }
    if (low === 'get_template_part') {
      const slug = String(arg0 || '').replace(/^\/+/, '');
      const name = String(arg1 || '');
      const tpl = resolveTemplateKey(ctx.templateMap, slug, name);
      if (tpl) {
        diagnostics.templateDependencies.push(`${ctx.currentTemplatePath} -> ${tpl.path}`);
        return renderTemplateFn(tpl, ctx, diagnostics);
      }
      diagnostics.unresolvedTemplates.push(`get_template_part('${slug}'${name ? `, '${name}'` : ''})`);
      return '';
    }
    if (low === 'wp_nav_menu') {
      if (ctx.navHtml) return ctx.navHtml;
      diagnostics.warnings.push('Navigation menu data was not supplied in the export; generated fallback links.');
      return `<nav class="site-nav"><a href="${rootPrefix}index.html">Home</a></nav>`;
    }
    if (low === 'wp_head') {
      return ctx.headCssLinksHtml || '';
    }
    if (low === 'wp_footer') {
      return ctx.footerJsScriptsHtml || '';
    }
    if (low === 'wp_body_open' || low === 'the_custom_logo') {
      return '';
    }

    // 4. Backend-only, Dynamic, Unsupported or Unknown -> NEVER emit into HTML!
    if (regInfo.category === 'dynamic_functionality' || regInfo.category === 'unsupported') {
      diagnostics.unsupportedFunctions.push({
        name: `${callNode.name}()`,
        file: ctx.currentTemplatePath,
        reason: regInfo.desc,
      });
    } else if (regInfo.category === 'backend_only') {
      diagnostics.backendExcludedCalls.push({
        name: `${callNode.name}()`,
        file: ctx.currentTemplatePath,
        reason: regInfo.desc,
      });
    } else if (regInfo.category === 'unknown') {
      diagnostics.unsupportedFunctions.push({
        name: `${callNode.name}()`,
        file: ctx.currentTemplatePath,
        reason: 'Custom PHP function not mapped to static HTML',
      });
    }
    return '';
  }

  /**
   * Reconstruct clean static HTML by walking a parsed PHP Template AST.
   * Expands WordPress post loops (while have_posts() / the_post()) cleanly across
   * actual supplied posts when present, and prevents circular includes.
   */
  function renderTemplateAst(templateEntry, ctx, diagnostics) {
    if (!templateEntry || !templateEntry.ast) return '';

    // Circular include guard
    if (ctx.includeStack.has(templateEntry.path)) {
      diagnostics.warnings.push(`Prevented circular template include: ${templateEntry.path}`);
      return '';
    }

    const ast = templateEntry.ast;
    if (ast.parseErrors && ast.parseErrors.length) {
      ast.parseErrors.forEach((e) => {
        diagnostics.parseErrors.push({ file: templateEntry.path, line: e.line, message: e.message });
      });
    }

    const nextCtx = {
      ...ctx,
      currentTemplatePath: templateEntry.path,
      includeStack: new Set([...ctx.includeStack, templateEntry.path]),
    };

    const nodes = ast.nodes || [];
    const outputChunks = [];
    let i = 0;

    while (i < nodes.length) {
      const node = nodes[i];

      if (node.type === 'InlineHtml') {
        outputChunks.push(node.value);
        i++;
        continue;
      }

      if (node.type === 'PhpBlock') {
        // Detect WordPress loop start: while (have_posts()) ...
        const hasLoopStart = (node.statements || []).some(
          (s) => s.type === 'ControlStart' && s.kind === 'while' && /have_posts/i.test(s.condition || '')
        );

        if (hasLoopStart && Array.isArray(ctx.loopPosts) && ctx.loopPosts.length > 0) {
          // Find matching endwhile node index
          let endIdx = -1;
          for (let j = i + 1; j < nodes.length; j++) {
            if (nodes[j].type === 'PhpBlock' && (nodes[j].statements || []).some((s) => s.type === 'ControlEnd' && s.kind === 'endwhile')) {
              endIdx = j;
              break;
            }
          }
          if (endIdx > i) {
            const loopBodyNodes = nodes.slice(i + 1, endIdx);
            for (const postItem of ctx.loopPosts) {
              const postCtx = { ...nextCtx, currentPost: postItem };
              outputChunks.push(renderNodeList(loopBodyNodes, postCtx, diagnostics));
            }
            i = endIdx + 1;
            continue;
          }
        } else if (hasLoopStart && (!ctx.loopPosts || ctx.loopPosts.length === 0)) {
          diagnostics.warnings.push(`Template "${templateEntry.path}" contains a WordPress post loop, but no XML or SQL post data was supplied.`);
        }

        outputChunks.push(renderPhpBlock(node, nextCtx, diagnostics));
      }
      i++;
    }

    return outputChunks.join('');
  }

  function renderNodeList(nodeList, ctx, diagnostics) {
    const out = [];
    for (const n of nodeList) {
      if (n.type === 'InlineHtml') out.push(n.value);
      else if (n.type === 'PhpBlock') out.push(renderPhpBlock(n, ctx, diagnostics));
    }
    return out.join('');
  }

  function renderPhpBlock(blockNode, ctx, diagnostics) {
    const parts = [];
    for (const stmt of blockNode.statements || []) {
      if (stmt.type === 'ClassDeclaration' || stmt.type === 'FunctionDeclaration' || stmt.type === 'ReturnStatement') {
        // Never emit PHP declarations into HTML
        continue;
      }
      if (stmt.type === 'CallExpression') {
        parts.push(evaluateCallNode(stmt, ctx, renderTemplateAst, diagnostics));
      } else if (stmt.type === 'EchoStatement') {
        if (stmt.calls && stmt.calls.length) {
          // Evaluate calls inside echo (e.g. echo get_template_directory_uri() . '/logo.png')
          const firstCallVal = evaluateCallNode(stmt.calls[0], ctx, renderTemplateAst, diagnostics);
          const trailingStrs = (stmt.expr?.strings || []).filter((s) => !stmt.calls[0].args?.some((a) => a.value === s));
          if (firstCallVal) {
            parts.push(firstCallVal + (trailingStrs.length ? NS.Utils.escHtml(trailingStrs.join('')) : ''));
          }
        } else if (stmt.expr?.type === 'CallExpression') {
          parts.push(evaluateCallNode(stmt.expr, ctx, renderTemplateAst, diagnostics));
        } else if (stmt.expr?.type === 'StringLiteral') {
          parts.push(stmt.expr.value);
        }
      }
    }
    return parts.join('');
  }

  /**
   * Select the best WordPress template according to the WordPress Template Hierarchy.
   */
  function selectHierarchyTemplate(templateMap, pageKind) {
    const orderMap = {
      front: ['front-page.php', 'home.php', 'index.php'],
      page: ['page.php', 'singular.php', 'index.php'],
      single: ['single.php', 'singular.php', 'index.php'],
      archive: ['archive.php', 'home.php', 'index.php'],
      '404': ['404.php', 'index.php'],
    };
    const candidates = orderMap[pageKind] || ['index.php'];
    for (const c of candidates) {
      const found = resolveTemplateKey(templateMap, c.replace(/\.php$/, ''));
      if (found) return found;
    }
    return null;
  }

  NS.TemplateReconstructor = {
    extractEnqueuedAssetsFromAst,
    rewriteCssAssetUrls,
    resolveTemplateKey,
    renderTemplateAst,
    selectHierarchyTemplate,
  };
})(typeof window !== 'undefined' ? window : globalThis);

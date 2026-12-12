(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  /**
   * Parse comma-separated SQL VALUES tuples like ('val1', 2, 'it\'s ok'), ('a', NULL, 'b')
   * using safe read-only string scanning without executing any SQL.
   */
  function parseSqlValueTuples(valuesStr) {
    const rows = [];
    let i = 0;
    const len = valuesStr.length;

    while (i < len) {
      // Find start of tuple '('
      while (i < len && valuesStr[i] !== '(') i++;
      if (i >= len) break;
      i++; // skip '('

      const row = [];
      let field = '';
      let inQuote = false;
      let quoteChar = '';
      let isNullToken = false;

      while (i < len) {
        const ch = valuesStr[i];
        if (inQuote) {
          if (ch === '\\' && i + 1 < len) {
            const nxt = valuesStr[i + 1];
            if (nxt === 'n') field += '\n';
            else if (nxt === 'r') field += '\r';
            else if (nxt === 't') field += '\t';
            else field += nxt;
            i += 2;
            continue;
          }
          if (ch === quoteChar) {
            if (valuesStr[i + 1] === quoteChar) {
              field += quoteChar;
              i += 2;
              continue;
            }
            inQuote = false;
            i++;
            continue;
          }
          field += ch;
          i++;
        } else {
          if (ch === '\'' || ch === '"') {
            inQuote = true;
            quoteChar = ch;
            isNullToken = false;
            i++;
          } else if (ch === ',') {
            const trimmed = field.trim();
            row.push(isNullToken || trimmed.toUpperCase() === 'NULL' ? '' : trimmed);
            field = '';
            isNullToken = false;
            i++;
          } else if (ch === ')') {
            const trimmed = field.trim();
            row.push(isNullToken || trimmed.toUpperCase() === 'NULL' ? '' : trimmed);
            rows.push(row);
            i++;
            break;
          } else {
            field += ch;
            i++;
          }
        }
      }
    }
    return rows;
  }

  /**
   * Detect WordPress table prefix dynamically from CREATE TABLE / INSERT INTO statements.
   */
  function detectTablePrefix(sqlText) {
    const m = sqlText.match(/(?:CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?|INSERT\s+(?:IGNORE\s+)?INTO)\s+[`"\[]?([a-zA-Z0-9_]+?)(?:posts|options|postmeta|users)[`"\]]?/i);
    return m ? m[1] : 'wp_';
  }

  /**
   * Read-only WordPress SQL parser supporting *_options, *_users, *_posts, *_postmeta,
   * *_terms, *_term_taxonomy, and *_term_relationships with arbitrary prefixes.
   */
  function parseWordPressSql(rawSql) {
    const U = NS.Utils;
    const sql = String(rawSql || '');
    const prefix = detectTablePrefix(sql);
    const warnings = [];
    const unsupportedTables = new Set();

    const tables = {
      options: [],
      users: [],
      posts: [],
      postmeta: [],
      terms: [],
      term_taxonomy: [],
      term_relationships: [],
    };

    // Capture column lists from CREATE TABLE definitions when INSERT omits explicit columns
    const schemaCols = {};
    const createRe = /CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+[`"\[]?([a-zA-Z0-9_]+)[`"\]]?\s*\(([\s\S]*?)\)\s*(?:ENGINE|DEFAULT|;)/gi;
    let cm;
    while ((cm = createRe.exec(sql)) !== null) {
      const tblName = cm[1];
      const cols = [];
      for (const line of cm[2].split('\n')) {
        const colM = line.trim().match(/^[`"\[]?([a-zA-Z0-9_]+)[`"\]]?\s+(?:bigint|int|tinyint|smallint|mediumint|varchar|longtext|mediumtext|text|datetime|timestamp|decimal|float|double|char|enum)/i);
        if (colM && !/^(PRIMARY|KEY|UNIQUE|INDEX|CONSTRAINT|FULLTEXT)$/i.test(colM[1])) {
          cols.push(colM[1]);
        }
      }
      if (cols.length) schemaCols[tblName.toLowerCase()] = cols;
    }

    const defaultSchemas = {
      options: ['option_id', 'option_name', 'option_value', 'autoload'],
      users: ['ID', 'user_login', 'user_pass', 'user_nicename', 'user_email', 'user_url', 'user_registered', 'user_activation_key', 'user_status', 'display_name'],
      posts: ['ID', 'post_author', 'post_date', 'post_date_gmt', 'post_content', 'post_title', 'post_excerpt', 'post_status', 'comment_status', 'ping_status', 'post_password', 'post_name', 'to_ping', 'pinged', 'post_modified', 'post_modified_gmt', 'post_content_filtered', 'post_parent', 'guid', 'menu_order', 'post_type', 'post_mime_type', 'comment_count'],
      postmeta: ['meta_id', 'post_id', 'meta_key', 'meta_value'],
      terms: ['term_id', 'name', 'slug', 'term_group'],
      term_taxonomy: ['term_taxonomy_id', 'term_id', 'taxonomy', 'description', 'parent', 'count'],
      term_relationships: ['object_id', 'term_taxonomy_id', 'term_order'],
    };

    // Parse INSERT INTO statements safely (split on semicolons outside quotes via regex matcher)
    const insertRe = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"\[]?([a-zA-Z0-9_]+)[`"\]]?\s*(?:\(([^)]+)\))?\s*VALUES\s*([\s\S]*?);/gi;
    let im;
    while ((im = insertRe.exec(sql)) !== null) {
      const fullTbl = im[1];
      const lowTbl = fullTbl.toLowerCase();
      const lowPrefix = prefix.toLowerCase();
      const shortName = lowTbl.startsWith(lowPrefix) ? lowTbl.slice(lowPrefix.length) : lowTbl;

      if (!Object.prototype.hasOwnProperty.call(tables, shortName)) {
        unsupportedTables.add(fullTbl);
        continue;
      }

      const explicitCols = im[2]
        ? im[2].split(',').map((c) => c.trim().replace(/^[`"\[]|[`"\]]$/g, ''))
        : schemaCols[lowTbl] || defaultSchemas[shortName];

      const tuples = parseSqlValueTuples(im[3]);
      for (const tup of tuples) {
        const rec = {};
        explicitCols.forEach((col, idx) => {
          rec[col] = tup[idx] !== undefined ? tup[idx] : '';
        });
        tables[shortName].push(rec);
      }
    }

    // Build Site Options
    const optMap = {};
    for (const o of tables.options) {
      if (o.option_name) optMap[o.option_name] = o.option_value || '';
    }
    const siteTitle = optMap.blogname || 'WordPress SQL Site';
    const siteDescription = optMap.blogdescription || '';
    const siteUrl = (optMap.siteurl || optMap.home || '').replace(/\/+$/, '');

    // Users
    const usersMap = {};
    for (const u of tables.users) {
      if (u.ID) usersMap[String(u.ID)] = u.display_name || u.user_nicename || u.user_login || 'Admin';
    }

    // Terms & Taxonomies
    const termNameMap = {};
    for (const t of tables.terms) termNameMap[String(t.term_id)] = t.name || '';
    const taxMap = {};
    for (const tt of tables.term_taxonomy) {
      taxMap[String(tt.term_taxonomy_id)] = {
        taxonomy: tt.taxonomy || '',
        name: termNameMap[String(tt.term_id)] || '',
      };
    }
    const postTaxMap = {};
    for (const rel of tables.term_relationships) {
      const pid = String(rel.object_id);
      const tx = taxMap[String(rel.term_taxonomy_id)];
      if (!tx || !tx.name) continue;
      if (!postTaxMap[pid]) postTaxMap[pid] = { categories: [], tags: [] };
      if (tx.taxonomy === 'post_tag') postTaxMap[pid].tags.push(tx.name);
      else if (tx.taxonomy === 'category' && tx.name.toLowerCase() !== 'uncategorized') postTaxMap[pid].categories.push(tx.name);
    }

    // Postmeta grouped by post_id
    const metaByPost = {};
    for (const pm of tables.postmeta) {
      const pid = String(pm.post_id);
      if (!metaByPost[pid]) metaByPost[pid] = {};
      if (pm.meta_key) metaByPost[pid][pm.meta_key] = pm.meta_value || '';
    }

    // Separate Attachments, Posts, Pages
    const attachments = new Map();
    const mediaUrls = new Set();
    const shortcodes = new Set();

    for (const p of tables.posts) {
      if ((p.post_type || '').toLowerCase() === 'attachment') {
        const pid = String(p.ID);
        const url = p.guid || '';
        const meta = metaByPost[pid] || {};
        if (url) {
          attachments.set(pid, {
            id: pid,
            title: p.post_title || 'Image',
            url,
            filename: url.split('/').pop().split('?')[0] || `media-${pid}.jpg`,
            alt: meta._wp_attachment_image_alt || p.post_title || 'Image',
          });
          mediaUrls.add(url);
        }
      }
    }

    const pages = [];
    const posts = [];
    const customTypes = [];

    for (const p of tables.posts) {
      const pType = (p.post_type || 'post').toLowerCase();
      const pStatus = (p.post_status || 'publish').toLowerCase();
      if (pType === 'attachment' || pType === 'revision' || pType === 'nav_menu_item') continue;
      if (pStatus !== 'publish') continue;

      const pid = String(p.ID);
      const meta = metaByPost[pid] || {};
      const tax = postTaxMap[pid] || { categories: [], tags: [] };
      const rawContent = p.post_content || '';

      U.detectShortcodes(rawContent).forEach((s) => shortcodes.add(s));
      U.extractImageUrlsFromHtml(rawContent).forEach((u) => mediaUrls.add(u));

      const entry = {
        id: pid,
        type: pType,
        status: pStatus,
        title: p.post_title || 'Untitled',
        slug: p.post_name || U.slugify(p.post_title || 'page'),
        author: usersMap[String(p.post_author)] || 'Admin',
        date: p.post_date || '',
        permalink: p.guid || '',
        contentHtml: U.normalizeWpContentHtml(rawContent),
        excerpt: (p.post_excerpt || '').trim(),
        metaDescription: (meta._yoast_wpseo_metadesc || meta.rank_math_description || '').trim(),
        categories: tax.categories,
        tags: tax.tags,
        featuredImage: meta._thumbnail_id && attachments.has(String(meta._thumbnail_id)) ? attachments.get(String(meta._thumbnail_id)) : null,
      };

      if (pType === 'page') pages.push(entry);
      else if (pType === 'post') posts.push(entry);
      else customTypes.push(entry);
    }

    if (unsupportedTables.size > 0) {
      warnings.push({
        level: 'info',
        category: 'SQL Tables',
        message: `Parsed core WordPress tables using prefix "${prefix}". Skipped ${unsupportedTables.size} non-content/plugin table(s) safely (${Array.from(unsupportedTables).slice(0, 6).join(', ')}${unsupportedTables.size > 6 ? '...' : ''}).`,
      });
    }
    if (shortcodes.size > 0) {
      warnings.push({
        level: 'warn',
        category: 'Shortcodes',
        message: `Found ${shortcodes.size} shortcode(s) in SQL posts (${Array.from(shortcodes).map((s) => `[${s}]`).join(', ')}).`,
      });
    }

    return {
      format: 'sql',
      tablePrefix: prefix,
      siteTitle,
      siteUrl,
      siteDescription,
      pages,
      posts,
      customTypes,
      navItems: [],
      attachments: Array.from(attachments.values()),
      mediaUrls: Array.from(mediaUrls),
      shortcodes: Array.from(shortcodes),
      warnings,
    };
  }

  NS.SqlParser = { detectTablePrefix, parseWordPressSql };
})(typeof window !== 'undefined' ? window : globalThis);

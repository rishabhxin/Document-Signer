(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  function firstTagText(parent, localNames) {
    if (!parent) return '';
    const list = Array.isArray(localNames) ? localNames : [localNames];
    for (const child of parent.children || []) {
      const ln = (child.localName || child.nodeName.split(':').pop() || '').toLowerCase();
      if (list.includes(ln)) return (child.textContent || '').trim();
    }
    return '';
  }

  function directChildrenByLocal(parent, localName) {
    const out = [];
    const target = localName.toLowerCase();
    for (const child of parent.children || []) {
      const ln = (child.localName || child.nodeName.split(':').pop() || '').toLowerCase();
      if (ln === target) out.push(child);
    }
    return out;
  }

  /**
   * Parse a WordPress WXR (.xml) string safely (XXE entities stripped before DOMParser).
   * Returns structured site metadata, posts, pages, navItems, attachments, mediaUrls, and warnings.
   */
  function parseWxrXml(rawXml) {
    const U = NS.Utils;
    const cleaned = U.stripXmlEntities(String(rawXml || '').replace(/^\uFEFF/, ''));
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(cleaned, 'application/xml');

    const errNode = xmlDoc.querySelector('parsererror');
    if (errNode) {
      throw new Error(`Malformed XML document: ${(errNode.textContent || 'Syntax error').slice(0, 160)}`);
    }

    const channel = xmlDoc.getElementsByTagName('channel')[0];
    if (!channel) {
      throw new Error('Not a valid WordPress WXR export (missing <channel> element).');
    }

    const siteTitle = firstTagText(channel, 'title') || 'My WordPress Site';
    const siteUrl = (firstTagText(channel, ['base_site_url', 'base_blog_url', 'link']) || '').replace(/\/+$/, '');
    const siteDescription = firstTagText(channel, 'description') || '';
    const wxrVersion = firstTagText(channel, 'wxr_version') || '';

    // Parse Authors
    const authorsMap = {};
    for (const au of directChildrenByLocal(channel, 'author')) {
      const login = firstTagText(au, 'author_login');
      const display = firstTagText(au, 'author_display_name') || login;
      if (login) authorsMap[login] = display;
    }

    const items = directChildrenByLocal(channel, 'item');
    const attachments = new Map(); // post_id -> { id, title, url, filename, alt }
    const rawEntries = [];
    const navMenuItems = [];
    const warnings = [];
    const detectedShortcodes = new Set();
    const mediaUrls = new Set();

    for (const it of items) {
      const postId = firstTagText(it, 'post_id') || '';
      const postType = (firstTagText(it, 'post_type') || 'post').toLowerCase();
      const status = (firstTagText(it, 'status') || 'publish').toLowerCase();
      const title = firstTagText(it, 'title') || 'Untitled';
      const link = firstTagText(it, 'link') || '';
      const creator = firstTagText(it, 'creator') || '';
      const author = authorsMap[creator] || creator || 'Admin';
      const pubDate = firstTagText(it, ['post_date', 'pubdate']) || '';
      const slugRaw = firstTagText(it, 'post_name') || '';
      const parentId = firstTagText(it, 'post_parent') || '0';
      const menuOrder = Number(firstTagText(it, 'menu_order')) || 0;

      // content:encoded vs excerpt:encoded
      let rawContent = '';
      let rawExcerpt = '';
      for (const ch of it.children || []) {
        const full = (ch.nodeName || '').toLowerCase();
        const ln = (ch.localName || '').toLowerCase();
        if (full === 'content:encoded' || (ln === 'encoded' && full.startsWith('content'))) {
          rawContent = ch.textContent || '';
        } else if (full === 'excerpt:encoded' || (ln === 'encoded' && full.startsWith('excerpt'))) {
          rawExcerpt = ch.textContent || '';
        }
      }
      if (!rawContent) rawContent = firstTagText(it, 'description') || '';

      // Categories & Tags
      const categories = [];
      const tags = [];
      for (const cat of directChildrenByLocal(it, 'category')) {
        const dom = (cat.getAttribute('domain') || '').toLowerCase();
        const label = (cat.textContent || '').trim();
        if (!label) continue;
        if (dom === 'post_tag') tags.push(label);
        else if (dom === 'category' && label.toLowerCase() !== 'uncategorized') categories.push(label);
      }

      // Post Meta (featured image _thumbnail_id, SEO descriptions, nav menu targets, custom fields)
      const meta = {};
      for (const pm of directChildrenByLocal(it, 'postmeta')) {
        const mk = firstTagText(pm, 'meta_key');
        const mv = firstTagText(pm, 'meta_value');
        if (mk) meta[mk] = mv;
      }

      if (postType === 'attachment') {
        const attUrl = firstTagText(it, 'attachment_url') || firstTagText(it, 'guid') || link;
        if (attUrl) {
          const fname = attUrl.split('/').pop().split('?')[0] || `media-${postId}.jpg`;
          attachments.set(postId, {
            id: postId,
            title,
            url: attUrl,
            filename: fname,
            alt: meta._wp_attachment_image_alt || title,
          });
          mediaUrls.add(attUrl);
        }
        continue;
      }

      if (postType === 'nav_menu_item') {
        navMenuItems.push({
          id: postId,
          title: title !== 'Untitled' ? title : '',
          order: menuOrder,
          objectType: meta._menu_item_type || '',
          objectId: meta._menu_item_object_id || '',
          customUrl: meta._menu_item_url || '',
        });
        continue;
      }

      // Skip trash / auto-draft / revision / inherit records
      if (['trash', 'auto-draft', 'inherit'].includes(status) || postType === 'revision') continue;

      // Track shortcodes & media URLs inside content
      U.detectShortcodes(rawContent).forEach((sc) => detectedShortcodes.add(sc));
      U.extractImageUrlsFromHtml(rawContent).forEach((u) => mediaUrls.add(u));

      const seoDesc =
        meta._yoast_wpseo_metadesc ||
        meta.rank_math_description ||
        meta._aioseo_description ||
        '';

      rawEntries.push({
        id: postId,
        type: postType,
        status,
        title,
        slug: slugRaw || U.slugify(title, postType === 'page' ? 'page' : 'post'),
        parentId,
        menuOrder,
        author,
        date: pubDate,
        permalink: link,
        contentHtml: U.normalizeWpContentHtml(rawContent),
        excerpt: rawExcerpt.trim(),
        metaDescription: seoDesc.trim(),
        categories,
        tags,
        thumbnailId: meta._thumbnail_id || null,
        customFields: Object.fromEntries(
          Object.entries(meta).filter(([k]) => !k.startsWith('_'))
        ),
      });
    }

    // Resolve featured images from attachment map
    const posts = [];
    const pages = [];
    const customTypes = [];

    for (const entry of rawEntries) {
      if (entry.thumbnailId && attachments.has(entry.thumbnailId)) {
        entry.featuredImage = attachments.get(entry.thumbnailId);
      } else {
        entry.featuredImage = null;
      }

      if (entry.type === 'page') pages.push(entry);
      else if (entry.type === 'post') posts.push(entry);
      else customTypes.push(entry);
    }

    // Resolve navigation menu items
    const byId = new Map(rawEntries.map((e) => [e.id, e]));
    const navItems = navMenuItems
      .sort((a, b) => a.order - b.order)
      .map((ni) => {
        if (ni.objectType === 'custom' && ni.customUrl) {
          return { label: ni.title || ni.customUrl, url: ni.customUrl, targetId: null };
        }
        const linked = byId.get(ni.objectId);
        if (linked) {
          return { label: ni.title || linked.title, url: null, targetId: linked.id };
        }
        return null;
      })
      .filter(Boolean);

    if (detectedShortcodes.size > 0) {
      warnings.push({
        level: 'warn',
        category: 'Shortcodes',
        message: `Detected ${detectedShortcodes.size} WordPress shortcode(s) (${Array.from(detectedShortcodes).map((s) => `[${s}]`).join(', ')}). Dynamic shortcodes require manual static replacement.`,
      });
    }

    return {
      format: 'wxr',
      wxrVersion,
      siteTitle,
      siteUrl,
      siteDescription,
      pages,
      posts,
      customTypes,
      navItems,
      attachments: Array.from(attachments.values()),
      mediaUrls: Array.from(mediaUrls),
      shortcodes: Array.from(detectedShortcodes),
      warnings,
    };
  }

  NS.XmlParser = { parseWxrXml };
})(typeof window !== 'undefined' ? window : globalThis);

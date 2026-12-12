(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  const LIMITS = {
    maxFileBytes: 120 * 1024 * 1024,          // 120 MB per file browser safeguard
    maxTotalBytes: 220 * 1024 * 1024,         // 220 MB total workspace limit
    maxFiles: 250,                            // Allow uploading WXR + media folder assets
    maxZipEntries: 3500,                      // ZIP entry count limit (ZIP bomb protection)
    maxZipUncompressedBytes: 250 * 1024 * 1024, // 250 MB uncompressed ceiling
    processingTimeoutMs: 45000,               // Processing timeout safeguard
  };

  const ALLOWED_EXTENSIONS = new Set([
    'xml', 'zip', 'sql', 'php', 'html', 'htm', 'css', 'js', 'json',
    'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico', 'avif',
    'woff', 'woff2', 'ttf', 'otf', 'eot'
  ]);

  const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'ico', 'avif']);
  const FONT_EXTENSIONS = new Set(['woff', 'woff2', 'ttf', 'otf', 'eot']);

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getExt(filename) {
    const clean = String(filename || '').split(/[\\/]/).pop().split('?')[0].split('#')[0];
    const parts = clean.split('.');
    return parts.length > 1 ? parts.pop().toLowerCase() : '';
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escXml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Prevent path traversal (../, absolute paths, null bytes, Windows drive letters).
   * Returns normalized safe relative path or null if malicious.
   */
  function sanitizeRelativePath(rawPath) {
    if (!rawPath) return null;
    let p = String(rawPath).replace(/\\/g, '/').replace(/\x00/g, '').trim();
    p = p.replace(/^\/+/, '');
    if (/^[a-zA-Z]:/.test(p)) return null;
    const parts = [];
    for (const seg of p.split('/')) {
      if (!seg || seg === '.') continue;
      if (seg === '..') return null; // Reject path traversal explicitly
      parts.push(seg.replace(/[<>:"|?*]/g, '-'));
    }
    return parts.length ? parts.join('/') : null;
  }

  function slugify(text, fallback = 'page') {
    const raw = String(text || '').trim().toLowerCase();
    // Preserve Unicode letters & numbers while cleaning punctuation into clean URL slugs
    let slug = raw
      .normalize('NFKC')
      .replace(/[\s_]+/g, '-')
      .replace(/[^\p{L}\p{N}-]+/gu, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (!slug) slug = fallback;
    if (slug.length > 72) slug = slug.slice(0, 72).replace(/-$/, '');
    return slug || fallback;
  }

  function uniqueSlug(baseSlug, usedSet) {
    let candidate = baseSlug;
    let counter = 2;
    while (usedSet.has(candidate)) {
      candidate = `${baseSlug}-${counter++}`;
    }
    usedSet.add(candidate);
    return candidate;
  }

  /**
   * Compute relative prefix from a generated HTML file path (e.g. "blog/my-post/index.html")
   * back to the project root ("../../").
   */
  function rootPrefixForPath(filePath) {
    const clean = String(filePath || '').replace(/^\/+/, '');
    const depth = clean.split('/').length - 1;
    return depth > 0 ? '../'.repeat(depth) : './';
  }

  /**
   * File signature (magic bytes) verification so spoofed binaries are caught cleanly.
   */
  async function verifyFileSignature(file) {
    const ext = getExt(file.name);
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return { valid: false, error: `"${file.name}": Unsupported file format (.${ext || 'unknown'}).` };
    }
    if (file.size === 0) {
      return { valid: false, error: `"${file.name}" is empty (0 bytes).` };
    }
    if (file.size > LIMITS.maxFileBytes) {
      return { valid: false, error: `"${file.name}" (${formatBytes(file.size)}) exceeds the ${formatBytes(LIMITS.maxFileBytes)} per-file limit.` };
    }

    const headBuf = await file.slice(0, 512).arrayBuffer();
    const u8 = new Uint8Array(headBuf);

    if (ext === 'zip') {
      const isZip = u8.length >= 4 && u8[0] === 0x50 && u8[1] === 0x4B && (u8[2] === 0x03 || u8[2] === 0x05 || u8[2] === 0x07);
      if (!isZip) {
        return { valid: false, error: `"${file.name}" does not have a valid ZIP file signature (corrupt or renamed file).` };
      }
    } else if (ext === 'png') {
      const isPng = u8.length >= 4 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47;
      if (!isPng) return { valid: false, error: `"${file.name}" does not have a valid PNG signature.` };
    } else if (ext === 'jpg' || ext === 'jpeg') {
      const isJpg = u8.length >= 3 && u8[0] === 0xFF && u8[1] === 0xD8 && u8[2] === 0xFF;
      if (!isJpg) return { valid: false, error: `"${file.name}" does not have a valid JPEG signature.` };
    } else if (ext === 'xml') {
      const textHead = new TextDecoder('utf-8', { fatal: false }).decode(u8).replace(/^\uFEFF/, '').trim();
      if (!textHead.startsWith('<')) {
        return { valid: false, error: `"${file.name}" does not start with valid XML markup.` };
      }
    }

    return { valid: true, ext };
  }

  /**
   * Strip XML DOCTYPE / ENTITY declarations before DOMParser to neutralize XXE / entity expansion.
   */
  function stripXmlEntities(xmlStr) {
    return String(xmlStr || '')
      .replace(/<!DOCTYPE[\s\S]*?(?:\]>|>)/gi, '')
      .replace(/<!ENTITY[\s\S]*?>/gi, '');
  }

  /**
   * Sanitize untrusted HTML content extracted from WordPress posts, pages, or templates:
   * removes <script>, <iframe> with javascript:, <object>, <embed>, inline event handlers,
   * while preserving semantic typography, links, lists, tables, figures, images, and WP block classes.
   */
  function sanitizeContentHtml(rawHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${String(rawHtml || '')}</div>`, 'text/html');
    const rootEl = doc.body.firstElementChild || doc.body;

    rootEl.querySelectorAll('script, object, embed, applet, base, meta[http-equiv="refresh"]').forEach((el) => el.remove());

    rootEl.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const name = attr.name.toLowerCase();
        const val = String(attr.value || '').trim().toLowerCase();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if ((name === 'href' || name === 'src' || name === 'action') && (val.startsWith('javascript:') || val.startsWith('vbscript:') || val.startsWith('data:text/html'))) {
          el.removeAttribute(attr.name);
        }
      });
    });

    // Strip residual WordPress Gutenberg HTML comments cleanly while keeping content intact
    return rootEl.innerHTML.replace(/<!--\s*\/?wp:[\s\S]*?-->/g, '').trim();
  }

  /**
   * Convert WordPress wpautop-style double newlines into clean <p> blocks if raw post content
   * has no block-level HTML tags.
   */
  function normalizeWpContentHtml(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    const hasBlocks = /<(?:p|div|h[1-6]|ul|ol|table|blockquote|figure|section|article|pre)\b/i.test(str);
    if (hasBlocks) return sanitizeContentHtml(str);
    const paras = str
      .split(/\r?\n\s*\r?\n+/)
      .map((p) => `<p>${escHtml(p.trim()).replace(/\r?\n/g, '<br />')}</p>`)
      .join('\n');
    return sanitizeContentHtml(paras);
  }

  /**
   * Detect WordPress shortcodes ([contact-form-7 ...], [woocommerce_cart], [gallery], etc.)
   * so they are reported transparently instead of silently broken.
   */
  function detectShortcodes(text) {
    const found = new Set();
    const re = /\[([a-zA-Z_][a-zA-Z0-9_-]*)(?:\s+[^\]]*)?\]/g;
    let m;
    while ((m = re.exec(String(text || ''))) !== null) {
      const tag = m[1];
      if (!['caption', 'embed'].includes(tag.toLowerCase())) {
        found.add(tag);
      }
    }
    return Array.from(found);
  }

  /**
   * Extract all image URLs referenced inside HTML content.
   */
  function extractImageUrlsFromHtml(html) {
    const urls = [];
    const doc = new DOMParser().parseFromString(`<div>${String(html || '')}</div>`, 'text/html');
    doc.querySelectorAll('img[src]').forEach((im) => {
      const s = (im.getAttribute('src') || '').trim();
      if (s && !s.startsWith('data:')) urls.push(s);
    });
    return urls;
  }

  function guessMimeType(path) {
    const ext = getExt(path);
    const map = {
      html: 'text/html', htm: 'text/html', css: 'text/css', js: 'application/javascript',
      json: 'application/json', xml: 'application/xml', txt: 'text/plain', md: 'text/markdown',
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp',
      gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon', avif: 'image/avif',
      woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf',
    };
    return map[ext] || 'application/octet-stream';
  }

  NS.Utils = {
    LIMITS,
    ALLOWED_EXTENSIONS,
    IMAGE_EXTENSIONS,
    FONT_EXTENSIONS,
    formatBytes,
    getExt,
    escHtml,
    escXml,
    sanitizeRelativePath,
    slugify,
    uniqueSlug,
    rootPrefixForPath,
    verifyFileSignature,
    stripXmlEntities,
    sanitizeContentHtml,
    normalizeWpContentHtml,
    detectShortcodes,
    extractImageUrlsFromHtml,
    guessMimeType,
  };
})(typeof window !== 'undefined' ? window : globalThis);

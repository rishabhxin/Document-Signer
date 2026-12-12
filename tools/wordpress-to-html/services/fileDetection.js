(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  async function inspectUploadedFile(file, onProgress) {
    const U = NS.Utils;
    const sig = await U.verifyFileSignature(file);
    if (!sig.valid) {
      return { valid: false, error: sig.error };
    }

    const ext = sig.ext;

    if (ext === 'xml') {
      const text = await file.text();
      const parsed = NS.XmlParser.parseWxrXml(text);
      return {
        valid: true,
        file,
        parsed,
        detection: {
          type: 'wxr-xml',
          label: 'WordPress XML Export (WXR)',
          badge: 'WXR XML',
          explanation: `Detected ${parsed.pages.length} page(s), ${parsed.posts.length} post(s), and ${parsed.attachments.length} attachment reference(s) from "${parsed.siteTitle}". XML exports contain content and metadata — upload your media/theme files separately to bundle images or theme CSS.`,
        },
      };
    }

    if (ext === 'sql') {
      const text = await file.text();
      const parsed = NS.SqlParser.parseWordPressSql(text);
      return {
        valid: true,
        file,
        parsed,
        detection: {
          type: 'sql-dump',
          label: 'WordPress SQL Database Export',
          badge: 'SQL Dump',
          explanation: `Read-only parse detected table prefix "${parsed.tablePrefix}" with ${parsed.pages.length} published page(s) and ${parsed.posts.length} post(s). SQL is never executed.`,
        },
      };
    }

    if (ext === 'php') {
      const text = await file.text();
      const cls = NS.FileClassifier.classifyPhpFile(file.name, text);
      return {
        valid: true,
        file,
        parsed: { path: file.name, text, classification: cls },
        detection: {
          type: cls.role, // 'php_template' | 'php_backend' | 'php_config'
          label: cls.role === 'php_template'
            ? 'WordPress PHP Template'
            : cls.role === 'php_config'
              ? 'WordPress PHP Config (Excluded)'
              : 'WordPress Backend PHP Logic (Excluded)',
          badge: cls.role === 'php_template' ? 'PHP Template' : 'Backend PHP',
          explanation: cls.reason,
        },
      };
    }

    if (ext === 'zip') {
      const parsed = await NS.ZipParser.inspectZipArchive(file, onProgress);
      if (parsed.classification === 'backup-zip') {
        return {
          valid: true,
          file,
          parsed,
          detection: {
            type: 'backup-zip',
            label: 'WordPress Backup ZIP',
            badge: 'Backup ZIP',
            explanation: `Scanned ${parsed.totalFilesScanned} files: ${parsed.phpTemplates.length} frontend PHP template(s), ${parsed.phpBackendFiles.length} backend PHP file(s) excluded, ${parsed.sqlFiles.length} SQL dump(s), ${parsed.cssFiles.length} CSS, ${parsed.jsFrontendFiles.length} frontend JS, and ${parsed.images.length} image(s).`,
          },
        };
      }
      if (parsed.classification === 'theme-zip') {
        return {
          valid: true,
          file,
          parsed,
          detection: {
            type: 'theme-zip',
            label: 'WordPress Theme ZIP',
            badge: 'Theme ZIP',
            explanation: `Theme${parsed.themeMeta?.themeName ? ` "${parsed.themeMeta.themeName}"` : ''}: ${parsed.phpTemplates.length} frontend template(s) for AST reconstruction, ${parsed.phpBackendFiles.length} backend PHP file(s) excluded from HTML, ${parsed.cssFiles.length} CSS, ${parsed.jsFrontendFiles.length} frontend JS, ${parsed.images.length} image(s).`,
          },
        };
      }
      return {
        valid: true,
        file,
        parsed,
        detection: {
          type: 'static-zip',
          label: 'Static Website / Asset ZIP',
          badge: 'Asset ZIP',
          explanation: `Contains ${parsed.htmlFiles.length} HTML, ${parsed.cssFiles.length} CSS, ${parsed.jsFrontendFiles.length} JS, ${parsed.images.length} image(s), and ${parsed.fonts.length} font file(s).`,
        },
      };
    }

    if (ext === 'html' || ext === 'htm') {
      return { valid: true, file, parsed: null, detection: { type: 'static-html', label: 'Static HTML File', badge: 'HTML', explanation: 'Sanitised and included in your static website.' } };
    }
    if (ext === 'css') {
      return { valid: true, file, parsed: null, detection: { type: 'static-css', label: 'CSS Stylesheet', badge: 'CSS', explanation: 'Bundled under assets/css/ with asset URL rewriting.' } };
    }
    if (ext === 'js') {
      const text = await file.text();
      const jsCls = NS.FileClassifier.classifyJsFile(file.name, text);
      return {
        valid: true,
        file,
        parsed: { text, role: jsCls.role },
        detection: {
          type: jsCls.role,
          label: jsCls.role === 'js_frontend' ? 'Frontend JavaScript' : 'Backend / Admin JS (Excluded)',
          badge: jsCls.role === 'js_frontend' ? 'JS' : 'Admin JS',
          explanation: jsCls.reason,
        },
      };
    }
    if (U.IMAGE_EXTENSIONS.has(ext)) {
      return { valid: true, file, parsed: null, detection: { type: 'media-image', label: 'Media Image Asset', badge: ext.toUpperCase(), explanation: 'Bundled into assets/images/ and matched to XML/SQL references by filename.' } };
    }
    if (U.FONT_EXTENSIONS.has(ext)) {
      return { valid: true, file, parsed: null, detection: { type: 'media-font', label: 'Web Font Asset', badge: ext.toUpperCase(), explanation: 'Bundled into assets/fonts/.' } };
    }
    if (ext === 'json') {
      return { valid: true, file, parsed: null, detection: { type: 'static-json', label: 'JSON Config', badge: 'JSON', explanation: 'Detected JSON configuration file.' } };
    }

    return { valid: false, error: `"${file.name}": Unsupported file format.` };
  }

  NS.FileDetection = { inspectUploadedFile };
})(typeof window !== 'undefined' ? window : globalThis);

(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  /**
   * Safely inspect a ZIP File via JSZip with strict file classification:
   * - Distinguishes frontend PHP templates vs backend PHP classes/functions vs configs
   * - Preserves full relative paths so nested backend index.php never overwrites root index.php
   * - Enforces entry count limits, ZIP-bomb size ceilings, and path traversal protection
   */
  async function inspectZipArchive(file, onProgress) {
    if (!root.JSZip) throw new Error('JSZip library failed to load. Please refresh and try again.');
    const U = NS.Utils;
    const zip = await root.JSZip.loadAsync(await file.arrayBuffer());

    const rawEntries = Object.values(zip.files).filter((e) => !e.dir);
    if (rawEntries.length === 0) {
      throw new Error(`"${file.name}" contains no extractable files.`);
    }
    if (rawEntries.length > U.LIMITS.maxZipEntries) {
      throw new Error(`"${file.name}" has ${rawEntries.length} entries, exceeding the ${U.LIMITS.maxZipEntries}-file browser security limit.`);
    }

    const result = {
      fileName: file.name,
      classification: 'static-zip', // 'theme-zip' | 'backup-zip' | 'static-zip'
      totalFilesScanned: 0,
      themeMeta: null,
      phpTemplates: [],      // [{ path, relKey, templateKind, text, ast, reason }]
      phpBackendFiles: [],   // [{ path, text, ast, reason }]
      phpConfigFiles: [],    // [{ path, reason }]
      cssFiles: [],          // [{ path, name, text }]
      jsFrontendFiles: [],   // [{ path, name, text }]
      jsBackendFiles: [],    // [{ path, name, reason }]
      htmlFiles: [],         // [{ path, name, text }]
      sqlFiles: [],          // [{ path, name, text }]
      xmlFiles: [],          // [{ path, name, text }]
      images: [],            // [{ path, name, uint8, ext }]
      fonts: [],             // [{ path, name, uint8, ext }]
      fileClassifications: [], // Detailed diagnostics per file
      pluginsDetected: new Set(),
      themesDetected: new Set(),
      hasUploadsFolder: false,
      hasWpConfig: false,
      skippedTraversal: 0,
      totalUncompressed: 0,
    };

    let processed = 0;
    for (const entry of rawEntries) {
      processed++;
      if (processed % 40 === 0 && typeof onProgress === 'function') {
        onProgress(`Inspecting ZIP entries (${processed}/${rawEntries.length})...`);
        await new Promise((r) => setTimeout(r, 0));
      }

      if (entry.name.startsWith('__MACOSX/') || entry.name.endsWith('.DS_Store')) continue;

      const safePath = U.sanitizeRelativePath(entry.name);
      if (!safePath) {
        result.skippedTraversal++;
        continue;
      }

      result.totalFilesScanned++;
      const uncompSize = entry._data?.uncompressedSize || 0;
      result.totalUncompressed += uncompSize;
      if (result.totalUncompressed > U.LIMITS.maxZipUncompressedBytes) {
        throw new Error(`"${file.name}" exceeds the ${U.formatBytes(U.LIMITS.maxZipUncompressedBytes)} decompressed size safeguard (ZIP bomb protection).`);
      }

      const lower = safePath.toLowerCase();
      const base = safePath.split('/').pop();
      const lowerBase = base.toLowerCase();
      const ext = U.getExt(base);

      if (lower.includes('wp-content/uploads/')) result.hasUploadsFolder = true;
      if (lowerBase === 'wp-config.php') result.hasWpConfig = true;

      const plugM = safePath.match(/wp-content\/plugins\/([^/]+)\//i);
      if (plugM) result.pluginsDetected.add(plugM[1]);
      const thmM = safePath.match(/wp-content\/themes\/([^/]+)\//i);
      if (thmM) result.themesDetected.add(thmM[1]);

      if (/(?:^|\/)(?:wp-admin|wp-includes|node_modules|\.git)\//i.test(lower)) {
        result.fileClassifications.push({ path: safePath, role: 'wp_core_skipped', reason: 'WordPress core/vendor directory excluded' });
        continue;
      }

      if (lower.includes('wp-content/plugins/') && ext === 'php') {
        result.phpBackendFiles.push({ path: safePath, text: '', ast: null, reason: 'WordPress plugin PHP file (excluded from static output)' });
        result.fileClassifications.push({ path: safePath, role: 'php_backend', reason: 'WordPress plugin PHP file' });
        continue;
      }

      if (ext === 'php') {
        const text = await entry.async('string');
        const cls = NS.FileClassifier.classifyPhpFile(safePath, text);
        result.fileClassifications.push({ path: safePath, role: cls.role, reason: cls.reason });

        if (cls.role === 'php_template') {
          result.phpTemplates.push({
            path: safePath,
            baseName: lowerBase,
            templateKind: cls.templateKind,
            text,
            ast: cls.ast,
            reason: cls.reason,
          });
        } else if (cls.role === 'php_config') {
          result.phpConfigFiles.push({ path: safePath, text, ast: cls.ast, reason: cls.reason });
        } else {
          result.phpBackendFiles.push({ path: safePath, text, ast: cls.ast, reason: cls.reason });
        }
      } else if (ext === 'css') {
        const text = await entry.async('string');
        if (lowerBase === 'style.css' && !result.themeMeta) {
          const meta = NS.PhpAnalyzer.parseThemeStyleHeader(text);
          if (meta.themeName) result.themeMeta = meta;
        }
        result.cssFiles.push({ path: safePath, name: base, text });
        result.fileClassifications.push({ path: safePath, role: 'css_asset', reason: 'Stylesheet asset' });
      } else if (ext === 'js') {
        const text = await entry.async('string');
        const jsCls = NS.FileClassifier.classifyJsFile(safePath, text);
        result.fileClassifications.push({ path: safePath, role: jsCls.role, reason: jsCls.reason });
        if (jsCls.role === 'js_frontend' && !lower.includes('wp-content/plugins/')) {
          result.jsFrontendFiles.push({ path: safePath, name: base, text });
        } else {
          result.jsBackendFiles.push({ path: safePath, name: base, reason: jsCls.reason });
        }
      } else if (ext === 'html' || ext === 'htm') {
        const text = await entry.async('string');
        result.htmlFiles.push({ path: safePath, name: base, text });
        result.fileClassifications.push({ path: safePath, role: 'static_html', reason: 'Static HTML document' });
      } else if (ext === 'sql') {
        const text = await entry.async('string');
        result.sqlFiles.push({ path: safePath, name: base, text });
        result.fileClassifications.push({ path: safePath, role: 'content_sql', reason: 'SQL database dump' });
      } else if (ext === 'xml') {
        const text = await entry.async('string');
        result.xmlFiles.push({ path: safePath, name: base, text });
        result.fileClassifications.push({ path: safePath, role: 'content_wxr', reason: 'XML export file' });
      } else if (U.IMAGE_EXTENSIONS.has(ext)) {
        const u8 = await entry.async('uint8array');
        result.images.push({ path: safePath, name: base, uint8: u8, ext });
        result.fileClassifications.push({ path: safePath, role: 'image_asset', reason: 'Image asset' });
      } else if (U.FONT_EXTENSIONS.has(ext)) {
        const u8 = await entry.async('uint8array');
        result.fonts.push({ path: safePath, name: base, uint8: u8, ext });
        result.fileClassifications.push({ path: safePath, role: 'font_asset', reason: 'Font asset' });
      }
    }

    const isBackup =
      result.hasWpConfig ||
      result.hasUploadsFolder ||
      result.sqlFiles.length > 0 ||
      result.pluginsDetected.size > 0 ||
      result.themesDetected.size > 0;

    const isTheme =
      !isBackup &&
      (Boolean(result.themeMeta?.themeName) ||
        result.phpTemplates.length > 0 ||
        result.phpBackendFiles.some((f) => f.path.toLowerCase().endsWith('functions.php')));

    if (isBackup) result.classification = 'backup-zip';
    else if (isTheme) result.classification = 'theme-zip';
    else result.classification = 'static-zip';

    result.pluginsDetected = Array.from(result.pluginsDetected);
    result.themesDetected = Array.from(result.themesDetected);
    return result;
  }

  NS.ZipParser = { inspectZipArchive };
})(typeof window !== 'undefined' ? window : globalThis);

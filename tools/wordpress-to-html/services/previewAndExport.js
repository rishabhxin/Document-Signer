(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  function uint8ToDataUrl(u8, mime) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return `data:${mime};base64,${btoa(bin)}`;
  }

  /**
   * Build a self-contained HTML preview document for a generated page inside a
   * strict sandboxed iframe (sandbox="allow-scripts" WITHOUT allow-same-origin!).
   * Resolves local CSS and local image references inline and relays page navigation
   * clicks back to the parent frame via postMessage.
   */
  function buildSandboxedPreviewHtml(filesMap, targetHtmlPath) {
    const fileObj = filesMap.get(targetHtmlPath) || filesMap.get('index.html');
    if (!fileObj || fileObj.kind !== 'text') {
      return '<!doctype html><html><body style="font-family:sans-serif;padding:24px;color:#475569">Select an HTML page to preview.</body></html>';
    }

    const dir = targetHtmlPath.includes('/') ? targetHtmlPath.slice(0, targetHtmlPath.lastIndexOf('/') + 1) : '';
    const resolveRel = (rel) => {
      if (!rel || /^https?:\/\/|^data:|^mailto:|^tel:|^#/i.test(rel)) return null;
      const clean = rel.split('?')[0].split('#')[0];
      const parts = (dir + clean).split('/');
      const out = [];
      for (const p of parts) {
        if (!p || p === '.') continue;
        if (p === '..') out.pop();
        else out.push(p);
      }
      return out.join('/');
    };

    const doc = new DOMParser().parseFromString(fileObj.content, 'text/html');

    // Inline generated local CSS links
    doc.querySelectorAll('link[rel="stylesheet"][href]').forEach((lnk) => {
      const resolved = resolveRel(lnk.getAttribute('href'));
      const cssFile = resolved ? filesMap.get(resolved) : null;
      if (cssFile && cssFile.kind === 'text') {
        const st = doc.createElement('style');
        st.textContent = cssFile.content;
        lnk.replaceWith(st);
      }
    });

    // Inline local generated images as Data URLs
    doc.querySelectorAll('img[src]').forEach((im) => {
      const resolved = resolveRel(im.getAttribute('src'));
      const imgFile = resolved ? filesMap.get(resolved) : null;
      if (imgFile && imgFile.kind === 'binary') {
        im.setAttribute('src', uint8ToDataUrl(imgFile.uint8, imgFile.mime));
      }
    });

    // Strip untrusted external/uploaded <script> tags in preview (keep our safe nav bridge only)
    doc.querySelectorAll('script').forEach((s) => s.remove());

    // Inject isolated navigation bridge script (relays relative link clicks to parent preview switcher)
    const bridge = doc.createElement('script');
    bridge.textContent = `
      document.addEventListener('click', function (e) {
        var btn = e.target.closest('#siteNavToggle');
        if (btn) {
          var nav = document.getElementById('siteNav');
          if (nav) nav.classList.toggle('is-open');
          return;
        }
        var a = e.target.closest('a[href]');
        if (!a) return;
        var href = a.getAttribute('href') || '';
        if (!href || href.startsWith('#')) return;
        e.preventDefault();
        if (/^https?:\\/\\//i.test(href)) return;
        parent.postMessage({ type: 'wp2html-preview-nav', from: ${JSON.stringify(targetHtmlPath)}, href: href }, '*');
      });
    `;
    doc.body.appendChild(bridge);

    return '<!doctype html>\n' + doc.documentElement.outerHTML;
  }

  /**
   * Lightweight syntax highlighter for HTML, CSS, JS, XML & Markdown in Code Editor.
   */
  function highlightCode(code, filePath) {
    const U = NS.Utils;
    const ext = U.getExt(filePath);
    let escaped = U.escHtml(String(code || ''));

    if (ext === 'html' || ext === 'htm' || ext === 'xml') {
      escaped = escaped
        .replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="hl-cmt">$1</span>')
        .replace(/(&lt;\/?[a-zA-Z0-9:-]+)/g, '<span class="hl-tag">$1</span>')
        .replace(/(\s[a-zA-Z0-9:-]+)(=)(&quot;[^&]*?&quot;)/g, '<span class="hl-attr">$1</span>$2<span class="hl-str">$3</span>');
    } else if (ext === 'css') {
      escaped = escaped
        .replace(/(\/\*[\s\S]*?\*\/)/g, '<span class="hl-cmt">$1</span>')
        .replace(/([a-zA-Z-]+)(\s*:)/g, '<span class="hl-attr">$1</span>$2');
    } else if (ext === 'js' || ext === 'json') {
      escaped = escaped
        .replace(/(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/g, '<span class="hl-cmt">$1</span>')
        .replace(/\b(const|let|var|function|return|if|else|for|while|new|true|false|null)\b/g, '<span class="hl-tag">$1</span>');
    }
    return escaped;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /**
   * Export the complete converted static website into a deployment-ready ZIP archive.
   */
  async function exportProjectZip(filesMap, folderName) {
    if (!root.JSZip) throw new Error('JSZip not loaded.');
    const zip = new root.JSZip();
    const rootFolder = NS.Utils.slugify(folderName || 'my-website', 'my-website');

    for (const [relPath, fObj] of filesMap.entries()) {
      const fullPath = `${rootFolder}/${relPath}`;
      if (fObj.kind === 'binary') {
        zip.file(fullPath, fObj.uint8);
      } else {
        zip.file(fullPath, fObj.content);
      }
    }

    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
    const zipName = `${rootFolder}-html.zip`;
    downloadBlob(blob, zipName);
    return { zipName, size: blob.size };
  }

  NS.PreviewAndExport = {
    uint8ToDataUrl,
    buildSandboxedPreviewHtml,
    highlightCode,
    downloadBlob,
    exportProjectZip,
  };
})(typeof window !== 'undefined' ? window : globalThis);

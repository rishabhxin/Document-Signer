(() => {
  'use strict';

  const NS = window.OpenSignWpToHtml;
  if (!NS) return;
  const $ = (id) => document.getElementById(id);

  const state = {
    step: 1, // 1=Upload, 2=Detect & Configure, 3=Workspace/Preview/Report/Download
    uploads: [], // [{ id, file, detection, parsed }]
    settings: {
      projectName: 'my-website',
      siteTitle: '',
      siteDescription: '',
      includeImages: true,
      includeCss: true,
      includeResponsiveCss: true,
      preserveSuppliedCss: true,
      includeJs: true,
      includeSuppliedJs: true,
      preserveSlugs: true,
      generateSitemap: true,
      generateRobots: true,
      generate404: true,
    },
    customMediaMap: {}, // origUrl -> mappedUrlOrDataUrl
    convertedFiles: null, // Map<path, fileObj>
    report: null,
    activeFilePath: 'index.html',
    previewPagePath: 'index.html',
    previewDevice: 'desktop',
    codeEditMode: true,
    activeResultTab: 'workbench', // workbench | report | media
  };

  let uidSeq = 1;

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function showAlert(msg, tone = 'error') {
    const box = $('wpAlert');
    if (!box) return;
    box.dataset.tone = tone;
    $('wpAlertMsg').textContent = msg;
    box.hidden = false;
  }

  function clearAlert() {
    if ($('wpAlert')) $('wpAlert').hidden = true;
  }

  function totalUploadBytes() {
    return state.uploads.reduce((s, u) => s + (u.file?.size || 0), 0);
  }

  function updateStepper() {
    document.querySelectorAll('[data-step-pill]').forEach((el) => {
      const n = Number(el.dataset.stepPill);
      el.classList.toggle('is-active', n === state.step);
      el.classList.toggle('is-done', n < state.step);
    });
    $('wpUploadSection').hidden = state.step !== 1;
    $('wpConfigSection').hidden = state.step !== 2;
    $('wpResultSection').hidden = state.step !== 3;
  }

  /* ---------- 1. Upload & Automatic File Detection ---------- */
  async function ingestFiles(fileList) {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    clearAlert();

    const prog = $('wpProgressBox');
    prog.hidden = false;
    const setProg = (txt, pct) => {
      $('wpProgressLabel').textContent = txt;
      $('wpProgressPct').textContent = `${pct}%`;
      $('wpProgressFill').style.width = `${pct}%`;
    };

    const errors = [];
    let added = 0;

    for (let i = 0; i < incoming.length; i++) {
      const f = incoming[i];
      if (state.uploads.length >= NS.Utils.LIMITS.maxFiles) {
        errors.push(`Maximum ${NS.Utils.LIMITS.maxFiles} files per project reached.`);
        break;
      }
      if (totalUploadBytes() + f.size > NS.Utils.LIMITS.maxTotalBytes) {
        errors.push(`"${f.name}" exceeds the ${NS.Utils.formatBytes(NS.Utils.LIMITS.maxTotalBytes)} combined workspace limit.`);
        continue;
      }
      setProg(`Analysing "${f.name}" (${i + 1}/${incoming.length})...`, Math.round(((i + 0.5) / incoming.length) * 90));
      try {
        const res = await NS.FileDetection.inspectUploadedFile(f, (subMsg) => setProg(subMsg, 55));
        if (!res.valid) {
          errors.push(res.error);
          continue;
        }
        // Handle duplicate filenames safely
        const dupCount = state.uploads.filter((u) => u.file.name === f.name).length;
        state.uploads.push({
          id: `up_${Date.now()}_${uidSeq++}`,
          displayName: dupCount > 0 ? `${f.name} (${dupCount + 1})` : f.name,
          file: f,
          detection: res.detection,
          parsed: res.parsed,
        });
        added++;

        // Pre-populate project settings from detected site metadata
        if (res.parsed?.siteTitle && !state.settings.siteTitle) {
          state.settings.siteTitle = res.parsed.siteTitle;
          state.settings.projectName = NS.Utils.slugify(res.parsed.siteTitle, 'my-website');
        }
        if (res.parsed?.siteDescription && !state.settings.siteDescription) {
          state.settings.siteDescription = res.parsed.siteDescription;
        }
        if (res.parsed?.themeMeta?.themeName && !state.settings.siteTitle) {
          state.settings.siteTitle = res.parsed.themeMeta.themeName;
          state.settings.projectName = NS.Utils.slugify(res.parsed.themeMeta.themeName, 'my-theme');
        }
      } catch (err) {
        errors.push(`"${f.name}": ${err.message || 'Could not parse file.'}`);
      }
    }

    prog.hidden = true;

    if (errors.length) {
      showAlert(errors.slice(0, 3).join(' • ') + (errors.length > 3 ? ` (+${errors.length - 3} more)` : ''), added > 0 ? 'warn' : 'error');
    }

    if (state.uploads.length > 0) {
      if (state.step === 1) state.step = 2;
      syncSettingsInputs();
      renderDetectedFiles();
      updateStepper();
      if (added > 0) showToast(`Analysed ${added} file${added === 1 ? '' : 's'}.`);
    }
  }

  function syncSettingsInputs() {
    $('wpProjectName').value = state.settings.projectName;
    $('wpSiteTitle').value = state.settings.siteTitle;
    $('wpSiteDesc').value = state.settings.siteDescription;
    $('wpOptImages').checked = state.settings.includeImages;
    $('wpOptCss').checked = state.settings.includeCss;
    $('wpOptRespCss').checked = state.settings.includeResponsiveCss;
    $('wpOptThemeCss').checked = state.settings.preserveSuppliedCss;
    $('wpOptJs').checked = state.settings.includeJs;
    $('wpOptThemeJs').checked = state.settings.includeSuppliedJs;
    $('wpOptSlugs').checked = state.settings.preserveSlugs;
    $('wpOptSitemap').checked = state.settings.generateSitemap;
    $('wpOptRobots').checked = state.settings.generateRobots;
    $('wpOpt404').checked = state.settings.generate404;
  }

  function readSettingsInputs() {
    state.settings = {
      projectName: NS.Utils.slugify($('wpProjectName').value, 'my-website'),
      siteTitle: $('wpSiteTitle').value.trim(),
      siteDescription: $('wpSiteDesc').value.trim(),
      includeImages: $('wpOptImages').checked,
      includeCss: $('wpOptCss').checked,
      includeResponsiveCss: $('wpOptRespCss').checked,
      preserveSuppliedCss: $('wpOptThemeCss').checked,
      includeJs: $('wpOptJs').checked,
      includeSuppliedJs: $('wpOptThemeJs').checked,
      preserveSlugs: $('wpOptSlugs').checked,
      generateSitemap: $('wpOptSitemap').checked,
      generateRobots: $('wpOptRobots').checked,
      generate404: $('wpOpt404').checked,
    };
  }

  function renderDetectedFiles() {
    const ul = $('wpDetectedList');
    if (!ul) return;
    $('wpUploadSummary').textContent = `${state.uploads.length} file${state.uploads.length === 1 ? '' : 's'} · ${NS.Utils.formatBytes(totalUploadBytes())}`;
    ul.innerHTML = state.uploads.map((u) => `
      <li class="wp-file-item">
        <div class="wp-file-top">
          <div>
            <span class="wp-file-name">${NS.Utils.escHtml(u.displayName)}</span>
            <span style="font-size:11.5px;color:var(--muted);margin-left:6px">${NS.Utils.formatBytes(u.file.size)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px">
            <span class="wp-type-badge">${NS.Utils.escHtml(u.detection.badge)}</span>
            <button type="button" class="wp-mini-btn" data-rm-upload="${u.id}" aria-label="Remove ${NS.Utils.escHtml(u.displayName)}">&times;</button>
          </div>
        </div>
        <p class="wp-file-explain"><strong>${NS.Utils.escHtml(u.detection.label)}:</strong> ${NS.Utils.escHtml(u.detection.explanation)}</p>
      </li>
    `).join('');

    ul.querySelectorAll('[data-rm-upload]').forEach((b) => {
      b.addEventListener('click', () => {
        state.uploads = state.uploads.filter((x) => x.id !== b.dataset.rmUpload);
        if (!state.uploads.length) {
          state.step = 1;
          updateStepper();
        } else {
          renderDetectedFiles();
        }
      });
    });
  }

  /* ---------- 2. Run Conversion Engine ---------- */
  async function runConversion() {
    if (!state.uploads.length) {
      showAlert('Upload at least one WordPress file before converting.');
      return;
    }
    readSettingsInputs();
    clearAlert();

    const prog = $('wpProgressBox');
    prog.hidden = false;
    const setProg = (txt, pct) => {
      $('wpProgressLabel').textContent = txt;
      $('wpProgressPct').textContent = `${pct}%`;
      $('wpProgressFill').style.width = `${pct}%`;
    };

    try {
      const { files, report } = await NS.ConversionEngine.convertProject(
        state.uploads,
        state.settings,
        state.customMediaMap,
        setProg
      );
      state.convertedFiles = files;
      state.report = report;
      state.activeFilePath = files.has('index.html') ? 'index.html' : Array.from(files.keys())[0];
      state.previewPagePath = files.has('index.html') ? 'index.html' : Array.from(files.keys()).find((p) => p.endsWith('.html')) || 'index.html';
      state.step = 3;
      state.activeResultTab = 'workbench';
      prog.hidden = true;
      updateStepper();
      renderConversionResult();
      showToast('Conversion completed! Preview, edit code, or download your ZIP.');
    } catch (err) {
      prog.hidden = true;
      showAlert(err.message || 'Conversion failed. Your uploaded files and settings are preserved.');
    }
  }

  /* ---------- 3. Render Report, 3-Panel Workbench & Missing Media ---------- */
  function renderConversionResult() {
    const r = state.report;
    if (!r || !state.convertedFiles) return;

    const m = r.metrics;
    const chip = $('wpStatusChip');
    chip.textContent = r.status;
    chip.dataset.status = r.status;

    if ($('wpConfidenceChip')) {
      $('wpConfidenceChip').textContent = `Confidence: ${m.avgConfidence}%`;
    }
    if ($('wpDownloadZipBtn')) {
      $('wpDownloadZipBtn').disabled = Boolean(r.previewBlocked);
    }
    if (r.previewBlocked) {
      showAlert(r.blockReason || 'Conversion blocked: PHP source code leakage detected in generated HTML.', 'error');
    }

    $('wpMetricsRow').innerHTML = `
      <div class="wp-metric-card"><strong>${m.pages + m.posts}</strong><span>Pages &amp; Posts</span></div>
      <div class="wp-metric-card"><strong>${m.phpTemplatesDetected}</strong><span>PHP Templates</span></div>
      <div class="wp-metric-card"><strong>${m.backendPhpExcluded}</strong><span>Backend PHP Excluded</span></div>
      <div class="wp-metric-card"><strong>${m.images}</strong><span>Images Extracted</span></div>
      <div class="wp-metric-card"><strong>${m.cssFiles + m.jsFiles}</strong><span>CSS &amp; JS Files</span></div>
      <div class="wp-metric-card"><strong>${m.unsupportedCount}</strong><span>Unsupported Items</span></div>
    `;

    $('wpMissingTabBtn').textContent = `Missing Media (${r.missingMedia.length})`;

    document.querySelectorAll('[data-res-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.resTab === state.activeResultTab);
    });
    $('wpWorkbenchView').hidden = state.activeResultTab !== 'workbench';
    $('wpReportView').hidden = state.activeResultTab !== 'report';
    $('wpMediaView').hidden = state.activeResultTab !== 'media';

    renderFileExplorer();
    renderCodeEditor();
    renderPreviewPageSelector();
    renderSandboxedPreview();
    renderReportDetails();
    renderMissingMediaPanel();
    renderDiagnosticsPanel();
  }

  function renderFileExplorer() {
    const treeEl = $('wpFileTree');
    if (!treeEl || !state.convertedFiles) return;

    // Build nested folder tree object
    const rootTree = {};
    const paths = Array.from(state.convertedFiles.keys()).sort();
    for (const p of paths) {
      const segs = p.split('/');
      let cur = rootTree;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (i === segs.length - 1) {
          cur[s] = p;
        } else {
          if (!cur[s] || typeof cur[s] === 'string') cur[s] = {};
          cur = cur[s];
        }
      }
    }

    const renderNode = (obj) => {
      let html = '';
      const entries = Object.entries(obj).sort((a, b) => {
        const aDir = typeof a[1] === 'object';
        const bDir = typeof b[1] === 'object';
        if (aDir !== bDir) return aDir ? -1 : 1;
        return a[0].localeCompare(b[0]);
      });
      for (const [name, val] of entries) {
        if (typeof val === 'object') {
          html += `<details class="wp-tree-folder" open><summary>▸ ${NS.Utils.escHtml(name)}/</summary><div class="wp-tree-children">${renderNode(val)}</div></details>`;
        } else {
          const active = val === state.activeFilePath ? ' is-active' : '';
          html += `<button type="button" class="wp-tree-file${active}" data-open-file="${NS.Utils.escHtml(val)}" title="${NS.Utils.escHtml(val)}">${NS.Utils.escHtml(name)}</button>`;
        }
      }
      return html;
    };

    treeEl.innerHTML = renderNode(rootTree);
    treeEl.querySelectorAll('[data-open-file]').forEach((b) => {
      b.addEventListener('click', () => {
        state.activeFilePath = b.dataset.openFile;
        if (state.activeFilePath.endsWith('.html')) {
          state.previewPagePath = state.activeFilePath;
          renderPreviewPageSelector();
          renderSandboxedPreview();
        }
        renderFileExplorer();
        renderCodeEditor();
      });
    });
  }

  function renderCodeEditor() {
    const fObj = state.convertedFiles?.get(state.activeFilePath);
    $('wpActiveFileName').textContent = state.activeFilePath || 'No file';
    const stage = $('wpCodeStage');
    if (!fObj || !stage) return;

    if (fObj.kind === 'binary') {
      const isImg = fObj.mime.startsWith('image/');
      const previewUrl = isImg ? NS.PreviewAndExport.uint8ToDataUrl(fObj.uint8, fObj.mime) : '';
      stage.innerHTML = `
        <div class="wp-binary-preview">
          ${isImg ? `<img src="${previewUrl}" alt="${NS.Utils.escHtml(fObj.path)}" />` : ''}
          <strong>${NS.Utils.escHtml(fObj.path)}</strong>
          <span>${NS.Utils.escHtml(fObj.mime)} · ${NS.Utils.formatBytes(fObj.uint8.length)}</span>
        </div>
      `;
      return;
    }

    if (state.codeEditMode) {
      stage.innerHTML = `<textarea id="wpCodeTextarea" class="wp-code-textarea" spellcheck="false" aria-label="Edit generated code"></textarea>`;
      const ta = $('wpCodeTextarea');
      ta.value = fObj.content;
      ta.addEventListener('input', () => {
        fObj.content = ta.value;
      });
    } else {
      stage.innerHTML = `<pre class="wp-code-hl">${NS.PreviewAndExport.highlightCode(fObj.content, fObj.path)}</pre>`;
    }
  }

  function renderPreviewPageSelector() {
    const sel = $('wpPreviewPageSelect');
    if (!sel || !state.convertedFiles) return;
    const htmlPages = Array.from(state.convertedFiles.keys()).filter((p) => p.endsWith('.html')).sort();
    sel.innerHTML = htmlPages.map((p) => `<option value="${NS.Utils.escHtml(p)}"${p === state.previewPagePath ? ' selected' : ''}>${NS.Utils.escHtml(p)}</option>`).join('');
  }

  function renderSandboxedPreview() {
    const frame = $('wpPreviewFrame');
    const blockedBox = $('wpPreviewBlockedBox');
    if (!frame || !state.convertedFiles) return;

    // Live PHP leakage validation gate before rendering preview!
    const currentFile = state.convertedFiles.get(state.previewPagePath);
    const liveVal = currentFile && currentFile.kind === 'text'
      ? NS.HtmlValidator.validateGeneratedHtml(state.previewPagePath, currentFile.content, state.convertedFiles)
      : { passed: true, phpLeaks: [] };

    if (state.report?.previewBlocked || !liveVal.passed) {
      frame.hidden = true;
      if (blockedBox) {
        blockedBox.hidden = false;
        const leaks = (liveVal.phpLeaks?.length ? liveVal.phpLeaks : state.report?.validation?.phpLeaks || [])
          .map((l) => `${NS.Utils.escHtml(l.file)}: ${NS.Utils.escHtml(l.pattern)}`).join('<br/>');
        blockedBox.innerHTML = `<strong>Preview Blocked — PHP Source Leakage Detected</strong><p style="margin:0;font-size:13px">${leaks || 'Raw PHP source code was detected in the generated HTML.'}</p>`;
      }
      return;
    }

    if (blockedBox) blockedBox.hidden = true;
    frame.hidden = false;
    frame.dataset.device = state.previewDevice;
    frame.srcdoc = NS.PreviewAndExport.buildSandboxedPreviewHtml(state.convertedFiles, state.previewPagePath);
  }

  function renderDiagnosticsPanel() {
    const box = $('wpDiagContent');
    const d = state.report?.diagnostics;
    if (!box || !d) return;
    const U = NS.Utils;

    const clsRows = (d.fileClassifications || []).slice(0, 40).map((c) => `
      <tr><td><code>${U.escHtml(c.path)}</code></td><td><span class="wp-type-badge">${U.escHtml(c.role)}</span></td><td>${U.escHtml(c.reason)}</td></tr>
    `).join('');

    const confRows = (d.perPageConfidence || []).map((p) => `
      <tr><td><code>${U.escHtml(p.file)}</code></td><td><strong>${p.confidence}%</strong></td><td>${p.issues.length ? U.escHtml(p.issues.map((i) => i.message).join('; ')) : 'Passed all checks'}</td></tr>
    `).join('');

    box.innerHTML = `
      <div class="wp-detail-grid">
        <div class="wp-detail-card">
          <h3>Excluded Backend PHP (${d.backendPhpExcluded.length})</h3>
          ${d.backendPhpExcluded.length
            ? `<ul class="wp-detail-list">${d.backendPhpExcluded.slice(0, 20).map((b) => `<li><code>${U.escHtml(b.path)}</code> — ${U.escHtml(b.reason)}</li>`).join('')}</ul>`
            : '<p style="margin:0;font-size:12.5px;color:var(--muted)">No backend PHP files excluded.</p>'}
        </div>
        <div class="wp-detail-card">
          <h3>Recognised WP Functions (${d.recognizedFunctions.length}) &amp; Dependencies</h3>
          <p style="margin:0;font-size:12px;color:var(--muted)">${d.recognizedFunctions.length ? U.escHtml(d.recognizedFunctions.slice(0, 18).join(', ')) : 'None detected'}</p>
          ${d.templateDependencies.length ? `<p style="margin:6px 0 0;font-size:12px"><strong>Template Graph:</strong> ${U.escHtml(d.templateDependencies.join(' | '))}</p>` : ''}
          ${d.parseErrors.length ? `<p style="margin:6px 0 0;font-size:12px;color:#b42318"><strong>PHP Parse Errors:</strong> ${d.parseErrors.map((e) => `${U.escHtml(e.file)}:${e.line} ${U.escHtml(e.message)}`).join('; ')}</p>` : ''}
        </div>
      </div>
      ${confRows ? `<div style="overflow-x:auto"><table class="wp-diag-table"><thead><tr><th>Generated Page</th><th>Confidence</th><th>HTML &amp; Leakage Validation</th></tr></thead><tbody>${confRows}</tbody></table></div>` : ''}
      ${clsRows ? `<div style="overflow-x:auto"><table class="wp-diag-table"><thead><tr><th>Source File</th><th>Classification</th><th>Action</th></tr></thead><tbody>${clsRows}</tbody></table></div>` : ''}
    `;
  }

  function renderReportDetails() {
    const box = $('wpReportView');
    const r = state.report;
    if (!box || !r) return;

    const listOrEmpty = (arr, emptyMsg, fmt) =>
      arr.length ? `<ul class="wp-detail-list">${arr.map((x) => `<li>${fmt(x)}</li>`).join('')}</ul>` : `<p style="margin:0;font-size:13px;color:var(--muted)">${emptyMsg}</p>`;

    box.innerHTML = `
      <div class="wp-detail-grid">
        <div class="wp-detail-card">
          <h3>Converted Features</h3>
          ${listOrEmpty(r.convertedFeatures, 'Standard static pages, CSS, and JS generated cleanly.', (x) => NS.Utils.escHtml(x))}
        </div>
        <div class="wp-detail-card">
          <h3>Unsupported / Manual Implementation</h3>
          ${listOrEmpty(r.unsupportedItems, 'No unsupported dynamic WordPress functions detected.', (x) => `<strong>${NS.Utils.escHtml(x.feature)}:</strong> ${NS.Utils.escHtml(x.detail)}`)}
        </div>
        <div class="wp-detail-card">
          <h3>Warnings &amp; Recommendations</h3>
          ${listOrEmpty(r.warnings, 'No conversion warnings.', (w) => `<strong>[${NS.Utils.escHtml(w.category)}]</strong> ${NS.Utils.escHtml(w.message)}`)}
        </div>
        <div class="wp-detail-card">
          <h3>Static Hosting Notice</h3>
          <p style="margin:0;font-size:13px;line-height:1.6;color:var(--muted)">
            Your downloaded ZIP is ready for Vercel, Netlify, Cloudflare Pages, GitHub Pages, or cPanel static hosting. Dynamic WordPress features (user login, WooCommerce checkout, server-side PHP forms, and search) require static or third-party replacements.
          </p>
          <button type="button" class="btn" id="wpDlReportMdBtn" style="align-self:flex-start;min-height:36px;font-size:13px">Download Conversion Report (.md)</button>
        </div>
      </div>
    `;
    $('wpDlReportMdBtn')?.addEventListener('click', () => {
      const md = NS.ConversionEngine.buildMarkdownReport(r);
      NS.PreviewAndExport.downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${state.settings.projectName}-conversion-report.md`);
    });
  }

  function renderMissingMediaPanel() {
    const box = $('wpMediaView');
    const r = state.report;
    if (!box || !r) return;

    if (!r.missingMedia.length) {
      box.innerHTML = `<div class="wp-detail-card"><h3>All Media Resolved</h3><p style="margin:0;font-size:13px;color:var(--muted)">No missing external WordPress image URLs detected in this conversion.</p></div>`;
      return;
    }

    box.innerHTML = `
      <div class="wp-detail-card">
        <div class="wp-panel-head">
          <h3>Missing Remote Media (${r.missingMedia.length} URL${r.missingMedia.length === 1 ? '' : 's'})</h3>
          <label class="btn primary" for="wpAddMediaInput" style="min-height:36px;padding:0 14px;font-size:13px;cursor:pointer">
            Upload Missing Images &amp; Re-Convert
            <input type="file" id="wpAddMediaInput" class="sr-only" accept="image/*,.zip" multiple />
          </label>
        </div>
        <p style="margin:0;font-size:13px;color:var(--muted)">
          Open Sign never downloads remote media without your consent. Upload your local <code>wp-content/uploads</code> images (matched automatically by filename) or provide a replacement URL below:
        </p>
        <div style="display:flex;flex-direction:column;gap:8px;max-height:320px;overflow-y:auto">
          ${r.missingMedia.slice(0, 40).map((url, i) => `
            <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:center">
              <code style="font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${NS.Utils.escHtml(url)}">${NS.Utils.escHtml(url)}</code>
              <input type="url" class="wp-input" style="height:32px;font-size:12px" data-map-url="${NS.Utils.escHtml(url)}" value="${NS.Utils.escHtml(state.customMediaMap[url] || '')}" placeholder="Optional replacement URL (https://...)" />
            </div>
          `).join('')}
        </div>
        <button type="button" class="btn" id="wpApplyMediaMapBtn" style="align-self:flex-start;min-height:36px;font-size:13px">Apply URL Mappings &amp; Re-Convert</button>
      </div>
    `;

    $('wpAddMediaInput')?.addEventListener('change', async (e) => {
      const fs = e.target.files;
      e.target.value = '';
      if (fs?.length) {
        await ingestFiles(fs);
        await runConversion();
      }
    });
    $('wpApplyMediaMapBtn')?.addEventListener('click', async () => {
      box.querySelectorAll('[data-map-url]').forEach((inp) => {
        const val = inp.value.trim();
        if (val) state.customMediaMap[inp.dataset.mapUrl] = val;
      });
      await runConversion();
    });
  }

  /* ---------- Sample WordPress WXR XML for Instant Testing ---------- */
  function loadSampleWxr() {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:wp="http://wordpress.org/export/1.2/">
  <channel>
    <title>Northwind Studio</title>
    <link>https://northwind.example.com</link>
    <description>Design and engineering notes from a lean product studio.</description>
    <wp:wxr_version>1.2</wp:wxr_version>
    <wp:author><wp:author_login>ananya</wp:author_login><wp:author_display_name>Ananya Iyer</wp:author_display_name></wp:author>
    <item>
      <title>About Us</title>
      <link>https://northwind.example.com/about/</link>
      <dc:creator><![CDATA[ananya]]></dc:creator>
      <wp:post_id>10</wp:post_id>
      <wp:post_date>2026-10-04 09:30:00</wp:post_date>
      <wp:post_name>about</wp:post_name>
      <wp:status>publish</wp:status>
      <wp:post_type>page</wp:post_type>
      <content:encoded><![CDATA[<h2>Independent Product Studio</h2><p>We craft fast static web applications and editorial brand systems. Check out our <a href="https://northwind.example.com/migrating-to-static-html/">static migration guide</a>.</p><ul><li>Clean semantic HTML5</li><li>Zero database latency</li><li>Instant global CDN hosting</li></ul>]]></content:encoded>
    </item>
    <item>
      <title>Contact</title>
      <link>https://northwind.example.com/contact/</link>
      <dc:creator><![CDATA[ananya]]></dc:creator>
      <wp:post_id>11</wp:post_id>
      <wp:post_date>2026-10-05 10:00:00</wp:post_date>
      <wp:post_name>contact</wp:post_name>
      <wp:status>publish</wp:status>
      <wp:post_type>page</wp:post_type>
      <content:encoded><![CDATA[<p>Reach our team at hello@northwind.example.com.</p><p>[contact-form-7 id="42" title="Contact form 1"]</p>]]></content:encoded>
    </item>
    <item>
      <title>Migrating from WordPress to Static HTML</title>
      <link>https://northwind.example.com/migrating-to-static-html/</link>
      <dc:creator><![CDATA[ananya]]></dc:creator>
      <wp:post_id>21</wp:post_id>
      <wp:post_date>2026-11-18 14:15:00</wp:post_date>
      <wp:post_name>migrating-to-static-html</wp:post_name>
      <wp:status>publish</wp:status>
      <wp:post_type>post</wp:post_type>
      <category domain="category" nicename="engineering"><![CDATA[Engineering]]></category>
      <category domain="post_tag" nicename="static-site"><![CDATA[Static Site]]></category>
      <excerpt:encoded><![CDATA[Why exporting your WordPress posts into clean HTML, CSS and JS improves speed and security.]]></excerpt:encoded>
      <content:encoded><![CDATA[<p>Static sites eliminate PHP runtime overhead and database vulnerabilities while staying portable across any CDN.</p><table><thead><tr><th>Metric</th><th>WordPress</th><th>Static HTML</th></tr></thead><tbody><tr><td>Server Runtime</td><td>PHP + MySQL</td><td>None</td></tr><tr><td>Hosting Cost</td><td>Managed VPS</td><td>Free / Low-cost CDN</td></tr></tbody></table><blockquote>Keep your content portable, fast, and independent.</blockquote>]]></content:encoded>
    </item>
  </channel>
</rss>`;
    const file = new File([sampleXml], 'northwind-wordpress-export.xml', { type: 'application/xml' });
    ingestFiles([file]);
  }

  /* ---------- Event Wiring ---------- */
  function boot() {
    const fileInp = $('wpFileInput');
    const dz = $('wpDropzone');

    fileInp?.addEventListener('change', (e) => {
      if (e.target.files?.length) ingestFiles(e.target.files);
      e.target.value = '';
    });

    ['dragenter', 'dragover'].forEach((ev) => {
      dz?.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('is-dragover'); });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      dz?.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('is-dragover'); });
    });
    dz?.addEventListener('drop', (e) => {
      if (e.dataTransfer?.files?.length) ingestFiles(e.dataTransfer.files);
    });

    $('wpAlertClose')?.addEventListener('click', clearAlert);
    $('wpSampleXmlBtn')?.addEventListener('click', loadSampleWxr);
    $('wpAddMoreBtn')?.addEventListener('click', () => fileInp?.click());
    $('wpClearAllBtn')?.addEventListener('click', () => {
      state.uploads = [];
      state.convertedFiles = null;
      state.report = null;
      state.step = 1;
      clearAlert();
      updateStepper();
    });

    $('wpBackToUploadBtn')?.addEventListener('click', () => { state.step = 1; updateStepper(); });
    $('wpBackToConfigBtn')?.addEventListener('click', () => { state.step = 2; updateStepper(); });
    $('wpConvertBtn')?.addEventListener('click', runConversion);

    // Result tabs
    document.querySelectorAll('[data-res-tab]').forEach((b) => {
      b.addEventListener('click', () => {
        state.activeResultTab = b.dataset.resTab;
        renderConversionResult();
      });
    });

    // Code Editor toolbar actions
    $('wpToggleSyntaxBtn')?.addEventListener('click', () => {
      state.codeEditMode = !state.codeEditMode;
      $('wpToggleSyntaxBtn').textContent = state.codeEditMode ? 'Syntax View' : 'Edit Code';
      renderCodeEditor();
    });
    $('wpCopyCodeBtn')?.addEventListener('click', async () => {
      const f = state.convertedFiles?.get(state.activeFilePath);
      if (!f || f.kind !== 'text') return;
      try {
        await navigator.clipboard.writeText(f.content);
        showToast(`Copied ${f.path}`);
      } catch (_) {}
    });
    $('wpFindInCodeBtn')?.addEventListener('click', () => {
      const q = window.prompt('Search within current file:');
      const ta = $('wpCodeTextarea');
      if (!q || !ta) return;
      const idx = ta.value.toLowerCase().indexOf(q.toLowerCase());
      if (idx >= 0) {
        ta.focus();
        ta.setSelectionRange(idx, idx + q.length);
      } else {
        showToast(`"${q}" not found in ${state.activeFilePath}.`);
      }
    });
    $('wpDlSingleBtn')?.addEventListener('click', () => {
      const f = state.convertedFiles?.get(state.activeFilePath);
      if (!f) return;
      const blob = f.kind === 'binary' ? new Blob([f.uint8], { type: f.mime }) : new Blob([f.content], { type: `${f.mime};charset=utf-8` });
      NS.PreviewAndExport.downloadBlob(blob, f.path.split('/').pop());
    });
    $('wpRefreshPreviewBtn')?.addEventListener('click', () => {
      renderSandboxedPreview();
      showToast('Preview updated with your edits.');
    });

    // Preview Device & Page Switcher
    $('wpPreviewPageSelect')?.addEventListener('change', (e) => {
      state.previewPagePath = e.target.value;
      renderSandboxedPreview();
    });
    document.querySelectorAll('[data-pv-device]').forEach((b) => {
      b.addEventListener('click', () => {
        state.previewDevice = b.dataset.pvDevice;
        document.querySelectorAll('[data-pv-device]').forEach((x) => x.classList.toggle('is-active', x === b));
        renderSandboxedPreview();
      });
    });

    // Intercept relative links clicked inside sandboxed preview iframe
    window.addEventListener('message', (ev) => {
      if (ev.data?.type !== 'wp2html-preview-nav' || !state.convertedFiles) return;
      const from = String(ev.data.from || 'index.html');
      const href = String(ev.data.href || '');
      const dir = from.includes('/') ? from.slice(0, from.lastIndexOf('/') + 1) : '';
      const parts = (dir + href.split('?')[0].split('#')[0]).split('/');
      const out = [];
      for (const p of parts) {
        if (!p || p === '.') continue;
        if (p === '..') out.pop();
        else out.push(p);
      }
      const candidate = out.join('/');
      if (state.convertedFiles.has(candidate)) {
        state.previewPagePath = candidate;
        renderPreviewPageSelector();
        renderSandboxedPreview();
      } else if (state.convertedFiles.has(`${candidate}/index.html`)) {
        state.previewPagePath = `${candidate}/index.html`;
        renderPreviewPageSelector();
        renderSandboxedPreview();
      }
    });

    // Open Isolated Preview in New Tab
    $('wpOpenPreviewTabBtn')?.addEventListener('click', () => {
      if (!state.convertedFiles || state.report?.previewBlocked) {
        showAlert('Preview is blocked due to PHP leakage detection.');
        return;
      }
      const html = NS.PreviewAndExport.buildSandboxedPreviewHtml(state.convertedFiles, state.previewPagePath);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 15000);
    });

    // Download Detailed Developer Diagnostics JSON
    $('wpDlDiagnosticsJsonBtn')?.addEventListener('click', () => {
      if (!state.report?.diagnostics) return;
      const payload = JSON.stringify({
        projectName: state.report.projectName,
        status: state.report.status,
        metrics: state.report.metrics,
        validation: state.report.validation,
        diagnostics: state.report.diagnostics,
      }, null, 2);
      NS.PreviewAndExport.downloadBlob(new Blob([payload], { type: 'application/json' }), `${state.settings.projectName}-diagnostics.json`);
    });

    // Run All 8 Automated Regression Tests Live in Browser
    $('wpRunTestsBtn')?.addEventListener('click', async () => {
      const box = $('wpTestResultsBox');
      if (!box || !NS.RegressionSuite) return;
      box.hidden = false;
      box.innerHTML = '<p style="margin:0;font-size:13px;color:var(--muted)">Running 8 automated WordPress conversion regression tests...</p>';
      const results = await NS.RegressionSuite.runAllRegressionTests();
      const passedCount = results.filter((r) => r.passed).length;
      box.innerHTML = `<strong style="font-size:13.5px">Regression Suite: ${passedCount}/${results.length} Passed</strong>` +
        results.map((r) => `<div class="wp-test-item ${r.passed ? 'is-pass' : 'is-fail'}"><strong>${r.passed ? '✓ PASS' : '✗ FAIL'} — ${NS.Utils.escHtml(r.name)}</strong><span>${NS.Utils.escHtml(r.detail)}</span></div>`).join('');
      showToast(`Regression tests complete: ${passedCount}/${results.length} passed.`);
    });

    // Complete ZIP Download
    $('wpDownloadZipBtn')?.addEventListener('click', async () => {
      if (!state.convertedFiles) return;
      try {
        const res = await NS.PreviewAndExport.exportProjectZip(state.convertedFiles, state.settings.projectName);
        showToast(`Downloaded ${res.zipName} (${NS.Utils.formatBytes(res.size)})`);
      } catch (err) {
        showAlert(err.message || 'Could not generate ZIP archive.');
      }
    });

    // FAQ Accordion (14 items)
    document.querySelectorAll('.wp-faq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = $(btn.getAttribute('aria-controls'));
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        panel?.classList.toggle('is-open', open);
      });
    });

    updateStepper();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

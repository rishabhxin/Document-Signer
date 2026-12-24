(function (root) {
  'use strict';

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg) {
    root.OpenDocsApp?.toast?.(msg);
  }

  function applySavedDarkMode() {
    const cfg = root.OpenDocsStorage.getWorkspaceSettings();
    document.body.classList.toggle('od-dark', Boolean(cfg.darkMode));
  }

  function toggleDarkMode() {
    const next = !document.body.classList.contains('od-dark');
    document.body.classList.toggle('od-dark', next);
    root.OpenDocsStorage.saveWorkspaceSettings({ darkMode: next });
    toast(next ? 'Dark mode enabled.' : 'Light mode enabled.');
  }

  function openDiffModal(versionObj, currentHtml) {
    const oldText = root.OpenDocsStorage.stripHtml(versionObj.html || '');
    const curText = root.OpenDocsStorage.stripHtml(currentHtml || '');
    const diff = root.OpenDocsSmart.diffTextWords(oldText, curText);
    if ($('odDiffMeta')) {
      $('odDiffMeta').innerHTML = `Comparing <strong>${esc(versionObj.name || 'Saved Snapshot')}</strong> (${new Date(versionObj.savedAt).toLocaleString()}) &rarr; <strong>Current Draft</strong> &nbsp;&middot;&nbsp; <span style="color:#166534">+${diff.added} inserted</span> &nbsp;&middot;&nbsp; <span style="color:#991b1b">−${diff.removed} deleted</span>`;
    }
    if ($('odDiffBody')) {
      $('odDiffBody').innerHTML = diff.html || '<p style="color:var(--od-muted)">No text differences found between these versions.</p>';
    }
    $('odDiffDialog')?.showModal();
  }

  function openVariablesModal() {
    const doc = root.OpenDocsEditor?.getCurrentDoc?.();
    const surf = $('odEditorSurface');
    if (!doc || !surf) return;
    const detected = root.OpenDocsSmart.extractVariables(surf.innerHTML);
    const allVars = Array.from(new Set([...detected, ...root.OpenDocsSmart.DEFAULT_VARS]));
    const saved = doc.variables || {};
    const listEl = $('odVarsList');
    if (!listEl) return;

    listEl.innerHTML = allVars.map((v) => `
      <div class="od-field" style="margin-bottom:8px">
        <label>{{${esc(v)}}} ${detected.includes(v) ? '<span class="od-chip">In document</span>' : ''}</label>
        <div style="display:flex;gap:6px">
          <input type="text" class="od-input" data-var-inp="${esc(v)}" value="${esc(saved[v] || (v === 'date' ? new Date().toLocaleDateString() : ''))}" placeholder="Enter value for {{${esc(v)}}}..." />
          <button type="button" class="od-btn od-btn-sm" data-var-ins="${esc(v)}">Insert</button>
        </div>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-var-ins]').forEach((b) => {
      b.addEventListener('click', () => {
        $('odVarsDialog').close();
        root.OpenDocsEditor.insertHtmlAtCursor(`{{${b.dataset.varIns}}}`);
        toast(`Inserted {{${b.dataset.varIns}}}`);
      });
    });

    $('odVarsDialog')?.showModal();
  }

  function openBlocksModal() {
    const list = root.OpenDocsStorage.getReusableBlocks();
    const box = $('odBlocksList');
    if (!box) return;
    box.innerHTML = list.map((b) => `
      <div style="padding:10px 12px;border:1px solid var(--od-border);border-radius:11px;background:var(--od-canvas);display:flex;align-items:center;justify-content:space-between;gap:10px">
        <div style="min-width:0">
          <strong style="font-size:13.5px;display:block">${esc(b.name)}</strong>
          <span style="font-size:11.5px;color:var(--od-muted)">${esc(root.OpenDocsStorage.stripHtml(b.html).slice(0, 72))}</span>
        </div>
        <div style="display:flex;gap:5px;flex-shrink:0">
          <button type="button" class="od-btn od-btn-sm od-btn-primary" data-blk-ins="${esc(b.id)}">Insert</button>
          <button type="button" class="od-btn od-btn-sm od-btn-danger" data-blk-del="${esc(b.id)}">&times;</button>
        </div>
      </div>
    `).join('');

    box.querySelectorAll('[data-blk-ins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const blk = list.find((x) => x.id === btn.dataset.blkIns);
        if (!blk) return;
        $('odBlocksDialog').close();
        root.OpenDocsEditor.insertHtmlAtCursor(blk.html + '<p></p>');
        toast(`Inserted "${blk.name}".`);
      });
    });
    box.querySelectorAll('[data-blk-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        root.OpenDocsStorage.deleteReusableBlock(btn.dataset.blkDel);
        openBlocksModal();
      });
    });
    $('odBlocksDialog')?.showModal();
  }

  function promptInsertChart() {
    const title = window.prompt('Chart title:', 'Quarterly Revenue (INR Lakhs)');
    if (title === null) return;
    const raw = window.prompt('Enter Label:Value pairs separated by commas:', 'Q1:24, Q2:38, Q3:46, Q4:62');
    if (!raw) return;
    const pairs = raw.split(',').map((seg) => {
      const [l, v] = seg.split(':');
      return { label: (l || '').trim(), value: parseFloat(v) };
    });
    const html = root.OpenDocsSmart.buildChartBlockHtml(title, pairs);
    if (html) {
      root.OpenDocsEditor.insertHtmlAtCursor(html);
      toast('Inserted data chart block.');
    }
  }

  let pendingAssistantHtml = '';

  function openAssistantModal() {
    pendingAssistantHtml = '';
    if ($('odAssistOutput')) $('odAssistOutput').innerHTML = '<p style="margin:0;font-size:12.5px;color:var(--od-muted)">Select an action above. Analysis runs 100% locally in your browser — your private document is never sent to external AI servers.</p>';
    if ($('odAssistAcceptBtn')) $('odAssistAcceptBtn').hidden = true;
    $('odAssistantDialog')?.showModal();
  }

  function openSendSignModal() {
    const doc = root.OpenDocsEditor?.getCurrentDoc?.();
    if (!doc) return;
    const signing = doc.signing || { status: 'Draft', recipients: [], fields: ['Signature', 'Date'] };
    if ($('odSignDocName')) $('odSignDocName').textContent = doc.title || 'Untitled document';
    if ($('odSignStatusSel')) $('odSignStatusSel').value = signing.status || 'Draft';
    if ($('odSignRecipName')) $('odSignRecipName').value = signing.recipients?.[0]?.name || '';
    if ($('odSignRecipEmail')) $('odSignRecipEmail').value = signing.recipients?.[0]?.contact || '';
    document.querySelectorAll('[data-sign-field]').forEach((cb) => {
      cb.checked = (signing.fields || ['Signature', 'Date']).includes(cb.dataset.signField);
    });
    $('odSendSignDialog')?.showModal();
  }

  /* ---------- Slash Commands (/) ---------- */
  let slashOpen = false;
  let slashQuery = '';
  let slashIdx = 0;
  let slashRange = null;

  function closeSlashMenu() {
    slashOpen = false;
    slashQuery = '';
    if ($('odSlashMenu')) $('odSlashMenu').hidden = true;
  }

  function executeSlashCommand(cmdId) {
    const surf = $('odEditorSurface');
    if (surf && slashRange) {
      try {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(slashRange);
        const node = slashRange.startContainer;
        if (node && node.nodeType === 3) {
          const txt = node.nodeValue || '';
          const slashPos = txt.lastIndexOf('/', slashRange.startOffset);
          if (slashPos >= 0) {
            const delRange = document.createRange();
            delRange.setStart(node, slashPos);
            delRange.setEnd(node, slashRange.startOffset);
            sel.removeAllRanges();
            sel.addRange(delRange);
            document.execCommand('delete');
          }
        }
      } catch (_) {}
    }
    closeSlashMenu();

    const ed = root.OpenDocsEditor;
    if (cmdId === 'h1') ed.exec('formatBlock', '<h1>');
    else if (cmdId === 'h2') ed.exec('formatBlock', '<h2>');
    else if (cmdId === 'h3') ed.exec('formatBlock', '<h3>');
    else if (cmdId === 'paragraph') ed.exec('formatBlock', '<p>');
    else if (cmdId === 'table') ed.insertHtmlAtCursor('<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td>Cell 1</td><td>Cell 2</td><td>Cell 3</td></tr><tr><td>Cell 4</td><td>Cell 5</td><td>Cell 6</td></tr></tbody></table><p></p>');
    else if (cmdId === 'image') $('odImgFileInput')?.click();
    else if (cmdId === 'checklist') ed.insertHtmlAtCursor('<ul class="od-checklist"><li><input type="checkbox" /> <span>Task item 1</span></li><li><input type="checkbox" /> <span>Task item 2</span></li></ul><p></p>');
    else if (cmdId === 'quote') ed.exec('formatBlock', '<blockquote>');
    else if (cmdId === 'callout') ed.insertHtmlAtCursor('<div class="od-callout"><strong>Note:</strong> Highlight key context here.</div><p></p>');
    else if (cmdId === 'code') ed.insertHtmlAtCursor('<pre>// Code snippet\nconst status = "ready";</pre><p></p>');
    else if (cmdId === 'divider') ed.insertHtmlAtCursor('<hr /><p></p>');
    else if (cmdId === 'equation') {
      const eq = window.prompt('Enter equation:', 'E = mc²');
      if (eq) ed.insertHtmlAtCursor(`<p style="text-align:center;font-family:Georgia,serif;font-style:italic;font-size:16px">${esc(eq)}</p>`);
    } else if (cmdId === 'toc') ed.insertHtmlAtCursor(root.OpenDocsSmart.buildTocHtml($('odEditorSurface')));
    else if (cmdId === 'chart') promptInsertChart();
    else if (cmdId === 'variable') openVariablesModal();
    else if (cmdId === 'cover') ed.insertHtmlAtCursor(`<div class="od-cover-block"><h1>${esc(ed.getCurrentDoc()?.title || 'Cover Title')}</h1><p class="od-subtitle">Prepared for {{company}} · {{date}}</p></div><div class="od-page-break" contenteditable="false">Page Break</div><p></p>`);
    else if (cmdId === 'pagebreak') ed.insertHtmlAtCursor('<div class="od-page-break" contenteditable="false">Page Break</div><p></p>');
  }

  function renderSlashMenu() {
    const menu = $('odSlashMenu');
    if (!menu) return;
    const q = slashQuery.toLowerCase();
    const list = root.OpenDocsSmart.SLASH_COMMANDS.filter((c) =>
      c.cmd.includes(q) || c.label.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
    );
    if (!list.length) { closeSlashMenu(); return; }
    slashIdx = Math.min(slashIdx, list.length - 1);

    menu.innerHTML = list.map((c, i) => `
      <button type="button" class="od-slash-item${i === slashIdx ? ' is-selected' : ''}" data-slash-id="${c.id}">
        <span class="od-slash-ic">${esc(c.icon)}</span>
        <span class="od-slash-meta"><strong>${esc(c.label)}</strong><span>${esc(c.cmd)} · ${esc(c.desc)}</span></span>
      </button>
    `).join('');

    menu.querySelectorAll('[data-slash-id]').forEach((b) => {
      b.addEventListener('mousedown', (e) => { e.preventDefault(); executeSlashCommand(b.dataset.slashId); });
    });

    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        const top = Math.min(window.innerHeight - 320, Math.max(68, rect.bottom + 8));
        const left = Math.min(window.innerWidth - 310, Math.max(12, rect.left));
        menu.style.top = `${top}px`;
        menu.style.left = `${left}px`;
      }
    } catch (_) {}
    menu.hidden = false;
  }

  /* ---------- Mobile Editor Contextual Bottom Sheet ---------- */
  let savedMobileRange = null;
  let activeMobSheet = null;

  function captureEditorSelection() {
    const sel = window.getSelection();
    const surf = $('odEditorSurface');
    if (sel && sel.rangeCount && surf && surf.contains(sel.anchorNode)) {
      savedMobileRange = sel.getRangeAt(0).cloneRange();
    }
  }

  function restoreEditorSelection() {
    const surf = $('odEditorSurface');
    if (!surf) return;
    surf.focus();
    if (savedMobileRange) {
      try {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(savedMobileRange);
      } catch (_) {}
    }
  }

  function closeMobSheet() {
    const wasOpen = Boolean($('odMobSheet') && !$('odMobSheet').hidden);
    activeMobSheet = null;
    if ($('odMobSheet')) $('odMobSheet').hidden = true;
    if ($('odMobSheetBackdrop')) $('odMobSheetBackdrop').hidden = true;
    document.querySelectorAll('[data-mob-ed]').forEach((b) => b.classList.remove('is-active'));
  }

  function openMobSheet(kind) {
    captureEditorSelection();
    const sheet = $('odMobSheet');
    const body = $('odMobSheetBody');
    const title = $('odMobSheetTitle');
    if (!sheet || !body) return;

    if (activeMobSheet === kind && !sheet.hidden) { closeMobSheet(); return; }
    activeMobSheet = kind;
    document.querySelectorAll('[data-mob-ed]').forEach((b) => b.classList.toggle('is-active', b.dataset.mobEd === kind));

    if (kind === 'text') {
      title.textContent = 'Text Formatting';
      body.innerHTML = `
        <div class="od-mob-sheet-grid">
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="bold"><strong>B</strong> Bold</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="italic"><em>I</em> Italic</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="underline"><u>U</u> Under</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="strikeThrough"><s>S</s> Strike</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="superscript">x² Super</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="subscript">x₂ Sub</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-color="#1B2522">Ink Black</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-color="#123F35" style="color:#123F35">Accent</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-hilite="#FEF08A" style="background:#FEF08A;color:#1B2522">Highlight</button>
        </div>`;
    } else if (kind === 'paragraph') {
      title.textContent = 'Paragraph & Lists';
      body.innerHTML = `
        <div class="od-mob-sheet-grid">
          <button type="button" class="od-mob-sheet-btn" data-ms-blk="<h1>">Heading 1</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-blk="<h2>">Heading 2</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-blk="<p>">Normal</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="justifyLeft">Align Left</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="justifyCenter">Centre</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="justifyRight">Right</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="insertUnorderedList">• Bullets</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="insertOrderedList">1. Numbers</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="checklist">☑ Checklist</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="outdent">⇤ Outdent</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-cmd="indent">⇥ Indent</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-blk="<blockquote>">Quote</button>
        </div>`;
    } else if (kind === 'insert') {
      title.textContent = 'Insert Block';
      body.innerHTML = `
        <div class="od-mob-sheet-grid">
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="table">⊞ Table</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="image">▣ Image</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="divider">— Divider</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="callout">! Callout</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="code">&lt;/&gt; Code</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="equation">∑ Equation</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="toc">≡ Auto TOC</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="chart">▮ Chart</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-slash="variable">{} Variable</button>
        </div>`;
    } else if (kind === 'page') {
      title.textContent = 'Page, Export & Sign';
      body.innerHTML = `
        <div class="od-mob-sheet-grid">
          <button type="button" class="od-mob-sheet-btn" data-ms-panel="setup">Page Setup</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-act="dl-docx">Export DOCX</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-act="dl-pdf">Export PDF</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-act="dl-md">Markdown</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-act="dl-odt">Export ODT</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-act="dark-mode">Dark Mode</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-act="reading-mode">Read Mode</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-act="local-assistant">Assistant</button>
          <button type="button" class="od-mob-sheet-btn" data-ms-sign="1" style="background:var(--od-accent-bg);color:var(--od-accent)">Send Sign</button>
        </div>`;
    } else if (kind === 'navigate') {
      title.textContent = 'Outline, Comments & History';
      const heads = Array.from($('odEditorSurface')?.querySelectorAll('h1, h2, h3') || []);
      body.innerHTML = `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
          <button type="button" class="od-btn od-btn-sm" data-ms-panel="comments">Comments</button>
          <button type="button" class="od-btn od-btn-sm" data-ms-panel="versions">Versions</button>
          <button type="button" class="od-btn od-btn-sm" data-ms-find="1">Find</button>
          <button type="button" class="od-btn od-btn-sm" data-ms-act="reusable-blocks">Blocks</button>
        </div>
        <strong style="font-size:11.5px;color:var(--od-muted);text-transform:uppercase">Document Headings</strong>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${heads.length ? heads.map((h, i) => `<button type="button" class="od-btn od-btn-sm" style="justify-content:flex-start" data-ms-jump="${i}">${esc(h.textContent.trim().slice(0, 48))}</button>`).join('') : '<p style="margin:4px 0;font-size:12.5px;color:var(--od-muted)">No headings yet. Add Heading 1–3 to navigate sections.</p>'}
        </div>`;
    }

    body.querySelectorAll('[data-ms-cmd]').forEach((b) => b.addEventListener('click', () => { restoreEditorSelection(); root.OpenDocsEditor.exec(b.dataset.msCmd); captureEditorSelection(); }));
    body.querySelectorAll('[data-ms-blk]').forEach((b) => b.addEventListener('click', () => { restoreEditorSelection(); root.OpenDocsEditor.exec('formatBlock', b.dataset.msBlk); closeMobSheet(); }));
    body.querySelectorAll('[data-ms-color]').forEach((b) => b.addEventListener('click', () => { restoreEditorSelection(); root.OpenDocsEditor.exec('foreColor', b.dataset.msColor); closeMobSheet(); }));
    body.querySelectorAll('[data-ms-hilite]').forEach((b) => b.addEventListener('click', () => { restoreEditorSelection(); root.OpenDocsEditor.exec('hiliteColor', b.dataset.msHilite); closeMobSheet(); }));
    body.querySelectorAll('[data-ms-slash]').forEach((b) => b.addEventListener('click', () => { restoreEditorSelection(); closeMobSheet(); executeSlashCommand(b.dataset.msSlash); }));
    body.querySelectorAll('[data-ms-panel]').forEach((b) => b.addEventListener('click', () => { closeMobSheet(); root.OpenDocsEditor.openSideTab(b.dataset.msPanel); }));
    body.querySelectorAll('[data-ms-act]').forEach((b) => b.addEventListener('click', () => { closeMobSheet(); document.querySelector(`[data-menu-act="${b.dataset.msAct}"]`)?.click(); }));
    body.querySelectorAll('[data-ms-sign]').forEach((b) => b.addEventListener('click', () => { closeMobSheet(); openSendSignModal(); }));
    body.querySelectorAll('[data-ms-find]').forEach((b) => b.addEventListener('click', () => { closeMobSheet(); $('odFindDialog')?.showModal(); }));
    body.querySelectorAll('[data-ms-jump]').forEach((b) => b.addEventListener('click', () => {
      const h = $('odEditorSurface')?.querySelectorAll('h1, h2, h3')[Number(b.dataset.msJump)];
      closeMobSheet();
      h?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));

    sheet.hidden = false;
    if ($('odMobSheetBackdrop')) $('odMobSheetBackdrop').hidden = false;
  }

  /* ---------- Minimal Command Search Palette (Ctrl/Cmd + K) ---------- */
  let cmdScope = 'all'; // all | action | doc | template
  let cmdFlatItems = [];
  let cmdActiveIdx = 0;
  let cmdPrevFocus = null;

  function highlightMatch(text, query) {
    const safe = esc(text);
    if (!query) return safe;
    const escapedQ = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${escapedQ})`, 'ig'), '<mark>$1</mark>');
  }

  function getCmdIconSvg(iconKey) {
    const icons = {
      plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
      upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
      theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>',
      grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
      archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4"/></svg>',
      doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>',
    };
    return icons[iconKey] || icons.doc;
  }

  async function openCommandPalette() {
    const modal = $('odCmdModal');
    const inp = $('odCmdInput');
    if (!modal || !inp) return;
    cmdPrevFocus = document.activeElement;
    cmdScope = 'all';
    cmdActiveIdx = 0;
    modal.hidden = false;
    inp.value = '';
    if ($('odCmdClear')) $('odCmdClear').hidden = true;
    syncCmdScopes();
    await renderCommandResults('');
    setTimeout(() => inp.focus(), 20);
  }

  function closeCommandPalette() {
    const modal = $('odCmdModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (cmdPrevFocus && typeof cmdPrevFocus.focus === 'function') {
      try { cmdPrevFocus.focus(); } catch (_) {}
      cmdPrevFocus = null;
    }
  }

  function syncCmdScopes() {
    document.querySelectorAll('[data-cmd-scope]').forEach((btn) => {
      const act = btn.dataset.cmdScope === cmdScope;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-selected', String(act));
    });
  }

  function setCmdActiveIndex(nextIdx) {
    const rows = Array.from($('odCmdResults')?.querySelectorAll('[data-cmd-idx]') || []);
    if (!rows.length) return;
    cmdActiveIdx = ((nextIdx % rows.length) + rows.length) % rows.length;
    rows.forEach((r, i) => {
      const isAct = i === cmdActiveIdx;
      r.classList.toggle('is-active', isAct);
      r.setAttribute('aria-selected', String(isAct));
      if (isAct) r.scrollIntoView({ block: 'nearest' });
    });
  }

  async function renderCommandResults(query = '') {
    const box = $('odCmdResults');
    if (!box) return;
    const rawQ = String(query || '').trim();
    const q = rawQ.toLowerCase();
    if ($('odCmdClear')) $('odCmdClear').hidden = !rawQ.length;

    const docs = (await root.OpenDocsStorage.listDocuments()).filter((d) => !d.trashed);
    const customTpls = await root.OpenDocsStorage.listCustomTemplates();
    const tpls = [...customTpls, ...(root.OpenDocsTemplates?.TEMPLATES || [])];
    const isDark = document.body.classList.contains('od-dark');

    const actions = [
      { icon: 'plus', label: 'New document', meta: '', keywords: 'create blank page', fn: () => root.OpenDocsApp.navigate('/open-docs/workspace/new') },
      { icon: 'upload', label: 'Import file', meta: 'DOCX, ODT, MD', keywords: 'upload word txt html rtf', fn: () => $('odImportDocInput')?.click() },
      { icon: 'theme', label: isDark ? 'Light mode' : 'Dark mode', meta: '', keywords: 'theme appearance toggle', fn: toggleDarkMode },
      { icon: 'grid', label: 'Templates', meta: `${tpls.length}`, keywords: 'gallery layouts', fn: () => root.OpenDocsApp.navigate('/open-docs/workspace/templates') },
      { icon: 'archive', label: 'Archive', meta: '', keywords: 'archived', fn: () => root.OpenDocsApp.navigate('/open-docs/workspace/archive') },
    ];

    const docItems = docs.map((d) => ({
      icon: 'doc',
      label: d.title || 'Untitled',
      meta: d.folder && d.folder !== 'My Documents' ? d.folder : '',
      keywords: `${d.folder || ''} ${(d.tags || []).join(' ')}`,
      fn: () => root.OpenDocsApp.navigate(`/open-docs/document/${d.id}`),
    }));

    const tplItems = tpls.map((t) => ({
      icon: 'grid',
      label: t.title,
      meta: t.custom ? 'Custom' : t.category,
      keywords: `${t.category} ${t.desc || ''}`,
      fn: async () => {
        const doc = await root.OpenDocsStorage.createDocument({ title: t.title, html: t.html, templateId: t.id });
        root.OpenDocsApp.navigate(`/open-docs/document/${doc.id}`);
      },
    }));

    const matches = (it) => !q || `${it.label} ${it.meta} ${it.keywords}`.toLowerCase().includes(q);
    const fActions = (cmdScope === 'all' || cmdScope === 'action') ? actions.filter(matches) : [];
    const fDocs = (cmdScope === 'all' || cmdScope === 'doc') ? docItems.filter(matches).slice(0, cmdScope === 'doc' ? 16 : 5) : [];
    const fTpls = (cmdScope === 'all' || cmdScope === 'template') ? tplItems.filter(matches).slice(0, cmdScope === 'template' ? 18 : 6) : [];

    const groups = [
      { title: 'Actions', items: fActions },
      { title: 'Documents', items: fDocs },
      { title: 'Templates', items: fTpls },
    ].filter((g) => g.items.length > 0);

    cmdFlatItems = [];
    if (!groups.length) {
      box.innerHTML = `<div class="od-cmd-empty">No results for "${esc(rawQ)}"</div>`;
      return;
    }

    let htmlOut = '';
    for (const grp of groups) {
      htmlOut += `<div class="od-cmd-group-lbl">${esc(grp.title)}</div>`;
      for (const it of grp.items) {
        const idx = cmdFlatItems.length;
        cmdFlatItems.push(it);
        const isAct = idx === 0;
        htmlOut += `
          <button type="button" class="od-cmd-row${isAct ? ' is-active' : ''}" role="option" aria-selected="${isAct}" data-cmd-idx="${idx}">
            <span class="od-cmd-row-left">
              <span class="od-cmd-row-ic" aria-hidden="true">${getCmdIconSvg(it.icon)}</span>
              <span class="od-cmd-row-title">${highlightMatch(it.label, rawQ)}</span>
            </span>
            <span class="od-cmd-row-right">
              ${it.meta ? `<span class="od-cmd-row-meta">${esc(it.meta)}</span>` : ''}
              <span class="od-cmd-enter" aria-hidden="true">↵</span>
            </span>
          </button>
        `;
      }
    }

    cmdActiveIdx = 0;
    box.innerHTML = htmlOut;

    box.querySelectorAll('[data-cmd-idx]').forEach((b) => {
      b.addEventListener('mouseenter', () => setCmdActiveIndex(Number(b.dataset.cmdIdx)));
      b.addEventListener('click', () => {
        const item = cmdFlatItems[Number(b.dataset.cmdIdx)];
        closeCommandPalette();
        item?.fn();
      });
    });
  }

  function initUpgrades() {
    applySavedDarkMode();

    const surf = $('odEditorSurface');
    surf?.addEventListener('keyup', (e) => {
      if (['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) return;
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.isCollapsed) { closeSlashMenu(); return; }
      const r = sel.getRangeAt(0);
      if (r.startContainer.nodeType !== 3) { closeSlashMenu(); return; }
      const before = (r.startContainer.nodeValue || '').slice(0, r.startOffset);
      const m = before.match(/(?:^|\s)\/([a-zA-Z0-9]*)$/);
      if (m) {
        slashOpen = true;
        slashQuery = m[1] || '';
        slashIdx = 0;
        slashRange = r.cloneRange();
        renderSlashMenu();
      } else if (slashOpen) closeSlashMenu();
    });

    surf?.addEventListener('keydown', (e) => {
      if (!slashOpen) return;
      const btns = Array.from($('odSlashMenu')?.querySelectorAll('[data-slash-id]') || []);
      if (!btns.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); slashIdx = (slashIdx + 1) % btns.length; renderSlashMenu(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); slashIdx = slashIdx <= 0 ? btns.length - 1 : slashIdx - 1; renderSlashMenu(); }
      else if (e.key === 'Enter') { e.preventDefault(); executeSlashCommand(btns[slashIdx]?.dataset.slashId); }
      else if (e.key === 'Escape') { e.preventDefault(); closeSlashMenu(); }
    });

    if (window.visualViewport) {
      const syncMobBarOffset = () => {
        const bar = $('odMobEdBar');
        if (!bar || window.innerWidth > 767) return;
        const vv = window.visualViewport;
        const offset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
        bar.style.bottom = `${offset}px`;
      };
      window.visualViewport.addEventListener('resize', syncMobBarOffset);
      window.visualViewport.addEventListener('scroll', syncMobBarOffset);
    }

    document.querySelectorAll('[data-mob-ed]').forEach((b) => b.addEventListener('click', () => openMobSheet(b.dataset.mobEd)));
    $('odMobSheetBackdrop')?.addEventListener('click', closeMobSheet);
    $('odMobSheetClose')?.addEventListener('click', closeMobSheet);

    $('odVarsApplyBtn')?.addEventListener('click', async () => {
      const doc = root.OpenDocsEditor?.getCurrentDoc?.();
      const surfEl = $('odEditorSurface');
      if (!doc || !surfEl) return;
      const vals = { ...(doc.variables || {}) };
      document.querySelectorAll('[data-var-inp]').forEach((inp) => {
        const v = inp.value.trim();
        if (v) vals[inp.dataset.varInp] = v;
      });
      doc.variables = vals;
      surfEl.innerHTML = root.OpenDocsIO.sanitizeHtml(root.OpenDocsSmart.populateVariablesInHtml(surfEl.innerHTML, vals));
      root.OpenDocsEditor.onEditorInput();
      await root.OpenDocsEditor.persistNow();
      $('odVarsDialog').close();
      toast('Smart variables populated.');
    });

    $('odSaveSelectionBlkBtn')?.addEventListener('click', () => {
      const sel = window.getSelection();
      let html = '';
      if (sel && sel.rangeCount && !sel.isCollapsed) {
        const div = document.createElement('div');
        div.appendChild(sel.getRangeAt(0).cloneContents());
        html = div.innerHTML;
      } else {
        html = $('odEditorSurface')?.innerHTML || '';
      }
      const name = window.prompt('Name for reusable content block:', 'Custom Clause');
      if (!name || !name.trim()) return;
      root.OpenDocsStorage.saveReusableBlock({ name: name.trim(), html });
      toast(`Saved reusable block "${name.trim()}".`);
      openBlocksModal();
    });

    document.querySelectorAll('[data-assist-act]').forEach((b) => {
      b.addEventListener('click', () => {
        const selText = (window.getSelection()?.toString() || '').trim();
        const sourceText = selText || ($('odEditorSurface')?.innerText || '').trim();
        const res = root.OpenDocsSmart.runLocalAssistant(b.dataset.assistAct, sourceText);
        pendingAssistantHtml = res.insertHtml || '';
        if ($('odAssistOutput')) {
          $('odAssistOutput').innerHTML = `<strong style="font-size:13px">${esc(res.title)}</strong><p style="margin:6px 0 0;font-size:13px;white-space:pre-line;line-height:1.55">${esc(res.preview)}</p>`;
        }
        if ($('odAssistAcceptBtn')) $('odAssistAcceptBtn').hidden = !pendingAssistantHtml;
      });
    });
    $('odAssistAcceptBtn')?.addEventListener('click', () => {
      if (!pendingAssistantHtml) return;
      $('odAssistantDialog').close();
      root.OpenDocsEditor.insertHtmlAtCursor(pendingAssistantHtml + '<p></p>');
      toast('Inserted suggested content.');
    });

    $('odSignSaveStatusBtn')?.addEventListener('click', async () => {
      const doc = root.OpenDocsEditor?.getCurrentDoc?.();
      if (!doc) return;
      const fields = Array.from(document.querySelectorAll('[data-sign-field]:checked')).map((c) => c.dataset.signField);
      doc.signing = {
        status: $('odSignStatusSel').value,
        recipients: [{ name: $('odSignRecipName').value.trim(), contact: $('odSignRecipEmail').value.trim() }].filter((r) => r.name || r.contact),
        fields,
        updatedAt: Date.now(),
      };
      await root.OpenDocsEditor.persistNow();
      toast(`Signing status saved: ${doc.signing.status}`);
    });

    $('odSignLaunchBtn')?.addEventListener('click', async () => {
      const doc = root.OpenDocsEditor?.getCurrentDoc?.();
      if (!doc) return;
      const fields = Array.from(document.querySelectorAll('[data-sign-field]:checked')).map((c) => c.dataset.signField);
      doc.signing = {
        status: $('odSignStatusSel').value === 'Draft' ? 'Sent' : $('odSignStatusSel').value,
        recipients: [{ name: $('odSignRecipName').value.trim(), contact: $('odSignRecipEmail').value.trim() }].filter((r) => r.name || r.contact),
        fields,
        updatedAt: Date.now(),
      };
      await root.OpenDocsEditor.persistNow();
      $('odSendSignDialog').close();
      toast('Preparing signing-ready PDF for Open Sign...');
      try {
        await root.OpenDocsIO.handoffToOpenSign(doc);
      } catch (err) {
        toast(err.message || 'Could not hand off PDF to Open Sign.');
      }
    });

    document.querySelectorAll('[data-od-close-dlg]').forEach((b) => {
      b.addEventListener('click', () => $(b.dataset.odCloseDlg)?.close());
    });

    $('odCmdBtn')?.addEventListener('click', openCommandPalette);
    $('odWsSearchCmdTrigger')?.addEventListener('click', openCommandPalette);
    $('odCmdClose')?.addEventListener('click', closeCommandPalette);
    $('odCmdClear')?.addEventListener('click', () => {
      if ($('odCmdInput')) { $('odCmdInput').value = ''; $('odCmdInput').focus(); }
      renderCommandResults('');
    });
    $('odCmdModal')?.addEventListener('click', (e) => { if (e.target === $('odCmdModal')) closeCommandPalette(); });
    $('odCmdInput')?.addEventListener('input', (e) => renderCommandResults(e.target.value));
    $('odCmdInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); setCmdActiveIndex(cmdActiveIdx + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setCmdActiveIndex(cmdActiveIdx - 1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const item = cmdFlatItems[cmdActiveIdx];
        if (item) { closeCommandPalette(); item.fn(); }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const order = ['all', 'action', 'doc', 'template'];
        const cur = order.indexOf(cmdScope);
        cmdScope = order[(cur + (e.shiftKey ? order.length - 1 : 1)) % order.length];
        syncCmdScopes();
        renderCommandResults($('odCmdInput')?.value || '');
      }
    });
    document.querySelectorAll('[data-cmd-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cmdScope = btn.dataset.cmdScope || 'all';
        syncCmdScopes();
        renderCommandResults($('odCmdInput')?.value || '');
        $('odCmdInput')?.focus();
      });
    });
    $('odDarkToggleBtn')?.addEventListener('click', toggleDarkMode);

    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if ($('odLandingView') && !$('odLandingView').classList.contains('od-hidden')) return;
        e.preventDefault();
        if ($('odCmdModal')?.hidden) openCommandPalette();
        else closeCommandPalette();
      } else if (e.key === 'Escape') {
        if ($('odCmdModal') && !$('odCmdModal').hidden) closeCommandPalette();
        if (activeMobSheet) closeMobSheet();
        if (slashOpen) closeSlashMenu();
      }
    });
  }

  root.OpenDocsUpgrades = {
    toggleDarkMode,
    openDiffModal,
    openVariablesModal,
    openBlocksModal,
    promptInsertChart,
    openAssistantModal,
    openSendSignModal,
    openCommandPalette,
  };

  document.addEventListener('DOMContentLoaded', initUpgrades);
})(typeof window !== 'undefined' ? window : globalThis);

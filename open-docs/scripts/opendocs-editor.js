(function (root) {
  'use strict';

  const $ = (id) => document.getElementById(id);

  let currentDoc = null;
  let currentShareToken = null;
  let saveTimer = null;
  let isSaving = false;
  let zoomPct = 100;
  let suggestionMode = false;
  let selectedImgEl = null;
  let activeTableCell = null;
  let activeSideTab = 'comments';
  let selectedVersionIdx = 0; // 'comments' | 'versions' | 'setup' | 'stats'
  let onToast = (m) => {};
  let onBackToWorkspace = () => {};

  const MM_TO_PX = 96 / 25.4;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setSaveStatus(state, label) {
    const el = $('odSaveStatus');
    if (!el) return;
    el.dataset.state = state;
    el.textContent = label;
  }

  function canEditCurrent() {
    return !currentDoc?.role || currentDoc.role === 'owner' || currentDoc.role === 'editor';
  }

  function canCommentCurrent() {
    return canEditCurrent() || currentDoc?.role === 'commenter';
  }

  /* ---------- Apply Genuine Page Setup (A4/A3/A5/Letter/Legal/Custom, Margins, Color, Borders, Columns) ---------- */
  function applyPageSetup() {
    if (!currentDoc) return;
    const setup = currentDoc.pageSetup || root.OpenDocsStorage.defaultPageSetup();
    const dims = root.OpenDocsIO.getPageDimsMm(setup);
    const sheet = $('odPaperSheet');
    const surf = $('odEditorSurface');
    const hdr = $('odPageHeader');
    const ftr = $('odPageFooter');
    const rulerTrack = $('odRulerTrack');
    const vp = $('odPageViewport');
    if (!sheet || !surf) return;

    const wPx = Math.round(dims.w * MM_TO_PX);
    const hPx = Math.round(dims.h * MM_TO_PX);
    sheet.style.width = `${wPx}px`;
    sheet.style.minHeight = `${hPx}px`;
    sheet.style.backgroundColor = setup.pageColor || '#ffffff';
    let wm = sheet.querySelector('.od-page-watermark');
    if (setup.watermark && setup.watermark.trim()) {
      if (!wm) {
        wm = document.createElement('div');
        wm.className = 'od-page-watermark';
        sheet.prepend(wm);
      }
      wm.textContent = setup.watermark.trim();
    } else if (wm) {
      wm.remove();
    }
    sheet.classList.toggle('has-border', Boolean(setup.pageBorder));

    const padT = Math.round((Number(setup.marginTopMm) || 22) * MM_TO_PX);
    const padR = Math.round((Number(setup.marginRightMm) || 22) * MM_TO_PX);
    const padB = Math.round((Number(setup.marginBottomMm) || 22) * MM_TO_PX);
    const padL = Math.round((Number(setup.marginLeftMm) || 22) * MM_TO_PX);
    surf.style.padding = `${padT}px ${padR}px ${padB}px ${padL}px`;
    surf.style.columnCount = Number(setup.columns) > 1 ? String(setup.columns) : 'auto';
    surf.style.columnGap = Number(setup.columns) > 1 ? '28px' : 'normal';

    if (hdr) {
      hdr.hidden = setup.showHeader === false || Boolean(setup.differentFirstPage);
      hdr.style.paddingLeft = `${padL}px`;
      hdr.style.paddingRight = `${padR}px`;
    }
    if (ftr) {
      ftr.hidden = setup.showFooter === false && setup.showPageNumbers === false;
      ftr.style.paddingLeft = `${padL}px`;
      ftr.style.paddingRight = `${padR}px`;
      const pn = $('odPageNumPreview');
      if (pn) pn.hidden = setup.showPageNumbers === false;
    }

    if (rulerTrack) rulerTrack.style.width = `${Math.max(120, Math.round((wPx - padL - padR) * (zoomPct / 100)))}px`;
    if (vp) vp.style.transform = `scale(${zoomPct / 100})`;
    if ($('odZoomSelect')) $('odZoomSelect').value = String(zoomPct);
  }

  /* ---------- Outline, Word Count & Reading Stats ---------- */
  function updateOutlineAndStats() {
    const surf = $('odEditorSurface');
    if (!surf) return;
    const text = (surf.innerText || '').trim();
    const words = text ? text.split(/\s+/).length : 0;
    const chars = text.length;
    const readMin = Math.max(1, Math.ceil(words / 220));
    const estPages = Math.max(1, Math.ceil(surf.scrollHeight / 980));

    const paras = Math.max(1, surf.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote').length);
    const selTxt = (window.getSelection()?.toString() || '').trim();
    const selWords = selTxt ? selTxt.split(/\s+/).length : 0;
    const selPart = selWords > 0 ? ` (${selWords} sel)` : '';
    if ($('odStatusWords')) $('odStatusWords').textContent = `${words} words${selPart} · ${chars} chars · ${paras} blocks · ~${estPages}p · ${readMin}m read`;
    const goal = Number(currentDoc?.wordGoal) || 0;
    const goalWrap = $('odGoalWrap');
    if (goalWrap) {
      goalWrap.hidden = goal <= 0;
      if (goal > 0) {
        const pct = Math.min(100, Math.round((words / goal) * 100));
        if ($('odGoalFill')) $('odGoalFill').style.width = `${pct}%`;
        if ($('odGoalLbl')) $('odGoalLbl').textContent = `${words}/${goal} (${pct}%)`;
      }
    }
    if ($('odPageNumPreview')) $('odPageNumPreview').textContent = `Page 1 of ${estPages}`;

    const outList = $('odOutlineList');
    if (!outList) return;
    const headings = Array.from(surf.querySelectorAll('h1, h2, h3, h4'));
    if (!headings.length) {
      outList.innerHTML = '<p style="font-size:12px;color:var(--od-subtle);padding:6px">Add Heading 1–4 styles to build an interactive outline.</p>';
      return;
    }
    outList.innerHTML = '';
    headings.forEach((h, i) => {
      const lvl = Number(h.tagName[1]) || 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'od-outline-item';
      btn.style.paddingLeft = `${8 + (lvl - 1) * 12}px`;
      btn.style.fontWeight = lvl === 1 ? '700' : '500';
      btn.textContent = (h.textContent || `Section ${i + 1}`).trim().slice(0, 60);
      btn.addEventListener('click', () => {
        h.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      outList.appendChild(btn);
    });
  }

  /* ---------- Autosave + Explicit Version Snapshots ---------- */
  function scheduleSave() {
    if (!currentDoc || !canEditCurrent()) return;
    setSaveStatus('saving', navigator.onLine ? 'Saving...' : 'Offline · Saving locally...');
    clearTimeout(saveTimer);
    const delay = root.OpenDocsStorage.getWorkspaceSettings().autoSaveMs || 1200;
    saveTimer = setTimeout(() => persistNow({ createVersion: false }), delay);
  }

  async function persistNow({ createVersion = false, versionName = null } = {}) {
    if (!currentDoc || isSaving) return;
    const surf = $('odEditorSurface');
    if (surf) currentDoc.html = root.OpenDocsIO.sanitizeHtml(surf.innerHTML);
    if ($('odPageHeader')) currentDoc.headerHtml = root.OpenDocsIO.sanitizeHtml($('odPageHeader').innerHTML);
    if ($('odFooterEditable')) currentDoc.footerHtml = root.OpenDocsIO.sanitizeHtml($('odFooterEditable').innerHTML);
    if ($('odDocTitleInput')) currentDoc.title = $('odDocTitleInput').value.trim() || 'Untitled document';

    isSaving = true;
    setSaveStatus('saving', 'Saving...');
    try {
      const res = await root.OpenDocsStorage.saveDocument(currentDoc, {
        createVersion,
        versionName,
        shareToken: currentShareToken,
      });
      if (res.status === 'offline') {
        setSaveStatus('offline', 'Offline · Saved locally');
      } else if (res.ok) {
        setSaveStatus('saved', res.status === 'saved-local' ? 'Saved locally' : 'Saved');
        root.OpenDocsCollab.broadcastEdit(currentDoc.html, currentDoc.comments || []);
      } else {
        setSaveStatus('error', 'Save failed · Retrying');
        onToast(res.error || 'Could not sync changes.');
      }
      if (createVersion) { selectedVersionIdx = 0; renderSidePanel(); }
    } catch (_) {
      setSaveStatus('error', 'Save failed');
    } finally {
      isSaving = false;
    }
  }

  /* ---------- Rich-Text Formatting & Insertion Helpers ---------- */
  function exec(cmd, val = null) {
    if (!canEditCurrent()) {
      onToast('Read-only document. Ask the owner for Editor access.');
      return;
    }
    $('odEditorSurface')?.focus();
    try {
      document.execCommand(cmd, false, val);
    } catch (_) {}
    onEditorInput();
  }

  function insertHtmlAtCursor(html) {
    if (!canEditCurrent()) return;
    const surf = $('odEditorSurface');
    surf?.focus();
    try {
      document.execCommand('insertHTML', false, html);
    } catch (_) {
      surf.insertAdjacentHTML('beforeend', html);
    }
    onEditorInput();
  }

  function applyParagraphStyle(prop, val) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    let node = sel.anchorNode;
    const surf = $('odEditorSurface');
    while (node && node !== surf && node.nodeType !== 1) node = node.parentNode;
    while (node && node !== surf && !/^(P|H[1-6]|DIV|LI|BLOCKQUOTE)$/.test(node.tagName)) node = node.parentNode;
    if (node && node !== surf) {
      node.style[prop] = val;
      onEditorInput();
    }
  }

  /* ---------- Contextual Table & Image Manipulation ---------- */
  function updateContextBar() {
    const bar = $('odContextBar');
    if (!bar) return;

    if (selectedImgEl && $('odEditorSurface')?.contains(selectedImgEl)) {
      bar.hidden = false;
      bar.innerHTML = `
        <strong>Image:</strong>
        <button type="button" class="od-btn od-btn-sm" data-img-act="w25">25%</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="w50">50%</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="w100">100%</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="rotate">Rotate 90°</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="crop">Toggle Crop</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="left">Wrap Left</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="center">Center</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="right">Wrap Right</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="caption">Caption</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="alt">Alt Text</button>
        <button type="button" class="od-btn od-btn-sm" data-img-act="replace">Replace</button>
        <button type="button" class="od-btn od-btn-sm od-btn-danger" data-img-act="delete">Delete</button>
      `;
      bar.querySelectorAll('[data-img-act]').forEach((b) => b.addEventListener('click', () => handleImageAction(b.dataset.imgAct)));
      return;
    }

    if (activeTableCell && $('odEditorSurface')?.contains(activeTableCell)) {
      bar.hidden = false;
      bar.innerHTML = `
        <strong>Table:</strong>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="row-below">+ Row</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="col-right">+ Column</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="del-row">− Row</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="del-col">− Column</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="merge-right">Merge Right</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="split">Split Cell</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="header-row">Toggle Header</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="shade">Cell Fill</button>
        <button type="button" class="od-btn od-btn-sm" data-tbl-act="valign">V-Align</button>
        <button type="button" class="od-btn od-btn-sm od-btn-danger" data-tbl-act="del-table">Delete Table</button>
      `;
      bar.querySelectorAll('[data-tbl-act]').forEach((b) => b.addEventListener('click', () => handleTableAction(b.dataset.tblAct)));
      return;
    }

    bar.hidden = true;
  }

  function handleImageAction(act) {
    if (!selectedImgEl) return;
    const fig = selectedImgEl.closest('figure') || selectedImgEl;
    if (act === 'w25') selectedImgEl.style.width = '25%';
    else if (act === 'w50') selectedImgEl.style.width = '50%';
    else if (act === 'w100') selectedImgEl.style.width = '100%';
    else if (act === 'rotate') {
      const next = ((Number(selectedImgEl.dataset.rot) || 0) + 90) % 360;
      selectedImgEl.dataset.rot = String(next);
      selectedImgEl.style.transform = `rotate(${next}deg)`;
    } else if (act === 'crop') {
      const cropped = selectedImgEl.style.clipPath === 'inset(10%)';
      selectedImgEl.style.clipPath = cropped ? '' : 'inset(10%)';
    } else if (act === 'left') {
      fig.style.float = 'left'; fig.style.margin = '4px 16px 8px 0'; fig.style.display = 'inline-block';
    } else if (act === 'right') {
      fig.style.float = 'right'; fig.style.margin = '4px 0 8px 16px'; fig.style.display = 'inline-block';
    } else if (act === 'center') {
      fig.style.float = 'none'; fig.style.display = 'block'; fig.style.margin = '14px auto'; fig.style.textAlign = 'center';
    } else if (act === 'caption') {
      const cap = window.prompt('Enter image caption:', fig.querySelector?.('figcaption')?.textContent || '');
      if (cap !== null && fig.tagName === 'FIGURE') {
        let fc = fig.querySelector('figcaption');
        if (!fc) { fc = document.createElement('figcaption'); fig.appendChild(fc); }
        fc.textContent = cap;
      }
    } else if (act === 'alt') {
      const alt = window.prompt('Enter alternative text (accessibility):', selectedImgEl.alt || '');
      if (alt !== null) selectedImgEl.alt = alt;
    } else if (act === 'replace') {
      $('odImgFileInput')?.click();
      return;
    } else if (act === 'delete') {
      fig.remove();
      selectedImgEl = null;
      updateContextBar();
    }
    onEditorInput();
  }

  function handleTableAction(act) {
    if (!activeTableCell) return;
    const td = activeTableCell;
    const tr = td.parentElement;
    const tbl = td.closest('table');
    if (!tr || !tbl) return;
    const colIdx = Array.from(tr.children).indexOf(td);

    if (act === 'row-below') {
      const newRow = document.createElement('tr');
      for (let i = 0; i < tr.children.length; i++) {
        const c = document.createElement('td');
        c.innerHTML = '&nbsp;';
        newRow.appendChild(c);
      }
      tr.after(newRow);
    } else if (act === 'col-right') {
      tbl.querySelectorAll('tr').forEach((row) => {
        const isHead = row.children[0]?.tagName === 'TH';
        const c = document.createElement(isHead ? 'th' : 'td');
        c.innerHTML = isHead ? 'Header' : '&nbsp;';
        const ref = row.children[colIdx] || row.lastElementChild;
        if (ref) ref.after(c);
        else row.appendChild(c);
      });
    } else if (act === 'del-row') {
      if (tbl.querySelectorAll('tr').length > 1) { tr.remove(); activeTableCell = null; }
    } else if (act === 'del-col') {
      tbl.querySelectorAll('tr').forEach((row) => {
        if (row.children.length > 1 && row.children[colIdx]) row.children[colIdx].remove();
      });
      activeTableCell = null;
    } else if (act === 'merge-right') {
      const next = td.nextElementSibling;
      if (next) {
        const span = (Number(td.getAttribute('colspan')) || 1) + (Number(next.getAttribute('colspan')) || 1);
        td.setAttribute('colspan', String(span));
        td.innerHTML += ` ${next.innerHTML}`;
        next.remove();
      }
    } else if (act === 'split') {
      const span = Number(td.getAttribute('colspan')) || 1;
      if (span > 1) {
        td.setAttribute('colspan', String(span - 1));
        const nc = document.createElement(td.tagName.toLowerCase());
        nc.innerHTML = '&nbsp;';
        td.after(nc);
      }
    } else if (act === 'header-row') {
      const firstRow = tbl.querySelector('tr');
      if (firstRow) {
        const toTh = firstRow.children[0]?.tagName !== 'TH';
        Array.from(firstRow.children).forEach((cell) => {
          const rep = document.createElement(toTh ? 'th' : 'td');
          rep.innerHTML = cell.innerHTML;
          cell.replaceWith(rep);
        });
      }
    } else if (act === 'shade') {
      td.style.backgroundColor = td.style.backgroundColor ? '' : '#e5f3d7';
    } else if (act === 'calc-sum') {
      let sum = 0; let nums = 0;
      tbl.querySelectorAll('tr').forEach((row) => {
        const cell = row.children[colIdx];
        if (!cell || cell === td) return;
        const val = parseFloat((cell.textContent || '').replace(/[^0-9.-]/g, ''));
        if (!Number.isNaN(val)) { sum += val; nums++; }
      });
      if (nums > 0) {
        td.textContent = sum.toLocaleString(undefined, { maximumFractionDigits: 2 });
        onToast(`Inserted column SUM (${sum.toFixed(2)} across ${nums} cells).`);
      } else onToast('No numeric cells found in this column.');
    } else if (act === 'valign') {
      const cur = td.style.verticalAlign || 'top';
      td.style.verticalAlign = cur === 'top' ? 'middle' : cur === 'middle' ? 'bottom' : 'top';
    } else if (act === 'del-table') {
      tbl.remove();
      activeTableCell = null;
    }
    updateContextBar();
    onEditorInput();
  }

  /* ---------- Right Side Panel (Comments/Suggestions, Version History, Page Setup, Accessibility & Stats) ---------- */
  function openSideTab(tab) {
    activeSideTab = tab;
    const body = $('odEdBody');
    body?.classList.remove('no-side');
    if (window.innerWidth <= 860) body?.classList.add('mob-side-open');
    renderSidePanel();
  }

  function renderSidePanel() {
    const box = $('odSidePanelBody');
    const title = $('odSidePanelTitle');
    if (!box || !currentDoc) return;

    if (activeSideTab === 'comments') {
      if (title) title.textContent = 'Comments & Suggestions';
      const comments = currentDoc.comments || [];
      const sugCount = $('odEditorSurface')?.querySelectorAll('.od-sugg-ins, .od-sugg-del').length || 0;
      box.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;padding:12px">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="od-btn od-btn-sm ${suggestionMode ? 'od-btn-primary' : ''}" id="odToggleSuggBtn">${suggestionMode ? 'Suggesting: ON' : 'Suggestion Mode'}</button>
            ${sugCount ? '<button type="button" class="od-btn od-btn-sm od-btn-primary" id="odAcceptAllSugg">Accept All</button><button type="button" class="od-btn od-btn-sm" id="odRejectAllSugg">Reject All</button>' : ''}
          </div>
          ${canCommentCurrent() ? `
            <div style="display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--od-line);border-radius:10px;background:var(--od-soft)">
              <textarea id="odNewCommentTxt" class="od-textarea" rows="2" placeholder="Add a comment or @mention a teammate..."></textarea>
              <button type="button" class="od-btn od-btn-sm od-btn-primary" id="odPostCommentBtn">Post Comment</button>
            </div>
          ` : '<p style="font-size:12px;color:var(--od-subtle)">Viewer mode: commenting disabled.</p>'}
          <div style="display:flex;flex-direction:column;gap:8px" id="odCommentsList">
            ${comments.length ? comments.map((c, idx) => `
              <div style="padding:10px;border:1px solid var(--od-line);border-radius:10px;background:${c.resolved ? 'var(--od-canvas)' : 'var(--od-panel)'};opacity:${c.resolved ? '0.68' : '1'}">
                <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                  <strong>${esc(c.author || 'You')}</strong>
                  <span style="color:var(--od-subtle)">${new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <p style="margin:0 0 6px;font-size:13px;line-height:1.45">${esc(c.text).replace(/@(\w+)/g, '<strong style="color:var(--od-accent)">@$1</strong>')}</p>
                ${(c.replies || []).map((r) => `<div style="margin:4px 0 4px 10px;padding-left:8px;border-left:2px solid var(--od-line);font-size:12px"><strong>${esc(r.author)}:</strong> ${esc(r.text)}</div>`).join('')}
                <div style="display:flex;gap:6px;margin-top:6px">
                  <button type="button" class="od-btn od-btn-sm" data-c-reply="${idx}">Reply</button>
                  <button type="button" class="od-btn od-btn-sm" data-c-resolve="${idx}">${c.resolved ? 'Reopen' : 'Resolve'}</button>
                  <button type="button" class="od-btn od-btn-sm od-btn-danger" data-c-del="${idx}">Delete</button>
                </div>
              </div>
            `).join('') : '<p style="font-size:12.5px;color:var(--od-subtle)">No comments yet. Highlight text or post feedback above.</p>'}
          </div>
        </div>
      `;

      $('odToggleSuggBtn')?.addEventListener('click', () => {
        suggestionMode = !suggestionMode;
        onToast(suggestionMode ? 'Suggestion Mode enabled — typed insertions are tracked.' : 'Returned to direct editing mode.');
        renderSidePanel();
      });
      $('odAcceptAllSugg')?.addEventListener('click', () => {
        $('odEditorSurface')?.querySelectorAll('.od-sugg-ins').forEach((n) => n.replaceWith(document.createTextNode(n.textContent || '')));
        $('odEditorSurface')?.querySelectorAll('.od-sugg-del').forEach((n) => n.remove());
        onEditorInput();
        renderSidePanel();
        onToast('Accepted all suggested edits.');
      });
      $('odRejectAllSugg')?.addEventListener('click', () => {
        $('odEditorSurface')?.querySelectorAll('.od-sugg-ins').forEach((n) => n.remove());
        $('odEditorSurface')?.querySelectorAll('.od-sugg-del').forEach((n) => n.replaceWith(document.createTextNode(n.textContent || '')));
        onEditorInput();
        renderSidePanel();
        onToast('Rejected all suggested edits.');
      });
      $('odPostCommentBtn')?.addEventListener('click', async () => {
        const txt = ($('odNewCommentTxt')?.value || '').trim();
        if (!txt) return;
        const user = root.OpenDocsStorage.getAuthSession()?.user;
        currentDoc.comments = currentDoc.comments || [];
        currentDoc.comments.unshift({
          id: root.OpenDocsStorage.genId('cmt'),
          author: user?.name || 'You',
          text: txt,
          createdAt: Date.now(),
          resolved: false,
          replies: [],
        });
        await persistNow();
        renderSidePanel();
      });
      box.querySelectorAll('[data-c-reply]').forEach((b) => {
        b.addEventListener('click', async () => {
          const rep = window.prompt('Write a reply:');
          if (!rep || !rep.trim()) return;
          const idx = Number(b.dataset.cReply);
          const user = root.OpenDocsStorage.getAuthSession()?.user;
          currentDoc.comments[idx].replies = currentDoc.comments[idx].replies || [];
          currentDoc.comments[idx].replies.push({ author: user?.name || 'You', text: rep.trim(), at: Date.now() });
          await persistNow();
          renderSidePanel();
        });
      });
      box.querySelectorAll('[data-c-resolve]').forEach((b) => {
        b.addEventListener('click', async () => {
          const idx = Number(b.dataset.cResolve);
          currentDoc.comments[idx].resolved = !currentDoc.comments[idx].resolved;
          await persistNow();
          renderSidePanel();
        });
      });
      box.querySelectorAll('[data-c-del]').forEach((b) => {
        b.addEventListener('click', async () => {
          const idx = Number(b.dataset.cDel);
          currentDoc.comments.splice(idx, 1);
          await persistNow();
          renderSidePanel();
        });
      });
      return;
    }

    if (activeSideTab === 'versions') {
      if (title) title.textContent = 'Version History';
      const allVers = Array.isArray(currentDoc.versions) ? currentDoc.versions : [];
      const validVers = allVers
        .map((v, origIdx) => ({ v, origIdx }))
        .filter(({ v }) => v && Number.isFinite(Number(v.savedAt)));

      if (selectedVersionIdx < 0 || selectedVersionIdx >= validVers.length) {
        selectedVersionIdx = 0;
      }

      const fmtDayKey = (ts) => {
        const dt = new Date(ts);
        return `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
      };
      const fmtFullDate = (ts, includeTime) => {
        const dt = new Date(ts);
        const dStr = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
        if (!includeTime) return dStr;
        const tStr = dt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
        return `${dStr}, ${tStr}`;
      };
      const fmtShortTime = (ts) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();

      const histArtSvg = `<svg viewBox="0 0 72 72" fill="none" aria-hidden="true">
        <rect x="8" y="14" width="38" height="46" rx="10" transform="rotate(-7 8 14)" fill="#FFFFFF" fill-opacity="0.72"/>
        <path d="M22 10h24l10 10v32a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8Z" fill="#FFFFFF" stroke="#9AC3EE" stroke-width="1.5"/>
        <path d="M46 10v7a3 3 0 0 0 3 3h7L46 10Z" fill="#DCECFB"/>
        <rect x="21" y="23" width="18" height="3.5" rx="1.75" fill="#1958B0"/>
        <rect x="21" y="31" width="24" height="3" rx="1.5" fill="#C4E2FE"/>
        <rect x="21" y="38" width="19" height="3" rx="1.5" fill="#C4E2FE"/>
        <circle cx="51" cy="49" r="15" fill="#123F35"/>
        <circle cx="51" cy="49" r="11" fill="#BEE69D"/>
        <path d="M51 43.5v6l4 2.5" stroke="#123F35" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

      // Latest 7 snapshots plotted oldest -> newest
      const plotted = validVers.slice(0, 7).reverse();
      const dateFreq = {};
      plotted.forEach(({ v }) => {
        const k = fmtDayKey(v.savedAt);
        dateFreq[k] = (dateFreq[k] || 0) + 1;
      });
      const hasSharedDate = Object.values(dateFreq).some((cnt) => cnt > 1);

      const selItem = validVers[selectedVersionIdx] || null;
      const selVer = selItem?.v || null;
      const selWords = selVer ? (Number(selVer.wordCount) || 0) : 0;

      let blueCardHtml = '';
      if (validVers.length < 2) {
        const singleSummary = validVers.length === 1
          ? `${selWords.toLocaleString()} word${selWords === 1 ? '' : 's'} · ${fmtFullDate(selVer.savedAt, true)}`
          : 'No snapshots saved yet';
        blueCardHtml = `
          <div class="od-hist-card">
            <div class="od-hist-card-top">
              <div>
                <span class="od-hist-kicker">Words by version</span>
                <div class="od-hist-big">${validVers.length === 1 ? `${selWords.toLocaleString()} words` : '0 snapshots'}</div>
                <div class="od-hist-submeta">${esc(singleSummary)}</div>
                <p style="margin:8px 0 0;font-size:12.5px;color:#29466a;line-height:1.45">Save at least two version snapshots to plot word progress over time.</p>
              </div>
              <span class="od-hist-art">${histArtSvg}</span>
            </div>
          </div>
        `;
      } else {
        const maxWords = Math.max(1, ...plotted.map(({ v }) => Math.max(0, Number(v.wordCount) || 0)));
        const selSharesDate = dateFreq[fmtDayKey(selVer.savedAt)] > 1 || hasSharedDate;
        const barsHtml = plotted.map(({ v, origIdx }) => {
          const isSel = origIdx === selItem.origIdx;
          const wCount = Math.max(0, Number(v.wordCount) || 0);
          const pct = wCount === 0 ? 0 : Math.max(12, Math.round((wCount / maxWords) * 100));
          const dt = new Date(v.savedAt);
          const shares = dateFreq[fmtDayKey(v.savedAt)] > 1;
          const dayShort = shares ? fmtShortTime(v.savedAt).replace(/\s/g, '') : dt.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1);
          const dayNum = dt.getDate();
          const srDate = fmtFullDate(v.savedAt, true);
          const srLabel = `${srDate}, ${wCount} word${wCount === 1 ? '' : 's'}${isSel ? ', selected' : ''}`;
          return `
            <button type="button" class="od-hist-bar-btn${isSel ? ' is-selected' : ''}" data-v-bar="${origIdx}" aria-pressed="${isSel}" aria-label="${esc(srLabel)}" title="${esc(srLabel)}">
              <span class="od-hist-bar-track">
                <span class="od-hist-bar-fill${wCount === 0 ? ' is-zero' : ''}" style="height:${wCount === 0 ? 5 : pct}%"></span>
              </span>
              <span class="od-hist-bar-day">${esc(dayShort)}</span>
              <span class="od-hist-bar-num">${dayNum}</span>
            </button>
          `;
        }).join('');

        blueCardHtml = `
          <div class="od-hist-card">
            <div class="od-hist-card-top">
              <div>
                <span class="od-hist-kicker">Words by version</span>
                <span class="od-hist-date">${esc(fmtFullDate(selVer.savedAt, selSharesDate))}</span>
                <div class="od-hist-big">${selWords.toLocaleString()} <span style="font-size:17px;font-weight:700">words</span></div>
                <div class="od-hist-submeta">${esc(selVer.name || `Snapshot #${validVers.length - selectedVersionIdx}`)} &middot; ${esc(selVer.author || 'You')}</div>
              </div>
              <span class="od-hist-art">${histArtSvg}</span>
            </div>
            <div class="od-hist-chart" role="group" aria-label="Word count across latest ${plotted.length} saved versions">
              ${barsHtml}
            </div>
          </div>
        `;
      }

      // Separate Current Draft Word Goal (rendered ONLY when a goal exists)
      const draftGoal = Number(currentDoc.wordGoal) || 0;
      const curText = ($('odEditorSurface')?.innerText || '').trim();
      const curWords = curText ? curText.split(/\s+/).length : 0;
      const goalPct = draftGoal > 0 ? Math.min(100, Math.round((curWords / draftGoal) * 100)) : 0;
      const goalHtml = draftGoal > 0 ? `
        <div class="od-hist-goal-card" aria-label="Current draft word goal progress">
          <div class="od-hist-goal-top">
            <small>Current draft goal</small>
            <strong>${curWords.toLocaleString()} / ${draftGoal.toLocaleString()} words</strong>
          </div>
          <div class="od-hist-goal-track"><div class="od-hist-goal-fill" style="width:${goalPct}%"></div></div>
          <span style="font-size:12px;color:var(--od-muted)">${curWords >= draftGoal ? 'Word goal reached' : `${(draftGoal - curWords).toLocaleString()} words remaining (${goalPct}%)`}</span>
        </div>
      ` : '';

      box.innerHTML = `
        <div class="od-hist-wrap">
          ${blueCardHtml}
          ${goalHtml}
          <div class="od-hist-save-row">
            <input type="text" id="odVerNameInp" class="od-input" placeholder="Name current version..." aria-label="Name current version" />
            <button type="button" class="od-btn od-btn-sm od-btn-primary" id="odSaveNamedVerBtn">Save version</button>
          </div>
          <div class="od-hist-list" role="list">
            ${validVers.length ? validVers.map(({ v, origIdx }, listPos) => {
              const isSel = selItem && origIdx === selItem.origIdx;
              const wCount = Math.max(0, Number(v.wordCount) || 0);
              return `
                <article class="od-hist-row${isSel ? ' is-selected' : ''}" data-v-row="${origIdx}" role="listitem">
                  <div class="od-hist-row-head">
                    <strong>${esc(v.name || `Snapshot #${validVers.length - listPos}`)}</strong>
                    <span class="od-hist-row-words">${wCount.toLocaleString()} words</span>
                  </div>
                  <span class="od-hist-row-meta">${esc(fmtFullDate(v.savedAt, true))} &middot; ${esc(v.author || 'You')}</span>
                  <div class="od-hist-row-acts">
                    <button type="button" class="od-btn od-btn-sm" data-v-compare="${origIdx}">Compare</button>
                    <button type="button" class="od-btn od-btn-sm od-btn-primary" data-v-restore="${origIdx}">Restore</button>
                  </div>
                </article>
              `;
            }).join('') : '<p style="margin:0;font-size:13px;color:var(--od-muted)">Save your first snapshot above to track changes safely.</p>'}
          </div>
        </div>
      `;

      // Selecting a bar by tap or keyboard updates summary & highlights row (NEVER mutates draft!)
      const barBtns = Array.from(box.querySelectorAll('[data-v-bar]'));
      barBtns.forEach((b, barPos) => {
        b.addEventListener('click', () => {
          const origIdx = Number(b.dataset.vBar);
          const foundPos = validVers.findIndex((x) => x.origIdx === origIdx);
          if (foundPos !== -1) {
            selectedVersionIdx = foundPos;
            renderSidePanel();
            box.querySelector(`[data-v-bar="${origIdx}"]`)?.focus();
          }
        });
        b.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            const nextPos = e.key === 'ArrowLeft' ? Math.max(0, barPos - 1) : Math.min(barBtns.length - 1, barPos + 1);
            barBtns[nextPos]?.click();
          }
        });
      });

      $('odSaveNamedVerBtn')?.addEventListener('click', async () => {
        const nm = ($('odVerNameInp')?.value || '').trim() || `Version ${(currentDoc.versions?.length || 0) + 1}`;
        await persistNow({ createVersion: true, versionName: nm });
        onToast(`Saved version "${nm}".`);
      });

      box.querySelectorAll('[data-v-compare]').forEach((b) => {
        b.addEventListener('click', () => {
          const v = currentDoc.versions[Number(b.dataset.vCompare)];
          if (!v) return;
          root.OpenDocsUpgrades?.openDiffModal?.(v, $('odEditorSurface').innerHTML);
        });
      });

      box.querySelectorAll('[data-v-restore]').forEach((b) => {
        b.addEventListener('click', async () => {
          const v = currentDoc.versions[Number(b.dataset.vRestore)];
          if (!v || !window.confirm('Restore this previous version? Your current content will be snapshotted first.')) return;
          await persistNow({ createVersion: true, versionName: 'Before restore' });
          $('odEditorSurface').innerHTML = root.OpenDocsIO.sanitizeHtml(v.html || '<p></p>');
          onEditorInput();
          await persistNow();
          onToast('Restored selected version.');
        });
      });
      return;
    }

    if (activeSideTab === 'setup') {
      if (title) title.textContent = 'Page Setup & Layout';
      const s = currentDoc.pageSetup || root.OpenDocsStorage.defaultPageSetup();
      box.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:10px;padding:12px">
          <div class="od-field"><label>Page Size</label>
            <select id="psSize" class="od-select">
              <option value="a4"${s.size === 'a4' ? ' selected' : ''}>A4 (210 × 297 mm)</option>
              <option value="a3"${s.size === 'a3' ? ' selected' : ''}>A3 (297 × 420 mm)</option>
              <option value="a5"${s.size === 'a5' ? ' selected' : ''}>A5 (148 × 210 mm)</option>
              <option value="letter"${s.size === 'letter' ? ' selected' : ''}>Letter (8.5 × 11 in)</option>
              <option value="legal"${s.size === 'legal' ? ' selected' : ''}>Legal (8.5 × 14 in)</option>
              <option value="custom"${s.size === 'custom' ? ' selected' : ''}>Custom (mm)</option>
            </select>
          </div>
          <div class="od-grid-2" id="psCustomWrap" ${s.size === 'custom' ? '' : 'hidden'}>
            <div class="od-field"><label>Width (mm)</label><input type="number" id="psCustomW" class="od-input" value="${s.customWmm || 210}" min="80" max="600" /></div>
            <div class="od-field"><label>Height (mm)</label><input type="number" id="psCustomH" class="od-input" value="${s.customHmm || 297}" min="80" max="800" /></div>
          </div>
          <div class="od-grid-2">
            <div class="od-field"><label>Orientation</label>
              <select id="psOrient" class="od-select"><option value="portrait"${s.orientation === 'portrait' ? ' selected' : ''}>Portrait</option><option value="landscape"${s.orientation === 'landscape' ? ' selected' : ''}>Landscape</option></select>
            </div>
            <div class="od-field"><label>Columns</label>
              <select id="psCols" class="od-select"><option value="1"${s.columns === 1 ? ' selected' : ''}>1 Column</option><option value="2"${s.columns === 2 ? ' selected' : ''}>2 Columns</option><option value="3"${s.columns === 3 ? ' selected' : ''}>3 Columns</option></select>
            </div>
          </div>
          <div class="od-grid-2">
            <div class="od-field"><label>Top Margin (mm)</label><input type="number" id="psMT" class="od-input" value="${s.marginTopMm}" min="8" max="60" /></div>
            <div class="od-field"><label>Bottom Margin (mm)</label><input type="number" id="psMB" class="od-input" value="${s.marginBottomMm}" min="8" max="60" /></div>
            <div class="od-field"><label>Left Margin (mm)</label><input type="number" id="psML" class="od-input" value="${s.marginLeftMm}" min="8" max="60" /></div>
            <div class="od-field"><label>Right Margin (mm)</label><input type="number" id="psMR" class="od-input" value="${s.marginRightMm}" min="8" max="60" /></div>
          </div>
          <div class="od-field"><label>Page Colour</label><input type="color" id="psBg" class="od-input" style="height:36px;padding:3px" value="${s.pageColor || '#ffffff'}" /></div>
          <div class="od-field"><label>Watermark Text (optional)</label><input type="text" id="psWatermark" class="od-input" placeholder="e.g. CONFIDENTIAL or DRAFT" value="${esc(s.watermark || '')}" /></div>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:8px"><input type="checkbox" id="psBorder" ${s.pageBorder ? 'checked' : ''} /> Show Page Border</label>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:8px"><input type="checkbox" id="psHdr" ${s.showHeader !== false ? 'checked' : ''} /> Show Header</label>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:8px"><input type="checkbox" id="psFtr" ${s.showFooter !== false ? 'checked' : ''} /> Show Footer</label>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:8px"><input type="checkbox" id="psPN" ${s.showPageNumbers !== false ? 'checked' : ''} /> Show Page Numbers</label>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:8px"><input type="checkbox" id="psDiffFirst" ${s.differentFirstPage ? 'checked' : ''} /> Different First Page Header</label>
        </div>
      `;
      const syncSetup = () => {
        currentDoc.pageSetup = {
          size: $('psSize').value,
          customWmm: Number($('psCustomW').value) || 210,
          customHmm: Number($('psCustomH').value) || 297,
          orientation: $('psOrient').value,
          columns: Number($('psCols').value) || 1,
          marginTopMm: Number($('psMT').value) || 22,
          marginBottomMm: Number($('psMB').value) || 22,
          marginLeftMm: Number($('psML').value) || 22,
          marginRightMm: Number($('psMR').value) || 22,
          pageColor: $('psBg').value,
          watermark: ($('psWatermark')?.value || '').trim(),
          pageBorder: $('psBorder').checked,
          showHeader: $('psHdr').checked,
          showFooter: $('psFtr').checked,
          showPageNumbers: $('psPN').checked,
          differentFirstPage: $('psDiffFirst').checked,
        };
        $('psCustomWrap').hidden = currentDoc.pageSetup.size !== 'custom';
        applyPageSetup();
        scheduleSave();
      };
      box.querySelectorAll('input, select').forEach((el) => el.addEventListener('input', syncSetup));
      box.querySelectorAll('input, select').forEach((el) => el.addEventListener('change', syncSetup));
      return;
    }

    if (activeSideTab === 'a11y') {
      if (title) title.textContent = 'Accessibility & Stats';
      const surf = $('odEditorSurface');
      const issues = [];
      const h1s = surf.querySelectorAll('h1').length;
      if (h1s === 0) issues.push('Missing a Heading 1 document title.');
      if (h1s > 1) issues.push(`Found ${h1s} Heading 1 elements — consider using one primary H1.`);
      surf.querySelectorAll('img').forEach((im, i) => {
        if (!im.alt || !im.alt.trim()) issues.push(`Image #${i + 1} is missing alternative text.`);
      });
      surf.querySelectorAll('table').forEach((t, i) => {
        if (!t.querySelector('th')) issues.push(`Table #${i + 1} has no header row (<th>).`);
      });
      const text = (surf.innerText || '').trim();
      const words = text ? text.split(/\s+/).length : 0;
      const sentences = text ? (text.match(/[.!?]+/g) || []).length || 1 : 0;
      box.innerHTML = `
        <div style="padding:12px;display:flex;flex-direction:column;gap:12px">
          <div style="padding:12px;border:1px solid var(--od-line);border-radius:10px;background:var(--od-soft);font-size:12.5px">
            <strong>Document Statistics</strong><br/>
            Words: <strong>${words}</strong><br/>
            Characters: <strong>${text.length}</strong><br/>
            Sentences: <strong>${sentences}</strong><br/>
            Avg. words/sentence: <strong>${sentences ? Math.round(words / sentences) : 0}</strong><br/>
            Reading time: <strong>~${Math.max(1, Math.ceil(words / 220))} min</strong>
          </div>
          <div>
            <strong style="font-size:12.5px">Accessibility Checker</strong>
            ${issues.length ? `<ul style="padding-left:18px;font-size:12.5px;color:var(--od-warn)">${issues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p style="font-size:12.5px;color:var(--od-accent)">No accessibility issues detected.</p>'}
          </div>
        </div>
      `;
    }
  }

  /* ---------- Editor Input Handler ---------- */
  function onEditorInput() {
    updateOutlineAndStats();
    scheduleSave();
  }

  /* ---------- Open Share Dialog ---------- */
  function openShareDialog() {
    if (!currentDoc) return;
    const dlg = $('odShareDialog');
    const urlBase = `${window.location.origin}/open-docs/document/${currentDoc.id}`;
    const shareUrl = `${urlBase}?share=${encodeURIComponent(currentDoc.shareLink?.token || '')}`;
    $('odShareLinkToggle').checked = Boolean(currentDoc.shareLink?.enabled);
    $('odShareLinkRole').value = currentDoc.shareLink?.role || 'viewer';
    $('odShareLinkOut').value = shareUrl;
    $('odShareLinkBox').hidden = !currentDoc.shareLink?.enabled;

    const list = $('odCollabList');
    const cols = currentDoc.collaborators || [];
    list.innerHTML = cols.length
      ? cols.map((c) => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 10px;border:1px solid var(--od-line);border-radius:8px;font-size:12.5px">
            <span><strong>${esc(c.email)}</strong> (${esc(c.role)})</span>
            <button type="button" class="od-btn od-btn-sm od-btn-danger" data-rm-col="${esc(c.email)}">Revoke</button>
          </div>
        `).join('')
      : '<p style="font-size:12px;color:var(--od-subtle);margin:0">Only you have access right now.</p>';

    list.querySelectorAll('[data-rm-col]').forEach((b) => {
      b.addEventListener('click', async () => {
        const email = b.dataset.rmCol;
        currentDoc.collaborators = (currentDoc.collaborators || []).filter((c) => c.email !== email);
        await root.OpenDocsStorage.apiCall('share', 'POST', { id: currentDoc.id, removeEmail: email });
        await persistNow();
        openShareDialog();
        onToast(`Revoked access for ${email}.`);
      });
    });

    if (!dlg.open) dlg.showModal();
  }

  /* ---------- Mount Document into Editor ---------- */
  async function openDocument(doc, { shareToken = null } = {}) {
    currentDoc = doc;
    selectedVersionIdx = 0;
    currentShareToken = shareToken;
    selectedImgEl = null;
    activeTableCell = null;
    suggestionMode = false;

    const surf = $('odEditorSurface');
    const titleInp = $('odDocTitleInput');
    const hdr = $('odPageHeader');
    const ftrEd = $('odFooterEditable');

    if (titleInp) titleInp.value = doc.title || 'Untitled document';
    if (surf) {
      surf.innerHTML = root.OpenDocsIO.sanitizeHtml(doc.html || '<p></p>');
      surf.contentEditable = String(canEditCurrent());
      const settings = root.OpenDocsStorage.getWorkspaceSettings();
      surf.spellcheck = settings.spellCheck !== false;
      surf.lang = settings.language || 'en-IN';
    }
    if (hdr) hdr.innerHTML = root.OpenDocsIO.sanitizeHtml(doc.headerHtml || '');
    if (ftrEd) ftrEd.innerHTML = root.OpenDocsIO.sanitizeHtml(doc.footerHtml || 'OpenDocs by Open Sign');
    if ($('odStarDocBtn')) $('odStarDocBtn').textContent = doc.starred ? '★' : '☆';

    setSaveStatus('saved', 'Saved');
    applyPageSetup();
    updateOutlineAndStats();
    updateContextBar();
    renderSidePanel();

    // Connect live collaboration channel & presence heartbeat
    root.OpenDocsCollab.connect(doc.id, {
      shareToken,
      revision: doc.revision || 1,
      onRemoteState: ({ peers, updatedHtml, comments }) => {
        const row = $('odPresenceRow');
        if (row) {
          row.innerHTML = (peers || []).slice(0, 5).map((p) => {
            const init = (p.name || 'G').split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 2);
            return `<span class="od-avatar" style="background:${esc(p.color)}" title="${esc(p.name)} is viewing/editing">${esc(init)}</span>`;
          }).join('');
        }
        if (updatedHtml && document.activeElement !== surf) {
          surf.innerHTML = root.OpenDocsIO.sanitizeHtml(updatedHtml);
          currentDoc.html = updatedHtml;
          updateOutlineAndStats();
        }
        if (Array.isArray(comments)) {
          currentDoc.comments = comments;
          if (activeSideTab === 'comments') renderSidePanel();
        }
      },
    });
  }

  /* ---------- Wire All Editor Menus, Toolbar, Modals & Shortcuts Once ---------- */
  function initEditor({ toastFn, backFn }) {
    onToast = toastFn || onToast;
    onBackToWorkspace = backFn || onBackToWorkspace;

    const surf = $('odEditorSurface');
    if (!surf) return;

    // Input, Suggestion Mode interception & Paste/Drop Image handling
    surf.addEventListener('beforeinput', (e) => {
      if (!suggestionMode || !canEditCurrent()) return;
      if (e.inputType === 'insertText' && e.data) {
        e.preventDefault();
        insertHtmlAtCursor(`<span class="od-sugg-ins" title="Suggested insertion">${esc(e.data)}</span>`);
        renderSidePanel();
      }
    });
    surf.addEventListener('input', onEditorInput);
    document.addEventListener('selectionchange', () => { if (!$('odEditorView')?.classList.contains('od-hidden')) updateOutlineAndStats(); });

    surf.addEventListener('click', (e) => {
      const img = e.target.closest('img');
      if (selectedImgEl && selectedImgEl !== img) selectedImgEl.classList.remove('is-selected-img');
      selectedImgEl = img || null;
      if (selectedImgEl) selectedImgEl.classList.add('is-selected-img');
      activeTableCell = e.target.closest('td, th') || null;
      updateContextBar();
    });

    // Drag-and-drop & Clipboard Paste images directly into document
    const embedImageFile = (file) => {
      if (!file || !/^image\//i.test(file.type)) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (selectedImgEl) {
          selectedImgEl.src = reader.result;
          onEditorInput();
          onToast('Image replaced.');
        } else {
          insertHtmlAtCursor(`<figure><img src="${reader.result}" alt="${esc(file.name)}" style="width:72%;height:auto;" /><figcaption>${esc(file.name.replace(/\.[^.]+$/, ''))}</figcaption></figure><p></p>`);
          onToast('Image inserted.');
        }
      };
      reader.readAsDataURL(file);
    };

    surf.addEventListener('paste', (e) => {
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((i) => i.type.startsWith('image/'));
      if (imgItem) {
        e.preventDefault();
        embedImageFile(imgItem.getAsFile());
      }
    });
    surf.addEventListener('dragover', (e) => e.preventDefault());
    surf.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f && f.type.startsWith('image/')) {
        e.preventDefault();
        embedImageFile(f);
      }
    });

    $('odImgFileInput')?.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) embedImageFile(f);
    });

    $('odDocTitleInput')?.addEventListener('input', scheduleSave);
    $('odPageHeader')?.addEventListener('input', scheduleSave);
    $('odFooterEditable')?.addEventListener('input', scheduleSave);

    // Top bar actions
    $('odBackWsBtn')?.addEventListener('click', async () => {
      await persistNow();
      root.OpenDocsCollab.disconnect();
      onBackToWorkspace();
    });
    $('odStarDocBtn')?.addEventListener('click', async () => {
      if (!currentDoc) return;
      currentDoc.starred = !currentDoc.starred;
      $('odStarDocBtn').textContent = currentDoc.starred ? '★' : '☆';
      await persistNow();
      onToast(currentDoc.starred ? 'Document starred.' : 'Removed star.');
    });
    $('odUndoBtn')?.addEventListener('click', () => exec('undo'));
    $('odRedoBtn')?.addEventListener('click', () => exec('redo'));
    $('odHistoryBtn')?.addEventListener('click', () => openSideTab('versions'));
    $('odCommentsBtn')?.addEventListener('click', () => openSideTab('comments'));
    $('odShareBtn')?.addEventListener('click', openShareDialog);
    $('odCloseSideBtn')?.addEventListener('click', () => {
      $('odEdBody')?.classList.add('no-side');
      $('odEdBody')?.classList.remove('mob-side-open');
    });

    // Accessible Mobile Editor Overflow Menu
    const edMoreBtn = $('odEdMobMoreBtn');
    const edMoreMenu = $('odEdMobMoreMenu');
    const closeEdMore = (restoreFocus = false) => {
      if (!edMoreMenu || edMoreMenu.hidden) return;
      edMoreMenu.hidden = true;
      edMoreBtn?.setAttribute('aria-expanded', 'false');
      if (restoreFocus) edMoreBtn?.focus();
    };
    edMoreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = edMoreMenu?.hidden;
      if (edMoreMenu) edMoreMenu.hidden = !willOpen;
      edMoreBtn.setAttribute('aria-expanded', String(Boolean(willOpen)));
      if (willOpen) edMoreMenu?.querySelector('button')?.focus();
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.od-ed-mob-more-wrap')) closeEdMore(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && edMoreMenu && !edMoreMenu.hidden) closeEdMore(true);
    });
    edMoreMenu?.querySelectorAll('[data-ed-more]').forEach((b) => {
      b.addEventListener('click', async () => {
        const act = b.dataset.edMore;
        closeEdMore(false);
        if (act === 'history') openSideTab('versions');
        else if (act === 'comments') openSideTab('comments');
        else if (act === 'sign') $('odSendSignBtn')?.click();
        else if (act === 'star') $('odStarDocBtn')?.click();
        else if (act === 'undo') exec('undo');
        else if (act === 'redo') exec('redo');
        else if (act === 'print') window.print();
        else if (act === 'dl-pdf' && currentDoc) {
          await persistNow();
          const { blob, filename } = await root.OpenDocsIO.exportPdf(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
          onToast(`Downloaded ${filename}`);
        } else if (act === 'dl-docx' && currentDoc) {
          await persistNow();
          const { blob, filename } = await root.OpenDocsIO.exportDocx(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
          onToast(`Downloaded ${filename}`);
        }
      });
    });

    // Open Sign E-Signature Workflow Modal
    $('odSendSignBtn')?.addEventListener('click', async () => {
      if (!currentDoc) return;
      await persistNow();
      if (root.OpenDocsUpgrades?.openSendSignModal) {
        root.OpenDocsUpgrades.openSendSignModal();
      } else {
        await root.OpenDocsIO.handoffToOpenSign(currentDoc);
      }
    });

    // Formatting Toolbar Controls
    $('odBlockStyle')?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val === 'subtitle') insertHtmlAtCursor('<p class="od-subtitle">Document Subtitle</p>');
      else if (val === 'pre') exec('formatBlock', '<pre>');
      else if (val === 'blockquote') exec('formatBlock', '<blockquote>');
      else exec('formatBlock', `<${val}>`);
    });
    $('odFontFamily')?.addEventListener('change', (e) => exec('fontName', e.target.value));
    $('odFontSize')?.addEventListener('change', (e) => {
      const pt = e.target.value;
      exec('fontSize', '4');
      surf.querySelectorAll('font[size="4"]').forEach((f) => {
        const sp = document.createElement('span');
        sp.style.fontSize = `${pt}pt`;
        sp.innerHTML = f.innerHTML;
        f.replaceWith(sp);
      });
      onEditorInput();
    });
    $('odTextColor')?.addEventListener('input', (e) => exec('foreColor', e.target.value));
    $('odHiliteColor')?.addEventListener('input', (e) => exec('hiliteColor', e.target.value));
    $('odLineSpacing')?.addEventListener('change', (e) => applyParagraphStyle('lineHeight', e.target.value));
    $('odZoomSelect')?.addEventListener('change', (e) => {
      zoomPct = Number(e.target.value) || 100;
      applyPageSetup();
    });

    document.querySelectorAll('[data-cmd]').forEach((btn) => {
      btn.addEventListener('click', () => exec(btn.dataset.cmd));
    });

    // Menu Bar Dropdowns (File, Edit, View, Insert, Format, Tools)
    const closeMenus = () => {
      document.querySelectorAll('.od-menu-drop').forEach((d) => (d.hidden = true));
      document.querySelectorAll('.od-menu-btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    };
    document.querySelectorAll('.od-menu-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const drop = btn.nextElementSibling;
        const willOpen = drop.hidden;
        closeMenus();
        drop.hidden = !willOpen;
        btn.setAttribute('aria-expanded', String(willOpen));
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.od-menu-wrap')) closeMenus();
    });

    // Handle All Menu Actions
    document.querySelectorAll('[data-menu-act]').forEach((item) => {
      item.addEventListener('click', async () => {
        const act = item.dataset.menuAct;
        closeMenus();
        if (!currentDoc) return;

        if (act === 'new-doc') {
          await persistNow();
          const nd = await root.OpenDocsStorage.createDocument({ title: 'Untitled document', html: '<h1>Untitled Document</h1><p>Start writing here...</p>' });
          root.OpenDocsApp.navigate(`/open-docs/document/${nd.id}`);
        } else if (act === 'open-ws') {
          await persistNow();
          onBackToWorkspace();
        } else if (act === 'rename') {
          $('odDocTitleInput')?.focus();
          $('odDocTitleInput')?.select();
        } else if (act === 'copy-doc') {
          await persistNow();
          const cp = await root.OpenDocsStorage.createDocument({ title: `Copy of ${currentDoc.title}`, html: currentDoc.html });
          root.OpenDocsApp.navigate(`/open-docs/document/${cp.id}`);
          onToast('Created a copy of this document.');
        } else if (act === 'save-template') {
          await persistNow();
          const cat = window.prompt('Template category (Business, HR, Legal, Education, Personal):', 'Business') || 'Business';
          await root.OpenDocsStorage.saveCustomTemplate({ title: currentDoc.title, category: cat, html: currentDoc.html });
          onToast(`Saved "${currentDoc.title}" to Template Library.`);
        } else if (act === 'import') {
          $('odImportDocInput')?.click();
        } else if (act === 'dl-docx') {
          await persistNow();
          const { blob, filename } = await root.OpenDocsIO.exportDocx(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
          onToast(`Downloaded ${filename}`);
        } else if (act === 'dl-pdf') {
          await persistNow();
          const { blob, filename } = await root.OpenDocsIO.exportPdf(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
          onToast(`Downloaded ${filename}`);
        } else if (act === 'dl-txt') {
          const { blob, filename } = root.OpenDocsIO.exportTxt(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
        } else if (act === 'dl-html') {
          const { blob, filename } = root.OpenDocsIO.exportHtml(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
        } else if (act === 'dl-rtf') {
          const { blob, filename } = root.OpenDocsIO.exportRtf(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
        } else if (act === 'dl-md') {
          await persistNow();
          const { blob, filename } = root.OpenDocsIO.exportMarkdown(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
          onToast(`Downloaded ${filename}`);
        } else if (act === 'dl-odt') {
          await persistNow();
          const { blob, filename } = await root.OpenDocsIO.exportOdt(currentDoc);
          root.OpenDocsIO.triggerDownload(blob, filename);
          onToast(`Downloaded ${filename}`);
        } else if (act === 'reading-mode') {
          const sh = $('odEditorView');
          const reading = sh.classList.toggle('is-reading');
          $('odEditorSurface').contentEditable = reading ? 'false' : (canEditCurrent() ? 'true' : 'false');
          onToast(reading ? 'Reading mode enabled (View → Reading Mode to edit).' : 'Editing mode restored.');
        } else if (act === 'dark-mode') {
          root.OpenDocsUpgrades?.toggleDarkMode();
        } else if (act === 'ins-toc') {
          insertHtmlAtCursor(root.OpenDocsSmart.buildTocHtml($('odEditorSurface')));
          onToast('Inserted automatic Table of Contents.');
        } else if (act === 'ins-cover') {
          insertHtmlAtCursor(`<div class="od-cover-block"><h1>${esc(currentDoc.title || 'Document Title')}</h1><p class="od-subtitle">Prepared by {{name}} · {{company}} · {{date}}</p></div><div class="od-page-break" contenteditable="false">Page Break</div><p></p>`);
        } else if (act === 'ins-secbreak') {
          insertHtmlAtCursor('<div class="od-page-break" contenteditable="false">Section Break</div><p></p>');
        } else if (act === 'ins-chart') {
          root.OpenDocsUpgrades?.promptInsertChart();
        } else if (act === 'smart-vars') {
          root.OpenDocsUpgrades?.openVariablesModal();
        } else if (act === 'reusable-blocks') {
          root.OpenDocsUpgrades?.openBlocksModal();
        } else if (act === 'local-assistant') {
          root.OpenDocsUpgrades?.openAssistantModal();
        } else if (act === 'word-goal') {
          const val = window.prompt('Target word count goal (0 to disable):', String(currentDoc.wordGoal || 500));
          if (val !== null) { currentDoc.wordGoal = Math.max(0, parseInt(val, 10) || 0); updateOutlineAndStats(); await persistNow(); }
        } else if (act === 'shortcuts') {
          $('odShortcutsDialog')?.showModal();
        } else if (act === 'open-pdf-editor') {
          await persistNow();
          onToast('Exporting PDF to Open Sign PDF Editor...');
          await root.OpenDocsIO.handoffToPdfEditor(currentDoc);
        } else if (act === 'print') {
          window.print();
        } else if (act === 'versions') {
          openSideTab('versions');
        } else if (act === 'page-setup') {
          openSideTab('setup');
        } else if (act === 'undo') exec('undo');
        else if (act === 'redo') exec('redo');
        else if (act === 'cut') exec('cut');
        else if (act === 'copy') exec('copy');
        else if (act === 'paste-plain') {
          try {
            const t = await navigator.clipboard.readText();
            insertHtmlAtCursor(esc(t).replace(/\n/g, '<br/>'));
          } catch (_) { onToast('Use Ctrl/Cmd+Shift+V to paste plain text.'); }
        } else if (act === 'select-all') exec('selectAll');
        else if (act === 'find-replace') $('odFindDialog')?.showModal();
        else if (act === 'focus-mode') $('odEditorView')?.classList.toggle('is-focus');
        else if (act === 'fullscreen') {
          if (!document.fullscreenElement) document.documentElement.requestFullscreen?.();
          else document.exitFullscreen?.();
        } else if (act === 'toggle-ruler') $('odEdRuler').hidden = !$('odEdRuler').hidden;
        else if (act === 'toggle-outline') $('odEdBody')?.classList.toggle('no-outline');
        else if (act === 'toggle-comments') openSideTab('comments');
        else if (act === 'ins-table') {
          insertHtmlAtCursor('<table><thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead><tbody><tr><td>Cell 1</td><td>Cell 2</td><td>Cell 3</td></tr><tr><td>Cell 4</td><td>Cell 5</td><td>Cell 6</td></tr></tbody></table><p></p>');
        } else if (act === 'ins-image') $('odImgFileInput')?.click();
        else if (act === 'ins-link') {
          const url = window.prompt('Enter URL:', 'https://');
          if (url && url.trim()) exec('createLink', url.trim());
        } else if (act === 'ins-pagebreak') {
          insertHtmlAtCursor('<div class="od-page-break" contenteditable="false">Page Break</div><p></p>');
        } else if (act === 'ins-hr') exec('insertHorizontalRule');
        else if (act === 'ins-date') insertHtmlAtCursor(new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }));
        else if (act === 'ins-checklist') insertHtmlAtCursor('<ul class="od-checklist"><li><input type="checkbox" /> Task item 1</li><li><input type="checkbox" /> Task item 2</li></ul><p></p>');
        else if (act === 'ins-callout') insertHtmlAtCursor('<div class="od-callout"><strong>Note:</strong> Highlight key context or instructions here.</div><p></p>');
        else if (act === 'ins-textbox') insertHtmlAtCursor('<div class="od-textbox">Editable text box content...</div><p></p>');
        else if (act === 'ins-code') insertHtmlAtCursor('<pre><code>// Code snippet\nconst status = "ready";</code></pre><p></p>');
        else if (act === 'ins-footnote') {
          const note = window.prompt('Footnote text:');
          if (note) {
            const idx = surf.querySelectorAll('sup.od-fn-ref').length + 1;
            insertHtmlAtCursor(`<sup class="od-fn-ref">[${idx}]</sup>`);
            surf.insertAdjacentHTML('beforeend', `<p style="font-size:11.5px;color:var(--od-subtle);border-top:1px solid var(--od-line);padding-top:6px"><sup>[${idx}]</sup> ${esc(note)}</p>`);
            onEditorInput();
          }
        } else if (act === 'ins-equation') {
          const eq = window.prompt('Insert mathematical expression:', 'E = mc²   or   ∑ (xᵢ − μ)² / N');
          if (eq) insertHtmlAtCursor(`<span style="font-family:Georgia,serif;font-style:italic;background:var(--od-soft);padding:2px 6px;border-radius:4px">${esc(eq)}</span> `);
        } else if (act === 'ins-symbol') {
          const sym = window.prompt('Choose symbol to insert: © ® ™ § ¶ — • ✓ ₹ € £ ± ≠ ≤ ≥', '✓');
          if (sym) insertHtmlAtCursor(esc(sym));
        } else if (act === 'ins-drawing') {
          $('odDrawDialog')?.showModal();
        } else if (act === 'dir-rtl') applyParagraphStyle('direction', 'rtl');
        else if (act === 'dir-ltr') applyParagraphStyle('direction', 'ltr');
        else if (act === 'clear-fmt') exec('removeFormat');
        else if (act === 'word-count' || act === 'a11y-check') openSideTab('a11y');
        else if (act === 'toggle-spell') {
          surf.spellcheck = !surf.spellcheck;
          root.OpenDocsStorage.saveWorkspaceSettings({ spellCheck: surf.spellcheck });
          onToast(`Spell check ${surf.spellcheck ? 'enabled' : 'disabled'}.`);
        } else if (act === 'set-lang') {
          const lang = window.prompt('Document language code (e.g. en-IN, en-US, en-GB, hi-IN, fr-FR):', surf.lang || 'en-IN');
          if (lang) {
            surf.lang = lang.trim();
            root.OpenDocsStorage.saveWorkspaceSettings({ language: surf.lang });
            onToast(`Language set to ${surf.lang}.`);
          }
        }
      });
    });

    // Find & Replace Dialog
    $('odFindCloseBtn')?.addEventListener('click', () => $('odFindDialog').close());
    const updateFindCount = () => {
      const f = $('odFindInp')?.value || '';
      const out = $('odFindMatchCount');
      if (!out) return;
      if (!f) { out.textContent = ''; return; }
      const cs = Boolean($('odFindCase')?.checked);
      const ww = Boolean($('odFindWhole')?.checked);
      const escF = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(ww ? `\\b${escF}\\b` : escF, cs ? 'g' : 'gi');
      const hits = ((surf.innerText || '').match(re) || []).length;
      out.textContent = `${hits} match${hits === 1 ? '' : 'es'} found`;
    };
    $('odFindInp')?.addEventListener('input', updateFindCount);
    $('odFindCase')?.addEventListener('change', updateFindCount);
    $('odFindWhole')?.addEventListener('change', updateFindCount);
    $('odReplaceAllBtn')?.addEventListener('click', () => {
      const f = $('odFindInp').value;
      const r = $('odReplaceInp').value;
      if (!f) return;
      const cs = Boolean($('odFindCase')?.checked);
      const ww = Boolean($('odFindWhole')?.checked);
      const escF = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(ww ? `\\b${escF}\\b` : escF, cs ? 'g' : 'gi');
      const walker = document.createTreeWalker(surf, NodeFilter.SHOW_TEXT);
      let count = 0;
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach((tn) => {
        const m = tn.nodeValue.match(re);
        if (m) { count += m.length; tn.nodeValue = tn.nodeValue.replace(re, r); }
      });
      onEditorInput();
      $('odFindDialog').close();
      onToast(`Replaced ${count} match(es).`);
    });

    // Drawing Pad Modal
    const dCanvas = $('odDrawCanvas');
    if (dCanvas) {
      const dCtx = dCanvas.getContext('2d');
      dCtx.strokeStyle = '#1b2522';
      dCtx.lineWidth = 2.5;
      dCtx.lineCap = 'round';
      let drawing = false;
      const pos = (e) => {
        const b = dCanvas.getBoundingClientRect();
        return { x: ((e.clientX - b.left) / b.width) * dCanvas.width, y: ((e.clientY - b.top) / b.height) * dCanvas.height };
      };
      dCanvas.addEventListener('pointerdown', (e) => { drawing = true; const p = pos(e); dCtx.beginPath(); dCtx.moveTo(p.x, p.y); });
      dCanvas.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); dCtx.lineTo(p.x, p.y); dCtx.stroke(); });
      window.addEventListener('pointerup', () => (drawing = false));
      $('odDrawClearBtn')?.addEventListener('click', () => dCtx.clearRect(0, 0, dCanvas.width, dCanvas.height));
      $('odDrawCloseBtn')?.addEventListener('click', () => $('odDrawDialog').close());
      $('odDrawInsertBtn')?.addEventListener('click', () => {
        const url = dCanvas.toDataURL('image/png');
        insertHtmlAtCursor(`<figure><img src="${url}" alt="Inserted drawing" style="width:60%;height:auto;" /><figcaption>Drawing</figcaption></figure><p></p>`);
        $('odDrawDialog').close();
        dCtx.clearRect(0, 0, dCanvas.width, dCanvas.height);
      });
    }

    // Share Dialog Controls
    $('odShareCloseBtn')?.addEventListener('click', () => $('odShareDialog').close());
    $('odInviteBtn')?.addEventListener('click', async () => {
      const email = ($('odInviteEmail')?.value || '').trim().toLowerCase();
      const role = $('odInviteRole')?.value || 'editor';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        onToast('Enter a valid collaborator email address.');
        return;
      }
      currentDoc.collaborators = (currentDoc.collaborators || []).filter((c) => c.email !== email);
      currentDoc.collaborators.push({ email, role, addedAt: Date.now() });
      currentDoc.shared = true;
      await root.OpenDocsStorage.apiCall('share', 'POST', { id: currentDoc.id, inviteEmail: email, inviteRole: role });
      await persistNow();
      $('odInviteEmail').value = '';
      openShareDialog();
      onToast(`Invited ${email} as ${role}.`);
    });
    const syncShareLink = async () => {
      const enabled = $('odShareLinkToggle').checked;
      const role = $('odShareLinkRole').value;
      currentDoc.shareLink = { ...(currentDoc.shareLink || {}), enabled, role };
      currentDoc.shared = enabled || (currentDoc.collaborators || []).length > 0;
      $('odShareLinkBox').hidden = !enabled;
      await root.OpenDocsStorage.apiCall('share', 'POST', { id: currentDoc.id, linkEnabled: enabled, linkRole: role });
      await persistNow();
    };
    $('odShareLinkToggle')?.addEventListener('change', syncShareLink);
    $('odShareLinkRole')?.addEventListener('change', syncShareLink);
    $('odCopyShareLinkBtn')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText($('odShareLinkOut').value);
        onToast('Share link copied to clipboard.');
      } catch (_) {}
    });

    // Keyboard shortcuts (Ctrl/Cmd+S manual save, Ctrl/Cmd+F find)
    document.addEventListener('keydown', (e) => {
      if ($('odEditorView')?.classList.contains('od-hidden')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        persistNow({ createVersion: true });
        onToast('Document saved.');
      }
    });
  }

  root.OpenDocsEditor = {
    initEditor,
    openDocument,
    persistNow,
    openShareDialog,
    getCurrentDoc: () => currentDoc,
    exec,
    insertHtmlAtCursor,
    applyParagraphStyle,
    openSideTab,
    onEditorInput,
    applyPageSetup,
    updateOutlineAndStats,
  };
})(typeof window !== 'undefined' ? window : globalThis);

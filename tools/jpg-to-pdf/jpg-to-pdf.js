(() => {
  'use strict';

  const NS = window.OpenSignJpgToPdf;
  if (!NS) return;

  const $ = (id) => document.getElementById(id);

  const state = {
    images: [], // { id, file, name, size, width, height, orientation, dpiX, dpiY, thumbUrl }
    selectedIndex: 0,
    dragIndex: null,
    isConverting: false,
    result: null, // { blobUrl, filename, size, pageCount, pageSizeLabel }
    settings: {
      pageSize: 'a4',
      orientation: 'auto',
      marginPreset: 'small',
      customMarginMm: 12,
      scaling: 'fit',
      quality: 'high',
      filename: 'converted-images.pdf',
      backgroundColor: '#FFFFFF',
      addPageNumbers: false,
      pageNumberPosition: 'bottom-center',
      footerText: '',
      pageSpacingMm: 0,
    },
  };

  let uidCounter = 0;
  let previewJobId = 0;
  let previewImgCache = { id: null, url: null, img: null };

  const SCALING_HELP = {
    fit: 'Fit to Page: Preserves the complete image within page boundaries without cropping.',
    fill: 'Fill Page: Fills the printable page area completely, cropping image edges symmetrically where needed.',
    original: 'Original Size: Places the image at its physical size using DPI metadata (defaults to 96 DPI when missing).',
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function showAlert(msg, tone = 'error') {
    const box = $('jpAlert');
    const txt = $('jpAlertMsg');
    if (!box || !txt) return;
    box.dataset.tone = tone;
    txt.textContent = msg;
    box.hidden = false;
  }

  function clearAlert() {
    const box = $('jpAlert');
    if (box) box.hidden = true;
  }

  function revokeResultUrl() {
    if (state.result?.blobUrl) {
      URL.revokeObjectURL(state.result.blobUrl);
      state.result = null;
    }
  }

  function clearPreviewCache() {
    if (previewImgCache.url) URL.revokeObjectURL(previewImgCache.url);
    previewImgCache = { id: null, url: null, img: null };
  }

  function totalWorkspaceBytes() {
    return state.images.reduce((sum, im) => sum + (im.size || 0), 0);
  }

  /* =========================================================================
     1. FILE UPLOAD & VALIDATION (Multi-Batch, Duplicate Filename Safe)
     ========================================================================= */
  async function handleFiles(fileList) {
    if (state.isConverting) {
      showToast('Please wait for the current conversion to finish.');
      return;
    }
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;

    clearAlert();
    const errors = [];
    let added = 0;

    for (const file of incoming) {
      const res = await NS.Validation.validateJpgFile(file, state.images.length, totalWorkspaceBytes());
      if (!res.valid) {
        errors.push(res.error);
        continue;
      }

      let thumbUrl;
      try {
        thumbUrl = await NS.Processing.createThumbnailUrl(file, 220);
      } catch (_) {
        thumbUrl = URL.createObjectURL(file);
      }

      state.images.push({
        id: `img_${Date.now().toString(36)}_${++uidCounter}`,
        file,
        name: res.name,
        size: res.size,
        width: res.width,
        height: res.height,
        orientation: res.orientation,
        dpiX: res.dpiX,
        dpiY: res.dpiY,
        thumbUrl,
      });
      added++;
    }

    if (added > 0) {
      revokeResultUrl();
      if (state.selectedIndex >= state.images.length) state.selectedIndex = 0;
      showToast(`Added ${added} JPG image${added === 1 ? '' : 's'}.`);
    }

    if (errors.length) {
      const msg = errors.length === 1
        ? errors[0]
        : `${errors.length} file(s) skipped: ${errors.slice(0, 3).join(' • ')}${errors.length > 3 ? ` (+${errors.length - 3} more)` : ''}`;
      showAlert(msg, added > 0 ? 'warn' : 'error');
    }

    syncUI();
  }

  /* =========================================================================
     2. IMAGE REORDERING, REMOVAL & FULL INSPECTION MODAL
     ========================================================================= */
  function moveImage(fromIdx, toIdx) {
    if (state.isConverting) return;
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= state.images.length || toIdx >= state.images.length || fromIdx === toIdx) return;

    const selectedId = state.images[state.selectedIndex]?.id;
    const [moved] = state.images.splice(fromIdx, 1);
    state.images.splice(toIdx, 0, moved);

    if (selectedId) {
      const newIdx = state.images.findIndex((x) => x.id === selectedId);
      state.selectedIndex = newIdx >= 0 ? newIdx : toIdx;
    }

    revokeResultUrl();
    syncUI();
  }

  function removeImage(index) {
    if (state.isConverting) return;
    if (index < 0 || index >= state.images.length) return;
    const [removed] = state.images.splice(index, 1);
    if (removed?.thumbUrl) URL.revokeObjectURL(removed.thumbUrl);
    if (previewImgCache.id === removed?.id) clearPreviewCache();

    if (state.selectedIndex >= state.images.length) {
      state.selectedIndex = Math.max(0, state.images.length - 1);
    }

    revokeResultUrl();
    clearAlert();
    syncUI();
  }

  function clearAllImages(keepResult = false) {
    if (state.isConverting) return;
    for (const im of state.images) {
      if (im.thumbUrl) URL.revokeObjectURL(im.thumbUrl);
    }
    state.images = [];
    state.selectedIndex = 0;
    clearPreviewCache();
    if (!keepResult) revokeResultUrl();
    clearAlert();
    syncUI();
  }

  let modalObjUrl = null;
  function openInspectModal(index) {
    const item = state.images[index];
    const dlg = $('jpInspectModal');
    if (!item || !dlg) return;

    if (modalObjUrl) URL.revokeObjectURL(modalObjUrl);
    modalObjUrl = URL.createObjectURL(item.file);

    $('jpModalTitle').textContent = `Page ${index + 1} — ${item.name}`;
    $('jpModalImg').src = modalObjUrl;
    $('jpModalImg').alt = `Preview of ${item.name}`;
    $('jpModalMeta').textContent = `${item.width} × ${item.height} px · ${NS.Validation.formatBytes(item.size)}${item.dpiX ? ` · ${item.dpiX} DPI` : ''}`;

    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  function closeInspectModal() {
    const dlg = $('jpInspectModal');
    if (!dlg) return;
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
    if (modalObjUrl) {
      URL.revokeObjectURL(modalObjUrl);
      modalObjUrl = null;
    }
  }

  /* =========================================================================
     3. LIVE LIGHTWEIGHT CANVAS PDF PREVIEW (Shares pdfLayout.js Math!)
     ========================================================================= */
  async function renderLivePreview() {
    const canvas = $('jpPreviewCanvas');
    const counter = $('jpPreviewCounter');
    const specEl = $('jpPreviewSpec');
    const prevBtn = $('jpPrevPageBtn');
    const nextBtn = $('jpNextPageBtn');
    if (!canvas || !state.images.length) return;

    const total = state.images.length;
    const idx = Math.max(0, Math.min(total - 1, state.selectedIndex));
    state.selectedIndex = idx;
    const item = state.images[idx];

    if (counter) counter.textContent = `Page ${idx + 1} of ${total}`;
    if (prevBtn) prevBtn.disabled = idx <= 0;
    if (nextBtn) nextBtn.disabled = idx >= total - 1;

    const layout = NS.Layout.computePageLayout(item, state.settings);
    const sizeLabel = NS.Layout.PAGE_SIZES_PT[state.settings.pageSize]?.label || 'A4';
    if (specEl) {
      const mmW = Math.round(layout.pageW / NS.Layout.MM_TO_PT);
      const mmH = Math.round(layout.pageH / NS.Layout.MM_TO_PT);
      specEl.textContent = `${sizeLabel} · ${layout.resolvedOrientation[0].toUpperCase() + layout.resolvedOrientation.slice(1)} (${mmW} × ${mmH} mm)`;
    }

    const jobId = ++previewJobId;

    // Decode & cache the currently selected full image only when selected image changes
    let htmlImg;
    if (previewImgCache.id === item.id && previewImgCache.img) {
      htmlImg = previewImgCache.img;
    } else {
      clearPreviewCache();
      const objUrl = URL.createObjectURL(item.file);
      try {
        htmlImg = await NS.Processing.loadHtmlImage(objUrl);
        if (jobId !== previewJobId) {
          URL.revokeObjectURL(objUrl);
          return;
        }
        previewImgCache = { id: item.id, url: objUrl, img: htmlImg };
      } catch (_) {
        URL.revokeObjectURL(objUrl);
        return;
      }
    }

    if (jobId !== previewJobId) return;

    // Render scaled page representation onto canvas using identical layout coordinates
    const maxPreviewW = 460;
    const maxPreviewH = 350;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(maxPreviewW / layout.pageW, maxPreviewH / layout.pageH);
    const cssW = Math.max(120, Math.round(layout.pageW * scale));
    const cssH = Math.max(120, Math.round(layout.pageH * scale));

    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);

    // 1. Page Background
    const bgHex = state.settings.backgroundColor || '#FFFFFF';
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, layout.pageW, layout.pageH);

    // 2. Subtle margin guide outline when margins > 0
    if (layout.marginPt > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(5, 108, 184, 0.14)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1 / scale;
      ctx.strokeRect(layout.boxX, layout.boxYTop, layout.boxW, layout.boxH);
      ctx.restore();
    }

    // 3. Image Placement (Exact Fit / Fill / Original match with pdfGenerator.js)
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (layout.cropSrc) {
      ctx.drawImage(
        htmlImg,
        layout.cropSrc.sx,
        layout.cropSrc.sy,
        layout.cropSrc.sw,
        layout.cropSrc.sh,
        layout.drawX,
        layout.drawYTop,
        layout.drawW,
        layout.drawH
      );
    } else {
      ctx.drawImage(htmlImg, layout.drawX, layout.drawYTop, layout.drawW, layout.drawH);
    }

    // 4. Optional Footer Text & Page Number Preview
    const wantFooter = (state.settings.footerText || '').trim();
    const wantNums = Boolean(state.settings.addPageNumbers);
    if (wantFooter || wantNums) {
      const bgRgb = NS.Layout.hexToRgb01(bgHex);
      const luma = 0.2126 * bgRgb.r + 0.7152 * bgRgb.g + 0.0722 * bgRgb.b;
      ctx.fillStyle = luma < 0.48 ? '#EBEDF5' : '#525C70';
      ctx.font = '10px "Plus Jakarta Sans", Helvetica, Arial, sans-serif';
      ctx.textBaseline = 'bottom';

      const padX = Math.max(20, layout.marginPt);
      const pos = state.settings.pageNumberPosition || 'bottom-center';

      if (wantFooter) {
        const cleanFoot = wantFooter.slice(0, 90);
        const fAlignRight = pos === 'bottom-left' && wantNums;
        ctx.textAlign = fAlignRight ? 'right' : 'left';
        ctx.fillText(cleanFoot, fAlignRight ? layout.pageW - padX : padX, layout.pageH - 10);
      }

      if (wantNums) {
        const label = `Page ${idx + 1} of ${total}`;
        if (pos === 'bottom-left') {
          ctx.textAlign = 'left';
          ctx.fillText(label, padX, layout.pageH - 10);
        } else if (pos === 'bottom-right') {
          ctx.textAlign = 'right';
          ctx.fillText(label, layout.pageW - padX, layout.pageH - 10);
        } else if (pos === 'top-right') {
          ctx.textAlign = 'right';
          ctx.textBaseline = 'top';
          ctx.fillText(label, layout.pageW - padX, 10);
        } else {
          ctx.textAlign = 'center';
          ctx.fillText(label, layout.pageW / 2, layout.pageH - 10);
        }
      }
    }
  }

  /* =========================================================================
     4. RENDER IMAGE LIST & SYNC WORKSPACE UI
     ========================================================================= */
  function renderImageList() {
    const ul = $('jpImageList');
    if (!ul) return;

    const total = state.images.length;
    ul.innerHTML = state.images.map((item, idx) => `
      <li class="jp-image-item${idx === state.selectedIndex ? ' is-selected' : ''}" draggable="true" data-idx="${idx}">
        <span class="jp-drag-handle" title="Drag to reorder" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>
        </span>

        <button type="button" class="jp-thumb-wrap" data-action="select" data-idx="${idx}" aria-label="Select page ${idx + 1}: ${esc(item.name)}">
          <img src="${esc(item.thumbUrl)}" alt="Thumbnail of ${esc(item.name)}" loading="lazy" />
          <span class="jp-page-badge">${idx + 1}</span>
        </button>

        <div class="jp-img-info" data-action="select" data-idx="${idx}" style="cursor:pointer">
          <span class="jp-img-name" title="${esc(item.name)}">${esc(item.name)}</span>
          <span class="jp-img-meta">
            <span>Page ${idx + 1}</span>
            <span>${item.width} × ${item.height}px</span>
            <span>${NS.Validation.formatBytes(item.size)}</span>
          </span>
        </div>

        <div class="jp-img-controls">
          <button type="button" class="jp-mini-icon-btn" data-action="preview" data-idx="${idx}" title="Inspect full image" aria-label="Preview ${esc(item.name)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button type="button" class="jp-mini-icon-btn" data-action="up" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''} title="Move up" aria-label="Move ${esc(item.name)} up">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>
          </button>
          <button type="button" class="jp-mini-icon-btn" data-action="down" data-idx="${idx}" ${idx === total - 1 ? 'disabled' : ''} title="Move down" aria-label="Move ${esc(item.name)} down">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <button type="button" class="jp-mini-icon-btn is-remove" data-action="remove" data-idx="${idx}" title="Remove image" aria-label="Remove ${esc(item.name)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </li>
    `).join('');

    // Wire Drag-and-Drop reordering cleanly
    ul.querySelectorAll('.jp-image-item').forEach((li) => {
      const idx = Number(li.dataset.idx);

      li.addEventListener('dragstart', (e) => {
        if (state.isConverting) { e.preventDefault(); return; }
        state.dragIndex = idx;
        li.classList.add('is-dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', String(idx)); } catch (_) {}
      });

      li.addEventListener('dragover', (e) => {
        if (state.dragIndex === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        li.classList.add('is-drag-target');
      });

      li.addEventListener('dragleave', () => {
        li.classList.remove('is-drag-target');
      });

      li.addEventListener('drop', (e) => {
        if (state.dragIndex === null) return;
        e.preventDefault();
        li.classList.remove('is-drag-target');
        const from = state.dragIndex;
        state.dragIndex = null;
        moveImage(from, idx);
      });

      li.addEventListener('dragend', () => {
        state.dragIndex = null;
        ul.querySelectorAll('.jp-image-item').forEach((el) => el.classList.remove('is-dragging', 'is-drag-target'));
      });
    });
  }

  function syncUI() {
    const hasImages = state.images.length > 0;
    const hasResult = Boolean(state.result);

    $('jpDropzone').hidden = hasImages || hasResult;
    $('jpWorkspace').hidden = !hasImages || hasResult;
    $('jpResultCard').hidden = !hasResult;

    if (hasImages && !hasResult) {
      const cnt = state.images.length;
      $('jpCountStat').textContent = `${cnt} image${cnt === 1 ? '' : 's'}`;
      $('jpPagesStat').textContent = `${cnt} PDF page${cnt === 1 ? '' : 's'}`;
      $('jpTotalSizeStat').textContent = NS.Validation.formatBytes(totalWorkspaceBytes());
      renderImageList();
      renderLivePreview();
    }

    if (hasResult) {
      $('jpResFilename').textContent = state.result.filename;
      $('jpResPages').textContent = `${state.result.pageCount} page${state.result.pageCount === 1 ? '' : 's'}`;
      $('jpResSize').textContent = NS.Validation.formatBytes(state.result.size);
      $('jpResPageSize').textContent = state.result.pageSizeLabel;
    }

    // Sync settings lock while converting
    const convertBtn = $('jpConvertBtn');
    if (convertBtn) {
      convertBtn.disabled = state.isConverting;
      convertBtn.textContent = state.isConverting ? 'Converting...' : 'Convert to PDF';
    }
    $('jpProgressBox').hidden = !state.isConverting;
  }

  /* =========================================================================
     5. CONVERSION WORKFLOW & DOWNLOAD
     ========================================================================= */
  async function startConversion() {
    if (state.isConverting) return;

    if (!state.images.length) {
      showAlert('Please upload at least one JPG image to continue.');
      return;
    }

    // Validate custom margin & page spacing before conversion
    if (state.settings.marginPreset === 'custom') {
      const mm = Number(state.settings.customMarginMm);
      const base = NS.Layout.PAGE_SIZES_PT[state.settings.pageSize] || NS.Layout.PAGE_SIZES_PT.a4;
      const checkW = base.w || 595;
      const checkH = base.h || 842;
      const check = NS.Validation.validateCustomMargin(mm * NS.Layout.MM_TO_PT, checkW, checkH);
      if (!check.valid) {
        showAlert(check.error);
        return;
      }
    }

    clearAlert();
    revokeResultUrl();
    state.isConverting = true;
    setSettingsDisabled(true);
    syncUI();

    try {
      const out = await NS.Generator.generatePdfFromImages(
        state.images,
        { ...state.settings },
        ({ stage, percent }) => {
          const stEl = $('jpProgressStage');
          const pctEl = $('jpProgressPct');
          const fillEl = $('jpProgressFill');
          if (stEl) stEl.textContent = stage;
          if (pctEl) pctEl.textContent = `${percent}%`;
          if (fillEl) fillEl.style.width = `${percent}%`;
        }
      );

      const blobUrl = URL.createObjectURL(out.blob);
      const sizeLabel = NS.Layout.PAGE_SIZES_PT[state.settings.pageSize]?.label || 'A4';

      state.result = {
        blobUrl,
        filename: out.filename,
        size: out.size,
        pageCount: out.pageCount,
        pageSizeLabel: sizeLabel,
      };
      state.isConverting = false;
      setSettingsDisabled(false);
      syncUI();
      $('jpResultCard')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      showToast('Your PDF is ready to download!');
    } catch (err) {
      state.isConverting = false;
      setSettingsDisabled(false);
      syncUI();
      const friendly = /memory|allocation|quota/i.test(err?.message || '')
        ? 'Browser memory limit reached while processing these images. Try selecting "Standard" quality or converting fewer images at once.'
        : (err?.message || 'Conversion failed. Your uploaded images and settings are preserved — please try again.');
      showAlert(friendly, 'error');
    }
  }

  function setSettingsDisabled(disabled) {
    document.querySelectorAll('#jpSettingsCard input, #jpSettingsCard select, #jpSettingsCard button').forEach((el) => {
      if (el.id !== 'jpMobSettingsToggle') el.disabled = disabled;
    });
  }

  function triggerDownload() {
    if (!state.result?.blobUrl) {
      showAlert('PDF download link expired. Please convert your images again.');
      return;
    }
    try {
      const a = document.createElement('a');
      a.href = state.result.blobUrl;
      a.download = state.result.filename;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast(`Downloading ${state.result.filename}`);
    } catch (_) {
      showAlert('Browser blocked the automatic download. Please allow downloads for this site and click Download PDF again.');
    }
  }

  /* =========================================================================
     6. EVENT WIRING (Upload, Settings, Preview, FAQ Accordion, Lifecycle)
     ========================================================================= */
  function bindDropTarget(el) {
    if (!el) return;
    ['dragenter', 'dragover'].forEach((ev) => {
      el.addEventListener(ev, (e) => {
        if (state.dragIndex !== null) return; // Internal list reorder drag
        e.preventDefault();
        e.stopPropagation();
        el.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      el.addEventListener(ev, (e) => {
        if (state.dragIndex !== null) return;
        e.preventDefault();
        e.stopPropagation();
        el.classList.remove('is-dragover');
      });
    });
    el.addEventListener('drop', (e) => {
      if (state.dragIndex !== null) return;
      if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
    });
  }

  function bindSegmentedGroup(groupId, settingKey, onChange) {
    const grp = $(groupId);
    if (!grp) return;
    grp.querySelectorAll('.jp-seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.isConverting) return;
        const val = btn.dataset.val;
        state.settings[settingKey] = val;
        grp.querySelectorAll('.jp-seg-btn').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
        if (typeof onChange === 'function') onChange(val);
        renderLivePreview();
      });
    });
  }

  function initFaqAccordion() {
    document.querySelectorAll('.jp-faq-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panelId = btn.getAttribute('aria-controls');
        const panel = panelId ? $(panelId) : null;
        const willOpen = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(willOpen));
        panel?.classList.toggle('is-open', willOpen);
      });
    });
  }

  function boot() {
    // File Input & Drag-Drop Targets
    const fileInput = $('jpFileInput');
    fileInput?.addEventListener('change', (e) => {
      if (e.target.files?.length) handleFiles(e.target.files);
      e.target.value = '';
    });

    bindDropTarget($('jpDropzone'));
    bindDropTarget($('jpAddDropStrip'));

    $('jpAddMoreBtn')?.addEventListener('click', () => fileInput?.click());
    $('jpClearAllBtn')?.addEventListener('click', () => clearAllImages(false));
    $('jpAlertClose')?.addEventListener('click', clearAlert);

    // Delegated Image List Actions
    $('jpImageList')?.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.dataset.action;
      const idx = Number(target.dataset.idx);
      if (action === 'select') {
        state.selectedIndex = idx;
        renderImageList();
        renderLivePreview();
      } else if (action === 'preview') {
        openInspectModal(idx);
      } else if (action === 'up') {
        moveImage(idx, idx - 1);
      } else if (action === 'down') {
        moveImage(idx, idx + 1);
      } else if (action === 'remove') {
        removeImage(idx);
      }
    });

    // Preview Pagination
    $('jpPrevPageBtn')?.addEventListener('click', () => {
      if (state.selectedIndex > 0) {
        state.selectedIndex--;
        renderImageList();
        renderLivePreview();
      }
    });
    $('jpNextPageBtn')?.addEventListener('click', () => {
      if (state.selectedIndex < state.images.length - 1) {
        state.selectedIndex++;
        renderImageList();
        renderLivePreview();
      }
    });

    // Inspect Modal Close
    $('jpModalClose')?.addEventListener('click', closeInspectModal);
    $('jpInspectModal')?.addEventListener('click', (e) => {
      if (e.target === $('jpInspectModal')) closeInspectModal();
    });

    // Settings Inputs
    $('jpPageSize')?.addEventListener('change', (e) => {
      state.settings.pageSize = e.target.value;
      const isFit = e.target.value === 'fit';
      $('jpOrientField')?.classList.toggle('is-dimmed', isFit);
      renderLivePreview();
    });

    bindSegmentedGroup('jpOrientGroup', 'orientation');
    bindSegmentedGroup('jpScalingGroup', 'scaling', (val) => {
      if ($('jpScalingHelp')) $('jpScalingHelp').textContent = SCALING_HELP[val] || '';
    });
    bindSegmentedGroup('jpQualityGroup', 'quality');

    $('jpMarginPreset')?.addEventListener('change', (e) => {
      state.settings.marginPreset = e.target.value;
      const isCustom = e.target.value === 'custom';
      $('jpCustomMarginWrap').hidden = !isCustom;
      renderLivePreview();
    });

    $('jpCustomMarginMm')?.addEventListener('input', (e) => {
      const n = Number(e.target.value);
      if (!Number.isFinite(n) || n < 0) {
        showAlert('Custom margin cannot be negative.', 'warn');
        state.settings.customMarginMm = 0;
      } else {
        clearAlert();
        state.settings.customMarginMm = Math.min(80, n);
      }
      renderLivePreview();
    });

    $('jpFilename')?.addEventListener('input', (e) => {
      state.settings.filename = e.target.value;
    });

    $('jpBgColor')?.addEventListener('input', (e) => {
      state.settings.backgroundColor = e.target.value;
      if ($('jpBgHex')) $('jpBgHex').value = e.target.value.toUpperCase();
      renderLivePreview();
    });

    $('jpBgHex')?.addEventListener('change', (e) => {
      const val = e.target.value.trim();
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val)) {
        state.settings.backgroundColor = val;
        if ($('jpBgColor') && val.length === 7) $('jpBgColor').value = val;
        renderLivePreview();
      } else {
        e.target.value = state.settings.backgroundColor;
      }
    });

    $('jpAddPageNumbers')?.addEventListener('change', (e) => {
      state.settings.addPageNumbers = e.target.checked;
      $('jpPageNumPosWrap').hidden = !e.target.checked;
      renderLivePreview();
    });

    $('jpPageNumPos')?.addEventListener('change', (e) => {
      state.settings.pageNumberPosition = e.target.value;
      renderLivePreview();
    });

    $('jpFooterText')?.addEventListener('input', (e) => {
      state.settings.footerText = e.target.value;
      renderLivePreview();
    });

    $('jpPageSpacingMm')?.addEventListener('input', (e) => {
      const n = Math.max(0, Math.min(40, Number(e.target.value) || 0));
      state.settings.pageSpacingMm = n;
      renderLivePreview();
    });

    // Mobile Collapsible Settings Toggle
    $('jpMobSettingsToggle')?.addEventListener('click', () => {
      const card = $('jpSettingsCard');
      const collapsed = card.classList.toggle('is-mob-collapsed');
      $('jpMobSettingsToggle').setAttribute('aria-expanded', String(!collapsed));
      $('jpMobSettingsToggle').textContent = collapsed ? 'Show Settings' : 'Hide Settings';
    });

    // Convert & Result Buttons
    $('jpConvertBtn')?.addEventListener('click', startConversion);
    $('jpDownloadBtn')?.addEventListener('click', triggerDownload);
    $('jpConvertAnotherBtn')?.addEventListener('click', () => {
      clearAllImages(false);
      fileInput?.click();
    });
    $('jpStartOverBtn')?.addEventListener('click', () => {
      clearAllImages(false);
    });

    // Guard against accidental tab close while converting + clean up object URLs on unload
    window.addEventListener('beforeunload', (e) => {
      if (state.isConverting) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    window.addEventListener('pagehide', () => {
      revokeResultUrl();
      clearPreviewCache();
      for (const im of state.images) {
        if (im.thumbUrl) URL.revokeObjectURL(im.thumbUrl);
      }
    });

    initFaqAccordion();
    syncUI();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

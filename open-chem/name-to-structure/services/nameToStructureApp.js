(function (root) {
  'use strict';

  const N2S = (root.OpenChemN2S = root.OpenChemN2S || {});
  const OC = root.OpenChem;
  const $ = (id) => document.getElementById(id);

  const state = {
    mode: 'single', // single | batch
    viewDim: '2d',  // 2d | 3d
    currentRecord: null,
    batchResults: [],
    viewer2D: null,
    viewer3D: null,
    showAllLabels: false,
    bgMode: 'white',
    isBusy: false,
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = $('n2sToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  async function copyText(txt, label) {
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      toast(`Copied ${label}.`);
    } catch (_) {
      toast('Clipboard copy blocked by browser.');
    }
  }

  /* ---------- Input Type Live Indicator ---------- */
  function updateInputBadge() {
    const val = $('n2sInput')?.value || '';
    const clearBtn = $('n2sClearBtn');
    const badge = $('n2sTypeBadge');
    if (clearBtn) clearBtn.hidden = !val.length;
    if (!badge) return;
    if (!val.trim()) { badge.hidden = true; return; }
    const det = N2S.InputDetection.detectInput(val);
    badge.hidden = false;
    badge.textContent = det.label;
    badge.className = `n2s-type-badge${det.type === 'smiles' ? ' is-teal' : (!det.validFormat || det.ambiguous) ? ' is-warn' : ''}`;
  }

  function showFeedback(html, kind = '') {
    const box = $('n2sFeedbackBox');
    if (!box) return;
    box.className = `n2s-state-box${kind ? ` is-${kind}` : ''}`;
    box.innerHTML = html;
    box.hidden = false;
  }

  function hideFeedback() {
    if ($('n2sFeedbackBox')) $('n2sFeedbackBox').hidden = true;
    if ($('n2sCandidatesSection')) $('n2sCandidatesSection').hidden = true;
  }

  /* ---------- Single Chemical Resolution ---------- */
  async function runConversion(queryOverride = null, { forceType = null } = {}) {
    const inp = $('n2sInput');
    const query = queryOverride !== null ? queryOverride : (inp?.value || '');
    if (queryOverride !== null && inp) {
      inp.value = queryOverride;
      updateInputBadge();
    }
    if (!query.trim()) {
      showFeedback('<div><strong>Enter a chemical name or identifier</strong><p>Try Aspirin, Caffeine, 2-methylpropanoic acid, 64-17-5, or a SMILES string.</p></div>', 'warn');
      return;
    }

    hideFeedback();
    state.isBusy = true;
    const genBtn = $('n2sGenerateBtn');
    if (genBtn) { genBtn.disabled = true; genBtn.textContent = 'Resolving…'; }

    const detPreview = N2S.InputDetection.detectInput(query);
    const localOnly = (forceType || detPreview.type) === 'smiles';
    showFeedback(`<div><strong>${localOnly ? 'Parsing SMILES locally…' : 'Resolving chemical structure…'}</strong><p>${localOnly ? 'Validating connectivity and generating 2D coordinates in your browser.' : 'Querying OPSIN / PubChem and validating molecular connectivity.'}</p></div>`);

    try {
      const res = await N2S.NameResolver.resolve(query, { forceType, allowMultiCandidate: true });
      handleResolutionOutcome(res);
    } catch (err) {
      const msg = err?.message && !/fetch/i.test(err.message)
        ? `Could not process this structure (${esc(err.message)}).`
        : 'The chemical resolution service is temporarily unavailable. Try again.';
      showFeedback(`<div><strong>Structure generation error</strong><p>${msg}</p></div><button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="n2sRetryBtn">Retry</button>`, 'error');
      $('n2sRetryBtn')?.addEventListener('click', () => runConversion(query, { forceType }));
    } finally {
      state.isBusy = false;
      if (genBtn) { genBtn.disabled = false; genBtn.textContent = 'Generate Structure'; }
    }
  }

  function handleResolutionOutcome(res) {
    if (res.status === 'ambiguous_input') {
      $('n2sResultSection').hidden = true;
      if ($('n2sMobActions')) $('n2sMobActions').hidden = true;
      showFeedback(
        `<div><strong>${esc(res.title)}</strong><p>${esc(res.message)}</p></div>
         <div style="display:flex;gap:8px;flex-wrap:wrap">
           ${res.alternatives.map((a) => `<button type="button" class="oc-btn oc-btn-sm oc-btn-primary" data-force-type="${esc(a.type)}">${esc(a.label)}</button>`).join('')}
         </div>`,
        'warn'
      );
      $('n2sFeedbackBox').querySelectorAll('[data-force-type]').forEach((b) => {
        b.addEventListener('click', () => runConversion(res.query, { forceType: b.dataset.forceType }));
      });
      return;
    }

    if (res.status === 'multiple_matches') {
      $('n2sResultSection').hidden = true;
      if ($('n2sMobActions')) $('n2sMobActions').hidden = true;
      showFeedback(`<div><strong>Multiple matches found</strong><p>We found more than one possible PubChem compound for "${esc(res.query)}". Select the correct structure below.</p></div>`, 'warn');
      renderCandidates(res);
      return;
    }

    if (res.status === 'error') {
      $('n2sResultSection').hidden = true;
      if ($('n2sMobActions')) $('n2sMobActions').hidden = true;
      const retryAsNameBtn = res.allowRetryAsName ? '<button type="button" class="oc-btn oc-btn-sm" id="n2sTryAsNameBtn">Search as Name</button>' : '';
      showFeedback(
        `<div><strong>${esc(res.title || 'No structure found')}</strong><p>${esc(res.message)}</p>${res.detected?.label ? `<small style="color:var(--oc-muted)">Detected input type: ${esc(res.detected.label)}</small>` : ''}</div>
         <div style="display:flex;gap:8px;flex-wrap:wrap">${retryAsNameBtn}<button type="button" class="oc-btn oc-btn-sm oc-btn-primary" id="n2sRetryErrBtn">Retry</button></div>`,
        'error'
      );
      $('n2sRetryErrBtn')?.addEventListener('click', () => runConversion());
      $('n2sTryAsNameBtn')?.addEventListener('click', () => runConversion($('n2sInput').value, { forceType: 'name' }));
      return;
    }

    // Success!
    hideFeedback();
    displayResolvedRecord(res);
  }

  function renderCandidates(multiRes) {
    const sec = $('n2sCandidatesSection');
    const grid = $('n2sCandidatesGrid');
    if (!sec || !grid) return;
    sec.hidden = false;

    grid.innerHTML = multiRes.candidates.map((c, idx) => {
      let prevSvg = '<span style="font-size:11.5px;color:var(--oc-muted)">Preview ready on select</span>';
      if (c.isomericSmiles || c.canonicalSmiles) {
        const p = N2S.StructureParser.parseStructure({ smiles: c.isomericSmiles || c.canonicalSmiles });
        if (p.ok) prevSvg = N2S.Renderer2D.buildSvgString(p.scene, { width: 220, height: 110 });
      }
      return `
        <button type="button" class="n2s-cand-card" data-pick-cid="${c.cid}">
          <div class="n2s-cand-prev">${prevSvg}</div>
          <strong style="font-size:14px">${esc(c.title || `Compound #${idx + 1}`)}</strong>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--oc-muted)">
            <span>${esc(c.formula || '—')}</span>
            <span>${c.mw ? `${c.mw.toFixed(2)} g/mol` : ''}</span>
          </div>
          <span class="oc-pill" style="width:fit-content">PubChem CID ${c.cid}</span>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-pick-cid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = Number(btn.dataset.pickCid);
        sec.hidden = true;
        showFeedback(`<div><strong>Loading PubChem CID ${cid}…</strong><p>Fetching verified 2D structure and descriptors.</p></div>`);
        const rec = await N2S.NameResolver.resolvePubChemCid(cid, {
          query: multiRes.query,
          detectedType: multiRes.detected?.label || 'Chemical Name',
          expectedCas: multiRes.expectedCas || null,
        });
        handleResolutionOutcome(rec);
      });
    });
  }

  /* ---------- Display Validated 2D/3D Result & Chemical Info ---------- */
  function displayResolvedRecord(rec) {
    state.currentRecord = rec;
    state.viewDim = '2d';
    $('n2sResultSection').hidden = false;
    if ($('n2sMobActions')) $('n2sMobActions').hidden = false;

    if ($('n2sResTitle')) $('n2sResTitle').textContent = rec.preferredName || rec.query;
    if ($('n2sResSourcePill')) {
      $('n2sResSourcePill').textContent = `Source: ${rec.source}`;
      $('n2sResSourcePill').className = `oc-pill${rec.source === 'Local structure parser' ? ' is-teal' : ''}`;
    }

    // 2D Render (default)
    state.viewer2D.setScene(rec.scene);
    syncViewDimUi();
    renderChemicalInfoPanel(rec);

    // Enable/disable InChI actions honestly based on whether verified InChI exists
    const hasInchi = Boolean(rec.inchi);
    if ($('n2sCopyInchiBtn')) $('n2sCopyInchiBtn').disabled = !hasInchi;
    if ($('n2sExpInchiBtn')) $('n2sExpInchiBtn').disabled = !hasInchi;

    toast(`Generated ${rec.preferredName} (${rec.stats.atomCount} atoms, ${rec.stats.bondCount} bonds).`);
  }

  function renderChemicalInfoPanel(rec) {
    const body = $('n2sInfoBody');
    if (!body) return;

    const rows = [];
    const addRow = (lbl, val, { code = false, copyVal = null, rawHtml = false } = {}) => {
      if (val === null || val === undefined || val === '') return;
      const copyBtn = copyVal ? `<button type="button" class="n2s-copy-mini" data-copy-val="${esc(copyVal)}" data-copy-lbl="${esc(lbl)}">Copy</button>` : '';
      const content = code
        ? `<div class="n2s-prop-code">${esc(val)}</div>`
        : `<div class="n2s-prop-val">${rawHtml ? val : esc(val)}</div>`;
      rows.push(`<div class="n2s-prop-row"><span class="n2s-prop-lbl"><span>${esc(lbl)}</span>${copyBtn}</span>${content}</div>`);
    };

    addRow('Preferred Name', rec.preferredName);
    addRow('IUPAC Name', rec.iupacName);
    addRow('Molecular Formula', rec.formulaHtml || rec.formulaPlain, { rawHtml: Boolean(rec.formulaHtml), copyVal: rec.formulaPlain });
    if (rec.mw) addRow('Molecular Weight', `${rec.mw.toFixed(2)} g/mol${rec.exactMass ? ` (Exact: ${rec.exactMass.toFixed(4)} Da)` : ''}`);
    addRow('Canonical SMILES', rec.canonicalSmiles, { code: true, copyVal: rec.canonicalSmiles });
    if (rec.isomericSmiles && rec.isomericSmiles !== rec.canonicalSmiles) {
      addRow('Isomeric SMILES', rec.isomericSmiles, { code: true, copyVal: rec.isomericSmiles });
    }
    addRow('InChI', rec.inchi, { code: true, copyVal: rec.inchi });
    addRow('InChIKey', rec.inchikey, { code: true, copyVal: rec.inchikey });
    addRow('CAS Number (Verified)', rec.cas, { copyVal: rec.cas });
    if (rec.pubchemCid) {
      addRow('PubChem CID', `<a href="${esc(rec.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--oc-accent)">CID ${rec.pubchemCid} ↗</a>`, { rawHtml: true });
    }
    addRow('Atoms / Bonds', `${rec.stats.atomCount} atoms (${rec.stats.heavyAtoms} heavy) · ${rec.stats.bondCount} bonds · ${rec.stats.ringCount} ring${rec.stats.ringCount === 1 ? '' : 's'}`);

    const warningsHtml = rec.warnings?.length
      ? `<details class="n2s-warnings-box"><summary style="font-weight:700;cursor:pointer">Parser &amp; Validation Notes (${rec.warnings.length})</summary><ul style="margin:6px 0 0;padding-left:16px">${rec.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>`
      : '';

    const attribHtml = `<div class="n2s-source-box">
      <strong>Data Attribution:</strong> Resolved via <strong>${esc(rec.source)}</strong> (${esc(rec.parserUsed)}).
      ${rec.pubchemCid ? `View original record on <a href="${esc(rec.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--oc-teal-deep);font-weight:700">PubChem ↗</a>.` : ''}
      ${rec.externalServicesUsed?.length ? ` Query sent to ${esc(rec.externalServicesUsed.join(' & '))}; editing and rendering run locally.` : ' Parsed and rendered 100% locally in your browser.'}
    </div>`;

    body.innerHTML = rows.join('') + warningsHtml + attribHtml;
    body.querySelectorAll('[data-copy-val]').forEach((b) => {
      b.addEventListener('click', () => copyText(b.dataset.copyVal, b.dataset.copyLbl));
    });
  }

  /* ---------- 2D / 3D Switch ---------- */
  async function switchViewDim(dim) {
    if (!state.currentRecord) return;
    state.viewDim = dim;
    syncViewDimUi();

    if (dim === '3d') {
      if ($('n2s3dMeta')) $('n2s3dMeta').textContent = 'Generating 3D conformer…';
      try {
        const conf = await N2S.Renderer3D.loadConformerForRecord(state.currentRecord);
        if (!conf) {
          toast('3D unavailable — keeping 2D structure active.');
          state.viewDim = '2d';
          syncViewDimUi();
          return;
        }
        state.viewer3D.setData(conf);
        if ($('n2s3dMeta')) $('n2s3dMeta').textContent = conf.source;
      } catch (_) {
        toast('The 2D structure is ready, but a 3D model could not be generated.');
        state.viewDim = '2d';
        syncViewDimUi();
      }
    }
  }

  function syncViewDimUi() {
    const is3d = state.viewDim === '3d';
    document.querySelectorAll('[data-view-dim]').forEach((b) => b.classList.toggle('is-active', b.dataset.viewDim === state.viewDim));
    $('n2s2dStage').hidden = is3d;
    $('n2s3dStage').hidden = !is3d;
    $('n2s2dControls').hidden = is3d;
    $('n2s3dControls').hidden = !is3d;
  }

  /* ---------- Seamless Handoff to Open Chem Molecular Editor ---------- */
  async function openInMolecularEditor(record = null) {
    const rec = record || state.currentRecord;
    if (!rec || !rec.scene) return;
    try {
      const proj = await OC.Storage.createProject({
        title: rec.preferredName || rec.query || 'Generated Structure',
        scene: OC.MolGraph.cloneScene(rec.scene),
        imported: true,
      });
      window.location.href = `/open-chem/editor/${proj.id}`;
    } catch (err) {
      toast('Could not transfer structure to Molecular Editor.');
    }
  }

  /* ---------- Batch Name-to-Structure Mode ---------- */
  async function runBatchConversion() {
    const raw = $('n2sBatchInput')?.value || '';
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) {
      toast('Paste one or more chemical names (one per line).');
      return;
    }
    const btn = $('n2sBatchRunBtn');
    if (btn) { btn.disabled = true; btn.textContent = `Converting ${lines.length} items…`; }
    $('n2sBatchResultsWrap').hidden = false;
    $('n2sBatchTbody').innerHTML = '';
    state.batchResults = [];

    const results = await N2S.NameResolver.resolveBatch(lines, (idx, item, total) => {
      if (btn) btn.textContent = `Converting ${idx + 1}/${total}…`;
      const rec = item.result;
      const ok = rec.status === 'success';
      const thumb = ok ? N2S.Renderer2D.buildSvgString(rec.scene, { width: 92, height: 56 }) : '—';
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${esc(item.query)}</strong></td>
        <td><span class="oc-pill ${ok ? 'is-green' : 'is-warn'}">${ok ? esc(rec.source) : esc(rec.title || 'Failed')}</span></td>
        <td><div class="n2s-batch-thumb">${thumb}</div></td>
        <td>${ok ? `<strong>${esc(rec.preferredName)}</strong><br/><small style="color:var(--oc-muted)">${esc(rec.formulaPlain || '')} ${rec.mw ? `· ${rec.mw.toFixed(2)} g/mol` : ''}</small>` : `<span style="color:var(--oc-error)">${esc(rec.message || 'Not found')}</span>`}</td>
        <td>${ok ? `<button type="button" class="oc-btn oc-btn-sm" data-batch-view="${idx}">Inspect</button> <button type="button" class="oc-btn oc-btn-sm oc-btn-primary" data-batch-edit="${idx}">Edit</button>` : '—'}</td>
      `;
      $('n2sBatchTbody').appendChild(tr);
      tr.querySelector('[data-batch-view]')?.addEventListener('click', () => {
        switchInputMode('single');
        $('n2sInput').value = item.query;
        updateInputBadge();
        displayResolvedRecord(rec);
      });
      tr.querySelector('[data-batch-edit]')?.addEventListener('click', () => openInMolecularEditor(rec));
    });

    state.batchResults = results.map((x) => x.result);
    const okCount = state.batchResults.filter((r) => r.status === 'success').length;
    if ($('n2sBatchExportSdfBtn')) $('n2sBatchExportSdfBtn').disabled = okCount === 0;
    if (btn) { btn.disabled = false; btn.textContent = 'Convert Batch'; }
    toast(`Batch complete: ${okCount}/${results.length} structures resolved.`);
  }

  function switchInputMode(mode) {
    state.mode = mode;
    document.querySelectorAll('[data-input-mode]').forEach((b) => b.classList.toggle('is-active', b.dataset.inputMode === mode));
    $('n2sSingleBox').hidden = mode !== 'single';
    $('n2sBatchBox').hidden = mode !== 'batch';
    if (mode === 'batch') {
      hideFeedback();
      $('n2sResultSection').hidden = true;
      if ($('n2sMobActions')) $('n2sMobActions').hidden = true;
    }
  }

  /* ---------- Bootstrap ---------- */
  function init() {
    state.viewer2D = new N2S.Renderer2D.Viewer2D($('n2s2dStage'));
    state.viewer3D = new N2S.Renderer3D.Viewer3D($('n2s3dCanvas'));

    // Single input handlers
    $('n2sInput')?.addEventListener('input', updateInputBadge);
    $('n2sInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); runConversion(); }
    });
    $('n2sGenerateBtn')?.addEventListener('click', () => runConversion());
    $('n2sClearBtn')?.addEventListener('click', () => {
      $('n2sInput').value = '';
      updateInputBadge();
      hideFeedback();
      $('n2sInput').focus();
    });

    // Clickable Examples
    document.querySelectorAll('[data-n2s-example]').forEach((b) => {
      b.addEventListener('click', () => runConversion(b.dataset.n2sExample));
    });

    // Mode switch (Single vs Batch)
    document.querySelectorAll('[data-input-mode]').forEach((b) => {
      b.addEventListener('click', () => switchInputMode(b.dataset.inputMode));
    });
    $('n2sBatchRunBtn')?.addEventListener('click', runBatchConversion);
    $('n2sBatchExportSdfBtn')?.addEventListener('click', () => {
      try {
        const fn = N2S.Exporter.exportBatchSdf(state.batchResults);
        toast(`Exported ${fn}`);
      } catch (err) { toast(err.message); }
    });

    // 2D / 3D Switch & Viewer Controls
    document.querySelectorAll('[data-view-dim]').forEach((b) => {
      b.addEventListener('click', () => switchViewDim(b.dataset.viewDim));
    });
    $('n2sZoomIn')?.addEventListener('click', () => state.viewer2D.zoomBy(1.2));
    $('n2sZoomOut')?.addEventListener('click', () => state.viewer2D.zoomBy(0.84));
    $('n2sReset2d')?.addEventListener('click', () => state.viewer2D.resetView());
    $('n2sToggleLabels')?.addEventListener('click', (e) => {
      state.showAllLabels = !state.showAllLabels;
      e.currentTarget.classList.toggle('oc-btn-teal', state.showAllLabels);
      state.viewer2D.setOptions({ showAllLabels: state.showAllLabels });
    });
    $('n2sToggleBg')?.addEventListener('click', (e) => {
      state.bgMode = state.bgMode === 'white' ? 'transparent' : 'white';
      e.currentTarget.textContent = state.bgMode === 'white' ? 'BG: White' : 'BG: Transparent';
      state.viewer2D.setOptions({ bgMode: state.bgMode });
    });

    // 3D Controls
    $('n2s3dStyleSel')?.addEventListener('change', (e) => state.viewer3D.setStyle(e.target.value));
    $('n2s3dBondsChk')?.addEventListener('change', (e) => state.viewer3D.setShowBonds(e.target.checked));
    $('n2s3dZoomIn')?.addEventListener('click', () => state.viewer3D.zoomBy(1.2));
    $('n2s3dZoomOut')?.addEventListener('click', () => state.viewer3D.zoomBy(0.84));
    $('n2s3dReset')?.addEventListener('click', () => state.viewer3D.resetCamera());
    $('n2sFullscreenBtn')?.addEventListener('click', () => {
      const card = $('n2sViewerCard');
      if (!document.fullscreenElement) card?.requestFullscreen?.();
      else document.exitFullscreen?.();
    });

    // Editor Handoff & Quick Actions
    $('n2sEditStructBtn')?.addEventListener('click', () => openInMolecularEditor());
    $('n2sMobEditBtn')?.addEventListener('click', () => openInMolecularEditor());
    $('n2sCopySmilesBtn')?.addEventListener('click', () => copyText(state.currentRecord?.isomericSmiles || state.currentRecord?.canonicalSmiles, 'SMILES'));
    $('n2sMobCopyBtn')?.addEventListener('click', () => copyText(state.currentRecord?.isomericSmiles || state.currentRecord?.canonicalSmiles, 'SMILES'));
    $('n2sCopyInchiBtn')?.addEventListener('click', () => copyText(state.currentRecord?.inchi, 'InChI'));
    $('n2sGen3dBtn')?.addEventListener('click', () => switchViewDim('3d'));

    // Export Dropdown
    const expMenu = $('n2sExportMenu');
    $('n2sExportToggleBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (expMenu) expMenu.hidden = !expMenu.hidden;
    });
    $('n2sMobExportBtn')?.addEventListener('click', async () => {
      if (!state.currentRecord) return;
      try {
        const fn = await N2S.Exporter.exportSingle(state.currentRecord, 'png', { showAllLabels: state.showAllLabels, bgMode: state.bgMode });
        toast(`Downloaded ${fn}`);
      } catch (err) { toast(err.message); }
    });
    document.querySelectorAll('[data-export-fmt]').forEach((b) => {
      b.addEventListener('click', async () => {
        if (expMenu) expMenu.hidden = true;
        if (!state.currentRecord) return;
        try {
          const fn = await N2S.Exporter.exportSingle(state.currentRecord, b.dataset.exportFmt, {
            showAllLabels: state.showAllLabels,
            bgMode: state.bgMode,
          });
          toast(`Exported ${fn}`);
        } catch (err) {
          toast(err.message || 'Export failed.');
        }
      });
    });
    document.addEventListener('click', (e) => {
      if (expMenu && !expMenu.hidden && !e.target.closest('.n2s-export-wrap')) expMenu.hidden = true;
    });

    // Validation Suite Modal
    $('n2sOpenTestsBtn')?.addEventListener('click', () => {
      const res = N2S.Tests.runAll();
      const passed = res.filter((r) => r.passed).length;
      $('n2sTestsBody').innerHTML = `<strong>Chemistry Validation Suite: ${passed}/${res.length} Passed</strong>` +
        res.map((r) => `<div style="padding:9px 11px;border-radius:10px;margin-top:7px;background:${r.passed ? 'var(--oc-green-soft)' : '#fff1f2'};font-size:12.5px"><strong>${r.passed ? '✓' : '✗'} ${esc(r.name)}</strong><br/>${esc(r.detail)}</div>`).join('');
      $('n2sTestsDialog')?.showModal();
    });
    $('n2sTestsCloseBtn')?.addEventListener('click', () => $('n2sTestsDialog')?.close());

    // Mobile Nav Drawer
    const closeMob = () => { if ($('n2sMobDrawer')) $('n2sMobDrawer').hidden = true; if ($('n2sMobBackdrop')) $('n2sMobBackdrop').hidden = true; };
    $('n2sMobOpen')?.addEventListener('click', () => { $('n2sMobDrawer').hidden = false; $('n2sMobBackdrop').hidden = false; });
    $('n2sMobClose')?.addEventListener('click', closeMob);
    $('n2sMobBackdrop')?.addEventListener('click', closeMob);

    // Optional URL query parameter (?q=Aspirin)
    const qParam = new URLSearchParams(window.location.search).get('q');
    if (qParam && qParam.trim()) {
      runConversion(qParam.trim());
    }

    window.addEventListener('resize', () => {
      if (state.viewDim === '3d') state.viewer3D.render();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);

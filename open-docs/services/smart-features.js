(function (root) {
  'use strict';

  const SLASH_COMMANDS = [
    { id: 'h1', cmd: '/heading', label: 'Heading 1', desc: 'Large section title', icon: 'H1' },
    { id: 'h2', cmd: '/heading2', label: 'Heading 2', desc: 'Medium subsection heading', icon: 'H2' },
    { id: 'h3', cmd: '/heading3', label: 'Heading 3', desc: 'Compact sub-heading', icon: 'H3' },
    { id: 'paragraph', cmd: '/paragraph', label: 'Paragraph', desc: 'Plain body text block', icon: '¶' },
    { id: 'table', cmd: '/table', label: 'Table (3×3)', desc: 'Structured editable table', icon: '⊞' },
    { id: 'image', cmd: '/image', label: 'Image', desc: 'Insert image from device', icon: '▣' },
    { id: 'checklist', cmd: '/checklist', label: 'Checklist', desc: 'Interactive task list', icon: '☑' },
    { id: 'quote', cmd: '/quote', label: 'Quote', desc: 'Editorial pull quote', icon: '“' },
    { id: 'callout', cmd: '/callout', label: 'Callout', desc: 'Highlighted key note block', icon: '!' },
    { id: 'code', cmd: '/code', label: 'Code Block', desc: 'Monospace formatted code', icon: '</>' },
    { id: 'divider', cmd: '/divider', label: 'Divider', desc: 'Horizontal section separator', icon: '—' },
    { id: 'equation', cmd: '/equation', label: 'Equation', desc: 'Scientific formula block', icon: '∑' },
    { id: 'toc', cmd: '/toc', label: 'Table of Contents', desc: 'Auto-generated heading links', icon: '≡' },
    { id: 'chart', cmd: '/chart', label: 'Data Chart', desc: 'Editable SVG bar chart block', icon: '▮' },
    { id: 'variable', cmd: '/variable', label: 'Smart Variable', desc: 'Insert {{name}} placeholder', icon: '{}' },
    { id: 'cover', cmd: '/cover', label: 'Cover Page', desc: 'Structured title cover block', icon: '▭' },
    { id: 'pagebreak', cmd: '/pagebreak', label: 'Page Break', desc: 'Start a new printed page', icon: '⤓' },
  ];

  function diffTextWords(oldText, newText) {
    const a = String(oldText || '').trim().split(/\s+/).filter(Boolean).slice(0, 600);
    const b = String(newText || '').trim().split(/\s+/).filter(Boolean).slice(0, 600);
    const m = a.length, n = b.length;
    const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const tokens = [];
    let i = 0, j = 0, added = 0, removed = 0;
    while (i < m && j < n) {
      if (a[i] === b[j]) { tokens.push({ type: 'eq', text: a[i] }); i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { tokens.push({ type: 'del', text: a[i] }); removed++; i++; }
      else { tokens.push({ type: 'ins', text: b[j] }); added++; j++; }
    }
    while (i < m) { tokens.push({ type: 'del', text: a[i++] }); removed++; }
    while (j < n) { tokens.push({ type: 'ins', text: b[j++] }); added++; }
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = tokens.map((t) => {
      if (t.type === 'ins') return `<ins class="od-diff-ins">${esc(t.text)}</ins>`;
      if (t.type === 'del') return `<del class="od-diff-del">${esc(t.text)}</del>`;
      return esc(t.text);
    }).join(' ');
    return { html, added, removed };
  }

  const DEFAULT_VARS = ['name', 'company', 'date', 'designation', 'address', 'amount'];

  function extractVariables(html) {
    const found = new Set();
    const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
    let m;
    while ((m = re.exec(String(html || ''))) !== null) found.add(m[1]);
    return Array.from(found);
  }

  function populateVariablesInHtml(html, valuesMap) {
    return String(html || '').replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (full, key) => {
      const val = valuesMap?.[key];
      if (val === undefined || val === null || String(val).trim() === '') return full;
      const safe = String(val).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return `<span class="od-var-filled" data-var="${key}">${safe}</span>`;
    });
  }

  function buildTocHtml(editorEl) {
    const headings = Array.from(editorEl.querySelectorAll('h1, h2, h3'));
    if (!headings.length) {
      return '<div class="od-toc-block" contenteditable="false"><strong>Table of Contents</strong><p style="margin:4px 0 0;font-size:12px;color:#777">Add Heading 1–3 elements to generate a Table of Contents.</p></div><p></p>';
    }
    const items = headings.map((h, i) => {
      if (!h.id) h.id = `od-sec-${i + 1}`;
      const indent = h.tagName === 'H1' ? 0 : h.tagName === 'H2' ? 14 : 28;
      const txt = (h.textContent || 'Untitled').replace(/</g, '&lt;');
      return `<li style="margin-left:${indent}px"><a href="#${h.id}">${txt}</a></li>`;
    }).join('');
    return `<nav class="od-toc-block" aria-label="Table of contents"><strong>Table of Contents</strong><ul>${items}</ul></nav><p></p>`;
  }

  function buildChartBlockHtml(title, pairs) {
    const valid = pairs.filter((p) => p.label && !Number.isNaN(p.value));
    if (!valid.length) return '';
    const maxVal = Math.max(...valid.map((p) => Math.abs(p.value)), 1);
    const W = 520, H = 210, padL = 44, padB = 34, chartW = W - padL - 20, chartH = H - padB - 34;
    const barW = Math.min(54, Math.floor((chartW / valid.length) * 0.62));
    const step = chartW / valid.length;
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const bars = valid.map((p, i) => {
      const h = Math.max(4, (Math.abs(p.value) / maxVal) * chartH);
      const x = padL + i * step + (step - barW) / 2;
      const y = 28 + (chartH - h);
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="6" fill="${i % 2 === 0 ? '#101010' : '#8C83FF'}"/>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#151515">${p.value}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="11" fill="#777777">${esc(p.label.slice(0, 12))}</text>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:540px;display:block;margin:8px auto;background:#f7f7f5;border:1px solid #e5e5e3;border-radius:12px">
      <text x="${W / 2}" y="20" text-anchor="middle" font-size="13" font-weight="700" fill="#151515">${esc(title || 'Data Chart')}</text>
      <line x1="${padL}" y1="${28 + chartH}" x2="${W - 16}" y2="${28 + chartH}" stroke="#dadad7" stroke-width="1.5"/>
      ${bars}
    </svg>`;
    return `<figure class="od-chart-block">${svg}<figcaption>${esc(title || 'Data Chart')}</figcaption></figure><p></p>`;
  }

  function runLocalAssistant(action, rawText) {
    const text = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!text) return { title: 'No Text Found', preview: 'Add text or select a paragraph in your document first.', insertHtml: '' };
    const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 4);
    const words = text.split(/\s+/).filter(Boolean);

    if (action === 'summarise') {
      const top = sentences.slice(0, Math.min(3, sentences.length)).join(' ');
      return { title: 'Local Extractive Summary (On-Device)', preview: top || text.slice(0, 260), insertHtml: `<div class="od-callout"><strong>Summary:</strong> ${top.replace(/</g, '&lt;')}</div>` };
    }
    if (action === 'keypoints') {
      const pts = sentences.slice(0, 5).map((s) => `<li>${s.replace(/</g, '&lt;')}</li>`).join('');
      return { title: 'Extracted Key Points (On-Device)', preview: sentences.slice(0, 5).map((s) => `• ${s}`).join('\n'), insertHtml: `<h3>Key Points</h3><ul>${pts}</ul>` };
    }
    if (action === 'actions') {
      const actionRe = /\b(must|should|need to|will|deliver|submit|review|approve|complete|schedule|send|prepare|sign|verify)\b/i;
      const hits = sentences.filter((s) => actionRe.test(s)).slice(0, 6);
      const list = hits.length ? hits : sentences.slice(0, 3);
      return { title: 'Extracted Action Items (On-Device)', preview: list.map((s) => `[ ] ${s}`).join('\n'), insertHtml: `<h3>Action Items</h3><ul class="od-checklist">${list.map((s) => `<li><input type="checkbox" /> <span>${s.replace(/</g, '&lt;')}</span></li>`).join('')}</ul>` };
    }
    if (action === 'simplify') {
      const simplified = text
        .replace(/\bin order to\b/gi, 'to').replace(/\bdue to the fact that\b/gi, 'because')
        .replace(/\bat this point in time\b/gi, 'now').replace(/\butilize\b/gi, 'use')
        .replace(/\bcommence\b/gi, 'start').replace(/\bterminate\b/gi, 'end')
        .replace(/\bapproximately\b/gi, 'about');
      return { title: 'Simplified Concise Rewrite (On-Device)', preview: simplified, insertHtml: `<p>${simplified.replace(/</g, '&lt;')}</p>` };
    }
    if (action === 'headings') {
      const chunks = sentences.slice(0, 4).map((s, idx) => `Section ${idx + 1}: ${s.split(/\s+/).slice(0, 6).join(' ').replace(/[.,;:!?]+$/, '')}`);
      return { title: 'Suggested Section Headings (On-Device)', preview: chunks.join('\n'), insertHtml: chunks.map((h) => `<h2>${h.replace(/</g, '&lt;')}</h2><p></p>`).join('') };
    }
    const avg = sentences.length ? (words.length / sentences.length).toFixed(1) : words.length;
    const longSents = sentences.filter((s) => s.split(/\s+/).length > 28).length;
    const passiveHits = (text.match(/\b(is|are|was|were|be|been)\s+[a-z]+ed\b/gi) || []).length;
    return {
      title: 'Local Clarity & Readability Audit',
      preview: `Words: ${words.length} · Sentences: ${sentences.length} · Avg length: ${avg} words. ${longSents ? `${longSents} long sentence(s) (>28 words) could be shortened. ` : 'Sentence lengths are concise. '}${passiveHits ? `Detected ${passiveHits} possible passive phrase(s).` : 'Active voice looks strong.'}`,
      insertHtml: '',
    };
  }

  root.OpenDocsSmart = {
    SLASH_COMMANDS,
    DEFAULT_VARS,
    diffTextWords,
    extractVariables,
    populateVariablesInHtml,
    buildTocHtml,
    buildChartBlockHtml,
    runLocalAssistant,
  };
})(typeof window !== 'undefined' ? window : globalThis);

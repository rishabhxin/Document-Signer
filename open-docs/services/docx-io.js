(function (root) {
  'use strict';

  const MM_TO_PT = 72 / 25.4;
  const MM_TO_TWIP = 1440 / 25.4;

  const PAGE_DIMS_MM = {
    a4: { w: 210, h: 297 },
    a3: { w: 297, h: 420 },
    a5: { w: 148, h: 210 },
    letter: { w: 215.9, h: 279.4 },
    legal: { w: 215.9, h: 355.6 },
  };

  function getPageDimsMm(setup = {}) {
    let w = 210, h = 297;
    if (setup.size === 'custom') {
      w = Math.max(80, Math.min(600, Number(setup.customWmm) || 210));
      h = Math.max(80, Math.min(800, Number(setup.customHmm) || 297));
    } else {
      const base = PAGE_DIMS_MM[setup.size] || PAGE_DIMS_MM.a4;
      w = base.w;
      h = base.h;
    }
    if (setup.orientation === 'landscape') return { w: h, h: w };
    return { w, h };
  }

  function sanitizeHtml(rawHtml = '') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(String(rawHtml), 'text/html');
    doc.querySelectorAll('script, iframe, object, embed, form, meta, link').forEach((n) => n.remove());
    doc.querySelectorAll('*').forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        const nm = attr.name.toLowerCase();
        const val = String(attr.value || '').trim().toLowerCase();
        if (nm.startsWith('on') || val.startsWith('javascript:') || (nm === 'href' && val.startsWith('data:text/html'))) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return doc.body.innerHTML;
  }

  function xmlEsc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function safeFilename(title, ext) {
    const clean = String(title || 'OpenDocs-Document').trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').replace(/\s+/g, '-');
    return `${clean || 'OpenDocs-Document'}.${ext}`;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function cssColorToHex6(colorStr) {
    if (!colorStr) return null;
    const s = String(colorStr).trim();
    if (/^#[0-9a-f]{6}$/i.test(s)) return s.slice(1).toUpperCase();
    if (/^#[0-9a-f]{3}$/i.test(s)) return s.slice(1).split('').map((c) => c + c).join('').toUpperCase();
    const m = s.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) {
      return [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0')).join('').toUpperCase();
    }
    return null;
  }

  /* =========================================================================
     1. GENUINE OFFICE OPEN XML (.docx) EXPORTER VIA JSZip
     ========================================================================= */
  async function exportDocx(docObj) {
    if (!root.JSZip) throw new Error('JSZip library not loaded.');
    const zip = new root.JSZip();
    const parser = new DOMParser();
    const dom = parser.parseFromString(sanitizeHtml(docObj.html || '<p></p>'), 'text/html');
    const setup = docObj.pageSetup || {};
    const dims = getPageDimsMm(setup);

    const mediaFiles = [];
    const rels = [
      { id: 'rIdStyles', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles', target: 'styles.xml' },
      { id: 'rIdHeader', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/header', target: 'header1.xml' },
      { id: 'rIdFooter', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer', target: 'footer1.xml' },
    ];
    let imgSeq = 1;

    function buildRuns(node, inherit = {}) {
      let xml = '';
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          const text = child.nodeValue || '';
          if (!text) continue;
          const rPr = [];
          if (inherit.bold) rPr.push('<w:b/>');
          if (inherit.italic) rPr.push('<w:i/>');
          if (inherit.underline) rPr.push('<w:u w:val="single"/>');
          if (inherit.strike) rPr.push('<w:strike/>');
          if (inherit.sup) rPr.push('<w:vertAlign w:val="superscript"/>');
          if (inherit.sub) rPr.push('<w:vertAlign w:val="subscript"/>');
          if (inherit.color) rPr.push(`<w:color w:val="${inherit.color}"/>`);
          if (inherit.font) rPr.push(`<w:rFonts w:ascii="${xmlEsc(inherit.font)}" w:hAnsi="${xmlEsc(inherit.font)}"/>`);
          if (inherit.sizeHalfPt) rPr.push(`<w:sz w:val="${inherit.sizeHalfPt}"/>`);
          if (inherit.code) rPr.push('<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>');
          xml += `<w:r>${rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r>`;
        } else if (child.nodeType === 1) {
          const tag = child.tagName.toLowerCase();
          if (tag === 'br') {
            xml += '<w:r><w:br/></w:r>';
            continue;
          }
          if (tag === 'img' && child.src && child.src.startsWith('data:image/')) {
            const isJpg = child.src.startsWith('data:image/jpeg') || child.src.startsWith('data:image/jpg');
            const ext = isJpg ? 'jpeg' : 'png';
            const rId = `rIdImg${imgSeq}`;
            const fname = `media/image${imgSeq}.${ext}`;
            const b64 = child.src.split(',')[1] || '';
            mediaFiles.push({ fname, b64 });
            rels.push({
              id: rId,
              type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
              target: fname,
            });
            const pxW = Math.min(560, Math.max(80, Number(child.getAttribute('width')) || child.width || 360));
            const pxH = Math.min(560, Math.max(60, Number(child.getAttribute('height')) || child.height || 220));
            const cx = Math.round(pxW * 9525);
            const cy = Math.round(pxH * 9525);
            const docPrId = imgSeq;
            imgSeq++;
            xml += `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPrId}" name="Picture ${docPrId}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="Picture ${docPrId}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
            continue;
          }
          const st = child.style || {};
          const next = {
            ...inherit,
            bold: inherit.bold || tag === 'b' || tag === 'strong' || st.fontWeight === '700' || st.fontWeight === 'bold',
            italic: inherit.italic || tag === 'i' || tag === 'em' || st.fontStyle === 'italic',
            underline: inherit.underline || tag === 'u' || (st.textDecoration || '').includes('underline'),
            strike: inherit.strike || tag === 's' || tag === 'del' || tag === 'strike' || (st.textDecoration || '').includes('line-through'),
            sup: inherit.sup || tag === 'sup',
            sub: inherit.sub || tag === 'sub',
            code: inherit.code || tag === 'code',
            color: cssColorToHex6(st.color) || inherit.color,
            font: st.fontFamily ? st.fontFamily.replace(/['"]/g, '').split(',')[0].trim() : inherit.font,
          };
          if (st.fontSize) {
            const pt = parseFloat(st.fontSize);
            if (pt >= 6 && pt <= 72) next.sizeHalfPt = Math.round(pt * 2);
          }
          xml += buildRuns(child, next);
        }
      }
      return xml;
    }

    function pAlignXml(el) {
      const ta = (el.style?.textAlign || '').toLowerCase();
      if (ta === 'center') return '<w:jc w:val="center"/>';
      if (ta === 'right') return '<w:jc w:val="right"/>';
      if (ta === 'justify') return '<w:jc w:val="both"/>';
      return '';
    }

    function buildBlocks(container) {
      let xml = '';
      for (const node of container.childNodes) {
        if (node.nodeType === 3) {
          const t = (node.nodeValue || '').trim();
          if (t) xml += `<w:p><w:r><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r></w:p>`;
          continue;
        }
        if (node.nodeType !== 1) continue;
        const tag = node.tagName.toLowerCase();

        if (node.classList.contains('od-page-break')) {
          xml += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
        } else if (tag === 'hr') {
          xml += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="CBD5E1"/></w:pBdr></w:pPr></w:p>';
        } else if (/^h[1-6]$/.test(tag)) {
          const lvl = tag[1];
          const sizes = { '1': 44, '2': 32, '3': 26, '4': 24, '5': 22, '6': 20 };
          xml += `<w:p><w:pPr><w:pStyle w:val="Heading${lvl}"/>${pAlignXml(node)}<w:spacing w:before="220" w:after="100"/></w:pPr>${buildRuns(node, { bold: true, sizeHalfPt: sizes[lvl] })}</w:p>`;
        } else if (tag === 'ul' || tag === 'ol') {
          const isOrd = tag === 'ol';
          let idx = 1;
          for (const li of node.querySelectorAll(':scope > li')) {
            const prefix = isOrd ? `${idx++}. ` : '• ';
            xml += `<w:p><w:pPr><w:ind w:left="480" w:hanging="240"/><w:spacing w:after="80"/></w:pPr><w:r><w:t xml:space="preserve">${xmlEsc(prefix)}</w:t></w:r>${buildRuns(li)}</w:p>`;
          }
        } else if (tag === 'table') {
          let tblRows = '';
          for (const tr of node.querySelectorAll('tr')) {
            let cells = '';
            for (const td of tr.children) {
              const isHead = td.tagName.toLowerCase() === 'th';
              const bgHex = cssColorToHex6(td.style?.backgroundColor) || (isHead ? 'F0FDFA' : null);
              const shd = bgHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${bgHex}"/>` : '';
              const span = Number(td.getAttribute('colspan')) || 1;
              const gs = span > 1 ? `<w:gridSpan w:val="${span}"/>` : '';
              cells += `<w:tc><w:tcPr>${gs}${shd}<w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr><w:p>${buildRuns(td, { bold: isHead })}</w:p></w:tc>`;
            }
            tblRows += `<w:tr>${cells}</w:tr>`;
          }
          xml += `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="E2E8F0"/><w:insideV w:val="single" w:sz="4" w:color="E2E8F0"/></w:tblBorders></w:tblPr>${tblRows}</w:tbl><w:p/>`;
        } else if (tag === 'blockquote' || node.classList.contains('od-callout')) {
          xml += `<w:p><w:pPr><w:ind w:left="360"/><w:pBdr><w:left w:val="single" w:sz="18" w:space="12" w:color="0F766E"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="F0FDFA"/><w:spacing w:before="120" w:after="120"/></w:pPr>${buildRuns(node)}</w:p>`;
        } else if (tag === 'pre') {
          xml += `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/><w:spacing w:before="100" w:after="100"/></w:pPr>${buildRuns(node, { code: true, sizeHalfPt: 20 })}</w:p>`;
        } else if (tag === 'figure') {
          xml += `<w:p><w:pPr>${pAlignXml(node)}</w:pPr>${buildRuns(node)}</w:p>`;
        } else {
          xml += `<w:p><w:pPr>${pAlignXml(node)}<w:spacing w:after="120"/></w:pPr>${buildRuns(node)}</w:p>`;
        }
      }
      return xml || '<w:p/>';
    }

    const bodyXml = buildBlocks(dom.body);
    const pgW = Math.round(dims.w * MM_TO_TWIP);
    const pgH = Math.round(dims.h * MM_TO_TWIP);
    const mTop = Math.round((Number(setup.marginTopMm) || 22) * MM_TO_TWIP);
    const mRight = Math.round((Number(setup.marginRightMm) || 22) * MM_TO_TWIP);
    const mBot = Math.round((Number(setup.marginBottomMm) || 22) * MM_TO_TWIP);
    const mLeft = Math.round((Number(setup.marginLeftMm) || 22) * MM_TO_TWIP);
    const orientAttr = setup.orientation === 'landscape' ? ' w:orient="landscape"' : '';
    const colsAttr = Number(setup.columns) > 1 ? `<w:cols w:num="${Number(setup.columns)}" w:space="420"/>` : '';

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHeader"/>
      <w:footerReference w:type="default" r:id="rIdFooter"/>
      <w:pgSz w:w="${pgW}" w:h="${pgH}"${orientAttr}/>
      <w:pgMar w:top="${mTop}" w:right="${mRight}" w:bottom="${mBot}" w:left="${mLeft}" w:header="708" w:footer="708" w:gutter="0"/>
      ${colsAttr}
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:color w:val="0F172A"/></w:rPr></w:rPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="44"/><w:color w:val="0F172A"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="0F172A"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="0F766E"/></w:rPr></w:style>
</w:styles>`;

    const hdrTxt = root.OpenDocsStorage.stripHtml(docObj.headerHtml || '');
    const ftrTxt = root.OpenDocsStorage.stripHtml(docObj.footerHtml || '');
    const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t>${xmlEsc(hdrTxt)}</w:t></w:r></w:p></w:hdr>`;
    const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:rPr><w:color w:val="64748B"/><w:sz w:val="18"/></w:rPr><w:t>${xmlEsc(ftrTxt)}</w:t></w:r></w:p></w:ftr>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${rels.map((r) => `  <Relationship Id="${r.id}" Type="${r.type}" Target="${r.target}"/>`).join('\n')}
</Relationships>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;

    zip.file('[Content_Types].xml', contentTypesXml);
    zip.file('_rels/.rels', rootRelsXml);
    zip.file('word/document.xml', documentXml);
    zip.file('word/styles.xml', stylesXml);
    zip.file('word/header1.xml', headerXml);
    zip.file('word/footer1.xml', footerXml);
    zip.file('word/_rels/document.xml.rels', docRelsXml);
    for (const mf of mediaFiles) {
      zip.file(`word/${mf.fname}`, mf.b64, { base64: true });
    }

    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    return { blob, filename: safeFilename(docObj.title, 'docx') };
  }

  /* =========================================================================
     2. GENUINE DOCX / TXT / HTML / RTF IMPORTER
     ========================================================================= */

  function htmlToMarkdown(html) {
    const div = document.createElement('div');
    div.innerHTML = sanitizeHtml(html || '');
    const out = [];
    function inline(node) {
      if (node.nodeType === 3) return node.nodeValue || '';
      if (node.nodeType !== 1) return '';
      const tag = node.tagName.toLowerCase();
      const inner = Array.from(node.childNodes).map(inline).join('');
      if (tag === 'strong' || tag === 'b') return `**${inner}**`;
      if (tag === 'em' || tag === 'i') return `*${inner}*`;
      if (tag === 's' || tag === 'strike' || tag === 'del') return `~~${inner}~~`;
      if (tag === 'code') return `\`${inner}\``;
      if (tag === 'a') return `[${inner}](${node.getAttribute('href') || ''})`;
      if (tag === 'br') return '\n';
      if (tag === 'img') return `![${node.getAttribute('alt') || 'image'}](${node.getAttribute('src') || ''})`;
      return inner;
    }
    for (const el of Array.from(div.children)) {
      const tag = el.tagName.toLowerCase();
      if (/^h([1-6])$/.test(tag)) out.push(`${'#'.repeat(Number(RegExp.$1))} ${inline(el).trim()}`);
      else if (tag === 'blockquote') out.push(inline(el).trim().split('\n').map((l) => `> ${l}`).join('\n'));
      else if (tag === 'pre') out.push(`\`\`\`\n${el.textContent || ''}\n\`\`\``);
      else if (tag === 'hr') out.push('---');
      else if (tag === 'ul') {
        const isChk = el.classList.contains('od-checklist');
        out.push(Array.from(el.querySelectorAll(':scope > li')).map((li) => {
          const cb = li.querySelector('input[type="checkbox"]');
          if (isChk || cb) return `- [${cb?.checked ? 'x' : ' '}] ${li.textContent.trim()}`;
          return `- ${inline(li).trim()}`;
        }).join('\n'));
      } else if (tag === 'ol') {
        out.push(Array.from(el.querySelectorAll(':scope > li')).map((li, i) => `${i + 1}. ${inline(li).trim()}`).join('\n'));
      } else if (tag === 'table') {
        const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.children).map((td) => td.textContent.replace(/\|/g, '\\|').trim())
        );
        if (rows.length) {
          out.push(`| ${rows[0].join(' | ')} |`);
          out.push(`| ${rows[0].map(() => '---').join(' | ')} |`);
          rows.slice(1).forEach((r) => out.push(`| ${r.join(' | ')} |`));
        }
      } else {
        const txt = inline(el).trim();
        if (txt) out.push(txt);
      }
    }
    return out.join('\n\n') + '\n';
  }

  function markdownToHtml(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const html = [];
    let inCode = false, codeBuf = [], inUl = false, inOl = false;
    const closeLists = () => {
      if (inUl) { html.push('</ul>'); inUl = false; }
      if (inOl) { html.push('</ol>'); inOl = false; }
    };
    const inlineMd = (s) => s
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

    for (const raw of lines) {
      if (raw.trim().startsWith('```')) {
        closeLists();
        if (!inCode) { inCode = true; codeBuf = []; }
        else { inCode = false; html.push(`<pre>${codeBuf.join('\n').replace(/</g, '&lt;')}</pre>`); }
        continue;
      }
      if (inCode) { codeBuf.push(raw); continue; }
      const trimmed = raw.trim();
      if (!trimmed) { closeLists(); continue; }
      if (/^---+$/.test(trimmed)) { closeLists(); html.push('<hr />'); continue; }
      const hm = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (hm) { closeLists(); html.push(`<h${hm[1].length}>${inlineMd(hm[2])}</h${hm[1].length}>`); continue; }
      if (trimmed.startsWith('> ')) { closeLists(); html.push(`<blockquote>${inlineMd(trimmed.slice(2))}</blockquote>`); continue; }
      const chkM = trimmed.match(/^[-*]\s+\[( |x|X)\]\s+(.+)$/);
      if (chkM) {
        if (!inUl) { html.push('<ul class="od-checklist">'); inUl = true; }
        html.push(`<li><input type="checkbox"${chkM[1].toLowerCase() === 'x' ? ' checked' : ''} /> <span>${inlineMd(chkM[2])}</span></li>`);
        continue;
      }
      const ulM = trimmed.match(/^[-*+]\s+(.+)$/);
      if (ulM) {
        if (inOl) { html.push('</ol>'); inOl = false; }
        if (!inUl) { html.push('<ul>'); inUl = true; }
        html.push(`<li>${inlineMd(ulM[1])}</li>`);
        continue;
      }
      const olM = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olM) {
        if (inUl) { html.push('</ul>'); inUl = false; }
        if (!inOl) { html.push('<ol>'); inOl = true; }
        html.push(`<li>${inlineMd(olM[1])}</li>`);
        continue;
      }
      closeLists();
      html.push(`<p>${inlineMd(trimmed)}</p>`);
    }
    closeLists();
    return sanitizeHtml(html.join('\n') || '<p></p>');
  }

  function exportMarkdown(docObj) {
    const md = htmlToMarkdown(docObj.html || '');
    return { blob: new Blob([md], { type: 'text/markdown;charset=utf-8' }), filename: safeFilename(docObj.title, 'md') };
  }

  async function exportOdt(docObj) {
    if (!root.JSZip) throw new Error('JSZip library not loaded.');
    const zip = new root.JSZip();
    const div = document.createElement('div');
    div.innerHTML = sanitizeHtml(docObj.html || '<p></p>');
    const bodyNodes = [];
    for (const el of Array.from(div.children)) {
      const tag = el.tagName.toLowerCase();
      if (/^h([1-6])$/.test(tag)) {
        bodyNodes.push(`<text:h text:outline-level="${RegExp.$1}">${xmlEsc(el.textContent || '')}</text:h>`);
      } else if (tag === 'ul' || tag === 'ol') {
        const items = Array.from(el.querySelectorAll(':scope > li')).map((li) => `<text:list-item><text:p>${xmlEsc(li.textContent || '')}</text:p></text:list-item>`).join('');
        bodyNodes.push(`<text:list>${items}</text:list>`);
      } else if (tag === 'table') {
        const rows = Array.from(el.querySelectorAll('tr')).map((tr) => {
          const cells = Array.from(tr.children).map((td) => `<table:table-cell office:value-type="string"><text:p>${xmlEsc(td.textContent || '')}</text:p></table:table-cell>`).join('');
          return `<table:table-row>${cells}</table:table-row>`;
        }).join('');
        bodyNodes.push(`<table:table>${rows}</table:table>`);
      } else {
        bodyNodes.push(`<text:p>${xmlEsc(el.textContent || '')}</text:p>`);
      }
    }
    const contentXml = `<?xml version="1.0" encoding="UTF-8"?><office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" office:version="1.2"><office:body><office:text>${bodyNodes.join('')}</office:text></office:body></office:document-content>`;
    const manifestXml = `<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
    zip.file('mimetype', 'application/vnd.oasis.opendocument.text', { compression: 'STORE' });
    zip.file('META-INF/manifest.xml', manifestXml);
    zip.file('content.xml', contentXml);
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.oasis.opendocument.text' });
    return { blob, filename: safeFilename(docObj.title, 'odt') };
  }

  async function importOdt(file) {
    if (!root.JSZip) throw new Error('JSZip library not loaded.');
    const zip = await root.JSZip.loadAsync(await file.arrayBuffer());
    const contentEntry = zip.file('content.xml');
    if (!contentEntry) throw new Error('Invalid ODT file: missing content.xml');
    const xmlStr = (await contentEntry.async('string')).replace(/<!DOCTYPE[\s\S]*?>/gi, '');
    const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const blocks = [];
    const textRoot = xmlDoc.getElementsByTagNameNS('*', 'text')[0] || xmlDoc.documentElement;
    for (const node of Array.from(textRoot.childNodes)) {
      if (node.nodeType !== 1) continue;
      const ln = (node.localName || '').toLowerCase();
      if (ln === 'h') {
        const lvl = Math.min(6, Math.max(1, parseInt(node.getAttribute('text:outline-level') || '2', 10) || 2));
        blocks.push(`<h${lvl}>${xmlEsc(node.textContent || '')}</h${lvl}>`);
      } else if (ln === 'p') {
        const t = (node.textContent || '').trim();
        if (t) blocks.push(`<p>${xmlEsc(t)}</p>`);
      } else if (ln === 'list') {
        const lis = Array.from(node.getElementsByTagNameNS('*', 'list-item')).map((li) => `<li>${xmlEsc((li.textContent || '').trim())}</li>`).join('');
        if (lis) blocks.push(`<ul>${lis}</ul>`);
      } else if (ln === 'table') {
        const rows = Array.from(node.getElementsByTagNameNS('*', 'table-row')).map((tr) => {
          const tds = Array.from(tr.getElementsByTagNameNS('*', 'table-cell')).map((tc) => `<td>${xmlEsc((tc.textContent || '').trim())}</td>`).join('');
          return `<tr>${tds}</tr>`;
        }).join('');
        if (rows) blocks.push(`<table><tbody>${rows}</tbody></table>`);
      }
    }
    return { title: file.name.replace(/\.odt$/i, ''), html: sanitizeHtml(blocks.join('\n') || '<p></p>'), warnings: [] };
  }

  async function importFile(file) {
    const __ext = (file?.name?.split('.').pop() || '').toLowerCase();
    if (__ext === 'md' || __ext === 'markdown') { return { title: file.name.replace(/\.(md|markdown)$/i, ''), html: markdownToHtml(await file.text()), warnings: [] }; }
    if (__ext === 'odt') { return await importOdt(file); }
    if (!file) throw new Error('No file selected.');
    const name = file.name || 'Imported Document';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const baseTitle = name.replace(/\.[^.]+$/, '') || 'Imported Document';
    const warnings = [];

    if (ext === 'txt') {
      const text = await file.text();
      const paras = text.split(/\r?\n\r?\n+/).map((p) => `<p>${xmlEsc(p).replace(/\r?\n/g, '<br/>')}</p>`).join('');
      return { title: baseTitle, html: paras || '<p></p>', warnings };
    }

    if (ext === 'html' || ext === 'htm') {
      const raw = await file.text();
      warnings.push('Imported HTML was sanitised to strip active scripts and unsupported styles.');
      return { title: baseTitle, html: sanitizeHtml(raw) || '<p></p>', warnings };
    }

    if (ext === 'rtf') {
      const raw = await file.text();
      // Basic safe RTF plain-paragraph extraction
      const cleaned = raw
        .replace(/\\par[d]?/g, '\n')
        .replace(/\\tab/g, '    ')
        .replace(/\\'([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\[a-z]+-?\d* ?/gi, '')
        .replace(/[{}]/g, '')
        .trim();
      const html = cleaned.split(/\n+/).filter(Boolean).map((p) => `<p>${xmlEsc(p.trim())}</p>`).join('');
      warnings.push('Complex RTF styling was simplified into clean editable paragraphs.');
      return { title: baseTitle, html: html || '<p></p>', warnings };
    }

    if (ext === 'docx') {
      if (!root.JSZip) throw new Error('JSZip library not loaded.');
      const zip = await root.JSZip.loadAsync(await file.arrayBuffer());
      const docEntry = zip.file('word/document.xml');
      if (!docEntry) throw new Error('Invalid DOCX archive (missing word/document.xml).');

      // Load embedded media map if present
      const relMap = {};
      const relsEntry = zip.file('word/_rels/document.xml.rels');
      if (relsEntry) {
        const rXml = new DOMParser().parseFromString(await relsEntry.async('text'), 'application/xml');
        for (const r of rXml.getElementsByTagName('Relationship')) {
          const id = r.getAttribute('Id');
          const tgt = r.getAttribute('Target');
          if (id && tgt && tgt.includes('media/')) {
            const mediaObj = zip.file(`word/${tgt.replace(/^\/+/, '')}`);
            if (mediaObj) {
              const b64 = await mediaObj.async('base64');
              const mime = tgt.endsWith('.jpg') || tgt.endsWith('.jpeg') ? 'image/jpeg' : 'image/png';
              relMap[id] = `data:${mime};base64,${b64}`;
            }
          }
        }
      }

      const xmlDoc = new DOMParser().parseFromString(await docEntry.async('text'), 'application/xml');
      const body = xmlDoc.getElementsByTagName('w:body')[0] || xmlDoc.getElementsByTagName('body')[0];
      if (!body) throw new Error('Could not parse DOCX body.');

      const readPara = (pNode) => {
        const pStyle = pNode.getElementsByTagName('w:pStyle')[0]?.getAttribute('w:val') || '';
        let tag = 'p';
        if (/heading\s*1|title/i.test(pStyle)) tag = 'h1';
        else if (/heading\s*2/i.test(pStyle)) tag = 'h2';
        else if (/heading\s*3/i.test(pStyle)) tag = 'h3';

        let inner = '';
        for (const r of pNode.getElementsByTagName('w:r')) {
          // Check embedded images
          const blip = r.getElementsByTagName('a:blip')[0];
          const embedId = blip?.getAttribute('r:embed');
          if (embedId && relMap[embedId]) {
            inner += `<img src="${relMap[embedId]}" alt="Imported image" style="max-width:100%;height:auto;" />`;
            continue;
          }
          const txtNodes = r.getElementsByTagName('w:t');
          let chunk = '';
          for (const t of txtNodes) chunk += t.textContent || '';
          if (!chunk) continue;
          let htmlChunk = xmlEsc(chunk);
          if (r.getElementsByTagName('w:b').length) htmlChunk = `<strong>${htmlChunk}</strong>`;
          if (r.getElementsByTagName('w:i').length) htmlChunk = `<em>${htmlChunk}</em>`;
          if (r.getElementsByTagName('w:u').length) htmlChunk = `<u>${htmlChunk}</u>`;
          if (r.getElementsByTagName('w:strike').length) htmlChunk = `<s>${htmlChunk}</s>`;
          inner += htmlChunk;
        }
        return inner ? `<${tag}>${inner}</${tag}>` : '';
      };

      let outHtml = '';
      for (const child of body.childNodes) {
        const nm = (child.nodeName || '').toLowerCase();
        if (nm === 'w:p' || nm === 'p') {
          outHtml += readPara(child);
        } else if (nm === 'w:tbl' || nm === 'tbl') {
          let rowsHtml = '';
          const trs = Array.from(child.childNodes).filter((n) => (n.nodeName || '').toLowerCase().endsWith('tr'));
          trs.forEach((tr, rIdx) => {
            const tcs = Array.from(tr.childNodes).filter((n) => (n.nodeName || '').toLowerCase().endsWith('tc'));
            const cellTag = rIdx === 0 ? 'th' : 'td';
            const cells = tcs.map((tc) => {
              const ps = Array.from(tc.getElementsByTagName('w:p')).map((p) => p.textContent || '').join('<br/>');
              return `<${cellTag}>${xmlEsc(ps)}</${cellTag}>`;
            }).join('');
            rowsHtml += `<tr>${cells}</tr>`;
          });
          if (rowsHtml) outHtml += `<table><tbody>${rowsHtml}</tbody></table>`;
        }
      }

      if (!outHtml.trim()) {
        outHtml = '<p></p>';
        warnings.push('No readable paragraphs were found in this DOCX file.');
      }
      return { title: baseTitle, html: sanitizeHtml(outHtml), warnings };
    }

    throw new Error('Unsupported file format. Please import DOCX, TXT, HTML, or RTF.');
  }

  /* =========================================================================
     3. SELECTABLE-TEXT VECTOR PDF EXPORTER VIA pdf-lib
     ========================================================================= */
  function safePdfText(str) {
    return String(str ?? '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/\u2022/g, '*')
      .replace(/\u20B9/g, 'INR ')
      .replace(/[^\x20-\xFF]/g, ' ');
  }

  function hexToRgb01(hex, rgbFn) {
    const h = cssColorToHex6(hex) || '0F172A';
    const n = parseInt(h, 16);
    return rgbFn(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }

  async function buildPdfBytes(docObj) {
    if (!root.PDFLib) throw new Error('pdf-lib library not loaded.');
    const { PDFDocument, StandardFonts, rgb } = root.PDFLib;
    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(docObj.title || 'OpenDocs Document');
    pdfDoc.setCreator('OpenDocs by Open Sign (https://www.opensign.in/open-docs)');
    pdfDoc.setProducer('Open Sign');

    const setup = docObj.pageSetup || {};
    const dims = getPageDimsMm(setup);
    const pw = dims.w * MM_TO_PT;
    const ph = dims.h * MM_TO_PT;
    const mTop = Math.max(10, Number(setup.marginTopMm) || 22) * MM_TO_PT;
    const mRight = Math.max(10, Number(setup.marginRightMm) || 22) * MM_TO_PT;
    const mBot = Math.max(12, Number(setup.marginBottomMm) || 22) * MM_TO_PT;
    const mLeft = Math.max(10, Number(setup.marginLeftMm) || 22) * MM_TO_PT;
    const contentW = Math.max(120, pw - mLeft - mRight);

    const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontItal = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);
    const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

    const pages = [];
    let page = null;
    let cursorY = 0;

    function addNewPage() {
      page = pdfDoc.addPage([pw, ph]);
      pages.push(page);
      if (setup.pageColor && setup.pageColor.toLowerCase() !== '#ffffff') {
        page.drawRectangle({ x: 0, y: 0, width: pw, height: ph, color: hexToRgb01(setup.pageColor, rgb) });
      }
      if (setup.pageBorder) {
        page.drawRectangle({
          x: 18, y: 18, width: pw - 36, height: ph - 36,
          borderColor: rgb(0.75, 0.8, 0.86), borderWidth: 1,
        });
      }
      cursorY = ph - mTop;
      return page;
    }

    function ensureSpace(neededPt) {
      if (!page || cursorY - neededPt < mBot + 16) addNewPage();
    }

    function wrapText(text, font, size, maxW) {
      const words = safePdfText(text).split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (font.widthOfTextAtSize(test, size) <= maxW || !cur) {
          cur = test;
        } else {
          lines.push(cur);
          cur = w;
        }
      }
      if (cur) lines.push(cur);
      return lines.length ? lines : [''];
    }

    function drawParagraph(text, { font = fontReg, size = 11, color = rgb(0.06, 0.09, 0.16), align = 'left', indent = 0, spaceAfter = 8, lineHeight = 1.42 } = {}) {
      const lines = wrapText(text, font, size, Math.max(60, contentW - indent));
      const lh = size * lineHeight;
      for (const ln of lines) {
        ensureSpace(lh);
        const tw = font.widthOfTextAtSize(ln, size);
        let x = mLeft + indent;
        if (align === 'center') x = mLeft + Math.max(0, (contentW - tw) / 2);
        else if (align === 'right') x = mLeft + Math.max(0, contentW - tw);
        page.drawText(ln, { x, y: cursorY - size, size, font, color });
        cursorY -= lh;
      }
      cursorY -= spaceAfter;
    }

    addNewPage();
    const dom = new DOMParser().parseFromString(sanitizeHtml(docObj.html || '<p></p>'), 'text/html');

    for (const node of dom.body.childNodes) {
      if (node.nodeType === 3) {
        const t = (node.nodeValue || '').trim();
        if (t) drawParagraph(t);
        continue;
      }
      if (node.nodeType !== 1) continue;
      const tag = node.tagName.toLowerCase();
      const align = (node.style?.textAlign || 'left').toLowerCase();

      if (node.classList.contains('od-page-break')) {
        addNewPage();
      } else if (tag === 'hr') {
        ensureSpace(14);
        page.drawLine({ start: { x: mLeft, y: cursorY - 6 }, end: { x: pw - mRight, y: cursorY - 6 }, thickness: 0.8, color: rgb(0.8, 0.84, 0.89) });
        cursorY -= 16;
      } else if (/^h[1-6]$/.test(tag)) {
        const sizes = { h1: 21, h2: 15, h3: 12.5, h4: 11.5, h5: 11, h6: 10.5 };
        cursorY -= tag === 'h1' ? 4 : 8;
        drawParagraph(node.textContent || '', {
          font: fontBold,
          size: sizes[tag] || 13,
          color: tag === 'h3' ? rgb(0.06, 0.46, 0.43) : rgb(0.06, 0.09, 0.16),
          align,
          spaceAfter: 8,
          lineHeight: 1.28,
        });
      } else if (tag === 'ul' || tag === 'ol') {
        let idx = 1;
        for (const li of node.querySelectorAll(':scope > li')) {
          const chk = li.querySelector('input[type="checkbox"]');
          const bullet = chk ? (chk.checked ? '[x] ' : '[ ] ') : tag === 'ol' ? `${idx++}. ` : '* ';
          drawParagraph(`${bullet}${(li.textContent || '').trim()}`, { indent: 14, spaceAfter: 4 });
        }
        cursorY -= 5;
      } else if (tag === 'table') {
        const trs = Array.from(node.querySelectorAll('tr'));
        for (let r = 0; r < trs.length; r++) {
          const cells = Array.from(trs[r].children);
          if (!cells.length) continue;
          const colW = contentW / cells.length;
          const isHead = cells[0].tagName.toLowerCase() === 'th';
          const rowH = 26;
          ensureSpace(rowH + 4);
          cells.forEach((cell, ci) => {
            const cx = mLeft + ci * colW;
            const cy = cursorY - rowH;
            page.drawRectangle({
              x: cx, y: cy, width: colW, height: rowH,
              color: isHead ? rgb(0.94, 0.99, 0.98) : rgb(1, 1, 1),
              borderColor: rgb(0.8, 0.84, 0.89),
              borderWidth: 0.7,
            });
            const txt = safePdfText((cell.textContent || '').trim()).slice(0, Math.max(8, Math.floor(colW / 5.5)));
            page.drawText(txt, {
              x: cx + 6,
              y: cy + 9,
              size: 9.5,
              font: isHead ? fontBold : fontReg,
              color: isHead ? rgb(0.06, 0.46, 0.43) : rgb(0.15, 0.2, 0.28),
            });
          });
          cursorY -= rowH;
        }
        cursorY -= 12;
      } else if (tag === 'blockquote' || node.classList.contains('od-callout')) {
        const txt = (node.textContent || '').trim();
        const lines = wrapText(txt, fontItal, 10.5, contentW - 24);
        const boxH = lines.length * 15 + 14;
        ensureSpace(boxH + 8);
        page.drawRectangle({ x: mLeft, y: cursorY - boxH, width: contentW, height: boxH, color: rgb(0.94, 0.99, 0.98) });
        page.drawRectangle({ x: mLeft, y: cursorY - boxH, width: 3.5, height: boxH, color: rgb(0.06, 0.46, 0.43) });
        let ly = cursorY - 17;
        for (const ln of lines) {
          page.drawText(ln, { x: mLeft + 12, y: ly, size: 10.5, font: fontReg, color: rgb(0.12, 0.16, 0.23) });
          ly -= 15;
        }
        cursorY -= boxH + 10;
      } else if (tag === 'pre') {
        drawParagraph(node.textContent || '', { font: fontMono, size: 9.5, indent: 8, spaceAfter: 8 });
      } else if (tag === 'img' || (tag === 'figure' && node.querySelector('img'))) {
        const imEl = tag === 'img' ? node : node.querySelector('img');
        if (imEl?.src?.startsWith('data:image/')) {
          try {
            const b64 = imEl.src.split(',')[1] || '';
            const bin = atob(b64);
            const bytes = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            const embedded = imEl.src.startsWith('data:image/jpeg') || imEl.src.startsWith('data:image/jpg')
              ? await pdfDoc.embedJpg(bytes)
              : await pdfDoc.embedPng(bytes);
            const scale = Math.min(1, contentW / Math.max(1, embedded.width), 280 / Math.max(1, embedded.height));
            const dw = embedded.width * scale;
            const dh = embedded.height * scale;
            ensureSpace(dh + 14);
            page.drawImage(embedded, { x: mLeft, y: cursorY - dh, width: dw, height: dh });
            cursorY -= dh + 12;
          } catch (_) {}
        }
      } else {
        const t = (node.textContent || '').trim();
        if (t) {
          const isSub = node.classList.contains('od-subtitle');
          drawParagraph(t, {
            font: isSub ? fontItal : fontReg,
            size: isSub ? 10.5 : 11,
            color: isSub ? rgb(0.39, 0.45, 0.54) : rgb(0.12, 0.16, 0.23),
            align,
            spaceAfter: isSub ? 12 : 8,
          });
        }
      }
    }

    // Draw Headers, Footers & Page Numbers across all generated pages
    const hdrText = safePdfText(root.OpenDocsStorage.stripHtml(docObj.headerHtml || '')).trim();
    const ftrText = safePdfText(root.OpenDocsStorage.stripHtml(docObj.footerHtml || '')).trim();
    pages.forEach((pg, idx) => {
      const skipFirst = Boolean(setup.differentFirstPage && idx === 0);
      if (!skipFirst && setup.showHeader !== false && hdrText) {
        pg.drawText(hdrText.slice(0, 90), { x: mLeft, y: ph - 24, size: 8.5, font: fontReg, color: rgb(0.45, 0.51, 0.59) });
      }
      if (!skipFirst && setup.showFooter !== false && ftrText) {
        pg.drawText(ftrText.slice(0, 80), { x: mLeft, y: 18, size: 8.5, font: fontReg, color: rgb(0.45, 0.51, 0.59) });
      }
      if (setup.showPageNumbers !== false) {
        const pn = `Page ${idx + 1} of ${pages.length}`;
        const tw = fontReg.widthOfTextAtSize(pn, 8.5);
        pg.drawText(pn, { x: pw - mRight - tw, y: 18, size: 8.5, font: fontReg, color: rgb(0.45, 0.51, 0.59) });
      }
    });

    return await pdfDoc.save({ useObjectStreams: true });
  }

  async function exportPdf(docObj) {
    const bytes = await buildPdfBytes(docObj);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    return { blob, bytes, filename: safeFilename(docObj.title, 'pdf') };
  }

  function exportTxt(docObj) {
    const text = root.OpenDocsStorage.stripHtml(docObj.html || '');
    return { blob: new Blob([text], { type: 'text/plain;charset=utf-8' }), filename: safeFilename(docObj.title, 'txt') };
  }

  function exportHtml(docObj) {
    const full = `<!doctype html><html lang="en"><head><meta charset="utf-8"/><title>${xmlEsc(docObj.title)}</title><style>body{font-family:Inter,Arial,sans-serif;max-width:780px;margin:40px auto;padding:0 24px;color:#0f172a;line-height:1.6}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #cbd5e1;padding:8px 10px;text-align:left}</style></head><body>${sanitizeHtml(docObj.html || '')}</body></html>`;
    return { blob: new Blob([full], { type: 'text/html;charset=utf-8' }), filename: safeFilename(docObj.title, 'html') };
  }

  function exportRtf(docObj) {
    const plain = root.OpenDocsStorage.stripHtml(docObj.html || '').replace(/[\\{}]/g, '\\$&').replace(/\n/g, '\\par\n');
    const rtf = `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\fs22 ${plain}}`;
    return { blob: new Blob([rtf], { type: 'application/rtf' }), filename: safeFilename(docObj.title, 'rtf') };
  }

  /* =========================================================================
     4. DIRECT OPEN SIGN E-SIGNATURE & PDF EDITOR HANDOFF
     ========================================================================= */
  async function handoffPdf(docObj, destinationPath) {
    const { bytes, filename } = await exportPdf(docObj);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    const base64 = btoa(binary);
    try {
      sessionStorage.setItem('opensign:openDocsPdf', JSON.stringify({ fileName: filename, base64, title: docObj.title }));
    } catch (_) {
      // Fallback: download directly if PDF exceeds sessionStorage quota (~5MB)
      triggerDownload(new Blob([bytes], { type: 'application/pdf' }), filename);
    }
    window.location.href = destinationPath;
  }

  root.OpenDocsIO = {
    PAGE_DIMS_MM,
    getPageDimsMm,
    sanitizeHtml,
    triggerDownload,
    exportDocx,
    exportPdf,
    exportTxt,
    exportHtml,
    exportRtf,
    exportMarkdown,
    exportOdt,
    htmlToMarkdown,
    markdownToHtml,
    importFile,
    handoffToOpenSign: (docObj) => handoffPdf(docObj, '/?handoff=opendocs'),
    handoffToPdfEditor: (docObj) => handoffPdf(docObj, '/tools/pdf-editor/?handoff=opendocs'),
  };
})(typeof window !== 'undefined' ? window : globalThis);

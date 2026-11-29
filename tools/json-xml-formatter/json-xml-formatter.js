(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB browser safety limit
  const LARGE_INPUT_THRESHOLD = 250 * 1024; // 250 KB: disable live-on-keystroke validation

  const JSON_SAMPLES = {
    simple: `{"name":"Open Sign","category":"Developer Tools","free":true}`,
    nested: `{
  "organization": {
    "name": "Open Sign",
    "headquarters": {
      "city": "Mumbai",
      "country": "India",
      "timezone": "Asia/Kolkata"
    },
    "privacyFirst": true
  }
}`,
    array: `[
  {"id": 1, "tool": "PDF Editor", "status": "live"},
  {"id": 2, "tool": "Quotation Generator", "status": "live"},
  {"id": 3, "tool": "JSON & XML Formatter", "status": "live"}
]`,
    employee: `{
  "employee": {
    "id": "EMP-104",
    "name": "Rishabh",
    "department": "Technology",
    "active": true,
    "skills": ["JavaScript", "XML", "PDF"],
    "manager": null
  }
}`,
    api: `{
  "status": "success",
  "code": 200,
  "meta": { "page": 1, "perPage": 2, "total": 42 },
  "data": [
    { "invoiceNo": "OS/2026/001", "amount": 26550, "currency": "INR", "paid": true },
    { "invoiceNo": "OS/2026/002", "amount": 17700, "currency": "INR", "paid": false }
  ]
}`,
    product: `{
  "sku": "OS-PRO-01",
  "title": "Wireless Mechanical Keyboard",
  "price": 4999.5,
  "inStock": true,
  "dimensions": { "widthCm": 31.5, "depthCm": 12.2 },
  "tags": ["peripherals", "office", "bluetooth"]
}`,
  };

  const XML_SAMPLES = {
    basic: `<user><name>Open Sign</name><active>true</active></user>`,
    nested: `<company><name>Open Sign</name><office><city>Mumbai</city><country>India</country></office><employee><name>Rishabh</name><department>Technology</department><active>true</active></employee></company>`,
    attributes: `<catalog version="2.0"><product id="P101" currency="INR" featured="true"><name>Ergonomic Chair</name><price>12499</price></product><product id="P102" currency="INR" featured="false"><name>Standing Desk</name><price>24999</price></product></catalog>`,
    namespaces: `<?xml version="1.0" encoding="UTF-8"?>
<inv:invoice xmlns:inv="https://opensign.in/ns/invoice" xmlns:tax="https://opensign.in/ns/tax">
  <inv:number>OS-2026-001</inv:number>
  <tax:gst rate="18">4050</tax:gst>
  <inv:total>26550</inv:total>
</inv:invoice>`,
    comments: `<?xml version="1.0" encoding="UTF-8"?>
<!-- Configuration file for Open Sign Formatter -->
<config>
  <!-- Environment settings -->
  <environment>production</environment>
  <localProcessing>true</localProcessing>
</config>`,
    cdata: `<?xml version="1.0" encoding="UTF-8"?>
<article>
  <title>Escaping &amp; CDATA Example</title>
  <snippet><![CDATA[<div class="note">5 < 10 && 10 > 3</div>]]></snippet>
</article>`,
  };

  let state = {
    mode: "json", // 'json' | 'xml' | 'json2xml' | 'xml2json'
    theme: "light", // 'light' | 'dark'
    layout: "split", // 'split' | 'single' | 'stacked'
    indent: "2", // '2' | '4' | 'tab'
    sortKeys: false,
    escapeUnicode: false,
    trailingNewline: true,
    xmlDeclaration: false,
    xmlRootName: "root",
    xmlItemName: "item",
    xmlAttrPrefix: "@",
    xmlInferTypes: false,
    outputEditable: false,
    liveValidate: true,
    userModified: false,
    uploadedFile: null,
  };

  let inputCm = null;
  let outputCm = null;
  let errorLineHandle = null;
  let liveTimer = null;

  /* ---------- Toast & Confirmation ---------- */
  let toastTimer = null;
  function toast(msg, kind) {
    const t = $("toast");
    if (!t) return;
    t.textContent = msg;
    t.dataset.kind = kind || "";
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  function confirmAction(title, msg) {
    const dlg = $("jxConfirmDialog");
    if (!dlg) return Promise.resolve(window.confirm(msg));
    $("jxConfirmTitle").textContent = title;
    $("jxConfirmMsg").textContent = msg;
    return new Promise((resolve) => {
      const ok = $("jxConfirmOk");
      const cancel = $("jxConfirmCancel");
      const top = $("jxConfirmCloseTop");
      const done = (ans) => {
        ok.removeEventListener("click", onOk);
        cancel.removeEventListener("click", onCancel);
        top.removeEventListener("click", onCancel);
        if (dlg.open) dlg.close();
        resolve(ans);
      };
      const onOk = () => done(true);
      const onCancel = () => done(false);
      ok.addEventListener("click", onOk);
      cancel.addEventListener("click", onCancel);
      top.addEventListener("click", onCancel);
      dlg.showModal();
    });
  }

  function escHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\x22/g, "&quot;")
      .replace(/\x27/g, "&#39;");
  }

  function getIndentStr() {
    if (state.indent === "tab") return "\t";
    return " ".repeat(Number(state.indent) || 2);
  }

  /* ---------- Editor Abstraction (CodeMirror 5 with Textarea Fallback) ---------- */
  function getInputValue() {
    return inputCm ? inputCm.getValue() : $("jxInputRaw").value;
  }

  function setInputValue(val) {
    if (inputCm) inputCm.setValue(val);
    else $("jxInputRaw").value = val;
    updateEditorMetrics();
  }

  function getOutputValue() {
    return outputCm ? outputCm.getValue() : $("jxOutputRaw").value;
  }

  function setOutputValue(val) {
    if (outputCm) outputCm.setValue(val);
    else $("jxOutputRaw").value = val;
    updateEditorMetrics();
  }

  function clearErrorHighlight() {
    if (inputCm && errorLineHandle !== null) {
      inputCm.removeLineClass(errorLineHandle, "background", "jx-cm-error-line");
      errorLineHandle = null;
    }
  }

  function highlightInputLine(line1Based, col1Based = 1) {
    clearErrorHighlight();
    if (!inputCm || !line1Based || line1Based < 1) return;
    const idx = Math.min(line1Based - 1, Math.max(0, inputCm.lineCount() - 1));
    errorLineHandle = inputCm.addLineClass(idx, "background", "jx-cm-error-line");
    inputCm.scrollIntoView({ line: idx, ch: Math.max(0, (col1Based || 1) - 1) }, 80);
  }

  function updateEditorModes() {
    const inMode = state.mode === "json" || state.mode === "json2xml" ? "application/json" : "application/xml";
    const outMode = state.mode === "json" || state.mode === "xml2json" ? "application/json" : "application/xml";
    if (inputCm) inputCm.setOption("mode", inMode);
    if (outputCm) outputCm.setOption("mode", outMode);

    $("jxInLabel").textContent = inMode === "application/json" ? "Input (JSON)" : "Input (XML)";
    $("jxOutLabel").textContent = outMode === "application/json" ? "Output (JSON)" : "Output (XML)";
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function computeMetrics(text) {
    const chars = text.length;
    const lines = text ? text.split(/\r?\n/).length : 0;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const bytes = new TextEncoder().encode(text).length;
    return `${lines} lines · ${words} words · ${chars} chars · ${formatBytes(bytes)}`;
  }

  function updateEditorMetrics() {
    $("jxInMetrics").textContent = computeMetrics(getInputValue());
    $("jxOutMetrics").textContent = computeMetrics(getOutputValue());
  }

  /* ---------- JSON Engine: Formatting, Key Sorting, Validation & Error Diagnostics ---------- */
  function sortObjectDeep(value) {
    if (Array.isArray(value)) return value.map(sortObjectDeep);
    if (value !== null && typeof value === "object") {
      const sorted = {};
      Object.keys(value)
        .sort((a, b) => a.localeCompare(b))
        .forEach((k) => {
          sorted[k] = sortObjectDeep(value[k]);
        });
      return sorted;
    }
    return value;
  }

  function escapeUnicodeChars(str) {
    return str.replace(/[\u007F-\uFFFF]/g, (ch) => {
      return "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
    });
  }

  function findDuplicateJsonKeys(raw) {
    // Lightweight warning scan for duplicate keys inside the same object scope
    const warnings = [];
    const stack = [];
    const tokenRe = /"(?:\\.|[^"\\])*"\s*:|[{}[\]]/g;
    let m;
    while ((m = tokenRe.exec(raw)) !== null) {
      const tok = m[0];
      if (tok === "{") {
        stack.push({ type: "obj", keys: new Set() });
      } else if (tok === "[") {
        stack.push({ type: "arr" });
      } else if (tok === "}" || tok === "]") {
        stack.pop();
      } else if (tok.endsWith(":")) {
        const top = stack[stack.length - 1];
        if (top && top.type === "obj") {
          const keyStr = tok.slice(0, -1).trim();
          if (top.keys.has(keyStr)) {
            const line = raw.slice(0, m.index).split(/\r?\n/).length;
            warnings.push({
              severity: "warning",
              category: "Style Warning",
              line,
              col: null,
              message: `Duplicate key ${keyStr} detected in the same JSON object.`,
              hint: "While JSON.parse accepts duplicate keys (keeping the last one), duplicate keys can cause unpredictable behavior across parsers.",
            });
          } else {
            top.keys.add(keyStr);
          }
        }
      }
    }
    return warnings;
  }

  function diagnoseJsonError(raw, err) {
    const msg = String(err?.message || "Invalid JSON syntax");
    let line = null;
    let col = null;

    // Extract position from V8/Chrome ("position 42") or Firefox/Safari ("line 3 column 5")
    const lcMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    const posMatch = msg.match(/position\s+(\d+)/i);

    if (lcMatch) {
      line = parseInt(lcMatch[1], 10);
      col = parseInt(lcMatch[2], 10);
    } else if (posMatch) {
      const pos = Math.min(parseInt(posMatch[1], 10), raw.length);
      const before = raw.slice(0, pos);
      const split = before.split(/\r?\n/);
      line = split.length;
      col = split[split.length - 1].length + 1;
    }

    // Helpful suggestion heuristics
    let hint = "Check brackets, commas, colons, and ensure all object keys and strings use double quotes (\").";
    if (/,\s*[}\]]/.test(raw)) {
      hint = "Possible trailing comma before a closing } or ]. Standard JSON does not allow trailing commas.";
    } else if (/'[^']*'\s*:/.test(raw) || /:\s*'[^']*'/.test(raw)) {
      hint = "Single quotes (') detected. JSON requires double quotes (\") around keys and string values.";
    } else if (/unexpected end of json/i.test(msg)) {
      hint = "The JSON input ended unexpectedly—check for an unclosed { brace, [ bracket, or \" quotation mark.";
    } else if (/expected ':'/i.test(msg)) {
      hint = "A colon (:) is missing between an object key and its value.";
    } else if (/expected ','/i.test(msg)) {
      hint = "A comma (,) may be missing between two properties or array items.";
    } else if (/bad escaped character|invalid escape/i.test(msg)) {
      hint = "Invalid backslash escape sequence. Use \\\\ for literal backslashes or standard escapes (\\n, \\t, \\\").";
    }

    return {
      severity: "error",
      category: "JSON Syntax Error",
      line,
      col,
      message: msg,
      hint,
    };
  }

  function validateJson(raw) {
    if (!raw.trim()) {
      return { valid: false, empty: true, data: null, issues: [] };
    }
    try {
      const parsed = JSON.parse(raw);
      const warnings = raw.length < LARGE_INPUT_THRESHOLD ? findDuplicateJsonKeys(raw) : [];
      return { valid: true, empty: false, data: parsed, issues: warnings };
    } catch (err) {
      return { valid: false, empty: false, data: null, issues: [diagnoseJsonError(raw, err)] };
    }
  }

  function serializeJson(data, minify = false) {
    const target = state.sortKeys ? sortObjectDeep(data) : data;
    let out = minify ? JSON.stringify(target) : JSON.stringify(target, null, getIndentStr());
    if (state.escapeUnicode) out = escapeUnicodeChars(out);
    if (!minify && state.trailingNewline) out += "\n";
    return out;
  }

  /* ---------- XML Engine: Real DOMParser Validation & Tree-Preserving Formatting ---------- */
  function escapeXmlText(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escapeXmlAttr(s) {
    return escapeXmlText(s).replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  function validateAndParseXml(raw) {
    if (!raw.trim()) {
      return { valid: false, empty: true, doc: null, issues: [] };
    }

    const warnings = [];
    // Security guard: warn on DOCTYPE / ENTITY declarations (DOMParser never fetches external DTDs/XXE)
    if (/<!ENTITY\s+/i.test(raw) || /<!DOCTYPE\s+[^>]*SYSTEM/i.test(raw)) {
      warnings.push({
        severity: "warning",
        category: "XML Security Notice",
        line: 1,
        col: 1,
        message: "External DTD or ENTITY declaration detected.",
        hint: "For security, browser XML parsing disables external entity resolution and never fetches remote resources.",
      });
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, "application/xml");
    const errNode = doc.querySelector("parsererror");

    if (errNode) {
      const errTxt = (errNode.textContent || "Malformed XML document").replace(/\s+/g, " ").trim();
      let line = null;
      let col = null;
      const m1 = errTxt.match(/line\s+(\d+)[^\d]+column\s+(\d+)/i);
      const m2 = errTxt.match(/line\s+(\d+)/i);
      if (m1) {
        line = parseInt(m1[1], 10);
        col = parseInt(m1[2], 10);
      } else if (m2) {
        line = parseInt(m2[1], 10);
      }

      let hint = "Check that every opening tag has a matching closing tag, attributes are quoted, and there is a single root element.";
      if (/mismatched tag|opening and ending tag mismatch/i.test(errTxt)) {
        hint = "An opening and closing tag name do not match (XML tags are case-sensitive).";
      } else if (/extra content at the end|junk after document element/i.test(errTxt)) {
        hint = "XML documents must have exactly one root element wrapping all content.";
      } else if (/entity|xmlparseentityref/i.test(errTxt)) {
        hint = "Unescaped ampersand (&) or invalid entity reference found. Escape literal & as &amp;.";
      } else if (/attvalue|quote/i.test(errTxt)) {
        hint = "All XML attribute values must be wrapped in matching double or single quotes.";
      }

      return {
        valid: false,
        empty: false,
        doc: null,
        issues: [
          {
            severity: "error",
            category: "XML Syntax Error",
            line,
            col,
            message: errTxt.slice(0, 260),
            hint,
          },
        ],
      };
    }

    return { valid: true, empty: false, doc, issues: warnings };
  }

  function serializeXmlNode(node, depth, indentUnit, minify) {
    const pad = minify ? "" : indentUnit.repeat(depth);
    const nl = minify ? "" : "\n";

    if (node.nodeType === Node.COMMENT_NODE) {
      return `${pad}<!--${node.nodeValue}-->`;
    }
    if (node.nodeType === Node.PROCESSING_INSTRUCTION_NODE) {
      return `${pad}<?${node.target} ${node.data}?>`;
    }
    if (node.nodeType === Node.CDATA_SECTION_NODE) {
      return `${pad}<![CDATA[${node.nodeValue}]]>`;
    }
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.nodeValue || "";
      if (!txt.trim()) return "";
      return `${pad}${escapeXmlText(minify ? txt.trim() : txt.trim())}`;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return "";

    let attrs = "";
    for (let i = 0; i < node.attributes.length; i++) {
      const a = node.attributes[i];
      attrs += ` ${a.name}="${escapeXmlAttr(a.value)}"`;
    }

    const children = Array.from(node.childNodes).filter((ch) => {
      if (ch.nodeType === Node.TEXT_NODE) return ch.nodeValue && ch.nodeValue.trim().length > 0;
      return true;
    });

    if (children.length === 0) {
      return `${pad}<${node.tagName}${attrs}/>`;
    }

    if (children.length === 1 && children[0].nodeType === Node.TEXT_NODE) {
      return `${pad}<${node.tagName}${attrs}>${escapeXmlText(children[0].nodeValue.trim())}</${node.tagName}>`;
    }

    if (children.length === 1 && children[0].nodeType === Node.CDATA_SECTION_NODE) {
      return `${pad}<${node.tagName}${attrs}><![CDATA[${children[0].nodeValue}]]></${node.tagName}>`;
    }

    const inner = children
      .map((ch) => serializeXmlNode(ch, depth + 1, indentUnit, minify))
      .filter(Boolean)
      .join(nl);

    return `${pad}<${node.tagName}${attrs}>${nl}${inner}${nl}${pad}</${node.tagName}>`;
  }

  function formatXmlDocument(raw, doc, minify = false) {
    const declMatch = raw.match(/^\s*(<\?xml\s+[^?]+\?>)/i);
    const indentUnit = getIndentStr();
    const parts = [];

    if (declMatch) {
      parts.push(declMatch[1].trim());
    } else if (state.xmlDeclaration) {
      parts.push('<?xml version="1.0" encoding="UTF-8"?>');
    }

    Array.from(doc.childNodes).forEach((ch) => {
      const s = serializeXmlNode(ch, 0, indentUnit, minify);
      if (s) parts.push(s);
    });

    let out = parts.join(minify ? "" : "\n");
    if (!minify && state.trailingNewline) out += "\n";
    return out;
  }

  /* ---------- JSON -> XML Converter ---------- */
  function safeXmlTag(name, fallback = "item") {
    let clean = String(name || "").trim().replace(/[^A-Za-z0-9_.:-]/g, "_");
    if (!clean || !/^[A-Za-z_]/.test(clean)) clean = `${fallback}_${clean}`.replace(/_+$/, "");
    return clean || fallback;
  }

  function jsonValueToXml(val, tagName, depth, indentUnit, minify, itemTag) {
    const pad = minify ? "" : indentUnit.repeat(depth);
    const nl = minify ? "" : "\n";
    const tag = safeXmlTag(tagName, itemTag);

    if (val === null) {
      return `${pad}<${tag} nil="true"/>`;
    }
    if (typeof val === "boolean" || typeof val === "number") {
      return `${pad}<${tag}>${String(val)}</${tag}>`;
    }
    if (typeof val === "string") {
      if (val === "") return `${pad}<${tag}></${tag}>`;
      return `${pad}<${tag}>${escapeXmlText(val)}</${tag}>`;
    }
    if (Array.isArray(val)) {
      if (val.length === 0) return `${pad}<${tag}/>`;
      const inner = val
        .map((el) => jsonValueToXml(el, itemTag, depth + 1, indentUnit, minify, itemTag))
        .join(nl);
      return `${pad}<${tag}>${nl}${inner}${nl}${pad}</${tag}>`;
    }
    if (typeof val === "object") {
      const keys = state.sortKeys ? Object.keys(val).sort((a, b) => a.localeCompare(b)) : Object.keys(val);
      if (keys.length === 0) return `${pad}<${tag}/>`;
      const inner = keys
        .map((k) => {
          const v = val[k];
          if (Array.isArray(v)) {
            if (v.length === 0) return `${minify ? "" : indentUnit.repeat(depth + 1)}<${safeXmlTag(k, itemTag)}/>`;
            const itemsXml = v
              .map((el) => jsonValueToXml(el, itemTag, depth + 2, indentUnit, minify, itemTag))
              .join(nl);
            const kPad = minify ? "" : indentUnit.repeat(depth + 1);
            const kTag = safeXmlTag(k, itemTag);
            return `${kPad}<${kTag}>${nl}${itemsXml}${nl}${kPad}</${kTag}>`;
          }
          return jsonValueToXml(v, k, depth + 1, indentUnit, minify, itemTag);
        })
        .join(nl);
      return `${pad}<${tag}>${nl}${inner}${nl}${pad}</${tag}>`;
    }
    return "";
  }

  function convertJsonToXml(data, minify = false) {
    const rootTag = safeXmlTag(state.xmlRootName || "root", "root");
    const itemTag = safeXmlTag(state.xmlItemName || "item", "item");
    const indentUnit = getIndentStr();
    const parts = [];
    if (state.xmlDeclaration) parts.push('<?xml version="1.0" encoding="UTF-8"?>');
    parts.push(jsonValueToXml(data, rootTag, 0, indentUnit, minify, itemTag));
    let out = parts.join(minify ? "" : "\n");
    if (!minify && state.trailingNewline) out += "\n";
    return out;
  }

  /* ---------- XML -> JSON Converter ---------- */
  function coercePrimitive(str) {
    if (!state.xmlInferTypes) return str;
    if (str === "true") return true;
    if (str === "false") return false;
    if (str === "null") return null;
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(str)) {
      const n = Number(str);
      if (Number.isFinite(n)) return n;
    }
    return str;
  }

  function xmlElementToJson(el) {
    const obj = {};
    const attrPrefix = state.xmlAttrPrefix ?? "@";
    let hasAttrs = false;

    for (let i = 0; i < el.attributes.length; i++) {
      const a = el.attributes[i];
      if (a.name === "nil" && a.value === "true" && el.childNodes.length === 0) {
        return null;
      }
      obj[`${attrPrefix}${a.name}`] = a.value;
      hasAttrs = true;
    }

    const childElements = [];
    const textPieces = [];
    const cdataPieces = [];

    for (const ch of Array.from(el.childNodes)) {
      if (ch.nodeType === Node.ELEMENT_NODE) {
        childElements.push(ch);
      } else if (ch.nodeType === Node.CDATA_SECTION_NODE) {
        cdataPieces.push(ch.nodeValue || "");
      } else if (ch.nodeType === Node.TEXT_NODE) {
        if (ch.nodeValue && ch.nodeValue.trim().length > 0) {
          textPieces.push(ch.nodeValue.trim());
        }
      }
    }

    if (childElements.length === 0) {
      if (cdataPieces.length > 0 && !hasAttrs && textPieces.length === 0) {
        return cdataPieces.join("");
      }
      const combinedText = [...textPieces, ...cdataPieces].join("");
      if (!hasAttrs) {
        return combinedText === "" ? "" : coercePrimitive(combinedText);
      }
      if (combinedText !== "") obj["#text"] = coercePrimitive(combinedText);
      return obj;
    }

    // Element has child elements (and possibly mixed text/CDATA)
    if (textPieces.length > 0) obj["#text"] = textPieces.join(" ");
    if (cdataPieces.length > 0) obj["#cdata"] = cdataPieces.join("");

    for (const ce of childElements) {
      const key = ce.tagName;
      const val = xmlElementToJson(ce);
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        if (!Array.isArray(obj[key])) obj[key] = [obj[key]];
        obj[key].push(val);
      } else {
        obj[key] = val;
      }
    }

    return obj;
  }

  function convertXmlToJson(doc, minify = false) {
    const rootEl = doc.documentElement;
    const result = { [rootEl.tagName]: xmlElementToJson(rootEl) };
    return serializeJson(result, minify);
  }

  /* ---------- Validation Panel UI ---------- */
  function renderValidationPanel(status, issues) {
    const badge = $("jxValBadge");
    const list = $("jxValList");
    badge.dataset.state = status;
    badge.textContent =
      status === "valid"
        ? "Valid"
        : status === "warning"
          ? `Valid (${issues.length} Warning${issues.length === 1 ? "" : "s"})`
          : status === "error"
            ? `Invalid (${issues.length} Error${issues.length === 1 ? "" : "s"})`
            : "Ready";

    list.innerHTML = "";

    if (status === "idle") {
      list.innerHTML = `<li class="jx-val-item">Paste or upload JSON/XML data and click <strong>Format</strong> or <strong>Validate</strong>.</li>`;
      return;
    }

    if (status === "valid" && issues.length === 0) {
      const fmtLabel = state.mode === "json" || state.mode === "json2xml" ? "JSON" : "XML";
      list.innerHTML = `<li class="jx-val-item is-valid"><strong>Valid ${fmtLabel} Syntax</strong> — No syntax errors or warnings detected.</li>`;
      return;
    }

    issues.forEach((iss) => {
      const loc =
        iss.line && iss.col
          ? ` (Line ${iss.line}, Column ${iss.col})`
          : iss.line
            ? ` (Line ${iss.line})`
            : "";
      const li = document.createElement("li");
      li.className = `jx-val-item is-${iss.severity}`;
      li.innerHTML = `
        <strong>${escHtml(iss.category)}${escHtml(loc)}</strong>
        <div>${escHtml(iss.message)}</div>
        ${iss.hint ? `<div style="margin-top:3px;opacity:0.9"><em>Suggestion:</em> ${escHtml(iss.hint)}</div>` : ""}
      `;
      if (iss.line) {
        li.style.cursor = "pointer";
        li.title = "Click to jump to error line";
        li.addEventListener("click", () => highlightInputLine(iss.line, iss.col || 1));
      }
      list.appendChild(li);
    });
  }

  /* ---------- Core Actions: Format, Minify, Validate ---------- */
  function runAction(actionType) {
    const raw = getInputValue();
    clearErrorHighlight();

    if (!raw.trim()) {
      renderValidationPanel("idle", []);
      if (actionType !== "live") toast("Enter or upload JSON/XML input first.", "error");
      return;
    }

    const expectsJson = state.mode === "json" || state.mode === "json2xml";

    if (expectsJson) {
      const res = validateJson(raw);
      if (!res.valid) {
        const firstErr = res.issues[0];
        if (firstErr?.line) highlightInputLine(firstErr.line, firstErr.col || 1);
        renderValidationPanel("error", res.issues);
        if (actionType !== "live") toast("JSON validation failed. See error panel below.", "error");
        return;
      }

      renderValidationPanel(res.issues.length ? "warning" : "valid", res.issues);
      if (actionType === "validate" || actionType === "live") {
        if (actionType === "validate") toast("Valid JSON!");
        return;
      }

      const minify = actionType === "minify";
      const out = state.mode === "json2xml" ? convertJsonToXml(res.data, minify) : serializeJson(res.data, minify);
      setOutputValue(out);
      toast(
        state.mode === "json2xml"
          ? minify ? "Converted JSON to minified XML." : "Converted JSON to formatted XML."
          : minify ? "JSON minified." : "JSON formatted."
      );
    } else {
      const res = validateAndParseXml(raw);
      if (!res.valid) {
        const firstErr = res.issues[0];
        if (firstErr?.line) highlightInputLine(firstErr.line, firstErr.col || 1);
        renderValidationPanel("error", res.issues);
        if (actionType !== "live") toast("XML validation failed. See error panel below.", "error");
        return;
      }

      renderValidationPanel(res.issues.length ? "warning" : "valid", res.issues);
      if (actionType === "validate" || actionType === "live") {
        if (actionType === "validate") toast("Valid XML!");
        return;
      }

      const minify = actionType === "minify";
      const out = state.mode === "xml2json" ? convertXmlToJson(res.doc, minify) : formatXmlDocument(raw, res.doc, minify);
      setOutputValue(out);
      toast(
        state.mode === "xml2json"
          ? minify ? "Converted XML to minified JSON." : "Converted XML to formatted JSON."
          : minify ? "XML minified." : "XML formatted."
      );
    }
  }

  /* ---------- Mode & UI Controls ---------- */
  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll(".jx-mode-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === mode);
    });

    const isJsonOut = mode === "json" || mode === "xml2json";
    const isXmlOut = mode === "xml" || mode === "json2xml";
    $("jxJsonOpts").hidden = !isJsonOut;
    $("jxXmlOpts").hidden = !isXmlOut;
    $("jxJ2XOpts").hidden = mode !== "json2xml";
    $("jxX2JOpts").hidden = mode !== "xml2json";
    $("jxSwapBtn").hidden = !(mode === "json2xml" || mode === "xml2json");

    const note = $("jxConvNote");
    if (mode === "json2xml") {
      note.hidden = false;
      note.innerHTML = `<strong>JSON → XML Convention:</strong> JSON objects map to nested XML elements, arrays wrap elements using your configured item tag (<code>&lt;${escHtml(state.xmlItemName)}&gt;</code>), and <code>null</code> values serialize as <code>nil="true"</code>. Special characters (<code>&amp;</code>, <code>&lt;</code>, <code>&gt;</code>) are automatically escaped.`;
    } else if (mode === "xml2json") {
      note.hidden = false;
      note.innerHTML = `<strong>XML → JSON Convention:</strong> XML attributes map using the <code>${escHtml(state.xmlAttrPrefix)}</code> prefix, repeated child elements become JSON arrays, and text values stay strings by default unless <em>Infer Types</em> is enabled.`;
    } else {
      note.hidden = true;
    }

    updateEditorModes();
    if (getInputValue().trim()) runAction("format");
  }

  function setTheme(theme) {
    state.theme = theme;
    $("jxStudio").dataset.theme = theme;
    const cmTheme = theme === "dark" ? "material-darker" : "default";
    if (inputCm) inputCm.setOption("theme", cmTheme);
    if (outputCm) outputCm.setOption("theme", cmTheme);
    $("jxThemeBtn").textContent = theme === "dark" ? "Light Theme" : "Dark Theme";
  }

  function setLayout(layout) {
    state.layout = layout;
    const wrap = $("jxEditors");
    wrap.classList.toggle("is-single", layout === "single");
    wrap.classList.toggle("is-stacked", layout === "stacked");
    if (inputCm) setTimeout(() => inputCm.refresh(), 50);
    if (outputCm) setTimeout(() => outputCm.refresh(), 50);
  }

  /* ---------- Find & Replace ---------- */
  let findCursorPos = 0;
  function findInInput(direction = 1) {
    const query = $("jxFindInput").value;
    if (!query) return;
    const text = getInputValue();
    const lowText = text.toLowerCase();
    const lowQ = query.toLowerCase();

    let idx = -1;
    if (direction >= 0) {
      idx = lowText.indexOf(lowQ, findCursorPos);
      if (idx === -1) idx = lowText.indexOf(lowQ, 0);
    } else {
      const start = Math.max(0, findCursorPos - lowQ.length - 1);
      idx = lowText.lastIndexOf(lowQ, start);
      if (idx === -1) idx = lowText.lastIndexOf(lowQ);
    }

    if (idx === -1) {
      $("jxFindStatus").textContent = "No match";
      return;
    }

    findCursorPos = idx + query.length;
    if (inputCm) {
      const from = inputCm.posFromIndex(idx);
      const to = inputCm.posFromIndex(idx + query.length);
      inputCm.setSelection(from, to);
      inputCm.scrollIntoView(from, 60);
      inputCm.focus();
    }
    $("jxFindStatus").textContent = `Found at char ${idx + 1}`;
  }

  function replaceInInput(all = false) {
    const query = $("jxFindInput").value;
    const repl = $("jxReplaceInput").value;
    if (!query) return;
    const text = getInputValue();
    if (all) {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const updated = text.replace(new RegExp(escaped, "g"), repl);
      setInputValue(updated);
      toast("Replaced all matches.");
    } else {
      const idx = text.indexOf(query);
      if (idx === -1) {
        toast("No matching text found.", "error");
        return;
      }
      setInputValue(text.slice(0, idx) + repl + text.slice(idx + query.length));
      toast("Replaced match.");
    }
  }

  /* ---------- File Upload (Drag & Drop / Browse) ---------- */
  async function handleUploadedFile(file) {
    if (!file) return;
    const name = file.name || "file.txt";
    if (!/\.(json|xml|txt)$/i.test(name)) {
      toast(`Unsupported file "${name}". Upload .json, .xml, or .txt.`, "error");
      return;
    }
    if (file.size === 0) {
      toast(`"${name}" is empty.`, "error");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast(`"${name}" exceeds the 10 MB browser file limit.`, "error");
      return;
    }

    try {
      const text = await file.text();
      // Auto-detect JSON or XML from extension & trimmed content
      const trimmed = text.trim();
      let detectedMode = state.mode;
      if (/\.xml$/i.test(name) || trimmed.startsWith("<")) {
        detectedMode = state.mode === "xml2json" ? "xml2json" : "xml";
      } else if (/\.json$/i.test(name) || trimmed.startsWith("{") || trimmed.startsWith("[")) {
        detectedMode = state.mode === "json2xml" ? "json2xml" : "json";
      }

      state.uploadedFile = { name, size: file.size };
      $("jxFileStrip").hidden = false;
      $("jxFileStripName").textContent = `${name} (${formatBytes(file.size)})`;

      setInputValue(text);
      state.userModified = true;
      setMode(detectedMode);
      toast(`Loaded "${name}" locally.`);
    } catch (_) {
      toast("Could not read uploaded file.", "error");
    }
  }

  /* ---------- Download & Copy ---------- */
  async function copyOutput() {
    const out = getOutputValue();
    if (!out) {
      toast("Nothing to copy yet.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(out);
      toast("Copied formatted output to clipboard.");
    } catch (_) {
      toast("Unable to access clipboard. Select and copy directly from the Output editor.", "error");
    }
  }

  function downloadOutput() {
    const out = getOutputValue();
    if (!out) {
      toast("Format or convert data before downloading.", "error");
      return;
    }
    const isJson = state.mode === "json" || state.mode === "xml2json";
    const ext = isJson ? "json" : "xml";
    const mime = isJson ? "application/json;charset=utf-8" : "application/xml;charset=utf-8";
    const base = state.uploadedFile ? state.uploadedFile.name.replace(/\.[^.]+$/, "") : "opensign-formatted";
    const filename = `${base}.${ext}`;

    const blob = new Blob([out], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Downloaded ${filename}`);
  }

  /* ---------- Resizable Split Pane ---------- */
  function wireSplitResizer() {
    const resizer = $("jxResizer");
    const editors = $("jxEditors");
    const paneIn = $("jxPaneIn");
    const paneOut = $("jxPaneOut");
    if (!resizer) return;

    resizer.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      resizer.classList.add("is-dragging");
      const rect = editors.getBoundingClientRect();

      const onMove = (me) => {
        const pct = Math.max(25, Math.min(75, ((me.clientX - rect.left) / rect.width) * 100));
        paneIn.style.flex = `0 0 ${pct}%`;
        paneOut.style.flex = `1 1 ${100 - pct}%`;
      };
      const onUp = () => {
        resizer.classList.remove("is-dragging");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        if (inputCm) inputCm.refresh();
        if (outputCm) outputCm.refresh();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  }

  /* ---------- Initialize CodeMirror & Wire Events ---------- */
  function init() {
    if (window.CodeMirror) {
      const commonOpts = {
        lineNumbers: true,
        matchBrackets: true,
        autoCloseBrackets: true,
        foldGutter: true,
        gutters: ["CodeMirror-linenumbers", "CodeMirror-foldgutter"],
        tabSize: 2,
        indentUnit: 2,
        lineWrapping: false,
      };
      inputCm = window.CodeMirror.fromTextArea($("jxInputRaw"), {
        ...commonOpts,
        mode: "application/json",
      });
      outputCm = window.CodeMirror.fromTextArea($("jxOutputRaw"), {
        ...commonOpts,
        mode: "application/json",
        readOnly: true,
      });

      inputCm.on("change", () => {
        state.userModified = true;
        updateEditorMetrics();
        if (state.liveValidate) {
          const val = inputCm.getValue();
          if (val.length > LARGE_INPUT_THRESHOLD) {
            $("jxLargeHint").hidden = false;
            return;
          }
          $("jxLargeHint").hidden = true;
          clearTimeout(liveTimer);
          liveTimer = setTimeout(() => runAction("live"), 350);
        }
      });
      outputCm.on("change", updateEditorMetrics);
    }

    // Mode Buttons
    document.querySelectorAll(".jx-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => setMode(btn.dataset.mode));
    });

    // Primary Actions
    $("jxFormatBtn").addEventListener("click", () => runAction("format"));
    $("jxMinifyBtn").addEventListener("click", () => runAction("minify"));
    $("jxValidateBtn").addEventListener("click", () => runAction("validate"));

    $("jxClearBtn").addEventListener("click", async () => {
      if (getInputValue().trim()) {
        const ok = await confirmAction("Clear Editor", "Clear both input and output editors?");
        if (!ok) return;
      }
      setInputValue("");
      setOutputValue("");
      state.userModified = false;
      state.uploadedFile = null;
      $("jxFileStrip").hidden = true;
      clearErrorHighlight();
      renderValidationPanel("idle", []);
    });

    // Swap Panels (especially helpful in JSON <-> XML conversion)
    $("jxSwapBtn").addEventListener("click", () => {
      const out = getOutputValue();
      if (!out.trim()) return;
      setInputValue(out);
      setOutputValue("");
      if (state.mode === "json2xml") setMode("xml2json");
      else if (state.mode === "xml2json") setMode("json2xml");
      toast("Swapped output into input panel.");
    });

    // Formatting & Conversion Options
    $("jxIndentSelect").addEventListener("change", (e) => {
      state.indent = e.target.value;
      if (getInputValue().trim()) runAction("format");
    });
    $("jxSortKeysChk").addEventListener("change", (e) => {
      state.sortKeys = e.target.checked;
      if (getInputValue().trim()) runAction("format");
    });
    $("jxEscapeUniChk").addEventListener("change", (e) => {
      state.escapeUnicode = e.target.checked;
      if (getInputValue().trim()) runAction("format");
    });
    $("jxTrailNlChk").addEventListener("change", (e) => {
      state.trailingNewline = e.target.checked;
      if (getInputValue().trim()) runAction("format");
    });
    $("jxXmlDeclChk").addEventListener("change", (e) => {
      state.xmlDeclaration = e.target.checked;
      if (getInputValue().trim()) runAction("format");
    });
    $("jxRootTagInp").addEventListener("input", (e) => {
      state.xmlRootName = e.target.value || "root";
      if (state.mode === "json2xml" && getInputValue().trim()) runAction("format");
    });
    $("jxItemTagInp").addEventListener("input", (e) => {
      state.xmlItemName = e.target.value || "item";
      if (state.mode === "json2xml" && getInputValue().trim()) runAction("format");
    });
    $("jxAttrPrefixInp").addEventListener("input", (e) => {
      state.xmlAttrPrefix = e.target.value;
      if (state.mode === "xml2json" && getInputValue().trim()) runAction("format");
    });
    $("jxInferTypesChk").addEventListener("change", (e) => {
      state.xmlInferTypes = e.target.checked;
      if (state.mode === "xml2json" && getInputValue().trim()) runAction("format");
    });

    // Layout, Theme, Editable Output, Live Validation
    $("jxLayoutSelect").addEventListener("change", (e) => setLayout(e.target.value));
    $("jxThemeBtn").addEventListener("click", () => setTheme(state.theme === "dark" ? "light" : "dark"));
    $("jxOutEditableChk").addEventListener("change", (e) => {
      state.outputEditable = e.target.checked;
      if (outputCm) outputCm.setOption("readOnly", !state.outputEditable);
      else $("jxOutputRaw").readOnly = !state.outputEditable;
    });
    $("jxLiveValChk").addEventListener("change", (e) => {
      state.liveValidate = e.target.checked;
    });

    // Editor Utilities: Undo, Redo, Select All, Fold All, Unfold All, Copy, Download
    $("jxUndoBtn").addEventListener("click", () => inputCm?.undo());
    $("jxRedoBtn").addEventListener("click", () => inputCm?.redo());
    $("jxSelectAllBtn").addEventListener("click", () => {
      if (inputCm) {
        inputCm.execCommand("selectAll");
        inputCm.focus();
      }
    });
    $("jxFoldAllBtn").addEventListener("click", () => {
      if (!outputCm) return;
      for (let i = 0; i < outputCm.lineCount(); i++) outputCm.foldCode({ line: i, ch: 0 }, null, "fold");
    });
    $("jxUnfoldAllBtn").addEventListener("click", () => {
      if (!outputCm) return;
      for (let i = 0; i < outputCm.lineCount(); i++) outputCm.foldCode({ line: i, ch: 0 }, null, "unfold");
    });

    $("jxCopyBtn").addEventListener("click", copyOutput);
    $("jxDownloadBtn").addEventListener("click", downloadOutput);
    $("jxDownloadOutBtn").addEventListener("click", downloadOutput);

    // Find & Replace Bar
    $("jxToggleFindBtn").addEventListener("click", () => {
      const bar = $("jxFindBar");
      bar.hidden = !bar.hidden;
      if (!bar.hidden) $("jxFindInput").focus();
    });
    $("jxFindNextBtn").addEventListener("click", () => findInInput(1));
    $("jxFindPrevBtn").addEventListener("click", () => findInInput(-1));
    $("jxReplaceBtn").addEventListener("click", () => replaceInInput(false));
    $("jxReplaceAllBtn").addEventListener("click", () => replaceInInput(true));
    $("jxCloseFindBtn").addEventListener("click", () => { $("jxFindBar").hidden = true; });

    // File Upload & Drag-and-Drop on Input Pane
    const fileInput = $("jxFileInput");
    fileInput.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      e.target.value = "";
      if (f) handleUploadedFile(f);
    });
    const paneIn = $("jxPaneIn");
    paneIn.addEventListener("dragover", (e) => { e.preventDefault(); paneIn.classList.add("is-drop-over"); });
    paneIn.addEventListener("dragleave", () => paneIn.classList.remove("is-drop-over"));
    paneIn.addEventListener("drop", (e) => {
      e.preventDefault();
      paneIn.classList.remove("is-drop-over");
      const f = e.dataTransfer?.files?.[0];
      if (f) handleUploadedFile(f);
    });

    // Sample Selector (with overwrite confirmation if user edited)
    $("jxSampleSelect").addEventListener("change", async (e) => {
      const val = e.target.value;
      e.target.value = "";
      if (!val) return;
      const [kind, key] = val.split(":");
      const sampleText = kind === "json" ? JSON_SAMPLES[key] : XML_SAMPLES[key];
      if (!sampleText) return;

      if (state.userModified && getInputValue().trim()) {
        const ok = await confirmAction("Load Sample Data", "Replace your current input with the selected sample?");
        if (!ok) return;
      }

      setInputValue(sampleText);
      state.userModified = false;
      setMode(kind === "json" ? (state.mode === "json2xml" ? "json2xml" : "json") : (state.mode === "xml2json" ? "xml2json" : "xml"));
      toast(`Loaded ${kind.toUpperCase()} sample.`);
    });

    // Mobile Input/Output Tab Switcher
    document.querySelectorAll("[data-mob-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.mobTab;
        $("jxEditors").dataset.mobTab = tab;
        document.querySelectorAll("[data-mob-tab]").forEach((b) => b.classList.toggle("active", b === btn));
        if (inputCm) setTimeout(() => inputCm.refresh(), 30);
        if (outputCm) setTimeout(() => outputCm.refresh(), 30);
      });
    });

    // Keyboard Shortcuts (without breaking native editor typing)
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        runAction("format");
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "m") {
        e.preventDefault();
        runAction("minify");
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        runAction("validate");
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "f") {
        if (document.activeElement?.closest("#jxStudio")) {
          e.preventDefault();
          $("jxFindBar").hidden = false;
          $("jxFindInput").focus();
        }
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "h") {
        if (document.activeElement?.closest("#jxStudio")) {
          e.preventDefault();
          $("jxFindBar").hidden = false;
          $("jxReplaceInput").focus();
        }
      }
    });

    wireSplitResizer();

    // Load initial starter JSON sample cleanly
    setInputValue(JSON_SAMPLES.simple);
    state.userModified = false;
    setMode("json");
  }

  init();
})();

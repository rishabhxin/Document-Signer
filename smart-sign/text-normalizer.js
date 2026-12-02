(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const SECTION_CUE_RE =
    /\b(in witness whereof|agreed and accepted|accepted and agreed|agreed to and accepted|executed by|duly executed|on behalf of|approved as to|signatures?|signatories|execution|signed by the parties|authori[sz]ed signatories|acknowledg(?:e)?ment|unterschrift|firma)\b|हस्ताक्षर/i;

  const INLINE_UNDERSCORE_RE = /_{3,}|\.{4,}|\u2026{2,}|\u2014{3,}|-{4,}/;
  const PURE_BLANK_LINE_RE = /^[_\u2014\u2013\-.\u2026\s]+$/;

  function cleanText(str) {
    return String(str || "")
      .replace(/[\u00A0\u2000-\u200B\uFEFF]/g, " ")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isPureBlankLine(str) {
    const t = cleanText(str);
    return t.length >= 3 && PURE_BLANK_LINE_RE.test(t) && INLINE_UNDERSCORE_RE.test(t);
  }

  function rectsOverlap(a, b, pad = 0.002) {
    return !(
      a.x + a.width + pad < b.x ||
      b.x + b.width + pad < a.x ||
      a.y + a.height + pad < b.y ||
      b.y + b.height + pad < a.y
    );
  }

  NS.measureClearHeightAbove = function measureClearHeightAbove(x, width, baselineY, segments, excludeSegId, desiredH, minH) {
    const left = x;
    const right = x + width;
    let ceiling = Math.max(0.01, baselineY - desiredH);

    for (const seg of segments) {
      if (seg.id === excludeSegId) continue;
      if (seg.y + seg.height > baselineY - 0.003) continue;
      const overlap = Math.min(right, seg.x + seg.width) - Math.max(left, seg.x);
      if (overlap <= 0.004) continue;
      const candidateCeiling = seg.y + seg.height + 0.003;
      if (candidateCeiling > ceiling && candidateCeiling < baselineY) ceiling = candidateCeiling;
    }

    const available = baselineY - ceiling;
    if (available >= minH) return { y: ceiling, height: available };
    const clampedH = Math.max(minH, Math.min(desiredH, available + 0.004));
    return { y: Math.max(0.01, baselineY - clampedH), height: clampedH };
  };

  function buildSegmentsAndSyntheticLines(items) {
    const sorted = items
      .filter((it) => it.text && it.text.trim().length > 0)
      .map((it) => ({ ...it, text: cleanText(it.text) }))
      .filter((it) => it.text.length > 0)
      .sort((a, b) => a.y - b.y || a.x - b.x);

    const rows = [];
    for (const tok of sorted) {
      const midY = tok.y + tok.height / 2;
      let row = rows.find((r) => Math.abs(r.midY - midY) <= Math.max(r.avgH, tok.height) * 0.65);
      if (!row) { row = { tokens: [], midY, avgH: tok.height }; rows.push(row); }
      row.tokens.push(tok);
      row.midY = row.tokens.reduce((s, t) => s + t.y + t.height / 2, 0) / row.tokens.length;
      row.avgH = row.tokens.reduce((s, t) => s + t.height, 0) / row.tokens.length;
    }

    const segments = [];
    const syntheticLines = [];
    let rowIndex = 0;

    for (const row of rows) {
      row.tokens.sort((a, b) => a.x - b.x);
      const groups = [];
      let cur = [row.tokens[0]];

      for (let i = 1; i < row.tokens.length; i++) {
        const prev = cur[cur.length - 1];
        const next = row.tokens[i];
        const gap = next.x - (prev.x + prev.width);
        if (gap > Math.max(0.042, row.avgH * 2.35)) { groups.push(cur); cur = [next]; }
        else cur.push(next);
      }
      groups.push(cur);

      for (const grp of groups) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const parts = [];
        for (let k = 0; k < grp.length; k++) {
          const t = grp[k];
          minX = Math.min(minX, t.x); minY = Math.min(minY, t.y);
          maxX = Math.max(maxX, t.x + t.width); maxY = Math.max(maxY, t.y + t.height);
          if (k > 0) {
            const prev = grp[k - 1];
            parts.push(t.x - (prev.x + prev.width) > 0.002 ? " " + t.text : t.text);
          } else parts.push(t.text);
        }

        const rawText = cleanText(parts.join(""));
        const segW = Math.max(0.005, maxX - minX);
        const segH = Math.max(0.008, maxY - minY);

        if (isPureBlankLine(rawText)) {
          if (segW >= 0.05) {
            syntheticLines.push({
              x: minX, y: minY + segH * 0.88, width: segW, height: 0.003,
              source: /\.{4,}|\u2026{2,}/.test(rawText) ? "dotted-underline" : "text-underline",
            });
          }
          continue;
        }

        const strippedText = cleanText(rawText.replace(new RegExp(INLINE_UNDERSCORE_RE.source, "g"), " "));
        const inlineBlankMatch = rawText.match(INLINE_UNDERSCORE_RE);

        let inlineBlankBox = null;
        if (inlineBlankMatch) {
          const blankToks = grp.filter((t) => isPureBlankLine(t.text));
          if (blankToks.length) {
            const bx1 = Math.min(...blankToks.map((t) => t.x));
            const by1 = Math.min(...blankToks.map((t) => t.y));
            const bx2 = Math.max(...blankToks.map((t) => t.x + t.width));
            const by2 = Math.max(...blankToks.map((t) => t.y + t.height));
            inlineBlankBox = { x: bx1, y: by1, width: Math.max(0.06, bx2 - bx1), height: Math.max(0.012, by2 - by1), baselineY: by2 };
          } else {
            const idx = rawText.indexOf(inlineBlankMatch[0]);
            const fracStart = rawText.length ? idx / rawText.length : 0.5;
            const fracLen = rawText.length ? inlineBlankMatch[0].length / rawText.length : 0.4;
            inlineBlankBox = { x: minX + segW * fracStart, y: minY, width: Math.max(0.07, segW * fracLen), height: Math.max(0.012, segH), baselineY: minY + segH * 0.88 };
          }
          if (inlineBlankBox.width >= 0.075) {
            syntheticLines.push({ x: inlineBlankBox.x, y: inlineBlankBox.baselineY, width: inlineBlankBox.width, height: 0.003, source: "inline-underline" });
          }
        }

        const wordCount = strippedText ? strippedText.split(/\s+/).length : 0;
        const isParagraphLike = wordCount >= 11 || (wordCount >= 7 && /[.?!]$/.test(strippedText) && !inlineBlankMatch && !/:$/.test(strippedText));
        const isFooter = minY >= 0.91 && wordCount <= 8;
        const isHeading = segH >= 0.016 && wordCount <= 10 && !inlineBlankMatch;

        segments.push({
          id: `seg-${rowIndex}-${segments.length}`,
          rowIndex, text: rawText, cleanText: strippedText, lowerText: strippedText.toLowerCase(),
          x: minX, y: minY, width: segW, height: segH, tokens: grp,
          hasInlineBlank: !!inlineBlankMatch, inlineBlankBox,
          hasTrailingColon: /:\s*$/.test(strippedText),
          isParagraphLike, isFooter, isHeading, wordCount,
        });
      }
      rowIndex++;
    }

    return { segments, syntheticLines };
  }

  function detectTables(lines, vLines, boxes, segments) {
    const tables = [];
    if (boxes.length >= 2) {
      const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
      let cluster = [sorted[0]];
      for (let i = 1; i < sorted.length; i++) {
        const prev = cluster[cluster.length - 1], cur = sorted[i];
        if (cur.y <= prev.y + prev.height + 0.03) cluster.push(cur);
        else { if (cluster.length >= 2) pushTable(cluster); cluster = [cur]; }
      }
      if (cluster.length >= 2) pushTable(cluster);
    }

    function pushTable(cells) {
      const x1 = Math.min(...cells.map((c) => c.x)), y1 = Math.min(...cells.map((c) => c.y));
      const x2 = Math.max(...cells.map((c) => c.x + c.width)), y2 = Math.max(...cells.map((c) => c.y + c.height));
      const rect = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
      tables.push({ ...rect, cells, segments: segments.filter((s) => rectsOverlap(s, rect, 0.005)) });
    }
    return tables;
  }

  function hasInterveningText(seg, ln, segments) {
    const left = seg.x + seg.width + 0.002, right = ln.x - 0.002;
    if (right <= left) return false;
    for (const other of segments) {
      if (other.id === seg.id) continue;
      const sameRow = other.y < seg.y + seg.height + 0.005 && other.y + other.height > seg.y - 0.005;
      if (sameRow && other.x < right && other.x + other.width > left) return true;
    }
    return false;
  }

  function enrichGeometry(segments, lines, boxes, tables) {
    for (const seg of segments) {
      const segRight = seg.x + seg.width, segBottom = seg.y + seg.height;
      let lineAbove = null, lineAboveScore = Infinity;
      let lineBelow = null, lineBelowScore = Infinity;
      let lineRight = null, lineRightDist = Infinity;

      for (const ln of lines) {
        const horizOverlap = Math.min(segRight, ln.x + ln.width) - Math.max(seg.x, ln.x);
        const alignedHoriz = horizOverlap > -0.014;

        const dyAbove = seg.y - ln.y;
        if (alignedHoriz && dyAbove >= -0.004 && dyAbove <= 0.044) {
          const score = dyAbove - Math.min(0.15, Math.max(0, horizOverlap)) * 0.1;
          if (score < lineAboveScore) { lineAboveScore = score; lineAbove = ln; }
        }

        const dyBelow = ln.y - segBottom;
        if (alignedHoriz && dyBelow >= -0.004 && dyBelow <= 0.046) {
          const score = dyBelow - Math.min(0.15, Math.max(0, horizOverlap)) * 0.1;
          if (score < lineBelowScore) { lineBelowScore = score; lineBelow = ln; }
        }

        const dxRight = ln.x - segRight;
        const maxRightGap = seg.hasTrailingColon ? 0.12 : 0.07;
        const onSameBaseline = ln.y >= seg.y + seg.height * 0.2 && ln.y <= segBottom + Math.max(0.009, seg.height * 0.55);
        if (onSameBaseline && dxRight >= -0.01 && dxRight <= maxRightGap) {
          if (!hasInterveningText(seg, ln, segments) && dxRight < lineRightDist) {
            lineRightDist = dxRight; lineRight = ln;
          }
        }
      }

      let enclosingBox = null, rightBox = null, belowBox = null;
      for (const b of boxes) {
        if (rectsOverlap(seg, b, 0.004)) {
          if (!enclosingBox || b.width * b.height < enclosingBox.width * enclosingBox.height) enclosingBox = b;
        } else {
          const dx = b.x - segRight;
          const dy = Math.abs(b.y + b.height / 2 - (seg.y + seg.height / 2));
          if (dx >= -0.006 && dx <= 0.065 && dy <= 0.028) {
            if (!rightBox || dx < rightBox.x - segRight) rightBox = b;
          }
          const dyB = b.y - segBottom;
          const hOv = Math.min(segRight, b.x + b.width) - Math.max(seg.x, b.x);
          if (dyB >= -0.004 && dyB <= 0.032 && hOv > 0.015 && b.height >= 0.025) {
            if (!belowBox || dyB < belowBox.y - segBottom) belowBox = b;
          }
        }
      }

      let freeRightEnd = 0.94, freeAboveTop = Math.max(0.02, seg.y - 0.068), freeBelowBottom = Math.min(0.96, segBottom + 0.068);
      for (const other of segments) {
        if (other.id === seg.id) continue;
        const sameY = other.y < segBottom + 0.006 && other.y + other.height > seg.y - 0.006;
        if (sameY && other.x > segRight - 0.005) freeRightEnd = Math.min(freeRightEnd, other.x - 0.012);
        const sameX = other.x < seg.x + Math.max(seg.width, 0.24) && other.x + other.width > seg.x - 0.015;
        if (sameX && other.y + other.height <= seg.y + 0.002) freeAboveTop = Math.max(freeAboveTop, other.y + other.height + 0.003);
        if (sameX && other.y >= segBottom - 0.002) freeBelowBottom = Math.min(freeBelowBottom, other.y - 0.003);
      }

      seg.geometry = {
        lineAbove, lineBelow, lineRight, enclosingBox, rightBox, belowBox,
        inTable: tables.some((t) => rectsOverlap(seg, t, 0.005)),
        freeSpaceRight: Math.max(0, freeRightEnd - segRight),
        freeSpaceAbove: Math.max(0, seg.y - freeAboveTop),
        freeSpaceBelow: Math.max(0, freeBelowBottom - segBottom),
      };
    }
  }

  NS.normalizePageData = function normalizePageData(rawPage) {
    const { segments, syntheticLines } = buildSegmentsAndSyntheticLines(rawPage.items || []);
    const allLines = (rawPage.lines || []).concat(syntheticLines);
    const vLines = rawPage.vLines || [];
    const boxes = rawPage.boxes || [];
    const tables = detectTables(allLines, vLines, boxes, segments);
    enrichGeometry(segments, allLines, boxes, tables);

    let signatureSectionY = null;
    for (const seg of segments) {
      if (SECTION_CUE_RE.test(seg.cleanText)) {
        if (signatureSectionY === null || seg.y < signatureSectionY) signatureSectionY = seg.y;
      }
    }

    return {
      pageIndex: rawPage.pageIndex, width: rawPage.width, height: rawPage.height,
      rotation: rawPage.rotation, isScanned: !!rawPage.isScanned,
      segments, lines: allLines, vLines, boxes, tables,
      widgets: rawPage.widgets || [], signatureSectionY, executionZones: [],
    };
  };
})(typeof self !== "undefined" ? self : window);

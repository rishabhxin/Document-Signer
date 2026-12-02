(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const STRONG_SIG_RE =
    /\b(authori[sz]ed\s+signature|employee\s+signature|employer\s+signature|witness\s+signature|applicant\s+signature|client\s+signature|customer\s+signature|director\s+signature|contractor\s+signature|consultant\s+signature|tenant\s+signature|landlord\s+signature|buyer\s+signature|seller\s+signature|party\s+[ab12]\s+signature|first\s+party\s+signature|second\s+party\s+signature|signature\s+of\s+(?:the\s+)?[a-z\s]{2,36}|sign\s+here|signed\s+by|executed\s+by|accepted\s+and\s+agreed|on\s+behalf\s+of|signatory\s+signature|aut\.?\s*sig\.?)\b|हस्ताक्षर/i;

  const STANDARD_SIG_RE =
    /^(?:x\s*)?(?:signature|signed|sign\s+here|sig\.?|sign\.?|firma|unterschrift|authori[sz]ed\s+signatory|authori[sz]ed\s+representative|by)\s*[:.]?$/i;

  const GENERIC_SIG_RE = /\b(signature|signed\s+by|sign\s+here|firma|unterschrift)\b/i;

  const OFFICER_TITLE_RE =
    /\b(officer|counsel|attorney|director|manager|president|vice\s+president|secretary|treasurer|chairman|chairperson|partner|chief\s+executive|ceo|cfo|coo|authori[sz]ed\s+(?:agent|official|officer|signatory|representative)|commissioner|administrator|executive\s+director|superintendent|first\s+party|second\s+party|party\s+[ab]|landlord|tenant|buyer|seller|employer|employee|client|customer|vendor|witness)\b/i;

  const FALSE_POSITIVE_RE =
    /\b(signature\s+page|signature\s+block|electronic\s+signature\s+act|without\s+the\s+prior|counterparts|distribution|digital\s+signature\s+certificate)\b/i;
  const BULLET_RE = /^[\u2022\u25CF\u25AA\u25E6\-*]\s*/;

  const DEFAULT_W = 0.27;
  const DESIRED_H = 0.044;
  const MIN_H = 0.028;

  function placeAboveBaseline(x, width, baselineY, segments, excludeSegId, blankType) {
    const w = Math.min(0.42, Math.max(0.16, width));
    const fit = NS.measureClearHeightAbove(x, w, baselineY, segments, excludeSegId, DESIRED_H, MIN_H);
    return { x, y: fit.y, width: w, height: fit.height, blankType };
  }

  function computePlacement(seg, segments) {
    const g = seg.geometry;
    if (!seg.hasTrailingColon && g.lineAbove) return placeAboveBaseline(g.lineAbove.x, g.lineAbove.width, g.lineAbove.y, segments, seg.id, "vector-line-above");
    if (seg.inlineBlankBox && seg.inlineBlankBox.width >= 0.075) {
      const b = seg.inlineBlankBox;
      return placeAboveBaseline(b.x, b.width, b.baselineY || b.y + b.height, segments, seg.id, "inline-underscore");
    }
    if (g.lineRight) return placeAboveBaseline(g.lineRight.x, g.lineRight.width, g.lineRight.y, segments, seg.id, "vector-line-right");
    if (g.lineAbove) return placeAboveBaseline(g.lineAbove.x, g.lineAbove.width, g.lineAbove.y, segments, seg.id, "vector-line-above");
    if (g.rightBox) {
      const b = g.rightBox;
      return { x: b.x + 0.004, y: b.y + 0.004, width: Math.max(0.14, b.width - 0.008), height: Math.max(0.03, b.height - 0.008), blankType: "vector-box" };
    }
    if (g.belowBox) {
      const b = g.belowBox;
      return { x: b.x + 0.005, y: b.y + 0.005, width: Math.max(0.14, b.width - 0.01), height: Math.max(0.03, Math.min(0.065, b.height - 0.01)), blankType: "vector-box" };
    }
    if (g.enclosingBox && g.enclosingBox.height >= 0.032) {
      const b = g.enclosingBox;
      const labelNearBottom = seg.y > b.y + b.height * 0.5;
      return { x: b.x + 0.006, y: labelNearBottom ? b.y + 0.004 : seg.y + seg.height + 0.004, width: Math.max(0.14, b.width - 0.012), height: Math.max(0.028, b.height - seg.height - 0.008), blankType: "vector-box" };
    }
    if (g.lineBelow) return placeAboveBaseline(g.lineBelow.x, g.lineBelow.width, g.lineBelow.y, segments, seg.id, "vector-line-below");
    if (seg.hasTrailingColon && g.freeSpaceRight >= 0.14) return placeAboveBaseline(seg.x + seg.width + 0.01, Math.min(DEFAULT_W, g.freeSpaceRight - 0.01), seg.y + seg.height, segments, seg.id, "whitespace-right");
    if (g.freeSpaceAbove >= 0.032) return placeAboveBaseline(seg.x, Math.max(0.22, Math.min(DEFAULT_W, seg.width + 0.12)), seg.y - 0.003, segments, seg.id, "whitespace-above");
    if (g.freeSpaceBelow >= 0.032) return { x: seg.x, y: seg.y + seg.height + 0.004, width: Math.max(0.22, Math.min(DEFAULT_W, seg.width + 0.12)), height: Math.min(DESIRED_H, Math.max(MIN_H, g.freeSpaceBelow)), blankType: "whitespace-below" };
    return null;
  }

  function hasTextInsideBox(box, segments) {
    for (const seg of segments) {
      const cx = seg.x + seg.width / 2, cy = seg.y + seg.height / 2;
      if (cx >= box.x + 0.004 && cx <= box.x + box.width - 0.004 && cy >= box.y + 0.003 && cy <= box.y + box.height - 0.003) return true;
    }
    return false;
  }

  NS.detectSignatureFields = function detectSignatureFields(normalizedPage, totalPages) {
    const candidates = [];
    const usedLines = new Set();

    for (const w of normalizedPage.widgets) {
      const hintText = `${w.fieldName} ${w.altText}`;
      if (w.fieldType === "Sig" || (w.fieldType === "Tx" && /\bsig(?:nature)?\b/i.test(hintText))) {
        candidates.push({
          type: "signature", page: normalizedPage.pageIndex, x: w.x, y: w.y, width: w.width, height: Math.max(0.032, w.height),
          sourceText: hintText.trim() || "Signature Widget", keywordStrength: "strong", blankType: "acroform",
          isParagraphLike: false, inSignatureSection: true, inTable: false, labelY: w.y, reason: "Native PDF AcroForm signature field",
        });
      }
    }

    for (const seg of normalizedPage.segments) {
      const text = seg.cleanText;
      if (!text || FALSE_POSITIVE_RE.test(text) || BULLET_RE.test(text) || seg.isFooter) continue;
      if (/\b(date\s+of\s+signing|signed\s+on|dated\s+this)\b/i.test(text)) continue;
      if (/\bname\s+of\s+signatory\b/i.test(text)) continue;

      const inSigZone = NS.isInExecutionZone ? NS.isInExecutionZone(seg.y, normalizedPage) : (normalizedPage.signatureSectionY !== null && seg.y >= normalizedPage.signatureSectionY - 0.03);

      let keywordStrength = null, reason = "";
      if (STRONG_SIG_RE.test(text)) { keywordStrength = "strong"; reason = `Matched explicit signature label "${text.slice(0, 42)}"`; }
      else if (STANDARD_SIG_RE.test(text)) { keywordStrength = "strong"; reason = `Matched signature prompt "${text.slice(0, 32)}"`; }
      else if (GENERIC_SIG_RE.test(text)) { keywordStrength = "medium"; reason = `Signature reference "${text.slice(0, 40)}"`; }
      else if (inSigZone && seg.wordCount <= 6 && !seg.isParagraphLike && (seg.geometry.lineAbove || seg.geometry.belowBox) && OFFICER_TITLE_RE.test(text)) {
        keywordStrength = "strong"; reason = `Role/signatory caption "${text.slice(0, 36)}" under signature line in execution block`;
      } else continue;

      if (seg.isParagraphLike && !seg.hasInlineBlank && !seg.geometry.lineRight) continue;
      if (/^(?:by|on\s+behalf\s+of|accepted\s+and\s+agreed|executed\s+by)\s*:?$/i.test(text)) {
        const hasVisual = seg.hasInlineBlank || seg.geometry.lineRight || seg.geometry.lineAbove || seg.geometry.lineBelow || seg.geometry.rightBox || seg.geometry.belowBox;
        if (!hasVisual) continue;
        keywordStrength = inSigZone ? "strong" : "medium";
      }

      const placement = computePlacement(seg, normalizedPage.segments);
      if (!placement) continue;

      if (seg.geometry.lineAbove) usedLines.add(seg.geometry.lineAbove);
      if (seg.geometry.lineRight) usedLines.add(seg.geometry.lineRight);
      if (seg.geometry.lineBelow) usedLines.add(seg.geometry.lineBelow);

      candidates.push({
        type: "signature", page: normalizedPage.pageIndex, x: placement.x, y: placement.y, width: placement.width, height: placement.height,
        sourceText: text, keywordStrength, blankType: placement.blankType, isParagraphLike: seg.isParagraphLike,
        inSignatureSection: inSigZone, inTable: !!seg.geometry.inTable, labelY: seg.y, reason,
      });
    }

    const isFinalPage = normalizedPage.pageIndex === totalPages - 1;
    const visualLines = normalizedPage.lines.filter((ln) => !usedLines.has(ln) && ln.width >= 0.16 && ln.width <= 0.44 && ln.y >= 0.18 && ln.y <= 0.91);

    for (const ln of visualLines) {
      const inZone = NS.isInExecutionZone ? NS.isInExecutionZone(ln.y, normalizedPage) : false;
      const symmetricPeer = visualLines.find((o) => o !== ln && Math.abs(o.y - ln.y) <= 0.015 && Math.abs(o.x - ln.x) >= 0.25);
      if (!inZone && !(isFinalPage && ln.y >= 0.62 && symmetricPeer)) continue;

      const alreadyNear = candidates.some((c) => Math.abs(c.y + c.height - ln.y) <= 0.03 && Math.abs(c.x - ln.x) <= 0.08);
      if (alreadyNear) continue;

      const fit = NS.measureClearHeightAbove(ln.x, ln.width, ln.y, normalizedPage.segments, null, DESIRED_H, MIN_H);
      if (fit.height < MIN_H) continue;

      candidates.push({
        type: "signature", page: normalizedPage.pageIndex, x: ln.x, y: fit.y, width: Math.min(0.36, ln.width), height: fit.height,
        sourceText: "Unlabelled Signature Line", keywordStrength: inZone && symmetricPeer ? "medium" : "weak",
        blankType: "vector-line-above", isParagraphLike: false, inSignatureSection: inZone || isFinalPage,
        inTable: false, isVisualOnly: true, labelY: ln.y,
        reason: inZone ? "Blank horizontal/dotted line inside execution block" : "Symmetric blank signature line at bottom of final page",
      });
    }

    for (const box of normalizedPage.boxes) {
      if (box.width < 0.16 || box.width > 0.48 || box.height < 0.032 || box.height > 0.12) continue;
      const inZone = NS.isInExecutionZone ? NS.isInExecutionZone(box.y, normalizedPage) : false;
      if (!inZone || hasTextInsideBox(box, normalizedPage.segments)) continue;
      if (candidates.some((c) => Math.abs(c.x - box.x) < 0.05 && Math.abs(c.y - box.y) < 0.04)) continue;

      candidates.push({
        type: "signature", page: normalizedPage.pageIndex, x: box.x + 0.005, y: box.y + 0.005, width: box.width - 0.01, height: box.height - 0.01,
        sourceText: "Signature Box", keywordStrength: "medium", blankType: "vector-box", isParagraphLike: false,
        inSignatureSection: true, inTable: true, isVisualOnly: true, labelY: box.y,
        reason: "Empty rectangular signing box inside execution block",
      });
    }

    return candidates;
  };
})(typeof self !== "undefined" ? self : window);

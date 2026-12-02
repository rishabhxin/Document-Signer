(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const FIELD_RULES = [
    { type: "designation", strongRe: /^(?:designation|title|position|job\s+title|role|capacity|official\s+title)\s*[:.]?$/i, mediumRe: /\b(designation|job\s+title|title\s*\/?\s*position|official\s+capacity)\b/i, defaultW: 0.22, requireExecContext: true, labelName: "Designation" },
    { type: "company", strongRe: /^(?:company\s+name|organization\s+name|entity\s+name|firm\s+name|company|organization)\s*[:.]?$/i, mediumRe: /\b(company\s+name|name\s+of\s+(?:the\s+)?company|organization\s+name)\b/i, defaultW: 0.24, requireExecContext: true, labelName: "Company Name" },
    { type: "email", strongRe: /^(?:e-?mail(?:\s+address)?|email\s+id)\s*[:.]?$/i, mediumRe: /\b(e-?mail\s+address|email\s+id)\b/i, defaultW: 0.24, requireExecContext: true, labelName: "Email" },
    { type: "witness", strongRe: /\b(witness\s+(?:name|details|address|1|2)|name\s+of\s+witness)\b/i, mediumRe: /^(?:witness(?:\s*\d+)?)\s*[:.]?$/i, defaultW: 0.24, requireExecContext: true, labelName: "Witness Details" },
  ];

  const DESIRED_H = 0.026, MIN_H = 0.019;

  function placeField(seg, segments, defaultW) {
    const g = seg.geometry;
    const placeAbove = (x, width, baselineY, blankType) => {
      const w = Math.min(0.38, Math.max(0.14, width));
      const fit = NS.measureClearHeightAbove(x, w, baselineY, segments, seg.id, DESIRED_H, MIN_H);
      return { x, y: fit.y, width: w, height: fit.height, blankType };
    };
    if (!seg.hasTrailingColon && g.lineAbove) return placeAbove(g.lineAbove.x, g.lineAbove.width, g.lineAbove.y, "vector-line-above");
    if (seg.inlineBlankBox && seg.inlineBlankBox.width >= 0.06) {
      const b = seg.inlineBlankBox;
      return placeAbove(b.x, b.width, b.baselineY || b.y + b.height, "inline-underscore");
    }
    if (g.lineRight) return placeAbove(g.lineRight.x, g.lineRight.width, g.lineRight.y, "vector-line-right");
    if (g.rightBox) return { x: g.rightBox.x + 0.003, y: g.rightBox.y + 0.003, width: Math.max(0.12, g.rightBox.width - 0.006), height: Math.max(0.022, g.rightBox.height - 0.006), blankType: "vector-box" };
    if (g.lineBelow) return placeAbove(g.lineBelow.x, g.lineBelow.width, g.lineBelow.y, "vector-line-below");
    if (seg.hasTrailingColon && g.freeSpaceRight >= 0.12) return placeAbove(seg.x + seg.width + 0.008, Math.min(defaultW, g.freeSpaceRight - 0.008), seg.y + seg.height, "whitespace-right");
    return null;
  }

  NS.detectExtraFields = function detectExtraFields(normalizedPage) {
    const candidates = [];
    for (const seg of normalizedPage.segments) {
      const text = seg.cleanText;
      if (!text || seg.wordCount > 7 || seg.isParagraphLike || seg.isFooter || /\bsignature\b/i.test(text)) continue;
      const inExec = NS.isInExecutionZone ? NS.isInExecutionZone(seg.y, normalizedPage) : false;

      for (const rule of FIELD_RULES) {
        let strength = rule.strongRe.test(text) ? "strong" : rule.mediumRe.test(text) ? "medium" : null;
        if (!strength) continue;
        const hasHardBlank = !!(seg.hasInlineBlank || seg.geometry.lineRight || seg.geometry.lineAbove || seg.geometry.rightBox || seg.geometry.lineBelow);
        if (rule.requireExecContext && !inExec && !hasHardBlank) continue;
        if (rule.type === "email" && /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text)) continue;

        const placement = placeField(seg, normalizedPage.segments, rule.defaultW);
        if (!placement) continue;

        candidates.push({
          type: rule.type, page: normalizedPage.pageIndex, x: placement.x, y: placement.y, width: placement.width, height: placement.height,
          sourceText: text, keywordStrength: strength, blankType: placement.blankType, isParagraphLike: false,
          inSignatureSection: inExec, inTable: !!seg.geometry.inTable, labelY: seg.y,
          reason: `${rule.labelName} label "${text.slice(0, 36)}" in signing context`,
        });
        break;
      }
    }
    return candidates;
  };
})(typeof self !== "undefined" ? self : window);

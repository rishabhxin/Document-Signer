(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const HARD_BLANK_TYPES = new Set(["acroform", "vector-line-right", "vector-line-above", "vector-line-below", "vector-box", "inline-underscore", "format-placeholder"]);

  function scoreKeyword(c) { return c.blankType === "acroform" ? 34 : c.keywordStrength === "strong" ? 32 : c.keywordStrength === "medium" ? 23 : c.isVisualOnly ? 14 : 12; }
  function scoreBlankLine(c) { return HARD_BLANK_TYPES.has(c.blankType) ? 26 : c.blankType === "whitespace-right" ? 16 : (c.blankType === "whitespace-above" || c.blankType === "whitespace-below") ? 13 : 0; }
  function scoreContext(c) {
    if (c.blankType === "acroform") return 20;
    if (c.isParagraphLike) return 3;
    if (c.inSignatureSection && c.inTable) return 21;
    if (c.inSignatureSection) return 20;
    const words = (c.sourceText || "").trim().split(/\s+/).filter(Boolean).length;
    return words <= 4 ? 14 : words <= 7 ? 9 : 5;
  }
  function scorePosition(c, pageIndex, totalPages) {
    const isLastPages = pageIndex >= Math.max(0, totalPages - 2);
    if (c.type === "initials") return (c.y >= 0.78 || c.x <= 0.18 || c.x >= 0.72) ? 10 : 7;
    if (c.type === "signature") return c.inSignatureSection ? 10 : (isLastPages && c.y >= 0.2) ? 9 : c.y >= 0.45 ? 7 : 6;
    return (c.inSignatureSection || isLastPages || c.y >= 0.35) ? 9 : 5;
  }
  function scoreLayoutEvidence(c, allPageCandidates) {
    if (c.blankType === "acroform") return 15;
    let relatedDifferentType = false, alignedPeer = false;
    for (const other of allPageCandidates) {
      if (other === c) continue;
      const dy = Math.abs(other.y - c.y), dx = Math.abs(other.x - c.x);
      if (other.type !== c.type && dy <= 0.22 && dx <= 0.4) relatedDifferentType = true;
      if (other.type === c.type && dy <= 0.05 && dx >= 0.2) alignedPeer = true;
    }
    if (relatedDifferentType && alignedPeer) return 15;
    if (relatedDifferentType) return 13;
    if (alignedPeer) return 11;
    return (c.type === "signature" && HARD_BLANK_TYPES.has(c.blankType)) ? 8 : 4;
  }

  function classifyConfidence(score) {
    if (score >= 95) return "very-high";
    if (score >= 85) return "high";
    if (score >= 65) return "medium";
    return "low";
  }

  NS.classifyConfidence = classifyConfidence;

  NS.scoreFields = function scoreFields(candidates, normalizedPage, totalPages, weights) {
    const typeBias = weights?.typeBias || {};
    const visualBias = Number(weights?.visualOnlyBias) || 0;
    return candidates.map((c) => {
      const keyword = scoreKeyword(c), blankLine = scoreBlankLine(c), context = scoreContext(c);
      const position = scorePosition(c, normalizedPage.pageIndex, totalPages), layout = scoreLayoutEvidence(c, candidates);
      let rawScore = keyword + blankLine + context + position + layout + (Number(typeBias[c.type]) || 0);
      if (c.isVisualOnly) rawScore += visualBias;
      if (["designation", "company", "email", "witness"].includes(c.type) && !c.inSignatureSection && !HARD_BLANK_TYPES.has(c.blankType)) rawScore -= 14;
      const confidence = Math.max(0, Math.min(100, Math.round(rawScore)));
      return { ...c, confidence, confidenceTier: classifyConfidence(confidence), scoreBreakdown: { keyword, blankLine, context, position, layout } };
    });
  };
})(typeof self !== "undefined" ? self : window);

(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const AUTO_PLACE_MIN_CONFIDENCE = 65;
  const LOW_CONF_FLOOR = 45;
  const TYPE_PRIORITY = { signature: 8, date: 7, name: 6, initials: 5, witness: 4, designation: 3, company: 2, email: 1 };
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  function computeIoU(a, b) {
    const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.width, b.x + b.width), y2 = Math.min(a.y + a.height, b.y + b.height);
    if (x2 <= x1 || y2 <= y1) return 0;
    const inter = (x2 - x1) * (y2 - y1);
    const union = a.width * a.height + b.width * b.height - inter;
    return union > 0 ? inter / union : 0;
  }

  function centersClose(a, b) {
    return Math.abs((a.x + a.width / 2) - (b.x + b.width / 2)) < 0.06 && Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)) < 0.022;
  }

  function normalizeGeometry(f) {
    const minW = f.type === "initials" ? 0.055 : 0.09, maxW = f.type === "initials" ? 0.16 : 0.48;
    const minH = f.type === "signature" ? 0.026 : 0.018, maxH = f.type === "signature" ? 0.11 : 0.05;
    const width = clamp(f.width, minW, maxW), height = clamp(f.height, minH, maxH);
    return { x: clamp(f.x, 0.01, 0.99 - width), y: clamp(f.y, 0.01, 0.99 - height), width, height };
  }

  function avoidTextCollisions(cand, pageSegments) {
    if (!pageSegments || !pageSegments.length || cand.blankType === "acroform") return cand;
    let { x, y, width, height } = cand;
    for (const seg of pageSegments) {
      if (cand.blankType === "format-placeholder") continue;
      const ovX = Math.min(x + width, seg.x + seg.width) - Math.max(x, seg.x);
      const ovY = Math.min(y + height, seg.y + seg.height) - Math.max(y, seg.y);
      if (ovX > 0.012 && ovY > 0.004 && ovY < height * 0.55 && seg.y > y) {
        const newBottom = seg.y - 0.002;
        y = Math.max(0.01, newBottom - height);
        if (y + height > newBottom) height = Math.max(0.018, newBottom - y);
      }
    }
    return { ...cand, x, y, width, height };
  }

  NS.validateAndDeduplicate = function validateAndDeduplicate(scoredFields, normalizedPagesByIndex) {
    const sorted = [...scoredFields]
      .filter((f) => f.confidence >= LOW_CONF_FLOOR)
      .sort((a, b) => (b.confidence !== a.confidence ? b.confidence - a.confidence : (TYPE_PRIORITY[b.type] || 0) - (TYPE_PRIORITY[a.type] || 0)));

    const keptAll = [];
    for (const cand of sorted) {
      const segs = normalizedPagesByIndex?.get(cand.page)?.segments || [];
      const adjusted = avoidTextCollisions({ ...cand, ...normalizeGeometry(cand) }, segs);
      const duplicate = keptAll.find((k) => k.page === adjusted.page && (computeIoU(k, adjusted) >= 0.34 || (k.type === adjusted.type && centersClose(k, adjusted))));
      if (!duplicate) keptAll.push(adjusted);
    }

    keptAll.sort((a, b) => a.page - b.page || Math.round(a.y * 40) - Math.round(b.y * 40) || a.x - b.x);

    const formatField = (f, idx, isLow) => ({
      id: `ss-field-${f.page + 1}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
      type: f.type, page: f.page, pageNumber: f.page + 1,
      x: Number(f.x.toFixed(4)), y: Number(f.y.toFixed(4)), width: Number(f.width.toFixed(4)), height: Number(f.height.toFixed(4)),
      confidence: f.confidence, confidenceTier: f.confidenceTier || NS.classifyConfidence(f.confidence),
      signer: f.signer || "Unassigned", needsSignerAssignment: !!f.needsSignerAssignment,
      reason: f.reason || `Detected ${f.type} field (${f.blankType || "layout"})`,
      sourceText: f.sourceText || "", isVisualOnly: !!f.isVisualOnly,
      status: isLow ? "low-confidence" : "suggested",
    });

    const fields = [], lowConfidenceFields = [];
    keptAll.forEach((f, idx) => (f.confidence >= AUTO_PLACE_MIN_CONFIDENCE ? fields : lowConfidenceFields).push(formatField(f, idx, f.confidence < AUTO_PLACE_MIN_CONFIDENCE)));
    return { fields, lowConfidenceFields };
  };
})(typeof self !== "undefined" ? self : window);

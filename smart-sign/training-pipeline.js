(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  const STORAGE_KEY = "opensign:smartSignTrainingV1";
  const CONSENT_KEY = "opensign:smartSignTrainingConsentV1";
  const DEFAULT_WEIGHTS = {
    keywordScale: 1.0, visualOnlyBias: 0, tableBonus: 4,
    typeBias: { signature: 0, date: 0, name: 0, initials: 0, designation: 0, company: 0, email: 0, witness: 0 },
  };

  function hasConsent() { try { return localStorage.getItem(CONSENT_KEY) === "true"; } catch (_) { return false; } }
  function setConsent(enabled) { try { localStorage.setItem(CONSENT_KEY, enabled ? "true" : "false"); } catch (_) {} }
  function loadDataset() { try { const p = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); return Array.isArray(p) ? p : []; } catch (_) { return []; } }
  function saveDataset(records) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(0, 500))); } catch (_) {} }

  function getCalibratedWeights() {
    const records = loadDataset();
    const weights = JSON.parse(JSON.stringify(DEFAULT_WEIGHTS));
    if (!records.length) return weights;
    const stats = {};
    let visualConfirm = 0, visualReject = 0;

    for (const r of records) {
      const t = r.groundTruthFieldType || r.modelPrediction?.type || "signature";
      if (!stats[t]) stats[t] = { tp: 0, fp: 0, fn: 0 };
      if (r.humanCorrection === "deleted_false_positive") { stats[t].fp++; if (r.modelPrediction?.isVisualOnly) visualReject++; }
      else if (r.humanCorrection === "added_missed") stats[t].fn++;
      else { stats[t].tp++; if (r.modelPrediction?.isVisualOnly) visualConfirm++; }
    }

    for (const [t, s] of Object.entries(stats)) {
      if (!(t in weights.typeBias)) continue;
      const total = s.tp + s.fp + s.fn;
      if (total < 3) continue;
      weights.typeBias[t] = Math.max(-10, Math.min(8, Math.round(((s.fn - s.fp) / total) * 14)));
    }
    if (visualConfirm + visualReject >= 3) {
      weights.visualOnlyBias = Math.max(-12, Math.min(8, Math.round(((visualConfirm - visualReject) / (visualConfirm + visualReject)) * 10)));
    }
    return weights;
  }

  function recordSessionFeedback({ docContext, pageDimensions, initialPredictions, finalFields }) {
    if (!hasConsent()) return { saved: 0, skippedNoConsent: true };
    const records = loadDataset();
    const finalById = new Map(finalFields.map((f) => [f.id, f]));
    const initById = new Map(initialPredictions.map((f) => [f.id, f]));
    let added = 0;

    for (const pred of initialPredictions) {
      const fin = finalById.get(pred.id);
      const pDim = pageDimensions?.[pred.page] || { width: 595, height: 842 };
      const predObj = { type: pred.type, x: pred.x, y: pred.y, width: pred.width, height: pred.height, confidence: pred.confidence, signer: pred.signer, isVisualOnly: !!pred.isVisualOnly };
      if (!fin) {
        records.unshift({ timestamp: new Date().toISOString(), documentType: docContext?.docType || "general", pageNumber: pred.page + 1, pageDimensions: pDim, extractedText: pred.sourceText || "", groundTruthFieldType: null, groundTruthCoordinates: null, assignedSigner: null, modelPrediction: predObj, humanCorrection: "deleted_false_positive" });
      } else {
        const moved = Math.abs(fin.x - pred.x) > 0.015 || Math.abs(fin.y - pred.y) > 0.015;
        const resized = Math.abs(fin.width - pred.width) > 0.02 || Math.abs(fin.height - pred.height) > 0.015;
        const correction = fin.type !== pred.type ? "retyped" : moved || resized ? "adjusted_coordinates" : fin.signer !== pred.signer ? "reassigned" : "confirmed";
        records.unshift({ timestamp: new Date().toISOString(), documentType: docContext?.docType || "general", pageNumber: fin.page + 1, pageDimensions: pDim, extractedText: pred.sourceText || "", groundTruthFieldType: fin.type, groundTruthCoordinates: { x: fin.x, y: fin.y, width: fin.width, height: fin.height }, assignedSigner: fin.signer, modelPrediction: predObj, humanCorrection: correction });
      }
      added++;
    }

    for (const fin of finalFields) {
      if (initById.has(fin.id)) continue;
      const pDim = pageDimensions?.[fin.page] || { width: 595, height: 842 };
      records.unshift({ timestamp: new Date().toISOString(), documentType: docContext?.docType || "general", pageNumber: fin.page + 1, pageDimensions: pDim, extractedText: fin.sourceText || "", groundTruthFieldType: fin.type, groundTruthCoordinates: { x: fin.x, y: fin.y, width: fin.width, height: fin.height }, assignedSigner: fin.signer, modelPrediction: null, humanCorrection: "added_missed" });
      added++;
    }

    saveDataset(records);
    return { saved: added, totalRecords: records.length, skippedNoConsent: false };
  }

  function evaluateAgainstGroundTruth(predictedFields, groundTruthFields, iouThreshold = 0.3) {
    let tp = 0, fp = 0, signerCorrect = 0, totalIou = 0;
    const matchedGt = new Set();
    const iouOf = (a, b) => {
      const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
      const x2 = Math.min(a.x + a.width, b.x + b.width), y2 = Math.min(a.y + a.height, b.y + b.height);
      if (x2 <= x1 || y2 <= y1) return 0;
      const inter = (x2 - x1) * (y2 - y1);
      const union = a.width * a.height + b.width * b.height - inter;
      return union > 0 ? inter / union : 0;
    };

    for (const p of predictedFields) {
      let bestIdx = -1, bestIou = 0;
      groundTruthFields.forEach((g, idx) => {
        if (matchedGt.has(idx) || g.page !== p.page || g.type !== p.type) return;
        const v = iouOf(p, g);
        if (v > bestIou) { bestIou = v; bestIdx = idx; }
      });
      if (bestIdx >= 0 && bestIou >= iouThreshold) {
        tp++; matchedGt.add(bestIdx); totalIou += bestIou;
        if (groundTruthFields[bestIdx].signer && p.signer === groundTruthFields[bestIdx].signer) signerCorrect++;
      } else fp++;
    }

    const fn = groundTruthFields.length - matchedGt.size;
    const precision = tp + fp > 0 ? tp / (tp + fp) : groundTruthFields.length === 0 ? 1 : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
    const gtPages = new Set(groundTruthFields.map((g) => g.page));
    const coveredPages = new Set(Array.from(matchedGt).map((idx) => groundTruthFields[idx].page));

    return {
      tp, fp, fn,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      avgPlacementIoU: tp > 0 ? Number((totalIou / tp).toFixed(4)) : 0,
      pageCoverage: Number((gtPages.size > 0 ? coveredPages.size / gtPages.size : 1).toFixed(4)),
      recipientAccuracy: tp > 0 ? Number((signerCorrect / tp).toFixed(4)) : 0,
      falsePositiveRate: tp + fp > 0 ? Number((fp / (tp + fp)).toFixed(4)) : 0,
    };
  }

  NS.TrainingPipeline = {
    hasConsent, setConsent, loadDataset, saveDataset,
    clearDataset() { try { localStorage.removeItem(STORAGE_KEY); } catch (_) {} },
    getCalibratedWeights, recordSessionFeedback, evaluateAgainstGroundTruth,
  };
})(typeof self !== "undefined" ? self : window);

(function (root) {
  "use strict";
  const isWorker = typeof WorkerGlobalScope !== "undefined" && typeof self !== "undefined" && self instanceof WorkerGlobalScope;

  if (isWorker && typeof importScripts === "function") {
    importScripts(
      "./text-normalizer.js", "./context-engine.js", "./signer-detector.js",
      "./signature-detector.js", "./date-detector.js", "./name-detector.js",
      "./initials-detector.js", "./extra-field-detector.js", "./confidence-engine.js",
      "./field-validator.js"
    );
  }

  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  function detectPageCandidates(normalized, totalPages, docContext, weights) {
    const signerCtx = NS.detectSignersForPage(normalized, docContext);
    const sigs = NS.detectSignatureFields(normalized, totalPages);
    const dates = NS.detectDateFields(normalized);
    const names = NS.detectNameFields(normalized);
    const initials = NS.detectInitialsFields(normalized);
    const extras = NS.detectExtraFields ? NS.detectExtraFields(normalized) : [];

    const combined = [...sigs, ...dates, ...names, ...initials, ...extras].map((cand) => {
      const assignment = NS.assignSignerToField(cand, signerCtx);
      return { ...cand, signer: assignment.signer, signerConfidence: assignment.signerConfidence, needsSignerAssignment: assignment.needsSignerAssignment };
    });

    return NS.scoreFields(combined, normalized, totalPages, weights);
  }

  NS.runDetectionPipeline = function runDetectionPipeline(extractedDoc, onProgress) {
    const { pages, totalPages, calibratedWeights } = extractedDoc;
    onProgress?.({ stage: "normalizing", message: `Understanding structure across ${totalPages} pages...`, progress: 0.68 });
    const normalizedPages = pages.map((p) => NS.normalizePageData(p));
    const normMap = new Map(normalizedPages.map((np) => [np.pageIndex, np]));
    const docContext = NS.analyzeDocumentContext(normalizedPages);

    onProgress?.({ stage: "detecting", message: `Scanning ${docContext.docTypeLabel} for signing fields...`, progress: 0.78 });
    const allScored = [];
    for (let i = 0; i < normalizedPages.length; i++) {
      allScored.push(...detectPageCandidates(normalizedPages[i], totalPages, docContext, calibratedWeights));
    }

    onProgress?.({ stage: "preparing", message: "Validating coordinates & deduplicating...", progress: 0.94 });
    const { fields, lowConfidenceFields } = NS.validateAndDeduplicate(allScored, normMap);
    return { fields, lowConfidenceFields, docContext };
  };

  NS.runDetectionPipelineAsync = async function runDetectionPipelineAsync(extractedDoc, onProgress, signal) {
    const { pages, totalPages, calibratedWeights } = extractedDoc;
    onProgress?.({ stage: "normalizing", message: `Understanding structure across ${totalPages} pages...`, progress: 0.68 });
    const normalizedPages = [];
    for (let i = 0; i < pages.length; i++) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      normalizedPages.push(NS.normalizePageData(pages[i]));
      if (i % 5 === 4) await new Promise((r) => setTimeout(r, 0));
    }
    const normMap = new Map(normalizedPages.map((np) => [np.pageIndex, np]));
    const docContext = NS.analyzeDocumentContext(normalizedPages);

    onProgress?.({ stage: "detecting", message: `Scanning ${docContext.docTypeLabel} for signing fields...`, progress: 0.78 });
    const allScored = [];
    for (let i = 0; i < normalizedPages.length; i++) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
      allScored.push(...detectPageCandidates(normalizedPages[i], totalPages, docContext, calibratedWeights));
      if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0));
    }
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    onProgress?.({ stage: "preparing", message: "Validating coordinates & deduplicating...", progress: 0.94 });
    const { fields, lowConfidenceFields } = NS.validateAndDeduplicate(allScored, normMap);
    return { fields, lowConfidenceFields, docContext };
  };

  if (isWorker) {
    self.onmessage = function (event) {
      const { type, payload } = event.data || {};
      if (type !== "analyze") return;
      try {
        const res = NS.runDetectionPipeline(payload, (progress) => self.postMessage({ type: "progress", payload: progress }));
        self.postMessage({ type: "result", payload: res });
      } catch (err) {
        self.postMessage({ type: "error", payload: { message: err?.message || "Document analysis failed." } });
      }
    };
  }
})(typeof self !== "undefined" ? self : window);

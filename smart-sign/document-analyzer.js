(function (root) {
  "use strict";
  const NS = (root.OpenSignSmartSign = root.OpenSignSmartSign || {});

  class DocumentAnalyzer {
    constructor() { this.abortController = null; this.worker = null; }
    cancel() { if (this.abortController) { this.abortController.abort(); this.abortController = null; } this.terminateWorker(); }
    terminateWorker() { if (this.worker) { this.worker.terminate(); this.worker = null; } }
    destroy() { this.cancel(); }
    canUseWorker() { const proto = window.location?.protocol || ""; return typeof Worker !== "undefined" && (proto === "http:" || proto === "https:"); }

    runWorkerDetection(extractedDoc, onProgress, signal) {
      return new Promise((resolve, reject) => {
        if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
        let worker;
        try { worker = new Worker("smart-sign/analysis-worker.js"); }
        catch (err) { return reject(Object.assign(err, { workerUnavailable: true })); }
        this.worker = worker;

        const onAbort = () => { this.terminateWorker(); reject(new DOMException("Aborted", "AbortError")); };
        signal?.addEventListener("abort", onAbort, { once: true });

        worker.onmessage = (e) => {
          const { type, payload } = e.data || {};
          if (type === "progress") onProgress?.(payload);
          else if (type === "result") { signal?.removeEventListener("abort", onAbort); this.terminateWorker(); resolve(payload); }
          else if (type === "error") { signal?.removeEventListener("abort", onAbort); this.terminateWorker(); reject(new Error(payload?.message || "Worker error.")); }
        };
        worker.onerror = (err) => { signal?.removeEventListener("abort", onAbort); this.terminateWorker(); reject(Object.assign(new Error(err.message || "Worker failed."), { workerUnavailable: true })); };
        worker.postMessage({ type: "analyze", payload: extractedDoc });
      });
    }

    async analyze(pdfBytes, { onProgress } = {}) {
      this.cancel();
      this.abortController = new AbortController();
      const { signal } = this.abortController;

      const extracted = await NS.extractDocumentPages(pdfBytes, { signal, onProgress });
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      extracted.calibratedWeights = NS.TrainingPipeline ? NS.TrainingPipeline.getCalibratedWeights() : null;

      let pipelineResult;
      if (this.canUseWorker()) {
        try { pipelineResult = await this.runWorkerDetection(extracted, onProgress, signal); }
        catch (err) {
          if (err?.name === "AbortError") throw err;
          if (err?.workerUnavailable) pipelineResult = await NS.runDetectionPipelineAsync(extracted, onProgress, signal);
          else throw err;
        }
      } else {
        pipelineResult = await NS.runDetectionPipelineAsync(extracted, onProgress, signal);
      }
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");

      const pageDimensions = extracted.pages.map((p) => ({ width: Math.round(p.width), height: Math.round(p.height) }));
      onProgress?.({ stage: "done", message: "Suggestions ready.", progress: 1 });
      return {
        fields: pipelineResult.fields || [],
        lowConfidenceFields: pipelineResult.lowConfidenceFields || [],
        docContext: pipelineResult.docContext || { docType: "general", docTypeLabel: "General Document", detectedParties: [] },
        totalPages: extracted.totalPages,
        pageDimensions,
        hadScannedPages: extracted.hadScannedPages,
        hadOcrErrors: extracted.hadOcrErrors,
      };
    }
  }

  NS.DocumentAnalyzer = DocumentAnalyzer;
})(typeof self !== "undefined" ? self : window);

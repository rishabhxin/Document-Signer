/**
 * Open Sign — Image Background Remover Web Worker
 * Runs foreground segmentation locally in the browser using ONNX Runtime Web
 * via @huggingface/transformers (v3.5.1, pinned).
 *
 * Self-hosting support:
 *   Set SELF_HOST_CONFIG.enabled = true after placing the runtime and ONNX model files
 *   under ./assets/runtime/ and ./assets/models/ (see README.md). When enabled,
 *   remote model downloads are completely disabled.
 */

const SELF_HOST_CONFIG = {
  enabled: false,
  transformersPath: './assets/runtime/transformers.min.js',
  wasmDir: './assets/runtime/',
  localModelPath: './assets/models/',
};

const PINNED_TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';

/**
 * Tested browser-compatible open-source foreground segmentation models
 * with verified commercial-friendly redistribution licenses.
 */
const MODELS = {
  birefnet: {
    id: 'onnx-community/BiRefNet-ONNX',
    localId: 'birefnet-onnx',
    label: 'BiRefNet ONNX (High Precision · General)',
    licence: 'MIT',
    dtypeWebGPU: 'fp32',
    dtypeWasm: 'q8',
  },
  ormbg: {
    id: 'onnx-community/ormbg-ONNX',
    localId: 'ormbg-onnx',
    label: 'ORMBG ONNX (Balanced · Products & Hair)',
    licence: 'Apache-2.0',
    dtypeWebGPU: 'fp32',
    dtypeWasm: 'q8',
  },
  modnet: {
    id: 'Xenova/modnet',
    localId: 'modnet',
    label: 'MODNet ONNX (Fast · Lightweight)',
    licence: 'Apache-2.0',
    dtypeWebGPU: 'fp32',
    dtypeWasm: 'q8',
  },
};

let tfModule = null;
let loadedKey = null;
let loadedDevice = null;
let segmenterPipeline = null;
let directModel = null;
let directProcessor = null;
let isBusy = false;

async function ensureRuntime() {
  if (tfModule) return tfModule;
  const modUrl = SELF_HOST_CONFIG.enabled ? SELF_HOST_CONFIG.transformersPath : PINNED_TRANSFORMERS_URL;
  tfModule = await import(modUrl);
  const { env } = tfModule;

  if (SELF_HOST_CONFIG.enabled) {
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = SELF_HOST_CONFIG.localModelPath;
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.wasmPaths = SELF_HOST_CONFIG.wasmDir;
    }
  } else {
    env.allowRemoteModels = true;
    env.allowLocalModels = false;
    env.useBrowserCache = true;
  }

  if (env.backends?.onnx?.wasm) {
    env.backends.onnx.wasm.proxy = false;
    const isIsolated = Boolean(self.crossOriginIsolated);
    env.backends.onnx.wasm.numThreads = isIsolated ? Math.min(4, Math.max(1, self.navigator?.hardwareConcurrency || 2)) : 1;
  }
  return tfModule;
}

async function hasWebGPUAdapter() {
  if (typeof navigator === 'undefined' || !navigator.gpu) return false;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    return Boolean(adapter);
  } catch (_) {
    return false;
  }
}

async function disposeSessions() {
  try { await segmenterPipeline?.dispose?.(); } catch (_) {}
  try { await directModel?.dispose?.(); } catch (_) {}
  segmenterPipeline = null;
  directModel = null;
  directProcessor = null;
  loadedKey = null;
  loadedDevice = null;
}

async function loadModel(modelKey, preferWebGPU, jobId) {
  const spec = MODELS[modelKey] || MODELS.ormbg;
  const modelRef = SELF_HOST_CONFIG.enabled ? spec.localId : spec.id;
  const canWebGPU = preferWebGPU ? await hasWebGPUAdapter() : false;
  const primaryDevice = canWebGPU ? 'webgpu' : 'wasm';

  if (loadedKey === modelKey && (segmenterPipeline || directModel)) {
    return { device: loadedDevice, spec };
  }

  await disposeSessions();
  const tf = await ensureRuntime();

  self.postMessage({
    type: 'status',
    jobId,
    state: 'loading-model',
    device: primaryDevice,
    modelLabel: spec.label,
    licence: spec.licence,
    message: SELF_HOST_CONFIG.enabled
      ? `Loading local ${spec.label} (${primaryDevice.toUpperCase()})…`
      : `Downloading ${spec.label} weights to browser cache (${primaryDevice.toUpperCase()}) — your image stays on your device.`,
  });

  const progress_callback = (info) => {
    if (!info) return;
    if (info.status === 'progress' && Number.isFinite(info.loaded) && Number.isFinite(info.total) && info.total > 0) {
      self.postMessage({
        type: 'download-progress',
        jobId,
        file: info.file || 'model.onnx',
        loaded: info.loaded,
        total: info.total,
      });
    } else if (info.status === 'ready') {
      self.postMessage({
        type: 'status',
        jobId,
        state: 'ready',
        device: loadedDevice || primaryDevice,
        modelLabel: spec.label,
        licence: spec.licence,
        message: 'Segmentation model ready.',
      });
    }
  };

  const tryDevice = async (device) => {
    const dtype = device === 'webgpu' ? spec.dtypeWebGPU : spec.dtypeWasm;
    try {
      segmenterPipeline = await tf.pipeline('background-removal', modelRef, {
        device,
        dtype,
        progress_callback,
      });
      loadedKey = modelKey;
      loadedDevice = device;
      return true;
    } catch (pipeErr) {
      try {
        directProcessor = await tf.AutoProcessor.from_pretrained(modelRef, { progress_callback });
        directModel = await tf.AutoModel.from_pretrained(modelRef, { device, dtype, progress_callback });
        loadedKey = modelKey;
        loadedDevice = device;
        return true;
      } catch (directErr) {
        if (device === 'webgpu') return false;
        throw directErr || pipeErr;
      }
    }
  };

  let ok = false;
  if (primaryDevice === 'webgpu') {
    ok = await tryDevice('webgpu');
    if (!ok) {
      self.postMessage({
        type: 'status',
        jobId,
        state: 'loading-model',
        device: 'wasm',
        modelLabel: spec.label,
        licence: spec.licence,
        message: 'WebGPU initialization unavailable for this model — falling back to WebAssembly…',
      });
      ok = await tryDevice('wasm');
    }
  } else {
    ok = await tryDevice('wasm');
  }

  if (!ok) {
    throw new Error(`Could not initialize ${spec.label} in this browser.`);
  }
  return { device: loadedDevice, spec };
}

async function runSegmentation({ rgbaBuffer, width, height, modelKey, preferWebGPU, jobId }) {
  const { device, spec } = await loadModel(modelKey, preferWebGPU, jobId);
  const tf = await ensureRuntime();

  self.postMessage({
    type: 'status',
    jobId,
    state: 'removing-background',
    device,
    modelLabel: spec.label,
    licence: spec.licence,
    message: `Running foreground segmentation locally (${device.toUpperCase()})…`,
  });

  const rgba = new Uint8ClampedArray(rgbaBuffer);
  const rawImg = new tf.RawImage(rgba, width, height, 4);

  let maskData = null;
  let maskW = width;
  let maskH = height;

  if (segmenterPipeline) {
    const outList = await segmenterPipeline(rawImg);
    const outImg = Array.isArray(outList) ? outList[0] : outList;
    if (!outImg || !outImg.data) throw new Error('Segmentation pipeline returned empty output.');
    maskW = outImg.width;
    maskH = outImg.height;
    const ch = outImg.channels || 4;
    maskData = new Uint8Array(maskW * maskH);
    if (ch >= 4) {
      for (let i = 0; i < maskW * maskH; i++) maskData[i] = outImg.data[i * ch + 3];
    } else {
      for (let i = 0; i < maskW * maskH; i++) maskData[i] = outImg.data[i * ch];
    }
  } else if (directModel && directProcessor) {
    const processed = await directProcessor(rawImg);
    const pv = processed.pixel_values;
    let outputs;
    try {
      outputs = await directModel({ input: pv });
    } catch (_) {
      outputs = await directModel({ pixel_values: pv });
    }
    const tensor = outputs.output || outputs.alphas || Object.values(outputs)[0];
    if (!tensor || !tensor.data) throw new Error('Model returned no alpha mask tensor.');
    const dims = tensor.dims || [];
    maskH = dims[dims.length - 2] || height;
    maskW = dims[dims.length - 1] || width;
    const raw = tensor.data;
    const n = maskW * maskH;
    let minV = Infinity, maxV = -Infinity;
    for (let i = 0; i < n; i++) {
      if (raw[i] < minV) minV = raw[i];
      if (raw[i] > maxV) maxV = raw[i];
    }
    maskData = new Uint8Array(n);
    const isLogits = minV < -0.05 || maxV > 1.05;
    const span = maxV - minV || 1;
    for (let i = 0; i < n; i++) {
      let p = raw[i];
      if (isLogits) p = 1 / (1 + Math.exp(-p));
      else if (maxV > 1) p = (p - minV) / span;
      maskData[i] = Math.max(0, Math.min(255, Math.round(p * 255)));
    }
    try { pv?.dispose?.(); } catch (_) {}
    try { tensor?.dispose?.(); } catch (_) {}
  }

  return { maskData, maskW, maskH, device, modelLabel: spec.label, licence: spec.licence };
}

self.addEventListener('message', async (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'dispose') {
    await disposeSessions();
    self.postMessage({ type: 'disposed' });
    return;
  }
  if (msg.type !== 'segment') return;
  if (isBusy) {
    self.postMessage({ type: 'error', jobId: msg.jobId, error: 'A segmentation job is already running.' });
    return;
  }
  isBusy = true;
  const t0 = performance.now();
  try {
    const res = await runSegmentation(msg);
    self.postMessage(
      {
        type: 'result',
        jobId: msg.jobId,
        maskBuffer: res.maskData.buffer,
        maskWidth: res.maskW,
        maskHeight: res.maskH,
        device: res.device,
        modelLabel: res.modelLabel,
        licence: res.licence,
        elapsedMs: Math.round(performance.now() - t0),
      },
      [res.maskData.buffer]
    );
  } catch (err) {
    self.postMessage({
      type: 'error',
      jobId: msg.jobId,
      error: err?.message || 'Local AI inference failed. Check network access for first-time model download or switch to MODNet.',
    });
  } finally {
    isBusy = false;
  }
});

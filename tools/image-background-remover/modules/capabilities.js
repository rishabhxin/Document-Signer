(function (root) {
  'use strict';

  const BGR = (root.OpenSignBGR = root.OpenSignBGR || {});

  const SUPPORTED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const SUPPORTED_EXT = new Set(['jpg', 'jpeg', 'png', 'webp']);

  async function detectCapabilities() {
    let webgpu = false;
    if (typeof navigator !== 'undefined' && navigator.gpu) {
      try {
        const adapter = await navigator.gpu.requestAdapter();
        webgpu = Boolean(adapter);
      } catch (_) {
        webgpu = false;
      }
    }

    const wasm = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
    const worker = typeof Worker === 'function';
    const deviceMemory = Number(navigator.deviceMemory) || 4;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '') || (window.innerWidth <= 767);

    let webpExport = false;
    try {
      const c = document.createElement('canvas');
      c.width = 2; c.height = 2;
      webpExport = c.toDataURL('image/webp').startsWith('data:image/webp');
    } catch (_) {
      webpExport = false;
    }

    // Sensible soft recommendation thresholds (never arbitrary hard rejections for valid photos!)
    const softMaxPixels = isMobile || deviceMemory <= 2 ? 8_000_000 : 18_000_000;
    const softMaxEdge = isMobile || deviceMemory <= 2 ? 2560 : 4096;
    const defaultModel = 'ormbg';

    return {
      webgpu,
      wasm,
      worker,
      webpExport,
      deviceMemory,
      isMobile,
      softMaxPixels,
      softMaxEdge,
      defaultModel,
      executionLabel: webgpu ? 'WebGPU' : (wasm ? 'WebAssembly' : 'Unsupported'),
    };
  }

  /**
   * Validate file MIME/extension + magic bytes to prevent accepting corrupted or disguised files.
   */
  async function validateImageFile(file) {
    if (!file || !(file instanceof Blob)) {
      throw new Error('No image file was provided.');
    }
    if (file.size === 0) {
      throw new Error('This file is empty (0 bytes).');
    }
    if (file.size > 25 * 1024 * 1024) throw new Error('Please choose an image no larger than 25 MB.');
    const name = file.name || 'image.png';
    const ext = (name.split('.').pop() || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();

    if (!SUPPORTED_MIME.has(mime) && !SUPPORTED_EXT.has(ext)) {
      throw new Error(`Unsupported file format "${ext || mime || 'unknown'}". Please upload a JPG, PNG, or WebP image.`);
    }

    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const isJpeg = header[0] === 0xFF && header[1] === 0xD8 && header[2] === 0xFF;
    const isPng = header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4E && header[3] === 0x47;
    const isWebp =
      header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46 &&
      header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50;

    if (!isJpeg && !isPng && !isWebp) {
      throw new Error('This file does not appear to be a valid JPG, PNG, or WebP image (corrupted or unsupported signature).');
    }

    return {
      name,
      size: file.size,
      detectedFormat: isPng ? 'PNG' : isWebp ? 'WebP' : 'JPG',
    };
  }

  /**
   * Decode image safely with EXIF orientation respected (createImageBitmap fallback to HTMLImageElement).
   */
  async function decodeImageFile(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        return {
          width: bitmap.width,
          height: bitmap.height,
          source: bitmap,
          dispose: () => { try { bitmap.close(); } catch (_) {} },
        };
      } catch (_) {}
    }

    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve({
          width: img.naturalWidth,
          height: img.naturalHeight,
          source: img,
          dispose: () => { img.src = ''; },
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Could not decode this image. The file may be corrupted.'));
      };
      img.src = url;
    });
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  /**
   * Tracks temporary object URLs and decoded bitmaps for guaranteed memory cleanup.
   */
  class ResourceTracker {
    constructor() {
      this.urls = new Set();
      this.disposables = new Set();
    }
    trackUrl(url) {
      if (url) this.urls.add(url);
      return url;
    }
    revokeUrl(url) {
      if (!url) return;
      try { URL.revokeObjectURL(url); } catch (_) {}
      this.urls.delete(url);
    }
    trackDisposable(fn) {
      if (typeof fn === 'function') this.disposables.add(fn);
    }
    releaseAll() {
      this.urls.forEach((u) => { try { URL.revokeObjectURL(u); } catch (_) {} });
      this.urls.clear();
      this.disposables.forEach((fn) => { try { fn(); } catch (_) {} });
      this.disposables.clear();
    }
  }

  BGR.Capabilities = {
    detectCapabilities,
    validateImageFile,
    decodeImageFile,
    formatBytes,
    ResourceTracker,
  };
})(typeof window !== 'undefined' ? window : globalThis);

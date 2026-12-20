# Open Sign — Image Background Remover (`/tools/image-background-remover/`)

Browser-based AI foreground segmentation and background replacement tool integrated into the Open Sign platform.

## File Structure

- `index.html` — Semantic Open Sign utility page reusing global header, brand stripe, mega menu, footer, and PDF Merger layout patterns.
- `style.css` — Scoped `.bgr-*` tool styles referencing Open Sign shared CSS tokens (`../../style.css`, `../../signature-generator.css`).
- `script.js` — Client-side controller: file/clipboard validation (25 MB configurable limit + magic-byte check), 10-state machine (`empty`, `decoding`, `loading-model`, `ready`, `removing-background`, `refining`, `success`, `exporting`, `cancelled`, `error`), cancellation via worker termination/restart, non-destructive alpha mask engine, brush editing, edge refinement, background compositing, and PNG/WebP/JPEG export.
- `background-worker.js` — Dedicated ES Module Web Worker executing ONNX Runtime Web inference via pinned `@huggingface/transformers@3.5.1` (WebGPU with automatic WebAssembly fallback).
- `assets/images/` — Open Graph preview (`og-bg-remover.png`) and Open Sign brand-consistent use-case SVG illustrations.
- `assets/models/` & `assets/runtime/` — Self-hosting directories and pinned setup instructions.

## Pinned Dependencies & Licenses

| Component | Version / Model ID | License | Purpose |
| :--- | :--- | :--- | :--- |
| **Transformers.js** | `@huggingface/transformers@3.5.1` | Apache-2.0 | Browser ONNX model loading, preprocessing & pipeline orchestration |
| **ONNX Runtime Web** | Bundled with Transformers.js v3 | MIT | WebGPU & WebAssembly neural inference |
| **BiRefNet ONNX** | `onnx-community/BiRefNet-ONNX` | MIT | High-precision general-purpose foreground segmentation |
| **ORMBG ONNX** | `onnx-community/ormbg-ONNX` | Apache-2.0 | Balanced product, portrait & hair segmentation |
| **MODNet ONNX** | `Xenova/modnet` | Apache-2.0 | Lightweight fast portrait/foreground matting for mobile & lower-RAM devices |

## Hosting & Optional Self-Hosting Setup

1. Serve Open Sign over **HTTPS** (required for WebGPU, Clipboard API, and browser Cache API).
2. By default, `background-worker.js` loads pinned runtime/model files on first use and caches them in the browser Cache API while user images remain strictly in local browser memory (zero image uploads).
3. To self-host model and WASM files for fully air-gapped or zero-CDN deployment:
   - Place `transformers.min.js` and ONNX Runtime Web `.wasm` binaries in `assets/runtime/`.
   - Place downloaded ONNX model directories (`birefnet-onnx/`, `ormbg-onnx/`, `modnet/`) in `assets/models/`.
   - Set `SELF_HOST_CONFIG.enabled = true` in `background-worker.js`. This sets `env.allowRemoteModels = false`.
4. Optional multi-threaded WASM headers (if desired on `/tools/image-background-remover/`):
   - `Cross-Origin-Opener-Policy: same-origin`
   - `Cross-Origin-Embedder-Policy: credentialless`
   - Note: `background-worker.js` automatically detects `self.crossOriginIsolated` and safely runs single-threaded WASM when those headers are not present so third-party embeds/fonts on the rest of Open Sign are unaffected.

# Open Sign — Image Background Remover

This replaces the previous tool at `/tools/image-background-remover`. It is a
static HTML, CSS and vanilla JavaScript application that uses Open Sign's
existing shared navigation, footer, stylesheet and colour/font tokens.

## Run locally

Extract the ZIP. Open a terminal in the **OpenSign** directory (the one containing
`index.html`, `style.css`, `navigation/` and `tools/`), then run:

    python -m http.server 8000

Open http://localhost:8000/tools/image-background-remover/ in a modern browser.
Do not open the HTML using a file:// URL: module workers and WASM assets must
be served over HTTP(S). No npm installation, API key, server-side image
processing or external AI service is required.

## Deploy

Deploy the complete OpenSign directory to your existing static host. The
original Vercel rewrites already serve both /tools/image-background-remover
and /tools/image-background-remover/. Keep the worker, runtime, font and model
directories together with the tool. The server must return .js/.mjs as
JavaScript, .wasm as application/wasm and .onnx as binary data. HTTPS is
required for WebGPU on non-localhost hosts. No global cross-origin isolation
headers are required: the worker uses a single WASM thread unless already
cross-origin isolated. Existing project API routes and site configuration
are otherwise unchanged.

## Usage

- Automatic / General: ORMBG, for general subjects such as products and people.
- Portraits: MODNet, a lighter portrait-specific model. Not intended for every
  kind of object.
- Manual: edit the original opacity using Erase and Restore, without AI.
- Upload, drag and drop, or paste JPEG, PNG or WebP (up to 25 MB).
- Use Original, Removed BG and Before/After, and compare with drag or arrow keys.
- Erase/Restore modifies an independent mask; Undo/Redo and Reset Mask preserve
  the original image. Edge controls adjust opacity and edge softness.
- Transparent, colours/HEX and custom local background images are supported.
- PNG is the default; WebP is available if the browser can encode it, and JPG
  is flattened onto a solid background. Export dimensions default to the
  current working image, and can be changed in the Export tab.
- The editor explicitly offers a scaled working copy when memory limits are
  reached. It never silently reduces the source resolution.
- Cancel an in-progress job, retry or switch models. A new image clears the old
  image data; the AI model may be retained in memory for the next image.
  Model results depend on the subject, lighting, edge detail and device.

Files and decoded pixels are never sent to a third-party or server API. Model
and runtime binaries are downloaded from this same static site and run locally
in a module Web Worker. They are bundled here; once the site is served, external
network connections are unnecessary for the tool. Reloading a site without
connectivity still depends on the host/browser cache.

## Dependency versions and licenses

- Transformers.js 3.5.1 (Apache-2.0), from the official npm distribution:
  https://www.npmjs.com/package/@huggingface/transformers/v/3.5.1
- Its bundled ONNX Runtime Web 1.22.0-dev.20250409-89f8206ba4 (MIT), with
  upstream notices included under runtime/.
- ORMBG quantized ONNX (Apache-2.0):
  https://huggingface.co/onnx-community/ormbg-ONNX
- MODNet quantized ONNX (Apache-2.0):
  https://huggingface.co/Xenova/modnet
- Plus Jakarta Sans variable font (SIL OFL 1.1), from Fontsource package
  @fontsource-variable/plus-jakarta-sans 5.2.8 (normal weights).
  Existing Open Sign Metropolis fallback remains unchanged.

Original model cards and license text are included with the binaries. The
bundled runtime and models are checksum-pinned in SHA256SUMS.txt. Review the
corresponding upstream licenses when redistributing modifications.

## Verification

The implementation was exercised in Chromium headless with real WASM model
execution and a 1024 × 683 photographic test image, not mocked predictions.
Both model modes ran locally, and exported PNG files were decoded to check
actual transparency. White and custom image compositing, brush erase, undo,
redo, reset, JPG/WebP resizing, invalid-file validation, mobile layout and
zero outbound requests from the tool were checked. GPU/multithread execution,
other browser engines, and a broad production image dataset still need
cross-device testing. Performance varies substantially across devices.

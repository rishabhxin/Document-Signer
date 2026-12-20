/** Open Sign — browser-only AI foreground segmentation. All model/runtime assets are local.
 * Models: ORMBG (general) and MODNet (portraits); Apache-2.0 model repositories.
 * Transformers.js v3.5.1, ONNX Runtime Web pinned by the bundled distribution.
 */
const base = new URL('../', import.meta.url);
const SPECS = {
  ormbg: { id: 'onnx-community/ormbg-ONNX', label: 'ORMBG · general images' },
  modnet: { id: 'Xenova/modnet', label: 'MODNet · portraits' },
};
let tf, session, loadedKey, loadedDevice, busy = false;
function status(jobId, stage, message, extra = {}) {
  self.postMessage({type:'status',jobId,stage,message,...extra});
}
async function loadRuntime() {
  if (tf) return tf;
  const module = await import(new URL('runtime/transformers.min.js', base).href);
  module.env.allowRemoteModels = false;
  module.env.allowLocalModels = true;
  module.env.localModelPath = new URL('models/',base).href;
  module.env.useBrowserCache = true;
  const wasm = module.env.backends.onnx.wasm;
  wasm.wasmPaths = new URL('runtime/',base).href;
  wasm.proxy = false;
  // Multi-threaded WASM requires cross-origin isolation; single-thread works on ordinary static hosting.
  wasm.numThreads = self.crossOriginIsolated ? Math.min(4,navigator.hardwareConcurrency || 2) : 1;
  tf = module;
  return tf;
}
async function dispose() {
  try { await session?.dispose?.(); } catch (_) {}
  session = null; loadedKey = null; loadedDevice = null;
}
async function load(key, device, jobId) {
  if (session && key === loadedKey && device === loadedDevice) return session;
  await dispose();
  const lib = await loadRuntime();
  status(jobId,'loading-model','Loading the local AI model…',{device,modelLabel:SPECS[key].label});
  session = await lib.pipeline('image-segmentation', SPECS[key].id,{
    device, dtype:'q8',
    progress_callback(p) {
      if (p?.status === 'progress' && p.total > 0) {
        self.postMessage({type:'download-progress',jobId,file:p.file || 'model',loaded:p.loaded,total:p.total});
      }
    }
  });
  loadedKey = key; loadedDevice = device;
  return session;
}
async function run(msg,device,key) {
  const pipe=await load(key,device,msg.jobId);
  status(msg.jobId,'removing','Finding the foreground and refining transparency…',{device,modelLabel:SPECS[key].label});
  const raw = new tf.RawImage(new Uint8ClampedArray(msg.rgbaBuffer),msg.width,msg.height,4);
  // ImageSegmentationPipeline returns the model's continuous grayscale probability mask.
  // Use it directly, avoiding alpha overwrites or binary thresholding.
  const outputs = await pipe(raw.rgb());
  const m=outputs?.[0]?.mask;
  if (!m || !m.data || !m.width || !m.height) throw Error('The AI model returned no foreground mask.');
  const channels=m.channels || 1;
  const mask=new Uint8Array(m.width*m.height);
  for(let i=0;i<mask.length;i++) {const v=m.data[i*channels];mask[i]=v>=253?255:v<=1?0:v;}
  return {mask, width:m.width,height:m.height,device};
}
self.addEventListener('message',async ({data:msg})=>{
  if(msg?.type!=='segment'||busy)return;
  busy=true;
  const started=performance.now();
  const key=SPECS[msg.modelKey]?msg.modelKey:'ormbg';
  try {
    let result;
    if(msg.preferWebGPU && navigator.gpu) {
      try { result=await run(msg,'webgpu',key); }
      catch(e) {
        await dispose();
        status(msg.jobId,'loading-model','GPU execution unavailable. Switching to WebAssembly…',{device:'wasm'});
      }
    }
    if(!result) result=await run(msg,'wasm',key);
    self.postMessage({type:'result',jobId:msg.jobId,
      maskBuffer:result.mask.buffer,maskWidth:result.width,maskHeight:result.height,
      device:result.device,modelLabel:SPECS[key].label,licence:'Apache-2.0',
      elapsedMs:Math.round(performance.now()-started)},[result.mask.buffer]);
  } catch(e) {
    await dispose();
    self.postMessage({type:'error',jobId:msg.jobId,error:e?.message || 'Local inference failed.'});
  } finally {busy=false;}
});

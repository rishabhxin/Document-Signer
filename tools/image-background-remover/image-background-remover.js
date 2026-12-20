/* Open Sign Image Background Remover — all image data remains in browser memory. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const B = window.OpenSignBGR;
  const engine = new B.MaskEngine();
  const scriptUrl = document.currentScript.src;
  const modelURL = new URL('worker/bg-remover.worker.js', scriptUrl);
  const resources = new B.Capabilities.ResourceTracker();
  const defaults = () => ({type:'transparent',color:'#FFFFFF',fit:'cover',scale:1,offsetX:0,offsetY:0,image:null,jpgFallbackColor:'#FFFFFF'});
  const state = {
    caps:null,worker:null,job:0,upload:0,pending:false,busy:false,exporting:false,
    mode:'ormbg',original:null,pixels:null,subject:null,name:'',size:0,w:0,h:0,
    view:'original',split:50,zoom:1,fit:1,panX:0,panY:0,tool:'view',brush:32,soft:35,
    overlay:false,tab:'bg',bg:defaults(),format:'png',quality:.92
  };
  const query=(selector)=>Array.from(document.querySelectorAll(selector));
  const bind=(id,event,fn)=>$(id)?.addEventListener(event,fn);
  const show=(id,yes)=>{if($(id))$(id).hidden=!yes;};
  let toastTimer,renderFrame=0,timeoutTimer;
  function toast(message) {
    const el=$('bgrToast'); el.textContent=message;el.classList.add('show');
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3000);
  }
  function banner(message,kind='error',actions=[]) {
    const el=$('bgrBanner');el.className='bgr-banner is-'+kind;el.replaceChildren();
    const txt=document.createElement('span');txt.textContent=message;el.append(txt);
    const row=document.createElement('div');row.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
    for(const [label,run,primary] of actions){
      const b=document.createElement('button');b.type='button';b.className='bgr-btn bgr-btn-sm'+(primary?' bgr-btn-primary':'');b.textContent=label;b.onclick=run;row.append(b);
    }
    el.append(row);el.hidden=false;
  }
  const hideBanner=()=>show('bgrBanner',false);
  function status(text){$('bgrStatusText').textContent=text;}
  function stopWorker(){
    state.job++;clearTimeout(timeoutTimer);state.worker?.terminate();state.worker=null;
  }
  function progress(title,text,loaded,total){
    show('bgrProcOverlay',true);$('bgrProcTitle').textContent=title;$('bgrProcMsg').textContent=text;
    const fill=$('bgrProgFill');
    const measured=Number.isFinite(loaded)&&Number.isFinite(total)&&total>0;
    fill.classList.toggle('is-indeterminate',!measured);
    fill.style.width=measured?Math.min(100,Math.round(loaded/total*100))+'%':'';
    $('bgrProgDetail').textContent=measured?B.Capabilities.formatBytes(loaded)+' / '+B.Capabilities.formatBytes(total)+' ('+Math.min(100,Math.round(loaded/total*100))+'%)':'This runs on your device.';
  }
  function syncBusy(){
    const locked=state.busy||state.pending;
    const ready=!!engine.refinedMask&&!locked;
    $('bgrSidePanel').inert=!ready;
    document.querySelector('.bgr-canvas-bar').inert=locked;
    $('bgrViewport').setAttribute('aria-busy',String(locked));
    for(const id of ['bgrDownloadBtn','bgrTopDownloadBtn']) $(id).disabled=!ready||state.exporting;
    $('bgrReprocessBtn').disabled=locked;
    $('bgrUploadBtn').disabled=state.pending;
    $('bgrUndoBtn').disabled=!ready||!engine.canUndo();
    $('bgrRedoBtn').disabled=!ready||!engine.canRedo();
  }
  function processingFailed(message,cancelled=false){
    stopWorker();state.busy=false;show('bgrProcOverlay',false);syncBusy();
    status(cancelled?'Processing cancelled':'Automatic removal failed');
    banner(message,'error',[
      ['Retry AI',()=>{if(state.mode==='manual')state.mode='ormbg';startRemoval();},true],
      ['Try portrait mode',()=>{state.mode='modnet';startRemoval();}],
      ['Edit manually',()=>{state.mode='manual';startRemoval();}]
    ]);
  }
  function getWorker(){
    if(state.worker)return state.worker;
    const w=new Worker(modelURL,{type:'module'});
    w.onmessage=({data:m})=>{
      if(w!==state.worker||m.jobId!==state.job||!state.busy)return;
      if(m.type==='status'){
        if(m.device)$('bgrRuntimeChip').textContent=m.device.toUpperCase()+' · Local AI';
        progress(m.stage==='removing'?'Removing background':'Loading AI model',m.message||'Processing the image…');
      }else if(m.type==='download-progress'){
        progress('Loading AI model','Loading '+m.file+'…',m.loaded,m.total);
      }else if(m.type==='result'){
        const job=state.job;
        progress('Refining edges','Creating the full-resolution transparency mask…');
        requestAnimationFrame(()=>{
          if(job!==state.job||!state.original)return;
          try{
            const mask=new Uint8Array(m.maskBuffer);
            if(mask.length!==m.maskWidth*m.maskHeight)throw Error('Invalid AI mask.');
            applyMask(mask,m.maskWidth,m.maskHeight,'Ready · '+m.modelLabel+' · '+m.device.toUpperCase()+' · '+(m.elapsedMs/1000).toFixed(1)+'s');
            let max=0,min=255;
            for(const a of mask){if(a>max)max=a;if(a<min)min=a;}
            if(max<20||min>235){banner('The model could not find a clear foreground in this image. Try the other model or refine the mask using Erase and Restore.','warn');}
            else toast('Background removed on your device.');
          }catch(e){processingFailed(e.message);}
        });
      }else if(m.type==='error'){processingFailed(m.error||'The AI model could not process this image.');}
    };
    w.onerror=e=>{if(state.worker===w)processingFailed(e.message||'Unable to start the local AI worker.');};
    w.onmessageerror=()=>{if(state.worker===w)processingFailed('The worker returned an unreadable result.');};
    state.worker=w;
    return w;
  }
  function applyMask(mask,mw,mh,label){
    clearTimeout(timeoutTimer);
    engine.initFromAiMask(mask,mw,mh,state.w,state.h,state.bg);
    state.busy=false;state.view='result';state.tool='view';state.tab='bg';
    show('bgrProcOverlay',false);hideBanner();status(label);
    rebuild();sync();syncBusy();
  }
  function startRemoval(){
    if(!state.original||state.busy||state.pending)return;
    hideBanner();
    $('bgrModelSelect').value=state.mode;syncSelectLabels();
    if(state.mode==='manual'){
      applyMask(new Uint8Array([255]),1,1,'Manual editing · use Erase and Restore');
      $('bgrRuntimeChip').textContent='Manual editing';state.tab='refine';state.tool='erase';sync();
      return;
    }
    if(!state.caps?.wasm||!state.caps?.worker){processingFailed('This browser cannot run local AI models. Manual mode is available.');return;}
    state.busy=true;state.job++;syncBusy();status('Processing image…');progress('Preparing image','Preparing the local AI worker…');
    try{
      const limit=state.mode==='modnet'?768:1024;
      const scale=Math.min(1,limit/Math.max(state.w,state.h));
      const w=Math.max(1,Math.round(state.w*scale)),h=Math.max(1,Math.round(state.h*scale));
      const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;
      const ctx=tmp.getContext('2d',{willReadFrequently:true});ctx.drawImage(state.original,0,0,w,h);
      const pixels=ctx.getImageData(0,0,w,h).data;tmp.width=tmp.height=0;
      const worker=getWorker(),job=state.job;
      worker.postMessage({type:'segment',jobId:job,rgbaBuffer:pixels.buffer,width:w,height:h,modelKey:state.mode,preferWebGPU:state.caps.webgpu},[pixels.buffer]);
      clearTimeout(timeoutTimer);
      timeoutTimer=setTimeout(()=>{if(state.busy&&state.job===job)processingFailed('Processing took too long. Try portrait mode or manual editing.');},240000);
    }catch(e){processingFailed(e.message);}
  }
  function release(){
    engine.clear();resources.releaseAll();cancelAnimationFrame(renderFrame);renderFrame=0;
    for(const c of [state.original,state.subject])if(c)c.width=c.height=0;
    state.original=null;state.subject=null;state.pixels=null;state.bg=defaults();
    $('bgrMainCanvas').width=$('bgrMainCanvas').height=0;
  }
  async function loadImage(file,scaleLimit=null){
    if(!file)return;
    const upload=++state.upload;state.pending=true;syncBusy();hideBanner();
    let decoded;
    try{
      const meta=await B.Capabilities.validateImageFile(file);
      decoded=await B.Capabilities.decodeImageFile(file);
      if(upload!==state.upload)return;
      const ow=decoded.width,oh=decoded.height;
      if(!ow||!oh||ow*oh>64_000_000||Math.max(ow,oh)>16384)throw Error('Image exceeds the safe decoding limit. Resize before uploading.');
      const hard=ow*oh>16_000_000||Math.max(ow,oh)>8192;
      const large=hard||ow*oh>state.caps.softMaxPixels||Math.max(ow,oh)>state.caps.softMaxEdge;
      if(large&&scaleLimit===null){
        state.pending=false;syncBusy();
        const actions=[['Use safe 2048 px copy',()=>loadImage(file,2048),true]];
        if(!hard)actions.push(['Keep original size',()=>loadImage(file,Infinity)]);
        actions.push(['Cancel',hideBanner]);
        banner('Large image: '+ow+' × '+oh+' pixels. '+(hard?'A smaller working copy is required for safe browser memory.':'Choose a smaller working copy or keep the original resolution.'),'warn',actions);
        return;
      }
      const sc=Number.isFinite(scaleLimit)?Math.min(1,scaleLimit/Math.max(ow,oh)):1;
      const w=Math.max(1,Math.round(ow*sc)),h=Math.max(1,Math.round(oh*sc));
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(decoded.source,0,0,w,h);
      const px=ctx.getImageData(0,0,w,h).data;
      if(state.busy)stopWorker();
      state.busy=false;release();
      Object.assign(state,{original:canvas,pixels:px,w,h,name:meta.name,size:meta.size,
        mode:$('bgrModelSelect').value,view:'original',split:50,tool:'view',tab:'bg',bg:defaults(),
        overlay:false,brush:32,soft:35,format:'png',quality:.92});
      $('bgrExportFmt').value='png';$('bgrExportQuality').value=92;$('bgrExportQualityVal').textContent='92%';
      $('bgrLockRatio').checked=true;$('bgrMaskOverlayChk').checked=false;
      $('bgrBrushSize').value=32;$('bgrBrushSizeVal').textContent='32 px';$('bgrBrushSoft').value=35;$('bgrBrushSoftVal').textContent='35%';
      $('bgrExportW').value=w;$('bgrExportH').value=h;exportInfo();
      $('bgrFileInfo').textContent=meta.name+' · '+w+' × '+h+' px'+(sc<1?' (scaled from '+ow+' × '+oh+')':'')+' · '+B.Capabilities.formatBytes(meta.size);
      show('bgrUploadStage',false);show('bgrWorkspace',true);show('bgrSubbar',true);
      show('bgrReplaceBtn',true);show('bgrResetBtn',true);show('bgrReprocessBtn',true);
      show('bgrMobBar',false);show('bgrProcOverlay',false);
      state.pending=false;sync();fit();syncBusy();
      startRemoval();
    }catch(e){if(upload===state.upload){banner(e.message||'Unable to decode image.');}}
    finally{decoded?.dispose();if(upload===state.upload){state.pending=false;syncBusy();}}
  }
  function reset(){
    state.upload++;state.pending=false;if(state.busy)stopWorker();state.busy=false;clearTimeout(toastTimer);$('bgrToast').classList.remove('show');
    release();show('bgrProcOverlay',false);hideBanner();show('bgrWorkspace',false);show('bgrSubbar',false);show('bgrUploadStage',true);show('bgrMobBar',false);
    syncBusy();$('bgrUploadBtn').focus();window.scrollTo({top:0,behavior:'instant'});
  }
  function rebuild(){
    if(!state.original||!engine.refinedMask)return;
    state.subject=B.Compositor.buildSubjectCanvas(state.pixels,engine.refinedMask,state.w,state.h,state.subject);
    render();
  }
  function render(){
    if(!state.original)return;
    B.Compositor.renderComposite($('bgrMainCanvas'),{
      origCanvas:state.original,subjectCanvas:state.subject,mask:engine.refinedMask,
      bgState:state.bg,bgImageEl:state.bg.image,viewMode:state.view,splitPct:state.split,showMaskOverlay:state.overlay
    });
    const holder=$('bgrCanvasHolder');
    holder.style.width=state.w+'px';holder.style.height=state.h+'px';
    holder.style.transform='translate('+state.panX+'px,'+state.panY+'px) scale('+state.zoom+')';
    const split=state.view==='split'&&!!state.subject;
    show('bgrSplitLine',split);show('bgrSplitTags',split);
    $('bgrSplitLine').style.left=state.split+'%';
    $('bgrSplitLine').setAttribute('aria-valuenow',String(Math.round(state.split)));
    $('bgrZoomLbl').textContent=Math.round(state.zoom*100)+'%';
  }
  function deferredRender(rebuildNeeded=false){
    cancelAnimationFrame(renderFrame);
    renderFrame=requestAnimationFrame(()=>{renderFrame=0;if(rebuildNeeded)rebuild();else render();});
  }
  function fit(){
    if(!state.original)return;
    const vp=$('bgrViewport'),pad=innerWidth<768?20:40;
    state.fit=Math.min(1,Math.max(60,vp.clientWidth-pad)/state.w,Math.max(60,vp.clientHeight-pad)/state.h);
    state.zoom=state.fit;state.panX=state.panY=0;render();
  }
  function zoom(factor){state.zoom=Math.min(4,Math.max(state.fit/4,state.zoom*factor));render();}
  function pressed(selector,attribute,value){
    for(const b of query(selector)){const active=b.dataset[attribute]===value;b.classList.toggle('is-active',active);b.setAttribute('aria-pressed',String(active));}
  }
  function syncSelectLabels(){
    for(const select of query('select.bgr-select')){
      const label=select.parentElement.querySelector('.bgr-select-label');
      if(label)label.textContent=select.selectedOptions[0]?.textContent||'';
    }
  }
  function installSelectLabels(){
    for(const select of query('select.bgr-select')){
      const wrap=document.createElement('div');wrap.className='bgr-select-wrap';
      select.before(wrap);wrap.append(select);
      const label=document.createElement('span');label.className='bgr-select-label';label.setAttribute('aria-hidden','true');wrap.append(label);
      select.addEventListener('change',syncSelectLabels);select.addEventListener('input',syncSelectLabels);
    }
    syncSelectLabels();
  }
  function sync(){
    pressed('[data-view-mode]','viewMode',state.view);pressed('[data-tool]','tool',state.tool);pressed('[data-ptab]','ptab',state.tab);
    for(const el of query('[data-panel-sec]'))el.hidden=el.dataset.panelSec!==state.tab;
    for(const b of query('[data-bg-preset]')){
      const active=state.bg.type===b.dataset.bgType&&(state.bg.type==='transparent'||state.bg.color.toUpperCase()===b.dataset.bgColor?.toUpperCase());
      b.classList.toggle('is-active',active);b.setAttribute('aria-pressed',String(active));
    }
    show('bgrBgImgControls',state.bg.type==='image'&&!!state.bg.image);
    $('bgrBgFitSel').value=state.bg.fit;$('bgrBgScale').value=state.bg.scale;$('bgrBgScaleVal').textContent=Math.round(state.bg.scale*100)+'%';
    $('bgrBgOffX').value=state.bg.offsetX;$('bgrBgOffY').value=state.bg.offsetY;$('bgrCustomColor').value=state.bg.color;
    if(document.activeElement!==$('bgrHexColor')){$('bgrHexColor').value=state.bg.color;$('bgrHexColor').removeAttribute('aria-invalid');}
    for(const [range,val,key,suffix] of [['bgrSmoothRange','bgrSmoothVal','smooth',''],['bgrFeatherRange','bgrFeatherVal','feather',' px'],['bgrExpandRange','bgrExpandVal','expand',' px'],['bgrThresholdRange','bgrThresholdVal','threshold','%']]){
      const n=engine.edge[key]||0;$(range).value=n;$(val).textContent=n+suffix;
    }
    show('bgrQualityWrap',state.format!=='png');show('bgrJpgNote',state.format==='jpg'&&state.bg.type==='transparent');
    const brush=state.tool==='erase'||state.tool==='restore';
    $('bgrViewport').style.cursor=brush?'crosshair':state.tool==='pan'?'grab':'default';
    if(!brush)show('bgrBrushRing',false);
    syncSelectLabels();syncBusy();
  }
  function commit(){engine.pushHistory(state.bg);syncBusy();}
  function undo(redo=false){
    if(state.busy||!engine.refinedMask)return;
    const bg=redo?engine.redo():engine.undo();if(bg){state.bg=bg;sync();rebuild();}
  }
  function setView(view){
    if(!engine.refinedMask&&view!=='original')return;
    state.view=view;sync();render();
  }
  function exportInfo(){
    const w=Number($('bgrExportW').value),h=Number($('bgrExportH').value);
    $('bgrExportSizeInfo').textContent=w>0&&h>0?w.toLocaleString()+' × '+h.toLocaleString()+' pixels · '+(w*h/1e6).toFixed(2)+' MP':'';
  }
  async function download(){
    if(!engine.refinedMask||state.busy||state.exporting)return;
    const ow=Number($('bgrExportW').value),oh=Number($('bgrExportH').value);
    if(!Number.isInteger(ow)||!Number.isInteger(oh)||ow<1||oh<1||ow>8192||oh>8192||ow*oh>16_000_000){
      banner('Choose export dimensions up to 8192 pixels per side and 16 megapixels.');state.tab='export';sync();return;
    }
    const upload=state.upload,fmt=state.format;
    state.exporting=true;syncBusy();$('bgrDownloadBtn').textContent='Exporting…';
    try{
      const blob=await B.Compositor.exportFinalBlob({origPixels:state.pixels,mask:engine.refinedMask,width:state.w,height:state.h,
        outputWidth:ow,outputHeight:oh,bgState:state.bg,bgImageEl:state.bg.image,format:fmt,quality:state.quality});
      if(upload!==state.upload)return;
      const name=(state.name.replace(/\.[^.]+$/,'')||'image')+'-background-removed.'+fmt;
      const url=resources.trackUrl(URL.createObjectURL(blob)),a=document.createElement('a');
      a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>resources.revokeUrl(url),10000);
      toast('Downloaded '+B.Capabilities.formatBytes(blob.size)+' · '+ow+' × '+oh+' px');
    }catch(e){banner(e.message||'Could not export the image.');}
    finally{state.exporting=false;$('bgrDownloadBtn').textContent='Download Image';syncBusy();}
  }
  function bindCanvas(){
    const vp=$('bgrViewport'),line=$('bgrSplitLine'),ring=$('bgrBrushRing'),canvas=$('bgrMainCanvas');
    let pointer=null,kind=null,last=null,start=null;
    const pt=e=>{
      const r=canvas.getBoundingClientRect();
      return {x:(e.clientX-r.left)*state.w/r.width,y:(e.clientY-r.top)*state.h/r.height};
    };
    const paint=(a,b)=>{engine.paintStroke(a.x,a.y,b.x,b.y,{mode:state.tool,radius:state.brush/2,softness:state.soft/100});deferredRender(true);};
    function ringAt(e){
      if(!['erase','restore'].includes(state.tool)||!engine.refinedMask){show('bgrBrushRing',false);return;}
      const r=vp.getBoundingClientRect(),p=pt(e);
      if(p.x<0||p.y<0||p.x>state.w||p.y>state.h){show('bgrBrushRing',false);return;}
      const d=Math.max(3,state.brush*canvas.getBoundingClientRect().width/state.w);
      ring.style.width=ring.style.height=d+'px';ring.style.left=e.clientX-r.left+'px';ring.style.top=e.clientY-r.top+'px';ring.classList.toggle('is-erase',state.tool==='erase');show('bgrBrushRing',true);
    }
    vp.addEventListener('pointerdown',e=>{
      if(state.busy||!state.original||pointer!==null||e.target.closest('button')||e.button>1)return;
      if(e.target.closest('#bgrSplitLine'))kind='split';
      else if(state.tool==='pan'||e.button===1)kind='pan';
      else if(['erase','restore'].includes(state.tool)&&engine.editMask){
        if(state.view!=='result')setView('result');const p=pt(e);
        if(p.x<0||p.y<0||p.x>state.w||p.y>state.h)return;
        last=p;kind='brush';paint(p,p);
      }else return;
      pointer=e.pointerId;start={x:e.clientX,y:e.clientY,px:state.panX,py:state.panY};vp.setPointerCapture(pointer);e.preventDefault();
    });
    vp.addEventListener('pointermove',e=>{
      if(!state.original)return;ringAt(e);
      if(pointer!==e.pointerId)return;
      if(kind==='split'){const r=canvas.getBoundingClientRect();state.split=Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100));deferredRender();}
      if(kind==='pan'){state.panX=start.px+e.clientX-start.x;state.panY=start.py+e.clientY-start.y;deferredRender();}
      if(kind==='brush'&&last){const p=pt(e);paint(last,p);last=p;}
    });
    const end=e=>{if(pointer!==e.pointerId)return;if(kind==='brush'&&engine.refinedMask){rebuild();commit();}pointer=null;kind=null;last=null;};
    vp.addEventListener('pointerup',end);vp.addEventListener('pointercancel',end);vp.addEventListener('lostpointercapture',end);
    vp.addEventListener('pointerleave',()=>show('bgrBrushRing',false));
    vp.addEventListener('wheel',e=>{if(state.original&&(e.ctrlKey||e.metaKey)){e.preventDefault();zoom(e.deltaY<0?1.12:.89);}}, {passive:false});
    line.addEventListener('keydown',e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
      state.split=e.key==='Home'?0:e.key==='End'?100:Math.max(0,Math.min(100,state.split+(e.key==='ArrowRight'?2:-2)));render();
    });
    document.addEventListener('keydown',e=>{
      if(!state.original||state.busy||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();undo(e.shiftKey);}
      if(e.key==='['||e.key===']'){state.brush=Math.max(1,Math.min(100,state.brush+(e.key===']'?4:-4)));$('bgrBrushSize').value=state.brush;$('bgrBrushSizeVal').textContent=state.brush+' px';}
    });
  }
  async function init(){
    // Bind non-model functions before async capability checks.
    const dz=$('bgrDropzone'),input=$('bgrFileInput');
    input.addEventListener('change',e=>{const f=e.target.files[0];input.value='';loadImage(f);});
    bind('bgrUploadBtn','click',e=>{e.stopPropagation();input.click();});bind('bgrReplaceBtn','click',()=>input.click());
    dz.addEventListener('click',e=>{if(!e.target.closest('button'))input.click();});
    dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('is-dragover');});
    dz.addEventListener('dragleave',()=>dz.classList.remove('is-dragover'));
    dz.addEventListener('drop',e=>{e.preventDefault();dz.classList.remove('is-dragover');loadImage(e.dataTransfer.files[0]);});
    document.addEventListener('dragover',e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files'))e.preventDefault();});
    document.addEventListener('drop',e=>{if(!dz.contains(e.target)&&e.dataTransfer?.files?.length){e.preventDefault();if(state.original)loadImage(e.dataTransfer.files[0]);}});
    document.addEventListener('paste',e=>{if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))return;const item=Array.from(e.clipboardData?.items||[]).find(i=>i.kind==='file'&&i.type.startsWith('image/'));if(item){e.preventDefault();loadImage(item.getAsFile());}});
    bind('bgrResetBtn','click',reset);bind('bgrRemoveImgBtn','click',reset);
    bind('bgrCancelBtn','click',()=>processingFailed('Removal cancelled. Retry or edit manually.',true));
    bind('bgrReprocessBtn','click',()=>{if(!state.busy&&state.original)banner('Run automatic removal again? Mask edits will reset, while your selected background is retained.','warn',[
      ['General images',()=>{state.mode='ormbg';startRemoval();},true],['Portraits',()=>{state.mode='modnet';startRemoval();}],['Manual',()=>{state.mode='manual';startRemoval();}],['Keep edits',hideBanner]
    ]);});
    query('[data-view-mode]').forEach(b=>b.onclick=()=>setView(b.dataset.viewMode));
    query('[data-ptab]').forEach(b=>b.onclick=()=>{state.tab=b.dataset.ptab;sync();});
    query('[data-tool]').forEach(b=>b.onclick=()=>{state.tool=b.dataset.tool;sync();});
    bind('bgrZoomInBtn','click',()=>zoom(1.2));bind('bgrZoomOutBtn','click',()=>zoom(1/1.2));bind('bgrFitBtn','click',fit);
    bind('bgrActualBtn','click',()=>{state.zoom=1;state.panX=state.panY=0;render();});
    bind('bgrFullscreenBtn','click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('bgrViewport').requestFullscreen();}catch{toast('Fullscreen is not supported in this browser.');}});
    if(!$('bgrViewport').requestFullscreen)$('bgrFullscreenBtn').hidden=true;
    document.addEventListener('fullscreenchange',fit);
    bind('bgrUndoBtn','click',()=>undo());bind('bgrRedoBtn','click',()=>undo(true));
    query('[data-bg-preset]').forEach(b=>b.onclick=()=>{state.bg.type=b.dataset.bgType;if(b.dataset.bgColor)state.bg.color=b.dataset.bgColor;commit();sync();render();});
    bind('bgrCustomColor','input',e=>{state.bg.type='solid';state.bg.color=e.target.value;sync();deferredRender();});
    bind('bgrCustomColor','change',commit);
    bind('bgrHexColor','input',e=>{
      let val=e.target.value.trim();
      if(/^#?[0-9a-fA-F]{6}$/.test(val)){
        if(!val.startsWith('#'))val='#'+val;
        e.target.removeAttribute('aria-invalid');state.bg.type='solid';state.bg.color=val.toUpperCase();sync();deferredRender();
      }else e.target.setAttribute('aria-invalid','true');
    });
    bind('bgrHexColor','change',e=>{
      if(e.target.getAttribute('aria-invalid')==='true'){e.target.value=state.bg.color;e.target.removeAttribute('aria-invalid');toast('Enter a six-digit HEX colour, for example #056CB8.');}
      else {e.target.value=state.bg.color;commit();}
    });
    bind('bgrUploadBgBtn','click',()=>$('bgrBgFileInput').click());
    bind('bgrBgFileInput','change',async e=>{
      const f=e.target.files[0];e.target.value='';if(!f)return;const seq=state.upload;
      let dec;try{await B.Capabilities.validateImageFile(f);dec=await B.Capabilities.decodeImageFile(f);if(seq!==state.upload||!state.original)return;
        if(dec.width*dec.height>64_000_000)throw Error('Background exceeds safe decoding dimensions.');
        const scale=Math.min(1,4096/Math.max(dec.width,dec.height),Math.sqrt(8e6/(dec.width*dec.height)));
        const image=document.createElement('canvas');image.width=Math.max(1,Math.round(dec.width*scale));image.height=Math.max(1,Math.round(dec.height*scale));
        image.getContext('2d').drawImage(dec.source,0,0,image.width,image.height);
        Object.assign(state.bg,{image,type:'image',scale:1,offsetX:0,offsetY:0,fit:'cover'});commit();sync();render();toast('Custom background applied.');
      }catch(err){toast(err.message);}finally{dec?.dispose();}
    });
    for(const [id,key] of [['bgrBgFitSel','fit'],['bgrBgScale','scale'],['bgrBgOffX','offsetX'],['bgrBgOffY','offsetY']]){
      bind(id,'input',e=>{state.bg[key]=key==='fit'?e.target.value:Number(e.target.value);if(key==='scale')$('bgrBgScaleVal').textContent=Math.round(state.bg.scale*100)+'%';deferredRender();});bind(id,'change',commit);
    }
    bind('bgrBgResetPosBtn','click',()=>{Object.assign(state.bg,{scale:1,offsetX:0,offsetY:0,fit:'cover'});commit();sync();render();});
    bind('bgrBrushSize','input',e=>{state.brush=Number(e.target.value);$('bgrBrushSizeVal').textContent=state.brush+' px';});
    bind('bgrBrushSoft','input',e=>{state.soft=Number(e.target.value);$('bgrBrushSoftVal').textContent=state.soft+'%';});
    bind('bgrResetMaskBtn','click',()=>{engine.resetMask(state.bg);sync();rebuild();});
    const edgeKeys=[['bgrSmoothRange','smooth'],['bgrFeatherRange','feather'],['bgrExpandRange','expand'],['bgrThresholdRange','threshold']];
    for(const [id,key] of edgeKeys){
      bind(id,'input',e=>{engine.setEdgeParams({[key]:Number(e.target.value)});sync();deferredRender(true);});bind(id,'change',commit);
    }
    bind('bgrMaskOverlayChk','change',e=>{state.overlay=e.target.checked;render();});
    bind('bgrExportFmt','change',e=>{state.format=e.target.value;sync();});
    bind('bgrExportQuality','input',e=>{state.quality=Number(e.target.value)/100;$('bgrExportQualityVal').textContent=e.target.value+'%';});
    for(const [id,other,ratio] of [['bgrExportW','bgrExportH',()=>state.h/state.w],['bgrExportH','bgrExportW',()=>state.w/state.h]]){
      bind(id,'input',()=>{if($('bgrLockRatio').checked&&Number($(id).value)>0)$(other).value=Math.max(1,Math.round(Number($(id).value)*ratio()));exportInfo();});
    }
    bind('bgrOriginalSizeBtn','click',()=>{$('bgrExportW').value=state.w;$('bgrExportH').value=state.h;exportInfo();});
    bind('bgrDownloadBtn','click',download);bind('bgrTopDownloadBtn','click',download);
    for(const b of query('.bgr-faq-btn'))b.onclick=()=>{const open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(open));$(b.getAttribute('aria-controls')).classList.toggle('is-open',open);b.lastElementChild.textContent=open?'−':'+';};
    bindCanvas();window.addEventListener('resize',fit);window.addEventListener('beforeunload',()=>{release();stopWorker();});
    installSelectLabels();sync();
    // Synchronous fallbacks allow immediate upload even when GPU probing is slow.
    state.caps={wasm:typeof WebAssembly==='object',worker:typeof Worker==='function',webgpu:false,softMaxPixels:8e6,softMaxEdge:2560,webpExport:true};
    const result=await B.Capabilities.detectCapabilities();state.caps=result;
    $('bgrRuntimeChip').textContent=result.executionLabel+' available';
    $('bgrFmtWebpOpt').disabled=!result.webpExport;
    const row=$('bgrSamplesRow');
    for(const sample of B.Samples.SAMPLES){
      const b=document.createElement('button');b.type='button';b.className='bgr-sample-btn';b.dataset.sampleId=sample.id;
      const img=document.createElement('img');img.src=B.Samples.getSampleThumbDataUrl(sample.id);img.alt='';img.width=38;img.height=38;
      const label=document.createElement('span');label.textContent=sample.label;b.append(img,label);b.onclick=async()=>loadImage(await B.Samples.getSampleFile(sample.id));row.append(b);
    }
  }
  document.addEventListener('DOMContentLoaded',()=>init().catch(e=>{console.error(e);banner('Could not initialize the editor: '+e.message);}));
})();

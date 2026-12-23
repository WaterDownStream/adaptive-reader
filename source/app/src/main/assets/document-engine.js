/* Document services: real PDF.js worker; bounded page rendering; offline OCR. */
(function () {
  'use strict';
  const C = AdaptiveCore;
  let session=null,serial=Promise.resolve(),generation=0,ocrSession=null;
  const abort=()=>new DOMException('Operation cancelled','AbortError');
  const checked=signal=>{if(signal?.aborted)throw abort();};
  // Destruction captures a session so an old request cannot terminate a newer worker.
  function queued(fn,signal){const epoch=generation;const run=serial.catch(()=>{}).then(()=>{checked(signal);if(epoch!==generation)throw abort();return fn();});serial=run.catch(()=>{});return run;}
  const base = new URL('.', location.href).href;
  const progress = (cb, label, n, total) => cb && cb(label, n, total);
  function joinItems(items) {
    const lines = []; let line = '', lastY = null, lastX = null;
    const flush = () => { if (line.trim()) lines.push(line.trim()); line = ''; lastX = null; };
    for (const item of items) {
      if (typeof item.str !== 'string') continue;
      const y = item.transform[5], x = item.transform[4], height = Math.abs(item.height) || 10;
      if (lastY !== null && Math.abs(y - lastY) > Math.max(2, height * .55)) flush();
      if (line && lastX !== null && x-lastX > height*.15 && !/\s$/.test(line) && !/^[\s,.;:!?]/.test(item.str)) line += ' ';
      line += item.str; lastX = x + item.width; lastY = y;
      if (item.hasEOL) flush();
    }
    flush(); return lines.join('\n');
  }
  async function destroy(old){if(!old)return;try{await old.loading?.destroy();}catch(_){}try{old.worker?.destroy();}catch(_){}old.port?.terminate();}
  async function close(){generation++;const old=session;session=null;await destroy(old);}
  async function open(bytes,key,signal,allowPasswordPrompt=true){
    checked(signal);const epoch=generation;if(session?.pdf&&session.key===key)return session.pdf;
    const previous=session;session=null;await destroy(previous);checked(signal);if(epoch!==generation)throw abort();
    if(!window.pdfjsLib)throw new Error('PDF engine failed to load. Open Settings → Diagnostics for the exact error.');
    const old={key,port:new Worker(new URL('pdf-worker.js',base).href)};session=old;
    old.worker=new pdfjsLib.PDFWorker({port:old.port});
    old.loading=pdfjsLib.getDocument({data:bytes.slice(),worker:old.worker,
      cMapUrl:new URL('pdf/cmaps/',base).href,cMapPacked:true,standardFontDataUrl:new URL('pdf/standard_fonts/',base).href,
      wasmUrl:new URL('pdf/wasm/',base).href,isEvalSupported:false,useWorkerFetch:true,enableXfa:false});
    let rejectAbort;const aborted=new Promise((_,reject)=>{rejectAbort=reject;});
    const cancel=()=>{rejectAbort(abort());destroy(old);};signal?.addEventListener('abort',cancel,{once:true});
    old.loading.onPassword=(update,reason)=>{if(!allowPasswordPrompt){cancel();return;}const answer=window.prompt(reason===2?'Incorrect password. Try again:':'This PDF is protected. Enter its password:');if(answer===null)cancel();else update(answer);};
    let timer;const failure=new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('PDF initialization timed out. Try the PDF check in Diagnostics.')),30000);old.port.addEventListener('error',()=>reject(new Error('PDF worker failed to start. See Diagnostics.')),{once:true});});
    try{old.pdf=await Promise.race([old.loading.promise,aborted,failure]);checked(signal);if(session!==old)throw abort();return old.pdf;}
    catch(e){if(session===old)session=null;await destroy(old);throw e;}
    finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
  }
  async function parseInternal(name, bytes, cb, signal) {
    const key = 'pdf-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const pdf = await open(bytes, key, signal), sections = [];let totalText=0;
    if(pdf.numPages>5000)throw new Error('This PDF exceeds the 5,000-page limit. Split it into volumes.');
    for (let n=1; n<=pdf.numPages; n++) {
      checked(signal);progress(cb,'Extracting page',n,pdf.numPages);
      const page=await pdf.getPage(n);
      let text='', error='';
      try { text=joinItems((await page.getTextContent()).items); }
      catch(e) { error=String(e.message||e); }
      checked(signal);totalText+=text.length;if(totalText>20000000)throw new Error('PDF text exceeds the 20-million-character limit. Split it into volumes.');
      sections.push({title:'Page '+n,sourcePosition:n,blocks:text?[{type:'paragraph',text}]:[],
        wordCount:C.wordCount(text),needsOcr:!text.trim(),extractionError:error});
      page.cleanup();
      if(n%4===0) await new Promise(r=>setTimeout(r,0));
    }
    const metadata=await pdf.getMetadata().catch(()=>({info:{}}));
    return {id:key,title:String(metadata.info?.Title||'').slice(0,1000)||name.replace(/\.pdf$/i,''),type:'PDF',
      metadata:{extraction:'PDF.js 6.3.289',pageCount:pdf.numPages,scanned:sections.every(s=>s.needsOcr)},
      sections,bookmarks:[],currentSection:0,createdAt:Date.now(),lastOpenedAt:Date.now()};
  }
  async function renderInternal(bytes,key,index,scale=1.8,signal,allowPasswordPrompt=true) {
    const pdf=await open(bytes,key,signal,allowPasswordPrompt),page=await pdf.getPage(index+1);checked(signal);
    const natural=page.getViewport({scale:1});
    const factor=Math.min(scale,2000/natural.width,2600/natural.height,Math.sqrt(4000000/(natural.width*natural.height)));
    const viewport=page.getViewport({scale:factor}), canvas=document.createElement('canvas');
    canvas.width=Math.ceil(viewport.width); canvas.height=Math.ceil(viewport.height);
    const task=page.render({canvasContext:canvas.getContext('2d'),viewport,background:'rgb(255,255,255)'});const cancel=()=>task.cancel();signal?.addEventListener('abort',cancel,{once:true});
    try{await task.promise;checked(signal);}finally{signal?.removeEventListener('abort',cancel);page.cleanup();}
    return canvas;
  }
  async function recognize(image,cb,options={}){
    checked(options.signal);if(ocrSession)throw new Error('OCR is already running.');
    // Own the Tesseract worker from construction, including engine initialization.
    // A failed or cancelled initialization can therefore always terminate it.
    const job={port:new Worker(new URL('ocr/worker.min.js',base).href),requests:new Map(),sequence:0,stopped:false};ocrSession=job;
    const stop=(error=abort())=>{if(job.stopped)return;job.stopped=true;job.port.terminate();for(const r of job.requests.values())r.reject(error);job.requests.clear();};
    job.stop=stop;const cancel=()=>stop();options.signal?.addEventListener('abort',cancel,{once:true});
    job.port.addEventListener('message',event=>{const m=event.data,r=job.requests.get(m.jobId);if(!r)return;
      if(m.status==='progress'){if(!job.stopped)progress(cb,m.data.status,Math.round((m.data.progress||0)*100),100);}
      else {job.requests.delete(m.jobId);m.status==='resolve'?r.resolve(m.data):r.reject(new Error(String(m.data)));}
    });
    job.port.addEventListener('error',()=>stop(new Error('The offline OCR worker could not start. See Diagnostics.')),{once:true});
    const request=(action,payload)=>new Promise((resolve,reject)=>{if(job.stopped){reject(abort());return;}const jobId='ocr-'+(++job.sequence);job.requests.set(jobId,{resolve,reject});job.port.postMessage({workerId:'adaptive-ocr',jobId,action,payload});});
    const timer=setTimeout(()=>stop(new Error('OCR took longer than five minutes. Crop or rotate the image and try again.')),300000);
    try{
      const language=options.language||'eng';
      await request('load',{options:{lstmOnly:true,corePath:new URL('ocr/tesseract-core-lstm.wasm.js',base).href,logging:false}});
      await request('loadLanguage',{langs:language,options:{langPath:new URL('ocr/',base).href,cacheMethod:'none',gzip:false,lstmOnly:true}});
      await request('initialize',{langs:language,oem:1,config:{}});
      checked(options.signal);
      let bytes;if(image instanceof Uint8Array)bytes=image;else if(image instanceof Blob)bytes=new Uint8Array(await image.arrayBuffer());else {
        const blob=await new Promise((resolve,reject)=>image.toBlob(b=>b?resolve(b):reject(new Error('Image could not be prepared for OCR.')),'image/png'));
        bytes=new Uint8Array(await blob.arrayBuffer());
      }
      const mode=({'auto':'3','column':'6','sparse':'11'})[options.layout||'auto']||'3';
      await request('setParameters',{params:{tessedit_pageseg_mode:mode,preserve_interword_spaces:'0',user_defined_dpi:'300'}});
      const run=async input=>{checked(options.signal);const r=await request('recognize',{image:input,options:{},output:{text:true,blocks:true}});checked(options.signal);return {...r,text:window.OcrQuality?OcrQuality.text(r):r.text.trim()};};
      let prepared=null,result;
      try{
        if(window.OcrQuality&&image.getContext&&options.enhance!==false){
          progress(cb,'Improving image',0,100);prepared=await OcrQuality.prepare(image,{signal:options.signal});
          const blob=await new Promise(r=>prepared.toBlob(r,'image/png'));if(!blob)throw new Error('Image preparation failed.');
          result=await run(new Uint8Array(await blob.arrayBuffer()));
          if(OcrQuality.score(result)<80){progress(cb,'Checking another pass',0,100);const original=await run(bytes);if(OcrQuality.score(original)>OcrQuality.score(result))result=original;}
        }else result=await run(bytes);
      }finally{if(prepared)prepared.width=prepared.height=1;}
      return {text:result.text,confidence:Math.max(0,Math.min(100,Math.round(result.confidence)||0))};
    }finally{clearTimeout(timer);options.signal?.removeEventListener('abort',cancel);stop();if(ocrSession===job)ocrSession=null;}
  }
  async function stopOcr(){ocrSession?.stop();}
  window.AdaptivePdf={parse:(name,bytes,cb,options={})=>queued(()=>parseInternal(name,bytes,cb,options.signal),options.signal),render:(bytes,key,index,scale=1.8,options={})=>queued(()=>renderInternal(bytes,key,index,scale,options.signal,options.allowPasswordPrompt),options.signal),close};
  window.AdaptiveOcr={recognize,stop:stopOcr};
})();

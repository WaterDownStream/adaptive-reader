(function(){
 'use strict';
 const A=ReaderApp,C=A.C,U=ReaderUI;
 let viewToken=0,ocrJob=null,scrollFrame=0,scrollLast=0,saveTimer=0,scrollPosition=0,positionSaver=null,previewController=null,viewDoc=null,originalView=false;
 const errors=[];
 addEventListener('error',e=>{errors.push(String(e.message||'Script load failed').slice(0,500));if(errors.length>12)errors.shift();});
 addEventListener('unhandledrejection',e=>{errors.push(String(e.reason?.message||e.reason).slice(0,500));A.showToast('An operation failed. See Diagnostics in Settings.');});
 const button=(action,text)=>'<button class="secondary" data-action="'+action+'">'+text+'</button>';
 async function source(doc){const record=await A.DB.get('sources',doc.id);if(!record?.blob)throw new Error('Reimport this document to enable original-page preview and OCR. Your saved text is still available.');return record.blob;}
 async function imageCanvas(blob,rotation=0,box=null){
  const bitmap=await createImageBitmap(blob),swap=rotation%180!==0,w=swap?bitmap.height:bitmap.width,h=swap?bitmap.width:bitmap.height;
  const x=Math.max(0,Math.min(.95,box?.x||0))*w,y=Math.max(0,Math.min(.95,box?.y||0))*h,cw=Math.max(1,Math.min(w-x,(box?.w||1)*w)),ch=Math.max(1,Math.min(h-y,(box?.h||1)*h));
  const scale=Math.min(box?2:1,2800/Math.max(cw,ch),Math.sqrt(4000000/(cw*ch))),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(cw*scale));canvas.height=Math.max(1,Math.round(ch*scale));
  try{const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.translate((w/2-x)*scale,(h/2-y)*scale);ctx.rotate(rotation*Math.PI/180);ctx.drawImage(bitmap,-bitmap.width*scale/2,-bitmap.height*scale/2,bitmap.width*scale,bitmap.height*scale);return canvas;}finally{bitmap.close();}
 }
 async function pageCanvas(doc,index,signal){const blob=await source(doc);if(signal?.aborted)throw ReaderJobs.cancelled();return doc.type==='PDF'?AdaptivePdf.render(new Uint8Array(await blob.arrayBuffer()),doc.id,index,1.8,{signal}):imageCanvas(blob,doc.metadata.rotation||0);}
 async function preview(automatic=false){
  if(!automatic)originalView=true;document.getElementById('pageText').hidden=true;if(!A.doc.sections[A.doc.currentSection||0].needsOcr)document.getElementById('readerContext')?.remove();const paper=document.getElementById('readerPaper');if(!A.doc.sections[A.doc.currentSection||0].needsOcr)paper.insertAdjacentHTML('afterbegin','<div id="readerContext" class="reader-context"><button class="quiet" data-action="text-view">'+U.icon('back')+'Back to text</button></div>');
  previewController?.abort();previewController=new AbortController();const token=++viewToken,doc=A.doc,index=doc.currentSection||0,container=document.getElementById('pagePreview');if(!container)return;
  container.hidden=false;container.textContent='Rendering original page…';
  try{const canvas=await pageCanvas(doc,index,previewController.signal);if(token!==viewToken||A.doc!==doc||doc.currentSection!==index)return;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Original '+doc.type.toLowerCase()+' page '+(index+1));container.textContent='';container.append(canvas);}
  catch(e){if(token===viewToken&&e.name!=='AbortError')container.textContent=e.message;}
 }
 function rendered(){
  flushPosition();++viewToken;previewController?.abort();stopScroll();
  const doc=A.doc;if(!doc)return;
  const index=doc.currentSection||0,section=doc.sections[index],paper=document.getElementById('readerPaper');if(!paper)return;
  if(viewDoc!==doc.id){viewDoc=doc.id;originalView=false;}
  const context=section.needsOcr?'<div class="reader-context" id="readerContext"><button class="primary" data-action="ocr-page">'+U.icon('scan')+'Recognize text</button></div>':section.ocr?'<div class="reader-context" id="readerContext"><button class="quiet ocr-chip" data-action="edit-page">'+U.icon('check')+'Review OCR</button></div>':'';
  paper.insertAdjacentHTML('afterbegin',context+'<div id="pagePreview" class="page-preview" hidden></div>');
  document.getElementById('pageText').hidden=!!section.needsOcr;
  const scroller=document.getElementById('readerScroller');
  const sections=Array.from(paper.querySelectorAll('section[data-section]')),continuous=sections.length>0;
  const position=continuous?(doc.continuousScroll??(sections[index].getBoundingClientRect().top-scroller.getBoundingClientRect().top)):(doc.scrollPositions?.[index]||0);scroller.scrollTop=position;
  positionSaver=()=>{const top=scroller.scrollTop;
   if(continuous){let visible=0;for(const section of sections)if(section.getBoundingClientRect().top-scroller.getBoundingClientRect().top<scroller.clientHeight*.2)visible=Number(section.dataset.section);doc.currentSection=visible;doc.continuousScroll=top;
    const label=document.querySelector('.page-info strong');if(label)label.textContent=doc.sections[visible].title;
    const bookmarked=(doc.bookmarks||[]).includes(visible),button=document.querySelector('.bookmark-button');if(button){button.textContent=bookmarked?'◆':'◇';button.setAttribute('aria-pressed',String(bookmarked));button.setAttribute('aria-label',bookmarked?'Remove bookmark':'Bookmark this section');button.classList.toggle('active',bookmarked);}
    return A.DB.patchDocument(doc.id,saved=>{saved.currentSection=visible;saved.continuousScroll=top;}).catch(e=>A.showToast(e.message));
   }
   doc.scrollPositions=doc.scrollPositions||{};doc.scrollPositions[index]=top;return A.DB.patchDocument(doc.id,saved=>{saved.scrollPositions=saved.scrollPositions||{};saved.scrollPositions[index]=top;}).catch(e=>A.showToast(e.message));};
  scroller.addEventListener('scroll',()=>{clearTimeout(saveTimer);saveTimer=setTimeout(()=>positionSaver?.(),300);},{passive:true});
  if(A.settings.ruler)addRuler();
  if(section.needsOcr||originalView)preview(true);
 }
 function flushPosition(){clearTimeout(saveTimer);const save=positionSaver;positionSaver=null;return save?.();}
 function addRuler(){
  document.getElementById('readingGuide')?.remove();if(!A.settings.ruler)return;
  const guide=document.createElement('div');guide.id='readingGuide';guide.className='reading-guide';guide.tabIndex=0;guide.setAttribute('role','slider');guide.setAttribute('aria-label','Reading guide vertical position');guide.setAttribute('aria-valuemin','5');guide.setAttribute('aria-valuemax','90');
  let value=Number(A.settings.rulerPosition)||40;const update=()=>{const scroll=document.getElementById('readerScroller');guide.style.top=(scroll.offsetTop+scroll.clientHeight*value/100)+'px';guide.setAttribute('aria-valuenow',String(Math.round(value)));A.settings.rulerPosition=value;A.saveJson('appSettings',A.settings);};update();
  guide.addEventListener('pointerdown',e=>{guide.setPointerCapture(e.pointerId);});
  guide.addEventListener('pointermove',e=>{if(guide.hasPointerCapture(e.pointerId)){const box=document.getElementById('readerScroller').getBoundingClientRect();value=Math.max(5,Math.min(90,(e.clientY-box.top)/box.height*100));update();}});
  guide.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();value=Math.max(5,Math.min(90,value+(e.key==='ArrowUp'?-3:3)));update();}});
  document.getElementById('screen').append(guide);
 }
 function stopScroll(){cancelAnimationFrame(scrollFrame);scrollFrame=0;scrollLast=0;document.getElementById('readerScroller')?.classList.remove('auto-scrolling');document.getElementById('stopScroll')?.remove();}
 function autoScroll(){
  if(scrollFrame){stopScroll();return;}
  const scroller=document.getElementById('readerScroller');if(!scroller)return;
  scrollPosition=scroller.scrollTop;scroller.classList.add('auto-scrolling');const stop=document.createElement('button');stop.id='stopScroll';stop.className='primary floating-control';stop.textContent='Pause auto-scroll';stop.onclick=stopScroll;scroller.append(stop);
  scroller.addEventListener('pointerdown',stopScroll,{once:true});
  const tick=now=>{if(document.hidden||!scroller.isConnected){stopScroll();return;}if(scrollLast){scrollPosition+=Math.min(80,now-scrollLast)*(A.settings.scrollSpeed||22)/1000;scroller.scrollTop=scrollPosition;}scrollLast=now;if(scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-2){stopScroll();return;}scrollFrame=requestAnimationFrame(tick);};scrollFrame=requestAnimationFrame(tick);
 }
 let cropSession=null,cropGeneration=0;
 async function ocrOptions(){
  const doc=A.doc,index=doc.currentSection||0,token=++cropGeneration;
  A.openSheet('<div class="sheet-head"><h2>Image to text</h2>'+U.button('close-sheet','Close','close')+'</div><p class="field-note">Drag around the text to crop, or use the whole page.</p><div id="ocrCrop" class="ocr-crop" aria-label="Image crop preview"></div><div class="ocr-actions"><button class="quiet" data-action="ocr-reset-crop">Whole page</button><button class="quiet" data-action="ocr-rotate">Rotate 90°</button></div><div class="ocr-options"><label>Layout<select id="ocrLayout"><option value="auto">Automatic</option><option value="column">Single column</option><option value="sparse">Scattered text</option></select></label><label class="check-label"><input type="checkbox" id="ocrEnhance" checked> Improve contrast & straighten</label></div><button id="ocrStart" class="primary wide" data-action="ocr-start" disabled>Recognize text</button>');
  try{
   const source=await pageCanvas(doc,index);if(token!==cropGeneration||A.doc!==doc||A.route!=='reader'||document.getElementById('sheet').hidden)return;
   cropSession={doc,index,source,rotation:doc.metadata.rotation||0,box:{x:0,y:0,w:1,h:1}};mountCrop();document.getElementById('ocrStart').disabled=false;
  }catch(e){if(token===cropGeneration)A.showToast(e.message);}
 }
 function mountCrop(){
  const node=document.getElementById('ocrCrop');if(!node||!cropSession)return;
  node.style.width=Math.min(380,node.parentElement.clientWidth,innerHeight*.42*cropSession.source.width/cropSession.source.height)+'px';node.replaceChildren(cropSession.source);const selection=document.createElement('div');selection.className='ocr-selection';node.append(selection);
  const draw=()=>{const b=cropSession.box;Object.assign(selection.style,{left:b.x*100+'%',top:b.y*100+'%',width:b.w*100+'%',height:b.h*100+'%'});};draw();
  let anchor=null;const point=e=>{const b=node.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};};
  node.onpointerdown=e=>{anchor=point(e);node.setPointerCapture(e.pointerId);};
  node.onpointermove=e=>{if(!anchor)return;const p=point(e);cropSession.box={x:Math.min(anchor.x,p.x),y:Math.min(anchor.y,p.y),w:Math.max(.05,Math.abs(p.x-anchor.x)),h:Math.max(.05,Math.abs(p.y-anchor.y))};draw();};
  node.onpointerup=node.onpointercancel=()=>{anchor=null;};
 }
 function rotateCrop(){
  if(!cropSession)return;const src=cropSession.source,c=document.createElement('canvas');c.width=src.height;c.height=src.width;const ctx=c.getContext('2d');ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(src,0,0);src.width=src.height=1;cropSession.source=c;cropSession.rotation=(cropSession.rotation+90)%360;cropSession.box={x:0,y:0,w:1,h:1};mountCrop();
 }
 async function ocr(all,input=null,options={}){
  if(ocrJob){A.showToast('OCR is already running.');return;}
  const doc=A.doc,indices=all?doc.sections.map((s,i)=>s.needsOcr?i:-1).filter(i=>i>=0):[doc.currentSection||0];
  if(!indices.length){A.showToast('Every page already has text.');return;}
  flushPosition();previewController?.abort();const job=ReaderJobs.begin('OCR');ocrJob=job;job.cancelled=false;job.signal.addEventListener('abort',()=>{job.cancelled=true;},{once:true});
  A.openSheet('<h2>Recognize text offline</h2><p>'+C.escapeHtml(A.settings.ocrLanguage||'English')+' · originals stay on this device. Completed pages are saved as they finish.</p><p id="ocrProgress" role="status">Preparing…</p><progress id="ocrProgressBar" max="100" value="0"></progress>'+button('cancel-ocr','Cancel OCR'));document.getElementById('sheet').dataset.jobId=String(job.id);
  try {
   const language=await LibraryTools.language();job.check();
   for(let n=0;n<indices.length;n++){
    if(job.cancelled)break;const i=indices[n],canvas=input||await pageCanvas(doc,i,job.signal);if(job.cancelled)break;
    const result=await AdaptiveOcr.recognize(canvas,(label,value,total)=>{const status=document.getElementById('ocrProgress');if(status)status.textContent='Page '+(i+1)+' · '+(n+1)+' of '+indices.length+' · '+label+' '+Math.round(value/total*100)+'%';const bar=document.getElementById('ocrProgressBar');if(bar)bar.value=(n+value/total)/indices.length*100;},{language,signal:job.signal,...options});
    canvas.width=canvas.height=1;if(job.cancelled)break;
    if(result.text){const s=doc.sections[i];s.blocks=result.text.split(/\n\s*\n/).map(text=>({type:'paragraph',text}));s.wordCount=C.wordCount(result.text);s.needsOcr=false;s.ocr={confidence:result.confidence,reviewed:false};doc.metadata.scanned=doc.sections.every(s=>s.needsOcr);await A.DB.patchDocument(doc.id,saved=>{saved.sections[i]=s;saved.metadata.scanned=saved.sections.every(p=>p.needsOcr);});}
    else A.showToast('No text recognized on page '+(i+1));
   }
   A.showToast(job.cancelled?'OCR stopped. Completed pages were saved.':'OCR finished. Review the recognized text.');
  }catch(e){if(!job.cancelled)A.showToast('OCR failed: '+e.message);}
  finally{await AdaptiveOcr.stop();const ownSheet=document.getElementById('sheet').dataset.jobId===String(job.id);job.finish();ocrJob=null;if(ownSheet)A.closeSheet();if(A.doc===doc&&A.route==='reader'&&!ReaderJobs.active)A.renderReader();}
 }
 function edit(){const s=A.doc.sections[A.doc.currentSection||0];A.openSheet('<div class="sheet-head"><h2>Edit text</h2>'+U.button('close-sheet','Close','close')+'</div><p>'+(s.ocr?'Check OCR names, numbers and punctuation. ':'')+'Changes apply to your reading copy.</p><textarea id="pageEditor" class="paste-box" aria-label="Page text">'+C.escapeHtml(C.documentText({sections:[s]}))+'</textarea>'+button('save-page','Save text'));}
 async function diagnostics(){
  A.openSheet('<h2>Diagnostics</h2><p>Adaptive Reader 5.1.0 · PDF.js 5.6.205 · English OCR bundled</p><p>PDF library: '+(window.pdfjsLib?'loaded':'FAILED')+'<br>OCR library: '+(window.Tesseract?'loaded':'FAILED')+'<br>Worker: '+(typeof Worker)+'<br>WebAssembly: '+(typeof WebAssembly)+'</p><p class="diagnostic-text">'+C.escapeHtml((window.AndroidFiles?AndroidFiles.deviceInfo()+'\n':'')+navigator.userAgent)+'</p><pre class="diagnostic-text">'+C.escapeHtml([window.AdaptivePdfError,...errors].filter(Boolean).join('\n')||'No script errors recorded in this session.')+'</pre>'+button('test-pdf','Run PDF self-test')+button('test-ocr','Run PDF → OCR test')+button('copy-diagnostics','Copy report')+'<p id="testResult" role="status"></p>');
 }
 document.addEventListener('click',async e=>{
  const target=e.target.closest('[data-action]');if(!target)return;
  try{
   switch(target.dataset.action){
    case 'focus':A.closeSheet();ReadingMode.toggle();break;
    case 'text-view':originalView=false;A.renderReader();break;
    case 'reading-menu':readingMenu();break;
    case 'reading-motion':motionSheet();break;
    case 'about-app':about();break;
    case 'ruler':A.closeSheet();A.settings.ruler=!A.settings.ruler;A.saveJson('appSettings',A.settings);addRuler();break;
    case 'autoscroll':A.closeSheet();autoScroll();break;
    case 'copy-page':await NativeFiles.copyText(C.documentText({sections:[A.doc.sections[A.doc.currentSection||0]]}));A.showToast('Page copied');break;
    case 'preview':A.closeSheet();await preview();break;
    case 'ocr-page':await ocrOptions();break;
    case 'ocr-reset-crop':if(cropSession){cropSession.box={x:0,y:0,w:1,h:1};mountCrop();}break;
    case 'ocr-rotate':rotateCrop();break;
    case 'ocr-start':{if(!cropSession)return;if(!A.doc.sections[A.doc.currentSection||0].needsOcr&&!confirm('Replace this page’s current text with new OCR?'))return;const options={layout:document.getElementById('ocrLayout').value,enhance:document.getElementById('ocrEnhance').checked},session=cropSession,token=cropGeneration;document.getElementById('ocrStart').disabled=true;try{const input=A.doc.type==='IMAGE'?await imageCanvas(await source(A.doc),session.rotation,session.box):OcrQuality.crop(session.source,session.box);if(token!==cropGeneration){input.width=input.height=1;return;}A.closeSheet();await ocr(false,input,options);}finally{if(token===cropGeneration&&document.getElementById('ocrStart'))document.getElementById('ocrStart').disabled=false;}break;}
    case 'ocr-all':A.closeSheet();await ocr(true);break;
    case 'cancel-ocr':ReaderJobs.cancel();await AdaptiveOcr.stop();break;
    case 'edit-page':edit();break;
    case 'save-page':{const s=A.doc.sections[A.doc.currentSection||0],text=document.getElementById('pageEditor').value;s.blocks=[{type:'paragraph',text}];s.wordCount=C.wordCount(text);s.needsOcr=!text.trim();if(s.ocr)s.ocr.reviewed=true;await A.DB.patchDocument(A.doc.id,d=>Object.assign(d,A.doc));A.closeSheet();A.renderReader();break;}
    case 'rotate-image':A.doc.metadata.rotation=((A.doc.metadata.rotation||0)+90)%360;await A.DB.patchDocument(A.doc.id,d=>Object.assign(d,A.doc));await preview();break;
    case 'diagnostics':await diagnostics();break;
    case 'copy-diagnostics':await NativeFiles.copyText(document.getElementById('sheet').innerText);A.showToast('Diagnostic report copied');break;
    case 'test-pdf':{const out=document.getElementById('testResult');out.textContent='Opening bundled test PDF…';try{const bytes=new Uint8Array(await(await fetch('self-test.pdf')).arrayBuffer());const doc=await AdaptivePdf.parse('self-test.pdf',bytes);if(doc.sections.length!==2||!C.documentText(doc).includes('Adaptive'))throw new Error('Unexpected extraction result');out.textContent='PASS · two PDF pages extracted with selectable text.';}catch(error){out.textContent='FAILED · '+error.message;}break;}
    case 'test-ocr':{const out=document.getElementById('testResult'),job=ReaderJobs.begin('OCR self-test');out.textContent='Rendering and recognizing the bundled PDF…';try{const bytes=new Uint8Array(await(await fetch('self-test.pdf')).arrayBuffer());const canvas=await AdaptivePdf.render(bytes,'self-test',0,1.8,{signal:job.signal});const result=await AdaptiveOcr.recognize(canvas,(label,n,total)=>{out.textContent=label+' '+Math.round(n/total*100)+'%';},{signal:job.signal});if(!/Adaptive/i.test(result.text))throw new Error('OCR returned unexpected text');out.textContent='PASS · PDF page rendered and recognized offline · '+result.confidence+'% engine confidence.';}catch(error){out.textContent='FAILED · '+error.message;}finally{job.finish();}break;}
    case 'rename-current':{const name=prompt('Document title',A.doc.title);if(name?.trim()){A.doc.title=name.trim().slice(0,200);await A.DB.patchDocument(A.doc.id,d=>Object.assign(d,A.doc));A.renderReader();}break;}
    case 'privacy':{const m=window.ReaderMonetization?.entitlement||{};A.openSheet("<div class=\"sheet-head\"><h2>Privacy policy</h2>"+U.button('close-sheet','Close','close')+"</div><p>Adaptive reader-Bionic Reading</p><h2>Your documents and local data</h2><p>Document extraction, PDF rendering and bundled English OCR run on your device. The app does not send document contents, images, extracted text or calibration passages to a developer server, an AI service or an ad service. It stores imported originals, extracted text, thumbnails, reading positions, bookmarks, preferences, language packs, calibration results, local ad-reminder counters and notice read state in private app storage. No reader account is required.</p><h2>Advertising and consent</h2><p>Google Mobile Ads and the User Messaging Platform use internet access for advertising, consent and fraud prevention. Depending on consent and device settings, Google may collect and share IP address (which can indicate approximate location), app/ad interactions, diagnostic and performance information, advertising ID, app set ID and other device/account identifiers. Google describes advertising, analytics and fraud prevention as purposes. We have not added a separate analytics or push-notification service. Ads are excluded from reading, full-screen reading and calibration. Required privacy choices are available in Settings. Completing an optional rewarded ad pauses reminders for 30 days; it does not remove banners or occasional post-reading ads. Pro stops ad requests, but does not erase information Google already received.</p><h2>Purchases</h2><p>Google Play processes optional one-time Pro purchases. The app receives product, purchase-token and ownership information to unlock, acknowledge and restore Pro, and retains an ownership cache for offline use. We do not receive your card details. Google Play may retain transaction records under its own policies. Purchase restoration requires the same Google Play account.</p><h2>Storage, security and retention</h2><p>Private app storage uses Android application isolation. The app disables cleartext network traffic; Google states Mobile Ads data is protected in transit with TLS. Automatic Android cloud backup and device-transfer backup of app data are excluded. App data remains on the device until you remove it, clear app storage or uninstall. Google controls retention of data handled by its advertising and payment services under its policies; the developer cannot promise deletion from those services.</p><h2>Your choices and deletion</h2><p>Remove an individual document in Library or use Settings \u2192 Reset reader data to delete documents, originals, language packs, reading settings and calibration history. Clearing Android app storage or uninstalling removes other local caches and counters. You can reset/delete your advertising ID in Android settings and change consent in the app\u2019s Privacy options when that entry is required. Pro ownership can be restored through Google Play after a reinstall. Files you export or back up are written only to the destination you choose; those copies remain there until you delete them. Backups are not encrypted by this app, so choose their destination carefully.</p><h2>Policy changes</h2><p>Material changes can be announced through the app\u2019s Notices section. The published policy will identify its effective date. The developer contact shown below is available for privacy questions and requests.</p>"+(m.publisher?'<p>Publisher: '+C.escapeHtml(m.publisher)+'</p>':'')+(m.supportEmail?'<p>Privacy contact: '+C.escapeHtml(m.supportEmail)+'</p>':'')+(m.privacyUrl?.startsWith('https://')?'<button class="quiet wide" data-money="policy">Published policy & contact</button>':''));break;}
   }
  }catch(error){errors.push(String(error.message));A.showToast(error.message);}
 });
 addEventListener('adaptive-reader-rendered',rendered);
 document.addEventListener('visibilitychange',()=>{stopScroll();});
 addEventListener('adaptive-paused',()=>{stopScroll();positionSaver?.();previewController?.abort();ReaderJobs.cancel();});
 addEventListener('adaptive-resumed',()=>{if(A.route==='reader'&&A.doc&&(A.doc.sections[A.doc.currentSection||0].needsOcr||originalView))preview(true);});
 addEventListener('adaptive-flush-position',()=>{positionSaver?.();});
 addEventListener('adaptive-route-change',()=>{++viewToken;previewController?.abort();stopScroll();flushPosition();});
 addEventListener('adaptive-sheet-close',()=>{cropGeneration++;if(cropSession){cropSession.source.width=cropSession.source.height=1;cropSession=null;}if(ReaderJobs.active)ReaderJobs.cancel();});
 addEventListener('adaptive-cancel-work',()=>{previewController?.abort();if(ocrJob)ReaderJobs.cancel();});
 document.addEventListener('input',e=>{if(e.target.id==='scrollSpeed'){A.settings.scrollSpeed=Number(e.target.value);A.saveJson('appSettings',A.settings);document.getElementById('scrollSpeedValue').textContent=e.target.value+' px/s';}});
 function readingMenu(){const d=A.doc,scan=d.type==='PDF'||d.type==='IMAGE',bookmarked=(d.bookmarks||[]).includes(d.currentSection||0);A.openSheet('<div class="sheet-head"><h2>Reading</h2>'+U.button('close-sheet','Close','close')+'</div><div class="menu-list">'+U.row('reader-settings','Text style','tune')+U.row('search-document','Find in document','search')+U.row('toggle-bookmark',bookmarked?'Remove bookmark':'Bookmark this page','bookmark')+U.row('reader-navigation','Pages & bookmarks','library')+U.row('reading-motion','Reading aids','guide')+U.row('reader-export','Export','export')+(scan?U.row('preview','Original page','image'):'')+'</div><details class="disclosure"><summary>More</summary><div class="menu-list">'+U.row('copy-page','Copy page','copy')+U.row('edit-page','Edit text','edit')+(scan?U.row('ocr-page','Recognize this page','scan'):'')+(d.type==='PDF'?U.row('ocr-all','Recognize missing pages','scan'):'')+(d.type==='IMAGE'?U.row('rotate-image','Rotate image','image'):'')+'</div></details>');}
 function motionSheet(){A.openSheet('<div class="sheet-head"><h2>Reading aids</h2>'+U.button('close-sheet','Close','close')+'</div><div class="menu-list">'+U.row('ruler',A.settings.ruler?'Hide reading guide':'Show reading guide','guide')+U.row('autoscroll',scrollFrame?'Pause auto-scroll':'Start auto-scroll','play')+'</div><div class="setting"><label for="scrollSpeed">Scroll speed</label><input id="scrollSpeed" type="range" min="5" max="80" value="'+(A.settings.scrollSpeed||22)+'"><output id="scrollSpeedValue">'+(A.settings.scrollSpeed||22)+' px/s</output></div>');}
 function about(){A.openSheet('<div class="sheet-head"><h2>Adaptive reader-Bionic Reading</h2>'+U.button('close-sheet','Close','close')+'</div><img class="about-logo" src="branding/logo.jpg" alt="Adaptive Reader logo"><p>Version 5.2.0 · works offline</p><div class="menu-list">'+U.row('diagnostics','Diagnostics','tune')+U.row('privacy','Privacy','info')+'</div><details class="disclosure"><summary>Supported files</summary><p>TXT, Markdown, PDF, DOCX, PPTX, PNG, JPEG and WebP. Scanned pages need OCR. English is bundled; other OCR languages can be imported.</p></details><details class="disclosure"><summary>Reading & calibration</summary><p>Full screen hides app and system bars. Tap the page or the corner button for controls; Back exits full screen. Calibration compares your reading with and without emphasis. Quick results use two readings per style and are tentative.</p></details>');}
 addEventListener('adaptive-reading-layout',()=>{if(A.settings.ruler)addRuler();});
 addEventListener('resize',()=>{if(A.route==='reader'&&A.settings.ruler)addRuler();});
})();

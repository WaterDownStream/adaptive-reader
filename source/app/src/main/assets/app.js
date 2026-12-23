(function () {
  "use strict";
  const C = window.AdaptiveCore;
  const U=ReaderUI;
  document.querySelectorAll("[data-icon]").forEach(node=>node.innerHTML=U.icon(node.dataset.icon));
  const screen = document.getElementById("screen");
  const sheet = document.getElementById("sheet");
  const backdrop = document.getElementById("sheetBackdrop");
  const toast = document.getElementById("toast");
  const printRoot = document.getElementById("printRoot");

  const PROFILES = [
    {id:"baseline", name:"Plain text", emphasis:0, weight:400, minimumWord:1},
    {id:"soft", name:"Gentle", emphasis:30, weight:600, minimumWord:1},
    {id:"balanced", name:"Balanced", emphasis:40, weight:700, minimumWord:1},
    {id:"classic", name:"Classic", emphasis:45, weight:700, minimumWord:1},
    {id:"strong", name:"Strong", emphasis:52, weight:800, minimumWord:1},
    {id:"selective", name:"Long words", emphasis:48, weight:700, minimumWord:5}
  ];

  const PASSAGES = [
    {
      id:"clock", title:"The clock in the square",
      text:"For decades, the clock in the town square lost exactly four minutes each winter. Local stories blamed the cold, but a repairer found a subtler cause. The stone tower contracted slightly as temperatures fell, shifting the angle of a cable that powered the clock. The mechanism itself remained accurate; the building around it changed. After the cable was rerouted through a flexible guide, the clock kept time through every season.",
      questions:[
        {q:"What directly disturbed the clock?", a:["A shifting cable angle","Frozen gears","A weak battery","Wind on the hands"], correct:0},
        {q:"Why is the story notable?", a:["The surroundings caused the error","The clock was replaced","The myth was confirmed","Winter made time slower"], correct:0}
      ]
    },
    {
      id:"forest", title:"A forest under the pavement",
      text:"When engineers mapped summer temperatures across a city, an old neighbourhood stayed unexpectedly cool. Historical maps revealed that a stream had once crossed the area before being buried in a brick channel. Water still moved below the streets, keeping nearby soil damp and supporting larger trees. The team did not uncover the stream. Instead, it protected the hidden water route and planted along it, turning forgotten infrastructure into a guide for climate planning.",
      questions:[
        {q:"What helped the neighbourhood remain cool?", a:["A buried stream and larger trees","White rooftops alone","Underground trains","Narrower roads"], correct:0},
        {q:"What did planners ultimately do?", a:["Protected and planted along the route","Removed the brick channel","Built a reservoir","Cut the old trees"], correct:0}
      ]
    },
    {
      id:"birds", title:"The birds that waited",
      text:"Researchers offered urban crows two boxes. One gave a small reward immediately; the other opened later with a larger reward. The birds usually waited when the delay was predictable, but chose the immediate box when the timing varied. This did not simply show patience. It showed that waiting depends on trust in the environment. A delayed reward has little value when the rules themselves appear unreliable.",
      questions:[
        {q:"When did the crows usually wait?", a:["When the delay was predictable","Whenever they were hungry","Only in groups","When the small box was hidden"], correct:0},
        {q:"What broader point did the study suggest?", a:["Patience depends on reliable conditions","Crows cannot estimate time","Large rewards always win","Cities reduce animal intelligence"], correct:0}
      ]
    },
    {
      id:"maps", title:"The map with no north",
      text:"A coastal rescue team redesigned its emergency map after volunteers repeatedly turned the old one upside down. The original map placed north at the top, as convention demanded. The new version placed the sea at the bottom and the hills at the top, matching what rescuers actually saw from the harbour. Navigation improved, not because the second map was geographically truer, but because it reduced the mental rotation required during a crisis.",
      questions:[
        {q:"How was the new map oriented?", a:["To match the harbour view","With north at the top","Toward the nearest hospital","By road distance"], correct:0},
        {q:"Why did it work better?", a:["It required less mental rotation","It contained more roads","It was physically larger","It used satellite imagery"], correct:0}
      ]
    },
    {
      id:"seeds", title:"Seeds after the fire",
      text:"After a grassland fire, volunteers rushed to scatter seeds over the blackened ground. Ecologists asked them to wait. Many native plants had stored seeds below the surface, some of which germinated only after heat cracked their coatings. Planting too early could introduce aggressive species and disrupt this recovery. By spring, green shoots appeared without intervention. In this case restraint was not neglect; it was a deliberate part of restoration.",
      questions:[
        {q:"Why did ecologists ask volunteers to wait?", a:["Native seeds could recover after heat","The soil was permanently sterile","Rain was forbidden","Seeds were unavailable"], correct:0},
        {q:"What is the central contrast?", a:["Restraint can be active care","Fire always improves ecosystems","Volunteers caused the fire","All planting is harmful"], correct:0}
      ]
    },
    {
      id:"music", title:"A silent note",
      text:"A pianist practising a difficult passage kept missing the same transition. Repeating the notes faster only made the mistake more stable. Her teacher removed the notes around the transition and asked her to practise the hand movement in silence. Without the pressure to produce sound, she noticed that her wrist was turning too late. When the notes returned, the passage improved. The useful information had been hidden by the very activity she was trying to perfect.",
      questions:[
        {q:"What revealed the pianist's problem?", a:["Practising the movement silently","Playing the whole piece faster","Changing the piano","Memorising the score"], correct:0},
        {q:"What was wrong physically?", a:["Her wrist turned too late","Her left hand was weak","She sat too low","Her fingers were too long"], correct:0}
      ]
    },
    {
      id:"bridge", title:"The bridge that learned",
      text:"Sensors on a pedestrian bridge recorded tiny vibrations every day. Engineers first treated the changing signals as noise caused by crowds and weather. Over several years, however, the pattern became a useful baseline. The bridge was effectively documenting its ordinary life. When one joint began to loosen, the vibration did not merely grow; it departed from the bridge's own seasonal rhythm. Maintenance began before any crack was visible.",
      questions:[
        {q:"What made the sensor data useful?", a:["A long-term ordinary baseline","One extremely large vibration","Visible cracks","A computer replacement"], correct:0},
        {q:"How was the loose joint detected?", a:["Its pattern departed from the seasonal rhythm","The bridge stopped moving","Pedestrians reported noise","The weather became warmer"], correct:0}
      ]
    },
    {
      id:"coral", title:"Borrowed colour",
      text:"Some reef fish appear brilliantly blue even though their skin contains little blue pigment. Microscopic structures scatter particular wavelengths of light, producing colour through geometry rather than dye. When viewed from a different angle, the same patch can darken or shift. The colour belongs neither entirely to the fish nor entirely to the light. It emerges from a specific relationship between structure, illumination, and observer.",
      questions:[
        {q:"How is the blue colour mainly produced?", a:["Microscopic structures scatter light","Blue dye fills the skin","The fish reflects the sky","Water stains the scales"], correct:0},
        {q:"Why can the colour change with angle?", a:["It depends on a geometric relationship","Pigment drains away","The fish becomes colder","The observer loses colour vision"], correct:0}
      ]
    },
    {
      id:"archive", title:"The empty archive",
      text:"A historian studying a century of shipping records noticed that reports of minor accidents suddenly declined. It was tempting to conclude that safety had improved. Yet the change began exactly when a new form required captains to describe incidents in greater detail. Small accidents had not vanished; reporting them had become costly. The archive's silence was evidence, but not of the event the numbers seemed to describe.",
      questions:[
        {q:"Why did reported minor accidents decline?", a:["Reporting became more burdensome","Ships became much safer","Captains forgot how to write","The records were destroyed"], correct:0},
        {q:"What lesson does the passage illustrate?", a:["Missing records can reflect incentives","Archives are never useful","Detailed forms ensure truth","Shipping data is random"], correct:0}
      ]
    },
    {
      id:"tea", title:"The cooling cup",
      text:"Two identical cups of tea were left on a table. Milk was added to the first cup immediately and to the second cup several minutes later. At serving time, the first cup was warmer. Adding milk early lowered the temperature difference between tea and room air, so the mixture lost heat more slowly. The result feels backwards only if cooling is imagined as a fixed amount rather than a rate that depends on temperature difference.",
      questions:[
        {q:"Which cup was warmer at serving time?", a:["The cup receiving milk early","The cup receiving milk later","Both were identical","The passage does not say"], correct:0},
        {q:"What explains the result?", a:["Cooling rate depends on temperature difference","Milk generates heat","Late milk evaporates","Ceramic stores cold"], correct:0}
      ]
    },
    {
      id:"language", title:"A word at the boundary",
      text:"A bilingual child used one language for numbers at school and another while shopping with family. Asked to calculate a price, she answered faster in the language associated with the market, even though formal arithmetic lessons used the other language. Knowledge was not stored in two sealed boxes. Different settings made different routes to the same skill easier to access, revealing how memory is tied to the situations in which it is used.",
      questions:[
        {q:"When was the child faster at price calculations?", a:["In the language used at the market","Only in the school language","When speaking no language","After translating every number"], correct:0},
        {q:"What does the example suggest?", a:["Context shapes access to knowledge","Bilingualism prevents arithmetic","Skills exist in sealed boxes","School learning is useless"], correct:0}
      ]
    },
    {
      id:"shadow", title:"Measuring a shadow",
      text:"An astronomer cannot touch a distant planet, yet can estimate its atmosphere when the planet crosses its star. A tiny fraction of starlight passes through the planet's gases, and different molecules absorb different colours. The result is not a photograph of the atmosphere but a patterned absence in the light. By measuring what is missing, the observer infers what must have stood in the way.",
      questions:[
        {q:"What is measured during the planetary crossing?", a:["Wavelengths missing from starlight","A direct sample of gas","The planet's sound","Surface soil"], correct:0},
        {q:"What enables the atmospheric inference?", a:["Molecules absorb characteristic colours","All planets emit identical light","Stars stop shining","Telescopes touch the planet"], correct:0}
      ]
    }
  ];

  // Original practice passage; never contributes to scores.
  const WARMUP={id:'practice',text:'A neighbourhood library keeps a small shelf beside its entrance. Readers can leave a book there and take another without filling out a form. Each Friday, a volunteer checks the shelf, repairs loose covers, and moves damaged books aside. A handwritten note asks visitors to leave space for the next person. The shelf works because people make small contributions over time. No single visitor needs to keep it full. The volunteer counts books once a week to see whether more space is needed, but does not record who brings or borrows them.',questions:[{q:'When does the volunteer check the shelf?',a:['Each Friday','Every morning','Once a year','Only when it is empty'],correct:0},{q:'What is not recorded?',a:['Who brings or borrows books','How many books are there','Whether covers need repair','Whether more space is needed'],correct:0}]};
  function shuffledPassage(p){return Object.assign({},p,{questions:p.questions.map(q=>{const choices=C.shuffle(q.a.map((text,index)=>({text,correct:index===q.correct})));return {q:q.q,a:choices.map(x=>x.text),correct:choices.findIndex(x=>x.correct)};})});}
  const DEFAULT_PROFILE = {emphasis:40, weight:700, minimumWord:1, fontSize:19, lineHeight:1.65, width:680, font:"system", name:"Balanced"};
  const DEFAULT_SETTINGS = {theme:"system", continuous:false, ruler:false};
  let profile = loadJson("readerProfile", DEFAULT_PROFILE);
  let settings = loadJson("appSettings", DEFAULT_SETTINGS);
  let currentDoc = null;
  let route = "home";
  let calibration = null;
  let historyCache = [];
  let nativeImportBuffer = null;

  let toastTimer = 0;

  function loadJson(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ? Object.assign({}, fallback, value) : Object.assign({}, fallback); }
    catch (_) { return Object.assign({}, fallback); }
  }
  function saveJson(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function formatDate(ms) { try { return new Date(ms).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}); } catch (_) { return ""; } }
  function pct(value) { return Math.max(0, Math.min(100, Math.round(value || 0))); }
  function showToast(message) { clearTimeout(toastTimer); toast.textContent = message; toast.classList.add("show"); toastTimer=setTimeout(()=>toast.classList.remove("show"),2600); }
  function native(url) { location.href = url; }

  const DB = window.AdaptiveDB;
  let routeVersion=0,pendingNative=null,readerReturnRoute='home';
  function cancelWork(){ReaderJobs.cancel();window.dispatchEvent(new Event('adaptive-cancel-work'));}
  function operationScreen(name){window.dispatchEvent(new Event("adaptive-monetization-hide"));screen.innerHTML='<div class="loading"><div><div class="spinner"></div><h2>'+C.escapeHtml(name)+'</h2><p id="importProgress" role="status">Processing locally…</p><button class="secondary" data-action="cancel-operation">Cancel</button></div></div>';}
  function operationProgress(label,n,total){const out=document.getElementById('importProgress');if(out)out.textContent=label+' '+n+' of '+total;}

  function applyAppearance() {
    const systemDark = typeof matchMedia === "undefined" || matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = settings.theme === "system" ? (systemDark ? "dark":"light") : settings.theme;
    window.AndroidFiles?.setAppearance?.(document.documentElement.dataset.theme);
    const fonts={system:"system-ui,-apple-system,sans-serif",serif:"Georgia,'Times New Roman',serif",humanist:"'Trebuchet MS',system-ui,sans-serif",mono:"ui-monospace,monospace"};
    const style=document.documentElement.style;
    style.setProperty("--reader-size",profile.fontSize+"px"); style.setProperty("--reader-line",profile.lineHeight);
    style.setProperty("--reader-width",profile.width+"px"); style.setProperty("--reader-font",fonts[profile.font]||fonts.system);
  }

  function setRoute(next) {
    if(next==='reader'&&route!=='reader')readerReturnRoute=route==='library'?'library':'home';
    routeVersion++;cancelWork();window.dispatchEvent(new CustomEvent("adaptive-route-change",{detail:{from:route,to:next}}));
    if(calibration&&calibration.mode==='reading'&&next!=='calibration'){calibration.interrupted=true;calibration.mode='ready';}
    if(next!=='reader')window.ReadingMode?.leave();
    closeSheet();
    if (next === "reader" && !currentDoc) next="home";
    route=next;document.body.dataset.route=route;
    document.querySelectorAll(".bottom-nav button").forEach(button=>{button.classList.toggle("active",button.dataset.go===route);button.setAttribute("aria-current",button.dataset.go===route?"page":"false");});
    screen.className = route === "reader" ? "reader-screen" : "";
    render();
    screen.scrollTop=0;
  }

  function render() {
    const version=routeVersion;const failure=error=>{if(version!==routeVersion)return;screen.innerHTML='<div class="screen-inner"><h2>Could not load this screen</h2><p>'+C.escapeHtml(error.message||String(error))+'</p><button class="primary" data-go="'+C.escapeHtml(route)+'">Try again</button></div>';};
    try{const result=route==='home'?renderHome():route==='reader'?renderReader():route==='library'?renderLibrary():route==='calibration'?renderCalibration():renderSettings();Promise.resolve(result).then(()=>{if(version===routeVersion)window.dispatchEvent(new Event('adaptive-screen-ready'));}).catch(failure);}catch(error){failure(error);}
  }

  async function renderHome() {
    const version=routeVersion,docs=await DB.summaries();if(version!==routeVersion)return;docs.sort((a,b)=>b.lastOpenedAt-a.lastOpenedAt);const recent=docs[0];
    screen.innerHTML='<div class="screen-inner home-screen"><h1>A little time<br>to read.</h1><div class="hero-actions"><button class="primary" data-action="open">'+U.icon('plus')+'Open a file</button><button class="secondary" data-action="paste">'+U.icon('copy')+'Paste text</button></div>'+(recent?'<div class="section-heading"><h2>Continue reading</h2><button class="quiet" data-go="library">See all</button></div><button class="continue-card" data-action="open-doc" data-id="'+C.escapeHtml(recent.id)+'">'+ReaderThumbnails.cover(recent)+'<span class="continue-copy"><strong>'+C.escapeHtml(recent.title)+'</strong><small>'+C.escapeHtml(recent.type)+' · '+(recent.currentSection+1)+' / '+recent.sectionCount+'</small><span class="progress"><i style="width:'+pct((recent.currentSection+1)/recent.sectionCount*100)+'%"></i></span><span class="continue-label">Continue '+U.icon('next')+'</span></span></button>':'<button class="sample-card" data-action="sample"><span class="sample-mark" aria-hidden="true">Aa</span><span><strong>Try a short read</strong><small>No file needed</small></span>'+U.icon('next')+'</button>')+'<button class="tune-card" data-go="calibration">'+U.icon('tune')+'<span><strong>Make it yours</strong><small>A 3-minute style check</small></span>'+U.icon('next')+'</button></div>';ReaderThumbnails.mount(screen);
  }

  function pasteScreen() {
    closeSheet();routeVersion++;cancelWork();
    screen.innerHTML='<div class="screen-inner"><h1>Paste and read</h1><textarea id="pasteInput" class="paste-box" placeholder="Paste an article, notes, or any text here…" autofocus></textarea><div class="button-row"><button class="secondary" data-go="home">Cancel</button><button class="primary" data-action="read-paste">Open in reader</button></div></div>';
    setTimeout(()=>document.getElementById("pasteInput")?.focus(),50);
  }

  async function importDocument(name,mime,data,sourceUri,existingJob,countImport=true) {
    closeSheet();window.ReadingMode?.leave();
    const job=existingJob||ReaderJobs.begin('Import');const version=++routeVersion;operationScreen('Processing '+name);
    try {
      job.check();let fingerprint;
      // Calculate before the parser worker detaches the transferable buffer.
      if(countImport&&window.crypto?.subtle)try{const bytes=data instanceof Uint8Array?data:C.base64ToBytes(data);fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}catch(_){}
      job.check();const doc=await parseImportedFile(name,mime,data,sourceUri||'',job.signal);job.check();
      doc.lastOpenedAt=Date.now();doc.metadata={...doc.metadata,importedFile:countImport};let blob;
      if(doc.type==='PDF'||doc.type==='IMAGE'){const bytes=data instanceof Uint8Array?data:C.base64ToBytes(data);blob=new Blob([bytes],{type:mime||'application/octet-stream'});}
      let result={doc,counted:false};
      if(fingerprint){try{if(blob)await DB.seedLegacyOriginal(fingerprint,blob);job.check();result=await DB.saveImported(doc,blob,fingerprint);}catch(_){job.check();await DB.saveDocument(doc,blob);}}else await DB.saveDocument(doc,blob);
      job.check();job.finish();currentDoc=result.doc;setRoute('reader');if(result.counted)window.dispatchEvent(new Event('adaptive-counted-import'));showToast(result.counted?'Document imported':'Ready to read');
    } catch(error) {if(job.signal.aborted||error.name==='AbortError'){if(version===routeVersion){job.finish();setRoute('home');showToast('Document opening cancelled');}return;}job.finish();NativeImport.failure(error.message||String(error));}
    finally {job.finish();}
  }
  function parseImportedFile(name,mime,data,sourceUri,signal) {
    const bytes=data instanceof Uint8Array?data:C.base64ToBytes(data),lower=String(name||'').toLowerCase();
    if(lower.endsWith('.pdf')||mime==='application/pdf')return AdaptivePdf.parse(name,bytes,operationProgress,{signal});
    if(/^image\//.test(mime)||/\.(png|jpe?g|webp)$/i.test(name)){const doc=C.parseText(name.replace(/\.[^.]+$/,''),'Image ready for text recognition.');doc.type='IMAGE';doc.metadata={scanned:true};doc.sections[0].blocks=[];doc.sections[0].wordCount=0;doc.sections[0].needsOcr=true;return Promise.resolve(doc);}
    return new Promise((resolve,reject)=>{
      if(signal?.aborted){reject(ReaderJobs.cancelled());return;}let worker,timer;
      const done=(error,value)=>{clearTimeout(timer);worker?.terminate();signal?.removeEventListener('abort',cancel);error?reject(error):resolve(value);};
      const cancel=()=>done(ReaderJobs.cancelled());signal?.addEventListener('abort',cancel,{once:true});
      try{worker=new Worker('parser-worker.js');worker.onmessage=e=>done(e.data.ok?null:new Error(e.data.error||'Document parsing failed'),e.data.document);worker.onerror=()=>done(new Error('Document worker failed. Reopen the app and try again.'));
        timer=setTimeout(()=>done(new Error('Document parsing timed out. Try a smaller document.')),120000);worker.postMessage({name,mime,bytes},[bytes.buffer]);
      }catch(error){done(error);}
    });
  }


  function sectionBody(section) {
    const nativePage=(section.blocks||[]).find(block=>block.type==="nativePdfPage");
    if(nativePage)return '<div class="notice">This earlier build did not retain the original PDF. Reimport it to extract text and enable OCR.</div>';
    return '<span class="section-kicker">'+C.escapeHtml(section.title)+'</span>'+C.sectionHtml(section,profile);
  }

  function normalizedBookmarks() {
    if(!currentDoc)return [];
    const limit=currentDoc.sections.length;
    const values=Array.isArray(currentDoc.bookmarks)?currentDoc.bookmarks:[];
    currentDoc.bookmarks=Array.from(new Set(values.map(Number).filter(value=>Number.isInteger(value)&&value>=0&&value<limit))).sort((a,b)=>a-b);
    return currentDoc.bookmarks;
  }

  function readingEstimate(section) {
    const words=C.sectionWordCount(section), minutes=C.readingMinutes(words,220);
    const duration=!minutes?"0 min":minutes<1?"<1 min":"~"+Math.ceil(minutes)+" min";
    return {words,duration};
  }

  function installReaderNavigation() {
    const scroller=document.getElementById("readerScroller");
    if(!scroller||scroller.querySelector("section[data-section]"))return;
    let startX=0,startY=0,tracking=false;
    scroller.addEventListener("touchstart",event=>{if(event.touches.length!==1)return;startX=event.touches[0].clientX;startY=event.touches[0].clientY;tracking=true;},{passive:true});
    scroller.addEventListener("touchend",event=>{if(!tracking||!event.changedTouches.length)return;tracking=false;const dx=event.changedTouches[0].clientX-startX,dy=event.changedTouches[0].clientY-startY;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.4)moveSection(dx<0?1:-1);},{passive:true});
  }

  function renderReader() {
    if (!currentDoc) { setRoute("home"); return; }
    const index=Math.max(0,Math.min(currentDoc.sections.length-1,currentDoc.currentSection||0)); currentDoc.currentSection=index;
    const bookmarks=normalizedBookmarks(),bookmarked=bookmarks.includes(index);
    const nativeFallback=currentDoc.metadata&&currentDoc.metadata.nativePdfFallback;
    const continuous=settings.continuous && currentDoc.sections.length<=30 && !nativeFallback && currentDoc.type!=='PDF' && currentDoc.type!=='IMAGE';
    const body=continuous?currentDoc.sections.map((section,i)=>'<section data-section="'+i+'">'+sectionBody(section)+'</section>').join('<hr style="border:0;border-top:1px solid var(--line);margin:3em 0">'):sectionBody(currentDoc.sections[index]);
    screen.innerHTML='<div class="reader-titlebar"><button class="icon-button" data-action="reader-back" aria-label="Back">'+U.icon('back')+'</button><div class="reader-title"><strong>'+C.escapeHtml(currentDoc.title)+'</strong></div><div class="reader-title-actions">'+U.button('fullscreen','Full screen','expand')+U.button('reading-menu','Reading options','more')+'</div></div><div class="reader-scroller" id="readerScroller"><article class="reader-paper" id="readerPaper"><div id="pageText">'+body+'</div></article></div><div class="reader-controls"><button data-action="prev-section" aria-label="Previous page" '+(index===0||continuous?'disabled':'')+'>'+U.icon('back')+'</button><button class="page-info" data-action="reader-navigation" aria-label="Go to page or bookmark"><strong>'+ (continuous?C.escapeHtml(currentDoc.sections[index].title):(index+1)+' <span class="page-separator">/</span> '+currentDoc.sections.length)+'</strong></button><button data-action="next-section" aria-label="Next page" '+(index===currentDoc.sections.length-1||continuous?'disabled':'')+'>'+U.icon('next')+'</button></div>'+U.button('fullscreen-controls','Show reading controls','more','fullscreen-handle','id="fullscreenHandle" hidden aria-expanded="false"');
    installReaderNavigation();
    window.dispatchEvent(new Event('adaptive-reader-rendered'));
  }

  function moveSection(delta) {
    if(!currentDoc)return;
    const next=Math.max(0,Math.min(currentDoc.sections.length-1,(currentDoc.currentSection||0)+delta));
    if(next==currentDoc.currentSection)return;
    currentDoc.currentSection=next; currentDoc.lastOpenedAt=Date.now(); DB.put("documents",currentDoc).catch(()=>{}); renderReader();
  }

  async function goToSection(index) {
    if(!currentDoc)return;
    const next=Math.max(0,Math.min(currentDoc.sections.length-1,Number(index)||0));
    delete currentDoc.continuousScroll;currentDoc.currentSection=next;currentDoc.lastOpenedAt=Date.now();await DB.put("documents",currentDoc).catch(()=>{});closeSheet();setRoute("reader");
  }

  function navigationSheet() {
    if(!currentDoc){showToast("Open a document first");return;}
    const bookmarks=normalizedBookmarks(),unit=currentDoc.type==="PDF"?"page":currentDoc.type==="PPTX"?"slide":"section";
    const bookmarkHtml=bookmarks.length?bookmarks.map(index=>'<button class="search-hit" data-action="bookmark-hit" data-index="'+index+'"><small>'+C.escapeHtml(unit)+' '+(index+1)+'</small>'+C.escapeHtml(currentDoc.sections[index].title)+'</button>').join(''):'<p>No bookmarks yet.</p>';
    openSheet('<div class="sheet-head"><h2>Pages & bookmarks</h2>'+U.button('close-sheet','Close','close')+'</div><div class="search-bar"><input class="text-input" id="sectionJumpInput" type="number" inputmode="numeric" min="1" max="'+currentDoc.sections.length+'" value="'+((currentDoc.currentSection||0)+1)+'" aria-label="'+unit+' number"><button class="primary" data-action="go-section">Go</button></div><button class="quiet" data-action="toggle-bookmark">'+U.icon('bookmark')+(bookmarks.includes(currentDoc.currentSection||0)?'Remove this bookmark':'Bookmark this '+unit)+'</button><h3>Bookmarks</h3><div class="search-results">'+bookmarkHtml+'</div>');
  }

  async function renderLibrary(){const version=routeVersion;const docs=await DB.summaries();if(version!==routeVersion||route!=='library')return;LibraryTools.render(docs);}

  let sheetReturnFocus=null;
  function openSheet(html) {sheet.dataset.jobId="";sheetReturnFocus=document.activeElement;sheet.innerHTML=html; sheet.hidden=false; backdrop.hidden=false;sheet.scrollTop=0;window.dispatchEvent(new Event("adaptive-sheet-open"));sheet.setAttribute('aria-label',sheet.querySelector('h2')?.textContent||'Reader options');document.getElementById('app').inert=true;requestAnimationFrame(()=>sheet.querySelector("input,button,select,textarea")?.focus({preventScroll:true})); }
  function closeSheet(){if(!sheet.hidden)window.dispatchEvent(new Event("adaptive-sheet-close"));sheet.hidden=true;backdrop.hidden=true;sheet.innerHTML="";document.getElementById('app').inert=false;if(sheetReturnFocus?.isConnected)sheetReturnFocus.focus();sheetReturnFocus=null;}

  function readerSettingsSheet() {
    openSheet('<div class="sheet-head"><h2>Reading style</h2><button class="sheet-close" data-action="close-sheet" aria-label="Close">'+U.icon('close')+'</button></div><div class="style-preview" id="stylePreview">'+C.adaptiveHtml('A little room to think. A little time to read.',profile)+'</div><div class="segmented style-presets">'+['baseline','soft','balanced','strong'].map(id=>'<button data-action="style-preset" data-id="'+id+'" aria-pressed="'+(profile.emphasis===PROFILES.find(p=>p.id===id).emphasis&&profile.minimumWord===PROFILES.find(p=>p.id===id).minimumWord&&(!profile.emphasis||profile.weight===PROFILES.find(p=>p.id===id).weight))+'">'+(id==='baseline'?'Plain':PROFILES.find(p=>p.id===id).name)+'</button>').join('')+'</div>'+rangeSetting('Text size','fontSize',profile.fontSize,14,32,1,'')+rangeSetting('Emphasis','emphasis',profile.emphasis,0,75,1,'%')+'<details class="disclosure"><summary>Fine-tune</summary>'+rangeSetting('Weight','weight',profile.weight,400,900,100,'')+rangeSetting('Minimum word length','minimumWord',profile.minimumWord,1,8,1,'+')+rangeSetting('Line spacing','lineHeight',profile.lineHeight,1.25,2.1,.05,'×')+rangeSetting('Reading width','width',profile.width,320,900,20,'px')+'<div class="setting"><label for="readingFont">Font</label><select id="readingFont" data-profile="font"><option value="system">System</option><option value="serif">Book serif</option><option value="humanist">Humanist</option><option value="mono">Monospace</option></select></div><label class="check-label"><input type="checkbox" data-setting="continuous" '+(settings.continuous?'checked':'')+'> Continuous sections</label><p class="field-note">Up to 30 text sections. PDFs stay paged.</p><button class="quiet" data-action="reset-profile">Reset style</button></details><button class="primary wide" data-action="close-sheet">Done</button>');const select=sheet.querySelector('[data-profile="font"]');if(select)select.value=profile.font;
  }

  function rangeSetting(label,key,value,min,max,step,suffix){return '<div class="setting"><div class="setting-head"><label for="range-'+key+'">'+label+'</label><span id="value-'+key+'">'+formatSetting(value,step)+suffix+'</span></div><input id="range-'+key+'" type="range" data-profile="'+key+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></div>';}
  function formatSetting(value,step){return step<1?Number(value).toFixed(2):Math.round(value);}

  function searchSheet() {
    if(!currentDoc){showToast("Open a document first");return;}
    openSheet('<div class="sheet-head"><h2>Search document</h2><button class="sheet-close" data-action="close-sheet">×</button></div><div class="search-bar"><input class="text-input" id="searchInput" aria-label="Search document" placeholder="Find in document"><button class="primary" data-action="run-search">Search</button></div><div id="searchResults" class="search-results"></div>');
  }
  function runSearch(){const input=document.getElementById("searchInput"),out=document.getElementById("searchResults");if(!input||!out)return;const q=input.value.trim();if(!q){out.innerHTML="<p>Enter a search term.</p>";return;}const lower=q.toLocaleLowerCase(),hits=[];currentDoc.sections.forEach((section,index)=>{const text=(section.blocks||[]).map(blockTextForSearch).join(" ");const pos=text.toLocaleLowerCase().indexOf(lower);if(pos>=0){const start=Math.max(0,pos-55),end=Math.min(text.length,pos+q.length+85);let snippet=C.escapeHtml(text.slice(start,end));const safe=C.escapeHtml(q);snippet=snippet.replace(new RegExp(safe.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i"),m=>"<mark>"+m+"</mark>");hits.push({index,title:section.title,snippet});}});out.innerHTML=hits.length?hits.slice(0,100).map(hit=>'<button class="search-hit" data-action="search-hit" data-index="'+hit.index+'"><small>'+C.escapeHtml(hit.title)+'</small>'+hit.snippet+'</button>').join(''):'<div class="empty">No matches</div>';}
  function blockTextForSearch(block){return block.type==="table"?(block.rows||[]).flat().join(" "):block.type==="list"?(block.items||[]).join(" "):block.text||"";}

  function exportSheet(){if(!currentDoc||!C.documentText(currentDoc).trim()){showToast('Recognize text before exporting.');return;}const missing=currentDoc.sections.filter(s=>s.needsOcr).length;if(missing&&!confirm(missing+' pages need OCR. Export the available text?'))return;openSheet('<div class="sheet-head"><h2>Export</h2><button class="sheet-close" data-action="close-sheet" aria-label="Close">'+U.icon('close')+'</button></div><div class="menu-list">'+U.row('export','Adaptive HTML','file','Entire document','data-kind="html"')+U.row('print','Save as PDF','export','Android print dialog')+U.row('export','Plain text','file','Entire document','data-kind="text"')+'</div>');}

  function renderCalibration() {
    if(!calibration){renderCalibrationIntro();return;}
    if(calibration.finished){renderCalibrationResults();return;}
    if(calibration.mode==="saving"||calibration.mode==="save-error")return;
    if(calibration.mode==="ready")renderTrialReady(); else if(calibration.mode==="reading")renderTrialReading(); else renderTrialQuestions();
  }
  function renderCalibrationIntro(){screen.innerHTML='<div class="screen-inner calibration-shell"><span class="eyebrow">Your reading style</span><h1>Find your rhythm.</h1><p class="subtitle">A quick comparison of plain text and two emphasis styles.</p><div class="calibration-preview" aria-hidden="true"><span>Read naturally.</span><span><b>Re</b>ad <b>natu</b>rally.</span></div><div class="calibration-facts"><span>6 short passages</span><span>~3 minutes</span></div><button class="primary wide" data-action="start-calibration">Start quick calibration</button><details class="disclosure"><summary>More options</summary><div class="menu-list">'+ReaderUI.row('practice-calibration','Practice first','play','One unscored passage')+ReaderUI.row('start-calibration','Extended calibration','tune','12 passages · six styles','data-mode="full"')+'</div></details><details class="disclosure"><summary>How it works</summary><p>Read normally, then answer two questions. Plain text is always included; faster reading only scores well if you understand it. Quick results are tentative. The extended test compares more styles and repeats its finalists.</p></details></div>';}
  function startCalibration(mode='quick',practice=false){
    const passages=C.shuffle(PASSAGES).map(shuffledPassage),quick=mode!=='full';let profiles;
    if(quick){const choices=[PROFILES[0],PROFILES[2],PROFILES[5]],first=C.shuffle(choices),second=C.shuffle(choices);if(first[2].id===second[0].id)second.push(second.shift());profiles=[...first,...second];}
    else profiles=C.shuffle(PROFILES);
    calibration={kind:quick?'quick':'full',total:quick?6:12,stage:1,queue:profiles.map((p,i)=>({profile:p,passage:passages[i]})),remaining:passages.slice(6),practice:practice||!quick,practicePassage:shuffledPassage(WARMUP),current:0,trials:[],mode:'ready',answers:[],startedAt:0,finished:false};renderCalibration();
  }
  function currentTrial(){return calibration.practice?{profile:PROFILES[0],passage:calibration.practicePassage}:calibration.queue[calibration.current];}
  function trialLabel(){return calibration.practice?'Practice':(calibration.trials.length+1)+' / '+calibration.total;}
  function renderTrialReady(){screen.innerHTML='<div class="calibration-shell"><div class="trial-meta"><span>'+trialLabel()+'</span><span>'+(calibration.practice?'Unscored':'Ready when you are')+'</span></div><div class="progress"><i style="width:'+pct(calibration.trials.length/calibration.total*100)+'%"></i></div><div class="ready-panel"><div><div class="ready-ring">'+ReaderUI.icon('play')+'</div><h1>Ready?</h1><p>'+(calibration.interrupted?'That reading was interrupted. Let’s retry.':'Read at your usual pace.')+'</p><button class="primary" data-action="begin-trial">Begin reading</button></div></div></div>';}
  function renderTrialReading(){const t=currentTrial(),passage=t.passage.text.split(/\n{2,}/).map(p=>'<p>'+C.adaptiveHtml(p,Object.assign({},profile,t.profile))+'</p>').join('');screen.innerHTML='<div class="calibration-shell"><div class="trial-meta"><span>'+trialLabel()+'</span></div><article class="trial-passage">'+passage+'</article><button class="primary wide trial-done" data-action="done-reading">Done reading</button></div>';screen.scrollTop=0;}
  function renderTrialQuestions(){const trial=currentTrial(),qi=calibration.answers.length,q=trial.passage.questions[qi];if(!q)return;screen.innerHTML='<div class="calibration-shell"><div class="trial-meta"><span>'+trialLabel()+'</span><span>Question '+(qi+1)+' of 2</span></div><div class="question"><h2>'+C.escapeHtml(q.q)+'</h2><div class="answers">'+q.a.map((answer,ai)=>'<button class="answer" data-action="answer" data-q="'+qi+'" data-a="'+ai+'"><span class="answer-letter">'+String.fromCharCode(65+ai)+'</span><span>'+C.escapeHtml(answer)+'</span></button>').join('')+'</div></div></div>';screen.scrollTop=0;}
  function finishTrial(){if(calibration.mode!=='reading')return;const t=currentTrial(),seconds=Math.max(.001,(performance.now()-calibration.startedAt)/1000),words=C.wordCount(t.passage.text),wpm=words/(seconds/60);if(seconds<3){calibration.mode='ready';renderCalibration();showToast('Too brief to measure. Please read the passage.');return;}calibration.elapsed=seconds;calibration.wpm=wpm;calibration.ease=null;calibration.effort=null;calibration.answers=[];calibration.answerAfter=0;calibration.mode='questions';renderCalibration();}
  function chooseAnswer(qi,ai){if(calibration?.mode!=='questions'||qi!==calibration.answers.length||performance.now()<(calibration.answerAfter||0))return;const q=currentTrial().passage.questions[qi];if(!q||!Number.isInteger(ai)||ai<0||ai>=q.a.length)return;calibration.answers.push(ai);calibration.answerAfter=performance.now()+250;if(calibration.answers.length===2)submitTrial();else renderTrialQuestions();}
  function submitTrial(){
    if(calibration?.mode!=='questions'||calibration.answers.length!==2)return;
    if(calibration.practice){calibration.practice=false;calibration.interrupted=false;calibration.mode='ready';calibration.answers=[];renderCalibration();return;}
    const t=currentTrial();let correct=0;t.passage.questions.forEach((q,i)=>{if(calibration.answers[i]===q.correct)correct++;});const comprehension=correct/t.passage.questions.length;
    calibration.trials.push({profileId:t.profile.id,profileName:t.profile.name,passageId:t.passage.id,stage:calibration.kind==='quick'?(calibration.trials.length<3?1:2):calibration.stage,seconds:calibration.elapsed,words:C.wordCount(t.passage.text),wpm:calibration.wpm,comprehension,effective:C.effectiveScore(calibration.wpm,comprehension),ease:null,effort:null,answers:calibration.answers.slice(),flag:calibration.wpm>900?'very-fast':comprehension===0?'no-comprehension':'',repeated:!!calibration.interrupted});
    calibration.current++;calibration.interrupted=false;
    if(calibration.current<calibration.queue.length){calibration.mode='ready';calibration.answers=[];renderCalibration();return;}
    if(calibration.kind==='full'&&calibration.stage===1){const summaries=C.summarizeTrials(calibration.trials),non=summaries.filter(s=>s.profileId!=='baseline').slice(0,2).map(s=>PROFILES.find(p=>p.id===s.profileId)),finalists=[PROFILES[0],...non],profiles=[...C.shuffle(finalists),...C.shuffle(finalists)];calibration.stage=2;calibration.queue=profiles.map((p,i)=>({profile:p,passage:calibration.remaining[i]}));calibration.current=0;calibration.mode='ready';renderCalibration();}
    else completeCalibration();
  }
  async function completeCalibration(){
    const session=calibration;if(session.mode==='saving'||session.finished)return;session.mode='saving';
    screen.innerHTML='<div class="loading"><div><div class="spinner"></div><p>Saving your results…</p></div></div>';
    const finalists=C.summarizeTrials(session.trials).filter(s=>session.queue.some(t=>t.profile.id===s.profileId)).sort((a,b)=>b.meanEffective-a.meanEffective||(a.profileId==='baseline'?-1:b.profileId==='baseline'?1:0));
    const winner=finalists[0],winningProfile=PROFILES.find(p=>p.id===winner.profileId),baseline=finalists.find(s=>s.profileId==='baseline'),relative=baseline?.meanEffective?((winner.meanEffective/baseline.meanEffective)-1)*100:null;
    const run={id:'run-'+Date.now()+'-'+Math.random().toString(36).slice(2,6),date:Date.now(),winner:winningProfile.name,winnerId:winner.profileId,meanWpm:winner.meanWpm,comprehension:winner.meanComprehension,effective:winner.meanEffective,relativeBaseline:relative||0,baselineComparisonAvailable:relative!==null,trials:session.trials,summaries:finalists,kind:session.kind,method:session.kind==='quick'?'3.5 quick; 3 fixed profiles x 2; 6 randomized passages':'3.5 extended; 6-profile screening; baseline retained; 12 trials',flagged:session.trials.filter(t=>t.flag).length};
    try{await DB.put('history',run);}catch(e){session.mode='save-error';session.result=run;if(calibration===session&&route==='calibration'){screen.innerHTML='<div class="screen-inner"><h2>Could not save results</h2><p>'+C.escapeHtml(e.message)+'</p><button class="primary" data-action="retry-calibration-save">Retry</button></div>';}return;}
    session.finished=true;session.result=run;if(calibration===session&&route==='calibration')renderCalibration();
  }
  function renderCalibrationResults(){const run=calibration.result,summaries=run.summaries,winner=summaries[0],quick=run.kind==='quick',flagged=run.flagged>0,overlap=summaries.slice(1).some(s=>Math.max(s.ciLow,winner.ciLow)<=Math.min(s.ciHigh,winner.ciHigh));
    screen.innerHTML='<div class="screen-inner calibration-shell"><span class="eyebrow">'+(quick?'Quick comparison':'Calibration complete')+'</span><h1>'+(flagged?'Try another round':C.escapeHtml(run.winner))+'</h1><p class="subtitle">'+(flagged?'Some readings were too fast or missed both questions.':winner.profileId==='baseline'?'Plain text scored best in this run.':'The highest-scoring style in this run.')+'</p><div class="result-sample">'+C.adaptiveHtml('A little room to think. A little time to read.',Object.assign({},profile,PROFILES.find(p=>p.id===run.winnerId)))+'</div><div class="stat-row"><div class="stat"><strong>'+winner.meanWpm.toFixed(0)+'</strong><small>words / min</small></div><div class="stat"><strong>'+pct(winner.meanComprehension*100)+'%</strong><small>understood</small></div><div class="stat"><strong>'+(run.baselineComparisonAvailable?(run.relativeBaseline>0?'+':'')+run.relativeBaseline.toFixed(0)+'%':'—')+'</strong><small>vs plain text</small></div></div><p class="result-caution">'+(flagged?'Repeat before relying on this result.':overlap?'No clear separation yet. Try the style, or repeat to check.':'A promising result. Repeat to check.')+'</p><div class="button-row">'+(!flagged?'<button class="primary" data-action="apply-result">Use this style</button>':'')+'<button class="secondary" data-action="new-calibration">Try again</button></div><details class="disclosure"><summary>Trial details</summary><div class="comparison-list">'+summaries.map(s=>'<div><strong>'+C.escapeHtml(PROFILES.find(p=>p.id===s.profileId)?.name||s.profileId)+'</strong><span>'+s.meanEffective.toFixed(0)+' effective WPM · '+pct(s.meanComprehension*100)+'% correct</span><small>n = '+s.n+' · approximate 95% CI '+s.ciLow.toFixed(0)+'–'+s.ciHigh.toFixed(0)+'</small></div>').join('')+'</div><p>'+(quick?'Only two readings per style; this is a tentative comparison of three styles. ':'Only three readings per finalist. ')+'Intervals describe effective WPM and can be very wide. They do not establish a reliable benefit. Correctness adjusts the speed score; overlapping intervals do not prove equal performance. Familiarity, fatigue and short passages affect results. Your saved style changes only when you choose Use this style.</p></details></div>';}

  async function renderSettings(){const version=routeVersion;const history=await DB.all('history');if(version!==routeVersion||route!=='settings')return;history.sort((a,b)=>b.date-a.date);historyCache=history;screen.innerHTML='<div class="screen-inner settings-screen"><h1>Settings</h1><div class="menu-list">'+U.row('reader-settings','Reading style','tune',profile.name||'Custom')+'</div><h2>Appearance</h2><div class="segmented">'+['system','light','dark','sepia'].map(v=>'<button data-action="theme" data-theme="'+v+'" class="'+(settings.theme===v?'active':'')+'">'+v[0].toUpperCase()+v.slice(1)+'</button>').join('')+'</div><h2>Your reader</h2><div class="menu-list">'+U.row('ocr-languages','OCR languages','scan',(settings.ocrLanguage||'eng')==='eng'?'English':settings.ocrLanguage)+U.row('library-options','Library & backups','library')+U.row('calibration-history','Calibration history','tune',history.length+' runs')+U.row('about-app','About & help','info')+'</div><details class="disclosure danger-disclosure"><summary>Reset reader data</summary><p>Removes documents, originals, language packs, settings and calibration history from this app. Back up first if you need them.</p><button class="danger-button wide" data-action="reset-all">Delete library & reading data</button></details></div>';}
  function historySheet(){openSheet('<div class="sheet-head"><h2>Calibration history</h2><button class="sheet-close" data-action="close-sheet" aria-label="Close">'+U.icon('close')+'</button></div>'+(historyCache.length?'<div class="history-list">'+historyCache.map(run=>'<div><span><strong>'+C.escapeHtml(run.winner)+'</strong><small>'+formatDate(run.date)+' · '+(run.trials?.length||0)+' readings</small><small>'+run.meanWpm.toFixed(0)+' WPM · '+pct(run.comprehension*100)+'% correct</small></span>'+U.button('delete-history','Delete run','close','icon-button','data-id="'+C.escapeHtml(run.id)+'"')+'</div>').join('')+'</div><div class="button-row"><button class="secondary" data-action="export-history" data-kind="csv">Export CSV</button><button class="secondary" data-action="export-history" data-kind="json">Export JSON</button></div>':'<div class="empty">No completed runs yet.</div>'));}

  function historyExport(kind){const rows=historyCache;if(kind==="json")return JSON.stringify(rows,null,2);const header="run_id,date,winner,profile_id,stage,passage_id,seconds,words,wpm,comprehension,effective_wpm,ease,effort,flag,repeated\n";return header+rows.flatMap(run=>(run.trials||[]).map(t=>[run.id,new Date(run.date).toISOString(),run.winner,t.profileId,t.stage,t.passageId,t.seconds.toFixed(3),t.words,t.wpm.toFixed(3),t.comprehension.toFixed(3),t.effective.toFixed(3),t.ease||"",t.effort||"",t.flag||"",!!t.repeated].map(v=>{let text=String(v);if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}).join(','))).join('\n');}

  window.NativeImport={
    receive:importDocument,
    async sharedText(text){if(typeof text!=='string'||!text.trim()){showToast('No text was shared');return;}if(text.length>1000000){showToast('Shared text is too large. Open it as a file.');return;}await importDocument('Shared text.txt','text/plain',C.utf8ToBytes(text),null,null,false);},
    loading(request){closeSheet();window.ReadingMode?.leave();routeVersion++;cancelWork();const job=ReaderJobs.begin('Opening file');pendingNative={request,job,version:routeVersion};operationScreen('Opening your file…');},
    failure(message,request){if(request!==undefined&&(!pendingNative||pendingNative.request!==request||pendingNative.job.signal.aborted))return;routeVersion++;pendingNative?.job.finish();screen.innerHTML='<div class="screen-inner"><div class="empty"><h2>Could not open this file</h2><p>'+C.escapeHtml(message)+'</p><div class="button-row"><button class="primary" data-action="open">Choose a file</button><button class="secondary" data-go="home">Home</button></div></div></div>';},
    async fromUrl(name,mime,url,request,mode='document'){
      const job=pendingNative?.request===request?pendingNative.job:null;
      try{if(!job)return;job.check();const response=await fetch(url,{signal:job.signal});if(!response.ok)throw new Error('The selected file could not be read.');const blob=await response.blob();job.check();
        if(mode==='backup'||/\.arbackup$/i.test(name))await LibraryTools.restore(blob,job);
        else if(mode==='language'||/\.traineddata$/i.test(name))await LibraryTools.importLanguage(name,blob,job);
        else await importDocument(name,mime,new Uint8Array(await blob.arrayBuffer()),url,job);
      }catch(error){if(job&&!job.signal.aborted&&error.name!=='AbortError')this.failure(error.message,request);else if(job&&pendingNative?.version===routeVersion){job.finish();setRoute('home');showToast('File opening cancelled');}}
      finally{job?.finish();native('adaptive:import-complete:'+url.split('/').pop());}
    }
  };

  window.NativeExport={
    html(){if(!currentDoc)return null;return C.bytesToBase64(C.utf8ToBytes(C.exportHtml(currentDoc,profile)));},
    text(){if(!currentDoc)return null;return C.bytesToBase64(C.utf8ToBytes(C.documentText(currentDoc)));},
    csv(){return C.bytesToBase64(C.utf8ToBytes(historyExport("csv")));},
    json(){return C.bytesToBase64(C.utf8ToBytes(historyExport("json")));}
  };

  function preparePrint(){if(!currentDoc||!C.documentText(currentDoc).trim()){showToast("Open a document first");return;}printRoot.innerHTML='<h1>'+C.escapeHtml(currentDoc.title)+'</h1>'+currentDoc.sections.map(section=>'<section><div class="section-kicker">'+C.escapeHtml(section.title)+'</div>'+C.sectionHtml(section,profile)+'</section>').join('');setTimeout(()=>native("adaptive:print"),80);}

  document.addEventListener("click",async event=>{
    const target=event.target.closest("[data-action],[data-go]"); if(!target)return;
    if(target.dataset.go){setRoute(target.dataset.go);return;}
    const action=target.dataset.action;
    if(action==='reader-back'){window.AdaptiveBack();return;}
    try {
    if(action==="open"){cancelWork();native("adaptive:open");}
    else if(action==="cancel-operation"){cancelWork();native("adaptive:cancel-import");setRoute("home");showToast("Operation cancelled");}
    else if(action==="paste")pasteScreen();
    else if(action==="read-paste"){const text=document.getElementById("pasteInput")?.value||"";if(!text.trim()){showToast("Paste some text first");return;}currentDoc=C.parseText("Pasted text",text);currentDoc.metadata.importedFile=false;await DB.put("documents",currentDoc);setRoute("reader");}
    else if(action==="sample"){currentDoc=C.parseMarkdown("Adaptive Reader sample","# A small experiment\n\nPhilosophy begins when the obvious becomes questionable. Adaptive emphasis does not change these characters; it only changes where visual weight falls.\n\n- Adjust emphasis from zero to seventy-five percent.\n- Change weight, minimum word length, spacing, and width.\n- Copy this text to verify that the underlying letters remain ordinary Unicode.\n\n## No miracle claims\n\nIf plain text works best for you, calibration should be allowed to say so.");currentDoc.metadata.importedFile=false;await DB.put("documents",currentDoc);setRoute("reader");}
    else if(action==="open-doc"){const version=routeVersion;const doc=await DB.get("documents",target.dataset.id);if(version!==routeVersion)return;if(doc){currentDoc=doc;currentDoc.lastOpenedAt=Date.now();await DB.put("documents",currentDoc);if(version===routeVersion)setRoute("reader");}}
    else if(action==='doc-menu')await LibraryTools.menu(target.dataset.id);
    else if(action==='delete-doc'){if(confirm('Remove this document and its saved original?')){cancelWork();await DB.deleteDocument(target.dataset.id);if(currentDoc?.id===target.dataset.id)currentDoc=null;closeSheet();setRoute('library');showToast('Document removed');}}
    else if(action==="prev-section")moveSection(-1); else if(action==="next-section")moveSection(1);
    else if(action==="reader-settings")readerSettingsSheet();
    else if(action==="style-preset"){const selected=PROFILES.find(p=>p.id===target.dataset.id);if(selected){profile=Object.assign({},profile,selected);saveJson("readerProfile",profile);applyAppearance();readerSettingsSheet();if(route==="reader")renderReader();}}
    else if(action==="calibration-history")historySheet();
    else if(action==="search-document")searchSheet(); else if(action==="reader-export")exportSheet(); else if(action==="reader-navigation")navigationSheet();
    else if(action==="toggle-bookmark"){const index=currentDoc.currentSection||0,bookmarks=normalizedBookmarks(),position=bookmarks.indexOf(index);if(position>=0)bookmarks.splice(position,1);else bookmarks.push(index);bookmarks.sort((a,b)=>a-b);await DB.put("documents",currentDoc);closeSheet();renderReader();showToast(position>=0?"Bookmark removed":"Bookmark added");}
    else if(action==="go-section"){const input=document.getElementById("sectionJumpInput"),value=Number(input&&input.value);if(!Number.isInteger(value)||value<1||value>currentDoc.sections.length){showToast("Enter a number from 1 to "+currentDoc.sections.length);return;}await goToSection(value-1);}
    else if(action==="bookmark-hit")await goToSection(Number(target.dataset.index));
    else if(action==="close-sheet")closeSheet(); else if(action==="reset-profile"){profile=Object.assign({},DEFAULT_PROFILE);saveJson("readerProfile",profile);applyAppearance();readerSettingsSheet();if(route==="reader")renderReader();}
    else if(action==="run-search")runSearch(); else if(action==="search-hit"){delete currentDoc.continuousScroll;currentDoc.currentSection=Number(target.dataset.index);await DB.put("documents",currentDoc);closeSheet();setRoute("reader");}
    else if(action==="export"){closeSheet();await LibraryTools.exportDocument(target.dataset.kind);}
    else if(action==="print"){closeSheet();preparePrint();}
    else if(action==="start-calibration")startCalibration(target.dataset.mode||"quick");
    else if(action==="practice-calibration")startCalibration("quick",true);
    else if(action==="retry-calibration-save")completeCalibration();
    else if(action==="begin-trial"){if(calibration?.mode!=="ready"||performance.now()<(calibration.answerAfter||0))return;calibration.mode="reading";renderCalibration();calibration.startedAt=performance.now();}
    else if(action==="done-reading")finishTrial();
    else if(action==="answer")chooseAnswer(Number(target.dataset.q),Number(target.dataset.a));
    else if(action==="submit-answers")submitTrial();
    else if(action==="apply-result"){const selected=PROFILES.find(p=>p.id===calibration.result.winnerId);profile=Object.assign({},profile,selected);saveJson("readerProfile",profile);applyAppearance();calibration=null;setRoute("settings");showToast("Reader profile applied");}
    else if(action==="new-calibration"){calibration=null;setRoute("calibration");}
    else if(action==="theme"){settings.theme=target.dataset.theme;saveJson("appSettings",settings);applyAppearance();setRoute("settings");}
    else if(action==="delete-history"){await DB.remove("history",target.dataset.id);historyCache=historyCache.filter(r=>r.id!==target.dataset.id);historySheet();}
    else if(action==="export-history"){await LibraryTools.saveText(historyExport(target.dataset.kind),"calibration-history."+target.dataset.kind,target.dataset.kind==="csv"?"text/csv":"application/json");}
    else if(action==="reset-all"){if(confirm("Delete all documents, calibration history, and settings from this device?")){cancelWork();await DB.reset();localStorage.clear();localStorage.setItem("originMigrated","true");profile=Object.assign({},DEFAULT_PROFILE);settings=Object.assign({},DEFAULT_SETTINGS);currentDoc=null;applyAppearance();setRoute("home");showToast("Local data deleted");}}
    } catch(error){if(error.name!=="AbortError")showToast(error.message||"Operation failed");}
  });

  document.addEventListener('input',event=>{if(event.target.dataset.rating&&calibration)calibration[event.target.dataset.rating]=Number(event.target.value);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&calibration?.mode==='reading'){calibration.interrupted=true;calibration.mode='ready';}else if(!document.hidden&&calibration?.interrupted&&route==='calibration'){renderCalibration();showToast('Trial interrupted. Timing was discarded; restart this trial.');}});
  sheet.addEventListener("input",event=>{
    const key=event.target.dataset.profile;
    if(key){profile[key]=event.target.type==="range"?Number(event.target.value):event.target.value;profile.name="Custom";saveJson("readerProfile",profile);applyAppearance();const preview=document.getElementById("stylePreview");if(preview)preview.innerHTML=C.adaptiveHtml("A little room to think. A little time to read.",profile);for(const button of sheet.querySelectorAll('[data-action="style-preset"]')){const p=PROFILES.find(p=>p.id===button.dataset.id);button.setAttribute("aria-pressed",!!p&&profile.emphasis===p.emphasis&&profile.minimumWord===p.minimumWord&&(!profile.emphasis||profile.weight===p.weight));}const value=sheet.querySelector("#value-"+key);if(value){const suffix=key==="emphasis"?"%":key==="minimumWord"?"+":key==="fontSize"?"sp":key==="lineHeight"?"×":key==="width"?"px":"";value.textContent=formatSetting(profile[key],key==="lineHeight"?.05:1)+suffix;}if(route==="reader")renderReader();}

    if(event.target.dataset.setting==="continuous"){settings.continuous=event.target.checked;saveJson("appSettings",settings);if(route==="reader")renderReader();}
  });
  backdrop.addEventListener("click",closeSheet);
  document.getElementById("searchButton")?.addEventListener("click",searchSheet);
  document.getElementById("readerMenuButton")?.addEventListener("click",readerSettingsSheet);
  document.addEventListener("keydown",event=>{
    if(event.key==="Enter"&&event.target&&event.target.id==="sectionJumpInput"){event.preventDefault();sheet.querySelector('[data-action="go-section"]')?.click();return;}
    if(route!=="reader"||!currentDoc||document.querySelector("#readerPaper section[data-section]")||!sheet.hidden)return;
    const tag=event.target&&event.target.tagName;if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT"||event.ctrlKey||event.metaKey||event.altKey)return;
    if(event.key==="ArrowLeft"||event.key==="PageUp"){event.preventDefault();moveSection(-1);}
    else if(event.key==="ArrowRight"||event.key==="PageDown"){event.preventDefault();moveSection(1);}
  });

  window.ReaderApp={DB,C,operationScreen,operationProgress,cancelWork,renderLibrary,
    async restorePreferences(p){profile=Object.assign({},DEFAULT_PROFILE,p.profile);settings=Object.assign({},DEFAULT_SETTINGS,p.settings);saveJson("readerProfile",profile);saveJson("appSettings",settings);applyAppearance();await DB.remove("meta","restoredPreferences");},get doc(){return currentDoc;},get profile(){return profile;},get settings(){return settings;},get route(){return route;},showToast,openSheet,closeSheet,renderReader,setRoute,applyAppearance,saveJson,importDocument};
  window.AdaptiveMemoryPressure=function(){cancelWork();AdaptivePdf.close();AdaptiveOcr.stop();showToast('Reading engines released to free memory. Reopen a preview or resume OCR when ready.');};
  if(typeof matchMedia==='function')matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>{if(settings.theme==='system')applyAppearance();});
  window.AdaptivePause=function(){if(calibration?.mode==='reading'){calibration.interrupted=true;calibration.mode='ready';if(route==='calibration')renderCalibration();}window.dispatchEvent(new Event('adaptive-paused'));};
  window.AdaptiveResume=function(){window.dispatchEvent(new Event('adaptive-resumed'));};
  window.AdaptiveBack=function(){if(ReaderJobs.active){cancelWork();native("adaptive:cancel-import");setRoute("home");return true;}if(!sheet.hidden){closeSheet();return true;}if(window.ReadingMode?.full){ReadingMode.leave();return true;}if(route==='reader'){setRoute(readerReturnRoute);return true;}if(route!=='home'){setRoute('home');return true;}return false;};
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'){window.AdaptiveBack();return;}
    if(event.key==='Tab'&&!sheet.hidden){const nodes=Array.from(sheet.querySelectorAll('button,input,textarea,select,[tabindex="0"]')).filter(n=>!n.disabled);const first=nodes[0],last=nodes[nodes.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
  });
  async function startup(){
    if(location.hostname==='appassets.androidplatform.net'&&!localStorage.getItem('originMigrated')){
      const response=await fetch('/migration.json');
      if(response.ok){const old=await response.json();for(const doc of old.documents||[])await DB.put('documents',doc);for(const run of old.history||[])await DB.put('history',run);for(const key of ['readerProfile','appSettings'])if(old[key])localStorage.setItem(key,old[key]);profile=loadJson('readerProfile',DEFAULT_PROFILE);settings=loadJson('appSettings',DEFAULT_SETTINGS);}
      localStorage.setItem('originMigrated','true');native('adaptive:migration-complete');return;
    }
    const restored=await DB.get('meta','restoredPreferences');if(restored)await ReaderApp.restorePreferences(restored.value);
    applyAppearance();setRoute('home');window.AndroidFiles?.ready?.();
  }
  startup().catch(e=>window.NativeImport.failure('Existing data could not be restored: '+e.message));
})();

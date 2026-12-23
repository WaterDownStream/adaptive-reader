(function(){'use strict';
 const A=ReaderApp,C=A.C,U=ReaderUI,DB=AdaptiveDB,P=SupportPromptPolicy;
 const boot=Date.now();let sessionDoc=null,readingStarted=0,readingTime=0,closedReading=null,openCommit=Promise.resolve(),ambient='',userNavigated=false;
 let entitlement={pro:false,rewardUntil:0,price:'',pending:false},receivedStatus=false,surface='',pendingTransition=false,prompted=false,version=0,processing=false;
 const bridge=()=>window.AndroidMonetization;
 const safe=()=>['home','library','settings'].includes(A.route)&&!ReaderJobs.active&&!window.ReadingMode?.full;
 function context(value){try{bridge()?.context(value);}catch(_){} }
 function placement(){const value=safe()&&document.getElementById('sheet').hidden?A.route:'';if(value!==ambient){ambient=value;try{bridge()?.placement(value);}catch(_){}}}
 function hide(){version++;surface='';context(false);ambient='';try{bridge()?.placement('');}catch(_){} }
 function pauseReading(){if(readingStarted){readingTime+=Date.now()-readingStarted;readingStarted=0;}}
 async function transition(){
  if(A.route==='reader'){
   placement();if(A.doc&&sessionDoc!==A.doc.id){sessionDoc=A.doc.id;readingTime=0;readingStarted=Date.now();
    if(A.doc.metadata?.importedFile!==false&&!['Pasted text','Adaptive Reader sample'].includes(A.doc.title)){pendingTransition=true;prompted=false;openCommit=DB.countOpen().catch(()=>{});}
   }return;
  }
  await openCommit;await decorate();await maybePrompt();placement();
  const ended=closedReading;closedReading=null;
  if(ended&&ended.duration>=30000&&safe()&&document.getElementById('sheet').hidden){
   const token=version,now=Date.now();try{const eligible=await DB.closeOpportunity(entitlement,now,now-boot);
    if(eligible&&token===version&&Date.now()-now<500&&safe()&&document.getElementById('sheet').hidden)bridge()?.action('document-closed');
   }catch(_){}
  }
  if(userNavigated&&safe()&&document.getElementById('sheet').hidden)try{bridge()?.automaticConsent();}catch(_){}
 }
 const heading=title=>'<div class="sheet-head"><h2>'+title+'</h2>'+U.button('close-sheet','Close','close')+'</div>';
 function sheet(name,html){if(!safe())return;A.closeSheet();surface=name;A.openSheet(html);context(true);}
 const status=()=>'<p class="field-note support-status" role="status">'+C.escapeHtml(entitlement.adMessage||entitlement.billingMessage||'')+'</p>';
 function support(update=false){
  if(!safe())return;const owned=entitlement.pro,price=entitlement.price;
  const html=heading('Adaptive Reader Pro')+'<div class="pro-mark" aria-hidden="true">Aa<span>PRO</span></div><p class="pro-tagline">'+(owned?'Your reader, with a little extra.':'One purchase. Yours to keep.')+'</p><ul class="support-benefits"><li>No ads or support requests</li><li>Save and switch between reading styles</li><li>No subscription</li></ul>'+(owned?'<button class="primary wide" data-money="styles">Saved reading styles</button>':'<button class="primary wide" data-money="buy" '+(!price||entitlement.pending?'disabled':'')+'>'+(entitlement.pending?'Purchase pending':price?'Unlock Pro · '+C.escapeHtml(price):'Pro unavailable right now')+'</button>')+'<button class="quiet wide" data-money="restore">Restore / check purchase</button><p class="field-note">Import, read, paste and calibrate for free. Always unlimited.</p>'+(!owned?'<details class="disclosure support-choices"><summary>Pause reminders</summary><p>Watch one ad to pause reminders for 30 days. This does not remove other ads.</p><button class="secondary wide" data-money="rewarded" '+(entitlement.adLoading?'disabled':'')+'>Watch ad · 30 days</button><small>Banners stay outside reading. An occasional ad may appear after you close a document.</small></details>':'')+(entitlement.adLoading?'<button class="quiet wide" data-money="cancel-ad">Cancel loading</button>':'')+status()+(entitlement.testAds?'<small class="test-ad-label">Development build · Google test ads</small>':'');
  if(update){
   // Never close/reopen the native ad context when a loading or billing callback updates text.
   const node=document.getElementById('sheet'),expanded=!!node.querySelector('details[open]'),focus=document.activeElement?.dataset?.money;
   node.innerHTML=html;if(expanded&&node.querySelector('details'))node.querySelector('details').open=true;
   if(focus)Array.from(node.querySelectorAll('[data-money]')).find(n=>n.dataset.money===focus)?.focus();
  }else sheet('support',html);
 }
 async function maybePrompt(){
  if(processing||!receivedStatus||!pendingTransition||prompted||!safe()||!document.getElementById('sheet').hidden)return;
  processing=true;
  try{
   const token=version,value=(await DB.get('meta','support-open-policy'))?.value;
   if(token!==version||!safe()||!document.getElementById('sheet').hidden||!P.eligible(value,entitlement))return;
   // Back/dismissal and process death after display are a decline, never a reason to nag.
   prompted=true;pendingTransition=false;await DB.supportDecision('decline');if(token!==version||!safe())return;
   sheet('prompt',heading('Pause reminders for 30 days?')+'<p>Complete one optional ad to pause these reminders for 30 days. Banners and occasional ads outside reading are unchanged.</p><button class="primary wide" data-money="rewarded">Watch ad · 30 days</button><button class="secondary wide" data-action="close-sheet">Not now</button><button class="quiet wide" data-money="pro">Remove ads forever</button><p class="field-note">Reading stays unlimited either way.</p><div id="supportFeedback" role="status"></div>');
  }catch(_){/* Storage or native service failures must never restrict the reader. */}finally{processing=false;}
 }
 async function decorate(){
  const token=++version;if(!safe())return;let rows=[];try{rows=await AnnouncementRepository.list();}catch(_){}
  if(token!==version||!safe())return;const unread=rows.filter(n=>!n.read).length;
  document.querySelector('.notice-badge')?.remove();
  if(unread)document.querySelector('.bottom-nav [data-go="settings"]')?.insertAdjacentHTML('beforeend','<span class="notice-badge" aria-label="'+unread+' unread notices">'+unread+'</span>');
  if(A.route==='settings'){
   document.getElementById('monetizationSettings')?.remove();document.querySelector('.settings-screen')?.insertAdjacentHTML('beforeend','<div id="monetizationSettings"><h2>Support & updates</h2><div class="menu-list">'+U.row('support-screen',entitlement.pro?'Adaptive Reader Pro · active':'Adaptive Reader Pro','star')+U.row('notices','What’s new / Notices','info',unread?unread+' unread':'')+(entitlement.privacyRequired?U.row('privacy-options','Privacy options','settings'):'')+U.row('privacy','Privacy policy','info')+'</div></div>');
  }
  if(A.route==='home'){
   const n=rows.find(n=>n.important&&!n.read);document.getElementById('noticeCard')?.remove();
   if(n)document.querySelector('.home-screen')?.insertAdjacentHTML('beforeend','<div class="notice-card" id="noticeCard"><button class="quiet" data-money="notices"><strong>'+C.escapeHtml(n.title)+'</strong><span>See what changed</span></button>'+U.button('dismiss-notice','Dismiss notice','close','icon-button','data-notice="'+C.escapeHtml(n.id)+'"')+'</div>');
  }
 }
 async function notices(){
  const rows=await AnnouncementRepository.list();if(!safe())return;
  sheet('notices',heading('What’s new')+rows.map(n=>'<article class="notice-entry"><h3>'+C.escapeHtml(n.title)+'</h3>'+(n.effectiveDate?'<small>Effective '+C.escapeHtml(n.effectiveDate)+'</small>':'')+'<p>'+C.escapeHtml(n.body)+'</p>'+(n.action==='support'?'<button class="quiet" data-money="pro">'+C.escapeHtml(n.actionLabel)+'</button>':'')+(!n.read?'<button class="quiet" data-money="read-notice" data-id="'+C.escapeHtml(n.id)+'">Mark as read</button>':'<small>Read</small>')+'</article>').join(''));
 }
 function styles(){
  if(!entitlement.pro){support();return;}
  const rows=A.settings.savedStyles||[];
  sheet('styles',heading('Saved reading styles')+'<button class="primary wide" data-money="save-style">Save current style</button>'+(!rows.length?'<p class="field-note">Keep a few favorites for different kinds of reading.</p>':'')+rows.map((p,i)=>'<div class="saved-style"><button class="quiet" data-money="apply-style" data-index="'+i+'">'+C.escapeHtml(p.name)+'</button><button class="quiet" data-money="delete-style" data-index="'+i+'" aria-label="Delete '+C.escapeHtml(p.name)+'">×</button></div>').join(''));
 }
 window.ReaderMonetization={changed(value){
  const old=entitlement;entitlement={...entitlement,...value};receivedStatus=true;
  if(entitlement.rewardUntil>old.rewardUntil)DB.supportDecision('earned',entitlement.rewardUntil).catch(()=>{});
  if(surface==='support')support(true);
  else if(surface==='prompt'){
   const box=document.getElementById('supportFeedback');if(box)box.innerHTML=status()+(entitlement.adLoading?'<button class="quiet wide" data-money="cancel-ad">Cancel loading</button>':'');
   if(entitlement.pro||entitlement.rewardUntil>Date.now())A.closeSheet();
  }
  if(A.route==='settings')decorate();placement();
 },get entitlement(){return entitlement;},support};
 document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-money],[data-action]');if(!t)return;
  const action=t.dataset.money||({'support-screen':'pro','notices':'notices','privacy-options':'privacy','dismiss-notice':'dismiss-notice'}[t.dataset.action]);
  if(!action||!safe())return;
  try{
   if(action==='pro')support();else if(action==='notices')await notices();
   else if(['rewarded','buy','restore','cancel-ad','privacy','policy'].includes(action)){
    if(action==='privacy'&&surface!=='support')support();context(true);
    if(!bridge()){A.showToast('Support services are unavailable. Keep reading.');return;}
    bridge().action(action);
   }else if(action==='read-notice'||action==='dismiss-notice'){
    const n=(await AnnouncementRepository.list()).find(n=>n.id===(t.dataset.id||t.dataset.notice));if(n)await AnnouncementRepository.mark(n);
    if(action==='read-notice')await notices();await decorate();
   }else if(action==='styles')styles();
   else if(entitlement.pro&&action==='save-style'){
    const name=prompt('Style name',A.profile.name||'My style');if(!name?.trim())return;
    const rows=A.settings.savedStyles||[];if(rows.length>=10){A.showToast('Remove a saved style before adding another.');return;}
    rows.push({...A.profile,name:name.trim().slice(0,60)});A.settings.savedStyles=rows;A.saveJson('appSettings',A.settings);styles();
   }else if(entitlement.pro&&action==='apply-style'){
    const p=A.settings.savedStyles?.[Number(t.dataset.index)];if(p){await A.restorePreferences({profile:p,settings:A.settings});A.closeSheet();A.showToast('Reading style applied');}
   }else if(entitlement.pro&&action==='delete-style'){A.settings.savedStyles.splice(Number(t.dataset.index),1);A.saveJson('appSettings',A.settings);styles();}
  }catch(_){A.showToast('This support option is unavailable right now.');}
 });
 addEventListener('adaptive-route-change',e=>{userNavigated=true;if(e.detail?.from==='reader'&&e.detail?.to!=='reader'){pauseReading();closedReading=sessionDoc?{duration:readingTime}:null;sessionDoc=null;}hide();});
 addEventListener('adaptive-monetization-hide',hide);
 addEventListener('adaptive-sheet-open',()=>{ambient='';try{bridge()?.placement('');}catch(_){}});
 addEventListener('adaptive-sheet-close',()=>{hide();setTimeout(placement,0);});
 addEventListener('adaptive-screen-ready',()=>{transition().catch(()=>{});});
 addEventListener('adaptive-paused',()=>{pauseReading();hide();});
 addEventListener('adaptive-resumed',()=>{if(sessionDoc&&A.route==='reader')readingStarted=Date.now();placement();});
 try{bridge()?.status();}catch(_){}
})();

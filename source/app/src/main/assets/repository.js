/* IndexedDB transactions are the unit of persistence; async work happens before them. */
(function(){
 'use strict';
 const stores=['documents','sources','history','languages','meta','catalog','thumbnails','importKeys'];
 const summary=d=>({id:d.id,title:d.title,type:d.type,sectionCount:d.sections.length,currentSection:d.currentSection||0,lastOpenedAt:d.lastOpenedAt,favorite:!!d.favorite});
 const DB={connection:null,opening:null,
  open(){
   if(this.connection)return Promise.resolve(this.connection);if(this.opening)return this.opening;
   this.opening=new Promise((resolve,reject)=>{const r=indexedDB.open('adaptive-reader',6);
    r.onupgradeneeded=()=>{const rebuild=!r.result.objectStoreNames.contains('catalog');for(const s of stores)if(!r.result.objectStoreNames.contains(s))r.result.createObjectStore(s,{keyPath:'id'});if(rebuild){const rows=r.transaction.objectStore('documents').openCursor();rows.onsuccess=()=>{const cursor=rows.result;if(cursor){r.transaction.objectStore('catalog').put(summary(cursor.value));cursor.continue();}};}};
    r.onblocked=()=>{reject(new Error('Close other Adaptive Reader windows and reopen the app to update storage.'));};
    r.onerror=()=>reject(r.error);
    r.onsuccess=()=>{this.connection=r.result;r.result.onversionchange=()=>{r.result.close();this.connection=null;};resolve(r.result);};
   }).finally(()=>{this.opening=null;});return this.opening;
  },
  async transaction(names,mode,work,signal){const db=await this.open();if(signal?.aborted)throw new DOMException('Operation cancelled','AbortError');return new Promise((resolve,reject)=>{
   const tx=db.transaction(names,mode);let result,failure;const fail=error=>{failure=error;tx.abort();};const cancel=()=>tx.abort();signal?.addEventListener('abort',cancel,{once:true});
   tx.oncomplete=()=>{signal?.removeEventListener('abort',cancel);resolve(typeof result==='function'?result():result);};
   tx.onerror=tx.onabort=()=>{signal?.removeEventListener('abort',cancel);reject(signal?.aborted?new DOMException('Operation cancelled','AbortError'):failure||tx.error||new Error('Storage operation could not be completed. Your previous data was kept.'));};
   try{result=work(tx,fail);}catch(e){tx.abort();reject(e);}
  });},
  action(store,mode,fn){return this.transaction([store],mode,tx=>{const r=fn(tx.objectStore(store));return()=>r.result;});},
  put(s,v){if(s==='documents')return this.transaction(['documents','catalog'],'readwrite',tx=>{tx.objectStore('documents').put(v);tx.objectStore('catalog').put(summary(v));});return this.action(s,'readwrite',o=>o.put(v));},get(s,k){return this.action(s,'readonly',o=>o.get(k));},all(s){return this.action(s,'readonly',o=>o.getAll());},remove(s,k){return this.action(s,'readwrite',o=>o.delete(k));},clear(s){if(s==='documents')return this.transaction(['documents','catalog'],'readwrite',tx=>{tx.objectStore('documents').clear();tx.objectStore('catalog').clear();});return this.action(s,'readwrite',o=>o.clear());},summaries(){return this.all('catalog');},
  saveDocument(doc,blob){return this.transaction(['documents','sources','catalog'],'readwrite',tx=>{tx.objectStore('documents').put(doc);tx.objectStore('catalog').put(summary(doc));if(blob)tx.objectStore('sources').put({id:doc.id,blob});});},
  async seedLegacyOriginal(fingerprint,blob){
   if(await this.get('importKeys',fingerprint))return;
   for(const source of await this.all('sources'))if(source.blob?.size===blob.size){
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await source.blob.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
    if(digest===fingerprint){await this.put('importKeys',{id:fingerprint,documentId:source.id});return;}
   }
  },
  // Library content, source identity and counter commit together or not at all.
  saveImported(doc,blob,fingerprint){return this.transaction(['documents','sources','catalog','importKeys','meta'],'readwrite',tx=>{
   let answer;const keys=tx.objectStore('importKeys'),documents=tx.objectStore('documents'),meta=tx.objectStore('meta'),lookup=keys.get(fingerprint);
   lookup.onsuccess=()=>{const known=lookup.result;
    const commit=existing=>{if(existing){existing.lastOpenedAt=Date.now();documents.put(existing);tx.objectStore("catalog").put(summary(existing));answer={doc:existing,counted:false};return;}
     documents.put(doc);tx.objectStore('catalog').put(summary(doc));if(blob)tx.objectStore('sources').put({id:doc.id,blob});keys.put({id:fingerprint,documentId:doc.id});
     if(!known){const request=meta.get('support-policy');request.onsuccess=()=>{const value=SupportPromptPolicy.imported(request.result?.value);meta.put({id:'support-policy',value});answer={doc,counted:true};};}else answer={doc,counted:false};
    };
    if(known){const request=documents.get(known.documentId);request.onsuccess=()=>commit(request.result);}else commit(null);
   };return()=>answer;
  });},
  countOpen(){return this.transaction(['meta'],'readwrite',tx=>{const meta=tx.objectStore('meta'),r=meta.get('support-open-policy');r.onsuccess=()=>meta.put({id:'support-open-policy',value:SupportPromptPolicy.opened(r.result?.value)});});},
  closeOpportunity(entitlement,now,uptime){return this.transaction(['meta'],'readwrite',tx=>{let eligible=false;const meta=tx.objectStore('meta'),r=meta.get('close-ad-policy');r.onsuccess=()=>{let s=SupportPromptPolicy.closed(r.result?.value,now);eligible=SupportPromptPolicy.closeAdEligible(s,entitlement,now,uptime);if(eligible)s=SupportPromptPolicy.reserveCloseAd(s,now);meta.put({id:'close-ad-policy',value:s});};return()=>eligible;});},
  supportDecision(kind,rewardUntil=0){return this.transaction(['meta'],'readwrite',tx=>{
   const meta=tx.objectStore('meta'),r=meta.get('support-open-policy');r.onsuccess=()=>{
    const value=r.result?.value||{};if(kind==='earned'&&rewardUntil&&value.rewardAppliedUntil>=rewardUntil)return;
    const next=kind==='earned'?SupportPromptPolicy.earned(value):SupportPromptPolicy.decline(value);
    next.rewardAppliedUntil=kind==='earned'?Math.max(value.rewardAppliedUntil||0,rewardUntil):value.rewardAppliedUntil||0;
    meta.put({id:'support-open-policy',value:next});
   };
  });},
  deleteDocument(id){return this.transaction(['documents','sources','catalog','thumbnails'],'readwrite',tx=>{tx.objectStore('documents').delete(id);tx.objectStore('sources').delete(id);tx.objectStore('catalog').delete(id);tx.objectStore('thumbnails').delete(id);});},
  putThumbnail(value){return this.transaction(['documents','thumbnails'],'readwrite',tx=>{const r=tx.objectStore('documents').get(value.id);r.onsuccess=()=>{if(r.result)tx.objectStore('thumbnails').put(value);};});},
  // Never recreate a deleted document from a stale scroll/OCR callback.
  patchDocument(id,patch){return this.transaction(['documents','catalog'],'readwrite',tx=>{let updated=null;const s=tx.objectStore('documents'),r=s.get(id);r.onsuccess=()=>{if(!r.result)return;updated=r.result;patch(updated);s.put(updated);tx.objectStore('catalog').put(summary(updated));};return()=>updated;});},
  snapshot(){return this.transaction(stores,'readonly',(tx,fail)=>{const docs=[];let size=0;const rows=tx.objectStore('documents').openCursor();rows.onsuccess=()=>{const cursor=rows.result;if(!cursor)return;size+=new TextEncoder().encode(JSON.stringify(cursor.value)).length;if(size>24*1048576){fail(new Error('The text library exceeds the 24 MB backup metadata limit. Export some documents separately.'));return;}docs.push(cursor.value);cursor.continue();};const requests=['sources','history','languages'].map(s=>[s,tx.objectStore(s).getAll()]);return()=>Object.assign({documents:docs},Object.fromEntries(requests.map(([s,r])=>[s,r.result])));});},
  restore(snapshot,signal){return this.transaction(stores,'readwrite',tx=>{
   // Merge adds missing IDs only. A backup can never overwrite more recent reading or edits.
   for(const name of ['documents','history','languages'])for(const row of snapshot[name]||[]){const s=tx.objectStore(name),r=s.get(row.id);r.onsuccess=()=>{if(!r.result){s.put(row);if(name==='documents')tx.objectStore('catalog').put(summary(row));}if(name==='documents'){const source=snapshot.sources.find(x=>x.id===row.id);if(source){const originals=tx.objectStore('sources'),existing=originals.get(row.id);existing.onsuccess=()=>{if(!existing.result)originals.put(source);};}}};}
   tx.objectStore('meta').put({id:'restoredPreferences',value:snapshot.preferences});
  },signal);},
  reset(){return this.transaction(stores,'readwrite',tx=>{for(const s of stores)tx.objectStore(s).clear();});}
 };
 window.AdaptiveDB=DB;
})();

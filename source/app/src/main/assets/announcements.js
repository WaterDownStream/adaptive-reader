/* A later remote provider can replace list() without changing notice UI or read state. */
(function(){'use strict';
 const provider={async list(){return [
  {id:'v5.2',version:1,title:'PDF compatibility update',body:'Updated offline PDF processing, clearer reminder choices and improved privacy information. Your documents and reading settings stay on this device.',important:false},
  {id:'support-launch',version:2,title:'Reading stays free',body:'Imports, pasted text, full-screen reading and calibration remain unlimited. Banners appear outside reading and calibration. Rare ads may appear after you close a document. After 50 document opens, an optional rewarded ad pauses reminders for 30 days. Pro removes all ads.',important:true,effectiveDate:'',action:'support',actionLabel:'See support options'},
  {id:'v5',version:1,title:'A calmer place to read',body:'A new sepia theme, quick style choices, clearer Library filters and Back that returns to your Library. Pro adds saved reading styles. Your library and reading position stay intact.',important:false}
 ];}};
 window.AnnouncementRepository={provider,
  async list(){const read=(await AdaptiveDB.get('meta','announcement-state'))?.value||{};return(await this.provider.list()).map(n=>({...n,read:!!read[n.id+':'+n.version]}));},
  mark(n){return AdaptiveDB.transaction(['meta'],'readwrite',tx=>{const store=tx.objectStore('meta'),r=store.get('announcement-state');r.onsuccess=()=>{const value=r.result?.value||{};value[n.id+':'+n.version]=true;store.put({id:'announcement-state',value});};});}
 };
})();

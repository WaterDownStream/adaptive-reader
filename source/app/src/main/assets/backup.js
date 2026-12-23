/* ARBK3: bounded JSON manifest followed by independently SHA-256 checked binary records.
 * No ZIP expansion, executable content, paths or passwords. Checksums detect corruption,
 * not who created a backup. Originals remain binary and are never base64 expanded.
 */
(function(){'use strict';
 const MAGIC='ARBK3\n',MAX=256*1024*1024,JSON_MAX=24*1024*1024,encoder=new TextEncoder();
 const fail=message=>{throw new Error('Invalid backup: '+message);};
 const check=signal=>{if(signal?.aborted)throw new DOMException('Operation cancelled','AbortError');};
 const hash=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
 function string(s,max=2000000){if(typeof s!=='string'||s.length>max)fail('invalid text field');return s;}
 function id(s){string(s,160);if(!/^[a-zA-Z0-9_-]+$/.test(s))fail('invalid record ID');return s;}
 function array(a,max){if(!Array.isArray(a)||a.length>max)fail('invalid collection');return a;}
 function number(n,min=0,max=Number.MAX_SAFE_INTEGER){if(!Number.isFinite(n)||n<min||n>max)fail('invalid number');return n;}
 function preferences(p){if(!p||typeof p!=='object')fail('missing preferences');const r=p.profile||{},s=p.settings||{};
  const out={profile:{},settings:{}};
  for(const [k,lo,hi] of [['emphasis',0,75],['weight',400,900],['minimumWord',1,8],['fontSize',14,32],['lineHeight',1.25,2.1],['width',320,900]])if(r[k]!==undefined)out.profile[k]=number(r[k],lo,hi);
  if(r.name!==undefined)out.profile.name=string(r.name,200);
  if(['system','serif','humanist','mono'].includes(r.font))out.profile.font=r.font;
  if(['system','light','dark','sepia'].includes(s.theme))out.settings.theme=s.theme;
  for(const k of ['continuous','ruler'])if(typeof s[k]==='boolean')out.settings[k]=s[k];
  if(s.rulerPosition!==undefined)out.settings.rulerPosition=number(s.rulerPosition,5,90);
  if(s.scrollSpeed!==undefined)out.settings.scrollSpeed=number(s.scrollSpeed,5,80);
  if(s.ocrLanguage!==undefined)out.settings.ocrLanguage=id(s.ocrLanguage);
  if(s.savedStyles!==undefined)out.settings.savedStyles=array(s.savedStyles,10).map(profile=>preferences({profile,settings:{}}).profile);
  return out;
 }
 function validate(data){
  if(data.schema!==3)fail('unsupported data version');
  const seen=new Set();for(const d of array(data.documents,10000)){
   id(d.id);if(seen.has(d.id))fail('duplicate document');seen.add(d.id);string(d.title,1000);if(!['PDF','IMAGE','TEXT','TXT','MD','MARKDOWN','DOCX','PPTX'].includes(d.type))fail('unsupported document type');
   array(d.sections,10000);if(!d.sections.length)fail('empty sections');number(d.currentSection,0,d.sections.length-1);if(!Number.isInteger(d.currentSection))fail('invalid position');number(d.createdAt);number(d.lastOpenedAt);
   for(const n of array(d.bookmarks||[],10000))if(!Number.isInteger(n)||n<0||n>=d.sections.length)fail('invalid bookmark');
   for(const s of d.sections){string(s.title,1000);for(const b of array(s.blocks,100000)){
    string(b.type,40);if(b.text!==undefined)string(b.text);
    if(b.type==='list')for(const item of array(b.items,100000))string(item);
    if(b.type==='table')for(const row of array(b.rows,10000))for(const cell of array(row,1000))string(cell);
   }if(s.ocr){number(s.ocr.confidence,0,100);}}
   if(d.scrollPositions){if(typeof d.scrollPositions!=='object'||Array.isArray(d.scrollPositions))fail('invalid scroll position');for(const [k,v] of Object.entries(d.scrollPositions)){if(!/^\d+$/.test(k)||Number(k)>=d.sections.length)fail('invalid scroll position');number(v,0,1000000000);}}
   if(!d.metadata||typeof d.metadata!=='object'||Array.isArray(d.metadata))fail('invalid document metadata');
  }
  const runs=new Set();for(const r of array(data.history,10000)){
   id(r.id);if(runs.has(r.id))fail('duplicate calibration');runs.add(r.id);string(r.winner,200);number(r.date);for(const key of ['meanWpm','comprehension'])number(r[key]);number(r.relativeBaseline,-100,1e9);
   for(const t of array(r.trials||[],1000)){for(const k of ['seconds','wpm','comprehension','effective','words'])number(t[k]);for(const k of ['profileId','passageId','flag'])if(t[k]!==undefined)string(t[k],300);}
  }
  data.preferences=preferences(data.preferences);return data;
 }
 async function create(snapshot,prefs,signal,progress=()=>{}){
  const data=validate({schema:3,documents:snapshot.documents,history:snapshot.history,preferences:prefs});
  const json=new Blob([JSON.stringify(data)],{type:'application/json'});if(json.size>JSON_MAX)throw new Error('The text library is too large for a single backup (24 MB metadata limit). Export some documents separately.');
  const records=[{kind:'data',id:'data',blob:json},...(snapshot.sources||[]).filter(s=>data.documents.some(d=>d.id===s.id)).map(s=>({kind:'source',id:s.id,blob:s.blob})),...(snapshot.languages||[]).map(l=>({kind:'language',id:l.id,blob:l.blob}))];
  if(records.reduce((n,r)=>n+r.blob.size,0)>MAX-1048576)throw new Error('Backup exceeds the 256 MB limit. Remove unneeded originals or export documents separately.');
  let offset=0;const entries=[];
  for(let n=0;n<records.length;n++){check(signal);const r=records[n];progress('Checking record',n+1,records.length);entries.push({kind:r.kind,id:id(r.id),offset,length:r.blob.size,mime:r.blob.type,sha256:await hash(r.blob)});offset+=r.blob.size;}
  check(signal);const manifest=encoder.encode(JSON.stringify({version:3,createdAt:Date.now(),entries}));if(manifest.length>1048576)throw new Error('Too many records for one backup.');const head=new Uint8Array(10);head.set(encoder.encode(MAGIC));new DataView(head.buffer).setUint32(6,manifest.length,true);
  return new Blob([head,manifest,...records.map(r=>r.blob)],{type:'application/octet-stream'});
 }
 async function read(blob,signal,progress=()=>{}){
  if(blob.size<12||blob.size>MAX)fail('file size is outside the 256 MB limit');const head=new Uint8Array(await blob.slice(0,10).arrayBuffer());if(new TextDecoder().decode(head.slice(0,6))!==MAGIC)fail('not an Adaptive Reader V3 backup');
  const length=new DataView(head.buffer).getUint32(6,true);if(length>1048576||length<2||10+length>blob.size)fail('manifest size');
  let manifest;try{manifest=JSON.parse(await blob.slice(10,10+length).text());}catch(e){fail('manifest JSON');}
  if(manifest.version!==3)fail('unsupported archive version');array(manifest.entries,20001);if(manifest.entries[0]?.kind!=='data')fail('missing data');
  const start=10+length,seen=new Set(),snapshot={sources:[],languages:[]};let expected=0,data;
  for(let i=0;i<manifest.entries.length;i++){
   check(signal);const e=manifest.entries[i];id(e.id);if(!['data','source','language'].includes(e.kind)||e.kind==='data'&&i!==0)fail('invalid entry kind');if(seen.has(e.kind+':'+e.id))fail('duplicate entry');seen.add(e.kind+':'+e.id);
   if(!Number.isSafeInteger(e.length)||e.length<0||e.offset!==expected||e.length>MAX||start+e.offset+e.length>blob.size)fail('entry size');
   string(e.mime,100);if(!/^[a-f0-9]{64}$/.test(e.sha256))fail('checksum field');const part=blob.slice(start+e.offset,start+e.offset+e.length,e.mime);expected+=e.length;
   if(e.kind==='data'&&e.length>JSON_MAX||e.kind==='language'&&e.length>50*1024*1024||e.kind==='source'&&e.length>80*1024*1024)fail('record too large');
   progress('Verifying record',i+1,manifest.entries.length);if(await hash(part)!==e.sha256)fail('checksum mismatch; the file may be damaged');
   if(e.kind==='data'){try{data=validate(JSON.parse(await part.text()));}catch(error){fail(error.message);}}
   else if(e.kind==='source'){if(!data.documents.some(d=>d.id===e.id))fail('orphaned original');snapshot.sources.push({id:e.id,blob:part});}
   else {if(e.id==='eng'||!/^[a-z][a-z0-9_]{1,19}$/.test(e.id))fail('language code');snapshot.languages.push({id:e.id,blob:part});}
  }
  if(start+expected!==blob.size)fail('trailing or missing bytes');check(signal);return Object.assign(snapshot,data);
 }
 window.AdaptiveBackup={create,read,validate,preferences,hash,MAX};
})();

(function(){'use strict';
 window.NativeFiles={async copyText(text){if(text.length>1000000)throw new Error('Text exceeds the clipboard limit. Export it instead.');if(window.AndroidFiles)AndroidFiles.copyText(text);else await navigator.clipboard.writeText(text);},async save(blob,name,mime,signal,progress=()=>{}){
  const check=()=>{if(signal?.aborted)throw new DOMException('Export cancelled','AbortError');};check();
  if(!window.AndroidFiles)throw new Error('File saving is only available in the Android app.');
  const key=AndroidFiles.begin(name,mime,blob.size);let sequence=0;
  try{for(let offset=0;offset<blob.size;offset+=49152){check();const bytes=new Uint8Array(await blob.slice(offset,offset+49152).arrayBuffer());check();AndroidFiles.chunk(key,sequence++,AdaptiveCore.bytesToBase64(bytes));progress('Preparing file',Math.min(offset+bytes.length,blob.size),blob.size);}
   check();AndroidFiles.finish(key);
  }catch(error){AndroidFiles.cancel(key);throw error;}
 }};
})();

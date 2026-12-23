/* Small derived covers, generated only for visible library items. */
(function(){'use strict';const C=AdaptiveCore;let epoch=0,controller=null,observer=null,queue=[],working=false,urls=new Map();
 const palette=['#e7dff5','#dbe8e2','#e8dfcf','#dce4f1','#eeddda'];
 function color(id){let n=0;for(const c of id)n=(n*31+c.charCodeAt(0))>>>0;return palette[n%palette.length];}
 function placeholder(doc){return '<span class="cover-placeholder" style="--cover-color:'+color(doc.id)+'"><span class="cover-type">'+C.escapeHtml(doc.type)+'</span><span class="cover-title">'+C.escapeHtml(doc.title)+'</span><span class="cover-lines" aria-hidden="true"><i></i><i></i><i></i></span></span>';}
 function cover(doc,classes=''){return '<span class="document-cover '+classes+'" data-cover="'+C.escapeHtml(doc.id)+'" data-cover-title="'+C.escapeHtml(doc.title)+'" aria-hidden="true">'+placeholder(doc)+'</span>';}
 async function jpeg(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Thumbnail encoding failed')),'image/jpeg',.76));}
 function textCover(doc){const canvas=document.createElement('canvas');canvas.width=240;canvas.height=336;const ctx=canvas.getContext('2d');ctx.fillStyle=color(doc.id);ctx.fillRect(0,0,240,336);ctx.fillStyle='#353340';ctx.font='600 13px sans-serif';ctx.fillText(doc.type,22,34);ctx.font='600 23px serif';
  const lines=wrap(ctx,doc.title,196,4);lines.forEach((line,i)=>ctx.fillText(line,22,81+i*30));
  ctx.fillStyle='#66606b';ctx.font='12px serif';const excerpt=C.sectionText(doc.sections[0]||{blocks:[]}).replace(/\s+/g,' ').slice(0,400);wrap(ctx,excerpt,196,7).forEach((line,i)=>ctx.fillText(line,22,208+i*15));return canvas;
 }
 function wrap(ctx,text,width,max){const lines=[];let line='';for(const word of text.trim().split(/\s+/)){const candidate=line?line+' '+word:word;if(ctx.measureText(candidate).width<=width){line=candidate;continue;}if(line){lines.push(line);line='';if(lines.length===max)return lines;}for(const char of Array.from(word)){if(line&&ctx.measureText(line+char).width>width){lines.push(line);line='';if(lines.length===max)return lines;}line+=char;}}if(line&&lines.length<max)lines.push(line);return lines;}
 async function generate(doc,source,signal){let original,bitmap;
  try{if(doc.type==='PDF'&&source?.blob){original=await AdaptivePdf.render(new Uint8Array(await source.blob.arrayBuffer()),doc.id,0,.45,{signal,allowPasswordPrompt:false});}
   else if(doc.type==='IMAGE'&&source?.blob){bitmap=await createImageBitmap(source.blob,{resizeWidth:240});original=bitmap;}
   if(signal?.aborted)throw new DOMException('Thumbnail cancelled','AbortError');if(!original)return jpeg(textCover(doc));
   const canvas=document.createElement('canvas');canvas.width=240;canvas.height=336;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,240,336);const scale=Math.min(240/original.width,336/original.height);ctx.drawImage(original,(240-original.width*scale)/2,(336-original.height*scale)/2,original.width*scale,original.height*scale);return await jpeg(canvas);
  }finally{bitmap?.close();if(original&&!bitmap)original.width=original.height=1;}
 }
 function stop(){epoch++;controller?.abort();observer?.disconnect();observer=null;queue=[];for(const url of urls.values())URL.revokeObjectURL(url);urls.clear();}
 function mount(root){stop();controller=new AbortController();const token=epoch;
  const enqueue=node=>{queue.push({node,token,signal:controller.signal});drain();};
  if(typeof IntersectionObserver==='undefined'){Array.from(root.querySelectorAll('[data-cover]')).slice(0,8).forEach(enqueue);return;}
  observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);enqueue(entry.target);}},{root:document.getElementById('screen'),rootMargin:'80px'});
  root.querySelectorAll('[data-cover]').forEach(node=>observer.observe(node));
 }
 async function drain(){if(working)return;working=true;
  try{while(queue.length){const {node,token,signal}=queue.shift();if(token!==epoch||signal.aborted||!node.isConnected)continue;
    const id=node.dataset.cover,title=node.dataset.coverTitle;
    try{let cached=await AdaptiveDB.get('thumbnails',id);if(!cached||cached.title!==title){const doc=await AdaptiveDB.get('documents',id);if(!doc)continue;const source=await AdaptiveDB.get('sources',id);let blob;
      try{blob=await generate(doc,source,signal);}catch(error){if(signal.aborted)continue;blob=await jpeg(textCover(doc));}
      if(signal.aborted)continue;cached={id,title,blob};await AdaptiveDB.putThumbnail(cached);
     }
     if(token!==epoch||signal.aborted||!node.isConnected)continue;const url=URL.createObjectURL(cached.blob);urls.set(id,url);const img=document.createElement('img');img.src=url;img.alt='';img.width=240;img.height=336;node.replaceChildren(img);
    }catch(_){/* A cover failure must never block opening the document. */}
  }}finally{working=false;}
 }
 window.ReaderThumbnails={cover,mount,stop,generate,textCover,wrap};
 addEventListener('adaptive-route-change',stop);addEventListener('adaptive-paused',stop);
 addEventListener('adaptive-resumed',()=>{if(['home','library'].includes(window.ReaderApp?.route))mount(document.getElementById('screen'));});
})();

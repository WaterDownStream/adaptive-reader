/* Bounded local preparation. Originals are never modified. */
(function(){'use strict';
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;};
 const tick=()=>new Promise(r=>setTimeout(r,0));
 function check(signal){if(signal?.aborted)throw new DOMException('Operation cancelled','AbortError');}
 function crop(source,box){
  const x=Math.max(0,Math.min(.95,Number(box?.x)||0)),y=Math.max(0,Math.min(.95,Number(box?.y)||0));
  const w=Math.max(.05,Math.min(1-x,Number(box?.w)||1)),h=Math.max(.05,Math.min(1-y,Number(box?.h)||1));
  const out=canvas(source.width*w,source.height*h);out.getContext('2d').drawImage(source,x*source.width,y*source.height,source.width*w,source.height*h,0,0,out.width,out.height);return out;
 }
 async function prepare(source,{signal,enhance=true}={}){
  check(signal);const scale=Math.min(2,Math.max(1,1800/Math.max(source.width,source.height)),Math.sqrt(4000000/(source.width*source.height)));
  const c=canvas(source.width*scale,source.height*scale),ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height);
  if(!enhance)return c;
  const pixels=ctx.getImageData(0,0,c.width,c.height),d=pixels.data,hist=new Uint32Array(256);
  for(let i=0;i<d.length;i+=4){const g=Math.round(.299*d[i]+.587*d[i+1]+.114*d[i+2]);hist[g]++;}
  const percentile=f=>{let n=0;for(let i=0;i<256;i++){n+=hist[i];if(n>=c.width*c.height*f)return i;}return 255;};
  const low=percentile(.01),high=percentile(.99),invert=percentile(.5)<125,range=Math.max(30,high-low);
  for(let y=0;y<c.height;y++){
   for(let i=y*c.width*4;i<(y+1)*c.width*4;i+=4){let g=Math.max(0,Math.min(255,(.299*d[i]+.587*d[i+1]+.114*d[i+2]-low)*255/range));if(invert)g=255-g;d[i]=d[i+1]=d[i+2]=g;d[i+3]=255;}
   if(y%160===0){await tick();check(signal);}
  }ctx.putImageData(pixels,0,0);
  // Horizontal projection at thumbnail scale; ignore weak evidence such as photographs.
  const small=canvas(Math.min(720,c.width),Math.min(720,c.width)*c.height/c.width),sx=small.getContext('2d');sx.drawImage(c,0,0,small.width,small.height);
  const p=sx.getImageData(0,0,small.width,small.height).data,points=[];
  for(let y=3;y<small.height-3;y+=2)for(let x=3;x<small.width-3;x+=2)if(p[(y*small.width+x)*4]<100)points.push([x,y]);
  let angle=0;
  if(points.length>60&&points.length<small.width*small.height*.11){
   const score=a=>{const t=Math.tan(a*Math.PI/180),bins=new Uint32Array(small.height+200);for(const [x,y] of points){const row=Math.round(y-t*(x-small.width/2))+100;if(row>=0&&row<bins.length)bins[row]++;}let score=0;for(let i=1;i<bins.length;i++)score+=(bins[i]-bins[i-1])**2;return score;};
   const base=score(0);let best=base;
   for(let a=-7;a<=7;a+=.5){const s=score(a);if(s>best){best=s;angle=a;}await tick();check(signal);}
   if(best<base*1.2)angle=0;
  }
  const rad=-angle*Math.PI/180,border=16;
  const out=canvas(Math.abs(c.width*Math.cos(rad))+Math.abs(c.height*Math.sin(rad))+border*2,Math.abs(c.height*Math.cos(rad))+Math.abs(c.width*Math.sin(rad))+border*2),o=out.getContext('2d');
  o.fillStyle='white';o.fillRect(0,0,out.width,out.height);o.translate(out.width/2,out.height/2);o.rotate(rad);o.drawImage(c,-c.width/2,-c.height/2);c.width=c.height=1;small.width=small.height=1;return out;
 }
 function text(result){
  const paragraphs=[];
  for(const block of result.blocks||[])for(const p of block.paragraphs||[]){const lines=(p.lines||[]).map(l=>String(l.text||'').trim()).filter(Boolean);if(lines.length)paragraphs.push(lines.join(' '));}
  return (paragraphs.length?paragraphs.join('\n\n'):String(result.text||'')).replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
 }
 function score(result){const t=String(result.text||''),letters=(t.match(/[\p{L}\p{N}]/gu)||[]).length,noise=(t.match(/[^\p{L}\p{N}\p{P}\p{Z}\s]/gu)||[]).length;return letters<3?0:(Number(result.confidence)||0)-Math.min(35,noise/Math.max(1,t.length)*150);}
 window.OcrQuality={crop,prepare,text,score};
})();

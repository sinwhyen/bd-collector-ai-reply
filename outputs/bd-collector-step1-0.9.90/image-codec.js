(function(g){
'use strict';const cache=new Map();const pause=()=>new Promise(r=>setTimeout(r,0));
async function phase(label,fn){g.BDC_IMAGE?.onPhase?.(label);const start=performance.now();console.log('[BD图片]',label,'开始',start.toFixed(1));try{return await fn();}finally{g.BDC_IMAGE?.onPhase?.(label+'完成');console.log('[BD图片]',label,'结束',performance.now().toFixed(1),'耗时',(performance.now()-start).toFixed(1)+'ms');}}
async function prepare(dataUrl,name='poster.jpg',type='image/jpeg'){
 if(typeof dataUrl!=='string'||!/^data:image\/(jpeg|png|webp);base64,/i.test(dataUrl))throw Error('无效图片dataURL');
 const existing=cache.get(dataUrl);if(existing){console.log('[BD图片] 复用已转换Blob');return existing;}
 const task=(async()=>{const bytes=Math.floor((dataUrl.length-dataUrl.indexOf(',')-1)*.75);await pause();
 let blob;
 if(bytes>1024*1024){blob=await phase('压缩',async()=>{
  const image=new Image();image.decoding='async';image.src=dataUrl;await image.decode();if(!image.naturalWidth||!image.naturalHeight)throw Error('图片尺寸无效');await pause();
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);await pause();
  const output=await phase('转Blob（JPEG编码）',()=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('图片压缩失败')),'image/jpeg',.85)));canvas.width=canvas.height=1;image.src='';return output;
 });}else blob=await phase('转Blob',async()=>{await pause();return (await fetch(dataUrl)).blob();});
 return phase('包装File',async()=>new File([blob],blob.type==='image/jpeg'?name.replace(/\.[^.]+$/,'')+'.jpg':name,{type:blob.type||type,lastModified:Date.now()}));
 })();cache.set(dataUrl,task);if(cache.size>5)cache.delete(cache.keys().next().value);
 try{return await task;}catch(e){cache.delete(dataUrl);throw e;}
}
g.BDC_IMAGE={prepare,phase};
})(globalThis);

from pathlib import Path
import shutil,json
p=Path('outputs/bd-collector-step1-0.9.32');shutil.copytree('outputs/bd-collector-step1-0.9.31',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.32';m['content_scripts'][0]['js'].insert(0,'image-codec.js');f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
(p/'image-codec.js').write_text('''(function(g){
'use strict';const cache=new Map();const pause=()=>new Promise(r=>setTimeout(r,0));
async function phase(label,fn){const start=performance.now();console.log('[BD图片]',label,'开始',start.toFixed(1));try{return await fn();}finally{console.log('[BD图片]',label,'结束',performance.now().toFixed(1),'耗时',(performance.now()-start).toFixed(1)+'ms');}}
async function prepare(dataUrl,name='poster.jpg',type='image/jpeg'){
 if(typeof dataUrl!=='string'||!/^data:image\\/(jpeg|png|webp);base64,/i.test(dataUrl))throw Error('无效图片dataURL');
 const existing=cache.get(dataUrl);if(existing){console.log('[BD图片] 复用已转换Blob');return existing;}
 const task=(async()=>{const bytes=Math.floor((dataUrl.length-dataUrl.indexOf(',')-1)*.75);await pause();
 let blob;
 if(bytes>1024*1024){blob=await phase('压缩',async()=>{
  const image=new Image();image.decoding='async';image.src=dataUrl;await image.decode();await pause();
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);await pause();
  const output=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('图片压缩失败')),'image/jpeg',.85));canvas.width=canvas.height=1;image.src='';return output;
 });}else blob=await phase('转Blob',async()=>{await pause();return (await fetch(dataUrl)).blob();});
 return phase('包装File',async()=>new File([blob],blob.type==='image/jpeg'?name.replace(/\\.[^.]+$/,'')+'.jpg':name,{type:blob.type||type,lastModified:Date.now()}));
 })();cache.set(dataUrl,task);if(cache.size>3)cache.delete(cache.keys().next().value);
 try{return await task;}catch(e){cache.delete(dataUrl);throw e;}
}
g.BDC_IMAGE={prepare,phase};
})(globalThis);
''')
f=p/'main-world.js';s=f.read_text();a=s.index('  function markNoTranslate(');b=s.index('  // React 里',a)
s=s[:a]+'''  const markedNodes=new WeakSet(),markQueue=[];let marking=false;
  function markNoTranslate(root){
    if(root.nodeType!==1)return;
    markQueue.push({root,walker:null,first:true});if(!marking){marking=true;setTimeout(markBatch,0);}
  }
  function markBatch(){
    const until=performance.now()+6;let count=0;
    while(markQueue.length&&count<100&&performance.now()<until){
      const task=markQueue[0];if(!task.walker)task.walker=document.createTreeWalker(task.root,NodeFilter.SHOW_ELEMENT);
      const el=task.first?(task.first=false,task.root):task.walker.nextNode();if(!el){markQueue.shift();continue;}
      count++;if(markedNodes.has(el))continue;markedNodes.add(el);
      if(el.matches(NO_TRANSLATE)){if(el.getAttribute('translate')!=='no')el.setAttribute('translate','no');if(!el.classList.contains('notranslate'))el.classList.add('notranslate');}
    }
    if(markQueue.length)setTimeout(markBatch,0);else marking=false;
  }
'''+s[b:]
s=s.replace('  function onMutations(records) {','  function processMutations(records) {')
s=s.replace('  const trObserver = new MutationObserver(onMutations);','''  const mutationQueue=[];let processingMutations=false;
  function mutationBatch(){
    const records=mutationQueue.splice(0,20);try{processMutations(records);}finally{if(mutationQueue.length)setTimeout(mutationBatch,0);else processingMutations=false;}
  }
  function onMutations(records){
    for(const record of records)if(record.type==='childList'&&(record.addedNodes.length||record.removedNodes.length))mutationQueue.push(record);
    if(mutationQueue.length&&!processingMutations){processingMutations=true;setTimeout(mutationBatch,0);}
  }
  const trObserver = new MutationObserver(onMutations);''')
a=s.index('  function waitFor(');b=s.index('  const listFor =',a)
s=s[:a]+'''  async function waitFor(check,timeout,reason){
    const deadline=Date.now()+timeout,signal=operationSignal;
    while(true){
      if(signal?.aborted)throw new Error('操作已取消');
      const value=check();if(value)return value;
      if(Date.now()>=deadline)throw new Error(reason||'等待超时');
      await delay(Math.min(150,Math.max(1,deadline-Date.now())));
    }
  }
'''+s[b:]
a=s.index('  async function dataUrlFile(');b=s.index('  // 把图片放进输入框',a)
s=s[:a]+'''  async function dataUrlFile(dataUrl,name,type){
    guardOperation();const file=await BDC_IMAGE.prepare(dataUrl,name,type);guardOperation();return file;
  }
'''+s[b:]
s=s.replace("owned=true;via=await putImage(file,before);", "owned=true;via=await BDC_IMAGE.phase('粘贴',()=>putImage(file,before));")
s=s.replace("await waitFor(()=>imageDialog()||composerImages().length>before,10000,'海报预览或弹窗没出现');", "await BDC_IMAGE.phase('等弹窗',()=>waitFor(()=>imageDialog()||composerImages().length>before,10000,'海报预览或弹窗没出现'));")
s=s.replace("try{if(!button)throw new Error('确认按钮未找到');clicked=true;run(button);}","try{if(!button)throw new Error('确认按钮未找到');clicked=true;await BDC_IMAGE.phase('点确认 '+label,async()=>run(button));}")
s=s.replace("const ok=await waitFor(()=>!imageDialog()&&historyImageCount()>histBefore,1500,'').then(()=>true,()=>false);", "const ok=await BDC_IMAGE.phase('确认聊天新图片',()=>waitFor(()=>!imageDialog()&&historyImageCount()>histBefore,1500,'').then(()=>true,()=>false));")
f.write_text(s)
# Replace waiting observers in content with bounded polling as well (scan observer only schedules work).
f=p/'content.js';s=f.read_text();s=s.replace("console.log('[BD图片]',item.name,'| 图片步骤入口'", "console.log('[BD图片]',performance.now(),'| 读图开始',item.name,'| 图片步骤入口'")
s=s.replace("console.log('[BD图片]',item.name,'| 读到图片'", "console.log('[BD图片]',performance.now(),'| 读图结束',item.name,'| 读到图片'")
f.write_text(s)
# Sidebar tools always below full-width textarea, one left-aligned row.
f=p/'sidepanel.js';s=f.read_text();s=s.replace("row.className='textVersion';const links=", "row.className='textVersion';const links=")
s=s.replace("content.append(row);});const plus=document.createElement('button');plus.textContent='➕ 添加版本';plus.onclick=()=>{m.texts.push('');renderMessages();changed();};content.append(plus);", "content.append(row);});const plus=document.createElement('button');plus.textContent='+ 添加版本';plus.onclick=()=>{m.texts.push('');renderMessages();changed();};const links=content.children[0]?.querySelector('.textLinks');if(links)links.prepend(plus);")
# Each version gets its own tool row; Add version only on first row, keeping exact order.
s=s.replace("row.append(area,links,minus);", "row.append(area,minus,links);")
f.write_text(s)
f=p/'sidepanel.html';s=f.read_text().replace('<script src="reply-lib.js">','<script src="image-codec.js"></script><script src="reply-lib.js">');s=s.replace('</style>', '''.textVersion{display:grid;grid-template-columns:minmax(0,1fr) 24px}.textVersion>textarea{grid-column:1/-1;width:100%}.textVersion>.textLinks{grid-column:1/-1;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:6px;flex-wrap:wrap}.textLinks button,.textLinks select{width:auto;flex:0 1 auto;margin:0}.textVersion>button{grid-column:2;justify-self:end}.textVersion .textLinks{grid-row:auto}
</style>''');f.write_text(s)
# Compress newly uploaded sidebar images before storage, so content never receives the full 4MB when using the new uploader.
f=p/'sidepanel.js';s=f.read_text().replace(" const dataUrl=await new Promise", " let dataUrl=await new Promise")
s=s.replace(" const key=crypto.randomUUID(),all=", " const prepared=await BDC_IMAGE.prepare(dataUrl,file.name,file.type);if(file.size>1024*1024){dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('压缩图片读取失败'));reader.readAsDataURL(prepared);});}\n const key=crypto.randomUUID(),all=")
s=s.replace("const encoded={key,dataUrl,name:file.name,type:file.type,size:file.size}","const encoded={key,dataUrl,name:prepared.name,type:prepared.type,size:prepared.size}")
f.write_text(s)

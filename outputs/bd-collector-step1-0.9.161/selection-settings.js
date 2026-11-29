'use strict';
function selectionSettings(host,send,sendMedia){
  const details=document.createElement('details'),summary=document.createElement('summary');
  summary.textContent='同意买样后 · 商品与购物车示例';details.append(summary);host.append(details);
  const field=(label,input)=>{const row=document.createElement('label');row.style.display='block';row.append(label,input);details.append(row);return input;};
  const inputs=[1,2,3].map(i=>field('商品链接 '+i+' ',document.createElement('input')));
  for(const input of inputs)input.placeholder='完整商品链接或商品 ID';
  const upload=field('最后发送的购物车示例图 ',document.createElement('input'));
  upload.type='file';upload.accept='image/jpeg,image/png,image/webp';
  const image=document.createElement('img');image.style.maxWidth='120px';image.hidden=true;
  const save=document.createElement('button'),run=document.createElement('button'),status=document.createElement('div'),step=document.createElement('div');
  save.textContent='保存本店指引';run.textContent='发送本轮选品指引';status.setAttribute('role','status');
  details.append(image,save,status,step,run);
  const mediaButton=document.createElement('button'),mediaNote=document.createElement('div');
  host.append(mediaNote,mediaButton);mediaButton.hidden=true;
  let media=null,builtin=false,busy=false;
  mediaButton.onclick=async()=>{
    const target=media;
    if(!target || busy || !confirm(target.confirm))return;
    busy=true;mediaButton.disabled=true;
    try{await sendMedia(target);}catch(e){mediaNote.textContent=e.message;}
    finally{busy=false;mediaButton.disabled=false;}
  };
  let scope='',saved=null,view=null,loading=true;
  function show(pic){image.hidden=!pic;if(pic){image.src=pic.asset?chrome.runtime.getURL('media/PH/cart.png'):pic.dataUrl;image.alt=pic.name;}else image.removeAttribute('src');}
  async function update(newScope,newView,stage,ph=false,offer=null){
    media=offer;mediaNote.textContent=offer?.notice || (ph && newView ? (BDC_STAGE_MEDIA.hints[newView.stage]||'') : '');mediaButton.hidden=!offer||!!offer.disabled;
    mediaButton.disabled=busy;mediaButton.textContent=offer?.label||'';
    view=newView;step.textContent=stage||'';
    run.disabled=!view || !['agreed','picking'].includes(view.stage);
    if(newScope===scope && builtin===ph)return;
    builtin=ph;
    const current=scope=newScope;saved=null;loading=true;save.disabled=true;upload.value='';show(null);
    inputs.forEach(i=>i.value='');status.textContent='';
    if(!current)return;
    const key=BDC_SELECTION.configKey(current);
    try{const v=(await chrome.storage.local.get(key))[key];if(current!==scope)return;
      saved=v||null;inputs.forEach((e,i)=>e.value=v?.links[i]||'');show(v?.image || (ph?{asset:'cart',name:'本店加购示例'}:null));loading=false;save.disabled=false;
    }catch{if(current===scope)status.textContent='读取店铺指引失败';}
  }
  save.onclick=async()=>{
    if(loading || !scope)return;
    const current=scope,file=upload.files[0],links=inputs.map(e=>e.value.trim());save.disabled=true;
    try{
      let pic=saved?.image || (builtin?{asset:'cart',name:'本店加购示例'}:null);
      if(file){
        if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择 PNG、JPEG 或 WebP 图片。');
        const url=await new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=bad;r.readAsDataURL(file);});
        const check=new Image();check.src=url;await check.decode();
        pic={dataUrl:url,type:file.type,name:file.name};
      }
      const cfg={version:crypto.randomUUID(),links,image:pic};BDC_SELECTION.plan(cfg,'en');
      if(current!==scope)return;
      await chrome.storage.local.set({[BDC_SELECTION.configKey(current)]:cfg});
      if(current!==scope)return;saved=cfg;upload.value='';show(pic);status.textContent='已保存本店三个商品和购物车示例图。';
    }catch(e){if(current===scope)status.textContent=e.message||'图片无法读取。';}
    finally{if(current===scope)save.disabled=false;}
  };
  run.onclick=async()=>{
    if(!view || !confirm('确认向当前达人发送本轮选品指引？共八条，从已确认的进度继续。'))return;
    const current=scope;run.disabled=true;
    try{const ok=await send({scopeToken:view.scopeToken,round:view.round,revision:view.revision});if(current===scope)status.textContent=ok?'已完成本轮选品指引。':'请核对推荐区提示。';}
    catch(e){if(current===scope)status.textContent=e.message;}
  };
  return {update};
}

(function(g){
'use strict';
const fresh=type=>({type,texts:[''],imageKey:'',productId:''});
function convertOldSteps(config,posters=[]){
 if(Array.isArray(config.messages))return structuredClone(config.messages);
 const rawTemplates=config.inviteTemplates||config.templates||[config.inviteTemplate1||'',config.inviteTemplate2||'',config.inviteTemplate3||''];
 const templates=rawTemplates.map(t=>typeof t==='string'?t:t?.text||'');
 const mode=config.inviteKind||config.inviteMode||'text';
 const steps=config.inviteSteps||(mode==='poster'?[{type:'poster'}]:mode==='poster_text'?[{type:'poster'},{type:'text'}]:[{type:'text'}]).concat((config.inviteProductIds||config.productIds||[]).map(id=>({type:'product',id})));
 return steps.map(s=>s.type==='text'?{...fresh('text'),texts:s.texts||s.versions||(s.text?[s.text]:s.template?[templates[s.template-1]||'']:templates.filter(Boolean).length?templates.filter(Boolean):[''])}:s.type==='poster'?{...fresh('image'),imageKey:posters[s.poster??0]?.key||'legacy:'+String(s.poster??0)}:{...fresh('product'),productId:String(s.id||'')});
}
const image=(m,posters)=>posters.find(p=>p.key===m.imageKey)||(String(m.imageKey).startsWith('legacy:')?posters[Number(m.imageKey.split(':')[1])]:null);
function validate(messages,posters){
 if(!Array.isArray(messages)||!messages.length||messages.length>5)return '消息列表必须为 1–5 条（旧配置未截断，请保留备份后调整）';
 for(const [i,m]of messages.entries()){
  const prefix='第 '+(i+1)+' 条：';
  if(!['text','image','product'].includes(m.type))return prefix+'类型无效';
  if(m.type==='text'&&(!Array.isArray(m.texts)||!m.texts.some(t=>typeof t==='string'&&t.trim())))return prefix+'文字版本为空';
  if(m.type==='image'&&!image(m,posters)?.dataUrl)return prefix+'请去插件弹窗上传并选择图片';
  if(m.type==='product'&&!/^\d{15,20}$/.test(m.productId||''))return prefix+'商品 ID 必须为 15–20 位纯数字';
 }return '';
}
function resolve(messages,name,posters,random=Math.random){return messages.map((m,i)=>{
 const label=(m.type==='text'?'文字':m.type==='image'?'图片':'商品卡')+(i+1);
 if(m.type==='text'){const versions=m.texts.map((text,index)=>({text,index})).filter(v=>v.text.trim()),pick=versions[Math.floor(random()*versions.length)];return {type:'text',label,text:pick.text.replaceAll('{达人名}',name).replaceAll('{name}',name),version:pick.index+1};}
 if(m.type==='image')return {type:'poster',label,imageKey:image(m,posters)?.key||m.imageKey,posterData:structuredClone(image(m,posters))};
 return {type:'product',label,id:m.productId};
});}
g.BDC_MESSAGES={fresh,convertOldSteps,validate,resolve,image};
})(globalThis);

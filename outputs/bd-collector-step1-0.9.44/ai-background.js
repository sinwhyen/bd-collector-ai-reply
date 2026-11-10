'use strict';
const aiPrivacy=globalThis.BDC_AI_PRIVACY;
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_AI_REPLY','BD_AI_EVENT'].includes(msg?.type)||sender.id!==chrome.runtime.id)return;
 (async()=>{
  const {config={}}=await chrome.storage.local.get('config');if(config.aiEnabled===false||!config.monitorUrl)return {ok:false,replies:[],reason:'AI 暂不可用'};
  const base=new URL(config.monitorUrl);if(!['http:','https:'].includes(base.protocol))throw Error('服务器地址无效');
  const clientId=await ensureBDClientId(),aliases=Array.isArray(msg.privateAliases)?msg.privateAliases.slice(0,10):[];
  const body=msg.type==='BD_AI_REPLY'?{...aiPrivacy.payload(msg.value,aliases),computer:aiPrivacy.scrub(config.machine||config.bdName||'未命名电脑',aliases),clientId}:{requestId:msg.value?.requestId,cardId:msg.value?.cardId,kind:msg.value?.kind,text:aiPrivacy.scrub(msg.value?.text,aliases),clientId};
  // payload() accepts original sender names only internally; data arriving already sanitized retains its roles.
  if(msg.type==='BD_AI_REPLY')body.messages=(msg.value?.messages||[]).slice(-20).map(m=>({role:['我方','达人','系统'].includes(m.role)?m.role:'达人',time:/^[\d T:/-]{0,30}$/.test(m.time||'')?m.time:'',text:aiPrivacy.scrub(m.text,aliases).slice(0,1800)}));
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),msg.type==='BD_AI_REPLY'?35000:3000);
  try{const result=await fetch(new URL(msg.type==='BD_AI_REPLY'?'/api/ai-reply':'/api/ai-event',base).href,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json',...(config.monitorToken?{'X-BD-Token':config.monitorToken}:{})},body:JSON.stringify(body),signal:ctrl.signal});if(!result.ok)return {ok:false,replies:[],code:result.status===401?'AI_MONITOR_AUTH':'AI_HTTP',reason:'AI 暂不可用'};return await result.json();}finally{clearTimeout(timer);}
 })().then(reply).catch(()=>reply({ok:false,replies:[],code:'AI_NETWORK',reason:'AI 暂不可用'}));return true;
});

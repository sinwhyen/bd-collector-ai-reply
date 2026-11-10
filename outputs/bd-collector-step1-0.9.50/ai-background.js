'use strict';
const aiPrivacy=globalThis.BDC_AI_PRIVACY;
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_AI_REPLY','BD_AI_EVENT'].includes(msg?.type)||sender.id!==chrome.runtime.id)return;
 (async()=>{
  const {config={}}=await chrome.storage.local.get('config');
  if(config.aiEnabled===false||!config.monitorUrl)return{ok:false,replies:[],code:'AI_PHASE3_LOCKED',reason:'第三阶段预览待连接本地监控服务器，模型调用保持阻断'};
  const base=new URL(config.monitorUrl);if(!['http:','https:'].includes(base.protocol))throw Error('INVALID_SERVER');
  const clientId=await ensureBDClientId(),aliases=Array.isArray(msg.privateAliases)?msg.privateAliases.slice(0,10):[];
  const isReply=msg.type==='BD_AI_REPLY';
  const body=isReply?{...aiPrivacy.payload(msg.value,aliases),mode:msg.value?.mode==='rethink'?'rethink':'auto',stage:aiPrivacy.steps.includes(msg.value?.stage)?msg.value.stage:null,clientId}:{requestId:msg.value?.requestId,cardId:msg.value?.cardId,kind:msg.value?.kind,manualVersion:'materials-v1',clientId};
  if(isReply&&body.mode==='rethink'&&msg.value?.rethinkContext)body.rethinkContext=BDC_CONTEXT.verify(msg.value.rethinkContext,{budget:6000});
  // Hard boundary: recommendation traffic may ONLY call the local preview route.
  // Neither config, page messages nor environment can select a paid route.
  const endpoint=isReply?'/api/ai-preview':'/api/ai-event';
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5000);
  try{
   const response=await fetch(new URL(endpoint,base).href,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json',...(config.monitorToken?{'X-BD-Token':config.monitorToken}:{})},body:JSON.stringify(body),signal:ctrl.signal});
   if(!response.ok)return{ok:false,replies:[],code:response.status===401?'AI_MONITOR_AUTH':'AI_HTTP'};
   const result=await response.json();
   // A misconfigured/old server cannot return generated cards through this preview path.
   return isReply?{ok:false,replies:[],code:result.code==='AI_CONTEXT_INCOMPLETE'?'AI_CONTEXT_INCOMPLETE':result.preview?'AI_PHASE3_LOCKED':result.code||'AI_PHASE3_LOCKED',preview:result.preview}:result;
  }finally{clearTimeout(timer);}
 })().then(reply).catch(()=>reply({ok:false,replies:[],code:'AI_NETWORK',reason:'本地预览服务器暂不可用，规则推荐继续可用'}));return true;
});

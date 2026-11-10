'use strict';
const aiPrivacy=globalThis.BDC_AI_PRIVACY;
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_AI_REPLY','BD_AI_EVENT'].includes(msg?.type)||sender.id!==chrome.runtime.id)return;
 const localRequestId=crypto.randomUUID();
 (async()=>{
  const {config={}}=await chrome.storage.local.get('config');
  const humanTest=msg.type==='BD_AI_REPLY'&&msg.value?.mode==='rethink'&&msg.value?.humanTest===true;
  if(config.aiEnabled===false)return{ok:false,replies:[],code:'AI_DISABLED',reason:'AI推荐开关已关闭，请在插件设置勾选启用AI推荐并保存；自动补位仍保持阻断'};
  if(!humanTest&&!config.monitorUrl)return{ok:false,replies:[],code:'AI_PHASE3_LOCKED',reason:'第三阶段预览待连接本地监控服务器，模型调用保持阻断'};
  const base=new URL(humanTest?'http://127.0.0.1:8788':config.monitorUrl);if(!['http:','https:'].includes(base.protocol))throw Error('INVALID_SERVER');
  if(msg.type==='BD_AI_REPLY'&&!humanTest)return{ok:false,replies:[],code:'AI_TEST_ONLY',reason:'自动补位保持阻断；请手动点AI再想想进行人工测试'};
  const clientId=await ensureBDClientId(),aliases=Array.isArray(msg.privateAliases)?msg.privateAliases.slice(0,10):[];
  const isReply=msg.type==='BD_AI_REPLY';
  const body=isReply?{...aiPrivacy.payload(msg.value,aliases),mode:msg.value?.mode==='rethink'?'rethink':'auto',stage:aiPrivacy.steps.includes(msg.value?.stage)?msg.value.stage:null,clientId}:{requestId:msg.value?.requestId,cardId:msg.value?.cardId,kind:msg.value?.kind,manualVersion:'materials-v1',clientId};
  if(humanTest&&msg.value?.humanContext)body.humanContext=msg.value.humanContext;
  // Automatic traffic stays blocked. Only the explicit human-test action has a fixed local route.
  const endpoint=humanTest?'/api/ai-human-test':isReply?'/api/ai-preview':'/api/ai-event';if(humanTest){body.humanTest=true;body.interactive=true;body.fakeFixture=msg.value?.fakeFixture===true;body.clientRequestId=localRequestId;}
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),humanTest?95000:5000);
  try{
   const response=await fetch(new URL(endpoint,base).href,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json',...(humanTest?{'X-BD-Extension-ID':chrome.runtime.id}:{}),...(config.monitorToken?{'X-BD-Token':config.monitorToken}:{})},body:JSON.stringify(body),signal:ctrl.signal});
   if(!response.ok)return{ok:false,replies:[],code:response.status===401?'AI_MONITOR_AUTH':'AI_TEST_HTTP',reason:'本机人工测试接口 '+new URL(endpoint,base).href+' 返回HTTP '+response.status+'；监控健康与AI状态独立，请按请求ID核查服务日志。',diagnostics:{requestId:localRequestId,phase:'local_service_http',apiAttempted:null,httpStatus:response.status}};
   const result=await response.json();
   // A misconfigured/old server cannot return generated cards through this preview path.
   if(humanTest)return result;
   return isReply?{ok:false,replies:[],code:result.code==='AI_CONTEXT_INCOMPLETE'?'AI_CONTEXT_INCOMPLETE':result.preview?'AI_PHASE3_LOCKED':result.code||'AI_PHASE3_LOCKED',preview:result.preview}:result;
  }finally{clearTimeout(timer);}
 })().then(reply).catch(()=>reply({ok:false,replies:[],code:'AI_TEST_SERVICE',reason:'人工测试服务未响应（127.0.0.1:8788）。是否已发往网关需按请求ID查技术日志，请勿重复点击。',diagnostics:{requestId:localRequestId,phase:'local_service_response_unknown',apiAttempted:null,httpStatus:null}}));return true;
});

'use strict';
const AI_CONTENT_BUILD='0.9.161-current-turn',AI_LOCAL_BASE='http://127.0.0.1:8788';
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_AI_PREVIEW','BD_AI_GENERATE','BD_AI_EVENT','BD_AI_REPLY','BD_AI_SELECT_MODEL'].includes(msg?.type)||sender.id!==chrome.runtime.id)return;
 const traceId=crypto.randomUUID();
 (async()=>{
  if(msg.type==='BD_AI_REPLY')return{ok:false,code:'AI_ENTRY_RETIRED',reason:'旧批量AI入口已退役。请刷新TikTok页，在推荐回复模块手动点击AI推荐。',diagnostics:{requestId:traceId,apiAttempted:false}};
  let config,clientId;
  try {
   ({config={}}=await chrome.storage.local.get('config'));
   clientId=await ensureBDClientId();
  } catch {
   return {ok:false,code:'AI_CLIENT_STORAGE',reason:'Chrome 暂时无法读取插件的本地设置，请稍后点「重试生成」。',diagnostics:{requestId:traceId,apiAttempted:false}};
  }
  if(config.killSwitch===true||config.aiEnabled===false)return{ok:false,code:'AI_DISABLED',reason:'AI推荐已关闭或killSwitch已启用。',diagnostics:{requestId:traceId,apiAttempted:false}};
  const value=msg.value||{};if(msg.type!=='BD_AI_EVENT'){if(!Object.hasOwn(BDC_AI_MODELS.MODELS,value.modelId))return{ok:false,code:'AI_MODEL_NOT_ALLOWED',reason:'请选择当前版本支持的回复模型。',diagnostics:{requestId:traceId,apiAttempted:false}};if(value.modelId!==(config.aiModel||BDC_AI_MODELS.DEFAULT))return{ok:false,code:'AI_MODEL_SELECTION_CHANGED',reason:'模型已切换，请重新预览后推荐。',diagnostics:{apiAttempted:false}};}if(msg.type!=='BD_AI_EVENT'&&value.contentBuild!==AI_CONTENT_BUILD)return{ok:false,code:'AI_STALE_CONTENT',reason:'当前TikTok页仍是旧content script，请刷新全部TikTok页面和侧边栏。',diagnostics:{requestId:traceId,apiAttempted:false}};
  let progressCard;
  if (value.progressCard && ['BD_AI_PREVIEW','BD_AI_GENERATE'].includes(msg.type)) {
   const checked = await progressStore.forAI(value.progressCard, value.shopCode || value.progressCard.shop, sender);
   if (!checked.ok) return {...checked,diagnostics:{requestId:traceId,apiAttempted:false}};
   progressCard = checked.card;
  }
  let endpoint,body;
  if(msg.type==='BD_AI_PREVIEW'){
   let context;
   try {context=BDC_STAGE1_CONTEXT.verify(value.context);}
   catch {return{ok:false,code:'AI_CONTEXT_INVALID',reason:'当前聊天记录格式异常，请刷新聊天页后重新生成。',diagnostics:{requestId:traceId,apiAttempted:false}};}
   endpoint='/api/stage1-preview';body={clientId,shopCode:value.shopCode,shop:value.shop,shopId:value.shopId,shopRegion:value.shopRegion,category:value.category,manualShopSelection:value.manualShopSelection===true,modelId:value.modelId,conversationToken:value.conversationToken,context,...(progressCard ? {progressCard} : {})};
  }
  if(msg.type==='BD_AI_GENERATE'){endpoint='/api/stage1-reply';if(value.trigger==='conversation_open'&&config.aiAutoRecommend===false)return{ok:false,code:'AI_AUTO_DISABLED',reason:'打开对话自动推荐已关闭',diagnostics:{apiAttempted:false}};body={clientId,manual:value.trigger!=='conversation_open',trigger:value.trigger==='conversation_open'?'conversation_open':'manual',modelId:value.modelId,previewId:value.previewId,conversationToken:value.conversationToken};}
  if(msg.type==='BD_AI_EVENT'){endpoint='/api/stage1-event';body={clientId,requestId:value.requestId,cardId:value.cardId,kind:value.kind};for(const k of ['editDistance','draftEditDistance','filledLength','finalLength'])if(Number.isInteger(value[k]))body[k]=value[k];if(value.within30s===true)body.within30s=true;}
  if(msg.type==='BD_AI_SELECT_MODEL'){endpoint='/api/stage1-select-model';body={clientId,modelId:value.modelId};}
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),msg.type==='BD_AI_GENERATE'?95000:10000);
  try{
   if(msg.type==='BD_AI_PREVIEW'){
    const options={credentials:'omit',cache:'no-store',signal:ctl.signal};
    const health=await fetch(AI_LOCAL_BASE+'/api/health',options);
    if(!health.ok)return{ok:false,code:'AI_MONITOR_HTTP',reason:'本地服务健康接口返回 HTTP '+health.status,diagnostics:{requestId:traceId,apiAttempted:false}};
    const h=await health.json();
    const wrongService=reason=>({ok:false,code:'AI_SERVER_VERSION',reason,diagnostics:{requestId:traceId,apiAttempted:false}});
    if(!h.ok||h.service!=='bd-monitor'||h.version!=='0.9.127')return wrongService('请核对占用 8788 端口的程序，并从 BD 安装目录运行 Start.cmd。');
    if(h.replyEngineBuild!==chrome.runtime.getManifest().version && value.modelId.startsWith('doubao-')){
     const runtime=await fetch(AI_LOCAL_BASE+'/api/ai-status',options);
     const active=runtime.ok?await runtime.json():null;
     if(!active?.ok || !Number.isInteger(h.pid) || active.pid!==h.pid)return wrongService('本地 AI 服务正在切换或没有就绪，请稍后点「重试生成」。');
     if(!Array.isArray(active.models)||!active.models.some(model=>model?.id===value.modelId))return wrongService('占用 8788 端口的 BD 服务未提供当前豆包模型。请结束旧服务，再从升级过的安装目录运行 Start.cmd。');
    }
   }
   console.log('[BD AI]',{阶段:msg.type==='BD_AI_GENERATE'?'向真实推荐路由提交':'本地准备/统计',endpoint,traceId});
   const response=await fetch(AI_LOCAL_BASE+endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-BD-Extension-ID':chrome.runtime.id,...(config.monitorToken?{'X-BD-Token':config.monitorToken}:{})},body:JSON.stringify(body),signal:ctl.signal});
   if(!response.ok)return{ok:false,code:'AI_LOCAL_HTTP',reason:'本地接口 '+endpoint+' 返回HTTP '+response.status+(response.status===401?'：监控口令不匹配':response.status===403?'：插件ID/来源未登记':'：请查看本地服务技术日志'),diagnostics:{requestId:traceId,apiAttempted:false,httpStatus:response.status}};
   return await response.json();
  }finally{clearTimeout(timer);}
 })().then(reply).catch(error=>reply({ok:false,code:error.name==='AbortError'?'AI_LOCAL_TIMEOUT':'AI_LOCAL_OFFLINE',reason:error.name==='AbortError'?'本地推荐请求等待超时。若已开始模型请求，请按请求ID核对，不要重复点击。':'无法连接本地推荐服务 http://127.0.0.1:8788。请在本机安装目录双击 Start.cmd 并保持服务窗口开启；资质查询失败不会阻断AI。',diagnostics:{requestId:traceId,apiAttempted:msg.type==='BD_AI_GENERATE'?null:false}}));return true;
});

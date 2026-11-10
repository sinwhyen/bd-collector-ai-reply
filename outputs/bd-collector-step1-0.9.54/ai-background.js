'use strict';
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_AI_PREVIEW','BD_AI_GENERATE','BD_AI_EVENT','BD_AI_REPLY'].includes(msg?.type)||sender.id!==chrome.runtime.id)return;
 (async()=>{const {config={}}=await chrome.storage.local.get('config');if(config.killSwitch===true||config.aiEnabled===false)return{ok:false,code:'AI_DISABLED',reason:'AI推荐已关闭或killSwitch已启用。'};
 if(msg.type==='BD_AI_REPLY')return{ok:false,code:'STAGE1_MANUAL_ONLY',reason:'第1阶段只支持在当前聊天手动点AI推荐；不自动补位，不生成批量邀请AI模板。'};
 const clientId=await ensureBDClientId(),value=msg.value||{};let endpoint,body;
 if(msg.type==='BD_AI_PREVIEW'){endpoint='/api/stage1-preview';body={clientId,shopCode:value.shopCode,shop:value.shop,shopId:value.shopId,shopRegion:value.shopRegion,category:value.category,manualShopSelection:value.manualShopSelection===true,conversationToken:value.conversationToken,context:BDC_STAGE1_CONTEXT.verify(value.context)};}
 if(msg.type==='BD_AI_GENERATE'){endpoint='/api/stage1-reply';body={clientId,manual:true,previewId:value.previewId,conversationToken:value.conversationToken};}
 if(msg.type==='BD_AI_EVENT'){endpoint='/api/stage1-event';body={clientId,requestId:value.requestId,cardId:value.cardId,kind:value.kind};for(const k of ['editDistance','draftEditDistance','filledLength','finalLength'])if(Number.isInteger(value[k]))body[k]=value[k];if(value.within30s===true)body.within30s=true;}
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),msg.type==='BD_AI_GENERATE'?95000:10000);
 try{const response=await fetch('http://127.0.0.1:8788'+endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json','X-BD-Extension-ID':chrome.runtime.id,...(config.monitorToken?{'X-BD-Token':config.monitorToken}:{})},body:JSON.stringify(body),signal:ctl.signal});if(!response.ok)return{ok:false,code:'AI_LOCAL_HTTP',reason:'本机服务接口 '+endpoint+' 返回HTTP '+response.status+'；请确认插件和服务均为0.9.54。'};return await response.json();}finally{clearTimeout(timer);}
 })().then(reply).catch(()=>reply({ok:false,code:'AI_LOCAL_NETWORK',reason:'本机0.9.54服务未响应。若已点击生成，请勿重复点击；核对服务技术日志和请求ID。'}));return true;
});

(function(g){'use strict';
function config(value){
 let u;try{u=new URL(String(value||'').trim());}catch{throw Error('请填写监控服务器根地址，例如 http://127.0.0.1:8788');}
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.search||u.hash)throw Error('监控地址应为不含账号、口令或查询参数的http/https根地址，例如 http://127.0.0.1:8788');
 const normalized=/^\/api\/(?:status|runtime|version|report|download)\/?$/.test(u.pathname);
 if(normalized)u.pathname='/';
 if(u.pathname!=='/')throw Error('监控地址只填写协议、IP和端口；不要填写接口路径。例如 http://127.0.0.1:8788');
 return{base:u.href.replace(/\/+$/,''),normalized};
}
const hint=base=>{const u=new URL(base);return u.port==='8788'&&!['127.0.0.1','localhost','[::1]'].includes(u.hostname)?'本机人工测试服务8788仅监听127.0.0.1，请将监控地址改为 http://127.0.0.1:8788；局域网监控服务使用8787。':'请确认该地址的监控服务已启动、端口正确；本机测试使用 http://127.0.0.1:8788。';};
async function responseError(response,endpoint,base){
 // Never show arbitrary upstream body, exception paths, proxy credentials or headers.
 let known='';try{const raw=await response.text();if(raw.length<=16000&&/latest\.json/.test(raw)&&/ENOENT|不存在|缺少/i.test(raw))known='升级包配置缺少latest.json（这不是AI或监控健康错误）；';}catch{}
 return{ok:false,code:'MONITOR_HTTP',httpStatus:response.status,endpoint,reason:`监控接口 ${endpoint} 返回 HTTP ${response.status}。${known}${hint(base)} AI网关和模型鉴权未探测。`};
}
async function test(url,token,{fetcher=fetch,timeoutMs=5000}={}){
 let c;try{c=config(url);}catch(e){return{ok:false,code:'MONITOR_ADDRESS',reason:e.message};}
 const {base}=c;let endpoint=base+'/api/status';
 async function request(path,init={}){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeoutMs);
  try{const response=await fetcher(base+path,{...init,credentials:'omit',cache:'no-store',headers:{...(init.headers||{}),...(token?{'X-BD-Token':token}:{})},signal:ctl.signal});
   // Read response while the timeout remains active; a hanging body must not hang the test.
   const body=await response.text();return{ok:response.ok,status:response.status,text:async()=>body,json:async()=>JSON.parse(body)};
  }finally{clearTimeout(timer);}
 }
 try{
  const r=await request('/api/status');if(!r.ok)return await responseError(r,endpoint,base);
  let data;try{data=await r.json();}catch{return{ok:false,code:'MONITOR_NOT_JSON',endpoint,reason:'监控状态接口返回的不是JSON。请填写BD监控服务器地址，不是模型网关或网页地址。'};}
  if(!Array.isArray(data?.tasks))return{ok:false,code:'MONITOR_WRONG_SERVICE',endpoint,reason:'响应不是BD监控任务列表，请核对端口和服务器地址。'};
  endpoint=base+'/api/report';const auth=await request('/api/report',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if(auth.status===401||auth.status===403)return{ok:false,code:'MONITOR_AUTH',httpStatus:auth.status,endpoint,reason:'监控服务可达，但监控口令不匹配；请核对监控口令。此口令不是模型API Key。'};
  if(auth.status!==400)return auth.ok?{ok:false,code:'MONITOR_AUTH_PROTOCOL',httpStatus:auth.status,endpoint,reason:'监控可达，但空上报验证未按预期返回400，请检查监控服务版本；没有测试AI网关。'}:await responseError(auth,endpoint,base);
  const result={ok:true,base,normalized:c.normalized,tasks:data.tasks.length,endpoint:base+'/api/status',monitorHealth:'healthy',monitorAuth:'verified',aiGateway:'not_probed',modelAuth:'not_probed',manualStatus:'手册状态：旧服务未提供；不影响监控连接'};
  // Runtime metadata only; no model, DNS/TLS probe, request body or chat is sent.
  try{let info=await request('/api/ai-status');if(info.status===404)info=await request('/api/runtime');if(info.ok){const runtime=await info.json();if(/^0\.\d+\.\d+$/.test(runtime.version||''))result.runtimeVersion=runtime.version;const stages=(runtime.manuals||[]).flatMap(x=>x.stages||[]);result.manualStatus=stages.some(x=>x.status==='approved')?'手册状态：存在已审核章节（不代表模型调用已验证）':stages.some(x=>x.status==='pending_review_test')?'手册状态：有待审核测试稿':'手册状态：无可用正式手册；不影响监控连接';}}catch{result.runtimeNotice='运行时信息未读取；监控健康与口令验证已通过';}
  return result;
 }catch(e){return{ok:false,code:e.name==='AbortError'?'MONITOR_TIMEOUT':'MONITOR_NETWORK',endpoint,reason:(e.name==='AbortError'?'监控接口等待超过5秒：':'无法连接监控接口：')+endpoint+'。'+hint(base)+' AI网关和模型鉴权未探测。'};}
}
g.BDC_MONITOR_CONNECTION={config,test};if(typeof module!=='undefined')module.exports=g.BDC_MONITOR_CONNECTION;
})(globalThis);

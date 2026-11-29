'use strict';
const detailJobs=new Map();let lastQualificationFinished=0;
const normName=v=>String(v||'').trim();
function detailURL(value,cname){
 const u=new URL(value);
 const origins=['https://affiliate.tiktokshopglobalselling.com','https://seller.tiktokshopglobalselling.com'];
 if(!origins.includes(u.origin))throw Error('详情网址的站点未支持');
 if(!/^\/affiliate\/creator\/detail\/?$/.test(u.pathname))throw Error('详情网址的路径未支持');
 const name=normName(u.searchParams.get('cname'));
 if(!name)throw Error('详情网址缺少达人账号 cname');
 if(name!==normName(cname))throw Error('详情网址中的达人账号与当前查询对象不同');
 return u.href;
}
function qualificationLog(job,stage,extra={}){const data={方式:job.method==='minimized_window'?'最小化独立窗口':'后台标签页',阶段:stage,耗时Ms:Date.now()-job.started,成交件数:job.qualification?.unitsSold??null,预计发布率:job.qualification?.fulfillmentRate??null,最高播放:job.qualification?.videoViews?.length?Math.max(...job.qualification.videoViews):null,...extra};const key=JSON.stringify(data, (k,v)=>k==='耗时Ms'?undefined:v);if(key===job.lastLoggedStage)return;job.lastLoggedStage=key;console.log('[BD资质]',data);}
function allMissing(q){return q?.unitsSold==null&&q?.fulfillmentRate==null&&!q?.videoViews?.length;}
async function keepPage(job){const {config={}}=await chrome.storage.local.get('config');return config.qualificationDebugKeepPage===true;}
async function stopAndClose(resource,job,keep){if(!resource?.tabId)return;await chrome.tabs.sendMessage(resource.tabId,{type:'BD_DETAIL_QUAL_STOP'}).catch(()=>{});const tab=await chrome.tabs.get(resource.tabId).catch(()=>null);if(!tab)return;if(keep){qualificationLog(job,'调试保留详情页',{tabId:tab.id,windowId:tab.windowId});return;}
 let safe=false;try{detailURL(tab.url,job.cname);safe=true;}catch{try{const u=new URL(tab.url);safe=/(^|\.)tiktok(?:shopglobalselling|globalselling|shop)\.com$/.test(u.hostname)&&/login|sign.?in|passport|auth/i.test(u.pathname);}catch{}}
 if(!safe){qualificationLog(job,'未关闭已跳到其他地址的页',{tabId:tab.id,url:BDC_QUAL_DIAGNOSTICS.safeURL(tab.url)});return;}
 if(resource.ownedWindow){const tabs=await chrome.tabs.query({windowId:resource.windowId});if(tabs.length===1&&tabs[0].id===resource.tabId){await chrome.windows.remove(resource.windowId);return;}}
 await chrome.tabs.remove(resource.tabId);
}
async function reportPage(job){if(!job.detailTabId)return;const tab=await chrome.tabs.get(job.detailTabId).catch(()=>null);if(!tab)return;const data={url:BDC_QUAL_DIAGNOSTICS.safeURL(tab.url||tab.pendingUrl),title:BDC_QUAL_DIAGNOSTICS.safeText(tab.title,[job.cname]),tabId:tab.id,windowId:tab.windowId};qualificationLog(job,'后台页最终位置',data);const signature=JSON.stringify(data);if(signature!==job.lastPageSignature){job.lastPageSignature=signature;await chrome.tabs.sendMessage(job.imId,{type:'BD_QUAL_PAGE_LOCATION',data,method:job.method,elapsedMs:Date.now()-job.started}).catch(()=>{});}try{job.redirectedToLogin=/login|sign.?in|passport/i.test(new URL(tab.url).pathname);}catch{}}
async function finishDetail(imId,job,ok,reason=''){
 if(job.finishing||detailJobs.get(imId)!==job)return;job.finishing=true;clearInterval(job.watchdog);
 try{
  if(job.purpose==='qualification'){job.qualification=BDC_QUALIFICATION.sanitize({...job.qualification,queriedAt:Date.now(),method:job.method,readerVersion:157,incomplete:!!reason});await reportPage(job);qualificationLog(job,reason?'结束（缺失字段需人工判断）':'读取完成');const keep=await keepPage(job);for(const resource of job.resources||[])await stopAndClose(resource,job,keep);}
  else{await chrome.tabs.update(imId,{active:true});if(job.detailTabId){const tab=await chrome.tabs.get(job.detailTabId).catch(()=>null);if(tab){detailURL(tab.url,job.cname);await chrome.tabs.remove(job.detailTabId);}}}
  if(job.purpose==='qualification'&&ok){const {bdCreatorQualifications={},bdCooperationSummaries={}}=await chrome.storage.local.get(['bdCreatorQualifications','bdCooperationSummaries']),k=BDC_QUALIFICATION.key(job.shopId,job.cname);if(!BDC_QUALIFICATION.hasData(job.qualification)){delete bdCreatorQualifications[k];await chrome.storage.local.set({bdCreatorQualifications});}else{bdCreatorQualifications[k]=job.qualification;bdCooperationSummaries[k]={...(bdCooperationSummaries[k]||{}),qualification:BDC_QUALIFICATION.payload(job.qualification)};await chrome.storage.local.set({bdCreatorQualifications,bdCooperationSummaries});}}
  await chrome.tabs.sendMessage(imId,{type:'DETAIL_DONE',cname:job.cname,jobId:job.id,ok,reason,purpose:job.purpose,qualification:job.qualification||null});
 }catch{await chrome.tabs.sendMessage(imId,{type:'DETAIL_DONE',cname:job.cname,jobId:job.id,ok:false,reason:'详情页清理失败，请手动检查',purpose:job.purpose}).catch(()=>{});}
 finally{detailJobs.delete(imId);if(job.purpose==='qualification')lastQualificationFinished=Date.now();}
}
async function qualificationStillNeeded(job) {
 const reply = await chrome.tabs.sendMessage(job.imId,{type:'BD_QUAL_STILL_NEEDED',cname:job.cname}).catch(()=>null);
 return reply?.needed === true && !job.finishing && detailJobs.get(job.imId) === job;
}
async function fallbackWindow(imId,job){if(job.finishing||job.transitioning||job.fallbackTried)return;job.transitioning=true;job.fallbackTried=true;
 try{await reportPage(job);if(job.redirectedToLogin){await finishDetail(imId,job,false,'详情页跳到了登录页，请先确认当前店铺已登录');return;}qualificationLog(job,'后台字段未读全→尝试最小化独立窗口');const old=job.resources.at(-1);job.detailTabId=null;await stopAndClose(old,job,await keepPage(job));if(job.finishing||Date.now()>=job.totalDeadline)return;
 if(!await qualificationStillNeeded(job)){await finishDetail(imId,job,false,'面板或对话已切换，延后查询');return;}
 const win=await chrome.windows.create({url:job.detailUrl,state:'minimized',focused:false});const tab=win.tabs?.[0]||(await chrome.tabs.query({windowId:win.id}))[0];if(!tab)throw Error('最小化窗口没有详情标签页');const resource={tabId:tab.id,windowId:win.id,ownedWindow:true};job.resources.push(resource);if(job.finishing||detailJobs.get(imId)!==job){await stopAndClose(resource,job,await keepPage(job));return;}job.detailTabId=tab.id;job.method='minimized_window';job.stage='最小化独立窗口加载';job.attemptStarted=Date.now();job.deadline=Math.min(job.totalDeadline,job.attemptStarted+15000);qualificationLog(job,job.stage,{windowState:win.state,focused:win.focused,tabId:tab.id});
 }catch{await finishDetail(imId,job,true,'最小化独立窗口创建/加载失败，需人工判断');}
 finally{job.transitioning=false;}
}
function watchDetail(imId,job){job.watchdog=setInterval(()=>{
 if(job.finishing)return;
 if(job.redirectedToLogin){void finishDetail(imId,job,false,'详情页跳到了登录页，请先确认当前店铺已登录');return;}
 if(Date.now()>=job.totalDeadline){void finishDetail(imId,job,job.purpose==='qualification',job.purpose==='qualification'?'两种后台方式在30秒内未读全；卡在'+job.stage:'详情获取失败：30秒超时');return;}
 if(job.transitioning)return;
 if(Date.now()>=job.deadline){if(job.purpose==='qualification'&&!job.fallbackTried&&BDC_QUALIFICATION.dataCount(job.qualification)<3&&job.detailUrl)void fallbackWindow(imId,job);else void finishDetail(imId,job,job.purpose==='qualification',job.purpose==='qualification'?'详情页15秒未读全；卡在'+job.stage:'详情获取失败：30秒超时');return;}
 if(job.purpose==='qualification'&&job.detailTabId&&Date.now()-(job.lastTick||0)>=1000){job.lastTick=Date.now();void reportPage(job);void chrome.tabs.sendMessage(job.detailTabId,{type:'BD_DETAIL_QUAL_TICK',jobId:job.id}).catch(()=>{});}
 },250);}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!sender.tab||!['EXPECT_DETAIL','OPEN_DETAIL','DETAIL_SAVED','DETAIL_TIMEOUT','DETAIL_CONTEXT','DETAIL_ACTIVATE','DETAIL_PROGRESS','DETAIL_DIAGNOSTIC'].includes(msg?.type))return;
 (async()=>{
  const cname=normName(msg.cname),imId=sender.tab.id;
  if(['DETAIL_CONTEXT','DETAIL_ACTIVATE'].includes(msg.type)){const job=[...detailJobs.values()].find(x=>x.detailTabId===sender.tab.id&&!x.finishing);if(msg.type==='DETAIL_ACTIVATE'&&job&&job.purpose!=='qualification')await chrome.tabs.update(sender.tab.id,{active:true});return job?{ok:true,managed:true,purpose:job.purpose,method:job.method,shopId:job.shopId,shopRegion:job.shopRegion,started:job.started,deadline:job.deadline,jobId:job.id}:{ok:true,managed:false};}
  if(msg.type==='EXPECT_DETAIL'){
   const im=new URL(sender.tab.url);if(!im.searchParams.get('shop_region')||!im.searchParams.get('shop_id'))throw Error('无法确定当前店铺');
   if(msg.purpose==='qualification'){const session=await chrome.storage.session.get(['bdTaskOwners','bdTaskOwner']),owners=Object.values(session.bdTaskOwners||{});if(session.bdTaskOwner)owners.push(session.bdTaskOwner);if(owners.some(o=>Date.now()-(o.updatedAt||0)<30000))throw Error('批量任务运行中，延后查询');if([...detailJobs.values()].some(j=>j.purpose==='qualification'))throw Error('其他资质查询进行中，稍后再查');if(Date.now()-lastQualificationFinished<3000)throw Error('资质查询间隔不足3秒，稍后再查');}
   if(detailJobs.has(imId))throw Error('已有详情任务');const now=Date.now(),purpose=msg.purpose==='qualification'?'qualification':'collect',job={id:crypto.randomUUID(),imId,cname,shopId:im.searchParams.get('shop_id'),shopRegion:im.searchParams.get('shop_region'),purpose,method:'background_tab',started:now,totalDeadline:now+30000,deadline:now+15000,stage:'捕获详情网址/达人ID',detailTabId:null,resources:[]};detailJobs.set(imId,job);if(purpose==='qualification'){qualificationLog(job,job.stage);watchDetail(imId,job);}return{ok:true,jobId:job.id};
  }
  if(msg.type==='OPEN_DETAIL'){
   const job=detailJobs.get(imId);if(!job||job.cname!==cname||job.finishing)throw Error('无匹配的等待任务');if(job.detailTabId)throw Error('详情标签页已打开');const url=detailURL(msg.url,cname),d=new URL(url);if(d.searchParams.get('shop_region')!==job.shopRegion||d.searchParams.get('shop_id')!==job.shopId)throw Error('店铺不一致');job.detailUrl=url;const im=await chrome.tabs.get(imId);if(job.purpose==='qualification'){job.stage='后台页加载';qualificationLog(job,job.stage,{creatorId:d.searchParams.get('cid')||'缺失',idSource:'资料卡更多信息捕获网址的cid参数',url:BDC_QUAL_DIAGNOSTICS.safeURL(url)});}
   if(job.purpose==='qualification' && !await qualificationStillNeeded(job))throw Error('面板或对话已切换，延后查询');
   const tab=await chrome.tabs.create({url,active:job.purpose!=='qualification',index:im.index+1,windowId:im.windowId});job.detailTabId=tab.id;job.resources.push({tabId:tab.id,windowId:tab.windowId,ownedWindow:false});
   if(job.finishing||detailJobs.get(imId)!==job){await chrome.tabs.remove(tab.id).catch(()=>{});throw Error('详情任务已结束');}
   if(job.purpose!=='qualification'){job.started=Date.now();job.deadline=job.started+30000;job.totalDeadline=job.deadline;watchDetail(imId,job);}else job.deadline=Math.min(job.totalDeadline,Date.now()+15000);return{ok:true,tabId:tab.id,jobId:job.id};
  }
  if(['DETAIL_PROGRESS','DETAIL_SAVED','DETAIL_DIAGNOSTIC'].includes(msg.type)){
   const entry=[...detailJobs.entries()].find(([,j])=>j.detailTabId===sender.tab.id&&j.cname===cname&&!j.finishing);if(!entry)return{ok:true,ignored:true};const[id,job]=entry;detailURL(sender.tab.url,cname);if(new URL(sender.tab.url).searchParams.get('shop_id')!==job.shopId)throw Error('店铺不一致');
   if(msg.type==='DETAIL_DIAGNOSTIC'){const d=BDC_QUAL_DIAGNOSTICS.snapshot(msg.diagnostic,[cname]);console.log('[BD资质]',{阶段:'区块诊断',方式:job.method,耗时Ms:Date.now()-job.started,...d});await chrome.tabs.sendMessage(id,{type:'BD_QUAL_DIAGNOSTIC',diagnostic:d,method:job.method,elapsedMs:Date.now()-job.started}).catch(()=>{});return{ok:true};}
   if(job.purpose==='qualification'){if(msg.qualification){const old=job.qualification||{},q=BDC_QUALIFICATION.sanitize(msg.qualification);job.qualification=BDC_QUALIFICATION.sanitize({...q,profileAverageViews:q.profileAverageViews??old.profileAverageViews,unitsSold:q.unitsSold??old.unitsSold,fulfillmentRate:q.fulfillmentRate??old.fulfillmentRate,topVideoViews:q.topVideoViews.length?q.topVideoViews:old.topVideoViews,videoViews:q.videoViews.length?q.videoViews:old.videoViews,periods:Object.fromEntries(['sales','cooperation','videos'].map(k=>[k,q.periods[k]||old.periods?.[k]||''])),method:job.method,readerVersion:157});}if(['等待页面主体','后台页加载','解析字段','滚动加载销量','滚动加载合作指标','滚动加载电商视频','滚动加载视频数据','读取完成'].includes(msg.stage))job.stage=msg.stage;qualificationLog(job,job.stage);}
   if(msg.type==='DETAIL_PROGRESS')return{ok:true};if(job.purpose==='qualification'&&!job.fallbackTried&&BDC_QUALIFICATION.dataCount(job.qualification)<3&&Date.now()<job.totalDeadline-1000){await fallbackWindow(id,job);return{ok:true,fallback:true};}await finishDetail(id,job,msg.ok!==false,job.purpose==='qualification'&&BDC_QUALIFICATION.dataCount(job.qualification)===3?'':msg.reason||'');return{ok:true};
  }
  const job=detailJobs.get(imId);if(job?.cname===cname)await finishDetail(imId,job,false,'详情获取失败');return{ok:true};
 })().then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
});

'use strict';
// Shared existing detail acquisition broker. Collection stays foreground/30s;
// qualification uses an owned background tab and an independent 15s total deadline.
const detailJobs=new Map();let lastQualificationFinished=0;
const normName=v=>String(v||'').trim();
function detailURL(value,cname){const u=new URL(value);if(u.origin!=='https://affiliate.tiktokshopglobalselling.com'||u.pathname!=='/affiliate/creator/detail'||normName(u.searchParams.get('cname'))!==cname)throw Error('详情网址与达人不匹配');return u.href;}
function qualificationLog(job,stage){if(job.lastLoggedStage===stage)return;job.lastLoggedStage=stage;console.log('[BD资质]',{方式:'后台标签页',阶段:stage,耗时Ms:Date.now()-job.started,成交件数:job.qualification?.unitsSold??null,预计发布率:job.qualification?.fulfillmentRate??null,最高播放:job.qualification?.videoViews?.length?Math.max(...job.qualification.videoViews):null});}
async function finishDetail(imId,job,ok,reason=''){
 if(job.finishing||detailJobs.get(imId)!==job)return;job.finishing=true;clearInterval(job.watchdog);
 try{
  if(job.purpose==='qualification'){job.qualification=BDC_QUALIFICATION.sanitize({...job.qualification,queriedAt:Date.now(),method:'background_tab',incomplete:!!reason});qualificationLog(job,reason?'结束（部分字段缺失或超时）':'读取完成');}
  // Qualification never activates a tab or focuses a window, including on errors.
  else await chrome.tabs.update(imId,{active:true});
  if(job.detailTabId){const tab=await chrome.tabs.get(job.detailTabId).catch(()=>null);if(tab){detailURL(tab.url,job.cname);await chrome.tabs.remove(job.detailTabId);}}
  if(job.purpose==='qualification'&&ok){const {bdCreatorQualifications={},bdCooperationSummaries={}}=await chrome.storage.local.get(['bdCreatorQualifications','bdCooperationSummaries']);const k=BDC_QUALIFICATION.key(job.shopId,job.cname);bdCreatorQualifications[k]=job.qualification;bdCooperationSummaries[k]={...(bdCooperationSummaries[k]||{}),qualification:BDC_QUALIFICATION.payload(job.qualification)};await chrome.storage.local.set({bdCreatorQualifications,bdCooperationSummaries});}
  await chrome.tabs.sendMessage(imId,{type:'DETAIL_DONE',cname:job.cname,jobId:job.id,ok,reason,purpose:job.purpose,qualification:job.qualification||null});
 }catch{await chrome.tabs.sendMessage(imId,{type:'DETAIL_DONE',cname:job.cname,jobId:job.id,ok:false,reason:'详情页清理失败，请手动检查',purpose:job.purpose}).catch(()=>{});}
 finally{detailJobs.delete(imId);if(job.purpose==='qualification')lastQualificationFinished=Date.now();}
}
function watchDetail(imId,job){job.watchdog=setInterval(()=>{
 if(Date.now()>=job.deadline){void finishDetail(imId,job,job.purpose==='qualification',job.purpose==='qualification'?'后台详情页15秒结束；卡在'+job.stage+'，缺失字段需人工判断':'详情获取失败：30秒超时');return;}
 if(job.purpose==='qualification'&&job.detailTabId&&!job.finishing&&Date.now()-(job.lastTick||0)>=1000){job.lastTick=Date.now();void chrome.tabs.sendMessage(job.detailTabId,{type:'BD_DETAIL_QUAL_TICK',jobId:job.id}).catch(()=>{});}
 },250);}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!sender.tab||!['EXPECT_DETAIL','OPEN_DETAIL','DETAIL_SAVED','DETAIL_TIMEOUT','DETAIL_CONTEXT','DETAIL_ACTIVATE','DETAIL_PROGRESS'].includes(msg?.type))return;
 (async()=>{
  const cname=normName(msg.cname),imId=sender.tab.id;
  if(['DETAIL_CONTEXT','DETAIL_ACTIVATE'].includes(msg.type)){const job=[...detailJobs.values()].find(x=>x.detailTabId===sender.tab.id&&!x.finishing);if(msg.type==='DETAIL_ACTIVATE'&&job&&job.purpose!=='qualification')await chrome.tabs.update(sender.tab.id,{active:true});return job?{ok:true,managed:true,purpose:job.purpose,shopId:job.shopId,shopRegion:job.shopRegion,started:job.started,deadline:job.deadline,jobId:job.id}:{ok:true,managed:false};}
  if(msg.type==='EXPECT_DETAIL'){
   const im=new URL(sender.tab.url);if(!im.searchParams.get('shop_region')||!im.searchParams.get('shop_id'))throw Error('无法确定当前店铺');
   if(msg.purpose==='qualification'){const session=await chrome.storage.session.get(['bdTaskOwners','bdTaskOwner']),owners=Object.values(session.bdTaskOwners||{});if(session.bdTaskOwner)owners.push(session.bdTaskOwner);if(owners.some(o=>Date.now()-(o.updatedAt||0)<30000))throw Error('批量任务运行中，延后查询');if([...detailJobs.values()].some(j=>j.purpose==='qualification'))throw Error('其他资质查询进行中，稍后再查');if(Date.now()-lastQualificationFinished<3000)throw Error('资质查询间隔不足3秒，稍后再查');}
   if(detailJobs.has(imId))throw Error('已有详情任务');const now=Date.now(),purpose=msg.purpose==='qualification'?'qualification':'collect';const job={id:crypto.randomUUID(),cname,shopId:im.searchParams.get('shop_id'),shopRegion:im.searchParams.get('shop_region'),purpose,started:now,deadline:now+(purpose==='qualification'?14500:30000),stage:'捕获详情网址/达人ID',detailTabId:null};detailJobs.set(imId,job);if(purpose==='qualification'){qualificationLog(job,job.stage);watchDetail(imId,job);}return{ok:true,jobId:job.id};
  }
  if(msg.type==='OPEN_DETAIL'){
   const job=detailJobs.get(imId);if(!job||job.cname!==cname||job.finishing)throw Error('无匹配的等待任务');if(job.detailTabId)throw Error('详情标签页已打开');const url=detailURL(msg.url,cname),d=new URL(url);if(d.searchParams.get('shop_region')!==job.shopRegion||d.searchParams.get('shop_id')!==job.shopId)throw Error('店铺不一致');const im=await chrome.tabs.get(imId);if(job.purpose==='qualification'){job.stage='后台页加载';qualificationLog(job,job.stage);}const tab=await chrome.tabs.create({url,active:job.purpose!=='qualification',index:im.index+1,windowId:im.windowId});job.detailTabId=tab.id;
   if(job.finishing||detailJobs.get(imId)!==job){await chrome.tabs.remove(tab.id).catch(()=>{});throw Error('详情任务已结束');}
   if(job.purpose!=='qualification'){job.started=Date.now();job.deadline=job.started+30000;watchDetail(imId,job);}return{ok:true,tabId:tab.id,jobId:job.id};
  }
  if(['DETAIL_PROGRESS','DETAIL_SAVED'].includes(msg.type)){
   const entry=[...detailJobs.entries()].find(([,j])=>j.detailTabId===sender.tab.id&&j.cname===cname&&!j.finishing);if(!entry)return{ok:true,ignored:true};const[id,job]=entry;detailURL(sender.tab.url,cname);if(new URL(sender.tab.url).searchParams.get('shop_id')!==job.shopId)throw Error('店铺不一致');
   if(job.purpose==='qualification'){if(msg.qualification)job.qualification=BDC_QUALIFICATION.sanitize({...msg.qualification,method:'background_tab'});if(['后台页加载','解析字段','滚动加载销量','滚动加载合作指标','滚动加载电商视频','读取完成'].includes(msg.stage))job.stage=msg.stage;qualificationLog(job,job.stage);}
   if(msg.type==='DETAIL_PROGRESS')return{ok:true};await finishDetail(id,job,msg.ok!==false,msg.reason||'');return{ok:true};
  }
  const job=detailJobs.get(imId);if(job?.cname===cname)await finishDetail(imId,job,false,'详情获取失败');return{ok:true};
 })().then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
});

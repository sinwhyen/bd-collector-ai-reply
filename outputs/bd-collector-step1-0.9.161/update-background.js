'use strict';
let bdUpdatePromise=null,bdClientPromise=null,bdReloading=false;
function ensureBDClientId() {
 if (!bdClientPromise) {
  bdClientPromise = (async () => {
   const data = await chrome.storage.local.get('bdClientId');
   if (data.bdClientId) return data.bdClientId;
   const id = crypto.randomUUID();
   await chrome.storage.local.set({bdClientId:id});
   return id;
  })().catch(error => {
   bdClientPromise = null;
   throw error;
  });
 }
 return bdClientPromise;
}
async function bdBatchBusy(){const {bdTaskOwners={}}=await chrome.storage.session.get('bdTaskOwners');return Object.values(bdTaskOwners).some(o=>Number.isFinite(o.updatedAt)&&Date.now()-o.updatedAt<=30000);}
async function bdUpdateFetch(base,token,path,init={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5000);
 try{return await fetch(base.replace(/\/+$/,'')+path,{...init,headers:{...(init.headers||{}),...(token?{'X-BD-Token':token}:{})},cache:'no-store',signal:ctrl.signal});}finally{clearTimeout(timer);}
}
async function bdClientHello(config){
 if(!config.monitorUrl)return;
 try{const clientId=await ensureBDClientId();await bdUpdateFetch(config.monitorUrl,config.monitorToken,'/api/client',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clientId,machine:config.machine||'电脑-'+clientId.slice(0,8),bd:config.bdName||'',version:chrome.runtime.getManifest().version})});}catch{}
}
async function checkBDUpdate(force=false){
 if(bdUpdatePromise)return bdUpdatePromise;
 bdUpdatePromise=(async()=>{
  const {config={},bdUpdateCache}=await chrome.storage.local.get(['config','bdUpdateCache']),base=String(config.monitorUrl||'').replace(/\/+$/,'');
  if(!base)return {ok:true,info:null,current:chrome.runtime.getManifest().version};
  let cache=bdUpdateCache&&bdUpdateCache.base===base?bdUpdateCache:null;
  if(force||!cache||Date.now()-cache.at>=30*60000){
   try{
    const response=await bdUpdateFetch(base,config.monitorToken,'/api/version');if(!response.ok)throw new Error('版本接口 '+response.status);
    const value=await response.json();if(!BDC_UPDATE.valid(value.version)||typeof value.notes!=='string'||typeof value.zip!=='string')throw new Error('版本信息格式无效');
    cache={base,at:Date.now(),info:{version:value.version,notes:value.notes,zip:value.zip,sha256:value.sha256||''}};
   }catch(error){cache={base,at:Date.now(),info:cache?.info||null,error:error.message};}
   await chrome.storage.local.set({bdUpdateCache:cache});await bdClientHello(config);
  }
  const info=cache?.info&&BDC_UPDATE.compare(cache.info.version,chrome.runtime.getManifest().version)>0?cache.info:null;
  return {ok:true,info,current:chrome.runtime.getManifest().version,error:cache?.error||''};
 })();try{return await bdUpdatePromise;}finally{bdUpdatePromise=null;}
}
async function pruneBDInviteHistory(){
 const {bdInviteShopIndex={}}=await chrome.storage.local.get('bdInviteShopIndex'),keys=Object.keys(bdInviteShopIndex).map(k=>k.replace('bdInviteSent','bdInviteSuccess'));
 if(!keys.length)return;const data=await chrome.storage.local.get(keys),patch={},cut=Date.now()-90*86400000;
 for(const key of keys){if(!data[key])continue;const out={};for(const [name,list]of Object.entries(data[key])){const kept=(Array.isArray(list)?list:[]).filter(r=>Date.parse(r.at)>=cut);if(kept.length)out[name]=kept;}patch[key]=out;}
 if(Object.keys(patch).length)await chrome.storage.local.set(patch);
}
async function setupBDUpdate(force=false){
 for(const [name,periodInMinutes]of [['bd-update-30m',30],['bd-history-retention',60]])if(!await chrome.alarms.get(name))await chrome.alarms.create(name,{periodInMinutes});
 await checkBDUpdate(force);
}
chrome.runtime.onInstalled.addListener(()=>{void setupBDUpdate(true).catch(console.warn);});
chrome.runtime.onStartup.addListener(()=>{void setupBDUpdate(true).catch(console.warn);});
chrome.alarms.onAlarm.addListener(alarm=>{
 if(alarm.name==='bd-update-30m')void checkBDUpdate(true).then(async result=>{for(const tab of await chrome.tabs.query({}))chrome.tabs.sendMessage(tab.id,{type:'BD_UPDATE_AVAILABLE',...result}).catch(()=>{});}).catch(console.warn);
 if(alarm.name==='bd-history-retention'){
  taskDataQueue=taskDataQueue.catch(()=>{}).then(pruneBDInviteHistory);taskDataQueue.catch(console.warn);
 }
});
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local'&&changes.config&&['monitorUrl','monitorToken'].some(k=>changes.config.oldValue?.[k]!==changes.config.newValue?.[k]))void checkBDUpdate(true).catch(console.warn);
});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type==='BD_UPDATE_STATUS'){checkBDUpdate(!!msg.force).then(async r=>reply({...r,busy:await bdBatchBusy()})).catch(e=>reply({ok:false,reason:e.message}));return true;}
 if(msg?.type==='BD_RELOAD_EXTENSION'){
  taskQueue=taskQueue.catch(()=>{}).then(async()=>{if(await bdBatchBusy())return reply({ok:false,reason:'仍有店铺的批量任务在运行，请全部结束后再重新加载'});await taskDataQueue.catch(()=>{});bdReloading=true;reply({ok:true});setTimeout(()=>{try{chrome.runtime.reload();}catch(error){bdReloading=false;console.warn('[BD升级]',error.message);}},100);});taskQueue.catch(e=>reply({ok:false,reason:e.message}));return true;
 }
});
void setupBDUpdate().catch(console.warn);

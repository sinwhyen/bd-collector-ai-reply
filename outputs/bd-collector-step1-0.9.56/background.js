importScripts('api-capture.js');
importScripts('capture-background.js');
importScripts('creator-qualification.js');
importScripts('context-planner.js','stage1-privacy.js','stage1-context.js');
importScripts('task-scope.js','update-utils.js','monitor-connection.js');
importScripts('update-background.js');
// 后台：为跨域的聊天图片生成缩略图（页面里直接画到 canvas 会被浏览器拦截）
function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

async function makeThumb(src, max) {
  const r = await fetch(src, { credentials: 'include' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const blob = await r.blob();
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, (max || 480) / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * s));
  const h = Math.max(1, Math.round(bmp.height * s));
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.75 });
  return 'data:image/jpeg;base64,' + toBase64(await out.arrayBuffer());
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'thumb') return;
  makeThumb(msg.src, msg.max)
    .then((thumb) => sendResponse({ thumb }))
    .catch((e) => sendResponse({ error: String(e) }));
  return true; // 异步返回
});

// Only close tabs created by this worker for the exact pending creator.
const detailJobs = new Map();
const normName = value => String(value || '').trim();
function detailURL(value, cname) {
  const url = new URL(value);
  if (url.origin !== 'https://affiliate.tiktokshopglobalselling.com' || url.pathname !== '/affiliate/creator/detail' || normName(url.searchParams.get('cname')) !== cname) throw new Error('详情网址与达人不匹配');
  return url.href;
}
async function finishDetail(imId, job, ok, reason = '') {
  if (job.finishing || detailJobs.get(imId) !== job) return;
  job.finishing = true;
  clearInterval(job.watchdog);
  try {
    if(job.purpose!=='qualification'||(job.detailTabId&&(await chrome.tabs.get(job.detailTabId).catch(()=>null))?.active)) await chrome.tabs.update(imId, { active: true });
    if (job.detailTabId) {
      let tab;
      try { tab = await chrome.tabs.get(job.detailTabId); } catch {}
      if (tab) { detailURL(tab.url, job.cname); await chrome.tabs.remove(job.detailTabId); }
    }
    console.log('[BD详情] 已切回IM并关闭详情', job.detailTabId, '| 用时', Date.now() - job.started);
    detailJobs.delete(imId);
    await chrome.tabs.sendMessage(imId, { type: 'DETAIL_DONE', cname: job.cname, ok, reason, purpose:job.purpose, qualification:job.qualification||null });
  } catch (error) {
    detailJobs.delete(imId);
    await chrome.tabs.sendMessage(imId, { type: 'DETAIL_DONE', cname: job.cname, ok: false, reason: '详情页关闭失败：' + error.message }).catch(() => {});
  }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab || !['EXPECT_DETAIL', 'OPEN_DETAIL', 'DETAIL_SAVED', 'DETAIL_TIMEOUT', 'DETAIL_CONTEXT', 'DETAIL_ACTIVATE','DETAIL_PROGRESS'].includes(msg?.type)) return;
  (async () => {
    const cname = normName(msg.cname), imId = sender.tab.id;
    console.log('[BD详情]', msg.type, cname);
    if (msg.type === 'DETAIL_ACTIVATE') {
      const job = [...detailJobs.values()].find(job => job.detailTabId === sender.tab.id && !job.finishing);
      if (job) await chrome.tabs.update(sender.tab.id, { active: true });
      return { ok: true, managed: !!job };
    }
    if (msg.type === 'DETAIL_CONTEXT') {
      const entry = [...detailJobs.values()].find(job => job.detailTabId === sender.tab.id);
      return entry ? { ok: true, managed: true, shopRegion: entry.shopRegion, shopId: entry.shopId, purpose:entry.purpose, started:entry.started } : { ok: true, managed: false };
    }
    if (msg.type === 'EXPECT_DETAIL') {
      const im = new URL(sender.tab.url);
      if (!im.searchParams.get('shop_region') || !im.searchParams.get('shop_id')) throw new Error('无法确定当前店铺');
      if (detailJobs.has(imId)) throw new Error('已有详情任务');
      detailJobs.set(imId, { cname, detailTabId: null, started: Date.now(), shopRegion: im.searchParams.get('shop_region'), shopId: im.searchParams.get('shop_id'), purpose:msg.purpose==='qualification'?'qualification':'collect' }); return { ok: true };
    }
    if (msg.type === 'OPEN_DETAIL') {
      const job = detailJobs.get(imId);
      if(job?.purpose==='qualification'){const session=await chrome.storage.session.get(['bdTaskOwners','bdTaskOwner']);const owners=Object.values(session.bdTaskOwners||{});if(session.bdTaskOwner)owners.push(session.bdTaskOwner);if(owners.some(o=>Date.now()-(o.updatedAt||o.heartbeatAt||o.at||0)<30000))throw Error('批量任务运行中，延后查询');}
      if (!job || job.cname !== cname) throw new Error('无匹配的等待任务');
      if (job.detailTabId) throw new Error('本次详情标签页已打开');
      const url = detailURL(msg.url, cname);
      const detail = new URL(url);
      if (detail.searchParams.get('shop_region') !== job.shopRegion || detail.searchParams.get('shop_id') !== job.shopId) throw new Error('店铺不一致');
      const imTab = await chrome.tabs.get(imId);
      const tab = await chrome.tabs.create({ url, active: true, index: imTab.index + 1, windowId: imTab.windowId });
      job.detailTabId = tab.id;
      job.started = Date.now();
      job.watchdog = setInterval(() => {
        if (Date.now() - job.started >= 30000) void finishDetail(imId, job, false, '详情获取失败：30秒超时');
      }, 250);
      console.log('[BD详情] 打开的tabId', tab.id, '| URL', url, '| 用时', Date.now() - job.started);
      return { ok: true, tabId: tab.id };
    }
    if (msg.type === 'DETAIL_SAVED'||msg.type==='DETAIL_PROGRESS') {
      const entry = [...detailJobs.entries()].find(([id, job]) => job.cname === cname && job.detailTabId === sender.tab.id);
      if (!entry) return { ok: true, ignored: true };
      detailURL(sender.tab.url, cname);
      const [id, job] = entry;
      if(job.purpose==='qualification'&&msg.qualification){job.qualification=BDC_QUALIFICATION.sanitize({...msg.qualification,queriedAt:Date.now()});}
      if(msg.type==='DETAIL_PROGRESS')return {ok:true};
      if(job.purpose==='qualification'&&job.qualification&&msg.ok!==false){const {bdCreatorQualifications={},bdCooperationSummaries={}}=await chrome.storage.local.get(['bdCreatorQualifications','bdCooperationSummaries']);const k=BDC_QUALIFICATION.key(job.shopId,cname);bdCreatorQualifications[k]=job.qualification;bdCooperationSummaries[k]={...(bdCooperationSummaries[k]||{}),qualification:BDC_QUALIFICATION.payload(job.qualification)};await chrome.storage.local.set({bdCreatorQualifications,bdCooperationSummaries});}
      await finishDetail(id, job, msg.ok !== false, msg.reason || '');
      return { ok: true };
    }
    const job = detailJobs.get(imId);
    if (job?.cname === cname) {
      await finishDetail(imId, job, false, '详情获取失败');
    }
    return { ok: true };
  })().then(reply).catch(error => reply({ ok: false, reason: error.message }));
  return true;
});

// ---------------- 批量任务上报到局域网监控 ----------------
// TikTok 后台是 https 页面，页面里直接请求局域网的 http 地址会被浏览器拦截，所以统一由这里发。
// 失败只回报原因，不重试、不排队；下一次上报会带上最新的完整状态。
const MONITOR_TIMEOUT = 5000;
const monitorBase = (url) => String(url || '').trim().replace(/\/+$/, '');
async function monitorFetch(url, token, path, init = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), MONITOR_TIMEOUT);
  try {
    const headers = { ...(init.headers || {}) };
    if (token) headers['X-BD-Token'] = token;
    return await fetch(monitorBase(url) + path, { ...init, headers, signal: ctrl.signal, cache: 'no-store' });
  } catch (error) {
    throw new Error(error.name === 'AbortError' ? '连接超时（5 秒）' : '连不上：' + error.message);
  } finally { clearTimeout(timer); }
}
async function monitorReport(report) {
  const config = (await chrome.storage.local.get('config')).config || {};
  if (!monitorBase(config.monitorUrl)) return { ok: false, skipped: true };
  const r = await monitorFetch(config.monitorUrl, config.monitorToken, '/api/report', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({...report,version:chrome.runtime.getManifest().version,clientId:await ensureBDClientId()}),
  });
  if (r.status === 401) throw new Error('监控口令不对');
  if (!r.ok) throw new Error('监控返回 ' + r.status);
  return { ok: true };
}
// 「测试连接」：先读 /api/status；再发一条空上报检查口令（空上报服务器不会保存：口令对返回 400，口令错返回 401）
async function monitorTest(url, token) {
  const result=await BDC_MONITOR_CONNECTION.test(url,token,{fetcher:fetch});
  console.log('[BD监控]',{code:result.code||'OK',endpoint:result.endpoint||'',httpStatus:result.httpStatus||null,monitor:result.ok?'healthy':'failed',gateway:'not_probed',modelAuth:'not_probed'});
  return result;
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'monitor' && msg?.type !== 'monitorTest') return;
  (msg.type === 'monitor' ? monitorReport(msg.report) : monitorTest(msg.url, msg.token))
    .then(reply)
    .catch((error) => reply({ ok: false, reason: error.message }));
  return true;
});

// Shop + task-type lease keys, with a cross-type conflict check within each shop.
let taskQueue=Promise.resolve();
const TASK_OWNERS_KEY='bdTaskOwners';
chrome.commands.onCommand.addListener(async command=>{if(command!=='toggle-panel')return;const {config={}}=await chrome.storage.local.get('config');config.panelHidden=!config.panelHidden;await chrome.storage.local.set({config});});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_TASK_ACQUIRE','BD_TASK_RELEASE','BD_TASK_HEARTBEAT','BD_TASK_STATUS','BD_TASK_RESET'].includes(msg?.type)||!sender.tab)return;
 taskQueue=taskQueue.catch(()=>{}).then(async()=>{
  const now=Date.now(),stored=await chrome.storage.session.get([TASK_OWNERS_KEY,'bdTaskOwner']);
  const owners=stored[TASK_OWNERS_KEY]||{},initiallyBusy=Object.keys(owners).length>0;let dirty=false;
  // Old global locks have no shop identity. They must never block every new shop.
  if(stored.bdTaskOwner){await chrome.storage.session.remove('bdTaskOwner');console.log('[BD批量] 已移除旧版全局锁');}
  const sameDocument=o=>o?.tabId===sender.tab.id&&o.documentId===sender.documentId;
  const ownToken=o=>sameDocument(o)&&o.token===msg.token;
  for(const [key,o]of Object.entries(owners)){
   let expired=!o?.shop||!Number.isFinite(o.updatedAt)||now-o.updatedAt>30000||o.updatedAt>now+30000;
   try{await chrome.tabs.get(o.tabId);}catch{expired=true;}
   if(o?.tabId===sender.tab.id&&o.documentId!==sender.documentId)expired=true;
   if(expired){delete owners[key];dirty=true;console.log('[BD批量] 清理过期店铺锁',key,o?.tabId);}
  }
  const flush=async()=>{if(dirty){await chrome.storage.session.set({[TASK_OWNERS_KEY]:owners});const busy=Object.keys(owners).length>0;if(busy!==initiallyBusy)await Promise.allSettled((await chrome.tabs.query({})).map(tab=>chrome.tabs.sendMessage(tab.id,{type:'BD_BATCH_BUSY',busy})));}};
  const shop=BDC_TASK_SCOPE.fromUrl(sender.url||sender.tab.url||'',msg.shop||{});
  const owner=shop?Object.values(owners).find(o=>BDC_TASK_SCOPE.same(o.shop,shop))||null:null;
  if(msg.type==='BD_TASK_RELEASE'){
   for(const [key,o]of Object.entries(owners))if(ownToken(o)||(msg.releaseOwn&&sameDocument(o))){delete owners[key];dirty=true;}
   await flush();return {ok:true};
  }
  if(msg.type==='BD_TASK_HEARTBEAT'){
   const entry=Object.entries(owners).find(([,o])=>ownToken(o));
   if(!entry){await flush();return {ok:false,reason:'本店任务锁已失效或已重置'};}
   if(!shop||!BDC_TASK_SCOPE.same(entry[1].shop,shop)){delete owners[entry[0]];dirty=true;await flush();return {ok:false,reason:'店铺已切换，任务已停止'};}
   entry[1].updatedAt=now;dirty=true;await flush();return {ok:true,owner:entry[1]};
  }
  if(!shop){await flush();return {ok:false,reason:'无法识别当前店铺，请确认后台店铺名或 shop_id 后刷新'};}
  if(msg.type==='BD_TASK_RESET'){
   for(const [key,o]of Object.entries(owners))if(BDC_TASK_SCOPE.same(o.shop,shop)){delete owners[key];dirty=true;}
   await flush();
   const tabs=await chrome.tabs.query({});
   await Promise.allSettled(tabs.map(t=>chrome.tabs.sendMessage(t.id,{type:'BD_TASK_RESET_NOTICE',shop})));
   console.log('[BD批量] 已重置本店批量状态',shop.key);return {ok:true,owner:null,shop};
  }
  if(msg.type==='BD_TASK_STATUS'){await flush();return {ok:true,owner,shop,heldBySelf:sameDocument(owner),anyRunning:Object.keys(owners).length>0};}
  const taskType=msg.taskType||(/采集/.test(msg.kind||'')?'collect':/邀请|发送/.test(msg.kind||'')?'invite':'');
  if(bdReloading){await flush();return {ok:false,reason:'插件即将重新加载，请稍后刷新页面'};}
  if(!['collect','invite'].includes(taskType)){await flush();return {ok:false,reason:'未知批量任务类型'};}
  if(owner){await flush();return {ok:false,owner,reason:'这个店铺已经有批量任务在运行（'+(owner.tabTitle||'标签页 '+owner.tabId)+'，标签页 '+owner.tabId+'）'};}
  for(const [imId,job]of [...detailJobs.entries()])if(job.purpose==='qualification')await finishDetail(imId,job,false,'批量任务开始，已取消资质查询');
  const tab=await chrome.tabs.get(sender.tab.id),key=JSON.stringify([shop.key,taskType]);
  const added={shop,shopKey:shop.key,taskType,tabId:sender.tab.id,documentId:sender.documentId,tabTitle:tab.title||sender.tab.title||'',windowId:tab.windowId,
   token:crypto.randomUUID(),kind:taskType==='collect'?'批量采集':'批量邀请',createdAt:now,updatedAt:now};
  owners[key]=added;dirty=true;await flush();return {ok:true,owner:added,token:added.token,shop,anyRunning:true};
 });taskQueue.then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{taskQueue=taskQueue.catch(()=>{}).then(async()=>{
 const stored=await chrome.storage.session.get(TASK_OWNERS_KEY),owners=stored[TASK_OWNERS_KEY]||{};let dirty=false;
 for(const [key,o]of Object.entries(owners))if(o.tabId===id){delete owners[key];dirty=true;}
 if(dirty)await chrome.storage.session.set({[TASK_OWNERS_KEY]:owners});
});});

// Parallel shops must not overwrite shared arrays or lose daily-limit reservations.
let taskDataQueue=Promise.resolve();
const inviteDay=at=>{const d=new Date(at);return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;};
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_INVITE_READ','BD_INVITE_WRITE','BD_INVITE_DAILY','BD_INVITE_HISTORY','BD_INVITE_SUCCESS','BD_RECORD_UPSERT','BD_CREATOR_UPSERT'].includes(msg?.type)||!sender.tab)return;
 taskDataQueue=taskDataQueue.catch(()=>{}).then(async()=>{
  if(msg.type==='BD_CREATOR_UPSERT'){
   if(!msg.key||!msg.value)throw new Error('达人详情缺少名称');
   const {creators={}}=await chrome.storage.local.get('creators');
   if(!creators[msg.key]||(Date.parse(msg.value.updatedAt)||0)>=(Date.parse(creators[msg.key].updatedAt)||0))creators[msg.key]=msg.value;
   await chrome.storage.local.set({creators});return {ok:true};
  }
  if(msg.type==='BD_RECORD_UPSERT'){
   const {records=[]}=await chrome.storage.local.get('records');
   for(const rec of msg.records||[]){
    if(!rec?.id)throw new Error('记录缺少 ID');
    const i=records.findIndex(r=>r.id===rec.id);
    if(i<0)records.push(rec);else if((Date.parse(rec.updatedAt)||0)>=(Date.parse(records[i].updatedAt)||0))records[i]=rec;
   }
   await chrome.storage.local.set({records});return {ok:true};
  }
  const indexKey='bdInviteShopIndex',base='bdInviteSent';
  const index=(await chrome.storage.local.get(indexKey))[indexKey]||{};
  const stores=await chrome.storage.local.get([base,...Object.keys(index)]),legacy=stores[base]||{};
  const countToday=()=>[legacy,...Object.keys(index).map(k=>stores[k]||{})].reduce((count,all)=>count+Object.values(all).reduce((n,camp)=>n+Object.values(camp).filter(r=>inviteDay(r.at)===inviteDay(Date.now())).length,0),0);
  if(msg.type==='BD_INVITE_DAILY')return {ok:true,count:countToday()};
  const shop=BDC_TASK_SCOPE.identity(msg.shop)||BDC_TASK_SCOPE.fromUrl(sender.url||sender.tab.url||'');
  if(!shop)throw new Error('无法识别当前店铺');
  const key=Object.keys(index).find(k=>BDC_TASK_SCOPE.same(index[k],shop))||base+':'+shop.key,current=stores[key]||{};
  if(['BD_INVITE_HISTORY','BD_INVITE_SUCCESS'].includes(msg.type)){
   const historyKey=key.replace('bdInviteSent','bdInviteSuccess'),history=(await chrome.storage.local.get(historyKey))[historyKey]||{},cut=Date.now()-90*86400000;
   for(const [name,list]of Object.entries(history)){history[name]=(Array.isArray(list)?list:[]).filter(r=>Date.parse(r.at)>=cut);if(!history[name].length)delete history[name];}
   const name=String(msg.name||'').toLowerCase();if(!name)throw new Error('达人名为空');
   if(msg.type==='BD_INVITE_SUCCESS'){
    const record=msg.record;if(!record?.eventId||!record?.steps?.length||!Number.isFinite(Date.parse(record.at)))throw new Error('成功发送记录不完整');
    const list=history[name]||=[];if(!list.some(r=>r.eventId===record.eventId))list.push({...record,name,shop});list.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
    const known=index[key]||{};index[key]={...known,...shop,shopId:shop.shopId||known.shopId||'',shopName:shop.shopName||known.shopName||'',region:shop.region||known.region||''};
    await chrome.storage.local.set({[indexKey]:index,[historyKey]:history});
   }
   return {ok:true,record:history[name]?.at(-1)||null};
  }
  if(msg.type==='BD_INVITE_READ'){
   const all={};for(const c of new Set([...Object.keys(legacy),...Object.keys(current)]))all[c]={...(legacy[c]||{}),...(current[c]||{})};
   return {ok:true,all};
  }
  const campaign=String(msg.campaign||''),name=String(msg.name||'');if(!campaign||!name)throw new Error('活动或达人名为空');
  const camp=current[campaign]=current[campaign]||{},prior=camp[name],rec=msg.record;
  if(rec){
   if(rec.status==='sending'&&(!prior||inviteDay(prior.at)!==inviteDay(Date.now()))&&countToday()>=Math.max(1,Number(msg.dailyLimit)||30))throw new Error('已达到每日发送上限（所有店铺合计）');
   camp[name]={...rec,shopScope:shop};
  }else delete camp[name];
  const known=index[key]||{};index[key]={...known,...shop,shopId:shop.shopId||known.shopId||'',shopName:shop.shopName||known.shopName||'',region:shop.region||known.region||''};
  await chrome.storage.local.set({[key]:current,[indexKey]:index});return {ok:true};
 });taskDataQueue.then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{if(msg?.type!=='BD_OPEN_EXPORT'||!sender.tab)return;chrome.tabs.create({url:chrome.runtime.getURL('popup.html?export=incremental'),active:true}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;});

chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true}).catch(console.warn);

chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='BD_INVITE_PUBLISH'||!sender.tab)return;
 chrome.storage.local.set({['bdInviteConsole:'+sender.tab.id]:msg.state}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{void chrome.storage.local.remove('bdInviteConsole:'+id);});

importScripts('invite-watchdog.js');

chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type==='BD_OPEN_SIDE'&&sender.tab){chrome.sidePanel.open({windowId:sender.tab.windowId}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;}
 if(msg?.type!=='BD_COLLECT_PUBLISH'||!sender.tab)return;
 chrome.storage.local.set({['bdCollectConsole:'+sender.tab.id]:msg.state}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{void chrome.storage.local.remove('bdCollectConsole:'+id);});

importScripts('ai-privacy.js','ai-background.js');

// This machine's known retired endpoints only; never rewrite an unrelated remote monitor.
(async()=>{try{const {config={}}=await chrome.storage.local.get('config');const old=String(config.monitorUrl||'').replace(/\/+$/,'');if(!['http://127.0.0.1:8787','http://localhost:8787','http://192.168.0.165:8787','http://192.168.0.165:8788'].includes(old))return;const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),2500);let healthy;try{healthy=await(await fetch('http://127.0.0.1:8788/api/health',{signal:ctrl.signal})).json();}finally{clearTimeout(timer);}if(healthy.version!=='0.9.55'||healthy.monitorHealth!=='healthy')return;await chrome.storage.local.set({bdMonitorMigration0955:{oldMonitorUrl:old,newMonitorUrl:'http://127.0.0.1:8788',at:new Date().toISOString()},config:{...config,monitorUrl:'http://127.0.0.1:8788'}});console.log('[BD监控] 已备份并迁移本机旧监控地址到127.0.0.1:8788');}catch{}})();

(async()=>{const {config={}}=await chrome.storage.local.get('config');const defaults={creatorQualification:{...BDC_QUALIFICATION.DEFAULTS},aiStage:1,autoSendEnabled:false,autoSendScenes:[],killSwitch:false};let changed=false;for(const[k,v]of Object.entries(defaults))if(config[k]===undefined){config[k]=v;changed=true;}if(changed)await chrome.storage.local.set({config});})();

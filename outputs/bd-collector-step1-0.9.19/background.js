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
    await chrome.tabs.update(imId, { active: true });
    if (job.detailTabId) {
      let tab;
      try { tab = await chrome.tabs.get(job.detailTabId); } catch {}
      if (tab) { detailURL(tab.url, job.cname); await chrome.tabs.remove(job.detailTabId); }
    }
    console.log('[BD详情] 已切回IM并关闭详情', job.detailTabId, '| 用时', Date.now() - job.started);
    detailJobs.delete(imId);
    await chrome.tabs.sendMessage(imId, { type: 'DETAIL_DONE', cname: job.cname, ok, reason });
  } catch (error) {
    detailJobs.delete(imId);
    await chrome.tabs.sendMessage(imId, { type: 'DETAIL_DONE', cname: job.cname, ok: false, reason: '详情页关闭失败：' + error.message }).catch(() => {});
  }
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab || !['EXPECT_DETAIL', 'OPEN_DETAIL', 'DETAIL_SAVED', 'DETAIL_TIMEOUT', 'DETAIL_CONTEXT', 'DETAIL_ACTIVATE'].includes(msg?.type)) return;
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
      return entry ? { ok: true, managed: true, shopRegion: entry.shopRegion, shopId: entry.shopId } : { ok: true, managed: false };
    }
    if (msg.type === 'EXPECT_DETAIL') {
      const im = new URL(sender.tab.url);
      if (!im.searchParams.get('shop_region') || !im.searchParams.get('shop_id')) throw new Error('无法确定当前店铺');
      if (detailJobs.has(imId)) throw new Error('已有详情任务');
      detailJobs.set(imId, { cname, detailTabId: null, started: Date.now(), shopRegion: im.searchParams.get('shop_region'), shopId: im.searchParams.get('shop_id') }); return { ok: true };
    }
    if (msg.type === 'OPEN_DETAIL') {
      const job = detailJobs.get(imId);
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
    if (msg.type === 'DETAIL_SAVED') {
      const entry = [...detailJobs.entries()].find(([id, job]) => job.cname === cname && job.detailTabId === sender.tab.id);
      if (!entry) return { ok: true, ignored: true };
      detailURL(sender.tab.url, cname);
      const [id, job] = entry;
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
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(report),
  });
  if (r.status === 401) throw new Error('监控口令不对');
  if (!r.ok) throw new Error('监控返回 ' + r.status);
  return { ok: true };
}
// 「测试连接」：先读 /api/status；再发一条空上报检查口令（空上报服务器不会保存：口令对返回 400，口令错返回 401）
async function monitorTest(url, token) {
  if (!monitorBase(url)) throw new Error('请先填写监控地址');
  if (!/^https?:\/\//i.test(monitorBase(url))) throw new Error('地址要以 http:// 开头，例如 http://192.168.1.20:8787');
  const r = await monitorFetch(url, token, '/api/status');
  if (!r.ok) throw new Error('监控返回 ' + r.status);
  const data = await r.json().catch(() => null);
  if (!data || !Array.isArray(data.tasks)) throw new Error('这个地址不是 BD 监控服务器');
  const p = await monitorFetch(url, token, '/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  if (p.status === 401) throw new Error(token ? '监控口令不对' : '监控设置了口令，请填写监控口令');
  return { ok: true, tasks: data.tasks.length };
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'monitor' && msg?.type !== 'monitorTest') return;
  (msg.type === 'monitor' ? monitorReport(msg.report) : monitorTest(msg.url, msg.token))
    .then(reply)
    .catch((error) => reply({ ok: false, reason: error.message }));
  return true;
});

// Task lease: serialized, token scoped, 10s heartbeat / 30s expiration.
let taskQueue=Promise.resolve();
chrome.commands.onCommand.addListener(async command=>{if(command!=='toggle-panel')return;const {config={}}=await chrome.storage.local.get('config');config.panelHidden=!config.panelHidden;await chrome.storage.local.set({config});});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_TASK_ACQUIRE','BD_TASK_RELEASE','BD_TASK_HEARTBEAT','BD_TASK_STATUS','BD_TASK_RESET'].includes(msg?.type)||!sender.tab)return;
 taskQueue=taskQueue.catch(()=>{}).then(async()=>{
  const key='bdTaskOwner',now=Date.now();let owner=(await chrome.storage.session.get(key))[key];
  const sameDocument=o=>o?.tabId===sender.tab.id&&o.documentId===sender.documentId;
  const owned=o=>sameDocument(o)&&o.token===msg.token;
  if(owner){
   let expired=!Number.isFinite(owner.updatedAt)||now-owner.updatedAt>30000||owner.updatedAt>now+30000;
   try{await chrome.tabs.get(owner.tabId);}catch{expired=true;}
   if(owner.tabId===sender.tab.id&&owner.documentId!==sender.documentId)expired=true;
   if(expired){await chrome.storage.session.remove(key);console.log('[BD批量] 清理过期锁',owner.tabId,owner.updatedAt);owner=null;}
  }
  if(msg.type==='BD_TASK_RESET'){
   await chrome.storage.session.remove(key);
   const tabs=await chrome.tabs.query({});
   await Promise.allSettled(tabs.map(t=>chrome.tabs.sendMessage(t.id,{type:'BD_TASK_RESET_NOTICE'})));
   console.log('[BD批量] 重置全部批量状态');return {ok:true,owner:null};
  }
  if(msg.type==='BD_TASK_STATUS')return {ok:true,owner,heldBySelf:sameDocument(owner)};
  if(msg.type==='BD_TASK_RELEASE'){if(owned(owner)||(msg.releaseOwn&&sameDocument(owner)))await chrome.storage.session.remove(key);return {ok:true};}
  if(msg.type==='BD_TASK_HEARTBEAT'){
   if(!owned(owner))return {ok:false,reason:'任务锁已失效或已重置',owner};
   owner.updatedAt=now;await chrome.storage.session.set({[key]:owner});return {ok:true,owner};
  }
  if(owner)return {ok:false,reason:sameDocument(owner)?'当前标签页已有任务锁':'另一个标签页正在'+(owner.kind||'批量任务')+'（锁创建于 '+new Date(owner.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false})+'）',owner};
  owner={tabId:sender.tab.id,documentId:sender.documentId,token:crypto.randomUUID(),kind:msg.kind||'批量任务',createdAt:now,updatedAt:now};
  await chrome.storage.session.set({[key]:owner});return {ok:true,owner,token:owner.token};
 });taskQueue.then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{taskQueue=taskQueue.catch(()=>{}).then(async()=>{const {bdTaskOwner}=await chrome.storage.session.get('bdTaskOwner');if(bdTaskOwner?.tabId===id)await chrome.storage.session.remove('bdTaskOwner');});});

chrome.runtime.onMessage.addListener((msg,sender,reply)=>{if(msg?.type!=='BD_OPEN_EXPORT'||!sender.tab)return;chrome.tabs.create({url:chrome.runtime.getURL('popup.html?export=incremental'),active:true}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;});

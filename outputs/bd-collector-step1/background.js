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

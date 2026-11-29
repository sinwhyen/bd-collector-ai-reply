const $ = (s) => document.querySelector(s);
const get = (k) => new Promise((r) => chrome.storage.local.get(k, (v) => r(v[k])));
const set = (k, v) => new Promise((r) => chrome.storage.local.set({ [k]: v }, r));
const SENDER = { bd: '我', creator: '达人', system: '系统', unknown: '未识别' };

const { SAMPLE_TYPES, OUTCOMES } = globalThis.BDC_STATUS_CONFIG;
// 旧版状态名 → 新状态名（映射不到的保留原值）；旧记录没有合作类型的当作「买样返款」
const LEGACY_OUTCOME = { '选品到购物车': '购物车选品', '五星好评': '已好评', '已注册': '本月已注册', '沟通买样返款': '破冰' };
const typeOf = (r) => (SAMPLE_TYPES.includes(r.sampleType) ? r.sampleType : '买样返款');
const outcomeOf = (r) => LEGACY_OUTCOME[r.outcome] || r.outcome || '';
const REGIONS = { th: '泰国', vn: '越南', id: '印尼', my: '马来西亚', ph: '菲律宾', sg: '新加坡' };

// ---------- 增量导出：记住导出过什么，下次只导出新内容 ----------
// exportMarks = { records: { 记录id: { msgs: [消息指纹], state: 状态指纹 } }, creators: { 达人: 详情指纹 }, lastAt }
function hash(str) { // cyrb53，53 位指纹
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const recId = (r) => r.id || `${r.bdName}|${nameKey(r.creatorName)}`;
const msgHash = (m) => hash([m.sender, m.time || '', String(m.text || '').trim(), (m.images || []).map((x) => x.src).join(',')].join('\u0001'));
const stateHash = (r) => hash(JSON.stringify([typeOf(r), outcomeOf(r), r.note || '', r.profile || null, r.shopName || '', r.followers || '']));
const creatorHash = (d) => hash(JSON.stringify(d));
async function getMarks() {
  const m = (await get('exportMarks')) || {};
  return { records: m.records || {}, creators: m.creators || {}, replies: m.replies || {}, lastAt: m.lastAt || '' };
}
// 推荐回复记录：指纹 = at + convKey；导出过的不再导出。
// 还在等结果的（只展示 / 已选还没发）先不导出，等有结果或满 1 天再导，免得导出后结果变了却不会再导
const replyFp = (e) => e.at + '|' + e.convKey;
const replyReady = (e) => !['shown', 'picked'].includes(e.result) || Date.now() - (Date.parse(e.at) || 0) > 24 * 3600 * 1000;
const pendingReplies = (log, marks, all) => log.filter((e) => (all || !marks.replies[replyFp(e)]) && replyReady(e));
// 找出没导出过的内容；all=true 时全部算新的
function pendingOf(records, creators, marks, all) {
  const recs = [], cre = {};
  let newMsgs = 0;
  for (const r of records) {
    const mk = all ? null : marks.records[recId(r)];
    // 按次数比对：同一句话发过两次，第二次也算新消息
    const done = new Map();
    for (const h of mk ? mk.msgs : []) done.set(h, (done.get(h) || 0) + 1);
    const fresh = [];
    r.messages.forEach((m, i) => {
      const h = msgHash(m), n = done.get(h) || 0;
      if (n) done.set(h, n - 1); else fresh.push(i);
    });
    const stateChanged = !mk || mk.state !== stateHash(r);
    if (!fresh.length && !stateChanged) continue;
    newMsgs += fresh.length;
    recs.push({ r, fresh: new Set(fresh), part: all ? '全部' : !mk ? '新对话' : fresh.length ? `新增 ${fresh.length} 条消息` : '仅状态/备注更新' });
  }
  for (const [k, d] of Object.entries(creators)) {
    if (all || marks.creators[k] !== creatorHash(d)) cre[k] = d;
  }
  return { recs, creators: cre, newMsgs };
}
function markAll(records, creators, marks, replies = []) {
  for (const e of replies) marks.replies[replyFp(e)] = 1;
  for (const r of records) marks.records[recId(r)] = { msgs: r.messages.map(msgHash), state: stateHash(r) };
  for (const [k, d] of Object.entries(creators)) marks.creators[k] = creatorHash(d);
  marks.lastAt = new Date().toISOString();
  return marks;
}

let noteTimer = null;
function note(t, ms = 2500) {
  $('#msg').textContent = t;
  clearTimeout(noteTimer);
  if(ms>0)noteTimer = setTimeout(() => ($('#msg').textContent = ''), ms);
}

const prof = (r) => r.profile || { name: r.creatorName, handle: '', tags: [], location: '', stats: {} };
function stat(r, re) {
  const s = prof(r).stats || {};
  const k = Object.keys(s).find((x) => re.test(x));
  return k ? s[k] : '';
}
const FOLLOW = /粉丝|follower/i, VIDEO = /视频|video/i, LIVE = /直播|live/i;
const nameKey = (s) => String(s || '').trim().replace(/^@/, '').toLowerCase();
const met = (sec, re) => {
  if (!sec || !sec.metrics) return '';
  const k = Object.keys(sec.metrics).find((x) => re.test(x));
  return k ? sec.metrics[k] : '';
};
// 「2 万」「1.3万」「9673」「1.2K」→ 数字
function num(v) {
  const m = String(v || '').replace(/,/g, '').match(/([\d.]+)\s*(万|千|亿|[KkMmBb])?/);
  if (!m) return NaN;
  const mul = { '万': 1e4, '千': 1e3, '亿': 1e8, k: 1e3, m: 1e6, b: 1e9 }[(m[2] || '').toLowerCase()] || 1;
  return parseFloat(m[1]) * mul;
}
function avgViews(d) {
  const v = (d.ecomVideos || []).map((x) => num(x.views)).filter((n) => !isNaN(n));
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : '';
}
const DETAIL_HEAD = ['昵称', '等级', '评价', '评价数', '类目（详情页）', '粉丝数（详情页）', '销量周期', 'GMV', '成交件数', '千次曝光成交金额', '客单价',
  '预计发布率', '平均佣金率', '商品', '品牌合作', '电商视频1 播放', '电商视频2 播放', '电商视频3 播放', '电商视频平均播放'];
function detailCols(d) {
  if (!d) return new Array(DETAIL_HEAD.length).fill('');
  const ev = d.ecomVideos || [];
  return [d.nickname, d.level, d.rating, d.reviews, d.category, d.followers, (d.sales && d.sales.period) || '',
    met(d.sales, /^(GMV|revenue|销售额)$/i), met(d.sales, /成交件数|units sold/i), met(d.sales, /千次曝光|^GPM$/i), met(d.sales, /客单价|avg\.? order value|AOV/i),
    met(d.cooperation, /发布率|post rate|fulfil?lment rate/i), met(d.cooperation, /佣金率|commission/i), met(d.cooperation, /^(商品|products?)$/i), met(d.cooperation, /品牌合作|brand/i),
    (ev[0] || {}).views || '', (ev[1] || {}).views || '', (ev[2] || {}).views || '', avgViews(d)];
}

async function renderStats() {
  const recs = (await get('records')) || [];
  const by = {};
  SAMPLE_TYPES.forEach((t) => (by[t] = {}));
  let msgs = 0, imgs = 0;
  recs.forEach((r) => {
    const b = by[typeOf(r)], o = outcomeOf(r);
    b[o] = (b[o] || 0) + 1;
    msgs += r.messages.length;
    r.messages.forEach((m) => (imgs += (m.images || []).filter((i) => i.thumb).length));
  });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lines = SAMPLE_TYPES.map((t) => {
    const b = by[t];
    const other = Object.keys(b).filter((k) => !OUTCOMES[t].includes(k)).reduce((n, k) => n + b[k], 0);
    const parts = OUTCOMES[t].filter((o) => b[o]).map((o) => `${o} ${b[o]}`).concat(other ? [`其他状态 ${other}`] : []).join('｜') || '无';
    return `<div class="tline"><span class="ttl">${t}</span>${esc(parts)}</div>`;
  }).join('');
  const creators = (await get('creators')) || {};
  const nDetail = Object.keys(creators).length;
  const marks = await getMarks();
  const pend = pendingOf(recs, creators, marks, false);
  const nCre = Object.keys(pend.creators).length;
  const t = marks.lastAt ? marks.lastAt.replace('T', ' ').slice(0, 16) : '';
  const nRep = pendingReplies((await get('replyLog')) || [], marks, false).length;
  const pendLine = (pend.recs.length || nCre || nRep)
    ? `<div class="tline pend">待导出：${pend.recs.length} 段对话（${pend.newMsgs} 条新消息）、${nCre} 个达人详情${nRep ? `、${nRep} 条推荐回复记录` : ''}</div>`
    : `<div class="tline done">已全部导出${t ? `（上次 ${esc(t)}）` : ''}，没有新内容</div>`;
  const log = (await get('replyLog')) || [];
  // 按话术库分开统计，只显示有记录的店
  const replyLine = ['TH', 'PH', 'MY'].map((lib) => {
    const L = log.filter((e) => replyLib(e) === lib);
    if (!L.length) return '';
    const cnt = (re) => L.filter((e) => re.test(e.result)).length;
    return `<div class="tline">推荐回复（${(globalThis.BDC_REPLY?.SHOPS?.[lib]?.label || lib)}）：展示 ${L.length} 次，采纳 ${cnt(/^(picked|sent_same|sent_edited|not_sent)$/)} 次（原样发送 ${cnt(/^sent_same$/)}，修改后发送 ${cnt(/^sent_edited$/)}）</div>`;
  }).join('') || '<div class="tline">推荐回复：还没有记录</div>';
  $('#stats').innerHTML = `已采集 <b>${recs.length}</b> 段对话，共 ${msgs} 条消息、${imgs} 张图片<br>达人详情 ${nDetail} 个` +
    (recs.length ? lines : '<br>还没有保存的对话') + replyLine + ((recs.length || nDetail) ? pendLine : '');
  $('#exportAll').hidden = !marks.lastAt;
}

async function load() {
  const cfg = (await get('config')) || {};
  $('#qualificationDebugKeepPage').checked=cfg.qualificationDebugKeepPage===true;$('#showPageBatch').checked=!!cfg.showPageBatch;$('#aiEnabled').checked=cfg.aiEnabled!==false;
  $('#panelVisible').checked = !cfg.panelHidden;$('#panelHiddenNotice').hidden=!cfg.panelHidden;
  $('#bd').value = cfg.bdName || '';
  $('#region').value = cfg.region || '';
  $('#machine').value = cfg.machine || '';
  $('#monitorUrl').value = cfg.monitorUrl || '';
  $('#monitorToken').value = cfg.monitorToken || '';
  renderStats();
}

$('#save').onclick = async () => {
  const cfg = (await get('config')) || { sites: {} };
  cfg.bdName = $('#bd').value.trim();
  cfg.region = $('#region').value;
  cfg.machine = $('#machine').value.trim();
  cfg.monitorUrl = $('#monitorUrl').value.trim().replace(/\/+$/, '');
  cfg.monitorToken = $('#monitorToken').value.trim();
  cfg.qualificationDebugKeepPage=$('#qualificationDebugKeepPage').checked;cfg.showPageBatch=$('#showPageBatch').checked;cfg.aiEnabled=$('#aiEnabled').checked;
  await set('config', cfg);
  note('已保存');
};

// 测试监控连接（由 background 发请求；用输入框里当前的值，不用先保存）
$('#monitorTest').onclick = () => {
  const btn = $('#monitorTest');
  btn.disabled = true;
  note('正在连接监控…', 8000);
  chrome.runtime.sendMessage({ type: 'monitorTest', url: $('#monitorUrl').value.trim(), token: $('#monitorToken').value.trim() }, (r) => {
    btn.disabled = false;
    const err = chrome.runtime.lastError;
    if (err || !r) return note('连接失败：扩展后台未响应，请重新加载插件后再测试。',0);
    const detail=r.ok?['已连上监控（'+r.tasks+' 个任务）',r.endpoint,r.runtimeVersion?'服务版本 '+r.runtimeVersion:'旧服务未自报版本',r.normalized?'已将接口网址规范为服务器根地址，请保存设置':'请点保存设置','AI网关：未探测；模型鉴权：未验证',r.manualStatus||'手册状态：未读取'].join('\n'):'连接失败：'+r.reason;if(r.ok&&r.base)$('#monitorUrl').value=r.base;note(detail,0);$('#msg').style.whiteSpace='pre-wrap';$('#msg').style.overflowWrap='anywhere';$('#msg').style.color=r.ok?'#087f23':'#c62828';
  });
};

// 文件名里不能出现的字符
const safe = (s) => String(s || '').replace(/[\\/:*?"<>|]/g, '_').trim();

// 国家：优先用设置里选的地区；「自动识别」时用已采集数据里的地区
function countryOf(cfg, records, creators) {
  if (cfg.region) return REGIONS[cfg.region] || cfg.region;
  const set = new Set([...records.map((r) => r.region), ...Object.values(creators).map((d) => d.region)].filter(Boolean));
  return [...set].map((r) => REGIONS[r] || r).join('+') || '未知国家';
}

// 用 chrome.downloads 存到「下载」文件夹下的子文件夹里
function saveFile(path, blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    chrome.downloads.download({ url, filename: path, conflictAction: 'uniquify', saveAs: false }, (id) => {
      const err = chrome.runtime.lastError;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (err || id === undefined) reject(new Error(err ? err.message : '下载失败'));
      else resolve(id);
    });
  });
}

// ---------- Excel（带图片） ----------
const IMG_COLS = 4;   // 每条消息最多放 4 张图
const IMG_PX = 150;   // 表格里图片显示的最长边（像素）

// 把缩略图压成 JPEG，并返回显示尺寸
async function prepImage(dataUrl) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const w0 = img.naturalWidth, h0 = img.naturalHeight;
  const s = Math.min(1, (IMG_PX * 2) / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * s));
  c.height = Math.max(1, Math.round(h0 * s));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
  const d = Math.min(1, IMG_PX / Math.max(w0, h0));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), w: Math.round(w0 * d), h: Math.round(h0 * d) };
}

// 0.8.1 起聊天页资料卡新增：昵称、等级、主营类目、类目是否完整；旧数据没有就留空
const CARD_HEAD = ['昵称', '达人等级', '主营类目', '类目是否完整'];
function cardInfo(r) {
  const p = r.profile || {};
  const isNew = p.moreCats !== undefined;
  return {
    nickname: p.nickname || '',
    creatorLevel: p.level || '',
    mainCategories: (p.categories || []).slice(),
    categoryStatus: !isNew ? '' : p.catMissing ? `另有${p.catMissing}个未读到` : '完整',
    translatedWhenCollected: r.translated === undefined ? '' : r.translated ? '是' : '否',
  };
}
const cardCols = (k) => [k.nickname, k.creatorLevel, k.mainCategories.join('/'), k.categoryStatus];

const REPLY_RESULT = { shown: '只展示', picked: '已选，还没发', sent_same: '原样发送', sent_edited: '修改后发送', not_sent: '选了没发', ignored: '没用推荐，自己回复' };
// 话术库：0.9.3 起 shop = 'TH' / 'PH' / 'MY'，店铺名在 shopName；更早的记录 shop 是店铺名，都是泰国店
const replyLib = (e) => (Object.hasOwn(globalThis.BDC_REPLY?.SHOPS||{},e.shop||'') ? e.shop : 'TH');
const replyShopName = (e) => (Object.hasOwn(globalThis.BDC_REPLY?.SHOPS||{},e.shop||'') ? e.shopName || '' : e.shop || '');
// 三个店的编号各自独立：按话术库查
const replyName = (id, lib) => {
  const S = globalThis.BDC_REPLY && globalThis.BDC_REPLY.SHOPS && globalThis.BDC_REPLY.SHOPS[lib];
  const e = S && S.ENTRIES.find((x) => x.id === id);
  return e ? `${id} ${e.scene}` : String(id);
};
function replySheet(replies) {
  const rows = [['时间', '店铺', '话术库', '达人', '达人消息', '匹配规则', '推荐的话术编号', '选了哪条', '实际发出的内容', '结果']];
  for (const e of replies) {
    const lib = replyLib(e);
    rows.push([(e.at || '').replace('T', ' ').slice(0, 19), replyShopName(e), (globalThis.BDC_REPLY?.SHOPS?.[lib]?.label || lib), e.creator || '', e.creatorText || '', e.rule || '',
      (e.suggested || []).join(', '), e.picked == null ? '' : replyName(e.picked, lib),
      e.result === 'sent_same' ? e.filledText : e.sentText || '', REPLY_RESULT[e.result] || e.result || '']);
  }
  return { name: '推荐回复记录', cols: [19, 16, 8, 18, 40, 12, 16, 24, 50, 14], rows };
}

async function buildBook(items, prep, creators = {}, allRecords = null, allCreators = null, replies = []) {
  // 达人汇总里的详情列：按名字找；找不到时按头像找（资料卡名字和详情页名字不一样的情况）
  const pool = allCreators || creators;
  const byAvatar = {};
  for (const d of Object.values(pool)) if (d.avatar) (byAvatar[d.avatar] = byAvatar[d.avatar] || []).push(d);
  const detailOf = (r) => pool[nameKey(r.creatorName)] ||
    (r.profile && r.profile.avatar && (byAvatar[r.profile.avatar] || []).length === 1 ? byAvatar[r.profile.avatar][0] : undefined);
  // 兼容直接传记录数组（全部导出）
  items = items.map((x) => (x && x.r ? x : { r: x, fresh: null, part: '' }));
  const summary = [['达人', ...CARD_HEAD, '达人账号', 'BD', '店铺名称', '店铺国家', '地区', '带货类型', '达人所在地', '粉丝数', '平均视频播放量', '平均直播播放量',
    '合作类型', '当前状态', '备注', '消息数', '本次导出', '图片数', '首次保存', '最近更新', '采集时开着翻译', ...DETAIL_HEAD]];
  const detail = [['达人', ...CARD_HEAD, 'BD', '店铺名称', '店铺国家', '地区', '合作类型', '当前状态', '序号', '日期时间', '发送方', '内容', '页面显示（翻译）',
    ...Array.from({ length: IMG_COLS }, (_, i) => `图片${i + 1}`), '图片链接', '采集时开着翻译']];
  const IMG_COL0 = detail[0].indexOf('图片1');
  const images = [], heights = {};
  const t = (s) => (s || '').replace('T', ' ').slice(0, 16);
  for (const { r, fresh, part } of items) {
    const p = prof(r);
    const imgCount = r.messages.reduce((n, m) => n + (m.images || []).length, 0);
    const shopName = r.shopName || '', shopCountry = r.shopCountry || '';
    const type = typeOf(r), outcome = outcomeOf(r);
    const k = cardInfo(r);
    summary.push([r.creatorName, ...cardCols(k), p.handle, r.bdName, shopName, shopCountry, REGIONS[r.region] || r.region, (p.tags || []).join('/'), p.location,
      stat(r, FOLLOW) || r.followers, stat(r, VIDEO), stat(r, LIVE), type, outcome, r.note,
      r.messages.length, part, imgCount, t(r.createdAt), t(r.updatedAt), k.translatedWhenCollected, ...detailCols(detailOf(r))]);
    // 日期时间拆成单独一列，内容只留聊天文字。整段一起整理（日期要靠前面的消息推算），再只取没导出过的消息
    const msgs = BDC_MSG.normalize(r.messages.map((m, i) => ({ ...m, _i: i })), r.updatedAt);
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (fresh && !fresh.has(m._i)) continue;
      const ims = m.images || [];
      const rowIdx = detail.length;
      const row = [r.creatorName, ...cardCols(k), r.bdName, shopName, shopCountry, REGIONS[r.region] || r.region, type, outcome, i + 1, m.time || '', SENDER[m.sender] || m.sender,
        /^\[(图片|视频)\]$/.test(m.text) && ims.length ? '' : m.text, shownOf(m, r)];
      const cells = new Array(IMG_COLS).fill('');
      let maxH = 0;
      for (let k = 0; k < ims.length && k < IMG_COLS; k++) {
        const im = ims[k];
        if (!im.thumb) { cells[k] = im.type === 'video' ? '视频（未生成缩略图）' : '图片（未生成缩略图）'; continue; }
        try {
          const pic = await prep(im.thumb);
          images.push({ row: rowIdx, col: IMG_COL0 + k, bytes: pic.bytes, w: pic.w, h: pic.h });
          maxH = Math.max(maxH, pic.h);
        } catch (e) {
          cells[k] = '图片（读取失败）';
        }
      }
      if (ims.length > IMG_COLS) cells[IMG_COLS - 1] += `（另有 ${ims.length - IMG_COLS} 张）`;
      if (maxH) heights[rowIdx] = Math.round((maxH + 8) * 0.75);
      row.push(...cells, ims.map((x) => x.src).filter((s) => /^https?:/.test(s)).join('\n'), k.translatedWhenCollected);
      detail.push(row);
    }
  }
  // 达人详情：一个达人一行（包括还没聊天记录的达人）
  const chatted = new Set((allRecords || items.map((x) => x.r)).map((r) => nameKey(r.creatorName)));
  const dRows = [['达人', ...DETAIL_HEAD, '有聊天记录', '电商视频明细', '简介', '采集BD', '地区', '更新时间', '详情页链接']];
  for (const d of Object.values(creators)) {
    const vids = (d.ecomVideos || []).map((v, i) => `${i + 1}. ${v.title}｜${v.date}｜播放 ${v.views}｜点赞 ${v.likes}`).join('\n');
    dRows.push([d.name, ...detailCols(d), chatted.has(nameKey(d.name)) ? '是' : '否', vids, d.bio,
      d.bdName, REGIONS[d.region] || d.region, t(d.updatedAt), d.url]);
  }
  return {
    sheets: [
      { name: '达人汇总', cols: [18, 14, 8, 22, 14, 16, 10, 16, 9, 8, 22, 10, 10, 14, 14, 10, 11, 36, 8, 16, 8, 17, 17, 10, ...new Array(DETAIL_HEAD.length).fill(13)], rows: summary },
      { name: '达人详情', cols: [18, ...new Array(DETAIL_HEAD.length).fill(13), 10, 60, 40, 10, 8, 17, 40], rows: dRows },
      { name: '聊天明细', cols: [18, 14, 8, 22, 14, 10, 16, 9, 8, 10, 11, 6, 17, 7, 60, 40, ...new Array(IMG_COLS).fill(23), 30, 10], rows: detail, rowHeights: heights, images },
      ...(replies.length ? [replySheet(replies)] : []),
    ],
  };
}

// 「页面显示（翻译）」：采集时页面上显示的译文（去掉日期行）；没开翻译 / 和原文一样时留空
function shownOf(m, r) {
  if (!m.textShown) return m.noOrig ? '（没读到原文，「内容」列是译文）' : '';
  try {
    const t = BDC_MSG.normalize([{ sender: m.sender, text: m.textShown }], r.updatedAt)[0];
    return t && t.text !== m.text ? t.text : '';
  } catch (e) { return m.textShown; }
}

async function doExport(all, range = false) {
  const from = $('#fromDate').value, to = $('#toDate').value;
  if (range && ((!from && !to) || (from && to && from > to))) return note('请选择有效的起止日期，可只填一端');
  const cfg = (await get('config')) || {};
  if (!cfg.bdName) return note('请先填写你的名字并点「保存设置」');
  let records = (await get('records')) || [];
  if (range) {
    records = records.map(r => ({ ...r, messages: BDC_MSG.normalize(r.messages, r.updatedAt).filter(m => {
      const day = (m.time || '').slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(day) && (!from || day >= from) && (!to || day <= to);
    }) })).filter(r => r.messages.length);
    if (!records.length) return note('所选日期内没有可识别日期的聊天消息');
  }
  const creators = range ? {} : (await get('creators')) || {};
  const replyLog = range ? [] : (await get('replyLog')) || [];
  if (!records.length && !Object.keys(creators).length && !replyLog.length) return note('还没有数据');
  const marks = await getMarks();
  const pend = pendingOf(records, creators, marks, all);
  const replies = pendingReplies(replyLog, marks, all);
  if (!pend.recs.length && !Object.keys(pend.creators).length && !replies.length) {
    return note('没有新内容：上次导出后没有新保存的对话、达人详情或推荐回复记录', 5000);
  }
  const btns = [$('#rangeExport'), $('#export'), $('#exportAll')];
  btns.forEach((b) => (b.disabled = true));
  note('正在导出…', 60000);
  try {
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const folder = safe(`${cfg.bdName}_${countryOf(cfg, records, creators)}_${stamp}`);
    const base = `${folder}/${folder}${range ? '_'+(from || '最早')+'至'+(to || '最新') : all ? '_全部' : ''}`;
    const book = await buildBook(pend.recs, prepImage, pend.creators, records, creators, replies);
    await saveFile(base + '.xlsx', MiniXlsx.build(book));
    const data = { version: 4, exportedAt: d.toISOString(), bdName: cfg.bdName, region: cfg.region || '',
      exportMode: range ? 'dateRange' : all ? 'full' : 'incremental', previousExportAt: all ? '' : marks.lastAt,
      records: pend.recs.map(({ r, fresh, part }) => ({ ...r, ...cardInfo(r), exportPart: part,
        messages: r.messages.filter((m, i) => fresh.has(i)) })),
      creators: pend.creators,
      replyLog: replies.map(({ baseHash, ...e }) => e) };
    await saveFile(base + '.json', new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    if (!range) await set('exportMarks', markAll(records, creators, marks, replies)); // 两个文件都存好了才记为已导出
    note(`已导出 ${pend.recs.length} 段对话（${pend.newMsgs} 条新消息）、${Object.keys(pend.creators).length} 个达人详情${replies.length ? `、${replies.length} 条推荐回复记录` : ''}到「下载 / ${folder}」`, 8000);
    renderStats();
  } catch (e) {
    note('导出失败：' + e.message + '（这次不算已导出，可以再点一次）', 8000);
  } finally {
    btns.forEach((b) => (b.disabled = false));
  }
}
$('#rangeExport').onclick = () => doExport(true,true);
$('#export').onclick = () => doExport(false);
$('#autoReplyExport').onclick = () => { void chrome.tabs.create({ url: chrome.runtime.getURL('auto-reply-export.html') }).catch(() => note('导出页未打开，请重新打开插件设置再试。')); };
$('#exportAll').onclick = () => {
  if (confirm('重新导出全部数据（包括以前导出过的）？一般只在文件丢了时才需要。')) doExport(true);
};

load();

$('#panelVisible').onchange = async () => { const cfg=(await get('config'))||{};cfg.panelHidden=!$('#panelVisible').checked;if(!cfg.panelHidden){cfg.collapsed=false;cfg.replyOpen=true;}await set('config',cfg); };

// 0.9.16: all poster file controls live in the extension popup, not page Shadow DOM.
(() => {
  console.log('[BD海报] popup初始化',chrome.runtime.getManifest().version,location.href);
  document.querySelector('#popupVersion').textContent='v'+chrome.runtime.getManifest().version;
  const KEY='bdInvitePosters',MAX=5*1024*1024;
  let posters=[],busy=false;
  const message=document.querySelector('#posterMessage'),items=document.querySelector('#posterItems'),add=document.querySelector('#posterAdd');
  const read=keys=>new Promise((resolve,reject)=>{try{chrome.storage.local.get(keys,value=>{const error=chrome.runtime.lastError;error?reject(new Error(error.message)):resolve(value);});}catch(e){reject(e);}});
  const write=value=>new Promise((resolve,reject)=>{try{chrome.storage.local.set(value,()=>{const error=chrome.runtime.lastError;error?reject(new Error(error.message)):resolve();});}catch(e){reject(e);}});
  function log(action){console.log('[BD海报] 弹窗'+action,posters.length,'张',posters.map(p=>({name:p.name,size:p.size??Math.floor((p.dataUrl.split(',')[1]?.length||0)*.75)})));}
  function render(){
    items.replaceChildren();add.disabled=busy;document.querySelector('#posterCount').textContent='已保存 '+posters.length+'/5 张'+(posters.length>=5?'，可在下方更换或删除':'');
    posters.forEach((p,index)=>{
      const row=document.createElement('div');row.style.cssText='border:1px solid #ddd;padding:8px;margin:8px 0;border-radius:6px';
      const img=document.createElement('img');img.src=p.thumb||p.dataUrl;img.alt='海报'+(index+1);img.style.cssText='width:90px;height:90px;object-fit:contain';
      const name=document.createElement('div');name.textContent='海报'+(index+1)+' · '+p.name+' · '+((p.size||0)/1048576).toFixed(2)+'MB';
      const label=document.createElement('div');label.textContent='更换此海报（直接选择文件）';
      const replacement=document.createElement('input');replacement.type='file';replacement.accept='image/jpeg,image/png,image/webp';replacement.disabled=busy;
      replacement.onchange=()=>{const file=replacement.files?.[0];console.log('[BD海报] 更换选了',file?1:0,'张',file?[{name:file.name,size:file.size}]:[]);replacement.value='';if(file)mutate(async()=>{const value=await encode(file);const latest=await read(KEY);const all=latest[KEY]||[];if(all[index]?.dataUrl!==p.dataUrl)throw new Error('海报已在其他窗口改变，请重新选择');all[index]={...value,key:p.key||value.key};await write({[KEY]:all});});};
      label.append(replacement);
      const del=document.createElement('button');del.textContent='删除';del.disabled=busy;
      del.onclick=()=>mutate(async()=>{
        const latest=await read([KEY,'config']);const all=latest[KEY]||[];
        if(all[index]?.dataUrl!==p.dataUrl)throw new Error('海报已在其他窗口改变，请重试');
        const cfg=latest.config||{};if(Array.isArray(cfg.messages))cfg.messages=cfg.messages.map(m=>m.type==='image'&&String(m.imageKey).startsWith('legacy:')?{...m,imageKey:all[Number(m.imageKey.split(':')[1])]?.key||'deleted:'+crypto.randomUUID()}:m);all.splice(index,1);
        if(Array.isArray(cfg.inviteSteps))cfg.inviteSteps=cfg.inviteSteps.map(step=>step.type!=='poster'?step:{...step,poster:step.poster===index?-1:step.poster>index?step.poster-1:step.poster});
        await write({[KEY]:all,config:cfg});
      });row.append(img,name,label,del);items.append(row);
    });
  }
  function encode(file){
    if(!/^image\/(jpeg|png|webp)$/.test(file.type))return Promise.reject(new Error(file.name+'：只支持jpg/png/webp'));
    if(file.size>MAX)return Promise.reject(new Error(file.name+'：超过5MB'));
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onerror=()=>reject(new Error('读取图片失败：'+file.name));reader.onload=()=>{
        const img=new Image();img.onerror=()=>reject(new Error('图片无法解码：'+file.name));img.onload=()=>{
          try{if(!img.naturalWidth||!img.naturalHeight)throw new Error('图片尺寸无效');const scale=Math.min(1,240/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
          resolve({key:crypto.randomUUID(),dataUrl:String(reader.result),name:file.name,type:file.type,size:file.size,thumb:canvas.toDataURL('image/jpeg',.8)});}catch(e){reject(e);}
        };img.src=String(reader.result);
      };reader.readAsDataURL(file);
    });
  }
  async function refresh(){const data=await read([KEY,'bdInvitePoster']);if(!Array.isArray(data[KEY])){posters=data.bdInvitePoster?.dataUrl?[data.bdInvitePoster]:[];await write({[KEY]:posters});}else posters=data[KEY];if(posters.some(p=>!p.key)){posters=posters.map(p=>({...p,key:p.key||crypto.randomUUID()}));await write({[KEY]:posters});}log('读取');render();}
  async function mutate(action){if(busy)return;busy=true;message.textContent='处理中，请勿关闭弹窗…';render();try{await action();await refresh();log('存储成功');message.textContent='已保存，页面面板会自动更新';}catch(e){message.textContent=e.message;console.log('[BD海报] 存储/上传失败',e.message);}finally{busy=false;render();}}
  add.onchange=()=>{const files=[...(add.files||[])];console.log('[BD海报] 选了',files.length,'张',files.map(file=>({name:file.name,size:file.size})));add.value='';if(!files.length)return;mutate(async()=>{const data=await read(KEY),all=data[KEY]||[];if(all.length+files.length>5)throw new Error('最多保存5张，请先删除或更换已有海报');const encoded=[];for(const file of files)encoded.push(await encode(file));await write({[KEY]:[...all,...encoded]});});};
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[KEY]){posters=changes[KEY].newValue||[];log('存储变化');render();}});
  refresh().catch(e=>{message.textContent='读取海报失败：'+e.message;});
})();

$('#showPanel').onclick=async()=>{const cfg=(await get('config'))||{};cfg.panelHidden=false;cfg.collapsed=false;cfg.replyOpen=true;await set('config',cfg);$('#panelVisible').checked=true;$('#panelHiddenNotice').hidden=true;};
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.config){const cfg=changes.config.newValue||{};$('#panelHiddenNotice').hidden=!cfg.panelHidden;$('#panelVisible').checked=!cfg.panelHidden;}});

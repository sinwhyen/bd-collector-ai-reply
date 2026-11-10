(() => {
  'use strict';
  const HOST = location.hostname;
  // 只在商家后台 / 达人联盟页面运行，避免出现在 TikTok 主站
  if (window.top !== window || window.__bdcLoaded) return;
  if (!/(seller|affiliate|partner)/i.test(HOST)) return;
  window.__bdcLoaded = true;

  // 合作类型 → 各自的状态选项

  const { SAMPLE_TYPES, OUTCOMES } = globalThis.BDC_STATUS_CONFIG;
  // 旧版状态名 → 新状态名（映射不到的保留原值）
  const LEGACY_OUTCOME = { '选品到购物车': '购物车选品', '五星好评': '已好评', '已注册': '本月已注册', '沟通买样返款': '破冰' };
  const normType = (t) => (SAMPLE_TYPES.includes(t) ? t : '买样返款'); // 旧记录没有 sampleType，当作买样返款
  const normOutcome = (o) => LEGACY_OUTCOME[o] || o || '';
  const REGIONS = { th: '泰国', vn: '越南', id: '印尼', my: '马来西亚', ph: '菲律宾', sg: '新加坡' };
  const SENDER_LABEL = { bd: '我', creator: '达人', system: '系统', unknown: '未识别' };

  const runState = { batchRunning: false, inviteRunning: false, singleRunning: false, inviteStop: false };
  let config = { bdName: '', region: '', sites: {}, collapsed: false };
  let buffer = [];          // 当前对话已累计捕获的消息
  let bufferCreator = null; // 当前对话对应的达人
  let ui = null, host = null, picking = false, scanning = false;
  let profile = null;            // 当前达人资料卡信息
  let curType = SAMPLE_TYPES[0]; // 当前合作类型（分页）
  let curState = '';             // 当前状态
  let creatorsCache = null;      // 已采集的达人详情（内存缓存）

  function setState(v) {
    curState = OUTCOMES[curType].includes(v) ? v : '';
    if (!ui) return;
    ui.stateBtn.firstChild.textContent = curState || '请选择当前状态';
    ui.stateBtn.classList.toggle('empty', !curState);
    ui.states.querySelectorAll('[data-v]').forEach((b) => b.classList.toggle('on', b.dataset.v === curState));
  }
  // 切换分页：换成该类型自己的选项，并清空已选状态（必须重新选）
  function setType(t) {
    curType = normType(t);
    if (ui) {
      toggleStates(false);
      ui.tabs.forEach((b) => b.classList.toggle('on', b.dataset.t === curType));
      ui.states.innerHTML = OUTCOMES[curType].map((o) => `<div data-v="${o}">${o}</div>`).join('');
    }
    setState('');
  }
  // 下拉列表浮在页面最上层（不受面板滚动区域限制），完整显示全部选项
  let lifted = false;
  function toggleStates(open) {
    if (!ui) return;
    const show = open === undefined ? ui.states.hidden : open;
    if (show === !ui.states.hidden) return;
    ui.states.hidden = !show;
    ui.stateBtn.classList.toggle('open', show);
    if (show) placeStates();
    else if (lifted) { lifted = false; restorePos(); }
  }
  function placeStates() {
    const s = ui.states;
    Object.assign(s.style, { top: '-9999px', bottom: 'auto' });
    const h = s.offsetHeight;
    let b = ui.stateBtn.getBoundingClientRect();
    if (b.bottom + h + 8 > window.innerHeight) {
      // 下方放不下：面板整体上移
      fitInView(b.bottom + h + 8 - host.getBoundingClientRect().bottom);
      lifted = true;
      b = ui.stateBtn.getBoundingClientRect();
    }
    const H = window.innerHeight;
    const down = b.bottom + h + 8 <= H;
    const up = !down && b.top - h - 4 >= 0; // 上移后还放不下：向上弹出
    s.classList.toggle('up', up);
    Object.assign(s.style, {
      left: b.left + 'px', width: b.width + 'px',
      // 上下都放不下（屏幕很矮）：贴着屏幕底边完整显示，盖住按钮也要保证选项全部可见
      top: up ? 'auto' : (down ? b.bottom + 2 : Math.max(4, H - h - 4)) + 'px',
      bottom: up ? H - b.top + 2 + 'px' : 'auto',
    });
  }
  const THUMB = 480;             // 缩略图最长边（像素）
  const thumbCache = new Map();  // 图片地址 → 缩略图 dataURL
  const pending = new Map();     // 正在生成的缩略图

  // ---------------- 存储 ----------------
  let contextInvalid = false;
  const contextTimers = new Set(), contextObservers = new Set();
  const setTimeout = (fn, ms, ...args) => {
    if (contextInvalid) return null;
    const id = window.setTimeout(() => { contextTimers.delete(id); if (!contextInvalid) fn(...args); }, ms);
    contextTimers.add(id); return id;
  };
  const clearTimeout = id => { contextTimers.delete(id); window.clearTimeout(id); };
  const setInterval = (fn, ms) => {
    if (contextInvalid) return null;
    const id = window.setInterval(() => { if (!contextAlive()) return; fn(); }, ms);
    contextTimers.add(id); return id;
  };
  function invalidateContext() {
    if (contextInvalid) return;
    contextInvalid = true;
    runState.singleRunning = false;
    for (const id of contextTimers) { window.clearTimeout(id); window.clearInterval(id); }
    contextTimers.clear();
    for (const observer of contextObservers) observer.disconnect();
    contextObservers.clear();
    if (ui) {
      ui.status.textContent = '插件已更新，请刷新页面（F5）';
      const status = host?.shadowRoot?.querySelector('.autoStatus');
      if (status) status.textContent = '插件已更新，请刷新页面（F5）';
      host?.shadowRoot?.querySelectorAll('button, input, textarea').forEach(el => { el.disabled = true; });
    }
  }
  function contextAlive() {
    if (contextInvalid) return false;
    try { if (chrome.runtime?.id) return true; } catch {}
    invalidateContext(); return false;
  }
  function storageCall(method, data, key) {
    return new Promise(resolve => {
      if (!contextAlive()) return resolve(undefined);
      try {
        chrome.storage.local[method](data, value => {
          try {
            const error = chrome.runtime.lastError;
            if (!contextAlive() || /context invalidated/i.test(error?.message || '')) {
              invalidateContext(); return resolve(undefined);
            }
            if (error) { console.warn('[BD存储]', error.message); return resolve(undefined); }
            resolve(key ? value?.[key] : true);
          } catch (error) {
            if (!contextAlive() || /context invalidated/i.test(error.message)) invalidateContext();
            else console.warn('[BD存储]', error.message);
            resolve(undefined);
          }
        });
      } catch (error) {
        if (!contextAlive() || /context invalidated/i.test(error.message)) invalidateContext();
        else console.warn('[BD存储]', error.message);
        resolve(undefined);
      }
    });
  }
  const getLocal = k => storageCall('get', k, k);
  const setLocal = (k, val) => storageCall('set', { [k]: val });
  const site = () => (config.sites[HOST] = config.sites[HOST] || {});
  const saveConfig = () => setLocal('config', config);

  function guessRegion() {
    const s = (location.hostname + ' ' + location.search).toLowerCase();
    const m = s.match(/(?:^|[.\-_])(th|vn|id|my|ph|sg)(?=[.\-_]|$)/) ||
      s.match(/[?&](?:shop_region|region)=(th|vn|id|my|ph|sg)/);
    return m ? m[1] : '';
  }

  // ---------------- 元素定位 ----------------
  function cssPath(el) {
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) {
      if (el.id && !/\d{4,}/.test(el.id)) {
        parts.unshift('#' + CSS.escape(el.id));
        return parts.join(' > ');
      }
      let p = el.tagName.toLowerCase();
      const parent = el.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
        if (same.length > 1) p += `:nth-of-type(${same.indexOf(el) + 1})`;
      }
      parts.unshift(p);
      el = parent;
    }
    return 'body > ' + parts.join(' > ');
  }

  // 记录几个看起来稳定的 class，用来校验和兜底查找
  const classSig = (el) =>
    Array.from(el.classList).filter((c) => !/^\d|[0-9a-f]{6,}$/i.test(c)).slice(0, 3);

  function findBy(sel, sig) {
    let el = null;
    try { el = sel ? document.querySelector(sel) : null; } catch (e) { el = null; }
    if (el && sig && sig.length && !sig.every((c) => el.classList.contains(c))) el = null;
    if (!el && sig && sig.length) {
      try { el = document.querySelector(sig.map((c) => '.' + CSS.escape(c)).join('')); } catch (e) { el = null; }
    }
    return el;
  }

  // 从点击的消息往上找可滚动的消息列表
  function findMessageContainer(start) {
    let el = start;
    for (let i = 0; i < 14 && el && el !== document.body; i++, el = el.parentElement) {
      const cs = getComputedStyle(el);
      if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 10) return el;
    }
    el = start;
    let best = null, max = 0;
    for (let i = 0; i < 10 && el && el !== document.body; i++, el = el.parentElement) {
      if (el.children.length > max) { max = el.children.length; best = el; }
    }
    return best;
  }

  function rowsRoot(c) {
    let r = c;
    while (r.children.length === 1) r = r.children[0];
    return r;
  }

  // ---------------- 消息解析 ----------------
  const hasText = (el) => (el.innerText || '').trim().length > 0 || !!el.querySelector('img,video');

  function isVerticalStack(kids) {
    const tops = kids.map((k) => k.getBoundingClientRect().top);
    let distinct = 0;
    for (let i = 1; i < tops.length; i++) if (tops[i] - tops[i - 1] > 4) distinct++;
    return distinct >= kids.length - 2;
  }

  function collectRows(root, depth = 0) {
    const out = [];
    for (const ch of root.children) {
      if (!hasText(ch)) continue;
      const kids = Array.from(ch.children).filter(hasText);
      if (depth < 2 && kids.length >= 4 && isVerticalStack(kids)) out.push(...collectRows(ch, depth + 1));
      else out.push(ch);
    }
    return out;
  }

  function textRect(row) {
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP),
    });
    const range = document.createRange();
    let l = Infinity, r = -Infinity, n;
    while ((n = walker.nextNode())) {
      range.selectNodeContents(n);
      for (const rc of range.getClientRects()) {
        if (rc.width < 1) continue;
        l = Math.min(l, rc.left);
        r = Math.max(r, rc.right);
      }
    }
    if (l === Infinity) {
      const media = row.querySelector('img,video') || row;
      const rc = media.getBoundingClientRect();
      return { l: rc.left, r: rc.right };
    }
    return { l, r };
  }

  const TIME_RE = /^(\d{1,2}[:：]\d{2}(\s?(am|pm))?|\d{1,4}[-/.年]\d{1,2}[-/.月]\d{1,4}.*|(today|yesterday|今天|昨天|hôm nay|hôm qua|วันนี้|เมื่อวาน|hari ini|kemarin|semalam).*)$/i;
  const TAIL_RE = /\n\s*(\d{1,2}[:：]\d{2}(\s?[ap]m)?|已读|未读|read|unread|seen|đã xem|อ่านแล้ว|dibaca)\s*$/i;

  // ---------------- 图片 / 缩略图 ----------------
  function srcKey(src) {
    if (!src) return '';
    if (/^(blob|data):/.test(src)) return src.length + ':' + src.slice(0, 120);
    try { const u = new URL(src, location.href); return u.origin + u.pathname; } catch (e) { return src.slice(0, 200); }
  }

  // 消息里的图片 / 视频（过滤掉头像、表情、图标这类小图）
  function rowMedia(row) {
    const out = [];
    for (const img of row.querySelectorAll('img')) {
      const r = img.getBoundingClientRect();
      const src = img.currentSrc || img.src;
      if (!src || r.width < 60 || r.height < 60) continue;
      out.push({ type: 'image', src, el: img });
    }
    for (const v of row.querySelectorAll('video')) {
      out.push({ type: 'video', src: v.poster || v.currentSrc || v.src || '', el: v });
    }
    return out;
  }

  function canvasThumb(el) {
    const w0 = el.naturalWidth || el.videoWidth, h0 = el.naturalHeight || el.videoHeight;
    if (!w0 || !h0) return null;
    const s = Math.min(1, THUMB / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * s));
    c.height = Math.max(1, Math.round(h0 * s));
    c.getContext('2d').drawImage(el, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75); // 跨域图片会抛错，交给后台生成
  }

  function bgThumb(src) {
    return new Promise((res) => {
      try {
        chrome.runtime.sendMessage({ type: 'thumb', src, max: THUMB }, (r) => {
          void chrome.runtime.lastError;
          res(r && r.thumb ? r.thumb : null);
        });
      } catch (e) { res(null); }
    });
  }

  function fillThumbs(list) {
    for (const m of list) {
      if (!m.images) continue;
      for (const im of m.images) {
        if (!im.thumb) { const t = thumbCache.get(srcKey(im.src)); if (t) im.thumb = t; }
      }
    }
  }

  function requestThumb(media) {
    const k = srcKey(media.src);
    if (!k || thumbCache.has(k) || pending.has(k)) return;
    const p = (async () => {
      let t = null;
      try { t = canvasThumb(media.el); } catch (e) { t = null; }
      if (!t && !/^(blob|data):/.test(media.src)) t = await bgThumb(media.src);
      if (!t && media.src.startsWith('data:') && media.src.length < 400000) t = media.src;
      if (t) {
        thumbCache.set(k, t);
        fillThumbs(buffer);
        if (ui) renderPreview();
      }
    })().finally(() => pending.delete(k));
    pending.set(k, p);
  }

  function roleWarning(messages) {
    const count = messages.filter(m => m.sender === 'unknown').length;
    return count ? `｜有 ${count} 条消息角色未识别` : '';
  }

  function extract(container) {
    const c = container.getBoundingClientRect();
    const w = c.width || 1;
    const swap = runState.singleRunning ? false : !!site().swap;
    const msgs = [];
    const raw = [];
    for (const row of collectRows(rowsRoot(container))) {
      let text = (row.innerText || '').replace(/\n{2,}/g, '\n').trim();
      while (TAIL_RE.test(text)) text = text.replace(TAIL_RE, '').trim();
      const media = rowMedia(row);
      if (!text && media.length) text = media.some((x) => x.type === 'video') ? '[视频]' : '[图片]';
      if (!text) continue;
      media.forEach(requestThumb);
      raw.push({ row, text, media });
    }
    // 去掉每条消息上方重复出现的发送人/店铺名标签（如「泰国」）
    const firstCount = {};
    for (const r of raw) {
      const i = r.text.indexOf('\n');
      if (i > 0 && i <= 24) {
        const f = r.text.slice(0, i).trim();
        firstCount[f] = (firstCount[f] || 0) + 1;
      }
    }
    for (const r of raw) {
      const i = r.text.indexOf('\n');
      if (i > 0 && i <= 24 && firstCount[r.text.slice(0, i).trim()] >= 2) r.text = r.text.slice(i + 1).trim();
      else if (i < 0 && firstCount[r.text.trim()] >= 2) r.text = ''; // 只有标签、没有文字的消息（比如纯图片）
      if (!r.text && r.media.length) r.text = r.media.some((x) => x.type === 'video') ? '[视频]' : '[图片]';
    }
    for (const { row, text, media } of raw) {
      if (!text) continue;
      let sender = 'unknown';
      try {
        if ((TIME_RE.test(text) && text.length < 80) ||
            /你已经连续向商家发送多条消息|建议等达人回复后再继续沟通|无法提供超过\s*365\s*天的消息/.test(text)) {
          sender = 'system';
        } else {
          // 未经实页核实的 class 词不作为方向证据，避免 send 等词误匹配。
          // textRect 只测量消息内容，避免全宽 row 的中心始终居中。
          const tr = textRect(row);
          const center = (tr.l + tr.r) / 2;
          const delta = center - (c.left + c.right) / 2;
          if (Number.isFinite(center) && Math.abs(delta) > w * 0.03) {
            sender = delta > 0 ? 'bd' : 'creator';
          } else if (!media.length && text.length < 80) {
            sender = 'system';
          }
          const shop = readShop(true).name;
          if (shop && sender === 'creator' && (row.innerText || '').split('\n').some(line => line.trim() === shop)) {
            console.warn('[BD采集] 店铺名标签与消息位置不一致，以位置为准', { sender });
          }
        }
      } catch (error) {
        console.warn('[BD采集] 单条消息角色识别失败，保留为 unknown', error);
        sender = 'unknown';
      }
      if (swap && (sender === 'bd' || sender === 'creator')) sender = sender === 'bd' ? 'creator' : 'bd';
      const msg = { sender, text };
      if (media.length) {
        msg.images = media.map((x) => {
          const im = { type: x.type, src: x.src };
          const t = thumbCache.get(srcKey(x.src));
          if (t) im.thumb = t;
          return im;
        });
      }
      msgs.push(msg);
    }
    return msgs;
  }

  // 滚动加载 / 虚拟列表时，把新旧片段按重叠部分拼起来
  const key = (m) => m.sender + '|' + m.text + '|' + (m.images || []).map((i) => srcKey(i.src)).join(',');
  const SEP = '\u0001';
  function merge(a, b) {
    if (!a.length) return b.slice();
    if (!b.length) return a.slice();
    const A = a.map(key), B = b.map(key);
    const has = (X, Y) => (SEP + X.join(SEP) + SEP).includes(SEP + Y.join(SEP) + SEP);
    if (has(A, B)) return a.slice();
    if (has(B, A)) return b.slice();
    for (let k = Math.min(A.length, B.length) - 1; k >= 1; k--) {
      if (A.slice(-k).join(SEP) === B.slice(0, k).join(SEP)) return a.concat(b.slice(k));
      if (B.slice(-k).join(SEP) === A.slice(0, k).join(SEP)) return b.concat(a.slice(k));
    }
    return null;
  }

  // 按文字本身（而不是元素）找：名字旁边有图标、徽章也不影响（达人详情页用）
  function textNodesIn(minLeftRatio) {
    const out = [];
    const W = window.innerWidth, H = window.innerHeight;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (!t || t.length > 60) continue;
      const el = n.parentElement;
      if (!el || (host && host.contains(el)) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.left < W * minLeftRatio || r.top > H * 0.6 || r.bottom < 0) continue;
      out.push({ el, t, r });
    }
    return out;
  }

  const FOLLOW_RE = /粉丝|follower|ผู้ติดตาม|theo dõi|pengikut/i;

  // ===== 右侧达人资料卡（以头像为基准）=====
  // 头像正下方第一行 = 达人名字；下一行 = 昵称；「N 级」= 等级；
  // 等级下方、地区上方的标签 = 主营类目；「粉丝数」等 = 数据
  const CARD_LEVEL = /^(\d+)\s*级$|^(?:lv\.?|level)\s*(\d+)$/i;
  const CARD_FANS = /^(粉丝数|粉丝|followers?)$/i;
  const CARD_PLACE = /^(泰国|越南|印尼|印度尼西亚|马来西亚|菲律宾|新加坡|thailand|vietnam|indonesia|malaysia|philippines|singapore)$/i;
  const CARD_UI = /^(个人主页|商品|定向合作|更多信息|查看更多|profile|products?|target collaborations?|more( info)?)$/i;

  function cardTexts(x0, x1, y0, y1) {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim();
      const el = n.parentElement;
      if (!t || t.length > 60 || !el || (host && host.contains(el)) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const cx = (r.left + r.right) / 2;
      if (cx < x0 || cx > x1 || r.top < y0 || r.bottom > y1) continue;
      out.push({ t, r, el });
    }
    return out.sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
  }

  // 头像图片地址 → 指纹（去掉尺寸、签名等会变的部分，同一个头像在资料卡和详情页上指纹一样）
  function avatarSrc(e) {
    if (!e) return '';
    if (e.tagName === 'IMG') return e.currentSrc || e.src || '';
    const m = (getComputedStyle(e).backgroundImage || '').match(/url\(["']?([^"')]+)["']?\)/);
    return m ? m[1] : '';
  }
  function avatarKey(src) {
    if (!src || /^data:/.test(src) || /default|placeholder|avatar[-_]?empty/i.test(src)) return '';
    try {
      const u = new URL(src, location.href);
      const last = u.pathname.split('/').filter(Boolean).pop() || '';
      return (last.split('~')[0].replace(/\.(jpe?g|png|webp|image|heic|awebp)$/i, '') || u.pathname).slice(0, 120);
    } catch (e) { return ''; }
  }

  // 头像：圆形、接近正方形、48~160px，<img> 或背景图都算
  function findAvatar(x0, x1, yMax, yMin = -1e9, mustRound = false) {
    let best = null;
    for (const e of document.querySelectorAll('img, [style*="background"], span, div')) {
      if (host && host.contains(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 48 || r.width > 160 || Math.abs(r.width - r.height) > 6) continue;
      const cx = (r.left + r.right) / 2;
      if (cx < x0 || cx > x1 || r.bottom > yMax || r.top < yMin) continue;
      const cs = getComputedStyle(e);
      const isImg = e.tagName === 'IMG' || /url\(/.test(cs.backgroundImage);
      if (!isImg) continue;
      if (mustRound) {
        let round = false;
        for (let a = e, k = 0; a && k < 3 && !round; a = a.parentElement, k++) {
          const rr = parseFloat(getComputedStyle(a).borderTopLeftRadius) || 0;
          if (rr >= Math.min(r.width, r.height) * 0.4 || /%/.test(getComputedStyle(a).borderTopLeftRadius) && parseFloat(getComputedStyle(a).borderTopLeftRadius) >= 40) round = true;
        }
        if (!round) continue;
      }
      if (!best || r.width > best.r.width) best = { e, r };
    }
    if (best) best.key = avatarKey(avatarSrc(best.e));
    return best;
  }

  // 聊天窗口顶部的达人名（只用来判断资料卡有没有刷新，不用来取名字）
  // 找页面顶部 80px 内的小头像（20~48px），取紧挨着它右边的文字；有多个时取最靠右的（左上角店铺头像在最左边）
  function chatHeaderName(xMax) {
    let best = null;
    for (const e of document.querySelectorAll('img, [style*="background"], span, div')) {
      if (host && host.contains(e)) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 20 || r.width > 48 || Math.abs(r.width - r.height) > 4 || r.top > 80 || r.top < 0 || r.right > xMax) continue;
      if (e.tagName !== 'IMG' && !/url\(/.test(getComputedStyle(e).backgroundImage)) continue;
      const cy = (r.top + r.bottom) / 2;
      const txt = cardTexts(r.right, Math.min(xMax, r.right + 400), Math.max(0, cy - 20), cy + 20)
        .filter((x) => x.r.left >= r.right - 2 && x.r.left - r.right < 60 && Math.abs((x.r.top + x.r.bottom) / 2 - cy) < 10 && !CARD_UI.test(x.t) && !/^[.…·]+$/.test(x.t))
        .sort((a2, b2) => a2.r.left - b2.r.left)[0];
      let shopName = '';
      try { shopName = (shopCache.val && shopCache.val.name) || ''; } catch (e) { /* 还没初始化 */ }
      if (txt && shopName && txt.t === shopName) continue; // 左上角的店铺名，不是达人
      if (txt && (!best || r.left > best.left)) best = { left: r.left, t: txt.t };
    }
    return best ? best.t : '';
  }

  const isTranslated = () => /translated-(ltr|rtl)/.test(document.documentElement.className);

  function readCard() {
    const W = window.innerWidth, H = window.innerHeight;
    const res = { name: '', handle: '', level: '', categories: [], moreCats: 0, catMissing: 0, location: '', stats: {}, header: '', avatar: '', match: false, translated: false };
    res.translated = isTranslated();
    // 1. 找「粉丝数」标签，确定资料卡所在的那一栏
    const fans = cardTexts(W * 0.55, W, 0, H).find((x) => CARD_FANS.test(x.t));
    // 聊天顶部的名字不依赖资料卡，资料卡没出来时也要读，用来判断切换了对话
    res.header = chatHeaderName(fans ? fans.r.left - 30 : W * 0.7);
    if (!fans) return res;
    const colX0 = fans.r.left - 20;
    const colX1 = W;
    // 2. 找头像
    const av = findAvatar(colX0, colX1, fans.r.top);
    if (!av) return res;
    res.avatar = av.key || '';
    // 3. 头像下方到粉丝数之间的文字，按从上到下排列
    const lines = cardTexts(colX0, colX1, av.r.bottom - 2, fans.r.top - 2).filter((x) => !CARD_UI.test(x.t));
    if (!lines.length) return res;
    res.name = lines[0].t;
    let i = 1;
    if (lines[i] && !CARD_LEVEL.test(lines[i].t) && Math.abs(lines[i].r.top - lines[0].r.top) > 4) { res.handle = lines[i].t; i++; }
    let levelBottom = lines[0].r.bottom;
    for (; i < lines.length; i++) {
      const x = lines[i], m = x.t.match(CARD_LEVEL);
      if (m) { res.level = (m[1] || m[2]) + '级'; levelBottom = x.r.bottom; continue; }
      if (x.r.top < levelBottom - 2) continue;
      if (CARD_PLACE.test(x.t)) { res.location = x.t; continue; }
      const more = x.t.match(/^\+(\d+)$/);
      if (more) { res.moreCats = +more[1]; continue; }
      if (!res.location && x.t.length <= 30) res.categories.push(x.t);
    }
    // 「+1」里藏起来的类目：页面上有 title 或隐藏元素时补上
    const shown = res.categories.length;
    if (res.moreCats) {
      const plus = lines.find((x) => /^\+\d+$/.test(x.t));
      const row = plus && plus.el.parentElement;
      if (row) {
        for (const e of [row, ...row.querySelectorAll('*')]) {
          const cands = [e.getAttribute('title'), e.getAttribute('aria-label'), e.children.length ? '' : e.textContent];
          for (let t of cands) {
            t = (t || '').trim();
            if (t && t.length <= 30 && !/^\+\d+$/.test(t) && !CARD_PLACE.test(t) && !res.categories.includes(t)) res.categories.push(t);
          }
        }
      }
      res.catMissing = Math.max(0, res.moreCats - (res.categories.length - shown));
    }
    // 4. 粉丝数、平均视频播放量、平均直播播放量：标签在左、数字在右的同一行
    const rows = cardTexts(colX0, colX1, fans.r.top - 2, Math.min(H, fans.r.top + 200));
    for (const lab of rows) {
      if (/^[\d.,]+\s*(万|千|亿|[kKmMbB])?\+?$|^-+$/.test(lab.t)) continue;
      const val = rows.find((v) => v !== lab && Math.abs((v.r.top + v.r.bottom) / 2 - (lab.r.top + lab.r.bottom) / 2) < 6 && v.r.left > lab.r.right && /^[\d.,]+\s*(万|千|亿|[kKmMbB])?\+?$|^-+$/.test(v.t));
      if (val) res.stats[lab.t] = val.t;
    }
    // 5. 达人名字以资料卡头像下方的名字为准（聊天顶部经常没有名字，不再用来核对）
    res.match = !!res.name;
    return res;
  }

  // 资料卡 → 保存到记录里的 profile（handle 沿用旧字段名，内容是昵称）
  function cardProfile(c) {
    return {
      name: c.name, handle: c.handle, nickname: c.handle, level: c.level,
      categories: c.categories.slice(), moreCats: c.moreCats, catMissing: c.catMissing, avatar: c.avatar || '',
      tags: c.categories.slice(), tagsShown: c.categories.slice(), location: c.location, stats: { ...c.stats },
    };
  }

  const statOf = (p, re) => {
    if (!p || !p.stats) return '';
    const k = Object.keys(p.stats).find((x) => re.test(x));
    return k ? p.stats[k] : '';
  };

  function profileLine(p) {
    if (!p || !p.name) return '未识别到达人资料卡';
    const parts = [p.name];
    if (p.nickname && p.nickname !== p.name) parts.push(p.nickname);
    if (p.level) parts.push(p.level);
    if (p.categories && p.categories.length) parts.push(p.categories.join('/') + (p.catMissing ? `（另有${p.catMissing}个）` : ''));
    else if (p.catMissing) parts.push(`另有${p.catMissing}个类目`);
    if (p.location) parts.push(p.location);
    for (const [k, v] of Object.entries(p.stats)) parts.push(`${k} ${v}`);
    return parts.join(' · ');
  }

  // ---------------- 达人详情页（「更多信息」打开的页面） ----------------
  const VAL_RE = /^[^\d\s]{0,3}\s?[\d.,]+\s*(万|千|亿|[KkMmBb])?\s*%?$/;
  const LEVEL_RE = /^\d+\s*级$|^lv\.?\s*\d+$/i;
  const nameKey = (s) => String(s || '').trim().replace(/^@/, '').toLowerCase();
  // 按页面上一个个独立的文字块读取（不受排版影响：同一行的「标签 + 数值」也能分开）
  function linesOf(el) {
    const out = [];
    let lastParent = null;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (!t) continue;
      const p = n.parentElement;
      if (!p || (host && host.contains(p)) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(p.tagName)) continue;
      if (!p.getClientRects().length) continue; // 隐藏的元素
      if (p === lastParent && out.length) out[out.length - 1] += ' ' + t;
      else out.push(t);
      lastParent = p;
    }
    return out;
  }
  const ownText =(el) => !Array.from(el.children).some((c) => (c.textContent || '').trim());

  function leavesWithText(t) {
    const out = [];
    for (const el of document.body.querySelectorAll('div,span,p,h1,h2,h3,h4,h5,h6,label,strong,b,a,li')) {
      if (host && host.contains(el)) continue;
      if ((el.textContent || '').trim() !== t) continue;
      if (Array.from(el.children).some((c) => (c.textContent || '').trim() === t)) continue; // 只要最内层
      out.push(el);
    }
    return out;
  }

  // 标题（正则）所在的卡片：包含 marker 的最小祖先元素
  function sectionOfRe(headingRe, markerRe) {
    let best = null, bestLen = Infinity;
    for (const el of document.body.querySelectorAll('div,span,p,h1,h2,h3,h4,h5,h6,label,strong,b')) {
      if ((host && host.contains(el)) || !ownText(el)) continue;
      const t = (el.textContent || '').trim();
      if (!t || t.length > 40 || !headingRe.test(t)) continue;
      let p = el;
      for (let i = 0; i < 8 && p && p !== document.body; i++, p = p.parentElement) {
        const tx = p.textContent || '';
        if (markerRe.test(tx)) {
          if (tx.length < bestLen) { best = p; bestLen = tx.length; }
          break;
        }
      }
    }
    return best;
  }

  function pairs(lines) {
    const o = {};
    for (let i = 0; i < lines.length - 1; i++) {
      if (!VAL_RE.test(lines[i]) && lines[i].length <= 30 && VAL_RE.test(lines[i + 1])) {
        if (!(lines[i] in o)) o[lines[i]] = lines[i + 1];
        i++;
      }
    }
    return o;
  }

  const L_RATING = /^(评价|ratings?)$/i, L_CAT = /^(类目|categor(y|ies))$/i, L_FANS = /^(粉丝数|粉丝|followers?)$/i;
  const L_INVITED = /以前邀请过|previously invited/i;
  const isLabel = (t) => L_RATING.test(t) || L_CAT.test(t) || L_FANS.test(t) || /^(邀请|invite|发消息|message|收藏|save)$/i.test(t);
  const HEAD_SKIP = /^(达人详情|creator details|联盟中心|affiliate center|达人消息|creator messages|帮助|help|首页|home|以前邀请过|previously invited|affiliate)$/i;
  let detailIssue = '';
  function commonAncestor(a, b) {
    const seen = new Set();
    for (let p = a; p; p = p.parentElement) seen.add(p);
    for (let p = b; p; p = p.parentElement) if (seen.has(p)) return p;
    return document.body;
  }

  function readHeader() {
    // 以「类目 / Categories」这一行为定位点（取最上面那个），不依赖头像图片
    const cats = [];
    for (const el of document.body.querySelectorAll('div,span,p,label,strong,b,dt,td')) {
      if ((host && host.contains(el)) || !ownText(el)) continue;
      if (!L_CAT.test((el.textContent || '').trim()) && !L_FANS.test((el.textContent || '').trim()) && !L_RATING.test((el.textContent || '').trim())) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0) cats.push({ el, r });
    }
    if (!cats.length) {
      const expected = new URL(location.href).searchParams.get('cname');
      const found = expected && textNodesIn(0).find(x => x.t.trim() === expected.trim());
      if (!found) { detailIssue = '核心字段未加载'; return null; }
      return { name: expected.trim(), category: '', followers: '', incomplete: true };
    }
    cats.sort((a, b) => a.r.top - b.r.top);
    const cat = cats[0];
    // 达人名字：「类目」上方 320 像素以内、左右 500 像素以内，字号最大的文字
    let nameEl = null, name = '', best = 0;
    for (const x of textNodesIn(0)) {
      if (x.r.bottom > cat.r.top + 2 || x.r.top < cat.r.top - 320 || Math.abs(x.r.left - cat.r.left) > 500) continue;
      if (HEAD_SKIP.test(x.t) || isLabel(x.t) || LEVEL_RE.test(x.t) || VAL_RE.test(x.t)) continue;
      const cs = getComputedStyle(x.el);
      const fs = (parseFloat(cs.fontSize) || 0) + (parseInt(cs.fontWeight, 10) >= 600 ? 0.5 : 0);
      if (fs > best + 0.01) { best = fs; nameEl = x.el; name = x.t; }
    }
    if (!nameEl) { detailIssue = '「类目」上方没找到达人名字'; return null; }
    let box = commonAncestor(nameEl, cat.el);
    for (let i = 0; i < 3 && box.parentElement && !L_FANS.test(linesOf(box).join('\n').split('\n').find((l) => L_FANS.test(l)) || ''); i++) box = box.parentElement;
    detailIssue = '';
    const L = linesOf(box);
    const after = (re, multi) => {
      const i = L.findIndex((l) => re.test(l));
      if (i < 0) return '';
      const out = [];
      for (let j = i + 1; j < L.length && !isLabel(L[j]); j++) {
        out.push(L[j]);
        if (!multi) break;
      }
      return out.join(' ').replace(/\s*,\s*/g, ', ').trim();
    };
    const iName = L.indexOf(name);
    let nickname = '', level = '';
    for (let j = iName + 1; j < L.length && j <= iName + 3; j++) {
      if (LEVEL_RE.test(L[j])) { level = L[j]; continue; }
      if (isLabel(L[j]) || L_INVITED.test(L[j])) break;
      nickname = L[j];
      break;
    }
    const iFans = L.findIndex((l) => L_FANS.test(l));
    const bio = iFans >= 0 ? L.slice(iFans + 2).filter((l) => !isLabel(l)).join('\n') : '';
    const rv = L.find((l) => /条评价|reviews?$/i.test(l)) || '';
    const nr = nameEl.getBoundingClientRect();
    const av = findAvatar(nr.left - 320, nr.right + 320, cat.r.bottom + 160, nr.top - 260, true);
    return {
      name, nickname, level, avatar: (av && av.key) || '',
      invitedBefore: L.some((l) => L_INVITED.test(l)),
      rating: after(L_RATING),
      reviews: rv.replace(/\s*(条评价|reviews?)$/i, ''),
      category: after(L_CAT, true),
      followers: after(L_FANS),
      bio,
    };
  }

  const DATE_TOKEN = /(\d{1,2}[./]\d{1,2}[./]\d{4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})/;
  function readEcomVideos() {
    const sec = sectionOfRe(/^(电商视频|带货视频|e-?commerce videos?|shoppable videos?|shop videos?|product videos?)$/i, DATE_TOKEN);
    if (!sec) return null;
    const L = linesOf(sec);
    const out = [];
    for (let i = 0; i < L.length; i++) {
      if (!DATE_TOKEN.test(L[i]) || L[i].length > 40) continue;
      let date = (L[i].match(DATE_TOKEN) || [''])[0], j = i + 1;
      let title = '';
      for (let k = i - 1; k >= 0 && k >= i - 3; k--) {
        const t = L[k];
        if (/^(发布时间|posted|post(ed)? (on|time|date)|published|release time)\s*[:：]?$/i.test(t)) continue;
        if (!VAL_RE.test(t) && !/查看|view|电商视频|e-?commerce/i.test(t)) { title = t; break; }
      }
      const vals = [];
      for (; j < L.length && vals.length < 2 && !DATE_TOKEN.test(L[j]); j++) if (VAL_RE.test(L[j])) vals.push(L[j]);
      out.push({ title, date, views: vals[0] || '', likes: vals[1] || '' });
    }
    return out;
  }

  let detailCache = { href: '', val: false, at: 0 };
  function isDetailPage() {
    const now = Date.now();
    if (detailCache.href === location.href && (detailCache.val || now - detailCache.at < 5000)) return detailCache.val;
    const t = document.body.textContent || '';
    detailCache = { href: location.href, at: now,
      val: /达人详情|creator details/i.test(t) && /类目|categor(y|ies)/i.test(t) && /合作指标|GMV|revenue|units sold|成交件数/i.test(t) };
    return detailCache.val;
  }

  function readDetail() {
    const head = readHeader();
    if (!head || !head.name) return null;
    // 页面上所有「指标名 + 数值」都读出来（不依赖栏目标题，中文、英文后台都适用）
    const L = linesOf(document.body);
    const metrics = pairs(L);
    const period = L.find((l) => /\d{4}\s*年.*[-–~至]|\d{4}[./-]\d{1,2}[./-]\d{1,2}\s*[-–~]|[A-Z][a-z]{2,8}\s+\d{1,2},?\s+\d{4}\s*[-–~]/.test(l)) || '';
    const sec = { period, metrics };
    const missingFields = ['category', 'followers'].filter(key => !head[key]);
    console.log('[BD详情] 字段诊断', { url: location.href, error: /出错了|数据加载失败/.test(L.join(' ')), fields: Object.keys(head).filter(key => !!head[key]), missing: missingFields });
    return { ...head, incomplete: !!missingFields.length, detailStatus: missingFields.length ? '详情不完整' : '完整', missingFields, sales: sec, cooperation: { period: '', metrics }, ecomVideos: readEcomVideos() || [] };
  }

  const pick = (sec, re) => {
    if (!sec || !sec.metrics) return '';
    const k = Object.keys(sec.metrics).find((x) => re.test(x));
    return k ? sec.metrics[k] : '';
  };
  const M_GMV = /^(GMV|revenue|销售额)$/i, M_QTY = /成交件数|units sold/i, M_RATE = /发布率|post rate|fulfil?lment rate/i,
    M_COMM = /佣金率|commission/i, M_GOODS = /^(商品|products?)$/i;

  function detailLine(d) {
    const parts = [];
    if (d.nickname) parts.push(d.nickname);
    if (d.category) parts.push('类目 ' + d.category);
    if (d.followers) parts.push('粉丝 ' + d.followers);
    const gmv = pick(d.sales, M_GMV), qty = pick(d.sales, M_QTY);
    if (gmv) parts.push('GMV ' + gmv);
    if (qty) parts.push('成交件数 ' + qty);
    const rate = pick(d.cooperation, M_RATE), comm = pick(d.cooperation, M_COMM), goods = pick(d.cooperation, M_GOODS);
    if (rate) parts.push('预计发布率 ' + rate);
    if (comm) parts.push('平均佣金率 ' + comm);
    if (goods) parts.push('商品 ' + goods);
    if (d.ecomVideos && d.ecomVideos.length) parts.push('电商视频播放 ' + d.ecomVideos.map((v) => v.views || '-').join(' / '));
    return parts.join(' · ');
  }

  // 新读到的内容和已保存的合并：页面还没加载出来的部分保留旧值
  function mergeDetail(old, cur) {
    if (!old) return cur;
    const out = { ...old };
    for (const [k, v] of Object.entries(cur)) {
      if (v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
      if (v && typeof v === 'object' && !Array.isArray(v) && v.metrics) {
        out[k] = { period: v.period || (old[k] && old[k].period) || '', metrics: { ...((old[k] && old[k].metrics) || {}), ...v.metrics } };
      } else out[k] = v;
    }
    return out;
  }

  // 聊天页资料卡上的名字和详情页不一样、但头像一样：已保存的聊天记录改用详情页的名字
  async function renameByAvatar(d) {
    const hit = detailByAvatar(d.avatar);
    if (!hit || nameKey(hit.name) !== nameKey(d.name)) return;
    const records = (await getLocal('records')) || [];
    let n = 0;
    for (const r of records) {
      if (r.bdName !== config.bdName || !r.profile || r.profile.avatar !== d.avatar || nameKey(r.creatorName) === nameKey(d.name)) continue;
      if (records.some((x) => x !== r && x.bdName === r.bdName && nameKey(x.creatorName) === nameKey(d.name))) continue; // 已有同名记录，不合并
      r.cardName = r.cardName || r.creatorName; // 保留资料卡上原来的名字
      r.creatorName = d.name;
      n++;
    }
    if (n) {
      const stored = await setLocal('records', records);
    if (!stored) return;
      toast(`头像和 ${n} 段聊天记录一致，名字已按详情页改为：${d.name}`, 5000);
    }
  }

  let lastDetailSig = '';
  async function saveDetail(d, manual) {
    const all = (await getLocal('creators')) || {};
    const k = nameKey(d.name);
    const now = new Date().toISOString();
    const merged = mergeDetail(all[k], d);
    merged.url = location.href;
    merged.region = config.region || guessRegion() || (all[k] && all[k].region) || '';
    merged.bdName = config.bdName;
    merged.firstSeenAt = (all[k] && all[k].firstSeenAt) || now;
    merged.updatedAt = now;
    all[k] = merged;
    const stored = await setLocal('creators', all);
    if (!stored) return merged;
    if (isDetailPage()) {
      const cname = new URL(location.href).searchParams.get('cname');
      if (cname && nameKey(cname) === nameKey(d.name)) {
        console.log('[BD详情] 详情页已保存，通知background', cname);
        await detailMessage({ type: 'DETAIL_SAVED', cname, ok: true }).catch(error => console.log('[BD详情]', error.message));
      }
    }
    creatorsCache = all;
    await renameByAvatar(merged);
    if (manual) toast('已保存达人详情：' + d.name);
    return merged;
  }

  let detailRetryCount = 0, detailFailureAt = 0, detailReporting = false;
  async function taskDetailGuard() {
    const task = await detailMessage({ type: 'DETAIL_CONTEXT' });
    if (!task.managed) return true;
    if (document.visibilityState !== 'visible') {
      await detailMessage({ type: 'DETAIL_ACTIVATE' });
      await waitUntilVisible();
    }
    const url = new URL(location.href), cname = url.searchParams.get('cname');
    if (url.searchParams.get('shop_region') !== task.shopRegion || url.searchParams.get('shop_id') !== task.shopId) {
      if (!detailReporting) {
        detailReporting = true;
        await detailMessage({ type: 'DETAIL_SAVED', cname, ok: false, reason: '店铺不一致' });
      }
      return false;
    }
    const texts = [...document.querySelectorAll('body *')].filter(el => !host?.contains(el) && !el.children.length && autoVisible(el));
    const failed = texts.some(el => /出错了|数据加载失败/.test(el.textContent));
    if (!failed) { detailFailureAt = 0; return true; }
    if (detailReporting) return false;
    const now = Date.now();
    if (!detailFailureAt) detailFailureAt = now;
    if (now - detailFailureAt < 3000) return false;
    detailFailureAt = now;
    if (detailRetryCount < 2) {
      const retry = texts.find(el => /^(重试|Retry)$/i.test(el.textContent.trim()));
      if (retry) {
        detailRetryCount++;
        console.log('[BD详情] 加载失败，重试', detailRetryCount);
        retry.click();
      } else detailRetryCount = 2;
      return false;
    }
    detailReporting = true;
    await detailMessage({ type: 'DETAIL_SAVED', cname, ok: false, reason: '详情加载失败' });
    return false;
  }
  async function detailScan() {
    if (!await taskDetailGuard()) return;
    ui.chatBox.style.display = 'none';
    ui.detailBox.style.display = '';
    const d = readDetail();
    if (!d) {
      setStatus('达人详情页：还没读到达人信息（' + (detailIssue || '页面还在加载') + '），页面加载完后会自动重试');
      return;
    }
    const sig = JSON.stringify(d);
    if (sig !== lastDetailSig) {
      lastDetailSig = sig;
      const saved = await saveDetail(d, false);
      ui.detailInfo.textContent = detailLine(saved) || '暂无数据';
    }
    const missing = [];
    if (!pick(d.sales, M_GMV) && !pick(d.sales, M_QTY)) missing.push('销量');
    if (!pick(d.cooperation, M_RATE) && !pick(d.cooperation, M_COMM)) missing.push('合作指标');
    if (!d.ecomVideos.length) missing.push('电商视频');
    setStatus(`达人详情：${d.name}${d.nickname ? '（' + d.nickname + '）' : ''} 已自动保存` +
      (missing.length ? `｜还没读到：${missing.join('、')}，往下滚动页面让它加载` : '｜全部读取完成 ✓'));
  }

  // ---------------- 店铺信息（聊天页左上角：店铺名 / 时区 / 国家） ----------------
  const GMT_RE = /\(GMT[+-]\d{1,2}(:\d{2})?\)/i;
  const SHOP_COUNTRY_RE = /^(泰国|越南|菲律宾|马来西亚|印尼|印度尼西亚|新加坡|thailand|vietnam|viet nam|philippines|malaysia|indonesia|singapore)$/i;
  let shopCache = { at: 0, val: { name: '', country: '' } };
  // 在页面左侧 25% 宽、上方 25% 高的范围内：时区那一行（GMT±n）正上方紧挨着的文字是店铺名，匹配国家名的是店铺国家
  function readShop(force) {
    if (!force && shopCache.val.name && Date.now() - shopCache.at < 10000) return shopCache.val;
    const val = { name: '', country: '' };
    try {
      const W = window.innerWidth * 0.25, H = window.innerHeight * 0.25;
      const inZone = (r) => r.width > 0 && r.height > 0 && r.left < W && r.top < H && r.right > 0 && r.bottom > 0;
      const items = [];
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let n;
      while ((n = w.nextNode())) {
        const t = n.nodeValue.replace(/\s+/g, ' ').trim();
        const el = n.parentElement;
        if (!t || t.length > 80 || !el || (host && host.contains(el)) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName)) continue;
        range.selectNodeContents(n);
        const r = range.getBoundingClientRect();
        if (inZone(r)) items.push({ t, r });
      }
      // 国家下拉如果是原生 <select> 或输入框，文字不在文本节点里
      for (const el of document.body.querySelectorAll('select,input')) {
        if (host && host.contains(el)) continue;
        const r = el.getBoundingClientRect();
        if (!inZone(r)) continue;
        const t = (el.tagName === 'SELECT' ? (el.selectedOptions[0] || {}).text : el.value) || '';
        if (t.trim()) items.push({ t: t.trim(), r });
      }
      const c = items.find((x) => SHOP_COUNTRY_RE.test(x.t));
      if (c) val.country = c.t;
      const g = items.find((x) => GMT_RE.test(x.t));
      if (g) {
        let best = null;
        for (const x of items) {
          if (x === g || GMT_RE.test(x.t) || SHOP_COUNTRY_RE.test(x.t)) continue;
          if (x.r.bottom > g.r.top + 2 || g.r.top - x.r.bottom > 40) continue; // 必须在时区行上方、且挨得近
          if (x.r.right < g.r.left - 60 || x.r.left > g.r.right) continue;     // 左右要对得上
          if (!best || x.r.bottom > best.r.bottom + 1 || (Math.abs(x.r.bottom - best.r.bottom) <= 1 && x.r.left < best.r.left)) best = x;
        }
        if (best) {
          // 同一行被拆成多个文字块时（比如「包达伦」「PH」），按从左到右拼起来
          val.name = items.filter((x) => Math.abs(x.r.top - best.r.top) < 3 && x.r.right >= g.r.left - 60 && x.r.left <= g.r.right &&
            !GMT_RE.test(x.t) && !SHOP_COUNTRY_RE.test(x.t))
            .sort((a, b) => a.r.left - b.r.left).map((x) => x.t).join(' ').slice(0, 80);
        }
      }
    } catch (e) { /* 读不到就留空 */ }
    shopCache = { at: Date.now(), val };
    return val;
  }
  function updateShopLine() {
    if (!ui) return;
    const s = readShop();
    ui.shop.textContent = '店铺：' + (s.name || '未识别') + (s.country ? ' · ' + s.country : '');
  }

  // ---------------- 主循环 ----------------
  const CARD_WAIT = 3000, CARD_STEP = 300;
  const CARD_BAD = '资料卡和聊天对象不一致，请稍等或刷新';
  let card = null;          // 最近一次读到的资料卡
  let cardSince = 0;        // 当前对话从什么时候开始等资料卡
  let cardTimer = null;
  let manualName = null;    // 「手动选达人名」：{ conv, name }，只用于当前这次对话，不保存
  let curCardKey = '';      // 当前对话的资料卡（名字 + 头像）
  let staleKey = '';        // 聊天已切换、但资料卡还停在这个人上
  const sameAsHeader = (c) => !!(c && c.name && c.header && nameKey(c.header) === nameKey(c.name));
  const cardKeyOf = (c) => (c && c.name ? nameKey(c.name) + '|' + (c.avatar || '') : '');
  // 同一个头像在「达人详情」页保存过、但名字不一样时，以详情页的名字为准
  function detailByAvatar(av) {
    if (!av) return null;
    const hits = Object.values(creatorsCache || {}).filter((d) => d.avatar === av);
    const names = new Set(hits.map((d) => nameKey(d.name)));
    return names.size === 1 ? hits[0] : null; // 多个达人共用同一个头像（默认头像）时不认
  }
  async function detailNameFor(c) {
    const d = detailByAvatar(c.avatar);
    return d ? d.name : c.name;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function retryCard() {
    if (cardTimer) return;
    cardTimer = setTimeout(() => { cardTimer = null; scan(); }, CARD_STEP);
  }

  async function prefill(creator) {
    ui.followers.value = '';
    ui.note.value = '';
    setState('');
    if (!creator) return;
    const records = (await getLocal('records')) || [];
    const rec = records.find((r) => nameKey(r.creatorName) === nameKey(creator) && r.bdName === config.bdName);
    if (rec) {
      ui.followers.value = rec.followers || '';
      ui.note.value = rec.note || '';
      setType(rec.sampleType);
      setState(normOutcome(rec.outcome));
      buffer = rec.messages.slice();
      for (const m of buffer) for (const im of m.images || []) if (im.thumb) thumbCache.set(srcKey(im.src), im.thumb);
    }
  }

  async function scan() {
    if (!contextAlive() || !ui || picking || scanning) return;
    scanning = true;
    try {
      ui.warn.hidden = !isTranslated();
      if (isDetailPage()) return await detailScan();
      ui.chatBox.style.display = '';
      ui.detailBox.style.display = 'none';
      updateShopLine();
      const s = site();
      if (!s.containerSel) return setStatus('① 先点「选择消息区域」，再点一下任意一条聊天消息');
      const c = runState.singleRunning ? (document.querySelector(AUTO_SELECTORS.wheelContent) || document.querySelector(AUTO_SELECTORS.wheelView)) : findBy(s.containerSel, s.containerSig);
      if (!c) return setStatus('当前页面没找到消息区域（没打开聊天，或页面改版了，可重新选择）');
      card = readCard();
      const incoming = extract(c);
      const ck = cardKeyOf(card);
      // 换对话的两个信号：① 右侧资料卡换了人（名字或头像变了）② 聊天内容和之前完全接不上
      if (card.name && ck !== curCardKey) {
        curCardKey = ck;
        staleKey = '';
        bufferCreator = card.name;
        buffer = [];
        manualName = null;
        cardSince = Date.now();
        ui.creator.value = await detailNameFor(card);
        await prefill(ui.creator.value);
      } else if (buffer.length && incoming.length && !merge(buffer, incoming) && !staleKey) {
        // 聊天先换了、资料卡还是上一个人：等资料卡刷新
        // 只有「一条消息都对不上」并且聊天顶部的名字也不是资料卡上这个人时才这样判断
        const seen = new Set(buffer.map(key));
        const shared = incoming.some((m) => seen.has(key(m)));
        if (!shared && !sameAsHeader(card)) {
          staleKey = curCardKey;
          cardSince = Date.now();
        }
        buffer = [];
      }
      if (staleKey && sameAsHeader(card)) staleKey = ''; // 聊天顶部和资料卡是同一个人：不是没刷新
      // 聊天顶部没有名字可核对时，等满 3 秒资料卡仍没变，就当作同一个达人（避免误报）
      if (staleKey && !card.header && Date.now() - cardSince >= CARD_WAIT) staleKey = '';
      const stale = !!staleKey && ck === staleKey;
      const waiting = (!card.name || stale) && Date.now() - cardSince < CARD_WAIT;
      if (waiting) retryCard();
      const ok = !!card.name && !stale;
      profile = ok ? cardProfile(card) : null;
      if (ok && manualName && manualName.conv !== bufferCreator) manualName = null;
      const detected = ui.creator.value.trim();
      const details = creatorsCache || {};
      ui.prof.classList.toggle('bad', !ok && !waiting);
      if (profile) {
        const has = details[nameKey(detected)] || details[nameKey(profile.name)];
        ui.prof.textContent = profileLine(profile) +
          (detected && nameKey(detected) !== nameKey(profile.name) ? `｜按达人详情页的名字记为 ${detected}` : '') +
          (has ? '｜✓ 已有达人详情' : '｜还没采集达人详情（点资料卡「更多信息」打开即可）');
      } else if (waiting) {
        ui.prof.textContent = '正在读取右侧资料卡…';
      } else {
        ui.prof.textContent = !card.name ? '没找到右侧资料卡的达人名字（请确认右侧显示的是「个人主页」）' : CARD_BAD + '（聊天已切换，右侧资料卡还是上一个达人）';
      }
      if (profile && !ui.followers.value) ui.followers.value = statOf(profile, FOLLOW_RE);
      buffer = merge(buffer, incoming) || incoming;
      fillThumbs(buffer);
      setStatus(`已捕获 ${buffer.length} 条消息｜达人：${detected || '未识别（可手动填写）'}（往上滚可加载更早记录）${roleWarning(buffer)}`);
      renderPreview();
    } finally {
      scanning = false;
    }
  }


  // 单人自动采集：所有页面选择器集中于此；消息区域复用手动绑定配置。
  const AUTO_SELECTORS = {
    search: 'input[placeholder="搜索用户"], input[placeholder="Search users"]',
    chatRoom: '[class*="chatRoom-"]',
    topBar: '[class*="chatRoomTopBar-"]',
    headerName: '[class*="uname-"], [class*="nickname-"], [class*="userName-"]',
    wheelContent: '[class*="chatRoom-"] .chatd-scrollView-content',
    wheelView: '[class*="chatRoom-"] .chatd-scrollView',
    loading: '.arco-spin-loading, .arco-spin-loading-layer, [aria-busy="true"], [role="progressbar"]',
    resultText: '[class*="uname-"]',
    contactCard: '[data-e2e="1102f017-9923-1b0c"], [class*="contactCard-"]',
    resultRow: 'ul > *, [role="list"] > *, [role="listitem"], [role="option"], li, [class*="conversation-item"], [class*="conversationItem"], [class*="session-item"], [class*="sessionItem"]',
    endText: '无法提供超过 365 天的消息',
  };
  let autoTarget = '';
  async function autoWait(check, timeout, reason) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (!contextAlive()) throw new Error('插件已更新，请刷新页面（F5）');
      const result = await check();
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve, 180));
    }
    throw new Error(reason);
  }
  const autoVisible = el => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
  const DETAIL_SELECTORS = {
    right: '#workbench-container',
    text: 'button, a, span, div',
    surface: '.arco-modal, .arco-drawer, [role="dialog"]',
    close: '.arco-modal-close-icon, .arco-drawer-close-icon, button[aria-label*="close" i], [class*="closeIcon-"], [class*="close-icon"]',
    mask: '.arco-modal-mask, .arco-drawer-mask',
  };
  const backgroundRequest = type => new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type }, result => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else if (!result?.ok) reject(new Error(result?.reason || '详情标签页操作失败'));
      else resolve(result);
    });
  });
  async function detailReact(el) {
    el.setAttribute('data-bd-detail-target', '');
    try { await mainRequest('BD_DETAIL_REACT', autoTarget, 3000); }
    finally { el.removeAttribute('data-bd-detail-target'); }
  }
  const detailMessage = data => new Promise((resolve, reject) => {
    if (!contextAlive()) return reject(new Error('插件上下文失效'));
    try { chrome.runtime.sendMessage(data, result => {
      const error = chrome.runtime.lastError;
      if (error || !result?.ok) reject(new Error(error?.message || result?.reason || '详情通信失败'));
      else resolve(result);
    }); } catch (error) { reject(error); }
  });
  function waitUntilVisible() {
    if (document.visibilityState === 'visible') return Promise.resolve();
    return new Promise(resolve => {
      const changed = () => {
        if (document.visibilityState === 'visible') {
          document.removeEventListener('visibilitychange', changed); resolve();
        }
      };
      document.addEventListener('visibilitychange', changed);
      changed();
    });
  }
  async function acquireDetail(status) {
    const cname = autoTarget;
    let listener;
    try {
      const im = new URL(location.href);
      const shopRegion = im.searchParams.get('shop_region'), shopId = im.searchParams.get('shop_id');
      if (!shopRegion || !shopId) throw new Error('无法确定当前店铺');
      await detailMessage({ type: 'EXPECT_DETAIL', cname, shopRegion, shopId });
      const done = new Promise(resolve => {
        listener = msg => { if (msg.type === 'DETAIL_DONE' && msg.cname === cname) resolve(msg); };
        chrome.runtime.onMessage.addListener(listener);

      });
      console.log('[BD详情] IM获取详情URL', cname);
      const result = await mainRequest('BD_CAPTURE_DETAIL_URL', cname, 3000);
      const originalUrl = result.url;
      const corrected = new URL(originalUrl);
      corrected.searchParams.set('shop_region', shopRegion);
      corrected.searchParams.set('shop_id', shopId);
      result.url = corrected.href;
      console.log('[BD详情] 原网址', originalUrl, '→ 修正后', result.url);
      const opened = await detailMessage({ type: 'OPEN_DETAIL', cname, url: result.url });
      console.log('[BD详情] IM打开的tabId', opened.tabId);
      console.log('[BD详情] IM等待DETAIL_DONE', cname);
      const completion = await done;
      if (!completion.ok) throw new Error(completion.reason || '详情加载失败');
      creatorsCache = await getLocal('creators') || {};
      console.log('[BD详情] IM详情已保存且标签页已关闭', cname);
      return '';
    } catch (error) {
      await detailMessage({ type: 'DETAIL_TIMEOUT', cname }).catch(e => console.log('[BD详情] 清理失败', e.message));
      console.log('[BD详情]', error.message);
      return '详情获取失败：' + error.message;
    } finally {
      if (listener) chrome.runtime.onMessage.removeListener(listener);
    }
  }
  function mainRequest(type, name, timeout, extra = {}) {
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      const resultType = type === 'BD_INVITE_DRY' ? 'BD_INVITE_DRY_RESULT' : type === 'BD_CAPTURE_DETAIL_URL' ? 'BD_DETAIL_URL' : type === 'BD_DETAIL_REACT' ? 'BD_DETAIL_RESULT' : type === 'BD_CLICK_CONTACT' ? 'BD_CLICK_RESULT' : 'BD_SEARCH_RESULT';
      const cleanup = () => { clearTimeout(timer); window.removeEventListener('message', listener); };
      const listener = event => {
        if (event.source !== window || event.origin !== location.origin || event.data?.type !== resultType || event.data.requestId !== requestId) return;
        cleanup();
        event.data.ok ? resolve(event.data) : reject(new Error(event.data.reason || '主环境操作失败'));
      };
      const timer = setTimeout(() => { cleanup(); reject(new Error('主环境响应超时，请确认已重新加载插件和页面')); }, timeout);
      window.addEventListener('message', listener);
      window.postMessage({ type, name, requestId, ...extra }, location.origin);
    });
  }
  function scrollVisible(el) {
    if (!el || !el.isConnected || el.offsetParent === null || host.contains(el)) return false;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const style = getComputedStyle(n);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    }
    return el.getBoundingClientRect().height > 0;
  }
  function freshWheelTarget() {
    const target = document.querySelector(AUTO_SELECTORS.wheelContent) || document.querySelector(AUTO_SELECTORS.wheelView);
    if (!target?.isConnected) return null;
    const room = target.closest(AUTO_SELECTORS.chatRoom);
    if (!room || host.contains(target)) return null;
    const r = target.getBoundingClientRect(), panel = host.getBoundingClientRect();
    let x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (const [fx, fy] of [[.15,.5],[.15,.25],[.85,.25],[.15,.8],[.85,.8]]) {
      const px = r.left + r.width * fx, py = r.top + r.height * fy;
      if (!(px >= panel.left && px <= panel.right && py >= panel.top && py <= panel.bottom)) { x = px; y = py; break; }
    }
    return { room, c: target, target, x, y };
  }
  function emitWheel(deltaY) {
    const point = freshWheelTarget();
    if (!point) return null;
    point.target.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true,
      clientX: point.x, clientY: point.y }));
    return point;
  }
  function currentTopBarName() {
    const bar = document.querySelector(AUTO_SELECTORS.topBar);
    if (!bar) return '';
    const named = bar.querySelector(AUTO_SELECTORS.headerName);
    if (named?.textContent.trim()) return named.textContent.trim();
    const texts = [...bar.querySelectorAll('*')].filter(el => !el.children.length && el.textContent.trim());
    if (texts.some(el => el.textContent.trim() === autoTarget)) return autoTarget;
    return texts[0]?.textContent.trim() || '';
  }
  async function loadAllHistory() {
    const started = Date.now();
    let round = 0, previous = buffer.length, noGrowth = 0, loadingSince = 0;
    let quietSince = 0, recoveryAt = 0, recoveryCount = 0, reason = '', missingRounds = 0, errorRounds = 0;
    while (true) {
      if (Date.now() - started >= 180000) { reason = '加载超时'; break; }
      if (!contextAlive()) throw new Error('插件已更新，请刷新页面（F5）');
      round++;
      let loading = false, dispatched = false, counted = false;
      let point = null;
      try {
        point = freshWheelTarget();
        if (!point) {
          missingRounds++;
          noGrowth = buffer.length > previous ? 0 : noGrowth + 1;
          previous = buffer.length; counted = true;
          quietSince = 0;
          if (missingRounds >= 2) console.warn('[BD滚动] 连续找不到滚动容器', missingRounds);
          if (missingRounds >= 10) reason = '找不到滚动容器';
          if (!reason) await sleep(400);
          if (reason) break;
          continue;
        }
        missingRounds = 0;
        const headerName = currentTopBarName();
        if (headerName && headerName !== autoTarget) { reason = '会话已切换，停止滚动'; break; }
        await scan();
        point = freshWheelTarget();
        if (!point) { missingRounds++; noGrowth++; await sleep(400); continue; }
        const count = buffer.length, grew = count > previous;
        noGrowth = grew ? 0 : noGrowth + 1;
        previous = count;
        counted = true;
        if (grew) { recoveryAt = 0; quietSince = 0; }
        loading = [...point.room.querySelectorAll(AUTO_SELECTORS.loading)].some(scrollVisible);
        const now = Date.now();
        if (loading) { loadingSince ||= now; quietSince = 0; }
        else { loadingSince = 0; quietSince ||= now; }
        const walker = document.createTreeWalker(point.room, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (scrollVisible(node.parentElement) && /无法提供超过\s*365\s*天的消息|没有更多|已加载全部|以上是全部消息/.test(node.textContent)) {
            reason = '出现历史消息结束提示'; break;
          }
        }
        if (!reason && recoveryAt && !loading && quietSince && now - quietSince >= 4000 && count <= recoveryCount) reason = '回拉重试后连续4秒无加载且消息未增加';
        if (!reason && (!loading || now - loadingSince >= 8000)) {
          if (noGrowth >= 3 && !recoveryAt) {
            point = emitWheel(300); dispatched = !!point;
            await sleep(300);
            if (!contextAlive()) throw new Error('插件上下文已失效');
            point = emitWheel(-1500); dispatched = !!point;
            if (!point) { missingRounds++; quietSince = 0; await sleep(400); continue; }
            recoveryAt = Date.now(); recoveryCount = count; quietSince = 0;
          } else { point = emitWheel(-1500); dispatched = !!point;
            if (!point) { missingRounds++; quietSince = 0; await sleep(400); continue; } }
          if (loading) loadingSince = 0;
        }
        errorRounds = 0;
      } catch (error) {
        errorRounds++;
        if (errorRounds >= 2) console.warn('[BD滚动] 连续异常', errorRounds, error.message);
        if (!counted) {
          noGrowth = buffer.length > previous ? 0 : noGrowth + 1;
          previous = buffer.length;
        }
        if (error.message === '找不到滚动容器') {
          missingRounds++;
          if (missingRounds >= 10) reason = '找不到滚动容器';
        } else missingRounds = 0;
        quietSince = 0;
      } finally {
        console.log('[BD滚动]', `第${round}轮`, '|', point?.target?.className || '(无目标)',
          '| isConnected:', !!point?.target?.isConnected, '| 在chatRoom内:', !!point?.room?.contains(point?.target),
          '| 在面板内:', !!point?.target && host.contains(point.target), '| 加载中(可见):', loading,
          '| 已派发滚轮:', dispatched ? '是' : '否', '| 消息数:', buffer.length, '| 无增长轮数:', noGrowth, '| 已用时:', Date.now() - started);
      }
      if (reason) break;
      await sleep(400);
    }
    reason ||= '加载超时';
    console.log('[BD滚动] 结束 |', reason, '| 最终消息数:', buffer.length, '| 总用时:', Date.now() - started);
    const finalName = currentTopBarName();
    if (reason === '会话已切换，停止滚动' || (finalName && finalName !== autoTarget)) throw new Error('会话已切换，停止滚动');
    if (reason === '找不到滚动容器') throw new Error(reason);
    return reason === '加载超时' ? '加载超时，已保存已加载部分' : '';
  }
  const inviteNormalize = text => String(text || '').replace(/\s+/g, '');
  function invitationMessageText(container) {
    if (!container) return '';
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    const parts = []; let node;
    while ((node = walker.nextNode())) {
      if (!host.contains(node.parentElement) && !/^(SCRIPT|STYLE)$/.test(node.parentElement.tagName)) parts.push(node.textContent);
    }
    return inviteNormalize(parts.join(''));
  }
  function inviteBottomCheck(name) {
    const room = document.querySelector(AUTO_SELECTORS.chatRoom);
    if (!room) throw new Error('未找到输入框');
    const history = room.querySelector('.chatd-scrollView-content');
    const viewport = room.querySelector('.chatd-scrollView') || history;
    const boundary = viewport?.getBoundingClientRect().bottom;
    const texts = [...room.querySelectorAll('*')].filter(el => {
      if (host.contains(el) || history?.contains(el) || el.children.length || !el.getClientRects().length) return false;
      if (el.closest(AUTO_SELECTORS.topBar)) return false;
      const style = getComputedStyle(el), rect = el.getBoundingClientRect();
      return boundary !== undefined && rect.top >= boundary - 2 && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0;
    }).map(el => el.textContent || '');
    const text = inviteNormalize(texts.join(''));
    const rule = text.includes('你每周最多可以向未联系达人发送') ? '每周上限' : text.includes('你已被屏蔽') && text.includes('无法向') ? '已屏蔽' : '无';
    console.log('[BD邀请]', name, '| 底部输入区文字:', text.slice(0,30), '| 命中规则:', rule, '| 结论:', rule === '无' ? '发送' : '跳过');
    return rule === '每周上限' ? '每周次数已达上限' : rule === '已屏蔽' ? '已被屏蔽' : '';
  }
  function setupInvite(root) {
    const box = document.createElement('details');
    box.innerHTML = `<summary>批量邀请（独立模块，默认关闭）</summary>
      <div style="color:#b42318">当前仅开放试运行：只填写并清空，不发送。最多3人。</div>
      <label>邀请名单<textarea class="inviteNames" rows="3"></textarea></label>
      ${[1,2,3].map(n => `<label>消息模板 ${n}<textarea class="inviteTemplate" rows="2" placeholder="支持 {name}"></textarea></label>`).join('')}
      <label>活动标识<input class="inviteCampaign"></label>
      <label>最短间隔（秒）<input class="inviteMin" type="number" value="30" min="1"></label>
      <label>最长间隔（秒）<input class="inviteMax" type="number" value="90" min="1"></label>
      <div>试运行上限3人；正式发送、每日限额将在后续阶段开放。</div>
      <label><input type="checkbox" checked disabled>试运行模式（本阶段不可关闭）</label>
      <button class="invitePreview">生成预览</button><pre class="invitePreviewText" style="white-space:pre-wrap;max-height:200px;overflow:auto"></pre>
      <button class="inviteConfirm" disabled>确认试运行（不发送）</button><button class="inviteStop">立即停止</button>
      <div class="inviteStatus"></div><pre class="inviteResults" style="white-space:pre-wrap"></pre><button class="inviteCopy">复制失败名单</button>`;
    ui.chatBox.appendChild(box);
    const q = selector => box.querySelector(selector);
    let plan = null, results = [];
    const render = () => { q('.inviteResults').textContent = results.map(r => `[${r.kind}] ${r.name} · ${r.reason}`).join('\n'); };
    const snapshot = () => JSON.stringify([q('.inviteNames').value, [...box.querySelectorAll('.inviteTemplate')].map(el => el.value), q('.inviteCampaign').value]);
    box.addEventListener('input', () => { if (!runState.inviteRunning) { plan = null; q('.inviteConfirm').dataset.ready = 'false'; q('.inviteConfirm').disabled = true; } });
    q('.invitePreview').onclick = () => {
      if (runState.inviteRunning) return;
      const names = parseBatch(q('.inviteNames').value).map(row => row.name);
      const templates = [...box.querySelectorAll('.inviteTemplate')].map((el, i) => ({ text: el.value, version: i+1 })).filter(t => t.text.trim());
      if (!names.length || names.length > 3 || !templates.length || !q('.inviteCampaign').value.trim()) { q('.inviteStatus').textContent = '请填写活动标识、1–3个模板和1–3个名字'; return; }
      plan = { snapshot: snapshot(), campaign: q('.inviteCampaign').value.trim(), items: names.map(name => { const t = templates[Math.floor(Math.random()*templates.length)]; return { name, version: t.version, text: t.text.replaceAll('{name}', name) }; }) };
      q('.invitePreviewText').textContent = `共 ${names.length} 人（只填写不发送）\n` + plan.items.map(item => `${item.name} · 模板${item.version}\n${item.text}`).join('\n\n');
      q('.inviteConfirm').dataset.ready = 'true';
      refreshTaskButtons();
    };
    q('.inviteStop').onclick = () => { runState.inviteStop = true; q('.inviteStatus').textContent = '正在停止；当前输入校验将清空草稿后退出'; };
    q('.inviteConfirm').onclick = async () => {
      if (!plan || plan.snapshot !== snapshot() || runState.inviteRunning || runState.batchRunning || runState.singleRunning) return;
      runState.inviteRunning = true; runState.inviteStop = false; results = []; q('.inviteConfirm').dataset.ready = 'false'; refreshTaskButtons();

      try {
        for (const item of plan.items) {
          if (runState.inviteStop || !contextAlive()) break;
          q('.inviteStatus').textContent = '正在试运行（不发送）：' + item.name;

          try {
            const previousText = invitationMessageText(document.querySelector(AUTO_SELECTORS.wheelContent));
            const previousName = document.querySelector(AUTO_SELECTORS.topBar)?.textContent || '';
            await mainRequest('BD_SEARCH_CONTACT', item.name, 20000);
            if (runState.inviteStop) break;
            await mainRequest('BD_CLICK_CONTACT', item.name, 60000);
            if (runState.inviteStop) break;
            let stableText = '', stableSince = Date.now();
            await autoWait(() => {
              const card = readCard();
              const c = document.querySelector(AUTO_SELECTORS.wheelContent);
              const text = invitationMessageText(c);
              if (card.name !== item.name || !c) return false;
              if (text !== stableText) { stableText = text; stableSince = Date.now(); }
              const sameConversation = inviteNormalize(previousName).includes(inviteNormalize(item.name));
              return (sameConversation || text !== previousText) && Date.now() - stableSince >= 500;
            }, 8000, '聊天内容未刷新到目标达人');
            const skipReason = inviteBottomCheck(item.name);
            if (skipReason) { results.push({ ...item, kind:'跳过', reason:skipReason }); continue; }
            await mainRequest('BD_INVITE_DRY', item.name, 10000, { text: item.text });
            results.push({ ...item, kind:'成功', reason:'试运行通过（未发送）' });
          } catch (error) {
            results.push({ ...item, kind:'失败', reason:/聊天输入框不可用|聊天输入框已消失/.test(error.message) ? '未找到输入框' : error.message });
          } finally {
            render();
            await setLocal('bdInviteDryResults', { at: new Date().toISOString(), campaign: plan.campaign, results });
          }
          if (runState.inviteStop) break;
          const min = Math.max(1, Number(q('.inviteMin').value)||30), max = Math.max(min, Number(q('.inviteMax').value)||90);
          const until = Date.now() + (min + Math.random()*(max-min))*1000;
          while (!runState.inviteStop && Date.now()<until && contextAlive()) await sleep(300);
        }
        q('.inviteStatus').textContent = runState.inviteStop ? '试运行已停止（未发送）' : '试运行完成（未发送）';
      } finally { runState.inviteRunning = false; refreshTaskButtons(); }
    };
    q('.inviteCopy').onclick = () => navigator.clipboard.writeText(results.filter(r => r.kind!=='成功').map(r => [r.name,'','',`[${r.kind}] ${r.reason}`].join('\t')).join('\n')).catch(() => toast('复制失败'));
  }
  function refreshTaskButtons() {
    if (!ui?.chatBox) return;
    const busy = runState.singleRunning || runState.batchRunning || runState.inviteRunning;
    for (const button of ui.chatBox.querySelectorAll('.autoStart, .batchStart, .batchResume, .invitePreview, .inviteConfirm')) {
      button.disabled = contextInvalid || busy || (button.classList.contains('inviteConfirm') && button.dataset.ready !== 'true');
      button.title = busy ? '已有任务在运行' : '';
    }
    let hint = ui.chatBox.querySelector('.taskBusyHint');
    if (!hint) { hint = document.createElement('div'); hint.className = 'taskBusyHint'; ui.chatBox.prepend(hint); }
    hint.textContent = busy ? '已有任务在运行' : '';
  }
  let batchState = null, batchControl = '';
  let autoAnnotation = null;
  const cleanBatchCell = value => String(value || '').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[\u00a0\u3000]/g, ' ').trim();
  const parseBatch = value => {
    const seen = new Set(), rows = [];
    for (const line of value.split(/\r?\n/)) {
      const normalized = line.replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[\u00a0\u3000]/g, ' ');
      const columns = (normalized.includes('\t') ? normalized.split('\t') : normalized.trim().split(/ {2,}/)).map(cleanBatchCell);
      const name = columns[0];
      if (!name || seen.has(name)) continue;
      seen.add(name);
      rows.push({ name, original: line, rawType: columns.length >= 3 ? columns[1] : '', rawState: columns.length >= 3 ? columns[2] : columns[1] || '' });
    }
    return rows;
  };
  function batchAnnotation(item, mappingText) {
    const mappings = new Map(mappingText.split(/\r?\n/).map(line => {
      const index = line.indexOf('=');
      return index < 0 ? ['', ''] : [line.slice(0, index).trim(), line.slice(index + 1).trim()];
    }).filter(([key, value]) => key && value));
    const rawType = cleanBatchCell(item.rawType), rawState = cleanBatchCell(item.rawState);
    const typeValue = cleanBatchCell(mappings.get(rawType) || rawType);
    const stateValue = cleanBatchCell(mappings.get(rawState) || rawState);
    let type = SAMPLE_TYPES.includes(typeValue) ? typeValue : '';
    const warnings = [];
    if (item.rawType && !type) warnings.push('合作类型未识别：' + item.rawType);
    if (!type && !item.rawType && item.rawState) {
      const candidates = SAMPLE_TYPES.filter(t => OUTCOMES[t].includes(stateValue));
      type = candidates.length === 1 ? candidates[0] : SAMPLE_TYPES[0];
    }
    type ||= SAMPLE_TYPES[0];
    const state = (!item.rawType || SAMPLE_TYPES.includes(typeValue)) && OUTCOMES[type].includes(stateValue) ? stateValue : '';
    if (item.rawState && !state) warnings.push('状态未识别：' + item.rawState);
    return { type, state, note: warnings.join('；'), hasColumns: !!(item.rawType || item.rawState) };
  }
  const batchKey = () => 'bdBatch:' + HOST;
  function batchRender(root) {
    const state = batchState;
    root.querySelector('.batchCount').textContent = '共 ' + parseBatch(root.querySelector('.batchNames').value).length + ' 个';
    const preview = root.querySelector('.batchParsePreview');
    if (preview) {
      preview.replaceChildren();
      const [defaultType, defaultState] = root.querySelector('.batchDefaultState').value.split('|');
      for (const row of parseBatch(root.querySelector('.batchNames').value).slice(0,5)) {
        const effective = !row.rawState && defaultState ? { ...row, rawType: row.rawType || defaultType, rawState: defaultState } : row;
        const parsed = batchAnnotation(effective, root.querySelector('.batchMapping').value);
        const line = document.createElement('div');
        line.textContent = [row.name, parsed.type, parsed.state || '留空', parsed.note || '识别成功'].join(' | ');
        if (parsed.note) { line.style.color = '#c62828'; line.textContent += ' | 原始文字：' + row.original; }
        preview.appendChild(line);
      }
    }
    if (!state) return;
    const success = state.items.filter(item => item.status === 'success').length;
    const failures = state.items.filter(item => item.status === 'failed');
    const done = success + failures.length;
    root.querySelector('.batchProgress').textContent = `第 ${Math.min(done + (state.current ? 1 : 0), state.items.length)} / 共 ${state.items.length} 个 | ${state.current || ''} | 成功 ${success} | 失败 ${failures.length} | ${state.phase}`;
    root.querySelector('.batchFailures').textContent = state.items.filter(item => item.status === 'failed' || item.warning).map(item => [item.name, item.annotationState || item.rawState || '', [item.reason, item.warning].filter(Boolean).join('；')].join(' · ')).join('\n');
  }
  async function batchPersist(root) {
    batchRender(root);
    if (!await setLocal(batchKey(), batchState)) throw new Error('批量进度保存失败');
  }
  async function runBatch(root, fresh) {
    if (runState.inviteRunning || runState.batchRunning || runState.singleRunning || !contextAlive()) return;
    const limit = Math.max(1, Math.min(1000, Math.floor(Number(root.querySelector('.batchLimit').value) || 100)));
    if (fresh) {
      const names = parseBatch(root.querySelector('.batchNames').value);
      if (!names.length) return;
      const [defaultType, defaultState] = root.querySelector('.batchDefaultState').value.split('|');
      for (const row of names) if (!row.rawState && defaultState) { row.rawType ||= defaultType; row.rawState = defaultState; }
      batchState = { mapping: root.querySelector('.batchMapping').value, items: names.map(row => ({ ...row, status: 'pending', reason: '' })), current: '', phase: '待开始', limit };
    } else if (!batchState) batchState = await getLocal(batchKey());
    if (!batchState) return;
    batchState.limit = limit;
    batchState.mapping = root.querySelector('.batchMapping').value;
    await setLocal('bdBatchMapping', batchState.mapping);
    runState.batchRunning = true; batchControl = '';
    refreshTaskButtons();
    let processed = 0;
    try {
      // 中断时正在执行的名字保持pending，已成功或失败的项目均跳过。
      for (const item of batchState.items) {
        if (item.status !== 'pending') continue;
        if (batchControl || processed >= limit) break;
        batchState.current = item.name; batchState.phase = '运行中';
        await batchPersist(root);
        let result;
        try {
          const annotation = batchAnnotation(item, batchState.mapping);
          item.warning = annotation.note;
          item.annotationType = annotation.hasColumns ? annotation.type : '';
          item.annotationState = annotation.state;
          result = await runSingle(item.name, root.querySelector('.autoStatus'), annotation, true);
        }
        catch (error) { result = { ok: false, reason: error.message }; }
        if (!contextAlive()) return;
        item.status = result?.ok ? 'success' : 'failed';
        item.reason = result?.reason || (result ? '' : '采集未完成');
        processed++;
        batchState.current = '';
        await batchPersist(root);
        if (batchControl || processed >= limit) break;
        if (batchState.items.some(next => next.status === 'pending')) {
          batchState.phase = '间隔等待'; await batchPersist(root);
          const until = Date.now() + 5000 + Math.random() * 7000;
          while (Date.now() < until && !batchControl && contextAlive()) await sleep(Math.min(400, until - Date.now()));
        }
      }
      batchState.phase = batchControl === 'stop' ? '已停止，可继续' : batchControl === 'pause' ? '已暂停' : batchState.items.some(item => item.status === 'pending') ? '已达到本次上限，可继续' : '已完成';
      batchState.current = ''; await batchPersist(root);
    } catch (error) {
      batchState.phase = '暂停：' + error.message; batchRender(root);
    } finally { runState.batchRunning = false; refreshTaskButtons(); }
  }
  function setupBatch(root) {
    const names = root.querySelector('.batchNames');
    names.addEventListener('input', () => batchRender(root));
    root.querySelector('.batchDefaultState').addEventListener('change', () => batchRender(root));
    root.querySelector('.batchMapping').addEventListener('input', () => batchRender(root));
    root.querySelector('.batchStart').onclick = () => runBatch(root, true);
    root.querySelector('.batchResume').onclick = () => runBatch(root, false);
    for (const [selector, command] of [['.batchPause','pause'], ['.batchStop','stop']]) {
      root.querySelector(selector).onclick = () => {
        batchControl = command;
        if (runState.batchRunning && batchState) { batchState.phase = '当前达人完成后' + (command === 'pause' ? '暂停' : '停止'); batchRender(root); }
      };
    }
    root.querySelector('.batchCopy').onclick = async () => {
      const text = (batchState?.items || []).filter(item => item.status === 'failed').map(item => [item.name, item.annotationType || item.rawType || '', item.annotationState || item.rawState || '', item.reason || ''].join('\t')).join('\n');
      try { await navigator.clipboard.writeText(text); toast('已复制失败名单（含类型、状态和原因）'); }
      catch { toast('复制失败，请手动选择失败列表'); }
    };
    getLocal(batchKey()).then(state => {
      if (runState.batchRunning || !state) return;
      batchState = state; batchState.phase = '已恢复进度，点击继续';
      names.value = state.items.map(item => [item.name, item.rawType || '', item.rawState || ''].join('\t')).join('\n');
      root.querySelector('.batchMapping').value = state.mapping || root.querySelector('.batchMapping').value;
      root.querySelector('.batchLimit').value = state.limit || 100;
      batchRender(root);
    });
    getLocal('bdBatchMapping').then(value => { if (value && !runState.batchRunning) root.querySelector('.batchMapping').value = value; });
    root.querySelector('.batchMapping').addEventListener('change', () => setLocal('bdBatchMapping', root.querySelector('.batchMapping').value));
    batchRender(root);
  }
  async function runSingle(name, status, annotation = null, fromBatch = false) {
    if (!contextAlive() || runState.singleRunning || runState.inviteRunning || (runState.batchRunning && !fromBatch)) { status.textContent = '已有任务在运行'; return; }
    autoAnnotation = annotation;
    autoTarget = name.trim();
    if (!autoTarget) { status.textContent = '请输入达人名称'; return; }
    runState.singleRunning = true;
    refreshTaskButtons();
    try {
      if (!config.bdName) throw new Error('请先设置 BD 名字');
      if (!site().containerSel) throw new Error('请先选择消息区域');
      status.textContent = '搜索中…';
      const input = await autoWait(() => [...document.querySelectorAll(AUTO_SELECTORS.search)].find(autoVisible), 10000, '未找到搜索框');
      await mainRequest('BD_SEARCH_CONTACT', autoTarget, 20000);
      status.textContent = '调用 React 打开会话…';
      await mainRequest('BD_CLICK_CONTACT', autoTarget, 60000);
      await autoWait(() => readCard().name === autoTarget, 10000, '右侧资料卡未切换到目标达人');
      buffer = [];
      status.textContent = '加载历史消息…';
      const scrollWarning = await loadAllHistory();
      status.textContent = '获取达人详情…';
      const detailWarning = await acquireDetail(status);
      await waitUntilVisible();
      await sleep(500);
      status.textContent = '保存中…';
      const result = await Promise.race([saveRecord({ automatic: true }), new Promise((_, reject) => setTimeout(() => reject(new Error('保存超时')), 15000))]);
      if (!result?.ok) throw new Error('保存失败，请检查面板提示');
      status.textContent = '完成：' + autoTarget + roleWarning(buffer) + (detailWarning ? '｜' + detailWarning : '') + (scrollWarning ? '｜' + scrollWarning : '');
      return { ok: !detailWarning && !scrollWarning, reason: [detailWarning, scrollWarning].filter(Boolean).join('；') };
    } catch (error) { status.textContent = contextInvalid ? '插件已更新，请刷新页面（F5）' : '失败：' + error.message; return { ok: false, reason: error.message }; }
    finally { runState.singleRunning = false; autoAnnotation = null; refreshTaskButtons(); }
  }

  async function saveRecord(options = {}) {
    const automatic = options.automatic === true;
    if (!config.bdName) return toast('请先点浏览器右上角的插件图标，填写你的名字');
    if (!buffer.length) return toast('还没有捕获到消息');
    if (!automatic && !curState) return toast('请先选择当前状态');
    // 核对资料卡：聊天刚切换、右侧资料卡还没刷新时先等一等，防止把上一个达人的资料存进这段对话
    const conv = curCardKey;
    let c = readCard();
    const staleNow = () => !c.name || (staleKey && cardKeyOf(c) === staleKey && !sameAsHeader(c) && (c.header || Date.now() - cardSince < CARD_WAIT));
    if (c.name && cardKeyOf(c) !== conv) { scan(); return toast('对话刚切换，请稍等一下再保存'); }
    if (staleNow()) {
      toast('正在核对右侧资料卡…', CARD_WAIT);
      const deadline = Math.max(cardSince + CARD_WAIT, Date.now() + CARD_STEP);
      while (staleNow() && Date.now() < deadline) {
        await sleep(CARD_STEP);
        c = readCard();
        if (c.name && cardKeyOf(c) !== conv) { scan(); return toast('资料卡刚刷新，请再点一次保存'); }
      }
      if (staleNow()) {
        return toast('聊天已经切换，但右侧资料卡还是上一个达人，这次没有保存。请刷新页面后再保存', 6000);
      }
    }
    const manual = manualName && manualName.conv === bufferCreator;
    const cardOk = !staleNow();
    if (cardOk && !manual) ui.creator.value = await detailNameFor(c);
    const creator = ui.creator.value.trim();
    if (!creator) return toast('请填写达人名称');
    const cardProf = cardOk ? cardProfile(c) : null;
    if (pending.size) {
      toast('正在生成图片缩略图…', 5000);
      await Promise.race([Promise.all([...pending.values()]), new Promise((r) => setTimeout(r, 6000))]);
      fillThumbs(buffer);
    }
    const region = config.region || guessRegion();
    const records = (await getLocal('records')) || [];
    const i = records.findIndex((r) => nameKey(r.creatorName) === nameKey(creator) && r.bdName === config.bdName);
    const old = i >= 0 ? records[i] : null;
    const now = new Date().toISOString();
    const outcome = automatic ? (autoAnnotation ? autoAnnotation.state : '待判断') : curState;
    const sampleType = automatic ? (autoAnnotation?.type || SAMPLE_TYPES[0]) : curType;
    const shop = readShop(true);
    const shopName = shop.name || (old && old.shopName) || '';
    const shopCountry = shop.country || (old && old.shopCountry) || '';
    let messages = buffer.slice();
    let added = messages.length;
    if (old) {
      const m = merge(old.messages, buffer);
      if (m) messages = m;
      else {
        // 对不上位置时：保留旧记录，只追加旧记录里没有的消息，避免重复
        const seen = new Set(old.messages.map(key));
        messages = old.messages.concat(buffer.filter((x) => !seen.has(key(x))));
      }
      added = messages.length - old.messages.length;
      const thumbsBefore = old.messages.reduce((n, x) => n + (x.images || []).filter((y) => y.thumb).length, 0);
      fillThumbs(messages);
      const thumbsAfter = messages.reduce((n, x) => n + (x.images || []).filter((y) => y.thumb).length, 0);
      const same = JSON.stringify(old.creatorDetail || null) === JSON.stringify((creatorsCache || {})[nameKey(creator)] || old.creatorDetail || null) && added === 0 && thumbsAfter === thumbsBefore &&
        old.outcome === outcome && (old.sampleType || '') === sampleType &&
        (old.shopName || '') === shopName && (old.shopCountry || '') === shopCountry && (old.note || '') === (automatic ? (autoAnnotation?.note || '') : ui.note.value.trim()) && (old.followers || '') === ui.followers.value.trim() &&
        JSON.stringify(old.profile || null) === JSON.stringify(cardProf || old.profile || null);
      if (same) {
        buffer = messages;
        toast('内容没有变化，不用重复保存');
        return { ok: true, id: old.id };
      }
    }
    fillThumbs(messages);
    // 资料卡不一致时，这次不写资料卡字段（保留旧记录里的）
    const prof = cardProf || (old && old.profile) || { name: creator, handle: '', tags: [], tagsShown: [], location: '', stats: {} };
    const imgTotal = messages.reduce((n, m) => n + (m.images ? m.images.length : 0), 0);
    const imgDone = messages.reduce((n, m) => n + (m.images ? m.images.filter((x) => x.thumb).length : 0), 0);
    const rec = {
      id: old ? old.id : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      bdName: config.bdName,
      region,
      shopName,
      shopCountry,
      creatorName: creator,
      profile: prof,
      followers: ui.followers.value.trim(),
      sampleType,
      outcome,
      note: automatic ? (autoAnnotation?.note || '') : ui.note.value.trim(),
      creatorDetail: (creatorsCache || {})[nameKey(creator)] || old?.creatorDetail || null,
      tags: [...new Set([...(old?.tags || []), ...(automatic ? ['自动采集'] : [])])],
      translated: c.translated, // 采集时是否开着网页翻译
      outcomeHistory: old && old.outcomeHistory ? old.outcomeHistory.slice() : [],
      pageUrl: location.href,
      createdAt: old ? old.createdAt : now,
      updatedAt: now,
      messageCount: messages.length,
      messages,
    };
    const last = rec.outcomeHistory[rec.outcomeHistory.length - 1];
    if (!last || last.outcome !== outcome || normType(last.sampleType) !== sampleType) rec.outcomeHistory.push({ sampleType, outcome, at: now });
    if (i >= 0) records[i] = rec; else records.push(rec);
    const stored = await setLocal('records', records);
    if (!stored) return;
    buffer = messages;
    if (automatic) return { ok: true, id: rec.id };
    toast(`已保存：${creator}（${old ? `新增 ${added} 条，共 ` : ''}${messages.length} 条消息${imgTotal ? `，图片 ${imgDone}/${imgTotal}` : ''}，${sampleType} · ${outcome}）` +
      (cardOk ? '' : `｜${CARD_BAD}，这次没有写入资料卡`) + (c.translated ? '｜开着网页翻译，请关闭后再采集' : ''), cardOk ? 3500 : 6000);
  }

  // ---------------- 选择元素 ----------------
  function flash(el) {
    const r = el.getBoundingClientRect();
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;` +
      'border:3px solid #22c55e;background:rgba(34,197,94,.12);z-index:2147483645;pointer-events:none;border-radius:6px;';
    document.documentElement.appendChild(d);
    setTimeout(() => d.remove(), 1500);
  }

  function startPick(kind) {
    picking = true;
    const ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483645;border:2px solid #fe2c55;' +
      'background:rgba(254,44,85,.08);border-radius:4px;';
    document.documentElement.appendChild(ov);
    toast(kind === 'container' ? '点击任意一条聊天消息（Esc 取消）' : '点击右侧资料卡里头像下方的达人名字（Esc 取消）', 5000);
    const inPanel = (e) => e.composedPath().includes(host);
    const move = (e) => {
      if (inPanel(e)) return;
      const r = e.target.getBoundingClientRect();
      Object.assign(ov.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    };
    const block = (e) => { if (!inPanel(e)) { e.preventDefault(); e.stopPropagation(); } };
    const click = (e) => {
      if (inPanel(e)) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      done();
      onPicked(kind, e.target);
    };
    const keyh = (e) => { if (e.key === 'Escape') { done(); toast('已取消'); } };
    const BLOCKED = ['mousedown', 'mouseup', 'pointerdown', 'pointerup'];
    function done() {
      picking = false;
      ov.remove();
      document.removeEventListener('mousemove', move, true);
      BLOCKED.forEach((t) => document.removeEventListener(t, block, true));
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', keyh, true);
    }
    document.addEventListener('mousemove', move, true);
    BLOCKED.forEach((t) => document.addEventListener(t, block, true));
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', keyh, true);
  }

  async function onPicked(kind, el) {
    const s = site();
    if (kind === 'container') {
      const c = findMessageContainer(el);
      if (!c) return toast('没找到消息列表，请点在消息气泡上再试');
      s.containerSel = cssPath(c);
      s.containerSig = classSig(c);
      flash(c);
      toast(`已绑定消息区域，识别到 ${extract(c).length} 条。请看下方预览，确认「我 / 达人」是否正确`, 6000);
    } else {
      // 只用于当前这次对话，不永久保存；切换对话后自动作废
      const name = (el.innerText || '').trim().split('\n')[0].slice(0, 80);
      if (!name) return toast('这个位置没有文字，请点在达人名字上');
      flash(el);
      manualName = { conv: bufferCreator, name };
      ui.creator.value = name;
      return toast('已手动指定达人名：' + name + '（只用于这次对话，不会保存）', 4000);
    }
    await saveConfig();
    bufferCreator = null;
    scan();
  }

  // ---------------- 面板 UI ----------------
  function setStatus(t) { if (ui) ui.status.textContent = contextInvalid ? '插件已更新，请刷新页面（F5）' : t; }

  let toastTimer = null;
  function toast(t, ms = 2500) {
    if (!ui) return;
    ui.toast.textContent = t;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms);
  }

  function renderPreview() {
    const list = ui.preview;
    list.textContent = '';
    for (const m of buffer.slice(-6)) {
      const d = document.createElement('div');
      d.className = 'msg ' + m.sender;
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = SENDER_LABEL[m.sender];
      const tx = document.createElement('span');
      tx.textContent = m.text.length > 80 ? m.text.slice(0, 80) + '…' : m.text;
      d.append(tag, tx);
      if (m.images && m.images.length) {
        const ok = m.images.filter((x) => x.thumb).length;
        const im = document.createElement('span');
        im.className = 'img';
        im.textContent = ok === m.images.length ? ` 🖼 ${ok} 张已存缩略图` : ` 🖼 缩略图 ${ok}/${m.images.length}`;
        d.appendChild(im);
      }
      list.appendChild(d);
    }
  }

  function updateWho() {
    if (!ui) return;
    const r = config.region || guessRegion();
    ui.who.textContent = (config.bdName || '未设置姓名') + (r ? ' · ' + (REGIONS[r] || r) : '');
    ui.swap.checked = !!site().swap;
  }

  // ---------------- 面板拖动：按住黑色标题栏拖到任意位置，位置会记住 ----------------
  function clampPos(x, y) {
    const r = host.getBoundingClientRect();
    const maxX = Math.max(0, window.innerWidth - Math.min(r.width || 290, window.innerWidth));
    const maxY = Math.max(0, window.innerHeight - 40); // 至少留出标题栏
    return { x: Math.min(Math.max(0, x), maxX), y: Math.min(Math.max(0, y), maxY) };
  }
  function placeAt(x, y) {
    const p = clampPos(x, y);
    Object.assign(host.style, { left: p.x + 'px', top: p.y + 'px', right: 'auto', bottom: 'auto' });
    return p;
  }
  function applySavedPos() {
    const pos = config.panelPos;
    if (pos && typeof pos.x === 'number') placeAt(pos.x, pos.y);
    fitInView();
  }
  // 展开后如果面板下半截超出屏幕，就整体往上挪，保证完整显示；收起后回到原来拖到的位置
  // extra：面板下方还要额外留出的高度（打开状态下拉时传入下拉列表需要的空间）
  function fitInView(extra = 0) {
    const pos = config.panelPos;
    const hasPos = pos && typeof pos.x === 'number';
    if (!hasPos && extra <= 0) return; // 默认贴在右下角，本来就不会超出
    const r = host.getBoundingClientRect();
    const x = Math.min(Math.max(0, hasPos ? pos.x : r.left), Math.max(0, window.innerWidth - r.width - 4));
    const y = Math.min(Math.max(0, hasPos ? pos.y : r.top), Math.max(0, window.innerHeight - r.height - 8 - Math.max(0, extra)));
    Object.assign(host.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto' });
  }
  // 关闭下拉后回到原来的位置
  function restorePos() {
    if (config.panelPos && typeof config.panelPos.x === 'number') applySavedPos();
    else Object.assign(host.style, { left: 'auto', top: 'auto', right: '16px', bottom: '16px' });
  }
  function enableDrag(handle) {
    let start = null;
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return; // 点「—」按钮不算拖动
      toggleStates(false);
      const r = host.getBoundingClientRect();
      start = { px: e.clientX, py: e.clientY, x: r.left, y: r.top, moved: false };
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.px, dy = e.clientY - start.py;
      if (!start.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      start.moved = true;
      placeAt(start.x + dx, start.y + dy);
    });
    const end = (e) => {
      if (!start) return;
      if (start.moved) {
        const r = host.getBoundingClientRect();
        config.panelPos = { x: Math.round(r.left), y: Math.round(r.top) };
        saveConfig();
        fitInView(); // 最小化时也有状态和保存按钮，松手后别让它们留在屏幕外
      }
      start = null;
      try { handle.releasePointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    // 双击标题栏：回到右下角默认位置
    handle.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      delete config.panelPos;
      saveConfig();
      Object.assign(host.style, { left: 'auto', top: 'auto', right: '16px', bottom: '16px' });
    });
    applySavedPos();
    // 窗口大小变化、面板内容变多时，别让面板跑到屏幕外
    window.addEventListener('resize', () => { toggleStates(false); applySavedPos(); });
    if (window.ResizeObserver) new ResizeObserver(() => { if (!lifted) fitInView(); }).observe(host);
  }

  function buildPanel() {
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646;';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `
<style>
  :host{--hd-bg:#161823;--hd-bg-min:#ce18ef;--tab-bg:#eef0f3;--tab-bg-hover:#e1e4e8;--tab-line:#dcdfe4}
  *{box-sizing:border-box;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
  .panel{width:290px;background:#fff;color:#1f2329;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.18);font-size:13px;overflow:hidden;border:1px solid #eee}
  .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--hd-bg);color:#fff;cursor:move;user-select:none}
  .collapsed .hd{background:var(--hd-bg-min)}
  .hd .min{cursor:pointer}
  .hd b{font-size:13px}.who{flex:1;font-size:11px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hd button{background:none;border:0;color:#fff;cursor:pointer;font-size:14px;padding:0 4px}
  .bd{padding:10px 12px;display:flex;flex-direction:column;gap:8px;max-height:70vh;overflow:auto}
  /* 最小化：只留标题栏 + 状态分页和下拉 + 保存按钮 */
  .collapsed .bd > :not(.chatBox){display:none}
  .collapsed .chatBox > :not(.stateBox):not(.save){display:none}
  .chatBox{display:flex;flex-direction:column;gap:8px}
  .tabs{display:flex;gap:2px;padding:0 2px;position:relative;z-index:1}
  .tab{flex:1;padding:6px 0;border:1px solid transparent;border-bottom:0;border-radius:8px 8px 0 0;background:var(--tab-bg);color:#8a8f99;font-size:12px;cursor:pointer;margin-bottom:-1px}
  .tab:hover{background:var(--tab-bg-hover);color:#4e5562}
  .tab.on{background:#fff;color:#1f2329;font-weight:600;border-color:var(--tab-line);padding-bottom:7px}
  .tabBody{border:1px solid var(--tab-line);border-radius:0 0 8px 8px;padding:8px;background:#fff}
  .lab{font-size:12px;color:#646a73;margin-bottom:-4px}
  .sel{display:flex;justify-content:space-between;align-items:center;width:100%;border:1px solid #dcdfe4;border-radius:6px;padding:6px 8px;font-size:13px;background:#fff;color:#1f2329;cursor:pointer;text-align:left}
  .sel.empty{color:#a0a4aa}.sel:hover,.sel.open{border-color:#fe2c55}
  .sel i{font-style:normal;font-size:10px;color:#8a8f99;transition:transform .15s}.sel.open i{transform:rotate(180deg)}
  .states{position:fixed;z-index:3;background:#fff;border:1px solid #dcdfe4;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,.12)}
  .states.up{box-shadow:0 -4px 12px rgba(0,0,0,.12)}
  .states[hidden]{display:none}
  .states div{padding:6px 10px;font-size:13px;cursor:pointer}
  .states div:hover{background:#fff1f3}
  .states div.on{color:#fe2c55;font-weight:600}
  .states div.on::after{content:' ✓'}
  .status{font-size:12px;color:#646a73;background:#f5f6f7;padding:6px 8px;border-radius:6px;line-height:1.5}
  .status .shop{font-size:11px;color:#8a8f99;margin-top:2px;word-break:break-all}
  .row{display:flex;gap:6px}
  button.b{flex:1;padding:6px 0;border:1px solid #dcdfe4;background:#fff;border-radius:6px;cursor:pointer;font-size:12px}
  button.b:hover{border-color:#fe2c55;color:#fe2c55}
  button.primary{background:#fe2c55;color:#fff;border:0;padding:8px 0;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600}
  label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#646a73}
  input,select,textarea{border:1px solid #dcdfe4;border-radius:6px;padding:5px 7px;font-size:13px;color:#1f2329;outline:none;resize:vertical}
  input:focus,select:focus,textarea:focus{border-color:#fe2c55}
  label.chk{flex-direction:row;align-items:center;gap:6px}
  .preview{display:flex;flex-direction:column;gap:4px;border-top:1px dashed #e5e6eb;padding-top:8px}
  .msg{font-size:12px;line-height:1.4;padding:4px 6px;border-radius:6px;background:#f5f6f7;word-break:break-word}
  .msg.bd{background:#ffe8ec}.msg.system{background:none;color:#a0a4aa;text-align:center}
  .tag{font-weight:600;margin-right:4px}
  .img{color:#22a55e;font-size:11px}
  .prof{font-size:12px;color:#1f2329;background:#fff7e6;border:1px solid #ffe7ba;padding:6px 8px;border-radius:6px;line-height:1.5;word-break:break-all}
  .prof.bad{color:#cf1322;background:#fff1f0;border-color:#ffa39e;font-weight:600}
  .warn{background:#fffbe6;color:#ad6800;border-bottom:1px solid #ffe58f;padding:6px 12px;font-size:12px;font-weight:600}
  .warn[hidden]{display:none}
  .toast{position:absolute;left:12px;right:12px;bottom:calc(100% + 8px);background:#161823;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;opacity:0;transition:opacity .2s;pointer-events:none;line-height:1.5}
  .toast.show{opacity:1}
  .wrap{position:relative}
</style>
<div class="wrap">
  <div class="toast"></div>
  <div class="panel">
    <div class="hd"><b>BD话术采集</b><span class="who"></span><button class="min" title="收起/展开">—</button></div>
    <div class="warn" hidden>⚠ 请关闭网页翻译后再采集（达人名字也会被翻译）</div>
    <div class="bd">
      <div class="status"><div class="stTxt">加载中…</div><div class="shop">店铺：未识别</div></div>
      <div class="detailBox" style="display:none">
        <div class="prof detailInfo">读取中…</div>
        <button class="primary saveDetail" style="width:100%;margin-top:8px">重新读取并保存达人详情</button>
      </div>
      <div class="chatBox"><div class="tip">批量运行中请不要操作浏览器，标签页会自动切换</div><label>单人自动采集（测试）<input class="autoName" placeholder="精确达人用户名"></label><button class="autoStart">开始单人采集</button><div class="autoStatus"></div>
      <label>批量名单<textarea class="batchNames" rows="5" placeholder="每行一个达人名"></textarea></label>
      <div class="batchCount">共 0 个</div><div class="batchParsePreview" style="font-size:12px;white-space:pre-wrap"></div>
      <label>本批状态（仅补充名单中未填写状态的行）<select class="batchDefaultState"><option value="">不指定</option>${SAMPLE_TYPES.map(type => `<optgroup label="${type}">${OUTCOMES[type].map(outcome => `<option value="${type}|${outcome}">${outcome}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <details><summary>映射表（WPS写法=插件选项）</summary>
      <div class="tip">两列：名字＋状态；三列：名字＋合作类型＋状态。重复名字保留第一行。映射每行一条，使用等号。</div>
      <label>映射表<textarea class="batchMapping" rows="5">已返=已返款</textarea></label>
      <div class="tip">${SAMPLE_TYPES.map(type => type + '：' + OUTCOMES[type].join('、')).join('<br>')}</div></details>
      <label>每次运行数量上限<input class="batchLimit" type="number" min="1" max="1000" value="100"></label>
      <div class="row"><button class="batchStart">开始批量</button><button class="batchPause">暂停</button><button class="batchResume">继续</button><button class="batchStop">停止</button></div>
      <div class="batchProgress"></div><div class="tip">暂停和停止在当前达人完成后生效；失败项目可复制后重新开始。</div>
      <pre class="batchFailures" style="white-space:pre-wrap;max-height:120px;overflow:auto"></pre><button class="batchCopy">复制失败名单</button>
      <div class="row">
        <button class="b" data-act="container">选择消息区域</button>
        <button class="b" data-act="name">手动选达人名</button>
      </div>
      <label>达人名称<input class="creator" placeholder="自动识别，也可手动填写"></label>
      <div class="prof">未识别到达人资料卡</div>
      <label>粉丝量<input class="followers" placeholder="选填，如 12万"></label>
      <div class="lab">当前状态</div>
      <div class="stateBox">
        <div class="tabs">${SAMPLE_TYPES.map((t) => `<button type="button" class="tab" data-t="${t}">${t}</button>`).join('')}</div>
        <div class="tabBody">
          <button type="button" class="sel empty">请选择当前状态<i>▼</i></button>
          <div class="states" hidden></div>
        </div>
      </div>
      <label>关键条件 / 备注<textarea class="note" rows="2" placeholder="佣金比例、寄样、坑位费、档期等"></textarea></label>
      <label class="chk"><input type="checkbox" class="swap">识别反了（把「我」和「达人」对调）</label>
      <button class="primary save">保存这段对话</button>
      <div class="preview"></div>
      </div>
    </div>
  </div>
</div>`;
    const q = (s) => root.querySelector(s);
    ui = {
      panel: q('.panel'), who: q('.who'), status: q('.stTxt'), shop: q('.status .shop'), toast: q('.toast'),
      bd: q('.bd'), tabs: Array.from(root.querySelectorAll('.tab')),
      creator: q('.creator'), followers: q('.followers'), states: q('.states'), stateBtn: q('.sel'),
      note: q('.note'), swap: q('.swap'), preview: q('.preview'), prof: q('.chatBox .prof'),
      chatBox: q('.chatBox'), detailBox: q('.detailBox'), detailInfo: q('.detailInfo'), warn: q('.warn'),
    };
    q('.saveDetail').onclick = async () => {
      const d = readDetail();
      if (!d) return toast('没读到达人信息，请等页面加载完');
      const saved = await saveDetail(d, true);
      ui.detailInfo.textContent = detailLine(saved);
    };
    if (config.collapsed) ui.panel.classList.add('collapsed');
    q('.min').onclick = () => {
      toggleStates(false);
      config.collapsed = !ui.panel.classList.toggle('collapsed') ? false : true;
      saveConfig();
      applySavedPos(); // 收起：回到拖放的位置；展开：完整显示在屏幕内
    };
    root.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => startPick(b.dataset.act)));
    q('.save').onclick = () => saveRecord();
    q('.autoStart').onclick = () => { if (!runState.batchRunning && !runState.inviteRunning) runSingle(q('.autoName').value, q('.autoStatus')); };
    setupBatch(root);
    setupInvite(root);
    refreshTaskButtons();
    ui.stateBtn.onclick = () => toggleStates();
    ui.tabs.forEach((b) => (b.onclick = () => { if (b.dataset.t !== curType) setType(b.dataset.t); }));
    setType(curType);
    ui.bd.addEventListener('scroll', () => toggleStates(false));
    ui.states.onclick = (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      setState(b.dataset.v);
      toggleStates(false);
    };
    root.addEventListener('click', (e) => {
      if (!e.composedPath().some((n) => n === ui.stateBtn || n === ui.states)) toggleStates(false);
    });
    document.addEventListener('click', (e) => { if (!e.composedPath().includes(host)) toggleStates(false); }, true);
    ui.swap.onchange = async () => {
      site().swap = ui.swap.checked;
      await saveConfig();
      buffer = buffer.map((m) => (m.sender === 'system' ? m : { ...m, sender: m.sender === 'bd' ? 'creator' : 'bd' }));
      renderPreview();
    };
    // 防止在面板里打字时触发后台页面的快捷键
    // 面板里的点击、输入不传给后台页面，免得页面抢走焦点或误触发快捷键
    ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'click', 'focusin', 'focusout', 'wheel']
      .forEach((t) => root.addEventListener(t, (e) => e.stopPropagation()));
    document.documentElement.appendChild(host);
    enableDrag(q('.hd'));
    updateWho();
  }

  async function init() {
    config = Object.assign({ bdName: '', region: '', sites: {}, collapsed: false }, (await getLocal('config')) || {});
    // 旧版本「手动选达人名」永久保存的元素：作废（经常指向错的位置）
    let cleaned = false;
    for (const s of Object.values(config.sites || {})) {
      if (s.profileSel || s.profileSig) { delete s.profileSel; delete s.profileSig; cleaned = true; }
    }
    if (cleaned) await saveConfig();
    buildPanel();
    creatorsCache = (await getLocal('creators')) || {};
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local') return;
      if (ch.config && ch.config.newValue) {
        config = Object.assign(config, ch.config.newValue);
        updateWho();
      }
      if (ch.creators) creatorsCache = ch.creators.newValue || {};
    });
    // 只在页面内容有变化时才扫描（而不是一直定时扫整页），标签页在后台时完全不扫描
    let dirty = true, timer = null, lastRun = 0;
    const kick = (delay) => {
      if (!contextAlive() || timer) return;
      timer = setTimeout(() => { timer = null; run(); }, delay);
    };
    const run = () => {
      if (!contextAlive() || document.hidden) return;
      if (!isDetailPage() && !dirty && Date.now() - lastRun < 15000) return;
      dirty = false;
      lastRun = Date.now();
      scan();
    };
    const scanObserver = new MutationObserver(() => { if (!contextAlive()) return; dirty = true; kick(700); });
    contextObservers.add(scanObserver);
    scanObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { dirty = true; kick(300); } });
    window.addEventListener('scroll', () => { dirty = true; kick(500); }, true);
    setInterval(run, 4000);
    scan();
  }

  init();
})();

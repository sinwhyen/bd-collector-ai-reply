(() => {
  'use strict';
  const HOST = location.hostname;
  // 只在商家后台 / 达人联盟页面运行，避免出现在 TikTok 主站
  if (window.top !== window || window.__bdcLoaded) return;
  if (!/(seller|affiliate|partner)/i.test(HOST)) return;
  window.__bdcLoaded = true;
  const CONTENT_BUILD='0.9.160-current-turn';
  console.info('[BD版本]',{runtimeVersion:chrome.runtime.getManifest().version,contentBuild:CONTENT_BUILD});
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{if(m?.type==='BD_BUILD_PROBE'){reply({ok:true,version:'0.9.160',contentBuild:CONTENT_BUILD});return;}if(m?.type==='BD_DETAIL_QUAL_STOP'){qualificationReaderStopped=true;reply({ok:true});return;}if(m?.type==='BD_QUAL_PAGE_LOCATION'){console.log('[BD资质]',{阶段:'后台页最终位置',方式:m.method,耗时Ms:m.elapsedMs,...m.data});reply({ok:true});return;}if(m?.type==='BD_QUAL_DIAGNOSTIC'){console.log('[BD资质]',{阶段:'区块诊断（来自详情页）',方式:m.method,耗时Ms:m.elapsedMs,...m.diagnostic});reply({ok:true});return;}if(m?.type==='BD_DETAIL_QUAL_TICK'&&sender.id===chrome.runtime.id&&/\/affiliate\/creator\/detail$/.test(location.pathname)){void detailScan();reply({ok:true});}});

  // 合作类型 → 各自的状态选项

  const { SAMPLE_TYPES, OUTCOMES } = globalThis.BDC_STATUS_CONFIG;
  // 旧版状态名 → 新状态名（映射不到的保留原值）
  const LEGACY_OUTCOME = { '选品到购物车': '购物车选品', '五星好评': '已好评', '已注册': '本月已注册', '沟通买样返款': '破冰' };
  const normType = (t) => (SAMPLE_TYPES.includes(t) ? t : '买样返款'); // 旧记录没有 sampleType，当作买样返款
  const normOutcome = (o) => LEGACY_OUTCOME[o] || o || '';
  const REGIONS = { th: '泰国', vn: '越南', id: '印尼', my: '马来西亚', ph: '菲律宾', sg: '新加坡' };
  const SENDER_LABEL = { bd: '我', creator: '达人', system: '系统', unknown: '未识别' };

  const runState = { batchRunning: false, inviteRunning: false, singleRunning: false, inviteStop: false };
  let taskEpoch = 0, taskDraining = 0, taskAcquiring = false;
  let leaseToken = null, leaseShop = null, leaseHeartbeat = null, leaseView = { owner: null, heldBySelf: false }, leaseError = '';
  let inviteButtonRefresh = null;
  let availableUpdate=null;
  function renderUpdateBanner(){
    const banner=host?.shadowRoot?.querySelector('.updateBanner');if(!banner)return;
    const busy=runState.singleRunning||runState.batchRunning||runState.inviteRunning||taskDraining||taskAcquiring||leaseView.anyRunning!==false;
    banner.hidden=!availableUpdate||!!busy;
    if(availableUpdate)banner.querySelector('.updateText').textContent='有新版本 '+availableUpdate.version+'：'+availableUpdate.notes+'，请双击桌面上的「更新BD插件」，然后点「重新加载插件」';
  }
  async function refreshUpdateInfo(force=false){
    if(!contextAlive())return;
    try{const result=await chrome.runtime.sendMessage({type:'BD_UPDATE_STATUS',force});if(result?.ok){availableUpdate=result.info;if(result.busy)leaseView.anyRunning=true;renderUpdateBanner();}}catch{}
  }
  let config = { bdName: '', region: '', sites: {}, collapsed: false };
  let buffer = [];          // 当前对话已累计捕获的消息
  let bufferCreator = null; // 当前对话对应的达人
  let ui = null, host = null, picking = false, scanning = false;
  const replyPanels = new Set();
  let pagePanelUsed = false;
  let passiveReadKey = '';
  const chatRoute = () => /^\/(?:affiliate|seller)\/im(?:\/|$)/.test(location.pathname);
  const pagePanelActive = () => pagePanelUsed && !config.panelHidden && !config.collapsed;
  const replyPanelActive = () => replyPanels.size > 0 || (pagePanelActive() && config.replyOpen !== false);
  const needsQualification = () => chatRoute() && (replyPanelActive() || runState.autoReplyRunning) && document.visibilityState === 'visible';
  function needsPageScan() {
    if (chatRoute()) return pagePanelActive() || replyPanels.size > 0 || runState.autoReplyRunning ||
      runState.singleRunning || runState.batchRunning || runState.inviteRunning;
    return isDetailPage();
  }
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== 'bd-reply-panel' || port.sender?.id !== chrome.runtime.id ||
        port.sender.url !== chrome.runtime.getURL('sidepanel.html')) return;
    replyPanels.add(port);
    port.onDisconnect.addListener(() => {
      replyPanels.delete(port);
      if (!replyPanelActive()) passiveReadKey = '';
    });
    if (chatRoute() && document.visibilityState === 'visible') void scan();
  });
  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (msg?.type === 'BD_QUAL_STILL_NEEDED' && sender.id === chrome.runtime.id)
      respond({needed: !!needsQualification() && nameKey(qualificationIdentity().name) === nameKey(msg.cname)});
  });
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
      inviteButtonRefresh?.();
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

  // Pending sample cards are incoming requests. Their buttons are seller actions.
  function applicationElements(container) {
    const cards = new Set();
    const products = new Set();
    const parents = new Set();
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const badge = /^(?:免费样品|免費樣品|free samples?)$/i.test(node.nodeValue.trim());
      if (!badge && !/^(?:拒绝|拒絕|reject|decline)$/i.test(node.nodeValue.trim())) continue;
      for (let el = node.parentElement; el && el !== container; el = el.parentElement) {
        if (badge && !String(el.innerText||'').trim().startsWith(node.nodeValue.trim())) break;
        if (!(badge ? BDC_CREATOR_INTENT.sampleProductCard(el.innerText) : BDC_CREATOR_INTENT.applicationCard(el.innerText))) continue;
        // Some layouts render the badge/IDs and the thumbnail strip as siblings.
        // Group only prices and images with the card, never the next chat bubble.
        if (badge) {
          while (el.parentElement && el.parentElement !== container) {
            const siblings=[...el.parentElement.children].filter(child=>child!==el);
            const prices=siblings.map(child=>(child.innerText||'').trim()).join(' ');
            if (!siblings.some(child=>child.matches('img') || child.querySelector('img')) ||
                !/^[\d\s.,₱฿₫$€¥]*(?:(?:PHP|THB|VND|MYR|RM)[\d\s.,₱฿₫$€¥]*)*$/i.test(prices)) break;
            el=el.parentElement;
          }
        }
        cards.add(el);
        if (badge) products.add(el);
        for (let parent = el.parentElement; parent; parent = parent.parentElement) {
          parents.add(parent);
          if (parent === container) break;
        }
        break;
      }
    }
    return { cards, products, parents };
  }

  function rowsRoot(c, cards) {
    let r = c;
    // Stop before descending into a single message's inline content.
    for (let depth=0; depth<12 && r.children.length===1; depth++) {
      const child=r.children[0];
      if (cards?.has(child)) break;
      const directText=Array.from(child.childNodes||[]).some(n=>n.nodeType===3&&String(n.nodeValue||'').trim());
      if (!child.children.length || directText || child.matches?.('p,span,img,video')) break;
      r=child;
    }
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

  function collectRows(root, depth = 0, applications) {
    const out = [];
    if (!root.children.length) return hasText(root) ? [root] : [];
    for (const ch of root.children) {
      if (!hasText(ch)) continue;
      const kids = Array.from(ch.children).filter(hasText);
      if (applications?.cards.has(ch)) out.push(ch);
      else if (applications?.parents.has(ch) || depth < 2 && kids.length >= 4 && isVerticalStack(kids)) out.push(...collectRows(ch, depth + 1, applications));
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

  // ---------------- 网页翻译：读原文 ----------------
  // main-world.js 在网页翻译换掉文字时把原文记在 data-bd-orig 上（或从 React 数据补上）。
  // origOf(el)：el 的 innerText，被翻译的部分换回原文；有译文却没记到原文时返回 null
  const ORIG = 'data-bd-orig';
  const topOrig = (el) => [...el.querySelectorAll(`[${ORIG}]`)].filter((t) => !t.parentElement.closest(`[${ORIG}]`));
  const untranslatedFonts = (el) => [...el.getElementsByTagName('font')].filter((f) => !f.parentElement.closest('font') && !f.closest(`[${ORIG}]`) && !f.querySelector(`[${ORIG}]`));
  function origOf(el) {
    const shown = el.innerText || '';
    if (el.hasAttribute(ORIG)) return el.getAttribute(ORIG);
    const up = el.parentElement && el.parentElement.closest(`[${ORIG}]`);
    if (up) return up.getAttribute(ORIG);
    if (!el.getElementsByTagName('font').length) return shown;
    if (untranslatedFonts(el).some((f) => (f.innerText || f.textContent).trim())) return null;
    let out = '', pos = 0;
    for (const t of topOrig(el)) {
      let seg = t.innerText || '';
      if (!seg.trim()) continue;
      let i = shown.indexOf(seg, pos);
      if (i < 0) { seg = seg.trim(); i = shown.indexOf(seg, pos); }
      if (i < 0) return null;
      let o = t.getAttribute(ORIG);
      if (!/^pre/.test(getComputedStyle(t.parentElement || t).whiteSpace)) o = o.replace(/\s+/g, ' ');
      if (seg === seg.trim()) o = o.trim();
      out += shown.slice(pos, i) + o;
      pos = i + seg.length;
    }
    return out + shown.slice(pos);
  }

  // 消息区里有还没记到原文的译文时，请 main-world.js 从 React 数据补（最多 2 秒一次）
  let fillAt = 0;
  let origReadStatus = { code: 'not_checked', filled: 0, missing: 0 };
  async function fillOrig(c, force = false) {
    if (!c) return;
    if (!c.hasAttribute('data-bd-msgroot')) {
      for (const old of document.querySelectorAll('[data-bd-msgroot]')) old.removeAttribute('data-bd-msgroot');
      c.setAttribute('data-bd-msgroot', '1');
    }
    if (!untranslatedFonts(c).length) { origReadStatus = { code: 'ready', filled: 0, missing: 0 }; return; }
    if (!force && Date.now() - fillAt < 2000) return;
    fillAt = Date.now();
    try {
      const r = await mainRequest('BD_READ_MESSAGES', '', 1500);
      origReadStatus = { code: r.ok === false ? 'bridge_failed' : r.missing ? 'original_missing' : 'ready', filled: Number(r.filled)||0, missing: Number(r.missing)||0 };
      if (r.filled || r.missing) console.log('[BD翻译] 从 React 数据补原文', r.filled, '段，仍缺', r.missing, '段');
    } catch (e) {
      origReadStatus = { code: 'bridge_unavailable', filled: 0, missing: untranslatedFonts(c).length };
      console.log('[BD读取]', {阶段:'原文补取失败',原因:origReadStatus.code,缺失段数:origReadStatus.missing});
    }
  }

  function extract(container, options = {}) {
    const c = container.getBoundingClientRect();
    const w = c.width || 1;
    const swap = options.ignoreSwap ? false : runState.singleRunning ? false : !!site().swap;
    const msgs = [];
    const raw = [];
    const tidy = (s) => {
      let t = String(s || '').replace(/\n{2,}/g, '\n').trim();
      while (TAIL_RE.test(t)) t = t.replace(TAIL_RE, '').trim();
      return t;
    };
    const applications = applicationElements(container);
    for (const row of collectRows(rowsRoot(container, applications.cards), 0, applications)) {
      // 网页翻译开着时：text 用原文，shown 是页面上显示的译文；读不到原文时 text 先用译文、标 noOrig
      const orig = origOf(row);
      let shown = tidy(row.innerText);
      let text = orig == null ? shown : tidy(orig);
      const sampleApplication = applications.cards.has(row) && !applications.products.has(row);
      const links = [...row.querySelectorAll('a[href]')];
      if (row.matches('a[href]')) links.push(row);
      const products = links.filter(a => BDC_CREATOR_INTENT.productUrl(a.href));
      const productLinkProvided = products.length > 0;
      const productOnly = applications.products.has(row) || products.some(a => !shown || a.innerText.trim() === shown || shown === a.href);
      if (!text && productOnly) text = shown = '[商品链接]';
      const noOrig = orig == null && !sampleApplication && !productOnly;
      const media = rowMedia(row);
      if (!text && media.length) text = shown = media.some((x) => x.type === 'video') ? '[视频]' : '[图片]';
      if (!text) continue;
      media.forEach(requestThumb);
      raw.push({ row, text, shown, noOrig, media, sampleApplication, productOnly, productLinkProvided });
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
      const j = r.shown.indexOf('\n');
      if (i > 0 && i <= 24 && firstCount[r.text.slice(0, i).trim()] >= 2) { r.text = r.text.slice(i + 1).trim(); r.shown = j > 0 ? r.shown.slice(j + 1).trim() : r.shown; }
      else if (i < 0 && firstCount[r.text.trim()] >= 2) r.text = r.shown = ''; // 只有标签、没有文字的消息（比如纯图片）
      if (!r.text && r.media.length) r.text = r.shown = r.media.some((x) => x.type === 'video') ? '[视频]' : '[图片]';
    }
    for (const { row, text, shown, noOrig, media, sampleApplication, productOnly, productLinkProvided } of raw) {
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
      if (sampleApplication) sender = 'creator';
      const msg = { sender, text };
      if (sampleApplication) msg.sampleApplication = true;
      if (productOnly) msg.productOnly = true;
      if (productLinkProvided) msg.productLinkProvided = true;
      const timestamp=(row.matches('time[datetime]') ? row : row.querySelector('time[datetime]'))?.getAttribute('datetime');
      if(timestamp)msg.timestamp=timestamp;
      if (shown && shown !== text) msg.textShown = shown;
      if (noOrig) msg.noOrig = true;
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

  // 合并后保留的是旧消息对象：把这次读到的页面译文补上（中途才打开网页翻译时，旧消息也有「页面显示」）
  function carryShown(list, incoming) {
    const fresh = new Map(incoming.map((m) => [key(m), m]));
    return list.map((m) => {
      const n = fresh.get(key(m));
      if (!n || n === m) return m;
      const updated = { ...m };
      if (n.textShown) updated.textShown = n.textShown;
      // A previously translated row may keep exactly the same text after recovery.
      // Do not retain its obsolete noOrig flag, or regress an already verified original.
      if (!n.noOrig) delete updated.noOrig;
      return updated;
    });
  }

  // 按文字本身（而不是元素）找：名字旁边有图标、徽章也不影响（达人详情页用）
  function textNodesIn(minLeftRatio) {
    const out = [];
    const W = window.innerWidth, H = window.innerHeight;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const seen = new Set();
    let n;
    while ((n = w.nextNode())) {
      const o = origNode(n, seen);
      if (!o) continue;
      const t = o.t.replace(/\s+/g, ' ').trim();
      if (!t || t.length > 60) continue;
      const el = n.parentElement;
      if (!el || (host && host.contains(el)) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      range.selectNodeContents(o.box);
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

  // 文字节点在译文 <font> 里：换成记下的原文（同一段 <font> 只取一次，位置用整段的）；没记到原文就用译文
  function origNode(n, seen) {
    const el = n.parentElement;
    const tag = el && el.closest(`[data-bd-identity-current], font[${ORIG}]`);
    if (!tag) return { t: n.nodeValue, box: n };
    if (seen.has(tag)) return null;
    seen.add(tag);
    return { t: tag.getAttribute(ORIG), box: tag };
  }
  function cardTexts(x0, x1, y0, y1) {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const seen = new Set();
    let n;
    while ((n = w.nextNode())) {
      const o = origNode(n, seen);
      if (!o) continue;
      const t = o.t.replace(/\s+/g, ' ').trim();
      const el = n.parentElement;
      if (!t || t.length > 60 || !el || (host && host.contains(el)) || /^(SCRIPT|STYLE|NOSCRIPT)$/.test(el.tagName)) continue;
      range.selectNodeContents(o.box);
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
  function chatHeaderName(xMax, profile) {
    // Restrict to the actual chat top bar; never pick a contact-list avatar/name.
    const bars=[...document.querySelectorAll('[class*="chatRoomTopBar-"]')].filter(el=>el.getBoundingClientRect().width>0&&!(host&&host.contains(el)));
    for(const bar of bars){
      const nodes=[...bar.querySelectorAll('[data-bd-identity-current]')].filter(el=>!el.closest('button,[role="button"]'));
      const names=[...new Set(nodes.map(el=>(el.getAttribute('data-bd-identity-current')||'').trim()).filter(x=>x&&!CARD_UI.test(x)&&! /^[.…·\s]+$/.test(x)))];
      if(names.length===1){profile.explicitHeader=true;return names[0];}
      const explicit=[...bar.querySelectorAll('[class*="uname-"], [class*="userName"], [class*="nickname"], [class*="name-"]')];
      const values=[...new Set(explicit.map(el=>origOf(el)?.trim()).filter(x=>x&&x.length<=80&&!CARD_UI.test(x)))];
      if(values.length===1){profile.explicitHeader=true;return values[0];}
    }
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
  // 批量任务开始前用：<html> 带翻译标记，或者页面里有大量 <font>（网页翻译会把文字套进 <font>）
  function translationOn() {
    if (isTranslated()) return true;
    let n = 0;
    for (const f of document.getElementsByTagName('font')) if (!(host && host.contains(f)) && ++n > 30) return true;
    return false;
  }
  // 0.9.13 起插件读原文，开着网页翻译也能批量；保留这个函数，只是不再拦
  function blockIfTranslated() {
    if (translationOn()) console.log('[BD翻译] 已开启网页翻译：插件读取原文，继续');
    return false;
  }

  // Anchor the profile to its own More information control and fan label, not viewport percentage.
  function profileCardBounds() {
    const W=window.innerWidth,H=window.innerHeight;
    const texts=cardTexts(0,W,0,H);
    const more=texts.filter(x=>/^(?:更多信息|More info(?:rmation)?|View more)$/i.test(x.t.trim())&&!x.el.closest('.chatd-scrollView-content,[class*="chatRoomTopBar-"],[class*="contactCard-"]'));
    for(const link of more){
      for(let el=link.el,k=0;el&&k<12;el=el.parentElement,k++){
        if(el===document.body||el===document.documentElement||host&&host.contains(el))break;
        if(el.querySelector('.chatd-scrollView-content,[class*="chatRoomTopBar-"]'))break;
        const fans=texts.find(x=>CARD_FANS.test(x.t)&&el.contains(x.el));
        if(!fans)continue;
        const r=el.getBoundingClientRect();
        if(r.width<=0||r.height<=0)continue;
        const avatar=findAvatar(r.left,r.right,fans.r.top,r.top);
        if(avatar&&el.contains(avatar.e))return {root:el,fans,avatar,left:r.left,right:r.right};
      }
    }
    return null;
  }

  function readCard() {
    const W = window.innerWidth, H = window.innerHeight;
    const res = { name: '', handle: '', level: '', categories: [], moreCats: 0, catMissing: 0, location: '', stats: {}, header: '', avatar: '', match: false, translated: false };
    res.translated = isTranslated();
    // 1. 找「粉丝数」标签，确定资料卡所在的那一栏
    const bounds=profileCardBounds();
    const fans = bounds?.fans || cardTexts(W * 0.55, W, 0, H).find((x) => CARD_FANS.test(x.t));
    // 聊天顶部的名字不依赖资料卡，资料卡没出来时也要读，用来判断切换了对话
    res.header = chatHeaderName(fans ? fans.r.left - 30 : W * 0.7, res);
    if (!fans) return res;
    const colX0 = bounds?.left ?? (fans.r.left - 20);
    const colX1 = bounds?.right ?? W;
    // 2. 找头像
    const av = bounds?.avatar || findAvatar(colX0, colX1, fans.r.top);
    if (!av) return res;
    res.avatar = av.key || '';
    // 3. 头像下方到粉丝数之间的文字，按从上到下排列
    const lines = cardTexts(colX0, colX1, av.r.bottom - 2, fans.r.top - 2).filter((x) => !CARD_UI.test(x.t));
    if (!lines.length) return res;
    res.name = lines[0].t;
    // 名字不需要翻译：打上 translate="no"（已经翻译过的要刷新页面才会还原，原文照样从 data-bd-orig 读）
    const nameEl = lines[0].el.closest('font') ? lines[0].el.closest('font').parentElement : lines[0].el;
    if(nameEl&&!nameEl.hasAttribute('data-bd-identity-name'))nameEl.setAttribute('data-bd-identity-name','1');
    if (nameEl && nameEl.getAttribute('translate') !== 'no') { nameEl.setAttribute('translate', 'no'); nameEl.classList.add('notranslate'); }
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
  const VAL_RE = /^[^\d\s]{0,3}\s?[\d.,]+\s*(万|千|亿|[KkMmBb])?\s*%?\+?$/;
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

  let qualificationReaderStopped=false;
  let managedDetailTask=null, qualificationDetailSig='',qualificationDetailChanged=0,qualificationDetailReported=false,qualificationScrollIndex=0,qualificationScrollAt=0,qualificationAccum=null;
  const DATE_TOKEN = /(\d{1,2}[./]\d{1,2}[./]\d{4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})/;
  function readEcomVideos() {
    const scoped=globalThis.BDC_QUAL_DOM?.scan(document,{exclude:host});if(scoped?.values.videoViews.length)return scoped.values.videoViews.map(views=>({views:String(views),likes:'',date:'',title:''}));
    const sec = sectionOfRe(/^(电商视频|带货视频|e-?commerce videos?|shoppable videos?|shop videos?|product videos?)$/i, DATE_TOKEN);
    if (!sec) return null;
    const iconViews=[];const icons=[...sec.querySelectorAll('svg,[data-icon],[aria-label]')].filter(el=>/eye|visibility|view.?count/i.test([el.getAttribute('class'),el.getAttribute('data-icon'),el.getAttribute('aria-label'),el.querySelector('use')?.getAttribute('href')].join(' ')));
    const seenIcons=new Set();for(const icon of icons){for(let el=icon.parentElement,depth=0;el&&sec.contains(el)&&depth<3;el=el.parentElement,depth++){const nums=linesOf(el).filter(x=>VAL_RE.test(x));if(nums.length===1&&!seenIcons.has(el)){seenIcons.add(el);iconViews.push({views:nums[0],likes:'',date:'',title:''});break;}}}
    if(iconViews.length)return iconViews;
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
    if (/\/affiliate\/creator\/detail$/.test(location.pathname)&&new URL(location.href).searchParams.has('cname'))return true;
    if (detailCache.href === location.href && (detailCache.val || now - detailCache.at < 5000)) return detailCache.val;
    const t = document.body.textContent || '';
    detailCache = { href: location.href, at: now,
      val: /达人详情|creator details/i.test(t) && /类目|categor(y|ies)/i.test(t) && /合作指标|GMV|revenue|units sold|成交件数/i.test(t) };
    return detailCache.val;
  }

  function readDetail() {
    const head = readHeader()||(managedDetailTask?.purpose==='qualification'?{name:new URL(location.href).searchParams.get('cname')||'',category:'',followers:''}:null);
    if (!head || !head.name) return null;
    // 页面上所有「指标名 + 数值」都读出来（不依赖栏目标题，中文、英文后台都适用）
    const L = linesOf(document.body);
    const metrics = pairs(L);
    const period = L.find((l) => /\d{4}\s*年.*[-–~至]|\d{4}[./-]\d{1,2}[./-]\d{1,2}\s*[-–~]|[A-Z][a-z]{2,8}\s+\d{1,2},?\s+\d{4}\s*[-–~]/.test(l)) || '';
    const sec = { period, metrics };
    const missingFields = ['category', 'followers'].filter(key => !head[key]);
    console.log('[BD详情] 字段诊断', { url: location.href, error: /出错了|数据加载失败/.test(L.join(' ')), fields: Object.keys(head).filter(key => !!head[key]), missing: missingFields });
    const saleSection=sectionOfRe(/^(销量|sales)$/i,/成交件数|units sold/i), coopSection=sectionOfRe(/^(合作指标|collaboration metrics|cooperation metrics|collaboration performance)$/i,/预计发布率|estimated.*(?:post|publish)|fulfil?lment|post rate/i);
    const scoped = {sales:saleSection?{metrics:pairs(linesOf(saleSection)),period:qualificationPeriod(saleSection)}:null,cooperation:coopSection?{metrics:pairs(linesOf(coopSection)),period:qualificationPeriod(coopSection)}:null};
    const blockSnapshot=globalThis.BDC_QUAL_DOM?.scan(document,{exclude:host});
    return { qualificationValues:blockSnapshot?.values||null,qualificationSections:scoped, ...head, incomplete: !!missingFields.length, detailStatus: missingFields.length ? '详情不完整' : '完整', missingFields, sales: sec, cooperation: { period: '', metrics }, ecomVideos: readEcomVideos() || [] };
  }

  function qualificationPeriod(root){return root?linesOf(root).find(x=>BDC_QUALIFICATION.sanitize({periods:{sales:x}}).periods.sales)||'':'';}
  function qualificationNumbers(d){if(d.qualificationValues)return BDC_QUALIFICATION.sanitize(d.qualificationValues);const secs=d.qualificationSections||{},videos=sectionOfRe(/^(电商视频|带货视频|e-?commerce videos?|shoppable videos?|shop videos?|product videos?)$/i,DATE_TOKEN);return BDC_QUALIFICATION.sanitize({unitsSold:pick(secs.sales,/成交件数|units sold/i),fulfillmentRate:pick(secs.cooperation,/预计发布率|estimated.*(?:post|publish)|发布率|post rate|fulfil?lment rate/i),videoViews:(d.ecomVideos||[]).map(v=>v.views),periods:{sales:secs.sales?.period||'',cooperation:secs.cooperation?.period||'',videos:qualificationPeriod(videos)}});}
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
    let n = 0;const scope=leaseShop||taskShop(),changed=[];
    for (const r of records) {
      if (r.bdName !== config.bdName || !r.profile || r.profile.avatar !== d.avatar || nameKey(r.creatorName) === nameKey(d.name)) continue;
      if(scope&&!recordInShop(r,scope))continue;
      if (records.some((x) => x !== r && x.bdName === r.bdName && nameKey(x.creatorName) === nameKey(d.name)&&(!scope||recordInShop(x,scope)))) continue;
      r.cardName = r.cardName || r.creatorName; // 保留资料卡上原来的名字
      r.creatorName = d.name;
      r.updatedAt=new Date().toISOString();changed.push(r);
      n++;
    }
    if (n) {
      const stored = await persistRecordUpdates(changed);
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
    merged.region = (leaseShop||taskShop())?.region||config.region || guessRegion() || (all[k] && all[k].region) || '';
    merged.bdName = config.bdName;
    merged.firstSeenAt = (all[k] && all[k].firstSeenAt) || now;
    merged.updatedAt = now;
    all[k] = merged;
    let stored=false;
    try{const result=await chrome.runtime.sendMessage({type:'BD_CREATOR_UPSERT',key:k,value:merged});stored=!!result?.ok;if(!stored)console.warn('[BD存储]',result?.reason||'保存达人详情失败');}
    catch(error){contextAlive();console.warn('[BD存储]',error.message);}
    if (!stored) return merged;
    if (isDetailPage()) {
      const cname = new URL(location.href).searchParams.get('cname');
      if (cname && nameKey(cname) === nameKey(d.name)) {
        console.log('[BD详情] 详情页已保存，通知background', cname);
        if(managedDetailTask?.purpose!=='qualification') await detailMessage({ type: 'DETAIL_SAVED', cname, ok: true }).catch(error => console.log('[BD详情]', error.message));
      }
    }
    creatorsCache = (await getLocal('creators'))||all;
    await renameByAvatar(merged);
    if (manual) toast('已保存达人详情：' + d.name);
    return merged;
  }

  let detailRetryCount = 0, detailFailureAt = 0, detailReporting = false;
  async function taskDetailGuard() {
    const task = await detailMessage({ type: 'DETAIL_CONTEXT' });managedDetailTask=task;
    if (!task.managed) return true;
    if (document.visibilityState !== 'visible'&&task.purpose!=='qualification') {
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
  let detailScanBusy=false;
  async function detailScan(){if(!ui||detailScanBusy||qualificationReaderStopped)return;detailScanBusy=true;try{return await detailScanInner();}catch{console.log('[BD资质]',{阶段:'解析字段异常',方式:'后台标签页'});}finally{detailScanBusy=false;}}
  async function detailScanInner() {
    if (ui?.replyBox) ui.replyBox.style.display='none';
    if (!await taskDetailGuard()) return;
    ui.chatBox.style.display = 'none';
    ui.detailBox.style.display = '';
    if(managedDetailTask?.purpose==='qualification'){await collectQualificationPage();return;}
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

  async function collectQualificationPage(){
    if(qualificationDetailReported||qualificationReaderStopped)return;qualificationDetailReported=true;
    const cname=new URL(location.href).searchParams.get('cname')||'',start=Date.now();let lastDiagnostic='';
    const diagnostic=state=>{const safe=BDC_QUAL_DIAGNOSTICS.snapshot({url:location.href,title:document.title,readyState:document.readyState,blocks:state.blocks},[cname]),sig=JSON.stringify(safe);if(sig===lastDiagnostic)return;lastDiagnostic=sig;console.log('[BD资质]',{阶段:'区块原文（已脱敏，最多200字）',耗时Ms:Date.now()-start,...safe});void detailMessage({type:'DETAIL_DIAGNOSTIC',cname,diagnostic:safe}).catch(()=>{});};
    try{
      const result=await BDC_QUAL_DOM.collect(document,{exclude:host,deadline:managedDetailTask.deadline-600,alive:()=>contextAlive()&&!qualificationReaderStopped,sleep,diagnostic,progress:async(stage,qualification)=>{if(!qualificationReaderStopped)await detailMessage({type:'DETAIL_PROGRESS',cname,stage,qualification});}});
      if(qualificationReaderStopped)return;
      // Reuse the existing readDetail/saveDetail storage; missing header does not block qualification.
      try{const d=readDetail();if(d)await saveDetail({...d,qualificationValues:result.values},false);}catch{console.log('[BD资质]',{阶段:'普通详情保存未完成，仍返回资质数值'});}
      await detailMessage({type:'DETAIL_SAVED',cname,ok:true,qualification:result.values,stage:'读取完成',reason:result.complete?'':'区块读取完成但部分字段缺失'});
    }catch{if(!qualificationReaderStopped)await detailMessage({type:'DETAIL_SAVED',cname,ok:true,qualification:BDC_QUALIFICATION.sanitize({readerVersion:58}),stage:'读取完成',reason:'区块加载或解析异常'}).catch(()=>{});}
  }

  // ---------------- 店铺信息（聊天页左上角：店铺名 / 时区 / 国家） ----------------
  const GMT_RE = /\(GMT[+-]\d{1,2}(:\d{2})?\)/i;
  const SHOP_COUNTRY_RE = /^(泰国|越南|菲律宾|马来西亚|印尼|印度尼西亚|新加坡|thailand|vietnam|viet nam|philippines|malaysia|indonesia|singapore)$/i;
  let shopCache = { at: 0, val: { name: '', country: '' } };
  // 在页面左侧 25% 宽、上方 25% 高的范围内：时区那一行（GMT±n）正上方紧挨着的文字是店铺名，匹配国家名的是店铺国家
  function readShop(force) {
    const params = new URL(location.href).searchParams;
    const id = params.get('shop_id') || '';
    const region = params.get('shop_region') || '';
    const scope = id + '|' + region;
    if (!force && shopCache.scope === scope && shopCache.val.name && Date.now() - shopCache.at < 10000) return shopCache.val;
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
    const library = globalThis.BDC_REPLY;
    const code = library?.shopFor(val.country, region, val.name, id);
    if (code && (!region || region.toUpperCase() === library.SHOPS[code].country)) {
      val.name = library.SHOPS[code].name;
    }
    shopCache = { at: Date.now(), scope, val };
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
  const cardKeyOf = (c) => (c && c.name ? nameKey(c.name) + '|' : '');
  // Recommendations use the right profile + loaded chat, never compare to the top-bar name.
  const recommendationReady = (c=card) => !!c?.name && cardKeyOf(c)===curCardKey && nameKey(bufferCreator)===nameKey(c.name);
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
    cardTimer = setTimeout(() => { cardTimer = null; if (needsPageScan() && !document.hidden) void scan(); }, CARD_STEP);
  }

  async function prefill(creator) {
    ui.followers.value = '';
    ui.note.value = '';
    setState('');
    if (!creator) return;
    const records = (await getLocal('records')) || [];
    const matches=records.filter(r=>nameKey(r.creatorName)===nameKey(creator)&&r.bdName===config.bdName);const rec=matches.find(r=>recordInShop(r,taskShop()))||matches[0];
    stage1BufferShopKey=replyShopChoiceKey();
    stage1UntrustedKeys=new Set(rec&&!recordInShop(rec,taskShop())?(rec.messages||[]).map(key):[]);
    if (rec) {
      ui.followers.value = rec.followers || '';
      ui.note.value = rec.note || '';
      setType(rec.sampleType);
      setState(normOutcome(rec.outcome));
      buffer = rec.messages.slice();
      for (const m of buffer) for (const im of m.images || []) if (im.thumb) thumbCache.set(srcKey(im.src), im.thumb);
    }
  }

  async function scan(options = {}) {
    if (!contextAlive() || !ui || picking || scanning) return;
    scanning = true;
    try {
      ui.warn.hidden = !translationOn();
      if (isDetailPage()) return await detailScan();
      ensureReplyModule();
      ui.chatBox.style.display = '';
      ui.replyBox.style.display = '';
      ui.detailBox.style.display = 'none';
      updateShopLine();
      const s = site();
      // Recommendations must not depend on the now-collapsed manual collection selector.
      const autoContainer=document.querySelector('[class*="chatRoom-"] .chatd-scrollView-content')||document.querySelector('[class*="chatRoom-"] .chatd-scrollView');
      const chosen=s.containerSel?findBy(s.containerSel,s.containerSig):null;
      const c=((options.forceOriginal || runState.singleRunning)?autoContainer:chosen)||autoContainer;
      if(!c){ruleWarning='消息区域暂未就绪，保留当前对话已有规则推荐';ruleBlocked=true;renderReply('请先打开达人聊天，等待消息加载');return setStatus('当前页面没找到消息区域，可打开聊天或在当前对话采集中重新选择');}
      readCard(); // mark the current right-card name host before MAIN-world synchronization
      try { const repaired=await mainRequest('BD_SYNC_IDENTITY','',1500);if(repaired.updated)console.log('[BD资质]',{阶段:'身份原文同步',更新项:repaired.updated}); } catch (_) { /* recommendations use the right card even if the header lags */ }
      card = readCard();
      if(!card?.name){
        // Wait only for a right-card username, not the unrelated/stale header.
        rp=null;aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};stage1Preview=null;ruleBlocked=true;
        ruleWarning='等待右侧资料卡用户名，读取后自动推荐';renderReply(ruleWarning);
        retryCard();return;
      }
      const rightBefore=cardKeyOf(card);
      await fillOrig(c, options.forceOriginal === true);
      if(cardKeyOf(readCard())!==rightBefore){retryCard();return;}
      // Reacquire after MAIN-world waits: React may have replaced the room.
      const live=options.forceOriginal?(document.querySelector('[class*="chatRoom-"] .chatd-scrollView-content')||document.querySelector('[class*="chatRoom-"] .chatd-scrollView')):c;
      if(!live || live.isConnected===false)return;
      if(live!==c)await fillOrig(live,true);
      if(cardKeyOf(readCard())!==rightBefore)return;
      const incoming = extract(live);
      for(const message of incoming)stage1UntrustedKeys.delete(key(message));
      const ck = cardKeyOf(card);
      // 换对话的两个信号：① 右侧资料卡换了人（名字或头像变了）② 聊天内容和之前完全接不上
      if (card.name && ck !== curCardKey) {
        curCardKey = ck;
        staleKey = '';
        bufferCreator = card.name;
        buffer = [];
        manualName = null;
        cardSince = Date.now();
        rp=null;aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};stage1Preview=null;
        ui.creator.value = card.name; // right username, not an old avatar/name alias
        await prefill(ui.creator.value);
        if(cardKeyOf(readCard())!==ck){retryCard();return;}
      } else if (buffer.length && incoming.length && !merge(buffer, incoming)) {
        // New visible message window: use its actual content, do not infer a mismatch from the header.
        buffer = [];
      }
      staleKey='';
      const waiting = !card.name;
      if (waiting) retryCard();
      const ok = recommendationReady(card);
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
      buffer = carryShown(merge(buffer, incoming) || incoming, incoming);
      fillThumbs(buffer);
      trackAISent(cleanBuffer());
      if(replyPanelActive() || runState.autoReplyRunning || options.forceOriginal){
        observeProgress(incoming,ok);
        await assessProgress();
        if(cardKeyOf(readCard())!==ck)return;
      }
      updateReply(ok);
      void qualificationTick(); // 按右侧资料卡自动查资质；有效缓存、打字和批量锁仍生效
      setStatus(`已捕获 ${buffer.length} 条消息｜达人：${detected || '未识别（可手动填写）'}（往上滚可加载更早记录）${roleWarning(buffer)}`);
      renderPreview();
      return options.returnVisibleRows ? incoming : true;
    } finally {
      scanning = false;
    }
  }


  // ---------------- 推荐回复（只推荐、只填入输入框，绝不点发送、不模拟回车） ----------------
  // 话术库和匹配规则在 reply-lib.js；这里负责：什么时候推荐、填入 / 复制、记录 BD 用没用、发出去时改没改
  const REPLY_LOG_MAX = 5000;              // replyLog 最多保留条数
  const REPLY_SEND_WINDOW = 10 * 60 * 1000; // 填入后 10 分钟内发出才算
  const REPLY_ARM_MS = 3000;               // 输入框有草稿：3 秒内再点一次才覆盖
  let rp = null;          // 当前推荐：{ convKey, sig, data, at }
  let ruleWarning='',ruleBlocked=false,decisionOverride=null;
  let rpView = '';        // 面板当前显示的内容（避免重复渲染）
  let rpArm = null;       // 第一次点「填入」遇到草稿：{ id, until }
  let rpTracks = [];      // 等结果的推荐：{ at, convKey, baseHash, result, filledText, pickedAt }
  let rpQueue = Promise.resolve();
  // 连续 8 位以上的数字（中间允许单个空格或横线）打码，避免存下银行账号、手机号
  const maskDigits = (s) => String(s || '').replace(/\d(?:[\s-]?\d){7,}/g, '***');
  const flatText = (s) => String(s || '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
  const msgSig = (m) => (m ? m.sender + '|' + String(m.text || '').trim() : '');
  function hashStr(str) { // cyrb53：只存指纹，不存原文
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  const lastReal = (list) => {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].sender !== 'system' && String(list[i].text || '').trim()) return list[i];
    return null;
  };
  // 去掉时间和店铺标签后的消息（用来比较 BD 实际发出的内容）
  function cleanBuffer() {
    try { return globalThis.BDC_MSG ? globalThis.BDC_MSG.normalize(buffer) : buffer; } catch (e) { return buffer; }
  }
  // 达人最后连续发的几条（BD 刚发过消息时，取 BD 那几条之前的达人消息）
  function creatorTail(list) {
    let i = list.length - 1;
    while (i >= 0 && list[i].sender !== 'creator') i--;
    const out = [];
    while (i >= 0 && list[i].sender !== 'bd') { if (list[i].sender === 'creator') out.unshift(list[i].text); i--; }
    return maskDigits(out.join('\n')).slice(0, 300);
  }
  function creatorTailNoOrig(list) {
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      if (m.sender === 'bd') return false;
      if (m.sender === 'creator' && m.noOrig) return true;
    }
    return false;
  }
  // 当前店用哪个话术库：'TH' / 'PH' / 'MY' / null（没有）。先看聊天页读到的店铺国家，读不到再看设置里的地区
  function replyShopChoiceKey(){
    const u=new URL(location.href),shop=readShop();
    return u.searchParams.get('shop_id')?'id:'+u.searchParams.get('shop_id'):'page:'+u.origin+u.pathname+':'+(shop.country||config.region||'')+':'+(shop.name||'');
  }
  function replyShop(){
    const R=globalThis.BDC_REPLY,choice=config.replyShopChoices?.[replyShopChoiceKey()];
    if(choice&&R?.SHOPS?.[choice])return choice;
    const shop=readShop(), params=new URL(location.href).searchParams;
    const region=params.get('shop_region');
    const code=R?.shopFor(shop.country, region || config.region || guessRegion(), shop.name, params.get('shop_id'));
    return code && (!region || region.toUpperCase()===R.SHOPS[code].country) ? code : null;
  }
  function ensureReplyShopChooser(){
    if(!ui?.replyBox||!globalThis.BDC_REPLY)return;
    let select=ui.replyBox.querySelector('.rpShop');
    if(!select){
      const row=document.createElement('label');row.className='rpLanguageRow rpShopRow';row.textContent='话术店铺：';
      select=document.createElement('select');select.className='rpShop';const automatic=document.createElement('option');automatic.value='';automatic.textContent='自动识别店铺';select.append(automatic);
      for(const [code,shop]of Object.entries(BDC_REPLY.SHOPS)){const opt=document.createElement('option');opt.value=code;opt.textContent=shop.label||shop.name||code;select.append(opt);}
      select.onchange=async()=>{const choices={...(config.replyShopChoices||{})},key=replyShopChoiceKey();if(select.value)choices[key]=select.value;else delete choices[key];config.replyShopChoices=choices;rp=null;rpView=null;aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};await saveConfig();void scan();};
      row.append(select);const hint=document.createElement('small');hint.className='rpShopHint';ui.replyBox.prepend(hint);ui.replyBox.prepend(row);
    }
    const choice=config.replyShopChoices?.[replyShopChoiceKey()]||'',actual=readShop(),code=replyShop();select.value=choice;
    select.disabled=!!(runState.batchRunning||runState.singleRunning||runState.inviteRunning);
    const hint=ui.replyBox.querySelector('.rpShopHint');hint.textContent=choice?'已手动指定本店话术库：'+(BDC_REPLY.SHOPS[code]?.label||code):code?'已识别：'+(BDC_REPLY.SHOPS[code]?.label||code):'未识别店铺（'+(actual.name||'未读到店名')+'），请手动选择；不会仅按国家套用话术库。';
  }

  // 读改写 replyLog 排队执行，避免两次写入互相覆盖
  // Text stays in session memory only; persistent recommendation logs contain metrics only.
  let rpSessionLog = null;
  const rpAnonymousKeys = new Map();
  function rpMetric(entry) {
    if (!rpAnonymousKeys.has(entry.convKey)) rpAnonymousKeys.set(entry.convKey, crypto.randomUUID());
    return { at: /^\d{4}-\d{2}-\d{2}T/.test(entry.at || '') ? entry.at : null,
      shop: Object.prototype.hasOwnProperty.call(BDC_REPLY.SHOPS, entry.shop) ? entry.shop : null,
      anonymousRequestId: rpAnonymousKeys.get(entry.convKey), manualVersion: 'materials-v1',
      suggested: Array.isArray(entry.suggested) ? entry.suggested.filter(Number.isInteger) : [],
      picked: Number.isInteger(entry.picked) ? entry.picked : null,
      result: ['filled','copied','sent_same','sent_edited','not_sent','shown','sent','edited','expired'].includes(entry.result) ? entry.result : null };
  }
  function rpLog(mutate) {
    rpQueue = rpQueue.then(async () => {
      const log = rpSessionLog || (rpSessionLog = ((await getLocal('replyLog')) || []).map(rpMetric));
      mutate(log);
      if (log.length > REPLY_LOG_MAX) log.splice(0, log.length - REPLY_LOG_MAX);
      await setLocal('replyLog', log.map(rpMetric));
    }).catch((e) => console.log('[BD推荐] 记录失败', e.message));
    return rpQueue;
  }
  void rpLog(() => {}); // One-time migration of legacy text-bearing replyLog.
  const rpUpdate = (at, convKey, patch) => rpLog((log) => {
    const e = log.find((x) => x.at === at && x.convKey === convKey);
    if (e) Object.assign(e, patch);
  });
  function rpFinish(t, patch) {
    rpTracks = rpTracks.filter((x) => x !== t);
    rpUpdate(t.at, t.convKey, patch);
  }

  // 看推荐之后 BD 有没有发消息：填入过的 → 原样 / 改过；没点推荐自己回的 → ignored；填入 10 分钟没发 → not_sent
  let aiView={key:'',cards:[],loading:false,reason:'',handoff:false,error:''},aiEpoch=0,aiTracks=[];
  let stage1Preview=null,stage1Fence='',stage1ConversationToken='',stage1UntrustedKeys=new Set(),stage1BufferShopKey='',stage1RenderSignature='';
  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.type!=='BD_REPLY_CONSOLE'||sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('')))return;
    (async()=>{
      if(!ui?.replyBox)throw Error('请先打开聊天页面');
      if(msg.action==='correctProgress')await saveProgress(msg.value||{});
      if(msg.action==='model')await setAIModel(msg.value);
      if(msg.action==='setDecision')await applyDecision(msg.value);
      if(msg.action==='refreshRules'){await scan();updateReply(recommendationReady(readCard()),true);rpView=null;renderReply();}
      if(msg.action==='rethink')await manualRecommendation();
      if(msg.action==='autoRecommend')await setAutoRecommend(msg.value===true);
      if(msg.action==='qualificationRefresh')void qualificationTick(true);
      if(msg.action==='arReplyOrder')await setReplyOrder(msg.value);
      if(msg.action==='arIgnoreStarred')await setIgnoreStarred(msg.value===true);
      if(msg.action==='autoStart' && !autoReply.running){autoReply.dry=msg.dry!==false;void runAutoReply();}
      if(msg.action==='autoStop'&&autoReply.running){autoReply.stop=true;arLog('','已点停止','当前达人处理完就停');}
      if(msg.action==='sendStageMedia')await manualStageMedia(msg.value);
      if(msg.action==='sendSelectionGuide')await sendManualSelection(msg.value);
      if(msg.action==='manualDone')await arManualDone(String(msg.key||''),msg.scope);
      if(msg.action==='manualHold')await arHoldCurrent(msg.name,msg.scope);
      if(msg.action==='preview')await prepareStage1Preview();
      if(msg.action==='language'){const select=ui.replyBox.querySelector('.rpLanguage');select.value=msg.value==='en'?'en':'local';select.dispatchEvent(new Event('change',{bubbles:true}));}
      if(msg.action==='fill'){if(runState.inviteRunning||runState.batchRunning||runState.singleRunning)throw Error('自动任务运行中，暂停填入');const cards=msg.ai?aiView.cards:rp?.data?.items||[];const card=cards[msg.index];if(!card||msg.signature!==stage1Key())throw Error('会话或推荐已变化，请刷新推荐');if(msg.ai&&(config.killSwitch||workbookBlocked(card)))throw Error('候选被安全检查阻断或AI已停止，请人工核实');await useReply(msg.ai?{...card,id:card.cardId,text:card.local,th:card.local,ai:true}:card,'fill',replyLanguage(rp?.shop||replyShop()));}
      return {ok:true,phMedia:BDC_STAGE_MEDIA.matches(aiShopInfo()),mediaOffer:await stageMediaOffer(),selectionStatus:await selectionStatus(attachedProgress()),progress:progressPanelState(),version:'0.9.160',contentBuild:CONTENT_BUILD,modelId:selectedAIModel(),models:Object.values(globalThis.BDC_AI_MODELS?.MODELS||{}),actionNotice:currentManualNotice(),generationFailed:!!aiView.error,generating:aiView.loading,manualFillStopped:!!config.killSwitch,autoRecommend:config.aiAutoRecommend!==false,autoReply:arConsoleState(),analysis:aiView.analysis||null,best:aiView.best||null,inputPreview:stage1Preview?.inputPreview||null,qualification:qualificationView(),safety:aiView.safety||null,preview:aiView.preview||null,signature:stage1Key(),shop:BDC_REPLY.SHOPS[replyShop()]?.label||'未识别店铺',language:replyLanguage(replyShop()),reason:ui.rpReason?.textContent||'',status:ui.replyBox.querySelector('.aiReplyStatus')?.textContent||'',handoff:currentDecision().humanReview?.required?currentDecision().humanReview.reason:aiView.handoff?aiView.reason:'',humanReview:currentDecision().humanReview||null,diagnostics:aiView.diagnostics||null,identity:aiShopInfo(),decision:currentDecision(),ruleScope:currentRuleScope(),ruleCards:ruleConsoleState().cards,ruleState:ruleConsoleState(),cards:[...(rp?.data?.items||[]).map((e,index)=>({index,id:e.id,scene:e.scene,note:e.note,ai:false,local:e.text||e.th,en:e.en,zh:e.zh})),...(currentDecision().humanReview?.required?[]:aiView.cards).map((e,index)=>({index,scene:e.step,ai:true,local:e.local,en:e.en,zh:e.zh,rationale:e.rationale||'',pendingConfirmations:e.pendingConfirmations||[],caseIds:e.caseIds||[],blocked:e.blocked===true,workbookRuleBlocked:workbookBlocked(e),risk:e.risk,issues:e.issues||[],best:aiView.best===index+1}))]};
    })().then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
  });
  // Only chat rows observed on this page can advance a cooperation; drafts and stored collection records never enter this stream.
  let progressSnapshot=null, progressSaved=null, progressError='', progressRetryAt=0, progressWidget=null;
  function progressIdentityMismatch(c) {
    if(!c?.explicitHeader || !c.name || !c.header)return false;
    const header=nameKey(c.header);
    return header!==nameKey(c.name) && header!==nameKey(c.handle);
  }
  function observeProgress(incoming, ok) {
    const shop=replyShop();
    const live=readCard();
    if (!ok || !shop || !chatRoute() || !recommendationReady(live) || progressIdentityMismatch(live) || !incoming.length || creatorTailNoOrig(incoming)) {
      progressSnapshot=null;
      progressError=progressIdentityMismatch(live)?'聊天标题与达人资料卡正在切换，等两处同步后再修改。':'';
      return;
    }
    const observed=BDC_MSG.normalize(incoming).filter(m=>!m.noOrig && ['bd','creator'].includes(m.sender));
    const messages=observed.map(m=>({
      sender:m.sender, text:m.text, time:m.time||'', timestamp:m.timestamp||'', hasImage:!!m.images?.length,
      productOnly:m.productOnly===true, productLinkProvided:m.productLinkProvided===true
    }));
    if(!messages.length){progressSnapshot=null;return;}
    const scope=currentRuleScope(), creator=nameKey(card.name);
    const raw=baseDecision(observed);
    const decision={code:raw.code,workflow:raw.workflow,humanReview:{required:!!raw.humanReview?.required}};
    const fingerprint=hashStr(JSON.stringify([messages,decision]));
    if(progressSnapshot?.scope===scope && progressSnapshot.fingerprint===fingerprint)return;
    progressSnapshot={scope,fingerprint,shop,creator,messages,decision,pending:null};
    progressError='';progressRetryAt=0;
  }
  function sameProgressChat(snapshot) {
    if(!snapshot || snapshot!==progressSnapshot || snapshot.scope!==currentRuleScope() || snapshot.creator!==nameKey(bufferCreator))return false;
    const live=readCard();
    return recommendationReady(live) && !progressIdentityMismatch(live);
  }
  function attachedProgress() {
    if(!progressSnapshot || progressSaved?.snapshot!==progressSnapshot || progressSnapshot.scope!==currentRuleScope())return null;
    return progressSaved.view;
  }
  function progressSemantic(view) {
    return view?[view.stage,view.origin,view.round]:null;
  }
  async function assessProgress() {
    const snapshot=progressSnapshot;
    if(!sameProgressChat(snapshot) || attachedProgress() || Date.now()<progressRetryAt)return;
    if(snapshot.pending)return snapshot.pending;
    const {shop,creator,messages,decision}=snapshot;
    snapshot.pending=(async()=>{
      try {
        const response=await chrome.runtime.sendMessage({type:'BD_PROGRESS_ASSESS',value:{shop,creator,messages,decision}});
        if(!sameProgressChat(snapshot))return;
        if(!response?.ok || !response.view)throw Error(response?.reason||'读取进度失败，请刷新聊天页重试');
        if(progressSaved?.snapshot!==snapshot || progressSaved.view.revision<=response.view.revision)
          progressSaved={snapshot,view:response.view};
        progressError='';progressRetryAt=0;
      } catch(e) {
        if(sameProgressChat(snapshot)){progressError=e.message;progressRetryAt=Date.now()+4000;}
      } finally {snapshot.pending=null;}
    })();
    return snapshot.pending;
  }
  function progressPanelState() {
    const view=attachedProgress();
    if(!view || !sameProgressChat(progressSnapshot))return{message:progressError||'等待当前达人聊天原文'};
    return {view,editToken:JSON.stringify([view.scopeToken,view.round,view.revision,progressSnapshot.fingerprint])};
  }
  async function saveProgress(change) {
    if(autoReply.running || runState.inviteRunning || runState.batchRunning || runState.singleRunning)
      throw Error('请先停止当前自动任务，再修改进度。');
    if(scanning){const start=Date.now();while(scanning && Date.now()-start<4000)await sleep(50);}
    if(scanning || !await scan({forceOriginal:true}))throw Error('对话仍在加载，等进度卡刷新后再试。');
    const current=progressPanelState(), snapshot=progressSnapshot;
    if(!change.editToken || change.editToken!==current.editToken || !current.view)throw Error('对话或进度已变化，请查看当前进度后再保存。');
    const {shop,creator,messages,decision}=snapshot;
    const response=await chrome.runtime.sendMessage({type:'BD_PROGRESS_CORRECT',value:{
      shop,creator,messages,decision,stage:change.stage,note:change.note,newRound:change.newRound===true,
      expectedScopeToken:current.view.scopeToken,expectedRound:change.expectedRound,expectedRevision:change.expectedRevision
    }});
    if(!response?.ok) {
      if(sameProgressChat(snapshot)){progressSaved=null;progressRetryAt=0;await assessProgress();updateReply(true,true);}
      throw Error(response?.reason||'进度未能保存，请重试。');
    }
    if(!sameProgressChat(snapshot))return;
    if(progressSaved?.snapshot!==snapshot || response.view.revision>=progressSaved.view.revision)
      progressSaved={snapshot,view:response.view};
    updateReply(true,true);
  }
  function renderProgress() {
    if(!ui?.replyBox || config.panelHidden)return;
    if(!progressWidget){
      const box=document.createElement('section');
      box.className='progressCard';
      box.style.cssText='border:1px solid #d8dfeb;border-radius:8px;padding:9px;margin:8px 0;overflow-wrap:anywhere';
      const title=document.createElement('b');title.textContent='买样返款进度卡';box.append(title);
      ui.replyBox.prepend(box);
      progressWidget=BDC_PROGRESS_UI.create(box,saveProgress);
    }
    progressWidget.update(progressPanelState());
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    const saved=progressSaved;
    if(area!=='local' || !saved)return;
    const key='bdProgressRecord:'+saved.view.scopeToken;
    if(!Object.hasOwn(changes,key))return;
    const stored=changes[key].newValue;
    if(stored && stored.revision<=saved.view.revision)return;
    if(stored?.view){
      progressSaved={snapshot:saved.snapshot,view:{...stored.view,shop:saved.view.shop,revision:stored.revision,scopeToken:saved.view.scopeToken}};
    }else progressSaved=null;
    if(!document.hidden && (replyPanelActive() || runState.autoReplyRunning) && sameProgressChat(saved.snapshot))
      updateReply(true,true);
  });
  function aiAliases(){const c=readCard();return [c.name,c.nickname,c.header,ui?.creator?.value].filter(x=>typeof x==='string'&&x);}
  function aiShopInfo(){const shop=readShop(),url=new URL(location.href);return {manualShopSelection:!!config.replyShopChoices?.[replyShopChoiceKey()],shopCode:replyShop(),shopId:url.searchParams.get('shop_id')||'',shopRegion:url.searchParams.get('shop_region')||'',shop:shop.name||'',category:globalThis.BDC_REPLY?.SHOPS?.[replyShop()]?.category||(/swim|bikini|泳衣/i.test(shop.name||'')?'泳衣':'箱包')};}
  const aiEvent=(card,kind,values={})=>chrome.runtime.sendMessage({type:'BD_AI_EVENT',value:{requestId:card.requestId,cardId:card.cardId,kind,...values}}).catch(()=>{});
  function selectedAIModel(){return config.aiModel||'claude-haiku-4-5-20251001';}
  function selectedAIModelLabel(){return globalThis.BDC_AI_MODELS?.MODELS?.[selectedAIModel()]?.label||selectedAIModel();}
  function invalidateModelView(){aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};stage1Preview=null;stage1Fence='';stage1ConversationToken='';stage1RenderSignature='';renderAICards();}
  const aiOpenGate=BDC_AUTO_RECOMMEND.create();
  let aiGenerationSerial=0;
  const aiOpenCache=new Map();
  const aiOpenScope=()=>[replyShopChoiceKey(),replyShop(),curCardKey,cardKeyOf(readCard())].join('|');
  async function setAutoRecommend(enabled){config.aiAutoRecommend=!!enabled;if(!enabled)invalidateModelView();await saveConfig();stage1RenderSignature='';renderAICards();}
  let modelChanging=false;
  async function setAIModel(id){if(modelChanging){renderAICards();return;}modelChanging=true;try{
    globalThis.BDC_AI_MODELS.requireModel(id);if(id===selectedAIModel())return;
    const prior=config.aiModel;config.aiModel=id;invalidateModelView();
    try{const saved=await chrome.storage.local.get('config');await chrome.storage.local.set({config:{...(saved.config||config),aiModel:id}});}catch{config.aiModel=prior;invalidateModelView();throw Error('模型选择保存失败，请检查浏览器存储后重试。');}
    try{const r=await chrome.runtime.sendMessage({type:'BD_AI_SELECT_MODEL',value:{modelId:id,contentBuild:CONTENT_BUILD}});if(!r?.ok)throw Error(aiFailureText(r));}catch(e){aiView.error='模型已保存，旧推荐已清除。'+e.message;}
    renderAICards();
  }finally{modelChanging=false;renderAICards();}}
  function workbookBlocked(card,d=currentDecision()){
    return !!card && (card.workbookRuleBlocked===true || (BDC_SCENE_V3.supports(d.shop) && BDC_SCENE_ROUTING.check(card,d).length>0));
  }
  function aiFailureText(result){return [result?.reason||result?.code||'AI未返回候选',result?.diagnostics?.requestId?'请求ID：'+result.diagnostics.requestId:'',result?.diagnostics?.responseFormat?'返回格式：结束原因 '+result.diagnostics.responseFormat.stopReason+'，文字块 '+result.diagnostics.responseFormat.textBlockCount+'，字符数 '+result.diagnostics.responseFormat.textCharacters+(result.diagnostics.responseFormat.jsonSyntaxError?'，格式分类 '+result.diagnostics.responseFormat.jsonSyntaxError:''):'',result?.diagnostics?.outputContract?.mode==='gateway-json-schema-beta'?'已请求JSON Schema（网关文档模式）':result?.diagnostics?.outputContract?.mode==='ark-json-schema'?'已请求火山方舟 JSON Schema':'',result?.diagnostics?.apiAttempted===true?'已发起网关请求':result?.diagnostics?.apiAttempted===false?'未调用模型':''].filter(Boolean).join(' · ');}
  // Provenance positions can change while older messages are loaded; they are not business-state changes.
  function stage1DecisionFacts(value){
    const provenance=new Set(['ref','refs','historyRef','invitationRef','replyRefs','requestRefs','sourceRef','sourceRefs','messageRef','messageRefs','queriedAt']);
    if(Array.isArray(value))return value.map(stage1DecisionFacts);
    if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>!provenance.has(k)).map(k=>[k,stage1DecisionFacts(value[k])]));
    return value;
  }
  function stage1Key(){return JSON.stringify({progress:progressSemantic(attachedProgress()),identity:hashStr(cardKeyOf(readCard())+'|'+curCardKey),messages:BDC_RULE_CONTEXT.inputSignature(cleanBuffer(),replyShop(),currentRuleScope()).signature,decision:hashStr(JSON.stringify(stage1DecisionFacts(currentDecision()))),shop:hashStr(replyShop()+'|'+replyShopChoiceKey()),model:selectedAIModel()});}
  function stage1ChangedFields(before,after){
    try{const a=JSON.parse(before),b=JSON.parse(after),labels={identity:'当前达人',messages:'聊天内容',decision:'资质或业务决策',shop:'店铺',model:'模型'};return Object.keys(labels).filter(k=>a[k]!==b[k]).map(k=>labels[k]).join('、')||'推荐任务状态';}catch{return '推荐任务状态';}
  }

  function syncStage1Fence(){const key=stage1Key();if(stage1Fence!==key){stage1Fence=key;stage1ConversationToken=crypto.randomUUID();stage1Preview=null;}return key;}
  let qualificationFailed=false,qualificationBusy=false,qualificationStore={},qualificationLoaded=false,qualificationPending='',qualificationError='',qualificationAttemptAt=0,qualificationTarget='';
  // Qualification belongs to the live RIGHT profile, independently of the chat-header cache.
  const qualificationIdentity=()=>({name:readCard()?.name||'',shopId:new URL(location.href).searchParams.get('shop_id')||''});
  function qualificationCurrent(forReply=false){const {name,shopId}=qualificationIdentity();if(forReply&&nameKey(readCard()?.name)!==nameKey(name))return null;const value=qualificationStore[BDC_QUALIFICATION.key(shopId,name)];return BDC_QUALIFICATION.fresh(value,Date.now(),config.creatorQualification)?value:null;}
  function qualificationFollowup(){if(!recommendationReady(readCard()))return{skip:false};const decision=currentDecision();
    if(decision.workflow==='video_promotion')return{skip:true,stage:'视频推广',reason:'达人提交推广素材或请求投流'};
    if(decision.needsPurchaseQualification)return{skip:false,reason:'本轮申请或买样顾虑须按当前达人资质判断'};
    if(decision.campaignContext?.commissionEnrollment)return{skip:true,stage:'佣金报名',reason:'BD代为报名'};
    return BDC_FOLLOWUP_QUALIFICATION.evaluate(cleanBuffer(),decision);}
  function qualificationView(){const followup=qualificationFollowup();if(followup.skip)return{status:'idle',text:'后续合作跟进 · 无需查询资质',detail:followup.stage+'：'+followup.reason+'。不代表新寄样资格已通过。',busy:false};const {name,shopId}=qualificationIdentity(),key=BDC_QUALIFICATION.key(shopId,name),value=qualificationCurrent(),busy=qualificationBusy&&qualificationTarget===key;if(busy)return{status:'loading',text:'查询资质中…',busy:true,detail:'查询对象：'+name+'（以右侧资料卡为准）\n复用详情采集流程，后台加载；必要时回退最小化窗口，最多约30秒；不会发送消息。'};if(value){const d=BDC_QUALIFICATION.evaluate(value,config.creatorQualification);return{status:d.status,text:d.text+' · '+BDC_QUALIFICATION.age(d.queriedAt),busy:qualificationBusy,detail:['查询对象：'+name+'（以右侧资料卡为准）','视频数据 · 平均视频播放量 '+(d.profileAverageViews??'缺失'),'电商视频前三条播放 '+(d.topVideoViews.map(x=>x??'缺失').join(' / ')||'缺失'),'成交 '+(d.unitsSold??'缺失')+' 件','履约率 '+(d.fulfillmentRate===null?'缺失':d.fulfillmentRate+'%'),d.label+' '+(d.videoValue===null?'缺失':Number(d.videoValue.toFixed(2))),'电商视频平均播放 '+(d.videoAverage===null?'缺失':Number(d.videoAverage.toFixed(2)))+'（仅供参考）','销量统计：'+(d.periods.sales||'未读到'),'合作指标统计：'+(d.periods.cooperation||'未读到'),'电商视频统计：'+(d.periods.videos||'未读到'),'查询时间：'+new Date(d.queriedAt).toLocaleString(),'读取方式：'+(d.method==='api'?'接口':d.method==='background_tab'?'后台标签页':d.method==='minimized_window'?'最小化独立窗口':'旧版详情缓存')+(d.incomplete?'（本次只读到部分指标）':'')].join('\n')};}return{status:'idle',text:(qualificationTarget===key?qualificationError:'')||(!name?'等右侧资料卡出现':qualificationBusy&&qualificationTarget!==key?'上一个达人的资质还在查询，查完自动查右侧当前达人':qualificationTarget===key?qualificationPending:'')||'资质待查询',detail:'查询对象：'+(name||'未读到')+'（以右侧资料卡为准，不核对聊天顶栏）\n使用本店当前达人的有效缓存；需要审核时先查资质，再生成回复。',busy:qualificationBusy};}
  function renderQualification(){const header=ui?.replyBox?.querySelector('.aiReplyHeader');if(header)BDC_QUALIFICATION.view(header,qualificationView(),()=>void qualificationTick(true));}
  function qualificationTyping(){const e=document.activeElement;return !!e&&!host?.contains(e)&&e.closest?.('[class*="chatRoom-"]')&&(e.matches('textarea,input')||e.isContentEditable||!!e.closest('[contenteditable="true"]'));}
  async function qualificationTick(force=false){
    if(!contextAlive()||!needsQualification())return;
    if(!recommendationReady(readCard()))return;
    const followup=qualificationFollowup();if(followup.skip){renderQualification();return;}
    const {name,shopId}=qualificationIdentity(),key=BDC_QUALIFICATION.key(shopId,name);
    // 0.9.127: right-card identity is authoritative for qualification only.
    if(!name){qualificationPending='等右侧资料卡出现（请确认右侧显示的是「个人主页」）';renderQualification();return;}
    if(qualificationTarget!==key&&!qualificationBusy){qualificationError='';qualificationPending='';qualificationAttemptAt=0;qualificationFailed=false;qualificationTarget=key;}
    if(!qualificationLoaded){qualificationStore=await getLocal('bdCreatorQualifications')||{};qualificationLoaded=true;if(recommendationReady(readCard()))updateReply(true);}
    const live=qualificationIdentity();if(key!==BDC_QUALIFICATION.key(live.shopId,live.name)){setTimeout(()=>void qualificationTick(),150);return;}
    if(qualificationBusy&&qualificationTarget!==key){qualificationPending='上一个达人的资质还在查询，查完自动查这个达人';renderQualification();return;}
    renderQualification();if(qualificationBusy)return;
    if(!force&&qualificationCurrent())return;
    if(!shopId){qualificationPending='人工判断：无法确定当前店铺';renderQualification();return;}
    if(runState.inviteRunning||runState.batchRunning||runState.singleRunning||leaseView.anyRunning||leaseView.owner){qualificationPending='批量任务运行中，稍后查询资质';renderQualification();return;}
    if(document.visibilityState!=='visible'){qualificationPending='聊天页回到前台后查询资质';renderQualification();return;}
    if(!force&&qualificationTarget===key&&(qualificationFailed||Date.now()-qualificationAttemptAt<60000)){if(!qualificationFailed&&!qualificationError){qualificationPending='刚查过（不到 1 分钟），稍后自动重查；也可以点「刷新」';renderQualification();}return;}
    qualificationTarget=key;qualificationAttemptAt=Date.now();qualificationFailed=false;qualificationBusy=true;qualificationPending='';qualificationError='';renderQualification();
    try{
      const lock=await chrome.runtime.sendMessage({type:'BD_TASK_STATUS',shop:taskShop()});if(!lock?.ok||lock.owner||lock.anyRunning)throw Error('批量任务运行中，延后查询');
      if(!needsQualification()||key!==BDC_QUALIFICATION.key(qualificationIdentity().shopId,qualificationIdentity().name))throw Error('聊天状态变化，稍后查询');
      if(qualificationFollowup().skip)return;
      console.log('[BD资质]',{方式:'后台标签页',阶段:'开始独立查询',身份来源:'右侧资料卡',核对聊天顶栏:false,耗时Ms:0});
      const done=await acquireDetail(null,{cname:name,purpose:'qualification'});if(!done?.ok)throw Error(done?.reason||'详情获取失败');
      qualificationStore=await getLocal('bdCreatorQualifications')||{};
      // Do not invalidate an in-flight AI request or its preview. The next preview reads the new cached qualification.
      console.log('[BD资质]',{status:BDC_QUALIFICATION.evaluate(done.qualification||{}).status,fields:done.qualification?Object.keys(done.qualification):[]});if(key===BDC_QUALIFICATION.key(qualificationIdentity().shopId,qualificationIdentity().name)&&!BDC_QUALIFICATION.hasData(done.qualification)){qualificationFailed=true;qualificationError='人工判断：没读到资质数据（不缓存，下次打开对话自动重查，也可点刷新）';}
    }catch(e){const live=qualificationIdentity(),isCurrent=key===BDC_QUALIFICATION.key(live.shopId,live.name);if(isCurrent){qualificationFailed=!/延后|稍后|间隔|进行中/.test(e.message);qualificationError='人工判断：'+String(e.message||'资质查询失败')+'（不缓存，下次打开对话自动重查）';}console.log('[BD资质]',{方式:'后台标签页',阶段:isCurrent?'查询失败（不影响AI）':'旧达人查询已结束，忽略旧错误',耗时Ms:Date.now()-qualificationAttemptAt});if(isCurrent&&/延后|稍后|间隔|进行中/.test(e.message))setTimeout(()=>{qualificationAttemptAt=0;void qualificationTick();},3100);}
    finally{qualificationBusy=false;renderQualification();
      // 查询期间切换了达人：查完马上查当前这个，不用等页面变化
      const now=BDC_QUALIFICATION.key(qualificationIdentity().shopId,qualificationIdentity().name);if(now!==key)setTimeout(()=>void qualificationTick(),300);}
  }
  document.addEventListener('focusout',()=>{setTimeout(()=>void qualificationTick(),150);});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.bdCreatorQualifications){qualificationStore=changes.bdCreatorQualifications.newValue||{};qualificationLoaded=true;if(recommendationReady(readCard()))updateReply(true);renderQualification();renderDecision();}});

  let aiReadRefreshing = false, aiReadAttemptAt = 0;
  function aiReadCounts() {
    const rows=cleanBuffer(), creators=rows.filter(m=>['creator','达人'].includes(m.sender||m.role)&&String(m.text||'').trim());
    return { total:rows.length, creator:creators.length, bd:rows.filter(m=>m.sender==='bd').length,
      unknown:rows.filter(m=>m.sender==='unknown').length, system:rows.filter(m=>m.sender==='system').length, media:rows.filter(m=>m.images?.length).length, missingOriginal:creators.filter(m=>m.noOrig).length,
      originalStatus:origReadStatus.code };
  }
  function aiReadSummary() { const d=aiReadCounts();return `（共${d.total}条，达人${d.creator}条，我方${d.bd}条，未识别${d.unknown}条，系统${d.system}条，含图片${d.media}条，缺原文${d.missingOriginal}条）`; }
  async function refreshAIContext(manual = false) {
    if (aiReadRefreshing || scanning && !manual) return false;
    if (!contextAlive() || config.aiEnabled===false || config.killSwitch || runState.inviteRunning || runState.batchRunning || runState.singleRunning) return false;
    if (!manual && Date.now()-aiReadAttemptAt<3000) return false;
    const identity=()=>JSON.stringify([cardKeyOf(readCard()),replyShopChoiceKey(),selectedAIModel()]);
    const initial=identity();
    aiReadRefreshing=true;aiReadAttemptAt=Date.now();
    const started=Date.now();
    try {
      for(let round=0;round<3;round++) {
        const waitStart=Date.now();
        while(scanning && Date.now()-waitStart<4000) {
          if(!contextAlive() || config.killSwitch || identity()!==initial)return false;
          await sleep(100);
        }
        if(scanning || !contextAlive() || config.killSwitch || identity()!==initial || (!manual && !passiveAIEnabled()))return false;
        const read=await scan({forceOriginal:true});
        if(identity()!==initial)return false;
        console.log('[BD读取]',{阶段:'AI前重新读取',轮次:round+1,...aiReadCounts(),耗时Ms:Date.now()-started});
        if(read && !aiContextUnavailable())return true;
        if(round<2)await sleep(350);
      }
      return false;
    } catch (_) {
      console.log('[BD读取]',{阶段:'重新读取失败',原因:'LOCAL_READ_FAILED',耗时Ms:Date.now()-started});
      return false;
    } finally { aiReadRefreshing=false; }
  }
  function aiContextUnavailable(){
    if(!globalThis.BDC_REPLY)return '话术库未加载，请在扩展管理页重新加载插件，再刷新聊天页';
    if(!replyShop())return '未识别当前店铺，请在话术店铺选项中选择正确的店铺';
    const live=readCard();
    if(!live?.name)return '右侧达人资料卡未加载，请先打开一个达人会话';
    if(!recommendationReady(live) || progressIdentityMismatch(live))return '当前达人聊天数据正在同步，请等待消息加载；不会使用上一位达人的内容';
    const rows=cleanBuffer();
    if(!rows.length)return '当前聊天读取到0条消息，请等待聊天消息加载后重试';
    if(!rows.some(m=>['creator','达人'].includes(m.sender||m.role)&&String(m.text||'').trim()))return '当前未读到达人的文字消息'+aiReadSummary()+'；请检查是否仅加载了我方消息，或消息角色未识别';
    if(creatorTailNoOrig(buffer))return '达人最新消息的原文尚未读取'+aiReadSummary()+(origReadStatus.code==='bridge_unavailable'?'；页面原文读取通道未响应，请重新加载扩展并刷新聊天页':'；请尝试关闭网页翻译，再点AI推荐重新读取');
    if(config.aiEnabled===false)return '设置中的AI推荐已关闭';
    if(config.killSwitch)return 'killSwitch已启用，AI推荐已停止';
    if(runState.inviteRunning||runState.batchRunning||runState.singleRunning)return '批量任务运行中，请结束后再手动推荐';
    return '';
  }
  async function waitForPurchaseQualification() {
    const scope=currentRuleScope();
    const id=()=>{const {shopId,name}=qualificationIdentity();return BDC_QUALIFICATION.key(shopId,name);};
    const target=id();
    if(currentDecision().manual || qualificationFollowup().skip)return;
    const deadline=Date.now()+32000;
    // A timer may already be fetching details for this creator or the previous one.
    while(qualificationBusy && scope===currentRuleScope() && Date.now()<deadline)await sleep(150);
    if(scope!==currentRuleScope() || id()!==target)throw Error('资质查询对象已切换，请在当前对话重新生成。');
    if(!qualificationCurrent(true) && !qualificationBusy)await qualificationTick(false);
    if(scope!==currentRuleScope() || id()!==target)throw Error('资质查询对象已切换，请在当前对话重新生成。');
    if(currentDecision().manual || qualificationFollowup().skip)return;
    if(!qualificationCurrent(true) || currentDecision().code==='pending')
      throw Error('本轮须先确认达人资质。'+qualificationView().text+'；请在资质栏核对后再生成。');
  }
  async function prepareStage1Preview(contextRefreshed = false){
    if(!contextRefreshed && !await refreshAIContext(true))throw Error(aiContextUnavailable()||'聊天刚发生变化或读取正在进行，请稍后再点预览');
    const review=currentDecision().humanReview;if(review?.required)throw Error(review.reason);
    const unavailable=aiContextUnavailable();if(unavailable)throw Error(unavailable);
    await waitForPurchaseQualification();
    const key=syncStage1Fence(),aliases=aiAliases();let source=buffer.filter(m=>!stage1UntrustedKeys.has(keyOfStage1(m)));if(stage1BufferShopKey&&stage1BufferShopKey!==replyShopChoiceKey()){const room=document.querySelector('[class*="chatRoom-"] .chatd-scrollView-content')||document.querySelector('[class*="chatRoom-"] .chatd-scrollView');if(!room)throw Error('店铺已切换，当前消息区域尚未就绪。');await fillOrig(room);source=extract(room);}const clean=globalThis.BDC_MSG?BDC_MSG.normalize(source):source;
    const context=BDC_STAGE1_CONTEXT.prepare(clean,{aliases,excludedUnverified:Math.max(0,buffer.length-source.length)});
    context.creatorQualification=BDC_QUALIFICATION.payload(qualificationCurrent(true),config.creatorQualification);
    context.decisionOverride=currentDecision().manual?currentDecision().code:null;
    if(progressError && progressSnapshot && !attachedProgress())throw Error('进度卡尚未同步：'+progressError);
    const result=await chrome.runtime.sendMessage({type:'BD_AI_PREVIEW',value:{progressCard:attachedProgress(),...aiShopInfo(),contentBuild:CONTENT_BUILD,modelId:selectedAIModel(),conversationToken:stage1ConversationToken,context}});
    if(key!==stage1Key())throw Error('会话或店铺已切换，预览已丢弃。');
    if(!result?.ok)throw Object.assign(Error(aiFailureText(result)),{previewFailure:result?.code});stage1Preview=result;renderAICards();return result;
  }
  const keyOfStage1=m=>key(m);

  let manualFeedback=null;
  function currentManualNotice(){
    return manualFeedback?.view===aiView&&manualFeedback.key===stage1Key()?manualFeedback.message:'';
  }
  async function manualRecommendation(){
    manualFeedback=null;
    const result=await generateAI(true);
    if(!result?.ok&&result?.reason&&((!result.apiAttempted&&!result.requestId)||!aiView.error?.startsWith(result.reason))){
      manualFeedback={view:aiView,key:stage1Key(),message:result.reason};
      renderAICards();
    }
    return result;
  }
  function renderAICards(blocked=''){
    if(!ui?.replyBox)return;const aiRoot=ensureReplyRegions().ai;renderDecision();if(stage1Fence&&stage1Fence!==stage1Key()){stage1Preview=null;stage1Fence='';stage1ConversationToken='';}const manualNotice=currentManualNotice();const signature=JSON.stringify([stage1Key(),manualNotice,modelChanging,blocked,replyLanguage(replyShop()),config.killSwitch,config.aiEnabled,config.aiAutoRecommend,runState.inviteRunning,runState.batchRunning,runState.singleRunning,stage1Preview?.previewId,aiView]);if(signature===stage1RenderSignature&&ui.replyBox.querySelector('.aiReplyHeader'))return;stage1RenderSignature=signature;let header=ui.replyBox.querySelector('.aiReplyHeader');
    if(!header){header=document.createElement('div');header.className='aiReplyHeader';header.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';const status=document.createElement('span');status.className='aiReplyStatus';status.style.cssText='font-size:12px;color:#666;flex:1';const preview=document.createElement('button');preview.textContent='本次发送内容预览';preview.className='aiPreview';preview.onclick=()=>void prepareStage1Preview().catch(e=>{aiView.error=e.message;renderAICards();});const button=document.createElement('button');button.textContent='AI 推荐';button.className='aiRethink';button.onclick=()=>void manualRecommendation();const modelLabel=document.createElement('label');modelLabel.textContent='回复模型：';const select=document.createElement('select');select.className='aiModelSelect';select.setAttribute('aria-label','回复模型');for(const m of Object.values(globalThis.BDC_AI_MODELS.MODELS)){const o=document.createElement('option');o.value=m.id;o.textContent=m.label;select.append(o);}select.onchange=()=>void setAIModel(select.value).catch(e=>{aiView.error=e.message;renderAICards();});modelLabel.append(select);const autoLabel=document.createElement('label');const autoInput=document.createElement('input');autoInput.type='checkbox';autoInput.className='aiAutoRecommend';autoInput.onchange=()=>void setAutoRecommend(autoInput.checked);autoLabel.append(autoInput,' 打开对话自动AI推荐（会产生调用费用，只展示不发送）');header.append(modelLabel,status,preview,button,autoLabel);aiRoot.append(header);renderQualification();
      const warning=document.createElement('div');warning.className='aiHandoff';warning.style.cssText='background:#fff3cd;padding:6px';const analysis=document.createElement('details');analysis.className='aiAnalysis';const summary=document.createElement('summary');summary.textContent='AI 分析摘要';const body=document.createElement('pre');body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';analysis.append(summary,body);const input=document.createElement('details');input.className='aiInputPreview';const title=document.createElement('summary');title.textContent='本次发送内容预览（脱敏后实际请求）';const content=document.createElement('pre');content.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;overflow:auto';input.append(title,content);const meta=document.createElement('small');meta.className='aiPreviewSummary';const cards=document.createElement('div');cards.className='aiCards';aiRoot.append(warning,analysis,input,meta,cards);
    }
    header.querySelector('.aiAutoRecommend').checked=config.aiAutoRecommend!==false;header.querySelector('.aiModelSelect').value=selectedAIModel();header.querySelector('.aiModelSelect').disabled=modelChanging;
    const review=currentDecision().humanReview;
    const disabled=review?.required||!!blocked||ruleBlocked||config.aiEnabled===false||config.killSwitch===true||runState.inviteRunning||runState.batchRunning||runState.singleRunning;
    header.querySelector('.aiRethink').disabled=disabled||aiView.loading;header.querySelector('.aiRethink').textContent=aiView.error?'重试生成':'AI 推荐';header.querySelector('.aiPreview').disabled=disabled||aiView.loading;
    header.querySelector('.aiReplyStatus').textContent='v0.9.160 · 当前模型：'+selectedAIModelLabel()+' · '+(review?.required?review.reason:aiView.loading?'AI推荐中（不发送）…':manualNotice||aiView.error||aiView.warning||(disabled?'AI推荐暂不可用：'+aiDisabledReason(blocked):currentDecision().code==='pending'?'等待达人资质确认，再生成合作回复':(config.aiAutoRecommend!==false?'自动推荐已开启：等聊天与资质就绪，同一对话最多自动提交一次模型；失败可点重试生成。只展示，不发送':'自动推荐已关闭：请手动点AI推荐')));
    const warning=ui.replyBox.querySelector('.aiHandoff');warning.hidden=!review?.required&&!aiView.handoff;warning.textContent=review?.required?review.reason:aiView.handoff?'建议转人工：'+aiView.reason:'';
    const an=ui.replyBox.querySelector('.aiAnalysis');an.hidden=!aiView.analysis;an.querySelector('summary').textContent=aiView.analysis?'AI 分析：'+(aiView.analysis.workflowState||aiView.analysis.stage||'待判断')+' · '+(aiView.analysis.intent||''):'AI 分析摘要';an.querySelector('pre').textContent=aiView.analysis?JSON.stringify(aiView.analysis,null,2):'';
    const inp=ui.replyBox.querySelector('.aiInputPreview');inp.hidden=!stage1Preview;inp.querySelector('pre').textContent=stage1Preview?JSON.stringify(stage1Preview.inputPreview,null,2):'';
    const meta=aiView.preview||stage1Preview?.materialSummary||{};ui.replyBox.querySelector('.aiPreviewSummary').textContent=[meta.manualStatus==='approved'?'已审核手册 '+meta.manualVersion:'手册未审核（不存在时仅用本店资料与当前上下文）',meta.caseCount!==undefined?'案例 '+meta.caseCount+' 段（候选结果待核实）':'',aiView.diagnostics?.estimatedInputTokens?'输入估计 '+aiView.diagnostics.estimatedInputTokens+' token（不设上限，仅防超出模型上下文）':'',meta.requestId?'请求 '+meta.requestId:'',meta.inputTokens!=null?'输入/输出 '+meta.inputTokens+'/'+meta.outputTokens+' token':'',meta.cost!=null?'估算费用 $'+meta.cost:'',meta.elapsedMs!=null?'耗时 '+meta.elapsedMs+'ms':''].filter(Boolean).join(' · ');
    const list=ui.replyBox.querySelector('.aiCards');list.replaceChildren();if(disabled)return;const language=replyLanguage(replyShop());
    for(const [i,card]of (review?.required?[]:aiView.cards).entries()){const box=document.createElement('div');box.className='rpItem';const badge=document.createElement('b');badge.textContent='AI'+(aiView.best===i+1?' · 推荐':'')+' · '+(card.risk||'待判风险')+(meta.manualStatus!=='approved'?' · 手册未审核':'');const text=document.createElement('div');text.className='rpTh open';text.textContent=language==='en'?card.en:card.local;const zh=document.createElement('div');zh.className='rpZh';zh.textContent=card.zh;const why=document.createElement('small');why.textContent=card.why||card.rationale||'';const issues=document.createElement('div');issues.style.color='#b42318';issues.textContent=[...(card.issues||[]),...(aiView.safety?.issues||[])].map(x=>(x.label||x.rule)+'：'+(x.masked||'')).join('；');const fill=document.createElement('button');fill.textContent='填入';fill.disabled=!!config.killSwitch||workbookBlocked(card);fill.onclick=()=>void useReply({...card,id:card.cardId,text:card.local,th:card.local,ai:true},'fill',language);box.append(badge,text,zh,why,issues,fill);list.append(box);}
  }
  function aiDisabledReason(blocked=''){return blocked||(ruleBlocked?'当前会话原文尚未就绪，请等待后重试':config.aiEnabled===false?'设置中的AI推荐已关闭':config.killSwitch===true?'killSwitch已启用':runState.inviteRunning||runState.batchRunning||runState.singleRunning?'批量任务运行中，请结束后再手动推荐':'未知原因');}
  function aiReconcileSnapshot(){
    const k=JSON.parse(stage1Key()), d=currentDecision();
    const rows=cleanBuffer().filter(m=>m&&['bd','我方','creator','达人'].includes(m.sender||m.role)&&String(m.text||'').trim());
    const facts=rows.map(m=>[(m.sender||m.role)==='我方'?'bd':(m.sender||m.role)==='达人'?'creator':m.sender||m.role,String(m.text||'').trim()]);
    return {identity:k.identity,shop:k.shop,model:k.model,facts,
      decision:JSON.stringify({code:d.code,sceneV3:d.sceneV3,workflow:d.workflow,scenario:d.scenario?.key,flow:d.flow?.next,missing:d.scenario?.orderFollowUp?.missing,progress:k.progress,manual:d.manual,humanReview:!!d.humanReview?.required})};
  }
  async function reconcileAIResult(before,result){
    const unchangedIdentity=()=>{const k=JSON.parse(stage1Key());return ['identity','shop','model'].every(x=>before[x]===k[x]);};
    if(!unchangedIdentity())return {ok:false,reason:'当前达人、店铺或模型已切换'};
    if(!await refreshAIContext(true))return {ok:false,reason:aiContextUnavailable()||'当前消息重新读取未完成'};
    const after=aiReconcileSnapshot();
    if(!unchangedIdentity())return {ok:false,reason:'重新读取期间达人、店铺或模型切换'};
    // Earlier history may be appended, but every request message and the current turn
    // must remain intact. A new reply or edited promise needs a new review.
    const offset=after.facts.length-before.facts.length;
    const sameTurn=before.facts.length>0&&offset>=0&&before.facts.every((m,i)=>JSON.stringify(m)===JSON.stringify(after.facts[offset+i]));
    if(!sameTurn)return {ok:false,reason:'重新读取发现新的消息或原消息被更正'};
    if(after.decision!==before.decision)return {ok:false,reason:'当前资质或业务流程已改变回复方向'};
    const d=currentDecision();
    const compatible=(result.replies||[]).filter(c=>!(BDC_DECISION.check(c,d)||[]).length);
    if(!compatible.length)return {ok:false,reason:'已生成候选与当前业务决策冲突'};
    const selected=result.replies[(result.best||1)-1];
    result.replies=compatible;
    result.best=Math.max(0,compatible.indexOf(selected))+1;
    console.log('[BD AI]',{阶段:'重新读取并复核通过',历史新增条数:offset,候选数:compatible.length});
    return {ok:true};
  }
  function passiveAIEnabled() {
    return contextAlive() && chatRoute() && replyPanelActive() && document.visibilityState === 'visible' &&
      config.aiAutoRecommend !== false && config.aiEnabled !== false && !config.killSwitch && !modelChanging &&
      !runState.autoReplyRunning && !runState.inviteRunning && !runState.batchRunning && !runState.singleRunning && !qualificationTyping();
  }
  async function generateAI(manual=false){
    const initialSerial=aiGenerationSerial;
    if (!manual && (!passiveAIEnabled() || aiReadRefreshing || aiOpenGate.busy || aiView.loading)) return;
    const stopped=(reason,apiAttempted=false,requestId='')=>{console.log('[BD AI]',{阶段:'生成退出',原因:reason,apiAttempted,requestId,contentBuild:CONTENT_BUILD});return {ok:false,reason,apiAttempted,requestId};};
    if(aiReadRefreshing)return stopped('聊天原文正在读取，尚未请求模型');
    if(manual && (aiOpenGate.busy || aiView.loading))return stopped('已有AI请求执行中，未重复请求');
    // Refresh before decisions and request signatures. The scan renders rules but may
    // recursively schedule auto AI; aiReadRefreshing prevents that from starting a request.
    if((manual || aiContextUnavailable()) && !aiOpenGate.busy && !aiView.loading) {
      if (!manual) {
        if (scanning || !recommendationReady(readCard()) || Date.now()-aiReadAttemptAt<3000) return;
        const rows = cleanBuffer();
        const key = JSON.stringify([aiOpenScope(), selectedAIModel(), rows.length,
          rows.slice(-8).map(m => [m.sender, m.text, !!m.noOrig])]);
        if (key === passiveReadKey) return;
        passiveReadKey = key;
      }
      const refreshed=await refreshAIContext(manual);
      if(!refreshed){if(!manual)return;aiView.error=aiContextUnavailable()||'聊天刚发生变化或读取正在进行，请稍后再点推荐';renderAICards();return stopped(aiView.error);}
    }
    if (!manual && !passiveAIEnabled()) return;
    const review=currentDecision().humanReview;if(review?.required){if(!manual && aiView.handoff && aiView.reason===review.reason)return;aiEpoch++;aiView={key:'',cards:[],loading:false,handoff:true,reason:review.reason,error:''};stage1Preview=null;renderAICards();return stopped('需要人工确认：'+review.reason);}
    const scope=aiOpenScope();
    if(!manual){
      const cached=aiOpenCache.get(scope);if(cached&&cached.key===stage1Key()&&!aiView.loading&&aiView.key!==cached.key){aiView=cached;renderAICards();}
      const allowed=contextAlive()&&config.aiAutoRecommend!==false&&config.aiEnabled!==false&&!config.killSwitch&&!modelChanging&&document.visibilityState==='visible'&&!qualificationTyping()&&!runState.inviteRunning&&!runState.batchRunning&&!runState.singleRunning&&!runState.autoReplyRunning&&!aiContextUnavailable();
      if(!aiOpenGate.ready({scope,key:stage1Key(),allowed,qualificationReady:qualificationFollowup().skip||!!qualificationCurrent(true)||qualificationFailed}))return;
    }
    if(aiOpenGate.busy)return stopped('已有AI请求执行中，未重复请求');

    const blocked=aiContextUnavailable()||(aiView.loading?'上一条AI请求仍在执行':'');if(blocked){aiView.error=blocked;console.log('[BD AI]',{阶段:'点击被明确阻断',原因:blocked,contentBuild:CONTENT_BUILD});renderAICards();return stopped(blocked);}
    try { await waitForPurchaseQualification(); }
    catch(e){aiView.error=e.message;renderAICards();return stopped(e.message);}
    if (!manual && !passiveAIEnabled()) return;
    if(scope!==aiOpenScope())return stopped('会话已切换，请重新生成');
    if(initialSerial!==aiGenerationSerial || !aiOpenGate.start(scope,manual,stage1Key()))return stopped('AI请求入口已处理本次推荐，未重复请求');
    aiGenerationSerial++;
    aiOpenCache.delete(scope);
    let current=syncStage1Fence();const epoch=++aiEpoch,before=aiReconcileSnapshot();aiView={key:current,cards:[],loading:true,error:'',handoff:false};renderAICards();
    let apiAttempted=false,requestId='';
    try{
      const entry=workbookTurnReply(currentDecision());
      if(entry){
        aiView={key:current,cards:[{...entry,local:entry.text,cardId:entry.id,why:entry.scene,risk:'标准话术'}],best:1,loading:false,error:''};
        return {ok:true,key:current,epoch,generated:false};
      }
      console.log('[BD AI]',{阶段:manual?'手动点击→读取/脱敏/本地检索':'打开对话自动推荐→读取/脱敏/本地检索',contentBuild:CONTENT_BUILD});const prepared=await prepareStage1Preview(true);console.log('[BD AI]',{阶段:'本地预览已完成→请求模型',requestId:prepared.requestId});requestId=prepared.requestId||'';if(epoch!==aiEpoch||current!==stage1Key()||config.killSwitch||(!manual&&!passiveAIEnabled()))return stopped('预览期间聊天、面板或推荐状态发生变化，未请求模型',false,requestId);
      apiAttempted=true;
      const result=await chrome.runtime.sendMessage({type:'BD_AI_GENERATE',value:{progressCard:attachedProgress(),trigger:manual?'manual':'conversation_open',contentBuild:CONTENT_BUILD,previewId:prepared.previewId,modelId:prepared.model,conversationToken:stage1ConversationToken}});
      if(config.aiEnabled===false||config.killSwitch||(!manual&&config.aiAutoRecommend===false))return stopped('AI已停止，未填入',true,requestId);
      if(epoch!==aiEpoch||current!==stage1Key()){
        if(!result?.ok)return stopped(aiFailureText(result),true,requestId);
        const checked=await reconcileAIResult(before,result);
        if(!checked.ok||epoch!==aiEpoch)return stopped('AI已生成但未填入：'+(checked.reason||'推荐请求已被替换'),true,requestId);
        current=syncStage1Fence();
      }
      if(!result?.ok){
        const safeBeforeSend=['AI_NETWORK','AI_TIMEOUT'].includes(result?.code) && result?.diagnostics?.arkTransport?.retrySafeBeforeSend===true;
        throw Object.assign(Error(aiFailureText(result)),{safeBeforeSend});
      }
      console.log('[BD AI]',{阶段:'模型已返回→显示卡片',requestId:result.requestId,inputTokens:result.preview?.inputTokens,outputTokens:result.preview?.outputTokens,候选数:result.replies?.length});aiView={key:current,cards:result.replies.map(c=>({...c,step:result.analysis.stage})),analysis:result.analysis,best:result.best,safety:result.safety,diagnostics:result.diagnostics,preview:result.preview,loading:false,handoff:result.handoff,reason:result.reason,warning:result.validationMessage||'',error:''};for(const c of aiView.cards)void aiEvent(c,'shown');return {ok:true,key:current,epoch,requestId:result.requestId||requestId,generated:true};
    }catch(e){console.log('[BD AI]',{阶段:'请求失败',原因:e.message,contentBuild:CONTENT_BUILD});if(epoch===aiEpoch&&current===stage1Key()){
        const transientPreviewFailure=!apiAttempted&&['AI_LOCAL_OFFLINE','AI_LOCAL_TIMEOUT','AI_CLIENT_STORAGE'].includes(e.previewFailure);
        const scheduled=!manual&&(transientPreviewFailure||e.safeBeforeSend===true)&&aiOpenGate.retryBeforeSendOnce(scope,current);
        const hint=scheduled?' · 本次尚未提交模型。此对话保持打开时，15 秒后重试一次。':'';
        aiView={key:current,cards:[],loading:false,error:e.message+hint};
      }
      return stopped(e.message,apiAttempted,requestId);
    }finally{
      aiOpenGate.finish();
      if(epoch===aiEpoch){
        aiView.loading=false;
        if(current===stage1Key()&&!aiView.error&&(aiView.cards.length||aiView.handoff)){
          aiOpenCache.set(scope,aiView);
          if(aiOpenCache.size>30)aiOpenCache.delete(aiOpenCache.keys().next().value);
        }
        renderAICards();
      }
    }
  }
  // ===== 0.9.127 自动回复「未回复」达人 =====
  // 流程：点左侧「未回复」→ 按所选时间顺序打开会话 → ① 查资质 → ② 读聊天、定位阶段（决策 / 买样返款步骤）→ ③ AI 推荐（当前所选模型）+ 规则推荐 → 发送最优一条。
  // 资质不符或未确认时发拒绝话术 jj,1；AI 失败 / 被拦 / 建议转人工时发规则推荐第一条；买样返款只发方案 B（qq,4）。默认试运行：只填入、不发送。
  const autoReply = { running: false, stop: false, dry: true, done: new Set(), log: [], stats: {} };
  // 独立的本机业务档案；不写入 replyLog / AI 技术日志，不改变选话术和发送规则。
  async function arArchiveSave(record) {
    try {
      if (!contextAlive()) throw Error('context');
      await BDC_AUTO_REPLY_ARCHIVE.save(chrome.storage.local, record);
    } catch {
      autoReply.stop = true;
      autoReply.archiveError = '自动回复记录保存失败，任务已停止。请先导出已有记录并检查浏览器存储；刚才一条如正在发送，请人工核对。';
      renderAutoReply();
      throw Error(autoReply.archiveError);
    }
  }
  function arArchiveStage(record) {
    const d = currentDecision(), sc = d.scenario && globalThis.BDC_SCENARIOS?.BYKEY[d.scenario.key];
    record.stage = d.sceneV3 ? d.label : sc?.stage || BDC_DECISION.LABELS[d.code] || d.code || '';
    record.scene = d.sceneV3 ? d.sceneV3.key + ' ' + d.label : sc ? sc.id + ' ' + sc.name : '';
    record.decision = d.code || '';
  }
  async function arOne(name,scanned) {
    const record = BDC_AUTO_REPLY_ARCHIVE.create({ creator: name, shop: aiShopInfo(), bdName: config.bdName, dry: autoReply.dry, version: '0.9.160' });
    let outcome;
    try {
      await arArchiveSave(record);
      outcome = await arOneBody(name, record,scanned);
      return outcome;
    } catch (e) {
      if(e.code==='AR_MANUAL_HOLD' || e.code==='AR_SCOPE_STOP'){
        outcome={kind:'stopped',reason:e.message};
        return outcome;
      }
      outcome = { kind: 'fail', reason: String(e.message || '处理失败') };
      throw e;
    } finally {
      BDC_AUTO_REPLY_ARCHIVE.finish(record, outcome);
      // If the browser dies mid-send the previous persisted state stays "sending", never "sent".
      await arArchiveSave(record);
    }
  }
  async function arOpenExport() {
    try {
      const r = await chrome.runtime.sendMessage({ type: 'BD_AUTO_REPLY_EXPORT_OPEN' });
      if (!r?.ok) throw Error('open');
    } catch { autoReply.archiveError = '导出页未打开，请重新加载插件后刷新页面，再点“导出自动回复 Excel”。'; renderAutoReply(); }
  }
  function arLog(name, kind, detail = '') {
    autoReply.log.unshift(new Date().toLocaleTimeString() + ' ' + (name || '-') + ' · ' + kind + (detail ? '：' + detail : ''));
    if (autoReply.log.length > 200) autoReply.log.length = 200;
    console.log('[BD自动回复]', name || '-', '|', kind, '|', detail);
    renderAutoReply();
  }
  async function arPause(ms) { const until = Date.now() + ms; while (Date.now() < until && !autoReply.stop && contextAlive()) await sleep(250); return !autoReply.stop && contextAlive(); }
  const arSameName = (a, b) => !!a && inviteNormalize(a).toLowerCase() === inviteNormalize(b).toLowerCase();
  // 等右侧资料卡和聊天内容都换成这个达人，并且聊天内容稳定 0.8 秒
  async function arWaitChat(name) {
    let stable = '', since = Date.now();
    await autoWait(() => {
      const c = readCard(), box = document.querySelector(AUTO_SELECTORS.wheelContent);
      if (!box || !(arSameName(c.name, name) || arSameName(c.header, name))) return false;
      const t = invitationMessageText(box);
      if (t !== stable) { stable = t; since = Date.now(); }
      return Date.now() - since >= 800;
    }, 12000, '聊天内容没有切换到这个达人');
    for (let i = 0; i < 20 && !sameAsHeader(card); i++) { await scan(); if (!sameAsHeader(card)) await sleep(300); }
    if (!sameAsHeader(card)) throw new Error('资料卡没有刷新到这个达人');
  }
  // 正式发送：和批量邀请同一套发送 + 确认（聊天区出现这条、输入框清空），不重试
  async function arSend(name, text) {
    const want = inviteNormalize(text), before = inviteLastMessage(want);
    try { await mainRequest('BD_INVITE_SEND', name, 30000, { text }); }
    catch (e) { if(e.code==='AR_MANUAL_HOLD' || e.code==='AR_SCOPE_STOP')throw e; if (!e.data?.clicked || e.message === '发送按钮无效') return { ok: false, reason: e.message }; }
    let appeared = false, cleared = false;
    for (const end = Date.now() + INVITE_CONFIRM_MS; Date.now() < end;) {
      const now = inviteLastMessage(want), last = now.last;
      const mine = !!last && ((last.sender === 'bd' && inviteNormalize(last.text).includes(want)) || (last.sender !== 'creator' && inviteNormalize(last.text) === want));
      appeared = mine && (now.count > before.count || !before.last || inviteNormalize(before.last.text) !== inviteNormalize(last.text));
      cleared = !inviteNormalize(inviteEditorText());
      if (appeared && cleared) break;
      await sleep(300);
    }
    return appeared && cleared ? { ok: true } : { ok: false, reason: '发送未确认（可能已发出，请人工看一眼，不会重发）' };
  }
  function reportedQualifyingSales(text) {
    const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,tatlo:3,apat:4,lima:5,tiga:3,empat:4,ba:3,bốn:4,สาม:3,สี่:4,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
    const quantity='(\\d+|'+Object.keys(numbers).join('|')+')';
    const countPrefix='(?:(?:more than|over|at least|only|hơn|higit sa|lebih dari(?:pada)?|มากกว่า|超过|至少|超過)\\s*)?';
    const boundary='(?=\\s|[个件款单筆笔以多+,，。!?？]|ชิ้น|$)';
    const verbs=[
      /\bi(?:'ve| have)? (?:already |just |only )*(?:sold)\s+/,
      /\bi(?:'ve| have)? (?:already )?made\s+(?=[^,，.!?]{1,25}\bsales?\b)/,
      /\bi (?:already )?have\s+(?=[^,，.!?]{1,25}\bsales?\b)/,
      /\b(?:sold na(?: po)?(?: ako)?(?: ng)?|nakabenta(?: na)?(?: po)?(?: ako)?(?: ng)?|saya (?:dah |sudah )?jual|saya (?:telah |sudah )?menjual|(?:tôi|mình) đã bán(?: được)?)\s+/,
      /(?:我|我们)?(?:已(?:经)?|刚刚|只)?(?:卖出|售出|销售|售卖|卖)(?:了)?\s*/,
      /ขาย(?:ได้|ไป)(?:แล้ว)?\s*/
    ];
    const sale=new RegExp('(?:'+verbs.map(v=>v.source).join('|')+')'+countPrefix+quantity+boundary,'iu');
    const clauses=text.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").split(/(?<!\d)\.|\.(?!\d)|[!。！;；\n]|,\s*(?=(?:but|actually|sorry|i meant)\b)|，(?=其实|说错)/u);
    let qualifying=false;
    for(const clause of clauses){
      const match=clause.match(sale);
      if(/\b(?:haven't sold|have not sold|never sold|i meant)\b|还没卖|没有卖|说错/iu.test(clause))qualifying=false;
      if(!match)continue;
      const prefix=clause.slice(0,match.index);
      const after=clause.slice(match.index+match[0].length);
      if(/\b(?:if|when|once|unless|wish|whether|said you|did you)\b|如果|假如|等我|要是|你|他们|她们|他|她|还没|没有|未曾|ถ้า|nếu|kung|jika/iu.test(prefix))continue;
      if(/^\s*(?:pesos?|baht|dollars?|php|thb|rm|usd|vnd|元|比索|泰铢|%|percent|บาท)|^\s*\.\d/iu.test(after))continue;
      qualifying=Number(numbers[match[1]] ?? match[1])>=3;
    }
    return qualifying;
  }
  function workbookTurnReply(d) {
    if(!d.useWorkbookReply || d.humanReview?.required || !d.sceneV3)return null;
    return BDC_SCENE_V3.cards(d.shop,d.sceneV3.key,d.sceneV3)[0];
  }
  function qualificationReply(d, messages, shop) {
    if(d.humanReview?.required || (d.manual && d.code!=='reject_qualification'))return null;
    const rows=messages.filter(m=>m.sender==='creator'||m.sender==='bd');
    const lastSeller=rows.findLastIndex(m=>m.sender==='bd');
    const turn=rows.slice(lastSeller+1).map(m=>m.text||'').join('\n').trim();
    if(!turn || rows.slice(lastSeller+1).some(m=>m.noOrig))return null;
    const failed=d.qualification?.status==='fail';
    const rejected=d.code==='reject_qualification' && failed && (!d.sceneV3 || d.sceneV3.key==='A01');
    const followup=['not_applicable','pending','polite_close'].includes(d.code) &&
      (!d.workflow || ['courtesy_reply','rejection_thanks','new_creator_qualification'].includes(d.workflow)) && !d.sceneV3;
    if(!rejected && !followup)return null;
    const previous=rows[lastSeller]?.text||'';
    const rejectionContext=/unable to (?:offer|provide|send)|(?:cannot|can.t) (?:offer|provide|send)|(?:not|don.t) (?:yet )?meet.{0,32}(?:criteria|requirements)|(?:sell|sales).{0,30}(?:three|3).{0,80}(?:apply|sample)|(?:暂时无法|暂时不能|不符合).{0,18}(?:寄样|样品|标准)|(?:卖出|月销).{0,12}[3三].{0,24}(?:申请|寄样)/iu.test(previous) && /sample|样品|寄样/i.test(previous);
    const priorCard=BDC_DECISION.entry(shop);
    const priorTexts=priorCard?[priorCard.text,priorCard.en,priorCard.zh]:[];
    if(globalThis.BDC_SCENE_V3?.supports(shop)){
      const card=BDC_SCENE_V3.cards(shop,'A01')[0];
      if(card)priorTexts.push(card.text,card.en,card.zh);
    }
    const priorRefusal=rejectionContext || priorTexts.some(t=>t && previous.trim()===t.trim());
    if(!rejected && !priorRefusal && !failed)return null;
    const market=shop.split('_')[0];
    const copy={
      check:{en:"Thanks for letting me know! I'll check the sales records on our side and get back to you.",zh:'好的，谢谢您告诉我！我会查一下后台的销售记录，稍后回复您。',TH:'ขอบคุณที่แจ้งนะคะ เดี๋ยวขอตรวจสอบยอดขายในระบบ แล้วจะกลับมาแจ้งให้ทราบค่ะ',MY:'Terima kasih kerana memaklumkan kami! Saya akan semak rekod jualan dan hubungi anda semula.',VN:'Cảm ơn bạn đã cho mình biết! Mình sẽ kiểm tra doanh số trên hệ thống rồi phản hồi lại bạn nhé.'},
      thanks:{en:'Thank you for understanding. Have a lovely day!',zh:'谢谢您的理解，祝您今天愉快！',TH:'ขอบคุณที่เข้าใจนะคะ ขอให้วันนี้เป็นวันที่ดีค่ะ',MY:'Terima kasih kerana memahami. Semoga hari anda menyenangkan!',VN:'Cảm ơn bạn đã thông cảm. Chúc bạn một ngày tốt lành!'}
    };
    const simpleAck=/^(?:(?:ok(?:ay)?|sure|noted|understood|thanks|thank you|so much|very much|po|salamat|opo|sige|好的?|谢谢|明白了?|收到|ขอบคุณ(?:ค่ะ|ครับ)?|โอเค|terima kasih|baik|cảm ơn|vâng|dạ)|[\s,，。.!！🙏😊❤️])+$/iu;
    let entry, source, handoff='';
    if(reportedQualifyingSales(turn)){
      const c=copy.check;source='达人自述销量达标 · 回复后查后台';
      entry={id:'sales-check',en:c.en,zh:c.zh,text:c[market]||c.en};
      if(!autoReply.dry)handoff='已回复达人会核查后台。请核对实际销售记录后回复达人。';
    }else if(priorRefusal && simpleAck.test(turn)){
      const c=copy.thanks;source='拒样后致谢';entry={id:'reject-thanks',en:c.en,zh:c.zh,text:c[market]||c.en};
    }else if(rejected){
      entry=BDC_DECISION.ruleOverride(d)?.items?.[0] || priorCard;
      source='资质未达标 · 店铺标准拒绝话术';
    }
    if(!entry)return null;
    const text=replyText(entry,replyLanguage(shop),shop);
    return text ? {texts:[text],entries:[entry],signature:stage1Key(),source,handoff} : null;
  }
  // 其余场景沿用当前会话的 AI 候选。
  async function arPick(name, archive) {
    const shop = replyShop(), d = currentDecision(), language = replyLanguage(shop);
    if(d.humanReview?.required)throw Error(d.humanReview.reason);
    const stage = d.sceneV3 ? d.sceneV3.key + ' ' + d.label : d.code === 'buy_sample_flow' ? '买样返款 · 优惠券下单第' + d.flow.next + '/6步' : BDC_DECISION.LABELS[d.code] || d.code;
    const basis = d.code === 'free_sample_video' && d.freeSample?.matched ? (d.freeSample.time ? d.freeSample.time + ' ' : '') + 'BD「' + d.freeSample.quote + '」' : d.code === 'buy_sample_flow' ? d.flow.basis.slice(-2).join('；') : '';
    const sc = d.sceneV3 ? BDC_SCENE_V3.scene(d.shop,d.sceneV3.key,d.sceneV3) : d.scenario && globalThis.BDC_SCENARIOS?.BYKEY[d.scenario.key];
    const needsAmountCheck = d.sceneV3 && /^是/.test(sc?.handoff||'') && !d.sceneV3.amountConfirmed && !d.sceneV3.paymentConfirmed;
    if(needsAmountCheck && !autoReply.dry)throw Error('请先人工核对本单用券后的金额，再继续自动回复。');
    arLog(name, '② 定位阶段', stage + (basis ? '（依据：' + basis + '）' : '') + (sc && !d.sceneV3 ? ' · ' + BDC_SCENARIOS.describe(d.scenario) : ''));
    const handoff = d.workflow==='delivery_support' && !autoReply.dry ? '已回复达人，请 BD 查询本单派送情况，并把结果告知达人。' : sc && /^是/.test(sc.handoff || '') ? '场景 ' + sc.id + '：' + sc.handoff : '';
    // Bind to identity before refresh, but bind content to the actual request AFTER refresh.
    const identity=()=>JSON.stringify([cardKeyOf(readCard()),replyShop(),replyShopChoiceKey(),selectedAIModel()]);
    const initialIdentity=identity(), waitStarted=Date.now();
    let waited=false;
    while(aiReadRefreshing || aiOpenGate.busy || aiView.loading) {
      waited=true;
      if(autoReply.stop)throw Error('已停止，未填入');
      if(identity()!==initialIdentity)throw Error('会话或模型已切换，未填入旧AI回复');
      if(Date.now()-waitStarted>=120000)throw Error('等待已有AI请求或聊天读取超过120秒，未填入；未追加调用');
      await sleep(150);
    }
    if(autoReply.stop)throw Error('已停止，未填入');
    if(identity()!==initialIdentity)throw Error('会话或模型已切换，未填入旧AI回复');
    // Allow local scans / qualification updates to settle before binding a paid request.
    const settleStart=Date.now();let stableKey=stage1Key(),stableSince=Date.now();
    while(Date.now()-stableSince<600){
      if(autoReply.stop)throw Error('已停止，未填入');
      if(identity()!==initialIdentity)throw Error('会话或模型已切换，未填入旧AI回复');
      if(Date.now()-settleStart>10000)throw Error('聊天或资质连续变化超过10秒，未请求模型；请等待页面加载完成');
      await sleep(150);
      const next=stage1Key();if(next!==stableKey||aiReadRefreshing){stableKey=next;stableSince=Date.now();}
    }
    const reuse=aiView.key===stage1Key() && !aiView.error && (aiView.cards?.length || aiView.handoff);
    const receipt=reuse?{key:aiView.key,epoch:aiEpoch}:await generateAI(true);
    if(identity()!==initialIdentity)throw Error('会话或模型已切换，未填入旧AI回复');
    if (archive && aiView.key === stage1Key()) {
      const meta = aiView.preview || {};
      archive.analysis = aiView.analysis || {}; archive.modelId=meta.model||'';
      archive.candidates = (aiView.cards || []).map((c, i) => ({ ...c, best: i === (aiView.best || 1) - 1 }));
      archive.requestId = meta.requestId || ''; archive.inputTokens = meta.inputTokens; archive.outputTokens = meta.outputTokens; archive.elapsedMs = meta.elapsedMs;
      if (aiView.analysis?.stage) archive.stage = aiView.analysis.stage;
      await arArchiveSave(archive);
    }
    if (autoReply.stop) throw Error('已停止，未填入');
    if(receipt?.ok===false)throw Error('AI未填入：'+receipt.reason+(receipt.requestId?' · 请求ID：'+receipt.requestId:'')+(receipt.apiAttempted?' · 已发起请求，未重试':' · 未重复调用模型'));
    if (aiView.error) throw Error('AI请求未取得可用候选：' + aiView.error);
    if (!receipt) throw Error(aiView.handoff?(aiView.reason||'需人工确认，未发起AI请求'):'AI流程未返回结果凭据，未填入旧缓存；未追加调用');
    if (receipt.epoch !== aiEpoch || receipt.key !== stage1Key() || aiView.key !== receipt.key) throw Error('生成后聊天内容或推荐状态已变化，未填入旧AI回复');
    const aiText = c => language === 'en' && String(c?.en || '').trim() ? c.en : englishOnly(shop) ? '' : c?.local;
    // Fill-only mode is a draft for human review, not permission to send a flagged reply.
    const usable = c => c && !workbookBlocked(c) && (autoReply.dry || (!c.blocked && !aiView.handoff)) && !config.killSwitch && String(aiText(c)||'').trim();
    const cards=aiView.cards||[],best=cards[(aiView.best||1)-1],ai=usable(best)?best:cards.find(usable);
    if (!ai) {
      const fields={en:'英文',zh:'中文',local:'达人语言',why:'推荐理由'};
      const reasons=[];
      if(aiView.handoff)reasons.push('整段转人工：'+(aiView.reason||'模型建议人工确认'));
      for(const issue of aiView.safety?.issues||[])reasons.push('整组检查：'+(issue.masked||issue.rule));
      if(config.killSwitch)reasons.push('AI 填入已暂停');
      cards.forEach((card,i)=>{
        const details=(card.issues||[]).map(issue=>{
          const where=(fields[issue.field]||'业务规则')+(issue.sentence?'第'+issue.sentence+'句':'');
          return where+' · '+(issue.masked||issue.rule);
        });
        if(!String(aiText(card)||'').trim())details.push('缺少当前发送语言的正文');
        if(!details.length && workbookBlocked(card))details.push('请核对当前店铺场景规则');
        if(details.length)reasons.push('候选 '+(i+1)+'：'+[...new Set(details)].join('；'));
      });
      throw Error('待人工核对 · '+(reasons.join(' ｜ ')||aiView.warning||'没有可填入的候选'));
    }
    if(archive?.candidates)archive.candidates.forEach((c,i)=>{c.selected=cards[i]===ai;});
    return {texts:[aiText(ai)],entries:[ai],signature:receipt.key,source:'AI 推荐'+(ai===best?'（最优）':'（另一条可用候选）'),handoff};
  }

  let selectionSending=false, selectionMonitor=null;
  async function selectionStatus(view){
    if(!view)return '';
    const r=await getLocal(BDC_SELECTION.runKey(view));
    return r?'选品指引已确认 '+r.next+'/8'+(r.claim?' · 第 '+(r.next+1)+' 条发送结果待人工核对':''):'';
  }
  function selectionCreatorTail(){
    const room=document.querySelector(AUTO_SELECTORS.wheelContent);
    if(!room)throw Error('聊天记录尚未加载');
    const rows=extract(room).filter(m=>m.sender==='creator');
    if(!rows.length)throw Error('请先核对达人同意买样的原文');
    return key(rows.at(-1))+'|'+rows.length;
  }
  async function selectionStep(name,step,cfg,guard){
    const before=inviteLastMessage();
    if(step.type==='text'){
      await guard();
      const sent=await arSend(name,step.text);
      if(!sent.ok)throw Error(sent.reason);
      return;
    }
    let input=null,res;
    try{
      if(step.type==='image'){
        let pic=cfg.image;
        if(pic.asset){
          if(!BDC_STAGE_MEDIA.matches(aiShopInfo()))throw Error('当前店铺与示例图不匹配');
          pic=await chrome.runtime.sendMessage({type:'BD_STAGE_IMAGE',asset:pic.asset});
          if(!pic?.ok)throw Error(pic?.reason||'读取本店示例图失败');
        }
        const file=await BDC_IMAGE.prepare(pic.dataUrl,pic.name,pic.type);
        const transfer=new DataTransfer();transfer.items.add(file);
        input=document.createElement('input');input.hidden=true;input.type='file';
        input.dataset.bdFileKey=crypto.randomUUID();input.files=transfer.files;document.documentElement.append(input);
        await guard();await mainRequest('BD_SEND_IMAGE',name,45000,{imageKey:input.dataset.bdFileKey,dry:false});
      }else{
        await guard();res=await mainRequest('BD_SEND_PRODUCT',name,60000,{id:step.id,dry:false});
      }
      const title=inviteNormalize(res?.title||'').slice(0,15);
      for(const end=Date.now()+15000;Date.now()<end;){
        const now=inviteLastMessage(),m=now.last;
        if(now.count>before.count && m && m.sender!=='creator' &&
          (step.type==='image'?m.images?.length || /^\[(图片|视频)\]$/.test(m.text):
            m.productLinkProvided || m.productOnly || title && inviteNormalize(m.text).includes(title)))return;
        await sleep(250);
      }
      throw Error(step.type==='image'?'示例图未确认发出':'商品卡未确认发出');
    }finally{input?.remove();}
  }
  async function selectionGuide(name,archive,{manual=false,expected=null}={}){
    const view=attachedProgress(),d=currentDecision();
    if(d.deferSelection || !view || !['agreed','picking'].includes(view.stage) || d.sceneV3?.key!=='C00' || d.humanReview?.required || d.qualification?.status!=='pass'){
      if(manual)throw Error('当前对话尚未确认资质与买样同意，或需要先回应达人的其他问题。');
      return null;
    }
    if(expected && (expected.scopeToken!==view.scopeToken || expected.revision!==view.revision || expected.round!==view.round))throw Error('进度已变化，请核对后重试。');
    const runKey=BDC_SELECTION.runKey(view),prior=await getLocal(runKey);
    if(prior?.next===8 || (!prior && view.stage!=='agreed')){
      if(manual)throw Error('本轮已发过选品指引或商品链接，请查看聊天记录。');
      return prior?.next===8 && view.stage==='agreed'?{kind:'stopped'}:null;
    }
    if(selectionSending)throw Error('选品指引正在发送');
    selectionSending=true;
    try{
      const shop=replyShop(),scope=replyShopChoiceKey(),lang=replyLanguage(shop)==='en'?'en':shop.split('_')[0];
      const cfg=await getLocal(BDC_SELECTION.configKey(scope)),steps=BDC_SELECTION.plan(cfg,lang);
      if(prior && (prior.claim || prior.version!==cfg.version))throw Error('本轮选品指引已确认 '+prior.next+'/8；请人工核对剩余步骤，避免重复发送。');
      const dry=!manual && autoReply.dry;
      const tail=selectionCreatorTail(),nonce=crypto.randomUUID();
      let edited=false;
      const onChange=(updates,area)=>{
        if(area==='local' && Object.keys(updates).some(k=>k.startsWith('bdProgressChange:'+view.scopeToken+':')))edited=true;
      };
      chrome.storage.onChanged.addListener(onChange);
      selectionMonitor={onChange,check:()=>!edited && !config.killSwitch && (manual || !autoReply.stop) &&
        replyShopChoiceKey()===scope && selectionCreatorTail()===tail &&
        !Object.hasOwn(autoReply.state?.manual||{},nameKey(name))};

      async function guard(){
        const holds=await arHandoffs('list',{},scope);
        const live=readCard(),p=attachedProgress();
        if(config.killSwitch || (!manual && autoReply.stop) || Object.hasOwn(holds,nameKey(name)) ||
           scope!==replyShopChoiceKey() || shop!==replyShop() || nameKey(live.name)!==nameKey(name) || progressIdentityMismatch(live) ||
           !p || p.scopeToken!==view.scopeToken || p.round!==view.round || !['agreed','picking'].includes(p.stage) ||
           !selectionMonitor.check())
          throw Error('达人消息、店铺或合作进度已变化，选品指引已暂停。');
      }
      const checkpoint=async(action,index)=>{
        const r=await chrome.runtime.sendMessage({type:'BD_SELECTION_STEP',value:{scopeToken:view.scopeToken,round:view.round,action,index,nonce,version:cfg.version}});
        if(!r?.ok)throw Error(r?.reason||'无法保存指引进度');
      };
      archive.source='买样同意 · 选品指引';
      archive.steps=steps.map((s,i)=>({text:s.text || (s.type==='product'?'商品 '+s.id:'购物车示例图 '+s.name),source:archive.source,status:i<(prior?.next||0)?'sent':'pending'}));
      await arArchiveSave(archive);
      if(dry){
        await guard();
        await mainRequest('BD_INVITE_DRY',name,10000,{text:steps[prior?.next||0].text||steps[0].text});
        autoReply.stats.filled=(autoReply.stats.filled||0)+1;
        arLog(name,'试运行','八步顺序已记录，仅试填文字');
        return {kind:'filled'};
      }
      for(let i=prior?.next||0;i<steps.length;i++){
        await guard();
        archive.steps[i].status='sending';await arArchiveSave(archive);
        await checkpoint('begin',i);
        try{await selectionStep(name,steps[i],cfg,guard);}
        catch(e){archive.steps[i].status='unconfirmed';await arArchiveSave(archive);throw Error('第 '+(i+1)+'/8 条需人工核对：'+e.message);}
        await checkpoint('confirm',i);
        archive.steps[i].status='sent';archive.steps[i].at=Date.now();await arArchiveSave(archive);
        if(!manual)autoReply.stats.sent=(autoReply.stats.sent||0)+1;
        arLog(name,'已发 '+(i+1)+'/8',archive.steps[i].text);
        // Refresh the observed chat/progress after our own outgoing messages.
        await scan({forceOriginal:true});
      }
      progressSaved=null;await assessProgress();
      return {kind:'sent'};
    }finally{
      if(selectionMonitor)chrome.storage.onChanged.removeListener(selectionMonitor.onChange);
      selectionMonitor=null;selectionSending=false;
    }
  }
  async function stageMediaOffer(){
    const view=attachedProgress();
    if(!view || !BDC_STAGE_MEDIA.matches(aiShopInfo()) || !sameProgressChat(progressSnapshot))return null;
    const decision=currentDecision();
    if(decision.deferSelection || decision.humanReview?.required || ['delivery_support','courtesy_reply'].includes(decision.workflow))return null;
    const kind=BDC_STAGE_MEDIA.recommend(view,decision,cleanBuffer());
    if(!kind)return null;
    const textOnly=BDC_STAGE_MEDIA.guides[kind].textOnly;
    const stored=await getLocal(BDC_STAGE_MEDIA.key(view,kind));
    if(stored && (stored.claim || (!textOnly && stored.next===1)))return {disabled:true,uncertain:true,notice:'阶段指引已开始发送，请核对聊天中已收到的文字和图片，人工补齐缺项。'};
    const done=stored?.next===(textOnly?1:2);
    const title=BDC_STAGE_MEDIA.guides[kind].label;
    return {kind,scopeToken:view.scopeToken,round:view.round,revision:view.revision,
      anchor:hashStr(selectionCreatorTail()),disabled:done,
      label:kind==='coupon'?'核对后发领券指引':'发送'+title,
      notice:done?'本轮已发过'+title:kind==='coupon'?'请先核对三件商品、运费和小计。':'本轮建议附图：'+title,
      confirm:kind==='coupon'?'已确认购物车里的三件商品、运费和小计，向当前达人发送领券说明和图片？':textOnly?'向当前达人发送券后金额截图提醒？':'向当前达人发送说明和一张'+title+'？'};
  }

  async function sendStageMedia(name,archive,offer,manual){
    if(selectionSending)throw Error('当前指引正在发送');
    selectionSending=true;
    const view=attachedProgress(),scope=replyShopChoiceKey(),nonce=crypto.randomUUID(),kind=offer.kind;
    let edited=false,listener;
    try{
      const current=await stageMediaOffer();
      if(!current || current.disabled || !['kind','scopeToken','round','revision','anchor'].every(k=>current[k]===offer[k]))
        throw Error('对话或发图进度已变化，请重新核对当前达人。');
      const tail=selectionCreatorTail();
      const check=()=>!edited && !config.killSwitch && (manual || !autoReply.stop) &&
        scope===replyShopChoiceKey() && BDC_STAGE_MEDIA.matches(aiShopInfo()) &&
        !progressIdentityMismatch(readCard()) && nameKey(readCard().name)===nameKey(name) && selectionCreatorTail()===tail;
      listener=(changes,area)=>{
        if(area==='local' && Object.keys(changes).some(k=>k.startsWith('bdProgressChange:'+view.scopeToken+':')))edited=true;
      };
      chrome.storage.onChanged.addListener(listener);
      selectionMonitor={check};
      const guard=async()=>{
        const holds=await arHandoffs('list',{},scope);
        if(!check() || (!manual && Object.hasOwn(holds,nameKey(name))))throw Error('会话、进度或人工处理状态已变化，已暂停发图。');
      };
      const checkpoint=async(action,index)=>{
        const r=await chrome.runtime.sendMessage({type:'BD_SELECTION_STEP',value:{action,index,nonce,kind,scopeToken:view.scopeToken,round:view.round,version:'PH-media-1'}});
        if(!r?.ok)throw Error(r?.reason||'阶段发图进度保存失败');
      };
      const guide=BDC_STAGE_MEDIA.guides[kind],asset=BDC_STAGE_MEDIA.assetFor(kind,view);
      const steps=[{type:'text',text:guide.text}];
      if(!guide.textOnly)steps.push({type:'image',name:guide.label});
      archive.source='菲律宾箱包 · '+guide.label;
      archive.steps=steps.map(s=>({text:s.text||s.name,source:archive.source,status:'pending'}));
      await arArchiveSave(archive);await guard();
      if(!manual && autoReply.dry){
        await mainRequest('BD_INVITE_DRY',name,10000,{text:guide.text});
        archive.steps[0].status='filled';await arArchiveSave(archive);autoReply.stats.filled++;
        return {kind:'filled'};
      }
      for(const [i,step] of steps.entries()){
        await guard();await checkpoint('begin',i);
        await selectionStep(name,step,{image:{asset}},guard);
        await checkpoint('confirm',i);
        archive.steps[i].status='sent';archive.steps[i].at=Date.now();await arArchiveSave(archive);
        if(!manual)autoReply.stats.sent++;
      }
      await scan({forceOriginal:true});return {kind:'sent'};
    }finally{
      if(listener)chrome.storage.onChanged.removeListener(listener);
      selectionMonitor=null;selectionSending=false;
    }
  }
  async function manualStageMedia(offer){
    if(autoReply.running || runState.singleRunning || runState.inviteRunning || runState.batchRunning)
      throw Error('请先停止当前自动任务，再手动发送。');
    const name=readCard().name,archive=BDC_AUTO_REPLY_ARCHIVE.create({creator:name,shop:aiShopInfo(),bdName:config.bdName,dry:false,version:chrome.runtime.getManifest().version});
    runState.singleRunning=true;let result;
    try{arArchiveStage(archive);result=await sendStageMedia(name,archive,offer,true);}
    catch(e){result={kind:'fail',reason:e.message};throw e;}
    finally{runState.singleRunning=false;BDC_AUTO_REPLY_ARCHIVE.finish(archive,result);await arArchiveSave(archive);}
  }

  async function sendManualSelection(expected){
    if(autoReply.running || runState.inviteRunning || runState.singleRunning || runState.batchRunning || selectionSending)throw Error('请先停止当前自动任务。');
    const name=readCard().name,archive=BDC_AUTO_REPLY_ARCHIVE.create({creator:name,shop:aiShopInfo(),bdName:config.bdName,dry:false,version:'0.9.160'});
    runState.singleRunning=true;let outcome;
    try{arArchiveStage(archive);outcome=await selectionGuide(name,archive,{manual:true,expected});}
    catch(e){outcome={kind:'fail',reason:e.message};throw e;}
    finally{runState.singleRunning=false;BDC_AUTO_REPLY_ARCHIVE.finish(archive,outcome);await arArchiveSave(archive);}
  }

  function onlySystemNotices(rows) {
    return Array.isArray(rows) && rows.length > 0 && rows.every(m =>
      m.sender === 'system' && !m.noOrig && !m.images?.length &&
      !/你已经连续向商家发送多条消息|建议等达人回复后再继续沟通/.test(m.text));
  }
  async function readSystemOnlyChat(name) {
    // A successful fresh read distinguishes a platform notice from a stale or still-loading room.
    const scope = replyShopChoiceKey();
    let rows;
    for (let attempt = 0; attempt < 5 && !autoReply.stop; attempt++) {
      rows = await scan({forceOriginal:true, returnVisibleRows:true});
      if (Array.isArray(rows)) break;
      await sleep(250);
    }
    const live = readCard();
    if (scope !== replyShopChoiceKey() || !arSameName(live?.name,name) ||
        !recommendationReady(live) || progressIdentityMismatch(live))
      throw Error('读取系统消息时达人或店铺已切换，请重新确认。');
    return onlySystemNotices(rows) && onlySystemNotices(cleanBuffer());
  }
  async function arOneBody(name, archive,scanned) {
    const opened=await mainRequest('BD_OPEN_CARD', name, 26000, {ignoreStarred:arSettings().ignoreStarred===true,scanned});
    if(opened?.ineligible)return {kind:'stopped',reason:'会话资格已变化，重新从顶部查找'};
    await arWaitChat(name);
    const initial = cleanBuffer();
    const systemOnly = !!scanned?.sig && (!initial.length || onlySystemNotices(initial)) &&
      await readSystemOnlyChat(name);
    archive.messages = cleanBuffer(); archive.contextCapturedAt = Date.now();
    archive.contextNote = '已确认当前会话；记录当时插件已读取的原文，未自动加载更早历史';
    arArchiveStage(archive); await arArchiveSave(archive);
    const review=currentDecision().humanReview;if(review?.required){arLog(name,'转人工',review.reason);return{kind:'skip',reason:review.reason,handoff:review.reason};}
    const blocked = inviteBlockReason(name, true, false);
    if (blocked) { arLog(name, '跳过', blocked); return { kind: 'skip', reason: blocked }; }
    // A reply to a previous refusal can acknowledge the creator while the sales figures are pending.
    const beforeCheck=currentDecision();
    if(beforeCheck.code==='reject_qualification' || !qualificationReply(beforeCheck,cleanBuffer(),replyShop()))
      await waitForPurchaseQualification();
    arLog(name,'① 资质',qualificationView().text);
    if (autoReply.stop) return { kind: 'stopped' };
    arArchiveStage(archive);
    // Resolve this conversation's progress before choosing the fixed attachment
    // route. A recommendation cached for a different stage must not win this race.
    await assessProgress();
    if(progressSnapshot?.pending)await progressSnapshot.pending;
    if(progressSnapshot && sameProgressChat(progressSnapshot) && !attachedProgress())
      return {kind:'skip',reason:progressError||'本轮进度尚未同步，请核对后继续。'};
    const decision=currentDecision();
    if(decision.humanReview?.required)return {kind:'skip',reason:decision.humanReview.reason};
    let fixedReply=qualificationReply(decision,cleanBuffer(),replyShop());
    let systemScene = '';
    if (systemOnly && onlySystemNotices(cleanBuffer()) && !decision.manual &&
        (!decision.progressCard?.stage || decision.progressCard.stage === 'unconfirmed')) {
      const status = decision.qualification?.status;
      if (!['pass','fail'].includes(status))
        return {kind:'skip',reason:'仅有系统消息，当前达人资质尚未确认。'};
      systemScene = status === 'pass' ? 'A03' : 'A01';
      const shop = replyShop(), entry = BDC_SCENE_V3.cards(shop,systemScene)[0];
      if (!entry) return {kind:'skip',reason:'当前店铺缺少 '+systemScene+' 标准话术。'};
      const source = '仅有系统消息 · 资质'+(status === 'pass' ? '符合' : '不符合')+' · '+systemScene;
      fixedReply = {texts:[replyText(entry,replyLanguage(shop),shop)],entries:[entry],signature:stage1Key(),source,handoff:''};
      Object.assign(archive,{scene:entry.scene,stage:source,decision:systemScene});
    }
    const template=decision.useWorkbookReply && workbookTurnReply(decision);
    if(template){
      const shop=replyShop();
      fixedReply={texts:[replyText(template,replyLanguage(shop),shop)],entries:[template],signature:stage1Key(),source:template.scene,handoff:''};
    }
    const openingScene=decision.sceneV3?.key;
    if(!systemScene && (openingScene==='A04' || (openingScene==='D09' && decision.workflow==='creator_opening')) && decision.qualification?.status==='pass'){
      const shop=replyShop(),entry=BDC_SCENE_V3.cards(shop,openingScene)[0];
      const text=replyText(entry,replyLanguage(shop),shop);
      fixedReply={texts:[text],entries:[entry],signature:stage1Key(),source:openingScene==='A04'?'A04 · 邀约后介绍合作':'D09 · 达人主动联系',handoff:''};
    }
    if(fixedReply && config.killSwitch)throw Error('自动回复已暂停');
    if(!fixedReply && !decision.deferSelection && decision.sceneV3?.key==='C00' && decision.progressCard?.stage==='agreed'){
      const guide=await selectionGuide(name,archive);
      if(guide)return guide;
      return {kind:'skip',reason:'达人已同意买样，请核对本店三件商品、购物车示例图和选品指引的发送记录。'};
    }
    if(!fixedReply && BDC_STAGE_MEDIA.matches(aiShopInfo())){
      const media=await stageMediaOffer();
      if(media && !media.disabled){
        if(media.kind==='coupon' && !autoReply.dry)
          return {kind:'skip',reason:'请核对购物车中的三件商品、运费与小计，然后在进度卡点「核对后发领券指引」。'};
        return sendStageMedia(name,archive,media,false);
      }
      if(media?.uncertain)return {kind:'skip',reason:media.notice};
    }
    if(!fixedReply && ['agreed','picking'].includes(currentDecision().progressCard?.stage)){
      const guide=await selectionGuide(name,archive);
      if(guide)return guide;
    }
    const pick = fixedReply || await arPick(name, archive);
    archive.source = pick.source; archive.handoff = pick.handoff;
    archive.steps = pick.texts.map((text, i) => { const e = pick.entries?.[i] || {}; return { text, zh: e.zh || e.meaning || '', why: e.why || e.rationale || e.note || '', ref: e.cardId || e.id || e.scene || '', source: pick.source, status: 'pending' }; });
    await arArchiveSave(archive);
    if (autoReply.stop) return { kind: 'stopped' };
    if (pick.texts.some(x => !String(x || '').trim())) { arLog(name, '跳过', '选中的话术没有英文（菲律宾店不发本地语）'); return { kind: 'skip', reason: '选中的话术没有英文，需人工回复' }; }
    for (let k = 0; k < pick.texts.length; k++) {
      const text = pick.texts[k], part = pick.texts.length > 1 ? '（' + (k + 1) + '/' + pick.texts.length + '）' : '';
      if (k > 0 && !await arPause((3 + Math.random() * 2) * 1000)) return { kind: k ? 'fail' : 'stopped', reason: '发到第 ' + k + ' 条时点了停止，后面的没发' };
      if (!sameAsHeader(card) || !arSameName(card.name, name) && !arSameName(card.header, name)) throw new Error('处理中会话被切换，未发送' + part);
      archive.steps[k].status = autoReply.dry ? 'filling' : 'sending';
      await arArchiveSave(archive);
      if (autoReply.stop) { archive.steps[k].status = 'pending'; return { kind: 'stopped', reason: '已停止，本条尚未执行' }; }
      if (systemScene && !await readSystemOnlyChat(name)) {
        archive.steps[k].status = 'pending';
        return {kind:'stopped',reason:'聊天内容已更新，重新读取后按最新消息回复。'};
      }
      if (autoReply.stop) return {kind:'stopped'};
      if (pick.signature!==stage1Key()) { archive.steps[k].status='pending';throw Error('准备回复期间对话或进度已变化，请核对最新推荐。'); }
      if (!sameAsHeader(card) || !arSameName(card.name, name) && !arSameName(card.header, name)) { archive.steps[k].status = 'pending'; throw Error('保存记录期间会话被切换，本条未发送'); }
      if (autoReply.dry) {
        await mainRequest('BD_INVITE_DRY', name, 10000, { text });
        Object.assign(archive.steps[k], { status: 'filled', at: Date.now() }); await arArchiveSave(archive);
        autoReply.stats.filled = (autoReply.stats.filled || 0) + 1;
        arLog(name, '③ 试运行已填入（未发送）' + part, pick.source + ' | ' + text.replace(/\s+/g, ' ').slice(0, 80));
        continue;
      }
      const r = await arSend(name, text);
      Object.assign(archive.steps[k], { status: r.ok ? 'sent' : /未确认/.test(r.reason || '') ? 'unconfirmed' : 'failed', at: Date.now(), reason: r.reason || '' });
      await arArchiveSave(archive);
      if (!r.ok) { autoReply.stats.fail = (autoReply.stats.fail || 0) + 1; arLog(name, '发送失败' + part, r.reason); return { kind: 'fail', reason: r.reason + (k ? '（前 ' + k + ' 条已发）' : '') }; }
      autoReply.stats.sent = (autoReply.stats.sent || 0) + 1; arLog(name, '③ 已发送' + part, pick.source + ' | ' + text.replace(/\s+/g, ' ').slice(0, 80));
    }
    return { kind: autoReply.dry ? 'filled' : 'sent', handoff: pick.handoff };
  }
  // ---- 0.9.127 排序：最近优先回到顶部；最早优先从当前位置向上----
  // 防卡住：同一条达人消息只处理一次（卡片「最后一条消息」指纹）；跳过 / 失败 / 达到每日上限 → 待人工，BD 处理前不再自动选；
  // 同一达人两次自动回复至少间隔 gapSec 秒（没到就先处理别人）；没有可处理的未回复时每 idleSec 秒重扫一次。
  const AR_KEY = 'bdAutoReplyState';
  const arSettings = () => ({ idleSec: 30, gapSec: 60, dailyMax: 5, replyOrder:'newest', ...(config.autoReply || {}) });
  async function setReplyOrder(value) {
    if(autoReply.running)throw Error('请先停止自动回复，再切换回复顺序。');
    if(!['newest','oldest'].includes(value))throw Error('请选择有效的回复顺序。');
    config.autoReply={...(config.autoReply||{}),replyOrder:value};
    await saveConfig();
    renderAutoReply();
  }
  async function setIgnoreStarred(value) {
    if(autoReply.running)throw Error('请先停止自动回复，再切换星标设置。');
    config.autoReply={...(config.autoReply||{}),ignoreStarred:value};
    await saveConfig();
    renderAutoReply();
  }
  const arDay = () => new Date().toLocaleDateString('sv-SE');
  async function arHandoffs(action='list', values={}, scope=replyShopChoiceKey()) {
    const r=await chrome.runtime.sendMessage({type:'BD_MANUAL_HANDOFF',value:{action,scope,...values}});
    if(!r?.ok)throw Error(r?.reason||'无法读取待人工名单');
    if(autoReply.state && replyShopChoiceKey()===scope){autoReply.state.manual=r.manual;autoReply.manualScope=scope;}
    return r.manual;
  }
  // Older versions persisted a trial fill as if the message had been handled live.
  // Convert a legacy entry only when the attempt archive identifies that fill.
  function restoreLegacyDrafts(state,records,shop){
    const latest=new Map(),lastLive=new Map();
    for(const record of records){
      const key=nameKey(record.creator);
      if(!Object.hasOwn(state.lastSig,key))continue;
      if(!latest.has(key) || latest.get(key).startedAt<record.startedAt)latest.set(key,record);
      if(record.mode==='live' && record.status==='sent')lastLive.set(key,Math.max(lastLive.get(key)||0,record.endedAt));
    }
    for(const [key,r] of latest){
      const sameShop=shop.shopId && r.shop.shopId ? shop.shopId===r.shop.shopId :
        !!shop.shop && shop.shop===r.shop.shop && shop.shopCode===r.shop.shopCode;
      const elapsed=state.lastAt[key]-r.endedAt;
      if(!sameShop || r.mode!=='dry' || r.status!=='filled' || !r.endedAt ||
        !(elapsed>=0 && elapsed<60000) || r.steps.some(step=>['sent','sending','unconfirmed'].includes(step.status)))continue;
      delete state.lastSig[key];
      state.lastAt[key]=lastLive.get(key)||0;
    }
  }
  async function arLoadState() {
    const key=AR_KEY+'.byShop.'+autoReply.shopScope;
    autoReply.activityKey=key;
    const storage=chrome.storage.local;
    let activity=(await storage.get(key))[key];
    if(!activity){
      const old=(await storage.get(AR_KEY))[AR_KEY];
      activity={lastSig:{...old?.lastSig},lastAt:{...old?.lastAt},daily:{...old?.daily}};
      if(Object.keys(activity.lastSig).length){
        const records=await BDC_AUTO_REPLY_ARCHIVE.load(chrome.storage.local);
        restoreLegacyDrafts(activity,records,aiShopInfo());
      }
      await storage.set({[key]:activity});
    }
    autoReply.state={...activity,manual:{}};
    await arHandoffs();
    return autoReply.state;
  }
  async function arSave(){
    // Trial de-duplication lasts for this run. A confirmed live reply still
    // suppresses a second reply, including when a trial is started afterwards.
    if(autoReply.dry)return;
    const {manual,...activity}=autoReply.state;
    await chrome.storage.local.set({[autoReply.activityKey]:activity});
  }
  async function arToManual(c,reason,scope) {
    await arHandoffs('hold',{entries:[{name:c.name,reason}]},scope);
    arLog(c.name,'转待人工',reason);
  }
  async function arHoldCurrent(name,scope) {
    const live=readCard();
    if(!name || nameKey(live.name)!==nameKey(name) || !recommendationReady(live) || progressIdentityMismatch(live) || scope!==replyShopChoiceKey())throw Error('当前达人或店铺已切换，请重新确认。');
    await arToManual({name},'BD 手动转人工',scope);
  }
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local' && changes.bdManualHandoffsV1 && autoReply.state)
      void arHandoffs().then(renderAutoReply).catch(e=>arLog('','读取待人工失败',e.message));
  });
  // 选下一个：返回 { target, why, skipped:[[name, reason]], waitMs, counts }
  function arChoose(cards, now = Date.now()) {
    const st = autoReply.state, set = arSettings(), skipped = [], ready = [], capped = [];
    let waitMs = Infinity;
    // cards 来自页面「未回复」筛选；已读但未回复也必须处理，不检查红点。
    const unreplied = cards.filter(c => c && c.name).map((c,i)=>({...c,listOrder:Number.isFinite(c.listOrder)?c.listOrder:i})).sort((a,b)=>a.listOrder-b.listOrder), counts = { star: unreplied.filter(c => c.starred).length, normal: unreplied.filter(c => !c.starred).length };
    const oldest=set.replyOrder==='oldest';
    if(oldest)unreplied.reverse();
    for (const c of unreplied) {
      if(set.ignoreStarred && (c.starred || !c.unrepliedLabel))continue;
      const k = nameKey(c.name), daily = st.daily[k];
      if (Object.hasOwn(st.manual,k)) { skipped.push([c.name, '待人工：' + st.manual[k].reason]); continue; }
      if (c.sig && st.lastSig[k] === c.sig) { skipped.push([c.name, '没有新消息（这条已处理过）']); continue; }
      if (!autoReply.dry && daily?.day === arDay() && daily.count >= set.dailyMax) { capped.push({name:c.name,reason:'今日自动回复已达上限 ' + set.dailyMax + ' 次'}); skipped.push([c.name, '达到每日上限，转待人工']); continue; }
      const left = (st.lastAt[k] || 0) + set.gapSec * 1000 - now;
      if (left > 0) { skipped.push([c.name, '距上次自动回复不足 ' + set.gapSec + ' 秒']); waitMs = Math.min(waitMs, left); continue; }
      ready.push(c);
    }
    const target = ready[0] || null;
    return { capped, target, why: target ? (target.starred ? '星标未回复' : '普通未回复') : '', skipped, waitMs, counts };
  }
  async function runAutoReply() {
    if (autoReply.running) return;
    if (runState.inviteRunning || runState.batchRunning || runState.singleRunning) return arLog('', '没有开始', '批量任务运行中');
    const set = arSettings(), oldest = set.replyOrder === 'oldest';
    const priority = (set.ignoreStarred ? '仅回复带未回复标记的非星标达人' : '全部未回复达人') + (oldest ? '，从底部逐条向上' : '，最近优先');
    if (!autoReply.dry && !confirm('正式自动回复：'+priority+'，自动发送推荐内容，直到点「停止」。确定开始？')) return;
    Object.assign(autoReply, { running: true, stop: false, stats: {}, archiveError: '' });
    const scope=replyShopChoiceKey();
    autoReply.shopScope=scope;
    try { await arLoadState(); } catch(e){autoReply.running=false;arLog('','启动失败',e.message);return;}
    runState.autoReplyRunning = true;
    const reverseSession = oldest ? crypto.randomUUID() : null;
    let scanCycle=Date.now(), passWaitMs=Infinity;
    arLog('', autoReply.dry ? '开始试运行' : '开始正式自动回复', priority+'；同一达人至少间隔 ' + set.gapSec + ' 秒；每人每天最多 ' + set.dailyMax + ' 次；没有未回复时每 ' + set.idleSec + ' 秒重扫');
    try {
      while (!autoReply.stop && contextAlive()) {
        // 页面不在前台时查不了资质（会被当成未确认而发拒绝话术）：等回到前台再继续
        if (document.visibilityState !== 'visible') { arLog('', '等待', 'TikTok 页面不在前台，切回来后继续'); while (document.visibilityState !== 'visible' && !autoReply.stop && contextAlive()) await sleep(1000); continue; }
        if(scope!==replyShopChoiceKey())break;
        await arHandoffs('list',{},scope);
        let list;
        try { list = await mainRequest('BD_UNREPLIED_LIST', '', 20000, {scanOptions:{cycle:scanCycle,reverseSession,replyOrder:set.replyOrder,ignoreStarred:set.ignoreStarred===true,state:autoReply.state,dry:autoReply.dry,day:arDay(),gapSec:set.gapSec,dailyMax:set.dailyMax}}); } catch (e) { arLog('', '读取会话列表失败', e.message + '，' + set.idleSec + ' 秒后重试'); if (!await arPause(set.idleSec * 1000)) break; continue; }
        if(scope!==replyShopChoiceKey())break;
        if(list.seekStatus){
          arLog('', '定位最早未回复', list.seekStatus);
          if(!await arPause(400))break;
          continue;
        }
        if(!list.complete&&!list.foundStar&&!list.foundNormal)arLog('', '扫描中', oldest ? '正在定位或向上查找未回复达人' : '本段没有可处理的目标，继续向下查找');
        const pick = arChoose(list.cards, Date.now());
        if(oldest)passWaitMs=Math.min(passWaitMs,pick.waitMs);
        if(pick.capped.length)await arHandoffs('hold',{entries:pick.capped},scope);
        arLog('', '扫描', '星标未回复 ' + pick.counts.star + '，普通未回复 ' + pick.counts.normal + (pick.target ? (oldest ? '；从当前页向上选中 ' : '；列表第 ' + (pick.target.listOrder+1) + ' 位，选中 ') + pick.target.name + '（' + pick.why + '）' : '；没有可处理的') + (pick.skipped.length ? '；跳过：' + pick.skipped.map(([n, r]) => n + '（' + r + '）').join('、') : ''));
        if (!pick.target) { if(!list.complete){if(!await arPause(400))break;continue;} scanCycle+=1; const wait = Math.min(set.idleSec * 1000, oldest ? passWaitMs : pick.waitMs); passWaitMs=Infinity; if (!await arPause(Math.max(1000, wait))) break; continue; }
        // Newest-first resets per contact. Oldest-first keeps its position for this run.
        scanCycle+=1;
        const c = pick.target, k = nameKey(c.name);
        let out;
        try { out = await arOne(c.name,{top:c.scanTop,sig:c.sig,requireLabel:c.requireLabel===true}); } catch (e) { autoReply.stats.fail = (autoReply.stats.fail || 0) + 1; arLog(c.name, '失败', e.message); out = { kind: 'fail', reason: e.message }; }
        const st = autoReply.state;
        if (out?.kind !== 'stopped') st.lastSig[k] = c.sig;
        if (out?.kind === 'sent' || out?.kind === 'filled') {
          st.lastAt[k] = Date.now();
          if (out.kind === 'sent') { const d = st.daily[k]?.day === arDay() ? st.daily[k] : { day: arDay(), count: 0 }; d.count++; st.daily[k] = d; }
          if (out.handoff) await arToManual(c, out.handoff,scope); // 场景要求转人工（如确认金额、发商品 ID / 图片）
        } else if (out?.kind === 'skip' || out?.kind === 'fail') await arToManual(c, out.reason || '处理失败',scope);
        await arSave();
        arLog('', '重新检查', (oldest ? '从当前位置向上继续；' : '本次处理结束，下一轮回到顶部；')+priority);
        if (!await arPause((5 + Math.random() * 5) * 1000)) break;
      }
    } catch(e) { arLog('','自动回复已暂停',e.message); } finally {
      autoReply.running = false; runState.autoReplyRunning = false;
      if (autoReply.stop) arLog('', '已停止');
      renderAutoReply();
    }
  }
  async function arManualDone(key,scope) {
    if(scope!==replyShopChoiceKey())throw Error('店铺已切换，请重新确认。');
    await arHandoffs('release',{key},scope);arLog(key,'移出待人工','BD 点了「已处理」');
  }
  function arVisibleManual(){
    const scope=replyShopChoiceKey();
    if(autoReply.manualScope===scope)return autoReply.state?.manual || {};
    if(autoReply.state && autoReply.loadingScope!==scope){
      autoReply.loadingScope=scope;
      void arHandoffs('list',{},scope).catch(()=>{}).finally(()=>{if(autoReply.loadingScope===scope)autoReply.loadingScope=null;});
    }
    return {};
  }
  function manualReasonSummary(reason) {
    if(!String(reason||'').startsWith('待人工核对 · '))return reason;
    const parts=reason.slice('待人工核对 · '.length).split(/\s*｜\s*|；/u);
    const issues=parts.map(part=>part.replace(/^候选 \d+[：:]\s*/u,'')
      .replace(/^(?:英文|中文|达人语言|推荐理由|业务规则)(?:第\d+句)? · /u,'')
      .replace(/^第\d+句 · /u,'')
      .replace('数量、金额、币种、折扣或时限请使用本场景已引用的标准条款原句','请核对数量、金额或时限等合作条款'));
    return '待核对 · '+[...new Set(issues)].join('；');
  }
  function arConsoleState() { const set = arSettings(); return { running: autoReply.running, dry: autoReply.dry, stats: autoReply.stats, settings: set, archiveError: autoReply.archiveError || '', scope:replyShopChoiceKey(),currentName:readCard().name||'',manual: Object.entries(arVisibleManual()).map(([key, m]) => ({ key, name: m.name, reason: manualReasonSummary(m.reason), detail:m.reason, at: m.at })), log: autoReply.log.slice(0, 30) }; }
  function renderAutoReply() {
    if (!ui?.replyBox) return;
    let box = ui.replyBox.querySelector('.autoReplyBox');
    if (!box) {
      box = document.createElement('details'); box.className = 'autoReplyBox'; box.open = true;
      box.innerHTML = '<summary>自动回复「未回复」达人</summary><label><input type="checkbox" class="arIgnoreStar"> 忽略星标达人（仅回复非星标）</label><label>回复顺序 <select class="arReplyOrder"><option value="newest">最近优先</option><option value="oldest">最早优先</option></select></label><label><input type="checkbox" class="arDry" checked> 试运行（只填入输入框，不发送）</label><div class="row" style="font-size:12px;gap:4px;flex-wrap:wrap">无未回复时每<input class="arIdle" type="number" min="10" style="width:46px">秒重扫 · 同一达人间隔<input class="arGap" type="number" min="10" style="width:46px">秒 · 每人每天最多<input class="arDaily" type="number" min="1" style="width:40px">次</div><div class="arManual" style="font-size:12px"></div><div class="row"><button class="b arStart">开始自动回复</button><button class="b arStop">停止</button></div><small class="arStatus"></small><pre class="arLog" style="max-height:180px;overflow:auto;white-space:pre-wrap;font-size:11px;margin:4px 0"></pre>';
      ui.replyBox.prepend(box);
      const hold=document.createElement('button');hold.className='b';hold.textContent='当前达人转人工';
      hold.onclick=()=>void arHoldCurrent(readCard().name,replyShopChoiceKey()).catch(e=>arLog('','转人工失败',e.message));box.append(hold);
      const exportButton = document.createElement('button'); exportButton.className = 'b arExport'; exportButton.textContent = '导出自动回复 Excel'; exportButton.onclick = () => void arOpenExport();
      box.querySelector('.arStop').after(exportButton);
      const archiveNote = document.createElement('small'); archiveNote.textContent = '自动回复正文保存在本机，可导出全部；试运行单独标记为未发送。'; box.append(archiveNote);
      const archiveError = document.createElement('div'); archiveError.className = 'arArchiveError'; archiveError.style.color = '#b42318'; archiveError.setAttribute('role', 'alert'); box.append(archiveError);
      box.querySelector('.arStart').onclick = () => { autoReply.dry = box.querySelector('.arDry').checked; void runAutoReply(); };
      box.querySelector('.arReplyOrder').onchange=e=>void setReplyOrder(e.target.value).catch(err=>arLog('','设置失败',err.message));
      box.querySelector('.arIgnoreStar').onchange=e=>void setIgnoreStarred(e.target.checked).catch(err=>arLog('','设置失败',err.message));
      const setNum = (cls, key, min) => { const el = box.querySelector(cls); el.value = arSettings()[key]; el.onchange = () => { const v = Math.max(min, Number(el.value) || arSettings()[key]); config.autoReply = { ...(config.autoReply || {}), [key]: v }; el.value = v; void saveConfig(); }; };
      setNum('.arIdle', 'idleSec', 10); setNum('.arGap', 'gapSec', 10); setNum('.arDaily', 'dailyMax', 1);
      if (!autoReply.state){
        autoReply.state={manual:{}};
        void arHandoffs().then(renderAutoReply).catch(e=>arLog('','读取待人工失败',e.message));
      }
      box.querySelector('.arStop').onclick = () => { autoReply.stop = true; arLog('', '已点停止', '当前达人处理完就停'); };
    }
    box.querySelector('.arStart').disabled = autoReply.running;
    box.querySelector('.arStop').disabled = !autoReply.running;
    box.querySelector('.arReplyOrder').value=arSettings().replyOrder;
    box.querySelector('.arReplyOrder').disabled=autoReply.running;
    box.querySelector('.arIgnoreStar').checked=arSettings().ignoreStarred===true;
    box.querySelector('.arIgnoreStar').disabled=autoReply.running;
    box.querySelector('.arDry').disabled = autoReply.running;
    const st = autoReply.stats;
    box.querySelector('.arStatus').textContent = (autoReply.running ? (autoReply.dry ? '试运行中' : '正式自动回复中') : '未运行') + ' · 已发送 ' + (st.sent || 0) + ' · 已试填 ' + (st.filled || 0) + ' · 失败 ' + (st.fail || 0);
    box.querySelector('.arLog').textContent = autoReply.log.slice(0, 80).join('\n');
    box.querySelector('.arArchiveError').textContent = autoReply.archiveError || '';
    const manual = Object.entries(arVisibleManual()), mk = replyShopChoiceKey()+JSON.stringify(manual.map(([k, m]) => [k, m.reason])), mbox = box.querySelector('.arManual');
    if (mbox._key !== mk) { mbox._key = mk; mbox.replaceChildren(); if (manual.length) { const t = document.createElement('b'); t.textContent = '待人工（' + manual.length + '）'; mbox.append(t); for (const [k, m] of manual) { const row = document.createElement('div'); const summary=manualReasonSummary(m.reason);row.textContent=m.name+' · '+summary+' ';if(summary!==m.reason){const details=document.createElement('details'),label=document.createElement('summary');label.textContent='查看候选明细';details.append(label,document.createTextNode(m.reason));row.append(details);} const b = document.createElement('button'); b.className = 'b'; b.textContent = '已处理'; const scope=replyShopChoiceKey(); b.onclick = () => void arManualDone(k,scope).catch(e=>arLog('','操作失败',e.message)); row.append(b); mbox.append(row); } } }
  }
  function trackAIPick(entry,text,cur){
    const list=cleanBuffer();for(const old of aiTracks.filter(x=>x.convKey===cur.convKey))void aiEvent(old.entry,'not_sent');aiTracks=aiTracks.filter(x=>x.convKey!==cur.convKey);void aiEvent(entry,'filled',{filledLength:[...text].length});
    aiTracks.push({entry,text,convKey:cur.convKey,at:Date.now(),base:list.length?key(list.at(-1)):'',length:list.length,draft:text});setTimeout(()=>{if(contextAlive())trackAISent(cleanBuffer());},BDC_AI_ADOPTION.windowMs+20);
  }
  function trackAISent(list){const now=Date.now();for(const t of aiTracks.slice()){let kind=null,values={};if(t.convKey===curCardKey&&now-t.at<=BDC_AI_ADOPTION.windowMs){let index=t.length-1;if(index>=0&&key(list[index]||{})!==t.base)index=list.findLastIndex(m=>key(m)===t.base);if(index>=0||!t.base){const sent=list.slice(index+1).find(m=>m.sender==='bd'&&m.text?.trim()&&!/^\[(图片|视频)\]$/.test(m.text));if(sent){const distance=BDC_AI_ADOPTION.distance(t.text,sent.text);kind=distance===0?'sent_same':'sent_edited';values={editDistance:distance,filledLength:[...t.text].length,finalLength:[...sent.text].length,within30s:true};}}}if(!kind&&now-t.at>BDC_AI_ADOPTION.windowMs){kind='not_sent';values={draftEditDistance:BDC_AI_ADOPTION.distance(t.text,t.draft??t.text),filledLength:[...t.text].length};}if(kind){void aiEvent(t.entry,kind,values);aiTracks=aiTracks.filter(x=>x!==t);}}}
  document.addEventListener('input',event=>{if(!aiTracks.length)return;const target=event.target,room=document.querySelector('[class*="chatRoom-"]');if(!room||!room.contains(target)||host?.contains?.(target))return;const editor=target.closest?.('textarea,input,[contenteditable="true"]');if(!editor||editor.type==='search')return;const value=editor.isContentEditable?editor.innerText:editor.value;if(typeof value!=='string')return;for(const t of aiTracks)if(t.convKey===curCardKey&&Date.now()-t.at<=BDC_AI_ADOPTION.windowMs)t.draft=value;},true);
  function trackReplies(list) {
    const now = Date.now();
    for (const t of rpTracks.slice()) {
      if (t.result === 'picked' && now - t.pickedAt > REPLY_SEND_WINDOW) { rpFinish(t, { result: 'not_sent' }); continue; }
      if (t.convKey !== curCardKey) continue;
      let i = -1;
      if (t.baseHash) {
        for (let j = list.length - 1; j >= 0; j--) if (hashStr(msgSig(list[j])) === t.baseHash) { i = j; break; }
        if (i < 0) continue; // 推荐时的那条消息还没加载出来
      }
      const bd = list.slice(i + 1).find((m) => m.sender === 'bd' && !/^\[(图片|视频)\]$/.test(String(m.text || '').trim()) && String(m.text || '').trim());
      if (!bd) continue;
      if (t.result === 'picked') {
        const same = flatText(bd.text) === flatText(t.filledText);
        rpFinish(t, { result: same ? 'sent_same' : 'sent_edited', sentText: same ? '' : maskDigits(bd.text) });
      } else rpFinish(t, { result: 'ignored', sentText: maskDigits(bd.text) });
    }
  }

  // 每次 scan 后调用：最后一条消息变了才重新推荐；资料卡没刷新时不显示
  function updateReply(ok,force=false) {
    if (!ui || !ui.replyBox) return;
    if (!globalThis.BDC_REPLY) return renderReply('话术库没有加载，请重新加载插件');
    if (runState.batchRunning || runState.singleRunning || runState.inviteRunning) return renderReply('自动任务运行中，暂停推荐');
    const shop = replyShop();
    if (!shop) { rp = null; aiEpoch++; aiView={key:'',cards:[],loading:false,error:''}; return renderReply('请先选择对应店铺的话术库'); }
    const list = cleanBuffer();
    trackReplies(list);
    if (rp && (rp.convKey !== curCardKey || rp.shop !== shop || rp.scopeKey!==currentRuleScope())) { rp = null; aiEpoch++; aiView={key:'',cards:[],loading:false,error:''}; } // 切换了对话（或店）：清空推荐
    if (!ok){ruleWarning='资料卡刷新后再推荐；保留当前对话已有规则';ruleBlocked=true;return renderReply(ruleWarning);}
    const review=currentDecision();
    if(review.humanReview?.required){const scopeKey=currentRuleScope();rp={convKey:curCardKey,shop,scopeKey,sig:'manual-repeat:'+hashStr(JSON.stringify(review.humanReview)),data:BDC_DECISION.ruleOverride(review),at:new Date().toISOString()};ruleWarning='';ruleBlocked=false;aiEpoch++;aiView={key:'',cards:[],loading:false,handoff:true,reason:review.humanReview.reason,error:''};stage1Preview=null;renderDecision();renderReply(review.humanReview.reason);return;}
    // 开着网页翻译、达人最后几条没读到原文：不拿译文去匹配
    if (creatorTailNoOrig(buffer)) {
      const translatedDecision=currentDecision();
      console.log('[BD场景]',{版本:CONTENT_BUILD,店铺:shop,场景:translatedDecision.scenario?.key||'未匹配',原文就绪:false,历史流程步:translatedDecision.flow?.bdStep||0,旧卡片已清除:true});
      if(translatedDecision.scenario?.key==='D10'){
        rp={convKey:curCardKey,shop,scopeKey:currentRuleScope(),sig:'translation-D10',data:BDC_DECISION.ruleOverride(translatedDecision),at:new Date().toISOString()};
        ruleWarning='D10：买样返款未成交，询问退款条件。当前为译文识别，原文尚未就绪，请刷新聊天页后重试；不显示旧阶段卡片';
      }else{rp=null;ruleWarning='原文尚未就绪，已清除旧卡片，请刷新聊天页后重试';}
      ruleBlocked=true;renderDecision();return renderReply(ruleWarning);
    }
    console.log('[BD场景]',{版本:CONTENT_BUILD,店铺:shop,场景:currentDecision().scenario?.key||'未匹配',原文就绪:true,历史流程步:currentDecision().flow?.bdStep||0});
    const scopeKey=currentRuleScope(),decision=currentDecision(),context=BDC_RULE_CONTEXT.inputSignature(list,shop,scopeKey),sig=context.signature+'|'+hashStr(JSON.stringify(decision));
    ruleWarning='';ruleBlocked=false;
    if (!rp || rp.sig !== sig || rp.scopeKey!==scopeKey || force) {
      const changed=!rp||rp.sig!==sig||rp.scopeKey!==scopeKey;
      let data;try{data=BDC_DECISION.ruleOverride(decision)||globalThis.BDC_REPLY.suggest(list,3,shop);if(globalThis.BDC_SCENE_V3.supports(shop))data={...data,items:data.items.filter(e=>!BDC_SCENE_ROUTING.obsolete(e,decision))};const bank=data.items.filter(e=>globalThis.BDC_BUYFLOW?.asksBankCard(e.text||e.th));if(bank.length)data={...data,items:data.items.filter(e=>!bank.includes(e)),reason:(data.reason||'')+'｜已隐藏'+bank.length+'条索要银行卡号的话术（退款请用电子钱包）'};}catch{ruleWarning='规则重新匹配失败，保留当前对话已有卡片';ruleBlocked=true;renderReply(ruleWarning);return;}
      if(changed&&!aiView.loading&&aiView.key&&aiView.key!==stage1Key()){aiEpoch++; aiView={key:'',cards:[],loading:false,error:''};}
      console.log('[BD规则]',{店铺:shop,输入指纹:sig,消息数:context.sourceMessages,回看BD条数:context.bdMessages,回看达人条数:context.creatorMessages,规则:data.rule,编号:data.items.map(e=>e.id),强制刷新:force});
      const at = new Date().toISOString();
      rp = { convKey: curCardKey, sig, data, at, shop,scopeKey,context };
      // 同一对话里上一条推荐还没结果、也没被选：不再追踪（保留 shown）
      rpTracks = rpTracks.filter((t) => t.result === 'picked' || t.convKey !== curCardKey);
      const base = lastReal(list);
      const baseHash = base ? hashStr(msgSig(base)) : '';
      rpTracks.push({ at, convKey: curCardKey, baseHash, result: 'shown' });
      rpLog((log) => log.push({
        at, shop, shopName: readShop().name || '', creator: ui.creator.value.trim(), convKey: curCardKey,
        creatorText: creatorTail(list), rule: data.rule, suggested: data.items.map((e) => e.id),
        picked: null, filledText: '', sentText: '', result: 'shown', baseHash,
      }));
    }
    renderReply();
    void generateAI(false);
  }

  // Language affects presentation/fill only; suggest() always sees original creator messages.
  function replyLanguageKey(shop) {
    // Prefer the stable IM shop ID. Separate same-country shops as well.
    const id = new URL(location.href).searchParams.get('shop_id');
    return id ? shop + ':id:' + id : shop;
  }
  // 0.9.127：菲律宾店（箱包、泳衣）只填英文，不用本地语
  const englishOnly = shop => globalThis.BDC_REPLY?.SHOPS?.[shop]?.country === 'PH';
  function replyLanguage(shop) {
    if (englishOnly(shop)) return 'en';
    return config.replyLanguages?.[replyLanguageKey(shop)] === 'en' ? 'en' : 'local';
  }
  function replyText(entry, language, shop = rp?.shop || replyShop()) {
    if (language === 'en' && String(entry.en || '').trim()) return entry.en;
    if (language === 'en' && englishOnly(shop)) return ''; // 没有英文就不填，避免把菲律宾语发出去
    return entry.text || entry.th || '';
  }
  let replyDiagnostic='';
  function ensureReplyModule(expand=false){
    if(!ui?.bd||!ui.replyBox)return null;
    let module=ui.bd.querySelector('.replyModule');
    if(!module){module=document.createElement('details');module.className='replyModule';const summary=document.createElement('summary');summary.textContent='推荐回复';module.append(summary);ui.bd.prepend(module);module.addEventListener('toggle',()=>{config.replyOpen=module.open;void saveConfig();});}
    if(!module.contains(ui.replyBox))module.append(ui.replyBox);
    if(ui.bd.firstElementChild!==module)ui.bd.prepend(module);
    module.hidden=false;module.style.display='';ui.replyBox.hidden=false;ui.replyBox.style.display='';if(expand)module.open=true;
    return module;
  }
  function baseDecision(messages,progressCard) {
    const scope=currentRuleScope();
    return BDC_DECISION.evaluate({shop:replyShop(),messages,progressCard,qualification:BDC_QUALIFICATION.payload(qualificationCurrent(true),config.creatorQualification),override:decisionOverride?.scope===scope?decisionOverride.code:undefined});
  }
  function currentDecision(){return baseDecision(cleanBuffer(),attachedProgress());}
  function renderDecision(){renderProgress();if(ui?.replyBox)BDC_DECISION.view(ui.replyBox,currentDecision(),code=>void applyDecision(code));}
  async function applyDecision(code){if(code!=='auto'&&!BDC_DECISION.MANUAL.includes(code))throw Error('决策选项无效');decisionOverride=code==='auto'?null:{scope:currentRuleScope(),code};updateReply(recommendationReady(readCard()),true);renderDecision();if(currentDecision().code!=='pending'&&config.aiEnabled!==false&&!config.killSwitch)await generateAI(true);}
  function currentRuleScope(){return BDC_RULE_CONTEXT.scope(curCardKey,replyShop(),replyShopChoiceKey());}
  function ruleConsoleState(){const model=BDC_RULE_CONTEXT.display(rp,{scopeKey:currentRuleScope(),warning:ruleWarning,canFill:!ruleBlocked&&!runState.inviteRunning&&!runState.batchRunning&&!runState.singleRunning});return{...model,items:undefined,cards:model.items.map((e,index)=>({index,id:e.id,scene:e.scene,note:e.note,ai:false,local:e.text||e.th,en:e.en,zh:e.zh})),diagnostics:rp?.context||null};}
  function ensureReplyRegions(){
    let ai=ui.replyBox.querySelector('.aiRegion'),rules=ui.replyBox.querySelector('.ruleRegion');
    if(!rules){rules=document.createElement('section');rules.className='ruleRegion';const title=document.createElement('b');title.textContent='规则推荐';rules.append(title);const notice=document.createElement('small');notice.className='ruleNotice';rules.append(notice);for(const sel of ['.rpHead','.rpReason','.rpList','.rpMore']){const e=ui.replyBox.querySelector(sel);if(e)rules.append(e);}ui.replyBox.append(rules);}
    if(!ai){ai=document.createElement('section');ai.className='aiRegion';const title=document.createElement('b');title.textContent='AI 推荐';ai.append(title);ui.replyBox.insertBefore(ai,rules);}
    return{ai,rules};
  }
  function diagnoseReply(msg){
    try{
      const module=ui?.bd?.querySelector('.replyModule'),last=buffer.filter(m=>m.sender==='creator').at(-1),shop=readShop();
      const data={模块已渲染:!!module&&module.contains(ui.replyBox),当前店铺:replyShop()||'未识别',有达人消息:!!last?.text,推荐条数:ruleConsoleState().cards.length,有状态提示:!!msg,手册版本:'materials-v1',页面面板已隐藏:!!config.panelHidden};
      const signature=JSON.stringify(data);if(signature!==replyDiagnostic){replyDiagnostic=signature;console.log('[BD推荐]',data);}
    }catch(error){console.log('[BD推荐] 诊断失败',error.message);}
  }
  function renderReply(msg) {
    ensureReplyModule();ensureReplyRegions();ensureReplyShopChooser();renderDecision();renderAutoReply();diagnoseReply(msg);
    if(!aiView.loading&&aiView.key&&rp&&aiView.key!==stage1Key()){aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};}renderAICards(msg);
    const shop = rp?.shop || replyShop();
    const language = replyLanguage(shop);
    const model=BDC_RULE_CONTEXT.display(rp,{scopeKey:currentRuleScope(),warning:msg||ruleWarning,canFill:!ruleBlocked&&!runState.batchRunning&&!runState.inviteRunning&&!runState.singleRunning});
    const key=JSON.stringify([model.scopeKey,model.signature,model.reason,model.note,model.items.map(e=>e.id),model.canFill,language]);
    if (key !== rpView) ui.rpLib.textContent = model.items.length && rp ? `（${globalThis.BDC_REPLY?.SHOPS?.[rp.shop]?.label||rp.shop}话术库）` : '';
    if (key === rpView) return;
    rpView = key;
    const list = ui.rpList;
    list.textContent = '';
    const languageSelect = ui.replyBox.querySelector('.rpLanguage');
    if (languageSelect) {
      languageSelect.value = language;
      const hasEnglish = !!globalThis.BDC_REPLY?.SHOPS?.[shop]?.ENTRIES.some(e => String(e.en || '').trim());
      languageSelect.querySelector('[value="en"]').disabled = !hasEnglish;
      languageSelect.querySelector('[value="en"]').textContent = hasEnglish ? '英文' : '暂无英文';
      const only = englishOnly(shop), local = languageSelect.querySelector('[value="local"]');
      if (local) { local.disabled = only; local.textContent = only ? '本地语（菲律宾店只填英文）' : '本地语'; }
    }
    ui.replyBox.classList.remove('more');
    ui.rpMore.textContent = '更多';
    const notice=ui.replyBox.querySelector('.ruleNotice');notice.textContent=model.note;notice.hidden=!model.note;
    const data={items:model.items};ui.rpReason.textContent=model.reason;
    if(!data.items.length){ui.rpMore.hidden=true;return;}
    for (const e of data.items) {
      const item = document.createElement('div');
      item.className = 'rpItem';
      const el = (cls, text) => { const d = document.createElement('div'); d.className = cls; d.textContent = text; item.appendChild(d); return d; };
      el('rpScene', `${e.sourceId||'#'+e.id} ${e.scene}`);
      const th = el('rpTh', replyText(e, language));
      th.title = '点击展开 / 收起';
      th.onclick = () => th.classList.toggle('open');
      el('rpZh', e.zh);
      if (language === 'en' && !String(e.en || '').trim()) el('rpNote', englishOnly(shop) ? '暂无英文，菲律宾店不填本地语（这条不能填入）' : '暂无英文，填入时使用本地语');
      const otherLanguage = language === 'en' ? 'local' : 'en';
      const other = el('rpOther', replyText(e, otherLanguage));
      other.hidden = true;
      if (e.note) el('rpNote', '备注：' + e.note);
      const row = document.createElement('div');
      row.className = 'row';
      const btn = (text, action, small = false) => { const b = document.createElement('button'); b.className = small ? 'b rpSmall' : 'b'; b.textContent = text; b.onclick = action; row.appendChild(b); return b; };
      const ruleEntry={...e,_ruleSig:model.signature,_ruleScope:model.scopeKey};
      const primary=btn('填入', () => useReply(ruleEntry, 'fill', language));primary.disabled=!model.canFill;
      const alternate = btn(otherLanguage === 'en' ? '填英文' : '填本地语', () => useReply(ruleEntry, 'fill', otherLanguage), true);
      alternate.disabled=!model.canFill;
      const compare = btn('看另一种', () => { other.hidden = !other.hidden; compare.textContent = other.hidden ? '看另一种' : '收起对照'; }, true);
      if (otherLanguage === 'en' && !String(e.en || '').trim()) {
        alternate.disabled = true; alternate.textContent = '暂无英文'; compare.disabled = true;
      }
      btn('复制', () => useReply(ruleEntry, 'copy', language), true);
      item.appendChild(row);
      list.appendChild(item);
    }
    ui.rpMore.hidden = data.items.length < 2;
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* 换个办法 */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      ui.replyBox.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  // 「填入」只把话术写进聊天输入框，由 BD 自己检查并按发送
  async function useReply(entry, mode, language = replyLanguage(replyShop())) {
    const review=currentDecision().humanReview;if(review?.required)return toast(review.reason,5000);
    const cur = entry.ai ? {convKey:curCardKey,at:aiView.preview?.requestId||aiView.key,shop:replyShop()} : rp;
    if (!cur) return;
    if(!entry.ai&&(cur.scopeKey!==currentRuleScope()||entry._ruleSig&&entry._ruleSig!==cur.sig||entry._ruleScope&&entry._ruleScope!==cur.scopeKey||!cur.data.items.some(e=>e.id===entry.id)))return toast('规则推荐或店铺已变化，请刷新后再填入');
    if(!entry.ai&&mode==='fill'&&ruleBlocked)return toast('当前会话原文尚未就绪，请等待后再填入');
    if(entry.ai&&(config.killSwitch||workbookBlocked(entry)||aiView.key!==stage1Key()))return toast('候选被安全检查阻断或AI已停止，不能填入');
    const c = readCard();
    const ck = cardKeyOf(c);
    if (progressIdentityMismatch(c) || !ck || ck !== cur.convKey || curCardKey !== cur.convKey || (staleKey && ck === staleKey)) return toast('对话已切换，请重新选择');
    const text = replyText(entry, language);
    if (!String(text).trim()) return toast('这条没有英文，菲律宾店只填英文，不能填入本地语', 4000);
    if (mode === 'copy') {
      if (!(await copyText(text))) return toast('复制失败，请手动选中文字复制');
      toast('已复制');
    } else {
      const id = cur.at + '|' + entry.id + '|' + hashStr(text);
      const overwrite = !!(rpArm && rpArm.id === id && Date.now() < rpArm.until);
      try {
        await mainRequest('BD_FILL_REPLY', '', 4000, { text, overwrite });
        rpArm = null;
      } catch (e) {
        if (e.message === 'DRAFT') {
          rpArm = { id, until: Date.now() + REPLY_ARM_MS };
          return toast('输入框已有内容，再点一次覆盖', REPLY_ARM_MS);
        }
        return toast('填入失败：' + e.message, 4000);
      }
      toast('已填入，请检查后自己发送', 3500);
    }
    const now = Date.now();
    let t = rpTracks.find((x) => x.at === cur.at && x.convKey === cur.convKey);
    if (!t) { t = { at: cur.at, convKey: cur.convKey, baseHash: '' }; rpTracks.push(t); }
    Object.assign(t, { result: 'picked', filledText: text, pickedAt: now });
    rpUpdate(cur.at, cur.convKey, { picked: entry.id, filledText: text, result: 'picked', pickedAt: new Date(now).toISOString(),ai:!!entry.ai });
    if(entry.ai&&mode!=='copy')trackAIPick(entry,text,cur);
    return true;
  }

  // 打开页面时：接着追踪 10 分钟内填入过的推荐；超过 10 分钟没发的记为 not_sent
  async function restoreReplyTracks() {
    const log = (await getLocal('replyLog')) || [];
    const now = Date.now();
    let expired = false;
    for (const e of log) {
      if (e.result !== 'picked') continue;
      const t0 = Date.parse(e.pickedAt || e.at) || 0;
      if (now - t0 > REPLY_SEND_WINDOW) expired = true;
      else rpTracks.push({ at: e.at, convKey: e.convKey, baseHash: e.baseHash || '', result: 'picked', filledText: e.filledText, pickedAt: t0 });
    }
    if (expired) {
      rpLog((l) => {
        for (const e of l) if (e.result === 'picked' && now - (Date.parse(e.pickedAt || e.at) || 0) > REPLY_SEND_WINDOW) e.result = 'not_sent';
      });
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
  async function acquireDetail(status, options={}) {
    const cname = options.cname||autoTarget;
    let listener,detailJobId;const detailStarted=Date.now();
    const qualLog=stage=>{if(options.purpose==='qualification')console.log('[BD资质]',{方式:'后台标签页',阶段:stage,耗时Ms:Date.now()-detailStarted});};
    try {
      qualLog('验证当前店铺');const im = new URL(location.href);
      const shopRegion = im.searchParams.get('shop_region'), shopId = im.searchParams.get('shop_id');
      if (!shopRegion || !shopId) throw new Error('无法确定当前店铺');
      const expected=await detailMessage({ type: 'EXPECT_DETAIL', cname, shopRegion, shopId, purpose:options.purpose });detailJobId=expected.jobId;qualLog('预留后台查询→捕获网址/达人ID');
      const done = new Promise(resolve => {
        listener = msg => { if (msg.type === 'DETAIL_DONE' && msg.cname === cname && (!detailJobId||msg.jobId===detailJobId)) resolve(msg); };
        chrome.runtime.onMessage.addListener(listener);

      });
      console.log('[BD详情] IM获取详情URL', cname);
      const result = await mainRequest('BD_CAPTURE_DETAIL_URL', cname, 3000);
      qualLog('已捕获详情网址/达人ID');const originalUrl = result.url;
      const corrected = new URL(originalUrl);
      corrected.searchParams.set('shop_region', shopRegion);
      corrected.searchParams.set('shop_id', shopId);
      result.url = corrected.href;
      if(options.purpose==='qualification')console.log('[BD资质]',{阶段:'达人ID与打开网址',creatorId:corrected.searchParams.get('cid')||'缺失',idSource:'资料卡更多信息捕获网址的cid参数',url:BDC_QUAL_DIAGNOSTICS.safeURL(result.url),耗时Ms:Date.now()-detailStarted});
      console.log('[BD详情] 原网址', originalUrl, '→ 修正后', result.url);
      if(options.purpose==='qualification'&&(!needsQualification()||nameKey(qualificationIdentity().name)!==nameKey(cname)||runState.inviteRunning||runState.batchRunning||runState.singleRunning))throw Error('当前操作状态变化，延后查询');
      const opened = await detailMessage({ type: 'OPEN_DETAIL', cname, url: result.url });
      console.log('[BD详情] IM打开的tabId', opened.tabId);
      console.log('[BD详情] IM等待DETAIL_DONE', cname);
      qualLog('后台页已创建→等待加载/解析/滚动');const completion = await done;qualLog('后台页已关闭→取得结果');
      if (!completion.ok) throw new Error(completion.reason || '详情加载失败');
      creatorsCache = await getLocal('creators') || {};
      console.log('[BD详情] IM详情已保存且标签页已关闭', cname);
      return options.purpose==='qualification'?completion:'';
    } catch (error) {
      await detailMessage({ type: 'DETAIL_TIMEOUT', cname }).catch(e => console.log('[BD详情] 清理失败', e.message));
      console.log('[BD详情]', error.message);
      return options.purpose==='qualification'?{ok:false,reason:'详情获取失败：'+error.message}:'详情获取失败：' + error.message;
    } finally {
      if (listener) chrome.runtime.onMessage.removeListener(listener);
    }
  }
  const pendingMain=new Map();let activeInviteStep=null;
  function abortMain(reason='操作已取消'){for(const cancel of [...pendingMain.values()])cancel(reason);}
  async function mainRequest(type, name, timeout, extra = {}) {
    if(autoReply.running && ['BD_OPEN_CARD','BD_INVITE_DRY','BD_INVITE_SEND','BD_SEND_IMAGE','BD_SEND_PRODUCT'].includes(type)) {
      const scope=autoReply.shopScope;
      async function checkHold() {
        const manual=await arHandoffs('list',{},scope);
        if(scope!==replyShopChoiceKey() || autoReply.stop)throw Object.assign(Error('本次自动操作已停止'),{code:'AR_SCOPE_STOP'});
        if(Object.hasOwn(manual,nameKey(name)))throw Object.assign(Error('该达人已转人工'),{code:'AR_MANUAL_HOLD'});
      }
      await checkHold();
      if(type==='BD_OPEN_CARD'){
        const located=await dispatchMain(type,name,timeout,{...extra,mode:'locate'});
        if(located?.ineligible)return located;
        await checkHold();
        return dispatchMain(type,name,timeout,{...extra,mode:'visible'});
      }
    }
    return dispatchMain(type,name,timeout,extra);
  }
  function dispatchMain(type, name, timeout, extra = {}) {
    if (taskDraining && !runState.singleRunning && !runState.batchRunning && !runState.inviteRunning && !['BD_SHOW_PROFILE','BD_INVITE_RESET','BD_SYNC_IDENTITY'].includes(type)) return Promise.reject(new Error('任务已停止'));
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      if(activeInviteStep&&!['BD_INVITE_RESET','BD_SHOW_PROFILE','BD_READ_MESSAGES','BD_SYNC_IDENTITY'].includes(type))timeout=Math.max(1,Math.min(timeout,activeInviteStep.deadline-Date.now()));
      const resultType = /^BD_(SEND_IMAGE|SEND_PRODUCT|SHOW_PROFILE|INVITE_RESET|READ_MESSAGES|SYNC_IDENTITY|UNREPLIED_LIST|OPEN_CARD)$/.test(type) ? type + '_RESULT' : type === 'BD_INVITE_SEND' ? 'BD_INVITE_SEND_RESULT' : type === 'BD_FILL_REPLY' ? 'BD_FILL_REPLY_RESULT' : type === 'BD_INVITE_DRY' ? 'BD_INVITE_DRY_RESULT' : type === 'BD_CAPTURE_DETAIL_URL' ? 'BD_DETAIL_URL' : type === 'BD_DETAIL_REACT' ? 'BD_DETAIL_RESULT' : type === 'BD_CLICK_CONTACT' ? 'BD_CLICK_RESULT' : 'BD_SEARCH_RESULT';
      let monitor;
      const cleanup = () => { clearTimeout(timer);clearInterval(monitor);pendingMain.delete(requestId); window.removeEventListener('message', listener); };
      const listener = event => {
        if (event.source !== window || event.origin !== location.origin || event.data?.type !== resultType || event.data.requestId !== requestId) return;
        cleanup();
        if (event.data.ok) resolve(event.data); else { const error = new Error(event.data.reason || '主环境操作失败'); error.data = event.data; reject(error); }
      };
      const cancel=reason=>{window.postMessage({type:'BD_ABORT_OPERATION',requestId},location.origin);cleanup();reject(new Error(reason));};
      const timer = setTimeout(() => cancel(type+' 操作超时'), timeout);pendingMain.set(requestId,cancel);
      if(selectionMonitor && ['BD_INVITE_SEND','BD_SEND_PRODUCT','BD_SEND_IMAGE'].includes(type)){
        const check=()=>{try{return selectionMonitor?.check();}catch{return false;}};
        if(!check()){cancel('发送前会话已变化');return;}
        monitor=setInterval(()=>{if(!check())cancel('发送期间对方消息或合作进度已变化，请核对该条。');},300);
      }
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
    const epoch = taskEpoch;
    const started = Date.now();
    let round = 0, previous = buffer.length, noGrowth = 0, loadingSince = 0;
    let quietSince = 0, recoveryAt = 0, recoveryCount = 0, reason = '', missingRounds = 0, errorRounds = 0;
    while (true) {
      if (epoch !== taskEpoch) throw new Error('任务已停止或重置');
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
  const flatSpace = text => String(text || '').replace(/\s+/g, ' ').trim();
  // Read only the composer area BELOW the message viewport, excluding history, top bar and extension panel.
  function inviteBottomState() {
    const room=document.querySelector(AUTO_SELECTORS.chatRoom);
    if(!room)return {text:'',hasEditor:false};
    const history=room.querySelector('.chatd-scrollView-content');
    const viewport=room.querySelector('.chatd-scrollView')||history;
    if(!viewport)return {text:'',hasEditor:false};
    const boundary=viewport.getBoundingClientRect().bottom;
    const inBottom=el=>{
      if(host.contains(el)||history?.contains(el)||el.closest(AUTO_SELECTORS.topBar)||!el.getClientRects().length)return false;
      const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
      return rect.top>=boundary-2&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>0;
    };
    const hasEditor=[...room.querySelectorAll('textarea,input,[contenteditable="true"]')].some(el=>
      inBottom(el)&&!el.disabled&&!el.readOnly&&el.getAttribute('aria-disabled')!=='true'&&
      (el.isContentEditable||el.tagName==='TEXTAREA'||el.tagName==='INPUT'&&['text','search',''].includes(el.type||'')));
    const leaves=[...room.querySelectorAll('*')].filter(el=>!el.children.length&&inBottom(el));
    // Prefer recovered original; retain rendered language as a fallback when translation stripped original data.
    const original=leaves.map(el=>origOf(el)||'').join(' '),shown=leaves.map(el=>el.innerText||el.textContent||'').join(' ');
    return {text:flatSpace(original)+'\n'+flatSpace(shown),hasEditor};
  }
  function inviteBottomText(){return inviteBottomState().text;}
  function inviteBlockReason(name, useHistory, log=true) {
    if(inviteNormalize(readCard().name).toLowerCase()!==inviteNormalize(name).toLowerCase())return '';
    const bottom=inviteBottomState(),reason=globalThis.BDC_INVITE_POLICY.notice(bottom.text,bottom.hasEditor);
    if(log||reason)console.log('[BD邀请]',name,'| 底部输入区:',bottom.text.slice(0,60),'| 可输入框:',bottom.hasEditor,'| 结论:',reason||'继续发送');
    return reason;
  }
  // ---------------- 批量任务上报到局域网监控 ----------------
  // 报进度、失败 / 跳过原因；批量邀请另外报活动标识和话术模板原文（负责人要求，只存在局域网的监控电脑上）。
  // 不报聊天消息内容、达人联系方式或账号。由 background 发请求，失败不影响任务本身
  const MON_MIN_GAP = 3000, MON_HEARTBEAT = 30000;
  const monLast = {}, monTimer = {};
  let monInvite = null;   // 正在跑 / 刚跑完的批量邀请：返回上报内容的函数
  const monId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  function taskShop(force = false) {
    const shop=readShop(force);
    return globalThis.BDC_TASK_SCOPE.fromUrl(location.href,{shopName:shop.name,region:shop.country||config.region||guessRegion()});
  }
  function shopConflictReason(owner) {
    return '这个店铺已经有批量任务在运行（'+(owner.tabTitle||'标签页 '+owner.tabId)+'，标签页 '+owner.tabId+'）';
  }
  function recordInShop(record,scope) {
    const old=globalThis.BDC_TASK_SCOPE.identity(record.shopScope||{shopId:record.shopId,shopName:record.shopName,region:record.shopCountry||record.region});
    return globalThis.BDC_TASK_SCOPE.same(old,scope);
  }
  async function persistRecordUpdates(records) {
    if(!contextAlive())return false;
    try{
      const result=await chrome.runtime.sendMessage({type:'BD_RECORD_UPSERT',records});
      if(!result?.ok)throw new Error(result?.reason||'保存失败');return true;
    }catch(error){if(!contextAlive()||/context invalidated/i.test(error.message))invalidateContext();else toast('保存失败：'+error.message);return false;}
  }
  function monBase(extra, scope = leaseShop || taskShop()) {
    const s = readShop();
    const r = config.region || guessRegion();
    let version = '';
    try { version = chrome.runtime.getManifest().version; } catch (e) { /* 插件已更新 */ }
    const shopName=scope?(scope.shopName||''):(s.name||''),id=scope?.shopId||'';
    const taskId=extra.taskId&&scope?(id||hashStr(scope.key))+':'+extra.taskId:extra.taskId;
    return { bd: config.bdName || '', country: scope?(REGIONS[scope.region]||''):(s.country||REGIONS[r]||''),
      shop:id?(shopName.slice(0,44)||'店铺')+'（ID:'+id+'）':shopName,shopId:id,shopKey:scope?.key||'',
      taskType:/采集/.test(extra.task||'')?'collect':'invite',machine:config.machine||'',version,...extra,taskId };
  }
  function batchMonitorReport() {
    const st = batchState;
    if (!st) return null;
    if (!st.taskId) { st.taskId = monId(); st.startedAt = new Date().toISOString(); }
    const by = (x) => st.items.filter((i) => i.status === x);
    const success = by('success').length, failed = by('failed'), skipped = by('skipped').length;
    return monBase({
      taskId: st.taskId, task: '批量采集', phase: st.phase || '', running: !!runState.batchRunning, current: st.current || '',
      total: st.items.length, done: success + failed.length + skipped, success, failed: failed.length, skipped,
      failures: failed.map((i) => ({ name: i.name, reason: i.reason || '' })),
      skips: by('skipped').map((i) => ({ name: i.name, reason: i.reason || '' })), startedAt: st.startedAt,
    },st.shopScope);
  }
  function monitorSend(report) {
    if (!config.monitorUrl || !contextAlive()) return;
    try {
      chrome.runtime.sendMessage({ type: 'monitor', report }, (res) => {
        const err = chrome.runtime.lastError;
        if (!ui || !ui.monLine) return;
        const bad = !!err || !res || (!res.ok && !res.skipped);
        ui.monLine.hidden = !bad;
        if (bad) ui.monLine.textContent = '监控未连接' + (res && res.reason ? '（' + res.reason + '）' : '');
      });
    } catch (e) { /* 插件已更新：不影响任务 */ }
  }
  // 同一任务两次上报至少隔 3 秒，3 秒内的变化合并成一次（发的时候取最新状态）；force：任务结束时立即上报
  function monitor(build, force) {
    if (!config.monitorUrl) return;
    let r;
    try { r = build(); } catch (e) { return; }
    if (!r || !r.taskId) return;
    const id = r.taskId, now = Date.now(), wait = MON_MIN_GAP - (now - (monLast[id] || 0));
    if (force || wait <= 0) {
      clearTimeout(monTimer[id]); monTimer[id] = null;
      monLast[id] = now; monitorSend(r);
    } else if (!monTimer[id]) {
      monTimer[id] = setTimeout(() => {
        monTimer[id] = null; monLast[id] = Date.now();
        try { const latest = build(); if (latest) monitorSend(latest); } catch (e) { /* 忽略 */ }
      }, wait);
    }
  }
  // 运行中每 30 秒一次心跳；服务器 2 分钟收不到就显示「失联」
  setInterval(() => {
    if (runState.batchRunning) monitor(batchMonitorReport);
    if (runState.inviteRunning && monInvite) monitor(monInvite);
  }, MON_HEARTBEAT);

  // ---------------- 批量邀请：试运行（只填写再清空）/ 正式发送 ----------------
  // New sends are stored per shop by background; legacy bdInviteSent remains read-only deduplication.
  // status：sending（点发送前先记下）/ sent（已确认）/ unconfirmed（点过发送但没确认到）。三种都算「这个活动已发过」，不会再发
  const taskStorageKey = (base, scope = leaseShop || taskShop()) => scope ? base+':'+scope.key : base;
  const INVITE_CONFIRM_MS = 8000;
  const INVITE_EDITOR = '[class*="chatRoom-"] textarea, [class*="chatRoom-"] input, [class*="chatRoom-"] [contenteditable="true"]';
  async function inviteSentAll() {
    const result=await chrome.runtime.sendMessage({type:'BD_INVITE_READ',shop:leaseShop||taskShop()});
    if(!result?.ok)throw new Error(result?.reason||'读取本店发送记录失败');return result.all;
  }
  async function inviteDailyCount() {
    const result=await chrome.runtime.sendMessage({type:'BD_INVITE_DAILY'});
    if(!result?.ok)throw new Error(result?.reason||'读取每日发送数量失败');return result.count;
  }
  let inviteSentQueue = Promise.resolve(),inviteQuotaLimit=30;
  function inviteSentWrite(campaign, name, rec) {
    const shop=structuredClone(leaseShop||taskShop()),dailyLimit=inviteQuotaLimit;
    inviteSentQueue = inviteSentQueue.catch(()=>{}).then(async () => {
      const result=await chrome.runtime.sendMessage({type:'BD_INVITE_WRITE',shop,campaign,name:nameKey(name),record:rec,dailyLimit});
      if(!result?.ok)throw new Error(result?.reason||'保存本店发送记录失败');
    });
    return inviteSentQueue;
  }
  function inviteEditorText() {
    const el = [...document.querySelectorAll(INVITE_EDITOR)].find((e) => !host.contains(e) && e.getClientRects().length);
    return el ? (el.isContentEditable ? el.innerText : el.value) : null;
  }
  async function inviteNoticeReason(name) {
    const room=document.querySelector(AUTO_SELECTORS.chatRoom);
    if(room)await fillOrig(room);
    if(inviteNormalize(readCard().name).toLowerCase()!==inviteNormalize(name).toLowerCase())throw new Error('提示检查时会话已切换');
    return inviteBlockReason(name,false);
  }
  async function inviteReplyCheck(name,skipReplied) {
    const notice=await inviteNoticeReason(name);if(notice)return notice;
    const container=document.querySelector(AUTO_SELECTORS.wheelContent);
    if(!container)throw new Error('未找到当前会话消息区');
    await fillOrig(container);
    const current=document.querySelector(AUTO_SELECTORS.wheelContent);
    if(!current||inviteNormalize(readCard().name).toLowerCase()!==inviteNormalize(name).toLowerCase())throw new Error('回复检查时会话已切换');
    const raw=extract(current,{ignoreSwap:true});
    const messages=globalThis.BDC_MSG?globalThis.BDC_MSG.normalize(raw):raw;
    const res=await chrome.runtime.sendMessage({type:'BD_INVITE_HISTORY',shop:leaseShop||taskShop(),name:nameKey(name)});
    if(!res?.ok)throw new Error(res?.reason||'读取上次发送记录失败');
    const result=globalThis.BDC_INVITE_POLICY.analyze(messages,res.record,skipReplied);
    console.log('[BD邀请]',name,'| 回复检查:',result);return result.reason;
  }
  async function inviteRememberSuccess(item,steps,scope,campaign,taskId) {
    if(!steps?.length)return;
    const at=steps.at(-1).at||new Date().toISOString();
    const result=await chrome.runtime.sendMessage({type:'BD_INVITE_SUCCESS',shop:scope,name:nameKey(item.name),record:{eventId:taskId+'|'+item.name+'|'+at,at,campaign,steps}});
    if(!result?.ok)throw new Error(result?.reason||'保存成功发送历史失败');
  }
  // 聊天区最底部那条消息（用插件自己的「我 / 达人」识别）。
  // 跳过底部的系统提示；但和本次发送内容完全一样的消息不跳过（窄窗口里气泡接近居中时，位置识别可能判成「系统」）
  function inviteLastMessage(want = '') {
    const c = document.querySelector(AUTO_SELECTORS.wheelContent) || findBy(site().containerSel, site().containerSig);
    if (!c) return { count: 0, last: null };
    const list = extract(c);
    let last = null;
    for (let i = list.length - 1; i >= 0 && !last; i--) {
      if (list[i].sender !== 'system' || (want && inviteNormalize(list[i].text) === want)) last = list[i];
    }
    return { count: list.length, last };
  }

  function applyPanelHidden() { if (host) host.style.setProperty('display', config.panelHidden ? 'none' : '', 'important');ui?.panel?.classList.toggle('collapsed',!!config.collapsed);if(!config.panelHidden)ensureReplyModule(config.replyOpen!==false); }
  async function revealPanel() { config.panelHidden = false;config.collapsed=false;ui?.panel?.classList.remove('collapsed');applyPanelHidden();if(ui?.panel)applySavedPos();const hint=ui?.bd?.querySelector('.remoteTaskHint');if(hint)hint.textContent='需要人工处理，请在侧边栏查看';await saveConfig(); }
  function stopLocalTasks(reason) {
    if(runState.inviteRunning)void inviteController?.finishWatch?.(reason);
    taskEpoch++; batchControl = 'stop'; runState.inviteStop = true;
    runState.inviteRunning = runState.batchRunning = runState.singleRunning = false;
    if (leaseHeartbeat !== null) { window.clearInterval(leaseHeartbeat); contextTimers.delete(leaseHeartbeat); leaseHeartbeat = null; }
    const status = ui?.bd?.querySelector('.inviteStatus'); if (status) status.textContent = reason;
    refreshTaskButtons();
  }
  async function refreshLeaseState() {
    if (!contextAlive()) return;
    try {
      const shop=taskShop();
      if(leaseToken&&!globalThis.BDC_TASK_SCOPE.same(shop,leaseShop)){
        stopLocalTasks('店铺已切换，任务已停止');await taskLease('BD_TASK_RELEASE');
      }
      const result = await chrome.runtime.sendMessage({ type: 'BD_TASK_STATUS',shop });
      if (!result?.ok) throw new Error(result?.reason || '未收到锁状态');
      leaseView = result; leaseError = '';
      if (leaseToken && result.owner?.token !== leaseToken) {
        const oldToken=leaseToken;leaseToken=null;stopLocalTasks('店铺已切换或本店任务锁已失效，已停止');
        await chrome.runtime.sendMessage({type:'BD_TASK_RELEASE',token:oldToken,shop:leaseShop});leaseShop=null;
      }
    } catch (error) { leaseError = '无法读取跨标签页锁：' + error.message; }
    refreshTaskButtons();
  }
  async function taskLease(type, kind = '批量任务', releaseOwn = false) {
    const token = leaseToken, epoch = taskEpoch, shop=type==='BD_TASK_ACQUIRE'?taskShop(true):(leaseShop||taskShop());
    if (type === 'BD_TASK_ACQUIRE') { if (taskAcquiring) return false; taskAcquiring = true; refreshTaskButtons(); }
    if (type === 'BD_TASK_RELEASE') {
      leaseToken = null;
      if (leaseHeartbeat !== null) { window.clearInterval(leaseHeartbeat); contextTimers.delete(leaseHeartbeat); leaseHeartbeat = null; }
    }
    try {
      const taskType=/采集/.test(kind)?'collect':/邀请|发送/.test(kind)?'invite':undefined;
      const result = await chrome.runtime.sendMessage({ type, token, kind, taskType, releaseOwn,shop });
      if (!result?.ok) { leaseError = result?.reason || '任务锁操作失败'; toast(leaseError); return false; }
      leaseError = '';
      if (type === 'BD_TASK_ACQUIRE') {
        if (epoch !== taskEpoch) { await chrome.runtime.sendMessage({ type:'BD_TASK_RELEASE',token:result.token,shop:result.shop }); return false; }
        leaseToken = result.token; leaseShop=result.shop||result.owner.shop;leaseView = { ...result,owner:result.owner,heldBySelf:true };
        leaseHeartbeat = setInterval(async () => {
          const current = leaseToken; if (!current) return;
          try {
            const beat = await chrome.runtime.sendMessage({ type:'BD_TASK_HEARTBEAT', token:current,shop:leaseShop });
            if (current !== leaseToken) return;
            if (!beat?.ok) { leaseToken = null; stopLocalTasks(beat?.reason || '任务锁已失效，已停止'); }
          } catch (error) { if (current === leaseToken) { leaseToken = null; stopLocalTasks('锁心跳失败：'+error.message); } }
        },10000);
      }
      if(type==='BD_TASK_RELEASE')leaseShop=null;
      return true;
    } catch (error) { leaseError = '任务锁操作失败：' + error.message; return false; }
    finally { if (type === 'BD_TASK_ACQUIRE') taskAcquiring = false; refreshTaskButtons(); }
  }
  for (const event of ['pagehide','beforeunload']) window.addEventListener(event, () => {
    stopLocalTasks('页面正在退出，任务已停止'); void taskLease('BD_TASK_RELEASE','批量任务',true);
  });
  chrome.runtime.onMessage.addListener((msg,sender,reply) => {
    if(msg?.type==='BD_BATCH_BUSY'){leaseView.anyRunning=!!msg.busy;renderUpdateBanner();reply({ok:true});return;}
    if(msg?.type==='BD_UPDATE_AVAILABLE'){availableUpdate=msg.info||null;renderUpdateBanner();reply({ok:true});return;}
    if (msg?.type !== 'BD_TASK_RESET_NOTICE') return;
    if (!globalThis.BDC_TASK_SCOPE.same(msg.shop,leaseShop||taskShop())) { reply({ok:true,ignored:true});return; }
    leaseToken = null; leaseShop=null;leaseView = {owner:null,heldBySelf:false,anyRunning:true}; leaseError = '';
    stopLocalTasks('本店批量状态已重置'); reply({ok:true});
  });
  chrome.storage.onChanged.addListener((changes,area) => { if (area === 'session' && (changes.bdTaskOwners||changes.bdTaskOwner)) void refreshLeaseState(); });
  setInterval(() => { void refreshLeaseState(); },2000);
  let inviteController=null,collectController=null;
  function setupInvite(root) {
    const box = document.createElement('details');
    box.className = 'inviteBox';
    box.open = !!config.inviteOpen;
    box.addEventListener('toggle',()=>{config.inviteOpen=box.open;saveConfig();});
    box.innerHTML = `<summary>批量邀请（独立模块）<span class="inviteSum" style="font-size:11px;color:#8a8f99"></span></summary>
      <div class="tip">多个任务同时跑时，请每个任务单独开一个窗口并保持可见，不要放在后台标签页</div>
      <label>邀请名单<textarea class="inviteNames" rows="3"></textarea></label>
      <div class="legacyTemplates" style="display:none">${[1,2,3].map(n => `<textarea class="inviteTemplate"></textarea>`).join('')}</div>
      <div style="display:flex;justify-content:space-between;align-items:center"><b>消息列表</b><button class="addSendStep" type="button">新增消息</button></div><div class="sendStepList"></div><div class="stepWarning" style="background:#fffbe6"></div>
      <div class="posterBox" style="display:none">
        <div class="lab">活动海报（jpg / png / webp，最大 5MB，最多5张）</div>
        <div class="tip">点浏览器右上角插件图标上传海报</div>
        <div class="posterGallery"></div><div class="posterErr" style="color:#cf1322;font-size:11px"></div>
      </div>
      <div style="display:none">${['A','B','C'].map(n => `<label><input class="inviteProduct"><span></span></label>`).join('')}</div>
      <label>活动标识（同一活动里发过的达人会自动跳过）<input class="inviteCampaign"></label>
      <label>达人之间最短间隔（秒）<input class="inviteMin" type="number" value="5" min="1"></label>
      <label>达人之间最长间隔（秒）<input class="inviteMax" type="number" value="10" min="1"></label>
      <label>单批上限（人）<input class="inviteBatchLimit" type="number" value="10" min="1"></label>
      <label>每日上限（人，所有活动合计）<input class="inviteDailyLimit" type="number" value="30" min="1"></label>
      <label class="chk"><input type="checkbox" class="inviteDry" checked>试运行模式（只填写再清空，不发送）</label>
      <label class="chk"><input type="checkbox" class="inviteSkipReplied" checked>跳过已回复的达人</label>
      <div class="inviteMode" style="font-weight:600"></div>
      <button class="invitePreview">生成预览</button><pre class="invitePreviewText" style="white-space:pre-wrap;max-height:200px;overflow:auto"></pre>
      <button class="inviteConfirm" disabled></button><div class="inviteDisabledReason" role="status" style="color:#cf1322;font-size:12px;white-space:pre-wrap"></div>
      <button class="inviteStop">立即停止</button><button class="inviteForce">强制停止</button><button class="resetBatchState" type="button" style="font-size:11px">重置本店批量状态</button>
      <div class="inviteStatus"></div><div class="inviteStats"></div><pre class="inviteResults" style="white-space:pre-wrap"></pre><button class="inviteCopy">复制失败名单</button><button class="inviteCopyReplied">复制已回复名单</button>`;
    ui.bd.insertBefore(box,ui.bd.querySelector('.collectModule'));
    const q = selector => box.querySelector(selector);
    let plan = null, results = [], previewError = '',inviteAttemptedCurrent=false;
    q('.inviteSkipReplied').checked=config.inviteSkipReplied!==false;
    q('.inviteSkipReplied').onchange=()=>{config.inviteSkipReplied=q('.inviteSkipReplied').checked;saveConfig();invalidate();};
    // 达人之间的间隔：默认 5–10 秒；BD 改过的值存在 config 里，下次打开沿用（从来没设置过的才用默认值）
    const INVITE_GAP_DEFAULT = { min: 5, max: 10 };
    const gapVal = (v, def) => { const n = Math.floor(Number(v)); return v === '' || !Number.isFinite(n) ? def : Math.max(1, n); };
    const readGap = () => {
      const min = gapVal(q('.inviteMin').value, INVITE_GAP_DEFAULT.min);
      const max = Math.max(min, gapVal(q('.inviteMax').value, INVITE_GAP_DEFAULT.max));
      return { min, max };
    };
    q('.inviteMin').value = Number(config.inviteMin) >= 1 ? config.inviteMin : INVITE_GAP_DEFAULT.min;
    q('.inviteMax').value = Number(config.inviteMax) >= 1 ? Math.max(config.inviteMax, q('.inviteMin').value) : INVITE_GAP_DEFAULT.max;
    for (const sel of ['.inviteMin', '.inviteMax']) {
      q(sel).addEventListener('change', () => {
        const g = readGap(); // 最小 1；最长不能小于最短
        q('.inviteMin').value = g.min; q('.inviteMax').value = g.max;
        config.inviteMin = g.min; config.inviteMax = g.max;
        saveConfig();
      });
    }
    const dry = () => q('.inviteDry').checked;
    const num = (sel, def) => Math.max(1, Math.floor(Number(q(sel).value)) || def);
    const showMode = () => {
      q('.inviteMode').textContent = dry() ? '当前：试运行，不会发送' : '当前：正式发送，会真实发消息给达人';
      q('.inviteMode').style.color = dry() ? '#22a55e' : '#b42318';
      q('.inviteConfirm').textContent = dry() ? '确认试运行（不发送）' : '开始正式发送';
    };
    showMode(); // 每次刷新页面，复选框都是重新建的、默认勾选：试运行自动恢复开启
    let mon = null; // 本次运行的监控信息：{ taskId, startedAt, task, total, phase, current }
    const render = () => {
      q('.inviteResults').textContent = results.map(r => `[${r.kind}] ${r.name} · ${r.reason}`).join('\n');
      const counts=globalThis.BDC_INVITE_POLICY.stats(results,mon?.real);
      q('.inviteStats').textContent=`已发送 ${counts.sentCount}、已回复跳过 ${counts.repliedSkipped}、已被屏蔽跳过 ${counts.blockedSkipped}、本周上限跳过 ${counts.limitSkipped}、发了一半 ${counts.partialCount}、失败 ${counts.failedCount}`+(!mon?.real?`、试运行通过 ${results.filter(r=>r.kind==='成功').length}`:'');
      if (mon) { q('.inviteSum').textContent=' · '+mon.phase+' '+results.length+'/'+mon.total; monitor(monInvite); }
    };
    // ---- 发送内容 / 海报 / 商品 ID（0.9.6）----
    const POSTER_KEY = 'bdInvitePoster';
    let posters = [], poster = null, posterVer = 0;let cachedImageStore=null;
    const readImageStore=()=>cachedImageStore||(cachedImageStore=getLocal('bdInviteImages').then(value=>value||{}));
    const showPoster = () => {
      const gallery=q('.posterGallery');gallery.replaceChildren();
      posters.forEach((p,i)=>{const row=document.createElement('div');const img=document.createElement('img');img.src=p.thumb||p.dataUrl;img.alt='海报'+(i+1);img.style.cssText='width:70px;height:70px;object-fit:contain';const label=document.createElement('span');label.textContent='海报'+(i+1)+' '+p.name;row.append(img,label);gallery.append(row);});
      renderSteps();
    };
    const updatePosters = value => {
      posters=Array.isArray(value)?value.filter(p=>p&&typeof p.dataUrl==='string'):[];
      poster=posters[0]||null;posterVer++;
      console.log('[BD海报] 页面读取',posters.length,'张',posters.map(p=>({name:p.name,size:p.size??Math.floor((p.dataUrl.split(',')[1]?.length||0)*.75)})));
      showPoster();invalidate();
    };
    getLocal('bdInvitePosters').then(async value=>{if(!Array.isArray(value)){const old=await getLocal(POSTER_KEY);value=old?.dataUrl?[old]:[];}updatePosters(value);});
    chrome.storage.onChanged.addListener((changes,area)=>{
      if(area!=='local')return;
      if(changes.bdInviteImages)cachedImageStore=null;
      if(changes.config?.newValue?.messages&&!runState.inviteRunning&&JSON.stringify(config.messages)!==JSON.stringify(changes.config.newValue.messages)){config.messages=structuredClone(changes.config.newValue.messages);renderSteps();invalidate();}
      if(changes.bdInvitePosters)updatePosters(changes.bdInvitePosters.newValue);
    });
    const Model=globalThis.BDC_MESSAGES;
    function convertOldSteps(cfg=config){return Model.convertOldSteps(cfg,posters);}
    if(!Array.isArray(config.messages)){
      config.inviteLegacyBackup={steps:structuredClone(config.inviteSteps||[]),templates:structuredClone(config.inviteTemplates||config.templates||[...box.querySelectorAll('.inviteTemplate')].map(e=>e.value)),at:new Date().toISOString()};
      config.messages=convertOldSteps();saveConfig();
    }
    let stepMenu=null,stepMenuButton=null;
    function closeStepMenu(){stepMenu?.remove();stepMenu=null;stepMenuButton=null;}
    const outsideStepMenu=event=>{if(stepMenu&&!event.composedPath().includes(stepMenu)&&!event.composedPath().includes(stepMenuButton))closeStepMenu();};
    root.addEventListener('pointerdown',outsideStepMenu);document.addEventListener('pointerdown',outsideStepMenu);
    root.addEventListener('keydown',event=>{if(event.key==='Escape')closeStepMenu();});
    function persistSteps(redraw=true){saveConfig();invalidate();if(redraw)renderSteps();}
    function renderSteps(){
      closeStepMenu();const list=q('.sendStepList');list.replaceChildren();
      q('.addSendStep').disabled=config.messages.length>=5||runState.inviteRunning;
      for(const [i,message]of config.messages.entries()){
        const card=document.createElement('div');card.className='messageCard';card.style.cssText='border:1px solid #ddd;padding:8px;margin:8px 0;border-radius:8px;min-width:0';
        const head=document.createElement('div');head.style.cssText='display:flex;align-items:center;gap:6px';
        const number=document.createElement('b');number.textContent=String(i+1);
        const type=document.createElement('select');for(const [v,t]of [['text','文字'],['image','图片'],['product','商品卡']])type.add(new Option(t,v));type.value=message.type;type.onchange=()=>{config.messages[i]=Model.fresh(type.value);persistSteps();};
        const more=document.createElement('button');more.textContent='⋯';more.title='编辑';more.type='button';more.style.marginLeft='auto';
        more.onclick=()=>{
          if(stepMenuButton===more){closeStepMenu();return;}closeStepMenu();stepMenuButton=more;
          const menu=document.createElement('div');menu.className='stepMenu';stepMenu=menu;
          for(const [label,action]of [['上移','up'],['下移','down'],['重置','reset'],['删除','delete']]){
            const button=document.createElement('button');button.textContent=label;button.type='button';button.disabled=action==='up'&&i===0||action==='down'&&i===config.messages.length-1;
            button.onclick=()=>{if(button.disabled)return;if(action==='delete')config.messages.splice(i,1);else if(action==='reset')config.messages[i]=Model.fresh(message.type);else{const j=i+(action==='up'?-1:1);[config.messages[i],config.messages[j]]=[config.messages[j],config.messages[i]];}persistSteps();};menu.append(button);
          }box.append(menu);const rect=more.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(window.innerWidth-104,rect.right-96))+'px';menu.style.top=Math.max(4,Math.min(window.innerHeight-150,rect.bottom+3))+'px';
        };
        head.append(number,type,more);card.append(head);
        if(message.type==='text'){
          if(!message.texts?.length)message.texts=[''];
          message.texts.forEach((text,v)=>{
            const row=document.createElement('div'),input=document.createElement('textarea');input.rows=3;input.value=text;input.placeholder='文字版本 '+(v+1);input.style.cssText='width:100%;box-sizing:border-box';input.oninput=()=>{message.texts[v]=input.value;persistSteps(false);};row.append(input);
            const variable=document.createElement('button');variable.type='button';variable.textContent='达人名称变量';variable.onclick=()=>{const a=input.selectionStart??input.value.length,b=input.selectionEnd??a;input.value=input.value.slice(0,a)+'{达人名}'+input.value.slice(b);message.texts[v]=input.value;persistSteps(false);input.focus();input.setSelectionRange?.(a+5,a+5);};
            const templates=document.createElement('select');templates.add(new Option('话术模板',''));
            const entries=(globalThis.BDC_REPLY?.SHOPS?.[replyShop()]?.ENTRIES||[]).filter(e=>!BDC_SCENE_ROUTING.obsolete({...e,zh:e.zh||e.cn||e.meaning}));
            entries.forEach((entry,index)=>templates.add(new Option((index+1)+' · '+String(entry.cn||entry.meaning||entry.text||entry.th||'').slice(0,35),String(index))));
            templates.onchange=()=>{if(templates.value==='')return;const entry=entries[Number(templates.value)];input.value=entry.text||entry.th||'';message.texts[v]=input.value;templates.value='';persistSteps(false);};
            const ai=document.createElement('button');ai.textContent='AI话术';ai.disabled=config.aiEnabled===false;const choices=document.createElement('div');ai.disabled=true;ai.title='请在推荐回复模块手动点AI推荐，再复制到模板';row.append(choices);
            const minus=document.createElement('button');minus.type='button';minus.textContent='－';minus.disabled=message.texts.length===1;minus.onclick=()=>{message.texts.splice(v,1);persistSteps();};row.append(variable,templates,ai,minus);card.append(row);
          });
          const add=document.createElement('button');add.textContent='➕ 添加版本';add.type='button';add.onclick=()=>{message.texts.push('');persistSteps();};card.append(add);
        }else if(message.type==='image'){
          const select=document.createElement('select');select.add(new Option('请选择这条消息的图片',''));
          posters.forEach((poster,index)=>select.add(new Option(poster.name||'图片'+(index+1),poster.key||'legacy:'+index)));select.value=message.imageKey||'';select.onchange=()=>{message.imageKey=select.value;persistSteps();};
          const image=Model.image(message,posters);if(image){const preview=document.createElement('img');preview.src=image.thumb||image.dataUrl;preview.style.cssText='display:block;max-width:100%;height:100px;object-fit:contain';card.append(preview);}
          const tip=document.createElement('div');tip.textContent='去插件弹窗上传（点浏览器右上角插件图标），然后在本条消息选择图片';card.append(select,tip);
        }else{
          const input=document.createElement('input');input.placeholder='商品 ID';input.value=message.productId||'';input.inputMode='numeric';input.style.cssText='width:100%;box-sizing:border-box;font:12px monospace;min-width:0';input.oninput=()=>{input.value=input.value.replace(/[^0-9]/g,'');message.productId=input.value;persistSteps(false);};card.append(input);
        }
        list.append(card);
      }
      q('.stepWarning').textContent=config.messages.length>5?'旧配置超过5条，已完整保留，请调整后再运行':'';
    }
    q('.addSendStep').onclick=()=>{if(config.messages.length>=5)return;config.messages.push(Model.fresh('text'));persistSteps();};
    renderSteps();
    // 商品 ID：可以都不填；只接受 15–20 位纯数字，3 个不能重复；填错在输入框旁边显示红字
    function readProducts() {
      const inputs = [...box.querySelectorAll('.inviteProduct')];
      const ids = [], seen = new Set();
      let bad = false;
      inputs.forEach((el, i) => {
        const v = el.value.replace(/\s+/g, '');
        let err = '';
        if (v && !/^\d{15,20}$/.test(v)) err = '要 15–20 位纯数字';
        else if (v && seen.has(v)) err = '和上面的商品重复';
        el.nextElementSibling.textContent = err;
        if (err) bad = true; else if (v) { seen.add(v); ids.push({ label: '商品 ' + 'ABC'[i], id: v }); }
      });
      return { ids, bad };
    }
    box.querySelectorAll('.inviteProduct').forEach((el) => el.addEventListener('input', readProducts));
    const snapshot = () => JSON.stringify([q('.inviteNames').value, [...box.querySelectorAll('.inviteTemplate')].map(el => el.value), q('.inviteCampaign').value,
      dry(), q('.inviteSkipReplied').checked,q('.inviteBatchLimit').value, q('.inviteDailyLimit').value, config.messages, posterVer]);
    function inputReason() {
      if (!parseBatch(q('.inviteNames').value).length) return '邀请名单为空';
      if (!q('.inviteCampaign').value.trim()) return '活动标识为空';
      const messageError=Model.validate(config.messages,posters);if(messageError)return messageError;
      return '';
    }
    function disabledReason() {
      if (contextInvalid) return '插件已更新，请刷新页面（F5）';
      if (taskAcquiring) return '正在获取跨标签页任务锁';
      if (runState.inviteRunning) return '当前标签页正在批量邀请';
      if (runState.batchRunning) return '当前标签页正在批量采集';
      if (runState.singleRunning) return '当前标签页正在单人采集';
      if (taskDraining) return '上一任务正在退出，等待当前操作返回后可重新生成预览';
      if (leaseError) return leaseError;
      if (leaseView.owner && (!leaseView.heldBySelf || !leaseToken)) {
        const at = new Date(leaseView.owner.createdAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false});
        return shopConflictReason(leaseView.owner)+'（锁创建于 '+at+'；30 秒无心跳自动过期）';
      }
      const reason = inputReason(); if (reason) return reason;
      if (!plan || q('.inviteConfirm').dataset.ready !== 'true') return previewError || '请先生成预览（修改输入或执行任务后需重新生成）';
      if (plan.snapshot !== snapshot()) return '输入或发送步骤已改变，请重新生成预览';
      return '';
    }
    const logButton = action => { const reason=disabledReason(); console.log('[BD批量] 按钮状态：'+(reason?'不可点':'可点')+' | '+action+' | '+(reason||'预览及校验通过')); };
    inviteButtonRefresh = () => {
      const reason=disabledReason();q('.inviteConfirm').disabled=!!reason;q('.inviteConfirm').title=reason;
      q('.inviteDisabledReason').textContent=reason;
    };
    const invalidate = () => { if (!runState.inviteRunning) { plan = null; previewError = ''; q('.inviteConfirm').dataset.ready = 'false'; refreshTaskButtons(); } };
    box.addEventListener('input', invalidate);
    // 本次名单里还没在这个活动发过的人数
    async function pendingCount() {
      const names = parseBatch(q('.inviteNames').value).map(row => row.name);
      const camp = (await inviteSentAll())[q('.inviteCampaign').value.trim()] || {};
      return names.length;
    }
    q('.inviteDry').addEventListener('change', async () => {
      if (!dry()) {
        const n = await pendingCount();
        if (!confirm(`将真实发送给 ${n} 个达人，确认？`)) q('.inviteDry').checked = true;
      }
      showMode(); invalidate(); refreshTaskButtons();
    });
    q('.invitePreview').onclick = async () => {
      await refreshLeaseState();
      try {
      if (runState.inviteRunning) return;
      plan = null; previewError = ''; q('.inviteConfirm').dataset.ready = 'false';q('.inviteStatus').textContent='';
      const validation = inputReason();if(validation){q('.inviteStatus').textContent=validation;return;}
      const imageStore=(await getLocal('bdInviteImages'))||{};for(const m of config.messages.filter(m=>m.type==='image')){const image=Model.image(m,posters);const key=image?.key||m.imageKey;if(image?.dataUrl&&!imageStore[key])imageStore[key]=structuredClone(image);}await setLocal('bdInviteImages',imageStore);
      const names = parseBatch(q('.inviteNames').value).map(row => row.name);
      const templates = [...box.querySelectorAll('.inviteTemplate')].map((el, i) => ({ text: el.value, version: i+1 })).filter(t => t.text.trim());
      const campaign = q('.inviteCampaign').value.trim();
      const needText=config.messages.some(s=>s.type==='text');
      const seq=config.messages.map((m,i)=>(m.type==='text'?'文字':m.type==='image'?'图片':'商品卡')+(i+1));
      const prod={ids:config.messages.filter(m=>m.type==='product').map(m=>({id:m.productId,label:'商品'+m.productId}))};
      const all = await inviteSentAll();
      const camp = all[campaign] || {};
      const items = names.map(name => {
        const resolved=Model.resolve(config.messages,name,posters);
        return {name,version:resolved.find(s=>s.type==='text')?.version||0,text:resolved.find(s=>s.type==='text')?.text||'',steps:resolved,done:false};
      });
      const todo = items.filter(i => !i.done).length;
      const batchLimit = num('.inviteBatchLimit', 10), dailyLeft = num('.inviteDailyLimit', 30) - await inviteDailyCount();
      if (todo > batchLimit) { q('.inviteStatus').textContent = `要处理 ${todo} 人，超过单批上限 ${batchLimit} 人，请减少名单`; return; }
      if (!dry() && todo > dailyLeft) { q('.inviteStatus').textContent = `今天还能发 ${Math.max(0, dailyLeft)} 人（每日上限 ${num('.inviteDailyLimit', 30)}），名单里要发 ${todo} 人，请减少名单`; return; }
      const multi = true; // 有海报或商品：走分步发送；只发文字还是原来的流程
      plan = { snapshot: snapshot(), campaign, dry: dry(),skipReplied:q('.inviteSkipReplied').checked, todo, items, templates: config.messages.filter(m=>m.type==='text').flatMap(m=>m.texts).filter(Boolean),
        multi, seq, needText, products: prod.ids, poster: null };
      const head = `共 ${names.length} 人，${dry() ? '试运行（不发送）' : `正式发送 ${todo} 人`}` +
        (todo < names.length ? `，${names.length - todo} 人上次发送未确认，将跳过` : '') + (q('.inviteSkipReplied').checked?'\n将在发送前检查是否已回复':'\n不跳过已回复的达人') +
        `\n每个达人 ${seq.length} 条：${seq.join(' → ')}`;
      q('.invitePreviewText').textContent = head + '\n\n' +
        items.map(item => `${item.name}${needText ? ' · 模板' + item.version : ''}${item.done ? '（上次发送未确认，跳过）' : ''}${'\n'+item.steps.map(step=>step.label+(step.type==='text'?'：'+step.text:'')).join('\n')}`).join('\n\n');
      q('.invitePreviewText').style.background = '';
      q('.inviteStatus').textContent = '';
      q('.inviteConfirm').dataset.ready = 'true';
      refreshTaskButtons();
      } catch (error) { q('.inviteStatus').textContent='生成预览失败：'+error.message; }
      finally { if(!plan)previewError=q('.inviteStatus').textContent;refreshTaskButtons();logButton('生成预览'); }
    };
    async function forceStopBatch(){await watchSend('BD_WATCH_END',{finalStatus:'已强制停止',endedAt:Date.now()});stopLocalTasks('已强制停止，正在复位');abortMain('任务已强制停止');await taskLease('BD_TASK_RELEASE','批量任务',true);for(let i=0;i<5;i++){try{const result=await mainRequest('BD_INVITE_RESET','',20000);if(result.blocked)throw new Error('仍有弹窗，请手动关闭');q('.inviteStatus').textContent='已强制停止并复位';return getBatchState();}catch(e){if(i===4)throw e;await sleep(200);}}}
    q('.inviteForce').onclick=()=>forceStopBatch().catch(e=>{q('.inviteStatus').textContent=e.message;});
    async function stopBatch(){await watchSend('BD_WATCH_END',{finalStatus:'已停止',endedAt:Date.now()});stopLocalTasks('已停止；已经提交的当前操作不会撤回');await taskLease('BD_TASK_RELEASE','批量任务',true);await refreshLeaseState();}
    q('.inviteStop').onclick=()=>stopBatch();
    q('.resetBatchState').onclick = async () => {
      if (!confirm('确认停止当前店铺各标签页的批量任务并清除本店任务锁？其他店铺不受影响。已提交的消息无法撤回，名单、进度和发送记录不会删除。')) return;
      stopLocalTasks('正在重置批量状态…');
      try {
        const result = await chrome.runtime.sendMessage({type:'BD_TASK_RESET',shop:taskShop()});
        if(!result?.ok)throw new Error(result?.reason||'重置失败');
        leaseToken=null;leaseShop=null;leaseError='';q('.inviteStatus').textContent='本店批量状态已重置';
      } catch(error) { leaseError='重置失败：'+error.message; }
      await refreshLeaseState();logButton('重置批量状态');
    };
    void refreshLeaseState();refreshTaskButtons();

    // 正式发送一个达人：只点一次发送，8 秒内确认；没确认到记为失败，绝不重发
    async function sendOne(item, campaign, keepRecord = false, checkStep = () => {}) {
      const want = inviteNormalize(item.text);
      const before = inviteLastMessage(want);
      const at = new Date().toISOString();
      if (!keepRecord) await inviteSentWrite(campaign, item.name, { name: item.name, campaign, at, text: item.text, status: 'sending' }); // 先记下，万一中途刷新也不会重发
      let res = null, clicked = false;
      // 日志：[BD邀请] 达人名 | 按钮初始状态 | 重新同步次数 | 最终发送方式 | 是否发出
      const log = (r, sentText) => console.log('[BD邀请]', item.name, '| 按钮初始状态:', (r && r.initial) || '未读到',
        '| 重新同步次数:', r ? r.resyncs || 0 : '-', '| 最终发送方式:', (r && r.method) || '未发送', '| 是否发出:', sentText);
      try {
        checkStep();inviteAttemptedCurrent=true;res = await mainRequest('BD_INVITE_SEND', item.name, 30000, { text: item.text });
        clicked = true;
      } catch (error) {
        res = error.data || null;
        clicked = !res || !!res.clicked; // 主环境没回话：不知道点没点，按点过处理
        // 没点过发送，或三种方式都试过、主环境确认没发出并已清空输入框：撤掉记录，以后还能再发
        if (!clicked || error.message === '发送按钮无效') {
          if (!keepRecord) await inviteSentWrite(campaign, item.name, null);
          log(res, '否（' + error.message + '）');
          return { kind: '失败', reason: error.message };
        }
      }
      let appeared = false, cleared = false;
      const deadline = Date.now() + INVITE_CONFIRM_MS;
      while (Date.now() < deadline && !runState.inviteStop) {
        const now = inviteLastMessage(want);
        const last = now.last;
        // 我方消息：识别为「我」且包含本次内容；或者内容完全一致、且没被识别成达人
        const mine = !!last && ((last.sender === 'bd' && inviteNormalize(last.text).includes(want)) ||
          (last.sender !== 'creator' && inviteNormalize(last.text) === want));
        appeared = mine &&
          (now.count > before.count || !before.last || inviteNormalize(before.last.text) !== inviteNormalize(last.text));
        cleared = !inviteNormalize(inviteEditorText());
        if (appeared && cleared) break;
        await sleep(300);
      }
      const ok = appeared && cleared;
      if (!keepRecord) await inviteSentWrite(campaign, item.name, { name: item.name, campaign, at, text: item.text, status: ok ? 'sent' : 'unconfirmed' });
      log(res, ok ? '是' : `未确认（新消息已出现? ${appeared ? '是' : '否'}，输入框已清空? ${cleared ? '是' : '否'}）`);
      return ok ? { kind: '成功', reason: '已发送' } : { kind: '失败', reason: '发送未确认' };
    }

    // ---- 分步发送一个达人（有海报或商品时）：海报 → 文字 → 商品 A/B/C ----
    // 每一步都确认聊天记录里真的出现了新消息，才进入下一步；两步之间随机等 3–8 秒；「停止」在两步之间生效
    const STEP_GAP = { min: 3, max: 8 };
    async function stepGap() {
      const until = Date.now() + (STEP_GAP.min + Math.random() * (STEP_GAP.max - STEP_GAP.min)) * 1000;
      while (Date.now() < until && !runState.inviteStop && contextAlive()) await sleep(300);
      return !runState.inviteStop && contextAlive();
    }
    // 等聊天记录最后出现一条新的我方消息：check(last) 判断是不是要等的那条
    async function waitNewMine(before, ms, check) {
      const deadline = Date.now() + ms;
      while (Date.now() < deadline && !runState.inviteStop) {
        const now = inviteLastMessage();
        if (now.count > before.count && now.last && now.last.sender !== 'creator' && check(now.last)) return true;
        await sleep(400);
      }
      return false;
    }
    let watchRunId='',watchContext=null,watchAbortReply=null,watchFailure='',recoveryStart=null;
    const watchSend=(type,extra={})=>chrome.runtime.sendMessage({type,runId:watchRunId,...extra}).catch(e=>console.log('[BD图片] 看门狗通信失败',e.message));
    function beat(stage){if(!watchRunId||!watchContext)return;const message={...watchContext,stage,time:Date.now()};console.log('[BD图片] 阶段心跳',message);void watchSend('BD_WATCH_HEART',message);}
    if(globalThis.BDC_IMAGE)BDC_IMAGE.onPhase=stage=>{if(watchContext?.kind==='poster')beat(stage);};
    window.addEventListener('message',event=>{const m=event.data;if(event.source===window&&event.origin===location.origin&&m?.type==='BD_IMAGE_STAGE'&&pendingMain.has(m.requestId)&&watchContext?.kind==='poster')beat(m.stage);});
    chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
      if(sender.id!==chrome.runtime.id)return;
      if(msg?.type==='BD_WATCH_CANCELLED'){void forceStopBatch().then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;}
      if(msg?.type!=='BD_WATCH_ABORT'||msg.runId!==watchRunId)return;
      watchFailure=msg.reason;watchAbortReply=reply;
      if(activeInviteStep){activeInviteStep.cancelled=true;activeInviteStep.forceReject?.(new Error(watchFailure));}
      abortMain(watchFailure);return true;
    });
    async function runSteps(item, real, campaign) {
      const steps = [];
      const delivered=[];
      const remember=(step,title='')=>{if(real)delivered.push({type:step.type,text:step.type==='text'?step.text:'',id:step.id||'',title,posterName:step.posterData?.name||'',at:new Date().toISOString(),ok:true});};
      const line = () => steps.map(x => x.label + (x.ok ? '✓' : '✗' + (x.reason ? `(${x.reason})` : ''))).join(' ');
      const at = new Date().toISOString();
      let recorded = false, sentAny = false, stopped = false, usedProducts = false;
      // 正式发送：第一次真正点发送之前就记下（中途刷新也不会重发）
      const summary = item.steps.map(step=>step.label+(step.type==='text'?'：'+step.text:'')).join(' → ');
      const record = async (status) => { if (!real) return; recorded = true; await inviteSentWrite(campaign, item.name, { name: item.name, campaign, at, text: summary, status }); };
      const unrecord = async () => { if (real && recorded && !sentAny) { recorded = false; await inviteSentWrite(campaign, item.name, null); } };
      const finish = async (kind, reason) => {
        if(kind==='失败'||kind==='发了一半'){
          const notice=await inviteNoticeReason(item.name);
          if(notice){const sent=steps.filter(x=>x.ok).map(x=>x.label),unsent=item.steps.filter((_,i)=>!steps[i]?.ok).map(x=>x.label);
            kind=real&&sentAny?'发了一半':'跳过';reason=sentAny?`${notice}；已发送：${sent.join('、')||'无'}；未发送：${unsent.join('、')||'无'}`:notice;}
        }
        if (real && recorded) await inviteSentWrite(campaign, item.name, { name: item.name, campaign, at, text: summary, status: kind === '成功' ? 'sent' : sentAny ? 'partial' : 'unconfirmed' });
        console.log('[BD邀请]', item.name, '| 分步结果:', line() || '-', '| 结论:', kind, reason);
        return { kind, reason,deliveredSteps:delivered,stepResults:item.steps.map((step,i)=>({label:step.label,sent:!!steps[i]?.ok,reason:steps[i]?.reason||(!steps[i]?'未发送':'')})) };
      };
      const stopForNotice = async () => {
        const reason=await inviteNoticeReason(item.name);if(!reason)return null;
        const sent=steps.filter(x=>x.ok).map(x=>x.label),unsent=item.steps.slice(steps.length).map(x=>x.label);
        if(!sent.length){await unrecord();return finish('跳过',reason);}
        return finish(real?'发了一半':'跳过',`${reason}；${real?'已发送':'已试运行'}：${sent.join('、')||'无'}；未发送：${unsent.join('、')||'无'}`);
      };
      try {
        for (let i = 0; i < item.steps.length; i++) {
          if (runState.inviteStop) { stopped = true; break; }
          const step = item.steps[i];
          watchContext={name:item.name,number:i+1,kind:step.type};beat('开始');
          const label = step.label;
          if (i > 0 && !(await stepGap())) { stopped = true; break; }
          const noticeOutcome=await stopForNotice();if(noticeOutcome)return noticeOutcome;
          q('.inviteStatus').textContent = `${real ? '正式发送' : '试运行'}：${item.name} · ${label}（第 ${i + 1}/${item.steps.length} 步）`;
          const deadline=Date.now()+({text:30000,poster:45000,product:60000}[step.type]||30000);
          const stepEpoch=taskEpoch,stepToken={deadline,cancelled:false};activeInviteStep=stepToken;let stepTimer;
          const guardStep=()=>{if(stepToken.cancelled||taskEpoch!==stepEpoch||runState.inviteStop)throw new Error('步骤已取消');};
          const stepRequest=(...args)=>{guardStep();if(real&&['BD_SEND_IMAGE','BD_SEND_PRODUCT'].includes(args[0]))inviteAttemptedCurrent=true;return mainRequest(...args);};
          const execute=async()=>{
          if (step.type === 'poster') {
            beat('读图');console.log('[BD图片]',performance.now(),'| 读图开始',item.name,'| 图片步骤入口',i+1,'| key=',step.imageKey);
            const imageStore=await readImageStore(),image=imageStore[step.imageKey];
            if(!image?.dataUrl){const reason='图片消息 '+(i+1)+'：读不到图片（key='+step.imageKey+'）';console.log('[BD图片]',reason);steps.push({label,ok:false,reason});return;}
            console.log('[BD图片]',performance.now(),'| 读图结束',item.name,'| 读到图片',image.size||image.dataUrl.length,'字节');
            beat('压缩 / 转 Blob');
            const file=await BDC_IMAGE.prepare(image.dataUrl,image.name,image.type);guardStep();
            const transfer=new DataTransfer();transfer.items.add(file);const fileNode=document.createElement('input');fileNode.type='file';fileNode.hidden=true;fileNode.dataset.bdFileKey=step.imageKey;fileNode.files=transfer.files;document.documentElement.append(fileNode);stepToken.fileNode=fileNode;beat('转 Blob 完成');
            const before = inviteLastMessage();
            if (real) await record('sending');
            let res;
            try {
              beat('粘贴（进入图片发送函数）');res = await stepRequest('BD_SEND_IMAGE', item.name, 45000, {imageKey:step.imageKey,dry:!real});
            } catch (error) {
              if(error.data?.cleanupFailed){runState.inviteStop=true;q('.inviteStatus').textContent='图片弹窗无法关闭，请手动关闭后继续';}
              const clicked = !error.data || !!error.data.clicked;
              if (!clicked || error.data?.via === '') await unrecord();
              if (error.message === '输入框有草稿') { await unrecord(); return { kind: '跳过', reason: '输入框有草稿' }; }
              steps.push({ label, ok: false, reason: error.message });
              return finish('失败', line());
            }
            if (real && !(await waitNewMine(before, 15000, (m) => (m.images || []).length > 0 || /^\[(图片|视频)\]$/.test(m.text)))) {
              steps.push({ label, ok: false, reason: '海报未发出' });
              return finish('失败', line()); // 海报没发出：后面的步骤都不再执行
            }
            if (real) {sentAny = true;remember({...step,posterData:{name:image.name}});}
            console.log('[BD邀请]', item.name, '| 海报:', real ? '已发出' : '试运行：预览已删除', '| 方式:', res.via, res.method || '');
            steps.push({ label, ok: true });
          } else if (step.type === 'text') {
            if (real) {
              if (!recorded) await record('sending');
              const r = await sendOne({...item,text:step.text,version:step.version}, campaign, true,guardStep);
              const ok = r.kind === '成功';
              if (ok) {sentAny = true;remember(step);}
              steps.push({ label, ok, reason: ok ? '' : r.reason });
              if (!ok) return finish(sentAny ? '发了一半' : '失败', line()); // 第一步就没发出：不再继续
            } else {
              try { await stepRequest('BD_INVITE_DRY', item.name, 10000, { text: step.text }); steps.push({ label, ok: true }); }
              catch (error) { steps.push({ label, ok: false, reason: error.message }); return finish('失败', line()); }
            }
          } else {
            const p = { id: step.id };
            usedProducts = true;
            const before = inviteLastMessage();
            if (real && !recorded) await record('sending');
            let res;
            try { res = await stepRequest('BD_SEND_PRODUCT', item.name, 60000, { id: p.id, dry: !real }); }
            catch (error) {
              steps.push({ label, ok: false, reason: error.message });
              if (i === 0 && !(error.data && error.data.clicked)) { await unrecord(); return finish('失败', line()); }
              return finish(sentAny ? '发了一半' : '失败', line());
            }
            if (real) {
              const want = inviteNormalize(res.title || '').slice(0, 15);
              const ok = await waitNewMine(before, 10000, (m) => !want || inviteNormalize(m.text).includes(want));
              console.log('[BD邀请]', item.name, '| 点击商品发送:', res.method || '-', '| 聊天里出现商品卡片?', ok ? '是' : '否（10 秒内没出现）', '| 标题:', (res.title || '').slice(0, 20));
              if (ok) {sentAny = true;remember(step,res.title||'');}
              steps.push({ label, ok, reason: ok ? '' : '商品卡片未出现' });
              if (!ok) return finish(sentAny ? '发了一半' : '失败', line());
            } else steps.push({ label, ok: true });
          }
          };
          try{
            const outcome=await Promise.race([execute(),new Promise((_,reject)=>{stepToken.forceReject=reject;stepTimer=setTimeout(()=>{stepToken.cancelled=true;abortMain('步骤总超时');reject(new Error(label+'步骤总超时'));},Math.max(1,deadline-Date.now()));})]);
            if(outcome)return outcome;
          }catch(error){
            steps.push({label,ok:false,reason:error.message});abortMain(error.message);
            await mainRequest('BD_INVITE_RESET',item.name,25000).catch(e=>console.log('[BD复位] 步骤超时复位',e.message));
            return finish(sentAny?'发了一半':'失败',line());
          }finally{stepToken.cancelled=true;stepToken.fileNode?.remove();clearTimeout(stepTimer);activeInviteStep=null;}
        }
      } finally {
        // 用过商品分页（或停在那里）一定切回个人主页：下一个达人的资料卡核对要用
        if (usedProducts) {
          await mainRequest('BD_SHOW_PROFILE', item.name, 5000).catch((e) => console.log('[BD邀请]', item.name, '| 切回个人主页失败:', e.message));
          await autoWait(() => !!readCard().name, 4000, '').catch(() => console.log('[BD邀请]', item.name, '| 切回后没读到个人主页资料卡'));
        }
      }
      const allOk = steps.length === item.steps.length && steps.every(x => x.ok);
      if (allOk) return finish('成功', real ? line() : '试运行通过（未发送）：' + line());
      const tail = stopped ? '（已停止）' : '';
      if (!steps.length) { await unrecord(); return finish('未执行', '已停止，还没开始发送'); }
      if (!real) return finish('失败', '试运行：' + line() + tail);
      return finish(sentAny ? '发了一半' : '失败', line() + tail);
    }

    async function startBatch(resume = null) {
      const confirmEpoch = taskEpoch;
      await refreshLeaseState();logButton('点击确认');
      if(confirmEpoch !== taskEpoch)return;
      if (disabledReason()) { refreshTaskButtons(); return; }
      const activePlan = plan;
      if (blockIfTranslated()) return;
      if (!activePlan.dry && !resume?.approved && !confirm(`将真实发送给 ${activePlan.todo} 个达人，确认？`)) return;
      if (!await taskLease('BD_TASK_ACQUIRE','批量邀请')) { logButton('获取锁失败');return; }
      if (activePlan !== plan || activePlan.snapshot !== snapshot()) { await taskLease('BD_TASK_RELEASE');logButton('预览已改变');return; }
      taskDraining++;
      const real = !activePlan.dry, campaign = activePlan.campaign;
      const dailyLimit = num('.inviteDailyLimit', 30);
      inviteQuotaLimit=dailyLimit;
      runState.inviteRunning = true; runState.inviteStop = false; results = structuredClone(resume?.results||[]); q('.inviteConfirm').dataset.ready = 'false'; refreshTaskButtons();
      watchRunId=crypto.randomUUID();
      const label = real ? '正式发送' : '试运行（不发送）';
      // 监控：一次运行一个 taskId。只报人数和失败原因，不报消息内容
      const taskName = activePlan.multi ? '批量发送·海报/商品' : '批量邀请';
      mon = { taskId: monId(),real, startedAt: new Date().toISOString(), task: taskName + (real ? '（正式发送）' : '（试运行）'), total: results.length+activePlan.items.length, phase: '运行中', current: '',
        shopScope:structuredClone(leaseShop),campaign, templates: activePlan.templates.slice(0, 3), posterThumb: activePlan.poster ? activePlan.poster.thumb || '' : '', productIds: activePlan.products.map(p => p.id) };
      const cur = mon;
      monInvite = () => {
        const n = (k) => results.filter(r => r.kind === k).length;
        return monBase({ taskId: cur.taskId, task: cur.task, phase: cur.phase, running: runState.inviteRunning && mon === cur, current: cur.current,
          total: cur.total, done: results.length, success: n('成功'), failed: n('失败'), skipped: n('跳过'),
          failures: results.filter(r => r.kind === '失败' || r.kind === '发了一半').map(r => ({ name: r.name, reason: (r.kind === '发了一半' ? '发了一半：' : '') + (r.reason || '') })),
          skips: results.filter(r => r.kind === '跳过').map(r => ({ name: r.name, reason: r.reason || '' })),
          inviteStats:true,...globalThis.BDC_INVITE_POLICY.stats(results,real),replyCheckEnabled:activePlan.skipReplied,
          campaign: cur.campaign, templates: cur.templates, posterThumb: cur.posterThumb, productIds: cur.productIds, steps: activePlan.seq, startedAt: cur.startedAt },cur.shopScope);
      };
      monitor(monInvite, true);
      let limitHit = false;
      try {
        for (const [personIndex,item] of activePlan.items.entries()) {
          if (runState.inviteStop || !contextAlive()) break;
          if (real) {
            const all = await inviteSentAll();
            if (await inviteDailyCount() >= dailyLimit) { limitHit = true; break; }
          }
          watchContext={name:item.name,number:0,kind:'search'};watchFailure='';
          const checkpointSaved=await watchSend('BD_WATCH_CHECKPOINT',{checkpoint:{recoveryId:personIndex===0?resume?.id:null,plan:structuredClone(activePlan),index:personIndex,results:structuredClone(results),config:getBatchConfig(),shop:cur.shopScope,approved:real||activePlan.dry}});if(!checkpointSaved?.ok)throw new Error(checkpointSaved?.reason||'后台看门狗不可用，任务已停止');
          q('.inviteStatus').textContent = `正在${label}：${item.name}`;q('.inviteSum').textContent=' · 运行中 '+results.length+'/'+cur.total;
          mon.phase = '运行中'; mon.current = item.name; monitor(monInvite);
          let acted = false;inviteAttemptedCurrent=false;
          try {
            acted = true; // 搜索、进入会话之后（成功或失败）都要等间隔，和原来一样；只有命中跳过规则时不等
            const previousText = invitationMessageText(document.querySelector(AUTO_SELECTORS.wheelContent));
            const previousName = document.querySelector(AUTO_SELECTORS.topBar)?.textContent || '';
            await mainRequest('BD_SEARCH_CONTACT', item.name, 20000);
            if (runState.inviteStop) break;
            await mainRequest('BD_CLICK_CONTACT', item.name, 90000);
            if (runState.inviteStop) break;
            let stableText = '', stableSince = Date.now();
            const sameConversation = inviteNormalize(previousName).includes(inviteNormalize(item.name));
            const refreshed = () => sameConversation || invitationMessageText(document.querySelector(AUTO_SELECTORS.wheelContent)) !== previousText;
            // 被屏蔽 / 超过 5 条的会话没有输入框、聊天内容也不会变：等待之前先查一次，等待中一出现就直接跳过，不等满 8 秒
            let skipReason = inviteBlockReason(item.name, refreshed());
            if (!skipReason) {
              try {
                await autoWait(() => {
                  if ((skipReason = inviteBlockReason(item.name, refreshed(), false))) return true;
                  const card = readCard();
                  const c = document.querySelector(AUTO_SELECTORS.wheelContent);
                  const text = invitationMessageText(c);
                  if (inviteNormalize(card.name).toLowerCase() !== inviteNormalize(item.name).toLowerCase() || !c) return false;
                  if (text !== stableText) { stableText = text; stableSince = Date.now(); }
                  return (sameConversation || text !== previousText) && Date.now() - stableSince >= 500;
                }, 8000, '聊天内容未刷新到目标达人');
              } catch (error) {
                // 等待超时：再查一次底部提示；确实没有提示才记「聊天内容未刷新到目标达人」
                if (error.message !== '聊天内容未刷新到目标达人' || !(skipReason = inviteBlockReason(item.name, refreshed()))) throw error;
              }
            }
            const replyReason=await inviteReplyCheck(item.name,activePlan.skipReplied);
            if(replyReason){acted=false;results.push({...item,kind:'跳过',reason:replyReason});continue;}
            let outcome;
            if (activePlan.multi) outcome=await runSteps(item, real, campaign);
            else if (real) {outcome=await sendOne(item,campaign);if(outcome.kind==='成功')outcome.deliveredSteps=[{type:'text',text:item.text,at:new Date().toISOString(),ok:true}];}
            else {
              await mainRequest('BD_INVITE_DRY', item.name, 10000, { text: item.text });
              outcome={kind:'成功',reason:'试运行通过（未发送）'};
            }
            if(real&&outcome.deliveredSteps?.length){try{await inviteRememberSuccess(item,outcome.deliveredSteps,cur.shopScope,campaign,cur.taskId);}catch(error){outcome.reason+='；发送历史保存失败：'+error.message;console.log('[BD邀请]',item.name,error.message);}}
            if(runState.inviteStop&&!inviteAttemptedCurrent&&!outcome.stepResults?.some(step=>step.sent)){outcome.kind='未执行';outcome.reason='已停止，还没开始发送';}
            results.push({...item,...outcome});
          } catch (error) {
            results.push({ ...item, kind:runState.inviteStop&&!inviteAttemptedCurrent?'未执行':'失败', reason:runState.inviteStop&&!inviteAttemptedCurrent?'已停止，还没开始发送':/聊天输入框不可用|聊天输入框已消失/.test(error.message) ? '未找到输入框' : error.message });
          } finally {
            try{
              const reset=await mainRequest('BD_INVITE_RESET',item.name,25000);
              console.log('[BD复位]',item.name,'| content 收到:',reset);
              if(reset.blocked){runState.inviteStop=true;q('.inviteStatus').textContent='复位后仍有弹窗，请手动关闭后继续';}
            }catch(error){console.log('[BD复位]',item.name,'| 复位失败:',error.message);}
            if(watchFailure){const result=results.findLast(r=>r.name===item.name);if(result&&!result.reason.includes(watchFailure))result.reason+='；'+watchFailure;}
            render();
            await setLocal(taskStorageKey(real ? 'bdInviteResults' : 'bdInviteDryResults',cur.shopScope), { at: new Date().toISOString(), campaign,shopScope:cur.shopScope, results });
            await watchSend('BD_WATCH_IDLE');
            if(watchAbortReply){watchAbortReply({ok:true});watchAbortReply=null;}
          }
          if (runState.inviteStop) break;
          if (!acted) continue;
          // 两个达人之间随机间隔
          const { min, max } = readGap();
          const until = Date.now() + (min + Math.random()*(max-min))*1000;
          mon.phase = '间隔等待'; mon.current = ''; monitor(monInvite);
          while (!runState.inviteStop && Date.now()<until && contextAlive()) {
            q('.inviteStatus').textContent = `${label}：等待 ${Math.ceil((until - Date.now()) / 1000)} 秒后处理下一个`;
            await sleep(300);
          }
        }
        if(runState.inviteStop){for(const item of activePlan.items)if(!results.some(r=>r.name===item.name))results.push({...item,kind:'未执行',reason:'已停止，尚未执行'});render();await setLocal(taskStorageKey(real?'bdInviteResults':'bdInviteDryResults',cur.shopScope),{at:new Date().toISOString(),campaign,shopScope:cur.shopScope,results});}
        q('.inviteStatus').textContent = limitHit ? `已达每日上限 ${dailyLimit} 人，剩下的明天再发` :
          runState.inviteStop ? `${label}已停止` : `${label}完成`;
        mon.phase = limitHit ? '已达每日上限' : runState.inviteStop ? '已停止' : '已完成';q('.inviteSum').textContent=' · '+mon.phase+' '+results.length+'/'+cur.total;
      } finally {
        mon.endedAt=new Date().toISOString();if(mon.phase==='运行中'||mon.phase==='间隔等待')mon.phase='出错停止';await watchSend('BD_WATCH_END',{finalStatus:mon.phase,endedAt:Date.now(),startedAt:Date.parse(mon.startedAt)});watchContext=null;
        runState.inviteRunning = false;
        taskDraining--;
        await taskLease('BD_TASK_RELEASE');
        if (mon.phase === '运行中' || mon.phase === '间隔等待') { mon.phase = '出错停止'; await revealPanel(); }
        mon.current = '';q('.inviteSum').textContent=' · '+mon.phase+' '+results.length+'/'+cur.total;
        monitor(monInvite, true); // 结束时立即上报一次（running=false）
        // 正式发送跑完（或停止）后，试运行自动恢复开启，下一批必须重新确认
        if (real) { q('.inviteDry').checked = true; showMode(); plan = null; }
        refreshTaskButtons();
      }
    };
    const batchFields={names:'.inviteNames',campaign:'.inviteCampaign',min:'.inviteMin',max:'.inviteMax',batchLimit:'.inviteBatchLimit',dailyLimit:'.inviteDailyLimit'};
    function getBatchConfig(){return {messages:structuredClone(config.messages),...Object.fromEntries(Object.entries(batchFields).map(([key,selector])=>[key,q(selector).value])),dry:q('.inviteDry').checked,skipReplied:q('.inviteSkipReplied').checked};}
    function getBatchState(){return structuredClone({aiEnabled:config.aiEnabled!==false,running:runState.inviteRunning,stopping:runState.inviteStop,config:getBatchConfig(),plan,results,startedAt:mon?.startedAt||null,endedAt:mon?.endedAt||null,phase:mon?.phase||'',total:mon?.total||plan?.items.length||results.length,status:q('.inviteStatus').textContent,stats:q('.inviteStats').textContent});}
    function setBatchConfig(value){
      if(runState.inviteRunning||taskDraining)throw new Error('任务运行中不能修改批量配置');
      if(value.messages!==undefined){if(!Array.isArray(value.messages)||value.messages.length>5)throw new Error('消息列表最多5条');config.messages=structuredClone(value.messages);}
      for(const [key,selector]of Object.entries(batchFields))if(value[key]!==undefined)q(selector).value=String(value[key]);
      if(value.dry!==undefined)q('.inviteDry').checked=!!value.dry;
      if(value.skipReplied!==undefined)q('.inviteSkipReplied').checked=!!value.skipReplied;
      config.inviteBatchSettings=getBatchConfig();persistSteps();showMode();return getBatchState();
    }
    box.addEventListener('input',()=>{config.inviteBatchSettings=getBatchConfig();saveConfig();});
    if(config.inviteBatchSettings){const saved=structuredClone(config.inviteBatchSettings);delete saved.messages;setBatchConfig({...saved,dry:true});}
    inviteController={finishWatch:reason=>watchSend('BD_WATCH_END',{finalStatus:/失败|出错|异常/.test(reason||'')?'出错停止':'已停止',endedAt:Date.now()}),getBatchState,getBatchConfig,setBatchConfig,prepareBatch:()=>q('.invitePreview').onclick(),startBatch,stopBatch,forceStopBatch,convertOldSteps};
    let published='',remoteStarting=false;
    const pageId=crypto.randomUUID();let consoleRevision=0;
    const consoleState=()=>({...getBatchState(),replyLibrary:replyShop(),shop:taskShop(),pageId,revision:++consoleRevision});
    async function publishInvite(){
      if(!contextAlive())return;
      const state=getBatchState();state.pageId=pageId;state.shop=taskShop();state.url=location.href;
      const text=JSON.stringify(state);if(text===published)return;published=text;state.revision=++consoleRevision;
      try{await chrome.runtime.sendMessage({type:'BD_INVITE_PUBLISH',state});}catch(_){}
    }
    const publishTimer=setInterval(()=>{void publishInvite();},1000);contextTimers.add(publishTimer);
    chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
      if(msg?.type!=='BD_INVITE_CONTROL'||sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('')))return;
      const answer=async()=>{
        if(msg.pageId&&msg.pageId!==pageId)throw new Error('执行页已断开，请刷新侧边栏');
        if(!/^\/(?:seller|affiliate)\/im(?:\/|$)/.test(location.pathname))throw new Error('请先打开 TikTok 后台聊天页');
        if(msg.action==='aiOpener')throw Error('旧批量AI开场入口已退役；请在推荐回复模块手动点击AI推荐。');
        if(msg.action==='aiTemplateSelected'){void aiEvent(msg.value,'template_selected',msg.value.local);return consoleState();}
        if(msg.action==='get')return consoleState();
        if(msg.action==='set'){setBatchConfig(msg.value);await publishInvite();return consoleState();}
        if(msg.action==='preview'){await inviteController.prepareBatch();await publishInvite();return consoleState();}
        if(msg.action==='forceStop'){await forceStopBatch();await publishInvite();return consoleState();}
        if(msg.action==='stop'){await stopBatch();await publishInvite();return consoleState();}
        if(msg.action==='start'){
          if(remoteStarting||runState.inviteRunning)throw new Error('已有任务在运行');
          remoteStarting=true;
          void startBatch().catch(error=>{q('.inviteStatus').textContent=error.message;}).finally(()=>{remoteStarting=false;void publishInvite();});
          return consoleState();
        }
        throw new Error('未知邀请指令');
      };answer().then(state=>reply({ok:true,state})).catch(error=>reply({ok:false,reason:error.message}));return true;
    });
    async function recoverInvite(){
      const peek=await watchSend('BD_WATCH_PEEK');const rec=peek?.recovery;if(!rec)return;
      await autoWait(()=>!!document.querySelector('[class*="contact-list__ContactListContainer"] input'),15000,'恢复等待聊天页超时');
      if(!BDC_TASK_SCOPE.same(rec.shop,taskShop()))throw new Error('恢复店铺不一致，未自动发送');
      const claimed=await watchSend('BD_WATCH_TAKE',{id:rec.id,shop:taskShop()});if(!claimed?.recovery)return;
      setBatchConfig(rec.config);results=rec.results||[];render();
      if(!rec.plan.items.length){await setLocal(taskStorageKey(rec.config.dry?'bdInviteDryResults':'bdInviteResults',rec.shop),{at:new Date().toISOString(),results});q('.inviteStatus').textContent='已恢复：没有剩余达人';return;}
      plan={...rec.plan,snapshot:snapshot(),todo:rec.plan.items.length};q('.inviteConfirm').dataset.ready='true';refreshTaskButtons();await startBatch(rec);
    }
    void recoverInvite().catch(e=>{q('.inviteStatus').textContent=e.message;console.log('[BD图片] 恢复失败',e.message);});
    q('.inviteConfirm').onclick=()=>startBatch();
    q('.inviteCopy').onclick = () => navigator.clipboard.writeText(results.filter(r => r.kind!=='成功'&&r.kind!=='未执行').map(r => [r.name,'','',`[${r.kind}] ${r.reason}`].join('\t')).join('\n')).catch(() => toast('复制失败'));
    q('.inviteCopyReplied').onclick=()=>navigator.clipboard.writeText(results.filter(r=>r.reason==='已回复，跳过').map(r=>r.name).join('\n')).then(()=>toast('已复制已回复名单')).catch(()=>toast('复制失败'));
  }
  function refreshTaskButtons() {
    if (!ui?.bd) return;
    const busy = runState.singleRunning || runState.batchRunning || runState.inviteRunning || taskAcquiring || taskDraining > 0;
    const shopBusy=leaseView.owner&&(!leaseView.heldBySelf||!leaseToken);
    // Invitation is now a sibling module, outside chatBox.
    for (const button of ui.bd.querySelectorAll('.autoStart, .batchStart, .batchResume, .invitePreview, .inviteConfirm')) {
      const remoteBlocked=shopBusy&&!button.classList.contains('invitePreview');
      button.disabled = contextInvalid || busy || remoteBlocked || (button.classList.contains('inviteConfirm') && button.dataset.ready !== 'true');
      button.title = busy ? '已有任务在运行' : remoteBlocked?shopConflictReason(leaseView.owner):'';
    }
    let hint = ui.chatBox.querySelector('.taskBusyHint');
    if (!hint) { hint = document.createElement('div'); hint.className = 'taskBusyHint'; ui.chatBox.prepend(hint); }
    hint.textContent = busy ? '已有任务在运行' : shopBusy?shopConflictReason(leaseView.owner):'';
    inviteButtonRefresh?.();
    renderUpdateBanner();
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
  const batchKey = (scope = leaseShop || taskShop()) => taskStorageKey('bdBatch:'+HOST,scope);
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
    root.querySelector('.collectSum').textContent = ' · '+state.phase+' '+done+'/'+state.items.length;
    root.querySelector('.batchProgress').textContent = `第 ${Math.min(done + (state.current ? 1 : 0), state.items.length)} / 共 ${state.items.length} 个 | ${state.current || ''} | 成功 ${success} | 失败 ${failures.length} | ${state.phase}`;
    const sum = root.querySelector('.collectSum'); // 收起时也能看到进度
    if (sum) sum.textContent = ` · ${state.phase} ${done}/${state.items.length}`;
    root.querySelector('.batchFailures').textContent = state.items.filter(item => item.status === 'failed' || item.warning).map(item => [item.name, item.annotationState || item.rawState || '', [item.reason, item.warning].filter(Boolean).join('；')].join(' · ')).join('\n');
    if (runState.batchRunning) monitor(batchMonitorReport); // 只在运行中上报，页面刚打开恢复的进度不上报
  }
  async function batchPersist(root) {
    batchRender(root);
    if (!await setLocal(batchKey(batchState.shopScope), batchState)) throw new Error('批量进度保存失败');
  }
  async function runBatch(root, fresh) {
    if (taskAcquiring || taskDraining || runState.inviteRunning || runState.batchRunning || runState.singleRunning || !contextAlive()) return;
    if (blockIfTranslated()) return;
    const limit = Math.max(1, Math.min(1000, Math.floor(Number(root.querySelector('.batchLimit').value) || 100)));
    if (fresh) {
      const names = parseBatch(root.querySelector('.batchNames').value);
      if (!names.length) return;
      const [defaultType, defaultState] = root.querySelector('.batchDefaultState').value.split('|');
      for (const row of names) if (!row.rawState && defaultState) { row.rawType ||= defaultType; row.rawState = defaultState; }
      batchState = { mapping: root.querySelector('.batchMapping').value, items: names.map(row => ({ ...row, status: 'pending', reason: '' })), current: '', phase: '待开始', limit,
        taskId: monId(), startedAt: new Date().toISOString() }; // 一次批量一个 taskId；暂停后「继续」沿用同一个
    } else batchState = await getLocal(batchKey());
    if (!batchState) return;
    batchState.limit = limit;
    batchState.mapping = root.querySelector('.batchMapping').value;
    await setLocal('bdBatchMapping', batchState.mapping);
    if (!await taskLease('BD_TASK_ACQUIRE','批量采集')) return;
    taskDraining++;
    runState.batchRunning = true; batchControl = '';
    batchState.shopScope=structuredClone(leaseShop);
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
      batchState.phase = '暂停：' + error.message; batchRender(root); await revealPanel();
    } finally { runState.batchRunning = false; taskDraining--; await taskLease('BD_TASK_RELEASE'); refreshTaskButtons(); monitor(batchMonitorReport, true); }
  }
  function setupBatch(root) {
    const names = root.querySelector('.batchNames');
    names.addEventListener('input', () => batchRender(root));
    root.querySelector('.batchDefaultState').addEventListener('change', () => batchRender(root));
    root.querySelector('.batchMapping').addEventListener('input', () => batchRender(root));
    const fields={names:'.batchNames',mapping:'.batchMapping',defaultState:'.batchDefaultState',limit:'.batchLimit'};
    const collectPageId=crypto.randomUUID();let revision=0,published='',collectStarting=false;
    function getCollectConfig(){return Object.fromEntries(Object.entries(fields).map(([key,selector])=>[key,root.querySelector(selector).value]));}
    function getCollectState(){return structuredClone({pageId:collectPageId,revision:++revision,running:runState.batchRunning,busy:collectStarting||runState.inviteRunning||runState.singleRunning||taskAcquiring||taskDraining>0,config:getCollectConfig(),batch:batchState,progress:root.querySelector('.batchProgress').textContent,failures:root.querySelector('.batchFailures').textContent,parsePreview:root.querySelector('.batchParsePreview').textContent,count:root.querySelector('.batchCount').textContent,shop:taskShop(),options:[...root.querySelector('.batchDefaultState').options].map(o=>({value:o.value,label:(o.parentElement?.tagName==='OPTGROUP'?o.parentElement.label+' · ':'')+o.textContent}))});}
    function saveCollectConfig(){config.collectBatchSettings=getCollectConfig();void saveConfig();batchRender(root);}
    function setCollectConfig(value){if(collectStarting||runState.batchRunning||runState.inviteRunning||taskDraining)throw new Error('已有任务在运行，不能修改采集配置');for(const [key,selector]of Object.entries(fields))if(value[key]!==undefined)root.querySelector(selector).value=String(value[key]);saveCollectConfig();return getCollectState();}
    async function startCollect(){if(collectStarting)throw new Error('已有采集任务在运行');if(!parseBatch(names.value).length)throw new Error('批量名单为空');collectStarting=true;try{return await runBatch(root,true);}finally{collectStarting=false;}}
    function pauseCollect(){batchControl='pause';if(runState.batchRunning&&batchState){batchState.phase='当前达人完成后暂停';batchRender(root);}return getCollectState();}
    async function resumeCollect(){if(collectStarting)throw new Error('已有采集任务在运行');collectStarting=true;try{return await runBatch(root,false);}finally{collectStarting=false;}}
    function stopCollect(){batchControl='stop';if(runState.batchRunning&&batchState){batchState.phase='当前达人完成后停止';batchRender(root);}return getCollectState();}
    collectController={getCollectState,setCollectConfig,startCollect,pauseCollect,resumeCollect,stopCollect};
    for(const selector of Object.values(fields))root.querySelector(selector).addEventListener('input',saveCollectConfig);
    if(config.collectBatchSettings)setCollectConfig(config.collectBatchSettings);
    root.querySelector('.batchStart').onclick=()=>startCollect();root.querySelector('.batchResume').onclick=()=>resumeCollect();root.querySelector('.batchPause').onclick=()=>pauseCollect();root.querySelector('.batchStop').onclick=()=>stopCollect();
    async function publishCollect(){if(!contextAlive())return;const state=getCollectState();const signature=JSON.stringify({...state,revision:0});if(signature===published)return;published=signature;try{await chrome.runtime.sendMessage({type:'BD_COLLECT_PUBLISH',state});}catch(_){} }
    const timer=setInterval(()=>{void publishCollect();},1000);contextTimers.add(timer);
    chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
      if(msg?.type!=='BD_COLLECT_CONTROL'||sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('')))return;
      const action=async()=>{
        if(msg.pageId&&msg.pageId!==collectPageId)throw new Error('执行页已断开');
        if(!/^\/(?:seller|affiliate)\/im(?:\/|$)/.test(location.pathname))throw new Error('请先打开聊天页');
        if(msg.action==='get')return getCollectState();
        if(msg.action==='set')return setCollectConfig(msg.value);
        if(msg.action==='pause')return pauseCollect();if(msg.action==='stop')return stopCollect();
        if(msg.action==='start'||msg.action==='resume'){if(collectStarting||runState.batchRunning||runState.inviteRunning||taskDraining||taskAcquiring)throw new Error('已有任务在运行');void (msg.action==='start'?startCollect():resumeCollect()).catch(e=>{root.querySelector('.batchProgress').textContent=e.message;void revealPanel();});return getCollectState();}
        if(msg.action==='export'){const result=await chrome.runtime.sendMessage({type:'BD_OPEN_EXPORT'});if(!result?.ok)throw new Error(result?.reason||'导出失败');return getCollectState();}throw new Error('未知采集指令');
      };action().then(state=>reply({ok:true,state})).catch(e=>reply({ok:false,reason:e.message}));return true;
    });
    root.querySelector('.batchCopy').onclick = async () => {
      const text = (batchState?.items || []).filter(item => item.status === 'failed').map(item => [item.name, item.annotationType || item.rawType || '', item.annotationState || item.rawState || '', item.reason || ''].join('\t')).join('\n');
      try { await navigator.clipboard.writeText(text); toast('已复制失败名单（含类型、状态和原因）'); }
      catch { toast('复制失败，请手动选择失败列表'); }
    };
    const restoreBatch = state => {
      if (runState.batchRunning || !state) return;
      batchState = state; batchState.phase = '已恢复进度，点击继续';
      names.value = state.items.map(item => [item.name, item.rawType || '', item.rawState || ''].join('\t')).join('\n');
      root.querySelector('.batchMapping').value = state.mapping || root.querySelector('.batchMapping').value;
      root.querySelector('.batchLimit').value = state.limit || 100;
      batchRender(root);
    };
    const restoreScope=taskShop();
    if(restoreScope)getLocal(batchKey(restoreScope)).then(state=>{
      if(!globalThis.BDC_TASK_SCOPE.same(restoreScope,taskShop()))return;
      restoreBatch(state);
      if(!state)getLocal('bdBatch:'+HOST).then(legacy=>{
        if(!legacy?.items?.length)return;
        const importButton=document.createElement('button');importButton.type='button';importButton.textContent='恢复旧版采集断点到本店（共 '+legacy.items.length+' 人）';
        importButton.onclick=async()=>{
          const current=taskShop();
          if(!current||!confirm('旧版断点没有店铺标记，共 '+legacy.items.length+' 人，前几位：'+legacy.items.slice(0,3).map(i=>i.name).join('、')+'。确认属于当前店铺 '+(current.shopName||current.shopId)+'，并复制到本店？不会删除旧数据。'))return;
          const copied={...structuredClone(legacy),shopScope:current};await setLocal(batchKey(current),copied);restoreBatch(copied);importButton.remove();
        };
        root.querySelector('.batchNames').after(importButton);
      });
    });
    getLocal('bdBatchMapping').then(value => { if (value && !runState.batchRunning&&!batchState&&!config.collectBatchSettings?.mapping) root.querySelector('.batchMapping').value = value; });
    root.querySelector('.batchMapping').addEventListener('change', () => setLocal('bdBatchMapping', root.querySelector('.batchMapping').value));
    batchRender(root);
  }
  async function runSingle(name, status, annotation = null, fromBatch = false) {
    if (!contextAlive() || taskAcquiring || (taskDraining && !fromBatch) || runState.singleRunning || runState.inviteRunning || (runState.batchRunning && !fromBatch)) { status.textContent = '已有任务在运行'; return; }
    const epoch = taskEpoch;
    const checkTask = () => { if (epoch !== taskEpoch) throw new Error('任务已停止或重置'); };
    autoAnnotation = annotation;
    autoTarget = name.trim();
    if (!autoTarget) { status.textContent = '请输入达人名称'; return; }
    runState.singleRunning = true;
    taskDraining++;
    if (!runState.batchRunning) { const summary=host.shadowRoot?.querySelector('.collectSum');if(summary)summary.textContent=' · 运行中'; }
    refreshTaskButtons();
    try {
      if (!config.bdName) throw new Error('请先设置 BD 名字');
      if (!site().containerSel) throw new Error('请先选择消息区域');
      status.textContent = '搜索中…';
      const input = await autoWait(() => [...document.querySelectorAll(AUTO_SELECTORS.search)].find(autoVisible), 10000, '未找到搜索框');
      await mainRequest('BD_SEARCH_CONTACT', autoTarget, 20000);
      checkTask();
      status.textContent = '调用 React 打开会话…';
      await mainRequest('BD_CLICK_CONTACT', autoTarget, 60000);
      checkTask();
      await autoWait(() => readCard().name === autoTarget, 10000, '右侧资料卡未切换到目标达人');
      checkTask();
      buffer = [];
      status.textContent = '加载历史消息…';
      const scrollWarning = await loadAllHistory();
      checkTask();
      status.textContent = '获取达人详情…';
      const detailWarning = await acquireDetail(status);
      checkTask();
      await waitUntilVisible();
      await sleep(500);
      checkTask();
      status.textContent = '保存中…';
      const result = await Promise.race([saveRecord({ automatic: true }), new Promise((_, reject) => setTimeout(() => reject(new Error('保存超时')), 15000))]);
      if (!result?.ok) throw new Error('保存失败，请检查面板提示');
      status.textContent = '完成：' + autoTarget + roleWarning(buffer) + (detailWarning ? '｜' + detailWarning : '') + (scrollWarning ? '｜' + scrollWarning : '');
      return { ok: !detailWarning && !scrollWarning, reason: [detailWarning, scrollWarning].filter(Boolean).join('；') };
    } catch (error) { status.textContent = contextInvalid ? '插件已更新，请刷新页面（F5）' : '失败：' + error.message; return { ok: false, reason: error.message }; }
    finally { runState.singleRunning = false; taskDraining--; autoAnnotation = null; if(!runState.batchRunning){const summary=host.shadowRoot?.querySelector('.collectSum');if(summary)summary.textContent=status.textContent.startsWith('完成')?' · 已完成':' · 已停止';} refreshTaskButtons(); }
  }

  async function saveRecord(options = {}) {
    const automatic = options.automatic === true;
    if (!config.bdName) return toast('请先点浏览器右上角的插件图标，填写你的名字');
    if (!buffer.length) return toast('还没有捕获到消息');
    if (!automatic && !curState) return toast('请先选择当前状态');
    // 核对资料卡：聊天刚切换、右侧资料卡还没刷新时先等一等，防止把上一个达人的资料存进这段对话
    const conv = curCardKey;
    let c = readCard();
    if(!sameAsHeader(c))return toast('保存前需确认聊天与资料卡属于同一达人，请等待同步后再保存',6000);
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
    const scope=leaseShop||taskShop();
    const region = scope?.region||config.region || guessRegion();
    const records = (await getLocal('records')) || [];
    const i = records.findIndex((r) => nameKey(r.creatorName) === nameKey(creator) && r.bdName === config.bdName&&(!scope||recordInShop(r,scope)));
    const old = i >= 0 ? records[i] : null;
    const now = new Date().toISOString();
    const outcome = automatic ? (autoAnnotation ? autoAnnotation.state : '待判断') : curState;
    const sampleType = automatic ? (autoAnnotation?.type || SAMPLE_TYPES[0]) : curType;
    const shop = readShop(true);
    const shopName = scope?.shopName||shop.name || (old && old.shopName) || '';
    const shopCountry = REGIONS[scope?.region]||shop.country || (old && old.shopCountry) || '';
    let messages = buffer.slice();
    let added = messages.length;
    if (old) {
      const m = merge(old.messages, buffer);
      if (m) messages = carryShown(m, buffer);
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
    const noOrigCount = messages.filter((m) => m.noOrig).length;
    const rec = {
      id: old ? old.id : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      bdName: config.bdName,
      region,
      shopName,
      shopScope:scope,shopId:scope?.shopId||'',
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
    const stored = await persistRecordUpdates([rec]);
    if (!stored) return;
    buffer = messages;
    if (automatic) return { ok: true, id: rec.id };
    toast(`已保存：${creator}（${old ? `新增 ${added} 条，共 ` : ''}${messages.length} 条消息${imgTotal ? `，图片 ${imgDone}/${imgTotal}` : ''}，${sampleType} · ${outcome}）` +
      (cardOk ? '' : `｜${CARD_BAD}，这次没有写入资料卡`) + (c.translated ? (noOrigCount ? `｜开着网页翻译，有 ${noOrigCount} 条没读到原文，暂存的是译文（刷新页面后重新保存即可）` : '｜开着网页翻译，已按原文保存') : ''), cardOk ? 3500 : 6000);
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
    let version='';try{version=chrome.runtime.getManifest().version;}catch{}
    ui.who.textContent = (config.bdName || '未设置姓名') + (r ? ' · ' + (REGIONS[r] || r) : '')+' · v'+version;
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
    host.setAttribute('translate', 'no');
    host.className = 'notranslate';
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483646;';
    const root = host.attachShadow({ mode: 'open' });
    const usePagePanel = event => {
      if (!event.isTrusted || pagePanelUsed) return;
      pagePanelUsed = true;
      setTimeout(() => { if (chatRoute() && needsPageScan()) void scan(); }, 0);
    };
    root.addEventListener('click', usePagePanel, true);
    root.addEventListener('keydown', usePagePanel, true);
    root.innerHTML = `
<style>
  :host{--hd-bg:#161823;--hd-bg-min:#ce18ef;--tab-bg:#eef0f3;--tab-bg-hover:#e1e4e8;--tab-line:#dcdfe4}
  *{box-sizing:border-box;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
  .panel{width:290px;background:#fff;color:#1f2329;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.18);font-size:13px;overflow:hidden;border:1px solid #eee}
  .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:var(--hd-bg);color:#fff;cursor:move;user-select:none}
  .collapsed .hd{background:var(--hd-bg-min)}
  .hd .min{cursor:pointer}
  .panel.collapsed .bd{display:none}
  .updateBanner{background:#fff2b2;color:#704e00;padding:8px 10px;font-size:12px;line-height:1.5}.updateBanner[hidden],.panel.collapsed .updateBanner{display:none}
  .updateBanner button{font-size:12px;margin-top:5px}
  .bd>details{border-bottom:1px solid #e5e6eb;padding:8px 0}
  .bd>details>summary{cursor:pointer;font-weight:600;padding:6px}
  .replyModule .rpHead>b{display:none}
  .collectModule .toast{position:static;display:none;margin:4px 0}
  .collectModule .toast.show{display:block}
  .sendStepRow{display:grid;grid-template-columns:54px minmax(0,1fr) 26px;align-items:center;gap:4px;margin:6px 0;min-width:0}
  .sendStepRow .stepType,.sendStepRow .stepContent{box-sizing:border-box;width:100%;min-width:0;max-width:none;height:32px;padding:4px 3px}
  .sendStepRow .stepType{font-size:11px}.sendStepRow .stepProductId{font:10px/1.4 Consolas,monospace;letter-spacing:0}
  .sendStepRow .stepMore{box-sizing:border-box;width:26px;min-width:26px;height:32px;padding:0;font-size:20px}
  .stepMenu{position:fixed;z-index:100;width:96px;padding:4px;background:white;border:1px solid #dcdfe4;border-radius:6px;box-shadow:0 4px 16px #0003;display:flex;flex-direction:column}
  .stepMenu button{font-size:12px;padding:6px;text-align:left;border:0;background:white}.stepMenu button:hover{background:#f1f3f5}.stepMenu button:disabled{color:#aaa;cursor:default;background:white}
  .hd b{font-size:13px}.who{flex:1;font-size:11px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hd button{background:none;border:0;color:#fff;cursor:pointer;font-size:14px;padding:0 4px}
  .bd{padding:10px 12px;display:flex;flex-direction:column;gap:8px;max-height:70vh;overflow:auto}
  /* 最小化：只留标题栏 + 状态分页和下拉 + 保存按钮 */
  /* Collapsed body is handled by .panel.collapsed .bd; module reparenting must not hide replyModule. */
  .collapsed .chatBox > :not(.stateBox):not(.save):not(.replyBox){display:none}
  /* 推荐回复 */
  .replyBox{border:1px solid #d9e8ff;background:#f5f9ff;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px}
  .rpHead{font-size:11px;color:#646a73}.rpHead b{font-size:12px;color:#1f2329}
  .rpLanguageRow{font-size:12px;display:flex;gap:8px;align-items:center}
  .rpLanguage{width:auto;flex:1}.rpOther{white-space:pre-wrap;font-size:12px;padding:6px;background:#fff;border:1px dashed #b4c5dc;border-radius:4px}
  .rpSmall{font-size:11px!important;padding:3px 5px!important}.rpItem button:disabled{color:#999;cursor:default}
  .rpItem .row{flex-wrap:wrap}
  .aiRegion,.ruleRegion{display:flex;flex-direction:column;gap:6px;min-width:0}.ruleRegion{border-top:1px solid #d9e0ea;margin-top:8px;padding-top:8px}.ruleNotice{color:#9a6700;font-size:11px}
  .rpReason{font-size:11px;color:#8a8f99;line-height:1.4}
  .rpItem{background:#fff;border:1px solid #e5e6eb;border-radius:6px;padding:6px 8px;display:flex;flex-direction:column;gap:3px}
  .rpScene{font-size:12px;font-weight:600;color:#1f2329}
  .rpTh{font-size:13px;line-height:1.45;color:#1f2329;cursor:pointer;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;word-break:break-word}
  .rpTh.open{display:block;overflow:visible}
  .rpZh{font-size:11px;color:#8a8f99;line-height:1.4}
  .rpNote{font-size:11px;color:#ad6800;line-height:1.4}
  .rpItem .row button.b{padding:4px 0}
  .rpMore{display:none}
  .collapsed .rpMore:not([hidden]){display:block;width:100%;flex:none}
  .collapsed .replyBox:not(.more) .rpItem:nth-child(n+2){display:none}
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
  .status .monLine{font-size:11px;color:#a0a4aa;margin-top:2px}.status .monLine[hidden]{display:none}
  .row{display:flex;gap:6px}
  button.b{flex:1;padding:6px 0;border:1px solid #dcdfe4;background:#fff;border-radius:6px;cursor:pointer;font-size:12px}
  button.b:hover{border-color:#fe2c55;color:#fe2c55}
  button.primary{background:#fe2c55;color:#fff;border:0;padding:8px 0;border-radius:6px;cursor:pointer;font-size:13px;font-weight:600}
  label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:#646a73}
  input,select,textarea{border:1px solid #dcdfe4;border-radius:6px;padding:5px 7px;font-size:13px;color:#1f2329;outline:none;resize:vertical}
  input:focus,select:focus,textarea:focus{border-color:#fe2c55}
  label.chk{flex-direction:row;align-items:center;gap:6px}
  .preview[hidden]{display:none!important}.remoteTaskLine{text-align:left;white-space:normal}.legacyCollectBatch{padding:6px}
  .preview{display:flex;flex-direction:column;gap:4px;border-top:1px dashed #e5e6eb;padding-top:8px}
  .msg{font-size:12px;line-height:1.4;padding:4px 6px;border-radius:6px;background:#f5f6f7;word-break:break-word}
  .msg.bd{background:#ffe8ec}.msg.system{background:none;color:#a0a4aa;text-align:center}
  .tag{font-weight:600;margin-right:4px}
  .img{color:#22a55e;font-size:11px}
  .prof{font-size:12px;color:#1f2329;background:#fff7e6;border:1px solid #ffe7ba;padding:6px 8px;border-radius:6px;line-height:1.5;word-break:break-all}
  .prof.bad{color:#cf1322;background:#fff1f0;border-color:#ffa39e;font-weight:600}
  .warn{background:#f5f6f7;color:#8a8f99;border-bottom:1px solid #eceef1;padding:4px 12px;font-size:12px}
  .warn[hidden]{display:none}
  .toast{position:absolute;left:12px;right:12px;bottom:calc(100% + 8px);background:#161823;color:#fff;font-size:12px;padding:8px 10px;border-radius:8px;opacity:0;transition:opacity .2s;pointer-events:none;line-height:1.5}
  .toast.show{opacity:1}
  .wrap{position:relative}
</style>
<div class="wrap">
  <div class="toast"></div>
  <div class="panel">
    <div class="hd"><b>BD话术采集</b><span class="who"></span><button class="min" title="收起/展开">—</button><button class="hidePanel" title="隐藏插件面板">×</button></div>
    <div class="updateBanner" hidden><div class="updateText"></div><button class="reloadExtension" type="button">重新加载插件</button></div>
    <div class="warn" hidden>已开启网页翻译：插件读取原文，不受影响</div>
    <div class="bd">
      <div class="status"><div class="stTxt">加载中…</div><div class="shop">店铺：未识别</div><div class="monLine" hidden>监控未连接</div></div>
      <div class="detailBox" style="display:none">
        <div class="prof detailInfo">读取中…</div>
        <button class="primary saveDetail" style="width:100%;margin-top:8px">重新读取并保存达人详情</button>
      </div>
      <div class="chatBox"><details class="collectBox"><summary>批量采集（单人 / 批量）<span class="collectSum" style="font-size:11px;color:#8a8f99"></span></summary>
      <div class="tip">批量运行中请不要操作浏览器，标签页会自动切换</div><label>单人自动采集（测试）<input class="autoName" placeholder="精确达人用户名"></label><button class="autoStart">开始单人采集</button><div class="autoStatus"></div>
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
      </details>
      <div class="row">
        <button class="b" data-act="container">选择消息区域</button>
        <button class="b" data-act="name">手动选达人名</button>
      </div>
      <label>达人名称<input class="creator" placeholder="自动识别，也可手动填写"></label>
      <div class="prof">未识别到达人资料卡</div>
      <label>粉丝量<input class="followers" placeholder="选填，如 12万"></label>
      <div class="replyBox">
        <div class="rpHead"><b>推荐回复</b><span class="rpLib"></span>（只填入，请自己检查后发送）</div>
        <label class="rpLanguageRow">填入语言：<select class="rpLanguage"><option value="local">本地语</option><option value="en">英文</option></select></label>
        <div class="rpReason"></div>
        <div class="rpList"></div>
        <button type="button" class="b rpMore" hidden>更多</button>
      </div>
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
      panel: q('.panel'), who: q('.who'), status: q('.stTxt'), shop: q('.status .shop'), monLine: q('.status .monLine'), toast: q('.toast'),
      bd: q('.bd'), tabs: Array.from(root.querySelectorAll('.tab')),
      creator: q('.creator'), followers: q('.followers'), states: q('.states'), stateBtn: q('.sel'),
      note: q('.note'), swap: q('.swap'), preview: q('.preview'), prof: q('.chatBox .prof'),
      chatBox: q('.chatBox'), detailBox: q('.detailBox'), detailInfo: q('.detailInfo'), warn: q('.warn'),
      replyBox: q('.replyBox'), rpLib: q('.rpLib'), rpReason: q('.rpReason'), rpList: q('.rpList'), rpMore: q('.rpMore'),
    };
    ui.rpMore.onclick = () => {
      const more = ui.replyBox.classList.toggle('more');
      ui.rpMore.textContent = more ? '收起' : '更多';
    };
    q('.rpLanguage').onchange = async (event) => {
      const shop = rp?.shop || replyShop();
      if (!shop) return;
      config.replyLanguages = { ...(config.replyLanguages || {}), [replyLanguageKey(shop)]: event.target.value === 'en' ? 'en' : 'local' };
      await saveConfig();
      rpView = null;
      renderReply();
    };
    q('.saveDetail').onclick = async () => {
      const d = readDetail();
      if (!d) return toast('没读到达人信息，请等页面加载完');
      const saved = await saveDetail(d, true);
      ui.detailInfo.textContent = detailLine(saved);
    };
    if (config.collapsed) ui.panel.classList.add('collapsed');
    q('.hidePanel').onclick = async () => {
      if ((runState.batchRunning || runState.inviteRunning) && !confirm('批量任务还在运行，隐藏后仍会继续。确定隐藏吗？')) return;
      toggleStates(false); pagePanelUsed = false; config.panelHidden = true; applyPanelHidden(); await saveConfig();
    };
    q('.reloadExtension').onclick=async()=>{try{const result=await chrome.runtime.sendMessage({type:'BD_RELOAD_EXTENSION'});if(!result?.ok)return toast(result?.reason||'暂时无法重新加载');toast('正在重新加载插件并刷新当前页面');window.setTimeout(()=>location.reload(),800);}catch(error){toast(error.message);}};
    q('.min').onclick = () => {
      toggleStates(false);
      config.collapsed = !ui.panel.classList.toggle('collapsed') ? false : true;
      saveConfig();
      applySavedPos(); // 收起：回到拖放的位置；展开：完整显示在屏幕内
    };
    root.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => startPick(b.dataset.act)));
    q('.save').onclick = () => saveRecord();
    q('.autoStart').onclick = () => { if (!runState.batchRunning && !runState.inviteRunning) runSingle(q('.autoName').value, q('.autoStatus')); };
    const oldCollect=q('.collectBox');
    const oldSummary=oldCollect.querySelector('summary');oldSummary.remove();
    const legacyCollect=document.createElement('div');legacyCollect.className='legacyCollectBatch';legacyCollect.append(...oldCollect.childNodes);oldCollect.replaceWith(legacyCollect);
    const collectModule=document.createElement('details');collectModule.className='collectModule collectBox';
    const collectSummary=document.createElement('summary');collectSummary.append(document.createTextNode('当前对话采集'));
    const collectSum=document.createElement('span');collectSum.className='collectSum';collectSum.style.cssText='font-size:11px;color:#8a8f99';legacyCollect.prepend(collectSum);collectModule.append(collectSummary);
    const parallelTip=document.createElement('div');parallelTip.className='tip';parallelTip.textContent='多个任务同时跑时，请每个任务单独开一个窗口并保持可见，不要放在后台标签页';legacyCollect.prepend(parallelTip);
    const replyModule=document.createElement('details');replyModule.className='replyModule';
    const replySummary=document.createElement('summary');replySummary.textContent='推荐回复';replyModule.append(replySummary,ui.replyBox);
    // These operational nodes all belong to collection, including detail pages and translated-page notices.
    collectModule.append(ui.toast,ui.warn,q('.status'),ui.detailBox,ui.chatBox);
    const exportButton=document.createElement('button');exportButton.type='button';exportButton.textContent='增量导出 Excel / JSON';
    exportButton.onclick=async()=>{try{const result=await chrome.runtime.sendMessage({type:'BD_OPEN_EXPORT'});if(!result?.ok)throw new Error(result?.reason||'打开导出失败');}catch(error){toast(error.message);}};
    ui.chatBox.append(exportButton);
    ui.bd.replaceChildren(replyModule,collectModule);ensureReplyModule(config.replyOpen!==false);
    replyModule.open=config.replyOpen!==false;collectModule.open=!!config.currentCollectOpen;
    replyModule.addEventListener('toggle',()=>{config.replyOpen=replyModule.open;saveConfig();});
    collectModule.addEventListener('toggle',()=>{config.currentCollectOpen=collectModule.open;saveConfig();});
    setupBatch(root);
    setupInvite(root);
    const taskLine=document.createElement('button');taskLine.className='remoteTaskLine';taskLine.textContent='批量任务 · 未运行（点击打开侧边栏）';
    taskLine.onclick=()=>chrome.runtime.sendMessage({type:'BD_OPEN_SIDE'}).then(r=>{if(!r?.ok)toast(r?.reason||'打开侧边栏失败');});
    const taskHint=document.createElement('div');taskHint.className='remoteTaskHint';taskHint.style.color='#c62828';ui.bd.append(taskLine,taskHint);
    const applyBatchVisibility=()=>{const show=!!config.showPageBatch;const invitation=ui.bd.querySelector('.inviteBox');if(invitation)invitation.style.display=show?'':'none';legacyCollect.style.display=show?'':'none';ensureReplyModule();exportButton.style.display=show?'':'none';collectSummary.firstChild.textContent=show?'当前对话 / 批量采集（备用）':'当前对话采集';if(show)collectModule.open=true;};applyBatchVisibility();
    chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.config){config.showPageBatch=!!changes.config.newValue?.showPageBatch;applyBatchVisibility();}});
    const previewChoice=document.createElement('label'),previewToggle=document.createElement('input');previewToggle.type='checkbox';previewChoice.append(previewToggle,document.createTextNode('显示消息预览'));ui.preview.hidden=true;previewToggle.onchange=()=>{ui.preview.hidden=!previewToggle.checked;};ui.preview.before(previewChoice);
    const taskLineTimer=setInterval(()=>{const invite=ui.bd.querySelector('.inviteSum')?.textContent?.trim(),collect=collectController?.getCollectState();taskLine.textContent=runState.inviteRunning?'批量邀请 '+(invite||'运行中'):runState.batchRunning?'批量采集 '+(collect?.progress||'运行中'):collect?.batch&&/暂停|恢复|可继续/.test(collect.batch.phase)?'批量采集 '+collect.progress:invite?'批量邀请 '+invite:collect?.batch?'批量采集 '+collect.progress:'批量任务 · 未运行（点击打开侧边栏）';},1000);contextTimers.add(taskLineTimer);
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
    applyPanelHidden();
    enableDrag(q('.hd'));
    updateWho();
  }

  async function init() {
    config = Object.assign({ bdName: '', region: '', sites: {}, collapsed: false,creatorQualification:{...BDC_QUALIFICATION.DEFAULTS},aiStage:1,autoSendEnabled:false,autoSendScenes:[],killSwitch:false }, (await getLocal('config')) || {});
    // 旧版本「手动选达人名」永久保存的元素：作废（经常指向错的位置）
    let cleaned = false;
    for (const s of Object.values(config.sites || {})) {
      if (s.profileSel || s.profileSig) { delete s.profileSel; delete s.profileSig; cleaned = true; }
    }
    if (cleaned) await saveConfig();
    if(config.replyUiVersion!=='0.9.37'){config.replyUiVersion='0.9.37';config.replyOpen=true;config.collapsed=false;config.currentCollectOpen=false;await saveConfig();}
    buildPanel();
    renderReply('请打开达人聊天，等待推荐');
    void refreshUpdateInfo(true);setInterval(()=>{void refreshUpdateInfo();},30*60000);
    creatorsCache = (await getLocal('creators')) || {};
    await restoreReplyTracks();
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local') return;
      if (ch.config && ch.config.newValue) {
        const aiChanged=['aiEnabled','aiAutoRecommend','monitorUrl','monitorToken','killSwitch','aiModel'].some(k=>config[k]!==ch.config.newValue[k]);
        if (ch.config.newValue.panelHidden) pagePanelUsed = false;
        config = Object.assign(config, ch.config.newValue);
        updateWho(); applyPanelHidden();if(aiChanged){invalidateModelView();}renderAICards();if(aiChanged)void generateAI(false);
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
      if (!contextAlive() || !needsPageScan() || (document.hidden&&managedDetailTask?.purpose!=='qualification')) return;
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
    setInterval(()=>{if (replyPanelActive() && chatRoute()) void generateAI(false);},1000);
    if (needsPageScan()) void scan();
  }

  init();
})();

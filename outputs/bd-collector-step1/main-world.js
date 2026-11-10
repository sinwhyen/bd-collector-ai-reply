(() => {
  'use strict';
  if (window.top !== window || window.__bdMainLoaded) return;
  window.__bdMainLoaded = true;
  const SELECTORS = {
    list: '[class*="contact-list__ContactListContainer"]',
    card: '[class*="contactCard-"]', name: '[class*="uname-"]',
    header: '[class*="chatRoomTopBar-"]',
    search: 'input[placeholder="搜索用户"], input[placeholder="Search users"]',
  };
  const visible = el => !!el.getClientRects().length;
  const props = el => Object.keys(el).filter(k => k.startsWith('__reactProps$')).map(k => el[k]);
  function reactClick(el) {
    const chain = [];
    for (let n = el; n && chain.length < 10; n = n.parentElement) chain.push(n);
    for (const eventName of ['onClick', 'onMouseDown']) {
      for (const n of chain) {
        for (const p of props(n)) {
          if (typeof p?.[eventName] !== 'function') continue;
          p[eventName]({ preventDefault() {}, stopPropagation() {}, currentTarget: n,
            target: n, nativeEvent: {}, button: 0 });
          return;
        }
      }
    }
    throw new Error('未找到 React onClick/onMouseDown');
  }
  function waitFor(check, timeout, reason) {
    return new Promise((resolve, reject) => {
      let observer, timer, poll;
      const clear = () => { observer?.disconnect(); clearTimeout(timer); clearInterval(poll); };
      const run = () => { try { const value = check(); if (value) { clear(); resolve(value); } } catch (e) { clear(); reject(e); } };
      observer = new MutationObserver(run);
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      timer = setTimeout(() => { clear(); reject(new Error(reason)); }, timeout);
      poll = setInterval(run, 150);
      run();
    });
  }
  const listFor = input => [...document.querySelectorAll(SELECTORS.list)].find(n => n.contains(input));
  const cardNames = card => [...card.querySelectorAll('[class*="uname-"], [class*="nickname"], [class*="nickName"], [class*="userName"]')].map(el => el.textContent.trim()).filter(Boolean);
  const resultCards = input => [...(listFor(input)?.querySelectorAll(SELECTORS.card) || [])].filter(visible);
  const matchesFor = (input, name) => {
    const cards = resultCards(input);
    const normalizers = [s=>s, s=>s.toLowerCase(), s=>s.trim().replace(/^[@\s]+|[@\s]+$/g,'').toLowerCase()];
    for (const normalize of normalizers) {
      const matches = cards.filter(card => cardNames(card).some(value => normalize(value) === normalize(name)));
      if (matches.length) return matches;
    }
    return [];
  };
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const searchInput = () => [...document.querySelectorAll(SELECTORS.search)].find(visible);
  function setSearch(name) {
    const input = searchInput();
    if (!input) throw new Error('未找到搜索框');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, name);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const handler = props(input).find(p => typeof p?.onChange === 'function')?.onChange;
    if (handler) handler({ target: input, currentTarget: input, nativeEvent: {}, preventDefault() {}, stopPropagation() {} });
  }
  const avatarLoaded = card => { const img = card?.querySelector('img'); return !!img && img.complete && img.naturalWidth > 0; };
  async function readyContact(name) {
    let lastChange = Date.now(), avatarSince = 0, avatarCard = null;
    const observer = new MutationObserver(records => {
      const list = listFor(searchInput());
      if (records.some(record => list && (list.contains(record.target) || [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1 && (node.contains(list) || node.matches?.(SELECTORS.list)))))) lastChange = Date.now();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true });
    try {
      return await waitFor(() => {
        const input = searchInput();
        if (!input) return false;
        const matches = matchesFor(input, name);
        if (matches.length > 1) throw new Error('搜索结果存在多个精确匹配');
        const card = matches[0];
        if (!card) { avatarSince = 0; avatarCard = null; return false; }
        if (avatarCard !== card) { avatarCard = card; avatarSince = Date.now(); lastChange = Date.now(); }
        const stable = Date.now() - lastChange >= 500;
        return ((stable && avatarLoaded(card)) || Date.now() - avatarSince >= 3000) ? { card, stable, avatar: avatarLoaded(card) } : false;
      }, 8000, '搜索结果就绪超时');
    } catch (error) {
      const cards = resultCards(searchInput());
      console.log('[BD点击] 搜索诊断', { 卡片数量: cards.length, 名字: cards.map(cardNames), 头像已加载: cards.map(avatarLoaded), 列表已稳定: Date.now()-lastChange >= 500 });
      if (!cards.length) throw new Error('未找到该达人的会话');
      if (cards.length === 1 && !matchesFor(searchInput(), name).length) throw new Error('搜索结果名字不一致：卡片显示 ' + cardNames(cards[0]).join(' / '));
      throw error;
    } finally { observer.disconnect(); }
  }
  const switchedTo = name => [...document.querySelectorAll(SELECTORS.header)].some(header => visible(header) &&
    [...header.querySelectorAll('*')].some(el => el.textContent.trim() === name));
  async function captureDetailUrl(name) {
    const started = Date.now();
    const right = document.querySelector('#workbench-container');
    const more = right && [...right.querySelectorAll('*')].find(el => visible(el) &&
      el.textContent.trim() === '更多信息' && ![...el.children].some(child => child.textContent.trim() === '更多信息'));
    const link = more?.closest('.core-link') || more?.closest('.pulse-link');
    if (!link || !right.contains(link)) throw new Error('未找到右侧更多信息core-link');
    const handler = props(link).find(p => typeof p?.onClick === 'function')?.onClick;
    if (!handler) throw new Error('core-link未找到React onClick');
    let captured = '';
    const original = window.open;
    try {
      window.open = u => { captured = String(u || ''); return null; };
      handler({ preventDefault() {}, stopPropagation() {}, currentTarget: link, target: link, nativeEvent: {}, button: 0 });
      await waitFor(() => captured, 1500, '未捕获到详情网址');
    } finally { window.open = original; }
    const url = new URL(captured, location.href);
    // URLSearchParams 已执行一次URL解码，不重复decodeURIComponent。
    if (url.origin !== location.origin || !url.pathname.includes('/affiliate/creator/detail') || url.searchParams.get('cname')?.trim() !== name.trim()) {
      throw new Error('详情网址与达人不匹配');
    }
    console.log('[BD详情] 捕获到的网址', url.href, '| 用时', Date.now() - started);
    return url.href;
  }
  let busy = false;
  window.addEventListener('message', async event => {
    if (event.source !== window || event.origin !== location.origin) return;
    const m = event.data;
    if (!m || !['BD_SEARCH_CONTACT', 'BD_CLICK_CONTACT', 'BD_DETAIL_REACT', 'BD_CAPTURE_DETAIL_URL', 'BD_INVITE_DRY'].includes(m.type) || typeof m.name !== 'string') return;
    const type = m.type === 'BD_INVITE_DRY' ? 'BD_INVITE_DRY_RESULT' : m.type === 'BD_CAPTURE_DETAIL_URL' ? 'BD_DETAIL_URL' : m.type === 'BD_DETAIL_REACT' ? 'BD_DETAIL_RESULT' : m.type === 'BD_CLICK_CONTACT' ? 'BD_CLICK_RESULT' : 'BD_SEARCH_RESULT';
    const reply = (ok, reason = '') => window.postMessage({ type, ok, reason, requestId: m.requestId }, location.origin);
    if (busy) return reply(false, '主环境操作正在进行');
    busy = true;
    try {
      if (m.type === 'BD_INVITE_DRY') {
        const EDITOR = '[class*="chatRoom-"] textarea, [class*="chatRoom-"] input, [class*="chatRoom-"] [contenteditable="true"]';
        const currentEditor = () => [...document.querySelectorAll(EDITOR)].find(el => visible(el) && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.getAttribute('placeholder')?.includes('消息')));
        const displayed = el => el?.isContentEditable ? el.innerText : el?.value;
        if (!switchedTo(m.name)) throw new Error('聊天对象不一致');
        const editor = currentEditor();
        if (!editor || editor.disabled || editor.readOnly || editor.getAttribute('aria-disabled') === 'true') throw new Error('聊天输入框不可用');
        if ((displayed(editor) || '').trim()) throw new Error('输入框已有草稿，跳过以保留原内容');
        if (typeof m.text !== 'string' || !m.text.trim()) throw new Error('消息为空');
        let method = '';
        function fill(value) {
          const el = currentEditor();
          if (!el) throw new Error('聊天输入框已消失');
          el.focus();
          if (el.isContentEditable) {
            method = 'execCommand insertText';
            const range = document.createRange(); range.selectNodeContents(el);
            const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
            const inserted = value ? document.execCommand('insertText', false, value) : document.execCommand('delete', false);
            if (!inserted && (displayed(el) || '') !== value) throw new Error('富文本编辑器拒绝输入');
          } else {
            method = '原生value setter + input';
            const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            const handler = props(el).find(p => typeof p?.onChange === 'function')?.onChange;
            if (handler) handler({ target: el, currentTarget: el, nativeEvent: {}, preventDefault() {}, stopPropagation() {} });
          }
        }
        function sendEnabled() {
          const room = currentEditor()?.closest('[class*="chatRoom-"]');
          const button = room && [...room.querySelectorAll('button, [role="button"]')].find(el => visible(el) && /^(发送|Send)$/i.test(el.textContent.trim()));
          if (!button) return false;
          for (let el = button; el && el !== room; el = el.parentElement) {
            const style = getComputedStyle(el);
            if (el.disabled || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' ||
                /disabled/i.test(String(el.className)) || style.pointerEvents === 'none' || style.cursor === 'not-allowed' || Number(style.opacity) < 0.6) return false;
          }
          return true;
        }
        const log = () => {
          const el = currentEditor();
          console.log('[BD邀请]', '| 输入框标签:', el?.tagName, '| contentEditable:', el?.isContentEditable,
            '| 填写方式:', method, '| 实际显示内容:', displayed(el), '| 发送按钮是否可用:', sendEnabled());
        };
        try {
          fill(m.text);
          await waitFor(() => displayed(currentEditor()) === m.text && sendEnabled(), 2500, '实际显示内容或发送按钮状态校验失败');
          log();
          await delay(3000);
          if (!switchedTo(m.name) || displayed(currentEditor()) !== m.text || !sendEnabled()) throw new Error('保留3秒后填写状态校验失败');
        } catch (error) { log(); throw error; }
        finally {
          if (switchedTo(m.name)) {
            fill('');
            await waitFor(() => !!currentEditor() && !(displayed(currentEditor()) || '').trim(), 1500, '草稿清理未确认，请手动清空后再操作');
          } else throw new Error('草稿清理未确认：会话已切换，请手动检查');
        }
        reply(true); return;
      }
      if (m.type === 'BD_CAPTURE_DETAIL_URL') {
        const url = await captureDetailUrl(m.name);
        window.postMessage({ type: 'BD_DETAIL_URL', ok: true, url, requestId: m.requestId }, location.origin);
        return;
      }
      if (m.type === 'BD_DETAIL_REACT') {
        const el = document.querySelector('[data-bd-detail-target]');
        if (!el) throw new Error('详情按钮已消失');
        reactClick(el); reply(true); return;
      }
      const name = m.name.trim();
      if (!name) throw new Error('达人名为空');
      const input = [...document.querySelectorAll(SELECTORS.search)].find(visible);
      if (!input) throw new Error('未找到搜索框');
      if (m.type === 'BD_SEARCH_CONTACT') {
        for (let attempt = 1; attempt <= 2; attempt++) {
          if (attempt > 1) { setSearch(''); await delay(100); }
          setSearch(name);
          try { await readyContact(name); break; }
          catch (error) {
            console.log('[BD点击]', `搜索第${attempt}次`, '| 卡片已找到?:', !!matchesFor(searchInput(), name).length,
              '| 头像已加载?:', false, '| 列表已稳定?:', false, '| 切换成功?:', false, error.message);
            if (attempt === 2 || /多个精确匹配/.test(error.message)) throw error;
          }
        }
      } else {
        let failure;
        for (let attempt = 1; attempt <= 3; attempt++) {
          if (attempt > 1) await delay(1500);
          let ready, switched = false;
          try {
            ready = await readyContact(name);
            reactClick(ready.card);
            await waitFor(() => switchedTo(name), 8000, '调用 React 后聊天顶栏未切换');
            switched = true;
          } catch (error) { failure = error; }
          console.log('[BD点击]', `第${attempt}次`, '| 卡片已找到?:', !!ready?.card,
            '| 头像已加载?:', ready?.avatar || false, '| 列表已稳定?:', ready?.stable || false, '| 切换成功?:', switched);
          if (switched) { failure = null; break; }
        }
        if (failure) throw failure;
      }
      reply(true);
    } catch (error) { reply(false, error.message); }
    finally { busy = false; }
  });
})();

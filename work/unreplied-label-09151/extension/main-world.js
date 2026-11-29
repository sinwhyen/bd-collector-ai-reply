(() => {
  'use strict';
  if (window.top !== window || window.__bdMainLoaded) return;
  window.__bdMainLoaded = true;
  // Explicit opt-in metadata capture only. No interface calls, values or credentials are recorded.
  globalThis.BDC_API_CAPTURE?.install(window);
  const SELECTORS = {
    list: '[class*="contact-list__ContactListContainer"]',
    card: '[class*="contactCard-"]', name: '[class*="uname-"]',
    header: '[class*="chatRoomTopBar-"]',
    search: 'input[placeholder="搜索用户"], input[placeholder="Search users"]',
  };
  const visible = el => !!el.getClientRects().length;
  let operationSignal=null,operationId='';
  const guardOperation=()=>{if(operationSignal?.aborted)throw new Error('操作已取消');};
  const props = el => Object.keys(el).filter(k => k.startsWith('__reactProps$')).map(k => el[k]);
  const fiberOf = el => { for (const k in el) if (k.startsWith('__reactFiber$')) return el[k]; return null; };

  // ===== 兼容 Chrome 网页翻译 =====
  // 网页翻译把文字节点换成 <font>译文</font>。插件读原文的办法：
  // ① 名字、顶栏、聊天输入框、商品搜索区打上 translate="no"，翻译直接跳过（输入框被翻译的话，发出去的就是中文了）；
  // ② 文字节点被换掉的那一刻，把原文记到新 <font> 的 data-bd-orig 上（页面和插件两边都能读到，所以没用 WeakMap）；
  // ③ 没赶上记的（装插件前就翻译了），用 React 数据里的原文补到 data-bd-orig 上。
  const ORIG = 'data-bd-orig';
  const NO_TRANSLATE = [
    '[class*="uname-"]', '[class*="chatRoomTopBar-"]', '[contenteditable="true"]', '[contenteditable=""]', 'textarea',
    '[class*="contactCard-"] [class*="nickname" i]', '[class*="contactCard-"] [class*="userName" i]',
    // 0.9.69：整个右侧面板（资料卡、达人名字、商品搜索）都不翻译——资料卡名字被翻译后会和聊天顶部对不上，资质就查不了
    '#workbench-container', '#workbench-container [class*="nickname" i]', '#workbench-container [class*="userName" i]', '#workbench-container [class*="uname" i]',
    '#workbench-container .core-input', '#workbench-container [class*="core-input-group"]', '#workbench-container [class*="core-select"]',
  ].join(',');
  const markedNodes=new WeakSet(),markQueue=[];let marking=false;
  function markNoTranslate(root){
    if(root.nodeType!==1)return;
    markQueue.push({root,walker:null,first:true});if(!marking){marking=true;setTimeout(markBatch,0);}
  }
  function markBatch(){
    const until=performance.now()+6;let count=0;
    while(markQueue.length&&count<100&&performance.now()<until){
      const task=markQueue[0];if(task.root.isConnected===false){markQueue.shift();continue;}if(!task.walker)task.walker=document.createTreeWalker(task.root,NodeFilter.SHOW_ELEMENT);
      const el=task.first?(task.first=false,task.root):task.walker.nextNode();if(!el){markQueue.shift();continue;}
      count++;if(markedNodes.has(el))continue;markedNodes.add(el);
      if(el.matches(NO_TRANSLATE)){if(el.getAttribute('translate')!=='no')el.setAttribute('translate','no');if(!el.classList.contains('notranslate'))el.classList.add('notranslate');}
    }
    if(markQueue.length)setTimeout(markBatch,0);else marking=false;
  }
  // React 里这个元素的文字（children 是字符串，或者全是字符串 / 数字的数组）
  function reactText(el) {
    const p = fiberOf(el)?.memoizedProps;
    const c = p?.children;
    if (typeof c === 'string' || typeof c === 'number') return String(c);
    if (Array.isArray(c) && c.length && c.every(x => typeof x === 'string' || typeof x === 'number')) return c.join('');
    return null;
  }
  // Identity DOM is reused by React. Cached translation text is not an identity source.
  function refreshIdentityOriginals() {
    let inspected=0,updated=0;
    const roots=[...document.querySelectorAll(SELECTORS.header+', [data-bd-identity-name]')].filter(visible);
    const seen=new Set();
    for(const root of roots)for(const el of [root,...root.querySelectorAll('*')]){
      if(seen.has(el)||++inspected>240)continue;seen.add(el);
      // __reactProps is the current committed host props; memoizedProps may be the stale alternate.
      const hostProps=props(el),current=hostProps.map(p=>p?.children).find(c=>typeof c==='string'||typeof c==='number');
      if(current==null){if(hostProps.length&&el.hasAttribute('data-bd-identity-current')){for(const key of [ORIG,'data-bd-identity-current','data-bd-orig-src'])el.removeAttribute(key);for(const font of el.querySelectorAll('font'))font.removeAttribute(ORIG);}continue;}
      const value=String(current).trim();if(!value||value.length>80||/[\r\n]/.test(value))continue;
      for(const [key,v]of [[ORIG,value],['data-bd-identity-current',value],['data-bd-orig-src','react-current'],['translate','no']]){
        if(el.getAttribute(key)!==v){el.setAttribute(key,v);updated++;}
      }
      if(!el.classList.contains('notranslate'))el.classList.add('notranslate');
      const fonts=[...el.querySelectorAll('font')];
      for(const font of fonts)if(font.getAttribute(ORIG)!==value){font.setAttribute(ORIG,value);updated++;}
      // Only restore the translation wrapper of a primitive-text host; never replace React children.
      const outer=fonts.filter(font=>!font.parentElement.closest('font'));
      if(outer.length===1&&el.children.length===1&&el.firstElementChild===outer[0]&&outer[0].textContent!==value){outer[0].textContent=value;updated++;}
    }
    return{inspected,updated};
  }
  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin||event.data?.type!=='BD_SYNC_IDENTITY')return;
    const result=refreshIdentityOriginals();
    window.postMessage({type:'BD_SYNC_IDENTITY_RESULT',ok:true,requestId:event.data.requestId,...result},location.origin);
  });
  // 还没有原文的译文 <font>：从它所在元素的 React 数据补原文
  function fillFromReact(font) {
    const el = font.parentElement;
    if (!el || el.closest(`[${ORIG}]`)) return false;
    const t = reactText(el);
    if (t == null || !t.trim()) return false;
    el.setAttribute(ORIG, t);
    el.setAttribute('data-bd-orig-src', 'react');
    return true;
  }
  const outerFont = n => n.nodeName === 'FONT' && !(n.parentElement && n.parentElement.closest('font'));
  const textOf = n => n.nodeType === 3 ? n.nodeValue : n.nodeName === 'FONT' && n.hasAttribute(ORIG) ? n.getAttribute(ORIG) : null;
  function processMutations(records) {
    const loose = [];
    for (const r of records) {
      if (r.type !== 'childList') continue;
      for (const n of r.addedNodes) if (n.nodeType === 1) markNoTranslate(n);
      const removed = [...r.removedNodes].filter(n => textOf(n)?.trim());
      const added = [...r.addedNodes].filter(n => n.nodeName === 'FONT' && !n.hasAttribute(ORIG));
      // replaceChild：同一条记录里一删一加
      if (removed.length && removed.length === added.length) { added.forEach((f, i) => f.setAttribute(ORIG, textOf(removed[i]))); continue; }
      removed.forEach(n => loose.push({ kind: 'del', n, r }));
      added.forEach(n => loose.push({ kind: 'add', n, r }));
    }
    if (!loose.length) return;
    // 先插 <font> 再删文字（或反过来）：靠两条记录里的前后兄弟节点配对
    const dels=loose.filter(x=>x.kind==='del'),adds=loose.filter(x=>x.kind==='add');
    const byTarget=new Map(),ids=new WeakMap();let seq=0;const id=n=>{if(!n)return 0;if(!ids.has(n))ids.set(n,++seq);return ids.get(n);};
    const push=(map,key,item)=>{let q=map.get(key);if(!q)map.set(key,q={items:[],index:0});q.items.push(item);};
    for(const d of dels){let lookup=byTarget.get(d.r.target);if(!lookup)byTarget.set(d.r.target,lookup={pair:new Map(),adjacent:new Map()});push(lookup.pair,id(d.r.previousSibling)+':'+id(d.r.nextSibling),d);if(d.r.previousSibling)push(lookup.adjacent,d.r.previousSibling,d);if(d.r.nextSibling)push(lookup.adjacent,d.r.nextSibling,d);}
    const used=new Set(),take=q=>{if(!q)return null;while(q.index<q.items.length){const d=q.items[q.index++];if(!used.has(d)){used.add(d);return d;}}return null;};
    for(const a of adds){const f=a.n,lookup=byTarget.get(a.r.target);const found=lookup&&(take(lookup.adjacent.get(f))||take(lookup.pair.get(id(a.r.previousSibling)+':'+id(a.r.nextSibling))));if(found)f.setAttribute(ORIG,textOf(found.n));else if(f.isConnected&&outerFont(f))fillFromReact(f);}

  }
  const mutationQueue=[];let processingMutations=false;
  function mutationBatch(){
    const records=mutationQueue.splice(0,20);try{processMutations(records);}finally{if(mutationQueue.length)setTimeout(mutationBatch,0);else processingMutations=false;}
  }
  function onMutations(records){
    for(const record of records)if(record.type==='childList'&&(record.addedNodes.length||record.removedNodes.length))mutationQueue.push(record);
    if(mutationQueue.length&&!processingMutations){processingMutations=true;setTimeout(mutationBatch,0);}
  }
  const trObserver = new MutationObserver(onMutations);
  trObserver.observe(document.documentElement, { childList: true, subtree: true });
  if (document.body) markNoTranslate(document.body);
  // 插件读消息前调用：容器里还没有原文的译文，用 React 数据补；返回补上 / 仍缺的数量
  async function readMessages(root) {
    let filled = 0, missing = 0,processed=0;
    for (const f of [...root.getElementsByTagName('font')]) {
      if(++processed%100===0)await new Promise(resolve=>setTimeout(resolve,0));
      if (!outerFont(f) || f.hasAttribute(ORIG) || f.parentElement?.closest(`[${ORIG}]`)) continue;
      if (fillFromReact(f)) filled++; else missing++;
    }
    return { filled, missing };
  }
  // 探查：在 Console 输入 __bdProbe() 回车，打印一条消息和一个会话名字往上 10 层 React 数据的键名和示例值（只读，不改页面）
  function probeValue(v) {
    if (v == null || typeof v === 'boolean' || typeof v === 'number') return v;
    if (typeof v === 'string') return v.length > 100 ? v.slice(0, 100) + '…' : v;
    if (typeof v === 'function') return 'ƒ';
    if (v.$$typeof) return '<React元素>';
    if (v instanceof Node) return '<' + v.nodeName.toLowerCase() + '>';
    if (Array.isArray(v)) return `[数组 ${v.length} 项]` + (v.length ? ' 第1项: ' + String(probeValue(v[0])).slice(0, 80) : '');
    try { return ('{' + Object.keys(v).slice(0, 12).join(', ') + '} ' + JSON.stringify(v)).slice(0, 100); } catch (e) { return '{' + Object.keys(v).slice(0, 12).join(', ') + '}'; }
  }
  // 点到的是译文 <font> 时，换成外面那个真正的页面元素
  const outOfFont = e => { let f = e && e.closest('font'); while (f && f.parentElement && f.parentElement.closest('font')) f = f.parentElement.closest('font'); return f ? f.parentElement : e; };
  function probeEl(label, el) {
    el = el && outOfFont(el);
    if (!el) return console.log('[BD探查]', label, '没找到元素');
    console.log('[BD探查]', label, '元素:', el, '| 页面显示:', (el.innerText || '').slice(0, 100));
    let f = fiberOf(el);
    if (!f) return console.log('[BD探查]', label, '这个元素上没有 React 数据');
    for (let i = 0; f && i < 10; f = f.return, i++) {
      const p = f.memoizedProps;
      const name = typeof f.type === 'string' ? f.type : f.type?.displayName || f.type?.name || '(匿名组件)';
      const rows = {};
      if (p && typeof p === 'object') for (const k of Object.keys(p).slice(0, 30)) rows[k] = probeValue(p[k]);
      console.log(`[BD探查] ${label} 第${i}层 ${name}`, rows);
    }
  }
  window.__bdProbe = (msgEl, nameEl) => {
    const root = document.querySelector('[data-bd-msgroot]');
    let msg = msgEl;
    if (!msg && root) {
      const texts = [...root.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim() || e.nodeName === 'FONT' && outerFont(e));
      const last = texts[texts.length - 1];
      msg = last || null;
    }
    probeEl('消息气泡', msg || null);
    probeEl('会话名字', nameEl || document.querySelector(SELECTORS.name));
    probeEl('聊天顶栏名字', [...(document.querySelector(SELECTORS.header)?.querySelectorAll('*') || [])].find(e => e.children.length === 0 && e.textContent.trim()) || null);
    return '探查完成：请把上面 [BD探查] 开头的几行截图发回来';
  };
  window.addEventListener('message', async event => {
    if (event.source !== window || event.origin !== location.origin || event.data?.type !== 'BD_READ_MESSAGES') return;
    const root = document.querySelector('[data-bd-msgroot]');
    const res = root ? await readMessages(root) : { filled: 0, missing: 0 };
    window.postMessage({ type: 'BD_READ_MESSAGES_RESULT', ok: true, requestId: event.data.requestId, ...res }, location.origin);
  });
  function makeReactEvent(el, type='click', options={}) {
    const rect=el?.getBoundingClientRect?.()||{left:0,top:0,width:0,height:0};
    const keyboard=/key/.test(type),key=options.key||'',keyCode=options.keyCode||0;
    const init={bubbles:true,cancelable:true,view:window,button:0,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2,...options};
    const nativeEvent=keyboard?new KeyboardEvent(type,{...init,key}):new MouseEvent(type,init);
    if(keyboard)for(const k of ['keyCode','which'])try{Object.defineProperty(nativeEvent,k,{value:keyCode});}catch(_){}
    return {persist(){},preventDefault(){nativeEvent.preventDefault();},stopPropagation(){nativeEvent.stopPropagation();},
      isDefaultPrevented(){return false;},isPropagationStopped(){return false;},nativeEvent,type,
      target:options.target||el,currentTarget:el,key,keyCode,which:keyCode,code:options.code||'',charCode:keyCode,
      button:0,clientX:init.clientX,clientY:init.clientY,isComposing:false};
  }
  function callReact(fn,el,type='click',options={}) {
    try {
      const value=fn(makeReactEvent(el,type,options));
      if(value&&typeof value.catch==='function')value.catch(error=>console.log('[BD React] 异步回调失败:',type,error.message));
      return {ok:true,value};
    }catch(error){console.log('[BD React] 回调失败，尝试备用方式:',type,error.message);return {ok:false,error};}
  }
  function reactClick(el) {
    const chain=[];
    for(let n=el;n&&chain.length<10;n=n.parentElement)chain.push(n);
    for(const eventName of ['onClick','onMouseDown'])for(const n of chain)for(const p of props(n)){
      if(typeof p?.[eventName]!=='function')continue;
      if(callReact(p[eventName],n,eventName==='onClick'?'click':'mousedown').ok)return true;
    }
    throw new Error('未找到可用 React onClick/onMouseDown');
  }
  async function waitFor(check,timeout,reason){
    const deadline=Date.now()+timeout,signal=operationSignal;
    while(true){
      if(signal?.aborted)throw new Error('操作已取消');
      const value=check();if(value)return value;
      if(Date.now()>=deadline)throw new Error(reason||'等待超时');
      await delay(Math.min(150,Math.max(1,deadline-Date.now())));
    }
  }
  const listFor = input => input&&[...document.querySelectorAll(SELECTORS.list)].find(n => n.contains(input));
  const cardNames = card => [...card.querySelectorAll('[class*="uname-"], [class*="nickname"], [class*="nickName"], [class*="userName"]')].flatMap(el => [origText(el).trim(), el.textContent.trim()]).filter((v, i, a) => v && a.indexOf(v) === i);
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
  const delay = ms => new Promise((resolve,reject)=>{const signal=operationSignal;if(signal?.aborted)return reject(new Error('操作已取消'));const cancel=()=>{clearTimeout(timer);reject(new Error('操作已取消'));};const timer=setTimeout(()=>{signal?.removeEventListener('abort',cancel);resolve();},ms);signal?.addEventListener('abort',cancel,{once:true});});
  const searchInput = () => {
    for(const list of document.querySelectorAll(SELECTORS.list)){
      const input=[...list.querySelectorAll(SELECTORS.search+',input[type="search"],input[type="text"],input:not([type])')].find(el=>visible(el)&&!el.disabled&&!el.closest('#workbench-container,[class*="chatRoom-"]'));
      if(input)return input;
    }
    return null;
  };
  function contactDiagnostics(started=Date.now()){
    const input=searchInput(),list=listFor(input);
    return {placeholder:input?.getAttribute('placeholder')||'',region:list?String(list.className):'未找到左侧会话列表',inputValue:input?.value||'',elapsedMs:Date.now()-started,names:resultCards(input).map(cardNames)};
  }
  function setSearch(name,dispatch=true){
    const input=searchInput();if(!input)throw new Error('未找到左侧会话搜索框');
    input.focus();const previous=input.value;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,name);
    input._valueTracker?.setValue(previous);
    if(dispatch)input.dispatchEvent(new Event('input',{bubbles:true}));
    console.log('[BD点击] 左侧会话搜索框',{...contactDiagnostics(),hasFocus:document.hasFocus(),visibility:document.visibilityState});
    return input;
  }
  const contactNames=()=>JSON.stringify(resultCards(searchInput()).map(cardNames));
  async function triggerContactSearch(name){
    const before=contactNames(),hadExact=matchesFor(searchInput(),name).length>0,started=Date.now();let winner='';
    const effective=()=>searchInput()?.value===name&&(contactNames()!==before||matchesFor(searchInput(),name).length>0&&(!hadExact||resultCards(searchInput()).length===1));
    const check=()=>waitFor(effective,1500,'搜索未生效').then(()=>true,()=>false);
    const ways=[
      ['input事件',async()=>setSearch(name)],
      ['React onChange',async()=>{const input=setSearch(name,false);let tried=false;for(const prop of props(input))if(typeof prop?.onChange==='function'){tried=true;callReact(prop.onChange,input,'change');}if(!tried)throw new Error('输入框没有React onChange');}],
      ['回车',async()=>{const input=setSearch(name,false);for(const type of ['keydown','keypress','keyup']){const event=new KeyboardEvent(type,{key:'Enter',code:'Enter',bubbles:true,cancelable:true});for(const key of ['keyCode','which'])Object.defineProperty(event,key,{value:13});input.dispatchEvent(event);}}],
      ['清空后逐字输入',async()=>{const empty=setSearch('');for(const prop of props(empty))if(typeof prop?.onChange==='function')callReact(prop.onChange,empty,'change');await delay(100);let value='';for(const char of name){value+=char;const input=setSearch(value);for(const prop of props(input))if(typeof prop?.onChange==='function')callReact(prop.onChange,input,'change');await delay(60);}}]
    ];
    for(const [method,run]of ways){let error='';try{guardOperation();await run();}catch(e){error=e.message;}
      const ok=await check();console.log('[BD点击] 搜索触发',{name,method,effective:ok,listChanged:contactNames()!==before,exactMatched:matchesFor(searchInput(),name).length,cardCount:resultCards(searchInput()).length,error,hasFocus:document.hasFocus(),visibility:document.visibilityState,...contactDiagnostics(started)});
      if(ok){winner=method;break;}
    }
    if(!winner){const names=resultCards(searchInput()).map(cardNames);throw new Error(names.length?'搜索未生效：搜索到 '+names.map(x=>x.join('/')).join('、'):'未找到该达人的会话');}
    return winner;
  }
  async function confirmContactHeader(name){
    if(!topBarText()){console.log('[BD点击] 顶栏为空，等待2秒',name);await delay(2000);}
    try{await waitFor(()=>switchedTo(name),6000,'调用 React 后聊天顶栏未切换');}
    catch(error){if(!topBarText()){console.log('[BD点击] 顶栏仍为空，再等待2秒',name);await delay(2000);}if(!switchedTo(name))throw error;}
  }
  const avatarLoaded = card => { const img = card?.querySelector('img'); return !!img && img.complete && img.naturalWidth > 0; };
  async function readyContact(name) {
    const started=Date.now();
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
        if (avatarCard !== card) { avatarCard = card; if(!avatarSince)avatarSince = Date.now(); lastChange = Date.now(); }
        const stable = Date.now() - lastChange >= 500;
        return ((stable && avatarLoaded(card)) || Date.now() - avatarSince >= 3000) ? { card, stable, avatar: avatarLoaded(card) } : false;
      }, 8000, '搜索结果就绪超时');
    } catch (error) {
      const cards = resultCards(searchInput());
      console.log('[BD点击] 搜索诊断', { ...contactDiagnostics(started),卡片数量: cards.length, 名字: cards.map(cardNames), 头像已加载: cards.map(avatarLoaded), 列表已稳定: Date.now()-lastChange >= 500 });
      if (!cards.length) throw new Error('未找到该达人的会话');
      if (!matchesFor(searchInput(), name).length) throw new Error('搜索结果名字不一致：搜索到 ' + cards.map(card=>cardNames(card).join(' / ')).join('、'));
      throw error;
    } finally { observer.disconnect(); }
  }
  // 比较文字时去掉所有空白、忽略大小写：网页翻译会把文字套进 <font>、改动空格
  const nospace = s => String(s || '').replace(/\s+/g, '').toLowerCase();
  // 元素的原文：被网页翻译换成 <font> 的部分，换回 data-bd-orig 里记下的原文
  function origText(el) {
    if (!el) return '';
    if (el.nodeType === 3) return el.nodeValue;
    if (el.nodeType !== 1) return '';
    if (el.hasAttribute(ORIG)) return el.getAttribute(ORIG);
    const up = el.parentElement?.closest(`[${ORIG}]`);
    if (up) return up.getAttribute(ORIG);
    if (el.getElementsByTagName('font').length) { const rt = reactText(el); if (rt != null) return rt; } // 装插件前就翻译了：React 数据里是原文
    if (!el.querySelector(`[${ORIG}]`)) return el.textContent;
    let s = '';
    for (const c of el.childNodes) s += origText(c);
    return s;
  }
  const sameName = (el, name) => nospace(origText(el)) === nospace(name) || nospace(el.textContent) === nospace(name);
  const switchedTo = name => [...document.querySelectorAll(SELECTORS.header)].some(header => visible(header) &&
    [header,...header.querySelectorAll('*')].some(el => nospace(origText(el))===nospace(name)));
  const topBarText = () => [...document.querySelectorAll(SELECTORS.header)].filter(visible).map(h => origText(h).replace(/\s+/g, ' ').trim()).join(' / ').slice(0, 80);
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
      if(!callReact(handler,link,'click').ok)link.click();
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
  // 聊天输入框：邀请试填（BD_INVITE_DRY）和推荐回复填入（BD_FILL_REPLY）共用。只写入，绝不点发送、不模拟回车
  const EDITOR = '[class*="chatRoom-"] textarea, [class*="chatRoom-"] input, [class*="chatRoom-"] [contenteditable="true"]';
  const currentEditor = () => [...document.querySelectorAll(EDITOR)].find(el => visible(el) && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.getAttribute('placeholder')?.includes('消息')));
  const displayed = el => el?.isContentEditable ? el.innerText : el?.value;
  const flat = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  // 返回填写方式（日志用）
  function fill(value) {
    const el = currentEditor();
    if (!el) throw new Error('聊天输入框已消失');
    el.focus();
    if (el.isContentEditable) {
      const range = document.createRange(); range.selectNodeContents(el);
      const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
      const inserted = value ? document.execCommand('insertText', false, value) : document.execCommand('delete', false);
      if (!inserted && (displayed(el) || '') !== value) throw new Error('富文本编辑器拒绝输入');
      return 'execCommand insertText';
    }
    setNativeValue(el, value);
    return '原生value setter + input';
  }
  // textarea / input：原生 value setter + input 事件 + 输入框 __reactProps$ 上的 onChange
  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    const handler = props(el).find(p => typeof p?.onChange === 'function')?.onChange;
    if (handler) callReact(handler,el,'change');
  }
  const editorUsable = el => !!el && !el.disabled && !el.readOnly && el.getAttribute('aria-disabled') !== 'true';
  // 输入框旁边的「发送」按钮；可用 = 没有 disabled、不是灰色、能点
  function sendButton() {
    const room = currentEditor()?.closest('[class*="chatRoom-"]');
    return room && [...room.querySelectorAll('button, [role="button"]')].find(el => visible(el) && /^(发送|Send)$/i.test(el.textContent.trim()));
  }
  function sendEnabled() {
    const button = sendButton();
    if (!button) return false;
    const room = button.closest('[class*="chatRoom-"]');
    for (let el = button; el && el !== room; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (el.disabled || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' ||
          /disabled/i.test(String(el.className)) || style.pointerEvents === 'none' || style.cursor === 'not-allowed' || Number(style.opacity) < 0.6) return false;
    }
    return true;
  }
  // 发送按钮状态（日志用）：disabled 属性、class 里有没有 disabled、颜色、透明度
  function buttonState() {
    const b = sendButton();
    if (!b) return '没找到发送按钮';
    const cs = getComputedStyle(b);
    return `disabled属性=${b.disabled || b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true'} ` +
      `class含disabled=${/disabled/i.test(String(b.className))} 颜色=${cs.color} 背景=${cs.backgroundColor} 透明度=${cs.opacity} ` +
      `cursor=${cs.cursor} → ${sendEnabled() ? '可用' : '不可用'}`;
  }
  // 页面内部状态没跟上输入内容（按钮还是灰的）：清空后重新输入一次，再在末尾输入一个空格并删掉，促使编辑器更新
  async function resyncEditor(text) {
    fill('');
    await delay(120);
    fill(text);
    const el = currentEditor();
    if (!el) throw new Error('聊天输入框已消失');
    el.focus();
    if (el.isContentEditable) {
      const range = document.createRange(); range.selectNodeContents(el); range.collapse(false);
      const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
      document.execCommand('insertText', false, ' ');
      document.execCommand('delete', false);
    } else {
      setNativeValue(el, text + ' ');
      setNativeValue(el, text);
    }
  }
  // 在输入框上派发回车（keydown / keypress / keyup）。keyCode 在构造参数里会被忽略，所以单独补上
  function pressEnter(el) {
    for (const type of ['keydown', 'keypress', 'keyup']) {
      const e = new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, charCode: type === 'keypress' ? 13 : 0, bubbles: true, cancelable: true });
      for (const k of ['keyCode', 'which']) Object.defineProperty(e, k, { get: () => 13 });
      el.dispatchEvent(e);
    }
  }
  // 聊天记录区的全部文字（判断点击后有没有发出去）
  function chatText() {
    const room = currentEditor()?.closest('[class*="chatRoom-"]');
    const history = room?.querySelector('.chatd-scrollView-content') || room?.querySelector('.chatd-scrollView');
    return flat(history ? history.innerText : '');
  }
  // ---------------- 发海报 / 发商品（0.9.6）----------------
  // 真实后台的结构还没逐个核对过：下面的查找都尽量宽松，每一步都打印日志，方便对照真实页面修正
  const chatRoom = () => currentEditor()?.closest('[class*="chatRoom-"]') || document.querySelector('[class*="chatRoom-"]');
  const historyBox = () => { const room = chatRoom(); return room?.querySelector('.chatd-scrollView-content') || room?.querySelector('.chatd-scrollView'); };
  const rightPanel = () => document.querySelector('#workbench-container');
  const zw = s => String(s || '').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, ''); // 看不见的零宽字符
  const leafText = el => zw(el.textContent || '').replace(/\s+/g, ' ').trim();
  const leaves = (root, re) => [...(root || document).querySelectorAll('*')].filter(el => visible(el) && ![...el.children].some(c => re.test(leafText(c))) && re.test(leafText(el)));
  function clickEl(el) { // 普通点击；没反应的组件再用 React 方式
    el.click();
    try { reactClick(el); } catch (e) { /* 没有 React 处理函数：普通点击已经够了 */ }
  }
  // 输入区（聊天记录下方）里出现的图片预览：输入区里新的 <img>（不在聊天记录里）
  function composerImages() {
    const room = chatRoom(), hist = historyBox();
    if (!room) return [];
    // 粘贴 / 选择的图片预览几乎都是 blob: 或 data: 地址；工具栏图标不是，不会被当成草稿
    return [...room.querySelectorAll('img')].filter(img => visible(img) && !(hist && hist.contains(img)) && !img.closest('[class*="chatRoomTopBar-"]') &&
      /^(blob|data):/.test(img.currentSrc || img.src || '') && img.getBoundingClientRect().width >= 16);
  }
  const historyImageCount = () => [...(historyBox()?.querySelectorAll('img') || [])].filter(img => img.getBoundingClientRect().width >= 60).length;
  async function dataUrlFile(dataUrl,name,type){
    guardOperation();const file=await BDC_IMAGE.prepare(dataUrl,name,type);guardOperation();return file;
  }
  // 把图片放进输入框：先粘贴（不会打开系统的文件选择窗口），不行再找聊天区里的 input[type=file]
  async function putImage(file, before) {
    const editor = currentEditor();
    const dt = new DataTransfer(); dt.items.add(file);
    editor.focus();
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
    editor.dispatchEvent(ev);
    const got = () => !!imageDialog() || composerImages().length > before;
    if (await waitFor(got, 3000, '').then(() => true, () => false)) return '粘贴';
    guardOperation();
    const input = chatRoom()?.querySelector('input[type="file"]');
    if (!input) return ev.defaultPrevented ? '粘贴（等待预览）' : '';
    const dt2 = new DataTransfer(); dt2.items.add(file);
    input.files = dt2.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const handler = props(input).find(p => typeof p?.onChange === 'function')?.onChange;
    if (handler && !(await waitFor(got, 800, '').then(() => true, () => false))) callReact(handler,input,'change');
    return '文件框';
  }
  // 删除输入区里的图片预览：找预览旁边的 × / 删除按钮
  function removePreview(img) {
    for (let box = img.parentElement, k = 0; box && k < 4; box = box.parentElement, k++) {
      const btn = [...box.querySelectorAll('*')].find(el => el !== img && visible(el) &&
        (/close|delete|remove|clear/i.test(String(el.className) + ' ' + (el.getAttribute('aria-label') || '')) || /^[×✕✖xX]$/.test(leafText(el)) || /^(删除|移除)$/.test(leafText(el))));
      if (btn) { clickEl(btn); return true; }
    }
    return false;
  }
  // Read product IDs from rendered textContent, including IDs split across child spans.
  const ID_LINE = /ID[:：]\s*(\d{10,})/;
  const productIdsIn = text => [...zw(text).matchAll(new RegExp(ID_LINE.source,'g'))].map(m=>m[1]);
  function productElementShown(el) {
    for(let n=el;n;n=n.parentElement){
      const style=getComputedStyle(n);
      if(n.getAttribute('aria-hidden')==='true'||style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)return false;
    }
    return true;
  }
  function productRenderedText(el, cache = new WeakMap()) {
    if(!el)return '';
    if(cache.has(el))return cache.get(el);
    if(el.nodeType===3)return el.textContent||'';
    if(el.nodeType!==1)return '';
    if(el.matches('input,textarea,script,style')||el.getAttribute('aria-hidden')==='true')return '';
    const style=getComputedStyle(el);
    if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)return '';
    const text=[...el.childNodes].map(child=>productRenderedText(child,cache)).join('');cache.set(el,text);return text;
  }
  function productResults(scope) {
    const panel=scope||currentProductPane();if(!panel)return [];
    const out=[],cache=new WeakMap(),text=el=>productRenderedText(el,cache);
    for(const el of [panel,...panel.querySelectorAll('*')]){
      if(!ID_LINE.test(zw(el.textContent))||!productElementShown(el))continue;
      for(const id of new Set(productIdsIn(text(el)))){
        if([...el.children].some(child=>productIdsIn(text(child)).includes(id)))continue;
        let box=el;
        while(box.parentElement&&box.parentElement!==panel&&productIdsIn(text(box.parentElement)).length===1)box=box.parentElement;
        const lines=zw(box.innerText||text(box)).split('\n').map(t=>t.trim()).filter(t=>t&&!ID_LINE.test(t)&&!/^[\d.,]+$|库存|stock|销量|sold|佣金|commission/i.test(t));
        const title=lines.sort((a,b)=>b.length-a.length)[0]||'';
        if(!out.some(o=>o.box===box&&o.id===id))out.push({box,id,title,idElement:el});
      }
    }
    return out;
  }
  // ---- 切换右侧分页（0.9.8）：点对元素、一种一种地点、点完核对真的切过去了 ----
  // 真实页面只点「商品」文字节点不生效：要点外层的分页元素，或者走 React 的点击处理
  const TAB_TYPE_RE = /^(ID|名称|商品名称|Name|Product name|Title)$/i;
  const ON_CLASS = /(^|[\s_-])(active|selected|checked)($|[\s_-])/i;
  const describe = el => el ? `<${el.tagName.toLowerCase()}${el.getAttribute('role') ? ' role=' + el.getAttribute('role') : ''} class="${String(el.getAttribute('class') || '').slice(0, 50)}">` : '（无）'; // svg 的 className 不是字符串，用 getAttribute
  // 商品分页的搜索框：只要旁边（左边）有「ID / 名称」搜索方式标签的输入框
  function productSearchInput(scope) {
    const panel = scope || rightPanel();
    if (!panel) return null;
    for (const input of panel.querySelectorAll('input:not([type]), input[type="text"], input[type="search"]')) {
      if (!visible(input)) continue;
      const ir = input.getBoundingClientRect();
      for (let box = input.parentElement, k = 0; box && box !== panel && k < 4; box = box.parentElement, k++) {
        const label = [...box.querySelectorAll('*')].find(el => visible(el) && !el.contains(input) && TAB_TYPE_RE.test(leafText(el)) &&
          ![...el.children].some(c => TAB_TYPE_RE.test(leafText(c))) && el.getBoundingClientRect().right <= ir.left + 8);
        if (label) return input;
      }
    }
    return null;
  }
  // 个人主页的资料卡：头像下面出现了达人名字
  function profileShowsName(name, scope) {
    const panel = scope || rightPanel();
    if (!panel || !name) return false;
    const want = nospace(name);
    const avatars = [...panel.querySelectorAll('img')].filter(img => { const r = img.getBoundingClientRect(); return visible(img) && r.width >= 48 && r.width <= 160 && Math.abs(r.width - r.height) <= 6; });
    return avatars.some(av => {
      const a = av.getBoundingClientRect();
      return leaves(panel, /\S/).some(el => nospace(el.textContent) === want && el.getBoundingClientRect().top >= a.bottom - 2 && el.getBoundingClientRect().top - a.bottom < 120);
    });
  }
  // ---- 右侧这一排分页（0.9.9）：以「个人主页」core-tabs 分页为锚点，在它的兄弟分页里找「商品」----
  // 页面别处还有另一个 pulse-tabs 组件也写着「商品」，不能在整个右侧面板里按文字找
  const PROFILE_TEXT = /^(个人主页|profile)/i, PRODUCT_TEXT = /^(商品|products?)/i;
  function coreTabs() {
    const panel = rightPanel();
    if (!panel) return null;
    const tabs = [...panel.querySelectorAll('[role="tab"]')].filter(visible);
    const profile = tabs.find(t => /core-tabs-header-title/.test(String(t.className)) && PROFILE_TEXT.test(nospace(t.textContent))) ||
      tabs.find(t => PROFILE_TEXT.test(nospace(t.textContent)) && nospace(t.textContent).length <= 8);
    if (!profile) return { panel, tabs, profile: null, list: [], product: null, content: null };
    let list = [...profile.parentElement.children].filter(el => el.getAttribute('role') === 'tab');
    if (list.length < 2) list = [...(profile.closest('[role="tablist"]') || profile.parentElement.parentElement || profile.parentElement).querySelectorAll('[role="tab"]')];
    const product = list.find(t => t !== profile && PRODUCT_TEXT.test(nospace(t.textContent))) || null;
    // 这一组 core-tabs 的内容区：往上找到包含 core-tabs-content 的祖先
    let root = profile.parentElement, content = null;
    for (let k = 0; root && root !== panel.parentElement && k < 8 && !content; root = root.parentElement, k++) content = root.querySelector('[class*="core-tabs-content"]');
    return { panel, tabs, profile, list, product, content: content || panel };
  }
  // 0.9.12：分页对应的 tabpanel（aria-labelledby = tab 的 id，或 tab 的 aria-controls）。
  // 这个组件把没显示的分页也渲染着（挪到旁边），尺寸检查会当成「可见」，所以要看 aria-hidden 和是否落在右侧面板里
  function activePane(tab) {
    if (!tab) return null;
    const id = tab.id, ctl = tab.getAttribute('aria-controls');
    let pane = (id && document.querySelector(`[role="tabpanel"][aria-labelledby="${CSS.escape(id)}"]`)) || (ctl && document.getElementById(ctl)) || null;
    if (!pane) { // 没有 id：按 tab 在这一排里的位置对应第几个 tabpanel
      const ct = coreTabs();
      const panes = ct && ct.content ? [...ct.content.querySelectorAll('[role="tabpanel"]')] : [];
      pane = panes[ct ? ct.list.indexOf(tab) : -1] || null;
    }
    return pane;
  }
  function paneShown(pane) {
    if (!pane || pane.getAttribute('aria-hidden') === 'true' || !visible(pane)) return false;
    const r = pane.getBoundingClientRect(), pr = (rightPanel() || document.body).getBoundingClientRect();
    return Math.min(r.right, pr.right) - Math.max(r.left, pr.left) >= Math.min(40, r.width / 2); // 真的落在右侧面板里
  }
  const tabOn = tab => !!tab && (tab.getAttribute('aria-selected') === 'true' || /core-tabs-header-title-active/.test(String(tab.className)) || ON_CLASS.test(String(tab.className)));
  // Product search is scoped to the currently visible product pane, freshly queried every time.
  const productDelay = ms => delay(ms);
  function currentProductPane() {
    const tab = coreTabs()?.product, pane = tab && activePane(tab);
    return tabOn(tab) && paneShown(pane) ? pane : null;
  }
  function productVisible(el, pane) {
    if (!el || !pane || !pane.contains(el) || !visible(el)) return false;
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || n.getAttribute('aria-hidden') === 'true') return false;
    }
    const r = el.getBoundingClientRect(), p = pane.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && Math.min(r.right,p.right,window.innerWidth) > Math.max(r.left,p.left,0) &&
      Math.min(r.bottom,p.bottom,window.innerHeight) > Math.max(r.top,p.top,0);
  }
  function visibleProductResults() {
    const pane=currentProductPane();return pane?productResults(pane):[];
  }
  function visibleProductIds() {
    const pane=currentProductPane();return pane?[...new Set(productIdsIn(productRenderedText(pane)))]:[];
  }
  function productTabInfo() {
    const tab=coreTabs()?.product;if(!tab)return {pagination:'',count:''};
    const texts=[tab.textContent||'',tab.getAttribute('aria-label')||''];
    // Some core-tabs put the count badge next to the title, outside the title span.
    let parent=tab.parentElement;
    for(let i=0;parent&&i<2;i++,parent=parent.parentElement)texts.push(parent.textContent||'');
    for(const text of texts){const m=zw(text).match(/(?:商品|products?)\s*(\d+)/i);if(m)return {pagination:m[0].replace(/\s+/g,''),count:m[1]};}
    return {pagination:tab.textContent?.trim()||'',count:''};
  }
  function productSearchBox(input, pane) {
    for (let n=input?.parentElement,k=0;n&&n!==pane&&k<4;n=n.parentElement,k++) {
      if ([...n.querySelectorAll('*')].some(el=>!el.contains(input)&&TAB_TYPE_RE.test(leafText(el)))) return n;
    }
    return input?.parentElement || pane;
  }
  function productSearchDiagnostics() {
    const pane=currentProductPane(),input=pane&&productSearchInput(pane),box=productSearchBox(input,pane);
    const label=input&&box&&[...box.querySelectorAll('*')].find(el=>productVisible(el,pane)&&!el.contains(input)&&TAB_TYPE_RE.test(leafText(el))&&el.getBoundingClientRect().right<=input.getBoundingClientRect().left+8);
    return {inputValue:input?.value??'（未找到）',searchMode:label?leafText(label):'（未找到）',...productTabInfo(),ids:visibleProductIds(),paneClass:pane?String(pane.className):'（未找到）',textLength:pane?.textContent?.length||0};
  }
  async function writeProductSearch(value, name) {
    for (let attempt=1;attempt<=3;attempt++) {
      const pane=currentProductPane(),input=pane&&productSearchInput(pane);
      if (input) {
        input.focus();input.select();setNativeValue(input,value);
        input.dispatchEvent(new Event('change',{bubbles:true}));
      }
      await productDelay(100);
      const fresh=currentProductPane(),actual=fresh&&productSearchInput(fresh);
      console.log('[BD商品]',name,'| 填写第'+attempt+'次 | 预期:',value,'| 实际:',actual?.value??'未找到');
      if(actual&&actual.value===value)return actual;
    }
    throw new Error(value?'商品 ID 没填进搜索框（重填3次失败）':'商品搜索框无法清空（重试3次失败）');
  }
  function productSearchIcon() {
    const pane=currentProductPane(),input=pane&&productSearchInput(pane);
    if(!input)return null;
    const box=productSearchBox(input,pane);
    const icon=[...box.querySelectorAll('svg, [class*="search"], [class*="Search"], [class*="suffix"], [class*="icon"]')]
      .filter(el=>!el.contains(input)&&visible(el)&&productElementShown(el))
      .sort((a,b)=>b.getBoundingClientRect().left-a.getBoundingClientRect().left)[0];
    return icon&&(icon.closest('button, [role="button"]')||icon);
  }
  function productInputAt(depth) {
    const pane=currentProductPane(),input=pane&&productSearchInput(pane);
    let owner=input;for(let i=0;owner&&i<depth;i++)owner=owner.parentElement;
    return {input,owner};
  }
  function productSearchWays(name) {
    const ways=[];
    for(const handler of ['onPressEnter','onSearch','onKeyDown','onKeyPress']){
      let available=false;const seen=new Set();
      for(let depth=0;depth<=3;depth++){
        const {owner}=productInputAt(depth);
        const fn=owner&&props(owner).find(p=>typeof p?.[handler]==='function')?.[handler];
        if(!fn||seen.has(fn))continue;
        available=true;seen.add(fn);
        ways.push({label:`React ${handler}（上 ${depth} 层）`,run:()=>{
          const fresh=productInputAt(depth),callback=fresh.owner&&props(fresh.owner).find(p=>typeof p?.[handler]==='function')?.[handler];
          if(!fresh.input||!callback)throw new Error('输入框或 React 回调已改变');
          fresh.input.focus();
          const called=callReact(callback,fresh.input,handler==='onKeyPress'?'keypress':'keydown',{target:fresh.input,key:'Enter',code:'Enter',keyCode:13});
          if(!called.ok)throw called.error;
          const pending=called.value;
          if(pending&&typeof pending.catch==='function')pending.catch(error=>console.log('[BD商品]',name,'| React 异步回调错误:',handler,error.message));
        }});
      }
      if(!available)ways.push({label:'React '+handler,missing:'输入框及上3层未找到可用回调（或同一函数已列入）'});
    }
    ways.push({label:'模拟 Enter（强制 keyCode/which=13）',run:()=>{
      const {input}=productInputAt(0);if(!input)throw new Error('未找到商品搜索框');input.focus();pressEnter(input);
    }});
    ways.push({label:'放大镜 React onClick/onMouseDown',run:()=>{
      const icon=productSearchIcon();if(!icon)throw new Error('商品搜索放大镜未找到');reactClick(icon);
    }});
    ways.push({label:'放大镜完整鼠标事件',run:()=>{
      const icon=productSearchIcon();if(!icon)throw new Error('商品搜索放大镜未找到');
      const r=icon.getBoundingClientRect(),o={bubbles:true,cancelable:true,view:window,clientX:r.left+r.width/2,clientY:r.top+r.height/2,button:0};
      for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])icon.dispatchEvent(type.startsWith('pointer')?new PointerEvent(type,{...o,pointerType:'mouse'}):new MouseEvent(type,o));
    }});
    return ways;
  }
  async function waitProductId(id, timeout=8000) {
    const deadline=Date.now()+timeout;
    while(true){
      const input=currentProductPane()&&productSearchInput(currentProductPane());
      if(input?.value===id&&visibleProductIds().includes(id)){
        const hits=visibleProductResults().filter(r=>r.id===id);
        if(hits.length>1)throw new Error('同一商品 ID 出现多个可见结果');
        if(hits.length)return hits[0];
      }
      if(Date.now()>=deadline)return null;
      await productDelay(Math.min(500,deadline-Date.now()));
    }
  }
  async function searchProductById(id,name) {
    await writeProductSearch(id,name);
    console.log('[BD商品]',name,'| 触发前:',productSearchDiagnostics());
    let result=null,winner='';const attempts=[];
    for(const way of productSearchWays(name)){
      if(result||way.missing){
        const record={method:way.label,tried:false,reason:result?'前序方式已匹配目标 ID':way.missing};attempts.push(record);
        console.log('[BD商品]',name,'| 触发方式:',record);continue;
      }
      let error='';try{way.run();}catch(e){error=e.message;}
      result=await waitProductId(id,3000);
      const record={method:way.label,tried:true,matched:!!result,error,...productSearchDiagnostics()};attempts.push(record);
      console.log('[BD商品]',name,'| 触发方式:',record);
      if(result)winner=way.label;
    }
    console.log('[BD商品]',name,'| 搜索结束 | 生效方式:',winner||'无','| 触发后:',productSearchDiagnostics(),'| 各方式:',attempts);
    if(!result)throw new Error('商品 ID 搜不到（所有可用方式各等待3秒后仍未出现目标 ID）');
    result.searchMethod=winner;
    return result;
  }
  async function cleanupProductSearch(name) {
    // Best effort only: never submit an empty query or wait for a scrolling list to settle.
    try {
      if(currentProductPane()){
        const input=await writeProductSearch('',name);input.blur();
        console.log('[BD商品]',name,'| 清理：搜索框已清空（不触发搜索）');
      }
    }catch(error){console.log('[BD商品]',name,'| 清理警告（不影响步骤结果）：',error.message);}
    try {
      const sw=await switchTab('profile','个人主页',scope=>profileShowsName(name,scope),name);
      if(!sw.ok)throw new Error('没切换回个人主页');
      console.log('[BD商品]',name,'| 清理：已切回个人主页');
    }catch(error){console.log('[BD商品]',name,'| 清理警告（不影响步骤结果）：',error.message);}
  }
  const tabDesc = tab => `「${tab.textContent.replace(/\s+/g, '')}」${describe(tab)}`;
  // 依次试 4 种点击，每次只用一种，点完等 1 秒核对；ready(content) = 这一组分页的内容区里已经出现了对应内容
  async function switchTab(which, label, ready, who) {
    const ct = coreTabs();
    const tabEl = ct && (which === 'product' ? ct.product : ct.profile);
    const head = ct && ct.profile ? `个人主页 tab ${describe(ct.profile)} | 兄弟 tab：${ct.list.map(tabDesc).join('、') || '（无）'}` : '没找到 core-tabs 的「个人主页」分页';
    if (!tabEl) { console.log('[BD邀请]', who, `| 打开${label}分页: ${head} | 结果: 没找到「${label}」分页`); return { ok: false }; }
    const textEl = [...tabEl.querySelectorAll('*')].reverse().find(el => el.textContent.trim()) || tabEl;
    const okNow = () => tabOn(tabEl) && ready(coreTabs().content);
    const notes = [];
    let used = '';
    if (okNow()) used = '本来就在这个分页';
    const fullClick = el => {
      const r = el.getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
      el.dispatchEvent(new PointerEvent('pointerdown', { ...o, pointerType: 'mouse' })); el.dispatchEvent(new MouseEvent('mousedown', o));
      el.dispatchEvent(new PointerEvent('pointerup', { ...o, pointerType: 'mouse' })); el.dispatchEvent(new MouseEvent('mouseup', o));
      el.dispatchEvent(new MouseEvent('click', o));
    };
    const ways = [
      ['分页元素 reactClick', () => reactClick(tabEl)],
      ['分页元素 click()', () => tabEl.click()],
      ['分页元素 完整鼠标事件', () => fullClick(tabEl)],
      ['文字节点 reactClick', () => reactClick(textEl)],
    ];
    for (const [name, run] of ways) {
      if (used) break;
      let err = '';
      try { run(); } catch (e) { err = e.message; }
      const ok = await waitFor(okNow, 1000, '').then(() => true, () => false);
      notes.push(`${name}${err ? '（' + err + '）' : ''} → 选中:${tabOn(tabEl) ? '是' : '否'} 内容:${ready(coreTabs().content) ? '是' : '否'}`);
      if (ok) used = name;
    }
    console.log('[BD邀请]', who, `| 打开${label}分页: ${head} | 点的是 ${tabDesc(tabEl)} |`, notes.join('；') || '-', '| 结果:', used ? '成功（' + used + '）' : '没切过去');
    return { ok: !!used, used, content: coreTabs().content, tab: tabEl };
  }
  const IMAGE_DIALOG_SELECTOR='.arco-modal, .arco-modal-wrapper, [role="dialog"]';
  const imageLabel=el=>[el?origText(el):'',el?.textContent||''].map(x=>x.replace(/\s+/g,''));
  function imageButton(dialog,kind){
    const names=kind==='confirm'?['确认','Confirm','ยืนยัน']:['取消','Cancel','ยกเลิก'];
    return dialog&&[...dialog.querySelectorAll('button,[role="button"]')].find(el=>visible(el)&&!el.disabled&&imageLabel(el).some(text=>names.some(n=>n.toLowerCase()===text.toLowerCase())));
  }
  function imageDialog(){
    const roots=[...document.querySelectorAll(IMAGE_DIALOG_SELECTOR)].filter(visible).filter(el=>{
      if(!imageButton(el,'confirm')||!imageButton(el,'cancel'))return false;
      return !!el.querySelector('img')||imageLabel(el).some(text=>/发送图片|Sendimage|Sendphoto|ส่งรูป/i.test(text));
    });
    // Select the innermost matching dialog, never unrelated document buttons.
    return roots.find(el=>!roots.some(other=>other!==el&&el.contains(other)))||null;
  }
  function posterMouse(el){
    if(!el)throw new Error('未找到图片弹窗按钮');
    const r=el.getBoundingClientRect(),o={bubbles:true,cancelable:true,view:window,button:0,clientX:r.left+r.width/2,clientY:r.top+r.height/2};
    for(const type of ['pointerdown','mousedown','pointerup','mouseup','click'])el.dispatchEvent(type.startsWith('pointer')?new PointerEvent(type,{...o,pointerType:'mouse'}):new MouseEvent(type,o));
  }
  const posterWays=[['完整鼠标事件',el=>posterMouse(el)],['click()',el=>el.click()],['reactClick',el=>reactClick(el)]];
  async function cancelImageDialog(name){
    for(const [method,run] of posterWays){
      const dialog=imageDialog();if(!dialog)return true;
      const button=imageButton(dialog,'cancel');let error='';
      try{if(!button)throw new Error('取消按钮未找到');run(button);}catch(e){error=e.message;}
      const closed=await waitFor(()=>!imageDialog(),1500,'').then(()=>true,()=>false);
      console.log('[BD海报]',name,'| 取消按钮:',button?imageLabel(button):'无','| 点击方式:',method,'| 已关闭:',closed,'| 错误:',error);
      if(closed)return true;
    }
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
    return waitFor(()=>!imageDialog(),1500,'').then(()=>true,()=>false);
  }
  async function sendPoster(m){
    console.log('[BD图片]',m.name,'| MAIN入口 | 试运行:',!!m.dry,'| imageKey:',m.imageKey);
    let clicked=false,method='',via='',owned=false;
    const extra=()=>({clicked,method,via});
    try{
      if(!switchedTo(m.name))throw new Error('聊天对象不一致');
      if(imageDialog())throw new Error('已有发送图片弹窗，请先手动关闭');
      const editor=currentEditor();if(!editorUsable(editor))throw new Error('聊天输入框不可用');
      if(flat(displayed(editor))||composerImages().length)throw new Error('输入框有草稿');
      const source=[...document.querySelectorAll('input[data-bd-file-key]')].find(el=>el.dataset.bdFileKey===m.imageKey),file=source?.files?.[0];if(!file)throw new Error('图片File读不到（key='+m.imageKey+'）');
      console.log('[BD图片]',m.name,'| File读取成功',file.size,'字节');const before=composerImages().length,histBefore=historyImageCount();
      guardOperation();console.log('[BD图片]',m.name,'| 粘贴开始',file.size);
      owned=true;via=await BDC_IMAGE.phase('粘贴',()=>putImage(file,before));console.log('[BD图片]',m.name,'| 粘贴结束',via,'| 弹窗出现:',!!imageDialog());
      if(!via)throw new Error('海报放不进输入框');
      await BDC_IMAGE.phase('等弹窗',()=>waitFor(()=>imageDialog()||composerImages().length>before,10000,'海报预览或弹窗没出现'));
      // Some versions first show a composer preview; open its send-image dialog without Enter.
      if(!imageDialog()){
        if(m.dry){
          const preview=composerImages().at(-1);if(preview)removePreview(preview);
          throw new Error('未出现发送图片弹窗（仅输入区预览），未执行发送');
        }
        for(const [label,run] of posterWays){
          if(imageDialog()||historyImageCount()>histBefore)break;
          const button=sendButton();if(!button||!sendEnabled())continue;
          clicked=true;try{run(button);}catch(e){console.log('[BD图片]',m.name,'| 打开弹窗:',label,e.message);}
          await waitFor(()=>imageDialog()||historyImageCount()>histBefore,1500,'').catch(()=>{});
        }
        if(!imageDialog()&&historyImageCount()>histBefore)return {ok:true,reason:'',extra:extra()};
      }
      console.log('[BD图片]',m.name,'| 弹窗出现:',!!imageDialog(),'| 确认按钮:',imageDialog()?imageLabel(imageButton(imageDialog(),'confirm')):'无');
      if(!imageDialog())throw new Error('发送图片弹窗未出现');
      if(m.dry){
        if(!await cancelImageDialog(m.name))throw new Error('试运行取消图片弹窗失败');
        method='试运行：弹窗已出现并取消';return {ok:true,reason:'',extra:extra()};
      }
      for(const [label,run] of posterWays){
        guardOperation();if(!switchedTo(m.name))throw new Error('确认图片前会话已切换');
        if(!imageDialog())break;
        const button=imageButton(imageDialog(),'confirm');let error='';
        try{if(!button)throw new Error('确认按钮未找到');clicked=true;await BDC_IMAGE.phase('点确认 '+label,async()=>run(button));}catch(e){error=e.message;}
        const ok=await BDC_IMAGE.phase('确认聊天新图片',()=>waitFor(()=>!imageDialog()&&historyImageCount()>histBefore,1500,'').then(()=>true,()=>false));
        console.log('[BD图片]',m.name,'| 确认按钮:',button?imageLabel(button):'无','| 点击方式:',label,'| 弹窗关闭:',!imageDialog(),'| 新图片:',historyImageCount()>histBefore,'| 成功:',ok,'| 错误:',error);
        method=label;if(ok)return {ok:true,reason:'',extra:extra()};
        // Dialog closed already: do not click any other send button or risk duplicate sends.
        if(!imageDialog())break;
      }
      throw new Error('图片发送未确认（需弹窗关闭且出现新图片消息）');
    }catch(error){
      let clean=true;
      if(owned){
        try{clean=await cancelImageDialog(m.name);}catch(cleanError){clean=false;console.log('[BD图片]',m.name,'| 取消异常:',cleanError.message);}
        for(const preview of composerImages())try{removePreview(preview);}catch(_){}
      }
      console.log('[BD图片]',m.name,'| 失败:',error.message,'| 清理弹窗:',clean);
      return {ok:false,reason:error.message+(clean?'':'；图片弹窗无法关闭，请手动关闭后继续'),extra:{...extra(),cleanupFailed:!clean}};
    }
  }
  async function resetInvite(name){
    const started=Date.now(),warnings=[];
    const stage=async(label,fn)=>{try{await fn();console.log('[BD复位]',name,'|',label,'| 完成');}catch(e){warnings.push(label+'：'+e.message);console.log('[BD复位]',name,'|',label,'| 警告:',e.message);}};
    await stage('关闭图片弹窗',async()=>{if(imageDialog()&&!await cancelImageDialog(name))throw new Error('图片弹窗无法关闭');});
    await stage('关闭其他浮层',async()=>{
      for(let i=0;i<3;i++){
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));
        await delay(100);
      }
    });
    await stage('焦点 blur',async()=>document.activeElement?.blur?.());
    await stage('清空右侧商品搜索',async()=>{
      const pane=currentProductPane();if(pane&&productSearchInput(pane))await writeProductSearch('',name);
    });
    await stage('切回个人主页',async()=>{
      if(!coreTabs())return;
      const result=await switchTab('profile','个人主页',pane=>!!pane&&paneShown(pane),name);
      if(!result.ok)throw new Error('未切回个人主页');
    });
    await stage('清空左侧会话搜索',async()=>setSearch(''));
    let signature='',stableSince=Date.now(),stable=false;
    await stage('等待会话列表稳定',async()=>{
      const deadline=Date.now()+5000;
      while(Date.now()<deadline){
        const input=searchInput();
        if(input&&listFor(input)){
          const cards=resultCards(input),next=JSON.stringify([cards.length,cards[0]?cardNames(cards[0]):[]]);
          if(next!==signature){signature=next;stableSince=Date.now();}
          else if(Date.now()-stableSince>=1000){stable=true;break;}
        }else stableSince=Date.now();
        await delay(100);
      }
      if(!stable)throw new Error('5秒内列表未稳定');
    });
    const blocked=!!imageDialog()||[...document.querySelectorAll('.arco-modal,[role="dialog"]')].some(visible);
    console.log('[BD复位]',name,'| 结束 | 列表稳定:',stable,'| 仍有弹窗:',blocked,'| 警告:',warnings,'| 用时:',Date.now()-started,'| 搜索框:',contactDiagnostics(started));
    return {blocked,warnings,stable};
  }
  BDC_IMAGE.onPhase=stage=>{if(operationId)window.postMessage({type:'BD_IMAGE_STAGE',requestId:operationId,stage},location.origin);};
  // ===== 0.9.63 自动回复：左侧「未回复」筛选 + 会话列表（星标优先）=====
  const UNREPLIED = /^(?:未回复|未回覆|unreplied|notreplied|unanswered)(?:[（(]?[\d,，]+\+?[)）]?)?$/i;
  // 左侧收件箱里的「未回复（112）」：不在会话列表里（列表卡片上的橙色「未回复」小标签不算），优先带数字的
  function unrepliedFilter() {
    const lists = [...document.querySelectorAll(SELECTORS.list)];
    const hits = [...document.querySelectorAll('body *')].filter(el => el.children.length <= 3 && el.textContent.length <= 16 && UNREPLIED.test(nospace(origText(el))) &&
      visible(el) && !lists.some(l => l.contains(el)) && !el.closest(SELECTORS.card) && ![...el.children].some(c => UNREPLIED.test(nospace(origText(c)))));
    return hits.sort((a, b) => /\d/.test(b.textContent) - /\d/.test(a.textContent))[0] || null;
  }
  // 星标：卡片里 class 带 star/mark/favor/collect 的元素，或 ★/⭐ 文字，或橙黄色的小图标（svg/path/i/span）
  const STARRY = /star|mark|favou?r|collect|flag/i;
  function orangeish(color) { const m = String(color || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); if (!m) return false; const [r, g, b] = m.slice(1).map(Number); return r >= 200 && g >= 120 && g <= 215 && b <= 90; }
  function starOf(card, replyLabel) {
    for (const el of card.querySelectorAll('*')) {
      if (el.closest(SELECTORS.name)) continue;
      // Translated status chips can have orange icons and a class such as "mark".
      if (replyLabel && (replyLabel.contains(el) || el.contains(replyLabel))) continue;
      const cls = String(el.getAttribute('class') || '') + ' ' + String(el.getAttribute('data-icon') || '') + ' ' + String(el.getAttribute('aria-label') || '');
      if (/[★⭐]/.test(el.textContent || '') && (el.textContent || '').trim().length <= 2) return 'text';
      const r = el.getBoundingClientRect(); if (!r.width || r.width > 28 || r.height > 28) continue;
      if (STARRY.test(cls) && !/unread|badge|count/i.test(cls)) return 'class:' + cls.trim().slice(0, 40);
      if (/^(svg|path|i|span|img)$/i.test(el.tagName)) { const cs = getComputedStyle(el); if (orangeish(cs.fill) || orangeish(cs.color) && el.tagName.toLowerCase() !== 'span' || orangeish(el.getAttribute('fill'))) return 'color:' + el.tagName.toLowerCase(); }
    }
    return '';
  }
  // 未读：头像上的红点 / 红色数字（class 带 badge/unread/count/dot，或红色底的小元素）。返回 { count, el, how }，没有未读 count=0
  function reddish(color) { const m = String(color || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/); if (!m || m[4] === '0') return false; const [r, g, b] = m.slice(1, 4).map(Number); return r >= 200 && g <= 100 && b <= 120; }
  function unreadOf(card) {
    for (const el of card.querySelectorAll('*')) {
      if (el.closest(SELECTORS.name)) continue;
      const r = el.getBoundingClientRect(); if (!r.width || r.width > 32 || r.height > 24) continue;
      const t = (el.textContent || '').trim(), cls = String(el.getAttribute('class') || '');
      const red = reddish(getComputedStyle(el).backgroundColor), named = /badge|unread|count|dot|num/i.test(cls) && !/star|mark/i.test(cls);
      if (/^(?:\d{1,3}\+?)$/.test(t) && (red || named)) return { count: parseInt(t, 10) || 1, el, how: red ? 'red-number' : 'class-number' };
      if (!t && r.width <= 12 && red) return { count: 1, el, how: 'red-dot' };
    }
    return { count: 0, el: null, how: '' };
  }
  // 卡片上「最后一条消息」的指纹：预览文字 + 时间（去掉名字、未读数字），达人发来新消息就会变
  function signatureOf(card, skip) {
    const parts = [], w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const el = n.parentElement; if (!el || el.closest(SELECTORS.name) || skip.some(x => x && x.contains(el))) continue; const t = origText(el.closest('font') ? el.closest('font').parentElement : n).replace(/\s+/g, ' ').trim(); if (t && !parts.includes(t)) parts.push(t); }
    return parts.join(' | ').slice(0, 160);
  }
  function orderedReplyCards(list, scroller) {
    if(!list)return [];
    const bounds=(scroller||list).getBoundingClientRect();
    return [...list.querySelectorAll(SELECTORS.card)].filter(visible)
      .map(card=>({card,rect:card.getBoundingClientRect()}))
      .filter(({rect})=>rect.bottom>bounds.top && rect.top<bounds.bottom && rect.right>bounds.left && rect.left<bounds.right)
      .sort((a,b)=>a.rect.top-b.rect.top || a.rect.left-b.rect.left)
      .map(({card})=>card);
  }
  // A conversation's unread count and its unanswered label are independent.
  function findUnrepliedLabel(card) {
    // Search the rendered text as well as the original and accessible labels.
    // A translated chip can split its text across several children.
    const elements=card.querySelectorAll('*');
    for (let i=elements.length-1;i>=0;i--) {
      const el=elements[i];
      if (el.closest(SELECTORS.name) || !visible(el)) continue;
      if ([el.textContent, el.getAttribute('aria-label'), el.getAttribute('title'), origText(el)]
          .some(value=>value && UNREPLIED.test(nospace(value)))) return el;
    }
    return null;
  }
  function failedReplyName(name) {
    return /^(?:姓名加[载載]失[败敗]|名[称稱]加[载載]失[败敗]|failed to load (?:the )?(?:user ?)?name|(?:user ?)?name (?:load(?:ing)? failed|failed to load))$/iu.test(
      String(name || '').normalize('NFKC').trim().replace(/^[【\[]|[】\]]$/gu,'').trim());
  }
  function listCards(includeFailedNames = false) {
    const list = [...document.querySelectorAll(SELECTORS.list)].find(visible);
    return orderedReplyCards(list,replyListScroller()).map(card => {
      const names = cardNames(card), label = findUnrepliedLabel(card), star = starOf(card,label), unread = unreadOf(card);
      return { card, name: names[0] || '', names, unrepliedLabel:!!label, starred: !!star, how: star, unread: unread.count, unreadHow: unread.how, sig: signatureOf(card, [unread.el]), preview: origText(card).replace(/\s+/g, ' ').slice(0, 60) };
    }).filter(x => x.name && (includeFailedNames || !x.names.some(failedReplyName)));
  }
  // 每次重新找滚动容器，避免虚拟列表重新渲染后引用失效。
  function replyListScroller() {
    const list=[...document.querySelectorAll(SELECTORS.list)].find(visible);
    if(!list) return null;
    const first=[...list.querySelectorAll(SELECTORS.card)].find(visible);
    for(let el=first?.parentElement;el && el!==document.body;el=el.parentElement){
      if(el.clientHeight>0 && el.scrollHeight>el.clientHeight+4 && /auto|scroll|overlay/.test(getComputedStyle(el).overflowY))
        return el;
    }
    return list;
  }
  let replyScanCursor=null;
  let oldestPage=null;
  function replyScrollRange(sc) {
    return Math.max(0, sc.scrollHeight - sc.clientHeight);
  }
  function moveReplyList(sc, top) {
    sc.scrollTop=top;
    sc.dispatchEvent(new Event('scroll',{bubbles:true}));
  }
  function unansweredCount(filter) {
    for (const el of [filter, filter?.parentElement]) {
      const label=nospace(el?.textContent).replace(/[，,]/g,'');
      const match=UNREPLIED.test(label) && label.match(/(\d+)[)）]?$/);
      if (match) return Number(match[1]);
    }
    return null;
  }
  function oldestListEvidence(sc, cursor) {
    const list=[...document.querySelectorAll(SELECTORS.list)].find(visible);
    if (!list) throw Error('未找到未回复会话列表');
    const total=unansweredCount(unrepliedFilter());
    const rows=[...list.querySelectorAll(SELECTORS.card)].filter(visible);
    const viewport=sc.getBoundingClientRect();
    const bottom=replyScrollRange(sc);
    const first=rows[0], last=rows.at(-1);
    // Non-virtual lists expose every loaded contact. Virtual lists only expose a window.
    const mountedThroughEnd=last && last.getBoundingClientRect().bottom >= viewport.bottom+bottom-sc.scrollTop-3;
    if (cursor.total!==total && cursor.total!=null) {
      cursor.names.clear();
      cursor.fromTop=false;
    }
    cursor.total=total;
    if (sc.scrollTop<=2) cursor.fromTop=true;
    for (const card of rows) {
      const name=cardNames(card)[0]?.trim().toLowerCase();
      if (name && !failedReplyName(name)) cursor.names.add(name);
    }
    const coversStart=!bottom || (first && first.getBoundingClientRect().top<=viewport.top-sc.scrollTop+3);
    const pos=Number(last?.closest('[aria-posinset]')?.getAttribute('aria-posinset'));
    const scope=list.contains(sc) ? sc : list;
    const edgeRow=last?.getBoundingClientRect().bottom ?? viewport.top;
    let end=false, more=null;
    // Scope footer signals to the contact list. A chat preview can contain the same words.
    for (const el of scope.querySelectorAll('span,div,small,button,a,[role="button"]')) {
      if (el.childElementCount || el.closest(SELECTORS.card) || !visible(el)) continue;
      const label=el.textContent.trim();
      if (!label || label.length>55 || el.getBoundingClientRect().bottom<edgeRow-3) continue;
      if (/^(?:没有更多(?:会话|消息|数据)?了?|沒有更多(?:對話|訊息|資料)?了?|已加载全部(?:会话|消息|数据)?|已到底部|no more(?: conversations| chats| results| data| messages)?|end of (?:the )?list)[.!。！]?$/i.test(label)) end=true;
      if (/^(?:加载更多(?:会话|消息)?|載入更多|load more(?: conversations| chats| messages)?)$/i.test(label))
        more=el.closest('button,a,[role="button"]') || el;
    }
    const busy=scope.matches('[aria-busy="true"]') || [...scope.querySelectorAll('[aria-busy="true"],[role="progressbar"],[class*="loading-spinner" i],[class*="spin-loading" i]')].some(el=>visible(el) && !el.closest(SELECTORS.card));
    // Some list components expose pagination explicitly even without a footer label.
    let hasMore=null;
    for(let f=fiberOf(last?.parentElement || scope),depth=0; f && depth<35; f=f.return,depth++){
      if(f.stateNode instanceof Element && f.stateNode!==scope && !scope.contains(f.stateNode) && !list.contains(f.stateNode))break;
      const p=f.memoizedProps;
      if(typeof p?.hasMore==='boolean' && (typeof p.loadMore==='function' || typeof p.next==='function')){
        hasMore=p.hasMore;break;
      }
    }
    const allMounted=coversStart && rows.length===total && rows.every(row=>cardNames(row)[0]);
    const counted=total!==null && (total===0 ? !rows.length : !!last && (pos===total || allMounted || cursor.names.size===total && (cursor.fromTop || coversStart)));
    const lastVisible=sc.scrollTop+2>=bottom && orderedReplyCards(list,sc).at(-1);
    const failedTail=!!lastVisible && cardNames(lastVisible).some(failedReplyName);
    return {bottom,total,more,busy,hasMore,failedTail,confirmed:total!==null ? counted : end || hasMore===false,mountedThroughEnd,
      last:last ? cardNames(last)[0] : ''};
  }
  async function seekOldest(cursor, scroller) {
    const started=Date.now();
    while (Date.now()-started<8500) {
      const sc=scroller(), page=oldestListEvidence(sc,cursor);
      // A failed-name suffix is an inbox boundary even when repeated placeholders
      // make the badge impossible to reconcile with distinct account names.
      let terminalTail=false;
      if (page.failedTail && !page.busy && !page.more && page.hasMore!==true) {
        const key=JSON.stringify([page.bottom,page.total,page.last]);
        if (key!==cursor.tailProof) {
          cursor.tailProof=key;
          cursor.tailSince=Date.now();
          // Give an edge-triggered loader an opportunity to reveal another page.
          if (page.bottom>0) {
            moveReplyList(sc,Math.max(0,page.bottom-sc.clientHeight*.8));
            await delay(180);
            const current=scroller();
            moveReplyList(current,replyScrollRange(current));
            await delay(320);
            continue;
          }
        }
        terminalTail=Date.now()-cursor.tailSince>=2400;
      } else cursor.tailProof=null;
      if (sc.scrollTop+2<page.bottom) {
        // Cross partially virtualized pages once so the filter count can be checked.
        const step=Math.max(1,Math.floor(sc.clientHeight*.85));
        moveReplyList(sc,page.mountedThroughEnd ? page.bottom : Math.min(page.bottom,sc.scrollTop+step));
        cursor.proof=null;
      } else if (!page.busy && !page.more && page.hasMore!==true && (page.confirmed || terminalTail)) {
        const proof=JSON.stringify([page.bottom,page.total,page.last]);
        if (proof===cursor.proof) {
          cursor.seeking=false;
          cursor.requireLabel=page.failedTail;
          cursor.names.clear();
          return null;
        }
        cursor.proof=proof;
      } else if (!cursor.tailProof) {
        cursor.proof=null;
        if (!page.busy && Date.now()>=(cursor.probeAfter || 0)) {
          cursor.probeAfter=Date.now()+2400;
          if (page.more && !page.more.disabled && page.more.getAttribute('aria-disabled')!=='true') {
            reactClick(page.more);
          } else if (page.bottom && page.total!=null && !cursor.fromTop) {
            moveReplyList(sc,0);
          } else {
            // Re-enter the load threshold; assigning the same scrollTop while at the edge
            // doesn't produce a native scroll or another intersection transition.
            if (page.bottom) {
              moveReplyList(sc,Math.max(0,page.bottom-Math.max(100,sc.clientHeight*.9)));
              await delay(180);
            }
            const current=scroller();
            moveReplyList(current,replyScrollRange(current));
            current.dispatchEvent(new WheelEvent('wheel',{deltaY:current.clientHeight || 400,bubbles:true}));
          }
        }
      }
      await delay(320);
    }
    const count=cursor.total==null ? '等待页面显示列表末尾' : '已识别 '+cursor.names.size+' / '+cursor.total+' 个会话';
    return {cards:[],complete:false,seekStatus:'正在加载更早的未回复会话，'+count+'。确认到底后开始回复。'};
  }
  async function scanOldestPage(options) {
    const cursor=oldestPage;
    const scroller=()=>{
      const sc=replyListScroller();
      if (!sc) throw Error('未找到左侧会话列表');
      if (operationSignal?.aborted) throw Error('已停止扫描');
      return sc;
    };
    if (cursor.seeking) {
      const pending=await seekOldest(cursor,scroller);
      if (pending) return pending;
    }
    // Distance from the bottom survives new arrivals above the current page and
    // restores our place if the inbox moves the scrollbar while sending a reply.
    let sc=scroller();
    const top=Math.max(0,replyScrollRange(sc)-cursor.tail);
    if (Math.abs(sc.scrollTop-top)>1) {
      moveReplyList(sc,top);
      await delay(300);
      sc=scroller();
      if (Math.abs(sc.scrollTop-Math.max(0,replyScrollRange(sc)-cursor.tail))>2)
        throw Error('未回复列表仍在变化，稍后从上次位置继续');
    }
    // Preserve occupied rows for the rendering check; a full screen of failed
    // names is a rendered page that we can scroll past.
    let visibleRows=listCards(true);
    if (!visibleRows.length && replyScrollRange(sc)>0) {
      await waitFor(()=>listCards(true).length>0,1500,'等待未回复列表加载');
      sc=scroller();
      visibleRows=listCards(true);
      if (!visibleRows.length) throw Error('未回复列表仍在加载');
    }
    const cards=visibleRows.filter(c=>!c.names.some(failedReplyName) && (!cursor.requireLabel || c.unrepliedLabel))
      .map(({card,...c},listOrder)=>({...c,listOrder,scanTop:sc.scrollTop,requireLabel:cursor.requireLabel}));
    const ready=cards.some(c=>(!options.ignoreStarred || (!c.starred && c.unrepliedLabel)) && replyScanEligible(c,options));
    const complete=!ready && sc.scrollTop<=1;
    cursor.tail=replyScrollRange(sc)-sc.scrollTop;
    if (complete) cursor.finished=true;
    else if (!ready) cursor.tail+=Math.max(1,Math.floor(sc.clientHeight*0.8));
    return {cards,complete,foundNormal:ready};
  }
  async function replyListTop() {
    // Virtual lists may ignore the first assignment while their filter is rendering.
    for(let attempt=0;attempt<5;attempt++){
      const sc=replyListScroller();if(!sc)throw Error('未找到左侧会话列表');
      sc.scrollTop=0;sc.dispatchEvent(new Event('scroll',{bubbles:true}));
      await delay(200);
      const current=replyListScroller();
      if(current&&current.scrollTop<=2)return;
      current?.dispatchEvent(new WheelEvent('wheel',{deltaY:-10000,bubbles:true,cancelable:true}));
    }
    throw Error('未能回到会话列表顶部，本轮暂不回复，请检查列表');
  }
  function replyScanEligible(c, options) {
    const k=String(c.name||'').trim().replace(/^@/,'').toLowerCase(), st=options.state||{};
    if(st.manual?.[k] || (c.sig && st.lastSig?.[k]===c.sig))return false;
    const daily=st.daily?.[k];
    if(!options.dry && daily?.day===options.day && daily.count>=options.dailyMax)return false;
    return Date.now()>=(st.lastAt?.[k]||0)+(options.gapSec||60)*1000;
  }
  async function scanReplyList(findName='',options={}) {
    const started=Date.now(), resume=!findName && options.cycle && replyScanCursor?.cycle===options.cycle;
    const rows=resume?replyScanCursor.rows:new Map(); let bottomStable=0,complete=false;
    let sc=replyListScroller(); if(!sc)throw Error('未找到左侧会话列表');
    if(resume){sc.scrollTop=replyScanCursor.top;sc.dispatchEvent(new Event('scroll',{bubbles:true}));}else{await replyListTop();console.log('[BD自动回复] 从未回复列表顶部开始');}
    await delay(400);
    while(Date.now()-started<12000) {
      if(typeof operationSignal!=='undefined' && operationSignal?.aborted)throw Error('已停止扫描');
      const cards=listCards();
      if(!findName && options.ignoreStarred && options.replyOrder!=='oldest'){
        // The unstarred inbox is displayed newest first. Take the first live eligible
        // row in this viewport; earlier pages contained no eligible conversation.
        const fresh=cards.filter(c=>!c.starred && c.unrepliedLabel);
        if(fresh.some(c=>replyScanEligible(c,options))){
          replyScanCursor=null;
          return {cards:fresh.map(({card,...c})=>c),complete:false,foundNormal:true};
        }
      }
      for(const {card,...c} of cards){const key=nospace(c.name),previous=rows.get(key);rows.set(key,{...c,scanTop:sc.scrollTop,listOrder:previous?.listOrder??rows.size});}
      const hit=findName&&cards.find(c=>c.names.some(n=>nospace(n)===nospace(findName)));
      if(hit)return {hit,complete:false,cards:[...rows.values()]};
      // 第一屏出现可处理星标时立即返回，不先滚到列表底部。
      if(!findName && !options.ignoreStarred && options.earlyStar && options.replyOrder!=='oldest' && cards.some(c=>c.starred&&replyScanEligible(c,options))){
        replyScanCursor=null;
        console.log('[BD自动回复] 已找到星标，停止滚动并开始处理');
        return {cards:[...rows.values()],complete:false,foundStar:true};
      }
      sc=replyListScroller(); if(!sc)break;
      const before=sc.scrollTop,height=sc.scrollHeight;
      const bottom=before+sc.clientHeight>=height-4;
      if(!bottom){
        sc.scrollTop=before+Math.max(100,sc.clientHeight*0.8);
        sc.dispatchEvent(new Event('scroll',{bubbles:true}));
        // 原生滚动无效才使用滚轮，避免同一轮滚两次漏掉中间卡片。
        if(sc.scrollTop===before)sc.dispatchEvent(new WheelEvent('wheel',{deltaY:Math.max(100,sc.clientHeight*0.8),bubbles:true,cancelable:true}));
      }
      await delay(400);
      const next=replyListScroller();
      if(bottom&&next&&next.scrollHeight===height)bottomStable++;else bottomStable=0;
      if(bottomStable>=3){complete=true;break;}
      if(!bottom&&next&&next.scrollTop===before)throw Error('会话列表未能继续滚动，请检查列表是否被遮挡');
    }
    if(!findName)replyScanCursor=complete?null:{cycle:options.cycle,rows,top:replyListScroller()?.scrollTop||0};
    if(!findName&&complete&&!options.ignoreStarred&&options.replyOrder!=='oldest'){
      // Stars have been checked through the bottom. Return to the latest rows
      // before choosing a normal contact; also catch newly arrived top stars.
      await replyListTop();
      for(const {card,...c} of listCards()){
        const key=nospace(c.name),previous=rows.get(key);
        rows.set(key,{...c,listOrder:previous?.listOrder??-1});
      }
      console.log('[BD自动回复] 本轮星标检索完成，已回顶部检查普通未回复');
    }
    console.log('[BD自动回复] 扫描进度', {count:rows.size,complete,resume:!!resume,elapsed:Date.now()-started});
    return {cards:[...rows.values()],complete};
  }
  async function unrepliedList(options={}) {
    const filter = unrepliedFilter();
    if (!filter) throw new Error('没找到左侧「未回复」筛选');
    const oldest=options.replyOrder==='oldest';
    const selected=filter.closest('[aria-selected],[aria-pressed]');
    const inactive=selected?.getAttribute('aria-selected')==='false' || selected?.getAttribute('aria-pressed')==='false';
    const continuing=oldest && oldestPage?.session===options.reverseSession && !inactive;
    if (!oldest) oldestPage=null;
    if (oldest && (!continuing || oldestPage.finished)) {
      oldestPage={session:options.reverseSession,tail:0,seeking:true,names:new Set(),fromTop:false,finished:false};
      replyScanCursor=null;
    }
    if (oldest && continuing) return scanOldestPage(options);
    const before = listCards().map(x => x.name).join('|');
    if(replyScanCursor?.cycle!==options.cycle){try { reactClick(filter); } catch (e) { filter.click(); }}
    await waitFor(() => listCards().map(x => x.name).join('|') !== before, 2500, '').catch(() => {});
    await delay(800);
    if (oldest) return scanOldestPage(options);
    const scan = await scanReplyList('',options), cards = scan.cards;
    console.log('[BD自动回复] 未回复列表', '| 筛选:', nospace(filter.textContent), '| 可见达人:', cards.map(x => x.name + (x.starred ? '★(' + x.how + ')' : '') + (x.unrepliedLabel ? ' 未回复' : '') + (x.unread ? ' 未读' + x.unread + '(' + x.unreadHow + ')' : '')).join(', ') || '无');
    return { filter: nospace(filter.textContent), cards, complete:scan.complete, foundStar:!!scan.foundStar, foundNormal:!!scan.foundNormal };
  }
  async function openCard(name, mode, ignoreStarred, scanned) {
    const match = c => nospace(c.name)===nospace(name);
    if(scanned && mode==='locate' && !listCards().some(match)){
      const sc=replyListScroller();
      if(!sc)return {ineligible:true};
      sc.scrollTop=scanned.top;
      sc.dispatchEvent(new Event('scroll',{bubbles:true}));
      await waitFor(()=>listCards().some(match),1500,'列表已更新').catch(()=>{});
    }
    const hit = listCards().find(match) || (!scanned && !ignoreStarred && mode !== 'visible' && (await scanReplyList(name)).hit);
    if(scanned && (!hit || !hit.card.isConnected || hit.sig!==scanned.sig || hit.starred!==scanned.starred))return {ineligible:true};
    if(scanned?.requireLabel && (!hit || !hit.unrepliedLabel))return {ineligible:true};
    if(ignoreStarred && (!hit || !hit.card.isConnected || hit.starred || !hit.unrepliedLabel))return {ineligible:true};
    if (!hit || !match(hit)) throw new Error('会话列表里没找到这个达人');
    if(mode==='locate')return {located:true};
    if (switchedTo(name)) return { already: true };
    try { reactClick(hit.card); } catch (e) { hit.card.click(); }
    await waitFor(() => switchedTo(name), 8000, '点开后聊天顶栏没切换到这个达人');
    return { already: false };
  }
  let busy = false;
  window.addEventListener('message', async event => {
    if (event.source !== window || event.origin !== location.origin) return;
    const m = event.data;
    if(m?.type==='BD_ABORT_OPERATION'){if(m.requestId===operationId)operationSignal?.controller?.abort();return;}
    if (!m || !['BD_SEARCH_CONTACT', 'BD_CLICK_CONTACT', 'BD_DETAIL_REACT', 'BD_CAPTURE_DETAIL_URL', 'BD_INVITE_DRY', 'BD_INVITE_SEND', 'BD_FILL_REPLY', 'BD_SEND_IMAGE', 'BD_SEND_PRODUCT', 'BD_SHOW_PROFILE', 'BD_INVITE_RESET', 'BD_UNREPLIED_LIST', 'BD_OPEN_CARD'].includes(m.type) || typeof m.name !== 'string') return;
    const type = /^BD_(SEND_IMAGE|SEND_PRODUCT|SHOW_PROFILE|INVITE_RESET|UNREPLIED_LIST|OPEN_CARD)$/.test(m.type) ? m.type + '_RESULT' : m.type === 'BD_INVITE_SEND' ? 'BD_INVITE_SEND_RESULT' : m.type === 'BD_FILL_REPLY' ? 'BD_FILL_REPLY_RESULT' : m.type === 'BD_INVITE_DRY' ? 'BD_INVITE_DRY_RESULT' : m.type === 'BD_CAPTURE_DETAIL_URL' ? 'BD_DETAIL_URL' : m.type === 'BD_DETAIL_REACT' ? 'BD_DETAIL_RESULT' : m.type === 'BD_CLICK_CONTACT' ? 'BD_CLICK_RESULT' : 'BD_SEARCH_RESULT';
    const reply = (ok, reason = '', extra = {}) => window.postMessage({ type, ok, reason, requestId: m.requestId, ...extra }, location.origin);
    if (busy) return reply(false, '主环境操作正在进行');
    busy = true;const controller=new AbortController();operationSignal=controller.signal;operationSignal.controller=controller;operationId=m.requestId;
    try {
      if(m.type==='BD_INVITE_RESET'){const result=await resetInvite(m.name);reply(true,'',result);return;}
      if (m.type === 'BD_UNREPLIED_LIST') { reply(true, '', await unrepliedList(m.scanOptions||{})); return; }
      if (m.type === 'BD_OPEN_CARD') { reply(true, '', await openCard(m.name,m.mode,m.ignoreStarred===true,m.scanned)); return; }
      if (m.type === 'BD_FILL_REPLY') {
        if (m.name && !switchedTo(m.name)) throw new Error('聊天对象不一致');
        if (typeof m.text !== 'string' || !m.text.trim()) throw new Error('话术为空');
        const editor = currentEditor();
        if (!editorUsable(editor)) throw new Error('没找到可用的聊天输入框');
        const draft = flat(displayed(editor));
        if (draft && draft !== flat(m.text) && !m.overwrite) throw new Error('DRAFT'); // 输入框有草稿：由插件面板请 BD 再点一次确认覆盖
        const method = fill(m.text);
        await waitFor(() => flat(displayed(currentEditor())) === flat(m.text), 1500, '填入后输入框内容和话术不一致');
        currentEditor()?.focus(); // 焦点留在输入框，BD 检查后自己发送
        console.log('[BD推荐] 已填入 | 方式:', method);
        reply(true); return;
      }
      if (m.type === 'BD_SEND_IMAGE') {
        const result=await sendPoster(m);reply(result.ok,result.reason,result.extra);return;
      }
      if (m.type === 'BD_SHOW_PROFILE') {
        // 切回右侧「个人主页」：readCard() 依赖个人主页的资料卡。成功 = 个人主页选中 + 头像下面重新出现达人名字
        const sw = await switchTab('profile', '个人主页', (scope) => profileShowsName(m.name, scope), m.name);
        if (!sw.ok) throw new Error('没切换回个人主页');
        reply(true); return;
      }
      if (m.type === 'BD_SEND_PRODUCT') {
        // 发商品（0.9.7，按真实页面修正）：
        // 右侧「商品」分页 → 点搜索方式旁的下拉箭头，在弹出层里选「ID」→ 填 ID、点放大镜 →
        // 精确匹配可见结果的 ID → 鼠标移到该商品，点卡片里的「发送」（不以分页数判成功）
        let clicked = false, title = '', step = '', method = '', searchMethod = '';
        const extra = () => ({ clicked, title, step, method, searchMethod });
        const fire = (el, types) => {
          const r = el.getBoundingClientRect();
          const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
          for (const t of types) el.dispatchEvent(t.startsWith('pointer') ? new PointerEvent(t, { ...o, pointerType: 'mouse' }) : new MouseEvent(t, o));
        };
        const reactThenClick = (el) => { try { reactClick(el); return 'reactClick'; } catch (e) { el.click(); return 'click'; } };
        const TYPE_RE = /^(ID|名称|商品名称|Name|Product name|Title)$/i;
        let card = null, outcome = null;
        try {
          if (!switchedTo(m.name)) throw new Error('聊天对象不一致');
          if (!/^\d{15,20}$/.test(m.id || '')) throw new Error('商品 ID 格式不对');
          step = '打开商品分页';
          // 成功 = 「商品」选中 + 商品内容已出现（带「ID / 名称」标签的搜索框，或至少一条含 ID: 的商品）
          // 成功 = 「商品」选中 + 「商品」自己的 tabpanel 显示出来（aria-hidden 不是 true、落在右侧面板里）且里面有搜索框
          const productPaneOk = () => { const ct = coreTabs(); const p = ct && activePane(ct.product); return paneShown(p) && !!productSearchInput(p); };
          const sw = await switchTab('product', '商品', productPaneOk, m.name);
          if (!sw.ok) throw new Error('没切换到商品分页'); // 不再往下搜索
          const productTab = sw.tab;
          // 之后标签、下拉触发器、搜索框、放大镜、结果、「发送」全部只在这个 tabpanel 里找（下拉浮层挂在 body 上，是唯一例外）
          const pane = await waitFor(() => { const p = activePane(productTab); return paneShown(p) && p; }, 3000, '').catch(() => null);
          const seenPane = pane || activePane(productTab);
          const paneInput = pane && productSearchInput(pane);
          console.log('[BD邀请]', m.name, '| 商品内容区:', seenPane ? `${describe(seenPane)} id=${seenPane.id || '（无）'} aria-hidden=${seenPane.getAttribute('aria-hidden') ?? '（无）'}` : '没找到 tabpanel',
            '| 搜索框 placeholder:', paneInput ? '「' + (paneInput.getAttribute('placeholder') || '') + '」' : '（没找到）');
          if (!pane) throw new Error('商品分页内容没显示');
          let panel = pane;
          let input = await waitFor(() => productSearchInput(panel), 3000, '商品分页里没找到搜索框');
          const refreshSearchNodes = () => {
            panel = currentProductPane() || panel;
            input = productSearchInput(panel) || input;
          };

          // ---- 1. 搜索方式：点下拉箭头 → 弹出层里点「ID」→ 核对左边显示的是「ID」----
          step = '选择按 ID 搜索';
          const searchBox = () => {
            refreshSearchNodes();
            let box = input.parentElement;
            for (let k = 0; k < 4 && box && box !== panel; k++, box = box.parentElement) if (typeLabel(box)) return box;
            return input.parentElement;
          };
          // 搜索框左边显示当前搜索方式的那几个字
          function typeLabel(box = searchBox()) {
            if (!box) return null;
            const ir = input.getBoundingClientRect();
            return [...box.querySelectorAll('*')].find(el => visible(el) && !el.contains(input) && TYPE_RE.test(leafText(el)) &&
              ![...el.children].some(c => TYPE_RE.test(leafText(c))) && el.getBoundingClientRect().right <= ir.left + 8) || null;
          }
          const shown = () => { refreshSearchNodes();return leafText(typeLabel() || document.createElement('i')); };
          // 0.9.10：选项浮层常常一开始就渲染在 <body> 末尾（隐藏着），而且要按下鼠标才打开。
          // 所以不再看「点击前是否存在」，改为在整个 document 里找「当前可见、文字正好是 ID」的选项
          const visibleDeep = (el) => {
            if (!el || !el.getClientRects().length) return false;
            for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
              const cs = getComputedStyle(n);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
            }
            return true;
          };
          const seq = (el) => { // 完整鼠标事件，带中心坐标
            const r = el.getBoundingClientRect();
            const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
            el.dispatchEvent(new PointerEvent('pointerdown', { ...o, pointerType: 'mouse' })); el.dispatchEvent(new MouseEvent('mousedown', o));
            el.dispatchEvent(new PointerEvent('pointerup', { ...o, pointerType: 'mouse' })); el.dispatchEvent(new MouseEvent('mouseup', o));
            el.dispatchEvent(new MouseEvent('click', o));
          };
          const chain4 = (el) => { const c = []; for (let p = el, i = 0; p && i < 5; p = p.parentElement, i++) c.push(describe(p)); return c.join(' < '); };
          const OPTIONISH = (el) => el.matches('[role="option"], [role="radio"], [role="menuitem"]') || /option|radio|menu-item|popup|dropdown/i.test(String(el.className));
          const initialPh = input.getAttribute('placeholder') || '';
          // 切换成功：左边标签变成「ID」，或者 placeholder 从「按名称搜索」变成「按ID搜索」之类
          const isId = () => nospace(shown()) === 'id' || ((input.getAttribute('placeholder') || '') !== initialPh && /id/i.test(input.getAttribute('placeholder') || ''));
          // 可见的、文字正好是 text 的元素（最里层），排除搜索框左边的标签本身；带浮层特征的排在前面
          function visibleText(text, label) {
            const want = nospace(text);
            return [...document.querySelectorAll('body *')].filter(el => el.textContent.length <= 12 && nospace(el.textContent) === want &&
              ![...el.children].some(c => nospace(c.textContent) === want) && !(label && (el === label || label.contains(el) || el.contains(label))) &&
              visibleDeep(el))
              .map(el => { let score = 0; for (let p = el, i = 0; p && i < 5; p = p.parentElement, i++) if (OPTIONISH(p)) { score = 2; break; } return { el, score }; })
              .sort((a, b) => b.score - a.score).map(x => x.el);
          }
          async function chooseId() {
            const label = typeLabel();
            if (!label) return { ok: false, note: '没找到搜索方式区域' };
            if (isId()) return { ok: true, note: '本来就是 ID' };
            // 1. 下拉触发器：从标签往上最多 4 层，[role=combobox] / class 含 select·dropdown·trigger·selector / 带 React onMouseDown·onClick
            const ups = []; for (let n = label, k = 0; n && k <= 4; n = n.parentElement, k++) ups.push(n);
            const trigger = ups.find(n => n.getAttribute('role') === 'combobox') || ups.find(n => /select|dropdown|trigger|selector/i.test(String(n.className))) ||
              ups.find(n => props(n).some(p => typeof p?.onMouseDown === 'function' || typeof p?.onClick === 'function')) || label;
            const arrow = [...(trigger.parentElement || trigger).querySelectorAll('svg, [class*="arrow"], [class*="Arrow"], [class*="icon"], [class*="suffix"]')]
              .find(el => visible(el) && !el.contains(label) && !label.contains(el) && !el.contains(input)) || null;
            // 「ID」选项：在 option / radio / 浮层里，或者是打开下拉之后才变成可见的。页面别处一直显示着的「ID」不算
            const inOption = (el) => { for (let p = el, i = 0; p && i < 5; p = p.parentElement, i++) if (OPTIONISH(p)) return true; return false; };
            const shownBefore = new Set(visibleText('ID', label));
            const idOption = () => visibleText('ID', label).find(el => inOption(el) || !shownBefore.has(el)) || null;
            const nameOpen = () => visibleText('名称', label).some(inOption);
            // 2. 打开下拉：完整鼠标事件 → reactClick → 对箭头完整鼠标事件；每种等 800ms，打开了就停（避免开了又关）
            const opens = [['触发器 完整鼠标事件', () => seq(trigger)], ['触发器 reactClick', () => reactClick(trigger)], ...(arrow ? [['箭头 完整鼠标事件', () => seq(arrow)]] : [])];
            const closePopup = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
            let opened = '', opt = null;
            if (idOption() || nameOpen()) opened = '下拉本来就开着'; // 已经开着就不再点（再点会关上）
            for (const [name, run] of opens) {
              if (opened) break;
              try { run(); } catch (e) { /* 没有 React 处理函数 */ }
              opt = await waitFor(idOption, 800, '').catch(() => null);
              if (opt || nameOpen()) { opened = name; break; }
            }
            const cands = visibleText('ID', label);
            const where = `触发器 ${describe(trigger)} | 可见的「ID」${cands.length} 个：${cands.slice(0, 3).map(el => (inOption(el) || !shownBefore.has(el) ? '[选项] ' : '[页面别处] ') + chain4(el)).join(' ／ ') || '（无）'}`;
            if (!opened) return { ok: false, note: `没打开下拉（${opens.map(o => o[0]).join('、')} 都试过）| ${where}` };
            opt = opt || idOption();
            if (!opt) { closePopup(); return { ok: false, note: `打开了（${opened}）但没找到 ID | ${where}` }; }
            // 3. 点「ID」那一行：完整鼠标事件 → reactClick → 里面的 radio。每种都检查，成功就停
            const row = opt.closest('[role="option"], [role="radio"], [role="menuitem"], label, li, [class*="option"], [class*="radio"], [class*="Radio"]') || opt;
            const radio = row.querySelector('input[type="radio"]');
            const picks = [['完整鼠标事件', () => seq(row)], ['reactClick', () => reactClick(row)], ...(radio ? [['点 radio', () => radio.click()]] : [])];
            let how = '';
            for (const [name, run] of picks) {
              try { run(); } catch (e) { /* 换下一种 */ }
              if (await waitFor(isId, 800, '').then(() => true, () => false)) { how = name; break; }
            }
            // 浮层还开着：按 Esc 关掉
            if (idOption() || nameOpen()) closePopup();
            const after = `| 切换后标签「${shown()}」placeholder「${input.getAttribute('placeholder') || ''}」`;
            if (!how) return { ok: false, note: `点了 ID 但没变（打开方式：${opened}；ID 所在 ${chain4(row)}）${after}` };
            return { ok: true, note: `打开方式：${opened}；点 ID 用的是 ${how}；${where} ${after}` };
          }
          let pick = await chooseId();
          if (!pick.ok) pick = await chooseId(); // 不是 ID 就再试一次
          console.log('[BD邀请]', m.name, '| 搜索方式下拉框:', pick.note, '| 最后显示:', isId() ? 'ID' : (shown() || '（没读到）'));
          if (!pick.ok) throw new Error('搜索方式没切换到 ID');

          // ---- 2. Overwrite old input directly, Enter, then match an exact visible ID. ----
          step = '搜索并核对精确商品 ID';
          const result = await searchProductById(m.id,m.name);
          searchMethod = result.searchMethod;
          const results = [result];
          title = result.title;
          // 结果卡片：「ID:xxx」这一行往上、最近一个带商品图片的元素（只有 1 条结果时 results[0].box 可能是整个列表）
          const idEl = result.idElement || result.box;
          card = idEl;
          while (card !== results[0].box && card.parentElement && !card.querySelector('img')) card = card.parentElement;

          // ---- 3. 鼠标移到这条商品上 → 在卡片范围内找「发送」（只靠 CSS :hover 显示的也算，不管是否可见）----
          step = '找发送按钮';
          card.scrollIntoView({ block: 'nearest' });
          // 像真的鼠标一样：从光标下最里层的元素开始派发 over / move（会冒泡），再给卡片这一串祖先派发 enter
          const ir2 = idEl.getBoundingClientRect();
          const under = document.elementFromPoint(ir2.left + Math.min(10, ir2.width / 2), ir2.top + ir2.height / 2);
          const start = under && card.contains(under) ? under : idEl;
          fire(start, ['pointerover', 'mouseover']);
          for (let n = start; n; n = n === card ? null : n.parentElement) fire(n, ['pointerenter', 'mouseenter']);
          fire(start, ['pointermove', 'mousemove']);
          const SEND = /^(发送|Send)$/i;
          const findSend = () => [card, ...card.querySelectorAll('*')].find(el => SEND.test(leafText(el)) && ![...el.children].some(c => SEND.test(leafText(c))));
          const btn = await waitFor(findSend, 2000, '').catch(() => null);
          console.log('[BD邀请]', m.name, '| 发送按钮:', btn ? `找到 <${btn.tagName.toLowerCase()} class="${String(btn.className).slice(0, 60)}">，${visible(btn) ? '可见' : '不可见（只靠 :hover 显示）'}` : '移入后没找到');
          if (!btn) throw new Error('商品上没找到发送按钮'); // 不退回去点商品卡片本身
          if (!m.dry) {
            // Only the existing send action sends; search/cleanup never click a send button.
            guardOperation();if(!switchedTo(m.name))throw Error('发送商品前会话已切换');step = '点击发送';
            clicked = true;
            method = reactThenClick(btn);
            console.log('[BD邀请]', m.name, '| 点击商品发送:', method);
          }
          outcome = { ok:true };
        } catch (error) {
          const diagnostics = productSearchDiagnostics();
          console.log('[BD商品]',m.name,'| 失败:',error.message,'| 输入框值:',diagnostics.inputValue,'| 搜索方式标签:',diagnostics.searchMode,
            '| 分页:',diagnostics.pagination,'| 分页数字:',diagnostics.count,'| 所有可见结果 ID:',diagnostics.ids);
          outcome = { ok:false,reason:error.message,diagnostics };
        } finally {
          try { if (card?.isConnected) fire(card, ['pointerout', 'pointerleave', 'mouseout', 'mouseleave']); }
          catch(error){console.log('[BD商品]',m.name,'| 移出清理警告（不影响步骤结果）：',error.message);}
          try { await cleanupProductSearch(m.name); }
          catch(error){
            console.log('[BD商品]',m.name,'| 清理警告（不影响步骤结果）：',error.message);
            // Preserve the search/send outcome even if cleanup unexpectedly throws.
          }
        }
        // Wait for cleanup/profile return before allowing content.js to advance to the next person.
        reply(!!outcome?.ok,outcome?.reason||'',{...extra(),diagnostics:outcome?.diagnostics});
        return;
      }
      if (m.type === 'BD_INVITE_SEND') {
        // 正式发送：同一条消息只发一次。clicked = 是否已经尝试过发送；sent = 主环境确认已发出（聊天区出现了这条 / 输入框被清空）
        let clicked = false, method = '', initial = '', resyncs = 0, sent = false;
        const extra = () => ({ clicked, method, initial, resyncs, sent, buttonOk: sendEnabled() });
        try {
          if (!switchedTo(m.name)) throw new Error('聊天对象不一致');
          if (typeof m.text !== 'string' || !m.text.trim()) throw new Error('消息为空');
          const editor = currentEditor();
          if (!editorUsable(editor)) throw new Error('聊天输入框不可用');
          if (flat(displayed(editor))) throw new Error('输入框已有草稿，未发送');
          const want = flat(m.text);
          const count = () => chatText().split(want).length - 1;
          const before = count();
          const appeared = () => count() > before;                       // 聊天区多了一条这句话
          const filled = () => flat(displayed(currentEditor())) === want; // 输入框里还是这句话
          fill(m.text);
          try { await waitFor(filled, 1500, '填入后输入框内容不一致'); } catch (error) { fill(''); throw error; }
          await waitFor(sendEnabled, 600, '').catch(() => {});
          initial = buttonState();
          console.log('[BD邀请]', m.name, '| 发送前按钮状态:', initial);
          // 1. 按钮不可用：重新同步输入框，最多 3 次
          while (!sendEnabled() && resyncs < 3) {
            resyncs++;
            await resyncEditor(m.text);
            const ok = await waitFor(() => filled() && sendEnabled(), 800, '').then(() => true, () => false);
            console.log('[BD邀请]', m.name, `| 第${resyncs}次重新同步后按钮状态:`, buttonState(), ok ? '' : '（仍不可用）');
          }
          if (!switchedTo(m.name)) { fill(''); throw new Error('填入后会话已切换'); }
          if (!sendEnabled()) { fill(''); throw new Error('发送按钮无效'); }
          // 2. 依次尝试：click() → reactClick(按钮) → 回车。每种之后等 2 秒；一旦发出立即停止
          const tries = [
            ['click()', () => sendButton().click()],
            ['reactClick()', () => reactClick(sendButton())],
            ['回车', () => pressEnter(currentEditor())],
          ];
          for (const [name, run] of tries) {guardOperation();
            if (appeared()) { sent = true; break; }      // 每种方式之前先看：已经发出就不再尝试
            if (clicked && !filled()) break;              // 输入框已被清空/改动：上一种方式已在发送，交给插件确认，不再补发
            if (name !== '回车' && !sendEnabled()) { if (clicked) break; continue; } // 点过之后按钮变灰：多半正在发送，不再补发
            clicked = true;
            try { run(); } catch (error) { console.log('[BD邀请]', m.name, '|', name, '失败:', error.message); continue; }
            method = name;
            if (await waitFor(() => appeared() || !filled(), 2000, '').then(() => true, () => false)) {
              sent = appeared();
              break;
            }
          }
          if (!sent && clicked && !appeared() && filled()) {
            // 三种方式都没发出：清空输入框，记为失败
            fill('');
            throw new Error('发送按钮无效');
          }
          sent = sent || appeared();
          reply(true, '', extra());
        } catch (error) { reply(false, error.message, extra()); }
        return;
      }
      if (m.type === 'BD_INVITE_DRY') {
        if (!switchedTo(m.name)) throw new Error('聊天对象不一致');
        const editor = currentEditor();
        if (!editor || editor.disabled || editor.readOnly || editor.getAttribute('aria-disabled') === 'true') throw new Error('聊天输入框不可用');
        if ((displayed(editor) || '').trim()) throw new Error('输入框已有草稿，跳过以保留原内容');
        if (typeof m.text !== 'string' || !m.text.trim()) throw new Error('消息为空');
        let method = '';
        const log = () => {
          const el = currentEditor();
          console.log('[BD邀请]', '| 输入框标签:', el?.tagName, '| contentEditable:', el?.isContentEditable,
            '| 填写方式:', method, '| 实际显示内容:', displayed(el), '| 发送按钮是否可用:', sendEnabled());
        };
        try {
          method = fill(m.text);
          await waitFor(() => displayed(currentEditor()) === m.text && sendEnabled(), 2500, '实际显示内容或发送按钮状态校验失败');
          log();
          await delay(3000);
          if (!switchedTo(m.name) || displayed(currentEditor()) !== m.text || !sendEnabled()) throw new Error('保留3秒后填写状态校验失败');
        } catch (error) { log(); throw error; }
        finally {
          if (switchedTo(m.name)) {
            method = fill('');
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
      const input = searchInput();
      if (!input) throw new Error('未找到搜索框');
      if (m.type === 'BD_SEARCH_CONTACT') {
        await triggerContactSearch(name);await readyContact(name);
      } else {
        let failure;
        for (let attempt = 1; attempt <= 3; attempt++) {
          if (attempt > 1) {setSearch('');await delay(150);await triggerContactSearch(name);}
          let ready, switched = false;
          try {
            ready = await readyContact(name);
            // Sending reorders/replaces the list. Never click a retained readiness element.
            const freshInput=searchInput(),fresh=matchesFor(freshInput,name);
            if(freshInput?.value!==name||fresh.length!==1||!fresh[0].isConnected)throw new Error('点击前会话列表已刷新，重新搜索');
            reactClick(fresh[0]);
            await confirmContactHeader(name);
            switched = true;
          } catch (error) { failure = error; }
          console.log('[BD点击]', `第${attempt}次`, '| 卡片已找到?:', !!ready?.card,
            '| 头像已加载?:', ready?.avatar || false, '| 列表已稳定?:', ready?.stable || false, '| 切换成功?:', switched);
          console.log('[BD邀请]', name, '| 切换会话: 顶栏读到「' + topBarText() + '」| 要找的达人:', name, '|', switched ? '一致' : '不一致');
          if (switched) { failure = null; break; }
        }
        if (failure) throw failure;
      }
      reply(true);
    } catch (error) { reply(false, error.message); }
    finally { busy = false;operationSignal=null;operationId=''; }
  });
})();

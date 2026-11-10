// reply-lib.js —— 推荐回复：各店话术库 + 关键词规则（泰国 Bao Daren TH、菲律宾 Bao Daren PH、马来西亚 Bao Daren MY、泰国泳衣 F Thailand）
// 由话术库 Excel 生成；只推荐、不发送。改话术改 ENTRIES，改匹配改 RULES / NEXT。
(function (g) {
  'use strict';
  // ENTRIES: th/text 为本地语；en 为英文，enSource 为 original/ai。匹配始终使用 th。
  // 每个店一套：话术 ENTRIES、关键词 RULES、只发图片时的 IMAGE_RULES、跟进 FOLLOW、流程 NEXT
  const SHOPS = __SHOPS__;
  const IMG = /^\[(图片|视频|图片\/媒体)\]$/;
  const SOFT = new Set(['agree', 'next_step']);
  const clean = (t) => String(t || '').replace(/^(星期.|昨天|\d+月\d+日)[^\n]*\n/, '').replace(/^Bao Daren [A-Z]{2}\s*/, '').trim();
  const foldVN=t=>String(t||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D');
  const prep = {};
  for (const [code, s] of Object.entries(SHOPS)) {
    prep[code] = {
      ...s,
      byId: new Map(s.ENTRIES.map((e) => [e.id, e])),
      compiled: s.RULES.map((r) => ({ ...r, rx: new RegExp(r.re, 'i'),rxAscii:code==='VN'?new RegExp(foldVN(r.re),'i'):null })),
      PRE: s.ENTRIES.map((e) => [e, e.th.replace(/\s+/g, ' ').slice(0, 28)]),
    };
  }
  // 精确店铺名 + 国家交叉校验 → 独立话术库；未知店名返回 null，由页面手动选择
  function shopFor(country, region, shopName='') {
    const norm=s=>String(s||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,'').toLowerCase();
    const name=norm(shopName||country),hit=Object.entries(SHOPS).find(([,s])=>(s.aliases||[s.name]).some(n=>norm(n)===name));
    if(!hit)return null;
    const context=String(shopName?country:'')+' '+String(region||'');
    const code=/越南|vietnam|viet nam|\bvn\b/i.test(context)?'VN':/泰国|thailand|\bth\b/i.test(context)?'TH':/菲律宾|philippines|\bph\b/i.test(context)?'PH':/马来西亚|malaysia|\bmy\b/i.test(context)?'MY':null;
    return code&&code!==hit[1].country?null:hit[0];
  }

  // 往前找 BD 最近一条用过的话术（按开头 28 个字比对），跳过跟进和加 LINE
  function lastEntry(S, list, k) {
    for (let j = k, n = 0; j >= 0 && n < 15; j--) {
      if (list[j].sender !== 'bd') continue;
      n++;
      const t = clean(list[j].text).replace(/\s+/g, ' ');
      const hit = S.PRE.find(([entry, p]) => t.startsWith(p) && (!entry.note.startsWith('新增·来自晶晶+欧阳') || t === entry.th.replace(/\s+/g, ' ').trim()));
      if (hit && !/^(8|9) /.test(hit[0].stage)) return hit[0];
    }
    return null;
  }

  // messages: [{sender:'bd'|'creator'|'system', text}]，按时间顺序（插件里的 buffer）
  // shop: 'TH' / 'PH' / 'MY' / 'TH_SWIM'（用 shopFor 或明确手动选择得到）；返回 { reason, rule, items:[entry...] }，items 为空表示需要人工回复
  function suggest(messages, max = 3, shop = 'TH') {
    const S = prep[shop];
    if (!S) return { reason: '这个店还没有话术库', rule: 'noshop', items: [] };
    const pick = (ids) => ids.slice(0, max).map((i) => S.byId.get(i)).filter(Boolean);
    if(['TH_SWIM','PH_SWIM','VN'].includes(shop))messages=(messages||[]).map(m=>m&&({...m,text:String(m.text||'').split('\n').filter(l=>l.trim()!=='F Thailand'&&l.trim()!=='F PHILIPPINES'&&l.trim()!=='Bao Daren VN'&&!/^(?:星期[一二三四五六日天]|周[一二三四五六日天])[，,]?\s*\d{1,2}:\d{2}\s*(?:上午|下午)?$/.test(l.trim())).join('\n')}));
    const list = (messages || []).filter((m) => m && m.sender !== 'system' && String(m.text || '').trim());
    if (!list.length) return { reason: '还没有聊天记录：用开场话术', rule: 'open', items: pick(S.OPEN) };
    let k = list.length - 1;
    if (list[k].sender === 'bd') return { reason: '达人还没回复：可以跟进（注意别连续发太多条）', rule: 'follow', items: pick(S.FOLLOW) };
    const tail = [];
    while (k >= 0 && list[k].sender !== 'bd') tail.unshift(clean(list[k--].text));
    const lastBd = k >= 0 ? clean(list[k].text) : '';
    const prev = lastEntry(S, list, k);
    const flow = prev ? (S.NEXT[prev.id] || []) : [];
    const text = tail.filter((t) => !IMG.test(t)).join('\n');
    if (!text) {
      for (const r of S.IMAGE_RULES) if (new RegExp(r.re, 'i').test(lastBd)) return { reason: r.why, rule: 'image', items: pick(r.ids) };
      if (flow.length) return { reason: '达人发来图片；上一步是「' + prev.scene + '」', rule: 'image', items: pick(flow) };
      return { reason: '达人发来图片：先看一下内容', rule: 'image', items: pick(S.IMAGE_DEFAULT) };
    }
    const hits = S.compiled.filter((r) => r.rx.test(text)||(shop==='VN'&&foldVN(text)===text&&r.rxAscii.test(text)));
    if(['TH_SWIM','PH_SWIM','VN'].includes(shop) && hits.some(h=>h.name.startsWith('manual_'))){const h=hits.find(h=>h.name.startsWith('manual_'));return {reason:h.why,rule:h.name,items:[]};}
    const soft = !hits.length || hits.every((h) => SOFT.has(h.name));
    const ids = [];
    const add = (arr) => { for (const i of arr) if (!ids.includes(i)) ids.push(i); };
    if (soft) { add(flow); hits.forEach((h) => add(h.ids)); } else { hits.forEach((h) => add(h.ids)); add(flow); }
    if (!ids.length) return { reason: '没有匹配到常见问题，请人工回复', rule: 'none', items: [] };
    const why = (soft && flow.length ? ['按流程：上一步是「' + prev.scene + '」'] : []).concat(hits.slice(0, 2).map((h) => h.why));
    return { reason: why.join('；'), rule: hits[0] ? hits[0].name : 'flow', items: pick(ids) };
  }

  // ENTRIES / byId 保留给 0.9.0 的旧调用（泰国店）
  g.BDC_REPLY = { SHOPS, shopFor, suggest, ENTRIES: SHOPS.TH.ENTRIES, byId: prep.TH.byId, shops: Object.keys(SHOPS) };
})(typeof self !== 'undefined' ? self : globalThis);

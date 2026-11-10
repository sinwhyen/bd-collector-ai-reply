// ===== 运行时：按决策 + 聊天选场景，生成规则卡片；给 AI 的场景资料 =====
const BYKEY = Object.fromEntries(DATA.scenarios.map(s => [s.key, s]));
const SHOPS = ['PH']; // 目前只有菲律宾箱包店的场景库
const TRANSLATED = 'AI译文，待当地 BD 校对';
// A03（买样返款开场）发完不用等达人回复，紧接着发 B01-2（详细条款 + 最终询问）——见场景库「下一步动作」
const FOLLOW = { A03: 'B01-2' };
const KW = {
  B03: /no money|wala(?:ng| akong)? ?pera|walang pambili|pambili|wala pa po akong pambili|budget|can'?t afford|cannot afford|kulang (?:ang|yung)? ?pera|make a living|formula|no extra money/i,
  B04: /scam|legit|credib|guarantee|trust you|baka hindi|what if you don'?t|totoo ba|sure ba|niloloko|manloloko|fake|modus|how can i be sure/i,
  B05: /only (?:accept|open to|do)? ?free|free sample(?:s)? (?:only|lang)|no purchase|without (?:any )?purchase|ayoko(?:ng)? (?:bumili|mag-?order)|hindi ako bibili|libre lang|di ako bibili/i,
  D01: /(?:where|how|saan|paano).{0,40}(?:refund|ibalik|bayad)|refund.{0,25}(?:where|how|method|via|thru|through|saan|paano)|\bgcash\b.{0,20}\?|\bmaya\b.{0,20}\?/i,
  D02: /how many (?:videos?|vids?)|ilang (?:video|vid)/i,
  D06: /refund.{0,40}(?:after|once|pag|kapag).{0,25}(?:receiv|matanggap|dumating)|(?:after|pag|kapag).{0,25}(?:receiv|matanggap).{0,40}refund|can i (?:get|have) (?:a )?refund/i,
};
const THANKS = /^(?:thank(?:s| you)?|ty|tysm|salamat|maraming salamat|god bless|okay po|ok po|noted|sige po|welcome)\b[\s\S]{0,40}$|^[\s🙏❤️😊👍🥰💕✨]+$/i;
const VIDEO_LINK = /https?:\/\/|vt\.tiktok|video link|na-?post (?:ko )?na|posted (?:it|the video|na)|uploaded/i;
const isImage = t => /^\[(?:图片|视频|图片\/媒体)\]$/.test(String(t || '').trim());
const role = m => (['bd', '我方'].includes(m.sender || m.role) ? 'bd' : ['creator', '达人'].includes(m.sender || m.role) ? 'creator' : '');
function tail(messages) {
  const rows = (messages || []).filter(m => m && role(m));
  let i = rows.length - 1, bdSince = 0;
  while (i >= 0 && role(rows[i]) === 'bd') { bdSince++; i--; }
  const last = rows.slice(0, i + 1).reverse().find(m => role(m) === 'creator');
  const creatorTail = []; for (let j = i; j >= 0 && role(rows[j]) === 'creator'; j--) creatorTail.unshift(String(rows[j].text || ''));
  return { rows, bdSince, last: last ? String(last.text || '') : '', creatorTail: creatorTail.join('\n') };
}
function keywordScenario(text) { for (const k of ['B05', 'B04', 'B03', 'D06', 'D02', 'D01']) if (KW[k].test(text)) return k; return ''; }
// 返回 { key, why } 或 null（不在场景库里，交给原来的规则推荐）
function match(d, messages, BF) {
  if (!d || !SHOPS.includes(d.shop)) return null;
  const t = tail(messages), said = t.creatorTail || t.last, flow = d.flow || {}, kw = keywordScenario(said);
  const pick = (key, why) => (BYKEY[key] && BYKEY[key].enabled ? { key, why } : null);
  if (d.code === 'free_sample_video') return VIDEO_LINK.test(said) ? pick('F02', '免费样品达人发了视频') : THANKS.test(said.trim()) ? pick('C01-2', '只是道谢') : pick('F01', '免费样品达人，催拍');
  if (d.code === 'reject_qualification') {
    const refundTalk = BF && t.rows.some(m => role(m) === 'bd' && (BF.REFUND_TALK.test(m.text) || BF.stepOf(m.text) >= 1));
    return refundTalk ? pick('A02', '资质不符，但聊天里已有买样返款 / 退款内容') : pick('A01', '资质不符，委婉拒绝');
  }
  if (d.code === 'buy_sample_flow') {
    if (kw && kw !== 'B05' && kw !== 'B03') return pick(kw, '达人在问：' + BYKEY[kw]?.name);
    const n = flow.next, bd = flow.bdStep;
    if (n <= 2) return pick('C00', '达人同意买样返款，开始选品加购物车');
    if (n === 3) return bd === 3 ? pick('C02', '已发领券教程，等达人领券') : pick('C01', '达人发了购物车截图，引导领券');
    if (n === 4) return pick('C03', '达人发了用券后的截图，索要订单截图 / 订单号');
    if (n === 5) return pick('C04', '订单完成，叮嘱后续');
    if (n === 6) return flow.waiting && t.bdSince >= 2 ? pick('D04', '收货很久未回复') : isImage(t.last) ? pick('D05', '达人发了好评截图') : pick('D03', '达人收到货');
    return null;
  }
  if (flow.intro && !flow.agreed) {
    if (kw) return pick(kw, '买样返款介绍后，达人：' + BYKEY[kw]?.name);
    const sentPolicy = BF && t.rows.some(m => role(m) === 'bd' && BF.stepOf(m.text) === 0 && /GCash|24|5[‑-]?star|ad code|1、|1\./i.test(m.text));
    if (!sentPolicy) return pick('B01-2', '已发开场，还没发详细条款');
    if (t.bdSince >= 2) return pick('B02', '已发买样返款介绍，达人长时间未回复');
    return pick('B02', '已发买样返款介绍，继续推进');
  }
  if (d.code === 'buy_sample_refund') return kw === 'B05' ? pick('B05', '达人说只要免费样品') : pick('A03', '资质符合、申请样品：开场推荐买样返款');
  if (d.code === 'not_applicable' && THANKS.test(said.trim())) return pick('C01-2', '只是道谢');
  return null;
}
function cards(key) {
  const s = BYKEY[key]; if (!s) return [];
  const group = (s.together || [])[0] || [], texts = s.refs.filter(r => r.local), inGroup = r => group.includes(r.n);
  const groupTexts = texts.filter(inGroup), alone = texts.filter(r => !inGroup(r));
  const card = (r, scene, order) => {
    const notes = []; if (r.translation) notes.push(TRANSLATED); if (s.handoff && /^是/.test(s.handoff)) notes.push('转人工：' + s.handoff.replace(/^是[，,]?/, ''));
    const img = group.length && inGroup(r) ? s.refs.filter(x => x.image && group.includes(x.n)).map(x => '参考话术' + x.n) : [];
    if (img.length) notes.push('还要手动发图片（' + img.join('、') + '）');
    return { id: s.key + '-' + r.n, sourceId: s.key + ' 参考话术' + r.n, scene: s.id + ' ' + s.name + ' · ' + scene, text: r.local, th: r.local, en: r.en || '', zh: r.zh, note: notes.join('；'), decisionEntry: true, scenario: s.key, sendOrder: order };
  };
  const out = [];
  groupTexts.forEach((r, i) => out.push(card(r, groupTexts.length > 1 ? '依次发送 ' + (i + 1) + '/' + groupTexts.length : '参考话术' + r.n, groupTexts.length > 1 ? (i + 1) + '/' + groupTexts.length : 'G1')));
  alone.forEach(r => out.push(card(r, texts.length > 1 ? '参考话术' + r.n + '（可选）' : '参考话术', '')));
  if (FOLLOW[key]) { const f = cards(FOLLOW[key]); f.forEach(c => { c.scene = '紧接着发 · ' + c.scene; c.followUp = true; }); out.push(...f); }
  return out;
}
const images = key => (BYKEY[key]?.refs || []).filter(r => r.image).map(r => '参考话术' + r.n);
function describe(m) { const s = m && BYKEY[m.key]; return s ? '场景 ' + s.id + ' ' + s.name + '（' + m.why + '）' : ''; }
// 给 AI 的场景资料：合作类型说明 + 流程说明 + 和这次决策同类型（或通用）的启用场景
function forAI(m, d) {
  const typeOf = { free_sample_video: '免费样品', buy_sample_refund: '买样返款', buy_sample_flow: '买样返款', reject_qualification: '通用' }[d && d.code] || '';
  const list = DATA.scenarios.filter(s => s.enabled && (!typeOf || s.type === typeOf || s.type === '通用' || (m && s.key === m.key)));
  return { guide: DATA.guide['AI 回复流程'] || '', types: DATA.types, matched: m ? { key: m.key, why: m.why } : null,
    scenarios: list.map(s => ({ key: s.key, id: s.id, type: s.type, name: s.name, stage: s.stage, must: s.must, mustNot: s.mustNot, creatorSays: s.creatorSays, forbidden: s.forbidden, focus: s.focus, refs: s.refs.filter(r => r.local).map(r => ({ n: r.n, zh: r.zh, local: r.local })), antiExample: s.antiExample, tone: s.tone, handoff: s.handoff, next: s.next })) };
}
g.BDC_SCENARIOS = { DATA, SHOPS, BYKEY, match, cards, images, describe, forAI, keywordScenario, TRANSLATED };
if (typeof module !== 'undefined') module.exports = g.BDC_SCENARIOS;

'use strict';
// 0.9.79 验收：PH 场景库（BD回复场景库_样板_v2.xlsx）——读表、译文、按聊天选场景、规则卡片、AI 请求、自动回复
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), S = W + '/outputs/BD监控-0.9.79', P = W + '/outputs/bd-collector-step1-0.9.79/';
const SC = require(S + '/ph-scenarios.js'), D = require(S + '/decision-layer.js'), B = require(S + '/buy-sample-flow.js'), C = require(S + '/stage1-context.js'), { createStage1 } = require(S + '/stage1-service.js');
const raw = JSON.parse(fs.readFileSync(require('path').resolve('work/scenario-library/ph-scenarios-raw.json'), 'utf8'));
const sc = {}; vm.createContext(sc); vm.runInContext(fs.readFileSync(S + '/reply-lib.js', 'utf8'), sc); const PH = sc.BDC_REPLY.SHOPS.PH.ENTRIES;
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };
const good = { unitsSold: 1899, fulfillmentRate: 96, videoMax: 4170, queriedAt: Date.now() }, bad = { unitsSold: 201, fulfillmentRate: 90, videoMax: 882, queriedAt: Date.now() };
const qq = k => B.qqItems('PH')[k].text, step = k => B.stepItem('PH', k).text;
const intro = [{ sender: 'creator', text: 'Can I request a free sample?' }, { sender: 'bd', text: qq(0) }];
const ev = (msgs, q = good, shop = 'PH') => D.evaluate({ shop, messages: msgs, qualification: q });
(async () => {
  await ok('读表：25 个场景；重复编号、图片、旧格式行都识别出来；状态为空按启用，草稿不给 AI', () => {
    assert.equal(raw.scenarios.length, 25); assert(SC.BYKEY.Z03 && SC.BYKEY.Z03.supplement);
    for (const k of ['B01-2', 'B02-2', 'B03-2', 'C01-2']) assert(raw.scenarios.some(s => s.key === k), k);
    assert(raw.problems.some(p => p.includes('B04 参考话术3 是图片')));
    assert.equal(SC.BYKEY['B03-2'].enabled, false); assert(SC.BYKEY.C00.enabled && /状态为空/.test(SC.BYKEY.C00.status));
    assert.deepEqual(SC.BYKEY.F01.must.length > 0, true); assert(SC.BYKEY.F01.antiExample.includes('错在'));
  });
  await ok('译文：每条文字参考话术都有菲律宾语；和已有原文一样的直接用原文（不标 AI 译文）', () => {
    for (const s of SC.DATA.scenarios) for (const r of s.refs) if (!r.image) assert(r.local && r.local.length > 10, s.key + ' ' + r.n);
    assert.equal(SC.BYKEY.A03.refs[1].local, qq(0)); assert.equal(SC.BYKEY['B01-2'].refs[0].local, qq(1));
    assert.equal(SC.BYKEY.D01.refs[0].local, PH.find(e => e.id === 24).text); assert.equal(SC.BYKEY.D01.refs[0].translation, false);
    assert.equal(SC.BYKEY.B03.refs[0].translation, true);
    assert(SC.cards('B03')[0].note.includes('待当地 BD 校对'));
  });
  const T = (label, msgs, q, key, code) => { const d = ev(msgs, q); assert.equal(d.scenario?.key || null, key, label + ' → ' + JSON.stringify(d.scenario) + ' ' + d.code); if (code) assert.equal(d.code, code, label); return d; };
  await ok('选场景：新达人（资质符合 A03 / 不符 A01）、免费样品 F01/F02、道谢 C01-2', () => {
    T('资质符合申请样品', [{ sender: 'creator', text: 'Hello, can I request a free sample?' }], good, 'B05', 'buy_sample_refund'); T('资质符合问怎么合作', [{ sender: 'creator', text: 'Can we collaborate? How does it work?' }], good, 'A03', 'buy_sample_refund');
    T('资质不符申请样品', [{ sender: 'creator', text: 'Hello, can I request a free sample?' }], bad, 'A01', 'reject_qualification');
    T('资质不符但聊过退款', [{ sender: 'bd', text: step(4) }, { sender: 'creator', text: 'can I get a free sample?' }], bad, 'A02', 'not_applicable'); /* 0.9.79：A02 是退款流程中的达人，不按拒绝检查 */
    T('免费样品催拍', [{ sender: 'bd', text: 'Your product has been approved! It has been packed and will be shipped tomorrow.' }, { sender: 'creator', text: 'Got the sample, thanks!' }], null, 'F01', 'free_sample_video');
    T('免费样品发了视频', [{ sender: 'bd', text: 'Your product has been approved! It has been packed and will be shipped tomorrow.' }, { sender: 'creator', text: "Here's my video! https://vt.tiktok.com/abc" }], null, 'F02', 'free_sample_video');
    T('只是道谢', [{ sender: 'creator', text: 'Thank you! God bless' }], good, 'C01-2');
  });
  await ok('选场景：买样返款介绍后——没钱 B03、质疑 B04、只要免费 B05、还没发条款 B01-2、没回复 B02', () => {
    T('没钱', [...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'sorry po wala po akong pambili' }], good, 'B03');
    T('质疑', [...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'How can I guarantee you will refund me?' }], good, 'B04');
    T('只要免费', [...intro, { sender: 'creator', text: 'I only accept free sample collaborations with no purchase required.' }], good, 'B05');
    T('只发了开场', [...intro, { sender: 'creator', text: 'hmm' }], good, 'B01-2');
    T('达人不回', [...intro, { sender: 'bd', text: qq(1) }, { sender: 'bd', text: qq(2) }], good, 'B02');
  });
  await ok('选场景：达人同意后按优惠券流程 C00 → C01 → C02 → C03 → C04 → D03；中途提问 D01/D02', () => {
    const agreed = [...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'Okay, I agree.' }];
    T('同意', agreed, good, 'C00', 'buy_sample_flow');
    const s2 = [...agreed, { sender: 'bd', text: step(1) }, { sender: 'bd', text: step(2) }];
    T('购物车截图', [...s2, { sender: 'creator', text: '[图片]' }], good, 'C01');
    const s3 = [...s2, { sender: 'creator', text: '[图片]' }, { sender: 'bd', text: step(3) }];
    T('等领券', [...s3, { sender: 'creator', text: 'ok' }], good, 'C02');
    T('用券后截图', [...s3, { sender: 'creator', text: '[图片]' }], good, 'C03');
    const s4 = [...s3, { sender: 'creator', text: '[图片]' }, { sender: 'bd', text: step(4) }];
    T('订单号', [...s4, { sender: 'creator', text: '579123456789012345' }], good, 'C04');
    T('收到货', [...s4, { sender: 'creator', text: '579123456789012345' }, { sender: 'bd', text: step(5) }, { sender: 'creator', text: 'I received it, what next?' }], good, 'D03');
    T('问退款方式', [...s2, { sender: 'creator', text: 'If a refund is issued, where should it be sent?' }], good, 'D01');
    T('问几个视频', [...s2, { sender: 'creator', text: "I'd like to ask how many videos I need to make?" }], good, 'D02');
  });
  await ok('规则卡片：决策条写场景；A03 三选一 + 紧接着 B01-2 两条；C00 依次发送 1/2 2/2；TH 店不受影响', () => {
    let d = ev([{ sender: 'creator', text: 'Can we collaborate? How does it work?' }]);
    assert(D.describe(d).includes('场景 A03'));
    let r = D.ruleOverride(d); assert.equal(r.rule, 'ph_scenario'); assert.deepEqual(r.items.map(i => i.sendOrder), ['', '', '', '1/2', '2/2']); assert(r.items.slice(3).every(i => i.followUp));
    d = ev([...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'ok' }]); r = D.ruleOverride(d); assert.deepEqual(r.items.map(i => i.id), ['C00-1', 'C00-2']); assert(r.items[0].note.includes('转人工'));
    const th = ev([{ sender: 'creator', text: 'Hello, can I request a free sample?' }], good, 'TH'); assert.equal(th.scenario, null); assert.equal(D.ruleOverride(th).items[0].id, 'QQ1');
  });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd69-'));
  for (const f of ['reply-lib.js', 'gateway-smoke-proof.json', 'stage1-settings.json', 'human-test-manuals.json']) fs.copyFileSync(S + '/' + f, tmp + '/' + f);
  fs.symlinkSync(S + '/local-knowledge', tmp + '/local-knowledge', 'dir');
  const service = createStage1({ root: tmp, policyReader: () => ({ route: { kind: 'http-connect', host: '127.0.0.1', port: 10913 } }), clientFactory: async () => ({}) });
  const pv = async (shop, name, msgs) => { const ctx = C.prepare(msgs); ctx.creatorQualification = good; return service.preview({ clientId: 'a', conversationToken: 't', shopCode: shop, shop: name, shopId: '', shopRegion: shop.slice(0, 2), category: '箱包', manualShopSelection: true, context: ctx }); };
  await ok('AI 请求：PH 带场景库（类型说明、流程、同类场景、匹配结果）且标准话术 = 场景参考话术；TH 不带', async () => {
    const p = await pv('PH', 'Bao Daren PH', [...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'sorry po wala po akong pambili' }]);
    assert(p.ok, JSON.stringify(p)); const d = JSON.parse(p.inputPreview.messages[0].content);
    assert.equal(d.scenarioLibrary.matched.key, 'B03'); assert(d.scenarioLibrary.types.length === 3); assert(d.scenarioLibrary.guide.includes('合作类型'));
    assert(d.scenarioLibrary.scenarios.every(s => s.key !== 'B03-2')); assert.deepEqual(d.standardReplies.map(x => x.sourceId), ['B03 参考话术1']);
    assert(p.inputPreview.system.includes('scenarioLibrary是本店场景库'));
    const t = await pv('TH', 'Bao Daren TH', [{ sender: 'creator', text: 'Hello, can I request a free sample?' }]); assert(t.ok); assert(!JSON.parse(t.inputPreview.messages[0].content).scenarioLibrary);
  });
  // ---- 自动回复：依次发送的组、A03 后紧接着发、转人工 ----
  const src = fs.readFileSync(P + 'content.js', 'utf8'), slice = src.slice(src.indexOf('  // ===== 0.9.79 自动回复「未回复」达人 ====='), src.indexOf('  function trackAIPick('));
  function world(cards, decisions, ai = {}) {
    let now = 1e12, scans = 0; class FD extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
    const calls = [], state = { open: '' }, store = {};
    const ctx = { console: { log() {} }, Date: FD, Math, Set, Error, Promise, setTimeout, String, Number, Object, JSON, Infinity, BDC_SCENARIOS: SC, BDC_DECISION: D,
      document: { visibilityState: 'visible', querySelector: () => ({}) }, confirm: () => true, contextAlive: () => true, sleep: ms => { now += ms; return Promise.resolve(); }, nameKey: s => String(s).toLowerCase(),
      runState: {}, config: {}, saveConfig: async () => {}, ui: null, getLocal: async k => store[k], setLocal: async (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); },
      AUTO_SELECTORS: { wheelContent: 'x' }, INVITE_CONFIRM_MS: 50, inviteNormalize: t => String(t || '').replace(/\s+/g, ''), invitationMessageText: () => 'chat:' + state.open, inviteBlockReason: () => '', inviteEditorText: () => '',
      inviteLastMessage: () => ({ count: state.count || 0, last: state.sent ? { sender: 'bd', text: state.sent } : null }), readCard: () => ({ name: state.open, header: state.open }),
      autoWait: async (check, timeout, reason) => { for (const end = now + timeout; now < end; now += 200) if (check()) return; throw new Error(reason); },
      scan: async () => { ctx.card = { name: state.open }; }, sameAsHeader: c => !!c && c.name === state.open, qualificationCurrent: () => ({ ok: 1 }), qualificationTick: async () => {}, qualificationView: () => ({ text: '条件符合' }),
      replyShop: () => 'PH', englishOnly: () => false, replyLanguage: () => 'local', replyText: e => e.text || e.th, currentDecision: () => decisions[state.open],
      updateReply: () => { ctx.rp = { data: { items: D.ruleOverride(decisions[state.open]).items } }; }, generateAI: async () => { ctx.aiView = ai[state.open] || { cards: [], error: 'AI 测试关闭', handoff: false }; },
      aiView: { cards: [] }, rp: null, card: null,
      mainRequest: async (type, name, t, extra = {}) => { calls.push([type, name, extra.text]); if (type === 'BD_UNREPLIED_LIST') { if (++scans >= 4) ctx.AR.autoReply.stop = true; return { cards: cards.map(c => ({ ...c })) }; }
        if (type === 'BD_OPEN_CARD') { state.open = name; const c = cards.find(x => x.name === name); if (c) c.unread = 0; return {}; }
        if (type === 'BD_INVITE_SEND') { state.sent = extra.text; state.count = (state.count || 0) + 1; return {}; } return {}; } };
    vm.createContext(ctx); vm.runInContext(slice + ';globalThis.AR={autoReply,runAutoReply};', ctx); ctx.renderAutoReply = () => {}; ctx.AR.autoReply.dry = false;
    return { calls, AR: ctx.AR, store };
  }
  await ok('自动回复：C00 两条按顺序发（规则原文）并因「转人工发送商品 ID」进待人工；A03 = AI 一条 + 紧接着 B01-2 两条', async () => {
    const dC00 = ev([...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'ok' }]), dA03 = ev([{ sender: 'creator', text: 'Can we collaborate? How does it work?' }]);
    const w = world([{ name: 'agree', unread: 1, sig: 'a' }, { name: 'newbie', unread: 1, sig: 'b' }], { agree: dC00, newbie: dA03 }, { newbie: { cards: [{ local: 'AI-OPENING', blocked: false }], best: 1, handoff: false, analysis: { scenario: 'A03' } } });
    await w.AR.runAutoReply();
    const sends = w.calls.filter(c => c[0] === 'BD_INVITE_SEND');
    assert.deepEqual(sends.filter(c => c[1] === 'agree').map(c => c[2]), [SC.cards('C00')[0].text, SC.cards('C00')[1].text]);
    assert(/转人工发送商品ID/.test(w.store.bdAutoReplyState.manual.agree.reason));
    assert.deepEqual(sends.filter(c => c[1] === 'newbie').map(c => c[2]), ['AI-OPENING', qq(1), qq(2)]);
    assert(!w.store.bdAutoReplyState.manual.newbie);
  });
  await ok('自动回复：B04 质疑 → 带图片的那组：发文字后进待人工提示手动发图片', async () => {
    const d = ev([...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'How can I guarantee you will refund me?' }]);
    const w = world([{ name: 'doubt', unread: 1, sig: 'x' }], { doubt: d }); await w.AR.runAutoReply();
    assert.deepEqual(w.calls.filter(c => c[0] === 'BD_INVITE_SEND').map(c => c[2]), [SC.cards('B04')[0].text]);
    assert(/手动发图片/.test(w.store.bdAutoReplyState.manual.doubt.reason));
  });
  console.log({ passed: n, realModelCalls: 0 });
})().catch(e => { console.error(e); process.exit(1); });

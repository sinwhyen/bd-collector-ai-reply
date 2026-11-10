'use strict';
// 0.9.64 自动回复流程测试：把 content.js 里自动回复那一段放进沙盒，页面 / 主环境 / AI 全用替身
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), dir = W + '/outputs/bd-collector-step1-0.9.64/';
const src = fs.readFileSync(dir + 'content.js', 'utf8');
const slice = src.slice(src.indexOf('  // ===== 0.9.64 自动回复「未回复」达人 ====='), src.indexOf('  function trackAIPick('));
const D = require(dir + 'decision-layer.js');
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };

function world({ cards, qual = {}, decisions = {}, ai = {}, rules = {}, sendFail = {} }) {
  const calls = [], state = { open: '' };
  // 假时钟：sleep / 等待只推进时间，不真等
  let now = 1e12; class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const ctx = {
    console: { log() {} }, Date: FakeDate, Math, Set, Error, Promise, setTimeout, String, Number, Object, JSON,
    document: { visibilityState: 'visible', querySelector: () => ({}) },
    confirm: () => true, contextAlive: () => true, sleep: (ms) => { now += ms; return Promise.resolve(); }, nameKey: s => String(s).toLowerCase(),
    runState: {}, config: {}, ui: null, BDC_DECISION: D,
    AUTO_SELECTORS: { wheelContent: 'x' }, INVITE_CONFIRM_MS: 50,
    inviteNormalize: t => String(t || '').replace(/\s+/g, ''), invitationMessageText: () => 'chat:' + state.open,
    inviteBlockReason: () => '', inviteEditorText: () => '',
    inviteLastMessage: () => ({ count: state.sent ? 1 : 0, last: state.sent ? { sender: 'bd', text: state.sent } : null }),
    readCard: () => ({ name: state.open, header: state.open }),
    autoWait: async (check, timeout, reason) => { for (const end = now + timeout; now < end; now += 200) if (check()) return; throw new Error(reason); },
    scan: async () => { ctx.card = { name: state.open }; }, sameAsHeader: c => !!c && c.name === state.open,
    qualificationCurrent: () => qual[state.open] === undefined ? null : qual[state.open],
    qualificationTick: async () => { calls.push(['qualification', state.open]); },
    qualificationView: () => ({ text: qual[state.open] ? '条件符合' : '人工判断：缺少资质' }),
    replyShop: () => 'PH', replyLanguage: () => 'local', replyText: (e) => e.text || e.th,
    currentDecision: () => decisions[state.open] || { code: 'not_applicable' },
    updateReply: () => { ctx.rp = { data: { items: rules[state.open] || [{ id: 1, scene: '规则第一条', text: 'RULE-' + state.open }] } }; },
    generateAI: async () => { const a = ai[state.open]; ctx.aiView = a || { cards: [], error: 'AI请求未成功：网关超时', handoff: false }; },
    aiView: { cards: [] }, rp: null, card: null,
    mainRequest: async (type, name, t, extra = {}) => {
      calls.push([type, name, extra.text]);
      if (type === 'BD_UNREPLIED_LIST') return { cards: cards.filter(c => !c.replied) };
      if (type === 'BD_OPEN_CARD') { state.open = name; ctx.card = { name }; return {}; }
      if (type === 'BD_INVITE_DRY') return {};
      if (type === 'BD_INVITE_SEND') { if (sendFail[name]) { const e = new Error('发送按钮无效'); e.data = { clicked: false }; throw e; } state.sent = extra.text; const c = cards.find(x => x.name === name); if (c) c.replied = true; return {}; }
      throw new Error('unexpected ' + type);
    },
  };
  vm.createContext(ctx);
  vm.runInContext(slice + '\n;globalThis.AR={autoReply,runAutoReply};', ctx);
  ctx.renderAutoReply = () => {};
  return { ctx, calls, AR: ctx.AR };
}
const sends = calls => calls.filter(c => c[0] === 'BD_INVITE_SEND' || c[0] === 'BD_INVITE_DRY');
(async () => {
  const pending = { code: 'pending', qualification: { status: 'manual' } }, refund = { code: 'buy_sample_refund', qualification: { status: 'pass' } };
  const aiCards = (who) => ({ cards: [{ local: 'AI1-' + who, blocked: false }, { local: 'AI2-' + who, blocked: false }], best: 2, handoff: false });
  {
    const cards = [{ name: 'balbinfinds' }, { name: 'rachel' }, { name: 'jayehero', starred: true }, { name: 'kayce', starred: true }];
    const { calls, AR } = world({ cards, qual: { jayehero: null, kayce: { ok: 1 }, balbinfinds: { ok: 1 }, rachel: { ok: 1 } },
      decisions: { jayehero: pending, kayce: refund },
      ai: { balbinfinds: aiCards('b'), kayce: { cards: [], error: 'x', handoff: true } },
      rules: { kayce: D.ruleOverride(D.evaluate({ shop: 'PH', messages: [{ sender: 'creator', text: 'free sample?' }], qualification: { unitsSold: 900, fulfillmentRate: 90, videoMax: 5000 } })).items } });
    AR.autoReply.dry = false; await AR.runAutoReply();
    const s = sends(calls);
    await ok('real run: starred creators first, then the rest; every unreplied creator handled once', () => {
      assert.deepEqual(s.map(x => x[1]), ['jayehero', 'kayce', 'balbinfinds', 'rachel']);
      assert(s.every(x => x[0] === 'BD_INVITE_SEND'));
    });
    await ok('qualification not confirmed → queried first, then jj,1 rejection sent', () => {
      assert(calls.some(c => c[0] === 'qualification' && c[1] === 'jayehero'));
      assert.equal(s[0][2], D.entry('PH').text);
    });
    await ok('buy_sample_refund with AI handoff → rule card plan B (qq,4) only, one message', () => {
      assert.equal(s[1][2], D.ruleOverride({ code: 'buy_sample_refund', shop: 'PH', manual: false, qualification: {} }).items[3].text);
      assert.equal(s.filter(x => x[1] === 'kayce').length, 1);
    });
    await ok('AI best card is sent; AI failure falls back to rule card 1', () => {
      assert.equal(s[2][2], 'AI2-b'); assert.equal(s[3][2], 'RULE-rachel');
    });
    await ok('status counts and log', () => { assert.equal(AR.autoReply.stats.sent, 4); assert(AR.autoReply.log.some(l => l.includes('「未回复」列表已处理完'))); });
  }
  {
    const cards = [{ name: 'a1' }, { name: 'a2', starred: true }];
    const { calls, AR } = world({ cards, qual: { a1: { ok: 1 }, a2: { ok: 1 } }, ai: { a1: aiCards('1'), a2: aiCards('2') } });
    AR.autoReply.dry = true; await AR.runAutoReply();
    await ok('dry run: fills only (BD_INVITE_DRY), never sends, ends after the visible list', () => {
      assert.deepEqual(sends(calls).map(x => x[0] + ':' + x[1]), ['BD_INVITE_DRY:a2', 'BD_INVITE_DRY:a1']);
      assert.equal(AR.autoReply.stats.filled, 2); assert(!calls.some(c => c[0] === 'BD_INVITE_SEND'));
    });
  }
  {
    const cards = [{ name: 'b1' }, { name: 'b2' }, { name: 'b3' }];
    const w = world({ cards, qual: { b1: { ok: 1 }, b2: { ok: 1 }, b3: { ok: 1 } } });
    const orig = w.ctx.mainRequest;
    w.ctx.mainRequest = async (...a) => { const r = await orig(...a); if (a[0] === 'BD_INVITE_SEND') w.AR.autoReply.stop = true; return r; };
    w.AR.autoReply.dry = false; await w.AR.runAutoReply();
    await ok('stop button: finishes the current creator, then stops', () => { assert.equal(sends(w.calls).length, 1); assert.equal(w.AR.autoReply.running, false); assert(w.AR.autoReply.log.some(l => l.includes('已停止'))); });
  }
  {
    const cards = [{ name: 'c1' }, { name: 'c2' }];
    const { calls, AR } = world({ cards, qual: { c1: { ok: 1 }, c2: { ok: 1 } }, sendFail: { c1: true } });
    AR.autoReply.dry = false; await AR.runAutoReply();
    await ok('a failed send is logged, not retried, and the run moves on', () => { assert.deepEqual(sends(calls).map(x => x[1]), ['c1', 'c2']); assert.equal(AR.autoReply.stats.fail, 1); assert.equal(AR.autoReply.stats.sent, 1); });
  }
  {
    const cards = [{ name: 'lori' }];
    const free = { code: 'free_sample_video', freeSample: { matched: true, time: '2026-11-02 10:15', quote: 'Your product has been approved', label: '样品批准 / 打包 / 发货' }, qualification: { status: 'fail' } };
    const { calls, AR } = world({ cards, qual: {}, decisions: { lori: free }, rules: { lori: [{ id: 'FSV1', scene: '免费样品 · 催发带货视频', text: 'VIDEO-lori' }] } });
    AR.autoReply.dry = false; await AR.runAutoReply();
    await ok('0.9.64 free-sample creator: no qualification lookup, no jj,1; video reminder sent; basis logged', () => {
      assert(!calls.some(c => c[0] === 'qualification')); assert.deepEqual(sends(calls).map(x => x[2]), ['VIDEO-lori']);
      assert(AR.autoReply.log.some(l => l.includes('不查资质'))); assert(AR.autoReply.log.some(l => l.includes('2026-11-02 10:15')));
    });
  }
  console.log({ passed: n });
})().catch(e => { console.error(e); process.exit(1); });

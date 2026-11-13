'use strict';
// 0.9.90 自动回复排序测试：每处理完一个达人重新扫描；星标未读优先；同一条消息只处理一次；待人工；每日上限；同一达人间隔
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), dir = W + '/outputs/bd-collector-step1-0.9.90/';
const src = fs.readFileSync(dir + 'content.js', 'utf8');
const start = src.indexOf('  // ===== 0.9.90 自动回复「未回复」达人 =====');
assert(start > 0, 'auto-reply section marker');
const slice = src.slice(start, src.indexOf('  function trackAIPick('));
const D = require(dir + 'decision-layer.js');
const ARCHIVE = require(dir + 'auto-reply-archive.js');
const crypto = require('crypto');
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };

// cards: [{name, starred, unread, sig}]；页面行为：打开会话 → 未读清零；正式发送 → 从「未回复」列表消失
function world(cards, { dry = true, decisions = {}, ai = {}, blocked = {}, settings = {}, onProcessed = () => {}, maxScans = 60, qual = {} } = {}) {
  const calls = [], processed = [], state = { open: '' }, store = {};
  let now = 1e12, scans = 0; class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const ctx = {
    BDC_AUTO_REPLY_ARCHIVE: ARCHIVE, crypto,
    chrome: { storage: { local: { set: async value => Object.assign(store, JSON.parse(JSON.stringify(value))), get: async keys => keys === null ? {...store} : Object.fromEntries((Array.isArray(keys)?keys:[keys]).filter(k => k in store).map(k => [k,store[k]])), getKeys: async () => Object.keys(store) } } },
    aiShopInfo: () => ({shop:'Bao Daren PH',shopCode:'PH',shopId:'test-shop-PH'}),
    cleanBuffer: () => [{sender:'creator',text:'Can I request a sample?',time:'2026-11-11 10:00:00'}],
    selectedAIModel: () => 'claude-haiku-4-5-20251001', stage1Key: () => state.open,
    console: { log() {} }, Date: FakeDate, Math, Set, Error, Promise, setTimeout, String, Number, Object, JSON, Infinity,
    document: { visibilityState: 'visible', querySelector: () => ({}) },
    confirm: () => true, contextAlive: () => true, sleep: ms => { now += ms; return Promise.resolve(); }, nameKey: s => String(s).toLowerCase(),
    runState: {}, config: { autoReply: settings }, saveConfig: async () => {}, ui: null, BDC_DECISION: D,
    getLocal: async k => store[k] && JSON.parse(JSON.stringify(store[k])), setLocal: async (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); return true; },
    AUTO_SELECTORS: { wheelContent: 'x' }, INVITE_CONFIRM_MS: 50,
    inviteNormalize: t => String(t || '').replace(/\s+/g, ''), invitationMessageText: () => 'chat:' + state.open,
    inviteBlockReason: name => blocked[name] || '', inviteEditorText: () => '',
    inviteLastMessage: () => ({ count: state.count || 0, last: state.sent ? { sender: 'bd', text: state.sent } : null }),
    readCard: () => ({ name: state.open, header: state.open }),
    autoWait: async (check, timeout, reason) => { for (const end = now + timeout; now < end; now += 200) if (check()) return; throw new Error(reason); },
    scan: async () => { ctx.card = { name: state.open }; }, sameAsHeader: c => !!c && c.name === state.open,
    qualificationCurrent: () => (qual[state.open] === undefined ? { ok: 1 } : qual[state.open]),
    qualificationTick: async () => { calls.push(['qualification', state.open]); },
    qualificationView: () => ({ text: '条件符合' }),
    replyShop: () => 'PH', englishOnly: () => false, replyLanguage: () => 'local', replyText: e => e.text || e.th,
    currentDecision: () => decisions[state.open] || { code: 'not_applicable' },
    updateReply: () => { ctx.rp = { data: { items: [{ id: 1, scene: '规则第一条', text: 'RULE-' + state.open }] } }; },
    generateAI: async () => { ctx.aiView = ai[state.open] || { key:state.open, analysis:{stage:'寄样',intent:'样品咨询',nextStep:'确认样品流程'},preview:{requestId:'mock-request',inputTokens:50,outputTokens:20}, cards: [{ local: 'AI-' + state.open, blocked: false }], best: 1, handoff: false }; },
    aiView: { cards: [] }, rp: null, card: null,
    mainRequest: async (type, name, t, extra = {}) => {
      calls.push([type, name, extra.text]);
      if (type === 'BD_UNREPLIED_LIST') { if (++scans >= maxScans) ctx.AR.autoReply.stop = true; return { cards: cards.map(c => ({ ...c })) }; }
      if (type === 'BD_OPEN_CARD') { state.open = name; const c = cards.find(x => x.name === name); if (c && !c.sticky) c.unread = 0; return {}; }
      if (type === 'BD_INVITE_DRY' || type === 'BD_INVITE_SEND') {
        if (type === 'BD_INVITE_SEND') { state.sent = extra.text; state.count = (state.count || 0) + 1; const i = cards.findIndex(x => x.name === name); if (i >= 0 && !cards[i].sticky) cards.splice(i, 1); }
        processed.push({ name, at: now }); onProcessed(name, processed.length, cards, () => now); return {};
      }
      throw new Error('unexpected ' + type);
    },
  };
  vm.createContext(ctx);
  vm.runInContext(slice + '\n;globalThis.AR={autoReply,runAutoReply,arChoose};', ctx);
  ctx.renderAutoReply = () => {};
  ctx.AR.autoReply.dry = dry;
  return { ctx, calls, processed, store, AR: ctx.AR, now: () => now };
}
const names = p => p.map(x => x.name);
module.exports = { world };
if (require.main === module) (async () => {
  {
    const cards = [{ name: 'n1', unread: 1, sig: 'a' }, { name: 's1', starred: true, unread: 2, sig: 'b' }, { name: 'n2', unread: 1, sig: 'c' }, { name: 's2', starred: true, unread: 1, sig: 'd' }, { name: 'n3', unread: 3, sig: 'e' }, { name: 'read', unread: 0, sig: 'f' }];
    const w = world(cards, { maxScans: 12 }); await w.AR.runAutoReply();
    await ok('验收1 2 个星标未读 + 3 个普通未读：先依次处理 2 个星标（列表从上往下），再处理普通；没有未读的不选', () => {
      assert.deepEqual(names(w.processed), ['s1', 's2', 'n1', 'n2', 'n3']);
    });
    await ok('每轮日志写出星标未读数、普通未读数、选中谁和原因', () => {
      assert(w.AR.autoReply.log.some(l => l.includes('扫描：星标未读 2，普通未读 3；选中 s1（星标未读）')));
      assert(w.AR.autoReply.log.some(l => l.includes('选中 n1（普通未读）')));
    });
  }
  {
    const cards = [{ name: 'n1', unread: 1, sig: 'a' }, { name: 'n2', unread: 1, sig: 'b' }, { name: 's9', starred: true, unread: 0, sig: 'old' }];
    const w = world(cards, { maxScans: 10, onProcessed: (name, k, list) => { if (name === 'n1') { const s = list.find(x => x.name === 's9'); s.unread = 1; s.sig = 'new message'; } } });
    await w.AR.runAutoReply();
    await ok('验收2 处理普通达人 n1 时星标达人发来新消息：下一个就是这个星标达人，然后才是 n2', () => assert.deepEqual(names(w.processed), ['n1', 's9', 'n2']));
  }
  {
    const cards = [{ name: 'x', unread: 1, sig: 'm1' }, { name: 'y', unread: 1, sig: 'm2' }];
    const w = world(cards, { maxScans: 30, onProcessed: (name, k, list) => { if (name === 'x' && k === 1) { const c = list.find(z => z.name === 'x'); c.unread = 1; c.sig = 'm3 新消息'; } } });
    await w.AR.runAutoReply();
    await ok('验收3 刚回复过的达人又发来新消息：重新被选中，且距上次至少 60 秒（中间先处理别人）', () => {
      assert.deepEqual(names(w.processed), ['x', 'y', 'x']);
      assert(w.processed[2].at - w.processed[0].at >= 60000);
    });
  }
  {
    const cards = [{ name: 'blk', unread: 2, sig: 'a', sticky: true }, { name: 'ok1', unread: 1, sig: 'b' }];
    const w = world(cards, { maxScans: 8, blocked: { blk: '会话被屏蔽，无法发送' } });
    await w.AR.runAutoReply();
    await ok('验收4 跳过 / 转人工的达人：进入待人工，即使一直显示未读也不再被选中', () => {
      assert.equal(w.calls.filter(c => c[0] === 'BD_OPEN_CARD' && c[1] === 'blk').length, 1);
      assert.deepEqual(names(w.processed), ['ok1']);
      assert.equal(w.store.bdAutoReplyState.manual.blk.reason, '会话被屏蔽，无法发送');
      assert(w.AR.autoReply.log.some(l => l.includes('blk（待人工：会话被屏蔽，无法发送）')));
    });
    cards.splice(0, 1); w.AR.autoReply.stop = false;
    const w2 = world(cards, { maxScans: 2 }); w2.store.bdAutoReplyState = w.store.bdAutoReplyState; await w2.AR.runAutoReply();
    await ok('待人工的达人 BD 回复后离开「未回复」列表：自动移出待人工', () => { assert(!w2.store.bdAutoReplyState.manual.blk); });
  }
  {
    const cards = [{ name: 'same', unread: 1, sig: 'unchanged', sticky: true }];
    const w = world(cards, { maxScans: 6 }); await w.AR.runAutoReply();
    await ok('同一条达人消息只处理一次：未读红点没消失但没有新消息，不再选中', () => { assert.deepEqual(names(w.processed), ['same']); assert(w.AR.autoReply.log.some(l => l.includes('没有新消息'))); });
  }
  {
    let i = 0; const cards = [{ name: 'chatty', unread: 1, sig: 's0' }];
    const w = world(cards, { dry: false, maxScans: 40, settings: { dailyMax: 2 }, onProcessed: (name, k, list) => { list.push({ name: 'chatty', unread: 1, sig: 's' + (++i) }); } });
    await w.AR.runAutoReply();
    await ok('每个达人每天自动回复上限（这里设 2）：到上限转待人工，不再发', () => {
      assert.equal(w.calls.filter(c => c[0] === 'BD_INVITE_SEND').length, 2);
      assert(/今日自动回复已达上限 2 次/.test(w.store.bdAutoReplyState.manual.chatty.reason));
    });
  }
  {
    const cards = [{ name: 'gone', unread: 1, sig: 'z' }];
    const w = world(cards, { maxScans: 4 }); await w.AR.runAutoReply();
    await ok('列表没有未读时按设置每 30 秒重扫一次，直到点停止', () => {
      const scans = w.calls.filter(c => c[0] === 'BD_UNREPLIED_LIST').length; assert.equal(scans, 4);
      assert(w.now() - 1e12 >= 30000 * 2);
    });
  }
  {
    const pending = { code: 'pending', qualification: { status: 'manual' } }, free = { code: 'free_sample_video', freeSample: { matched: true, time: '11-02', quote: 'approved', label: '样品批准' } };
    const cards = [{ name: 'p', unread: 1, sig: 'a' }, { name: 'f', starred: true, unread: 1, sig: 'b' }];
    const w = world(cards, { dry: false, maxScans: 4, decisions: { p: pending, f: free }, qual: { p: null } });
    await w.AR.runAutoReply();
    await ok('原有规则不变：资质未确认先查再发 jj,1；免费样品达人不查资质', () => {
      const sends = w.calls.filter(c => c[0] === 'BD_INVITE_SEND');
      assert.deepEqual(sends.map(c => c[1]), ['f', 'p']); assert.equal(sends[1][2], D.entry('PH').text);
      assert(!w.calls.some(c => c[0] === 'qualification' && c[1] === 'f')); assert(w.calls.some(c => c[0] === 'qualification' && c[1] === 'p'));
    });
  }
  console.log({ passed: n });
})().catch(e => { console.error(e); process.exit(1); });

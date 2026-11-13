'use strict';
// 0.9.77：切换达人时资质查询不再卡在「资质待查询」——用 content.js 里真实的资质查询代码 + 模拟页面
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict');
const P = path.resolve(__dirname, '../../outputs/bd-collector-step1-0.9.77') + '/', Q = require(P + 'creator-qualification.js');
const src = fs.readFileSync(P + 'content.js', 'utf8'), slice = src.slice(src.indexOf('  let qualificationFailed'), src.indexOf("  document.addEventListener('focusout'"));
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function world() {
  const lookups = [], store = {};
  const ctx = { console: { log() {} }, setTimeout, Date, Error, String, Object, JSON, Promise, URL, BDC_QUALIFICATION: Q, location: { href: 'https://seller.tiktok.com/im?shop_id=861' },
    document: { activeElement: null, visibilityState: 'visible' }, host: null, ui: null, config: {}, runState: {}, leaseView: {}, card: null,
    contextAlive: () => true, isDetailPage: () => false, sameAsHeader: c => !!(c && c.name && c.header && c.name.toLowerCase() === c.header.toLowerCase()),
    getLocal: async k => store[k], updateReply() {}, taskShop: () => 'PH',
    chrome: { runtime: { sendMessage: async () => ({ ok: true }) } },
    acquireDetail: async (_, o) => { lookups.push(o.cname); await wait(ctx.lookupMs || 50); const q = { unitsSold: 900, fulfillmentRate: 95, videoViews: [5000], queriedAt: Date.now(), readerVersion: 58 }; store.bdCreatorQualifications = { ...(store.bdCreatorQualifications || {}), [Q.key('861', o.cname)]: q }; return { ok: true, qualification: q }; } };
  vm.createContext(ctx); vm.runInContext(slice + ';globalThis.T={qualificationTick,qualificationView};', ctx);
  return { ctx, lookups, T: ctx.T, show: c => { ctx.card = c; } };
}
(async () => {
  await ok('资料卡名字被网页翻译（它的。aliziaaa ≠ its.aliziaaa）：不再静默等待，写出原因并自动同步，不绕过身份核对', async () => {
    const w = world(); w.show({ name: '它的。aliziaaa', header: 'its.aliziaaa' }); await w.T.qualificationTick();
    assert.equal(w.lookups.length, 0); assert(/还对不上.*自动同步/.test(w.T.qualificationView().text));
    w.show({name:'its.aliziaaa',header:'its.aliziaaa'});await w.T.qualificationTick();assert.deepEqual(w.lookups,['its.aliziaaa']);
  });
  await ok('查 A 的时候切到 B：显示「上一个达人还在查询」，A 查完自动查 B，不用等页面变化', async () => {
    const w = world(); w.ctx.lookupMs = 200;
    w.show({ name: 'alice', header: 'alice' }); const a = w.T.qualificationTick(); await wait(20);
    w.show({ name: 'bob', header: 'bob' }); await w.T.qualificationTick();
    assert(/上一个达人的资质还在查询/.test(w.T.qualificationView().text));
    await a; await wait(600);
    assert.deepEqual(w.lookups, ['alice', 'bob']); assert(/条件符合/.test(w.T.qualificationView().text));
  });
  await ok('资料卡还没出来：写出原因', async () => { const w = world(); w.show({ name: '', header: 'x' }); await w.T.qualificationTick(); assert(/等右侧资料卡出现/.test(w.T.qualificationView().text)); });
  await ok('切回已查过的达人：直接显示结果，不重复查', async () => {
    const w = world(); w.show({ name: 'alice', header: 'alice' }); await w.T.qualificationTick(); w.show({ name: 'bob', header: 'bob' }); await w.T.qualificationTick(); w.show({ name: 'alice', header: 'alice' }); await w.T.qualificationTick();
    assert.deepEqual(w.lookups, ['alice', 'bob']); assert(/条件符合/.test(w.T.qualificationView().text));
  });
  await ok('右侧整个面板不翻译；免费样品达人显示「不查资质」', async () => {
    assert(fs.readFileSync(P + 'main-world.js', 'utf8').includes("'#workbench-container', '#workbench-container [class*=\"nickname\" i]'"));
    assert(src.includes("qualificationPending='已合作的免费样品达人，不查资质'"));
  });
  console.log({ passed: n });
})().catch(e => { console.error(e); process.exit(1); });

'use strict';
// 0.9.83：切换达人时资质查询不再卡在「资质待查询」——用 content.js 里真实的资质查询代码 + 模拟页面
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict');
const P = path.resolve(__dirname, '../../outputs/bd-collector-step1-0.9.83') + '/', Q = require(P + 'creator-qualification.js');
const src = fs.readFileSync(P + 'content.js', 'utf8'), slice = src.slice(src.indexOf('  let qualificationFailed'), src.indexOf("  document.addEventListener('focusout'"));
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };
const wait = ms => new Promise(r => setTimeout(r, ms));
function world() {
  const lookups = [], store = {};
  const ctx = { console: { log() {} }, setTimeout, Date, Error, String, Object, JSON, Promise, URL, BDC_QUALIFICATION: Q, location: { href: 'https://seller.tiktok.com/im?shop_id=861' },
    nameKey:x=>String(x||'').trim().toLowerCase(), document: { activeElement: null, visibilityState: 'visible' }, host: null, ui: null, config: {}, runState: {}, leaseView: {}, card: null,
    recommendationReady:()=>true, readCard:()=>ctx.liveCard===undefined?ctx.card:ctx.liveCard, contextAlive: () => true, isDetailPage: () => false, sameAsHeader: c => !!(c && c.name && c.header && c.name.toLowerCase() === c.header.toLowerCase()),
    getLocal: async k => store[k], updateReply() {}, taskShop: () => 'PH',
    chrome: { runtime: { sendMessage: async () => ({ ok: true }) } },
    acquireDetail: async (_, o) => { lookups.push(o.cname); await wait(ctx.lookupMs || 50); if(ctx.failName===o.cname)throw Error('模拟读取失败');const q = { unitsSold: 900, fulfillmentRate: 95, videoViews: [5000], queriedAt: Date.now(), readerVersion: 58 }; store.bdCreatorQualifications = { ...(store.bdCreatorQualifications || {}), [Q.key('861', o.cname)]: q }; return { ok: true, qualification: q }; } };
  vm.createContext(ctx); vm.runInContext(slice + ';globalThis.T={qualificationTick,qualificationView,qualificationCurrent};', ctx);
  return { ctx, lookups, T: ctx.T, show: c => { ctx.card = c; } };
}
(async () => {
  await ok('顶栏和右侧不一致：仍查询右侧，不需要刷新', async () => {
    const w = world(); w.show({ name: 'just_mariz1988', header: 'mikaytot0725' }); await w.T.qualificationTick();
    assert.deepEqual(w.lookups,['just_mariz1988']);assert(/查询对象：just_mariz1988/.test(w.T.qualificationView().detail));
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
  await ok('右侧整个面板不翻译；资质查询不再依赖聊天阶段', async () => {
    assert(fs.readFileSync(P + 'main-world.js', 'utf8').includes("'#workbench-container', '#workbench-container [class*=\"nickname\" i]'"));
    assert(src.includes('按右侧资料卡自动查资质'));assert(!src.includes("qualificationPending='已合作的免费样品达人，不查资质'"));
  });
  await ok('右侧DOM已换人但全局card未扫描：查询实际右侧',async()=>{const w=world();w.show({name:'old',header:'old'});w.ctx.liveCard={name:'right.new',header:'old'};await w.T.qualificationTick();assert.deepEqual(w.lookups,['right.new']);});
  await ok('顶栏为空也能查右侧',async()=>{const w=world();w.show({name:'right',header:''});await w.T.qualificationTick();assert.deepEqual(w.lookups,['right']);});
  await ok('只改顶栏不会重复查；右侧改名会查新对象',async()=>{const w=world();w.show({name:'right',header:'old'});await w.T.qualificationTick();w.show({name:'right',header:'another'});await w.T.qualificationTick();w.show({name:'right2',header:'another'});await w.T.qualificationTick();assert.deepEqual(w.lookups,['right','right2']);});
  await ok('A查询中右侧切B：A结果不显示在B，不要求顶栏同步',async()=>{const w=world();w.ctx.lookupMs=200;w.show({name:'a',header:'lag'});const a=w.T.qualificationTick();await wait(10);w.show({name:'b',header:'lag'});await w.T.qualificationTick();assert(!/条件符合/.test(w.T.qualificationView().text));await a;await wait(600);assert.deepEqual(w.lookups,['a','b']);assert(/查询对象：b/.test(w.T.qualificationView().detail));});
  await ok('A失败不能盖住B的结果或阻止B查询',async()=>{const w=world();w.ctx.lookupMs=200;w.ctx.failName='a';w.show({name:'a',header:'lag'});const a=w.T.qualificationTick();await wait(10);w.show({name:'b',header:'lag'});await w.T.qualificationTick();await a;assert(!/模拟读取失败/.test(w.T.qualificationView().text));await wait(600);assert.deepEqual(w.lookups,['a','b']);assert(/条件符合/.test(w.T.qualificationView().text));});
  await ok('快速A→B→C只排最后当前的C，不排旧B',async()=>{const w=world();w.ctx.lookupMs=200;w.show({name:'a'});const a=w.T.qualificationTick();await wait(10);w.show({name:'b'});await w.T.qualificationTick();w.show({name:'c'});await w.T.qualificationTick();await a;await wait(600);assert.deepEqual(w.lookups,['a','c']);});
  await ok('多次扫描同一对象仅一个请求',async()=>{const w=world();w.show({name:'right'});await Promise.all([w.T.qualificationTick(),w.T.qualificationTick(),w.T.qualificationTick()]);assert.deepEqual(w.lookups,['right']);});
  await ok('缓存仍按店铺隔离',async()=>{const w=world();w.show({name:'right'});await w.T.qualificationTick();w.ctx.location.href='https://seller.tiktok.com/im?shop_id=862';await w.T.qualificationTick();assert.deepEqual(w.lookups,['right','right']);});
  await ok('输入框聚焦和批量运行仍延后，恢复后自动可查',async()=>{const w=world();w.show({name:'right'});w.ctx.document.activeElement={closest:()=>true,matches:()=>true};await w.T.qualificationTick();assert.equal(w.lookups.length,0);w.ctx.document.activeElement=null;w.ctx.runState.batchRunning=true;await w.T.qualificationTick();assert.equal(w.lookups.length,0);w.ctx.runState.batchRunning=false;await w.T.qualificationTick();assert.deepEqual(w.lookups,['right']);});
  await ok('DOM当前资料卡消失时不复用旧身份或旧资质',async()=>{const w=world();w.show({name:'right'});await w.T.qualificationTick();w.ctx.liveCard={name:''};await w.T.qualificationTick();assert(!/条件符合/.test(w.T.qualificationView().text));assert.equal(w.lookups.length,1);});
  await ok('资料URL身份仍校验右侧用户名，错误URL不放行',async()=>{const mw=fs.readFileSync(P+'main-world.js','utf8'),capture=mw.slice(mw.indexOf('  async function captureDetailUrl'),mw.indexOf('  // 聊天输入框'));assert(capture.includes("url.searchParams.get('cname')?.trim() !== name.trim()"));assert(!capture.includes('chatRoomTopBar'));});
  await ok('右侧先变而聊天尚未扫描：新资质不附到旧聊天推荐',async()=>{const w=world();w.show({name:'old'});w.ctx.liveCard={name:'right'};await w.T.qualificationTick();assert(w.T.qualificationCurrent());assert.equal(w.T.qualificationCurrent(true),null);w.show({name:'right'});assert(w.T.qualificationCurrent(true));});
  fs.writeFileSync('work/decision-0983/qualification-results.json',JSON.stringify({passed:n,realBrowser:false,realCalls:0},null,2));
  console.log({ passed: n });
})().catch(e => { console.error(e); process.exit(1); });

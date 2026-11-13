'use strict';
// 0.9.85 验收：不再有 6000 输入预算、资质未定照常调用 AI、资质失败不缓存、费用记录
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), S = W + '/outputs/BD监控-0.9.85', Pdir = W + '/outputs/bd-collector-step1-0.9.85';
const C = require(S + '/stage1-context.js'), D = require(S + '/decision-layer.js'), Q = require(Pdir + '/creator-qualification.js'), { createStage1 } = require(S + '/stage1-service.js');
let n = 0, calls = 0, captured;
const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };
function root(settingsPatch) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd69-'));
  for (const f of ['reply-lib.js', 'gateway-smoke-proof.json', 'stage1-settings.json', 'human-test-manuals.json']) fs.copyFileSync(S + '/' + f, tmp + '/' + f);
  fs.symlinkSync(S + '/local-knowledge', tmp + '/local-knowledge', 'dir');
  if (settingsPatch) fs.writeFileSync(tmp + '/stage1-settings.json', JSON.stringify({ ...JSON.parse(fs.readFileSync(S + '/stage1-settings.json')), ...settingsPatch }));
  return tmp;
}
const reply = { local: 'ที่รัก ขอบคุณที่สนใจนะคะ ขอทราบแผนการทำคอนเทนต์หน่อยค่ะ', en: 'Dear, thank you for your interest! Could you share your content plan first? We will check and get back to you.', zh: '亲爱的，谢谢关注！可以先说说你的内容计划吗？我们确认后回复你。', why: 'STD1', risk: 'low', decisionFollowed: true };
const factory = async () => ({ messages: { create: (request) => ({ withResponse: async () => { calls++; captured = request; return { data: { model: 'claude-haiku-4-5-20251001', id: 'm61', stop_reason: 'end_turn', usage: { input_tokens: 1600, output_tokens: 500 }, content: [{ type: 'text', text: JSON.stringify({ analysis: { stage: '寄样', intent: '索要样品', needsConfirmation: ['资质'] }, replies: [reply, reply, reply], best: 1, handoff: false, reason: '' }) }] }, response: { status: 200 }, request_id: 'r61' }; } }) } });
const svc = (r) => createStage1({ root: r, policyReader: () => ({ route: { kind: 'http-connect', host: '127.0.0.1', port: 10913 } }), clientFactory: factory });
// 长对话：600 条泰语，每条约 120 字（旧版 6000 字节预算一定拒绝）
const long = Array.from({ length: 600 }, (_, i) => ({ sender: i % 2 ? 'creator' : 'bd', text: (i % 2 ? 'ฉันสนใจสินค้าตัวอย่างค่ะ อยากรู้รายละเอียดการจัดส่งและเงื่อนไขของร้าน ' : 'ที่รัก ขอบคุณที่ติดต่อมานะคะ เรามีกระเป๋าหลายแบบให้เลือก ') + 'ข้อความที่ ' + i }));
long.push({ sender: 'creator', text: 'ขอตัวอย่างฟรีได้ไหมคะ อยากร่วมงานด้วย free sample please' });
const input = (rows, q) => { const context = C.prepare(rows); context.creatorQualification = q; return { clientId: 'anon', conversationToken: 'c61', shopCode: 'TH', shop: 'Bao Daren TH', shopId: '', shopRegion: 'TH', category: '箱包', manualShopSelection: true, context }; };
const missing = { unitsSold: null, fulfillmentRate: null, videoMax: null, queriedAt: Date.now() };
(async () => {
  const service = svc(root());
  let p = await service.preview(input(long, missing));
  await ok('long Thai chat (601 msgs) previews without 超出容量, earlier messages all included', () => {
    assert(p.ok, JSON.stringify(p));
    const d = JSON.parse(p.inputPreview.messages[0].content);
    assert.equal(d.history.length + d.recent.length, 601);
    assert(p.diagnostics.estimatedInputTokens > 6000 && p.diagnostics.estimatedInputTokens < p.diagnostics.contextLimit);
    assert.equal(p.diagnostics.reductions.historyMessagesTrimmed, 0);
    assert.equal(p.inputPreview.max_tokens, 2400);
    console.log('   估计输入', p.diagnostics.estimatedInputTokens, '| 上限', p.diagnostics.contextLimit, '| 标准', d.standardReplies.length, '案例', d.cases.length, '话术', d.library.length, '| 决策', d.decision.code);
  });
  const r = await service.reply({ clientId: 'anon', conversationToken: 'c61', previewId: p.previewId, manual: true });
  await ok('资质人工判断 → decision pending still calls model and shows 3 cards with cost', () => {
    assert(r.ok, JSON.stringify(r)); assert.equal(calls, 1); assert.equal(r.decision.code, 'pending'); assert.equal(r.replies.length, 3);
    assert(captured.system.includes('pending:资质未确认'));
    assert.equal(r.preview.cost, null); assert(r.requestId);
    const stats = service.stats().shops.find(s => s.shopCode === 'TH'); assert.equal(stats.cost,null);
  });
  const profile=require(S+'/ai-config.json').models['claude-haiku-4-5-20251001'],originalLimit=profile.contextTokens;profile.contextTokens=40000;
  const small = svc(root());
  try{p = await small.preview(input(long, missing));}finally{profile.contextTokens=originalLimit;}
  await ok('only the model context limit trims: earliest messages cut first, never refused', () => {
    assert(p.ok, JSON.stringify(p));
    assert(p.diagnostics.reductions.historyMessagesTrimmed > 0);
    assert(p.diagnostics.estimatedInputTokens <= p.diagnostics.contextLimit);
    const d = JSON.parse(p.inputPreview.messages[0].content); assert.equal(d.recent.at(-1)[2].includes('free sample'), true);
  });
  await ok('pending check hides only refusals / sample promises', () => {
    const d = D.evaluate({ shop: 'TH', messages: [{ sender: 'creator', text: 'free sample please' }], qualification: null });
    assert.equal(d.code, 'pending');
    assert.deepEqual(D.check(reply, d), []);
    assert(D.check({ ...reply, en: 'Sorry, you do not meet our criteria yet.' }, d).includes('DECISION_PENDING_REFUSED'));
    assert(D.check({ ...reply, en: 'Great, we will send you a free sample tomorrow!' }, d).includes('DECISION_PENDING_PROMISED'));
  });
  await ok('qualification cache: all-missing never cached; partial 24h; full 7 days', () => {
    const now = Date.now(), h = 3600000;
    assert.equal(Q.fresh({ unitsSold: null, fulfillmentRate: null, videoViews: [], queriedAt: now - h, readerVersion: 58 }, now), false);
    assert.equal(Q.fresh({ unitsSold: 41, fulfillmentRate: null, videoViews: [], queriedAt: now - h, readerVersion: 58 }, now), true);
    assert.equal(Q.fresh({ unitsSold: 41, fulfillmentRate: null, videoViews: [], queriedAt: now - 25 * h, readerVersion: 58 }, now), false);
    assert.equal(Q.fresh({ unitsSold: 900, fulfillmentRate: 90, videoViews: [2000], queriedAt: now - 6 * 24 * h, readerVersion: 58 }, now), true);
    assert.equal(Q.hasData({ unitsSold: null, videoViews: ['-'] }), false);
  });
  console.log({ passed: n });
})().catch(e => { console.error(e); process.exit(1); });

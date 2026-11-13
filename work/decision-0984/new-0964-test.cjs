'use strict';// 旧测试只测通用决策逻辑：关掉 PH 场景库（0.9.84 起 PH 走场景库，见 new-0969-test）
require(require('path').resolve(__dirname,'../../outputs/BD监控-0.9.84/ph-scenarios.js')).SHOPS.splice(0);
// 0.9.84 验收：判断顺序（免费样品达人 → 申请样品按资质 → 已同意的买样返款优惠券流程），用负责人截图里的四个达人场景
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), S = W + '/outputs/BD监控-0.9.84';
const C = require(S + '/stage1-context.js'), D = require(S + '/decision-layer.js'), B = require(S + '/buy-sample-flow.js'), { createStage1 } = require(S + '/stage1-service.js');
let n = 0, captured, variant = 'video';
const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };
const good = { unitsSold: 1899, fulfillmentRate: 96.29, videoMax: 4170, videoValue: 4170, videoMode: 'max', queriedAt: Date.now() };
const bad = { unitsSold: 201, fulfillmentRate: 92, videoMax: 882, videoValue: 882, videoMode: 'max', queriedAt: Date.now() };
const noRefund = items => items.every(e => !B.REFUND_TALK.test(e.text + ' ' + e.zh));
// 达人聊天（按截图描述还原的典型内容）
const CHATS = {
  lori_finds911: [{ sender: 'creator', text: 'Hi! I applied for a sample po' }, { sender: 'bd', time: '2026-11-02 10:15', text: 'Your product has been approved! The product has been packed and is expected to ship tomorrow.' },
    { sender: 'creator', text: 'Thank you po!' }, { sender: 'bd', text: 'Our company requires you to post 3 promotional videos for each product. Please send me the videos and their ad codes.' },
    { sender: 'creator', text: 'I already sent the video po, will post another video tomorrow' }],
  'a.kayeee': [{ sender: 'creator', text: 'Hello po' }, { sender: 'bd', time: '2026-10-28 16:02', text: '产品已经发货一段时间了，希望您能尽快安排视频拍摄' }, { sender: 'creator', text: 'yes po I will post the video this week' }],
  itsallyours93: [{ sender: 'creator', text: 'Hello! May I request a free sample of your bag? I would love to collaborate.' }],
  marichogomez: [{ sender: 'creator', text: 'Hi, can I get a free sample please?' }],
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd69-'));
for (const f of ['reply-lib.js', 'gateway-smoke-proof.json', 'stage1-settings.json', 'human-test-manuals.json']) fs.copyFileSync(S + '/' + f, tmp + '/' + f);
fs.symlinkSync(S + '/local-knowledge', tmp + '/local-knowledge', 'dir');
const card = (local, en, zh) => ({ local, en, zh, why: '参考STD1与C1', risk: 'low', decisionFollowed: true });
const factory = async () => ({ messages: { create: (request) => ({ withResponse: async () => { captured = request; const good1 = variant === 'video' ? card('Salamat po! Pakipost po ang video at ipadala ang ad code.', 'Thank you! Please post the video with the product link and send me the ad code.', '谢谢！请发布带产品链接的视频并发广告代码。') : card('Mahal, salamat po!', 'Dear, thank you for your interest! Your sales do not yet meet our criteria. Please add the product to your showcase; once you sell more than 3 items in a month you can apply for a free sample. Keep going, we hope to work with you!', '亲爱的，谢谢关注！目前销量未达标准，先挂橱窗，月销超过3件后可申请免费样品，加油！');
  const refund = card('Pagkatapos ng video, ibabalik namin ang bayad (refund).', 'After the video we will refund you.', '拍完视频后给你退款。');
  return { data: { model: 'claude-haiku-4-5-20251001', id: 'm64', stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 400 }, content: [{ type: 'text', text: JSON.stringify({ analysis: { stage: variant === 'video' ? '催发视频' : '寄样', intent: 'x' }, replies: [good1, refund, good1], best: 1, handoff: false, reason: '' }) }] }, response: { status: 200 }, request_id: 'r64' }; } }) } });
const service = createStage1({ root: tmp, policyReader: () => ({ route: { kind: 'http-connect', host: '127.0.0.1', port: 10913 } }), clientFactory: factory });
const input = (rows, q) => { const context = C.prepare(rows); context.creatorQualification = q; return { clientId: 'anon', conversationToken: 'c64', shopCode: 'PH', shop: 'Bao Daren PH', shopId: '', shopRegion: 'PH', category: '箱包', manualShopSelection: true, context }; };
(async () => {
  await ok('1 lori_finds911 / a.kayeee（已发货、催视频）→ 免费样品 · 催发视频，依据写明哪天哪条，卡片无任何退款内容，不看资质', () => {
    for (const [name, q] of [['lori_finds911', bad], ['a.kayeee', null]]) {
      const d = D.evaluate({ shop: 'PH', messages: CHATS[name], qualification: q });
      assert.equal(d.code, 'free_sample_video', name);
      const text = D.describe(d); assert(text.startsWith('决策：免费样品 · 催发带货视频 · 依据：'), text);
      assert(text.includes(name === 'lori_finds911' ? '2026-11-02 10:15' : '2026-10-28 16:02'), text);
      const items = D.ruleOverride(d).items; assert(items.length >= 4); assert(noRefund(items), name);
      assert.equal(B.detect(CHATS[name]).agreed, false, name + ' 不能进入优惠券流程');
    }
  });
  await ok('2 itsallyours93（未合作、申请免费样品、资质符合）→ 买样返款方案 A（1/3 2/3 3/3）+ 方案 B', () => {
    const d = D.evaluate({ shop: 'PH', messages: CHATS.itsallyours93, qualification: good });
    assert.equal(d.code, 'buy_sample_refund'); assert.deepEqual(D.ruleOverride(d).items.map(e => e.sendOrder), ['1/3', '2/3', '3/3', '']);
  });
  await ok('3 marichogomez（成交 201、最高播放 882）→ 拒绝 · 挂橱窗 jj,1，没有退款内容', () => {
    const d = D.evaluate({ shop: 'PH', messages: CHATS.marichogomez, qualification: bad });
    assert.equal(d.code, 'reject_qualification'); assert(D.describe(d).includes('成交 201') && D.describe(d).includes('最高播放 882'));
    const items = D.ruleOverride(d).items; assert.equal(items[0].id, 'STD_JJ1'); assert(noRefund(items));
  });
  await ok('4 优惠券流程必须「BD 发过买样返款介绍 + 达人同意」：只有拍视频 / 已发送 / 会发布视频不算', () => {
    const rows = [{ sender: 'creator', text: 'hello po' }, { sender: 'bd', text: B.stepItem('PH', 6).text }, { sender: 'creator', text: 'I already sent it' }, { sender: 'bd', text: B.stepItem('PH', 3).text }, { sender: 'creator', text: 'ok po will post video' }];
    const f = B.detect(rows); assert.equal(f.agreed, false); assert.equal(f.next, null);
    assert.notEqual(D.evaluate({ shop: 'PH', messages: rows, qualification: good }).code, 'buy_sample_flow');
    const agreed = [...CHATS.itsallyours93, { sender: 'bd', text: B.qqItems('PH')[3].text }, { sender: 'creator', text: 'sige po' }];
    assert.equal(D.evaluate({ shop: 'PH', messages: agreed, qualification: good }).code, 'buy_sample_flow');
    assert.equal(D.evaluate({ shop: 'PH', messages: [...agreed, { sender: 'bd', text: B.stepItem('PH', 1).text }, { sender: 'bd', text: B.stepItem('PH', 2).text }, { sender: 'creator', text: '[图片]' }], qualification: good }).flow.next, 3);
  });
  await ok('5 六家店：qq / 优惠券步骤话术不会被误认成免费样品消息；催视频卡片都不含退款', () => {
    for (const shop of ['PH', 'TH', 'VN', 'MY', 'TH_SWIM', 'PH_SWIM']) {
      for (const it of [...B.qqItems(shop), ...[1, 2, 3, 4, 5, 6].map(k => B.stepItem(shop, k))]) assert.equal(B.freeSampleKind(it.text), '', shop + ' ' + it.id);
      assert(noRefund(B.videoItems(shop)), shop);
    }
  });
  let p = await service.preview(input(CHATS.lori_finds911, bad)), r = await service.reply({ clientId: 'anon', conversationToken: 'c64', previewId: p.previewId, manual: true });
  await ok('6 免费样品达人的 AI：只给催视频话术和催视频阶段的真实 BD 回复，带退款的 AI 卡片被隐藏', () => {
    assert(p.ok, JSON.stringify(p)); const d = JSON.parse(captured.messages[0].content);
    assert.equal(d.decision.code, 'free_sample_video'); assert.equal(d.stage, '催发视频');
    assert(d.standardReplies.length >= 4 && d.standardReplies.every(x => !B.REFUND_TALK.test(x.quote)));
    assert(d.cases.every(c => !B.REFUND_TALK.test(c.reply)));
    assert(captured.system.includes('free_sample_video:'));
    assert(r.ok); assert.equal(r.replies.length, 2); assert(r.replies.every(c => !B.REFUND_TALK.test(c.local + c.en + c.zh)));
  });
  variant = 'reject';
  p = await service.preview(input(CHATS.marichogomez, bad)); r = await service.reply({ clientId: 'anon', conversationToken: 'c64', previewId: p.previewId, manual: true });
  await ok('7 资质不符的 AI：带退款的卡片被隐藏，拒绝 + 挂橱窗的保留', () => {
    assert(r.ok); assert.equal(JSON.parse(captured.messages[0].content).decision.code, 'reject_qualification');
    assert.equal(r.replies.length, 2); assert(r.replies.every(c => !B.REFUND_TALK.test(c.local + c.en + c.zh)));
  });
  console.log({ passed: n, realModelCalls: 0 });
})().catch(e => { console.error(e); process.exit(1); });

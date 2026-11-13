'use strict';
// 0.9.76 验收：负责人 2026-11-08 真实后台截图里的 6 个达人（聊天按截图还原，BD 消息用英文原文）
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), S = W + '/outputs/BD监控-0.9.76';
const D = require(S + '/decision-layer.js'), B = require(S + '/buy-sample-flow.js'), SC = require(S + '/ph-scenarios.js'), C = require(S + '/stage1-context.js'), { createStage1 } = require(S + '/stage1-service.js');
let n = 0; const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };
const pass = { unitsSold: 3526, fulfillmentRate: 100, videoMax: 3214000, queriedAt: Date.now() }, fail = { unitsSold: 201, fulfillmentRate: 90, videoMax: 882, queriedAt: Date.now() };
const card = "[商品] Women's Long Clutch 2026 ₱440.00 5% commission";
const REJECT = 'We sincerely apologize, but we are currently unable to provide free samples. However, we have this policy for our partners: you can first add the product to your showcase, or add the product link in your videos for promotion. If you achieve more than three sales within a month, you can apply for free samples. Rest assured, many creators start their partnership this way, and many received a large number of orders shortly after posting videos. We look forward to your excellent sales!';
const GOT_REQ = 'Dear, I have received your request for free samples. These are our most popular products right now. You can apply for all of them at once, and we will pack them and send them to you.';
const CHATS = {
  kaeden_813: [{ sender: 'creator', text: 'Can I apply? Can you send me an invitation?' }, { sender: 'creator', text: 'Please send a collaboration request' }, { sender: 'creator', text: 'Can I make a request?' }, { sender: 'bd', text: REJECT }, { sender: 'creator', text: 'Dear, I have no money 😭' }],
  'dyan.susyn': [{ sender: 'bd', text: card }, { sender: 'bd', text: GOT_REQ }, { sender: 'bd', text: 'Good afternoon~ Sorry to bother you, have you had a chance to look at our collaboration proposal? Looking forward to your reply😊' }, { sender: 'bd', text: 'I would like to know your thoughts on this potential collaboration.' }, { sender: 'creator', text: 'How does it work?' }],
  'its.aliziaaa': [{ sender: 'bd', text: "Dear, I haven't heard from you in a while. Have you decided?" }, { sender: 'bd', text: 'Hello, I hope everything is going well! I am happy to collaborate with you — I can provide free samples for filming, and you will earn commission from orders.' }, { sender: 'bd', text: 'Just a quick reminder — our partnership benefits are still valid. If you are interested, feel free to contact me.' }, { sender: 'bd', text: 'I would like to know your thoughts on this potential collaboration.' }, { sender: 'creator', text: 'Hello! I have applied for free samples through your collaboration invitation. Thank you!' }],
  'sz.kkii': [{ sender: 'bd', text: card }, { sender: 'bd', text: GOT_REQ }, { sender: 'creator', text: 'I made a request.' }],
  aemsfinds: [{ sender: 'creator', text: 'How about the recent videos that still generating orders? Do I still receive commission bumps for that????' }, { sender: 'bd', text: "Dear, orders from older videos that weren't newly posted this month don't qualify for the extra commission bonus—only new videos posted this month are eligible. So please keep posting new videos for our products, remember to attach the product link, and send me the video code afterward so we can help promote it." }, { sender: 'creator', text: 'Okieee' }, { sender: 'creator', text: '#op0KiM1QToMU1n8ifTk70dASBdXRfy6ApWgpH+kgYr9Ajv2Dlyt1Y50EFoEKNbM=' }, { sender: 'bd', text: "Okay, dear, we've received the video code you sent, and we'll promote the video for you." }, { sender: 'creator', text: '#050/3ttEcl+HIUPplOxTLRtXp9wKZHIH6pi+3S1DFT/CavtOOccGIL/5vedcyUU=' }],
  shedknowss: [{ sender: 'bd', text: "Dear, you can also shoot more videos featuring this bag to participate in our November commission promotion, where you can earn up to 15% commission. Details: The platform offers a 5% commission + we're offering an additional 10% bonus. If you haven't registered for the promotion yet, please contact me." }, { sender: 'bd', text: card }, { sender: 'creator', text: '免费样品申请 待审核 免费样品 Trendy underarm baguette bag black ₱342.19' }],
};
const ev = (name, q) => D.evaluate({ shop: 'PH', messages: CHATS[name], qualification: q });
const noVideoPush = d => SC.cards(d.scenario.key).every(c => !/F0|Z0/.test(c.id));
(async () => {
  await ok('kaeden_813（BD 发过拒绝，达人说没钱）：不是免费样品达人；资质符合 → B03，不符 → A01；绝不催发视频', () => {
    assert.equal(B.freeSampleKind(REJECT), '');
    let d = ev('kaeden_813', pass); assert.equal(d.code, 'buy_sample_refund'); assert.equal(d.scenario.key, 'B03'); assert(noVideoPush(d));
    d = ev('kaeden_813', fail); assert.equal(d.code, 'reject_qualification'); assert.equal(d.scenario.key, 'A01');
  });
  await ok('dyan.susyn（问怎么合作，没发过买样返款介绍）：A03 第一步开场，紧接着 B01-2 第二步（可连续发送）', () => {
    const d = ev('dyan.susyn', pass); assert.equal(d.flow.intro, false); assert.equal(d.scenario.key, 'A03');
    assert.deepEqual(D.ruleOverride(d).items.map(i => i.id), ['A03-1', 'A03-2', 'A03-3', 'B01-2-1', 'B01-2-2']);
    assert.equal(ev('dyan.susyn', fail).scenario.key, 'A01');
  });
  await ok('its.aliziaaa / sz.kkii（未发指定活动话术，要 / 已申请免费样品）：资质符合 → D09，不符 → A01', () => {
    for (const name of ['its.aliziaaa', 'sz.kkii']) {
      const d = ev(name, pass); assert.equal(d.code, 'buy_sample_refund', name); assert.equal(d.scenario.key, 'D09', name); assert.equal(d.freeSample.matched, false, name);
      assert.equal(ev(name, fail).scenario.key, 'A01', name);
    }
  });
  await ok('shedknowss：负责人本轮明确，指定活动话术优先E04不再退款',()=>{const d=ev('shedknowss',fail);assert.equal(d.code,'free_sample_video');assert.equal(d.scenario.key,'E04');});
  await ok('资质未确认（人工判断）：不选场景，决策条提示先确认资质', () => { const d = ev('sz.kkii', null); assert.equal(d.scenario, null); assert.equal(d.code, 'pending'); });
  await ok('aemsfinds（免费样品达人发了视频代码）：Z03 确认收到代码 + z,3 鼓励，不再催「收到样品了吗」', () => {
    const d = ev('aemsfinds', pass); assert.equal(d.code, 'free_sample_video'); assert.equal(d.scenario.key, 'Z03');
    const items = D.ruleOverride(d).items; assert.deepEqual(items.map(i => i.sendOrder), ['1/2', '2/2']); assert(/commission reward campaign/.test(items[1].text));
  });
  await ok('决策条把「买样返款介绍」依据写成具体哪条消息', () => {
    const d = D.evaluate({ shop: 'PH', messages: [{ sender: 'bd', text: B.qqItems('PH')[0].text }, { sender: 'creator', text: 'hmm' }], qualification: pass });
    assert(d.flow.basis[0].startsWith('BD已发买样返款介绍「Mahal, kailangan namin'));
  });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd69-'));
  for (const f of ['reply-lib.js', 'gateway-smoke-proof.json', 'stage1-settings.json', 'human-test-manuals.json']) fs.copyFileSync(S + '/' + f, tmp + '/' + f);
  fs.symlinkSync(S + '/local-knowledge', tmp + '/local-knowledge', 'dir');
  const service = createStage1({ root: tmp, policyReader: () => ({ route: { kind: 'http-connect', host: '127.0.0.1', port: 10913 } }), clientFactory: async () => ({}) });
  await ok('AI 请求（kaeden_813，资质符合）：决策买样返款、场景 B03、标准话术是 B03（大额券 + 全额退款），不再是催视频', async () => {
    const ctx = C.prepare(CHATS.kaeden_813); ctx.creatorQualification = pass;
    const p = await service.preview({ clientId: 'a', conversationToken: 't', shopCode: 'PH', shop: 'Bao Daren PH', shopId: '', shopRegion: 'PH', category: '箱包', manualShopSelection: true, context: ctx });
    assert(p.ok, JSON.stringify(p)); const d = JSON.parse(p.inputPreview.messages[0].content);
    assert.equal(d.decision.code, 'buy_sample_refund'); assert.equal(d.scenarioLibrary.matched.key, 'B03'); assert.deepEqual(d.standardReplies.map(x => x.sourceId), ['B03 参考话术1']);
    assert.notEqual(d.stage, '催发视频');
  });
  console.log({ passed: n, realModelCalls: 0 });
})().catch(e => { console.error(e); process.exit(1); });

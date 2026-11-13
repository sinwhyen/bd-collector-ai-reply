'use strict';// 旧测试只测通用决策逻辑：关掉 PH 场景库（0.9.86 起 PH 走场景库，见 new-0969-test）
require(require('path').resolve(__dirname,'../../outputs/BD监控-0.9.86/ph-scenarios.js')).SHOPS.splice(0);
// 0.9.86 验收：买样返款决策、方案 A/B 原文、优惠券下单步骤判断、AI 收到规则卡片 + 同一步骤真实 BD 回复、拦截索要银行卡号
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), S = W + '/outputs/BD监控-0.9.86';
const C = require(S + '/stage1-context.js'), D = require(S + '/decision-layer.js'), B = require(S + '/buy-sample-flow.js'), { createStage1 } = require(S + '/stage1-service.js');
const cells = JSON.parse(fs.readFileSync(W + '/work/phase6/standard-secondary.json', 'utf8'));
const cell = (sheet, r, c) => cells.find(s => s.sheet === sheet).cells.find(x => x[0] === r && x[1] === c)[2];
let n = 0, calls = 0, captured, replyVariant = 'good';
const ok = async (name, f) => { await f(); n++; console.log('PASS', name); };
const good = { unitsSold: 1899, fulfillmentRate: 96.29, videoMax: 4170, videoValue: 4170, videoMode: 'max', queriedAt: Date.now() };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd69-'));
for (const f of ['reply-lib.js', 'gateway-smoke-proof.json', 'stage1-settings.json', 'human-test-manuals.json']) fs.copyFileSync(S + '/' + f, tmp + '/' + f);
fs.symlinkSync(S + '/local-knowledge', tmp + '/local-knowledge', 'dir');
const base = { local: 'Mahal, salamat po! Pumili muna ng tatlong produkto at idagdag sa cart, tapos screenshot po. Pagkatapos matanggap, mag-iwan ng 5-star review.', en: 'Dear, thank you! Please choose three products, add them to your cart and send a screenshot. After receiving, please leave a 5-star review.', zh: '亲爱的，谢谢！请先选三款加购物车并截图。收到货后请留五星好评。', why: '参考STD1与C1的说法', risk: 'low', decisionFollowed: true };
const factory = async () => ({ messages: { create: (request) => ({ withResponse: async () => { calls++; captured = request; const r = replyVariant === 'bank' ? [{ ...base, local: base.local + ' Ipadala rin ang iyong bank card number.', en: base.en + ' Please also send me your bank card number.' }, base, base] : [base, base, base]; return { data: { model: 'claude-haiku-4-5-20251001', id: 'm62', stop_reason: 'end_turn', usage: { input_tokens: 3000, output_tokens: 600 }, content: [{ type: 'text', text: JSON.stringify({ analysis: { stage: '寄样', intent: '买样返款流程', needsConfirmation: [] }, replies: r, best: 1, handoff: false, reason: '' }) }] }, response: { status: 200 }, request_id: 'r62' }; } }) } });
const service = createStage1({ root: tmp, policyReader: () => ({ route: { kind: 'http-connect', host: '127.0.0.1', port: 10913 } }), clientFactory: factory });
const input = (shop, name, rows) => { const context = C.prepare(rows); context.creatorQualification = good; return { clientId: 'anon', conversationToken: 'c62', shopCode: shop, shop: name, shopId: '', shopRegion: shop.slice(0, 2), category: /SWIM/.test(shop) ? '泳衣' : '箱包', manualShopSelection: true, context }; };
const SHOPS = ['PH', 'TH', 'VN', 'MY', 'TH_SWIM', 'PH_SWIM'];
(async () => {
  await ok('1 qualified + sample request → 买样返款; bar text; plan A 1/3 2/3 3/3 + plan B; table originals verbatim (reviews kept)', () => {
    const d = D.evaluate({ shop: 'PH', messages: [{ sender: 'creator', text: 'Hello po, can I get a free sample?' }], qualification: good });
    assert.equal(d.code, 'buy_sample_refund');
    assert.equal(D.describe(d), '决策：买样返款 · 资质符合（成交 1899 / 履约 96.29% / 最高播放 4170） · 依据：话术整理 qq,1~qq,4');
    const items = D.ruleOverride(d).items;
    assert.deepEqual(items.map(x => x.sendOrder), ['1/3', '2/3', '3/3', '']);
    assert(items[3].scene.startsWith('方案B'));
    assert.equal(items[0].text, cell('杨勤辉', 6, 4)); assert.equal(items[1].text, cell('杨勤辉', 7, 4)); assert.equal(items[2].text, cell('杨勤辉', 14, 4)); assert.equal(items[3].text, cell('杨勤辉', 8, 4));
    assert(items[1].text.includes('5‑star review'));
    const th = D.ruleOverride({ ...d, shop: 'TH' }).items; assert.equal(th[3].text, cell('总表', 11, 7)); assert.equal(th[3].note, '');/* 0.9.86：卡片不显示来源 */
    const my = D.ruleOverride({ ...d, shop: 'MY' }).items; assert(my.every(x => x.note.includes('待当地 BD 校对')));
    const vn = D.ruleOverride({ ...d, shop: 'VN' }).items; assert(vn[0].note.includes('待当地 BD 校对')); assert.equal(vn[1].text, cell('总表', 9, 8));
    const manual = D.evaluate({ shop: 'PH', messages: [{ sender: 'creator', text: 'free sample?' }], qualification: good, override: 'normal_free_sample' }); assert.equal(manual.code, 'normal_free_sample');
    assert.equal(D.evaluate({ shop: 'PH', messages: [{ sender: 'creator', text: 'free sample?' }], qualification: { ...good, unitsSold: 41, videoMax: 722 } }).code, 'reject_qualification');
  });
  const conv = (shop) => { const q = B.qqItems(shop); return [{ sender: 'creator', text: 'free sample please' }, { sender: 'bd', text: q[0].text }, { sender: 'bd', text: q[1].text }, { sender: 'bd', text: q[2].text }]; };
  await ok('2 creator agrees → coupon-order step 1, then steps follow the chat (cart screenshot → coupon, order no. → contact, received → video)', () => {
    for (const [shop, yes] of [['PH', 'sige po'], ['TH', 'ได้ค่ะ'], ['VN', 'Ok ạ'], ['MY', 'boleh'], ['TH_SWIM', 'โอเคค่ะ'], ['PH_SWIM', 'yes po']]) {
      const rows = [...conv(shop), { sender: 'creator', text: yes }];
      const d = D.evaluate({ shop, messages: rows, qualification: good }); assert.equal(d.code, 'buy_sample_flow', shop); assert.equal(d.flow.next, 1, shop);
      assert.equal(D.ruleOverride(d).items[0].id, 'BSF1');
    }
    const s = (n) => ({ sender: 'bd', text: B.stepItem('PH', n).text });
    let rows = [...conv('PH'), { sender: 'creator', text: 'sige po' }, s(1), s(2)];
    assert.equal(B.detect(rows).next, 2); assert.equal(B.detect(rows).waiting, true);
    rows.push({ sender: 'creator', text: '[图片]' }); assert.equal(B.detect(rows).next, 3);
    rows.push(s(3), { sender: 'creator', text: '[图片]' }); assert.equal(B.detect(rows).next, 4);
    rows.push(s(4), { sender: 'creator', text: '579123456789012345' }); assert.equal(B.detect(rows).next, 5);
    rows.push(s(5), { sender: 'creator', text: 'natanggap ko na po' }); assert.equal(B.detect(rows).next, 6);
    assert.equal(D.describe(D.evaluate({ shop: 'PH', messages: rows, qualification: good })).startsWith('决策：买样返款 · 优惠券下单第6/6步'), true);
    assert.equal(D.evaluate({ shop: 'PH', messages: [...conv('PH'), { sender: 'creator', text: 'hindi po ako interesado' }], qualification: good }).code, 'not_applicable');
  });
  await ok('3 no rule card in any shop asks for a bank card number; flow cards cite library entry / translation flag', () => {
    for (const shop of SHOPS) for (const it of [...B.qqItems(shop), ...[1, 2, 3, 4, 5, 6].map(k => B.stepItem(shop, k))]) assert(!B.asksBankCard(it.text), shop + ' ' + it.id);
    assert(B.stepItem('VN', 4).note.includes('待当地 BD 校对')); assert.equal(B.stepItem('PH', 1).note, '');
  });
  let p = await service.preview(input('PH', 'Bao Daren PH', [...conv('PH'), { sender: 'creator', text: 'I agree to buy first and get refunded.' }, { sender: 'bd', text: B.stepItem('PH', 1).text }, { sender: 'bd', text: B.stepItem('PH', 2).text }, { sender: 'creator', text: 'ilan po ba dapat? pwede po ba isa lang?' }]));
  await ok('4 AI request carries the step rule card + same-step real BD replies; no review ban in system prompt', () => {
    assert(p.ok, JSON.stringify(p));
    const d = JSON.parse(p.inputPreview.messages[0].content);
    assert.equal(d.decision.code, 'buy_sample_flow'); assert.equal(d.decisionPolicy.couponFlowStep, 2);
    assert.equal(d.standardReplies.length, 1); assert.equal(d.standardReplies[0].sourceId, 'BSF2');
    assert(d.cases.length > 0, 'expected PH step-2 cases'); assert(d.cases.every(c => B.stepOf(c.reply) === 2));
    assert(p.inputPreview.system.includes('buy_sample_flow:')); assert(!p.inputPreview.system.includes('禁止好评'));
    console.log('   第2步真实BD回复', d.cases.length, '条，首条：', d.cases[0].reply.slice(0, 80).replace(/\n/g, ' '));
  });
  let r = await service.reply({ clientId: 'anon', conversationToken: 'c62', previewId: p.previewId, manual: true });
  await ok('5 AI cards keep step/meaning, review wording is not blocked, references shown', () => {
    assert(r.ok, JSON.stringify(r)); assert.equal(r.replies.length, 3); assert(r.replies.every(c => !c.blocked), JSON.stringify(r.replies[0].issues));
    assert(r.replies[0].local.includes('5-star review'));
  });
  replyVariant = 'bank';
  p = await service.preview(input('PH', 'Bao Daren PH', [{ sender: 'creator', text: 'Hello, may I request a free sample?' }]));
  r = await service.reply({ clientId: 'anon', conversationToken: 'c62', previewId: p.previewId, manual: true });
  await ok('6 buy_sample_refund request has plan A/B as STD1-4; card asking for bank card number is hidden', () => {
    const d = JSON.parse(captured.messages[0].content);
    assert.equal(d.decision.code, 'buy_sample_refund'); assert.deepEqual(d.standardReplies.map(x => x.sourceId), ['qq,1', 'qq,2', 'qq,3', 'qq,4']);
    assert(r.ok); assert.equal(r.replies.length, 2); assert(r.validationMessage.includes('1'));
  });
  console.log({ passed: n, mockModelCalls: calls, realModelCalls: 0 });
})().catch(e => { console.error(e); process.exit(1); });

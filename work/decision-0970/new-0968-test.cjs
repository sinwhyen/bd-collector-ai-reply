'use strict';
// 0.9.70 验收：菲律宾店（箱包 PH、泳衣 PH_SWIM）只填英文
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict');
const W = path.resolve(__dirname, '../..'), S = W + '/outputs/BD监控-0.9.70', P = W + '/outputs/bd-collector-step1-0.9.70/';
const B = require(S + '/buy-sample-flow.js'), D = require(S + '/decision-layer.js'), SC = require(S + '/ph-scenarios.js');
const lib = {}; vm.createContext(lib); vm.runInContext(fs.readFileSync(S + '/reply-lib.js', 'utf8'), lib);
let n = 0; const ok = (name, f) => { f(); n++; console.log('PASS', name); };
const looksEnglish = t => !/\b(po|ang|ng|mga|namin|ninyo|pakiusap|maraming salamat|huwag)\b/i.test(t) && /[A-Za-z]{3}/.test(t);
ok('箱包店、泳衣店每一张规则卡片都有英文（话术库、qq,1~4、优惠券 6 步、催视频、jj,1、场景库参考话术）', () => {
  for (const shop of ['PH', 'PH_SWIM']) {
    for (const e of lib.BDC_REPLY.SHOPS[shop].ENTRIES) assert(String(e.en || '').trim(), shop + ' #' + e.id);
    for (const c of [...B.qqItems(shop), ...[1, 2, 3, 4, 5, 6].map(k => B.stepItem(shop, k)), ...B.videoItems(shop)]) { assert(c.en, shop + ' ' + c.id); assert(looksEnglish(c.en), shop + ' ' + c.id + ' 不像英文'); }
  }
  assert(D.entry('PH').en);
  for (const s of SC.DATA.scenarios) for (const c of SC.cards(s.key)) { assert(c.en, c.id); assert(looksEnglish(c.en), c.id + ' 不像英文'); }
});
ok('qq,4 英文和原文意思一致：50% coupon、5-star review、10 / 30 pesos、full refund', () => {
  const t = B.qqItems('PH')[3].en; for (const w of ['50% coupon', '5-star review', '10 pesos', '30 pesos', 'full refund']) assert(t.includes(w), w);
});
// 插件里真实的 replyLanguage / replyText
const src = fs.readFileSync(P + 'content.js', 'utf8'), a = src.indexOf('  // 0.9.70：菲律宾店'), b = src.indexOf('  let replyDiagnostic');
const ctx = { globalThis: null, BDC_REPLY: lib.BDC_REPLY, config: { replyLanguages: { TH: 'local', MY: 'en' } }, location: { href: 'https://seller.tiktok.com/im?x=1' }, URL, rp: null, replyShop: () => 'PH' };
ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src.slice(src.indexOf('  function replyLanguageKey('), b), ctx);
ok('填入语言：PH、PH_SWIM 一律英文（设置里选本地语也不管用）；泰国 / 马来照旧按设置', () => {
  ctx.config.replyLanguages.PH = 'local'; ctx.config.replyLanguages.PH_SWIM = 'local';
  assert.equal(ctx.replyLanguage('PH'), 'en'); assert.equal(ctx.replyLanguage('PH_SWIM'), 'en');
  assert.equal(ctx.replyLanguage('TH'), 'local'); assert.equal(ctx.replyLanguage('MY'), 'en');
});
ok('填入内容：有英文填英文；菲律宾店没有英文的不填（返回空，不回退成菲律宾语）；泰国店没有英文仍回退本地语', () => {
  assert.equal(ctx.replyText({ text: 'Mahal…', en: 'Dear…' }, 'en', 'PH'), 'Dear…');
  assert.equal(ctx.replyText({ text: 'Mahal…', en: '' }, 'en', 'PH_SWIM'), '');
  assert.equal(ctx.replyText({ text: 'ที่รัก…', en: '' }, 'en', 'TH'), 'ที่รัก…');
});
ok('自动回复：选中的话术没有英文 → 跳过、进待人工，不发送', () => {
  assert(src.includes("if (pick.texts.some(x => !String(x || '').trim())) { arLog(name, '跳过', '选中的话术没有英文（菲律宾店不发本地语）')"));
  assert(src.includes("const aiText = c => language === 'en' && String(c.en || '').trim() ? c.en : englishOnly(shop) ? '' : c.local;"));
});
console.log({ passed: n });

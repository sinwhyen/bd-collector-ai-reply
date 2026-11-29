const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const moduleFile = process.argv[2] || require.resolve('./shared/scene-rules-v3');
const rules = require(moduleFile);
const isolated = vm.createContext({});
vm.runInContext(fs.readFileSync(moduleFile, 'utf8'), isolated);
const keys = 'M01 A01 A02 A03 B01 B02 B03 B04 B05 C00 C01 C02 C03 C04 D01 D02 D03 D04 D05 D06 D09 D10 E01 E03 F01 G01 H01 H02 H03 POST_REFUND REFUND_REVIEW'.split(' ');
const amounts = { PH: 'PHP 300', PH_SWIM: 'PHP 300', TH: 'THB 100', TH_SWIM: 'THB 100', MY: 'MYR 20', VN: 'VND 120,000' };
for (const [shop, amount] of Object.entries(amounts)) {
  for (const key of keys) {
    const c = rules.card(shop, key);
    assert.ok(c, shop + key);
    assert.deepEqual(JSON.parse(JSON.stringify(isolated.BDC_SCENE_V3.card(shop, key))), c);
    assert.ok(c.en && c.zh && c.text);
    assert.doesNotMatch(c.text + c.en, /[\u4e00-\u9fff]|DISPIMG|undefined|\{\w+\}/);
  }
  assert.ok(rules.card(shop, 'B03').en.includes(amount));
  assert.match(rules.card(shop, 'D02').en, /three videos in total.+within 24 hours.+optional.+including the first one/i);
  assert.match(rules.card(shop, 'H03').en, /registration is required each month.+take care.+don’t need.+double-commission/i);
  assert.doesNotMatch(rules.card(shop, 'F01').en, /refund|three products/);
  assert.equal(rules.scene(shop, 'E02'), null);
  for (const k of ['C03', 'C04']) {
    const full = rules.card(shop, k, {paymentConfirmed:true,orderComplete:true,payoutComplete:true}).en;
    assert.doesNotMatch(full, /send|screenshot|QR code|bank transfer|GCash|order number/i);
    if (k === 'C04') assert.match(full,/three videos in total.+24 hours/);
    assert.match(rules.card(shop, k).en, /^Once you’ve paid/i);
    assert.match(rules.card(shop, k, {orderScreenshotProvided:true}).en, /use the screenshot you shared/i);
    assert.doesNotMatch(rules.card(shop, k, {orderScreenshotProvided:true}).en, /send a screenshot/i);
    assert.doesNotMatch(rules.card(shop, k, {orderIdProvided:true}).en, /order number/i);
  }
}
assert.equal(rules.legacyKey('B01'), 'M01');
assert.equal(rules.legacyKey('B01-2'), 'B01');
assert.equal(rules.legacyKey('C01-2'), 'G01');
for (const unknown of ['PH_EYEWEAR','UNKNOWN','constructor','VN_SWIM','']) {
  assert.equal(rules.scene(unknown,'B03'), null);
  assert.equal(rules.policy(unknown), '');
}
console.log('v3 cards, six-shop isolation, translated copy, paid-order completeness, legacy IDs and CommonJS/browser parity passed');

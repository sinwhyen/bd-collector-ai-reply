'use strict';
// 模拟负责人改表：改编号、改话术、加场景、删场景，看一键更新的生成和安全检查是否表现正确（不碰已安装的文件）
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { build } = require('./lib-build.cjs'), smoke = require('./smoke-cases.cjs');
const serviceDir = path.resolve(__dirname, '../../outputs/BD监控-0.9.69');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'ph-scenarios-raw.json'), 'utf8'));
let n = 0; const ok = (name, f) => { f(); n++; console.log('PASS', name); };
const edit = f => { const r = JSON.parse(JSON.stringify(base)); f(r); return r; };
const run = raw => { const b = build(raw, serviceDir); return { b, t: smoke.run(serviceDir, b.content) }; };

ok('原表：全部通过，没有缺译文', () => { const { b, t } = run(base); assert.equal(b.missing.length, 0); assert(t.results.every(x => x.ok)); });
ok('把重复的第二个 B01 改成 B06：规则按名称找到 B06，A03 后面紧接着发的还是它', () => {
  const raw = edit(r => { const s = r.scenarios.find(x => x.key === 'B01-2'); s.key = s.id = 'B06'; });
  const { t } = run(raw); assert(t.results.every(x => x.ok)); assert.equal(t.resolved['B01-2'], 'B06');
  assert(t.SC.cards(t.SC.R('A03')).some(c => c.id.startsWith('B06-')));
});
ok('改了 B03 的参考话术：缺译文列出来；B03 规则卡片先不显示，决策条注明待翻译；AI 仍拿到中文', () => {
  const raw = edit(r => { const ref = r.scenarios.find(x => x.key === 'B03').refs[0]; ref.zh = '亲爱的～大额优惠券后三个包包只要两百多比索，完成后全额退款哦～'; ref.hash = 'newhash00001'; });
  const { b, t } = run(raw); assert.equal(b.missing.length, 1); assert.equal(b.missing[0].id, 'B03');
  assert.equal(t.SC.cards('B03').length, 0); assert(/1 条参考话术待翻译/.test(t.SC.describe({ key: 'B03', why: 'x' })));
  const ai = t.SC.forAI({ key: 'B03', why: 'x' }, { code: 'buy_sample_refund' }); assert(ai.scenarios.find(s => s.key === 'B03').refs[0].zh.includes('两百多比索'));
});
ok('新增场景 B07：生成成功，AI 能读到；安全检查照样通过', () => {
  const raw = edit(r => r.scenarios.push({ ...JSON.parse(JSON.stringify(r.scenarios.find(x => x.key === 'B02'))), key: 'B07', id: 'B07', name: '达人说要和家人商量', refs: [{ n: 1, zh: '没问题亲爱的，商量好了随时告诉我～', hash: 'newhash00002' }] }));
  const { b, t } = run(raw); assert(t.results.every(x => x.ok)); assert(t.SC.forAI(null, { code: 'buy_sample_refund' }).scenarios.some(s => s.key === 'B07')); assert.equal(b.missing.length, 1);
});
ok('删掉 B05（或标成草稿）：安全检查不通过 → 不会更新', () => {
  const raw = edit(r => { r.scenarios.find(x => x.key === 'B05').enabled = false; });
  const { t } = run(raw); assert(t.unresolved.includes('B05')); assert(t.results.some(x => x.role === 'B05' && x.skipped));
});
console.log({ passed: n });

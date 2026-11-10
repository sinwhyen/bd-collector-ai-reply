'use strict';
// 场景库 JSON + 译文 → ph-scenarios.js（插件和服务各一份）。
// 用法：node build-scenarios.cjs 场景JSON 版本号（例：node build-scenarios.cjs ph-scenarios-raw.json 0.9.67）
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.resolve(__dirname, '../..'), ver = process.argv[3] || '0.9.67';
const raw = JSON.parse(fs.readFileSync(path.resolve(process.argv[2] || __dirname + '/ph-scenarios-raw.json'), 'utf8'));
const tr = JSON.parse(fs.readFileSync(__dirname + '/ph-translations.json', 'utf8'));
const S = W + '/outputs/BD监控-' + ver;
const BF = require(S + '/buy-sample-flow.js'), POLICY = require(S + '/decision-policy.js');
const sc = {}; vm.createContext(sc); vm.runInContext(fs.readFileSync(S + '/reply-lib.js', 'utf8'), sc);
const PH = sc.BDC_REPLY.SHOPS.PH.ENTRIES;
// reuse：已有的当地语原文（BD 写的，不算 AI 译文）
function reuse(key) {
  if (/^qq[1-4]$/.test(key)) { const l = BF.DATA.QQ[key].languages.PH; return { local: l.text, en: '', translation: !!l.translation, from: '话术整理 ' + BF.DATA.QQ[key].code }; }
  if (key === 'jj1') { const j = POLICY.standards.jj1; return { local: j.languages.PH.text, en: j.en || '', translation: false, from: '话术整理 jj,1' }; }
  const m = key.match(/^PH#(\d+)$/); if (m) { const e = PH.find(x => x.id === +m[1]); if (!e) throw Error('PH 话术库没有 #' + m[1]); return { local: e.text || e.th, en: e.en || '', translation: false, from: 'PH 话术库 #' + e.id }; }
  throw Error('未知 reuse ' + key);
}
// 场景库还没写的补充场景（ph-supplements.json，自带当地语）
const sup = JSON.parse(fs.readFileSync(__dirname + '/ph-supplements.json', 'utf8')).scenarios;
for (const x of sup) if (!raw.scenarios.some(s => s.id === x.id)) raw.scenarios.push(x);
const missing = [];
for (const s of raw.scenarios) for (const r of s.refs) {
  if (r.image || r.local) continue;
  const t = tr[r.hash];
  if (!t) { missing.push(s.key + ' 参考话术' + r.n + '（' + r.hash + '）：' + r.zh.slice(0, 30)); continue; }
  if (t.reuse) Object.assign(r, reuse(t.reuse)); else Object.assign(r, { local: t.local, en: t.en, translation: true });
}
if (missing.length) { console.log('缺译文（这些参考话术先不出规则卡片，AI 仍可参考中文）：'); missing.forEach(x => console.log('  ·', x)); }
const runtime = fs.readFileSync(__dirname + '/scen-runtime.js', 'utf8');
const out = "(function(g){'use strict';\n// 由 work/decision-0966/build-scenarios.cjs 生成（源：" + raw.source + "），不要手改数据部分\nconst DATA=" + JSON.stringify({ ...raw, builtAt: new Date().toISOString().slice(0, 10) }) + ";\n" + runtime + "\n})(globalThis);\n";
for (const dir of ['outputs/bd-collector-step1-' + ver, 'outputs/BD监控-' + ver]) fs.writeFileSync(path.join(W, dir, 'ph-scenarios.js'), out);
console.log('ph-scenarios.js 已写入', ver, '·', raw.scenarios.length, '个场景 ·', (out.length / 1024).toFixed(0), 'KB');

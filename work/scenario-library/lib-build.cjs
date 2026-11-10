'use strict';
// 场景库 JSON（read_scenarios.py 的输出）+ 译文 + 补充场景 → ph-scenarios.js 的内容。
// 一键更新（update-scenarios.cjs）和以后出新版本都用这里，保证场景库只有一份主数据：work/scenario-library。
const fs = require('fs'), path = require('path'), vm = require('vm');
const LIB = __dirname;

// serviceDir：提供 buy-sample-flow.js / decision-policy.js / reply-lib.js（用来取已有当地语原文）
function build(raw, serviceDir) {
  const tr = JSON.parse(fs.readFileSync(path.join(LIB, 'ph-translations.json'), 'utf8'));
  const sup = JSON.parse(fs.readFileSync(path.join(LIB, 'ph-supplements.json'), 'utf8')).scenarios;
  const BF = loadFresh(path.join(serviceDir, 'buy-sample-flow.js')), POLICY = loadFresh(path.join(serviceDir, 'decision-policy.js'));
  const sc = {}; vm.createContext(sc); vm.runInContext(fs.readFileSync(path.join(serviceDir, 'reply-lib.js'), 'utf8'), sc);
  const PH = sc.BDC_REPLY.SHOPS.PH.ENTRIES;
  function reuse(key) {
    if (/^qq[1-4]$/.test(key)) { const l = BF.DATA.QQ[key].languages.PH; return { local: l.text, en: l.en || '', translation: !!l.translation, from: '话术整理 ' + BF.DATA.QQ[key].code }; }
    if (key === 'jj1') { const j = POLICY.standards.jj1; return { local: j.languages.PH.text, en: j.en || '', translation: false, from: '话术整理 jj,1' }; }
    const m = key.match(/^PH#(\d+)$/); if (m) { const e = PH.find(x => x.id === +m[1]); if (!e) throw Error('PH 话术库没有 #' + m[1]); return { local: e.text || e.th, en: e.en || '', translation: false, from: 'PH 话术库 #' + e.id }; }
    throw Error('未知 reuse ' + key);
  }
  raw = JSON.parse(JSON.stringify(raw));
  // Owner-confirmed corrections survive one-click rebuilds of stale Excel text.
  const d10=JSON.parse(fs.readFileSync(path.join(LIB,'d10-confirmed.json'),'utf8'));
  for(const scene of raw.scenarios)if(scene.key==='D10'){
    scene.confirmedPolicy=d10;scene.refs=[d10.ref];
    scene.forbidden=(scene.forbidden||[]).filter(x=>x!=='不能给他说退款的有关事宜');
    scene.forbidden.push('不得承诺购买后立即退款；不得说已经下单、已收到视频或已提交财务');
    scene.focus='解释尚未成交的退款条件：每款商品1条带商品链接视频；完成合作要求并提交退款申请后24小时内退款，不是购买后立即退款';
  }
  const supAdded = [];
  for (const x of sup) if (!raw.scenarios.some(s => s.id === x.id || s.name === x.name.replace(/（补充.*）$/, ''))) { raw.scenarios.push(x); supAdded.push(x.id); }
  const missing = [];
  for (const s of raw.scenarios) for (const r of s.refs) {
    if (r.image || (r.local && r.en)) continue;
    const t = tr[r.hash];
    if (!t || !(t.reuse || t.en)) { missing.push({ key: s.key, id: s.id, name: s.name, n: r.n, hash: r.hash, zh: r.zh }); continue; }
    if (t.reuse) Object.assign(r, reuse(t.reuse)); else Object.assign(r, { local: t.local, en: t.en, translation: true });
  }
  const runtime = fs.readFileSync(path.join(LIB, 'scen-runtime.js'), 'utf8');
  const content = "(function(g){'use strict';\n// 由 work/scenario-library 生成（源：" + raw.source + "），不要手改数据部分\nconst DATA=" + JSON.stringify({ ...raw, builtAt: new Date().toISOString().slice(0, 10) }) + ";\n" + runtime + "\n})(globalThis);\n";
  return { content, missing, supAdded, raw };
}
function loadFresh(file) { delete require.cache[require.resolve(file)]; return require(file); }

module.exports = { build, LIB };
// 命令行：node lib-build.cjs 场景JSON 服务目录 输出目录1 [输出目录2 …]
if (require.main === module) {
  const [rawPath, serviceDir, ...outs] = process.argv.slice(2);
  const r = build(JSON.parse(fs.readFileSync(rawPath, 'utf8')), serviceDir);
  for (const d of outs) fs.writeFileSync(path.join(d, 'ph-scenarios.js'), r.content);
  console.log('ph-scenarios.js', (r.content.length / 1024).toFixed(0) + 'KB', '→', outs.length, '处；缺译文', r.missing.length, '条；补充场景', r.supAdded.join(',') || '无');
}

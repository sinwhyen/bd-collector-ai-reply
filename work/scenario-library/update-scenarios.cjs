'use strict';
// 一键更新菲律宾店场景库：读桌面上的《BD回复场景库*.xlsx》→ 检查 → 安全检查 → 更新已安装的服务和插件 → 重启服务。
// 用法：node update-scenarios.cjs [--check] [--force] [表格路径]
//   --check  只检查、不更新（看会改什么、有没有问题）
//   --force  安全检查有不通过的也更新（不建议）
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process'), crypto = require('crypto');
const LIB = __dirname, W = path.resolve(LIB, '../..');
const { build } = require('./lib-build.cjs'), smoke = require('./smoke-cases.cjs');
const args = process.argv.slice(2), CHECK = args.includes('--check'), FORCE = args.includes('--force');
const LOADED = path.join(os.homedir(), 'Downloads/bd-collector 11');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const say = (...a) => console.log(...a);

function lsof(a) { try { return cp.execFileSync('/usr/sbin/lsof', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { if (e.status === 1) return ''; throw e; } }
function unescapePath(raw) { const out = []; for (let i = 0; i < raw.length;) { const m = raw.slice(i).match(/^\\x([a-f0-9]{2})/i); if (m) { out.push(Buffer.from([parseInt(m[1], 16)])); i += 4; } else { const c = String.fromCodePoint(raw.codePointAt(i)); out.push(Buffer.from(c)); i += c.length; } } return Buffer.concat(out).toString('utf8'); }
const listeners = port => [...new Set(lsof(['-nP', '-iTCP:' + port, '-sTCP:LISTEN', '-t']).trim().split(/\s+/).filter(s => /^\d+$/.test(s)).map(Number))];
const cwdOf = pid => { const l = lsof(['-a', '-p', String(pid), '-d', 'cwd', '-Fn']).split('\n').find(s => s.startsWith('n')); return l ? unescapePath(l.slice(1)) : null; };
async function get(endpoint) { const c = new AbortController(), t = setTimeout(() => c.abort(), 3000); try { return await (await fetch('http://127.0.0.1:8788' + endpoint, { signal: c.signal })).json(); } finally { clearTimeout(t); } }
const verNum = v => String(v || '').split('.').map(Number).reduce((a, b) => a * 1000 + b, 0);

function findSheet() {
  const given = args.find(a => !a.startsWith('--'));
  if (given) return path.resolve(given);
  const desk = path.join(os.homedir(), 'Desktop');
  const list = fs.readdirSync(desk).filter(f => /^BD回复场景库.*\.xlsx$/.test(f) && !f.startsWith('~$')).map(f => path.join(desk, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  if (!list.length) throw Error('桌面上没有找到「BD回复场景库…xlsx」。可以把表格路径拖到命令后面再运行。');
  return list[0];
}

async function main() {
  const sheet = findSheet(), stamp = new Date().toISOString().replace(/[:.]/g, '-');
  say('表格：' + sheet + '（修改时间 ' + fs.statSync(sheet).mtime.toLocaleString() + '）');
  // 1. 读表
  const keep = path.join(LIB, 'source', stamp + '_' + path.basename(sheet)); fs.copyFileSync(sheet, keep);
  const rawPath = path.join(os.tmpdir(), 'bd-scen-' + stamp + '.json');
  const out = cp.execFileSync('python3', ['-I', path.join(LIB, 'read_scenarios.py'), keep, rawPath], { encoding: 'utf8' });
  say('\n① 读表\n' + out.trim().split('\n').map(l => '   ' + l.trim()).join('\n'));
  const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
  // 2. 找到正在运行的服务和插件
  const pids = listeners(8788); if (pids.length !== 1) throw Error('8788 上没有唯一的监控服务在运行（' + pids.length + ' 个）。请先运行最新版本的安装脚本。');
  const serviceDir = cwdOf(pids[0]); if (!serviceDir || !/outputs\/BD监控-0\.9\.\d+$/.test(serviceDir)) throw Error('8788 上的服务不是项目里的监控服务：' + serviceDir);
  const health = await get('/api/health'); const ver = health.version;
  if (verNum(ver) < verNum('0.9.67')) throw Error('正在运行的是 ' + ver + '，一键更新需要 0.9.67 或更新版本，请先安装 0.9.67。');
  const plugVer = (fs.readFileSync(path.join(LOADED, 'manifest.json'), 'utf8').match(/"version":\s*"([^"]+)"/) || [])[1];
  if (plugVer !== ver) throw Error('插件目录是 ' + plugVer + '，服务是 ' + ver + '，版本不一致。请先重新运行 ' + ver + ' 的安装脚本。');
  const pluginOut = path.join(W, 'outputs/bd-collector-step1-' + ver);
  say('\n② 已安装：服务和插件都是 ' + ver);
  // 3. 生成
  const r = build(raw, serviceDir);
  say('\n③ 生成场景数据：' + r.raw.scenarios.length + ' 个场景（给 AI 的 ' + r.raw.scenarios.filter(s => s.enabled).length + ' 个）' + (r.supAdded.length ? '，补充场景 ' + r.supAdded.join('、') : ''));
  if (r.missing.length) {
    say('   有 ' + r.missing.length + ' 条参考话术还没有英文译文（菲律宾店只填英文；规则卡片先不显示它们，AI 仍会参考中文）：');
    r.missing.forEach(m => say('   · ' + m.id + ' ' + m.name + ' 参考话术' + m.n + '：' + m.zh.replace(/\s+/g, ' ').slice(0, 40)));
    fs.writeFileSync(path.join(LIB, '待翻译.json'), JSON.stringify(r.missing, null, 1));
    say('   清单已存到 work/scenario-library/待翻译.json，发给 Claude 补译文即可。');
  } else if (fs.existsSync(path.join(LIB, '待翻译.json'))) fs.unlinkSync(path.join(LIB, '待翻译.json'));
  // 4. 和现在用的比，列出改了什么
  const oldFile = path.join(serviceDir, 'ph-scenarios.js'), oldData = fs.existsSync(oldFile) ? (fs.readFileSync(oldFile, 'utf8').match(/const DATA=(\{[\s\S]*?\});\n/) || [])[1] : null;
  if (oldData) {
    const o = JSON.parse(oldData).scenarios, n = r.raw.scenarios, h = s => crypto.createHash('sha1').update(JSON.stringify([s.name, s.type, s.stage, s.must, s.mustNot, s.forbidden, s.focus, s.refs.map(x => x.zh || x.image), s.antiExample, s.handoff, s.next, s.status])).digest('hex');
    const ok = new Map(o.map(s => [s.key, s])), nk = new Map(n.map(s => [s.key, s]));
    const added = n.filter(s => !ok.has(s.key)), removed = o.filter(s => !nk.has(s.key)), changed = n.filter(s => ok.has(s.key) && h(ok.get(s.key)) !== h(s));
    say('\n④ 和现在用的场景库相比：新增 ' + added.length + '，删除 ' + removed.length + '，修改 ' + changed.length);
    for (const [tag, list] of [['新增', added], ['删除', removed], ['修改', changed]]) list.forEach(s => say('   ' + tag + '：' + s.id + ' ' + s.name));
    if (added.length) say('   提醒：新增的场景 AI 会直接读到；插件规则（规则卡片 / 自动回复）要不要自动选它，需要 Claude 加判断规则。');
  }
  // 5. 安全检查
  const t = smoke.run(serviceDir, r.content);
  say('\n⑤ 安全检查（负责人截图里的达人 + 关键流程）');
  for (const x of t.results) say('   ' + (x.skipped ? '－ 跳过（表里找不到这个场景）' : x.ok ? '✓' : '✗') + ' ' + x.name + '：应为 ' + x.want + '，实际 ' + (x.got || '无') + (x.err ? '（出错：' + x.err + '）' : ''));
  if (t.unresolved.length) say('   插件规则要用、但表里找不到的场景：' + t.unresolved.join('、') + '（这些情况会退回原来的规则推荐）');
  const bad = t.results.filter(x => !x.ok && !x.skipped);
  if (bad.length && !FORCE) throw Error('安全检查有 ' + bad.length + ' 项不通过，没有更新（旧场景库照常使用）。把上面的结果发给 Claude；确定要更新可以加 --force。');
  if (CHECK) { say('\n只检查模式：没有更新任何文件。'); return; }
  // 6. 更新前确认服务空闲
  const status = await get('/api/status').catch(() => ({})); if (status.tasks?.some(x => x.running)) throw Error('有批量任务正在运行，结束后再更新。');
  const ai = await get('/api/ai-status').catch(() => ({})); if (ai.activeRequests > 0) throw Error('有 AI 请求正在生成，稍后再更新。');
  // 7. 备份、写入
  const backup = path.join(W, 'outputs/backups/场景库更新前_' + stamp); fs.mkdirSync(backup, { recursive: true });
  for (const [dir, tag] of [[serviceDir, '服务'], [LOADED, '插件加载目录'], [pluginOut, '插件版本目录']]) if (fs.existsSync(path.join(dir, 'ph-scenarios.js'))) fs.copyFileSync(path.join(dir, 'ph-scenarios.js'), path.join(backup, tag + '_ph-scenarios.js'));
  for (const dir of [serviceDir, LOADED, pluginOut]) fs.writeFileSync(path.join(dir, 'ph-scenarios.js'), r.content);
  fs.copyFileSync(rawPath, path.join(LIB, 'ph-scenarios-raw.json'));
  fs.appendFileSync(path.join(LIB, '更新记录.md'), '- ' + new Date().toLocaleString() + ' · ' + path.basename(sheet) + ' · ' + r.raw.scenarios.length + ' 个场景 · 待翻译 ' + r.missing.length + ' · 版本 ' + ver + ' · 备份 ' + path.basename(backup) + '\n');
  say('\n⑥ 已更新服务、插件加载目录和 ' + ver + ' 版本目录（备份：outputs/backups/' + path.basename(backup) + '）');
  // 8. 重启服务（服务启动时读场景库）
  say('\n⑦ 重启服务…');
  process.kill(pids[0], 'SIGTERM'); for (let i = 0; i < 50 && listeners(8788).includes(pids[0]); i++) await sleep(100);
  if (listeners(8788).length) throw Error('旧服务没有停下来，请手动关掉旧终端后重新运行。');
  const child = cp.spawn(process.execPath, ['bd-monitor-server.js'], { cwd: serviceDir, env: { ...process.env, PORT: '8788', BD_MONITOR_ROOT: serviceDir, BD_ENV_DIR: path.join(W, 'outputs/BD监控-0.9.45') }, stdio: 'inherit' });
  let h2; for (let i = 0; i < 30; i++) { try { h2 = await get('/api/health'); if (h2.version === ver) break; } catch {} await sleep(300); }
  if (h2?.version !== ver) { child.kill(); throw Error('服务没有重新启动成功。备份在 ' + backup + '，可以重新运行 ' + ver + ' 的安装脚本恢复。'); }
  say('\n完成：服务 ' + ver + ' 已用新场景库重新启动（请保持这个终端开着）。');
  say('下一步：打开 chrome://extensions，对插件点「重新加载」，再刷新所有 TikTok 聊天页和侧边栏。');
  process.on('SIGINT', () => child.kill('SIGTERM')); child.once('exit', code => { say('服务已退出：' + code); process.exitCode = code || 0; });
}
main().catch(e => { console.error('\n没有更新：' + e.message); process.exitCode = 1; });

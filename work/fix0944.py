from pathlib import Path
import shutil,json,subprocess,zipfile
b=Path('outputs');p=b/'bd-collector-step1-0.9.44';s=b/'BD监控-0.9.44';shutil.copytree(b/'bd-collector-step1-0.9.42',p);shutil.copytree(b/'BD监控-0.9.43',s,ignore=shutil.ignore_patterns('.env','node_modules','updates','ai-log.json','ai-events.json','ai-quota.json','monitor-data.json'));(s/'updates').mkdir()
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.44';f.write_text(json.dumps(m,ensure_ascii=False,indent=2))
f=p/'ai-background.js';t=f.read_text().replace("msg.type==='BD_AI_REPLY'?8000:3000", "msg.type==='BD_AI_REPLY'?35000:3000");f.write_text(t)
f=p/'content.js';f.write_text(f.read_text().replace('请求超过8秒','请求超过服务器等待上限'))
f=s/'ai-server.js';t=f.read_text().replace("'ANTHROPIC_BASE_URL','AI_PER_PC", "'ANTHROPIC_BASE_URL','AI_TIMEOUT_MS','AI_PER_PC");needle="const cfg=JSON.parse(fs.readFileSync(path.join(__dirname,'ai-config.json'),'utf8'));";assert needle in t;t=t.replace(needle,needle+"\n const configuredTimeout=Number(env.AI_TIMEOUT_MS||cfg.timeoutMs);cfg.timeoutMs=Number.isFinite(configuredTimeout)?Math.max(1000,Math.min(30000,configuredTimeout)):30000;");f.write_text(t)
f=s/'ai-config.json';cfg=json.loads(f.read_text());cfg['timeoutMs']=30000;f.write_text(json.dumps(cfg,ensure_ascii=False,indent=2))
f=s/'.env.example';f.write_text(f.read_text()+'\n# 等待第三方返回，最大30000毫秒；插件35秒后兜底\nAI_TIMEOUT_MS=30000\n')
old=b/'BD监控-0.9.43'
if(old/'.env').exists():
 lines=[l for l in (old/'.env').read_text().splitlines()if not l.strip().startswith('AI_TIMEOUT_MS=')];(s/'.env').write_text('\n'.join(lines)+'\nAI_TIMEOUT_MS=30000\n');(s/'.env').chmod(0o600)
if(old/'node_modules').exists():(s/'node_modules').symlink_to((old/'node_modules').resolve(),target_is_directory=True)
notes='''\n\n# 0.9.44 第三方响应等待修复\n\n用户平台实机记录显示一次请求耗时11秒、产生token及费用，而此前服务器8秒即放弃。此版服务器等待改为30秒，通过.env的AI_TIMEOUT_MS配置（范围1–30秒）；插件AI请求35秒超时，给服务器返回超时原因预留时间。无重试，避免自动重复计费。监控普通请求超时不改。需插件和服务器一起更新。\n\n旧终端Ctrl+C后进入BD监控-0.9.44运行node bd-monitor-server.js；本机Key、第三方地址与SDK已复用。结果仍需通过JSON/安全校验，不保证有费用即一定产生可用卡片。截图费用为第三方实际结算，原官方价格估算仅供参考，不能当第三方账单。未发起新的真实API请求。\n'''
with(p/'使用说明.md').open('a')as f:f.write(notes)
(s/'0.9.44说明.md').write_text(notes)
for f in list(p.glob('*.js'))+list(s.glob('*.js')):subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for folder,name in [(p,'bd-collector-step1-0.9.44.zip'),(s,'BD局域网升级包-0.9.44.zip')]:
 with zipfile.ZipFile(b/name,'w',zipfile.ZIP_DEFLATED)as z:
  for f in folder.rglob('*'):
   if f.is_symlink()or'node_modules'in f.parts:continue
   if f.is_file()and f.name!='.env':z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(b/name)as z:assert z.testzip()is None;assert not any(n.endswith('/.env')for n in z.namelist())
print('0.9.44 packaged; syntax/ZIP checks passed. No live API request.')

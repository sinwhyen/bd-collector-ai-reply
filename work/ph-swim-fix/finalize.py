from pathlib import Path
import json,shutil,subprocess,zipfile,hashlib
w=Path('work/ph-swim-fix');p=Path('outputs/bd-collector-step1-0.9.41');srv=Path('outputs/BD监控-0.9.41');out=Path('outputs/菲律宾泳衣接入修复-0.9.41');out.mkdir(exist_ok=True);t=out/'工具';shutil.copytree('outputs/泰国泳衣话术库_FThailand_2026-11-01/工具',t,ignore=shutil.ignore_patterns('__pycache__'))
E=json.loads((w/'entries.json').read_text());S=json.loads((w/'shop.json').read_text())
(t/'lib_ph_swim.py').write_text('# F PHILIPPINES本店原话，不使用箱包库。\nL = '+repr([(e['stage'],e['scene'],e['text'],e['zh'],e['note'])for e in E])+'\nEN = '+repr({e['id']:e['en']for e in E})+'\nEN_SOURCE = '+repr({e['id']:e['enSource']for e in E})+'\n')
(t/'rules_ph_swim.py').write_text('RULES = '+repr([(r['name'],r['re'],r['ids'],r['why'])for r in S['RULES']])+'\nIMAGE_RULES = []\nFOLLOW = '+repr(S['FOLLOW'])+'\nNEXT = '+repr({int(k):v for k,v in S['NEXT'].items()})+'\n')
f=t/'genlib2.py';s=f.read_text().replace("'TH_SWIM':('lib_th_swim','rules_th_swim',[1,2,4],[26,25])", "'TH_SWIM':('lib_th_swim','rules_th_swim',[1,2,4],[26,25]),'PH_SWIM':('lib_ph_swim','rules_ph_swim',[1,2,5],[10,11])")
s=s.replace("for code in out: out[code].update(META[code])", "META['PH_SWIM']={'name':'F PHILIPPINES','label':'菲律宾泳衣店 · F PHILIPPINES','aliases':['F PHILIPPINES','F Philippines','F 菲律宾'],'country':'PH','category':'泳衣'}\nfor code in out: out[code].update(META[code])");f.write_text(s)
f=t/'tpl2.js';s=f.read_text().replace("shop==='TH_SWIM'", "['TH_SWIM','PH_SWIM'].includes(shop)").replace("l.trim()!=='F Thailand'", "l.trim()!=='F Thailand'&&l.trim()!=='F PHILIPPINES'");f.write_text(s)
subprocess.run(['python3','genlib2.py','reply-lib.js'],cwd=t,check=True)
for target in [p/'reply-lib.js',srv/'reply-lib.js',out/'reply-lib.js']:shutil.copy2(t/'reply-lib.js',target)
# New runtime only; old config and packages stay untouched and never enter ZIP.
prior=Path('outputs/BD监控-0.9.39')
if (prior/'.env').exists():shutil.copy2(prior/'.env',srv/'.env');(srv/'.env').chmod(0o600)
if (prior/'node_modules').exists() and not (srv/'node_modules').exists():(srv/'node_modules').symlink_to((prior/'node_modules').resolve(),target_is_directory=True)
notes='''\n\n# 0.9.41 菲律宾泳衣与AI身份修复\n\nF PHILIPPINES使用新PH_SWIM独立库32条，不使用Bao Daren PH箱包库；29条原本是英文，3条他加禄语有AI英文译文待菲律宾BD校对。页面按F PHILIPPINES/F 菲律宾店名识别，仍可手动选库并按shop_id保存；只填入，不自动发送。库内不含评论/五星/返现或真实联系方式，不新增佣金和寄样承诺。\n\nAI服务器同步注册PH_SWIM与TH_SWIM，并持有相同的专属库；必须更新服务器和插件两边，只有新版插件配旧服务器仍会提示未匹配。旧版目录不动。具体规格、数量、金额、退款、投诉、审核等仍人工核实，不猜。\n'''
with(p/'使用说明.md').open('a')as f:f.write(notes)
readme='''# 菲律宾泳衣AI接入修复0.9.41\n\n已确认：0.9.39服务端的PH请求被AI_SHOP_UNKNOWN拦截，apiAttempted=false。F PHILIPPINES泳衣店未登记，而PH只对应Bao Daren PH箱包库；0.9.40只加了泰国泳衣。此版补上遗漏，不把泳衣店改名伪装成箱包店。\n\n## 本机更新\n\n1. 用0.9.41插件内容覆盖Chrome原加载目录，扩展程序页重新加载，刷新TikTok后台。不要删除卸载插件。\n2. 原服务器终端Control+C，执行：\n\n```bash\ncd "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/BD监控-0.9.41"\nnode bd-monitor-server.js\n```\n\n本机新目录已复用此前配置的.env和SDK，无需重填；ZIP不含它们。若在别的电脑部署，需npm install并自行放入.env。\n\n3. 监控地址不变http://127.0.0.1:8787。打开F PHILIPPINES会话，确认话术店铺为“菲律宾泳衣店 · F PHILIPPINES”；识别失败手动选择并保存。再点AI再想想，核对卡片，不发送。\n\n## 本版内容与边界\n\n菲律宾泳衣数据133段、16238条原始消息，records店名全部F PHILIPPINES。只在本地处理，没有把导出JSON、去图副本或归一化聊天打包。筛出本店成功进展对话中32条基础话术：29条英文原话、3条他加禄语，英文译文待BD校对。以合作沟通、样品细节、选款、已确认的用券操作、收货/拍摄询问、礼貌跟进为主，未导入旧箱包佣金、商品或免费样品条件。\n\n此交付是针对当前“菲律宾泳衣无法使用”的基础库与AI注册修复，并非完整的菲律宾泳衣学习Excel交付；原始菲律宾数据的完整语言统计、工作簿与独立回测报告尚未交付，不能宣称该学习任务全部完成。生成工具已加入PH_SWIM的L/EN及规则，后续重生成不会丢失这家店。\n\n服务器同时注册泰国泳衣F Thailand，旧三店配置不变。未知店、国家、类目不一致继续拒绝。模型/Key是否能实际调用仍须重启新版后确认，本次没有调用外部API或发送聊天消息。\n\n本次修改：插件manifest、reply-lib、content及使用说明；服务器reply-lib、ai-config、部署说明/发布元数据。发送桥、任务锁、批量执行、图片/商品及采集保持原版。\n'''
(out/'修复与Mac测试.md').write_text(readme);(srv/'0.9.41修复与Mac测试.md').write_text(readme)
for f in list(p.glob('*.js'))+list(srv.glob('*.js'))+list(t.glob('*.js')):subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
def pack(folder,target):
 with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED)as z:
  for f in sorted(folder.rglob('*')):
   if f.is_symlink() or any(v in {'node_modules','__pycache__','.git'}for v in f.parts):continue
   if f.is_file() and f.name not in {'.env','ai-log.json','ai-events.json','ai-quota.json','monitor-data.json'}:z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(target)as z:assert z.testzip() is None;assert not any(n.endswith('/.env') or '/node_modules/'in n for n in z.namelist())
z=Path('outputs/bd-collector-step1-0.9.41.zip');pack(p,z);(srv/'updates'/z.name).write_bytes(z.read_bytes());(srv/'updates/latest.json').write_text(json.dumps({'version':'0.9.41','notes':'菲律宾泳衣专属库及两家泳衣店AI身份登记；需同步升级服务器','zip':z.name,'sha256':hashlib.sha256(z.read_bytes()).hexdigest()},ensure_ascii=False,indent=2)+'\n');pack(srv,Path('outputs/BD局域网升级包-0.9.41.zip'));print('Packaged .41 plugin/server; private Mac runtime prepared, no credentials in ZIP.')

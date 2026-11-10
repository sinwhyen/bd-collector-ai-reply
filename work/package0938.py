from pathlib import Path
import json,subprocess,zipfile,hashlib
b=Path('outputs');p=b/'bd-collector-step1-0.9.38';server=b/'BD监控-0.9.38';old=b/'bd-collector-step1-0.9.37'
intro='''

# 0.9.38：AI 补充推荐（2026-11-03）

规则推荐继续使用原库；不足3条时请求监控服务器补足。右上角“AI 再想想”重新生成3条AI候选；本地语/英文沿用按店铺保存的选择。AI卡片标注AI，中文意思保留；填入只写聊天输入框，不自动发送。转人工提示为内部信息，禁止填入给达人。

在插件图标打开的侧边栏，进入“设置 / 备用上传 / 导出”，启用AI推荐（默认开），服务器地址沿用监控地址。没有服务器/API Key、接口超时或输出不合格时继续显示规则推荐，灰字提示AI暂不可用。邀请文字消息的“AI话术”生成3条开场，手动选一条追加成新版本，不自动发送，原预览和正式确认不变。

服务器必须单独升级至BD监控-0.9.38，按其《AI部署与验收.md》安装Node.js20+、npm install，在服务器目录手动建立.env填写ANTHROPIC_API_KEY。Key永远不要放进插件、截图、聊天或ZIP。SDK只在服务器调用官方API；插件发送前和服务器发出前各脱敏一次。脱敏后的最近20条原文及该店话术库会发送给Anthropic；聊天中的图片不上传。

当前已核实库：Bao Daren TH 86条、Bao Daren PH 73条、Bao Daren MY 69条，均为箱包库。未识别店铺或未交付专属库的泳衣店不会套用箱包库生成AI。新增店铺须先补专属库，并配置服务器ai-config.json的名字、国家、类目、library。

AI填入采纳及随后发送原文只上传脱敏文本。沿用页面消息扫描读取发送结果；填写后的编辑观察窗为10分钟，当前会话可见且扫描正常时持续检测，发出后无需另点按钮；后台暂停/刷新/关页可能漏统计，不会为了统计触发发送。切到其他会话时不会把别人的发送算作当前采纳。

升级：覆盖同事原插件目录 → chrome://extensions 重新加载 → 刷新TikTok后台。不要卸载重装，避免本机数据丢失。原0.9.37目录未改动。
'''
with(p/'使用说明.md').open('a') as f:f.write(intro)
(server/'AI部署与验收.md').write_text('''# AI补充推荐：服务器部署与验收

## 部署

将本目录部署到原监控电脑的新目录，保留旧目录备份；迁移旧monitor-data.json等业务文件，不覆盖原业务数据。安装Node.js20或更新版本，在本目录终端执行`npm install`，再执行`npm start`（或启动监控.bat）。官方依赖@anthropic-ai/sdk固定1.4.0；部署机器需要连npm及https://api.anthropic.com。监控端口默认8787，原上报和升级接口保留。

复制.env.example为.env，填入ANTHROPIC_API_KEY，只保存在服务器。可调AI_PER_PC_PER_MINUTE=20、AI_GLOBAL_DAILY_LIMIT=3000；按服务器本地日期重置日计数。每台电脑按连接源IP计分钟限额，同一出口IP共享限额；全局日计数持久化。可选BD_TOKEN与插件监控口令一致。修改.env后重启Node。不要把.env、运行日志、业务数据或node_modules发给同事。

未配置Key时监控仍能运行，无需AI依赖即可返回空AI结果；要启用AI必须先安装SDK。插件地址沿用监控地址，AI默认开启，可在设置关闭。看板新增独立AI区，按店铺显示今日请求次数（包括失败尝试）、成功率、平均响应时间、已知用量估算费用及采纳率；有超时未返回用量会标明数量，费用不把未知用量当作已知零成本。

## 模型与费用

ai-config.json：claude-sonnet-5-5、8秒总超时、maxRetries=0、maxOutputTokens=1800、effort=low。每次静态系统前缀包含该店整份本地语/英文/中文库，末块设置5分钟ephemeral缓存；不按会话变化前缀。敏感及评价类内容从AI上下文剔除。首次需写缓存；命中必须由API返回cache_read_input_tokens确认。

2026-11-03核对官方每百万tokens美元价格：普通输入2、输出10、5分钟缓存写入2.50、缓存读取0.10。价格集中在ai-config.json，可随官方调整。费用=(普通输入×2+输出×10+缓存写入×2.5+缓存读取×0.1)/1000000。

官方来源：https://platform.claude.com/docs/en/models/sonnet-5-5/overview 、https://platform.claude.com/docs/en/about-claude/pricing 、https://platform.claude.com/docs/en/build-with-claude/prompt-caching 。价格只为估算，以供应商账单为准。

ai-log.json只记录时间、脱敏电脑、店铺、token用量、缓存量、耗时、成功/失败及费用，不存聊天或提示词。超时未知用量记null。ai-events.json独立保存脱敏的采纳/实际发送文本；不保存达人用户名。ai-quota.json保存日计数及IP哈希。采用串行原子写盘。日志文件不包含在交付包中。

## 隐私与人工判断

两端重复处理已知用户名、电话、邮箱、URL、账号、地址/凭证字段；涉及地址或凭证的整条消息隐藏。实际使用前应用店铺真实语言样例再次核对，自由格式且没有标签的人名/地址不能靠正则保证完全识别。投诉、退款、纠纷及不确定条款显示转人工，不输出自动承诺；AI只供BD选择/校对，不能代替人工核实条款。不要把密钥贴进聊天。

## 本次验收边界

模拟服务验证：无Key空返回、双重脱敏、缓存前缀稳定、8秒参数/禁重试、严格JSON3条、超时空返回、投诉转人工、限额与持久计数、按API usage公式计费、采纳统计。实际UI函数的mock DOM验证：3张AI卡、本地/英文切换、仅填入、编辑后发送采纳、失败保留规则；旧邀请/采集/海报/商品/任务锁/看门狗模拟回归通过。真实监控HTTP处理器的模拟请求验证原接口及AI无Key接口。全部JS语法检查通过。

未提供Key，未调用真实Anthropic；本环境npm下载因DNS失败，SDK安装和官方服务连接未实测。没有真实平均token/费用、缓存命中或3秒响应结果，测试中的usage为人工模拟，未混入交付日志。部署后请实际连续调用同店2次，再检查ai-log.json；平均token和费用用真实日志/看板统计。

需实机确认：TH/PH/MY各一次自然语言质量与英文填入不发送；投诉转人工；Chrome翻译原文读取；AI开场插入新版本；断网/无Key回退；PII用虚构样例检查发包；采纳填入后修改并发送后30秒内日志；同店第二次缓存命中；看板费用/采纳率。未交付菲律宾泳衣店专属话术库，本版不会错误套用箱包库，补库后才能启用。
''')
(server/'一键升级使用说明.md').write_text((server/'一键升级使用说明.md').read_text().replace('0.9.37','0.9.38')+'\n\n本版AI服务器依赖/.env配置见《AI部署与验收.md》。更新插件ZIP不等于升级服务器，服务器需单独部署。\n')
js=list(p.rglob('*.js'))+list(server.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
html=(server/'dashboard.html').read_text();Path('work/dashboard0938-check.js').write_text(html.split('<script>')[1].split('</script>')[0]);subprocess.run(['node','--check','work/dashboard0938-check.js'],check=True)
assert json.loads((p/'manifest.json').read_text())['version']=='0.9.38'
for name in ['main-world.js','reply-lib.js','image-codec.js','invite-watchdog.js','task-scope.js','invite-policy.js','batch-messages.js','collect-panel.js']:assert (p/name).read_bytes()==(old/name).read_bytes(),name
assert (server/'ai-privacy.js').read_bytes()==(p/'ai-privacy.js').read_bytes()
for cs in json.loads((p/'manifest.json').read_text())['content_scripts']:
 for f in cs.get('js',[]):assert(p/f).is_file()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file() and f.name not in {'.env','ai-log.json','ai-events.json','ai-quota.json','monitor-data.json'} and not any(part in {'node_modules','.git','__pycache__'} for part in f.parts):z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None;assert not any(n.endswith('/.env') for n in z.namelist())
zipname=p.name+'.zip';pack(p,b/zipname);sha=hashlib.sha256((b/zipname).read_bytes()).hexdigest();(server/'updates'/zipname).write_bytes((b/zipname).read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.38','notes':'AI补充推荐、开场候选、双重脱敏及AI看板；服务器需单独配置Key','zip':zipname,'sha256':sha},ensure_ascii=False,indent=2)+'\n');pack(server,b/'BD局域网升级包-0.9.38.zip')
changed=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not(old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
report=f'''# 0.9.38交付与验收

插件差异文件：{', '.join(changed)}。

后台新增ai-background.js转发白名单请求；ai-privacy.js两端脱敏。content.js新增AI卡、补齐/重想、转人工、填入采纳跟踪及邀请AI开场入口；sidepanel.js新增AI候选；popup开关；manifest注册脱敏脚本/版本。规则库未改，TH86/PH73/MY69条及原推荐编号不变，原文回测输出等价。main-world、图片、看门狗、锁、跳过策略和消息模型字节未变。

服务器：bd-monitor-server.js增加AI路由与.env读取；新增ai-server.js、ai-privacy.js、ai-config.json、reply-lib.js快照、package.json、.env.example、.gitignore和AI部署说明；dashboard.html新增分店AI统计；更新发布元数据及使用说明。插件内没有SDK/Key。

检查：共{len(js)}个JS通过node --check，另看板内联JS通过。AI服务/AI后台转发/AI卡片实际函数mock测试通过；邀请、采集、联系人搜索、图片、商品、锁/看门狗、侧边栏/结果、隐藏恢复模拟回归通过。监控HTTP处理器通过，无真实端口监听。两个ZIP CRC与manifest路径通过。

尚未实测：npm安装（本环境DNS失败）、真实API/Key、真实Chrome/TikTok语言质量/30秒采纳/缓存/耗时。当前真实平均token及单次估算费用：无数据。模拟usage测试仅用于验证计算公式，不作为成本测量。泳衣专属库尚未存在，服务器拒绝套箱包库。

部署详见BD监控-0.9.38/AI部署与验收.md。旧0.9.37未改。更新同事插件覆盖原目录→重新加载扩展→刷新TikTok页，不卸载重装。

插件ZIP SHA256：{sha}
''';(b/'bd-collector-step1-0.9.38-验收记录.md').write_text(report)
print(json.dumps({'version':'0.9.38','jsChecks':len(js),'changed':changed,'zip':str(b/zipname),'serverZip':str(b/'BD局域网升级包-0.9.38.zip')},ensure_ascii=False,indent=2))

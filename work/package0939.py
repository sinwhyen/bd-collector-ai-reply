from pathlib import Path
import json,subprocess,zipfile,hashlib,shutil,os
b=Path('outputs');p=b/'bd-collector-step1-0.9.39';s=b/'BD监控-0.9.39'
notes='''

# 0.9.39 AI店铺识别修复

0.9.38实机AI日志表明请求到达服务器，但在调用API前因店铺匹配失败退出；此结果不能用来证明Key有效或无效。旧版只按店铺名全等比较，网页翻译/店铺名称读取失败会造成规则已识别TH、AI却未匹配。现发出当前IM网址中的shop_id/shop_region，服务端按已登记ID或确切店名识别并交叉验证国家和类目。不是只按国家套库。

服务器ai-config.json的TH shopIds加入7495488156553611341，此ID来自此前用户确认的正常泰国店网址；若本次使用的店铺ID不同，不自动绑定，需要核实后将真实ID加入该店shopIds。PH/MY仍按准确店名匹配，可按同样方法登记其确认过的ID。不得把泳衣店ID放进箱包店登记表。

界面现在显示店铺未匹配、国家/类目不符、未配置Key、API认证/权限/模型/限流/超时/响应校验及网络失败的原因。监控口令和Anthropic Key错误分别显示。ai-log.json新增errorCode、可用时httpStatus和shopMatchedBy，不存原始聊天和用户名。

插件和服务器必须一起更新至0.9.39；只更新一边不能保证店铺ID字段生效。旧版目录、Key、SDK及业务数据不动。
'''
with(p/'使用说明.md').open('a') as f:f.write(notes)
(s/'0.9.39修复与Mac测试.md').write_text('''# 0.9.39修复与Mac测试

已确认的实机故障：0.9.38服务端收到4次请求，error为“该店没有已核实的专属AI话术库”，apiAttempted=false。修复店铺ID识别及明确失败提示。不是重新填Key的操作问题。

## 当前Mac使用

当前配置好的服务器是“BD监控-0.9.38 2”，为方便切换，本机0.9.39运行目录已复制其.env（仅本机文件、不进ZIP），并复用其已装SDK。服务器须重启才会运行新代码。

1. 原服务器终端按Control+C。
2. 在终端执行：

```bash
cd "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/BD监控-0.9.39"
node bd-monitor-server.js
```

3. 将0.9.39插件内容覆盖原来Chrome加载的插件目录（不要删除卸载插件），到chrome://extensions点重新加载，再刷新TikTok后台。
4. 监控地址保持http://127.0.0.1:8787，打开当前泰国店聊天点“AI再想想”。如成功出现卡片，只验证生成/填入，不发送；如失败，请提供界面现在显示的具体原因。

双击启动监控.command也可启动，但第一次macOS拦截时仍建议用上述终端命令，不要关闭系统安全保护。

## 其他电脑部署

ZIP不含.env/node_modules/运行日志。部署服务器需Node20+、npm install，再在服务器配置自己的.env；原配置/业务数据自行保留。店铺ID与配置必须一一核对。监控只需服务器部署一次，同事只更新插件。价格、模型、限流沿用0.9.38，详细AI部署说明仍适用。

## 验收边界

已通过模拟：登记TH的ID在店名为空/中文翻译时通过身份校验；错误国家、类目、其他店ID及陌生ID不能只靠TH代码通过；NFKC店名匹配；ID字段白名单传递；API401显示认证错误。既有AI/邀请/采集/搜索/图片/商品/看门狗模拟回归通过。全部JS及看板内联脚本语法通过。

未实际调用Claude、未确认本次后台IM的ID与登记值一致，也未在真实Chrome安装验收。若ID不同，请用IM网址shop_id核对后登记，不猜测店铺身份。此版本修复已确认的API调用前拦截；实际Key、账号模型权限和网络仍需切换新版后继续测，不能宣称AI已端到端成功。
''')
(s/'启动监控.command').write_text('''#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "未找到 Node.js，请安装 Node.js 20 或更新版本后再运行。"
  read -r "?按回车退出"
  exit 1
fi
node bd-monitor-server.js
read -r "?服务已退出，按回车关闭窗口"
''');(s/'启动监控.command').chmod(0o755)
js=list(p.rglob('*.js'))+list(s.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
html=(s/'dashboard.html').read_text();Path('work/dashboard0939-check.js').write_text(html.split('<script>')[1].split('</script>')[0]);subprocess.run(['node','--check','work/dashboard0939-check.js'],check=True)
for name in ['main-world.js','reply-lib.js','background.js','image-codec.js','invite-watchdog.js','task-scope.js','invite-policy.js','batch-messages.js','collect-panel.js','popup.js','sidepanel.js']:assert (p/name).read_bytes()==(b/'bd-collector-step1-0.9.38'/name).read_bytes(),name
assert (s/'ai-privacy.js').read_bytes()==(p/'ai-privacy.js').read_bytes()
def pack(folder,target):
 with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_symlink() or any(x in {'node_modules','.git'} for x in f.parts):continue
   if f.is_file() and f.name not in {'.env','ai-log.json','ai-events.json','ai-quota.json','monitor-data.json'}:z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(target) as z:assert z.testzip() is None;assert not any(n.endswith('/.env') or '/node_modules/' in n for n in z.namelist())
pluginzip=b/(p.name+'.zip');pack(p,pluginzip);(s/'updates'/pluginzip.name).write_bytes(pluginzip.read_bytes());(s/'updates/latest.json').write_text(json.dumps({'version':'0.9.39','notes':'修复AI店铺ID匹配，明确显示AI失败原因；需同步更新服务器','zip':pluginzip.name,'sha256':hashlib.sha256(pluginzip.read_bytes()).hexdigest()},ensure_ascii=False,indent=2)+'\n');pack(s,b/'BD局域网升级包-0.9.39.zip')
# Local runtime only: never copy credentials into release artifacts.
prior=b/'BD监控-0.9.38 2'
if (prior/'.env').exists():shutil.copy2(prior/'.env',s/'.env');(s/'.env').chmod(0o600)
if (prior/'node_modules').exists() and not (s/'node_modules').exists():(s/'node_modules').symlink_to((prior/'node_modules').resolve(),target_is_directory=True)
report='''# 0.9.39验收

故障实机证据：4条AI日志均在店铺校验前退出，apiAttempted=false，无API费用。修复基于已核实TH ID允许店名缺失/翻译、保留陌生店/国家/类目拦截，并展示安全失败原因。TH ID来源为用户此前给出的正确店铺URL，当前实机店铺ID尚需核对。

修改插件manifest.json、content.js、ai-background.js、ai-privacy.js、使用说明.md；服务器ai-server.js、ai-config.json、ai-privacy.js、部署说明、新Mac启动脚本及发布元数据。旧版目录未改，推荐库/发送桥/邀请执行/采集/锁/看门狗未改。

17组模拟测试通过，25个JS及看板内联JS通过语法检查。ZIP CRC检查通过，不含.env、SDK或运行日志。本地新服务器目录已复用用户现有.env与已安装SDK以便重启；用户密钥未读取输出，不在ZIP中。

尚未实机验证新插件/新服务器组合，未调用Claude，不能宣称端到端AI成功。重启新服务器并重载新插件后点AI再想想，根据具体错误码继续排查即可。
''';(b/'bd-collector-step1-0.9.39-验收记录.md').write_text(report)
print(json.dumps({'version':'0.9.39','jsChecks':len(js),'plugin':str(pluginzip),'server':str(b/'BD局域网升级包-0.9.39.zip'),'macRuntimePrepared':(s/'.env').exists() and (s/'node_modules').exists()},ensure_ascii=False,indent=2))

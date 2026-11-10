from pathlib import Path
import json,zipfile,hashlib,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.26';s=b/'BD监控-0.9.26'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.26：底部输入区限制（替换 0.9.24/0.9.25 的提示判定）

只有底部输入区没有可输入的输入框，并且出现以下提示，才按限制跳过：
- 每周最多可以向未联系达人发送 5 条消息：本周已达 5 条上限，跳过。
- 你已被屏蔽：已被屏蔽，跳过。

同时识别对应英文：5 messages + per week/a week/each week/weekly，以及 blocked。优先读已恢复的原文，同时兼容中文/英文显示文字。只检查消息视口下方的可见输入区，排除消息列表、标题和插件面板；仍有可输入框时不因提示跳过。连续发送多条消息和其他提示均不拦截，不自行推算消息条数，不按步骤数截断。没有匹配提示但输入框缺失时，沿用输入失败处理而非冒充上限。

“跳过已回复的达人”保持原有勾选规则，聊天记录仅用于这项回复判断。每步前重新检查底部，中途出现限制则停止该达人剩余步骤，已发部分和未发部分分别记录，继续下一位。

结果/监控六类：已发送、已回复跳过、已被屏蔽跳过、本周上限跳过、发了一半、失败。监控数字沿用 limitSkipped 字段，含义更新为本周上限。请更新本包 dashboard.html 才显示新文案。
''')
f=s/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.25','0.9.26'))
js=list(p.rglob('*.js'))+list(s.glob('*.js'))+[Path('work/dashboard0926-check.js')]
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
manifest=json.loads((p/'manifest.json').read_text());assert manifest['version']=='0.9.26'
for script in manifest['content_scripts']:
 for file in script.get('js',[]):assert (p/file).is_file()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out)
(s/'updates'/out.name).write_bytes(out.read_bytes());sha=hashlib.sha256(out.read_bytes()).hexdigest()
(s/'updates/latest.json').write_text(json.dumps({'version':'0.9.26','notes':'仅无可输入框时检测底部每周5条上限/屏蔽；连续发送提示不拦截','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n')
pack(s,b/'BD局域网升级包-0.9.26.zip')
old=b/'bd-collector-step1-0.9.25';changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and f.read_bytes()!=(old/f.relative_to(p)).read_bytes()]
(b/'bd-collector-step1-0.9.26-验收记录.md').write_text('''# 0.9.26 验收记录

基于 0.9.25 复制新建，旧版未改。

修改插件 content.js（限定底部输入区、可输入框判定、恢复原文、每步前检查及分类文案）、invite-policy.js（每周 5 条/屏蔽的中英文提示；聊天历史不再参与限制判断）、manifest.json（版本号）、使用说明.md。监控 dashboard.html 改“本周上限跳过”文案，服务器沿用 limitSkipped 字段，无须修改数据接口。更新包已包含新版插件 ZIP、latest.json 和 SHA256。

验收采用实际函数在 VM/模拟 DOM 中执行，发送桥接为 mock，没有触发真实发送：
1. 底部没有可输入框 + 每周上限 → 本周已达 5 条上限，跳过，通过。
2. 底部没有可输入框 + 屏蔽 → 已被屏蔽，跳过，通过。
3. 消息列表连续发送提示 + 正常底部 → 照常执行；旧 3 条我方消息不截断新 3 步，通过。
4. 第一步成功后底部出现每周上限 → 后两步未调用发送，记发了一半并保留逐步结果，下一位继续，通过。
5. 英文、原文与显示译文不同、跨叶元素文字、隐藏提示排除、面板/历史排除、有可用输入框不拦截，通过。
6. 已回复选项、六类统计、试运行不写发送历史、步骤菜单、店铺锁及升级机制回归通过。

全部 15 个 JS（插件、服务器、提取的看板脚本）通过 node --check，ZIP CRC 通过。
测试脚本：work/test0926-invite.cjs、test0926-bottom.cjs、test0926-background.cjs、test0926-server.cjs、test0926-update.cjs。

未在真实 TikTok 和 Chrome 网页翻译 UI 上实测，仍需确认真实底部灰块的位置、英文文案及恢复原文数据。没有实际运行 Windows BAT 或监听服务器端口；升级代码沿用旧版。本次回归为模拟接口验证。

安装：完整覆盖原加载目录，chrome://extensions 刷新扩展，再刷新所有 TikTok 页，不要删除重装。更新看板 dashboard.html 并重启监控服务（保留 monitor-data.json），或者部署本次局域网升级包。
''')
print(json.dumps({'version':manifest['version'],'changed':changes,'js_checks':len(js),'plugin_zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

from pathlib import Path
import json,zipfile,hashlib,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.25';s=b/'BD监控-0.9.25'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.25：邀请不发送规则（取代上述旧版相关规则）

发送前和每一步发送前，重新读取当前会话原文。匹配「你已被屏蔽」或对应英文提示，记「已被屏蔽，跳过」；匹配「你已经连续向商家发送多条消息」或对应英文提示，记「已达上限，跳过」，不再看提示后是否回复。仍保留“跳过已回复的达人”勾选项。

不再根据我方消息条数、每周提示文字、步骤数量推算是否可发送；移除旧的最多 5 步和跟进机会提示，按配置逐步执行。上次未确认记录不再作为本次自动跳过条件；单次发送仍不自动重发。原有批次/每日人数设置、停止按钮、不可用输入框及发送失败处理不变。

中途命中提示，停止当前达人剩余步骤并继续下一位；已有成功步骤则显示「发了一半」，注明已发送/未发送步骤和原因，保存逐步结果。正式发送成功历史仍保留 90 天，试运行不写历史。

面板和监控分别显示：已发送、已回复跳过、已被屏蔽跳过、已达上限跳过、发了一半、失败。要在监控看板看到新增分类，请同步升级本包的服务器和 dashboard.html，保留原 monitor-data.json。
''')
# Make partial diagnostics use the same label on monitoring details.
f=p/'content.js';t=f.read_text().replace("? '部分成功：' : ''","? '发了一半：' : ''");f.write_text(t)
# Server instructions refer to actual bundled version.
f=s/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.24','0.9.25'))
js=list(p.rglob('*.js'))+list(s.glob('*.js'))+[Path('work/dashboard0925-check.js')]
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out)
(s/'updates'/out.name).write_bytes(out.read_bytes());sha=hashlib.sha256(out.read_bytes()).hexdigest()
(s/'updates/latest.json').write_text(json.dumps({'version':'0.9.25','notes':'邀请仅按屏蔽/连续发送提示及已回复规则跳过；中途提示停止剩余步骤，六类统计','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n')
pack(s,b/'BD局域网升级包-0.9.25.zip')
old=b/'bd-collector-step1-0.9.24';changed=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and f.read_bytes()!=(old/f.relative_to(p)).read_bytes()]
report='''# 0.9.25 验收记录

基于 0.9.24 复制新建，旧插件和旧监控包均未修改。

## 修改

插件：invite-policy.js（两种中文/英文提示、无回复时序条件、六类统计）；content.js（原文检查、每步前检查、中途部分结果、移除 5 步上限/推算跟进机会/旧未确认记录跳过）；manifest.json（0.9.25）；使用说明.md。
监控：bd-monitor-server.js（blockedSkipped、partialCount 字段）；dashboard.html（六类分别显示）。其他服务器逻辑、BAT 保持不变，升级包 updates 已放 0.9.25 插件 ZIP 和校验值。

## 验收

work/test0925-invite.cjs 运行实际邀请控制代码，页面 DOM 和发送桥接使用模拟：
1. 屏蔽原文 → 已被屏蔽跳过，通过。
2. 连续发送提示，即使之后有达人回复 → 已达上限跳过，通过。
3. 之前连发 3 条、无提示 → 新 3 步全部执行，通过。
4. 第一步成功后插入提示 → 第二、三步未调用发送、结果为发了一半，包含逐步结果和原因；下一达人继续，通过。
5. 英文连续发送提示、原文与译文不同的 DOM 提示、保留已回复勾选规则、试运行不写成功历史，通过。
6. 六类统计与监控接收新字段、步骤菜单、店铺锁心跳/隔离、更新检查回归通过。

未使用真实发送，未在真实 TikTok 或真实 Chrome 翻译界面完成实机验收。英文按对应语义模式匹配；真实后台若使用其他英文原句，应提供原文再补充精确匹配。

所有插件、服务器和看板提取脚本共 15 个 JS 通过 node --check。ZIP CRC 和 latest.json SHA256 校验通过。上一版局域网端口/Windows BAT 的实机限制仍在，本次未修改或重新执行 BAT。

## 更新

完整覆盖原加载目录，chrome://extensions 点刷新，刷新所有 TikTok 页；不要卸载重装。监控服务器覆盖两个改动文件并重启，保留 monitor-data.json；推荐部署本次升级包中的 updates。建议先以试运行验证真实聊天提示，再正式发送。
'''
(b/'bd-collector-step1-0.9.25-验收记录.md').write_text(report)
print(json.dumps({'version':'0.9.25','changed':changed,'js_checks':len(js),'plugin_zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

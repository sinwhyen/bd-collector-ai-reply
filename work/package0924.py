from pathlib import Path
import json, zipfile, hashlib, subprocess, tempfile, shutil
base=Path('outputs'); plugin=base/'bd-collector-step1-0.9.24'; server=base/'BD监控-0.9.24'
readme='''# 局域网一键升级使用说明

## 首次部署

服务器需要 Node.js。将本包的 bd-monitor-server.js、dashboard.html、update-utils.js、启动监控.bat 和 updates 文件夹放在监控服务器目录；保留原 monitor-data.json。启动监控，确认 Windows 防火墙允许局域网访问 8787 端口。

第一次使用升级功能，需要先手动覆盖到 0.9.24，刷新扩展和 TikTok 页面；旧版没有升级黄条。

新电脑：把插件内容放进 D:\\BD插件\\bd-collector\\（这一层直接有 manifest.json），在 chrome://extensions 开启开发者模式并加载该目录，只做一次。把 更新BD插件.bat 放到桌面。用文本编辑器修改 BAT 开头的 BD_SERVER 为监控服务器地址，BD_TARGET 为插件目录，保存为 UTF-8。默认示例服务器是 http://192.168.1.20:8787。

已有电脑：BD_TARGET 必须指向 Chrome 当前已加载的原插件目录，直接覆盖，不能删除插件重装。更换已解压插件路径可能改变扩展 ID 和数据归属；如确需搬目录，先导出本机数据备份。BAT 不操作浏览器用户数据。

## 发布新版

把新版插件 ZIP 放进服务器 updates/，再更新 latest.json，例如：

```json
{"version":"0.9.24","notes":"已回复跳过、步骤菜单、局域网升级","zip":"bd-collector-step1-0.9.24.zip"}
```

version 必须与 ZIP 中 manifest.json 一致。先完整复制 ZIP，再替换 latest.json，避免下载到半个文件。可提供 sha256（本包已提供），BAT 会校验。ZIP 允许有一层顶级目录，BAT 自动找到 manifest.json 所在目录并覆盖到目标，不会额外嵌套目录。不要只修改版本号伪造升级。

## 同事更新

双击桌面 BAT → 等待“更新完成” → 浏览器黄条点“重新加载插件”。当前页会刷新，其他 TikTok 页面请手动刷新。若未显示黄条，可在 chrome://extensions 点刷新，再刷新后台。不要删除插件重装。

插件启动和每 30 分钟检查版本。所有店铺批量任务结束后才显示更新提醒；运行期间禁止通过此按钮重新加载。监控看板按电脑展示版本，低于服务器最新版本标黄。

BAT 会在目标目录旁备份原插件文件；失败时尝试恢复。备份可在确认新版正常后手动删除。BAT 需 Windows PowerShell 5（含 Expand-Archive）；服务器必须可从同事电脑访问。

## 本次验收边界

HTTP 请求处理、下载字节、版本比较、看板标黄、升级提醒延后及重载互斥已通过模拟验收。本环境监听 127.0.0.1 被 EPERM 拒绝，未完成实际端口联通；没有 Windows PowerShell，未实际双击 BAT。请先在一台 Windows 测试机验证覆盖更新及本机数据保留，再发给全员。
'''
(base/'一键升级使用说明.md').write_text(readme)
(server/'一键升级使用说明.md').write_text(readme)
with (plugin/'使用说明.md').open('a') as f:f.write('''

# 0.9.24：邀请回复检查、步骤界面与局域网升级

批量邀请默认勾选「跳过已回复的达人」。发送第一步前读取当前会话原文（兼容网页翻译），优先对照本店上次批量成功发送的时间和步骤内容，没有记录则对照我方最后一条消息。之后达人已回复则跳过；屏蔽或连续发送提示之后无人回复则记已达上限。取消勾选只取消“已回复”判断，不取消上限保护。

正式发送已确认的步骤会保存店铺、达人、时间、步骤，保留 90 天；试运行不写成功发送历史。已确认发送的旧活动允许按本次规则再运行；未确认或部分完成的旧记录仍保留防重复保护。结果区显示分类统计，可复制已回复名单，监控同步分类数字。

发送步骤每行一个，右侧「⋯」菜单可上移、下移和删除；旧步骤配置继续读取。「+ 添加内容」新增步骤。商品 ID 自适应等宽字号，海报名悬停看全名。

插件增加 alarms 权限用于每 30 分钟检查升级及定期清理历史，无 notifications 权限。面板标题显示版本；有更新且无批量任务时显示黄条。首次部署、Windows 更新 BAT 和服务器发布方法见交付包的一键升级使用说明。更新时完整覆盖原已加载目录，不要卸载重装。
''')
js=list(plugin.rglob('*.js'))+list(server.glob('*.js'))+[Path('work/dashboard0924-check.js')]
for p in js:subprocess.run(['node','--check',str(p)],check=True,capture_output=True)
manifest=json.loads((plugin/'manifest.json').read_text());assert manifest['version']=='0.9.24'
for cs in manifest['content_scripts']:
 for s in cs.get('js',[]):assert (plugin/s).is_file(),s
bat=(base/'更新BD插件.bat').read_bytes(); text=bat.decode('utf-8');assert b'\r\n' in bat and b'\\r\\n' not in bat;assert text.index('chcp 65001')<text.index('BD_TARGET');assert len(text.split('\r\n::BD_POWERSHELL\r\n'))==2
# Old release is read-only; list differences for the report.
old=base/'bd-collector-step1-0.9.23'
changes=[p.relative_to(plugin).as_posix() for p in plugin.rglob('*') if p.is_file() and (not (old/p.relative_to(plugin)).exists() or p.read_bytes()!=(old/p.relative_to(plugin)).read_bytes())]
def pack(folder,dest):
 with zipfile.ZipFile(dest,'w',zipfile.ZIP_DEFLATED) as z:
  for p in sorted(folder.rglob('*')):
   if p.is_file():z.write(p,p.relative_to(folder.parent))
 with zipfile.ZipFile(dest) as z:assert z.testzip() is None
archive=base/(plugin.name+'.zip');pack(plugin,archive)
shutil.copy2(archive,server/'updates'/archive.name)
sha=hashlib.sha256(archive.read_bytes()).hexdigest()
(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.24','notes':'邀请发送前检查已回复、步骤单行菜单、局域网升级与版本看板','zip':archive.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n')
# Exercise archive root detection and flattened copying with Chinese/spaced paths (not a Windows BAT execution).
with tempfile.TemporaryDirectory() as td:
 stage=Path(td)/'中文 暂存';target=Path(td)/'BD插件/bd-collector';target.mkdir(parents=True)
 with zipfile.ZipFile(archive) as z:z.extractall(stage)
 found=list(stage.rglob('manifest.json'));assert len(found)==1
 shutil.copytree(found[0].parent,target,dirs_exist_ok=True)
 assert json.loads((target/'manifest.json').read_text())['version']=='0.9.24'
 for p in plugin.rglob('*'):
  if p.is_file():assert p.read_bytes()==(target/p.relative_to(plugin)).read_bytes()
report=f'''# 0.9.24 验收记录

旧版 0.9.23 未改；插件版本 0.9.24。

## 一、邀请回复检查

文件：content.js、background.js、新增 invite-policy.js、manifest.json。
实际源码在 VM/模拟 DOM 中验收：A/B/C 首轮成功；A 增加达人回复（原文和翻译并存）后第二轮 A 跳过、B/C 继续；取消勾选 A 继续；试运行成功历史写入为零；提示后回复顺序、分类统计、复制名单、按店铺隔离、90 天到期过滤和清理均通过。发送桥接为 mock，没有触发真实消息。

## 二、步骤样式

文件：content.js。
模拟 DOM 验收三列行、19 位 ID 自适应字号、海报标题、上移/下移、边界禁用、删除、外部点击关闭及旧配置读取通过。未完成真实浏览器截图及窄屏实测。

## 三、升级

插件文件：content.js、background.js、新增 update-background.js、update-utils.js、manifest.json、使用说明.md。
服务器文件：bd-monitor-server.js、dashboard.html、新增 update-utils.js、updates/latest.json、updates/{archive.name}。
交付：更新BD插件.bat、一键升级使用说明.md。
HTTP handler 直接测试版本接口、下载字节一致、电脑登记、分类数字、看板标黄、版本数值比较、路径校验通过。后台模拟测试启动/30 分钟检查、缓存、稳定电脑 ID、任务运行拒绝重载、任务结束恢复黄条通过。ZIP CRC、SHA256、manifest 脚本存在性、UTF-8/CRLF BAT、中文路径 ZIP 解包并平铺覆盖内容一致通过。此项平铺测试由 Python 执行，不代表 PowerShell 已执行。
本机监听端口被 EPERM 拒绝，Windows BAT 和真实局域网联通未实测。真实后台仍需确认原文 DOM、发后顺序、不同消息类型回显、窄屏布局、插件权限升级和 Windows 文件覆盖/重载/数据保留。

## 回归与语法

全部 {len(js)} 个 JS 检查通过（含插件、服务器及提取的看板脚本）。店铺并行互斥、心跳过期、原子每日限额与记录回归通过。main-world.js、reply-lib.js、popup.js 与旧版逐字节相同；本次没有改发送桥接、推荐引擎或弹窗。
插件差异文件：{', '.join(changes)}。

测试脚本：work/test0924-invite.cjs、test0924-background.cjs、test0924-server.cjs、test0924-update.cjs。未声称真实 TikTok/Windows 完整验收通过。
'''
(base/'bd-collector-step1-0.9.24-验收记录.md').write_text(report)
pack(server,base/'BD局域网升级包-0.9.24.zip')
print(json.dumps({'version':manifest['version'],'js_checked':len(js),'changed':changes,'sha256':sha,'zip':str(archive),'server_zip':str(base/'BD局域网升级包-0.9.24.zip')},ensure_ascii=False,indent=2))

from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.37';old=b/'bd-collector-step1-0.9.36'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.37：推荐回复可见性与显示面板入口

推荐模块独立于批量控件，保持页面正文第一项，内容容器误入其他节点时自动归位；备用批量开关不隐藏它。升级首次清理旧折叠/最小化偏好，推荐默认展开、当前对话采集默认收起；×彻底隐藏仍尊重用户选择，不擅自弹出。

没有手动选择消息区域、或旧选区失效时，推荐扫描自动读取当前chatRoom的消息视口，不再在进入推荐前直接退出。仍保留原文读取、资料卡一致性及任务运行时暂停推荐的保护。没有聊天时显示明确提示，推荐模块仍可见。

弹窗设置页和侧边栏显示“页面面板已隐藏”提示及“显示面板”按钮。点击后取消彻底隐藏/最小化并展开推荐；也可从侧边栏顶部“设置 / 备用上传 / 导出”进入原弹窗页面。推荐填入仍只调用BD_FILL_REPLY，绝不发送；本地语/英文和按店铺保存选择不变。

Console [BD推荐] 在状态变化时输出模块渲染、店铺、最后达人原文、推荐条数、原因和隐藏标记，不每秒重复刷相同行。日志在本机Console，不新增监控上传内容。

更新需覆盖原目录、刷新扩展和所有后台页，不卸载重装。首次请验证默认顺序“推荐回复 → 当前对话采集 → 运行状态”，再打开聊天核对推荐和填入。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for name in ['main-world.js','background.js','image-codec.js','invite-watchdog.js','reply-lib.js','task-scope.js','invite-policy.js','batch-messages.js','collect-panel.js']:assert (p/name).read_bytes()==(old/name).read_bytes(),name
new=(p/'content.js').read_text();prior=(old/'content.js').read_text()
for start,end in [('  async function useReply(', '  // 打开页面时：接着追踪'),('  function updateReply(', '  // Language affects'),('  function replyLanguageKey(', '  let replyDiagnostic=')]:
 if start=='  function replyLanguageKey(':continue
 assert new[new.index(start):new.index(end,new.index(start))]==prior[prior.index(start):prior.index(end,prior.index(start))],start
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.37'
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.37';shutil.copytree(b/'BD监控-0.9.36',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.37','notes':'推荐区顶层独立显示、自动消息区回退、隐藏提示与显示按钮、推荐诊断','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.36','0.9.37'));pack(server,b/'BD局域网升级包-0.9.37.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.37-验收记录.md').write_text('''# 0.9.37 推荐回复恢复验收

基于0.9.36，旧版未修改。

## 核查与修改
源码中的备用开关本来只控制inviteBox/legacyCollectBatch，并没有直接隐藏replyModule，不能把这个猜测当作已证实根因。确认发现：推荐scan仍依赖手动选区，未配置/失效即提前return；旧折叠样式基于旧chatBox层级，且继承折叠/隐藏偏好可能导致用户看不到新布局内容。
content.js新增ensureReplyModule：独立顶层、排在最前、恢复隐藏/误嵌套；移除旧层级隐藏选择器；首次升级恢复默认展开/当前对话收起，保留×隐藏；自动消息视口回退，没聊天时显示原因；新增[BD推荐]日志。推荐引擎、updateReply匹配和useReply填入主体与旧版相同。
popup.html/js：隐藏提示与显示按钮，解除hidden/collapsed、展开推荐，storage变化更新提示。sidepanel.html/js也提供同入口，因为插件图标现在打开侧边栏。
manifest版本0.9.37，使用说明更新。

## 模拟验收
work/test0937-reply.cjs运行实际推荐引擎和renderReply/useReply，DOM/填入桥mock：推荐区从隐藏旧容器归位顶层、展开、恢复display；菲律宾问题产生推荐卡；达人新增COD消息触发新推荐及诊断；本地语/英文均只调用BD_FILL_REPLY，未调用发送；按店铺语言显示通过。
work/test0937-show.cjs运行实际popup load和按钮：隐藏时提示；点击清hidden/collapsed、展开推荐、不改备用开关；storage变化提示更新通过。
邀请、采集、侧边栏、搜索、看门狗回归通过。MAIN、推荐引擎、后台、图片、锁模块和采集侧边栏脚本与0.9.36字节一致。
全部插件JS通过node --check，manifest引用及ZIP CRC通过。

## 实机边界
未在真实Chrome页面截图核验三部分布局，也未真实读取/填入TikTok输入框。建议安装后打开一段聊天，确认[BD推荐]模块true、店铺/最后消息/条数正确，切换语言填入后自己检查且不发送。若没有推荐，看原因字段（任务运行、店铺无库、原文未读到、资料卡不一致等保护仍保留）。
首次升级默认展开推荐，×隐藏不会被擅自取消；请通过弹窗或侧边栏“显示面板”恢复。覆盖原目录后刷新扩展和所有后台页，不卸载重装。
'''+f'\nJS检查数量：{len(js)}；差异文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

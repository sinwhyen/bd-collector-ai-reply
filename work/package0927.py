from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.27';server=b/'BD监控-0.9.27'
shutil.copytree(b/'BD监控-0.9.26',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir()
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.27：React 事件及海报弹窗修复

搜索、输入框赋值、详情链接、文件上传和商品搜索等直接 React 回调统一使用完整事件对象：persist、preventDefault、stopPropagation、状态查询方法，以及真实 MouseEvent/KeyboardEvent。同步异常记日志并尝试备用方式，异步拒绝也记日志。

海报粘贴后查找发送图片弹窗，仅在该弹窗中找「确认 / Confirm / ยืนยัน」，兼容原文和翻译文本。按完整鼠标事件序列、click()、React 回调依次尝试，每次最多等 1.5 秒，必须弹窗关闭且聊天出现新图片才确认成功；弹窗关闭但图片未确认时不会再次点击发送。

试运行弹窗出现后点击取消，绝不点确认。失败时尝试取消并清理预览，再处理下一位；若取消和 Escape 都无法关闭弹窗，停止批次并提示人工关闭，防止后续操作被挡住。所有海报关键日志前缀为 [BD海报]。推荐回复、底部上限规则等保持不变。
''')
f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.26','0.9.27'))
js=list(p.rglob('*.js'))+list(server.glob('*.js'))+[Path('work/dashboard0926-check.js')]
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.27','notes':'修复 React persist 假事件与海报确认弹窗，试运行取消及失败清理','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n')
pack(server,b/'BD局域网升级包-0.9.27.zip')
old=b/'bd-collector-step1-0.9.26';changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and f.read_bytes()!=(old/f.relative_to(p)).read_bytes()]
(b/'bd-collector-step1-0.9.27-验收记录.md').write_text('''# 0.9.27 海报修复验收

基于 0.9.26 复制新建，旧版本未修改。

## 改动文件

- main-world.js：统一 makeReactEvent/callReact，所有直接 React 回调使用完整事件；onClick 失败尝试其他 React 处理函数，原生赋值已触发的 input/change 不因回调异常中断。商品 Enter 使用真实 KeyboardEvent。捕获详情网址失败回退普通点击，finally 恢复 window.open。
- main-world.js：图片弹窗定位、精确按钮文字、确认三种顺序及双重成功判定、试运行取消、失败取消清理、[BD海报] 日志；不再以预览消失就视为发送成功，不再回车发海报。
- content.js：收到“弹窗无法关闭”时停止后续任务，提示人工关闭；正常取消后继续下一位，避免在遮挡页面操作。
- manifest.json：版本号 0.9.27；使用说明.md：追加说明。

局域网包的服务器代码和看板与 0.9.26 相同，只更新 updates ZIP、latest.json 与随包版本说明。

## 已完成验收（模拟，非真实发送）

work/test0927-poster.cjs 执行实际海报函数、按钮识别和事件封装，DOM/浏览器事件构造器使用 mock：2 个试运行只取消、2 个正式分支确认后新增图片；鼠标/click/React 依次尝试且成功即停；回调调用 persist() 不报错；同步异常继续备用方式；确认失败后取消清理；原文、英文、泰文按钮名通过。
work/test0927-invite.cjs 执行实际步骤控制，页面桥接为 mock：2 个试运行、2 个正式分支按文字1 → 海报 → 商品顺序执行；底部限制、已回复和菜单回归通过。
work/test0927-product.cjs 执行实际商品流程，模拟 React/键盘/放大镜搜索、重渲染、诊断和失败清理均通过；全程商品发送点击为零。
所有插件、服务器及提取的看板脚本共 15 个 JS 通过 node --check；ZIP CRC 通过。

## 实机待验收

未在真实 TikTok 发送消息。请安装后先用 2 个达人试运行，确认图片弹窗出现即取消，再对授权测试账号做正式三步验证。需要确认真实弹窗结构和按钮文案、图片消息回显时机；若所有取消方式失效，插件停止并要求人工关闭。Windows BAT/局域网端口本次未实测。

## 更新

覆盖 Chrome 原加载的插件目录，chrome://extensions 刷新扩展，再刷新 TikTok 页面；不要卸载重装。局域网发布可直接使用新升级包的 updates 文件夹，服务器和看板无逻辑改动。
''')
print(json.dumps({'version':'0.9.27','changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

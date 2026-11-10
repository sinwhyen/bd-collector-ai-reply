from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.28';server=b/'BD监控-0.9.28'
shutil.copytree(b/'BD监控-0.9.27',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir()
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.28：每位达人结束复位与左侧搜索

批量邀请每位达人成功、失败或跳过后，finally 都执行 MAIN world 复位：图片弹窗取消、其他浮层 Esc、当前焦点 blur、清空当前商品分页的搜索框、切回个人主页、清空左侧会话搜索。按会话卡片数量和第一张卡片名字判断连续 1 秒稳定，最多 5 秒；超时写警告，不把已发送消息改成未发送。关键阶段和结束状态打印 [BD复位]。

左侧搜索框仅在会话列表容器内查找，排除聊天区及右侧 workbench，日志输出 placeholder、区域、填入值。输入派发 input/change 并调用统一 React change 事件。

点击前重新查询匹配卡片，拒绝旧的断开元素；顶栏以原文忽略大小写及空白核对，失败重新清空搜索、填名、等待、点击，最多三轮。结果中有相似名字时继续查找精确匹配；没有匹配才报告所有搜索到的名字。空结果日志包括输入框、搜索值、耗时和列表名字。

若复位后仍有可见弹窗，停止批次并提示人工关闭，避免在遮挡状态继续；普通单人失败会复位后继续下一位。保持 0.9.26 底部上限/屏蔽和已回复规则，不改变发送模板、商品搜索和推荐引擎。
''')
f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.27','0.9.28'))
js=list(p.rglob('*.js'))+list(server.glob('*.js'))+[Path('work/dashboard0926-check.js')]
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.28'
for cs in m['content_scripts']:
 for f in cs.get('js',[]):assert (p/f).exists()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.28','notes':'每位达人结束复位；限定左侧会话搜索；重新查询卡片与重新搜索重试，完善诊断','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n')
pack(server,b/'BD局域网升级包-0.9.28.zip')
old=b/'bd-collector-step1-0.9.27';changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and f.read_bytes()!=(old/f.relative_to(p)).read_bytes()]
(b/'bd-collector-step1-0.9.28-验收记录.md').write_text('''# 0.9.28 复位与搜索验收

基于 0.9.27 复制新建，旧版插件及监控包未修改。

## 改动文件

main-world.js：左侧容器内查找搜索框；输入框诊断；点击前新查询卡片、断开元素校验；原文顶栏忽略大小写/空白比对；最多 3 次重新搜索并点击；所有结果卡片精确匹配优先，失败列出名字；新增 BD_INVITE_RESET，逐阶段关闭弹窗、blur、商品清空/个人主页、左侧清空和 1 秒稳定等待（最多 5 秒）。
content.js：每位邀请达人处理的 finally 调用复位，无论成功、失败、跳过或中途停止；新增桥接响应类型；允许停止收尾阶段执行复位；邀请模块名字核对忽略大小写和空白。复位后仍有弹窗时停止批次提示人工关闭。
manifest.json：版本号 0.9.28；使用说明.md：追加说明。
局域网包服务器、看板及 BAT 沿用 0.9.27，仅更新分发 ZIP、latest.json 和随包版本文档。

## 模拟验收结果

work/test0928-invite.cjs：执行实际邀请控制代码，页面桥接 mock。连续 8 个正式流程分支（非真实发送），第 4 个模拟搜索失败，其余 7 个按文字1 → 海报 → 商品执行成功；第 5–8 个继续；8 个均调用复位。另通过试运行、已回复/底部限制、步骤菜单回归。
work/test0928-contact.cjs：执行实际搜索及复位函数，模拟 DOM/时钟。右侧同 placeholder 不会被选中；列表每次查询都替换卡片，点击使用仍连接的新卡片；首轮顶栏不切换后重新搜索成功；原文顶栏大小写/空白匹配；palmgodz.plussize 排前、palmgodz 排后仍点后者；无精确名字报告搜索名字；空结果记录输入框/填入值/8 秒耗时/名字列表；取消、Esc、blur、商品清空、个人主页、左侧清空和连续 1 秒稳定均通过。
work/test0928-poster.cjs：2 个试运行取消、2 个正式发送模拟分支，图片确认 fallback/异常清理/英文泰文原文按钮均通过，无真实发送。
work/test0928-product.cjs：商品搜索 React/键盘/放大镜、重渲染及失败清理回归通过，发送按钮点击为零。
全部 15 个 JS（插件、服务器及看板提取脚本）通过 node --check，manifest 引用存在，ZIP CRC 通过。

## 实机未完成

没有在真实后台正式群发 8 人，未触发真实消息；模拟通过不能代替真实页面验收。请先试运行核对 [BD复位] 各阶段、输入框 placeholder/区域，再对授权名单正式验证连续 8 人。真实页面左侧列表容器和个人主页分页结构、返回延迟仍需确认。Windows BAT、局域网端口本次未执行，升级代码未改。

## 更新

完整覆盖 Chrome 原加载目录，chrome://extensions 刷新扩展，再刷新所有 TikTok 页面。不要删除插件重装。局域网发布用本次包的 updates；监控服务器代码和看板没有变化。
''')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

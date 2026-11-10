from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.31';old=b/'bd-collector-step1-0.9.30'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.31：图片按 key 读取、步骤超时与强制停止

图片数据链路：侧边栏原生上传后保存 chrome.storage.local.bdInviteImages（对象，imageKey → {key,dataUrl,name,type,size}），同时更新 bdInvitePosters 供页面和备用弹窗展示。旧图片在生成预览时按引用迁移进 bdInviteImages；发送步骤保留 imageKey，执行时只按该 key 读取 bdInviteImages，不在旧海报数组里找索引。缺失时记录“图片消息 N：读不到图片（key=…）”，跳过这一步，继续其余步骤。已有预览引用的图片不会因旧库重排而改变。

文字、图片、商品的实际步骤总超时分别30、45、60秒，包含执行及确认。超时取消主环境等待、复位并结束当前达人剩余步骤，继续下一达人；不会自动重发不确定的消息。步骤计时从实际执行开始，不含搜索和达人之间的等待。日志用 [BD图片] 记录 key、大小、MAIN入口、粘贴、弹窗、确认方式/结果、新图片判定。

页面和侧边栏增加强制停止：取消待处理请求、停止任务、释放本店锁并尝试复位。无法撤回已经提交给平台的消息；浏览器主线程本身冻结时，任何扩展按钮都无法立即运行。正常异步等待卡住不再需要关页。

侧边栏预览固定160px、内部滚动，默认只显示人数、每人条数和顺序，可展开全部。消息采用类型/内容/操作三列，窄屏把文字辅助链接放到文本框下，菜单浮层不挤占列宽。新增消息在标题行最右。此版本未加入定时功能。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for f in ['reply-lib.js','task-scope.js','invite-policy.js','popup.js','popup.html','background.js']:assert (p/f).read_bytes()==(old/f).read_bytes(),f
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.31'
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.31';shutil.copytree(b/'BD监控-0.9.30',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.31','notes':'图片按imageKey读取、步骤总超时及强制停止，侧边栏三列与折叠预览','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.30','0.9.31'));pack(server,b/'BD局域网升级包-0.9.31.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.31-验收记录.md').write_text('''# 0.9.31 修复验收

## 核查结论
0.9.30 侧边栏和页面都读写 bdInvitePosters，格式为图片对象数组，不能认定两边 key 不一致是已经证实的真实根因。但是 Model.resolve 只传 posterData、未保留 imageKey，发送不重新按 key 读；图片可能等45秒再确认15秒，商品120秒再确认10秒；超时不取消 MAIN，busy 状态会阻挡复位。这些是本地源码确认的缺陷。没有真实后台调试证据证明唯一根因。

## 修改文件
batch-messages.js：发送步骤保留 imageKey。
content.js：预览时迁移旧图片到 bdInviteImages 对象；执行时按 imageKey 读图；缺失报具体key并跳过图片步骤；30/45/60秒步骤总超时；待处理MAIN请求取消及剩余时限限制；步骤取消token和任务epoch检查；强制停止、释放锁、复位；图片日志。
main-world.js：MAIN操作的AbortController、可取消等待和延时、dataURL读取可取消、关键发送前取消检查；图片阶段日志。
sidepanel.html/js：直接上传写bdInviteImages并兼容旧展示库；强制停止；160px摘要预览/展开；三列布局、辅助红字、窄屏换位及菜单。
manifest.json版本0.9.31，使用说明.md追加用法。旧版本未动。推荐引擎、任务锁模块、邀请策略、备用popup及监控background与0.9.30字节一致。

## 模拟验收
work/test0931-invite.cjs：实际邀请代码和接口，DOM/发送桥mock。2人试运行和2人正式分支完成消息序列；图片按独立key读；缺失图片的2人跳过图片并继续商品；永不返回的图片Promise在加速的步骤总超时后复位、继续下一人；forceStop接口及原消息/跳过规则回归通过。
work/test0931-cancel.cjs：实际 MAIN waitFor 在abort后拒绝并清定时器/observer；content待处理请求即时拒绝并发送匹配requestId取消；商品内层请求受步骤剩余时间限制，通过。
work/test0931-poster.cjs：2试运行只取消、2正式确认模拟，新图片及弹窗关闭双确认、失败清理、弹窗不出现失败、不同语言按钮通过。
work/test0931-product.cjs：商品搜索和非致命清理回归通过，无商品发送点击。
work/test0931-sidepanel.cjs：原生文件处理mock、同key图片对象/缩略图、摘要/展开、强制停止消息、进度更新/断线禁用通过。
全部插件JS通过node --check；manifest引用存在、ZIP CRC通过。

## 实机未验收/限制
未在真实TikTok给达人发送，未实际加载Chrome界面截图验证三列视觉，未实际弹出文件选择框。请安装后先试运行2个授权测试达人，再确认正式2人，重点提供 [BD图片] 从入口到新消息的整段日志。没有把mock成功当作真实图片发出。
强制停止不能撤回已经点击并提交给平台的消息；同步阻塞整个浏览器线程无法由异步按钮解冻。正常异步操作会被取消，锁释放、复位有日志；复位若平台拒绝关闭弹窗仍需人工处理。超时不会自动重试发送，以免重复。

## 更新
完整覆盖原目录，刷新扩展和全部TikTok页。不要卸载重装。局域网包只更新分发ZIP/latest.json，监控服务无需改代码。
'''+f'\nJS检查数：{len(js)}；差异文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

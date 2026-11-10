from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.33';old=b/'bd-collector-step1-0.9.32'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.33：后台看门狗与故障续跑

后台 invite-watchdog.js 按执行标签页持久化当前达人、消息编号、类型、阶段、时间和任务快照。每个阶段通过 runtime 发心跳；60秒没有阶段心跳则要求结束当前步骤。内容脚本记失败、复位并继续下一人；再20秒没有完成复位/结果持久化的响应，则后台刷新执行页，记录“页面卡死，已自动刷新”，从当前达人之后继续，不重发当前人。正常达人间隔不计作卡死。

看门狗使用后台定时器及 chrome.alarms 后备；时间是目标期限，浏览器调度、系统休眠或Chrome整体冻结可能延迟，不能承诺严格实时60/20秒。原步骤30/45/60秒超时仍保留，正常缺弹窗会更早失败。后台日志在chrome://extensions的Service Worker查看。

新增的是邀请恢复快照，不依赖原本没有的邀请自动恢复能力：保留已确认的本次计划、结果和剩余名单。恢复前核对聊天页及店铺，仍获取原任务锁。仅恢复已经人工确认的同一批剩余计划，不新增发送授权；手动取消会撤销续跑。恢复待领取最多5分钟，浏览器重启不自动补发。店铺不一致、聊天页未就绪或锁冲突时不自动发送。

大图不通过 runtime/postMessage 发送：侧边栏只传imageKey，执行页直接读chrome.storage.local并准备缓存File，通过共享DOM文件节点交给MAIN；跨环境命令只有key。每步结束移除文件节点。压缩/转换在执行页异步完成，心跳和 [BD图片] 日志显示每个阶段。

侧边栏显示达人、消息编号、阶段和等待秒数。后台自动刷新后，任务可自行恢复；侧边栏保留原断线策略，需刷新侧边栏重新控制，但阶段看门狗显示仍会更新。

文字版本的“－”位于操作列，布局测量对齐文本框；底部为灰底大按钮“+ 添加模板”，三个辅助链接每版仅一行。真实浏览器布局和主线程冻结仍需实机验收。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.33'
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
for name in ['reply-lib.js','task-scope.js','invite-policy.js','popup.js','popup.html']:assert (p/name).read_bytes()==(old/name).read_bytes()
content=(p/'content.js').read_text();assert "{imageKey:step.imageKey,dry:!real}" in content;assert "dataUrl: image.dataUrl" not in content
assert (p/'invite-watchdog.js').exists()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.33';shutil.copytree(b/'BD监控-0.9.32',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.33','notes':'后台阶段看门狗，60秒结束/20秒无响应刷新恢复下一人；图片仅传key','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.32','0.9.33'));pack(server,b/'BD局域网升级包-0.9.33.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.33-验收记录.md').write_text('''# 0.9.33 后台看门狗验收

基于0.9.32复制，旧版未动。

## 修复内容
background.js引入新增invite-watchdog.js。心跳状态按tab持久化，后台定时器和alarms双通道；60秒阶段无进展发结束步骤，完成复位并保存结果后才视为响应；20秒仍无响应则reload并保存剩余计划和失败结果。正常间隔暂停看门狗。取消撤销恢复，页面手动刷新与后台故障刷新区别处理；浏览器重启不自动补发；恢复最多保留5分钟。
content.js新增阶段心跳、强制结束当前步骤、恢复快照领取/店铺校验和继续下一人，重新获取原店铺锁。MAIN阶段由小型postMessage通知content再发后台；不传图片数据。自动续跑沿用原批次人工确认，不重跑已完成和卡住的人。
图片从imageKey读本地库，在执行页转成File，置于共享DOM隐藏文件节点，MAIN按key读FileList。消息中不再含dataURL。每步清理文件节点。真实跨world FileList读取需实际Chrome确认。
sidepanel.html/js新增当前阶段和按Date.now更新等待秒数；删除版本按钮在操作列按文本框位置对齐，添加模板灰底大按钮在所有版本底部，三个链接单行。
image-codec.js加入阶段回调；manifest隔离世界也加载该模块；说明更新。

## 已通过的模拟/单元验收
work/test0933-watchdog.cjs：虚拟60秒触发阶段失败；renderer消息永不返回再20秒reload；保留之前成功+当前失败，只留下一位；仅释放本tab旧锁，其他店铺/标签页锁保留；恢复店铺校验；响应后不reload；正常间隔/取消不误触。
work/test0933-invite.cjs：实际content邀请和遥控函数（DOM和发送桥mock），2人试运行及2人正式分支成功、缺图跳过、超时复位后续人；恢复快照只跑下一人，之前成功/卡死失败保留；断言图片命令只有imageKey，没有dataURL。
work/test0933-sidepanel.cjs：上传/缩略图/进度/断线及新工具位置的DOM模型测试。
work/test0933-poster/product/cancel/codec/observer.cjs：图片确认取消、商品搜索、取消、缓存压缩和观察器回归通过。
全部插件JS通过node --check；manifest引用存在、ZIP CRC通过。

## 未完成的真实浏览器验收
本次没有在真实Chrome冻结renderer后完成自动reload及FileList跨world发送验收，也没有真实TikTok发2人。先前Playwright启动Chrome在会话建立前SIGABRT失败，不能把VM模拟当成真实页面测试。不能承诺严重卡死已经彻底消失；此版增加独立于renderer的故障回收。
60+20秒是运行目标，Chrome alarms/Service Worker和系统调度可能延迟；电脑睡眠、Chrome整体卡死时不能保证按时触发。原图片步骤45秒/无弹窗10秒本地超时仍在，健康页面通常更早失败。后台无响应恢复不会重复发送卡住的达人；其已提交消息无法撤回。
后台刷新后，任务会尝试自动继续；侧边栏按原策略显示断开，需刷新侧边栏重新绑定控制，watch存储更新仍显示阶段。店铺不一致、页面未登录/未就绪或有任务锁冲突时停止而不是换店发送。

## 安装和检查
覆盖原目录，刷新扩展和所有后台页，不卸载重装。请先用授权名单试运行，观察侧边栏阶段和Service Worker日志，确认读File、粘贴、取消及故障回收，再测试正式发送。
新版监控服务器代码无需改，局域网包只更新插件ZIP/latest.json。
'''+f'\nJS检查数：{len(js)}。差异文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

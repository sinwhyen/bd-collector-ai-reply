from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.36';old=b/'bd-collector-step1-0.9.35'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.36：侧边栏计时与结果呈现

任务完成、停止、强制停止或出错后清除“已等待”，停止等待计时器，显示固定最终状态及可用的总用时。下一次开始以新的任务起点计时。后台结束通知清理看门狗定时器/alarms；手动停止在收尾等待期间也停止看门狗，不会误触发刷新。发送及锁流程不变。

邀请和采集结果框默认160px内部滚动，结果倒序，右上角可展开全部；上方显示成功/失败/跳过/未执行汇总。预览按内容高度显示，仅超过160px后滚动。

三种消息共享同一组类型/内容/操作列宽和box-sizing，商品输入框、文字框和图片控件遵守相同内容列边界。

明确在停止前没有开始执行发送的达人标为未执行，剩余未进入的达人也列出；有过实际发送尝试但未确认的，仍保留原失败/不确定规则，不能冒称未执行。复制名单排除未执行（其他旧分类规则保留）。不修改历史已发送记录、消息内容、发送顺序或推荐/采集执行器。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for name in ['main-world.js','background.js','image-codec.js','reply-lib.js','task-scope.js','invite-policy.js','batch-messages.js','popup.js','popup.html']:assert (p/name).read_bytes()==(old/name).read_bytes(),name
new=(p/'content.js').read_text();prior=(old/'content.js').read_text();a='  async function runBatch(';b1='  function setupBatch(';assert new[new.index(a):new.index(b1,new.index(a))]==prior[prior.index(a):prior.index(b1,prior.index(a))]
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.36'
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
assert 'result-view.js' in (p/'sidepanel.html').read_text()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.36';shutil.copytree(b/'BD监控-0.9.35',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.36','notes':'侧边栏结束计时清理、结果摘要/展开、预览自适应、列对齐；停止未执行分类','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.35','0.9.36'));pack(server,b/'BD局域网升级包-0.9.36.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.36-验收记录.md').write_text('''# 0.9.36 验收记录

旧0.9.35未动，本次不增加功能模块。

## 改动
sidepanel.html/js：终态清等待/停计时、固定最终状态和用时；邀请结果倒序、160px滚动和展开、四类汇总；预览自适应最大160px；三类消息统一内容列边界。
collect-panel.js：采集结果框同样倒序、汇总/展开；pending仍保持原断点数据不改，展示为未执行。
result-view.js（新增）：统一结果展示/旧停止提示归一化/汇总/复制排除未执行/时长。
content.js：为界面提供结束时间、阶段、总数；结束通知和停止后未开始的分类保存为未执行；剩余未进入的人列出未执行。新增尝试标记只用于结果分类，不改变发送调用，已尝试但未确认不伪装未执行。复制排除未执行，其他旧分类规则保留。
invite-watchdog.js：保留任务起点/终点/最终状态，原结束清理行为继续使用；补齐手动停止即时通知，结束后不再误等/刷新。
manifest版本和使用说明更新。MAIN、后台入口、锁、推荐、图片编解码、采集执行器及popup与旧版不变。

## 已通过模拟测试
work/test0936-sidepanel.cjs：watch→done清计时器、不再显示已等待、6分32秒保持不变；下一任务重新创建计时；最新结果在前、汇总、展开收起通过。
work/test0936-invite.cjs：真实邀请控制代码（Chrome/发送桥mock），停止发生在第一人搜索后，3人均标未执行，发送调用为零，失败计数0，复制失败为空；其他邀请、恢复、图片/商品分支回归通过。
work/test0936-watchdog.cjs：结束后alarms清除，后续时间推进不触发reload；原60/20秒看门狗和恢复回归通过。
work/test0936-results.cjs：旧“已停止，还没开始发送”归一为未执行、复制排除、分类计数、终态判定、时长、固定结果和自适应预览/shared columns CSS结构检查通过。
work/test0936-collect/collect-panel.cjs：采集暂停续跑和刷新重连回归通过。
全部插件JS通过node --check，manifest/HTML引用及ZIP CRC通过。

## 实机边界
没有真实Chrome视觉截图及TikTok操作验收。三列边缘/结果框视觉需安装后核对；时间停止、展开和停止分类通过VM/DOM模拟，不冒充实机结果。没有真实发消息。

## 更新
覆盖原已加载目录，刷新扩展和所有TikTok页，不卸载重装。局域网包仅更新分发文件，监控服务器代码不变。
'''+f'\nJS检查数：{len(js)}；差异文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

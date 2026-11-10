from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.34';old=b/'bd-collector-step1-0.9.33'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.34：会话搜索触发回归修复

保持左侧容器限定，输入框focus并使用原生setter，恢复React valueTracker的先前值以便识别input事件；不再无条件同时派发input/change并调用React回调。搜索按input → React onChange → 强制keyCode/which=13的回车 → 清空后逐字输入，逐种等待最多1.5秒验证。只有列表变化，或新出现精确卡片，或已是唯一精确结果，才视为触发成功；旧15个会话里本来可见目标不算筛选已完成。

每种方式日志 [BD点击] 搜索触发 包含method/effective/listChanged/exactMatched/cardCount/placeholder/region/inputValue/names/elapsedMs/hasFocus/visibility。无效则报告搜索结果，不误报已进入。

点击前重新查卡片，不复用等待阶段元素；仍用原文忽略大小写空白核对顶栏。顶栏为空先等2秒，超时末尾若仍为空再延迟复读后判定。切换失败重新搜索，最多3轮。

侧边栏开始前激活执行标签页并聚焦所属窗口，再由页面focus输入框。页面入口仍在本页执行。保留复位清搜索、商品/图片、跳过和后台看门狗。

真实后台验收仍需安装验证。请覆盖目录后刷新扩展和全部TikTok页，避免旧content script与新MAIN混用；不要卸载重装。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for name in ['background.js','invite-watchdog.js','image-codec.js','reply-lib.js','batch-messages.js','task-scope.js','invite-policy.js','popup.js']:assert (p/name).read_bytes()==(old/name).read_bytes(),name
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.34'
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.34';shutil.copytree(b/'BD监控-0.9.33',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.34','notes':'修复搜索触发校验和四级回退，侧边栏聚焦执行窗口，空顶栏延迟复读','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.33','0.9.34'));pack(server,b/'BD局域网升级包-0.9.34.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.34-验收记录.md').write_text('''# 0.9.34 搜索回归修复

## 版本对比结论
用户提供成功用户名，但没有相应成功版本号，因此无法从本地文件确定“最后一个真实成功版”，不冒称某版已实测成功。
对比0.9.27至0.9.33源码：0.9.27输入框原生setter+input+React onChange；0.9.28新增左侧限定/focus/change事件、重查卡片、原文顶栏及复位清空；0.9.29/0.9.30没有修改MAIN搜索逻辑；0.9.31改取消机制；0.9.32等待由MutationObserver改异步轮询；0.9.33搜索填值仍沿用0.9.28逻辑。缺陷是填值被当作触发成功，没有结果校验和逐级回退；侧边栏仅激活tab、不聚焦窗口。不能仅凭这些源码确认真实唯一根因。

## 改动
main-world.js：左侧搜索保留，原生setter配合React valueTracker；拆开四种触发方式逐次验证，不再一次无条件input+change+onChange。结果变化/新精确卡片才算生效，旧列表中已有目标不能冒充筛选成功。每次打印输入框、方式、焦点、可见性和结果诊断；卡片仍新查询；顶栏空等2秒，用原文归一化核对；切换重试重新搜索。
sidepanel.js：开始前tabs.update(active:true)，windows.update(focused:true)。
content.js：将点击桥接响应等待从60秒放宽到90秒，容纳3轮搜索/点击/空顶栏延迟；后台60秒阶段看门狗仍保留，整体不会无限等。
manifest版本0.9.34，使用说明追加。旧0.9.33未改。

## 模拟验收
work/test0934-contact.cjs 运行真实搜索/点击/顶栏/复位函数，DOM/时钟mock。input、React、Enter、逐字输入四种方式分别在前序无效时生效；初始15旧会话；精确名位于相似名前后都不点前缀；每次卡片重渲染仍点新卡片；失败重搜；空顶栏至少等2秒；焦点和visibility日志通过。
work/test0934-invite.cjs 实际邀请控制代码，页面/MAIN发送桥mock：页面4人及侧边栏4人试运行都完成；旧2人正式分支、图片缺失/超时、恢复、跳过及菜单回归通过。不是实际后台切换/发送。
work/test0934-sidepanel.cjs：开始调用激活tab和聚焦window的顺序，以及配置/图片/进度/断线mock验证通过。
product/poster/cancel/watchdog等回归通过。所有插件JS通过node --check；manifest引用存在，ZIP CRC通过。

## 未完成实机验收
没有在真实TikTok跑两组4人，Playwright/真实Chrome仍未运行成功。需安装后确认 [BD点击] method、生效条件、cardCount、hasFocus及visibility，再判断实际切换。不能把模拟通过当作真实回归已完全解决。

## 更新
完整覆盖原目录，刷新扩展和所有后台标签页；不要卸载重装，避免旧脚本和新脚本混用。后台看门狗、图片缓存/传输、锁和推荐引擎与0.9.33字节一致（除content调用超时），局域网服务代码不变。
'''+f'\nJS检查数：{len(js)}；差异文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

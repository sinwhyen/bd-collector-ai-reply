from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.32';old=b/'bd-collector-step1-0.9.31'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.32：主线程负载治理（真实性能门槛尚未验证）

等待改为有间隔的异步轮询；翻译观察器回调只入队，分批处理新增节点，已处理节点跳过属性写入，不监听自身属性变化；跨记录翻译配对由线性索引替代反复findIndex/splice。标记遍历每批最多100节点或约6ms后让出线程；字体原文补全每100节点让出线程。其余while属于有限DOM/列表遍历，未发现空转等待。

预览、结果和侧边栏状态不再拷贝图片dataURL，只传imageKey；执行时缓存读取图片库，同一图片不反复跨扩展上下文读整库。侧边栏进度变化不再重建未改变的消息卡片。

新增image-codec.js：>1MB图片通过异步解码、canvas长边不超过1600、JPEG质量0.85、异步toBlob处理；≤1MB只转Blob。缓存最多5张已转换File/Blob；重复发送复用，不使用atob。侧边栏新上传先压缩再存储；旧大图在MAIN首次发送时压缩。分阶段 [BD图片] 日志含开始/结束时间与耗时。

文字辅助工具在文本框下方横排、左对齐：+添加版本、达人名称变量、话术模板、AI话术。文本框占满内容列。

此环境Playwright启动Chrome发生SIGABRT，会话未建立，未测得真实最长卡顿，不能承诺小于500ms。请先运行交付的性能自测，再在授权测试账号验证，勿把模拟测试当作真实无卡顿证明。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.32'
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
for name in ['reply-lib.js','task-scope.js','invite-policy.js','background.js','popup.js']:assert (p/name).read_bytes()==(old/name).read_bytes()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.32';shutil.copytree(b/'BD监控-0.9.31',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.32','notes':'降低翻译观察器和图片快照负载，缓存压缩Blob；性能门槛需实测','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.31','0.9.32'));pack(server,b/'BD局域网升级包-0.9.32.zip')
perf=b/'0.9.32-性能自测';perf.mkdir();test=Path('work/perf0932.cjs').read_text().replace("const {chromium}=require('/Users/yunfankuajing/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');","let pw;try{pw=require('playwright');}catch(_){pw=require('/Users/yunfankuajing/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');}const {chromium}=pw;")
test=test.replace("path.resolve('outputs/bd-collector-step1-0.9.32')","path.resolve(__dirname,'../bd-collector-step1-0.9.32')").replace("'/private/tmp/bd-perf0932-profile'","path.join(require('os').tmpdir(),'bd-perf0932-profile')").replace("executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'","channel:'chrome'").replace("'work/perf-4mb.png'","path.join(__dirname,'perf-4mb.png')").replace("'work/perf0932-result.json'","path.join(__dirname,'result.json')").replace("'work/perf0932-error.txt'","path.join(__dirname,'error.txt')")
(perf/'perf.cjs').write_text(test);shutil.copy2('work/perf-4mb.png',perf/'perf-4mb.png')
(perf/'说明.md').write_text('''# 性能自测

真实测量未完成：本机Playwright启动Chrome发生SIGABRT，无法建立会话。因此最长卡顿：未测得；小于500ms：未验收。

此目录必须与解压后的 bd-collector-step1-0.9.32 文件夹同级。使用 Node.js 和 Playwright（可在本目录 npm install playwright），已安装Chrome，运行 node perf.cjs。脚本以全新临时浏览器配置加载扩展，拦截所有网页请求并返回本地模拟聊天，不连接真实TikTok、不发送真实消息。独立随机PNG样本约4MB，不含任何聊天数据。操作系统可能不允许Chrome Stable通过命令行加载扩展；遇到这种情况需使用允许加载的Chrome测试构建并调整启动选项，不能把未加载扩展的测试算通过。

每200ms记录心跳，同时收集LongTask，实际执行图片压缩/粘贴/确认模拟图片。成功后 result.json 包含 maxIntervalMs（最大心跳间隔）及 maxLongTaskMs；两项均需小于500，且图片步骤成功才算通过。失败写error.txt。没有result.json代表没有测量结果。
''')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.32-验收记录.md').write_text('''# 0.9.32 验收记录

基于0.9.31复制，旧版未动。注意：交付的是负载治理修复版本，真实“小于500ms”性能验收尚未完成，不能声明真实无响应已彻底解决。

## 核查
未发现 while(Date.now()<t){} 一类忙等。时间等待均有异步让步；同步while主要为有限DOM/消息遍历。
原观察器自身只监听childList，属性写入本来不直接触发它，不能声称已证实属性自触发死循环；但新增子树同步全扫、跨记录findIndex/splice配对、每次DOM变化同步执行等待检查会放大负载。已改为队列/分批/已处理WeakSet和异步轮询、线性配对。
另确认预览/结果保留posterData会把dataURL按人数复制，再每秒structuredClone/JSON序列化发布状态。已去除快照中的图片数据，只保留imageKey；图片库存储读取和Blob按图缓存；进度刷新不重建同配置卡片。此类源码缺陷已确认，真实唯一根因仍需浏览器性能记录定位。

## 图片与界面
image-codec.js新增异步压缩/转换和5张缓存，大于1MB最大1600px、JPEG0.85。侧边栏先压缩存储，旧大图MAIN首次发送压缩；未使用atob循环。阶段日志含读图、压缩、转Blob、粘贴、等弹窗、确认方式、新图片结果的时间。
文字工具移至下面，顺序添加版本/达人名称变量/话术模板/AI话术，文本框全宽。

## 已通过的单元/模拟测试
work/test0932-observer.cjs：新增节点分批标记、重复元素不重复写属性、属性不在观察范围。
work/test0932-codec.cjs：模拟4MB源解码/编码，断言1600x1000、JPEG.85、只解码/编码一次、缓存复用、小图只fetch一次；预览步骤不含dataURL。它不是实际4MB浏览器性能测试。
work/test0932-invite.cjs：2人试运行和2人正式分支mock、图缺失/超时续人、强制停止接口、跳过回归。
work/test0932-poster.cjs、product、cancel：图片确认/取消、商品搜索、取消轮询及请求超时回归。
work/test0932-sidepanel.cjs：上传对象、缩略图、进度、断线、工具栏顺序验证。
所有插件JS通过node --check；ZIP CRC和manifest脚本引用通过。

## 未通过/未完成
真实Playwright扩展集成测试已尝试：Chrome启动在会话建立前SIGABRT退出，并出现kill EPERM。没有生成有效测量结果；最长卡顿时间为“未测得”，不能填零，也不能报告<500ms。可复跑脚本和约4MB随机PNG在旁边“0.9.32-性能自测”目录。
真实TikTok给2达人试运行/正式发送没有执行；没有真实侧边栏布局截图验收。需先在可运行Chrome环境完成模拟性能测试，再用授权测试账号验证。此前不能把版本用于证明已解决严重卡死问题。

## 文件与更新
content.js/main-world.js：降低观察/等待/读取负载，移除快照图片数据，阶段日志；batch-messages.js：图片计划只留key；新增image-codec.js；sidepanel.html/js：压缩上传、减少重绘、工具栏；manifest/使用说明更新。
推荐引擎、任务锁、监控后台及备用popup不变。完整覆盖原目录、刷新扩展和所有TikTok页，不卸载重装。局域网包仅更新分发文件，不代表性能验收通过。
'''+f'\nJS检查数：{len(js)}。差异文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha,'real_browser_max_stall_ms':None},ensure_ascii=False,indent=2))

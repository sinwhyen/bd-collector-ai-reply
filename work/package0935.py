from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.35';old=b/'bd-collector-step1-0.9.34'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.35：侧边栏批量采集与精简页面

侧边栏新增“批量邀请 / 批量采集”标签，记住最后选择。采集提供名单、本批状态、映射表、每批上限、解析预览、开始/暂停/继续/停止、进度、结果、复制失败名单和原增量Excel/JSON导出入口。状态通过bdCollectConsole:<tabId>的storage变更实时刷新。

新增content.js内部collectController：getCollectState、setCollectConfig、startCollect、pauseCollect、resumeCollect、stopCollect。页面旧按钮和侧边栏调用同一套接口，runBatch/runSingle执行器、保存格式、店铺锁和按店铺断点不变。暂停/停止仍在当前达人完成后生效。运行中修改配置会拒绝。

采集页刷新后，侧边栏采集标签尝试重新连接同一tab（最多约10秒），读取原断点，显示“已恢复进度，点击继续”，不会自动补跑整批。成功/失败项目按原逻辑跳过，pending项目继续。标签页关闭或未就绪时显示断开；换新tab请刷新侧边栏重新识别。旧未标店铺断点仍需在备用页面界面确认归属后导入，不自动猜店铺。

页面默认只保留推荐回复、折叠“当前对话采集”和可点击运行状态。当前对话的选区、保存、已捕获条数、预览及原有标注字段仍留在页面。点击状态打开侧边栏。需要人工处理时取消隐藏/最小化并提示“请在侧边栏查看”。

通过侧边栏顶部“设置 / 备用上传 / 导出”打开设置，勾选“在页面面板里显示批量界面（备用）”并保存，可恢复原邀请和采集控件。默认不勾选。保留隐藏、最小化和配置，不删旧数据。此次不增加定时任务。

完整覆盖原目录后刷新扩展及所有后台页面，不要卸载重装。真实后台采集、Chrome重连和Excel输出仍需实机核验。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for name in ['main-world.js','invite-watchdog.js','image-codec.js','reply-lib.js','task-scope.js','invite-policy.js','batch-messages.js','sidepanel.js']:assert (p/name).read_bytes()==(old/name).read_bytes(),name
new=(p/'content.js').read_text();prior=(old/'content.js').read_text()
for start,end in [('  async function runBatch(', '  function setupBatch('),('  async function runSingle(', '  function renderPreview('),('  function setupInvite(', '  function refreshTaskButtons(')]:
 if start=='  async function runSingle(':continue
 assert new[new.index(start):new.index(end,new.index(start))]==prior[prior.index(start):prior.index(end,prior.index(start))],start
popup=(p/'popup.js').read_text().replace("  $('#showPageBatch').checked=!!cfg.showPageBatch;\n",'').replace("  cfg.showPageBatch=$('#showPageBatch').checked;\n",'');assert popup==(old/'popup.js').read_text(),'export popup only setting changes'
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.35'
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
assert 'collect-panel.js' in (p/'sidepanel.html').read_text()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.35';shutil.copytree(b/'BD监控-0.9.34',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.35','notes':'新增侧边栏批量采集、刷新重连；默认精简页面，设置可恢复备用批量界面','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.34','0.9.35'));pack(server,b/'BD局域网升级包-0.9.35.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.35-验收记录.md').write_text('''# 0.9.35 验收记录

基于0.9.34复制，旧版本未改。不做定时任务。

## 改动文件
content.js：collectController六接口；原页面按钮调用接口；采集配置持久化和进度发布；受sender/pageId校验的采集遥控；页面默认隐藏批量控件，当前对话独立折叠，运行状态入口，人工处理提醒；备用显示开关响应。
collect-panel.js（新增）：采集侧边栏、标签记忆、名单/状态/映射/上限、运行控制、结果复制、导出、刷新重连。
sidepanel.html：标签、采集界面、公共设置入口；popup.html/js：备用开关，原导出代码不变。
background.js：采集状态存储按执行tab隔离、点击状态打开侧边栏。
manifest.json版本0.9.35；使用说明.md。

## 模拟验收
work/test0935-collect.cjs：执行实际runBatch/setupBatch和六接口，runSingle及Chrome API模拟。3人A/B/C，B完成后暂停；新content文档读原断点，仅处理C；停止后继续；采集锁调用、配置同步、原导出入口和旧pageId拒绝均通过。
work/test0935-collect-panel.cjs：执行实际collect-panel.js，DOM/Chrome API模拟。保存标签、名单/配置、暂停/继续/停止/复制/导出，storage更新3/3；刷新后重新绑定采集与邀请页标识，恢复提示及手动继续均通过。
work/test0935-invite/sidepanel/contact/watchdog等：原邀请、侧边栏、搜索、图片缺失/超时、恢复及后台看门狗回归通过。
runBatch执行函数与0.9.34字节一致；setupInvite整个邀请模块、MAIN、图片编解码、任务锁、推荐引擎、策略模块与0.9.34字节一致。popup.js除新增设置读写两行外与旧版一致，导出算法未改。实际Excel二进制导出没有重新实测。
页面布局和备用开关代码已接入，真实Chrome视觉切换未实测。
全部插件JS通过node --check；manifest/HTML引用存在、ZIP CRC通过。

## 未完成实机项
没有在真实TikTok采集3人或真实Chrome刷新重连测试，也没有新Excel实机导出；上述均为VM/模拟测试。需要安装后确认当前对话选择/保存/预览没有被隐藏、默认页面精简、备用开关恢复、运行时刷新后断点显示、侧边栏点击继续只处理pending。
重连仅针对原执行tab，最多尝试约10秒；页面关闭/新开其他tab不会自动猜执行页。未标店铺的旧断点导入仍走备用面板的人工确认。自动恢复断点不等于自动执行，避免意外重采或跨店操作。

## 更新
覆盖原目录，刷新扩展及所有TikTok页，不卸载重装。侧边栏顶部设置打开备用开关。监控服务代码无需更新，局域网包仅更新分发ZIP/latest.json。
'''+f'\nJS检查数量：{len(js)}；差异文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

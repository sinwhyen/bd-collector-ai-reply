from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.30';old=b/'bd-collector-step1-0.9.29'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.30：批量邀请侧边栏遥控器（Chrome 116+）

点击插件图标打开侧边栏。只绑定当前窗口中的 TikTok /seller/im 聊天页，优先当前活动聊天页；显示执行页标题。没有聊天页时不能开始。执行页刷新、导航或关闭后显示断开，请刷新侧边栏重新绑定，本版不自动重连。

侧边栏支持邀请名单、最多5条卡片消息、多版本文字、变量及店铺模板、间隔、人数上限、试运行和跳过已回复、预览、开始/停止、进度/结果及复制名单。改动调用 content.js 的配置接口，页面邀请模块仍完整保留。修改后须生成预览再开始；正式发送仍需在执行页确认原有确认框。开始时会激活执行页，请保持该窗口可见。

图片卡片使用直接可见的原生文件框，jpg/png/webp且≤5MB，保存到原 bdInvitePosters 图片库、使用稳定标识，可马上预览。图片库最多5张；满后请从侧边栏“打开备用插件弹窗 / 导出”进入旧上传管理界面，删除不用的图片再上传。旧 popup.html 保留，但插件图标现在打开侧边栏。

状态每秒从执行页快照推送，经后台按标签页保存到 chrome.storage.local（bdInviteConsole:<tabId>），侧边栏监听 storage.onChanged 刷新。快照带页面标识和递增序号，旧页面或较早状态不会覆盖当前状态。执行、店铺锁、停止、确认和复位仍在 content.js；此版不增加定时、新窗口、采集搬迁或自动重连。采集仍在原页面面板操作。

升级需完整覆盖原目录，chrome://extensions 刷新扩展，按 Chrome 提示允许新增 sidePanel/tabs 权限，再刷新 TikTok 页面。不要卸载重装。断线后原采集断点按旧逻辑恢复；本版没有新增邀请刷新后自动续发功能，避免不确定的重复发送。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for f in ['main-world.js','reply-lib.js','task-scope.js','invite-policy.js','batch-messages.js','popup.js','popup.html']:assert (p/f).read_bytes()==(old/f).read_bytes(),f
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.30';assert 'sidePanel' in m['permissions'];assert 'default_popup' not in m['action'];assert (p/m['side_panel']['default_path']).exists()
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.30';shutil.copytree(b/'BD监控-0.9.29',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes());(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.30','notes':'新增批量邀请侧边栏遥控；原页面界面及执行器保留','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.29','0.9.30'));pack(server,b/'BD局域网升级包-0.9.30.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.30-验收记录.md').write_text('''# 0.9.30 可安装交付与验收

基于0.9.29复制新建，旧版本未改。只新增批量邀请侧边栏，不动采集界面，不加入新窗口、定时、自动重连。

## 改动

sidepanel.html/sidepanel.js：新增控制台、当前窗口聊天页绑定、卡片消息编辑、同图片库原生上传、预览/开始/停止、状态与结果、复制名单、断开提示、备用弹窗入口。
manifest.json：0.9.30，sidePanel/tabs权限、side_panel入口；插件图标改为侧边栏，最低Chrome116。
background.js：设置图标打开侧边栏；接收 content.js 状态并按tab写storage，关闭标签页清除快照。
content.js：受发送者/页面标识校验的 get/set/preview/start/stop 消息桥；每秒有变化才发布状态；递增修订号；避免自身配置回写误使预览失效。仍调用原邀请控制函数和确认框。
使用说明.md：新增用法和边界。

## 模拟验收

work/test0930-invite.cjs 执行实际邀请控制及消息桥，页面DOM和发送桥mock。get/set/preview/start/stop、旧pageId拒绝、侧边栏配置写入页面通过；2达人试运行和2达人正式分支完成文字/图片/商品序列；原消息模型、跳过已回复、停止接口和复位桥接回归通过。全程未真实发送。
work/test0930-sidepanel.cjs 执行实际sidepanel.js，Chrome API和DOM/文件读取/解码mock。当前窗口聊天页识别、无聊天页按钮禁用、上传写同key/缩略图/配置引用、非法文件拒绝、storage进度推送、页面刷新断开及禁用通过。
所有插件JS通过node --check；manifest入口和引用存在，ZIP CRC通过。main-world.js、reply-lib.js、task-scope.js、invite-policy.js、batch-messages.js、popup.js/html 与0.9.29逐字节相同。

## 尚未实机完成的验收

没有实际加载Chrome侧边栏、没有实际弹出操作系统文件选择框；未在真实TikTok试运行/正式发2人。模拟通过不代表这些实机动作已验收。
请安装后确认：图标能打开侧边栏和新增权限已允许；当前窗口绑定正确；侧边栏改名单/消息时页面同步；原生文件框选图后缩略图出现并能用于试运行；真实正式发送时执行页的原确认框可见。多聊天页时优先活动页，本版不提供自动切换/重连。
侧边栏图片库满5张时，需要去备用popup管理删除图片再上传，不会自动删除可能被其他消息引用的图片。
原有“进度恢复”逻辑未改：采集断点仍在页面；本版不新增邀请刷新后自动继续发送。执行页刷新后必须刷新侧边栏重新绑定。

## 更新

覆盖原已加载目录、刷新扩展和全部TikTok页，不要卸载重装。新权限sidePanel/tabs可能需要Chrome确认。监控服务器和看板无需改代码，局域网包只更新分发ZIP/latest.json。
'''+f'\nJS检查数量：{len(js)}。文件差异：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

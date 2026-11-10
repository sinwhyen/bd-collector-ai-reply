from pathlib import Path
import json,zipfile,hashlib,shutil,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.29';old=b/'bd-collector-step1-0.9.28'
with (p/'使用说明.md').open('a') as f:f.write('''

# 0.9.29：消息列表（第一步，尚未加入侧边栏或定时任务）

config.messages 保存消息卡片（text/image/product、texts、imageKey、productId），最多5条。文字每条可有多个版本，预览时对每位达人随机选一版，并替换 {达人名}，兼容旧 {name}；预览后保持本次已选文字，不在发送时再次抽取。话术模板从当前店铺本地语话术库选择填入，AI话术暂不可用。菜单支持上移、下移、重置、删除。新增消息满5条禁用。

沿用已验证可靠的插件弹窗上传图片，每张≤5MB，jpg/png/webp。弹窗最多存5张；每张图片消息自己选择一张，预览显示在卡片内。图片有稳定标识，替换图片沿用标识，删除图片后引用它的消息会提示重新选择，不会误发下一张图片。已经生成的执行快照不随图片库修改。

convertOldSteps 自动迁移旧步骤：固定模板保留对应内容，随机模板的所有非空版本一起保留；海报和商品转换为对应消息。config.inviteSteps 和其他旧字段仍保留，另存 inviteLegacyBackup；旧配置超过5条不截断，但需调整后运行。旧版本若从未保存文本模板，文件中没有的文本无法凭空恢复，需重新填写。

内部 inviteController 提供 getBatchState、getBatchConfig、setBatchConfig、prepareBatch、startBatch、stopBatch、convertOldSteps。准备预览和开始执行仍走原有按钮校验及正式发送确认，不绕过任务锁。任务运行时拒绝接口修改配置。后续侧边栏需通过受校验的消息桥接接入，不直接跨上下文访问闭包。

本次不改发送桥接、锁、详情、推荐引擎、采集和监控后台。更新请覆盖原加载目录、刷新扩展及所有后台页，不要卸载重装。
''')
js=list(p.rglob('*.js'))
for f in js:subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for f in ['main-world.js','background.js','reply-lib.js','task-scope.js','invite-policy.js']:assert (p/f).read_bytes()==(old/f).read_bytes(),f
m=json.loads((p/'manifest.json').read_text());assert m['version']=='0.9.29';assert 'sidePanel' not in m.get('permissions',[])
for cs in m['content_scripts']:
 for file in cs.get('js',[]):assert (p/file).exists()
def pack(folder,out):
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for f in sorted(folder.rglob('*')):
   if f.is_file():z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(out) as z:assert z.testzip() is None
out=b/(p.name+'.zip');pack(p,out);sha=hashlib.sha256(out.read_bytes()).hexdigest()
server=b/'BD监控-0.9.29';shutil.copytree(b/'BD监控-0.9.28',server,ignore=shutil.ignore_patterns('updates'));(server/'updates').mkdir();(server/'updates'/out.name).write_bytes(out.read_bytes())
(server/'updates/latest.json').write_text(json.dumps({'version':'0.9.29','notes':'消息列表：每条文字多版本、变量、模板、独立图片关联；旧步骤自动转换','zip':out.name,'sha256':sha},ensure_ascii=False,indent=2)+'\n');f=server/'一键升级使用说明.md';f.write_text(f.read_text().replace('0.9.28','0.9.29'));pack(server,b/'BD局域网升级包-0.9.29.zip')
changes=[f.relative_to(p).as_posix() for f in p.rglob('*') if f.is_file() and (not (old/f.relative_to(p)).exists() or f.read_bytes()!=(old/f.relative_to(p)).read_bytes())]
(b/'bd-collector-step1-0.9.29-验收记录.md').write_text('''# 0.9.29 第一步验收

仅消息列表和内部控制函数迁移，不做侧边栏和定时任务。基于 0.9.28，旧版未修改。

## 文件
新增 batch-messages.js：旧配置转换、验证、稳定图片引用、生成原执行步骤。
content.js：卡片界面、版本编辑、变量插入、当前店铺模板、菜单、消息预览、内部 getBatchState/getBatchConfig/setBatchConfig/prepareBatch/startBatch/stopBatch。
popup.js/popup.html：沿用原生图片上传，容量5张，稳定图片标识、替换保持引用、删除不误选其他图片。
manifest.json：版本0.9.29、新模型脚本引用；使用说明.md：追加说明。

## 已完成模拟验收
work/test0929-messages.cjs 使用实际配置模型及 setupInvite 控制代码，DOM和发送桥接mock。
- 旧固定模板、随机模板、海报、商品转换保留；超过5条旧配置不截断。
- 5卡片新增禁用，菜单边界及外部点击关闭通过。
- 3版本按注入随机序列选出不同版本，{达人名}/{name} 正确替换。
- 3达人试运行及3达人正式分支按文字→图片→文字→商品卡→图片执行，15个步骤/批，无真实发送；试运行成功历史写入为零。
- 已回复跳过规则在新消息解析前仍生效。
- 稳定图片删除不指向其他图片；输入空文本、非法商品ID、超过5条验证通过。
- 内部 getter 返回副本，setter 不启动任务，运行中禁止接口修改配置，通过。
- main-world.js/background.js/reply-lib.js/task-scope.js/invite-policy.js 与0.9.28逐字节相同，发送、锁和推荐引擎未改。

全部插件 JS 通过 node --check，manifest引用存在，ZIP CRC通过。

## 未完成的实机验收
未在真实 TikTok 正式发送3人；未用真实 Chrome 点击新卡片或弹窗选择图片。需先验证菜单、窄面板、模板填入、上传替换删除，再试运行3人，最后使用已授权测试账号正式确认。没有把模拟执行报告为真实发送成功。
若旧版本没有保存文本模板，无法从旧配置恢复未保存文字；迁移保留已有字段并显示空版本供填写。旧配置超过5条完整保留，人工调整后才能运行。

## 第二步接侧边栏注意
保持 content.js 为唯一页面执行者；侧边栏通过验证 sender/目标tab/店铺的 runtime 消息桥接调用内部接口。先 setBatchConfig→prepareBatch→用户确认→startBatch，正式发送确认不可被消息绕过。getBatchState 返回快照，不能把 plan 或运行标记交给外部直接写。保存应做版本冲突检测，避免多个控制台覆盖；任务运行后冻结消息和图片数据快照，继续复用原店铺锁、停止与复位流程。图片库引用使用稳定key而非数组下标。此次接口尚未对其他上下文开放。

局域网升级包只更新分发ZIP和latest.json，监控服务及看板代码未改变。覆盖原目录刷新扩展和所有TikTok页面，不要卸载重装。
'''+f'\n插件语法检查数：{len(js)}。改动文件：'+', '.join(changes)+'\n')
print(json.dumps({'version':m['version'],'changed':changes,'js_checks':len(js),'zip':str(out),'sha256':sha},ensure_ascii=False,indent=2))

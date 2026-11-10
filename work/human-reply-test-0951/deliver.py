from pathlib import Path
import json,zipfile,hashlib,subprocess,datetime
W=Path.cwd();P=W/'outputs/bd-collector-step1-0.9.51';S=W/'outputs/BD监控-0.9.51';T=W/'work/human-reply-test-0951'
script='''#!/bin/zsh
set -eu
root="/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复"
source_dir="$root/outputs/bd-collector-step1-0.9.51"
loaded_dir="/Users/yunfankuajing/Downloads/bd-collector 11"
backup="$root/outputs/backups/已安装插件_更新0.9.51前_$(date +%Y%m%d_%H%M%S)"
[[ -f "$loaded_dir/manifest.json" ]] || { echo "原安装目录不存在，未修改。请查看测试说明。"; exit 1; }
[[ -f "$source_dir/manifest.json" ]] || { echo "测试版目录不存在。"; exit 1; }
mkdir -p "$root/outputs/backups"
cp -R "$loaded_dir" "$backup"
cp -R "$source_dir/." "$loaded_dir/"
echo "原文件已完整备份：$backup"
echo "测试版0.9.51已复制到原加载目录，扩展ID和Chrome本地数据保持不变。"
echo "现在请在chrome://extensions点BD插件的重新加载，再刷新TikTok聊天页，关闭并重新打开侧边栏。不要删除插件重装。"
echo "下面启动独立8788人工测试服务；保留此终端窗口。8787旧监控服务不变。"
exec /bin/zsh "$root/outputs/BD监控-0.9.51/启动人工回复测试.command"
'''
f=W/'outputs/安装0.9.51人工测试版并启动.command';f.write_text(script);f.chmod(0o700)
state=json.loads((W/'work/authorized-handbook-batch-20261104/state.json').read_text());usage=state['usage']
report={'observedAt':datetime.datetime.now().isoformat(),'generation':{'status':state['status'],'modelCalls':state['modelCalls'],'successes':sum(x.get('success',False) for x in usage),'savedDrafts':list(str(x) for x in (W/'work/authorized-handbook-batch-20261104/drafts').glob('*')),'firstElapsedMs':usage[0]['elapsedMs'],'failureType':usage[0]['exception']['chain']['constructorName'],'usageKnown':False,'costStatus':'待账单核对','batchWasNotRestarted':True},'browser':{'version':'0.9.50','extensionId':'obikhmjbfpepkgdilcfejdkmakjnmblb','loadedDirectory':'/Users/yunfankuajing/Downloads/bd-collector 11','shopName':'Bao Daren PH','translatedShopName':'包达伦 PH','shopId':'8647201452420596813','region':'PH','workspaceFilesMatch':True},'runningMonitor':{'pid':69361,'port':8787,'cwd':str(W/'outputs/BD监控-0.9.45'),'versionEvidence':'cwd及本地package.json；旧服务无运行时代码版本接口，不将客户端上报version当服务版本'},'newService':{'version':'0.9.51','directory':str(S),'port':8788,'started':False,'startFailure':{'code':'EPERM','syscall':'listen','address':'127.0.0.1'},'modelCallsThisTask':0,'noProxyBypass':True},'manuals':{'approved':0,'generatedPendingReview':0,'skeletonUsedAsFormal':False},'tests':json.loads((T/'mock-results.json').read_text())}
(T/'actual-status-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
text='''# 0.9.51 人工回复测试：实际状态与操作

## 实际核对结果
- 首批手册记录：请求尝试1次，APIConnectionTimeoutError，30022ms，无HTTP正文/用量，成功0，生成正文0。网关是否受理以及费用待账单核对。首次门禁未通过，全店批量未继续；本轮没有重启批量、补发或自动重试。
- 目前Chrome实际加载0.9.50，扩展ID obikhmjbfpepkgdilcfejdkmakjnmblb；加载路径为 `/Users/yunfankuajing/Downloads/bd-collector 11`。关键代码和工作区0.9.50一致。
- 当前聊天店铺：Bao Daren PH（页面翻译为包达伦 PH），菲律宾箱包，shopId `8647201452420596813`，region PH；不是菲律宾泳衣店。
- 8787服务进程PID69361，工作目录BD监控-0.9.45。旧接口没有运行时版本自报，不能将监控客户端上报的0.9.50当成服务端版本。
- 0.9.50插件硬连/api/ai-preview，且会丢弃服务器AI卡片；0.9.45服务没有这个预览接口。0.9.50新服务即使启动，预览仍返回调用阻断。因此此前的“AI暂不可用”不能靠打开聊天解决。
- 无正式手册、无成功生成的待审核稿。已有七阶段文件只是状态索引/骨架，不是正文。

## 本轮已经完成
- 独立插件0.9.51、独立服务0.9.51。只对已核实的Bao Daren PH开放明确标注的人工测试按钮，固定本机8788，不更改原监控地址8787。
- 点击AI再想想（人工测试）才请求现有网关和模型；自动补位/旧生产接口保持阻断，不自动发送，不安排后台付费探测。
- 手动测试使用实际合作摘要、最近脱敏上下文、本店检索案例；没有合适案例按实际0条显示。无手册时system.manualSection=null，不将骨架当正式手册。
- 待审核稿仅允许本地登记的匹配店铺/阶段/文件哈希进入测试，不写正式active指针。目前登记为空。
- 统一采用此前诊断使用的shared-transport/proxy-policy模块，SDK maxRetries=0，TLS证书验证开启。只在真实点击时读取系统实际代理；代理不可见则明确报错，不擅自直连。
- 手动模型等待90秒、扩展等待95秒，避免原预览5秒/SDK30秒过短；这只是等待修正，不保证网关响应成功，原首次生成不重试。
- 卡片/侧边栏显示请求ID、模型、阶段、案例、手册版本或无手册、token及耗时。日志仅技术指标，不存聊天/提示词/生成全文；价格未知记待账单核对。
- 10项离线/Mock及4项无监听HTTP路由测试通过，真实调用0次。Mock证明链路，不代表网关可用、模型内容效果或BD语言审核。
- 当前环境启动8788返回listen EPERM，未绕过权限，服务尚未运行，旧8787未停止。需要在你的Mac终端启动一次。

## 完整测试步骤
1. 在Mac终端执行下面这一个命令（既备份原安装文件，又原路径更新并启动新测试服务）：

```sh
zsh "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/安装0.9.51人工测试版并启动.command"
```

该命令先复制原加载文件夹到outputs/backups/带时间备份，再将0.9.51文件覆盖到原加载路径。Chrome的storage不删除，扩展ID不变。原工作区0.9.50及服务器不动。不需要重新输入API Key，服务仅从已有0.9.45/.env在内存读取，不回显。

2. 保留终端窗口，浏览器打开 `http://127.0.0.1:8788/api/runtime`。应显示version=0.9.51、apiKeyConfigured=true、productionPaidBlocked=true、modelCalls=0、manuals中的status=none。proxyState最初not_checked_no_probe是正常状态，启动未探测模型。
3. 在chrome://extensions找到现有BD插件，点重新加载。不要移除插件重装。刷新TikTok菲律宾箱包聊天页面；关闭后重新打开插件侧边栏，应显示v0.9.51。不要另加载新目录形成第二个ID，那样原数据不会自动跟随。
4. 进入“推荐回复”，确认店铺Bao Daren PH、shopId=8647201452420596813。打开有相关达人原文的聊天，启用AI推荐开关。推荐顶部显示人工测试服务0.9.51、无正式手册。
5. 点一次“AI再想想（人工测试）”。这一步才会向model.hzysofti.cn发送本会话脱敏材料，调用claude-sonnet-5-5，可能产生费用；不是手册批量重试。等待最多约90秒，不要重复点击。
6. 成功应出现3张“AI”卡片，本地语/英文切换可查看，附中文意思、建议理由和待确认事项。状态显示请求ID、模型、输入/输出token、耗时、“无可用正式手册（本次未使用骨架）”。如果之后登记待审核稿，会显示“待审核稿（仅测试）+版本”。此刻没有可声称已用的手册版本。
7. 点卡片“填入”只填输入框；请人工检查，不自动发送。handoff=true的提示卡禁用填入。
8. 同时看/api/runtime的lastResult.success=true和该请求ID，确认是模型实际返回而非规则卡；服务的human-test-metrics.jsonl只有技术指标。失败会显示具体错误码/手册状态，请反馈请求ID；不要把失败当成功或反复连点。

## 变更与回滚
插件改动：manifest.json(version/name)、ai-background.js(手动测试入口与等待)、content.js(手动意图/诊断/结果卡片元信息)、reply-console.js(侧边栏测试状态/店铺ID)、使用说明.md。其他功能文件原样复制。
服务改动：package.json、ai-config.json(PH实测shopId、VN登记)、bd-monitor-server.js(独立8788/运行时状态/受限人工路由)、新增human-reply-test.js、human-test-config.json、human-test-manuals.json、network/已验证代理模块及启动脚本。生产ai-server/reply-pipeline逻辑保持原阻断。
停止测试：在新服务终端按Ctrl+C（旧8787不受影响）。要回滚插件，将安装脚本打印的备份文件夹内容复制回原Downloads/bd-collector 11，再重新加载扩展并刷新TikTok。不要删除扩展或清storage。

## 仍未验证
- 真实网关是否在90秒内返回且满足输出格式；未付费探测、未更换模型。
- 菲律宾BD对语言自然度、当前寄样政策和案例相关性的审核。
- 手册生成为0，因此本次只能测无正式手册的保守推荐，不能验收“正式手册提升回复效果”。
- thinking/cache保持关闭，费用和有效token仅以实际响应/账单为准。
'''
f=W/'outputs/0.9.51_人工回复测试步骤.md';f.write_text(text)
# Plugin zip: runtime files and plugin instructions only, no server data, keys or logs.
z=W/'outputs/bd-collector-step1-0.9.51.zip'
with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED) as archive:
 for p in P.rglob('*'):
  if not p.is_file():continue
  assert p.name not in ['.env','ai-log.json','ai-events.json']
  assert not any(x in p.parts for x in ['local-knowledge','node_modules'])
  archive.write(p,str(Path(P.name)/p.relative_to(P)))
print(str(z));print(str(f));print('max file count',len(list(P.rglob('*'))))

from pathlib import Path
import json,zipfile,subprocess,datetime
W=Path.cwd();P=W/'outputs/bd-collector-step1-0.9.52';T=W/'work/monitor503-0952'
record={'observedAt':datetime.datetime.now().isoformat(),'chain':['popup.js #monitorTest onclick','chrome.runtime.sendMessage type=monitorTest','background.js monitorTest(url,token)','GET monitorUrl + /api/status','POST /api/report body={} verifies monitor token only'],'failingAddress':'http://192.168.0.165:8788/api/status','failureObserved':'Chrome HTTP ERROR 503; no original upstream body/headers available from error page','actualListener':{'pid':16787,'bind':'127.0.0.1','port':8788,'cwd':str(W/'outputs/BD监控-0.9.51'),'sourceVersion':'0.9.51'},'otherMonitor':{'pid':69361,'port':8787,'cwd':str(W/'outputs/BD监控-0.9.45')},'conclusion':'Configured LAN address does not match loopback-only listener. Node /api/status route returns 200; exact intermediary emitting the LAN 503 is not proven.','unrelatedVersion503':{'endpoint':'http://127.0.0.1:8788/api/version','reason':'ENOENT updates/latest.json','healthImpact':False},'configChange':{'oldMonitorUrl':'http://192.168.0.165:8788','newMonitorUrl':'http://127.0.0.1:8788','changedInProfile':'泳衣','testSucceeded':True,'uiResult':'已连上监控（看板上现有 0 个任务）。记得点保存设置','saveConfirmed':True,'saveUIResult':'已保存','monitorTokenChanged':False},'serviceRestartNeeded':False,'paidModelCallsThisTask':0,'autoSend':False,'aiGateway':'not_probed','modelAuth':'not_probed','manualStatus':'No approved manuals; unrelated to monitoring health','existingHumanMetrics':{'entries':3,'apiAttempted':0,'codes':['AI_CONTEXT_INCOMPLETE']*3},'logsLimit':'No HTTP access log in current server. Exact LAN 503 intermediary cannot be recovered from the available logs.'}
(T/'diagnosis.json').write_text(json.dumps(record,ensure_ascii=False,indent=2)+'\n')
text='''# 监控503修复与复测（插件0.9.52，服务仍0.9.51）

实际报错窗口为Chrome“泳衣”配置、插件0.9.51。监控地址是http://192.168.0.165:8788。
请求链：popup.js的测试按钮 → runtime.sendMessage(type=monitorTest) → background.js monitorTest → GET该地址/api/status → 成功后POST /api/report空对象验证监控口令（预期400、不存任务）。没有调用模型。

## 根因和现场处理
8788的PID16787工作目录为outputs/BD监控-0.9.51，实际只监听127.0.0.1:8788。LAN地址不匹配监听地址。浏览器访问LAN的/api/status显示HTTP ERROR 503；回环/api/status正常返回任务列表。当前服务该路由固定返回200，不会因AI/手册失败返回503。
已经在报错弹窗把监控地址改成http://127.0.0.1:8788，点测试看到“已连上监控（看板上现有0个任务）”，再点保存看到“已保存”。未改监控口令、代理配置或TLS验证；未重启服务。
确切生成LAN503的代理/转发组件未取得响应头证据，不能断言是哪一个代理。Chrome展示的是HTTP错误页，没有原始503正文；服务也未启用HTTP访问日志，不能冒称日志证明已收到该LAN请求。
另一个不相关的503：/api/version缺少updates/latest.json。这个接口是升级检查，不是测试连接的/api/status，不应归因到AI或监控健康。未为此发布升级包或更改服务对外监听。
8787还有PID69361运行旧BD监控-0.9.45；本次保留。无需停用或重启它。

## 四种状态明确区分
- 监控健康：已实测连接并通过监控口令校验。
- AI网关：本轮未探测。
- 模型鉴权：本轮未验证，Key已配置不等于鉴权通过。
- 正式手册：暂无，与监控连接是否成功无关。
现有人工测试日志3条均在请求前因上下文检查阻断，apiAttempted=false。本轮真实模型请求0次。

## 0.9.52提示修复
只更新插件，不更新服务，保留0.9.51原文件。
- background.js调用独立monitor-connection.js：显示实际接口、HTTP状态、监控口令/超时/错误服务类型等具体原因；本机8788误填LAN地址时给出回环地址修正；不回显任意响应体、凭据、聊天或文件路径。
- 修正空上报校验返回503等异常时仍误报成功的问题。
- 可选读取/api/runtime只是本地状态，不调用模型；分别显示服务版本、手册状态和“网关/鉴权未探测”。旧服务没有此接口也不影响健康校验。
- popup.js失败红字保留，成功显示具体地址和状态；输入/api/status或/api/version网址时规范为服务器根地址，必须保存后才写config。带账号口令或查询参数的地址拒绝且不回显。
- manifest.json版本0.9.52，新增monitor-connection.js；采集/邀请/AI请求等其他执行代码不变。

## 如何重新测试
当前503已经通过配置修复：直接在现有插件再次点“测试连接”即可，不必升级、不必刷新TikTok，也不必点AI再想想。地址应为http://127.0.0.1:8788。
若要使用新的详细诊断提示，请在Mac终端运行下面命令，它先备份当前加载的完整插件文件，再原路径更新为0.9.52；不改Chrome存储和服务配置：

```sh
zsh "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/更新0.9.52监控提示修复.command"
```
然后在chrome://extensions对现有BD插件点重新加载，关闭并重开设置页，确认v0.9.52，点测试连接。无需重启0.9.51服务；如果还要使用TikTok页面功能，再刷新TikTok页面。
成功应显示“已连上监控”、http://127.0.0.1:8788/api/status、服务0.9.51、网关未探测、鉴权未验证和手册状态。不能把这条成功当成Sonnet调用成功。

## 回滚
配置回滚：将监控地址恢复为原http://192.168.0.165:8788并保存即可；但它不匹配当前回环监听，预计仍失败，不建议恢复。
插件回滚：将更新命令打印的备份内容复制回Downloads/bd-collector 11，重新加载扩展并刷新页面。不要删除插件重装。
'''
(W/'outputs/监控503_实际诊断与修复_0.9.52.md').write_text(text)
f=P/'使用说明.md';f.write_text(f.read_text()+'\n\n## 0.9.52 监控连接提示修复\n服务保持0.9.51。本机人工测试监控填写http://127.0.0.1:8788；8788仅监听回环，不填写局域网IP。测试连接只校验监控状态和监控口令，不验证AI网关或模型鉴权，也不要求有正式手册。错误提示保留具体接口及原因，不回显敏感响应。\n')
script='''#!/bin/zsh
set -eu
root="/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复"
loaded="/Users/yunfankuajing/Downloads/bd-collector 11"
backup="$root/outputs/backups/已安装插件_更新0.9.52前_$(date +%Y%m%d_%H%M%S)"
[[ -f "$loaded/manifest.json" ]] || { echo "原加载目录不存在，未修改。"; exit 1; }
mkdir -p "$root/outputs/backups"
cp -R "$loaded" "$backup"
cp -R "$root/outputs/bd-collector-step1-0.9.52/." "$loaded/"
echo "已备份：$backup"
echo "已更新原目录到0.9.52，Chrome本机存储及原服务配置未修改。"
echo "请到chrome://extensions重新加载现有BD插件，再关闭并重开设置页。0.9.51服务无需重启。"
'''
f=W/'outputs/更新0.9.52监控提示修复.command';f.write_text(script);f.chmod(0o700)
checks=[]
for p in P.glob('*.js'):
 r=subprocess.run(['node','--check',str(p)],capture_output=True,text=True);assert r.returncode==0,(str(p),r.stderr);checks.append(p.name)
assert subprocess.run(['zsh','-n',str(f)],capture_output=True).returncode==0
(T/'syntax-results.json').write_text(json.dumps({'passed':len(checks),'files':checks},indent=2))
with zipfile.ZipFile(W/'outputs/bd-collector-step1-0.9.52.zip','w',zipfile.ZIP_DEFLATED) as z:
 for p in P.rglob('*'):
  if p.is_file():
   assert p.name!='.env' and 'local-knowledge' not in p.parts
   z.write(p,str(Path(P.name)/p.relative_to(P)))
print(json.dumps({'syntaxPassed':len(checks),'shellPassed':True,'plugin':'0.9.52','serverUnchanged':'0.9.51','paidCalls':0}))

from pathlib import Path
import json,hashlib,zipfile,subprocess,datetime
W=Path.cwd();D=W/'work/reply-integration-0953';P=W/'outputs/bd-collector-step1-0.9.53';S=W/'outputs/BD监控-0.9.53'
install='''#!/bin/zsh
set -eu
exec "/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/reply-integration-0953/install-single-service.cjs" --install
'''
pilot='''#!/bin/zsh
set -eu
exec "/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/reply-integration-0953/run-pilot-once.cjs" --execute-pilot-once
'''
for name,text in [('安装0.9.53并统一监控服务.command',install),('仅生成PH寄样首批_120秒.command',pilot)]:
 f=W/'outputs'/name;f.write_text(text);f.chmod(0o700);assert subprocess.run(['zsh','-n',str(f)],capture_output=True).returncode==0
# Do not distribute stale standalone startup instructions; main installer owns the single-service transition.
f=S/'启动人工回复测试.command';f.write_text(install);f.chmod(0o700)
readme='''# 0.9.53：单服务 + 假对话人工审核测试

当前交付插件与服务均为0.9.53；旧目录完整保留。本轮不自动发送，不启动全店手册批量。

## 状态（必须区分）
- 冒烟：真实调用成功。22输入/3输出token，4295ms，HTTP200，模型claude-sonnet-5-5，回复OK。网关报告cache_read_input_tokens=26及非官方格式消息ID，原样保留，不认定原生缓存支持，费用待账单核对。
- 第2–5步：准备完成、离线通过；27项检查通过，75个JS/CJS语法检查通过。当前受限执行环境此前监听本机端口被EPERM拒绝，因此未用工具重启或杀掉旧进程；须负责人在普通Mac终端运行下面的替换命令，完成真实“已接入运行”。不能把离线Mock当成运行验收。
- 假对话AI推荐：尚未真实调用，待负责人手动点一次并审核。
- 首批手册：尚未追加调用，尚无新正文/字数/用量/前500字；需假对话验收回执后才可执行。已有旧首批失败记录保留，不能当新产物。
- 内容审核通过：仅负责人或PH BD真实确认后才标记；本交付不声称已通过语言/业务质量审核。

## 一条命令：同步版本并只保留一个服务

普通Mac终端运行（无需再填Key）：

```sh
zsh "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/安装0.9.53并统一监控服务.command"
```

脚本行为：
1. 核对8787/8788监听PID的真实工作目录，只允许替换本项目BD监控-0.9.45、0.9.51和0.9.53；遇到其他服务或运行中的批量任务则停止，不误杀。
2. 备份当前Downloads/bd-collector 11完整文件和旧服务状态文件到outputs/backups/带时间目录。原0.9.45、0.9.51、0.9.52源码与.env不覆盖。
3. 若8788还有0.9.51旧进程先正常停止；启动0.9.53：目录outputs/BD监控-0.9.53，只监听127.0.0.1:8788。
4. 新服务/health确认0.9.53且与冒烟transport哈希相同后，才停止8787旧进程（盘点时为PID69361、BD监控-0.9.45）。新服务启动失败不会先停止8787。
5. 确认8787无监听、8788仅一个进程，保存deployment-receipt.json，再更新原插件加载目录，保持扩展ID与Chrome本机存储。
6. 保留终端窗口。它只执行本地健康检查，不调用模型。不要再运行旧8787/8788启动命令。

安装后在chrome://extensions对现有BD插件重新加载，确认0.9.53；刷新TikTok聊天页、关闭并重新打开侧边栏。不要删除扩展重装。多个Chrome配置均需各自重新加载。已知本机旧监控地址会在健康确认后备份到bdMonitorMigration0953并改为http://127.0.0.1:8788，不改无关远程监控地址。

服务与插件目录：
- 服务：/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/BD监控-0.9.53
- 插件源码：/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/bd-collector-step1-0.9.53
- Chrome实际保持加载：/Users/yunfankuajing/Downloads/bd-collector 11（由命令原路径更新，避免产生另一扩展ID和空数据）

## 健康、AI与错误拆分
- GET /api/health：监控进程健康，正常返回200；与Key、代理、手册无关。
- GET /api/status：保留旧监控任务列表接口，正常200，返回服务版本和PID。
- GET /api/ai-status：只读AI配置与上次验证证据，不探测网关。分别报告Key是否配置、代理配置、当前是否有正式/测试手册、历史冒烟结果、费用限制关闭等。
- GET /api/version：未发布升级包时200+available=false；/api/download单独404。不再以“无升级包503”混淆监控健康。
- 只记录路径、状态、耗时等HTTP技术日志（http-technical.jsonl）；AI日志只记录匿名请求ID、计数、用量、错误类型/cause、手册版本与哈希，不保存聊天、提示词或生成全文。
- e1b765cf-085a-4ac3-8fd7-a44eeadc0f95：旧日志证实apiAttempted=false，走了请求前context guard，未到手册加载/SDK；不是金额限制、关键词没命中、无手册、网关鉴权。旧代码将context被阻断/零有效消息/没有非占位达人原文三项合并，旧日志没有计数，不能凭6ms还原具体子条件。
- 新版分别显示CONTEXT_EMPTY、CONTEXT_NO_CREATOR、CONTEXT_SOURCE_LIMIT、CONTEXT_WIRE_LIMIT、REQUEST_INPUT_LIMIT、网关401/403/超时等，并带请求ID。传输无响应时“是否已发往网关待查”，不武断称未发送。
- 上下文容量仍为6000字节；先做去重字典编码，再仅省略较早的我方非关键闲聊（有来源索引），不删否定、条件、金额、时间或承诺。完整请求容量32000字节不变，UTF8字节数作保守token上界而非官方计数；输出预留3000token。金额限制关闭不是0预算。
- 保留当前会话的近期原文、可追溯历史与合作摘要；修正“一个消息既陈述偏好又提问，偏好未入摘要”的问题。没有摘要的短会话不是错误；有1条有效达人问题即可测试。
- 推荐与冒烟共用network/shared-transport.cjs，哈希370c912e35064150340e6e4041e2038716ebd32653acf7d9292977761ae84e06。HTTP CONNECT127.0.0.1:10913，TLS校验开启，0自动重试，不发送thinking/cache_control参数。

## 负责人：假对话手动验收（一次）
1. 先在插件设置点“测试连接”，确认服务0.9.53、地址127.0.0.1:8788；健康成功不等于AI鉴权成功。
2. 侧边栏顶部点“假对话人工审核测试（不发送）”，或在设置页点同名链接。该扩展页面有预置假对话，不读取TikTok真实聊天。若AI推荐开关关闭，先在设置启用并保存；自动补位依然阻断。
3. 点一次“AI推荐一次（假对话，不发送）”。只此动作发送现有网关请求，不额外探测。本轮真实达人请求被服务端拒绝，请不要在真实聊天测试。
4. 成功应出现3张卡片，显示“测试：手册未审核”、本地语/英文/中文意思、简短理由、待确认项；技术框显示requestId、HTTP、apiAttempted、上下文计数和容量、实际token、耗时。正文只保留页面内存，技术日志不存正文。
5. 核对多问题（颜色+运费）、否定（不要某颜色）、未知政策没有新承诺。网页里没有发送按钮。语言与业务判断由PH BD审核，Mock不能替代。
6. 确认第2–5步验收后点页面底部“确认第2–5步验收通过（仅放行首批手册1次）”。只有服务里存在本版本fakeFixture=true、apiAttempted=true、success=true的回执才可保存human-test-acceptance.json；没有成功模型回执无法放行。

## 验收后：只生成PH寄样首批一个单元
服务窗口继续开着，另开一个Mac终端运行：

```sh
zsh "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/outputs/仅生成PH寄样首批_120秒.command"
```

此入口必须同时有：单服务部署回执、假对话真实成功记录、负责人验收回执、同一传输哈希；缺一则请求前停止。它不导入/启动全店run.cjs，不清除旧once账本。
范围仍是原PH寄样3案例、13证据、5标准参考，请求hash不变，最大输出2048，超时120秒，最多新增1次、0重试。结果全部待审核，不写正式active指针，剩余157项仍不执行。
输出目录：outputs/PH寄样首批_120秒_待审核_2026-11-05。成功/截断时（隐私安全前提）保存原始生成正文.txt、可读.md、来源与回滚.json、前500字_待负责人检查.md；技术用量另存。
终端打印字数（Unicode字符数，含/不含空白分别列）、实际输入/输出及网关报告缓存用量、耗时、HTTP状态、是否截断、正文路径，并打印前500字。缺少响应则不编造token/字数。失败或截断不自动重试。
执行完成单次入口关闭，账本pilot-120s-attempt.json防重发。负责人确认这章质量后，再另行推进剩余157项；本轮交付不包含该放行。

## 回滚
在新服务终端Ctrl+C停止0.9.53；将安装命令打印备份的loaded-plugin内容复制回Downloads/bd-collector 11，重新加载扩展并刷新页面。按备份服务索引，用原Node从旧工作目录重新启动原服务（若回到0.9.45监控，插件地址也恢复8787）。不要同时开启两个旧/新服务。旧.env未改，本机Chrome数据未清除。新生成稿未激活，回滚不需撤销正式手册。
'''
(W/'outputs/0.9.53_安装验收与首批手册说明.md').write_text(readme)
(P/'使用说明.md').write_text((P/'使用说明.md').read_text().split('\n\n## 0.9.53')[0]+'\n\n## 0.9.53 同步服务与假对话测试\n服务版本同步0.9.53，先运行配套单服务安装命令；监控填写http://127.0.0.1:8788。只从侧边栏顶部“假对话人工审核测试”手动生成一次，不使用真实达人聊天。没有正式手册与关键词未命中不会单独阻断，卡片显示测试：手册未审核。验收回执后仅允许PH寄样首批一单元120秒；剩余157项未放行。\n')
(S/'START_HERE_0.9.53.md').write_text(readme)
# No data/config/credential files in plugin zip; no server zip because local knowledge stays server-side.
zipfile_path=W/'outputs/bd-collector-step1-0.9.53.zip'
with zipfile.ZipFile(zipfile_path,'w',zipfile.ZIP_DEFLATED) as z:
 for p in P.rglob('*'):
  if p.is_file():
   assert p.name!='.env' and 'local-knowledge' not in p.parts and 'node_modules' not in p.parts
   z.write(p,str(Path(P.name)/p.relative_to(P)))
proof=json.loads((S/'gateway-smoke-proof.json').read_text());assert hashlib.sha256((S/'network/shared-transport.cjs').read_bytes()).hexdigest()==proof['transportImplementationHash']
summary={'version':'0.9.53','smoke':'真实调用成功（负责人已执行）','steps2to5':['准备完成','离线通过'],'integrationRuntime':'待负责人普通Mac终端执行替换脚本，尚不能标已接入运行','offlineTests':json.loads((D/'offline-tests.json').read_text())['passed']+json.loads((D/'http-test-results.json').read_text())['passed'],'jsSyntax':json.loads((D/'syntax-results.json').read_text())['passed'],'newPaidCallsThisTurn':0,'fakeDialogue':'待负责人真实测试与内容审核','pilot':'待单服务+假对话真实成功+人工验收回执；未执行','oldBatchCalls':json.loads((W/'work/authorized-handbook-batch-20261104/state.json').read_text())['modelCalls'],'oldBatchUnchanged':True,'remaining157':'锁定，不执行','transportImplementationHash':proof['transportImplementationHash'],'cacheSupportVerified':False}
(D/'交付状态.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(summary,ensure_ascii=False))

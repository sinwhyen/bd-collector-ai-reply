from pathlib import Path
import json,hashlib
r=Path.cwd();p=r/'outputs/bd-collector-step1-0.9.57';s=r/'outputs/BD监控-0.9.57'
audit={'loadedExtensionObserved':'0.9.56','loadedDirectory':'/Users/yunfankuajing/Downloads/bd-collector 11','loadedContentSha256':hashlib.sha256((Path.home()/'Downloads/bd-collector 11/content.js').read_bytes()).hexdigest(),'matchesPrepared0956':(Path.home()/'Downloads/bd-collector 11/content.js').read_bytes()==(r/'outputs/bd-collector-step1-0.9.56/content.js').read_bytes(),'errorRecord':'qualificationTick:1419 corresponds to0.9.55;current source view is0.9.56','listeners8787And8788':'none observed','serverStartInApp':'EPERM on listening port;no model request','realApiCaptureFileFound':False,'historicalSuccessfulRequest':{'serviceVersion':'0.9.54','requestId':'f64fafe9-10d8-4ae7-974b-752df9a0fcb5','httpStatus':200,'inputTokens':1231,'outputTokens':4134,'elapsedMs':21802,'shownEvents':3},'newRealModelCalls':0}
(r/'work/repair-0957/observed-state.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
doc='''# 0.9.57 · AI手动推荐链路与资质后台读取修复

## 查明的事实

Chrome扩展详情显示0.9.56、ID obikhmjbfpepkgdilcfejdkmakjnmblb、加载目录 ~/Downloads/bd-collector 11。该目录content.js与outputs/0.9.56源码哈希一致（6d0c11ef9fe48300e7a39c89a8b5553927b0f9b9c2f1accdffc5927ebe67f389）。错误页旧栈qualificationTick:1419对应0.9.55的console.warn；错误页代码查看器却显示当前0.9.56，所以是历史栈/未刷新的旧页面脚本与当前源码映射不一致的证据，不是磁盘两份0.9.56文件内容不同。仅凭历史错误记录不能断言现在页面仍运行0.9.55。

推荐模块“AI推荐”一直绑定generateAI(true)，侧边栏action=rethink也调用generateAI(true)。这条链路不调用askAI。askAI是批量邀请旧AI开场白入口的占位，不是当前聊天AI推荐的调用函数。本次已移除askAI/chooseAIOpener，批量入口明确提示到推荐模块使用，不再让用户点一个注定失败的AI模板按钮。

真实成功证据：旧0.9.54在2026-11-05 12:52北京时间记录requestId=f64fafe9-10d8-4ae7-974b-752df9a0fcb5，HTTP200，modelReturned=true、success=true，输入1231/输出4134 token，耗时21802ms，3个shown事件。此为历史网关原样usage，不是本轮调用，也不据此推断原生缓存/单价/输出参数是否遵循官方计量。0.9.55只找到一次stage1-preview，无对应stage1-reply生成记录。

检查时8787/8788均无监听者，当前AI没有本地服务可连接。应用环境试启动服务返回listen EPERM，未发送模型请求。需要在普通Mac终端启动下述配套服务；不能将这次启动失败称为网关故障或鉴权失败。

## 本版修复

1. 真实手动链路：generateAI(true) → prepareStage1Preview（原文/脱敏）→ background BD_AI_PREVIEW → 服务端同店检索/预算 → BD_AI_GENERATE → /api/stage1-reply → 既有网关与代理 → 安全检查 → AI卡片及阶段分析。资格查询不是它的前置await，不会阻塞或清掉正在执行的AI预览票据。
2. 每个手动阻断都有原因：未打开正确聊天、AI设置关闭、killSwitch、批量任务中、请求仍进行、旧content script、服务离线、服务版本不一致、HTTP口令/来源错误等。不再只默默return。Console前缀[BD AI]记录各阶段和请求ID/token，不记录聊天。
3. build探针：页面启动打印[BD版本] runtimeVersion与contentBuild=0.9.57-repair-20261105。侧边栏在调用前验证执行页构建，不是本版则提示刷新；页面/侧边栏显示版本，旧页面不能误用新后台链路。
4. 资质使用后台标签页，绝不是已实现的直接接口。background tabs.create(active:false)，整个查询从捕获网址起约14.5秒开始清理、总预算15秒；不会tabs.update激活任何页/窗口。沿用原readDetail/readEcomVideos/saveDetail，只将后台扫描改为允许隐藏详情页，由worker每秒推动解析、轮转滚动销量/合作指标/电商视频。UI缺字段按人工判断，不能假装0或达标。
5. 资质最多一个、两次间隔至少3秒、7天缓存。批量任务中延后；开始批量时取消自动资质查询。打开详情使用当前IM shop_id/shop_region，且只关闭worker创建并匹配的页。详情关页失败不阻断AI。
6. [BD资质]分阶段打印方式、累计耗时、成交/预计发布率/最高播放。超时时给出最后阶段：捕获网址/达人ID、后台页加载、解析字段、滚动加载哪个区块。返回部分数值并标缺失，不停在30秒“查询中”。

## 占位与旧路径审计

| 位置 | 处理 |
|---|---|
| content.js askAI恒返回STAGE1_MANUAL_ONLY | 已移除，推荐模块不经过它 |
| 旧批量chooseAIOpener/aiOpener | 去掉假调用；旧消息明确退役；按钮提示改用当前聊天推荐，不扩大批量AI范围 |
| ai-background BD_AI_REPLY恒失败 | 改为明确旧入口退役；真实入口BD_AI_PREVIEW/GENERATE有实际本地HTTP请求 |
| 服务端STAGE1_MANUAL_ONLY | 重命名AI_MANUAL_REQUIRED，只有manual!=true时拒绝，合法手动请求已用完整Mock链路验证可调用SDK |
| fakeDialogueMode:false | 删除多余配置，不存在fake-only判断 |
| /api/test-acceptance、/api/ai-human-test及旧/ai-reply、/ai-preview | 返回410退役，不作为手动推荐路径 |
| ai-server.js旧AI_PHASE2_LOCKED、reply-pipeline.js旧AI_PHASE3_LOCKED | 保留为历史离线工具的保护；主服务已不加载/实例化这两条旧路径。环境读取独立env-loader.cjs；它们不能截断stage1路由，也没有借修复解除历史批量调用限制 |
| generateAI(false)不调用、manual校验、killSwitch、安全拦截 | 按用户“仅手动、只填入”要求保留，属于有效安全约束，不是占位错误 |

## 接口调研状态

0.9.56已经交付fetch/XHR字段结构抓取工具。本轮在项目及Downloads未找到负责人导出的真实BD接口结构抓取JSON。因此三项指标的真实接口、必需参数、签名机制仍未确认。不能声称已执行直接接口请求，也不会伪造签名。旧30秒警告来自0.9.55前台详情流程；0.9.56实际上暂停自动查询。0.9.57先恢复为上述后台页方案。若TikTok不在隐藏页加载某项，15秒结束时明确标缺失，后台页是否读全仍需真实验收，不能保证所有账号1～3秒完成。

## 安装与启动（必须同时更新插件和服务）

准备目录：outputs/bd-collector-step1-0.9.57/，服务outputs/BD监控-0.9.57/。旧0.9.55/0.9.56均保留。

在普通Mac终端执行：

```sh
"/Users/yunfankuajing/.nvm/versions/node/v24.21.0/bin/node" "/Users/yunfankuajing/Documents/ChatGPT/BD数据采集+AI回复/work/repair-0957/install-single-service.cjs" --install
```

或双击outputs/安装0.9.57修复.command。脚本仅停止已核实目录的旧监控服务，先备份 ~/Downloads/bd-collector 11，启动唯一127.0.0.1:8788服务，使用旧outputs/BD监控-0.9.45/.env，不输出Key。沿用相同model.hzysofti.cn、claude-sonnet-5-5、127.0.0.1:10913 HTTP CONNECT及冒烟传输SHA256=370c912e35064150340e6e4041e2038716ebd32653acf7d9292977761ae84e06，证书验证开启，thinking/cache不启用，自动重试0。安装器不调用模型。

保持终端开启。安装后：
1. chrome://extensions重新加载原BD插件，不卸载重装。
2. 刷新所有已打开的TikTok聊天/详情页，侧边栏关闭重开。只重新加载扩展而不刷新旧页面不足以更新content script。
3. Console确认[BD版本] runtimeVersion=0.9.57、contentBuild=0.9.57-repair-20261105；推荐状态也显示v0.9.57。旧错误记录如要清除可在核对后自行点“全部清除”，本轮没有自动清除证据。
4. 测试连接应看到服务0.9.57。AI离线时明确显示127.0.0.1:8788未连接；监控健康不等于模型已鉴权。

## 真实验收（待负责人执行）

A. 在已识别的真实达人聊天，先看本次发送内容预览，再手动点AI推荐。应依次看到[BD AI]预览完成、向stage1-reply提交、模型返回；卡片标AI、有分析摘要。记录本次真实requestId、input/output token和耗时，不能拿本文的历史或Mock数据替代。填入仍不发送。
B. 打开ornlengfinds对话，等待最多15秒；聊天页不得激活其他页或改变草稿。能读全时显示成交1899、预计发布率96.29%、最高4170；部分缺失就显示人工判断，并展开读取方式=后台标签页。Console可定位缺失卡在哪一阶段。
C. 低成交显示条件不符、缺字段人工判断、缓存内不重开，刷新能重查。后台页失败时仍可立即手动AI推荐。
D. 看板http://127.0.0.1:8788显示该次模型请求；费用仍待账单核对，不保证未知费用封顶。

## 测试与边界

离线62项检查通过（真实前端generateAI函数→background→服务端preview/reply→Mock SDK完整链路9项；详情broker11项；原推荐安全25项、HTTP8项、UI9项）。所有JS语法通过。Mock返回的token不是实际用量。
本轮新真实模型调用0、发送0；旧成功记录仅复用证据。真实后台资质完整性和新版本模型返回均待负责人验收。本轮未在当前Chrome部署，服务监听受限需按上述Mac命令启动。

日志只技术指标、匿名ID和来源编号，不存聊天正文、凭据或生成全文。zip仅插件运行文件和说明，无原始聊天、案例库、.env、密钥或运行日志。0.9.56接口抓取仍默认关闭、工具保留。

## 主要文件与回滚

插件：content.js、ai-background.js、background.js、reply-console.js、sidepanel.js、creator-qualification.js、manifest.json、使用说明.md；新增detail-broker.js。
服务：stage1-service.js、bd-monitor-server.js、human-test-config.json、package.json；新增env-loader.cjs、启动脚本/说明；网络传输未改。
安装器打印outputs/backups/0.9.57安装前_时间戳。Ctrl+C停止新服务，按该目录服务与回滚索引.json恢复旧服务，把loaded-plugin覆盖回原插件目录，重新加载扩展并刷新所有TikTok页。不要卸载。
'''
(r/'outputs/0.9.57_问题诊断与重新加载.md').write_text(doc)
(s/'START_HERE_0.9.57.md').write_text(doc)
f=p/'使用说明.md';f.write_text(doc+'\n\n---\n以下为历史说明，当前AI和资质流程以上文0.9.57为准。\n\n'+f.read_text())

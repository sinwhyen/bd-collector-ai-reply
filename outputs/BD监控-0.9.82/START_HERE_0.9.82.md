# 0.9.82：Haiku / Sonnet 手动双模型

日期：2026-11-12。基于当前安装的0.9.81，旧目录保留。本版代码、离线测试及安装包已准备；未替负责人安装、未重启服务，真实模型调用0次，未开启自动发送。

## 功能

推荐回复模块和侧边栏新增“回复模型”：

- Haiku 4.5（日常回复，默认）：claude-haiku-4-5-20251001。
- Sonnet 5.5（复杂对话）：claude-sonnet-5-5。

选择存入当前浏览器config.aiModel，页面和侧边栏共用。刷新后保留。“AI推荐/AI再想想”都使用当次选择，不暗中换模型；失败最多一次，无自动重试、无Sonnet兜底。负责人可自行选择另一个模型，再手动点击。

后端只接受这两个精确ID。选择切换时清除旧卡片/预览，服务端让旧票据失效；已发出请求无法保证取消计费，但旧返回不会覆盖新模型的卡片。每次预览固定其模型配置，提交时不能另改模型。返回model必须与当次模型精确相等，未开放别名/通配。

现有自动回复如由负责人以后主动开启，会沿用当前选择；本版没有替负责人启动任何任务。既有手动推荐仍只填入，不发送。资质、业务决策、场景、语言、身份与迟到响应保护继续保留。

## 协议与依据

网关GET https://model.hzysofti.cn/api/pricing 的公开目录，两个精确ID都包含 supported_endpoint_types: anthropic。同一返回将 anthropic 定义为 POST /v1/messages。保留现有Anthropic SDK 1.4.0和受保护传输，可直接走现有协议，无需新增Chat Completions路径。

网关文档：https://pye0bn2lo4.apifox.cn 。公开目录只证明网关声明，不证明当前令牌组可用。当前令牌的实际权限与Haiku真实质量均尚未探测。之前Sonnet的model_not_found仍可能由网关渠道造成，不把本次双模型实现说成渠道已恢复。

Haiku官方模型规格：https://platform.claude.com/docs/en/models/haiku-4-5/overview ：200K上下文、64K最大输出。
Sonnet官方规格：https://platform.claude.com/docs/en/build-with-claude/context-windows ：1M上下文、128K最大输出。
应用分别按200000/1000000保护容量，每项单独配置；各请求目前独立设置max_tokens=2400、90秒、maxRetries=0，扣除输出和20000保护余量。网关实际容量未真实验证。Haiku不使用旧的全局1M设置，残余材料仍超容量时明确报错，不发请求。

不开启thinking/effort/cache_control；如网关自行返回缓存用量，只如实记技术字段，不宣称已验证缓存。

## 价格

ai-config.json 的 models 下分别维护两者价格，当前均为null，显示“未知（待当前令牌分组与网关账单核对）”。公开目录虽有基础计费表达式，但当前令牌分组倍率、实际结算仍未核实，不继承旧Sonnet价格、不把model_price:0当免费。

日志每次保留modelId、protocol、token、耗时、技术结果；不写聊天/完整提示/Key。旧历史记录保留原模型及原费用估算；含未知费用的新汇总不把未知当0。

## 安装（由负责人自己执行）

1. 先停止批量/自动回复，等现有AI请求结束。
2. 双击 outputs/安装0.9.82_Haiku与Sonnet双模型.command，保留终端窗口。安装器会备份旧加载目录、启动配套0.9.82服务并更新同一个插件目录。
3. 到chrome://extensions，给原插件点“重新加载”；刷新全部TikTok聊天页并重开侧边栏。不要删除重装，以免丢本机数据。
4. 原加载目录仍为 ~/Downloads/bd-collector 11/；制作目录 outputs/bd-collector-step1-0.9.82/。构建号0.9.82-dual-20261112，服务和插件须同时0.9.82。
5. 推荐回复中可看到“回复模型”，首次默认Haiku。切到Sonnet再刷新，应保持Sonnet。
6. 可先点“本次发送内容预览/准备发送内容预览（不调用模型）”，核对model字段和所选ID一致。
7. 本轮没有授权真实模型验证。待负责人决定真实测试时，再自行手动点AI推荐，核对当前模型、请求ID、token和三张候选。此操作会产生真实模型请求，填入仍不发送。

## 验证结果

双模型专项19项、后台转发专项6项通过，包含默认/两模型链路、独立容量、非法ID、冻结预览、A→B→A、迟到结果、身份校验、失败不兜底、未知费用、保存选择等。

20套受影响业务/代理/上下文回归、14场景检查通过；自动回复导出专项14项通过。真实扩展侧边栏DOM在独立临时Chrome测试，执行页替身，选择框5项通过（两选项、默认、切换、状态、旧返回忽略），无页面异常。未在真实TikTok运行新版。

所有运行JS/CJS通过node --check。受保护模块哈希前后同为370c912e35064150340e6e4041e2038716ebd32653acf7d9292977761ae84e06。旧版基线文件检查未变。详见 work/decision-0982/verification.json、dual-model-results.json、model-background-results.json、archive-results.json、model-ui-results.json、delivery-verification.json。

## 改动文件

服务新增ai-models.js（两ID目录）、model-config.js（独立配置校验）；修改ai-config.json、stage1-settings.json、stage1-materials.js、stage1-service.js、stage1-metrics.js、dashboard.html、bd-monitor-server.js、package.json和Mac启动入口。

插件新增同一ai-models.js；修改content.js（选择/模型栅栏/请求ID传递）、ai-background.js（模型校验/本地选择路由）、reply-console.js（侧边栏选择）、background.js/manifest.json/sidepanel.html（加载）、auto-reply-archive.js（保留模型字段）及说明。原导出功能保留。

0.9.82配套的ph-scenarios.js从当前唯一主数据生成，业务规则未回退。模型配置与样式/发送执行逻辑无关的文件保持原样。API基础地址、Key位置、代理及受保护传输文件不变。

## 回滚

尚未安装时无需回滚。安装器先备份到 outputs/backups/0.9.82安装前_时间/，含loaded-plugin与服务索引。要回滚时停止0.9.82服务，按索引恢复旧加载目录和配套0.9.81服务，再重新加载扩展、刷新页面。不要卸载插件。config.aiModel即使仍存在于本机，旧版不会因该字段新增真实调用；自动回复档案继续留在同一扩展存储。

zip只含插件运行文件和使用说明，不含.env、Key、原始聊天、服务端案例、测试数据或运行日志。没有自动部署。

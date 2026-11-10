# 0.9.49 上下文与独立评估准备版
承接0.9.48，不重新清洗或划分。真实调用/AI自动发送仍关闭。请先看outputs/上下文与独立评估准备_0.9.49/本轮报告.md和案例上下文审阅.html。

当前手册准备入口：node knowledge-tools/manual-pilot.cjs prepare（输出manual-pilot-v2，不再用旧1129token材料）。旧manual-pilot目录是不可混用的基线来源。新增source-context/合作摘要仅本地处理。

评估集最终使用reply-evaluation-v2，v1是冻结前的自动标注草稿。已有manifest重复运行只读取；真实对照前先BD签审金标准/隐私/政策和正式手册，不能看生成结果改标准。独立A/B计划最多28请求，未授权且不属于手册1次。

测试：node knowledge-tools/phase5-test.cjs；相关链路回归：node knowledge-tools/phase3-test.cjs。评分空表需补runStatus(generated/blocked_preflight)、同币种costCurrency等真实记录，未审/未测不能填0充成绩。历史phase4等文件仅作旧证据，优先按本版报告运行相关测试。

预算预留只有离线模拟，真实reserve/execute硬阻断。不得根据测试fixture费率估价，不复制.env/Key/原始聊天到安装包。本轮不部署。

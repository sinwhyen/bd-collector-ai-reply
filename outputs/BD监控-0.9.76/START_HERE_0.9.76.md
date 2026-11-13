# 0.9.76 A01 新人合作意图修复（未安装）

## 原因与证据
截图显示新人主动请求推广合作，资质成交7/最高播放913不符，应该A01。旧代码对 promote/showcase products、affiliate partner 的合作意图识别不足；旧PH话术规则wallet的正则包含裸account，把TikTok account当收款账户，返回24、55、45。按截图语义构造匿名英文样例，在0.9.75复现not_applicable/无场景及该错误卡片序列；这不是读取了真实聊天原文或声称完整复现浏览器现场。

## 修改
- decision-layer.js + 场景库scen-runtime.js：补英文/中文/Taglish的推广合作意图；不把兴趣当接受买样返款。新人初次问候、商品卡在资质不符且无订单/退款历史时也按A01。已有寄样/订单流程不倒退。
- reply-lib.js：PH wallet只认明确电子钱包、银行/付款账户等表达，裸account不再触发。所有话术条目、编号和其他店规则保持一致。可重复补丁work/decision-0976/patch-library.cjs，未来重新生成reply-lib后需应用同等修正。
- stage1-materials.js：A01按开场阶段，标准参考和场景仅A01，不混入退款案例、旧话术和手册。stage1-service.js同步分析场景/阶段；decision-layer额外检查拦截退款、买样和收款候选。
- 版本：插件manifest/content/ai-background/reply-console；服务package/bd-monitor-server/stage1-service同步0.9.76。
- work/scenario-library主生成源及smoke场景同步，未来一键更新不会丢掉A01判断。本次未修改桌面Excel、已确认政策、网络传输或.env。

## 测试
16套离线/Mock测试通过，13个场景更新检查通过，95个运行JS/CJS语法通过。
A01专项19项：英文/中文/Taglish、只问候/商品卡、资质通过/缺失、已有寄样不倒退、其他店隔离、页面updateReply资质刷新实际函数、服务preview→reply Mock完整链路、错误AI候选拦截。该专项2次Mock，真实模型调用0次。
D09/D10/E04、UNKNOWN_REFERENCE、优惠券流程、原53/52跟进卡、AI失败不清空规则卡回归通过。
旧context测试曾要求reply-lib逐字不变，这与本次修复wallet冲突；已替换为结构比较：仅PH wallet正则变化，其余全部数据一致，原53/52行为另行验证。
没有安装，没有重启，没有真实后台验证，没有真实发送。

## 安装（负责人自己操作）
1. 停止正在运行的批量/自动回复任务，等AI请求结束。
2. 双击outputs/安装0.9.76_A01新人合作修复.command，保持终端开启。会备份安装前状态，将插件原加载目录更新为本版，并启用配套0.9.76服务。
3. chrome://extensions → 对现有插件点重新加载。不要删除重装。
4. 刷新所有TikTok聊天标签页，关闭再打开侧边栏。确认页面版本0.9.76，contentBuild=0.9.76-a01-intent-20261110。
5. 回到截图对话，等资质读取结束后点刷新推荐：应显示A01和委婉拒绝/挂橱窗话术，不应出现24电子钱包、55退款已提交。
6. 可选手动点AI推荐（会产生模型调用）：应显示开场/A01，友好回应推广意愿，资质不符按现行政策处理，不提退款。填入不自动发送。

## 运行检查/回滚
制作时只读检查：8788运行0.9.75，安装器允许升级该目录；本轮未替用户停止它。
安装前备份位于outputs/backups/0.9.76安装前_时间，服务与回滚索引记录旧目录。保留0.9.75完整目录及安装脚本；需要回滚时先停止新服务，再运行旧版安装脚本并重新加载插件/刷新页面。
网关、模型和shared-transport.cjs保持原样；未读取、输出或复制Key。

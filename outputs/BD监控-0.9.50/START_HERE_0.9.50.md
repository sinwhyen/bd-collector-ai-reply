# 0.9.50 本地准备版

承接0.9.49，仅更新本轮相关脱敏、否定初筛和离线准备工具。旧目录不覆盖，生产服务器未替换。所有真实模型执行依旧硬阻断。

## 本机离线复现

本机local-knowledge保留来源材料、总结集/评估集和私有追溯，**不包含在zip里**。安装包不能单独重建私人材料，也不应上传这些原始文件。

1. 只读提取两个已核实XLS文字：
   `python3 knowledge-tools/read-biff-text.py <本地主文件.xls> <本地临时主文件.json>`
   第二个文件同理。仅支持此次XLS文字/数字，不读取嵌入图片，不作完整Excel计算器。
2. 生成标准引用：
   `python3 knowledge-tools/standard-references.py local-knowledge/standard-inputs <主文件.xls> <辅文件.xls> <主提取.json> <辅提取.json>`
   校验此次原文件SHA256；源文件改变则停止要求重新审阅，不沿用旧保存日期。
3. `node knowledge-tools/manual-pilot.cjs prepare`：生成v3有限证据请求，仅本地写入，不执行网络。
4. `node knowledge-tools/budget-review.cjs`：4例预算/守恒比较，不启用候选、不提高预算。
5. `node knowledge-tools/first-comparison.cjs`：冻结14例的隐私更正层和首轮3场景A/B草案。需要旁边保留0.9.48作为历史A基线；不得将未审核骨架当作正式手册。
6. `node knowledge-tools/phase6-test.cjs`：本轮针对性离线检查。实际页面→background→服务端传输通过本地桩验证，无外部请求。

输出均受限在本机local-knowledge。ai-events/ai-log技术指标白名单未改变，不把本地审核材料写成日志。

## 关键状态

- 手册：未生成；案例结果全部未知，不能称成功经验。
- 正式手册审核/版本/激活/回滚沿用旧机制，不因准备工具而绕过。
- 三例13条原文和五条标准参考的实际拟发送材料需BD审核；标准模板不是现行政策。
- 调用：手册仅计划1次，能力探测0、自动重试0；尚未授权，不执行。
- A/B：另批最多6次，当前0次；两例仍上下文阻断。
- 价格：旧账单不能证明当前Key分组价格；费用无法可靠估算，无验证过的正金额硬封顶。
- thinking/effort/cache：未经第三方实际验证，继续不传。

## 回滚与部署

本轮不用替换正在运行的服务器。需要测试新代码时先备份服务器目录和本地数据，保留.env在自有服务器，不复制给插件或zip。zip只是代码/工具，部署时不可删除或覆盖私人local-knowledge。回滚插件选回原0.9.49并在扩展页重新加载、刷新TikTok页；不要删除插件重装。服务端恢复旧0.9.49代码，保留原数据和.env。

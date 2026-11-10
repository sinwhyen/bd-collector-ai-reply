# 0.9.48 准备版：先审阅，不调用模型

原0.9.47保留。新增上下文规划、源消息配对与近重复隔离、手册候选/审核工具。真实调用仍硬性阻断，不需要填Key来运行离线测试。

完整审阅包：outputs/手册试生成准备_0.9.48/本轮准备报告.md。优先阅读计划、实际拟发送请求和来源案例；尚无真实生成手册，费用未知。

离线复现顺序：source-pair-audit.cjs → quality-audit.cjs → manual-pilot.cjs prepare → pilot-source-check.cjs → pilot-privacy.cjs → rethink-preview.cjs → phase4-test.cjs，均在knowledge-tools目录。后两项源检查仅在持有原始文件及私有映射的本机运行。

本地材料不在工具zip里，不要覆盖丢失既有local-knowledge。不要直接在生产端口启动新实例抢占原服务。本轮未部署、未安装SDK、未读取或复制.env。

未获得具体店铺/阶段/材料、外部传输、调用次数、价格与预算、是否开始的明确确认前，不调用任何付费接口。配置或审批模板不能解除代码阻断。

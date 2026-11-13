'use strict';
// Only fixed rule codes and explanations: never candidate text or personal data.
const labels={
 QUALIFICATION_INTERNAL_ONLY:'资质核查仅供BD内部使用，不能向达人索要资料或要求等待审核',
 DECISION_NOT_FOLLOWED:'模型未确认遵循当前决策',
 DECISION_MISSING_THANKS:'未识别到感谢表达，请人工核对',
 DECISION_MISSING_ENCOURAGEMENT:'未识别到鼓励表达，请人工核对',
 DECISION_MISSING_REFUSAL:'未识别到当前免费寄样不符合标准的说明',
 DECISION_MISSING_SHOWCASE:'未识别到挂橱窗或视频商品链接的路径',
 DECISION_WRONG_MONTHLY_THRESHOLD:'未识别到月销超过3件的条件，请核对表达',
 DECISION_MISSING_REAPPLY:'未识别到达标后重新申请样品的说明',
 DECISION_CONTRADICTION:'检测到核实资质、选款或承诺寄样等与当前拒样决策冲突的表达',
 A01_WRONG_REFUND_STAGE:'A01不能谈买样返款、收款账户或退款进度',
 DECISION_REJECT_REFUND:'拒样决策中出现退款内容',
 ASKS_BANK_CARD:'不能主动索要银行卡信息'
};
function issue(code){return {rule:code,label:'决策检查',field:'decision',masked:labels[code]||('未通过决策规则：'+code+'，请人工核对；不代表模型已证实内容错误')};}
module.exports={issue};

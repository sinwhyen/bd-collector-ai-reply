'use strict';
// Only fixed rule codes and explanations: never candidate text or personal data.
const routing=require('./scene-routing-v3.js');
const decisions=require('./decision-layer.js');
const workbook=require('./stage1-workbook.js');
const labels={
 V3_FIRST_VIDEO_COUNT:'核对首轮视频数量，每款商品各拍一个视频',
 V3_OBSOLETE_TERMS:'核对旧条款，包括评价奖励、额外视频要求或退款起算时间',
 V3_REFUND_UNCONFIRMED:'核对退款进度，确认前不能表述为已经退款或到账',
 B05_OTHER_COOPERATION_FORBIDDEN:'核对付款顾虑回复，避免另行提供免费寄样或其他合作方式',
 CAMPAIGN_WRONG_WORKFLOW:'当前活动问题不能改成拒样、退款或新人销售门槛',
 CAMPAIGN_REGISTRATION_UNCONFIRMED:'尚未确认注册完成，不能声称已注册成功',
 COOPERATION_TWO_OPTIONS_FORBIDDEN:'不能让达人在买样返款和免费样品之间二选一',
 D09_FREE_SAMPLE_OPTION_FORBIDDEN:'D09只介绍买样返款，不能提供免费样品选项',
 RETAINED_PRODUCT_NOT_AFTERSALES:'询问现有商品用于继续拍视频，不可推断物流售后',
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
// Report a sentence position in the saved candidate, without copying private chat into the queue.
function locations(code,reply,decision){
 const base=issue(code);
 if(code==='V3_FIRST_VIDEO_COUNT')return [{...base,field:'en'}];
 const matches={
  V3_OBSOLETE_TERMS:text=>routing.obsolete({text}),
  B05_OTHER_COOPERATION_FORBIDDEN:decisions.offersOtherCooperation,
  V3_REFUND_UNCONFIRMED:text=>workbook.conflict(text,decision)===code
 }[code];
 if(!matches)return [];
 const found=[];
 for(const field of ['local','en','zh']){
  const text=String(reply[field]||'');
  if(!matches(text))continue;
  const sentences=text.split(/(?:[。！？!?；;\n]+|\.(?!\d))/u).filter(s=>s.trim());
  const index=sentences.findIndex(matches);
  found.push({...base,field,...(index>=0?{sentence:index+1}:{})});
 }
 return found;
}
module.exports={issue,locations};

(function(g){'use strict';
function evaluate(messages,decision={}){
 if(decision.code==='refund_review_ready')return{skip:true,stage:'返款核对',reason:'视频已发布，按当前合作推进'};
 const rows=(messages||[]).filter(m=>m&&['bd','我方','creator','达人'].includes(m.sender||m.role));
 const bd=m=>['bd','我方'].includes(m.sender||m.role),text=m=>String(m.text||'');let end=rows.length-1;while(end>=0&&bd(rows[end]))end--;let start=end;while(start>0&&!bd(rows[start-1]))start--;
 const tail=rows.slice(Math.max(0,start),end+1).map(text).join('\n');
 if(['delivery_support','courtesy_reply'].includes(decision.workflow))return {skip:true,stage:decision.label,reason:'本轮回应当前消息，无需重新审核合作资格'};
 if(decision.workflow==='video_followup_acknowledgement')return{skip:true,stage:'视频跟进',reason:'回应当前视频安排，不重新审核资质'};
 if(decision.workflow==='retained_product_video')return{skip:true,stage:'现有商品视频跟进',reason:'确认现有商品拍摄更多视频，不重新审核资质'};
 if(['campaign_registration','campaign_details','campaign_declined'].includes(decision.workflow))return{skip:true,stage:'活动跟进',reason:'按当前活动问题回复，不重复审核资质'};
 if(decision.code==='polite_close')return{skip:true,stage:'礼貌收尾',reason:'本轮拒样后致谢，无需重新查询资质'};
 const newRequest=/(?:another|new|more|additional|replacement).{0,18}(?:samples?|products?)|(?:request|apply|want|need|interested).{0,24}(?:free )?samples?|(?:can|could).{0,16}(?:send|give).{0,15}samples?|再次申请|追加寄样|再.{0,8}(?:样品|寄样)|申请.{0,8}样品|想要.{0,8}样品|重新.{0,8}(?:合作|条件)|new (?:terms|collaboration)|change.{0,12}(?:terms|commission)/i;
 if(decision.humanReview?.required||newRequest.test(tail))return{skip:false,reason:'新寄样申请或需人工核实'};
 if(decision.renewal?.matched)return{skip:false,reason:'重新邀约，按当前资质判断'};
 if(decision.refundProgress?.matched||decision.code==='refund_processing')return{skip:true,stage:'退款跟进',reason:'已有退款处理或收款核对记录'};
 const clear=/\b(?:not|never|haven't|hasn't|if|once|when|will)\b|如果|还没|尚未|没有|未曾/;
 const positive=(m,pattern)=>text(m).split(/[.!?。！？\n]/).some(s=>pattern.test(s)&&!clear.test(s.toLowerCase()));
 const refund=rows.some(m=>bd(m)&&positive(m,/(?:confirm|verify|check|send|provide).{0,35}(?:gcash|maya|tng|payment account|payment details)|(?:registered|submitted).{0,35}(?:payment|finance|refund)|(?:核对|确认|提供|发给).{0,20}(?:收款|GCash|Maya)|(?:登记|提交).{0,20}(?:退款|财务|收款)/i));
 if(refund)return{skip:true,stage:'退款跟进',reason:'已有收款资料核对或退款处理记录'};
 const fulfilled=rows.some(m=>positive(m,/(?:sample|product|parcel|item|bag).{0,30}(?:has been shipped|was shipped|sent out|delivered)|(?:received|got).{0,18}(?:sample|parcel|product|item|bag)|已(?:经)?(?:寄出|发货|收货)|收到.{0,8}(?:样品|包裹|商品)/i));
 const video=rows.some(m=>bd(m)&&positive(m,/(?:please|kindly|remember|don't forget).{0,35}(?:post|film|shoot|make|send).{0,20}(?:video|ad code)|(?:催|请|提醒).{0,15}(?:拍|发布|发).{0,8}视频|发.{0,8}视频.{0,8}(?:链接|代码)/i));
 if(fulfilled&&video&&decision.freeSample?.matched)return{skip:true,stage:'视频跟进',reason:'已寄出或收货，正在跟进视频'};
 if(decision.promotion?.matched)return{skip:true,stage:'佣金活动跟进',reason:'已进入确认的佣金活动流程'};
 const campaign=rows.some(m=>bd(m)&&positive(m,/(?:register|sign up|join|participate).{0,70}(?:commission (?:promotion|campaign|event)|(?:promotion|campaign|event).{0,15}commission)|commission (?:promotion|campaign|event).{0,70}(?:register|sign up|join)|(?:报名|注册|参加).{0,25}佣金活动|佣金活动.{0,25}(?:报名|注册|参加)/i));
 if(campaign)return{skip:true,stage:'佣金活动跟进',reason:'已发出具体佣金活动报名邀请'};
 return{skip:false,reason:'没有足够的后续合作证据'};
}
g.BDC_FOLLOWUP_QUALIFICATION={evaluate};if(typeof module!=='undefined')module.exports=g.BDC_FOLLOWUP_QUALIFICATION;
})(globalThis);

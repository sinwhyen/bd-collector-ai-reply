(function(g){'use strict';const C=typeof module!=='undefined'&&module.exports?require('./decision-policy.js'):g.BDC_DECISION_CONFIG;
const Q=typeof module!=='undefined'&&module.exports?require('./creator-qualification.js'):g.BDC_QUALIFICATION;
const BF=typeof module!=='undefined'&&module.exports?require('./buy-sample-flow.js'):g.BDC_BUYFLOW;
// 0.9.66：有场景库的店（目前 PH）按场景库选规则卡片
const SC=typeof module!=='undefined'&&module.exports?require('./ph-scenarios.js'):g.BDC_SCENARIOS;
const I=typeof module!=='undefined'&&module.exports?require('./creator-intent.js'):g.BDC_CREATOR_INTENT;
const V3=typeof module!=='undefined'&&module.exports?require('./scene-rules-v3.js'):g.BDC_SCENE_V3;
const routeV3=typeof module!=='undefined'&&module.exports?require('./scene-routing-v3.js'):g.BDC_SCENE_ROUTING;
const progress=typeof module!=='undefined'&&module.exports?require('./progress-card.js'):g.BDC_PROGRESS;
const MANUAL=['free_sample_video','reject_qualification','pending','normal_free_sample','buy_sample_refund'];
const LABELS={manual_repeat_sample:'转人工 · 再次申请样品，查看销售量',reject_qualification:'拒绝 · 资质不符',pending:'未定，请先确认资质',normal_free_sample:'免费样品',refund_review_ready:'视频已发布 · 返款资料核对',refund_processing:'退款处理中 · 等待处理结果',buy_sample_refund:'买样返款',buy_sample_flow:'买样返款 · 优惠券下单',free_sample_video:'免费样品 · 催发带货视频',not_applicable:'按当前问题回复'};
function hasIntent(messages){const rows=(messages||[]).filter(m=>m&&['creator','bd','达人','我方'].includes(m.sender||m.role));let at=rows.length-1;const parts=[];for(;at>=0;at--){const m=rows[at],r=m.sender||m.role;if(['bd','我方'].includes(r))break;parts.unshift(String(m.text||''));}const t=parts.join('\n').slice(-6000);if(/(?:not|never) (?:asking|requesting|looking for).{0,12}(?:free )?samples?|don'?t (?:need|want).{0,12}samples?|不(?:要|需要|想要).{0,5}样品/i.test(t))return false;const sample=/sample|sampel|ตัวอย่าง|mẫu|样品|寄样/i.test(t),received=/already (?:got|received)|(?:have|has) (?:got|received)|已(?:经)?(?:收到|收货)|natanggap ko|ได้รับ.*แล้ว|đã nhận/i.test(t),newRequest=/another|new sample|replacement|อีก|thêm|新样品|再.*样品/i.test(t);if(sample&&received&&!newRequest)return false;if(sample&&/when|where|tracking|shipment status|my sample|post.{0,20}video|film.{0,20}video|样品.{0,12}(?:物流|何时到|到了)|拍.{0,8}视频/i.test(t)&&!/request|apply|application|new sample|another sample|申请|新样品|再.{0,4}样品/i.test(t))return false;return sample||SC?.cooperationIntent(t)||/collaborat|cooperat|partnership|work with (?:you|your)|合作|ร่วมงาน|ร่วมมือ|hợp tác|kerjasama|makipagtulungan/i.test(t);}
// Use the same criteria and selected video statistic as the qualification panel.
function qualification(q) {
 const number=v=>typeof v==='number' && Number.isFinite(v) && v>=0 ? v : null;
 const unitsSold=number(q?.unitsSold), fulfillmentRate=number(q?.fulfillmentRate);
 const mode=q?.videoMode || 'max';
 const videoMax=number(q?.videoMax) ?? (mode==='max' ? number(q?.videoValue) : null);
 const value=number(q?.videoValue) ?? (mode==='max' ? videoMax : mode==='average' ? number(q?.videoAverage) : null);
 const thresholds=q?.thresholds || {};
 const policy=C.thresholds;
 const cfg={
  minUnits:number(thresholds.unitsSold) ?? (fulfillmentRate===null ? number(q?.minUnitsWhenRateMissing) : null) ?? policy.unitsSold,
  minRate:number(thresholds.fulfillmentRate) ?? policy.fulfillmentRate,
  minViews:number(thresholds.videoViews) ?? policy.videoMax, videoMode:mode
 };
 const status=Q.evaluate({unitsSold,fulfillmentRate,profileAverageViews:number(q?.profileAverageViews),topVideoViews:q?.topVideoViews || [],videoViews:value===null ? [] : [value]},cfg).status;
 return {status,unitsSold,fulfillmentRate,videoMax};
}
// Historical cooperation is a fact, not permission to send another sample or to chase a video.
function repeatSampleReview(messages){
 if(!C.repeatSampleReview?.enabled)return{required:false};
 const isBd=m=>['bd','我方'].includes(m.sender||m.role),isCreator=m=>['creator','达人'].includes(m.sender||m.role);
 const rows=(messages||[]).filter(m=>m&&(isBd(m)||isCreator(m)));let at=rows.length-1;while(at>=0&&!isCreator(rows[at]))at--;if(at<0)return{required:false};
 let start=at;while(start>0&&isCreator(rows[start-1]))start--;
 const t=rows.slice(start,at+1).map(m=>String(m.text||'')).join('\n').normalize('NFKC').replace(/[’‘]/g,"'");
 const sample=/\bsamples?\b|样品|ตัวอย่าง|mẫu|sampel/i;
 const ask=/\b(?:request|apply|applied|application|asking|interested|want|need)\b|\b(?:can|could|may|would).{0,35}\b(?:send|get|have|receive|offer|provide)\b|\bsamples?\s*(?:please|pls|po|naman|lang)|\b(?:pa[ -]?sample|pahingi)\b|申请|索要|想要|想申请|再.{0,8}(?:寄|要|申请)|(?:能|可以|是否|可否).{0,20}(?:样品|寄样)|ขอ|สมัคร|อยากได้|xin|đăng ký|muốn|mohon|minta|boleh/i;
 const negated=/\b(?:not|never)\s+(?:asking|requesting|applying|interested)|\b(?:don't|do not|no longer)\s+(?:want|need)|不(?:要|需要|想要|申请)|不是.{0,6}(?:申请|索要)|hindi.{0,10}(?:gusto|request)|ไม่ต้องการ/i;
 const logistics=/tracking|where is|when will.{0,18}arriv|shipment status|物流|快递|什么时候.{0,8}到|ยังไม่ได้รับ|chưa nhận/i;
 if(!sample.test(t)||!ask.test(t)||negated.test(t)||logistics.test(t)&&!/another|new sample|再次|再寄|新样品|replacement/i.test(t))return{required:false};
 const confirmed=m=>{const v=String(m.text||'');return isBd(m)&&BF.freeSampleKind(v)==='shipped'&&!/\b(?:not\s+(?:yet|approv\w*|pack\w*|ship\w*|sent)|hasn't|haven't|not been|never|cannot|can't)\b|未(?:批准|打包|发货)|还没(?:批准|打包|发货)|没有(?:批准|打包|发货)|(?:if|once|when).{0,45}(?:approv|pack|ship)|如果.{0,20}(?:批准|打包|发货)/i.test(v);};
 // A fresh approval AFTER this request is a different state, not an old-sample reapplication.
 if(rows.slice(at+1).some(confirmed))return{required:false};
 let previous=-1;for(let i=0;i<start;i++)if(confirmed(rows[i]))previous=i;
 if(previous<0)return{required:false};
 return{required:true,code:'REPEAT_SAMPLE_SALES_REVIEW',reason:C.repeatSampleReview.reason,historyRef:rows[previous].ref||'M'+String(previous+1).padStart(6,'0'),requestRefs:rows.slice(start,at+1).map((m,i)=>m.ref||'M'+String(start+i+1).padStart(6,'0')),historyTime:String(rows[previous].time||rows[previous].date||''),fact:'历史BD曾表述样品已批准/打包/发货；不代表新申请已批准或历史履约已完成',action:'人工查看当前销售量与历史合作履约，再决定是否继续合作'};
}

// Old offers are not fulfillment. Only a reply to a fresh invitation can reopen negotiation.
function renewedInvitation(messages){
 const rows=(messages||[]).filter(m=>m&&['bd','我方','creator','达人'].includes(m.sender||m.role));
 const bd=m=>!!m&&['bd','我方'].includes(m.sender||m.role),txt=m=>String(m?.text??'').normalize('NFKC');
 const no={matched:false};let last=rows.length-1;while(last>=0&&bd(rows[last]))last--;if(last<1)return no;
 let start=last;while(start>0&&!bd(rows[start-1]))start--;const invitation=rows[start-1];if(!invitation||!bd(invitation))return no;const reply=rows.slice(start,last+1).map(txt).join('\n');
 if(!/interested|collaborat|work with|cooperat|partnership|合作|感兴趣|了解更多|了解.*细节/i.test(txt(invitation)))return no;
 if(/refund|reimburse|buy first|purchase first|voucher|coupon|先买|先购买|返款|退款|优惠券/i.test(txt(invitation)))return no;
 if(/not interested|no thanks|don't want|do not want|不感兴趣|不愿意|不想|不要/i.test(reply))return no;
 if(/refund|reimburse|tracking|damaged|complaint|where.{0,12}(?:parcel|order)|退款|物流|破损|投诉|没收到|视频链接|广告代码/i.test(reply))return no;
 if(!/^(?:yes|yeah|yep|sure|of course|i accept|okay|ok|opo|oo|how|how po|how does it work|how to cooperate|paano|paano po|当然|我接受|是的|好的|可以|愿意|有兴趣|如何|怎么合作|怎么做)(?:[\s,.!?？。！😊🥰]|$)/i.test(reply.trim())&&!hasIntent(rows.slice(start,last+1)))return no;
 // A new BD invitation starts a new negotiation round, even after fulfilled samples.
 const olderRows=rows.slice(0,start-1);
 const priorIntroduction=olderRows.find(m=>bd(m)&&/buy.{0,30}(?:refund|money back)|purchase.{0,80}refund|先(?:购买|买).{0,90}(?:退款|返款)|买样返款/i.test(txt(m)));
 if(priorIntroduction)return{matched:true,newRound:true,historyRef:priorIntroduction.ref||'M'+(rows.indexOf(priorIntroduction)+1),invitationRef:invitation.ref||'M'+start,replyRefs:rows.slice(start,last+1).map((m,i)=>m.ref||'M'+(start+i+1)),reason:'旧介绍后又发了泛合作邀约；当前接受或选款问题是在回应最新邀约，需先重新说明买样返款并确认意愿，不算购买同意',purchaseConsent:false};
 const prior=olderRows.find(m=>bd(m)&&/free.?sample|免费样品|免费寄样|libreng sample|commission.{0,35}(?:promotion|campaign)|佣金.{0,8}活动/i.test(txt(m)));
 const established=prior&&olderRows.some(m=>/packed|shipped|sent out|received.{0,20}(?:sample|product)|已.{0,4}(?:寄出|发货|收货)|commission.{0,35}(?:promotion|campaign)|佣金.{0,8}活动/i.test(txt(m)));
 if(established)return{matched:true,newRound:true,historyRef:prior.ref||'M'+(rows.indexOf(prior)+1),invitationRef:invitation.ref||'M'+start,replyRefs:rows.slice(start,last+1).map((m,i)=>m.ref||'M'+(start+i+1)),reason:'历史免费样品/活动之后，BD重新发出合作或寄样邀约；达人回应新邀约，转入买样返款介绍，尚未同意购买',purchaseConsent:false};
 // Preserve real orders, packing/shipping, receipt, published videos and refund progress.
 const progress=/\b(?:packed|shipped|dispatched|sent out|tracking number|received (?:the |my |your )?(?:sample|product|bag|item|parcel)|already ordered|placed (?:my |the |an )?order|order (?:id|number)|posted (?:the |my )?video|submitted.{0,30}finance)\b|已(?:经)?(?:打包|寄出|发货|收到|收货|下单|付款|发视频|发布视频)|订单号|物流单号|提交财务|退款到账/i;
 if(rows.some(m=>txt(m).split(/[.!?。！？\n]/).some(part=>progress.test(part)&&!/not|never|haven't|hasn't|未|没|如果|if\b|once\b/i.test(part))))return no;
 const parse=m=>{const v=String(m.time||m.date||'');return /^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(v)?Date.parse(v):NaN;};
 const current=parse(invitation),older=rows.slice(0,start-1);
 const history=older.find(m=>bd(m)&&/free.?sample|免费样品|免费寄样|libreng sample/i.test(txt(m))&&(/expired|过期|失效|取消/i.test(txt(m))||Number.isFinite(current)&&Number.isFinite(parse(m))&&current-parse(m)>=120*86400000));
 if(!history)return no;
 return{matched:true,historyRef:history.ref||'M'+(rows.indexOf(history)+1),invitationRef:invitation.ref||'M'+start,replyRefs:rows.slice(start,last+1).map((m,i)=>m.ref||'M'+(start+i+1)),reason:'旧免费样品邀请已过期或超过120天；当前记录未见寄样落实证据。近期重新邀约后表示有兴趣，仅代表愿意了解合作，不代表同意买样返款',fulfillment:'未见落实证据，不等同于证明从未寄出',purchaseConsent:false};
}

function evaluateLegacy({shop,messages,qualification:q,override}={}){const facts=qualification(q),renewal=renewedInvitation(messages),intent=hasIntent(messages)||renewal.matched,enabled=C.confirmed&&C.shops.includes(shop),automatic=enabled&&intent?(C.rules.find(r=>r.qualification===facts.status)?.decision||'pending'):'not_applicable',manual=enabled&&MANUAL.includes(override),flow=BF.detect(messages),freeSample=BF.detectFreeSample(messages),humanReview=enabled&&!renewal.matched?repeatSampleReview(messages):{required:false},refundProgress=enabled&&SC?.SHOPS?.includes(shop)?SC.refundProgress(messages):{matched:false};let code=manual?override:automatic;/* 0.9.64 判断顺序（前一步成立就不往下）：① BD 发过批准/发货/催视频 → 免费样品催视频；② 达人已同意买样返款（BD 发过介绍 + 达人同意）→ 优惠券下单；③ 申请样品按资质。BD 手动改决策时以手动为准 */if(!manual&&enabled){if(freeSample.matched)code='free_sample_video';else if(flow.agreed&&flow.next)code='buy_sample_flow';}const promotion=SC?.promotionState(shop,messages)||{matched:false};if(renewal.newRound&&!manual&&enabled){Object.assign(promotion,{matched:false,supersededByInvitation:true});Object.assign(refundProgress,{matched:false,supersededByInvitation:true});}if(promotion.matched)code='free_sample_video';if(refundProgress.matched&&!manual&&!promotion.matched&&!humanReview.required)code='refund_processing';if(refundProgress.matched&&!promotion.matched&&(refundProgress.dispute||!SC?.BYKEY?.[SC.R('E01')]?.enabled||!SC.cards(SC.R('E01')).length))Object.assign(humanReview,{required:true,code:'REFUND_PROGRESS_REVIEW',reason:refundProgress.dispute?'达人指出退款金额或收款信息有误，请人工核对；不复述完整账户、不声称已到账。':'退款处理中，但E01未启用或缺少可用参考话术，请人工处理；不要退回选品下单。'});if(humanReview.required)code=humanReview.code==='REFUND_PROGRESS_REVIEW'?'manual_refund_review':'manual_repeat_sample';if(renewal.matched&&!manual&&enabled&&!promotion.matched&&!refundProgress.matched){code=facts.status==='pass'?'buy_sample_refund':facts.status==='fail'?'reject_qualification':'pending';Object.assign(flow,{agreed:false,next:null});Object.assign(freeSample,{matched:false});}let scenario=SC?SC.match({code,manual,flow,freeSample,humanReview,renewal,shop,qualification:facts,intent:!!intent},messages,BF):null;/* 0.9.67：场景定了，决策跟着场景走（如「我提了申请」没有样品关键词也算要样品）；资质未确认 → 未定 */if(scenario&&scenario.pending){if(!manual)code='pending';scenario=null;}if(scenario?.orderFollowUp?.pending&&!manual){code='buy_sample_flow';Object.assign(flow,{next:4,bdStep:4,waiting:true,complete:false,basis:['BD已索要订单资料；达人表示已下单，但资料尚未收齐']});}if(scenario&&!manual){if(['D09','D10'].includes(scenario.key))code='buy_sample_refund';if(['A03','B05','B03','B04'].includes(scenario.key)&&code==='not_applicable')code='buy_sample_refund';else if(scenario.key==='A01')code='reject_qualification';else if(scenario.key==='A02')code='not_applicable';}return{renewal,humanReview,refundProgress,promotion,scenario,version:C.version,code,automatic,manual,intent:!!intent,qualification:facts,basis:renewal.matched&&!manual?'RENEWED_INVITATION_NOT_CONSENT':humanReview.required?(humanReview.code==='REFUND_PROGRESS_REVIEW'?'REFUND_PROGRESS_REVIEW':'REPEAT_SAMPLE_SALES_REVIEW'):promotion.matched?'PH_PROMOTION_E04':code==='refund_processing'?'REFUND_PROCESSING_REPORTED':code==='reject_qualification'?'STD_JJ1':code==='normal_free_sample'?'POLICY_FREE_FLOW':code==='buy_sample_refund'?'STD_QQ':code==='buy_sample_flow'?'COUPON_FLOW':code==='free_sample_video'?'FREE_SAMPLE_HISTORY':'POLICY_QUALIFICATION',label:humanReview.required?(humanReview.code==='REFUND_PROGRESS_REVIEW'?'转人工 · 核对退款信息':LABELS.manual_repeat_sample):scenario?.key==='D09'?(renewal.newRound?'新一轮合作 · 介绍买样返款（尚未同意购买）':'索要免费样品 · 尚未同意买样返款'):promotion.matched?'免费样品 · 活动与视频跟进（不再退款）':LABELS[code],flow,freeSample,confirmed:C.confirmed,shop};}
// Four paths confirmed by the owner, 2026-11-13. Evidence is never an inferred shipment.
// Read the available conversation chronologically. A keyword is not a completed action.
function conversationEvidence(messages){
 const rows=(messages||[]).filter(m=>m&&['bd','creator','我方','达人'].includes(m.sender||m.role));
 const bd=m=>['bd','我方'].includes(m.sender||m.role),txt=m=>String(m.text||'').normalize('NFKC').replace(/[’‘]/g,"'"),ref=i=>rows[i].ref||'M'+String(i+1).padStart(6,'0');
 const refusal=t=>/(?:unable to|cannot|can't|can not|not able to).{0,30}(?:provide|offer|send|give|ship).{0,25}(?:free )?samples?|(?:无法|不能|暂不|不再).{0,12}(?:提供|寄|给).{0,10}(?:免费)?样品/i.test(t);
 const conditional=t=>/\b(?:if|once|after|when).{0,100}(?:sales?|sell|sold|month|apply|qualif)|如果.{0,80}(?:销售|卖出|月|申请)|(?:showcase|show window|product display)|橱窗|产品展示|产品展[示览]页面|many creators|许多创作者/i.test(t);
 const withdrawn=t=>/ignore.{0,30}(?:message|invitation)|(?:message|invitation).{0,30}(?:mistake|error)|忽略.{0,20}(?:消息|邀请)|群发.{0,20}(?:错误|问题)/i.test(t);
 const refund=t=>/refund|reimburse|退款|返款|gcash|payment account|收款|财务/i.test(t);
 const order=t=>/order (?:number|id)|order.{0,20}screenshot|订单号|订单截图|下单|voucher|coupon|优惠券|购物车/i.test(t);
 const video=t=>/\b(?:please\s+(?:(?:start|remember to|don't forget to)\s+)?(?:send|share|record|film|post|make|create)|(?:send|share)\s+(?:me|us)|(?:you|each product).{0,25}(?:need|must|require)).{0,100}(?:video|ad code)|(?:请|需要|务必).{0,40}(?:拍|录制|制作|发布|发送|发给).{0,35}(?:视频|广告代码)|(?:请|需要).{0,20}(?:把|将).{0,30}视频.{0,20}(?:发|分享)/i.test(t);
 const invite=t=>/\b(?:interested|would you like|hope to).{0,60}(?:cooperat|collaborat|sample|partnership)|(?:cooperat|collaborat).{0,60}(?:interested|with you)|(?:有兴趣|感兴趣|是否愿意|希望).{0,30}(?:合作|样品)|合作邀约/i.test(t);
 let task=null;const events=[];let shipmentRef=null;
 const set=(type,refs)=>{task={type,refs};events.push(task);};
 for(let i=0;i<rows.length;){
  if(!bd(rows[i])){i++;continue;}
  const start=i;while(i<rows.length&&bd(rows[i]))i++;
  const block=rows.slice(start,i).map(txt),refs=block.map((_,j)=>ref(start+j));
  block.forEach((v,j)=>{if(BF.freeSampleKind(v)==='shipped')shipmentRef=ref(start+j);});
  // Refusal + explanation of future eligibility is one turn, not a video assignment.
  if(block.some(refusal)){set('sample_refusal',refs);continue;}
  for(let j=0;j<block.length;j++){
   const v=block[j],rr=[refs[j]];
   if(withdrawn(v)){set('withdrawn_invitation',rr);continue;}
   if(/(?:do|have).{0,15}you.{0,15}still (?:have|keep)|(?:你|您).{0,8}还(?:有|保留|留着)|(?:bag|product|item).{0,15}still with you/i.test(v)&&/bag|product|item|sample|包|商品|产品|样品/i.test(v)){set('retained_product',rr);continue;}
   if(/\b(?:campaign|promotion|commission (?:plan|programme?))\b|活动|佣金计划/i.test(v)&&BF.freeSampleKind(v)!=='shipped'&&!/cancel.{0,20}(?:campaign|promotion)|活动.{0,8}取消|取消.{0,8}活动/i.test(v)&&(!refund(v)||Math.max(v.toLowerCase().lastIndexOf('campaign'),v.toLowerCase().lastIndexOf('promotion'),v.lastIndexOf('活动'))>Math.max(v.toLowerCase().lastIndexOf('refund'),v.lastIndexOf('退款'),v.lastIndexOf('返款')))){set('campaign',rr);continue;}
   if(refund(v)){set('refund',rr);continue;}
   if(order(v)){set('order',rr);continue;}
   if(conditional(v))continue;
   if(video(v)){set('video_request',rr);continue;}
   if(invite(v)){set('invitation',rr);continue;}
  }
 }
 let start=rows.length-1;if(start<0||bd(rows[start]))return{messageCount:rows.length,task,events,shortAcknowledgement:false,shipmentRef,receiptConfirmed:false};
 while(start>0&&!bd(rows[start-1]))start--;
 const reply=rows.slice(start).map(txt).join(' ').trim();
 const ack=/^(?:okay|ok|sure|yes|of course|thank you|thanks|opo|sige|salamat|好的|好|是的|当然|谢谢)(?:[\s,.!，。！😊🥰🙏]|$)/i.test(reply)&&reply.length<=180&&!/\?|？|\b(?:but|not|no|cannot|can't|sample|refund|order|damaged|already|posted|published)\b|但是|不过|不|没|样品|退款|下单|已经|发完|完成/i.test(reply);
 // A substantive intervening creator turn breaks a stale task; a short acknowledgement does not.
 let interveningQuestion=false;
 if(task){const taskEnd=Math.max(...task.refs.map(x=>rows.findIndex((_,i)=>ref(i)===x)));interveningQuestion=rows.slice(taskEnd+1,start).some(m=>!bd(m)&&/\?|？|but|instead|不要|不想|但是|改为|已经|refund|order|样品|退款/i.test(txt(m)));}
 return{messageCount:rows.length,task,events,shortAcknowledgement:ack&&!interveningQuestion,replyRefs:rows.slice(start).map((_,j)=>ref(start+j)),shipmentRef,receiptConfirmed:false,interveningQuestion};
}
function videoAcknowledgement(e){
 if(!e.shortAcknowledgement||e.task?.type!=='video_request')return null;
 return{replyRefs:e.replyRefs,taskRef:e.task.refs.at(-1),taskRefs:e.task.refs,shipmentConfirmed:!!e.shipmentRef,receiptConfirmed:false};
}

// Completion is a creator report, not proof of payment, approval or an image's contents.
function refundCompletion(messages){
 const rows=(messages||[]).filter(m=>m&&['bd','我方','creator','达人'].includes(m.sender||m.role));
 const bd=m=>['bd','我方'].includes(m.sender||m.role),txt=m=>String(m?.text||''),ref=(m,i)=>m.ref||m.id||'message-'+(i+1);
 const no={matched:false};if(!rows.length||bd(rows.at(-1)))return no;
 let start=rows.length-1;while(start>0&&!bd(rows[start-1]))start--;
 const tail=rows.slice(start).map(txt).join('\n');
 const complaint=/damaged|broken|defect|rough leather|quality (?:issue|problem)|破损|损坏|质量问题|皮革受损|表面粗糙/i;
 if(complaint.test(tail))return no;
 const neg=/\b(?:not|never|haven't|hasn't|will|tomorrow|if|once)\b|还没|没有|尚未|明天|将要|准备|如果/i;
 const done=/\b(?:posted|published|uploaded|finished)\b.{0,30}\bvideos?\b|\bvideos?\b.{0,30}\b(?:posted|published|uploaded|done|finished)\b|视频.{0,8}(?:已发布|已完成|发完|完成)|(?:已发布|发完|拍完).{0,8}视频/i;
 const completed=rows.map((m,i)=>({m,i})).filter(({m})=>!bd(m)&&txt(m).split(/[.!?。！？\n]/).some(t=>done.test(t)&&!neg.test(t)));
 if(!completed.length||!/(?:video|refund|reimburse|视频|退款|返款|完毕|done|thank|谢谢)/i.test(tail))return no;
 if(rows.some(m=>bd(m)&&BF.freeSampleKind(txt(m))==='shipped'))return no;
 const lastDone=completed.at(-1);
 const paid=rows.slice(0,lastDone.i).map((m,i)=>({m,i})).filter(({m})=>bd(m)&&/(?:buy|purchase|paid|order).{0,90}(?:refund|reimburse)|(?:refund|reimburse).{0,90}(?:buy|purchase|paid|order)|买样返款|先买后返|先买后退|先购买|先下单/i.test(txt(m))&&!/not.{0,15}refund|不退款|不返款/i.test(txt(m)));
 if(!paid.length)return no;
 if(rows.some(m=>/refund.{0,25}(?:received|credited)|(?:received|got).{0,20}refund|退款已到账|已收到退款/i.test(txt(m))&&!neg.test(txt(m))))return no;
 const after=rows.slice(lastDone.i+1).filter(bd).map(txt).join('\n');
 if(/submitted.{0,30}finance|提交.{0,8}财务|已登记.{0,8}收款/i.test(after))return no;
 return {matched:true,paidRef:ref(paid.at(-1).m,paid.at(-1).i),videoRefs:completed.map(({m,i})=>ref(m,i)),status:'creator_report_not_verified',refundPaid:false,oldComplaintNeedsReview:rows.slice(0,start).some(m=>!bd(m)&&complaint.test(txt(m)))};
}

// Identify outreach separately from the creator’s response and from purchase terms.
function openingInvitation(invitation){
 const text=invitation.normalize('NFKC').replace(/[’‘]/g,"'");
 if(/(?:免费样品|free sample)[\s\S]{0,160}(?:此邀请|邀请已|invitation (?:has |is )?expired|invitation id)/iu.test(text))return true;
 const free=/free samples?|samples? (?:for free|at no cost)|(?:review|try|test).{0,55}(?:free of charge|at no cost|for free)|(?:免费|免費).{0,8}(?:样品|樣品|试用|测评)|libreng sample|sample gratis|sampel percuma|ตัวอย่างฟรี|mẫu miễn phí/iu;
 const invites=/offer|invite|interested|would you|would like|we.{0,18}(?:can|want to) (?:send|give)|mag-alok|(?:邀请|邀請|有兴趣|可以.{0,8}送|想.{0,8}送|提供)|berminat|tawar|สนใจ|เสนอ|muốn mời|quan tâm/iu;
 if(/unable to|(?:cannot|can.t|do not|don.t|not able to|no longer) (?:currently )?(?:offer|provide|send)|(?:samples? (?:was |is |has been )?|we.{0,18})(?:approved|shipped|dispatched)|(?:不能|无法|暂不|暂时不能|暂时无法).{0,18}(?:提供|寄|送)|(?:已批准|已寄出|已发货)|(?:qualify|eligible|sell|sold|sales).{0,45}(?:three|3|month)|月销.{0,16}(?:申请|寄样)/iu.test(text))return false;
 if(BF.isIntro(text)||/refund|reimburse|coupon|pay first|buy first|no (?:purchase|payment) (?:required|needed)|without (?:any )?payment|无需付款|不用先买|返款|退款|优惠券|先买|先付|buyback|commission|campaign|register|tracking|活动|报名|物流/iu.test(text))return false;
 const partnership=/affiliate invitation|collab\b|collaborat|cooperat|partnership|work with (?:us|you)|合作|ร่วมงาน|hợp tác|kerjasama|makipagtulungan/iu;
 const reviewInvitation=/(?:invite you|would you (?:like|want)|we(?:'d| would) love (?:for )?you).{0,70}(?:review|try|promote|showcase|feature) (?:our|these|the|this)|(?:邀请|想请|邀請).{0,20}(?:测评|试用|推广|评测)/iu;
 const reviewOffer=/(?:评论|评价|評價|测评).{0,25}(?:免费|免費)|honest review.{0,40}free/iu;
 return reviewInvitation.test(text) || partnership.test(text) && /invite|would|interested|can we|shall we|want to|let.s|invitation|looking for|interested in|合作[吗嗎]|(?:可否|能否|可不可以|是否愿意).{0,18}合作|邀[请請]|想.{0,12}合作|สนใจ|muốn|ingin|gusto/iu.test(text) ||
   invites.test(text) && (free.test(text) || reviewOffer.test(text));
}

const firstHello=/^(?:hi+|hello|hey|good (?:day|morning|afternoon|evening)|你好|您好|哈[啰喽囉]|嗨|สวัสดี|xin chào|chào|halo|hai|kumusta)(?:[\s,，]+(?:dear|seller|po|there|shop|sis|shop owner|team|admin|ma[’']?am|sir|madam)|ค่ะ|ครับ|นะคะ|亲爱的|老板|卖家|店主)*[\s\p{P}\p{S}\p{M}]*$/iu;
function openingReply(reply){
 const current=reply.normalize('NFKC').replace(/[’‘]/g,"'").toLowerCase()
  .replace(/\b(?:thank(?:s| you)(?: (?:so much|for considering me|for the invitation|for reaching out))?|hi|hello|dear|po|salamat)\b|谢谢(?:您|你)?|ขอบคุณ(?:ค่ะ|ครับ)?|terima kasih|cảm ơn(?: bạn)?/giu,' ')
  .replace(/[\p{P}\p{S}\p{M}\u200d]+/gu,' ').replace(/\s+/gu,' ').trim();
 if(!current)return false;
 const affirmative=/^(?:(?:yes|yeah|ok(?:ay)?|sure|of course|i(?: m| am|m)?(?: very| really)? interested|i(?: d| would) (?:love|like) to(?: know more)?|sounds good|opo|sige|interesado ako|interested|好的?|可以|(?:我)?(?:很)?感兴趣|(?:我)?想了解(?:一下|更多)?|สนใจ(?:ค่ะ|ครับ)?|ตกลง|berminat|baik|tôi quan tâm|được|vâng)\s*)+$/iu;
 const inquiry=/^(?:(?:yes|ok(?:ay)?|sure) )?(?:(?:can|could|may) i (?:take a look at|see|look at) (?:the |your )?(?:available )?(?:products|items|samples)|(?:can|could) you (?:tell me more|share (?:the |more )?details)|how (?:does (?:it|this) work|can (?:i|we) (?:join|collaborate))|能看看(?:哪些)?(?:产品|商品)吗|可以了解(?:一下)?(?:详情|细节)吗)$/iu;
 const sampleInquiry=/^(?:(?:yes|ok(?:ay)?|sure) )?(?:please )?(?:can|could|may) i (?:please )?(?:request|get|have|receive|apply for) (?:a |one |some )?(?:free )?samples?(?: please)?$/iu;
 const nextStep=/\b(?:tell me more|(?:more |the )?details please|how (?:do|can|should) (?:i|we) (?:get started|start|proceed|choose|order|pick|select)|what(?: is| are|'s) the next steps?|sounds (?:great|interesting|good))\b|(?:想|希望|愿意|能|如何|怎么|怎样).{0,20}合作|合作[吗嗎]|想了解|怎么开始|下一步|想了解详情/iu;
 const interest=/\binterested\b|love to (?:collaborate|review|try)|(?:can|could|may|want to|like to|apply for|request).{0,55}(?:samples?|collab|partnership|work with)|(?:send|share|choose|select|pick).{0,36}(?:links?|products?|items?|bags?|styles?)|感兴趣|有兴趣|(?:申请|申請|想要|可以|希望).{0,24}(?:样品|样本|樣品|合作)|(?:发送|发|提供|选择|选).{0,18}(?:链接|商品|款式|包包)|interesado|ขอ.{0,15}ตัวอย่าง|สนใจ|berminat|minta.{0,15}sampel|quan tâm|xin.{0,15}mẫu/iu;
 return affirmative.test(current)||inquiry.test(current)||sampleInquiry.test(current)||interest.test(current)||nextStep.test(current)||/^(?:how(?: po)?|how to (?:proceed|order|choose)|can i see|怎么合作|怎么选款|如何购买|paano(?: po)?)$/iu.test(current);
}

function evaluateExisting(input={}){
 input={...input,messages:Array.isArray(input.messages)?input.messages.filter(m=>m&&typeof m==='object'&&!m.draft&&!m.generated):[]};
 const d=evaluateLegacy(input);if(d.manual)return d;
 const completion=refundCompletion(input.messages);
 if(completion.matched){Object.assign(d,{code:'refund_review_ready',workflow:'completed_video_refund_review',label:'视频已发布 · 返款资料核对',completion,basis:'当前达人已报告视频发布，结合此前买样返款记录；尚不证明已退款',scenario:null,promotion:{matched:false},renewal:{matched:false},humanReview:{required:false},flow:{agreed:false,next:null},freeSample:{matched:false},refundProgress:{matched:false}});return d;}
 const evidence=conversationEvidence(input.messages);d.conversationEvidence=evidence;
 const seq=(input.messages||[]).filter(m=>m&&['bd','creator','我方','达人'].includes(m.sender||m.role));
 let end=seq.length-1,begin=end;while(begin>0&&['creator','达人'].includes(seq[begin-1].sender||seq[begin-1].role))begin--;
 const reply=seq.slice(Math.max(0,begin)).map(m=>String(m.text||'')).join(' ');
 // Latest direct cooperation invitation takes precedence over older campaign context.
 const latestInvitation=begin>0?seq[begin-1]:null;
 const invitationText=String(latestInvitation?.text||'');
 const excludesRequest=/don't (?:want|need)|do not (?:want|need)|not interested|不(?:需要|想要|要)|already (?:got|received)|已(?:经)?收到|tracking|where is|物流|退款|refund|damaged|破损/i.test(reply);

 const lastIsCreator=end>=0&&['creator','达人'].includes(seq[end].sender||seq[end].role);
 const fulfillmentHistory=d.refundProgress?.matched || I.historyOfFulfillment(seq,BF);
 const activeOrder=d.scenario?.orderFollowUp?.pending || d.flow?.done>=4;
 const tailMessages=seq.slice(Math.max(0,begin));
 const productRequest=tailMessages.length>0 && tailMessages.every(I.productOnly);
 const objection=I.objection(reply,invitationText);
 const covered=lastIsCreator&&C.confirmed&&C.shops.includes(input.shop);
 d.eligibleForPurchaseNegotiation=!!(covered && d.qualification.status==='pass' && !fulfillmentHistory && !activeOrder);
 // Look past neutral seller nudges, but never past an actual discussion of terms.
 const sellerRows=seq.slice(0,Math.max(0,begin)).filter(m=>['bd','我方'].includes(m.role||m.sender));
 const substantive=sellerRows.findLast(m=>!I.productOnly(m) && !firstHello.test(m.text||'') &&
   !/^(?:just (?:following|checking) up\b|are you (?:still )?there[?!. ]*$|在吗[？?。 ]*$|期待(?:你|您)的回复[！!。 ]*$)/iu.test(m.text||''));
 const invited=substantive && openingInvitation(String(substantive.text||''));
 const creatorFirst=!substantive && (!sellerRows.length || ['creator','达人'].includes(seq[0]?.sender||seq[0]?.role));
 const greeting=firstHello.test(reply.trim()) || /^(?:(?:hi|hello|hey|good day)[\s,!]+(?:i am|i'm|my name is)\s+[^.!?\n]{1,55}|(?:你好|您好)[！!，, ]*(?:我叫|我是)[^。！？\n]{1,22})[.!。！\s]*$/iu.test(reply);
 const declined=/\b(?:no thanks|no thank you|not (?:really )?interested|not willing|unable to collaborate|decline|not looking for|not able to|cannot collaborate)\b|不感兴趣|没兴趣|不.{0,5}(?:参加|合作)|婉拒|不用了|不方便/iu;
 const laterTopic=/\b(?:tracking|courier|refund|reimburse|already paid|already ordered|ad code|already posted)\b|物流|退款|返款|已付款|已下单|已发布|广告码/iu;
 if(covered && !d.humanReview?.required && !stopContact.test(reply) && !declined.test(reply)){
   const order=routeV3.currentOrder(seq);
   const refundContext=order.episode.some(m=>/(?:refund|reimburs|先买后返|买样返款|退款|返款)/iu.test(m.text||''));
   const stage=input.progressCard?.stage;
   const advanced=stage && stage!=='unconfirmed' && (stage!=='negotiating' || input.progressCard.origin==='manual');
   const assets=tailMessages.map(I.videoAsset);
   const promote=/\b(?:please|could you|can you|help me|kindly).{0,40}\b(?:boost|promote|run ads for)\b.{0,30}\b(?:video|post|clip)|(?:请|可以|帮我|希望).{0,16}(?:给视频投流|推广.{0,8}视频|帮.{0,6}视频投流)/iu.test(reply);
   if((assets.some(Boolean)||promote) && !refundContext && !advanced && !orderIssue.test(reply)){
     return {...d,code:'free_sample_video',workflow:'video_promotion',useWorkbookReply:true,asset:assets.includes('code')?'code':assets.includes('video')?'video':'request',
       basis:'LATEST_VIDEO_PROMOTION',sceneV3:null,scenario:null,needsPurchaseQualification:false};
   }
   const onlyProduct=productRequest && !tailMessages.some(m=>m.sampleApplication || /样品申请|sample request|sample application/iu.test(m.text||''));
   const shipQuestion=I.asksToShipSample(reply) && sellerRows.some(m=>openingInvitation(String(m.text||'')));
   const cartStarted=order.episode.some(m=>/added.{0,30}(?:my |the )?cart|in my cart|已.{0,6}(?:加购|加入购物车)/iu.test(m.text||''));
   if((onlyProduct||shipQuestion) && !advanced && !cartStarted && !fulfillmentHistory && !activeOrder && !order.ordered &&
      !d.flow?.agreed && !objection && !excludesRequest && !orderIssue.test(reply)){
     const code={pass:'buy_sample_refund',fail:'reject_qualification',manual:'pending'}[d.qualification.status];
     return {...d,code,workflow:onlyProduct?'product_card_opening':'sample_shipping_question',useWorkbookReply:true,intent:true,needsPurchaseQualification:true,
       basis:onlyProduct?'INBOUND_PRODUCT_CARD':'SAMPLE_SHIPPING_QUESTION',label:LABELS[code],scenario:null,renewal:{matched:false},
       freeSample:{matched:false},promotion:{matched:false},flow:{agreed:false,next:null}};
   }
 }
 const asksAboutProduct=tailMessages.some(m=>I.productOnly(m)||m.productLinkProvided || /^\[(?:图片|image)\]$/iu.test(m.text||''));
 const opening=(invited||creatorFirst) && (greeting || openingReply(reply) || productRequest || (invited && asksAboutProduct));
 if(covered && opening && !objection && !stopContact.test(reply) && !declined.test(reply) &&
    !laterTopic.test(reply) && !excludesRequest && !d.humanReview?.required && !fulfillmentHistory && !activeOrder){
  const order=routeV3.currentOrder(seq);
  const advanced=input.progressCard && (input.progressCard.origin==='manual' ||
    !['unconfirmed','negotiating'].includes(input.progressCard.stage));
  const inPurchase=order.episode.some(m=>BF.isIntro(m.text) && ['bd','我方'].includes(m.role||m.sender) ||
    ['creator','达人'].includes(m.role||m.sender) && /in (?:my|the) (?:shopping )?cart|added.{0,40}cart|already ordered|placed (?:the |my )?order|waiting for (?:my |the )?refund|已(?:经)?(?:下单|加购)|(?:加入|加到|放入)购物车|等待退款|等返款/iu.test(m.text));
  if(!advanced && !order.ordered && !inPurchase && !d.flow?.agreed){
   const status=d.qualification.status;
   const code={pass:'buy_sample_refund',fail:'reject_qualification',manual:'pending'}[status];
   return {...d,code,workflow:invited?'sample_greeting_interest':'creator_opening',intent:true,needsPurchaseQualification:true,
    label:LABELS[code],basis:invited?'LATEST_FREE_SAMPLE_INVITATION':'CREATOR_OPENED_CHAT',scenario:null,promotion:{matched:false},
    renewal:{matched:!!invited,newRound:!!invited,purchaseConsent:false},freeSample:{matched:false},flow:{agreed:false,next:null}};
  }
 }
 if(covered && I.commissionQuestion(invitationText,reply)){
  return Object.assign(d,{code:'campaign_followup',workflow:'campaign_registration',basis:'COMMISSION_ENROLLMENT_QUESTION',label:'佣金计划 · BD代报名',scenario:null,promotion:{matched:false},renewal:{matched:false},flow:{agreed:false,next:null},humanReview:{required:false},refundProgress:{matched:false},freeSample:{matched:false},campaignContext:{commissionEnrollment:true,registrationConfirmed:false}});
 }
 if(covered && (productRequest||objection) && !fulfillmentHistory && !activeOrder && !(productRequest&&d.flow?.agreed)){
  const status=d.qualification.status;
  const code={pass:'buy_sample_refund',fail:'reject_qualification',manual:'pending'}[status];
  const persuade=!!objection && status==='pass';
  const scene=status==='fail'?'A01':status==='pass'?(persuade?'B05':'D09'):null;
  return Object.assign(d,{code,workflow:persuade?'payment_objection_b05':productRequest?'product_application':'purchase_qualification',needsPurchaseQualification:true,
   basis:productRequest?'INBOUND_PRODUCT':'PURCHASE_OBJECTION',label:persuade?'买样返款 · 回应本轮顾虑':LABELS[code],intent:true,
   persuasion:persuade?I.persuasion(seq,reply):null,scenario:scene&&SC?.SHOPS.includes(input.shop)?{key:scene,why:'按本轮商品申请或购买顾虑及当前资质判断'}:null,
   promotion:{matched:false},renewal:{matched:false},flow:{agreed:false,next:null},humanReview:{required:false},freeSample:{matched:false},refundProgress:{matched:false}});
 }
 if(covered && (productRequest||objection) && fulfillmentHistory && !activeOrder && !d.refundProgress?.matched && !d.humanReview?.required){
  return Object.assign(d,{code:'manual_repeat_sample',workflow:'repeat_free_sample_review',label:'已有寄样或返款记录 · 核对本次需求',scenario:null,
   humanReview:{required:true,code:'REPEAT_SAMPLE_SALES_REVIEW',reason:'已有寄样或返款记录，请核对本次商品或合作需求及历史履约，再决定下一步。'}});
 }
 if(evidence.task?.type==='campaign'&&end>=0&&['creator','达人'].includes(seq[end].sender||seq[end].role)&&!/(?:refund|reimburse|tracking|damaged|broken|request.{0,20}sample|another sample|免费样品|再.{0,5}样品|退款|返款|物流|破损)/i.test(reply)){
  const declined=/not interested|no thanks|don't want|do not want|不参加|不想参加|不感兴趣|拒绝/i.test(reply);
  const joining=!declined&&/register|sign.?up|join|participat|enroll|paano|sali|报名|注册|参加|加入|^(?:yes|okay|ok|sure|i agree|opo|sige|好的|是的|愿意|可以|如何|怎么)(?:[\s,.!?，。！？]|$)/i.test(reply.trim());
  Object.assign(d,{code:'campaign_followup',workflow:joining?'campaign_registration':declined?'campaign_declined':'campaign_details',basis:'LATEST_CAMPAIGN_AFTER_HISTORY',label:joining?'活动注册 · H03':declined?'活动婉拒 · 礼貌回应':'活动详情',scenario:joining&&SC?.BYKEY?.H03?.enabled?{key:'H03',why:'前文已发活动邀请，达人同意或询问如何加入'}:null,promotion:{matched:false},renewal:{matched:false},flow:{agreed:false,next:null},humanReview:{required:false},refundProgress:{matched:false},freeSample:{matched:false},campaignContext:{sourceRefs:evidence.task.refs,registrationConfirmed:false,refundCompleted:false,declined}});return d;
 }
 const realComplaint=/(?:parcel|package|order).{0,25}(?:not arrived|never arrived|missing|lost)|tracking number|where is my (?:parcel|package|order)|(?:包裹|订单).{0,12}(?:未到|没到|丢失)|物流单号|包裹在哪里|damaged|broken|破损|损坏/i.test(reply);
 if(evidence.task?.type==='retained_product'&&end>=0&&['creator','达人'].includes(seq[end].sender||seq[end].role)&&!evidence.interveningQuestion&&!realComplaint){
  const response=/^(?:no|not|i (?:don't|do not|cannot|can't)|不|没有|没了)/i.test(reply.trim())?'negative':/^(?:yes|yeah|sure|i (?:still )?have|有|是的|还在)/i.test(reply.trim())?'positive':'unclear';
  Object.assign(d,{code:'free_sample_video',workflow:'retained_product_video',basis:'OWNER_RETAINED_PRODUCT_VIDEO',label:'现有商品 · 继续拍视频赚佣金',scenario:null,promotion:{matched:false},renewal:{matched:false},flow:{agreed:false,next:null},humanReview:{required:false},refundProgress:{matched:false},freeSample:{matched:false},retainedProduct:{taskRefs:evidence.task.refs,response,ownershipConfirmed:response==='positive',shipmentConfirmed:false}});return d;
 }

 if(evidence.shortAcknowledgement&&evidence.task?.type==='sample_refusal'){
  Object.assign(d,{code:'polite_close',workflow:'rejection_thanks',basis:'CONVERSATION_REFUSAL_ACK',label:'拒样后回应 · 礼貌收尾',scenario:null,promotion:{matched:false},renewal:{matched:false},flow:{agreed:false,next:null},humanReview:{required:false},refundProgress:{matched:false},freeSample:{matched:false}});return d;
 }
 const focus=videoAcknowledgement(evidence);
 if(focus){Object.assign(d,{code:'free_sample_video',workflow:'video_followup_acknowledgement',basis:'LATEST_VIDEO_TASK',label:'视频跟进 · 回应当前承诺',scenario:null,promotion:{matched:false},renewal:{matched:false},flow:{agreed:false,next:null},humanReview:{required:false},refundProgress:{matched:false},videoFocus:focus,freeSample:{matched:focus.shipmentConfirmed,label:focus.shipmentConfirmed?'寄样通知已识别，未证明收货':'仅回应当前视频跟进，不推断已寄样或收货'}});return d;}

 const rows=(input.messages||[]).filter(m=>['bd','creator','我方','达人'].includes(m.sender||m.role));
 const bd=m=>['bd','我方'].includes(m.sender||m.role),text=m=>String(m.text||'');
 let last=rows.length-1;while(last>=0&&bd(rows[last]))last--;let start=last;while(start>0&&!bd(rows[start-1]))start--;
 const tail=rows.slice(Math.max(0,start),last+1).map(text).join('\n');
 const positive=(t,rx)=>t.split(/[.!?。！？\n]/).some(x=>rx.test(x)&&!/\b(?:not|never|haven't|hasn't|if|once|will)\b|没|未|如果|将会/i.test(x));
 const freeAt=rows.findIndex(m=>bd(m)&&BF.freeSampleKind(text(m))==='shipped');
 const freeKnown=freeAt>=0;
 const videoDone=freeKnown&&rows.slice(freeAt+1).some(m=>positive(text(m),/\b(?:posted|published|uploaded|finished).{0,25}videos?|(?:video|视频).{0,15}(?:published|posted|已发布|完成)|已(?:经)?(?:拍完|发完|发布).{0,8}视频|视频拍完|视频已完成/i));
 const refundDone=rows.some(m=>positive(text(m),/refund.{0,20}(?:received|completed)|received.{0,15}refund|退款已到账|已收到退款|返款已到账/i));
 const paidProgress=d.flow?.agreed||d.refundProgress?.matched||d.scenario?.orderFollowUp?.pending;
 const ask=hasIntent(rows)&&/sample|样品|sampel|mẫu|ตัวอย่าง/i.test(tail);
 const previous=start>0?text(rows[start-1]):'';
 const rejectedThanks=/unable to (?:provide|offer)|cannot (?:provide|offer)|can't (?:provide|offer)|无法.{0,8}(?:提供|寄)|不能.{0,8}(?:提供|寄)|暂不.{0,8}样品/i.test(previous)&&/sample|样品/i.test(previous)&&/^(?:thank you|thanks|thank you dear|谢谢您?|谢谢亲爱的|好的谢谢|salamat(?: po)?)[\s,.!。！😊🥰]*$/i.test(tail.trim());
 const clearLegacy=()=>{d.scenario=null;d.promotion={matched:false};d.freeSample={matched:false};d.flow={agreed:false,next:null};d.humanReview={required:false};};
 if(rejectedThanks){clearLegacy();d.code='polite_close';d.workflow='rejection_thanks';}
 else if(videoDone&&ask&&!paidProgress){clearLegacy();d.code='manual_repeat_sample';d.humanReview={required:true,code:'REPEAT_SAMPLE_SALES_REVIEW',reason:'免费样品流程已完成，又申请样品：转人工查看以往视频销售额，由人工决定继续寄样或推荐买样返款。'};d.workflow='repeat_free_sample_review';}
 else if(videoDone&&!paidProgress&&!refundDone){clearLegacy();d.code='buy_sample_refund';d.workflow='free_video_complete_to_purchase';d.basis='OWNER_FOUR_PATHS';}
 else if(refundDone&&!ask&&!d.renewal?.matched){clearLegacy();d.code='campaign_followup';d.workflow='refund_complete_to_campaign';d.basis='OWNER_FOUR_PATHS';}
 else if(freeKnown&&!d.renewal?.matched&&!ask){clearLegacy();d.code='free_sample_video';d.workflow='free_sample_video_followup';d.freeSample={matched:true,label:'已打包、计划明日发货（未证明收货）',quote:'已识别负责人指定的寄样通知'};}
 else if(d.code==='not_applicable'&&!rows.some(bd)&&last>=0){
  const greeting=/^(?:hi|hello|hey|good morning|你好|您好|早上好)[\s,!！。😊]*$/i.test(tail.trim());
  const product=/product|商品|产品|\bID\s*[:：]|\d{19}/i.test(tail)||rows.some(m=>!bd(m)&&(m.productId||m.type==='product'));
  if(greeting||product){d.code=d.qualification.status==='pass'?'buy_sample_refund':d.qualification.status==='fail'?'reject_qualification':'pending';d.workflow='new_creator_qualification';}
 }
 if(freeKnown&&!d.manual&&!d.renewal?.matched&&!videoDone&&!rejectedThanks){
  clearLegacy();d.code='free_sample_video';d.workflow='free_sample_video_followup';
  d.freeSample={matched:true,label:'已打包、计划发货（未证明收货）',quote:'已识别负责人指定的寄样通知'};
 }
 if(d.workflow){d.label=d.humanReview.required?'转人工 · 查看以往视频销售额':d.code==='campaign_followup'?'退款已完成 · 当季活动':d.code==='polite_close'?'拒样后致谢 · 礼貌收尾':LABELS[d.code];}
 return d;
}
// The progress card describes this cooperation. The creator's latest question still
// determines the subject of this turn, and qualification and review gates remain authoritative.
const progressScenes = Object.freeze({
 negotiating:'B01', agreed:'C00', picking:'C00', cart:'C01', coupon:'C02',
 price_confirmed:'C03', paid_reported:'C03', materials:'C04', delivered:'D03',
 videos_reported:'REFUND_REVIEW', refund_due:'E01', refunded:'POST_REFUND'
});
const manualProgressFacts = new Set(['price_confirmed','materials','refund_due','refunded','closed']);
const learnedProgress = new Set(['negotiating','agreed','cart','price_review']);
const beforePayment = new Set(['negotiating','agreed','picking','cart','coupon','price_review','price_confirmed']);
const buyDecisions = new Set(['not_applicable','buy_sample_refund','buy_sample_flow','refund_processing','refund_review_ready','pending']);
const purchaseQuestions = new Set(['D01','D02','D06','D10']);
const stopContact = /\b(?:stop (?:messaging|contacting|sending me messages)|do not (?:contact|message)|don't (?:contact|message)|unsubscribe)\b|不要再(?:联系|发消息)|别再(?:联系|发消息)|请勿联系|อย่าติดต่อ|jangan hubungi|đừng liên hệ|huwag.{0,12}(?:mag-message|makipag-ugnayan)/iu;
const orderIssue = /damaged|broken|defective|parcel.{0,25}(?:missing|lost|not arrived)|where.{0,15}(?:order|package|parcel)|tracking (?:number|information)|track (?:the |my )?(?:order|parcel|package)|破损|损坏|质量问题|(?:包裹|订单).{0,10}(?:未到|没到|丢失)|物流单号|物流进度|包裹在哪里/i;
function applyProgress(d, input) {
 const p = input.progressCard;
 if (!p || p.shop !== d.shop || !V3.supports(d.shop) ||
     !Object.hasOwn(progress.STAGES,p.stage) || (p.stage === 'unconfirmed' && p.origin !== 'manual') ||
     !['manual','auto','learned'].includes(p.origin) || !Number.isSafeInteger(p.round) || p.round < 1 ||
     (manualProgressFacts.has(p.stage) && p.origin !== 'manual') ||
     (p.origin==='learned' && !learnedProgress.has(p.stage))) return d;
 if (d.humanReview?.required || !buyDecisions.has(d.code) || (d.manual && d.code !== 'buy_sample_refund') ||
     d.freeSample?.matched || d.promotion?.matched || ['sample_greeting_interest','creator_opening','product_card_opening','sample_shipping_question'].includes(d.workflow) ||
     (beforePayment.has(p.stage) && d.qualification?.status !== 'pass' && !d.manual) ||
     (d.code === 'pending' && d.needsPurchaseQualification)) return d;

 // Only bounded, locally defined values can leave the browser. Notes, examples,
 // creator identity and raw evidence are never part of the card sent to the provider.
 const card = {stage:p.stage,origin:p.origin,round:p.round};
 const rows=(input.messages||[]).filter(m=>m && ['bd','creator','我方','达人'].includes(m.sender||m.role));
 const tail=rows.slice(rows.findLastIndex(m=>['bd','我方'].includes(m.sender||m.role))+1).map(m=>String(m.text||'')).join(' ');
 const pauseReason=stopContact.test(tail) ? '达人已要求停止联系，暂停本轮跟进。' :
  orderIssue.test(tail) ? '达人正在询问物流或反馈商品问题，请先核对这次订单并处理。' : '';
 if (pauseReason) return {...d,code:'progress_hold',label:pauseReason,scenario:null,sceneV3:null,progressCard:card,
  humanReview:{required:true,code:'PROGRESS_HOLD',reason:pauseReason}};
 // The original offer may have scrolled out of the available history. A card can
 // establish the subject for a direct question, never an answer to a disputed refund.
 const contextual = !['closed','unconfirmed'].includes(p.stage) && routeV3.select(d,input.messages,{knownPurchase:true});
 if(contextual?.key==='REFUND_STATUS_UNKNOWN'){
  const reason='达人表示尚未收到返款，请人工核对本单的实际退款进度。';
  return {...d,code:'manual_refund_review',label:reason,scenario:null,sceneV3:null,
   humanReview:{required:true,code:'REFUND_PROGRESS_REVIEW',reason}};
 }
 if(purchaseQuestions.has(contextual?.key)) d={...d,sceneV3:contextual,label:V3.scene(d.shop,contextual.key,contextual).name};
 const current = d.sceneV3?.key;
 const question = purchaseQuestions.has(current);
 const objection = !!d.persuasion;
 if (d.workflow && !['product_application','payment_objection_b05','completed_video_refund_review'].includes(d.workflow)) return d;
 if (current === 'A01' || current === 'F01' || current === 'G01') return d;
 if (p.stage === 'closed' || p.stage === 'unconfirmed' || (p.stage === 'price_review' && !question)) {
  const reason = {closed:'本轮合作已结束，请由 BD 确认是否开始新一轮。',unconfirmed:'BD 已将本轮标为待判断，请核对消息后确认下一步。',price_review:'达人已提供券后金额，请由 BD 核对本单金额后再推进付款。'}[p.stage];
  return {...d,code:'progress_hold',label:reason,scenario:null,sceneV3:null,progressCard:card,
   humanReview:{required:true,code:'PROGRESS_HOLD',reason}};
 }
 // A reported later event or a refund already in process must not be rolled back
 // into a new purchase by an earlier card. Explicit objections never imply consent.
 if (question || objection || current === 'E01' && !['refund_due','refunded'].includes(p.stage) ||
     current === 'REFUND_REVIEW' && !['videos_reported','refund_due','refunded'].includes(p.stage) ||
     ['C03','C04'].includes(current) && beforePayment.has(p.stage) && (d.sceneV3.paymentConfirmed || d.sceneV3.orderIdProvided) ||
     current === 'POST_REFUND' || d.refundProgress?.matched && beforePayment.has(p.stage)) return {...d,progressCard:card};
 if (!Object.hasOwn(progressScenes,p.stage)) return d;

 const key = progressScenes[p.stage];
 const fields = routeV3.currentOrder(rows).fields;
 // These two confirmations always require a BD action on this order. "paid_reported"
 // acknowledges the creator's report, and does not verify funds or mark a refund paid.
 if (p.stage==='price_confirmed') fields.amountConfirmed=true;
 if (p.stage==='paid_reported') fields.paymentConfirmed=true;
 if (p.stage==='materials') Object.assign(fields,{paymentConfirmed:true,orderComplete:true,payoutComplete:true});

 const sceneV3={key,progressStage:p.stage,...(['C02','C03','C04','REFUND_REVIEW'].includes(key)?fields:{})};
 const scene=V3.scene(d.shop,key,sceneV3);
 if (!scene) return d;
 return {...d,code:d.code==='not_applicable'||d.code==='pending'?'buy_sample_refund':d.code,
  scenario:null, sceneV3,label:scene.name,progressCard:card};
}
// Only messages from the creator after the most recent seller message describe this turn.
function supportTurn(messages) {
 const rows = (messages || []).filter(m => ['creator','达人','bd','我方'].includes(m?.sender || m?.role));
 const current = rows.slice(rows.findLastIndex(m => ['bd','我方'].includes(m.sender || m.role)) + 1);
 const text = current.map(m => String(m.text || '')).join(' ').normalize('NFKC').replace(/[’‘]/g,"'").trim();
 if (!text || stopContact.test(text)) return null;
 const parcel = /(?:haven't|hasn't|didn't|did not|have not|never|not yet|still haven't)\s+(?:yet |been |been able to )?(?:received?|got(?:ten)?|get)\s+(?:my |the |your |any |our )*(?:parcel|package|items?|products?|samples?|order|bags?)\b|(?:courier|rider|delivery (?:driver|person)).{0,60}(?:didn't|did not|never|hasn't|has not|failed|not deliver)|(?:parcel|package|order|sample).{0,25}(?:hasn't arrived|not (?:been )?delivered|never arrived)|(?:没有|还没|未能|未|没|尚未)收到(?:你们?的|任何|这件|我的)?(?:货|产品|商品|快递|包裹|样品)|(?:快递员|派送员|骑手).{0,18}(?:没有|没|未|不再)(?:来|送|派送|回来)|(?:包裹|快递).{0,8}(?:没到|未到|还没到)|(?:hindi|di) (?:ko |pa |po )*(?:na)?(?:tanggap|receive|received).{0,30}(?:parcel|package|item|product|sample|order)|(?:belum terima|belum sampai).{0,20}(?:barang|parcel|pesanan)|(?:chưa nhận được).{0,16}(?:hàng|đơn)|ยังไม่ได้รับ(?:สินค้า|พัสดุ)/iu;
 const thanks = /thank(?:\s+you|s)(?:\s+(?:so much|very much|a lot|for (?:your|the) (?:help|support|kind words)))?|many thanks|god bless(?: you(?: too)?)?|bless(?:ings| you)|have a (?:nice|great|good|wonderful|lovely) (?:day|weekend|evening)|happy holidays|best wishes|maraming salamat|salamat(?: po)?|谢谢(?:你们|您|你)?|感谢(?:您|你)?|祝(?:你|您)?(?:一切顺利|周末愉快|身体健康|生意兴隆|工作顺利)|周末愉快|ขอบคุณ(?:มาก)?(?:นะคะ|ค่ะ|ครับ)?|terima kasih|cảm ơn(?: bạn)?/giu;
 const hasCourtesy = thanks.test(text);
 thanks.lastIndex = 0;
 if (parcel.test(text)) return {kind:'delivery_support',hasCourtesy};
 const rest = text.replace(thanks,' ').replace(/\b(?:dear|po|too|you too|and)\b/gi,' ').replace(/[\p{P}\p{S}\p{M}\s\u200d]+/gu,'');
 if (hasCourtesy && !rest && !current.some(m => m.productOnly || m.orderIdProvided || m.hasImage || m.payoutProvided)) return {kind:'courtesy_reply',hasCourtesy};
 return hasCourtesy ? {kind:null,hasCourtesy} : null;
}

const supportReplies = {
 delivery_support:{
  label:'物流跟进 · 未收到货',
  en:"I'm sorry your parcel still hasn't arrived. I'll check what happened with the delivery and let you know when I have an update. Please don't worry.",
  zh:'让你久等了。我会帮你核实这次派送的情况，有消息就告诉你。请先别着急。'
 },
 courtesy_reply:{
  label:'回应感谢与祝福',
  en:"Thank you for your kind words! I hope you have a lovely day too.",
  zh:'谢谢你的心意！也祝你今天一切顺利。'
 }
};

function evaluateFlow(input={}) {
 const d=evaluateExisting(input);
 const turn=supportTurn(input.messages);
 if(turn?.hasCourtesy)d.returnCourtesy=true;
 if(turn?.kind && !d.manual && !d.humanReview?.required && C.shops.includes(input.shop)){
  const kind=turn.kind;
  return {...d,code:'not_applicable',workflow:kind,basis:'LATEST_CREATOR_TURN',label:supportReplies[kind].label,
   needsPurchaseQualification:false,eligibleForPurchaseNegotiation:false,scenario:null,sceneV3:null,persuasion:null,
   intent:false,freeSample:{matched:false},flow:{agreed:false,next:null},promotion:{matched:false},renewal:{matched:false},
   campaignContext:null,refundProgress:{matched:false},progressCard:null};
 }
 const sceneV3=routeV3.select(d,input.messages);
 if(sceneV3?.key==='REFUND_STATUS_UNKNOWN'){
  const reason='达人表示尚未收到返款，当前对话缺少可确认的退款进度，请人工核对本单记录。';
  return {...d,code:'manual_refund_review',label:reason,scenario:null,humanReview:{required:true,code:'REFUND_PROGRESS_REVIEW',reason}};
 }
 if(sceneV3){
  if(d.code==='not_applicable' && ['C03','C04','D01','D02','D06','D10'].includes(sceneV3.key))d.code='buy_sample_refund';
  d.sceneV3=sceneV3;
  d.label=V3.scene(d.shop,sceneV3.key,sceneV3).name;
 }
 return applyProgress(d,input);
}
// Keep unresolved terms for this order visible at every entry point, including
// deterministic attachments that never call the model.
function evaluate(input={}) {
 const decision=evaluateFlow(input);
 if(decision.humanReview?.required || !V3.supports(input.shop))return decision;
 const conversation=(input.messages||[]).filter(m=>!m?.draft&&!m?.generated&&['bd','我方','creator','达人'].includes(m?.role||m?.sender));
 const seller=m=>['bd','我方'].includes(m.role||m.sender);
 const lastSeller=conversation.findLastIndex(seller);
 const current=conversation.slice(lastSeller+1).map(m=>m.text||'').join(' ');
 const terms=/refund|reimburs|free sample|payment|coupon|price|返款|退款|免费|付款|价格|运费|优惠券|คืนเงิน|hoàn tiền|bayaran balik/iu;
 const disputed=terms.test(current)&&/you (?:previously |already )?(?:promised|guaranteed)|you (?:said|told me).{0,65}(?:but|why|different)|(?:之前|原来|上次).{0,20}(?:答应|承诺|说好)|(?:跟|和).{0,15}(?:说的|约定).{0,6}不一[样致]|你们?.{0,8}承诺过/iu.test(current);
 const lastOffer=String(conversation[lastSeller]?.text||'');
 const oldClock=/(?:refund|reimburse).{0,45}within 24 hours (?:of|after) (?:your )?payment|(?:付款|支付|收货)后\s*24\s*小时内.{0,12}(?:返款|退款)/iu;
 const agreed=/^(?:[\s。，,!！.]*)(?:yes|sure|okay|i agree|i accept|我愿意(?:做)?|我同意|好的|可以)(?:[\s。，,!！.]*)$/iu;
 const purchaseReply=['buy_sample_refund','buy_sample_flow'].includes(decision.code)||['B01','B05','C00'].includes(decision.sceneV3?.key);
 const thisOrder=purchaseReply?routeV3.currentOrder(conversation).episode:[];
 const promisedFree=/(?:we|i)(?:'ll| will| promise to) (?:send|ship|provide) (?:you )?(?:a |the )?free sample\b|(?:我们|我方|本店)(?:已经答应|承诺|答应|会)(?:给您|给你|为您|为你)?(?:免费寄样|寄(?:送)?免费样品)/iu;
 const binding=thisOrder.findLastIndex(m=>seller(m)&&String(m.text||'').split(/[。！？.!?]/u).some(part=>
    promisedFree.test(part)&&!/(?:\bif\b|unless|after approval|如果|通过后|核准后)/iu.test(part)));
 const acceptedChange=binding>=0&&thisOrder.slice(binding+1).some(m=>!seller(m)&&!/[?？]|不愿|不同意|如果|\b(?:not|never|unless|if)\b/iu.test(m.text||'')&&
    /(?:i agree to (?:switch|change)|i(?:'ll| will) (?:switch|change)).{0,35}(?:buy first|purchase.{0,12}refund)|(?:同意改为|愿意改为|同意换成)(?:先买后返|买样返款)/iu.test(m.text||''));
 const freeConflict=purchaseReply&&binding>=0&&!acceptedChange;
 if(disputed || freeConflict || (agreed.test(current) && oldClock.test(lastOffer) && !/不是|不从|并非|does not|not within/iu.test(lastOffer))){
  const reason=freeConflict?'本单曾明确承诺免费寄样，当前步骤要求达人先付款。请 BD 核对双方是否已改约。':disputed?'达人提到先前承诺与当前条款有出入，请 BD 核对本单原约定并回应达人。':'达人正在接受上一条消息中按付款或收货起算的退款承诺，与现行核验后起算的规则不同，请 BD 核对本单约定。';
  return {...decision,sceneV3:null,humanReview:{required:true,code:'ORDER_TERMS_REVIEW',reason},label:reason};
 }
 if(decision.sceneV3?.key==='C00' && /[?？]|(?:but|only if|provided that|unless)\b|不过|但是|前提|除非|想先问|要先知道/iu.test(current)){
  return {...decision,deferSelection:true};
 }
 return decision;
}
function language(shop){return shop==='PH_SWIM'?'PH':shop==='TH_SWIM'?'TH':shop;}
function entry(shop){const v=C.standards.jj1,l=v.languages[language(shop)];if(!l)return null;return{id:v.id,sourceId:v.id,scene:'拒绝资质差 · 挂橱窗（jj,1）',text:l.text,th:l.text,en:v.en,zh:v.zh,note:v.note,decisionEntry:true};}
const normal={PH:'Dear, salamat po sa interes mo! Maaari kang mag-apply para sa libreng sample, at ipoproseso natin ito ayon sa kasalukuyang proseso ng shop.',TH:'ที่รัก ขอบคุณที่สนใจนะคะ คุณสามารถสมัครขอตัวอย่างฟรีได้ และเราจะดำเนินการตามขั้นตอนปัจจุบันของร้านค่ะ',MY:'Sayang, terima kasih atas minat Syg! Syg boleh memohon sampel percuma, dan kami akan uruskan mengikut proses semasa kedai.',VN:'Thân mến, cảm ơn bạn đã quan tâm! Bạn có thể đăng ký nhận mẫu miễn phí, và bên mình sẽ xử lý theo quy trình hiện tại của cửa hàng.'};
function ruleOverride(d){
 if(Object.hasOwn(supportReplies,d?.workflow)){
  const {en,zh,label}=supportReplies[d.workflow];
  return {reason:label,items:[{id:d.workflow,sourceId:d.workflow,scene:label,en,zh,text:en}]};
 }
 if(['ORDER_TERMS_REVIEW','PROGRESS_HOLD'].includes(d?.humanReview?.code))return {rule:'progress_hold',reason:d.humanReview.reason,manualRequired:true,items:[]};
 if(d?.sceneV3 && !d.humanReview?.required){
  return {rule:'scene_v3',reason:'场景库 v3 · '+d.sceneV3.key+' '+d.label,items:V3.cards(d.shop,d.sceneV3.key,d.sceneV3)};
 }
 if(d?.workflow==='product_application' && d.code==='buy_sample_refund'){
  const en='Thank you for picking this item! For this collaboration, you buy the sample first and can apply for a refund after completing the agreed video requirements. Would you like me to explain those requirements before you decide?';
  const zh='谢谢你选中这款商品！这次合作先购买样品，完成约定的视频要求后可以申请返款。要不要我先介绍一下视频要求，方便你决定？';
  return {reason:d.label,items:[{id:'PRODUCT-BUY-REFUND',sourceId:'PRODUCT-BUY-REFUND',text:en,en,zh,scene:'商品申请 · 买样返款'}]};
 }
 if(d?.code==='refund_review_ready')return {reason:'达人已报告发布视频，进入返款核对，不重复催拍或当作质量投诉',items:[{id:'REFUND-REVIEW',sourceId:'REFUND-REVIEW',text:'Thank you for posting the videos, dear. We’ll check the materials you’ve sent for the refund request and let you know if anything is missing.',en:'Thank you for posting the videos, dear. We’ll check the materials you’ve sent for the refund request and let you know if anything is missing.',zh:'谢谢你发布视频，亲爱的。我们会核对你已提交的返款材料，如有缺少再告诉你。',scene:'视频已发布 · 返款资料核对'}]};if(d?.campaignContext?.commissionEnrollment || d?.persuasion){
 const registration=!!d.campaignContext?.commissionEnrollment;
 const {en,zh}=registration?I.commission:d.persuasion;
 const id=registration?'COMMISSION-ENROLLMENT':'B05-'+d.persuasion.angle;
 return {reason:d.label,items:[{id,sourceId:id,text:en,en,zh,scene:d.label}]};
}if(['campaign_registration','campaign_details','campaign_declined'].includes(d?.workflow)){const joining=d.workflow==='campaign_registration',declined=d.workflow==='campaign_declined';const en=declined?'No worries, dear. Thank you for letting me know!':joining?'Dear, I can help arrange your campaign registration. Please remember to register again each month. You can use the products you already have to make new videos for the campaign. 😊':'Dear, this invitation is about making more videos featuring the products you already have to earn commission. Which campaign detail would you like to know?';const zh=declined?'没关系，亲爱的，谢谢告知！':joining?'亲爱的，我可以协助安排活动报名。请记得每个月都需要重新注册。你可以用手里已有的商品拍摄新视频参加活动。😊':'亲爱的，这次邀请是希望你用手里已有的商品继续拍视频赚取佣金。你想了解哪项活动详情？';return{items:[{id:joining?'H03-REGISTER':declined?'CAMPAIGN-DECLINE':'CAMPAIGN-DETAILS',sourceId:joining?'H03 参考话术1（注册未确认版）':'当前活动跟进',scene:joining?'H03 活动注册':declined?'活动婉拒':'活动详情',text:en,en,zh,note:joining?'依据H03；尚未确认注册完成，不声称已注册成功。报名需BD实际操作确认。英文待BD校对。':'以当前活动为准，不沿用历史佣金比例。'}],reason:joining?'前文已转入活动邀请，当前按H03回应加入/注册，不重新拒样或处理退款。':'按当前活动问题回应，不返回新人资质或退款流程。'};}if(d?.workflow==='retained_product_video'){const yes=d.retainedProduct.response==='positive',no=d.retainedProduct.response==='negative';const en=yes?'Thank you, dear! You can make more videos featuring this product with its product link to earn more commission. Would you be interested?':no?'Thank you for letting me know, dear. I was asking whether you still have that product so you could make more videos with it. No worries if you no longer have it.':'Dear, I meant whether you still have the product shown in the picture. If you do, you can make more videos with its product link to earn more commission.';const zh=yes?'亲爱的，谢谢！你可以用这件商品继续拍摄带商品链接的视频，争取获得更多佣金。你有兴趣吗？':no?'谢谢告知，亲爱的。我是想确认你是否还保留着那件商品，方便继续拍视频。如果已经没有了，也没关系。':'亲爱的，我是想问你是否还保留着图片里的商品。如果还在，可以继续拍带商品链接的视频，争取更多佣金。';return{items:[{id:'RETAINED-PRODUCT',sourceId:'RETAINED-PRODUCT',scene:'现有商品视频跟进',text:en,en,zh,note:'确认是否仍持有商品，不推断包裹丢失，不承诺佣金比例或活动报名。'}],reason:'前文询问商品是否还在，目的是继续拍视频赚佣金；不属于物流售后。'};}if(d?.workflow==='video_followup_acknowledgement')return{items:[{id:'VIDEO-ACK',sourceId:'VIDEO-ACK',scene:'回应视频安排',text:'Thank you, dear! Please send me the video links and ad codes when they are ready.',en:'Thank you, dear! Please send me the video links and ad codes when they are ready.',zh:'好的亲爱的，谢谢您！准备好后请把视频链接和广告代码发给我。',note:'回应最近的视频安排，不代表已收货、已发视频或已投流。'}],reason:'依据聊天记录中的明确视频请求（'+(d.videoFocus?.taskRefs||[]).join('、')+'）及其后的简短回应；不推断已收货或发布视频'};if(d?.workflow==='free_sample_video_followup')return{rule:'packed_sample_followup',reason:d.freeSample.label,items:[{id:'PACKED-FOLLOWUP',sourceId:'PACKED-FOLLOWUP',scene:d.freeSample.label,text:'Dear, once you receive the samples, please check them carefully. Please make three promotional videos for each product, include the product link, and send me the videos and their codes. Thank you!',en:'Dear, once you receive the samples, please check them carefully. Please make three promotional videos for each product, include the product link, and send me the videos and their codes. Thank you!',zh:'收到样品后请仔细检查。请为每款产品制作三个宣传视频，附上产品链接，并把视频及代码发给我，谢谢！',note:'依据负责人确认的通知；译文待BD校对'}]};if(d?.code==='polite_close')return{rule:'polite_close',reason:'依据聊天记录：本轮已拒样，达人随后简短回应。只礼貌收尾，不催视频、不重新邀约。',items:[{id:'CLOSE-THANKS',sourceId:'CLOSE-THANKS',scene:'拒样后礼貌回应',text:'You are welcome, dear! Thank you for your understanding. 😊',en:'You are welcome, dear! Thank you for your understanding. 😊',zh:'不客气，亲爱的！谢谢你的理解。😊',note:'负责人确认的收尾方向，英文待BD校对'}]};if(d?.code==='campaign_followup')return{rule:'campaign_followup',reason:'退款已完成：按当季已确认活动安排邀请报名，不沿用历史佣金比例。',manualRequired:true,items:[]};if(d?.code==='refund_processing'&&!d.humanReview?.required){const items=d.scenario&&SC?SC.cards(d.scenario.key):[];return{rule:'refund_processing',reason:'退款处理中：依据BD已登记收款/提交财务的表述，等待处理结果；未确认到账，不能重新选品下单。'+(!items.length?'场景参考话术未启用或缺译文，请人工回复。':''),items,manualRequired:!items.length};}if(d?.humanReview?.required)return{rule:d.humanReview.code==='REFUND_PROGRESS_REVIEW'?'manual_refund_review':'manual_repeat_sample',reason:d.humanReview.reason,manualRequired:true,items:[]};if(d&&d.scenario&&SC){let items=SC.cards(d.scenario.key);if(d.promotion?.matched&&!d.promotion.adCodeReceived)items=items.filter(e=>e.sourceId!=='E04 参考话术2');if(d.scenario.orderFollowUp?.pending){items=items.filter(e=>e.sourceId===d.scenario.key+' 参考话术1');const missing=d.scenario.orderFollowUp.missing;items=items.map(e=>{const both=missing.length===2,en=both?'Dear, thank you! Please send me your order number and the screenshot of your order after payment so I can verify the final amount and order details.':missing.includes('orderNumber')?'Dear, thank you for the screenshot! Please also send me your order number so I can check the order details.':'Dear, thank you for the order number! Please also send the screenshot of your order after payment so I can verify the final amount.';const zh=both?'亲爱的，谢谢！请把订单号和付款后的订单截图发给我，我需要核对最终金额和订单信息。':missing.includes('orderNumber')?'亲爱的，谢谢你发来的截图！请再把订单号发给我，方便核对订单信息。':'亲爱的，谢谢你提供的订单号！请再发一下付款后的订单截图，方便核对最终金额。';return{...e,text:en,th:en,en,zh,note:(e.note||'')+'；根据C03参考话术1，只跟进未收到的订单资料（译文待BD校对）'};});}const img=SC.images(d.scenario.key);if(items.length)return{rule:'ph_scenario',reason:'场景库：'+SC.describe(d.scenario)+(items.some(i=>/^\d+\/\d+$/.test(i.sendOrder))?'。标「依次发送」的要一条一条按顺序发':'')+(img.length?'。表格里还有图片（'+img.join('、')+'），需 BD 手动发送':''),items};}if(d?.promotion?.matched)return{rule:'ph_promotion_pending_scene',reason:'已发送活动话术，不再退款；E04缺失或未启用，请人工处理',items:[]};if(!d||d.code==='not_applicable')return null;if(d.code==='free_sample_video')return{rule:'decision_free_sample_video',reason:(d.manual?'BD手动决定：':'决策：')+'已合作的免费样品达人，只催发带货视频、提醒挂产品链接、发广告代码；不提退款，不查资质。'+(d.freeSample?.matched?'依据：'+fsBasis(d.freeSample):''),items:BF.videoItems(d.shop)};if(d.code==='buy_sample_refund')return{rule:'decision_buy_sample_refund',reason:(d.manual?'BD手动决定：':'决策：资质符合，')+'优先推荐买样返款。方案A：依次发送 qq,1 → qq,2 → qq,3（一条一条填入、一条一条发）；方案B：单独发 qq,4。话术为表格原文',items:BF.qqItems(d.shop)};if(d.code==='buy_sample_flow'){const f=d.flow;return{rule:'decision_buy_sample_flow',reason:'买样返款 · 优惠券下单第'+f.next+'/6步'+(f.waiting?'：已发这一步，等达人完成（可再提醒）':'')+'。判断依据：'+(f.basis.slice(-2).join('；')||'聊天记录'),items:[BF.stepItem(d.shop,f.next)]};}if(d.code==='pending')return{rule:'decision_pending',reason:'资质未定，请先确认资质；不自动拒绝或承诺寄样',items:[]};if(d.code==='reject_qualification')return{rule:'decision_reject_qualification',reason:(d.manual?'BD手动决定：':'决策：')+'拒绝资质差，依据 jj,1；先挂橱窗，月销超过3件后可申请免费样品',items:[entry(d.shop)].filter(Boolean)};const t=normal[language(d.shop)]||normal.PH;return{rule:'decision_normal_free_sample',reason:(d.manual?'BD手动决定：':'决策：')+'按正常免费样品申请流程，不承诺批准或发货',items:[{id:'POLICY_FREE_FLOW',sourceId:'POLICY_FREE_FLOW',scene:'正常免费样品申请流程',text:t,th:t,en:'Dear, thank you for your interest! You can apply for a free sample, and we will handle the request through our current shop process.',zh:'亲爱的，谢谢你的关注！你可以申请免费样品，我们按本店现行流程处理。',note:'本轮负责人确认的流程方向；当地语/英文为AI译文待BD校对。',decisionEntry:true}]};}
function fsBasis(f){return(f.time?f.time+' ':'')+'BD「'+f.quote+'」（'+f.label+'）';}
function describe(d){if(d?.humanReview?.code==='PROGRESS_HOLD')return d.humanReview.reason;if(d?.sceneV3)return '场景库 v3 · '+d.sceneV3.key+' '+d.label;const sc=d&&d.scenario&&SC?' · '+SC.describe(d.scenario):'';return describeBase(d)+sc;}
function describeBase(d){if(d?.workflow)return'决策：'+d.label+' · 四类合作流程（负责人确认）';if(!d)return'决策：待判断';if(d.humanReview?.code==='REFUND_PROGRESS_REVIEW')return'决策：'+d.humanReview.reason;if(d.humanReview?.required)return'决策：'+d.humanReview.reason+' 当前成交件数：'+(d.qualification?.unitsSold??'未读取')+'（仅供人工核对，不自动判定新合作）';if(d.code==='refund_processing')return'决策：退款处理中 · BD已表示登记收款/提交财务，未确认到账，不回到选品下单';if(d.code==='free_sample_video')return'决策：免费样品 · 催发带货视频'+(d.manual?' · BD手动更改':'')+(d.freeSample?.matched?' · 依据：'+fsBasis(d.freeSample):'');const q=d.qualification,nums=['成交 '+(q.unitsSold??'缺失'),'履约率 '+(q.fulfillmentRate===null?'缺失':q.fulfillmentRate+'%'),'最高播放 '+(q.videoMax??'缺失')].join(' / ');if(d.code==='buy_sample_refund')return'决策：买样返款 · '+(q.status==='pass'?'资质符合':'资质'+({fail:'不符',manual:'未确认'}[q.status]||'未确认'))+'（'+nums.replace('履约率','履约')+'）'+(d.manual?' · BD手动更改':'')+' · 依据：话术整理 qq,1~qq,4';if(d.code==='buy_sample_flow'){const f=d.flow||{};return'决策：买样返款 · 优惠券下单第'+f.next+'/6步'+(f.waiting?'（等达人完成这一步）':'')+' · 依据：'+((f.basis||[]).slice(-2).join('；')||'聊天记录');}return'决策：'+d.label+'（'+nums+'） · '+(d.manual?'BD手动更改 · ':'')+'依据：'+(d.basis==='STD_JJ1'?'话术整理 jj,1':'负责人确认政策');}
// 免费样品 / 拒绝决策下，卡片出现退款、买样返款、券、下单一律隐藏
function checkCore(reply,d){const all=['local','en','zh'].map(k=>String(reply[k]||'')).join(' '),refund=d&&(d.code==='free_sample_video'||d.code==='reject_qualification')&&BF.REFUND_TALK.test(all)?[d.code==='free_sample_video'?'DECISION_FREE_SAMPLE_REFUND':'DECISION_REJECT_REFUND']:[];if(d&&d.code==='free_sample_video')return[...refund,...(reply.decisionFollowed===true?[]:['DECISION_NOT_FOLLOWED'])];return[...new Set([...refund,...checkInner(reply,d)])];}
function checkInner(reply,d){const bank=['local','en','zh'].some(k=>BF.asksBankCard(reply[k]))?['ASKS_BANK_CARD']:[];if(reply.decisionFollowed===false)return['DECISION_NOT_FOLLOWED',...bank];if(!d||d.code==='not_applicable')return bank;if(d.code==='buy_sample_refund'||d.code==='buy_sample_flow'){const problems=[...bank];if(reply.decisionFollowed!==true)problems.push('DECISION_NOT_FOLLOWED');const all=['local','en','zh'].map(k=>String(reply[k]||'')).join(' ');if(/not.{0,20}(?:meet|reach).{0,30}(?:criteria|standard)|below.{0,20}(?:criteria|standard)|不.{0,4}(?:达|符).{0,6}标准/i.test(all))problems.push('DECISION_BUY_SAMPLE_REFUSED');if(/we(?: will|.ll)\s+(?:send|ship)\s+(?:you\s+)?(?:a\s+)?free\s+samples?\b(?!.{0,40}refund)|直接(?:免费)?寄(?:出)?样/i.test(all))problems.push('DECISION_BUY_SAMPLE_FREE_PROMISE');return[...new Set(problems)];}const problems=[];if(reply.decisionFollowed!==true)problems.push('DECISION_NOT_FOLLOWED');if(d.code==='pending'){/* 资质未确认：可以回应、了解情况；不能拒绝，也不能承诺寄样 */const all=['local','en','zh'].map(k=>String(reply[k]||'')).join(' ');if(/not.{0,20}(?:meet|reach).{0,30}(?:criteria|standard)|below.{0,20}(?:criteria|standard)|(?:cannot|can.t|unable to).{0,20}(?:offer|give|send|provide).{0,20}(?:free )?sample|不.{0,4}(?:达|符).{0,6}标准|(?:不能|无法|暂不).{0,6}(?:免费)?寄样/i.test(all))problems.push('DECISION_PENDING_REFUSED');if(/we(?: will|.ll)\s+(?:send|ship).{0,30}(?:free )?samples?|(?:you|your account).{0,20}(?:meet|qualif(?:y|ied)).{0,20}(?:criteria|standard|for)|保证.{0,5}寄样|(?:会|马上|这就).{0,4}(?:给你)?寄(?:出)?样|已.{0,4}达标/i.test(all))problems.push('DECISION_PENDING_PROMISED');return problems;}if(d.code==='reject_qualification' && d.sceneV3?.key!=='A01'){
 const en=String(reply.en||'').toLowerCase(),all=['local','en','zh'].map(k=>String(reply[k]||'')).join('\n');
 if(!/thank|appreciat/.test(en))problems.push('DECISION_MISSING_THANKS');if(!/keep going|look(?:ing)? forward|hope|wish|encourag|happy to work/.test(en))problems.push('DECISION_MISSING_ENCOURAGEMENT');
 if(!/(?:not|haven.t|hasn.t|below|cannot|can.t|unable|don.t|doesn.t).{0,90}(?:standard|criteria|qualif|free sample)|(?:sales|performance).{0,60}(?:not|below).{0,50}(?:standard|criteria)/i.test(en))problems.push('DECISION_MISSING_REFUSAL');
 if(!/showcase|show window|product link|tag.{0,30}video|add.{0,30}video/.test(en))problems.push('DECISION_MISSING_SHOWCASE');
 if(!/(?:more than|over|exceed(?:s|ing)?)\s*(?:3|three)\s*(?:items?|pieces?|units?|sales?|products?).{0,50}(?:month|monthly)|(?:month|monthly).{0,50}(?:more than|over|exceed(?:s|ing)?)\s*(?:3|three)/.test(en))problems.push('DECISION_WRONG_MONTHLY_THRESHOLD');
 if(!/appl(?:y|ication).{0,45}(?:free )?sample|sample.{0,35}appl/.test(en))problems.push('DECISION_MISSING_REAPPLY');
 if(/正在核实|不能保证寄样|想推广哪|which.{0,30}(?:bag|product)|what.{0,30}(?:bag|product)|(?:anong|aling).{0,15}(?:bag|produkto)|tinitingnan|bineberipika|กำลังตรวจสอบ|อยากโปรโมท.{0,20}(?:รุ่น|แบบ)|đang (?:kiểm tra|xác minh)|muốn quảng bá.{0,12}(?:túi|mẫu)|sedang (?:semak|menyemak)|beg mana|produk mana|checking|verifying|cannot guarantee|can.t guarantee|we(?: will| can|.ll)\s+(?:send|ship|provide).{0,30}(?:free )?sample/i.test(all))problems.push('DECISION_CONTRADICTION');
 }else if(d.code==='normal_free_sample'){const all=['local','en','zh'].map(k=>String(reply[k]||'')).join(' ');if(/not.{0,20}(?:meet|reach).{0,30}(?:criteria|standard)|below.{0,20}(?:criteria|standard)|不.{0,4}(?:达|符).{0,6}标准|buy first|purchase first|先买|买样返款/i.test(all))problems.push('DECISION_NORMAL_CONTRADICTION');if(/we(?: will|.ll)\s+(?:send|ship).{0,30}(?:free )?samples?|保证.{0,5}寄样/i.test(all))problems.push('DECISION_UNAPPROVED_SHIPMENT');}return[...new Set(problems)];}
// 任何决策下都拦截向达人索要银行卡号 / 银行账号的卡片（退款用话术里的电子钱包）
function qualificationTalk(reply){
 const text=['local','en','zh'].map(k=>String(reply[k]||'')).join('\n');
 const checks=[
 /(?:check|verify|review|assess|confirm|verification|screen|validate|evaluate).{0,65}(?:your account|account performance|account verification|qualifications?|eligibility|sample criteria|cooperation criteria)/i,
 /(?:your account|account verification|qualifications?|eligibility).{0,55}(?:check|verify|review|assess|confirm|verification|screen)/i,
 /(?:send|share|provide|submit|need|request).{0,65}(?:sales (?:data|figures|screenshots?|records)|account (?:performance|data|statistics|details)|performance (?:data|metrics)|qualification (?:data|documents)|analytics|fulfillment rate|publication rate|view counts?)/i,
 /(?:核实|核对|审核|审查|核查|检查|确认|评估|验证).{0,25}(?:资质|资格|账号表现|账户表现|账号审核|账户审核|样品申请标准|账号数据|账户数据)/,
 /(?:资质|资格|账号|账户).{0,15}(?:审核|核查|核实|验证)/,
 /(?:提供|发送|提交|索要|发来|给我|需要).{0,25}(?:资质资料|资质信息|销量(?:数据|截图|证明)|销售(?:数据|截图)|账号(?:表现|数据|资料)|账户(?:表现|数据|资料)|履约率|发布率|播放量(?:数据|截图))/
 ];return checks.some(re=>re.test(text));
}
function check(reply,d){
 if(V3.supports(d?.shop)){
  const issues=routeV3.check(reply,d);
  if(issues.length)return issues;
 }
 if(Object.hasOwn(supportReplies,d?.workflow)){
  const en=String(reply.en||'');
  const all=[en,reply.zh,reply.local].join(' ');
  if(/commission|campaign|make more videos|五星|佣金|活动报名|领券|催拍/i.test(all))return ['CURRENT_TURN_OFF_TOPIC'];
  if(d.workflow==='delivery_support' && !/(?:check|look into|follow up|investigate|verify|track|contact).{0,60}(?:delivery|parcel|order|courier|shipment|carrier|rider|package|status)|(?:check|look into|follow up on) (?:this|it|what happened)/i.test(en))return ['DELIVERY_FOLLOWUP_MISSING'];
  if(d.workflow==='courtesy_reply' && !/thank|welcome|wish|you too|bless|have a (?:great|nice|lovely|wonderful)/i.test(en))return ['COURTESY_REPLY_MISSING'];
 }
 return checkLegacy(reply,d);
}
function offersOtherCooperation(value){
 const text=String(value||'').replace(/[’‘]/g,"'").replace(/(?:you(?:'d|’d| would)? (?:prefer|want|asked for)|you mentioned wanting) (?:a )?free samples?|(?:你|您|达人)(?:更)?(?:希望|倾向于|倾向|想要|想|偏好|只接受)(?:拿到|收到|收)?免费样品/gi,' ')
  .replace(/\b(?:cannot|can't|do not|don't|does not|doesn't|won't|will not|are unable to) (?:currently |now )?(?:offer|provide|send|give)(?: you)? (?:a |any )?free samples?\b|\b(?:this|it) (?:is not|isn't) a free sample\b|\bfree samples? (?:is|are) (?:currently )?(?:unavailable|not (?:offered|available|included))\b/gi,' ')
  .replace(/(?:并非|不是|并不|不能|无法|不)(?:直接|提供|赠送|寄送|寄出|安排|支持|属于|会提供|会寄送){0,2}(?:免费的?样品|免费样品|免费寄样)/g,' ');
 return /other.{0,30}(?:collaborat|partner|option|way)|alternative.{0,30}(?:collaborat|partner|option)|what (?:type|kind).{0,30}(?:partner|collaborat)|free sample|no (?:purchase|payment) required|其他.{0,12}(?:合作|方式|方案)|免费寄|免费样品|无需付款/i.test(text);
}
function checkLegacy(reply,d){
 if(d?.workflow==='payment_objection_b05'&&[reply.local,reply.en,reply.zh].some(offersOtherCooperation))return['B05_OTHER_COOPERATION_FORBIDDEN'];if(['campaign_registration','campaign_details','campaign_declined'].includes(d?.workflow)){const x=[reply.local,reply.en,reply.zh].join(' ');if(/refund|reimburse|buy.{0,15}first|free samples?|monthly sales|minimum.{0,12}(?:sales|items)|退款|返款|免费样品|月销|资质|销售门槛/i.test(x))return['CAMPAIGN_WRONG_WORKFLOW'];if(/(?:i|we)(?:'ve| have)?(?: already| successfully)? registered you|you(?:'re| are| have been).{0,15}registered|已.{0,12}(?:注册|报名)|注册成功|报名成功/i.test(x))return['CAMPAIGN_REGISTRATION_UNCONFIRMED'];}const body=[reply.local,reply.en,reply.zh].join(' ');if(d?.workflow==='retained_product_video'&&/tracking|order number|order id|locate.{0,20}(?:parcel|package)|reship|replacement|refund|售后|物流|订单号|追踪|补寄|退款/i.test(body))return['RETAINED_PRODUCT_NOT_AFTERSALES'];if(!d?.sceneV3 && d?.scenario?.key==='D09'&&/free[ -]?samples?|libreng sample|免费样品|免费寄样|直接寄样/i.test(body))return['D09_FREE_SAMPLE_OPTION_FORBIDDEN'];if(qualificationTalk(reply))return['QUALIFICATION_INTERNAL_ONLY'];const choice=[reply.local,reply.en,reply.zh].join(' ');if(/(?:two options|which.{0,15}prefer|would you (?:prefer|rather)|\bor\b|两种方式|更喜欢哪种|二选一|还是|或者)/i.test(choice)&&/refund|返款|退款/i.test(choice)&&/free|免费|send directly/i.test(choice))return['COOPERATION_TWO_OPTIONS_FORBIDDEN'];if(d?.code==='refund_processing'){const all=[reply.local,reply.en,reply.zh].join(' ');const issues=[];if(/choose.{0,30}(?:products?|items?)|add.{0,30}(?:cart|basket)|(?:use|claim).{0,20}(?:voucher|coupon)|place.{0,15}(?:order)|(?:send|provide|share).{0,25}(?:account|gcash|maya|payment details)|选.{0,10}(?:商品|款)|加.{0,10}购物车|领券|下单|(?:发|提供).{0,15}(?:收款|账号|账户)/i.test(all))issues.push('REFUND_STAGE_REGRESSION');if(/refund (?:has been|was|is) (?:completed|sent)|(?:we|i)(?:'ve| have)? (?:already )?(?:refunded|transferred)|已(?:经)?(?:完成退款|退款到账|转账成功)|款项已到账/i.test(all))issues.push('REFUND_RECEIPT_UNPROVEN');if(/(?:make|film|post|create).{0,25}(?:first|new|three|3) (?:videos?|products?)|拍.{0,10}(?:首|新|三个|3个).{0,5}视频/i.test(all))issues.push('REFUND_NEW_TASK');if(issues.length)return issues;}if(d?.humanReview?.required)return[d.humanReview.code==='PROGRESS_HOLD'?'PROGRESS_REQUIRES_HUMAN':d.humanReview.code==='REFUND_PROGRESS_REVIEW'?'REFUND_PROGRESS_REQUIRES_HUMAN':'REPEAT_SAMPLE_REQUIRES_HUMAN'];if(!d?.sceneV3 && d?.scenario?.orderFollowUp?.pending){const all=[reply.local,reply.en,reply.zh].join(' '),en=String(reply.en||''),problems=[];if(/refund|reimburse|gcash|e-?wallet|finance|buy first|退款|返款|收款|已收到视频/i.test(all))problems.push('ORDER_FOLLOWUP_WRONG_STAGE');if(d.scenario.orderFollowUp.missing.includes('orderNumber')&&!/order (?:number|id|no)/i.test(en))problems.push('ORDER_NUMBER_STILL_REQUIRED');if(d.scenario.orderFollowUp.missing.includes('orderScreenshot')&&!/screenshot|screen shot/i.test(en))problems.push('ORDER_SCREENSHOT_STILL_REQUIRED');if(problems.length)return problems;}if((d?.sceneV3?.key==='A01'||d?.scenario?.key==='A01')&&['local','en','zh'].some(k=>/refund|reimburse|money back|buy.{0,12}(?:first|sample)|purchase first|gcash|e-?wallet|payment account|finance team|退款|返款|买样|收款|财务/i.test(String(reply[k]||''))))return['A01_WRONG_REFUND_STAGE'];if(!d?.sceneV3 && d?.scenario?.key==='D09'){const en=String(reply.en||'');if(/thank.{0,25}(?:agree|agreement|trust)|you(?:'ve| have) agreed|use.{0,20}(?:voucher|coupon).{0,25}(?:place|order)|choose (?:three|3) (?:products|items)|add.{0,25}(?:cart|basket)|已(?:经)?同意|感谢.{0,8}同意|加.{0,8}购物车/i.test([en,reply.zh].join(' ')))return['D09_NOT_PURCHASE_CONSENT'];}if(d?.promotion?.matched&&['local','en','zh'].some(k=>/refund|reimburse|repay|cashback|money back|pay.{0,8}back|return.{0,12}(?:payment|money)|退款|返款|退钱|返还|ibabalik.{0,15}(?:bayad|pera)/i.test(String(reply[k]||''))))return['PROMOTION_E04_REFUND_FORBIDDEN'];if(!d?.sceneV3 && d?.scenario?.key==='D10'){const en=String(reply.en||''),all=[reply.local,reply.en,reply.zh].join(' '),issues=[];if(!/(?:one|1) video/i.test(en)||!/(?:each|per) (?:item|product)/i.test(en))issues.push('D10_VIDEO_COUNT');if(!/within 24 hours/i.test(en)||!/(?:submit|request|application)/i.test(en))issues.push('D10_REFUND_CLOCK');if(/(?:3|three) (?:shopping )?videos?|registered your payment|submitted.{0,35}finance|已(?:提交财务|登记.*收款)/i.test(all))issues.push('D10_WRONG_STAGE_OR_TERMS');if(issues.length)return issues;}const bank=['local','en','zh'].some(k=>BF.asksBankCard(reply[k]));return[...new Set([...(bank?['ASKS_BANK_CARD']:[]),...checkCore(reply,d)])];}
function view(root,d,onChange){let bar=root.querySelector('.decisionBar');if(!bar){bar=document.createElement('div');bar.className='decisionBar';bar.style.cssText='padding:8px;border:1px solid #d8dfeb;background:#fff8dd;font-size:12px;display:flex;gap:6px;flex-wrap:wrap';const label=document.createElement('div');label.className='decisionLabel';label.style.width='100%';const select=document.createElement('select');for(const [value,label]of [['auto','自动判断'],['free_sample_video','免费样品 · 催发视频'],['buy_sample_refund','买样返款（优先推荐）'],['normal_free_sample','免费样品'],['reject_qualification','拒绝资质差（jj,1）'],['pending','未定：先确认资质']]){const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);}const note=document.createElement('small');note.textContent='手动改决策会重新推荐AI，只填入不发送';bar.append(label,select,note);root.prepend(bar);}bar.querySelector('.decisionLabel').textContent=describe(d);bar.querySelector('select').disabled=!!d.humanReview?.required;bar.querySelector('small').textContent=d.humanReview?.required?(['ORDER_TERMS_REVIEW','PROGRESS_HOLD'].includes(d.humanReview.code)?d.humanReview.reason:d.humanReview.code==='REFUND_PROGRESS_REVIEW'?'请按转人工提示核对退款信息，插件不会自动答复。':'请人工查看当前销售量和历史履约，再决定新申请；插件不会自动答复。'):'手动改决策会重新推荐AI，只填入不发送';bar.querySelector('select').value=d.manual&&!d.humanReview?.required?d.code:'auto';bar.querySelector('select').onchange=e=>onChange(e.target.value);return bar;}
g.BDC_DECISION={view,config:C,MANUAL,hasIntent,qualification,conversationEvidence,evaluate,entry,ruleOverride,describe,check,offersOtherCooperation,LABELS};if(typeof module!=='undefined')module.exports=g.BDC_DECISION;
})(globalThis);

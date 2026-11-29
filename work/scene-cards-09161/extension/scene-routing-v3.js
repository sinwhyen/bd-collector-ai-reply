(function (g) {
  'use strict';
  const isNode = typeof module !== 'undefined' && module.exports;
  const V = isNode ? require('./scene-rules-v3.js') : g.BDC_SCENE_V3;
  const E = isNode ? require('./scene-evidence-v3.js') : g.BDC_SCENE_EVIDENCE;
  const BF = isNode ? require('./buy-sample-flow.js') : g.BDC_BUYFLOW;
  const SC = isNode ? require('./ph-scenarios.js') : g.BDC_SCENARIOS;

  const buyTerms = /(?:buy|purchase|pay).{0,90}(?:refund|reimburse|money back)|(?:refund|reimburse).{0,80}(?:buy|purchas|order|payment)|先买|先购|买样返款|先付.{0,35}(?:退|返)|bumili muna|beli (?:dulu|dahulu)|mua trước|ซื้อก่อน/i;
  const review = /five[ -]?star|(?:5|五)\s*(?:stars?|星|ดาว)|positive review|good review|好评|đánh giá (?:5|năm) sao|ulasan (?:5|lima) bintang|5\s*bintang|รีวิว.{0,8}ดาว/i;
  const incentive = /(?:review|rating|评价|评论).{0,80}(?:cashback|reward|rebate|refund|返现|奖励|返款|退款|比索|泰铢)|(?:cashback|reward|rebate|返现|奖励).{0,50}(?:review|rating|评价|评论)/i;
  const extraVideos = /(?:three|3|nine|9)\s+(?:shoppable |promotional )?videos? (?:for|per|for each)|每(?:件|款|个).{0,8}(?:三|3)个?视频|九个视频|9个视频/i;
  const optional = /optional|if you(?:'d| would)? like|if you want|can (?:also |optionally )?(?:post|make|publish|film)|自愿|可选|愿意|可以.{0,14}(?:拍|发)|up to|最多/i;
  function obsolete(reply,decision) {
    const key=decision?.sceneV3?.key;
    if(['A05','A06'].includes(key) && decision.qualification?.status==='pass'){
      const entry=V.card(decision.shop,key);
      if(entry && reply.en===entry.en && reply.zh===entry.zh &&
        [reply.text,reply.th,reply.local].every(t=>t==null || t===entry.text))return false;
    }
    return [reply.en,reply.zh,reply.local,reply.text,reply.th].some(v => {
      const t = String(v || '').replace(/(?:no (?:need for |need to (?:leave|post) )?(?:a |any )?|(?:you )?(?:don.t|do not) (?:have|need) to (?:give|leave|post) (?:a )?)(?:positive|five[ -]?star|5[ -]?star) (?:review|rating)|(?:positive|five[ -]?star|5[ -]?star) (?:review|rating)s? (?:is|are) (?:optional|not required)|(?:无需|不用|不要求)(?:给|留|发)?(?:好评|五星评价)|(?:review|reviewed|reviewing) (?:the |your |all |these |those |three |3 )*(?:videos?|clips?|submissions?|details|links)/gi, ' ');
      return review.test(t) || incentive.test(t) ||
        /(?:refund|reimburse).{0,24}(?:within|in) 24 hours (?:after|of|from) (?:you(?:'ve| have)? )?(?:paying|payment|pay\b|delivery|receiving the (?:items|parcel|products))|(?:付款|支付|收货)(?:成功)?后\s*24\s*小时.{0,10}(?:退款|返款)/i.test(t) ||
        /(?:submit|apply|file|forward).{0,35}(?:refund|finance).{0,30}within 24 hours|(?:24小时|24 小时).{0,12}(?:提交财务|发起退款申请)/i.test(t) ||
        (extraVideos.test(t) && /refund|reimburse|返款|退款/i.test(t) && !optional.test(t));
    });
  }
  function currentOrder(rows) {
    // A new negotiation after an earlier order starts a fresh set of missing materials.
    let start = 0;
    for(let i=0;i<rows.length;i++) if(E.bd(rows[i]) && /(?:new|another|next) (?:collaboration|order)|new (?:round|invitation)|新(?:一轮|的订单|订单|合作)|重新合作/i.test(E.value(rows[i]))) start=i;
    const episode=rows.slice(start), fields={orderIdProvided:false,orderScreenshotProvided:false,payoutComplete:false,paymentConfirmed:false,amountConfirmed:false};
    const follow=SC.orderFollowUp(episode);
    let expectingProof=false;
    for(const m of episode){
      const t=E.value(m);
      if(E.bd(m)){
        if(t.split(/[.!?。！？\n]/).some(part=>/(?:i|we)(?:'ve| have)? (?:already )?(?:checked|confirmed|verified) (?:the |your )?(?:final |checkout |order |coupon )?(?:price|amount|total)|(?:amount|total|price) (?:has been|is) (?:confirmed|correct|verified)|(?:我|我们|人工)(?:已经|已)?(?:核对|确认).{0,9}(?:金额|总价)|(?:金额|总价)已(?:经)?(?:核实|确认|核对)/i.test(part)&&!/\b(?:if|when|once|after|until|not|never|will)\b|如果|待|尚未|还没|不确定/.test(part)))fields.amountConfirmed=true;
        if(/(?:received|have|recorded|已收到|已登记).{0,18}(?:all (?:your |the )?(?:payout|wallet|refund account) details|完整收款资料)/i.test(t)&&!/(?:if|once|when|not|如果|未收到)/i.test(t))fields.payoutComplete=true;
        expectingProof=/(?:order|payment|订单|付款).{0,25}(?:screenshot|receipt|截图|凭证)|(?:screenshot|截图).{0,20}(?:order|payment|订单|付款)/i.test(t);continue;}
      const flags=E.flags(m);
      for(const [k,present] of Object.entries(flags)) if(present)fields[k]=true;
      if(expectingProof && /^\[(?:图片|image|图片\/媒体)\]$/i.test(t)){fields.orderScreenshotProvided=true;expectingProof=false;}
    }
    fields.orderComplete=fields.orderIdProvided && fields.orderScreenshotProvided;
    return {fields,episode,ordered:fields.paymentConfirmed || fields.orderIdProvided || follow.orderedReported};
  }
  function select(d,messages,{knownPurchase=false}={}){
    if(!V.supports(d.shop)||d.humanReview?.required)return null;
    const rows=(messages||[]).filter(m=>m&&(E.bd(m)||E.creator(m)));
    const {fields,episode,ordered}=currentOrder(rows);
    const current=episode.slice(episode.findLastIndex(E.bd)+1);
    const tail=current.map(E.value).join(' ');
    const legacy=d.scenario?.key && V.legacyKey(d.scenario.key);
    const hasTerms=knownPurchase || episode.some(m=>E.bd(m) && (buyTerms.test(E.value(m)) || BF.isIntro(E.value(m))));
    const directVideo=/how many (?:videos?|vids?)|ilang (?:video|vid)|几个视频|多少(?:条|个)?视频|กี่(?:คลิป|วิดีโอ)|berapa (?:video|buah video)|bao nhiêu (?:video|clip)/i;
    const channel=/refund.{0,32}(?:method|via|through|channel|wallet)|(?:which|what).{0,30}(?:wallet|payment method)|(?:退款|返款|收款).{0,10}(?:方式|渠道)|วิธีรับเงินคืน|kaedah bayaran balik|phương thức hoàn tiền/i;
    const receipt=/\bi (?:have |just |already )?(?:received|got) (?:the|my) (?:items?|products?|parcel|order)|我(?:已经|刚刚|刚|已)?收到货|货(?:已经|刚刚|已)?到了|已收货/i;
    const progress=SC.refundProgress(episode);
    // Preserve manual selection. An active refund, complaint, qualification rejection or
    // free sample must never be pulled back into a paid purchase by historical terms.
    let key=null, data={};
    if(d.manual) key=({buy_sample_refund:'B01',reject_qualification:'A01',free_sample_video:'F01'})[d.code]||null;
    else if(d.workflow==='video_promotion'){key='E04';data={asset:d.asset};}
    else if(['product_card_opening','sample_shipping_question'].includes(d.workflow)){
      key=({pass:d.workflow==='product_card_opening'?'A05':'A06',fail:'A01'})[d.qualification?.status];
      if(!key)return null;
    }
    else if(['sample_greeting_interest','creator_opening'].includes(d.workflow)){
      key=({pass:d.workflow==='creator_opening'?'D09':'A04',fail:'A01'})[d.qualification?.status];
      if(!key)return null;
    }
    else if(d.workflow==='campaign_registration') key='H03';
    else if(d.workflow==='campaign_declined'||d.workflow==='campaign_details'||d.workflow==='retained_product_video'||d.workflow==='video_followup_acknowledgement')return null;
    else if(d.workflow==='refund_complete_to_campaign' || hasTerms && /(?:natanggap ko na|nakuha ko na|sudah terima|dah terima|đã nhận|ได้รับ).{0,20}(?:refund|bayaran balik|hoàn tiền|tiền hoàn|เงินคืน)/i.test(tail)&&!/hindi|belum|chưa|ยังไม่|ถ้า|nếu|kalau|jika/i.test(tail)) key='POST_REFUND';
    else if(d.code==='refund_processing'||progress.matched) key=progress.dispute?'REFUND_STATUS_UNKNOWN':'E01';
    else if(d.code==='refund_review_ready') key='REFUND_REVIEW';
    else if(d.code==='free_sample_video') key=(legacy==='F01'||d.workflow==='free_sample_video_followup')?'F01':null;
    else if(d.code==='reject_qualification') key='A01';
    else if(d.code==='polite_close') return null;
    else if(hasTerms && /(?:haven't|have not|not yet|never|still waiting).{0,35}(?:refund|money back)|(?:退款|返款).{0,10}(?:没到|未到)|(?:还没|没有).{0,12}(?:退|返)款/i.test(tail)) return {key:'REFUND_STATUS_UNKNOWN'};
    else if(hasTerms && directVideo.test(tail)) key='D02';
    else if(hasTerms && channel.test(tail)) key='D01';
    else if(hasTerms && /(?:when|how|can i).{0,45}(?:refund|money back)|(?:退款|返款).{0,8}(?:条件|多久)|(?:怎么|何时|多久).{0,8}(?:退款|返款)/i.test(tail)) key='D10';
    else if(d.persuasion && d.qualification?.status==='pass') {
      key=({budget:'B03',trust:'B04'})[d.persuasion.angle]||'B05';
      data={angle:d.persuasion.angle,turn:d.persuasion.turn};
    }
    else if(hasTerms && ordered && tail && !/wrong|complaint|damaged|broken|dispute|incorrect|投诉|有误|破损|错误/i.test(tail)){
      if(channel.test(tail))key='D01';
      else if(directVideo.test(tail))key='D02';
      else if(receipt.test(tail))key='D03';
      else if(!/tracking|where.{0,15}(?:order|parcel)|物流|未收到|haven't received/i.test(tail) &&
          (current.some(m=>Object.values(E.flags(m)).some(Boolean)) || d.scenario?.orderFollowUp?.pending || /^\[(?:图片|image|图片\/媒体)\]$/i.test(tail)&&fields.orderScreenshotProvided))
        key=fields.orderComplete&&fields.payoutComplete?'C04':'C03';
    }
    if(!key && !d.manual && !progress.matched && ['buy_sample_refund','buy_sample_flow'].includes(d.code)){
      if(channel.test(tail))key='D01';
      else if(directVideo.test(tail))key='D02';
      else if(hasTerms&&/(?:when|how|can).{0,40}(?:refund|money back)|(?:退款|返款).{0,8}(?:条件|多久)|(?:怎么|何时|多久).{0,8}(?:退款|返款)/i.test(tail))key='D10';
      else if(legacy)key=legacy;
      else if(d.code==='buy_sample_flow')key=({1:'C00',2:'C00',3:d.flow.bdStep===3?'C02':'C01',4:'C03',5:'C04',6:'D03'})[d.flow.next];
      else key=d.workflow==='product_application'?'D09':'B01';
    }
    if(!key && !d.manual && !d.workflow && !d.humanReview?.required && !progress.matched)key=legacy;
    if(!key)return null;
    if(key==='REFUND_STATUS_UNKNOWN')return {key};
    // An unlabelled picture has no evidence of a submitted review or a completed order.
    if(key==='D05')key='D03';
    if(['C02','C03','C04','REFUND_REVIEW'].includes(key))Object.assign(data, fields);
    const scene=V.scene(d.shop,key,data);
    return scene ? {key,...data} : null;
  }
  function check(reply,d){
    if(obsolete(reply,d))return ['V3_OBSOLETE_TERMS'];
    const key=d.sceneV3?.key;
    if(!key)return [];
    const en=String(reply.en||'').toLowerCase().replace(/[’‘]/g,"'");
    const at=d.sceneV3?.progressStage;
    if(at==='picking' && /(?:i|we)(?:'ll| will| can| am going to) (?:re)?send.{0,45}(?:link|selection)|here (?:is|'s|are).{0,20}(?:selection|product|shop) link/.test(en))
      return ['PROGRESS_LINK_ALREADY_SENT'];
    if(at==='agreed' && /(?:i|we)(?:'ve| have)? (?:already |just )?sent.{0,36}(?:selection|product|shop) link/.test(en))
      return ['PROGRESS_LINK_NOT_SENT'];
    if(['agreed','picking'].includes(at) && /https?:\/\//i.test([reply.en,reply.local,reply.zh].join(' ')))
      return ['PROGRESS_LINK_REQUIRES_VERIFIED_ATTACHMENT'];
    if(at==='materials' && /(?:please |could you |can you )?(?:send|share|provide|give) (?:me |us )?(?:your |the |an? )?(?:payment|order|payout|wallet|gcash|maya|account|screenshot)/i.test(en))
      return ['V3_REPEATED_PAYMENT_DETAILS'];
    if(key==='H03'){
      if(/(?:please|you (?:must|need to|have to)) (?:register|sign up|enroll)|(?:after|once) you (?:post|film).{0,55}(?:register|enroll)/i.test(en))return ['V3_CREATOR_REGISTRATION_TASK'];
      if(!/each month|every month|monthly|each upcoming month/i.test(en)||!/(?:register|sign.{0,6}up|enroll|registration)/i.test(en))return ['V3_MONTHLY_REGISTRATION'];
      if(!/(?:i|we|our team|the shop).{0,40}(?:register|enroll|sign.?up|handle|take care)|(?:register|enroll|registration).{0,30}(?:for you|on your behalf|by us)/i.test(en)||
         !/(?:double|2x|twice).{0,10}commission|commission.{0,10}(?:double|2x|twice)/i.test(en))return ['V3_ENROLLMENT_TERMS'];
    }
    if(['D02','D06','D10','B01'].includes(key)){
      if(!/(?:one|1|a|single)\s+(?:[\w-]+\s+){0,4}(?:video|clip)|(?:video|clip)\s+(?:for each|per|for every)/i.test(en)||
         !/(?:each|per|every).{0,26}(?:products?|items?|bags?|handbags?|backpacks?|purses?|suitcases?|swimsuits?|bikinis?|pieces?|styles?)\b|(?:one|1) for each\b/i.test(en))return ['V3_FIRST_VIDEO_COUNT'];
      if(/refund|reimburse|money back/.test(en)&&(!/within (?:24|twenty-four) hours|within one day/i.test(en)||!/verif|confirm|check|review the (?:video|links)|approved/i.test(en)))return ['V3_REFUND_TERMS'];
    }

    const country=d.shop.split('_')[0];
    if(['B01','B03','B04','B05','D01','C03','C04'].includes(key)){
      const body=[reply.en,reply.local,reply.zh].filter(Boolean).join('\n');
      const currencies={PH:/\bPHP\b|₱|比索|\bpesos?\b/i,TH:/\bTHB\b|฿|泰铢|\bbaht\b/i,MY:/\bMYR\b|\bRM\s*\d|马币|\bringgit\b/i,VN:/\bVND\b|₫|越南盾|đồng/i};
      if(Object.entries(currencies).some(([c,pattern])=>c!==country&&pattern.test(body)))return ['V3_WRONG_SHOP_CURRENCY'];
      if(['C03','C04','D01'].includes(key)){
        const walletPatterns={PH:/gcash|\bmaya\b/i,MY:/touch\s*['’]?n\s*go|\btng\b/i,TH:/promptpay|พร้อมเพย์/i,VN:/zalopay|\bmomo\b/i};
        if(Object.entries(walletPatterns).some(([c,pattern])=>c!==country&&pattern.test(body)))return ['V3_WRONG_PAYOUT_METHOD'];
      }
    }
    if(key==='C03'||key==='C04'){
      const asks=/\b(?:send|share|provide|give|need|please attach)\b[^.!?。！？]{0,75}/ig;
      const requests=(en.match(asks)||[]).filter(s=>!/no need|don.t need|do not need|already (?:sent|received|got)/.test(s));
      if(d.sceneV3.orderIdProvided&&requests.some(s=>/order (?:id|number)/.test(s))||
         d.sceneV3.orderScreenshotProvided&&requests.some(s=>/(?:screenshot|payment receipt)/.test(s))||
         d.sceneV3.payoutComplete&&requests.some(s=>/(?:wallet|payout|receiving|payment account)/.test(s)))return ['V3_REPEATED_PAYMENT_DETAILS'];
    }
    return [];
  }
  g.BDC_SCENE_ROUTING={select,check,obsolete,currentOrder};
  if(isNode)module.exports=g.BDC_SCENE_ROUTING;
})(globalThis);

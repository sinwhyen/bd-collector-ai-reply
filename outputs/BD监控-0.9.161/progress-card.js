// Local, evidence-based progress for one purchase-and-refund cooperation.
(function (root) {
  'use strict';
  const STAGES = Object.freeze({
    unconfirmed: '待判断', negotiating: '协商买样条款', agreed: '已同意选品，待发链接',
    picking: '已发选品链接，等购物车', cart: '已收购物车，待指导领券',
    coupon: '已指导领券，等券后金额', price_review: '券后金额待核对',
    price_confirmed: 'BD已核价，待付款', paid_reported: '达人表示已付款，待核对资料',
    materials: '付款资料已核对，待收货', delivered: '已收货，待首轮视频',
    videos_reported: '视频已提交，待核验', refund_due: '视频已核验，待退款',
    refunded: '已确认退款', closed: '本轮已结束'
  });
  const NEXT = {
    unconfirmed: '核对当前合作类型和双方聊天。', negotiating: '回应当前顾虑，确认是否愿意买样。',
    agreed: '发送本店可用的选品链接，请达人挑选三件商品。', picking: '等待购物车截图，核对所选商品。',
    cart: '核对三件商品，指导领券并查看券后金额。', coupon: '等待券后金额或结算截图。',
    price_review: '由 BD 核对本单实付金额。', price_confirmed: '告知已核准的金额，等待付款消息。',
    paid_reported: '核对订单和付款资料，只补问缺少的收款资料。', materials: '等待收货，届时提醒首轮每款发一条挂链接的视频。',
    delivered: '核对三条首轮视频，只跟进尚缺的商品和链接。', videos_reported: '人工核验三件商品与对应视频链接。',
    refund_due: '按已核验结果，在约定的 24 小时内办理全额退款。', refunded: '如达人愿意，可继续拍视频赚佣金。',
    closed: '有新的合作时另开一轮。'
  };
  const ranks = Object.keys(STAGES);
  const shops = new Set(['PH','TH','MY','VN','TH_SWIM','PH_SWIM']);
  const privateMilestones = new Set(['price_confirmed','materials','refund_due','refunded','closed']);
  const terminal = stage => stage === 'refunded' || stage === 'closed';
  const rank = stage => ranks.indexOf(stage);
  const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
  // Local message anchors identify overlap without retaining conversation text.
  function fingerprint(value) {
    let a = 2166136261, b = 5381;
    for (let i=0; i<value.length; i++) {
      a = Math.imul(a ^ value.charCodeAt(i),16777619);
      b = Math.imul(b,33) ^ value.charCodeAt(i);
    }
    return (a>>>0).toString(36)+'.'+(b>>>0).toString(36);
  }
  const ack = /^(?:ok(?:ay)?|yes|sure|sounds good|looks good|all right|go ahead|sige|oo|opo|ได้เลย|ตกลง|baik|setuju|được|đồng ý|好[的啊呀]?|可以|行|没问题)(?:\s+(?:po|please|dear|ค่ะ|ครับ))?[!.。！,，\s👍👌🙏]*$/iu;
  const gratitude = /^(?:thank(?:s| you)|salamat|谢谢|ขอบคุณ|cảm ơn|terima kasih)\b|^谢谢/iu;
  const negative = /\b(?:not|never|cannot|can't|don't|won't|haven't|hasn't|didn't|no longer|hindi|ayaw|wala|belum|tidak|chưa|không)\b|不愿|不想|不同意|拒绝|没(?:有|收到|付|拍)|尚未|未(?:付|收|发|拍)|还没|不买|不接受|不要|ยังไม่|ไม่เอา/i;
  const question = /[?？]|^(?:what|how|when|can|could|did|do i|should|if|would|paano|kailan)\b|如果|假如|是否|什么时候|请问|可以吗|怎么办|ยังไง|nếu |kalau /i;
  const purchase = /\bbuy\b|\bpurchas(?:e|ing) (?:the |our |your |these |all |three |3 |sample|first|upfront)|\b(?:pay|order)(?:ing)? (?:first|upfront|in advance)|\bbeli\b|bumili|membeli|mua (?:trước|ba sản phẩm)|ซื้อ(?:ก่อน|สินค้า)|先买|买样|先付|用券购买|购买三件|先购买|先下单/iu;
  const moneyBack = /refund|reimburs|money back|pay.{0,8}back|คืนเงิน|hoàn tiền|bayaran balik|退款|退还|返款|退回|退钱/iu;
  const selectItems = /(?:choose|select|pick|add).{0,36}(?:products?|items?|cart)|(?:shopping|product|selection) link|选品|挑选|加购|选购|购物车|เลือก.{0,12}สินค้า|pilih.{0,16}produk|chọn.{0,16}sản phẩm/iu;
  const cart = /(?:shopping )?cart|购物车|ตะกร้า|giỏ hàng|troli/iu;
  const voucher = /voucher|coupon|discount code|优惠券|折扣券|领券|用券|คูปอง|mã giảm giá|baucar|kupon/iu;
  const proof = /screenshot|screen ?shot|attached|截图|截屏|ภาพหน้าจอ|ảnh chụp|tangkapan skrin/iu;
  const localPrice = /(?:final|discounted|checkout|after (?:the )?(?:discount|coupon)).{0,18}(?:price|total|amount)|(?:price|total|amount).{0,25}(?:coupon|discount)|券后|实付金额|结算金额|ยอด.{0,12}(?:สุทธิ|หลัง)|giá sau|harga selepas/iu;
  const actualLink = /https?:\/\/[^\s]+/iu;
  const explicitConsent = /\b(?:i (?:agree|accept|consent|am willing) to (?:buy|purchase|pay)|i(?:'ll| will) (?:buy|purchase|pay)|i (?:accept|agree to) (?:the|your|this) (?:purchase|buy|sample refund)|i agree to the (?:buy|refund) terms)\b|(?:我)?(?:同意|愿意|可以)(?:先买|先付|买样|购买|按.{0,6}买样)|saya (?:setuju|mahu) (?:untuk )?(?:beli|membeli)|đồng ý mua|ตกลงซื้อ|ยินดีซื้อ|payag.{0,12}(?:bumili|magbayad)/iu;
  const refusesPurchase = /(?:i (?:don.t|do not|can.t|cannot|won.t|will not|refuse to).{0,18}(?:buy|purchase|pay)|only (?:accept|want).{0,10}free samples?|只(?:接受|要).{0,6}免费样品|不(?:愿意|同意|想|会)(?:先付|先买|买样|购买)|拒绝(?:买样|先付))/iu;
  const budget = /can't afford|no (?:money|budget)|too expensive|mahal|walang pera|没有预算|没钱|预算不足|太贵|ไม่มีเงิน|tiada bajet|không đủ tiền/iu;
  const distrust = /scam|trust|guarantee|legit|被骗|不放心|怕.{0,8}不退|担心.{0,15}(?:退款|不退)|โกง|lừa đảo|penipuan/iu;
  const couponInstructions = /(?:use|apply|claim|redeem|collect|tap|get).{0,24}(?:coupon|voucher)|(?:请|点击|先|去|如何)(?:.{0,8})(?:领券|领取.{0,4}券|使用.{0,4}券)|(?:กด|ใช้|ขอ).{0,12}คูปอง|(?:gunakan|menggunakan|mendapatkan).{0,12}(?:baucar|kupon)|(?:áp dụng|nhận|dùng).{0,10}mã/iu;
  const gotPaid = /\bi(?:'ve| have)? (?:just |already )?paid\b|payment (?:was |is )?(?:successful|completed)|paid (?:already|na)|nabayaran ko na|我(?:已(?:经)?|刚)?(?:付款|支付)(?:了|成功)|已(?:经)?(?:付款|支付)|(?:จ่ายเงิน|ชำระเงิน)แล้ว|đã (?:thanh toán|trả tiền)|(?:sudah|dah) bayar/iu;
  const gotItems = /(?:i(?:'ve| have)?|we) (?:already |just )?(?:received|got) (?:my |the |all |our |these |three |3 |sample )*(?:items?|products?|parcels?|samples?|package|delivery|order)\b|(?:货|商品|包裹)(?:已经|刚刚)?(?:到了|收到了)|(?:我|已|已经|刚)(?:已|经|刚刚)?(?:收到货|收到.{0,5}(?:包裹|商品|样品))|(?:sudah terima|đã nhận|natanggap ko na|ได้รับ).{0,16}(?:barang|hàng|parcel|item|สินค้า)/iu;
  const posted = /(?:i(?:'ve| have)?|we) (?:just |already )?(?:posted|published|uploaded).{0,24}(?:video|clip)|(?:here are|these are).{0,18}(?:video links?|ad codes?)|(?:发完|发了|发布了|已经发布|已发).{0,8}(?:视频|作品)|(?:视频|作品)(?:链接)?(?:都)?(?:已发|发完|已经发布)|đã đăng.{0,9}(?:video|clip)|โพสต์.{0,7}(?:วิดีโอ|คลิป).{0,6}แล้ว|sudah (?:memuat naik|siar).{0,12}video/iu;
  const realNewOffer = /(?:new|another|next) (?:purchase|sample|collaboration|order|round)|新(?:一轮|订单|一单|的合作)|下一轮合作/iu;
  function reports(t,rx) {
    return (t.match(/[^.!?。！？;；]+[.!?。！？;；]?/gu)||[])
      .some(clause=>!question.test(clause.trim()) && !negative.test(clause) && rx.test(clause));
  }
  // Keep explicit consent separate from a question in the same turn. Later
  // corrections in the creator's own words supersede an earlier statement.
  function commitment(t) {
    let result='';
    for(const raw of t.match(/[^.!?。！？;；]+[.!?。！？;；]?/gu)||[]){
      const clause=raw.trim();
      if(question.test(clause) || /\b(?:if|unless|provided that|only when|as long as)\b|除非|只要|前提|如果|假如/i.test(clause))continue;
      if(refusesPurchase.test(clause)||/\bi(?:'ve)? changed my mind\b|我改主意了|我不买了|我不想买了/iu.test(clause))result='declines_purchase';
      else if(explicitConsent.test(clause) && !negative.test(clause))result='consent';
    }
    return result;
  }
  function observe(message) {
    if (!message || message.ai || message.draft || message.generated ||
        ['draft','filled','pending','generated','unsent'].includes(message.status)) return null;
    const who=message.sender || message.role;
    const role=['我方','bd'].includes(who)?'bd':['达人','creator'].includes(who)?'creator':null;
    const t = norm(message.text);
    const media = !!(message.media?.length || message.hasImage || /^\[(?:图片|图片\/媒体|image|photo)\]$/.test(t));
    const link = !!(message.productLinkProvided || message.productOnly || actualLink.test(t));
    if (!role || (!t && !media && !link)) return null;
    const simpleQuestion = question.test(t);
    const intent=role==='creator'?commitment(t):'';
    const couponOffer = voucher.test(t) && /五折|半价|折扣价|少花|不用花太多|half.price|half the price|50\s*%\s*off|pay less|won't have to spend (?:too )?much/iu.test(t);
    const offered = role==='bd' && (purchase.test(t) || couponOffer) && moneyBack.test(t) &&
      !/(?:never|cannot|can.t|don.t|won.t).{0,16}(?:offer|refund|reimburse)|不(?:能|会|提供).{0,7}(?:退款|返款)/i.test(t);
    let kind = 'other';
    if(role === 'bd') {
      if (offered && realNewOffer.test(t) && !negative.test(t) &&
          /(?:invite|would you|let.s|interested|we offer|our new|start|are you|邀请|合作吗|愿意|开启|开始|要不要)/iu.test(t)) kind='new_offer';
      else if (link && (selectItems.test(t) || message.productOnly || message.productLinkProvided || /^https?:\/\/\S+$/.test(t))) kind='link';
      else if (offered) {
        // A short answer belongs to the seller's last question, even in a message
        // that also recaps the offer.
        const finalQuestion=t.match(/[^.!?。！？]*[?？]\s*$/u)?.[0]||'';
        const unrelated=/did you (?:receive|get)|have you (?:paid|received|posted)|your (?:address|account number)|what (?:colou?r|size)|收到了吗|收到.{0,8}吗|付款了吗|地址|什么颜色|哪个尺寸/iu;
        kind=unrelated.test(finalQuestion)?'other':'offer';
      }
      else if (selectItems.test(t) && (simpleQuestion || /shall i|would you|要不要|我把|发给你|可以.{0,5}发/i.test(t))) kind='choice_question';
      else if (couponInstructions.test(t)) kind='coupon_instructions';
      else if (cart.test(t) && proof.test(t)) kind='request_cart';
      else if (localPrice.test(t) && (proof.test(t) || simpleQuestion)) kind='request_total';
      else if (moneyBack.test(t)) kind='refund_explained';
      else if (voucher.test(t)) kind='coupon_mentioned';
    } else if (reports(t,gotPaid) || message.paymentConfirmed===true && !simpleQuestion && !negative.test(t)) kind='paid';
    else if (reports(t,gotItems)) kind='delivered';
    else if (reports(t,posted)) kind='videos';
    else if (intent==='declines_purchase') kind='declines_purchase';
    else if (budget.test(t)) kind='budget';
    else if (distrust.test(t)) kind='trust';
    else if (negative.test(t)) kind='objection';
    else if (simpleQuestion) kind=moneyBack.test(t)?'refund_question':/video|视频|คลิป|วิดีโอ/.test(t)?'video_question':'question';
    else if (intent==='consent') kind='consent';
    else if (/^(?:我同意(?:了)?|i agree|i accept)[!.。！\s]*$/iu.test(t)) kind='explicit_yes';
    else if (cart.test(t) && (proof.test(t) || media || /here (?:is|'s)|这是|发你/.test(t))) kind='cart_proof';
    else if (localPrice.test(t) && /\d/.test(t)) kind='total';
    else if (/^(?:₱|฿|rm|php|thb|vnd|myr|₫)\s*[\d,.]+(?:\s*(?:baht|pesos?))?$/i.test(t)) kind='amount';
    else if (media) kind='image';
    else if (/^(?:(?:你好|您好|当然可以|可以|是的|好的|亲爱的)[。！!,，\s]*)*(?:我愿意(?:做|试试|参加)?|我同意(?:了)?)[。！!\s]*$/u.test(t)) kind='ack';
    else if (ack.test(t) || /^(?:是的[，, ]*)?(?:亲爱的[，, ]*)?我愿意[。！! ]*$|^yes[, ]+(?:dear[, ]+)?i(?: am willing|['’]m willing|['’]d love to| agree)[.! ]*$/iu.test(t)) kind='ack';
    else if (gratitude.test(t)) kind='thanks';
    const date = [message.timestamp,message.createdAt,message.time].find(v=>
      (typeof v==='number' && v>1e12) || (typeof v==='string' && /^\d{4}-\d{2}-\d{2}T[^ ]+(?:Z|[+-]\d{2}:?\d{2})$/i.test(v)));
    const stamp = typeof date==='number'?date:Date.parse(date);
    // For uncommon phrasing preserve only a digest; matched unknown text is advisory.
    const eligiblePhrase=role==='creator' && ['other','question','thanks'].includes(kind) && t.length<=160 &&
      /\p{L}/u.test(t) && !/https?:|@|\d|已隐藏|redacted/i.test(t);
    const privateShape=eligiblePhrase ? fingerprint(t) : '';
    return {role,kind,key:fingerprint([role,t,media,link,Number.isFinite(stamp)?stamp:''].join('|')),
      stamp:Number.isFinite(stamp)?stamp:0,privateShape,offered,intent};
  }

  function fresh(scope,shop,round=1) {
    return {version:1,scope,shop,round,stage:'unconfirmed',origin:'auto',basis:'尚无可确认的买样返款进度。',
      lastBD:'none',selectionCompleted:false,cartRequested:false,offer:false,anchors:[],lastStamp:0,lastExample:null,suggestion:null,note:''};
  }

  // Replay only observations after the latest common position. Loading OLD history
  // during scrolling must not undo a correction on a newer position.
  function unseen(record,rows) {
    if (!record.anchors.length) return {from:0,overlap:0};
    const anchors=record.anchors, last=anchors.at(-1);
    let best=0, end=0;
    for (let i=0; i<rows.length; i++) {
      if (rows[i].key !== last) continue;
      let overlap=1;
      while (i-overlap>=0 && overlap<anchors.length &&
             rows[i-overlap].key===anchors[anchors.length-1-overlap]) overlap++;
      if(overlap>best){best=overlap;end=i+1;}
    }
    if(best)return {from:end,overlap:best};
    const latest=record.lastStamp;
    if(latest && rows.every(o=>o.stamp>0)){
      const first=rows.findIndex(o=>o.stamp>latest);
      if(first>=0 && rows.slice(first).every((o,i)=>o.stamp>latest && (!i||o.stamp>=rows[first+i-1].stamp)))
        return {from:first,overlap:0};
    }
    return {from:0,overlap:-1};
  }

  function eventStage(s,obs) {
    const at=s.stage, k=obs.kind;
    if(terminal(at))return null;
    const inFlow=s.offer || !['closed','unconfirmed'].includes(at);
    if(obs.offered && !inFlow || k==='offer'||k==='new_offer')return {stage:'negotiating',basis:'我方已在聊天中说明买样返款方案。'};
    if(!inFlow)return null;
    if(k==='declines_purchase' && rank(at)>=rank('agreed') && rank(at)<rank('paid_reported'))
      return {stage:'negotiating',reopened:true,basis:'达人明确表示不接受先买，当前回到协商阶段。'};
    if((k==='consent' || obs.intent==='consent' && ['question','refund_question','video_question','trust','budget'].includes(k)) || k==='explicit_yes' && ['offer','choice_question','refund_explained'].includes(s.lastBD) ||
       k==='ack' && ['offer','choice_question'].includes(s.lastBD))
      return {stage:'agreed',basis:'达人已明确接受买样或同意接收选品链接。'};
    if(k==='link' && rank(at)>=rank('agreed'))return {stage:'picking',basis:'我方已在选品环节发出链接或商品卡。'};
    if(k==='cart_proof'||k==='image' && (at==='picking' && (s.lastBD==='request_cart'||s.cartRequested===true)))
      return {stage:'cart',basis:'达人已就本次选品提交购物车资料。'};
    if(k==='coupon_instructions' && rank(at)>=rank('cart'))return {stage:'coupon',basis:'我方已向达人说明领券步骤。'};
    if(k==='total' || (k==='amount'||k==='image') && s.lastBD==='request_total' && rank(at)>=rank('coupon'))
      return {stage:'price_review',basis:'达人已发来券后金额或应核对的截图，金额仍待人工确认。'};
    if(k==='paid')return {stage:'paid_reported',basis:'达人在本轮消息中表示已付款，订单及资料待核对。'};
    if(k==='delivered')return {stage:'delivered',basis:'达人已报告收到本次商品。'};
    if(k==='videos')return {stage:'videos_reported',basis:'达人报告已发布视频，仍需核对数量、链接和对应商品。'};
    return null;
  }

  const learnable = new Set(['offer','new_offer','choice_question','ack','consent','explicit_yes','link','cart_proof','image',
    'coupon_instructions','request_cart','request_total','amount','total','paid','delivered','videos',
    'declines_purchase','budget','trust','objection','refund_question','video_question','refund_explained','coupon_mentioned']);
  function example(s,obs) {
    // No message fingerprints, identifiers or amounts in the transferable pattern.
    return [s.stage, obs.role==='bd'?'out':s.lastBD, obs.role, obs.kind + (obs.intent && obs.intent!==obs.kind?'+'+obs.intent:'') + (obs.privateShape?'~'+obs.privateShape:'')].join('/');
  }
  function eligibleLesson(at,obs,lastBD,stage) {
    if(privateMilestones.has(stage) || terminal(at) || rank(stage)<rank(at))return false;
    if(stage==='agreed')return obs.kind==='consent'||obs.kind==='ack'&&['offer','choice_question'].includes(lastBD);
    if(stage==='negotiating')return ['offer','new_offer','choice_question','budget','trust','refund_question','objection'].includes(obs.kind);
    if(stage==='cart')return at==='picking'&&['cart_proof','image'].includes(obs.kind)&&['link','request_cart'].includes(lastBD);
    if(stage==='price_review')return ['coupon','cart'].includes(at)&&['total','amount','image'].includes(obs.kind)&&['coupon_instructions','request_total'].includes(lastBD);
    return false;
  }
  function predictions(lessons,shop) {
    const matches=new Map();
    for(const l of lessons){
      if(l?.shop!==shop || !Object.hasOwn(STAGES,l.stage))continue;
      if(!matches.has(l.pattern))matches.set(l.pattern,l.stage);
      else if(matches.get(l.pattern)!==l.stage)matches.set(l.pattern,null);
    }
    return matches;
  }
  function evaluate(inputs) {
    const {shop,creator,decision}=inputs;
    const id=norm(creator);
    const scope=fingerprint(String(shop)+'|'+id);
    const valid=shops.has(shop) && !!id;
    const prior=inputs.record;
    const s=valid && prior?.scope===scope && prior.version===1 && Object.hasOwn(STAGES,prior.stage)
      ? {...prior,anchors:[...prior.anchors]} : fresh(scope,shop);
    if(!valid) return s;
    const rows=(inputs.messages||[]).map(observe).filter(Boolean);
    if (!rows.length)return s;
    const {from,overlap}=unseen(s,rows);
    // Disjoint windows can be older chats surfaced by scrolling. Wait for overlap
    // instead of treating an old refund/consent as proof in the current round.
    if(overlap<0 || from===rows.length) return s;
    const learnedStages=predictions(inputs.lessons||[],shop);
    for(const obs of rows.slice(from)){
      if(terminal(s.stage) && obs.role==='bd' && obs.kind==='new_offer') {
        const anchors=s.anchors.slice();
        Object.assign(s,fresh(scope,shop,s.round+1),{anchors});
      }
      const before=s.stage, previousBD=s.lastBD;
      const pattern=example(s,obs);
      const direct=eventStage(s,obs);
      const protectedCase = !!decision?.humanReview?.required || ['reject_qualification','free_sample_video','normal_free_sample'].includes(decision?.code);
      s.suggestion=null;
      if(direct && (rank(direct.stage)>rank(before) || direct.reopened) && !protectedCase) {
        s.stage=direct.stage;s.origin='auto';s.basis=direct.basis;
      }
      const related=learnable.has(obs.kind) || !!obs.privateShape && s.offer && previousBD!=='none';
      const learned=related && !protectedCase && learnedStages.get(pattern);
      if(learned && learned!==s.stage && !terminal(before)){
        const softConsent=obs.kind==='ack' && s.stage==='agreed' && learned==='negotiating' && before==='negotiating';
        if((softConsent || (!direct && eligibleLesson(before,obs,previousBD,learned))) &&
            before!== 'unconfirmed' && s.offer && s.origin!=='manual'){
          s.stage=learned;s.origin='learned';s.basis='本店已纠正过相同阶段、同类双方消息的判断。';
        }else{
          s.suggestion={stage:learned,label:STAGES[learned],basis:'同店相似对话有人工纠正，可结合本轮凭证核对。'};
        }
      }
      if(obs.role==='bd'){
        s.lastBD=obs.kind;
        if(obs.offered)s.offer=true;
      }
      if(obs.role==='bd' && obs.kind==='request_cart')s.cartRequested=true;
      s.lastExample={pattern,eligible:related,kind:obs.kind,anchor:obs.key};
      s.lastStamp=Math.max(s.lastStamp||0,obs.stamp);
      s.anchors.push(obs.key);
    }
    s.anchors=s.anchors.slice(-160);
    return s;
  }

  function view(s) {
    return {shop:s.shop,stage:s.stage,label:STAGES[s.stage],next:NEXT[s.stage],basis:s.basis,
      origin:s.origin,manual:s.origin==='manual',round:s.round,active:s.stage!=='unconfirmed',
      suggestion:s.suggestion,note:s.note||''};
  }
  function assess(inputs = {}) {
    const record=evaluate(inputs);
    if(inputs.completedSelectionRound===record.round && !record.selectionCompleted){
      record.selectionCompleted=true;
      if(['agreed','picking'].includes(record.stage)){
        record.stage='picking';record.cartRequested=true;
        record.origin='auto';record.basis='已确认选品说明、三张商品卡、下单提醒和购物车示例图均已发出。';
      }
    }
    return {record,view:view(record)};
  }
  function correct(inputs = {}) {
    if(!shops.has(inputs.shop) || !norm(inputs.creator))throw new Error('请先确认店铺和达人身份。');
    const stage=inputs.stage || (inputs.newRound?'unconfirmed':null);
    if(!Object.hasOwn(STAGES,stage))throw new Error('请选择有效的买样返款进度。');
    const {record}=assess(inputs);
    let lessons=Array.isArray(inputs.lessons)?inputs.lessons.slice():[];
    const observed=(inputs.messages||[]).map(observe).filter(Boolean);
    const visibleTail=observed.at(-1);
    // A manual correction on a disjoint window establishes an explicit new anchor.
    // An old window must never be used to train the previously viewed situation.
    const ex=record.lastExample?.anchor===visibleTail?.key?record.lastExample:null;
    if(visibleTail && !ex){
      record.anchors=observed.slice(-160).map(o=>o.key);
      record.lastStamp=visibleTail.stamp;
      record.lastExample=null;
      record.lastBD=observed.filter(o=>o.role==='bd').at(-1)?.kind||'none';
    }
    if(inputs.newRound) {
      const anchors=record.anchors, lastStamp=record.lastStamp;
      Object.assign(record,fresh(record.scope,record.shop,record.round+1),{anchors,lastStamp});
    } else if(ex?.eligible) {
      // Updating a mistaken correction to the same observed situation replaces
      // that example. Other conversations remain independent votes.
      const sample=fingerprint([record.scope,record.round,ex.anchor,ex.pattern].join('|'));
      lessons=lessons.filter(l=>l.sample!==sample);
      lessons.push({shop:inputs.shop,sample,pattern:ex.pattern,stage});
    }
    record.stage=stage;record.origin='manual';record.suggestion=null;
    record.note=String(inputs.note||'').trim().slice(0,240);
    record.offer=!['unconfirmed','closed','refunded'].includes(stage);
    record.basis=inputs.newRound?'BD 已开启新一轮合作并确认当前进度。':'BD 已人工确认当前合作进度。';
    return {record,view:view(record),lessons};
  }
  const api={STAGES,NEXT:Object.freeze(NEXT),assess,correct};
  root.BDC_PROGRESS=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);

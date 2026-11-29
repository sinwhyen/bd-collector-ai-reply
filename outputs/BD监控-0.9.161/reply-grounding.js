'use strict';

// The model receives references to the exact turn and to the previous seller
// message. Text remains in the existing redacted recent/history arrays.
function turn(rows,decision) {
  const lastSeller=rows.findLastIndex(m=>m.role==='我方');
  const {fields}=require('./scene-routing-v3.js').currentOrder(rows);
  return {
    orderNumberProvided:fields.orderIdProvided, orderScreenshotProvided:fields.orderScreenshotProvided,
    payoutDetailsProvided:fields.payoutComplete, creatorReportedPayment:fields.paymentConfirmed,
    sellerConfirmedAmount:fields.amountConfirmed,
    sellerRef:rows[lastSeller]?.ref||null,
    creatorRefs:rows.slice(lastSeller+1).filter(m=>m.role==='达人').map(m=>m.ref),
    workflow:decision.workflow||decision.sceneV3?.key||decision.scenario?.key||decision.code,
    progress:decision.progressCard?.stage||null,
    next:decision.deferSelection?'先回答达人刚提出的问题；选品指引暂缓。':decision.progressCard?.stage==='agreed'?'发送本店选品指引，等待购物车截图':null
  };
}

const instructions=[
  'replyTurn 标出了我方上一条消息和此后达人本轮的全部消息。先读这些原文，判断对方答应的是哪件事、有无后续更正、还缺哪一项。先回答物流、顾虑、致谢等眼前诉求，再决定是否推进一步。',
  'why 分别说明聊天事实和业务依据。本轮有达人新消息时必须引用至少一个支持回答的本轮 M 编号；有标准话术时引用实际使用的 STD 编号。把理由和编号留在 why。案例中的金额、时限与历史报价不可成为本店承诺。',
  '涉及金额、折扣、视频数量或退款时限时，优先逐句使用本场景标准话术对应语言的条款。称呼、感谢、安抚可自然表达。资料已有则确认是否沿用，只问当前所缺项。',
  '达人反馈已发布视频时，先感谢并回应其要核对的内容。没有必要时省略数量。对方说之前发过链接或广告码，可说会查看之前发来的资料，有缺项再联系；不要把自述写成已核验，不再要求完成同一任务。只有当前对话确实在办理返款或报名时才衔接相应条款。',
  '区分达人自述付款、商家核价、商家转出和达人收到款项。仅有订单、视频或收款账号不能证明转账或到账。旧承诺影响本单权益且与现行规则冲突时，handoff=true，并写明要核对的约定。已同意买样时，商品卡、三条提醒和示例图由插件发送，不再询问愿不愿意或声称附件已经发出。'
].join('\n');

const normalize=text=>String(text||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
const sentences=text=>normalize(text).split(/(?:[。！？!?；;\n]+|\.(?!\d))/u).map(s=>s.trim()).filter(Boolean);
const figure=/(?:[$₱฿₫%]|\b(?:php|thb|myr|vnd|usd|rm)\s*\d|\d[\d,.]*\s*(?:pesos?|baht|ringgit|đồng|比索|泰铢|马币|越南盾|小时|分钟|天|hours?|days?|giờ|jam|ชั่วโมง)|\b(?:one|two|three|twelve|twenty.four|forty.eight) (?:hours?|days?)|(?:二十四|四十八)小时|半价|五折|half.price)/iu;
const quantity=/(?:\d+|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|a single|satu|dua|tiga|empat|một|hai|ba|bốn)\b|[一二两三四五六七八九十])\s*(?:个|件|条|款|段|separate |individual |short |shoppable |different )*\s*(?:videos?|clips?|products?|items?|bags?|swimsuits?|视频|商品|产品|包包|คลิป|ชิ้น|วิดีโอ|produk|sản phẩm)/iu;
const instruct=/(?:please|need|should|must|can|make|film|record|post|publish|upload|buy|order|choose|pick|select|请|需要|可以|必须|先|拍|发布|选择|购买|ลง|เลือก|ซื้อ|ช่วย|buat|siarkan|pilih|beli|đăng|chọn|mua)/iu;
function videoPerItem(s){
  // Changing the product noun or the greeting cannot change the commercial term.
  return !/\b(?!1\b|3\b)\d+\b/u.test(s) && !/(?:\b(?:two|four|five|six|seven|eight|nine|ten)\b|[2456789]|\bthree (?:videos?|clips?) (?:per|for each))/iu.test(s) &&
    /(?:one|a single|1) (?:separate |individual |short )?(?:video|clip) (?:for each|per|for every) (?:of the three )?(?:product|bag|style|item|swimsuit)|(?:每件|每款|每个)(?:商品|产品|包包)?(?:各)?(?:拍|发|发布)(?:一|1)(?:个|条)视频/u.test(s);
}
const receipt=/(?:refund|reimbursement|money|funds) (?:has |have |is |was )?(?:already )?(?:arrived|credited|been credited)|(?:you(?:'ve| have)? (?:already )?received (?:the |your )?(?:refund|money))|(?:退款|款项|返款|钱)(?:已经|已)?(?:到账|入账)|(?:钱|退款)(?:已经|已)收到|เงินคืนเข้าบัญชีแล้ว|tiền hoàn đã (?:về|vào)|wang (?:sudah|telah) (?:masuk|diterima)/iu;
const transfer=/(?:\b(?:we|i)(?:'ve| have)? (?:already |just )?(?:sent|transferred|paid|issued|processed) (?:you |your |the |this )*(?:refund|reimbursement|money|funds|payment)|\b(?:we|i)(?:'ve| have)? (?:already |just )?(?:refunded|reimbursed) (?:you|the|your|it)|(?:refund|money|reimbursement) (?:has been|was|is) (?:already )?(?:sent|paid|transferred|processed|issued|completed)|(?:已(?:经)?)(?:给您|给你|为您|为你|完成|全额)?(?:打款|转账|退款|返款)|(?:退款|返款)(?:已(?:经)?)?(?:转出|打款成功|转账成功)|โอนเงินคืน.*แล้ว|đã (?:chuyển khoản|hoàn tiền)|(?:telah|sudah) (?:dipindahkan|dikembalikan))/iu;
const paidClaim=/(?:you(?:'ve| have)? (?:already |just )?(?:paid|completed (?:the |your )?payment)|(?:您|你)(?:已(?:经)?|刚刚)(?:付(?:过)?款|支付)|ชำระเงินแล้ว|bạn đã thanh toán|anda (?:sudah|telah) bayar)/iu;
const requestProof=/(?:please |can you |could you |kindly |请(?:您|你)?)(?:(?:send|share|provide|attach|upload)(?: us| me)? |(?:提供|发给我|发送|上传))/iu;
const orderNumber=/order (?:no\.?|number|id)|订单号/iu;
const orderShot=/(?:order|payment) (?:screenshot|receipt)|(?:订单|付款)(?:截图|凭证)/iu;
const payoutDetails=/(?:payout|bank|wallet|gcash) (?:account|details|number)|收款(?:资料|账号|账户)/iu;
const certainRefund=/\b(?:we|i)(?:'ll| will| guarantee to) (?:fully )?(?:refund|reimburse)|(?:必定|保证|无条件)(?:会)?(?:退款|返款)|(?:退款|返款)(?:立即|马上)到账/iu;
const verified=/(?:we(?:'ve| have)? (?:already )?(?:verified|confirmed|approved) (?:the |your )?(?:payment|price|total|amount|videos?)|(?:金额|价格|实付金额|付款|视频)(?:已(?:经)?)?(?:核实无误|核验通过|审核通过)|(?:我们|我方)(?:已经|已)(?:确认|核实|核准)(?:您|你|这笔|本单|的)*(?:金额|付款|视频))/iu;
const payable=/(?:refund|transfer|send|pay|return).{0,30}(?:[$₱฿₫]|\b(?:php|thb|myr|vnd)\b)|(?:退款|返款|打款|转账).{0,16}\d/iu;
const courtesyTask=/please (?:pay|order|send|post|film|register)|would you (?:buy|like to (?:order|join))|请.{0,10}(?:付款|下单|截图|发视频|注册)|กรุณา.{0,8}(?:สั่งซื้อ|ชำระเงิน)|vui lòng (?:đặt hàng|thanh toán)|sila (?:bayar|pesan)/iu;
const negativeReceipt=/\b(?:not|never|haven't|hasn't|didn't|if|once|when|after)\b|如果|等到|还没|未到账|没有收到|尚未|chưa|belum|ยังไม่/iu;
const receivedReport=/\bi(?:'ve| have)? (?:already |just )?(?:received|got) (?:the |my |your )?(?:refund|money|reimbursement)|(?:退款|返款|钱)(?:已(?:经)?)?(?:到账|收到了)|(?:我|已经|已)收到(?:你们的|了)?(?:退款|返款)|ได้รับเงินคืนแล้ว|đã nhận (?:được )?tiền hoàn|sudah terima (?:wang|bayaran balik)/iu;
const concreteLogistics=/\b(?:i|we)(?:'ve| have)? (?:already |just )?(?:checked|contacted|called|confirmed with) (?:the |your )?(?:courier|carrier|rider|delivery|tracking)|(?:我|我们)(?:已(?:经)?|刚)(?:帮您|帮你)?(?:查过物流|联系了快递|查了物流)/iu;
const consentAgain=/would you (?:like|be willing) to (?:try|buy|join)|are you (?:willing|interested)|愿意.{0,8}(?:尝试|试试|买样|参加)|是否同意/iu;

// A thank-you may repeat a creator's reported video count. Match a complete
// acknowledgment, so an extra task or a payout condition cannot ride along.
const countWords={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,一:1,两:2,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
const videoCount=/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|[一二两三四五六七八九十])\s*(?:个|条|段|部)?\s*(?:(?:product|promotional|shoppable)\s+|产品|商品|宣传|推广|带货)?(?:videos?\b|clips?\b|视频)/iu;
function reportedVideoCount(data, refs) {
  const turn=data.replyTurn.creatorRefs;
  const row=data.recent.filter(([id,role,t])=>role==='达人' && turn.includes(id) &&
    !/^(?:(?:https?:\/\/\S+|\[(?:链接|已隐藏链接|已脱敏链接)\])\s*)+$/iu.test(t)).at(-1);
  if(!row || !refs.messages.includes(row[0]))return null;
  const t=normalize(row[2]);
  const match=t.match(/^(?:hello[!,， ]+|hi[!,， ]+|亲爱的[，, ]*)?(?:i(?:'ve| have)? (?:already )?(?:posted|published|uploaded|shared) (?:all |the |my )*|我(?:已(?:经)?|刚刚)?(?:发布|发|上传)(?:了)?)(.+?)[.!。！]*$/iu);
  if(!match)return null;
  const count=match[1].match(videoCount);
  if(!count || count.index!==0 || match[1].slice(count[0].length).trim())return null;
  return Number(countWords[count[1]] || count[1]);
}
function acknowledgedCount(sentence) {
  const match=sentence.match(/^(?:thank(?:s| you)(?: so much)? for (?:posting|sharing|uploading|publishing) (?:all |the |your )*|(?:非常)?(?:感谢|谢谢)(?:您|你)?(?:已经|已)?(?:发布|分享|上传|发)(?:了|的)?)(.+)$/iu);
  const count=match?.[1].match(videoCount);
  if(!count || count[0]!==match[1])return null;
  return Number(countWords[count[1]] || count[1]);
}
const termText=s=>s.replace(/^(?:(?:dear|hi dear|hello dear|亲爱的|您好|你好)[,，、]\s*)/u,'');
function scenarioIds(data) {
  const ids=(data.scenarioLibrary?.scenarios||[]).flatMap(s=>[s.id,s.key]);
  if(data.decisionPolicy?.confirmed===true)ids.push(data.decisionPolicy.scenario);
  return [...new Set(ids.filter(Boolean))];
}
function businessIds(data) {
  return [...new Set([...scenarioIds(data), ...[...(data.standardReplies||[]),...(data.cases||[]),...(data.library||[])].map(s=>s.id).filter(Boolean)])];
}

// Recover an omitted citation only when the complete candidate in all three
// fields can be traced to a single standard supplied in this very request.
function exactStandardReference(reply, standards) {
  const literal = value => typeof value==='string' ? value.trim().replace(/\s+/gu,' ') : '';
  const fields = ['en','local','zh'].map(field=>literal(reply[field]));
  if(fields.some(value=>!value))return null;
  const matches = standards.filter(standard=>{
    if(standard.scope==='适用范围未确认')return false;
    const versions = [standard.quote,standard.local,standard.meaningZh].map(literal);
    return fields.every(value=>versions.includes(value)) &&
      fields[2]===literal(standard.meaningZh) &&
      fields[0]!==fields[2] && fields[1]!==fields[2];
  });
  return matches.length===1 ? matches[0].id : null;
}

function check(reply,data,refs,decision) {
  const problems=[];
  const add=(rule,field,masked)=>problems.push({rule,field,masked});
  const focus=data.replyTurn;
  if(focus.creatorRefs.length && !refs.messages.some(ref=>focus.creatorRefs.includes(ref)))
    add('TURN_REFERENCE','why','请用本轮达人的消息说明回复依据');
  const standards=data.standardReplies||[];
  const citedStandards=standards.filter(s=>refs.tokens.includes(s.id));
  if(standards.length && !citedStandards.length)
    add('STANDARD_REFERENCE','why','请引用本次实际使用的标准话术编号');
  const rows=[...data.history.flatMap(r=>r.refs.map(ref=>({ref,role:r.role,text:r.text}))),...data.recent.map(([ref,role,text])=>({ref,role,text}))];
  let received=false;
  for(const row of rows){
    if(row.role!=='达人'||!focus.creatorRefs.includes(row.ref))continue;
    for(const clause of String(row.text||'').split(/[。.!；;！\n]|\bbut\b|不过|但是/iu)){
      if(!/refund|money|钱|款|เงินคืน|tiền hoàn|wang/iu.test(clause))continue;
      if(negativeReceipt.test(clause)||/[?？]/u.test(clause))received=false;
      else if(receivedReport.test(clause))received=refs.messages.includes(row.ref);
    }
  }
  const manual=decision.progressCard?.origin==='manual'?decision.progressCard.stage:null;
  const accepted=new Set(citedStandards.filter(s=>s.scope!=='适用范围未确认').flatMap(s=>
    [s.quote,s.meaningZh,s.local].flatMap(sentences).map(termText)));
  const reported=reportedVideoCount(data,refs);
  for(const field of ['en','zh','local']){
    const text=reply[field];
    for(const [i,s] of sentences(text).entries()){
      const report=(rule,detail)=>add(rule,field,'第'+(i+1)+'句 · '+detail);
      if(receipt.test(s)&&!received)report('REFUND_RECEIPT_EVIDENCE','缺少达人确认这笔退款已到账的本轮消息');
      if(transfer.test(s)&&manual!=='refunded')report('TRANSFER_EVIDENCE','缺少本单已转款的人工确认');
      if(paidClaim.test(s)&&!focus.creatorReportedPayment&&!accepted.has(termText(s)))
        report('PAYMENT_EVIDENCE','未找到本单已付款的达人自述');
      if(requestProof.test(s)&&!/(?:missing|if.{0,30}(?:changed|missing)|如有变更|只补|尚缺)/iu.test(s)){
        if(focus.orderNumberProvided&&orderNumber.test(s)||focus.orderScreenshotProvided&&orderShot.test(s)||
           focus.payoutDetailsProvided&&payoutDetails.test(s))report('ALREADY_PROVIDED','本单已提供这项资料，只需确认是否沿用');
      }
      if(verified.test(s)){
        const video=/video|视频/iu.test(s),price=/price|total|amount|金额|价格/iu.test(s);
        if(!(video&&manual==='refund_due'||price&&(manual==='price_confirmed'||focus.sellerConfirmedAmount)))
          report('VERIFICATION_EVIDENCE','缺少对应项目的核验记录');
      }
      const ack=acknowledgedCount(termText(s));
      const quantityNeedsSource=ack===null ? quantity.test(s)&&instruct.test(s)&&!videoPerItem(s) : ack!==reported;
      if((certainRefund.test(s)||figure.test(s)||quantityNeedsSource)&&!accepted.has(termText(s)))
        report('POLICY_FIGURE','数量、金额、币种、折扣或时限请使用本场景已引用的标准条款原句');
      if(payable.test(s)&&!accepted.has(termText(s)))
        report('PAYOUT_AMOUNT','本单应退金额需 BD 核对，不能引用历史订单的金额');
      if(decision.workflow==='delivery_support'&&concreteLogistics.test(s))
        report('LOGISTICS_EVIDENCE','可以答应查件，不能把待查写成已经查件');
      if(decision.workflow==='courtesy_reply'&&courtesyTask.test(s))
        report('COURTESY_TASK','本轮只需回应感谢或祝福');
      if(focus.progress==='agreed'&&consentAgain.test(s))
        report('REPEATED_CONSENT','达人已经同意，请衔接本店选品指引');
    }
  }
  return problems;
}

module.exports={turn,instructions,check,scenarioIds,businessIds,exactStandardReference};

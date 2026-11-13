// ===== 运行时：按决策 + 聊天选场景，生成规则卡片；给 AI 的场景资料 =====
const BYKEY = Object.fromEntries(DATA.scenarios.map(s => [s.key, s]));
// 插件规则用到的场景：先按编号找；编号改了（例如表里修了重复编号）再按场景名称找，所以表里改编号不会让规则失效
const ROLES = {
  REPEAT_SAMPLE_REVIEW: { type: /通用/, name: /新回复.*索要样品.*BD.*(?:已批准|已打包|已发货)|再次.*样品.*人工/ },
  A01: { type: /通用/, name: /资质不符合/, not: /非新/ }, A02: { name: /非新达人/ }, A03: { name: /资质符合/, not: /不符合/ },
  'B01-2': { name: /已经建联|开始推进买样返款|详细介绍.*条款/ }, B02: { name: /长时间没有回复|长时间未回复/, not: /收到货/ }, B03: { name: /没钱|金额不足|资金不足/ },
  B04: { name: /质疑|怀疑|信用/ }, B05: { name: /只接受免费|只要免费/ }, C00: { name: /同意继续买样返款|达人同意/ }, C01: { name: /购物车截图/ },
  C02: { name: /是否领到|领券教程/ }, C03: { name: /订单截图|订单号/ }, C04: { name: /订单已经结束|叮嘱达人后续/ }, D01: { name: /退款方式/ },
  D02: { name: /多少视频|几个视频/ }, D03: { name: /回复收到货|收到货了/, not: /很久|好评/ }, D04: { name: /收到货很久|一直未回复/ }, D05: { name: /五星好评/ },
  E04: { type: /免费样品/, name: /广告代码或者视频链接|广告代码.*视频链接/ },
  D09: { type: /买样返款/, name: /向我们店铺索要免费样品/ },
  E01: {type:/买样返款/,name:/退款处理中/},
  D10: { name: /当达人问我们我收到货以后怎样退款/ },
  D06: { name: /收到货以后可以退款|收货后.*退款/ }, F01: { type: /免费样品/, name: /催拍|未拍摄/ }, F02: { type: /免费样品/, name: /已发视频/ },
  'C01-2': { name: /礼貌收尾/ }, Z03: { name: /视频广告代码|视频代码/ },
};
const RESOLVED = {}, UNRESOLVED = [];
for (const [k, r] of Object.entries(ROLES)) {
  const byKey = BYKEY[k] && BYKEY[k].enabled && (!r.not || !r.not.test(BYKEY[k].name)) ? BYKEY[k] : null;
  const byName = DATA.scenarios.find(s => s.enabled && r.name.test(s.name) && (!r.type || r.type.test(s.type)) && (!r.not || !r.not.test(s.name)));
  const hit = byKey && r.name.test(byKey.name) ? byKey : byName || byKey;
  if (hit) RESOLVED[k] = hit.key; else UNRESOLVED.push(k);
}
const R = k => RESOLVED[k] || k;
const SHOPS = ['PH']; // 目前只有菲律宾箱包店的场景库
const TRANSLATED = 'AI译文，待当地 BD 校对';
// A03（买样返款开场）发完不用等达人回复，紧接着发 B01-2（详细条款 + 最终询问）——见场景库「下一步动作」
const FOLLOW = { A03: 'B01-2' }; // 用 R() 解析成表里的实际编号
const KW = {
  B03: /no money|wala(?:ng| akong)? ?pera|walang pambili|pambili|wala pa po akong pambili|budget|can'?t afford|cannot afford|kulang (?:ang|yung)? ?pera|make a living|formula|no extra money/i,
  B04: /scam|legit|credib|guarantee|trust you|baka hindi|what if you don'?t|totoo ba|sure ba|niloloko|manloloko|fake|modus|how can i be sure/i,
  B05: /only (?:accept|open to|do)? ?free|free sample(?:s)? (?:only|lang)|no purchase|without (?:any )?purchase|ayoko(?:ng)? (?:bumili|mag-?order)|hindi ako bibili|libre lang|di ako bibili/i,
  D01: /(?:where|how|saan|paano).{0,40}(?:refund|ibalik|bayad)|refund.{0,25}(?:where|how|method|via|thru|through|saan|paano)|\bgcash\b.{0,20}\?|\bmaya\b.{0,20}\?/i,
  D02: /how many (?:videos?|vids?)|ilang (?:video|vid)/i,
  D06: /refund.{0,40}(?:after|once|pag|kapag).{0,25}(?:receiv|matanggap|dumating)|(?:after|pag|kapag).{0,25}(?:receiv|matanggap).{0,40}refund|can i (?:get|have) (?:a )?refund/i,
};
const THANKS = /^(?:(?:thank(?:s| you)?|ty|tysm|salamat|maraming salamat|god bless(?: you)?|okay po|ok po|noted|sige po|welcome)(?:\s+(?:po|dear|so much|very much))?[\s,.!，。！🙏❤️😊👍🥰💕✨]*)+$|^[\s🙏❤️😊👍🥰💕✨]+$/i;
const VIDEO_LINK = /https?:\/\/|vt\.tiktok|video link|na-?post (?:ko )?na|posted (?:it|the video|na)|uploaded/i;
const isImage = t => /^\[(?:图片|视频|图片\/媒体)\]$/.test(String(t || '').trim());
const role = m => (['bd', '我方'].includes(m.sender || m.role) ? 'bd' : ['creator', '达人'].includes(m.sender || m.role) ? 'creator' : '');
function tail(messages) {
  const rows = (messages || []).filter(m => m && role(m));
  let i = rows.length - 1, bdSince = 0;
  while (i >= 0 && role(rows[i]) === 'bd') { bdSince++; i--; }
  const last = rows.slice(0, i + 1).reverse().find(m => role(m) === 'creator');
  const creatorTail = []; for (let j = i; j >= 0 && role(rows[j]) === 'creator'; j--) creatorTail.unshift(String(rows[j].text || ''));
  return { rows, bdSince, last: last ? String(last.text || '') : '', creatorTail: creatorTail.join('\n') };
}
function keywordScenario(text) { for (const k of ['B05', 'B04', 'B03', 'D06', 'D02', 'D01']) if (KW[k].test(text)) return k; return ''; }
// 达人在要 / 申请免费样品（含平台「免费样品申请」卡片、「我提了申请」）
const SAMPLE_ASK=/free ?sample|sample|libreng sample|pa-?sample|样品|申请|apply|applied|application|request(?:ed)?|nag-?request|nag-?apply|ขอตัวอย่าง|ตัวอย่างฟรี|mẫu miễn phí|sampel percuma/i;
// 达人在问怎么合作 / 想合作
const HOW=/how (?:does|do|will|is) (?:it|this|that)|how to|what(?:'s| is) the (?:process|mechanic)|paano|mechanics|如何运作|怎么(?:合作|操作|运作)|怎样合作|collab|cooperat|work with|partnership|合作|ร่วมงาน|hợp tác|kerjasama|makipagtulungan/i;
// 合作意图不等于买样同意。TikTok account / affiliate partner 不是收款账户。
function cooperationIntent(value) {
  const x=String(value||'').normalize('NFKC').replace(/[’‘]/g,"'");
  const positive=/(?:collaborat|cooperat|partnership|work with (?:you|your)|合作|ร่วมงาน|ร่วมมือ|hợp tác|kerjasama|makipagtulungan)|(?:affiliate\s+partner|be(?:come)?\s+(?:an?\s+|your\s+)?affiliate)|(?:promot(?:e|ing)|showcas(?:e|ing)|feature|help.{0,12}sell).{0,70}(?:your|these|the|our).{0,25}(?:products?|items?|bags?|brand)|(?:i(?:'d| would)?\s+(?:love|like)|interested|happy|willing).{0,70}(?:promot|showcas|creat.{0,15}content)|(?:想|愿意|希望|很乐意|感兴趣).{0,35}(?:推广|展示|联盟|带货)|(?:i-?promote|mag-?promote|ipromote).{0,40}(?:produkto|products?|ninyo|nyo)/i;
  const clauses=x.split(/[.!?。！？;；\n]+/);
  return clauses.some(c=>positive.test(c)&&!/(?:not|never|no longer|don't|do not|can't|cannot)\s+(?:\w+\s+){0,3}(?:interested|want|wish|willing|promot|collaborat|cooperat|work with)|(?:不想|不愿|不再|没有兴趣|不感兴趣|拒绝).{0,20}(?:推广|合作|带货)|(?:ayaw|hindi).{0,20}(?:promote|makipag)/i.test(c));
}
// 达人发来视频广告代码（# 开头的一长串）
const AD_CODE_SENT=/#[A-Za-z0-9+\/]{20,}={0,2}|\b(?:ad|spark|video) ?code\b|广告代码|投流码|kod iklan|mã quảng cáo/i;
// 返回 { key, why } 或 null（交给原来的规则推荐）。顺序（负责人 2026-11-08 确认）：
// ① 已合作免费样品达人 → F01 / F02 / Z03；② 已同意买样返款 → 优惠券流程；③ 介绍过买样返款还没同意 → B01-2 / B02 / B03 / B04 / B05；
// ④ 未合作、没介绍过：先看资质——不符 A01，未确认不选场景（先确认资质），符合：没钱 B03、质疑 B04、要免费样品 / 已申请 B05、问怎么合作 A03（紧接着 B01-2）

// Owner-confirmed PH workflow marker; this is not a generic rule that all commission offers prove a refund.
function promotionState(shop,messages){
 if(!SHOPS.includes(shop))return{matched:false};
 const rows=(messages||[]).filter(m=>m&&role(m));let marker=-1;
 for(let i=0;i<rows.length;i++){
  const m=rows[i];if(role(m)!=='bd')continue;const x=String(m.text||'').normalize('NFKC').replace(/[’‘]/g,"'").replace(/\s+/g,' ');
  const campaign=/november|11月|十一月/i.test(x)&&/commission|佣金/i.test(x)&&/promot|bonus|活动|奖励/i.test(x);
  const split=/(?<!\d)15\s*%/.test(x)&&/(?<!\d)5\s*%/.test(x)&&/(?<!\d)10\s*%/.test(x);
  const moreVideos=/(?:more|also).{0,35}videos?|(?:更多|多|继续).{0,12}视频/i.test(x);
  const register=/register|contact me|登记|注册|报名|联系我/i.test(x);
  const negated=/we (?:are not|aren't|do not|don't) (?:offer|offering|run|running)|(?:没有|不提供|取消).{0,8}(?:活动|佣金)/i.test(x);
  if(campaign&&split&&moreVideos&&register&&!negated)marker=i;
 }
 if(marker<0)return{matched:false};
 const tailRows=rows.slice(marker+1),creatorRows=tailRows.filter(m=>role(m)==='creator');
 const videoReceived=creatorRows.some(m=>m.videoLinkProvided===true||/https?:\/\/(?:vt\.tiktok\.com|vm\.tiktok\.com|(?:www\.)?tiktok\.com\/[^\s]*video)|已(?:发|发布|上传).{0,12}视频|(?:posted|uploaded).{0,25}(?:video|it)/i.test(m.text||''));
 const adCodeReceived=creatorRows.some(m=>/#[A-Za-z0-9+\/]{20,}={0,2}/.test(m.text||''));
 return{matched:true,version:'PH_PROMOTION_E04_20261110',sourceRef:rows[marker].ref||'M'+String(marker+1).padStart(6,'0'),cooperationType:'免费样品',refundStatus:'按负责人流程标记已退款（非新增转账凭证）',videoReceived,adCodeReceived};
}

// Owner-confirmed unfinished order-material follow-up. Evidence is scoped AFTER the last BD request.
function orderFollowUp(messages) {
 const rows=(messages||[]).filter(m=>m&&role(m)),norm=t=>String(t||'').normalize('NFKC').replace(/[’‘]/g,"'");
 const idLabel=/order\s*(?:number|no\.?|id)|订单(?:号|号码)|numero ng order|order number po/i;
 const shotLabel=/screenshot|screen shot|截图|截圖/i;
 const asks=/send|share|provide|let me (?:see|check)|ipadala|pakisend|paki.?send|发给|发送|提供|把|给我/i;
 let start=-1,needId=false,needShot=false;
 for(let i=0;i<rows.length;i++)if(role(rows[i])==='bd'){
  const t=norm(rows[i].text);
  if(asks.test(t)&&idLabel.test(t)&&!/no need|don't send|do not send|不用|不需要|别发/i.test(t)){start=i;needId=true;needShot=shotLabel.test(t);}
 }
 if(start<0)return{pending:false};
 let ordered=false,idProvided=false,shotProvided=false,refundComplete=false,ref='';
 const orderClaim=/\b(?:i(?:'ve| have)?\s+(?:already\s+)?(?:ordered|placed\s+(?:my|the|an)\s+order)|(?:order|payment)\s+(?:completed|successful)|nag[ -]?order na|nakapag[ -]?order na|naka[ -]?order na|na[ -]?order ko na|paid na)\b|(?:我)?已经下单|(?:我)?已下单|下单了|已付款|已经付款/i;
 const negated=/\b(?:not|haven't|have not|didn't|did not|will|gonna|if|once|after|when)\b|还没|没有|未下单|准备|打算|如果|下单后|下单以后|hindi pa/i;
 // Acknowledging an order before our request is still relevant; a completed refund ends that order episode.
 let priorRefund=-1,priorClaim=-1;
 for(let i=0;i<=start;i++){
  const x=norm(rows[i].text);
  if(/refund (?:has been|was|is) (?:completed|sent|received)|退款已到账|已收到退款|已完成退款/i.test(x)&&!/not|haven't|没有|未到账|还没/i.test(x))priorRefund=i;
  if(role(rows[i])==='creator'&&orderClaim.test(x)&&!negated.test(x)&&!/[?？]\s*$/.test(x))priorClaim=i;
 }
 if(priorClaim>priorRefund){ordered=true;ref=rows[priorClaim].ref||'M'+String(priorClaim+1).padStart(6,'0');}
 for(let i=start+1;i<rows.length;i++){
  const m=rows[i],t=norm(m.text);
  if(/(?:refund (?:has been|was|is) (?:completed|sent|received)|(?:i(?:'ve| have)?|we(?:'ve| have)?) (?:already )?(?:received (?:my |the )?refund|refunded)|退款已到账|已收到退款|已完成退款)/i.test(t)&&!/not|haven't|没有|未到账|还没/i.test(t))refundComplete=true;
  if(role(m)!=='creator')continue;
  if(orderClaim.test(t)&&!negated.test(t)&&!/[?？]\s*$/.test(t)){ordered=true;ref=m.ref||'M'+String(i+1).padStart(6,'0');}
  // An order ID must be identified as such or be a standalone reply to the request, never a product-card ID.
  if((idLabel.test(t)&&/\d{10,}/.test(t)||/^\s*\d{16,}\s*$/.test(t))&&!/product\s*id|商品|产品/i.test(t)){idProvided=true;ordered=true;}
  if(m.orderIdProvided===true){idProvided=true;ordered=true;}
  if(isImage(t)||m.orderScreenshotProvided===true||/here(?:'s| is).{0,15}(?:my )?order screenshot|这是.{0,8}订单截图/i.test(t)){shotProvided=true;}
 }
 const missing=[needId&&!idProvided?'orderNumber':'',needShot&&!shotProvided?'orderScreenshot':''].filter(Boolean);
 return{pending:ordered&&!refundComplete&&missing.length>0,orderedReported:ordered,refundComplete,idProvided,shotProvided,missing,requestRef:rows[start].ref||'M'+String(start+1).padStart(6,'0'),orderClaimRef:ref};
}
// Refund progress is based on reported actions, not on a bare yes/sure or a hypothetical policy.
function refundProgress(messages) {
 const rows=(messages||[]).filter(m=>m&&['bd','creator','我方','达人'].includes(m.sender||m.role)),who=m=>m.sender||m.role,isBd=m=>['bd','我方'].includes(who(m));
 const clean=m=>String(m.text||'').normalize('NFKC').replace(/[’‘]/g,"'").trim();
 const bds=rows.map((m,i)=>({m,i,t:clean(m)})).filter(x=>isBd(x.m)&&!/^\[(?:图片|视频|图片\/媒体|已隐藏)\]$/.test(x.t));
 const last=bds.at(-1);if(!last)return{matched:false};
 const creator=rows.filter(m=>!isBd(m)).at(-1),said=creator?clean(creator):'';
 const completed=t=>!/(?:if|once|when|after|一旦|如果|完成后).{0,60}(?:refund|transfer|payment|退款|转账)/i.test(t)&&!/\b(?:not|never|haven't|hasn't|didn't|no)\b|未到账|没.{0,3}(?:收到|到账)|没有|尚未/i.test(t)&&/\b(?:refund (?:has been|was|is) (?:completed|sent|received)|(?:i(?:'ve| have)?|we(?:'ve| have)?) (?:already )?(?:received (?:my |the )?refund|refunded)|(?:payment|transfer) (?:has been |was |is )?(?:completed|sent)|i (?:have |already )?(?:sent|transferred) (?:the |your )?(?:refund|payment))\b|退款已到账|已收到退款|已完成退款|已(?:经)?(?:转款|打款|退款)成功|返款已完成/i.test(t);
 const advance=t=>{if(!/refund|reimburs|finance|退款|返款|财务/i.test(t))return false;const candidates=[...t.matchAll(/\b(?:registered|recorded|submitted|forwarded).{0,90}(?:payment|account|details|information|finance|refund)|\b(?:refund|payment).{0,45}(?:is being processed|has been submitted|was submitted|is processing|has been registered)|已(?:经)?(?:登记|记录|提交).{0,45}(?:收款|付款|账户|财务|退款|返款)|(?:退款|返款).{0,12}(?:处理中|正在处理)/ig)];return candidates.some(m=>!/(?:\b(?:will|would|can|could|if|once|after|not|never|haven't|hasn't)\b|尚未|还没|没有|未|如果|之后).{0,30}$/i.test(t.slice(0,m.index)));};
 let anchor=-1;for(const x of bds)if(advance(x.t))anchor=x.i;
 if(anchor<0)return{matched:false};
 if(rows.slice(anchor).some(m=>completed(clean(m))))return{matched:false,completed:true};
 // A newer separate order/invitation is a new episode, not permission to reuse this refund state forever.
 if(last.i>anchor&&!advance(last.t)&&/choose.{0,30}(?:products|items)|add.{0,25}(?:cart|basket)|place.{0,15}(?:order)|new (?:collaboration|sample)|are you interested|选.{0,15}(?:商品|款)|购物车|重新合作|新样品/i.test(last.t))return{matched:false};
 if(/(?:new|another|different) (?:sample|order|collaboration)|新.{0,4}(?:样品|订单|合作)|重新申请/i.test(said))return{matched:false};
 const dispute=/wrong|incorrect|mistake|not correct|(?:amount|account).{0,20}(?:error|problem|not right)|(?:金额|账户|账号).{0,12}(?:不对|错误|有误|不正确)/i.test(said);
 return{matched:true,state:'processing_reported',sourceRef:rows[anchor].ref||'M'+String(anchor+1).padStart(6,'0'),basis:'BD已表示登记收款/提交财务或退款处理中；不证明转账完成或已到账',receiptConfirmed:false,dispute};
}

function match(d, messages, BF) {
  if (!d || !SHOPS.includes(d.shop)) return null;
  const t = tail(messages), said = t.creatorTail || t.last, flow = d.flow || {}, kw = keywordScenario(said), q = d.qualification && d.qualification.status;
  const pick = (role, why) => { const key = R(role); return BYKEY[key] && BYKEY[key].enabled ? { key, why } : null; };
  const refundTalk = () => BF && t.rows.some(m => role(m) === 'bd' && (BF.REFUND_TALK.test(m.text) || BF.stepOf(m.text) >= 1));
  if(d.code==='manual_repeat_sample')return pick('REPEAT_SAMPLE_REVIEW','历史有样品批准/打包/发货，本次再次索样；转人工查看当前销售量');
  if(d.renewal?.newRound&&!d.manual){if(q==='fail')return pick('A01','重新邀约，资质不符');if(q!=='pass')return{pending:true};return pick('D09','新一轮合作邀约优先于历史免费样品和活动；先介绍买样返款，不能把回复当作同意购买');}
  const promo=promotionState(d.shop,messages);
  if(promo.matched)return pick('E04','已发送指定11月佣金活动话术：按免费样品/已退款流程，只鼓励视频与活动，不再谈退款');
  const refund=refundProgress(messages);if(refund.matched&&!d.manual){const hit=pick('E01','BD已登记收款/提交财务，当前在等待退款处理；简短确认不是重新同意买样');return hit?{...hit,refundProgress:refund}:null;}
  if(d.renewal?.matched&&!d.manual){if(q==='fail')return pick('A01','重新邀约，资质不符');if(q!=='pass')return{pending:true};return pick('D09','旧免费样品邀请未落实；近期回应只是愿意了解合作，先介绍买样返款并征求同意');}
  const order=orderFollowUp(messages);
  if(d.code!=='free_sample_video'&&order.pending){const hit=pick('C03','达人已表示下单，但刚才索要的订单资料尚未收齐，继续核对而非礼貌收尾');return hit?{...hit,orderFollowUp:order}:null;}
  // D10 is a pre-purchase refund-condition question, never evidence of an order/refund.
  const refundQuestion = /refund|退款|返款|ibabalik|i-?refund/i.test(said) && /immediate|right away|straight away|after|once|how|when|so it seems|pag|kapag|paano|kailan|立即|马上|以后|之后|怎样|怎么|如何|所以/i.test(said);
  const hypothetical = /(?:if|once|after|when)\s+(?:i|you)\b|so it seems|would|kung|kapag|如果|假如|所以看起来/i;
  const actualOrder = /\b(?:i(?:'ve| have)? (?:already )?(?:ordered|paid|placed (?:my|the|an) order)|my order (?:number|id)|order (?:id|number)\s*[:#]|i (?:already )?(?:received|got) (?:it|the (?:bag|parcel|item))|(?:not received|have not received|haven't received) (?:it|my order)|refund (?:has not|hasn't|not) (?:arrived|received)|refund received|posted (?:my|the) video|nag.?order na|nabayaran ko na|natanggap ko na)\b|我(?:已经|已|刚)(?:下单|付款|收到)|还没收到货|退款(?:未|没有|已)到账|已发视频/i;
  const hasOrderEvidence = t.rows.some(m => role(m)==='creator' && !hypothetical.test(m.text||'') && actualOrder.test(m.text||''));
  const newContact = !t.rows.some(m=>role(m)==='bd') && !hasOrderEvidence && !/refund|退款|返款|gcash|e-wallet|payment account/i.test(said) && (cooperationIntent(said) || /^(?:hi\b|hello\b|good (?:morning|afternoon|evening)|你好|您好|\[商品\]|\[商品卡\])/i.test(said.trim()));
  if(newContact && q==='fail')return pick('A01','新人主动联系/寻求推广合作，资质不符；没有买样或退款进展');
  // A fresh sample/cooperation request is not a refund-timing question merely because it rejects buying first.
  const requestingSample = BF?.freeSampleRequest(said) || SAMPLE_ASK.test(said) || cooperationIntent(said);
  if(!d.manual && d.code!=='free_sample_video' && !hasOrderEvidence && requestingSample){
    if(q==='fail')return pick('A01','达人愿意合作或索要免费样品，但资质不符；旧买样介绍不构成同意，不继续解释返款');
    if(q!=='pass')return {pending:true,why:'达人索样，但资质未确认；先人工确认，不拒绝、不承诺寄样或继续买样返款'};
  }
  if(d.code!=='free_sample_video'&&q==='pass'&&(BF?.freeSampleRequest(said)||(/(?:made|sent|submitted|applied).{0,25}(?:request|application)|我.{0,5}申请/i.test(said)&&/free.?samples?|免费样品|libreng sample/i.test(t.rows.filter(m=>role(m)==='bd').at(-1)?.text||'')))&&!hasOrderEvidence)return pick('D09','当前在索要/表达对免费样品感兴趣，未同意先买后返，不进入优惠券下单');
  if (d.code !== 'free_sample_video' && kw !== 'B04' && refundQuestion && refundTalk() && !hasOrderEvidence && !t.rows.some(m=>role(m)==='bd' && /(?:your (?:free )?sample (?:has been|was) (?:shipped|approved)|we(?:'ve| have) (?:shipped|approved) your (?:free )?sample|免费样品已经(?:寄出|批准))/i.test(m.text||''))) return pick('D10', '买样返款未成交：达人确认退款条件，不是已下单/已退款');
  if (d.code === 'free_sample_video') return AD_CODE_SENT.test(said) ? pick('Z03', '免费样品达人发来视频广告代码') : VIDEO_LINK.test(said) ? pick('F02', '免费样品达人发了视频') : THANKS.test(said.trim()) ? pick('C01-2', '只是道谢') : pick('F01', '免费样品达人，催拍');
  if (d.code === 'buy_sample_flow') {
    if (kw && kw !== 'B05' && kw !== 'B03') return pick(kw, '达人在问：' + BYKEY[R(kw)]?.name);
    const n = flow.next, bd = flow.bdStep;
    if (n <= 2) return pick('C00', '达人同意买样返款，开始选品加购物车');
    if (n === 3) return bd === 3 ? pick('C02', '已发领券教程，等达人领券') : pick('C01', '达人发了购物车截图，引导领券');
    if (n === 4) return pick('C03', '达人发了用券后的截图，索要订单截图 / 订单号');
    if (n === 5) return pick('C04', '订单完成，叮嘱后续');
    if (n === 6) return flow.waiting && t.bdSince >= 2 ? pick('D04', '收货很久未回复') : isImage(t.last) ? pick('D05', '达人发了好评截图') : pick('D03', '达人收到货');
    return null;
  }
  if (flow.intro && !flow.agreed) {
    if (q === 'fail') return pick('A01', '介绍过买样返款，但资质不符');
    if (kw) return pick(kw, '买样返款介绍后，达人：' + BYKEY[R(kw)]?.name);
    const sentPolicy = BF && t.rows.some(m => role(m) === 'bd' && BF.stepOf(m.text) === 0 && /GCash|24|5[‑-]?star|ad code|1、|1\./i.test(m.text));
    if (!sentPolicy) return pick('B01-2', '已发开场，还没发详细条款');
    return pick('B02', t.bdSince >= 2 ? '已发买样返款介绍，达人长时间未回复' : '已发买样返款介绍，继续推进');
  }
  const asking = SAMPLE_ASK.test(said), how = HOW.test(said) || cooperationIntent(said);
  if (asking || how || kw || d.intent || ['buy_sample_refund', 'reject_qualification', 'pending'].includes(d.code)) {
    if (q === 'fail') return refundTalk() ? pick('A02', '资质不符，但聊天里已有买样返款 / 退款内容') : pick('A01', '资质不符，委婉拒绝');
    if (q !== 'pass') return { pending: true, why: '资质未确认，先确认资质' }; // 决策改成「未定」，不选场景
    if (kw === 'B03') return pick('B03', '资质符合，达人说没钱');
    if (kw === 'B04') return pick('B04', '资质符合，达人质疑会不会退款');
    if (kw === 'B05' || asking) return pick('B05', '资质符合，达人在要 / 已申请免费样品：说明买样返款就是免费样品');
    return pick('A03', '资质符合，达人问怎么合作：先发开场（第一步），紧接着发条款（第二步）');
  }
  if (THANKS.test(said.trim())) return pick('C01-2', '只是道谢');
  return null;
}
function cards(key) {
  const s = BYKEY[key]; if (!s) return [];
  // 菲律宾店只填英文：没有英文的参考话术不出卡片
  const group = (s.together || [])[0] || [], texts = s.refs.filter(r => r.local && r.en), inGroup = r => group.includes(r.n);
  const groupTexts = texts.filter(inGroup), alone = texts.filter(r => !inGroup(r));
  const card = (r, scene, order) => {
    const notes = []; if (r.translation) notes.push(TRANSLATED); if (s.handoff && /^是/.test(s.handoff)) notes.push('转人工：' + s.handoff.replace(/^是[，,]?/, ''));
    const img = group.length && inGroup(r) ? s.refs.filter(x => x.image && group.includes(x.n)).map(x => '参考话术' + x.n) : [];
    if (img.length) notes.push('还要手动发图片（' + img.join('、') + '）');
    return { id: s.key + '-' + r.n, sourceId: s.key + ' 参考话术' + r.n, scene: s.id + ' ' + s.name + ' · ' + scene, text: r.local, th: r.local, en: r.en || '', zh: r.zh, note: notes.join('；'), decisionEntry: true, scenario: s.key, sendOrder: order };
  };
  const out = [];
  groupTexts.forEach((r, i) => out.push(card(r, groupTexts.length > 1 ? '依次发送 ' + (i + 1) + '/' + groupTexts.length : '参考话术' + r.n, groupTexts.length > 1 ? (i + 1) + '/' + groupTexts.length : 'G1')));
  alone.forEach(r => out.push(card(r, texts.length > 1 ? '参考话术' + r.n + '（可选）' : '参考话术', '')));
  const role = Object.keys(RESOLVED).find(r => RESOLVED[r] === key) || key;
  if (FOLLOW[role]) { const f = cards(R(FOLLOW[role])); f.forEach(c => { c.scene = '紧接着发 · ' + c.scene; c.followUp = true; }); out.push(...f); }
  return out;
}
const images = key => (BYKEY[key]?.refs || []).filter(r => r.image).map(r => '参考话术' + r.n);
const untranslated = key => (BYKEY[key]?.refs || []).filter(r => !r.image && !r.en).length;
function describe(m) { const s = m && BYKEY[m.key]; if (!s) return ''; const u = untranslated(s.key); return '场景 ' + s.id + ' ' + s.name + '（' + m.why + '）' + (u ? '（' + u + ' 条参考话术待翻译，规则卡片暂不显示，AI 仍会参考中文）' : ''); }
// 给 AI 的场景资料：合作类型说明 + 流程说明 + 和这次决策同类型（或通用）的启用场景
function forAI(m, d) {
  const typeOf = { free_sample_video: '免费样品', buy_sample_refund: '买样返款', buy_sample_flow: '买样返款', reject_qualification: '通用' }[d && d.code] || '';
  const list = DATA.scenarios.filter(s => s.enabled && (!typeOf || s.type === typeOf || s.type === '通用' || (m && s.key === m.key)));
  return { guide: DATA.guide['AI 回复流程'] || '', types: DATA.types, matched: m ? { key: m.key, why: m.why } : null,
    scenarios: list.map(s => ({ key: s.key, id: s.id, type: s.type, name: s.name, stage: s.stage, must: s.must, mustNot: s.mustNot, creatorSays: s.creatorSays, forbidden: s.forbidden, focus: s.focus, refs: s.refs.filter(r => r.local || r.zh).map(r => ({ n: r.n, zh: r.zh, en: r.en || '（待翻译：按中文意思用英文写）' })), antiExample: s.antiExample, tone: s.tone, handoff: s.handoff, next: s.next })) };
}
g.BDC_SCENARIOS = { DATA, SHOPS, BYKEY, ROLES, RESOLVED, UNRESOLVED, R, match, cards, images, describe, forAI, keywordScenario, promotionState,refundProgress, cooperationIntent, orderFollowUp, untranslated, TRANSLATED };
if (typeof module !== 'undefined') module.exports = g.BDC_SCENARIOS;

'use strict';

const rules = require('./scene-rules-v3.js');
const privacy = require('./stage1-privacy.js');
const decisions = require('./decision-layer.js');
const routing = require('./scene-routing-v3.js');

// Stage1 accepts these seven stage names. Workbook titles describe the finer steps.
const stages = {
  A01:'开场', A02:'复购 / 长期合作', A03:'介绍合作', A04:'介绍合作', A05:'介绍合作', A06:'介绍合作', E04:'催发视频', B01:'介绍合作', B02:'介绍合作',
  B03:'介绍合作', B04:'介绍合作', B05:'介绍合作', C00:'寄样', C01:'寄样', C02:'寄样',
  C03:'寄样', C04:'寄样', D01:'介绍合作', D02:'介绍合作', D03:'催发视频', D04:'催发视频',
  D05:'催发视频', D06:'介绍合作', D09:'介绍合作', D10:'介绍合作', E01:'复购 / 长期合作',
  E03:'催发视频', F01:'催发视频', G01:'复购 / 长期合作', M01:'催发视频',
  REFUND_REVIEW:'复购 / 长期合作', PURCHASE_REVIEW:'复购 / 长期合作', H01:'复购 / 长期合作', H02:'复购 / 长期合作', H03:'复购 / 长期合作', POST_REFUND:'复购 / 长期合作'
};

function resolve(shop, decision) {
  if (!decision.sceneV3 || !rules.supports(shop)) return null;
  return rules.scene(shop, decision.sceneV3.key, decision.sceneV3);
}

function apply(shop, decision, scene, data) {
  const state = decision.sceneV3;
  const key = state.key;
  const currentSampleTerms=['A05','A06'].includes(key);
  const policy = currentSampleTerms ? scene.zh : rules.policy(shop);
  const cards = decisions.ruleOverride(decision).items;
  if (!cards.length) throw new Error('SCENE_V3_MATERIAL_MISSING');
  data.stage = stages[key] || data.stage;
  data.cooperation.stage = data.stage;
  data.standardReplies = cards.map((card, i) => ({
    id:'STD' + (i + 1), sourceId:card.sourceId || scene.id, scene:key,
    quote:privacy.scrub(card.en || card.text).text,
    local:privacy.scrub(card.text || card.en).text, meaningZh:privacy.scrub(card.zh).text
  }));
  data.currentPolicy = {version:'v3', scope:shop, terms:policy};
  data.decisionPolicy = {
    confirmed:true, scenario:key, sceneId:scene.id, nextStep:scene.focus || scene.name,
    orderComplete:state.orderComplete === true, payoutComplete:state.payoutComplete === true
  };
  data.scenarioLibrary = {version:'v3', matched:{key}, scenarios:[{key, id:scene.id}]};
  data.conversationEvidence = decision.conversationEvidence || null;
  return [
    '本次只按工作簿v3选定的场景和本店STD回复。currentPolicy是已确认条款，只有与本轮问题直接相关的条款才要向达人说明。历史聊天用于识别进度，旧金额、旧承诺及活动文案不能改写现行条款。',
    '每个候选遵循本店当前标准话术与已给资料。why引用实际使用的STD编号。analysis.stage用提供的stage，scenario用decisionPolicy.scenario。区分待执行、达人自述和已核实。不要把计划写成已经操作、付款或到账。',
    '本轮只推进当前步骤。拒绝买样的合格达人如仍处于协商阶段，要针对当前顾虑换角度解释，不把拒绝当成同意下单。免费样品和旧订单的处理不得改成新购样。',
    '付款资料只按本次STD里尚缺的项目询问。用途是让达人了解返款如何核对和安排；不要重复索要已给的信息或复述隐私资料。按本店已核实的结算渠道处理。只收办理所需资料，不索取银行卡密码、验证码或安全码。',
    currentSampleTerms ? '使用本店 STD1 的完整段落和本店奖励金额。' : '首轮发布、核验和退款是三个独立步骤；后续自愿加拍不能成为退款条件。评价与退款、赠品和奖励独立。不要用发布评价换奖励，不把核验写成已提交申请或已经转账。'
  ].join('\n');
}

// An unrelated legacy match may still use its own standard or case. Never supply a
// complete older workbook, or an old example that would reintroduce retired terms.
function filterLegacy(shop, data) {
  if (!rules.supports(shop)) return '';
  function obsolete(value) {
    const raw = typeof value === 'string' ? value : JSON.stringify(value);
    return routing.obsolete({text:raw}) || offersReviewReward(raw);
  }
  const scenario = data.scenarioLibrary;
  if (scenario) {
    const current = scenario.scenarios?.find(s => s.key === scenario.matched?.key);
    if (!current || obsolete(current.refs)) delete data.scenarioLibrary;
    else data.scenarioLibrary = {matched:scenario.matched, scenarios:[current]};
  }
  data.standardReplies = data.standardReplies.filter(s => !obsolete([s.quote,s.meaningZh || '']));
  data.library = data.library.filter(s => !obsolete(s.quote));
  data.cases = data.cases.filter(s => !obsolete(s.reply));
  if (data.manual && obsolete(data.manual.section)) data.manual = null;
  if (data.currentPolicy) {
    data.currentPolicy = Object.fromEntries(Object.entries(data.currentPolicy).filter(([,v])=>!obsolete(v)));
  }
  return '以下是本店现行约定。仅在当前对话确实讨论相应合作时采用；明确的拒样、免费寄样、人工核对等流程仍须保持。\n' + rules.policy(shop);
}

// Product and order IDs can both have 19 digits. Neither literal is needed by the provider.
function maskLongIds(key, value) {
  return typeof value === 'string' ? value.replace(/\b\d{16,22}\b/g,'[已隐藏]') : value;
}

// Keep private analysis of historical review requests separate from offers sent to creators.
function offersReviewReward(value) {
  const clauses = String(value || '').normalize('NFKC').toLowerCase().split(/[\n。.!?！？;]/u);
  return clauses.some(raw => {
    // 'After we review your videos' is a verification step in the confirmed refund policy.
    const clause = raw.replace(/(?:review(?:ed|ing)?\s+(?:(?:your|the|all|three|3|submitted|posted|first)\s+)*(?:videos?|clips?|submissions?|proof|order|documents?)|(?:our |the )?review of (?:your |the )?(?:videos?|clips?|proof|order))/gu, 'verification');
    const review = /好评|五星|[5五]\s*星|评价|review|five[- ]star|5[- ]star|rating|ulasan|đánh giá|sao tốt|รีวิว|ดาว/u;
    const payout = /返现|奖励|退款|返款|红包|佣金|现金|reward|refund|bonus|cashback|rebate|reimburse|cash back|(?:₱|฿|rm\s*\d)|thb|vnd|myr|php|bayaran balik|ganjaran|hoàn tiền|thưởng|คืนเงิน|รางวัล/u;
    if (!review.test(clause) || !payout.test(clause)) return false;
    const independent = /(?:不需要|无需|不用|不必).{0,10}(?:好评|评价|五星)|(?:评价|好评).{0,15}(?:无关|无影响|不影响|不挂钩|不.{0,4}条件)|(?:refund|rebate|reimbursement).{0,35}(?:independent|unrelated|regardless|does not depend|doesn't depend|never depends)|(?:no|without).{0,10}(?:review|rating).{0,15}(?:required|needed)|(?:good |positive |product |star )?(?:review|rating).{0,25}(?:not required|not needed|unrelated|does not affect|is optional)|(?:评价|好评|五星).{0,8}(?:无需|不用|无需提供|不是.{0,5}条件)/u;
    return !independent.test(clause);
  });
}

// Check direct assertions about business terms in each sendable language. Amounts on
// already-paid orders are evidence; only the pre-purchase coupon quote has a fixed estimate.
const currencyTerms = {
  比索:'PHP|₱|比索|pesos?',
  泰铢:'THB|฿|泰铢|baht|บาท',
  马币:'MYR|RM|马币|林吉特|ringgit',
  越南盾:'VND|VNĐ|₫|越南盾|đồng',
  其他:'USD|US\\$|美元'
};
const unitSource = Object.values(currencyTerms).join('|');
const numericAmount = '[0-9]+(?:[,. ][0-9]{3})*(?:[.,][0-9]{1,2})?';
const quotedAmount = new RegExp('('+unitSource+')\\s*('+numericAmount+')|('+numericAmount+')\\s*('+unitSource+')','igu');
const couponScenes = new Set(['B03']);
const payoutScenes = new Set(['C03','C04','D01','REFUND_REVIEW','PURCHASE_REVIEW','E01']);
const enrollmentScenes = new Set(['H01','H02','H03']);
const noRefundYet = new Set(['B01','B02','B03','B04','B05','C00','C01','C02','C03','C04','D01','D02','D03','D04','D05','D06','D09','D10','E01','E03','M01','REFUND_REVIEW','PURCHASE_REVIEW']);
const payoutMethods = [
  {match:/\bg\s?cash\b|\b(?:pay)?maya\b/iu, countries:['PH']},
  {match:/\btng\b|touch\s*['’]?n['’]?\s*go/iu, countries:['MY']},
  {match:/bank transfer|bank account|银行(?:转账|汇款)|โอนเงินผ่านธนาคาร|pindahan bank|chuyển khoản ngân hàng/iu,countries:['MY','TH']},
  {match:/paypal|venmo|cash app|alipay|微信支付|支付宝/iu,countries:[]}
];
function contradictsQuote(s, market) {
  const allowedUnit = new RegExp('^(?:'+currencyTerms[market.unit]+')$','iu');
  for (const m of s.matchAll(quotedAmount)) {
    const unit=m[1]||m[4], amount=m[2]||m[3];
    const value=Number(amount.replace(/(?<=\d)[., ](?=\d{3}(?:\D|$))/g,'').replace(',','.'));
    if (!allowedUnit.test(unit) || value!==market.amount) return true;
  }
  return false;
}
const registeredAlready = /(?:\b(?:i|we)(?:'ve| have)?(?:\s+already|\s+successfully)?\s+(?:registered|enrolled|signed) you(?: up)?\b|you(?:'re| are| have been) (?:now |already |successfully )?(?:registered|enrolled|signed up)|(?:registration|enrollment) (?:is|was|has been) (?:already )?(?:complete[d]?|confirmed)|(?:已经|已|成功)(?:经|为|帮|替|您|你|为您|帮您|办理|完成|本月|本次|了|[的])*?(?:报名|注册)|(?:报名|注册)(?:已完成|成功)|(?:ลงทะเบียน|สมัคร)(?:ให้คุณ)?(?:เรียบร้อย)?แล้ว|(?:sudah|telah) (?:didaftarkan|mendaftar(?:kan anda)?)|đã đăng ký (?:xong|cho bạn|thành công))/iu;
const refundAlready = /(?:\b(?:we|i)(?:'ve| have)?(?:\s+already|\s+just)?\s+(?:refunded|reimbursed) (?:you|the|your|it)|(?:refund|reimbursement|money) (?:is|was|has been|has) (?:already )?(?:paid|sent|transferred|credited|completed|arrived)|(?:已(?:经)?(?:给您|给你|为您|为你|完成|全额|成功|安排了|办理了)?(?:打款|转账|退还|返还|退回|退款|返款|到账)|(?:退款|返款)(?:已(?:经)?)?(?:到账|打款成功|转账成功|已完成))|(?:โอนเงินคืน|คืนเงินให้(?:คุณ)?)(?:เรียบร้อย)?แล้ว|(?:sudah|telah) (?:dibayar balik|dipulangkan|dikembalikan)|đã (?:hoàn tiền|chuyển khoản hoàn tiền)(?: xong| cho bạn| thành công))/iu;
const paymentClock = /(?:\bwithin\s+(?:24|twenty-four)\s*(?:h(?:ours?)?)\b\s+(?:of|after|from|once|when)\s+(?:you(?:'ve| have)?\s+)?(?:pay(?:ment|ing)?\b|paid\b|checkout\b)|\b(?:after|once|when)\s+(?:you(?:'ve| have)?\s+)?(?:pay(?:ment|ing)?\b|paid\b)[^.;!?]{0,48}(?:refund|reimburse)[^.;!?]{0,22}within\s+24\s*h|(?:付款|支付|下单)(?:成功|完成)?(?:之)?后[，,\s]*(?:(?:我们|商家|本店)(?:将|会|将在)?|在)?\s*24\s*(?:个)?小时(?:之)?内|(?:付款|支付)(?:成功|完成)?(?:即|就|便)(?:开始)?计时|24\s*(?:h|giờ|jam|ชั่วโมง)\s*(?:kể từ khi (?:bạn )?thanh toán|selepas (?:anda )?(?:membayar|bayaran)|หลัง(?:จาก)?(?:ชำระเงิน|จ่ายเงิน)))/iu;
function conflict(value, decision) {
  const current=decision?.sceneV3;
  if (!current) return null;
  const market=rules.market(decision.shop);
  if (!market) return null;
  const text=String(value||'').normalize('NFKC').replace(/[’‘]/g,"'");
  // Separate independent assertions so a permitted future action or denial in one
  // clause cannot authorize a past-tense claim about another action.
  const clauses=text.split(/(?:[.!?。！？;；\n](?!\d)|\bbut\b|但是|不过)/iu);
  for (const clause of clauses) {
    if (couponScenes.has(current.key) && contradictsQuote(clause,market)) return 'V3_COUPON_MARKET';
    if (payoutScenes.has(current.key)) {
      for (const method of payoutMethods) {
        const hit=method.match.exec(clause);
        if (!hit || method.countries.includes(market.country)) continue;
        const before=clause.slice(0,hit.index);
        if (/(?:\bnot|instead of|rather than|cannot (?:use|accept)|不(?:能|支持|使用)|无需|不用)\s*$/iu.test(before)) continue;
        return 'V3_PAYOUT_CHANNEL';
      }
    }
    if (enrollmentScenes.has(current.key) && decision.campaignContext?.registrationConfirmed!==true &&
        registeredAlready.test(clause) && !/还没|尚未|没有|未(?:曾|确认)|\bnot\b|\bif\b|如果|nếu|jika|หาก/iu.test(clause)) return 'V3_REGISTRATION_UNCONFIRMED';
    if (noRefundYet.has(current.key)) {
      if (paymentClock.test(clause) && !/不是|并非|不是从|不从|does not start|doesn't start|not within/iu.test(clause)) return 'V3_PAYMENT_REFUND_CLOCK';
      if (refundAlready.test(clause) && !/尚未|没有|还没|未确认|是否|如果|\bif\b|\bonce\b|\bwhen\b|\bnot\b|\bafter\b|nếu|jika|หาก/iu.test(clause)) return 'V3_REFUND_UNCONFIRMED';
    }
  }
  return null;
}

module.exports = {resolve,apply,conflict,filterLegacy,maskLongIds,offersReviewReward};

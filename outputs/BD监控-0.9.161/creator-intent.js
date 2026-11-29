(function (g) {
  'use strict';
  const merchant = m => ['bd', '我方'].includes(m.sender || m.role);
  const applicationHeader = /^(?:免费样品申请|样品申请|free sample (?:request|application)|sample (?:request|application))$/i;
  function applicationCard(text) {
    const lines = String(text || '').trim().split(/\n+/).map(s => s.trim());
    text = lines.join('\n').replace(/(reject|decline)(approve|agree|accept)/gi,'$1 $2');
    return (lines.some(s => applicationHeader.test(s)) || /免费样品申请|free sample (?:request|application)/i.test(text)) &&
      /待审核|待审批|pending|awaiting (?:approval|review)/i.test(text) &&
      /(?:拒绝|拒絕|\breject\b|\bdecline\b)/i.test(text) && /(?:同意|批准|通过|接受|\bapprove\b|\bagree\b|\baccept\b)/i.test(text);
  }
  function productUrl(value) {
    try {
      const url = new URL(value);
      return /^https?:$/.test(url.protocol) &&
        /(?:^|\.)(?:tiktok\.com|tiktokshop\.com|tiktokshopglobalselling\.com)$/.test(url.hostname) &&
        (/\/(?:view\/product|products?|(?:shop\/)?pdp|shop\/pdp)\/[^/]+/i.test(url.pathname) ||
         /^(?:\/t)?\/ZS/i.test(url.pathname) && /^shop\./.test(url.hostname) ||
         /\/(?:shop|view)\//i.test(url.pathname) && url.searchParams.has('product_id'));
    } catch { return false; }
  }
  function sampleProductCard(text) {
    const t=String(text||'').trim();
    return /^(?:免费样品|免費樣品|free samples?)\s/i.test(t) && /\bID\s*[:：]\s*\d{10,}/i.test(t) &&
      /(?:\d+\s*(?:个商品|件商品|products?|items?)\b|\d+\s*[个件]商品)/i.test(t);
  }
  const adToken=/(?:^|\s)#[A-Za-z0-9+/=_-]{35,}(?=\s|$)/;
  function videoAsset(m) {
    const t=String(m.text||'');
    if (m.adCodeProvided || adToken.test(t)) return 'code';
    if (m.videoLinkProvided || (t.match(/https?:\/\/[^\s<>"']+/gi)||[]).some(value=>{
      try {
        const u=new URL(value);
        return /^(?:vt|vm)\.tiktok\.com$/i.test(u.hostname) && /^\/[A-Za-z0-9]+\/?$/.test(u.pathname) ||
          /^(?:www\.|m\.)?tiktok\.com$/i.test(u.hostname) && /\/(?:video\/\d+|t\/Z[\w-]+)(?:\/|$)/i.test(u.pathname);
      } catch { return false; }
    })) return 'video';
    return '';
  }
  function asksToShipSample(text) {
    return /\b(?:can|could|will|would|do|are)\s+you\b.{0,45}\b(?:send|ship|mail)(?:ing)?\b.{0,32}\bsamples?\b|\bplease\s+(?:send|ship)\b.{0,30}\bsamples?\b|(?:打算|是否|会不会|能否|可以|能不能|请).{0,15}(?:寄|寄送|邮寄|发送).{0,10}(?:样品|樣品)|(?:ส่ง.{0,12}สินค้าตัวอย่าง|boleh.{0,18}hantar.{0,18}sampel|gửi.{0,20}mẫu.{0,12}(?:không|được)|(?:pwede|puwede|maaari).{0,28}(?:padala|magpadala).{0,20}sample)/iu.test(text);
  }
  function productOnly(m) {
    if (m.sampleApplication || m.productOnly || m.type === 'product' || m.productId) return true;
    const t = String(m.text || '').trim();
    return sampleProductCard(t) || /^\[(?:免费样品申请|样品申请卡片|商品卡片?|product card|sample request card)\]$/i.test(t) ||
      (/^https?:\/\/\S+$/i.test(t) && productUrl(t));
  }
  const program = /佣金(?:翻倍)?(?:活动|计划|项目)|(?:commission|komisyon)\s+(?:promotion|program(?:me)?|plan|campaign|event)|double[- ]commission|program komisen|program komisi|chương trình hoa hồng|โครงการค่าคอมมิชชั่น/i;
  const join = /how.{0,32}(?:join|register|sign up|enrol|participate|get (?:it|this|in)|avail)|how(?:\s+po)?[?!.\s]*$|(?:怎么|如何|怎样).{0,12}(?:报名|注册|参加|参与|加入|获得|得到)|paano.{0,25}(?:sumali|mag.?register|makuha)|cara (?:nak )?(?:daftar|menyertai)|cách (?:đăng ký|tham gia)|สมัคร.{0,12}(?:ยังไง|อย่างไร)|^paano(?: po)?[?!.\s]*$|(?:register|sign me up|enroll me|帮我报名|帮我注册)/i;
  function commissionQuestion(previous, reply) {
    return (program.test(reply) || program.test(previous)) && (join.test(reply) || (program.test(previous) && /^(?:how (?:do|can|should) (?:i|we)(?: do (?:it|that)| proceed)?|怎么弄|如何操作|具体怎么做)[?!.？。！\s]*$/i.test(reply.trim()))) &&
      !/refund|sample|where.{0,16}order|退款|返款|样品|不想|不参加|不注册|不报名|don't want|not interested/i.test(reply);
  }
  const terms = /(?:buy|order|purchase|pay).{0,80}(?:refund|reimburs|money back)|(?:refund|reimburs).{0,80}(?:buy|order|purchas|pay)|upfront (?:cost|payment)|先买|先购|先付|买样返款|先下单|bumili muna|mua trước|ซื้อก่อน|beli (?:dulu|dahulu)/i;
  const budget = /no (?:money|budget)|not enough (?:money|budget)|afford|too expensive|预算|太贵|没钱|没有钱|付不起|walang (?:pera|budget)|mahal|không đủ tiền|ไม่มีเงิน|tiada bajet/i;
  const trust = /scam|don't trust|do not trust|not trust|worried|no guarantee|won't (?:be |get )?refund|骗|不信|担心|不放心|不退钱|lừa đảo|โดนโกง|tak percaya/i;
  const refusal = /(?:never|would never) (?:buy|pay for|purchase|order) (?:a |the )?(?:sample|product)|(?:only|prefer).{0,25}(?:gifted|gifting|sponsored samples)|(?:won't|will not|cannot|can't|don't|do not|refuse to|not willing to|not comfortable).{0,25}(?:pay|buy|purchas|order|spend)|(?:only|just).{0,24}free|free samples? only|without (?:paying|buying|purchasing)|不(?:会|想|能|愿意|接受|肯|要)?.{0,5}(?:付钱|付款|付费|先买|购买|买样|垫付|先下单)|只.{0,8}(?:免费|寄样)|ayaw.{0,16}(?:bumili|magbayad)|hindi.{0,12}(?:bibili|magbayad)|libre lang|không muốn mua|ไม่อยากซื้อ|tak nak beli/i;
  const negative = /^(?:no(?:pe)?(?: thanks| thank you| po)?|not interested|i(?:'ll| will) pass|i (?:decline|refuse)|that (?:won't|doesn't) work(?: for me)?|sorry(?:[, ]+no)?|不(?:了|行|要|想|接受|考虑|感兴趣)|算了|拒绝|不了谢谢|不用了|不愿意|hindi(?: po)?|ayoko(?: po)?)[\s,.!?，。！？]*$/i;
  const norm = t => String(t || '').trim().replace(/’/g, "'").toLowerCase();
  function objection(t, previous) {
    t = norm(t);
    if (/\b(?:stop (?:messaging|contacting)|do not contact|don't contact|unsubscribe)\b|别再联系|不要再联系/i.test(t)) return false;
    if (refusal.test(t) || budget.test(t)) return true;
    return (terms.test(previous) || /pay(?:ing)? up-?front|purchas\w* .{0,40}first|purchase amount back|refund requirements|refund conditions|refund the full amount you paid for the samples|sample reimbursement program|คืนเงิน(?:ค่า)?สินค้าตัวอย่าง|hoàn (?:lại )?(?:đủ|toàn bộ)|bayar balik jumlah|返还.{0,12}实付|全额退(?:还|回)|返款条件|返款要求|先垫付|先垫钱/i.test(previous)) && (negative.test(t) || trust.test(t) || /not interested|rather not|prefer not|(?:cannot|can't|won't) (?:do (?:it|that)|accept)|no[, ]+(?:thank|sorry)|算了|不.{0,6}(?:愿意|合适|接受)|不同意|还是不|不用了|没兴趣|ไม่สนใจ|không muốn|tidak berminat/i.test(t) || /free sample|免费样品|libreng sample/i.test(t));
  }
  function historyOfFulfillment(rows, buyFlow) {
    return rows.some(m => (merchant(m) && buyFlow.freeSampleKind(m.text)==='shipped') || String(m.text || '').split(/[.!。！\n]/).some(part => {
      if (/\b(?:if|once|will (?:refund|reimburse)|not yet|never|not|haven't|hasn't)\b|如果|尚未|还没|没有|未曾|并未|未寄|未退/i.test(part)) return false;
      if (merchant(m) && (buyFlow.freeSampleKind(part) === 'shipped' ||
        /(?:we|i)(?: have|'ve)? (?:already )?(?:sent|shipped|mailed) (?:you |out )?(?:a |the |your |our |free )*samples?|(?:样品.{0,8}(?:已经|已)(?:寄出|寄给|发出)|(?:已|以前|之前).{0,8}寄给.{0,8}样品)|(?:your|the) (?:free )?sample (?:has been|was) (?:shipped|sent|dispatched)|(?:我们?|本店).{0,10}(?:寄过|寄了|寄出了|发给).{0,12}样品/i.test(part))) return true;
      return /(?:we|i) (?:already |have |just )*(?:refunded|reimbursed) you|(?:we|i) (?:have )?(?:sent|transferred) (?:your |the )?refund|(?:refund|reimbursement) (?:has been |was |is |already )*(?:submitted|processed|received|completed|issued|credited)|(?:received|processed|issued) (?:the |my |your |a )?refund|(?:已(?:经)?(?:办理|完成|收到|发放)?(?:退款|返款)|(?:退款|返款)已(?:经)?(?:到账|完成|提交))|(?:已|已经)提交.{0,8}财务/i.test(part);
    }));
  }
  const commission = {
    en: "Thank you for your interest! I’ll register you for the commission program, so there’s nothing you need to do to sign up. We run a double-commission promotion every month. Keep posting videos to give yourself more chances to earn commission. You’ve got this!",
    zh: '谢谢你愿意参加！佣金计划我来帮你报名，你不用做任何注册操作。我们每个月都有佣金翻倍活动，多拍些视频，就有更多机会赚佣金。加油！'
  };
  const angles = {
    budget: ['I understand paying upfront is a concern. Would it help to look at the amount you would pay for the item before you decide? After you complete the agreed video requirements, you can apply to have the purchase amount refunded.', '我理解你担心先垫付。我们可以先看看这款商品实际需要支付多少，再由你决定。完成约定的视频要求后，就能申请返还购买款。'],
    trust: ['I understand you want to know how you get your money back. I can walk you through the refund requirements before you spend anything. Which part would you like me to explain first?', '我理解你想先弄清楚款项怎么退回来。下单前我可以把买样后的返款条件讲清楚，你最想先了解哪一步？'],
    process: ['With this collaboration, you purchase the item first. After you complete the agreed video requirements, you can apply for the purchase amount back. Would you like me to go over what the videos need to include?', '这次合作先购买样品，完成约定的视频要求后就能申请返还购买款。要不要我先说明视频具体需要拍什么？'],
    choice: ['What concerns you most about buying the sample first and applying for the refund afterward? I can go through that part with you before you decide.', '先买样、再申请返款，哪一步最让你犹豫？可以先把你担心的地方说清楚，再决定是否参加。']
  };
  function persuasion(rows, latest) {
    const first = budget.test(latest) ? 'budget' : trust.test(latest) ? 'trust' : 'process';
    const order = [...new Set([first, 'choice', 'process', 'trust', 'budget'])];
    let count = 0, previous = '', parts = [];
    function finishTurn() {
      if (parts.length && objection(parts.join(' '), previous)) count++;
      parts = [];
    }
    for (const m of rows) {
      if (merchant(m)) { finishTurn(); previous = norm(m.text); } else parts.push(m.text);
    }
    finishTurn();
    const index = Math.max(0, count - 1) % order.length;
    const angle = order[index];
    const [en, zh] = angles[angle];
    return { angle, turn:count, en, zh };
  }
  const api = { applicationCard, sampleProductCard, productUrl, productOnly, videoAsset, asksToShipSample, commissionQuestion, objection, historyOfFulfillment, persuasion, commission };
  g.BDC_CREATOR_INTENT = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);

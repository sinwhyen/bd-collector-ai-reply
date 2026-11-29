// Guide the reply for this order without recovering any redacted account details.
function refundConfirmationGuidance(rows, decision) {
 const scene = decision.sceneV3?.key;
 if (decision.humanReview?.required || scene === 'POST_REFUND' ||
     ['delivery_support','courtesy_reply'].includes(decision.workflow)) return '';
 const {episode,fields} = require('./scene-routing-v3.js').currentOrder(rows);
 const seller = m => ['我方','bd'].includes(m.role || m.sender);
 const lastSeller = episode.findLastIndex(seller);
 const turn = episode.slice(lastSeller + 1);
 if (!turn.length) return '';
 const text = turn.map(m => m.text || '').join(' ');
 const masked = /已隐藏|已脱敏|redacted/i.test(text);
 const payout = /gcash|maya|payout|wallet|bank transfer|payment qr|收款|收款码|银行转账/i;
 const previous = String(episode[lastSeller]?.text || '');
 const confirmedStage = ['REFUND_REVIEW','PURCHASE_REVIEW'].includes(scene);
 const askedForDetails = payout.test(previous) && /send|share|provide|confirm|确认|提供|发给/i.test(previous);
 const responseToRequest = askedForDetails && (masked || payout.test(text) || fields.payoutComplete);
 if (!confirmedStage && !responseToRequest) return '';
 // A pre-delivery collection or a refund already in progress has a different next step.
 if (!confirmedStage && !episode.some(m => !seller(m) &&
     String(m.text || '').split(/[.!?。！？\n]/).some(part =>
      !/not|never|haven.t|will|if|when|还没|没有|尚未|待|准备|如果/i.test(part) &&
      /(?:posted|published|uploaded|finished).{0,28}videos?|videos?.{0,20}(?:posted|published|done)|(?:已发布|发完|完成了).{0,8}视频|视频.{0,8}(?:发完|已发布)/i.test(part)))) return '';
 if (['E01','REFUND_STATUS_UNKNOWN'].includes(scene) && !responseToRequest) return '';
 const information = fields.payoutComplete
   ? '本单已有收款资料，先问是否仍使用上次提供的账户，回复确认即可；有变更才补新资料。'
   : '只让达人补充或重新确认本店返款所需的收款人姓名与钱包账号，或本店支持的银行转账资料或收款码。若当前消息只显示已隐藏，先问这是否为收款资料，不猜用途、不复述号码。';
 return '本轮先感谢达人拍摄、分享视频的付出。只有聊天明确显示已留评价时，才另外感谢真实反馈。评价与返款分别表述。' +
   information + ' 沿用本店已核实渠道。核实本单约定的视频和收款资料后登记，自核实完成起24小时内退款到账。' +
   '用一句自然的安抚收尾，说明会跟进并在转出后告知。若本单已登记或已在处理，沿用原进度和时限，不重新计时。' +
   '历史提到的好评奖励不影响单独答复本单的常规返款。金额或历史奖励有争议时，仍交BD核对。';
}

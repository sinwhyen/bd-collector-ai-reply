(function (g) {
  'use strict';
  const bd = m => ['bd', '我方'].includes(m.sender || m.role);
  const creator = m => ['creator', '达人'].includes(m.sender || m.role);
  const value = m => String(m.text || '').normalize('NFKC').replace(/[’‘]/g, "'").trim();
  const payoutLabels = /(?:gcash|maya|promptpay|พร้อมเพย์|touch\s*['’]?n\s*go|tng|duitnow|momo|zalopay|e[- ]?wallet|payment account|payout account|收款(?:账户|账号|姓名)|电子钱包|ชื่อบัญชี|tên tài khoản|nama akaun)/i;
  const supplied = /(?:my|mine is|here(?:'s| is)|name|number|account|รายละเอียด|บัญชี|số|tên|nama|nombor|账号|姓名|我的|[:=])[^\n]*\d(?:[\s.-]*\d){5}|[:=]\s*\[已隐藏\]/i;
  const idLabel = /(?:order\s*(?:ID|number|no\.?)|订单号|เลข(?:ที่)?คำสั่งซื้อ|mã đơn hàng|nombor pesanan)/i;
  function flags(m) {
    const t = value(m);
    const affirmative = !/[?？]|\b(?:will|when|after|if|not|later|no|before)\b|还没|尚未|如果|付款后|未付款|chưa|belum|hindi pa|ยังไม่/i.test(t);
    return {
      orderIdProvided: creator(m) && (m.orderIdProvided === true || (idLabel.test(t) || /^\d{16,}$/.test(t)) && /\d{10,}/.test(t) && !/product id|商品|产品/i.test(t)),
      orderScreenshotProvided: creator(m) && (m.orderScreenshotProvided === true || affirmative && /(?:here(?:'s| is)|attached|sent|uploaded|这是|已发|已附).{0,45}(?:order|payment|订单|付款).{0,22}(?:screenshot|receipt|截图|凭证)/i.test(t)),
      payoutComplete: creator(m) && (m.payoutComplete === true || affirmative && (((payoutLabels.test(t) && /(?:name|holder|姓名|ชื่อ|tên|nama)\s*[:=：]\s*[^\d\s][^\n]*$/im.test(t)) &&
         t.split(/[\n,，;]/).some(part=>!idLabel.test(part) && /(?:gcash|maya|promptpay|tng|duitnow|wallet|收款(?:账户|账号))\s*(?:number|no\.?|account|账号)?\s*[:=：-]?\s*\+?\d(?:[ -]?\d){6,14}(?!\d)/i.test(part))) || /(?:sent|provided|shared).{0,35}(?:payout|wallet|refund account) details|已(?:经)?(?:提供|发送).{0,12}收款资料/i.test(t))),
      paymentConfirmed: creator(m) && (m.paymentConfirmed === true || t.split(/[.!?。！？;；\n]/).some(part=>
        !/\b(?:will|when|if|not|never|before|after|until)\b|还没|尚未|如果|付款后|未付款|chưa|belum|hindi pa|ยังไม่/i.test(part) &&
        !/^(?:did|have|what if|how|when|why|can|do)\b/i.test(part.trim()) && /\bi(?:'ve| have)? (?:already |just )?paid\b|\bpayment (?:completed|successful|confirmed)\b|\bpaid (?:already|na)\b|nabayaran ko na|(?:已经|刚刚|我已|已)(?:付款|支付)|(?:จ่ายเงิน|ชำระเงิน)แล้ว|đã (?:thanh toán|trả tiền)|(?:sudah|dah) bayar/i.test(part)))
    };
  }
  function redact(text) {
    return String(text || '').split('\n').map(line => {
      if (payoutLabels.test(line) && supplied.test(line)) return '[收款资料已隐藏]';
      if (/(?:payee name|wallet name|account holder|收款人(?:姓名)?|ชื่อบัญชี|tên chủ tài khoản|nama pemegang akaun)\s*[:=：]/i.test(line)) return '[收款资料已隐藏]';
      return line.replace(/\b\d{16,24}\b/g, '[已隐藏]');
    }).join('\n');
  }
  g.BDC_SCENE_EVIDENCE = {bd, creator, value, flags, redact};
  if (typeof module !== 'undefined') module.exports = g.BDC_SCENE_EVIDENCE;
})(globalThis);

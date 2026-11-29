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

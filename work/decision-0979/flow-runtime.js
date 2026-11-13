const LANG={PH:'PH',PH_SWIM:'PH',TH:'TH',TH_SWIM:'TH',VN:'VN',MY:'MY'};
const language=shop=>LANG[shop]||'PH';
const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
const head=s=>norm(s).replace(/[^\p{L}\p{N}]/gu,'').slice(0,24);
const TRANSLATED='AI译文，待当地 BD 校对';
// 规则卡片：方案 A（qq,1→qq,2→qq,3 依次发送）+ 方案 B（qq,4 单独一条）
function card(q,shop,scene,order){const lang=language(shop),l=q.languages[lang];/* 0.9.63：卡片上不再显示来源，只保留「AI译文待校对」 */const notes=[];if(l.translation)notes.push(TRANSLATED);return{id:q.id,sourceId:q.code,scene,text:l.text,th:l.text,en:l.en||'',zh:(q.zhByLang&&q.zhByLang[lang])||q.zh,note:notes.join('；'),decisionEntry:true,sendOrder:order||'',translation:!!l.translation};}
function qqItems(shop){const Q=DATA.QQ;return[card(Q.qq1,shop,'方案A · 依次发送 1/3 · qq,1 '+Q.qq1.title,'1/3'),card(Q.qq2,shop,'方案A · 依次发送 2/3 · qq,2 '+Q.qq2.title,'2/3'),card(Q.qq3,shop,'方案A · 依次发送 3/3 · qq,3 '+Q.qq3.title,'3/3'),card(Q.qq4,shop,'方案B · 单独发送 · qq,4 '+Q.qq4.title,'')];}
function stepItem(shop,n){const st=DATA.STEPS[n-1],l=(DATA.STEP_TEXT[shop]||DATA.STEP_TEXT[language(shop)==='TH'?'TH':language(shop)==='VN'?'VN':language(shop)==='MY'?'MY':'PH'])[n-1];const notes=[];if(l.translation)notes.push(TRANSLATED);return{id:'BSF'+n,sourceId:'BSF'+n,scene:'优惠券下单 第'+n+'/6步 · '+st.title,text:l.text,th:l.text,en:l.en||'',zh:st.zh,note:notes.join('；'),decisionEntry:true,step:n,translation:!!l.translation};}
// 已知话术的开头，用来认出 BD 发过哪一条
const KNOWN=[];for(const q of Object.values(DATA.QQ))for(const l of Object.values(q.languages))KNOWN.push([head(l.text),0]);for(const list of Object.values(DATA.STEP_TEXT))list.forEach((l,i)=>KNOWN.push([head(l.text),i+1]));
const RE={
 order:/order number|order no|หมายเลขคำสั่งซื้อ|mã đơn|nombor pesanan|订单号/i,
 receive:/receiv|natanggap|ได้รับสินค้า|nhận được|menerima|收到/i,
 contact:/contact|makipag|ติดต่อ|liên hệ|hubungi|联系/i,
 refund:/refund|คืนเงิน|hoàn tiền|bayaran balik|退款|返款/i,
 video:/video|วิดีโอ|视频/i,
 service:/customer service|客服|ฝ่ายบริการลูกค้า|chăm sóc khách hàng|khidmat pelanggan|kumuha ng voucher|get coupon|รับคูปอง|tuntut kupon|mã giảm giá/i,
 cart:/\bcart\b|troli|ตะกร้า|giỏ hàng|购物车/i,
 coupon:/coupon|voucher|คูปอง|kupon|phiếu|mã giảm|优惠券|券/i,
 guide:/(guide|gagabayan|แนะนำ|hướng dẫn|membimbing|指导|教你).{0,80}(coupon|voucher|คูปอง|phiếu|kupon|券)/i,
 intro:/buy[- ]?first|bumili muna|bili muna|ซื้อก่อน|mua trước|beli dahulu|先买后|先购买|先买样/i,
};
// BD 这条消息是哪一步：0=买样返款介绍（qq）；1~6=优惠券下单步骤；-1=都不是
// 这条 BD 消息是不是买样返款介绍（qq,1~qq,4 原文，或同时讲「先买」和「退款」）
const REFUND_WORD=/refund|退款|返款|全额退|คืนเงิน|hoàn tiền|ibabalik|bayaran balik|i-?refund/i;
const INTRO_HEADS=(DATA.INTRO_TEXTS||[]).map(head);
function isIntro(text){const h=head(text),t=String(text||'');if(h.length>=12&&(KNOWN.some(([k,v])=>v===0&&k&&(k.startsWith(h)||h.startsWith(k)))||INTRO_HEADS.some(k=>k&&(k.startsWith(h)||h.startsWith(k)))))return true;return RE.intro.test(t)&&REFUND_WORD.test(t);}
function stepOf(text){const h=head(text);if(h.length>=12){const hit=KNOWN.find(([k])=>k&&(k.startsWith(h)||h.startsWith(k)));if(hit)return hit[1];}const t=String(text||'');
 if(RE.order.test(t))return 4;if(RE.receive.test(t)&&RE.contact.test(t)&&RE.refund.test(t))return RE.video.test(t)?6:5;if(RE.video.test(t)&&/24|refund|คืนเงิน|hoàn tiền|bayaran balik|退款|返款/i.test(t))return 6;
 if(RE.service.test(t)||RE.coupon.test(t)&&RE.cart.test(t))return 3;/* 领券、领券后回购物车再截图都算第3步 */if(RE.cart.test(t))return 2;if(RE.guide.test(t))return 1;if(RE.intro.test(t))return 0;return -1;}
const NO=/\b(?:not|no|don'?t|ayaw|hindi)\b|ไม่|không|tak |tidak|不/i;
const RECEIVED=/received|natanggap|dumating na|ได้รับ.{0,12}แล้ว|ถึงแล้ว|đã nhận|dah sampai|sudah terima|dah terima|收到了|到货/i,POSTED=/posted|uploaded|tapos na|na-post|โพสต์แล้ว|เสร็จแล้ว|đã đăng|xong|dah siap|dah post|发了|拍好|https?:\/\//i;
const isImage=t=>/^\[(?:图片|视频|图片\/媒体)\]$/.test(String(t||'').trim());
// Interest in a free sample is not purchase/refund consent.
function freeSampleRequest(text){const t=String(text||'');if(/(?:already|have) (?:got|received)|已(?:经)?(?:收货|收到)|natanggap ko na/i.test(t))return false;
 return /(?:free|complimentary)\s*sample|libreng\s*sample|sample\s*(?:na\s*)?(?:libre|lang)|免费样品|免费样本/i.test(t)&&!/not (?:asking|requesting|interested)|don'?t (?:want|need)|不(?:要|需要).{0,5}免费样品/i.test(t);}
function explicitConsent(t,lastBD){if(freeSampleRequest(t)||NO.test(t)||/[?？]\s*$/.test(t))return false;
 const clear=/\b(?:i (?:agree|accept)|i(?:'ll| will) (?:buy|purchase|pay)|agreed|agree to (?:buy|purchase)|willing to (?:buy|purchase|pay))\b|我(?:同意|愿意)(?:先买|购买|买样|先付款)|同意买样返款|đồng ý|setuju|ตกลง/i;
 const short=/^(?:ok(?:ay|ie)?|sure|yes|yup|yeah|sige(?: po)?|oo|opo|cge|game|ได้ค่ะ|ได้ครับ|โอเคค่ะ|โอเคครับ|ได้|โอเค|ค่ะ|ครับ|được|ok ạ|boleh|baik|好(?:的)?|可以|同意)[\s,.!，。！🥰😊👍🙏]*(?:dear|po)?[\s,.!，。！]*$/i;
 return isIntro(lastBD)&&(clear.test(t)||short.test(t.trim()));}
// 按聊天判断买样返款走到哪：agreed=达人已同意；bdStep=BD 已发到第几步；next=该发第几步；waiting=等达人完成 bdStep
function detect(messages){const rows=(messages||[]).filter(m=>m&&['bd','creator','我方','达人'].includes(m.sender||m.role));let intro=false,agreed=false,bd=0,done=0,lastBD='';const basis=[];
 for(const m of rows){const who=m.sender||m.role,t=String(m.text||'');
  if(who==='bd'||who==='我方'){lastBD=t;const s=stepOf(t);if(s===0&&!intro&&isIntro(t)){intro=true;basis.push('BD已发买样返款介绍「'+t.replace(/\s+/g,' ').slice(0,30)+'…」');}if(agreed&&s>=1&&s>bd){bd=s;basis.push('BD已发第'+s+'步');}continue;}
  if((freeSampleRequest(t)||(/(?:don'?t|do not|not willing|不(?:同意|接受|愿意)|hindi).{0,30}(?:buy|pay|purchase|先买|买样|付款|bumili)/i.test(t)))&&done<4){if(agreed)basis.push('达人重新索要免费样品，未见订单完成证据，不沿用旧同意');agreed=false;bd=0;done=0;continue;}
  if(intro&&!agreed&&explicitConsent(t,lastBD)){agreed=true;basis.push('达人同意：「'+t.slice(0,30)+'」');continue;}
  if(!agreed)continue;
  if((bd===2||bd===3)&&isImage(t)&&done<bd){done=bd;basis.push('第'+bd+'步后达人发了截图');}
  else if(bd===4&&(/\d{12,}/.test(t)||RE.order.test(t)||isImage(t))&&done<4){done=4;basis.push('达人发了订单号/订单截图');}
  if(bd>=4&&RECEIVED.test(t)&&done<5){done=5;basis.push('达人说已收货');}
  if(bd===6&&POSTED.test(t)&&done<6){done=6;basis.push('达人说视频已发布');}
 }
 if(!agreed)return{version:DATA.version,intro,agreed:false,bdStep:bd,next:null,waiting:false,complete:false,basis};
 let next,waiting=false;if(bd<1)next=1;else if(bd===1)next=2;else if(done>=bd)next=bd+1;else{next=bd;waiting=true;}
 const complete=next>6;return{version:DATA.version,intro,agreed:true,bdStep:bd,done,next:complete?null:next,waiting,complete,basis};}
// ===== 已合作的免费样品达人（0.9.64）：BD 发过「批准 / 打包 / 发货」或「要求 / 催发视频（收到货后、广告代码）」=====
const REFUND_TALK=/退款|返款|券|下单|订单号|付款|买样|先买|refund|coupon|voucher|buy[- ]?first|order number|bayaran balik|beli dahulu|kupon|คืนเงิน|คูปอง|ซื้อก่อน|hoàn tiền|phiếu giảm|mã giảm|mua trước|ibabalik|i-?refund|bumili muna/i;
const SAMP=/sample|product|item|package|parcel|bag|goods|order|样品|商品|产品|包裹|货|สินค้า|ตัวอย่าง|พัสดุ|sản phẩm|mẫu|gói hàng|hàng|produkto|produk|sampel|bungkusan|barang|bag/i;
const APPROVED=/approved|已获批准|已批准|审核通过|อนุมัติ|na-?approve|naaprubahan|inaprubahan|đã được (?:phê )?duyệt|diluluskan/i;
const SHIPPED=/packed|been shipped|will be shipped|ship(?:ped)? (?:out )?tomorrow|sent out|dispatched|已打包|打包完毕|打包好|已发货|明天发货|预计.{0,6}发货|已寄出|已经寄出|寄出|แพ็ค|จัดส่ง(?:แล้ว|พรุ่งนี้|ออกไป)|ส่งออกไปแล้ว|ส่งสินค้า(?:ให้)?แล้ว|naka-?pack|naipadala na|ipapadala (?:na|bukas)|đã đóng gói|giao (?:vào )?ngày mai|đã gửi (?:đi|hàng)|telah dibungkus|dihantar esok|telah dihantar|sudah dihantar|dah hantar|dah pos/i;
const VIDEO=/video|视频|วิดีโอ|คลิป|bidyo/i;
const AD_CODE=/ad ?code|广告代码|投流码|โค้ด(?:โฆษณา)?|mã quảng cáo|kod iklan|spark code|video code/i;
const RECEIPT=/(?:receiv\w*|natanggap|ได้รับ|nhận được|terima|收到)\W{0,3}.{0,25}(?:sample|product|item|package|parcel|bag|goods|样品|产品|商品|货|包裹|สินค้า|ตัวอย่าง|sản phẩm|mẫu|produkto|produk|sampel|barang)|(?:sample|product|item|package|parcel|bag|goods|样品|产品|商品|包裹|สินค้า|sản phẩm|produkto|produk)\w*.{0,25}(?:arrived|delivered|has been shipped|was shipped|已到|到了|已发货|已经发货|寄出|已签收)/i;
const NOT_YET_VIDEO=/(?:haven'?t|not yet|还没|ยังไม่|chưa|belum|hindi pa|forg[eo]t|忘)\W{0,3}.{0,30}(?:video|视频|วิดีโอ|shoot|拍|发布视频|quay|rakam|gumawa ng video)/i;
const SHIPPED_AGO=/(?:shipped|sent out|dispatched|发货|寄出|จัดส่ง|đã gửi|dihantar|naipadala).{0,30}(?:a while|some time|long time|ago|一段时间|很久|นานแล้ว|lâu|lama|matagal)/i;
// 拒绝 / 资质不达标的消息（会讲「挂橱窗、发视频就能出单」）不是已合作
const REJECT_MSG=/unable to provide (?:free )?samples?|can(?:no|')t (?:provide|offer|give) (?:you )?(?:a )?free samples?|not (?:yet )?(?:meet|reach)\w*.{0,30}(?:criteria|standard|requirement)|hindi pa umaabot|hindi (?:pa )?(?:kami )?(?:makapagbibigay|makakapagbigay)|无法提供免费样品|不能提供免费样品|暂不能免费|未达到.{0,8}(?:标准|要求)|还没有达到.{0,10}标准|ยังไม่ถึงเกณฑ์|chưa đạt tiêu chuẩn|belum mencapai standard|tidak dapat (?:memberikan|menyediakan) sampel/i;
const AGREE_Q=/agree\?|do you agree|if you agree|同意吗|你同意|可以吗|能做到|interested|感兴趣|ok ba|okay ba|pwede ba|maaari (?:po )?ba|interesado|mag-?reply|reply to me|回复我|ได้ไหม|ตกลงไหม|ไหมคะ|หรือไม่|สนใจ|ตอบกลับ|đồng ý không|có đồng ý|quan tâm|setuju\?|boleh\?|berminat|sanggup|willing/i;
// 「样品都发完了」是拒绝，不是已合作
const SOLD_OUT=/sold out|all (?:the )?(?:free )?samples have been sent|已(?:经)?(?:全部)?(?:寄|发)完|发完了|没有(?:样品)?了|หมดแล้ว|hết (?:mẫu|hàng)|habis|ubos na/i;
// 哪一类：shipped=批准/打包/发货；video=要求或催发视频；''=不是
function freeSampleKind(text){const t=String(text||'');if(!t.trim()||REFUND_TALK.test(t)||SOLD_OUT.test(t)||REJECT_MSG.test(t))return'';const h=head(t);if(h.length>=12&&KNOWN.some(([k])=>k&&(k.startsWith(h)||h.startsWith(k))))return'';
 if((APPROVED.test(t)||SHIPPED.test(t))&&SAMP.test(t))return'shipped';if(VIDEO.test(t)&&!AGREE_Q.test(t)&&(AD_CODE.test(t)||RECEIPT.test(t)||NOT_YET_VIDEO.test(t)||SHIPPED_AGO.test(t)))return'video';return'';}
function detectFreeSample(messages){const rows=(messages||[]).filter(m=>m&&['bd','我方'].includes(m.sender||m.role));let hit=null;
 /* 依据优先用「批准 / 发货」那条（最早一条），没有就用最近一条催视频 */for(const m of rows){const kind=freeSampleKind(m.text);if(!kind||hit?.kind==='shipped')continue;hit={kind,time:String(m.time||m.date||''),quote:String(m.text).replace(/\s+/g,' ').trim().slice(0,60)};}
 return hit?{matched:true,...hit,label:{shipped:'样品批准 / 打包 / 发货',video:'要求 / 催发视频'}[hit.kind]}:{matched:false};}
function videoItems(shop){const list=DATA.FREE_VIDEO[shop]||DATA.FREE_VIDEO[{TH:'TH',VN:'VN',MY:'MY'}[language(shop)]||'PH'];return list.map((e,i)=>({id:'FSV'+(i+1),sourceId:e.id,scene:'免费样品 · 催发带货视频 · '+e.scene,text:e.text,th:e.text,en:e.en||'',zh:e.zh,note:'',decisionEntry:true}));}
// 卡片是否在向达人索要银行卡号 / 银行账号（说明退款到账不算）
const BANK=/bank\s*(?:card|account)|card\s*(?:number|no)|account\s*number|银行卡|卡号|银行账号|银行账户|บัญชีธนาคาร|เลขบัญชี|số tài khoản|số thẻ|tài khoản ngân hàng|thẻ ngân hàng|akaun bank|nombor akaun|numero ng (?:bank|card)/i,ASK=/send|provide|give|share|tell|ipadala|ibigay|pakibigay|ส่ง(?:มา|ให้|เลข)|กรุณาส่ง|โปรดส่ง|แจ้ง|ขอเลข|ขอข้อมูล|gửi|cung cấp|hantar|berikan|beri|提供|发给|告诉|发送/i;
function asksBankCard(text){const t=String(text||'');if(!BANK.test(t))return false;return t.split(/(?<=[.!?。！？\n])/).some(s=>BANK.test(s)&&ASK.test(s));}
g.BDC_BUYFLOW={DATA,language,qqItems,stepItem,stepOf,detect,freeSampleRequest,explicitConsent,asksBankCard,TRANSLATED,freeSampleKind,detectFreeSample,videoItems,REFUND_TALK,isIntro};if(typeof module!=='undefined')module.exports=g.BDC_BUYFLOW;

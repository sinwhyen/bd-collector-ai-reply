const LANG={PH:'PH',PH_SWIM:'PH',TH:'TH',TH_SWIM:'TH',VN:'VN',MY:'MY'};
const language=shop=>LANG[shop]||'PH';
const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
const head=s=>norm(s).replace(/[^\p{L}\p{N}]/gu,'').slice(0,24);
const TRANSLATED='AI译文，待当地 BD 校对';
// 规则卡片：方案 A（qq,1→qq,2→qq,3 依次发送）+ 方案 B（qq,4 单独一条）
function card(q,shop,scene,order){const lang=language(shop),l=q.languages[lang];const notes=['来源：'+(l.source.sheet?l.source.file+' '+l.source.sheet+'!'+l.source.cell:'')+(l.source.from?'参考 '+l.source.from:'')];if(l.translation)notes.push(TRANSLATED);if(l.substitute)notes.push(l.substitute);return{id:q.id,sourceId:q.code,scene,text:l.text,th:l.text,en:'',zh:(q.zhByLang&&q.zhByLang[lang])||q.zh,note:notes.join('；'),decisionEntry:true,sendOrder:order||'',translation:!!l.translation};}
function qqItems(shop){const Q=DATA.QQ;return[card(Q.qq1,shop,'方案A · 依次发送 1/3 · qq,1 '+Q.qq1.title,'1/3'),card(Q.qq2,shop,'方案A · 依次发送 2/3 · qq,2 '+Q.qq2.title,'2/3'),card(Q.qq3,shop,'方案A · 依次发送 3/3 · qq,3 '+Q.qq3.title,'3/3'),card(Q.qq4,shop,'方案B · 单独发送 · qq,4 '+Q.qq4.title,'')];}
function stepItem(shop,n){const st=DATA.STEPS[n-1],l=(DATA.STEP_TEXT[shop]||DATA.STEP_TEXT[language(shop)==='TH'?'TH':language(shop)==='VN'?'VN':language(shop)==='MY'?'MY':'PH'])[n-1];const notes=['流程表：优惠券下单 第'+n+'/6步'];if(l.source.library)notes.push('话术库 '+l.source.library+' #'+l.source.id+'（'+l.source.scene+'）');if(l.translation)notes.push(TRANSLATED+'（参考 '+l.source.from+'）');return{id:'BSF'+n,sourceId:'BSF'+n,scene:'优惠券下单 第'+n+'/6步 · '+st.title,text:l.text,th:l.text,en:'',zh:st.zh,note:notes.join('；'),decisionEntry:true,step:n,translation:!!l.translation};}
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
function stepOf(text){const h=head(text);if(h.length>=12){const hit=KNOWN.find(([k])=>k&&(k.startsWith(h)||h.startsWith(k)));if(hit)return hit[1];}const t=String(text||'');
 if(RE.order.test(t))return 4;if(RE.receive.test(t)&&RE.contact.test(t)&&RE.refund.test(t))return RE.video.test(t)?6:5;if(RE.video.test(t)&&/24|refund|คืนเงิน|hoàn tiền|bayaran balik|退款|返款/i.test(t))return 6;
 if(RE.service.test(t)||RE.coupon.test(t)&&RE.cart.test(t))return 3;/* 领券、领券后回购物车再截图都算第3步 */if(RE.cart.test(t))return 2;if(RE.guide.test(t))return 1;if(RE.intro.test(t))return 0;return -1;}
const AGREE=/^(?:ok(?:ay|ie)?|sure|yes|yup|yeah|sige|g|game|oo|opo|cge|pwede|ได้|โอเค|ตกลง|ค่ะ|ครับ|được|đồng ý|ok ạ|boleh|setuju|baik|好|可以|同意)(?![a-z])/i,AGREE_ANY=/\b(?:agree|interested|willing|i'?m in|game ako)\b|sige po|ได้ค่ะ|ได้ครับ|สนใจ|đồng ý|boleh|setuju|可以的|同意/i,NO=/\b(?:not|no|don'?t|ayaw|hindi)\b|ไม่|không|tak |tidak|不/i;
const RECEIVED=/received|natanggap|dumating na|ได้รับ.{0,12}แล้ว|ถึงแล้ว|đã nhận|dah sampai|sudah terima|dah terima|收到了|到货/i,POSTED=/posted|uploaded|tapos na|na-post|โพสต์แล้ว|เสร็จแล้ว|đã đăng|xong|dah siap|dah post|发了|拍好|https?:\/\//i;
const isImage=t=>/^\[(?:图片|视频|图片\/媒体)\]$/.test(String(t||'').trim());
// 按聊天判断买样返款走到哪：agreed=达人已同意；bdStep=BD 已发到第几步；next=该发第几步；waiting=等达人完成 bdStep
function detect(messages){const rows=(messages||[]).filter(m=>m&&['bd','creator','我方','达人'].includes(m.sender||m.role));let intro=false,agreed=false,bd=0,done=0;const basis=[];
 for(const m of rows){const who=m.sender||m.role,t=String(m.text||'');
  if(who==='bd'||who==='我方'){const s=stepOf(t);if(s===0&&!intro){intro=true;basis.push('BD已发买样返款介绍');}if(s>=1&&s>bd){bd=s;agreed=true;basis.push('BD已发第'+s+'步');}continue;}
  if(intro&&!agreed&&!NO.test(t)&&(AGREE.test(t.trim())||AGREE_ANY.test(t))){agreed=true;basis.push('达人同意：「'+t.slice(0,30)+'」');continue;}
  if(!agreed)continue;
  if((bd===2||bd===3)&&isImage(t)&&done<bd){done=bd;basis.push('第'+bd+'步后达人发了截图');}
  else if(bd===4&&(/\d{12,}/.test(t)||RE.order.test(t)||isImage(t))&&done<4){done=4;basis.push('达人发了订单号/订单截图');}
  if(bd>=4&&RECEIVED.test(t)&&done<5){done=5;basis.push('达人说已收货');}
  if(bd===6&&POSTED.test(t)&&done<6){done=6;basis.push('达人说视频已发布');}
 }
 if(!agreed)return{version:DATA.version,intro,agreed:false,bdStep:bd,next:null,waiting:false,complete:false,basis};
 let next,waiting=false;if(bd<1)next=1;else if(bd===1)next=2;else if(done>=bd)next=bd+1;else{next=bd;waiting=true;}
 const complete=next>6;return{version:DATA.version,intro,agreed:true,bdStep:bd,done,next:complete?null:next,waiting,complete,basis};}
// 卡片是否在向达人索要银行卡号 / 银行账号（说明退款到账不算）
const BANK=/bank\s*(?:card|account)|card\s*(?:number|no)|account\s*number|银行卡|卡号|银行账号|银行账户|บัญชีธนาคาร|เลขบัญชี|số tài khoản|số thẻ|tài khoản ngân hàng|thẻ ngân hàng|akaun bank|nombor akaun|numero ng (?:bank|card)/i,ASK=/send|provide|give|share|tell|ipadala|ibigay|pakibigay|ส่ง(?:มา|ให้|เลข)|กรุณาส่ง|โปรดส่ง|แจ้ง|ขอเลข|ขอข้อมูล|gửi|cung cấp|hantar|berikan|beri|提供|发给|告诉|发送/i;
function asksBankCard(text){const t=String(text||'');if(!BANK.test(t))return false;return t.split(/(?<=[.!?。！？\n])/).some(s=>BANK.test(s)&&ASK.test(s));}
g.BDC_BUYFLOW={DATA,language,qqItems,stepItem,stepOf,detect,asksBankCard,TRANSLATED};if(typeof module!=='undefined')module.exports=g.BDC_BUYFLOW;

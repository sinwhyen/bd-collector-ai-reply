(function(g){'use strict';
const H='[已隐藏]';
const sensitive=/(?:recipient|username|name)\s*[:：=]|cookie|sid[_-]?ucp|token|authorization|bearer|api[_ -]?key|password|session[_-]?id|身份证|信用卡|passport|credit.?card|bank.?account|账号|账户|收款|gcash|recipient|my name is|姓名|真实姓名|ชื่อจริง|nomor rekening|nombor akaun|street|\bst\.?\s*\d|\broad\b|\bavenue\b|\bbarangay\b|\bbrgy\b|\bpostcode\b|\bzip\s*code\b|ถนน|ตำบล|อำเภอ|จังหวัด|\bjalan\b|\btaman\b|(?:\d[^\n]{0,30}\b(?:soi|moo|rd|ave|lorong)\b)/i;
function scrub(value,aliases=[]){let text=String(value||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'');
 const contextual=typeof module!=='undefined'&&module.exports?require('./context-planner.js'):g.BDC_CONTEXT;if(contextual)text=contextual.redact(text,aliases).text;
 if(sensitive.test(text.replace(/\[已隐藏[^\]]*\]/g,''))||(/address|alamat|ที่อยู่|地址|住址|收件/i.test(text)&&(/[:：=]|\d|\n|\bmy address\b|\balamat ko\b|地址是|ที่อยู่ของ/i.test(text))))return H;
 for(const name of aliases.filter(Boolean).sort((a,b)=>String(b).length-String(a).length)){const escaped=String(name).normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&');if(escaped)text=text.replace(new RegExp('(?<![\\p{L}\\p{N}_])'+escaped+'(?![\\p{L}\\p{N}_])','giu'),'达人');}
 text=text.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,H);
 return text.replace(/(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9.-]+\.(?:com|net|org|co|io|me|ph|th|my)(?:\/\S*)?/gi,H).replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,H).replace(/@[\p{L}\p{N}_.-]+/gu,'达人').replace(/(?:\+?\d[\d() .-]{5,}\d)/g,m=>(m.match(/\d/g)||[]).length>=7?H:m).replace(/\b[A-Za-z0-9_+/=-]{32,}\b/g,H);
}
function messages(rows,aliases=[]){return (rows||[]).slice(-20).filter(m=>['bd','creator','system','我方','达人','系统'].includes(m.sender||m.role)).map(m=>({role:['bd','我方'].includes(m.sender||m.role)?'我方':['creator','达人'].includes(m.sender||m.role)?'达人':'系统',time:/^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2})?(?:[ T]?\d{1,2}:\d{2}(?::\d{2})?)?$/.test(String(m.time||''))?String(m.time||''):'',text:scrub(m.text,aliases).slice(0,1800)}));}
function payload(value,aliases=[]){return {shopCode:String(value.shopCode||'').slice(0,20),shopId:/^\d{1,30}$/.test(String(value.shopId||''))?String(value.shopId):'',shopRegion:/^(TH|PH|MY|VN)$/.test(String(value.shopRegion||'').toUpperCase())?String(value.shopRegion).toUpperCase():'',shop:scrub(value.shop,aliases).slice(0,100),category:['箱包','泳衣'].includes(value.category)?value.category:'箱包',purpose:value.purpose==='opener'?'opener':'reply',messages:messages(value.messages,aliases),ruleIds:(value.ruleIds||[]).filter(Number.isInteger).slice(0,3)};}
const forbidden=/5\s*(?:stars?|星)|五星|好评|评价返现|带图评价|review\s*(?:reward|cashback)|positive\s*review|five.star|good.review|leave.{0,12}review|5\s*ดาว|ห้าดาว|(?:5|lima)\s*bintang|ulasan.{0,12}positif/i;
const dispute=/refund|dispute|complain|scam|fraud|angry|退款|纠纷|投诉|骗子|返款|คืนเงิน|ร้องเรียน|bayad.*balik|pemulangan|aduan|pulangkan|bayaran.balik|reklamo|ibalik.*bayad|not sure|uncertain|ไม่แน่ใจ|hindi sigurado|tak pasti/i;
const steps=['开场','介绍合作','寄样','收集地址','发货跟进','催发视频','复购 / 长期合作'];
g.BDC_AI_PRIVACY={scrub,messages,payload,forbidden,dispute,steps};if(typeof module!=='undefined')module.exports=g.BDC_AI_PRIVACY;
})(globalThis);

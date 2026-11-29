(function(g){'use strict';
const H='[已隐藏]',FORBIDDEN=/5\s*(?:stars?|星)|five[ -]?star|五星|好评|评价返现|带图评价|positive\s*review|review.{0,16}(?:reward|cashback)|(?:reward|cashback).{0,16}review|5\s*ดาว|ห้าดาว|lima\s*bintang/i;
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function scrub(value,aliases=[]){let t=String(value||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\[已隐藏[^\]]*\]/g,H).replace(/\[达人\]/g,'达人'),hits=[];const add=(rule)=>hits.push(rule);
 t=t.replace(/(?:cookie|sid[_-]?ucp|authorization|api[_ -]?key|password|access[_-]?token|refresh[_-]?token|token|secret|session[_-]?id|密码|密钥)\s*[:=：]\s*(?!\s*\[已隐藏\])[^\n]+|\b(?:Bearer|Basic)\s+[\w+/=.-]+|\bsk[-_][\w-]{8,}/gi,()=>{add('CREDENTIAL');return H;});
 const protectedValues=[];const protect=v=>'§V'+(protectedValues.push(v)-1)+'§';
 t=t.replace(/(?:USD|PHP|THB|MYR|VND|₱|฿|\$|RM|₫)\s*\d[\d,.]*|\d+(?:\.\d+)?\s*[%％]|\b\d{19}\b|\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/gi,protect);
 for(const a of aliases.filter(x=>typeof x==='string'&&x.trim()&&!/^(账号|账户|姓名|用户名|达人|我方|account|name|username|\[已隐藏\])$/i.test(x.trim())).sort((a,b)=>b.length-a.length)){const rx=new RegExp('(?<![\\p{L}\\p{N}_])'+esc(a.normalize('NFKC'))+'(?![\\p{L}\\p{N}_])','giu');t=t.replace(rx,()=>{add('USERNAME');return'达人';});}
 t=t.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,()=>{add('EMAIL');return H;}).replace(/(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9.-]+\.(?:com|net|org|io|me|ph|th|my|vn)(?:\/\S*)?/gi,()=>{add('LINK');return H;}).replace(/@[\p{L}\p{N}_.-]+/gu,()=>{add('USERNAME');return'达人';});
 t=t.split('\n').map(line=>{
  const label=/((?:\b(?:recipient|username|full name|account number|bank account|gcash number|account|name)\b|姓名|收件人|身份证|账号|账户|用户名|บัญชี|tài khoản)\s*[:=：]\s*|\bmy name is\s+|(?:我的)?(?:姓名|名字)(?:是|叫)\s*|(?:我的)?账号(?:是|为)\s*)(.+)$/i;
  const match=line.match(label);
  if(match){const v=match[2].trim(),ordinary=/^(?:\[已隐藏\]|达人(?:$|[，。\s])|账号|账户|姓名|用户名|(?:your|my|the|can|please|required|optional|details|information)\b|可以|需要|请|我们|当前|平台|合作|资格|您|你的|暂不|不需要|已隐藏|个人信息|标签|字段|隐私|无需|不必|一个)/i.test(v);if(v&&!ordinary){add('IDENTITY_ACCOUNT');return line.replace(label,(_,prefix)=>prefix+H);}}
  line=line.replace(/((?:账号|账户|account\s*(?:number)?)\s*)(?:\d[\d -]{5,}|§V\d+§)/gi,(_,prefix)=>{add('IDENTITY_ACCOUNT');return prefix+H;});
  const address=line.match(/((?:address|alamat|ที่อยู่|địa chỉ|地址)\s*[:=：]\s*)(.*)$/i);
  if(address&&address[2].trim()&&!/^\[已隐藏\]/.test(address[2].trim())){add('ADDRESS');return line.replace(address[2],H);}
  if(!address&&/\b(?:street|barangay|brgy|postcode|zip code)\b/i.test(line)&&/\d/.test(line)){add('ADDRESS');return'Address: '+H;}
  return line;
 }).join('\n');
 // Keep amounts, percentages, dates and 19-digit product IDs. Account labels above win over this exception.
 t=t.replace(/(?:\+?\d[\d() .-]{5,}\d)/g,m=>{const n=(m.match(/\d/g)||[]).length;if(n>=7&&n<=15){add('PHONE');return H;}return m;});
 t=t.replace(/\b[A-Za-z0-9_+/=-]{40,}\b/g,()=>{add('CREDENTIAL');return H;});
 t=t.replace(/§V(\d+)§/g,(_,i)=>protectedValues[Number(i)]);
 return{text:t,rules:[...new Set(hits)],addressProvided:hits.includes('ADDRESS')};
}
function maskedSnippet(value,rule){let s=scrub(value).text;if(rule==='FORBIDDEN_REVIEW')s=s.replace(FORBIDDEN,'[已打码：评价相关内容]');return s.slice(0,100);}
// Formatting-only compatibility: preserve every string value; never invent missing fields.
function normalizeJSONFormatting(s){
 let out='',quoted=false,escape=false;
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(quoted){
   if(escape){out+=c;escape=false;continue;}
   if(c==='\\'){out+=c;escape=true;continue;}
   if(c==='"'){quoted=false;out+=c;continue;}
   if(c.charCodeAt(0)<32){out+='\\u'+c.charCodeAt(0).toString(16).padStart(4,'0');continue;}
   out+=c;continue;
  }
  if(c==='"')quoted=true;
  if(c===','){let j=i+1;while(j<s.length&&/\s/.test(s[j]))j++;if(s[j]==='}'||s[j]===']')continue;}
  out+=c;
 }
 return out;
}
function splitJSON(text,diagnostics={}){
 const s=String(text||'').trim();Object.assign(diagnostics,{parseMode:null,jsonCandidates:0,validJSONObjects:0,hasRepliesArray:false,jsonSyntaxError:null,jsonErrorPosition:null});
 if(s.length>2097152)throw Object.assign(Error('AI_OUTPUT_TOO_LARGE'),{code:'AI_OUTPUT_TOO_LARGE'});
 let attempts=0;
 function accept(v,mode,depth=0){
  if(depth>2)return null;
  if(typeof v==='string'){try{return accept(JSON.parse(v), 'string_json',depth+1);}catch{return null;}}
  if(!v||typeof v!=='object'||Array.isArray(v))return null;
  diagnostics.validJSONObjects++;
  if(depth===0 && !diagnostics.rootFields){diagnostics.rootFields=['analysis','replies','best','handoff','reason','data','result','output','response'].filter(k=>Object.hasOwn(v,k));diagnostics.repliesType=Object.hasOwn(v,'replies')?(Array.isArray(v.replies)?'array':typeof v.replies):'missing';}
  if(Object.hasOwn(v,'replies')&&typeof v.replies==='string'){try{const a=JSON.parse(v.replies);if(Array.isArray(a))v={...v,replies:a};}catch{}}
  if(Object.hasOwn(v,'replies')&&Array.isArray(v.replies)){diagnostics.hasRepliesArray=true;diagnostics.parseMode=mode;return v;}
  // Accept an alternate list name only when the actual candidate records and decision fields exist.
  if(!Object.hasOwn(v,'replies') && Number.isInteger(v.best) && typeof v.handoff==='boolean' && v.analysis){
   const lists=['candidates','responses','suggestions'].filter(key=>Object.hasOwn(v,key));
   if(lists.length===1){
    const candidates=v[lists[0]];
    if(Array.isArray(candidates) && candidates.length===3 && candidates.every(item=>item && ['local','en','zh','why'].every(key=>typeof item[key]==='string' && item[key].trim()))){
     diagnostics.hasRepliesArray=true;
     diagnostics.parseMode='named_candidate_list';
     return {...v,replies:candidates};
    }
   }
  }
  // Only unwrap valid JSON containers. Never invent replies, analysis, best, or handoff.
  for(const key of ['data','result','output','response'])if(Object.hasOwn(v,key)){const found=accept(v[key],'wrapped_json',depth+1);if(found)return found;}
  return null;
 }
 function parse(value,mode){if(++attempts>128)return null;diagnostics.jsonCandidates++;try{return accept(JSON.parse(value),mode);}catch(e){if(mode==='direct_json'&&e instanceof SyntaxError){const message=String(e.message);diagnostics.jsonSyntaxError=/Unterminated string/i.test(message)?'unterminated_string':/Unexpected end/i.test(message)?'unexpected_end':/Bad.*escape/i.test(message)?'invalid_escape':/Expected.*property|double.quoted/i.test(message)?'expected_property':/Expected.*(?:comma|','|'}'|']')/i.test(message)?'expected_separator':/Unexpected token/i.test(message)?'unexpected_token':/not valid JSON/i.test(message)?'not_json':'json_syntax';const position=message.match(/position (\d+)/);if(position)diagnostics.jsonErrorPosition=Number(position[1]);}return null;}}
 let found=parse(s,'direct_json');if(found)return found;
 const stack=[];let inString=false,escape=false;
 for(let i=0;i<s.length&&attempts<=128;i++){
  const c=s[i];
  if(inString){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')inString=false;continue;}
  if(c==='"'&&stack.length){inString=true;continue;}
  if(c==='{'){if(stack.length>=64)break;stack.push(i);}
  else if(c==='}'&&stack.length){const start=stack.pop();found=parse(s.slice(start,i+1),'fragment_json');if(found)return found;}
 }
 // Retry parsing locally only for lossless formatting defects, never another model call.
 if(!diagnostics.formatCompatibilityAttempted){
  const normalized=normalizeJSONFormatting(s);
  if(normalized!==s){const next={formatCompatibilityAttempted:true};try{const value=splitJSON(normalized,next);Object.assign(diagnostics,next,{formatCompatibility:'escaped_controls_or_trailing_commas'});return value;}catch{}}
 }
 diagnostics.outputShape=diagnostics.validJSONObjects>0?'json_without_replies':(/[\{\[]/.test(s)?'malformed_json_or_text':'plain_text_without_json');
 throw Object.assign(Error('AI_JSON_PARSE'),{code:'AI_JSON_PARSE'});
}
function numbers(text){return[...new Set((String(text).match(/\d+(?:\.\d+)?/g)||[]))];}
function checkReply(reply,{reviewFilter=true,supportedNumbers=[],addressProvided=false,confirmedPolicy=false,policyTerms={},aliases=[]}={}){const issues=[],out={};for(const k of ['local','en','zh','why']){const raw=String(reply[k]||'');if(k!=='why'&&raw.length>2000)issues.push({rule:'MESSAGE_TOO_LONG',field:k,masked:'候选超过2000字符，请人工缩短'});if(typeof reply[k]!=='string'||!raw.trim())issues.push({rule:'TEXT_SCHEMA',field:k,masked:'候选字段缺失或为空'});const clean=scrub(raw,aliases);out[k]=clean.text;for(const rule of clean.rules)issues.push({rule,field:k,masked:maskedSnippet(clean.text,rule)});if(reviewFilter&&FORBIDDEN.test(raw)){issues.push({rule:'FORBIDDEN_REVIEW',field:k,masked:maskedSnippet(raw,'FORBIDDEN_REVIEW')});out[k]=out[k].replace(FORBIDDEN,'[已打码：评价相关内容]');}}
 for(const k of ['local','en','zh']){const text=out[k];const unknown=numbers(text).filter(n=>!supportedNumbers.includes(n));if(unknown.length)issues.push({rule:'UNSUPPORTED_BUSINESS_NUMBER',field:k,masked:text.replace(/\d+(?:\.\d+)?/g,'[数值待确认]').slice(0,100)});
  if(addressProvided&&/(?:please|could you|can you|paki).{0,25}(?:send|provide|give).{0,20}(?:address|alamat)|请.{0,12}(?:提供|发送).{0,8}地址/i.test(text))issues.push({rule:'REASK_PROVIDED_ADDRESS',field:k,masked:maskedSnippet(text,'REASK_PROVIDED_ADDRESS')});
  if(!confirmedPolicy&&/\b(?:we guarantee|guaranteed|we will refund|free shipping|we offer free samples)\b|保证.{0,8}(?:返款|退款|发货)|(?:我们|本店).{0,5}提供免费样品|免运费/i.test(text)&&!/[?？]|待确认|核实|历史|之前|mentioned|confirm|check/i.test(text))issues.push({rule:'UNCONFIRMED_POLICY_PROMISE',field:k,masked:maskedSnippet(text,'UNCONFIRMED_POLICY_PROMISE')});
 }
 if(!['low','medium','high'].includes(reply.risk))issues.push({rule:'RISK_SCHEMA',masked:'风险字段不是low/medium/high'});
 for(const [topic,rx]of Object.entries({commission:/commission|佣金|คอมมิช|hoa hồng/i,shippingTerms:/shipping|delivery fee|运费|ค่าจัดส่ง/i})){const expected=numbers(JSON.stringify(policyTerms[topic]??''));if(expected.length)for(const k of ['local','en','zh'])if(rx.test(out[k])&&numbers(out[k]).some(n=>n.length!==19&&!expected.includes(n)))issues.push({rule:'POLICY_CONFLICT',field:k,masked:out[k].replace(/\d+(?:\.\d+)?/g,'[冲突数值]').slice(0,100)});}
 const labels={PHONE:'疑似手机号',EMAIL:'邮箱',LINK:'链接',USERNAME:'达人用户名',IDENTITY_ACCOUNT:'姓名或账号',ADDRESS:'地址',CREDENTIAL:'凭据',FORBIDDEN_REVIEW:'评价相关禁用内容',UNSUPPORTED_BUSINESS_NUMBER:'数值未见于本次资料（不是隐私泄露）',POLICY_CONFLICT:'与现行政策冲突',REASK_PROVIDED_ADDRESS:'重复索要已提供的地址',UNCONFIRMED_POLICY_PROMISE:'未经确认的政策承诺'};for(const issue of issues)issue.label=labels[issue.rule]||issue.rule;
 return{...out,risk:['low','medium','high'].includes(reply.risk)?reply.risk:'high',issues,blocked:issues.length>0};
}
g.BDC_STAGE1_PRIVACY={scrub,maskedSnippet,splitJSON,checkReply,numbers,FORBIDDEN,H};if(typeof module!=='undefined')module.exports=g.BDC_STAGE1_PRIVACY;
})(globalThis);

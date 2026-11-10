(function(g){'use strict';
const H='[已隐藏]',FORBIDDEN=/5\s*(?:stars?|星)|five[ -]?star|五星|好评|评价返现|带图评价|positive\s*review|review.{0,16}(?:reward|cashback)|(?:reward|cashback).{0,16}review|5\s*ดาว|ห้าดาว|lima\s*bintang/i;
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function scrub(value,aliases=[]){let t=String(value||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\[已隐藏[^\]]*\]/g,H).replace(/\[达人\]/g,'达人'),hits=[];const add=(rule)=>hits.push(rule);
 t=t.replace(/(?:cookie|sid[_-]?ucp|authorization|api[_ -]?key|password|access[_-]?token|refresh[_-]?token|token|secret|session[_-]?id|密码|密钥)\s*[:=：]\s*[^\n]+|\b(?:Bearer|Basic)\s+[\w+/=.-]+|\bsk[-_][\w-]{8,}/gi,()=>{add('CREDENTIAL');return H;});
 const protectedValues=[];const protect=v=>'§V'+(protectedValues.push(v)-1)+'§';
 t=t.replace(/(?:USD|PHP|THB|MYR|VND|₱|฿|\$|RM|₫)\s*\d[\d,.]*|\d+(?:\.\d+)?\s*[%％]|\b\d{19}\b|\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b/gi,protect);
 for(const a of aliases.filter(x=>typeof x==='string'&&x.trim()).sort((a,b)=>b.length-a.length)){const rx=new RegExp('(?<![\\p{L}\\p{N}_])'+esc(a.normalize('NFKC'))+'(?![\\p{L}\\p{N}_])','giu');t=t.replace(rx,()=>{add('USERNAME');return'达人';});}
 t=t.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,()=>{add('EMAIL');return H;}).replace(/(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9.-]+\.(?:com|net|org|io|me|ph|th|my|vn)(?:\/\S*)?/gi,()=>{add('LINK');return H;}).replace(/@[\p{L}\p{N}_.-]+/gu,()=>{add('USERNAME');return'达人';});
 t=t.split('\n').map(line=>{
  if(/(?:\b(?:my name is|recipient|username|full name|account number|bank account|gcash number)\b|姓名|收件人|身份证|账号|บัญชี|tài khoản)\s*[:=：]?\s*\S+/i.test(line)&&!/[?？]$/.test(line)){add('IDENTITY_ACCOUNT');return line.replace(/((?:my name is|recipient|username|full name|account number|bank account|gcash number|姓名|收件人|身份证|账号|บัญชี|tài khoản)\s*[:=：]?\s*).*/i,'$1'+H);}
  if(/(?:address|alamat|ที่อยู่|địa chỉ|地址)\s*[:=：]/i.test(line)||/\b(?:street|barangay|brgy|postcode|zip code)\b/i.test(line)&&/\d/.test(line)){add('ADDRESS');return line.replace(/((?:address|alamat|ที่อยู่|địa chỉ|地址)\s*[:=：]\s*).*/i,'$1'+H).replace(/^(?!.*\[已隐藏\]).*$/,'Address: '+H);}
  return line;
 }).join('\n');
 // Keep amounts, percentages, dates and 19-digit product IDs. Account labels above win over this exception.
 t=t.replace(/(?:\+?\d[\d() .-]{5,}\d)/g,m=>{const n=(m.match(/\d/g)||[]).length;if(n>=7&&n<=15){add('PHONE');return H;}return m;});
 t=t.replace(/\b[A-Za-z0-9_+/=-]{40,}\b/g,()=>{add('CREDENTIAL');return H;});
 t=t.replace(/§V(\d+)§/g,(_,i)=>protectedValues[Number(i)]);
 return{text:t,rules:[...new Set(hits)],addressProvided:hits.includes('ADDRESS')};
}
function maskedSnippet(value,rule){let s=scrub(value).text;if(rule==='FORBIDDEN_REVIEW')s=s.replace(FORBIDDEN,'[已打码：评价相关内容]');return s.slice(0,100);}
function splitJSON(text){const s=String(text||'');for(let start=0;start<s.length;start++){if(s[start]!=='{')continue;let depth=0,inString=false,escape=false;for(let i=start;i<s.length;i++){const c=s[i];if(inString){if(escape)escape=false;else if(c==='\\')escape=true;else if(c==='"')inString=false;continue;}if(c==='"')inString=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0){try{const v=JSON.parse(s.slice(start,i+1));if(v&&Array.isArray(v.replies))return v;}catch{}break;}}}throw Object.assign(Error('AI_JSON_PARSE'),{code:'AI_JSON_PARSE'});}
function numbers(text){return[...new Set((String(text).match(/\d+(?:\.\d+)?/g)||[]))];}
function checkReply(reply,{supportedNumbers=[],addressProvided=false,confirmedPolicy=false,policyTerms={},aliases=[]}={}){const issues=[],out={};for(const k of ['local','en','zh','why']){const raw=String(reply[k]||'');if(k!=='why'&&raw.length>2000)issues.push({rule:'MESSAGE_TOO_LONG',field:k,masked:'候选超过2000字符，请人工缩短'});if(typeof reply[k]!=='string'||!raw.trim())issues.push({rule:'TEXT_SCHEMA',field:k,masked:'候选字段缺失或为空'});const clean=scrub(raw,aliases);out[k]=clean.text;for(const rule of clean.rules)issues.push({rule,field:k,masked:maskedSnippet(clean.text,rule)});if(FORBIDDEN.test(raw)){issues.push({rule:'FORBIDDEN_REVIEW',field:k,masked:maskedSnippet(raw,'FORBIDDEN_REVIEW')});out[k]=out[k].replace(FORBIDDEN,'[已打码：评价相关内容]');}}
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

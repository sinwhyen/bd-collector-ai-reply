from pathlib import Path
import shutil,json
b=Path('outputs');p=b/'bd-collector-step1-0.9.38';s=b/'BD监控-0.9.38';shutil.copytree(b/'bd-collector-step1-0.9.37',p);shutil.copytree(b/'BD监控-0.9.37',s,ignore=shutil.ignore_patterns('updates'));(s/'updates').mkdir()
m=json.loads((p/'manifest.json').read_text());m['version']='0.9.38';m['content_scripts'][1]['js'].insert(m['content_scripts'][1]['js'].index('content.js'),'ai-privacy.js');(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
privacy=r'''(function(g){'use strict';
const H='[已隐藏]';
const sensitive=/cookie|sid[_-]?ucp|token|authorization|bearer|api[_ -]?key|password|session[_-]?id|身份证|信用卡|passport|credit.?card|bank.?account|账号|账户|收款|gcash|recipient|my name is|姓名|真实姓名|ชื่อจริง|nomor rekening|nombor akaun|address|alamat|ที่อยู่|地址|住址|收件|street|\bst\.?\s*\d|\broad\b|\bavenue\b|\bbarangay\b|\bbrgy\b|\bpostcode\b|\bzip\s*code\b|ถนน|ตำบล|อำเภอ|จังหวัด|\bjalan\b|\btaman\b|(?:\d[^\n]{0,30}\b(?:soi|moo|rd|ave|lorong)\b)/i;
function scrub(value,aliases=[]){let text=String(value||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'');
 if(sensitive.test(text))return H;
 for(const name of aliases.filter(Boolean).sort((a,b)=>String(b).length-String(a).length)){const escaped=String(name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');if(escaped)text=text.replace(new RegExp('(?<![\\p{L}\\p{N}_])'+escaped+'(?![\\p{L}\\p{N}_])','giu'),'达人');}
 return text.replace(/(?:https?:\/\/|www\.)[^\s<>"']+|\b[a-z0-9.-]+\.(?:com|net|org|co|io|me|ph|th|my)(?:\/\S*)?/gi,H).replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,H).replace(/@[\p{L}\p{N}_.-]+/gu,'达人').replace(/(?:\+?\d[\d() .-]{5,}\d)/g,m=>(m.match(/\d/g)||[]).length>=7?H:m).replace(/\b[A-Za-z0-9_+/=-]{32,}\b/g,H);
}
function messages(rows,aliases=[]){return (rows||[]).slice(-20).filter(m=>['bd','creator','system'].includes(m.sender||m.role)).map(m=>({role:(m.sender||m.role)==='bd'?'我方':(m.sender||m.role)==='creator'?'达人':'系统',time:/^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2})?(?:[ T]?\d{1,2}:\d{2}(?::\d{2})?)?$/.test(String(m.time||''))?String(m.time||''):'',text:scrub(m.text,aliases).slice(0,1800)}));}
function payload(value,aliases=[]){return {shopCode:String(value.shopCode||'').slice(0,20),shop:scrub(value.shop,aliases).slice(0,100),category:['箱包','泳衣'].includes(value.category)?value.category:'箱包',purpose:value.purpose==='opener'?'opener':'reply',messages:messages(value.messages,aliases),ruleIds:(value.ruleIds||[]).filter(Number.isInteger).slice(0,3)};}
const forbidden=/5\s*(?:stars?|星)|五星|好评|评价返现|带图评价|review\s*(?:reward|cashback)|positive\s*review|five.star/i;
const dispute=/refund|dispute|complain|scam|fraud|angry|退款|纠纷|投诉|骗子|返款|คืนเงิน|ร้องเรียน|bayad.*balik|pemulangan|aduan/i;
const steps=['开场','介绍合作','寄样','收集地址','发货跟进','催发视频','复购 / 长期合作'];
g.BDC_AI_PRIVACY={scrub,messages,payload,forbidden,dispute,steps};if(typeof module!=='undefined')module.exports=g.BDC_AI_PRIVACY;
})(globalThis);
'''
(p/'ai-privacy.js').write_text(privacy);(s/'ai-privacy.js').write_text(privacy);shutil.copy2(p/'reply-lib.js',s/'reply-lib.js')
(s/'ai-config.json').write_text(json.dumps({'model':'claude-sonnet-5-5','timeoutMs':8000,'maxOutputTokens':1800,'pricesPerMillionUSD':{'input':2,'output':10,'cacheWrite5m':2.5,'cacheRead':0.10},'priceSource':'https://platform.claude.com/docs/en/models/sonnet-5-5/overview','shops':{code:{'names':['Bao Daren '+code],'country':country,'category':'箱包','library':code} for code,country in [('TH','泰国'),('PH','菲律宾'),('MY','马来西亚')]}},ensure_ascii=False,indent=2)+'\n')
(s/'package.json').write_text(json.dumps({'name':'bd-monitor-ai','private':True,'version':'0.9.38','engines':{'node':'>=20'},'dependencies':{'@anthropic-ai/sdk':'1.4.0'},'scripts':{'start':'node bd-monitor-server.js'}},indent=2)+'\n')
(s/'.env.example').write_text('ANTHROPIC_API_KEY=\nAI_PER_PC_PER_MINUTE=20\nAI_GLOBAL_DAILY_LIMIT=3000\n# Optional existing monitor authentication\nBD_TOKEN=\n')
(s/'.gitignore').write_text('.env\n.env.*\n!.env.example\nnode_modules/\nai-log.json\nai-events.json\nai-quota.json\n')

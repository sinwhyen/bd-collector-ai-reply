from pathlib import Path
import shutil,json
b=Path('outputs');p=b/'bd-collector-step1-0.9.47';shutil.copytree(b/'bd-collector-step1-0.9.46',p);shutil.copy2(b/'越南箱包话术库_BaoDarenVN_2026-11-03/工具/reply-lib.js',p/'reply-lib.js');m=json.loads((p/'manifest.json').read_text());m['version']='0.9.47';(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))
f=p/'content.js';s=f.read_text().replace("['TH_SWIM','PH_SWIM'].includes(rp.shop)","['TH_SWIM','PH_SWIM','VN'].includes(rp.shop)");target="    const key=curCardKey+'|'+rp.sig+'|'+rp.shop;if(!manual&&aiView.key===key)return;";assert target in s;s=s.replace(target,"    if(rp.shop==='VN'){aiView={key:'',cards:[],loading:false,error:'越南新库本次仅启用本地规则推荐；AI接入待确认'};renderAICards();return;}\n"+target);f.write_text(s)
print('0.9.47 copied, VN separate, no new external AI calls enabled.')

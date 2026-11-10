from pathlib import Path
p=Path('outputs/bd-collector-step1-0.9.60/stage1-privacy.js');t=p.read_text()
t=t.replace("aliases.filter(x=>typeof x==='string'&&x.trim())", "aliases.filter(x=>typeof x==='string'&&x.trim()&&!/^(账号|账户|姓名|用户名|达人|我方|account|name|username|\\[已隐藏\\])$/i.test(x.trim()))")
a=t.index("  if(/(?:\\b(?:my name is");b=t.index("  return line;",a)
t=t[:a]+'''  const label=/((?:\\b(?:recipient|username|full name|account number|bank account|gcash number|account|name)\\b|姓名|收件人|身份证|账号|账户|用户名|บัญชี|tài khoản)\\s*[:=：]\\s*|\\bmy name is\\s+)(.+)$/i;
  const match=line.match(label);
  if(match){const v=match[2].trim(),ordinary=/^(?:\\[已隐藏\\]|达人(?:$|[，。\\s])|账号|账户|姓名|用户名|(?:your|my|the|can|please|required|optional|details|information)\\b|可以|需要|请|我们|当前|平台|合作|资格|您|你的|暂不|不需要|已隐藏)/i.test(v);if(v&&!ordinary){add('IDENTITY_ACCOUNT');return line.replace(label,(_,prefix)=>prefix+H);}}
  line=line.replace(/((?:账号|账户|account\\s*(?:number)?)\\s*)(?:\\d[\\d -]{5,}|§V\\d+§)/gi,(_,prefix)=>{add('IDENTITY_ACCOUNT');return prefix+H;});
  const address=line.match(/((?:address|alamat|ที่อยู่|địa chỉ|地址)\\s*[:=：]\\s*)(.*)$/i);
  if(address&&address[2].trim()&&!/^\\[已隐藏\\]/.test(address[2].trim())){add('ADDRESS');return line.replace(address[2],H);}
  if(!address&&/\\b(?:street|barangay|brgy|postcode|zip code)\\b/i.test(line)&&/\\d/.test(line)){add('ADDRESS');return'Address: '+H;}
''' +t[b:]
# Permit an already-redacted credential placeholder as well; no new credential value is introduced.
t=t.replace("(?:cookie|sid[_-]?ucp|authorization|api[_ -]?key|password|access[_-]?token|refresh[_-]?token|token|secret|session[_-]?id|密码|密钥)\\s*[:=：]\\s*[^\\n]+", "(?:cookie|sid[_-]?ucp|authorization|api[_ -]?key|password|access[_-]?token|refresh[_-]?token|token|secret|session[_-]?id|密码|密钥)\\s*[:=：]\\s*(?!\\s*\\[已隐藏\\])[^\\n]+")
p.write_text(t);Path('outputs/BD监控-0.9.60/stage1-privacy.js').write_text(t)

from pathlib import Path
import shutil,json,subprocess,zipfile
b=Path('outputs');p=b/'bd-collector-step1-0.9.45';s=b/'BD监控-0.9.45';shutil.copytree(b/'bd-collector-step1-0.9.44',p);shutil.copytree(b/'BD监控-0.9.44',s,ignore=shutil.ignore_patterns('.env','node_modules','updates','ai-log.json','ai-events.json','ai-quota.json','monitor-data.json'));(s/'updates').mkdir();m=json.loads((p/'manifest.json').read_text());m['version']='0.9.45';(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))
f=s/'ai-server.js';t=f.read_text().replace('const out=JSON.parse(raw);',"const cleaned=String(raw).trim().replace(/^```(?:json)?\\s*([\\s\\S]*?)\\s*```$/i,'$1');let out;try{out=JSON.parse(cleaned);}catch{throw Error('json_parse');}")
t=t.replace("for(const r of out.replies){if(!r", "for(const r of out.replies){if(r&&typeof r.step==='string'){const step=r.step.replace(/^\\s*(?:第)?[1-7一二三四五六七](?:步)?[\\s.、:：-]*/,'').replace(/\\s+/g,'').trim();r.step=P.steps.find(s=>s.replace(/\\s+/g,'')===step)||r.step;}if(!r")
t=t.replace("usage=response.usage||{};", "row.stopReason=String(response.stop_reason||'').slice(0,40);usage=response.usage||{};")
t=t.replace("const result=validate(text,library,", "if(response.stop_reason==='max_tokens')throw Error('truncated');const result=validate(text,library,")
t=t.replace("const status=Number(e?.status);", "const diagnostics={'json_parse':'AI_JSON_PARSE','truncated':'AI_TRUNCATED','schema':'AI_SCHEMA','too many sentences':'AI_SENTENCES','forbidden':'AI_TERMS','unsupported number':'AI_TERMS','sensitive reply':'AI_PRIVACY'};if(diagnostics[e?.message])row.validationReason=e.message;\n   const status=Number(e?.status);")
t=t.replace("responseReceived?'AI_SCHEMA':'AI_NETWORK'", "responseReceived?(diagnostics[e?.message]||'AI_SCHEMA'):'AI_NETWORK'")
f.write_text(t)
f=s/'ai-config.json';d=json.loads(f.read_text());d['maxOutputTokens']=3000;f.write_text(json.dumps(d,ensure_ascii=False,indent=2))
f=p/'content.js';t=f.read_text().replace("const reasons={", "const reasons={AI_JSON_PARSE:'AI 返回的 JSON 不完整或格式无效',AI_TRUNCATED:'AI 输出达到长度上限，被截断',AI_SENTENCES:'AI 回复超过3句，已拦截',AI_TERMS:'AI 含评价内容或库外数字承诺，已拦截',AI_PRIVACY:'AI 回复含敏感信息，已拦截',");f.write_text(t)
for name in ['.env','node_modules']:
 old=b/'BD监控-0.9.44'/name
 if old.exists():
  if name=='.env':shutil.copy2(old,s/name);(s/name).chmod(0o600)
  else:(s/name).symlink_to(old.resolve(),target_is_directory=True)
notes='''\n\n0.9.45：兼容JSON外层Markdown代码框、阶段编号/空白形式；提高输出上限到3000以减少截断。保留3条、必填字段、最多3句、评价/库外数字/隐私校验。日志只新增stopReason和安全枚举validationReason，不存AI原文。区分JSON、截断、过长及安全失败提示。此前日志只记录AI_SCHEMA，无法追溯已丢弃原文的具体失败，不能宣称已证实原因。本次需真实请求再次验收，无自动重试。\n'''
(s/'0.9.45说明.md').write_text(notes)
with(p/'使用说明.md').open('a')as f:f.write(notes)
for f in list(p.glob('*.js'))+list(s.glob('*.js')):subprocess.run(['node','--check',str(f)],check=True,capture_output=True)
for folder,name in [(p,'bd-collector-step1-0.9.45.zip'),(s,'BD局域网升级包-0.9.45.zip')]:
 with zipfile.ZipFile(b/name,'w',zipfile.ZIP_DEFLATED)as z:
  for f in folder.rglob('*'):
   if f.is_symlink()or'node_modules'in f.parts:continue
   if f.is_file()and f.name!='.env':z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(b/name)as z:assert z.testzip()is None
print('0.9.45 syntax and ZIP checks passed.')

"""Audit Git candidates locally; never read .env and never print matching values."""
from pathlib import Path
import subprocess, re, json
raw=subprocess.check_output(['git','ls-files','--others','--exclude-standard','-z'])
paths=[Path(x.decode()) for x in raw.split(b'\0') if x]
patterns={
 'POSSIBLE_KEY':re.compile(r'\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16})\b'),
 'PRIVATE_KEY':re.compile(r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'),
 'URL_CREDENTIAL':re.compile(r'https?://[^\s/\x22\x27@:]+:[^\s/\x22\x27@]+@'),
 'PRIVATE_SOCIAL_LINK':re.compile(r'https?://(?:vt|vm)\.tiktok\.com/(?!FAKE|TEST|fake|test|example)[A-Za-z0-9]{5,}', re.I),
}
findings=[];size=0
for p in paths:
 if not p.is_file():continue
 data=p.read_bytes();size+=len(data)
 text=data.decode('utf8',errors='replace')
 for rule,pat in patterns.items():
  if pat.search(text):findings.append({'path':str(p),'rule':rule})
result={'candidateFiles':len(paths),'candidateBytes':size,'findings':findings,'excluded': ['.env','chat datasets','private handbooks','generated scenario examples','browser profiles','logs','backups','zip files']}
Path('work/git-upload/audit-result.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
print(json.dumps({'candidateFiles':len(paths),'candidateBytes':size,'findingFiles':len(set(x['path'] for x in findings))},ensure_ascii=False))
for x in findings[:45]:print(x['rule'],x['path'])

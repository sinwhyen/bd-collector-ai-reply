from pathlib import Path
import json,re,collections
j=json.load(open('/Users/yunfankuajing/Downloads/肖巧玉_越南箱包_2026-11-03.json'));R=json.load(open('work/vn-bags/local-normalized.json'));rx=re.compile(r'cookie|sid[_-]?ucp|(?:access|refresh|auth)[_-]?token|\btoken\b|authorization|bearer\s|sk-ant-|api[_-]?key',re.I)
def strings(x):
 if isinstance(x,str):return []if x.startswith('data:image/')else[x]
 if isinstance(x,list):return [s for v in x for s in strings(v)]
 if isinstance(x,dict):return[s for k,v in x.items()if k not in ['thumb','dataUrl']for s in strings(v)]
 return[]
findings=[]
for i,r in enumerate(j['records']):
 for m in r['messages']:
  if any(rx.search(s)for s in strings(m)):
   normalized=next((n for n in R[i]['messages']if rx.search(n['text'])),None);date=(normalized.get('time','')if normalized else'')[:10]or'未知日期';findings.append({'conversation':f'C{i+1:03d}','date':date,'count':1,'field':'消息/媒体字段'})
 other={k:v for k,v in r.items()if k!='messages'}
 if any(rx.search(s)for s in strings(other)):findings.append({'conversation':f'C{i+1:03d}','date':'不适用','count':1,'field':'记录附加字段'})
top=sum(bool(rx.search(t))for k,v in j.items()if k!='records'for t in strings(v))
E=json.load(open('work/vn-bags/entries.json'));names=[x for r in R for x in [r.get('creatorName'),r.get('nickname')]if x and len(x)>=3 and not x.isdigit()];hits=[]
for e in E:
 for n in names:
  if re.search(r'(?<!\w)'+re.escape(n)+r'(?!\w)',e['text']+' '+e['en'],re.I):hits.append(e['id'])
assert not hits,sorted(set(hits))
print('敏感关键词位置（不含原文）',findings,'顶层其他字段关键词条数',top,'模板身份检查命中',hits)
s=json.load(open('work/vn-bags/final-summary.json'));s['sensitiveFindings']=findings;s['otherMetadataKeywordHits']=top;Path('work/vn-bags/final-summary.json').write_text(json.dumps(s,ensure_ascii=False,indent=2))

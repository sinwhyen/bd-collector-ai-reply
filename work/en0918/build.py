import json, pathlib, importlib, sys, re
base=pathlib.Path('outputs/话术库生成工具-0.9.18').resolve()
sys.path.insert(0,str(base))
translations={}; code=None
for line in pathlib.Path('work/en0918/translations.txt').read_text().splitlines():
    if line in ('TH','PH','MY'): code=line; translations[code]={}
    elif '|' in line:
        i,t=line.split('|',1); translations[code][int(i)]=t.replace('\\n','\n')
# These entries are already English. Preserve every byte, including polite “po”.
for i in (16,44): translations['PH'].pop(i,None)
rows=[]
for code,module in [('TH','lib'),('PH','lib_ph'),('MY','lib_my')]:
    m=importlib.import_module(module)
    EN={}; origin={}
    for i,entry in enumerate(m.L,1):
        text=entry[2]; en=translations[code].get(i,text)
        # Check the original emoji/placeholder/newline inventory; never silently discard one.
        for token in re.findall(r'\{[^{}]+\}',text):
            assert token in en,(code,i,token)
        assert text.count('\n')==en.count('\n'),(code,i,'newlines')
        EN[i]=en; origin[i]='ai' if i in translations[code] else 'original'
        rows.append(dict(country=code,id=i,text=text,zh=entry[3],en=en,source=origin[i]))
    with (base/(module+'.py')).open('a') as f:
        f.write('\n# English keyed by the existing stable entry ID. Append entries to L; never reorder.\n')
        f.write('EN = '+repr(EN)+'\nEN_SOURCE = '+repr(origin)+'\n')
    print(code,len(EN),'AI',len(translations[code]),'original',len(EN)-len(translations[code]))
pathlib.Path('work/en0918/rows.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2))
gen=base/'genlib2.py'
s=gen.read_text().replace('L=importlib.import_module(lm).L; R=importlib.import_module(rm)',
    'M=importlib.import_module(lm); L=M.L; R=importlib.import_module(rm)')
s=s.replace("'th':th,'zh':zh,'note':nt", "'th':th,'text':th,'en':getattr(M,'EN',{}).get(i,''),'enSource':getattr(M,'EN_SOURCE',{}).get(i,''),'zh':zh,'note':nt")
gen.write_text(s)
tpl=base/'tpl2.js';s=tpl.read_text().replace('// 每个店一套', '// ENTRIES: th/text 为本地语；en 为英文，enSource 为 original/ai。匹配始终使用 th。\n  // 每个店一套');tpl.write_text(s)
p=pathlib.Path('outputs/bd-collector-step1-0.9.18/manifest.json');o=json.loads(p.read_text());o['version']='0.9.18';p.write_text(json.dumps(o,ensure_ascii=False,indent=2)+'\n')

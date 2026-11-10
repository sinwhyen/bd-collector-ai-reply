import json,sys,importlib
d=lambda o: json.dumps(o,ensure_ascii=False,indent=1)
SH={'TH':('lib','rules',[1,5,7],[47,50,61]),'PH':('lib_ph','rules_ph',[1,3,6],[39,55,43]),'MY':('lib_my','rules_my',[1,2,6],[38,42,52]),'TH_SWIM':('lib_th_swim','rules_th_swim',[1,2,4],[26,25]),'PH_SWIM':('lib_ph_swim','rules_ph_swim',[1,2,5],[10,11]),'VN':('lib_vn','rules_vn',[1,2,4],[8,29])}
out={}
for code,(lm,rm,op,imgd) in SH.items():
  M=importlib.import_module(lm); L=M.L; R=importlib.import_module(rm)
  out[code]={'ENTRIES':[{'id':i,'stage':st,'scene':sc,'th':th,'text':th,'en':getattr(M,'EN',{}).get(i,''),'enSource':getattr(M,'EN_SOURCE',{}).get(i,''),'zh':zh,'note':nt} for i,(st,sc,th,zh,nt) in enumerate(L,1)],
   'RULES':[{'name':n,'re':r,'ids':ids,'why':w} for n,r,ids,w in R.RULES],
   'IMAGE_RULES':[{'re':r,'ids':ids,'why':w} for r,ids,w in R.IMAGE_RULES],
   'FOLLOW':R.FOLLOW,'NEXT':{str(k):v for k,v in R.NEXT.items()},'OPEN':op,'IMAGE_DEFAULT':imgd}
META={'TH':{'name':'Bao Daren TH','label':'泰国箱包店 · Bao Daren TH','aliases':['Bao Daren TH'],'country':'TH','category':'箱包'},'PH':{'name':'Bao Daren PH','label':'菲律宾箱包店 · Bao Daren PH','aliases':['Bao Daren PH'],'country':'PH','category':'箱包'},'MY':{'name':'Bao Daren MY','label':'马来西亚箱包店 · Bao Daren MY','aliases':['Bao Daren MY'],'country':'MY','category':'箱包'},'TH_SWIM':{'name':'F Thailand','label':'泰国泳衣店 · F Thailand','aliases':['F Thailand','F 泰国'],'country':'TH','category':'泳衣'}}
META['PH_SWIM']={'name':'F PHILIPPINES','label':'菲律宾泳衣店 · F PHILIPPINES','aliases':['F PHILIPPINES','F Philippines','F 菲律宾'],'country':'PH','category':'泳衣'}
META['VN']={'name':'Bao Daren VN','label':'越南箱包店 · Bao Daren VN','aliases':['Bao Daren VN'],'country':'VN','category':'箱包'}
for code in out: out[code].update(META[code])
s=open('tpl2.js').read().replace('__SHOPS__',d(out))
open(sys.argv[1],'w').write(s)

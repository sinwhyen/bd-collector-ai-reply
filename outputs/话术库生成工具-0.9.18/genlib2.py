import json,sys,importlib
d=lambda o: json.dumps(o,ensure_ascii=False,indent=1)
SH={'TH':('lib','rules',[1,5,7],[47,50,61]),'PH':('lib_ph','rules_ph',[1,3,6],[39,55,43]),'MY':('lib_my','rules_my',[1,2,6],[38,42,52])}
out={}
for code,(lm,rm,op,imgd) in SH.items():
  M=importlib.import_module(lm); L=M.L; R=importlib.import_module(rm)
  out[code]={'ENTRIES':[{'id':i,'stage':st,'scene':sc,'th':th,'text':th,'en':getattr(M,'EN',{}).get(i,''),'enSource':getattr(M,'EN_SOURCE',{}).get(i,''),'zh':zh,'note':nt} for i,(st,sc,th,zh,nt) in enumerate(L,1)],
   'RULES':[{'name':n,'re':r,'ids':ids,'why':w} for n,r,ids,w in R.RULES],
   'IMAGE_RULES':[{'re':r,'ids':ids,'why':w} for r,ids,w in R.IMAGE_RULES],
   'FOLLOW':R.FOLLOW,'NEXT':{str(k):v for k,v in R.NEXT.items()},'OPEN':op,'IMAGE_DEFAULT':imgd}
s=open('tpl2.js').read().replace('__SHOPS__',d(out))
open(sys.argv[1],'w').write(s)

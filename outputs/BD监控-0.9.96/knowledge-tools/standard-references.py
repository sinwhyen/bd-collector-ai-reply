# coding: utf-8
import json,hashlib,sys,pathlib
out=pathlib.Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
paths=[pathlib.Path(sys.argv[2]),pathlib.Path(sys.argv[3])];extracts=[json.load(open(sys.argv[4])),json.load(open(sys.argv[5]))]
def cell(file,sheet,row,col):return next(str(v) for r,c,v in extracts[file][sheet]['cells'] if r+1==row and c+1==col)
expected=['d546f186cb82e912b057a85e1919c0be19232772ddcdcfedf1310b615b3f3f35','e0609f1e3a523d0364c9a0b1e2930003c8806f2953de5b2b28867766407f5870']
for i,p in enumerate(paths):
 if hashlib.sha256(p.read_bytes()).hexdigest()!=expected[i]:raise ValueError('SOURCE_CHANGED_REVIEW_REQUIRED')
records=[]
for i,p in enumerate(paths):
 records.append({'id':'STD'+str(i+1),'fileName':p.name,'absolutePath':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'sheets':[s['sheet'] for s in extracts[i]],'store':'unknown','effectiveDate':'unknown','dateEvidence':('2026-10-31' if i==0 else '2026-11-01')+' 仅文档保存日期，非生效日期','languageScope':('中文、马来语为主，部分英语；未证明为PH专属' if i==0 else '总表有中文、PH/TH/VN列；第二表有中文/PH翻译；未确认具体店铺'),'evidenceType':'standard_templates_not_real_cases_or_current_policy'})
entries=[]
def add(id,file,sheet,row,zhcol,localcol,zh=None,local=None,limit='仅流程/表达参考；本店现行政策未确认'):
 z=cell(file,sheet,row,zhcol);l=cell(file,sheet,row,localcol) if localcol else None
 if zh is not None:assert zh in z;z=zh
 if local is not None:assert local in l;l=local
 entries.append({'id':id,'sourceRef':{'fileId':'STD'+str(file+1),'sheetAlias':'S'+str(sheet+1),'row':row,'cells':[''+chr(64+zhcol)+str(row)]+([chr(64+localcol)+str(row)] if localcol else [])},'kind':'standard_expression','zh':z,'local':l,'languageUse':'中文流程参考，不冒充PH原话' if file==0 else '中文与文件已有Tagalog表达，待PH BD校对','limitations':limit,'successEvidence':False,'currentPolicy':False})
add('STD1-choice',0,0,2,3,None,zh='亲爱的，你喜欢这个产品吗？')
add('STD1-receipt',0,0,79,3,None,zh='亲，请问您之前收到我寄给您的这款产品了吗？？',limit='仅作寄样阶段退出条件识别：摘要缺少收货信息才问，已收货转发货跟进，本批不生成后续阶段；单元格后续样品/销量限制不纳入')
add('STD2-confirm',1,1,15,4,5,limit='先明确确认条款；无回复不等于无异议，不预设本店采用此合作方式')
add('STD2-wait',1,1,20,4,5,limit='确实仍在等客服时才适用，不暗示已发券或承诺发放时间')
add('STD2-verify',1,1,21,4,5,limit='仅体现问清是否到账和核对信息；暂停下单须依本店已批准流程，不作全店现行禁令')
conflicts=[{'ref':'STD1:S1:C14','issue':'正文马来西亚一周等信息不能当PH发货时限'},{'ref':'STD1:S1:C52','issue':'只有白色的库存断言，未经当前SKU核实不纳入'},{'ref':'STD1:S1:C79 / STD2:S2:D3','issue':'重复样品与销量门槛属于待核政策，不能作为固定规则'},{'ref':'STD2:S2:D18:D19','issue':'三件数量、折扣/返款流程与当前合作方式未确认，完整政策段不纳入'},{'ref':'STD2:S2:D24','issue':'截图/订单号收集的必要性和隐私处理须按业务批准，不默认授权'},{'ref':'all','issue':'涉及评价、星级或评价奖励的整条政策不纳入，不剪成无条件退款承诺'}]
local={'sources':records,'selectedReferences':entries,'conflicts':conflicts,'sourcePolicy':'文件准确定位；内容仅模板。完整文本已在本地只读提取，未修改XLS；图片/格式不作为本次文字引用证据。','stages':'从内容识别含开场/合作解释/寄样与下单/物流/视频跟进/返款及长期活动；未证明具有统一七阶段结构或生效日期'}
(out/'standard-source-registry.json').write_text(json.dumps(local,ensure_ascii=False,indent=2)+'\n');(out/'standard-outbound.json').write_text(json.dumps({'kind':'standard_references_not_current_policy','references':entries},ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'files':[r['fileName'] for r in records],'references':len(entries),'currentPolicyConfirmed':False},ensure_ascii=False))

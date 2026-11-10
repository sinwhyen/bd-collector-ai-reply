import json,pathlib,runpy,subprocess,re,shutil
base=pathlib.Path('work/library-update');out=pathlib.Path('outputs/library-update');out.mkdir(exist_ok=True)
meta=json.load(open('work/update-meta.json'));data={};results={};topics={};reuse={'TH':[(44,61),(37,60)],'PH':[(44,51),(37,50)],'MY':[(44,49),(37,50)]}
for code,lib in [('TH','lib.py'),('PH','lib_ph.py'),('MY','lib_my.py')]:
 old=runpy.run_path('/Users/yunfankuajing/Downloads/话术库工具_交接/'+lib)['L'];L=runpy.run_path(str(base/lib))['L'];assert L[:len(old)]==old
 before=(base/('baseline_'+code.lower()+'.txt')).read_text();after=subprocess.check_output(['node','eval.js','./回测数据/conv_'+code.lower()+'.json',code],cwd=base).decode();(base/('after_'+code.lower()+'.txt')).write_text(after)
 nums=lambda s:list(map(int,re.findall(r'\b(?:turns|covered|known|hit): (\d+)',s.splitlines()[0])))
 b,a=nums(before),nums(after);assert a[3]>=b[3] and a[2]==b[2],(code,b,a);results[code]={'before':b,'after':a,'rate':a[3]/a[2]}
 data[code]={'entries':L,'oldCount':len(old),'new':meta['new'][code]}
conv={c:json.load(open(base/'回测数据'/('conv_'+c.lower()+'.json'))) for c in data}
# Diagnostic categories from original creator messages; ignore CJK-translated strings.
for c,C in conv.items():
 patterns={'免费样品':r'free sample|sampel percuma|ตัวอย่างฟรี|sample libre','先付款':r'pay first|bayar dulu|先付|จ่าย.*ก่อน|bayad muna','优惠券':r'coupon|voucher|kupon|คูปอง','视频拍摄':r'video|วิดีโอ|คลิป','退款':r'refund|bayaran balik|คืนเงิน'}
 topics[c]={name:sum(any(m['s']=='creator' and not re.search('[\u4e00-\u9fff]',m['x']) and re.search(p,m['x'],re.I) for m in cv['msgs']) for cv in C) for name,p in patterns.items()}
json.dump({'shops':data,'results':results,'topics':topics},open('work/workbooks-data.json','w'),ensure_ascii=False,indent=2)
folder=out/'给Code_推荐回复_补充晶晶+欧阳';folder.mkdir(exist_ok=True)
for f in ['reply-lib.js','lib.py','lib_ph.py','lib_my.py','rules.py','rules_ph.py','rules_my.py','genlib2.py','tpl2.js']:shutil.copy2(base/f,folder/f)
text='# 推荐回复补充交接\n\n日期：2026-11-01。只补充TH/PH/MY，shopFor未改变。已有编号和原条目逐项比较完全相同。\n\n'
for code,item in data.items():
 text+=f"## {code}\n新增编号：{item['oldCount']+1}–{len(item['entries'])}。顺序：颜色库存确认、链接故障、重复免费样品申请、拍摄场景指导。\n"
 text+='回测：'+str(results[code])+'\n\n'
 for phrase,k in [('out of stock colour',0),('broken listing link',1),('filming location ideas',3)]:text+=f"- 达人：{phrase} → 应推荐 {item['oldCount']+k+1} 号（英语为当地可用辅助语言）。\n"
 text+='\n'
text+='## 关键限制\n- 12条新增：11条AI翻译、1条沿用主XLS马来语。AI条目待本地BD校对。主文件没有单条作者标识，统一归为晶晶+欧阳，不能区分个人。\n- 以上回测不下降不等于新场景已实证提升，新增四类问题在原样本中稀少。旧eval按已知回复前缀计分；本次known分母保持不变。\n- 新条目的“上一句话术”判定改为全文匹配，避免与历史前28字重合误改流程；旧条目保持旧逻辑。\n- 新增规则为局部具体表达，旧RULES保留且相对顺序不变；TH/PH只为新ID新增NEXT，MY仅增RULES避免历史回归。\n- 建议先导入副本并试运行推荐，不直接修改插件文件夹。\n- 不含要求好评、评价奖励、个人账号或手机号。颜色库存、再次免费寄样等业务承诺必须复核。\n'
(folder/'给Code说明.md').write_text(text)
(out/'整理报告.md').write_text(text+'\n## 重复复用\n主文件第45行投流码：TH61／PH51／MY49；主文件第38行期待视频：TH60／PH50／MY50。辅文件杨勤辉第18行购物车付款前截图：TH39／PH32／MY31。不新增同义条目。\n\n## 主要优点和问题\n1. 优点：库存、链接问题、重复寄样等运营例外比原库覆盖更具体。\n2. 优点：拍摄建议有卖点、场景、形式，较“多拍视频”更可执行。\n3. 问题：包含大量评价奖励、五星及退款挂钩内容，须排除。\n4. 问题：含旧日期、固定佣金承诺与跨国币种混用，不能直接复用。\n5. 问题：语气存在施压、催促及单一销量门槛，需核实规则并本地校对。\n\n对话数、成交数：本次只有整理好的话术，没有聊天记录。\n')

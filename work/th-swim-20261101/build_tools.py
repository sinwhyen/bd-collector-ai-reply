from pathlib import Path
import json,shutil
w=Path('work/th-swim-20261101');out=Path('outputs/泰国泳衣话术库_FThailand_2026-11-01');out.mkdir(exist_ok=True);t=out/'工具';t.mkdir(exist_ok=True)
base=Path('outputs/话术库生成工具-0.9.18')
for f in ['lib.py','lib_ph.py','lib_my.py','rules.py','rules_ph.py','rules_my.py','genlib2.py','tpl2.js','eval.js','norm.js','msgutil.js','交接说明.md']:shutil.copy2(base/f,t/f)
E=json.loads((w/'entries.json').read_text());s='''# F Thailand 泰国泳衣；原话仅来自本店已收货/视频已发对话。
# 不含任何达人身份、地址、账号或链接；英文为AI翻译，需本地BD校对。
L = [\n'''
for e in E:s+=repr((e['stage'],e['scene'],e['th'],e['zh'],e['note']))+',\n'
s+=']\nEN = '+repr({e['id']:e['en']for e in E})+'\nEN_SOURCE = '+repr({e['id']:e['enSource']for e in E})+'\n';(t/'lib_th_swim.py').write_text(s)
R=[
('manual_moderation',r'ละเมิด|โดนแบน|ถูกแบน|ปิดกั้น|โป๊|อุทธรณ์|violation|banned|appeal|policy|restrict',[],'审核或申诉：记录不是平台规则，请人工核实'),
('manual_size',r'ไซส์|ไซซ|ขนาด.*(?:ตัว|ใส่)|รอบอก|รอบเอว|สะโพก|รั้งเป้า|ใส่ไม่ได้|(?:^|\W)(?:size|xl|xxl|xxxl|bust|waist|hips?|fit)(?:$|\W)',[],'泳衣尺码/身材：需核对具体款尺码表，不承诺合身'),
('manual_fabric',r'เนื้อผ้า|ผ้าอะไร|ผ้าบาง|โปร่ง|ซีทรู|ซับใน|fabric|see.?through|transparent|lining',[],'泳衣材质/透肤：暂无可靠原话，需实物或商品规格确认'),
('manual_address',r'ที่อยู่|ผู้รับ|เบอร์โทร|address|postcode|postal|shipping information',[],'收集地址阶段无可复用成功原话；通过已核实的平台流程人工处理'),
('manual_terms',r'คืนเงิน|refund|scam|โกง|บัญชี|โอนเงิน|commission|คอมมิช|5\s*ดาว|five.?star|positive.?review',[],'返款、金额、佣金及评价条款请人工核实，不套用旧活动'),
('video_done',r'ลงแล้ว|โพสต์แล้ว|ลงคลิปแล้ว|ลงวิดีโอแล้ว|(?:video|clip).*(?:posted|uploaded|done)|(?:posted|uploaded).*(?:video|clip)|(?:ลิงก์|โค้ด|รหัส).*(?:วิดีโอ|คลิป)|ส่งคลิป|ส่งวีดีโอ',[22,23,29],'已发视频/提供链接：确认收到后感谢并沟通后续'),
('shipping_delay',r'ยังไม่ได้รับ|ยังไม่ถึง|ของไม่ครบ|missing|not received|not arrived',[26,25,15],'物流或缺件：先了解问题，不声称已发货'),
('received',r'ได้รับ(?:สินค้า|ของ|ชุด)|ของถึง|received|delivered',[18,16,19],'已收货：核实签收后沟通拍摄安排'),
('coupon',r'คูปอง|voucher|coupon',[11,12,10],'已确认用券流程：领券、截图核对、先不付款'),
('order_done',r'สั่งแล้ว|สั่งซื้อแล้ว|จ่ายแล้ว|ชำระแล้ว|paid|ordered',[13,10],'已下单后核对订单，不索取银行卡或身份信息'),
('sample',r'ตัวอย่าง|sample',[6,9,8],'样品申请：先确认合作方式和选款'),
('style',r'แบบไหน|สีไหน|เลือกสี|แบบและสี|colou?r|style|one.piece|bikini',[8,9,5],'泳衣款式颜色：沟通选择，不凭空保证库存'),
('video_pending',r'ยังไม่ได้ถ่าย|พรุ่งนี้|เดี๋ยว|ถ่าย|วิดีโอ|วีดีโอ|คลิป|busy|not yet|filming|video|clip',[16,21,19],'视频待拍：询问安排和困难，不强催或保证投流'),
('line',r'ไลน์|\bline\b',[31,32],'征求同意后进一步联系，不带真实账号或链接'),
('agree',r'ตกลง|ได้เลย|สนใจ|ยินดี|\bok\b|okay|\byes\b|sure|interested',[5,8,6],'同意或感兴趣：继续确认合作细节'),
('next_step',r'รายละเอียด|ยังไง|อย่างไร|how|detail|next',[5,6,25],'询问流程：先沟通细节及顾虑'),
('thanks',r'ขอบคุณ|thank',[23,27,29],'感谢支持并礼貌沟通后续'),
('collaboration',r'ร่วมงาน|ร่วมมือ|collab',[4,5,8],'合作意向：说明后续沟通步骤')]
I=[(r'คูปอง|coupon|voucher',[12,26],'收到图片先人工看图核对优惠券，不自动确认金额'),(r'แบบ|สี|style|color',[8,25],'图片选款：人工核对款式和颜色')]
N={1:[5,6],2:[5,6],3:[5,6],4:[5,6],5:[8,9],6:[8,9],7:[8,9],8:[9,10],9:[8,5],10:[11,12],11:[12,26],12:[13,26],13:[15,26],14:[16,19],15:[16,21],16:[21,19],17:[21,19],18:[20,16],19:[16,21],20:[16,21],21:[26,19],22:[23,29],23:[29,30],24:[25,26],25:[5,8],26:[25,5],27:[5,8],28:[5,8],29:[5,8],30:[5,8],31:[5,8],32:[5,8]}
(t/'rules_th_swim.py').write_text('# 仅本店关键词；manual规则无模板，必须人工核实。\nRULES = '+repr(R)+'\nIMAGE_RULES = '+repr(I)+'\nFOLLOW = [27,28,25]\nNEXT = '+repr(N)+'\n')
g=(t/'genlib2.py').read_text().replace("'MY':('lib_my','rules_my',[1,2,6],[38,42,52])", "'MY':('lib_my','rules_my',[1,2,6],[38,42,52]),'TH_SWIM':('lib_th_swim','rules_th_swim',[1,2,4],[26,25])")
g=g.replace("s=open('tpl2.js')", "META={'TH':{'name':'Bao Daren TH','label':'泰国箱包店 · Bao Daren TH','aliases':['Bao Daren TH'],'country':'TH','category':'箱包'},'PH':{'name':'Bao Daren PH','label':'菲律宾箱包店 · Bao Daren PH','aliases':['Bao Daren PH'],'country':'PH','category':'箱包'},'MY':{'name':'Bao Daren MY','label':'马来西亚箱包店 · Bao Daren MY','aliases':['Bao Daren MY'],'country':'MY','category':'箱包'},'TH_SWIM':{'name':'F Thailand','label':'泰国泳衣店 · F Thailand','aliases':['F Thailand','F 泰国'],'country':'TH','category':'泳衣'}}\nfor code in out: out[code].update(META[code])\ns=open('tpl2.js')")
(t/'genlib2.py').write_text(g)
# Use latest production engine as template, preserving existing matching fixes.
src=Path('outputs/bd-collector-step1-0.9.39/reply-lib.js').read_text();a=src.index('  const SHOPS = ')+len('  const SHOPS = ');z=src.index(';\n  const IMG',a);tpl=src[:a]+'__SHOPS__'+src[z:]
a=tpl.index('  function shopFor(');z=tpl.index('\n  // 往前找',a)
tpl=tpl[:a]+'''  function shopFor(country, region, shopName='') {
    const norm=s=>String(s||'').normalize('NFKC').replace(/[\\u200b-\\u200f\\ufeff]/g,'').replace(/\\s+/g,'').toLowerCase();
    const name=norm(shopName||country),hit=Object.entries(SHOPS).find(([,s])=>(s.aliases||[s.name]).some(n=>norm(n)===name));
    if(!hit)return null;
    const context=String(shopName?country:'')+' '+String(region||'');
    const code=/泰国|thailand|\\bth\\b/i.test(context)?'TH':/菲律宾|philippines|\\bph\\b/i.test(context)?'PH':/马来西亚|malaysia|\\bmy\\b/i.test(context)?'MY':null;
    return code&&code!==hit[1].country?null:hit[0];
  }
''' +tpl[z:]
tpl=tpl.replace("const hits = S.compiled.filter((r) => r.rx.test(text));", "const hits = S.compiled.filter((r) => r.rx.test(text));\n    if(shop==='TH_SWIM' && hits.some(h=>h.name.startsWith('manual_'))){const h=hits.find(h=>h.name.startsWith('manual_'));return {reason:h.why,rule:h.name,items:[]};}")
# Source labels/timestamps differ for this shop; do not alter other libraries' cleaning.
tpl=tpl.replace("const list = (messages || []).filter", "if(shop==='TH_SWIM')messages=(messages||[]).map(m=>m&&({...m,text:String(m.text||'').split('\\n').filter(l=>l.trim()!=='F Thailand'&&!/^(?:星期[一二三四五六日天]|周[一二三四五六日天])[，,]?\\s*\\d{1,2}:\\d{2}\\s*(?:上午|下午)?$/.test(l.trim())).join('\\n')}));\n    const list = (messages || []).filter")
(t/'tpl2.js').write_text(tpl)
print(out)

import json,re,sys
sys.path.insert(0,sys.argv[1]); from lib_my import L
from openpyxl import Workbook
from openpyxl.styles import Font,Alignment,PatternFill,Border,Side
C=json.load(open(sys.argv[2]))
def norm(x): return re.sub(r'^Bao Daren MY\s*','',re.sub(r'\s+',' ',re.sub(r'^(星期.,? ?[\d:]+ ?[上下]午 ?(Bao Daren MY)?|(星期.|昨天|\d+月\d+日)[^/]*/ *Bao Daren MY */) *','',x)).strip())
bd=[[norm(m['x']) for m in c['msgs'] if m['s']=='bd'] for c in C]
def n_of(th):
  pre=th.replace('\n',' ')[:28]
  return max(1,sum(1 for c in bd if any(x.startswith(pre) for x in c)))
wb=Workbook()
H=Font(bold=True,color='FFFFFF'); HF=PatternFill('solid',fgColor='2F5597')
thin=Side(style='thin',color='D0D7E5'); B=Border(left=thin,right=thin,top=thin,bottom=thin)
W=Alignment(wrap_text=True,vertical='top')
# 说明
ws=wb.active; ws.title='说明'
rows=[['马来西亚店话术库（Bao Daren MY）'],[],
['数据来源','吴芳 2026-10-31 导出：243 段对话、24,166 条消息；已返款 59、已收货 34、已好评 27，其余为破冰、购物车选品、本月已注册、资质差暂不合作'],
['整理方式','全部为 BD 实际发过的原话（马来语 / 英语），按买样返款的成交流程排列；「用过的对话数」= 这句话在多少段对话里出现过'],
['已去掉的内容','评价相关的要求和奖励（5 星好评、带图评价、每条评价 RM1、退款里的「额外金额是感谢你的评价」），详见「已排除内容」'],
['有删减的条目','备注里写了「已删去评价/好评奖励相关内容」，其余文字没有改动'],
['使用顺序','1 开场邀约 → 2 回应样品申请 → 3 介绍买样返款 → 4 打消顾虑 → 5 领券下单 → 6 收货与视频 → 7 返款 → 8 跟进未回复 → 9 加 WhatsApp → 10 老达人与活动'],
[],
['几个发现（供参考）',''],
['1','回应达人的样品申请转化最好：「Hi, we\'re happy to receive your sample request…」开场的 15 段里 9 段成交；而群发式开场「Pelanggan yang dihormati, terima kasih banyak…」9 段里 0 段成交'],
['2','马来西亚达人最常问「有没有直接的免费样品」（62 段），这类对话成交率 48%，是三个店里最低的；用「全额退款就等于免费样品」+「3 个包约 RM25」接'],
['3','加 WhatsApp 是这个店的固定动作（87 段对话），成交后再转到 WhatsApp 维护老达人'],
['4','退款收款方式是 TNG（Touch \'n Go）二维码或银行账户；规则说明里有一版误写成「15 泰铢」，是从泰国店复制的，已在话术库里改掉'],
['5','平台提示「你已经连续向商家发送多条消息」出现 2,218 次，是三个店里最多的；有 31 段对话 BD 连发 10 条以上达人才回复'],
['6','有 84 条达人消息是翻译后的中文，说明采集时开着网页翻译；插件 0.9.13 会改成读原文'],
]
for r in rows: ws.append(r)
ws['A1'].font=Font(bold=True,size=14); ws['A9'].font=Font(bold=True)
for r in range(3,8): ws.cell(r,1).font=Font(bold=True)
ws.column_dimensions['A'].width=18; ws.column_dimensions['B'].width=110
for row in ws.iter_rows(min_row=3):
  for c in row: c.alignment=W
# 话术库
ws=wb.create_sheet('话术库')
hd=['序号','阶段','什么时候用','泰语原话','中文意思','用过的对话数','备注']
ws.append(hd)
for i,(st,sc,th,zh,nt) in enumerate(L,1):
  ws.append([i,st,sc,th,zh,n_of(th),nt])
for c in ws[1]: c.font=H; c.fill=HF; c.alignment=Alignment(vertical='center',wrap_text=True); c.border=B
for row in ws.iter_rows(min_row=2):
  for c in row: c.alignment=W; c.border=B
  if row[6].value and '已删去' in str(row[6].value): row[6].font=Font(color='C00000')
for col,w in zip('ABCDEFG',[6,14,26,70,52,10,30]): ws.column_dimensions[col].width=w
ws.freeze_panes='D2'; ws.auto_filter.ref=f'A1:G{len(L)+1}'
# 已排除
ws=wb.create_sheet('已排除内容')
ws.append(['类别','出现的对话数（共 243 段）','处理'])
def cnt(p): return sum(1 for c in C if any(m['s']=='bd' and re.search(p,m['x'],re.I) for m in c['msgs']))
ex=[('要求写 5 星好评 / 带图好评',r'5.?star|five.?star|5 bintang|lima bintang','不收录'),
('每条评价给钱（RM1 / RM3）、退款里的「额外金额是感谢你的评价」',r'(ganjaran|bonus|RM ?\d|reward|insentif|subsidi|subsidy|wang tunai).{0,60}(ulasan|review)|(ulasan|review).{0,60}(ganjaran|bonus|RM|reward|subsidy)|bayaran berlebihan|jumlah (lebihan|tambahan)','不收录；混在其他话术里的，删去这部分'),
('把合作目的说成「收集评价」',r'mengumpul(kan)? ulasan|collect(ing)? (more )?(store |customer |genuine user )?reviews|gathering customer reviews','不收录'),
('「就算我们不退款，你也可以去平台退货退款」',r'pemulangan dan bayaran balik di platform|return and refund on the platform','不收录：等于让达人用平台退货兜底，容易引起纠纷'),
('规则说明误写成泰铢',r'Baht Thai','话术库里已改正'),
]
for name,p,how in ex: ws.append([name,cnt(p),how])
for c in ws[1]: c.font=H; c.fill=HF; c.border=B
for row in ws.iter_rows(min_row=2):
  for c in row: c.alignment=W; c.border=B
for col,w in zip('ABC',[46,22,50]): ws.column_dimensions[col].width=w
wb.save(sys.argv[3])
print('saved',len(L))

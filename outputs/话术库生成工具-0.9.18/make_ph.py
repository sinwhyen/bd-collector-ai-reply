import json,re,sys
sys.path.insert(0,sys.argv[1]); from lib_ph import L
from openpyxl import Workbook
from openpyxl.styles import Font,Alignment,PatternFill,Border,Side
C=json.load(open(sys.argv[2]))
def norm(x): return re.sub(r'^Bao Daren PH\s*','',re.sub(r'\s+',' ',re.sub(r'^(星期.,? ?[\d:]+ ?[上下]午 ?(Bao Daren PH)?|(星期.|昨天|\d+月\d+日)[^/]*/ *Bao Daren PH */) *','',x)).strip())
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
rows=[['菲律宾店话术库（Bao Daren PH）'],[],
['数据来源','肖巧玉 2026-10-30 两次导出合并：246 段对话、20,859 条消息；已返款 81、已收货 60、已好评 27，其余为破冰、重复索要样品等'],
['整理方式','全部为 BD 实际发过的原话（菲律宾语 / 英语），按买样返款的成交流程排列；「用过的对话数」= 这句话在多少段对话里出现过'],
['已去掉的内容','评价相关的要求和奖励（5 星好评、带图评价、每条评价给钱、退款里的「额外金额是感谢你的评价」），详见「已排除内容」'],
['有删减的条目','备注里写了「已删去评价/好评奖励相关内容」，其余文字没有改动'],
['使用顺序','1 开场邀约 → 2 回应样品申请 → 3 介绍买样返款 → 4 打消顾虑 → 5 领券下单 → 6 收货与视频 → 7 返款 → 8 跟进未回复 → 9 加 Viber → 10 老达人与活动'],
[],
['几个发现（供参考）',''],
['1','⚠ 10 月 21 日 11:16–14:49，有 15 位达人的聊天里收到了一条以「global_seller_id… sid_ucp_v1=…」开头的消息，这是商家后台的登录凭证（cookie）。拿到它的人可能直接登录你们的后台。请尽快退出所有登录设备、修改密码，并检查当天用的第三方群发软件'],
['2','菲律宾达人最常问「有没有直接的免费样品」（96 段对话），比问「要不要先付钱」多得多；用「其实和免费样品差不多 + 有销量还有佣金」这条接'],
['3','运费是这个店特有的卡点：选款时要挑运费最低的 3 件组合，达人常因运费太高或 GCash 手续费卡住'],
['4','有 5 段对话达人要退款凭证，4 段说还没收到退款；退款后主动发转账截图（话术 55 号里已经承诺会发）'],
['5','平台提示「你已经连续向商家发送多条消息」出现 1,518 次，跟进和活动群发太密'],
['6','GCash / Maya 是菲律宾正常的收款方式，可以继续用；泰国店话术里出现 GCash 是复制错了'],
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
ws.append(['类别','出现的对话数（共 246 段）','处理'])
def cnt(p): return sum(1 for c in C if any(m['s']=='bd' and re.search(p,m['x'],re.I) for m in c['msgs']))
ex=[('要求写 5 星好评 / 带图好评',r'5.?star|five.?star|limang.?bituin','不收录'),
('每条评价给钱、退款里的「额外金额是感谢你的评价」',r'(reward|bonus|piso|pesos?|incentive|subsidy).{0,60}review|review.{0,60}(reward|bonus|piso|pesos|subsidy)|sobrang bayad|additional amount refunded|additional 30 pesos','不收录；混在其他话术里的，删去这部分'),
('把合作目的说成「收集评价」',r'review content|tunay na feedback|feedback at reviews|mas maraming tapat na review','不收录'),
('「不写好评会影响退款」',r'maaapektuhan nito ang anumang hinaharap na refund|affect future refunds','不收录'),
('「就算我们不退款，你也可以去平台退货退款」',r'request ng return|return at refund sa platform|return and refund on the platform','不收录：等于让达人用平台退货兜底，容易引起纠纷'),
('商家后台登录凭证（cookie）被发给达人',r'sid_ucp_v1|cookie-consent','不收录；请尽快退出登录、改密码'),
]
for name,p,how in ex: ws.append([name,cnt(p),how])
for c in ws[1]: c.font=H; c.fill=HF; c.border=B
for row in ws.iter_rows(min_row=2):
  for c in row: c.alignment=W; c.border=B
for col,w in zip('ABC',[46,22,50]): ws.column_dimensions[col].width=w
wb.save(sys.argv[3])
print('saved',len(L))

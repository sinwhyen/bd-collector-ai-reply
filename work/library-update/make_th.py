import json,re,sys
sys.path.insert(0,sys.argv[1]); from lib import L
from openpyxl import Workbook
from openpyxl.styles import Font,Alignment,PatternFill,Border,Side
C=json.load(open(sys.argv[2]))
def norm(x): return re.sub(r'\s+',' ',re.sub(r'^(星期.,? ?[\d:]+ ?[上下]午 ?(Bao Daren TH)?|(星期.|昨天|\d+月\d+日)[^/]*/ *Bao Daren TH */) *','',x)).strip()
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
rows=[['泰国店话术库（Bao Daren TH）'],[],
['数据来源','杨勤辉 2026-10-30 导出：40 段对话、4,920 条消息，状态均为已收货 / 已好评 / 已返款'],
['整理方式','全部为 BD 实际发过的原话，按买样返款的成交流程排列；「用过的对话数」= 这句话在多少段对话里出现过'],
['已去掉的内容','评价相关的要求和奖励（5 星好评、带图评价、每条评价给现金、「后台样品不能评价所以要自己下单」），详见「已排除内容」'],
['有删减的条目','备注里写了「已删去评价/好评奖励相关内容」，其余文字没有改动'],
['使用顺序','1 开场邀约 → 2 回应样品申请 → 3 介绍买样返款 → 4 打消顾虑 → 5 领券下单 → 6 收货与视频 → 7 返款 → 8 跟进未回复 → 9 加 LINE → 10 老达人与活动'],
[],
['几个发现（供参考）',''],
['1','达人最常卡住的地方是「要先付钱」：明确说不方便先付或拒绝先买的有多段，用「先垫付 + 拉进 LINE 群看已退款记录」这条接得最好'],
['2','领券流程步骤多，达人常问「券怎么领」「找不到」，下单前截图核对 2-3 次；可以准备一张领券步骤截图配合发送'],
['3','有 2 位达人要过退款转账凭证（สลิป），聊天里没有发；退款后主动发凭证截图更能建立信任'],
['4','有 8 段对话向达人要「信用卡号」，8 段写的是「GCash」（菲律宾的收款方式），泰国达人会困惑；话术库里统一用「收款账户 / 银行二维码」'],
['5','有 4 段对话里发了越南语、3 段发了中文给泰国达人，是复制错了'],
['6','平台提示「你已经连续向商家发送多条消息」出现 652 次，群发活动消息太密'],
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
ws.append(['类别','出现的对话数（共 40 段）','处理'])
def cnt(p): return sum(1 for c in C if any(m['s']=='bd' and re.search(p,m['x']) for m in c['msgs']))
ex=[('要求写 5 星好评 / 带图好评',r'รีวิว\s*5\s*ดาว|5 ดาว','不收录'),
('每条评价给现金奖励（5 / 15 泰铢）',r'รางวัล.{0,20}รีวิว|รีวิว.{0,30}(บาท|รางวัล)|เงินสนับสนุนรีวิว','不收录；混在其他话术里的，删去这部分'),
('「后台申请的免费样品不能评价，所以要自己下单」',r'สินค้าฟรีที่สมัครผ่านระบบหลังบ้านจะไม่สามารถรีวิว','不收录'),
('把合作目的说成「收集商品评价」',r'เก็บรวบรวมรีวิว|รวบรวมความคิดเห็น|สร้างรีวิว|ต้องการรีวิว','不收录'),
('「就算我们不退款，你也可以去平台退货退款」',r'ส่ง(สินค้า)?คืน(ผ่าน|ไปยัง)แพลตฟอร์ม','不收录：等于让达人用平台退货兜底，容易引起纠纷'),
('向达人要信用卡号',r'บัตรเครดิต','用「收款账户 / 银行二维码」版本代替'),
('写成菲律宾的 GCash',r'GCash','同上'),
]
for name,p,how in ex: ws.append([name,cnt(p),how])
for c in ws[1]: c.font=H; c.fill=HF; c.border=B
for row in ws.iter_rows(min_row=2):
  for c in row: c.alignment=W; c.border=B
for col,w in zip('ABC',[46,22,50]): ws.column_dimensions[col].width=w
wb.save(sys.argv[3])
print('saved',len(L))

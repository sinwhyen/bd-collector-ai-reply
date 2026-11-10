import json,runpy,pathlib,re
base=pathlib.Path('work/library-update');primary=json.load(open('work/primary.json'))[0];rows={}
for r,c,v in primary['cells']:rows.setdefault(r,{})[c]=v
ids=[51,56,78,28]
translations={
'TH':[
'ที่รัก ตอนนี้สินค้ารุ่นนี้มีเฉพาะสีขาวค่ะ ให้เราส่งสีขาวให้ได้ไหมคะ',
'ที่รัก ต้องขอโทษด้วยค่ะ ลิงก์สินค้ารุ่นนี้มีปัญหาเล็กน้อย เรากำลังแก้ไขอยู่ค่ะ เมื่อแก้ไขเสร็จแล้วจะส่งลิงก์ใหม่ให้ คุณนำไปติดแทนได้เลยค่ะ',
'ที่รัก ได้รับสินค้าที่เราส่งให้ก่อนหน้านี้หรือยังคะ ตามข้อกำหนดของบริษัท ไม่สามารถขอตัวอย่างซ้ำได้ค่ะ กรุณาทำวิดีโอโปรโมตตัวอย่างที่ได้รับก่อน เมื่อมียอดขายระดับหนึ่งแล้วจึงขอตัวอย่างอีกครั้งได้ค่ะ',
'ที่รัก การทำวิดีโออย่างต่อเนื่องช่วยเพิ่มโอกาสให้คนเห็นสินค้าค่ะ คุณสามารถลงวิดีโอสินค้าต่างรุ่นของเราทุกวัน โดยเน้นจุดเด่น เช่น ความจุ การกันน้ำ หรือความประณีต และถ่ายในหลายสถานที่ เช่น ถนน สวนสาธารณะ ชายหาด บ้าน ห้องนอน หรือหน้ากระจก จะพูดแนะนำพร้อมสาธิตคุณสมบัติ หรือทำเป็นเรื่องราวก็ได้ค่ะ หวังว่าคำแนะนำนี้จะช่วยคุณได้นะคะ'],
'PH':[
'Dear, puti na lang po ang available na kulay ng produktong ito sa ngayon. Puwede po bang puti ang ipadala namin sa inyo?',
'Dear, pasensya na po, may kaunting problema sa link ng produktong ito at inaayos na namin. Kapag naayos na po, ipapadala ko ulit ang link para mailagay ninyo sa inyong video.',
'Dear, natanggap na po ba ninyo ang produktong ipinadala namin dati? Ayon po sa patakaran ng kumpanya, hindi maaaring paulit-ulit na humiling ng sample. Paki-promote muna sa video ang bagong sample na natanggap ninyo. Kapag mayroon nang sapat na benta, maaari po kayong mag-apply muli.',
'Dear, mas marami pong pagkakataong makita ang mga produkto kapag tuloy-tuloy ang paggawa ng video. Maaari kayong mag-post araw-araw ng iba-ibang produkto namin at ipakita ang selling points, gaya ng malaking kapasidad, pagiging waterproof, o maayos na detalye. Maaari rin pong mag-shoot sa iba-ibang lugar: kalye, parke, beach, bahay, kuwarto, o harap ng salamin. Puwede pong magpakilala habang ipinapakita ang features, o gumawa ng maikling kuwento. Sana po ay makatulong ito sa inyo.'],
'MY':[
'Sayang, buat masa ini produk ini hanya ada stok warna putih. Boleh saya hantarkan warna putih kepada anda?',
rows[56][1],
'Sayang, adakah anda sudah menerima produk yang saya hantarkan sebelum ini? Mengikut peraturan syarikat, permohonan sampel tidak boleh dibuat berulang kali. Promosikan dahulu sampel baharu yang diterima melalui video. Selepas mencapai jumlah jualan tertentu, anda boleh memohon semula.',
'Sayang, penghasilan video secara berterusan memberi lebih banyak peluang pendedahan. Anda boleh menerbitkan video produk kami yang berbeza setiap hari dan menonjolkan kelebihannya, seperti kapasiti besar, kalis air atau perincian yang kemas. Cuba juga pelbagai lokasi seperti jalan, taman, pantai, rumah, bilik tidur atau di hadapan cermin. Anda boleh memperkenalkan produk sambil menunjukkan cirinya atau menghasilkan jalan cerita. Semoga cadangan ini membantu anda.']}
patterns={
'TH':[r'มีสีไหนเหลือ|เหลือสีอะไร|out of stock colou?r',r'ลิงก์เสีย|ลิงก์เปิดไม่ได้|broken listing link',r'ขอตัวอย่างซ้ำ|ขอสินค้าตัวอย่างอีกรอบ|repeat sample request',r'ถ่ายวิดีโอที่ไหนดี|ไอเดียสถานที่ถ่าย|filming location ideas'],
'PH':[r'anong kulay ang natitira|out of stock colou?r',r'sira ang link|broken listing link',r'paulit.ulit na sample|repeat sample request',r'saan mag.shoot|filming location ideas'],
'MY':[r'warna apa yang tinggal|out of stock colou?r',r'pautan rosak|broken listing link',r'mohon sampel berulang|repeat sample request',r'lokasi penggambaran|filming location ideas']}
files={'TH':('lib.py','rules.py'),'PH':('lib_ph.py','rules_ph.py'),'MY':('lib_my.py','rules_my.py')};new={};counts={};examples=[]
for code,(lf,rf) in files.items():
 old=runpy.run_path(str(base/lf))['L'];counts[code]=len(old);new[code]=[];added=[]
 for k,r in enumerate(ids):
  ident=len(old)+k+1;ai=not(code=='MY' and r==56)
  note='新增·来自晶晶+欧阳·'+('AI 翻译，需本地 BD 校对后再用' if ai else '沿用来源XLS马来语原话；需本地BD复核')+f'；主文件「合作优秀的达人」第{r+1}行；单条作者未能区分'
  if r==78:note+='；仅用于再次申请免费样品，不能改变已约定买样返款条件；销量门槛须按现行政策核实'
  if r==51:note+='；仅在已核实确实只有白色库存时使用'
  if r==56:note+='；仅在确实发生链接故障时使用'
  stage=['2 回应样品申请','6 收货与视频','2 回应样品申请','6 收货与视频'][k]
  scene=['确认剩余颜色与替代发货','商品链接故障后的恢复说明','重复申请免费样品的边界','具体拍摄场景和卖点指导'][k]
  added.append((stage,scene,translations[code][k],rows[r][2],note));new[code].append({'id':ident,'ai':ai,'sourceRow':r+1,'scene':scene})
 (base/lf).write_text((base/lf).read_text()+'\n# 晶晶+欧阳补充；仅追加，不改已有编号。\nL.extend('+repr(added)+')\n')
 rules=[('supplement_'+str(k),patterns[code][k],[len(old)+k+1],added[k][1]) for k in range(4)]
 # Prepend only specific added rules; existing rules and relative order are unchanged.
 patch='\n# 新增特定问题优先匹配；原规则保留原次序。\nRULES[0:0] = '+repr(rules)+'\n'
 patch+='NEXT.update('+repr({len(old)+1:[len(old)+4],len(old)+2:[len(old)+4],len(old)+3:[len(old)+4]})+')\n'
 (base/rf).write_text((base/rf).read_text()+patch)
 for k in [0,1,3]:examples.append({'shop':code,'text':['out of stock colour','broken listing link','repeat sample request','filming location ideas'][k],'id':len(old)+k+1})
json.dump({'new':new,'oldCounts':counts,'examples':examples},open('work/update-meta.json','w'),ensure_ascii=False,indent=2)

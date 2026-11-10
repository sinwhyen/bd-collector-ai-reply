from pathlib import Path
import json,re,shutil
w=Path('work/vn-bags');C={x['id']:x for x in json.loads((w/'candidates.json').read_text())};R=json.loads((w/'local-normalized.json').read_text());out=Path('outputs/越南箱包话术库_BaoDarenVN_2026-11-03');out.mkdir(exist_ok=True);t=out/'工具';shutil.copytree('outputs/菲律宾泳衣接入修复-0.9.41/工具',t,ignore=shutil.ignore_patterns('__pycache__'))
spec=[
(74,1,'开场介绍包款','你好，我们有一些很漂亮的包款，可以与贵方合作吗？','Hello! We have some beautiful bag designs. Could we work with you?'),
(118,1,'介绍BAO DAREN品牌','你好，我是BAO DAREN，我们有一些漂亮包款，可以合作吗？','Hello, I’m from BAO DAREN. We have some beautiful bag designs. Could we work with you?'),
(109,1,'正式合作邀约','亲爱的合作伙伴，公司有一些商品希望与你合作，感兴趣请回复。','Dear partner, our company has some products we’d like to collaborate on with you. Please reply if you’re interested.'),
(100,1,'亲切邀请合作','Dear，想邀请你和我们合作，你觉得怎么样？','Dear, we’d like to invite you to work with us. What do you think?'),
(102,1,'箱包合作意向','Dear❤️我们有包款合作机会，款式漂亮，想问你是否有兴趣。','Dear ❤️, we have a collaboration opportunity for some beautiful bags. Would you be interested?'),
(114,2,'询问能否聊细节','亲爱的，我们可以聊聊合作细节吗？','Dear, could we discuss the collaboration details?'),
(148,2,'询问是否愿意尝试','朋友，你想试试这种合作方式吗？🥰','Dear, would you like to try this way of working together? 🥰'),
(168,2,'询问困难或顾虑','Dear，这次合作有问题吗，或目前无法继续？有任何顾虑都可以告诉我。','Dear, is there an issue with our collaboration, or are you unable to continue at the moment? If you have any concerns, please let me know.'),
(64,3,'收到样品申请后聊款式颜色','你好，很高兴收到你的样品申请，现在有时间聊款式和颜色吗？','Hi, we’re happy to receive your sample request. Do you have time to discuss the styles and colors now?'),
(96,3,'邀请讨论包款与颜色','我们有很多不同包款，你想聊聊款式和颜色吗？','We have lots of different bag designs. Would you like to discuss the styles and colors?'),
(54,3,'已同意用券后指导','太好了，非常感谢你的信任，接下来教你用优惠券下单。','Great! Thank you so much for your trust. Next, I’ll guide you through ordering with the coupon.'),
(47,3,'已约定三件选品后核金额','请选择三件加入购物车并进入付款页，先别付款，截图给我确认金额。','Please choose three products, add them to your cart, and go to checkout. Don’t pay yet—send me a screenshot so I can confirm the amount.'),
(49,3,'折扣后再次核对','亲爱的，收到优惠券了吗？请回购物车重新截图，我要核对金额，先别下单。','Dear, have you received the coupon? Please return to your cart and take another screenshot so I can check the amount. Please don’t place the order yet.'),
(61,3,'等待客服发券','不用急，我陪你等客服发券，有消息马上通知你🥰','No rush. I’ll wait with you for support to issue the coupon, and I’ll let you know as soon as there’s an update. 🥰'),
(66,3,'核对金额与订单编号','亲爱的，请发我这张截图，我需要检查最终金额和订单编号。','Dear, please send me this screenshot so I can check the final amount and order number.'),
(82,3,'联系客服领券并核对','请到店铺主页联系客服领券，收到后核对商品总额但别付款，截图给我确认金额。','Please go to our shop homepage and contact customer service for the coupon. After receiving it, check the total product amount, but don’t pay yet. Please send me a screenshot so I can confirm the amount.'),
(1434,5,'询问包裹是否收到','你收到订单了吗？','Have you received your order yet?'),
(67,6,'跟进已收到的样品与拍摄安排','朋友，跟进之前收到的样品，最近有时间安排拍视频吗？已经开始的话，发布后把视频链接发我。','Dear, may I follow up on the samples you received earlier? Do you have time to arrange the filming soon? If you’ve started, you can send me the video link after posting.'),
(79,6,'询问尚未发现视频的原因','亲爱的，之前申请的样品应该收到了吧？系统还没看到相关视频，想问是来不及拍，还是使用或拍摄遇到问题？忙也没关系，告诉我方便拍摄的时间，我帮你记下来❤','Dear, you’ve probably received the sample you requested earlier, right? We haven’t seen the related video in the system yet. Have you not had time to film, or have you had a problem using the product or filming? If you’re busy, that’s okay—tell me when you expect to be available, and I’ll make a note. ❤'),
(192,6,'发布后索要视频链接','好的，视频发布成功后请把链接发我，谢谢。','Okay, once the video has been posted successfully, please send me the video link. Thank you.'),
(42,6,'已核实缺视频时提醒挂链','合作伙伴，是不是忘了拍这款的视频？主页没看到相关内容，请尽快拍摄发布并挂上商品链接，方便粉丝购买。',"Dear partner, did you forget to film a video for this product? I don't see any related video content on your homepage. Please create a video for this product as soon as possible and add our purchase link to the video so your followers can easily buy it."),
(381,6,'已确认链接维护，先保存视频','亲爱的，抱歉商品链接正在修复，请先保存视频，恢复后我会通知你。','Dear, sorry, the product link is currently being repaired. Please save the video for now, and I’ll let you know when the link has been restored.'),
(145,7,'较久未联系的老达人','朋友，很久没联系了，你最近怎么样？','Dear, we haven’t been in touch for a while. How have you been?'),
(144,7,'表达期待合作','朋友，我很期待与你合作。','Dear, I’m really looking forward to working with you.'),
(178,7,'跟进上一轮合作意愿','朋友，想跟进上次合作，你还想继续吗？愿意的话回复我，我会尽快安排下一步。','Dear, I’d like to follow up on our previous collaboration. Would you still like to continue? If so, please reply, and I’ll arrange the next steps as soon as possible.'),
(171,7,'询问合作看法','朋友，希望这次有机会合作，你觉得这次合作怎么样？','Dear, I hope we have a chance to work together this time. What do you think about this collaboration?'),
(136,2,'确认是否方便沟通','亲爱的，现在有空吗？🥰','Dear, are you free now? 🥰'),
(139,1,'早安问候','早上好！期待今天可以与你合作。','Good morning! I hope we can work together today.'),
(155,2,'核实信息时请稍等','好的，请稍等。','Okay, please wait a moment.'),
(7,2,'征求同意加Zalo','朋友，我们加Zalo方便聊合作细节好吗？','Dear, could we add each other on Zalo so we can discuss the collaboration details more easily?'),
(84,2,'询问是否愿意加Zalo','为了让合作更顺利，可以加Zalo吗？','Could we add each other on Zalo to make our collaboration go more smoothly?'),
(198,7,'感谢支持','好的，非常感谢！','Yes, thank you so much!')]
E=[]
for cid,stage,scene,zh,en in spec:
 text=C[cid]['text'];src=[r for r in R if r['outcome']=='已返款'and any(m['sender']=='bd'and m['text']==text for m in r['messages'])];assert src,cid
 note=f'本店已返款标注对话原话；来源C{src[0]["index"]:03d}；英文AI翻译需越南BD校对'
 if cid==42:note=note.replace('英文AI翻译需越南BD校对','英文摘取原文英文段')
 if cid==47:note+='；仅用于已约定三件选品方案'
 if cid in [79,42,381]:note+='；先核实真实签收/视频/链接状态，不推测平台结论'
 if len(src)<4:note+='；低频补充条目，需人工核实场景'
 E.append(dict(id=len(E)+1,stage=str(stage)+' '+['开场','介绍合作','寄样','收集地址','发货跟进','催发视频','复购 / 长期合作'][stage-1],scene=scene,text=text,th=text,zh=zh,en=en,enSource='original-fragment'if cid==42 else'ai',note=note,usedConversations=len(src)))
(w/'entries.json').write_text(json.dumps(E,ensure_ascii=False,indent=2))
(t/'lib_vn.py').write_text('L = '+repr([(e['stage'],e['scene'],e['text'],e['zh'],e['note'])for e in E])+'\nEN = '+repr({e['id']:e['en']for e in E})+'\nEN_SOURCE = '+repr({e['id']:e['enSource']for e in E})+'\n')
RULES=[('manual_product',r'kích thước|dung tích|điện thoại|ipad|laptop|A4|chất liệu|chống nước|trọng lượng|nặng|dây đeo|điều chỉnh|khóa kéo|kim loại|size|capacity|waterproof|material|strap|zipper|weight',[],'商品尺寸、容量、材质、防水、重量和肩带等须按具体款核实'),('manual_terms',r'hoàn tiền|hoa hồng|ngân hàng|tài khoản|đánh giá|5\s*sao|refund|commission|review|rating|bank',[],'返款、佣金、收款与评价条款请人工核实'),('manual_address',r'địa chỉ|người nhận|số điện thoại|address|phone',[],'本库缺少可复用收集地址原话，请按已核实平台流程人工处理'),('manual_fee',r'phí ship|phí vận chuyển|cước|giá bao nhiêu|shipping|price|cost',[],'价格与运费分别核实，不凭历史金额作承诺'),('manual_decline',r'không quan tâm|không muốn|đừng nhắn|not interested|no thanks',[],'尊重拒绝，不继续催促'),('manual_count',r'bao nhiêu.*video|mấy.*video|how many.*video',[],'每件视频数量版本不同，按当前约定确认'),('zalo',r'zalo',[30,31],'先征求同意，不带真实账号'),('coupon',r'giảm giá|phiếu|mã giảm|coupon|voucher',[13,16,14],'领券后核对金额，先不直接付款'),('sample',r'mẫu thử|lấy mẫu|sample|mẫu miễn phí',[9,6,7],'收到样品申请先确认合作和选款'),('style',r'kiểu dáng|màu|color|style|design',[10,9],'讨论款式颜色，不保证库存'),('video_done',r'đã đăng|đăng rồi|đã gửi|posted|uploaded|(?:^|\n)#[A-Za-z0-9+/=]{12,}',[20,32,24],'已发布后确认链接并感谢'),('video_pending',r'video|quay|clip|film',[18,19,20],'询问拍摄安排和困难'),('received',r'nhận.*hàng|nhận.*sản phẩm|received|arrived',[17,18,19],'先确认收货，后安排拍摄'),('agree',r'đồng ý|được|vâng|dạ|quan tâm|\bok\b|yes|okay',[6,9,11],'同意后按流程确认'),('concern',r'vấn đề|băn khoăn|chi tiết|hợp tác|concern|how|detail',[6,8,7],'询问细节和顾虑'),('thanks',r'cảm ơn|thank',[32,24,25],'感谢并礼貌沟通后续')]
N={i:([6,9,10]if i<11 else[13,16,29]if i<17 else[18,19,20]if i<23 else[6,8,9])for i in range(1,33)}
(t/'rules_vn.py').write_text('RULES = '+repr(RULES)+'\nIMAGE_RULES = []\nFOLLOW = [23,25,8]\nNEXT = '+repr(N)+'\n')
f=t/'genlib2.py';s=f.read_text().replace("'PH_SWIM':('lib_ph_swim','rules_ph_swim',[1,2,5],[10,11])", "'PH_SWIM':('lib_ph_swim','rules_ph_swim',[1,2,5],[10,11]),'VN':('lib_vn','rules_vn',[1,2,4],[8,29])");s=s.replace('for code in out: out[code].update(META[code])',"META['VN']={'name':'Bao Daren VN','label':'越南箱包店 · Bao Daren VN','aliases':['Bao Daren VN'],'country':'VN','category':'箱包'}\nfor code in out: out[code].update(META[code])");f.write_text(s)
# Preserve current engine fixes as template; add manual safeguards only for the new shop.
base=Path('outputs/bd-collector-step1-0.9.46/reply-lib.js').read_text();a=base.index('  const SHOPS = ')+len('  const SHOPS = ');z=base.index(';\n  const IMG',a);tpl=base[:a]+'__SHOPS__'+base[z:];tpl=tpl.replace("['TH_SWIM','PH_SWIM'].includes(shop)","['TH_SWIM','PH_SWIM','VN'].includes(shop)").replace("l.trim()!=='F PHILIPPINES'", "l.trim()!=='F PHILIPPINES'&&l.trim()!=='Bao Daren VN'")
tpl=tpl.replace("const code=/泰国", "const code=/越南|vietnam|viet nam|\\bvn\\b/i.test(context)?'VN':/泰国");(t/'tpl2.js').write_text(tpl)
print('Selected',len(E),'source-exact templates; output',out)

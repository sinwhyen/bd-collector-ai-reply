from pathlib import Path
import json,unicodedata,re
w=Path('work/th-swim-20261101');C={c['candidate']:c for c in json.loads((w/'candidates.json').read_text())};R=json.loads((w/'local-normalized.json').read_text())
# candidate, stage, scene, Chinese meaning, English faithful translation
spec=[
(10,1,'首次联系，介绍F品牌泳衣','你好，我来自F品牌，我们有很漂亮的泳衣，可以和贵方合作吗？','Hello! I’m from the F brand. We have some beautiful swimwear. Could we work with you?'),
(94,1,'首次联系，邀请了解','亲爱的，我们公司有一些想与你合作的商品，想了解请回复。',"Dear, our company has some products we’d like to collaborate on with you. Please reply if you’d like to learn more."),
(95,1,'首次联系，英文版','亲爱的，我们公司有一些想与你合作的商品，想了解请回复。',None),
(46,1,'新的合作机会','亲爱的，我们正在开展一种新的合作活动，你有兴趣参加吗？🥰','Dear, we’re currently running a new type of collaboration. Would you be interested in joining? 🥰'),
(71,2,'达人申请后，邀请了解项目','谢谢你的申请！最近有一个新的合作项目，有兴趣了解更多吗？','Thank you for applying! We have a new collaboration project at the moment. Would you like to learn more about it?'),
(87,2,'已看到样品申请，先聊其他合作方式','我看到你的样品申请了，我们还有其他合作福利，想了解吗？','I’ve seen your sample application. We also have another collaboration option. Would you be interested?'),
(91,2,'先发合作详情让达人判断','亲爱的，有一个新的合作机会，比较简单，没有销售压力。要我发详情给你吗？','Dear, I have a new collaboration opportunity for you. It’s quite simple, with no sales pressure. Would you like me to send you the details?'),
(96,3,'确认合作后，讨论款式和颜色','谢谢你愿意合作并申请样品，接下来我们聊聊样品的款式和颜色。','Thank you for choosing to work with us and requesting samples. Next, let’s discuss the styles and colors of your samples.'),
(292,3,'后台样品申请，先确认合作细节','你好！我们在系统里看到你的免费样品申请，想联系你确认合作细节，方便时请回复😊','Hello! We saw your free sample request in the system and wanted to confirm the collaboration details. Please reply when you’re available. 😊'),
(108,3,'已同意用券下单，逐步指导','好的，谢谢你的信任，接下来我一步步教你用优惠券下单。','Okay, thank you for trusting me. Next, I’ll walk you through placing your order with the coupon, step by step.'),
(110,3,'金额已核对，联系客服领券并再次确认','金额已核对，请到店铺主页右上角找客服，发送“领取优惠券”。发完告诉我，我会通知客服发券；收到券后再截图确认最终金额，先不要付款。','Okay, the amount has been checked. Please go to the shop homepage, find customer service in the top-right corner, and send “Request a coupon”. Let me know once you’ve sent it so I can ask the staff to issue your coupon. After receiving it, send me a screenshot so I can check the final amount. Important: don’t pay yet; send the screenshot for confirmation first!'),
(99,3,'优惠券已发送，付款前复核金额','亲爱的，优惠券已发给你。用券后核对所有商品价格，但先不要付款，请截图发我确认金额。','Dear, the coupon has been sent to you. After applying it, check the total product price, but don’t pay yet. Please send me a screenshot so I can confirm the amount.'),
(201,3,'已下单后，要订单编号','好的，亲爱的，请把订单编号发给我。','Okay dear, please send me your order number.'),
(175,5,'已确认一件商品同包打包后告知','我已将获批的一件商品打在同一个包裹里，收到后请立即检查。','I’ve packed the one approved item into the same parcel. Please check it as soon as you receive it.'),
(355,5,'确认是否收货','你收到商品了吗？','Have you received the product yet?'),
(19,6,'已收货，询问拍摄安排','亲爱的，跟进一下之前收到的样品。最近方便安排拍视频吗？如果已经开始，发布后可以把视频链接发给我。','Dear, may I follow up on the samples you received earlier? Would you have time to film a video soon? If you’ve started filming, you can send me the video link after posting.'),
(4,6,'样品已寄出较久，提醒拍摄和挂链','亲爱的，商品寄出一段时间了，希望尽快安排拍视频，发布时别忘记放对应商品链接，谢谢配合！','Dear, the products were shipped some time ago. I hope you can arrange to film the videos as soon as possible. Please remember to add the matching product links when posting. Thank you for your cooperation!'),
(5,6,'已确认签收，逐件拍摄并挂对应链接','亲爱的，下午好！店铺寄出的商品已签收，请尽快为每件商品拍摄并发布推广视频，挂上各自对应的商品链接，方便粉丝下单。期待你的作品，也祝你订单、销售和佣金越来越好！','Good afternoon, dear! The products from our shop have been delivered. Please film and post a promotional video for each item as soon as you can, adding the matching product link so your followers can order easily. We look forward to your lovely videos and wish you lots of orders, great sales, and good commissions!'),
(21,6,'温和提醒，避免强催','亲爱的，小小提醒：有时间别忘了用之前寄给你的样品拍视频。期待你的作品，希望商品能帮你带来订单和佣金。','Dear, just a little reminder: when you have time, please remember to make videos with the samples we sent earlier. We’re looking forward to your work and hope these products bring you more orders and commissions.'),
(44,6,'已约定逐件拍摄，避免多款混在一条','亲爱的，样品寄出一段时间了，请安排拍摄。注意每件商品要分开拍一条视频，不要把多件合在同一个视频里。期待尽快看到！','Dear, the samples were shipped a while ago, so please arrange some time to film. Please film each item in a separate video rather than combining several items in one video. We look forward to seeing your videos soon!'),
(66,6,'尚未看到视频，询问时间或拍摄困难','你好🥰我看到你已收到申请的样品，但系统暂未发现相关视频。是还没时间，还是商品或拍摄遇到问题？忙也没关系，告诉我想什么时候拍，我帮你记下来❤','Hello! 🥰 I see you’ve received the samples you requested, but the system hasn’t found the related video content yet. Have you not had time to film, or is there an issue with the product or filming process? If you’re busy, that’s okay—just tell me when you’d like to film and I’ll make a note of it. ❤'),
(182,6,'已收到达人视频链接，确认并感谢','好的，我收到链接了，非常感谢！期待你更多高质量视频，祝订单和佣金持续增长。','Okay, I’ve received the link. Thank you so much! I look forward to more high-quality videos from you. Wishing you plenty of sales and ongoing commissions!'),
(177,7,'感谢已合作达人的支持','谢谢你支持我们的商品，期待你的视频，更期待你带来源源不断的订单。','Thank you so much for supporting our products. We look forward to your videos—and even more to a steady flow of orders from you.'),
(48,2,'先确认上一轮合作的重要细节','亲爱的，想和你确认上次合作的一些重要细节，请回复。','Dear, there are some important details from our previous collaboration that I’d like to confirm with you. Please reply.'),
(122,2,'主动询问合作顾虑','亲爱的，你对与我们合作有没有顾虑？请告诉我。','Dear, I’d like to know if you have any concerns about working with us. Please tell me.'),
(149,2,'愿意一起解决问题','有任何问题请告诉我，我们一起解决。','If you have any questions, please tell me and we’ll work through them together.'),
(158,7,'礼貌跟进，询问想法','你好，想稍微跟进一下合作，想听听你的看法。','Hello, may I briefly follow up on our collaboration? I’d like to hear your thoughts.'),
(57,7,'询问近期合作意愿','最近有兴趣和我们合作吗？','Would you be interested in working with us at the moment?'),
(60,7,'询问是否继续合作','你有兴趣继续和我们合作吗？','Would you be interested in continuing to work with us?'),
(162,7,'较久未联系的老达人','亲爱的，很久没联系了，我一直欣赏你的视频，想看看还有没有再次合作的机会。','Dear, we haven’t been in touch for a while. I’ve always admired your videos and wanted to see if there’s a chance to work together again.'),
(1,2,'征求同意后再加LINE','亲爱的，我们可以加LINE好友吗？','Dear, could we add each other on LINE?'),
(140,2,'询问是否愿意加LINE了解合作','亲爱的，可以加LINE聊合作细节吗？我也可以把群里的聊天凭证给你看，让你更安心。','Dear, could we add each other on LINE to discuss the collaboration details? I can also show you proof from our group chats to help put your mind at ease.')]
# Recover exact original wording from successful conversations; retain original Unicode.
alltext=[(r,m['text'])for r in R if r['outcome'] in ['已收货','视频已发'] for m in r['messages'] if m['sender']=='bd']
E=[]
for cid,st,scene,zh,en in spec:
 c=C[cid]; matches=[(r,t)for r,t in alltext if unicodedata.normalize('NFKC',t)==c['text']]
 assert matches,(cid,'exact original not found')
 r,text=matches[0]
 assert not re.search(r'https?://|www\.|@[\w.]|\d{7,}|ดาว|รีวิว|เครดิต|บัญชี',text,re.I),(cid,'unsafe')
 count=len({rr['index']for rr,t in alltext if t==text})
 note=f'本店成功进展对话原话；对话{r["index"]:03d}；英文'+('沿用原文' if en is None else '为AI翻译，需泰国BD校对')
 if cid==91:note+='；“没有销售压力”仅适用于双方已确认的本店合作方案'
 if cid==175:note+='；仅用于已确认1件同包打包场景，不能替代真实物流状态'
 if cid in [110,99,108,201]:note+='；仅用于已确认的用券下单流程，不新增付款或返款承诺'
 if cid in [5,66]:note+='；须先确认真实签收状态'
 if cid==140:note+='；如出示凭证须另行脱敏，不提供账号/群链接'
 E.append(dict(id=len(E)+1,stage=f'{st} '+['开场','介绍合作','寄样','收集地址','发货跟进','催发视频','复购 / 长期合作'][st-1],scene=scene,th=text,text=text,zh=zh,en=text if en is None else en,enSource='original' if en is None else 'ai',note=note,sourceConversation=r['index'],usedConversations=count))
(w/'entries.json').write_text(json.dumps(E,ensure_ascii=False,indent=2))
print('entries',len(E),'stage counts',{str(i):sum(e['stage'].startswith(str(i)+' ')for e in E)for i in range(1,8)})

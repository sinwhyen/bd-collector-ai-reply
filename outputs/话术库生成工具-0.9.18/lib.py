# (阶段, 场景, 泰语原话, 中文意思, 备注)
CUT = '已删去评价/好评奖励相关内容，其余为原话'
L = [
# 1 开场
('1 开场邀约','首次触达（最常用）','สวัสดีค่ะ เรามีแบบกระเป๋าที่สวยงามมาก ๆ เราสนใจที่จะร่วมงานกับบริษัทของคุณไหมคะ?','你好！我们有很多很漂亮的包款，有兴趣和我们合作吗？',''),
('1 开场邀约','首次触达（带自我介绍）','สวัสดีค่ะ ดิฉันเปา ต้าเหรินค่ะ เรามีแบบกระเป๋าที่สวยงามมาก ๆ เราอยากจะขอหารือเรื่องการร่วมงานกับบริษัทของคุณค่ะ','你好，我是 Bao Daren。我们有很漂亮的包款，想和你聊聊合作。',''),
('1 开场邀约','首次触达（正式）','เรียน คู่ค้า บริษัทของเรามีผลิตภัณฑ์บางอย่างที่ต้องการร่วมมือกับท่าน โปรดตอบกลับหากท่านสนใจ','尊敬的合作伙伴，我们有一些产品想和您合作，感兴趣请回复。',''),
('1 开场邀约','首次触达（直接说免费样品，泰英双语）','เพื่อนรัก ฉันสามารถส่งตัวอย่างสินค้าฟรีให้คุณได้ คุณสนใจที่จะเรียนรู้เพิ่มเติมหรือไม่? รอคอยคำตอบจากคุณอยู่นะ Dear friend, I can send you some free samples. Would you be interested in learning more? Looking forward to your reply.','亲爱的朋友，我可以给你寄免费样品，想了解一下吗？期待你的回复。',''),
('1 开场邀约','首次触达（样品换视频）','สวัสดีครับ ผมสามารถส่งตัวอย่างให้คุณได้ฟรี แต่คุณจะต้องถ่ายวิดีโอเพื่อใช้ในการโปรโมทด้วย คุณสนใจที่จะเรียนรู้เพิ่มเติมหรือไม่ครับ รอคำตอบจากคุณอยู่นะครับ','你好，我可以免费给你寄样品，但需要你拍视频做推广。想了解一下吗？等你回复。',''),
('1 开场邀约','夸达人主页 + 样品与佣金','สวัสดี ฉันเห็นหน้าแรกของคุณและสไตล์นี้เหมาะมาก คุณต้องการทราบเกี่ยวกับความร่วมมือตัวอย่างฟรี + ค่าคอมมิชชันหรือไม่','你好，我看了你的主页，风格很适合我们。想了解「免费样品 + 佣金」的合作吗？',''),
('1 开场邀约','商品视频少，邀请拍一条（10月佣金翻倍）','ที่รัก～🥰 ตอนนี้สินค้าตัวนี้ยังมีวิดีโอคอนเทนต์ไม่มาก เราจึงอยากเชิญคุณมาช่วยทำวิดีโอโปรโมตให้เราสักหนึ่งคลิปนะคะ! ❤ หากคุณสนใจ ฉันสามารถช่วยลงทะเบียนให้คุณรับรางวัล 【ค่าคอมมิชชัน x2 สำหรับออเดอร์จากวิดีโอใหม่ในเดือนตุลาคม】 ได้ค่ะ! นี่คือการสนับสนุนและคำขอบคุณพิเศษที่เรามอบให้คุณค่ะ! หากสนใจ แจ้งฉันได้เลยนะคะ ฉันจะช่วยลงทะเบียนให้ทันทีค่ะ','亲爱的～这款商品的视频还不多，想邀请你帮我们拍一条推广视频！感兴趣的话，我可以帮你报名【10月新视频订单佣金 x2】，这是我们对你的特别支持和感谢。感兴趣告诉我，我马上帮你报名。','月份按当月活动修改'),
# 2 样品申请
('2 回应样品申请','达人在后台申请了样品（英文）',"Hi, we're happy to receive your sample request. Each of our free samples requires you to shoot three high-quality videos for us to run advertising campaigns. Do you agree?",'你好，很高兴收到你的样品申请。每个免费样品需要你拍 3 条高质量视频，用于我们投放广告。你同意吗？',''),
('2 回应样品申请','达人在后台申请了样品（泰语）','สวัสดีค่ะ เรายินดีที่ได้รับคำขอตัวอย่างของคุณ สำหรับตัวอย่างฟรีแต่ละชิ้น เราขอให้คุณถ่ายวิดีโอคุณภาพสูงจำนวน 3 คลิปเพื่อใช้ในการโฆษณาของเรา คุณตกลงหรือไม่คะ','你好，很高兴收到你的样品申请。每个免费样品需要拍 3 条高质量视频用于我们的广告，你同意吗？',''),
('2 回应样品申请','说明每件样品拍 3 条不同风格视频','เรียนลูกค้า ดิฉันสามารถส่งตัวอย่างสินค้าฟรีให้คุณได้ แต่ตัวอย่างสินค้าฟรีแต่ละชิ้นนั้น คุณต้องส่งคลิปวิดีโอ 3 คลิปในสไตล์ที่แตกต่างกันมาให้ด้วย คุณสามารถส่งให้ได้หรือไม่คะ หากคุณสนใจ โปรดตอบกลับข้อความของดิฉันด้วยนะคะ เนื่องจากนโยบายของบริษัทคือ เราจะจัดส่งสินค้าจากคลังสินค้าได้ก็ต่อเมื่อมีการติดต่อสื่อสารกันแล้วเท่านั้น','我可以给你寄免费样品，但每件样品需要拍 3 条不同风格的视频，可以吗？感兴趣请回复我，公司规定沟通过后才能从仓库发货。',''),
('2 回应样品申请','3 套样品，每套 3-5 条视频，组长审核','เรียนลูกค้า เราจะส่งตัวอย่างให้ 3 ชุด แต่ละชุดต้องใช้คลิปวิดีโอ 3-5 คลิป คุณตกลงหรือไม่? หากคุณสามารถส่งคลิปวิดีโอตามจำนวนที่กำหนดได้ หัวหน้าทีมของเราจะตรวจสอบคลิปวิดีโอและส่งตัวอย่างให้ หากคุณทำได้ โปรดตอบกลับมาหาฉัน แล้วฉันจะส่งรายชื่อคลิปวิดีโอให้หัวหน้าทีมตรวจสอบต่อไป','我们会寄 3 套样品，每套需要 3-5 条视频，你同意吗？能做到的话，我们组长会审核你的视频再发货。可以的话回复我，我把你的视频报给组长审核。',''),
('2 回应样品申请','提醒多申请几款，只申请一款不好通过','คุณสามารถสมัครได้หลายผลิตภัณฑ์ การสมัครเพียงผลิตภัณฑ์เดียวจะทำให้การอนุมัติยากขึ้น หากคุณไม่พบผลิตภัณฑ์ใดที่ถูกใจในคำเชิญ คุณสามารถติดต่อฉันได้','你可以申请多款商品，只申请一款比较难通过。邀请里没有喜欢的款，可以联系我。',''),
('2 回应样品申请','解释申请为什么没通过（要申请 3 款）','ที่รัก สาเหตุเป็นเพราะคุณไม่ได้อ่านข้อความที่เราส่งไปอย่างละเอียด ข้อความทุกข้อความได้ย้ำเตือนให้คุณสมัคร 3 รายการ แต่คุณสมัครเพียง 2 รายการเท่านั้น','亲爱的，原因是你没仔细看我们的消息。每条消息都提醒要申请 3 款，你只申请了 2 款。','语气偏硬，可去掉第一句'),
('2 回应样品申请','补充说明每次发 3 件','นโยบายของเราคือจัดส่งสินค้าครั้งละ 3 ชิ้น','我们的规定是每次发 3 件。',''),
# 3 介绍买样返款
('3 介绍买样返款','引出买样返款（另一种拿免费样品的方式）','ที่รัก ตอนนี้เรามีรูปแบบความร่วมมือใหม่ที่ช่วยให้คุณได้รับสินค้าตัวอย่างฟรี อยากชวนคุณมาทำความรู้จักเพิ่มเติมนะคะ!','亲爱的，我们现在有一种新的合作方式，可以让你拿到免费样品，想给你介绍一下！',''),
('3 介绍买样返款','介绍模式：50% 券 + 自选款式','ที่รัก นี่คือวิธีที่ร้านเราแจกตัวอย่างสินค้าฟรี คุณอยากลองไหมคะ หลายคนก็ทำแบบนี้ เราจะให้คูปองส่วนลด 50% สุดพิเศษแก่คุณ ซึ่งจะทำให้คุณได้สินค้าของเราในราคาที่ถูกมาก สองคนใช้คูปองนี้ไปแล้วเมื่อเช้านี้ ถ้าคุณไม่ต้องการก็ไม่เป็นไรค่ะ ฉันแค่ไม่อยากให้คุณพลาดกิจกรรมดีๆ แบบนี้ คุณสามารถเลือกสไตล์กระเป๋าเองได้เลยค่ะ','亲爱的，这是我们店发免费样品的方式，想试试吗？很多人都这样做。我们给你 50% 专属优惠券，能用很低的价格拿到商品。今早已经有两个人用了。不想要也没关系，只是不想你错过这么好的活动，款式你可以自己选。',''),
('3 介绍买样返款','介绍规则：每件拍 1 条视频，收货后 24 小时内全额退款','ที่รัก ความร่วมมือครั้งนี้เป็นรูปแบบ “ซื้อสินค้าตัวอย่างก่อน แล้วรับเงินคืนภายหลัง” โดยมีรายละเอียดดังนี้ค่ะ คุณสามารถซื้อสินค้าตัวอย่างในราคาพิเศษผ่านลิงก์ร้านค้าของเรา ส่วนลดอยู่ที่ประมาณ 50% และราคาหลังหักส่วนลดต่ำกว่าต้นทุนสินค้าของเรา 1. สินค้าแต่ละชิ้นต้องถ่ายและโพสต์วิดีโอสั้นต้นฉบับเพียง 1 คลิป พร้อมแท็กหรือกล่าวถึงร้านค้า และใส่ลิงก์สินค้าที่ตรงกัน 2. เมื่อทำครบทุกขั้นตอนแล้ว กรุณาส่งรหัสโฆษณาวิดีโอมาให้เราตรวจสอบ 3. เมื่อตรวจสอบแล้วถูกต้องครบถ้วน เราจะดำเนินการคืนเงินเต็มจำนวนให้ภายใน 24 ชั่วโมงค่ะ','亲爱的，这次合作是「先买样品，后返款」：通过我们店的链接用约 5 折的特价买样品，折后价低于我们的成本。1. 每件商品拍并发布 1 条原创短视频，标记店铺并挂对应商品链接；2. 完成后把视频投流码发给我们审核；3. 审核无误后 24 小时内全额退款。',CUT+'（删去原第 2 条）'),
('3 介绍买样返款','询问是否接受','ที่รัก คุณเห็นด้วยกับวิธีการรับตัวอย่างฟรีแบบนี้ไหม?🥰','亲爱的，你同意用这种方式领免费样品吗？🥰',''),
('3 介绍买样返款','让达人放心，流程很快','ขั้นตอนนี้สามารถทำเสร็จได้อย่างรวดเร็ว ผมจะแนะนำขั้นตอนให้คุณ ดังนั้นไม่ต้องกังวลไปครับ สามารถจัดส่งได้ในวันพรุ่งนี้','这个流程很快就能完成，我一步步带你做，别担心，明天就能发货。',''),
('3 介绍买样返款','说明样品等于免费','ที่รัก สินค้าตัวอย่างถือว่าให้คุณฟรีนะคะ! หลังจากคุณถ่ายวิดีโอเสร็จเรียบร้อยแล้ว เราจะคืนเงินให้คุณเต็มจำนวนตามเงื่อนไขความร่วมมือ ดังนั้นสุดท้ายคุณจะไม่ต้องรับผิดชอบค่าใช้จ่ายของสินค้าตัวอย่างค่ะ','亲爱的，样品就当是免费送你的！你拍完视频后，我们按合作条件全额退款，最后样品不用你花一分钱。',CUT),
# 4 顾虑
('4 打消顾虑','达人：要我先付钱吗？/不方便先付（附 LINE 群证明）','ที่รัก ตอนนี้คุณเพียงแค่สำรองจ่ายไปก่อนชั่วคราวนะคะ หลังจากนั้นทางเราจะดำเนินการคืนเงินตามที่ตกลงกันไว้ค่ะ คุณยังไม่ค่อยมั่นใจในทางเราใช่ไหมคะ? เราสามารถเพิ่มเพื่อนกันใน LINE ได้ค่ะ ฉันจะเชิญคุณเข้ากลุ่มกิจกรรมอย่างเป็นทางการ ในกลุ่มมีพาร์ทเนอร์หลายคนที่ได้รับเงินคืนเรียบร้อยแล้ว คุณสามารถเข้าไปดูและตรวจสอบได้ค่ะ','亲爱的，你只是先临时垫付，之后我们会按约定退款。是不是还不太放心？我们可以加 LINE，我拉你进官方活动群，群里很多合作伙伴已经收到退款了，你可以自己看。',''),
('4 打消顾虑','达人说不方便付钱：先问原因','ที่รัก บอกฉันได้ไหมคะว่าเป็นเพราะอะไร ฉันอยากเข้าใจมากขึ้น เผื่อว่าจะมีอะไรที่ฉันช่วยคุณได้ค่ะ','亲爱的，能告诉我是什么原因吗？我想多了解一下，看看有没有能帮你的。',''),
('4 打消顾虑','达人钱不够：提出货到付款','ที่รัก คุณจ่ายเงินสดเมื่อรับสินค้าได้ไหมคะ? เราจะคืนเงินให้คุณทั้งหมด','亲爱的，你可以选货到付款吗？我们会全额退给你。',CUT),
('4 打消顾虑','达人问能不能货到付款','ได้ คุณสามารถทำได้ หากตัวเลือกดังกล่าวปรากฏขึ้นในช่องทางการชำระเงินของคุณ คุณก็สามารถเลือกใช้งานได้เลย','可以，只要你的支付页面有这个选项，直接选就行。',''),
('4 打消顾虑','怕被骗：列出已退款达人','ที่รักค่ะ นี่คือครีเอเตอร์ที่เราเคยคืนเงินให้ไปแล้วทั้งหมด คุณสามารถสั่งซื้อด้วยความมั่นใจได้ ไม่มีการหลอกลวงใดๆ กรุณาเชื่อใจฉันนะคะ','亲爱的，这些都是我们已经退过款的达人，你可以放心下单，没有任何欺骗，请相信我。','配已退款达人截图（达人信息先打码）'),
('4 打消顾虑','怕被骗：店铺经营年限','เรียนลูกค้า โปรดวางใจได้เลย! เราดำเนินธุรกิจมาตั้งแต่ปี 2023 และได้ดำเนินการคืนเงินให้กับลูกค้าจำนวนมากมาแล้วนับไม่ถ้วน เราจะไม่ยอมเสี่ยงต่อชื่อเสียงอันยาวนานของเราอย่างเด็ดขาด ตราบใดที่คุณดำเนินการตามขั้นตอนทั้งหมดตามที่ตกลงกันไว้ เราจะดำเนินการคืนเงินเต็มจำนวนให้คุณตรงเวลาอย่างแน่นอน','请放心！我们从 2023 年就开始经营，已经给无数客户退过款，绝不会拿多年的信誉冒险。只要按约定完成所有步骤，一定按时全额退款。',''),
('4 打消顾虑','怕被骗：店铺销量高','ได้เลยค่ะ คุณลูกค้าสามารถตรวจสอบข้อมูลยอดขายของทางร้านเราได้นะคะ ร้านเรามียอดขายสูงและเป็นร้านที่ติดอันดับต้นๆ ดังนั้นจึงไม่มีเหตุผลใดๆ ที่เราจะต้องเข้าไปเกี่ยวข้องกับการฉ้อโกงทุกรูปแบบค่ะ','可以的，你可以查我们店的销量数据。我们店销量高、排名靠前，没有任何理由去做欺诈的事。',''),
('4 打消顾虑','怕被骗：已给很多达人退款','โปรดวางใจได้ เราได้ดำเนินการคืนเงินให้กับอินฟลูเอนเซอร์หลายท่านเรียบร้อยแล้ว เราไม่มีทางกระทำการใดๆ ที่เป็นการหลอกลวงอย่างแน่นอน','请放心，我们已经给很多达人退过款，绝对不会做任何欺骗的事。',''),
('4 打消顾虑','问货从哪里发','ที่รัก เรามีร้านค้าในประเทศไทยและจะจัดส่งสินค้าจากที่นั่น','亲爱的，我们在泰国有店，从泰国发货。','原话后半句是让达人发领券后的购物车截图，按需要接上'),
('4 打消顾虑','只想要 2 件可以吗','ได้เลยค่ะ ฉันอยากให้คุณได้รับสินค้าฟรี 3 ชิ้นแน่นอน จะช่วยให้สร้างยอดขายและได้รับคอมมิชชั่นได้ง่ายขึ้น แต่ถ้าคุณต้องการเพียง 2 ชิ้นก็ได้เช่นกันค่ะ','可以的。我当然希望你拿 3 件，更容易出单拿佣金；但你只要 2 件也可以。',''),
('4 打消顾虑','为什么 3 条视频不能同一天发','เรียนลูกค้า การโพสต์วิดีโอสามรายการในหมวดหมู่สินค้าเดียวกันในวันเดียวกันจะส่งผลให้จำนวนผู้เข้าชมลดลง','同一天发 3 条同类商品的视频，流量会变低。',''),
('4 打消顾虑','样品太多拍不过来/最近忙：不催','ดูแลความปลอดภัยด้วยนะคะที่รัก ส่วนวิดีโอยังไม่ต้องรีบค่ะ รอให้คุณสะดวกแล้วค่อยถ่ายก็ได้ค่ะ','亲爱的注意安全，视频不着急，等你方便再拍就好。',CUT),
('4 打消顾虑','选的款没货/不在活动里','กระเป๋ารุ่นนี้หมดสต็อกในประเทศไทยแล้ว','这款在泰国已经没货了。','原话后面跟了一个 😭'),
('4 打消顾虑','达人要换款','จำเป็นต้องส่งสินค้าทดแทนมาให้ฉัน และฉันต้องตรวจสอบว่ามีในสต็อกหรือไม่','你把想换的款发给我，我查一下有没有库存。',''),
('4 打消顾虑','建议换不同款，拍出来更丰富','ที่รักคะ ฉันว่าเราน่าจะเปลี่ยนกระเป๋าสตางค์ใบนี้เป็นแบบอื่นดีไหมคะ พอดีว่าใบที่คุณเลือกมาสองใบนั้นมันเหมือนกันเป๊ะเลย ถ้าเลือกแบบอื่นมาด้วยก็น่าจะช่วยให้ภาพถ่ายดูมีความหลากหลายมากขึ้นค่ะ','亲爱的，这个钱包要不要换一款？你选的两款一模一样，选不同款拍出来会更丰富。',''),
# 5 下单
('5 领券下单','达人同意后','โอเค ขอบคุณมากสำหรับความไว้วางใจ ต่อไปฉันจะแนะนำวิธีการใช้คูปองเพื่อสั่งซื้อสินค้าค่ะ','好的，非常感谢你的信任，接下来我教你怎么用券下单。',''),
('5 领券下单','先选 3 款加购物车截图','รบกวนเลือกสินค้า 3 รายการใส่ตะกร้า แล้วส่งภาพหน้าจอมาให้ฉันหน่อยนะคะ เพื่อที่ฉันจะได้ตรวจสอบยอดรวมและเช็กสถานะสินค้าให้ค่ะ จากนั้นเราค่อยมาดูคูปองส่วนลดแล้วดำเนินการสั่งซื้อกันค่ะ!','麻烦选 3 款商品加入购物车，截图发给我，我核对总价和库存，然后再领券下单！',''),
('5 领券下单','加购物车到结算页，先别付款','กรุณาเพิ่มสินค้าข้างต้นลงในตะกร้าสินค้าของคุณ จากนั้นไปยังหน้าชำระเงิน แต่โปรดอย่าชำระเงินทันที ส่งภาพหน้าจอมาให้ฉันเพื่อยืนยันจำนวนเงิน','请把上面的商品加入购物车，进入结算页面，但先不要付款，截图发给我确认金额。',''),
('5 领券下单','购物车超过 3 件','ที่รัก คุณเลือกได้สูงสุดแค่สามใบเท่านั้นนะคะ เมื่อคุณเห็นว่าได้เอาสินค้าออกไปแล้วหนึ่งใบ ส่งภาพหน้าจอตะกร้าสินค้าของคุณมาให้ฉันอีกครั้ง แล้วฉันจะส่งคูปองส่วนลด 50% สุดพิเศษให้คุณทันทีค่ะ🥰','亲爱的，最多只能选 3 个。删掉一个之后，再把购物车截图发给我，我马上给你发 50% 专属券。',''),
('5 领券下单','金额核对无误，去找客服领券（版本一）','ตกลงค่ะ จำนวนเงินได้รับการยืนยันแล้ว กรุณาไปที่หน้าแรกของร้านค้าของเราและติดต่อฝ่ายบริการลูกค้าเพื่อรับคูปอง หลังจากรับคูปองแล้ว กรุณาแคปหน้าจอและส่งมาให้ฉันตรวจสอบราคาสินค้าทั้งหมด อย่าเพิ่งชำระเงิน กรุณาแคปหน้าจอและส่งมาให้ฉันเพื่อยืนยันส่วนลดอีกครั้ง','好的，金额确认了。请到我们店铺首页联系客服领券。领券后截图发给我核对总价，先别付款，截图给我再确认一次折扣。',''),
('5 领券下单','金额核对无误，去找客服领券（版本二，写明发「รับคูปอง」）','ได้ค่ะ จำนวนเงินถูกต้องแล้ว กรุณาไปที่มุมขวาบนของหน้าหลักร้านค้า ค้นหาฝ่ายบริการลูกค้า แล้วส่งข้อความ "รับคูปอง" (กรุณาแจ้งให้ฉันทราบเมื่อส่งข้อความสำเร็จ ฉันจะเตือนฝ่ายบริการลูกค้าส่งคูปองให้คุณ) หลังจากได้รับคูปองแล้ว ส่งภาพหน้าจอมาให้ฉันยืนยันจำนวนเงินคืนสุดท้าย ห้ามชำระเงินโดยตรง ส่งภาพหน้าจอมายืนยันก่อน!','好的，金额没问题。请到店铺首页右上角找客服，发送「领券」（发完告诉我，我提醒客服给你发券）。收到券后截图给我确认最终退款金额，不要直接付款，先截图确认！',''),
('5 领券下单','告诉达人给客服发什么','คุณสามารถส่งข้อความไปยังฝ่ายบริการลูกค้าโดยระบุว่า "ฉันต้องการใช้คูปอง"','你可以给客服发消息：「我想用优惠券」。',''),
('5 领券下单','找不到店铺入口','ที่รัก ถ้าคุณคลิกที่ลิงก์กระเป๋า ร้านค้าของฉันจะอยู่มุมล่างซ้าย คลิกไปที่ร้านค้าของฉันนะคะ','亲爱的，点开包的链接，左下角就是我的店铺，点进去就行。',''),
('5 领券下单','达人把 BD 当成客服','เรียน คุณลูกค้า ดิฉันไม่ใช่เจ้าหน้าที่ฝ่ายบริการลูกค้า คุณต้องติดต่อฝ่ายบริการลูกค้าเพื่อส่งข้อความแจ้งว่า "ฉันต้องการใช้คูปอง".','我不是客服哦，你需要联系店铺客服，发消息说「我想用优惠券」。',''),
('5 领券下单','等客服发券','ไม่ต้องรีบนะ ฉันจะรอคูปองจากฝ่ายบริการลูกค้าไปพร้อมกับคุณ จะแจ้งให้คุณทราบทันทีหากมีความคืบหน้า🥰','不着急，我陪你一起等客服发券，有进展马上告诉你🥰',''),
('5 领券下单','券到了怎么用','หลังจากกดรับคูปองแล้ว ให้กลับไปที่ตะกร้าสินค้าของคุณและเพิ่มสินค้าเข้าไปใหม่อีกครั้ง ระบบจะปรับลดราคาให้โดยอัตโนมัติ','领完券后回到购物车，重新把商品加进去，系统会自动降价。',''),
('5 领券下单','领券后再截图','ที่รัก คุณได้รับคูปองแล้วหรือยัง โปรดกลับไปที่ตะกร้าสินค้าแล้วถ่ายภาพหน้าจอใหม่ ฉันต้องการตรวจสอบจำนวนเงิน โปรดอย่าสั่งซื้อสินค้า','亲爱的，收到券了吗？请回到购物车重新截图，我要核对金额，先别下单。',''),
('5 领券下单','BD 已发券','ฉันส่งคูปองให้คุณแล้ว กรุณาส่งภาพหน้าจอตะกร้าสินค้าของคุณมาให้ฉันอีกครั้ง','我已经给你发券了，请再把购物车截图发给我。',''),
('5 领券下单','确认可以下单，收集订单号和收款账户','ได้เลยค่ะ ยอดเงินคืนได้รับการยืนยันแล้ว กรุณาสั่งซื้อสินค้าและชำระเงินนะคะ หลังจากชำระเงินสำเร็จแล้ว กรุณาส่งหมายเลขคำสั่งซื้อมาให้ฉัน จากนั้นกรุณาแจ้งข้อมูลบัญชีของคุณให้ฉันทราบค่ะ เมื่อได้รับสินค้าแล้ว กรุณาติดต่อฉันทันที เพื่อให้ฉันสามารถดำเนินการคืนเงินให้คุณได้ค่ะ 😊','好的，退款金额确认了，请下单付款。付款成功后把订单号发给我，再告诉我你的收款账户。收到货后马上联系我，我好给你退款😊','用这条代替要「信用卡号」「GCash」的版本'),
('5 领券下单','下单后核对订单','ที่รัก โปรดส่งภาพหน้าจอนี้ให้ฉัน ฉันต้องการตรวจสอบจำนวนเงินสุดท้ายและหมายเลขคำสั่งซื้อ','亲爱的，请把这个页面截图发给我，我要核对最终金额和订单号。',''),
('5 领券下单','达人问「可以直接下单了吗」','ใช่ค่ะ กรุณาส่งหมายเลขคำสั่งซื้อให้ฉันหลังจากที่คุณทำการสั่งซื้อเรียบร้อยแล้วนะคะ🥰','是的，下单后把订单号发给我哦🥰',''),
# 6 收货拍视频
('6 收货与视频','下单后（说明拍完视频 24 小时内退款）','เพื่อนรัก ขอบคุณมากสำหรับการสนับสนุนของคุณ โปรดติดต่อฉันทันทีหลังจากได้รับสินค้าและบันทึกวิดีโอเสร็จแล้ว เราจะดำเนินการคืนเงินให้คุณภายใน 24 ชั่วโมงหลังจากที่คุณบันทึกวิดีโอเสร็จ','亲爱的朋友，非常感谢你的支持。收到货、拍完视频后请马上联系我，你拍完视频后 24 小时内我们给你退款。',CUT+'（删去括号里的内容）'),
('6 收货与视频','货到了：提醒检查并拍视频','เรียนครีเอเตอร์ที่เคารพ ตัวอย่างสินค้าที่ทางร้านส่งให้คุณจัดส่งถึงแล้วนะคะ รบกวนช่วยถ่ายและโพสต์วิดีโอโปรโมตสำหรับสินค้าแต่ละชิ้นโดยเร็ว พร้อมแนบลิงก์สินค้าที่ตรงกันในวิดีโอ เพื่อให้ผู้ติดตามของคุณสามารถสั่งซื้อได้สะดวกยิ่งขึ้น ขอให้คุณขายดีและได้รับค่าคอมมิชชันอย่างงดงามนะคะ!','尊敬的达人，我们寄的样品已经送到了，麻烦尽快给每件商品拍摄并发布推广视频，挂上对应的商品链接，方便你的粉丝下单。祝你大卖，佣金多多！',''),
('6 收货与视频','货到了：检查有无损坏','โปรดตรวจสอบว่าตัวอย่างสินค้าได้รับความเสียหายหรือไม่เมื่อได้รับสินค้า หลังจากได้รับสินค้า โปรดถ่ายวิดีโอโปรโมตสำหรับแต่ละสินค้าแยกกันและใส่ลิงก์สินค้าให้แฟนคลับสามารถซื้อได้ ขอให้คุณได้รับยอดขายที่ดีและค่าคอมมิชชั่นที่มาก ขอให้ทุกอย่างเป็นไปด้วยดี','收货时请检查样品有没有损坏。收货后给每件商品分别拍推广视频，挂上商品链接方便粉丝购买。祝你销量好、佣金多，一切顺利。',''),
('6 收货与视频','确认样品是否收齐，提醒每件 3-5 条','เรียนลูกค้า คุณได้รับตัวอย่างสินค้าที่เราส่งไปครบหมดแล้วหรือยัง? หากมีสินค้าชิ้นใดขาดหายไป โปรดแจ้งให้เราทราบทันที เราจำเป็นต้องบันทึกวิดีโอ 3-5 คลิปสำหรับสินค้าแต่ละชิ้น ดังนั้นโปรดสละเวลาถ่ายทำวิดีโอที่เกี่ยวข้องสำหรับสินค้าเหล่านั้นโดยเร็วที่สุด ขอบคุณสำหรับความร่วมมือของคุณ','我们寄的样品都收齐了吗？少了哪件请马上告诉我们。每件商品需要拍 3-5 条视频，请尽快抽时间拍，谢谢配合。',''),
('6 收货与视频','收货一段时间没拍：温和询问','ฉันได้รับตัวอย่างมาสักพักแล้วค่ะ~ อยากทราบว่าจะมีกำหนดการถ่ายภาพเร็วๆ นี้ไหมคะ ❤️ ถ้ามีปัญหาอะไรก็บอกได้เลยนะคะ ฉันยินดีช่วยเหลือค่ะ~','样品到你手上有一段时间了～想问下最近有拍摄计划吗？❤️ 有什么问题随时告诉我，我很乐意帮忙～','原话开头写成「ฉันได้รับ」（我收到），建议改成「คุณได้รับ」（你收到）'),
('6 收货与视频','系统里没查到视频','เรียนคุณลูกค้า ทางเราได้จัดส่งสินค้าตัวอย่างให้ท่านไปก่อนหน้านี้แล้ว แต่ยังไม่พบข้อมูลวิดีโอของท่านในระบบ ท่านอาจจะลืมถ่ายวิดีโอหรือเปล่าคะ? รบกวนอย่าลืมว่าจำเป็นต้องถ่ายวิดีโอแยกกันจำนวน 3 คลิปสำหรับสินค้าตัวอย่างแต่ละชิ้นค่ะ','我们之前已经给你寄了样品，但系统里还没看到你的视频，是不是忘记拍了？别忘了每件样品需要分别拍 3 条视频哦。',''),
('6 收货与视频','直接提醒还没拍','จากการตรวจสอบพบว่าคุณยังไม่ได้ถ่ายทำวิดีโอสำหรับผลิตภัณฑ์นี้ โปรดดำเนินการให้แล้วเสร็จโดยเร็วที่สุด','经核查，你还没有给这款商品拍视频，请尽快完成。',''),
('6 收货与视频','达人想先发 1 条就要退款：重申约定','ที่รัก ข้อตกลงก่อนหน้านี้ของเราคือ คุณจะทำและโพสต์วิดีโอหนึ่งคลิปสำหรับสินค้าแต่ละชิ้น เมื่อทำครบแล้วให้ติดต่อฉันทันทีเพื่อดำเนินการคืนเงินค่ะ ฉันไม่แน่ใจว่าเป็นเพราะเครื่องมือแปลภาษาหรือเปล่า ทำให้การสื่อสารระหว่างเรามีความเข้าใจคลาดเคลื่อนกันเล็กน้อย หวังว่าเราจะสามารถทำความเข้าใจขั้นตอนให้ตรงกันและดำเนินงานร่วมกันได้อย่างราบรื่นนะคะ','亲爱的，我们之前约定的是每件商品拍并发布 1 条视频，全部完成后马上联系我退款。可能是翻译工具的原因，我们沟通有点误会，希望我们把流程对齐，顺利合作。',''),
('6 收货与视频','要求每件都拍，完成后马上联系','รบกวนช่วยจัดทำวิดีโอสำหรับการเปิดตัวผลิตภัณฑ์แต่ละรายการ และติดต่อกลับหาฉันทันทีที่ทำเสร็จเรียบร้อยแล้วนะคะ','麻烦给每件商品都拍一条视频，做完马上联系我。','后面接一句：ฉันจะดำเนินการคืนเงินให้คุณทันที（我会马上给你退款）'),
('6 收货与视频','视频不错，要投流码','ที่รัก ฉันคิดว่าวิดีโอของคุณทำออกมาได้ดีมากเลยค่ะ 😊ช่วยส่งโค้ดวิดีโอมาให้หน่อยได้ไหมครับ? ผมช่วยยิงโฆษณาโปรโมตให้ได้นะ','亲爱的，你的视频拍得很好😊 能把视频投流码发给我吗？我帮你投广告推一下。','原话里「ค่ะ」和「ครับ」混用，按 BD 性别统一'),
('6 收货与视频','说明会投广告，双赢','เรายังจะจัดสรรงบประมาณสำหรับการโฆษณา เพื่อเพิ่มยอดเข้าชมวิดีโอของคุณ ซึ่งถือเป็นสถานการณ์ที่ได้ประโยชน์ทั้งสองฝ่ายค่ะ','我们还会拿出广告预算帮你的视频增加播放，这是双赢的。',''),
# 7 返款
('7 返款','达人完成后：要收款码','ได้เลยค่ะที่รัก รบกวนส่งคิวอาร์โค้ดรับเงินผ่านธนาคารให้ฉันหน่อยนะคะ เพื่อที่ฉันจะได้ดำเนินการคืนเงินให้คุณค่ะ','好的亲爱的，麻烦把银行收款二维码发给我，我好给你退款。',''),
('7 返款','达人没有信用卡','รหัส QR ก็สามารถใช้ได้เช่นกัน','用二维码也可以。','可接：บัญชีธนาคารไทยก็สามารถใช้ได้เช่นกัน（泰国银行账户也可以）'),
('7 返款','达人催退款：说明 24 小时内处理','เรียนคุณลูกค้า เราจะดำเนินการในส่วนนี้ให้ภายใน 24 ชั่วโมง และจะรีบแจ้งให้คุณทราบทันทีเมื่อได้รับเงินเรียบร้อยแล้ว โปรดวางใจได้เลยค่ะ','我们会在 24 小时内处理，到账后马上通知你，请放心。',''),
('7 返款','回复晚了，先道歉','ขออภัยที่รัก ฉันไม่ได้สนใจข้อความก่อนหน้านี้ ให้ฉันช่วยคุณเรื่องการเงินของคุณ','抱歉亲爱的，刚才没注意到你的消息，我来帮你处理退款。','原话直译是「我没在意你之前的消息」，泰语读起来有点失礼，建议改成「ขออภัยที่ตอบช้า」（抱歉回复晚了）'),
# 8 跟进
('8 跟进未回复','温和跟进','ที่รัก ไม่แน่ใจว่าช่วงนี้คุณอาจจะยุ่งอยู่หรือเปล่า เลยยังไม่มีเวลาตอบกลับนะคะ~ ฉันเลยอยากทักมาติดตามเรื่องความร่วมมือที่เราเคยพูดคุยกันก่อนหน้านี้อีกครั้งค่ะ','亲爱的，不知道你最近是不是比较忙，还没空回复～所以想再跟进一下我们之前聊的合作。',''),
('8 跟进未回复','问有没有顾虑','สวัสดีตอนเย็นค่ะที่รัก ไม่ทราบว่าคุณมีข้อกังวลหรือข้อสงสัยอะไรเกี่ยวกับการร่วมงานครั้งนี้ไหมคะ? แจ้งให้ฉันทราบได้เลยนะคะ ฉันยินดีช่วยตอบคำถามและชี้แจงให้คุณสบายใจมากขึ้นค่ะ','晚上好亲爱的，对这次合作有什么顾虑或疑问吗？随时告诉我，我很乐意解答，让你更放心。',''),
('8 跟进未回复','问考虑得怎么样','ที่รัก สำหรับความร่วมมือที่เราเคยพูดคุยกันก่อนหน้านี้ คุณตัดสินใจเรียบร้อยแล้วหรือยังคะ?','亲爱的，之前聊的合作，你决定好了吗？',''),
('8 跟进未回复','借商品卖得好跟进','ที่รัก สินค้าของเรามียอดออเดอร์ค่อนข้างดีเลยค่ะ หากคุณสะดวก มีเวลาพูดคุยเกี่ยวกับความร่วมมือของเราก่อนหน้านี้ไหมคะ?','亲爱的，我们的商品出单挺不错的，方便的话聊聊之前的合作？',''),
('8 跟进未回复','保留合作机会','ที่รัก ฉันยังเก็บโอกาสในการร่วมงานที่เราเคยคุยกันไว้ให้คุณอยู่นะคะ อยากสอบถามว่าตอนนี้คุณยังสนใจเข้าร่วมอยู่ไหมคะ?','亲爱的，之前聊的合作机会我还给你留着，现在还有兴趣参加吗？',''),
('8 跟进未回复','关心问候（泰国洪水期间）','ที่รัก ได้ยินมาว่าช่วงนี้หลายพื้นที่มีน้ำท่วมขัง หวังว่าทางคุณจะปลอดภัยและทุกอย่างเรียบร้อยดีนะคะ อย่าลืมดูแลตัวเองและระมัดระวังความปลอดภัยด้วยนะคะ','亲爱的，听说最近很多地方水浸，希望你那边平安、一切都好，注意照顾好自己。','只在相关时期用'),
('8 跟进未回复','周末问候 + 老达人专属福利','ที่รัก~ 🥰 ขอให้มีความสุขในวันหยุดสุดสัปดาห์นะคะ! ฉันมีสิทธิพิเศษเล็กๆ น้อยๆ ที่อยากจะแชร์ให้คุณ และเป็นสิทธิพิเศษสำหรับอินฟลูเอนเซอร์ที่เคยมีผลงานดีในการร่วมงานครั้งก่อนๆ ด้วยนะคะ~ วันนี้คุณว่างไหมคะ? 👀❤️','亲爱的～周末愉快！我有个小福利想分享给你，是给以前合作表现好的达人的专属福利～今天有空吗？👀❤️',''),
# 9 LINE
('9 加 LINE','请求加 LINE（最常用）','ที่รัก ขอแอด LINE ของคุณได้ไหมคะ?','亲爱的，可以加你的 LINE 吗？',''),
('9 加 LINE','加 LINE 的理由：第一时间收到活动','ที่รัก ช่วยแอด LINE ของฉันไว้ได้ไหมคะ? หากมีข้อมูลเกี่ยวกับกิจกรรมและการร่วมงานใหม่ ๆ ฉันจะแจ้งให้คุณทราบทันทีนะคะ!','亲爱的，可以加一下我的 LINE 吗？有新活动和合作我会第一时间告诉你！',''),
('9 加 LINE','加 LINE 的理由：看群里聊天记录更放心','ที่รัก เราแอดเพื่อนกันใน LINE เพื่อพูดคุยรายละเอียดความร่วมมือได้ไหมคะ? เราสามารถส่งประวัติการพูดคุยในกลุ่มให้คุณดูได้ด้วย เพื่อให้คุณมั่นใจมากขึ้นค่ะ','亲爱的，我们加 LINE 聊合作细节好吗？我还可以把群里的聊天记录发给你看，让你更放心。',''),
('9 加 LINE','发出自己的 LINE','ที่รัก～นี่คือบัญชี Line ของฉันนะคะ คุณสามารถแอดฉันไว้ก่อนได้เลยค่ะ 💕 หลังจากนี้เราจะมีกิจกรรมและโอกาสในการร่วมงานต่างๆ เป็นระยะ และจะแชร์ข่าวสารล่าสุดผ่านกลุ่มชุมชนให้ทราบอย่างรวดเร็วด้วยค่ะ หลังจากแอดฉันแล้ว คุณจะได้รับแจ้งกิจกรรมและสิทธิประโยชน์ต่างๆ เป็นคนแรก จะได้ไม่พลาดโอกาสร่วมงานใหม่ๆ นะคะ～','亲爱的～这是我的 LINE，可以先加我💕 之后会定期有活动和合作机会，也会在社群里第一时间分享。加我之后你会最先收到活动和福利通知，不错过新的合作机会～',''),
# 10 老达人 / 活动
('10 老达人与活动','许久未联系的老达人','ไม่ได้เจอกันนานเลย! เรามีสินค้าใหม่ๆ และของแจกฟรีมากมาย และเราหวังเป็นอย่างยิ่งว่าจะได้ร่วมงานกับคุณต่อไป','好久不见！我们有很多新品和免费福利，非常希望能和你继续合作。',''),
('10 老达人与活动','邀请老达人去新开的眼镜店','ที่รัก ผลงานจากการร่วมงานกับเราครั้งก่อนของคุณดีมากเลยค่ะ! ตอนนี้ร้านแว่นตาแห่งใหม่ของเราเปิดอย่างเป็นทางการแล้ว เราอยากชวนคุณกลับมาร่วมงานกับเราอีกครั้ง ไม่ทราบว่าสนใจไหมคะ? หวังว่าจะได้ร่วมงานกับคุณอีกครั้งนะคะ','亲爱的，你上次和我们合作的效果很好！现在我们的新眼镜店正式开业了，想邀请你再次合作，有兴趣吗？',''),
('10 老达人与活动','新店首月佣金 15%','สวัสดีค่ะ มีโอกาสร่วมงานกันมาก่อนที่ร้านกระเป๋า ตอนนี้เราเปิดร้านแว่นใหม่ คอมเดือนแรกสูงถึง 15% สินค้าแว่นขายดีมาก คุณอยากทราบรายละเอียดเพิ่มเติมไหมคะ','你好，我们之前在包包店合作过，现在开了新的眼镜店，首月佣金高达 15%，眼镜卖得很好，想了解一下吗？',''),
('10 老达人与活动','Q4 佣金活动（回复「เข้าร่วม」报名）','รับค่าคอมมิชชันเพิ่มได้อีก! กิจกรรมเพิ่มค่าคอมมิชชันช่วงเดือนตุลาคมถึงธันวาคมเริ่มแล้วนะคะ รับค่าคอมมิชชันสูงสุดถึง 20% รอให้คุณเข้าร่วมอยู่ค่ะ! เพียงตอบกลับว่า “เข้าร่วม” ก็สามารถลงทะเบียนได้เลยค่ะ','还能多赚佣金！10-12 月佣金加码活动开始了，最高 20% 佣金等你参加！回复「参加」就能报名。','群发频率高，注意平台「连续发送多条」提醒'),
('10 老达人与活动','已报名的达人：提醒发新视频','ที่รัก ขอแจ้งเตือนสักนิดนะคะ～ คุณได้เข้าร่วมกิจกรรมค่าคอมมิชชั่นประจำเดือนนี้เรียบร้อยแล้วค่ะ! 🎉\n1. รบกวนใช้สินค้าที่มีอยู่ถ่ายและโพสต์วิดีโอโปรโมตใหม่โดยเร็วด้วยนะคะ\n2. ขอเน้นย้ำว่า เฉพาะออเดอร์ที่เกิดจากวิดีโอใหม่เท่านั้น จึงจะได้รับรางวัลค่าคอมมิชชั่นเพิ่มเติมค่ะ\n3. ตอนโพสต์วิดีโอใหม่ อย่าลืมใส่ลิงก์สินค้าของเราด้วยนะคะ เพื่อให้ผู้ติดตามสามารถสั่งซื้อได้สะดวกค่ะ\nรอชมผลงานใหม่ของคุณนะคะ ขอให้ได้ออเดอร์และค่าคอมมิชชั่นเพิ่มขึ้นค่ะ! 💪','亲爱的，小提醒～你已经报名本月佣金活动了！🎉\n1. 请尽快用手上的商品拍摄并发布新的推广视频；\n2. 只有新视频带来的订单才有额外佣金奖励；\n3. 发新视频时别忘了挂我们的商品链接，方便粉丝下单。\n期待你的新作品，祝订单和佣金都越来越多！💪',''),
]

# 晶晶+欧阳补充；仅追加，不改已有编号。
L.extend([('2 回应样品申请', '确认剩余颜色与替代发货', 'ที่รัก ตอนนี้สินค้ารุ่นนี้มีเฉพาะสีขาวค่ะ ให้เราส่งสีขาวให้ได้ไหมคะ', '这个目前只有白色的有货， 可以给你发白色的货物吗？？？', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第52行；单条作者未能区分；仅在已核实确实只有白色库存时使用'), ('6 收货与视频', '商品链接故障后的恢复说明', 'ที่รัก ต้องขอโทษด้วยค่ะ ลิงก์สินค้ารุ่นนี้มีปัญหาเล็กน้อย เรากำลังแก้ไขอยู่ค่ะ เมื่อแก้ไขเสร็จแล้วจะส่งลิงก์ใหม่ให้ คุณนำไปติดแทนได้เลยค่ะ', '亲爱的，实在抱歉，我们这款产品的链接出来一点小问题，我们正在抢修中，等修复好了之后 我在重新给你发链接你挂上去就好了', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第57行；单条作者未能区分；仅在确实发生链接故障时使用'), ('2 回应样品申请', '重复申请免费样品的边界', 'ที่รัก ได้รับสินค้าที่เราส่งให้ก่อนหน้านี้หรือยังคะ ตามข้อกำหนดของบริษัท ไม่สามารถขอตัวอย่างซ้ำได้ค่ะ กรุณาทำวิดีโอโปรโมตตัวอย่างที่ได้รับก่อน เมื่อมียอดขายระดับหนึ่งแล้วจึงขอตัวอย่างอีกครั้งได้ค่ะ', '亲，请问您之前收到我寄给您的这款产品了吗？？我们公司规定，样品不能重复申请，您需要把新收到的样品的视频进行推广，等到有一定销量后，才可以再次申请。', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第79行；单条作者未能区分；仅用于再次申请免费样品，不能改变已约定买样返款条件；销量门槛须按现行政策核实'), ('6 收货与视频', '具体拍摄场景和卖点指导', 'ที่รัก การทำวิดีโออย่างต่อเนื่องช่วยเพิ่มโอกาสให้คนเห็นสินค้าค่ะ คุณสามารถลงวิดีโอสินค้าต่างรุ่นของเราทุกวัน โดยเน้นจุดเด่น เช่น ความจุ การกันน้ำ หรือความประณีต และถ่ายในหลายสถานที่ เช่น ถนน สวนสาธารณะ ชายหาด บ้าน ห้องนอน หรือหน้ากระจก จะพูดแนะนำพร้อมสาธิตคุณสมบัติ หรือทำเป็นเรื่องราวก็ได้ค่ะ หวังว่าคำแนะนำนี้จะช่วยคุณได้นะคะ', '亲爱的，只有持续制作视频才能获得更多曝光机会。您可以每天发布我们不同的产品视频，突出产品的卖点，比如有的产品容量大，有的产品防水，有的产品比较精致，然后还可以多场景拍摄，比如喧嚣的街头，公园，海边，家里，卧室，镜子跟前等，您可以以介绍的形式进行拍摄，一边展示产品特点，一边介绍，或者还可以剧情拍摄，以上，希望能给帮助到您', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第29行；单条作者未能区分')])

# English keyed by existing stable entry ID; never reorder L.
EN = {1: 'Hi! We have some really beautiful bag designs. Would you be interested in working with us?',
 2: "Hi, I'm Bao Daren. We have some really beautiful bag designs and would love to talk to you about "
    'working together.',
 3: "Dear partner, we have some products we'd love to collaborate with you on. Please reply if you're "
    'interested.',
 4: 'Dear friend, I can send you some free samples. Would you be interested in learning more? Looking '
    'forward to your reply.',
 5: "Hi! I can send you free samples, but you'll need to make videos to promote them. Would you like to "
    'learn more? Looking forward to your reply.',
 6: 'Hi! I checked out your profile, and your style is a great fit. Would you like to hear about a free '
    'sample + commission collaboration?',
 7: "Dear～🥰 There aren't many videos featuring this product yet, so we'd love to invite you to make a "
    "promotional video for us! ❤ If you're interested, I can register you for 【x2 commission on orders "
    "from new videos in October】! It's our special way of supporting and thanking you. Just let me "
    "know, and I'll register you right away!",
 8: "Hi, we're happy to receive your sample request. Each of our free samples requires you to shoot "
    'three high-quality videos for us to run advertising campaigns. Do you agree?',
 9: "Hi, we're happy to receive your sample request. For each free sample, we'd like you to make 3 "
    'high-quality videos for our ads. Would that work for you?',
 10: 'Dear customer, I can send you free samples, but each sample requires 3 videos in different '
     "styles. Would you be able to do that? Please reply if you're interested. Our company can only "
     "arrange warehouse shipping after we've discussed the collaboration.",
 11: "Dear customer, we'll send you 3 sets of samples. Each set requires 3-5 videos. Do you agree? If "
     'you can meet this requirement, our team leader will review the videos and send the samples. '
     "Please reply if you can, and I'll pass the video list to our team leader for review.",
 12: "You can apply for several products. Applying for just one makes approval harder. If you don't see "
     'anything you like in the invitation, feel free to contact me.',
 13: "Dear, this happened because you didn't read our messages carefully. Every message reminded you to "
     'apply for 3 items, but you only applied for 2.',
 14: 'Our policy is to send 3 items at a time.',
 15: "Dear, we have a new way to collaborate that lets you get free samples. I'd love to tell you more!",
 16: 'Dear, this is how our shop offers free samples. Would you like to try it? Lots of people have '
     "joined. We'll give you an exclusive 50% discount coupon so you can get our products at a very low "
     "price. Two people used it this morning. No worries if you'd rather not—I just don't want you to "
     'miss out. You can choose the bag styles yourself.',
 17: 'Dear, this collaboration works on a “buy samples first, get a refund later” basis. You can buy '
     'samples at a special price through our shop link, with a discount of around 50%, below our cost. '
     '1. Make and post 1 original short video for each item, tag or mention our shop, and add the '
     'matching product link. 2. Once all steps are complete, send us the video ad codes for review. 3. '
     "After everything is checked and confirmed, we'll issue a full refund within 24 hours.",
 18: 'Dear, would you agree to get free samples this way?🥰',
 19: "This process is quick. I'll walk you through it step by step, so don't worry. We can ship "
     'tomorrow.',
 20: "Dear, the samples are free for you in the end! After you've finished making the videos, we'll "
     "refund you in full under our collaboration terms, so you won't have to cover the cost of the "
     'samples.',
 21: "Dear, you'll only be paying upfront temporarily, and we'll refund you as agreed afterward. Are "
     "you still feeling unsure about us? We can add each other on LINE, and I'll invite you to our "
     'official activity group. Many partners there have already received their refunds, so you can take '
     'a look and check for yourself.',
 22: "Dear, could you tell me why? I'd like to understand better and see if there's anything I can help "
     'with.',
 23: "Dear, could you choose cash on delivery? We'll refund you in full.",
 24: 'Yes, if that option appears on your payment page, you can go ahead and select it.',
 25: "Dear, these are all creators we've already refunded. You can order with confidence—there's no "
     'scam. Please trust me.',
 26: "Dear customer, please don't worry! We've been in business since 2023 and have already refunded "
     "countless customers. We wouldn't risk the reputation we've built over the years. As long as you "
     "complete all the agreed steps, we'll give you a full refund on time.",
 27: "Of course, you can check our shop's sales figures. Our shop has strong sales and ranks highly, so "
     "there's no reason for us to get involved in any kind of fraud.",
 28: "Please don't worry. We've already refunded many creators, and we would never do anything to "
     'deceive you.',
 29: 'Dear, we have a shop in Thailand and ship from there.',
 30: "Of course! I'd love you to get 3 free items, as that gives you more chances to make sales and "
     "earn commission. But if you'd prefer just 2, that's fine too.",
 31: 'Dear customer, posting three videos in the same product category on the same day will reduce '
     'views.',
 32: "Stay safe, dear. There's no rush with the videos—feel free to make them when it's convenient for "
     'you.',
 33: 'This bag model is out of stock in Thailand.',
 34: "Please send me the replacement item you'd like, and I'll check whether it's in stock.",
 35: 'Dear, would you like to swap this wallet for a different style? The two you picked are exactly '
     'the same. Choosing another style would make your photos more varied.',
 36: "Okay, thank you so much for your trust. Next, I'll show you how to use the coupon to place your "
     'order.',
 37: 'Please add 3 products to your cart and send me a screenshot so I can check the total and stock. '
     "Then we'll go through the discount coupon and place the order!",
 38: "Please add the products above to your cart and go to checkout, but don't pay yet. Send me a "
     'screenshot so I can confirm the amount.',
 39: "Dear, you can choose a maximum of three bags. Once you've removed one, send me another screenshot "
     "of your cart, and I'll send you the exclusive 50% discount coupon right away.🥰",
 40: 'Okay, the amount is confirmed. Please go to our shop homepage and contact customer service to get '
     "the coupon. Once you receive it, send me a screenshot so I can check the total. Don't pay "
     'yet—please send me the screenshot to confirm the discount again first.',
 41: 'Okay, the amount is correct. Please find customer service in the top-right corner of our shop '
     "homepage and send “Get coupon”. Let me know once you've sent it, and I'll remind them to issue "
     "your coupon. After you receive it, send me a screenshot to confirm the final refund amount. Don't "
     'pay directly—send the screenshot for confirmation first!',
 42: "You can message customer service: “I'd like to use a coupon.”",
 43: "Dear, open the bag link. You'll find my shop in the bottom-left corner—just tap it to enter.",
 44: "Dear customer, I'm not the customer service agent. You'll need to contact shop customer service "
     "and send “I'd like to use a coupon.”",
 45: "No rush. I'll wait with you for customer service to issue the coupon and let you know as soon as "
     "there's an update.🥰",
 46: 'After claiming the coupon, go back to your cart and add the products again. The system will lower '
     'the price automatically.',
 47: 'Dear, have you received the coupon? Please go back to your cart and take another screenshot. I '
     "need to check the amount, so please don't place the order yet.",
 48: "I've sent you the coupon. Please send me another screenshot of your cart.",
 49: 'Okay, the refund amount is confirmed. Please place your order and pay. Once payment is '
     'successful, send me the order number and your account details. Contact me as soon as you receive '
     'the items so I can process your refund. 😊',
 50: 'Dear, please send me this screenshot. I need to check the final amount and order number.',
 51: "Yes, please send me your order number once you've placed the order.🥰",
 52: "Dear friend, thank you so much for your support. Please contact me as soon as you've received the "
     "items and finished the videos. We'll process your refund within 24 hours after you've finished "
     'recording the videos.',
 53: 'Dear creator, the samples we sent have arrived. Please make and post promotional videos for each '
     'item as soon as you can, with the matching product links so your followers can order easily. '
     'Wishing you lots of sales and great commissions!',
 54: 'Please check the samples for any damage when they arrive. After receiving them, make a separate '
     'promotional video for each product and add the product link so your followers can buy it. Wishing '
     'you great sales, lots of commission, and all the best!',
 55: 'Dear customer, have you received all the samples we sent? Please let us know right away if '
     'anything is missing. We need 3-5 videos for each product, so please make some time to film them '
     'as soon as possible. Thanks for your cooperation.',
 56: "I've had the samples for a while now~ I was wondering if there's a shooting schedule coming up? "
     "❤️ If there's any problem, just let me know—I'm happy to help~",
 57: "Dear customer, we sent you samples earlier, but we haven't seen your videos in the system yet. "
     'Did you perhaps forget to film them? Please remember that each sample requires 3 separate videos.',
 58: "We checked and found that you haven't made a video for this product yet. Please complete it as "
     'soon as possible.',
 59: 'Dear, our earlier agreement was to make and post one video for each product, then contact me '
     "right away for your refund once they're all done. I'm not sure if the translation tool caused a "
     'little misunderstanding. I hope we can get the steps clear and work together smoothly.',
 60: "Please make a video to introduce each product and contact me as soon as you're done.",
 61: 'Dear, I think your video turned out really well! 😊 Could you send me the video code? I can help '
     'run ads to promote it.',
 62: "We'll also set aside an advertising budget to boost your video views. It's a win-win for both of "
     'us.',
 63: 'Okay, dear. Please send me your bank payment QR code so I can process your refund.',
 64: 'A QR code works too.',
 65: "Dear customer, we'll process this within 24 hours and let you know as soon as the money arrives. "
     "Please don't worry.",
 66: 'Sorry, dear, I missed your earlier message. Let me help you with the payment.',
 67: "Dear, I'm not sure if you've been busy lately and haven't had time to reply~ I just wanted to "
     'follow up on the collaboration we discussed earlier.',
 68: 'Good evening, dear. Do you have any concerns or questions about this collaboration? Feel free to '
     "tell me—I'm happy to answer and explain so you feel more comfortable.",
 69: 'Dear, have you decided about the collaboration we discussed earlier?',
 70: "Dear, our products are getting quite a few orders. If it's convenient, do you have time to talk "
     'about our earlier collaboration?',
 71: "Dear, I'm still holding the collaboration opportunity we discussed for you. Are you still "
     'interested in joining?',
 72: "Dear, I heard that many areas have been flooded lately. I hope you're safe and everything is okay "
     'where you are. Please take care and stay safe.',
 73: 'Dear~ 🥰 Have a lovely weekend! I have a little perk to share with you, especially for creators '
     'who did well in our previous collaborations~ Are you free today? 👀❤️',
 74: 'Dear, may I add you on LINE?',
 75: "Dear, could you add me on LINE? I'll let you know right away about new activities and "
     'collaborations!',
 76: 'Dear, shall we add each other on LINE to discuss the collaboration? I can also show you the group '
     'chat history to help you feel more confident.',
 77: "Dear～This is my Line account. Feel free to add me first 💕 We'll have activities and collaboration "
     "opportunities from time to time, and share the latest news in our community group. Once you've "
     "added me, you'll be among the first to hear about activities and perks, so you won't miss new "
     'opportunities～',
 78: "Long time no see! We have lots of new products and freebies, and we'd really love to keep working "
     'with you.',
 79: 'Dear, your last collaboration with us went really well! Our new eyewear shop has officially '
     "opened, and we'd love to invite you to work with us again. Are you interested? We hope to work "
     'with you again!',
 80: "Hi! We worked together before at our bag shop. We've now opened a new eyewear shop, with "
     'commission up to 15% in the first month. The glasses are selling really well. Would you like to '
     'know more?',
 81: 'Earn even more commission! Our October–December commission boost campaign has started, with '
     'commission up to 20%! Just reply “Join” to register.',
 82: "Dear, a little reminder～ You're already registered for this month's commission campaign! 🎉\n"
     '1. Please use the products you have to make and post new promotional videos as soon as possible.\n'
     '2. Only orders from new videos qualify for the extra commission reward.\n'
     "3. Don't forget to add our product links when posting new videos so your followers can order "
     'easily.\n'
     'Looking forward to your new videos, and wishing you more orders and commission! 💪',
 83: 'Dear, this item is only available in white right now. Would it be okay if we sent you the white '
     'one?',
 84: "Dear, I'm sorry, there's a small problem with this product's link. We're fixing it now. Once it's "
     "fixed, I'll send you the new link so you can attach it instead.",
 85: 'Dear, have you received the product we sent you earlier? Under our company policy, repeat sample '
     "requests aren't allowed. Please make videos promoting the sample you've received first. Once "
     "you've reached a certain level of sales, you can apply for another sample.",
 86: 'Dear, making videos consistently gives you more chances for exposure. You can post videos of '
     'different products of ours every day and highlight their selling points, such as large capacity, '
     'waterproofing, or neat details. Try different locations too, like a street, park, beach, home, '
     'bedroom, or in front of a mirror. You can introduce the product while showing its features, or '
     'create a short story. I hope these suggestions help!'}
EN_SOURCE = {1: 'ai',
 2: 'ai',
 3: 'ai',
 4: 'ai',
 5: 'ai',
 6: 'ai',
 7: 'ai',
 8: 'original',
 9: 'ai',
 10: 'ai',
 11: 'ai',
 12: 'ai',
 13: 'ai',
 14: 'ai',
 15: 'ai',
 16: 'ai',
 17: 'ai',
 18: 'ai',
 19: 'ai',
 20: 'ai',
 21: 'ai',
 22: 'ai',
 23: 'ai',
 24: 'ai',
 25: 'ai',
 26: 'ai',
 27: 'ai',
 28: 'ai',
 29: 'ai',
 30: 'ai',
 31: 'ai',
 32: 'ai',
 33: 'ai',
 34: 'ai',
 35: 'ai',
 36: 'ai',
 37: 'ai',
 38: 'ai',
 39: 'ai',
 40: 'ai',
 41: 'ai',
 42: 'ai',
 43: 'ai',
 44: 'ai',
 45: 'ai',
 46: 'ai',
 47: 'ai',
 48: 'ai',
 49: 'ai',
 50: 'ai',
 51: 'ai',
 52: 'ai',
 53: 'ai',
 54: 'ai',
 55: 'ai',
 56: 'ai',
 57: 'ai',
 58: 'ai',
 59: 'ai',
 60: 'ai',
 61: 'ai',
 62: 'ai',
 63: 'ai',
 64: 'ai',
 65: 'ai',
 66: 'ai',
 67: 'ai',
 68: 'ai',
 69: 'ai',
 70: 'ai',
 71: 'ai',
 72: 'ai',
 73: 'ai',
 74: 'ai',
 75: 'ai',
 76: 'ai',
 77: 'ai',
 78: 'ai',
 79: 'ai',
 80: 'ai',
 81: 'ai',
 82: 'ai',
 83: 'ai',
 84: 'ai',
 85: 'ai',
 86: 'ai'}

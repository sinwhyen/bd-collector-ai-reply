CUT = '已删去评价/好评奖励相关内容，其余为原话'
L = [
('1 开场邀约','首次触达（最常用）','Magandang araw po, mayroon kaming magagandang disenyo ng bag. Maaari po ba kaming makipagtulungan sa inyong kompanya?','你好，我们有很多好看的包款，可以和你合作吗？',''),
('1 开场邀约','首次触达（正式）','Mahal na kasosyo, ang aming kumpanya ay may ilang mga produkto na nais naming makipagtulungan sa iyo. Mangyaring tumugon kung interesado ka.','亲爱的合作伙伴，我们公司有一些产品想和你合作，感兴趣请回复。',''),
('1 开场邀约','首次触达（说内容风格合适 + 免费样品）','Kumusta! Ang aming mga produkto ay akma sa estilo ng iyong nilalaman. Maaari kaming magpadala ng libreng mga sample para makagawa ka ng magagandang video.','你好！我们的产品很适合你的内容风格，可以给你寄免费样品，让你拍出好视频。',''),
('1 开场邀约','首次触达（强调没有销量要求）','Dear, mayroon po kaming collaboration na walang sales requirement. Interesado po ba kayong malaman ang higit pang detalye?','亲爱的，我们有一个没有销量要求的合作，想了解更多吗？',''),
('1 开场邀约','新的合作机会','Dear～May bago na namang collaboration opportunity! Gusto ka naming imbitahan na makilahok sa pagkakataong ito～❤','亲爱的～又有新的合作机会了！想邀请你参加～❤',''),
('1 开场邀约','商品视频少，邀请拍视频（10 月佣金翻倍）','Mahal 🥰 Wala pa pong promotional video para sa produktong ito, kaya gusto ka naming imbitahang gumawa ng video para rito! ❤ Kung interesado ka, matutulungan kitang mag-register sa aming [October Double Commission Campaign para sa mga order mula sa bagong videos]! Espesyal naming suporta ito bilang pasasalamat sa iyo. Sabihan mo lang ako kung interesado ka, at tutulungan kitang mag-register agad!','亲爱的🥰 这款商品还没有推广视频，想邀请你来拍！❤ 感兴趣的话，我可以帮你报名【10 月新视频订单佣金翻倍活动】！这是我们对你的特别支持和感谢。感兴趣就告诉我，我马上帮你报名！','月份按当月活动修改'),
# 2
('2 回应样品申请','达人在后台申请了样品（菲律宾语）','Nakita kong humiling ka ng isa sa aming mga libreng sample—maaari ba nating pag-usapan ang mga detalye ng posibleng pakikipagtulungan?','我看到你申请了我们的免费样品，可以聊聊合作细节吗？',''),
('2 回应样品申请','达人在后台申请了样品（英文）','I see that you’ve requested one of our free samples—shall we discuss the details of a potential collaboration?','我看到你申请了我们的免费样品，聊聊合作细节好吗？',''),
('2 回应样品申请','说明每件样品拍 3 条不同风格视频','Mahal na kostumer, maaari po akong magbigay sa inyo ng mga libreng sample, ngunit ang bawat libreng sample ay mangangailangan ng tatlong video clip na may iba\'t ibang estilo. Maaari po ba ninyo itong ibigay? Kung interesado kayo, mangyaring mag-reply sa aking mensahe, dahil ang patakaran ng aming kumpanya ay maaari lamang naming isaayos ang pagpapadala sa bodega pagkatapos ng komunikasyon.','我可以给你免费样品，但每件样品需要 3 条不同风格的视频，可以吗？感兴趣请回复，公司规定沟通后才能安排仓库发货。',''),
('2 回应样品申请','免费样品条件：每月 3 条视频，组长审核','Our requirement for free samples is to update three videos per month. Once you sell more than five samples per month, you can update as needed. If you can meet these requirements, our team leader will review and issue the samples. If you can do this, please reply to me and I will send the list to the team leader for review.','免费样品的要求是每月更新 3 条视频；每月卖出 5 单以上后可按需更新。能做到的话，组长审核后发样品。可以的话回复我，我把名单报给组长。',''),
('2 回应样品申请','免费样品发完了','Dear, I\'m sorry, all the free samples have been sent out. In the past few days, more than 2,000 people have applied for samples, and we have sent out more than 1,000 samples. The samples are all sold out. You can try selling them in the window first. I will contact you next time when there is a sample plan. I apologize again.','抱歉，免费样品已经发完了。这几天有 2,000 多人申请，我们寄出了 1,000 多份，样品都没了。你可以先把商品加到橱窗试卖，下次有样品计划我再联系你。再次抱歉。','数字要和实际一致'),
# 3
('3 介绍买样返款','介绍规则（菲律宾语）','Narito ang detalyadong paliwanag ng aming Bumili Muna bago i‑Refund na patakaran: 1、Bumili ng sample gamit ang aming shop link sa 50% discount. 2、Gumawa ng orihinal na maikling video para sa bawat produkto. Dapat may shop tag at product link ang video. (Kailangan ng 3 video bawat produkto) 3、Kapag tapos na ang lahat ng hakbang, ipadala sa amin ang video ad code para sa beripikasyon. 4、Kapag na‑verify na, ipoproseso namin ang buong refund sa loob ng 24 oras. Ang refund ay mapupunta sa iyong GCash account. Espesyal na paalala: Wala kaming anumang hiling tungkol sa benta.','「先买后返」规则：1. 用我们店铺链接以 5 折买样品；2. 每件商品拍原创短视频，带店铺标签和商品链接（每件 3 条）；3. 全部完成后把视频投流码发给我们核对；4. 核对后 24 小时内全额退款到你的 GCash。特别说明：我们没有任何销量要求。',CUT+'（删去原第 3 条和评价截图）'),
('3 介绍买样返款','介绍模式：半价券，余款之后返','Bilang bahagi ng iskema ng pagbabalik ng pera, bibigyan ka ng diskwentong kupon na magpapahintulot sa iyo na bilhin ito sa kalahating presyo, at ang natitirang halaga ay ibabalik sa iyo mamaya. Nais mo bang isaalang-alang ito?','返款方案里，我们给你折扣券，你可以半价买，剩下的钱之后退给你。你愿意考虑吗？',''),
('3 介绍买样返款','询问是否接受（最常用）','Dear, willing ka po ba na makipagtulungan sa amin gamit ang ganitong paraan?','亲爱的，你愿意用这种方式和我们合作吗？',''),
('3 介绍买样返款','询问是否接受（亲切版）','Mahal, gusto mo bang subukan ang ganitong paraan ng pakikipagtulungan? 🥰','亲爱的，想试试这种合作方式吗？🥰',''),
('3 介绍买样返款','券已经准备好了（英文）','Dear 🥰 I just wanted to check if you’re still interested in continuing with the “purchase first, refund later” collaboration we discussed before. ❤️ Your discount coupon is already prepared po. If you’re ready to continue, I can guide you through the next step right away. 😊','亲爱的🥰 想问下你还想继续之前聊的「先买后返」合作吗？❤️ 你的折扣券已经准备好了。准备好的话，我马上带你做下一步。😊',''),
# 4
('4 打消顾虑','怕被骗：展示已退款达人','Dear, sila po ang ilan sa mga creator na dati na naming nabigyan ng refund. Maaari po kayong maging kampante sa pagbili dahil wala po kaming layuning manloko o mandaya. Sana po ay magtiwala kayo sa akin.','这些是我们之前已经退过款的部分达人。你可以放心购买，我们没有任何欺骗的意图，希望你相信我。','配已退款截图（达人信息先打码）'),
('4 打消顾虑','怕被骗：展示已退款达人（正式）','Mahal na kostumer, lahat sila ay mga kostumer na nakatanggap na ng mga refund mula sa amin dati. Maaari kayong bumili nang may kumpiyansa; walang magiging panlilinlang. Magtiwala po kayo sa akin.','他们都是之前收到过我们退款的人，你可以放心购买，不会有任何欺骗，请相信我。',''),
('4 打消顾虑','达人问有没有直接免费样品','Mahal, halos katulad lang ito ng libreng sample. Ipoproseso namin ang full refund sa iyo matapos mong matanggap ang produkto at mag-post ng video. Sa huli, wala ka talagang babayaran. Kung magkakaroon ng benta, makakakuha ka pa ng komisyon. Magandang pagkakataon ito, sana ay pag-isipan mo ulit 🙏','亲爱的，这其实和免费样品差不多。你收到货、发了视频后我们全额退款，最后你一分钱都不用花。有销量还能拿佣金。机会很好，希望你再考虑一下🙏',CUT),
('4 打消顾虑','只要 1 件可以吗','Maaaring hindi makamit ng isang produkto ang ninanais na epekto, kaya magpapadala kami ng 2-3 produkto upang mabigyan kayo ng mas maraming pagkakataon na maipakita ang inyong mga produkto. Wala kaming mga target na benta; kailangan niyo lang gawin ang inyong makakaya.','一件商品可能达不到效果，所以我们会寄 2-3 件，让你有更多展示机会。我们没有销量目标，尽力就好。',''),
('4 打消顾虑','一定要买 3 件吗','Opo, dear. Pumili po kayo ng tatlong products at idagdag po ang mga ito sa cart.','是的，亲爱的，请选 3 件商品加入购物车。',''),
('4 打消顾虑','钱不够','O maaari rin tayong pumili ulit ng 3 products na mas pasok sa budget.','或者我们重新选 3 件更符合预算的商品。',''),
('4 打消顾虑','问能不能货到付款','Dear, kung may option po na Cash on Delivery (COD) sa checkout page ninyo, maaari po ninyo itong piliin. Pero kailangan po muna naming hintayin na matanggap ninyo ang products at makagawa ng tig-isang video para sa bawat product bago namin i-refund ang inyong payment. Okay lang po ba sa inyo ang ganitong arrangement?','如果你的结算页有货到付款（COD）选项，可以选。但我们要等你收到货、每件商品拍一条视频后再退款，这样可以吗？',CUT),
('4 打消顾虑','问支持哪些电子钱包','Dear, GCash at Maya lang po ang available naming e-wallets','亲爱的，我们只支持 GCash 和 Maya 两种电子钱包。',''),
('4 打消顾虑','选的组合运费太高','Dear, masyado pong mataas ang shipping fee ng napili ninyong option. Kailangan muna nating ayusin ang shipping cost. Maaari po kayong pumili mula sa mga produktong ipinadala ko sa inyo, at pipiliin natin ang combination na may pinakamababang shipping fee para sa ating collaboration.','你选的组合运费太高了，我们先调整运费。你可以从我发的商品里选，我们挑运费最低的组合来合作。',''),
('4 打消顾虑','达人说愿意自己付运费','Dear, ibig po ba ninyong sabihin na willing po kayong sagutin ang shipping fee?','亲爱的，你的意思是你愿意自己承担运费吗？',''),
('4 打消顾虑','问有没有顾虑（最常用）','Dear, kung may mga tanong o concern po kayo tungkol sa dati nating collaboration, maaari po ninyo itong sabihin sa akin. Handa po akong ipaliwanag at tulungan kayo.','亲爱的，对之前的合作有任何问题或顾虑都可以告诉我，我很乐意解释和帮忙。',''),
('4 打消顾虑','有顾虑一起商量','Mahal, kung may anumang alalahanin ka, pakisabi agad sa akin; pag-uusapan natin ito nang magkasama.','亲爱的，有任何顾虑马上告诉我，我们一起商量。',''),
('4 打消顾虑','问是不是只能参加一次','Dear~ Kung magkaroon ka ng orders sa mga susunod na panahon, maaari nating ipagpatuloy ang collaboration natin.','亲爱的～之后你有出单的话，我们可以继续合作。',''),
# 5
('5 领券下单','选 3 款运费最低的加购物车（最常用）','Dear, pumili muna ng tatlong produkto mula sa mga ito na may pinakamababang shipping fee at idagdag sa iyong cart. Pagkatapos, magpadala ng screenshot para makumpirma natin ang kabuuang halaga. Huwag muna direktang mag-order.','亲爱的，先从这些商品里选 3 件运费最低的加入购物车，然后截图发我确认总价，先不要直接下单。',''),
('5 领券下单','选 3 款加购物车（英文）','Dear ~ Please first select three products to add to your cart; the shipping cost will be based on the three products with the lowest combined shipping fee. Then, select all three products and add them to your cart. Please note: Do not proceed to checkout immediately. First, send me a screenshot of your cart page so I can confirm the shipping cost and product availability for you.','请先选 3 件商品加入购物车，运费按合计最低的 3 件来算。注意先不要结算，先把购物车截图发我，我帮你确认运费和库存。',''),
('5 领券下单','加购物车到付款页，先别付','Pakidagdag ang tatlong produktong ito sa iyong shopping cart. Magpatuloy sa pahina ng pagbabayad, ngunit huwag agad magbayad. Padalhan ako ng screenshot para kumpirmahin ang halaga.','请把这 3 件加入购物车，进入付款页面，但先别付款，截图发我确认金额。',''),
('5 领券下单','要截图（附示例图）','Dear, paki-send po sa akin ang screenshot na katulad nito.','亲爱的，请按这个样子截图发给我。','配一张示例截图'),
('5 领券下单','达人同意后','Sige, maraming salamat sa pagtitiwala mo. Susunod, gagabayan kita kung paano gamitin ang voucher para makapag-order.','好的，非常感谢你的信任。接下来我教你怎么用券下单。',''),
('5 领券下单','金额核对无误，找客服领券（最常用）','Sige, tama po ang halaga. Pakipindot ang alinman sa tatlong product link, pagkatapos ay i-click ang customer service icon sa ibabang kaliwang bahagi. Magpadala ng mensahe na “Kumuha ng voucher”. Pagkatapos maipadala ang mensahe, pakisabi sa akin para maabisuhan ko ang customer service na bigyan ka ng voucher. Matapos mong matanggap ang voucher, paki-send sa akin ang screenshot para makumpirma natin ang final refund amount. Huwag munang magbayad — mangyaring magpadala muna ng screenshot para makumpirma ang halaga.','好的，金额没问题。点开任意一个商品链接，点左下角的客服图标，发送「领取优惠券」。发完告诉我，我通知客服给你发券。收到券后截图发我确认最终退款金额。先别付款，先截图确认金额。',''),
('5 领券下单','金额核对无误，找客服领券（英文）','Please go to the top-right corner of our store\'s homepage to find the customer service contact information and request a coupon. (Once you have sent your message, please let me know so I can prompt the customer service team to issue the coupon to you.) After you have received the coupon, please send me a screenshot so we can confirm the final refund amount. Do not make any payments yet—please be sure to send me a screenshot first to confirm the amount!','请到店铺首页右上角找客服，申请优惠券（发完告诉我，我提醒客服给你发）。收到券后截图发我确认最终退款金额。先别付款，一定先截图确认金额！',''),
('5 领券下单','BD 去催客服发券','Sige po, sandali lang; kokontakin ko ang customer service para ipadala sa inyo ang voucher.','好的，稍等，我联系客服给你发券。',''),
('5 领券下单','陪达人等券','Don\'t worry—I\'ll wait with you until customer service issues the coupon. I\'ll let you know as soon as there are any updates. 🥰','别担心，我陪你一起等客服发券，有进展马上告诉你🥰',''),
('5 领券下单','领券后再截图','Dear, natanggap na po ba ninyo ang discount coupon? Pakibalik po sa inyong shopping cart at magpadala ulit ng screenshot. Kailangan ko pong i-check at kumpirmahin ang final na halaga. Huwag po muna kayong mag-place ng order.','收到折扣券了吗？请回到购物车再截一次图，我要核对最终金额。先别下单。',''),
('5 领券下单','确认可以下单，收集订单号和收款账户','Sige po, nakumpirma na ang halaga ng refund. Maaari na po kayong mag-order at magbayad. Pagkatapos maging successful ang payment, pakipadala po sa akin ang inyong order number. Pagkatapos, pakibigay din po ang inyong account details. Kapag natanggap na ninyo ang produkto, mangyaring makipag-ugnayan agad sa akin para maasikaso ko ang inyong refund.','好的，退款金额确认了，可以下单付款了。付款成功后把订单号发我，再告诉我你的收款账户。收到货后马上联系我，我给你处理退款。',''),
('5 领券下单','确认可以下单（写明 GCash）','Sige, kumpirmado na ang halaga ng refund, maaari ka nang mag‑order. Pagkatapos ng matagumpay na pagbabayad, ipadala sa akin ang order number at ang iyong GCash account. Pakipag‑ugnayan kaagad sa amin kapag natanggap mo na ang mga produkto','好的，退款金额确认了，可以下单了。付款成功后把订单号和 GCash 账户发我。收到货后马上联系我们。',''),
('5 领券下单','下单后要订单截图','Dear, pagkatapos po ninyong mag-order, paki-send po sa akin ang screenshot ng order.','下单后请把订单截图发给我。',''),
('5 领券下单','核对最终金额和订单号','Mahal, pakipadala sa akin ang screenshot na ito. Kailangan kong i‑verify ang huling halaga at order number.','亲爱的，请把这个页面截图发我，我要核对最终金额和订单号。',''),
('5 领券下单','提醒核对收款账户','Dear customer, please be sure to verify that the payment account information is correct. Our store will not be held responsible if a refund cannot be processed due to an incorrect account number.','请务必核对收款账户信息是否正确。账号填错导致无法退款的，店铺不承担责任。',''),
('5 领券下单','提醒留 GCash','Mahal, pakitandaan na ibigay ang iyong GCash account para sa susunod na refund.','亲爱的，记得把你的 GCash 账户发给我，方便之后退款。',''),
# 6
('6 收货与视频','发货通知：3 件同一个包裹','I have placed 3 approved products in the same package. Please inspect them upon receipt. There are a total of 3 samples. Because they were packed in the same package','3 件审核通过的商品放在同一个包裹里了，收到请检查，一共 3 件样品。因为是同一个包裹……','原话本身就没写完，建议补上后半句'),
('6 收货与视频','发货通知 + 拍完发投流码','Dear, I sent you these 3 products and they have been packed and will be sent out tomorrow. Please check them after they arrive. Dear, you can add the samples you requested to the display area first, and I will send them to you as soon as possible. I hope you can record a high-quality video as soon as possible after receiving the goods. Looking forward to your work. After the video is recorded, please send me your new video and provide the video code so that I can buy traffic for you.','这 3 件已经打包，明天发出，到了请检查。你可以先把申请的样品加到橱窗，我会尽快寄给你。希望收到后尽快拍出高质量视频，期待你的作品。拍好后把新视频和投流码发我，我帮你买流量。',''),
('6 收货与视频','确认样品收齐，每件 3-5 条','Mahal na kostumer, natanggap na ba ninyo ang lahat ng mga sample na ipinadala namin? Kung mayroon mang nawawala, mangyaring ipaalam agad sa amin. Kailangan naming mag-record ng 3-5 video para sa bawat produkto nang paisa-isa, kaya\'t mangyaring maglaan ng oras upang kunan ang mga kaugnay na video footage para sa mga produktong ito sa lalong madaling panahon. Salamat sa inyong kooperasyon.','我们寄的样品都收齐了吗？少了请马上告诉我们。每件商品需要分别拍 3-5 条视频，请尽快抽时间拍，谢谢配合。',''),
('6 收货与视频','发货很久了，催拍视频','Dear, the product was shipped quite some time ago, so I hope you can arrange the video shoot as soon as possible. Don’t forget to include the corresponding product link when you post it. Thank you for your cooperation!','商品已经发出挺久了，希望你尽快安排拍摄，发布时别忘了挂对应的商品链接，谢谢配合！',''),
('6 收货与视频','视频好会帮投广告','Kung maganda ang kalidad ng iyong mga video, tutulungan ka rin naming magpatakbo ng ads para madagdagan ang views at exposure ng mga ito! 🥰','如果你的视频质量好，我们还会帮你投广告，增加播放和曝光！🥰',''),
('6 收货与视频','每月拍视频，发投流码','Dear~ Kailangan mo lang gumawa ng videos para sa aming mga bags bawat buwan. Pagkatapos mong gumawa ng video, maaari mong i-send sa akin ang video code para matulungan naming i-promote ang iyong video at makakuha ito ng mas maraming traffic.','亲爱的～你只需要每个月给我们的包拍视频。拍好后把投流码发我，我们帮你推视频，拿更多流量。',''),
('6 收货与视频','达人说待会发：提醒发完截图','OK Dear~ Pagkatapos mong mag-post, huwag kalimutang i-send sa akin ang screenshot para mas madali kong ma-process ang refund mo.','好的～发完别忘了截图给我，方便我给你处理退款。',''),
('6 收货与视频','退款条件：每件一条视频','Siyempre, mahal, ang kailangan mo na lang gawin ngayon ay mag-film ng hiwalay na video para sa bawat produkto, at pagkatapos ay maaari mo na kaming kontakin para sa refund – isang video bawat handbag.','当然，亲爱的，你现在只需要给每件商品分别拍一条视频，然后就可以联系我们退款——每个包一条。',''),
('6 收货与视频','问使用感受','Mahal, naisip ko kung kamusta ka na sa paggamit nito – maaari mo bang ibahagi ang iyong mga saloobin?','亲爱的，想问下你用起来怎么样？可以分享一下感受吗？',''),
# 7
('7 返款','收到视频，已提交财务，24 小时到账','Dear, maraming salamat po sa paggawa ng video. Nairehistro ko na po ang iyong payment information at naisumite na sa finance team. Aasikasuhin ko na agad ang iyong refund. Pagkatapos makumpleto ang transfer, ipapadala ko sa iyo ang screenshot ng transaction para sa kumpirmasyon. Mangyaring maghintay lamang po, karaniwang pumapasok ang refund sa loob ng 24 oras. Bukod dito, pagkatapos mong matanggap ang refund, hinihiling po namin na makumpleto mo rin ang natitirang content. Kailangan po ng 3 video para sa bawat produkto.','非常感谢你拍了视频。我已登记你的收款信息并提交给财务，马上给你处理退款。转账完成后我会把转账截图发你确认。请稍等，一般 24 小时内到账。另外收到退款后，请把剩下的内容也完成，每件商品需要 3 条视频。',CUT),
('7 返款','退款完成通知（英文）','Dear partner, the payment for your sample purchase has been refunded. Please check your account.','亲爱的合作伙伴，你购买样品的款项已经退回，请查收。',CUT+'（删去最后一句）'),
('7 返款','退款完成通知（菲律宾语）','Mahal na partner, na-refund na ang inyong sample purchase payment. Mangyaring suriin ang inyong account.','亲爱的合作伙伴，你购买样品的款项已经退回，请查收。',CUT+'（删去最后一句）'),
# 8
('8 跟进未回复','没看到上条消息？','Dear, magandang hapon po. Hindi ko po alam kung nakita ninyo ang message na ipinadala ko sa inyo noong nakaraan?','下午好，不知道你有没有看到我上次发的消息？',''),
('8 跟进未回复','还在等回复','Dear, naghihintay pa rin po ako ng reply ninyo. Gusto ko lang pong malaman kung interesado pa rin po kayong malaman ang tungkol sa collaboration na napag-usapan natin dati.','我还在等你的回复，想知道你还有兴趣了解我们之前聊的合作吗？',''),
('8 跟进未回复','问决定得怎么样','Kamusta, pasensya na sa istorbo, pero gusto kong malaman kung ano na ang naging desisyon mo. Pakisabi sa akin kung may naiisip ka.','你好，打扰一下，想知道你决定得怎么样了？有想法告诉我。',''),
('8 跟进未回复','又来问候','Dear, ako na naman po ito. Gusto ko lang sanang kumustahin kayo. Kung may oras po kayo, maaari nating ipagpatuloy ang pag-uusap tungkol sa dati nating collaboration.','又是我～想问候一下你。有空的话，我们继续聊之前的合作。',''),
('8 跟进未回复','很久没消息','Dear, matagal na po kaming walang natatanggap na message mula sa inyo～ Kumusta na po kayo lately? Gusto ko lang po sanang malaman kung may chance pa po kaya tayong maipagpatuloy ang collaboration na napag-usapan natin dati?','好久没收到你的消息了～最近怎么样？想知道我们之前聊的合作还有机会继续吗？',''),
('8 跟进未回复','问在犹豫什么','Mahal, iniisip mo pa rin ba iyan? May pumipigil ba sa\'yo?','亲爱的，你还在考虑吗？有什么让你犹豫的吗？',''),
('8 跟进未回复','还有合作名额','Dear, may available pa po kaming collaboration slots ngayon. Naalala ko po na dati na tayong nag-usap tungkol dito, kaya gusto po muna kitang tanungin kung interesado ka pa.','我们现在还有合作名额。记得之前和你聊过，所以想先问你还有没有兴趣。',''),
('8 跟进未回复','把之前的合作完成','Dear, ituloy na po natin at tapusin ang previous collaboration natin.','亲爱的，我们把之前的合作继续做完吧。',''),
# 9
('9 加 Viber','请求加 Viber（活动群）','Mahal , maaari ba kitang idagdag sa Viber? Malapit nang magtatag ang aming kumpanya ng isang group chat para sa mga kaganapan, kung saan namin ibabahagi ang mga balita at pinakabagong update upang matanggap mo agad ang mga abiso ng kaganapan sa sandaling maging available na.','亲爱的，可以加你 Viber 吗？我们公司很快会建一个活动群，分享最新消息，有活动你能第一时间收到通知。',''),
# 10
('10 老达人与活动','Q4 佣金最高 20%','Kamusta! Nag-aalok kami ng komisyon na hanggang 20 porsyento sa aming mga promosyon mula Oktubre hanggang Disyembre, at iniimbitahan ka naming makilahok.','你好！10 月到 12 月我们的活动佣金最高 20%，邀请你参加。',''),
('10 老达人与活动','Q4 最高 4 倍佣金','Dear, magandang umaga! Mayroon kaming promo mula Oktubre hanggang Disyembre na maaaring makakuha ng hanggang **4x na commission**. Sana ay muli mong pag-isipan ang pakikipagtulungan sa amin.','早上好！10 到 12 月有活动，佣金最高 4 倍，希望你再考虑和我们合作。','原话里的 ** 是格式符号，发送前删掉'),
('10 老达人与活动','帮老达人报名活动','Dear~ May magandang balita akong gustong i-share sa iyo! Mayroon kaming magandang commission campaign mula October hanggang December. Gusto mo bang tulungan kitang mag-register para dito?','亲爱的～有个好消息分享给你！10 到 12 月我们有很好的佣金活动，要我帮你报名吗？',''),
]

# 晶晶+欧阳补充；仅追加，不改已有编号。
L.extend([('2 回应样品申请', '确认剩余颜色与替代发货', 'Dear, puti na lang po ang available na kulay ng produktong ito sa ngayon. Puwede po bang puti ang ipadala namin sa inyo?', '这个目前只有白色的有货， 可以给你发白色的货物吗？？？', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第52行；单条作者未能区分；仅在已核实确实只有白色库存时使用'), ('6 收货与视频', '商品链接故障后的恢复说明', 'Dear, pasensya na po, may kaunting problema sa link ng produktong ito at inaayos na namin. Kapag naayos na po, ipapadala ko ulit ang link para mailagay ninyo sa inyong video.', '亲爱的，实在抱歉，我们这款产品的链接出来一点小问题，我们正在抢修中，等修复好了之后 我在重新给你发链接你挂上去就好了', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第57行；单条作者未能区分；仅在确实发生链接故障时使用'), ('2 回应样品申请', '重复申请免费样品的边界', 'Dear, natanggap na po ba ninyo ang produktong ipinadala namin dati? Ayon po sa patakaran ng kumpanya, hindi maaaring paulit-ulit na humiling ng sample. Paki-promote muna sa video ang bagong sample na natanggap ninyo. Kapag mayroon nang sapat na benta, maaari po kayong mag-apply muli.', '亲，请问您之前收到我寄给您的这款产品了吗？？我们公司规定，样品不能重复申请，您需要把新收到的样品的视频进行推广，等到有一定销量后，才可以再次申请。', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第79行；单条作者未能区分；仅用于再次申请免费样品，不能改变已约定买样返款条件；销量门槛须按现行政策核实'), ('6 收货与视频', '具体拍摄场景和卖点指导', 'Dear, mas marami pong pagkakataong makita ang mga produkto kapag tuloy-tuloy ang paggawa ng video. Maaari kayong mag-post araw-araw ng iba-ibang produkto namin at ipakita ang selling points, gaya ng malaking kapasidad, pagiging waterproof, o maayos na detalye. Maaari rin pong mag-shoot sa iba-ibang lugar: kalye, parke, beach, bahay, kuwarto, o harap ng salamin. Puwede pong magpakilala habang ipinapakita ang features, o gumawa ng maikling kuwento. Sana po ay makatulong ito sa inyo.', '亲爱的，只有持续制作视频才能获得更多曝光机会。您可以每天发布我们不同的产品视频，突出产品的卖点，比如有的产品容量大，有的产品防水，有的产品比较精致，然后还可以多场景拍摄，比如喧嚣的街头，公园，海边，家里，卧室，镜子跟前等，您可以以介绍的形式进行拍摄，一边展示产品特点，一边介绍，或者还可以剧情拍摄，以上，希望能给帮助到您', '新增·来自晶晶+欧阳·AI 翻译，需本地 BD 校对后再用；主文件「合作优秀的达人」第29行；单条作者未能区分')])

# English keyed by existing stable entry ID; never reorder L.
EN = {1: 'Hello! We have some beautiful bag designs. Could we work with your company?',
 2: "Dear partner, our company has some products we'd love to collaborate with you on. Please reply if "
    "you're interested.",
 3: 'Hi! Our products are a good fit for your content style. We can send you free samples so you can '
    'make great videos.',
 4: 'Dear, we have a collaboration with no sales requirement. Would you like to know more?',
 5: "Dear～We have another new collaboration opportunity! We'd love to invite you to join～❤",
 6: "Dear 🥰 This product doesn't have a promotional video yet, so we'd love to invite you to make one! "
    "❤ If you're interested, I can help register you for our [October Double Commission Campaign for "
    "orders from new videos]! It's our special way of supporting and thanking you. Just let me know, "
    "and I'll register you right away!",
 7: 'I saw that you requested one of our free samples. Could we talk about the details of a possible '
    'collaboration?',
 8: 'I see that you’ve requested one of our free samples—shall we discuss the details of a potential '
    'collaboration?',
 9: 'Dear customer, I can provide free samples, but each sample requires three videos in different '
    "styles. Would you be able to do that? Please reply if you're interested. Our company policy is "
    "that we can only arrange warehouse shipping after we've discussed the collaboration.",
 10: 'Our requirement for free samples is to update three videos per month. Once you sell more than '
     'five samples per month, you can update as needed. If you can meet these requirements, our team '
     'leader will review and issue the samples. If you can do this, please reply to me and I will send '
     'the list to the team leader for review.',
 11: "Dear, I'm sorry, all the free samples have been sent out. In the past few days, more than 2,000 "
     'people have applied for samples, and we have sent out more than 1,000 samples. The samples are '
     'all sold out. You can try selling them in the window first. I will contact you next time when '
     'there is a sample plan. I apologize again.',
 12: "Here's how our “Buy First, Get a Refund Later” policy works: 1. Buy a sample through our shop "
     'link at a 50% discount. 2. Make original short videos for each product, with our shop tag and the '
     'product link. (3 videos per product are required.) 3. Once all the steps are complete, send us '
     "the video ad codes for verification. 4. Once verified, we'll process a full refund to your GCash "
     'account within 24 hours. Special note: there is no sales requirement.',
 13: "With our refund plan, we'll give you a discount coupon so you can buy it at half price, and the "
     'remaining amount will be refunded later. Would you consider it?',
 14: 'Dear, would you be willing to work with us this way?',
 15: 'Dear, would you like to try this way of collaborating? 🥰',
 16: 'Dear 🥰 I just wanted to check if you’re still interested in continuing with the “purchase first, '
     'refund later” collaboration we discussed before. ❤️ Your discount coupon is already prepared po. '
     'If you’re ready to continue, I can guide you through the next step right away. 😊',
 17: "Dear, these are some of the creators we've already refunded. You can feel comfortable buying—we "
     "have no intention of tricking or deceiving you. I hope you'll trust me.",
 18: 'Dear customer, these are all customers who have received refunds from us before. You can buy with '
     "confidence—there won't be any deception. Please trust me.",
 19: "Dear, it's almost the same as a free sample. We'll give you a full refund after you receive the "
     "product and post a video, so in the end you won't spend anything. If you make sales, you'll earn "
     "commission too. It's a great opportunity, so I hope you'll reconsider 🙏",
 20: "One product might not achieve the result we're hoping for, so we'll send 2-3 products to give you "
     "more chances to showcase them. We don't have sales targets—just do your best.",
 21: 'Yes, dear. Please choose three products and add them to your cart.',
 22: 'Or we can choose 3 other products that fit your budget better.',
 23: "Dear, if Cash on Delivery (COD) is available on your checkout page, you can choose it. But we'll "
     "need to wait until you've received the products and made one video for each before refunding your "
     'payment. Would that arrangement work for you?',
 24: 'Dear, GCash and Maya are the only e-wallets we support.',
 25: 'Dear, the shipping fee for your selection is too high, so we need to adjust it first. You can '
     "choose from the products I sent, and we'll pick the combination with the lowest shipping fee for "
     'our collaboration.',
 26: "Dear, do you mean you'd be willing to cover the shipping fee yourself?",
 27: "Dear, if you have any questions or concerns about our earlier collaboration, please tell me. I'm "
     'happy to explain and help.',
 28: 'Dear, please tell me right away if you have any concerns. We can talk them through together.',
 29: 'Dear~ If you get orders later on, we can continue our collaboration.',
 30: 'Dear, please choose three products from these with the lowest shipping fee and add them to your '
     "cart. Then send me a screenshot to confirm the total. Please don't place the order yet.",
 31: 'Dear ~ Please first select three products to add to your cart; the shipping cost will be based on '
     'the three products with the lowest combined shipping fee. Then, select all three products and add '
     'them to your cart. Please note: Do not proceed to checkout immediately. First, send me a '
     'screenshot of your cart page so I can confirm the shipping cost and product availability for you.',
 32: "Please add these three products to your cart and go to the payment page, but don't pay yet. Send "
     'me a screenshot so I can confirm the amount.',
 33: 'Dear, please send me a screenshot like this.',
 34: "Okay, thank you so much for your trust. Next, I'll show you how to use the voucher to place your "
     'order.',
 35: 'Okay, the amount is correct. Open any of the three product links, then tap the customer service '
     "icon in the bottom-left corner. Send “Get voucher”. Let me know once you've sent it so I can ask "
     'customer service to issue your voucher. After you receive it, send me a screenshot to confirm the '
     "final refund amount. Don't pay yet—please send a screenshot to confirm the amount first.",
 36: "Please go to the top-right corner of our store's homepage to find the customer service contact "
     'information and request a coupon. (Once you have sent your message, please let me know so I can '
     'prompt the customer service team to issue the coupon to you.) After you have received the coupon, '
     'please send me a screenshot so we can confirm the final refund amount. Do not make any payments '
     'yet—please be sure to send me a screenshot first to confirm the amount!',
 37: "Okay, just a moment. I'll contact customer service to send you the voucher.",
 38: "Don't worry—I'll wait with you until customer service issues the coupon. I'll let you know as "
     'soon as there are any updates. 🥰',
 39: 'Dear, have you received the discount coupon? Please go back to your cart and send another '
     "screenshot. I need to check and confirm the final amount. Please don't place the order yet.",
 40: 'Okay, the refund amount is confirmed. You can place your order and pay now. Once payment goes '
     'through, send me your order number and account details. Please contact me right away when the '
     'products arrive so I can arrange your refund.',
 41: 'Okay, the refund amount is confirmed. You can place your order. After payment is successful, send '
     'me the order number and your GCash account. Contact us as soon as you receive the products.',
 42: 'Please send me a screenshot of your order after placing it.',
 43: 'Dear, please send me this screenshot. I need to check the final amount and order number.',
 44: 'Dear customer, please be sure to verify that the payment account information is correct. Our '
     'store will not be held responsible if a refund cannot be processed due to an incorrect account '
     'number.',
 45: 'Dear, please remember to send me your GCash account so we can refund you later.',
 46: 'I have placed 3 approved products in the same package. Please inspect them upon receipt. There '
     'are a total of 3 samples. Because they were packed in the same package',
 47: 'Dear, I sent you these 3 products and they have been packed and will be sent out tomorrow. Please '
     'check them after they arrive. Dear, you can add the samples you requested to the display area '
     'first, and I will send them to you as soon as possible. I hope you can record a high-quality '
     'video as soon as possible after receiving the goods. Looking forward to your work. After the '
     'video is recorded, please send me your new video and provide the video code so that I can buy '
     'traffic for you.',
 48: 'Dear customer, have you received all the samples we sent? Please tell us right away if anything '
     'is missing. Each product needs 3-5 separate videos, so please make time to film them as soon as '
     'possible. Thank you for your cooperation.',
 49: 'Dear, the product was shipped quite some time ago, so I hope you can arrange the video shoot as '
     'soon as possible. Don’t forget to include the corresponding product link when you post it. Thank '
     'you for your cooperation!',
 50: "If your videos are good quality, we'll also help run ads to increase their views and exposure! 🥰",
 51: 'Dear~ You just need to make videos for our bags each month. After filming, send me the video code '
     'so we can promote your video and help it get more traffic.',
 52: "OK Dear~ After you post, don't forget to send me a screenshot so I can process your refund more "
     'easily.',
 53: 'Of course, dear. All you need to do now is make a separate video for each product, then contact '
     'us for a refund—one video per handbag.',
 54: 'Dear, how has it been using the product? Could you share your thoughts?',
 55: "Dear, thank you so much for making the video. I've registered your payment details and submitted "
     "them to our finance team. I'll arrange your refund right away. Once the transfer is complete, "
     "I'll send you a screenshot for confirmation. Please wait a little; the refund usually arrives "
     'within 24 hours. After receiving the refund, please also finish the remaining content—each '
     'product requires 3 videos.',
 56: 'Dear partner, the payment for your sample purchase has been refunded. Please check your account.',
 57: 'Dear partner, your sample purchase payment has been refunded. Please check your account.',
 58: "Good afternoon, dear. I'm not sure if you've seen the message I sent you last time?",
 59: "Dear, I'm still waiting for your reply. I just wanted to check whether you're still interested in "
     'the collaboration we discussed earlier.',
 60: "Hi, sorry to bother you. I wanted to ask what you've decided. Please let me know what you think.",
 61: "Dear, it's me again. I just wanted to check in. If you have time, we can continue talking about "
     'our earlier collaboration.',
 62: "Dear, we haven't heard from you in a while～ How have you been lately? I was wondering if we might "
     'still have a chance to continue the collaboration we discussed before?',
 63: 'Dear, are you still thinking it over? Is anything holding you back?',
 64: "Dear, we still have collaboration slots available. I remembered we'd talked about this before, so "
     "I wanted to ask you first if you're still interested.",
 65: "Dear, let's continue and finish our previous collaboration.",
 66: 'Dear, may I add you on Viber? Our company will soon set up an activity group to share news and '
     'the latest updates, so you can get notifications as soon as activities are available.',
 67: "Hi! We're offering commission of up to 20 percent in our October–December promotions, and we'd "
     'love you to join.',
 68: 'Good morning, dear! We have a promotion from October to December with up to **4x commission**. I '
     "hope you'll consider working with us again.",
 69: 'Dear~ I have some good news to share! We have a great commission campaign from October to '
     'December. Would you like me to help you register?',
 70: 'Dear, this product is only available in white right now. Would it be okay if we sent you the '
     'white one?',
 71: "Dear, sorry, there's a small problem with this product's link and we're fixing it. Once it's "
     "fixed, I'll send you the link again so you can add it to your video.",
 72: "Dear, have you received the product we sent you before? Company policy doesn't allow repeat "
     "sample requests. Please promote the new sample you've received in videos first. Once you've made "
     'enough sales, you can apply again.',
 73: 'Dear, making videos consistently gives your products more chances to be seen. You can post '
     'different products of ours every day and show their selling points, like large capacity, '
     'waterproofing, or neat details. Try filming in different places too: the street, park, beach, '
     'home, bedroom, or in front of a mirror. You can introduce the product while showing its features, '
     'or make a short story. I hope this helps!'}
EN_SOURCE = {1: 'ai',
 2: 'ai',
 3: 'ai',
 4: 'ai',
 5: 'ai',
 6: 'ai',
 7: 'ai',
 8: 'original',
 9: 'ai',
 10: 'original',
 11: 'original',
 12: 'ai',
 13: 'ai',
 14: 'ai',
 15: 'ai',
 16: 'original',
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
 31: 'original',
 32: 'ai',
 33: 'ai',
 34: 'ai',
 35: 'ai',
 36: 'original',
 37: 'ai',
 38: 'original',
 39: 'ai',
 40: 'ai',
 41: 'ai',
 42: 'ai',
 43: 'ai',
 44: 'original',
 45: 'ai',
 46: 'original',
 47: 'original',
 48: 'ai',
 49: 'original',
 50: 'ai',
 51: 'ai',
 52: 'ai',
 53: 'ai',
 54: 'ai',
 55: 'ai',
 56: 'original',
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
 73: 'ai'}

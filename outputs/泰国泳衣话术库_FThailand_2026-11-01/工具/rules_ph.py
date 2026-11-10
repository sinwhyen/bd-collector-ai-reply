RULES = [
 ('video_done', r'vt\.tiktok\.com|tiktok\.com/@|posted na|na-?post ko na|nag-?post na|naka-?post na|uploaded|i posted|tapos na (ang|yung)? ?(video|vid)|done (posting|na)|^#[A-Za-z0-9+/=]{20,}$|ads? ?code', [55,52], '达人说视频已发 / 发来链接或投流码'),
 ('refund_ask', r'refund|irerefund|ibabalik|nababalik|kailan.*(pera|refund)|when.*refund|proof|resibo|screenshot ng transfer|na-?transfer', [55,17,44], '达人问退款'),
 ('wallet', r'gcash|maya|e-?wallet|bank|account', [24,55,45], '达人问收款方式 / 发来收款账户'),
 ('cod', r'\bcod\b|cash on delivery', [23], '达人问货到付款'),
 ('no_money', r'walang pera|wala.{0,10}pera|kulang.{0,10}pera|wala pa.{0,10}pambili|no money|budget|mahal masyado|too expensive', [22,19,13], '达人钱不够'),
 ('pay_first', r'bibilhin ko|bilhin ko muna|magbabayad|babayaran|bayad muna|pay first|need to pay|i have to pay|i pay|buy (it )?first|kailangan.{0,10}(bayad|bilhin)', [19,13,17], '达人问是不是要先付钱'),
 ('trust', r'scam|legit|totoo|sure ba|trust|tiwala|manloloko|fake|real ba', [17,18,27], '达人担心被骗'),
 ('free_sample', r'free sample|libre|free na lang|libreng sample', [19,13,11], '达人问有没有直接免费样品'),
 ('requested', r'requested|nag-?request|nag-?apply|i applied|request ko', [7,8,9], '达人说已经申请样品'),
 ('shipping', r'shipping|\bsf\b|delivery fee|padala', [25,26,30], '达人问运费'),
 ('qty_one', r'isa lang|one only|1 lang|isang product|one product', [20,21], '达人只想要 1 件'),
 ('qty', r'tatlo|three|3 (na )?(items?|products?|bags?)|ilan', [21,20], '达人问要买几件'),
 ('once', r'isang beses|once lang|one time|ulit|again', [29], '达人问能不能再参加'),
 ('busy', r'busy|mamaya|later|bukas|tomorrow|next week|wala pa akong time|no time|sorry for late', [52,49], '达人说忙 / 待会做'),
 ('coupon', r'voucher|coupon|kupon|discount', [35,34,39], '达人问优惠券'),
 ('can_order', r'place order|mag-?order na|pwede na (ba )?(mag)?order|checkout na|order na po|bayaran ko na', [40,41], '达人问可以下单了吗'),
 ('order_no', r'^\s*\d{15,20}\s*$|order (no|number|#)', [43,55,42], '达人发来订单号'),
 ('received', r'received|natanggap|dumating na|arrived|nakuha ko na', [48,53,50], '达人说收到货了'),
 ('next_step', r'paano|how (do|to|should)|what.?s next|next step|ano (po )?gagawin|ano next', [34,30,32], '达人问下一步怎么做'),
 ('viber', r'viber|messenger|\bfb\b', [66], '达人提到 Viber / 其他联系方式'),
 ('agree', r'interested|okay|ok po|sige|game|yes po|willing|g po|pwede po|sure', [34,30,14], '达人表示愿意'),
]
IMAGE_RULES = [
 (r'voucher|coupon|kupon|discount', [40,41,44], '达人发来领券后的截图'),
 (r'cart|screenshot|shopping cart|payment page', [35,36,39], '达人发来购物车截图'),
 (r'video|review|post', [55,52], '达人发来视频截图'),
]
FOLLOW = [58,59,60,63]
NEXT = {
 1:[13,14,7], 2:[13,14,7], 3:[9,13], 4:[12,13,14], 5:[12,13], 6:[67,69],
 7:[12,13,14], 8:[12,13,14], 9:[12,13,14], 10:[12,13], 11:[67],
 12:[14,34,30], 13:[14,34,30], 14:[34,30,31], 15:[34,30], 16:[34,30],
 17:[34,30], 18:[34,30], 19:[14,34,30], 20:[30,21], 21:[30], 22:[30,32], 23:[40,41], 25:[30,32], 26:[40,41],
 30:[35,36,33], 31:[35,36], 32:[35,36], 33:[35,36,39], 34:[30,31,32], 35:[37,38,39], 36:[37,38,39], 37:[39,38], 38:[39],
 39:[40,41,44], 40:[43,42], 41:[43,42], 42:[43,47], 43:[46,47], 44:[45],
 46:[48,49], 47:[48,49,51], 48:[49,53], 49:[53,52], 50:[51], 51:[55], 52:[55], 53:[55,52],
 55:[56,57], 56:[51,67], 57:[51,67], 67:[69], 68:[69],
}

# 新增特定问题优先匹配；原规则保留原次序。
RULES[0:0] = [('supplement_0', 'anong kulay ang natitira|out of stock colou?r', [70], '确认剩余颜色与替代发货'), ('supplement_1', 'sira ang link|broken listing link', [71], '商品链接故障后的恢复说明'), ('supplement_2', 'paulit.ulit na sample|repeat sample request', [72], '重复申请免费样品的边界'), ('supplement_3', 'saan mag.shoot|filming location ideas', [73], '具体拍摄场景和卖点指导')]
NEXT.update({70: [73], 71: [73], 72: [73]})

RULES = [
 ('video_done', r'vt\.tiktok\.com|tiktok\.com/@|dah post|sudah (post|muat naik|siar)|dah upload|uploaded|i posted|video (dah|sudah) siap|^#[A-Za-z0-9+/=]{20,}$|kod (video|iklan)|ads? ?code', [52,49], '达人说视频已发 / 发来链接或投流码'),
 ('refund_ask', r'refund|bayaran balik|pulang(an|kan)? (wang|duit)|bila.{0,15}(duit|wang|refund)|bukti|resit|proof', [52,23,54], '达人问退款'),
 ('wallet', r'\btng\b|touch.?n.?go|bank|akaun|account|qr', [29,53,40], '达人问收款方式 / 发来账户'),
 ('no_money', r'tiada duit|tak ada duit|takde duit|tak cukup|no money|budget|mahal', [18,24,22], '达人钱不够 / 嫌贵'),
 ('pay_first', r'perlu bayar|kena bayar|bayar dulu|beli dulu|beli sendiri|need to pay|pay first|have to pay|buy first', [22,15,24], '达人问是不是要先付钱'),
 ('trust', r'penipu|tipu|scam|legit|betul ke|ke betul|percaya|trust|yakin', [23,24,25], '达人担心被骗'),
 ('free_sample', r'sampel percuma|percuma|free sample|\bfree\b', [21,22,15], '达人问有没有直接免费样品'),
 ('requested', r'dah mohon|sudah mohon|dah apply|requested|applied|mohon sampel', [6,7,10], '达人说已经申请样品'),
 ('shipping', r'shipping|\bpos\b|penghantaran|caj', [27,30,32], '达人问运费'),
 ('busy', r'sibuk|nanti|esok|later|tomorrow|busy|minggu depan|next week|tak sempat', [28,47], '达人说忙 / 晚点'),
 ('coupon', r'kupon|baucar|voucher|coupon|diskaun|discount', [34,35,38], '达人问优惠券'),
 ('cant_find', r'tak jumpa|tak nampak|tidak jumpa|cannot find|can.?t find|macam mana', [34,35,33], '达人找不到 / 不会操作'),
 ('can_order', r'boleh (order|bayar|place order) (dah|sekarang)|dah boleh order|place order|checkout', [40,41], '达人问可以下单了吗'),
 ('order_no', r'^\s*\d{15,20}\s*$|nombor pesanan|order (no|number)', [42,43], '达人发来订单号'),
 ('received', r'dah (terima|sampai|dapat)|sudah (terima|sampai)|received|arrived', [45,51,49], '达人说收到货了'),
 ('next_step', r'macam mana|bagaimana|how (do|to|should)|next step|apa (perlu|kena) buat|lepas ni', [33,30,31], '达人问下一步怎么做'),
 ('whatsapp', r'whats ?app|\bwa\b', [62,64], '达人提到 WhatsApp'),
 ('agree', r'berminat|boleh|ok|okay|setuju|baik|sure|interested|yes|ya\b', [33,30,17], '达人表示愿意'),
]
IMAGE_RULES = [
 (r'kupon|voucher|diskaun|discount', [40,41,42], '达人发来领券后的截图'),
 (r'cart|troli|screenshot|tangkapan skrin', [34,35,36], '达人发来购物车截图'),
 (r'video|kod', [52,49], '达人发来视频截图'),
]
FOLLOW = [55,56,57,58]
NEXT = {
 1:[14,15,6], 2:[14,15,6], 3:[14,15,6], 4:[14,15,6], 5:[14,15,6],
 6:[14,15,17], 7:[14,15,17], 8:[14,17], 9:[14,17], 10:[14,17,30], 11:[14,17,30], 12:[14,17,30], 13:[14],
 14:[17,33,30], 15:[17,33], 16:[17,33], 17:[33,30], 18:[33,30], 19:[33,30], 20:[33,30],
 21:[17,33,30], 22:[17,33,30], 23:[33,30], 24:[33,30], 25:[33,30], 26:[30,31], 27:[30,31], 28:[33,30],
 30:[34,35,37], 31:[34,35,37], 32:[34,35,37], 33:[30,31,32], 34:[36,37,38], 35:[36,37,38], 36:[38,39], 37:[38,39], 38:[40,41], 39:[40,41],
 40:[42], 41:[42], 42:[43,44], 43:[44,45], 44:[45,47], 45:[47,48], 46:[49,50], 47:[49,50], 48:[49,50], 49:[52], 50:[52], 51:[52],
 52:[53,54], 53:[54], 54:[51],
}

# 新增特定问题优先匹配；原规则保留原次序。
RULES[0:0] = [('supplement_0', 'warna apa yang tinggal|out of stock colou?r', [66], '确认剩余颜色与替代发货'), ('supplement_1', 'pautan rosak|broken listing link', [67], '商品链接故障后的恢复说明'), ('supplement_2', 'mohon sampel berulang|repeat sample request', [68], '重复申请免费样品的边界'), ('supplement_3', 'lokasi penggambaran|filming location ideas', [69], '具体拍摄场景和卖点指导')]

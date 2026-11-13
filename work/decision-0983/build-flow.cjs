'use strict';
// 生成 buy-sample-flow.js：买样返款标准话术（qq,1~qq,4 原文）+ 优惠券下单 6 步 + 流程判断。
// 原文来源：work/phase6/standard-secondary.json（话术整理-菲泰南.xls）、work/primary.json（合作优秀的达人流程表）、各店 reply-lib.js 条目。
// 负责人 2026-11-07 确认：评价相关内容不删除，原文照用；缺的语言用 AI 译文并标「待当地 BD 校对」。
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.resolve(__dirname, '../..');
const sheets = JSON.parse(fs.readFileSync(W + '/work/phase6/standard-secondary.json', 'utf8'));
const flowSheet = JSON.parse(fs.readFileSync(W + '/work/primary.json', 'utf8'))[0];
const cellOf = (sheet, r, c) => { const s = sheets.find(x => x.sheet === sheet); const hit = s.cells.find(x => x[0] === r && x[1] === c); if (!hit) throw Error('缺单元格 ' + sheet + ' ' + r + ',' + c); return hit[2]; };
const flowCell = (r) => { const hit = flowSheet.cells.find(x => x[0] === r && x[1] === 2); if (!hit) throw Error('流程表缺行 ' + r); return hit[2]; };
const col = (c) => String.fromCharCode(65 + c);
const src = (sheet, r, c) => ({ file: '话术整理-菲泰南.xls', sheet, cell: col(c) + (r + 1) });
const orig = (sheet, r, c) => ({ text: cellOf(sheet, r, c), source: src(sheet, r, c), translation: false });
const ai = (text, from, en = '') => ({ text, en, source: { from }, translation: true });

// ---------- qq 标准话术（原文，含评价内容，不改字）----------
const QQ = {
  qq1: { id: 'QQ1', code: 'qq,1', title: '说明买样返款原因', zh: cellOf('总表', 6, 5), languages: {
    PH: { ...orig('杨勤辉', 6, 4), en: "Dear, we need more genuine review content from users so that shoppers can understand our products better.\nWe'd like to ask if you'd be willing to join a collaboration where you buy the sample first and get a refund after completing the review content. There's also an extra subsidy when you finish the review. We look forward to your support🥰" }, TH: orig('总表', 6, 7),
    VN: ai('Bạn thân mến, chúng mình cần thêm nhiều nội dung đánh giá chân thực từ người dùng để người mua hiểu rõ hơn về sản phẩm của chúng mình.\nMình muốn hỏi bạn có sẵn lòng tham gia hình thức hợp tác mua mẫu trước, hoàn tiền sau khi hoàn thành nội dung đánh giá không? Hoàn thành đánh giá còn có thêm trợ cấp, rất mong nhận được sự ủng hộ của bạn🥰', '总表 F7 中文'),
    MY: ai('Sayang, kami memerlukan lebih banyak kandungan ulasan sebenar daripada pengguna supaya pembeli lebih memahami produk kami.\nKami ingin bertanya sama ada Syg sudi menyertai kerjasama beli sampel dahulu, kemudian bayaran balik selepas selesai membuat ulasan. Siapkan ulasan juga ada subsidi tambahan, kami harap Syg dapat menyokong🥰', '总表 F7 中文') } },
  qq2: { id: 'QQ2', code: 'qq,2', title: '买样返款要求', zh: cellOf('杨勤辉', 7, 3), zhByLang: { TH: cellOf('总表', 9, 5), VN: cellOf('总表', 9, 5) }, languages: {
    PH: { ...orig('杨勤辉', 7, 4), en: "Here is the detailed explanation of our Buy First, Refund Later policy:\n\n1. Buy the sample through our shop link at 50% off.\n\n2. Make one original short video for each product. The video must include our shop tag and the product link. (3 videos are required per product)\n\n3. After receiving the order, leave a genuine 5-star review with photos. (10 pesos reward per product review)\n\n4. Once all steps are done, send us the video ad code and a screenshot of the review for verification.\n\n5. Once verified, we will process your full refund within 24 hours. The refund will go to your GCash account.\n\nSpecial note: We have no sales requirement. We will process the refund once you complete the 5-star review and one video per product." }, TH: orig('总表', 9, 7), VN: orig('总表', 9, 8),
    MY: ai('Berikut ialah penerangan terperinci dasar Beli Dahulu, Bayar Balik Kemudian kami:\n\n1、Beli sampel melalui pautan kedai kami dengan diskaun 50%;\n\n2、Hasilkan 1 video pendek untuk setiap produk, video perlu ada tag kedai dan pautan produk kami; (setiap produk perlu 3 video)\n\n3、Selepas menerima barang, tinggalkan ulasan 5 bintang yang jujur berserta gambar; (ganjaran RM1 bagi setiap ulasan produk)\n\n4、Selepas semua langkah selesai, sila hantar kod iklan video dan tangkapan skrin ulasan kepada kami untuk semakan;\n\n5、Selepas semakan lulus, kami akan memproses bayaran balik penuh dalam masa 24 jam (bayaran balik ke akaun TNG Syg).\n\nNota khas: Kami tiada sebarang syarat jualan, hanya perlu lengkapkan ulasan 5 bintang produk dan terbitkan satu video bagi setiap produk, kami akan buat bayaran balik.', '杨勤辉 D8 中文；奖励按流程表「马来退款方式」改为 RM1，退款账户按马来店话术库改为 TNG') } },
  qq3: { id: 'QQ3', code: 'qq,3', title: '最终询问', zh: cellOf('总表', 10, 5), languages: {
    PH: { ...orig('杨勤辉', 14, 4), en: "Dear, please read the cooperation terms first. If you have no objections, we will proceed with selecting the samples." }, TH: orig('总表', 10, 7), VN: orig('总表', 10, 8),
    MY: ai('Sayang, sila baca terma kerjasama dahulu. Jika Syg tiada bantahan, kami akan teruskan pemilihan sampel.', '总表 F11 中文') } },
  qq4: { id: 'QQ4', code: 'qq,4', title: '接受买样返款 · 询问', zh: cellOf('杨勤辉', 8, 3), zhByLang: { TH: cellOf('总表', 11, 5), VN: cellOf('总表', 11, 5) }, languages: {
    PH: { ...orig('杨勤辉', 8, 4), en: "Dear, our current way to get free samples is \"buy first, refund later\", so you can get the products at a discounted price. We will give you a 50% coupon to offset the cost of buying the samples. You'll get our products at a very good price.\nAfter receiving the products, please leave a 5-star review with product photos and a short promotional video. Then contact me to apply for a full refund, which means you get the samples for free.\nExtra reward: You'll get 10 pesos for each product review. If you review 3 products, you'll get a total of 30 pesos.\nIn addition, you'll earn higher commission if your videos help increase sales." },
    TH: { ...orig('总表', 11, 7), substitute: '总表没有 qq,4，按负责人确认用 qqt,1「接受买样返款 · 询问1」' },
    VN: { ...orig('总表', 11, 8), substitute: '总表没有 qq,4，按负责人确认用 qqt,1「接受买样返款 · 询问1」' },
    MY: ai('Sayang, kaedah sampel kami sekarang ialah "beli dahulu, bayar balik kemudian", supaya Syg boleh dapat produk dengan harga diskaun. Kami akan beri kupon diskaun 50% untuk menolak kos pembelian sampel. Syg akan dapat produk kami dengan harga yang sangat berbaloi.\n\nSelepas menerima produk, sila tulis ulasan 5 bintang berserta gambar produk dan satu video promosi pendek. Selepas itu, hubungi saya untuk memohon bayaran balik penuh, sama seperti mendapat sampel secara percuma.\n\nGanjaran tambahan: Setiap ulasan produk yang ditulis, Syg akan dapat ganjaran RM1. Jika Syg mengulas 3 produk, Syg akan dapat jumlah ganjaran RM3.\n\nSelain itu, jika video Syg membantu meningkatkan jualan, Syg juga akan dapat komisen yang lebih tinggi.', '杨勤辉 D9 中文；奖励按流程表「马来退款方式」改为 RM1 / RM3') } },
};

// ---------- 优惠券下单 6 步（中文来自负责人流程表，当地语来自各店话术库）----------
const vmCtx = {}; vm.createContext(vmCtx); vm.runInContext(fs.readFileSync(W + '/outputs/BD监控-0.9.83/reply-lib.js', 'utf8'), vmCtx);
const SHOPS = vmCtx.BDC_REPLY.SHOPS;
const lib = (shop, id) => { const e = SHOPS[shop].ENTRIES.find(x => x.id === id); if (!e) throw Error('话术库缺条目 ' + shop + ' #' + id); return { text: e.text || e.th, en: e.en || '', source: { library: shop, id, scene: e.scene }, translation: false }; };
const STEPS = [
  { n: 1, title: '引导优惠券下单', zh: flowCell(151) },
  { n: 2, title: '选三款加购物车并截图确认款式和金额', zh: flowCell(156) },
  { n: 3, title: '去店铺主页找客服领优惠券、截图确认优惠后金额、先不付款', zh: flowCell(157) },
  { n: 4, title: '确认金额后下单付款、发订单号', zh: '好的，退款金额已确认。请您下单付款，付款成功后请将订单号发送给我。（流程表第七步；不主动索要银行卡号，退款用话术库里的电子钱包）' },
  { n: 5, title: '收货后联系办理退款', zh: '收到商品后请立即与我联系办理退款事宜。（流程表第七步后半句）' },
  { n: 6, title: '拍推广视频，完成后 24 小时内安排退款', zh: flowCell(159) },
];
const STEP_TEXT = {
  TH: [lib('TH', 36), lib('TH', 37), lib('TH', 40), lib('TH', 49), lib('TH', 52), lib('TH', 53)],
  PH: [lib('PH', 34), lib('PH', 30), lib('PH', 35), lib('PH', 41), ai('Salamat po! Kapag natanggap mo na ang mga produkto, makipag-ugnayan agad sa akin para maasikaso ko ang iyong refund.', '流程表第七步后半句', 'Thank you! Once you receive the products, please contact me right away so I can process your refund.'), lib('PH', 53)],
  MY: [lib('MY', 33), lib('MY', 30), lib('MY', 35), lib('MY', 41), ai('Terima kasih! Sebaik sahaja Syg menerima produk, sila hubungi saya segera untuk urusan bayaran balik.', '流程表第七步后半句'), lib('MY', 45)],
  TH_SWIM: [lib('TH_SWIM', 10), lib('TH', 37), lib('TH_SWIM', 11), lib('TH', 49), lib('TH', 52), lib('TH_SWIM', 18)],
  PH_SWIM: [lib('PH_SWIM', 14), lib('PH', 30), lib('PH', 35), lib('PH', 41), ai('Salamat po! Kapag natanggap mo na ang mga produkto, makipag-ugnayan agad sa akin para maasikaso ko ang iyong refund.', '流程表第七步后半句', 'Thank you! Once you receive the products, please contact me right away so I can process your refund.'), lib('PH', 53)],
  VN: [lib('VN', 11), lib('VN', 12), lib('VN', 16),
    ai('Được rồi, số tiền hoàn lại đã được xác nhận. Bạn vui lòng đặt hàng và thanh toán, sau khi thanh toán thành công hãy gửi mã đơn hàng cho mình nhé.', '流程表第七步'),
    ai('Khi nhận được sản phẩm, bạn hãy liên hệ ngay với mình để làm thủ tục hoàn tiền nhé.', '流程表第七步后半句'),
    ai('Vâng bạn thân mến, cảm ơn bạn rất nhiều vì đã ủng hộ. Khi nhận được hàng, bạn vui lòng đánh giá sản phẩm trước, sau đó quay một số video quảng bá sản phẩm. Hoàn thành tất cả xong hãy liên hệ ngay với mình, chúng mình sẽ hoàn tiền cho bạn trong vòng 24 giờ sau khi bạn quay xong video. (Ngoài ra, mỗi bài đánh giá sản phẩm có hình ảnh sẽ được thưởng tiền mặt.)', '流程表第八步')],
};

// ---------- 免费样品达人：催发带货视频（各店话术库条目，不含退款 / 券 / 下单）----------
const VIDEO_IDS = { TH: [['TH', 57], ['TH', 58], ['TH', 55], ['TH', 54], ['TH', 60], ['TH', 61], ['TH', 62], ['TH', 86]],
  PH: [['PH', 49], ['PH', 48], ['PH', 47], ['PH', 50], ['PH', 51], ['PH', 73]],
  MY: [['MY', 46], ['MY', 47], ['MY', 48], ['MY', 45], ['MY', 43], ['MY', 49], ['MY', 50], ['MY', 51], ['MY', 69]],
  TH_SWIM: [['TH_SWIM', 17], ['TH_SWIM', 21], ['TH_SWIM', 16], ['TH_SWIM', 20]],
  PH_SWIM: [['PH_SWIM', 23], ['PH', 49], ['PH', 48], ['PH', 47], ['PH', 50], ['PH', 51]],
  VN: [['VN', 19], ['VN', 21], ['VN', 18], ['VN', 20]] };
const REFUND_ANY = /退款|返款|券|下单|订单|付款|买样|refund|coupon|voucher|buy first|bayaran balik|kupon|คืนเงิน|คูปอง|hoàn tiền|phiếu giảm|mã giảm|ibabalik|i-refund/i;
const FREE_VIDEO = {};
for (const [shop, ids] of Object.entries(VIDEO_IDS)) FREE_VIDEO[shop] = ids.map(([lb, id]) => { const e = SHOPS[lb].ENTRIES.find(x => x.id === id); if (!e) throw Error('话术库缺条目 ' + lb + ' #' + id); const text = e.text || e.th; if (REFUND_ANY.test(text + ' ' + e.zh)) throw Error('催视频条目含退款/券内容 ' + lb + ' #' + id); return { id: lb + '-' + id, scene: e.scene, text, en: e.en || '', zh: e.zh }; });
// 各店话术库里「3 介绍买样返款」的条目：BD 发过这些也算已介绍买样返款
const INTRO_TEXTS = []; for (const [shop, sh] of Object.entries(SHOPS)) for (const e of sh.ENTRIES) if (/^3 介绍买样返款/.test(e.stage || '')) INTRO_TEXTS.push(e.text || e.th);
const data = { version: 'buy-sample-flow-20261110-v4-consent', QQ, STEPS, STEP_TEXT, FREE_VIDEO, INTRO_TEXTS };
const runtime = fs.readFileSync(__dirname + '/flow-runtime.js', 'utf8');
const out = "(function(g){'use strict';\n// 由 work/decision-0983/build-flow.cjs 生成，不要手改数据部分\nconst DATA=" + JSON.stringify(data, null, 1) + ";\n" + runtime + "\n})(globalThis);\n";
for (const dir of ['outputs/bd-collector-step1-0.9.83', 'outputs/BD监控-0.9.83']) fs.writeFileSync(path.join(W, dir, 'buy-sample-flow.js'), out);
console.log('written', out.length, 'bytes');

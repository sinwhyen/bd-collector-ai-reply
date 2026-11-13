'use strict';
// 更新前的安全检查：用新的场景库跑负责人 2026-11-08 截图里的达人和几个流程节点。按「角色」检查（表里改编号不影响）。
const fs = require('fs'), path = require('path'), os = require('os');
const pass = { unitsSold: 3526, fulfillmentRate: 100, videoMax: 3214000, queriedAt: Date.now() }, fail = { unitsSold: 201, fulfillmentRate: 90, videoMax: 882, queriedAt: Date.now() };
const card = "[商品] Women's Long Clutch 2026 ₱440.00 5% commission";
const REJECT = 'We sincerely apologize, but we are currently unable to provide free samples. However, you can first add the product to your showcase, or add the product link in your videos for promotion. Many received a large number of orders shortly after posting videos.';
const GOT_REQ = 'Dear, I have received your request for free samples. These are our most popular products right now. You can apply for all of them at once, and we will pack them and send them to you.';

// serviceDir：已安装服务的目录（取 decision-layer / buy-sample-flow / decision-policy）；content：新的 ph-scenarios.js 内容
function run(serviceDir, content) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-scen-check-'));
  for (const f of ['decision-layer.js', 'decision-policy.js', 'buy-sample-flow.js']) fs.copyFileSync(path.join(serviceDir, f), path.join(tmp, f));
  fs.writeFileSync(path.join(tmp, 'ph-scenarios.js'), content);
  const D = require(path.join(tmp, 'decision-layer.js')), SC = require(path.join(tmp, 'ph-scenarios.js')), B = require(path.join(tmp, 'buy-sample-flow.js'));
  const qq = k => B.qqItems('PH')[k].text, step = k => B.stepItem('PH', k).text;
  const intro = [{ sender: 'creator', text: 'Can I request a free sample?' }, { sender: 'bd', text: qq(0) }];
  const cases = [
    ['kaeden_813 资质符合（BD 拒绝过，达人说没钱）', [{ sender: 'creator', text: 'Can I make a request?' }, { sender: 'bd', text: REJECT }, { sender: 'creator', text: 'Dear, I have no money 😭' }], pass, 'B03'],
    ['kaeden_813 资质不符', [{ sender: 'creator', text: 'Can I make a request?' }, { sender: 'bd', text: REJECT }, { sender: 'creator', text: 'Dear, I have no money 😭' }], fail, 'A01'],
    ['dyan.susyn（问怎么合作）', [{ sender: 'bd', text: card }, { sender: 'bd', text: GOT_REQ }, { sender: 'creator', text: 'How does it work?' }], pass, 'A03'],
    ['its.aliziaaa（已申请免费样品）', [{ sender: 'bd', text: 'I would like to know your thoughts on this potential collaboration.' }, { sender: 'creator', text: 'Hello! I have applied for free samples through your collaboration invitation. Thank you!' }], pass, 'D09'],
    ['sz.kkii（我提了申请）', [{ sender: 'bd', text: GOT_REQ }, { sender: 'creator', text: 'I made a request.' }], pass, 'D09'],
    ['aemsfinds（发视频代码）', [{ sender: 'bd', text: 'Please keep posting new videos, attach the product link, and send me the video code afterward so we can help promote it.' }, { sender: 'creator', text: '#op0KiM1QToMU1n8ifTk70dASBdXRfy6ApWgpH+kgYr9Ajv2Dlyt1Y50EFoEKNbM=' }], pass, 'Z03'],
    ['免费样品达人收到货', [{ sender: 'bd', text: 'Your product has been approved! It has been packed and will be shipped tomorrow.' }, { sender: 'creator', text: 'Got the sample, thanks!' }], null, 'F01'],
    ['介绍后达人质疑', [...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'How can I guarantee you will refund me?' }], pass, 'B04'],
    ['介绍后达人同意', [...intro, { sender: 'bd', text: qq(1) }, { sender: 'creator', text: 'Okay, I agree.' }], pass, 'C00'],
    ['发了购物车截图', [...intro, { sender: 'creator', text: 'ok po' }, { sender: 'bd', text: step(1) }, { sender: 'bd', text: step(2) }, { sender: 'creator', text: '[图片]' }], pass, 'C01'],
  ];
  cases.push(['已发指定11月佣金活动、达人发视频链接：E04不再退款',[
    {sender:'bd',text:"Dear, you can also shoot more videos featuring this bag to participate in our November commission promotion, where you can earn up to 15% commission. Details: The platform offers a 5% commission + we're offering an additional 10% bonus. If you haven't registered for the promotion yet, please contact me."},
    {sender:'creator',text:'https://vt.tiktok.com/FAKE_TEST_VIDEO/'},
    {sender:'creator',text:'Will put basket in this video later. Thank you!'}],fail,'E04']);
  cases.push(['旧同意后又说对免费样品感兴趣，不能进入C00',[{sender:'bd',text:qq(0)},{sender:'creator',text:'Okay'},{sender:'bd',text:'We offer free samples and commission. Are you interested?'},{sender:'creator',text:'Interested in free sample'}],pass,'D09']);
  cases.push(['新人想在TikTok账号推广产品、资质不符：A01',[{sender:'creator',text:'Hi po! I would love to showcase your products on my TikTok account and become your affiliate partner.'}],fail,'A01']);
  cases.push(['已索要订单资料、达人说谢谢已下单：继续C03，不是G01',[{sender:'bd',text:'Dear, after ordering please send your order number and order screenshot.'},{sender:'creator',text:'Thank you, I already ordered.'}],pass,'C03']);
  if(D.config.repeatSampleReview?.enabled)cases.push(['历史曾批准/打包/发货，本次重新索样：转人工查销售量',[{sender:'bd',text:'Dear, I sent you these 3 products and they have been packed.'},{sender:'bd',text:'We would like to collaborate with you.'},{sender:'creator',text:'Can I request a free sample?'}],pass,'REPEAT_SAMPLE_REVIEW']);
  if(typeof SC.refundProgress==='function')cases.push(['已登记收款并提交财务，Sure是在等待退款，不重回购物车',[{sender:'bd',text:'I have registered your payment details and submitted them to our finance team for the refund. Once the transfer is complete I will send you a screenshot.'},{sender:'creator',text:'Sure.'}],pass,'E01']);
  const results = [];
  for (const [name, msgs, q, role] of cases) {
    let got = null, err = '';
    try { const d = D.evaluate({ shop: 'PH', messages: msgs, qualification: q }); got = d.scenario?.key || null; D.ruleOverride(d); D.describe(d); } catch (e) { err = e.message; }
    const want = SC.R(role), ok = !err && got === want;
    results.push({ name, role, want, got, ok, err, skipped: !SC.RESOLVED[role] });
  }
  return { results, unresolved: SC.UNRESOLVED, resolved: SC.RESOLVED, SC };
}
module.exports = { run };

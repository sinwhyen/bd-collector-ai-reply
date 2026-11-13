const A=require('assert/strict'),path=require('path');const root=path.resolve('outputs/BD监控-0.9.99'),D=require(root+'/decision-layer.js'),B=require(root+'/buy-sample-flow.js'),M=require(root+'/stage1-materials.js').createMaterials({root}),C=require(root+'/stage1-context.js');
const notice='Dear, the products in the picture have been packed and will be shipped tomorrow. Please check them upon receipt. Keep these samples safe. Each product requires three promotional videos. Include the product link and send the video and its code.';
const bd=text=>({sender:'bd',text}),cr=text=>({sender:'creator',text}),q={unitsSold:1,fulfillmentRate:10,videoMax:100};
const run=rows=>D.evaluate({shop:'PH',messages:rows,qualification:q});
let n=0;function t(name,fn){fn();n++;console.log('PASS',name)}
t('exact English notification',()=>A.equal(B.freeSampleKind(notice),'shipped'));
t('Chinese notification',()=>A.equal(B.freeSampleKind('图片中的产品已经包装完毕，将于明日发货。每款产品需要制作三个宣传视频，附上产品链接，视频及其代码发送给我。'),'shipped'));
t('invitation or generic shipment not evidence',()=>{for(const s of ['I want to send a free sample','Your free sample has been shipped.','Please make videos and send ad codes.','Samples have been approved'])A.equal(B.freeSampleKind(s),'');});
t('negated notification rejected',()=>A.equal(B.freeSampleKind('We have not packed the products. '+notice),''));
t('creator quote is not BD shipment',()=>A.equal(run([cr(notice)]).freeSample.matched,false));
t('screenshot rejected then thanks',()=>{const d=run([cr('Can I request a sample?'),bd('We are unable to provide free samples. Add products to your showcase.'),cr('Thank you')]);A.equal(d.code,'polite_close');A(!D.ruleOverride(d).items[0].en.includes('video'));});
t('latest rejection wins even with old real notification',()=>A.equal(run([bd(notice),cr('Can I request a sample?'),bd('We are unable to provide free samples.'),cr('Thanks')]).code,'polite_close'));
t('packing does not assert receipt',()=>{const d=run([bd(notice),cr('Thank you')]);A.equal(d.code,'free_sample_video');A(d.freeSample.label.includes('未证明收货'));});
t('actual AI material polite closure',()=>{const context=C.prepare([cr('Can I request a sample?'),bd('We are unable to provide free samples.'),cr('Thank you')]);context.creatorQualification=q;const p=M.prepare({clientId:'mock',conversationToken:'mock',shopCode:'PH',shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',context});A.equal(p.decision.code,'polite_close');A.equal(p.requestData.library.length,0);A(p.request.system.includes('polite_close'));});
console.log({passed:n,realCalls:0});

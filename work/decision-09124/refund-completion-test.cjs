const A=require('assert/strict'),path=require('path'),root=path.resolve('outputs/BD监控-0.9.124'),D=require(root+'/decision-layer'),C=require(root+'/stage1-context'),M=require(root+'/stage1-materials').createMaterials({root});
const bd=text=>({sender:'bd',text}),cr=text=>({sender:'creator',text});
const base=[bd('You purchase the products first and we refund after the videos.'),cr('I have received my order.'),bd('Please post the product videos.'),cr('The videos have been published.')];
const run=messages=>D.evaluate({shop:'PH',messages});let n=0;function test(name,f){f();n++;console.log('PASS',name)}
test('paid videos completed',()=>A.equal(run(base).code,'refund_review_ready'));
test('Chinese completed',()=>A.equal(run([bd('买样返款，请完成视频后申请退款'),cr('视频已发布'),cr('完毕')]).code,'refund_review_ready'));
test('refund question after video',()=>A.equal(run([...base,cr('How can I get the refund?')]).code,'refund_review_ready'));
test('future excluded',()=>A.notEqual(run([...base.slice(0,-1),cr('I will post the video tomorrow.')]).code,'refund_review_ready'));
test('negation excluded',()=>A.notEqual(run([...base.slice(0,-1),cr('I have not posted the video.')]).code,'refund_review_ready'));
test('no paid evidence',()=>A.notEqual(run(base.slice(1)).code,'refund_review_ready'));
test('images do not prove completion',()=>A.notEqual(run([...base.slice(0,-1),cr('[图片]')]).code,'refund_review_ready'));
test('current complaint preserved',()=>A.notEqual(run([...base,cr('The product is damaged, please help.')]).code,'refund_review_ready'));
test('old complaint remains unverified',()=>A.equal(run([base[0],cr('The product is damaged.'),...base.slice(1)]).completion.oldComplaintNeedsReview,true));
test('confirmed free shipment no refund',()=>A.notEqual(run([base[0],bd('Dear, the products in the picture have been packed and will be shipped tomorrow. Please check them upon receipt. Keep these samples safe. Each product requires three promotional videos. Include the product link and send the video and its code.'),...base.slice(1)]).code,'refund_review_ready'));
test('already received refund',()=>A.notEqual(run([...base,cr('I received the refund. Thank you.')]).code,'refund_review_ready'));
test('rule card no fabricated transfer',()=>A.equal(D.ruleOverride(run(base)).items[0].sourceId,'REFUND-REVIEW'));
test('actual request stage and sources',()=>{const p=M.prepare({clientId:'mock',conversationToken:'mock',shopCode:'PH',context:C.prepare(base)});A.equal(p.decision.code,'refund_review_ready');A.equal(p.requestData.decisionPolicy.substage,'视频已发布，返款资料核对');A.equal(p.requestData.cases.length,0);A.equal(p.requestData.library.length,0);A.equal(p.requestData.standardReplies[0].sourceId,'REFUND-REVIEW');A(!p.requestData.scenarioLibrary);A(p.request.system.includes('不能继续催拍已完成'));A(p.requestData.recent.some(x=>x[2].includes('published')));});
console.log({passed:n,modelCalls:0});

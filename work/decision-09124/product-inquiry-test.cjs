const A=require('assert/strict'),path=require('path'),root=path.resolve('outputs/BD监控-0.9.124'),D=require(root+'/decision-layer'),C=require(root+'/stage1-context'),M=require(root+'/stage1-materials').createMaterials({root});
const qualification={unitsSold:1000,fulfillmentRate:80,videoMax:3000},invite={sender:'bd',text:'Just checking in about our collaboration. What do you think?'};
for(const text of ['[图片]','How can I buy?','如何购买','https://www.tiktok.com/view/product/1234567890123456789','I need free samples']){
const messages=[{sender:'bd',text:'November commission campaign'},invite,{sender:'creator',text}];const d=D.evaluate({shop:'PH',messages,qualification});A.equal(d.workflow,'invitation_sample_inquiry');A.equal(d.scenario.key,'D09');
const context=C.prepare(messages);context.creatorQualification=qualification;const p=M.prepare({clientId:'mock',conversationToken:'mock',shopCode:'PH',context});A.equal(p.requestData.decision.code,'buy_sample_refund');A.equal(p.requestData.decision.purchaseConsent,false);console.log('PASS image/link/buy inquiry through AI materials');
}
const messages=[{sender:'bd',text:'Your refund has been completed.'},invite,{sender:'creator',text:'[图片]'}];A.notEqual(D.evaluate({shop:'PH',messages,qualification}).workflow,'invitation_sample_inquiry');console.log('PASS refund history excludes new rule');

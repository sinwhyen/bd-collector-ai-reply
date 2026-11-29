const A=require('assert/strict'),path=require('path');
for(const base of ['BD监控','bd-collector-step1']){
const D=require(path.resolve('outputs/'+base+'-0.9.125/decision-layer'));
const qualification={unitsSold:900,fulfillmentRate:90,videoMax:2000};
const invite={sender:'bd',text:'您好，我只是想再次确认一下。关于我们之前讨论的合作，您有什么想法吗？'};
for(const text of ['抱歉，我需要免费样品。','Can I request a free sample?','How do we collaborate?','How?','如何合作？']){
const messages=[{sender:'bd',text:'Join our November commission campaign'},invite,{sender:'creator',text}];
const d=D.evaluate({shop:'PH',messages,qualification});A.equal(d.code,'buy_sample_refund');A.equal(d.scenario.key,'D09');A.equal(d.flow.agreed,false);A.equal(d.renewal.purchaseConsent,false);A(D.ruleOverride(d).items.length>0);console.log('PASS '+base+' invitation inquiry '+text);
}
for(const [q,code] of [[{unitsSold:3},'reject_qualification'],[undefined,'pending']]){A.equal(D.evaluate({shop:'PH',messages:[invite,{sender:'creator',text:'I need free samples'}],qualification:q}).code,code);console.log('PASS '+base+' qualification '+code);}
for(const text of ['Where is my sample?','I do not want samples','The bag is damaged']){A.notEqual(D.evaluate({shop:'PH',messages:[invite,{sender:'creator',text}],qualification}).workflow,'invitation_sample_inquiry');console.log('PASS '+base+' unrelated message not overridden');}
A.notEqual(D.evaluate({shop:'PH',messages:[{sender:'bd',text:'Would you like to join our commission campaign?'},{sender:'creator',text:'How?'}],qualification}).workflow,'invitation_sample_inquiry');console.log('PASS '+base+' direct campaign kept');
}
{
const root=path.resolve('outputs/BD监控-0.9.125'),M=require(root+'/stage1-materials').createMaterials({root}),C=require(root+'/stage1-context');
const context=C.prepare([{sender:'bd',text:'Join our November commission campaign.'},{sender:'bd',text:'Just checking in about our collaboration. What do you think?'},{sender:'creator',text:'Sorry, I need a free sample.'}]);context.creatorQualification={unitsSold:900,fulfillmentRate:90,videoMax:2000};
const p=M.prepare({clientId:'mock',conversationToken:'mock',shopCode:'PH',context});A.equal(p.requestData.decision.code,'buy_sample_refund');A(p.requestData.scenarioLibrary.scenarios.some(s=>s.key==='D09'));A.equal(p.requestData.decision.purchaseConsent,false);A(p.requestData.decision.instruction.includes('先介绍买样返款'));console.log('PASS actual AI request materials D09 and no purchase consent');
}

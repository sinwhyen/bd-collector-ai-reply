'use strict';
const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs'), vm=require('node:vm');
const app=path.resolve(process.argv[2]);
const service=path.join(app,'outputs/service');
const D=require(path.join(service,'decision-layer.js'));
const follow=require(path.join(app,'extension/followup-qualification.js'));
const materials=require(path.join(service,'stage1-materials.js')).createMaterials({root:service});
const context=require(path.join(service,'stage1-context.js'));
const bd=text=>({sender:'bd',text}), creator=text=>({sender:'creator',text});
const chat=[bd('Did you receive our product? Please post a review once you receive it.'),
 creator('I did not receive the product. The courier did not deliver it to my house.'),
 creator('I went out and he never came back.')];
for(const [messages,w] of [[chat,'delivery_support'],[[bd('可以继续拍视频赚佣金'),creator('我没有收到商品，快递员没有送货上门。'),creator('我离家后，他再也没有回来。')],'delivery_support'],
 [[bd('Any questions about the campaign?'),creator('Thank you so much! God bless you!')],'courtesy_reply'],
 [[bd('谢谢'),creator('谢谢。祝你一切顺利！')],'courtesy_reply'],
 [[creator('Salamat po! God bless!')],'courtesy_reply']]){
 const d=D.evaluate({messages,shop:'PH'});assert.equal(d.workflow,w);assert.ok(follow.evaluate(messages,d).skip);
 const m=materials.prepare({modelId:'doubao-seed-2-1-lite-260915',shopCode:'PH',shop:'Bao Daren PH',context:context.prepare(messages)});
 assert.equal(m.decision.workflow,w);assert.equal(m.requestData.standardReplies[0].sourceId,w);
 const good=D.ruleOverride(d).items[0];assert.deepEqual(D.check({...good,local:good.en,decisionFollowed:true},d),[]);
 assert.ok(D.check({en:'Make more videos to earn commission!',zh:'赚佣金'},d).length);
}
for(const msg of ['Thank you, can I request a sample?','Yes, thank you','I still have the bag','I have not received my refund','Thanks, do not message me again']){
 const d=D.evaluate({shop:'PH',messages:[creator(msg)]});
 assert.ok(!['delivery_support','courtesy_reply'].includes(d.workflow),msg);
}
const content=fs.readFileSync(path.join(app,'extension/content.js'),'utf8');
const gate=content.slice(content.indexOf('async function waitForPurchaseQualification'),content.indexOf('  async function prepareStage1Preview'));
async function gateCase({skip=false,cache=false,changed=false,pending=false,expectError=false}){
 const expectCalls=skip||cache?0:1;
 let id='Mary',count=0;
 const env={currentRuleScope:()=>id,qualificationIdentity:()=>({shopId:'1',name:id}),BDC_QUALIFICATION:{key:(s,n)=>s+n},currentDecision:()=>({code:pending?'pending':'not_applicable'}),qualificationFollowup:()=>({skip}),qualificationCurrent:()=>cache,qualificationView:()=>({text:'等待核对'}),qualificationBusy:false,qualificationTick:async()=>{count++;if(changed)id='Lucy';if(!pending)cache=true;},Date};
 const fn=vm.runInNewContext('('+gate+')',env);
 if(expectError)await assert.rejects(fn());else await fn();
 assert.equal(count,expectCalls);
}
(async()=>{
 await gateCase({});await gateCase({skip:true});await gateCase({cache:true});await gateCase({changed:true,expectError:true});await gateCase({pending:true,expectError:true});
 assert.ok(!content.includes('输入结束后查询资质'));
 const auto=content.slice(content.indexOf('await arWaitChat(name);'), content.indexOf('const pick = await arPick(name, archive);'));
 assert.ok(auto.includes('await waitForPurchaseQualification();'));
 console.log('Passed live-package routing, materials, candidate rejection and qualification gate fixtures.');
})().catch(e=>{console.error(e);process.exitCode=1;});

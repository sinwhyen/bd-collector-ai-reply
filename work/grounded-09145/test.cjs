'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const app=path.resolve(process.argv[2]),dir=path.join(app,'outputs/service');
const D=require(path.join(dir,'decision-layer.js')),P=require(path.join(dir,'progress-card.js'));
const G=require(path.join(dir,'reply-grounding.js')),ctx=require(path.join(dir,'stage1-context.js'));
const offer='我们提供买样返款合作，先购买三个商品，视频核验后退款。你愿意吗？';
const q={unitsSold:800,fulfillmentRate:90,videoMax:4000};
const bd=text=>({sender:'bd',text}),cr=text=>({sender:'creator',text});
function evaluate(messages){
 const input={messages,shop:'PH',qualification:q},decision=D.evaluate(input);
 const progress=P.assess({...input,creator:'fixture',decision}).view;
 return D.evaluate({...input,progressCard:progress});
}
assert.equal(evaluate([bd(offer),cr('当然可以。我愿意做。')]).sceneV3.key,'C00');
assert.notEqual(evaluate([bd('我们有漂亮的包，可以合作吗？'),cr('我愿意')]).sceneV3?.key,'C00');
assert.equal(evaluate([cr('你们之前承诺付款后退款，为什么要等？')]).humanReview.code,'ORDER_TERMS_REVIEW');
assert.equal(evaluate([bd('付款后24小时内退款，您愿意吗？'),cr('我愿意')]).humanReview.code,'ORDER_TERMS_REVIEW');
assert.equal(evaluate([bd(offer),cr('我愿意'),bd('等您发视频'),cr('我没收到商品'),cr('快递员没有回来。')]).workflow,'delivery_support');
const shop='PH',modelId='claude-haiku-4-5-20251001';
const service=require(path.join(dir,'stage1-service.js'));
const dataBuilder=require(path.join(dir,'stage1-materials.js')).createMaterials({root:dir});
function prepare(messages){
 const context=ctx.prepare(messages);context.creatorQualification=q;
 return {shopCode:shop,shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',context,modelId};
}
const data=dataBuilder.prepare(prepare([bd(offer),cr('我没有收到商品'),cr('快递员没有回来。')])).requestData;
assert.deepEqual(data.replyTurn.creatorRefs,['M000002','M000003']);
assert.equal(data.replyTurn.sellerRef,'M000001');
const refs={tokens:['STD1'],messages:['M000002']};
const check=(en,focus=data,decision={workflow:'delivery_support'})=>G.check({en},focus,refs,decision).map(i=>i.rule);
assert(check('We have already contacted the courier.').includes('LOGISTICS_EVIDENCE'));
assert(check('We have already sent your refund.').includes('TRANSFER_EVIDENCE'));
assert(check('Your refund has arrived.').includes('REFUND_RECEIPT_EVIDENCE'));
assert(check('Please send your order number.',{...data,replyTurn:{...data.replyTurn,orderNumberProvided:true}}).includes('ALREADY_PROVIDED'));
assert(check('I will refund PHP 600 immediately.').includes('PAYOUT_AMOUNT'));
assert.deepEqual(check("I'll check what happened with the delivery and get back to you."),[]);
const sg=require(path.join(app,'extension/selection-guide.js'));
const steps=sg.plan({links:['111111111111111','222222222222222','333333333333333'],image:{asset:'cart'},version:1},'en');
assert.deepEqual(steps.map(s=>s.type),['text','product','product','product','text','text','text','image']);
assert.match(steps[6].text,/without our prior confirmation/);
assert.throws(()=>sg.plan({links:[]},'en'));
console.log('Verified turn, purchase consent, conflict handoff, logistics, evidence and duplicate-material checks.');
let n=0;
const client=service.createStage1({root:dir,policyReader:()=>({route:{kind:'http-connect',host:'127.0.0.1',port:10900}}),
 clientFactory:async()=>({messages:{create:req=>({withResponse:async()=>{
  const card={local:'Thank you for your kind words!',zh:'谢谢你的祝福！',en:'Thank you for your kind words!',why:'本轮 M000002 致谢，按 STD1 回祝。',risk:'low',decisionFollowed:true};
  const replies=[card,{...card,why:'按 STD1，见上一条 M000001'},{...card,en:'Thank you! We have already sent your refund.'}];
  n++;return {response:{status:200},data:{model:req.model,content:[{type:'text',text:JSON.stringify({analysis:{stage:'复购 / 长期合作'},best:1,handoff:false,reason:'',replies})}],stop_reason:'end_turn'}};
 }})}})});
(async()=>{
 const id={clientId:'grounding-fixture',conversationToken:'turn-fixture',modelId};
 const p=await client.preview({...id,...prepare([bd('Have a lovely weekend!'),cr('Thank you! God bless you!')])});
 assert(p.ok,p.reason);
 const r=await client.reply({...id,manual:true,previewId:p.previewId});assert(r.ok,r.reason);
 assert.equal(r.replies[0].blocked,false,JSON.stringify(r.replies[0].issues));
 for(const [index,code] of [[1,'TURN_REFERENCE'],[2,'TRANSFER_EVIDENCE']]){
  assert(r.replies[index].issues.some(i=>i.rule===code));assert(r.replies[index].workbookRuleBlocked);
 }
 assert.equal(n,1);
 console.log('Verified mixed eligible and blocked candidates through the preview and model reply endpoints.');
})().catch(e=>{console.error(e);process.exitCode=1;});

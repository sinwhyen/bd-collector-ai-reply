'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const dir=path.resolve(process.argv[2]);
const load=name=>require(path.join(dir,name+'.js'));
const V=load('scene-rules-v3'), D=load('decision-layer'), P=load('stage1-context'), R=load('scene-routing-v3'), BF=load('buy-sample-flow');
const b=text=>({sender:'bd',text}), c=text=>({sender:'creator',text});
const passed={unitsSold:700,fulfillmentRate:84,videoMax:3300}, failed={...passed,unitsSold:100};
let checks=0;
function pick(shop,rows,qual=passed){return D.evaluate({shop,messages:rows,qualification:qual});}
function key(shop,rows,expect,qual=passed){
 const d=pick(shop,rows,qual);
 assert.equal(d.sceneV3?.key,expect,JSON.stringify([shop,rows,d.label,d.code,d.sceneV3,d.flow]));
 const entries=D.ruleOverride(d)?.items||[];assert.ok(entries.length);
 assert.ok(entries[0].en);assert.ok(entries[0].text);checks++;
 const errors=D.check({decisionFollowed:true,en:entries[0].en,local:entries[0].text,zh:entries[0].zh},d);
 assert.deepEqual(errors,[],JSON.stringify([shop,expect,entries[0].en,errors]));checks++;
 return d;
}
for(const shop of V.shops){
 const intro=b(V.scene(shop,'B01').en);
 key(shop,[b('Are you interested in our commission program?'),c('How do I sign up?')],'H03');
 key(shop,[c('[商品卡]')],'D09');
 key(shop,[c('[商品卡]')],'A01',failed);
 key(shop,[intro,c('I have no money to buy the sample.')],'B03');
 key(shop,[intro,c('How many videos do I need?')],'D02');
 key(shop,[intro,c('Can I get a refund after receiving the products?')],'D10');
 key(shop,[intro,c('Yes, I agree')],'C00');
 const paid=[intro,c('I already paid.')];
 key(shop,paid,'C03');
 const complete=key(shop,[...paid,b('Please send your order screenshot.'),c('Order ID: 1234567801234567890'),c('[图片]')],'C03');
 assert.equal(complete.sceneV3.orderComplete,true);
 assert.equal(complete.sceneV3.payoutComplete,false);
 const confirmation=pick(shop,[intro,c('I received my refund.')]);assert.equal(confirmation.sceneV3?.key,'POST_REFUND',shop+JSON.stringify(confirmation));checks++;
 const none=pick(shop,[intro,c('I have not received my refund.')]);assert.notEqual(none.sceneV3?.key,'POST_REFUND');checks++;
 for(const language of ['en','local']){const a=b(V.scene(shop,'B01')[language]); assert.equal(BF.detect([a,c('Yes')]).agreed,true);checks++;}
}
const raw=[b('Please share payout details.'),c('My GCash number: 09123456789\nAccount holder: PLACEHOLDER Z\nOrder ID: 1234567890123456789')];
const safe=P.verify(P.prepare(raw));assert.doesNotMatch(JSON.stringify(safe),/09123456789|PLACEHOLDER Z|1234567890123456789/);
assert.equal(safe.recent[1].payoutComplete,true);assert.equal(safe.recent[1].orderIdProvided,true);
assert.equal(load('scene-evidence-v3').flags(c('I paid by GCash. Order ID: 1234567890123456789')).payoutComplete,false);
assert.equal(R.obsolete({en:'We refund within 24 hours after we review the three videos.'}),false);
assert.equal(R.obsolete({en:'Leave a positive review and we will pay a reward.'}),true);
assert.equal(R.obsolete({en:'You do not need to leave a positive review to get a refund.'}),false);
assert.equal(pick('PH_GLASSES',[c('[商品卡]')]).sceneV3,undefined);
console.log(checks+' decision, card, language, and consent checks plus privacy and eligibility fixtures passed');

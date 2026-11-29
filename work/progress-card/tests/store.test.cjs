'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const storeModule = require('../extension/progress-store.js');
const core = require('../shared/progress-card.js');
function setup() {
  const persisted = {};
  const storage = {
    async get(keys) {
      return structuredClone(Object.fromEntries([].concat(keys).filter(k=>k in persisted).map(k=>[k,persisted[k]])));
    },
    async set(items) { Object.assign(persisted,structuredClone(items)); }
  };
  return {store:storeModule.create(storage,core),storage,persisted};
}
const sender={tab:{id:1},url:'https://seller.tiktokshopglobalselling.com/affiliate/im?shop_region=PH&shop_id=123',frameId:0};
const value={shop:'PH',creator:'example_creator',messages:[
  {sender:'bd',text:'You can buy three products with a coupon, and we will refund your sample purchase after your videos.'},
  {sender:'creator',text:'I agree to buy the samples.'}
]};
const assess=(s,input=value,from=sender)=>s.handle('BD_PROGRESS_ASSESS',input,from);
const correct=(s,prior,over={})=>s.handle('BD_PROGRESS_CORRECT',{...value,expectedRevision:prior.revision,expectedScopeToken:prior.scopeToken,
  expectedRound:prior.round,stage:'picking',note:'测试线下核实',...over},sender);

test('only one conflicting correction commits, durable evidence and examples survive worker restart',async()=>{
  const {store,persisted,storage}=setup();
  const {view:first}=await assess(store);
  const repeat=await assess(store);
  assert.deepEqual(repeat.view,first);
  const winners=await Promise.all([correct(store,first),correct(store,first,{stage:'cart'})]);
  const winner=winners.find(v=>v.ok).view;
  assert.equal(winners.filter(v=>v.ok).length,1);
  assert.equal(winners.find(v=>!v.ok).code,'PROGRESS_CHANGED');
  assert.equal((await store.forAI(first,'PH',sender)).ok,false);
  const payload=await store.forAI(winner,'PH',sender);
  assert.deepEqual(Object.keys(payload.card).sort(),['manual','origin','round','shop','stage']);
  assert.ok(!JSON.stringify(payload).includes('测试线下核实'));
  const nextStore=storeModule.create(storage,core);
  assert.deepEqual((await assess(nextStore)).view,winner);
  assert.equal(Object.keys(persisted).filter(k=>k.startsWith('bdProgressChange:')).length,1);
  assert.ok(!JSON.stringify(persisted).includes(value.messages[1].text));
  assert.ok(!JSON.stringify(persisted).includes('example_creator'));
  const round=await correct(nextStore,winner,{newRound:true,stage:'unconfirmed'});
  assert.ok(round.ok);assert.ok(round.view.round>winner.round);
  assert.ok(!(await nextStore.forAI(winner,'PH',sender)).ok);
});
test('separate stores, creators, profiles and stale versions cannot share a record',async()=>{
  const {store}=setup();
  const {view}=await assess(store);
  const otherSender={...sender,url:sender.url.replace('123','987')};
  assert.notEqual((await assess(store,value,otherSender)).view.scopeToken,view.scopeToken);
  assert.ok(!(await store.forAI(view,'PH',otherSender)).ok);
  assert.ok(!(await store.forAI(view,'VN',sender)).ok);
  const otherCreator={...value,creator:'second_user'};
  assert.notEqual((await assess(store,otherCreator)).view.scopeToken,view.scopeToken);
  assert.equal((await correct(store,view,{creator:'second_user'})).ok,false);
  assert.ok(!(await assess(store,value,{...sender,url:'https://example.org/affiliate/im'})).ok);
  assert.ok(!(await assess(store,value,{...sender,frameId:1})).ok);
  assert.ok(!(await assess(store,{...value,shop:'VN'})).ok);
});

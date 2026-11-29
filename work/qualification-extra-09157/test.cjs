'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(process.argv[2]);
const load = (folder, name) => require(path.join(root, folder, name));
const Q = load('extension','creator-qualification');
const serviceContext = load('outputs/service','stage1-context');
const chats = [
  [{sender:'creator',text:'Hi po!'}],
  [{sender:'bd',text:'Can we collaborate?'},{sender:'creator',text:'Hi po!'}]
];
const samples = [
  [300,80,101,[],true], [300,80,100,[1001,1001,1001],true],
  [300,80,10,[1994,820,762],false], [300,80,100,[3000,4000,1000],false],
  [300,80,null,[1200,1300],false], [300,80,null,[1200,null,1500,1800],false],
  [299,95,1000,[2000,2000,2000],false], [301,79.99,1000,[2000,2000,2000],false],
  [450,null,1000,[2000,2000,2000],false], [500,null,null,[],true],
  [500,60,0,[1000],true]
];
for(const [unitsSold,fulfillmentRate,profileAverageViews,videoViews,pass] of samples){
  const raw={unitsSold,fulfillmentRate,profileAverageViews,videoViews};
  const result=Q.evaluate(raw);
  assert.equal(result.status,pass?'pass':'fail',JSON.stringify(raw));
  const payload=Q.payload(raw);
  for(const [i,messages] of chats.entries()){
    const checked=serviceContext.verify({...serviceContext.prepare(messages),creatorQualification:payload});
    for(const [folder,rows,q] of [['extension',messages,payload],['outputs/service',checked.recent,checked.creatorQualification]]){
      const d=load(folder,'decision-layer').evaluate({shop:'PH',qualification:q,messages:rows});
      assert.equal(d.qualification.status,result.status);
      assert.equal(d.sceneV3.key, pass?['D09','A04'][i]:'A01');
    }
  }
}
const previous={unitsSold:300,fulfillmentRate:80,videoViews:[1994,820,762],readerVersion:103,queriedAt:Date.now()};
assert.equal(Q.fresh(previous),false);
assert.equal(Q.fresh({...previous,readerVersion:157}),true);
assert.equal(Q.fresh({...previous,unitsSold:500}),true);
console.log('Verified both play-count paths, strict boundaries, cache migration and original qualification/routing.');

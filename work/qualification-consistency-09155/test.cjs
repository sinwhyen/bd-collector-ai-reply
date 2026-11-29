'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(process.argv[2]);
const messages = [
  {sender:'bd', text:'We have some beautiful bags that would be perfect for you. I’d like to invite you to provide an honest review—completely free of charge. Looking forward to hearing from you!'},
  {sender:'creator', text:'Can i request a free sample?'}
];
const cases = [
  [{minUnits:1000}, 800, 99, [50000], 'fail'],
  [{minRate:90}, 800, 75, [50000], 'fail'],
  [{minViews:5000}, 800, 99, [4000], 'fail'],
  [{videoMode:'average'}, 800, 99, [1500,100], 'fail'],
  [{videoMode:'min'}, 800, 99, [1800,100], 'fail'],
  [{minUnits:300,minRate:50,minViews:500}, 350, 55, [600], 'pass'],
  [{minUnits:800}, 800, null, [], 'pass'],
  [{minUnits:801}, 800, null, [], 'fail'],
  [{}, null, 99, [1500], 'manual']
];
for (const folder of ['extension','outputs/service']) {
  const load = name => require(path.join(root,folder,name));
  const D=load('decision-layer'), Q=load('creator-qualification'), C=load('stage1-context');
  for (const [config,unitsSold,fulfillmentRate,videoViews,status] of cases) {
    const raw={unitsSold,fulfillmentRate,videoViews};
    const ctx=C.prepare(messages);
    ctx.creatorQualification=Q.payload(raw,config);
    const verified=C.verify(ctx);
    assert.equal(Q.evaluate(raw,config).status,status);
    for (const [rows,q] of [[messages,ctx.creatorQualification],[verified.recent,verified.creatorQualification]]) {
      const d=D.evaluate({shop:'PH',messages:rows,qualification:q});
      assert.equal(d.qualification.status,status);
      assert.equal(d.needsPurchaseQualification,true);
      assert.equal(d.sceneV3?.key,({pass:'A04',fail:'A01'})[status]);
      if (status==='manual') assert.equal(d.code,'pending');
    }
    if (folder==='outputs/service' && status==='fail') {
      const M=load('stage1-materials').createMaterials({root:path.join(root,folder)});
      const {requestData}=M.prepare({context:ctx,shopCode:'PH',shop:'Bao Daren PH',category:'箱包',shopRegion:'PH',modelId:'claude-haiku-4-5-20251001'});
      assert.equal(requestData.decisionPolicy.scenario,'A01');
      assert.match(requestData.standardReplies[0].sourceId,/A01/);
    }
  }
}
console.log('Verified screenshot conversation with custom sales, fulfillment, video thresholds and missing data, in browser and service.');

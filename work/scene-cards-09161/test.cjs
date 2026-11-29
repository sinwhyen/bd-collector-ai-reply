'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(process.argv[2]);
const ext=name=>require(path.join(root,'extension',name));
const service=name=>require(path.join(root,'outputs/service',name));
const ctx=ext('stage1-context'),rules=ext('scene-rules-v3'),intent=ext('creator-intent');
const materials=service('stage1-materials').createMaterials({root:path.join(root,'outputs/service')});
const creator=text=>({sender:'creator',text}),seller=text=>({sender:'bd',text});
const code='#'+'A1/b3+'.repeat(10)+'=';
const video='https://vt.tiktok.com/ZSpBvQJcP/';
const product='https://shop.tiktok.com/view/product/1234567890123456789';
const card='免费样品\n10.13_87\nID:7712369315141617414 ID:7712369315141617414\n4 个商品\n₱12.45 ₱16.95 ₱6.9 ₱13.45';
const history=[seller("Hi, we're a handbag retailer. We offer free samples and would like to discuss a partnership with you. Are you interested?"),seller('We remain optimistic about your account and look forward to the possibility of working together.')];
const ship='Hello po, thank you for reaching out! Happy to work with you. May I ask if do you plan to send samples?';
function check(shop,rows,units,key){
 const qualification=units==null?null:{unitsSold:units};
 const context=ctx.prepare(rows);context.creatorQualification=qualification;
 assert.ok(!JSON.stringify(context.recent).includes(code));
 for(const [engine,messages] of [[ext('decision-layer'),rows],[service('decision-layer'),service('stage1-context').verify(context).recent]]){
  const d=engine.evaluate({shop,messages,qualification});
  assert.equal(d.sceneV3?.key,key,[shop,units,rows.at(-1).text,d.workflow,d.code].join(' '));
  if(!key){assert.equal(d.code,'pending');continue;}
  const entry=engine.ruleOverride(d).items[0];
  assert.equal(entry.scenario,key);assert.ok(entry.en&&entry.zh&&entry.text);
  assert.deepEqual(ext('scene-routing-v3').check({...entry,local:entry.text},d),[]);
 }
 if(shop==='PH' && key){
  const info=materials.prepare({context,shopCode:shop,shop:'Bao Daren PH',category:'箱包',shopRegion:'PH',modelId:'claude-haiku-4-5-20251001'});
  assert.equal(info.requestData.decisionPolicy.scenario,key);
  assert.ok(info.requestData.standardReplies[0].sourceId.includes(key));
 }
}
for(const shop of rules.shops){
 for(const input of [code,video,'Can you help promote my video?'])check(shop,[seller('Would you like to join this commission campaign?'),creator(input)],null,'E04');
 for(const units of [800,0,null]){
  for(const input of [product,card])check(shop,[creator(input)],units,units===null?undefined:units?'A05':'A01');
  check(shop,[...history,creator(ship)],units,units===null?undefined:units?'A06':'A01');
 }
}
assert.equal(intent.videoAsset(creator(product)),'');
assert.equal(intent.productOnly(creator(video)),false);
assert.equal(intent.videoAsset(creator('#fashion')),'');
for(const rows of [[creator(product),seller('Thanks!')],[seller('Your free sample has been shipped.'),creator(product)],[...history,creator('I do not want you to send me samples.')]]){
 const d=ext('decision-layer').evaluate({shop:'PH',messages:rows,qualification:{unitsSold:800}});
 assert.ok(!['A05','A06','E04'].includes(d.sceneV3?.key));
}
console.log('Verified raw and redacted routes across six shops, current workbook cards, and service previews.');

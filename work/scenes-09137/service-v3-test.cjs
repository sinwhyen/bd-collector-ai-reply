'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const service = path.resolve(process.argv[2]);
const root = fs.mkdtempSync(path.join(os.tmpdir(),'bd-workbook-v3-test-'));
process.env.BD_ENV_DIR = root;
process.env.ARK_API_KEY = 'fixture-only';
process.env.LOCALAPPDATA = root;
const Stage = require(path.join(service,'stage1-service.js'));
const context = require(path.join(service,'stage1-context.js'));
const workbooks = require(path.join(service,'stage1-workbook.js'));
const V3 = require(path.join(service,'scene-rules-v3.js'));
const shops = require(path.join(service,'ai-config.json')).shops;
const cases = {
  H03: [['bd','Would you like to join our commission plan?'], ['creator','How can I join the commission program?']],
  B03: [['bd','You can buy the samples first and we will refund the cost.'],['creator','I cannot afford it, I have no budget.']],
  D02: [['bd','You can buy the samples first and we will refund after you post the videos.'],['creator','I paid for my order.'],['creator','How many videos do I need to make?']],
  C03: [['bd','You can buy the samples first and we will refund after you post the videos.'],['creator','I paid for the order.']],
  B01: [['creator','I want a free sample of this product.']]
};
let modelCalls = 0;
let candidate;
function input(shopCode, messages, modelId='doubao-seed-2-1-lite-260915') {
  const shop = shops[shopCode];
  const chat = context.prepare(messages.map(([sender,text])=>({sender,text})));
  chat.creatorQualification = {result:'pass',unitsSold:5000,fulfillmentRate:95,videoMax:8000};
  return {modelId,shopCode,shop:shop.names[0],shopRegion:shop.region,category:shop.category,
    context:chat,clientId:'v3-'+shopCode,conversationToken:'fixture'};
}

async function run() {
  for(const n of ['reply-lib.js','gateway-smoke-proof.json','human-test-manuals.json']) fs.copyFileSync(path.join(service,n),path.join(root,n));
  fs.symlinkSync(path.join(service,'local-knowledge'),path.join(root,'local-knowledge'),'junction');
  fs.writeFileSync(path.join(root,'stage1-settings.json'),JSON.stringify({enabled:true,killSwitch:false,reviewFilter:false}));
  const app=Stage.createStage1({root,arkFetch:async(_,opts)=>{
    modelCalls++;
    const body=JSON.parse(opts.body);
    const c={...candidate,why:'依据 STD1',risk:'low',decisionFollowed:true};
    return new Response(JSON.stringify({id:'fixture',model:body.model,choices:[{finish_reason:'stop',message:{
      content:JSON.stringify({analysis:{stage:'介绍合作'},replies:[c,c,c],best:1,handoff:false,reason:''})
    }}]}));
  }});
  let previews=0;
  for(const shop of Object.keys(shops)){
    for (const [key,rows] of Object.entries(cases)){
      const x=input(shop,rows);
      if(key==='B01')x.context.decisionOverride='buy_sample_refund';
      const p=await app.preview(x);
      assert.ok(p.ok,shop+key+' '+p.reason);
      assert.equal(p.materialSummary.decision.sceneV3?.key,key,shop+' '+key);
      const [sys,user]=p.inputPreview.messages;
      assert.doesNotMatch(sys.content,/qq,1|提交退款申请后24小时|不要索要GCash|不能说3条视频/);
      const s=JSON.parse(user.content.split('<bd_reference_data>\n')[1].split('\n</bd_reference_data>')[0]);
      assert.equal(s.currentPolicy.terms,V3.policy(shop));
      assert.equal(s.currentPolicy.scope,shop);
      assert.equal(s.scenarioLibrary.version,'v3');
      assert.equal(s.scenarioLibrary.matched.key,key);
      assert.equal(s.cases.length+s.library.length,0);
      assert.equal(s.manual,null);
      assert.equal(s.standardReplies.length,1);
      const std=s.standardReplies[0];
      assert.equal(std.quote,V3.scene(shop,key,p.materialSummary.decision.sceneV3).en);
      candidate={en:std.quote,local:std.local,zh:std.meaningZh};
      const r=await app.reply({...x,manual:true,previewId:p.previewId});
      assert.ok(r.ok,r.reason);assert.equal(r.replies.length,3);
      assert.equal(r.replies[0].blocked,false,shop+' '+key+' '+JSON.stringify(r.replies[0].issues));
      assert.equal(r.analysis.scenario,key);
      previews++;
    }
  }
  const paidOrder = [...cases.C03,['creator','Order ID: 1234567890123456789'],['creator','Here is the payment screenshot.']];
  const details = ['creator','GCash: 09123456789\nName: Taylor Fixture'];
  for (const [rows,key,complete,asks] of [
    [paidOrder,'C03',false,/GCash or Maya/],
    [[...paidOrder,details],'C04',true,/information you’ve already shared/]
  ]) {
    const p=await app.preview(input('PH',rows));
    assert.ok(p.ok,p.reason);
    assert.doesNotMatch(JSON.stringify(p.inputPreview),/1234567890123456789|09123456789|Taylor Fixture/);
    const state=p.materialSummary.decision.sceneV3;
    assert.equal(state.key,key);
    assert.equal(state.orderComplete,true);
    assert.equal(state.payoutComplete,complete);
    const data=JSON.parse(p.inputPreview.messages[1].content.split('<bd_reference_data>\n')[1].split('\n</bd_reference_data>')[0]);
    assert.match(data.standardReplies[0].quote,asks);
    assert.doesNotMatch(data.standardReplies[0].quote, /please (?:send|share) (?:your |the |a |an )?(?:order|payment screenshot)/i);
  }
  const invalid=input('PH',cases.B01);
  const wrongShop=await app.preview({...invalid,shop:'Bao Daren TH'});
  assert.equal(wrongShop.code,'AI_SHOP_UNKNOWN');
  const badOffers=[
    [cases.B01,'Write us a five-star review and we will refund your sample.'],
    [cases.H03,'You need to register each month yourself.'],
    [cases.D02,'After payment we will refund within 24 hours, just film nine videos.']
  ];
  for(const [messages,bad] of badOffers){
    const x=input('PH',messages),p=await app.preview(x);
    assert.ok(p.ok,p.reason);candidate={en:bad,local:bad,zh:bad};
    const r=await app.reply({...x,manual:true,previewId:p.previewId});
    assert.equal(r.replies[0].workbookRuleBlocked,true,bad+JSON.stringify(r.replies[0].issues));
  }
  for(const s of [
    'After we review your videos, we will refund the full amount within 24 hours.',
    'Your refund does not depend on a product review.'
  ])assert.equal(workbooks.offersReviewReward(s),false,s);
  const localConflicts = [
    ['PH','B03','zh','三件商品用券后合计约100泰铢。','V3_COUPON_MARKET'],
    ['TH','B03','local','The three products are about THB 300 after the coupon.','V3_COUPON_MARKET'],
    ['PH','C03','zh','本店可以通过银行转账退款。','V3_PAYOUT_CHANNEL'],
    ['TH','C03','local','Please send your GCash details.','V3_PAYOUT_CHANNEL'],
    ['PH','H03','zh','我已经帮您报名了。','V3_REGISTRATION_UNCONFIRMED'],
    ['PH','D02','zh','付款后24小时内退款。','V3_PAYMENT_REFUND_CLOCK'],
    ['TH','C03','local','We have already refunded your payment.','V3_REFUND_UNCONFIRMED']
  ];
  for (const [shop,key,field,bad,expected] of localConflicts) {
    const x=input(shop,cases[key]);
    const p=await app.preview(x);
    assert.ok(p.ok,p.reason);
    const d=p.materialSummary.decision;
    const standard=V3.scene(shop,key,d.sceneV3);
    candidate={en:standard.en,local:standard.local,zh:standard.zh,[field]:bad};
    const r=await app.reply({...x,manual:true,previewId:p.previewId});
    assert.ok(r.ok,r.reason);
    assert.ok(r.replies[0].decisionIssues.includes(expected),bad+' '+JSON.stringify(r.replies[0].decisionIssues));
    assert.equal(r.replies[0].workbookRuleBlocked,true);
  }
  for (const shop of Object.keys(shops)) {
    for (const key of ['POST_REFUND','C03','D01','E01','B03']) {
      const standard=V3.scene(shop,key,{paymentConfirmed:true});
      assert.ok(standard);
      for(const lang of ['en','zh','local'])assert.equal(workbooks.conflict(standard[lang],{shop,sceneV3:{key}}),null,shop+' '+key+' '+lang);
    }
  }
  assert.equal(modelCalls,previews+badOffers.length+localConflicts.length);

  console.log('通过六店 '+previews+' 组真实预览→模拟方舟返回，以及错误店铺及10种冲突话术拦截；每次生成仅调用一次模拟模型。');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));

'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const source = path.resolve(process.argv[2]);
const ext = path.join(source,'extension');
const service = path.join(source,'outputs/service');
const D = require(path.join(ext,'decision-layer'));
const P = require(path.join(ext,'progress-card'));
const V = require(path.join(ext,'scene-rules-v3'));
const C = require(path.join(service,'stage1-context'));
const shops = require(path.join(service,'ai-config.json')).shops;
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'bd-card-stage-test-'));
process.env.BD_ENV_DIR = dir;
process.env.LOCALAPPDATA = dir;
process.env.ARK_API_KEY = 'unused-test-fixture';
const Stage = require(path.join(service,'stage1-service'));
const pass = {result:'pass',unitsSold:5000,fulfillmentRate:95,videoMax:8000};
const b = text=>({sender:'bd',text});
const c = text=>({sender:'creator',text});
const shop = 'PH', creator = 'test-creator';
const offer = b(V.scene(shop,'B01').en);
const interruption = [offer,c('When will I get my money back?'),b('Within 24 hours after we verify all three video links.'),c('I agree to buy the samples.')];
function read(messages, card, other={}) {
  return D.evaluate({shop,qualification:pass,messages,progressCard:card,...other});
}
const card = (stage,other={})=>({stage,shop,round:1,origin:'manual',...other});
function material(preview) {
  assert.ok(preview.ok,preview.reason);
  const user=preview.inputPreview.messages[1].content;
  return JSON.parse(user.split('<bd_reference_data>\n')[1].split('\n</bd_reference_data>')[0]);
}
async function run(){
  for(const name of ['reply-lib.js','human-test-manuals.json','gateway-smoke-proof.json'])fs.copyFileSync(path.join(service,name),path.join(dir,name));
  fs.symlinkSync(path.join(service,'local-knowledge'),path.join(dir,'local-knowledge'),'junction');
  fs.writeFileSync(path.join(dir,'stage1-settings.json'),JSON.stringify({enabled:true,killSwitch:false,reviewFilter:false}));
  let requests=0,expected;
  const app=Stage.createStage1({root:dir,arkFetch:async(_,options)=>{
    requests++;
    assert.ok(expected,'Unexpected upstream request');
    const candidate={...expected,why:'依据 STD1',risk:'low',decisionFollowed:true};
    const model=JSON.parse(options.body).model;
    return new Response(JSON.stringify({id:'fixture',model,choices:[{finish_reason:'stop',message:{content:JSON.stringify({
      replies:[candidate,candidate,candidate],best:1,analysis:{stage:'寄样'},handoff:false,reason:''
    })}}]}));
  }});
  function input(messages,progressCard,shopCode=shop) {
    const ctx=C.prepare(messages);ctx.creatorQualification=pass;
    const data=shops[shopCode];
    return {modelId:'doubao-seed-2-1-lite-260915',shopCode,shop:data.names[0],shopRegion:data.region,category:data.category,
      context:ctx,clientId:'progress-test-'+shopCode,conversationToken:'fixture',progressCard};
  }
  const preview=(...args)=>app.preview(input(...args));
  const base=read(interruption);
  const view=P.assess({messages:interruption,shop,creator,decision:base}).view;
  assert.equal(view.stage,'agreed');
  assert.equal(read(interruption,view).sceneV3.key,'C00');
  const agreed=material(await preview(interruption,{...view,note:'PRIVATE_NOTE',basis:'PRIVATE_BASIS',next:'PRIVATE_OTHER'}));
  assert.deepEqual(Object.keys(agreed.purchaseProgress).sort(),['label','next','origin','round','stage']);
  assert.equal(agreed.purchaseProgress.stage,'agreed');
  assert.equal(agreed.scenarioLibrary.matched.key,'C00');
  assert.match(agreed.standardReplies[0].quote,/send you our shop.s selection link/i);
  assert.doesNotMatch(JSON.stringify(agreed),/PRIVATE_|https?:\/\//);
  const pickingRows=[...interruption,b('Here is the selection link: https://example.invalid/items'),c('OK')];
  const picking=P.assess({messages:pickingRows,shop,creator}).view;
  assert.equal(picking.stage,'picking');
  const d=read(pickingRows,picking), template=D.ruleOverride(d).items[0];
  assert.match(template.en,/cart.{0,55}screenshot/);
  assert.doesNotMatch(template.en,/send you.*link|add three products/i);
  const pickData=material(await preview(pickingRows,picking));
  assert.equal(pickData.standardReplies[0].quote,template.en);
  assert.notEqual(pickData.standardReplies[0].quote,agreed.standardReplies[0].quote);
  assert.deepEqual(D.check({en:'I will send you the selection link again.'},d),['PROGRESS_LINK_ALREADY_SENT']);
  for(const [stage,key,match] of [
    ['cart','C01',/request the coupon/],['coupon','C02',/checkout total/],['price_confirmed','C03',/you can place the order/],
    ['paid_reported','C03',/letting me know/],['materials','C04',/when the parcel arrives/],
    ['delivered','D03',/one video for each/],['videos_reported','REFUND_REVIEW',/links you.ve already shared/],
    ['refund_due','E01',/within 24 hours/],['refunded','POST_REFUND',/commission/]
  ]){
    const decision=read(interruption,card(stage)),rule=D.ruleOverride(decision);
    assert.equal(decision.sceneV3?.key,key,stage);
    assert.match(rule.items[0].en,match,stage);
    assert.deepEqual(D.check({decisionFollowed:true,en:rule.items[0].en,zh:rule.items[0].zh,local:rule.items[0].text},decision),[],stage);
    const shown=material(await preview(interruption,card(stage)));
    assert.equal(shown.scenarioLibrary.matched.key,key,stage);
    assert.equal(shown.standardReplies[0].quote,rule.items[0].en,stage);
  }
  for(const stage of ['closed','price_review','unconfirmed']){
    assert.equal(read(interruption,card(stage)).humanReview.code,'PROGRESS_HOLD');
    assert.deepEqual(D.ruleOverride(read(interruption,card(stage))).items,[]);
    assert.equal((await preview(interruption,card(stage))).code,'HUMAN_PROGRESS_HOLD');
  }
  for(const bad of [card('cart',{shop:'VN'}),card('made-up'),card('materials',{origin:'auto'}),card('price_confirmed',{origin:'learned'}),card('delivered',{origin:'learned'}),card('cart',{round:-1})]){
    const d=read(interruption,bad);
    assert.equal(d.sceneV3.key,base.sceneV3.key);
    assert.equal(d.progressCard,undefined);
  }
  const question=read(interruption.slice(0,2),card('picking'));
  assert.equal(question.sceneV3.key,'D10');
  assert.equal(read([c('When will I get my money back?')],card('picking')).sceneV3.key,'D10');
  assert.equal(read([offer,c('I agree to buy the samples. When will you refund me?')],card('agreed')).sceneV3.key,'D10');
  for(const abrupt of ['Please stop contacting me.','My bag is damaged.','How do I track the parcel?']){
    assert.equal(read([c(abrupt)],card('picking')).humanReview.code,'PROGRESS_HOLD');
  }
  const dispute=read([offer,c('I have not yet received my refund')],card('agreed'));
  assert.equal(dispute.humanReview.required,true);
  const objection=read([offer,c('I cannot afford it, I have no budget.')],card('agreed'));
  assert.match(objection.sceneV3.key,/^B0[345]$/);
  const rejection=read(interruption,card('cart'),{override:'reject_qualification'});
  assert.equal(rejection.sceneV3.key,'A01');
  assert.equal(rejection.progressCard,undefined);
  const enrolled=read([b('Would you like to join our commission plan?'),c('How can I join the commission program?')],card('cart'));
  assert.equal(enrolled.sceneV3.key,'H03');
  const paid=read([offer,c('I paid for my order.')],card('picking'));
  assert.equal(paid.sceneV3.key,'C03');
  assert.equal(requests,0);
  for(const market of Object.keys(shops)){
    for(const progress of [view,picking,card('price_confirmed'),card('materials')]){
      const params=input(interruption,{...progress,shop:market},market);
      const preview=await app.preview(params);
      const std=material(preview).standardReplies[0];
      expected={en:std.quote,local:std.local,zh:std.meaningZh};
      const result=await app.reply({...params,manual:true,previewId:preview.previewId});
      assert.ok(result.ok,result.reason);
      assert.equal(result.replies[0].blocked,false,JSON.stringify(result.replies[0].issues));
    }
  }
  assert.equal(requests,Object.keys(shops).length*4);
}
run().then(()=>console.log('Progress scenarios, corrections, guards, local rules and actual Stage1 previews passed.'))
  .catch(e=>{console.error(e);process.exitCode=1;})
  .finally(()=>fs.rmSync(dir,{force:true,recursive:true}));

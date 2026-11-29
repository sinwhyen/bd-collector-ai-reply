'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ext = path.join(__dirname, 'extension');
const base = path.resolve(__dirname, '../../outputs/BD监控-0.9.127');
const staging = fs.mkdtempSync(path.join(os.tmpdir(),'bd-134-test-'));
try {
  for (const item of fs.readdirSync(base)) {
    if (!item.endsWith('.js') && !['ai-config.json'].includes(item)) continue;
    fs.symlinkSync(path.join(base,item),path.join(staging,item));
  }
  for (const [dir,names] of [[ext,['decision-layer.js','creator-intent.js','stage1-context.js']], [path.join(__dirname,'service'),['stage1-materials.js']]]) {
    for (const name of names) {
      const target=path.join(staging,name);
      if(fs.existsSync(target)) fs.unlinkSync(target);
      fs.copyFileSync(path.join(dir,name),target);
    }
  }
  const context=require(path.join(ext,'stage1-context.js'));
  const decision=require(path.join(ext,'decision-layer.js'));
  const intent=require(path.join(ext,'creator-intent.js'));
  const materials=require(path.join(staging,'stage1-materials.js')).createMaterials({root:base});
  const pass={unitsSold:500,fulfillmentRate:60,videoMax:1000}, fail={...pass,unitsSold:499};
  const bd=text=>({sender:'bd',text}), cr=(text,meta={})=>({sender:'creator',text,...meta});
  const card=cr('免费样品申请\n待审核\n免费样品\nRed\n₱417.17\n赚 ₱20.86\n拒绝\n同意',{sampleApplication:true});
  const link=cr('https://www.tiktok.com/view/product/1234567');
  const offers=bd('You buy the item first. Once you meet the video requirements, you can apply for a refund.');
  function preview(rows,qual=pass,shop='PH',modelId) {
    const c=context.prepare(rows);
    c.creatorQualification=qual;
    const d=decision.evaluate({shop,messages:rows,qualification:qual});
    const result=materials.prepare({shopCode:shop,shop,shopRegion:shop,category:'手袋',context:c,modelId});
    assert.equal(d.code,result.decision.code);
    assert.equal(d.workflow,result.decision.workflow);
    return result;
  }
  assert(intent.applicationCard(card.text));
  assert(!intent.applicationCard('我要申请免费样品'));
  const one=[bd('你还留着我之前寄给你的免费样品吗？'),cr('是的'),bd('亲爱的，您是否有兴趣参与我们的佣金计划？'),cr('我该如何获得它')];
  for (const m of [undefined,'doubao-seed-2-1-lite-260915']) {
    const p=preview(one,null,'PH',m);
    assert(p.decision.campaignContext.commissionEnrollment);
    assert.match(p.requestData.standardReplies[0].quote,/register you/);
    assert.match(p.requestData.standardReplies[0].quote,/double-commission promotion every month/);
    assert.doesNotMatch(JSON.stringify(p.request),/每月需重新注册/);
  }
  for(const input of [[link],[card],[bd('Would you like to join the campaign?'),card],[cr('Cool title',{productOnly:true})]]) {
    for (const shop of ['PH','PH_SWIM','TH','TH_SWIM','MY','VN']) {
      assert.equal(preview(input,pass,shop).decision.code,'buy_sample_refund');
      assert.equal(preview(input,fail,shop).decision.code,'reject_qualification');
      assert.throws(()=>preview(input,null,shop),e=>e.code==='DECISION_PENDING');
    }
  }
  for (const refusal of ["No thanks","I only accept free samples","I don’t want to pay upfront","我只接受免费寄样","我没钱","I think this might be a scam"]) {
    const p=preview([offers,cr(refusal)]);
    assert.equal(p.decision.workflow,'payment_objection_b05');
    const again=preview([offers,cr(refusal),bd(p.requestData.standardReplies[0].quote),cr('No thanks')]);
    assert.equal(again.decision.workflow,'payment_objection_b05');
    assert.notEqual(p.requestData.standardReplies[0].quote,again.requestData.standardReplies[0].quote);
    assert.equal(preview([offers,cr(refusal)],fail).decision.code,'reject_qualification');
  }
  const globalPrompt=preview([offers,cr('Could you explain the collaboration?')]);
  assert.match(JSON.stringify(globalPrompt.request),/全局买样返款规则/);
  assert.doesNotMatch(JSON.stringify(preview([link],fail).request),/全局买样返款规则/);
  for(const event of ['We have shipped your sample.','We already refunded you.','我之前寄给你的免费样品还在吗？','已收到退款']) {
    assert.notEqual(decision.evaluate({shop:'PH',messages:[bd(event),offers,cr('I cannot pay upfront')],qualification:pass}).workflow,'payment_objection_b05');
  }
  const other=(arr)=>decision.evaluate({shop:'PH',messages:arr,qualification:pass});
  assert.notEqual(other([bd('Do you want to join the commission program?'),cr('No thanks')]).workflow,'payment_objection_b05');
  assert(!other([bd('Do you want to join the commission program?'),cr('How can I get my refund?')]).campaignContext?.commissionEnrollment);
  assert.notEqual(other([cr('https://www.tiktok.com/@test/video/123')]).workflow,'product_application');
  assert.notEqual(other([bd('This is the product https://www.tiktok.com/view/product/123')]).workflow,'product_application');
  console.log('Passed decision, redacted-context and real model-preview regressions for both screenshots, six shops, objections and fulfilled orders.');
} finally {fs.rmSync(staging,{recursive:true,force:true});}

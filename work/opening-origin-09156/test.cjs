'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const ext = path.join(path.resolve(process.argv[2]), 'extension');
const decision = require(path.join(ext,'decision-layer.js'));
const scenes = require(path.join(ext,'scene-rules-v3.js'));
const source = fs.readFileSync(path.join(ext,'content.js'),'utf8');
function part(start,end){
  const i=source.indexOf(start), j=source.indexOf(end,i+1);
  assert.ok(i>=0 && j>i); return source.slice(i,j);
}
const code=part('  function reportedQualifyingSales','  async function arPick')+
           part('  async function arOneBody','  // ---- 0.9.127 排序');
function fixture({shop='PH',creator,previous,dry=false,units=0,hold=false,identity=true}){
  const messages=[...(previous?[{sender:'bd',text:previous}]:[]),{sender:'creator',text:creator}];
  const sent=[],filled=[],archive={};
  let model=0;
  const env={
    BDC_DECISION:decision,BDC_SCENE_V3:scenes,autoReply:{stop:false,dry,stats:{}},config:{},card:{name:'creator'},
    arSettings:()=>({}),mainRequest:async(type,_name,_timeout,arg)=>{if(type==='BD_INVITE_DRY')filled.push(arg.text);},
    arWaitChat:async()=>{},cleanBuffer:()=>messages,arArchiveStage:()=>{},arArchiveSave:async()=>{},
    currentDecision:()=>{const d=decision.evaluate({messages,shop,qualification:units===null?null:{unitsSold:units}});
      if(hold)d.humanReview={required:true,reason:'已有订单待核对'};return d;},
    inviteBlockReason:()=>'',waitForPurchaseQualification:async()=>{},qualificationView:()=>({text:''}),
    arLog:()=>{},assessProgress:async()=>{},progressSnapshot:null,replyShop:()=>shop,stage1Key:()=>'same',
    replyLanguage:()=>shop.startsWith('PH')?'en':'local',replyText:(e,l)=>l==='en'?e.en:e.text,
    aiShopInfo:()=>shop,BDC_STAGE_MEDIA:{matches:()=>false},sameAsHeader:()=>identity,arSameName:(a,b)=>a===b,
    arPick:async()=>{model++;return {texts:['model test'],entries:[],signature:'same',source:'model'};},
    arSend:async(_name,text)=>{sent.push(text);return {ok:true};}
  };
  vm.createContext(env);vm.runInContext(code,env);
  return {execute:()=>env.arOneBody('creator',archive),sales:env.reportedQualifyingSales,sent,filled,archive,model:()=>model};
}
(async()=>{
 const {sales}=fixture({creator:''});
 for(const text of ['I already sold 3 items','我已经销售了三件以上了','我已经卖了四件','I have made five sales','nakabenta na po ako ng tatlo','I sold four items, can I apply?'])assert.equal(sales(text),true,text);
 for(const text of ["I haven't sold 4 items",'If I sold four items, could I apply?','我没有卖出四件','I sold 400 pesos','I sold 3.5 dollars','I sold 2 items','You sold four','I sold four. Actually I only sold two.'])assert.equal(sales(text),false,text);
 for(const shop of decision.config.shops){
   const card=scenes.cards(shop,'A01')[0], previous=shop.startsWith('PH')?card.en:card.text;
   for(const dry of [false,true]){
     const f=fixture({shop,creator:'Can I get a free sample?',dry});
     const result=await f.execute();
     assert.equal(result.kind,dry?'filled':'sent'); assert.ok(!result.handoff);
     assert.deepEqual(dry?f.filled:f.sent,[previous]);assert.equal(f.model(),0);
     assert.equal(f.archive.steps[0].status,dry?'filled':'sent');
   }
   for(const creator of ['Ok','Thank you po','I already sold three items','I sold 4 items, can I get a sample?']){
    const f=fixture({shop,creator,previous}),result=await f.execute();
    const check=creator.startsWith('I ');
    assert.equal(f.model(),0,shop+' '+creator);assert.equal(f.sent.length,1);
    assert.notEqual(f.sent[0],previous);assert.equal(!!result.handoff,check);
    assert.equal(f.archive.steps[0].ref,check?'sales-check':'reject-thanks');
   }
 }
 for(const opts of [{creator:'May I get a free sample?',units:null},{creator:'I did not receive my parcel. The courier never came.'}]){
   const f=fixture(opts);await f.execute();assert.equal(f.model(),1,JSON.stringify([opts,f.archive.source,f.sent]));
 }
 const outreach='我们有一些漂亮的包包非常适合您。我想邀请您提供一个诚实的评价——完全免费。期待您的回复！';
 const longReply='你好！非常感谢你的邀请！我非常有兴趣与您的品牌合作。您的包包看起来非常漂亮，我很乐意提供真实的评论，并创作以您的产品为主题的内容。请随时发送产品链接给我，或告诉我如何选择我想评测的包包。期待与你合作！';
 for(const shop of decision.config.shops){
   for(const previous of [undefined,outreach]){
     for(const creator of [longReply,'你好，我可以申请你们产品的免费样品吗？','Hi po!','How do I get started?','您好！我是一个带货达人，想问你们愿意和我合作吗？']){
       for(const units of [800,0]){
         const scene=units===0?'A01':previous?'A04':'D09';
         const entry=scenes.cards(shop,scene)[0];
         for(const dry of [true,false]){
           const f=fixture({shop,previous,creator,units,dry});
           const result=await f.execute();
           assert.equal(result.kind,dry?'filled':'sent');
           assert.deepEqual(dry?f.filled:f.sent,[shop.startsWith('PH')?entry.en:entry.text]);
           assert.equal(f.model(),0);
         }
       }
     }
   }
 }
 const service=path.join(path.resolve(process.argv[2]),'outputs/service');
 const materials=require(path.join(service,'stage1-materials')).createMaterials({root:service});
 for(const previous of [undefined,outreach,'Can we collaborate?']){
   const rows=[...(previous?[{sender:'bd',text:previous}]:[]),{sender:'creator',text:'Hello, can I request a free sample of your product?'}];
   for(const unitsSold of [800,0,null]){
     const q=unitsSold===null?null:{unitsSold};
     const d=decision.evaluate({shop:'PH',messages:rows,qualification:q});
     assert.equal(d.needsPurchaseQualification,true);
     if(!q){assert.equal(d.code,'pending');assert.ok(!d.sceneV3);continue;}
     const ctx=require(path.join(service,'stage1-context')).prepare(rows);
     ctx.creatorQualification=q;
     const {requestData}=materials.prepare({context:ctx,shopCode:'PH',shop:'Bao Daren PH',category:'箱包',shopRegion:'PH',modelId:'claude-haiku-4-5-20251001'});
     const key=unitsSold===0?'A01':previous?'A04':'D09';
     assert.equal(d.sceneV3.key,key);assert.equal(requestData.decisionPolicy.scenario,key);
     assert.ok(requestData.standardReplies[0].sourceId.includes(key));
   }
 }
 const held=fixture({creator:'May I get a free sample?',hold:true});assert.equal((await held.execute()).kind,'skip');assert.equal(held.sent.length,0);
 const switched=fixture({creator:'May I get a free sample?',identity:false});await assert.rejects(switched.execute(),/切换/);assert.equal(switched.sent.length,0);
 const dry=fixture({creator:'I sold 3 items, may I get a sample?',dry:true});assert.ok(!(await dry.execute()).handoff);assert.equal(dry.filled.length,1);assert.equal(dry.sent.length,0);
 console.log('Qualification routes passed for six shops, including trial, send, aftercare and unrelated conversations.');
})().catch(e=>{console.error(e);process.exitCode=1;});

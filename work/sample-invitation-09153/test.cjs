'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const root=path.resolve(process.argv[2]),ext=path.join(root,'extension'),service=path.join(root,'outputs/service');
const bd=text=>({sender:'bd',text}),creator=text=>({sender:'creator',text});
const greeting=bd('We have some beautiful bags that would be perfect for you. I’d like to invite you to provide an honest review—completely free of charge. Looking forward to hearing from you!');
const early=bd("Gusto naming mag-alok sa iyo ng mga libreng sample, ngunit para sa bawat libreng sample, kailangan mong magbigay ng tatlong video clip sa iba't ibang estilo. Magagawa mo ba iyon? Maaari kang tumugon sa mensaheng ito upang pag-usapan pa ang mga ito.");
const history=[early,bd('免费样品 9.14聊天框版 20 · 3个商品 · 此邀请已过期'),greeting];
const yes=creator('Yes im interested! Thank you for considering me..🥰'),messages=[...history,yes];
for(const dir of [ext,service]){
 const D=require(path.join(dir,'decision-layer')), R=require(path.join(dir,'scene-rules-v3'));
 const run=(messages,shop='PH',q={unitsSold:800},extra={})=>D.evaluate({messages,shop,qualification:q,...extra});
 for(const shop of R.shops){
  const d=run(messages,shop);assert.equal(d.sceneV3?.key,'A04',shop);assert.equal(d.flow.agreed,false);assert.equal(d.humanReview?.required,false);
  const [card]=D.ruleOverride(d).items;assert.match(card.en,/first with a coupon/);assert.ok(card.text);assert.deepEqual(D.check({...card,local:card.text,decisionFollowed:true},d),[]);
  assert.equal(run([...messages,bd(card.en),creator('Yes, I agree.')],shop).sceneV3?.key,'C00');
 }
 for(const t of ['Ok','Could I take a look at the available products?','I’m interested','Yes po!'])assert.equal(run([...history,creator(t)]).sceneV3?.key,'A04',t);
 assert.equal(run([early,creator('Opo')]).sceneV3?.key,'A04');
 assert.equal(run(messages,'PH',{unitsSold:0}).sceneV3?.key,'A01');assert.equal(run(messages,'PH',null).code,'pending');
 for(const t of ['No thanks','Thank you for considering me','I am interested but I can’t pay upfront','Yes. I already ordered','Yes, where is my parcel?','I added them to my cart.'])
   assert.notEqual(run([...history,creator(t)]).sceneV3?.key,'A04',t);
 for(const earlier of [creator('They are in my cart'),bd('I already shipped your free sample.'),creator('I already paid.'),creator('I am waiting for my refund.')])
   assert.notEqual(run([earlier,greeting,yes]).sceneV3?.key,'A04',earlier.text);
 assert.notEqual(run([bd('We are unable to offer a free sample at this time.'),creator('Ok')]).sceneV3?.key,'A04');
 assert.equal(run([bd('We will send you a free sample.'),greeting,yes]).humanReview?.required,true);
}
const M=require(path.join(service,'stage1-materials')).createMaterials({root:service}),ctx=require(path.join(service,'stage1-context')).prepare(messages);
ctx.creatorQualification={unitsSold:800};
const input=M.prepare({modelId:'claude-haiku-4-5-20251001',shopCode:'PH',shop:'Bao Daren PH',category:'箱包',shopRegion:'PH',context:ctx});
assert.equal(input.requestData.decisionPolicy.scenario,'A04');assert.equal(input.requestData.stage,'介绍合作');assert.match(input.requestData.standardReplies[0].sourceId,/A04/);
const content=fs.readFileSync(path.join(ext,'content.js'),'utf8');
const body=content.slice(content.indexOf('  async function arOneBody'),content.indexOf('  // ---- 0.9.127 排序'));
(async()=>{
 const card=input.requestData.standardReplies[0],D=require(path.join(ext,'decision-layer'));
 for(const dry of [true,false]){
  const sent=[],filled=[],archive={};let qualificationChecks=0;
  const env={mainRequest:async(type,name,time,arg)=>{if(type==='BD_INVITE_DRY')filled.push(arg.text);},arSettings:()=>({}),arWaitChat:async()=>{},
   cleanBuffer:()=>messages,arArchiveStage:()=>{},arArchiveSave:async()=>{},currentDecision:()=>D.evaluate({shop:'PH',messages,qualification:{unitsSold:800}}),
   inviteBlockReason:()=>'',qualificationReply:()=>null,waitForPurchaseQualification:async()=>{qualificationChecks++;},replyShop:()=>'PH',arLog:()=>{},
   qualificationView:()=>({text:'pass'}),autoReply:{stop:false,stats:{},dry},assessProgress:async()=>{},progressSnapshot:null,
   config:{},BDC_SCENE_V3:require(path.join(ext,'scene-rules-v3')),replyLanguage:()=>'en',replyText:e=>e.en,stage1Key:()=>'same',
   sameAsHeader:()=>true,card:{name:'danronrev'},arSameName:(a,b)=>a===b,arSend:async(n,t)=>{sent.push(t);return{ok:true};}};
  const run=vm.runInNewContext('('+body.trim()+')',env);
  assert.equal((await run('danronrev',archive)).kind,dry?'filled':'sent');assert.deepEqual(dry?filled:sent,[card.quote]);assert.equal(qualificationChecks,1);
 }
 console.log('A04 passed for six shops, chat replay, qualification, next consent, safeguards, model materials and automatic trial/live branches.');
})().catch(e=>{console.error(e);process.exitCode=1;});

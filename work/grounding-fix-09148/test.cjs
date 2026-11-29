'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const app=path.resolve(process.argv[2]), dir=path.join(app,'outputs/service');
const G=require(path.join(dir,'reply-grounding.js'));
const ctx=require(path.join(dir,'stage1-context.js')), service=require(path.join(dir,'stage1-service.js'));
const M=require(path.join(dir,'stage1-materials.js')).createMaterials({root:dir});
const modelId='claude-haiku-4-5-20251001';
const bd='We haven’t seen your video in our system yet. Please post the video with the product link.';
function input(creator,seller=bd){
  const context=ctx.prepare([{sender:'bd',text:seller},{sender:'creator',text:creator}]);
  context.creatorQualification={unitsSold:800,fulfillmentRate:90,videoMax:4000};
  return {context,shopCode:'PH',shop:'Bao Daren PH',category:'箱包',shopRegion:'PH',modelId};
}
const posted='I already posted the 3 product videos.';
const linked='Hello po! I have already recorded and posted the promotional video for this product. I also sent the video link together with the corresponding ad code previously. Kindly check the links and ad codes I sent earlier. Please let me know if you need me to resend them.';
const p=M.prepare(input(posted)), l=M.prepare(input(linked));
for(const item of [p,l]){
  assert.equal(item.requestData.standardReplies[0].sourceId,'已发布视频跟进');
  assert(!G.businessIds(item.requestData).includes('H03'));
  assert(item.request.system.includes('可引用业务编号：STD1'));
}
assert.match(l.requestData.standardReplies[0].quote,/check the link and ad code/);
for(const other of ["I haven't posted the 3 videos yet.","I posted the video. When will you refund me?","If I posted a video, would I get a sample?"]){
  const otherData=M.prepare(input(other)).requestData;
  assert.notEqual(otherData.standardReplies[0]?.sourceId,'已发布视频跟进',other);
}
const refs={tokens:['STD1'],messages:['M000002']};
function issues(en,ref=refs,data=p.requestData){return G.check({en},data,ref,p.decision).map(i=>i.rule);}
for(const s of ['Thanks for posting the three product videos!','亲爱的，谢谢您发布了三条视频！'])
  assert.deepEqual(issues(s),[],s);
for(const s of ['Thanks for posting the five videos.','Please post three product videos.','Thanks for posting the three videos and please post five videos.','We will refund you within 24 hours.'])
  assert(issues(s).includes('POLICY_FIGURE'),s);
assert(issues('Thanks for posting three videos.',{tokens:['STD1'],messages:['M000001']}).includes('POLICY_FIGURE'));
assert(issues('Thanks for posting three videos.',refs,l.requestData).includes('POLICY_FIGURE'));
const approved={...p.requestData,standardReplies:[{id:'STD1',quote:'We will refund you within 24 hours after verification.'}]};
assert.deepEqual(issues('Dear, we will refund you within 24 hours after verification.',refs,approved),[]);
assert(issues('Dear, we will refund you within 24 hours.',refs,approved).includes('POLICY_FIGURE'));
assert.deepEqual(G.scenarioIds({decisionPolicy:{scenario:'H03',confirmed:true}}),['H03']);
assert.deepEqual(G.scenarioIds({decisionPolicy:{scenario:'H03',confirmed:false}}),[]);
const code=fs.readFileSync(path.join(app,'extension/content.js'),'utf8');
const summary=vm.runInNewContext('('+code.slice(code.indexOf('  function manualReasonSummary('),code.indexOf('  function arConsoleState()')).trim()+')');
const msg='数量、金额、币种、折扣或时限请使用本场景已引用的标准条款原句';
assert.equal(summary('待人工核对 · 候选 1：英文 · 第2句 · '+msg+'；中文 · 第2句 · '+msg+' ｜ 候选 2：中文 · 第4句 · '+msg+'；推荐理由 · 本次业务资料中找不到编号 H03'),'待核对 · 请核对数量、金额或时限等合作条款；本次业务资料中找不到编号 H03');
assert.equal(summary('BD 手动转人工'),'BD 手动转人工');
const client=service.createStage1({root:dir,policyReader:()=>({route:{kind:'http-connect',host:'127.0.0.1',port:10900}}),
 clientFactory:async()=>({messages:{create:q=>({withResponse:async()=>{
  const en='Thank you for posting the three product videos!',card={local:en,en,zh:'谢谢您发布了三条视频！',why:'依据 M000002 和 STD1',decisionFollowed:true,risk:'low'};
  const replies=[card,{...card,why:card.why+'、H03'},{...card,en:'Please post five more videos within 24 hours.'}];
  return {response:{status:200},data:{model:q.model,stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({replies,best:1,handoff:false,reason:'',analysis:{stage:'催发视频'}})}]}};
 }})}})});
(async()=>{
 const id={clientId:'validation-fixture',conversationToken:'turn-1',modelId};
 const prev=await client.preview({...id,...input(posted)});assert(prev.ok,prev.reason);
 const r=await client.reply({...id,manual:true,previewId:prev.previewId});assert(r.ok,r.reason);
 assert.equal(r.replies[0].blocked,false,JSON.stringify(r.replies[0].issues));
 assert(r.replies[1].blocked&&r.replies[1].issues.some(i=>i.rule==='UNKNOWN_REFERENCE'));
 assert(r.replies[2].blocked&&r.replies[2].issues.some(i=>i.rule==='POLICY_FIGURE'));
 console.log('Passed video follow-up, factual quantity vs new obligation, reference scope, compact handoff and mixed-candidate preview/reply.');
})().catch(e=>{console.error(e);process.exitCode=1});

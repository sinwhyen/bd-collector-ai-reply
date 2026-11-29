'use strict';
const path=require('node:path'), assert=require('node:assert/strict');
const dir=path.join(path.resolve(process.argv[2]),'outputs/service');
const context=require(path.join(dir,'stage1-context.js')).prepare([
 {sender:'bd',text:'We have not seen your video yet. Please post the video.'},
 {sender:'creator',text:'I already posted the 3 product videos.'}
]);
context.creatorQualification={unitsSold:800,fulfillmentRate:90,videoMax:4000};
const input={context,modelId:'claude-haiku-4-5-20251001',shopCode:'PH',shop:'Bao Daren PH',category:'箱包',shopRegion:'PH'};
const p=require(path.join(dir,'stage1-materials.js')).createMaterials({root:dir}).prepare(input);
const std=p.requestData.standardReplies[0];
const original={local:std.quote,en:std.quote,zh:std.meaningZh,why:'依据 M000002。',decisionFollowed:true,risk:'low'};
const G=require(path.join(dir,'reply-grounding.js'));
assert.equal(G.exactStandardReference(original,[std,{...std,id:'STD2'}]),null);
assert.equal(G.exactStandardReference(original,[{...std,scope:'适用范围未确认'}]),null);
const altered={...original,en:'Please post five videos within 24 hours.'};
const inputs=[
 [original,{...original,why:'依据 M000002、ｓｔｄ １。'},altered],
 [{...original,why:'依据 H03 和 M000002。'},{...original,why:'按场景处理。'},{...altered,why:'依据 M000002、STD1。'}]
];
(async()=>{
 for(const [index,replies] of inputs.entries()){
  let calls=0;
  const client=require(path.join(dir,'stage1-service.js')).createStage1({root:dir,policyReader:()=>({route:{kind:'http-connect',host:'127.0.0.1',port:10900}}),
    clientFactory:async()=>({messages:{create:q=>({withResponse:async()=>{
     calls++;
     return {response:{status:200},data:{model:q.model,stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({replies,best:1,handoff:false,reason:'',analysis:{stage:'催发视频'}})}]}};
    }})}})});
  const id={clientId:'standards-test',conversationToken:'turn-'+index,modelId:input.modelId};
  const preview=await client.preview({...id,...input});assert.ok(preview.ok,preview.reason);
  const result=await client.reply({...id,manual:true,previewId:preview.previewId});
  assert.equal(calls,1);assert.ok(result.ok,result.reason);
  const [a,b,c]=result.replies;
  if(index===0){
   assert.equal(a.blocked,false,JSON.stringify(a.issues));assert.match(a.why,/系统逐字核对本轮标准话术：STD1/);
   assert.equal(a.en,std.quote);assert.equal(b.blocked,false,JSON.stringify(b.issues));
   assert.ok(c.issues.some(x=>x.rule==='STANDARD_REFERENCE'));assert.ok(c.issues.some(x=>x.rule==='POLICY_FIGURE'));
  }else{
   assert.ok(a.issues.some(x=>x.rule==='UNKNOWN_REFERENCE'));assert.ok(b.issues.some(x=>x.rule==='TURN_REFERENCE'));
   assert.ok(c.issues.some(x=>x.rule==='POLICY_FIGURE'));
  }
 }
 console.log('Passed exact standard recovery, alternate ID spelling, changed terms, missing turn citation, unknown/ambiguous standards.');
})().catch(e=>{console.error(e);process.exitCode=1;});

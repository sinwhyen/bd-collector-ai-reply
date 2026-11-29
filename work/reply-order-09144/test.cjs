'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const app=path.resolve(process.argv[2]), service=path.join(app,'outputs/service');
const read=name=>fs.readFileSync(path.join(app,name),'utf8');
function part(source,start,end){
  const a=source.indexOf(start), b=source.indexOf(end,a+start.length);
  assert(a>=0 && b>a,start); return source.slice(a,b);
}
const svc=read('outputs/service/stage1-service.js');
const refs=vm.runInNewContext('('+part(svc,'function references(', "'use strict'").trim()+')');
const payload={sources:[{id:'STD1'},{id:'C2'}],requestData:{
  recent:[['M000032','达人','正文中引用 M000088 不构成消息来源']],
  history:[{refs:['M000026']}],cooperation:{trimmedKeyQuotes:[{refs:['M000021']}]},
  scenarioLibrary:{scenarios:[{key:'C03'}]}}};
const refs1=refs('M000032 M000026 M000021 M000088 STD1 C03 C2 STD8',payload);
assert.deepEqual([...refs1.missingMessages],['M000088']);
assert.deepEqual([...refs1.unknown],['STD8']);
assert.deepEqual([...refs1.tokens],['STD1','C03','C2']);
assert.deepEqual([...refs1.cases],['C2']);
assert.equal(refs('M000032',payload).tokens.length,0);
assert.equal(refs('M000032',payload).needsBusiness,true);
for(const root of ['extension','outputs/service']){
  const D=require(path.join(app,root,'decision-layer.js'));
  const route=require(path.join(app,root,'scene-routing-v3.js'));
  const decision={shop:'PH',sceneV3:{key:'D02'}};
  for(const item of ['bag','product','swimsuit','item']){
    assert.deepEqual(route.check({en:'Please film one video for each '+item+'.'},decision),[]);
  }
  assert(route.check({en:'Film a video showing all three bags.'},decision).includes('V3_FIRST_VIDEO_COUNT'));
  const b05={shop:'PH',workflow:'payment_objection_b05',sceneV3:{key:'B05'}};
  for(const [body,blocked] of [["We don’t offer free samples.",false],['我们这次不提供免费样品。',false],
    ['We cannot provide a free sample, but we can send a free sample later.',true],
    ['We offer another partnership option.',true],['不用担心，我们提供免费样品。',true]]){
    assert.equal(D.check({en:body,decisionFollowed:true},b05).includes('B05_OTHER_COOPERATION_FORBIDDEN'),blocked,body);
  }
}
const dd=require(path.join(service,'decision-diagnostics.js'));
const where=dd.locations('V3_REFUND_UNCONFIRMED',{zh:'谢谢你。我们已经给您退款。'},{shop:'PH',sceneV3:{key:'C03'}});
assert.equal(where[0].field,'zh');assert.equal(where[0].sentence,2);
const main=read('extension/main-world.js'), content=read('extension/content.js');
let now=100000, top=0, ignoreStarred=true, replyOrder='oldest', clicks=[];
const row=(i)=>({name:'user'+i,names:['user'+i],starred:false,unrepliedLabel:true,sig:'sig'+i});
const rows=Array.from({length:80},(_,i)=>row(i));
rows[77].starred=true;rows[79].unrepliedLabel=false;
const state={manual:{user78:{reason:'人工'}},daily:{},lastAt:{},lastSig:{}};
const sc={get scrollTop(){return top},set scrollTop(n){top=Math.max(0,Math.min(n,(rows.length-1)*100));},
  get scrollHeight(){return rows.length*100},clientHeight:100,dispatchEvent(){}};
const options={state,gapSec:60,dailyMax:5,day:'today'};
const ctx={console:{log(){}},Date:{now:()=>now},Map,Event:class{},WheelEvent:class{},nospace:s=>s,
 replyListScroller:()=>sc,delay:async ms=>{now+=ms;},listCards:()=>rows.slice(top/100,top/100+1).map(r=>({...r,card:{...r,isConnected:true}})),
 autoReply:{state,dry:false},arSettings:()=>({...options,ignoreStarred,replyOrder}),arDay:()=>'today',nameKey:s=>s,
 starOf:c=>c.starred,hasUnrepliedLabel:c=>c.unrepliedLabel,switchedTo:()=>false,reactClick:c=>clicks.push(c.name),waitFor:async f=>f()};
vm.createContext(ctx);
vm.runInContext(part(main,'  let replyScanCursor','  async function unrepliedList')+part(main,'  async function openCard','  let busy = false')+part(content,'  function arChoose','  async function runAutoReply'),ctx);
async function pick(cycle){
 for(let i=0;i<12;i++){
   const r=await ctx.scanReplyList('',{...options,cycle,ignoreStarred,replyOrder,earlyStar:!ignoreStarred});
   const target=ctx.arChoose(r.cards,now,r.complete).target;
   if(replyOrder==='oldest' && !r.complete)assert.equal(target,null);
   if(target || r.complete)return target;
 }
 throw Error('scan did not finish');
}
(async()=>{
 const first=await pick(1);assert.equal(first.name,'user76');
 const scanned={top:first.scanTop,starred:first.starred,sig:first.sig};
 await ctx.openCard(first.name,'locate',true,scanned);
 await ctx.openCard(first.name,'visible',true,scanned);
 assert.deepEqual(clicks,[first.name]);
 rows[76].sig='new';assert((await ctx.openCard(first.name,'visible',true,scanned)).ineligible);
 state.lastSig.user76='new';assert.equal((await pick(2)).name,'user75');
 ignoreStarred=false;assert.equal((await pick(3)).name,'user77');
 rows[78].starred=true;assert.equal((await pick(4)).name,'user77');
 replyOrder='newest';ignoreStarred=true;assert.equal((await pick(5)).name,'user0');
 rows.unshift({...row(1000)});assert.equal((await pick(6)).name,'user1000');
 console.log('Passed citation namespaces, business rules, diagnostic locations and multi-page reply order.');
})().catch(e=>{console.error(e);process.exitCode=1});

// Exercise the same preview -> reply entry points used by the browser, with a local model fixture.
async function testService(){
 const context=require(path.join(service,'stage1-context.js'));
 const d=require(path.join(service,'stage1-service.js')).createStage1({
  root:service,policyReader:()=>({route:{kind:'http-connect',host:'127.0.0.1',port:10900}}),
  clientFactory:async()=>({messages:{create:q=>({withResponse:async()=>{
   const card={local:'Thank you! Have a lovely day.',en:'Thank you! Have a lovely day.',zh:'谢谢，也祝你今天愉快！',risk:'low',decisionFollowed:true};
   const replies=['STD1 M000002','STD1 M999999','M000002'].map(why=>({...card,why}));
   return {response:{status:200},data:{model:q.model,stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({
    analysis:{stage:'复购 / 长期合作'},best:1,handoff:false,reason:'',replies})}]}};
  }})}})
 });
 const identity={clientId:'local-order-test',conversationToken:'local-order-conversation',modelId:'claude-haiku-4-5-20251001'};
 const p=await d.preview({...identity,shopCode:'PH',shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',
  context:context.prepare([{sender:'bd',text:'Have a lovely day!'},{sender:'creator',text:'Thank you! God bless you!'}])});
 assert(p.ok,p.reason);
 const result=await d.reply({...identity,previewId:p.previewId,manual:true});assert(result.ok,result.reason);
 const cards=result.replies;
 assert.equal(cards[0].blocked,false,JSON.stringify(cards[0].issues));
 assert(cards[1].issues.some(i=>i.rule==='UNKNOWN_MESSAGE_REFERENCE'));assert(cards[1].blocked);
 assert(cards[2].issues.some(i=>i.rule==='MISSING_REFERENCE'));assert(cards[2].blocked);
 console.log('Passed normal service preview and reply with mixed valid and invalid candidates.');
}
testService().catch(e=>{console.error(e);process.exitCode=1});

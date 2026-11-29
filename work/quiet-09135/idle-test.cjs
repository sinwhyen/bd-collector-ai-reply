'use strict';
const vm = require('node:vm');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');
const source = read('content.js');
function section(start,end) {
  const index = source.indexOf(start), stop = source.indexOf(end,index);
  assert.ok(index>=0 && stop>index);
  return source.slice(index,stop);
}
const route={pathname:'/affiliate/im'};
const state={};
const ctx=vm.createContext({location:route,runState:state,document:{visibilityState:'visible'},config:{},chrome:{runtime:{
  onConnect:{addListener(){}},onMessage:{addListener(){}}
}},isDetailPage:()=>false,contextAlive:()=>true,modelChanging:false,qualificationTyping:()=>false});
vm.runInContext(section('  const replyPanels','  chrome.runtime.onConnect')+section('  function passiveAIEnabled','  async function generateAI'),ctx);
const ask = fn=>vm.runInContext(fn+'()',ctx);
assert.ok(!ask('needsPageScan') && !ask('passiveAIEnabled') && !ask('needsQualification'));
state.autoReplyRunning=true;
assert.ok(ask('needsPageScan') && !ask('passiveAIEnabled') && ask('needsQualification'));
state.autoReplyRunning=false;
vm.runInContext('replyPanels.add(1)',ctx);
assert.ok(ask('passiveAIEnabled') && ask('needsQualification'));
ctx.document.visibilityState='hidden';
assert.ok(!ask('passiveAIEnabled') && !ask('needsQualification'));
ctx.document.visibilityState='visible';
ctx.config.aiAutoRecommend=false;
assert.ok(!ask('passiveAIEnabled') && ask('needsQualification'));
vm.runInContext('replyPanels.clear();pagePanelUsed=true',ctx);
ctx.config.aiAutoRecommend=true;
assert.ok(ask('passiveAIEnabled'));
ctx.config.collapsed=true;
assert.ok(!ask('passiveAIEnabled') && !ask('needsQualification'));
ctx.config.collapsed=false;
route.pathname='/foo';
assert.ok(!ask('passiveAIEnabled') && !ask('needsQualification'));

async function fallback(needed) {
 const opened=[], result=[];
 const harness=vm.createContext({console:{log(){}},clearInterval,Date,chrome:{
  runtime:{onMessage:{addListener(){}}},storage:{local:{get:async()=>({})}},
  tabs:{sendMessage:async(_id,msg)=>{if(msg.type==='BD_QUAL_STILL_NEEDED')return {needed};if(msg.type==='DETAIL_DONE')result.push(msg);}},
  windows:{create:async options=>{opened.push(options);return {id:10,tabs:[{id:11}]};}}
 },BDC_QUALIFICATION:{sanitize:x=>x}});
 const job={imId:1, purpose:'qualification',id:'job1',cname:'fixture',resources:[],totalDeadline:Date.now()+30000,started:Date.now(),detailUrl:'https://example.invalid/'};
 harness.job=job;
 vm.runInContext(read('detail-broker.js'),harness);
 await vm.runInContext('detailJobs.set(1,job);fallbackWindow(1,job)',harness);
 if(needed){assert.equal(opened.length,1);assert.equal(opened[0].focused,false);}
 else {assert.equal(opened.length,0);assert.equal(result[0].ok,false);}
}
Promise.all([fallback(false),fallback(true)]).then(()=>console.log('通过：未激活、已收起、任务中和允许查询的状态，以及后台详情页回退前的窗口检查。')).catch(e=>{console.error(e);process.exitCode=1;});

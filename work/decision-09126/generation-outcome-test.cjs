const A=require('assert/strict'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.126/content.js','utf8');
const fn=src.slice(src.indexOf('  async function generateAI('),src.indexOf('\n  // =====',src.indexOf('  async function generateAI(')));
function setup(){let key='A',calls=0;const c={console:{log(){}},CONTENT_BUILD:'test',stage1ChangedFields:()=> '聊天内容',aiReconcileSnapshot:()=>({}),reconcileAIResult:async()=>({ok:false,reason:"状态冲突"}),aiReadRefreshing:false,aiView:{},aiEpoch:0,config:{},refreshAIContext:async()=>true,currentDecision:()=>({}),aiContextUnavailable:()=>'',aiOpenScope:()=> 'A',aiOpenGate:{busy:false,start:()=>true,finish(){}},syncStage1Fence:()=>key,stage1Key:()=>key,renderAICards(){},prepareStage1Preview:async()=>({requestId:'r',previewId:'p',model:'haiku'}),stage1ConversationToken:'c',aiEvent(){},aiFailureText:r=>r.reason,aiOpenCache:new Map(),chrome:{runtime:{sendMessage:async()=>{calls++;return {ok:true,replies:[{en:'draft'}],analysis:{stage:'寄样'}}}}}};vm.createContext(c);vm.runInContext(fn,c);return{c,key:v=>key=v,calls:()=>calls};}
(async()=>{
let h=setup();A.equal((await h.c.generateAI(true)).key,'A');A.equal(h.calls(),1);
h=setup();h.c.aiReadRefreshing=true;A.match((await h.c.generateAI(true)).reason,/正在读取/);A.equal(h.calls(),0);
h=setup();h.c.aiOpenGate.busy=true;A.match((await h.c.generateAI(true)).reason,/已有AI请求/);A.equal(h.calls(),0);
h=setup();h.c.prepareStage1Preview=async()=>{h.key('B');return {requestId:'r'}};let r=await h.c.generateAI(true);A.equal(r.apiAttempted,false);A.match(r.reason,/预览期间/);A.equal(h.calls(),0);
h=setup();h.c.chrome.runtime.sendMessage=async()=>{h.key('B');return {ok:true}};r=await h.c.generateAI(true);A.equal(r.apiAttempted,true);A.equal(r.requestId,'r');A.match(r.reason,/AI已生成但未填入/);
h=setup();h.c.currentDecision=()=>({humanReview:{required:true,reason:'需确认'}});A.match((await h.c.generateAI(true)).reason,/需确认/);A.equal(h.calls(),0);
h=setup();h.c.chrome.runtime.sendMessage=async()=>({ok:false,reason:'timeout'});A.match((await h.c.generateAI(true)).reason,/timeout/);
console.log('PASS success, busy, read, preflight stale, response stale, human review, failure; no real model calls');
})().catch(e=>{console.error(e);process.exitCode=1});

const A=require('assert/strict'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.126/content.js','utf8');
const code=src.slice(src.indexOf('  function aiReconcileSnapshot'),src.indexOf('  async function generateAI'));
function harness(){let key={identity:'creator1',shop:'PH',model:'haiku'},rows=[{sender:'bd',text:'Please send the video link.'},{sender:'creator',text:'Done'}],decision={code:'free_sample_video',workflow:'video'};let reads=0;
 const c={stage1Key:()=>JSON.stringify(key),currentDecision:()=>decision,cleanBuffer:()=>rows,refreshAIContext:async()=>{reads++;return true},aiContextUnavailable:()=>'',BDC_DECISION:{check:r=>r.bad?['CONFLICT']:[]},console:{log(){}}};vm.createContext(c);vm.runInContext(code,c);
 return {c,key,rows,decision,reads:()=>reads};}
(async()=>{
 let h=harness(),before=h.c.aiReconcileSnapshot(),r={best:1,replies:[{en:'bad',bad:true},{en:'safe'}]};h.decision.qualification={queriedAt:123,sales:1000};A.equal((await h.c.reconcileAIResult(before,r)).ok,true);A.equal(h.reads(),1);A.equal(r.replies.length,1);A.equal(r.best,1);A.equal(r.replies[0].en,'safe');
 h=harness();before=h.c.aiReconcileSnapshot();h.rows.unshift({sender:'bd',text:'Older greeting'});A.equal((await h.c.reconcileAIResult(before,{replies:[{}]})).ok,true);
 h=harness();before=h.c.aiReconcileSnapshot();h.rows.push({sender:'creator',text:'Actually, please wait'});A.equal((await h.c.reconcileAIResult(before,{replies:[{}]})).ok,false);
 h=harness();before=h.c.aiReconcileSnapshot();h.decision.code='reject_qualification';A.equal((await h.c.reconcileAIResult(before,{replies:[{}]})).ok,false);
 for(const field of ['identity','shop','model']){h=harness();before=h.c.aiReconcileSnapshot();h.key[field]='changed';A.equal((await h.c.reconcileAIResult(before,{replies:[{}]})).ok,false);A.equal(h.reads(),0);}
 h=harness();before=h.c.aiReconcileSnapshot();A.equal((await h.c.reconcileAIResult(before,{replies:[{bad:true}]})).ok,false);
 console.log('PASS reread current context, harmless qualification update, history prepend, compatible candidate selection; block new message, changed workflow/identity/shop/model and conflicts');
})().catch(e=>{console.error(e);process.exitCode=1});

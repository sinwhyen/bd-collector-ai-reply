const fs=require('fs'),vm=require('vm'),A=require('assert/strict');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.111/content.js','utf8');let passed=0;
async function test(name,fn){await fn();passed++;console.log('PASS',name);}
function harness(){let now=10000,who='A',reads=0;const logs=[];
 const c={console:{log:(...x)=>logs.push(x)},Date:{now:()=>now},contextAlive:()=>true,config:{},runState:{},scanning:false,
 readCard:()=>({name:who}),cardKeyOf:x=>x.name,replyShopChoiceKey:()=> 'PH',selectedAIModel:()=> 'haiku',sleep:async n=>{now+=n;},
 cleanBuffer:()=>c.buffer,buffer:[],origReadStatus:{code:'ready'},BDC_REPLY:{},replyShop:()=> 'PH',recommendationReady:()=>true,
 creatorTailNoOrig:rows=>rows.some(m=>m.sender==='creator'&&m.noOrig),scan:async()=>{reads++;return true;}};
 vm.createContext(c);vm.runInContext(src.slice(src.indexOf('  let aiReadRefreshing ='),src.indexOf('  async function prepareStage1Preview(')),c);
 return {c,logs,change:()=>{who='B'},readCount:()=>reads};
}
(async()=>{
 await test('manual refresh reads current DOM before declaring creator missing',async()=>{const {c}=harness();c.scan=async()=>{c.buffer=[{sender:'creator',text:'hello'}];return true;};A(await c.refreshAIContext(true));A.equal(c.aiContextUnavailable(),'');});
 await test('original recovery gets bounded repeated reads without model requests',async()=>{const {c}=harness();let n=0;c.buffer=[{sender:'creator',text:'hello',noOrig:true}];c.scan=async opts=>{A.equal(opts.forceOriginal,true);if(++n===2)delete c.buffer[0].noOrig;return true;};A(await c.refreshAIContext(true));A.equal(n,2);});
 await test('unrecoverable original stops after three reads with actionable counts',async()=>{const h=harness();h.c.buffer=[{sender:'creator',text:'placeholder',noOrig:true}];h.c.origReadStatus.code='bridge_unavailable';A.equal(await h.c.refreshAIContext(true),false);A.equal(h.readCount(),3);A.match(h.c.aiContextUnavailable(),/共1条，达人1条/);A.match(h.c.aiContextUnavailable(),/通道未响应/);});
 await test('missing creators does not fabricate a role and reports unknowns',async()=>{const h=harness();h.c.buffer=[{sender:'unknown',text:'test'}];A.equal(await h.c.refreshAIContext(true),false);A.match(h.c.aiContextUnavailable(),/未识别1条/);A.equal(h.c.buffer[0].sender,'unknown');});
 await test('switch creator during repair cancels before using results',async()=>{const h=harness();h.c.scan=async()=>{h.change();h.c.buffer=[{sender:'creator',text:'other'}];return true;};A.equal(await h.c.refreshAIContext(true),false);});
 await test('model switch during repair cancels',async()=>{const h=harness();h.c.scan=async()=>{h.c.selectedAIModel=()=> 'sonnet';return true;};A.equal(await h.c.refreshAIContext(true),false);});
 await test('reentrant scan cannot launch another repair',async()=>{const h=harness();let nested;h.c.scan=async()=>{nested=await h.c.refreshAIContext(false);h.c.buffer=[{sender:'creator',text:'hello'}];return true;};A(await h.c.refreshAIContext(true));A.equal(nested,false);});
 await test('busy scanner has finite wait and does not launch a competing scan',async()=>{const h=harness();h.c.scanning=true;A.equal(await h.c.refreshAIContext(true),false);A.equal(h.readCount(),0);});
 await test('disabled / kill / batch guards prevent refresh',async()=>{for(const setup of [c=>c.config.aiEnabled=false,c=>c.config.killSwitch=true,c=>c.runState.inviteRunning=true]){const h=harness();setup(h.c);A.equal(await h.c.refreshAIContext(true),false);A.equal(h.readCount(),0);}});
 await test('automatic missing-data refresh is throttled',async()=>{const h=harness();await h.c.refreshAIContext(false);const n=h.readCount();await h.c.refreshAIContext(false);A.equal(h.readCount(),n);});
 await test('diagnostic logging has counts only, no text or identities',async()=>{const h=harness();h.c.buffer=[{sender:'creator',text:'PRIVATE_SENTINEL',noOrig:true}];await h.c.refreshAIContext(true);A(!JSON.stringify(h.logs).includes('PRIVATE_SENTINEL'));});
 const c={key:m=>m.sender+'|'+m.text};vm.createContext(c);vm.runInContext(src.slice(src.indexOf('  function carryShown('),src.indexOf('  // 按文字本身')),c);
 await test('matching cached message loses obsolete noOrig after verified recovery',()=>{const old={sender:'creator',text:'Hello',noOrig:true};const fresh={sender:'creator',text:'Hello'};const out=c.carryShown([old],[fresh]);A.equal(out[0].noOrig,undefined);A.equal(old.noOrig,true);});
 await test('verified original never regresses when fresh translated capture is incomplete',()=>{const out=c.carryShown([{sender:'creator',text:'Hello'}],[{sender:'creator',text:'Hello',noOrig:true,textShown:'你好'}]);A.equal(out[0].noOrig,undefined);A.equal(out[0].textShown,'你好');});
 await test('unrelated source cannot clear missing original',()=>{A.equal(c.carryShown([{sender:'creator',text:'A',noOrig:true}],[{sender:'creator',text:'B'}])[0].noOrig,true);});
 await test('actual generate path refreshes before decision and requests preview without second refresh',()=>{const s=src.slice(src.indexOf('  async function generateAI('),src.indexOf('  // =====',src.indexOf('  async function generateAI(')));A(s.indexOf('await refreshAIContext(manual)')<s.indexOf('const review='));A(s.includes('prepareStage1Preview(true)'));A(!s.includes('BD_INVITE_SEND'));});
 fs.writeFileSync(__dirname+'/refresh-results.json',JSON.stringify({passed,realCalls:0},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

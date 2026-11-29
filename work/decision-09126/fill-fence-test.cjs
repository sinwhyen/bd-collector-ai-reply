const A=require('assert/strict'),vm=require('vm'),fs=require('fs');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.126/content.js','utf8');
const fn=src.slice(src.indexOf('  async function arPick'),src.indexOf('  async function arOneBody'));
function setup(){let key='before',who='A',now=0,calls=0;const c={Date:{now:()=>now},replyShop:()=> 'PH',currentDecision:()=>({code:'pending'}),replyLanguage:()=> 'en',BDC_DECISION:{LABELS:{}},arLog:()=>{},selectedAIModel:()=> 'haiku',readCard:()=>({name:who}),cardKeyOf:c=>c.name,replyShopChoiceKey:()=> 'PH',stage1Key:()=>key,aiEpoch:0,aiReadRefreshing:false,aiOpenGate:{busy:false},aiView:{key:'',cards:[]},autoReply:{stop:false},config:{},englishOnly:()=>true,sleep:async n=>{now+=n;},generateAI:async()=>{calls++;key='after-read';c.aiEpoch++;c.aiView={key,cards:[{en:'new AI'}]};return{key,epoch:c.aiEpoch};}};vm.createContext(c);vm.runInContext(fn,c);return{c,key:x=>key=x,who:x=>who=x,calls:()=>calls,tick:n=>now+=n};}
async function test(n,f){await f();console.log('PASS '+n)}
(async()=>{
await test('same chat reread accepts actual request signature',async()=>{const h=setup();A.equal((await h.c.arPick('A')).texts[0],'new AI');A.equal(h.calls(),1)});
await test('changed creator blocked',async()=>{const h=setup(),g=h.c.generateAI;h.c.generateAI=async()=>{const r=await g();h.who('B');return r};await A.rejects(h.c.arPick('A'),/旧AI/)});
await test('changed model blocked',async()=>{const h=setup(),g=h.c.generateAI;h.c.generateAI=async()=>{const r=await g();h.c.selectedAIModel=()=> 'sonnet';return r};await A.rejects(h.c.arPick('A'),/旧AI/)});
await test('new message after generation blocked',async()=>{const h=setup(),g=h.c.generateAI;h.c.generateAI=async()=>{const r=await g();h.key('new-message');return r};await A.rejects(h.c.arPick('A'),/旧AI/)});
await test('superseded request blocked',async()=>{const h=setup(),g=h.c.generateAI;h.c.generateAI=async()=>{const r=await g();h.c.aiEpoch++;return r};await A.rejects(h.c.arPick('A'),/旧AI/)});
await test('silent early return cannot fill stale cache',async()=>{const h=setup();h.c.generateAI=async()=>{};await A.rejects(h.c.arPick('A'),/未返回结果凭据/)});
await test('existing completed request reused without second call',async()=>{const h=setup();h.c.aiOpenGate.busy=true;h.c.sleep=async()=>{h.tick(150);h.c.aiOpenGate.busy=false;h.c.aiEpoch=1;h.c.aiView={key:'before',cards:[{en:'inflight AI'}]}};A.equal((await h.c.arPick('A')).texts[0],'inflight AI');A.equal(h.calls(),0)});
await test('busy wait has finite timeout and no request',async()=>{const h=setup();h.c.aiOpenGate.busy=true;await A.rejects(h.c.arPick('A'),/120秒/);A.equal(h.calls(),0)});
await test('stop while waiting blocks fill',async()=>{const h=setup();h.c.aiOpenGate.busy=true;h.c.sleep=async()=>{h.c.autoReply.stop=true};await A.rejects(h.c.arPick('A'),/已停止/)});
await test('real generator supplies receipt after successful parse',()=>{A(src.includes("for(const c of aiView.cards)void aiEvent(c,'shown');return {ok:true,key:current,epoch,requestId:result.requestId||requestId,generated:true};"))});
})().catch(e=>{console.error(e);process.exitCode=1});

const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.37/content.js','utf8');
class El{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.value='';this.dataset={};this.style={};this.checked=false;this.disabled=false;this.textContent='';this.events={};this.className='';this.attrs={};this.classList={contains:c=>this.className.split(' ').includes(c)};}
 set innerHTML(v){this.html=v;this.map={};this.arr={};for(const m of v.matchAll(/<(input|textarea|button|div|pre|img|span)[^>]*class="([^"]+)"[^>]*>/g)){const e=new El(m[1]);e.className=m[2];e.value=/value="([^"]*)"/.exec(m[0])?.[1]||'';e.checked=/checked/.test(m[0]);e.disabled=/disabled/.test(m[0]);for(const cl of m[2].split(' ')){this.map['.'+cl]||=e;(this.arr['.'+cl]||=[]).push(e);}}}
 setAttribute(k,v){this.attrs[k]=v;}getBoundingClientRect(){return{left:100,top:50,right:300,bottom:80,width:200,height:30};}remove(){this.removed=true;}
 querySelector(s){return this.map?.[s]||null;}querySelectorAll(s){return this.arr?.[s]||[];}
 insertBefore(e){this.children.push(e);}prepend(e){(this.map||={})['.'+e.className]=e;this.children.unshift(e);}appendChild(e){this.children.push(e);}append(...e){this.children.push(...e);}replaceChildren(...e){this.children=e;}add(e){this.children.push(e);}addEventListener(t,f){(this.events[t]||=[]).push(f);}
}
let box,now=100000,currentName='previous',owner=null,resetConfirmed=false;const threads={},history={},successWrites=[],copied=[];const logs=[],requests=[],stored={},timers=[],events={};
class Clock extends Date{static now(){return now;}constructor(...args){super(...(args.length?args:[now]));}}
const state={inviteRunning:false,inviteStop:false,batchRunning:false,singleRunning:false};
const ctx={console:{log:(...v)=>logs.push(v)},structuredClone,Date:Clock,Math,Option:class extends El{constructor(t,v){super('option');this.textContent=t;this.value=v;}},
 document:{addEventListener(){},createElement:tag=>{const e=new El(tag);if(tag==='details')box=e;return e;},querySelector:()=>({textContent:currentName,querySelectorAll:()=>[]})},
 window:{innerWidth:1400,innerHeight:900,clearInterval(){},addEventListener:(t,f)=>events[t]=f},setInterval:(fn,ms)=>{timers.push({fn,ms});return timers.length;},contextTimers:new Set(),
 config:{inviteSteps:[{type:'text',template:1},{type:'poster',poster:0},{type:'product',id:'1730550882086849477'}]},ui:{bd:new El(),chatBox:new El()},runState:state,
 taskEpoch:0,taskDraining:0,taskAcquiring:false,leaseToken:null,leaseShop:null,leaseHeartbeat:null,leaseView:{owner:null,heldBySelf:false},leaseError:'',inviteButtonRefresh:null,contextInvalid:false,batchControl:'',
 chrome:{runtime:{onMessage:{addListener:f=>ctx.notice=f},sendMessage:async msg=>{
  if(msg.type.startsWith('BD_WATCH_')){(ctx.watchMessages||=[]).push(msg);if(msg.type==='BD_WATCH_PEEK')return{ok:true,recovery:ctx.recoveryFixture||null};if(msg.type==='BD_WATCH_TAKE')return{ok:true,recovery:ctx.recoveryFixture};return{ok:true};}if(msg.type==='BD_INVITE_HISTORY')return{ok:true,record:history[msg.name]?.at(-1)||null};if(msg.type==='BD_INVITE_SUCCESS'){(history[msg.name]||=[]).push(msg.record);successWrites.push(msg);return{ok:true};}if(msg.type==='BD_TASK_STATUS'){if(owner&&now-owner.updatedAt>30000)owner=null;return{ok:true,owner,heldBySelf:owner?.tabId===1,anyRunning:!!owner};}
  if(msg.type==='BD_TASK_ACQUIRE'){if(owner)return{ok:false,reason:'另一个标签页正在批量邀请',owner};owner={tabId:1,token:'mine',createdAt:now,updatedAt:now,shop:ctx.taskShop()};return{ok:true,owner,token:'mine',shop:ctx.taskShop()};}
  if(msg.type==='BD_TASK_RELEASE'){if(owner?.token===msg.token||(msg.releaseOwn&&owner?.tabId===1))owner=null;return{ok:true};}
  if(msg.type==='BD_TASK_HEARTBEAT'){if(owner?.token!==msg.token)return{ok:false};owner.updatedAt=now;return{ok:true,owner};}
  if(msg.type==='BD_TASK_RESET'){owner=null;ctx.notice({type:'BD_TASK_RESET_NOTICE',shop:ctx.taskShop()},{},()=>{});return{ok:true};}
  throw Error('unexpected '+msg.type);
 }},storage:{onChanged:{addListener:f=>ctx.storageListener=f}}},
 getLocal:async k=>k==='bdInvitePosters'?[{name:'很长的海报完整文件名.webp',dataUrl:'data:image/webp;base64,AAA'}]:stored[k],setLocal:async(k,v)=>{stored[k]=v;return true;},saveConfig:async()=>true,
 parseBatch:s=>s.split('\n').filter(Boolean).map(name=>({name})),inviteSentAll:async()=>({}),nameKey:s=>s,inviteNormalize:s=>String(s||'').trim(),sentToday:()=>0,
 confirm:()=>resetConfirmed,toast:()=>{},blockIfTranslated:()=>false,monitor:()=>{},monId:()=> 'mock',monBase:o=>o,contextAlive:()=>true,
 sleep:async ms=>{now+=ms;},inviteSentWrite:async()=>{},inviteLastMessage:()=>({count:(threads[currentName]||[]).length,last:threads[currentName]?.filter(m=>m.sender!=='system').at(-1)}),inviteEditorText:()=>'',monInvite:null,
 readCard:()=>({name:currentName}),AUTO_SELECTORS:{wheelContent:'messages',topBar:'top'},invitationMessageText:()=>currentName,inviteBlockReason:()=>'',
 autoWait:async fn=>{for(let i=0;i<30;i++){if(await fn())return;now+=500;}throw Error('mock wait timeout');},
 mainRequest:async(type,name,timeout,data={})=>{requests.push({type,name,...data});if(type==='BD_INVITE_SEND')(threads[name]||=[]).push({sender:'bd',text:data.text,textShown:'中文译文',at:new Clock().toISOString()});if(type==='BD_SEARCH_CONTACT'||type==='BD_CLICK_CONTACT')currentName=name;return{method:'mock'};},
 navigator:{clipboard:{writeText:async text=>{copied.push(text);}}},revealPanel:async()=>{},INVITE_CONFIRM_MS:8000};
// Deliberately put invitation outside chatBox, matching the real 3-module layout.
ctx.ui.bd.querySelectorAll=s=>s.split(',').flatMap(sel=>box?.querySelectorAll(sel.trim())||[]);
let invite=src.slice(src.indexOf('  function setupInvite(root)'),src.indexOf('  function refreshTaskButtons()'));
const end=invite.lastIndexOf('  }');invite=invite.slice(0,end)+'return {getPlan:()=>plan,getSteps:()=>config.messages,renderSteps,runSteps,recoverInvite,inputReason,disabledReason,logButton};\n'+invite.slice(end);
ctx.performance=performance;ctx.document.documentElement=new El();ctx.DataTransfer=class{constructor(){this.files=[];this.items={add:f=>this.files.push(f)};}};ctx.BDC_IMAGE={prepare:async()=>({size:200})};ctx.setTimeout=setTimeout;ctx.clearTimeout=clearTimeout;ctx.activeInviteStep=null;ctx.abortMain=()=>{};ctx.crypto={randomUUID:()=>'page-test'};ctx.location={href:'https://affiliate.tiktokshopglobalselling.com/seller/im?shop_id=A'};ctx.chrome.runtime.id='extension';ctx.chrome.runtime.getURL=p=>'chrome-extension://extension/'+p;ctx.replyShop=()=>null;ctx.URL=URL;ctx.contextObservers=new Set();ctx.renderUpdateBanner=()=>{};ctx.inviteReplyCheck=async()=>'';vm.createContext(ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.37/task-scope.js','utf8'),ctx);ctx.taskShop=()=>ctx.BDC_TASK_SCOPE.identity({shopId:'A',shopName:'TH Shop',region:'th'});ctx.taskStorageKey=(base,scope)=>base+':'+(scope?.key||'A');ctx.inviteDailyCount=async()=>0;ctx.inviteQuotaLimit=30;vm.runInContext(src.slice(src.indexOf('  function shopConflictReason('),src.indexOf('  function recordInShop(')),ctx);
vm.runInContext(src.slice(src.indexOf('  function refreshTaskButtons()'),src.indexOf('  let batchState')),ctx);
vm.runInContext(src.slice(src.indexOf('  function stopLocalTasks('),src.indexOf('  function setupInvite(root)')),ctx);
ctx.documentRoot=El;ctx.ResizeObserver=class{constructor(fn){this.fn=fn;}observe(target){this.fn([{target,contentRect:{width:80}}]);}disconnect(){}};vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.37/batch-messages.js','utf8'),ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.37/invite-policy.js','utf8'),ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.37/msgutil.js','utf8'),ctx);ctx.host={contains:()=>false};ctx.origOf=e=>e.original||e.innerText;ctx.fillOrig=async()=>{};ctx.extract=()=>structuredClone(threads[currentName]||[]);ctx.inviteBottomText=()=>'';const bottoms={};ctx.inviteBottomState=()=>bottoms[currentName]||{text:'',hasEditor:true};vm.runInContext(src.slice(src.indexOf('  function inviteBlockReason('),src.indexOf('  // ---------------- 批量任务上报')),ctx);vm.runInContext(src.slice(src.indexOf('  async function inviteNoticeReason('),src.indexOf('  // 聊天区最底部那条消息')),ctx);
vm.runInContext(invite+'\nthis.testRoot=new documentRoot();this.hooks=setupInvite(testRoot);',ctx);
const q=s=>box.querySelector(s);const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 await flush();const M=ctx.BDC_MESSAGES;
 const old={inviteSteps:[{type:'text',template:2},{type:'poster',poster:0},{type:'product',id:'1730550882086849477'}],inviteTemplates:['one','two','three']};
 const converted=M.convertOldSteps(old,[{key:'img',dataUrl:'data:image/png;base64,AAA'}]);assert.equal(converted[0].texts[0],'two');assert.equal(converted[1].imageKey,'img');assert.equal(converted[2].productId,'1730550882086849477');assert.equal(old.inviteSteps.length,3);
 const messages=ctx.hooks.getSteps();messages.splice(0,messages.length,
 {type:'text',texts:['V1 {达人名}','V2 {达人名}','V3 {达人名}'],imageKey:'',productId:''},
 {type:'image',texts:[''],imageKey:'legacy:0',productId:''},
 {type:'text',texts:['Follow {name}'],imageKey:'',productId:''},
 {type:'product',texts:[''],imageKey:'',productId:'1730550882086849477'},
 {type:'image',texts:[''],imageKey:'legacy:0',productId:''});ctx.hooks.renderSteps();
 assert(q('.addSendStep').disabled);q('.addSendStep').onclick();assert.equal(messages.length,5);assert.equal(q('.sendStepList').children.length,5);
 const cards=q('.sendStepList').children;cards[0].children[0].children[2].onclick();const menu=box.children.at(-1);assert.equal(menu.children.length,4);assert(menu.children[0].disabled);ctx.testRoot.events.pointerdown[0]({composedPath:()=>[]});assert(menu.removed);
 const choices=[0,.4,.8],used=[];for(let i=0;i<3;i++){const resolved=M.resolve(messages,'Creator'+i,[{dataUrl:'img'}],()=>choices[i]);used.push(resolved[0].text);assert(resolved[0].text.includes('Creator'+i));assert.deepEqual(Array.from(resolved,x=>x.type),['text','poster','text','product','poster']);}assert(new Set(used.map(t=>t.slice(0,2))).size===3);
 const requestOriginal=ctx.mainRequest;ctx.mainRequest=async(type,name,timeout,data={})=>{
  const result=await requestOriginal(type,name,timeout,data);
  if(type==='BD_SEND_IMAGE'&&!data.dry)threads[name].push({sender:'bd',text:'[图片]',images:[{}]});
  if(type==='BD_SEND_PRODUCT'&&!data.dry)threads[name].push({sender:'bd',text:'mock product'});
  return {...result,title:'mock product',via:'mock'};
 };
 q('.inviteNames').value='A\nB\nC';q('.inviteCampaign').value='test';resetConfirmed=true;
 const run=async(dry)=>{q('.inviteDry').checked=dry;await q('.invitePreview').onclick();assert(ctx.hooks.getPlan(),q('.inviteStatus').textContent);assert(!q('.inviteConfirm').disabled,q('.inviteDisabledReason').textContent);await q('.inviteConfirm').onclick();};
 for(const n of ['A','B','C'])threads[n]=[{sender:'bd',text:'old'}];
 let randomIndex=0;ctx.Math=Object.create(Math);ctx.Math.random=()=>[0,.4,.8][randomIndex++%3];
 let start=requests.length;await run(true);let action=requests.slice(start).filter(r=>['BD_INVITE_DRY','BD_SEND_IMAGE','BD_SEND_PRODUCT'].includes(r.type));assert.equal(action.length,15);assert.equal(successWrites.length,0);assert(new Set(action.filter(r=>r.type==='BD_INVITE_DRY'&&r.text.startsWith('V')).map(r=>r.text.slice(0,2))).size>1);
 for(let i=0;i<3;i++)assert.deepEqual(action.slice(i*5,i*5+5).map(r=>r.type),['BD_INVITE_DRY','BD_SEND_IMAGE','BD_INVITE_DRY','BD_SEND_PRODUCT','BD_SEND_IMAGE']);
 start=requests.length;await run(false);action=requests.slice(start).filter(r=>['BD_INVITE_SEND','BD_SEND_IMAGE','BD_SEND_PRODUCT'].includes(r.type));assert.equal(action.length,15);assert.equal(successWrites.length,3);assert(q('.inviteStats').textContent.includes('已发送 3'));
 // Current reply-skip rule still runs before any of the new resolved steps.
 threads.A.push({sender:'creator',text:'interested'});start=requests.length;await run(true);assert(!requests.slice(start).some(r=>r.name==='A'&&r.type==='BD_INVITE_DRY'));assert(q('.inviteStats').textContent.includes('已回复跳过 1'));
 assert(!src.includes('sidePanel'));assert(src.includes('function getBatchState()'));assert(src.includes('function setBatchConfig('));assert(src.includes('async function startBatch(resume = null)'));assert(src.includes('async function stopBatch()'));
 const stable=[{key:'first',dataUrl:'1'},{key:'second',dataUrl:'2'}];const ref={type:'image',imageKey:'second'};assert.equal(M.image(ref,[stable[1]]).dataUrl,'2');assert.equal(M.image({type:'image',imageKey:'first'},[stable[1]]),null);
 assert(M.validate([{type:'product',productId:'abc'}],[]));assert(M.validate([{type:'text',texts:[' ']}],[]));assert(M.validate(Array.from({length:6},()=>M.fresh('text')),[]));
 assert.equal(M.convertOldSteps({inviteSteps:Array.from({length:6},()=>({type:'text',text:'kept'}))}).length,6,'never truncate old config');
 // Internal getter returns copies; setter does not start a task, and rejects running mutations.
 const api=vm.runInContext('inviteController',ctx),copy=api.getBatchState();copy.config.messages[0].texts[0]='changed outside';assert.notEqual(api.getBatchState().config.messages[0].texts[0],'changed outside');
 api.setBatchConfig({names:'Saved',campaign:'updated'});assert.equal(api.getBatchConfig().names,'Saved');state.inviteRunning=true;assert.throws(()=>api.setBatchConfig({names:'forbidden'}));state.inviteRunning=false;
 const remote=(action,value,pageId='page-test')=>new Promise(resolve=>{const kept=ctx.notice({type:'BD_INVITE_CONTROL',action,value,pageId},{id:'extension',url:'chrome-extension://extension/sidepanel.html'},resolve);assert(kept);});
 assert((await remote('get')).ok);assert(!(await remote('get',null,'stale-page')).ok);
 for(const dry of [true,false]){
  const value=api.getBatchConfig();value.names='Remote1\nRemote2';value.campaign='remote';value.dry=dry;value.skipReplied=false;
  for(const n of ['Remote1','Remote2'])threads[n]=[{sender:'bd',text:'old'}];
  assert((await remote('set',value)).ok);assert.equal(api.getBatchConfig().names,value.names);
  assert((await remote('preview')).state.plan);const start=requests.length;assert((await remote('start')).ok);
  for(let i=0;i<200;i++){await flush();if(!state.inviteRunning&&requests.length>start)break;}
  const result=(await remote('get')).state;assert.equal(result.results.length,2);assert(result.results.every(r=>r.kind==='成功'));assert(requests.slice(start).some(r=>r.type==='BD_SEND_IMAGE'));assert(requests.slice(start).some(r=>r.type==='BD_SEND_PRODUCT'));
 }
 assert(requests.filter(r=>r.type==='BD_SEND_IMAGE').every(r=>r.imageKey&&!r.dataUrl));assert((await remote('stop')).ok);assert((await remote('forceStop')).ok);
 const oldGet=ctx.getLocal,originalBridge=ctx.mainRequest;
 const three=[{type:'text',texts:['Hi {达人名}']},{type:'image',imageKey:'legacy:0'},{type:'product',productId:'1730550882086849477'}];
 const missingConfig=api.getBatchConfig();missingConfig.messages=three;missingConfig.names='Missing1\nMissing2';missingConfig.dry=false;missingConfig.skipReplied=false;
 for(const n of ['Missing1','Missing2'])threads[n]=[{sender:'bd',text:'old'}];api.setBatchConfig(missingConfig);
 ctx.getLocal=async key=>key==='bdInviteImages'?{}:oldGet(key);ctx.storageListener({bdInviteImages:{}},'local');
 await remote('preview');let mark=requests.length;await remote('start');for(let i=0;i<200;i++){await flush();if(!state.inviteRunning&&requests.length>mark)break;}
 let missing=(await remote('get')).state;assert(missing.results.every(r=>r.reason.includes('读不到图片')));assert.equal(requests.slice(mark).filter(r=>r.type==='BD_SEND_PRODUCT').length,2);assert.equal(requests.slice(mark).filter(r=>r.type==='BD_SEND_IMAGE').length,0);
 ctx.getLocal=oldGet;ctx.storageListener({bdInviteImages:{}},'local');
 const timeoutConfig={...missingConfig,names:'Timeout1\nTimeout2'};for(const n of ['Timeout1','Timeout2'])threads[n]=[{sender:'bd',text:'old'}];api.setBatchConfig(timeoutConfig);await remote('preview');
 ctx.setTimeout=(fn,ms)=>setTimeout(fn,ms>=30000?2:ms);
 ctx.mainRequest=async(type,...args)=>{if(type==='BD_SEND_IMAGE'){requests.push({type,name:args[0]});return new Promise(()=>{});}return originalBridge(type,...args);};
 mark=requests.length;await remote('start');for(let i=0;i<200;i++){await new Promise(r=>setTimeout(r,2));if(!state.inviteRunning&&requests.length>mark)break;}
 const timed=(await remote('get')).state;assert.equal(timed.results.length,2);assert(timed.results.every(r=>r.reason.includes('总超时')));assert(requests.slice(mark).filter(r=>r.type==='BD_INVITE_RESET').length>=2);
 ctx.mainRequest=originalBridge;ctx.performance=performance;ctx.document.documentElement=new El();ctx.DataTransfer=class{constructor(){this.files=[];this.items={add:f=>this.files.push(f)};}};ctx.BDC_IMAGE={prepare:async()=>({size:200})};ctx.setTimeout=setTimeout;
 console.log('PASS missing/timeout: missing keyed image skips only image and sends following product for 2 targets; hanging image promise hits step deadline, resets and continues next target. Virtual accelerated deadline, no real sends.');
 // Simulate a new document claiming the background's approved remaining-plan snapshot.
 const resumedConfig=api.getBatchConfig();resumedConfig.names='ResumeC';resumedConfig.dry=false;resumedConfig.skipReplied=false;api.setBatchConfig(resumedConfig);threads.ResumeC=[{sender:'bd',text:'old'}];await remote('preview');
 ctx.recoveryFixture={id:'claim',approved:true,shop:ctx.taskShop(),config:resumedConfig,plan:api.getBatchState().plan,results:[{name:'DoneA',kind:'成功',reason:'sent'},{name:'StuckB',kind:'失败',reason:'页面卡死，已自动刷新'}]};
 resetConfirmed=false;const recoveryStart=requests.length;await ctx.hooks.recoverInvite();
 const recovered=api.getBatchState();assert.equal(recovered.results.length,3);assert.equal(recovered.results[2].name,'ResumeC');assert.equal(recovered.results[2].kind,'成功');assert(!requests.slice(recoveryStart).some(r=>r.name==='DoneA'||r.name==='StuckB'));ctx.recoveryFixture=null;resetConfirmed=true;
 console.log('PASS recovery content: approved remaining snapshot resumes only next creator, retains prior success and stuck failure; no repeat of completed/stuck creators. Mocked browser/bridge.');
 for(const path of ['page','sidebar']){
  const names=Array.from({length:4},(_,i)=>path+'_'+i);for(const n of names)threads[n]=[{sender:'bd',text:'old'}];const cfg=api.getBatchConfig();cfg.names=names.join('\n');cfg.dry=true;cfg.skipReplied=false;api.setBatchConfig(cfg);
  const before=requests.length;if(path==='page')await run(true);else{await remote('preview');await remote('start');for(let i=0;i<200;i++){await flush();if(!state.inviteRunning&&requests.length>before)break;}}
  assert.equal(api.getBatchState().results.length,4);assert(api.getBatchState().results.every(r=>r.kind==='成功'));assert.equal(requests.slice(before).filter(r=>r.type==='BD_CLICK_CONTACT').length,4);
 }
 console.log('PASS 4 page + 4 sidebar dry targets through existing executor (contact bridge mocked).');
 const stopConfig=api.getBatchConfig();stopConfig.names='StopA\nStopB\nStopC';stopConfig.dry=true;stopConfig.skipReplied=false;api.setBatchConfig(stopConfig);for(const n of ['StopA','StopB','StopC'])threads[n]=[{sender:'bd',text:'old'}];
 const stopBridge=ctx.mainRequest;ctx.mainRequest=async(type,name,...args)=>{const value=await stopBridge(type,name,...args);if(type==='BD_SEARCH_CONTACT'&&name==='StopA')await api.stopBatch();return value;};const stopMark=requests.length;await run(true);ctx.mainRequest=stopBridge;
 assert.equal(api.getBatchState().results.length,3);assert(api.getBatchState().results.every(r=>r.kind==='未执行'));assert.equal(requests.slice(stopMark).filter(r=>r.type==='BD_INVITE_DRY'||r.type==='BD_SEND_IMAGE').length,0);await q('.inviteCopy').onclick();assert.equal(copied.at(-1),'');assert(q('.inviteStats').textContent.includes('失败 0'));
 console.log('PASS stop-before-first-send: all 3 records unexecuted, zero send calls, failed count zero, copied failed list empty.');
 console.log('PASS remote: sender/page identity, get/set/preview/start/stop; 2 dry and 2 formal mocked full sequences; existing model/UI/skip tests. No real sends.');
 console.log('PASS messages: old conversion unchanged, 5-card limit/menu, 3 independently selectable versions, both placeholders, 3 dry + 3 formal mocked 5-step sequences, no dry history, reply skip, reset bridge retained, internal control functions. No real sending.');
})().catch(e=>{console.error(e);process.exitCode=1;});

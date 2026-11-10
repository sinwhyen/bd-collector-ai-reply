const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.23/content.js','utf8');
class El{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.value='';this.dataset={};this.style={};this.checked=false;this.disabled=false;this.textContent='';this.events={};this.className='';this.classList={contains:c=>this.className.split(' ').includes(c)};}
 set innerHTML(v){this.html=v;this.map={};this.arr={};for(const m of v.matchAll(/<(input|textarea|button|div|pre|img|span)[^>]*class="([^"]+)"[^>]*>/g)){const e=new El(m[1]);e.className=m[2];e.value=/value="([^"]*)"/.exec(m[0])?.[1]||'';e.checked=/checked/.test(m[0]);e.disabled=/disabled/.test(m[0]);for(const cl of m[2].split(' ')){this.map['.'+cl]||=e;(this.arr['.'+cl]||=[]).push(e);}}}
 querySelector(s){return this.map?.[s]||null;}querySelectorAll(s){return this.arr?.[s]||[];}
 insertBefore(e){this.children.push(e);}prepend(e){(this.map||={})['.'+e.className]=e;this.children.unshift(e);}appendChild(e){this.children.push(e);}append(...e){this.children.push(...e);}replaceChildren(...e){this.children=e;}add(e){this.children.push(e);}addEventListener(t,f){(this.events[t]||=[]).push(f);}
}
let box,now=100000,currentName='previous',owner=null,resetConfirmed=false;const logs=[],requests=[],stored={},timers=[],events={};
class Clock extends Date{static now(){return now;}constructor(...args){super(...(args.length?args:[now]));}}
const state={inviteRunning:false,inviteStop:false,batchRunning:false,singleRunning:false};
const ctx={console:{log:(...v)=>logs.push(v)},structuredClone,Date:Clock,Math,Option:class extends El{constructor(t,v){super('option');this.textContent=t;this.value=v;}},
 document:{createElement:tag=>{const e=new El(tag);if(tag==='details')box=e;return e;},querySelector:()=>({textContent:currentName})},
 window:{clearInterval(){},addEventListener:(t,f)=>events[t]=f},setInterval:(fn,ms)=>{timers.push({fn,ms});return timers.length;},contextTimers:new Set(),
 config:{inviteSteps:[{type:'text',template:1},{type:'product',id:'1730550882086849477'}]},ui:{bd:new El(),chatBox:new El()},runState:state,
 taskEpoch:0,taskDraining:0,taskAcquiring:false,leaseToken:null,leaseShop:null,leaseHeartbeat:null,leaseView:{owner:null,heldBySelf:false},leaseError:'',inviteButtonRefresh:null,contextInvalid:false,batchControl:'',
 chrome:{runtime:{onMessage:{addListener:f=>ctx.notice=f},sendMessage:async msg=>{
  if(msg.type==='BD_TASK_STATUS'){if(owner&&now-owner.updatedAt>30000)owner=null;return{ok:true,owner,heldBySelf:owner?.tabId===1};}
  if(msg.type==='BD_TASK_ACQUIRE'){if(owner)return{ok:false,reason:'另一个标签页正在批量邀请',owner};owner={tabId:1,token:'mine',createdAt:now,updatedAt:now,shop:ctx.taskShop()};return{ok:true,owner,token:'mine',shop:ctx.taskShop()};}
  if(msg.type==='BD_TASK_RELEASE'){if(owner?.token===msg.token||(msg.releaseOwn&&owner?.tabId===1))owner=null;return{ok:true};}
  if(msg.type==='BD_TASK_HEARTBEAT'){if(owner?.token!==msg.token)return{ok:false};owner.updatedAt=now;return{ok:true,owner};}
  if(msg.type==='BD_TASK_RESET'){owner=null;ctx.notice({type:'BD_TASK_RESET_NOTICE',shop:ctx.taskShop()},{},()=>{});return{ok:true};}
  throw Error('unexpected '+msg.type);
 }},storage:{onChanged:{addListener:f=>ctx.storageListener=f}}},
 getLocal:async k=>k==='bdInvitePosters'?[]:stored[k],setLocal:async(k,v)=>{stored[k]=v;return true;},saveConfig:async()=>true,
 parseBatch:s=>s.split('\n').filter(Boolean).map(name=>({name})),inviteSentAll:async()=>({}),nameKey:s=>s,inviteNormalize:s=>String(s||'').trim(),sentToday:()=>0,
 confirm:()=>resetConfirmed,toast:()=>{},blockIfTranslated:()=>false,monitor:()=>{},monId:()=> 'mock',monBase:o=>o,contextAlive:()=>true,
 sleep:async ms=>{now+=ms;},inviteSentWrite:async()=>{},inviteLastMessage:()=>({count:0,last:null}),inviteEditorText:()=>'',monInvite:null,
 readCard:()=>({name:currentName}),AUTO_SELECTORS:{wheelContent:'messages',topBar:'top'},invitationMessageText:()=>currentName,inviteBlockReason:()=>'',
 autoWait:async fn=>{for(let i=0;i<30;i++){if(await fn())return;now+=500;}throw Error('mock wait timeout');},
 mainRequest:async(type,name,timeout,data={})=>{requests.push({type,...data});if(type==='BD_SEARCH_CONTACT'||type==='BD_CLICK_CONTACT')currentName=name;return{method:'mock'};},
 navigator:{clipboard:{writeText:async()=>{}}},revealPanel:async()=>{},INVITE_CONFIRM_MS:8000};
// Deliberately put invitation outside chatBox, matching the real 3-module layout.
ctx.ui.bd.querySelectorAll=s=>s.split(',').flatMap(sel=>box?.querySelectorAll(sel.trim())||[]);
let invite=src.slice(src.indexOf('  function setupInvite(root)'),src.indexOf('  function refreshTaskButtons()'));
const end=invite.lastIndexOf('  }');invite=invite.slice(0,end)+'return {getPlan:()=>plan,inputReason,disabledReason,logButton};\n'+invite.slice(end);
ctx.URL=URL;vm.createContext(ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.23/task-scope.js','utf8'),ctx);ctx.taskShop=()=>ctx.BDC_TASK_SCOPE.identity({shopId:'A',shopName:'TH Shop',region:'th'});ctx.taskStorageKey=(base,scope)=>base+':'+(scope?.key||'A');ctx.inviteDailyCount=async()=>0;ctx.inviteQuotaLimit=30;vm.runInContext(src.slice(src.indexOf('  function shopConflictReason('),src.indexOf('  function recordInShop(')),ctx);
vm.runInContext(src.slice(src.indexOf('  function refreshTaskButtons()'),src.indexOf('  let batchState')),ctx);
vm.runInContext(src.slice(src.indexOf('  function stopLocalTasks('),src.indexOf('  function setupInvite(root)')),ctx);
vm.runInContext(invite+'\nthis.hooks=setupInvite(null);',ctx);
const q=s=>box.querySelector(s);const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 await flush();assert(q('.inviteConfirm').disabled);assert(q('.inviteDisabledReason').textContent.includes('名单为空'));
 q('.inviteNames').value='a\nb\nc\nd';q('.inviteCampaign').value='test';box.querySelectorAll('.inviteTemplate')[0].value='Hello {name}';
 await q('.invitePreview').onclick();assert(ctx.hooks.getPlan());assert(q('.invitePreviewText').textContent.includes('共 4 人'));assert(q('.invitePreviewText').textContent.includes('1730550882086849477'));
 assert.equal(q('.inviteConfirm').disabled,false,'preview must enable the sibling invitation button');assert.equal(q('.inviteDisabledReason').textContent,'');
 q('.inviteBatchLimit').value='3';await q('.invitePreview').onclick();assert(q('.inviteDisabledReason').textContent.includes('超过单批上限'));
 q('.inviteBatchLimit').value='10';q('.inviteDry').checked=false;q('.inviteDailyLimit').value='3';await q('.invitePreview').onclick();assert(q('.inviteDisabledReason').textContent.includes('今天还能发'));
 q('.inviteDry').checked=true;q('.inviteDailyLimit').value='30';await q('.invitePreview').onclick();assert(!q('.inviteConfirm').disabled);
 owner={tabId:2,createdAt:now,updatedAt:now,token:'other',kind:'批量邀请'};await ctx.refreshLeaseState();assert(q('.inviteConfirm').disabled);assert(q('.inviteDisabledReason').textContent.includes('这个店铺已经有批量任务在运行'));assert(q('.inviteDisabledReason').textContent.includes('锁创建于'));
 now+=60000;await ctx.refreshLeaseState();assert(!q('.inviteConfirm').disabled,'60s stale lock must auto recover');
 owner={tabId:2,createdAt:now,updatedAt:now,token:'other'};await ctx.refreshLeaseState();resetConfirmed=false;await q('.resetBatchState').onclick();assert(owner,'cancel reset must preserve lock');
 resetConfirmed=true;state.inviteRunning=state.batchRunning=state.singleRunning=true;await q('.resetBatchState').onclick();assert(!owner);assert(!state.inviteRunning&&!state.batchRunning&&!state.singleRunning);assert(!q('.inviteConfirm').disabled,'reset stale flags restores valid preview');
 const plan=ctx.hooks.getPlan();plan.items[0].steps[1].id='';// rendered step source is config copy; use input event for the real editor
 const productInput=q('.sendStepList').children[1].children[1];productInput.value='';productInput.oninput();assert(q('.inviteConfirm').disabled);assert(q('.inviteDisabledReason').textContent.includes('第 2 步商品 ID 为空'));
 productInput.value='1730550882086849477';productInput.oninput();await q('.invitePreview').onclick();assert(!q('.inviteConfirm').disabled);
 state.singleRunning=true;ctx.refreshTaskButtons();assert(q('.inviteDisabledReason').textContent.includes('单人采集'));state.singleRunning=false;
 ctx.contextInvalid=true;ctx.refreshTaskButtons();assert(q('.inviteDisabledReason').textContent.includes('刷新'));ctx.contextInvalid=false;
 // Run the user's four-person/two-step configuration with all page actions mocked.
 ctx.runState.inviteStop=false;ctx.refreshTaskButtons();await q('.inviteConfirm').onclick();
 assert(requests.filter(r=>r.type==='BD_INVITE_DRY').length===4);assert(requests.filter(r=>r.type==='BD_SEND_PRODUCT').length===4);assert(requests.filter(r=>r.type==='BD_SEND_PRODUCT').every(r=>r.dry===true));
 assert(!requests.some(r=>r.type==='BD_INVITE_SEND'));assert.equal(ctx.taskDraining,0);assert(!owner);
 assert(timers.some(t=>t.ms===10000),'10s heartbeat registered');
 // Stop while the first dry operation is awaiting its MAIN response; no next product/person may execute.
 await q('.invitePreview').onclick();const baseRequest=ctx.mainRequest;let resolveDry;const start=requests.length;
 ctx.mainRequest=async(type,...args)=>{if(type==='BD_INVITE_DRY'){requests.push({type});await new Promise(r=>resolveDry=r);return{};}return baseRequest(type,...args);};
 const job=q('.inviteConfirm').onclick();await flush();assert(resolveDry);const oldBeat=owner.updatedAt;now+=10000;await timers.filter(t=>t.ms===10000).at(-1).fn();assert(owner.updatedAt>oldBeat);
 await q('.inviteStop').onclick();assert(!state.inviteRunning&&!owner);assert(q('.inviteDisabledReason').textContent.includes('正在退出'));
 resolveDry();await job;assert.equal(ctx.taskDraining,0);assert.deepEqual(requests.slice(start).map(r=>r.type),['BD_SEARCH_CONTACT','BD_CLICK_CONTACT','BD_INVITE_DRY']);ctx.mainRequest=baseRequest;
 // pagehide/beforeunload release the current owned token.
 for(const event of ['pagehide','beforeunload']){state.inviteStop=false;assert(await ctx.taskLease('BD_TASK_ACQUIRE'));assert(owner);events[event]();await flush();assert(!owner);}
 // A stale running flag is cleared together with this page's lease by immediate stop.
 assert(await ctx.taskLease('BD_TASK_ACQUIRE'));state.inviteRunning=true;await q('.inviteStop').onclick();assert(!state.inviteRunning&&!owner);
 assert(logs.some(v=>v.join(' ').includes('[BD批量] 按钮状态：可点')&&v.join(' ').includes('生成预览')));assert(logs.some(v=>v.join(' ').includes('点击确认')));
 assert(box.html.includes('多个任务同时跑时，请每个任务单独开一个窗口并保持可见，不要放在后台标签页'));
 assert(await ctx.taskLease('BD_TASK_ACQUIRE','批量邀请'));state.inviteRunning=true;
 let ack;ctx.notice({type:'BD_TASK_RESET_NOTICE',shop:ctx.BDC_TASK_SCOPE.identity({shopId:'B',shopName:'MY Shop',region:'my'})},{},r=>ack=r);assert(ack.ignored);assert(state.inviteRunning&&ctx.leaseToken);
 owner=null;ctx.notice({type:'BD_TASK_RESET_NOTICE',shop:ctx.taskShop()},{},r=>ack=r);assert(!state.inviteRunning&&!ctx.leaseToken);
 console.log('PASS UI: 4-person text+product preview enabled; sibling scope; red reasons; stale lock/reset/cancel; input checks; actual dry handler mocked; heartbeat lifecycle; unload/stop release; console state logs');
})().catch(e=>{console.error(e);process.exitCode=1;});

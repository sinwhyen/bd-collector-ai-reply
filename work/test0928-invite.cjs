const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.28/content.js','utf8');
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
  if(msg.type==='BD_INVITE_HISTORY')return{ok:true,record:history[msg.name]?.at(-1)||null};if(msg.type==='BD_INVITE_SUCCESS'){(history[msg.name]||=[]).push(msg.record);successWrites.push(msg);return{ok:true};}if(msg.type==='BD_TASK_STATUS'){if(owner&&now-owner.updatedAt>30000)owner=null;return{ok:true,owner,heldBySelf:owner?.tabId===1,anyRunning:!!owner};}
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
const end=invite.lastIndexOf('  }');invite=invite.slice(0,end)+'return {getPlan:()=>plan,getSteps:()=>sendSteps,renderSteps,runSteps,inputReason,disabledReason,logButton};\n'+invite.slice(end);
ctx.URL=URL;ctx.contextObservers=new Set();ctx.renderUpdateBanner=()=>{};ctx.inviteReplyCheck=async()=>'';vm.createContext(ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.28/task-scope.js','utf8'),ctx);ctx.taskShop=()=>ctx.BDC_TASK_SCOPE.identity({shopId:'A',shopName:'TH Shop',region:'th'});ctx.taskStorageKey=(base,scope)=>base+':'+(scope?.key||'A');ctx.inviteDailyCount=async()=>0;ctx.inviteQuotaLimit=30;vm.runInContext(src.slice(src.indexOf('  function shopConflictReason('),src.indexOf('  function recordInShop(')),ctx);
vm.runInContext(src.slice(src.indexOf('  function refreshTaskButtons()'),src.indexOf('  let batchState')),ctx);
vm.runInContext(src.slice(src.indexOf('  function stopLocalTasks('),src.indexOf('  function setupInvite(root)')),ctx);
ctx.documentRoot=El;ctx.ResizeObserver=class{constructor(fn){this.fn=fn;}observe(target){this.fn([{target,contentRect:{width:80}}]);}disconnect(){}};vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.28/invite-policy.js','utf8'),ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.28/msgutil.js','utf8'),ctx);ctx.host={contains:()=>false};ctx.origOf=e=>e.original||e.innerText;ctx.fillOrig=async()=>{};ctx.extract=()=>structuredClone(threads[currentName]||[]);ctx.inviteBottomText=()=>'';const bottoms={};ctx.inviteBottomState=()=>bottoms[currentName]||{text:'',hasEditor:true};vm.runInContext(src.slice(src.indexOf('  function inviteBlockReason('),src.indexOf('  // ---------------- 批量任务上报')),ctx);vm.runInContext(src.slice(src.indexOf('  async function inviteNoticeReason('),src.indexOf('  // 聊天区最底部那条消息')),ctx);
vm.runInContext(invite+'\nthis.testRoot=new documentRoot();this.hooks=setupInvite(testRoot);',ctx);
const q=s=>box.querySelector(s);const flush=()=>new Promise(r=>setImmediate(r));
(async()=>{
 await flush();const steps=ctx.hooks.getSteps();assert.equal(steps.length,3);let rows=q('.sendStepList').children;assert(rows.every(r=>r.children.length===3));assert.equal(rows[2].children[1].value.length,19);assert(parseFloat(rows[2].children[1].style.fontSize)*19*0.62<=80.01);assert(rows[1].children[1].title.includes('完整文件名'));
 rows[0].children[2].onclick();let menu=box.children.at(-1);assert.equal(menu.children[0].disabled,true);menu.children[1].onclick();assert.equal(steps[0].type,'poster');
 rows=q('.sendStepList').children;rows[1].children[2].onclick();menu=box.children.at(-1);menu.children[0].onclick();assert.equal(steps[0].type,'text');
 rows=q('.sendStepList').children;rows.at(-1).children[2].onclick();menu=box.children.at(-1);assert.equal(menu.children[1].disabled,true);ctx.testRoot.events.pointerdown[0]({composedPath:()=>[]});assert(menu.removed);
 rows[0].children[2].onclick();menu=box.children.at(-1);menu.children[2].onclick();assert.equal(steps.length,2);q('.addSendStep').onclick();assert.equal(steps.length,3);
 assert(src.includes('grid-template-columns:54px minmax(0,1fr) 26px'));assert(!src.includes('.sendStepRow{display:flex'));assert(box.html.includes('+ 添加内容'));
 steps.splice(0,steps.length,{type:'text',template:1});ctx.hooks.renderSteps();q('.inviteNames').value='A\nB\nC';q('.inviteCampaign').value='test';box.querySelectorAll('.inviteTemplate')[0].value='Hello {name}';resetConfirmed=true;
 for(const n of ['A','B','C'])threads[n]=[{sender:'bd',text:'Previous invitation'}];
 const run=async(dry=false)=>{q('.inviteDry').checked=dry;await q('.invitePreview').onclick();assert(ctx.hooks.getPlan(),q('.inviteStatus').textContent);assert(!q('.inviteConfirm').disabled,q('.inviteDisabledReason').textContent);await q('.inviteConfirm').onclick();};
 await run();assert.equal(successWrites.length,3);assert.equal(requests.filter(r=>r.type==='BD_INVITE_SEND').length,3);
 threads.A.push({sender:'creator',text:'สนใจค่ะ',textShown:'感兴趣',at:new Clock().toISOString()});
 ctx.inviteSentAll=async()=>({test:{A:{status:'sent'},B:{status:'sent'},C:{status:'sent'}}});
 await run();assert.equal(successWrites.length,5);assert(q('.inviteResults').textContent.includes('已回复，跳过'));assert(q('.inviteStats').textContent.includes('已回复跳过 1'));assert(q('.inviteStats').textContent.includes('已发送 2'));await q('.inviteCopyReplied').onclick();assert.equal(copied.at(-1),'A');
 q('.inviteNames').value='A';q('.inviteSkipReplied').checked=false;q('.inviteSkipReplied').onchange();await run();assert.equal(successWrites.length,6);
 const beforeDry=successWrites.length;await run(true);assert.equal(successWrites.length,beforeDry,'dry run must not persist successful sends');
 q('.inviteSkipReplied').checked=true;q('.inviteSkipReplied').onchange();q('.inviteNames').value='D\nE';threads.D=[{sender:'bd',text:'Hi'},{sender:'system',text:'你已经连续向商家发送多条消息。'}];threads.E=[...threads.D,{sender:'creator',text:'Yes',textShown:'是的'}];await run(true);assert(q('.inviteStats').textContent.includes('本周上限跳过 0'));assert(q('.inviteStats').textContent.includes('已回复跳过 1'));assert(requests.some(r=>r.name==='D'&&r.type==='BD_INVITE_DRY'));
 assert(logs.some(x=>x.join(' ').includes('回复检查')));assert(q('.invitePreviewText').textContent.includes('将在发送前检查是否已回复'));
 const policy=ctx.BDC_INVITE_POLICY,sequence=[{sender:'bd',text:'batch original',textShown:'批量译文'},{sender:'creator',text:'ตอบกลับ',textShown:'已回复'},{sender:'bd',text:'manual later'}];
 assert.equal(policy.analyze(sequence,{at:new Clock().toISOString(),steps:[{type:'text',text:'batch original'}]},true).reason,'已回复，跳过');assert.equal(policy.analyze(sequence,null,true).reason,'');
 // Explicit block/English originals take priority over any later creator reply.
 q('.inviteNames').value='Blocked\nEnglish';
 bottoms.Blocked={text:'你已被屏蔽，无法向 xxx 发送消息。',hasEditor:false};bottoms.English={text:'You can send up to 5 messages per week to uncontacted creators.',hasEditor:false};threads.Blocked=[{sender:'system',text:'你已被屏蔽，无法向达人发送消息。',textShown:'translated notice'}];
 threads.English=[{sender:'system',text:"You've sent multiple messages to the seller. Please wait for a reply.",textShown:'网页译文'}, {sender:'creator',text:'OK'}];
 await run(true);assert(q('.inviteStats').textContent.includes('已被屏蔽跳过 1'));assert(q('.inviteStats').textContent.includes('本周上限跳过 1'));
 // Three old BD messages do NOT limit a three-step run. Then inject a notice after step one.
 steps.splice(0,steps.length,...[1,2,3].map(()=>({type:'text',template:1})));ctx.hooks.renderSteps();
 q('.inviteNames').value='Three';threads.Three=[1,2,3].map(n=>({sender:'bd',text:'old '+n}));
 let before=requests.length;await run();assert.equal(requests.slice(before).filter(r=>r.type==='BD_INVITE_SEND').length,3);assert(q('.inviteStats').textContent.includes('已发送 1'));
 const baseRequest=ctx.mainRequest;let injection=true;
 ctx.mainRequest=async(...args)=>{const result=await baseRequest(...args);if(injection&&args[0]==='BD_INVITE_SEND'&&args[1]==='Half'){
  injection=false;bottoms.Half={text:'你每周最多可以向未联系达人发送 5 条消息。如果达人没有回复…',hasEditor:false};
 }return result;};
 q('.inviteNames').value='Half\nNext';threads.Half=[{sender:'bd',text:'old'}];threads.Next=[{sender:'bd',text:'old'}];
 before=requests.length;await run();assert.equal(requests.slice(before).filter(r=>r.type==='BD_INVITE_SEND'&&r.name==='Half').length,1);
 assert.equal(requests.slice(before).filter(r=>r.type==='BD_INVITE_SEND'&&r.name==='Next').length,3);
 assert(q('.inviteStats').textContent.includes('发了一半 1'));assert(q('.inviteStats').textContent.includes('失败 0'));
 const result=Object.values(stored).findLast(v=>v?.results?.some(r=>r.name==='Half'))?.results.find(r=>r.name==='Half');
 assert.equal(result.kind,'发了一半');assert(result.reason.includes('未发送：'));assert.deepEqual(Array.from(result.stepResults,x=>x.sent),[true,false,false]);
 // Bottom prompt with a usable editor does not skip; history text cannot block.
 currentName='Usable';bottoms.Usable={text:'你已被屏蔽',hasEditor:true};threads.Usable=[];
 assert.equal(await ctx.inviteNoticeReason('Usable'),'');
 assert.equal(policy.notice('你已经连续向商家发送多条消息',false),'');
 assert.equal(policy.notice('你每周最多可以向未联系达人发送 5 条消息',false),'本周已达 5 条上限，跳过');
 assert.equal(policy.notice('You have been blocked from sending messages',false),'已被屏蔽，跳过');
 assert.equal(policy.analyze([{sender:'system',text:'你已被屏蔽'}],null,false).reason,'');
 // Two creators in each mode, text -> poster -> product, preserving step order.
 ctx.mainRequest=async(type,name,timeout,data={})=>{
  requests.push({type,name,...data});
  if(type==='BD_INVITE_SEND')threads[name].push({sender:'bd',text:data.text});
  if(type==='BD_SEND_IMAGE'&&!data.dry)threads[name].push({sender:'bd',text:'[图片]',images:[{}]});
  if(type==='BD_SEND_PRODUCT'&&!data.dry)threads[name].push({sender:'bd',text:'mock product'});
  return {method:'mock',via:'mock',title:'mock product'};
 };
 for(const real of [false,true])for(const name of ['SequenceA','SequenceB']){
  currentName=name;threads[name]=[{sender:'bd',text:'old'}];bottoms[name]={text:'',hasEditor:true};
  const start=requests.length,result=await ctx.hooks.runSteps({name,steps:[{type:'text',text:'hello',label:'文字1'},
   {type:'poster',posterData:{dataUrl:'data:image/png;base64,AAA',type:'image/png',name:'poster.png'},label:'海报'},
   {type:'product',id:'1730550882086849477',label:'商品'}]},real,'sequence');
  assert.equal(result.kind,'成功',result.reason);
  assert.deepEqual(requests.slice(start).filter(r=>!['BD_SHOW_PROFILE','BD_INVITE_RESET'].includes(r.type)).map(r=>r.type),[real?'BD_INVITE_SEND':'BD_INVITE_DRY','BD_SEND_IMAGE','BD_SEND_PRODUCT']);
 }
 // Eight creators; one search fails, every creator still runs reset, later creators succeed.
 const bridge=ctx.mainRequest;let failedOnce=false;
 ctx.mainRequest=async(type,name,...args)=>{
  if(type==='BD_SEARCH_CONTACT'&&name==='User4'&&!failedOnce){failedOnce=true;requests.push({type,name});throw Error('模拟单次搜索失败');}
  if(type==='BD_SEARCH_CONTACT'||type==='BD_CLICK_CONTACT'){currentName=name;return bridge(type,name,...args);}
  return bridge(type,name,...args);
 };
 steps.splice(0,steps.length,{type:'text',template:1},{type:'poster',poster:0},{type:'product',id:'1730550882086849477'});ctx.hooks.renderSteps();
 q('.inviteNames').value=Array.from({length:8},(_,i)=>'User'+(i+1)).join('\n');
 for(let i=1;i<=8;i++){threads['User'+i]=[{sender:'bd',text:'old'}];bottoms['User'+i]={text:'',hasEditor:true};}
 const sequenceStart=requests.length;await run();const sequenceRequests=requests.slice(sequenceStart);
 assert.equal(sequenceRequests.filter(r=>r.type==='BD_INVITE_RESET').length,8);
 assert.equal(sequenceRequests.filter(r=>r.type==='BD_SEND_PRODUCT').length,7);
 assert(sequenceRequests.some(r=>r.type==='BD_SEND_PRODUCT'&&r.name==='User8'));
 assert(q('.inviteStats').textContent.includes('已发送 7'));assert(q('.inviteStats').textContent.includes('失败 1'));
 console.log('PASS 0.9.28 invite: 8 formal mocked targets, 1 search failure, 7 complete text/poster/product, reset for all 8 and continue after failure; dry/old rule/menu regression.');
})().catch(e=>{console.error(e);process.exitCode=1;});

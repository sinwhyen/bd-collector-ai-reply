const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const dir='outputs/bd-collector-step1-0.9.24/';let now=Date.UTC(2026,10,1,6);class Clock extends Date{static now(){return now;}constructor(...a){super(...(a.length?a:[now]));}}
const handlers=[],session={},local={},notices=[];let removed;const tabs=new Map([1,2,3,4,5].map(id=>[id,{id,title:'IM标签页'+id,windowId:id,url:''}]));
const storage=store=>({get:async keys=>{const out={};for(const k of keys===null?Object.keys(store):Array.isArray(keys)?keys:[keys])if(store[k]!==undefined)out[k]=structuredClone(store[k]);return out;},set:async values=>Object.assign(store,structuredClone(values)),remove:async keys=>{for(const k of Array.isArray(keys)?keys:[keys])delete store[k];}});
const ctx={bdReloading:false,URL,crypto,Date:Clock,console,chrome:{commands:{onCommand:{addListener(){}}},runtime:{onMessage:{addListener:f=>handlers.push(f)}},storage:{session:storage(session),local:storage(local)},tabs:{get:async id=>{if(!tabs.has(id))throw Error('closed');return tabs.get(id);},query:async()=>[...tabs.values()],sendMessage:async(id,msg)=>notices.push([id,msg]),onRemoved:{addListener:f=>removed=f}}}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(dir+'task-scope.js','utf8'),ctx);const S=ctx.BDC_TASK_SCOPE;
const A=S.identity({shopId:'7495488156553611341',shopName:'Bao Daren TH',region:'th'}),B=S.identity({shopId:'8647201449546974285',shopName:'Bao Daren MY',region:'my'});
const nameOnly=S.identity({shopName:' Bao  Daren TH ',region:'泰国'}),url=shop=>'https://seller.example/seller/im'+(shop?.shopId?'?shop_id='+shop.shopId+'&shop_region='+shop.region:'');
const code=fs.readFileSync(dir+'background.js','utf8');vm.runInContext(code.slice(code.indexOf('// Shop + task-type'),code.indexOf("chrome.runtime.onMessage.addListener((msg,sender,reply)=>{if(msg?.type!=='BD_OPEN_EXPORT'")),ctx);
function call(type,id=1,shop=A,extra={},doc='doc'+id){const sender={tab:{...tabs.get(id),url:url(shop)},url:url(shop),documentId:doc};return new Promise(resolve=>{let accepted=false;for(const f of handlers)if(f({type,shop,...extra},sender,resolve)===true){accepted=true;break;}if(!accepted)throw Error('unhandled '+type);});}
const owners=()=>Object.values(session.bdTaskOwners||{});
(async()=>{
 session.bdTaskOwner={tabId:99};
 const [a,b]=await Promise.all([call('BD_TASK_ACQUIRE',1,A,{taskType:'invite'}),call('BD_TASK_ACQUIRE',2,B,{taskType:'invite'})]);assert(a.ok&&b.ok);assert.equal(owners().length,2);assert(!session.bdTaskOwner);
 for(const type of ['invite','collect']){const denied=await call('BD_TASK_ACQUIRE',3,A,{taskType:type});assert(!denied.ok);assert(denied.reason.includes('这个店铺已经有批量任务在运行'));assert(denied.reason.includes('IM标签页1'));}
 assert(!(await call('BD_TASK_ACQUIRE',3,nameOnly,{taskType:'invite'})).ok,'name fallback and ID identity of same shop must conflict');
 const differentId=S.identity({...A,shopId:'another-id'});const c=await call('BD_TASK_ACQUIRE',4,differentId,{taskType:'invite'});assert(c.ok,'different authoritative IDs may share a display name');await call('BD_TASK_RELEASE',4,differentId,{token:c.token});
 assert.equal((await call('BD_TASK_STATUS',1,A)).owner.token,a.token);assert.equal((await call('BD_TASK_STATUS',2,B)).owner.token,b.token);
 await call('BD_TASK_RELEASE',3,A,{token:a.token,releaseOwn:true});assert.equal(owners().length,2);
 now+=10000;assert((await call('BD_TASK_HEARTBEAT',1,A,{token:a.token})).ok);now+=21000;
 assert((await call('BD_TASK_STATUS',1,A)).owner);assert.equal((await call('BD_TASK_STATUS',2,B)).owner,null,'only stale B expires');
 const b2=await call('BD_TASK_ACQUIRE',2,B,{taskType:'collect'});assert(b2.ok);await call('BD_TASK_RESET',1,A);assert.equal(owners().length,1);assert.equal(owners()[0].token,b2.token);assert(notices.filter(([,m])=>m.type==='BD_TASK_RESET_NOTICE').every(([,m])=>m.shop.shopId===A.shopId));
 assert(!(await call('BD_TASK_HEARTBEAT',1,A,{token:a.token})).ok);assert.equal(owners()[0].token,b2.token);
 const a2=await call('BD_TASK_ACQUIRE',1,A,{taskType:'collect'});assert(a2.ok);assert(!(await call('BD_TASK_STATUS',1,A,{},'new-document')).owner);assert.equal(owners().length,1);
 tabs.delete(2);removed(2);await call('BD_TASK_STATUS',1,A);assert.equal(owners().length,0);tabs.set(2,{id:2,title:'IM标签页2',windowId:2});
 const missing=await call('BD_TASK_ACQUIRE',5,null,{taskType:'invite'});assert(!missing.ok&&missing.reason.includes('无法识别'));assert.equal(owners().length,0);
 // Scoped invitation deduplication, global daily cap and atomic reservations.
 const stamp=new Date(now).toISOString();local.bdInviteSent={legacy:{old:{at:stamp,status:'sent'}}};
 const send=(id,shop,name)=>call('BD_INVITE_WRITE',id,shop,{campaign:'event',name,record:{name,at:stamp,status:'sending'},dailyLimit:3});
 const writes=await Promise.all([send(1,A,'same'),send(2,B,'same')]);assert(writes.every(x=>x.ok));assert.equal((await call('BD_INVITE_DAILY')).count,3);
 const readA=await call('BD_INVITE_READ',1,A),readB=await call('BD_INVITE_READ',2,B);assert.equal(readA.all.event.same.shopScope.shopId,A.shopId);assert.equal(readB.all.event.same.shopScope.shopId,B.shopId);assert(readA.all.legacy.old);
 assert(!(await send(3,A,'overflow')).ok,'global daily cap must not become per-shop cap');
 assert((await call('BD_INVITE_READ',3,nameOnly)).all.event.same,'name alias reads the same store history');
 assert((await call('BD_INVITE_WRITE',1,A,{campaign:'event',name:'same',record:{name:'same',at:stamp,status:'sent'},dailyLimit:3})).ok);
 // Atomic record updates keep different shops and pre-existing records, no array lost updates.
 local.records=[{id:'old',updatedAt:stamp}];
 const upserts=await Promise.all([call('BD_RECORD_UPSERT',1,A,{records:[{id:'A',shopId:A.shopId,updatedAt:stamp,messages:['A']}]}),call('BD_RECORD_UPSERT',2,B,{records:[{id:'B',shopId:B.shopId,updatedAt:stamp,messages:['B']}]})]);assert(upserts.every(x=>x.ok));assert.deepEqual(local.records.map(r=>r.id).sort(),['A','B','old']);
 await call('BD_RECORD_UPSERT',1,A,{records:[{id:'A',updatedAt:'2020-01-01',messages:['stale']}]});assert.deepEqual(local.records.find(r=>r.id==='A').messages,['A']);
 await Promise.all([call('BD_CREATOR_UPSERT',1,A,{key:'creatorA',value:{updatedAt:stamp,name:'creatorA'}}),call('BD_CREATOR_UPSERT',2,B,{key:'creatorB',value:{updatedAt:stamp,name:'creatorB'}})]);assert.deepEqual(Object.keys(local.creators).sort(),['creatorA','creatorB']);
 for(const key of Object.keys(local))if(key.startsWith('bdInviteSent:'))delete local[key];local.bdInviteShopIndex={};local.bdInviteSent={legacy:{one:{at:stamp},two:{at:stamp}}};
 const lastSlot=await Promise.all([send(1,A,'last-a'),send(2,B,'last-b')]);assert.equal(lastSlot.filter(r=>r.ok).length,1,'only one shop can reserve the final global daily slot');assert.equal((await call('BD_INVITE_DAILY')).count,3);
 const success={eventId:'evt-1',at:new Date(now).toISOString(),steps:[{type:'text',text:'Hello',at:new Date(now).toISOString(),ok:true}]};assert((await call('BD_INVITE_SUCCESS',1,A,{name:'Creator',record:success})).ok);assert((await call('BD_INVITE_SUCCESS',1,A,{name:'Creator',record:success})).ok);assert.equal((await call('BD_INVITE_HISTORY',1,A,{name:'creator'})).record.eventId,'evt-1');assert.equal((await call('BD_INVITE_HISTORY',2,B,{name:'creator'})).record,null);const beforeRead=JSON.stringify(local);await call('BD_INVITE_HISTORY',1,A,{name:'creator'});assert.equal(JSON.stringify(local),beforeRead,'dry/history reads must not write success history');now+=91*86400000;assert.equal((await call('BD_INVITE_HISTORY',1,A,{name:'creator'})).record,null);const updateCode=fs.readFileSync(dir+'update-background.js','utf8');vm.runInContext(updateCode.slice(updateCode.indexOf('async function pruneBDInviteHistory('),updateCode.indexOf('async function setupBDUpdate(')),ctx);await ctx.pruneBDInviteHistory();assert(Object.keys(local).filter(k=>k.startsWith('bdInviteSuccess')).every(k=>Object.keys(local[k]).length===0));
 console.log('PASS: cross-shop concurrent invites; same-shop cross-type exclusion; ID/name aliases; owner tab reason; 10s heartbeat/30s expiry; store-only reset/close/refresh; isolated dedup + atomic global daily limit + records');
})().catch(e=>{console.error(e);process.exitCode=1;});

const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
let now=100000;class Clock extends Date{static now(){return now;}}
const handlers=[],session={},tabs=new Set([1,2]),notices=[];let removed;
const ctx={crypto,Date:Clock,console,chrome:{commands:{onCommand:{addListener(){}}},runtime:{onMessage:{addListener:f=>handlers.push(f)}},storage:{session:{get:async k=>({[k]:session[k]}),set:async o=>Object.assign(session,structuredClone(o)),remove:async k=>{delete session[k];}},local:{}},tabs:{get:async id=>{if(!tabs.has(id))throw Error('closed');return {id};},query:async()=>[...tabs].map(id=>({id})),sendMessage:async(id,msg)=>notices.push([id,msg]),onRemoved:{addListener:f=>removed=f}}}};
vm.createContext(ctx);const src=fs.readFileSync('outputs/bd-collector-step1-0.9.19/background.js','utf8');vm.runInContext(src.slice(src.indexOf('let taskQueue='),src.indexOf("chrome.runtime.onMessage.addListener((msg,sender,reply)=>{if(msg?.type!=='BD_OPEN_EXPORT'")),ctx);
const call=(type,id=1,extra={},doc='a')=>new Promise(resolve=>handlers[0]({type,...extra},{tab:{id},documentId:doc},resolve));
(async()=>{
 session.bdTaskOwner={tabId:2,documentId:'a',createdAt:now-60000,updatedAt:now-60000,token:'stale'};
 assert(!(await call('BD_TASK_STATUS')).owner,'one-minute-old lock must be removed');
 session.bdTaskOwner={tabId:2,documentId:'a'};assert(!(await call('BD_TASK_STATUS')).owner,'legacy no-timestamp lock must expire');
 const [a,b]=await Promise.all([call('BD_TASK_ACQUIRE',1,{kind:'批量邀请'}),call('BD_TASK_ACQUIRE',2)]);assert(a.ok&&!b.ok);assert(b.reason.includes('另一个标签页'));assert(b.reason.includes('锁创建于'));
 const token=a.token;now+=10000;assert((await call('BD_TASK_HEARTBEAT',1,{token})).ok);assert.equal(session.bdTaskOwner.updatedAt,now);
 now+=25000;assert((await call('BD_TASK_STATUS',2)).owner,'25 seconds since heartbeat remains held');
 await call('BD_TASK_RELEASE',2,{token});assert(session.bdTaskOwner,'other tab must not release');
 now+=6000;assert(!(await call('BD_TASK_STATUS',2)).owner,'31 seconds without beat expires');
 const second=await call('BD_TASK_ACQUIRE',2);assert(second.ok);await call('BD_TASK_RELEASE',1,{token});assert.equal(session.bdTaskOwner.token,second.token,'stale release cannot release newer lock');
 assert(!(await call('BD_TASK_HEARTBEAT',1,{token})).ok,'late heartbeat cannot resurrect expired owner');
 await call('BD_TASK_RESET',1);assert(!session.bdTaskOwner);assert.equal(notices.length,2);assert(notices.every(([,m])=>m.type==='BD_TASK_RESET_NOTICE'));
 const c=await call('BD_TASK_ACQUIRE',1);await call('BD_TASK_RELEASE',1,{token:c.token});assert(!session.bdTaskOwner);
 await call('BD_TASK_ACQUIRE',1);await call('BD_TASK_RELEASE',2,{releaseOwn:true});assert(session.bdTaskOwner,'explicit stop cannot release another tab');
 await call('BD_TASK_RELEASE',1,{releaseOwn:true});assert(!session.bdTaskOwner,'explicit stop releases own residual token');
 await call('BD_TASK_ACQUIRE',1);assert(!(await call('BD_TASK_STATUS',1,{},'new-document')).owner,'refresh cleans previous document');
 await call('BD_TASK_ACQUIRE',2);tabs.delete(2);removed(2);assert(!(await call('BD_TASK_STATUS',1)).owner,'closed owner removed');
 console.log('PASS lock: legacy/60s expiry, concurrent tabs, 10s beat, 30s lease, token ownership, stale heartbeat/release, reset broadcast, close/refresh');
})().catch(e=>{console.error(e);process.exitCode=1;});

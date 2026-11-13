'use strict';const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),crypto=require('crypto');
const P='outputs/bd-collector-step1-0.9.84/',H='claude-haiku-4-5-20251001',N='claude-sonnet-5-5';let config={},listener,requests=[],passed=0;
const ctx={crypto,console:{log(){}},AbortController,setTimeout,clearTimeout,ensureBDClientId:async()=> 'mock-client',BDC_STAGE1_CONTEXT:{verify:x=>x},chrome:{runtime:{id:'mock-extension',onMessage:{addListener:fn=>listener=fn}},storage:{local:{get:async()=>({config})}}},fetch:async(url,opts={})=>{requests.push({url,method:opts.method||'GET',body:opts.body?JSON.parse(opts.body):null});return{ok:true,status:200,json:async()=>url.endsWith('/api/health')?{version:'0.9.84'}:{ok:true}};}};
vm.createContext(ctx);vm.runInContext(fs.readFileSync(P+'ai-models.js','utf8'),ctx);vm.runInContext(fs.readFileSync(P+'ai-background.js','utf8'),ctx);
const msg=(type,id=H,extra={})=>new Promise(resolve=>listener({type,value:{modelId:id,contentBuild:'0.9.84-handoff-20261112',context:{},...extra}},{id:'mock-extension'},resolve));
const test=async(n,f)=>{await f();passed++;console.log('PASS',n);};
(async()=>{
 await test('preview forwards default Haiku to local prepare only',async()=>{assert((await msg('BD_AI_PREVIEW')).ok);assert.equal(requests.at(-1).body.modelId,H);assert(requests.at(-1).url.endsWith('/api/stage1-preview'));});
 await test('generate forwards frozen model ID; no model API called by extension',async()=>{assert((await msg('BD_AI_GENERATE',H,{previewId:'mock-ticket'})).ok);assert.equal(requests.at(-1).body.modelId,H);assert(requests.at(-1).url.endsWith('/api/stage1-reply'));assert(requests.every(x=>x.url.startsWith('http://127.0.0.1:8788/')));});
 await test('selection route forwards saved Sonnet without triggering generation',async()=>{config={aiModel:N};assert((await msg('BD_AI_SELECT_MODEL',N)).ok);assert.equal(requests.at(-1).body.modelId,N);assert(requests.at(-1).url.endsWith('/api/stage1-select-model'));});
 await test('old model rejected after storage switch before local/gateway request',async()=>{const n=requests.length,r=await msg('BD_AI_GENERATE',H);assert.equal(r.code,'AI_MODEL_SELECTION_CHANGED');assert.equal(requests.length,n);});
 await test('unlisted target is rejected without fetching',async()=>{const n=requests.length,r=await msg('BD_AI_PREVIEW','gpt-5.6-terra');assert(!r.ok);assert.equal(r.code,'AI_MODEL_NOT_ALLOWED');assert.equal(requests.length,n);});
 await test('killSwitch continues to block before any request',async()=>{config={aiModel:N,killSwitch:true};const n=requests.length,r=await msg('BD_AI_GENERATE',N);assert.equal(r.code,'AI_DISABLED');assert.equal(requests.length,n);});
 fs.writeFileSync(__dirname+'/model-background-results.json',JSON.stringify({passed,realModelCalls:0,allFetchesMocked:true},null,2));console.log({passed,realModelCalls:0});
})().catch(e=>{console.error(e);process.exitCode=1;});

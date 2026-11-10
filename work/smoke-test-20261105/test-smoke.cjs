'use strict';const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict');const S=require('./smoke-test.js');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bd-smoke-offline-'));let passed=0,sdkCalls=0;
const prepared={key:'sk-secret-offline-fixture',gateway:'https://model.hzysofti.cn',model:'claude-sonnet-5-5',policy:{route:{kind:'http-connect',host:'127.0.0.1',port:10913}},request:{model:'claude-sonnet-5-5',max_tokens:20,messages:[{role:'user',content:'请回复 OK'}]},transportHash:'fixture-not-real-network'};
const ok=(label,fn)=>{fn();passed++;console.log('PASS '+label);};
const response=(overrides={})=>({data:{id:'msg_offline',model:'claude-sonnet-5-5',stop_reason:'end_turn',usage:{input_tokens:11,output_tokens:1},content:[{type:'text',text:'OK'}],...overrides},response:{status:200},request_id:'req_offline'});
function clientFactory(output,error){return async()=>({messages:{create:(request,options)=>{sdkCalls++;assert.deepEqual(request,prepared.request);assert.equal(options.maxRetries,0);assert.equal(options.timeout,60000);return{withResponse:async()=>{if(error)throw error;return output;}};}}});}
(async()=>{
 const ledger=path.join(dir,'once.json');let r=await S.execute({prepared,ledger,clientFactory:clientFactory(response())});
 ok('payload contains only minimal user input, max20, no thinking/cache/system',()=>{assert.deepEqual(Object.keys(prepared.request),['model','max_tokens','messages']);assert.equal(sdkCalls,1);});
 ok('report retains HTTP/model/reply/token/request ID',()=>{assert(r.smokePassed);assert.equal(r.httpStatus,200);assert.equal(r.returnedModel,prepared.model);assert.equal(r.reply,'OK');assert.equal(r.inputTokens,11);assert.equal(r.outputTokens,1);assert.equal(r.requestId,'req_offline');});
 const original=fs.readFileSync(ledger,'utf8');r=await S.execute({prepared,ledger,clientFactory:clientFactory(response())});
 ok('one-shot receipt prevents accidental resend and preserves original',()=>{assert.equal(sdkCalls,1);assert(!r.smokePassed);assert.equal(r.exception.chain.code,'SMOKE_ALREADY_ATTEMPTED_DO_NOT_RESEND');assert.equal(fs.readFileSync(ledger,'utf8'),original);});
 const bottom=Object.assign(new Error('credential sk-secret-offline-fixture Authorization: secret'),{name:'Error',code:'ENOTFOUND',syscall:'getaddrinfo'});const middle=new TypeError('fetch failed',{cause:bottom});const error=Object.assign(new Error('Connection error.',{cause:middle}),{name:'APIConnectionError',status:401,requestID:'req_failed'});
 r=await S.execute({prepared,ledger:path.join(dir,'error.json'),clientFactory:clientFactory(null,error)});
 ok('failure retains HTTP status and all cause nodes without keys or headers',()=>{assert.equal(r.httpStatus,401);assert.equal(r.exception.exceptionNodes,3);assert.equal(r.exception.chain.cause.cause.code,'ENOTFOUND');assert(!/sk-secret|Authorization|credential/.test(JSON.stringify(r)));assert.equal(r.requestAttempts,1);});
 r=await S.execute({prepared,ledger:path.join(dir,'notok.json'),clientFactory:clientFactory(response({content:[{type:'text',text:'Not OK'}]}))});
 ok('HTTP200 alone is not smoke success',()=>{assert(!r.smokePassed);assert.equal(r.status,'response_received_needs_review');});
 r=await S.execute({prepared,ledger:path.join(dir,'mismatch.json'),clientFactory:clientFactory(response({model:'different-model'}))});
 ok('returned model mismatch stays pending, never switches model',()=>{assert(!r.smokePassed);assert(!r.modelMatchesConfigured);});
 r=await S.execute({prepared,ledger:path.join(dir,'truncated.json'),clientFactory:clientFactory(response({stop_reason:'max_tokens'}))});
 ok('truncated response is held, no retry',()=>{assert(!r.smokePassed);assert.equal(r.retries,0);assert.equal(r.requestAttempts,1);});
 const redact=S.redact({a:'sk-secret-offline-fixture',b:'Bearer abcdef12345678',headers:undefined},prepared.key);ok('known secret and auth strings redacted from returned report',()=>{assert.equal(redact.a,'[REDACTED]');assert.equal(redact.b,'[REDACTED]');});
 fs.rmSync(dir,{recursive:true});const report={passed,realModelCalls:0,mockSDKCalls:sdkCalls};fs.writeFileSync(path.join(__dirname,'offline-test-results.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1;});

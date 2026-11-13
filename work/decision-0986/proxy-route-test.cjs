'use strict';
const assert=require('assert/strict'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const S=path.resolve('outputs/BD监控-0.9.86'),AP=require(S+'/ai-proxy-route.js'),POL=require(S+'/network/proxy-policy.cjs');
const {createStage1}=require(S+'/stage1-service.js'),C=require(S+'/stage1-context.js');
let passed=0,calls=0;const results=[];
function ok(name,fn){fn();passed++;results.push(name);console.log('PASS',name);}
const proxy=port=>({route:POL.select({system:{HTTPSEnable:1,HTTPSProxy:'127.0.0.1',HTTPSPort:port},env:{}})});
function fails(policy,code){assert.throws(()=>AP.validate(policy),e=>e.code===code);}
ok('旧端口与当前系统端口均由既有策略读取，不固定10913',()=>{for(const n of [10913,10919,10922]){const p=proxy(n);assert.equal(AP.read(()=>p),p);assert.equal(p.route.port,n);}});
ok('localhost和IPv6本机代理仍使用HTTP CONNECT',()=>{for(const host of ['localhost','::1'])assert.equal(AP.validate({route:{kind:'http-connect',host,port:10919}}).route.host,host);});
ok('没有代理时阻断，不回退直连或旧端口',()=>fails({route:{kind:'direct',source:'existing-no-proxy-configured'}},'AI_PROXY_NOT_CONFIGURED'));
ok('NO_PROXY明确直连时不擅自绕过配置',()=>{const p={route:POL.select({system:{},env:{HTTPS_PROXY:'http://127.0.0.1:10919',NO_PROXY:'model.hzysofti.cn'}})};const s=AP.status(()=>p);assert(!s.ok);assert(s.reason.includes('NO_PROXY'));});
ok('远程代理不能被静默采用，诊断不暴露其地址',()=>{const p={route:{kind:'http-connect',host:'private-proxy.invalid',port:1234}};fails(p,'AI_PROXY_REMOTE_NOT_ALLOWED');assert(!JSON.stringify(AP.status(()=>p)).includes('private-proxy.invalid'));});
ok('不扩大到SOCKS或HTTPS代理传输',()=>{for(const kind of ['socks5','https-connect'])fails({route:{kind,host:'127.0.0.1',port:10919}},'AI_PROXY_UNSUPPORTED');});
ok('端口缺失/字符串/越界均阻断',()=>{for(const port of [0,-1,65536,NaN,'10919',undefined])fails({route:{kind:'http-connect',host:'127.0.0.1',port}},'AI_PROXY_INVALID_ENDPOINT');});
ok('不更换网关，不发送代理认证',()=>{fails({route:{...proxy(10919).route,targetHost:'other.invalid'}},'AI_PROXY_TARGET_CHANGED');fails({route:{...proxy(10919).route,proxyAuthSent:true}},'AI_PROXY_AUTH_UNSUPPORTED');});
ok('PAC/代理读取失败显示具体原因且不带任意异常原文',()=>{for(const code of ['PAC_EFFECTIVE_PROXY_REQUIRED','SYSTEM_PROXY_READ_FAILED','PROXY_AUTH_NOT_ALLOWED_IN_DIAGNOSTIC']){const r=AP.status(()=>{throw Object.assign(new Error('PRIVATE_UNTRUSTED_VALUE'),{code});});assert(!r.ok);assert(r.reason);assert(!JSON.stringify(r).includes('PRIVATE_UNTRUSTED_VALUE'));}});
ok('读取配置不宣称网关/模型已验证，历史端口比较如实显示',()=>{const r=AP.status(()=>proxy(10919),proxy(10913).route);assert(r.ok);assert.equal(r.networkChecked,false);assert.equal(r.modelChecked,false);assert.equal(r.routeMatchesHistoricalSmoke,false);assert(AP.status(()=>proxy(10913),proxy(10913).route).routeMatchesHistoricalSmoke);});
ok('受保护传输文件与上一版及冒烟证明完全一致',()=>{const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');const h=hash(S+'/network/shared-transport.cjs');assert.equal(h,hash('outputs/BD监控-0.9.79/network/shared-transport.cjs'));assert.equal(h,JSON.parse(fs.readFileSync(S+'/gateway-smoke-proof.json')).transportImplementationHash);});

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bd80-proxy-'));
for(const f of ['reply-lib.js','gateway-smoke-proof.json','stage1-settings.json','human-test-manuals.json'])fs.copyFileSync(S+'/'+f,tmp+'/'+f);
fs.symlinkSync(S+'/local-knowledge',tmp+'/local-knowledge','dir');
let chosen=proxy(10919),lastPort;
const svc=createStage1({root:tmp,policyReader:()=>chosen,clientFactory:async p=>{
  lastPort=p.route.port;
  return {messages:{create:request=>({withResponse:async()=>{calls++;
    const body=JSON.parse(request.messages[0].content);
    const r={local:'Dear, thank you for your interest. Please let us know your question about the process.',en:'Dear, thank you for your interest. Please let us know your question about the process.',zh:'亲爱的，感谢关注，请告诉我们你对流程的问题。',why:'STD1',risk:'low',decisionFollowed:true};
    return {data:{model:'claude-haiku-4-5-20251001',id:'mock-proxy80',stop_reason:'end_turn',usage:{input_tokens:1200,output_tokens:400},content:[{type:'text',text:JSON.stringify({analysis:{stage:body.stage||'寄样'},replies:[r,r,r],best:1,handoff:false,reason:''})}]},response:{status:200},request_id:'mock-proxy80'};
  }})}};
}});
function input(){return{clientId:'anonymous-proxy-test',conversationToken:'anon-conversation',shopCode:'PH',shop:'Bao Daren PH',shopId:'8647201452420596813',shopRegion:'PH',category:'箱包',context:C.prepare([{sender:'creator',text:'Hello, may I request a sample to collaborate?'}])};}
async function send(){const p=await svc.preview(input());assert(p.ok,JSON.stringify(p));return svc.reply({clientId:'anonymous-proxy-test',conversationToken:'anon-conversation',previewId:p.previewId,manual:true});}
(async()=>{try{
  ok('服务状态检查只读配置，不调用模型',()=>{const s=svc.status();assert.equal(s.proxy.route.port,10919);assert(s.proxy.ok);assert.equal(calls,0);});
  let r=await send();ok('实际preview→reply链路把10919传给SDK工厂，不再AI_PROXY',()=>{assert(r.ok,JSON.stringify(r));assert(r.modelReturned);assert.equal(lastPort,10919);assert.equal(calls,1);});
  chosen=proxy(10922);r=await send();ok('下次请求重新读取当前配置，没有缓存旧端口',()=>{assert(r.ok);assert.equal(lastPort,10922);assert.equal(calls,2);});
  chosen={route:{kind:'direct',source:'existing-no-proxy-configured'}};r=await send();ok('代理关闭时只有明确失败提示，未调用SDK，规则流程不被更改',()=>{assert(!r.ok);assert.equal(r.code,'AI_PROXY_NOT_CONFIGURED');assert(r.reason.includes('开启'));assert.equal(r.diagnostics.apiAttempted,false);assert.equal(calls,2);});
  chosen=proxy(10919);r=await send();ok('代理恢复后下一次手动请求可继续，无自动重试',()=>{assert(r.ok);assert.equal(calls,3);});
  const logs=fs.readFileSync(tmp+'/stage1-calls.jsonl','utf8'),rows=logs.trim().split('\n').map(JSON.parse);
  ok('日志保留本机路由技术字段，不含聊天或候选正文',()=>{assert.equal(rows[0].proxyRoute.port,10919);assert.equal(rows[1].proxyRoute.port,10922);assert(!logs.includes('Hello, may I request'));assert(!logs.includes('thank you for your interest'));assert.equal(rows[2].httpCalls,0);});
  const summary={version:'0.9.86',passed,tests:results,mockModelCalls:calls,realModelCalls:0,realSends:0};
  fs.writeFileSync(path.join(__dirname,'proxy-route-results.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});

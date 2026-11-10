'use strict';
// Only --execute may make ONE request. Importing this file never reads keys or opens a socket.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const WORKSPACE=path.resolve(__dirname,'../..');
const SERVER=path.join(WORKSPACE,'outputs/BD监控-0.9.51');
const POLICY=require(path.join(SERVER,'network/proxy-policy.cjs'));
const TRANSPORT=require(path.join(SERVER,'network/shared-transport.cjs'));
const SAFE=require(path.join(SERVER,'network/safe-errors.cjs'));
const LEDGER=path.join(__dirname,'smoke-attempt.json');
const problem=code=>Object.assign(new Error(code),{code});
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
function config({env=process.env,policyReader=POLICY.readPolicy}={}){
 const cfg=JSON.parse(fs.readFileSync(path.join(SERVER,'ai-config.json'),'utf8'));
 // This is exactly BD_ENV_DIR from the running server's startup command.
 const envFile=path.join(WORKSPACE,'outputs/BD监控-0.9.45/.env');
 const vars={};for(const line of fs.readFileSync(envFile,'utf8').split(/\r?\n/)){
  const m=line.match(/^\s*(ANTHROPIC_API_KEY|ANTHROPIC_BASE_URL)\s*=\s*(.*?)\s*$/);
  if(m)vars[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');
 }
 const key=vars.ANTHROPIC_API_KEY;
 if(env.ANTHROPIC_API_KEY&&env.ANTHROPIC_API_KEY!==key)throw problem('SHELL_API_KEY_CONFLICT_WITH_MONITOR_ENV');
 const gateway=new URL(env.ANTHROPIC_BASE_URL||vars.ANTHROPIC_BASE_URL||POLICY.target.origin);
 if(gateway.origin!==POLICY.target.origin||!['','/','/v1','/v1/'].includes(gateway.pathname)||gateway.username||gateway.password||gateway.search||gateway.hash)throw problem('GATEWAY_CONFIG_MISMATCH');
 if(cfg.model!=='claude-sonnet-5-5')throw problem('MODEL_CONFIG_MISMATCH');
 if(!key)throw problem('API_KEY_NOT_CONFIGURED');
 const policy=policyReader();
 // Do not guess a replacement proxy, silently connect directly, or change the system settings.
 if(policy.route?.kind!=='http-connect'||policy.route.host!=='127.0.0.1'||policy.route.port!==10913||policy.route.targetHost!=='model.hzysofti.cn'||policy.route.targetPort!==443)throw problem('EXPECTED_PROXY_127_0_0_1_10913_NOT_ACTIVE');
 const request={model:cfg.model,max_tokens:20,messages:[{role:'user',content:'请回复 OK'}]};
 return{key,gateway:POLICY.target.origin,model:cfg.model,policy,request,envFile,transportHash:sha(fs.readFileSync(path.join(SERVER,'network/shared-transport.cjs')))};
}
function identifier(v){return typeof v==='string'&&/^[A-Za-z0-9_.:-]{1,160}$/.test(v)&&!/^sk[-_]/i.test(v)?v:null;}
function redact(value,key){
 const secret=typeof key==='string'&&key?key:null;
 return JSON.parse(JSON.stringify(value,(_,v)=>typeof v==='string'?(secret?v.split(secret).join('[REDACTED]'):v).replace(/\bsk[-_][A-Za-z0-9_-]{8,}\b/g,'[REDACTED]').replace(/(?:Bearer|Basic)\s+[A-Za-z0-9+/=_-]{8,}/gi,'[REDACTED]'):v));
}
async function execute({prepared,clientFactory,ledger=LEDGER,clock=Date.now}={}){
 let c,start=clock();const receipt={schema:'one-shot-smoke-v1',at:new Date().toISOString(),configuredModel:null,gateway:null,requestContent:'请回复 OK',maxTokens:20,requestAttempts:0,fetchCalls:0,probes:0,retries:0,httpStatus:null,returnedModel:null,reply:null,inputTokens:null,outputTokens:null,usage:null,requestId:null,providerMessageId:null,elapsedMs:0,status:'precheck',smokePassed:false,cost:null,costStatus:'待账单核对',authHeadersLogged:false};
 let reserved=false;
 try{
  if(fs.existsSync(ledger))throw problem('SMOKE_ALREADY_ATTEMPTED_DO_NOT_RESEND');
  c=prepared||config();receipt.configuredModel=c.model;receipt.gateway=c.gateway;receipt.proxy={kind:c.policy.route.kind,host:c.policy.route.host,port:c.policy.route.port};receipt.requestHash=sha(JSON.stringify(c.request));receipt.transportImplementationHash=c.transportHash;
  const client=clientFactory?await clientFactory(c,receipt):TRANSPORT.createSDKClient(c.policy,c.key).withOptions({maxRetries:0,timeout:60000,fetch:async(input,init)=>{
   receipt.fetchCalls++;if(receipt.fetchCalls>1)throw problem('SECOND_HTTP_REQUEST_BLOCKED');
   const response=await TRANSPORT.makeFetch(c.policy)(input,init);
   receipt.httpStatus=response.status;receipt.requestId=identifier(response.headers.get('request-id')||response.headers.get('x-request-id'));
   return response;
  }});
  // Exclusive one-shot receipt is written BEFORE the request, to prevent repeat billing.
  fs.writeFileSync(ledger,JSON.stringify({...receipt,status:'started_unknown',requestAttempts:1},null,2)+'\n',{flag:'wx',mode:0o600});reserved=true;
  receipt.requestAttempts=1;start=clock();
  const {data,response,request_id}=await client.messages.create(c.request,{maxRetries:0,timeout:60000}).withResponse();
  receipt.httpStatus=response.status;receipt.returnedModel=identifier(data.model);
  receipt.reply=(data.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('\n').slice(0,2000);
  receipt.inputTokens=data.usage?.input_tokens??null;receipt.outputTokens=data.usage?.output_tokens??null;
  // Only numerical usage fields; no arbitrary provider metadata/headers are persisted.
  receipt.usage=Object.fromEntries(Object.entries(data.usage||{}).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)));
  receipt.requestId=identifier(request_id)||receipt.requestId;receipt.providerMessageId=identifier(data.id);receipt.stopReason=identifier(data.stop_reason);
  receipt.modelMatchesConfigured=data.model===c.model;
  receipt.smokePassed=response.status>=200&&response.status<300&&receipt.reply.trim()==='OK'&&receipt.modelMatchesConfigured&&data.stop_reason!=='max_tokens';
  receipt.status=receipt.smokePassed?'succeeded':'response_received_needs_review';
 }catch(e){
  if(Number.isInteger(e.status))receipt.httpStatus=e.status;
  receipt.requestId=SAFE.providerId(e)||receipt.requestId;receipt.status=reserved?'failed_no_retry':'precheck_failed_no_request';receipt.exception=SAFE.safeErrors(e);
  if(e.transportTrace)receipt.transportLayers=(e.transportTrace.layers||[]).map(x=>({layer:x.layer,status:x.status,elapsedMs:x.elapsedMs,exception:x.exception||null}));
 }finally{
  receipt.elapsedMs=clock()-start;receipt.authorizationClosed=reserved;const safe=redact(receipt,c?.key);
  if(reserved)fs.writeFileSync(ledger,JSON.stringify(safe,null,2)+'\n',{mode:0o600});
  // No approval mutation, batch resume, server restart, or other model requests.
  return safe;
 }
}
module.exports={config,execute,redact,identifier};
if(require.main===module){
 if(process.argv.length!==3||process.argv[2]!=='--execute'){
  console.log('未发送请求。仅由负责人在普通Mac终端执行：node smoke-test.js --execute。只发一次“请回复 OK”，max_tokens=20，0重试。');
  process.exitCode=2;
 }else execute().then(r=>{console.log(JSON.stringify(r,null,2));if(!r.smokePassed)process.exitCode=1;}).catch(()=>{console.error('本地输出失败；请核对smoke-attempt.json，禁止盲目重发。');process.exitCode=1;});
}

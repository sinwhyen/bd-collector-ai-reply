'use strict';
// Offline only: no SDK, fetch or model endpoint is used. Fake SDK factory records request contract.
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict'),crypto=require('crypto'),cp=require('child_process');
const S=path.resolve('outputs/BD监控-0.9.81'),P=path.resolve('outputs/bd-collector-step1-0.9.81'),T=require(S+'/network/shared-transport.cjs'),{createStage1}=require(S+'/stage1-service.js'),C=require(S+'/stage1-context.js');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),protectedFile=S+'/network/shared-transport.cjs',before=hash(protectedFile),tests=[];
const ok=(name,fn)=>{fn();tests.push(name);console.log('PASS',name);};
const data=JSON.parse(fs.readFileSync(__dirname+'/public-pricing.json')),model=data.data.find(x=>x.model_name==='gpt-5.6-terra');
ok('网关公开目录准确列出目标 ID，未把 GPT-6.1 Terra 混入',()=>{assert(model);assert.deepEqual(model.supported_endpoint_types,['openai']);});
ok('网关声明的目标接口为 Chat Completions',()=>{assert.equal(data.supported_endpoint.openai.path,'/v1/chat/completions');assert.equal(data.supported_endpoint.openai.method,'POST');});
ok('网关基础地址仍固定为原地址',()=>assert.equal(require(S+'/network/proxy-policy.cjs').target.origin,'https://model.hzysofti.cn'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bd-migration-audit-'));
for(const f of ['reply-lib.js','gateway-smoke-proof.json','stage1-settings.json','human-test-manuals.json'])fs.copyFileSync(S+'/'+f,tmp+'/'+f);
fs.symlinkSync(S+'/local-knowledge',tmp+'/local-knowledge','dir');
let modelReturned='claude-sonnet-5-5',errorStatus=null,requests=0,actual;
const policy={route:{kind:'http-connect',host:'127.0.0.1',port:10919,source:'macOS-HTTPS-proxy',targetHost:'model.hzysofti.cn',targetPort:443}};
const svc=createStage1({root:tmp,policyReader:()=>policy,clientFactory:async()=>({messages:{create:req=>({withResponse:async()=>{requests++;actual=req;if(errorStatus)throw Object.assign(new Error('mock safe gateway error'),{status:errorStatus});return{data:{model:modelReturned,content:[{type:'text',text:'{}'}],usage:{input_tokens:10,output_tokens:2},stop_reason:'end_turn'},response:{status:200},request_id:'mock-contract-audit'};}})}})});
const input={clientId:'mock-client',conversationToken:'mock-conversation',shopCode:'PH',shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',context:C.prepare([{sender:'creator',text:'Hello, I would like to learn about collaboration.'}])};
async function send(){const p=await svc.preview(input);assert(p.ok);return{p,r:await svc.reply({manual:true,clientId:input.clientId,conversationToken:input.conversationToken,previewId:p.previewId})};}
(async()=>{try{
 let calls=0;await assert.rejects(T.makeFetch(policy,{requestImpl:()=>{calls++;throw Error('must not be called');},connector:()=>{throw Error('must not connect');}})('https://model.hzysofti.cn/v1/chat/completions',{method:'POST',body:'{}'}),e=>e.code==='SDK_ENDPOINT_OUT_OF_SCOPE');
 ok('新协议会在受保护模块内被拦，网络请求数为0',()=>assert.equal(calls,0));
 const {p}=await send();
 ok('实际预览和最终请求目前硬编码为 Sonnet；配置和状态一致但不可只改配置',()=>{assert.equal(p.inputPreview.model,'claude-sonnet-5-5');assert.equal(actual.model,p.inputPreview.model);assert.equal(svc.status().model,actual.model);assert(fs.readFileSync(S+'/stage1-materials.js','utf8').includes("model:'claude-sonnet-5-5'"));});
 ok('当前材料结构和解析仍为 Anthropic Messages',()=>{assert.equal(typeof actual.system,'string');assert.equal(actual.messages[0].role,'user');assert.equal(actual.max_tokens,2400);assert(!('max_completion_tokens' in actual));});
 ok('未发送未经验证的 thinking、reasoning 或缓存参数',()=>{for(const k of ['thinking','reasoning','reasoning_effort','cache_control','prompt_cache_key'])assert(!(k in actual));assert(!JSON.stringify(actual).includes('"cache_control"'));});
 modelReturned='gpt-5.6-terra';const mismatch=await send();ok('模型身份校验仍生效，不能把目标返回当作旧模型',()=>assert.equal(mismatch.r.code,'AI_MODEL_MISMATCH'));
 errorStatus=503;const prior=requests,fail=await send();ok('503 保留错误身份，Mock 调用只有1次，没有自动重试',()=>{assert.equal(fail.r.code,'AI_GATEWAY_503');assert.equal(requests,prior+1);});
 const logs=fs.readFileSync(tmp+'/stage1-calls.jsonl','utf8');ok('技术日志不写入模拟聊天或完整请求',()=>{assert(!logs.includes('I would like to learn about collaboration'));assert(!logs.includes('"messages"'));assert(!logs.includes('"system"'));});
 ok('受保护传输哈希与冒烟证明及检查前一致',()=>{assert.equal(hash(protectedFile),before);assert.equal(before,JSON.parse(fs.readFileSync(S+'/gateway-smoke-proof.json')).transportImplementationHash);});
 ok('新版编号未占用，当前版本及模型完全未改',()=>{assert(!fs.existsSync('outputs/bd-collector-step1-0.9.82'));assert.equal(JSON.parse(fs.readFileSync(P+'/manifest.json')).version,'0.9.81');assert.equal(JSON.parse(fs.readFileSync(S+'/ai-config.json')).model,'claude-sonnet-5-5');});
 for(const f of [__filename,__dirname+'/read-public-metadata.cjs'])cp.execFileSync(process.execPath,['--check',f]);
 const out={status:'protocol_conflict_not_installed',candidateVersion:'0.9.82',installedVersion:'0.9.81',tests,passed:tests.length,syntaxChecked:2,mockRequests:requests,realModelRequests:0,modelEndpointNetworkCalls:0,publicMetadataGets:3,protectedTransportHashBefore:before,protectedTransportHashAfter:hash(protectedFile),runtimeFilesModified:0,serviceRestarted:false};
 fs.writeFileSync(__dirname+'/offline-results.json',JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify({passed:tests.length,mockRequests:requests,realModelRequests:0,hashUnchanged:true}));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}})().catch(e=>{console.error(e.name,e.message);process.exitCode=1;});

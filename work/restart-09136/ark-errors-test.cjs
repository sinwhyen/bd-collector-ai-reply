'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const service=path.resolve(process.argv[2]);
const root=fs.mkdtempSync(path.join(os.tmpdir(),'bd-ark-errors-'));
// The fixture must never use a developer's provider credentials.
process.env.ARK_API_KEY='fixture-only';
process.env.BD_ENV_DIR=root;
process.env.LOCALAPPDATA=root;
const {createStage1}=require(path.join(service,'stage1-service.js'));
const {prepare}=require(path.join(service,'stage1-context.js'));

const systemError=code=>Object.assign(new Error('not-for-the-ui'),{code});
const networkException=cause=>()=>{throw new TypeError('fetch failed',{cause});};
const aggregate=(...codes)=>new AggregateError(codes.map(systemError));
async function run() {
  for(const name of ['reply-lib.js','gateway-smoke-proof.json','stage1-settings.json','human-test-manuals.json'])
    fs.copyFileSync(path.join(service,name),path.join(root,name));
  fs.symlinkSync(path.join(service,'local-knowledge'),path.join(root,'local-knowledge'),'junction');
  const data={modelId:'doubao-seed-2-1-lite-260915',clientId:'restart-fixture',conversationToken:'abc',shopCode:'PH',shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',context:prepare([{sender:'creator',text:'Hello, may I request a sample to collaborate?'}])};
  let calls=0, respond;
  const app=createStage1({root,arkFetch:async()=>{calls++;return respond();}});
  const cases=[
    [networkException(systemError('EAI_AGAIN')), 'AI_NETWORK','before_send',true,'EAI_AGAIN'],
    [networkException(aggregate('ECONNREFUSED','ENETUNREACH')), 'AI_NETWORK','before_send',true,'ECONNREFUSED'],
    [networkException(systemError('UND_ERR_CONNECT_TIMEOUT')), 'AI_TIMEOUT','before_send',true,'UND_ERR_CONNECT_TIMEOUT'],
    [networkException(systemError('CERT_HAS_EXPIRED')), 'AI_NETWORK','before_send',true,'CERT_HAS_EXPIRED'],
    [networkException(aggregate('ENETUNREACH','ECONNRESET')), 'AI_NETWORK','request',false,'ECONNRESET'],
    [networkException(aggregate('ENETUNREACH','CUSTOM_FAILURE')), 'AI_NETWORK','request',false,'ENETUNREACH'],
    [networkException(systemError('ETIMEDOUT')), 'AI_TIMEOUT','request',false,'ETIMEDOUT'],
    [()=>{throw new DOMException('','TimeoutError');}, 'AI_TIMEOUT','request',false,'TimeoutError'],
    [()=>new Response('bad'), 'AI_NETWORK','response',false,'SyntaxError'],
    [()=>new Response(new ReadableStream({start(c){c.error(systemError('ENOTFOUND'));}})), 'AI_NETWORK','response',false,'ENOTFOUND'],
    [()=>new Response('unauthorized',{status:401}), 'AI_GATEWAY_401',null,false,null]
  ];
  for(const [reply,code,phase,beforeSend,label] of cases){
    respond=reply;
    const p=await app.preview(data);
    assert.equal(p.ok,true,p.reason);
    const before=calls;
    const r=await app.reply({...data,manual:true,previewId:p.previewId});
    assert.equal(calls,before+1,'Retries would duplicate this request');
    assert.equal(r.code,code,r.reason);
    const t=r.diagnostics.arkTransport;
    if(phase===null) assert.equal(t,undefined);
    else {
      assert.equal(t.phase,phase);
      assert.equal(t.retrySafeBeforeSend,beforeSend);
      assert.ok(r.reason.includes(label),r.reason);
      if (phase==='response') assert.equal(r.diagnostics.httpStatus,200);
    }
    assert.ok(!JSON.stringify(r).includes('not-for-the-ui'));
  }
  assert.equal(calls,cases.length);
  console.log('通过 '+calls+' 项服务预览→单次豆包请求→用户提示测试。');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const service = process.env.BD_TEST_SERVICE;
const { createStage1 } = require(path.join(service, 'stage1-service.js'));
const context = require(path.join(service, 'stage1-context.js'));
const { MODEL: doubao } = require(path.join(service, 'ark-chat.js'));
const { DEFAULT: haiku } = require(path.join(service, 'ai-models.js'));
const reply = {
  local: 'Thank you for your interest!', en: 'Thank you for your interest!',
  zh: '感谢关注！', why: 'STD1', risk: 'low', decisionFollowed: true,
};
const output = {
  analysis: { stage:'寄样', intent:'咨询合作', concerns:[], confirmedConditions:[],
    promises:[], nextStep:'解答疑问', conflicts:[], needsConfirmation:[], cooperationType:'待确认', scenario:'示例' },
  replies: [reply, reply, reply], best: 1, handoff: false, reason: '',
};
const valid = () => Response.json({
  id:'sample', model:doubao, choices:[{ finish_reason:'stop', message:{content:JSON.stringify(output)} }],
  usage:{prompt_tokens:13, completion_tokens:10},
});

async function run() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'bd-doubao-switch-'));
  try {
    for (const name of ['reply-lib.js','gateway-smoke-proof.json','stage1-settings.json','human-test-manuals.json']) {
      fs.copyFileSync(path.join(service,name),path.join(tmp,name));
    }
    fs.symlinkSync(path.join(service,'local-knowledge'),path.join(tmp,'local-knowledge'),'junction');
    const settingsFile=path.join(tmp,'stage1-settings.json');
    const settings=JSON.parse(fs.readFileSync(settingsFile));
    fs.writeFileSync(settingsFile,JSON.stringify({...settings,autoRecommendOnOpen:true}));
    let respond=valid, arkCalls=[], claudeCalls=[];
    const key='fake-ark-key-for-switch-test';
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ARK_API_KEY;
    const app=createStage1({
      root:tmp,
      policyReader:()=>({route:{kind:'http-connect',host:'127.0.0.1',port:10900}}),
      arkFetch:async(url,init)=>{
        assert.equal(url,'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
        assert.equal(init.headers.Authorization,'Bearer '+key);
        assert.equal(init.redirect,'error');
        arkCalls.push(JSON.parse(init.body));
        return respond();
      },
      clientFactory:async()=>({messages:{create:req=>({withResponse:async()=>{
        claudeCalls.push(req);
        return {response:{status:200},request_id:'mock-claude',data:{model:req.model,stop_reason:'end_turn',
          content:[{type:'text',text:JSON.stringify(output)}],usage:{input_tokens:9,output_tokens:10}}};
      }})}}),
    });
    const input={clientId:'switch-test',conversationToken:'abc',shopCode:'PH',shop:'Bao Daren PH',
      shopRegion:'PH',category:'箱包',context:context.prepare([{sender:'creator',text:'Hello, may I request a sample to collaborate?'}])};
    async function preview(modelId) {
      const p=await app.preview({...input,modelId});
      assert.equal(p.ok,true,p.reason);
      assert(!JSON.stringify(p).includes(key));
      return p;
    }
    const generate=(p,trigger={manual:true})=>app.reply({...trigger,clientId:input.clientId,
      conversationToken:input.conversationToken,modelId:p.model,previewId:p.previewId});
    assert.equal((await preview()).model,haiku);
    const noKey=await generate(await preview(doubao));
    assert.equal(noKey.code,'ARK_NO_KEY');
    assert.equal(noKey.diagnostics.apiAttempted,false);
    process.env.ARK_API_KEY=key;
    const p=await preview(doubao);
    assert.equal(arkCalls.length,0);
    assert.equal(p.inputPreview.response_format.json_schema.strict,true);
    assert(p.inputPreview.response_format.json_schema.schema.required.includes('replies'));
    assert.equal(p.inputPreview.messages[0].role,'system');
    const result=await generate(p);
    assert.equal(result.ok,true,result.reason);
    assert.equal(result.replies.length,3);
    assert.deepEqual(arkCalls,[p.inputPreview]);
    assert(!JSON.stringify(result).includes(key));
    assert.equal((await generate(await preview(doubao),{trigger:'conversation_open'})).ok,true);
    respond=()=>new Response('',{status:401});
    assert.equal((await generate(await preview(doubao))).code,'AI_GATEWAY_401');
    respond=()=>{throw new DOMException('test','TimeoutError');};
    assert.equal((await generate(await preview(doubao))).code,'AI_TIMEOUT');
    const old=await preview(doubao);
    app.selectModel({clientId:input.clientId,modelId:haiku});
    assert.equal((await generate(old)).code,'AI_PREVIEW_EXPIRED');
    assert.equal(arkCalls.length,4);
    let release,signalEntered;
    const entered=new Promise(resolve=>{signalEntered=resolve;});
    respond=()=>new Promise(resolve=>{release=()=>resolve(valid());signalEntered();});
    const pending=generate(await preview(doubao));
    await entered;
    app.selectModel({clientId:input.clientId,modelId:haiku});
    release();
    assert.equal((await pending).code,'AI_MODEL_SELECTION_CHANGED');
    assert.equal(claudeCalls.length,0);
    const back=await generate(await preview(haiku));
    assert.equal(back.ok,true,back.reason);
    assert.equal(back.model,haiku);
    assert.equal(claudeCalls.length,1);
    assert.equal(arkCalls.length,5);
    console.log('PASS model switch, manual and auto generation, payload parity, missing and invalid keys, timeout and stale results.');
  } finally {
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});

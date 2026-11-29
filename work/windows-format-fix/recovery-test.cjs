'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const serviceDir = process.env.BD_TEST_SERVICE;
assert(serviceDir && path.isAbsolute(serviceDir), 'Set BD_TEST_SERVICE to the absolute prepared service directory');
const {createStage1} = require(path.join(serviceDir, 'stage1-service.js'));
const context = require(path.join(serviceDir, 'stage1-context.js'));
const candidate = {
  local: 'Thank you for your interest. What would you like to know?',
  en: 'Thank you for your interest. What would you like to know?',
  zh: '感谢关注，您想了解什么？', why: 'STD1', risk: 'low', decisionFollowed: true,
};
const complete = {
  analysis: {stage:'寄样', intent:'咨询合作', concerns:[], confirmedConditions:[], promises:[], nextStep:'解答疑问',
    conflicts:[], needsConfirmation:[], cooperationType:'待确认', scenario:'示例'},
  replies: [candidate, candidate, candidate], best: 1, handoff: false, reason: '',
};
const toolName = 'submit_bd_replies';
const plain = value => ({stop_reason:'end_turn', content:[{type:'text', text:JSON.stringify(value)}]});
const form = (name, input) => ({stop_reason:'tool_use', content:[{type:'tool_use', id:'test-form', name, input}]});

async function run() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'bd-form-recovery-'));
  try {
    for (const name of ['reply-lib.js','gateway-smoke-proof.json','stage1-settings.json','human-test-manuals.json']) {
      fs.copyFileSync(path.join(serviceDir,name), path.join(tmp,name));
    }
    fs.symlinkSync(path.join(serviceDir,'local-knowledge'),path.join(tmp,'local-knowledge'),'junction');
    let now = Date.now(), nextResult, requests = [];
    const svc = createStage1({
      root:tmp, clock:()=>now, policyReader:()=>({route:{kind:'http-connect',host:'127.0.0.1',port:10900}}),
      clientFactory:async()=>({messages:{create:request=>({
        withResponse:async()=>{
          requests.push(request);
          return {response:{status:200},request_id:'mock',data:{...nextResult,model:request.model,usage:{input_tokens:13,output_tokens:11}}};
        },
      })}}),
    });
    const input = {
      clientId:'clientA',shopCode:'PH',shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',
      context:context.prepare([{sender:'creator',text:'Hello, may I request a sample to collaborate?'}]),
    };
    async function send(token, useForm, simulatedOutput, overrides={}) {
      const count = requests.length;
      const details = {...input, ...overrides, conversationToken:token};
      const p = await svc.preview(details);
      assert.equal(p.ok, true, p.reason);
      assert.equal(requests.length, count, 'preview should never bill');
      if (useForm) {
        assert.deepEqual(p.inputPreview.tools.map(t=>t.name),[toolName]);
        assert.equal(p.inputPreview.tool_choice.name,toolName);
        assert.equal(p.inputPreview.tool_choice.type,'tool');
        assert.equal(p.inputPreview.output_format,undefined);
      } else {
        assert.equal(p.inputPreview.tools,undefined);
        assert.equal(p.inputPreview.output_format.type,'json_schema');
      }
      nextResult = simulatedOutput;
      const result = await svc.reply({
        clientId:details.clientId,conversationToken:token,manual:true,modelId:p.model,previewId:p.previewId,
      });
      assert.equal(requests.length,count+1,'one call per explicit generation: '+(result.reason || ''));
      assert.deepEqual(requests.at(-1),p.inputPreview,'send the exact previewed contract and model');
      return result;
    }
    const analysisOnly = plain({analysis:complete.analysis});
    assert.equal((await send('chatA',false,analysisOnly)).code,'AI_JSON_SCHEMA');
    assert.equal((await send('chatB',false,plain(complete))).ok,true);
    assert.equal((await send('chatA',false,plain(complete),{clientId:'other-client'})).ok,true);
    const recovered = await send('chatA',true,form(toolName,complete));
    assert.equal(recovered.ok,true,recovered.reason);
    assert.equal(recovered.best,1);
    assert.equal(recovered.replies.length,3);
    assert(recovered.replies.every(c=>!c.blocked && c.local===candidate.local));
    assert.equal((await send('chatA',false,plain(complete))).ok,true);
    for (const malformed of [form('unrequested_action',complete),form(toolName,{analysis:complete.analysis})]) {
      assert.equal((await send('chatC',false,analysisOnly)).code,'AI_JSON_SCHEMA');
      const refused = await send('chatC',true,malformed);
      assert.equal(refused.ok,false);
      assert.equal(refused.replies,undefined);
    }
    assert.equal((await send('expiring',false,analysisOnly)).code,'AI_JSON_SCHEMA');
    now += 11*60*1000;
    assert.equal((await send('expiring',false,plain(complete))).ok,true);
    console.log('PASS recovery, isolation, validation, expiry and request accounting ('+requests.length+' mocked model calls)');
  } finally {
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});

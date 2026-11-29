'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dir = process.env.BD_TEST_EXTENSION || path.join(__dirname, 'extension');
const {create} = require(path.join(dir, 'auto-recommend-gate.js'));
function slice(name, start, end) {
  const source = readFileSync(path.join(dir, name), 'utf8');
  const first = source.indexOf(start), last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first, name + ' source section');
  return source.slice(first, last);
}
const generator = slice('content.js', '  async function generateAI(manual=false)', '  // ===== 0.9.127 自动回复');
const feedback = slice('content.js','  let manualFeedback=null;', '  function renderAICards(');
const refresh = slice('reply-console.js', ' async function refresh(action=', ' previewButton.onclick=');
const contentBuild = refresh.match(/probe\?\.contentBuild!=='([^']+)'/)[1];
const good = {ok:true, analysis:{stage:'follow-up'}, replies:[{en:'Hello'}], requestId:'fresh'};
function failure(code, retrySafeBeforeSend) {
  return {ok:false, code, diagnostics:{arkTransport:{retrySafeBeforeSend}}};
}
function simulation() {
  let now = 10000;
  const messages = [];
  let previewError = '', response = good, panelOpen = true, key = 'chat-1';
  const cache = new Map();
  const stub = {
    console:{log(){}}, aiGenerationSerial:0, aiReadRefreshing:false,
    aiOpenGate:create({clock:()=>now,settleMs:0}), aiView:{cards:[]}, aiEpoch:0, aiOpenCache:cache,
    stage1Key:()=>key, syncStage1Fence:()=>key, aiOpenScope:()=>'scope-1',
    stage1ConversationToken:'isolated', CONTENT_BUILD:contentBuild,
    renderAICards(){}, aiReconcileSnapshot:()=>({}), aiContextUnavailable:()=>'',
    passiveAIEnabled:()=>panelOpen, contextAlive:()=>true, currentDecision:()=>({}),
    qualificationFollowup:()=>({skip:true}), refreshAIContext:async()=>true,
    qualificationTyping:()=>false, waitForPurchaseQualification:async()=>{},
    runState:{}, modelChanging:false, config:{}, document:{visibilityState:'visible'},
    aiEvent(){}, aiFailureText:r=>r?.code||'unknown',
    prepareStage1Preview:async()=>{
      if(previewError) throw Object.assign(new Error(previewError),{previewFailure:previewError});
      return {previewId:'preview',requestId:'local',model:'doubao'};
    },
    chrome:{runtime:{sendMessage:async message=>{messages.push(message);return response;}}}
  };
  vm.createContext(stub);
  vm.runInContext(generator + feedback, stub);
  return {stub, messages, cache, run:manual=>stub.generateAI(manual),
    tick:ms=>{now+=ms;}, preview:err=>{previewError=err;}, result:r=>{response=r;},
    panel:active=>{panelOpen=active;}, context:value=>{key=value;}};
}
async function gateAndGenerate() {
  const boot = simulation();
  boot.preview('AI_LOCAL_OFFLINE');
  assert.equal((await boot.run(false)).apiAttempted,false);
  assert.match(boot.stub.aiView.error,/15 秒/);
  assert.equal(boot.cache.size,0);
  boot.preview('');
  boot.tick(14999);
  await boot.run(false);
  assert.equal(boot.messages.length,0);
  boot.tick(1);
  boot.context('other-chat');
  await boot.run(false);
  assert.equal(boot.messages.length,0);
  boot.context('chat-1');
  boot.panel(false);
  await boot.run(false);
  assert.equal(boot.messages.length,0);
  boot.panel(true);
  await Promise.all([boot.run(false),boot.run(false),boot.run(true)]);
  assert.equal(boot.messages.length,1);
  assert.equal(boot.messages[0].type,'BD_AI_GENERATE');
  assert.equal(boot.cache.get('scope-1').cards[0].en,'Hello');
  await boot.run(false);
  assert.equal(boot.messages.length,1);

  const retry = simulation();
  retry.result(failure('AI_NETWORK',true));
  await retry.run(false);
  retry.tick(15000);
  await retry.run(false);
  assert.doesNotMatch(retry.stub.aiView.error,/15 秒/);
  retry.tick(30000);
  await retry.run(false);
  assert.equal(retry.messages.length,2);
  assert.equal(retry.cache.size,0);
  retry.result(good);
  assert.equal((await retry.run(true)).ok,true);
  assert.equal(retry.messages.length,3);

  for(const response of [failure('AI_NETWORK',false),failure('AI_TIMEOUT',undefined),failure('AI_AUTH',true),{ok:false,code:'AI_NETWORK'}]) {
    const uncertain = simulation();
    uncertain.result(response);
    await uncertain.run(false);
    uncertain.tick(30000);
    await uncertain.run(false);
    assert.equal(uncertain.messages.length,1,response.code);
    assert.doesNotMatch(uncertain.stub.aiView.error,/15 秒/);
    uncertain.result(good);
    assert.equal((await uncertain.run(true)).ok,true);
    assert.equal(uncertain.messages.length,2);
  }
  const manual = simulation();
  manual.preview('AI_LOCAL_TIMEOUT');
  await manual.run(true);
  manual.preview('');
  manual.tick(30000);
  await manual.run(false);
  assert.equal(manual.messages.length,0);
  assert.equal((await manual.run(true)).ok,true);
  assert.equal(manual.messages.length,1);
  const storage = simulation();
  storage.preview('AI_CLIENT_STORAGE');
  await storage.run(false);
  storage.tick(15000);
  storage.preview('');
  await storage.run(false);
  assert.equal(storage.messages.length,1);
  assert.equal(storage.cache.get('scope-1').cards.length,1);
  const blocked = simulation();
  blocked.stub.aiReadRefreshing=true;
  await blocked.stub.manualRecommendation();
  assert.match(blocked.stub.currentManualNotice(),/聊天原文正在读取/);
  assert.equal(blocked.messages.length,0);
  assert.match(blocked.stub.currentManualNotice(),/聊天原文正在读取/);
  blocked.context('another conversation');
  assert.equal(blocked.stub.currentManualNotice(),'');
  blocked.stub.aiReadRefreshing=false;
  assert.equal((await blocked.stub.manualRecommendation()).ok,true);
  assert.equal(blocked.stub.currentManualNotice(),'');
}
async function panelPolling() {
  const nodes = {}, sent = [];
  let resolveGet, getStarted, releaseAction, actionStarted;
  const waitGet = new Promise(done=>{getStarted=done;});
  const waitAction = new Promise(done=>{actionStarted=done;});
  const c = {
    URL, uiEpoch:0,inflight:null,panelTab:null,section:{hidden:false},document:{hidden:false},
    el:id=>nodes[id]||={},bindPanel(){},releasePanel(){},
    chrome:{tabs:{
      query:async()=>[{id:1,url:'https://seller.tiktokshopglobalselling.com/affiliate/im',active:true}],
      sendMessage:async(_,msg)=>{
        if(msg.type==='BD_BUILD_PROBE')return {contentBuild};
        sent.push(msg.action);
        if(msg.action==='get'){getStarted();return new Promise(done=>{resolveGet=done;});}
        actionStarted();return new Promise(done=>{releaseAction=done;});
      }
    }}
  };
  vm.createContext(c);vm.runInContext(refresh,c);
  const poll=c.refresh();
  await waitGet;
  const action=c.refresh('rethink');
  await waitAction;
  await c.refresh('rethink');
  assert.deepEqual(sent,['get','rethink']);
  assert.equal(nodes.replyAI.disabled,true);
  releaseAction({ok:false,reason:'本次明确反馈'});
  await action;
  resolveGet({ok:false,reason:'上次旧的状态'});
  await poll;
  assert.equal(nodes.replyStatus.textContent,'本次明确反馈');
  assert.equal(nodes.replyAI.disabled,false);
}
(async()=>{await gateAndGenerate();await panelPolling();console.log('boot recovery, retry limits, context/visibility, manual actions and poll ordering passed');})().catch(e=>{console.error(e);process.exitCode=1;});

'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const extension = path.resolve(process.argv[2]);
const rules = require(path.join(extension,'scene-rules-v3.js'));
const routing = require(path.join(extension,'scene-routing-v3.js'));
const decisions = require(path.join(extension,'decision-layer.js'));
const source = fs.readFileSync(path.join(extension,'content.js'),'utf8');
function excerpt(start,end){
  const begin = source.indexOf(start), stop = source.indexOf(end,begin);
  assert.ok(begin>=0 && stop>begin, start);
  return source.slice(begin,stop);
}
const installedFunctions = excerpt('  function workbookBlocked','  function aiFailureText') +
  excerpt('  async function arPick','  // ---- 0.9.127');
const chat = [{sender:'bd',text:'Would you like to join our monthly commission program?'},
  {sender:'creator',text:'How do I sign up for the commission program?'}];

async function verify(shop) {
  const decision = decisions.evaluate({shop,messages:chat});
  assert.equal(decision.sceneV3.key,'H03');
  const entry = rules.card(shop,'H03');
  const valid = {en:entry.en,local:entry.text,zh:entry.zh,decisionFollowed:true};
  const bad = {...valid,en:'You need to register each month yourself.'};
  let time=0;
  const actor = {name:'creator_fixture',header:'creator_fixture'};
  const calls = [];
  const run = {
    BDC_SCENE_V3:rules,BDC_SCENE_ROUTING:routing,BDC_DECISION:decisions,
    Date:{now:()=>time},sleep:async ms=>{time+=ms;},card:actor,readCard:()=>actor,
    cardKeyOf:c=>c.name,arSameName:(a,b)=>a===b,sameAsHeader:()=>true,
    currentDecision:()=>decision,replyShop:()=>shop,replyShopChoiceKey:()=>shop,
    replyLanguage:()=>shop==='TH'?'local':'en',englishOnly:()=>false,selectedAIModel:()=> 'fixture',
    stage1Key:()=> 'stable', aiEpoch:1, aiReadRefreshing:false, aiOpenGate:{busy:false},
    aiView:{key:'stable',cards:[bad,valid],best:1}, config:{},autoReply:{dry:true,stop:false,stats:{}},
    arArchiveStage(){},arArchiveSave:async()=>{},arLog(){},arWaitChat:async()=>{},
    cleanBuffer:()=>chat,qualificationCurrent:()=>true,qualificationView:()=>({text:'fixture'}),
    inviteBlockReason:()=>'',mainRequest:async (action,name,t,body)=>{calls.push([action,body?.text]);},
    arSend(){ throw new Error('dry run attempted to send'); }
  };
  vm.createContext(run);
  vm.runInContext(installedFunctions,run);
  const result = await run.arOneBody(actor.name,{});
  assert.equal(result.kind,'filled');
  assert.deepEqual(calls.map(c=>c[0]),['BD_OPEN_CARD','BD_INVITE_DRY']);
  assert.equal(calls.at(-1)[1],shop==='TH'?valid.local:valid.en);
  calls.length=0;
  run.aiView.cards=[bad,{...valid,workbookRuleBlocked:true}];
  await assert.rejects(run.arOneBody(actor.name,{}),/没有可自动填入/);
  assert.deepEqual(calls.map(c=>c[0]),['BD_OPEN_CARD']);
}
(async()=>{
  for (const shop of rules.shops) await verify(shop);
  console.log('Six shops: automatic dry-run path selected a valid candidate, filled once and sent nothing. With all candidates blocked, nothing was filled.');
})().catch(e=>{console.error(e);process.exitCode=1;});

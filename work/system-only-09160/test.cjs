'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const ext = path.resolve(process.argv[2], 'extension');
const scenes = require(path.join(ext,'scene-rules-v3'));
const decisions = require(path.join(ext,'decision-layer'));
const content = fs.readFileSync(path.join(ext,'content.js'),'utf8');
const code = content.slice(content.indexOf('  function onlySystemNotices('),content.indexOf('  // ---- 0.9.127 排序'));
const notice = [{sender:'system',text:'无法提供超过 365 天的消息。'}];
const inbound = [{sender:'creator',text:'Hi po!'}];
async function run({units,shop='PH',dry=false,initial=notice,readings=[],scanned=true,switched=false}) {
  let rows=initial,checks=0,qual=null;
  const sent=[],filled=[],archive={},card={name:'chinjenshop'};
  const env = {
    BDC_SCENE_V3:scenes,autoReply:{stop:false,dry,stats:{}},config:{},card,progressSnapshot:null,
    arSettings:()=>({}),arWaitChat:async()=>{},arLog:()=>{},arArchiveStage:()=>{},arArchiveSave:async()=>{},
    scan:async opts=>{assert.equal(opts.returnVisibleRows,true);rows=readings.shift()??rows;return rows;},
    sleep:async()=>{},cleanBuffer:()=>rows,readCard:()=>card,replyShopChoiceKey:()=>shop,
    recommendationReady:()=>true,progressIdentityMismatch:()=>switched,arSameName:(a,b)=>a===b,
    waitForPurchaseQualification:async()=>{checks++;qual=units==null?null:{unitsSold:units};},
    qualificationView:()=>({text:''}),currentDecision:()=>decisions.evaluate({shop,messages:rows,qualification:qual}),
    inviteBlockReason:()=>'',assessProgress:async()=>{},qualificationReply:()=>null,replyShop:()=>shop,
    replyText:(e,l)=>l==='en'?e.en:e.text,replyLanguage:()=>shop.startsWith('PH')?'en':'local',
    stage1Key:()=>JSON.stringify([shop,rows,qual]),sameAsHeader:()=>true,
    aiShopInfo:()=>shop,BDC_STAGE_MEDIA:{matches:()=>false},
    arPick:async()=>{throw Error('normal route');},
    mainRequest:async(type,_name,_timeout,arg)=>{if(type==='BD_INVITE_DRY')filled.push(arg.text);},
    arSend:async(_name,text)=>{sent.push(text);return {ok:true};}
  };
  vm.runInNewContext(code,env);
  const result=await env.arOneBody(card.name,archive,scanned?{sig:'unreplied-row'}:undefined);
  return {result,archive,sent,filled,checks};
}
(async()=>{
  for(const shop of scenes.shops) for(const dry of [true,false]) for(const units of [800,0]) {
    const {result,archive,sent,filled,checks}=await run({shop,dry,units});
    const key=units?'A03':'A01', entry=scenes.cards(shop,key)[0];
    assert.equal(checks,1);assert.equal(archive.decision,key);assert.equal(archive.steps[0].ref,entry.id);
    assert.equal(result.kind,dry?'filled':'sent');
    assert.deepEqual(dry?filled:sent,[shop.startsWith('PH')?entry.en:entry.text]);
    assert.equal((dry?sent:filled).length,0);
  }
  const unknown=await run({units:null});assert.equal(unknown.result.kind,'skip');assert.equal(unknown.sent.length,0);
  const late=await run({units:800,readings:[notice,inbound]});assert.equal(late.result.kind,'stopped');assert.equal(late.sent.length,0);
  const newChat=await run({units:800,readings:[inbound]});assert.match(newChat.archive.source,/D09/);
  for(const initial of [[],[{sender:'unknown',text:'?'}],[{sender:'bd',text:'Hi'}],
    [{...notice[0],images:[{}]}],[{sender:'system',text:'建议等达人回复后再继续沟通'}]]) {
    await assert.rejects(run({units:800,initial}),/normal route/);
  }
  await assert.rejects(run({units:800,scanned:false}),/normal route/);
  await assert.rejects(run({units:800,switched:true}),/已切换/);
  console.log('System-only auto replies verified in live and trial paths across all configured shops.');
})().catch(e=>{console.error(e);process.exitCode=1;});

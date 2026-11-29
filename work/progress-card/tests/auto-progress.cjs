'use strict';

const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

// Run the real automatic fill/send entry point. Simulate a correction in another
// tab while the selected reply is being written to the pre-send local archive.
const content = readFileSync(path.join(__dirname,'../extension/content.js'),'utf8');
const start = content.indexOf('async function arOneBody(');
const end = content.indexOf('// ---- 0.9.127 排序',start);
assert.ok(start>0 && end>start);
const source = content.slice(start,end);
for(const dry of [true,false]) {
  test('cross-tab correction invalidates '+(dry?'fill':'send')+' before dispatch',async()=>{
    let key='stage-before-correction';
    const calls=[];
    const state={
      mainRequest:async type=>{calls.push(type);}, arWaitChat:async()=>{},cleanBuffer:()=>[],
      arArchiveStage(){},arArchiveSave:async record=>{
        if(['sending','filling'].includes(record.steps?.[0]?.status))key='corrected-stage';
      },
      currentDecision:()=>({code:'buy_sample_refund'}),inviteBlockReason:()=>'',qualificationCurrent:()=>true,
      qualificationView:()=>({text:'ok'}),arLog(){},autoReply:{dry,stop:false},card:{name:'demo'},
      sameAsHeader:()=>true,arSameName:(a,b)=>a===b,stage1Key:()=>key,
      arPick:async()=>({texts:['sample'],signature:key}), arSend:async()=>{calls.push('arSend');}
    };
    vm.runInNewContext(source,state);
    const record={};
    await assert.rejects(state.arOneBody('demo',record),/进度已变化/);
    assert.equal(record.steps[0].status,'pending');
    assert.deepEqual(calls,['BD_OPEN_CARD']);
  });
}

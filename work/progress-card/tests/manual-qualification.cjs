'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createManualHandoffs}=require('../extension/manual-handoffs');
const root=path.resolve(process.argv[2]), ext=path.join(root,'extension');
const source=fs.readFileSync(path.join(ext,'content.js'),'utf8');
const excerpt=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
async function main(){
  const db={bdAutoReplyState:{manual:{old:{name:'old',reason:'旧记录'}}}};
  const storage={get:async()=>structuredClone(db),set:async v=>Object.assign(db,structuredClone(v))};
  let worker=createManualHandoffs(storage);
  const call=(action,values={},scope='PH')=>worker({action,scope,...values});
  assert.ok((await call('list')).old);
  await Promise.all(['star','normal'].map(name=>call('hold',{entries:[{name,reason:'待核价'}]})));
  delete db.bdAutoReplyState;
  worker=createManualHandoffs(storage);
  const manual=await call('list');
  assert.ok(manual.star && manual.normal && manual.old);
  assert.ok(!(await call('list',{},'TH')).star);
  const autoReply={state:{manual,daily:{},lastSig:{},lastAt:{}},dry:true,running:true,shopScope:'PH'};
  const opened=[];
  const ctx={autoReply,nameKey:s=>s.toLowerCase(),arSettings:()=>({gapSec:60}),replyShopChoiceKey:()=>'PH',
    arHandoffs:()=>call('list'),dispatchMain:async(type,name,timeout,opts)=>{
      opened.push(opts.mode);
      if(name==='late' && opts.mode==='locate')await call('hold',{entries:[{name,reason:'其他标签页转人工'}]});
    }};
  vm.createContext(ctx);vm.runInContext(excerpt('  function arChoose','  async function runAutoReply')+excerpt('  async function mainRequest','  function dispatchMain'),ctx);
  const cards=[{name:'star',starred:true,sig:'新消息'},{name:'normal',sig:'又一条消息'},{name:'next',sig:'新消息'}];
  assert.equal(ctx.arChoose([]).target,null);
  assert.equal(ctx.arChoose(cards).target.name,'next');
  await assert.rejects(ctx.mainRequest('BD_OPEN_CARD','star'),/转人工/);
  assert.deepEqual(opened,[]);
  await assert.rejects(ctx.mainRequest('BD_OPEN_CARD','late'),/转人工/);
  assert.deepEqual(opened,['locate']);
  await call('release',{key:'star'});
  await ctx.mainRequest('BD_OPEN_CARD','star');
  assert.deepEqual(opened,['locate','locate','visible']);
  for(const dir of [ext,path.join(root,'outputs/service')]){
    const Q=require(path.join(dir,'creator-qualification')),D=require(path.join(dir,'decision-layer'));
    for(const [rate,units,views,expected,cfg={}] of [
      [null,500,[],'pass'],['',500,[2],'pass'],['--',500,[2000],'pass'],[undefined,499,[2000],'fail'],
      [null,null,[2200],'manual'],[0,10000,[2000],'fail'],['59%',500,[2000],'fail'],
      ['60%',500,[],'manual'],[60,500,[999],'fail'],[60,500,[1000],'pass'],
      [null,125,[],'pass',{minUnits:125}],[null,700,[],'fail',{minUnits:701}]]){
      const raw={unitsSold:units,fulfillmentRate:rate,videoViews:views};
      assert.equal(Q.evaluate(raw,cfg).status,expected);
      const payload=Q.payload(raw,cfg);
      assert.equal(D.evaluate({shop:'PH',qualification:payload,messages:[{sender:'creator',text:'Can I get a sample?'}]}).qualification.status,expected);
    }
  }
  console.log('Handoff migration, new messages, starred queue, held-before-click race, restart, release, and qualification thresholds passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});

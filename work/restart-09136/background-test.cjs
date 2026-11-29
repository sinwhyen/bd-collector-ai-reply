'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const dir = path.resolve(process.argv[2] || path.join(__dirname, 'extension'));
const read = file => fs.readFileSync(path.join(dir, file), 'utf8');
const id = 'fixture-extension';
const model = 'doubao-seed-2-1-lite-260915';
const build = read('ai-background.js').match(/AI_CONTENT_BUILD='([^']+)'/)[1];
const version = build.split('-')[0];

function background(storage) {
  const listeners = [];
  const noopEvent = {addListener(){}};
  const chrome = {
    runtime:{id,getManifest:()=>({version}),onStartup:noopEvent,onInstalled:noopEvent,
      onMessage:{addListener:fn=>listeners.push(fn)}},
    storage:{local:storage,onChanged:noopEvent},
    alarms:{get:async()=>true,onAlarm:noopEvent}
  };
  const context = vm.createContext({
    crypto,chrome,AbortController,setTimeout,clearTimeout,
    console:{log(){},warn(){}},BDC_AI_MODELS:{MODELS:{[model]:{id:model}},DEFAULT:'haiku'},
    BDC_STAGE1_CONTEXT:{verify(value){if(!value)throw Error('CONTEXT_SCHEMA');return value;}}
  });
  vm.runInContext(read('update-background.js'),context);
  vm.runInContext(read('ai-background.js'),context);
  const routes = [];
  let getReply = () => {throw Error('unexpected network call');};
  context.fetch = async (url,options) => {
    const target = new URL(url);
    assert.equal(target.origin,'http://127.0.0.1:8788');
    routes.push([target.pathname,options]);
    return getReply(target.pathname,options);
  };
  function send(type='BD_AI_PREVIEW',fields={}) {
    return new Promise((resolve,reject)=>{
      const message={type,value:{modelId:model,contentBuild:build,context:{recent:[]},...fields}};
      if(!listeners.some(fn=>fn(message,{id},resolve)))reject(Error('no listener'));
    });
  }
  return {context,send,routes,reply:fn=>{routes.length=0;getReply=fn;}};
}

async function run() {
  const state = {config:{aiModel:model}};
  let failIdOnce = true, idReads = 0, idWrites = 0;
  const local = {
    async get(key){
      if(key==='bdClientId') {
        idReads++;
        if(failIdOnce){failIdOnce=false;throw Error('storage temporarily unavailable');}
      }
      const keys=Array.isArray(key)?key:[key];
      return Object.fromEntries(keys.filter(k=>k in state).map(k=>[k,state[k]]));
    },
    async set(values){if(values.bdClientId)idWrites++;Object.assign(state,values);}
  };
  let worker=background(local);
  const first=await worker.send();
  assert.equal(first.code,'AI_CLIENT_STORAGE');
  assert.equal(first.diagnostics.apiAttempted,false);
  assert.equal(worker.routes.length,0);
  const callId=()=>vm.runInContext('ensureBDClientId()',worker.context);
  const ids=await Promise.all([callId(),callId(),callId()]);
  assert.ok(ids.every(v=>v===state.bdClientId));
  assert.equal(idReads,2);
  assert.equal(idWrites,1);
  worker=background(local);
  assert.equal(await callId(),ids[0]);
  assert.equal(idWrites,1);
  assert.equal(state.config.aiModel,model);

  const health={ok:true,version:'0.9.127',service:'bd-monitor',pid:800,replyEngineBuild:version};
  const healthPath='/api/health',statusPath='/api/ai-status',previewPath='/api/stage1-preview';
  const paths=()=>worker.routes.map(([p])=>p);
  const data=json=>({ok:true,status:200,json:async()=>json});
  function dispatch(h,status) {
    worker.reply((route,opts)=>{
      if(route===healthPath||route===statusPath){
        assert.equal(opts.cache,'no-store');
        return data(route===healthPath?h:status);
      }
      assert.equal(route,previewPath);
      assert.equal(opts.method,'POST');
      assert.equal(JSON.parse(opts.body).clientId,ids[0]);
      assert.equal(JSON.parse(opts.body).modelId,model);
      return data({ok:true,previewId:'new-preview'});
    });
  }
  dispatch(health);
  assert.equal((await worker.send()).previewId,'new-preview');
  assert.deepEqual(paths(),[healthPath,previewPath]);
  dispatch({...health,replyEngineBuild:undefined},{ok:true,pid:800,models:[{id:model}]});
  assert.equal((await worker.send()).ok,true);
  assert.deepEqual(paths(),[healthPath,statusPath,previewPath]);
  dispatch({...health,replyEngineBuild:undefined},{ok:true,pid:800,models:[{id:'haiku'}]});
  const old=await worker.send();
  assert.equal(old.code,'AI_SERVER_VERSION');
  assert.match(old.reason,/未提供当前豆包模型/);
  assert.deepEqual(paths(),[healthPath,statusPath]);
  dispatch({...health,replyEngineBuild:undefined},{ok:true,pid:900,models:[{id:model}]});
  assert.match((await worker.send()).reason,/服务正在切换/);
  dispatch({...health,service:'other-service'});
  assert.equal((await worker.send()).code,'AI_SERVER_VERSION');
  assert.deepEqual(paths(),[healthPath]);
  worker.reply(()=>{throw Error('fixture unreachable');});
  const offline=await worker.send();
  assert.equal(offline.code,'AI_LOCAL_OFFLINE');
  assert.equal(offline.diagnostics.apiAttempted,false);
  assert.notEqual(offline.diagnostics.requestId,first.diagnostics.requestId);
  assert.equal((await worker.send('BD_AI_GENERATE')).diagnostics.apiAttempted,null);
  worker.reply(()=>{throw Error('bad context reached network');});
  assert.equal((await worker.send('BD_AI_PREVIEW',{context:null})).code,'AI_CONTEXT_INVALID');
  assert.deepEqual(paths(),[]);
  console.log('background recovery, persisted identity, model compatibility and diagnostic boundaries passed');
}
run().catch(error=>{console.error(error);process.exitCode=1;});

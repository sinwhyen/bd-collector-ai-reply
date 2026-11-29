'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const content=fs.readFileSync(path.join(process.argv[2],'content.js'),'utf8');
const part=(start,end)=>content.slice(content.indexOf(start),content.indexOf(end,content.indexOf(start)));
const code=part('  function restoreLegacyDrafts','  async function arToManual')+
 part('  function arChoose','  async function runAutoReply');
const shop={shopId:'123',shopCode:'PH'}, old={lastSig:{draft:'sig',live:'sig',unknown:'sig',held:'sig',partial:'sig'},lastAt:{draft:13000,live:13000,partial:13000},daily:{live:{day:'today',count:1}}};
const data={legacy:old},records=['draft','live','partial'].map(creator=>({creator,mode:creator==='live'?'live':'dry',status:creator==='live'?'sent':'filled',startedAt:10000,endedAt:12990,steps:[{status:creator==='partial'?'unconfirmed':creator==='live'?'sent':'filled'}],shop}));
const autoReply={shopScope:'test',dry:false},nameKey=s=>s;
const storage={get:async k=>structuredClone({[k]:data[k]}),set:async o=>Object.assign(data,structuredClone(o))};
let archiveReads=0;
const env={autoReply,nameKey,AR_KEY:'legacy',chrome:{storage:{local:storage}},aiShopInfo:()=>shop,BDC_AUTO_REPLY_ARCHIVE:{load:async()=>{archiveReads++;return records;}},
 arHandoffs:async()=>{autoReply.state.manual={held:{reason:'人工跟进'}};},arDay:()=>'today',arSettings:()=>({dailyMax:5,gapSec:60})};
const api=vm.runInNewContext(code+';({arLoadState,arSave,arChoose})',env);
const rows=['held','live','unknown','partial','draft','next'].map((name,i)=>({name,listOrder:i,sig:'sig',unrepliedLabel:true,unread:0}));
(async()=>{
 await api.arLoadState();
 assert.equal(api.arChoose(rows,1e8).target.name,'draft');assert.equal(archiveReads,1);
 autoReply.dry=true;autoReply.state.lastSig.draft='sig';autoReply.state.lastAt.draft=1e8;await api.arSave();
 assert.equal(api.arChoose(rows,1e8).target.name,'next');
 autoReply.dry=false;await api.arLoadState();assert.equal(archiveReads,1);assert.equal(api.arChoose(rows,1e8).target.name,'draft');
 autoReply.state.lastSig.draft='sig';await api.arSave();await api.arLoadState();assert.equal(api.arChoose(rows,1e8).target.name,'next');
 assert.equal(autoReply.state.daily.live.count,1);assert.equal(old.lastSig.draft,'sig');
 console.log('Passed legacy trial migration, dry/live restart, manual holds, ambiguous attempts and sent-message de-duplication.');
})().catch(e=>{console.error(e);process.exitCode=1;});

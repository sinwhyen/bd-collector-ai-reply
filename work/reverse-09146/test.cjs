'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ext = path.resolve(process.argv[2] || path.join(__dirname,'extension'));
const main = fs.readFileSync(path.join(ext,'main-world.js'),'utf8');
const content = fs.readFileSync(path.join(ext,'content.js'),'utf8');
function part(source, from, until) {
  const start=source.indexOf(from), end=source.indexOf(until,start);
  assert(start>=0 && end>start);
  return source.slice(start,end);
}
const all=Array.from({length:80},(_,i)=>({name:'user'+i,sig:'msg'+i,starred:i===77,unrepliedLabel:true}));
let rows=all.slice(0,40), now=1000000, pos=0, activated=0, loads=0, session='run1', ignoreStarred=false;
let inactive=false, pendingLoad=false;
const moves=[], clicks=[];
const sc={clientHeight:100,
  get scrollHeight(){return rows.length*20;},
  get scrollTop(){return Math.min(pos,Math.max(0,this.scrollHeight-this.clientHeight));},
  set scrollTop(value){pos=Math.max(0, Math.min(value,this.scrollHeight-this.clientHeight)); moves.push(pos);},
  dispatchEvent(){if(!loads && this.scrollTop===this.scrollHeight-this.clientHeight) pendingLoad=true;}
};
const filter={textContent:'未回复',closest:()=>({getAttribute:k=>k==='aria-selected'?String(!inactive):null})};
const state={manual:{user75:{reason:'人工'}},daily:{user74:{day:'today',count:5}},lastSig:{user73:'msg73'},lastAt:{user72:now}};
const options={state,gapSec:60,dailyMax:5,day:'today',replyOrder:'oldest'};
const ctx={console:{log(){}}, Date:{now:()=>now},Event:class{},operationSignal:null,
  nospace:s=>s, replyListScroller:()=>sc, unrepliedFilter:()=>filter,
  delay:async ms=>{now+=ms;if(pendingLoad){loads++;pendingLoad=false;rows.push(...all.slice(40));}},
  listCards:()=>rows.slice(Math.floor(sc.scrollTop/20),Math.ceil((sc.scrollTop+100)/20)).map(r=>({...r,card:{...r,isConnected:true}})),
  reactClick:el=>{if(el===filter){activated++;inactive=false;pos=0;}else clicks.push(el.name);},
  waitFor:async f=>f(), autoReply:{state,dry:false},arSettings:()=>({...options,ignoreStarred}),
  arDay:()=>'today',nameKey:s=>s,starOf:r=>r.starred,hasUnrepliedLabel:r=>r.unrepliedLabel,switchedTo:()=>false
};
vm.createContext(ctx);
vm.runInContext(part(main,'  let replyScanCursor','  let busy = false')+part(content,'  function arChoose','  async function runAutoReply'),ctx);
let cycle=1;
async function pick(){
  for(let i=0;i<100;i++){
    const page=await ctx.unrepliedList({...options,reverseSession:session,ignoreStarred,cycle});
    const p=ctx.arChoose(page.cards,now,page.complete);
    if(p.target || page.complete){cycle++;return p.target;}
  }
  assert.fail('Reverse pass did not finish');
}
async function processNext(expected){
  const row=await pick();
  assert.equal(row?.name,expected);
  const scanned={top:row.scanTop,sig:row.sig,starred:row.starred};
  assert((await ctx.openCard(row.name,'locate',ignoreStarred,scanned)).located);
  await ctx.openCard(row.name,'visible',ignoreStarred,scanned);
  assert.equal(clicks.at(-1),expected);
  state.lastSig[row.name]=row.sig;
  return row;
}
(async()=>{
  await processNext('user79');
  assert.equal(loads,1);
  assert.equal(activated,1);
  rows.pop(); // The first completed conversation leaves the unanswered list.
  rows.unshift({name:'just-arrived',sig:'new',unrepliedLabel:true});
  pos=0; // The web app changed scroll position while the reply was sent.
  const before=moves.length;
  await processNext('user78');
  assert.deepEqual(moves.slice(before),[rows.length*20-100]);
  await processNext('user77'); // A newer star did not jump ahead of older ordinary rows.
  await processNext('user76');
  await processNext('user71'); // Manual hold, cap, already handled and cooldown.
  assert(!moves.includes(0)); assert.equal(activated,1);
  const mark=moves.length;
  const delivered=[];
  for(let r=await pick();r;r=await pick()){
    delivered.push(r.name);state.lastSig[r.name]=r.sig;
  }
  assert.deepEqual(delivered,[...Array.from({length:71},(_,i)=>'user'+(70-i)),'just-arrived']);
  assert(moves.slice(mark).every((v,i,a)=>!i || v<=a[i-1]));
  assert.equal(activated,1);
  now+=61000;
  assert.equal((await pick()).name,'user72'); // Next idle poll rechecks skipped cooldowns.
  assert.equal(activated,1);
  session='run2';ignoreStarred=true;rows=[all[1],all[77],all[79]];
  state.lastSig={};rows[2]={...all[79],unrepliedLabel:false};
  const nonStar=await pick();assert.equal(nonStar.name,'user1');assert.equal(activated,2);
  const scanned={top:nonStar.scanTop,sig:nonStar.sig,starred:false};
  rows[0]={...rows[0],sig:'changed-before-click'};
  assert((await ctx.openCard(nonStar.name,'visible',true,scanned)).ineligible);
  rows=[];assert.equal(await pick(),null);
  inactive=true;rows=[all[3]];assert.equal((await pick()).name,'user3');assert.equal(activated,3);
  console.log('Passed lazy bottom load, adjacent selection, resume after scrolling, new arrivals, overlap, skip rules, idle rescan, filter changes and pre-click validation.');
})().catch(e=>{console.error(e);process.exitCode=1;});

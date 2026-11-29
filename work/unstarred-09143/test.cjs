'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const ext = path.resolve(process.argv[2]);
const content = fs.readFileSync(path.join(ext,'content.js'),'utf8');
const main = fs.readFileSync(path.join(ext,'main-world.js'),'utf8');
const panel = fs.readFileSync(path.join(ext,'reply-console.js'),'utf8');
const part=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)));
const state={manual:{held:{}},daily:{},lastAt:{},lastSig:{}};
let enabled=true, pos=0, now=100000, clicked=[];
const row=(name,starred=false,unrepliedLabel=true)=>({name,names:[name],starred,unrepliedLabel,sig:name+'-new',unread:0,card:{isConnected:true,name}});
let rows=[row('star',true),row('noLabel',false,false),row('held'),row('latest'),row('older')];
const sc={get scrollTop(){return pos;},set scrollTop(v){pos=Math.max(0,Math.min(v,(rows.length-1)*100));},get scrollHeight(){return rows.length*100;},clientHeight:100,dispatchEvent(){}};
const ctx={console:{log(){}},Date:{now:()=>now},Map,Event:class{},WheelEvent:class{},nospace:s=>s,replyListScroller:()=>sc,delay:async ms=>{now+=ms;},listCards:()=>rows.slice(Math.floor(pos/100),Math.floor(pos/100)+1),autoReply:{state,dry:false},arSettings:()=>({ignoreStarred:enabled,gapSec:60,dailyMax:5}),arDay:()=>'today',nameKey:s=>s,starOf:card=>rows.find(x=>x.name===card.name)?.starred,hasUnrepliedLabel:card=>rows.find(x=>x.name===card.name)?.unrepliedLabel,switchedTo:()=>false,reactClick:card=>clicked.push(card.name),waitFor:async()=>{}};
vm.createContext(ctx);
vm.runInContext(part(main,'  let replyScanCursor','  async function unrepliedList')+part(main,'  async function openCard','  let busy = false')+part(content,'  function arChoose','  async function runAutoReply'),ctx);
async function pick(cycle){
 const options={ignoreStarred:enabled,earlyStar:!enabled,cycle,state,gapSec:60,dailyMax:5,day:'today'};
 const result=await ctx.scanReplyList('',options);
 return ctx.arChoose(result.cards,now,result.complete).target;
}
(async()=>{
 assert.equal((await pick(1)).name,'latest');
 await ctx.openCard('latest','visible',true);
 assert.deepEqual(clicked,['latest']);
 state.lastSig.latest='latest-new';
 rows.unshift(row('arrivedWhileReplying'));
 assert.equal((await pick(2)).name,'arrivedWhileReplying');
 rows[0].starred=true;
 assert.ok((await ctx.openCard('arrivedWhileReplying','visible',true)).ineligible);
 assert.equal((await pick(3)).name,'older');
 rows.at(-1).unrepliedLabel=false;
 assert.ok((await ctx.openCard('older','visible',true)).ineligible);
 assert.deepEqual(clicked,['latest']);
 assert.equal(await pick(4),null);
 enabled=false;
 assert.equal((await pick(5)).name,'arrivedWhileReplying');
 const labelCtx={SELECTORS:{name:'.uname'},visible:e=>e.shown,nospace:s=>String(s||'').replace(/\s/g,'').toLowerCase(),origText:e=>e.textContent};
 vm.createContext(labelCtx);
 vm.runInContext(part(main,'  const UNREPLIED =','  // 左侧收件箱')+part(main,'  function hasUnrepliedLabel','  function listCards'),labelCtx);
 function label(text,shown=true){return {shown,textContent:text,childElementCount:0,closest:()=>null,getAttribute:()=>null};}
 for(const [els,expected] of [[[label('未回复')],true],[[label('Unreplied')],true],[[label('2')],false],[[label('未回复',false)],false]]){
  assert.equal(labelCtx.hasUnrepliedLabel({querySelectorAll:()=>els}),expected);
 }
 assert.ok(panel.includes("refresh('arIgnoreStarred',{value:ignoreBox.checked})")&&content.includes("if(msg.action==='arIgnoreStarred')await setIgnoreStarred"));
 assert.ok(content.includes('scanCycle+=1;\n        const c = pick.target'));
 console.log('Passed newest unstarred queue, mark detection, fresh top after a reply, ineligible at click, empty list, original star priority and UI wiring.');
})().catch(e=>{console.error(e);process.exitCode=1;});

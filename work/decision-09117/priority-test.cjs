const fs=require('fs'),vm=require('vm'),A=require('assert/strict');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.117/content.js','utf8');
const state={lastSig:{},lastAt:{},daily:{},manual:{}};
const c={autoReply:{state,dry:true},arSettings:()=>({gapSec:60,dailyMax:5}),arDay:()=>'',nameKey:x=>x,arToManual:()=>{}};vm.createContext(c);vm.runInContext(src.slice(src.indexOf('  function arChoose'),src.indexOf('  async function runAutoReply')),c);
const card=(name,starred=false)=>({name,starred,unread:1,sig:name});const rows=[card('normal'),card('star1',true),card('star2',true)];
A.equal(c.arChoose(rows,100000).target.name,'star1');console.log('PASS star before earlier normal');
state.lastSig.star1='star1';A.equal(c.arChoose(rows,100000).target.name,'star2');console.log('PASS star top to bottom');
state.lastSig.star2='star2';A.equal(c.arChoose(rows,100000).target.name,'normal');console.log('PASS normals after stars');
A.equal(c.arChoose(rows,100000,false).target,null);console.log('PASS incomplete list blocks normal');
delete state.lastSig.star2;state.lastAt.star2=90000;A.equal(c.arChoose(rows,100000).target,null);console.log('PASS star cooldown waits before normals');
delete state.lastAt.star2;state.manual.star2={reason:'review'};A.equal(c.arChoose(rows,100000).target.name,'normal');console.log('PASS manual star cannot block forever');
// 已读/没有红点也属于未回复，不再作为排除条件。
for(const k of Object.keys(state))state[k]={};
A.equal(c.arChoose([{...card('readStar',true),unread:0},card('unreadNormal')],100000).target.name,'readStar');console.log('PASS read star beats unread normal');
A.equal(c.arChoose([{...card('readNormal'),unread:0}],100000).target.name,'readNormal');console.log('PASS read normal remains eligible');
A.equal(c.arChoose([{name:'noBadge',starred:true,sig:'new'}],100000).target.name,'noBadge');console.log('PASS missing badge eligible');
A.equal(c.arChoose([],100000).target,null);console.log('PASS empty unreplied list');
state.lastSig.noBadge='new';A.equal(c.arChoose([{name:'noBadge',starred:true,sig:'new'}],100000).target,null);console.log('PASS processed message still deduplicated');
A.equal(c.arChoose([{...card('lowerStar',true),listOrder:8},{...card('pinnedStar',true),listOrder:0}],100000).target.name,'pinnedStar');console.log('PASS pinned star follows screen rank not array order');
const main=fs.readFileSync('outputs/bd-collector-step1-0.9.117/main-world.js','utf8');
(async()=>{let pos=300,t=0;const sc={get scrollTop(){return pos},set scrollTop(v){pos=Math.min(v,300)},scrollHeight:400,clientHeight:100,dispatchEvent(){}};
const x={Date:{now:()=>t},Map,console:{log(){}},Event:class{},WheelEvent:class{},nospace:x=>x,replyListScroller:()=>sc,delay:async ms=>{t+=ms},listCards:()=>[{card:{},...card('row'+Math.floor(pos/80),pos>200),names:['row'+Math.floor(pos/80)]}]};vm.createContext(x);vm.runInContext(main.slice(main.indexOf('  async function scanReplyList'),main.indexOf('  async function unrepliedList')),x);
const r=await x.scanReplyList();A.equal(r.cards[0].name,'row0');A.equal(r.complete,true);A.ok(r.cards.some(c=>c.starred));console.log('PASS scans from top through lower stars');
pos=300;t=0;const r2=await x.scanReplyList('row0');A.equal(r2.hit.name,'row0');console.log('PASS reopens offscreen card from top');
})().catch(e=>{console.error(e);process.exitCode=1});

const v={SELECTORS:{card:'card'},visible:()=>true};vm.createContext(v);vm.runInContext(main.slice(main.indexOf('  function orderedReplyCards'),main.indexOf('  function listCards')),v);
const rect=(top)=>({top,bottom:top+50,left:0,right:100});const dom=[{id:'bottom',getBoundingClientRect:()=>rect(150)},{id:'outside',getBoundingClientRect:()=>rect(-100)},{id:'pinned',getBoundingClientRect:()=>rect(0)},{id:'middle',getBoundingClientRect:()=>rect(70)}];
const ordered=v.orderedReplyCards({querySelectorAll:()=>dom},{getBoundingClientRect:()=>({top:0,bottom:220,left:0,right:100})});A.equal(ordered.map(x=>x.id).join(','),'pinned,middle,bottom');console.log('PASS visual top down excluding virtual offscreen rows');

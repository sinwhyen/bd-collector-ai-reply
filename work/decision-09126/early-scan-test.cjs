const fs=require('fs'),vm=require('vm'),A=require('assert/strict');
const main=fs.readFileSync('outputs/bd-collector-step1-0.9.126/main-world.js','utf8');
function setup({star=0,processed=false,total=500}={}){
 let pos=0,time=100000,wheels=0;
 const sc={get scrollTop(){return pos},set scrollTop(v){pos=Math.min(v,total*100-100)},get scrollHeight(){return total*100},clientHeight:100,dispatchEvent(e){if(e.type==='wheel')wheels++}};
 const c={Date:{now:()=>time},Map,console:{log(){}},Event:class{constructor(type){this.type=type}},WheelEvent:class{constructor(type){this.type=type}},nospace:x=>x,replyListScroller:()=>sc,delay:async ms=>{time+=ms},listCards:()=>{const i=Math.floor(pos/100);return [{card:{},name:'row'+i,names:['row'+i],starred:i===star,unread:0,sig:'s'+i}]}};
 vm.createContext(c);vm.runInContext(main.slice(main.indexOf('  let replyScanCursor'),main.indexOf('  async function unrepliedList')),c);
 return {c,sc,wheels:()=>wheels,options:{cycle:1,earlyStar:true,dry:true,gapSec:60,state:{lastSig:processed?{['row'+star]:'s'+star}:{}}}};
}
(async()=>{
 let x=setup();let r=await x.c.scanReplyList('',x.options);A.equal(r.foundStar,true);A.equal(x.sc.scrollTop,0);console.log('PASS first-screen star returns without scrolling 497 others');
 x=setup({star:60});r=await x.c.scanReplyList('',x.options);A.equal(r.complete,false);const top=x.sc.scrollTop;A.ok(top>0);r=await x.c.scanReplyList('',x.options);A.ok(x.sc.scrollTop>top);console.log('PASS long list resumes instead of endless top reset');
 while(!r.foundStar)r=await x.c.scanReplyList('',x.options);A.equal(r.foundStar,true);console.log('PASS finds later star across scan segments');
 A.equal(x.wheels(),0);console.log('PASS no double native plus wheel scrolling');
 x=setup({star:0,processed:true,total:3});r=await x.c.scanReplyList('',x.options);A.equal(r.foundStar,undefined);A.equal(r.complete,true);console.log('PASS processed star skipped and normal phase can begin');
})().catch(e=>{console.error(e);process.exitCode=1});

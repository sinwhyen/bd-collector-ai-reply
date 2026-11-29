'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const ext=path.resolve(process.argv[2]);
function chunk(file,start,end){
  const s=fs.readFileSync(path.join(ext,file),'utf8'),a=s.indexOf(start),b=s.indexOf(end,a);
  assert.ok(a>=0 && b>a);return s.slice(a,b);
}
const code=chunk('main-world.js','  const UNREPLIED','  let busy = false')+chunk('content.js','  function arChoose','  async function runAutoReply');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const page=await browser.newPage();
  for(const order of ['newest','oldest'])for(const ignore of [false,true]){
   await page.setContent('<style>#list{height:240px;overflow:auto}.row{height:40px}.status-mark{display:inline-block;color:rgb(255,145,0);font-size:8px}.badge{background:rgb(255,12,0)}.starIcon{width:12px;height:12px;display:inline-block}</style><button>未回复（4）</button><div id="list"></div>');
   const result=await page.evaluate(async({code,order,ignore})=>{
    const list=document.querySelector('#list'),SELECTORS={name:'.name',card:'.row',list:'#list'};
    const cardNames=c=>[c.querySelector('.name').textContent],visible=e=>!!e.getClientRects().length,nospace=s=>String(s||'').replace(/\s/g,'').toLowerCase();
    const origText=e=>e.textContent, fiberOf=()=>null,operationSignal=null;
    const accounts=['findsandfaves4','eliskytiktokfinds','kryptz.fits','starred'];
    let clicked,clock=1000000;
    for(const name of accounts){
     const row=document.createElement('div');row.className='row';row.onclick=()=>{clicked=name;};
     row.innerHTML='<b class="name">'+name+'</b>'+(name==='findsandfaves4'?'<sup class="badge">1</sup>':'')+'<div>'+(name==='starred'?'<i class="starIcon"></i>':'')+'<mark class="status-mark"><b>未</b><em>回复</em></mark></div><time>11/13</time>';
     list.append(row);
    }
    const state={manual:{},daily:{},lastSig:{},lastAt:{}}, autoReply={state};
    const options={cycle:1,replyOrder:order,earlyStar:!ignore,ignoreStarred:ignore,reverseSession:'run',state,day:'today',gapSec:60,dailyMax:5};
    const arDay=()=>'today',nameKey=s=>s,arSettings=()=>options,Date={now:()=>clock};
    const delay=async n=>{clock+=n;},waitFor=async f=>f(),switchedTo=n=>clicked===n,reactClick=e=>e.click();
    const api=eval(code+';({listCards,unrepliedList,arChoose,openCard})');
    const observed=api.listCards().map(c=>[c.name,c.unrepliedLabel,c.starred,c.unread]);
    const picked=[];
    for(let i=0;i<12;i++){
     const scan=await api.unrepliedList(options),chosen=api.arChoose(scan.cards,clock,scan.complete).target;
     if(!chosen){if(scan.complete)break;continue;}
     const scanned={top:chosen.scanTop,sig:chosen.sig,requireLabel:chosen.requireLabel};
     clicked=null;if(!(await api.openCard(chosen.name,'locate',ignore,scanned)).located)throw Error('locate');await api.openCard(chosen.name,'visible',ignore,scanned);picked.push(clicked);
     state.lastSig[chosen.name]=chosen.sig;options.cycle++;
    }
    return {observed,picked};
   },{code,order,ignore});
   assert.deepEqual(result.observed,[['findsandfaves4',true,false,1],['eliskytiktokfinds',true,false,0],['kryptz.fits',true,false,0],['starred',true,true,0]]);
   const expected=order==='oldest'?['kryptz.fits','eliskytiktokfinds','findsandfaves4']:['findsandfaves4','eliskytiktokfinds','kryptz.fits'];
   if(!ignore){if(order==='oldest')expected.unshift('starred');else expected.push('starred');}assert.deepEqual(result.picked,expected);
   console.log(order,'ignore stars',ignore,'passed');
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

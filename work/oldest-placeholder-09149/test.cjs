'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {chromium} = require('playwright');
const ext = path.resolve(process.argv[2] || path.join(__dirname,'extension'));
const read = name=>fs.readFileSync(path.join(ext,name),'utf8');
function part(source,start,end){const a=source.indexOf(start),b=source.indexOf(end,a);assert(b>a&&a>=0);return source.slice(a,b);}
const code=part(read('main-world.js'),'  const UNREPLIED','  let busy = false')
  +part(read('content.js'),'  function arChoose','  async function runAutoReply');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try {
  const page=await browser.newPage();
  for (const mode of ['screen','virtual-tail','only-placeholders','mixed','next-page','ignore-star']){
   await page.setContent('<style>#list{height:180px;width:300px;overflow:auto}.row{height:40px}</style><button id="filter">未回复（673）</button><div id="list"></div>');
   await page.evaluate(async({mode,code})=>{
    const list=document.querySelector('#list'),filter=document.querySelector('#filter');
    const SELECTORS={list:'#list',card:'.row',name:'.name'};
    const cardNames=el=>[el.querySelector('.name').textContent];
    const visible=el=>!!el.getClientRects().length,nospace=t=>String(t??'').replace(/\s+/g,'').toLowerCase();
    const fiberOf=()=>null,origText=el=>el.textContent,operationSignal=null;
    const state={manual:{},daily:{},lastSig:{},lastAt:{}}, autoReply={state};
    const options={replyOrder:'oldest',cycle:1,reverseSession:'run',ignoreStarred:mode==='ignore-star',state,day:'now',gapSec:60,dailyMax:5};
    const arDay=()=>'now',nameKey=s=>s.toLowerCase(),arSettings=()=>options;
    let clock=1e6, clicked='', lastTop=0, loaded=false;
    const Date={now:()=>clock},waitFor=async fn=>fn(),switchedTo=name=>clicked===name;
    const reactClick=el=>el.click();
    const accounts=mode==='only-placeholders'?[]:['other','keyciebello','lenovyl18','unmarked'];
    if(mode==='mixed')accounts.push('[姓名加载失败]','older-real');
    else accounts.push(...Array(mode==='virtual-tail'?21:5).fill('[姓名加载失败]'));
    if(mode==='mixed')filter.textContent='未回复（'+accounts.length+'）';
    function render(){
     const virtual=mode==='virtual-tail',start=virtual?Math.max(0,Math.floor(list.scrollTop/40)-1):0;
     const end=virtual?Math.min(accounts.length,start+8):accounts.length;
     const frag=document.createDocumentFragment();
     const spacer=n=>{const e=document.createElement('div');e.style.height=n*40+'px';frag.append(e);};spacer(start);
     for(const name of accounts.slice(start,end)){
      const row=document.createElement('div');row.className='row';
      row.innerHTML='<b class="name">'+name+'</b><span>Thank you po</span>'+(name==='unmarked'?'':'<small>未回复</small>')+(name==='lenovyl18'&&mode==='ignore-star'?'<i>★</i>':'');
      row.onclick=()=>{clicked=name;};frag.append(row);
     }
     spacer(accounts.length-end);
     if(mode==='next-page'&&!loaded){
      const more=document.createElement('button');more.textContent='加载更多';
      more.onclick=()=>{accounts.push('older-page');loaded=true;render();const f=document.createElement('small');f.textContent='No more conversations';list.append(f);filter.textContent='未回复（'+accounts.length+'）';};frag.append(more);
     }
     list.replaceChildren(frag);
    }
    render();
    const delay=async ms=>{clock+=ms;if(mode==='virtual-tail'&&lastTop!==list.scrollTop){lastTop=list.scrollTop;render();}};
    const api=eval(code+';({unrepliedList,arChoose,openCard,listCards})');
    const expected=mode==='only-placeholders'?[]:mode==='next-page'?['older-page']:mode==='mixed'?['older-real']:mode==='ignore-star'?['keyciebello','other']:['lenovyl18','keyciebello'];
    for(let attempt=0;attempt<45;attempt++){
     const r=await api.unrepliedList(options);
     if(r.cards.some(c=>c.name.includes('加载失败')))throw Error('placeholder candidate');
     const target=api.arChoose(r.cards,clock,r.complete).target;
     if(!target){if(r.complete&&!expected.length)return;continue;}
     if(target.name!==expected.shift())throw Error(mode+': wrong account '+target.name);
     const scanned={top:target.scanTop,sig:target.sig,starred:target.starred,requireLabel:target.requireLabel};
     if(!(await api.openCard(target.name,'locate',options.ignoreStarred,scanned)).located)throw Error('locate');
     await api.openCard(target.name,'visible',options.ignoreStarred,scanned);
     if(clicked!==target.name)throw Error('wrong click');
     if(!expected.length){
      if(mode==='screen'){
       const el=[...list.querySelectorAll('.row')].find(e=>cardNames(e)[0]===clicked);
       el.querySelector('small').remove();
       if(!(await api.openCard(target.name,'visible',false,{...scanned,sig:api.listCards().find(c=>c.name===target.name).sig})).ineligible)throw Error('missing live mark');
      }
      return;
     }
     state.lastSig[target.name]=target.sig;options.cycle++;
    }
    throw Error(mode+' failed to resolve the oldest unanswered account');
   },{mode,code});
   console.log('Passed '+mode);
  }
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

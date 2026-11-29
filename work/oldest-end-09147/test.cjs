'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const ext=path.resolve(process.argv[2] || path.join(__dirname,'extension'));
const read=f=>fs.readFileSync(path.join(ext,f),'utf8');
function part(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i);return s.slice(i,j);}
const prod=part(read('main-world.js'),'  const UNREPLIED','  let busy = false')+
  part(read('content.js'),'  function arChoose','  async function runAutoReply');
(async()=>{
  const browser=await chromium.launch({headless:true,channel:"chrome"});
  try{
    const page=await browser.newPage();
    for(const mode of ['late','load-more','footer','no-proof','virtual','empty']){
      await page.setContent('<style>.scroll{height:200px;width:260px;overflow:auto}.row{height:40px} .decoy{height:10px;overflow:auto}</style><button id="filter"></button><div class="contact-list__ContactListContainer"><div class="decoy"><div style="height:100px"></div></div><div class="scroll"></div></div>');
      await page.evaluate(({mode,prod})=>{
        const filter=document.querySelector('#filter'), sc=document.querySelector('.scroll');
        let clock=1e6, edgeSince=null, probes=0, older=false, chosen=0, length=mode==='empty'?0:25;
        const total=mode==='empty'?0:75;
        filter.textContent=['footer','no-proof'].includes(mode)?'未回复 (99+)':'未回复 ('+total+')';
        const state={manual:{},daily:{},lastAt:{},lastSig:{}};
        const options={replyOrder:'oldest',reverseSession:'test',cycle:1,state,day:'today',dailyMax:5,gapSec:60};
        const SELECTORS={card:'.row',list:'.contact-list__ContactListContainer',name:'.name'};
        const visible=el=>el.getClientRects().length>0, nospace=s=>String(s||'').replace(/\s+/g,'').toLowerCase();
        const cardNames=card=>[card.querySelector('.name').textContent], fiberOf=()=>null;
        const origText=el=>el.textContent, operationSignal=null, reactClick=el=>el.click();
        const waitFor=async fn=>fn();
        const autoReply={state,dry:false},arSettings=()=>options,arDay=()=>'',nameKey=s=>s.toLowerCase();
        const switchedTo=()=>false;
        const Date={now:()=>clock};
        function render(){
          const virtual=mode==='virtual', first=virtual?Math.max(0,Math.floor(sc.scrollTop/40)-1):0;
          const stop=virtual?Math.min(length,first+8):length;
          const fragment=document.createDocumentFragment();
          const spacer=h=>{const el=document.createElement('div');el.style.height=h+'px';fragment.append(el);};
          spacer(first*40);
          for(let i=first;i<stop;i++){
            const row=document.createElement('div');row.className='row';
            row.innerHTML='<b class="name">user'+i+'</b><span>'+(i===74?'11月13日 11:10':i===73?'11月13日 11:12':'昨天')+'</span><small>未回复</small>';
            fragment.append(row);
          }
          spacer((length-stop)*40);
          if(mode==='load-more' && length===25){
            const btn=document.createElement('button');btn.textContent='加载更多';btn.onclick=()=>{length=75;older=true;render();};fragment.append(btn);
          }
          if(mode==='footer' && older){const label=document.createElement('small');label.textContent='No more conversations';fragment.append(label);}
          if(mode==='no-proof')fragment.querySelector('.row').insertAdjacentHTML('beforeend','<span>No more conversations</span>');
          sc.replaceChildren(fragment);
        }
        render();
        sc.addEventListener('wheel',()=>{probes++;});
        const delay=async ms=>{
          clock+=ms;
          if(sc.scrollTop+sc.clientHeight>=sc.scrollHeight-2 && edgeSince===null) edgeSince=clock;
          if(!older && ['late','footer','virtual'].includes(mode) && edgeSince!==null && clock-edgeSince>14500 && probes>=2){
            length=75;older=true;render();
          }else if(mode==='virtual')render();
        };
        const api=eval(prod+';({unrepliedList,arChoose,replyListScroller,unansweredCount})');
        window.exercise=async()=>{
          let partial=false;
          assertLocal(api.unansweredCount(filter)===(['footer','no-proof'].includes(mode)?null:total),'count');
          if(length)assertLocal(api.replyListScroller()===sc,'wrong scroller');
          for(let k=0;k<11;k++){
            const r=await api.unrepliedList(options);
            const target=api.arChoose(r.cards,clock,r.complete).target;
            if(target){
              assertLocal(older,'selected yesterday while history was still loading');
              const expected=chosen===0?'user74':'user73';
              assertLocal(target.name===expected,target.name+' instead of '+expected);
              state.lastSig[target.name.toLowerCase()]=target.sig;options.cycle++;
              if(++chosen===2)return {partial,probes};
            }else if(r.complete){assertLocal(mode==='empty','premature end');return {};}
            else {partial=true;assertLocal(!!r.seekStatus,'missing progress');}
          }
          assertLocal(mode==='no-proof','could not verify last contact');
          return {partial,probes};
        };
        function assertLocal(ok,msg){if(!ok)throw Error(mode+' '+msg);}
      },{mode,prod});
      const result=await page.evaluate(()=>window.exercise());
      if(['late','footer','virtual','no-proof'].includes(mode)){assert(result.partial);assert(result.probes>=2);}
      console.log('passed',mode);
    }
  }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});

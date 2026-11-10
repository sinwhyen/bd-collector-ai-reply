const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.40/main-world.js','utf8');let searchMode='',target='',characters=[];let now=10,cards=[],names=['palmgodz.plussize','palmgodz'],clicked=[],headerName='',clickFailures=0,searches=[],logs=[],resetLog=[],modal=true,overlay=true,replacements=0;
class Clock extends Date{static now(){return now;}}
class Input{constructor(region){this.region=region;this.value='old';this.disabled=false;}focus(){}closest(){return null;}getClientRects(){return [{}];}getAttribute(k){return k==='placeholder'?'Search users':'';}dispatchEvent(e){if(this.region==='left'){searches.push(this.value);if(!searchMode&&e.type==='input'&&names.includes(this.value))names=[this.value];if(!this.value)characters=[];else if(searchMode==='characters')characters.push(this.value);if(searchMode==='input'&&e.type==='input'||searchMode==='enter'&&e.type==='keydown'&&e.keyCode===13||searchMode==='characters'&&characters.length>=target.length)names=[target];}}}
Object.defineProperty(Input.prototype,'value',{set(v){this.v=v;},get(){return this.v;}});
const left=new Input('left'),right=new Input('right');
function card(name){const label={textContent:name,original:name};return {name,isConnected:true,querySelectorAll:()=>[label],querySelector:()=>({complete:true,naturalWidth:100}),getClientRects:()=>[{}]};}
const list={className:'contact-list__ContactListContainer-test',contains:e=>e===left,querySelectorAll:s=>{
 if(s==='cards'){cards.forEach(c=>c.isConnected=false);cards=names.map(card);replacements++;return cards;}
 return [left];}};
const header={textContent:'translated',original:'header',querySelectorAll:()=>[{textContent:'translated',original:headerName}],getClientRects:()=>[{}]};
const ctx={BDC_IMAGE:{},operationSignal:null,guardOperation:()=>{},Date:Clock,console:{log:(...x)=>logs.push(x)},SELECTORS:{list:'lists',card:'cards',search:'input',header:'headers'},HTMLInputElement:Input,Event:class{constructor(type){this.type=type;}},MutationObserver:class{observe(){}disconnect(){}},setTimeout:(f,ms)=>{now+=ms;queueMicrotask(f);},
 document:{hasFocus:()=>true,visibilityState:'visible',querySelectorAll:s=>s==='lists'?[list]:s==='headers'?[header]:s.includes('arco-modal')?(overlay?[{}]:[]):[right,left],documentElement:{},activeElement:{blur:()=>resetLog.push('blur')},dispatchEvent:()=>{overlay=false;resetLog.push('Esc');}},
 props:input=>searchMode==='react'?[{onChange:()=>{names=[target];}}]:[],callReact:fn=>{fn();return {ok:true};},visible:e=>!!e?.getClientRects?.().length,origText:e=>e?.original||e?.textContent||'',nospace:s=>String(s||'').replace(/\s+/g,'').toLowerCase(),
 waitFor:async(fn,timeout,reason)=>{const deadline=now+timeout;while(now<=deadline){const value=fn();if(value)return value;now+=100;}throw Error(reason);},
 reactClick:c=>{assert(c.isConnected,'cached disconnected card must not be clicked');clicked.push(c.name);if(clickFailures>0){clickFailures--;return;}headerName=' '+c.name.toUpperCase()+' ';},KeyboardEvent:class{constructor(t,o){Object.assign(this,o,{type:t});}},
 imageDialog:()=>modal?{}:null,cancelImageDialog:async()=>{modal=false;resetLog.push('cancel');return true;},currentProductPane:()=>({}),productSearchInput:()=>right,writeProductSearch:async value=>{right.value=value;resetLog.push('right clear');},coreTabs:()=>({}),paneShown:()=>true,switchTab:async()=>{resetLog.push('profile');return {ok:true};}};
vm.createContext(ctx);
vm.runInContext(src.slice(src.indexOf('  const listFor ='),src.indexOf('  // 比较文字时')),ctx);
vm.runInContext(src.slice(src.indexOf('  const sameName ='),src.indexOf('  async function captureDetailUrl(')),ctx);
vm.runInContext(src.slice(src.indexOf('  async function resetInvite('),src.indexOf('  let busy = false;')),ctx);
const a=src.indexOf('      const name = m.name.trim();'),z=src.indexOf('      reply(true);',a);
vm.runInContext('this.request=async m=>{'+src.slice(a,z)+';return true;}',ctx);
(async()=>{
 await ctx.request({type:'BD_SEARCH_CONTACT',name:'palmgodz'});assert.equal(left.value,'palmgodz');assert.equal(right.value,'old');
 clickFailures=1;await ctx.request({type:'BD_CLICK_CONTACT',name:'palmgodz'});assert.deepEqual(clicked,['palmgodz','palmgodz']);assert(searches.includes(''),'retry clears and searches again');assert(replacements>2);
 names=['palmgodz.plussize'];let mismatch='';try{await ctx.request({type:'BD_SEARCH_CONTACT',name:'palmgodz'});}catch(e){mismatch=e.message;}assert(mismatch.includes('palmgodz.plussize'));assert(!clicked.includes('palmgodz.plussize'));
 names=[];const start=now;let empty='';try{await ctx.request({type:'BD_SEARCH_CONTACT',name:'missing'});}catch(e){empty=e.message;}assert.equal(empty,'未找到该达人的会话');
 const diag=logs.filter(x=>x[0]==='[BD点击] 搜索触发').at(-1)[1];assert.equal(diag.inputValue,'missing');assert.equal(diag.placeholder,'Search users');assert(diag.elapsedMs>=1500);assert.deepEqual(Array.from(diag.names),[]);
 names=['one','two'];right.value='1730550882086849477';left.value='previous';const before=now,result=await ctx.resetInvite('previous');assert(!result.blocked);assert(result.stable);assert(now-before>=1000);assert.equal(left.value,'');assert.equal(right.value,'');assert(resetLog.includes('cancel'));assert(resetLog.includes('blur'));assert(resetLog.includes('profile'));assert(logs.some(x=>x[0]==='[BD复位]'&&x.join(' ').includes('结束 | 列表稳定:')));
 for(const mode of ['input','react','enter','characters']){
  searchMode=mode;target='fallback_'+mode;names=Array.from({length:15},(_,i)=>'Old'+i);characters=[];await ctx.request({type:'BD_SEARCH_CONTACT',name:target});await ctx.request({type:'BD_CLICK_CONTACT',name:target});assert.equal(clicked.at(-1),target);
  const effective=logs.filter(x=>x[0]==='[BD点击] 搜索触发'&&x[1].name===target&&x[1].effective).at(-1)[1];assert.equal(effective.hasFocus,true);assert.equal(effective.visibility,'visible');
  const expected={input:'input事件',react:'React onChange',enter:'回车',characters:'清空后逐字输入'}[mode];assert.equal(effective.method,expected);
 }
 const headerStart=now;const availableAt=now+1800;headerName='';header.textContent='';Object.defineProperty(header,'original',{get:()=>now>=availableAt?' EMPTY_TARGET ':'',configurable:true});await ctx.confirmContactHeader('empty_target');assert(now-headerStart>=2000);
 console.log('PASS four trigger fallback modes individually, fresh exact cards, focus/visibility diagnostics, source comparison regression and reset.');
 console.log('PASS contacts/reset: left-only input despite duplicate right placeholder; original case/whitespace header; rerendered fresh card; retry re-search; exact name behind prefix; mismatch lists names; empty diagnostics input/time/names; cancel/Esc/blur/right clear/profile/left clear/1s stable reset.');
})().catch(e=>{console.error(e);process.exitCode=1;});

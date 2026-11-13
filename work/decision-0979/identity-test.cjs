'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');let count=0;const ok=(name,f)=>{f();count++;console.log('PASS',name);};
const main=fs.readFileSync('outputs/bd-collector-step1-0.9.79/main-world.js','utf8');
class Element {constructor(text='',children=[]){this.nodeType=1;this.text=text;this.children=children;this.parentElement=null;this.attrs={};this.isConnected=true;children.forEach(x=>x.parentElement=this);this.classList={contains:()=>true,add(){}};this.__reactProps$test={children:text};}
 get textContent(){return this.children.length?this.children.map(x=>x.textContent).join(''):this.text;}set textContent(v){this.text=v;this.children=[];}
 get firstElementChild(){return this.children[0]||null;}get innerText(){return this.textContent;}
 setAttribute(k,v){this.attrs[k]=v;}getAttribute(k){return this.attrs[k]??null;}hasAttribute(k){return k in this.attrs;}removeAttribute(k){delete this.attrs[k];}
 querySelectorAll(sel){const all=this.children.flatMap(x=>[x,...x.querySelectorAll('*')]);return sel==='*'?all:sel==='font'?all.filter(x=>x.tagName==='FONT'):sel==='[data-bd-identity-current]'?all.filter(x=>x.hasAttribute('data-bd-identity-current')):[];}
 closest(sel){for(let el=this;el;el=el.parentElement)if(sel==='font'&&el.tagName==='FONT')return el;return null;}
 getClientRects(){return[{}];}getBoundingClientRect(){return{width:100};}}
const font=new Element('旧译名');font.tagName='FONT';delete font.__reactProps$test;const name=new Element('new.creator',[font]);name.setAttribute('data-bd-orig','previous.creator');font.setAttribute('data-bd-orig','previous.creator');const header=new Element('',[name]);delete header.__reactProps$test;
const right=new Element('new.creator');right.setAttribute('data-bd-identity-name','1');
const doc={activeElement:{value:'draft must stay'},querySelectorAll:s=>s.includes('data-bd-identity-name')?[header,right]:s.includes('chatRoomTopBar')?[header]:[]};
const world={document:doc,SELECTORS:{header:'[class*="chatRoomTopBar-"]'},ORIG:'data-bd-orig',visible:e=>!!e.getClientRects().length,props:e=>Object.keys(e).filter(k=>k.startsWith('__reactProps$')).map(k=>e[k])};vm.createContext(world);
vm.runInContext(main.slice(main.indexOf('  function refreshIdentityOriginals()'),main.indexOf("  window.addEventListener('message',event=>",main.indexOf('  function refreshIdentityOriginals()')))+'globalThis.sync=refreshIdentityOriginals;',world);
ok('reused header clears old cached original using current React props',()=>{const r=world.sync();assert(r.updated>0);assert.equal(name.getAttribute('data-bd-orig'),'new.creator');assert.equal(font.getAttribute('data-bd-orig'),'new.creator');assert.equal(font.textContent,'new.creator');});
ok('second pass idempotent: no self-triggering DOM write loop',()=>assert.equal(world.sync().updated,0));
ok('switching again updates SAME DOM without page refresh',()=>{name.__reactProps$test.children='third.creator';right.__reactProps$test.children='third.creator';world.sync();assert.equal(name.getAttribute('data-bd-orig'),'third.creator');assert.equal(font.textContent,'third.creator');});
ok('focus and draft untouched',()=>assert.equal(doc.activeElement.value,'draft must stay'));
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.79/content.js','utf8');world.host=null;world.CARD_UI=/^(Profile|Products)$/;world.origOf=e=>e.getAttribute('data-bd-orig')||e.innerText;
vm.runInContext(src.slice(src.indexOf('  function chatHeaderName('),src.indexOf('  const isTranslated'))+'globalThis.headerName=chatHeaderName;',world);
ok('content reads fresh scoped top-bar name, not left-list or stale translation',()=>assert.equal(world.headerName(1000),'third.creator'));
ok('genuine mismatch stays mismatched: no card-name forced onto header',()=>{right.__reactProps$test.children='other.creator';world.sync();assert.equal(world.headerName(1000),'third.creator');assert.equal(right.getAttribute('data-bd-identity-current'),'other.creator');});
ok('no original available is not invented',()=>{delete name.__reactProps$test;name.removeAttribute('data-bd-identity-current');name.removeAttribute('data-bd-orig');font.textContent='unknown';const r=world.sync();assert.equal(name.getAttribute('data-bd-identity-current'),null);});
ok('scan synchronizes names but does not gate recommendations on header equality',()=>{const s=src.slice(src.indexOf('  async function scan()'),src.indexOf('  function aiAliases'));assert(s.indexOf("mainRequest('BD_SYNC_IDENTITY'")<s.indexOf('const incoming = extract(c)'));assert(!s.includes('sameAsHeader('));assert(s.includes('if(!card?.name){'));assert(s.indexOf('void qualificationTick();retryCard();return;')<s.indexOf('const incoming = extract(c)'));});
// Exercise the real MAIN listener and isolated-world request dispatcher together.
const listeners=new Set(),win={addEventListener:(t,f)=>listeners.add(f),removeEventListener:(t,f)=>listeners.delete(f),postMessage:data=>{for(const f of [...listeners])f({source:win,origin:'https://mock.local',data});}};
Object.assign(world,{window:win,location:{origin:'https://mock.local'},taskDraining:true,runState:{},activeInviteStep:null,pendingMain:new Map(),crypto:require('crypto'),setTimeout,clearTimeout});
vm.runInContext(main.slice(main.indexOf("  window.addEventListener('message',event=>",main.indexOf('  function refreshIdentityOriginals()')),main.indexOf('  // 还没有原文')),world);
vm.runInContext(src.slice(src.indexOf('  function mainRequest('),src.indexOf('  function scrollVisible('))+'globalThis.request=mainRequest;',world);
(async()=>{const r=await world.request('BD_SYNC_IDENTITY','',1000);ok('real request/result bridge resolves, including after stopped task',()=>{assert.equal(r.ok,true);assert.equal(world.pendingMain.size,0);assert.equal(listeners.size,1);});fs.writeFileSync('work/decision-0979/identity-results.json',JSON.stringify({passed:count,realBrowser:false},null,2));console.log({passed:count});})().catch(e=>{console.error(e);process.exitCode=1;});

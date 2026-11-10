const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('outputs/bd-collector-step1-0.9.21/main-world.js','utf8');
const ID='1730550882086849477',OTHER='1111111111111111111',HIDDEN='2222222222222222222';
let now=0,mode='product',input,rows=[],scheduled=[],queries=[],events=[],replies=[],logs=[],idSearches=0,policy='success',badWrites=0,sends=0,rerender=false,failClear=false,failProfile=false,churn=false;
class Clock extends Date{static now(){return now;}}
const rect=(left=100,top=100,width=300,height=30)=>({left,top,right:left+width,bottom:top+height,width,height});
class E{
 constructor(tag,text='',r=rect()){this.tagName=tag;this._text=text;this.r=r;this.children=[];this.parentElement=null;this.attrs={};this.className='';this.isConnected=true;this.hidden=false;}
 append(...nodes){for(const n of nodes){this.children.push(n);n.parentElement=this;}}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}get innerText(){return this._text+this.children.map(c=>c.innerText).join('\n');}
 getBoundingClientRect(){return this.r;}getClientRects(){return this.hidden?[]:[this.r];}getAttribute(k){return this.attrs[k]??(k==='class'?this.className:null);}
 contains(n){for(;n;n=n.parentElement)if(n===this)return true;return false;}
 closest(sel){for(let n=this;n;n=n.parentElement){if(sel==='input,textarea'&&n.tagName==='INPUT')return n;if(sel.includes('button')&&n.tagName==='BUTTON')return n;}return null;}
 querySelector(sel){if(sel==='img')return this.children.find(c=>c.tagName==='IMG')||null;return this.querySelectorAll(sel)[0]||null;}
 querySelectorAll(sel){const all=[];const walk=n=>{for(const c of n.children){all.push(c);walk(c);}};walk(this);
  if(sel==='*')return all;if(sel.includes('aria-busy'))return[];
  if(sel.includes('svg'))return all.filter(n=>n.tagName==='SVG');return[];
 }
 dispatchEvent(e){events.push([now,e.type,this.tagName,this.value,e.key,e.keyCode]);if(this.tagName==='INPUT'&&e.type==='keydown'&&e.key==='Enter'&&e.keyCode===13)search();if(rerender&&this.tagName==='INPUT'&&e.type==='change')freshInput(this.value);return true;}scrollIntoView(){}click(){if(this===icon)search();else if(this===send)sends++;}
}
class Input extends E{
 constructor(value=''){super('INPUT','',rect(180,100,200));this._value=value;}
 get value(){return this._value;}set value(v){if(v===''&&failClear)throw Error('模拟清空失败');this._value=v;events.push([now,'setter',v]);if(v===ID&&badWrites>0){badWrites--;this._value='OLD';}}
 focus(){events.push([now,'focus']);}select(){events.push([now,'select']);}blur(){events.push([now,'blur']);}
}
const pane=new E('DIV','',rect(80,80,500,600)),box=new E('DIV'),label=new E('SPAN','ID',rect(110,100,50)),icon=new E('SVG','',rect(370,100,20)),send=new E('BUTTON','发送',rect(420,150,50));
box.className='core-input-group-search';
function freshInput(value){if(input)input.isConnected=false;input=new Input(value);box.children=[];box.append(label,input,icon);}
function setRows(ids,hiddenId=null){rows=ids.map((id,i)=>{const card=new E('DIV','',rect(100,150+i*70,350,60)),leaf=new E('SPAN','ID:'+id,rect(130,155+i*70,250,24)),img=new E('IMG','',rect(100,150+i*70,25,25));leaf.hidden=id===hiddenId;card.append(img,leaf);card.append(new E('SPAN','Bag '+id));card.append(send);return {id,card,leaf};});pane.children=[];pane.append(box,...rows.map(r=>r.card));}
const tab=new E('DIV','商品98');
function search(){
 const value=input.value;queries.push({at:now,value});
 if(!value){setRows([OTHER]);return;}
 if(value!==ID){setRows([OTHER]);return;}
 idSearches++;
 // First search can change the result IDs/count without ever returning the target.
 const shouldMatch=policy==='success'||(policy==='retry'&&idSearches>=2);
 scheduled.push({at:now+1000,fn:()=>setRows(shouldMatch?[OTHER,ID]:[HIDDEN])});
}
function advance(ms){now+=ms;if(churn){tab._text='商品'+(98+Math.floor(now/100));setRows([OTHER]);}const ready=scheduled.filter(x=>x.at<=now);scheduled=scheduled.filter(x=>x.at>now);ready.forEach(x=>x.fn());}
const fakeTimer=(f,ms)=>{advance(ms);queueMicrotask(f);return 1;};
const ctx={console:{log:(...a)=>logs.push(a)},Date:Clock,setTimeout:fakeTimer,Event:class{constructor(type){this.type=type;}},KeyboardEvent:class{constructor(type,options){Object.assign(this,{type},options);}},MouseEvent:class{constructor(t){this.type=t;}},PointerEvent:class{constructor(t){this.type=t;}},
 HTMLInputElement:Input,HTMLTextAreaElement:Input,MutationObserver:class{constructor(){throw Error('商品不应再等待列表稳定');}},
 window:{innerWidth:1200,innerHeight:900},document:{documentElement:new E('HTML'),createElement:t=>new E(t.toUpperCase()),elementFromPoint:()=>null},
 props:()=>[],visible:e=>!!e?.getClientRects().length,zw:s=>String(s||''),nospace:s=>String(s||'').replace(/\s+/g,'').toLowerCase(),leafText:e=>e?.textContent?.trim()||'',
 getComputedStyle:e=>({display:e.hidden?'none':'block',visibility:'visible',opacity:'1'}),
 rightPanel:()=>pane,coreTabs:()=>({product:tab,content:pane}),activePane:()=>pane,tabOn:()=>mode==='product',paneShown:()=>mode==='product',productSearchInput:()=>input,
 TAB_TYPE_RE:/^(ID|名称|商品名称|Name|Product name|Title)$/i,describe:e=>e?.tagName||'none',switchedTo:()=>true,
 pressEnter:()=>{events.push([now,'enter']);search();},reactClick:e=>{if(e===icon){events.push([now,'magnifier']);search();}else if(e===send)sends++;else throw Error('no react props');},
 profileShowsName:()=>true,switchTab:async which=>{if(which==='profile'&&failProfile)throw Error('模拟切回主页失败');mode=which==='product'?'product':'profile';events.push([now,'tab',which]);return{ok:true,tab,content:pane};},
 waitFor:async(check,ms,reason)=>{const until=now+ms;while(true){const v=check();if(v)return v;if(now>=until)throw Error(reason);advance(100);}},
 leaves:(root,re)=>root.querySelectorAll('*').filter(e=>ctx.visible(e)&&!e.children.some(c=>re.test(ctx.leafText(c)))&&re.test(ctx.leafText(e))),
};vm.createContext(ctx);
vm.runInContext(source.slice(source.indexOf('  function setNativeValue('),source.indexOf('  const editorUsable')),ctx);
vm.runInContext(source.slice(source.indexOf('  function pressEnter('),source.indexOf('  // 聊天记录区的全部文字')),ctx);
vm.runInContext(source.slice(source.indexOf('  const ID_LINE'),source.indexOf('  // ---- 切换右侧分页')),ctx);
vm.runInContext(source.slice(source.indexOf('  const productDelay'),source.indexOf('  const tabDesc')),ctx);
const a=source.indexOf("      if (m.type === 'BD_SEND_PRODUCT')"),b=source.indexOf("      if (m.type === 'BD_INVITE_SEND')",a);
vm.runInContext('this.request=async function(m){const reply=(ok,reason,extra)=>replies.push({ok,reason,extra,at:Date.now(),mode:currentMode(),input:productSearchInput().value});'+source.slice(a,b)+'}',Object.assign(ctx,{replies,currentMode:()=>mode}));
function reset(nextPolicy='success',oldText='上一个达人的搜索词'){
 mode='product';idSearches=0;policy=nextPolicy;tab._text='商品98';failClear=false;failProfile=false;churn=false;scheduled=[];queries=[];events=[];logs=[];replies.length=0;freshInput(oldText);setRows([OTHER]);
}
(async()=>{
 for(const name of ['one','two','three','tanattana']){
  reset();const started=now;await ctx.request({type:'BD_SEND_PRODUCT',name,id:ID,dry:true});
  assert(replies.at(-1).ok,replies.at(-1).reason);assert.equal(input.value,'');assert.equal(mode,'profile');
  assert.equal(queries[0].value,ID,'first submission must directly use ID');assert(queries.every(q=>q.value===ID),'must never submit an empty query');assert.equal(queries.length,1);
  const selected=events.findIndex(e=>e[1]==='select'),written=events.findIndex(e=>e[1]==='setter'&&e[2]===ID);assert(selected<written);assert.equal(events.filter(e=>e[1]==='setter')[0][2],ID);const keys=events.filter(e=>['keydown','keypress','keyup'].includes(e[1]));assert.deepEqual(keys.map(e=>e[1]),['keydown','keypress','keyup']);assert(keys.every(e=>e[4]==='Enter'&&e[5]===13));
  assert(events.some(e=>e[1]==='input'));assert(events.some(e=>e[1]==='change'));assert.equal(replies.at(-1).mode,'profile','reply only after cleanup/profile');
  assert(logs.some(a=>a.includes('1730550882086849477')||a.join(' ').includes('已匹配精确 ID')));
 }
 assert.equal(sends,0,'dry tests must not send');
 reset('retry');const start=now;await ctx.request({type:'BD_SEND_PRODUCT',name:'retry',id:ID,dry:true});assert(replies.at(-1).ok,replies.at(-1).reason);assert(now-start>=8000,'must wait 8s despite changed wrong IDs');
 assert.equal(events.filter(e=>e[1]==='keydown').length,1,'retry must not send Enter again');assert.equal(events.filter(e=>e[1]==='magnifier').length,1,'retry clicks magnifier exactly once');
 reset();badWrites=2;await ctx.request({type:'BD_SEND_PRODUCT',name:'refill',id:ID,dry:true});assert(replies.at(-1).ok,replies.at(-1).reason);assert.equal(events.filter(e=>e[1]==='setter'&&e[2]===ID).length,3);
 reset();rerender=true;await ctx.request({type:'BD_SEND_PRODUCT',name:'rerender',id:ID,dry:true});assert(replies.at(-1).ok,replies.at(-1).reason);assert.equal(input.value,'');rerender=false;
 reset();badWrites=3;await ctx.request({type:'BD_SEND_PRODUCT',name:'badfill',id:ID,dry:true});assert(!replies.at(-1).ok);assert(replies.at(-1).reason.includes('重填3次'));assert.equal(input.value,'');assert.equal(mode,'profile');
 reset('fail');const failStart=now;await ctx.request({type:'BD_SEND_PRODUCT',name:'fail',id:ID,dry:true});const failed=replies.at(-1);assert(!failed.ok);assert(failed.reason.includes('两轮各8秒'));assert(now-failStart>=16000);assert.equal(failed.extra.diagnostics.inputValue,ID);assert.equal(failed.extra.diagnostics.searchMode,'ID');assert.equal(failed.extra.diagnostics.pagination,'商品98');assert.deepEqual([...failed.extra.diagnostics.ids],[HIDDEN]);assert.equal(input.value,'');assert.equal(mode,'profile');
 reset();setRows([ID],ID);assert.equal(ctx.visibleProductResults().length,0,'hidden ID must not match');
 reset();churn=true;await ctx.request({type:'BD_SEND_PRODUCT',name:'infinite-list',id:ID,dry:true});assert(replies.at(-1).ok,replies.at(-1).reason);churn=false;
 reset();failClear=true;failProfile=true;await ctx.request({type:'BD_SEND_PRODUCT',name:'cleanup-fail',id:ID,dry:true});assert(replies.at(-1).ok,'cleanup errors must not turn success into failure');assert(logs.some(a=>a.join(' ').includes('模拟清空失败')));assert(logs.some(a=>a.join(' ').includes('模拟切回主页失败')));
 reset();const savedCleanup=ctx.cleanupProductSearch;ctx.cleanupProductSearch=async()=>{throw Error('unexpected cleanup');};await ctx.request({type:'BD_SEND_PRODUCT',name:'unexpected-cleanup',id:ID,dry:true});assert(replies.at(-1).ok);ctx.cleanupProductSearch=savedCleanup;
 assert.equal(sends,0);assert(!source.includes('waitProductListStable'));
 console.log('PASS product: four consecutive same-ID searches with stale text; exact ID among 98/multiple results; direct overwrite/input/change; 3 retries; 500ms polling/8s+8s fallback; full failure diagnostics; hidden exclusion; cleanup errors only logged; changing list does not block; Enter 13 then one magnifier; no sends');
})().catch(e=>{console.error(e);process.exitCode=1;});

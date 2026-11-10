const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync('outputs/bd-collector-step1-0.9.36/main-world.js','utf8');
const ID='1730550882086849477',OTHER='1111111111111111111',HIDDEN='2222222222222222222';
let now=0,mode='product',input,rows=[],scheduled=[],queries=[],events=[],replies=[],logs=[],idSearches=0,policy='success',badWrites=0,sends=0,rerender=false,failClear=false,failProfile=false,churn=false,effectiveWay="react",reactName="onPressEnter",reactDepth=0; 
class Clock extends Date{static now(){return now;}}
const rect=(left=100,top=100,width=300,height=30)=>({left,top,right:left+width,bottom:top+height,width,height});
class E{
 constructor(tag,text='',r=rect()){this.nodeType=1;this.tagName=tag;this._text=text;this.r=r;this.children=[];this.parentElement=null;this.attrs={};this.className='';this.isConnected=true;this.hidden=false;}
 append(...nodes){for(const n of nodes){this.children.push(n);n.parentElement=this;}}
 matches(sel){return sel.split(',').includes(this.tagName.toLowerCase());}
 get childNodes(){return [...(this._text?[{nodeType:3,textContent:this._text}]:[]),...this.children];}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}get innerText(){return this._text+this.children.map(c=>c.innerText).join('\n');}
 getBoundingClientRect(){return this.r;}getClientRects(){return this.hidden?[]:[this.r];}getAttribute(k){return this.attrs[k]??(k==='class'?this.className:null);}
 contains(n){for(;n;n=n.parentElement)if(n===this)return true;return false;}
 closest(sel){for(let n=this;n;n=n.parentElement){if(sel==='input,textarea'&&n.tagName==='INPUT')return n;if(sel.includes('button')&&n.tagName==='BUTTON')return n;}return null;}
 querySelector(sel){if(sel==='img')return this.children.find(c=>c.tagName==='IMG')||null;return this.querySelectorAll(sel)[0]||null;}
 querySelectorAll(sel){const all=[];const walk=n=>{for(const c of n.children){all.push(c);walk(c);}};walk(this);
  if(sel==='*')return all;if(sel.includes('aria-busy'))return[];
  if(sel.includes('svg'))return all.filter(n=>n.tagName==='SVG');return[];
 }
 dispatchEvent(e){events.push([now,e.type,this.tagName,this.value,e.key,e.keyCode]);if(this.tagName==='INPUT'&&e.type==='keydown'&&e.key==='Enter'&&e.keyCode===13&&effectiveWay==='keyboard')search();if(this===icon&&e.type==='click'&&effectiveWay==='mouse')search();if(rerender&&this.tagName==='INPUT'&&e.type==='change')freshInput(this.value);return true;}scrollIntoView(){}click(){if(this===icon)search();else if(this===send)sends++;}
}
class Input extends E{
 constructor(value=''){super('INPUT','',rect(180,100,200));this._value=value;}
 get value(){return this._value;}set value(v){if(v===''&&failClear)throw Error('模拟清空失败');this._value=v;events.push([now,'setter',v]);if(v===ID&&badWrites>0){badWrites--;this._value='OLD';}}
 focus(){events.push([now,'focus']);}select(){events.push([now,'select']);}blur(){events.push([now,'blur']);}
}
const pane=new E('DIV','',rect(80,80,500,600)),box=new E('DIV'),label=new E('SPAN','ID',rect(110,100,50)),icon=new E('SVG','',rect(370,100,20)),send=new E('BUTTON','发送',rect(420,150,50));
box.className='core-input-group-search';
function freshInput(value){if(input)input.isConnected=false;input=new Input(value);box.children=[];box.append(label,input,icon);delete box['__reactProps$test'];delete pane['__reactProps$test'];const owner=[input,box,pane][reactDepth];owner['__reactProps$test']={[reactName]:(e)=>{events.push([now,'callback',reactName,reactDepth]);assert.equal(e.target,input);assert.equal(e.currentTarget,input);assert.equal(e.key,'Enter');assert.equal(e.keyCode,13);assert.equal(e.which,13);e.preventDefault();e.stopPropagation();if(effectiveWay==='react')search();}};}
function setRows(ids,hiddenId=null){rows=ids.map((id,i)=>{const card=new E('DIV','',rect(100,150+i*70,350,60)),leaf=new E('SPAN','ID:'+id,rect(130,155+i*70,250,24)),img=new E('IMG','',rect(100,150+i*70,25,25));leaf.hidden=id===hiddenId;card.append(img,leaf);card.append(new E('SPAN','Bag '+id));card.append(send);return {id,card,leaf};});pane.children=[];pane.append(box,...rows.map(r=>r.card));}
const tab=new E('DIV','商品'),badge=new E('SPAN','98'),tabHeader=new E('DIV');tabHeader.append(tab,badge);
function search(){
 const value=input.value;queries.push({at:now,value});
 if(!value){setRows([OTHER]);return;}
 if(value!==ID){setRows([OTHER]);return;}
 idSearches++;
 // First search can change the result IDs/count without ever returning the target.
 const shouldMatch=policy==='success'||(policy==='retry'&&idSearches>=2);
 scheduled.push({at:now+1000,fn:()=>{setRows(shouldMatch?[ID]:[HIDDEN]);badge._text=shouldMatch?'1':'98';}});
}
function advance(ms){now+=ms;if(churn){tab._text='商品'+(98+Math.floor(now/100));setRows([OTHER]);}const ready=scheduled.filter(x=>x.at<=now);scheduled=scheduled.filter(x=>x.at>now);ready.forEach(x=>x.fn());}
const fakeTimer=(f,ms)=>{advance(ms);queueMicrotask(f);return 1;};
const ctx={console:{log:(...a)=>logs.push(a)},Date:Clock,setTimeout:fakeTimer,Event:class{constructor(type){this.type=type;}},KeyboardEvent:class{constructor(type,options){Object.assign(this,{type},options);}preventDefault(){}stopPropagation(){}},MouseEvent:class{constructor(t){this.type=t;}},PointerEvent:class{constructor(t){this.type=t;}},
 HTMLInputElement:Input,HTMLTextAreaElement:Input,MutationObserver:class{constructor(){throw Error('商品不应再等待列表稳定');}},
 window:{innerWidth:1200,innerHeight:900},document:{documentElement:new E('HTML'),createElement:t=>new E(t.toUpperCase()),elementFromPoint:()=>null},
 props:el=>Object.keys(el).filter(k=>k.startsWith("__reactProps")).map(k=>el[k]),visible:e=>!!e?.getClientRects().length,zw:s=>String(s||''),nospace:s=>String(s||'').replace(/\s+/g,'').toLowerCase(),leafText:e=>e?.textContent?.trim()||'',
 getComputedStyle:e=>({display:e.hidden?'none':'block',visibility:'visible',opacity:'1'}),
 rightPanel:()=>pane,coreTabs:()=>({product:tab,content:pane}),activePane:()=>pane,tabOn:()=>mode==='product',paneShown:()=>mode==='product',productSearchInput:()=>input,
 TAB_TYPE_RE:/^(ID|名称|商品名称|Name|Product name|Title)$/i,describe:e=>e?.tagName||'none',switchedTo:()=>true,
 pressEnter:()=>{events.push([now,'enter']);search();},reactClick:e=>{if(e===icon){events.push([now,'magnifier']);if(effectiveWay==='iconReact')search();}else if(e===send)sends++;else throw Error('no react props');},
 profileShowsName:()=>true,switchTab:async which=>{if(which==='profile'&&failProfile)throw Error('模拟切回主页失败');mode=which==='product'?'product':'profile';events.push([now,'tab',which]);return{ok:true,tab,content:pane};},
 waitFor:async(check,ms,reason)=>{const until=now+ms;while(true){const v=check();if(v)return v;if(now>=until)throw Error(reason);advance(100);}},
 leaves:(root,re)=>root.querySelectorAll('*').filter(e=>ctx.visible(e)&&!e.children.some(c=>re.test(ctx.leafText(c)))&&re.test(ctx.leafText(e))),
};ctx.guardOperation=()=>{};ctx.delay=ms=>new Promise(resolve=>ctx.setTimeout(resolve,ms));vm.createContext(ctx);
vm.runInContext(source.slice(source.indexOf('  const props ='),source.indexOf('  const fiberOf =')),ctx);
vm.runInContext(source.slice(source.indexOf('  function makeReactEvent('),source.indexOf('  function reactClick(')),ctx);
vm.runInContext(source.slice(source.indexOf('  function setNativeValue('),source.indexOf('  const editorUsable')),ctx);
vm.runInContext(source.slice(source.indexOf('  function pressEnter('),source.indexOf('  // 聊天记录区的全部文字')),ctx);
vm.runInContext(source.slice(source.indexOf('  const ID_LINE'),source.indexOf('  // ---- 切换右侧分页')),ctx);
vm.runInContext(source.slice(source.indexOf('  const productDelay'),source.indexOf('  const tabDesc')),ctx);
const a=source.indexOf("      if (m.type === 'BD_SEND_PRODUCT')"),b=source.indexOf("      if (m.type === 'BD_INVITE_SEND')",a);
vm.runInContext('this.request=async function(m){const reply=(ok,reason,extra)=>replies.push({ok,reason,extra,at:Date.now(),mode:currentMode(),input:productSearchInput().value});'+source.slice(a,b)+'}',Object.assign(ctx,{replies,currentMode:()=>mode}));
function reset(nextPolicy='success',oldText='上一个达人的搜索词'){
 mode='product';idSearches=0;policy=nextPolicy;tab._text='商品';badge._text='98';failClear=false;failProfile=false;churn=false;scheduled=[];queries=[];events=[];logs=[];replies.length=0;freshInput(oldText);setRows([OTHER]);
}
(async()=>{
 const realSetRows=setRows;setRows=(ids,hiddenId)=>{realSetRows(ids,hiddenId);for(const row of rows){row.leaf._text='';row.leaf.append(new E('SPAN','ID:'),new E('SPAN',row.id,rect(0,0,0,0)));}};
 const effective=[];
 for(const [name,handler,depth] of [['one','onPressEnter',0],['two','onSearch',1],['three','onKeyDown',2],['tanattana','onKeyPress',0]]){
  effectiveWay='react';reactName=handler;reactDepth=depth;reset();
  assert.deepEqual([...ctx.visibleProductIds()],[OTHER],'split ID text must be readable before triggering');
  assert.equal(ctx.productSearchDiagnostics().count,'98','badge outside title must be read');
  await ctx.request({type:'BD_SEND_PRODUCT',name,id:ID,dry:true});const reply=replies.at(-1);assert(reply.ok,reply.reason);assert(reply.extra.searchMethod.includes(handler));
  const before=logs.find(a=>a.includes('| 触发前:'))?.at(-1);assert.deepEqual([...before.ids],[OTHER]);
  const after=logs.find(a=>a.includes('| 搜索结束 | 生效方式:'));assert(after);const diag=after[after.indexOf('| 触发后:')+1];assert.deepEqual([...diag.ids],[ID]);assert.equal(diag.count,'1');
  assert(!events.some(e=>e[1]==='keydown'),'direct callback match must skip keyboard');assert(!events.some(e=>e[1]==='magnifier'));
  assert.equal(input.value,'');assert.equal(mode,'profile');assert(queries.every(q=>q.value===ID));effective.push(reply.extra.searchMethod);
 }
 for(const [way,expected,minWait] of [['keyboard','模拟 Enter',3000],['iconReact','放大镜 React',6000],['mouse','完整鼠标事件',9000]]){
  effectiveWay=way;reactName='onPressEnter';reactDepth=0;reset();const start=now;await ctx.request({type:'BD_SEND_PRODUCT',name:way,id:ID,dry:true});const r=replies.at(-1);assert(r.ok,r.reason);assert(r.extra.searchMethod.includes(expected));assert(now-start>=minWait);
  const keys=events.filter(e=>['keydown','keypress','keyup'].includes(e[1]));assert.deepEqual(keys.map(e=>e[1]),['keydown','keypress','keyup']);assert(keys.every(e=>e[4]==='Enter'&&e[5]===13));
 }
 effectiveWay='react';reactName='onPressEnter';reactDepth=0;reset();input['__reactProps$test'].onPressEnter=()=>events.push([now,'noop']);box['__reactProps$test']={onSearch:e=>{assert.equal(e.target,input);search();}};const multiStart=now;await ctx.request({type:'BD_SEND_PRODUCT',name:'multiple-handlers',id:ID,dry:true});assert(replies.at(-1).ok);assert(replies.at(-1).extra.searchMethod.includes('onSearch'));assert(now-multiStart>=3000);
 effectiveWay='react';reset();badWrites=2;await ctx.request({type:'BD_SEND_PRODUCT',name:'retry-fill',id:ID,dry:true});assert(replies.at(-1).ok);assert.equal(events.filter(e=>e[1]==='setter'&&e[2]===ID).length,3);
 reset();rerender=true;await ctx.request({type:'BD_SEND_PRODUCT',name:'rerender',id:ID,dry:true});assert(replies.at(-1).ok,replies.at(-1).reason);rerender=false;
 reset('fail');const started=now;await ctx.request({type:'BD_SEND_PRODUCT',name:'fail',id:ID,dry:true});const fail=replies.at(-1);assert(!fail.ok);assert(fail.reason.includes('各等待3秒'));assert(now-started>=12000);assert.equal(fail.extra.diagnostics.inputValue,ID);assert.equal(fail.extra.diagnostics.searchMode,'ID');assert.deepEqual([...fail.extra.diagnostics.ids],[HIDDEN]);assert.equal(fail.extra.diagnostics.count,'98');
 reset();setRows(['1234567890']);assert.deepEqual([...ctx.visibleProductIds()],['1234567890']);
 reset();setRows([ID]);rows[0].card.hidden=true;assert.equal(ctx.visibleProductIds().length,0);assert.equal(ctx.visibleProductResults().length,0);
 reset();failClear=failProfile=true;await ctx.request({type:'BD_SEND_PRODUCT',name:'cleanup-fails',id:ID,dry:true});assert(replies.at(-1).ok);
 assert.equal(sends,0,'all dry tests must leave send untouched');assert(!source.includes('waitProductListStable'));
 fs.writeFileSync('work/0936-effective-methods.json',JSON.stringify(effective,null,2));
 console.log('PASS: four dry targets, real __reactProps callbacks, forced keyboard, React magnifier, full mouse, 3s sequencing, split/zero-width ID textContent, external tab badge, diagnostics, refill/rerender, nonfatal cleanup; send clicks=0');
})().catch(e=>{console.error(e);process.exitCode=1;});

const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('outputs/bd-collector-step1-0.9.35/main-world.js','utf8');
let dialog=null,images=0,confirmCalls=0,cancelCalls=0,confirmAttempt=0,mode='react',events=[],logs=[],composers=[];
class NativeEvent{constructor(type,opts={}){Object.assign(this,opts,{type});}preventDefault(){}stopPropagation(){}}
class Button{
 constructor(text,original){this.textContent=text;this.original=original;this.parentElement=null;this.disabled=false;this.__reactProps$test={onClick:e=>{
  e.persist();e.preventDefault();e.stopPropagation();assert.equal(e.isDefaultPrevented(),false);assert.equal(e.isPropagationStopped(),false);assert(e.nativeEvent instanceof NativeEvent);assert.equal(e.currentTarget,this);
  if(this===dialog?.cancel){cancelCalls++;dialog=null;}else if(this===dialog?.confirm){confirmAttempt++;if(mode==='fail')throw Error('mock handler failure');confirmCalls++;images++;dialog=null;}
 }};}
 getBoundingClientRect(){return{left:10,top:20,width:30,height:40};}getClientRects(){return [{}];}
 dispatchEvent(e){events.push(e.type);if(e.type==='click'&&mode==='mouse')this.clickEffect();}
 clickEffect(){if(this===dialog?.cancel){cancelCalls++;dialog=null;}else{confirmCalls++;images++;dialog=null;}}
 click(){if(mode==='click')this.clickEffect();}
}
function open(){const confirm=new Button(' 确 认 '),cancel=new Button(' 取 消 ');dialog={confirm,cancel,textContent:'发送图片',querySelectorAll:()=>[confirm,cancel],querySelector:()=>({}),contains:n=>n===dialog};}
const ctx={window:{},console:{log:(...a)=>logs.push(a)},document:{querySelectorAll:selector=>selector==='input[data-bd-file-key]'?[{dataset:{bdFileKey:undefined},files:[{size:200}]}]:dialog?[dialog]:[],dispatchEvent:e=>{if(e.key==='Escape')dialog=null;}},
 MouseEvent:NativeEvent,KeyboardEvent:NativeEvent,PointerEvent:NativeEvent,visible:e=>!!e?.getClientRects?.().length||e===dialog,
 props:e=>Object.keys(e).filter(k=>k.startsWith('__reactProps$')).map(k=>e[k]),origText:e=>e.original||e.textContent,
 waitFor:async(check,timeout,reason)=>{for(let i=0;i<3;i++){const r=check();if(r)return r;}throw Error(reason||'mock timeout');},
 switchedTo:()=>true,currentEditor:()=>({}),editorUsable:()=>true,flat:s=>s||'',displayed:()=>'',composerImages:()=>composers,
 historyImageCount:()=>images,dataUrlFile:async()=>({}),putImage:async()=>{open();return 'mock paste';},removePreview:()=>{composers=[];},sendEnabled:()=>true,sendButton:()=>null};
ctx.BDC_IMAGE={phase:async(label,fn)=>fn()};ctx.guardOperation=()=>{};ctx.delay=ms=>new Promise(resolve=>ctx.setTimeout(resolve,ms));vm.createContext(ctx);vm.runInContext(src.slice(src.indexOf('  function makeReactEvent('),src.indexOf('  async function waitFor(')),ctx);
vm.runInContext(src.slice(src.indexOf('  const IMAGE_DIALOG_SELECTOR='),src.indexOf('  async function resetInvite(')),ctx);
(async()=>{
 for(const name of ['DryA','DryB']){const result=await ctx.sendPoster({name,dry:true});assert(result.ok,result.reason);assert(!dialog);}
 assert.equal(confirmCalls,0);assert.equal(cancelCalls,2);
 for(const name of ['RealA','RealB']){const before=images;const result=await ctx.sendPoster({name,dry:false});assert(result.ok,result.reason);assert(!dialog);assert.equal(images,before+1);assert.equal(result.extra.method,'reactClick');}
 assert.equal(confirmCalls,2);assert(events.includes('pointerdown'));assert(logs.some(x=>x.includes('reactClick')));
 // Verify other fallbacks stop after success; no duplicate confirm.
 mode='mouse';let before=confirmCalls;assert((await ctx.sendPoster({name:'Mouse',dry:false})).ok);assert.equal(confirmCalls,before+1);
 mode='click';before=confirmCalls;assert((await ctx.sendPoster({name:'Click',dry:false})).ok);assert.equal(confirmCalls,before+1);
 // A failing confirmation handler must be caught and the modal cancelled before returning failure.
 mode='fail';const failed=await ctx.sendPoster({name:'Fail',dry:false});assert(!failed.ok);assert(!dialog);assert.equal(failed.extra.cleanupFailed,false);
 // Translate button text but keep original label; Thai exact label also accepted.
 open();dialog.confirm.textContent='translated';dialog.confirm.original='Confirm';assert(ctx.imageButton(dialog,'confirm'));dialog.confirm.original='ยืนยัน';assert(ctx.imageButton(dialog,'confirm'));dialog.confirm.original='Not confirm';assert.equal(ctx.imageButton(dialog,'confirm'),undefined);dialog=null;
 // Broken React onClick falls through to onMouseDown using the same complete event.
 const target=new Button('');let fallback=false;target.__reactProps$test={onClick:()=>{throw Error('first failed');},onMouseDown:e=>{e.persist();assert(e.nativeEvent instanceof NativeEvent);fallback=true;}};ctx.reactClick(target);assert(fallback);
 const keyboard=ctx.makeReactEvent(target,'keydown',{key:'Enter',keyCode:13});assert(keyboard.nativeEvent instanceof NativeEvent);assert.equal(keyboard.which,13);assert.equal(keyboard.key,'Enter');
 assert(!src.includes('nativeEvent: {}'));assert(!src.includes('handler({'));
 ctx.putImage=async()=> 'mock paste without dialog';const noDialog=await ctx.sendPoster({name:'NoDialog',dry:true});assert(!noDialog.ok);assert(!dialog);
 console.log('PASS posters: 2 dry cancel only + 2 formal mocked image sends; mouse/click/react ordered and stop on success; persist methods + real event classes; throwing handler fallback; failure cancels modal; original/English/Thai labels; no real messages.');
})().catch(e=>{console.error(e);process.exitCode=1;});

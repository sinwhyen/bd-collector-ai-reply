'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ext=path.resolve(process.argv[2]);
const M=require(path.join(ext,'stage-media.js')),G=require(path.join(ext,'selection-guide.js'));
const ph={shopCode:'PH',shop:'Bao Daren PH',shopId:'8647201452420596813',shopRegion:'PH'};
for(const other of [{...ph,shopCode:'PH_SWIM'},{...ph,shopId:'999'},{...ph,shopRegion:'TH'},{shopCode:'PH'}])assert.equal(M.matches(other),false);
assert.ok(M.matches(ph));assert.ok(M.matches({...ph,shopId:''}));
const view={scopeToken:'a'.repeat(64),shop:'PH',stage:'negotiating',round:1,revision:3};
const c=text=>({sender:'creator',text}), bd=text=>({sender:'bd',text});
function check(stage,msg,expected,d={}){
 assert.equal(M.recommend({...view,stage},d,[bd('earlier'),...msg]),expected);
}
check('negotiating',[c('How can I be sure I will get my money back?')],'refund');
check('negotiating',[c('Is the double commission legit?')],'commission');
check('negotiating',[c('Sure, I agree to the commission plan.')],null);
check('picking',[c('Can I choose a different bag?')],null);
check('cart',[c('[图片]')],'coupon');
check('cart',[c('Four items in my cart')],null);
check('coupon',[c('I got the coupon')],'couponTotal');
check('coupon',[c("I haven't received my coupon")],null);
check('coupon',[c('I got the coupon'),c('[图片]')],null);
check('price_review',[c('[图片]')],null);
check('paid_reported',[c('Which screenshot?')],'order');
check('paid_reported',[c('Which screenshot?')],null,{sceneV3:{key:'C03',orderScreenshotProvided:true}});
check('delivered',[c('How do I screenshot my review?')],'review');
check('negotiating',[c('Is the commission real?'),bd('Here is a case')],null);
check('negotiating',[c('Is the commission real?')],null,{humanReview:{required:true}});
const sources=fs.readFileSync(path.join(ext,'content.js'),'utf8');
const runtime=sources.slice(sources.indexOf('  async function stageMediaOffer'),sources.indexOf('  async function manualStageMedia'));
async function simulate({dry=false,interrupt=false,dubious=false,kind='refund'}={}){
 const rows=kind==='couponTotal'?[c('I got the coupon')]:[c('How can I be sure I will get my money back?')];
 const p={...view,stage:kind==='couponTotal'?'coupon':'negotiating'};
 const records={},sends=[];let token='creator-turn-1';
 const ctx={attachedProgress:()=>p,stage1Key:()=>token,nameKey:s=>s,selectionSending:false,selectionMonitor:null,
   getLocal:async key=>records[key],BDC_STAGE_MEDIA:M,aiShopInfo:()=>ph,sameProgressChat:()=>true,
   progressSnapshot:{},currentDecision:()=>({}),cleanBuffer:()=>rows,hashStr:s=>s,
   selectionCreatorTail:()=>token,replyShopChoiceKey:()=>ph.shopId,crypto,config:{},
   autoReply:{stop:false,dry,stats:{sent:0,filled:0}},progressIdentityMismatch:()=>false,readCard:()=>({name:'person'}),
   arHandoffs:async()=>({}),arArchiveSave:async()=>{},scan:async()=>{},
   mainRequest:async(type)=>{assert.equal(type,'BD_INVITE_DRY');sends.push('draft');},
   selectionStep:async(name,step,cfg,guard)=>{await guard();sends.push(step.type);if(interrupt)token+='new';if(dubious)throw Error('uncertain');},
   chrome:{storage:{onChanged:{addListener(){},removeListener(){}}},runtime:{sendMessage:async({value:v})=>{
     const k=M.key(v,v.kind);records[k]=G.advance(records[k],v);return {ok:true};
   }}}
 };
 vm.createContext(ctx);vm.runInContext(runtime,ctx);
 const offer=await ctx.stageMediaOffer(),send=()=>ctx.sendStageMedia('person',{},offer,false);
 if(interrupt||dubious){await assert.rejects(send);assert.ok((await ctx.stageMediaOffer()).uncertain);}
 else{await send();assert.deepEqual(sends,dry?['draft']:kind==='couponTotal'?['text']:['text','image']);
 if(dry)assert.deepEqual(records,{});else {assert.equal((await ctx.stageMediaOffer()).disabled,true);await assert.rejects(send);}}
}
(async()=>{for(const opts of [{},{dry:true},{interrupt:true},{dubious:true},{kind:'couponTotal'}])await simulate(opts);
for(const name of ['cart','coupon','order','review',...['commission','refund'].flatMap(s=>[1,2,3].map(i=>s+i))]){
 assert.ok(fs.statSync(path.join(ext,'media/PH',name+'.png')).size>1000);
}
console.log('Verified ten assets, shop isolation, stage routing, text-only totals, ordered delivery, dry mode, interruptions and duplicate protection.');
})().catch(e=>{console.error(e);process.exitCode=1;});

'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ext=path.resolve(process.argv[2]);
const G=require(path.join(ext,'selection-guide')),P=require(path.join(ext,'progress-card')),D=require(path.join(ext,'decision-layer'));
const source=fs.readFileSync(path.join(ext,'content.js'),'utf8');
const code=source.slice(source.indexOf('  let selectionSending='),source.indexOf('  async function sendManualSelection'));
const ids=['1234567890123456789','1234567890123456790','1234567890123456791'];
const cfg={links:ids.map(n=>'https://shop.tiktok.com/view/product/'+n),version:'v1',image:{dataUrl:'fixture',name:'cart.png'}};
const messages=[{sender:'bd',text:'亲爱的，我可以给你一张五折优惠券，这样你就不用花太多钱了。等你收到商品并完成产品评测和宣传视频后，我们会全额退款。你觉得怎么样？'},{sender:'creator',text:'是的亲爱的，我愿意。'}];
const shop='PH',creator='sample',view={...P.assess({shop,creator,messages}).view,scopeToken:'example',revision:2};
assert.equal(view.stage,'agreed');
assert.notEqual(P.assess({shop,creator,messages:[messages[0],{sender:'bd',text:'Would you like to do a completely free review?'},messages[1]]}).view.stage,'agreed');
const decision=D.evaluate({shop,progressCard:view,messages,qualification:{unitsSold:800,fulfillmentRate:90,videoMax:3000}});
assert.equal(decision.sceneV3.key,'C00');
assert.equal(G.productId('https://www.tiktok.com/shop/pdp/demo/'+ids[0]),ids[0]);
assert.throws(()=>G.plan({...cfg,links:[ids[0],ids[0],ids[2]]},'en'));
assert.throws(()=>G.plan({...cfg,image:null},'en'));
for(const lang of ['en','TH','MY','VN'])assert.equal(G.plan(cfg,lang).length,8);
async function simulate({dry=false,fail=-1,interrupt=-1,cfgValue=cfg}={}){
 const row={name:creator},calls=[],states={},arc={};
 let creatorText='Yes', last={count:1,last:{sender:'creator',text:'Yes'}};
 const ctx={attachedProgress:()=>view,currentDecision:()=>decision,getLocal:async k=>k===G.configKey('store')?cfgValue:states[k],
  BDC_SELECTION:G,config:{},autoReply:{running:true,dry,stats:{},state:{manual:{}}},replyShop:()=>shop,replyLanguage:()=>'en',replyShopChoiceKey:()=>'store',
  extract:()=>[{sender:'creator',text:creatorText}],key:m=>m.text,AUTO_SELECTORS:{wheelContent:'main'},arHandoffs:async()=>({}),readCard:()=>row,nameKey:s=>s,progressIdentityMismatch:()=>false,
  chrome:{storage:{onChanged:{addListener(){},removeListener(){}}},runtime:{sendMessage:async m=>{
   const k=G.runKey(m.value);try{states[k]=G.advance(states[k],m.value);return {ok:true};}catch(e){return {ok:false,reason:e.message};}
  }}},crypto,arArchiveSave:async()=>{},arLog(){},scan:async()=>{},assessProgress:async()=>{},progressSaved:null,
  inviteLastMessage:()=>last,inviteNormalize:s=>s||'',document:{querySelector:()=>({}),documentElement:{append(){}},createElement:()=>({dataset:{},remove(){}})},
  DataTransfer:class{items={add(){}}},BDC_IMAGE:{prepare:async()=>({})},sleep:async()=>{},Date,
 };
 function emit(kind,text,props={}){
   calls.push({kind,text});if(calls.length===fail)throw Error('模拟发送结果未知');
   last={count:last.count+1,last:{sender:'bd',text,...props}};
   if(calls.length===interrupt)creatorText='Wait!';
 }
 ctx.arSend=async(n,text)=>{emit('text',text);return {ok:true}};
 ctx.mainRequest=async(type,n,timeout,opts)=>{
   if(type==='BD_SEND_PRODUCT'){emit('product',opts.id,{productLinkProvided:true});return {title:opts.id};}
   if(type==='BD_SEND_IMAGE'){emit('image','[图片]',{images:[{}]});return {};}
   if(type==='BD_INVITE_DRY'){emit('dry',opts.text);return {};}
   throw Error(type);
 };
 vm.createContext(ctx);vm.runInContext(code,ctx);
 const run=()=>ctx.selectionGuide(creator,arc);
 if(fail>0 || interrupt>0 || !cfgValue.image)await assert.rejects(run);else await run();
 return {run,calls,state:states[G.runKey(view)],arc};
}
(async()=>{
 const sent=await simulate();
 assert.deepEqual(sent.calls.map(c=>c.kind),['text','product','product','product','text','text','text','image']);
 assert.deepEqual(sent.calls.slice(1,4).map(c=>c.text),ids);assert.match(sent.calls[6].text,/without our prior confirmation will not be reimbursed/);
 assert.equal(sent.state.next,8);await sent.run();assert.equal(sent.calls.length,8);
 const fail=await simulate({fail:3});assert.equal(fail.state.next,2);assert.ok(fail.state.claim);await assert.rejects(fail.run);assert.equal(fail.calls.length,3);
 const early=await simulate({interrupt:2});assert.equal(early.calls.length,2);
 const dry=await simulate({dry:true});assert.deepEqual(dry.calls.map(c=>c.kind),['dry']);assert.equal(dry.state,undefined);
 assert.equal((await simulate({cfgValue:{...cfg,image:null}})).calls.length,0);
 const done=P.assess({shop,creator,messages,completedSelectionRound:1});assert.equal(done.view.stage,'picking');
 assert.equal(P.assess({shop,creator,record:done.record,messages:[messages[1],{sender:'creator',text:'[图片]',hasImage:true}]}).view.stage,'cart');
 console.log('Selection guide: eight ordered sends, exact product IDs and disclaimer, image stage, consent, dry mode, incomplete assets, interruption, uncertain delivery and dedup verified offline.');
})().catch(e=>{console.error(e);process.exitCode=1;});

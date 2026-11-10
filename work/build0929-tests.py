from pathlib import Path
s=Path('work/test0928-invite.cjs').read_text().replace('0.9.28','0.9.29').replace('0928','0929')
s=s.replace("getSteps:()=>sendSteps,renderSteps,runSteps","getSteps:()=>config.messages,renderSteps,runSteps")
s=s.replace("ctx.URL=URL;","ctx.replyShop=()=>null;ctx.URL=URL;")
s=s.replace("vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.29/invite-policy.js','utf8'),ctx);","vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.29/batch-messages.js','utf8'),ctx);vm.runInContext(fs.readFileSync('outputs/bd-collector-step1-0.9.29/invite-policy.js','utf8'),ctx);")
a=s.index('(async()=>{');s=s[:a]+'''(async()=>{
 await flush();const M=ctx.BDC_MESSAGES;
 const old={inviteSteps:[{type:'text',template:2},{type:'poster',poster:0},{type:'product',id:'1730550882086849477'}],inviteTemplates:['one','two','three']};
 const converted=M.convertOldSteps(old,[{key:'img',dataUrl:'data:image/png;base64,AAA'}]);assert.equal(converted[0].texts[0],'two');assert.equal(converted[1].imageKey,'img');assert.equal(converted[2].productId,'1730550882086849477');assert.equal(old.inviteSteps.length,3);
 const messages=ctx.hooks.getSteps();messages.splice(0,messages.length,
 {type:'text',texts:['V1 {达人名}','V2 {达人名}','V3 {达人名}'],imageKey:'',productId:''},
 {type:'image',texts:[''],imageKey:'legacy:0',productId:''},
 {type:'text',texts:['Follow {name}'],imageKey:'',productId:''},
 {type:'product',texts:[''],imageKey:'',productId:'1730550882086849477'},
 {type:'image',texts:[''],imageKey:'legacy:0',productId:''});ctx.hooks.renderSteps();
 assert(q('.addSendStep').disabled);q('.addSendStep').onclick();assert.equal(messages.length,5);assert.equal(q('.sendStepList').children.length,5);
 const cards=q('.sendStepList').children;cards[0].children[0].children[2].onclick();const menu=box.children.at(-1);assert.equal(menu.children.length,4);assert(menu.children[0].disabled);ctx.testRoot.events.pointerdown[0]({composedPath:()=>[]});assert(menu.removed);
 const choices=[0,.4,.8],used=[];for(let i=0;i<3;i++){const resolved=M.resolve(messages,'Creator'+i,[{dataUrl:'img'}],()=>choices[i]);used.push(resolved[0].text);assert(resolved[0].text.includes('Creator'+i));assert.deepEqual(Array.from(resolved,x=>x.type),['text','poster','text','product','poster']);}assert(new Set(used.map(t=>t.slice(0,2))).size===3);
 const requestOriginal=ctx.mainRequest;ctx.mainRequest=async(type,name,timeout,data={})=>{
  const result=await requestOriginal(type,name,timeout,data);
  if(type==='BD_SEND_IMAGE'&&!data.dry)threads[name].push({sender:'bd',text:'[图片]',images:[{}]});
  if(type==='BD_SEND_PRODUCT'&&!data.dry)threads[name].push({sender:'bd',text:'mock product'});
  return {...result,title:'mock product',via:'mock'};
 };
 q('.inviteNames').value='A\\nB\\nC';q('.inviteCampaign').value='test';resetConfirmed=true;
 const run=async(dry)=>{q('.inviteDry').checked=dry;await q('.invitePreview').onclick();assert(ctx.hooks.getPlan(),q('.inviteStatus').textContent);assert(!q('.inviteConfirm').disabled,q('.inviteDisabledReason').textContent);await q('.inviteConfirm').onclick();};
 for(const n of ['A','B','C'])threads[n]=[{sender:'bd',text:'old'}];
 let start=requests.length;await run(true);let action=requests.slice(start).filter(r=>['BD_INVITE_DRY','BD_SEND_IMAGE','BD_SEND_PRODUCT'].includes(r.type));assert.equal(action.length,15);assert.equal(successWrites.length,0);
 for(let i=0;i<3;i++)assert.deepEqual(action.slice(i*5,i*5+5).map(r=>r.type),['BD_INVITE_DRY','BD_SEND_IMAGE','BD_INVITE_DRY','BD_SEND_PRODUCT','BD_SEND_IMAGE']);
 start=requests.length;await run(false);action=requests.slice(start).filter(r=>['BD_INVITE_SEND','BD_SEND_IMAGE','BD_SEND_PRODUCT'].includes(r.type));assert.equal(action.length,15);assert.equal(successWrites.length,3);assert(q('.inviteStats').textContent.includes('已发送 3'));
 // Current reply-skip rule still runs before any of the new resolved steps.
 threads.A.push({sender:'creator',text:'interested'});start=requests.length;await run(true);assert(!requests.slice(start).some(r=>r.name==='A'&&r.type==='BD_INVITE_DRY'));assert(q('.inviteStats').textContent.includes('已回复跳过 1'));
 assert(!src.includes('sidePanel'));assert(src.includes('function getBatchState()'));assert(src.includes('function setBatchConfig('));assert(src.includes('async function startBatch()'));assert(src.includes('async function stopBatch()'));
 console.log('PASS messages: old conversion unchanged, 5-card limit/menu, 3 independently selectable versions, both placeholders, 3 dry + 3 formal mocked 5-step sequences, no dry history, reply skip, reset bridge retained, internal control functions. No real sending.');
})().catch(e=>{console.error(e);process.exitCode=1;});
'''
Path('work/test0929-messages.cjs').write_text(s)

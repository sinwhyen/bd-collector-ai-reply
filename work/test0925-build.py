from pathlib import Path
p=Path('work/test0924-invite.cjs');t=p.read_text().replace('0.9.24','0.9.25')
t=t.replace("querySelector:()=>({textContent:currentName})","querySelector:()=>({textContent:currentName,querySelectorAll:()=>[]})")
t=t.replace("ctx.fillOrig=async()=>{};","ctx.host={contains:()=>false};ctx.origOf=e=>e.original||e.innerText;ctx.fillOrig=async()=>{};")
t=t.replace("src.indexOf('  async function inviteReplyCheck(')","src.indexOf('  async function inviteNoticeReason(')")
t=t.replace("已达上限跳过 1'));assert(q('.inviteStats').textContent.includes('已回复跳过 1'","已达上限跳过 2'));assert(q('.inviteStats').textContent.includes('已回复跳过 0'")
start=t.index(" console.log('PASS:")
t=t[:start]+''' // Explicit block/English originals take priority over any later creator reply.
 q('.inviteNames').value='Blocked\\nEnglish';
 threads.Blocked=[{sender:'system',text:'你已被屏蔽，无法向达人发送消息。',textShown:'translated notice'}];
 threads.English=[{sender:'system',text:"You've sent multiple messages to the seller. Please wait for a reply.",textShown:'网页译文'}, {sender:'creator',text:'OK'}];
 await run(true);assert(q('.inviteStats').textContent.includes('已被屏蔽跳过 1'));assert(q('.inviteStats').textContent.includes('已达上限跳过 1'));
 // Three old BD messages do NOT limit a three-step run. Then inject a notice after step one.
 steps.splice(0,steps.length,...[1,2,3].map(()=>({type:'text',template:1})));ctx.hooks.renderSteps();
 q('.inviteNames').value='Three';threads.Three=[1,2,3].map(n=>({sender:'bd',text:'old '+n}));
 let before=requests.length;await run();assert.equal(requests.slice(before).filter(r=>r.type==='BD_INVITE_SEND').length,3);assert(q('.inviteStats').textContent.includes('已发送 1'));
 const baseRequest=ctx.mainRequest;let injection=true;
 ctx.mainRequest=async(...args)=>{const result=await baseRequest(...args);if(injection&&args[0]==='BD_INVITE_SEND'&&args[1]==='Half'){
  injection=false;threads.Half.push({sender:'system',text:'你已经连续向商家发送多条消息。',textShown:'translated original prompt'});
 }return result;};
 q('.inviteNames').value='Half\\nNext';threads.Half=[{sender:'bd',text:'old'}];threads.Next=[{sender:'bd',text:'old'}];
 before=requests.length;await run();assert.equal(requests.slice(before).filter(r=>r.type==='BD_INVITE_SEND'&&r.name==='Half').length,1);
 assert.equal(requests.slice(before).filter(r=>r.type==='BD_INVITE_SEND'&&r.name==='Next').length,3);
 assert(q('.inviteStats').textContent.includes('发了一半 1'));assert(q('.inviteStats').textContent.includes('失败 0'));
 const result=Object.values(stored).findLast(v=>v?.results?.some(r=>r.name==='Half'))?.results.find(r=>r.name==='Half');
 assert.equal(result.kind,'发了一半');assert(result.reason.includes('未发送：'));assert.deepEqual(Array.from(result.stepResults,x=>x.sent),[true,false,false]);
 // Original recovery helper, not translated rendered text, is used for DOM notices.
 ctx.document.querySelector=()=>({querySelectorAll:()=>[{children:[],getClientRects:()=>[{}],original:'你已被屏蔽',innerText:'completely different translation'}]});
 currentName='Original';threads.Original=[];assert.equal(await ctx.inviteNoticeReason('Original'),'已被屏蔽，跳过');
 assert.equal(policy.notice('You can send up to 5 messages per week'),'');
 assert.equal(policy.notice('你每周最多可以向未联系达人发送5条消息'),'');
 console.log('PASS 0.9.25: blocked; continuous prompt even after creator reply; 3 old BD messages + 3 new steps all sent; prompt after step1 stops step2/3 and next creator continues; originals/English; 6 counters; dry history; reply checkbox and step menu regression. Send bridge mocked, no real messages.');
})().catch(e=>{console.error(e);process.exitCode=1;});
'''
Path('work/test0925-invite.cjs').write_text(t)

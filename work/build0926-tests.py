from pathlib import Path
t=Path('work/test0925-invite.cjs').read_text().replace('0.9.25','0.9.26')
t=t.replace("ctx.inviteBottomText=()=>'';vm.runInContext(src.slice(src.indexOf('  const INVITE_BLOCK_RULES ='),src.indexOf('  const flatSpace =')),ctx);", "ctx.inviteBottomText=()=>'';const bottoms={};ctx.inviteBottomState=()=>bottoms[currentName]||{text:'',hasEditor:true};vm.runInContext(src.slice(src.indexOf('  function inviteBlockReason('),src.indexOf('  // ---------------- 批量任务上报')),ctx);")
t=t.replace("assert(q('.inviteStats').textContent.includes('已达上限跳过 2'));assert(q('.inviteStats').textContent.includes('已回复跳过 0'));assert(!requests.some(r=>r.name==='D'&&r.type==='BD_INVITE_DRY'));", "assert(q('.inviteStats').textContent.includes('本周上限跳过 0'));assert(q('.inviteStats').textContent.includes('已回复跳过 1'));assert(requests.some(r=>r.name==='D'&&r.type==='BD_INVITE_DRY'));")
t=t.replace("threads.Blocked=[", "bottoms.Blocked={text:'你已被屏蔽，无法向 xxx 发送消息。',hasEditor:false};bottoms.English={text:'You can send up to 5 messages per week to uncontacted creators.',hasEditor:false};threads.Blocked=[")
t=t.replace("已达上限跳过 1","本周上限跳过 1")
t=t.replace("injection=false;threads.Half.push({sender:'system',text:'你已经连续向商家发送多条消息。',textShown:'translated original prompt'});", "injection=false;bottoms.Half={text:'你每周最多可以向未联系达人发送 5 条消息。如果达人没有回复…',hasEditor:false};")
a=t.index(' // Original recovery helper');z=t.index(" console.log('PASS",a)
t=t[:a]+''' // Bottom prompt with a usable editor does not skip; history text cannot block.
 currentName='Usable';bottoms.Usable={text:'你已被屏蔽',hasEditor:true};threads.Usable=[];
 assert.equal(await ctx.inviteNoticeReason('Usable'),'');
 assert.equal(policy.notice('你已经连续向商家发送多条消息',false),'');
 assert.equal(policy.notice('你每周最多可以向未联系达人发送 5 条消息',false),'本周已达 5 条上限，跳过');
 assert.equal(policy.notice('You have been blocked from sending messages',false),'已被屏蔽，跳过');
 assert.equal(policy.analyze([{sender:'system',text:'你已被屏蔽'}],null,false).reason,'');
'''+t[z:]
t=t.replace('PASS 0.9.26: blocked; continuous prompt even after creator reply; 3 old BD messages + 3 new steps all sent; prompt after step1 stops step2/3 and next creator continues; originals/English; 6 counters; dry history; reply checkbox and step menu regression. Send bridge mocked, no real messages.', 'PASS 0.9.26 integrated invite: bottom weekly/blocked skip only without editor; history continuous prompt sends; 3+3 no truncation; weekly after step1 stops step2/3 and next creator continues; reply checkbox, six counters, dry history, menus regression. Send bridge mocked.')
Path('work/test0926-invite.cjs').write_text(t)
for name in ['background','server','update']:
 t=Path(f'work/test0925-{name}.cjs').read_text().replace('0.9.25','0.9.26').replace('0925','0926');Path(f'work/test0926-{name}.cjs').write_text(t)

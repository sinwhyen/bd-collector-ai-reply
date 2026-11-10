from pathlib import Path
import shutil,json
base=Path('outputs');p=base/'bd-collector-step1-0.9.25';shutil.copytree(base/'bd-collector-step1-0.9.24',p)
s=base/'BD监控-0.9.25';shutil.copytree(base/'BD监控-0.9.24',s,ignore=shutil.ignore_patterns('updates'));(s/'updates').mkdir()
m=json.loads((p/'manifest.json').read_text());m['version']='0.9.25';(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'invite-policy.js';t=f.read_text();t=t.replace("const LIMIT=/你已被屏蔽|你已经连续向商家发送多条消息|你每周最多可以向未联系达人发送/;",'''const BLOCKED=/你已被屏蔽|you(?:have)?beenblocked|youareblocked|you'reblocked|(?:creator|user|recipient)hasblockedyou|hasblockedyou/i;
 const LIMIT=/你已经连续向商家发送多条消息|you(?:have|'ve)?(?:already)?sent(?:multiple|several|many|toomany)messages(?:in(?:a)?row|consecutively)?|you(?:have|'ve)?sentmessages(?:in(?:a)?row|consecutively)/i;
 function notice(text){const x=flat(text);return BLOCKED.test(x)?'已被屏蔽，跳过':LIMIT.test(x)?'已达上限，跳过':'';}''')
a=t.index('  let notice=-1;');b=t.index('\n }\n const uncertain',a)
t=t[:a]+'''  const notices=messages.map(m=>notice(m.text));
  const blocked=notices.includes('已被屏蔽，跳过'),limited=notices.includes('已达上限，跳过');
  return {baseline,source,replied,blocked,limited,reason:blocked?'已被屏蔽，跳过':limited?'已达上限，跳过':skipReplied&&replied?'已回复，跳过':''};'''+t[b:]
a=t.index(' function stats(');t=t[:a]+''' function stats(results,real){return {sentCount:real?results.filter(r=>r.kind==='成功').length:0,
 repliedSkipped:results.filter(r=>r.kind==='跳过'&&r.reason==='已回复，跳过').length,
 blockedSkipped:results.filter(r=>r.kind==='跳过'&&r.reason==='已被屏蔽，跳过').length,
 limitSkipped:results.filter(r=>r.kind==='跳过'&&r.reason==='已达上限，跳过').length,
 partialCount:results.filter(r=>['发了一半','部分成功'].includes(r.kind)).length,
 failedCount:results.filter(r=>r.kind==='失败').length};}
 g.BDC_INVITE_POLICY={analyze,uncertain,stats,LIMIT,notice};
})(globalThis);
''';f.write_text(t)
f=p/'content.js';t=f.read_text();a=t.index('  const INVITE_BLOCK_RULES =');b=t.index('  const flatSpace',a);t=t[:a]+'''  const INVITE_BLOCK_RULES = [
    {re:/你已被屏蔽|been blocked|blocked you|you are blocked|you're blocked/i,reason:'已被屏蔽，跳过'},
    {re:/你已经连续向商家发送多条消息|sent (?:multiple|several|many|too many) messages|sent messages (?:in a row|consecutively)/i,reason:'已达上限，跳过'},
  ];
'''+t[b:]
t=t.replace(".map(el => el.textContent || '').join(' ')",".map(el => origOf(el) || '').join(' ')")
a=t.index('  async function inviteReplyCheck(');b=t.index('  async function inviteRememberSuccess',a)
t=t[:a]+'''  async function inviteNoticeReason(name) {
    let container=document.querySelector(AUTO_SELECTORS.wheelContent);
    if(container)await fillOrig(container);
    if(readCard().name!==name)throw new Error('提示检查时会话已切换');
    container=document.querySelector(AUTO_SELECTORS.wheelContent);
    const policy=globalThis.BDC_INVITE_POLICY;
    const texts=container?[...container.querySelectorAll('*')].filter(el=>!host.contains(el)&&!el.children.length&&el.getClientRects().length).map(el=>origOf(el)):[];
    // Use original message extraction too: translated DOM may split a single notice into leaves.
    if(container)texts.push(...extract(container,{ignoreSwap:true}).map(m=>m.text));
    texts.push(inviteBottomText());
    const reasons=texts.map(text=>policy.notice(text));
    return reasons.includes('已被屏蔽，跳过')?'已被屏蔽，跳过':reasons.includes('已达上限，跳过')?'已达上限，跳过':'';
  }
  async function inviteReplyCheck(name,skipReplied) {
    const notice=await inviteNoticeReason(name);if(notice)return notice;
    const container=document.querySelector(AUTO_SELECTORS.wheelContent);
    if(!container)throw new Error('未找到当前会话消息区');
    const raw=extract(container,{ignoreSwap:true});
    const messages=globalThis.BDC_MSG?globalThis.BDC_MSG.normalize(raw):raw;
    const res=await chrome.runtime.sendMessage({type:'BD_INVITE_HISTORY',shop:leaseShop||taskShop(),name:nameKey(name)});
    if(!res?.ok)throw new Error(res?.reason||'读取上次发送记录失败');
    const result=globalThis.BDC_INVITE_POLICY.analyze(messages,res.record,skipReplied);
    console.log('[BD邀请]',name,'| 回复检查:',result);return result.reason;
  }
'''+t[b:]
t=t.replace('已回复跳过 ${counts.repliedSkipped}、已达上限跳过 ${counts.limitSkipped}、失败 ${counts.failedCount}','已回复跳过 ${counts.repliedSkipped}、已被屏蔽跳过 ${counts.blockedSkipped}、已达上限跳过 ${counts.limitSkipped}、发了一半 ${counts.partialCount}、失败 ${counts.failedCount}')
t=t.replace('发送步骤（最多5步）','发送步骤').replace("q('.stepWarning').textContent=sendSteps.length>4?'只剩 1 次跟进机会':'';","q('.stepWarning').textContent='';").replace("if(sendSteps.length>=5){q('.inviteStatus').textContent='最多5步，不能再添加';return;}",'').replace("if (!sendSteps.length || sendSteps.length > 5) return '发送步骤必须为 1–5 步';","if (!sendSteps.length) return '请添加发送步骤';")
t=t.replace("return names.filter(n => !globalThis.BDC_INVITE_POLICY.uncertain(camp[nameKey(n)])).length;","return names.length;").replace("done:globalThis.BDC_INVITE_POLICY.uncertain(camp[nameKey(name)])","done:false")
t=t.replace("            if(real){const prior=((await inviteSentAll())[campaign]||{})[nameKey(item.name)];if(globalThis.BDC_INVITE_POLICY.uncertain(prior)){acted=false;results.push({...item,kind:'跳过',reason:'上次发送未确认，避免重复'});continue;}}\n",'')
# Normalize partial outcomes and keep per-step diagnostics even for failures during a send.
t=t.replace("'部分成功'","'发了一半'")
t=t.replace("return { kind, reason,deliveredSteps:delivered };","return { kind, reason,deliveredSteps:delivered,stepResults:item.steps.map((step,i)=>({label:step.label,sent:!!steps[i]?.ok,reason:steps[i]?.reason||(!steps[i]?'未发送':'')})) };")
needle="      try {\n        for (let i = 0; i < item.steps.length; i++) {"
repl="""      const stopForNotice = async () => {
        const reason=await inviteNoticeReason(item.name);if(!reason)return null;
        const sent=steps.filter(x=>x.ok).map(x=>x.label),unsent=item.steps.slice(steps.length).map(x=>x.label);
        if(!sent.length){await unrecord();return finish('跳过',reason);}
        return finish(real?'发了一半':'跳过',`${reason}；${real?'已发送':'已试运行'}：${sent.join('、')||'无'}；未发送：${unsent.join('、')||'无'}`);
      };
      try {
        for (let i = 0; i < item.steps.length; i++) {"""
assert needle in t;t=t.replace(needle,repl)
t=t.replace("          if (i > 0 && !(await stepGap())) { stopped = true; break; }","          if (i > 0 && !(await stepGap())) { stopped = true; break; }\n          const noticeOutcome=await stopForNotice();if(noticeOutcome)return noticeOutcome;")
# If a send was blocked mid-operation, reclassify from current prompt instead of generic failure.
t=t.replace("      const finish = async (kind, reason) => {","""      const finish = async (kind, reason) => {
        if(kind==='失败'||kind==='发了一半'){
          const notice=await inviteNoticeReason(item.name);
          if(notice){const sent=steps.filter(x=>x.ok).map(x=>x.label),unsent=item.steps.filter((_,i)=>!steps[i]?.ok).map(x=>x.label);
            kind=real&&sentAny?'发了一半':'跳过';reason=sentAny?`${notice}；已发送：${sent.join('、')||'无'}；未发送：${unsent.join('、')||'无'}`:notice;}
        }""")
f.write_text(t)
for file in ['bd-monitor-server.js','dashboard.html']:
 f=s/file;t=f.read_text();t=t.replace('limitSkipped:num(r.limitSkipped),','blockedSkipped:num(r.blockedSkipped),limitSkipped:num(r.limitSkipped),partialCount:num(r.partialCount),');t=t.replace('· 已达上限跳过 ${t.limitSkipped||0} · 失败','· 已被屏蔽跳过 ${t.blockedSkipped||0} · 已达上限跳过 ${t.limitSkipped||0} · 发了一半 ${t.partialCount||0} · 失败');f.write_text(t)

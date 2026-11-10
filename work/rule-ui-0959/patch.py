from pathlib import Path
p=Path('outputs/bd-collector-step1-0.9.59')
f=p/'content.js';t=f.read_text().replace('0.9.58-qualification-20261105','0.9.59-rule-regions-20261105').replace("version:'0.9.58',contentBuild", "version:'0.9.59',contentBuild").replace("'v0.9.58 · '","'v0.9.59 · '")
t=t.replace("let rpView = '';", "let ruleWarning='',ruleBlocked=false;\n  let rpView = '';",1)
# A temporary disappearance of the message viewport is not a conversation switch.
t=t.replace("if(!c){rp=null;renderReply(", "if(!c){ruleWarning='消息区域暂未就绪，保留当前对话已有规则推荐';ruleBlocked=true;renderReply(",1)
# Store chooser intentionally clears old-shop recommendations.
t=t.replace("if(msg.action==='rethink')", "if(msg.action==='refreshRules'){await scan();updateReply(sameAsHeader(card),true);rpView=null;renderReply();}\n      if(msg.action==='rethink')",1)
# Add explicit rule state to RPC, keep combined cards only for compatibility.
t=t.replace("identity:aiShopInfo(),cards:", "identity:aiShopInfo(),ruleScope:currentRuleScope(),ruleCards:ruleConsoleState().cards,ruleState:ruleConsoleState(),cards:",1)
# AI region owns all AI DOM; rule container never touched here.
t=t.replace("if(!ui?.replyBox)return;if(stage1Fence", "if(!ui?.replyBox)return;const aiRoot=ensureReplyRegions().ai;if(stage1Fence",1)
t=t.replace("ui.replyBox.prepend(header);renderQualification();", "aiRoot.append(header);renderQualification();",1)
t=t.replace("ui.replyBox.append(warning,analysis,input,meta,cards);", "aiRoot.append(warning,analysis,input,meta,cards);",1)
# Refactor update cache; rule engine itself stays byte-identical.
t=t.replace("  function updateReply(ok) {", "  function updateReply(ok,force=false) {",1)
t=t.replace("if (!ok) return renderReply('资料卡刷新后再推荐（避免推荐给错人）');", "if (!ok){ruleWarning='资料卡刷新后再推荐；保留当前对话已有规则';ruleBlocked=true;return renderReply(ruleWarning);}")
t=t.replace("if (creatorTailNoOrig(buffer)) { rp = null; return renderReply('开着网页翻译，没读到这条消息的原文，暂时不能推荐'); }", "if (creatorTailNoOrig(buffer)) {ruleWarning='原文尚未就绪，保留当前对话已有规则，请等待原文恢复';ruleBlocked=true;return renderReply(ruleWarning);}")
t=t.replace("    const sig = msgSig(lastReal(buffer));\n    if (!rp || rp.sig !== sig) {\n      aiEpoch++; aiView={key:'',cards:[],loading:false,error:''};\n      const data = globalThis.BDC_REPLY.suggest(buffer, 3, shop);", """    const scopeKey=currentRuleScope(),context=BDC_RULE_CONTEXT.inputSignature(list,shop,scopeKey),sig=context.signature;
    ruleWarning='';ruleBlocked=false;
    if (!rp || rp.sig !== sig || rp.scopeKey!==scopeKey || force) {
      const changed=!rp||rp.sig!==sig||rp.scopeKey!==scopeKey;
      let data;try{data=globalThis.BDC_REPLY.suggest(list,3,shop);}catch{ruleWarning='规则重新匹配失败，保留当前对话已有卡片';ruleBlocked=true;renderReply(ruleWarning);return;}
      if(changed){aiEpoch++; aiView={key:'',cards:[],loading:false,error:''};}
      console.log('[BD规则]',{店铺:shop,输入指纹:sig,消息数:context.sourceMessages,回看BD条数:context.bdMessages,回看达人条数:context.creatorMessages,规则:data.rule,编号:data.items.map(e=>e.id),强制刷新:force});""")
t=t.replace("rp = { convKey: curCardKey, sig, data, at, shop };", "rp = { convKey: curCardKey, sig, data, at, shop,scopeKey,context };",1)
t=t.replace("if (rp && (rp.convKey !== curCardKey || rp.shop !== shop))", "if (rp && (rp.convKey !== curCardKey || rp.shop !== shop || rp.scopeKey!==currentRuleScope()))",1)
# Render rules without clearing them for transient non-AI status messages.
start=t.index('  function renderReply(msg) {');end=t.index('  async function copyText(',start)
body=t[start:end]
body=body.replace("ensureReplyModule();ensureReplyShopChooser();diagnoseReply(msg);", "ensureReplyModule();ensureReplyRegions();ensureReplyShopChooser();diagnoseReply(msg);")
body=body.replace("    const key = (msg ? 'm:' + msg : 'r:' + (rp ? rp.at : '')) + '|' + replyLanguageKey(shop) + '|' + language;", "    const model=BDC_RULE_CONTEXT.display(rp,{scopeKey:currentRuleScope(),warning:msg||ruleWarning,canFill:!ruleBlocked&&!runState.batchRunning&&!runState.inviteRunning&&!runState.singleRunning});\n    const key=JSON.stringify([model.scopeKey,model.signature,model.reason,model.note,model.items.map(e=>e.id),model.canFill,language]);")
body=body.replace("!msg && rp ?", "model.items.length && rp ?")
body=body.replace("    if (msg || !rp) {\n      ui.rpReason.textContent = msg || '';\n      ui.rpMore.hidden = true;\n      return;\n    }\n    const { data } = rp;\n    ui.rpReason.textContent = data.items.length ? data.reason : '没有匹配到常见问题，请人工回复';", "    const notice=ui.replyBox.querySelector('.ruleNotice');notice.textContent=model.note;notice.hidden=!model.note;\n    const data={items:model.items};ui.rpReason.textContent=model.reason;\n    if(!data.items.length){ui.rpMore.hidden=true;return;}")
body=body.replace("btn('填入', () => useReply(e, 'fill', language));", "const ruleEntry={...e,_ruleSig:model.signature,_ruleScope:model.scopeKey};\n      const primary=btn('填入', () => useReply(ruleEntry, 'fill', language));primary.disabled=!model.canFill;")
body=body.replace("() => useReply(e, 'fill', otherLanguage)", "() => useReply(ruleEntry, 'fill', otherLanguage)").replace("const compare = btn(","alternate.disabled=!model.canFill;\n      const compare = btn(")
body=body.replace("() => useReply(e, 'copy', language)","() => useReply(ruleEntry, 'copy', language)")
t=t[:start]+body+t[end:]
# Scope fence for old DOM callbacks and sidepanel fills.
t=t.replace("    if (!cur) return;\n    if(entry.ai", "    if (!cur) return;\n    if(!entry.ai&&(cur.scopeKey!==currentRuleScope()||entry._ruleSig&&entry._ruleSig!==cur.sig||entry._ruleScope&&entry._ruleScope!==cur.scopeKey||!cur.data.items.some(e=>e.id===entry.id)))return toast('规则推荐或店铺已变化，请刷新后再填入');\n    if(!entry.ai&&mode==='fill'&&ruleBlocked)return toast('当前会话原文尚未就绪，请等待后再填入');\n    if(entry.ai",1)
# Shared wrappers. AI on top and rule library below; controls/qualification remain independent.
helpers='''  function currentRuleScope(){return BDC_RULE_CONTEXT.scope(curCardKey,replyShop(),replyShopChoiceKey());}
  function ruleConsoleState(){const model=BDC_RULE_CONTEXT.display(rp,{scopeKey:currentRuleScope(),warning:ruleWarning,canFill:!ruleBlocked&&!runState.inviteRunning&&!runState.batchRunning&&!runState.singleRunning});return{...model,items:undefined,cards:model.items.map((e,index)=>({index,id:e.id,scene:e.scene,note:e.note,ai:false,local:e.text||e.th,en:e.en,zh:e.zh})),diagnostics:rp?.context||null};}
  function ensureReplyRegions(){
    let ai=ui.replyBox.querySelector('.aiRegion'),rules=ui.replyBox.querySelector('.ruleRegion');
    if(!rules){rules=document.createElement('section');rules.className='ruleRegion';const title=document.createElement('b');title.textContent='规则推荐';rules.append(title);const notice=document.createElement('small');notice.className='ruleNotice';rules.append(notice);for(const sel of ['.rpHead','.rpReason','.rpList','.rpMore']){const e=ui.replyBox.querySelector(sel);if(e)rules.append(e);}ui.replyBox.append(rules);}
    if(!ai){ai=document.createElement('section');ai.className='aiRegion';const title=document.createElement('b');title.textContent='AI 推荐';ai.append(title);ui.replyBox.insertBefore(ai,rules);}
    return{ai,rules};
  }
'''
t=t.replace('  function diagnoseReply(msg){',helpers+'  function diagnoseReply(msg){',1)
t=t.replace("推荐条数:msg?0:rp?.data?.items?.length||0", "推荐条数:ruleConsoleState().cards.length")
t=t.replace(".rpReason{font-size:11px;", ".aiRegion,.ruleRegion{display:flex;flex-direction:column;gap:6px;min-width:0}.ruleRegion{border-top:1px solid #d9e0ea;margin-top:8px;padding-top:8px}.ruleNotice{color:#9a6700;font-size:11px}\n  .rpReason{font-size:11px;",1)
f.write_text(t)
f=p/'ai-background.js';f.write_text(f.read_text().replace('0.9.58-qualification-20261105','0.9.59-rule-regions-20261105'))

from pathlib import Path
p=Path('outputs/bd-collector-step1-0.9.54/content.js');t=p.read_text()
t=t.replace("let aiView={key:'',cards:[],loading:false,reason:'',handoff:false,error:''},aiEpoch=0,aiTracks=[];", "let aiView={key:'',cards:[],loading:false,reason:'',handoff:false,error:''},aiEpoch=0,aiTracks=[];\n  let stage1Preview=null,stage1Fence='',stage1ConversationToken='',stage1UntrustedKeys=new Set();")
t=t.replace("const rec = records.find((r) => nameKey(r.creatorName) === nameKey(creator) && r.bdName === config.bdName);", "const matches=records.filter(r=>nameKey(r.creatorName)===nameKey(creator)&&r.bdName===config.bdName);const rec=matches.find(r=>recordInShop(r,taskShop()))||matches[0];\n    stage1UntrustedKeys=new Set(rec&&!recordInShop(rec,taskShop())?(rec.messages||[]).map(key):[]);")
t=t.replace("const incoming = extract(c);", "const incoming = extract(c);\n      for(const message of incoming)stage1UntrustedKeys.delete(key(message));")
t=t.replace("if(msg.action==='rethink')await generateAI(true);", "if(msg.action==='rethink')await generateAI(true);\n      if(msg.action==='preview')await prepareStage1Preview();")
t=t.replace("if(msg.ai&&aiView.handoff)throw Error('请转人工核实');", "if(msg.ai&&(aiView.handoff||card.blocked||config.killSwitch))throw Error('候选被安全检查阻断或AI已停止，请人工核实');")
t=t.replace("return {ok:true,preview:aiView.preview||null,", "return {ok:true,analysis:aiView.analysis||null,best:aiView.best||null,inputPreview:stage1Preview?.inputPreview||null,safety:aiView.safety||null,preview:aiView.preview||null,")
t=t.replace("caseIds:e.caseIds||[]}))]", "caseIds:e.caseIds||[],blocked:e.blocked===true,risk:e.risk,issues:e.issues||[],best:aiView.best===index+1}))]")
t=t.replace("return {shopCode:replyShop(),shopId:", "return {manualShopSelection:!!config.replyShopChoices?.[replyShopChoiceKey()],shopCode:replyShop(),shopId:")
a=t.index("  const aiEvent=(card,kind)=>");b=t.index('  async function chooseAIOpener',a)
new=r'''  const aiEvent=(card,kind,values={})=>chrome.runtime.sendMessage({type:'BD_AI_EVENT',value:{requestId:card.requestId,cardId:card.cardId,kind,...values}}).catch(()=>{});
  function aiFailureText(result){return [result?.reason||result?.code||'AI未返回候选',result?.diagnostics?.requestId?'请求ID：'+result.diagnostics.requestId:'',result?.diagnostics?.apiAttempted===true?'已发起网关请求':result?.diagnostics?.apiAttempted===false?'未调用模型':''].filter(Boolean).join(' · ');}
  function stage1Key(){return curCardKey+'|'+rp?.sig+'|'+replyShop();}
  function syncStage1Fence(){const key=stage1Key();if(stage1Fence!==key){stage1Fence=key;stage1ConversationToken=crypto.randomUUID();stage1Preview=null;}return key;}
  async function prepareStage1Preview(){
    if(!rp||config.aiEnabled===false||config.killSwitch)throw Error('请先打开当前达人聊天，并确认AI推荐启用、killSwitch关闭。');
    const key=syncStage1Fence(),aliases=aiAliases(),source=buffer.filter(m=>!stage1UntrustedKeys.has(keyOfStage1(m))),clean=globalThis.BDC_MSG?BDC_MSG.normalize(source):source;
    const context=BDC_STAGE1_CONTEXT.prepare(clean,{aliases,excludedUnverified:buffer.length-source.length});
    const result=await chrome.runtime.sendMessage({type:'BD_AI_PREVIEW',value:{...aiShopInfo(),conversationToken:stage1ConversationToken,context}});
    if(key!==stage1Key())throw Error('会话或店铺已切换，预览已丢弃。');
    if(!result?.ok)throw Error(aiFailureText(result));stage1Preview=result;renderAICards();return result;
  }
  const keyOfStage1=m=>key(m);
  async function askAI(){return{ok:false,code:'STAGE1_MANUAL_ONLY',reason:'第1阶段仅在当前聊天手动点AI推荐，不生成批量AI话术。'};}
  function renderAICards(blocked=''){
    if(!ui?.replyBox)return;let header=ui.replyBox.querySelector('.aiReplyHeader');
    if(!header){header=document.createElement('div');header.className='aiReplyHeader';header.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap';const status=document.createElement('span');status.className='aiReplyStatus';status.style.cssText='font-size:12px;color:#666;flex:1';const preview=document.createElement('button');preview.textContent='本次发送内容预览';preview.className='aiPreview';preview.onclick=()=>void prepareStage1Preview().catch(e=>{aiView.error=e.message;renderAICards();});const button=document.createElement('button');button.textContent='AI 推荐';button.className='aiRethink';button.onclick=()=>void generateAI(true);header.append(status,preview,button);ui.replyBox.prepend(header);
      const warning=document.createElement('div');warning.className='aiHandoff';warning.style.cssText='background:#fff3cd;padding:6px';const analysis=document.createElement('details');analysis.className='aiAnalysis';const summary=document.createElement('summary');summary.textContent='AI 分析摘要';const body=document.createElement('pre');body.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';analysis.append(summary,body);const input=document.createElement('details');input.className='aiInputPreview';const title=document.createElement('summary');title.textContent='本次发送内容预览（脱敏后实际请求）';const content=document.createElement('pre');content.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:280px;overflow:auto';input.append(title,content);const meta=document.createElement('small');meta.className='aiPreviewSummary';const cards=document.createElement('div');cards.className='aiCards';ui.replyBox.append(warning,analysis,input,meta,cards);
    }
    const disabled=!!blocked||config.aiEnabled===false||config.killSwitch===true||runState.inviteRunning||runState.batchRunning||runState.singleRunning;
    header.querySelector('.aiRethink').disabled=disabled||aiView.loading;header.querySelector('.aiPreview').disabled=disabled||aiView.loading;
    header.querySelector('.aiReplyStatus').textContent=aiView.loading?'AI推荐中（不发送）…':aiView.error||'第1阶段：仅手动推荐，填入后请自行检查发送';
    const warning=ui.replyBox.querySelector('.aiHandoff');warning.hidden=!aiView.handoff;warning.textContent=aiView.handoff?'建议转人工：'+aiView.reason:'';
    const an=ui.replyBox.querySelector('.aiAnalysis');an.hidden=!aiView.analysis;an.querySelector('summary').textContent=aiView.analysis?'AI 分析：'+(aiView.analysis.stage||'待判断')+' · '+(aiView.analysis.intent||''):'AI 分析摘要';an.querySelector('pre').textContent=aiView.analysis?JSON.stringify(aiView.analysis,null,2):'';
    const inp=ui.replyBox.querySelector('.aiInputPreview');inp.hidden=!stage1Preview;inp.querySelector('pre').textContent=stage1Preview?JSON.stringify(stage1Preview.inputPreview,null,2):'';
    const meta=aiView.preview||stage1Preview?.materialSummary||{};ui.replyBox.querySelector('.aiPreviewSummary').textContent=[meta.manualStatus==='approved'?'已审核手册 '+meta.manualVersion:'手册未审核（不存在时仅用本店资料与当前上下文）',meta.caseCount!==undefined?'案例 '+meta.caseCount+' 段（候选结果待核实）':'',aiView.diagnostics?.estimatedInputTokens?'输入保守估计 '+aiView.diagnostics.estimatedInputTokens+'/6000 token':'',meta.requestId?'请求 '+meta.requestId:'',meta.inputTokens!=null?'输入/输出 '+meta.inputTokens+'/'+meta.outputTokens+' token':'',meta.elapsedMs!=null?'耗时 '+meta.elapsedMs+'ms':''].filter(Boolean).join(' · ');
    const list=ui.replyBox.querySelector('.aiCards');list.replaceChildren();if(disabled)return;const language=replyLanguage(replyShop());
    for(const [i,card]of aiView.cards.entries()){const box=document.createElement('div');box.className='rpItem';const badge=document.createElement('b');badge.textContent='AI'+(aiView.best===i+1?' · 推荐':'')+' · '+(card.risk||'待判风险')+(meta.manualStatus!=='approved'?' · 手册未审核':'');const text=document.createElement('div');text.className='rpTh open';text.textContent=language==='en'?card.en:card.local;const zh=document.createElement('div');zh.className='rpZh';zh.textContent=card.zh;const why=document.createElement('small');why.textContent=card.why||card.rationale||'';const issues=document.createElement('div');issues.style.color='#b42318';issues.textContent=[...(card.issues||[]),...(aiView.safety?.issues||[])].map(x=>x.rule+'：'+(x.masked||'')).join('；');const fill=document.createElement('button');fill.textContent='填入';fill.disabled=card.blocked||aiView.handoff||config.killSwitch;fill.onclick=()=>void useReply({...card,id:card.cardId,text:card.local,th:card.local,ai:true},'fill',language);box.append(badge,text,zh,why,issues,fill);list.append(box);}
  }
  async function generateAI(manual=false){
    if(!manual){if(aiView.key&&aiView.key!==stage1Key()){aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};syncStage1Fence();renderAICards();}return;}
    if(!rp||aiView.loading||config.aiEnabled===false||config.killSwitch||runState.inviteRunning||runState.batchRunning||runState.singleRunning)return;
    const current=syncStage1Fence(),epoch=++aiEpoch;aiView={key:current,cards:[],loading:true,error:'',handoff:false};renderAICards();
    try{const prepared=await prepareStage1Preview();if(epoch!==aiEpoch||current!==stage1Key()||config.killSwitch)return;
      const result=await chrome.runtime.sendMessage({type:'BD_AI_GENERATE',value:{previewId:prepared.previewId,conversationToken:stage1ConversationToken}});
      if(epoch!==aiEpoch||current!==stage1Key()||config.aiEnabled===false||config.killSwitch)return;
      if(!result?.ok)throw Error(aiFailureText(result));aiView={key:current,cards:result.replies.map(c=>({...c,step:result.analysis.stage})),analysis:result.analysis,best:result.best,safety:result.safety,diagnostics:result.diagnostics,preview:result.preview,loading:false,handoff:result.handoff,reason:result.reason,error:''};for(const c of aiView.cards)void aiEvent(c,'shown');
    }catch(e){if(epoch===aiEpoch&&current===stage1Key())aiView={key:current,cards:[],loading:false,error:e.message};}finally{if(epoch===aiEpoch)renderAICards();}
  }
  function trackAIPick(entry,text,cur){
    const list=cleanBuffer();for(const old of aiTracks.filter(x=>x.convKey===cur.convKey))void aiEvent(old.entry,'not_sent');aiTracks=aiTracks.filter(x=>x.convKey!==cur.convKey);void aiEvent(entry,'filled',{filledLength:[...text].length});
    aiTracks.push({entry,text,convKey:cur.convKey,at:Date.now(),base:list.length?key(list.at(-1)):'',length:list.length});setTimeout(()=>{if(contextAlive())trackAISent(cleanBuffer());},BDC_AI_ADOPTION.windowMs+20);
  }
  function trackAISent(list){const now=Date.now();for(const t of aiTracks.slice()){let kind=null,values={};if(t.convKey===curCardKey&&now-t.at<=BDC_AI_ADOPTION.windowMs){let index=t.length-1;if(index>=0&&key(list[index]||{})!==t.base)index=list.findLastIndex(m=>key(m)===t.base);if(index>=0||!t.base){const sent=list.slice(index+1).find(m=>m.sender==='bd'&&m.text?.trim()&&!/^\[(图片|视频)\]$/.test(m.text));if(sent){const distance=BDC_AI_ADOPTION.distance(t.text,sent.text);kind=distance===0?'sent_same':'sent_edited';values={editDistance:distance,filledLength:[...t.text].length,finalLength:[...sent.text].length,within30s:true};}}}if(!kind&&now-t.at>BDC_AI_ADOPTION.windowMs)kind='not_sent';if(kind){void aiEvent(t.entry,kind,values);aiTracks=aiTracks.filter(x=>x!==t);}}}
'''
t=t[:a]+new+t[b:]
t=t.replace("if (!cur) return;\n    const c = readCard();", "if (!cur) return;\n    if(entry.ai&&(entry.blocked||aiView.handoff||config.killSwitch))return toast('候选被安全检查阻断或AI已停止，不能填入');\n    const c = readCard();")
t=t.replace("config = Object.assign({ bdName: '', region: '', sites: {}, collapsed: false },", "config = Object.assign({ bdName: '', region: '', sites: {}, collapsed: false,aiStage:1,autoSendEnabled:false,autoSendScenes:[],killSwitch:false },")
t=t.replace("['aiEnabled','monitorUrl','monitorToken'].some", "['aiEnabled','monitorUrl','monitorToken','killSwitch'].some")
p.write_text(t)

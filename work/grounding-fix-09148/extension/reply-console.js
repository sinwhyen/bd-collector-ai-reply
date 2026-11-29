document.addEventListener('DOMContentLoaded',()=>{
 const el=id=>document.getElementById(id),section=el('replySection');let uiEpoch=0;let inflight=null,ruleRenderKey='',boundTabId=null;
 let panelPort = null, panelTab = null;
 function releasePanel() {
   const port = panelPort;
   panelPort = null;
   panelTab = null;
   if (port) port.disconnect();
 }
 function bindPanel(tabId) {
   if (panelTab === tabId) return;
   releasePanel();
   const port = chrome.tabs.connect(tabId, {name:'bd-reply-panel', frameId:0});
   panelPort = port;
   panelTab = tabId;
   port.onDisconnect.addListener(() => {
     void chrome.runtime.lastError;
     if (panelPort === port) { panelPort = null; panelTab = null; }
   });
 }
 window.addEventListener('pagehide', releasePanel);
 document.addEventListener('visibilitychange', () => {
   if (document.hidden) releasePanel();
   else if (!section.hidden) void refresh();
 });
 const openLabel=document.createElement('label'),openBox=document.createElement('input');openBox.type='checkbox';openBox.onchange=()=>void refresh('autoRecommend',{value:openBox.checked});openLabel.append(openBox,' 打开对话自动AI推荐（会产生调用费用，只展示不发送）');el('replyAI').after(openLabel);
 const analysis=document.createElement('details'),analysisTitle=document.createElement('summary'),analysisText=document.createElement('pre');analysisText.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';analysis.append(analysisTitle,analysisText);
 const preview=document.createElement('details'),previewTitle=document.createElement('summary'),previewText=document.createElement('pre');previewTitle.textContent='本次发送内容预览（脱敏后实际请求）';previewText.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:300px;overflow:auto';preview.append(previewTitle,previewText);const previewButton=document.createElement('button');previewButton.textContent='准备发送内容预览（不调用模型）';el('replyStatus').after(analysis,previewButton,preview);el('replyAI').textContent='AI 推荐';const qualification=document.createElement('span');el('replyAI').after(qualification);
 // 0.9.127 自动回复：开始 / 停止、状态、待人工列表（BD 处理完点「已处理」）、最近日志
 const auto=document.createElement('details');auto.open=true;const autoTitle=document.createElement('summary');autoTitle.textContent='自动回复「未回复」达人';const autoDry=document.createElement('label');const dryBox=document.createElement('input');dryBox.type='checkbox';dryBox.checked=true;autoDry.append(dryBox,' 试运行（只填入，不发送）');const autoStart=document.createElement('button');autoStart.textContent='开始自动回复';const autoStop=document.createElement('button');autoStop.textContent='停止';const hold=document.createElement('button');hold.textContent='当前达人转人工';const autoStatus=document.createElement('div');autoStatus.style.fontSize='12px';const autoManual=document.createElement('div');autoManual.style.fontSize='12px';const autoLog=document.createElement('pre');autoLog.style.cssText='white-space:pre-wrap;font-size:11px;max-height:160px;overflow:auto';auto.append(autoTitle,autoDry,autoStart,autoStop,hold,autoStatus,autoManual,autoLog);section.prepend(auto);let autoKey='';
 function renderAuto(a){if(!a)return;hold.disabled=!a.currentName;hold.onclick=()=>void refresh('manualHold',{name:a.currentName,scope:a.scope});autoStart.disabled=a.running;autoStop.disabled=!a.running;dryBox.disabled=a.running;const st=a.stats||{},set=a.settings||{};autoStatus.textContent=(a.running?(a.dry?'试运行中':'正式自动回复中'):'未运行')+' · 已发送 '+(st.sent||0)+' · 已试填 '+(st.filled||0)+' · 失败 '+(st.fail||0)+' · 同一达人间隔 '+set.gapSec+' 秒 · 每人每天最多 '+set.dailyMax+' 次';const key=a.scope+JSON.stringify(a.manual);if(key!==autoKey){autoKey=key;autoManual.replaceChildren();if(a.manual.length){const t=document.createElement('b');t.textContent='待人工（'+a.manual.length+'）';autoManual.append(t);for(const m of a.manual){const row=document.createElement('div');row.textContent=m.name+' · '+m.reason+' ';if(m.detail&&m.detail!==m.reason){const details=document.createElement('details'),label=document.createElement('summary');label.textContent='查看候选明细';details.append(label,document.createTextNode(m.detail));row.append(details);}const b=document.createElement('button');b.textContent='已处理';b.onclick=()=>void refresh('manualDone',{key:m.key,scope:a.scope});row.append(b);autoManual.append(row);}}}autoLog.textContent=(a.log||[]).join('\n');}
 autoStart.onclick=()=>void refresh('autoStart',{dry:dryBox.checked});autoStop.onclick=()=>void refresh('autoStop');
 const autoExport=document.createElement('button');autoExport.textContent='导出自动回复 Excel';autoStop.after(autoExport);
 autoExport.onclick=()=>{void chrome.tabs.create({url:chrome.runtime.getURL('auto-reply-export.html')}).catch(()=>{autoStatus.textContent='导出页未打开，请重新打开侧边栏再试。';});};
 const archiveError=document.createElement('div');archiveError.style.color='#b42318';archiveError.setAttribute('role','alert');auto.append(archiveError);
 const archiveInfo=document.createElement('small');archiveInfo.textContent='正文仅存本机；试运行标记为未发送。执行页断开后仍可导出已有记录。';auto.append(archiveInfo);
 const originalRenderAuto=renderAuto;renderAuto=a=>{originalRenderAuto(a);archiveError.textContent=a?.archiveError||'';};
 const modelLabel=document.createElement('label');modelLabel.textContent='回复模型：';const modelSelect=document.createElement('select');modelSelect.id='replyModel';modelSelect.setAttribute('aria-label','回复模型');for(const m of Object.values(BDC_AI_MODELS.MODELS)){const o=document.createElement('option');o.value=m.id;o.textContent=m.label;modelSelect.append(o);}modelLabel.append(modelSelect);el('replyAI').before(modelLabel);let modelBusy=false;
 modelSelect.onchange=()=>{if(modelBusy)return;uiEpoch++;modelBusy=true;modelSelect.disabled=true;el('replyCards').replaceChildren();preview.hidden=true;analysis.hidden=true;void refresh('model',{value:modelSelect.value}).finally(()=>{modelBusy=false;modelSelect.disabled=false;});};
 // Presentation only: move existing controls without replacing their listeners.
 const heading=(title,icon,color)=>{const h=document.createElement('h3');h.className='workTitle';const badge=document.createElement('span');badge.className='workIcon';badge.textContent=icon;badge.style.setProperty('--icon',color);h.append(badge,title);return h;};
 const store=document.createElement('div');store.className='workCard';const storeGrid=document.createElement('div');storeGrid.className='storeGrid';storeGrid.append(el('replyShop'),el('replyLanguage').closest('label'));store.append(heading('店铺与语言','▣','#458ef5'),storeGrid);
 const strategy=document.createElement('section');strategy.className='workCard';strategy.append(heading('回复策略','◎','#ff9d32'));const decisionHost=document.createElement('div');strategy.append(decisionHost);const decisionPlaceholder=document.createElement('p');decisionPlaceholder.className='autoStatus';decisionPlaceholder.textContent='请先打开达人对话，等待读取回复策略与资质';decisionHost.append(decisionPlaceholder);qualification.className='qualificationHost';strategy.append(qualification);
 const progressHost=document.createElement('section');progressHost.className='workCard';progressHost.append(heading('买样返款进度卡','▤','#167e74'));
 const selectionUI=selectionSettings(progressHost,value=>refresh('sendSelectionGuide',{value}),value=>refresh('sendStageMedia',{value}));
 const progressWidget=BDC_PROGRESS_UI.create(progressHost,async change=>{
   if(!await refresh('correctProgress',{value:change}))throw Error('页面已切换，请核对当前进度。');
 });
 const ai=el('aiReplyRegion');ai.classList.add('workCard');ai.querySelector('h3').replaceWith(heading('AI 推荐','✧','#8a55ed'));const aiActions=document.createElement('div');aiActions.className='aiActions';el('replyAI').textContent='生成推荐';el('replyRefresh').textContent='刷新规则推荐';el('replyAI').className='primary';aiActions.append(el('replyAI'),el('replyRefresh'));modelLabel.className='modelLabel';modelLabel.after(aiActions);openLabel.className='autoRecommendToggle';aiActions.after(openLabel);
 const orderLabel=document.createElement('label'), orderSelect=document.createElement('select');
 orderLabel.className='dryRun';
 orderLabel.append('回复顺序 ',orderSelect);
 orderSelect.add(new Option('最近优先','newest'));
 orderSelect.add(new Option('最早优先','oldest'));
 orderSelect.onchange=()=>void refresh('arReplyOrder',{value:orderSelect.value});
 const ignoreLabel=document.createElement('label'), ignoreBox=document.createElement('input');
 ignoreLabel.className='dryRun';ignoreBox.type='checkbox';ignoreLabel.append(ignoreBox,' 忽略星标达人');
 ignoreBox.onchange=()=>void refresh('arIgnoreStarred',{value:ignoreBox.checked});
 const autoCard=document.createElement('section');autoCard.className='workCard';autoCard.append(heading('自动回复','▤','#23ad96'));const sub=document.createElement('p');sub.className='autoStatus';sub.textContent='面向未回复达人 · 星标未回复优先';autoCard.append(sub);autoDry.className='dryRun';autoStart.className='primary';const autoActions=document.createElement('div');autoActions.className='autoActions';autoActions.append(autoStart,autoStop,autoExport,hold);autoStatus.className='autoStatus';autoCard.append(ignoreLabel,orderLabel,autoDry,autoActions,autoStatus,autoManual);
 const records=document.createElement('section');records.className='workCard';records.append(heading('运行记录','▤','#68758d'));const statsGrid=document.createElement('div');statsGrid.className='statsGrid';const statNumbers=['已发送','已试填','失败'].map(label=>{const tile=document.createElement('div');tile.className='statTile';const t=document.createElement('small');t.textContent=label;const b=document.createElement('b');b.textContent='0';tile.append(t,b);statsGrid.append(tile);return b;});autoLog.className='autoLog';autoManual.className='autoManual';archiveInfo.className='archiveInfo';records.append(statsGrid,archiveInfo,archiveError,autoLog);auto.remove();
 const renderAutoWithRecords=renderAuto;renderAuto=a=>{renderAutoWithRecords(a);if(a){
 ignoreBox.checked=a.settings?.ignoreStarred===true;ignoreBox.disabled=a.running;
 orderSelect.value=a.settings?.replyOrder==='oldest'?'oldest':'newest'; orderSelect.disabled=a.running;
 sub.textContent=(ignoreBox.checked?'仅回复带「未回复」标记的非星标达人':orderSelect.value==='oldest'?'从未回复列表底部逐条向上':'星标优先，同组按时间排序')+' · '+orderSelect.selectedOptions[0].text;
 const st=a.stats||{};[st.sent||0,st.filled||0,st.fail||0].forEach((v,i)=>statNumbers[i].textContent=v);autoStatus.textContent=(a.running?(a.dry?'试运行中':'正式自动回复中'):'未运行')+' · 同一达人间隔 '+(a.settings?.gapSec??60)+' 秒 · 每人每天最多 '+(a.settings?.dailyMax??5)+' 次';}};
 el('ruleReplyRegion').classList.add('workCard');el('ruleReplyRegion').querySelector('h3').replaceWith(heading('规则推荐','≡','#458ef5'));section.prepend(store);ai.after(progressHost,strategy,autoCard,records);
 const selectTab=id=>{for(const tab of ['tabInvite','tabCollect','tabReply'])el(tab).setAttribute('aria-selected',String(tab===id));};for(const id of ['tabInvite','tabCollect','tabReply'])el(id).addEventListener('click',()=>selectTab(id));selectTab(!section.hidden?'tabReply':!el('collectSection').hidden?'tabCollect':'tabInvite');
 el('settingsIcon').onclick=()=>el('openSettings').click();

 function cardElement(card,r){const box=document.createElement('div');box.className='replyCard';const title=document.createElement('b');title.className='replyCardTitle';title.textContent=(card.ai?'AI'+(card.best?' · 推荐':'')+' · '+(card.risk||'')+' · ':'#'+card.id+' ')+(card.scene||'推荐回复');const content=document.createElement('div');content.className='replyCardText';content.textContent=r.language==='en'?card.en||card.local:card.local;const zh=document.createElement('small');zh.className='replyCardZh';zh.textContent=card.zh;const note=document.createElement('div');note.className='replyCardNote';note.textContent=[card.note,card.rationale,(card.issues||[]).map(x=>(x.label||x.rule)+'：'+x.masked).join('；')].filter(Boolean).join(' · ');if(card.blocked)note.style.color='#b42318';const actions=document.createElement('div');actions.className='replyCardActions';const fill=document.createElement('button');fill.textContent='填入';fill.disabled=card.ai?!!r.manualFillStopped||card.workbookRuleBlocked===true:r.ruleState?.canFill===false;fill.onclick=()=>void refresh('fill',{index:card.index,ai:card.ai,signature:r.signature});actions.append(fill);box.append(title,content,zh,note,actions);return box;}
 function renderRules(r,tabId){const cards=r.ruleCards||(r.cards||[]).filter(c=>!c.ai),state=r.ruleState||{},key=JSON.stringify([tabId,r.ruleScope,state.signature,state.reason,state.note,state.canFill,r.signature,r.language,cards]);if(key===ruleRenderKey)return;ruleRenderKey=key;el('ruleReplyStatus').textContent=cards.length?state.reason||r.reason||'':state.reason||'话术库没有匹配，可以点 AI 推荐';el('ruleReplyNotice').textContent=state.note||'';el('ruleReplyNotice').hidden=!state.note;el('ruleReplyCards').replaceChildren(...cards.map(card=>cardElement(card,r)));}
 async function refresh(action='get',extra={}){
   if(inflight && (action==='get'||(inflight.action!=='get' && action!=='model'))){
     if(action==='correctProgress')throw Error('正在处理上一项操作，请稍后再保存。');
     return;
   }
   const request={action};
   inflight=request;
   const epoch=++uiEpoch;
   if(action==='rethink'){el('replyStatus').textContent='正在生成本次推荐…';el('replyAI').disabled=true;}
   try{const tabs=await chrome.tabs.query({currentWindow:true}),tab=tabs.filter(t=>{try{const u=new URL(t.url);return /(^|\.)(tiktok\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktokshopglobalselling\.com|tiktokglobalselling\.com)$/.test(u.hostname)&&/^\/(?:seller|affiliate)\/im(?:\/|$)/.test(u.pathname);}catch(_){return false;}}).sort((a,b)=>Number(b.active)-Number(a.active))[0];if(epoch!==uiEpoch)return;if(!tab){releasePanel();progressWidget.update(null);throw Error('请先打开当前窗口的TikTok聊天页');}if(panelTab!==null&&panelTab!==tab.id){releasePanel();progressWidget.update(null);if(action==='correctProgress')throw Error('聊天标签已切换，请核对当前达人。');}const probe=await chrome.tabs.sendMessage(tab.id,{type:'BD_BUILD_PROBE'});if(probe?.contentBuild!=='0.9.147-current-turn')throw Error('执行页仍是旧脚本，请刷新TikTok页面，再重新打开侧边栏');if(epoch!==uiEpoch||section.hidden||document.hidden)return;bindPanel(tab.id);const r=await chrome.tabs.sendMessage(tab.id,{type:'BD_REPLY_CONSOLE',action,...extra});if(epoch!==uiEpoch)return;if(!r?.ok)throw Error(r?.reason||'执行页未响应，请刷新TikTok页');boundTabId=tab.id;progressWidget.update(r.progress);void selectionUI.update(r.shop&&r.shop!=='未识别店铺'?r.autoReply?.scope:'',r.progress?.view,r.selectionStatus,r.phMedia,r.mediaOffer);openBox.checked=r.autoRecommend!==false;el('replyAI').disabled=!!r.humanReview?.required||!!r.generating;el('replyAI').textContent=r.generationFailed?'重试生成':'生成推荐';previewButton.disabled=!!r.humanReview?.required;modelSelect.value=r.modelId||BDC_AI_MODELS.DEFAULT;if(r.decision&&globalThis.BDC_DECISION){decisionPlaceholder.hidden=true;BDC_DECISION.view(decisionHost,r.decision,code=>void refresh('setDecision',{value:code}));}if(r.qualification&&globalThis.BDC_QUALIFICATION)BDC_QUALIFICATION.view(qualification,r.qualification,()=>void refresh('qualificationRefresh'));renderAuto(r.autoReply);el('replyShop').textContent=r.shop;el('replyLanguage').value=r.language;
 // AI status/replies never replace the rule-card list or its reason.
 const statusParts=r.actionNotice?[r.actionNotice]:[r.status,r.preview?.requestId?'请求 '+r.preview.requestId:'',r.preview?.inputTokens!=null?'输入/输出 '+r.preview.inputTokens+'/'+r.preview.outputTokens+' token，耗时 '+r.preview.elapsedMs+'ms':'',r.handoff?'建议转人工：'+r.handoff:''];
 el('replyStatus').textContent=['页面 '+(r.version||'未知'),...statusParts].filter(Boolean).join(' · ');
 analysis.hidden=!r.analysis;analysisTitle.textContent=r.analysis?'AI分析：'+(r.analysis.workflowState||r.analysis.stage)+' · '+r.analysis.intent:'AI分析摘要';analysisText.textContent=r.analysis?JSON.stringify(r.analysis,null,2):'';preview.hidden=!r.inputPreview;previewText.textContent=r.inputPreview?JSON.stringify(r.inputPreview,null,2):'';
 el('replyCards').replaceChildren(...(r.cards||[]).filter(c=>c.ai).map(card=>cardElement(card,r)));renderRules(r,tab.id);return true;
 }catch(e){
   if(epoch===uiEpoch){
     el('replyStatus').textContent=e.message;
     if(action==='rethink') el('replyAI').disabled=false;
     if(action==='correctProgress'||action==='sendSelectionGuide'||action==='sendStageMedia')throw e;
     if(action==='get')progressWidget.update(null);
   }
 }finally{if(inflight===request)inflight=null;}}
 previewButton.onclick=()=>void refresh('preview');el('tabReply').onclick=()=>{el('tabInvite').disabled=false;el('tabCollect').disabled=false;el('inviteSection').hidden=true;el('collectSection').hidden=true;section.hidden=false;void refresh();};for(const id of ['tabInvite','tabCollect'])el(id).addEventListener('click',()=>{section.hidden=true;releasePanel();});el('replyRefresh').onclick=()=>void refresh('refreshRules');el('replyAI').onclick=()=>void refresh('rethink');el('replyLanguage').onchange=()=>void refresh('language',{value:el('replyLanguage').value});setInterval(()=>{if(!section.hidden&&!document.hidden)void refresh();},2000);
});

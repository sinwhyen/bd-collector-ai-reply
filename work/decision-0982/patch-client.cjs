const fs=require('fs'),P='outputs/bd-collector-step1-0.9.82/';let s=fs.readFileSync(P+'content.js','utf8');
function r(a,b){if(!s.includes(a))throw Error('MISSING '+a.slice(0,100));s=s.replace(a,b);}
r("if(msg.action==='setDecision')", "if(msg.action==='model')await setAIModel(msg.value);\n      if(msg.action==='setDecision')");
r("contentBuild:CONTENT_BUILD,autoReply:","contentBuild:CONTENT_BUILD,modelId:selectedAIModel(),models:Object.values(globalThis.BDC_AI_MODELS?.MODELS||{}),autoReply:");
r("function stage1Key(){return cardKeyOf(readCard())+'|'+curCardKey+'|'+rp?.sig+'|'+replyShop()+'|'+replyShopChoiceKey();}", "function stage1Key(){return cardKeyOf(readCard())+'|'+curCardKey+'|'+rp?.sig+'|'+replyShop()+'|'+replyShopChoiceKey()+'|'+selectedAIModel();}");
r("  function aiFailureText(result)",`  function selectedAIModel(){return config.aiModel||'claude-haiku-4-5-20251001';}
  function selectedAIModelLabel(){return globalThis.BDC_AI_MODELS?.MODELS?.[selectedAIModel()]?.label||selectedAIModel();}
  function invalidateModelView(){aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};stage1Preview=null;stage1Fence='';stage1ConversationToken='';stage1RenderSignature='';renderAICards();}
  async function setAIModel(id){
    globalThis.BDC_AI_MODELS.requireModel(id);if(id===selectedAIModel())return;
    const prior=config.aiModel;config.aiModel=id;invalidateModelView();
    try{const saved=await chrome.storage.local.get('config');await chrome.storage.local.set({config:{...(saved.config||config),aiModel:id}});}catch{config.aiModel=prior;invalidateModelView();throw Error('模型选择保存失败，请检查浏览器存储后重试。');}
    try{const r=await chrome.runtime.sendMessage({type:'BD_AI_SELECT_MODEL',value:{modelId:id,contentBuild:CONTENT_BUILD}});if(!r?.ok)throw Error(aiFailureText(r));}catch(e){aiView.error='模型已保存，旧推荐已清除。'+e.message;}
    renderAICards();
  }
  function aiFailureText(result)`);
r("contentBuild:CONTENT_BUILD,conversationToken:stage1ConversationToken,context", "contentBuild:CONTENT_BUILD,modelId:selectedAIModel(),conversationToken:stage1ConversationToken,context");
r("header.append(status,preview,button);", `const modelLabel=document.createElement('label');modelLabel.textContent='回复模型：';const select=document.createElement('select');select.className='aiModelSelect';select.setAttribute('aria-label','回复模型');for(const m of Object.values(globalThis.BDC_AI_MODELS.MODELS)){const o=document.createElement('option');o.value=m.id;o.textContent=m.label;select.append(o);}select.onchange=()=>void setAIModel(select.value).catch(e=>{aiView.error=e.message;renderAICards();});modelLabel.append(select);header.append(modelLabel,status,preview,button);`);
r("const disabled=!!blocked||ruleBlocked", "header.querySelector('.aiModelSelect').value=selectedAIModel();\n    const disabled=!!blocked||ruleBlocked");
r("textContent='v0.9.82 · '+", "textContent='v0.9.82 · 当前模型：'+selectedAIModelLabel()+' · '+");
r("previewId:prepared.previewId,conversationToken:stage1ConversationToken", "previewId:prepared.previewId,modelId:prepared.model,conversationToken:stage1ConversationToken");
r("['aiEnabled','monitorUrl','monitorToken','killSwitch']", "['aiEnabled','monitorUrl','monitorToken','killSwitch','aiModel']");
r("updateWho(); applyPanelHidden();if(aiChanged){aiEpoch++;aiView={key:'',cards:[],loading:false,error:''};}","updateWho(); applyPanelHidden();if(aiChanged){invalidateModelView();}");
r("AI 推荐（Sonnet）", "AI 推荐（当前所选模型）");
fs.writeFileSync(P+'content.js',s);
let bg=fs.readFileSync(P+'background.js','utf8').replace("importScripts('buy-sample-flow.js'", "importScripts('ai-models.js');\nimportScripts('buy-sample-flow.js'");fs.writeFileSync(P+'background.js',bg);
s=fs.readFileSync(P+'ai-background.js','utf8');r("'BD_AI_REPLY'].includes", "'BD_AI_REPLY','BD_AI_SELECT_MODEL'].includes");
r("const value=msg.value||{};", "const value=msg.value||{};if(msg.type!=='BD_AI_EVENT'){BDC_AI_MODELS.requireModel(value.modelId);if(value.modelId!==(config.aiModel||BDC_AI_MODELS.DEFAULT))return{ok:false,code:'AI_MODEL_SELECTION_CHANGED',reason:'模型已切换，请重新预览后推荐。',diagnostics:{apiAttempted:false}};}");
r("manualShopSelection:value.manualShopSelection===true,", "manualShopSelection:value.manualShopSelection===true,modelId:value.modelId,");
r("manual:true,previewId:value.previewId", "manual:true,modelId:value.modelId,previewId:value.previewId");
r("const ctl=new AbortController()", "if(msg.type==='BD_AI_SELECT_MODEL'){endpoint='/api/stage1-select-model';body={clientId,modelId:value.modelId};}\n  const ctl=new AbortController()");
fs.writeFileSync(P+'ai-background.js',s);
s=fs.readFileSync(P+'reply-console.js','utf8');r("function cardElement(card,r)",`const modelLabel=document.createElement('label');modelLabel.textContent='回复模型：';const modelSelect=document.createElement('select');modelSelect.id='replyModel';modelSelect.setAttribute('aria-label','回复模型');for(const m of Object.values(BDC_AI_MODELS.MODELS)){const o=document.createElement('option');o.value=m.id;o.textContent=m.label;modelSelect.append(o);}modelLabel.append(modelSelect);el('replyAI').before(modelLabel);let modelBusy=false;
 modelSelect.onchange=()=>{if(modelBusy)return;modelBusy=true;void refresh('model',{value:modelSelect.value}).finally(()=>{modelBusy=false;});};
 function cardElement(card,r)`);
r("if(inflight)return;inflight=true;", "if(inflight&&action!=='model')return;const ownsInflight=!inflight;if(ownsInflight)inflight=true;");
// Do not repaint a stale response from a request started before a model switch.
r("let inflight=false,ruleRenderKey", "let uiEpoch=0;let inflight=false,ruleRenderKey");
r("if(modelBusy)return;modelBusy=true;", "if(modelBusy)return;uiEpoch++;modelBusy=true;el('replyCards').replaceChildren();preview.hidden=true;analysis.hidden=true;");
r("try{const tabs=await chrome.tabs.query", "const epoch=uiEpoch;try{const tabs=await chrome.tabs.query");
r("if(!r?.ok)throw Error", "if(epoch!==uiEpoch)return;if(!r?.ok)throw Error");
r("boundTabId=tab.id;", "boundTabId=tab.id;modelSelect.value=r.modelId||BDC_AI_MODELS.DEFAULT;");
r("}catch(e){el('replyStatus').textContent=e.message;", "}catch(e){if(epoch===uiEpoch)el('replyStatus').textContent=e.message;");
r("finally{inflight=false;}", "finally{if(ownsInflight)inflight=false;}");
fs.writeFileSync(P+'reply-console.js',s);

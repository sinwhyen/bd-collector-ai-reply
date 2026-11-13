const fs=require('fs'),path=require('path');const S='outputs/BD监控-0.9.91/',P='outputs/bd-collector-step1-0.9.91/';
function edit(f,fn){fs.writeFileSync(f,fn(fs.readFileSync(f,'utf8')));}
function sub(s,a,b){if(!s.includes(a))throw Error('MISSING '+a.slice(0,80));return s.replace(a,b);}
edit(S+'stage1-service.js',s=>{
 s="const DD=require('./decision-diagnostics.js');\n"+s;
 s=sub(s,"manualOnly:true,activeRequests", "manualOnly:false,autoRecommendOnOpen:settings().autoRecommendOnOpen===true,activeRequests");
 s=sub(s,"if(input.manual!==true)throw Error('AI_MANUAL_REQUIRED');", "if(input.manual!==true&&!(input.trigger==='conversation_open'&&settings().autoRecommendOnOpen===true))throw Error('AI_MANUAL_REQUIRED');row.trigger=input.trigger==='conversation_open'?'conversation_open':'manual';");
 s=sub(s,"checked.blocked=checked.issues.length>0;", "for(const code of decisionIssues)checked.issues.push(DD.issue(code));checked.blocked=checked.issues.length>0;");
 s=sub(s,"const visibleReplies=replies.filter(r=>!r.decisionIssues.length);", "row.decisionRules=[...new Set(decisionRejected.flatMap(r=>r.decisionIssues))];const visibleReplies=replies;");
 s=sub(s,"'已隐藏'+decisionRejected.length+'条未遵循决策的候选；不会自动重试。'", "'有'+decisionRejected.length+'条候选未通过决策检查：已显示打码内容及原因，暂不可填入；不会自动重试。'");
 return s;
});
edit(S+'stage1-metrics.js',s=>sub(s,"'decisionRejected','proxyRoute'","'decisionRejected','decisionRules','trigger','proxyRoute'"));
edit(S+'stage1-settings.json',s=>JSON.stringify({...JSON.parse(s),autoRecommendOnOpen:true},null,2)+'\n');
edit(P+'manifest.json',s=>{const j=JSON.parse(s);for(const c of j.content_scripts||[])if(c.js?.includes('content.js'))c.js.splice(c.js.indexOf('content.js'),0,'auto-recommend-gate.js');return JSON.stringify(j,null,2)+'\n';});
edit(P+'ai-background.js',s=>sub(s,"body={clientId,manual:true,modelId:value.modelId,previewId:value.previewId,conversationToken:value.conversationToken};", "if(value.trigger==='conversation_open'&&config.aiAutoRecommend===false)return{ok:false,code:'AI_AUTO_DISABLED',reason:'打开对话自动推荐已关闭',diagnostics:{apiAttempted:false}};body={clientId,manual:value.trigger!=='conversation_open',trigger:value.trigger==='conversation_open'?'conversation_open':'manual',modelId:value.modelId,previewId:value.previewId,conversationToken:value.conversationToken};"));
edit(P+'content.js',s=>{
 s=sub(s,"  let modelChanging=false;", "  const aiOpenGate=BDC_AUTO_RECOMMEND.create();\n  const aiOpenCache=new Map();\n  const aiOpenScope=()=>[replyShopChoiceKey(),replyShop(),curCardKey,cardKeyOf(readCard())].join('|');\n  async function setAutoRecommend(enabled){config.aiAutoRecommend=!!enabled;if(!enabled)invalidateModelView();await saveConfig();stage1RenderSignature='';renderAICards();}\n  let modelChanging=false;");
 s=sub(s,"if(msg.action==='rethink')await generateAI(true);", "if(msg.action==='rethink')await generateAI(true);if(msg.action==='autoRecommend')await setAutoRecommend(msg.value===true);");
 s=sub(s,"autoReply:arConsoleState(),analysis:","autoRecommend:config.aiAutoRecommend!==false,autoReply:arConsoleState(),analysis:");
 s=sub(s,"      void qualificationTick();", "      void generateAI(false);\n      void qualificationTick();");
 s=sub(s,"config.killSwitch,config.aiEnabled,runState.inviteRunning", "config.killSwitch,config.aiEnabled,config.aiAutoRecommend,runState.inviteRunning");
 s=sub(s,"header.append(modelLabel,status,preview,button);", "const autoLabel=document.createElement('label');const autoInput=document.createElement('input');autoInput.type='checkbox';autoInput.className='aiAutoRecommend';autoInput.onchange=()=>void setAutoRecommend(autoInput.checked);autoLabel.append(autoInput,' 打开对话自动AI推荐（会产生调用费用，只展示不发送）');header.append(modelLabel,status,preview,button,autoLabel);");
 s=sub(s,"header.querySelector('.aiModelSelect').value=selectedAIModel();", "header.querySelector('.aiAutoRecommend').checked=config.aiAutoRecommend!==false;header.querySelector('.aiModelSelect').value=selectedAIModel();");
 s=sub(s,"'第1阶段：仅手动推荐，填入后请自行检查发送'", "(config.aiAutoRecommend!==false?'自动推荐已开启：等聊天与资质就绪，同一对话本页仅自动请求一次；失败可手动重试。只展示，不发送':'自动推荐已关闭：请手动点AI推荐')");
 const a=s.indexOf('    if(!manual){',s.indexOf('  async function generateAI(')),b=s.indexOf('\n    const blocked=',a);
 if(a<0||b<0)throw Error('AUTO_ENTRY_MISSING');
 s=s.slice(0,a)+`    const scope=aiOpenScope();
    if(!manual){
      const cached=aiOpenCache.get(scope);if(cached&&cached.key===stage1Key()&&!aiView.loading&&aiView.key!==cached.key){aiView=cached;renderAICards();}
      const allowed=contextAlive()&&config.aiAutoRecommend!==false&&config.aiEnabled!==false&&!config.killSwitch&&!modelChanging&&document.visibilityState==='visible'&&!qualificationTyping()&&!runState.inviteRunning&&!runState.batchRunning&&!runState.singleRunning&&!runState.autoReplyRunning&&recommendationReady(readCard())&&!!rp&&!ruleBlocked;
      if(!aiOpenGate.ready({scope,key:stage1Key(),allowed,qualificationReady:!!qualificationCurrent(true)||qualificationFailed}))return;
    }
    if(aiOpenGate.busy)return;
`+s.slice(b);
 s=sub(s,"    const current=syncStage1Fence(),epoch=++aiEpoch;", "    if(!aiOpenGate.start(scope))return;\n    const current=syncStage1Fence(),epoch=++aiEpoch;");
 s=sub(s,"阶段:'手动点击→读取/脱敏/本地检索'", "阶段:manual?'手动点击→读取/脱敏/本地检索':'打开对话自动推荐→读取/脱敏/本地检索'");
 s=sub(s,"if(epoch!==aiEpoch||current!==stage1Key()||config.killSwitch)return;", "if(epoch!==aiEpoch||current!==stage1Key()||config.killSwitch||(!manual&&(config.aiAutoRecommend===false||document.visibilityState!=='visible')))return;");
 s=sub(s,"type:'BD_AI_GENERATE',value:{contentBuild:CONTENT_BUILD,", "type:'BD_AI_GENERATE',value:{trigger:manual?'manual':'conversation_open',contentBuild:CONTENT_BUILD,");
 s=sub(s,"if(epoch!==aiEpoch||current!==stage1Key()||config.aiEnabled===false||config.killSwitch)return;", "if(epoch!==aiEpoch||current!==stage1Key()||config.aiEnabled===false||config.killSwitch||(!manual&&config.aiAutoRecommend===false))return;");
 s=sub(s,"}finally{if(epoch===aiEpoch)renderAICards();}", "}finally{aiOpenGate.finish();if(epoch===aiEpoch){aiView.loading=false;if(current===stage1Key()){aiOpenCache.set(scope,aiView);if(aiOpenCache.size>30)aiOpenCache.delete(aiOpenCache.keys().next().value);}renderAICards();}}" );
 return s;
});
edit(P+'reply-console.js',s=>{
 s=sub(s," const analysis=document.createElement", " const openLabel=document.createElement('label'),openBox=document.createElement('input');openBox.type='checkbox';openBox.onchange=()=>void refresh('autoRecommend',{value:openBox.checked});openLabel.append(openBox,' 打开对话自动AI推荐（会产生调用费用，只展示不发送）');el('replyAI').after(openLabel);\n const analysis=document.createElement");
 s=sub(s,"boundTabId=tab.id;", "boundTabId=tab.id;openBox.checked=r.autoRecommend!==false;");return s;
});
console.log('patched 0.9.91; no install or model calls');

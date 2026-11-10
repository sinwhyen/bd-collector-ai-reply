from pathlib import Path
import shutil,json
p=Path('outputs/bd-collector-step1-0.9.35');shutil.copytree('outputs/bd-collector-step1-0.9.34',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.35';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'content.js';s=f.read_text().replace('  let inviteController=null;','  let inviteController=null,collectController=null;')
s=s.replace("async function revealPanel() { config.panelHidden = false; applyPanelHidden(); await saveConfig(); }", "async function revealPanel() { config.panelHidden = false;config.collapsed=false;ui?.panel?.classList.remove('collapsed');applyPanelHidden();const hint=ui?.bd?.querySelector('.remoteTaskHint');if(hint)hint.textContent='需要人工处理，请在侧边栏查看';await saveConfig(); }")
a=s.index("    root.querySelector('.batchStart').onclick = () => runBatch(root, true);");b=s.index("    root.querySelector('.batchCopy').onclick",a)
s=s[:a]+'''    const fields={names:'.batchNames',mapping:'.batchMapping',defaultState:'.batchDefaultState',limit:'.batchLimit'};
    const collectPageId=crypto.randomUUID();let revision=0,published='';
    function getCollectConfig(){return Object.fromEntries(Object.entries(fields).map(([key,selector])=>[key,root.querySelector(selector).value]));}
    function getCollectState(){return structuredClone({pageId:collectPageId,revision:++revision,running:runState.batchRunning,busy:runState.inviteRunning||runState.singleRunning||taskAcquiring||taskDraining>0,config:getCollectConfig(),batch:batchState,progress:root.querySelector('.batchProgress').textContent,failures:root.querySelector('.batchFailures').textContent,parsePreview:root.querySelector('.batchParsePreview').textContent,count:root.querySelector('.batchCount').textContent,shop:taskShop(),options:[...root.querySelector('.batchDefaultState').options].map(o=>({value:o.value,label:o.textContent}))});}
    function saveCollectConfig(){config.collectBatchSettings=getCollectConfig();void saveConfig();batchRender(root);}
    function setCollectConfig(value){if(runState.batchRunning||runState.inviteRunning||taskDraining)throw new Error('已有任务在运行，不能修改采集配置');for(const [key,selector]of Object.entries(fields))if(value[key]!==undefined)root.querySelector(selector).value=String(value[key]);saveCollectConfig();return getCollectState();}
    function startCollect(){return runBatch(root,true);}
    function pauseCollect(){batchControl='pause';if(runState.batchRunning&&batchState){batchState.phase='当前达人完成后暂停';batchRender(root);}return getCollectState();}
    function resumeCollect(){return runBatch(root,false);}
    function stopCollect(){batchControl='stop';if(runState.batchRunning&&batchState){batchState.phase='当前达人完成后停止';batchRender(root);}return getCollectState();}
    collectController={getCollectState,setCollectConfig,startCollect,pauseCollect,resumeCollect,stopCollect};
    for(const selector of Object.values(fields))root.querySelector(selector).addEventListener('input',saveCollectConfig);
    if(config.collectBatchSettings)setCollectConfig(config.collectBatchSettings);
    root.querySelector('.batchStart').onclick=()=>startCollect();root.querySelector('.batchResume').onclick=()=>resumeCollect();root.querySelector('.batchPause').onclick=()=>pauseCollect();root.querySelector('.batchStop').onclick=()=>stopCollect();
    async function publishCollect(){if(!contextAlive())return;const state=getCollectState();const signature=JSON.stringify({...state,revision:0});if(signature===published)return;published=signature;try{await chrome.runtime.sendMessage({type:'BD_COLLECT_PUBLISH',state});}catch(_){} }
    const timer=setInterval(()=>{void publishCollect();},1000);contextTimers.add(timer);
    chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
      if(msg?.type!=='BD_COLLECT_CONTROL'||sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('')))return;
      const action=async()=>{
        if(msg.pageId&&msg.pageId!==collectPageId)throw new Error('执行页已断开');
        if(!/\\/seller\\/im(?:[/?#]|$)/.test(location.href))throw new Error('请先打开聊天页');
        if(msg.action==='get')return getCollectState();
        if(msg.action==='set')return setCollectConfig(msg.value);
        if(msg.action==='pause')return pauseCollect();if(msg.action==='stop')return stopCollect();
        if(msg.action==='start'||msg.action==='resume'){if(runState.batchRunning||runState.inviteRunning||taskDraining||taskAcquiring)throw new Error('已有任务在运行');void (msg.action==='start'?startCollect():resumeCollect()).catch(e=>{root.querySelector('.batchProgress').textContent=e.message;void revealPanel();});return getCollectState();}
        if(msg.action==='export'){const result=await chrome.runtime.sendMessage({type:'BD_OPEN_EXPORT'});if(!result?.ok)throw new Error(result?.reason||'导出失败');return getCollectState();}throw new Error('未知采集指令');
      };action().then(state=>reply({ok:true,state})).catch(e=>reply({ok:false,reason:e.message}));return true;
    });
'''+s[b:]
s=s.replace("    oldCollect.replaceWith(...oldCollect.childNodes);", "    const legacyCollect=document.createElement('div');legacyCollect.className='legacyCollectBatch';legacyCollect.append(...oldCollect.childNodes);oldCollect.replaceWith(legacyCollect);")
s=s.replace("collectSummary.append(document.createTextNode('批量采集（单人 / 批量）'))", "collectSummary.append(document.createTextNode('当前对话采集'))")
s=s.replace("collectSummary.append(collectSum);collectModule.append(collectSummary);", "legacyCollect.prepend(collectSum);collectModule.append(collectSummary);")
s=s.replace("collectModule.append(parallelTip);", "legacyCollect.prepend(parallelTip);")
s=s.replace("replyModule.open=config.replyOpen!==false;collectModule.open=!!config.collectOpen;", "replyModule.open=config.replyOpen!==false;collectModule.open=!!config.currentCollectOpen;")
s=s.replace("config.collectOpen=collectModule.open;saveConfig();", "config.currentCollectOpen=collectModule.open;saveConfig();")
s=s.replace("    setupInvite(root);\n    refreshTaskButtons();", '''    setupInvite(root);
    const taskLine=document.createElement('button');taskLine.className='remoteTaskLine';taskLine.textContent='批量任务 · 未运行（点击打开侧边栏）';
    taskLine.onclick=()=>chrome.runtime.sendMessage({type:'BD_OPEN_SIDE'}).then(r=>{if(!r?.ok)toast(r?.reason||'打开侧边栏失败');});
    const taskHint=document.createElement('div');taskHint.className='remoteTaskHint';taskHint.style.color='#c62828';ui.bd.append(taskLine,taskHint);
    const applyBatchVisibility=()=>{const show=!!config.showPageBatch;const invitation=ui.bd.querySelector('.inviteBox');if(invitation)invitation.style.display=show?'':'none';legacyCollect.style.display=show?'':'none';};applyBatchVisibility();
    chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.config){config.showPageBatch=!!changes.config.newValue?.showPageBatch;applyBatchVisibility();}});
    const previewChoice=document.createElement('label'),previewToggle=document.createElement('input');previewToggle.type='checkbox';previewChoice.append(previewToggle,document.createTextNode('显示消息预览'));ui.preview.hidden=true;previewToggle.onchange=()=>{ui.preview.hidden=!previewToggle.checked;};ui.preview.before(previewChoice);
    const taskLineTimer=setInterval(()=>{const invite=ui.bd.querySelector('.inviteSum')?.textContent?.trim(),collect=collectController?.getCollectState();taskLine.textContent=runState.inviteRunning?'批量邀请 '+(invite||'运行中'):runState.batchRunning?'批量采集 '+(collect?.progress||'运行中'):collect?.batch&&/暂停|恢复|可继续/.test(collect.batch.phase)?'批量采集 '+collect.progress:invite?'批量邀请 '+invite:collect?.batch?'批量采集 '+collect.progress:'批量任务 · 未运行（点击打开侧边栏）';},1000);contextTimers.add(taskLineTimer);
    refreshTaskButtons();''')
s=s.replace("  .preview{display:flex;", "  .preview[hidden]{display:none!important}.remoteTaskLine{text-align:left;white-space:normal}.legacyCollectBatch{padding:6px}\n  .preview{display:flex;")
f.write_text(s)
f=p/'background.js';s=f.read_text()+'''
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type==='BD_OPEN_SIDE'&&sender.tab){chrome.sidePanel.open({windowId:sender.tab.windowId}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;}
 if(msg?.type!=='BD_COLLECT_PUBLISH'||!sender.tab)return;
 chrome.storage.local.set({['bdCollectConsole:'+sender.tab.id]:msg.state}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{void chrome.storage.local.remove('bdCollectConsole:'+id);});
''';f.write_text(s)
f=p/'popup.html';s=f.read_text().replace('<button id="save" class="primary">','<label><input type="checkbox" id="showPageBatch">在页面面板里显示批量界面（备用）</label>\n  <button id="save" class="primary">');f.write_text(s)
f=p/'popup.js';s=f.read_text().replace("  const cfg = (await get('config')) || {};", "  const cfg = (await get('config')) || {};\n  $('#showPageBatch').checked=!!cfg.showPageBatch;",1).replace("  await set('config', cfg);", "  cfg.showPageBatch=$('#showPageBatch').checked;\n  await set('config', cfg);",1);f.write_text(s)
# Sidebar leaves invitation code intact inside its section; collection is an independent controller.
f=p/'sidepanel.html';s=f.read_text().replace('<title>批量邀请</title>','<title>BD批量控制台</title>').replace('<h2>批量邀请 ', '<h2>BD批量控制台 ').replace('<fieldset id="settings"', '<div class="row"><button id="tabInvite">批量邀请</button><button id="tabCollect">批量采集</button></div><section id="inviteSection"><fieldset id="settings"')
s=s.replace('<script src="image-codec.js">', '''</section><section id="collectSection" hidden><fieldset id="collectSettings" disabled>
<label>批量名单<textarea id="collectNames" rows="5"></textarea></label><div id="collectCount"></div><pre id="collectParse"></pre><label>本批状态<select id="collectDefault"></select></label><label>映射表<textarea id="collectMapping" rows="4"></textarea></label><label>每次运行数量上限<input id="collectLimit" type="number" min="1" max="1000"></label></fieldset><button id="collectStart" disabled>开始批量采集</button><button id="collectPause" disabled>暂停</button><button id="collectResume" disabled>继续</button><button id="collectStop" disabled>停止</button><div id="collectProgress"></div><pre id="collectResults"></pre><button id="collectCopy">复制失败名单</button><button id="collectExport" disabled>增量导出 Excel / JSON</button><div id="collectError" style="color:#c62828"></div><p>暂停、停止在当前达人结束后生效。刷新页面后先恢复断点，点击继续，不会自动重跑完成的人。</p></section>
<script src="image-codec.js">''').replace('<script src="sidepanel.js"></script>','<script src="sidepanel.js"></script><script src="collect-panel.js"></script>');f.write_text(s)

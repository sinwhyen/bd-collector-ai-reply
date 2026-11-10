from pathlib import Path
import json
b=Path('outputs/bd-collector-step1-0.9.15');p=b/'manifest.json';d=json.loads(p.read_text());d['version']='0.9.15';d['commands']={'toggle-panel':{'suggested_key':{'default':'Alt+Shift+B'},'description':'显示或隐藏BD插件面板'}};p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
p=b/'content.js';s=p.read_text();a=s.index('  function setupInvite(root)');s=s[:a]+'''  function applyPanelHidden() { if (host) host.style.setProperty('display', config.panelHidden ? 'none' : '', 'important'); }
  async function revealPanel() { config.panelHidden = false; applyPanelHidden(); await saveConfig(); }
  async function taskLease(type) {
    const result = await chrome.runtime.sendMessage({ type });
    if (!result?.ok) { toast(result?.reason || '另一个标签页正在批量发送'); return false; }
    return true;
  }
''' +s[a:]
s=s.replace('<button class="min" title="收起/展开">—</button>', '<button class="min" title="收起/展开">—</button><button class="hidePanel" title="隐藏插件面板">×</button>')
s=s.replace("    q('.min').onclick = () => {", "    q('.hidePanel').onclick = async () => {\n      if ((runState.batchRunning || runState.inviteRunning) && !confirm('批量任务还在运行，隐藏后仍会继续。确定隐藏吗？')) return;\n      toggleStates(false); config.panelHidden = true; applyPanelHidden(); await saveConfig();\n    };\n    q('.min').onclick = () => {")
s=s.replace('    document.documentElement.appendChild(host);','    document.documentElement.appendChild(host);\n    applyPanelHidden();')
s=s.replace('        updateWho();\n      }\n      if (ch.creators)', '        updateWho(); applyPanelHidden();\n      }\n      if (ch.creators)')
s=s.replace("        if (mon.phase === '运行中' || mon.phase === '间隔等待') mon.phase = '出错停止';", "        if (mon.phase === '运行中' || mon.phase === '间隔等待') { mon.phase = '出错停止'; await revealPanel(); }")
s=s.replace("batchState.phase = '暂停：' + error.message; batchRender(root);", "batchState.phase = '暂停：' + error.message; batchRender(root); await revealPanel();")
# Shared background lease before either batch starts; release on every normal/error exit.
s=s.replace("      const real = !plan.dry, campaign = plan.campaign;", "      if (!await taskLease('BD_TASK_ACQUIRE')) return;\n      const real = !plan.dry, campaign = plan.campaign;")
s=s.replace('        runState.inviteRunning = false;\n        if (mon.phase', "        runState.inviteRunning = false;\n        await taskLease('BD_TASK_RELEASE');\n        if (mon.phase")
s=s.replace("    runState.batchRunning = true; batchControl = '';", "    if (!await taskLease('BD_TASK_ACQUIRE')) return;\n    runState.batchRunning = true; batchControl = '';")
s=s.replace("finally { runState.batchRunning = false; refreshTaskButtons();", "finally { runState.batchRunning = false; await taskLease('BD_TASK_RELEASE'); refreshTaskButtons();")
# Step editor replaces legacy controls; retain hidden legacy input nodes solely for old readProducts helper.
a=s.index('      <div class="lab">发送内容</div>');z=s.index('      <div class="posterBox">',a)
s=s[:a]+'''      <div class="lab">发送步骤（最多5步）</div><div class="sendStepList"></div><button class="addSendStep" type="button">+ 添加一步</button><div class="stepWarning" style="background:#fffbe6"></div>
''' +s[z:]
s=s.replace('所有达人共用）','最多3张）').replace('<input type="file" class="posterFile" accept="image/jpeg,image/png,image/webp" hidden>', '<input type="file" class="posterFile" accept="image/jpeg,image/png,image/webp" style="position:absolute;opacity:0;width:1px;height:1px"><div class="posterGallery"></div>')
a=s.index('      <div class="lab">商品 ID（选填');z=s.index('      <label>活动标识',a);s=s[:a]+'''      <div style="display:none">${['A','B','C'].map(n => `<label><input class="inviteProduct"><span></span></label>`).join('')}</div>
''' +s[z:]
s=s.replace("    let poster = null, posterVer = 0;", "    let posters = [], poster = null, posterVer = 0;")
s=s.replace("      q('.posterBox').style.opacity = kind() === 'text' ? '.55' : '1';", "      renderSteps();\n      const gallery = q('.posterGallery'); gallery.replaceChildren();\n      posters.forEach((p,i) => { const row=document.createElement('div'); const img=document.createElement('img'); img.src=p.thumb||p.dataUrl; img.style.cssText='width:60px;height:60px;object-fit:contain'; const del=document.createElement('button'); del.type='button'; del.textContent='删除海报'+(i+1); del.onclick=async()=>{posters.splice(i,1); poster=posters[0]||null;posterVer++;await setLocal('bdInvitePosters',posters);showPoster();invalidate();};row.append(img,del);gallery.append(row); });")
s=s.replace("getLocal(POSTER_KEY).then((v) => { if (v && v.dataUrl) { poster = v; showPoster(); } });", "getLocal('bdInvitePosters').then(async value => { posters = Array.isArray(value) ? value : []; if (!posters.length) { const old=await getLocal(POSTER_KEY); if(old?.dataUrl)posters=[old]; } poster=posters[0]||null;showPoster(); });")
s=s.replace("    q('.posterPick').onclick = () => q('.posterFile').click();", "    q('.posterPick').onclick = () => { q('.posterErr').textContent=''; if(posters.length>=3){q('.posterErr').textContent='最多保存3张海报，请先删除一张';return;} q('.posterFile').click(); };")
s=s.replace("      const dataUrl = await new Promise", "      try {\n      const dataUrl = await new Promise",1)
s=s.replace("if (!await setLocal(POSTER_KEY, poster))", "posters.push(poster);\n      if (!await setLocal('bdInvitePosters', posters))")
s=s.replace("      posterVer++; showPoster(); invalidate();\n    };", "      posterVer++; showPoster(); invalidate();\n      } catch(error) { q('.posterErr').textContent='上传失败：'+error.message; }\n    };")
s=s.replace("poster = null; posterVer++; await setLocal(POSTER_KEY, null);", "posters = []; poster = null; posterVer++; await setLocal('bdInvitePosters', []); await setLocal(POSTER_KEY, null);")
# Config step migration and controls.
a=s.index('    // 商品 ID：可以都不填')
s=s[:a]+'''    let sendSteps = Array.isArray(config.inviteSteps) ? structuredClone(config.inviteSteps) : migrateSendSteps(config);
    function migrateSendSteps(cfg) {
      const mode=cfg.inviteKind || cfg.inviteMode || 'text';
      const list=mode==='poster'?[{type:'poster',poster:0}]:mode==='poster_text'?[{type:'poster',poster:0},{type:'text',template:0}]:[{type:'text',template:0}];
      for(const id of cfg.inviteProductIds || cfg.productIds || []) list.push({type:'product',id:String(id)});
      return list;
    }
    function renderSteps() {
      if (typeof sendSteps === 'undefined') return;
      const list=q('.sendStepList');list.replaceChildren();
      sendSteps.forEach((step,i)=>{
        const row=document.createElement('div');row.className='sendStepRow';
        const type=document.createElement('select');for(const [v,label]of [['text','文字'],['poster','海报'],['product','商品']])type.add(new Option(label,v));type.value=step.type;
        type.onchange=()=>{sendSteps[i]={type:type.value,template:0,poster:0,id:''};persistSteps();};row.append(type);
        if(step.type==='product'){const input=document.createElement('input');input.placeholder='15–20位商品ID';input.value=step.id||'';input.oninput=()=>{step.id=input.value.trim();persistSteps(false);};row.append(input);}
        else {const select=document.createElement('select');if(step.type==='text'){for(const [v,label]of [[0,'随机一个模板'],[1,'模板1'],[2,'模板2'],[3,'模板3']])select.add(new Option(label,String(v)));select.value=String(step.template||0);select.onchange=()=>{step.template=Number(select.value);persistSteps(false);};}else{posters.forEach((p,k)=>select.add(new Option('海报'+(k+1)+' '+p.name,String(k))));select.value=String(step.poster||0);select.onchange=()=>{step.poster=Number(select.value);persistSteps(false);};}row.append(select);}
        for(const [label,move]of [['↑',-1],['↓',1],['删除',0]]){const btn=document.createElement('button');btn.type='button';btn.textContent=label;btn.onclick=()=>{if(!move)sendSteps.splice(i,1);else if(sendSteps[i+move])[sendSteps[i],sendSteps[i+move]]=[sendSteps[i+move],sendSteps[i]];persistSteps();};row.append(btn);}list.append(row);
      });
      q('.stepWarning').textContent=sendSteps.length>4?'只剩 1 次跟进机会':'';
    }
    function persistSteps(redraw=true){config.inviteSteps=structuredClone(sendSteps);saveConfig();invalidate();if(redraw)renderSteps();}
    q('.addSendStep').onclick=()=>{if(sendSteps.length>=5){q('.inviteStatus').textContent='最多5步，不能再添加';return;}sendSteps.push({type:'text',template:0});persistSteps();};
    renderSteps();
''' +s[a:]
s=s.replace("kind(), [...box.querySelectorAll('.inviteProduct')].map(el => el.value), posterVer", "sendSteps, posterVer")
a=s.index('      const k = kind(), needText');z=s.index('      const all = await inviteSentAll();',a)
s=s[:a]+'''      const needText=sendSteps.some(s=>s.type==='text');
      if(!names.length||!campaign||!sendSteps.length||sendSteps.length>5){q('.inviteStatus').textContent='请填写名单、活动标识和1–5个步骤';return;}
      try { for(const step of sendSteps){if(step.type==='text'&&!(step.template?templates.some(t=>t.version===step.template):templates.length))throw new Error('文字步骤缺少对应模板');if(step.type==='poster'&&!posters[step.poster||0])throw new Error('海报步骤未选择已上传海报');if(step.type==='product'&&!/^\\d{15,20}$/.test(step.id||''))throw new Error('商品ID要15–20位纯数字');} }catch(e){q('.inviteStatus').textContent=e.message;return;}
      const seq=sendSteps.map((step,i)=>step.type==='text'?'文字'+(step.template||'随机')+'·'+(i+1):step.type==='poster'?'海报'+((step.poster||0)+1)+'·'+(i+1):'商品'+step.id);
      const prod={ids:sendSteps.filter(s=>s.type==='product').map(s=>({id:s.id,label:'商品'+s.id}))};
''' +s[z:]
a=s.index('      const items = names.map(name => {',a);z=s.index('      const todo =',a)
s=s[:a]+'''      const items = names.map(name => {
        const resolved=sendSteps.map((step,i)=>{const t=step.type==='text'?(step.template?templates.find(t=>t.version===step.template):templates[Math.floor(Math.random()*templates.length)]):null;return {...step,label:seq[i],text:t?t.text.replaceAll('{name}',name):'',version:t?.version||0,posterData:step.type==='poster'?structuredClone(posters[step.poster||0]):null};});
        return {name,version:resolved.find(s=>s.type==='text')?.version||0,text:resolved.find(s=>s.type==='text')?.text||'',steps:resolved,done:!!camp[nameKey(name)]};
      });
''' +s[z:]
s=s.replace('const multi = needPoster || prod.ids.length > 0;', 'const multi = true;')
s=s.replace('poster: needPoster ? poster : null', "poster: sendSteps.some(s=>s.type==='poster') ? posters[sendSteps.find(s=>s.type==='poster').poster||0] : null")
s=s.replace("${needText ? '\\n' + item.text : ''}", "${'\\n'+item.steps.map(step=>step.label+(step.type==='text'?'：'+step.text:'')).join('\\n')}")
s=s.replace('          const label = plan.seq[i];', '          const step = item.steps[i];\n          const label = step.label;')
s=s.replace("if (label === '海报')", "if (step.type === 'poster')").replace("else if (label === '文字')", "else if (step.type === 'text')")
s=s.replace('dataUrl: plan.poster.dataUrl, mime: plan.poster.type, fileName: plan.poster.name', 'dataUrl: step.posterData.dataUrl, mime: step.posterData.type, fileName: step.posterData.name')
s=s.replace('sendOne(item, campaign, true)', 'sendOne({...item,text:step.text,version:step.version}, campaign, true)')
s=s.replace("{ text: item.text }); steps.push", "{ text: step.text }); steps.push")
s=s.replace('const p = plan.products.find(x => x.label === label);', 'const p = { id: step.id };')
# No later step after unconfirmed send: preserve ordered confirmation contract.
s=s.replace("if (!ok && i === 0) return finish('失败', line());", "if (!ok) return finish(sentAny ? '部分成功' : '失败', line());")
s=s.replace("if (i === 0) return finish('失败', line());", "return finish('失败', line());")
s=s.replace("              continue;\n            }\n            if (real) {", "              return finish(sentAny ? '部分成功' : '失败', line());\n            }\n            if (real) {")
s=s.replace("steps.push({ label, ok, reason: ok ? '' : '商品卡片未出现' });", "steps.push({ label, ok, reason: ok ? '' : '商品卡片未出现' });\n              if (!ok) return finish(sentAny ? '部分成功' : '失败', line());")
s=s.replace("cur.productIds, startedAt", "cur.productIds, steps: plan.seq, startedAt")
p.write_text(s)
p=b/'popup.html';s=p.read_text().replace('<button id="save"', '<label><input type="checkbox" id="panelVisible">在页面上显示面板</label>\n  <button id="save"');p.write_text(s)
p=b/'popup.js';s=p.read_text().replace("  $('#bd').value =", "  $('#panelVisible').checked = !cfg.panelHidden;\n  $('#bd').value =",1);s += "\n$('#panelVisible').onchange = async () => { const cfg=(await get('config'))||{};cfg.panelHidden=!$('#panelVisible').checked;await set('config',cfg); };\n";p.write_text(s)
p=b/'background.js';s=p.read_text()+'''\n// 0.9.15: panel visibility and one batch owner across tabs (serialized).
let taskQueue=Promise.resolve();
chrome.commands.onCommand.addListener(async command=>{if(command!=='toggle-panel')return;const {config={}}=await chrome.storage.local.get('config');config.panelHidden=!config.panelHidden;await chrome.storage.local.set({config});});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_TASK_ACQUIRE','BD_TASK_RELEASE'].includes(msg?.type)||!sender.tab)return;
 taskQueue=taskQueue.catch(()=>{}).then(async()=>{
  const key='bdTaskOwner';let owner=(await chrome.storage.session.get(key))[key];
  if(owner){try{await chrome.tabs.get(owner.tabId);}catch{owner=null;}}
  if(msg.type==='BD_TASK_RELEASE'){if(owner?.tabId===sender.tab.id&&owner.documentId===sender.documentId)await chrome.storage.session.remove(key);return {ok:true};}
  if(owner&&(owner.tabId!==sender.tab.id||owner.documentId===sender.documentId))return {ok:false,reason:'另一个标签页正在批量发送'};
  await chrome.storage.session.set({[key]:{tabId:sender.tab.id,documentId:sender.documentId}});return {ok:true};
 });taskQueue.then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{taskQueue=taskQueue.catch(()=>{}).then(async()=>{const {bdTaskOwner}=await chrome.storage.session.get('bdTaskOwner');if(bdTaskOwner?.tabId===id)await chrome.storage.session.remove('bdTaskOwner');});});
''';p.write_text(s)

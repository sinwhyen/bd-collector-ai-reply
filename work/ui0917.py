from pathlib import Path
import json
b=Path('outputs/bd-collector-step1-0.9.17');p=b/'manifest.json';d=json.loads(p.read_text());d['version']='0.9.17';p.write_text(json.dumps(d,ensure_ascii=False,indent=2))
p=b/'popup.html';s=p.read_text().replace('<h1>BD话术采集器</h1>','<h1>BD话术采集器 <small id="popupVersion"></small></h1>')
s=s.replace('<label>添加海报（jpg/png/webp，单张≤5MB）<input id="posterAdd" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>', '<div>直接选图：jpg/png/webp，单张≤5MB，最多3张</div><input id="posterAdd" type="file" accept="image/jpeg,image/png,image/webp" multiple style="display:block;position:static;opacity:1;width:100%;min-height:34px;margin:8px 0"><div id="posterCount"></div>')
p.write_text(s)
p=b/'popup.js';s=p.read_text().replace("const KEY='bdInvitePosters',MAX=", "console.log('[BD海报] popup初始化',chrome.runtime.getManifest().version,location.href);\n  document.querySelector('#popupVersion').textContent='v'+chrome.runtime.getManifest().version;\n  const KEY='bdInvitePosters',MAX=")
s=s.replace('items.replaceChildren();add.disabled=busy||posters.length>=3;', "items.replaceChildren();add.disabled=busy;document.querySelector('#posterCount').textContent='已保存 '+posters.length+'/3 张'+(posters.length>=3?'，可在下方更换或删除':'');")
s=s.replace("const label=document.createElement('label');label.textContent='更换此海报';", "const label=document.createElement('div');label.textContent='更换此海报（直接选择文件）';")
s=s.replace("const files=[...(add.files||[])];add.value='';", "const files=[...(add.files||[])];console.log('[BD海报] 选了',files.length,'张',files.map(file=>({name:file.name,size:file.size})));add.value='';")
s=s.replace("const file=replacement.files?.[0];replacement.value='';", "const file=replacement.files?.[0];console.log('[BD海报] 更换选了',file?1:0,'张',file?[{name:file.name,size:file.size}]:[]);replacement.value='';")
s=s.replace("function mutate(action)","function mutate(action)")
s=s.replace("log('上传/更新');", "log('存储成功');").replace("console.log('[BD海报] 失败'", "console.log('[BD海报] 存储/上传失败'")
s=s.replace('load();', "load().then(()=>{if(new URL(location.href).searchParams.get('export')==='incremental')doExport(false);});")
p.write_text(s)
p=b/'content.js';s=p.read_text().replace('去插件弹窗上传海报（点击浏览器工具栏的BD话术采集器图标）','点浏览器右上角插件图标上传海报')
s=s.replace("box.innerHTML = `<summary>批量邀请（独立模块，默认关闭）</summary>", "box.className = 'inviteBox';\n    box.open = !!config.inviteOpen;\n    box.addEventListener('toggle',()=>{config.inviteOpen=box.open;saveConfig();});\n    box.innerHTML = `<summary>批量邀请（独立模块）<span class=\"inviteSum\" style=\"font-size:11px;color:#8a8f99\"></span></summary>")
s=s.replace('    ui.chatBox.appendChild(box);', "    ui.bd.insertBefore(box,ui.bd.querySelector('.collectModule'));")
s=s.replace("if (mon) monitor(monInvite);", "if (mon) { q('.inviteSum').textContent=' · '+mon.phase+' '+results.length+'/'+mon.total; monitor(monInvite); }")
s=s.replace("q('.inviteStatus').textContent = `正在${label}：${item.name}`;", "q('.inviteStatus').textContent = `正在${label}：${item.name}`;q('.inviteSum').textContent=' · 运行中 '+results.length+'/'+plan.items.length;")
s=s.replace("mon.phase = limitHit ? '已达每日上限' : runState.inviteStop ? '已停止' : '已完成';", "mon.phase = limitHit ? '已达每日上限' : runState.inviteStop ? '已停止' : '已完成';q('.inviteSum').textContent=' · '+mon.phase+' '+results.length+'/'+plan.items.length;")
s=s.replace("root.querySelector('.batchProgress').textContent =", "root.querySelector('.collectSum').textContent = ' · '+state.phase+' '+done+'/'+state.items.length;\n    root.querySelector('.batchProgress').textContent =")
# Reparent existing nodes, preserving references and handlers; only 3 top-level modules.
a=s.index('    setupBatch(root);',s.index('  function buildPanel'))
z=s.index('    refreshTaskButtons();',a)
s=s[:a]+'''    const oldCollect=q('.collectBox');
    const oldSummary=oldCollect.querySelector('summary');oldSummary.remove();
    oldCollect.replaceWith(...oldCollect.childNodes);
    const collectModule=document.createElement('details');collectModule.className='collectModule collectBox';
    const collectSummary=document.createElement('summary');collectSummary.append(document.createTextNode('批量采集（单人 / 批量）'));
    const collectSum=document.createElement('span');collectSum.className='collectSum';collectSum.style.cssText='font-size:11px;color:#8a8f99';collectSummary.append(collectSum);collectModule.append(collectSummary);
    const replyModule=document.createElement('details');replyModule.className='replyModule';
    const replySummary=document.createElement('summary');replySummary.textContent='推荐回复';replyModule.append(replySummary,ui.replyBox);
    // These operational nodes all belong to collection, including detail pages and translated-page notices.
    collectModule.append(ui.warn,q('.status'),ui.detailBox,ui.chatBox);
    const exportButton=document.createElement('button');exportButton.type='button';exportButton.textContent='增量导出 Excel / JSON';
    exportButton.onclick=async()=>{try{const result=await chrome.runtime.sendMessage({type:'BD_OPEN_EXPORT'});if(!result?.ok)throw new Error(result?.reason||'打开导出失败');}catch(error){toast(error.message);}};
    ui.chatBox.append(exportButton);
    ui.bd.replaceChildren(replyModule,collectModule);
    replyModule.open=config.replyOpen!==false;collectModule.open=!!config.collectOpen;
    replyModule.addEventListener('toggle',()=>{config.replyOpen=replyModule.open;saveConfig();});
    collectModule.addEventListener('toggle',()=>{config.collectOpen=collectModule.open;saveConfig();});
    setupBatch(root);
    setupInvite(root);
''' +s[z:]
# Never hide top-level recommendation/invitation just because detail scanner hides chatBox.
s=s.replace('  .collapsed .chatBox >', '  .collapsed .chatBox >')
# Compact mode is title only; existing class/config toggle retained.
s=s.replace('  .hd .min{cursor:pointer}', '  .hd .min{cursor:pointer}\n  .panel.collapsed .bd{display:none}\n  .bd>details{border-bottom:1px solid #e5e6eb;padding:8px 0}\n  .bd>details>summary{cursor:pointer;font-weight:600;padding:6px}\n  .replyModule .rpHead>b{display:none}')
p.write_text(s)
p=b/'background.js';p.write_text(p.read_text()+'''\nchrome.runtime.onMessage.addListener((msg,sender,reply)=>{if(msg?.type!=='BD_OPEN_EXPORT'||!sender.tab)return;chrome.tabs.create({url:chrome.runtime.getURL('popup.html?export=incremental'),active:true}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;});\n''')

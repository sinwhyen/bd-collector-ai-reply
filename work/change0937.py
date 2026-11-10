from pathlib import Path
import shutil,json
p=Path('outputs/bd-collector-step1-0.9.37');shutil.copytree('outputs/bd-collector-step1-0.9.36',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.37';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'content.js';s=f.read_text();a=s.index('  function renderReply(msg) {')
s=s[:a]+'''  let replyDiagnostic='';
  function ensureReplyModule(expand=false){
    if(!ui?.bd||!ui.replyBox)return null;
    let module=ui.bd.querySelector('.replyModule');
    if(!module){module=document.createElement('details');module.className='replyModule';const summary=document.createElement('summary');summary.textContent='推荐回复';module.append(summary);ui.bd.prepend(module);module.addEventListener('toggle',()=>{config.replyOpen=module.open;void saveConfig();});}
    if(!module.contains(ui.replyBox))module.append(ui.replyBox);
    if(ui.bd.firstElementChild!==module)ui.bd.prepend(module);
    module.hidden=false;module.style.display='';ui.replyBox.hidden=false;ui.replyBox.style.display='';if(expand)module.open=true;
    return module;
  }
  function diagnoseReply(msg){
    try{
      const module=ui?.bd?.querySelector('.replyModule'),last=buffer.filter(m=>m.sender==='creator').at(-1),shop=readShop();
      const data={模块已渲染:!!module&&module.contains(ui.replyBox),当前店铺:shop?.name||replyShop()||'未识别',最后达人消息:last?.text||'',推荐条数:msg?0:rp?.data?.items?.length||0,原因:msg||'',页面面板已隐藏:!!config.panelHidden};
      const signature=JSON.stringify(data);if(signature!==replyDiagnostic){replyDiagnostic=signature;console.log('[BD推荐]',data);}
    }catch(error){console.log('[BD推荐] 诊断失败',error.message);}
  }
'''+s[a:]
s=s.replace("  function renderReply(msg) {\n    const shop", "  function renderReply(msg) {\n    ensureReplyModule();diagnoseReply(msg);\n    const shop")
s=s.replace("      ui.chatBox.style.display = '';\n      ui.replyBox.style.display = '';", "      ensureReplyModule();\n      ui.chatBox.style.display = '';\n      ui.replyBox.style.display = '';")
a=s.index("      if (!s.containerSel) return setStatus(");b=s.index('      card = readCard();',a)
s=s[:a]+'''      // Recommendations must not depend on the now-collapsed manual collection selector.
      const autoContainer=document.querySelector('[class*="chatRoom-"] .chatd-scrollView-content')||document.querySelector('[class*="chatRoom-"] .chatd-scrollView');
      const chosen=s.containerSel?findBy(s.containerSel,s.containerSig):null;
      const c=(runState.singleRunning?autoContainer:chosen)||autoContainer;
      if(!c){rp=null;renderReply('请先打开达人聊天，等待消息加载');return setStatus('当前页面没找到消息区域，可打开聊天或在当前对话采集中重新选择');}
'''+s[b:]
s=s.replace("function applyPanelHidden() { if (host) host.style.setProperty('display', config.panelHidden ? 'none' : '', 'important'); }", "function applyPanelHidden() { if (host) host.style.setProperty('display', config.panelHidden ? 'none' : '', 'important');ui?.panel?.classList.toggle('collapsed',!!config.collapsed);if(!config.panelHidden)ensureReplyModule(config.replyOpen!==false); }")
s=s.replace("  .collapsed .bd > :not(.chatBox){display:none}", "  /* Collapsed body is handled by .panel.collapsed .bd; module reparenting must not hide replyModule. */")
s=s.replace("legacyCollect.style.display=show?'':'none';exportButton", "legacyCollect.style.display=show?'':'none';ensureReplyModule();exportButton")
s=s.replace("    ui.bd.replaceChildren(replyModule,collectModule);", "    ui.bd.replaceChildren(replyModule,collectModule);ensureReplyModule(config.replyOpen!==false);")
s=s.replace("    buildPanel();\n    void refreshUpdateInfo", "    if(config.replyUiVersion!=='0.9.37'){config.replyUiVersion='0.9.37';config.replyOpen=true;config.collapsed=false;config.currentCollectOpen=false;await saveConfig();}\n    buildPanel();\n    renderReply('请打开达人聊天，等待推荐');\n    void refreshUpdateInfo")
f.write_text(s)
f=p/'popup.html';s=f.read_text().replace('<label><input type="checkbox" id="panelVisible">', '<div id="panelHiddenNotice" hidden style="background:#fff7e6;padding:8px;margin:8px 0">页面面板已隐藏 <button id="showPanel" type="button">显示面板</button></div>\n  <label><input type="checkbox" id="panelVisible">');f.write_text(s)
f=p/'popup.js';s=f.read_text().replace("  $('#panelVisible').checked = !cfg.panelHidden;", "  $('#panelVisible').checked = !cfg.panelHidden;$('#panelHiddenNotice').hidden=!cfg.panelHidden;")
s += '''\n$('#showPanel').onclick=async()=>{const cfg=(await get('config'))||{};cfg.panelHidden=false;cfg.collapsed=false;cfg.replyOpen=true;await set('config',cfg);$('#panelVisible').checked=true;$('#panelHiddenNotice').hidden=true;};
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.config){const cfg=changes.config.newValue||{};$('#panelHiddenNotice').hidden=!cfg.panelHidden;$('#panelVisible').checked=!cfg.panelHidden;}});
'''
f.write_text(s)

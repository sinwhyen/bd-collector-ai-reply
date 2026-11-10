from pathlib import Path
import shutil,json
p=Path('outputs/bd-collector-step1-0.9.30');shutil.copytree('outputs/bd-collector-step1-0.9.29',p)
m=json.loads((p/'manifest.json').read_text());m['version']='0.9.30';m['permissions']+=['sidePanel','tabs'];m['side_panel']={'default_path':'sidepanel.html'};m['action'].pop('default_popup',None);(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'background.js';f.write_text(f.read_text()+"\nchrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true}).catch(console.warn);\n")
f=p/'content.js';s=f.read_text();needle="    q('.inviteConfirm').onclick=()=>startBatch();";s=s.replace(needle,'''    let published='',remoteStarting=false;
    const pageId=crypto.randomUUID();
    async function publishInvite(){
      if(!contextAlive())return;
      const state=getBatchState();state.pageId=pageId;state.url=location.href;
      const text=JSON.stringify(state);if(text===published)return;published=text;
      try{await chrome.runtime.sendMessage({type:'BD_INVITE_PUBLISH',state});}catch(_){}
    }
    const publishTimer=setInterval(()=>{void publishInvite();},1000);contextTimers.add(publishTimer);
    chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
      if(msg?.type!=='BD_INVITE_CONTROL'||sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('')))return;
      const answer=async()=>{
        if(msg.pageId&&msg.pageId!==pageId)throw new Error('执行页已断开，请刷新侧边栏');
        if(!/\\/seller\\/im(?:[/?#]|$)/.test(location.href))throw new Error('请先打开 TikTok 后台聊天页');
        if(msg.action==='get')return {...getBatchState(),pageId};
        if(msg.action==='set'){setBatchConfig(msg.value);await publishInvite();return {...getBatchState(),pageId};}
        if(msg.action==='preview'){await inviteController.prepareBatch();await publishInvite();return {...getBatchState(),pageId};}
        if(msg.action==='stop'){await stopBatch();await publishInvite();return {...getBatchState(),pageId};}
        if(msg.action==='start'){
          if(remoteStarting||runState.inviteRunning)throw new Error('已有任务在运行');
          remoteStarting=true;
          void startBatch().catch(error=>{q('.inviteStatus').textContent=error.message;}).finally(()=>{remoteStarting=false;void publishInvite();});
          return {...getBatchState(),pageId};
        }
        throw new Error('未知邀请指令');
      };answer().then(state=>reply({ok:true,state})).catch(error=>reply({ok:false,reason:error.message}));return true;
    });
'''+needle)
# Mirror settings changed on the page as well as changes made through the console.
s=s.replace("if(changes.config?.newValue?.messages&&!runState.inviteRunning){config.messages=structuredClone(changes.config.newValue.messages);renderSteps();invalidate();}","if(changes.config?.newValue?.messages&&!runState.inviteRunning){config.messages=structuredClone(changes.config.newValue.messages);renderSteps();invalidate();}")
f.write_text(s)
f=p/'background.js';f.write_text(f.read_text()+'''\nchrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type!=='BD_INVITE_PUBLISH'||!sender.tab)return;
 chrome.storage.local.set({['bdInviteConsole:'+sender.tab.id]:msg.state}).then(()=>reply({ok:true})).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{void chrome.storage.local.remove('bdInviteConsole:'+id);});
''')
(p/'sidepanel.html').write_text('''<!doctype html><html lang="zh"><meta charset="utf-8"><title>批量邀请</title><style>
body{font:13px system-ui;margin:12px;color:#222}label{display:block;margin:8px 0}input,textarea,select{box-sizing:border-box;max-width:100%;padding:6px}textarea,input:not([type=checkbox]){width:100%}button{padding:6px;margin:3px}button:disabled{opacity:.5}.card{border:1px solid #ddd;border-radius:8px;padding:8px;margin:8px 0}img{max-width:100%;height:90px;object-fit:contain}pre{white-space:pre-wrap;overflow-wrap:anywhere}#error{color:#b42318;white-space:pre-wrap}.row{display:flex;align-items:center;gap:5px}.row textarea{flex:1}#preview{background:#f5f5f5}
</style><h2>批量邀请 <span id="version"></span></h2><div id="binding">正在查找执行页…</div><div id="error" role="status"></div>
<fieldset id="settings" disabled><label>名单<textarea id="names" rows="4"></textarea></label><div class="row"><b>消息列表</b><button id="add">新增消息</button></div><div id="messages"></div>
<label>活动标识<input id="campaign"></label><label>最短间隔（秒）<input id="min" type="number" min="1"></label><label>最长间隔（秒）<input id="max" type="number" min="1"></label><label>单批上限<input id="batchLimit" type="number" min="1"></label><label>每日上限<input id="dailyLimit" type="number" min="1"></label><label><input id="dry" type="checkbox">试运行（不发送）</label><label><input id="skipReplied" type="checkbox">跳过已回复的达人</label></fieldset>
<button id="prepare" disabled>保存并生成预览</button><button id="start" disabled>开始执行</button><button id="stop" disabled>立即停止</button><pre id="preview"></pre><div id="progress"></div><pre id="results"></pre><button id="copyFailed">复制失败名单</button><button id="copyReplied">复制已回复名单</button><button id="backup">打开备用插件弹窗 / 导出</button><p>执行仍在 TikTok 页面完成。正式发送时请确认该页面弹出的确认框。每个任务请单独开窗口并保持可见。</p>
<script src="batch-messages.js"></script><script src="sidepanel.js"></script></html>''')

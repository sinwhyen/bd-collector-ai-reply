from pathlib import Path
import shutil,json,zipfile,subprocess
b=Path('outputs');p=b/'bd-collector-step1-0.9.42';s=b/'BD监控-0.9.42';shutil.copytree(b/'bd-collector-step1-0.9.41',p);shutil.copytree(b/'BD监控-0.9.41',s,ignore=shutil.ignore_patterns('node_modules','.env','updates','ai-log.json','ai-events.json','ai-quota.json','monitor-data.json'));(s/'updates').mkdir()
m=json.loads((p/'manifest.json').read_text());m['version']='0.9.42';(p/'manifest.json').write_text(json.dumps(m,ensure_ascii=False,indent=2))
f=p/'content.js';t=f.read_text();pos=t.index('  function aiAliases()');t=t[:pos]+'''  chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
    if(msg?.type!=='BD_REPLY_CONSOLE'||sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL('')))return;
    (async()=>{
      if(!ui?.replyBox)throw Error('请先打开聊天页面');
      if(msg.action==='rethink')await generateAI(true);
      if(msg.action==='language'){const select=ui.replyBox.querySelector('.rpLanguage');select.value=msg.value==='en'?'en':'local';select.dispatchEvent(new Event('change',{bubbles:true}));}
      if(msg.action==='fill'){if(runState.inviteRunning||runState.batchRunning||runState.singleRunning)throw Error('自动任务运行中，暂停填入');const cards=msg.ai?aiView.cards:rp?.data?.items||[];const card=cards[msg.index];if(!card||msg.signature!==curCardKey+'|'+rp?.sig)throw Error('会话或推荐已变化，请刷新推荐');if(msg.ai&&aiView.handoff)throw Error('请转人工核实');await useReply(msg.ai?{...card,id:card.cardId,text:card.local,th:card.local,ai:true}:card,'fill',replyLanguage(rp?.shop||replyShop()));}
      return {ok:true,signature:curCardKey+'|'+rp?.sig,shop:BDC_REPLY.SHOPS[replyShop()]?.label||'未识别店铺',language:replyLanguage(replyShop()),reason:ui.rpReason?.textContent||'',status:ui.replyBox.querySelector('.aiReplyStatus')?.textContent||'',handoff:aiView.handoff?aiView.reason:'',cards:[...(rp?.data?.items||[]).map((e,index)=>({index,ai:false,local:e.text||e.th,en:e.en,zh:e.zh})),...aiView.cards.map((e,index)=>({index,ai:true,local:e.local,en:e.en,zh:e.zh}))]};
    })().then(reply).catch(e=>reply({ok:false,reason:e.message}));return true;
  });
''' +t[pos:];f.write_text(t)
f=p/'sidepanel.html';t=f.read_text().replace('<button id="tabCollect">批量采集</button>','<button id="tabCollect">批量采集</button><button id="tabReply">推荐回复</button>');t=t.replace('<script src="image-codec.js">','<section id="replySection" hidden><b id="replyShop"></b><label>填入语言<select id="replyLanguage"><option value="local">本地语</option><option value="en">英文</option></select></label><button id="replyRefresh">刷新推荐</button><button id="replyAI">AI 再想想</button><p id="replyStatus" role="status"></p><div id="replyCards"></div><p>与执行页当前聊天同步；填入后请自行检查，不自动发送。</p></section><script src="reply-console.js"></script><script src="image-codec.js">');f.write_text(t)
(p/'reply-console.js').write_text('''document.addEventListener('DOMContentLoaded',()=>{
 const el=id=>document.getElementById(id);let current=null,inflight=false;
 async function refresh(action='get',extra={}){if(inflight)return;inflight=true;try{const tabs=await chrome.tabs.query({currentWindow:true});const tab=tabs.find(t=>/\\/seller\\/im/.test(t.url||'')&&/tiktok/.test(t.url||''));if(!tab)throw Error('请先打开当前窗口的TikTok聊天页');const r=await chrome.tabs.sendMessage(tab.id,{type:'BD_REPLY_CONSOLE',action,...extra});if(!r?.ok)throw Error(r?.reason||'执行页未响应，请刷新TikTok页');current=r;el('replyShop').textContent=r.shop;el('replyLanguage').value=r.language;el('replyStatus').textContent=[r.status,r.handoff?'建议转人工：'+r.handoff:r.reason].filter(Boolean).join(' · ');el('replyCards').replaceChildren();for(const card of r.cards){const box=document.createElement('div');box.className='card';const text=document.createElement('div');text.style.whiteSpace='pre-wrap';text.textContent=(card.ai?'AI · ':'')+(r.language==='en'?card.en||card.local:card.local);const zh=document.createElement('small');zh.textContent=card.zh;const fill=document.createElement('button');fill.textContent='填入';fill.disabled=!!r.handoff&&card.ai;fill.onclick=()=>refresh('fill',{index:card.index,ai:card.ai,signature:r.signature});box.append(text,zh,fill);el('replyCards').append(box);}}catch(e){el('replyStatus').textContent=e.message;}finally{inflight=false;}}
 el('tabReply').onclick=()=>{el('inviteSection').hidden=true;el('collectSection').hidden=true;el('replySection').hidden=false;void refresh();};for(const id of ['tabInvite','tabCollect'])el(id).addEventListener('click',()=>{el('replySection').hidden=true;});el('replyRefresh').onclick=()=>refresh();el('replyAI').onclick=()=>{el('replyStatus').textContent='AI 思考中…';void refresh('rethink');};el('replyLanguage').onchange=()=>refresh('language',{value:el('replyLanguage').value});setInterval(()=>{if(!el('replySection').hidden)void refresh();},2000);
});
''')
for f in list(p.glob('*.js'))+list(s.glob('*.js')):subprocess.run(['node','--check',str(f)],capture_output=True,check=True)
for name in ['.env','node_modules']:
 source=b/'BD监控-0.9.41'/name
 if source.exists():
  if name=='.env':shutil.copy2(source,s/name);(s/name).chmod(0o600)
  else:(s/name).symlink_to(source.resolve(),target_is_directory=True)
msg='''\n\n0.9.42：侧边栏新增“推荐回复”第三标签，读取当前执行页规则/AI卡片，语言切换、重新生成、填入均调用页面原接口，不自动发送。页面推荐仍保留。已查实Mac仍运行0.9.39服务器，需要Ctrl+C后在BD监控-0.9.42目录运行node bd-monitor-server.js。本地配置已复用，ZIP不含.env。新增侧边栏仅通过消息读取当前会话，旧页面请刷新。JS语法通过；真实Chrome侧边栏和API仍需更新后验收。\n'''
with(p/'使用说明.md').open('a')as f:f.write(msg)
(s/'0.9.42说明.md').write_text(msg)
def pack(folder,target):
 with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED)as z:
  for f in sorted(folder.rglob('*')):
   if f.is_symlink()or'node_modules'in f.parts:continue
   if f.is_file()and f.name not in {'.env','ai-log.json','ai-events.json','ai-quota.json','monitor-data.json'}:z.write(f,f.relative_to(folder.parent))
 with zipfile.ZipFile(target)as z:assert z.testzip()is None
pack(p,b/'bd-collector-step1-0.9.42.zip');pack(s,b/'BD局域网升级包-0.9.42.zip');print('Packaged .42; JS syntax passed; real UI pending.')

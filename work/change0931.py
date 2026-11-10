from pathlib import Path
import shutil,json
p=Path('outputs/bd-collector-step1-0.9.31');shutil.copytree('outputs/bd-collector-step1-0.9.30',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.31';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
f=p/'batch-messages.js';s=f.read_text().replace("return {type:'poster',label,posterData:structuredClone(image(m,posters))}","return {type:'poster',label,imageKey:image(m,posters)?.key||m.imageKey,posterData:structuredClone(image(m,posters))}");f.write_text(s)
f=p/'sidepanel.js';s=f.read_text().replace("all.push({key,dataUrl,name:file.name,type:file.type,size:file.size});await chrome.storage.local.set({bdInvitePosters:all});", "const encoded={key,dataUrl,name:file.name,type:file.type,size:file.size};all.push(encoded);const images=(await chrome.storage.local.get('bdInviteImages')).bdInviteImages||{};images[key]=encoded;await chrome.storage.local.set({bdInvitePosters:all,bdInviteImages:images});")
s=s.replace("$('stop').onclick=", "$('force').onclick=()=>control('forceStop').then(receive).catch(fail);\n$('stop').onclick=")
s=s.replace("$('stop').disabled=off||!state?.running;","$('stop').disabled=off||!state?.running;$('force').disabled=!tabId||disconnected;")
s=s.replace("let lastRevision=0;","let expanded=false;\nlet lastRevision=0;")
a=s.index(" $('preview').textContent=next.plan?");z=s.index("\n if(!dirty",a)
s=s[:a]+" renderPreview(next);"+s[z:]
s += '''\nfunction renderPreview(next=state){const plan=next?.plan;if(!plan){$('preview').textContent='';return;}const sequence=plan.items[0]?.steps.map(s=>s.label).join(' → ')||'';const summary=`共 ${plan.items.length} 人，每人 ${plan.items[0]?.steps.length||0} 条消息\\n${sequence}`;$('preview').textContent=summary+(expanded?'\\n\\n'+plan.items.map(item=>item.name+'\\n'+item.steps.map(s=>s.type==='text'?s.text:s.label).join('\\n')).join('\\n\\n'):'');$('expand').textContent=expanded?'收起详情':'展开全部';}
$('expand').onclick=()=>{expanded=!expanded;renderPreview();};
'''
s=s.replace("card.className='card';const head=", "card.className='card';const head=")
s=s.replace("head.append(num,type,menu);card.append(head);", "head.append(num,type);const content=document.createElement('div');content.className='messageContent';const operations=document.createElement('div');operations.className='operations';operations.append(menu);card.append(head,content,operations);")
s=s.replace('card.append(row);','content.append(row);').replace('card.append(plus);','content.append(plus);').replace('card.append(input);','content.append(input);').replace('card.append(img);','content.append(img);').replace('card.append(select,file);','content.append(select,file);')
s=s.replace("row.append(area,variable,templates,ai,minus);","row.className='textVersion';const links=document.createElement('div');links.className='textLinks';links.append(variable,templates,ai);row.append(area,links,minus);")
f.write_text(s)
f=p/'sidepanel.html';s=f.read_text().replace('<button id="stop" disabled>立即停止</button>','<button id="stop" disabled>立即停止</button><button id="force" disabled>强制停止</button><button id="expand">展开全部</button>')
s=s.replace('<div id="messages"></div>','<div class="messageColumns"><b>信息类型</b><b>信息内容</b><b>操作</b></div><div id="messages"></div>')
s=s.replace('</style>', '''#preview{height:160px;overflow:auto;box-sizing:border-box;padding:8px}.row>#add{margin-left:auto}.messageColumns,.card{display:grid;grid-template-columns:76px minmax(0,1fr) 36px;gap:6px}.card .row{flex-direction:column;align-items:stretch;min-width:0}.messageContent{min-width:0}.messageContent textarea{width:100%}.operations details{position:relative}.operations details[open]{z-index:5;background:white}.operations button{display:block}.textVersion{display:grid;grid-template-columns:minmax(0,1fr) 95px 24px;gap:3px}.textLinks{display:flex;flex-direction:column;min-width:0}.textLinks button,.textLinks select{color:#d4380d;font-size:11px;border:0;background:white;padding:3px;margin:0;width:100%}.textLinks button:disabled{color:#aaa}@media(max-width:430px){.textVersion{grid-template-columns:minmax(0,1fr) 24px}.textVersion .textLinks{grid-column:1/-1;grid-row:2;flex-direction:row}.textLinks>*{min-width:0;flex:1}.card{padding:5px;gap:3px;grid-template-columns:65px minmax(0,1fr) 32px}}
</style>''');f.write_text(s)
f=p/'content.js';s=f.read_text();a=s.index('  function mainRequest(');s=s[:a]+"  const pendingMain=new Map();let activeInviteStep=null;\n  function abortMain(reason='操作已取消'){for(const cancel of [...pendingMain.values()])cancel(reason);}\n"+s[a:]
s=s.replace("const requestId = crypto.randomUUID();\n      const resultType", "const requestId = crypto.randomUUID();\n      if(activeInviteStep&&!['BD_INVITE_RESET','BD_SHOW_PROFILE','BD_READ_MESSAGES'].includes(type))timeout=Math.max(1,Math.min(timeout,activeInviteStep.deadline-Date.now()));\n      const resultType")
s=s.replace("const cleanup = () => { clearTimeout(timer); window.removeEventListener('message', listener); };", "const cleanup = () => { clearTimeout(timer);pendingMain.delete(requestId); window.removeEventListener('message', listener); };")
s=s.replace("const timer = setTimeout(() => { cleanup(); reject(new Error('主环境响应超时，请确认已重新加载插件和页面')); }, timeout);", "const cancel=reason=>{window.postMessage({type:'BD_ABORT_OPERATION',requestId},location.origin);cleanup();reject(new Error(reason));};\n      const timer = setTimeout(() => cancel(type+' 操作超时'), timeout);pendingMain.set(requestId,cancel);")
s=s.replace('<button class="inviteStop">立即停止</button>', '<button class="inviteStop">立即停止</button><button class="inviteForce">强制停止</button>')
# Populate the keyed image store from old posters once when preparing; execution never searches poster indexes.
s=s.replace("      const names = parseBatch(q('.inviteNames').value).map(row => row.name);\n      const templates", "      const imageStore=(await getLocal('bdInviteImages'))||{};for(const m of config.messages.filter(m=>m.type==='image')){const image=Model.image(m,posters);const key=image?.key||m.imageKey;if(image?.dataUrl&&!imageStore[key])imageStore[key]=structuredClone(image);}await setLocal('bdInviteImages',imageStore);\n      const names = parseBatch(q('.inviteNames').value).map(row => row.name);\n      const templates")
s=s.replace("    async function stopBatch(){", "    async function forceStopBatch(){stopLocalTasks('已强制停止，正在复位');abortMain('任务已强制停止');await taskLease('BD_TASK_RELEASE','批量任务',true);for(let i=0;i<5;i++){try{const result=await mainRequest('BD_INVITE_RESET','',20000);if(result.blocked)throw new Error('仍有弹窗，请手动关闭');q('.inviteStatus').textContent='已强制停止并复位';return getBatchState();}catch(e){if(i===4)throw e;await sleep(200);}}}\n    q('.inviteForce').onclick=()=>forceStopBatch().catch(e=>{q('.inviteStatus').textContent=e.message;});\n    async function stopBatch(){")
s=s.replace("if(msg.action==='stop'){", "if(msg.action==='forceStop'){await forceStopBatch();await publishInvite();return consoleState();}\n        if(msg.action==='stop'){")
s=s.replace("startBatch,stopBatch,convertOldSteps};", "startBatch,stopBatch,forceStopBatch,convertOldSteps};")
# Enclose each actual step in a wall-clock deadline, including confirmation.
needle="          if (step.type === 'poster') {\n            const before"
s=s.replace(needle,"""          const deadline=Date.now()+({text:30000,poster:45000,product:60000}[step.type]||30000);
          activeInviteStep={deadline};let stepTimer;
          const execute=async()=>{
          if (step.type === 'poster') {
            console.log('[BD图片]',item.name,'| 图片步骤入口',i+1,'| key=',step.imageKey);
            const imageStore=(await getLocal('bdInviteImages'))||{},image=imageStore[step.imageKey];
            if(!image?.dataUrl){const reason='图片消息 '+(i+1)+'：读不到图片（key='+step.imageKey+'）';console.log('[BD图片]',reason);steps.push({label,ok:false,reason});return;}
            step.posterData=image;console.log('[BD图片]',item.name,'| 读到图片',image.size||image.dataUrl.length,'字节');
            const before""")
s=s.replace("mainRequest('BD_SEND_PRODUCT', item.name, 120000", "mainRequest('BD_SEND_PRODUCT', item.name, 60000")
needle="          }\n        }\n      } finally {\n        // 用过商品分页"
s=s.replace(needle,"""          }
          };
          try{
            const outcome=await Promise.race([execute(),new Promise((_,reject)=>{stepTimer=setTimeout(()=>{abortMain('步骤总超时');reject(new Error(label+'步骤总超时'));},Math.max(1,deadline-Date.now()));})]);
            if(outcome)return outcome;
          }catch(error){
            steps.push({label,ok:false,reason:error.message});abortMain(error.message);
            await mainRequest('BD_INVITE_RESET',item.name,25000).catch(e=>console.log('[BD复位] 步骤超时复位',e.message));
            return finish(sentAny?'发了一半':'失败',line());
          }finally{clearTimeout(stepTimer);activeInviteStep=null;}
        }
      } finally {
        // 用过商品分页""")
f.write_text(s)

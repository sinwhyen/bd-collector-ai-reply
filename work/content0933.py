from pathlib import Path
p=Path('outputs/bd-collector-step1-0.9.33')
f=p/'content.js';s=f.read_text();needle='    async function runSteps(item, real, campaign) {'
s=s.replace(needle,'''    let watchRunId='',watchContext=null,watchAbortReply=null,watchFailure='',recoveryStart=null;
    const watchSend=(type,extra={})=>chrome.runtime.sendMessage({type,runId:watchRunId,...extra}).catch(e=>console.log('[BD图片] 看门狗通信失败',e.message));
    function beat(stage){if(!watchRunId||!watchContext)return;const message={...watchContext,stage,time:Date.now()};console.log('[BD图片] 阶段心跳',message);void watchSend('BD_WATCH_HEART',message);}
    if(globalThis.BDC_IMAGE)BDC_IMAGE.onPhase=stage=>{if(watchContext?.kind==='poster')beat(stage);};
    window.addEventListener('message',event=>{const m=event.data;if(event.source===window&&event.origin===location.origin&&m?.type==='BD_IMAGE_STAGE'&&pendingMain.has(m.requestId)&&watchContext?.kind==='poster')beat(m.stage);});
    chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
      if(msg?.type!=='BD_WATCH_ABORT'||sender.id!==chrome.runtime.id||msg.runId!==watchRunId)return;
      watchFailure=msg.reason;watchAbortReply=reply;
      if(activeInviteStep){activeInviteStep.cancelled=true;activeInviteStep.forceReject?.(new Error(watchFailure));}
      abortMain(watchFailure);return true;
    });
'''+needle)
s=s.replace("const step = item.steps[i];\n          const label", "const step = item.steps[i];\n          watchContext={name:item.name,number:i+1,kind:step.type};beat('开始');\n          const label")
s=s.replace("console.log('[BD图片]',performance.now(),'| 读图开始'", "beat('读图');console.log('[BD图片]',performance.now(),'| 读图开始'")
needle="            const before = inviteLastMessage();\n            if (real) await record('sending');"
s=s.replace(needle,"""            beat('压缩 / 转 Blob');
            const file=await BDC_IMAGE.prepare(image.dataUrl,image.name,image.type);guardStep();
            const transfer=new DataTransfer();transfer.items.add(file);const fileNode=document.createElement('input');fileNode.type='file';fileNode.hidden=true;fileNode.dataset.bdFileKey=step.imageKey;fileNode.files=transfer.files;document.documentElement.append(fileNode);stepToken.fileNode=fileNode;beat('转 Blob 完成');
            const before = inviteLastMessage();
            if (real) await record('sending');""",1)
s=s.replace("{ dataUrl: image.dataUrl, mime: image.type, fileName: image.name, dry: !real }", "{imageKey:step.imageKey,dry:!real}")
s=s.replace("new Promise((_,reject)=>{stepTimer=setTimeout", "new Promise((_,reject)=>{stepToken.forceReject=reject;stepTimer=setTimeout")
s=s.replace("}finally{stepToken.cancelled=true;clearTimeout(stepTimer);activeInviteStep=null;}","}finally{stepToken.cancelled=true;stepToken.fileNode?.remove();clearTimeout(stepTimer);activeInviteStep=null;}")
s=s.replace('    async function startBatch() {','    async function startBatch(resume = null) {')
s=s.replace("if (!activePlan.dry && !confirm(`将真实发送给 ${activePlan.todo} 个达人，确认？`))", "if (!activePlan.dry && !resume?.approved && !confirm(`将真实发送给 ${activePlan.todo} 个达人，确认？`))")
s=s.replace("runState.inviteStop = false; results = [];", "runState.inviteStop = false; results = structuredClone(resume?.results||[]);")
s=s.replace("      const label = real ? '正式发送'", "      watchRunId=crypto.randomUUID();\n      const label = real ? '正式发送'")
s=s.replace("        for (const item of activePlan.items) {", "        for (const [personIndex,item] of activePlan.items.entries()) {")
s=s.replace("          q('.inviteStatus').textContent = `正在${label}：${item.name}`;", "          watchContext={name:item.name,number:0,kind:'search'};watchFailure='';\n          await watchSend('BD_WATCH_CHECKPOINT',{checkpoint:{plan:structuredClone(activePlan),index:personIndex,results:structuredClone(results),config:getBatchConfig(),shop:cur.shopScope,approved:real||activePlan.dry}});\n          q('.inviteStatus').textContent = `正在${label}：${item.name}`;")
s=s.replace("          } finally {\n            try{\n              const reset=", "          } finally {\n            try{\n              const reset=")
s=s.replace("            render();\n            await setLocal(taskStorageKey(real ? 'bdInviteResults'", "            if(watchFailure){const result=results.findLast(r=>r.name===item.name);if(result&&!result.reason.includes(watchFailure))result.reason+='；'+watchFailure;}\n            render();\n            await setLocal(taskStorageKey(real ? 'bdInviteResults'")
s=s.replace("campaign,shopScope:cur.shopScope, results });\n          }", "campaign,shopScope:cur.shopScope, results });\n            if(watchAbortReply){watchAbortReply({ok:true});watchAbortReply=null;}\n            beat('当前达人结束');\n          }")
s=s.replace("        runState.inviteRunning = false;\n        taskDraining--;", "        await watchSend('BD_WATCH_END');watchContext=null;\n        runState.inviteRunning = false;\n        taskDraining--;",1)
s=s.replace("async function forceStopBatch(){stopLocalTasks", "async function forceStopBatch(){await watchSend('BD_WATCH_END');stopLocalTasks")
# Recovery is only claimed by an identified, ready chat page and matching shop. Resume bypasses only the already-approved confirmation.
needle="    q('.inviteConfirm').onclick=()=>startBatch();"
s=s.replace(needle,'''    async function recoverInvite(){
      const peek=await watchSend('BD_WATCH_PEEK');const rec=peek?.recovery;if(!rec)return;
      await autoWait(()=>!!document.querySelector('[class*="contact-list__ContactListContainer"] input'),15000,'恢复等待聊天页超时');
      if(!BDC_TASK_SCOPE.same(rec.shop,taskShop()))throw new Error('恢复店铺不一致，未自动发送');
      const claimed=await watchSend('BD_WATCH_TAKE',{id:rec.id,shop:taskShop()});if(!claimed?.recovery)return;
      setBatchConfig(rec.config);results=rec.results||[];render();
      if(!rec.plan.items.length){await setLocal(taskStorageKey(rec.config.dry?'bdInviteDryResults':'bdInviteResults',rec.shop),{at:new Date().toISOString(),results});q('.inviteStatus').textContent='已恢复：没有剩余达人';return;}
      plan={...rec.plan,snapshot:snapshot(),todo:rec.plan.items.length};q('.inviteConfirm').dataset.ready='true';refreshTaskButtons();await startBatch(rec);
    }
    void recoverInvite().catch(e=>{q('.inviteStatus').textContent=e.message;console.log('[BD图片] 恢复失败',e.message);});
'''+needle)
f.write_text(s)
f=p/'image-codec.js';s=f.read_text().replace("async function phase(label,fn){const start=", "async function phase(label,fn){g.BDC_IMAGE?.onPhase?.(label);const start=").replace("finally{console.log('[BD图片]',label,'结束'", "finally{g.BDC_IMAGE?.onPhase?.(label+'完成');console.log('[BD图片]',label,'结束'");f.write_text(s)
f=p/'main-world.js';s=f.read_text();s=s.replace("      const file=await dataUrlFile(m.dataUrl,m.fileName,m.mime),before=composerImages().length,histBefore=historyImageCount();", "      const source=[...document.querySelectorAll('input[data-bd-file-key]')].find(el=>el.dataset.bdFileKey===m.imageKey),file=source?.files?.[0];if(!file)throw new Error('图片File读不到（key='+m.imageKey+'）');\n      const before=composerImages().length,histBefore=historyImageCount();")
s=s.replace("  let busy = false;", "  BDC_IMAGE.onPhase=stage=>{if(operationId)window.postMessage({type:'BD_IMAGE_STAGE',requestId:operationId,stage},location.origin);};\n  let busy = false;")
f.write_text(s)
# UI: per-version minus in operations; Add template below every textarea group.
f=p/'sidepanel.js';s=f.read_text();s=s.replace("let expanded=false,lastViewConfig='';", "let expanded=false,lastViewConfig='',watchView=null;")
s=s.replace("row.append(area,minus,links);", "minus.className='versionMinus';minus.title='删除模板 '+(v+1);operations.append(minus);row.append(area,links);")
s=s.replace("plus.textContent='+ 添加版本'", "plus.textContent='+ 添加模板';plus.className='addTemplate'")
s=s.replace("const links=content.children[0]?.querySelector('.textLinks');if(links)links.prepend(plus);", "content.append(plus);")
s=s.replace("$('force').onclick=()=>control('forceStop').then(receive).catch(fail);", "$('force').onclick=async()=>{await chrome.runtime.sendMessage({type:'BD_WATCH_CANCEL',tabId});return control('forceStop').then(receive).catch(fail);};")
s=s.replace("if(area!=='local')return;if(changes['bdInviteConsole:'", "if(area!=='local')return;if(changes['bdInviteWatch:'+tabId]){watchView=changes['bdInviteWatch:'+tabId].newValue;renderWatch();}if(changes['bdInviteConsole:'")
s += '''\nfunction renderWatch(){if(!watchView)return;const elapsed=Math.max(0,Math.floor((Date.now()-watchView.at)/1000));$('watch').textContent=`${watchView.name||''} · 第 ${watchView.number||0} 条 · ${watchView.kind||''} · ${watchView.stage||''} · 已等待 ${elapsed} 秒`+(watchView.reason?'\\n'+watchView.reason:'')+(watchView.mode==='reloading'?'\\n已自动刷新执行页；任务会尝试从下一达人恢复，刷新侧边栏可重新控制':'');}
setInterval(renderWatch,1000);
'''
f.write_text(s)
f=p/'sidepanel.html';s=f.read_text().replace('<div id="progress"></div>','<div id="watch" role="status"></div><div id="progress"></div>');s=s.replace('</style>', '''.versionMinus{display:block!important;width:26px!important;margin:12px 0 72px!important}.addTemplate{display:block;width:100%;padding:10px;background:#f2f3f5;border:1px solid #ccc;border-radius:6px;text-align:center;margin:8px 0}.textVersion{display:block}.textVersion .textLinks{display:flex;flex-wrap:nowrap;gap:4px;white-space:nowrap}.textLinks button,.textLinks select{font-size:10px;min-width:0;padding:2px;flex:1}.textVersion textarea{width:100%;height:72px;resize:none}.textVersion{margin-bottom:8px}.operations .versionMinus{height:26px;padding:0}.operations details{height:26px}.operations details[open]{height:auto}
</style>''');f.write_text(s)

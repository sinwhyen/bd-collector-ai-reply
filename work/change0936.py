from pathlib import Path
import shutil,json
p=Path('outputs/bd-collector-step1-0.9.36');shutil.copytree('outputs/bd-collector-step1-0.9.35',p)
f=p/'manifest.json';m=json.loads(f.read_text());m['version']='0.9.36';f.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
(p/'result-view.js').write_text('''(function(g){'use strict';
const terminal=mode=>['done','cancelled','failed','reloading'].includes(mode);
function normalize(rows){return (rows||[]).map(r=>r.kind==='失败'&&/已停止[，,]?还没开始发送|已停止[，,]?尚未执行/.test(r.reason||'')?{...r,kind:'未执行'}:r);}
function summary(rows,total){const result=normalize(rows),count=kind=>result.filter(r=>r.kind===kind).length;return `成功 ${count('成功')} · 失败 ${result.filter(r=>['失败','发了一半','部分成功'].includes(r.kind)).length} · 跳过 ${count('跳过')} · 未执行 ${Math.max(count('未执行'),Number(total||0)-result.filter(r=>r.kind!=='未执行').length)}`;}
const failures=rows=>normalize(rows).filter(r=>['失败','发了一半','部分成功'].includes(r.kind));
const duration=(start,end)=>{const a=typeof start==='number'?start:Date.parse(start),b=typeof end==='number'?end:Date.parse(end);if(!Number.isFinite(a)||!Number.isFinite(b))return '';const seconds=Math.max(0,Math.floor((b-a)/1000));return Math.floor(seconds/60)+' 分 '+seconds%60+' 秒';};
g.BDC_RESULT_VIEW={terminal,normalize,summary,failures,duration};
})(globalThis);
''')
f=p/'content.js';s=f.read_text();s=s.replace("let plan = null, results = [], previewError = '';", "let plan = null, results = [], previewError = '',inviteAttemptedCurrent=false;")
s=s.replace("checkStep();res = await mainRequest('BD_INVITE_SEND'", "checkStep();inviteAttemptedCurrent=true;res = await mainRequest('BD_INVITE_SEND'")
s=s.replace("const stepRequest=(...args)=>{guardStep();return mainRequest(...args);};", "const stepRequest=(...args)=>{guardStep();if(real&&['BD_SEND_IMAGE','BD_SEND_PRODUCT'].includes(args[0]))inviteAttemptedCurrent=true;return mainRequest(...args);};")
s=s.replace("return finish('失败', '已停止，还没开始发送')", "return finish('未执行', '已停止，还没开始发送')")
s=s.replace("          let acted = false;", "          let acted = false;inviteAttemptedCurrent=false;")
s=s.replace("            results.push({...item,...outcome});", "            if(runState.inviteStop&&!inviteAttemptedCurrent&&!outcome.stepResults?.some(step=>step.sent)){outcome.kind='未执行';outcome.reason='已停止，还没开始发送';}\n            results.push({...item,...outcome});")
s=s.replace("results.push({ ...item, kind:'失败', reason:/聊天输入框不可用", "results.push({ ...item, kind:runState.inviteStop&&!inviteAttemptedCurrent?'未执行':'失败', reason:runState.inviteStop&&!inviteAttemptedCurrent?'已停止，还没开始发送':/聊天输入框不可用")
s=s.replace("        q('.inviteStatus').textContent = limitHit ?", "        if(runState.inviteStop){for(const item of activePlan.items)if(!results.some(r=>r.name===item.name))results.push({...item,kind:'未执行',reason:'已停止，尚未执行'});render();await setLocal(taskStorageKey(real?'bdInviteResults':'bdInviteDryResults',cur.shopScope),{at:new Date().toISOString(),campaign,shopScope:cur.shopScope,results});}\n        q('.inviteStatus').textContent = limitHit ?")
s=s.replace("await watchSend('BD_WATCH_END');watchContext=null;", "mon.endedAt=new Date().toISOString();if(mon.phase==='运行中'||mon.phase==='间隔等待')mon.phase='出错停止';await watchSend('BD_WATCH_END',{finalStatus:mon.phase,endedAt:Date.now(),startedAt:Date.parse(mon.startedAt)});watchContext=null;")
s=s.replace("async function forceStopBatch(){await watchSend('BD_WATCH_END');", "async function forceStopBatch(){await watchSend('BD_WATCH_END',{finalStatus:'已强制停止',endedAt:Date.now()});")
s=s.replace("plan,results,status:q('.inviteStatus')", "plan,results,startedAt:mon?.startedAt||null,endedAt:mon?.endedAt||null,phase:mon?.phase||'',total:mon?.total||plan?.items.length||results.length,status:q('.inviteStatus')")
s=s.replace("results.filter(r => r.kind!=='成功')", "results.filter(r => ['失败','发了一半','部分成功'].includes(r.kind))")
f.write_text(s)
f=p/'invite-watchdog.js';s=f.read_text();s=s.replace("old.mode=msg.type==='BD_WATCH_CANCEL'?'cancelled':'done';old.stage=msg.type==='BD_WATCH_CANCEL'?'任务已取消':'任务已结束';old.at=Date.now();", "old.mode=msg.type==='BD_WATCH_CANCEL'?'cancelled':/出错|失败/.test(msg.finalStatus||'')?'failed':'done';old.stage=msg.type==='BD_WATCH_CANCEL'?'已停止':msg.finalStatus||'任务已结束';old.endedAt=Date.now();old.startedAt=old.startedAt||msg.startedAt;old.at=old.endedAt;")
s=s.replace("const s={documentId:sender.documentId||'',runId:msg.runId", "const s={startedAt:old?.runId===msg.runId?old.startedAt||Date.now():Date.now(),documentId:sender.documentId||'',runId:msg.runId")
f.write_text(s)
f=p/'sidepanel.html';s=f.read_text().replace('<pre id="results"></pre>', '<div class="resultHead"><b id="resultSummary">成功 0 · 失败 0 · 跳过 0 · 未执行 0</b><button id="expandResults">展开全部</button></div><pre id="results" class="resultBox"></pre>')
s=s.replace('<pre id="collectResults"></pre>', '<div class="resultHead"><b id="collectSummary"></b><button id="expandCollectResults">展开全部</button></div><pre id="collectResults" class="resultBox"></pre>')
s=s.replace('<script src="sidepanel.js">','<script src="result-view.js"></script><script src="sidepanel.js">')
s=s.replace('</style>', '''#preview{height:auto;min-height:0;max-height:160px;overflow:auto}.resultHead{display:flex;justify-content:space-between;align-items:center;gap:6px}.resultHead b{font-size:12px}.resultBox{height:160px;overflow:auto;box-sizing:border-box;border:1px solid #ddd;border-radius:6px;padding:8px;margin-top:0}.resultBox.expanded{height:auto;max-height:none;overflow:visible}.card>.row,.card>.operations,.card>.messageContent{width:100%;min-width:0;box-sizing:border-box}.card>.row select,.messageContent textarea,.messageContent>input,.messageContent>select{width:100%;min-width:0;max-width:100%;box-sizing:border-box}.card>.operations{align-self:stretch}
</style>''');f.write_text(s)
f=p/'sidepanel.js';s=f.read_text();s=s.replace("$('results').textContent=(next.results||[]).map(r=>", "$('resultSummary').textContent=BDC_RESULT_VIEW.summary(next.results,next.total||next.plan?.items.length);$('results').textContent=BDC_RESULT_VIEW.normalize(next.results).slice().reverse().map(r=>")
s=s.replace("(state?.results||[]).filter(r=>r.kind!=='成功')", "BDC_RESULT_VIEW.failures(state?.results)")
a=s.index('function renderWatch(){');b=s.index('setInterval(renderWatch,1000);',a)
s=s[:a]+'''let waitTimer=null;
function renderWatch(){
 if(!watchView){$('watch').textContent='';return;}
 const terminal=BDC_RESULT_VIEW.terminal(watchView.mode);
 if(terminal){clearInterval(waitTimer);waitTimer=null;const label=watchView.stage||({'done':'已完成',cancelled:'已停止',failed:'出错停止',reloading:'页面卡死，已自动刷新'})[watchView.mode];const time=BDC_RESULT_VIEW.duration(watchView.startedAt,watchView.endedAt||watchView.at);$('watch').textContent=label+(time?' · 用时 '+time:'');return;}
 if(!waitTimer)waitTimer=setInterval(renderWatch,1000);
 const elapsed=Math.max(0,Math.floor((Date.now()-watchView.at)/1000));$('watch').textContent=`${watchView.name||''} · 第 ${watchView.number||0} 条 · ${({poster:'图片',text:'文字',product:'商品卡',search:'搜索'})[watchView.kind]||watchView.kind||''} · ${watchView.stage||''} · 已等待 ${elapsed} 秒`;
}
$('expandResults').onclick=()=>{const box=$('results');box.classList.toggle('expanded');$('expandResults').textContent=box.classList.contains('expanded')?'收起':'展开全部';};
'''+s[b+len('setInterval(renderWatch,1000);'):]
f.write_text(s)
f=p/'collect-panel.js';s=f.read_text();s=s.replace("$('collectResults').textContent=(next.batch?.items||[]).filter(i=>i.status!=='pending').map(i=>", "const rows=(next.batch?.items||[]).map(i=>({kind:i.status==='success'?'成功':i.status==='failed'?'失败':'未执行'}));$('collectSummary').textContent=BDC_RESULT_VIEW.summary(rows,next.batch?.items.length);$('collectResults').textContent=(next.batch?.items||[]).slice().reverse().map(i=>")
s=s.replace("${i.status==='success'?'成功':'失败'}", "${i.status==='success'?'成功':i.status==='failed'?'失败':'未执行'}")
s=s.replace("$('collectCopy').onclick=", "$('expandCollectResults').onclick=()=>{const box=$('collectResults');box.classList.toggle('expanded');$('expandCollectResults').textContent=box.classList.contains('expanded')?'收起':'展开全部';};\n$('collectCopy').onclick=")
f.write_text(s)

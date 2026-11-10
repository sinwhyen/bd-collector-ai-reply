from pathlib import Path
import shutil,json
W=Path.cwd();P=W/'outputs/bd-collector-step1-0.9.52'
if not P.exists():shutil.copytree(W/'outputs/bd-collector-step1-0.9.51',P)
f=P/'manifest.json';v=json.loads(f.read_text());v['version']='0.9.52';f.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
f=P/'background.js';t=f.read_text().replace("importScripts('task-scope.js','update-utils.js');","importScripts('task-scope.js','update-utils.js','monitor-connection.js');")
a=t.index('async function monitorTest(url, token) {');b=t.index('\nchrome.runtime.onMessage.addListener',a)
t=t[:a]+'''async function monitorTest(url, token) {
  const result=await BDC_MONITOR_CONNECTION.test(url,token,{fetcher:fetch});
  console.log('[BD监控]',{code:result.code||'OK',endpoint:result.endpoint||'',httpStatus:result.httpStatus||null,monitor:result.ok?'healthy':'failed',gateway:'not_probed',modelAuth:'not_probed'});
  return result;
}
'''+t[b:];f.write_text(t)
f=P/'popup.js';t=f.read_text().replace("noteTimer = setTimeout(() => ($('#msg').textContent = ''), ms);", "if(ms>0)noteTimer = setTimeout(() => ($('#msg').textContent = ''), ms);")
t=t.replace("if (err || !r) return note('连接失败：' + (err ? err.message : '没有响应'), 8000);", "if (err || !r) return note('连接失败：扩展后台未响应，请重新加载插件后再测试。',0);")
t=t.replace("note(r.ok ? `已连上监控（看板上现有 ${r.tasks} 个任务）。记得点「保存设置」` : '连接失败：' + r.reason, 8000);", "const detail=r.ok?['已连上监控（'+r.tasks+' 个任务）',r.endpoint,r.runtimeVersion?'服务版本 '+r.runtimeVersion:'旧服务未自报版本',r.normalized?'已将接口网址规范为服务器根地址，请保存设置':'请点保存设置','AI网关：未探测；模型鉴权：未验证',r.manualStatus||'手册状态：未读取'].join('\\n'):'连接失败：'+r.reason;if(r.ok&&r.base)$('#monitorUrl').value=r.base;note(detail,0);$('#msg').style.whiteSpace='pre-wrap';$('#msg').style.overflowWrap='anywhere';$('#msg').style.color=r.ok?'#087f23':'#c62828';")
f.write_text(t)

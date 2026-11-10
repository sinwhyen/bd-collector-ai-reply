from pathlib import Path
p=Path('outputs/bd-collector-step1-0.9.58')
f=p/'content.js';t=f.read_text().replace("CONTENT_BUILD='0.9.57-repair-20261105'", "CONTENT_BUILD='0.9.58-qualification-20261105'").replace("version:'0.9.57',contentBuild", "version:'0.9.58',contentBuild").replace("'v0.9.57 · '","'v0.9.58 · '")
# Stop retained debug pages; forward only redacted local section diagnostics to the IM console.
t=t.replace("if(m?.type==='BD_DETAIL_QUAL_TICK'", "if(m?.type==='BD_DETAIL_QUAL_STOP'){qualificationReaderStopped=true;reply({ok:true});return;}if(m?.type==='BD_QUAL_DIAGNOSTIC'){console.log('[BD资质]',{阶段:'区块诊断（来自详情页）',方式:m.method,耗时Ms:m.elapsedMs,...m.diagnostic});reply({ok:true});return;}if(m?.type==='BD_DETAIL_QUAL_TICK'",1)
t=t.replace("let managedDetailTask=null,", "let qualificationReaderStopped=false;\n  let managedDetailTask=null,",1)
# Existing normal detail collector shares the improved block parser; qualifying never depends on header identity.
t=t.replace("  function readEcomVideos() {", "  function readEcomVideos() {\n    const scoped=globalThis.BDC_QUAL_DOM?.scan(document,{exclude:host});if(scoped?.values.videoViews.length)return scoped.values.videoViews.map(views=>({views:String(views),likes:'',date:'',title:''}));",1)
t=t.replace("    const head = readHeader();\n    if (!head || !head.name) return null;", "    const head = readHeader()||(managedDetailTask?.purpose==='qualification'?{name:new URL(location.href).searchParams.get('cname')||'',category:'',followers:''}:null);\n    if (!head || !head.name) return null;",1)
t=t.replace("    return { qualificationSections:scoped, ...head,", "    const blockSnapshot=globalThis.BDC_QUAL_DOM?.scan(document,{exclude:host});\n    return { qualificationValues:blockSnapshot?.values||null,qualificationSections:scoped, ...head,",1)
t=t.replace("function qualificationNumbers(d){const secs=", "function qualificationNumbers(d){if(d.qualificationValues)return BDC_QUALIFICATION.sanitize(d.qualificationValues);const secs=",1)
t=t.replace("async function detailScan(){if(!ui||detailScanBusy)return;", "async function detailScan(){if(!ui||detailScanBusy||qualificationReaderStopped)return;")
t=t.replace("    const d = readDetail();\n    if (!d)", "    if(managedDetailTask?.purpose==='qualification'){await collectQualificationPage();return;}\n    const d = readDetail();\n    if (!d)",1)
a=t.index("    if(managedDetailTask?.purpose==='qualification'&&!qualificationDetailReported){");b=t.index('    const missing = [];',a);t=t[:a]+t[b:]
a=t.index('  // ---------------- 店铺信息',t.index('async function detailScanInner'))
helper='''  async function collectQualificationPage(){
    if(qualificationDetailReported||qualificationReaderStopped)return;qualificationDetailReported=true;
    const cname=new URL(location.href).searchParams.get('cname')||'',start=Date.now();let lastDiagnostic='';
    const diagnostic=state=>{const safe=BDC_QUAL_DIAGNOSTICS.snapshot({url:location.href,title:document.title,readyState:document.readyState,blocks:state.blocks},[cname]),sig=JSON.stringify(safe);if(sig===lastDiagnostic)return;lastDiagnostic=sig;console.log('[BD资质]',{阶段:'区块原文（已脱敏，最多200字）',耗时Ms:Date.now()-start,...safe});void detailMessage({type:'DETAIL_DIAGNOSTIC',cname,diagnostic:safe}).catch(()=>{});};
    try{
      const result=await BDC_QUAL_DOM.collect(document,{exclude:host,deadline:managedDetailTask.deadline-600,alive:()=>contextAlive()&&!qualificationReaderStopped,sleep,diagnostic,progress:async(stage,qualification)=>{if(!qualificationReaderStopped)await detailMessage({type:'DETAIL_PROGRESS',cname,stage,qualification});}});
      if(qualificationReaderStopped)return;
      // Reuse the existing readDetail/saveDetail storage; missing header does not block qualification.
      try{const d=readDetail();if(d)await saveDetail({...d,qualificationValues:result.values},false);}catch{console.log('[BD资质]',{阶段:'普通详情保存未完成，仍返回资质数值'});}
      await detailMessage({type:'DETAIL_SAVED',cname,ok:true,qualification:result.values,stage:'读取完成',reason:result.complete?'':'区块读取完成但部分字段缺失'});
    }catch{if(!qualificationReaderStopped)await detailMessage({type:'DETAIL_SAVED',cname,ok:true,qualification:BDC_QUALIFICATION.sanitize({readerVersion:58}),stage:'读取完成',reason:'区块加载或解析异常'}).catch(()=>{});}
  }

'''
t=t[:a]+helper+t[a:]
t=t.replace("后台加载、最多15秒", "后台加载；必要时回退最小化窗口，最多约30秒")
t=t.replace("d.method==='background_tab'?'后台标签页':'旧版详情缓存'", "d.method==='background_tab'?'后台标签页':d.method==='minimized_window'?'最小化独立窗口':'旧版详情缓存'")
f.write_text(t)
f=p/'ai-background.js';t=f.read_text().replace("AI_CONTENT_BUILD='0.9.57-repair-20261105'", "AI_CONTENT_BUILD='0.9.58-qualification-20261105'").replace("reason:'插件为0.9.57，本地服务为'", "reason:'插件0.9.58需要配套0.9.57服务，本地服务为'");f.write_text(t)
f=p/'reply-console.js';f.write_text(f.read_text().replace('0.9.57-repair-20261105','0.9.58-qualification-20261105'))
f=p/'popup.html';t=f.read_text().replace('<label><input type="checkbox" id="aiEnabled"', '<label><input type="checkbox" id="qualificationDebugKeepPage">资质调试：保留详情页不关闭（查询结束后手动查看）</label>\n  <label><input type="checkbox" id="aiEnabled"');f.write_text(t)
f=p/'popup.js';t=f.read_text().replace("$('#showPageBatch').checked=!!cfg.showPageBatch;", "$('#qualificationDebugKeepPage').checked=cfg.qualificationDebugKeepPage===true;$('#showPageBatch').checked=!!cfg.showPageBatch;").replace("cfg.showPageBatch=$('#showPageBatch').checked;", "cfg.qualificationDebugKeepPage=$('#qualificationDebugKeepPage').checked;cfg.showPageBatch=$('#showPageBatch').checked;");f.write_text(t)

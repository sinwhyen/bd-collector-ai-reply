from pathlib import Path
p=Path('outputs/bd-collector-step1-0.9.57')
f=p/'creator-qualification.js';t=f.read_text().replace("queriedAt:Number.isFinite(v.queriedAt)?v.queriedAt:Date.now()", "queriedAt:Number.isFinite(v.queriedAt)?v.queriedAt:Date.now(),method:['background_tab','api'].includes(v.method)?v.method:'legacy_detail',incomplete:v.incomplete===true")
f.write_text(t)
f=p/'content.js';t=f.read_text();t=t.replace("window.__bdcLoaded = true;","window.__bdcLoaded = true;\n  const CONTENT_BUILD='0.9.57-repair-20261105';\n  console.info('[BD版本]',{runtimeVersion:chrome.runtime.getManifest().version,contentBuild:CONTENT_BUILD});\n  chrome.runtime.onMessage.addListener((m,sender,reply)=>{if(m?.type==='BD_BUILD_PROBE'){reply({ok:true,version:'0.9.57',contentBuild:CONTENT_BUILD});return;}if(m?.type==='BD_DETAIL_QUAL_TICK'&&sender.id===chrome.runtime.id&&/\\/affiliate\\/creator\\/detail$/.test(location.pathname)){void detailScan();reply({ok:true});}});",1)
# Replace disabled capture-release controller with the existing live controller, keeping its cache/focus/batch guards.
a=t.index('  async function qualificationTick(force=false){');b=t.index("  document.addEventListener('focusout'",a)
old=Path('work/qualification-0955/controller.txt').read_text();a2=old.index('  async function qualificationTick(');b2=old.index("  document.addEventListener('focusout'",a2);controller=old[a2:b2]
controller=controller.replace("const done=await acquireDetail", "console.log('[BD资质]',{方式:'后台标签页',阶段:'开始独立查询',耗时Ms:0});\n      const done=await acquireDetail")
controller=controller.replace("stage1Preview=null;", "// Do not invalidate an in-flight AI request or its preview. The next preview reads the new cached qualification.")
controller=controller.replace("console.warn('[BD资质]',qualificationError)","console.log('[BD资质]',{方式:'后台标签页',阶段:'查询失败（不影响AI）',原因:qualificationError,耗时Ms:Date.now()-qualificationAttemptAt})")
t=t[:a]+controller+t[b:]
t=t.replace("function renderQualification(){const header=ui?.replyBox?.querySelector('.aiReplyHeader');if(header){const box=BDC_QUALIFICATION.view(header,qualificationView(),()=>{});box.querySelector('button').disabled=true;box.querySelector('button').title='本版仅接口抓取，自动查询待第二步适配后启用';}}", "function renderQualification(){const header=ui?.replyBox?.querySelector('.aiReplyHeader');if(header)BDC_QUALIFICATION.view(header,qualificationView(),()=>void qualificationTick(true));}")
t=t.replace("qualification:{...qualificationView(),busy:true},safety:","qualification:qualificationView(),safety:")
t=t.replace("最长约30秒", "后台加载、最多15秒")
t=t.replace("'查询时间：'+new Date(d.queriedAt).toLocaleString()", "'查询时间：'+new Date(d.queriedAt).toLocaleString(),'读取方式：'+(d.method==='api'?'接口':d.method==='background_tab'?'后台标签页':'旧版详情缓存')+(d.incomplete?'（时间内未读全，缺字段需人工判断）':'')")
t=t.replace("stage1Preview=null;renderQualification();", "renderQualification();") # storage updates must not cancel AI ticket
# remove disconnected askAI and opener stub; retain explicit UI guidance instead of a runnable fake AI function
start=t.index("  async function askAI(){");end=t.index('\n',start);t=t[:start]+t[end:]
a=t.index('  async function chooseAIOpener(');b=t.index('  function trackReplies(',a);t=t[:a]+t[b:]
# Existing batch template button has an unavailable old opener; keep it informative, not a fake model call.
t=t.replace("ai.textContent='AI话术';ai.disabled=runState.inviteRunning||config.aiEnabled===false;ai.onclick=()=>chooseAIOpener(choices,text=>{", "ai.textContent='AI话术（请到推荐回复）';ai.disabled=true;ai.title='在当前对话的推荐回复模块手动点AI推荐，再复制到模板';ai.onclick=()=>{return;/* retired opener */const appendVersion=text=>{") if False else t
# Exact short handler inside message editor
import re
t=re.sub(r"ai\.onclick=\(\)=>chooseAIOpener\([^;]+;", "ai.disabled=true;ai.title='请在推荐回复模块手动点AI推荐，再复制到模板';",t) if False else t
oldline=[line for line in t.splitlines() if 'chooseAIOpener(' in line]
for line in oldline:
 # handler is inline between ai.onclick=... and links.append / append: locate exact handler using balanced parens
 a=t.index('ai.onclick=',t.index(line));start=t.index('chooseAIOpener(',a);i=start+len('chooseAIOpener(');depth=1
 while depth:
  if t[i]=='(':depth+=1
  elif t[i]==')':depth-=1
  i+=1
 if t[i]==';':i+=1
 t=t[:a]+"ai.disabled=true;ai.title='请在推荐回复模块手动点AI推荐，再复制到模板';"+t[i:]
t=t.replace("if(msg.action==='aiOpener'){const result=await askAI('opener');if(result?.ok)for(const card of result.replies)void aiEvent({...card,requestId:result.requestId},'shown');return {...consoleState(),ai:result};}","if(msg.action==='aiOpener')throw Error('旧批量AI开场入口已退役；请在推荐回复模块手动点击AI推荐。');")
# Manual route exposes failure rather than silently returning.
t=t.replace("if(!rp||aiView.loading||config.aiEnabled===false||config.killSwitch||runState.inviteRunning||runState.batchRunning||runState.singleRunning)return;", "const blocked=!rp?'当前聊天或店铺尚未就绪，请刷新聊天后重试':aiView.loading?'上一条AI请求仍在执行':config.aiEnabled===false?'设置中的AI推荐已关闭':config.killSwitch?'killSwitch已启用':runState.inviteRunning||runState.batchRunning||runState.singleRunning?'批量任务运行中，请结束后再手动推荐':'';if(blocked){aiView.error=blocked;console.log('[BD AI]',{阶段:'点击被明确阻断',原因:blocked,contentBuild:CONTENT_BUILD});renderAICards();return;}")
t=t.replace("try{const prepared=await prepareStage1Preview();", "try{console.log('[BD AI]',{阶段:'手动点击→读取/脱敏/本地检索',contentBuild:CONTENT_BUILD});const prepared=await prepareStage1Preview();console.log('[BD AI]',{阶段:'本地预览已完成→请求模型',requestId:prepared.requestId});")
t=t.replace("if(!result?.ok)throw Error(aiFailureText(result));aiView=", "if(!result?.ok)throw Error(aiFailureText(result));console.log('[BD AI]',{阶段:'模型已返回→显示卡片',requestId:result.requestId,inputTokens:result.preview?.inputTokens,outputTokens:result.preview?.outputTokens,候选数:result.replies?.length});aiView=")
t=t.replace("catch(e){if(epoch===aiEpoch", "catch(e){console.log('[BD AI]',{阶段:'请求失败',原因:e.message,contentBuild:CONTENT_BUILD});if(epoch===aiEpoch")
# Carry build identity over both real manual messages.
t=t.replace("value:{...aiShopInfo(),conversationToken:","value:{...aiShopInfo(),contentBuild:CONTENT_BUILD,conversationToken:")
t=t.replace("value:{previewId:prepared.previewId,conversationToken:","value:{contentBuild:CONTENT_BUILD,previewId:prepared.previewId,conversationToken:")
t=t.replace("return {ok:true,analysis:aiView.analysis", "return {ok:true,version:'0.9.57',contentBuild:CONTENT_BUILD,analysis:aiView.analysis")
# Qual detail can scan while hidden; do not activate, wait for visibility or rely on rAF.
t=t.replace("if (document.visibilityState !== 'visible') {\n      if(task.purpose==='qualification')return false;", "if (document.visibilityState !== 'visible'&&task.purpose!=='qualification') {")
t=t.replace("if (!contextAlive() || document.hidden) return;", "if (!contextAlive() || (document.hidden&&managedDetailTask?.purpose!=='qualification')) return;")
# Reentrant safety: broker tick and DOM scan share one guarded parser.
t=t.replace("  async function detailScan() {", "  let detailScanBusy=false;\n  async function detailScan(){if(!ui||detailScanBusy)return;detailScanBusy=true;try{return await detailScanInner();}catch{console.log('[BD资质]',{阶段:'解析字段异常',方式:'后台标签页'});}finally{detailScanBusy=false;}}\n  async function detailScanInner() {")
t=t.replace("qualificationDetailReported=false;", "qualificationDetailReported=false,qualificationScrollIndex=0,qualificationScrollAt=0,qualificationAccum=null;")
a=t.index("    if(managedDetailTask?.purpose==='qualification'&&!qualificationDetailReported){");b=t.index('    const missing = [];',a)
t=t[:a]+'''    if(managedDetailTask?.purpose==='qualification'&&!qualificationDetailReported){
      const read=qualificationNumbers(d),old=qualificationAccum||{},values=BDC_QUALIFICATION.sanitize({unitsSold:read.unitsSold??old.unitsSold,fulfillmentRate:read.fulfillmentRate??old.fulfillmentRate,videoViews:read.videoViews.length?read.videoViews:(old.videoViews||[]),periods:{sales:read.periods.sales||old.periods?.sales,cooperation:read.periods.cooperation||old.periods?.cooperation,videos:read.periods.videos||old.periods?.videos},method:'background_tab'});qualificationAccum=values;
      const sig=JSON.stringify({...values,queriedAt:0});if(sig!==qualificationDetailSig){qualificationDetailSig=sig;qualificationDetailChanged=Date.now();}
      const ready=values.unitsSold!==null&&values.fulfillmentRate!==null&&values.videoViews.length>0;
      await detailMessage({type:'DETAIL_PROGRESS',cname:new URL(location.href).searchParams.get('cname'),qualification:values,stage:'解析字段'});
      if((ready&&Date.now()-qualificationDetailChanged>=1000)||Date.now()>=managedDetailTask.deadline-1200){qualificationDetailReported=true;await detailMessage({type:'DETAIL_SAVED',cname:new URL(location.href).searchParams.get('cname'),ok:true,qualification:values,stage:'读取完成',reason:ready?'':'15秒内部分字段未加载'});}
      else if(!ready&&Date.now()-qualificationScrollAt>=1000){qualificationScrollAt=Date.now();const stages=[[/^(销量|sales)$/i,'滚动加载销量'],[/^(合作指标|collaboration metrics|cooperation metrics|collaboration performance)$/i,'滚动加载合作指标'],[/^(电商视频|带货视频|e-?commerce videos?|shoppable videos?|shop videos?|product videos?)$/i,'滚动加载电商视频']];const [heading,stage]=stages[qualificationScrollIndex++%3],block=sectionOfRe(heading,/.*/);if(block)block.scrollIntoView({block:'start',behavior:'auto'});window.dispatchEvent(new Event('scroll'));window.dispatchEvent(new Event('resize'));await detailMessage({type:'DETAIL_PROGRESS',cname:new URL(location.href).searchParams.get('cname'),qualification:values,stage});}
    }
'''+t[b:]
# Correlate the reused broker by job ID; logs are stages and durations, never current chat text.
t=t.replace("    let listener;\n    try {\n      const im = new URL(location.href);", "    let listener,detailJobId;const detailStarted=Date.now();\n    const qualLog=stage=>{if(options.purpose==='qualification')console.log('[BD资质]',{方式:'后台标签页',阶段:stage,耗时Ms:Date.now()-detailStarted});};\n    try {\n      qualLog('验证当前店铺');const im = new URL(location.href);",1)
t=t.replace("await detailMessage({ type: 'EXPECT_DETAIL', cname, shopRegion, shopId, purpose:options.purpose });", "const expected=await detailMessage({ type: 'EXPECT_DETAIL', cname, shopRegion, shopId, purpose:options.purpose });detailJobId=expected.jobId;qualLog('预留后台查询→捕获网址/达人ID');")
t=t.replace("if (msg.type === 'DETAIL_DONE' && msg.cname === cname)", "if (msg.type === 'DETAIL_DONE' && msg.cname === cname && (!detailJobId||msg.jobId===detailJobId))")
t=t.replace("const originalUrl = result.url;", "qualLog('已捕获详情网址/达人ID');const originalUrl = result.url;",1)
t=t.replace("const completion = await done;", "qualLog('后台页已创建→等待加载/解析/滚动');const completion = await done;qualLog('后台页已关闭→取得结果');",1)
f.write_text(t)

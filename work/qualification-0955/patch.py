from pathlib import Path
import json,shutil
r=Path.cwd();p=r/'outputs/bd-collector-step1-0.9.55';s=r/'outputs/BD监控-0.9.55'
f=p/'manifest.json';d=json.loads(f.read_text())
for cs in d['content_scripts']:
 if cs.get('world')!='MAIN' and 'content.js' in cs.get('js',[]):cs['js'].insert(cs['js'].index('content.js'),'creator-qualification.js')
f.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
f=p/'background.js';t=f.read_text();t="importScripts('creator-qualification.js');\n"+t
# Only restore IM focus if user is still on managed detail tab; qualification never steals a different tab.
t=t.replace("await chrome.tabs.update(imId, { active: true });","if(job.purpose!=='qualification'||(await chrome.tabs.get(job.detailTabId).catch(()=>null))?.active) await chrome.tabs.update(imId, { active: true });",1)
t=t.replace("{ type: 'DETAIL_DONE', cname: job.cname, ok, reason }","{ type: 'DETAIL_DONE', cname: job.cname, ok, reason, purpose:job.purpose, qualification:job.qualification||null }")
t=t.replace("'DETAIL_ACTIVATE'].includes","'DETAIL_ACTIVATE','DETAIL_PROGRESS'].includes")
t=t.replace("shopId: entry.shopId }","shopId: entry.shopId, purpose:entry.purpose, started:entry.started }")
t=t.replace("shopId: im.searchParams.get('shop_id') }); return", "shopId: im.searchParams.get('shop_id'), purpose:msg.purpose==='qualification'?'qualification':'collect' }); return")
# additional authoritative batch-lock check for automatic lookup
needle="const job = detailJobs.get(imId);\n      if (!job || job.cname !== cname)"
t=t.replace(needle,"const job = detailJobs.get(imId);\n      if(job?.purpose==='qualification'){const session=await chrome.storage.session.get(['bdTaskOwners','bdTaskOwner']);const owners=Object.values(session.bdTaskOwners||{});if(session.bdTaskOwner)owners.push(session.bdTaskOwner);if(owners.some(o=>Date.now()-(o.updatedAt||o.heartbeatAt||o.at||0)<30000))throw Error('批量任务运行中，延后查询');}\n      if (!job || job.cname !== cname)")
t=t.replace("if (msg.type === 'DETAIL_SAVED') {","if (msg.type === 'DETAIL_SAVED'||msg.type==='DETAIL_PROGRESS') {")
needle="const [id, job] = entry;\n      await finishDetail"
t=t.replace(needle,"""const [id, job] = entry;
      if(job.purpose==='qualification'&&msg.qualification){job.qualification=BDC_QUALIFICATION.sanitize({...msg.qualification,queriedAt:Date.now()});}
      if(msg.type==='DETAIL_PROGRESS')return {ok:true};
      if(job.purpose==='qualification'&&job.qualification&&msg.ok!==false){const {bdCreatorQualifications={}}=await chrome.storage.local.get('bdCreatorQualifications');bdCreatorQualifications[BDC_QUALIFICATION.key(job.shopId,cname)]=job.qualification;await chrome.storage.local.set({bdCreatorQualifications});}
      await finishDetail""")
f.write_text(t)
# content shared acquisition, detail completion
f=p/'content.js';t=f.read_text();t=t.replace("const VAL_RE = /^[^\\d\\s]{0,3}\\s?[\\d.,]+\\s*(万|千|亿|[KkMmBb])?\\s*%?$/;","const VAL_RE = /^[^\\d\\s]{0,3}\\s?[\\d.,]+\\s*(万|千|亿|[KkMmBb])?\\s*%?\\+?$/;")
t=t.replace("const DATE_TOKEN =", "let managedDetailTask=null, qualificationDetailSig='',qualificationDetailChanged=0,qualificationDetailReported=false;\n  const DATE_TOKEN =",1)
# use scoped sections, fallback only retain old general metrics for old collection; qualification never uses generic metrics
needle="return { ...head, incomplete:"
t=t.replace(needle,"""const saleSection=sectionOfRe(/^(销量|sales)$/i,/成交件数|units sold/i), coopSection=sectionOfRe(/^(合作指标|collaboration metrics|cooperation metrics|collaboration performance)$/i,/预计发布率|estimated.*(?:post|publish)|fulfil?lment|post rate/i);
    const scoped = {sales:saleSection?{metrics:pairs(linesOf(saleSection)),period:qualificationPeriod(saleSection)}:null,cooperation:coopSection?{metrics:pairs(linesOf(coopSection)),period:qualificationPeriod(coopSection)}:null};
    return { qualificationSections:scoped, ...head, incomplete:""",1)
t=t.replace("  const pick = (sec, re) => {","""  function qualificationPeriod(root){return root?linesOf(root).find(x=>BDC_QUALIFICATION.sanitize({periods:{sales:x}}).periods.sales)||'':'';}
  function qualificationNumbers(d){const secs=d.qualificationSections||{},videos=sectionOfRe(/^(电商视频|带货视频|e-?commerce videos?|shoppable videos?|shop videos?|product videos?)$/i,DATE_TOKEN);return BDC_QUALIFICATION.sanitize({unitsSold:pick(secs.sales,/成交件数|units sold/i),fulfillmentRate:pick(secs.cooperation,/预计发布率|estimated.*(?:post|publish)|发布率|post rate|fulfil?lment rate/i),videoViews:(d.ecomVideos||[]).map(v=>v.views),periods:{sales:secs.sales?.period||'',cooperation:secs.cooperation?.period||'',videos:qualificationPeriod(videos)}});}
  const pick = (sec, re) => {""",1)
t=t.replace("await detailMessage({ type: 'DETAIL_SAVED', cname, ok: true }).catch", "if(managedDetailTask?.purpose!=='qualification') await detailMessage({ type: 'DETAIL_SAVED', cname, ok: true }).catch",1)
t=t.replace("const task = await detailMessage({ type: 'DETAIL_CONTEXT' });","const task = await detailMessage({ type: 'DETAIL_CONTEXT' });managedDetailTask=task;",1)
# detail scan stable loaded metrics. Existing extraction/save reused.
needle="    const missing = [];\n    if (!pick(d.sales"
t=t.replace(needle,"""    if(managedDetailTask?.purpose==='qualification'&&!qualificationDetailReported){
      const values=qualificationNumbers(d),sig=JSON.stringify({...values,queriedAt:0});if(sig!==qualificationDetailSig){qualificationDetailSig=sig;qualificationDetailChanged=Date.now();await detailMessage({type:'DETAIL_PROGRESS',cname:new URL(location.href).searchParams.get('cname'),qualification:values});}
      const ready=values.unitsSold!==null&&values.fulfillmentRate!==null&&values.videoViews.length>0;
      if((ready&&Date.now()-qualificationDetailChanged>=1200)||Date.now()-managedDetailTask.started>=24000){qualificationDetailReported=true;await detailMessage({type:'DETAIL_SAVED',cname:new URL(location.href).searchParams.get('cname'),ok:true,qualification:values});}
      // Reveal lazy sections through the existing detail page, bounded and yielding to rendering.
      if(!ready&&document.visibilityState==='visible'){const block=sectionOfRe(/^(电商视频|带货视频|e-?commerce videos?|shoppable videos?|shop videos?|product videos?)$/i,/.*/);if(block)block.scrollIntoView({block:'end',behavior:'auto'});}
    }
    const missing = [];
    if (!pick(d.sales""",1)
t=t.replace("async function acquireDetail(status) {\n    const cname = autoTarget;", "async function acquireDetail(status, options={}) {\n    const cname = options.cname||autoTarget;")
t=t.replace("{ type: 'EXPECT_DETAIL', cname, shopRegion, shopId }","{ type: 'EXPECT_DETAIL', cname, shopRegion, shopId, purpose:options.purpose }")
t=t.replace("if (!completion.ok) throw new Error", "if (!completion.ok) throw new Error",1)
t=t.replace("console.log('[BD详情] IM详情已保存且标签页已关闭', cname);\n      return '';","console.log('[BD详情] IM详情已保存且标签页已关闭', cname);\n      return options.purpose==='qualification'?completion:'';")
t=t.replace("return '详情获取失败：' + error.message;","return options.purpose==='qualification'?{ok:false,reason:'详情获取失败：'+error.message}:'详情获取失败：' + error.message;",1)
# UI hook runtime and controller inserted before stage1 preview function
t=t.replace("      updateReply(ok);","      updateReply(ok);\n      if(ok&&sameAsHeader(card))void qualificationTick();",1)
t=t.replace("    const context=BDC_STAGE1_CONTEXT.prepare(clean,{aliases,excludedUnverified:Math.max(0,buffer.length-source.length)});","    const context=BDC_STAGE1_CONTEXT.prepare(clean,{aliases,excludedUnverified:Math.max(0,buffer.length-source.length)});\n    context.creatorQualification=BDC_QUALIFICATION.payload(qualificationCurrent(),config.creatorQualification);")
t=t.replace("inputPreview:stage1Preview?.inputPreview||null,safety:","inputPreview:stage1Preview?.inputPreview||null,qualification:qualificationView(),safety:")
t=t.replace("if(msg.action==='preview')await prepareStage1Preview();","if(msg.action==='qualificationRefresh')await qualificationTick(true);\n      if(msg.action==='preview')await prepareStage1Preview();")
t=t.replace("header.append(status,preview,button);ui.replyBox.prepend(header);","header.append(status,preview,button);ui.replyBox.prepend(header);renderQualification();")
controller=r/'work/qualification-0955/controller.txt'
f.write_text(t)

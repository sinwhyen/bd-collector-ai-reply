from pathlib import Path
import shutil,json,hashlib
W=Path.cwd(); out=W/'outputs'; tool=W/'work/human-reply-test-0951'
P=out/'bd-collector-step1-0.9.51'; S=out/'BD监控-0.9.51'
for src,dst in [(out/'bd-collector-step1-0.9.50',P),(out/'BD监控-0.9.50',S)]:
 if not dst.exists(): shutil.copytree(src,dst)
for f in ['manifest.json']:
 d=json.loads((P/f).read_text());d['version']='0.9.51';d['name']='BD话术采集器 · 人工回复测试版';(P/f).write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
d=json.loads((S/'package.json').read_text());d['version']='0.9.51';(S/'package.json').write_text(json.dumps(d,indent=2)+'\n')
d=json.loads((S/'ai-config.json').read_text());d['shops']['PH']['shopIds']=['8647201452420596813'];d['shops']['VN']={'names':['Bao Daren VN'],'region':'VN','country':'越南','category':'箱包','library':'VN','shopIds':[]};(S/'ai-config.json').write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
N=S/'network';N.mkdir(exist_ok=True)
for f in ['proxy-policy.cjs','shared-transport.cjs']:
 text=(W/'work/proxy-transport-20261104'/f).read_text()
 if f=='proxy-policy.cjs':text=text.replace("path.resolve(__dirname,'../..')","path.resolve(__dirname,'../../..')")
 else:text=text.replace("require('../diagnosis-20261104/safe-errors.cjs')","require('./safe-errors.cjs')")
 (N/f).write_text(text)
shutil.copy2(W/'work/diagnosis-20261104/safe-errors.cjs',N/'safe-errors.cjs')
# Runtime service is separate: existing 8787 monitoring is preserved.
text=(S/'bd-monitor-server.js').read_text().replace("require('./ai-server.js').loadEnv(__dirname);","require('./ai-server.js').loadEnv(process.env.BD_ENV_DIR||__dirname);")
text=text.replace("const PORT = Number(process.env.PORT || 8787);","const PORT = Number(process.env.PORT || 8788);\nconst HUMAN=require('./human-reply-test.js').createHumanTest({root:ROOT});")
text=text.replace("const url = new URL(req.url, 'http://x');","const url = new URL(req.url, 'http://x');\n  if(req.method==='GET'&&url.pathname==='/api/runtime')return send(res,200,HUMAN.status());")
text=text.replace("['/api/ai-reply','/api/ai-event','/api/ai-preview'].includes", "['/api/ai-reply','/api/ai-event','/api/ai-preview','/api/ai-human-test'].includes")
text=text.replace("result=url.pathname==='/api/ai-preview'?", "result=url.pathname==='/api/ai-human-test'?await HUMAN.reply(value):url.pathname==='/api/ai-preview'?")
text=text.replace("server.listen(PORT, '0.0.0.0'", "server.listen(PORT, '127.0.0.1'")
(S/'bd-monitor-server.js').write_text(text)
# No global unlock: only explicit manually initiated rethink can use new endpoint.
text=(P/'ai-background.js').read_text()
text=text.replace("const base=new URL(config.monitorUrl);", "let base=new URL(config.monitorUrl);const humanTest=msg.type==='BD_AI_REPLY'&&msg.value?.mode==='rethink'&&msg.value?.humanTest===true;if(humanTest)base=new URL('http://127.0.0.1:8788');")
text=text.replace("const endpoint=isReply?'/api/ai-preview':'/api/ai-event';", "const endpoint=humanTest?'/api/ai-human-test':isReply?'/api/ai-preview':'/api/ai-event';if(humanTest){body.humanTest=true;body.interactive=true;}")
text=text.replace("setTimeout(()=>ctrl.abort(),5000)","setTimeout(()=>ctrl.abort(),humanTest?95000:5000)")
text=text.replace("return isReply?{ok:false", "if(humanTest)return result;\n   return isReply?{ok:false")
text=text.replace("code:'AI_NETWORK',reason:'本地预览服务器暂不可用，规则推荐继续可用'", "code:'AI_TEST_SERVICE',reason:'人工测试服务未连接（127.0.0.1:8788），规则推荐继续可用'")
(P/'ai-background.js').write_text(text)
text=(P/'content.js').read_text()
text=text.replace("value:{...value,mode,...(rethinkContext?", "value:{...value,mode,humanTest:mode==='rethink',...(rethinkContext?")
text=text.replace("const reasons={AI_JSON_PARSE:","const reasons={AI_TEST_SERVICE:'人工测试服务未连接：请启动0.9.51服务（8788）',AI_TEST_ONLY:'仅支持手动人工测试，自动补位保持阻断',AI_PROXY:'人工测试服务读不到系统代理配置，请在Mac终端启动',AI_TEST_BUSY:'上一次人工测试尚未结束，请勿重复点击',AI_TEST_PRIVACY:'脱敏或输出安全检查未通过，已拦截',AI_TEST_INVALID:'测试请求缺少有效上下文或格式不符',AI_JSON_PARSE:")
text=text.replace("cards:[...(rp?.data", "diagnostics:aiView.preview||null,identity:aiShopInfo(),cards:[...(rp?.data")
text=text.replace("preview:summary", "preview:summary")
text=text.replace("aiView={key,cards:result.replies.slice(0,count)","aiView={key,preview:result.preview||null,cards:result.replies.slice(0,count)")
text=text.replace("previewBox.textContent=aiView.preview?[", "previewBox.textContent=aiView.preview?.testMode?['人工测试 · 模型：'+aiView.preview.model,'手册：'+(aiView.preview.manualStatus==='approved'?'已审核 '+aiView.preview.manualVersion:aiView.preview.manualStatus==='pending_review_test'?'待审核稿（仅测试） '+aiView.preview.manualVersion:'无可用正式手册（本次未使用骨架）'),'阶段：'+aiView.preview.stage,'本店案例：'+aiView.preview.caseCount,'请求：'+aiView.preview.requestId,'耗时：'+aiView.preview.elapsedMs+'ms','输入/输出token：'+(aiView.preview.inputTokens??'未知')+'/'+(aiView.preview.outputTokens??'未知'),'费用待账单核对'].join(' · '):aiView.preview?[")
# Label manual action explicitly, existing useReply remains fill-only.
text=text.replace("button.textContent='AI 再想想';", "button.textContent='AI 再想想（人工测试）';")
text=text.replace("const aliases=aiAliases(),value=", "console.log('[BD推荐] 人工测试入口', {manual:mode==='rethink',...aiShopInfo()});\n    const aliases=aiAliases(),value=")
(P/'content.js').write_text(text)
# Surface diagnostics alongside sidepanel cards; don't change invitations/collection.
f=P/'reply-console.js'
print('replyConsoleCandidates',[x.name for x in P.glob('*reply*')])
(tool/'paths.json').write_text(json.dumps({'plugin':str(P),'server':str(S)},ensure_ascii=False))

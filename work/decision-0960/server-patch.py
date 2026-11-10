from pathlib import Path
s=Path('outputs/BD监控-0.9.60')
f=s/'stage1-materials.js';t=f.read_text().replace("const STAGES=", "const D=require('./decision-layer.js');\nconst STAGES=",1)
t=t.replace('"risk":"low/medium/high"}', '"risk":"low/medium/high","decisionFollowed":true}')
t=t.replace("const q=creator.at(-1).text,shop=input.shopCode,stage=stageFor(q,coop)", "const q=creator.at(-1).text,shop=input.shopCode,decision=D.evaluate({shop,messages:rows,qualification:ctx.creatorQualification,override:ctx.decisionOverride}),stage=decision.code==='not_applicable'?stageFor(q,coop):'寄样'")
needle=" const reductions={casesInitially:"
insert=''' if(decision.code==='pending')throw Object.assign(Error('DECISION_PENDING'),{code:'DECISION_PENDING',metrics:{qualificationStatus:decision.qualification.status}});
 if(decision.code!=='not_applicable'){
  const chosen=D.ruleOverride(decision).items[0];requestData.decision={version:decision.version,code:decision.code,manual:decision.manual,basis:decision.basis};requestData.decisionPolicy={confirmed:true,scope:'全部六店，负责人本轮确认',rejectWhenQualificationFails:true,monthlySalesMoreThan:3,afterThreshold:'可以申请，不保证批准/寄出'};
  requestData.standardReplies=[{id:'STD1',sourceId:chosen.sourceId,quote:text(chosen.text),scope:'本轮负责人确认现行政策与标准表达'}];requestData.cases=[];requestData.library=[];requestData.manual=null;
 }
 const decisionInstructions=decision.code==='not_applicable'?'':' 必须执行decision，不能改变或绕开；这是已确认的本店政策。所有候选都须decisionFollowed:true，否则隐藏。reject_qualification:友好感谢，明确目前销量/资质未达标准，当前拒绝免费寄样；给出挂橱窗或视频挂商品链接、月销超过3件后可申请免费样品的路径并鼓励。不能说正在核实/不能保证寄样，不能承诺寄出、不能问想推广哪款、不能改成先买后退。每条的英文必须明确not yet meet criteria + showcase + more than 3 items per month + apply for free sample；local/zh同义。normal_free_sample:正常免费样品申请流程，不拒绝，不引导买样返款，不编造批准/已寄出。BD手动normal不等于资质数字达标，不声称未有的事实。';
'''
assert needle in t;t=t.replace(needle,insert+needle,1)
t=t.replace("system:instructions,messages:","system:instructions+decisionInstructions,messages:")
t=t.replace("JSON.stringify(requestData.currentPolicy||{}),", "JSON.stringify(requestData.currentPolicy||{}),JSON.stringify(requestData.decisionPolicy||{}),")
t=t.replace("return{request:request(),requestData,shop,stage,", "return{request:request(),requestData,shop,stage,decision,")
f.write_text(t)
f=s/'stage1-service.js';t=f.read_text().replace("const uuid=", "const D=require('./decision-layer.js');\nconst uuid=",1).replace('0.9.57','0.9.60')
t=t.replace("manualVersion:p.manualVersion,caseCount:","manualVersion:p.manualVersion,decision:p.decision,caseCount:")
t=t.replace("DECISION_PENDING:","DECISION_PENDING:")
t=t.replace("function reason(code,m={}){return({", "function reason(code,m={}){return({DECISION_PENDING:'决策未定，请先确认资质或由BD手动改决策，尚未调用模型。',")
t=t.replace("row.stage=p.stage;row.providedStandardIds", "row.stage=p.stage;row.decisionCode=p.decision.code;row.decisionManual=p.decision.manual;row.policyVersion=p.decision.version;row.providedStandardIds")
needle="const checked=P.checkReply(r,{"
t=t.replace(needle,"const decisionIssues=D.check(r,p.decision);const checked=P.checkReply(r,{")
t=t.replace("return{...checked,index:i,", "return{...checked,decisionFollowed:r.decisionFollowed===true,decisionIssues,index:i,")
# Keep original card indices for logs and IDs, hide only decision violations, not ordinary privacy blocks.
needle=" const globalBlocked=issues.length>0;"
t=t.replace(needle," const decisionRejected=replies.filter(r=>r.decisionIssues.length);row.decisionRejected=decisionRejected.length;const visibleReplies=replies.filter(r=>!r.decisionIssues.length);\n const globalBlocked=issues.length>0;")
t=t.replace("row.fillable=!row.handoff&&!globalBlocked&&replies.some(r=>!r.blocked)", "row.fillable=!row.handoff&&!globalBlocked&&visibleReplies.some(r=>!r.blocked)")
t=t.replace("row.usedByCard=replies.map", "row.usedByCard=visibleReplies.map")
t=t.replace("row.risks=replies.map", "row.risks=visibleReplies.map")
t=t.replace("row.success=replies.length===3&&!globalBlocked&&replies.some(r=>!r.blocked)", "row.success=visibleReplies.length>0&&!globalBlocked&&visibleReplies.some(r=>!r.blocked)")
t=t.replace("return{ok:true,requestId:row.requestId,modelReturned:true,analysis,replies,best:", "return{ok:true,requestId:row.requestId,modelReturned:true,analysis,decision:p.decision,validationMessage:decisionRejected.length?'已隐藏'+decisionRejected.length+'条未遵循决策的候选；不会自动重试。':'',replies:visibleReplies,best:")
t=t.replace("best:Number.isInteger(output.best)&&output.best>=1&&output.best<=3?output.best:null,handoff:", "best:visibleReplies.some(r=>r.index===output.best-1)?visibleReplies.findIndex(r=>r.index===output.best-1)+1:null,handoff:")
f.write_text(t)
f=s/'stage1-metrics.js';t=f.read_text().replace("'handoff','fillable','best'", "'handoff','fillable','best','decisionCode','decisionManual','policyVersion','decisionRejected'");f.write_text(t)

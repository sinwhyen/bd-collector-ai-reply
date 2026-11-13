'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto');
const R=require('./knowledge-tools/retrieve.js'),P=require('./knowledge-tools/privacy.js');
const SAFE=require('./ai-privacy.js'),CTX=require('./context-planner.js'),MANUAL=require('./manual-store.js'),COOP=require('./cooperation-summary.js');
function createPipeline({root=path.join(__dirname,'local-knowledge'),mockGenerate,metricsSink=async()=>{}}={}){
 const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync(path.join(__dirname,'reply-lib.js'),'utf8'),ctx,{timeout:1000});
 function prepare(input){
  const shop=input.shopCode;
  if(!Object.hasOwn(R.names,shop))throw Error('SHOP_NOT_IN_PHASE3');
  if(input.shop&&R.identify(input.shop)!==shop)throw Error('SHOP_IDENTITY_MISMATCH');
  const expected={PH:'PH',MY:'MY',VN:'VN',TH_SWIM:'TH',PH_SWIM:'PH'}[shop];
  if(input.shopRegion&&input.shopRegion!==expected)throw Error('SHOP_REGION_MISMATCH');
  const approved=new Set(ctx.BDC_REPLY.SHOPS[shop].ENTRIES.map(e=>e.text||e.th).filter(t=>P.safe(t)&&!P.volatile.test(t)));
  const rows=(Array.isArray(input.messages)?input.messages:[]).slice(-20),context=[];
  for(const m of rows){const role={bd:'我方',creator:'达人','我方':'我方','达人':'达人'}[m.role||m.sender];if(!role)continue;
   const text=role==='达人'?P.creator(m.text):approved.has(m.text)?P.safe(m.text):'';
   if(text)context.push({role,text,time:/^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.test(m.time||'')?m.time:''});
  }
  const rethinkPlan=input.mode==='rethink'?(input.rethinkContext?CTX.verify(input.rethinkContext):CTX.make(Array.isArray(input.messages)?input.messages:[],{budget:6000})):null;
  if(rethinkPlan){context.splice(0,context.length,...rethinkPlan.recent);}
  const question=context.filter(m=>m.role==='达人').at(-1)?.text||'';
  const mode=input.mode==='rethink'?'rethink':'auto';
  const cooperation=rethinkPlan?COOP.summarize(rethinkPlan,{stageHint:input.stage}):null;
  const stage=R.stages.includes(input.stage)?input.stage:cooperation?cooperation.stage.name:inferStage(question,context);
  const draft=R.preview(root,{shop,stage,question,mode,limit:mode==='rethink'?5:3});
  // Real conversation examples are always dynamic, never part of the cache prefix.
  const loaded=MANUAL.loadStage(root,shop,stage);
  const manual={...loaded.section};delete manual.examples;
  const stable={shop,manualVersion:loaded.version,manualStatus:loaded.status,manualSection:manual,confirmedBusiness:draft.dynamicUser.confirmedBusiness,rules:[...draft.stableSystem.rules,'回复跟随达人当前语言，同时提供英文和中文意思；每条最多3句','只使用已确认业务配置中的条件；历史事实不得充当当前承诺','不含评价/五星/评价返现；不确定或投诉退款建议转人工','仅输出回复、简短理由、待确认项、引用案例编号，不输出内部思维链','输出严格JSON：{replies:[{local,en,zh,step,rationale,pendingConfirmations:[],caseIds:[]}],handoff:boolean,reason:string}；replies恰好3条']};
  const dynamic={...draft.dynamicUser,context,ruleIds:(input.ruleIds||[]).filter(Number.isInteger).slice(0,3),generationInstruction:mode==='auto'?'简洁回复，优先速度，不要求额外深入思考。':'逐项评估阶段、主要顾虑、多问题与否定、缺失信息、下一步、未经确认的承诺。只给简短建议理由，不展示思维链。'};
  if(rethinkPlan){dynamic.contextAssessment=CTX.assess(rethinkPlan);dynamic.assessment=['当前合作阶段','主要问题与顾虑','是否有多个问题','信息是否充分','价格/佣金/地址/发货/明确合作意向等关键事项','合适的下一步','未经确认的业务承诺'];dynamic.cooperationSummary=COOP.compact(cooperation);const needed=new Set(cooperation.requiredLookbackRefs);dynamic.contextSummary=rethinkPlan.summary.filter(s=>s.sources.some(r=>needed.has(r.ref)));dynamic.historyLookback={mode:'local_reference_lookup',requestedRefs:[...needed],returnedRefs:dynamic.contextSummary.flatMap(s=>s.sources.map(r=>r.ref)),required:cooperation.historyLookupRequired};dynamic.contextTrace={complete:rethinkPlan.complete,blocked:rethinkPlan.blocked,sourceMessageCount:rethinkPlan.sourceMessageCount,omittedNonCriticalMessages:rethinkPlan.omittedNonCriticalMessages||0};}
  const pending=[...dynamic.questionAssessment.pendingConfirmations];
  if(cooperation?.historyLookupRequired)pending.push('合作状态存在缺失/歧义，必须回查历史或让BD补充，不能只依赖最后一句');
  if(rethinkPlan?.warning)pending.push(rethinkPlan.warning);
  if(rethinkPlan)pending.push('上下文仅供本地预览，外发前须BD复核脱敏与相关性');
  if(!question)pending.push('当前达人原文未通过保守安全筛选，请BD补充脱敏问题');
  if(!dynamic.cases.length)pending.push('本店未检索到合适案例，不能编造经验');
  const handoffRequired=rows.some(m=>SAFE.dispute.test(String(m.text||'')));if(handoffRequired)pending.push('涉及投诉、退款或不确定条款，请人工核实');dynamic.handoffRequired=handoffRequired;
  if(loaded.status!=='approved')pending.push(loaded.reason+'；骨架或待审核内容不得称为正式手册');
  const prepared={requestId:crypto.randomUUID(),shop,mode,stage,manualVersion:stable.manualVersion,manualStatus:loaded.status,stable,dynamic,pendingConfirmations:pending,retainedMessages:context.length,droppedMessages:rows.length-context.length};
  return prepared;
 }
 async function reply(input){
  const started=Date.now();
  let p;try{p=prepare(input);}catch{return{ok:false,replies:[],code:'AI_SHOP_UNKNOWN',reason:'店铺身份不一致或材料不可用'};}
  const promptDraft=providerDraft(p);
  if(CTX.bytes(JSON.stringify(promptDraft))>16000){p.pendingConfirmations.push('完整请求超出保守输入预算，必须缩小材料后重试');p.dynamic.contextTrace={...(p.dynamic.contextTrace||{}),blocked:true,complete:false};}
  const summary={draftReady:promptDraft.status==='DRAFT_NOT_EXECUTABLE',requestId:p.requestId,shop:p.shop,mode:p.mode,stage:p.stage,manualVersion:p.manualVersion,manualStatus:p.manualStatus,contextComplete:p.dynamic.contextTrace?.complete??true,caseIds:p.dynamic.cases.map(c=>c.id),caseCount:p.dynamic.cases.length,retainedMessages:p.retainedMessages,droppedMessages:p.droppedMessages,pendingConfirmations:p.pendingConfirmations,caching:'unverified-disabled',thinking:'unverified-not-sent',previewOnly:true};
  await metricsSink({requestId:p.requestId,manualVersion:p.manualVersion,mode:p.mode,elapsedMs:Date.now()-started});
  if(p.dynamic.contextTrace?.blocked)return{ok:false,replies:[],code:'AI_CONTEXT_INCOMPLETE',preview:summary};
  if(!mockGenerate)return{ok:false,replies:[],code:'AI_PHASE3_LOCKED',reason:'第三阶段预览已构建，真实模型调用尚未获准',preview:summary};
  // Dependency injection exists only in local tests. HTTP cannot enable it.
  const output=await mockGenerate(p);
  if(!output||output.replies?.length!==3||typeof output.handoff!=='boolean'||typeof output.reason!=='string'||output.reason&&!P.safe(output.reason)||p.dynamic.handoffRequired&&!output.handoff)throw Error('MOCK_SCHEMA');
  const ids=new Set(summary.caseIds);
  for(const c of output.replies){if(!R.stages.includes(c.step))throw Error('MOCK_SCHEMA');if(!['local','en','zh','step','rationale'].every(k=>typeof c[k]==='string')||!Array.isArray(c.pendingConfirmations)||!Array.isArray(c.caseIds)||c.caseIds.some(id=>!ids.has(id)))throw Error('MOCK_SCHEMA');for(const text of [c.local,c.en,c.zh,c.rationale,...c.pendingConfirmations])if(SAFE.forbidden.test(text)||!P.safe(text)||/\d/.test(text))throw Error('MOCK_UNSAFE');}
  return{ok:true,requestId:p.requestId,mode:p.mode,replies:output.replies.map((c,i)=>({...c,cardId:p.requestId+':'+i})),handoff:!!output.handoff,reason:output.reason||'',preview:summary};
 }
 return{prepare,reply};
}
function inferStage(text,context){const t=text.toLowerCase();if(/video|quay|đăng|วิดีโอ/i.test(t))return'催发视频';if(/ship|deliver|received|nhận|พัสดุ/i.test(t))return'发货跟进';if(/sample|sampel|mẫu|ตัวอย่าง/i.test(t))return'寄样';return context.length<=1?'开场':'介绍合作';}
function providerDraft(p,{cacheControlVerified=false}={}){
 const stable={type:'text',text:JSON.stringify(p.stable)};
 if(cacheControlVerified===true)stable.cache_control={type:'ephemeral'};
 return{system:[stable],messages:[{role:'user',content:JSON.stringify(p.dynamic)}],responseSchema:{replies:[{local:'string',en:'string',zh:'string',step:'string',rationale:'string',pendingConfirmations:['string'],caseIds:['string']}],handoff:'boolean',reason:'string'},status:'DRAFT_NOT_EXECUTABLE',networkAllowed:false};
}
module.exports={createPipeline,providerDraft,inferStage};

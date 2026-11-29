const grounding=require('./reply-grounding.js');
const DD=require('./decision-diagnostics.js');
const workbook=require('./stage1-workbook.js');
const FORMAT=require('./reply-output-contract.js');
const REPLY_ENGINE_BUILD = '0.9.161';
const ARK=require('./ark-chat.js');
const {currentArkKey}=require('./env-loader.cjs');
const RECOVERY=require('./reply-format-recovery.js');
'use strict';

// Scenario IDs and retrieved case IDs are separate namespaces.
function references(why,p){
 const scenarios=new Set(grounding.scenarioIds(p.requestData||{}));
 const data=p.requestData||{};
 const messages=new Set([
  ...(data.recent||[]).map(row=>row[0]),
  ...(data.history||[]).flatMap(row=>row.refs||[]),
  ...(data.cooperation?.trimmedKeyQuotes||[]).flatMap(row=>row.refs||[])
 ]);
 const reasonText=String(why||'').normalize('NFKC').replace(/\bstd[ \t]*(\d+)\b/gi,'STD$1');
 const cited=[...new Set(reasonText.match(/\b(?:AUTO-[a-f0-9]+|STD\d+|[CL]\d+(?:-\d+)?|[A-Z]\d{2,}(?:-\d+)?)\b/g)||[])];
 const business=cited.filter(id=>!/^M\d{6}$/.test(id));
 const tokens=business.filter(id=>scenarios.has(id)||p.sources.some(source=>source.id===id));
 return {
  tokens, cases:tokens.filter(id=>!scenarios.has(id)&&id.startsWith('C')),
  unknown:business.filter(id=>!tokens.includes(id)),
  messages:cited.filter(id=>messages.has(id)),
  missingMessages:cited.filter(id=>/^M\d{6}$/.test(id)&&!messages.has(id)),
  needsBusiness:p.sources.length>0||scenarios.size>0
 };
}

'use strict';const fs=require('fs'),path=require('path'),crypto=require('crypto');const P=require('./stage1-privacy.js'),{createMaterials,STAGES}=require('./stage1-materials.js'),{createMetrics}=require('./stage1-metrics.js'),CFG=require('./ai-config.json'),T=require('./network/shared-transport.cjs'),POL=require('./network/proxy-policy.cjs'),SAFE=require('./network/safe-errors.cjs');
const MODELS=require('./model-config.js'),OUTPUT=require('./model-output.js');
const D=require('./decision-layer.js'),AP=require('./ai-proxy-route.js');
// 费用：按 ai-config.json 的每百万 token 单价估算（美元）；单价没配时为 null
const uuid=()=>crypto.randomUUID(),same=s=>String(s||'').normalize('NFKC').replace(/\s|[\u200b-\u200f\ufeff]/g,'').toLowerCase();
function createStage1({root=__dirname,clientFactory,policyReader=POL.readPolicy,arkFetch,clock=Date.now}={}){const M=createMaterials({root}),metrics=createMetrics(root,CFG.shops),previews=new Map(),active=new Set(),rate=new Map(),selections=new Map();const proof=JSON.parse(fs.readFileSync(path.join(root,'gateway-smoke-proof.json'))),transportHash=crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'network/shared-transport.cjs'))).digest('hex');const settings=()=>{try{return JSON.parse(fs.readFileSync(path.join(root,'stage1-settings.json')));}catch{return{enabled:false,killSwitch:true};}};
const recoveryHints=RECOVERY.createRecoveryHints(metrics.hash,clock);
function selectModel(input){try{const profile=MODELS.resolve(input.modelId),clientHash=metrics.hash(input.clientId);const prev=selections.get(clientHash);if(!prev||prev.id!==profile.id){selections.set(clientHash,{id:profile.id,revision:(prev?.revision||0)+1});for(const [id,e]of previews)if(e.clientHash===clientHash)previews.delete(id);}return{ok:true,model:profile.id,revision:selections.get(clientHash).revision};}catch(e){return{ok:false,code:e.code||e.message,reason:reason(e.code||e.message),diagnostics:{apiAttempted:false}};}}
function selectionMatches(entry){const selected=selections.get(entry.clientHash);return selected?.id===entry.p.modelConfig.id&&selected.revision===entry.modelRevision;}
function identify(input){const shop=CFG.shops[input.shopCode],owner=Object.entries(CFG.shops).find(([,s])=>s.names.some(n=>same(n)===same(input.shop))),idOwner=Object.entries(CFG.shops).find(([,s])=>s.shopIds?.includes(String(input.shopId)));if(!shop||owner&&owner[0]!==input.shopCode||idOwner&&idOwner[0]!==input.shopCode||!owner&&!idOwner&&!input.manualShopSelection||shop.region!==input.shopRegion||shop.category!==input.category)throw Error('AI_SHOP_UNKNOWN');return shop;}
function status(){return{ok:true,replyEngineBuild:REPLY_ENGINE_BUILD,arkKeyReload:true,replyFormatVersion:FORMAT.VERSION,version:'0.9.127',pid:process.pid,serviceDirectory:__dirname,model:CFG.model,defaultModel:CFG.model,modelScope:'model为默认值；每次请求的model见预览与技术日志，选择按浏览器保存',models:Object.keys(MODELS.catalog.MODELS).map(id=>MODELS.publicProfile(MODELS.resolve(id))),gateway:'https://model.hzysofti.cn',stage:1,autoSendEnabled:false,manualOnly:settings().autoRecommendOnOpen!==true,autoRecommendOnOpen:settings().autoRecommendOnOpen===true,activeRequests:active.size,killSwitch:settings().killSwitch===true,arkKeyConfigured:!!currentArkKey(),apiKeyConfigured:!!process.env.ANTHROPIC_API_KEY,transportImplementationHash:transportHash,smokeTransportMatches:transportHash===proof.transportImplementationHash,proxy:AP.status(policyReader,proof.proxy),promptCaching:{requested:false,verified:false,reportedSmokeUsage:proof.usage},thinking:{requested:false,verified:false},caseCandidates:M.caseCount,evaluationConversationsExcluded:M.heldoutCount,allCandidateResultsUnknown:true,aiGatewayLive:'未探测',modelAuthLive:'未探测',historicalSmokePassed:proof.smokePassed,manualStatus:'按店铺阶段读取，待审核稿仅标注使用，无正式手册不阻断',limits:{recentMessages:40,inputBudget:'按所选模型容量保护',modelContextTokens:MODELS.resolve().contextTokens,maxOutputTokens:MODELS.resolve().maxOutputTokens},costStatus:MODELS.resolve().priceStatus};}
async function preview(input){const requestId=uuid();try{if(!settings().enabled||settings().killSwitch)throw Error('AI_KILL_SWITCH');const modelConfig=MODELS.resolve(input.modelId),selected=selectModel({...input,modelId:modelConfig.id});if(!selected.ok)throw Error(selected.code);const identified=identify(input);input={...input,modelId:modelConfig.id,shop:identified.names[0]};for(const [id,v]of previews)if(clock()-v.at>300000)previews.delete(id);if(previews.size>=50)throw Error('AI_PREVIEW_BUSY');const p=M.prepare(input),previewId=uuid();
 const recoveryKey=recoveryHints.key(input,modelConfig.id);
 const useReplyForm=modelConfig.protocol!=='ark-chat' && !!input.conversationToken && recoveryHints.has(recoveryKey);
 const outputContract=useReplyForm?{mode:'reply-form',schemaVersion:FORMAT.VERSION}:FORMAT.info(modelConfig);
 const requestOptions=useReplyForm?{}:FORMAT.options(modelConfig);
 if(useReplyForm)p.request=RECOVERY.buildRequest(p.request,FORMAT.schema);
 previews.set(previewId,{p,recoveryKey,useReplyForm,requestOptions,outputContract,clientHash:metrics.hash(input.clientId),conversationToken:input.conversationToken,requestId,at:clock(),consumed:false,modelRevision:selected.revision});return{ok:true,previewId,requestId,model:modelConfig.id,modelProfile:MODELS.publicProfile(modelConfig),outputContract,inputPreview:p.request,requestOptions,materialSummary:{stage:p.stage,manualStatus:p.manualStatus,manualVersion:p.manualVersion,decision:p.decision,caseCount:p.requestData.cases.length,standardCount:p.requestData.standardReplies.length,sources:p.sources,casePool:p.casePool,allCaseResultsUnknown:true},diagnostics:{requestId,phase:'prepared_not_sent',apiAttempted:false,context:p.contextMetrics,estimatedInputTokens:p.estimatedInputTokens,contextLimit:p.contextLimit,estimateMethod:p.estimateMethod,reductions:p.reductions}};}catch(e){return{ok:false,code:e.code||e.message,reason:reason(e.code||e.message,e.metrics),diagnostics:{requestId,phase:'request_preflight',apiAttempted:false,metrics:e.metrics||null}};}}
function reason(code,m={}){return({ORDER_TERMS_REVIEW:'本单存在前后不一致的合作承诺，请 BD 核对聊天中的原约定。',HUMAN_PROGRESS_HOLD:'当前买样进度需要 BD 在进度卡中确认，再继续自动推荐。',HUMAN_REFUND_REVIEW:'当前退款信息需人工核对，未调用模型；不要重回选品下单或重复索要账户。',HUMAN_REPEAT_SAMPLE_REVIEW:'历史有样品批准/打包/发货记录，达人本次再次索样：转人工查看当前销售量，未调用模型。',AI_MODEL_CONTEXT_LIMIT:`当前内容仍超过所选模型容量：估计${m?.estimatedInputTokens??'未知'} / ${m?.contextLimit??'未知'} token，未调用模型；请人工缩小相关范围或手动选择另一模型。`,AI_MODEL_NOT_ALLOWED:'请选择此版本支持的回复模型。',AI_MODEL_CONFIG:'所选模型配置无效，请核对配套服务。',AI_MODEL_SELECTION_CHANGED:'模型选择已变化，旧预览或迟到结果已丢弃，请重新点击推荐。',DECISION_PENDING:'决策未定，请先确认资质或由BD手动改决策，尚未调用模型。',AI_MANUAL_REQUIRED:'只在BD手动点击AI推荐时请求模型，不自动补位、不自动发送。',AI_SHOP_UNKNOWN:'店铺身份未确认：请核对完整店铺名或手动选择；不会仅按国家混用话术。',AI_KILL_SWITCH:'AI已停用，请负责人检查启用开关/killSwitch。',CONTEXT_NO_CREATOR:'未读取到有效达人原文，请确认消息区域和角色识别。',CONTEXT_SCHEMA:'当前聊天数据格式不符，请重新加载插件并刷新页面。',CONTEXT_SOURCE_LIMIT:'本地聊天快照超出处理上限，请只保留相关聊天范围。',INPUT_TOKEN_BUDGET:`关键上下文仍超出输入容量：保守估计${m?.estimatedInputTokens??'未知'} / 6000 token；已先减案例、压缩历史，不静默丢关键条件。`,AI_POLICY_CHANGED:'现行政策在预览后发生变化，请重新预览后再手动生成。',AI_PREVIEW_EXPIRED:'预览已过期或已使用，请重新预览；不会自动重复调用。',AI_PREVIEW_BUSY:'本地预览太多，请稍后重试。'})[code]||'AI请求未成功：'+String(code).slice(0,60);}
async function reply(input){const id=uuid(),start=clock();let p,entry,ownsActive=false,modelConfig;const row={at:new Date().toISOString(),requestId:id,clientHash:metrics.hash(input.clientId),shopCode:null,stage:null,risks:[],standardIds:[],caseIds:[],libraryIds:[],manualVersion:null,apiAttempted:false,sdkAttempted:false,httpCalls:0,httpStatus:null,success:false,modelReturned:false,inputTokens:null,outputTokens:null,cacheReadTokens:null,cacheWriteTokens:null,elapsedMs:0,cost:null,costStatus:null,modelId:null,protocol:null,outputContract:null,transportImplementationHash:transportHash};
const fail=async(code,msg,arkTransport)=>{row.code=code;row.elapsedMs=clock()-start;await metrics.record(row);return{ok:false,code,reason:(msg||reason(code))+(modelConfig?.id==='claude-haiku-4-5-20251001'&&row.apiAttempted?' 可手动选择Sonnet 5.5再点击推荐；不会自动调用其他模型。':''),model:row.modelId,requestId:row.requestId,diagnostics:{requestId:row.requestId,phase:row.apiAttempted?'gateway_request':'request_preflight',apiAttempted:row.apiAttempted,httpStatus:row.httpStatus,...(arkTransport?{arkTransport}:{}),proxy:row.proxyRoute||null,responseFormat:row.responseFormat||null,outputContract:row.outputContract||null}};};
try{
 if(input.modelId!==undefined)MODELS.resolve(input.modelId);if(input.manual!==true&&!(input.trigger==='conversation_open'&&settings().autoRecommendOnOpen===true))throw Error('AI_MANUAL_REQUIRED');row.trigger=input.trigger==='conversation_open'?'conversation_open':'manual';if(!settings().enabled||settings().killSwitch)throw Error('AI_KILL_SWITCH');
 entry=previews.get(input.previewId);if(!entry||entry.consumed||clock()-entry.at>300000||entry.clientHash!==row.clientHash||entry.conversationToken!==input.conversationToken)throw Error('AI_PREVIEW_EXPIRED');if(!selectionMatches(entry)||(input.modelId!==undefined&&input.modelId!==entry.p.modelConfig.id))throw Error('AI_MODEL_SELECTION_CHANGED');entry.consumed=true;p=entry.p;modelConfig=p.modelConfig;row.modelId=modelConfig.id;row.protocol=modelConfig.protocol;row.outputContract=entry.outputContract;row.costStatus=modelConfig.priceStatus;if(JSON.stringify(M.policy(p.shop))!==JSON.stringify(p.policyAtPreview))throw Error('AI_POLICY_CHANGED');row.requestId=entry.requestId;row.shopCode=p.shop;row.stage=p.stage;row.decisionCode=p.decision.code;row.decisionManual=p.decision.manual;row.policyVersion=p.decision.version;row.providedStandardIds=p.requestData.standardReplies.map(x=>x.sourceId);row.providedCaseIds=p.requestData.cases.map(x=>x.sourceId);row.providedLibraryIds=p.requestData.library.map(x=>x.id);row.manualVersion=p.manualVersion;row.reductions=p.reductions;row.estimatedInputTokens=p.estimatedInputTokens;row.contextLimit=p.contextLimit;
 if(active.has(row.clientHash))throw Error('AI_TEST_BUSY');const ark=modelConfig.protocol==='ark-chat';
 const arkKey=ark ? currentArkKey() : undefined;
 if(ark){
  if(!arkKey)throw Error('ARK_NO_KEY');
 }else{
  if(transportHash!==proof.transportImplementationHash||!proof.smokePassed)throw Error('AI_TRANSPORT_CHANGED');
  if(!process.env.ANTHROPIC_API_KEY&&!clientFactory)throw Error('AI_NO_KEY');
 }
 const minute=Math.floor(clock()/60000),bucket=rate.get(row.clientHash)||{minute,count:0};if(bucket.minute!==minute){bucket.minute=minute;bucket.count=0;}if(bucket.count>=20)throw Error('AI_RATE');bucket.count++;rate.set(row.clientHash,bucket);
 active.add(row.clientHash);ownsActive=true;
 let completion;
 if(ark){
  row.apiAttempted=true;row.httpCalls++;
  completion=await ARK.complete(p.request,arkKey,modelConfig.timeoutMs,arkFetch);
 }else{
 const policy=AP.read(policyReader);row.proxyRoute=AP.describe(policy);
 const client=clientFactory?await clientFactory(policy):T.createSDKClient(policy,process.env.ANTHROPIC_API_KEY).withOptions({maxRetries:0,timeout:modelConfig.timeoutMs,fetch:async(url,opts)=>{if(++row.httpCalls>1)throw Error('NO_RETRY');row.apiAttempted=true;const r=await T.makeFetch(policy)(url,opts);row.httpStatus=r.status;return r;}});
 if(entry.useReplyForm)recoveryHints.clear(entry.recoveryKey);
 row.sdkAttempted=true;if(clientFactory)row.apiAttempted=true;completion=await client.messages.create(p.request,{...entry.requestOptions,maxRetries:0,timeout:modelConfig.timeoutMs}).withResponse();
 }
 const {data,response,request_id}=completion;row.httpStatus=response.status;row.modelReturned=true;row.providerRequestId=SAFE.providerId({requestID:request_id});row.providerMessageId=SAFE.providerId({requestID:data.id});row.inputTokens=data.usage?.input_tokens??null;row.outputTokens=data.usage?.output_tokens??null;row.cacheReadTokens=data.usage?.cache_read_input_tokens??null;row.cacheWriteTokens=data.usage?.cache_creation_input_tokens??null;row.cost=MODELS.costOf(row,modelConfig);if(!selectionMatches(entry))throw Error('AI_MODEL_SELECTION_CHANGED');
 if(data.model!==modelConfig.id)throw Error('AI_MODEL_MISMATCH');let decoded;
 try {
  decoded=entry.useReplyForm?RECOVERY.decode(data,OUTPUT):OUTPUT.decode(data);
 } catch(error) {
  if(!ark && !entry.useReplyForm && error.code==='AI_JSON_SCHEMA' && input.conversationToken)recoveryHints.mark(entry.recoveryKey);
  throw error;
 }
 recoveryHints.clear(entry.recoveryKey);
 row.responseFormat=decoded.diagnostics;const output=decoded.output;const issues=[];if(!Number.isInteger(output.best)||output.best<1||output.best>3)issues.push({rule:'BEST_SCHEMA',masked:'模型未返回1到3的有效推荐编号'});if(typeof output.handoff!=='boolean')issues.push({rule:'HANDOFF_SCHEMA',masked:'模型未返回明确的handoff布尔值'});let analysis=typeof output.analysis==='string'?{stage:p.stage,intent:output.analysis}:output.analysis||{};
 analysis=JSON.parse(JSON.stringify(analysis,(_,v)=>{if(typeof v!=='string')return v;const clean=P.scrub(v);for(const rule of clean.rules)issues.push({rule:'ANALYSIS_'+rule,masked:P.maskedSnippet(clean.text,rule)});if(settings().reviewFilter===true&&P.FORBIDDEN.test(v))issues.push({rule:'ANALYSIS_FORBIDDEN_REVIEW',masked:P.maskedSnippet(v,'FORBIDDEN_REVIEW')});for(const value of v.match(/(?:PHP|THB|MYR|VND|USD|₱|฿|RM|\$)\s*\d[\d,.]*|\d+(?:\.\d+)?\s*%/gi)||[])if(P.numbers(value).some(n=>!p.supportedNumbers.includes(n)))issues.push({rule:'ANALYSIS_UNSUPPORTED_CONDITION',masked:'分析包含资料中未见的金额/比例，需人工核实'});return clean.text;}));if(!STAGES.includes(analysis.stage)){analysis.stage=p.stage;issues.push({rule:'ANALYSIS_STAGE_SCHEMA',masked:'阶段字段缺失或无效'});}if(p.decision.code==='refund_processing'){analysis.stage=p.stage;analysis.workflowState='退款处理中';analysis.scenario=p.decision.scenario?.key||'E01';analysis.nextStep='等待本次退款处理结果，尚未确认到账';}if(p.decision.scenario?.orderFollowUp?.pending){analysis.stage=p.stage;analysis.scenario=p.decision.scenario.key;analysis.nextStep='继续核对缺少的订单资料：'+p.decision.scenario.orderFollowUp.missing.join('、');}if(p.decision.scenario?.key==='A01'){analysis.stage='开场';analysis.scenario='A01';}if(['D09','D10'].includes(p.decision.scenario?.key)){analysis.stage='介绍合作';analysis.scenario=p.decision.scenario.key;}if(p.decision.promotion?.matched){analysis.stage='复购 / 长期合作';analysis.scenario='E04';analysis.cooperationType='免费样品';}if(p.decision.sceneV3){analysis.stage=p.stage;analysis.scenario=p.decision.sceneV3.key;analysis.nextStep=p.requestData.decisionPolicy.nextStep;}row.stage=analysis.stage;
 if(!Array.isArray(output.replies)||output.replies.length!==3)issues.push({rule:'REPLY_COUNT_SCHEMA',masked:'模型未返回三条候选'});
 if(data.stop_reason==='max_tokens')issues.push({rule:'OUTPUT_TRUNCATED',masked:'输出达到本次模型配置的 token上限'});
 const replies=(output.replies||[]).slice(0,3).map((r,i)=>{const decisionIssues=D.check(r,p.decision);const checked=P.checkReply(r,{reviewFilter:settings().reviewFilter===true,supportedNumbers:p.supportedNumbers,addressProvided:p.addressProvided,confirmedPolicy:!!p.requestData.currentPolicy,policyTerms:p.requestData.currentPolicy||{}});for(const field of ['local','en','zh']){
   const contradiction=workbook.conflict(r[field],p.decision);
   if(contradiction && !decisionIssues.includes(contradiction))decisionIssues.push(contradiction);
   if(workbook.offersReviewReward(r[field]))checked.issues.push({rule:'FORBIDDEN_REVIEW_INCENTIVE',field,masked:'评价奖励与合作或返款挂钩'});
  }
  let refs=references(r.why,p);
  const standards=p.requestData.standardReplies||[];
  if(checked.why && !refs.unknown.length && !standards.some(s=>refs.tokens.includes(s.id))){
    const id=grounding.exactStandardReference(r,standards);
    if(id && p.sources.some(s=>s.id===id)){
      checked.why+='（系统逐字核对本轮标准话术：'+id+'）';
      refs=references(checked.why,p);
    }
  }
  const cite=refs.tokens;
  const groundingIssues=grounding.check(r,p.requestData,refs,p.decision);
  checked.issues.push(...groundingIssues);
  for(const ref of refs.missingMessages)checked.issues.push({rule:'UNKNOWN_MESSAGE_REFERENCE',field:'why',masked:'本次聊天记录中找不到消息 '+ref});for(const ref of refs.unknown)checked.issues.push({rule:'UNKNOWN_REFERENCE',field:'why',masked:'本次业务资料中找不到编号 '+ref});if(!cite.length&&refs.needsBusiness)checked.issues.push({rule:'MISSING_REFERENCE',field:'why',masked:'理由未标注本次场景/标准/案例/话术编号'});for(const code of decisionIssues){
    const locations=DD.locations(code,r,p.decision);
    if(locations.length)checked.issues.push(...locations);
    else checked.issues.push(DD.issue(code));
  }checked.blocked=checked.issues.length>0;if(checked.blocked)checked.risk='high';const workbookRuleBlocked = groundingIssues.length>0 || (p.decision.sceneV3 && decisionIssues.length > 0) || decisionIssues.some(code=>code.startsWith('V3_')) || checked.issues.some(x=>x.rule==='FORBIDDEN_REVIEW_INCENTIVE');return{...checked,workbookRuleBlocked:!!workbookRuleBlocked,decisionFollowed:r.decisionFollowed===true,decisionIssues,index:i,cardId:row.requestId+':'+i,requestId:row.requestId,rationale:checked.why,pendingConfirmations:analysis.needsConfirmation||[],caseIds:refs.cases,testLabel:p.manualStatus==='approved'?'第1阶段人工推荐':'手册未审核'};});
 const decisionRejected=replies.filter(r=>r.decisionIssues.length);row.decisionRejected=decisionRejected.length;row.decisionRules=[...new Set(decisionRejected.flatMap(r=>r.decisionIssues))];row.decisionChecks=decisionRejected.map(r=>({index:r.index,rules:r.decisionIssues}));const visibleReplies=replies;
 const globalBlocked=issues.length>0;for(const r of replies)if(globalBlocked){r.blocked=true;r.risk='high';}row.handoff=output.handoff===true;row.fillable=!row.handoff&&!globalBlocked&&visibleReplies.some(r=>!r.blocked);row.best=Number.isInteger(output.best)&&output.best>=1&&output.best<=3?output.best:null;row.usedByCard=visibleReplies.map(r=>{const parsed=references(r.why,p),refs=parsed.tokens.filter(id=>!id.startsWith('C')||parsed.cases.includes(id)),lookup=prefix=>[...new Set(refs.filter(x=>x.startsWith(prefix)).map(id=>p.sources.find(s=>s.id===id)?.sourceId).filter(Boolean))];return{cardId:r.cardId,standardIds:lookup('STD'),caseIds:lookup('C'),libraryIds:lookup('L')};});row.standardIds=[...new Set(row.usedByCard.flatMap(x=>x.standardIds))];row.caseIds=[...new Set(row.usedByCard.flatMap(x=>x.caseIds))];row.libraryIds=[...new Set(row.usedByCard.flatMap(x=>x.libraryIds))];row.risks=visibleReplies.map(r=>r.risk);row.safetyRules=[...new Set([...issues,...replies.flatMap(r=>r.issues)].map(x=>x.rule))];row.success=visibleReplies.length>0&&!globalBlocked&&visibleReplies.some(r=>!r.blocked);row.elapsedMs=clock()-start;await metrics.record(row);
 return{ok:true,requestId:row.requestId,model:row.modelId,modelProfile:MODELS.publicProfile(modelConfig),modelReturned:true,analysis,decision:p.decision,validationMessage:visibleReplies.some(r=>r.workbookRuleBlocked)?'部分候选与已确认的场景规则冲突，请使用通过核对的候选或查看规则推荐。':decisionRejected.length?'有'+decisionRejected.length+'条候选有决策提醒：保留AI正文，试运行可填入供人工检查；未追加调用。':'',replies:visibleReplies,best:visibleReplies.some(r=>r.index===output.best-1)?visibleReplies.findIndex(r=>r.index===output.best-1)+1:null,handoff:output.handoff===true,reason:P.scrub(output.reason||'').text,safety:{passed:row.safetyRules.length===0,issues},preview:{testMode:false,stage:analysis.stage,manualStatus:p.manualStatus,manualVersion:p.manualVersion,decision:p.decision,caseCount:p.requestData.cases.length,caseIds:p.requestData.cases.map(x=>x.sourceId),requestId:row.requestId,model:modelConfig.id,modelProfile:MODELS.publicProfile(modelConfig),inputTokens:row.inputTokens,outputTokens:row.outputTokens,cost:row.cost,costStatus:row.costStatus,elapsedMs:row.elapsedMs},diagnostics:{requestId:row.requestId,apiAttempted:true,httpStatus:row.httpStatus,phase:'model_returned',context:p.contextMetrics,estimatedInputTokens:p.estimatedInputTokens,contextLimit:p.contextLimit,reductions:p.reductions}};
 }catch(e){if(e.responseFormat)row.responseFormat=e.responseFormat;row.exception=SAFE.safeErrors(e);
  if(modelConfig?.protocol==='ark-chat' && e.arkTransport){
    row.httpStatus=e.arkTransport.httpStatus;
    return await fail(e.code,e.message,e.arkTransport);
  }
  if(e?.proxyDiagnostics){row.proxyRoute=e.proxyDiagnostics;return await fail(e.code,e.userReason);}const code=Number.isInteger(e.status)?'AI_GATEWAY_'+e.status:/PROXY|PAC|SYSTEM_PROXY/.test(e.code||e.message)?'AI_PROXY':(/Timeout|Abort/.test(e.constructor?.name)||['TimeoutError','AbortError'].includes(e.name))?'AI_TIMEOUT':/^[A-Z0-9_]+$/.test(e.code||e.message)?e.code||e.message:row.sdkAttempted&&!row.apiAttempted?'AI_SDK_LOCAL':'AI_NETWORK';if(Number.isInteger(e.status))row.httpStatus=e.status;
 if(modelConfig?.protocol==='ark-chat'){
  const arkReasons={ARK_NO_KEY:'请在本机配置火山方舟 API Key，再点击生成推荐。',AI_GATEWAY_401:'方舟密钥验证失败，请检查方舟 API Key。',AI_GATEWAY_403:'方舟拒绝访问，请确认账户已开通所选豆包模型并有调用权限。',AI_GATEWAY_404:'方舟未找到该模型，请检查北京地域的模型开通状态。',AI_GATEWAY_400:'方舟拒绝本次请求参数，请核对模型和结构化输出支持。',AI_GATEWAY_429:'方舟请求受限，请检查额度及并发限制。',AI_JSON_SCHEMA:'豆包返回内容中未读取到候选列表，请检查本次返回格式。',AI_NETWORK:'本地服务无法完成火山方舟请求，请检查到 ark.cn-beijing.volces.com 的网络连接。'};
  if(e.code==='ARK_MODEL_NOT_OPEN')return await fail(code,'方舟账号尚未开通所选模型（ModelNotOpen）。请在北京地域的开通管理中开通 '+modelConfig.id+'，再点生成推荐。');
  if(arkReasons[code])return await fail(code,arkReasons[code]);
 }
 return await fail(code,({AI_NO_KEY:'服务端未读到现有Key。',AI_TEST_BUSY:'上一条人工请求仍在运行，请勿重复点击。',AI_PROXY:'本机代理配置或连接失败，请查看本次请求的代理诊断；未更换网关或尝试直连。',AI_TIMEOUT:'请求超过当前模型的等待时限，未自动重试，请按请求ID核对。',AI_GATEWAY_400:entry?.useReplyForm?'网关拒绝了本次表单请求，请按请求ID核对网关支持情况。':row.outputContract?.mode===FORMAT.MODE?'网关拒绝本次JSON格式约束请求（400）；当前模型或参数兼容性尚未验证，请向网关核对文档模式。未自动降级、重试或切模型。':'网关拒绝请求参数（400），请按请求ID核对。',AI_GATEWAY_422:'网关无法处理请求参数（422），请按请求ID核对格式约束兼容性；未重试。',AI_GATEWAY_401:'网关鉴权失败（401），不是监控服务故障。',AI_GATEWAY_403:'网关权限拒绝（403），不是无手册导致。',AI_JSON_PARSE:row.responseFormat?.outputShape==='plain_text_without_json'?'网关返回的是普通文字，没有回复JSON；本地不能补造三条候选。规则推荐保留，本次未重试。':row.outputContract?.mode===FORMAT.MODE?'已请求JSON格式约束，但网关返回内容仍不是合法回复JSON；格式约束未获本次验证，请向网关核对。已尝试本地格式兼容；未补造内容、未追加模型调用。':'模型已返回，但文字不是可解析的回复JSON；未重试。',AI_JSON_SCHEMA:entry?.useReplyForm?'网关仍以文本返回，未读到候选话术。本次未自动重试。':'模型返回内容中未读到候选列表。请在10分钟内于当前对话再次点击生成推荐，将用同一模型按表单重新生成一次（另计一次调用）。',AI_REPLY_FORM_INVALID:'网关返回的推荐表单缺少必要字段，未取得三条完整候选，请人工查看。',AI_OUTPUT_EMPTY:'模型没有返回可解析的文字块，请核对返回格式诊断。',AI_OUTPUT_SHAPE:'网关返回结构不是Messages内容数组，请核对协议。',AI_OUTPUT_TRUNCATED:'模型输出被截断（结束原因max_tokens），本次未显示候选、未追加调用。',AI_OUTPUT_REFUSAL:'模型返回了拒绝生成标记，请人工处理，未自动重试。',AI_OUTPUT_TOO_LARGE:'模型返回内容超过本地安全解析大小，未显示候选。',AI_TRANSPORT_CHANGED:'传输模块与冒烟哈希不符，已阻断。'})[code]||reason(code));}finally{if(ownsActive)active.delete(row.clientHash);if(entry)previews.delete(input.previewId);}}
return{replyEngineBuild:REPLY_ENGINE_BUILD,preview,reply,status,selectModel,event:metrics.event,stats:metrics.stats};}
module.exports={createStage1};

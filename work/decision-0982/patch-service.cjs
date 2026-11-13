const fs=require('fs'),S='outputs/BD监控-0.9.82/';const p=S+'stage1-service.js';let s=fs.readFileSync(p,'utf8');
function r(a,b){if(!s.includes(a))throw Error('MISSING '+a.slice(0,100));s=s.replace(a,b);}
r("const D=require('./decision-layer.js')","const MODELS=require('./model-config.js');\nconst D=require('./decision-layer.js')");
const a=s.indexOf('const PRICE='),b=s.indexOf('const uuid=',a);s=s.slice(0,a)+s.slice(b);
r('previews=new Map(),active=new Set(),rate=new Map()', 'previews=new Map(),active=new Set(),rate=new Map(),selections=new Map()');
const point='function identify(input)';
r(point,`function selectModel(input){try{const profile=MODELS.resolve(input.modelId),clientHash=metrics.hash(input.clientId);const prev=selections.get(clientHash);if(!prev||prev.id!==profile.id){selections.set(clientHash,{id:profile.id,revision:(prev?.revision||0)+1});for(const [id,e]of previews)if(e.clientHash===clientHash)previews.delete(id);}return{ok:true,model:profile.id,revision:selections.get(clientHash).revision};}catch(e){return{ok:false,code:e.code||e.message,reason:reason(e.code||e.message),diagnostics:{apiAttempted:false}};}}
function selectionMatches(entry){const selected=selections.get(entry.clientHash);return selected?.id===entry.p.modelConfig.id&&selected.revision===entry.modelRevision;}
`+point);
r('model:CFG.model,gateway:',"model:CFG.model,models:Object.keys(MODELS.catalog.MODELS).map(id=>MODELS.publicProfile(MODELS.resolve(id))),gateway:");
r("limits:{recentMessages:40,inputBudget:'不限（只按模型上下文上限保护）',modelContextTokens:1000000,maxOutputTokens:2400},costStatus:COST_STATUS", "limits:{recentMessages:40,inputBudget:'按所选模型容量保护',modelContextTokens:MODELS.resolve().contextTokens,maxOutputTokens:MODELS.resolve().maxOutputTokens},costStatus:MODELS.resolve().priceStatus");
r("const identified=identify(input);input={...input,shop:identified.names[0]};", "const modelConfig=MODELS.resolve(input.modelId),selected=selectModel({...input,modelId:modelConfig.id});if(!selected.ok)throw Error(selected.code);const identified=identify(input);input={...input,modelId:modelConfig.id,shop:identified.names[0]};");
r('at:clock(),consumed:false}', 'at:clock(),consumed:false,modelRevision:selected.revision}');
r('previewId,requestId,model:CFG.model,inputPreview:p.request', 'previewId,requestId,model:modelConfig.id,modelProfile:MODELS.publicProfile(modelConfig),inputPreview:p.request');
r("DECISION_PENDING:'", "AI_MODEL_NOT_ALLOWED:'仅允许Haiku 4.5和Sonnet 5.5，请重新选择模型。',AI_MODEL_CONFIG:'所选模型配置无效，请核对配套服务。',AI_MODEL_SELECTION_CHANGED:'模型选择已变化，旧预览或迟到结果已丢弃，请重新点击推荐。',DECISION_PENDING:'");
r('let p,entry,ownsActive=false;', 'let p,entry,ownsActive=false,modelConfig;');
r('costStatus:COST_STATUS,modelId:CFG.model,', 'costStatus:null,modelId:null,');
r('reason:msg||reason(code),requestId:', "reason:(msg||reason(code))+(modelConfig?.id==='claude-haiku-4-5-20251001'&&row.apiAttempted?' 可手动选择Sonnet 5.5再点击推荐；不会自动调用其他模型。':''),model:row.modelId,requestId:");
r("if(input.manual!==true)throw Error('AI_MANUAL_REQUIRED');", "if(input.modelId!==undefined)MODELS.resolve(input.modelId);if(input.manual!==true)throw Error('AI_MANUAL_REQUIRED');");
r("entry.consumed=true;p=entry.p;", "if(!selectionMatches(entry)||(input.modelId!==undefined&&input.modelId!==entry.p.modelConfig.id))throw Error('AI_MODEL_SELECTION_CHANGED');entry.consumed=true;p=entry.p;modelConfig=p.modelConfig;row.modelId=modelConfig.id;row.costStatus=modelConfig.priceStatus;");
r('row.cost=costOf(row);', "row.cost=MODELS.costOf(row,modelConfig);if(!selectionMatches(entry))throw Error('AI_MODEL_SELECTION_CHANGED');");
r("if(data.model!==CFG.model)", "if(data.model!==modelConfig.id)");
r("输出达到2400 token上限", "输出达到本次模型配置的 token上限");
r('requestId:row.requestId,modelReturned:true,analysis,', 'requestId:row.requestId,model:row.modelId,modelProfile:MODELS.publicProfile(modelConfig),modelReturned:true,analysis,');
r('requestId:row.requestId,model:CFG.model,inputTokens:', 'requestId:row.requestId,model:modelConfig.id,modelProfile:MODELS.publicProfile(modelConfig),inputTokens:');
r('return{preview,reply,status,event:', 'return{preview,reply,status,selectModel,event:');
fs.writeFileSync(p,s);
let server=fs.readFileSync(S+'bd-monitor-server.js','utf8');server=server.replaceAll("'/api/stage1-event']", "'/api/stage1-event','/api/stage1-select-model']");server=server.replace("await STAGE1.reply(value):await STAGE1.event(value)","await STAGE1.reply(value):url.pathname==='/api/stage1-select-model'?STAGE1.selectModel(value):await STAGE1.event(value)");fs.writeFileSync(S+'bd-monitor-server.js',server);

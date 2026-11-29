'use strict';
const catalog=require('./ai-models.js'),CFG=require('./ai-config.json'),FORMAT=require('./reply-output-contract.js');
const ARK=require('./ark-chat.js');
function resolve(id=CFG.model){const base=catalog.requireModel(id);
 if(Object.hasOwn(ARK.INPUT_LIMITS,id))return Object.freeze({...base,protocol:'ark-chat',outputFormat:ARK.FORMAT,baseURL:ARK.BASE_URL,maxInputTokens:ARK.INPUT_LIMITS[id],maxOutputTokens:5000,timeoutMs:90000,pricesPerMillionUSD:null,priceStatus:'按火山方舟账单（人民币）'});
 const p=CFG.models?.[id];if(!p||p.protocol!=='anthropic-messages'||p.baseURL!=='https://model.hzysofti.cn')throw Error('AI_MODEL_CONFIG');
 const contextTokens=p.contextTokens,maxOutputTokens=p.maxOutputTokens,timeoutMs=p.timeoutMs;
 if(!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>90000)throw Error('AI_MODEL_CONFIG');
 if(!Number.isInteger(contextTokens)||contextTokens<8000||contextTokens>base.contextTokens||!Number.isInteger(maxOutputTokens)||maxOutputTokens<1||maxOutputTokens>base.maxSupportedOutputTokens||maxOutputTokens>=contextTokens)throw Error('AI_MODEL_CONFIG');
 return Object.freeze({...base,outputFormat:FORMAT.mode(p.outputFormat),protocol:p.protocol,baseURL:p.baseURL,contextTokens,maxOutputTokens,timeoutMs,pricesPerMillionUSD:p.pricesPerMillionUSD?Object.freeze({...p.pricesPerMillionUSD}):null,priceStatus:p.priceStatus||'未知（待网关账单核对）'});
}
function costOf(row,profile){const p=profile.pricesPerMillionUSD;if(!p||!Number.isFinite(p.input)||!Number.isFinite(p.output)||row.inputTokens==null||row.outputTokens==null)return null;
 if((row.cacheReadTokens||0)>0&&!Number.isFinite(p.cacheRead)||(row.cacheWriteTokens||0)>0&&!Number.isFinite(p.cacheWrite5m))return null;
 return Math.round((row.inputTokens*p.input+row.outputTokens*p.output+(row.cacheReadTokens||0)*(p.cacheRead||0)+(row.cacheWriteTokens||0)*(p.cacheWrite5m||0))/1e6*1e6)/1e6;
}
function publicProfile(p){return {id:p.id,label:p.label,outputContract:FORMAT.info(p),protocol:p.protocol,baseURL:p.baseURL,contextTokens:p.contextTokens,maxOutputTokens:p.maxOutputTokens,timeoutMs:p.timeoutMs,priceStatus:p.priceStatus,limitsSource:p.protocol==='ark-chat'?'火山方舟模型列表': 'Anthropic官方模型规格；网关实际容量未真实验证',nativeThinkingRequested:false,promptCachingRequested:false};}
module.exports={resolve,costOf,publicProfile,catalog};

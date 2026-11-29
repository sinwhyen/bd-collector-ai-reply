'use strict';
// Only the provider's published Messages beta shape is used. No tool execution, repair call or fallback.
const ARK=require('./ark-chat.js');
const MODE='gateway-json-schema-beta',BETA='structured-outputs-2025-11-13',VERSION='bd-reply-schema-v2';
const text={type:'string'},strings={type:'array',items:text};
const analysisProperties={stage:{type:'string',enum:['开场','介绍合作','寄样','收集地址','发货跟进','催发视频','复购 / 长期合作']},intent:text,concerns:strings,confirmedConditions:strings,promises:strings,nextStep:text,conflicts:strings,needsConfirmation:strings,cooperationType:text,scenario:text};
const replyProperties={local:text,en:text,zh:text,why:text,risk:{type:'string',enum:['low','medium','high']},decisionFollowed:{type:'boolean'}};
const resultProperties={
 replies:{type:'array',items:{type:'object',properties:replyProperties,required:Object.keys(replyProperties),additionalProperties:false}},
 analysis:{type:'object',properties:analysisProperties,required:Object.keys(analysisProperties),additionalProperties:false},
 best:{type:'integer',enum:[1,2,3]},
 handoff:{type:'boolean'},
 reason:text
};
const schema={type:'object',properties:resultProperties,required:Object.keys(resultProperties),additionalProperties:false};
// Exactly three candidates is still enforced by the prompt and existing server validator.
// Avoid unsupported minItems/maxItems on older gateway grammar compilers.
function mode(value){const v=value||'text-json';if(!['text-json',MODE,ARK.FORMAT].includes(v))throw Object.assign(Error('AI_OUTPUT_CONFIG'),{code:'AI_OUTPUT_CONFIG'});return v;}
function info(profile){
 if(profile.outputFormat===ARK.FORMAT)return {mode:ARK.FORMAT,schemaVersion:VERSION,betaHeader:null,documented:true,liveVerified:false};
 return{mode:mode(profile.outputFormat),schemaVersion:profile.outputFormat===MODE?VERSION:null,betaHeader:profile.outputFormat===MODE?BETA:null,documented:profile.outputFormat===MODE,liveVerified:false,verificationScope:'公开文档及离线序列化；当前网关/模型真实兼容待验证'};}
function request(body,profile){
 if(profile.outputFormat===ARK.FORMAT)return ARK.buildRequest(body,schema);
 return mode(profile.outputFormat)===MODE?{...body,output_format:{type:'json_schema',schema:JSON.parse(JSON.stringify(schema))}}:body;}
function options(profile){return mode(profile.outputFormat)===MODE?{headers:{'anthropic-beta':BETA}}:{};}
module.exports={MODE,BETA,VERSION,schema,mode,info,request,options};

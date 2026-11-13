'use strict';
const P=require('./stage1-privacy.js');
const stops=new Set(['end_turn','max_tokens','stop_sequence','tool_use','pause_turn','refusal']);
const blocks=new Set(['text','thinking','redacted_thinking','tool_use','server_tool_use']);
function decode(data){
 const content=Array.isArray(data?.content)?data.content:[],text=content.filter(b=>b?.type==='text'&&typeof b.text==='string'),raw=text.map(b=>b.text).join('');
 const diagnostics={stopReason:stops.has(data?.stop_reason)?data.stop_reason:data?.stop_reason==null?'missing':'unknown',contentIsArray:Array.isArray(data?.content),contentBlockCount:content.length,blockTypes:[...new Set(content.map(b=>blocks.has(b?.type)?b.type:'unknown'))],textBlockCount:text.length,textCharacters:raw.length,startsWithObject:raw.trimStart().startsWith('{'),endsWithObject:raw.trimEnd().endsWith('}'),parseMode:null,jsonCandidates:0,validJSONObjects:0,hasRepliesArray:false};
 function fail(code){throw Object.assign(Error(code),{code,responseFormat:diagnostics});}
 if(diagnostics.stopReason==='max_tokens')fail('AI_OUTPUT_TRUNCATED');
 if(diagnostics.stopReason==='refusal')fail('AI_OUTPUT_REFUSAL');
 if(!diagnostics.contentIsArray)fail('AI_OUTPUT_SHAPE');
 if(!raw.trim())fail('AI_OUTPUT_EMPTY');
 try{return{output:P.splitJSON(raw,diagnostics),diagnostics};}
 catch(e){fail(e.code==='AI_OUTPUT_TOO_LARGE'?'AI_OUTPUT_TOO_LARGE':diagnostics.validJSONObjects>0?'AI_JSON_SCHEMA':'AI_JSON_PARSE');}
}
module.exports={decode};

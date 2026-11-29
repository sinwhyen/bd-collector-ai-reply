// Reply model allowlist only. No auto fallback and no credentials.
(function(g){'use strict';
 const DEFAULT='claude-haiku-4-5-20251001';
 const MODELS=Object.freeze({
  'claude-haiku-4-5-20251001':Object.freeze({id:'claude-haiku-4-5-20251001',label:'Haiku 4.5（日常回复，默认）',contextTokens:200000,maxSupportedOutputTokens:64000}),
  'doubao-seed-2-1-lite-260915':Object.freeze({id:'doubao-seed-2-1-lite-260915',label:'豆包 Seed 2.1 Lite（火山方舟）',contextTokens:1024000,maxSupportedOutputTokens:256000}),
  'doubao-seed-2-0-lite-260428':Object.freeze({id:'doubao-seed-2-0-lite-260428',label:'豆包 Seed 2.0 Lite（火山方舟）',contextTokens:256000,maxSupportedOutputTokens:128000}),
  'claude-sonnet-5-5':Object.freeze({id:'claude-sonnet-5-5',label:'Sonnet 5.5（复杂对话）',contextTokens:1000000,maxSupportedOutputTokens:128000})
 });
 function requireModel(id=DEFAULT){if(!Object.hasOwn(MODELS,id))throw Object.assign(new Error('AI_MODEL_NOT_ALLOWED'),{code:'AI_MODEL_NOT_ALLOWED'});return MODELS[id];}
 const api={DEFAULT,MODELS,requireModel};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.BDC_AI_MODELS=api;
})(typeof globalThis!=='undefined'?globalThis:this);

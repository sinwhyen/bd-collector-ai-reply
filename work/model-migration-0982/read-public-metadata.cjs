'use strict';
// Public documentation/model metadata GET only. No .env, authentication, chat or model invocation.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const service=path.resolve('outputs/BD监控-0.9.81');
const policy=require(service+'/ai-proxy-route.js').read(require(service+'/network/proxy-policy.cjs').readPolicy);
const proxy='http://'+policy.route.host+':'+policy.route.port,origin='https://model.hzysofti.cn';
const results=[];
for(const route of ['/api/status','/api/pricing','/v1/models']){
 const out=cp.spawnSync('/usr/bin/curl',['--proxy',proxy,'--noproxy','','--proto','=https','--max-time','15','--max-filesize','4000000','--silent','--show-error','--write-out','\n%{http_code}',origin+route],{encoding:'utf8',maxBuffer:5*1024*1024});
 const raw=out.stdout||'',cut=raw.lastIndexOf('\n');let data;try{data=JSON.parse(raw.slice(0,cut));}catch{}
 const row={route,method:'GET',authenticationSent:false,httpStatus:Number(raw.slice(cut+1))||null,curlExit:out.status};
 if(route==='/api/status'&&data){const s=data.data||{};row.documentation={system_name:s.system_name,version:s.version,docs_link:s.docs_link,api_info:s.api_info};}
 if(route==='/api/pricing'&&data){fs.writeFileSync(__dirname+'/public-pricing.json',JSON.stringify(data,null,2));row.topLevelKeys=Object.keys(data);row.endpointDefinitions=data.supported_endpoint;row.matches=(Array.isArray(data.data)?data.data:[]).filter(x=>/5[.-]6|terra/i.test(x.model_name||x.id||'')).map(x=>x);}
 if(route==='/v1/models'&&data){row.success=data.success;row.error=data.error?{type:data.error.type,code:data.error.code}:undefined;row.matches=(data.data||[]).filter?.(x=>/5[.-]6|terra/i.test(x.id||''));}
 results.push(row);console.log(JSON.stringify(row));
}
fs.writeFileSync(__dirname+'/public-metadata-results.json',JSON.stringify({at:new Date().toISOString(),origin,proxy:require(service+'/ai-proxy-route.js').describe(policy),paidCalls:0,results},null,2));

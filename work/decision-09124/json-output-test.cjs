'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert/strict');
const S=path.resolve('outputs/BD监控-0.9.124'),P=require(S+'/stage1-privacy.js'),O=require(S+'/model-output.js'),C=require(S+'/stage1-context.js'),{createStage1}=require(S+'/stage1-service.js');let n=0;
const test=async(name,fn)=>{await fn();n++;console.log('PASS',name);};
const r={local:'Dear, thank you for your interest. Please let us know your question about the process.',en:'Dear, thank you for your interest. Please let us know your question about the process.',zh:'亲爱的，感谢关注，请告诉我们你对流程的问题。',why:'STD1',risk:'low',decisionFollowed:true},good={analysis:{stage:'寄样'},replies:[r,r,r],best:1,handoff:false,reason:''};
const data=(text,stop='end_turn')=>({stop_reason:stop,content:[{type:'text',text}]});
(async()=>{
 await test('normal JSON survives unchanged with complete schema',()=>assert.deepEqual(O.decode(data(JSON.stringify(good))).output,good));
 await test('Markdown/prose wrapper still extracts exact original object',()=>assert.deepEqual(O.decode(data('Here is the reply:\n```json\n'+JSON.stringify(good)+'\n```')).output,good));
 await test('double-encoded valid JSON string can be decoded safely',()=>assert.deepEqual(O.decode(data(JSON.stringify(JSON.stringify(good)))).output,good));
 await test('valid result/data envelope can be unwrapped without inventing fields',()=>{for(const key of ['result','data','output'])assert.deepEqual(O.decode(data(JSON.stringify({[key]:good}))).output,good);});
 await test('escaped braces/quotes, Unicode, newlines, backslashes remain exact',()=>{const x={...good,replies:[{...r,local:'"{hello}" \\ quote: " and }\nภาษาไทย 中文 😀'}]};assert.deepEqual(P.splitJSON('```json\n'+JSON.stringify(x)+'\n```'),x);});
 await test('multiple text blocks combine before parsing without losing JSON punctuation',()=>{const s=JSON.stringify(good,null,2),i=s.indexOf('\n');assert.deepEqual(O.decode({content:[{type:'text',text:s.slice(0,i)},{type:'text',text:s.slice(i+1)}],stop_reason:'end_turn'}).output,good);});
 await test('text blocks split inside a quoted string are reassembled exactly',()=>{const a=JSON.stringify(good),i=a.indexOf('Dear')+2;assert.deepEqual(O.decode({content:[{type:'text',text:a.slice(0,i)},{type:'text',text:a.slice(i)}],stop_reason:'end_turn'}).output,good);});
 await test('malformed JSON not repaired, guessed, or executed',()=>{assert.throws(()=>O.decode(data('{"replies": [broken}')),e=>e.code==='AI_JSON_PARSE');assert.throws(()=>O.decode(data('process.exit()')),e=>e.code==='AI_JSON_PARSE');});
 await test('valid JSON missing replies has distinct schema error',()=>assert.throws(()=>O.decode(data('{"candidates":[]}')),e=>e.code==='AI_JSON_SCHEMA'&&e.responseFormat.validJSONObjects>0));
 await test('truncated, refused, empty, wrong content shape are distinct errors',()=>{for(const [x,code]of [[data('{"replies":','max_tokens'),'AI_OUTPUT_TRUNCATED'],[data('','refusal'),'AI_OUTPUT_REFUSAL'],[{content:[{type:'tool_use',input:{secret:'NOT_LOGGED'}}]},'AI_OUTPUT_EMPTY'],[{content:'wrong'},'AI_OUTPUT_SHAPE']])assert.throws(()=>O.decode(x),e=>e.code===code);});
 await test('untrusted dynamic block types and stop reason are not logged',()=>{try{O.decode({content:[{type:'PRIVATE_USERNAME'}],stop_reason:'PRIVATE_TOKEN'})}catch(e){assert(!JSON.stringify(e.responseFormat).includes('PRIVATE'));}});
 await test('oversized/deep input bounded with no raw text in error',()=>{assert.throws(()=>O.decode(data('x'.repeat(2097153))),e=>e.code==='AI_OUTPUT_TOO_LARGE');assert.throws(()=>P.splitJSON('{'.repeat(3000)));});
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'bd83-json-'));for(const f of ['reply-lib.js','gateway-smoke-proof.json','stage1-settings.json','human-test-manuals.json'])fs.copyFileSync(S+'/'+f,tmp+'/'+f);fs.symlinkSync(S+'/local-knowledge',tmp+'/local-knowledge','dir');let calls=0,textMode='wrapped';
 const svc=createStage1({root:tmp,policyReader:()=>({route:{kind:'http-connect',host:'127.0.0.1',port:10900}}),clientFactory:async()=>({messages:{create:q=>({withResponse:async()=>{calls++;return{response:{status:200},request_id:'mock83',data:{...data(textMode==='wrapped'?JSON.stringify(JSON.stringify(good)):textMode==='bad'?'NOT_JSON_PRIVATE_TEST':'{"candidates":[]}',textMode==='cut'?'max_tokens':'end_turn'),model:q.model,usage:{input_tokens:9210,output_tokens:788}}};}})}})});
 const input={clientId:'mock83',conversationToken:'mock83',shopCode:'PH',shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',context:C.prepare([{sender:'creator',text:'Hello, may I request a sample to collaborate?'}])};
 async function send(){const p=await svc.preview(input);assert(p.ok);return svc.reply({clientId:'mock83',conversationToken:'mock83',manual:true,modelId:p.model,previewId:p.previewId});}
 try{
 await test('actual preview→SDK mock→safe cards accepts double encoding',async()=>{const out=await send();assert(out.ok,JSON.stringify(out));assert.equal(out.replies.length,3);assert(out.replies.every(c=>!c.blocked));});
 await test('parse failure makes exactly one attempt, preserves usage and shape only',async()=>{textMode='bad';const before=calls,out=await send();assert.equal(out.code,'AI_JSON_PARSE');assert.equal(calls,before+1);assert.equal(out.diagnostics.responseFormat.stopReason,'end_turn');const rows=fs.readFileSync(tmp+'/stage1-calls.jsonl','utf8').trim().split('\n').map(JSON.parse);const last=rows.at(-1);assert.equal(last.inputTokens,9210);assert.equal(last.outputTokens,788);assert(last.responseFormat.textCharacters>0);assert(!JSON.stringify(last).includes('NOT_JSON_PRIVATE_TEST'));assert(!JSON.stringify(last).includes(r.local));});
 await test('schema and truncation reach UI diagnostics distinctly, never retry',async()=>{for(const [mode,code]of [['schema','AI_JSON_SCHEMA'],['cut','AI_OUTPUT_TRUNCATED']]){textMode=mode;const before=calls,out=await send();assert.equal(out.code,code);assert.equal(calls,before+1);assert(out.diagnostics.responseFormat);}});
 await test('free shipment actual service retains flagged refund drafts without retry, keeps send warnings',async()=>{
 textMode='wrapped';input.context=C.prepare([{sender:'bd',text:'Dear, the products are already packed and will be shipped tomorrow. Each product requires three promotional videos. Include the product link and send the video and its code.'},{sender:'creator',text:'Okay dear, I will make the videos.'}]);
 const old=good.replies;const bad={...r,en:'I will process your refund after the video.',local:'I will process your refund after the video.',zh:'视频完成后为你退款。'};const safe={...r,en:'Dear, once you receive the samples, please make three videos for each product with the product link.',local:'Please send the video codes when ready.',zh:'收到后请为每款商品拍三个视频并挂产品链接。'};
 good.replies=[bad,safe,bad];const before=calls,out=await send();assert(out.ok);assert.equal(calls,before+1);assert.equal(out.replies.length,3);assert(out.replies[0].blocked);assert(!out.replies[1].decisionIssues.length);assert(out.validationMessage.includes('保留AI正文'));assert.equal(out.best,1);
 good.replies=[bad,bad,bad];const next=await send();assert(next.ok);assert.equal(next.replies.length,3);assert(next.replies.every(c=>c.blocked));assert(next.validationMessage.includes('3条'));good.replies=old;
 });
 await test('qualified request transmits actual status and internal-only instruction',()=>{
 input.context=C.prepare([{sender:'creator',text:'I am interested in free samples but prefer not to pay upfront.'}]);input.context.creatorQualification={unitsSold:1899,fulfillmentRate:96.29,videoMax:4170,result:'pass'};
 const mat=require(S+'/stage1-materials.js').createMaterials({root:tmp}).prepare(input);
 assert.equal(mat.decision.qualification.status,'pass');assert.equal(mat.requestData.cooperation.qualification.unitsSold,1899);assert.equal(mat.requestData.qualificationCommunication.internalOnly,true);assert(mat.request.system.includes('资质pass代表已核查'));assert(!mat.request.system.includes('说明会先确认后再回复'));
 });
 await test('qualification drafts retained with warnings in actual service, legitimate order request retained, no retry',async()=>{
 const old=good.replies;good.replies=[{...r,en:'Let me complete your account verification first.',zh:'请等待账号审核。'},{...r,en:'Please provide account performance data first.',zh:'请提供销量截图。'},{...r,en:'Thank you. Please send the order number and order screenshot.',zh:'请发订单号和订单截图。'}];
 const before=calls,out=await send();assert(out.ok);assert.equal(calls,before+1);assert.equal(out.replies.length,3);assert(out.replies[0].blocked);assert(out.replies[1].blocked);assert(!out.replies[2].decisionIssues.length);assert(out.validationMessage.includes('保留AI正文'));good.replies=old;
 });
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
 fs.writeFileSync(__dirname+'/json-output-results.json',JSON.stringify({passed:n,mockCalls:calls,realModelCalls:0,realMessagesSent:0},null,2));console.log({passed:n,mockCalls:calls,realModelCalls:0});
})().catch(e=>{console.error(e);process.exitCode=1;});

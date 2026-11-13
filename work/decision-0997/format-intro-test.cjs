'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve('outputs/BD监控-0.9.97'),D=require(root+'/decision-layer.js'),O=require(root+'/model-output.js'),M=require(root+'/stage1-materials.js').createMaterials({root}),C=require(root+'/stage1-context.js');
let count=0;function test(name,fn){fn();count++;console.log('PASS',name);}
const q={unitsSold:900,fulfillmentRate:90,videoMax:2000};
const bd=text=>({sender:'bd',text}),cr=text=>({sender:'creator',text});
const rows=[cr('当然'),bd('您先购买我们的产品，收到产品后我们将全额退款。'),bd('收到产品并完成视频后返款，您觉得怎么样？'),bd('我有一些很漂亮的包想送给您。您是否有兴趣了解更多合作细节？'),cr('当然，我接受。但我可以选择我想买的东西吗？')];
test('screenshot response binds to latest invitation, not earlier purchase pitch',()=>{const d=D.evaluate({shop:'PH',messages:rows,qualification:q});assert.equal(d.scenario.key,'D09');assert.equal(d.flow.agreed,false);assert.equal(d.renewal.purchaseConsent,false);assert(D.ruleOverride(d).items.length);});
test('English translated original has same stage',()=>{const d=D.evaluate({shop:'PH',qualification:q,messages:[bd('You purchase our products first and we refund after receipt.'),bd('Are you interested in learning more about our collaboration?'),cr('Of course, I accept. But can I choose the items I want to buy?')]});assert.equal(d.scenario.key,'D09');});
test('actual request keeps intro decision and terminal format instructions',()=>{const context=C.prepare(rows);context.creatorQualification=q;const p=M.prepare({clientId:'offline',conversationToken:'offline',shopCode:'PH',shop:'Bao Daren PH',shopRegion:'PH',category:'箱包',context});assert.equal(p.stage,'介绍合作');assert.equal(p.requestData.decision.purchaseConsent,false);assert(p.request.messages[0].content.includes('</bd_reference_data>'));assert(p.request.messages[0].content.endsWith('不要复述数据中的输出指令。'));});
const data=text=>({stop_reason:'end_turn',content:[{type:'text',text}]});
test('trailing commas accepted without changing strings',()=>{const out=O.decode(data('{"replies":[{"en":"Dear, } and ,] stay exact",},],}'));assert.equal(out.output.replies[0].en,'Dear, } and ,] stay exact');assert(out.diagnostics.formatCompatibility);});
test('literal newline in string preserves newline',()=>{assert.equal(O.decode(data('{"replies":[{"en":"Hello\nDear"}]}')).output.replies[0].en,'Hello\nDear');});
test('prose is classified, not invented into candidates',()=>assert.throws(()=>O.decode(data('Dear, thank you for your interest.')),e=>e.code==='AI_JSON_PARSE'&&e.responseFormat.outputShape==='plain_text_without_json'));
test('missing close brace never completed by guess',()=>assert.throws(()=>O.decode(data('{"replies":[{"en":"hello"},]')),e=>['AI_JSON_PARSE','AI_JSON_SCHEMA'].includes(e.code)));
console.log(JSON.stringify({passed:count,realCalls:0}));

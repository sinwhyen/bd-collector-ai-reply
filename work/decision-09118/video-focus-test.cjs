const A=require('assert/strict'),path=require('path'),root=path.resolve('outputs/BD监控-0.9.118'),D=require(root+'/decision-layer'),C=require(root+'/stage1-context'),M=require(root+'/stage1-materials').createMaterials({root});
const bd=text=>({sender:'bd',text}),cr=text=>({sender:'creator',text}),run=messages=>D.evaluate({shop:'PH',messages,qualification:{unitsSold:600,fulfillmentRate:80,videoMax:2000}});
const rows=[bd('I want to collaborate with you with a free sample.'),cr('Yes I want'),bd('Sorry, our bulk mailing list had a problem. Please ignore this message.'),bd('Please send your video and ad code when ready.'),bd('Have you received all our product samples? Please record a video for each product. Thank you for your cooperation.'),cr('Okay, please wait.')];
let n=0;function test(name,f){f();n++;console.log('PASS',name)}
test('latest task overrides old invitation',()=>{const d=run(rows);A.equal(d.workflow,'video_followup_acknowledgement');A.equal(d.renewal.matched,false);A.equal(d.freeSample.matched,false);A.equal(d.videoFocus.receiptConfirmed,false);});
test('Chinese screenshot',()=>A.equal(run([bd('抱歉，请忽略群发消息。'),bd('请问收到样品了吗？请为每个产品单独录制视频，感谢您的配合。'),cr('好的，你等着。')]).workflow,'video_followup_acknowledgement'));
test('not new sample request',()=>A.notEqual(run([...rows.slice(0,-1),cr('Okay, but can I have another sample?')]).workflow,'video_followup_acknowledgement'));
test('not published evidence',()=>A.notEqual(run([...rows.slice(0,-1),cr('Yes, I already posted the video.')]).workflow,'video_followup_acknowledgement'));
test('not refund acknowledgement',()=>A.notEqual(run([bd('Send your video so I can process the refund.'),cr('Okay')]).workflow,'video_followup_acknowledgement'));
test('manual override preserved',()=>A.equal(D.evaluate({shop:'PH',messages:rows,override:'buy_sample_refund'}).code,'buy_sample_refund'));
test('actual request has matching standards and no stale scene',()=>{const context=C.prepare(rows),p=M.prepare({clientId:'mock',conversationToken:'mock',shopCode:'PH',context});A.equal(p.decision.workflow,'video_followup_acknowledgement');A.equal(p.requestData.decisionPolicy.shipmentConfirmed,false);A.equal(p.requestData.cases.length,0);A(!p.requestData.scenarioLibrary);A(p.requestData.standardReplies.every(x=>x.sourceId==='VIDEO-ACK'));A(p.request.system.includes('当前videoFocus'));});
test('qualification skipped only for focused task',()=>A.equal(require('../../outputs/bd-collector-step1-0.9.118/followup-qualification').evaluate(rows,run(rows)).skip,true));
console.log({passed:n,modelCalls:0});

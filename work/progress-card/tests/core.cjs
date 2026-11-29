'use strict';
const assert = require('node:assert/strict');
const {assess,correct} = require('../shared/progress-card');
const b=text=>({sender:'bd',text}), c=text=>({sender:'creator',text});
const shop='PH',creator='fixture-first';
const offer=b('You can buy the samples first and we will refund the amount after the videos.');
const answer=b("Within 24 hours after we verify all three video links, you’ll get your money back.");
const accepted=c('I agree to buy the samples.');
const resolve=(messages,extra={})=>assess({shop,creator,messages,...extra});
const change=(messages,stage,extra={})=>correct({shop,creator,messages,stage,...extra});
const phase=x=>x.view.stage;
const checks=[];
function test(label,fn){fn();checks.push(label);}

test('Interrupted buyer consent is remembered when replayed or appending actual new messages',()=>{
  const tail=[offer,c('When do I get a refund?'), answer];
  for(const consent of [accepted,c('我同意')]){
    assert.equal(phase(resolve([...tail,consent])),'agreed');
    let state=resolve([offer]);
    state=resolve(tail,{record:state.record});assert.equal(phase(state),'negotiating');
    state=resolve([answer,consent],{record:state.record});assert.equal(phase(state),'agreed');
    assert.deepEqual(resolve([answer,consent],{record:state.record}),state);
  }
});
test('Only sent messages change the card; unendorsed/linkless or unrelated conversations do not advance',()=>{
  assert.equal(phase(resolve([offer,{...accepted,status:'filled'}])),'negotiating');
  assert.equal(phase(resolve([c('I just paid for my order'),b('Your free sample will arrive soon.')])), 'unconfirmed');
  assert.equal(phase(resolve([offer,b('Would you like to join our commission campaign?'),c('OK')])), 'negotiating');
  assert.equal(phase(resolve([offer,b('Would you like to join our commission campaign?'),c('我同意')])), 'negotiating');
  assert.equal(phase(resolve([offer,accepted,b('I will send you the product link.')])), 'agreed');
});
test('Real shopping link and proof progress through coupon to reported payment; verification remains human',()=>{
  const rows=[offer,accepted,b('Here is our selection link: https://shop.invalid/products')];
  assert.equal(phase(resolve(rows)),'picking');
  rows.push(c('Here is my shopping cart screenshot.'));assert.equal(phase(resolve(rows)),'cart');
  rows.push(b('Tap the coupon and check your cart.'));assert.equal(phase(resolve(rows)),'coupon');
  rows.push(c('The final price is PHP 300'));assert.equal(phase(resolve(rows)),'price_review');
  rows.push(c('I have not paid yet.'));assert.equal(phase(resolve(rows)),'price_review');
  rows.push(c("I've just paid."));assert.equal(phase(resolve(rows)),'paid_reported');
  rows.push(c('I received the parcel.'));assert.equal(phase(resolve(rows)),'delivered');
  rows.push(c('I posted three videos.'));assert.equal(phase(resolve(rows)),'videos_reported');
  rows.push(c('I received the refund.'),b('Thanks for your videos!'));assert.equal(phase(resolve(rows)),'videos_reported');
});
test('History refresh and old backfill do not undo edits. Explicit new round ignores all prior evidence.',()=>{
  const rows=[offer,accepted,b('Here is your product link https://shop.invalid/a')];
  const manual=change(rows,'refunded',{note:'internal only'});
  assert.deepEqual(resolve(rows,{record:manual.record}).view,manual.view);
  assert.equal(phase(resolve([offer,accepted],{record:manual.record})),'refunded');
  assert.equal(phase(resolve([...rows,c('I agree to buy the samples.')],{record:manual.record})),'refunded');
  const next=change(rows,'unconfirmed',{record:manual.record,newRound:true});
  assert.equal(next.view.round,2);assert.equal(phase(resolve(rows,{record:next.record})),'unconfirmed');
  assert.equal(phase(resolve([...rows,offer,accepted],{record:next.record})),'agreed');
  const auto=resolve([...rows,b('Would you like to start a new collaboration to buy samples for a refund?')],{record:manual.record});
  assert.equal(auto.view.round,2);assert.equal(phase(auto),'negotiating');
});
test('Records are scoped by creator and shop, lessons by shop',()=>{
  const result=change([offer,accepted],'materials');
  assert.equal(phase(resolve([],{record:result.record,creator:'fixture-second'})),'unconfirmed');
  assert.equal(phase(resolve([],{record:result.record,shop:'VN'})),'unconfirmed');
  assert.throws(()=>change([],'refunded',{creator:''}));
});
test('Correction learned for a weak acknowledgment without overriding explicit buy consent or another BD context',()=>{
  const rows=[offer,c('OK')],lesson=change(rows,'negotiating');
  assert.equal(phase(resolve(rows)), 'agreed');
  const second=resolve(rows,{lessons:lesson.lessons,creator:'fixture-second'});
  assert.equal(phase(second),'negotiating');assert.equal(second.view.origin,'learned');
  assert.equal(phase(resolve([offer,accepted],{lessons:lesson.lessons})),'agreed');
  assert.equal(phase(resolve(rows,{lessons:lesson.lessons,shop:'TH'})),'agreed');
  const safe=resolve(rows,{lessons:lesson.lessons,decision:{humanReview:{required:true}}});
  assert.notEqual(safe.view.origin,'learned');
});
test('Novel exact expression can produce a scoped suggestion, with no raw words or private data in lessons',()=>{
  const rows=[offer,c("Game po, let’s do it!")];
  const edit=change(rows,'agreed',{note:'private note 900001'});
  assert.equal(edit.lessons.length,1);
  assert.equal(phase(resolve(rows,{lessons:edit.lessons})),'negotiating');
  assert.equal(resolve(rows,{lessons:edit.lessons}).view.suggestion.stage,'agreed');
  assert.equal(resolve([offer,c('something completely different')],{lessons:edit.lessons}).view.suggestion,null);
  assert.equal(resolve([offer,answer,rows[1]],{lessons:edit.lessons}).view.suggestion,null);
  assert.doesNotMatch(JSON.stringify(edit.lessons),/Game|game|fixture-first|900001|private note/);
});
test('Local evidence is needed for learning; conflicting independent corrections abstain; edits to same example replace',()=>{
  assert.equal(change([],'refunded').lessons.length,0);
  const rows=[offer,c('OK')], first=change(rows,'negotiating');
  const next=change(rows,'agreed',{lessons:first.lessons,record:first.record});
  assert.equal(next.lessons.length,1);
  const disagree=change(rows,'agreed',{creator:'fixture-second',lessons:first.lessons});
  const third=resolve(rows,{creator:'third',lessons:disagree.lessons});
  assert.equal(third.view.origin,'auto');assert.equal(third.view.suggestion,null);
  const advanced=change(rows,'refund_due');
  const candidate=resolve(rows,{lessons:advanced.lessons});
  assert.equal(phase(candidate),'agreed');assert.equal(candidate.view.suggestion.stage,'refund_due');
});
test('Disjoint messages with reliable ordered timestamps resume, old/undated history cannot advance',()=>{
  const dated=(m,min)=>({...m,time:'2026-11-24T10:'+min+':00Z'});
  const prev=resolve([dated(offer,'00')]);
  assert.equal(phase(resolve([dated(accepted,'30')],{record:prev.record})),'agreed');
  assert.equal(phase(resolve([dated(accepted,'00')],{record:prev.record})),'negotiating');
  assert.equal(phase(resolve([accepted],{record:prev.record})),'negotiating');
});
test('A refusal after agreement reopens negotiation; a separate question does not erase a paid report',()=>{
  assert.equal(phase(resolve([offer,accepted,c('I only want a free sample. I will not pay first.')])), 'negotiating');
  assert.equal(phase(resolve([offer,accepted,c('I just paid. What happens next?')])), 'paid_reported');
  assert.equal(phase(resolve([offer,accepted,c('I already paid?')])), 'agreed');
  assert.equal(phase(resolve([offer,accepted,c('If I paid today, what happens next?')])), 'agreed');
});
test('Textless product cards and images use the same flags supplied by the content script',()=>{
  for (const flag of ['productOnly','productLinkProvided']){
    const rows=[offer,accepted,{...b(''),[flag]:true}];
    assert.equal(phase(resolve(rows)),'picking');
    assert.equal(phase(resolve([offer,accepted,{...c(''),[flag]:true}])),'agreed');
    const image={...c(''),hasImage:true};
    assert.equal(phase(resolve([...rows,image])),'picking');
    rows.push(b('Please send a screenshot of your shopping cart.'),image);
    assert.equal(phase(resolve(rows)),'cart');
    rows.push(b('Tap the coupon to apply it.'),b('Please send a screenshot of the final price.'),image);
    assert.equal(phase(resolve(rows)),'price_review');
    rows.push(b('Please send a screenshot of payment.'),image);
    assert.equal(phase(resolve(rows)),'price_review');
    const verified=change(rows,'refund_due');
    assert.equal(phase(resolve([...rows,b('Please send a screenshot of the refund.'),image],{record:verified.record})), 'refund_due');
  }
});
test('Mixed creator turns preserve confirmed agreement without treating hypotheticals or later refusal as consent',()=>{
  for(const text of ['I agree to buy the samples. When will you refund me?','我同意买样。要多久退款？']){
    const result=resolve([offer,c(text)]);
    assert.equal(phase(result),'agreed');
    assert.equal(result.record.lastExample.kind,'refund_question');
  }
  for(const text of ['If I agree to buy the samples, how long will the refund take?',
                     'I agree to buy the samples only if you pay me up front.',
                     '我同意买样的话，要多久退款？','I agree to buy the samples. Actually I will not buy them.',
                     '我同意买样。不过我改主意了，我不买了。什么时候有免费样品？']){
    assert.equal(phase(resolve([offer,c(text)])),'negotiating',text);
  }
});
console.log('Passed '+checks.length+' progress and correction scenario groups');

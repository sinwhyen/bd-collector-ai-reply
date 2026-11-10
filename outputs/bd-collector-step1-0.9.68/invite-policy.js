(function(g){
 'use strict';
 const flat=x=>String(x||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,'');
 // Only bottom composer replacement text may call notice(). Chat history is never a restriction source.
 const BLOCKED=/你已被屏蔽|blocked/i;
 const LIMIT=/每周最多可以向未联系达人发送5条消息|每週最多可以向未聯繫達人發送5條消息/i;
 function notice(text,hasEditor=false){
  if(hasEditor)return '';
  const x=flat(text),weekly=LIMIT.test(x)||(/5messages/i.test(x)&&/(?:perweek|aweek|eachweek|weekly)/i.test(x));
  return BLOCKED.test(x)?'已被屏蔽，跳过':weekly?'本周已达 5 条上限，跳过':'';
 }
 function messageTime(m){
  const value=m.at||m.timestamp||(m.date?(m.date+'T'+(m.time||'00:00')+':00'):'');
  const t=typeof value==='number'?value:Date.parse(value);return Number.isFinite(t)?t:null;
 }
 function matches(m,step){
  const text=flat(m.text);
  if(step.type==='text')return !!flat(step.text)&&text===flat(step.text);
  if(step.type==='poster')return !!m.images?.length||/^\[(图片|视频|图片\/媒体)\]$/.test(text);
  return !!step.id&&text.includes(step.id)||!!step.title&&flat(step.title).length>=4&&text.includes(flat(step.title));
 }
 function analyze(messages,record,skipReplied=true){
  let baseline=-1,source='last-bd';
  if(record){
   const steps=(record.steps||[]).filter(s=>s.ok!==false);
   for(let s=steps.length-1;s>=0&&baseline<0;s--){
    const candidates=messages.map((m,i)=>({m,i})).filter(x=>x.m.sender==='bd'&&matches(x.m,steps[s]));
    const at=Date.parse(steps[s].at||record.at),timed=candidates.filter(x=>messageTime(x.m)!==null&&Number.isFinite(at)&&Math.abs(messageTime(x.m)-at)<=120000);
    const selected=(timed.length?timed:candidates).at(-1);if(selected){baseline=selected.i;source='record-content/time';}
   }
   if(baseline<0){
    const at=Date.parse(record.at);
    for(let i=0;i<messages.length;i++)if(messages[i].sender==='bd'&&messageTime(messages[i])!==null&&Math.abs(messageTime(messages[i])-at)<=120000){baseline=i;source='record-time';}
   }
  }
  if(baseline<0)for(let i=messages.length-1;i>=0;i--)if(messages[i].sender==='bd'){baseline=i;break;}
  const recordAt=Date.parse(record?.at||'');
  const replied=baseline>=0&&messages.slice(baseline+1).some(m=>m.sender==='creator')||Number.isFinite(recordAt)&&messages.some(m=>m.sender==='creator'&&messageTime(m)!==null&&messageTime(m)>recordAt);
  return {baseline,source,replied,reason:skipReplied&&replied?'已回复，跳过':''};
 }
 const uncertain=record=>!!record&&['sending','unconfirmed','partial'].includes(record.status);
 function stats(results,real){return {sentCount:real?results.filter(r=>r.kind==='成功').length:0,
 repliedSkipped:results.filter(r=>r.kind==='跳过'&&r.reason==='已回复，跳过').length,
 blockedSkipped:results.filter(r=>r.kind==='跳过'&&r.reason==='已被屏蔽，跳过').length,
 limitSkipped:results.filter(r=>r.kind==='跳过'&&r.reason==='本周已达 5 条上限，跳过').length,
 partialCount:results.filter(r=>['发了一半','部分成功'].includes(r.kind)).length,
 failedCount:results.filter(r=>r.kind==='失败').length};}
 g.BDC_INVITE_POLICY={analyze,uncertain,stats,LIMIT,notice};
})(globalThis);

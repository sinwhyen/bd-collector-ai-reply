require('./reply-lib.js');
const C=require(process.argv[2]||'../conv.json');
const norm=x=>x.replace(/^(星期.,? ?[\d:]+ ?[上下]午 ?(Bao Daren [A-Z]{2})?|(星期.|昨天|\d+月\d+日)[^/]*\/ *Bao Daren TH *\/) */,'').replace(/\s+/g,' ').trim();
const pre=BDC_REPLY.SHOPS[process.argv[3]||'TH'].ENTRIES.map(e=>[e.id,e.th.replace(/\n/g,' ').slice(0,28)]);
let turns=0,covered=0,known=0,hit=0; const miss={};
for(const c of C){const M=c.msgs.map(m=>({sender:m.s==='unknown'?'creator':m.s,text:m.x}));
 for(let i=0;i<M.length;i++){ if(M[i].sender!=='creator')continue; if(i+1<M.length&&M[i+1].sender==='creator')continue;
  const nxt=M.slice(i+1).find(m=>m.sender==='bd'); if(!nxt)continue; turns++;
  const s=BDC_REPLY.suggest(M.slice(0,i+1),3,process.argv[3]||'TH'); if(s.items.length)covered++;
  const t=norm(nxt.text); const ent=pre.find(([id,p])=>t.startsWith(p));
  if(ent){known++; if(s.items.some(e=>e.id===ent[0]))hit++; else {const k=(s.rule||s.reason).slice(0,12)+'→'+ent[0]; miss[k]=(miss[k]||0)+1;}}
 }}
console.log({turns,covered,known,hit});
console.log(Object.entries(miss).sort((a,b)=>b[1]-a[1]).slice(0,25));

const fs=require('fs');
require(require('path').join(__dirname,'msgutil.js'));
const j=JSON.parse(fs.readFileSync(process.argv[2]));
const out=j.records.map(r=>({name:r.creatorName,outcome:r.outcome,note:r.note,hist:r.outcomeHistory,fol:r.followers,prof:{lvl:r.profile&&r.profile.level,cat:r.profile&&r.profile.categories},
 msgs:globalThis.BDC_MSG.normalize(r.messages,r.updatedAt).map(m=>({s:m.sender,t:m.time||'',x:m.text,img:(m.images||[]).length}))}));
fs.writeFileSync(process.argv[3],JSON.stringify(out));

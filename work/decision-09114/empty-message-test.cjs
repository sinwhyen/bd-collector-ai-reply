const A=require('assert/strict'),fs=require('fs'),vm=require('vm');
for(const base of ['bd-collector-step1','BD监控']){
 const src=fs.readFileSync(`outputs/${base}-0.9.114/decision-layer.js`,'utf8');
 const body=src.slice(src.indexOf('function renewedInvitation('),src.indexOf('\nfunction evaluateLegacy('));
 const ctx={hasIntent:()=>false};vm.createContext(ctx);vm.runInContext(body,ctx);
 const helper=body.match(/const bd=.*?;\n/)[0];vm.runInContext(helper+';safeText=txt;safeBD=bd',ctx);
 for(const m of [undefined,null,{}, {text:null}]){A.equal(ctx.safeText(m),'');A.equal(ctx.safeBD(m),false);}console.log('PASS '+base+' null-safe readers');
 const choices=[undefined,null,{sender:'creator',text:'yes'},{sender:'creator',text:'Can I request a sample?'},{sender:'bd',text:'Interested in cooperation?'},{sender:'bd',text:'Free sample invitation expired'}];
 let count=0;for(const a of choices)for(const b of choices)for(const c of choices){A.doesNotThrow(()=>ctx.renewedInvitation([a,b,c]));count++;}console.log('PASS '+base+' '+count+' message combinations');
 A.equal(ctx.renewedInvitation([{sender:'creator',text:'yes'},{sender:'creator',text:'sample'}]).matched,false);console.log('PASS '+base+' no invitation does not imply consent');
}

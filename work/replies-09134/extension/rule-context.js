(function(g){'use strict';
const EMPTY='话术库没有匹配，可以点 AI 推荐';
function scope(convKey,shop,shopChoice){return JSON.stringify([convKey||'',shop||'',shopChoice||'']);}
function hash(text){let a=2166136261,b=2246822519;for(let i=0;i<text.length;i++){const c=text.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b^c,3266489917);}return(a>>>0).toString(36)+(b>>>0).toString(36);}
function inputSignature(messages,shop,scopeKey){const rows=(messages||[]).filter(m=>m&&m.sender!=='system'&&String(m.text||'').trim());let start=0,bd=0;for(let i=rows.length-1;i>=0;i--)if(rows[i].sender==='bd'&&++bd===15){start=i;break;}const relevant=rows.slice(start).map(m=>[m.sender,String(m.text||'').trim(),m.noOrig===true]);return{signature:hash(JSON.stringify([shop,scopeKey,relevant])),sourceMessages:rows.length,relevantMessages:relevant.length,bdMessages:relevant.filter(m=>m[0]==='bd').length,creatorMessages:relevant.filter(m=>m[0]==='creator').length};}
function display(snapshot,{scopeKey,warning='',canFill=true}={}){const same=!!snapshot&&snapshot.scopeKey===scopeKey,items=same&&Array.isArray(snapshot.data?.items)?snapshot.data.items:[];return{items,reason:same&&snapshot.data?.manualRequired?snapshot.data.reason:items.length?snapshot.data.reason:warning||EMPTY,note:items.length?warning:'',rule:same?snapshot.data?.rule||'none':'none',canFill:same&&canFill&&!warning&&!snapshot.data?.manualRequired,signature:same?snapshot.sig||'':'',scopeKey};}
g.BDC_RULE_CONTEXT={scope,inputSignature,display,EMPTY};if(typeof module!=='undefined')module.exports=g.BDC_RULE_CONTEXT;
})(globalThis);

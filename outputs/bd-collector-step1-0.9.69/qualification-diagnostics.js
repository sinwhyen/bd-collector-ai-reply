(function(g){'use strict';
function safeURL(value){try{const u=new URL(value);u.username='';u.password='';u.hash='';for(const k of [...u.searchParams.keys()])if(!['cid','cname','shop_id','shop_region','enter_from'].includes(k))u.searchParams.delete(k);if(u.searchParams.has('cname'))u.searchParams.set('cname','达人');u.pathname=u.pathname.split('/').map(x=>x.length>64||/@|%40/i.test(x)?'[已隐藏]':x).join('/');return u.href;}catch{return'URL不可用';}}
function safeText(s,aliases=[]){const P=g.BDC_STAGE1_PRIVACY;return(P?P.scrub(String(s||''),aliases).text:String(s||'').replace(/https?:\/\/\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[已隐藏]')).replace(/\s+/g,' ').trim().slice(0,200);}
function snapshot(value={},aliases=[]){return{url:safeURL(value.url),title:safeText(value.title,aliases),readyState:['loading','interactive','complete'].includes(value.readyState)?value.readyState:'未知',blocks:Object.fromEntries(['sales','cooperation','videos'].map(k=>[k,{found:value.blocks?.[k]?.found===true,raw:safeText(value.blocks?.[k]?.raw,aliases)}]))};}
g.BDC_QUAL_DIAGNOSTICS={safeURL,safeText,snapshot};if(typeof module!=='undefined')module.exports=g.BDC_QUAL_DIAGNOSTICS;
})(globalThis);

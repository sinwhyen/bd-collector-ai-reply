(function(g){
 'use strict';
 function valid(v){return /^\d+(?:\.\d+){1,3}$/.test(String(v||''));}
 function compare(a,b){if(!valid(a)||!valid(b))return null;const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<Math.max(x.length,y.length);i++)if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0)?1:-1;return 0;}
 const api={valid,compare};g.BDC_UPDATE=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);

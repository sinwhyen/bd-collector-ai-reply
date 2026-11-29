(function(g){'use strict';
// Retry once only when the provider request is known not to have been submitted.
function create({clock=Date.now,settleMs=1500,qualificationWaitMs=35000,retryMs=15000}={}){
 const attempts=new Map();
 let scope='',key='',since=0,opened=0,busy=false;
 function mayStart(s,contextKey){
  const entry=attempts.get(s);
  return !entry||(entry.retryKey===contextKey&&clock()>=entry.retryAt);
 }
 return {
  ready(s){const now=clock();if(scope!==s.scope){scope=s.scope;key='';opened=now;}if(key!==s.key){key=s.key;since=now;}
   if(!scope||!s.key||!s.allowed||busy||!mayStart(scope,s.key)||now-since<settleMs)return false;
   if(!s.qualificationReady&&now-opened<qualificationWaitMs)return false;return true;
  },
  start(s,manual=true,contextKey){
   if(busy||(!manual&&!mayStart(s,contextKey)))return false;
   attempts.set(s,{count:(attempts.get(s)?.count||0)+1,retryAt:Infinity,retryKey:null});
   busy=true;return true;
  },
  retryBeforeSendOnce(s,contextKey){
   const entry=attempts.get(s);
   if(entry?.count!==1||entry.retryKey!==null)return false;
   entry.retryAt=clock()+retryMs;entry.retryKey=contextKey;return true;
  },
  finish(){busy=false;},
  attempted(s){return attempts.has(s);},get busy(){return busy;}
 };
}
const api={create};if(typeof module!=='undefined')module.exports=api;else g.BDC_AUTO_RECOMMEND=api;
})(typeof globalThis!=='undefined'?globalThis:this);

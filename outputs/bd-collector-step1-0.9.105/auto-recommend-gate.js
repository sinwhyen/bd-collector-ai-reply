(function(g){'use strict';
// One automatic attempt per conversation and page session, including failures.
function create({clock=Date.now,settleMs=1500,qualificationWaitMs=35000}={}){
 const attempted=new Set();let scope='',key='',since=0,opened=0,busy=false;
 return {
  ready(s){const now=clock();if(scope!==s.scope){scope=s.scope;key='';opened=now;}if(key!==s.key){key=s.key;since=now;}
   if(!scope||!s.key||!s.allowed||busy||attempted.has(scope)||now-since<settleMs)return false;
   if(!s.qualificationReady&&now-opened<qualificationWaitMs)return false;return true;
  },
  start(s){if(busy)return false;attempted.add(s);busy=true;return true;},
  finish(){busy=false;},
  attempted(s){return attempted.has(s);},get busy(){return busy;}
 };
}
const api={create};if(typeof module!=='undefined')module.exports=api;else g.BDC_AUTO_RECOMMEND=api;
})(typeof globalThis!=='undefined'?globalThis:this);

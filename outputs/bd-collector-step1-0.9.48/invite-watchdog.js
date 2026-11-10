// Background-only watchdog: state persists across service-worker suspension.
const WD='bdInviteWatch:',REC='bdInviteRecovery:',watchTimers=new Map();let watchQueue=Promise.resolve();
const watchSerial=fn=>{const p=watchQueue.catch(()=>{}).then(fn);watchQueue=p;return p;};
async function watchStore(id,state){await chrome.storage.local.set({[WD+id]:state});}
async function watchArm(id,when){clearTimeout(watchTimers.get(id));watchTimers.set(id,setTimeout(()=>watchSerial(()=>watchTick(id)).catch(console.error),Math.max(1,when-Date.now())));await chrome.alarms.create('bd-invite-watch:'+id,{when});}
async function watchClear(id){clearTimeout(watchTimers.get(id));watchTimers.delete(id);await chrome.alarms.clear('bd-invite-watch:'+id);}
async function watchTick(id){
 const s=(await chrome.storage.local.get(WD+id))[WD+id];if(!s||!['watch','ending'].includes(s.mode))return;
 const now=Date.now(),due=s.mode==='watch'?s.at+60000:s.abortAt+20000;if(now<due)return watchArm(id,due);
 if(s.mode==='watch'){
  s.mode='ending';s.abortAt=now;s.reason='卡在「'+s.stage+'」超过 60 秒';await watchStore(id,s);await watchArm(id,now+20000);
  // Never await a hung renderer here: the independent 20-second deadline must remain runnable.
  chrome.tabs.sendMessage(id,{type:'BD_WATCH_ABORT',runId:s.runId,reason:s.reason}).then(reply=>watchSerial(async()=>{
   const current=(await chrome.storage.local.get(WD+id))[WD+id];if(current?.runId!==s.runId||current.mode!=='ending'||!reply?.ok)return;
   current.mode='watch';current.at=Date.now();current.stage='当前达人已结束，等待下一位';await watchStore(id,current);await watchArm(id,current.at+60000);
  })).catch(()=>{});return;
 }
 const cp=s.checkpoint;if(!cp){s.mode='failed';s.endedAt=now;s.reason+='；没有恢复快照，未自动续发';await watchStore(id,s);return watchClear(id);}
 const failed={...cp.plan.items[cp.index],kind:'失败',reason:s.reason+'；页面卡死，已自动刷新'};
 const recovery={id:crypto.randomUUID(),approved:cp.approved,shop:cp.shop,config:cp.config,plan:{...cp.plan,items:cp.plan.items.slice(cp.index+1)},results:[...cp.results,failed],at:now};
 await chrome.storage.local.set({[REC+id]:recovery});s.mode='reloading';s.endedAt=now;s.reason=failed.reason;await watchStore(id,s);await watchClear(id);
 // Old renderer may not run pagehide; release ONLY this execution tab's stale ownership.
 taskQueue=taskQueue.catch(()=>{}).then(async()=>{const owners=(await chrome.storage.session.get('bdTaskOwners')).bdTaskOwners||{};for(const [key,owner]of Object.entries(owners))if(owner.tabId===id)delete owners[key];await chrome.storage.session.set({bdTaskOwners:owners});});await taskQueue;
 try{await chrome.tabs.reload(id);}catch(error){s.mode='failed';s.endedAt=now;s.reason+='；刷新失败：'+error.message;await watchStore(id,s);}
}
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name.startsWith('bd-invite-watch:'))void watchSerial(()=>watchTick(Number(alarm.name.split(':')[1])));});
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(!['BD_WATCH_HEART','BD_WATCH_CHECKPOINT','BD_WATCH_END','BD_WATCH_PEEK','BD_WATCH_TAKE','BD_WATCH_CANCEL','BD_WATCH_IDLE'].includes(msg?.type))return;
 const id=sender.tab?.id||msg.tabId;if(!id||sender.id!==chrome.runtime.id)return;
 if(!sender.tab&&msg.type!=='BD_WATCH_CANCEL')return;
 const job=async()=>{
  if(msg.type==='BD_WATCH_PEEK'){let rec=(await chrome.storage.local.get(REC+id))[REC+id]||null;if(rec&&Date.now()-rec.at>300000){await chrome.storage.local.remove(REC+id);rec=null;}const prior=(await chrome.storage.local.get(WD+id))[WD+id];if(!rec&&prior?.documentId&&sender.documentId&&prior.documentId!==sender.documentId&&['watch','ending'].includes(prior.mode)){prior.mode='cancelled';prior.stage='执行页已手动刷新，原任务停止';await watchStore(id,prior);await watchClear(id);}return {recovery:rec};}
  if(msg.type==='BD_WATCH_TAKE'){const r=(await chrome.storage.local.get(REC+id))[REC+id];if(!r||Date.now()-r.at>300000||r.id!==msg.id||!BDC_TASK_SCOPE.same(r.shop,msg.shop))throw Error('恢复店铺或授权不一致');if(!r.plan.items.length)await chrome.storage.local.remove(REC+id);return {recovery:r};}
  const old=(await chrome.storage.local.get(WD+id))[WD+id];
  if(msg.type==='BD_WATCH_IDLE'){if(old?.runId===msg.runId){old.mode='idle';old.stage='达人已结束，间隔等待';old.at=Date.now();await watchStore(id,old);await watchClear(id);}return {};}
  if(msg.type==='BD_WATCH_END'||msg.type==='BD_WATCH_CANCEL'){
   if(msg.type==='BD_WATCH_END'&&old?.runId!==msg.runId)return {};
   await watchClear(id);if(old){old.mode=msg.type==='BD_WATCH_CANCEL'?'cancelled':/出错|失败/.test(msg.finalStatus||'')?'failed':'done';old.stage=msg.type==='BD_WATCH_CANCEL'?'已停止':msg.finalStatus||'任务已结束';old.endedAt=Date.now();old.startedAt=old.startedAt||msg.startedAt;old.at=old.endedAt;await watchStore(id,old);}if(msg.type==='BD_WATCH_CANCEL'){await chrome.storage.local.remove(REC+id);chrome.tabs.sendMessage(id,{type:'BD_WATCH_CANCELLED'}).catch(()=>{});}return {};
  }
  if(msg.type==='BD_WATCH_CHECKPOINT'){
   if(msg.checkpoint.recoveryId){const recovery=(await chrome.storage.local.get(REC+id))[REC+id];if(recovery?.id!==msg.checkpoint.recoveryId)throw Error('恢复授权已取消');}
   const s={startedAt:old?.runId===msg.runId?old.startedAt||Date.now():Date.now(),documentId:sender.documentId||'',runId:msg.runId,mode:'watch',at:Date.now(),stage:'搜索达人',name:msg.checkpoint.plan.items[msg.checkpoint.index]?.name||'',number:0,kind:'search',checkpoint:msg.checkpoint};await chrome.storage.local.remove(REC+id);await watchStore(id,s);await watchArm(id,s.at+60000);return {};
  }
  if(!old||old.runId!==msg.runId||old.mode!=='watch')return {};
  Object.assign(old,{name:String(msg.name||''),number:Number(msg.number)||0,kind:String(msg.kind||''),stage:String(msg.stage||''),sentAt:Number(msg.time)||Date.now(),at:Date.now()});await watchStore(id,old);await watchArm(id,old.at+60000);return {};
 };
 watchSerial(job).then(result=>reply({ok:true,...result})).catch(e=>reply({ok:false,reason:e.message}));return true;
});
chrome.tabs.onRemoved.addListener(id=>{void watchSerial(async()=>{await watchClear(id);await chrome.storage.local.remove([WD+id,REC+id]);});});
(async()=>{const all=await chrome.storage.local.get(null);for(const [key,s]of Object.entries(all))if(key.startsWith(WD)&&['watch','ending'].includes(s.mode))await watchArm(Number(key.slice(WD.length)),s.mode==='watch'?s.at+60000:s.abortAt+20000);})();

chrome.runtime.onStartup?.addListener(()=>{void watchSerial(async()=>{const all=await chrome.storage.local.get(null);for(const [key,s]of Object.entries(all)){if(key.startsWith(WD)){const id=Number(key.slice(WD.length));await watchClear(id);s.mode='cancelled';s.stage='浏览器重启，原任务不自动补发';await watchStore(id,s);}if(key.startsWith(REC))await chrome.storage.local.remove(key);}});});

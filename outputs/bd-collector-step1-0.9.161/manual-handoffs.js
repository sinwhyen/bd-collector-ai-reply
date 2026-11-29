'use strict';
// One worker owns the handoff list. Scanning a tab can never overwrite another tab's edits.
const BD_HANDOFF_KEY = 'bdManualHandoffsV1';
function createManualHandoffs(storage) {
  let queue = Promise.resolve();
  async function apply({action,scope,entries=[],key}) {
    if (typeof scope !== 'string' || !scope || scope.length > 2048) throw Error('店铺身份未确认');
    const stored = await storage.get([BD_HANDOFF_KEY,'bdAutoReplyState']);
    const data = stored[BD_HANDOFF_KEY] || {legacy:stored.bdAutoReplyState?.manual || {}, stores:{}};
    const scopeKey = 'shop:' + scope;
    const local = Object.fromEntries(Object.entries(data.stores[scopeKey] || {}));
    const list = () => Object.fromEntries(Object.entries({...data.legacy,...local}).filter(([,v])=>v));
    let changed = !stored[BD_HANDOFF_KEY];
    if (action === 'hold') {
      const active = list();
      for (const entry of entries) {
        const name = String(entry.name || '').trim().slice(0,256);
        const id = name.replace(/^@/,'').toLowerCase();
        if (!id || Object.hasOwn(active,id)) continue;
        Object.defineProperty(local,id,{value:{name,reason:String(entry.reason || 'BD 转人工').slice(0,2000),at:Date.now()},enumerable:true,configurable:true});
        changed = true;
      }
    } else if (action === 'release') {
      if (Object.hasOwn(local,key)) { delete local[key]; changed=true; }
      // Old versions did not record a shop. Releasing an old entry is explicit.
      if (Object.hasOwn(data.legacy,key)) { delete data.legacy[key]; changed=true; }
    } else if (action !== 'list') throw Error('无效操作');
    if (changed) {
      data.stores[scopeKey] = local;
      await storage.set({[BD_HANDOFF_KEY]:data});
    }
    return list();
  }
  return input => {
    const result = queue.then(()=>apply(input));
    queue = result.catch(()=>{});
    return result;
  };
}
if(typeof module!=='undefined') module.exports={createManualHandoffs};

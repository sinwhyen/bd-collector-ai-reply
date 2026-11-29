(function (root) {
  'use strict';

  const shops = new Set(['PH', 'TH', 'MY', 'VN', 'PH_SWIM', 'TH_SWIM']);
  const recordPrefix = 'bdProgressRecord:';
  const lessonsPrefix = 'bdProgressLessons:';
  const auditPrefix = 'bdProgressChange:';
  function failure(code, reason) { return {ok:false, code, reason}; }
  const stale = () => failure('PROGRESS_CHANGED', '这张进度卡刚刚有变化，请查看最新进度后再操作。');

  function sellerScope(shop, sender) {
    if (!shops.has(shop) || !sender?.tab || (sender.frameId != null && sender.frameId !== 0)) return null;
    let url;
    try { url = new URL(sender.url || sender.tab.url); } catch { return null; }
    if (url.protocol !== 'https:' ||
        !/(^|\.)(?:tiktok\.com|tiktokglobalshop\.com|tiktokshop\.com|tiktokshopglobalselling\.com|tiktokglobalselling\.com)$/.test(url.hostname) ||
        !/^\/(?:seller|affiliate)\/im(?:\/|$)/.test(url.pathname)) return null;
    const region = url.searchParams.get('shop_region')?.toUpperCase();
    if (region && region !== shop.split('_')[0]) return null;
    const id = url.searchParams.get('shop_id') || '';
    return JSON.stringify([shop,id]);
  }

  async function hash(value) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
  }

  function create(storage, model, clock = Date.now) {
    // Serialize all read/modify/write operations so corrections from different tabs
    // cannot lose a lesson, including when they concern two different creators.
    let queue = Promise.resolve();
    function enqueue(run) {
      const result = queue.then(run);
      queue = result.catch(() => {});
      return result;
    }

    async function handleRequest(type, value, sender) {
      const shop = value?.shop;
      const scope = sellerScope(shop, sender);
      if (!scope) return failure('PROGRESS_SCOPE', '请在已识别店铺的达人聊天页打开进度卡。');
      if (typeof value.creator !== 'string' || value.creator.length > 256 || !value.creator.trim())
        return failure('PROGRESS_CREATOR', '请等待当前达人身份加载完成。');
      const creator = value.creator.normalize('NFKC').trim().toLowerCase();
      const token = await hash(JSON.stringify([scope,creator]));
      const isCorrection = type === 'BD_PROGRESS_CORRECT';
      if (isCorrection && !Object.hasOwn(model.STAGES,value.stage))
        return failure('PROGRESS_STAGE', '请选择列表里的进度。');
      const messages = value.messages;
      if (!Array.isArray(messages) || messages.length > 5000 ||
          messages.some(m => !m || typeof m !== 'object') ||
          messages.reduce((size,m) => size + String(m.text || '').length, 0) > 400000)
        return failure('PROGRESS_MESSAGES', '当前对话记录无法读取，请刷新后重试。');

      const storageKey = recordPrefix + token;
      const lessonKey = lessonsPrefix + await hash(scope);
      const stored = await storage.get([storageKey,lessonKey]);
      const previous = stored[storageKey];
      if (isCorrection && (!previous || value.expectedScopeToken !== token || value.expectedRevision !== previous.revision ||
          value.expectedRound !== previous.view.round)) return stale();

      const input = {
        shop, creator, messages, decision:value.decision || {}, record:previous?.record || null,
        lessons:stored[lessonKey] || [], stage:value.stage,
        note:typeof value.note === 'string' ? value.note.trim().slice(0,240) : '',
        newRound:isCorrection && value.newRound === true
      };
      if(previous && !previous.record.selectionCompleted){
        const key='bdSelectionRun:'+token+':'+previous.view.round;
        if((await storage.get(key))[key]?.next===8)input.completedSelectionRound=previous.view.round;
      }
      const update = isCorrection ? model.correct(input) : model.assess(input);
      if (!update?.view || !update.record || !Object.hasOwn(model.STAGES,update.view.stage))
        return failure('PROGRESS_DATA', '当前进度未能保存，请重试。');
      if (!isCorrection && previous &&
          JSON.stringify(previous.record) === JSON.stringify(update.record) &&
          JSON.stringify(previous.view) === JSON.stringify(update.view))
        return {ok:true,view:{...previous.view,shop,revision:previous.revision,scopeToken:token}};

      const revision = (previous?.revision || 0) + 1;
      const changes = {[storageKey]: {scope,revision,record:update.record,view:update.view}};
      if (isCorrection) {
        changes[lessonKey] = update.lessons;
        changes[auditPrefix + token + ':' + revision] = {
          at:clock(), from:previous.view.stage, to:update.view.stage, previousRound:previous.view.round,
          round:update.view.round, newRound:input.newRound, note:input.note
        };
      }
      await storage.set(changes);
      return {ok:true,view:{...update.view,shop,revision,scopeToken:token}};
    }

    async function verifyForAI(view, shop, sender) {
      if (!view) return {ok:true,card:null};
      if (shop !== view.shop || !/^[a-f0-9]{64}$/.test(view.scopeToken || '') ||
          !Number.isSafeInteger(view.revision)) return stale();
      const key = recordPrefix + view.scopeToken;
      const current = (await storage.get(key))[key];
      if (!current || current.scope !== sellerScope(shop, sender) || current.revision !== view.revision ||
          current.view.stage !== view.stage || current.view.round !== view.round) return stale();
      const v = current.view;
      // Provider payloads never receive a creator identifier, the correction note or a conversation key.
      return {ok:true,card:{shop,stage:v.stage,origin:v.origin,manual:v.manual===true,round:v.round}};
    }

    return {
      handle:(type, value, sender) => enqueue(()=>handleRequest(type,value,sender)),
      forAI:(view, shop, sender) => enqueue(()=>verifyForAI(view,shop,sender))
    };
  }
  root.BDC_PROGRESS_STORE = {create};
  if (typeof module !== 'undefined' && module.exports) module.exports = root.BDC_PROGRESS_STORE;
})(globalThis);

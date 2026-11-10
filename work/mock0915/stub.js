// chrome.* 最小替身：数据存在 localStorage，供本地测试 content.js / popup.js
(function () {
  const K = 'bdc_store';
  const load = () => JSON.parse(localStorage.getItem(K) || '{}');
  const listeners = [];
  window.__downloads = [];
  window.chrome = {
    storage: {
      local: {
        get(k, cb) { const d = load(); setTimeout(() => cb({ [k]: d[k] }), 0); },
        set(o, cb) {
          const d = load(); const ch = {};
          for (const [k, v] of Object.entries(o)) { ch[k] = { oldValue: d[k], newValue: v }; d[k] = v; }
          localStorage.setItem(K, JSON.stringify(d));
          setTimeout(() => { listeners.forEach((f) => f(ch, 'local')); cb && cb(); }, 0);
        },
      },
      onChanged: { addListener: (f) => listeners.push(f) },
    },
    runtime: { id: 'stub', lastError: null, onMessage: { addListener() {}, removeListener() {} }, getManifest: () => ({ version: 'test' }),
      sendMessage: (m, cb) => {
        if(m?.type==='BD_TASK_ACQUIRE')return Promise.resolve({ok:true});
        if(m?.type==='BD_TASK_RELEASE')return Promise.resolve({ok:true});
        if (m && m.type === 'monitor') { // 模拟 background：转发到监控服务器
          window.__monSent = (window.__monSent || 0) + 1; window.__monLast = m.report;
          const c = load().config || {};
          if (!c.monitorUrl) return cb && cb({ ok: false, skipped: true });
          const h = { 'Content-Type': 'application/json' }; if (c.monitorToken) h['X-BD-Token'] = c.monitorToken;
          fetch(c.monitorUrl + '/api/report', { method: 'POST', headers: h, body: JSON.stringify(m.report) })
            .then((r) => cb && cb(r.ok ? { ok: true } : { ok: false, reason: '监控返回 ' + r.status }), (e) => cb && cb({ ok: false, reason: '连不上：' + e.message }));
          return;
        }
        cb && cb(null);
      } },
    downloads: {
      download(o, cb) {
        fetch(o.url).then((r) => r.blob()).then((b) => { window.__downloads.push({ filename: o.filename, blob: b }); cb(1); });
      },
    },
  };
  window.__seed = (obj) => localStorage.setItem(K, JSON.stringify(obj));
  window.__store = load;
})();

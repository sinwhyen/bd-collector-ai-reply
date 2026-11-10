// 模拟 Chrome 网页翻译：泰文和用户名的文字节点换成 <font><font>译文</font></font>；打开后新内容 300ms 再翻
(function () {
  const q = new URLSearchParams(location.search);
  const mode = q.get('mode') || 'insert';
  let on = false, timer = 0;
  const want = (v) => /[฀-๿]/.test(v) || /^[a-z]+_[a-z0-9_]+$/i.test(v);
  const skip = (n) => { const e = n.parentElement; return !e || e.closest('[translate="no"], .notranslate, script, style, font') || !want(n.nodeValue.trim()); };
  function run() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const list = []; let n;
    while ((n = w.nextNode())) if (!skip(n)) list.push(n);
    for (const t of list) {
      const f = document.createElement('font'), f2 = document.createElement('font'); f2.textContent = '【译】' + t.nodeValue.trim().slice(0, 6); f.appendChild(f2);
      if (mode === 'replace') t.parentNode.replaceChild(f, t); else { t.parentNode.insertBefore(f, t); t.parentNode.removeChild(t); }
    }
    window.__translatedCount = (window.__translatedCount || 0) + list.length;
  }
  window.fakeTranslate = () => { on = true; document.documentElement.classList.add('translated-ltr'); run(); };
  new MutationObserver(() => { if (on) { clearTimeout(timer); timer = setTimeout(run, 300); } }).observe(document.documentElement, { childList: true, subtree: true });
})();

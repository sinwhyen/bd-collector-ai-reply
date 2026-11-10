// 测试辅助：驱动插件面板里的「批量邀请」
window.__confirms = []; window.__confirmAnswer = true;
window.confirm = (m) => { __confirms.push(m); return __confirmAnswer; };
window.__logs = [];
const __ol = console.log;
console.log = (...a) => { if (a[0] === '[BD邀请]') __logs.push(a.join(' ')); __ol(...a); };
const tsleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.panel = () => [...document.documentElement.children].find((e) => e.shadowRoot && e.shadowRoot.querySelector('.inviteNames')).shadowRoot;
window.runInvite = async (names, opts = {}) => {
  const R = panel(), q = (s) => R.querySelector(s);
  const setVal = (sel, v) => { const el = q(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  setVal('.inviteNames', names.join('\n'));
  const t = R.querySelectorAll('.inviteTemplate'); t[0].value = 'สวัสดีค่ะ {name}'; t[0].dispatchEvent(new Event('input', { bubbles: true }));
  setVal('.inviteCampaign', opts.campaign || 'TEST-1'); setVal('.inviteMin', '1'); setVal('.inviteMax', '1');
  setVal('.inviteBatchLimit', String(opts.batch || 10)); setVal('.inviteDailyLimit', String(opts.daily || 30));
  const d = q('.inviteDry');
  if (!!opts.real === d.checked) { d.checked = !opts.real; d.dispatchEvent(new Event('change', { bubbles: true })); await tsleep(150); }
  q('.invitePreview').click(); await tsleep(300);
  const pre = { status: q('.inviteStatus').textContent, preview: q('.invitePreviewText').textContent.split('\n')[0], disabled: q('.inviteConfirm').disabled, dry: d.checked };
  if (q('.inviteConfirm').disabled) return { pre };
  q('.inviteConfirm').click();
  await tsleep(300);
  for (let i = 0; i < 300 && !/完成|停止|上限/.test(q('.inviteStatus').textContent); i++) await tsleep(250);
  return { pre, status: q('.inviteStatus').textContent, results: q('.inviteResults').textContent, dryAfter: d.checked };
};
// 0.9.6：设置发送内容、商品 ID、上传海报
window.makePng = (w = 600, h = 800, color = '#e94') => new Promise((res) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = '60px sans-serif'; x.fillText('POSTER', 100, 400); c.toBlob((b) => res(new File([b], 'poster.png', { type: 'image/png' })), 'image/png'); });
window.uploadPoster = async (file) => {
  const R = panel(), inp = R.querySelector('.posterFile');
  const dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  await tsleep(600);
  return { err: R.querySelector('.posterErr').textContent, shown: !R.querySelector('.posterImg').hidden, btn: R.querySelector('.posterPick').textContent };
};
window.setMulti = (kind, ids = []) => {
  const R = panel();
  const r = R.querySelector(`input[name="inviteKind"][value="${kind}"]`); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); r.dispatchEvent(new Event('input', { bubbles: true }));
  [...R.querySelectorAll('.inviteProduct')].forEach((el, i) => { el.value = ids[i] || ''; el.dispatchEvent(new Event('input', { bubbles: true })); });
  return [...R.querySelectorAll('.pidErr')].map((e) => e.textContent);
};

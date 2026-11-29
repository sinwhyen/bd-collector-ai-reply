'use strict';
const $ = id => document.getElementById(id);
let records = [], busy = false, stale = false;
function changed(changes, area) {
  if (area === 'local' && Object.keys(changes).some(k => k.startsWith(BDC_AUTO_REPLY_ARCHIVE.PREFIX))) {
    stale = true;
    if (!busy) $('status').textContent = '有新记录。点击“导出全部 Excel”会重新读取最新内容。';
  }
}
chrome.storage.onChanged.addListener(changed);
async function read() {
  records = await BDC_AUTO_REPLY_ARCHIVE.load(chrome.storage.local, (n, total) => { $('status').textContent = '正在读取 ' + n + ' / ' + total + ' 轮记录…'; });
  stale = false;
  const people = new Set(records.map(BDC_AUTO_REPLY_ARCHIVE.groupKey)).size;
  $('status').textContent = records.length ? '共 ' + people + ' 位店铺达人，' + records.length + ' 轮处理记录。导出全部记录，不清空历史。' : '还没有自动回复正文记录。更新并刷新页面后，新执行的自动回复会自动保存；旧版缺失的正文无法补回。';
}
async function refresh() {
  if (busy) return; busy = true; $('export').disabled = true; $('refresh').disabled = true; $('error').textContent = '';
  try { await read(); } catch { $('error').textContent = '读取本机记录失败，请重新打开导出页。如果刚更新插件，请先重新加载插件。'; }
  finally { busy = false; $('export').disabled = false; $('refresh').disabled = false; }
}
function download(blob, filename) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    // Keep this extension page open until the browser confirms completion, not just creation of a download ID.
    let downloadId;
    const cleanup = () => { chrome.downloads.onChanged.removeListener(listener); URL.revokeObjectURL(url); };
    const listener = change => {
      if (change.id !== downloadId) return;
      if (change.state?.current === 'complete') { cleanup(); resolve(downloadId); }
      else if (change.error || change.state?.current === 'interrupted') { cleanup(); reject(Error('下载已取消或中断，记录仍保留，可重新导出。')); }
    };
    chrome.downloads.onChanged.addListener(listener);
    chrome.downloads.download({ url, filename, saveAs: false, conflictAction: 'uniquify' }, async id => {
      const error = chrome.runtime.lastError;
      if (error || id === undefined) { cleanup(); reject(Error('无法创建下载，请检查 Chrome 下载权限后重试。')); return; }
      downloadId = id;
      // A very small file may finish before the callback is delivered.
      try { const [item] = await chrome.downloads.search({ id }); if (item?.state === 'complete') listener({ id, state: { current: 'complete' } }); else if (item?.state === 'interrupted') listener({ id, state: { current: 'interrupted' } }); } catch { /* onChanged remains active */ }
    });
  });
}
$('refresh').onclick = refresh;
$('export').onclick = async () => {
  if (busy) return; busy = true; $('export').disabled = true; $('refresh').disabled = true; $('error').textContent = '';
  try {
    await read();
    const from = $('fromDate').value, to = $('toDate').value;
    if (from && to && from > to) { $('error').textContent = '结束日期必须在开始日期当天或之后'; return; }
    if (from || to) records = records.filter(r => {
      const d = new Date(r.startedAt);
      const day = [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
      return r.startedAt && (!from || day >= from) && (!to || day <= to);
    });
    if (!records.length) { $('status').textContent = '所选范围没有记录'; return; }
    $('status').textContent = '正在生成 Excel，请保持此页打开…';
    await new Promise(r => setTimeout(r, 0));
    const at = new Date(), stamp = [at.getFullYear(), String(at.getMonth()+1).padStart(2,'0'), String(at.getDate()).padStart(2,'0')].join('') + '_' + [at.getHours(),at.getMinutes(),at.getSeconds()].map(n => String(n).padStart(2,'0')).join('');
    const file = 'BD自动回复记录/自动回复记录_' + stamp + '.xlsx';
    await download(MiniXlsx.build(BDC_AUTO_REPLY_ARCHIVE.report(records, at.getTime())), file);
    $('status').textContent = '已导出到“下载 / ' + file + '”。' + (stale ? ' 导出期间出现新记录，可再导出一次。' : '');
    console.log('[BD自动回复导出]', { result: 'complete', records: records.length });
  } catch (e) {
    $('error').textContent = '导出失败：' + (/下载/.test(e.message) ? e.message : '读取或生成表格失败，请重新打开导出页再试。') + ' 本机记录没有删除。';
    console.log('[BD自动回复导出]', { result: 'failed' });
  } finally { busy = false; $('export').disabled = false; $('refresh').disabled = false; }
};
void refresh();

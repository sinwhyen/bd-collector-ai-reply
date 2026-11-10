
const LABEL = { running: '运行中', offline: '失联', paused: '暂停/停止', done: '已完成', idle: '未运行' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ago = (iso) => { const s = Math.round((Date.now() - Date.parse(iso)) / 1000); return s < 60 ? s + ' 秒前' : s < 3600 ? Math.round(s / 60) + ' 分钟前' : Math.round(s / 3600) + ' 小时前'; };
// 旧版本插件 / 旧数据没有新字段：统一补成空值
const norm = (t) => ({ ...t, failures: t.failures || [], skips: t.skips || [], templates: t.templates || [], productIds: t.productIds || [], campaign: t.campaign || '', posterThumb: t.posterThumb || '' });
const hasInfo = (t) => !!(t.campaign || t.templates.length || t.posterThumb || t.productIds.length);
let tasks = [], open = new Set(), popId = '',latestVersion='';
function versionCompare(a,b){if(!/^\d+(?:\.\d+){1,3}$/.test(a||'')||!/^\d+(?:\.\d+){1,3}$/.test(b||''))return null;const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<Math.max(x.length,y.length);i++)if((x[i]||0)!==(y[i]||0))return(x[i]||0)>(y[i]||0)?1:-1;return 0;}
function versionHtml(version){return `<span class="${versionCompare(version,latestVersion)===-1?'oldVersion':''}">${esc(version||'未上报')}${versionCompare(version,latestVersion)===-1?' · 可升级':''}</span>`;}
function renderClients(clients,latest){
 latestVersion=latest?.version||'';document.getElementById('latestVersion').textContent=latestVersion?'最新版 '+latestVersion:'尚未发布更新包';
 document.getElementById('clients').innerHTML=clients.length?'<table><tr><th>电脑</th><th>BD</th><th>插件版本</th><th>最近上报</th></tr>'+clients.map(c=>`<tr><td>${esc(c.machine||c.ip)}</td><td>${esc(c.bd)}</td><td>${versionHtml(c.version)}</td><td>${esc(ago(c.updatedAt))}</td></tr>`).join('')+'</table>':'<div class="empty">等待电脑上报</div>';
}
function opts(sel, vals) {
  const cur = sel.value;
  sel.innerHTML = '<option value="">全部</option>' + [...new Set(vals)].filter(Boolean).sort().map((v) => `<option>${esc(v)}</option>`).join('');
  sel.value = [...sel.options].some((o) => o.value === cur) ? cur : '';
}
function nameList(t, kind) {
  const items = kind === 'skip' ? t.skips : t.failures;
  const label = kind === 'skip' ? '跳过' : '失败';
  return `<tr class="fl${kind === 'skip' ? ' sk' : ''}"><td colspan="10"><button data-copy="${esc(t.taskId)}" data-kind="${kind}">复制${label}名单</button>` +
    `<pre>${items.length ? items.map((f) => esc(f.name + '\t' + f.reason)).join('\n') : `（这个任务的插件版本较旧，没有上报${label}名单）`}</pre></td></tr>`;
}
function render() {
  const fc = document.getElementById('fc'), fs = document.getElementById('fs'), ft = document.getElementById('ft');
  opts(fc, tasks.map((t) => t.country)); opts(fs, tasks.filter((t) => !fc.value || t.country === fc.value).map((t) => t.shop));
  const list = tasks.filter((t) => (!fc.value || t.country === fc.value) && (!fs.value || t.shop === fs.value) && (!ft.value || t.state === ft.value));
  const c = (s) => tasks.filter((t) => t.state === s).length;
  const failSum = tasks.reduce((n, t) => n + t.failed, 0), doneSum = tasks.reduce((n, t) => n + t.done, 0), totalSum = tasks.reduce((n, t) => n + t.total, 0);
  const cards = [['running', '运行中'], ['offline', '失联'], ['paused', '暂停/停止'], ['done', '已完成任务']].map(([s, k]) => {
    const n = c(s), cls = ['pick', ft.value === s ? 'on' : '', s === 'offline' && n > 0 ? 'alert' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}" data-state="${s}" title="点击只看「${LABEL[s]}」，再点一次取消"><b>${n}</b><span>${k}</span></div>`;
  });
  document.getElementById('sum').innerHTML = cards.join('') +
    [['已处理 / 总人数', doneSum + ' / ' + totalSum], ['失败人数', failSum]].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('');
  // 点了「失联」：卡片下面列出失联的电脑
  const offl = document.getElementById('offl');
  if (ft.value === 'offline') {
    const lost = tasks.filter((t) => t.state === 'offline');
    offl.innerHTML = `<div class="offl"><h3>失联的电脑</h3>` + (lost.length
      ? '<table><tr><th>电脑</th><th>BD</th><th>国家 · 店铺</th><th>任务</th><th>最后一次上报</th><th>失联前停在</th></tr>' +
        lost.map((t) => `<tr><td>${esc(t.machine || t.ip || '未知')}</td><td>${esc(t.bd)}</td><td>${esc((t.country || '未知国家') + ' · ' + (t.shop || '未知店铺'))}</td>` +
          `<td>${esc(t.task)}</td><td>${ago(t.updatedAt)}</td><td>${esc(t.current) || '<span class="sub">—</span>'}</td></tr>`).join('') + '</table>'
      : '<div class="sub">目前没有失联的电脑</div>') + '</div>';
  } else offl.innerHTML = '';
  if (!list.length) {
    document.getElementById('list').innerHTML = `<div class="empty">${tasks.length ? '没有符合筛选条件的任务。' : '还没有任务上报。BD 在插件里填好监控地址并开始批量后，这里会自动出现。'}</div>`;
    return;
  }
  let html = '<table><tr><th>BD</th><th>任务</th><th>状态</th><th>进度</th><th class="n">已处理</th><th class="n">成功</th><th class="n">失败</th><th class="n">跳过</th><th class="cur">当前达人</th><th>最近上报</th></tr>';
  let grp = '';
  for (const t of list) {
    const g = (t.country || '未知国家') + ' · ' + (t.shop || '未知店铺');
    if (g !== grp) { grp = g; html += `<tr class="grp"><td colspan="10">${esc(g)}</td></tr>`; }
    const tot = Math.max(t.total, 1), w = (n) => (n / tot * 100).toFixed(1) + '%';
    html += `<tr><td>${esc(t.bd)}<div class="sub">${esc(t.machine || t.ip)}${t.version ? ' · v' + versionHtml(t.version) : ''}</div></td>
      <td>${esc(t.task)}${hasInfo(t) ? `<span class="tag" data-info="${esc(t.taskId)}">活动 / 话术</span>` : ''}${t.inviteStats?`<div class="sub">已发送 ${t.sentCount||0} · 已回复跳过 ${t.repliedSkipped||0} · 已被屏蔽跳过 ${t.blockedSkipped||0} · 本周上限跳过 ${t.limitSkipped||0} · 发了一半 ${t.partialCount||0} · 失败 ${t.failedCount||0}</div>`:''}</td>
      <td><span class="st ${t.state}">${LABEL[t.state] || t.state}</span><div class="sub">${esc(t.phase)}</div></td>
      <td><div class="prog"><i style="width:${w(t.success)};background:var(--green)"></i><i style="width:${w(t.failed)};background:var(--red)"></i><i style="width:${w(t.skipped)};background:var(--amber)"></i></div><div class="sub">${t.done} / ${t.total}</div></td>
      <td class="n">${t.done}</td><td class="n">${t.success}</td>
      <td class="n">${t.failed ? `<span class="fail" data-id="${esc(t.taskId)}" data-kind="fail">${t.failed}</span>` : 0}</td>
      <td class="n">${t.skipped ? `<span class="skip" data-id="${esc(t.taskId)}" data-kind="skip">${t.skipped}</span>` : 0}</td>
      <td class="cur" title="${esc(t.current)}">${esc(t.current) || '<span class="sub">—</span>'}</td><td>${ago(t.updatedAt)}${t.startedAt ? `<div class="sub">开始于 ${new Date(t.startedAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>` : ''}</td></tr>`;
    if (t.failed && open.has(t.taskId + '|fail')) html += nameList(t, 'fail');
    if (t.skipped && open.has(t.taskId + '|skip')) html += nameList(t, 'skip');
  }
  document.getElementById('list').innerHTML = html + '</table>';
}
// 「活动 / 话术」小窗
function showInfo(id) {
  const t = tasks.find((x) => x.taskId === id);
  if (!t) return;
  popId = id;
  let h = `<button class="close" data-close title="关闭（Esc）">×</button><h3>${esc(t.task)}</h3><div class="sub">${esc(t.bd)} · ${esc((t.country || '') + ' · ' + (t.shop || ''))}</div>`;
  h += `<div class="k">活动标识</div><div>${esc(t.campaign) || '<span class="sub">（没有填写）</span>'}</div>`;
  h += `<div class="k">话术</div>` + (t.templates.length
    ? t.templates.map((x, i) => `<div class="tpl"><div class="hd">模板 ${i + 1}<button data-tpl="${i}">复制</button></div><div class="tx">${esc(x)}</div></div>`).join('')
    : '<div class="sub">（没有上报话术）</div>');
  if (t.posterThumb || t.productIds.length) {
    h += `<div class="k">海报</div>${t.posterThumb ? `有<img src="${esc(t.posterThumb)}" alt="海报">` : '无'}`;
    h += `<div class="k">商品 ID</div><div>${t.productIds.length ? t.productIds.map(esc).join('、') : '无'}</div>`;
  }
  document.getElementById('pop').innerHTML = h;
  document.getElementById('mask').hidden = false;
}
const closeInfo = () => { popId = ''; document.getElementById('mask').hidden = true; };
async function load() {
  try {
    const r = await fetch('/api/status', { cache: 'no-store' });
    const j = await r.json();
    const ai=await fetch('/api/ai-stats',{cache:'no-store'}).then(r=>r.json()).catch(()=>({shops:[]}));const table=document.getElementById('aiMetrics');table.replaceChildren();const definition=document.createElement('p');definition.textContent='近14天：采纳率=有填入的请求/有展示的安全请求；不改直接用=30秒内未改发送/观察到发送。未观察到发送不代表未使用。费用待账单核对。';table.append(definition);for(const s of ai.shops||[]){const row=document.createElement('div');row.textContent=`${s.shop} · 今日调用 ${s.todayCalls} · 近14天调用 ${s.calls} · 采纳 ${(s.adoptionRate*100).toFixed(1)}% · 不改直接用 ${(s.directUseRate*100).toFixed(1)}% · 发送观察覆盖 ${(s.sendObservationCoverage*100).toFixed(1)}% · 平均 ${(s.averageMs/1000).toFixed(2)}s · 费用：${s.costStatus} · 阶段 ${JSON.stringify(s.stages)} · 风险（候选数） ${JSON.stringify(s.risks)}`;table.append(row);const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='查看最近'+(s.records||[]).length+'次调用（仅技术指标）';details.append(summary);for(const r of s.records||[]){const item=document.createElement('p');item.textContent=`${r.at} · ${r.requestId} · ${r.stage||'待判断'} · 风险 ${(r.risks||[]).join('/')} · 标准 ${(r.standardIds||[]).join(',')} · 案例 ${(r.caseIds||[]).join(',')} · token ${r.inputTokens??'未知'}/${r.outputTokens??'未知'} · ${r.elapsedMs}ms · ${r.adopted?'已填入':'未记录填入'} · ${r.code||''}`;details.append(item);}table.append(details);}

    renderClients(j.clients||[],j.latest);tasks = j.tasks.map(norm); render();
    document.getElementById('t').textContent = '每 5 秒自动刷新 · 最近刷新 ' + new Date().toLocaleTimeString();
  } catch (e) { document.getElementById('t').innerHTML = '<span class="err">连不上监控服务器，请确认那台电脑上的程序还开着</span>'; }
}
// 看板一般用 http://192.168.x.x 打开，浏览器不认为是安全页面，navigator.clipboard 不可用：改用隐藏文本框 + execCommand('copy')
function copyFallback(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}
async function copy(btn, text) {
  let ok = false;
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
  }
  if (!ok) ok = copyFallback(text);
  btn.textContent = ok ? '已复制' : '复制失败，请手动选择';
}
document.addEventListener('click', (e) => {
  const mask = document.getElementById('mask');
  if (!mask.hidden) {
    if (e.target === mask || e.target.closest('[data-close]')) return closeInfo();
    const b = e.target.closest('[data-tpl]');
    if (b) { const t = tasks.find((x) => x.taskId === popId); if (t) copy(b, t.templates[+b.dataset.tpl] || ''); }
    return;
  }
  const card = e.target.closest('.sum > div.pick');
  if (card) { const ft = document.getElementById('ft'); ft.value = ft.value === card.dataset.state ? '' : card.dataset.state; render(); return; }
  const info = e.target.closest('[data-info]');
  if (info) return showInfo(info.dataset.info);
  const f = e.target.closest('.fail, .skip');
  if (f) { const k = f.dataset.id + '|' + f.dataset.kind; open.has(k) ? open.delete(k) : open.add(k); render(); return; }
  const cp = e.target.closest('[data-copy]');
  if (cp) {
    const t = tasks.find((x) => x.taskId === cp.dataset.copy);
    const items = cp.dataset.kind === 'skip' ? t.skips : t.failures;
    copy(cp, items.map((x) => x.name + '\t' + x.reason).join('\n'));
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.getElementById('mask').hidden) closeInfo(); });
['fc', 'fs', 'ft'].forEach((id) => document.getElementById(id).addEventListener('change', render));
document.getElementById('clear').onclick = async () => { if (confirm('清除所有已经结束的任务记录？运行中的不会清除。')) { await fetch('/api/clear', { method: 'POST' }); load(); } };
load(); setInterval(load, 5000);

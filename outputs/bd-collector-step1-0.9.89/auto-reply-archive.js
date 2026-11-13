// Local business archive requested by the owner. Never sent to the AI/monitor logger.
(function (g) {
  'use strict';
  const PREFIX = 'bdAutoReplyArchive.v1.';
  const STATUS = { processing: '处理中 / 中断未完成', sent: '已发送', filled: '试运行已填入（未发送）', failed: '失败', unconfirmed: '发送未确认（请人工核对）', skipped: '已跳过', stopped: '已停止', pending: '未执行', sending: '发送中 / 结果未确认', filling: '试填中 / 未确认（未发送）' };
  const str = v => v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Keep local business text, but never store credentials even if pasted into a chat.
  function clean(v) {
    return str(v).replace(/(?:authorization|proxy-authorization|set-cookie|cookie)\s*[:=][^\r\n]*/gi, '[凭据已隐藏]')
      .replace(/\b(?:sk-(?:ant-)?[\w-]{12,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[凭据已隐藏]')
      .replace(/\b((?:[A-Z][A-Z0-9_]*_)?api[_ -]?key|access[_-]?token|refresh[_-]?token|sid_ucp|msToken|a_bogus|x-bogus|_signature|token|password|passwd)\s*[=:]\s*(?:"[^"]*"|'[^']*'|[^\s&;,]+)/gi, '$1=[凭据已隐藏]')
      .replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[凭据已隐藏]@');
  }
  const num = v => Number.isFinite(Number(v)) ? Number(v) : 0;
  const fields = (o, keys) => Object.fromEntries(keys.map(k => [k, clean(o?.[k])]));
  function normalize(r) {
    const result = {
      schema: 1, id: clean(r.id), version: clean(r.version), startedAt: num(r.startedAt), updatedAt: num(r.updatedAt), endedAt: num(r.endedAt),
      creator: clean(r.creator), shop: fields(r.shop, ['shop', 'shopId', 'shopCode', 'shopRegion']), bdName: clean(r.bdName),
      mode: r.mode === 'live' ? 'live' : 'dry', status: STATUS[r.status] ? r.status : 'processing',
      reason: clean(r.reason), handoff: clean(r.handoff), stage: clean(r.stage), scene: clean(r.scene), decision: clean(r.decision), source: clean(r.source),
      contextCapturedAt: num(r.contextCapturedAt), contextNote: clean(r.contextNote),
      analysis: fields(r.analysis, ['stage', 'scenario', 'intent', 'concerns', 'confirmed', 'conditions', 'commitments', 'confirmedConditions', 'nextStep', 'needsConfirmation']),
      requestId: clean(r.requestId), modelId: clean(r.modelId), inputTokens: r.inputTokens == null ? null : num(r.inputTokens), outputTokens: r.outputTokens == null ? null : num(r.outputTokens),
      elapsedMs: r.elapsedMs == null ? null : num(r.elapsedMs),
      messages: (r.messages || []).map((m, i) => ({ ordinal: i + 1, sender: ['bd', 'creator', 'system'].includes(m.sender) ? m.sender : 'unknown', text: clean(m.text), shown: clean(m.textShown || m.shown), time: clean(m.time || m.t || m.date || m.timestamp), noOrig: !!m.noOrig, mediaCount: num(m.mediaCount ?? m.images?.length) })),
      steps: (r.steps || []).map((s, i) => ({ index: i + 1, text: clean(s.text), zh: clean(s.zh), why: clean(s.why), ref: clean(s.ref), source: clean(s.source), status: STATUS[s.status] ? s.status : 'pending', at: num(s.at), reason: clean(s.reason) })),
      candidates: (r.candidates || []).map((c, i) => ({ index: i + 1, local: clean(c.local), en: clean(c.en), zh: clean(c.zh), why: clean(c.why || c.rationale), risk: clean(c.risk), blocked: !!c.blocked, best: !!c.best, selected: !!c.selected }))
    };
    return result;
  }
  function create({ creator, shop, bdName, dry, version, now = Date.now(), id = g.crypto.randomUUID() }) {
    return normalize({ id, creator, shop, bdName, mode: dry ? 'dry' : 'live', version, startedAt: now, updatedAt: now, status: 'processing', contextNote: '尚未确认打开目标会话，没有读取聊天正文' });
  }
  async function save(storage, record) {
    const r = normalize({ ...record, updatedAt: Date.now() });
    if (!/^[\w-]{8,80}$/.test(r.id)) throw Error('自动回复记录编号无效');
    // Each attempt owns a distinct key. Concurrent shops never overwrite a shared list/index.
    await storage.set({ [PREFIX + r.id]: r });
    return r;
  }
  async function load(storage, progress = () => {}) {
    const out = [];
    if (typeof storage.getKeys === 'function') {
      const keys = (await storage.getKeys()).filter(k => k.startsWith(PREFIX));
      for (let n = 0; n < keys.length; n += 50) {
        const batch = await storage.get(keys.slice(n, n + 50));
        for (const r of Object.values(batch)) if (r?.schema === 1) out.push(normalize(r));
        progress(out.length, keys.length);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    } else {
      // Chrome 116–129 have no getKeys; only the archive prefix is included in the export.
      const all = await storage.get(null);
      for (const [k, r] of Object.entries(all)) if (k.startsWith(PREFIX) && r?.schema === 1) out.push(normalize(r));
      progress(out.length, out.length);
    }
    return out.sort((a, b) => b.startedAt - a.startedAt || a.id.localeCompare(b.id));
  }
  function finish(r, out, now = Date.now()) {
    r.status = ({ sent: 'sent', filled: 'filled', fail: 'failed', skip: 'skipped', stopped: 'stopped' })[out?.kind] || 'failed';
    r.reason = clean(out?.reason); r.handoff = clean(out?.handoff); r.endedAt = now;
    // Never upgrade an interrupted/ambiguous send to a success.
    return r;
  }
  const label = s => STATUS[s] || s || '未知';
  const brief = v => clean(v).length > 180 ? clean(v).slice(0, 180) + '…（全文见明细）' : clean(v);
  const date = n => n ? new Date(n) : '';
  const shopLabel = r => r.shop.shop || r.shop.shopCode || '店铺未识别';
  const mode = r => r.mode === 'live' ? '正式自动回复' : '试运行（不发送）';
  const lastCreator = r => r.messages.filter(m => m.sender === 'creator').at(-1)?.text || '';
  const groupKey = r => JSON.stringify([r.shop.shopId || r.shop.shopCode || r.shop.shop || '未知店铺', r.creator.trim().toLowerCase()]);
  function resultLabel(r) {
    const sent = r.steps.filter(s => s.status === 'sent').length;
    if (sent && sent < r.steps.length && r.status !== 'processing') return '部分已发送，其余未完成';
    return label(r.status);
  }
  function report(records, exportedAt = Date.now()) {
    const all = records.map(normalize).sort((a, b) => b.startedAt - a.startedAt || a.id.localeCompare(b.id));
    const groups = new Map();
    for (const r of all) { const key = groupKey(r); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(r); }
    const overview = [['店铺', '店铺ID', '达人用户名', '最近处理时间', '最新识别阶段（待核实）', '最新场景', '最后处理结果', '已确认发送条数', '试填条数（未发送）', '失败/未确认轮次', '跳过轮次', '处理总轮次', '达人最近说了什么', '最近回复内容摘要', '待人工事项', '本轮下一步建议（非已完成）', 'BD', '最近记录编号']];
    for (const rs of groups.values()) {
      const r = rs[0], staged = rs.find(x => x.stage) || r, steps = rs.flatMap(x => x.steps);
      overview.push([shopLabel(r), r.shop.shopId, r.creator, date(r.startedAt), staged.stage || '未记录', staged.scene, resultLabel(r), steps.filter(s => s.status === 'sent').length, steps.filter(s => s.status === 'filled').length, rs.filter(x => x.status === 'failed' || x.steps.some(s => ['sending','unconfirmed'].includes(s.status))).length, rs.filter(x => x.status === 'skipped').length, rs.length, brief(lastCreator(r)), brief(r.steps.filter(s => ['sent','filled','unconfirmed','sending'].includes(s.status)).at(-1)?.text || ''), brief(r.handoff || r.reason), brief(r.analysis.nextStep), r.bdName, r.id]);
    }
    const detail = [['处理时间', '店铺', '店铺ID', '达人用户名', '模式', '识别阶段（待核实）', '场景', '本轮结果', '第几条回复', '本条结果', '回复/试填/待发送原文', '中文意思', '推荐理由', '话术来源', '来源编号', '发送/试填确认时间', '失败/停止原因', '待人工事项', 'AI请求ID', '记录编号', '内容分段']];
    const context = [['处理时间', '店铺', '店铺ID', '达人用户名', '记录编号', '消息序号', '发送方', '页面消息时间', '聊天原文', '页面译文', '读取方式', '图片/视频数量（不含图片正文）', '内容分段']];
    const candidates = [['处理时间', '店铺', '达人用户名', '识别阶段（待核实）', '候选序号', '是否选中', '是否最佳', '是否被拦', '本地语', '英文', '中文意思', '理由', '风险', 'AI请求ID', '记录编号', '内容分段']];
    // Excel cell limit: split long content into continuation rows rather than silently truncating it.
    function add(rows, row) {
      const parts = row.map(v => typeof v === 'string' ? split(v, 30000) : [v]);
      const count = Math.max(1, ...parts.map(p => p.length));
      for (let i = 0; i < count; i++) rows.push(parts.map(p => p.length === 1 ? p[0] : p[i] || '').slice(0, -1).concat((i + 1) + '/' + count));
    }
    for (const r of all) {
      for (const s of r.steps.length ? r.steps : [{ index: '', status: r.status, reason: r.reason }]) add(detail, [date(r.startedAt), shopLabel(r), r.shop.shopId, r.creator, mode(r), r.stage || '未记录', r.scene, resultLabel(r), s.index, label(s.status), s.text || '', s.zh || '', s.why || '', s.source || r.source, s.ref || '', date(s.at), s.reason || r.reason, r.handoff, r.requestId, r.id, '']);
      for (const m of r.messages) add(context, [date(r.contextCapturedAt || r.startedAt), shopLabel(r), r.shop.shopId, r.creator, r.id, m.ordinal, ({ bd: '我方', creator: '达人', system: '系统', unknown: '未识别' })[m.sender], m.time || '页面未读到', m.text, m.shown, m.noOrig ? '页面译文（未取得原文）' : '原文', m.mediaCount, '']);
      for (const c of r.candidates) add(candidates, [date(r.startedAt), shopLabel(r), r.creator, r.analysis.stage || r.stage, c.index, c.selected ? '是' : '否（未采用）', c.best ? '是' : '否', c.blocked ? '是' : '否', c.local, c.en, c.zh, c.why, c.risk, r.requestId, r.id, '']);
    }
    const notes = [['项目', '说明'], ['导出时间', date(exportedAt)], ['达人数量', groups.size], ['处理轮次', all.length], ['已确认发送条数', all.flatMap(r => r.steps).filter(s => s.status === 'sent').length], ['试填条数（未发送）', all.flatMap(r => r.steps).filter(s => s.status === 'filled').length], ['记录起点', '从 0.9.81 安装并刷新页面后的自动回复开始记录。旧版本未保存的正文、手动回复和批量邀请不在本表中，不能补造。'], ['聊天范围', '每轮打开并确认目标会话后，保存插件当时已读取的聊天上下文；不自动加载全部历史。每轮保留独立快照，可能重复，不把快照行数当作独立消息数。图片/视频只记录数量，不嵌入附件。'], ['结果含义', '已发送：页面已确认新消息且输入框清空。试运行：只填写，未发送。发送未确认/处理中：需人工检查，不视为成功、不自动重发。'], ['阶段与结果', '阶段、场景和下一步来自当时的规则/AI 判断，仅供人工核实；不是已寄样、已退款或已出单的证明。'], ['本机保存', '正文和达人名只存当前浏览器的扩展本机档案；不发送到监控日志或模型。导出不会删除记录，可反复导出。凭据会遮盖；文件包含内部聊天，请妥善保管。'], ['长内容', '超过单元格容量的内容拆成连续行，按记录编号、第几条回复/消息序号及内容分段阅读。'], ['缺失信息', '找不到会话或中断时可能没有上下文；未知字段留空/标未记录，不用零表示业务事实。']];
    const sheet = (name, rows, cols, height) => ({ name, rows, cols, rowHeights: Object.fromEntries(rows.map((row, i) => [i, i ? Math.min(409, Math.max(30, ...row.map((v, c) => typeof v === 'string' ? v.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil([...line].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 2 : 1), 0) / Math.max(6, (cols[c] || 20) - 3))), 0) * 15 + 8 : 30))) : 42])), autoFilter: true });
    return { sheets: [sheet('达人总览', overview, [24,23,24,23,24,16,25,13,18,18,12,14,55,55,40,40,18,38], 65), sheet('回复明细', detail, [23,24,23,24,22,24,14,25,12,28,65,55,45,30,20,23,40,38,38,38,12], 100), sheet('聊天上下文', context, [23,24,23,24,38,12,12,23,65,55,26,18,12], 90), sheet('AI候选', candidates, [23,24,24,24,12,18,12,12,60,60,55,45,12,38,38,12], 100), sheet('导出说明', notes, [25,110], 52)] };
  }
  function split(text, size) {
    if (!text) return [''];
    const out = []; let n = 0;
    while (n < text.length) { let end = Math.min(n + size, text.length); if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end--; out.push(text.slice(n, end)); n = end; }
    return out;
  }
  const api = { PREFIX, STATUS, clean, normalize, create, save, load, finish, report, resultLabel, groupKey, split };
  g.BDC_AUTO_REPLY_ARCHIVE = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

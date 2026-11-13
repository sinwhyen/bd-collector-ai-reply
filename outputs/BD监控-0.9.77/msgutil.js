// msgutil.js —— 导出「聊天明细」时整理消息：把日期时间拆成单独一列，内容里只保留聊天文字
// 插件页面（content.js）和导出（popup.js）共用，可以对旧数据重复执行，结果不变
(function (g) {
  'use strict';
  const DATE_LINE = new RegExp('^(' + [
    '\\d{4}[/.\\-年]\\d{1,2}[/.\\-月]\\d{1,2}日?([，,\\s]+(上午|下午|晚上|凌晨|中午|早上)?\\s*\\d{1,2}[:：]\\d{2}(:\\d{2})?)?',
    '\\d{1,2}月\\d{1,2}日([，,\\s]*(上午|下午|晚上|凌晨|中午|早上)?\\s*\\d{1,2}[:：]\\d{2})?',
    '(今天|昨天|前天|上午|下午|凌晨|中午|晚上|早上|星期[一二三四五六日天]|周[一二三四五六日天])\\s*(上午|下午|晚上|凌晨|中午|早上)?\\s*\\d{1,2}[:：]\\d{2}',
    '\\d{1,2}[:：]\\d{2}(\\s?[ap]m)?',
    '(today|yesterday)\\s*\\d{1,2}[:：]\\d{2}(\\s?[ap]m)?',
    '\\d{1,2}[/.]\\d{1,2}[/.]\\d{2,4}(\\s+\\d{1,2}[:：]\\d{2})?',
  ].join('|') + ')$', 'i');
  const isDate = (l) => DATE_LINE.test(String(l).trim());
  const MEDIA = /^\[(图片|视频|图片\/媒体)\]$/;
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const WEEK = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };

  // 把页面上的各种日期写法统一成 { date: 'YYYY-MM-DD', time: 'HH:mm' }
  function parseStamp(str, ref) {
    const s = String(str || '').trim();
    ref = ref instanceof Date && !isNaN(ref) ? ref : new Date();
    let date = '', time = '', m;
    const tm = s.match(/(上午|下午|晚上|凌晨|中午|早上)?\s*(\d{1,2})[:：](\d{2})(?::\d{2})?\s*([ap]m)?\s*$/i);
    if (tm) {
      let h = +tm[2];
      const ap = (tm[1] || '') + (tm[4] || '').toLowerCase();
      if (/下午|晚上|pm/.test(ap) && h < 12) h += 12;
      if (/中午/.test(ap) && h < 11) h += 12;
      if (/am|凌晨|早上|上午/.test(ap) && h === 12) h = 0;
      time = `${pad(h)}:${tm[3]}`;
    }
    if ((m = s.match(/^(\d{4})[/.\-年](\d{1,2})[/.\-月](\d{1,2})/))) date = `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    else if ((m = s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/))) date = `${m[3]}-${pad(m[1])}-${pad(m[2])}`;
    else if ((m = s.match(/^(\d{1,2})月(\d{1,2})日/))) {
      const d = new Date(ref.getFullYear(), +m[1] - 1, +m[2]);
      if (d - ref > 2 * 86400000) d.setFullYear(d.getFullYear() - 1); // 比当前日期还晚，就是去年的
      date = ymd(d);
    } else if ((m = s.match(/^(今天|昨天|前天|today|yesterday)/i))) {
      const back = { 今天: 0, today: 0, 昨天: 1, yesterday: 1, 前天: 2 }[m[1].toLowerCase()] || 0;
      date = ymd(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - back));
    } else if ((m = s.match(/^(?:星期|周)([一二三四五六日天])/))) {
      const back = (ref.getDay() - WEEK[m[1]] + 7) % 7;
      date = ymd(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - back));
    }
    return { date, time };
  }

  // normalize(消息列表, 参考时间)：参考时间用于换算「昨天」「4月30日」这类没有年份的日期
  function normalize(list, ref) {
    ref = ref ? new Date(ref) : new Date();
    // 1. 拆出日期行；一格里中间夹着日期的，拆成两条消息
    const items = [];
    for (const m of list || []) {
      const lines = String(m.text || '').split('\n').map((s) => s.trim()).filter(Boolean);
      let seg = { stamp: m.time || '', lines: [] };
      const segs = [];
      for (const l of lines) {
        if (isDate(l)) {
          if (seg.lines.length) { segs.push(seg); seg = { stamp: l, lines: [] }; } else seg.stamp = l;
        } else seg.lines.push(l);
      }
      segs.push(seg);
      segs.forEach((sg, k) => items.push({ m, lines: sg.lines, stamp: sg.stamp, media: k === segs.length - 1 }));
    }
    // 2. 店铺名 / 账号名标签：同一发送方的多行消息里，反复出现在第一行的短文字
    const cnt = {}, multi = {};
    const hasMedia = (it) => it.media && it.m.images && it.m.images.length;
    for (const it of items) {
      const s = it.m.sender;
      if (it.lines.length < 2 && !(hasMedia(it) && it.lines.length === 1)) continue;
      multi[s] = (multi[s] || 0) + 1;
      const k = s + '\u0001' + it.lines[0];
      cnt[k] = (cnt[k] || 0) + 1;
    }
    const isLabel = (s, l) => {
      const c = cnt[s + '\u0001' + l] || 0;
      return l.length <= 30 && !MEDIA.test(l) && c >= 2 && c >= 0.5 * (multi[s] || 0);
    };
    // 3. 生成结果：时间统一成「日期 时间」，只有时间的补上前面最近的日期
    const out = [];
    let lastDate = '', carry = '';
    for (const it of items) {
      const m = it.m;
      const media = hasMedia(it);
      const lines = it.lines.slice();
      if (lines.length && (lines.length >= 2 || media) && isLabel(m.sender, lines[0])) lines.shift();
      let stamp = '';
      if (it.stamp) {
        const p = parseStamp(it.stamp, ref);
        if (p.date) lastDate = p.date;
        const d = p.date || lastDate || (p.time ? ymd(ref) : '');
        stamp = [d, p.time].filter(Boolean).join(' ');
        carry = stamp;
      }
      let text = lines.join('\n');
      if (MEDIA.test(text) && media) text = '';
      if (!text) {
        if (media) text = m.images.some((x) => x.type === 'video') ? '[视频]' : '[图片]';
        else continue; // 只有日期的一行：作为后面消息的时间
      }
      const msg = Object.assign({}, m, { text });
      if (!media) delete msg.images;
      const t = stamp || carry;
      if (t) msg.time = t; else delete msg.time;
      out.push(msg);
    }
    return out;
  }

  g.BDC_MSG = { normalize, isDate, parseStamp };
})(typeof self !== 'undefined' ? self : globalThis);

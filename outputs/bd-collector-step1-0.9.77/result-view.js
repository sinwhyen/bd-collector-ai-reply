(function(g){'use strict';
const terminal=mode=>['done','cancelled','failed','reloading'].includes(mode);
function normalize(rows){return (rows||[]).map(r=>r.kind==='失败'&&/已停止[，,]?还没开始发送|已停止[，,]?尚未执行/.test(r.reason||'')?{...r,kind:'未执行'}:r);}
function summary(rows,total){const result=normalize(rows),count=kind=>result.filter(r=>r.kind===kind).length;return `成功 ${count('成功')} · 失败 ${result.filter(r=>['失败','发了一半','部分成功'].includes(r.kind)).length} · 跳过 ${count('跳过')} · 未执行 ${Math.max(count('未执行'),Number(total||0)-result.filter(r=>r.kind!=='未执行').length)}`;}
const failures=rows=>normalize(rows).filter(r=>r.kind!=='成功'&&r.kind!=='未执行');
const duration=(start,end)=>{const a=typeof start==='number'?start:Date.parse(start),b=typeof end==='number'?end:Date.parse(end);if(!Number.isFinite(a)||!Number.isFinite(b))return '';const seconds=Math.max(0,Math.floor((b-a)/1000));return Math.floor(seconds/60)+' 分 '+seconds%60+' 秒';};
g.BDC_RESULT_VIEW={terminal,normalize,summary,failures,duration};
})(globalThis);

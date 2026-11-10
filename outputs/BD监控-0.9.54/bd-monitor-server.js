// BD 批量任务监控服务器（局域网用）
// 用法：在一台常开的 Windows 电脑上装 Node.js，然后在这个文件夹里运行：node bd-monitor-server.js
// 浏览器打开 http://本机IP:8787 查看看板；插件把进度上报到 http://本机IP:8787/api/report
// 原监控无需依赖；启用 AI 前需 Node.js 20+ 并 npm install。数据保存在同目录。
'use strict';
require('./ai-server.js').loadEnv(process.env.BD_ENV_DIR||__dirname);
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const VERSION = require('./update-utils.js');
const ROOT=process.env.BD_MONITOR_ROOT||__dirname,UPDATES=path.join(ROOT,'updates');fs.mkdirSync(UPDATES,{recursive:true});

const AI=require('./ai-server.js').createAI({root:ROOT});
const REPLY_PREVIEW=require('./reply-pipeline.js').createPipeline({metricsSink:require('./ai-technical-log.js').createTechnicalLog(ROOT)});
const PORT = Number(process.env.PORT || 8788);
const SERVICE_VERSION=require('./package.json').version;
const STAGE1=require('./stage1-service.js').createStage1({root:ROOT});
const TOKEN = process.env.BD_TOKEN || '';          // 可选：设置后插件必须带同样的口令
const DATA = path.join(ROOT, 'monitor-data.json');
const OFFLINE_MS = 2 * 60 * 1000;                  // 运行中超过 2 分钟没上报 → 显示「失联」
const KEEP_DAYS = 7;

let db = { tasks: {},clients:{} };
try { db = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch (e) { /* 第一次运行 */ }
db.clients||={};db.tasks||={};
let dirty = false;
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  const cut = Date.now() - KEEP_DAYS * 86400000;
  for (const [k, t] of Object.entries(db.tasks)) if (Date.parse(t.updatedAt) < cut) delete db.tasks[k];
  fs.writeFile(DATA + '.tmp', JSON.stringify(db), (err) => { if (!err) fs.rename(DATA + '.tmp', DATA, () => {}); });
}, 3000).unref();

const str = (v, n = 200) => String(v == null ? '' : v).slice(0, n);
const list = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);

function clean(r) {
  return {
    taskId: str(r.taskId, 80), task: str(r.task, 20), bd: str(r.bd, 40), country: str(r.country, 20), shop: str(r.shop, 80),
    clientId:str(r.clientId,80),inviteStats:!!r.inviteStats,sentCount:num(r.sentCount),repliedSkipped:num(r.repliedSkipped),blockedSkipped:num(r.blockedSkipped),limitSkipped:num(r.limitSkipped),partialCount:num(r.partialCount),failedCount:num(r.failedCount),
    machine: str(r.machine, 60), version: str(r.version, 20), phase: str(r.phase, 80), current: str(r.current, 80),
    total: num(r.total), done: num(r.done), success: num(r.success), failed: num(r.failed), skipped: num(r.skipped),
    failures: list(r.failures, 500).map((f) => ({ name: str(f.name, 80), reason: str(f.reason, 200) })),
    skips: list(r.skips, 500).map((f) => ({ name: str(f.name, 80), reason: str(f.reason, 200) })),
    running: !!r.running, startedAt: str(r.startedAt, 40),
    // 批量邀请的活动 / 话术（只在局域网的监控电脑上保存）；旧版插件不带这些字段，按空值处理
    campaign: str(r.campaign, 100),
    templates: list(r.templates, 3).map((t) => str(t, 2000)).filter((t) => t.trim()),
    posterThumb: typeof r.posterThumb === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(r.posterThumb) && r.posterThumb.length <= 200 * 1024 ? r.posterThumb : '',
    productIds: list(r.productIds, 3).map((x) => str(x, 40)).filter(Boolean),
  };
}
function readLatest(){
 const value=JSON.parse(fs.readFileSync(path.join(UPDATES,'latest.json'),'utf8').replace(/^\uFEFF/,''));
 if(!VERSION.valid(value.version)||typeof value.notes!=='string'||typeof value.zip!=='string'||/[\\/]/.test(value.zip)||!/^.+\.zip$/i.test(value.zip))throw new Error('latest.json 格式无效');
 if(!fs.statSync(path.join(UPDATES,value.zip)).isFile())throw new Error('更新 ZIP 不存在');
 if(value.sha256&&!/^[a-f0-9]{64}$/i.test(value.sha256))throw new Error('sha256 格式无效');
 return {version:value.version,notes:value.notes,zip:value.zip,...(value.sha256?{sha256:value.sha256}:{})};
}
function latestOrNull(){try{return readLatest();}catch{return null;}}
function recordClient(r,req){
 const id=str(r.clientId||r.machine||req.socket.remoteAddress,80);if(!id)return;
 const ip=(req.socket.remoteAddress||'').replace('::ffff:',''),old=db.clients[id]||{};
 if(r.clientId)for(const [key,c]of Object.entries(db.clients))if(c.legacy&&((r.machine&&c.machine===r.machine)||(!r.machine&&r.bd&&c.bd===r.bd&&c.ip===ip)))delete db.clients[key];
 db.clients[id]={clientId:id,legacy:!r.clientId,machine:str(r.machine||old.machine||'电脑-'+id.slice(0,8),60),bd:str(r.bd||old.bd,40),version:str(r.version||old.version,20),updatedAt:new Date().toISOString(),ip};dirty=true;
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, {
    'Content-Type': type,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-BD-Token, X-BD-Extension-ID',
    'Access-Control-Allow-Private-Network': 'true',
    'Cache-Control': 'no-store',
  });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function view() {
  const now = Date.now();
  return Object.values(db.tasks).map((t) => {
    let state = t.running ? 'running' : /完成/.test(t.phase) ? 'done' : /暂停|停止|上限/.test(t.phase) ? 'paused' : 'idle';
    if (t.running && now - Date.parse(t.updatedAt) > OFFLINE_MS) state = 'offline';
    return { ...t, state };
  }).sort((a, b) => (a.country + a.shop + a.bd).localeCompare(b.country + b.shop + b.bd) || b.updatedAt.localeCompare(a.updatedAt));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const safePath=['/api/health','/api/status','/api/ai-status','/api/runtime','/api/version','/api/stage1-preview','/api/stage1-reply','/api/stage1-event'].includes(url.pathname)?url.pathname:'other';const began=Date.now(),rid=require('crypto').randomUUID();res.once('finish',()=>{fs.appendFile(path.join(ROOT,'http-technical.jsonl'),JSON.stringify({at:new Date().toISOString(),requestId:rid,method:req.method,path:safePath,status:res.statusCode,elapsedMs:Date.now()-began,version:SERVICE_VERSION})+'\n',{mode:0o600},()=>{});});
  if(req.method==='GET'&&url.pathname==='/api/health')return send(res,200,{ok:true,service:'bd-monitor',version:SERVICE_VERSION,pid:process.pid,monitorHealth:'healthy',aiStatusEndpoint:'/api/ai-status'});
  if(req.method==='GET'&&['/api/ai-status','/api/runtime'].includes(url.pathname)){try{return send(res,200,STAGE1.status());}catch{return send(res,200,{ok:false,version:SERVICE_VERSION,aiReady:false,code:'AI_LOCAL_CONFIG',reason:'AI配置读取失败；监控健康独立，请检查本地配置'});}}
  if(['/api/stage1-preview','/api/stage1-reply','/api/stage1-event'].includes(url.pathname)){const allowed=JSON.parse(fs.readFileSync(path.join(ROOT,'human-test-config.json'),'utf8')).allowedExtensionIds||[];const id=req.headers['x-bd-extension-id'],origin=req.headers.origin;if((origin&&!allowed.some(x=>origin==='chrome-extension://'+x))||(req.method!=='OPTIONS'&&!allowed.includes(id)))return send(res,403,{ok:false,code:'AI_MONITOR_AUTH',reason:'仅允许已登记插件的手动人工测试'});}

  if (req.method === 'OPTIONS') return send(res, 204, '');
  if(req.method==='GET'&&url.pathname==='/api/ai-stats')return send(res,200,STAGE1.stats());
  if(req.method==='POST'&&['/api/ai-reply','/api/ai-event','/api/ai-preview','/api/ai-human-test','/api/test-acceptance','/api/stage1-preview','/api/stage1-reply','/api/stage1-event'].includes(url.pathname)){if(TOKEN&&req.headers['x-bd-token']!==TOKEN)return send(res,401,{ok:false,replies:[]});let body='',bad=false;req.on('data',chunk=>{body+=chunk;if(Buffer.byteLength(body)>256000){bad=true;req.destroy();}});req.on('end',async()=>{if(bad)return;try{const value=JSON.parse(body),result=url.pathname==='/api/stage1-preview'?await STAGE1.preview(value):url.pathname==='/api/stage1-reply'?await STAGE1.reply(value):url.pathname==='/api/stage1-event'?await STAGE1.event(value):['/api/test-acceptance','/api/ai-human-test'].includes(url.pathname)?{ok:false,code:'STAGE1_ONLY',reason:'已进入真实聊天第1阶段，假对话与首批手册入口停用，请重新加载0.9.54插件'}:url.pathname==='/api/ai-preview'?await REPLY_PREVIEW.reply(value):url.pathname==='/api/ai-reply'?await AI.reply(value,req.socket.remoteAddress||value.clientId):await AI.event(value);send(res,200,result);}catch{send(res,200,{ok:false,replies:[],reason:'AI 暂不可用'});}});return;}
  if(req.method==='GET'&&['/api/version','/api/download'].includes(url.pathname)){
    let latest;try{latest=readLatest();}catch{return url.pathname==='/api/version'?send(res,200,{available:false,version:SERVICE_VERSION,notes:'未配置局域网升级包；不影响监控健康或AI测试',zip:''}):send(res,404,{ok:false,code:'UPDATE_NOT_CONFIGURED',reason:'未配置升级包，请负责人发布后再下载'});}
    if(url.pathname==='/api/version')return send(res,200,latest);
    const file=path.join(UPDATES,latest.zip);res.writeHead(200,{'Content-Type':'application/zip','Content-Length':fs.statSync(file).size,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(latest.zip),'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'});
    const stream=fs.createReadStream(file);stream.on('error',()=>res.destroy());stream.pipe(res);return;
  }
  if(req.method==='POST'&&url.pathname==='/api/client'){
    if(TOKEN&&req.headers['x-bd-token']!==TOKEN)return send(res,401,{ok:false,reason:'口令不对'});
    let body='';req.on('data',chunk=>{body+=chunk;if(body.length>16000)req.destroy();});req.on('end',()=>{try{const r=JSON.parse(body);if(!r.clientId)return send(res,400,{ok:false});recordClient(r,req);send(res,200,{ok:true});}catch{send(res,400,{ok:false});}});return;
  }
  if (req.method === 'POST' && url.pathname === '/api/report') {
    if (TOKEN && req.headers['x-bd-token'] !== TOKEN) return send(res, 401, { ok: false, reason: '口令不对' });
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 2e6) req.destroy(); });
    req.on('end', () => {
      try {
        const r = clean(JSON.parse(body));
        if (!r.taskId || !r.bd) return send(res, 400, { ok: false, reason: '缺少 taskId 或 bd' });
        db.tasks[r.taskId] = { ...r, updatedAt: new Date().toISOString(), ip: (req.socket.remoteAddress || '').replace('::ffff:', '') };
        recordClient(r,req);
        dirty = true;
        send(res, 200, { ok: true });
      } catch (e) { send(res, 400, { ok: false, reason: '数据格式不对' }); }
    });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/status') return send(res, 200, { version:SERVICE_VERSION,pid:process.pid,monitorHealth:'healthy',now: new Date().toISOString(), tasks: view(),clients:Object.values(db.clients),latest:latestOrNull() });
  if (req.method === 'POST' && url.pathname === '/api/clear') {
    for (const [k, t] of Object.entries(db.tasks)) if (!t.running) delete db.tasks[k];
    dirty = true; return send(res, 200, { ok: true });
  }
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    return fs.readFile(path.join(ROOT, 'dashboard.html'), (err, buf) => err ? send(res, 500, '缺少 dashboard.html', 'text/plain; charset=utf-8') : send(res, 200, buf, 'text/html; charset=utf-8'));
  }
  send(res, 404, { ok: false });
});

server.on('error',error=>{console.error('[BD人工测试] 服务启动失败',error.code||'UNKNOWN');if(require.main===module)process.exitCode=1;});
if(require.main===module)server.listen(PORT, '127.0.0.1', () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log('BD监控 '+SERVICE_VERSION+' 已启动，PID='+process.pid);
  console.log('  本机看板与监控：http://127.0.0.1:'+PORT+'（仅回环，不填写局域网IP）');
  console.log('  监控健康：/api/health；AI状态：/api/ai-status；没有手册不影响监控健康。');
  if (TOKEN) console.log('  已设置口令（插件里要填同样的口令）');
  console.log('  关闭这个窗口就会停止监控');
});
module.exports={server,readLatest,clean,view};

'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const requestId = '96447676-ee39-4bbb-9f30-9418f12b45ae';
const arkURL = 'https://ark.cn-beijing.volces.com/api/v3/chat/completions';

const hints = [
  [/^(ENOTFOUND|EAI_AGAIN)$/, '域名解析失败，请向负责网络的同事核对这台电脑的 DNS。'],
  [/CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER/i, 'TLS 或证书校验失败，请核对电脑时间和公司网络的证书配置。'],
  [/^(UND_ERR_CONNECT_TIMEOUT|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH)$/, '连接超时或目标不可达，请检查当前网络及代理到方舟 443 端口的通路。'],
  [/^(ECONNRESET|UND_ERR_SOCKET|EPIPE)$/, '连接中途断开，请检查网络或代理是否中断了请求。'],
  [/^ECONNREFUSED$/, '连接被拒绝，请检查服务进程所用网络或代理是否可用。'],
  [/^(UND_ERR_HEADERS_TIMEOUT|UND_ERR_BODY_TIMEOUT|TimeoutError|AbortError)$/, '等待响应超时或请求中止。'],
  [/^SyntaxError$/, '收到的响应未能解析成 JSON，需要核对响应是否完整。']
];
function classify(codes) {
  return hints.find(([re])=>codes.some(code=>re.test(code)))?.[1] || '现有错误码不足以确定具体原因。';
}
function labels(error) {
  const codes = new Set();
  function visit(node) {
    if (!node || typeof node!=='object') return;
    for (const key of ['code','name']) {
      const value=node[key];
      if (typeof value==='string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(value)) codes.add(value);
    }
    visit(node.cause);
    if (Array.isArray(node.errors)) node.errors.forEach(visit);
  }
  visit(error);
  return [...codes];
}
async function findCalls(log) {
  let matched, latest;
  const lines=readline.createInterface({input:fs.createReadStream(log),crlfDelay:Infinity});
  for await (const line of lines) {
    try {
      const row=JSON.parse(line);
      if (row?.requestId===requestId) matched=row;
      if (row?.modelId==='doubao-seed-2-1-lite-260915' && row.apiAttempted===true) latest=row;
    } catch { /* A concurrent append may leave an incomplete final line. */ }
  }
  return {matched,latest};
}
function summary(row) {
  const at=Date.parse(row.at);
  const time=Number.isNaN(at)?'时间未记录':new Date(at).toLocaleString('zh-CN',{hour12:false});
  const status=Number.isInteger(row.httpStatus)?row.httpStatus:row.exception?.chain?.httpStatus;
  const codes=labels(row.exception?.chain);
  const failureCode=/^[A-Z][A-Z_0-9]{0,63}$/.test(row.code)?row.code:'';
  return [time, row.success===true?'生成成功':'失败', Number.isInteger(status)?'HTTP '+status:'HTTP 状态未记录',
    failureCode, codes.join(' / ')].filter(Boolean).join('，');
}
async function main(serviceDir) {
  const log=path.join(serviceDir,'stage1-calls.jsonl');
  if (fs.existsSync(log)) {
    const {matched,latest}=await findCalls(log);
    console.log('截图请求：'+(matched?summary(matched):'当前运行的服务日志没有这笔记录。'));
    if (matched && matched.success===false && ['AI_TIMEOUT','AI_NETWORK'].includes(matched.code) && labels(matched.exception?.chain).length)
      console.log('原请求判断：'+classify(labels(matched.exception?.chain)));
    console.log('最近的豆包调用：'+(latest?.requestId===requestId?'仍是截图这一笔。':latest?summary(latest):'日志里没有已尝试调用此模型的记录。'));
  } else console.log('截图请求：当前服务还没有调用日志。');
  console.log('正在用安装包里的 Node 测试当前 HTTPS 连接（最多 12 秒）…');
  try {
    const resp=await fetch(arkURL,{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(12000)});
    await resp.body?.cancel();
    if(resp.status===407)process.exitCode=3;
    console.log('当前连接：收到 HTTP '+resp.status+'，已收到该地址的 HTTP 响应。此测试未验证密钥或模型权限。');
  } catch (err) {
    process.exitCode=2;
    const codes=labels(err);
    console.log('当前连接：'+codes.join(' / ')+'。'+classify(codes));
  }
}
module.exports={findCalls,summary,classify,labels};
if(require.main===module) {
  // Older launchers pass the app directory; the automatic launcher passes the service directory.
  const serviceDir=process.argv[2]==='--service'?process.argv[3]:path.join(process.argv[2],'outputs','service');
  main(serviceDir).catch(()=>{console.error('检查未完成：无法读取当前服务的诊断数据。');process.exitCode=1;});
}

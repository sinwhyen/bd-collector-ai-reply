'use strict';

const {execFile} = require('node:child_process');
const path = require('node:path');
const endpoint = 'https://ark.cn-beijing.volces.com/api/v3/chat/completions';

function routeError(code) {
  return Object.assign(new Error(code), {code});
}

// Only stdin carries the request. Command lines, diagnostics and disk never receive its contents.
function windowsArkFetch(url, init, launch = execFile) {
  if (url !== endpoint || !['POST', 'HEAD'].includes(init.method)) {
    throw routeError('ARK_INVALID_DESTINATION');
  }
  init.signal?.throwIfAborted();
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'ark-request.ps1')];
  const payload = init.method === 'HEAD' ? {method:'HEAD'} : {
    method:'POST', authorization:new Headers(init.headers).get('authorization'), body:init.body
  };
  return new Promise((resolve, reject) => {
    const child = launch(exe, args, {windowsHide:true, signal:init.signal, encoding:'utf8', maxBuffer:8 * 1024 * 1024},
      (err, output) => {
        if (err) return reject(init.signal?.reason || routeError('ARK_WINDOWS_TRANSPORT'));
        try {
          const result = JSON.parse(output);
          if (result.error) {
            const codes = {NameResolutionFailure:'ENOTFOUND', ProxyNameResolutionFailure:'ENOTFOUND',
              Timeout:'ETIMEDOUT', ConnectionClosed:'ECONNRESET', ReceiveFailure:'ECONNRESET',
              ConnectFailure:'ARK_CONNECT_FAILED', TrustFailure:'ARK_TLS_TRUST'};
            throw routeError(codes[result.error] || 'ARK_WINDOWS_TRANSPORT');
          }
          const empty = init.method === 'HEAD' || [204, 205, 304].includes(result.status);
          resolve(new Response(empty ? null : result.body, {
            status:result.status, headers:result.requestId ? {'x-request-id':result.requestId} : {}
          }));
        } catch (error) {
          reject(error.code ? error : routeError('ARK_WINDOWS_TRANSPORT'));
        }
      });
    child.stdin.on('error', () => {}); // The exit callback handles pipe closure and cancellation.
    child.stdin.end(JSON.stringify(payload), 'utf8');
  });
}

function fetchArk(url, options) {
  return process.platform === 'win32' ? windowsArkFetch(url, options) : globalThis.fetch(url, options);
}

module.exports = {endpoint, fetchArk, windowsArkFetch};

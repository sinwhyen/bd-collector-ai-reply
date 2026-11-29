'use strict';
const {fetchArk, endpoint} = require('./ark-windows-transport.cjs');
(async () => {
  try {
    const res = await fetchArk(endpoint, {method:'HEAD', signal:AbortSignal.timeout(15000)});
    console.log('豆包系统线路检查（不带密钥） HTTP ' + res.status);
    if (res.status === 401) console.log('已收到鉴权响应。请回到插件点一次「生成推荐」验证实际模型。');
    else if (res.status === 407) console.log('当前代理要求登录，请先检查 Windows 代理账号。');
  } catch (error) {
    console.log('检查未取得 HTTP 响应。错误类别 ' + (error.name === 'TimeoutError' ? error.name : error.code || 'TransportFailure'));
    process.exitCode = 1;
  }
})();

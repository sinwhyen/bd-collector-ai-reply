'use strict';

// Validate the route already selected by the existing system/environment policy.
// Never select a fallback port, change proxy settings, or open a connection here.
const LOOPBACK = new Set(['127.0.0.1', '::1', 'localhost']);
const SOURCES = new Set([
  'macOS-HTTPS-proxy', 'macOS-SOCKS-proxy', 'existing-environment-proxy',
  'existing-environment-NO_PROXY', 'existing-system-exception', 'existing-no-proxy-configured'
]);
const READ_FAILURES = {
  EXPECTED_PROXY_NOT_VISIBLE: ['AI_PROXY_NOT_CONFIGURED', '服务进程没有读到已启用的本机代理。请开启现有代理软件的系统代理，再重新点击 AI 推荐。'],
  SYSTEM_PROXY_READ_FAILED: ['AI_PROXY_READ_FAILED', '服务进程读取系统代理失败。请在普通 Mac 终端运行本版安装脚本，再重试。'],
  PAC_EFFECTIVE_PROXY_REQUIRED: ['AI_PROXY_PAC_UNRESOLVED', '当前使用 PAC/自动代理，服务无法确认网关实际使用的代理地址。请先核对现有代理配置，不会尝试直连。'],
  ENV_HTTPS_PROXY_MISSING: ['AI_PROXY_HTTPS_MISSING', '启动环境只有 HTTP_PROXY，缺少 HTTPS 目标的代理配置。请检查服务启动环境和系统代理。'],
  HTTPS_PROXY_ROUTE_MISSING: ['AI_PROXY_HTTPS_MISSING', '系统只启用 HTTP 代理，缺少 HTTPS 目标代理。请在现有代理软件中核对系统代理设置。'],
  PROXY_ENDPOINT_MISSING: ['AI_PROXY_INVALID_ENDPOINT', '系统代理缺少有效的地址或端口。请检查现有代理软件是否正在运行。'],
  INVALID_PROXY_HOST: ['AI_PROXY_INVALID_ENDPOINT', '当前代理地址格式无效。请检查现有代理设置。'],
  INVALID_PROXY_URL: ['AI_PROXY_INVALID_ENDPOINT', '启动环境中的代理地址格式无效。请检查 HTTPS_PROXY / ALL_PROXY 设置。'],
  PROXY_PROTOCOL_UNSUPPORTED: ['AI_PROXY_UNSUPPORTED', '当前代理协议不受已验证的 HTTP CONNECT 方案支持。未切换传输，请核对代理设置。'],
  PROXY_AUTH_NOT_ALLOWED_IN_DIAGNOSTIC: ['AI_PROXY_AUTH_UNSUPPORTED', '当前代理要求认证，不能使用已验证的无认证本机代理方案。不会发送代理凭据。']
};

function describe(policy) {
  const r = policy?.route || {};
  return {
    kind: ['http-connect', 'https-connect', 'socks5', 'direct'].includes(r.kind) ? r.kind : 'unknown',
    host: LOOPBACK.has(r.host) ? r.host : r.host ? '[非本机地址]' : null,
    port: Number.isInteger(r.port) && r.port > 0 && r.port <= 65535 ? r.port : null,
    source: SOURCES.has(r.source) ? r.source : 'unknown'
  };
}

function fault(code, userReason, policy, cause) {
  const error = new Error(code);
  error.code = code;
  error.userReason = userReason;
  error.proxyDiagnostics = describe(policy);
  if (cause) error.cause = cause;
  return error;
}

function validate(policy) {
  const r = policy?.route;
  if (!r) throw fault('AI_PROXY_READ_FAILED', '未读到代理路由，请检查本机代理和服务启动环境。', policy);
  if (r.kind === 'direct') {
    const excluded = ['existing-environment-NO_PROXY', 'existing-system-exception'].includes(r.source);
    throw fault('AI_PROXY_NOT_CONFIGURED', excluded
      ? '现有代理配置把网关排除为直连。请检查 NO_PROXY 或系统代理例外；本服务不会绕过代理直连。'
      : '当前没有启用可用于网关的本机代理。请开启现有代理软件的系统代理，再重试。', policy);
  }
  if (r.kind !== 'http-connect') throw fault('AI_PROXY_UNSUPPORTED', '当前代理不是已验证的 HTTP CONNECT 方式（' + describe(policy).kind + '）。未切换传输，请核对现有代理设置。', policy);
  if (!LOOPBACK.has(r.host)) throw fault('AI_PROXY_REMOTE_NOT_ALLOWED', '当前代理地址不是本机回环地址，已停止请求。请核对现有系统代理或启动环境。', policy);
  if (!Number.isInteger(r.port) || r.port < 1 || r.port > 65535) throw fault('AI_PROXY_INVALID_ENDPOINT', '本机代理端口无效，请检查现有代理软件的端口设置。', policy);
  if (r.proxyAuthSent === true) throw fault('AI_PROXY_AUTH_UNSUPPORTED', '当前代理配置要求发送认证，未使用其他传输方式。', policy);
  if ((r.targetHost && r.targetHost !== 'model.hzysofti.cn') || (r.targetPort && r.targetPort !== 443)) throw fault('AI_PROXY_TARGET_CHANGED', '代理目标与当前固定网关不一致，已停止请求。', policy);
  return policy;
}

function read(reader) {
  try { return validate(reader()); }
  catch (e) {
    if (e?.proxyDiagnostics && e?.userReason) throw e;
    const item = READ_FAILURES[e?.code || e?.message];
    throw fault(item?.[0] || 'AI_PROXY_READ_FAILED', item?.[1] || '读取现有代理配置失败，请检查本机代理及服务启动环境；未尝试其他网络路线。', null, e);
  }
}

function status(reader, historicalProxy) {
  try {
    const policy = read(reader), route = describe(policy);
    return {
      ok: true, code: null, route, reason: '已读取现有本机 HTTP 代理 ' + route.host + ':' + route.port + '；尚未进行本次网络或模型验证。',
      routeMatchesHistoricalSmoke: !!historicalProxy && route.kind === historicalProxy.kind && route.host === historicalProxy.host && route.port === historicalProxy.port,
      portPolicy: 'follow-existing-local-http-proxy', networkChecked: false, modelChecked: false
    };
  } catch (e) {
    return { ok: false, code: e.code, reason: e.userReason, route: e.proxyDiagnostics, portPolicy: 'follow-existing-local-http-proxy', networkChecked: false, modelChecked: false };
  }
}

module.exports = { read, validate, describe, status };

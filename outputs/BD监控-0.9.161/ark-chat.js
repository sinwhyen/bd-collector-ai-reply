'use strict';

const {fetchArk} = require('./ark-windows-transport.cjs');

const INPUT_LIMITS = Object.freeze({
  'doubao-seed-2-0-lite-260428': 224000,
  'doubao-seed-2-1-lite-260915': 1024000
});
const BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3';
const FORMAT = 'ark-json-schema';

// Only these connection/handshake failures establish that the HTTP request could
// not have been sent. A reset or deadline while waiting for a response does not.
const errorGroups = [
  {codes:['EAI_AGAIN', 'ENOTFOUND'], beforeSend:true, hint:'域名解析失败，请检查 Windows 的 DNS 和当前网络。'},
  {codes:['ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'], beforeSend:true,
    hint:'连接未建立，请检查当前网络或代理到火山方舟的 HTTPS 通路。'},
  {codes:['ARK_CONNECT_FAILED'], beforeSend:true, hint:'Windows 无法连接到代理或火山方舟。'},
  {codes:['ARK_WINDOWS_TRANSPORT'], hint:'Windows 未返回完整的方舟响应，请运行安装目录内的 Check-Ark.cmd 检查线路。'},
  {codes:['ARK_TLS_TRUST', 'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'DEPTH_ZERO_SELF_SIGNED_CERT',
    'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_GET_ISSUER_CERT', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'ERR_TLS_CERT_ALTNAME_INVALID'], beforeSend:true,
    hint:'TLS 证书校验失败，请检查电脑时间及网络使用的证书。'},
  {codes:['ETIMEDOUT', 'TimeoutError', 'AbortError', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'],
    hint:'等待火山方舟响应超时或请求已中止。'},
  {codes:['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'], hint:'与火山方舟的连接中断。'},
  {codes:['SyntaxError'], hint:'服务已收到 HTTP 响应，响应正文无法解析为 JSON。'}
];

function transportFailure(cause, httpStatus) {
  const codes = new Set();
  const seen = new Set();
  function inspect(error) {
    if (!error || typeof error !== 'object' || seen.has(error)) return false;
    seen.add(error);
    const group = errorGroups.find(g => g.codes.includes(error.code) || g.codes.includes(error.name));
    if (group) codes.add(group.codes.includes(error.code) ? error.code : error.name);
    const children = [...(Array.isArray(error.errors) ? error.errors : []), ...(error.cause ? [error.cause] : [])];
    if (!children.length) return group?.beforeSend === true;
    // Check every attempted address. A partial or mixed AggregateError is ambiguous.
    const results = children.map(inspect);
    return (group ? group.beforeSend === true : error.code == null) && results.every(Boolean);
  }
  const preConnect = inspect(cause);
  const retrySafeBeforeSend = httpStatus == null && preConnect;
  const phase = httpStatus != null ? 'response' : retrySafeBeforeSend ? 'before_send' : 'request';
  const issue = errorGroups.find(g => g.codes.some(code => codes.has(code)));
  const hint = issue?.hint || '本地服务未能取得完整的火山方舟响应。';
  const details = [...codes];
  const prefix = '豆包连接诊断' + (details.length ? '（' + details.join(' / ') + '）' : '') + '。';
  const disposition = retrySafeBeforeSend ? '此次模型请求未发出。' : '本次模型执行结果未确认。';
  const error = new Error(prefix + hint + disposition, {cause});
  error.code = details.some(c => /TIMEOUT|TimeoutError|AbortError|ETIMEDOUT/.test(c)) ? 'AI_TIMEOUT' : 'AI_NETWORK';
  error.arkTransport = {phase, codes:details, retrySafeBeforeSend, httpStatus:httpStatus ?? null};
  return error;
}

function buildRequest(body, schema) {
  return {
    model: body.model,
    messages: [{ role: 'system', content: body.system }, ...body.messages],
    max_tokens: body.max_tokens,
    thinking: { type: 'disabled' },
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'bd_reply', strict: true, schema }
    }
  };
}

function failure(code) {
  return Object.assign(new Error(code), { code });
}

// Adapt the single Ark completion to the existing candidate validation pipeline.
// Provider reasoning blocks are never included in candidate text.
async function complete(request, key, timeoutMs, fetchImpl = fetchArk) {
  if (!key) throw failure('ARK_NO_KEY');
  if (!Object.hasOwn(INPUT_LIMITS, request.model)) throw failure('AI_MODEL_MISMATCH');
  const options = {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(request)
  };
  let response;
  try {
    response = await fetchImpl(BASE_URL + '/chat/completions', options);
  } catch (err) {
    throw transportFailure(err);
  }
  if (!response.ok) {
    if (response.status === 404) {
      const body = await response.json().catch(() => null);
      if (body?.error?.code === 'ModelNotOpen') throw Object.assign(failure('ARK_MODEL_NOT_OPEN'), { status:404 });
    } else {
      await response.body?.cancel().catch(() => {});
    }
    throw Object.assign(failure('ARK_HTTP_ERROR'), { status: response.status });
  }
  let completion;
  try {
    completion = await response.json();
  } catch (err) {
    throw transportFailure(err, response.status);
  }
  const choice = completion.choices?.[0];
  if (completion.model !== request.model) throw failure('AI_MODEL_MISMATCH');
  if (!choice) throw failure('AI_OUTPUT_EMPTY');
  const reasons = { stop: 'end_turn', length: 'max_tokens', content_filter: 'refusal' };
  if (!Object.hasOwn(reasons, choice.finish_reason)) throw failure('AI_OUTPUT_SHAPE');
  const content = choice.message?.content;
  return {
    response,
    request_id: response.headers.get('x-request-id') || completion.id,
    data: {
      id: completion.id, model: completion.model, stop_reason: reasons[choice.finish_reason],
      content: typeof content === 'string' ? [{ type: 'text', text: content }] : [],
      usage: {
        input_tokens: completion.usage?.prompt_tokens,
        output_tokens: completion.usage?.completion_tokens,
        cache_read_input_tokens: completion.usage?.prompt_tokens_details?.cached_tokens
      }
    }
  };
}

module.exports = { INPUT_LIMITS, BASE_URL, FORMAT, buildRequest, complete };

'use strict';

const MODEL = 'doubao-seed-2-0-lite-260428';
const BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3';
const FORMAT = 'ark-json-schema';

function buildRequest(body, schema) {
  return {
    model: MODEL,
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
async function complete(request, key, timeoutMs, fetchImpl = fetch) {
  if (!key) throw failure('ARK_NO_KEY');
  if (request.model !== MODEL) throw failure('AI_MODEL_MISMATCH');
  const response = await fetchImpl(BASE_URL + '/chat/completions', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    body: JSON.stringify(request)
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Object.assign(failure('ARK_HTTP_ERROR'), { status: response.status });
  }
  const completion = await response.json();
  const choice = completion.choices?.[0];
  if (completion.model !== MODEL) throw failure('AI_MODEL_MISMATCH');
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

module.exports = { MODEL, BASE_URL, FORMAT, buildRequest, complete };

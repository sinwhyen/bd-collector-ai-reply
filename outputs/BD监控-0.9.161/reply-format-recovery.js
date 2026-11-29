'use strict';

const toolName = 'submit_bd_replies';

// Record only a short-lived hint to change serialization on the next independent request.
// No model output, candidate, or request body is retained here.
function createRecoveryHints(hash, clock) {
  const expires = new Map();
  return {
    key(input, modelId) {
      return hash(JSON.stringify([input.clientId, input.conversationToken, input.shopCode, modelId]));
    },
    has(key) {
      return (expires.get(key) || 0) > clock();
    },
    mark(key) {
      expires.delete(key);
      if (expires.size >= 128) expires.delete(expires.keys().next().value);
      expires.set(key, clock() + 10 * 60 * 1000);
    },
    clear(key) { expires.delete(key); }
  };
}

function buildRequest(request, schema) {
  const {output_format, ...body} = request;
  return {
    ...body,
    system: body.system + '\n本轮使用 submit_bd_replies 提交完整结果。将要求的 JSON 对象作为该工具的输入参数，包含三条真实候选。',
    tools: [{name: toolName, description: '提交本次推荐结果，包含三条完整候选和判断。', input_schema: schema}],
    tool_choice: {type: 'tool', name: toolName, disable_parallel_tool_use: true}
  };
}

// The tool is a response container. No provider-proposed operation is executed.
function decode(data, output) {
  if (data?.stop_reason === 'max_tokens' || data?.stop_reason === 'refusal') return output.decode(data);
  const blocks = Array.isArray(data?.content) ? data.content : [];
  const tools = blocks.filter(block => block?.type === 'tool_use');
  if (!tools.length && data?.stop_reason !== 'tool_use') return output.decode(data);
  const input = tools[0]?.input;
  if (data?.stop_reason !== 'tool_use' || tools.length !== 1 || tools[0].name !== toolName ||
      !input || !Array.isArray(input.replies) || input.replies.length !== 3 ||
      !input.replies.every(r => r && typeof r === 'object' && !Array.isArray(r) &&
        ['local', 'en', 'zh', 'why'].every(field => typeof r[field] === 'string' && r[field].trim()) &&
        ['low', 'medium', 'high'].includes(r.risk) && typeof r.decisionFollowed === 'boolean') ||
      !input.analysis || typeof input.analysis !== 'object' || Array.isArray(input.analysis) ||
      ![1, 2, 3].includes(input.best) || typeof input.reason !== 'string' || typeof input.handoff !== 'boolean') {
    throw Object.assign(Error('AI_REPLY_FORM_INVALID'), {code: 'AI_REPLY_FORM_INVALID'});
  }
  return {output: input, diagnostics: {parseMode: 'tool_input', hasRepliesArray: true, stopReason: 'tool_use',
    contentBlockCount: blocks.length, textBlockCount: blocks.filter(b => b?.type === 'text').length,
    textCharacters: blocks.reduce((sum,b) => sum + (b?.type === 'text' && typeof b.text === 'string' ? b.text.length : 0),0)}};
}

module.exports = {createRecoveryHints, buildRequest, decode};

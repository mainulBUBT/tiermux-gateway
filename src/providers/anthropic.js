// Anthropic Messages <-> OpenAI chat-completions translation.
//
// This is the Claude Code surface, and it is judged against Anthropic's
// published gateway protocol rather than "it returned some text". The rules
// that shaped this file, with the failure each one prevents:
//
//   * Claude Code posts to `/v1/messages?beta=true` -- routing matches on the
//     path, never the full URL (handled in app.js).
//   * `thinking: {"type":"adaptive"}` arrives on every alias, because Claude
//     Code treats a name it does not recognise as a current model. An
//     OpenAI-compatible upstream answers that with `400 ... 'adaptive'`, so it
//     is dropped here rather than forwarded.
//   * Beta body fields (`context_management`, `output_config`, tool `strict` /
//     `defer_loading`) travel with an `anthropic-beta` header we cannot forward
//     to a non-Anthropic upstream. Header and body field must be dropped
//     *together*: forwarding half the pair is a hard 400.
//   * `cache_control` and block-form `system` cannot survive the conversion to
//     OpenAI `messages`. They are dropped knowingly, and the README tells
//     installers to set CLAUDE_CODE_ATTRIBUTION_HEADER=0 rather than letting
//     the attribution block leak into the prompt.

/* ---------- request: Anthropic -> OpenAI ---------- */

// Body fields with no OpenAI equivalent. Dropping them is correct; silently
// half-translating them is not.
const DROP = new Set([
  'thinking',            // adaptive reasoning -- 400s on OpenAI-shaped upstreams
  'context_management',  // beta, pairs with a header we cannot forward
  'output_config',       // effort / structured outputs, same pairing
  'metadata',
  'anthropic_version',
  'anthropic_beta',
  'mcp_servers',
  'container'
]);

export function toOpenAIRequest(req, modelId) {
  const out = { model: modelId, messages: [] };

  const system = flattenSystem(req.system);
  if (system) out.messages.push({ role: 'system', content: system });

  for (const m of req.messages || []) {
    out.messages.push(...convertMessage(m));
  }

  if (req.max_tokens != null) out.max_tokens = req.max_tokens;
  if (req.temperature != null) out.temperature = req.temperature;
  if (req.top_p != null) out.top_p = req.top_p;
  if (req.stop_sequences) out.stop = req.stop_sequences;
  if (req.stream) out.stream = true;

  if (Array.isArray(req.tools) && req.tools.length) {
    const tools = req.tools
      // Server-side Anthropic tools (web_search, text_editor, ...) have no
      // OpenAI equivalent; forwarding their bare names produces a 400.
      .filter((t) => t && t.name && !t.type)
      .map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description || '',
          parameters: t.input_schema || { type: 'object', properties: {} }
        }
      }));
    if (tools.length) out.tools = tools;
  }
  if (req.tool_choice) {
    const tc = req.tool_choice;
    if (tc.type === 'auto') out.tool_choice = 'auto';
    else if (tc.type === 'any') out.tool_choice = 'required';
    else if (tc.type === 'none') out.tool_choice = 'none';
    else if (tc.type === 'tool' && tc.name) out.tool_choice = { type: 'function', function: { name: tc.name } };
  }

  for (const [k, v] of Object.entries(req)) {
    if (DROP.has(k)) continue;
    if (k in out || ['system', 'messages', 'max_tokens', 'stop_sequences', 'tools', 'tool_choice'].includes(k)) continue;
    out[k] = v;
  }
  return out;
}

// `system` may be a string or an array of blocks. Flattening loses the
// positional attribution strip and any cache_control markers -- unavoidable
// when the upstream speaks OpenAI, and called out in the README.
export function flattenSystem(system) {
  if (!system) return '';
  if (typeof system === 'string') return system;
  if (!Array.isArray(system)) return '';
  return system.filter((b) => b && b.type === 'text' && b.text).map((b) => b.text).join('\n\n');
}

function convertMessage(m) {
  if (!m) return [];
  const content = m.content;
  if (typeof content === 'string') return [{ role: m.role, content }];
  if (!Array.isArray(content)) return [];

  const parts = [];
  const toolCalls = [];
  const toolResults = [];

  for (const b of content) {
    if (!b) continue;
    if (b.type === 'text') {
      parts.push({ type: 'text', text: b.text || '' });
    } else if (b.type === 'image' && b.source) {
      parts.push({ type: 'image_url', image_url: { url: imageUrl(b.source) } });
    } else if (b.type === 'tool_use') {
      toolCalls.push({
        id: b.id,
        type: 'function',
        function: { name: b.name, arguments: JSON.stringify(b.input == null ? {} : b.input) }
      });
    } else if (b.type === 'tool_result') {
      toolResults.push({
        role: 'tool',
        tool_call_id: b.tool_use_id,
        content: stringifyToolResult(b.content)
      });
    }
    // thinking / redacted_thinking blocks are dropped: there is nowhere to put
    // them in an OpenAI request, and echoing them back as text would corrupt
    // the conversation.
  }

  const out = [];
  // Tool results are their own OpenAI messages and must precede the assistant
  // turn that follows them.
  out.push(...toolResults);

  if (parts.length || toolCalls.length) {
    const msg = { role: m.role };
    if (parts.length === 1 && parts[0].type === 'text') msg.content = parts[0].text;
    else if (parts.length) msg.content = parts;
    else msg.content = null;
    if (toolCalls.length) msg.tool_calls = toolCalls;
    out.push(msg);
  }
  return out;
}

function imageUrl(source) {
  if (source.type === 'base64') return 'data:' + (source.media_type || 'image/png') + ';base64,' + source.data;
  if (source.type === 'url') return source.url;
  return '';
}

function stringifyToolResult(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n');
  }
  return content == null ? '' : JSON.stringify(content);
}

/* ---------- response: OpenAI -> Anthropic ---------- */

export const STOP_REASON = {
  stop: 'end_turn',
  length: 'max_tokens',
  tool_calls: 'tool_use',
  function_call: 'tool_use',
  content_filter: 'end_turn'
};

export function toAnthropicResponse(oai, requestedModel) {
  const choice = (oai.choices && oai.choices[0]) || {};
  const msg = choice.message || {};
  const content = [];

  if (msg.content) content.push({ type: 'text', text: String(msg.content) });
  for (const tc of msg.tool_calls || []) {
    content.push({
      type: 'tool_use',
      id: tc.id || 'toolu_' + Math.random().toString(36).slice(2),
      name: tc.function && tc.function.name,
      input: parseArgs(tc.function && tc.function.arguments)
    });
  }
  // Anthropic clients expect at least one block; an empty array reads as a
  // malformed response rather than an empty answer.
  if (!content.length) content.push({ type: 'text', text: '' });

  const usage = oai.usage || {};
  return {
    id: oai.id || 'msg_' + Math.random().toString(36).slice(2),
    type: 'message',
    role: 'assistant',
    model: requestedModel,
    content,
    stop_reason: STOP_REASON[choice.finish_reason] || 'end_turn',
    stop_sequence: null,
    usage: {
      input_tokens: usage.prompt_tokens || 0,
      output_tokens: usage.completion_tokens || 0
    }
  };
}

export function parseArgs(argumentsJson) {
  if (!argumentsJson) return {};
  try {
    const v = JSON.parse(argumentsJson);
    return v && typeof v === 'object' ? v : {};
  } catch (_) {
    // A truncated tool-call stream leaves invalid JSON. Returning {} keeps the
    // block well-formed; the client sees an empty input rather than a parse
    // error it cannot act on.
    return {};
  }
}

export function anthropicError(status, type, message) {
  return { type: 'error', error: { type, message: String(message || '') } };
}

export const ERROR_TYPE = {
  400: 'invalid_request_error',
  401: 'authentication_error',
  403: 'permission_error',
  404: 'not_found_error',
  413: 'request_too_large',
  429: 'rate_limit_error',
  500: 'api_error',
  529: 'overloaded_error'
};

// OpenAI Responses <-> OpenAI chat-completions translation.
//
// This is the Codex CLI surface. Codex removed `wire_api = "chat"` from its
// provider config (openai/codex#7782): `responses` is now the only wire
// protocol it speaks, so a gateway without `/v1/responses` cannot serve Codex
// at all, however OpenAI-compatible the rest of it is. The same is true of a
// growing set of agents built on the OpenAI Agents SDK, which targets
// `client.responses.create` rather than chat completions.
//
// The rules below were read off Codex's own SSE parser
// (codex-rs/codex-api/src/sse/responses.rs) and item model
// (codex-rs/protocol/src/models.rs), not off a blog post, because the failure
// mode for guessing is a client that hangs rather than one that errors:
//
//   * Codex ends a turn on `response.completed` and NOTHING else. A stream that
//     stops after its last token -- which is what a naive chat-completions
//     passthrough produces -- fails with "stream closed before
//     response.completed" after the whole answer already arrived.
//   * `response.completed.response` must parse as `{ id, usage? }` with `id`
//     REQUIRED. A completed event without an id is a hard parse error that
//     discards the turn.
//   * Tool calls reach Codex as `response.output_item.done` items of type
//     `function_call` carrying `call_id`, `name` and `arguments` (a JSON
//     *string*). The `response.function_call_arguments.delta` events are
//     explicitly ignored by Codex, so the item is the only thing that counts.
//   * Unknown event types are ignored, not rejected -- so emitting the full
//     canonical sequence for the OpenAI SDK's benefit costs Codex nothing.
//
// Request-side, this file is deliberately stricter than the Anthropic surface:
// a Responses body carries a dozen fields (`store`, `include`,
// `prompt_cache_key`, `service_tier`, `client_metadata`, ...) that mean nothing
// to a chat-completions upstream, so known fields are mapped and the rest are
// dropped. The Anthropic surface can pass unknown fields through because its
// callers use them for provider extensions; here the caller is an agent whose
// extras are all Responses-protocol bookkeeping.

import { clockNow } from "../lib/clock.js";
/* ---------- request: Responses -> OpenAI ---------- */

export function toOpenAIRequest(req, modelId) {
  const out = { model: modelId, messages: [] };

  const instructions = flattenText(req.instructions);
  if (instructions) out.messages.push({ role: 'system', content: instructions });

  out.messages.push(...convertInput(req.input));

  if (req.max_output_tokens != null) out.max_tokens = req.max_output_tokens;
  if (req.temperature != null) out.temperature = req.temperature;
  if (req.top_p != null) out.top_p = req.top_p;
  if (req.stream) out.stream = true;
  if (req.parallel_tool_calls != null) out.parallel_tool_calls = req.parallel_tool_calls;

  const tools = convertTools(req.tools);
  if (tools.length) out.tools = tools;

  const choice = convertToolChoice(req.tool_choice);
  if (choice !== undefined) out.tool_choice = choice;

  // `text.format` is where the Responses API puts structured outputs; chat
  // completions calls the same thing `response_format` and nests the schema one
  // level deeper. `text.verbosity` has no chat equivalent and is dropped.
  const format = req.text && req.text.format;
  if (format && format.type === 'json_schema' && format.schema) {
    out.response_format = {
      type: 'json_schema',
      json_schema: { name: format.name || 'response', schema: format.schema, strict: format.strict !== false }
    };
  } else if (format && format.type === 'json_object') {
    out.response_format = { type: 'json_object' };
  }

  return out;
}

// Freeform ("custom") tools have no chat-completions equivalent: the model is
// asked for a raw string rather than a JSON object. They are carried across as
// a one-property function so the tool still exists upstream, and the wrapper is
// unwrapped again on the way back -- see toolCallItem(). Codex ships apply_patch
// this way for some models, and dropping it would silently take away the
// model's only file-editing tool.
export const FREEFORM_ARG = 'input';

export function freeformToolNames(tools) {
  const names = new Set();
  for (const t of tools || []) {
    if (t && t.type === 'custom' && t.name) names.add(t.name);
  }
  return names;
}

function convertTools(tools) {
  const out = [];
  for (const t of tools || []) {
    if (!t) continue;
    if (t.type === 'function') {
      // Responses puts name/parameters flat on the tool; chat completions nests
      // them under `function`. Accept the nested shape too: SDKs that target
      // both surfaces have been seen sending it here.
      const fn = t.function && typeof t.function === 'object' ? t.function : t;
      if (!fn.name) continue;
      out.push({
        type: 'function',
        function: {
          name: fn.name,
          description: fn.description || '',
          // `strict` is deliberately not forwarded: it obliges the upstream to
          // enforce a schema subset (additionalProperties:false, every property
          // required) that most OpenAI-compatible providers reject outright.
          parameters: fn.parameters || { type: 'object', properties: {} }
        }
      });
    } else if (t.type === 'custom' && t.name) {
      out.push({
        type: 'function',
        function: {
          name: t.name,
          description: t.description || '',
          parameters: {
            type: 'object',
            properties: { [FREEFORM_ARG]: { type: 'string', description: 'The raw tool input, verbatim.' } },
            required: [FREEFORM_ARG]
          }
        }
      });
    }
    // Hosted tools (web_search, file_search, computer_use, mcp, local_shell)
    // run on OpenAI's side of a real Responses endpoint. There is nothing to
    // forward them to, and forwarding the bare name is a 400.
  }
  return out;
}

function convertToolChoice(tc) {
  if (tc == null) return undefined;
  if (typeof tc === 'string') return tc === 'any' ? 'required' : tc;
  if (tc.type === 'function' && tc.name) return { type: 'function', function: { name: tc.name } };
  if (tc.type === 'custom' && tc.name) return { type: 'function', function: { name: tc.name } };
  if (tc.type === 'allowed_tools' || tc.type === 'hosted_tool') return 'auto';
  return undefined;
}

// `input` is either a bare string (the whole user turn) or the item list that
// carries the entire conversation, since a `store: false` client -- which Codex
// always is -- replays its own history on every request.
function convertInput(input) {
  if (typeof input === 'string') return input ? [{ role: 'user', content: input }] : [];
  if (!Array.isArray(input)) return [];

  const messages = [];
  let pendingCalls = null;

  // An assistant turn that called tools has to arrive as ONE message carrying
  // every tool_call, followed by the tool results. Codex sends parallel calls as
  // consecutive `function_call` items, so they are accumulated until something
  // that is not a call ends the run.
  const flush = () => {
    if (!pendingCalls) return;
    messages.push({ role: 'assistant', content: null, tool_calls: pendingCalls });
    pendingCalls = null;
  };

  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    // An input message may omit `type` entirely -- the Responses API treats a
    // bare { role, content } as a message, and clients rely on that.
    const kind = item.type || (item.role ? 'message' : '');

    if (kind === 'function_call' || kind === 'custom_tool_call') {
      const args = kind === 'custom_tool_call'
        ? JSON.stringify({ [FREEFORM_ARG]: String(item.input == null ? '' : item.input) })
        : String(item.arguments == null ? '{}' : item.arguments);
      (pendingCalls || (pendingCalls = [])).push({
        id: item.call_id || item.id || 'call_' + randomId(),
        type: 'function',
        function: { name: item.name || '', arguments: args }
      });
      continue;
    }

    flush();

    if (kind === 'message') {
      const msg = convertMessage(item);
      if (msg) messages.push(msg);
    } else if (kind === 'function_call_output' || kind === 'custom_tool_call_output') {
      messages.push({
        role: 'tool',
        tool_call_id: item.call_id || item.id || '',
        content: stringifyOutput(item.output)
      });
    }
    // Dropped on purpose: `reasoning` items (we never issued encrypted content,
    // and echoing a summary back as text would corrupt the transcript),
    // `item_reference` (needs server-side state we do not keep), and the hosted
    // tool-call items that pair with the hosted tools dropped above.
  }

  flush();
  return messages;
}

function convertMessage(item) {
  // `developer` is the Responses API's name for what chat completions calls a
  // system message. Passing it through verbatim is a 400 on most upstreams.
  const role = item.role === 'developer' ? 'system' : (item.role || 'user');
  const content = item.content;

  if (typeof content === 'string') return content ? { role, content } : null;
  if (!Array.isArray(content)) return null;

  const parts = [];
  for (const b of content) {
    if (!b) continue;
    if (b.type === 'input_text' || b.type === 'output_text' || b.type === 'text' || b.type === 'summary_text') {
      parts.push({ type: 'text', text: String(b.text || '') });
    } else if (b.type === 'input_image' && b.image_url) {
      parts.push({ type: 'image_url', image_url: { url: b.image_url } });
    } else if (b.type === 'refusal' && b.refusal) {
      parts.push({ type: 'text', text: String(b.refusal) });
    }
    // input_file / input_audio have no chat-completions equivalent that every
    // provider accepts, and half-translating them is a 400 rather than a
    // degraded answer.
  }

  if (!parts.length) return null;
  if (parts.every((p) => p.type === 'text')) {
    return { role, content: parts.map((p) => p.text).join('\n') };
  }
  return { role, content: parts };
}

// A tool result is a string on the wire, or the structured content-item array
// the Responses API also allows. Chat completions only has the string.
function stringifyOutput(output) {
  if (output == null) return '';
  if (typeof output === 'string') return output;
  if (Array.isArray(output)) {
    return output
      .filter((b) => b && (b.type === 'input_text' || b.type === 'output_text' || b.type === 'text'))
      .map((b) => String(b.text || ''))
      .join('\n');
  }
  if (typeof output === 'object' && typeof output.content === 'string') return output.content;
  return JSON.stringify(output);
}

function flattenText(v) {
  if (!v) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map((b) => (typeof b === 'string' ? b : (b && b.text) || '')).filter(Boolean).join('\n\n');
  return '';
}

/* ---------- inspection, for routing ---------- */

// Does this conversation already carry a tool exchange? Same question the other
// two surfaces ask, and for the same reason: only a round-trip can trip a
// provider that cannot sustain an agent loop, and Codex is nothing but agent
// loops.
export function hasToolHistory(input) {
  if (!Array.isArray(input)) return false;
  for (const item of input) {
    if (!item) continue;
    const t = item.type;
    if (t === 'function_call' || t === 'function_call_output' ||
        t === 'custom_tool_call' || t === 'custom_tool_call_output') return true;
  }
  return false;
}

export function hasImage(input) {
  if (!Array.isArray(input)) return false;
  for (const item of input) {
    if (!item || !Array.isArray(item.content)) continue;
    for (const b of item.content) if (b && b.type === 'input_image') return true;
  }
  return false;
}

/* ---------- response: OpenAI -> Responses ---------- */

export function randomId() {
  return Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 8);
}

// The envelope every Responses payload repeats: `response.created`,
// `response.completed` and the non-streaming body all carry the same object,
// differing only in `status`, `output` and `usage`. The OpenAI SDK's Response
// model requires most of these fields to be present (null is fine, absent is
// not), which is why the nulls are spelled out rather than omitted.
export function envelope(req, model, id) {
  return {
    id,
    object: 'response',
    created_at: Math.floor(clockNow() / 1000),
    status: 'in_progress',
    background: false,
    error: null,
    incomplete_details: null,
    instructions: req.instructions == null ? null : req.instructions,
    max_output_tokens: req.max_output_tokens == null ? null : req.max_output_tokens,
    model,
    output: [],
    parallel_tool_calls: req.parallel_tool_calls !== false,
    previous_response_id: null,
    reasoning: { effort: (req.reasoning && req.reasoning.effort) || null, summary: null },
    // Said out loud rather than echoed: this gateway keeps no conversation
    // state, so a client that trusted `store: true` would send
    // `previous_response_id` on its next turn and lose the transcript.
    store: false,
    temperature: req.temperature == null ? null : req.temperature,
    text: req.text || { format: { type: 'text' } },
    tool_choice: req.tool_choice == null ? 'auto' : req.tool_choice,
    tools: req.tools || [],
    top_p: req.top_p == null ? null : req.top_p,
    truncation: 'disabled',
    usage: null,
    metadata: req.metadata || {}
  };
}

export function usageFrom(oaiUsage) {
  const u = oaiUsage || {};
  const input = u.prompt_tokens || 0;
  const output = u.completion_tokens || 0;
  const details = u.completion_tokens_details || {};
  return {
    input_tokens: input,
    input_tokens_details: { cached_tokens: (u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens) || 0 },
    output_tokens: output,
    output_tokens_details: { reasoning_tokens: details.reasoning_tokens || 0 },
    total_tokens: u.total_tokens || input + output
  };
}

// `length` is not an error and not a completion: the Responses protocol has a
// third terminal state for it, and a client that is told "completed" cannot
// know the answer was cut off.
export function statusFor(finishReason) {
  if (finishReason === 'length') return { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } };
  if (finishReason === 'content_filter') return { status: 'incomplete', incomplete_details: { reason: 'content_filter' } };
  return { status: 'completed', incomplete_details: null };
}

export function messageItem(text) {
  return {
    type: 'message',
    id: 'msg_' + randomId(),
    status: 'completed',
    role: 'assistant',
    content: [{ type: 'output_text', text: String(text == null ? '' : text), annotations: [] }]
  };
}

export function reasoningItem(text) {
  return {
    type: 'reasoning',
    id: 'rs_' + randomId(),
    summary: text ? [{ type: 'summary_text', text: String(text) }] : [],
    content: []
  };
}

// A chat tool_call becomes a `function_call` item -- or a `custom_tool_call`
// one when the tool was declared freeform, unwrapping the single-property
// object the model was asked to produce. `call_id` is what the client echoes
// back as `function_call_output.call_id`, so it has to survive verbatim.
export function toolCallItem(tc, freeform) {
  const name = (tc.function && tc.function.name) || '';
  const args = (tc.function && tc.function.arguments) || '';
  const callId = tc.id || 'call_' + randomId();

  if (freeform && freeform.has(name)) {
    return {
      type: 'custom_tool_call',
      id: 'ctc_' + randomId(),
      status: 'completed',
      call_id: callId,
      name,
      input: unwrapFreeform(args)
    };
  }
  return {
    type: 'function_call',
    id: 'fc_' + randomId(),
    status: 'completed',
    call_id: callId,
    name,
    // The Responses API carries arguments as a JSON *string*, not an object.
    // Codex parses it itself, and an object here fails that parse.
    arguments: args || '{}'
  };
}

export function unwrapFreeform(args) {
  try {
    const v = JSON.parse(args);
    if (v && typeof v === 'object' && typeof v[FREEFORM_ARG] === 'string') return v[FREEFORM_ARG];
  } catch (_) { /* a truncated stream leaves invalid JSON */ }
  return String(args || '');
}

export function toResponsesResponse(oai, req, model, freeform) {
  const choice = (oai.choices && oai.choices[0]) || {};
  const msg = choice.message || {};
  const out = envelope(req, model, 'resp_' + randomId());

  const reasoning = msg.reasoning_content || msg.reasoning;
  if (typeof reasoning === 'string' && reasoning) out.output.push(reasoningItem(reasoning));

  if (msg.content) out.output.push(messageItem(msg.content));
  else if (msg.refusal) out.output.push(messageItem(msg.refusal));

  for (const tc of msg.tool_calls || []) out.output.push(toolCallItem(tc, freeform));

  // An empty `output` reads as a malformed response rather than an empty
  // answer, exactly as it does on the Anthropic surface.
  if (!out.output.length) out.output.push(messageItem(''));

  Object.assign(out, statusFor(choice.finish_reason));
  out.usage = usageFrom(oai.usage);
  // The SDK convenience field. Cheap here, and clients that read it get the
  // same string they would from OpenAI.
  out.output_text = out.output
    .filter((i) => i.type === 'message')
    .flatMap((i) => i.content.filter((p) => p.type === 'output_text').map((p) => p.text))
    .join('');
  return out;
}

export function responsesError(status, message, code) {
  return {
    error: {
      message: String(message || ''),
      type: ERROR_TYPE[status] || 'server_error',
      code: code || null,
      param: null
    }
  };
}

export const ERROR_TYPE = {
  400: 'invalid_request_error',
  401: 'authentication_error',
  403: 'permission_error',
  404: 'not_found_error',
  413: 'invalid_request_error',
  422: 'invalid_request_error',
  429: 'rate_limit_error',
  500: 'server_error',
  502: 'server_error',
  503: 'server_error'
};

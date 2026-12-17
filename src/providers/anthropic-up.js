// Native Anthropic upstream adapter.
//
// The OpenAI adapter (providers/openai.js) speaks /chat/completions to every
// upstream; this one speaks Anthropic's own /v1/messages. It exists for one
// reason: an OpenAI-shaped translation cannot carry what Anthropic's protocol
// is built around -- thinking blocks and their signatures, cache_control
// markers, and the beta headers that gate the newer body fields. Dropping those
// is not a cosmetic loss; a Claude Code session against a translated upstream
// loses prompt caching (cost) and multi-turn thinking (capability).
//
// Two modes, chosen per attempt by the executor:
//
//   * translated -- the caller spoke OpenAI/Responses/Gemini. The OpenAI body
//     is translated here, and the Anthropic answer is translated back, so the
//     rest of the gateway keeps trading in OpenAI-shaped objects.
//   * native -- the caller spoke Anthropic (/v1/messages). The caller's own
//     body goes upstream with only the model rewritten, and the answer is
//     relayed as received. Nothing is lost in either direction.
//
// Every failure verdict (classify) is shared with the OpenAI adapter; only the
// wire shape differs.

import { clockNow } from "../lib/clock.js";
import { classify, VERDICT } from './openai.js';

export const DEFAULT_VERSION = '2023-06-01';
// Required by Anthropic when the caller did not send one. The surfaces cap
// max_tokens at the plan's ceiling before this runs, so a generous default
// here is still bounded by that.
export const DEFAULT_MAX_TOKENS = 4096;

export function chatUrl(baseUrl) {
  return String(baseUrl).replace(/\/+$/, '') + '/v1/messages';
}

// `version` and `beta` are the caller's own anthropic-version / anthropic-beta
// values, forwarded only on the native path: a translated request never carries
// a beta body field, and a beta header without its field is a hard 400.
export async function callUpstream({ baseUrl, apiKey, body, signal, version, beta }) {
  const headers = {
    'content-type': 'application/json',
    accept: body.stream ? 'text/event-stream' : 'application/json',
    'anthropic-version': version || DEFAULT_VERSION
  };
  if (apiKey) headers['x-api-key'] = apiKey;
  if (beta) headers['anthropic-beta'] = beta;
  return fetch(String(baseUrl).replace(/\/+$/, '') + '/v1/messages', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
    // Same rule as the OpenAI adapter: a redirect would carry the installer's
    // key to a host nobody named.
    redirect: 'manual'
  });
}

export { classify, VERDICT };

/* ---------- request: OpenAI shape -> Anthropic shape ---------- */

// Constructs the body field by field rather than copying the input: Anthropic
// rejects unknown fields, and the OpenAI shape carries several (stream_options,
// parallel_tool_calls, reasoning_effort, ...) that have no equivalent here.
export function toAnthropicRequest(oai, modelId) {
  const out = { model: modelId, messages: [] };

  const system = [];
  const toolResults = [];   // pending role:'tool' messages, merged into one user turn
  const flushToolResults = () => {
    if (!toolResults.length) return;
    out.messages.push({ role: 'user', content: toolResults.slice() });
    toolResults.length = 0;
  };

  for (const m of oai.messages || []) {
    if (!m) continue;
    if (m.role === 'system' || m.role === 'developer') {
      pushText(system, m.content);
      continue;
    }
    if (m.role === 'tool') {
      // Anthropic wants every tool_result inside the user turn that follows the
      // assistant's tool_use; consecutive tool messages merge into one turn.
      toolResults.push({
        type: 'tool_result',
        tool_use_id: m.tool_call_id || '',
        content: toolResultContent(m.content)
      });
      continue;
    }
    flushToolResults();

    const blocks = [];
    const parts = Array.isArray(m.content) ? m.content : [{ type: 'text', text: m.content }];
    for (const p of parts) {
      if (!p) continue;
      if (p.type === 'text' && p.text) blocks.push({ type: 'text', text: String(p.text) });
      else if (p.type === 'image_url' && p.image_url && p.image_url.url) blocks.push(imageBlock(p.image_url.url));
    }
    for (const tc of m.tool_calls || []) {
      blocks.push({
        type: 'tool_use',
        id: tc.id || 'toolu_' + Math.random().toString(36).slice(2, 12),
        name: (tc.function && tc.function.name) || '',
        input: parseArgs(tc.function && tc.function.arguments)
      });
    }
    if (blocks.length) {
      out.messages.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: blocks });
    }
  }
  flushToolResults();

  // An assistant turn that carried tool_calls but no text arrives as a block
  // array above; a wholly empty message list cannot be valid, so give the
  // upstream something to answer.
  if (!out.messages.length) out.messages.push({ role: 'user', content: [{ type: 'text', text: 'ping' }] });

  if (system.length) out.system = system.length === 1 && typeof system[0] === 'string'
    ? system[0]
    : system.map((s) => (typeof s === 'string' ? { type: 'text', text: s } : s));

  if (Array.isArray(oai.tools) && oai.tools.length) {
    const tools = oai.tools
      .filter((t) => t && t.function && t.function.name)
      .map((t) => ({
        name: t.function.name,
        description: t.function.description || '',
        input_schema: t.function.parameters && typeof t.function.parameters === 'object'
          ? t.function.parameters
          : { type: 'object', properties: {} }
      }));
    if (tools.length) out.tools = tools;
  }
  if (oai.tool_choice != null) {
    if (oai.tool_choice === 'auto') out.tool_choice = { type: 'auto' };
    else if (oai.tool_choice === 'required') out.tool_choice = { type: 'any' };
    else if (oai.tool_choice === 'none') out.tool_choice = { type: 'none' };
    else if (oai.tool_choice.type === 'function' && oai.tool_choice.function && oai.tool_choice.function.name) {
      out.tool_choice = { type: 'tool', name: oai.tool_choice.function.name };
    }
  }

  // Anthropic requires max_tokens; OpenAI callers often omit it.
  const maxTokens = Number(oai.max_tokens);
  out.max_tokens = Number.isFinite(maxTokens) && maxTokens > 0 ? Math.round(maxTokens) : DEFAULT_MAX_TOKENS;
  if (Number.isFinite(Number(oai.temperature))) out.temperature = Number(oai.temperature);
  if (Number.isFinite(Number(oai.top_p))) out.top_p = Number(oai.top_p);
  if (oai.stop) out.stop_sequences = Array.isArray(oai.stop) ? oai.stop.map(String) : [String(oai.stop)];
  if (oai.stream) out.stream = true;
  return out;
}

function pushText(into, content) {
  if (!content) return;
  if (typeof content === 'string') { if (content.trim()) into.push(content); return; }
  if (Array.isArray(content)) {
    const text = content.filter((p) => p && p.type === 'text' && p.text).map((p) => p.text).join('\n');
    if (text.trim()) into.push(text);
  }
}

function imageBlock(url) {
  const s = String(url);
  const data = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(s);
  if (data && data[2]) {
    return { type: 'image', source: { type: 'base64', media_type: data[1] || 'image/png', data: data[3] } };
  }
  if (/^https?:\/\//i.test(s)) return { type: 'image', source: { type: 'url', url: s } };
  // Not something Anthropic can read; an empty image block would 400 the whole
  // request, so it is dropped rather than forwarded broken.
  return null;
}

function toolResultContent(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.filter((p) => p && p.type === 'text' && p.text).map((p) => p.text).join('\n');
  }
  return content == null ? '' : JSON.stringify(content);
}

export function parseArgs(argumentsJson) {
  if (!argumentsJson) return {};
  try {
    const v = JSON.parse(argumentsJson);
    return v && typeof v === 'object' ? v : {};
  } catch (_) {
    // A truncated tool-call stream leaves invalid JSON; an empty input keeps
    // the block well-formed.
    return {};
  }
}

/* ---------- response: Anthropic shape -> OpenAI shape (translated mode) ---------- */

const STOP_REASON = {
  end_turn: 'stop',
  stop_sequence: 'stop',
  max_tokens: 'length',
  tool_use: 'tool_calls',
  refusal: 'stop'
};

export function toOpenAIJson(anth, requestedModel) {
  const blocks = Array.isArray(anth && anth.content) ? anth.content : [];
  let text = '';
  let reasoning = '';
  const toolCalls = [];
  for (const b of blocks) {
    if (!b) continue;
    if (b.type === 'text' && b.text) text += b.text;
    else if (b.type === 'thinking' && b.thinking) reasoning += b.thinking;
    else if (b.type === 'tool_use') {
      toolCalls.push({
        id: b.id || 'toolu_' + Math.random().toString(36).slice(2),
        type: 'function',
        function: { name: b.name || '', arguments: JSON.stringify(b.input == null ? {} : b.input) }
      });
    }
    // redacted_thinking carries no readable content and no OpenAI equivalent.
  }

  const usage = anth.usage || {};
  const out = {
    id: 'chatcmpl-' + (anth.id || Math.random().toString(36).slice(2)),
    object: 'chat.completion',
    created: Math.floor((Date.parse(anth.created_at) || clockNow()) / 1000),
    model: requestedModel,
    choices: [{
      index: 0,
      message: {
        role: 'assistant',
        ...(text ? { content: text } : { content: null }),
        ...(reasoning ? { reasoning_content: reasoning } : {}),
        ...(toolCalls.length ? { tool_calls: toolCalls } : {})
      },
      finish_reason: STOP_REASON[anth.stop_reason] || 'stop'
    }],
    usage: {
      prompt_tokens: usage.input_tokens || 0,
      completion_tokens: usage.output_tokens || 0
    }
  };
  return out;
}

/* ---------- response: Anthropic SSE -> OpenAI chunk SSE (translated mode) ---------- */

// Emits the chunk shape every downstream consumer already reads
// (finalizeOpenAIStream, translateToAnthropicStream, translateToResponsesStream
// and the Gemini translation all parse chat.completion.chunk frames), so an
// Anthropic upstream needs no special casing below the adapter.
//
// Anthropic's event contract maps cleanly:
//   message_start        -> first chunk, carrying prompt usage
//   content_block_start  -> tool_use opens a tool_call slot; text opens nothing
//   content_block_delta  -> text_delta | thinking_delta | input_json_delta
//   message_delta        -> stop_reason and the output token count
//   message_stop         -> [DONE]
//   error                -> a chunk with error, then [DONE]
export function toOpenAIChunkStream(rawBody) {
  const id = 'chatcmpl-anthropic-' + Math.random().toString(36).slice(2, 12);
  let model = '';
  let inputTokens = 0;
  let outputTokens = 0;
  const toolBlocks = new Map();   // anthropic block index -> openai tool_call index

  const frame = (obj) => encoder.encode('data: ' + JSON.stringify(obj) + '\n\n');
  const chunk = (delta, extra = {}) => ({
    id, object: 'chat.completion.chunk', created: Math.floor(clockNow() / 1000),
    model, choices: [{ index: 0, delta, finish_reason: null }], ...extra
  });

  return new ReadableStream({
    async start(controller) {
      const dec = new TextDecoder();
      const enc = new TextEncoder();
      let ended = false;
      const finish = () => { if (!ended) { ended = true; try { controller.enqueue(enc.encode('data: [DONE]\n\n')); } catch (_) {} } };

      try {
        for await (const data of sseDataFrames(rawBody)) {
          if (data === '[DONE]') break;
          let ev;
          try { ev = JSON.parse(data); } catch (_) { continue; }

          switch (ev.type) {
            case 'message_start': {
              model = (ev.message && ev.message.model) || model;
              const u = (ev.message && ev.message.usage) || {};
              inputTokens = u.input_tokens || 0;
              controller.enqueue(frame(chunk({}, { usage: { prompt_tokens: inputTokens, completion_tokens: 0 } })));
              break;
            }
            case 'content_block_start': {
              const b = ev.content_block || {};
              if (b.type === 'tool_use') {
                const slot = toolBlocks.size;
                toolBlocks.set(ev.index, slot);
                controller.enqueue(frame(chunk({
                  tool_calls: [{ index: slot, id: b.id || 'toolu_' + Math.random().toString(36).slice(2), type: 'function', function: { name: b.name || '', arguments: '' } }]
                })));
              }
              break;
            }
            case 'content_block_delta': {
              const d = ev.delta || {};
              if (d.type === 'text_delta' && d.text) controller.enqueue(frame(chunk({ content: d.text })));
              else if (d.type === 'thinking_delta' && d.thinking) controller.enqueue(frame(chunk({ reasoning_content: d.thinking })));
              else if (d.type === 'input_json_delta' && d.partial_json) {
                const slot = toolBlocks.get(ev.index);
                if (slot != null) controller.enqueue(frame(chunk({ tool_calls: [{ index: slot, function: { arguments: d.partial_json } }] })));
              }
              break;
            }
            case 'message_delta': {
              outputTokens = (ev.usage && ev.usage.output_tokens) || outputTokens;
              const stop = STOP_REASON[(ev.delta && ev.delta.stop_reason)] || 'stop';
              controller.enqueue(frame(Object.assign(chunk({}, { usage: { prompt_tokens: inputTokens, completion_tokens: outputTokens } }), {
                choices: [{ index: 0, delta: {}, finish_reason: stop }]
              })));
              break;
            }
            case 'error': {
              controller.enqueue(frame({ error: (ev.error && ev.error.message) ? ev.error : { message: 'upstream stream failed' } }));
              break;
            }
            // ping, content_block_stop, message_stop: nothing to translate.
          }
        }
      } catch (err) {
        // The failure is reported inside the stream (hard invariant 10); the
        // [DONE] below still goes out so the client's parser ends cleanly.
        try { controller.enqueue(frame({ error: { message: 'upstream stream failed: ' + ((err && err.message) || 'connection closed') } })); } catch (_) {}
      } finally {
        finish();
        try { controller.close(); } catch (_) {}
      }
    }
  });
}

/* ---------- passthrough helpers (native mode) ---------- */

// Relays the upstream's bytes untouched -- this is the whole point of the
// native path -- while reading the frames in a decoded copy for the two things
// the gateway must still do: rewrite the model name when this install hides the
// upstream, and report usage so the log row and the cost headers are written.
export function tapAnthropicStream(rawBody, { model = null, onUsage = null, onEnd = null } = {}) {
  let inputTokens = 0;
  let outputTokens = 0;
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    if (onUsage) { try { onUsage({ input_tokens: inputTokens, output_tokens: outputTokens }); } catch (_) {} }
    if (onEnd) { try { onEnd({ prompt_tokens: inputTokens, completion_tokens: outputTokens }); } catch (_) {} }
  };

  // Decoding begins only when there is something to look for; otherwise the
  // bytes are relayed untouched, which is the whole point of the native path.
  const active = !!(model || onUsage);

  return new ReadableStream({
    async start(controller) {
      const dec = new TextDecoder();
      let pending = '';
      try {
        const reader = rawBody.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!active) { controller.enqueue(value); continue; }
          pending += dec.decode(value, { stream: true });
          // Emit only up to the last COMPLETE frame. Bytes are relayed
          // verbatim -- the hold changes chunking, never content -- but a
          // keep-alive (a real `ping` event, injected by withKeepAlive around
          // this stream) can then be inserted BETWEEN frames rather than into
          // the middle of one, which would corrupt it.
          const cut = lastFrameEnd(pending);
          if (cut === -1) continue;
          const frame = pending.slice(0, cut);
          pending = pending.slice(cut);
          controller.enqueue(encoder.encode(relayFrame(frame, model)));
        }
        if (pending) controller.enqueue(encoder.encode(relayFrame(pending, model)));
        try { reader.releaseLock(); } catch (_) {}
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        finish();
      }
    }
  });

  function relayFrame(frame, rewriteModel) {
    let out = '';
    for (const line of frame.split('\n')) {
      const clean = line.endsWith('\r') ? line.slice(0, -1) : line;
      noteUsage(clean);
      out += relayLine(clean, rewriteModel) + '\n';
    }
    return out;
  }

  function noteUsage(line) {
    if (!line.startsWith('data:')) return;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') return;
    let ev;
    try { ev = JSON.parse(payload); } catch (_) { return; }
    if (!ev || typeof ev !== 'object') return;
    if (ev.type === 'message_start' && ev.message && ev.message.usage) {
      inputTokens = ev.message.usage.input_tokens || inputTokens;
    } else if (ev.type === 'message_delta' && ev.usage) {
      outputTokens = ev.usage.output_tokens || outputTokens;
    }
  }
}

// Byte offset at which the last complete SSE frame in `buf` ends, or -1 when
// no complete frame has arrived yet. Both terminator styles are honoured; the
// later boundary wins.
function lastFrameEnd(buf) {
  const lf = buf.lastIndexOf('\n\n');
  const crlf = buf.lastIndexOf('\r\n\r\n');
  if (lf === -1 && crlf === -1) return -1;
  return Math.max(lf + 2, crlf + 4);
}

const encoder = new TextEncoder();

// One relayed line, as text without its newline: the original bytes, except
// that a model rewrite touches message_start -- the one frame that names the
// upstream model.
function relayLine(line, model) {
  if (!model || !line.startsWith('data:')) return line;
  const payload = line.slice(5).trim();
  if (!payload || payload === '[DONE]') return line;
  try {
    const ev = JSON.parse(payload);
    if (ev && ev.type === 'message_start' && ev.message && ev.message.model) {
      ev.message.model = model;
      return 'data: ' + JSON.stringify(ev);
    }
  } catch (_) { /* relayed untouched */ }
  return line;
}

/* ---------- commit-point detection ---------- */

// peekMeaningful's test for an Anthropic stream. A frame is meaningful when it
// carries content or a failure; message_start (usage only) and pings are not,
// exactly as on the OpenAI path where headers and heartbeats commit nothing.
export function hasAnthropicMeaningful(text) {
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    let ev;
    try { ev = JSON.parse(payload); } catch (_) { continue; }
    if (!ev || typeof ev !== 'object') continue;
    if (ev.type === 'content_block_delta') {
      const d = ev.delta || {};
      if ((d.type === 'text_delta' && d.text) || (d.type === 'thinking_delta' && d.thinking) || (d.type === 'input_json_delta' && d.partial_json)) return true;
      continue;
    }
    if (ev.type === 'content_block_start' && ev.content_block && ev.content_block.type === 'tool_use') return true;
    if (ev.type === 'error') return true;
  }
  return false;
}

/* ---------- shared: SSE data frames of a raw body ---------- */

// Yields the `data:` payload of every frame. Kept here rather than imported
// from stream.js only because stream.js imports nothing today; the parsing is
// the same incremental, partial-frame-safe reader.
async function* sseDataFrames(body) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let sep;
      while ((sep = frameEnd(buf)) !== -1) {
        const frameText = buf.slice(0, sep.at);
        buf = buf.slice(sep.at + sep.len);
        const data = dataLines(frameText);
        if (data !== null) yield data;
      }
    }
    const tail = dataLines(buf);
    if (tail !== null) yield tail;
  } finally {
    try { reader.releaseLock(); } catch (_) {}
  }
}

function frameEnd(buf) {
  const lf = buf.indexOf('\n\n');
  const crlf = buf.indexOf('\r\n\r\n');
  if (lf === -1 && crlf === -1) return -1;
  if (crlf === -1 || (lf !== -1 && lf < crlf)) return { at: lf, len: 2 };
  return { at: crlf, len: 4 };
}

function dataLines(frame) {
  const lines = frame.split(/\r?\n/);
  const data = [];
  for (const line of lines) {
    if (line.startsWith(':')) continue;
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  if (!data.length) return null;
  return data.join('\n');
}

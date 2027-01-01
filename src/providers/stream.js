// SSE plumbing: incremental parsing, keep-alive synthesis, and the
// OpenAI -> Anthropic and OpenAI -> Responses event translations.
//
// The keep-alive part is not an optimisation. Claude Code runs a byte-level
// watchdog on ANTHROPIC_BASE_URL connections and aborts a stream that sends
// nothing for 300 seconds. Anthropic's own API fills long thinking pauses with
// `ping` events; OpenAI-compatible upstreams mostly send nothing at all. If
// this gateway does not synthesise pings, a long tool-heavy turn dies mid-answer
// and looks like a gateway bug -- which it would be.

import { clockNow } from "../lib/clock.js";
import * as responses from './responses.js';

export const PING_INTERVAL_MS = 15000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/* ---------- incremental SSE parsing ---------- */

// Yields the `data:` payloads of an SSE body as they arrive. Buffers partial
// frames: an upstream is free to split a frame across TCP chunks and several do.
export async function* sseEvents(body) {
  const reader = body.getReader();
  let buf = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let sep;
      while ((sep = indexOfFrameEnd(buf)) !== -1) {
        const frame = buf.slice(0, sep.at);
        buf = buf.slice(sep.at + sep.len);
        const data = dataOf(frame);
        if (data !== null) yield data;
      }
    }
    const tail = dataOf(buf);
    if (tail !== null) yield tail;
  } finally {
    try { reader.releaseLock(); } catch (_) {}
  }
}

function indexOfFrameEnd(buf) {
  const lf = buf.indexOf('\n\n');
  const crlf = buf.indexOf('\r\n\r\n');
  if (lf === -1 && crlf === -1) return -1;
  if (crlf === -1 || (lf !== -1 && lf < crlf)) return { at: lf, len: 2 };
  return { at: crlf, len: 4 };
}

function dataOf(frame) {
  const lines = frame.split(/\r?\n/);
  const data = [];
  for (const line of lines) {
    if (line.startsWith(':')) continue; // comment / keep-alive
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  if (!data.length) return null;
  return data.join('\n');
}

/* ---------- writer helpers ---------- */

export function sseFrame(event, data) {
  return encoder.encode('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n');
}

export function sseRaw(text) {
  return encoder.encode(text);
}

// Wraps a ReadableStream so that whenever it goes quiet for `intervalMs`, a
// keep-alive is emitted. `makePing` decides what a keep-alive looks like: a
// real `ping` event for Anthropic clients, an SSE comment for OpenAI ones
// (comments are ignored by every conformant parser, so they are safe to inject
// into a passthrough).
export function withKeepAlive(source, makePing, intervalMs = PING_INTERVAL_MS) {
  return new ReadableStream({
    async start(controller) {
      let closed = false;
      const timer = setInterval(() => {
        if (closed) return;
        try { controller.enqueue(makePing()); } catch (_) { /* already closed */ }
      }, intervalMs);

      const reader = source.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          controller.enqueue(value);
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        closed = true;
        clearInterval(timer);
        try { reader.releaseLock(); } catch (_) {}
      }
    }
  });
}

/* ---------- OpenAI SSE: guaranteed termination ---------- */

// Passes an OpenAI-shaped stream through byte-for-byte, and guarantees it ends
// the way a client expects it to.
//
// The Anthropic path has always done this (message_stop, or an `error` event
// when the upstream dies mid-answer). The OpenAI path was a raw passthrough, so
// it inherited whatever the upstream did or failed to do:
//
//   * upstream drops the connection mid-answer -> the body simply stopped. To
//     an OpenAI-compatible client that is a truncated message with no reason:
//     Kilo Code words it "Response ended unexpectedly and may be incomplete".
//   * upstream closes without `data: [DONE]` -> same symptom, on a stream that
//     actually finished. Several free-tier providers do exactly this.
//
// So: detection only, on a decoded copy -- the original bytes are enqueued
// untouched -- and whatever the upstream left out is added at the end.
export function finalizeOpenAIStream(source, { forwardUsage = true, onEnd = null, model = null, normalize = null } = {}) {
  return new ReadableStream({
    async start(controller) {
      const reader = source.getReader();
      let pending = '';
      let sawDone = false;
      let sawFinish = false;
      let sawAnything = false;
      let usage = null;
      let ended = false;
      const finish = () => {
        if (ended) return;
        ended = true;
        if (onEnd) { try { onEnd(usage); } catch (_) {} }
      };

      // Line by line rather than byte for byte: the one frame the gateway may
      // withhold is the usage-only chunk (`choices: []`, a `usage` object) the
      // upstream sends because reshape() asked for it. A client that did not
      // ask gets the stream it expected -- several index choices[0] on every
      // chunk and would throw on an empty array -- while one that asked sees
      // the chunk exactly as the provider sent it.
      const emit = (text) => {
        pending += text;
        const lines = pending.split(/\r?\n/);
        pending = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data:')) { controller.enqueue(encoder.encode(line + '\n')); continue; }
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') { sawDone = true; controller.enqueue(encoder.encode(line + '\n')); continue; }
          if (!payload) { controller.enqueue(encoder.encode(line + '\n')); continue; }
          sawAnything = true;
          let chunk = null;
          try { chunk = JSON.parse(payload); } catch (_) { /* relayed untouched below */ }
          let rewritten = false;
          if (chunk && normalize) { chunk = normalize(chunk); rewritten = true; }
          if (chunk && chunk.usage) usage = chunk.usage;
          const choice = (chunk && chunk.choices && chunk.choices[0]) || {};
          if (choice.finish_reason) sawFinish = true;
          const usageOnly = chunk && chunk.usage && Array.isArray(chunk.choices) && chunk.choices.length === 0;
          if (usageOnly && !forwardUsage) continue;
          // Every chunk announces a model. When the caller is not supposed to
          // know which model behind the name answered (Settings → hide the
          // upstream), the announcement is rewritten in place -- re-serialised
          // only for the chunks that carry it, so the rest of the stream is
          // still relayed byte for byte. The match is by presence, not by the
          // id we asked for: a meta-router answers under its own pick
          // (`liquid/lfm-3-1.7b:free` for a request to `openrouter/free`), and
          // an equality check against the requested id let that name through.
          if (model && chunk && chunk.model !== model.to) {
            chunk.model = model.to;
            rewritten = true;
          }
          if (rewritten) {
            controller.enqueue(encoder.encode('data: ' + JSON.stringify(chunk) + '\n'));
            continue;
          }
          controller.enqueue(encoder.encode(line + '\n'));
        }
      };

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          emit(decoder.decode(value, { stream: true }));
        }
        if (pending) { emit('\n'); }
        // A clean end. If the upstream never said why it stopped, say it for
        // them -- it did finish, it just did not spell it out.
        if (!sawDone) {
          if (!sawFinish && sawAnything) {
            controller.enqueue(encoder.encode(
              'data: ' + JSON.stringify({
                object: 'chat.completion.chunk',
                choices: [{ index: 0, delta: {}, finish_reason: 'stop' }]
              }) + '\n\n'
            ));
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        }
      } catch (err) {
        // Past the commit point there is no falling back (hard invariant 10),
        // so the failure is reported INSIDE the stream. No synthetic
        // finish_reason here: the answer did not finish, and claiming "stop"
        // would tell the client a complete message had arrived.
        try {
          controller.enqueue(encoder.encode(
            'data: ' + JSON.stringify({
              error: {
                type: 'upstream_error',
                message: 'upstream stream failed: ' + ((err && err.message) || 'connection closed')
              }
            }) + '\n\n'
          ));
          if (!sawDone) controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        } catch (_) { /* client already went away */ }
      } finally {
        try { reader.releaseLock(); } catch (_) {}
        try { controller.close(); } catch (_) {}
        finish();
      }
    }
  });
}

/* ---------- OpenAI SSE -> Anthropic SSE ---------- */

// Anthropic's event order is a contract, not a suggestion: message_start,
// then per-block start/delta/stop, then message_delta carrying stop_reason and
// output token usage, then message_stop. A client that receives them out of
// order treats the message as malformed.
export function translateToAnthropicStream(upstreamBody, { requestedModel, onUsage, onEnd }) {
  const messageId = 'msg_' + Math.random().toString(36).slice(2, 14);

  const source = new ReadableStream({
    async start(controller) {
      const send = (event, data) => controller.enqueue(sseFrame(event, data));
      let blockIndex = -1;
      let openBlock = null; // 'text' | 'tool'
      const toolIndexToBlock = new Map();
      let stopReason = 'end_turn';
      let usage = { input_tokens: 0, output_tokens: 0 };
      let started = false;
      let ended = false;
      // Fired exactly once however the stream ends, with whatever usage the
      // upstream reported by then: this is where a streaming request's log
      // row is written, so a stream that dies still leaves one.
      const finish = () => {
        if (ended) return;
        ended = true;
        if (onEnd) { try { onEnd({ prompt_tokens: usage.input_tokens, completion_tokens: usage.output_tokens }); } catch (_) {} }
      };

      const openText = () => {
        if (openBlock === 'text') return;
        closeBlock();
        blockIndex++;
        openBlock = 'text';
        send('content_block_start', { type: 'content_block_start', index: blockIndex, content_block: { type: 'text', text: '' } });
      };
      const closeBlock = () => {
        if (openBlock === null) return;
        send('content_block_stop', { type: 'content_block_stop', index: blockIndex });
        openBlock = null;
      };

      try {
        send('message_start', {
          type: 'message_start',
          message: {
            id: messageId, type: 'message', role: 'assistant', model: requestedModel,
            content: [], stop_reason: null, stop_sequence: null,
            usage: { input_tokens: 0, output_tokens: 0 }
          }
        });
        started = true;

        for await (const data of sseEvents(upstreamBody)) {
          if (data === '[DONE]') break;
          let chunk;
          try { chunk = JSON.parse(data); } catch (_) { continue; }

          if (chunk.usage) {
            usage = {
              input_tokens: chunk.usage.prompt_tokens || usage.input_tokens,
              output_tokens: chunk.usage.completion_tokens || usage.output_tokens
            };
          }
          const choice = (chunk.choices && chunk.choices[0]) || {};
          const delta = choice.delta || {};

          if (delta.content) {
            openText();
            send('content_block_delta', {
              type: 'content_block_delta', index: blockIndex,
              delta: { type: 'text_delta', text: String(delta.content) }
            });
          }

          for (const tc of delta.tool_calls || []) {
            const slot = tc.index == null ? 0 : tc.index;
            if (!toolIndexToBlock.has(slot)) {
              closeBlock();
              blockIndex++;
              openBlock = 'tool';
              toolIndexToBlock.set(slot, blockIndex);
              send('content_block_start', {
                type: 'content_block_start', index: blockIndex,
                content_block: {
                  type: 'tool_use',
                  id: tc.id || 'toolu_' + Math.random().toString(36).slice(2, 12),
                  name: (tc.function && tc.function.name) || '',
                  input: {}
                }
              });
            }
            const partial = tc.function && tc.function.arguments;
            if (partial) {
              send('content_block_delta', {
                type: 'content_block_delta', index: toolIndexToBlock.get(slot),
                delta: { type: 'input_json_delta', partial_json: String(partial) }
              });
            }
          }

          if (choice.finish_reason) {
            stopReason = FINISH_TO_STOP[choice.finish_reason] || 'end_turn';
          }
        }

        closeBlock();
        send('message_delta', {
          type: 'message_delta',
          delta: { stop_reason: stopReason, stop_sequence: null },
          usage: { output_tokens: usage.output_tokens }
        });
        send('message_stop', { type: 'message_stop' });
        if (onUsage) onUsage(usage);
        controller.close();
      } catch (err) {
        // Past the commit point there is no falling back to another provider
        // (hard invariant 10), so the failure is reported inside the stream --
        // an Anthropic `error` event, which clients understand -- rather than
        // by silently truncating.
        if (started) {
          try {
            send('error', { type: 'error', error: { type: 'api_error', message: 'upstream stream failed: ' + (err && err.message) } });
          } catch (_) {}
        }
        controller.close();
      } finally {
        finish();
      }
    }
  });

  return withKeepAlive(source, () => sseFrame('ping', { type: 'ping' }));
}

const FINISH_TO_STOP = {
  stop: 'end_turn',
  length: 'max_tokens',
  tool_calls: 'tool_use',
  function_call: 'tool_use',
  content_filter: 'end_turn'
};

/* ---------- commit-point detection ---------- */

// Reads from the upstream body until something meaningful has arrived, so the
// caller can decide whether falling back to another provider is still allowed
// (hard invariant 10). HTTP 200, headers, an empty frame or a heartbeat are all
// explicitly NOT meaningful -- committing on those would strand the request on
// a provider that never actually produced anything.
//
// Returns { meaningful, buffered, error }. `buffered` must be replayed ahead of
// the remaining stream, which replayable() does.
//
// `opts.test` replaces the meaningfulness predicate, for an upstream whose SSE
// frames carry a different shape (the Anthropic adapter). The test runs on a
// rolling window of the decoded text rather than one chunk: an upstream is free
// to split a frame across TCP chunks, and a predicate that saw only the second
// half of a frame would read a live stream as an empty one and fail over a
// provider that had already started answering.
export async function peekMeaningful(body, budgetMs = 30000, opts = {}) {
  const test = opts.test || hasMeaningfulPayload;
  const reader = body.getReader();
  const buffered = [];
  const deadline = clockNow() + budgetMs;
  let tail = '';
  try {
    for (;;) {
      if (clockNow() > deadline) return { meaningful: false, buffered, reader, error: new Error('no meaningful stream event within budget') };
      const { done, value } = await reader.read();
      if (done) return { meaningful: false, buffered, reader, error: null };
      buffered.push(value);
      tail = (tail + decoder.decode(value, { stream: true })).slice(-8192);
      const errReason = detectStreamFailure(tail);
      if (errReason) return { meaningful: false, buffered, reader, error: new Error(errReason) };
      if (test(tail)) return { meaningful: true, buffered, reader, error: null };
    }
  } catch (err) {
    return { meaningful: false, buffered, reader, error: err };
  }
}

export function hasMeaningfulPayload(text) {
  for (const line of text.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    let chunk;
    try { chunk = JSON.parse(payload); } catch (_) { continue; }
    const choice = (chunk.choices && chunk.choices[0]) || {};
    const delta = choice.delta || {};
    if (delta.content) return true;
    if (Array.isArray(delta.tool_calls) && delta.tool_calls.length) return true;
    // A reasoning delta counts. Reasoning models emit minutes of `reasoning`
    // with `content: ""` before their first visible token -- seen live from
    // Cohere via Kilo -- and treating that as "nothing yet" would let the
    // commit-point budget expire on a provider that is demonstrably alive and
    // generating. Failing over then would abandon a good answer AND pay for a
    // second generation of the same prompt.
    if (delta.reasoning || delta.reasoning_content) return true;
    // A finish_reason with nothing before it is NOT meaningful: it is a model
    // that said nothing at all. Committing on it relays an empty answer, and an
    // agent reads an empty answer as "done" -- Codex and Claude Code end the
    // turn and the task stops mid-way. Left uncommitted, the stream runs out,
    // peekMeaningful reports no content and the chain fails over.
    // A fake-200 error frame is NOT a meaningful answer: leave it uncommitted
    // so detectStreamFailure() triggers silent failover to the next route.
    if (chunk.error) return false;
  }
  return false;
}

// Detects fake-200 failure bodies on a stream before commit: HTML challenge
// pages (e.g. Cloudflare), SSE `event: error`, or `data: {"error": ...}`.
export function detectStreamFailure(text) {
  const trimmed = String(text || '').trimStart();
  if (!trimmed) return null;
  if (/^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return 'upstream returned HTML page instead of event stream';
  }
  for (const line of text.split(/\r?\n/)) {
    if (/^event:\s*error\s*$/i.test(line.trim())) return 'upstream sent SSE error event';
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    let chunk;
    try { chunk = JSON.parse(payload); } catch (_) { continue; }
    if (chunk && chunk.error) {
      const msg = typeof chunk.error === 'string' ? chunk.error : (chunk.error.message || JSON.stringify(chunk.error));
      return 'upstream stream error: ' + String(msg).slice(0, 160);
    }
  }
  return null;
}

// Rebuilds a full stream from the chunks peekMeaningful() already consumed plus
// whatever is left on the reader.
export function replayable(buffered, reader) {
  return new ReadableStream({
    async start(controller) {
      for (const chunk of buffered) controller.enqueue(chunk);
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          controller.enqueue(value);
        }
        controller.close();
      } catch (err) {
        controller.error(err);
      } finally {
        try { reader.releaseLock(); } catch (_) {}
      }
    }
  });
}

/* ---------- OpenAI SSE -> Responses SSE ---------- */

// The Codex surface. Its contract is stricter than the Anthropic one in a way
// that is easy to miss: Codex ends a turn on `response.completed` and on
// nothing else, so a stream that simply stops after its last token -- which is
// what a chat-completions passthrough looks like -- fails with "stream closed
// before response.completed" AFTER the whole answer already arrived. Every exit
// path from this function therefore ends in `response.completed` or
// `response.failed`.
//
// The event set is the canonical one rather than the minimum Codex reads.
// Codex ignores `.added` / `.done` / `content_part.*` and reads only the item
// and the completion, but the OpenAI SDK's stream helper builds its state from
// the full sequence, and clients that reject deltas arriving without their
// setup events are a documented class of proxy bug.
export function translateToResponsesStream(upstreamBody, { req, model, freeform, onUsage, onEnd }) {
  const source = new ReadableStream({
    async start(controller) {
      let seq = 0;
      const send = (type, payload) => {
        const data = Object.assign({ type, sequence_number: seq++ }, payload);
        controller.enqueue(sseFrame(type, data));
      };

      const base = responses.envelope(req, model, 'resp_' + responses.randomId());
      const done = [];              // items in the order the client must see them
      const tools = new Map();      // upstream tool_call index -> open item state
      let open = null;              // the open text / reasoning item, if any
      let outputIndex = 0;
      let usage = { prompt_tokens: 0, completion_tokens: 0 };
      let raw = null;               // the upstream's own usage object, for token details
      let finish = null;
      let started = false;
      let ended = false;
      const endOnce = () => {
        if (ended) return;
        ended = true;
        if (onEnd) { try { onEnd(usage); } catch (_) {} }
      };

      const openTextual = (kind) => {
        if (open && open.kind === kind) return open;
        closeTextual();
        const item = kind === 'text'
          ? { type: 'message', id: 'msg_' + responses.randomId(), status: 'in_progress', role: 'assistant', content: [] }
          : { type: 'reasoning', id: 'rs_' + responses.randomId(), summary: [], content: [] };
        open = { kind, item, index: outputIndex++, text: '' };
        send('response.output_item.added', { output_index: open.index, item });
        if (kind === 'text') {
          send('response.content_part.added', {
            item_id: item.id, output_index: open.index, content_index: 0,
            part: { type: 'output_text', text: '', annotations: [] }
          });
        } else {
          send('response.reasoning_summary_part.added', {
            item_id: item.id, output_index: open.index, summary_index: 0,
            part: { type: 'summary_text', text: '' }
          });
        }
        return open;
      };

      const closeTextual = () => {
        if (!open) return;
        const { kind, item, index, text } = open;
        if (kind === 'text') {
          send('response.output_text.done', { item_id: item.id, output_index: index, content_index: 0, text });
          send('response.content_part.done', {
            item_id: item.id, output_index: index, content_index: 0,
            part: { type: 'output_text', text, annotations: [] }
          });
          item.content = [{ type: 'output_text', text, annotations: [] }];
        } else {
          send('response.reasoning_summary_text.done', { item_id: item.id, output_index: index, summary_index: 0, text });
          send('response.reasoning_summary_part.done', {
            item_id: item.id, output_index: index, summary_index: 0,
            part: { type: 'summary_text', text }
          });
          item.summary = text ? [{ type: 'summary_text', text }] : [];
        }
        item.status = 'completed';
        send('response.output_item.done', { output_index: index, item });
        done.push(item);
        open = null;
      };

      const closeTools = () => {
        // Slot order, not arrival order: a provider that interleaves two tool
        // calls must still hand the client the calls in the order the model
        // made them.
        for (const slot of [...tools.keys()].sort((a, b) => a - b)) {
          const t = tools.get(slot);
          send('response.function_call_arguments.done', { item_id: t.item.id, output_index: t.index, arguments: t.args });
          const item = responses.toolCallItem(
            { id: t.callId, function: { name: t.name, arguments: t.args } }, freeform
          );
          item.id = t.item.id;
          send('response.output_item.done', { output_index: t.index, item });
          done.push(item);
        }
        tools.clear();
      };

      try {
        // `response.created` must carry a `response` object: Codex drops the
        // event entirely when it is absent.
        send('response.created', { response: base });
        send('response.in_progress', { response: base });
        started = true;

        for await (const data of sseEvents(upstreamBody)) {
          if (data === '[DONE]') break;
          let chunk;
          try { chunk = JSON.parse(data); } catch (_) { continue; }

          if (chunk.usage) {
            raw = chunk.usage;
            usage = {
              prompt_tokens: chunk.usage.prompt_tokens || usage.prompt_tokens,
              completion_tokens: chunk.usage.completion_tokens || usage.completion_tokens
            };
          }
          const choice = (chunk.choices && chunk.choices[0]) || {};
          const delta = choice.delta || {};

          const thought = delta.reasoning_content || delta.reasoning;
          if (typeof thought === 'string' && thought) {
            const cur = openTextual('reasoning');
            cur.text += thought;
            send('response.reasoning_summary_text.delta', {
              item_id: cur.item.id, output_index: cur.index, summary_index: 0, delta: thought
            });
          }

          if (delta.content) {
            const cur = openTextual('text');
            const text = String(delta.content);
            cur.text += text;
            send('response.output_text.delta', {
              item_id: cur.item.id, output_index: cur.index, content_index: 0, delta: text, logprobs: []
            });
          }

          for (const tc of delta.tool_calls || []) {
            const slot = tc.index == null ? 0 : tc.index;
            let t = tools.get(slot);
            if (!t) {
              // A tool call ends the visible message: the client must see the
              // text item completed before the call it precedes.
              closeTextual();
              const name = (tc.function && tc.function.name) || '';
              const callId = tc.id || 'call_' + responses.randomId();
              const isFreeform = freeform && freeform.has(name);
              const item = isFreeform
                ? { type: 'custom_tool_call', id: 'ctc_' + responses.randomId(), status: 'in_progress', call_id: callId, name, input: '' }
                : { type: 'function_call', id: 'fc_' + responses.randomId(), status: 'in_progress', call_id: callId, name, arguments: '' };
              t = { item, index: outputIndex++, callId, name, args: '' };
              tools.set(slot, t);
              send('response.output_item.added', { output_index: t.index, item });
            }
            // Providers send the name on the first delta only; some send it
            // again, some never repeat it. Keep the first non-empty one.
            if (tc.function && tc.function.name && !t.name) {
              t.name = tc.function.name;
              t.item.name = t.name;
            }
            if (tc.id && !t.callId) { t.callId = tc.id; t.item.call_id = tc.id; }
            const partial = tc.function && tc.function.arguments;
            if (partial) {
              t.args += String(partial);
              send('response.function_call_arguments.delta', {
                item_id: t.item.id, output_index: t.index, delta: String(partial)
              });
            }
          }

          if (choice.finish_reason) finish = choice.finish_reason;
        }

        closeTextual();
        closeTools();

        const final = Object.assign({}, base, responses.statusFor(finish), {
          output: done,
          usage: responses.usageFrom(raw || { prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens }),
          output_text: done
            .filter((i) => i.type === 'message')
            .flatMap((i) => (i.content || []).filter((p) => p.type === 'output_text').map((p) => p.text))
            .join('')
        });
        send('response.completed', { response: final });
        if (onUsage) onUsage(usage);
        controller.close();
      } catch (err) {
        // Past the commit point there is no falling back (hard invariant 10),
        // so the failure is reported inside the stream. `response.failed` is
        // the only in-band failure the Responses protocol has, and it is what
        // stops Codex waiting out its idle timeout on a dead connection.
        if (started) {
          try {
            send('response.failed', {
              response: Object.assign({}, base, {
                status: 'failed',
                error: { code: 'upstream_error', message: 'upstream stream failed: ' + ((err && err.message) || 'connection closed') }
              })
            });
          } catch (_) { /* client already went away */ }
        }
        controller.close();
      } finally {
        endOnce();
      }
    }
  });

  // An SSE comment, not an event: Codex's parser discards comments but its idle
  // watchdog still sees the bytes, which is exactly what a keep-alive is for.
  return withKeepAlive(source, () => sseRaw(': keep-alive\n\n'));
}

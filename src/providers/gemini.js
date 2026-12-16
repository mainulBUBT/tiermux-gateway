// Gemini `generateContent` <-> OpenAI chat-completions translation.
//
// The third client surface, next to OpenAI chat and Anthropic messages. A
// Gemini SDK (or anything pointing at `/v1beta`) gets this shape; everything
// below the translation is the same router, the same failover and the same
// per-account accounting as the other two.
//
// What is translated, and what is knowingly dropped:
//
//   * `systemInstruction` becomes a system message. A gateway cannot keep it
//     separate downstream, and merging it into the first turn changes how some
//     providers charge for it -- so it travels as a real system message.
//   * `inlineData` / `fileData` become OpenAI `image_url` parts (a data: URI or
//     the file URI). Audio and video parts have no portable equivalent and are
//     dropped rather than forwarded as text.
//   * `functionCall` / `functionResponse` map onto `tool_calls` and `tool`
//     messages. The call id is derived from the function NAME on both sides, so
//     a stateless conversation round-trips: Gemini sends the response with a
//     name and no id, and the OpenAI shape needs an id that matches the call it
//     answers.
//   * `safetySettings`, `cachedContent`, `responseSchema`/`responseMimeType`
//     and `thinkingConfig` are dropped: no OpenAI-shaped upstream accepts them,
//     and half-forwarding a pair is a hard 400 from most of them.
import { sseEvents } from './stream.js';

/* ---------- request: Gemini -> OpenAI ---------- */

export function toOpenAIRequest(req, modelId) {
  const out = { model: modelId, messages: [] };

  const system = systemText(req.systemInstruction);
  if (system) out.messages.push({ role: 'system', content: system });

  for (const c of req.contents || []) {
    const role = c && c.role === 'model' ? 'assistant' : 'user';
    const parts = [];
    const toolCalls = [];
    const toolResults = [];
    let sawText = false;

    for (const p of (c && c.parts) || []) {
      if (!p) continue;
      if (typeof p.text === 'string') {
        parts.push({ type: 'text', text: p.text });
        sawText = true;
      } else if (p.inlineData && p.inlineData.data) {
        parts.push({
          type: 'image_url',
          image_url: { url: 'data:' + (p.inlineData.mimeType || 'image/png') + ';base64,' + p.inlineData.data }
        });
      } else if (p.fileData && p.fileData.fileUri) {
        parts.push({ type: 'image_url', image_url: { url: p.fileData.fileUri } });
      } else if (p.functionCall && p.functionCall.name) {
        toolCalls.push({
          id: callId(p.functionCall.name),
          type: 'function',
          function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args || {}) }
        });
      } else if (p.functionResponse) {
        toolResults.push({
          role: 'tool',
          tool_call_id: callId(p.functionResponse.name || 'tool'),
          content: JSON.stringify(p.functionResponse.response == null ? {} : p.functionResponse.response)
        });
        sawText = true;
      }
      // `thought` parts are the model's own reasoning echo; there is nowhere to
      // put them in an OpenAI request.
    }

    // Tool results are their own messages and must precede the turn they answer.
    out.messages.push(...toolResults);

    if (parts.length || toolCalls.length) {
      const msg = { role };
      if (!parts.length) msg.content = null;
      else if (parts.length === 1 && parts[0].type === 'text') msg.content = parts[0].text;
      else msg.content = parts;
      if (toolCalls.length) msg.tool_calls = toolCalls;
      out.messages.push(msg);
    } else if (sawText) {
      out.messages.push({ role, content: '' });
    }
  }

  // Gemini allows a conversation with no turns at all in some client flows; an
  // OpenAI-shaped upstream rejects `messages: []` with a 400 that the caller
  // cannot act on, so the empty turn is made explicit.
  if (!out.messages.length) out.messages.push({ role: 'user', content: '' });

  const gen = req.generationConfig || {};
  if (gen.maxOutputTokens != null) out.max_tokens = gen.maxOutputTokens;
  if (gen.temperature != null) out.temperature = gen.temperature;
  if (gen.topP != null) out.top_p = gen.topP;
  if (Array.isArray(gen.stopSequences) && gen.stopSequences.length) out.stop = gen.stopSequences;
  if (req.stream) out.stream = true;

  const tools = toolDeclarations(req.tools);
  if (tools.length) out.tools = tools;

  const mode = req.toolConfig && req.toolConfig.functionCallingConfig && req.toolConfig.functionCallingConfig.mode;
  if (mode === 'AUTO') out.tool_choice = 'auto';
  else if (mode === 'ANY') out.tool_choice = 'required';
  else if (mode === 'NONE') out.tool_choice = 'none';

  return out;
}

function toolDeclarations(tools) {
  const out = [];
  for (const group of tools || []) {
    for (const fd of (group && group.functionDeclarations) || []) {
      if (!fd || !fd.name) continue;
      out.push({
        type: 'function',
        function: {
          name: fd.name,
          description: fd.description || '',
          // Gemini's schema dialect is close enough to JSON Schema that most
          // declarations pass through untouched; the fallback keeps a malformed
          // one from 400-ing the whole request.
          parameters: fd.parameters && typeof fd.parameters === 'object'
            ? fd.parameters
            : { type: 'object', properties: {} }
        }
      });
    }
  }
  return out;
}

function systemText(instruction) {
  if (!instruction) return '';
  const parts = instruction.parts || (Array.isArray(instruction) ? instruction : []);
  if (!Array.isArray(parts)) return typeof instruction.text === 'string' ? instruction.text : '';
  return parts.filter((p) => p && typeof p.text === 'string').map((p) => p.text).join('\n\n');
}

// The id both sides derive for a function call. Gemini's protocol carries the
// name but no id on a response, so the name IS the correlation key.
function callId(name) {
  return 'call_' + String(name || 'tool').replace(/[^a-zA-Z0-9_]/g, '_');
}

// Capability probes for routing: a request with an image must not land on a
// text-only model, and one carrying a tool round-trip is the case that trips
// providers which cannot sustain an agent loop.
export function hasImage(contents) {
  for (const c of contents || []) {
    for (const p of (c && c.parts) || []) {
      if (p && (p.inlineData || p.fileData)) return true;
    }
  }
  return false;
}

export function hasToolHistory(contents) {
  for (const c of contents || []) {
    for (const p of (c && c.parts) || []) {
      if (p && (p.functionCall || p.functionResponse)) return true;
    }
  }
  return false;
}

/* ---------- response: OpenAI -> Gemini ---------- */

export const FINISH_REASON = {
  stop: 'STOP',
  length: 'MAX_TOKENS',
  tool_calls: 'STOP',
  function_call: 'STOP',
  content_filter: 'SAFETY'
};

export function toGeminiResponse(oai, model) {
  const choice = (oai.choices && oai.choices[0]) || {};
  const msg = choice.message || {};
  const parts = [];
  if (msg.content) parts.push({ text: String(msg.content) });
  for (const tc of msg.tool_calls || []) {
    parts.push({
      functionCall: {
        name: tc.function && tc.function.name,
        args: parseArgs(tc.function && tc.function.arguments)
      }
    });
  }
  // A candidate with no parts reads as a malformed response to the SDKs, which
  // then report a parse error instead of an empty answer.
  if (!parts.length) parts.push({ text: '' });

  const usage = oai.usage || {};
  return {
    candidates: [{
      content: { role: 'model', parts },
      finishReason: FINISH_REASON[choice.finish_reason] || 'STOP',
      index: 0
    }],
    usageMetadata: {
      promptTokenCount: usage.prompt_tokens || 0,
      candidatesTokenCount: usage.completion_tokens || 0,
      totalTokenCount: (usage.prompt_tokens || 0) + (usage.completion_tokens || 0)
    },
    modelVersion: model
  };
}

export function parseArgs(json) {
  if (!json) return {};
  try {
    const v = JSON.parse(json);
    return v && typeof v === 'object' ? v : {};
  } catch (_) {
    return {};
  }
}

export function toGeminiModel(m, displayName) {
  return {
    name: 'models/' + m.model_id,
    baseModelId: m.model_id,
    displayName: displayName || m.display_name || m.model_id,
    inputTokenLimit: m.context_window || 0,
    outputTokenLimit: 8192,
    supportedGenerationMethods: ['generateContent', 'streamGenerateContent', 'countTokens']
  };
}

export const STATUS = {
  400: 'INVALID_ARGUMENT',
  401: 'UNAUTHENTICATED',
  403: 'PERMISSION_DENIED',
  404: 'NOT_FOUND',
  413: 'INVALID_ARGUMENT',
  429: 'RESOURCE_EXHAUSTED',
  500: 'INTERNAL',
  503: 'UNAVAILABLE'
};

export function geminiError(status, message) {
  return {
    error: {
      code: status,
      message: String(message || ''),
      status: STATUS[status] || 'UNKNOWN'
    }
  };
}

/* ---------- streaming: OpenAI SSE -> Gemini SSE ---------- */

// Gemini's streaming shape is one `data:` frame per event, with the candidate
// carrying the delta text. Text arrives as it is produced; function calls are
// assembled across chunks and emitted complete, because a half-parsed
// `functionCall.args` is not something a client can act on.
export function translateToGeminiStream(upstreamBody, { model, onUsage, onEnd }) {
  return new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (obj) => {
        try { controller.enqueue(enc.encode('data: ' + JSON.stringify(obj) + '\n\n')); } catch (_) {}
      };
      let usage = { prompt_tokens: 0, completion_tokens: 0 };
      let finish = 'STOP';
      let ended = false;
      const calls = new Map();
      const finishOnce = () => {
        if (ended) return;
        ended = true;
        if (onEnd) { try { onEnd({ prompt_tokens: usage.prompt_tokens, completion_tokens: usage.completion_tokens }); } catch (_) {} }
      };

      try {
        for await (const data of sseEvents(upstreamBody)) {
          if (data === '[DONE]') break;
          let chunk;
          try { chunk = JSON.parse(data); } catch (_) { continue; }

          if (chunk.usage) {
            usage = {
              prompt_tokens: chunk.usage.prompt_tokens || usage.prompt_tokens,
              completion_tokens: chunk.usage.completion_tokens || usage.completion_tokens
            };
          }

          const choice = (chunk.choices && chunk.choices[0]) || {};
          const delta = choice.delta || {};

          if (delta.content) {
            send({
              candidates: [{
                content: { role: 'model', parts: [{ text: String(delta.content) }] },
                index: 0
              }],
              modelVersion: model
            });
          }

          for (const tc of delta.tool_calls || []) {
            const slot = tc.index == null ? 0 : tc.index;
            const cur = calls.get(slot) || { name: '', args: '' };
            if (tc.function && tc.function.name) cur.name = tc.function.name;
            if (tc.function && tc.function.arguments) cur.args += tc.function.arguments;
            calls.set(slot, cur);
          }

          if (choice.finish_reason) finish = FINISH_REASON[choice.finish_reason] || 'STOP';
        }

        // The closing frame carries the function calls, the finish reason and
        // the usage together: a client that reads only the last frame still
        // gets a complete answer.
        const parts = [];
        for (const cur of calls.values()) {
          if (!cur.name) continue;
          parts.push({ functionCall: { name: cur.name, args: parseArgs(cur.args) } });
        }
        if (finish === 'STOP' && parts.length) finish = 'STOP';
        send({
          candidates: [{
            content: { role: 'model', parts },
            finishReason: finish,
            index: 0
          }],
          usageMetadata: {
            promptTokenCount: usage.prompt_tokens,
            candidatesTokenCount: usage.completion_tokens,
            totalTokenCount: usage.prompt_tokens + usage.completion_tokens
          },
          modelVersion: model
        });
        if (onUsage) onUsage(usage);
        controller.close();
      } catch (err) {
        // Past the first token there is no failing over; the failure is
        // reported inside the stream, which is what a Gemini client parses.
        send(geminiError(500, 'upstream stream failed: ' + (err && err.message)));
        controller.close();
      } finally {
        finishOnce();
      }
    }
  });
}

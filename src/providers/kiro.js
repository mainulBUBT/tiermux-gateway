// The Kiro account upstream (kiro.dev / Amazon Q Developer / CodeWhisperer).
//
// A pool key of a Kiro service is an auth token set -- the JSON the Kiro IDE
// keeps at ~/.aws/sso/cache/kiro-auth-token.json (accessToken, refreshToken,
// expiresAt, profileArn, region, optionally clientId/clientSecret for the
// AWS SSO OIDC flavour). The refresh token mints short-lived access tokens;
// the access token authorizes a GenerateAssistantResponse call whose reply is
// an event stream carrying JSON objects inline ({"content": ...}, tool
// events, {"usage": ...}).
//
// Unofficial API. The protocol facts (endpoints, headers, payload shape,
// inline-JSON events) follow the wire as documented by the kiro2api family of
// gateways; a Kiro-side change breaks this adapter, not the caller.
import { clockNow } from "../lib/clock.js";
import { classify, VERDICT } from './openai.js';

function env(name) {
  try { return process.env[name] || ''; } catch (_) { return ''; }
}

function regionOf(token) {
  const r = String(token.region || '').trim();
  return REGION_RE.test(r) ? r : 'us-east-1';
}

// The auth hosts are read per call, not at import: the deployment variable
// (and the tests' override) must win no matter when it was set.
function authRefreshUrl(token) {
  const over = env('KIRO_AUTH_BASE');
  if (over) return over.replace(/\/+$/, '') + '/refreshToken';
  return 'https://prod.' + regionOf(token) + '.auth.desktop.kiro.dev/refreshToken';
}

function oidcRefreshUrl(token) {
  const over = env('KIRO_OIDC_BASE');
  if (over) return over.replace(/\/+$/, '') + '/token';
  return 'https://oidc.' + regionOf(token) + '.amazonaws.com/token';
}

export function chatUrl(baseUrl) {
  return String(baseUrl).replace(/\/+$/, '') + '/generateAssistantResponse';
}

// Accepts the whole token-file JSON or a bare refresh token string. Anything
// else is a paste mistake the panel should surface.
export function parseToken(raw) {
  const text = String(raw || '').trim();
  if (!text) throw new Error('no account token pasted');
  if (text[0] === '{') {
    let t;
    try { t = JSON.parse(text); } catch (_) { throw new Error('the token looks like JSON but does not parse'); }
    if (!t.refreshToken) throw new Error('the token JSON has no refreshToken field');
    return t;
  }
  if (/^[A-Za-z0-9_\-.]{20,}$/.test(text)) return { refreshToken: text };
  throw new Error('paste the whole kiro-auth-token.json, or the refreshToken from it');
}

// Mints the next access token. The refresh token ROTATES on every mint: the
// returned token set must replace the stored one (tokens.js hands it to the
// persister), or the account locks out after the first hour.
export async function refreshAccount(token) {
  const t = token && typeof token === 'object' ? token : parseToken(token);
  const useOidc = !!(t.clientId && t.clientSecret);
  const url = useOidc ? oidcRefreshUrl(t) : authRefreshUrl(t);
  const body = useOidc
    ? { grantType: 'refresh_token', clientId: t.clientId, clientSecret: t.clientSecret, refreshToken: t.refreshToken }
    : { refreshToken: t.refreshToken };
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'KiroIDE-0.7.45-tiermux'
    },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  if (!res.ok) throw new Error('token refresh answered HTTP ' + res.status + ' ' + text.slice(0, 160));
  let out;
  try { out = JSON.parse(text); } catch (_) { throw new Error('token refresh did not return JSON'); }
  if (!out.accessToken) throw new Error('token refresh returned no accessToken');
  const expiresIn = Number(out.expiresIn) > 0 ? Number(out.expiresIn) : 3600;
  const merged = {
    ...t,
    accessToken: out.accessToken,
    refreshToken: out.refreshToken || t.refreshToken,
    ...(out.profileArn ? { profileArn: out.profileArn } : {})
  };
  const arn = String(merged.profileArn || '');
  const account = arn ? (arn.includes('/') ? arn.split('/').pop() : arn.split(':').pop()) : 'kiro';
  return { access: out.accessToken, token: merged, expiresMs: clockNow() + (expiresIn - 60) * 1000, account };
}

function uuid() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
}

const TEXT = (m) => {
  if (typeof m.content === 'string') return m.content;
  if (Array.isArray(m.content)) return m.content.map((p) => (p && p.text) || '').join('');
  return '';
};

function flatten(messages) {
  // No tool definitions in play: every tool call and result becomes plain
  // text, the shape the upstream accepts from a tool-less conversation.
  const lines = [];
  for (const m of messages || []) {
    const text = TEXT(m).trim();
    if (!text) continue;
    if (m.role === 'tool') lines.push('[Tool result' + (m.tool_call_id ? ' (' + m.tool_call_id + ')' : '') + ']\n' + text);
    else lines.push((m.role === 'assistant' ? '[Assistant]\n' : '') + text);
  }
  return lines.join('\n\n');
}

// The upstream payload: one "current message" the model answers, plus the
// prior turns as history. Tool calls ride structured fields only when the
// request defines tools; otherwise everything flattens to text.
export function toRequest(oai, modelId, token) {
  const messages = Array.isArray(oai.messages) ? oai.messages : [];
  const tools = Array.isArray(oai.tools) && oai.tools.length ? oai.tools : null;
  const last = messages.length ? messages[messages.length - 1] : null;
  const history = [];
  for (let i = 0; i < messages.length - 1; i++) {
    const m = messages[i];
    const text = TEXT(m).trim();
    if (m.role === 'assistant') {
      const entry = { assistantResponseMessage: { content: text } };
      if (tools && Array.isArray(m.tool_calls) && m.tool_calls.length) {
        entry.assistantResponseMessage.toolUses = m.tool_calls.map((tc) => ({
          toolUseId: tc.id || uuid(),
          name: (tc.function && tc.function.name) || '',
          input: safeParseObject(tc.function && tc.function.arguments)
        }));
      }
      history.push(entry);
    } else if (m.role === 'tool') {
      const result = {
        toolResult: {
          content: [{ text: text || '(empty result)' }],
          status: 'success',
          toolUseId: m.tool_call_id || ''
        }
      };
      const prev = history[history.length - 1];
      if (prev && prev.assistantResponseMessage) history.push({ userInputMessage: { content: '', userInputMessageContext: { toolResults: [result] }, origin: 'AI_EDITOR' } });
      else history.push({ userInputMessage: { content: '[Tool result]\n' + (text || ''), origin: 'AI_EDITOR' } });
    } else if (text) {
      history.push({ userInputMessage: { content: text, origin: 'AI_EDITOR' } });
    }
  }

  const userMessage = { content: '', modelId, origin: 'AI_EDITOR' };
  if (tools) {
    userMessage.userInputMessageContext = {
      tools: tools.map((t) => ({
        toolSpecification: {
          name: (t.function && t.function.name) || t.name || '',
          description: (t.function && t.function.description) || t.description || '',
          inputSchema: { json: (t.function && t.function.parameters) || t.parameters || { type: 'object' } }
        }
      })),
      toolResults: []
    };
    // The current message may itself be a tool result feeding the next turn.
    if (last && last.role === 'tool') {
      userMessage.userInputMessageContext.toolResults = [{
        toolResult: { content: [{ text: TEXT(last) || '(empty result)' }], status: 'success', toolUseId: last.tool_call_id || '' }
      }];
      userMessage.content = '';
    } else {
      userMessage.content = TEXT(last) || '';
    }
    // An assistant turn with planned-but-unanswered calls would strand the
    // loop; it already flattened into history above.
  } else {
    userMessage.content = flatten(messages) || '';
  }

  const payload = {
    conversationState: {
      chatTriggerType: 'MANUAL',
      conversationId: uuid(),
      currentMessage: { userInputMessage: userMessage }
    }
  };
  if (history.length) payload.conversationState.history = history;
  if (token && token.profileArn) payload.profileArn = token.profileArn;
  return payload;
}

function safeParseObject(s) {
  if (!s) return {};
  if (typeof s === 'object') return s;
  try { return JSON.parse(String(s)); } catch (_) { return {}; }
}

export async function callUpstream({ baseUrl, access, body, signal, token }) {
  const headers = {
    'authorization': 'Bearer ' + access,
    'content-type': 'application/x-amz-json-1.0',
    'x-amz-target': 'AmazonCodeWhispererStreamingService.GenerateAssistantResponse',
    'user-agent': 'aws-sdk-js/1.0.27 ua/2.1 os/win32#10.0.19044 lang/js md/nodejs#22.21.1 api/codewhispererstreaming#1.0.27 m/E KiroIDE-0.7.45-tiermux',
    'x-amz-user-agent': 'aws-sdk-js/1.0.27 KiroIDE-0.7.45-tiermux',
    'x-amzn-codewhisperer-optout': 'true',
    'x-amzn-kiro-agent-mode': 'vibe',
    'amz-sdk-invocation-id': uuid(),
    'amz-sdk-request': 'attempt=1; max=3'
  };
  return fetch(chatUrl(baseUrl), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
    redirect: 'manual',
    ...(token && token.profileArn ? {} : {})
  });
}

/* ---------- reply decoding ---------- */

// The reply is an event stream whose JSON objects sit inline in the bytes.
// The objects this gateway cares about, scanned the way the wire presents
// them: {"content": "..."} text deltas, {"name"/"input"/"stop"} tool-call
// events, {"usage": ...} credit notes. Everything else (framing, CRC,
// heartbeat) is skipped by the same scan.
const EVENT_LEADS = ['{"content":', '{"name":', '{"input":', '{"stop":', '{"usage":', '{"contextUsagePercentage":'];

// Pulls balanced JSON objects that begin with one of the interesting leads,
// earliest-first so a nested scan cannot re-match inside a consumed object.
export function scanEvents(text) {
  const found = [];
  let i = 0;
  while (i < text.length) {
    let hit = null;
    for (const lead of EVENT_LEADS) {
      const at = text.indexOf(lead, i);
      if (at !== -1 && (hit === null || at < hit.at)) hit = { at, lead };
    }
    if (!hit) break;
    const end = balancedEnd(text, hit.at);
    if (end === -1) break; // truncated tail: the next chunk completes it
    let obj = null;
    try { obj = JSON.parse(text.slice(hit.at, end)); } catch (_) { obj = null; }
    if (obj) found.push(obj);
    i = end;
  }
  return found;
}

function balancedEnd(text, start) {
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

// Aggregates one whole event-stream body into the pieces an answer needs.
export function readReply(text) {
  const content = [];
  const toolCalls = [];
  let open = null;
  let usage = null;
  for (const ev of scanEvents(text)) {
    if (typeof ev.content === 'string') { content.push(ev.content); continue; }
    if (ev.usage !== undefined) { usage = ev.usage; continue; }
    if (typeof ev.name === 'string' && !ev.stop) {
      open = { id: uuid(), name: ev.name, input: typeof ev.input === 'string' ? ev.input : JSON.stringify(ev.input || {}) };
      continue;
    }
    if (open && ev.input !== undefined && ev.stop === undefined) {
      open.input += typeof ev.input === 'string' ? ev.input : JSON.stringify(ev.input);
      continue;
    }
    if (open && ev.stop !== undefined) {
      toolCalls.push({ id: open.id, name: open.name, args: open.input });
      open = null;
    }
  }
  if (open) toolCalls.push({ id: open.id, name: open.name, args: open.input });
  return { text: content.join(''), toolCalls, usage };
}

export function toOpenAIJson(text, modelId) {
  const reply = readReply(String(text || ''));
  const message = { role: 'assistant', content: reply.text || '' };
  if (reply.toolCalls.length) {
    message.tool_calls = reply.toolCalls.map((tc) => ({
      id: tc.id, type: 'function',
      function: { name: tc.name, arguments: tc.args || '{}' }
    }));
    if (!message.content) message.content = null;
  }
  return {
    id: 'chatcmpl-kiro-' + uuid().slice(0, 8),
    object: 'chat.completion',
    created: Math.floor(clockNow() / 1000),
    model: modelId,
    choices: [{ index: 0, message, finish_reason: reply.toolCalls.length ? 'tool_calls' : 'stop' }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  };
}

// The commit-point test: did the stream actually say anything? Text or a
// tool event counts; framing bytes and usage notes do not.
export function hasMeaningful(text) {
  const reply = readReply(String(text || ''));
  return !!(reply.text.trim() || reply.toolCalls.length);
}

// Re-frames the upstream event stream as OpenAI chat.completion chunks, so
// every translated surface (anthropic/responses/gemini) consumes the answer
// exactly like any other provider's. Streaming tool calls arrive as one
// complete delta at the end: Kiro's tool events arrive as whole objects
// anyway, so there is nothing to tokenise mid-flight.
export function toOpenAIChunkStream(raw, modelId) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let done = false;
  return new ReadableStream({
    async start(controller) {
      const reader = raw.getReader();
      const id = 'chatcmpl-kiro-' + uuid().slice(0, 8);
      const created = Math.floor(clockNow() / 1000);
      const frame = (delta, finish) => {
        const chunk = { id, object: 'chat.completion.chunk', created, model: modelId, choices: [{ index: 0, delta, finish_reason: finish || null }] };
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(chunk) + '\n\n'));
      };
      try {
        frame({ role: 'assistant' }, null);
        // `buffer` carries only the unconsumed tail; `full` keeps every byte
        // so the final tool-call and usage read sees the whole stream.
        let full = '';
        for (;;) {
          const { value, done: ended } = await reader.read();
          if (ended) break;
          const decoded = decoder.decode(value, { stream: true });
          buffer += decoded;
          full += decoded;
          // Only complete objects are emitted; the balanced scan refuses a
          // truncated tail, and `remaining` keeps it buffered for the next
          // chunk that completes it.
          for (const ev of scanEvents(buffer)) {
            if (typeof ev.content === 'string' && ev.content) frame({ content: ev.content }, null);
          }
          buffer = remaining(buffer);
        }
        buffer += decoder.decode();
        full += buffer;
        const reply = readReply(full);
        if (reply.toolCalls.length) {
          frame({
            tool_calls: reply.toolCalls.map((tc, i) => ({
              index: i, id: tc.id, type: 'function',
              function: { name: tc.name, arguments: tc.args || '{}' }
            }))
          }, null);
        }
        frame({}, reply.toolCalls.length ? 'tool_calls' : 'stop');
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        done = true;
        controller.close();
      } catch (err) {
        // Mid-stream death after meaningful bytes is reported inside the
        // stream (hard invariant 10's other half).
        if (!done) {
          try {
            frame({}, 'stop');
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          } catch (_) {}
        }
        void err;
      }
    }
  });
}

// Leaves the trailing, possibly-incomplete tail in the buffer and returns
// everything before the last complete scanned object.
function remaining(buffer) {
  let last = -1;
  let i = 0;
  for (;;) {
    const at = buffer.indexOf('{"', i);
    if (at === -1) break;
    const end = balancedEnd(buffer, at);
    if (end === -1) break;
    last = end;
    i = end;
  }
  return last === -1 ? buffer : buffer.slice(last);
}

export { classify, VERDICT };

export const MODELS = [
  'claude-sonnet-4.5', 'claude-opus-4.5', 'auto', 'deepseek-3.2',
  'glm-5', 'minimax-m2.5', 'minimax-m2.1', 'qwen3-coder-next'
];

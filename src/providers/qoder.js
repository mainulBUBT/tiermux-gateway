// The Qoder account upstream (Alibaba's Qoder / QoderWork gateway).
//
// A pool key of a Qoder service is a PAT (personal access token from the
// Qoder CLI SDK) plus, once the gateway has issued them, a refreshToken and
// securityOauthToken that renew the ~24h session without touching the PAT.
// Chat goes over an SSE endpoint whose bodies ride a custom Base64 variant
// and whose authorization is a COSY bearer: an RSA-wrapped AES session
// envelope signed with MD5 over the request itself.
//
// Unofficial API, reverse-engineered from the CLI; every constant below
// (alphabet, server key, version strings) is protocol, not implementation,
// and a gateway-side change breaks this adapter, not the caller.
import { clockNow } from "../lib/clock.js";
import { createHash, randomBytes, publicEncrypt, createCipheriv, constants } from 'node:crypto';
import { classify, VERDICT } from './openai.js';

// Read per call, so a deployment variable (and the tests' override) wins
// whenever it was set.
function authBase() {
  try { return (process.env && process.env.QODER_AUTH_BASE) || 'https://gateway.qoder.com.cn'; } catch (_) { return 'https://gateway.qoder.com.cn'; }
}

function chatBase() {
  try { return (process.env && process.env.QODER_CHAT_BASE) || authBase(); } catch (_) { return 'https://gateway.qoder.com.cn'; }
}

// ── custom Base64: private alphabet + a one-third rotation ──
const CUSTOM_ALPHABET = '_doRTgHZBKcGVjlvpC,@aFSx#DPuNJme&i*MzLOEn)sUrthbf%Y^w.(kIQyXqWA!';
const STD_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const CUSTOM_PAD = '$';
const S2C = new Map(), C2S = new Map();
for (let i = 0; i < 64; i++) { S2C.set(STD_ALPHABET[i], CUSTOM_ALPHABET[i]); C2S.set(CUSTOM_ALPHABET[i], STD_ALPHABET[i]); }
S2C.set('=', CUSTOM_PAD); C2S.set(CUSTOM_PAD, '=');

function customEncode(bytes) {
  const std = Buffer.from(bytes).toString('base64');
  const n = std.length;
  const a = Math.floor(n / 3);
  const rearranged = std.slice(n - a) + std.slice(a, n - a) + std.slice(0, a);
  let out = '';
  for (const ch of rearranged) {
    const m = S2C.get(ch);
    if (m === undefined) throw new Error('char out of alphabet: ' + JSON.stringify(ch));
    out += m;
  }
  return out;
}

// ── the protocol's own constants ──
const APPCODE = 'cosy';
const SECRET = 'd2FyLCB3YXIgbmV2ZXIgY2hhbmdlcw=='; // base64 of "war, war never changes"
const SEP = '&';
const COSY_VERSION = '0.1.43';
const SERVER_PUBKEY_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDA8iMH5c02LilrsERw9t6Pv5Nc',
  '4k6Pz1EaDicBMpdpxKduSZu5OANqUq8er4GM95omAGIOPOh+Nx0spthYA2BqGz+l',
  '6HRkPJ7S236FZz73In/KVuLnwI8JJ2CbuJap8kvheCCZpmAWpb/cPx/3Vr/J6I17',
  'XcW+ML9FoCI6AOvOzwIDAQAB',
  '-----END PUBLIC KEY-----'
].join('\n');

const md5 = (s) => createHash('md5').update(String(s), 'utf8').digest('hex');
const uuid = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : randomBytes(16).toString('hex'));

function rfc1123() {
  return new Date().toUTCString().replace('GMT', 'GMT');
}

// The PAT + session tokens of one account, as stored in the pool key.
export function parseToken(raw) {
  const text = String(raw || '').trim();
  if (!text) throw new Error('no Qoder PAT pasted');
  if (text[0] === '{') {
    let t;
    try { t = JSON.parse(text); } catch (_) { throw new Error('the token looks like JSON but does not parse'); }
    if (!t.personalToken) throw new Error('the token JSON has no personalToken field');
    return t;
  }
  return { personalToken: text };
}

/* ---------- the signed (pre-session) API: jobToken / status ---------- */

function commonAuthHeaders(machine, date, sig) {
  return {
    'cosy-machinetoken': machine.token,
    'cosy-machinetype': machine.type,
    'login-version': 'v2',
    'appcode': APPCODE,
    'accept': 'application/json',
    'accept-encoding': 'identity',
    'cosy-version': COSY_VERSION,
    'cosy-clienttype': '5',
    'date': date,
    'signature': sig,
    'content-type': 'application/json',
    'cosy-machineid': machine.id,
    'user-agent': 'Go-http-client/2.0'
  };
}

async function postEncoded(path, obj, machine) {
  const date = rfc1123();
  const sig = md5(APPCODE + SEP + SECRET + SEP + date);
  const body = customEncode(Buffer.from(JSON.stringify(obj), 'utf8'));
  const res = await fetch(authBase() + path, {
    method: 'POST', headers: commonAuthHeaders(machine, date, sig),
    body, redirect: 'manual'
  });
  const text = await res.text();
  if (res.status === 401 || res.status === 403) throw new Error('auth rejected: HTTP ' + res.status + ' ' + text.slice(0, 140));
  if (!res.ok) throw new Error('HTTP ' + res.status + ' at ' + path);
  try { return JSON.parse(text); } catch (_) { throw new Error(path + ' did not return JSON'); }
}

async function requestJobToken(token, needRefresh, machine) {
  const inner = {
    personalToken: token.personalToken || '',
    securityOauthToken: token.securityOauthToken || '',
    refreshToken: token.refreshToken || '',
    needRefresh,
    authInfo: {}
  };
  const outer = { payload: JSON.stringify(inner), encodeVersion: '1' };
  const res = await postEncoded('/algo/api/v3/user/jobToken?Encode=1', outer, machine);
  const jt = (res && res.data) ? res.data : res;
  if (!jt || !(jt.refreshToken || jt.securityOauthToken)) {
    throw new Error('jobToken response carried no session tokens');
  }
  return jt;
}

// Mints the next session. Cold (PAT only) exchanges once; from then on the
// refreshToken rotates the ~24h session without re-reading the PAT.
export async function refreshAccount(token) {
  const t = token && typeof token === 'object' ? token : parseToken(token);
  const machine = machineFor(t);
  const jt = await requestJobToken(t, !!(t.refreshToken && t.securityOauthToken), machine);
  const expireRaw = Number(jt.expireTime);
  const expiresMs = expireRaw > 1e12 ? expireRaw : (expireRaw > 0 ? expireRaw * 1000 : clockNow() + 20 * 3600 * 1000);
  const merged = {
    personalToken: t.personalToken,
    refreshToken: jt.refreshToken || t.refreshToken || '',
    securityOauthToken: jt.securityOauthToken || t.securityOauthToken || '',
    ...(jt.name ? { name: jt.name } : {}),
    ...(jt.id ? { uid: jt.id } : {}),
    ...(jt.userType ? { userType: jt.userType } : {}),
    machine: t.machine
  };
  return { access: null, token: merged, expiresMs, account: jt.name || jt.id || 'qoder' };
}

/* ---------- the COSY (bearer) API: model list, chat SSE ---------- */

function machineFor(token) {
  if (token.machine && token.machine.id) return token.machine;
  return {
    id: uuid(),
    token: randomBytes(25).toString('hex'),
    type: randomBytes(9).toString('hex')
  };
}

function identityOf(token) {
  return {
    name: token.name || '',
    aid: token.uid || '',
    uid: token.uid || '',
    yx_uid: '',
    organization_id: '',
    organization_name: '',
    user_type: token.userType || 'personal_standard',
    security_oauth_token: token.securityOauthToken || '',
    refresh_token: token.refreshToken || ''
  };
}

// RSA-wraps a fresh AES key and ships the identity envelope under it. The
// session lives in memory only; a restart builds a new one from the stored
// tokens.
function newSession(token) {
  const machine = machineFor(token);
  const tempKey = Buffer.from(randomBytes(8).toString('hex').slice(0, 16), 'ascii');
  const cosyKey = publicEncrypt(
    { key: SERVER_PUBKEY_PEM, padding: constants.RSA_PKCS1_PADDING },
    tempKey
  ).toString('base64');
  const identityJson = Buffer.from(JSON.stringify(identityOf(token)), 'utf8');
  const cipher = createCipheriv('aes-128-cbc', tempKey, tempKey);
  const info = Buffer.concat([cipher.update(identityJson), cipher.final()]).toString('base64');
  return { machine, cosyKey, info, uid: identityOf(token).uid };
}

function payloadB64(info) {
  const m = { cosyVersion: COSY_VERSION, ideVersion: '', info, requestId: uuid(), version: 'v1' };
  const sorted = {};
  for (const k of Object.keys(m).sort()) sorted[k] = m[k];
  return Buffer.from(JSON.stringify(sorted), 'utf8').toString('base64');
}

function chatHeaders(sess, date, bearer, accept, body, pathSig, modelKey) {
  const payload = payloadB64(sess.info);
  const sig = md5(payload + '\n' + sess.cosyKey + '\n' + date + '\n' + body + '\n' + pathSig);
  const headers = {
    'cosy-data-policy': 'AGREE',
    'content-type': 'application/json',
    'cosy-machinetype': sess.machine.type,
    'cosy-clienttype': '5',
    'cosy-date': date,
    'cosy-user': sess.uid,
    'cosy-key': sess.cosyKey,
    'accept': accept,
    'authorization': 'Bearer COSY.' + payload + '.' + sig,
    'accept-encoding': 'identity',
    'cosy-version': COSY_VERSION,
    'cosy-machineid': sess.machine.id,
    'cosy-machinetoken': sess.machine.token,
    'login-version': 'v2',
    'user-agent': 'Go-http-client/2.0'
  };
  if (modelKey) {
    headers['x-model-key'] = modelKey;
    headers['x-model-source'] = 'system';
  }
  return headers;
}

function sigPath(url) {
  const path = String(url).replace(/^https?:\/\/[^/]+/, '');
  return path.startsWith('/algo') ? path.slice('/algo'.length) : path;
}

export function chatUrl() {
  return chatBase() + '/algo/api/v2/service/pro/sse/agent_chat_generation?FetchKeys=llm_model_result&AgentId=agent_common&Encode=1';
}

/* ---------- the OpenAI-shaped conversation, rebuilt in Qoder's own fields ---------- */

const MODEL_KEYS = {
  'Qwen3.8-Max-Preview': 'qmodel_preview',
  'Qwen3.7-Max': 'qmodel_latest',
  'Qwen3.7-Plus': 'qmodel',
  'Qwen3.6-Flash': 'q36fmodel',
  'DeepSeek-V4-Pro': 'dmodel',
  'DeepSeek-V4-Flash': 'dfmodel',
  'GLM-5.2': 'gm51model',
  'Kimi-K2.7-Code': 'kmodel',
  'MiniMax-M2.7': 'mmodel'
};
export const MODELS = Object.keys(MODEL_KEYS);
const VISION = new Set(['Qwen3.8-Max-Preview', 'Qwen3.7-Max', 'Qwen3.7-Plus', 'Qwen3.6-Flash', 'DeepSeek-V4-Pro', 'DeepSeek-V4-Flash', 'GLM-5.2', 'Kimi-K2.7-Code']);

function modelKeyOf(modelId) {
  if (MODEL_KEYS[modelId]) return MODEL_KEYS[modelId];
  return modelId; // a dynamic-catalog name travels as its own key
}

const TEXT = (m) => {
  if (typeof m.content === 'string') return m.content;
  if (Array.isArray(m.content)) return m.content.map((p) => (p && p.text) || '').join('');
  return '';
};

function blankMeta() { return { fov_switch: false }; }

function userMessage(text, imageUrls) {
  const parts = [];
  for (const url of imageUrls || []) parts.push({ type: 'image_url', image_url: { url } });
  if (String(text).trim()) parts.push({ type: 'text', text: String(text) });
  if (!parts.length) parts.push({ type: 'text', text: '' });
  return {
    role: 'user', content: '', contents: parts,
    response_meta: blankMeta(), reasoning_content_signature: ''
  };
}

function structured(role, text) {
  return { role, content: text || '', response_meta: blankMeta(), reasoning_content_signature: '' };
}

// The conversation in the gateway's own message shapes. Tool exchanges stay
// structured only when tools are in play; otherwise they flatten to text.
export function buildMessages(messages, tools) {
  const out = [];
  for (let i = 0; i < (messages || []).length; i++) {
    const m = messages[i];
    const text = TEXT(m).trim();
    if (m.role === 'assistant' && tools && Array.isArray(m.tool_calls) && m.tool_calls.length) {
      const nextIsTool = messages.slice(i + 1).some((x) => x.role === 'tool');
      if (nextIsTool) {
        const msg = structured('assistant', '');
        msg.tool_calls = m.tool_calls;
        out.push(msg);
        continue;
      }
      const names = m.tool_calls.map((tc) => (tc.function && tc.function.name) || '?').join(', ');
      out.push(structured('assistant', 'Previously planned but unexecuted tool calls: ' + names + '.'));
      continue;
    }
    if (m.role === 'tool') {
      if (tools) {
        const msg = structured('tool', text);
        if (typeof m.name === 'string') msg.name = m.name;
        if (typeof m.tool_call_id === 'string') msg.tool_call_id = m.tool_call_id;
        out.push(msg);
      } else {
        out.push(userMessage('Tool result' + (m.name ? ' (' + m.name + ')' : '') + (m.tool_call_id ? ' [' + m.tool_call_id + ']' : '') + ':\n' + text));
      }
      continue;
    }
    if (m.role === 'user') {
      const images = imageUrlsOf(m);
      const cleaned = images.length
        ? text.split('\n\n').filter((s) => s && !s.startsWith('[image] ')).join('\n\n')
        : text;
      if (!cleaned.trim() && !images.length) continue;
      out.push(userMessage(cleaned, images));
      continue;
    }
    if (text) out.push(structured(m.role === 'assistant' ? 'assistant' : m.role, text));
  }
  return out;
}

function imageUrlsOf(m) {
  if (!Array.isArray(m.content)) return [];
  return m.content
    .filter((p) => p && p.type === 'image_url' && p.image_url && typeof p.image_url.url === 'string')
    .map((p) => p.image_url.url);
}

// The request body, per the CLI's own template: five uuids, the prompt in
// two places, the model key in two more.
export function toRequest(oai, modelId, identity) {
  const messages = Array.isArray(oai.messages) ? oai.messages : [];
  const tools = Array.isArray(oai.tools) && oai.tools.length ? oai.tools : null;
  const prompt = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') { const t = TEXT(messages[i]).trim(); if (t) return t; }
    }
    return '';
  })();
  const hasImages = messages.some((m) => imageUrlsOf(m).length);
  const key = modelKeyOf(modelId);
  const uuids = [uuid(), uuid(), uuid(), uuid(), uuid()];
  const body = {
    request_id: uuids[0],
    request_set_id: uuids[1],
    chat_record_id: uuids[2],
    stream: true,
    chat_task: 'FREE_INPUT',
    chat_context: {
      extra: {
        modelConfig: { is_reasoning: true, key },
        originalContent: { type: 'text', text: prompt }
      },
      text: { type: 'text', text: prompt }
    },
    session_id: uuids[3],
    source: 1,
    version: '3',
    aliyun_user_type: (identity && identity.user_type) || 'personal_standard',
    session_type: 'qodercli',
    agent_id: 'agent_common',
    task_id: 'common',
    model_config: { key, is_vl: hasImages, is_reasoning: true, source: 'system' },
    messages: buildMessages(messages, tools),
    business: { id: uuids[4], name: prompt.slice(0, 30), begin_at: clockNow() }
  };
  if (tools) body.tools = tools;
  return body;
}

export async function callUpstream({ baseUrl, access, body, signal, token, modelKey }) {
  const sess = newSession(token);
  const date = String(Math.floor(clockNow() / 1000));
  const encoded = customEncode(Buffer.from(JSON.stringify(body), 'utf8'));
  const url = (baseUrl ? String(baseUrl).replace(/\/+$/, '') : chatBase()) + '/algo/api/v2/service/pro/sse/agent_chat_generation?FetchKeys=llm_model_result&AgentId=agent_common&Encode=1';
  // The header names the gateway's internal key, not the display id.
  const headers = chatHeaders(sess, date, '', 'text/event-stream', encoded, sigPath(url), modelKeyOf(modelKey || ''));
  headers['cache-control'] = 'no-cache';
  // The bearer is built per request against this exact body, so it is
  // composed here rather than by the caller.
  const payload = payloadB64(sess.info);
  const sig = md5(payload + '\n' + sess.cosyKey + '\n' + date + '\n' + encoded + '\n' + sigPath(url));
  headers.authorization = 'Bearer COSY.' + payload + '.' + sig;
  void access;
  return fetch(url, { method: 'POST', headers, body: encoded, signal, redirect: 'manual' });
}

/* ---------- reply decoding ---------- */

// The SSE line is a wrapper whose `body` field is itself JSON: an OpenAI-ish
// delta. Auth failures ride HTTP 200 with statusCodeValue 401/403 or the
// gateway's "login expired" code 105 nested in the body.
function extractDelta(line) {
  let wrapper;
  try { wrapper = JSON.parse(line); } catch (_) { return { error: null }; }
  if (wrapper && (wrapper.statusCodeValue === 401 || wrapper.statusCodeValue === 403)) {
    return { error: 'auth: HTTP ' + wrapper.statusCodeValue };
  }
  let inner = wrapper && wrapper.body;
  if (typeof inner === 'string') {
    try { inner = JSON.parse(inner); } catch (_) { inner = null; }
  }
  if (inner && typeof inner === 'object' && (inner.code === '105' || inner.code === 105)) {
    return { error: 'auth: login expired' };
  }
  const choice = inner && Array.isArray(inner.choices) ? inner.choices[0] : null;
  const delta = choice && choice.delta ? choice.delta : null;
  if (!delta) return { error: null };
  return {
    role: delta.role || '',
    content: delta.content || '',
    reasoning: delta.reasoning_content || '',
    toolCalls: Array.isArray(delta.tool_calls) && delta.tool_calls.length ? delta.tool_calls : null,
    error: null
  };
}

function sseDataLines(text) {
  const out = [];
  for (const line of String(text || '').split('\n')) {
    const s = line.trim();
    if (s.startsWith('data:')) out.push(s.slice(5).trim());
  }
  return out;
}

// Aggregates one whole SSE body for the non-streaming path.
export function readReply(text) {
  const content = [];
  const reasoning = [];
  let toolCalls = null;
  let authError = null;
  for (const data of sseDataLines(text)) {
    const d = extractDelta(data);
    if (d.error) { authError = d.error; continue; }
    if (d.content) content.push(d.content);
    if (d.reasoning) reasoning.push(d.reasoning);
    if (d.toolCalls) toolCalls = d.toolCalls;
  }
  return { text: content.join(''), reasoning: reasoning.join(''), toolCalls, authError };
}

export function toOpenAIJson(text, modelId) {
  const reply = readReply(String(text || ''));
  const message = { role: 'assistant', content: reply.text || '' };
  if (reply.reasoning) message.reasoning_content = reply.reasoning;
  if (reply.toolCalls) {
    message.tool_calls = reply.toolCalls;
    if (!message.content) message.content = null;
  }
  return {
    id: 'chatcmpl-qoder-' + uuid().slice(0, 8),
    object: 'chat.completion',
    created: Math.floor(clockNow() / 1000),
    model: modelId,
    choices: [{ index: 0, message, finish_reason: reply.toolCalls ? 'tool_calls' : 'stop' }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }
  };
}

// Commit point: any real delta frame counts. The delta JSON rides inside the
// wrapper's body STRING, so on the wire its quotes are backslash-escaped —
// strip them before looking.
export function hasMeaningful(text) {
  return /"delta"\s*:|"content"\s*:|"reasoning_content"\s*:/.test(String(text || '').replace(/\\/g, ''));
}

// Re-frames the upstream SSE as OpenAI chat.completion chunks.
export function toOpenAIChunkStream(raw, modelId) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let sent = 0;
  return new ReadableStream({
    async start(controller) {
      const reader = raw.getReader();
      const id = 'chatcmpl-qoder-' + uuid().slice(0, 8);
      const created = Math.floor(clockNow() / 1000);
      const frame = (delta, finish) => {
        const chunk = { id, object: 'chat.completion.chunk', created, model: modelId, choices: [{ index: 0, delta, finish_reason: finish || null }] };
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(chunk) + '\n\n'));
      };
      const close = (finish) => {
        try {
          frame({}, finish);
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        } catch (_) {}
      };
      try {
        frame({ role: 'assistant' }, null);
        for (;;) {
          const { value, done: ended } = await reader.read();
          if (ended) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const s = line.trim();
            if (!s.startsWith('data:')) continue;
            const d = extractDelta(s.slice(5).trim());
            if (d.error) { close('stop'); return; }
            const delta = {};
            if (d.role) delta.role = d.role;
            if (d.content) delta.content = d.content;
            if (d.reasoning) delta.reasoning_content = d.reasoning;
            if (d.toolCalls) delta.tool_calls = d.toolCalls;
            if (Object.keys(delta).length) { frame(delta, null); sent++; }
          }
        }
        buffer += decoder.decode();
        for (const line of buffer.split('\n')) {
          const s = line.trim();
          if (!s.startsWith('data:')) continue;
          const d = extractDelta(s.slice(5).trim());
          if (d.error) break;
          if (d.content || d.reasoning) frame({ content: d.content, reasoning_content: d.reasoning }, null);
        }
        close('stop');
      } catch (_) {
        // Mid-stream death: a partial answer is still an answer once the
        // first meaningful frame passed the commit point.
        close(sent ? 'stop' : null);
      }
    }
  });
}

export { classify, VERDICT };

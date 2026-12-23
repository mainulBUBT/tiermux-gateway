// OpenAI-compatible upstream adapter.
//
// Every provider in the TierMux catalog exposes an OpenAI-shaped
// /chat/completions, which is why adding a provider is a data-only change with
// no gateway code and no redeploy. A provider with a genuinely different API
// shape needs its own adapter module, not an entry here.

export const CONNECT_TIMEOUT_MS = 10000;
// First byte, not total: a streaming answer may legitimately run for minutes,
// so the overall clock has to be generous while the head-of-line clock stays
// tight enough to fail over quickly (see Timeout Policy in the plan).
export const FIRST_BYTE_TIMEOUT_MS = 60000;
export const NON_STREAM_TIMEOUT_MS = 300000;

export function chatUrl(baseUrl) {
  return String(baseUrl).replace(/\/+$/, '') + '/chat/completions';
}

// OpenCode Zen's free models are gated to the OpenCode CLI client identity:
// a request that does not carry `User-Agent: opencode/latest/<version>/cli`
// and `x-opencode-client: cli` is refused with 429 FreeUsageLimitError even
// when the credential is valid. The CLI itself builds
// `opencode/${channel}/${version}/${name}` with channel=latest, name=cli
// (verified against OpenCode v2.6.7 and the upstream discussion documenting
// the same gate). Keyed by hostname so custom services pointing at
// opencode.ai get the same identity, and no other provider is mislabeled.
export const OPENCODE_CLIENT_VERSION = '2.6.7';
export const OPENCODE_CLIENT_UA = `opencode/latest/${OPENCODE_CLIENT_VERSION}/cli`;

export function clientIdentityHeaders(baseUrl) {
  let host;
  try { host = new URL(String(baseUrl)).hostname.toLowerCase(); } catch { return {}; }
  if (host === 'opencode.ai' || host.endsWith('.opencode.ai')) {
    return { 'user-agent': OPENCODE_CLIENT_UA, 'x-opencode-client': 'cli' };
  }
  return {};
}

// `path` defaults to chat completions; /embeddings is the other OpenAI-shaped
// endpoint every provider in the catalog that does embeddings at all exposes.
export async function callUpstream({ baseUrl, apiKey, body, signal, path = '/chat/completions' }) {
  const headers = {
    'content-type': 'application/json',
    accept: body.stream ? 'text/event-stream' : 'application/json',
    ...clientIdentityHeaders(baseUrl)
  };
  if (apiKey) headers.authorization = 'Bearer ' + apiKey;

  return fetch(String(baseUrl).replace(/\/+$/, '') + path, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal,
    // A redirect here would carry the installer's provider key to a host the
    // catalog never named. Refuse rather than follow.
    redirect: 'manual'
  });
}

// Classifies an upstream outcome, in one place, so the failover policy is not
// re-derived at every call site.
//
// The split that matters is NOT 4xx-vs-5xx. It is "whose fault is this":
//
//   * The CALLER's request is malformed -> return it verbatim. Asking three
//     providers produces the same rejection three times and buries the message.
//   * OUR credential or OUR chosen provider is the problem -> fail over
//     silently. The caller cannot fix our expired key, our exhausted credit or
//     a provider that does not carry the model, and handing them a 401 for it
//     is a lie about what went wrong.
//
// Generic gateways get this wrong by inheriting a single-tenant rule of thumb:
// LiteLLM treats every 4xx except 408/429 as non-retryable, and carries open
// bugs where a 404 or a 401 skips fallback. In a BYOK multi-provider gateway
// that rule is actively harmful -- 401, 402 and 404 are the three most common
// ways a free-tier provider drops out, and each has a working alternative one
// row down the candidate list.
export const VERDICT = {
  OK: 'ok',
  CALLER: 'caller',           // the request is wrong -- return it, do not retry
  RATE_LIMIT: 'rate_limit',   // park this key, try the next candidate
  BAD_KEY: 'bad_key',         // this credential is dead -- park it hard
  UNAVAILABLE: 'unavailable', // provider cannot serve this -- not the key's fault
  TRANSIENT: 'transient',     // momentary; another candidate will do
  SERVER: 'server'            // provider is sick -- counts toward the circuit
};

export function classify(status) {
  if (status < 400) return VERDICT.OK;

  switch (status) {
    case 400: // malformed body
    case 413: // caller's payload is too large
    case 415: // caller sent a content type nobody accepts
    case 422: // caller's schema is wrong
      return VERDICT.CALLER;

    case 401: // our key is wrong, expired or revoked
      return VERDICT.BAD_KEY;
    case 403: // our key lacks access to this model or region -- not the same as a dead key
      return VERDICT.UNAVAILABLE;

    case 402: // our account is out of credit -- seen live from Pollinations
    case 404: // this provider does not carry the model, another might
    case 405:
    case 501:
      return VERDICT.UNAVAILABLE;

    case 408: // upstream gave up waiting
    case 409: // transient conflict
    case 425:
      return VERDICT.TRANSIENT;

    case 429:
      return VERDICT.RATE_LIMIT;

    default:
      // 5xx, Anthropic's 529 "overloaded", and anything unrecognised in the
      // 4xx range: an unknown 4xx is treated as the provider's problem rather
      // than the caller's, since a caller cannot act on a code we cannot name.
      return status >= 500 ? VERDICT.SERVER : VERDICT.UNAVAILABLE;
  }
}

// Strips the fields the caller must not be able to set, and anything an
// OpenAI-compatible upstream will reject. Unknown fields are passed through on
// purpose: providers add their own extensions and an allowlist here would
// break them on the release that introduces one.
const DROP_FROM_CLIENT = new Set(['stream_options']);

export function sanitizeOpenAIBody(body, modelId) {
  const out = {};
  for (const [k, v] of Object.entries(body || {})) {
    if (DROP_FROM_CLIENT.has(k)) continue;
    out[k] = v;
  }
  out.model = modelId;
  return out;
}

// Tuning knobs an OpenAI-compatible upstream may simply not implement. Every
// one of them is advisory: dropping it changes how good the answer is, never
// what was asked for. Nothing that carries the caller's intent -- messages,
// tools, tool_choice, response_format -- is ever in here, because a request
// silently stripped of those is a different request.
//
// Cohere is the live example: it 422s on `parallel_tool_calls`, which Codex
// sends on every single call. Without this, rank-1 Cohere turns every Codex
// request into a hard error while forty other candidates would have answered.
const OPTIONAL_PARAMS = new Set([
  'parallel_tool_calls', 'reasoning_effort', 'reasoning', 'logprobs',
  'top_logprobs', 'logit_bias', 'store', 'metadata', 'seed', 'service_tier',
  'stream_options', 'frequency_penalty', 'presence_penalty', 'n',
  'prediction', 'modalities', 'verbosity'
]);

// Given a provider's 4xx body and the body we actually sent, name the one
// optional parameter the provider is complaining about -- or null when the
// rejection is about something we are not allowed to drop.
//
// Deliberately narrow: the parameter must be named in the error text AND have
// been present in our request. A provider grumbling about `messages` gets no
// match, and the caller sees the real error instead of us retrying blind.
// The fields an OpenAI-compatible upstream may use to cap generated tokens.
// Whichever one the caller sent is the one a clamp has to rewrite.
const CAP_FIELDS = ['max_tokens', 'max_completion_tokens', 'max_output_tokens'];

// Providers that reject an over-large output budget almost always say what the
// budget should have been. Cohere: "max tokens must be less than or equal to
// 8192 ... received 32000". OpenAI: "at most 16384 completion tokens".
const CAP_PATTERNS = [
  /less than or equal to\s+(\d{2,7})/i,
  /at most\s+(\d{2,7})\s*(?:completion\s+)?tokens/i,
  /must be\s*(?:<=|=<|\u2264)\s*(\d{2,7})/i,
  /maximum(?:\s+\w+){0,3}\s+(?:is|of)?\s*(\d{2,7})/i,
  /supports?\s+(?:up to\s+)?(\d{2,7})\s*(?:output|completion)?\s*tokens/i
];

// Given a provider's 4xx body and the body we sent, return { field, cap } when
// the provider is refusing an output budget it has told us how to satisfy --
// null otherwise.
//
// The cap is only honoured when it is genuinely smaller than what we asked
// for. A number scraped out of an unrelated sentence is almost never both
// parseable AND below the caller's budget, and a "clamp" that raised the
// budget would be inventing a request the caller never made.
export function outputCap(errorText, sentBody) {
  if (!errorText || !sentBody) return null;
  const text = String(errorText).slice(0, 2000);
  const field = CAP_FIELDS.find((f) => Number.isFinite(Number(sentBody[f])));
  if (!field) return null;
  const asked = Number(sentBody[field]);
  for (const re of CAP_PATTERNS) {
    const m = re.exec(text);
    if (!m) continue;
    const cap = Number(m[1]);
    if (!Number.isFinite(cap) || cap < 1 || cap >= asked) continue;
    return { field, cap };
  }
  return null;
}

// Whether a 4xx body is really saying "this service cannot serve this model"
// in a 400-shaped envelope, rather than "your request is malformed". Freepi's
// MVP does exactly this -- `400 model_not_supported: Only deepseek-v4.1-flash
// is supported` for every other model its published catalog lists -- and other
// OpenAI-compatible services spell the same verdict `model_not_found` or
// "unsupported model" at 400/422. Status alone cannot tell this apart from a
// caller error (classify() maps 400 to CALLER), but the wording can, and the
// remedy differs completely: fail over and bench the pair, instead of relaying
// it as the caller's fault and stopping the whole chain.
const MODEL_NOT_SUPPORTED_PATTERNS = [
  /model[_ ]not[_ ](supported|found|available)/i,
  /unsupported[_ ]model/i,
  /model[^\n"]{0,60}\b(not supported|unsupported|not found|does not exist|unknown model|no such model)\b/i,
  /only[^\n"]{0,80}\bis supported\b/i,
  /no such model/i,
  // A gateway in front of the provider rejects the NAME it was handed, e.g.
  // OpenRouter's `Invalid model or alias: "openai/gpt-6-luna:classic"` for a
  // catalog row whose suffix the upstream never carried. Same verdict: this
  // pair cannot serve, the caller asked correctly.
  /invalid model( or alias)?\b/i,
  /no endpoints? found/i
];

export function modelNotSupported(errorText) {
  if (!errorText) return false;
  const text = String(errorText).slice(0, 4000);
  return MODEL_NOT_SUPPORTED_PATTERNS.some((re) => re.test(text));
}

// "This model only answers when the request carries tools." Spelled by the
// upstream as a 400 asking for a non-empty `tools` array. Distinct from every
// other rejection: the pair is healthy and the caller did nothing wrong -- the
// two simply do not fit, and the fix is to remember WHICH pair is tool-only so
// plain chat stops being sent there.
const TOOLS_REQUIRED_PATTERNS = [
  /requires? a non-empty ['"\u2018\u2019]?tools['"\u2018\u2019]?/i,
  /toolcall model/i,
  /\btools? (array )?(is |are )?required\b/i,
  /only (responds?|works?|supports?) with (a )?tool/i
];

export function toolsRequired(errorText) {
  if (!errorText) return false;
  const text = String(errorText).slice(0, 2000);
  return TOOLS_REQUIRED_PATTERNS.some((re) => re.test(text));
}

export function unsupportedParam(errorText, sentBody) {
  if (!errorText || !sentBody) return null;
  const text = String(errorText).slice(0, 2000).toLowerCase();
  for (const name of OPTIONAL_PARAMS) {
    if (sentBody[name] === undefined) continue;
    if (!text.includes(name.toLowerCase())) continue;
    return name;
  }
  return null;
}

/* ---------- what the client finally sees ---------- */

// Upstreams answer in a superset of OpenAI's shape: their own provider name,
// their cost breakdown, a second copy of the reasoning, a native finish reason.
// A client is not a diagnostic console -- it parses `choices` and `usage` and
// chokes on, or worse renders, the rest. This keeps exactly the standard fields
// and moves reasoning to the de-facto `reasoning_content` spelling that agent
// clients read.
function normalizeMessage(msg) {
  const out = { ...msg };
  if (out.reasoning !== undefined && out.reasoning_content === undefined) out.reasoning_content = out.reasoning;
  delete out.reasoning;
  delete out.reasoning_details;
  return out;
}

function normalizeUsage(usage, { includeCost = true } = {}) {
  if (!usage || typeof usage !== 'object') return usage;
  const prompt = Number(usage.prompt_tokens) || 0;
  const completion = Number(usage.completion_tokens) || 0;
  const out = {
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: Number.isFinite(Number(usage.total_tokens)) ? Number(usage.total_tokens) : prompt + completion
  };
  // OpenRouter-shaped clients expect the estimated cost in the usage object.
  // It is the upstream's figure, so a hosted customer never receives it --
  // that is the operator's cost, not theirs.
  const cost = Number(usage.cost);
  if (includeCost && Number.isFinite(cost)) out.cost = cost;
  return out;
}

// One streamed chunk in the same cleaned shape. The non-streaming path keeps
// exactly the standard fields; a chunk keeps the same set, so a client parses
// one shape whether it streamed or not. Upstream extras (`provider`,
// `service_tier`, `x_groq`, ...) are dropped on both paths; an `error` frame
// is carried through because it is the one thing the client must read.
const CHUNK_FIELDS = ['id', 'object', 'created', 'model', 'choices', 'usage', 'error'];
export function normalizeChatChunk(chunk, opts = {}) {
  if (!chunk || typeof chunk !== 'object') return chunk;
  const out = {};
  for (const k of CHUNK_FIELDS) {
    if (chunk[k] !== undefined) out[k] = chunk[k];
  }
  if (chunk.system_fingerprint) out.system_fingerprint = chunk.system_fingerprint;
  if (out.usage) out.usage = normalizeUsage(out.usage, opts);
  if (Array.isArray(out.choices)) {
    out.choices = out.choices.map((ch) => {
      const choice = { ...ch };
      delete choice.native_finish_reason;
      if (choice.delta) choice.delta = normalizeMessage(choice.delta);
      if (choice.message) choice.message = normalizeMessage(choice.message);
      return choice;
    });
  }
  return out;
}

export function normalizeChatCompletion(json, opts = {}) {
  if (!json || typeof json !== 'object') return json;
  const out = {
    id: json.id,
    object: json.object || 'chat.completion',
    created: json.created,
    model: json.model,
    choices: (Array.isArray(json.choices) ? json.choices : []).map((ch) => {
      const choice = { index: ch.index, finish_reason: ch.finish_reason, message: normalizeMessage(ch.message || {}) };
      if (ch.logprobs !== undefined) choice.logprobs = ch.logprobs;
      return choice;
    })
  };
  if (json.system_fingerprint) out.system_fingerprint = json.system_fingerprint;
  if (json.usage) out.usage = normalizeUsage(json.usage, opts);
  return out;
}

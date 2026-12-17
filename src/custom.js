// The installer's own services: an OpenAI-compatible endpoint the TierMux
// catalog does not carry -- a local Ollama, a company proxy, a provider that
// is not free and so not in the catalog. Stored as one JSON document in
// settings.custom_providers and merged in front of the catalog, so the rest
// of the gateway (routing, key pools, circuits, the panel) sees one list of
// providers and never asks where a row came from.
//
// A custom service is still an OpenAI-shaped upstream (hard rule of the
// adapter layer): the gateway speaks /chat/completions and /embeddings to it
// and nothing else. Its models carry no catalog judgement: the quality band
// is the preset's (or 'mid'), and everything else — context, price,
// capabilities — is read from the endpoint's own listing where it publishes
// it (listingModelInfo below), per model. The panel never asks the installer
// to recite what the provider already says.
import { normalizeModelKey } from './config.js';
import { TIERS } from './router.js';
import { applyBandMapping } from './bands.js';
import { applyFreeMapping } from './lib/free.js';

export const CUSTOM_ID_RE = /^[a-z0-9][a-z0-9_-]{1,39}$/;
// What a model is for. Chat routing must never send a chat turn to an image or
// embedding model; an endpoint that publishes a type gets it carried.
export const MODEL_KINDS = ['chat', 'embedding', 'image', 'audio', 'video', 'rerank'];
export function modelKind(raw) {
  const s = String(raw == null ? '' : raw).toLowerCase().trim();
  if (!s) return undefined;
  if (s.includes('embed')) return 'embedding';
  for (const k of MODEL_KINDS) if (s.includes(k)) return k;
  return 'chat';
}
export const MAX_CUSTOM_PROVIDERS = 32;
export const MAX_CUSTOM_MODELS = 200;
// Ids the endpoint listed but the installer left unticked. Capped because
// they ride in the same settings row as the service, not for any routing
// reason.
export const MAX_DECLINED_MODELS = 2000;

export function parseCustomProviders(settings) {
  let list;
  try { list = JSON.parse((settings && settings.custom_providers) || '[]'); } catch (_) { return []; }
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const p = normalizeCustomProvider(raw);
    if (!p || seen.has(p.provider_id)) continue;
    seen.add(p.provider_id);
    out.push(p);
  }
  return out;
}

// One provider, validated. Returns null for a row that cannot be served;
// throws with a human message when `strict` (the panel's save path), so the
// installer is told what is wrong instead of having the row silently dropped.
export function normalizeCustomProvider(raw, strict = false) {
  const fail = (msg) => { if (strict) throw new Error(msg); return null; };
  if (!raw || typeof raw !== 'object') return fail('a service must be an object');
  const provider_id = String(raw.provider_id || '').trim().toLowerCase();
  if (!CUSTOM_ID_RE.test(provider_id)) return fail('id must be 2–40 characters: lowercase letters, digits, - or _');
  let base_url = String(raw.base_url || '').trim().replace(/\/+$/, '');
  let url;
  try { url = new URL(base_url); } catch (_) { return fail('base URL is not a valid URL'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return fail('base URL must be http or https');
  if (url.username || url.password) return fail('base URL must not carry credentials; put the key in the key field');
  const display_name = String(raw.display_name || provider_id).trim().slice(0, 60) || provider_id;
  const keyless = !!raw.keyless;
  // The wire protocol this endpoint speaks. 'anthropic' means the gateway
  // addresses it with Anthropic's own /v1/messages (see
  // providers/anthropic-up.js) instead of translating everything to the
  // OpenAI shape. 'kiro' and 'qoder' are ACCOUNT services: the pool key is a
  // token set (refresh token / PAT), the upstream speaks its own protocol,
  // and the model set is fixed by the preset. Anything else reads as
  // OpenAI-compatible.
  const api = raw.api === 'anthropic' || raw.api === 'kiro' || raw.api === 'qoder' ? raw.api : 'openai';
  // What this endpoint allows PER KEY, in the shape the catalog publishes it.
  // Without a number here the quota engine cannot see that a service is spent:
  // every candidate would read "unmetered" and keep taking turns until the
  // upstream 429s, which is the failover the numbers exist to avoid. Empty
  // means the endpoint did not publish one, not that it has none.
  const rpm = rateLimit(raw.rpm);
  const rpd = rateLimit(raw.rpd);
  const tier = TIERS.includes(String(raw.tier || '').toLowerCase()) ? String(raw.tier).toLowerCase() : 'mid';
  const list = Array.isArray(raw.models) ? raw.models : splitModelIds(raw.models);
  const models = [];
  const ids = new Set();
  for (const m of list) {
    const row = typeof m === 'string' ? { model_id: m } : (m || {});
    const model_id = String(row.model_id || '').trim();
    if (!model_id || model_id.length > 200 || /\s/.test(model_id) || ids.has(model_id)) continue;
    ids.add(model_id);
    const explicitTier = TIERS.includes(String(row.tier || '').toLowerCase()) ? String(row.tier).toLowerCase() : '';
    const mt = explicitTier || tier;
    models.push({
      model_id,
      display_name: String(row.display_name || model_id).slice(0, 120),
      key: normalizeModelKey(model_id),
      // Where the band came from, recorded at the source: a band typed on this
      // row is the operator's own judgement, anything else is inherited from
      // the service. effectiveBand() reads this instead of guessing later.
      tier_source: explicitTier ? 'manual' : 'service',
      // Tri-state per-model judgement: true forces free, false forces "not
      // free" when no price says otherwise, undefined leaves it to the prices.
      ...(row.free_override === true || row.free_override === false ? { free_override: row.free_override } : {}),
      ...(modelKind(row.kind || row.type) ? { kind: modelKind(row.kind || row.type) } : {}),
      free: row.free === undefined ? !!raw.free : !!row.free,
      tools: row.tools === undefined ? !!raw.tools : !!row.tools,
      vision: row.vision === undefined ? !!raw.vision : !!row.vision,
      reasoning: row.reasoning === undefined ? !!raw.reasoning : !!row.reasoning,
      context_window: clampInt(row.context_window !== undefined ? row.context_window : raw.context_window, 0, 100000000),
      input_price: clampNum(row.input_price !== undefined ? row.input_price : raw.input_price),
      output_price: clampNum(row.output_price !== undefined ? row.output_price : raw.output_price),
      // A row may narrow the service's own ceiling; the service's value is the
      // default, because most endpoints meter the endpoint, not the model.
      rpm: rateLimit(row.rpm !== undefined ? row.rpm : rpm),
      rpd: rateLimit(row.rpd !== undefined ? row.rpd : rpd),
      recommended: false,
      tags: [mt]
    });
    if (models.length >= MAX_CUSTOM_MODELS) break;
  }
  if (!models.length) return fail('list at least one model id');
  // The ids the installer saw and left unticked. A refresh of this service
  // adds what the endpoint lists newly and never brings one of these back
  // (see the refresh route in app.js); an id that is routed is not declined.
  const routed = new Set(models.map((m) => m.model_id));
  const declined = normalizeDeclined(raw.declined).filter((id) => !routed.has(id));
  // Carried on the provider too, so the panel can show and edit the ceiling the
  // service was saved with rather than reconstructing it from a model row.
  return { provider_id, display_name, base_url, keyless, api, tier, rpm, rpd, models, declined, custom: true };
}

export function normalizeDeclined(raw) {
  const list = Array.isArray(raw) ? raw : (typeof raw === 'string' ? splitModelIds(raw) : []);
  const out = [];
  for (const id of list) {
    const model_id = String(id || '').trim();
    if (!model_id || model_id.length > 200 || /\s/.test(model_id) || out.indexOf(model_id) !== -1) continue;
    out.push(model_id);
    if (out.length >= MAX_DECLINED_MODELS) break;
  }
  return out;
}

export function splitModelIds(text) {
  return String(text || '').split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
}

/* ---------------- models added by the operator ---------------- */

// A model the operator adds to an EXISTING service -- a catalog one or their
// own -- without rewriting that service's whole model list.
//
// Stored separately from custom_providers on purpose: a custom provider
// REPLACES a catalog row of the same id, so adding one model to, say, groq
// would otherwise freeze groq's entire catalog list at that moment. Here the
// row is merged in: same model_id updates in place, a new one is appended, and
// every other catalog row keeps updating as it did.
export function parseCustomModels(settings) {
  let list;
  try { list = JSON.parse((settings && settings.custom_models) || '[]'); } catch (_) { return []; }
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const m = normalizeCustomModel(raw);
    if (!m) continue;
    const id = m.provider_id + '\u0000' + m.model_id;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(m);
  }
  return out;
}

// Validated like a catalog row, because everything downstream (routing, the
// price column, `auto`'s ranking) reads it as one.
export function normalizeCustomModel(raw, strict = false) {
  const fail = (msg) => { if (strict) throw new Error(msg); return null; };
  if (!raw || typeof raw !== 'object') return fail('a model must be an object');
  const provider_id = String(raw.provider_id || '').trim().toLowerCase();
  if (!provider_id) return fail('pick the service this model belongs to');
  const model_id = String(raw.model_id || '').trim();
  if (!model_id) return fail('model id is required');
  if (model_id.length > 200) return fail('model id is longer than 200 characters');
  if (/\s/.test(model_id)) return fail('model id must not contain spaces');
  if (/[,"]/.test(model_id)) return fail('model id must not contain commas or quotes — an alias chain is split on them');
  const tier = TIERS.includes(String(raw.tier || '').toLowerCase()) ? String(raw.tier).toLowerCase() : 'mid';
  const free = raw.free === undefined ? true : !!raw.free;
  return {
    provider_id,
    model_id,
    display_name: String(raw.display_name || model_id).trim().slice(0, 120) || model_id,
    tier,
    tier_source: 'manual',
    ...(modelKind(raw.kind || raw.type) ? { kind: modelKind(raw.kind || raw.type) } : {}),
    free,
    tools: !!raw.tools,
    vision: !!raw.vision,
    reasoning: !!raw.reasoning,
    context_window: clampInt(raw.context_window, 0, 100000000),
    // Per million tokens, the way the catalog and the site price column read
    // them. A free model may still carry a list price; `free` is what decides.
    input_price: clampNum(raw.input_price),
    output_price: clampNum(raw.output_price),
    // The pair's own rpm/rpd, when the operator knows this model is metered
    // differently from its siblings. Empty means "the service's value", which
    // is what the row falls back to.
    rpm: rateLimit(raw.rpm),
    rpd: rateLimit(raw.rpd)
  };
}

// The operator's rows merged into whatever the providers list already holds.
// Same (provider, model) updates in place, so editing a catalog model's price
// here works without duplicating the row.
export function applyCustomModels(providers, customModels) {
  if (!customModels.length) return providers;
  const byProvider = new Map();
  for (const m of customModels) {
    const list = byProvider.get(m.provider_id) || [];
    list.push(m);
    byProvider.set(m.provider_id, list);
  }
  return providers.map((p) => {
    const adds = byProvider.get(p.provider_id);
    if (!adds || !adds.length) return p;
    const models = (p.models || []).slice();
    for (const m of adds) {
      const built = {
        model_id: m.model_id,
        display_name: m.display_name,
        key: normalizeModelKey(m.model_id),
        tier_source: 'manual',
        ...(m.kind ? { kind: m.kind } : {}),
        free: m.free,
        tools: m.tools,
        vision: m.vision,
        reasoning: m.reasoning,
        context_window: m.context_window,
        input_price: m.input_price,
        output_price: m.output_price,
        rpm: m.rpm, rpd: m.rpd,
        recommended: false,
        tags: [m.tier],
        // The panel reads this to offer edit/remove, and the Models table says
        // YOURS on the row.
        custom: true
      };
      const at = models.findIndex((x) => x.model_id === m.model_id);
      if (at === -1) {
        models.push(built);
        // Nothing in the catalog carries this pair: the row owes its existence
        // to a chain of your own that picked it in the panel. Read by the
        // Models tab so its Remove knows whether the row can simply go.
        built.owned = true;
      } else models[at] = { ...models[at], ...built };
    }
    return { ...p, models };
  });
}

// The catalog with the installer's services in front. Same id on both sides:
// the installer's row wins, in full -- deterministic (hard invariant 14),
// and the only answer that lets an installer override a catalog entry whose
// URL or model list is wrong for them.
export function withCustomProviders(cfg, settings) {
  const custom = parseCustomProviders(settings);
  let providers = cfg.providers || [];
  if (custom.length) {
    const ids = new Set(custom.map((p) => p.provider_id));
    providers = custom.concat(providers.filter((p) => !ids.has(p.provider_id)));
  }
  providers = applyCustomModels(providers, parseCustomModels(settings));
  return { ...cfg, providers: applyBandMapping(applyFreeMapping(providers), settings) };
}

// A provider/model pair that a service's own list carries, as a row of its
// models: chosen in the panel's "My models" from the endpoint's list rather
// than in the service's form, so the row is ahead of that list's next refresh
// and survives a sync that changes it. Built the way the catalog tags the same
// pair -- the router's normalized key, so it groups with the other spellings
// of one model -- with the service's band and, unless the form says otherwise,
// a free row: a free-tier gateway assumes nothing about what an endpoint costs
// and a price typed there can be corrected later.
export function pickedModelRow(provider, model_id, info) {
  const said = info && typeof info === 'object' ? info : {};
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const name = typeof said.display_name === 'string' && said.display_name.trim()
    ? said.display_name.trim().slice(0, 120) : String(model_id).split('/').pop();
  return {
    model_id,
    display_name: name,
    key: normalizeModelKey(model_id),
    free: said.free !== false,
    tools: !!said.tools,
    vision: !!said.vision,
    reasoning: !!said.reasoning,
    context_window: Math.round(num(said.context_window)),
    input_price: num(said.input_price),
    output_price: num(said.output_price),
    rpm: num(said.rpm), rpd: num(said.rpd),
    recommended: false,
    // The band is the service's: this row was picked from the endpoint's list
    // without a band of its own.
    tier_source: 'service',
    ...(modelKind(said.kind || said.type) ? { kind: modelKind(said.kind || said.type) } : {}),
    tags: [TIERS.includes(provider.tier) ? provider.tier : 'mid'],
    custom: true
  };
}

// One entry of an endpoint's /models listing, reduced to what a service row
// holds. Only what the listing says is set: an absent field stays absent, so
// saving the row falls back to the service's own default for it.
//
// OpenRouter's listing is the one that carries all of this, and it is read by
// field name rather than by provider -- any endpoint publishing the same
// fields is understood the same way. Its prices are strings in USD per TOKEN,
// so they are turned into the per-million figure every price here uses. A
// listing that publishes a field and leaves a capability out of it is saying
// the model lacks it, so that is written down as false rather than left to
// the service's default.
export function listingModelInfo(entry) {
  if (typeof entry === 'string') return entry ? { model_id: entry } : null;
  if (!entry || typeof entry !== 'object') return null;
  const model_id = entry.id || entry.name || entry.model;
  if (!model_id || typeof model_id !== 'string') return null;
  const out = { model_id };
  const kind = modelKind(entry.type || entry.kind);
  if (kind) out.kind = kind;
  if (typeof entry.name === 'string' && entry.name && entry.name !== model_id) out.display_name = entry.name.slice(0, 120);

  const price = entry.pricing && typeof entry.pricing === 'object' ? entry.pricing : null;
  // OpenCode Zen and friends publish the same two numbers under
  // cost.text.input.price / cost.text.output.price, still USD per token.
  const costText = entry.cost && entry.cost.text && typeof entry.cost.text === 'object' ? entry.cost.text : null;
  const usdPerToken = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const inputRaw = price ? price.prompt : (costText && costText.input ? costText.input.price : undefined);
  const outputRaw = price ? price.completion : (costText && costText.output ? costText.output.price : undefined);
  if (inputRaw !== undefined || outputRaw !== undefined) {
    const input = usdPerToken(inputRaw);
    const output = usdPerToken(outputRaw);
    // Both or neither: half a price says nothing about what a call costs.
    if (input !== null && output !== null) {
      out.free = input === 0 && output === 0;
      out.input_price = Math.round(input * 1e6 * 1e6) / 1e6;
      out.output_price = Math.round(output * 1e6 * 1e6) / 1e6;
    }
  }

  // The same fact under the names different listings use: OpenRouter's
  // context_length, vLLM's max_model_len, Anthropic's max_input_tokens, Zen's
  // limit.context (with limit.input as the prompt-side ceiling).
  const context = [entry.context_length, entry.top_provider && entry.top_provider.context_length, entry.context_window,
    entry.max_model_len, entry.max_input_tokens, entry.limit && entry.limit.context, entry.limit && entry.limit.input]
    .map(Number).find((n) => Number.isFinite(n) && n > 0);
  if (context !== undefined) out.context_window = Math.round(context);

  const params = Array.isArray(entry.supported_parameters) ? entry.supported_parameters
    : (Array.isArray(entry.supported_features) ? entry.supported_features : null);
  const modalities = [entry.architecture && entry.architecture.input_modalities, entry.input_modalities,
    entry.modalities && entry.modalities.input, entry.modalities]
    .find(Array.isArray) || null;
  const caps = entry.capabilities && typeof entry.capabilities === 'object' ? entry.capabilities : null;
  // A capability may be a plain flag or an object with a `supported` flag (Zen).
  const capFlag = (v) => (typeof v === 'boolean' ? v
    : (v && typeof v === 'object' && typeof v.supported === 'boolean' ? v.supported : undefined));
  if (params) out.tools = params.indexOf('tools') !== -1;
  else if (caps) { const t = capFlag(caps.tools); if (t !== undefined) out.tools = t; }
  if (modalities) out.vision = modalities.indexOf('image') !== -1 || modalities.indexOf('vision') !== -1;
  else if (caps) { const v = capFlag(caps.vision); if (v !== undefined) out.vision = v; }
  if (params) out.reasoning = params.indexOf('reasoning') !== -1 || params.indexOf('include_reasoning') !== -1;
  else if (caps) {
    const r = capFlag(caps.reasoning);
    out.reasoning = r !== undefined ? r : !!capFlag(caps.thinking);
  }
  return out;
}

// What the installer's own endpoint lists, read the OpenAI way (`data[].id`).
// Ollama, vLLM, LM Studio, llama.cpp and every OpenAI-compatible proxy answer
// this shape on /models. Used by the panel's "fetch models" button and a
// service's Refresh only -- nothing on the request path calls out to discover
// anything. Each model comes back as what the listing says about it
// (listingModelInfo); an endpoint that lists bare ids yields bare ids.
//
// An Anthropic-shaped endpoint (api: 'anthropic') lists at /v1/models and is
// authenticated with x-api-key + anthropic-version instead of a bearer header;
// the response is the same { data: [{ id }] } shape.
export async function discoverModelInfo(baseUrl, apiKey, { timeoutMs = 10000, fetchImpl = fetch, api = 'openai' } = {}) {
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//.test(base)) throw new Error('base URL must start with http:// or https://');
  const anthropic = api === 'anthropic';
  const headers = { accept: 'application/json' };
  if (anthropic) {
    if (apiKey) headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
  } else if (apiKey) {
    headers.authorization = 'Bearer ' + apiKey;
  }
  const url = base + (anthropic ? '/v1/models' : '/models');
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let res;
  try {
    res = await fetchImpl(url, { headers, signal: ac.signal, redirect: 'manual' });
  } catch (err) {
    throw new Error('could not reach ' + url + ': ' + (ac.signal.aborted ? 'timed out' : err.message));
  } finally { clearTimeout(timer); }
  if (res.status >= 300 && res.status < 400) throw new Error(url + ' redirected; use the URL it points at');
  if (!res.ok) throw new Error(url + ' answered HTTP ' + res.status);
  let body;
  try { body = await res.json(); } catch (_) { throw new Error(url + ' did not return JSON'); }
  const list = Array.isArray(body) ? body : (Array.isArray(body.data) ? body.data : (Array.isArray(body.models) ? body.models : null));
  if (!list) throw new Error(url + ' did not return a model list');
  const models = [];
  const seen = new Set();
  for (const entry of list) {
    const info = listingModelInfo(entry);
    if (!info || seen.has(info.model_id)) continue;
    seen.add(info.model_id);
    models.push(info);
  }
  return models;
}

// The same listing as bare ids, for a caller that only needs the names.
export async function discoverModels(baseUrl, apiKey, opts = {}) {
  return (await discoverModelInfo(baseUrl, apiKey, opts)).map((m) => m.model_id);
}

function clampInt(v, lo, hi) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(lo, Math.min(hi, n));
}

function clampNum(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// A declared ceiling, in the catalog's shape: a positive integer, or null when
// the operator left it empty. 0 is "not stated", never "allows nothing".
function rateLimit(v) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(1000000, n);
}

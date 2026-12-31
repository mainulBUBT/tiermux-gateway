// The catalog: this gateway's own provider and model list.
//
// The list lives in this deployment's database. This gateway SHIPS EMPTY: the
// first boot stores an empty catalog and the operator adds the services they
// subscribe to under Services -- one base URL and one key each. A provider
// directory is a different product with its own release cycle (the TierMux
// control plane); it is not bundled here, and it is not fetched from either:
// a gateway's job is to route the pairs it was given, not to carry somebody
// else's long tail of hundreds of services it will never be keyed for.
//
// Policy:
//   stored catalog  -> use it
//   none stored yet -> seed an empty one and store it
//
// Nothing on the request path reaches the network for the catalog.
import { clockNow } from "./lib/clock.js";
import { getConfig, putConfig } from './store/repo.js';

// Per-isolate/process cache so a request path never touches storage just to
// read the catalog (hard invariant 13). Nothing writes the stored catalog
// behind this cache's back -- the seed does, once -- so it cannot go stale;
// the tests reset it after seeding a catalog of their own.
let memo = { cfg: null, at: 0 };

export function resetConfigCache() {
  memo = { cfg: null, at: 0 };
}

// What a brand-new install starts from: an empty catalog, in the shape the
// catalog is stored and served in. Validated like any stored one, so a broken
// default fails loudly at boot rather than halfway through a request.
export function seedConfig() {
  return validateConfig({
    version: 1,
    generated_at: new Date(0).toISOString(),
    providers: [],
    aliases: [],
    allow_empty: true
  });
}

export async function loadConfig(store, { force = false } = {}) {
  if (memo.cfg && !force) return memo.cfg;
  const stored = await getConfig(store);
  if (stored) {
    memo = { cfg: stored, at: clockNow() };
    return stored;
  }

  // Nothing stored: a brand-new install. Write the empty catalog into the
  // database, once, and serve it from then on. This is the path that makes
  // the panel useful on a machine with no outbound network at all.
  try {
    const seeded = seedConfig();
    await putConfig(store, seeded);
    memo = { cfg: { ...seeded, fetched_at: new Date().toISOString() }, at: clockNow() };
    return memo.cfg;
  } catch (err) {
    console.error('catalog could not be stored:', err && err.message ? err.message : String(err));
    return null;
  }
}

// A config is not trustworthy merely because it parsed as JSON.
export function validateConfig(body) {
  if (!body || typeof body !== 'object') throw new Error('config is not an object');
  if (!Number.isFinite(Number(body.version))) throw new Error('config.version is missing or not a number');
  if (!body.generated_at) throw new Error('config.generated_at is missing');
  if (!Array.isArray(body.providers)) throw new Error('config.providers is not an array');

  const providers = [];
  for (const p of body.providers) {
    if (!p || typeof p !== 'object') throw new Error('a provider entry is not an object');
    if (!p.provider_id) throw new Error('a provider is missing provider_id');
    if (!p.base_url) throw new Error('provider ' + p.provider_id + ' is missing base_url');
    if (!Array.isArray(p.models)) throw new Error('provider ' + p.provider_id + ' has no models array');
    const models = [];
    for (const m of p.models) {
      if (!m || !m.model_id) throw new Error('provider ' + p.provider_id + ' has a model with no model_id');
      models.push({
        ...m,
        key: m.key || normalizeModelKey(m.model_id),
        // Recorded at the source so the band precedence never has to infer it
        // from a tag string later. Catalog rows carry no service tier.
        tier_source: m.tier_source || (Array.isArray(m.tags) && m.tags.length ? 'catalog' : 'unknown')
      });
    }
  // A provider keeps its row even with zero models: the catalog publishes
  // services that currently carry none (and a model can be switched off to
  // zero), and the Services tab lists every service it publishes. It simply
  // has nothing to route until a model is on. `api` is the wire protocol the
  // executor addresses this service with -- 'openai' unless the catalog
  // explicitly says 'anthropic', 'kiro' or 'qoder' (the account upstreams;
  // see providers/kiro.js and providers/qoder.js).
  providers.push({ ...p, api: p.api === 'anthropic' || p.api === 'kiro' || p.api === 'qoder' ? p.api : 'openai', models });
  }
  // An EMPTY catalog is valid: this gateway ships without one, and an operator
  // with no services yet still reaches a working panel to add them in. What is
  // not valid is a catalog that claims a version and delivers nothing without
  // saying so.
  if (!providers.length && body.allow_empty !== true) throw new Error('config contains no usable providers');

  const aliases = [];
  for (const a of Array.isArray(body.aliases) ? body.aliases : []) {
    if (!a || !a.alias || !a.match) continue;
    aliases.push({ alias: a.alias, match: a.match, strategy: a.strategy || 'round_robin', order_rank: a.order_rank || 0 });
  }

  return { version: Number(body.version), generated_at: String(body.generated_at), providers, aliases };
}

// Tokens that only ever mark a packaging/variant of an otherwise identical
// model, so two ids differing only by a trailing run of these are the same
// model for carry-over purposes: OpenRouter's ":free"/":nitro" variants,
// "-latest" aliases, instruct/chat tuning suffixes, and quantisation labels.
// Deliberately NOT here: "thinking", "reasoning", "vision", "mini", "flash",
// "lite", "pro" and the like -- those name a genuinely different model. Nor is
// "turbo", which looks like packaging but isn't: it separates gpt-4 from
// gpt-4-turbo and kling-v3-0 from kling-v3-0-turbo.
//
// Kept as a local copy of the same list in the control plane's
// src/lib/utils.js rather than an import: the gateway package is deployed and
// versioned on its own (see npm run package), and a shared module across that
// boundary would tie a gateway release to an admin release for no reason a
// gateway install would ever see. Change one, check the other.
const MODEL_ID_VARIANT_TOKENS = [
  'free', 'latest', 'preview', 'beta', 'stable', 'nitro', 'extended', 'online',
  'it', 'instruct', 'chat', 'hf', 'fast',
  'fp8', 'fp16', 'bf16', 'int8', 'int4', 'awq', 'gptq', 'gguf', 'q4', 'q8'
];

// Vendor names that show up as a dash-joined id prefix rather than the "org/"
// path form: OVH lists Llama 3.3 as "Meta-Llama-3_3-70B-Instruct" where NVIDIA
// lists it as "meta/llama-3.3-70b-instruct". Stripping the leading vendor token
// only when at least two tokens survive keeps a model actually NAMED after its
// vendor intact ("mistral-large" stays "mistrallarge"), and the rule applies to
// both sides of a comparison, so the two ids still meet in the middle.
const MODEL_ID_VENDOR_TOKENS = [
  'meta', 'mistral', 'mistralai', 'qwen', 'alibaba', 'google',
  'openai', 'deepseek', 'nvidia', 'microsoft', 'ibm', 'cohere', 'moonshot',
  'moonshotai', 'zai', 'zhipu', 'thudm', 'inclusionai', 'stepfun', 'minimax',
  'baidu', 'tencent', 'xai', 'anthropic', 'internlm', 'allenai', 'perplexity'
];

// Collapses a raw model id down to a comparison key that survives the cosmetic
// differences between providers listing the same model: an org/path prefix
// ("openai/gpt-oss-120b", "@cf/openai/gpt-oss-120b"), a release date suffix
// ("command-a-plus-05-2026"), a variant suffix (":free", "-latest", "-fp8"),
// and separator style ("glm-4.5" vs "glm_4_5" vs "mimo-v2-5:free" vs
// "mimo-v2.5-free"). Two providers serving the same underlying model under
// different spellings therefore collide on one key, which is what makes
// cross-provider fallback -- and quota-headroom sharing between them --
// possible at all. Returns "" for an unusable id.
export function normalizeModelKey(modelId) {
  const full = String(modelId || '').toLowerCase().trim();
  const key = modelKeyOf(full, true);
  // An id like "kilo-auto/free" collapses to the bare variant token "free",
  // which would match every other router alias. Keep its path in that case.
  if (MODEL_ID_VARIANT_TOKENS.indexOf(key) !== -1) return modelKeyOf(full, false);
  return key;
}

function modelKeyOf(id, stripPath) {
  let s = id;
  if (!s) return '';
  // Path prefix: "@cf/openai/gpt-oss-120b" -> "gpt-oss-120b". Ollama-style
  // tags ("gpt-oss:20b") keep their size, so ":" becomes a separator rather
  // than a cut point -- otherwise gpt-oss:20b and gpt-oss:120b would collide.
  if (stripPath && s.indexOf('/') !== -1) s = s.slice(s.lastIndexOf('/') + 1);
  s = s.replace(/^@+/, '').replace(/:/g, '-');
  // Release-date suffix, in either order seen in the wild:
  // "-2024-08-06" / "-05-2026" / "-2026".
  s = s.replace(/[-_.]\d{1,2}[-_.](19|20)\d{2}$/, '');
  s = s.replace(/[-_.](19|20)\d{2}([-_.]\d{1,2}){0,2}$/, '');
  const words = s.split(/[-_.\s]+/).filter(Boolean);
  // Mistral-style YYMM and HF-style MMDD build stamps: "mistral-small-3.2-24b-
  // instruct-2506", "deepseek-v4-pro-0813". A bare four-digit trailing token is
  // always a stamp -- a parameter count carries its unit ("70b", "24b").
  if (words.length > 1 && /^\d{4}$/.test(words[words.length - 1])) words.pop();
  // Only strip variant tokens off the END: "instruct" mid-id ("llama-3.3-70b-
  // instruct-fp8") is still packaging, but a leading one would be the name.
  while (words.length > 1 && MODEL_ID_VARIANT_TOKENS.indexOf(words[words.length - 1]) !== -1) {
    words.pop();
  }
  // Vendor prefix last, once the packaging is off, so "mistral-nemo-instruct-
  // 2407" and "mistralai/mistral-nemo" have both been reduced to the same two
  // tokens before this decides. The length floor keeps the rule from producing
  // a key so short it would collide with an unrelated model ("deepseek-v4-pro"
  // stays whole rather than becoming "v4pro").
  if (words.length > 2 && MODEL_ID_VENDOR_TOKENS.indexOf(words[0]) !== -1) {
    const remainder = words.slice(1).join('').replace(/[^a-z0-9]/g, '');
    if (remainder.length >= 8) words.shift();
  }
  return words.join('').replace(/[^a-z0-9]/g, '');
}

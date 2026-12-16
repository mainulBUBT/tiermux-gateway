// The reference dataset (src/known.json, rebuilt by hand with
// `npm run known:update` from the TierMux catalog): every provider in the
// catalog, with per-model cost, context and capability flags. The bundled
// snapshot is the fallback; a snapshot synced from Settings → General →
// Catalog and stored in the deployment DB replaces it in memory.
//
// Nothing is fetched except on that Sync action; this file is a snapshot like
// the panel's curated preset list, only much bigger, and it exists so that
// pricing and capabilities are known even when a provider's own /models
// listing says nothing but bare ids — which is what lets the Cost and Context
// filters work everywhere instead of only where the endpoint self-describes.
//
// Field names in the JSON are single letters to keep the snapshot small:
//   n = display name, i/o = input/output price per 1M tokens,
//   c = context window, v = vision, t = tools, r = reasoning.
import knownJson from './known.json' with { type: 'json' };
import { normalizeModelKey } from './config.js';

export const DEFAULT_CATALOG_URL = 'https://tiermux.mainulislam3057.workers.dev/catalog';

const BUNDLED = (knownJson && knownJson.providers) || {};
let PROVIDERS = BUNDLED;

// The comparison keys are derived from whichever snapshot is live: exact ids
// differ between the dataset and what an endpoint lists ("claude-3.7-sonnet"
// here, "claude-3-7-sonnet-latest" there), and normalizeModelKey is the same
// collision the router already relies on for cross-provider matching.
function buildByKey(providers) {
  const byKey = new Map();
  for (const [providerId, p] of Object.entries(providers || {})) {
    const keys = new Map();
    for (const [modelId, m] of Object.entries((p && p.models) || {})) {
      keys.set(modelId, m);
      const key = normalizeModelKey(modelId);
      if (key && !keys.has(key)) keys.set(key, m);
    }
    byKey.set(providerId, keys);
  }
  return byKey;
}
let BY_KEY = buildByKey(PROVIDERS);

// The providers object shipped in src/known.json (the fallback snapshot).
export function bundledSnapshot() {
  return BUNDLED;
}

// Replaces the live snapshot — a catalog synced from the Settings page.
// Returns false and changes nothing when the shape is not a providers map.
export function applyKnownSnapshot(providers) {
  if (!providers || typeof providers !== 'object' || Array.isArray(providers)) return false;
  PROVIDERS = providers;
  BY_KEY = buildByKey(PROVIDERS);
  return true;
}

export function knownCounts() {
  const rows = Object.values(PROVIDERS);
  return {
    providers: rows.length,
    models: rows.reduce((n, p) => n + Object.keys((p && p.models) || {}).length, 0)
  };
}

// The TierMux catalog public JSON ({ providers: [...] } from
// DEFAULT_CATALOG_URL) in this file single-letter snapshot shape. Shared by
// `npm run known:update` and the Settings-page Sync: providers without a
// usable api base URL or with no models are skipped, and a model the catalog
// calls free but leaves unpriced (an estimate it withholds) is kept as 0/0,
// which is how the snapshot spells "free".
export function buildKnownSnapshot(list) {
  const providers = {};
  let skippedDisabled = 0;
  let skippedProviders = 0;
  for (const p of Array.isArray(list) ? list : []) {
    if (!p || typeof p !== 'object' || !p.provider_id || !p.base_url) { skippedProviders++; continue; }
    if (p.enabled === false) { skippedProviders++; continue; }
    const id = String(p.provider_id);
    const models = {};
    for (const m of (Array.isArray(p.models) ? p.models : [])) {
      if (!m || typeof m !== 'object' || !m.model_id) continue;
      if (m.enabled === false) { skippedDisabled++; continue; }
      const pricing = m.pricing || {};
      let input = pricing.input === null || pricing.input === undefined ? undefined : Number(pricing.input);
      let output = pricing.output === null || pricing.output === undefined ? undefined : Number(pricing.output);
      if (!Number.isFinite(input)) input = undefined;
      if (!Number.isFinite(output)) output = undefined;
      if (input === undefined && output === undefined && pricing.free) { input = 0; output = 0; }
      const context = Number(m.context_window);
      const caps = m.capabilities || {};
      models[String(m.model_id)] = {
        n: String(m.display_name || m.model_id).slice(0, 120),
        ...(input !== undefined && input >= 0 ? { i: input } : {}),
        ...(output !== undefined && output >= 0 ? { o: output } : {}),
        ...(Number.isFinite(context) && context > 0 ? { c: Math.round(context) } : {}),
        v: caps.vision ? 1 : undefined,
        t: caps.tools ? 1 : undefined,
        r: caps.reasoning ? 1 : undefined
      };
    }
    if (!Object.keys(models).length) { skippedProviders++; continue; }
    providers[id] = { name: String(p.display_name || id).slice(0, 60), api: String(p.base_url), models };
  }
  return { providers, skippedDisabled, skippedProviders };
}

// The picker's list: one row per known provider with its base URL.
export function knownProviders() {
  return Object.entries(PROVIDERS).map(([providerId, p]) => ({
    provider_id: providerId, display_name: p.name, base_url: p.api
  }));
}

// A provider's whole model list as info rows, for the Add-provider dialog:
// a preset starts from this and a connection reconciles it against reality.
export function knownModelRows(providerId) {
  const p = PROVIDERS[String(providerId || '')];
  if (!p) return [];
  return Object.keys(p.models)
    .map((modelId) => knownModelInfo(providerId, modelId))
    .filter(Boolean);
}

// Fills whatever a provider's own listing did not say from the dataset. The
// listing wins on every field it actually set — the dataset is the fallback,
// never the verdict. A bare id (no prices, no capabilities) therefore comes
// back priced and flagged, which is what makes the Cost and Context filters
// work on providers whose /models lists nothing but ids.
export function enrichWithKnown(info, providerId) {
  if (!info || typeof info !== 'object' || !info.model_id) return info;
  const known = knownModelInfo(providerId, info.model_id);
  if (!known) return info;
  const out = { ...info };
  const statedPrice = Number(out.input_price) > 0 || Number(out.output_price) > 0;
  if (out.free === undefined && !statedPrice) {
    if (known.input_price !== undefined) {
      out.input_price = known.input_price;
      out.output_price = known.output_price;
      if (known.free !== undefined) out.free = known.free;
    }
  }
  if (!out.context_window && known.context_window) out.context_window = known.context_window;
  if (!out.tools && known.tools) out.tools = true;
  if (!out.vision && known.vision) out.vision = true;
  if (!out.reasoning && known.reasoning) out.reasoning = true;
  if ((!out.display_name || out.display_name === out.model_id) && known.display_name !== known.model_id) {
    out.display_name = known.display_name;
  }
  return out;
}

// What the dataset says about one model of one provider. Returns null when
// either side is unknown; every field is optional — the dataset only claims
// what it publishes, and a price it does not publish is not called free.
export function knownModelInfo(providerId, modelId) {
  const keys = BY_KEY.get(String(providerId || ''));
  if (!keys || !modelId) return null;
  const m = keys.get(String(modelId)) || keys.get(normalizeModelKey(String(modelId)));
  if (!m) return null;
  const input = Number.isFinite(m.i) ? m.i : undefined;
  const output = Number.isFinite(m.o) ? m.o : undefined;
  const bothPrices = input !== undefined && output !== undefined;
  return {
    model_id: String(modelId),
    display_name: m.n || String(modelId),
    ...(bothPrices ? {
      free: input === 0 && output === 0,
      input_price: input,
      output_price: output
    } : {}),
    ...(Number.isFinite(m.c) && m.c > 0 ? { context_window: m.c } : {}),
    ...(m.t ? { tools: true } : {}),
    ...(m.v ? { vision: true } : {}),
    ...(m.r ? { reasoning: true } : {})
  };
}

// Every provider/model pair in the live snapshot that carries the same model
// as `modelId` — same as the router itself judges it, through
// normalizeModelKey, so "nvidia/nemotron-3-ultra-550b-a55b:free",
// "nemotron-3-ultra-550b-a55b" and "nemotron-3-ultra-550b-a55b-free" are one
// model here too. This is what lets a chain grow by a provider the catalog
// has only just learned, spelled however that provider spells it.
export function sameModelPairs(modelId) {
  const key = normalizeModelKey(String(modelId || ''));
  if (!key) return [];
  const out = [];
  for (const [providerId, p] of Object.entries(PROVIDERS)) {
    for (const [id, m] of Object.entries((p && p.models) || {})) {
      if (normalizeModelKey(id) !== key) continue;
      const input = Number.isFinite(m.i) ? m.i : undefined;
      const output = Number.isFinite(m.o) ? m.o : undefined;
      out.push({
        provider_id: providerId, provider_name: (p && p.name) || providerId,
        model_id: id, pair: providerId + '/' + id,
        display_name: m.n || id,
        ...(input !== undefined && output !== undefined ? { free: input === 0 && output === 0, input_price: input, output_price: output } : {}),
        ...(Number.isFinite(m.c) && m.c > 0 ? { context_window: m.c } : {}),
        ...(m.t ? { tools: true } : {}),
        ...(m.v ? { vision: true } : {}),
        ...(m.r ? { reasoning: true } : {})
      });
    }
  }
  return out;
}

// The same for a whole chain at once: the pairs carrying any of the models
// the chain already names, deduplicated by pair.
export function sameModelPairsFor(ids) {
  const seen = new Set();
  const out = [];
  for (const id of Array.isArray(ids) ? ids : []) {
    for (const row of sameModelPairs(id)) {
      if (seen.has(row.pair)) continue;
      seen.add(row.pair);
      out.push(row);
    }
  }
  return out;
}

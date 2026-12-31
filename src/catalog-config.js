// The two public TierMux catalog documents, turned into the provider list this
// gateway stores in its `config` table:
//
//   GET /providers  one row per service: id, name, base URL, keyless, key URL
//   GET /models     one row per model: id, price, context, capabilities, its
//                   provider_id, rpm/rpd, tags (the quality band)
//
// A service is kept even when it currently carries no models — it is still a
// service the operator can switch on and key — so the Services tab lists
// everything the catalog publishes. The one-document /catalog shape
// (providers[].models already nested) is accepted too.
import { normalizeModelKey } from './config.js';

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// One model row in the gateway's stored-config shape.
export function modelRow(m) {
  const pricing = (m && m.pricing) || {};
  const caps = (m && m.capabilities) || {};
  const input = pricing.input === null || pricing.input === undefined ? null : Number(pricing.input);
  const output = pricing.output === null || pricing.output === undefined ? null : Number(pricing.output);
  const priced = (Number.isFinite(input) && input >= 0) || (Number.isFinite(output) && output >= 0);
  // A model the catalog calls free but leaves unpriced stays free at 0/0.
  const free = pricing.free === true || (priced && (input === 0 || input === null) && (output === 0 || output === null));
  const limits = (m && m.limits) || {};
  const row = {
    model_id: String(m.model_id),
    display_name: String(m.display_name || m.model_id).slice(0, 120),
    key: normalizeModelKey(m.model_id),
    free,
    tools: !!caps.tools,
    vision: !!caps.vision,
    reasoning: !!caps.reasoning,
    context_window: Math.round(num(m.context_window)),
    input_price: Number.isFinite(input) && input >= 0 ? input : 0,
    output_price: Number.isFinite(output) && output >= 0 ? output : 0,
    rpm: Math.round(num(limits.rpm)) || 0,
    rpd: Math.round(num(limits.rpd)) || 0,
    recommended: !!m.recommended
  };
  if (Array.isArray(m.tags) && m.tags.length) row.tags = m.tags.map(String);
  return row;
}

function providerRow(p, models) {
  const row = {
    provider_id: String(p.provider_id),
    display_name: String(p.display_name || p.provider_id).slice(0, 60),
    base_url: String(p.base_url),
    keyless: !!p.keyless,
    api: 'openai',
    models: models.map(modelRow)
  };
  if (p.key_url) row.key_url = String(p.key_url);
  if (p.docs_url) row.docs_url = String(p.docs_url);
  return row;
}

// providers: the /providers list. models: the /models list, or null when the
// providers already carry their own `models` array (/catalog).
export function catalogConfig(providers, models) {
  const grouped = new Map();
  for (const m of Array.isArray(models) ? models : []) {
    if (!m || typeof m !== 'object' || !m.provider_id || !m.model_id) continue;
    if (m.enabled === false) continue;
    const list = grouped.get(m.provider_id) || [];
    list.push(m);
    grouped.set(m.provider_id, list);
  }
  const out = [];
  for (const p of Array.isArray(providers) ? providers : []) {
    if (!p || typeof p !== 'object' || !p.provider_id || !p.base_url) continue;
    if (p.enabled === false) continue;
    const own = Array.isArray(p.models) ? p.models.filter((m) => m && m.model_id && m.enabled !== false) : null;
    out.push(providerRow(p, own || grouped.get(p.provider_id) || []));
  }
  return out;
}

// The sibling document a providers list needs: /providers -> /models.
export function modelsUrlFor(providersUrl) {
  const url = new URL(providersUrl);
  url.pathname = url.pathname.replace(/\/providers\/?$/, '/models');
  if (url.pathname === new URL(providersUrl).pathname) url.pathname = url.pathname.replace(/\/[^/]*$/, '/models');
  url.search = '';
  return url.href;
}

// Which quality band a model is actually in.
//
// The catalog's tag is only one input. An operator with thousands of aggregator
// models needs to say "everything named *opus* is strong" once, not edit each
// row, and a model can be re-judged without touching the provider it came from.
// The precedence is fixed and conservative:
//
//   manual override -> first matching band rule -> quality map ->
//   service tier -> catalog tier -> unknown
//
// With no rules and no quality map configured this reduces exactly to the old
// behaviour: the tags (which already inherit the service's tier for custom
// providers) decide.
import { BANDS } from './plans.js';

const BAND_SET = new Set(BANDS);

function asBand(v) {
  const s = String(v == null ? '' : v).trim().toLowerCase();
  return BAND_SET.has(s) ? s : '';
}

// The band carried by a model's own tags, or 'unknown'.
export function tagBandOf(model) {
  const tags = Array.isArray(model && model.tags) ? model.tags : [];
  for (const t of tags) {
    const s = String(t).toLowerCase();
    if (BAND_SET.has(s)) return s;
  }
  return 'unknown';
}

/* ---------------- stored rules and map ---------------- */

export function parseBandRules(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch (_) { return []; }
  }
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const band = asBand(r.band);
    if (!band) continue;
    const match = r.match && typeof r.match === 'object' ? r.match : {};
    out.push({
      id: String(r.id || ('rule_' + out.length)).slice(0, 64),
      enabled: r.enabled === undefined ? true : !!r.enabled,
      match: {
        provider: String(match.provider || '').trim().slice(0, 200),
        model: String(match.model || '').trim().slice(0, 200),
        key: String(match.key || '').trim().slice(0, 200)
      },
      band
    });
  }
  return out;
}

export function parseQualityMap(raw) {
  let map = raw;
  if (typeof map === 'string') {
    try { map = JSON.parse(map); } catch (_) { return {}; }
  }
  if (!map || typeof map !== 'object' || Array.isArray(map)) return {};
  const out = {};
  for (const [k, v] of Object.entries(map)) {
    const key = String(k || '').trim();
    const band = asBand(v);
    if (key && band) out[key] = band;
  }
  return out;
}

/* ---------------- matching ---------------- */

// `*` is any run of characters, everything else is literal, and the comparison
// ignores case -- model ids come spelled a dozen ways.
function globMatch(pattern, value) {
  if (!pattern) return true;
  const escaped = String(pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + escaped + '$', 'i').test(String(value == null ? '' : value));
}

export function ruleMatches(rule, providerId, model) {
  if (!rule || !model) return false;
  const m = rule.match || {};
  if (!globMatch(m.provider, providerId)) return false;
  if (!globMatch(m.model, model.model_id)) return false;
  if (!globMatch(m.key, model.key || model.model_id)) return false;
  return true;
}

/* ---------------- the decision ---------------- */

export function effectiveBand(model, provider, rules = [], qualityMap = {}) {
  const pid = (provider && provider.provider_id) || '';
  const tagBand = tagBandOf(model);
  const source = model && model.tier_source;

  // 1. An explicit per-model edit always wins.
  if (source === 'manual') return { band: tagBand !== 'unknown' ? tagBand : 'mid', source: 'manual' };

  // 2. The first enabled rule that matches.
  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (ruleMatches(rule, pid, model)) return { band: rule.band, source: 'rule' };
  }

  // 3. The quality map, by normalized key.
  const mapped = model && model.key ? qualityMap[model.key] : '';
  if (mapped) return { band: mapped, source: 'quality' };

  // 4. The service's own tier.
  const serviceTier = asBand(provider && provider.tier);
  if (source === 'service' || (!source && serviceTier)) {
    return { band: serviceTier || 'mid', source: 'service' };
  }

  // 5. The catalog's tag.
  if (tagBand !== 'unknown') return { band: tagBand, source: 'catalog' };

  return { band: 'unknown', source: 'unknown' };
}

// Stamps each model with the band routing will use and where it came from.
// Applied once, where the catalog is assembled, so every downstream surface
// (router, discovery, panel, headers) reads the same answer.
export function applyBandMapping(providers, settings) {
  const rules = parseBandRules(settings && settings.band_rules);
  const qualityMap = parseQualityMap(settings && settings.quality_map);
  if (!rules.length && !Object.keys(qualityMap).length) {
    // Nothing configured: leave the rows exactly as they were. tierOf() falls
    // back to the tags, which is the historical behaviour byte for byte.
    return providers;
  }
  return (providers || []).map((p) => ({
    ...p,
    models: (p.models || []).map((m) => {
      const { band, source } = effectiveBand(m, p, rules, qualityMap);
      return { ...m, band, band_source: source };
    })
  }));
}

// What the panel shows for one row: the effective band and its source, without
// having to rebuild the whole routing index.
export function bandFor(provider, model, settings) {
  return effectiveBand(model, provider,
    parseBandRules(settings && settings.band_rules),
    parseQualityMap(settings && settings.quality_map));
}

/* ---------------- suggestions ---------------- */

// Model-name heuristics, offered in the panel and applied only if the operator
// accepts them. Deliberately blunt: `mini`/`flash`/`haiku`/`7b` read small,
// `pro`/`max`/`opus`/`70b`/`405b` read strong, everything else is an
// unconfident mid.
export function suggestBand(model) {
  const id = String((model && (model.model_id || model.key)) || '').toLowerCase();
  if (/\b(?:mini|flash|haiku|nano|lite|tiny)\b|(?:^|[-_.])(?:[1-9]b|[1-9]\.\d+b)(?:$|[-_.])/.test(id)) {
    return { band: 'small', confidence: 'high', reason: 'name reads small' };
  }
  if (/\b(?:opus|pro|max|ultra|large|reasoner)\b|(?:^|[-_.])(?:70b|72b|405b|235b|480b)(?:$|[-_.])/.test(id)) {
    return { band: 'strong', confidence: 'high', reason: 'name reads strong' };
  }
  if (/\b(?:frontier|o1|o3|o4)\b/.test(id)) return { band: 'frontier', confidence: 'low', reason: 'name hints at a frontier model' };
  return { band: 'mid', confidence: 'low', reason: 'no clear signal in the name' };
}

// Quality map first (an operator's judgement outranks a regex), then the
// heuristic.
export function suggestBandFor(provider, model, qualityMap = {}) {
  const mapped = model && model.key ? qualityMap[model.key] : '';
  if (mapped) return { band: mapped, confidence: 'high', reason: 'quality map' };
  return suggestBand(model);
}

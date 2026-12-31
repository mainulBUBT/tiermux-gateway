// Model resolution: requested name -> ordered list of candidate (provider, model).
//
// Precedence is locked and deterministic (hard invariant 14):
//   1. exact alias
//   2. exact model_id
//   3. normalized model key
//   4. wildcard match
//   5. configured fallback alias
//   6. no match -> 404
//
// Determinism means: given the same config, the same request and the same
// observed state, the candidate list is always in the same order. Only the
// strategy step -- which rotates a pointer -- may vary, and it varies
// predictably.
import { normalizeModelKey } from './config.js';
import { clampBand } from './plans.js';
import { freeClassOf } from './lib/free.js';
import { clockNow } from './lib/clock.js';
import { POLICY_KEYS, ROUTER_POLICY_IDS, policyWeights } from './router-policy.js';
import {
  circuitAllows, modelAllows, quotaAllows, quotaHeadroom, providerState, toolDemotion, toolsOnly,
  successRate, latencyOf, throughputOf, usableKeyCount, readyKeyCount, usageShare,
  aggregateLearnedQuota, freeCapacityAllows,
  failureShadow, rateLimitShadow, latencySpread, sampleCount, inFlight
} from './state.js';

// Enough to lose to every healthy candidate of the same band, not enough to
// hide a pair that is the only thing left in an otherwise empty catalog.
const TOOLS_ONLY_PENALTY = 90;

export class NoRouteError extends Error {
  constructor(model, message) {
    super(message || 'no provider serves model "' + model + '"');
    this.status = 404;
    this.code = 'model_not_found';
  }
}

export function buildIndex(cfg) {
  const byModelId = new Map();   // exact provider-scoped id
  const byKey = new Map();       // normalized key -> candidates
  const all = [];

  for (const p of cfg.providers || []) {
    for (const m of p.models || []) {
      const cand = { provider: p, model: m };
      all.push(cand);
      push(byModelId, m.model_id, cand);
      // The control plane's key is authoritative (its normaliser knows about
      // quantisation and date suffixes this one does not), but a request name
      // is normalised HERE, so the pair is indexed under the local key too
      // whenever the two disagree -- or `gpt-oss:20b` would miss its own row.
      const central = m.key || normalizeModelKey(m.model_id);
      const local = normalizeModelKey(m.model_id);
      push(byKey, central, cand);
      if (local !== central) push(byKey, local, cand);
    }
  }
  const aliases = new Map();
  for (const a of cfg.aliases || []) aliases.set(a.alias, a);

  return { byModelId, byKey, all, aliases };
}

/* ---------- the catalog's quality tier ---------- */

// Every catalog model carries exactly one quality band in `tags`: frontier,
// strong, mid, small, or unknown when the control plane could not resolve the id
// to a real model at all. The band is hand-maintained from published benchmark
// scores, so it is a fact the catalog ships rather than a judgement this gateway
// invented -- and it is the SAME tag the VS Code extension routes on, which is
// what keeps the two surfaces agreeing about what a model is worth.
export const TIERS = ['frontier', 'strong', 'mid', 'small', 'unknown'];

export function tierOf(model) {
  // The effective band, when the catalog was assembled with band mapping.
  if (model && model.band) return model.band;
  const tags = Array.isArray(model && model.tags) ? model.tags : [];  for (const t of tags) {
    const s = String(t).toLowerCase();
    if (TIERS.indexOf(s) !== -1) return s;
  }
  // A config predating the tier tags, or a model the control plane could not
  // identify. Unjudged is not the same as bad, but it cannot be trusted with a
  // lead either, so it scores at the bottom of the ladder.
  return 'unknown';
}

// Effective free: the stamped verdict when the catalog carried one, otherwise
// the same precedence computed on the spot (see src/lib/free.js).
export function isFreeModel(model) {
  if (!model) return false;
  if (model.effective_free !== undefined) return !!model.effective_free;
  return freeClassOf(model).free;
}

export function freeSourceOf(model) {
  if (model && model.free_source) return model.free_source;
  return freeClassOf(model).source;
}

// 0..1, multiplied by the profile's `tier` weight. Evenly spaced on purpose:
// the bands are ordinal (one is better than the next), and pretending to know
// the distance between them would be inventing precision the tags do not carry.
const TIER_SCORE = { frontier: 1, strong: 0.75, mid: 0.5, small: 0.25, unknown: 0 };

// The bands that exist for small jobs. They belong in the chain -- a small model
// that answers beats a frontier one that is rate-limited -- but not at the head
// of a turn that carries tools.
function isUtilityTier(tier) {
  return tier === 'small' || tier === 'unknown';
}

// A meta-router row is not a model: the upstream picks whichever free model it
// likes per request, so the row's catalog band describes the router, not the
// answer. The catalog ships several ("OpenRouter Free Models Router", "Auto
// Router") and some of them carry a band tag as if they were models. What a
// caller receives from one is a lottery -- a 1.7B model burning hundreds of
// reasoning tokens on a five-word reply one minute, a 550B model the next --
// so they are treated as a last resort: never a band's model, and ranked
// behind direct models of the same band, while staying in the chain as a
// fallback when every direct model is spent.
const ROUTER_MODEL_RE = /^(?:openrouter\/free|kilo-auto\/free|orcarouter\/free|auto:free|auto)$/i;
const ROUTER_NAME_RE = /\b(?:auto router|free models router)\b/i;
export function isMetaRouter(model) {
  if (!model) return false;
  if (ROUTER_MODEL_RE.test(String(model.model_id || '').trim())) return true;
  return ROUTER_NAME_RE.test(String(model.display_name || ''));
}
// Strong enough to put a router behind a direct model of any band (the whole
// tier weight spans at most ~40 across profiles), small enough that a router
// still beats an unreachable candidate and remains a usable last resort.
const ROUTER_PENALTY = 60;

/* ---------- auto and its profiles ---------- */

// `prism` means "you pick". It is the ONE dynamic name a client is ever told
// to configure: the gateway picks the model (and its band) per task, so the
// client never learns which models served it. The vendor-prefixed spellings
// exist because clients configured for OpenRouter or a similar gateway send
// those verbatim, and failing them with a 404 would be pedantry.
//
// No `:profile` suffix resolves any more: `prism:coding`, `prism:fast`,
// `prism:low`, `prism:frontier` and every other spelling end like any unknown
// model name (the configured fallback alias, else 404). The weights below
// still exist — the request itself selects them (tools declared -> coding,
// reasoning requested -> reasoning), and `reasoning_effort` picks the band.
// Profiles are a server-side detail, not a client-facing surface.
const AUTO_RE = /^(?:tiermux\/|openrouter\/|gateway\/)?prism$/;

export const PROFILES = {
  balanced:  { free: 20, tools: 4,  recommended: 10, reasoningWanted: 8,  reasoningUnwanted: 3,  latency: 4,  throughput: 0,  health: 15, tier: 18, price: 4, context: 10, headroom: 8,  freeOnly: false },
  coding:    { free: 10, tools: 25, recommended: 15, reasoningWanted: 8,  reasoningUnwanted: 0,  latency: 3,  throughput: 0,  health: 20, tier: 24, price: 2, context: 15, headroom: 5,  freeOnly: false },
  fast:      { free: 15, tools: 2,  recommended: 6,  reasoningWanted: 0,  reasoningUnwanted: 12, latency: 20, throughput: 14, health: 15, tier: 8,  price: 4, context: 6,  headroom: 4,  freeOnly: false },
  free:      { free: 20, tools: 4,  recommended: 10, reasoningWanted: 8,  reasoningUnwanted: 3,  latency: 4,  throughput: 0,  health: 15, tier: 18, price: 0, context: 10, headroom: 12, freeOnly: true },
  quality:   { free: 5,  tools: 4,  recommended: 30, reasoningWanted: 10, reasoningUnwanted: 0,  latency: 2,  throughput: 0,  health: 20, tier: 34, price: 0, context: 12, headroom: 5,  freeOnly: false },
  reasoning: { free: 10, tools: 4,  recommended: 10, reasoningWanted: 30, reasoningUnwanted: 0,  latency: 2,  throughput: 0,  health: 15, tier: 20, price: 2, context: 10, headroom: 5,  freeOnly: false }
};

// One profile per band: a server-side way to rank only the models tagged that
// band (opts.profile). No client-facing model spelling selects one.
for (const band of ['frontier', 'strong', 'mid', 'small']) {
  PROFILES[band] = Object.assign({}, PROFILES.balanced, { tierOnly: band });
}

// Effort names are the same bands, used by inferBand for `reasoning_effort`:
// `low` spends small, `medium` holds at mid, `high` earns strong.
PROFILES.low = Object.assign({}, PROFILES.balanced, { tierOnly: 'small' });
PROFILES.medium = Object.assign({}, PROFILES.balanced, { tierOnly: 'mid' });
PROFILES.high = Object.assign({}, PROFILES.balanced, { tierOnly: 'strong' });

// Signals added after the original eight weights. They are about the pair's
// state at THIS INSTANT rather than about what the caller asked for, so they
// carry the same weight in every profile -- no profile is served better by a
// pair that is currently failing, rate-limited, overloaded or never tried:
//
//   failure  a decaying shadow of the last hard failure (see state.js)
//   rate     the shorter shadow of a 429/402 -- budget gone, not broken
//   risk     how many standard deviations of first-byte jitter to add to the
//            mean, so an erratic pair loses to a steady one with the same mean
//   explore  optimism for pairs with few observations (UCB-shaped, capped)
//   load     how many assignments this pair took in the last few seconds
const ROUTER_WEIGHT_DEFAULTS = {
  free: 0, tools: 0, recommended: 0, reasoningWanted: 0, reasoningUnwanted: 0,
  latency: 0, throughput: 0, health: 0, tier: 0, price: 0, context: 0, headroom: 0,
  failure: 12, rate: 10, risk: 2, explore: 6, load: 4
};

// The weights a profile scores with: its own eight, plus the state signals
// above at their shared defaults. Exported so a test can assert the shape.
export function weightsFor(profile) {
  return Object.assign({}, ROUTER_WEIGHT_DEFAULTS, PROFILES[profile] || PROFILES.balanced);
}

// Optimism in the face of uncertainty: sqrt(ln(1 + ceiling) / (1 + n)).
//
// A pair nobody has tried earns the full bonus; a pair that has been observed
// as often as the best-known one earns a fraction of it. That is what keeps a
// gateway from starving every model but its first good one: an incumbent's
// lead is partly the accidental prize of having been sampled, and this term
// pays new candidates back for the information they carry. Capped at 1 so it
// can break a near-tie and never outrank a band, and normalised by the best
// observed count IN THIS POOL, so a young install explores and a settled one
// exploits -- the same numbers mean different things at 5 and 50 000 requests.
function exploreBonus(n, ceiling) {
  if (!(ceiling > 0)) return 0;
  return Math.min(1, Math.sqrt((1 + Math.log1p(ceiling)) / (1 + Math.max(0, n))));
}

// Tokens per second at which the generation-speed bonus is fully earned. Most
// chat models settle between 20 and 120 tok/s; ~80 marks "fast enough that the
// stream keeps up with reading", and anything above it is not meaningfully
// faster to a person, so the term saturates there rather than rewarding raw
// speed forever. Only the profiles that weight throughput (auto:fast) read it.
const THROUGHPUT_FULL = 80;

// Bare `auto` does not mean "balanced, always": the caller has told us what
// the request is by the shape of it, and that is a better signal than any
// suffix a user would have to know about. A profile suffix is still accepted
// -- it is the override -- but nobody needs to use it.
//
//   tools declared or a tool exchange in the history  -> coding
//   an explicit reasoning request                     -> reasoning
//   everything else                                   -> balanced
//
// Vision is not a profile: it is a hard filter, so it needs no weighting.
export function inferProfile(opts = {}) {
  if (opts.needTools || opts.hasToolHistory) return 'coding';
  if (opts.wantReasoning) return 'reasoning';
  return 'balanced';
}

// Which quality band a bare `auto`/`fusion` request belongs to, from the
// signals the surfaces already collected. This is the fusion bargain: one
// dynamic name always answers, and underneath it the gateway spends a strong
// model only on work that looks like it needs one. An explicit reasoning
// effort is the caller's own statement of how hard the turn is — high earns
// strong, low earns small — but sheer size or a tool loop already underway
// outranks even a modest effort setting. A short plain question is small
// work and is wasted on a frontier model; most turns land in the middle.
// Unknown size (no estimate) is mid — never guess a request DOWN to small on
// missing evidence.
export function inferBand(opts = {}) {
  const tokens = Math.round(Number(opts.promptTokens) || 0);
  const effort = String(opts.reasoningEffort || '').toLowerCase();
  if (effort === 'high' || effort === 'xhigh' || effort === 'max') return 'strong';
  if (tokens >= 32000 || opts.hasToolHistory || (opts.needTools && tokens >= 8000)) return 'strong';
  if (opts.wantReasoning && !effort) return 'strong';
  if (effort === 'low' || effort === 'minimal' || effort === 'none') return opts.needTools ? 'mid' : 'small';
  if (effort === 'medium') return 'mid';
  if (!opts.needTools && !opts.hasToolHistory && tokens > 0 && tokens < 1200) return 'small';
  return 'mid';
}

// 'balanced' for a prism spelling, null for everything else. Every profile
// suffix is gone: only the bare dynamic name is the entry point, and any
// other spelling (including `prism:<profile>`, and the retired
// `auto`/`fusion`/`dynamic`/`default`) lands on the fallback like any
// unknown model name.
export function autoProfile(name) {
  const s = String(name || '').trim().toLowerCase();
  return AUTO_RE.test(s) ? 'balanced' : null;
}

export function isAutoName(name) {
  return autoProfile(name) !== null;
}

// The dynamic entry point's retired spellings. Bare and vendor-prefixed
// forms count (`auto`, `tiermux/auto:fast`, `fusion:strong`); a
// provider-scoped real model id (`dreamprompting/auto`) does not — that is a
// provider's own model name, reachable only by its scoped spelling.
const RETIRED_RE = /^(?:(?:tiermux|openrouter|gateway)\/)?(?:auto|fusion|dynamic|default)(?::([a-z]+))?$/;

export function isRetiredDynamicName(name) {
  return RETIRED_RE.test(String(name || '').trim().toLowerCase());
}

// The bands a strict account may try when the requested one is unavailable:
// the clamped band first, then only weaker bands that are still allowed. The
// order is the quality ladder, strongest first.
export function bandsToTry(band, allowed) {
  const order = ['frontier', 'strong', 'mid', 'small'];
  const at = order.indexOf(String(band || ''));
  if (at === -1) return Array.isArray(allowed) ? allowed.slice() : [];
  if (!Array.isArray(allowed) || !allowed.length) return [band];
  return order.slice(at).filter((b) => allowed.indexOf(b) !== -1);
}

// One model against a plan's allowed bands. `unknown` is unjudged and counts
// as mid, exactly as it does everywhere else in the router.
export function bandAllowedModel(model, allowed) {
  if (!Array.isArray(allowed) || !allowed.length) return true;
  const t = tierOf(model);
  return allowed.indexOf(t === 'unknown' ? 'mid' : t) !== -1;
}

export function isReachable(cand, providerKeys) {
  if (cand.provider.keyless) return true;
  // ready, not merely usable: a pool whose every key is parked (429 back-off,
  // a 402 out-of-credit until reset) cannot serve anything right now, and a
  // candidate that cannot serve has no business in a model list or at the top
  // of auto's ranking.
  return readyKeyCount(cand.provider.provider_id, keyCount(cand, providerKeys)) > 0;
}

// Keys this candidate can actually put on the wire: in the pool, and not
// switched off. A banned account must stop counting toward the provider's quota
// budget, or a pool of five where three are dead still gets scored as if it had
// five times the catalog's per-key rpm/rpd.
function keyCount(cand, providerKeys) {
  if (cand.provider.keyless) return 1;
  const keys = providerKeys && providerKeys.get(cand.provider.provider_id);
  if (!keys) return 0;
  return usableKeyCount(cand.provider.provider_id, keys.length);
}

// Can this candidate answer RIGHT NOW: reachable, circuit closed, pair not
// quarantined, and inside its declared rpm/rpd. Only the band profiles ask --
// everywhere else these are score penalties, not gates, so a degraded candidate
// still sits at the back of the chain rather than vanishing from it.
function canServeNow(c, opts) {
  const pid = c.provider.provider_id;
  if (opts.providerKeys && !isReachable(c, opts.providerKeys)) return false;
  if (!circuitAllows(pid)) return false;
  if (!modelAllows(pid, c.model.model_id)) return false;
  return quotaAllows(pid, c.model.model_id, c.model, keyCount(c, opts.providerKeys));
}

// Everything the gateway can observe about a candidate, folded into one
// number. Two layers:
//
//   * the catalog's prior -- free, tools, recommended, reasoning, price,
//     context -- which the control plane curates and every install shares;
//   * the local posterior -- circuit, pair health, quota headroom, observed
//     success rate and latency -- which this install learned itself and
//     never reports anywhere.
//
// OpenRouter's auto router ranks by what its community actually spends on for
// a classified task type. We have no such signal and will not pretend to: the
// README says this ranks on facts, not on a quality judgement it has not earned.
export function scoreCandidate(c, opts, weights) {
  const pid = c.provider.provider_id;
  const m = c.model;
  // A caller may hand in a bare profile object (the panel and the tests do);
  // the state signals default to their shared values rather than to NaN.
  const w = Object.assign({}, ROUTER_WEIGHT_DEFAULTS, weights || {});
  let score = 0;

  // A candidate that cannot be reached is worthless however good it looks.
  if (opts.providerKeys && !isReachable(c, opts.providerKeys)) score -= 100;
  if (circuitAllows(pid)) score += 40;
  if (!modelAllows(pid, m.model_id)) score -= 60;
  if (!quotaAllows(pid, m.model_id, m, keyCount(c, opts.providerKeys))) score -= 50;

  // Smooth failure memory, both of them. The constants above are cliffs: they
  // answer "can this pair serve at all". These answer "how much has it just
  // disappointed us", and they fade instead of snapping -- so one 502 costs a
  // fraction of the head instead of the whole thing, a recovered pair walks
  // back up over a few minutes rather than teleporting, and a pair that is
  // still failing never gets back to the front between failures. A rate limit
  // is the shorter, separate shadow: the model is fine, its budget is gone.
  score -= w.failure * failureShadow(pid, m.model_id);
  score -= w.rate * rateLimitShadow(pid, m.model_id);

  // The catalog's quality band -- the one signal here that is about the MODEL
  // rather than about this install's luck with it. Weighted per profile: it
  // decides auto:quality, matters for a coding loop, and barely registers for
  // auto:fast, where the point is the first token, not the best answer.
  if (w.tier) score += w.tier * (TIER_SCORE[tierOf(m)] || 0);
  // A meta-router's band tag is a claim about the router, not the answer: it
  // sits behind every direct model in the chain (see isMetaRouter).
  if (isMetaRouter(m)) score -= ROUTER_PENALTY;

  if (isFreeModel(m)) score += w.free;
  else if (w.price) score -= Math.min(w.price, Math.log2(1 + (Number(m.input_price) || 0) + (Number(m.output_price) || 0)));
  if (m.tools) score += w.tools;
  if (m.recommended) score += w.recommended;
  if (m.reasoning) score += opts.wantReasoning ? w.reasoningWanted : -w.reasoningUnwanted;
  else if (opts.wantReasoning) score -= w.reasoningWanted / 2;

  // A catalog may claim `tools` for a model whose provider still cannot carry
  // an agent loop with THAT model (the flag describes the model, not the
  // round-trip). For a request that actually uses tools, let observed
  // round-trip failures push such pairs down -- below every untested
  // candidate, above nothing at all. Plain chat is untouched, and so are the
  // sibling models of the same provider: only the pair that wobbled pays.
  if (opts.needTools) score -= toolDemotion(pid, m.model_id);

  // The mirror image, learned the same way: a pair that refused a tools-free
  // request in its own words ("the toolcall model requires a non-empty
  // 'tools' array"). Sunk out of contention for plain chat and left exactly
  // where it was for the agent loops it does serve. The pool filter below is
  // the hard skip; this penalty is what keeps an explicitly named model from
  // leading with a pair known to refuse this shape.
  if (!opts.needTools && toolsOnly(pid, m.model_id)) score -= TOOLS_ONLY_PENALTY;

  // Observed success rate, once there is enough of it to mean something:
  // maps [0..1] onto [-health..+health] so a pair that fails half the time
  // sits where an unobserved one does, and one that always fails sinks.
  const rate = successRate(pid, m.model_id);
  if (rate !== null) score += (rate - 0.5) * 2 * w.health;

  // Observed time-to-first-byte: full penalty at ten seconds and beyond. An
  // unobserved pair pays nothing, so a fresh install still spreads its first
  // requests instead of pinning everything on the first fast answer.
  // ...and its consistency. The penalty is the mean first-byte time plus
  // `risk` standard deviations of it, so a pair that averages 2 s steadily
  // outranks one that reaches the same average by alternating 0.3 s and 9 s:
  // the caller gets one draw, not the average, and the steady pair is the
  // better bet for it. Unobserved pairs have no spread and score as before.
  const lat = latencyOf(pid, m.model_id);
  if (lat > 0) score -= w.latency * Math.min(1, (lat + w.risk * latencySpread(pid, m.model_id)) / 10000);

  // Load right now, as a decaying count of recent assignments: a burst of
  // requests that resolve in the same instant would otherwise all read the
  // same counters and stack on one head member while its siblings idle.
  const load = inFlight(pid, m.model_id);
  if (load > 0) score -= w.load * Math.min(3, load);

  // Exploration, so a catalog is not decided by whoever was sampled first.
  const seen = sampleCount(pid, m.model_id);
  if (w.explore) score += w.explore * exploreBonus(seen, Number(opts.sampleCeiling) || 0);

  // Observed generation speed, as a bonus: a model that starts in the same
  // instant but streams at 80 tok/s beats one that crawls at 5. Weighted only
  // where speed is the point (auto:fast); zero elsewhere so a profile that is
  // not about speed scores byte-for-byte as before. Full bonus at
  // THROUGHPUT_FULL tok/s and beyond; an unobserved pair (0) pays nothing, so a
  // cold install still samples every candidate once instead of pinning the
  // first fast answer.
  const tps = throughputOf(pid, m.model_id);
  if (tps > 0 && w.throughput) score += w.throughput * Math.min(1, tps / THROUGHPUT_FULL);

  // Context is a tiebreak, not a ranking: log-scaled so a 1M-token model does
  // not outrank a healthy 128k one on size alone. Unknown context is neutral.
  const ctx = Number(m.context_window) || 0;
  if (ctx > 0) score += Math.min(w.context, Math.max(-10, Math.log2(ctx) - 10));

  // Fraction of today's rpm/rpd still unspent. Without this, one strong pair
  // (recommended, proven, free) keeps winning outright and every request goes
  // to it until it hard-fails on quota -- meanwhile a dozen other free/frontier
  // pairs the catalog carries sit untouched, their own daily quota expiring
  // unused at midnight. As the favourite spends its own budget its headroom
  // bonus shrinks, so an equally-ranked pair that has not been touched today
  // rises to meet it and starts sharing the traffic well before the favourite
  // is actually exhausted. A pair with no rpm/rpd configured always reads 1 --
  // this only discriminates once a real budget exists to run down.
  score += w.headroom * quotaHeadroom(pid, m.model_id, m, keyCount(c, opts.providerKeys));

  return score;
}

// Ranks the whole catalog when the caller did not name a model. Exported so
// `/v1/models` can list what `auto` would pick, in the order it would pick it.
export function rankAuto(index, opts = {}, profile = 'balanced', { stable = false } = {}) {
  // An operator-saved router replaces the profile's weights with the ones its
  // ordered policy list produces (first policy counts most). No router saved
  // means the profile weights stand, so nothing changes until someone saves.
  const rc = opts.router && opts.router.enabled ? opts.router : null;
  let w = weightsFor(profile);
  if (rc) {
    const pw = policyWeights(rc.policies);
    w = Object.assign({}, w);
    for (const id of ROUTER_POLICY_IDS) {
      for (const k of POLICY_KEYS[id]) w[k] = 0;
    }
    Object.assign(w, pw);
  }
  // Asking for the reasoning profile IS asking for reasoning, whatever the
  // request body says.
  const o = profile === 'reasoning' ? Object.assign({}, opts, { wantReasoning: true }) : opts;
  const freePool = w.freeOnly ? index.all.filter((c) => isFreeModel(c.model)) : index.all;
  // A strict account's allowed bands are a hard filter, applied before any
  // ranking or fallback. `unknown` is unjudged, not strong: it counts as mid,
  // the band it has always fallen into, so a plan that allows mid still serves
  // it and one that does not never sees it.
  const allowed = Array.isArray(o.allowedBands) && o.allowedBands.length ? o.allowedBands : null;
  const bandAllowed = (c) => {
    if (!allowed) return true;
    const t = tierOf(c.model);
    return allowed.indexOf(t === 'unknown' ? 'mid' : t) !== -1;
  };
  // A band profile is a hard filter, exactly like auto:free is for price. An
  // explicit `tierOnly` in opts narrows a task profile to one band instead —
  // that is how bare `auto` fuses the two: coding weights inside the band
  // the task earned (see inferBand). Every model belongs to a band: one the
  // catalog never tagged is unjudged, and unjudged sits in the middle — never
  // promoted to strong on a guess, never wasted as small.
  const tierOnly = o.tierOnly || w.tierOnly;
  const inBand = (c) => {
    const t = tierOf(c.model);
    return t === tierOnly || (tierOnly === 'mid' && t === 'unknown');
  };
  let pool = tierOnly ? freePool.filter(inBand) : freePool;
  if (allowed) pool = pool.filter(bandAllowed);
  // The global free-pool guard: Free-plan traffic sees only the unreserved
  // share of free capacity. Paid candidates are untouched.
  if (o.freeReservePct != null) {
    pool = pool.filter((c) => !isFreeModel(c.model) ||
      freeCapacityAllows(c.provider.provider_id, c.model.model_id, c.model, keyCount(c, o.providerKeys), o.freeReservePct));
  }
  // A pair that has already told us it only answers tool-carrying requests is
  // not a candidate for a tools-free one: sending it there buys a guaranteed
  // 400 that the caller then has to read. Dropped only while something else
  // remains, so a one-pair catalog behaves exactly as before.
  if (!o.needTools) {
    const plain = pool.filter((c) => !toolsOnly(c.provider.provider_id, c.model.model_id));
    if (plain.length) pool = plain;
  }
  // ...and a band that cannot serve keeps nothing. In a normal profile an
  // out-of-quota model stays in the chain as a last resort, because something
  // better is above it; inside a band there IS nothing above it, so the turn
  // would be spent on models that answer 429. Returning nothing sends resolve()
  // to the configured fallback instead, and `x-tiermux-tier` on the answer still
  // reports which band actually served.
  if (tierOnly) {
    // A band is about models, not routers: a meta-router row that carries a
    // band tag is dropped here (see isMetaRouter). A band with nothing direct
    // left is empty, and resolve() falls back to the whole pool, where direct
    // models lead and the router waits at the back as a last resort.
    const direct = pool.filter((c) => !isMetaRouter(c.model));
    const servable = direct.filter((c) => canServeNow(c, o));
    if (!servable.length) return [];
    pool = servable;
  }
  // The request's hard needs (images, tools) are applied BEFORE ranking, not
  // after. Filtering afterwards meant the head rotation spun over the whole
  // catalog and only then dropped everything that cannot read an image -- so a
  // vision turn always landed on the same highest-scored vision model, never
  // rotating. When nothing meets the needs, the unfiltered ranking goes back
  // and resolve() reports capability_unavailable exactly as before.
  const capable = pool.filter((c) => meetsHardNeeds(c, o));
  if (capable.length) pool = capable;
  // A turn that carries tools must not be LED by a small or unjudged model: the
  // request offers tools on every attempt, and a nano-class model answers "I
  // can't do that" instead of calling one, which reads as the gateway being
  // broken. They stay in the chain, behind every judged candidate, because a
  // small model that answers still beats a frontier one that is rate-limited.
  // Same rule as the VS Code extension's head gate, on the same tags.
  //
  // A reasoning model is the second such case: when nobody asked it to think,
  // its hidden reasoning is pure latency -- and on a short budget it can spend
  // every output token thinking and return no answer at all. For a plain,
  // short request it goes behind the non-reasoning candidates (still in the
  // chain, still eligible when nothing else can serve). An explicit effort or
  // a long prompt keeps it at the front.
  const reasonDemoted = (c) => (o.wantReasoning || o.reasoningEffort || (Number(o.promptTokens) || 0) >= 8000 || !c.model.reasoning) ? 0 : 1;
  const demoted = (c) => ((o.needTools && isUtilityTier(tierOf(c.model)) ? 1 : 0) || reasonDemoted(c));
  // The ceiling the exploration bonus is normalised against: the most-observed
  // pair in this pool, not a global constant. See exploreBonus().
  const sampleCeiling = pool.reduce((n, c) => Math.max(n, sampleCount(c.provider.provider_id, c.model.model_id)), 0);
  const so = sampleCeiling ? Object.assign({}, o, { sampleCeiling }) : o;
  const scored = pool.map((c) => ({ c, score: scoreCandidate(c, so, w), floor: demoted(c) }));

  scored.sort((a, b) => {
    if (a.floor !== b.floor) return a.floor - b.floor;
    if (b.score !== a.score) return b.score - a.score;
    // Deterministic tiebreak (hard invariant 14): same catalog, same order.
    const k = a.c.provider.provider_id.localeCompare(b.c.provider.provider_id);
    return k !== 0 ? k : a.c.model.model_id.localeCompare(b.c.model.model_id);
  });
  if (!scored.length) return [];
  // Free-first: every effective-free candidate is tried before any paid one.
  // A stable partition of the ranked list keeps the profile's order inside each
  // phase, and the paid phase still has its own budget in the executor.
  const ordered = o.freeFirst
    ? scored.filter((x) => isFreeModel(x.c.model)).concat(scored.filter((x) => !isFreeModel(x.c.model)))
    : scored;

  // The head is shared by fair use, not won by score. See fairHead.
  // `stable` is for listing: `/v1/models` shows the order without spending
  // a rotation on it, or a model picker refresh would skew real traffic.
  const head = fairHead(ordered, o, stable);
  const inHead = new Set(head);
  const rest = fairTail(ordered.filter((x) => !inHead.has(x.c)).map((x) => x.c), o, stable);
  const out = head.concat(rest);

  if (rc) {
    // Selector: weighted-random picks the head in proportion to its score
    // instead of always taking the best one; the rest of the order is kept.
    if (rc.selector === 'weighted-random' && out.length > 1) {
      const top = scored[0].score;
      const pool = out.slice(0, Math.min(out.length, 8));
      const shares = pool.map((c) => {
        const entry = scored.find((x) => x.c === c);
        const s = entry ? Math.max(0.0001, entry.score - top + 10) : 1;
        return s;
      });
      const total = shares.reduce((a, b2) => a + b2, 0);
      let r = (clockNow() % 1000003) / 1000003 * total;
      let pick = 0;
      for (let i = 0; i < pool.length; i++) { r -= shares[i]; if (r <= 0) { pick = i; break; } }
      if (pick > 0) {
        const chosen = pool[pick];
        out.splice(out.indexOf(chosen), 1);
        out.unshift(chosen);
      }
    }
    // Fallback abort: only the chosen candidate is tried, the failure is the
    // provider's answer rather than the next best model.
    if (rc.fallback === 'abort' && out.length > 1) out.length = 1;
  }
  if (o.trace) {
    out.trace = {
      profile,
      router: rc ? { policies: rc.policies, selector: rc.selector, fallback: rc.fallback } : null,
      weights: w,
      top: scored.slice(0, 8).map((x) => ({
        provider: x.c.provider.provider_id,
        model: x.c.model.model_id,
        score: Math.round(x.score * 10) / 10,
        tier: tierOf(x.c.model),
        free: isFreeModel(x.c.model),
        tools: !!x.c.model.tools,
        vision: !!x.c.model.vision,
        context_window: Number(x.c.model.context_window) || 0
      }))
    };
  }
  return out;
}

// The failover tail, smoothed. A chain is walked one attempt at a time, and on
// a free catalog most attempts meet a 429 or a dead key rather than a model --
// so the order of the tail is not cosmetic, it is where the next two attempts
// are spent. Score order alone made it static: attempt #2 was the same backup
// every time, and if that backup was the pair that had just rate-limited, every
// request paid for the discovery again.
//
// The band order is preserved exactly -- the tail exists to degrade, and a
// frontier model must never sit behind a small one. Only inside one band (and
// inside the free/paid phase, so free-first is never undone) does the same
// fair-use rule as the head apply: the pair with the smallest share of its own
// day leads, the most recently loaded one steps back, and ties keep the score
// order. Deterministic: every input is observed state.
function fairTail(list, o, stable) {
  if (stable || list.length < 2) return list;
  const groupOf = (c) => tierOf(c.model) + '|' + (isFreeModel(c.model) ? 'f' : 'p');
  const out = [];
  for (let i = 0; i < list.length; ) {
    const group = groupOf(list[i]);
    let j = i;
    while (j < list.length && groupOf(list[j]) === group) j++;
    const block = list.slice(i, j);
    if (block.length < 2) {
      out.push(block[0]);
    } else {
      const keyed = block.map((c, k) => ({
        c, k,
        u: usageShare(c.provider.provider_id, c.model.model_id, c.model, keyCount(c, o.providerKeys)),
        load: inFlight(c.provider.provider_id, c.model.model_id)
      }));
      keyed.sort((a, b) => (a.u - b.u) || (a.load - b.load) || (a.k - b.k));
      for (const x of keyed) out.push(x.c);
    }
    i = j;
  }
  return out;
}

function meetsHardNeeds(c, opts) {
  if (!kindAllows(c, opts)) return false;
  if (opts.needTools && !c.model.tools) return false;
  if (opts.needVision && !c.model.vision) return false;
  if (opts.freeOnly && !isFreeModel(c.model)) return false;
  return true;
}

// A model's kind, when its endpoint published one. Unknown means chat (the
// historical assumption); an image or embedding model never takes a chat turn,
// and an embedding request only takes an embedding model.
function kindAllows(c, opts) {
  const kind = String((c.model && c.model.kind) || '').toLowerCase();
  if (!kind) return true;
  const want = String(opts.kind || 'chat');
  if (want === 'embedding') return kind === 'embedding';
  return kind === 'chat' || kind === 'text';
}

// Below this many members the head also admits the next tier down, so a
// catalog with one frontier model still spreads over the strong ones beside it.
export const HEAD_MIN = 3;
// A pair that has shown it fails this often has not earned a share of turns.
const HEAD_MIN_SUCCESS = 0.6;

// Which candidates take turns at the head of auto's chain, and in what order.
//
// The score alone made the head a winner-takes-all: rotation covered only the
// pairs within one point of the leader, and the leader's lead grows by itself
// -- the pair that gets the traffic is the only one gathering success-rate and
// latency history, worth up to +20, while an untried one of the same tier sits
// at 0. A healthy favourite therefore led every request until it ran out of
// quota, and the catalog's other good models were never asked.
//
// Now the head is every candidate that is as good as the leader where it counts
// and can answer right now:
//   * same floor (a tool turn is still never led by a small model),
//   * servable now: reachable, circuit closed, pair not sidelined, inside quota,
//   * not proven bad: success rate unknown or at least HEAD_MIN_SUCCESS, and for
//     a tool turn, no recent tool-loop failure,
//   * free when the leader is free, so sharing never moves a free turn to paid,
//   * the best quality tier among those (plus the next tier when that leaves
//     fewer than HEAD_MIN).
// Its members take turns by fair use: the one that has had the smallest share
// of its day goes first (usageShare: spent rpm/rpd for a metered pair, request
// count for an unmetered one), with the rotation pointer breaking ties. That is
// quota round-robin -- every good model is used, and a metered one with a small
// budget gets fewer turns than one with a large budget instead of 429ing on its
// turn. Deterministic (hard invariant 14): usage is observed state, no dice.
//
// When nothing qualifies (everything degraded), the old rule applies: rotate
// the pairs within a point of the top score.
function fairHead(scored, o, stable) {
  const lead = scored[0];
  const pid = (c) => c.provider.provider_id;
  const eligible = scored.filter((x) => {
    if (x.floor !== lead.floor) return false;
    if (isFreeModel(lead.c.model) && !isFreeModel(x.c.model)) return false;
    if (!canServeNow(x.c, o)) return false;
    const rate = successRate(pid(x.c), x.c.model.model_id);
    if (rate !== null && rate < HEAD_MIN_SUCCESS) return false;
    if (o.needTools && toolDemotion(pid(x.c), x.c.model.model_id) > 0) return false;
    return true;
  });
  if (!eligible.length) {
    const top = scored.filter((x) => x.floor === lead.floor && x.score >= lead.score - 1).map((x) => x.c);
    return stable ? top : rotate(top);
  }
  const rank = (x) => TIERS.indexOf(tierOf(x.c.model));
  const best = Math.min(...eligible.map(rank));
  let members = eligible.filter((x) => rank(x) === best);
  if (members.length < HEAD_MIN) members = eligible.filter((x) => rank(x) <= best + 1);
  // Score order first, so the pointer and the tiebreak are reproducible.
  let list = members.map((x) => x.c);
  if (!stable) list = rotate(list);
  const sorted = list
    .map((c, i) => {
      const agg = aggregateLearnedQuota(pid(c), c.model.key || c.model.model_id);
      return {
        c, i,
        u: usageShare(pid(c), c.model.model_id, c.model, keyCount(c, o.providerKeys)),
        // ...and how loaded it is this second: between two equally-used pairs,
        // the one not currently answering is the better next assignment. Same
        // fair order, without stacking a burst on one member.
        load: inFlight(pid(c), c.model.model_id),
        // Use-it-or-lose-it: among equally used candidates, the one whose
        // quota resets soonest goes first. Unknown reset sorts last.
        reset: agg && agg.nextReset ? agg.nextReset : Infinity
      };
    })
    .sort((a, b) => (a.u - b.u) || (a.load - b.load) || (a.reset - b.reset) || (a.i - b.i))
    .map((x) => x.c);
  // One model key at a time: a second provider serving the SAME model is a
  // failover copy, not a second choice. Before the head takes a copy it takes
  // every distinct model it can, so ten keys of one model cannot crowd out the
  // four other models in the same band. The copies keep their fair order
  // among themselves behind the first of their key.
  return distinctKeysFirst(sorted);
}

// Reorders so the first occurrence of each model key comes before any repeat
// of an earlier one, preserving the order within both groups. Deterministic:
// same input, same output.
export function distinctKeysFirst(list) {
  const seen = new Set();
  const firsts = [];
  const repeats = [];
  for (const c of list) {
    const k = (c.model && (c.model.key || c.model.model_id)) || '';
    if (seen.has(k)) repeats.push(c);
    else { seen.add(k); firsts.push(c); }
  }
  return firsts.concat(repeats);
}

// Round-robin the candidate list across services: round 0 is each service's
// best model, round 1 its second, and so on. Services appear in the order
// their best candidate ranked, so the strongest service still leads.
//
// Without this the list is ordered on score alone, and the tiebreak is
// alphabetical by provider_id -- which CLUSTERS one service's models together.
// A service carrying five well-ranked models can then fill the whole attempt
// budget on its own, and a single account-level refusal (a dead key, an empty
// balance) burns every attempt on the same dead account while other services
// that would have answered are never reached.
//
// Deterministic (hard invariant 14): same list in, same list out.
function spreadByProvider(list) {
  if (list.length < 3) return list;
  const buckets = new Map();
  for (const c of list) {
    const pid = c.provider.provider_id;
    let b = buckets.get(pid);
    if (!b) { b = []; buckets.set(pid, b); }
    b.push(c);
  }
  if (buckets.size < 2) return list;
  const out = [];
  for (let round = 0; out.length < list.length; round++) {
    let added = false;
    for (const b of buckets.values()) {
      if (round >= b.length) continue;
      out.push(b[round]);
      added = true;
    }
    if (!added) break;
  }
  return out;
}

export function resolve(index, requested, opts = {}) {
  const name = String(requested || '').trim();
  if (!name) throw new NoRouteError(requested);
  // The retired dynamic names are refused outright, even when a catalog
  // provider happens to carry a model actually spelled that way: `prism` is
  // the one dynamic name, and `auto` answering from some provider's literal
  // model row would resurrect the entry point that was removed.
  if (isRetiredDynamicName(name)) throw new NoRouteError(requested);

  let candidates = null;
  let autoTrace = null;
  let via = '';
  // An alias whose strategy names an order is an instruction, not a ranking:
  // spreadByProvider must not reshuffle it.
  let explicitOrder = false;

  let profile = null;
  let taggedSet = null;
  const named = autoProfile(name);
  if (named) {
    // `prism` is the fusion entry point: the task profile says what the work
    // needs (coding weights for a tool loop, reasoning weights when reasoning
    // was asked for), and the inferred band says how much model it deserves.
    // A profile is never named by the client (`prism:coding` does not exist);
    // `opts.profile` is the server-side knob an internal caller may set when
    // it already knows the work — it weighs the ranking without narrowing it
    // to a band.
    const chosen = typeof opts.profile === 'string' && Object.prototype.hasOwnProperty.call(PROFILES, opts.profile)
      ? opts.profile : null;
    const bare = !chosen;
    profile = chosen || inferProfile(opts);
    // A strict account (a hosted customer) is gated by its plan's bands. The
    // requested band is clamped DOWN to the strongest band it may use, and no
    // later fallback may widen that.
    const strict = !!opts.strictBands && Array.isArray(opts.allowedBands) && opts.allowedBands.length > 0;
    const range = strict ? opts.allowedBands : null;
    // An own-only install resolves prism through the tags, so it earns a band
    // from the same effort/size inference a plain request would use. A strict
    // account is always banded: a request must never come out unbanded and
    // slip past the gate. A band is never taken from the model name.
    let band = (PROFILES[profile] && PROFILES[profile].tierOnly) ||
      (!chosen || opts.ownOnly || strict ? inferBand(opts) : null);
    if (band && strict) band = clampBand(band, range);
    // The operator's own models, tagged for this band, lead the pool: prism
    // connects tag-wise to My models, and only through them to providers.
    // Their chains keep their written order and fail over inside themselves;
    // the catalog's band ranking follows behind as the safety net, so a band
    // whose tagged models cannot answer right now still answers.
    const tagged = band ? taggedBandCandidates(index, band, Object.assign({}, opts, { allowedBands: range })) : [];
    let ranked;
    if (opts.ownOnly) {
      // prism_own_only: the tags are the whole pool. The catalog's safety net
      // is skipped entirely — an empty tagged pool is a 404 that says so, not
      // a quiet answer from a model the operator never mapped.
      ranked = [];
      if (!tagged.length) {
        throw new NoRouteError(requested,
          'no model tagged for the "' + band + '" band can answer right now — prism serves your own models only');
      }
    } else if (band) {
      // Try the requested (or clamped) band, then only WEAKER ALLOWED bands.
      // A strict account never falls back to the whole catalog: that fallback
      // is exactly how a plan gate leaks.
      ranked = [];
      for (const b of bandsToTry(band, range)) {
        ranked = rankAuto(index, Object.assign({}, opts, { tierOnly: b, allowedBands: range }), profile);
        if (ranked.length) break;
      }
      // A band with nothing servable in it must not 404 a request bare auto
      // could answer from the whole pool -- but only when the caller is not
      // plan-gated. For a strict account, an empty allowed range is the answer.
      if (!ranked.length && !strict) ranked = rankAuto(index, opts, profile);
      else if (bare && !strict) {
        // The inferred band is a preference about spending, not a cage: the
        // whole pool follows it as a failover tail, so a thin band -- or the
        // one model in it having a bad minute -- degrades to the next best
        // direct model instead of ending the request at the band's edge.
        const seen = new Set(ranked);
        for (const c of rankAuto(index, opts, profile)) {
          if (seen.has(c)) continue;
          seen.add(c);
          ranked.push(c);
        }
      }
    } else {
      ranked = rankAuto(index, opts, profile);
    }
    autoTrace = (ranked && ranked.trace) || null;
    const seenCand = new Set();
    candidates = [];
    for (const c of tagged.concat(ranked)) {
      if (seenCand.has(c)) continue;
      // The tagged layer is a routing preference, not an access grant: a chain
      // can point at any model, so the plan filter is re-applied to everything
      // that came out of it.
      if (strict && !bandAllowedModel(c.model, range)) continue;
      seenCand.add(c);
      candidates.push(c);
    }
    taggedSet = new Set(tagged);
    via = 'auto';
    // A strict account with nothing left in its allowed range: if the free
    // pool reserve is what emptied it, say 429 rather than a bare 404.
    if (strict && !candidates.length && opts.freeReservePct != null) {
      // Only if the reserve is what emptied the range: without it there would
      // have been a free candidate. Otherwise this is an ordinary no-route.
      const unreserved = rankAuto(index, Object.assign({}, opts, { tierOnly: band, freeReservePct: undefined }), profile);
      if (unreserved.length) {
        const e = new NoRouteError(requested, 'free capacity is fully reserved right now');
        e.status = 429;
        e.code = 'free_capacity_exhausted';
        const next = new Date(clockNow());
        next.setUTCHours(24, 0, 0, 0);
        e.retryAfter = Math.max(1, Math.ceil((next.getTime() - clockNow()) / 1000));
        throw e;
      }
    }
  }

  const alias = !candidates && index.aliases.get(name);
  if (alias) {
    candidates = capableFirst(matchPatterns(index, alias.match), opts);
    via = 'alias:' + alias.alias;
    candidates = applyStrategy(candidates, alias.strategy, opts, alias.weights);
    explicitOrder = isOrdered(alias.strategy);
  }
  if (!candidates || !candidates.length) {
    const exact = index.byModelId.get(name);
    if (exact && exact.length) { candidates = exact.slice(); via = 'model_id'; }
  }
  if (!candidates || !candidates.length) {
    const keyed = index.byKey.get(normalizeModelKey(name));
    if (keyed && keyed.length) { candidates = keyed.slice(); via = 'model_key'; }
  }
  // A named model carried by several services keeps the catalog's order --
  // the control plane's preference -- unless one of them has shown itself to
  // be much slower to the first byte than the fastest; that one goes to the
  // back. Gentle on purpose: a wobble does not reorder, and a service never
  // seen stays where the catalog put it.
  if (candidates && candidates.length > 1 && (via === 'model_id' || via === 'model_key')) candidates = demoteSlow(candidates);
  if ((!candidates || !candidates.length) && name.includes('*')) {
    const wild = matchWildcard(index, name);
    if (wild.length) { candidates = wild; via = 'wildcard'; }
  }
  // A match is only a match if something behind it can actually be reached.
  // `gpt-4o` resolving to a provider the installer never keyed is WORSE than
  // no match at all: an unmatched name falls through to the fallback and gets
  // served, while this one used to dead-end at "no provider key configured".
  // So drop the unreachable ones and let the chain continue -- in every order
  // except an alias's (see below), because a service with no credential can
  // never answer no matter which position it holds: leaving it in the chain
  // only spends an attempt, delays the answer and hides the pair that could
  // have served.
  //
  // They are kept when NOTHING is reachable: then the failure has to name the
  // service that needs a key, which is far more useful than a bare 404.
  //
  // An alias is the exception: its chain is the operator's written list, and
  // failover for a mapped name happens INSIDE that list, in the written
  // order. Filtering it down to the currently-reachable subset would break
  // the promise twice over — a single reachable provider that then refuses
  // at request time (a 400 "model not supported", a window that closed
  // between resolve and the call) would end the request with the rest of
  // the chain never tried, even though their parked/off/no-key states may
  // already have moved on. So the whole chain reaches execute(), which
  // records each refusal as an attempt and moves to the next provider
  // mapped to the same name. Those local refusals cost no upstream call.
  if (candidates && candidates.length && opts.providerKeys && !String(via || '').startsWith('alias:')) {
    const reachable = candidates.filter((c) => isReachable(c, opts.providerKeys));
    if (!reachable.length) {
      if (opts.fallbackAlias) {
        candidates = null;
        via = '';
      }
    } else {
      candidates = reachable;
    }
  }

  // A mapped name is a promise about which backends stand behind it. Answering
  // a request that asked for `deepseek-v4.1` with some unrelated model is not
  // a fallback, it is a quiet substitution: the answer is real and the name on
  // it is not. So a chain that cannot be placed FAILS and says which service
  // it is waiting on instead of borrowing a model nobody mapped.
  //
  // Enforced in inference.js (`o.chainOnly`), where the requested name is
  // known -- NOT here: reaching this branch is also how `auto` degrades when
  // its own ranking comes up empty, and that check cannot tell the two apart.
  // A mapped name is a promise about which backends stand behind it. Answering
  // a request that asked for `deepseek-v4.1` with some unrelated catalog model
  // is not a fallback, it is a quiet substitution: the answer is real and the
  // name on it is not. So a chain that nothing can serve FAILS and names the
  // service it is waiting on, rather than borrowing a model nobody mapped.
  // Implemented where the chain runs out (inference.js, `o.chainOnly`), NOT
  // here: reaching this branch is also how `auto` degrades when its ranking
  // comes up empty, and that check has no idea which name was asked for.
  if ((!candidates || !candidates.length) && opts.fallbackAlias) {
    // The fallback may name an alias, or simply say `auto`. The second form is
    // what makes an agent work on nothing but a base URL and a key: Claude
    // Code asks for `claude-sonnet-4-5`, Cursor asks for `gpt-4o`, and this
    // catalog carries neither -- without a fallback every such request 404s and
    // the gateway looks broken when it is merely being literal.
    const fbProfile = autoProfile(opts.fallbackAlias);
    if (fbProfile) {
      profile = inferProfile(opts);
      candidates = rankAuto(index, opts, profile);
      via = 'fallback:auto';
    } else {
      const fb = index.aliases.get(opts.fallbackAlias);
      if (fb) {
        const wild = applyStrategy(capableFirst(matchPatterns(index, fb.match), opts), fb.strategy, opts, fb.weights);
        if (wild.length) {
          candidates = wild;
          via = 'fallback:' + fb.alias;
          explicitOrder = isOrdered(fb.strategy);
        }
      }
    }
  }
  if (!candidates || !candidates.length) {
    // The mapped name exists but nothing behind it can be reached. Name the
    // services: "no route" sends the operator looking for a typo, when the
    // problem is a missing or dead key.
    const known = (index.aliases.get(name) || {}).match || '';
    const behind = [...new Set(String(known).split(',').map((p) => p.trim().split('/')[0]).filter(Boolean))];
    const e = new NoRouteError(name);
    if (behind.length) {
      e.message = 'model "' + name + '" maps to ' + behind.join(' and ') + ', and none of them can take a request right now — add or replace a key under Services';
      e.code = 'chain_unreachable';
    }
    throw e;
  }

  const filtered = applyCapabilityFilter(candidates, opts);
  if (!filtered.length) {
    const e = new NoRouteError(name);
    e.message = 'model "' + name + '" resolved, but no candidate supports the requested capabilities';
    e.code = 'capability_unavailable';
    throw e;
  }

  // Candidates the gateway has reason to distrust right now -- an open
  // circuit, a pair that keeps 500ing, a key budget the catalog says is spent
  // -- go to the back rather than being dropped: if every candidate is sick,
  // the request should still be attempted against the least-bad one instead
  // of failing before it starts.
  const healthy = [];
  const sick = [];
  for (const c of filtered) {
    const pid = c.provider.provider_id;
    const ok = circuitAllows(pid) && modelAllows(pid, c.model.model_id) &&
      quotaAllows(pid, c.model.model_id, c.model, keyCount(c, opts.providerKeys));
    (ok ? healthy : sick).push(c);
  }

  let ordered = explicitOrder
    ? healthy.concat(sick)
    : spreadByProvider(healthy).concat(spreadByProvider(sick));

  // Session affinity (src/lib/affinity.js): the pair that took this session
  // leads it again while it is healthy, reachable and still a fit for the
  // request. An `ordered` alias is the installer's own chain and keeps it.
  let sticky = false;
  const pin = opts.sticky && !explicitOrder && healthy.find((c) =>
    c.provider.provider_id === opts.sticky.provider_id && c.model.model_id === opts.sticky.model_id);
  if (pin && keepsSession(pin, opts)) {
    ordered = [pin].concat(ordered.filter((c) => c !== pin));
    sticky = true;
  }
  // How many of the final candidates came from the operator's tagged My
  // models. The executor uses it to size the attempt budget: failover has
  // to be able to walk one whole tagged chain and still reach the next
  // tagged model behind it (see inference.js).
  const taggedCount = taggedSet ? ordered.filter((c) => taggedSet.has(c)).length : 0;
  return { via, profile, candidates: ordered, sticky, taggedCount, trace: autoTrace };
}

function keepsSession(c, opts) {
  const pid = c.provider.provider_id;
  if (opts.providerKeys && !isReachable(c, opts.providerKeys)) return false;
  // A pinned session never outranks a plan gate: a band the account may not
  // use today (an upgrade that lapsed) is not restored by stickiness.
  if (opts.strictBands && !bandAllowedModel(c.model, opts.allowedBands)) return false;
  const rate = successRate(pid, c.model.model_id);
  if (rate !== null && rate < HEAD_MIN_SUCCESS) return false;
  // An empty answer on a tool round-trip is exactly how a model stalls an
  // agent: that pair loses the session instead of being handed the next turn.
  if (opts.needTools && toolDemotion(pid, c.model.model_id) > 0) return false;
  return true;
}

// An alias's strategy rotates over the candidates that can serve THIS request:
// rotating first and filtering after hands a vision turn the same image-capable
// model again and again whenever text-only ones sit between them in the cycle.
// An empty result keeps the full list, so the capability error still names it.
function capableFirst(list, opts) {
  const capable = list.filter((c) => meetsHardNeeds(c, opts));
  return capable.length ? capable : list;
}

// The operator's My models tagged for one band, resolved through their
// chains to provider/model pairs, in the order the routes were written.
// This is the middle of the prism pipeline: prism picks a band, the tag
// finds the operator's models for that band, and their chains find the
// providers. One model may carry several tags, so the same chain can lead
// two bands. Only reachable pairs survive when any can answer — a tagged
// model whose every backend is parked must not starve the band, the
// catalog ranking behind it still serves.
function taggedBandCandidates(index, band, opts) {
  const seen = new Set();
  const out = [];
  for (const alias of index.aliases.values()) {
    if (!alias || alias.source !== 'local') continue;
    if (!Array.isArray(alias.bands) || !alias.bands.includes(band)) continue;
    // The alias's own strategy applies here too: a My model written with
    // weights or a rotation gets the same turn-sharing on the tagged path it
    // would get as a direct alias, instead of a fixed written order.
    const chain = applyStrategy(capableFirst(matchPatterns(index, alias.match), opts), alias.strategy, opts, alias.weights);
    for (const c of chain) {
      if (seen.has(c)) continue;
      seen.add(c);
      out.push(c);
    }
  }
  if (out.length && opts && opts.providerKeys) {
    const reachable = out.filter((c) => isReachable(c, opts.providerKeys));
    if (reachable.length) return reachable;
  }
  // The tagged layer is a preference, never an access grant.
  if (opts && Array.isArray(opts.allowedBands) && opts.allowedBands.length) {
    return out.filter((c) => bandAllowedModel(c.model, opts.allowedBands));
  }
  return out;
}

// Only requires what the request actually needs. A tools-capable model is not
// preferred for a plain chat request -- that would waste the free-tier models
// that are the whole point of the catalog.
//
// Context fit is the one soft requirement: a prompt that exceeds a model's
// window is the single most common silent failure in agent use (a 400/413 on
// turn forty, which is the caller's fault as far as the failover policy can
// tell). Candidates that cannot hold the prompt are dropped when any candidate
// can; when none can, the largest windows are kept and the upstream gets to
// say so itself, rather than this gateway inventing a 404.
export const CONTEXT_FIT = 0.9;

function applyCapabilityFilter(candidates, opts) {
  const base = candidates.filter((c) => {
    if (!kindAllows(c, opts)) return false;
    if (opts.needTools && !c.model.tools) return false;
    if (opts.needVision && !c.model.vision) return false;
    if (opts.freeOnly && !isFreeModel(c.model)) return false;
    return true;
  });
  const need = Number(opts.promptTokens) || 0;
  if (!need || !base.length) return base;
  const fits = base.filter((c) => {
    const ctx = Number(c.model.context_window) || 0;
    return !ctx || need <= ctx * CONTEXT_FIT;
  });
  if (fits.length) return fits;
  return base.slice().sort((a, b) => (Number(b.model.context_window) || 0) - (Number(a.model.context_window) || 0));
}

// Slower than twice the fastest observed AND more than a second behind it:
// both, so a 40 ms pair does not demote an 90 ms one, and a 3 s pair does not
// survive next to a 500 ms one.
export function demoteSlow(candidates) {
  const lat = candidates.map((c) => latencyOf(c.provider.provider_id, c.model.model_id));
  const seen = lat.filter((l) => l > 0);
  if (seen.length < 2) return candidates;
  const fastest = Math.min(...seen);
  const slow = (l) => l > 0 && l > fastest * 2 && l > fastest + 1000;
  if (!lat.some(slow)) return candidates;
  return candidates.filter((c, i) => !slow(lat[i])).concat(candidates.filter((c, i) => slow(lat[i])));
}

// `ordered` is the name; `first` is what the same strategy was called before
// an alias could list several patterns, and stored rows still say it.
export function isOrdered(strategy) {
  return strategy === 'ordered' || strategy === 'first';
}

function applyStrategy(candidates, strategy, opts, weights) {
  const list = candidates.slice();
  if (!list.length) return list;
  if (isOrdered(strategy)) return list;
  // How much of this name's traffic each backend should take, as an expansion
  // of the list. A pair with no number keeps the neutral share of one, and a
  // chain where nobody wrote a number expands exactly as it was before weights
  // existed -- one entry per candidate, plain rotation, byte-for-byte the same
  // order. The expansion happens BEFORE the rotation pointer, which is what
  // makes it a share of the turns rather than a cosmetic repeat: over a cycle
  // of four entries, alpha appearing twice is alpha leading two requests in
  // four instead of one in three.
  const spread = weightSpread(list, weights);
  if (strategy === 'lowest_latency') {
    // Observed time-to-first-byte, fastest first. A pair never seen sorts as
    // zero -- ahead of everything measured -- so each candidate is sampled
    // once before the ordering settles; without that, the first pair to
    // answer would be the only pair ever asked. Weights do not apply: this
    // strategy's whole instruction is the measured order.
    return list
      .map((c, i) => ({ c, i, lat: latencyOf(c.provider.provider_id, c.model.model_id) }))
      .sort((a, b) => (a.lat - b.lat) || (a.i - b.i))
      .map((x) => x.c);
  }
  // quota_aware: a backend whose declared rpm/rpd is spent simply is not tried
  // -- no attempt of the request's budget is spent proving a 429 that the
  // numbers already announced. Every candidate having spent its budget keeps
  // the full order, because then the upstream should still get to refuse the
  // request rather than this gateway 404ing a model that exists.
  if (strategy === 'quota_aware') {
    const fresh = list.filter((c) => quotaAllows(c.provider.provider_id, c.model.model_id, c.model, keyCount(c, opts && opts.providerKeys)));
    return rotateByHeadroom(fresh.length ? fresh : list, opts, spread);
  }
  return rotateByHeadroom(list, opts, spread); // round_robin (default)
}

// Pair key -> weight, for the pairs the operator actually gave a number. null
// when every pair is at the neutral weight, which lets the plain rotation run
// untouched.
function weightSpread(list, weights) {
  let any = false;
  const out = new Map();
  for (const c of list) {
    const pair = c.provider.provider_id + '/' + c.model.model_id;
    const raw = weights ? weights[pair] : undefined;
    const n = raw === undefined ? 1 : Number(raw);
    const w = Number.isFinite(n) ? Math.max(1, Math.min(20, Math.round(n))) : 1;
    out.set(pair, w);
    if (w !== 1) any = true;
  }
  return any ? out : null;
}

// A pair with weight 2 listed twice, so the rotation below hands it twice the
// turns. The repeats are INTERLEAVED -- one pass over the chain adds the first
// turn of every pair, the second pass the extra turn of the weighted ones --
// because the rotation pointer only ever moves one step at a time. Stacking a
// pair's copies together would mean the pointer sits inside that block for as
// many steps as its weight, and the backend would lead every request of the
// cycle instead of its share of them.
function spreadInstances(list, spread) {
  if (!spread) return list;
  const copies = list.map((c) => spread.get(c.provider.provider_id + '/' + c.model.model_id) || 1);
  const passes = Math.max.apply(null, copies);
  const out = [];
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < list.length; i++) {
      if (copies[i] > pass) out.push(list[i]);
    }
  }
  return out;
}

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const c of list) {
    if (seen.has(c)) continue;
    seen.add(c);
    out.push(c);
  }
  return out;
}

// Rotates by a per-candidate-set pointer so successive requests to the same
// alias spread across providers instead of hammering the first one.
//
// Keyed by the candidate list's signature, which changes whenever a catalog
// poll moves a model in or out of an alias. A long-lived Node process would
// otherwise keep one entry per list shape it has ever seen, so the map is
// bounded: the oldest signature is evicted once it grows past the cap. An
// evicted pointer restarts its rotation at zero -- a slightly uneven spread for
// one alias, which is the price of not growing without limit.
const POINTER_CAP = 512;
const pointers = new Map();
// Test seam: the rotation pointers are process state like every cache here,
// and a test that seeds an exact order must start from an empty map.
export function resetPointers() { pointers.clear(); }
function rotate(list) {
  if (list.length < 2) return list;
  const sig = list.map((c) => c.provider.provider_id + '/' + c.model.model_id).join(',');
  const at = (pointers.get(sig) || 0) % list.length;
  if (pointers.has(sig)) pointers.delete(sig);
  else if (pointers.size >= POINTER_CAP) pointers.delete(pointers.keys().next().value);
  pointers.set(sig, at + 1);
  return list.slice(at).concat(list.slice(0, at));
}

// The pointer above spreads turns evenly with no notion of quota at all, so
// an alias covering both a metered frontier model and an unlimited one hands
// them the same number of turns -- and the metered one still hits its rpm/rpd
// ceiling first and 429s on its turn while its sibling's turns sat idle.
// Layering a stable sort by remaining headroom on top fixes that: a pair
// running low on its own budget sinks toward the back of the cycle instead of
// taking its regular turn, so its still-fresh siblings absorb more of the
// traffic before it, not after it fails. When nothing is metered, or nothing
// has been spent yet, every headroom reads 1 and the sort is a no-op -- this
// is exactly today's plain rotation in that case. Deterministic (hard
// invariant 14): headroom comes from observed request counts, not chance.
// A weighted list expands a pair over several entries, and the expansion is
// what the pointer rotates: over a cycle the pair and a sibling lead in
// proportion to their numbers. The headroom sort below is stable in the sense
// that matters -- equal headroom keeps the order the pointer produced, index by
// index -- and the pair's later entries are then collapsed, so one backend is
// listed once, in the position its turn won.
function rotateByHeadroom(list, opts, spread) {
  // A weighted chain is the operator's own split, and the headroom sort below
  // is a different instruction: "whoever has the most budget left goes first".
  // Sorting after the weighted rotation would quietly overrule the numbers --
  // the pair with weight 3 sinks the moment it serves once, because its
  // declared budget is now less than full, and a pair that declares no budget
  // at all reads as full forever. So the weights own the order here, and the
  // budget conversation is left to quota_aware, which drops what is SPENT
  // instead of demoting what is merely used.
  if (spread) return dedupe(rotate(spreadInstances(list, spread)));
  const spun = rotate(list);
  if (spun.length < 2) return spun;
  return sortedByHeadroom(spun, opts);
}

function sortedByHeadroom(list, opts) {
  return list
    .map((c, i) => ({ c, i, h: quotaHeadroom(c.provider.provider_id, c.model.model_id, c.model, keyCount(c, opts && opts.providerKeys)) }))
    .sort((a, b) => (b.h - a.h) || (a.i - b.i))
    .map((x) => x.c);
}

// An alias may name several patterns, comma-separated, and that list IS the
// combo: with the `ordered` strategy the first pattern's matches are tried
// before the second's, and so on down -- a fallback chain the installer
// wrote by hand ("this model, then that one, then anything from kilo").
// With round_robin or lowest_latency the list is just a bigger match set.
// A pair matched by two patterns keeps its first position; later mentions
// are dropped rather than queued twice. Deterministic (hard invariant 14):
// catalog order within each pattern, pattern order across them.
export function splitPatterns(match) {
  return String(match || '').split(',').map((p) => p.trim()).filter(Boolean);
}

export function matchPatterns(index, match) {
  const patterns = splitPatterns(match);
  if (patterns.length <= 1) return matchWildcard(index, patterns[0] || '');
  const seen = new Set();
  const out = [];
  for (const pattern of patterns) {
    for (const c of matchWildcard(index, pattern)) {
      if (seen.has(c)) continue;
      seen.add(c);
      out.push(c);
    }
  }
  return out;
}

// `match` supports `*` (any run of characters) and a bare `provider/*` form.
export function matchWildcard(index, pattern) {
  if (!pattern) return [];
  // Fast path for the common exact spelling: a band or chain lists hundreds of
  // provider/model pairs, and scanning the whole catalog for each one turns
  // resolution into the hot spot. An exact id is a map lookup.
  if (String(pattern).indexOf('*') === -1) {
    const slash = String(pattern).indexOf('/');
    if (slash > 0) {
      const providerId = pattern.slice(0, slash);
      const modelId = pattern.slice(slash + 1);
      const hit = (index.byModelId.get(modelId) || []).filter((c) => c.provider.provider_id === providerId);
      if (hit.length) return hit;
    } else {
      const exact = index.byModelId.get(pattern);
      if (exact && exact.length) return exact;
    }
    // A miss falls through to the tolerant scan below: the id may be spelled
    // differently here than in the pattern.
  }
  const re = wildcardToRegExp(pattern);
  const out = [];
  for (const c of index.all) {
    const scoped = c.provider.provider_id + '/' + c.model.model_id;
    if (re.test(c.model.model_id) || re.test(scoped) || re.test(c.model.key || '')) out.push(c);
  }
  return out;
}

export function wildcardToRegExp(pattern) {
  const escaped = String(pattern).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp('^' + escaped + '$', 'i');
}

export function providerHealth(providerId) {
  return providerState(providerId);
}

function push(map, key, value) {
  if (!key) return;
  const list = map.get(key);
  if (list) list.push(value); else map.set(key, [value]);
}

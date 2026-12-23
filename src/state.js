// Routing state: circuit-breaker verdicts, key-pool pointers, and what the
// gateway has observed about each (provider, model) pair.
//
// Lives in memory and is read/written on every routing decision; storage sees
// it only on a periodic flush (hard invariant 13). Losing it on an isolate
// recycle is survivable -- a cold gateway starts optimistic and re-learns which
// provider is sick within a request or two -- but on Workers an isolate is
// recycled every few minutes, so "re-learn" would mean five wasted requests per
// sick provider per recycle. Hence serialize()/hydrate() below: the flush is
// cheap, and a warm start skips the re-learning entirely.
import { clockNow } from "./lib/clock.js";
import { resetAffinity } from './lib/affinity.js';
const providers = new Map();

// Set whenever a verdict changes, cleared by the flush. A request that only
// read state (a plain success on a healthy provider still bumps counters, so
// nearly every request dirties it) is what the flush cadence is for.
let dirty = false;

export const CIRCUIT = { CLOSED: 'CLOSED', OPEN: 'OPEN', HALF_OPEN: 'HALF-OPEN' };

// Opened after this many consecutive 5xx / transport failures.
export const FAIL_THRESHOLD = 5;
// First open window. Doubles on every consecutive re-open (a provider that is
// hard down for an hour should not be re-tried every minute) and is capped so a
// recovered provider is never sat out for longer than this.
export const OPEN_MS = 60 * 1000;
export const OPEN_MAX_MS = 30 * 60 * 1000;
// One probe at a time while HALF-OPEN. Without this, the instant a cooldown
// expires every concurrent request lands on the still-sick provider at once,
// which re-opens the circuit AND costs every one of those callers an attempt.
export const PROBE_MS = 30 * 1000;
// The slot a probe holds must outlast the probe itself. A user-request probe can
// run for FIRST_BYTE_TIMEOUT_MS (60 s); a PROBE_MS-shaped claim would be
// re-admitted while the first probe is still waiting, which is the pile-on the
// slot exists to prevent. Background probes are shorter and fall inside this.
export const PROBE_HOLD_MS = 90 * 1000;

// A 429 parks the one key that earned it, not the whole provider (invariant 8).
// The provider's own Retry-After wins over this default when it sends one.
export const KEY_COOLDOWN_MS = 60 * 1000;
export const KEY_COOLDOWN_MAX_MS = 60 * 60 * 1000;
// A dead credential is parked far longer than a rate-limited one: a 401 will
// still be a 401 in sixty seconds, and re-presenting it every minute just
// burns attempts that a working key in the pool could have used.
export const BAD_KEY_COOLDOWN_MS = 15 * 60 * 1000;
// ...and after this many consecutive rejections it is not parked any more, it is
// switched off. One 403 can be a propagation hiccup on a key that was minted
// seconds ago; the second one, after the grace window, is a rejected
// credential. The switch is persisted to the provider's key row (see
// drainPendingDisables), so a banned account stops costing an attempt from
// every third request, and it stays off until the installer turns it back on.
export const BAD_KEY_DISABLE_AFTER = 2;
// ...but two rejections inside this window are one incident, not two. A pool
// with a single key hands that key straight back once it is parked (there is
// nothing else to hand back), so without a gap the second strike would land on
// the very next request, and a propagation hiccup on a freshly minted key would
// switch it off within seconds of being pasted in.
export const BAD_KEY_STRIKE_GAP_MS = 60 * 1000;

// One model on a healthy provider can be broken (deprecated upstream, a bad
// deployment, a 502 minute) while its twenty siblings answer fine. The PAIR
// gets a cooldown of its own, so `auto` stops landing on it without taking
// the whole provider offline. One failure is enough: resolve() sends a
// benched pair to the back of the candidate order rather than dropping it,
// and within the failing request itself the executor re-queues the pair
// last, so the bench costs a sick pair nothing but its place at the front.
// The window doubles on every consecutive benching failure (a pair that
// keeps 404ing is not pinged by a user request every five minutes forever),
// and the active probe re-asks a repeat-offender pair just before its bench
// expires, so a pair that recovered is back in service without a caller
// paying for the discovery.
export const MODEL_OPEN_MS = 5 * 60 * 1000;
export const MODEL_OPEN_MAX_MS = 60 * 60 * 1000;

function modelOpenWindow(failCount) {
  return Math.min(MODEL_OPEN_MAX_MS, MODEL_OPEN_MS * Math.pow(2, Math.max(0, (failCount | 0) - 1)));
}

// How long a model PAIR stays demoted for tool traffic after a failed tool
// round-trip, and how far down the `auto` ranking it drops. The demotion is
// a ranking penalty rather than an exclusion: if every candidate has been
// demoted, the least-bad one should still take the request. It is per pair,
// not per provider: a model that cannot carry an agent loop says nothing
// about its siblings, and penalising the whole service bench twenty working
// models because one flubbed a tool call.
export const TOOL_DEMOTION_MS = 10 * 60 * 1000;
export const TOOL_DEMOTION_PENALTY = 80;

// How long a pair stays marked as "answers tool calls only". Learned from the
// provider's own refusal ("the toolcall model requires a non-empty 'tools'
// array"), not from the catalog: catalogs lie about this, and the same pair
// that 400s a plain chat answers a tool round-trip perfectly. Six hours,
// refreshed by every repeat of the error -- long enough that a tools-free
// caller never walks into it twice in a session, short enough that a provider
// which fixes its endpoint is retried the same day.
export const TOOLS_ONLY_MS = 6 * 60 * 60 * 1000;

// Observed-quality smoothing. 0.3 weights the last ~5 observations most, which
// is what a free-tier provider that flips between fine and flaky needs: slow
// enough not to swing on one blip, fast enough to notice a change within a
// handful of requests.
export const EWMA_ALPHA = 0.3;
// Below this many observations the success rate is not trusted for ranking.
export const MIN_SAMPLES = 3;

/* ---------- smooth signals ---------- */

// A failure is not a step function. The circuit breaker and the pair bench are
// binary on purpose -- they protect the caller and must act on one proof.
// RANKING answers a different question: "how much less do I want this pair
// right now" is a quantity that should fade, not snap. So every failure also
// leaves a decaying shadow the score reads:
//
//   pressure = 0.5 ^ (age / half-life)
//
// 1.0 at the failure, 0.5 three minutes later, effectively 0 after ten. Long
// enough that a pair which keeps failing never climbs back to the head between
// failures; short enough to be about *right now*; smooth enough that one blip
// against a long clean run costs a fraction of a slot instead of the whole
// head, and a recovered pair walks back up instead of teleporting.
//
// A rate limit (429/402) is a second, shorter shadow: it says "no budget left
// in this window", which is true for a minute, not three. Kept apart on
// purpose -- a rate limit is not the model's fault, and letting it share the
// failure shadow would keep a perfectly good free model demoted long after its
// window rolled over.
export const FAIL_SHADOW_HALF_MS = 3 * 60 * 1000;
export const RATE_SHADOW_HALF_MS = 45 * 1000;
// How long an assignment keeps counting toward a pair's in-flight weight, and
// the time constant it decays with. This is the anti-herd signal: twenty
// requests that resolve in the same millisecond all read the same usage
// counters, so without it they all pick the same head member and the other
// candidates sit idle while that one queue builds. A decaying "recently
// assigned" pulse needs no decrement, so a cancelled hedge or a killed runtime
// cannot leak it into a permanently-loaded pair.
export const INFLIGHT_TAU_MS = 12 * 1000;
export const INFLIGHT_WINDOW_MS = 6 * INFLIGHT_TAU_MS;

export function providerState(providerId) {
  let s = providers.get(providerId);
  if (!s) {
    s = {
      provider_id: providerId,
      circuit: CIRCUIT.CLOSED,
      failCount: 0,
      successCount: 0,
      // Consecutive opens without an intervening success; sets the window.
      opens: 0,
      openedAt: 0,
      cooldownUntil: 0,
      // While HALF-OPEN: the one in-flight probe holds the slot until this.
      probeUntil: 0,
      lastError: '',
      pointer: 0,
      keys: new Map(),   // key_index -> { cooldownUntil, failCount, dead }
      models: new Map()  // model_id  -> per-pair health, see modelState()
    };
    providers.set(providerId, s);
  }
  return s;
}

export function modelState(providerId, modelId) {
  const p = providerState(providerId);
  let m = p.models.get(modelId);
  if (!m) {
    m = {
      failCount: 0,        // consecutive benching failures on this pair
      cooldownUntil: 0,    // pair-level circuit
      samples: 0,          // observations feeding the EWMAs
      successRate: 1,      // EWMA of 1 (served) / 0 (failed)
      latencyMs: 0,        // EWMA of time-to-first-meaningful-byte, 0 = unknown
      latencyVar: 0,       // EWMA of the squared error of latencyMs (variance)
      throughput: 0,       // EWMA of generation speed in tokens/sec, 0 = unknown
      // Smooth penalties: when this pair last failed hard, when it last hit a
      // rate limit, and the recent request timestamps that make the in-flight
      // weight. All three are advisory -- the circuit breaker is what decides.
      lastFailAt: 0,
      lastRateAt: 0,
      recent: [],
      // Quota accounting against the catalog's per-key rpm/rpd, so a key's
      // budget is skipped BEFORE it costs a 429, not after.
      minuteAt: 0, minuteCount: 0,
      dayAt: 0, dayCount: 0,
      // Tool-loop health: a pair can serve plain chat all day and still be
      // unable to carry an agent loop (Gemini rejects a tool history without
      // its thought signatures; some keyless proxies return an empty stream
      // for one). Tracked separately from the circuit because the provider
      // itself is healthy -- this model just cannot sustain that traffic.
      toolFails: 0,
      toolFailsUntil: 0,
      // ...and the opposite shape: a pair that ONLY answers when the request
      // carries tools (seen live: an upstream whose "toolcall model" rejects
      // every plain chat with a 400). Learned from the provider's own words,
      // because no catalog field says it and the pair is genuinely useful for
      // the traffic it accepts.
      toolsOnlyUntil: 0,
      toolsOnlyHits: 0
    };
    p.models.set(modelId, m);
  }
  return m;
}

// Per-key records live under a stable key REF: the credential's row id
// (a `pk_…` string from provider_keys_pool) when the pool has ids, or its
// numeric position for legacy/unit-test callers. Keying by id is what lets a
// credential keep its cooldown, strikes and daily counters when a sibling is
// added or removed from the pool.
export function keyState(providerId, index) {
  const p = providerState(providerId);
  let k = p.keys.get(index);
  if (!k) {
    k = {
      cooldownUntil: 0, failCount: 0, dead: false, deadCount: 0, disabled: false, lastBadAt: 0,
      // Per-key quota counters, in the same windows the pair-level ones use.
      // The pair counters answer "is this model's whole budget gone"; these
      // answer "is THIS credential's share gone", which is what lets the pool
      // rotate onto the fresh account before the spent one costs a 429.
      minuteAt: 0, minuteCount: 0,
      dayAt: 0, dayCount: 0
    };
    p.keys.set(index, k);
  }
  return k;
}

// The ids of the provider's current pool, as last applied by applyKeyPools.
// Empty when the pool was handed in without ids (legacy positional mode).
const providerKeyIds = new Map();

export function setProviderKeyIds(providerId, ids) {
  if (Array.isArray(ids) && ids.length) providerKeyIds.set(providerId, ids.slice());
  else providerKeyIds.delete(providerId);
}

export function providerKeyIdsOf(providerId) {
  return providerKeyIds.get(providerId) || null;
}

// Drops verdicts for credentials that are no longer in the pool, keeping every
// surviving key's state. When the pool moves from positional refs to ids (an
// isolate that hydrated old routing_state and now reads the new table), the
// numeric entries describe positions, not credentials, so they are dropped
// too -- storage remains the authority on the off-switches and re-applies them.
export function pruneKeyRefs(providerId, ids) {
  const p = providers.get(providerId);
  if (!p || !p.keys.size) return;
  const keep = new Set(ids);
  let changed = false;
  for (const ref of [...p.keys.keys()]) {
    if (typeof ref === 'number') { p.keys.delete(ref); changed = true; continue; }
    if (!keep.has(ref)) { p.keys.delete(ref); changed = true; }
  }
  const total = Array.isArray(ids) ? ids.length : 0;
  if (p.pointer >= total) { p.pointer = 0; changed = true; }
  if (changed) dirty = true;
}

// Drops every per-position key verdict for a provider. Used when its pool has
// changed shape: the verdicts were earned by credentials that may no longer sit
// at those positions. Storage keeps the switches that belong to the keys
// themselves, and applyKeyPools re-applies them from there.
export function forgetPositions(providerId) {
  const p = providers.get(providerId);
  if (!p || !p.keys.size) return;
  p.keys.clear();
  p.pointer = 0;
  dirty = true;
}

// Credentials this isolate has given up on, as "providerId|keyIndex" -> reason.
// The routing-state flush drains it into the provider's key row: a verdict that
// outlives a cooldown belongs in storage, but writing there from inside a
// routing decision would put the database on the hot path.
const pendingDisables = new Map();

function notePendingDisable(providerId, index, reason) {
  const entry = typeof index === 'string'
    ? { provider_id: providerId, id: index, reason }
    : { provider_id: providerId, index, reason };
  pendingDisables.set(providerId + '|' + index, entry);
}

/** Keys switched off since the last drain, as [{ provider_id, id|index, reason }]. */
export function drainPendingDisables() {
  if (!pendingDisables.size) return [];
  const out = [...pendingDisables.values()];
  pendingDisables.clear();
  return out;
}

/**
 * Applies the off-switch that storage holds for a key. Called on every request
 * that loads the pools, which is what makes a panel toggle in one isolate
 * visible to all the others. This direction never queues a write: storage is
 * already the truth here. Switching a key back on also clears its rejection
 * count, so a re-enabled key gets a fresh strike budget rather than being
 * disabled again by the first hiccup.
 */
export function setKeyDisabled(providerId, index, disabled) {
  if (!disabled) {
    // Nothing to clear, and nothing to create: a pool of keys that are simply
    // switchable-on is the normal case, and minting a health record for each of
    // them on every request would say "this key is known to us" when all it
    // means is "this key exists".
    const live = providers.get(providerId);
    const k = live && live.keys.get(index);
    if (!k || !k.disabled) return false;
    k.disabled = false;
    k.deadCount = 0;
    k.lastBadAt = 0;
    k.dead = false;
    k.cooldownUntil = 0;
    dirty = true;
    return false;
  }
  const on = keyState(providerId, index);
  if (!on.disabled) {
    on.disabled = true;
    dirty = true;
  }
  return true;
}

// The other direction: a verdict this isolate just made, which has to reach
// storage so it outlives the cooldown and the isolate.
function disableKeyHere(providerId, index, reason) {
  const k = keyState(providerId, index);
  k.disabled = true;
  notePendingDisable(providerId, index, reason);
  dirty = true;
}

export function isKeyDisabled(providerId, index) {
  const p = providers.get(providerId);
  const k = p && p.keys.get(index);
  return !!(k && k.disabled);
}

/** How many of these keys the gateway will actually put on the wire. */
export function usableKeyCount(providerId, keyCount) {
  const total = Math.max(0, keyCount | 0);
  const p = providers.get(providerId);
  if (!p) return total;
  const ids = providerKeyIds.get(providerId);
  let off = 0;
  if (ids && ids.length === total) {
    // Id-addressed state: count only credentials that are still in the pool.
    for (const id of ids) {
      const k = p.keys.get(id);
      if (k && k.disabled) off++;
    }
  } else {
    // Only indexes still inside the pool count: a key removed from storage leaves
    // its verdict behind in this isolate, and an index that no longer exists
    // cannot be switched off from anything.
    for (const [index, k] of p.keys) if (typeof index === 'number' && k.disabled && index < total) off++;
  }
  return Math.max(0, total - off);
}

// Keys that could take a request right now: not switched off, and not parked
// in a cooldown (429 back-off, daily quota, a 402 out-of-credit until reset).
// Where usableKeyCount feeds quota shares -- a parked key's budget genuinely
// cannot be spent, but its share returns the moment the cooldown lifts -- this
// answers the pass/fail question "could this provider serve anything at all",
// which is what listing and ranking care about.
export function readyKeyCount(providerId, keyCount, nowMs = clockNow()) {
  const total = usableKeyCount(providerId, keyCount);
  const p = providers.get(providerId);
  if (!p) return total;
  const ids = providerKeyIds.get(providerId);
  let parked = 0;
  if (ids && ids.length === Math.max(0, keyCount | 0)) {
    for (const id of ids) {
      const k = p.keys.get(id);
      if (k && !k.disabled && k.cooldownUntil && nowMs < k.cooldownUntil) parked++;
    }
  } else {
    for (const [index, k] of p.keys) {
      if (typeof index === 'number' && index < total && !k.disabled && k.cooldownUntil && nowMs < k.cooldownUntil) parked++;
    }
  }
  return Math.max(0, total - parked);
}

/* ---------- learned quota ---------- */

// What each upstream credential taught us, cached in memory and persisted to
// quota_learned on a deferred flush -- never on the request path. Keyed by a
// fingerprint of the credential, so a key that moves position keeps its history.
const learnedQuota = new Map();
const learnedDirty = new Set();
// provider_id -> fingerprint of every credential in its pool, refreshed by
// applyKeyPools. Lets quota aggregation evaluate each key separately.
const providerKeyHashes = new Map();

const learnedKey = (pid, hash, modelKey) => pid + '|' + hash + '|' + (modelKey || '*');

export function setProviderKeyHashes(providerId, hashes) {
  providerKeyHashes.set(providerId, Array.isArray(hashes) ? hashes.slice() : []);
}

export function hydrateQuotaLearned(rows) {
  if (learnedQuota.size || !Array.isArray(rows)) return false;
  for (const r of rows) {
    if (!r || !r.provider_id || !r.key_hash) continue;
    learnedQuota.set(learnedKey(r.provider_id, r.key_hash, r.model_key), { ...r, model_key: r.model_key || '*' });
  }
  return true;
}

export function learnedQuotaRow(providerId, keyHash, modelKey) {
  return learnedQuota.get(learnedKey(providerId, keyHash, modelKey)) || null;
}

// A row whose reset time has passed is treated as a fresh window with the same
// limit: the credential is usable again, without waiting for a new header.
function activeLearned(providerId, keyHash, modelKey, nowMs) {
  const r = learnedQuotaRow(providerId, keyHash, modelKey);
  if (!r) return null;
  const at = r.window_reset_at ? Date.parse(r.window_reset_at) : NaN;
  if (Number.isFinite(at) && at <= nowMs) {
    return { ...r, remaining_requests: r.limit_requests, remaining_tokens: r.limit_tokens, window_reset_at: null };
  }
  return r;
}

export function keyLearnedSpent(providerId, keyHash, modelKey, nowMs = clockNow()) {
  const r = activeLearned(providerId, keyHash, modelKey, nowMs);
  if (!r) return false;
  return r.remaining_requests === 0 || r.remaining_tokens === 0;
}

export function keyLearnedReadyAt(providerId, keyHash, modelKey, nowMs = clockNow()) {
  const r = learnedQuotaRow(providerId, keyHash, modelKey);
  if (!r || !r.window_reset_at) return 0;
  const at = Date.parse(r.window_reset_at);
  return Number.isFinite(at) && at > nowMs ? at : 0;
}

// Applies one observation. Fields left undefined keep their previous value, so
// a 429 that only knows the reset does not erase a learned limit.
export function noteLearnedQuota(providerId, keyHash, modelKey, patch, nowMs = clockNow()) {
  if (!providerId || !keyHash) return null;
  const k = learnedKey(providerId, keyHash, modelKey);
  const prev = learnedQuota.get(k) || {
    provider_id: providerId, key_hash: keyHash, model_key: modelKey || '*',
    limit_requests: null, limit_tokens: null, remaining_requests: null, remaining_tokens: null,
    window_reset_at: null, source: 'header', updated_at: null
  };
  const next = { ...prev };
  for (const f of ['limit_requests', 'limit_tokens', 'remaining_requests', 'remaining_tokens']) {
    if (patch[f] === undefined || patch[f] === null) continue;
    const n = Number(patch[f]);
    if (Number.isFinite(n)) next[f] = Math.max(0, Math.round(n));
  }
  if (patch.window_reset_at !== undefined) next.window_reset_at = patch.window_reset_at || null;
  if (patch.source) next.source = String(patch.source).slice(0, 16);
  next.updated_at = new Date(nowMs).toISOString();
  learnedQuota.set(k, next);
  learnedDirty.add(k);
  return next;
}

export function pendingLearnedQuota() {
  return [...learnedDirty].map((k) => learnedQuota.get(k)).filter(Boolean);
}

// Everything learned so far, for the Capacity view. Never written back from
// here -- the deferred flush owns persistence.
export function learnedQuotaSnapshot() {
  return [...learnedQuota.values()].map((r) => ({ ...r }));
}

export function clearPendingLearnedQuota() {
  learnedDirty.clear();
}

// Sums what the pool's credentials have left for one model -- or for the
// account when no model-level row exists. Per key, then summed; never the
// per-key limit multiplied by the number of keys. Returns null when nothing has
// been learned, which is the caller's cue to fall back to the declared limits.
export function aggregateLearnedQuota(providerId, modelKey, nowMs = clockNow()) {
  const hashes = providerKeyHashes.get(providerId);
  if (!hashes || !hashes.length) return null;
  let any = false;
  let knowReq = false;
  let knowTok = false;
  let remReq = 0;
  let remTok = 0;
  let limReq = 0;
  let limTok = 0;
  let nextReset = 0;
  for (const hash of hashes) {
    const r = activeLearned(providerId, hash, modelKey, nowMs) || activeLearned(providerId, hash, '*', nowMs);
    if (!r) continue;
    any = true;
    if (r.limit_requests != null) limReq += r.limit_requests;
    if (r.remaining_requests != null) { knowReq = true; remReq += r.remaining_requests; }
    if (r.limit_tokens != null) limTok += r.limit_tokens;
    if (r.remaining_tokens != null) { knowTok = true; remTok += r.remaining_tokens; }
    const at = r.window_reset_at ? Date.parse(r.window_reset_at) : 0;
    if (at > nowMs && (!nextReset || at < nextReset)) nextReset = at;
  }
  return any ? { remReq, remTok, limReq, limTok, knowReq, knowTok, nextReset } : null;
}

// Fraction of the global free pool a Free-plan caller may still use. The
// reserve exists so many free accounts cannot drain what Pro relies on.
// Capacity is estimated per pair: learned limit if known, else declared rpd
// across the pool, else a typical free-tier day. Usage is this isolate's pair
// counter for now; the shared coordinator will aggregate the same numbers.
export function freeCapacityAllows(providerId, modelId, limits, keyCount, reservePct, nowMs = clockNow()) {
  const pct = Math.max(0, Math.min(90, Number(reservePct) || 0));
  if (!pct) return true;
  const m = modelState(providerId, modelId);
  rollWindows(m, nowMs);
  const agg = aggregateLearnedQuota(providerId, (limits && limits.key) || modelId, nowMs);
  const shares = Math.max(1, keyCount | 0);
  const rpd = Number(limits && limits.rpd) || 0;
  const capacity = agg && agg.limReq ? agg.limReq : rpd ? rpd * shares : UNMETERED_DAILY * shares;
  const usable = capacity * (100 - pct) / 100;
  return m.dayCount < usable;
}

/* ---------- circuit ---------- */

// A pure read: does the circuit currently admit traffic? Ranking calls this
// many times per request (once per candidate model on the same provider), so
// it must not transition state -- that is claimAttempt()'s job, called exactly
// once per attempt by the executor.
export function circuitAllows(providerId, nowMs = clockNow()) {
  const s = providerState(providerId);
  if (s.circuit === CIRCUIT.CLOSED) return true;
  if (s.circuit === CIRCUIT.OPEN) return nowMs >= s.cooldownUntil;
  // HALF-OPEN: open to the next probe once the current one has resolved.
  return nowMs >= s.probeUntil;
}

// Called by the executor immediately before an attempt. Returns false when the
// attempt should be skipped without counting against anything: another probe
// already holds the HALF-OPEN slot. An OPEN circuit inside its cooldown is NOT
// refused here -- the router already moved it to the back of the list, and if
// it is being attempted at all, everything healthier has been exhausted.
export function claimAttempt(providerId, nowMs = clockNow()) {
  const s = providerState(providerId);
  if (s.circuit === CIRCUIT.CLOSED) return true;
  if (s.circuit === CIRCUIT.OPEN) {
    if (nowMs < s.cooldownUntil) return true; // least-bad fallback, see above
    s.circuit = CIRCUIT.HALF_OPEN;
    s.probeUntil = nowMs + PROBE_HOLD_MS;
    dirty = true;
    return true;
  }
  if (nowMs < s.probeUntil) return false;
  s.probeUntil = nowMs + PROBE_HOLD_MS;
  dirty = true;
  return true;
}

export function modelAllows(providerId, modelId, nowMs = clockNow()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return !m || nowMs >= m.cooldownUntil;
}

function openWindow(opens) {
  return Math.min(OPEN_MAX_MS, OPEN_MS * Math.pow(2, Math.max(0, opens - 1)));
}

/* ---------- verdicts ---------- */

export function recordSuccess(providerId, keyIndex, opts = {}) {
  const s = providerState(providerId);
  s.circuit = CIRCUIT.CLOSED;
  s.failCount = 0;
  s.opens = 0;
  s.successCount++;
  s.cooldownUntil = 0;
  s.probeUntil = 0;
  s.lastError = '';
  const k = keyState(providerId, keyIndex);
  k.failCount = 0;
  k.dead = false;
  k.deadCount = 0;
  k.lastBadAt = 0;
  k.cooldownUntil = 0;
  // `disabled` is deliberately NOT cleared here. A key that answers again has
  // earned its strike count back, not its place in the pool: the switch is the
  // installer's, and only the installer puts it back.
  if (opts.modelId) {
    const m = modelState(providerId, opts.modelId);
    m.failCount = 0;
    m.cooldownUntil = 0;
    observe(m, 1, opts.latencyMs);
  }
  dirty = true;
}

// kind is a VERDICT from providers/openai.js, plus 'transport' for a failure
// that never reached the provider at all.
//
// opts.retryAfterMs  -- the provider's own Retry-After, honoured for a 429
// opts.dailyQuota    -- the 429 said the DAY's budget is gone; park until reset
// opts.modelId       -- the pair the verdict is about, for pair-level health
export function recordFailure(providerId, keyIndex, kind, message, opts = {}) {
  const nowMs = opts.nowMs || clockNow();
  const s = providerState(providerId);
  s.lastError = String(message || kind).slice(0, 200);
  const k = keyState(providerId, keyIndex);
  dirty = true;

  if (kind === 'rate_limit') {
    // Rate limiting is a property of the credential, not of the provider's
    // health, so it must never contribute to opening the circuit.
    k.failCount++;
    k.cooldownUntil = nowMs + rateLimitCooldown(opts, nowMs);
    // The PAIR carries a rate-limit shadow of its own: this key is spent, but
    // the ranking should also stop offering the pair to the next caller for a
    // minute instead of rediscovering the same 429 attempt after attempt. The
    // shadow is short and does not feed the failure one -- see RATE_SHADOW_HALF_MS.
    if (opts.modelId) modelState(providerId, opts.modelId).lastRateAt = nowMs;
    return;
  }
  if (kind === 'bad_key') {
    k.failCount++;
    k.dead = true;
    k.cooldownUntil = nowMs + BAD_KEY_COOLDOWN_MS;
    // A rejection inside the strike gap is the same incident as the last one:
    // parked again, not counted again. See BAD_KEY_STRIKE_GAP_MS.
    if (k.lastBadAt && nowMs - k.lastBadAt < BAD_KEY_STRIKE_GAP_MS) return;
    k.lastBadAt = nowMs;
    k.deadCount++;
    // The second consecutive rejection is not a hiccup any more. Switch the
    // credential off where it will be remembered: every request that lands on a
    // banned key spends one of a named model's three attempts on a call that
    // cannot ever succeed, and it does so forever.
    if (k.deadCount >= BAD_KEY_DISABLE_AFTER) {
      disableKeyHere(providerId, keyIndex, 'rejected by the service (HTTP 401/403)');
    }
    return;
  }
  if (kind === 'caller') {
    // The caller's request is malformed. Counting it as provider illness would
    // let one broken client take a healthy provider offline for everyone.
    return;
  }
  if (kind === 'unavailable') {
    // The provider is up, it just cannot serve this model or this account.
    // Neither the key nor the circuit is at fault -- but the PAIR is: a 404
    // for this model will be a 404 next time too, so the pair is benched at
    // once and `auto` meets it at the back of the order, not the front.
    // A 402 is the other exception: "this account cannot pay" is a verdict on
    // the key with a day-shaped half-life. Left unparked, `auto` -- which
    // ranks free services first -- lands on it again with every single
    // request and burns an attempt re-proving the wallet is still empty
    // (seen live: Pollinations, 402 "API key budget too low"). Park it the
    // way a daily-quota 429 is parked: until the provider's day rolls over.
    if (opts.status === 402) k.cooldownUntil = nowMs + untilUtcMidnight(nowMs);
    if (opts.modelId) {
      const m = modelState(providerId, opts.modelId);
      observe(m, 0);
      m.failCount++;
      m.lastFailAt = nowMs;
      m.cooldownUntil = nowMs + modelOpenWindow(m.failCount);
    }
    return;
  }

  k.failCount++;
  s.failCount++;
  if (opts.modelId) {
    const m = modelState(providerId, opts.modelId);
    observe(m, 0);
    // A 5xx or an upstream timeout benches the pair on the FIRST failure,
    // not after a streak: cohere answering 502 on one model is usually
    // answering 502 on all of them right now, and three proofs of the same
    // thing cost three caller-visible failures. A transport error is our own
    // networking and says nothing about the pair, so it benches nothing --
    // and it does not feed the escalation either. Each benching failure
    // doubles the window (capped), so a pair that stays dead is taken out
    // of the rotation for good rather than re-tested by a user's request
    // every five minutes; the active probe is what asks it back.
    m.lastFailAt = nowMs;
    if (kind !== 'transport') {
      m.failCount++;
      m.cooldownUntil = nowMs + modelOpenWindow(m.failCount);
    }
  }
  if (s.circuit === CIRCUIT.HALF_OPEN || s.failCount >= FAIL_THRESHOLD) {
    s.opens++;
    s.circuit = CIRCUIT.OPEN;
    s.openedAt = nowMs;
    s.cooldownUntil = nowMs + openWindow(s.opens);
    s.probeUntil = 0;
  }
}

// Millis from now to the provider's day rollover (assumed UTC midnight, which
// is what every free tier in the catalog that documents a daily reset uses).
function untilUtcMidnight(nowMs) {
  const next = new Date(nowMs);
  next.setUTCHours(24, 0, 0, 0);
  return next.getTime() - nowMs;
}

// How long a 429 parks a key. The provider's own figure is the truth when it
// sends one; a "daily quota exhausted" message means the key is useless until
// the provider's day rolls over (assumed UTC midnight, which is what every
// free tier in the catalog that documents it uses); otherwise the default.
function rateLimitCooldown(opts, nowMs) {
  if (opts.dailyQuota) return Math.max(KEY_COOLDOWN_MS, untilUtcMidnight(nowMs));
  const ra = Number(opts.retryAfterMs);
  if (Number.isFinite(ra) && ra > 0) return Math.min(KEY_COOLDOWN_MAX_MS, Math.max(5000, ra));
  return KEY_COOLDOWN_MS;
}

function observe(m, ok, latencyMs) {
  m.samples++;
  m.successRate = m.samples === 1 ? ok : m.successRate + EWMA_ALPHA * (ok - m.successRate);
  if (ok && Number.isFinite(latencyMs) && latencyMs > 0) {
    if (m.latencyMs) {
      // Welford-style EWMA variance: the gap from the OLD mean, folded in
      // before the mean moves. Ranking adds a multiple of the deviation to the
      // mean, so a pair with a steady 2 s first byte outranks one that averages
      // the same 2 s by alternating 0.3 s and 9 s -- same average, wildly
      // different experience for the caller who gets the 9 s draw.
      const gap = latencyMs - m.latencyMs;
      m.latencyVar = (m.latencyVar || 0) + EWMA_ALPHA * (gap * gap - (m.latencyVar || 0));
      m.latencyMs = m.latencyMs + EWMA_ALPHA * gap;
    } else {
      m.latencyMs = latencyMs;
      m.latencyVar = 0;
    }
  }
}

// Generation speed, in tokens/sec, folded in once a request completes and the
// provider has told us how many tokens it produced. Kept apart from observe()
// on purpose: success and time-to-first-byte are known at the first byte, but
// throughput is only known at the end of the stream, and it must not bump the
// success sample count a second time. A slow first byte and slow generation are
// different failures of "fast" -- this is the second one. The first sample
// seeds the EWMA and later samples smooth toward it, so one reading is taken at
// face value until a second arrives; 0 means never observed, exactly like
// latencyMs. auto:fast reads this, but it is a bonus that saturates and never
// outranks headroom or health, so a single fast blip lifts a pair without
// pinning it -- the fair-use head still shares the turns.
export function recordThroughput(providerId, modelId, tokPerSec) {
  const t = Number(tokPerSec);
  if (!(t > 0) || !Number.isFinite(t)) return;
  const m = modelState(providerId, modelId);
  m.throughput = m.throughput ? m.throughput + EWMA_ALPHA * (t - m.throughput) : t;
  dirty = true;
}

/* ---------- observed quality, for ranking ---------- */

// null until the pair has been seen enough to say anything.
export function successRate(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m && m.samples >= MIN_SAMPLES ? m.successRate : null;
}

// EWMA time-to-first-meaningful-byte in ms; 0 when never observed.
export function latencyOf(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m ? m.latencyMs : 0;
}

// EWMA generation speed in tokens/sec; 0 when never observed.
export function throughputOf(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m ? m.throughput : 0;
}

// Standard deviation of the first-byte time, in the same units. 0 until a
// second observation exists, so an unobserved pair scores exactly as it did
// before this signal was added.
export function latencySpread(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m && m.latencyVar > 0 ? Math.sqrt(m.latencyVar) : 0;
}

// How many observations this pair has produced, for the exploration bonus.
export function sampleCount(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m ? m.samples : 0;
}

// The decaying shadow of a hard failure (0 = none, 1 = this instant).
export function failureShadow(providerId, modelId, nowMs = clockNow()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m && m.lastFailAt ? shadow(m.lastFailAt, nowMs, FAIL_SHADOW_HALF_MS) : 0;
}

// The same for a rate limit: shorter, and never folded into the failure one.
export function rateLimitShadow(providerId, modelId, nowMs = clockNow()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m && m.lastRateAt ? shadow(m.lastRateAt, nowMs, RATE_SHADOW_HALF_MS) : 0;
}

function shadow(at, nowMs, halfMs) {
  const age = nowMs - at;
  if (age <= 0) return 1;
  return Math.pow(0.5, age / halfMs);
}

// How loaded this pair is right now, as a decaying count of recent
// assignments: 0 for idle, ~1 for "one request just went here", and higher for
// a burst. Reads (and prunes) the pulse list without dirtying state -- the
// list is advisory, so losing it on a recycle costs nothing.
export function inFlight(providerId, modelId, nowMs = clockNow()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  if (!m || !Array.isArray(m.recent) || !m.recent.length) return 0;
  let load = 0;
  const keep = [];
  for (const at of m.recent) {
    const age = nowMs - at;
    if (age < 0 || age >= INFLIGHT_WINDOW_MS) continue;
    keep.push(at);
    load += Math.exp(-age / INFLIGHT_TAU_MS);
  }
  m.recent = keep;
  return load;
}

/* ---------- quota headroom ---------- */

// The catalog's rpm/rpd are PER KEY. A pool of N keys therefore carries N
// times the budget, and a keyless provider exactly one share. Counted per
// pair rather than per key because the pool rotates anyway; the aim is to
// stop hammering a budget that is provably gone, not to meter to the request.
export function quotaAllows(providerId, modelId, limits, keyCount, nowMs = clockNow()) {
  const agg = aggregateLearnedQuota(providerId, (limits && limits.key) || modelId, nowMs);
  if (agg) {
    // Learned per-key limits are summed across the pool, never multiplied.
    if (agg.knowReq && agg.remReq <= 0) return false;
    if (agg.knowTok && agg.remTok <= 0) return false;
    return true;
  }
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (!rpm && !rpd) return true;
  const m = modelState(providerId, modelId);
  const shares = Math.max(1, keyCount | 0);
  rollWindows(m, nowMs);
  if (rpm && m.minuteCount >= rpm * shares) return false;
  if (rpd && m.dayCount >= rpd * shares) return false;
  return true;
}

function learnedHeadroom(agg) {
  let left = 1;
  if (agg.knowReq) left = Math.min(left, agg.limReq ? agg.remReq / agg.limReq : (agg.remReq > 0 ? 1 : 0));
  if (agg.knowTok) left = Math.min(left, agg.limTok ? agg.remTok / agg.limTok : (agg.remTok > 0 ? 1 : 0));
  return Math.max(0, left);
}

// Fraction of the tighter of the pair's budgets still unspent: 1 when the
// catalog states no limit, 0 when a window is used up. What a hedge consults
// before spending a speculative request on a service: the tail is worth
// cutting, but not with the last of somebody's daily quota.
export function quotaHeadroom(providerId, modelId, limits, keyCount, nowMs = clockNow()) {
  const agg = aggregateLearnedQuota(providerId, (limits && limits.key) || modelId, nowMs);
  if (agg) return learnedHeadroom(agg);
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (!rpm && !rpd) return 1;
  const m = modelState(providerId, modelId);
  const shares = Math.max(1, keyCount | 0);
  rollWindows(m, nowMs);
  let left = 1;
  if (rpm) left = Math.min(left, 1 - m.minuteCount / (rpm * shares));
  if (rpd) left = Math.min(left, 1 - m.dayCount / (rpd * shares));
  return Math.max(0, left);
}

// How much of its day a pair has already been given, as a fraction, so `auto`
// can hand the next turn to whichever good model has had the least. A metered
// pair reads its own spent budget (1 - headroom). An unmetered one reads its
// request count against UNMETERED_DAILY: "no rpm/rpd in the catalog" means the
// provider did not publish one, not that it has none, so it is treated as a
// typical free-tier day rather than as infinite -- otherwise one unmetered
// favourite would read 0 forever and take every turn again.
export const UNMETERED_DAILY = 200;

export function usageShare(providerId, modelId, limits, keyCount, nowMs = clockNow()) {
  const agg = aggregateLearnedQuota(providerId, (limits && limits.key) || modelId, nowMs);
  if (agg) return 1 - learnedHeadroom(agg);
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (rpm || rpd) return 1 - quotaHeadroom(providerId, modelId, limits, keyCount, nowMs);
  const m = modelState(providerId, modelId);
  rollWindows(m, nowMs);
  return m.dayCount / (UNMETERED_DAILY * Math.max(1, keyCount | 0));
}

// A pair that lost a race to a hedge never produced a first byte, so nothing
// else records how slow it was -- and a pair whose slowness is never recorded
// keeps being tried first and keeps being hedged, which is the one way hedging
// can waste quota steadily. The time it had already taken is a lower bound on
// its first byte; folded into the latency average only, never into the
// success rate, because it was cancelled rather than failed.
export function recordSlow(providerId, modelId, ms) {
  if (!(ms > 0)) return;
  const m = modelState(providerId, modelId);
  m.latencyMs = m.latencyMs ? m.latencyMs + EWMA_ALPHA * (ms - m.latencyMs) : ms;
  dirty = true;
}

// Called once per attempt that actually goes to the wire. `keyIndex`, when
// given, counts the same request against that credential's own budget too --
// the pair counters and the key counters answer different questions (is the
// MODEL's budget spent / is this ACCOUNT's share spent), so both are kept.
export function noteRequest(providerId, modelId, keyIndex = null, nowMs = clockNow()) {
  const m = modelState(providerId, modelId);
  rollWindows(m, nowMs);
  m.minuteCount++;
  m.dayCount++;
  // The in-flight pulse: this pair was handed a request just now, so a burst
  // of requests resolving in the same instant fans out instead of stacking on
  // one head member. Bounded and time-pruned, never decremented -- see
  // INFLIGHT_TAU_MS.
  if (!Array.isArray(m.recent)) m.recent = [];
  m.recent.push(nowMs);
  if (m.recent.length > 16) m.recent.splice(0, m.recent.length - 16);
  if (keyIndex != null && (typeof keyIndex === 'string' || keyIndex >= 0)) {
    const k = keyState(providerId, keyIndex);
    rollKeyWindows(k, nowMs);
    k.minuteCount++;
    k.dayCount++;
  }
  dirty = true;
}

function rollKeyWindows(k, nowMs) {
  const minute = Math.floor(nowMs / 60000);
  if (k.minuteAt !== minute) { k.minuteAt = minute; k.minuteCount = 0; }
  const day = Math.floor(nowMs / 86400000);
  if (k.dayAt !== day) { k.dayAt = day; k.dayCount = 0; }
}

// Whether THIS key's own share of the pair's declared per-key rpm/rpd is used
// up. The catalog states the limits per credential; the pool carries several
// credentials; so "the budget is gone" is a statement about one key at a time.
export function keyQuotaSpent(providerId, index, limits, nowMs = clockNow()) {
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  if (!rpm && !rpd) return false;
  const k = keyState(providerId, index);
  rollKeyWindows(k, nowMs);
  if (rpm && k.minuteCount >= rpm) return true;
  if (rpd && k.dayCount >= rpd) return true;
  return false;
}

// When this key could take a request again: its cooldown, or -- when its own
// quota is spent -- the moment the window that spent it rolls over. A key with
// neither is ready now (0).
export function keyReadyAt(providerId, index, limits, nowMs = clockNow()) {
  const k = keyState(providerId, index);
  const rpm = Number(limits && limits.rpm) || 0;
  const rpd = Number(limits && limits.rpd) || 0;
  let at = k.cooldownUntil || 0;
  if ((rpm || rpd) && k.dayAt === Math.floor(nowMs / 86400000)) {
    if (rpd && k.dayCount >= rpd) at = Math.max(at, untilUtcMidnight(nowMs) + nowMs);
    else if (rpm && k.minuteCount >= rpm) at = Math.max(at, (Math.floor(nowMs / 60000) + 1) * 60000);
  }
  return at;
}

// The cooldown a key is currently parked for, 0 when it is not. The executor
// reads this after a 429 to answer the caller with a Retry-After that names a
// real moment rather than a guess.
export function keyCooldownUntil(providerId, index) {
  const p = providers.get(providerId);
  const k = p && p.keys.get(index);
  return (k && k.cooldownUntil) || 0;
}

function rollWindows(m, nowMs) {
  const minute = Math.floor(nowMs / 60000);
  if (m.minuteAt !== minute) { m.minuteAt = minute; m.minuteCount = 0; }
  const day = Math.floor(nowMs / 86400000);
  if (m.dayAt !== day) { m.dayAt = day; m.dayCount = 0; }
}

/* ---------- tool-loop health ---------- */

export function recordToolFailure(providerId, modelId, nowMs = clockNow()) {
  const m = modelState(providerId, modelId);
  m.toolFails++;
  m.toolFailsUntil = nowMs + TOOL_DEMOTION_MS;
  dirty = true;
}

export function recordToolSuccess(providerId, modelId) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  if (!m || (!m.toolFails && !m.toolFailsUntil)) return;
  m.toolFails = 0;
  m.toolFailsUntil = 0;
  dirty = true;
}

// Points subtracted from the `auto` score while the pair is in the tool
// demotion window; 0 when it is not. Siblings on the same provider keep
// their full standing: one model failing a tool round-trip says nothing
// about the rest of the service's catalog.
export function toolDemotion(providerId, modelId, nowMs = clockNow()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return m && m.toolFails > 0 && nowMs < m.toolFailsUntil ? TOOL_DEMOTION_PENALTY : 0;
}

// A pair told us it cannot answer a request without tools. Recorded so the
// ranking can pass over it for tools-free traffic while leaving it fully
// available to the agent loops it exists for. Never a circuit: the pair is
// healthy, its contract is just narrower than the catalog implies.
export function markToolsOnly(providerId, modelId, nowMs = clockNow()) {
  const m = modelState(providerId, modelId);
  m.toolsOnlyUntil = nowMs + TOOLS_ONLY_MS;
  m.toolsOnlyHits++;
  dirty = true;
}

export function toolsOnly(providerId, modelId, nowMs = clockNow()) {
  const p = providers.get(providerId);
  const m = p && p.models.get(modelId);
  return !!(m && m.toolsOnlyUntil && nowMs < m.toolsOnlyUntil);
}

/* ---------- panel + persistence ---------- */

export function snapshot() {
  const out = [];
  const now = clockNow();
  for (const s of providers.values()) {
    // Provider-level tool figures are the aggregate of the pairs': what the
    // panel shows ("this service has N models that failed a tool loop, the
    // worst demotion running until X"). The ranking reads the per-pair ones.
    let toolFails = 0;
    let toolUntil = 0;
    for (const m of s.models.values()) {
      toolFails += m.toolFails;
      if (m.toolFailsUntil && now < m.toolFailsUntil && m.toolFailsUntil > toolUntil) toolUntil = m.toolFailsUntil;
    }
    out.push({
      provider_id: s.provider_id,
      circuit: s.circuit,
      fail_count: s.failCount,
      success_count: s.successCount,
      opens: s.opens,
      opened_at: s.openedAt ? new Date(s.openedAt).toISOString() : null,
      cooldown_until: s.cooldownUntil ? new Date(s.cooldownUntil).toISOString() : null,
      last_error: s.lastError || null,
      tool_fail_count: toolFails,
      tool_demoted_until: toolUntil ? new Date(toolUntil).toISOString() : null,
      keys: [...s.keys.entries()].map(([ref, k]) => ({
        // `key_index` stays the credential's CURRENT position so the panel's
        // per-chip matching and the existing tests keep working; `key_id` is
        // the stable handle the state is actually keyed by.
        key_index: typeof ref === 'number' ? ref
          : (() => { const ids = providerKeyIds.get(s.provider_id); const at = ids ? ids.indexOf(ref) : -1; return at === -1 ? null : at; })(),
        key_id: typeof ref === 'string' ? ref : null,
        fail_count: k.failCount,
        dead: !!k.dead,
        dead_count: k.deadCount,
        // Switched off for good, not parked for a while. The panel shows this
        // differently from a cooldown because it is: it will not fix itself.
        disabled: !!k.disabled,
        cooldown_until: k.cooldownUntil ? new Date(k.cooldownUntil).toISOString() : null,
        // This credential's own spend, for the panel's key rows: the pair
        // counters say the model's budget is going, these say which account
        // is doing the spending.
        minute_count: k.minuteAt === Math.floor(now / 60000) ? k.minuteCount : 0,
        day_count: k.dayAt === Math.floor(now / 86400000) ? k.dayCount : 0
      })),
      models: [...s.models.entries()].map(([model_id, m]) => ({
        model_id,
        samples: m.samples,
        success_rate: m.samples ? Math.round(m.successRate * 100) / 100 : null,
        latency_ms: m.latencyMs ? Math.round(m.latencyMs) : null,
        tok_per_sec: m.throughput ? Math.round(m.throughput * 10) / 10 : null,
        fail_count: m.failCount,
        cooldown_until: m.cooldownUntil && now < m.cooldownUntil ? new Date(m.cooldownUntil).toISOString() : null,
        tool_fail_count: m.toolFails,
        tool_demoted_until: m.toolFailsUntil && now < m.toolFailsUntil ? new Date(m.toolFailsUntil).toISOString() : null,
        minute_count: m.minuteAt === Math.floor(now / 60000) ? m.minuteCount : 0,
        day_count: m.dayAt === Math.floor(now / 86400000) ? m.dayCount : 0
      }))
    });
  }
  return out;
}

export function isDirty() {
  return dirty;
}

// Everything that should survive an isolate recycle, as plain JSON. Absolute
// millisecond timestamps rather than "seconds remaining", so a cooldown that
// was flushed and reloaded expires at the same instant it would have anyway.
export function serialize() {
  const out = [];
  for (const s of providers.values()) {
    out.push({
      provider_id: s.provider_id,
      circuit: s.circuit,
      failCount: s.failCount,
      successCount: s.successCount,
      opens: s.opens,
      openedAt: s.openedAt,
      cooldownUntil: s.cooldownUntil,
      lastError: s.lastError,
      pointer: s.pointer,
      keys: [...s.keys.entries()].map(([i, k]) => [i, k.cooldownUntil, k.failCount, k.dead ? 1 : 0, k.deadCount, k.disabled ? 1 : 0, k.lastBadAt, k.minuteAt, k.minuteCount, k.dayAt, k.dayCount]),
      models: [...s.models.entries()].map(([id, m]) => [
        id, m.failCount, m.cooldownUntil, m.samples, m.successRate, m.latencyMs,
        m.minuteAt, m.minuteCount, m.dayAt, m.dayCount, m.toolFails, m.toolFailsUntil,
        m.throughput
      ])
    });
  }
  dirty = false;
  return out;
}

// Applied only onto an empty map: a warm isolate's live verdicts are newer
// than anything storage holds and must not be overwritten by the flush of a
// sibling that happened to run later. An in-flight HALF-OPEN probe is not
// carried over -- the isolate that held it is gone.
export function hydrate(rows) {
  if (providers.size || !Array.isArray(rows)) return false;
  for (const r of rows) {
    if (!r || !r.provider_id) continue;
    const s = providerState(r.provider_id);
    s.circuit = r.circuit === CIRCUIT.OPEN ? CIRCUIT.OPEN : CIRCUIT.CLOSED;
    s.failCount = r.failCount | 0;
    s.successCount = r.successCount | 0;
    s.opens = r.opens | 0;
    s.openedAt = Number(r.openedAt) || 0;
    s.cooldownUntil = Number(r.cooldownUntil) || 0;
    s.lastError = String(r.lastError || '');
    s.pointer = r.pointer | 0;
    for (const k of Array.isArray(r.keys) ? r.keys : []) {
      if (!Array.isArray(k)) continue;
      // Slot 0 is the key ref: a stable `pk_…` id in rows written by the
      // key-pool schema, or a numeric position in rows from an older build.
      const ref = typeof k[0] === 'string' ? k[0] : k[0] | 0;
      const ks = keyState(r.provider_id, ref);
      ks.cooldownUntil = Number(k[1]) || 0;
      ks.failCount = k[2] | 0;
      ks.dead = !!k[3];
      // Slots 4 and 5 are new: a row flushed by an older build hydrates with
      // the defaults rather than NaN. Storage stays the authority on the
      // off-switch either way -- every request re-syncs it in context().
      ks.deadCount = Number(k[4]) || 0;
      ks.disabled = !!k[5];
      ks.lastBadAt = Number(k[6]) || 0;
      // Slots 7-10 are the per-key quota counters; same rule, same defaults.
      ks.minuteAt = Number(k[7]) || 0;
      ks.minuteCount = Number(k[8]) || 0;
      ks.dayAt = Number(k[9]) || 0;
      ks.dayCount = Number(k[10]) || 0;
    }
    for (const m of Array.isArray(r.models) ? r.models : []) {
      if (!Array.isArray(m) || !m[0]) continue;
      const ms = modelState(r.provider_id, String(m[0]));
      ms.failCount = m[1] | 0;
      ms.cooldownUntil = Number(m[2]) || 0;
      ms.samples = m[3] | 0;
      ms.successRate = Number.isFinite(Number(m[4])) ? Number(m[4]) : 1;
      ms.latencyMs = Number(m[5]) || 0;
      ms.minuteAt = m[6] | 0;
      ms.minuteCount = m[7] | 0;
      ms.dayAt = m[8] | 0;
      ms.dayCount = m[9] | 0;
      // Slots 10 and 11 are new: a row flushed by an older build hydrates
      // with the defaults rather than NaN, exactly as the key row's newer
      // slots do above.
      ms.toolFails = m[10] | 0;
      ms.toolFailsUntil = Number(m[11]) || 0;
      // Slot 12 is new: a row flushed by an older build hydrates with 0.
      ms.throughput = Number(m[12]) || 0;
    }
  }
  dirty = false;
  return true;
}

export function resetState() {
  providers.clear();
  learnedQuota.clear();
  learnedDirty.clear();
  providerKeyHashes.clear();
  providerKeyIds.clear();
  // Which model holds which session is health-derived too: a cleared state
  // must not keep steering sessions to pairs it no longer knows anything about.
  resetAffinity();
  // A verdict that never reached storage dies with the state it came from:
  // "clear health state" means start optimistic again, and anything already
  // switched off is re-applied from storage on the next request anyway.
  pendingDisables.clear();
  dirty = true;
}

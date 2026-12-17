// Picks which of the installer's keys for a provider to use next.
//
// Two strategies, chosen per install under Settings -> Routing:
//
//   round_robin -- the default and the historical behaviour: the pool pointer
//     steps through the credentials in order, skipping the ones that are out.
//
//   least_used -- the pointer is a fairness floor, not the rule: the request
//     goes to the credential that has used the smallest share of its day. This
//     is what turns a pool of accounts into one big budget -- a key that has
//     served nothing while its siblings ran hot is picked first, and every
//     account's daily window drains together instead of one at a time.
//
// Both skip, before anything goes on the wire: keys switched off by decision,
// keys parked by a 429 or a rejection, and -- new -- keys whose OWN share of
// the catalog's per-key rpm/rpd is spent. That last skip is the whole point of
// the per-key counters: the pool hands back a fresh account before the spent
// one can cost the request a 429.
//
// A keyless provider still yields one slot (index 0) with no credential, so
// the caller has a single code path for both cases.
import { clockNow } from "./lib/clock.js";
import { providerState, keyState, setKeyDisabled, isKeyDisabled, forgetPositions, keyQuotaSpent, keyReadyAt, keyLearnedSpent, keyLearnedReadyAt, setProviderKeyHashes } from './state.js';

export const KEY_ROTATIONS = ['round_robin', 'least_used'];

// A stable, non-reversible fingerprint of one credential. Learned quota is
// stored under this, never under the raw key and never under its index: the
// same key keeps its history when the pool is reordered, and a database backup
// cannot be turned back into credentials.
export function keyFingerprint(value) {
  const s = String(value == null ? '' : value);
  if (!s) return 'keyless';
  let a = 0x811c9dc5;
  let b = (0x9e3779b9 ^ s.length) >>> 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    a = Math.imul(a ^ ch, 16777619) >>> 0;
    b = Math.imul(b + ch, 2246822519) >>> 0;
  }
  return 'k_' + a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

// When the catalog states no per-key rpd, "least used" still needs a
// denominator; this is the same typical-free-tier-day the pair-level
// usageShare assumes (state.js), so both read the same way.
const UNMETERED_DAILY = 200;

/**
 * Applies the off-switches the installer's pools carry to routing state, and
 * hands back the provider_id -> credentials map every caller wants.
 *
 * Storage is the authority on that switch: a toggle made in the panel may land
 * in a different isolate than the one serving next, and a credential switched
 * off in a process that has since died must not come back because this one has a
 * cold memory. Anything that picks a key must call this first -- the request
 * path and the health probe both do, and a probe that skipped it would spend a
 * real request on a credential nobody is asking for any more.
 *
 * Cheap when nothing differs, which is the normal case.
 */
// Per-provider fingerprint of the pool that the in-memory health was learned
// against. Health is addressed by array position, so when the pool's contents
// change (a key removed from the middle, a key pasted in at the front) every
// position after the change now names a different credential. Inheriting a
// switch-off or a park across that move would punish a healthy key for a
// rejected one. When the fingerprint moves, the per-position verdicts are
// dropped and re-learned; storage remains the authority on the switches.
const poolFingerprint = new Map();

export function resetKeyPoolFingerprints() { poolFingerprint.clear(); }

function fingerprintOf(keys) {
  // A short, non-reversible digest of the key values in order. Only equality
  // matters, and the raw values never leave this map.
  let h = 0;
  for (const k of keys) {
    const s = String(k);
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    h = (Math.imul(h, 131) + 7) | 0;
  }
  return keys.length + ':' + (h >>> 0).toString(36);
}

export function applyKeyPools(rows) {
  const providerKeys = new Map();
  for (const row of rows || []) {
    providerKeys.set(row.provider_id, row.keys);
    setProviderKeyHashes(row.provider_id, (row.keys || []).map(keyFingerprint));
    const fp = fingerprintOf(row.keys || []);
    if (poolFingerprint.get(row.provider_id) !== fp) {
      // The pool changed shape since this isolate last looked at it. Only a
      // previously seen pool can have stale positions; a first sighting has none.
      if (poolFingerprint.has(row.provider_id)) forgetPositions(row.provider_id);
      poolFingerprint.set(row.provider_id, fp);
    }
    const meta = row.meta || [];
    for (let i = 0; i < row.keys.length; i++) {
      const off = !!(meta[i] && meta[i].off);
      if (off !== isKeyDisabled(row.provider_id, i)) setKeyDisabled(row.provider_id, i, off);
    }
  }
  return providerKeys;
}

// How far through its day this credential is, as a fraction. Used by the
// least_used strategy; a key with a small declared budget reaches 1 sooner,
// which is exactly the point -- it is given fewer turns before its window
// would start refusing.
function keyUsageShare(providerId, index, limits, nowMs) {
  const rpd = Number(limits && limits.rpd) || 0;
  const k = keyState(providerId, index);
  const day = Math.floor(nowMs / 86400000);
  const spent = k.dayAt === day ? k.dayCount : 0;
  return spent / (rpd || UNMETERED_DAILY);
}

export function pickKey(providerId, keys, nowMs = clockNow(), strategy = 'round_robin', limits = null) {
  const pool = Array.isArray(keys) ? keys : [];
  if (!pool.length) return { index: 0, value: '' };
  const modelKey = (limits && (limits.key || limits.model_id)) || '*';

  const s = providerState(providerId);
  const live = [];
  for (let hop = 0; hop < pool.length; hop++) {
    const index = (s.pointer + hop) % pool.length;
    const k = keyState(providerId, index);
    // Off is off. A parked key may answer later; one the service rejected twice
    // will not, and every request that presents it spends an attempt that a
    // working key in the same pool could have used.
    if (k.disabled) continue;
    if (k.cooldownUntil && nowMs < k.cooldownUntil) continue;
    // A key whose own share of the declared per-key budget is spent stays out
    // of this pass: presenting it would buy the request a 429 that the
    // counters already predicted.
    if (keyQuotaSpent(providerId, index, limits, nowMs)) continue;
    // ...and the same for a limit the upstream itself taught us, until its
    // own reset time.
    if (keyLearnedSpent(providerId, keyFingerprint(pool[index]), modelKey, nowMs)) continue;
    live.push(index);
  }
  if (live.length) {
    let index;
    if (strategy === 'least_used' && live.length > 1) {
      index = live.reduce((best, i) => {
        const a = keyUsageShare(providerId, i, limits, nowMs);
        const b = keyUsageShare(providerId, best, limits, nowMs);
        return a < b ? i : best;
      }, live[0]);
    } else {
      index = live[0];
    }
    s.pointer = (index + 1) % pool.length;
    return { index, value: pool[index] };
  }

  // Nothing is switchable-on right now. When there is at least one enabled key
  // left, every cooldown has outlived its usefulness as a signal, so hand back
  // the one that becomes ready soonest -- cooldown expiry or its own quota
  // window rolling over, whichever binds. The provider may well have reset its
  // window early, and a 429 costs less than a hard error to the caller. A pool
  // that is off *by decision* gets no such pass -- that is the whole point of
  // switching it off.
  let best = -1;
  let bestAt = Infinity;
  for (let i = 0; i < pool.length; i++) {
    const k = keyState(providerId, i);
    if (k.disabled) continue;
    const at = Math.max(
      keyReadyAt(providerId, i, limits, nowMs) || (k.cooldownUntil || 0),
      keyLearnedReadyAt(providerId, keyFingerprint(pool[i]), modelKey, nowMs)
    );
    if (at < bestAt) { bestAt = at; best = i; }
  }
  if (best === -1) return { index: -1, value: '', none: true };
  return { index: best, value: pool[best], exhausted: true, readyAt: bestAt };
}

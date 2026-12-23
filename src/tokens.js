// Access tokens for account-login services (api: 'kiro' | 'qoder').
//
// A pool key of such a service is not a static credential but a token set
// (a refresh token, a PAT) that mints short-lived access tokens. This module
// caches those access tokens per (provider, key index) in memory, refreshes
// them in-flight with single-flight semantics, and hands a rotated refresh
// token to a persister so the pool row stays valid across restarts -- these
// providers invalidate the old refresh token on rotation, so a gateway that
// kept the stale copy would lock the account out after the first hour.
import { clockNow } from "./lib/clock.js";
import { createHash } from 'node:crypto';

const cache = new Map(); // providerId \0 keyIndex -> entry
let persister = null;

// Registered by app.js once per process: (providerId, keyIndex, tokenJson,
// expiresMs, account) => persists the rotated token set back into the pool
// row. The request path awaits it -- rotation is rare (about once an hour per
// account), and one small write beats a dead account after a restart.
export function setTokenPersister(fn) { persister = fn; }

// `keyIndex` is a key REF: the credential's stable `pk_…` row id when the
// pool carries ids, or its numeric position for legacy callers. It is never
// coerced with `| 0` -- doing that to an id would collapse every account to
// the same cache slot.
function cacheKey(providerId, keyIndex) {
  return String(providerId) + '\u0000' + String(keyIndex);
}

function fingerprint(token) {
  return createHash('sha256').update(String(token || '')).digest('hex').slice(0, 16);
}

// Drops the cached access token so the next use refreshes. Called when the
// upstream rejects a credential the cache believed was fine (401/403).
export function invalidateAccountToken(providerId, keyIndex) {
  cache.delete(cacheKey(providerId, keyIndex));
}

export function dropAccountCache() { cache.clear(); }

// Returns { access, token } -- access is the bearer for the upstream call,
// token the current token set (rotated if a refresh happened this call).
// `refresh(token)` is the provider's renewer: it takes the current token set
// and returns { access, token, expiresMs }, throwing on rejection.
export async function ensureAccountAccess({ providerId, keyIndex, token, refresh }) {
  const key = cacheKey(providerId, keyIndex);
  const fp = fingerprint(token);
  let entry = cache.get(key);
  if (!entry || entry.fp !== fp) {
    entry = { fp, token: null, access: '', accessless: false, expiresMs: 0, inflight: null };
    cache.set(key, entry);
  }
  // Kiro rotates the refresh token on every mint; the cache carries the
  // newest set so the stored row only needs updating when it actually moved.
  const current = entry.token && entry.fp === fp ? entry.token : token;
  // Qoder's session has no separate bearer -- the renewed token set itself is
  // the credential -- so a null access means "judge validity by expiry alone".
  const hasBearer = entry.access !== null && entry.access !== '';
  if ((hasBearer || entry.accessless) && entry.expiresMs > clockNow() + 60 * 1000) {
    return { access: entry.access, token: current };
  }
  if (!entry.inflight) {
    entry.inflight = (async () => {
      const res = await refresh(current);
      entry.token = res.token;
      entry.access = res.access;
      entry.accessless = res.access === null;
      entry.expiresMs = res.expiresMs || clockNow() + 55 * 60 * 1000;
      // The persister stores JSON.stringify(token), and the next call hands
      // that stored string back in: line the fingerprint up with it, or the
      // mismatch would force a pointless second mint on every request.
      if (persister && String(res.token) !== String(token)) {
        const stored = JSON.stringify(res.token);
        await persister(providerId, keyIndex, stored, entry.expiresMs, res.account || '');
        entry.fp = fingerprint(stored);
      }
      return entry.access;
    })().finally(() => { entry.inflight = null; });
  }
  // The cache valid path answers immediately; after a refresh the newest set
  // is an OBJECT (the caller needs profileArn etc.), so it is returned
  // whatever the fingerprint landed on.
  return { access: await entry.inflight, token: entry.token || token };
}

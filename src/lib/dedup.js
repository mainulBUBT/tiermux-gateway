// Short-TTL response cache for genuinely identical requests.
//
// The complement to the never-blindly-retry rule: instead of the gateway
// guessing whether a retry is safe, an actually-duplicate request is answered
// without touching the provider at all. Catches client-side retries and SDKs
// that double-send.
//
// Non-streaming only -- a consumed stream cannot be meaningfully replayed --
// and in memory only, so it never violates the "no storage read per request"
// rule. Per-isolate on Workers and per-process on Node, which is fine: the
// window is seconds and the point is catching immediate duplicates, not
// long-term caching.
import { clockNow } from "./clock.js";
const TTL_MS = 8000;
const MAX_ENTRIES = 200;
const cache = new Map(); // hash -> { at, body, status }

export async function dedupKey(apiKeyId, bodyText) {
  const data = new TextEncoder().encode(apiKeyId + ' ' + bodyText);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function getCached(key, nowMs = clockNow()) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (nowMs - hit.at > TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit;
}

export function putCached(key, status, body, nowMs = clockNow()) {
  if (cache.size >= MAX_ENTRIES) {
    // Oldest-first eviction; Map preserves insertion order.
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: nowMs, status, body });
}

export function resetDedup() {
  cache.clear();
}

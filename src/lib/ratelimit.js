// Per-API-key rate limiting, in memory.
//
// This is a different guard from the provider circuit breaker, not a duplicate
// of it: a single leaked key hammering the gateway looks perfectly healthy from
// the provider's side, so nothing in the 429/5xx machinery would ever catch it.
//
// Sliding window, not fixed: a fixed window lets a caller send 2x the limit
// across a boundary (the last second of one minute and the first of the
// next). The estimate used here weights the previous window by how much of it
// still overlaps the sliding one -- the standard approximation, accurate to
// within a few percent and needing two counters per scope instead of a log.
import { clockNow } from "./clock.js";
const buckets = new Map(); // key id -> { minute: window, day: window }

const MINUTE = 60000;
const DAY = 86400000;

function slot(nowMs, size) {
  return Math.floor(nowMs / size);
}

// A window holds the count for the current slot and the one before it.
function fresh(nowMs, size) {
  return { at: slot(nowMs, size), n: 0, prev: 0 };
}

function roll(w, nowMs, size) {
  const cur = slot(nowMs, size);
  if (cur === w.at) return;
  w.prev = cur === w.at + 1 ? w.n : 0;
  w.at = cur;
  w.n = 0;
}

function estimate(w, nowMs, size) {
  const elapsed = (nowMs - w.at * size) / size;   // 0..1 into the current slot
  return w.n + w.prev * (1 - elapsed);
}

// Seconds until the estimate drops below the limit, so the Retry-After sent
// is one a client can actually honour rather than the whole window.
function retryAfter(w, limit, nowMs, size) {
  if (w.n >= limit) return Math.ceil((size - (nowMs - w.at * size)) / 1000);
  // Need prev * (1 - e) <= limit - n  ->  e >= 1 - (limit - n) / prev
  const need = 1 - (limit - w.n) / w.prev;
  const at = w.at * size + need * size;
  return Math.max(1, Math.ceil((at - nowMs) / 1000));
}

export function checkRateLimit(keyId, rpm, rpd, nowMs = clockNow()) {
  if (!rpm && !rpd) return { allowed: true };
  let b = buckets.get(keyId);
  if (!b) {
    b = { minute: fresh(nowMs, MINUTE), day: fresh(nowMs, DAY) };
    buckets.set(keyId, b);
  }
  roll(b.minute, nowMs, MINUTE);
  roll(b.day, nowMs, DAY);

  if (rpm && estimate(b.minute, nowMs, MINUTE) >= rpm) {
    return { allowed: false, scope: 'rpm', limit: rpm, retryAfter: retryAfter(b.minute, rpm, nowMs, MINUTE) };
  }
  if (rpd && estimate(b.day, nowMs, DAY) >= rpd) {
    return { allowed: false, scope: 'rpd', limit: rpd, retryAfter: retryAfter(b.day, rpd, nowMs, DAY) };
  }
  b.minute.n++;
  b.day.n++;
  return { allowed: true };
}

export function resetRateLimits() {
  buckets.clear();
}

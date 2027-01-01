// Active health probe: closes circuits without spending a user's request.
//
// Passively, a circuit that has opened only closes when a real request is
// sacrificed as the HALF-OPEN probe -- and if traffic is quiet, a provider
// that recovered an hour ago stays marked sick until someone happens to ask.
// This sends the cheapest possible request (one token, no stream) to each
// provider whose circuit is due for a probe, on a timer, so `auto` learns
// the recovery on its own and the first real request after a quiet spell
// does not pay for the discovery.
//
// The request is aimed at the model that matters: the one `auto` would lead
// with for this provider, not the cheapest row in its catalog. A provider
// that answers a ping on its nano model while its frontier model 404s is not
// healthy for the traffic it will be given, and marking it so sent every
// user request to discover that themselves.
//
// Deliberately narrow: only providers whose circuit is OPEN with the cooldown
// expired (or HALF-OPEN with no probe in flight), a handful of twice-benched
// model pairs, and switched-off keys due for a recheck are touched. A healthy
// provider with healthy models is never probed -- that would be traffic
// against the installer's quota for nothing -- and a provider still inside
// its cooldown is left alone because the window exists precisely so it is
// not re-dialled early.
import { clockNow } from "./lib/clock.js";
import { loadConfig } from './config.js';
import { withCustomProviders } from './custom.js';
import { pickKey, applyKeyPools } from './keypool.js';
import { callUpstream, classify, VERDICT } from './providers/openai.js';
import * as anthropicUp from './providers/anthropic-up.js';
import { tierOf, TIERS } from './router.js';
import {
  snapshot, circuitAllows, claimAttempt, recordSuccess, recordFailure, modelAllows, setKeyDisabled, CIRCUIT
} from './state.js';
import * as repo from './store/repo.js';

export const PROBE_TIMEOUT_MS = 15000;

// One probe request, in the protocol the provider speaks. The ping is built
// OpenAI-shaped here and translated per adapter: an Anthropic-shaped service
// would answer a translated ping too, but the probe has no reason to be the
// one place the adapter layer is bypassed.
function sendPing(provider, apiKey, modelId, signal) {
  const body = { model: modelId, messages: [{ role: 'user', content: 'ping' }], max_tokens: 1, stream: false };
  if (provider.api === 'anthropic') {
    return anthropicUp.callUpstream({ baseUrl: provider.base_url, apiKey, body: anthropicUp.toAnthropicRequest(body, modelId), signal });
  }
  return callUpstream({ baseUrl: provider.base_url, apiKey, body, signal });
}

// Which providers are due, as decided by the same functions the router uses.
export function dueProviders(nowMs = clockNow()) {
  return snapshot()
    .filter((h) => h.circuit === CIRCUIT.OPEN || h.circuit === CIRCUIT.HALF_OPEN)
    .map((h) => h.provider_id)
    .filter((id) => circuitAllows(id, nowMs));
}

// Returns what happened, per provider, for the caller's log line. Never
// throws: a probe is background work and a failure is simply recorded.
export async function probeOpenCircuits(store) {
  const results = [];
  const due = dueProviders();
  if (!due.length) return results;

  const cfg = await probeConfig(store);
  if (!cfg) return results;
  const keyRows = await repo.listProviderKeys(store).catch(() => []);
  // Through the same gate the request path uses: a credential that is switched
  // off must not be the one a probe spends a real request on.
  const keys = applyKeyPools(keyRows);

  for (const providerId of due) {
    const provider = cfg.providers.find((p) => p.provider_id === providerId);
    if (!provider) continue;
    const pool = keys.get(providerId) || [];
    if (!pool.length && !provider.keyless) {
      results.push({ provider_id: providerId, skipped: 'no key' });
      continue;
    }
    const model = pickProbeModel(provider);
    if (!model) { results.push({ provider_id: providerId, skipped: 'no model' }); continue; }
    // Pick first, then claim: a provider whose whole pool is switched off has
    // nobody to probe with here -- the switched-off keys have their own clock
    // (recheckSwitchedOffKeys) -- so do not spend the HALF-OPEN slot pretending
    // we can ask it.
    const picked = pickKey(providerId, pool);
    const keyRef = picked.ref !== undefined ? picked.ref : picked.index;
    if (picked.none) { results.push({ provider_id: providerId, skipped: 'every key switched off' }); continue; }
    if (!claimAttempt(providerId)) { results.push({ provider_id: providerId, skipped: 'probe in flight' }); continue; }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
    const started = clockNow();
    try {
      const res = await sendPing(provider, picked.value, model.model_id, ac.signal);
      const kind = classify(res.status);
      // Read and discard: some providers refuse to reuse a connection whose
      // body was never consumed.
      try { await res.text(); } catch (_) {}
      if (kind === VERDICT.OK) {
        recordSuccess(providerId, keyRef, { modelId: model.model_id, latencyMs: clockNow() - started });
        results.push({ provider_id: providerId, model_id: model.model_id, ok: true, status: res.status });
      } else {
        recordFailure(providerId, keyRef, kind, 'probe: HTTP ' + res.status, { modelId: model.model_id });
        results.push({ provider_id: providerId, model_id: model.model_id, ok: false, status: res.status, kind });
      }
    } catch (err) {
      recordFailure(providerId, keyRef, 'transport', 'probe: ' + (err && err.message), { modelId: model.model_id });
      results.push({ provider_id: providerId, model_id: model.model_id, ok: false, kind: 'transport' });
    } finally {
      clearTimeout(timer);
    }
  }
  return results;
}

// The model to close a circuit with: the one `auto` actually leads with.
// Not-sidelined first -- a pair that is itself benched gets its verdict from
// the pair recheck below, not from re-proving a provider's health -- then
// free (the probe must not spend paid quota), then the catalog's quality
// band, then admin-recommended, then the smallest context among equals. A
// provider whose every model is sidelined is still probed -- that is exactly
// the case a probe exists for.
function pickProbeModel(provider) {
  const providerId = provider.provider_id;
  // TIERS runs best -> worst, so a lower index is a stronger band.
  const tierRank = (m) => { const at = TIERS.indexOf(tierOf(m)); return at === -1 ? TIERS.length : at; };
  return provider.models
    .slice()
    .sort((a, b) =>
      (modelAllows(providerId, b.model_id) - modelAllows(providerId, a.model_id)) ||
      ((b.free ? 1 : 0) - (a.free ? 1 : 0)) ||
      (tierRank(a) - tierRank(b)) ||
      ((b.recommended ? 1 : 0) - (a.recommended ? 1 : 0)) ||
      ((a.context_window || 0) - (b.context_window || 0)) ||
      String(a.model_id).localeCompare(String(b.model_id)))[0] || null;
}

// The cheapest model the provider carries. Used where the verdict is about
// the CREDENTIAL rather than about routing -- a switched-off key only has to
// be presented again, and doing it against the least valuable model keeps a
// background recheck from spending anything a real request would have wanted.
function cheapestModel(provider) {
  const providerId = provider.provider_id;
  return provider.models
    .slice()
    .sort((a, b) =>
      (modelAllows(providerId, b.model_id) - modelAllows(providerId, a.model_id)) ||
      ((b.free ? 1 : 0) - (a.free ? 1 : 0)) ||
      ((a.context_window || 0) - (b.context_window || 0)))[0];
}

/* ---------- benched pairs: asked again without a user's request ---------- */

// A pair that has benched itself twice is a repeat offender, not a blip, and
// its bench now doubles each time -- which is right for the caller (nothing
// lands on it) and wrong for the model (a recovered deployment would sit
// unasked for up to the cap, and during a quiet spell nobody asks it even
// after the bench expires). So the probe re-asks a repeat offender just
// before its window closes: one token, on that pair, no user in the loop.
// A pair that answers is back in service; one that refuses gets its bench
// extended by the same doubling, so a permanently dead model costs one
// probe per (lengthening) window and nothing more.
export const SIDELINED_RECHECKS_PER_RUN = 5;
// How far past now a bench may still run and have the recheck pull it
// forward -- one cron tick, so the ask lands at the tail of the window
// rather than an interval early.
export const SIDELINED_LOOKAHEAD_MS = 5 * 60 * 1000;

export function dueSidelinedPairs(nowMs = clockNow(), lookaheadMs = SIDELINED_LOOKAHEAD_MS) {
  const due = [];
  for (const s of snapshot()) {
    // A provider whose circuit is not closed is handled by the circuit probe,
    // which now aims at this same provider's head model anyway.
    if (s.circuit === CIRCUIT.OPEN || s.circuit === CIRCUIT.HALF_OPEN) continue;
    for (const m of s.models || []) {
      if ((m.fail_count | 0) < 2) continue;
      // A bench still well in the future is not due; one that has expired (or
      // never got probed during a quiet spell) is, as is one closing within
      // the next tick. A pair with no failures behind its bench -- a
      // single transient -- stays out of this set and recovers on its own.
      if (m.cooldown_until && Date.parse(m.cooldown_until) > nowMs + lookaheadMs) continue;
      due.push({ provider_id: s.provider_id, model_id: m.model_id });
    }
  }
  return due;
}

// Returns what happened per pair; never throws, same contract as the rest
// of this file.
export async function recheckSidelinedPairs(store, { nowMs = clockNow() } = {}) {
  const results = [];
  const due = dueSidelinedPairs(nowMs);
  if (!due.length) return results;
  const cfg = await probeConfig(store);
  if (!cfg) return results;
  const keyRows = await repo.listProviderKeys(store).catch(() => []);
  const pools = applyKeyPools(keyRows);

  for (const item of due.slice(0, SIDELINED_RECHECKS_PER_RUN)) {
    const providerId = item.provider_id;
    const provider = cfg.providers.find((p) => p.provider_id === providerId);
    const model = provider && (provider.models || []).find((m) => m.model_id === item.model_id);
    // Gone from the catalog: the pair cannot be re-asked, and the stale
    // verdict ages out of the routing state on its own.
    if (!provider || !model) { results.push(Object.assign({}, item, { skipped: 'not in catalog' })); continue; }
    const pool = pools.get(providerId) || [];
    if (!pool.length && !provider.keyless) { results.push(Object.assign({}, item, { skipped: 'no key' })); continue; }
    const picked = pickKey(providerId, pool);
    const keyRef = picked.ref !== undefined ? picked.ref : picked.index;
    if (picked.none) { results.push(Object.assign({}, item, { skipped: 'every key switched off' })); continue; }

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
    const started = clockNow();
    let kind = 'transport';
    let status = 0;
    try {
      const res = await sendPing(provider, picked.value, item.model_id, ac.signal);
      status = res.status;
      kind = classify(res.status);
      try { await res.text(); } catch (_) {}
    } catch (_) {
      kind = 'transport';
    } finally {
      clearTimeout(timer);
    }

    if (kind === VERDICT.OK) {
      // The pair serves again: recordSuccess clears its bench, and the
      // provider's circuit gets what it has always got from a success.
      recordSuccess(providerId, keyRef, { modelId: item.model_id, latencyMs: clockNow() - started });
      results.push(Object.assign({}, item, { ok: true, status, unbenched: true }));
      continue;
    }
    if (kind === 'transport') {
      // Our networking, not their model: the bench is left to expire on its
      // own clock rather than extended by something it says nothing about.
      results.push(Object.assign({}, item, { ok: false, kind }));
      continue;
    }
    // Any real verdict is recorded through the same gate a user request
    // would: a refusal re-benches (with the doubling), a 429 parks the key
    // and leaves the bench to its own clock, a dead key is disabled on its
    // own strikes. Nothing here invents a second accounting.
    recordFailure(providerId, keyRef, kind, 'pair probe: HTTP ' + status, { modelId: item.model_id, status, nowMs: clockNow() });
    results.push(Object.assign({}, item, { ok: false, kind, status, still_benched: true }));
  }
  return results;
}

/* ---------- switched-off keys: asked again on their own clock ---------- */

// A credential the gateway switched off is not gone for good: a key that was
// suspended and reinstated, or a 403 that was really a billing hiccup, comes
// back. Asking with a user's request would put the latency of a known-dead call
// on someone's prompt, so the ask happens here instead -- one cheap request per
// key, out of band, on a backoff that doubles from an hour to a day. A key that
// stays banned costs one request a day; one that recovers is serving again
// within the hour. Nothing else is ever asked: a key the installer switched off
// in the panel is theirs, and stays off until they say otherwise.
export const RECHECK_BACKOFF_MS = [1, 2, 4, 8, 16, 24].map((h) => h * 60 * 60 * 1000);
// Bounded per run so a pool of many dead keys cannot stretch one cron tick.
export const RECHECKS_PER_RUN = 5;

export function nextRecheckAt(tries, nowMs = clockNow()) {
  const step = RECHECK_BACKOFF_MS[Math.min(Math.max(tries | 0, 0), RECHECK_BACKOFF_MS.length - 1)];
  return new Date(nowMs + step).toISOString();
}

export function dueSwitchedOffKeys(keyRows, nowMs = clockNow()) {
  const due = [];
  for (const row of keyRows || []) {
    (row.meta || []).forEach((m, i) => {
      if (!m || !m.off || !m.auto) return;
      if (m.retry_at && Date.parse(m.retry_at) > nowMs) return;
      due.push({ row, index: i, keyId: (row.ids && row.ids[i]) || null, meta: m });
    });
  }
  return due;
}

// Returns what happened per key; never throws.
export async function recheckSwitchedOffKeys(store, { nowMs = clockNow() } = {}) {
  const results = [];
  const keyRows = await repo.listProviderKeys(store).catch(() => []);
  const due = dueSwitchedOffKeys(keyRows, nowMs);
  if (!due.length) return results;
  const cfg = await probeConfig(store);
  if (!cfg) return results;
  applyKeyPools(keyRows);

  for (const { row, index, keyId, meta } of due.slice(0, RECHECKS_PER_RUN)) {
    const providerId = row.provider_id;
    // Address the credential by its stable id when the pool carries one, so
    // the recheck cannot land on a different key if the pool is edited mid-run.
    const ref = keyId || index;
    const flagTarget = keyId ? { id: keyId } : { index };
    const provider = cfg.providers.find((p) => p.provider_id === providerId);
    if (!provider) { results.push({ provider_id: providerId, key_index: index, skipped: 'provider not in catalog' }); continue; }
    const model = cheapestModel(provider);
    if (!model) { results.push({ provider_id: providerId, key_index: index, skipped: 'no model' }); continue; }

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
    const started = clockNow();
    let kind = 'transport';
    let status = 0;
    try {
      const res = await sendPing(provider, row.keys[index], model.model_id, ac.signal);
      status = res.status;
      kind = classify(res.status);
      try { await res.text(); } catch (_) {}
    } catch (_) {
      kind = 'transport';
    } finally {
      clearTimeout(timer);
    }

    if (kind === VERDICT.BAD_KEY) {
      // Still refused. Ask again later, and later still each time.
      const tries = (meta.tries | 0) + 1;
      const retryAt = nextRecheckAt(tries, nowMs);
      await repo.setKeyFlags(store, providerId, [{ ...flagTarget, off: true, why: meta.why, auto: true, tries, retry_at: retryAt }]).catch(() => {});
      results.push({ provider_id: providerId, key_index: index, ok: false, status, still_off: true, tries, next_check: retryAt });
      continue;
    }
    if (kind === 'transport' || kind === VERDICT.SERVER || kind === VERDICT.TRANSIENT) {
      // The service was not there to ask, so nothing was learned about the
      // credential. Same rung of the backoff, an hour from now, rather than
      // every five minutes for as long as the provider is down.
      const retryAt = nextRecheckAt(0, nowMs);
      await repo.setKeyFlags(store, providerId, [{ ...flagTarget, off: true, why: meta.why, auto: true, tries: meta.tries | 0, retry_at: retryAt }]).catch(() => {});
      results.push({ provider_id: providerId, key_index: index, ok: false, status, kind, still_off: true, next_check: retryAt });
      continue;
    }
    // Anything else -- a 200, or a 429 / 404 / 4xx about the quota, the model
    // or the request rather than the credential -- means the service knows this
    // key again. Back in the pool, in storage first so every isolate sees it,
    // then here so this one does not wait for the next request to notice.
    await repo.setKeyFlags(store, providerId, [{ ...flagTarget, off: false }]).catch(() => {});
    setKeyDisabled(providerId, ref, false);
    if (kind === VERDICT.OK) recordSuccess(providerId, ref, { modelId: model.model_id, latencyMs: clockNow() - started });
    results.push({ provider_id: providerId, key_index: index, ok: true, status, switched_on: true });
  }
  return results;
}

// The catalog plus the installer's own services (src/custom.js): a custom
// endpoint earns the same circuit probes and key rechecks as a catalog one.
async function probeConfig(store) {
  const cfg = await loadConfig(store).catch(() => null);
  if (!cfg) return null;
  const settings = await repo.getSettings(store).catch(() => ({}));
  const merged = withCustomProviders(cfg, settings);
  // Account services (kiro, qoder) are never probed: every probe is a real
  // generation that spends the account's own credit. Their health is learned
  // from the traffic they serve, and a circuit there re-opens through the
  // next user request (attemptOne tries open circuits last, not never).
  merged.providers = merged.providers.filter((p) => p.api !== 'kiro' && p.api !== 'qoder');
  return merged;
}

// Tests ONE specific credential in a provider's key pool (by stable id or
// index) without exposing the secret. Reuses sendPing so OpenAI, Anthropic,
// and Gemini-shaped providers are all tested in their native protocol.
export async function testProviderKey(store, providerId, { id = '', index = -1 } = {}) {
  const cfg = await probeConfig(store);
  if (!cfg) return { ok: false, status: 0, error: 'gateway config not loaded' };
  const provider = cfg.providers.find((p) => p.provider_id === providerId);
  if (!provider) return { ok: false, status: 0, error: 'provider not found' };
  const model = cheapestModel(provider);
  if (!model) return { ok: false, status: 0, error: 'no model on this provider' };

  const keyRows = await repo.listProviderKeys(store).catch(() => []);
  const row = keyRows.find((r) => r.provider_id === providerId);
  if (!row || !Array.isArray(row.keys) || !row.keys.length) {
    return { ok: false, status: 0, error: 'no keys stored for this provider' };
  }
  let idx = -1;
  if (id && Array.isArray(row.meta)) {
    idx = row.meta.findIndex((m) => m && m.id === id);
  }
  if (idx < 0 && Number.isInteger(index) && index >= 0 && index < row.keys.length) {
    idx = index;
  }
  if (idx < 0 || !row.keys[idx]) {
    return { ok: false, status: 0, error: 'key not found in pool' };
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), PROBE_TIMEOUT_MS);
  const started = clockNow();
  try {
    const res = await sendPing(provider, row.keys[idx], model.model_id, ac.signal);
    const ms = clockNow() - started;
    const status = res.status;
    const kind = classify(status);
    let bodyText = '';
    try { bodyText = await res.text(); } catch (_) {}
    let detail = '';
    try {
      const j = JSON.parse(bodyText);
      detail = (j && j.error && (j.error.message || j.error)) || '';
    } catch (_) {
      detail = bodyText.trim().slice(0, 140);
    }
    if (status >= 200 && status < 300) {
      return { ok: true, status, kind, latency_ms: ms, model_id: model.model_id };
    }
    const msg = status === 429
      ? 'Rate limited (429) — key accepted'
      : status === 401 || status === 403
        ? 'Auth refused (HTTP ' + status + ')' + (detail ? ': ' + String(detail).slice(0, 100) : '')
        : 'HTTP ' + status + (detail ? ': ' + String(detail).slice(0, 100) : '');
    return { ok: false, status, kind, latency_ms: ms, model_id: model.model_id, rate_limited: status === 429, error: msg };
  } catch (err) {
    const ms = clockNow() - started;
    return {
      ok: false, status: 0, kind: 'transport', latency_ms: ms, model_id: model.model_id,
      error: (err && err.name === 'AbortError') ? 'Request timed out' : String((err && err.message) || err || 'Network error').slice(0, 120)
    };
  } finally {
    clearTimeout(timer);
  }
}

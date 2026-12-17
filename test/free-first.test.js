// The free-capacity scheduler: what is actually free, free before paid,
// per-key learned quota, the daily paid cap, and the Free-plan reserve.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createSqliteStore } from '../src/store/sqlite-store.js';
import { migrate } from '../src/store/migrate.js';
import { buildIndex, rankAuto, resolve, resetPointers } from '../src/router.js';
import {
  resetState, noteRequest, quotaHeadroom, quotaAllows, aggregateLearnedQuota,
  setProviderKeyHashes, noteLearnedQuota, hydrateQuotaLearned, freeCapacityAllows
} from '../src/state.js';
import { keyFingerprint } from '../src/keypool.js';
import { quotaHeaders } from '../src/inference.js';
import { freeClassOf } from '../src/lib/free.js';
import { createApp } from '../src/app.js';
import { issueApiKey } from '../src/auth.js';
import * as repo from '../src/store/repo.js';
import { resetConfigCache } from '../src/config.js';
import { installClock, resetAll } from './helpers.js';

const DIR = './test/.tmp-free';

let store;
const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const HOUR = 3600000;

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/free.db');
  await migrate(store);
});

after(() => {
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

beforeEach(() => {
  resetAll();
});

/* ---------------- effective free ---------------- */

test('free classification follows the evidence, most specific first', () => {
  assert.deepEqual(freeClassOf({ model_id: 'm', input_price: 5, free_override: true }), { free: true, source: 'override' });
  assert.deepEqual(freeClassOf({ model_id: 'm:free', input_price: 5 }), { free: true, source: 'variant_free' });
  assert.deepEqual(freeClassOf({ model_id: 'm', input_price: 5, output_price: 0, free: true }), { free: false, source: 'price' });
  assert.deepEqual(freeClassOf({ model_id: 'm', input_price: 0, output_price: 0, free: false }), { free: true, source: 'zero_price' });
  assert.deepEqual(freeClassOf({ model_id: 'm', free: true }), { free: true, source: 'assumed_free' });
  assert.deepEqual(freeClassOf({ model_id: 'm', free: false }), { free: false, source: 'paid_unpriced' });
  assert.deepEqual(freeClassOf({ model_id: 'm', free_override: false, free: true }), { free: false, source: 'paid_unpriced' });
});

/* ---------------- free first ---------------- */

const M = (id, band, extra = {}) => ({ model_id: id, key: id, tags: [band], ...extra });

test('free candidates lead when free-first is on, and the paid one can still lead when off', () => {
  const index = buildIndex({
    providers: [
      { provider_id: 'paidp', base_url: 'http://x', keyless: true, models: [M('paid-strong', 'frontier', { free: false, input_price: 3, output_price: 9, recommended: true, context_window: 128000 })] },
      { provider_id: 'freep', base_url: 'http://x', keyless: true, models: [M('free-small', 'small', { free: true })] }
    ], aliases: []
  });
  resetPointers();
  const on = rankAuto(index, { providerKeys: new Map(), freeFirst: true }, 'balanced');
  assert.equal(on[0].model.model_id, 'free-small');
  resetPointers();
  const off = rankAuto(index, { providerKeys: new Map(), freeFirst: false }, 'balanced');
  assert.equal(off[0].model.model_id, 'paid-strong', 'without the flag the score decides');
});

test('freeOnly never falls back to a paid candidate', () => {
  const index = buildIndex({
    providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [M('paid', 'mid', { free: false, input_price: 1 })] }], aliases: []
  });
  const out = rankAuto(index, { providerKeys: new Map(), freeOnly: true }, 'free');
  assert.equal(out.length, 0);
});

/* ---------------- rotation ---------------- */

test('ten providers of one model share thirty turns evenly', () => {
  const providers = [];
  for (let i = 0; i < 10; i++) providers.push({ provider_id: 'p' + String(i).padStart(2, '0'), base_url: 'http://x', keyless: true, models: [M('shared', 'mid', { free: true })] });
  const index = buildIndex({ providers, aliases: [] });
  resetPointers();
  const counts = new Map();
  for (let i = 0; i < 30; i++) {
    const first = resolve(index, 'prism', { providerKeys: new Map(), promptTokens: 500 }).candidates[0];
    const pid = first.provider.provider_id;
    counts.set(pid, (counts.get(pid) || 0) + 1);
    noteRequest(pid, first.model.model_id, 0);
  }
  const values = [...counts.values()];
  assert.equal(counts.size, 10, 'every provider took a turn');
  assert.ok(Math.max(...values) - Math.min(...values) <= 1, 'max-min <= 1: ' + JSON.stringify([...counts]));
});

/* ---------------- learned quota ---------------- */

test('two keys with five remaining each give headroom of ten, never twenty', () => {
  installClock(NOW);
  const a = keyFingerprint('sk-key-a');
  const b = keyFingerprint('sk-key-b');
  assert.notEqual(a, b);
  assert.ok(!a.includes('sk-key-a'), 'the fingerprint is not the key');
  setProviderKeyHashes('p', [a, b]);
  const reset = new Date(NOW + HOUR).toISOString();
  noteLearnedQuota('p', a, 'm', { limit_requests: 10, remaining_requests: 5, window_reset_at: reset }, NOW);
  noteLearnedQuota('p', b, 'm', { limit_requests: 10, remaining_requests: 5, window_reset_at: reset }, NOW);

  const agg = aggregateLearnedQuota('p', 'm', NOW);
  assert.equal(agg.remReq, 10, 'summed per key, not limit x keyCount = 20');
  assert.equal(agg.limReq, 20);
  assert.equal(quotaHeadroom('p', 'm', { key: 'm' }, 2, NOW), 0.5);
});

test('spent learned quota blocks, and the reset time brings it back', () => {
  const clock = installClock(NOW);
  const a = keyFingerprint('sk-a');
  setProviderKeyHashes('p', [a]);
  noteLearnedQuota('p', a, 'm', { limit_requests: 5, remaining_requests: 0, window_reset_at: new Date(NOW + HOUR).toISOString() }, NOW);
  assert.equal(quotaAllows('p', 'm', { key: 'm' }, 1, NOW), false);
  clock.advance(HOUR + 1);
  assert.equal(quotaAllows('p', 'm', { key: 'm' }, 1, clock.now()), true, 'the window rolled over');
});

test('learned limits win over declared ones', () => {
  const a = keyFingerprint('sk-a');
  setProviderKeyHashes('p', [a]);
  noteLearnedQuota('p', a, 'm', { limit_requests: 2, remaining_requests: 2 }, NOW);
  // The catalog says 1000 rpm; the upstream said 2. Two is the truth.
  assert.equal(quotaHeadroom('p', 'm', { key: 'm', rpm: 1000 }, 1, NOW), 1);
});

test('learned quota rehydrates on a cold start from quota_learned rows', async () => {
  const hash = keyFingerprint('sk-persist');
  await repo.upsertQuotaLearned(store, [{
    provider_id: 'p', key_hash: hash, model_key: 'm', limit_requests: 7, remaining_requests: 3,
    window_reset_at: new Date(NOW + HOUR).toISOString(), source: 'header', updated_at: new Date(NOW).toISOString()
  }]);
  const rows = await repo.loadQuotaLearned(store);
  assert.equal(rows.length, 1);
  hydrateQuotaLearned(rows);
  setProviderKeyHashes('p', [hash]);
  assert.equal(aggregateLearnedQuota('p', 'm', NOW).remReq, 3);
  // Nothing in the stored row is the credential itself.
  const dump = JSON.stringify(rows);
  assert.ok(!dump.includes('sk-persist'));
  assert.equal(rows[0].key_hash, hash);
});

test('quota headers are read without touching the body', () => {
  const headers = new Headers({
    'x-ratelimit-limit-requests': '60',
    'x-ratelimit-remaining-requests': '12',
    'x-ratelimit-limit-tokens': '200000',
    'x-ratelimit-remaining-tokens': '9000',
    'x-ratelimit-reset-requests': '6m0s'
  });
  installClock(NOW);
  const res = { headers };
  const seen = quotaHeaders(res);
  assert.equal(seen.limit_requests, 60);
  assert.equal(seen.remaining_requests, 12);
  assert.equal(seen.limit_tokens, 200000);
  assert.equal(seen.remaining_tokens, 9000);
  assert.equal(seen.window_reset_at, new Date(NOW + 360000).toISOString());
});

/* ---------------- paid cap ---------------- */

test('the daily cap is atomic: five concurrent holds, capacity for one', async () => {
  const day = '2026-01-15';
  const out = await Promise.all(Array.from({ length: 5 }, () =>
    repo.reservePaidSpend(store, { dayUtc: day, usd: 0.01, cap: 0.01, at: NOW })));
  assert.equal(out.filter((r) => r.ok).length, 1, 'exactly one hold won');

  const row = await repo.getPaidSpend(store, day);
  assert.equal(Number(row.reserved_usd.toFixed(6)), 0.01);

  // Settling at actual cost frees the hold and records the spend.
  await repo.settlePaidSpend(store, { dayUtc: day, reserved: 0.01, actual: 0.004, at: NOW });
  const after = await repo.getPaidSpend(store, day);
  assert.equal(Number(after.reserved_usd.toFixed(6)), 0);
  assert.equal(Number(after.spent_usd.toFixed(6)), 0.004);

  // 0.006 more still fits; 0.007 does not.
  assert.equal((await repo.reservePaidSpend(store, { dayUtc: day, usd: 0.006, cap: 0.01, at: NOW })).ok, true);
  assert.equal((await repo.reservePaidSpend(store, { dayUtc: day, usd: 0.007, cap: 0.01, at: NOW })).ok, false);

  // A new UTC day starts clean.
  assert.equal((await repo.reservePaidSpend(store, { dayUtc: '2026-01-16', usd: 0.01, cap: 0.01, at: NOW })).ok, true);
});

test('a cap of zero disables the paid reserve entirely', async () => {
  const day = '2026-02-01';
  assert.equal((await repo.reservePaidSpend(store, { dayUtc: day, usd: 0.001, cap: 0, at: NOW })).ok, false);
  assert.equal((await repo.reservePaidSpend(store, { dayUtc: day, usd: 0.001, cap: 0.001, at: NOW })).ok, true);
});

/* ---------------- global free reserve ---------------- */

test('Free traffic stops at the unreserved share of the free pool', () => {
  installClock(NOW);
  const limits = { rpd: 100, key: 'm' };
  for (let i = 0; i < 74; i++) noteRequest('p', 'm', 0);
  assert.equal(freeCapacityAllows('p', 'm', limits, 1, 25), true, '74 of 75');
  noteRequest('p', 'm', 0);
  assert.equal(freeCapacityAllows('p', 'm', limits, 1, 25), false, 'the 75th fills the Free share');
  // The same pool still has room for a plan that is not reserved against.
  assert.equal(freeCapacityAllows('p', 'm', limits, 1, 0), true);
});

test('an exhausted Free reserve is a 429, not a bare 404', () => {
  installClock(NOW);
  const index = buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [M('m', 'mid', { free: true, rpd: 100 })] }], aliases: [] });
  for (let i = 0; i < 75; i++) noteRequest('p', 'm', 0);
  try {
    resolve(index, 'prism', { providerKeys: new Map(), promptTokens: 5000, allowedBands: ['mid', 'small'], strictBands: true, freeReservePct: 25 });
    assert.fail('should have thrown');
  } catch (err) {
    assert.equal(err.status, 429);
    assert.equal(err.code, 'free_capacity_exhausted');
    assert.ok(err.retryAfter > 0);
  }
});

/* ---------------- reasoning is not free ---------------- */

test('a plain short request puts reasoning models behind non-reasoning ones', () => {
  const index = buildIndex({
    providers: [
      { provider_id: 'think', base_url: 'http://x', keyless: true, models: [{ model_id: 't-1', key: 't1', tags: ['mid'], reasoning: true, free: true }] },
      { provider_id: 'plain', base_url: 'http://x', keyless: true, models: [{ model_id: 'p-1', key: 'p1', tags: ['mid'], free: true }] }
    ], aliases: []
  });
  resetPointers();
  const plain = resolve(index, 'prism', { providerKeys: new Map(), promptTokens: 500 });
  assert.equal(plain.candidates[0].provider.provider_id, 'plain');

  resetPointers();
  const asked = resolve(index, 'prism', { providerKeys: new Map(), promptTokens: 500, wantReasoning: true });
  assert.equal(asked.candidates[0].provider.provider_id, 'think', 'asking for reasoning keeps it at the front');
});

/* ---------------- capacity aggregation ---------------- */

test('capacity counts equal an independent sum over the request log', async () => {
  installClock(NOW);
  const ts = new Date(NOW).toISOString();
  const rows = [
    { p: 'pa', m: 'ma', pt: 100, ct: 20, cost: 0, list: 0.002, status: 200, lat: 100 },
    { p: 'pa', m: 'ma', pt: 50, ct: 10, cost: 0.001, list: 0.001, status: 200, lat: 300 },
    { p: 'pb', m: 'mb', pt: 7, ct: 3, cost: 0, list: 0.004, status: 429, lat: 50 }
  ];
  for (const r of rows) {
    await repo.insertRequestLog(store, {
      ts, api_key_id: 'k', requested_model: 'prism', provider_id: r.p, model_id: r.m,
      status: r.status, latency_ms: r.lat, stream: false, format: 'openai',
      prompt_tokens: r.pt, completion_tokens: r.ct, cost_usd: r.cost, list_usd: r.list
    });
  }
  const out = await repo.capacitySince(store, new Date(NOW - 1000).toISOString());
  const byPair = new Map(out.map((r) => [r.provider_id + '/' + r.model_id, r]));
  const pa = byPair.get('pa/ma');
  assert.equal(pa.requests, 2);
  assert.equal(pa.prompt_tokens, 150);
  assert.equal(pa.completion_tokens, 30);
  assert.equal(Number(pa.cost_usd.toFixed(6)), 0.001);
  assert.equal(Number(pa.list_usd.toFixed(6)), 0.003);
  assert.equal(pa.paid_requests, 1);
  assert.equal(pa.free_requests, 1);
  const pb = byPair.get('pb/mb');
  assert.equal(pb.rate_limited, 1);
  assert.equal(pb.prompt_tokens, 7);
});

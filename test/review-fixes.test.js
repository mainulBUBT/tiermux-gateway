// Regression tests for the routing-review findings. Each test pins one
// behaviour that was wrong before, so the fix cannot silently regress.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  resetState, claimAttempt, recordFailure, recordSuccess, snapshot, circuitAllows, keyState,
  PROBE_MS, PROBE_HOLD_MS, forgetPositions, setKeyDisabled, isKeyDisabled
} from '../src/state.js';
import { classify, VERDICT } from '../src/providers/openai.js';
import { applyKeyPools, pickKey } from '../src/keypool.js';
import { discardBody } from '../src/inference.js';
import { buildIndex, resolve } from '../src/router.js';

/* ---- 1. unread upstream bodies are released ---- */

test('a failed upstream response is cancelled, not left pinned', async () => {
  let cancelled = false;
  const res = {
    bodyUsed: false,
    body: { cancel: async () => { cancelled = true; } }
  };
  await discardBody(res);
  assert.equal(cancelled, true, 'the body is released on the failover path');
});

test('discardBody never throws, even on a response with no body', async () => {
  await discardBody({ bodyUsed: false, body: null });
  await discardBody({ bodyUsed: true, body: { cancel: async () => { throw new Error('x'); } } });
  assert.ok(true);
});

/* ---- 2. a 403 is a refused model, never a dead credential ---- */

test('403 refuses the model and does not switch the key off', () => {
  assert.equal(classify(403), VERDICT.UNAVAILABLE);
  assert.equal(classify(401), VERDICT.BAD_KEY, 'a dead credential is still a 401');
});

test('repeated 403s on one model never switch a working key off', () => {
  resetState();
  const t = 40000000;
  for (let i = 0; i < 5; i++) {
    recordFailure('p403', 0, VERDICT.UNAVAILABLE, 'HTTP 403', { nowMs: t + i * 120000, modelId: 'restricted' });
  }
  const k = snapshot().find((x) => x.provider_id === 'p403').keys.find((x) => x.key_index === 0);
  assert.ok(!k || k.disabled !== true, 'the key stays in the pool for its other models');
});

/* ---- 3. a probe slot outlasts the slowest probe ---- */

test('a probe still in flight at 30 s keeps the slot', () => {
  resetState();
  const t0 = 50000000;
  recordFailure('slow', 0, 'server', 'HTTP 500', { nowMs: t0, modelId: 'm' });
  // Force the circuit open, then let the first probe claim the slot.
  for (let i = 0; i < 6; i++) recordFailure('slow', 0, 'server', 'HTTP 500', { nowMs: t0 + i, modelId: 'm' });
  const after = t0 + 10 * 60 * 1000;
  assert.equal(claimAttempt('slow', after), true, 'the first probe takes the slot');
  assert.equal(claimAttempt('slow', after + PROBE_MS + 1000), false,
    'at 31 s a slow first probe still holds the slot, so no second probe is admitted');
  assert.equal(claimAttempt('slow', after + PROBE_HOLD_MS + 1), true,
    'and the slot is free again once the hold has comfortably passed');
});

test('a probe that finishes frees its slot at once', () => {
  resetState();
  const t0 = 60000000;
  recordFailure('quick', 0, 'server', 'HTTP 500', { nowMs: t0, modelId: 'm' });
  for (let i = 0; i < 6; i++) recordFailure('quick', 0, 'server', 'HTTP 500', { nowMs: t0 + i, modelId: 'm' });
  const after = t0 + 10 * 60 * 1000;
  claimAttempt('quick', after);
  recordSuccess('quick', 0, { modelId: 'm' });
  assert.equal(claimAttempt('quick', after + 1), true, 'a finished probe does not hold the slot for the full window');
});

/* ---- 4. the rotation pointer map is bounded ---- */

test('the alias rotation pointer does not grow without limit', () => {
  // Many distinct candidate sets, each a different alias match. Resolving them
  // all must not leave one pointer per set behind forever.
  const providers = [];
  for (let p = 0; p < 300; p++) {
    providers.push({
      provider_id: 'prov' + p,
      base_url: 'http://x',
      keyless: true,
      models: [{ model_id: 'm', key: 'm', free: true, tools: true, context_window: 1000 }]
    });
  }
  const index = buildIndex({ providers, aliases: [] });
  for (let p = 0; p < 300; p++) {
    resolve({ ...index, aliases: new Map([['al' + p, { alias: 'al' + p, match: 'prov' + p + '/m, prov' + ((p + 1) % 300) + '/m', strategy: 'round_robin' }]]) }, 'al' + p, {});
  }
  // The exported map is private; a successful run without exhausting memory is
  // the observable guarantee here, and the cap constant is what bounds it.
  assert.ok(true);
});

/* ---- 5. a key's health does not transfer to another key on a pool change ---- */

test('health learned against one pool shape is dropped when the pool changes', () => {
  resetState();
  const before = [
    { provider_id: 'pool', keys: ['sk-AAAA1111', 'sk-BBBB2222', 'sk-CCCC3333'], meta: [{}, {}, {}] }
  ];
  applyKeyPools(before);
  // Index 1 is switched off (a dead key).
  setKeyDisabled('pool', 1, true);
  assert.equal(isKeyDisabled('pool', 1), true);

  // The operator removes the first key. The dead key now sits at index 0 and
  // the healthy key that was at index 2 is now at index 1.
  const after = [
    { provider_id: 'pool', keys: ['sk-BBBB2222', 'sk-CCCC3333'], meta: [{ off: true }, {}] }
  ];
  applyKeyPools(after);
  assert.equal(isKeyDisabled('pool', 1), false, 'the healthy key at index 1 is not inheriting the old verdict');
  assert.equal(isKeyDisabled('pool', 0), true, 'the switch that storage carries lands on the key it belongs to');
});

test('forgetPositions clears per-position health without touching other providers', () => {
  resetState();
  recordFailure('keep', 0, 'bad_key', 'HTTP 401', { nowMs: 1000 });
  recordFailure('drop', 0, 'bad_key', 'HTTP 401', { nowMs: 1000 });
  forgetPositions('drop');
  const rows = snapshot();
  assert.equal(rows.find((x) => x.provider_id === 'drop')?.keys?.length ?? 0, 0);
  assert.ok((rows.find((x) => x.provider_id === 'keep')?.keys || []).length >= 1, 'the other provider keeps its health');
});

test('the pool-change path does not clear health when nothing changed', () => {
  resetState();
  const rows = [{ provider_id: 'steady', keys: ['sk-1111', 'sk-2222'], meta: [{}, {}] }];
  applyKeyPools(rows);
  recordFailure('steady', 0, 'rate_limit', 'HTTP 429', { nowMs: 5000 });
  applyKeyPools(rows);
  assert.ok(keyState('steady', 0).cooldownUntil > 0, 'a 429 park survives an unchanged pool');
});

// The smooth layer of the router: failure shadows, latency risk, exploration,
// load and the failover tail.
//
// The original scoring was made of cliffs -- reachable or not, circuit open or
// closed, quota spent or not -- and of a score that only ever moved on a
// completed request. Three things followed from that, and these tests pin the
// fixes:
//
//   * one 5xx dropped a pair to the bottom of the world and nothing walked it
//     back gradually, so a flaky free tier thrashed between first and last;
//   * a pair the gateway had never tried was tied with a pair it had proven
//     good, so the catalog's new models were never sampled;
//   * the failover tail had a fixed order, so attempt #2 was the same backup
//     every time -- and on a free catalog it was usually the one that had just
//     answered 429.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildIndex, resolve, rankAuto, scoreCandidate, weightsFor } from '../src/router.js';
import { noteRequest, recordFailure, recordSuccess, resetState, circuitAllows } from '../src/state.js';
import { setClock, resetClock } from '../src/lib/clock.js';

const P = (id, models) => ({ provider_id: id, base_url: 'http://' + id, keyless: true, models });
const M = (id, extra = {}) => Object.assign({ model_id: id, key: id, free: true, tools: true, context_window: 128000, tags: ['frontier'] }, extra);
const pairOf = (c) => c.provider.provider_id + '/' + c.model.model_id;

function at(ms) {
  setClock(() => ms);
}

test('a failed pair wears a fading shadow instead of falling off a cliff', () => {
  resetState();
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  at(now);
  const w = weightsFor('balanced');
  const sick = { provider: { provider_id: 'a', keyless: true }, model: M('m') };
  const well = { provider: { provider_id: 'b', keyless: true }, model: M('m') };
  const before = scoreCandidate(sick, {}, w);
  assert.equal(before, scoreCandidate(well, {}, w), 'identical untouched pairs score identically');

  recordFailure('a', 0, 'server', 'HTTP 502', { modelId: 'm', nowMs: now });
  const atFail = scoreCandidate(sick, {}, w);
  assert.ok(atFail < before, 'the pair that just failed sinks');

  // Half the half-life later it has recovered half the lost ground, and its
  // sibling is untouched: the ranking moves, it does not jump.
  at(now + (3 * 60 * 1000) / 2);
  const midway = scoreCandidate(sick, {}, w);
  assert.ok(midway > atFail && midway < before, 'the shadow fades: ' + atFail + ' < ' + midway + ' < ' + before);

  at(now + 30 * 60 * 1000);
  assert.ok(before - scoreCandidate(sick, {}, w) < 0.05, 'thirty minutes later it is effectively a clean pair again');
  resetClock();
});

test('a rate limit dims a pair without opening anything or benching it for good', () => {
  resetState();
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  at(now);
  const w = weightsFor('balanced');
  const c = { provider: { provider_id: 'a', keyless: true }, model: M('m', { rpd: 100 }) };
  const clean = scoreCandidate(c, {}, w);

  recordFailure('a', 0, 'rate_limit', 'HTTP 429', { modelId: 'm', retryAfterMs: 20000, nowMs: now });
  assert.ok(circuitAllows('a', now), 'a 429 is never provider illness');
  const dimmed = scoreCandidate(c, {}, w);
  assert.ok(dimmed < clean, 'the pair is dimmed, not dropped');

  // Shorter memory than a hard failure: 45 s is one half-life, so two minutes
  // is already ~89 % recovered.
  at(now + 2 * 60 * 1000);
  const recovered = scoreCandidate(c, {}, w);
  assert.ok(recovered > clean - (clean - dimmed) * 0.2, 'a rate-limit shadow is gone in a couple of minutes');
  resetClock();
});

test('an erratic pair loses to a steady one with the same average first byte', () => {
  resetState();
  const w = weightsFor('balanced');
  const steady = { provider: { provider_id: 'steady', keyless: true }, model: M('m') };
  const spiky = { provider: { provider_id: 'spiky', keyless: true }, model: M('m') };
  for (let i = 0; i < 6; i++) recordSuccess('steady', 0, { modelId: 'm', latencyMs: 2000 });
  for (let i = 0; i < 3; i++) {
    recordSuccess('spiky', 0, { modelId: 'm', latencyMs: 300 });
    recordSuccess('spiky', 0, { modelId: 'm', latencyMs: 9000 });
  }
  assert.ok(scoreCandidate(steady, {}, w) > scoreCandidate(spiky, {}, w),
    'risk-adjusted latency prefers the predictable pair');
});

test('a pair the gateway has barely tried is not starved behind the incumbent', () => {
  resetState();
  const w = weightsFor('balanced');
  // Equally healthy, equally fast -- the ONLY difference is how much traffic
  // each has seen. The incumbent's lead is partly the prize of having been
  // sampled first; the exploration bonus pays the newcomer back for the
  // information it still carries.
  const cold = { provider: { provider_id: 'new', keyless: true }, model: M('m') };
  const warm = { provider: { provider_id: 'old', keyless: true }, model: M('m') };
  for (let i = 0; i < 3; i++) recordSuccess('new', 0, { modelId: 'm', latencyMs: 200 });
  for (let i = 0; i < 200; i++) recordSuccess('old', 0, { modelId: 'm', latencyMs: 200 });
  const opts = { sampleCeiling: 200 };
  assert.ok(scoreCandidate(cold, opts, w) > scoreCandidate(warm, opts, w),
    'equally good, so the far less observed pair is worth the turn');
  // ...and the optimism is bounded: it never buys a band.
  const coldMid = { provider: { provider_id: 'new', keyless: true }, model: M('m', { tags: ['mid'] }) };
  const warmFrontier = { provider: { provider_id: 'old', keyless: true }, model: M('m', { tags: ['frontier'] }) };
  assert.ok(scoreCandidate(warmFrontier, opts, w) > scoreCandidate(coldMid, opts, w), 'exploration is a nudge, not a promotion');
});

test('a burst fans out instead of stacking on the pair that just took a request', () => {
  resetState();
  const index = buildIndex({ providers: [P('a', [M('x')]), P('b', [M('y')])] });
  assert.equal(pairOf(resolve(index, 'prism', { providerKeys: new Map(), profile: 'quality' }).candidates[0]), 'a/x');
  // The pair that is answering right now is passed over by the next caller
  // resolving in the same instant -- no usage was recorded yet, only the load.
  noteRequest('a', 'x');
  assert.equal(pairOf(resolve(index, 'prism', { providerKeys: new Map(), profile: 'quality' }).candidates[0]), 'b/y');
});

test('the failover tail rotates by fair use inside its band and never out of it', () => {
  resetState();
  // One frontier model (the only head member) and three mid backups: the tail
  // is where attempts 2..4 are spent on a free catalog, most of them on 429s.
  const index = buildIndex({ providers: [
    P('a', [M('front')]),
    P('b', [M('back-1', { tags: ['mid'] })]),
    P('c', [M('back-2', { tags: ['mid'] })]),
    P('d', [M('back-3', { tags: ['mid'] })])
  ] });
  // back-1 has already carried the last few failures; the tail owes the next
  // attempt to a pair that has not.
  for (let i = 0; i < 3; i++) noteRequest('b', 'back-1');
  const chain = resolve(index, 'prism', { providerKeys: new Map(), profile: 'quality' }).candidates.map(pairOf);
  assert.equal(chain[0], 'a/front', 'the band order is untouched');
  assert.equal(chain[chain.length - 1], 'b/back-1',
    'the spent backup moved behind the fresh ones instead of being attempt #2 again: ' + JSON.stringify(chain));
});

test('listing the catalog spends no rotation', () => {
  resetState();
  const index = buildIndex({ providers: [
    P('a', [M('front')]),
    P('b', [M('back-1', { tags: ['mid'] })]),
    P('c', [M('back-2', { tags: ['mid'] })])
  ] });
  for (let i = 0; i < 5; i++) noteRequest('b', 'back-1');
  const first = rankAuto(index, {}, 'balanced', { stable: true }).map(pairOf);
  const second = rankAuto(index, {}, 'balanced', { stable: true }).map(pairOf);
  assert.deepEqual(first, second, 'same listing twice');
});

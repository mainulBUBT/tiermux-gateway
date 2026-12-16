// Weights on a mapping, and the budget-aware strategy.
//
// A name of yours can be served by N backends. "N" is a chain, but a chain
// says nothing about how the traffic should be divided, and the operator often
// knows: one provider carries the bulk of the free tier, another is a paid
// fallback. A weight is that knowledge, expressed where it already lives -- on
// the mapping's pairs -- and these tests pin what it must mean: the share of
// turns, not a cosmetic duplicate, and never a stale backend appearing twice in
// the queue the executor walks.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildIndex, resolve } from '../src/router.js';
import { normalizeCustomProvider } from '../src/custom.js';
import { noteRequest } from '../src/state.js';

const PROVIDERS = [
  { provider_id: 'alpha', display_name: 'Alpha', base_url: 'https://alpha.test', models: [{ model_id: 'm', free: true, rpm: 100 }] },
  { provider_id: 'beta', display_name: 'Beta', base_url: 'https://beta.test', models: [{ model_id: 'm', free: true, rpm: 2 }] },
  { provider_id: 'gamma', display_name: 'Gamma', base_url: 'https://gamma.test', models: [{ model_id: 'm', free: true, rpm: 100 }] }
];

function catalog(routes) {
  return { version: 1, generated_at: '2026-12-05T00:00:00.000Z', providers: PROVIDERS, aliases: routes };
}

function pairs(candidates) {
  return candidates.map((c) => c.provider.provider_id + '/' + c.model.model_id);
}

test('a weighted pair takes its share of the turns without being listed twice', () => {
  const index = buildIndex(catalog([{
    alias: 'w', match: 'alpha/m, beta/m, gamma/m', strategy: 'round_robin',
    weights: { 'alpha/m': 2 }
  }]));
  const heads = [];
  for (let i = 0; i < 4; i++) {
    const res = resolve(index, 'w', {});
    heads.push(res.candidates[0].provider.provider_id);
    // One entry per backend, ever: a repeat is a share of the turns, not a
    // second attempt spent on the backend that just failed.
    assert.equal(res.candidates.length, 3);
    assert.equal(new Set(res.candidates).size, 3);
  }
  // Over one cycle of four entries alpha leads twice, beta and gamma once each.
  assert.deepEqual(heads.sort(), ['alpha', 'alpha', 'beta', 'gamma']);
});

test('a chain with no weights rotates exactly as before', () => {
  const index = buildIndex(catalog([{ alias: 'w', match: 'alpha/m, beta/m, gamma/m', strategy: 'round_robin' }]));
  const first = resolve(index, 'w', {});
  assert.deepEqual(pairs(first.candidates), ['alpha/m', 'beta/m', 'gamma/m']);
  const second = resolve(index, 'w', {});
  assert.deepEqual(pairs(second.candidates), ['beta/m', 'gamma/m', 'alpha/m']);
});

test('a weighted pair is not demoted for having served once', () => {
  // The headroom sort answers "who has the most budget left". Applied on top
  // of a weighted order it answers it for the operator: the 3-weight pair
  // drops to the back after its first request, and a pair that declares no
  // budget reads as full forever. Weights must win that argument.
  const index = buildIndex(catalog([{
    alias: 'w', match: 'alpha/m, beta/m, gamma/m', strategy: 'round_robin',
    weights: { 'alpha/m': 3 }
  }]));
  noteRequest('alpha', 'm');
  const heads = [];
  for (let i = 0; i < 5; i++) heads.push(resolve(index, 'w', {}).candidates[0].provider.provider_id);
  assert.deepEqual(heads.sort(), ['alpha', 'alpha', 'alpha', 'beta', 'gamma']);
});

test('quota_aware drops a backend whose declared rpm is spent', () => {
  const index = buildIndex(catalog([{ alias: 'q', match: 'alpha/m, beta/m, gamma/m', strategy: 'quota_aware' }]));
  // Burn beta's two-per-minute budget.
  noteRequest('beta', 'm');
  noteRequest('beta', 'm');
  const res = resolve(index, 'q', {});
  assert.deepEqual(pairs(res.candidates).sort(), ['alpha/m', 'gamma/m']);
});

test('quota_aware keeps every candidate when all of them are spent', () => {
  // The upstream should get to refuse the request rather than this gateway
  // answering 404 for a model that exists.
  const only = [{ provider_id: 'beta', display_name: 'Beta', base_url: 'https://beta.test', models: [{ model_id: 'm', free: true, rpm: 1 }] }];
  const index = buildIndex({ version: 1, generated_at: '', providers: only, aliases: [{ alias: 'q', match: 'beta/m', strategy: 'quota_aware' }] });
  noteRequest('beta', 'm');
  const res = resolve(index, 'q', {});
  assert.deepEqual(pairs(res.candidates), ['beta/m']);
});

test('a custom service can declare the rpm/rpd its endpoints publish', () => {
  const p = normalizeCustomProvider({
    provider_id: 'mine', base_url: 'https://mine.test/v1', rpm: '60', rpd: 1000,
    models: 'model-a, model-b'
  });
  assert.equal(p.rpm, 60);
  assert.equal(p.rpd, 1000);
  assert.equal(p.models[0].rpm, 60, 'the service ceiling applies to its models');
  assert.equal(p.models[1].rpd, 1000);
  // A model row may narrow it: the pair, not the endpoint, is what the router
  // meters.
  const q = normalizeCustomProvider({
    provider_id: 'mine', base_url: 'https://mine.test/v1', rpm: 60,
    models: [{ model_id: 'scarce', rpm: 5 }]
  });
  assert.equal(q.models[0].rpm, 5);
  assert.equal(q.models[0].rpd, null, 'no day limit stated anywhere stays null');
});

test('a custom service with no ceiling stays unmetered', () => {
  const p = normalizeCustomProvider({ provider_id: 'mine', base_url: 'https://mine.test/v1', models: 'm' });
  assert.equal(p.rpm, null);
  assert.equal(p.models[0].rpm, null);
  assert.equal(p.models[0].rpd, null);
});
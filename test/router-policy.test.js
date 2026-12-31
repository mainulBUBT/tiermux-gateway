// The router the operator saves: an ordered policy list whose order is weight,
// plus the selector and the fallback strategy. With no router saved the profile
// weights stand; with one, the policy order decides.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildIndex, rankAuto, resolve } from '../src/router.js';
import { policyWeights, parseRouterConfig, DEFAULT_ROUTER, POLICY_KEYS } from '../src/router-policy.js';

const cfg = {
  aliases: [],
  providers: [
    {
      provider_id: 'expensive', base_url: 'http://x/v1', keyless: true, api: 'openai',
      models: [{ model_id: 'strong-model', tier: 'frontier', tags: ['frontier'], free: false, input_price: 30, output_price: 30, context_window: 128000 }]
    },
    {
      provider_id: 'cheap', base_url: 'http://y/v1', keyless: true, api: 'openai',
      models: [{ model_id: 'small-model', tier: 'small', tags: ['small'], free: true, input_price: 0, output_price: 0, context_window: 8192 }]
    }
  ]
};

test('the first policy carries the most weight', () => {
  const w = policyWeights(['health', 'cheapest', 'quality']);
  const totalOf = (id) => POLICY_KEYS[id].reduce((n, k) => n + (w[k] || 0), 0);
  assert.ok(totalOf('health') > totalOf('cheapest'), 'health outweighs cheapest');
  assert.ok(totalOf('cheapest') > totalOf('quality'), 'cheapest outweighs quality');
});

test('a saved router replaces the profile weights with its own order', () => {
  const idx = buildIndex(cfg);
  const plain = rankAuto(idx, { providerKeys: { expensive: { usable: true }, cheap: { usable: true } } }, 'balanced');
  const cheapest = rankAuto(idx, {
    providerKeys: { expensive: { usable: true }, cheap: { usable: true } },
    router: { ...DEFAULT_ROUTER, policies: ['cheapest'] }
  }, 'balanced');
  assert.equal(cheapest.length, 2);
  assert.equal(cheapest[0].provider.provider_id, 'cheap', 'cheapest-only ranks the free small model first');
  assert.ok(plain.length === 2);
});

test('a router with only quality ranks the stronger band first', () => {
  const idx = buildIndex(cfg);
  const strong = rankAuto(idx, {
    providerKeys: { expensive: { usable: true }, cheap: { usable: true } },
    router: { ...DEFAULT_ROUTER, policies: ['quality'] }
  }, 'balanced');
  assert.equal(strong[0].provider.provider_id, 'expensive');
});

test('trace reports the top candidates and the policies used', () => {
  const idx = buildIndex(cfg);
  const ranked = rankAuto(idx, {
    providerKeys: { expensive: { usable: true }, cheap: { usable: true } },
    router: { ...DEFAULT_ROUTER, policies: ['health', 'cheapest'] },
    trace: true
  }, 'balanced');
  assert.ok(ranked.trace);
  assert.equal(ranked.trace.router.policies[0], 'health');
  assert.equal(ranked.trace.top.length, 2);
  assert.ok(ranked.trace.top[0].provider);
  assert.ok(typeof ranked.trace.top[0].score === 'number');
});

test('fallback abort keeps one candidate only', () => {
  const idx = buildIndex(cfg);
  const ranked = rankAuto(idx, {
    providerKeys: { expensive: { usable: true }, cheap: { usable: true } },
    router: { ...DEFAULT_ROUTER, fallback: 'abort' }
  }, 'balanced');
  assert.equal(ranked.length, 1);
});

test('parseRouterConfig refuses unknown policies and bad choices', () => {
  const parsed = parseRouterConfig(JSON.stringify({ policies: ['health', 'bogus'], selector: 'nope', fallback: 'nope' }));
  assert.deepEqual(parsed.policies, ['health']);
  assert.equal(parsed.selector, 'argmax');
  assert.equal(parsed.fallback, 'next-best');
  assert.equal(parseRouterConfig(''), null);
});

test('resolve reports the trace for a prism request', () => {
  const idx = buildIndex({ ...cfg, aliases: [{ alias: 'prism', match: [], strategy: 'ordered' }] });
  // A direct model lookup never ranks; the auto path must be what carries it.
  const r = resolve(idx, 'prism', { providerKeys: { expensive: { usable: true }, cheap: { usable: true } }, trace: true });
  assert.equal(r.via, 'auto');
  assert.ok(r.trace && Array.isArray(r.trace.top), 'the auto path carries its trace back');
});

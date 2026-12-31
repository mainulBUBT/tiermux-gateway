// Mapping one name onto many providers.
//
// The panel's "My models" tab writes an alias whose match is a comma-separated
// chain of `provider/model` pairs. What that UI promises has to be true in the
// router, so these tests pin the three things it relies on: the chain is tried
// in the order written, a scoped pattern hits exactly the pair it names, and a
// mapped name gets the wide attempt budget rather than a named model's narrow
// one.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildIndex, resolve, matchPatterns, inferBand } from '../src/router.js';
import { attemptBudget, MAX_ATTEMPTS, MAX_ATTEMPTS_AUTO } from '../src/inference.js';

const PROVIDERS = [
  { provider_id: 'alpha', display_name: 'Alpha', base_url: 'https://alpha.test', models: [{ model_id: 'deepseek/chat', free: true }] },
  { provider_id: 'beta', display_name: 'Beta', base_url: 'https://beta.test', models: [{ model_id: 'deepseek-chat', free: true }] },
  { provider_id: 'gamma', display_name: 'Gamma', base_url: 'https://gamma.test', models: [{ model_id: 'deepseek-chat', free: true }] }
];

function catalog(aliases) {
  return { version: 1, generated_at: '2026-10-19T00:00:00.000Z', providers: PROVIDERS, aliases: aliases || [] };
}

function pairs(candidates) {
  return candidates.map((c) => c.provider.provider_id + '/' + c.model.model_id);
}

test('an ordered mapping is tried in the order it was written', () => {
  const index = buildIndex(catalog([{
    alias: 'deepseek',
    // Gamma first, then the alpha model whose id itself contains a slash.
    match: 'gamma/deepseek-chat, alpha/deepseek/chat, beta/deepseek-chat',
    strategy: 'ordered'
  }]));

  const res = resolve(index, 'deepseek', {});
  assert.equal(res.via, 'alias:deepseek');
  assert.deepEqual(pairs(res.candidates), [
    'gamma/deepseek-chat',
    'alpha/deepseek/chat',
    'beta/deepseek-chat'
  ]);
});

test('a provider/model pattern matches exactly the pair it names', () => {
  const index = buildIndex(catalog());
  assert.deepEqual(pairs(matchPatterns(index, 'beta/deepseek-chat')), ['beta/deepseek-chat']);
  // Models whose id contains a slash still scope onto their own provider: the
  // pattern is provider + '/' + model, not a first-slash split.
  assert.deepEqual(pairs(matchPatterns(index, 'alpha/deepseek/chat')), ['alpha/deepseek/chat']);
  assert.deepEqual(pairs(matchPatterns(index, 'delta/deepseek-chat')), []);
});

test('a mapped name fails over across every provider mapped to it', () => {
  const index = buildIndex(catalog([{ alias: 'ds', match: 'alpha/deepseek/chat, beta/deepseek-chat, gamma/deepseek-chat', strategy: 'ordered' }]));
  const res = resolve(index, 'ds', {});
  assert.equal(res.candidates.length, 3, 'all three providers are in the chain, not the first three ranked');
});

test('a mapped name is allowed the wide attempt budget, a catalog model is not', () => {
  // An alias may try its WHOLE written chain: the refusals that end a chain
  // early (no key, a credential switched off) are local and instant, and the
  // chain deadline bounds the slow ones. A catalog model name keeps the
  // narrow budget — three refusals are verdict enough.
  assert.equal(attemptBudget('alias:deepseek'), Infinity);
  assert.equal(attemptBudget('fallback:deepseek'), MAX_ATTEMPTS);
  assert.equal(attemptBudget('auto'), MAX_ATTEMPTS_AUTO);
  assert.equal(attemptBudget('model_id'), MAX_ATTEMPTS);
  assert.equal(attemptBudget('model_key'), MAX_ATTEMPTS);
});

test('a mapped chain reaches the router whole, even when only one provider is reachable right now', () => {
  // Failover for a mapped name happens inside its chain: if the one
  // reachable provider refuses at request time, the providers behind it —
  // parked, switched off, or not yet keyed — must still be in the list to
  // refuse (or, when their state has moved on, answer) in turn. Filtering
  // the chain to the reachable subset at resolve time used to end the
  // request at the first refusal with the rest of the chain never tried.
  const index = buildIndex(catalog([{ alias: 'ds', match: 'alpha/deepseek/chat, beta/deepseek-chat, gamma/deepseek-chat', strategy: 'ordered' }]));
  const providerKeys = new Map([['beta', [{ v: 'secret' }]]]);
  const res = resolve(index, 'ds', { providerKeys });
  assert.equal(res.via, 'alias:ds');
  assert.deepEqual(pairs(res.candidates), [
    'alpha/deepseek/chat',
    'beta/deepseek-chat',
    'gamma/deepseek-chat'
  ], 'the whole written chain survives resolve, in order, unfiltered');
});

test('bare auto earns its band from the task: small questions down, long tool work up', () => {
  const tagged = (provider_id, models) => ({ provider_id, display_name: provider_id, base_url: 'https://x.test', keyless: true, models });
  const banded = {
    version: 1, generated_at: '2026-10-19T00:00:00.000Z', aliases: [],
    providers: [
      tagged('big', [{ model_id: 'big-1', tags: ['strong'], free: true, tools: true }]),
      tagged('mid', [{ model_id: 'mid-1', tags: ['mid'], free: true, tools: true }]),
      tagged('tiny', [{ model_id: 'tiny-1', tags: ['small'], free: true, tools: true }])
    ]
  };
  const index = buildIndex(banded);
  const served = (opts) => {
    const res = resolve(index, 'prism', opts);
    assert.ok(res.candidates.length, 'bare auto always answers');
    return res.candidates[0].model.model_id;
  };
  assert.equal(inferBand({ promptTokens: 40 }), 'small');
  assert.equal(inferBand({}), 'mid', 'unknown size is never guessed down to small');
  assert.equal(inferBand({ promptTokens: 5000 }), 'mid');
  assert.equal(inferBand({ wantReasoning: true, promptTokens: 10 }), 'strong');
  assert.equal(inferBand({ needTools: true, promptTokens: 9000 }), 'strong');
  assert.equal(inferBand({ hasToolHistory: true, promptTokens: 100 }), 'strong', 'a tool loop already underway is strong work');
  assert.equal(inferBand({ reasoningEffort: 'high', promptTokens: 10 }), 'strong', 'an explicit high effort earns strong');
  assert.equal(inferBand({ reasoningEffort: 'medium', promptTokens: 10 }), 'mid', 'a medium effort is mid work, not strong by default');
  assert.equal(inferBand({ reasoningEffort: 'low', promptTokens: 10 }), 'small');
  assert.equal(inferBand({ reasoningEffort: 'low', needTools: true, promptTokens: 40000 }), 'strong', 'sheer size outranks a modest effort setting');
  assert.equal(served({ promptTokens: 40 }), 'tiny-1', 'a short plain question is spent on a small model');
  assert.equal(served({ promptTokens: 5000 }), 'mid-1');
  assert.equal(served({ needTools: true, promptTokens: 40000 }), 'big-1', 'a long coding turn is spent on a strong model');
  assert.equal(served({ wantReasoning: true }), 'big-1');
  assert.equal(served({ reasoningEffort: 'low', promptTokens: 10 }), 'tiny-1');
  // Prism is the one dynamic name: same band inference, same ranking, no
  // model named to the caller. The retired spellings no longer resolve.
  assert.throws(() => resolve(index, 'fusion', { promptTokens: 40 }), /no provider serves/);
  assert.throws(() => resolve(index, 'dynamic', { reasoningEffort: 'high' }), /no provider serves/);
  assert.throws(() => resolve(index, 'auto', { promptTokens: 40 }), /no provider serves/);
  assert.equal(resolve(index, 'prism', { promptTokens: 40 }).candidates[0].model.model_id, 'tiny-1');
  assert.equal(resolve(index, 'prism', { reasoningEffort: 'high', promptTokens: 10 }).candidates[0].model.model_id, 'big-1');
  assert.equal(resolve(index, 'prism', { reasoningEffort: 'medium', promptTokens: 10 }).candidates[0].model.model_id, 'mid-1');
  assert.equal(resolve(index, 'prism', { reasoningEffort: 'low', promptTokens: 10 }).candidates[0].model.model_id, 'tiny-1');
  for (const name of ['prism:strong', 'prism:low', 'prism:high', 'prism:medium', 'prism:frontier']) {
    assert.throws(() => resolve(index, name, {}), /no provider serves/, name + ' is not a model name');
  }
});

test('the retired dynamic names are refused even when a provider carries a model spelled that way', () => {
  // A catalog provider with a literal model id of `auto` must not resurrect
  // the retired entry point through the back door: bare `auto` is refused,
  // while the provider-scoped spelling still reaches that real model.
  const index = buildIndex({
    version: 1, generated_at: '2026-10-19T00:00:00.000Z', aliases: [],
    providers: [{ provider_id: 'dreamprompting', display_name: 'Dream', base_url: 'https://x.test', keyless: true, models: [{ model_id: 'auto', free: true }] }]
  });
  assert.throws(() => resolve(index, 'auto', {}), /no provider serves/);
  assert.throws(() => resolve(index, 'tiermux/auto:fast', {}), /no provider serves/);
  assert.throws(() => resolve(index, 'fusion', {}), /no provider serves/);
  assert.equal(resolve(index, 'dreamprompting/auto', {}).candidates[0].model.model_id, 'auto', 'the scoped real model still resolves by its provider spelling');
});

test('an unjudged model sits in the mid band: every model belongs to a band', () => {
  // The catalog tags most models, but not all. An untagged model must still
  // be reachable by the fusion bands: it is mid-band by default — never
  // promoted to strong on a guess, never wasted as small.
  const index = buildIndex({
    version: 1, generated_at: '2026-10-19T00:00:00.000Z', aliases: [],
    providers: [{ provider_id: 'p', display_name: 'P', base_url: 'https://x.test', keyless: true, models: [{ model_id: 'untagged-1', free: true }] }]
  });
  assert.ok(resolve(index, 'prism', {}).candidates.some((c) => c.model.model_id === 'untagged-1'), 'an unjudged model is reachable for a plain request');
  assert.ok(resolve(index, 'prism', { profile: 'mid' }).candidates.some((c) => c.model.model_id === 'untagged-1'), 'the mid band includes it');
  assert.throws(() => resolve(index, 'prism:strong', {}), /no provider serves/, 'and the band spelling is not a name at all');
});

test('a My model tagged for a band leads that band\'s pool, ahead of the catalog ranking', () => {
  // The prism pipeline: prism picks a band, the tag finds the operator's
  // models for that band, their chains find the providers. A tagged model
  // leads its band; the catalog ranking follows as the safety net. One
  // model may carry several tags and then leads each of those bands.
  const tagged = (provider_id, models) => ({ provider_id, display_name: provider_id, base_url: 'https://x.test', keyless: true, models });
  const index = buildIndex({
    version: 1, generated_at: '2026-10-19T00:00:00.000Z',
    providers: [
      tagged('svc-a', [{ model_id: 'alpha-1', free: true }]),
      tagged('svc-b', [{ model_id: 'beta-1', tags: ['small'], free: true }]),
      tagged('svc-c', [{ model_id: 'gamma-1', tags: ['strong'], free: true }]),
      tagged('svc-d', [{ model_id: 'delta-1', tags: ['mid'], free: true }])
    ],
    aliases: [
      { alias: 'mine-small', match: 'svc-a/alpha-1', strategy: 'ordered', source: 'local', bands: ['small'] },
      { alias: 'mine-multi', match: 'svc-c/gamma-1', strategy: 'ordered', source: 'local', bands: ['strong', 'small'] }
    ]
  });
  const ids = (res) => res.candidates.map((c) => c.provider.provider_id + '/' + c.model.model_id);
  // Small band (tiny prompt, no effort): the small-tagged models lead, in
  // route order, ahead of the catalog's own small model.
  assert.deepEqual(ids(resolve(index, 'prism', { promptTokens: 40 })).slice(0, 2), ['svc-a/alpha-1', 'svc-c/gamma-1']);
  assert.equal(resolve(index, 'prism', { promptTokens: 40 }).taggedCount, 2, 'both small-tagged chains are in the pool');
  // The same multi-tagged model also leads the strong band.
  assert.equal(ids(resolve(index, 'prism', { reasoningEffort: 'high' }))[0], 'svc-c/gamma-1');
  assert.equal(resolve(index, 'prism', { reasoningEffort: 'high' }).taggedCount, 1);
  // A band with no tagged models is the catalog ranking alone.
  const mid = ids(resolve(index, 'prism', { promptTokens: 5000 }));
  assert.equal(mid[0], 'svc-d/delta-1', 'mid band: the catalog mid model leads, no tagged model jumped ahead');
});

test('bare auto falls back to the whole pool when its band has nothing servable', () => {
  // The band is a preference about spending, not a promise about identity:
  // an install whose catalog carries no small models must still answer a
  // short question, from whatever pool it has.
  const index = buildIndex({
    version: 1, generated_at: '2026-10-19T00:00:00.000Z', aliases: [],
    providers: [{ provider_id: 'only', display_name: 'Only', base_url: 'https://x.test', keyless: true, models: [{ model_id: 'only-1', tags: ['strong'], free: true }] }]
  });
  const res = resolve(index, 'prism', { promptTokens: 40 });
  assert.ok(res.candidates.length, 'the unbanded pool answers when the small band is empty');
  assert.equal(res.candidates[0].model.model_id, 'only-1');
});

test('your own name wins over a catalog model of the same name', () => {
  const index = buildIndex(catalog([{ alias: 'deepseek-chat', match: 'alpha/deepseek/chat', strategy: 'ordered' }]));
  const res = resolve(index, 'deepseek-chat', {});
  assert.equal(res.via, 'alias:deepseek-chat', 'the alias resolves before the exact model id');
  assert.deepEqual(pairs(res.candidates), ['alpha/deepseek/chat']);
});


test('a mapped pair with no credential stays in the chain, in every order', () => {
  // The chain is tried as written. A pair this install holds no key for
  // cannot answer, but it is refused LOCALLY at attempt time — recorded as
  // "no provider key configured", no upstream call, no delay worth naming —
  // and failover moves on to the next provider under the same alias. Dropping
  // it at resolve time instead would also drop pairs whose parked/off state
  // has since moved on, and would end the request at the first reachable
  // provider's refusal with the rest of the chain never tried.
  const index = buildIndex(catalog([{ alias: 'ds', match: 'alpha/deepseek/chat, beta/deepseek-chat, gamma/deepseek-chat', strategy: 'ordered' }]));
  const keys = new Map([['gamma', ['sk-test']]]);
  const res = resolve(index, 'ds', { providerKeys: keys });
  assert.deepEqual(pairs(res.candidates), [
    'alpha/deepseek/chat',
    'beta/deepseek-chat',
    'gamma/deepseek-chat'
  ], 'the whole written chain reaches execute(), in order');
});

test('when nothing in the chain is reachable the list is kept, so the error can name it', () => {
  // The other half of the rule: dropping every candidate would turn "no key for
  // Beta" into a bare 404, which is the one thing that is worse to debug.
  const index = buildIndex(catalog([{ alias: 'ds', match: 'alpha/deepseek/chat, beta/deepseek-chat', strategy: 'ordered' }]));
  const res = resolve(index, 'ds', { providerKeys: new Map() });
  assert.equal(res.candidates.length, 2, 'the chain survives so the failure names both services');
});

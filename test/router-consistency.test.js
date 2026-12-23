// Meta-router rows in the catalog: `openrouter/free`, `kilo-auto/free`,
// `auto:free`, `auto` ("OpenRouter Free Models Router", "Auto Router").
// The upstream picks whichever free model it likes per request, so the row's
// band tag describes the router, not the answer. These tests pin what prism
// does with them: never a band's model, behind direct models in the chain,
// still available as a last resort.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildIndex, resolve, rankAuto, isMetaRouter, scoreCandidate, weightsFor } from '../src/router.js';

const provider = (provider_id, models) => ({ provider_id, display_name: provider_id, base_url: 'https://x.test', keyless: true, models });
const routerModel = (model_id, tags, display_name = 'OpenRouter Free Models Router') => ({ model_id, display_name, tags, free: true, tools: true });
const direct = (model_id, tags, display_name = model_id) => ({ model_id, display_name, tags, free: true, tools: true });
const ids = (candidates) => candidates.map((c) => c.model.model_id);

test('a meta-router row is recognised by its id or its catalog name', () => {
  assert.equal(isMetaRouter(routerModel('openrouter/free', ['small'])), true);
  assert.equal(isMetaRouter(routerModel('kilo-auto/free', ['mid'])), true);
  assert.equal(isMetaRouter(routerModel('auto:free', ['small'], 'Auto Router')), true);
  assert.equal(isMetaRouter(routerModel('whatever', ['mid'], 'Auto Router')), true);
  assert.equal(isMetaRouter(direct('deepseek-v4.1-flash', ['strong'])), false);
  assert.equal(isMetaRouter(null), false);
});

test('a band whose only rows are meta-routers is empty, and bare prism falls back to direct models', () => {
  const index = buildIndex({
    providers: [
      provider('routeronly', [routerModel('openrouter/free', ['small'])]),
      provider('direct', [direct('good-model', ['strong']), direct('mid-model', ['mid'])])
    ],
    aliases: []
  });
  // The router carries a `small` tag, but it is not a small model: it must not
  // fill the small band for a short question.
  const ranked = rankAuto(index, { promptTokens: 40 }, 'balanced', { stable: true });
  assert.equal(ranked[0].model.model_id, 'good-model', 'a direct model leads the whole pool');
  assert.ok(ranked.some((c) => c.model.model_id === 'openrouter/free'), 'the router stays in the chain as a last resort');

  const res = resolve(index, 'prism', { promptTokens: 40 });
  assert.equal(res.candidates[0].model.model_id, 'good-model', 'a short question is not handed to a random router');
  assert.ok(ids(res.candidates).indexOf('openrouter/free') > 0, 'the router waits behind the direct models');
});

test('bare prism appends the whole pool as a failover tail; an explicit band keeps its hard filter', () => {
  const index = buildIndex({
    providers: [
      provider('small', [direct('small-1', ['small'])]),
      provider('big', [direct('big-1', ['strong'])])
    ],
    aliases: []
  });
  const bare = ids(resolve(index, 'prism', { promptTokens: 40 }).candidates);
  assert.equal(bare[0], 'small-1', 'the inferred band still leads');
  assert.ok(bare.includes('big-1'), 'the whole pool follows as a failover tail');
  const explicit = ids(resolve(index, 'prism:small', { promptTokens: 40 }).candidates);
  assert.deepEqual(explicit, ['small-1'], 'an explicit band is a hard filter, not a preference');
});

test('a direct model outranks a meta-router carrying the same band', () => {
  const w = weightsFor('balanced');
  const cand = (m) => ({ provider: provider('p', [m]), model: m });
  const a = cand(routerModel('openrouter/free', ['strong']));
  const b = cand(direct('glm-5.3', ['strong']));
  assert.ok(scoreCandidate(b, {}, w) > scoreCandidate(a, {}, w));
});

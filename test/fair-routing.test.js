// auto's head is shared by fair use: every good model that can answer takes
// turns, the one with the smallest share of its day first. These tests drive
// resolve() the way inference does -- take the first candidate, count the
// request on it, record the outcome -- and look at where the turns went.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, resolve, rankAuto } from '../src/router.js';
import { noteRequest, recordSuccess, recordFailure, resetState } from '../src/state.js';

const P = (id, models, extra = {}) => Object.assign({ provider_id: id, base_url: 'http://' + id, keyless: true, models }, extra);
const M = (id, extra = {}) => Object.assign({ model_id: id, key: id, free: true, tools: true, context_window: 128000, tags: ['strong'] }, extra);

// Sends n requests through resolve(); the first candidate serves and succeeds.
function drive(index, n, opts = {}, model = 'prism') {
  const turns = {};
  for (let i = 0; i < n; i++) {
    const c = resolve(index, model, opts).candidates[0];
    const id = c.provider.provider_id + '/' + c.model.model_id;
    turns[id] = (turns[id] || 0) + 1;
    noteRequest(c.provider.provider_id, c.model.model_id);
    recordSuccess(c.provider.provider_id, 0, { modelId: c.model.model_id, latencyMs: 300 });
  }
  return turns;
}

test('a vision turn rotates over every image-capable model of the best tier, not one', () => {
  resetState();
  // Text-only models outscore the vision ones on context, so before the fix the
  // head rotation spun over them and the vision filter always left the same pick.
  const index = buildIndex({ providers: [
    P('a', [M('text-1', { context_window: 1000000, tags: ['frontier'] }), M('see-a', { vision: true, tags: ['frontier'] })]),
    P('b', [M('text-2', { context_window: 1000000, tags: ['frontier'] }), M('see-b', { vision: true, tags: ['frontier'] })]),
    P('c', [M('see-c', { vision: true, tags: ['frontier'] })])
  ] });
  const turns = drive(index, 30, { needVision: true });
  assert.deepEqual(Object.keys(turns).sort(), ['a/see-a', 'b/see-b', 'c/see-c'], JSON.stringify(turns));
  for (const n of Object.values(turns)) assert.equal(n, 10, 'equal turns: ' + JSON.stringify(turns));
});

test('a proven favourite no longer keeps the head: an untried model of its tier gets turns', () => {
  resetState();
  const index = buildIndex({ providers: [
    P('fav', [M('m', { recommended: true, tags: ['frontier'] })]),
    P('new', [M('m2', { tags: ['frontier'] })])
  ] });
  for (let i = 0; i < 20; i++) {
    noteRequest('fav', 'm');
    recordSuccess('fav', 0, { modelId: 'm', latencyMs: 150 });
  }
  const turns = drive(index, 10);
  assert.ok((turns['new/m2'] || 0) >= 9, 'the fresh pair catches up on usage first: ' + JSON.stringify(turns));
});

test('a small daily budget gets fewer turns than a large one, and neither 429s on schedule', () => {
  resetState();
  const index = buildIndex({ providers: [
    P('tight', [M('t', { rpd: 20 })]),
    P('roomy', [M('r', { rpd: 200 })])
  ] });
  const turns = drive(index, 44);
  assert.ok(turns['roomy/r'] > turns['tight/t'] * 5, JSON.stringify(turns));
  assert.ok(turns['tight/t'] >= 2, 'the tight one is still used: ' + JSON.stringify(turns));
});

test('the head only admits the best tier, widening by one tier when it is thin', () => {
  resetState();
  const index = buildIndex({ providers: [
    P('a', [M('front', { tags: ['frontier'] }), M('mid', { tags: ['mid'] })]),
    P('b', [M('strong', { tags: ['strong'] })])
  ] });
  // An internal profile, not a plain request: a plain prism would (correctly)
  // band this sizeless request to mid and spend only the mid model. This test
  // is about how the head widens inside one unbanded ranking.
  const turns = drive(index, 20, { profile: 'quality' });
  assert.equal(turns['a/mid'] || 0, 0, 'a mid model never leads while frontier and strong can answer: ' + JSON.stringify(turns));
  assert.ok(turns['a/front'] > 0 && turns['b/strong'] > 0, 'one frontier model is too thin a head, so strong joins it: ' + JSON.stringify(turns));
});

test('a free leader never shares its turns with a paid model of the same tier', () => {
  resetState();
  const index = buildIndex({ providers: [
    P('free', [M('f', { tags: ['frontier'] }), M('f2', { tags: ['frontier'] })]),
    P('paid', [M('p', { free: false, input_price: 3, output_price: 15, tags: ['frontier'] })])
  ] });
  const turns = drive(index, 12);
  assert.equal(turns['paid/p'] || 0, 0, JSON.stringify(turns));
});

test('a pair that keeps failing leaves the head until it recovers', () => {
  resetState();
  const index = buildIndex({ providers: [
    P('ok', [M('a', { tags: ['frontier'] })]),
    P('flaky', [M('b', { tags: ['frontier'] })]),
    P('ok2', [M('c', { tags: ['frontier'] })])
  ] });
  for (let i = 0; i < 6; i++) recordFailure('flaky', 0, 'server', '500', { modelId: 'b' });
  for (let i = 0; i < 2; i++) recordSuccess('flaky', 0, { modelId: 'b', latencyMs: 300 });
  const turns = drive(index, 10);
  assert.equal(turns['flaky/b'] || 0, 0, JSON.stringify(turns));
});

test('an alias round_robin rotates over the image-capable matches only', () => {
  resetState();
  const index = buildIndex({
    providers: [
      P('a', [M('text', {}), M('see-1', { vision: true })]),
      P('b', [M('text', {}), M('see-2', { vision: true })])
    ],
    aliases: [{ alias: 'mine', match: '*', strategy: 'round_robin' }]
  });
  const turns = drive(index, 10, { needVision: true }, 'mine');
  assert.deepEqual(Object.keys(turns).sort(), ['a/see-1', 'b/see-2'], JSON.stringify(turns));
  assert.equal(turns['a/see-1'], 5);
});

test('listing the order does not move it', () => {
  resetState();
  const index = buildIndex({ providers: [P('a', [M('x')]), P('b', [M('y')])] });
  const once = rankAuto(index, {}, 'balanced', { stable: true }).map((c) => c.model.model_id);
  const twice = rankAuto(index, {}, 'balanced', { stable: true }).map((c) => c.model.model_id);
  assert.deepEqual(once, twice);
});

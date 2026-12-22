// A pair that only answers tool-carrying requests.
//
// Seen live on a free catalog: `prism:coding` sent a tools-free call to an
// upstream whose "toolcall model" answers every plain chat with
//   400 The toolcall model requires a non-empty 'tools' array
// and the same pair served the identical request with `tools` attached. Two
// lessons, both pinned here:
//
//   * the refusal is about the SHAPE of the request, not the health of the
//     pair and not the caller's mistake -- so nothing is benched, and the pair
//     stays fully available to the agent loops it exists for;
//   * the gateway remembers which pair is tool-only and stops offering it to
//     tools-free traffic (`prism` and friends), instead of routing there again
//     on the next request and rebuilding the same 400.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildIndex, rankAuto, scoreCandidate, weightsFor } from '../src/router.js';
import { markToolsOnly, toolsOnly, resetState, TOOLS_ONLY_MS } from '../src/state.js';
import { toolsRequired, modelNotSupported } from '../src/providers/openai.js';
import { setClock, resetClock } from '../src/lib/clock.js';

const P = (id, models) => ({ provider_id: id, base_url: 'http://' + id, keyless: true, models });
const M = (id, extra = {}) => Object.assign({ model_id: id, key: id, free: true, tools: true, context_window: 128000, tags: ['frontier'] }, extra);
const pairOf = (c) => c.provider.provider_id + '/' + c.model.model_id;

// The exact sentence the upstream sent, plus the two shapes around it.
const LIVE = "The toolcall model requires a non-empty 'tools' array; it can only respond with a tool call.";

test('a tool-only refusal is recognised, a malformed request is not', () => {
  assert.equal(toolsRequired(LIVE), true);
  assert.equal(toolsRequired('tools is required for this model'), true);
  assert.equal(toolsRequired('this model only works with tools'), true);
  // Ordinary caller mistakes must stay caller mistakes: they are relayed, not
  // learned from, or a bad client would quietly blacklist every pair.
  assert.equal(toolsRequired('messages: field required'), false);
  assert.equal(toolsRequired('max_tokens must be greater than 0'), false);
  assert.equal(toolsRequired(''), false);
  assert.equal(toolsRequired(null), false);
});

test('a gateway rejecting the model name is a pair verdict', () => {
  // What OpenRouter answered for a catalog row carrying a dead suffix.
  assert.equal(modelNotSupported('Invalid model or alias: "openai/gpt-6-luna:classic". Must be a valid model, e.g. openai/gpt-4o'), true);
  assert.equal(modelNotSupported('No endpoints found for openai/gpt-6-luna:classic'), true);
  // A caller-side 400 must not be mistaken for it.
  assert.equal(modelNotSupported('messages: field required'), false);
});

test('a learned tool-only pair is skipped for chat and kept for agents', () => {
  resetState();
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  setClock(() => now);
  const index = buildIndex({ providers: [P('tc', [M('toolcall')]), P('ok', [M('plain')])] });

  // Untouched, the tool-only pair is an ordinary candidate.
  assert.equal(rankAuto(index, {}, 'balanced').length, 2, 'before the lesson, both pairs are candidates');

  markToolsOnly('tc', 'toolcall');
  assert.equal(toolsOnly('tc', 'toolcall'), true);

  const chat = rankAuto(index, {}, 'balanced').map(pairOf);
  assert.ok(!chat.includes('tc/toolcall'), 'plain chat never leads with, or even lists, the tool-only pair');
  assert.deepEqual(chat, ['ok/plain'], 'the rest of the catalog keeps its place');

  // A tool request still sees it: that is the traffic the pair accepts.
  const agent = rankAuto(index, { needTools: true }, 'balanced').map(pairOf);
  assert.ok(agent.includes('tc/toolcall'), 'agent traffic keeps the pair it can actually use');

  // Scoring agrees with the ranking, for an explicitly named model.
  const w = weightsFor('balanced');
  const tc = { provider: { provider_id: 'tc', keyless: true }, model: M('toolcall') };
  const ok = { provider: { provider_id: 'ok', keyless: true }, model: M('plain') };
  assert.ok(scoreCandidate(tc, {}, w) < scoreCandidate(ok, {}, w), 'the tool-only pair sinks for plain chat');
  assert.equal(scoreCandidate(tc, { needTools: true }, w), scoreCandidate(ok, { needTools: true }, w), 'and is untouched for tool traffic');
});

test('the mark expires, and a catalog of nothing else still answers', () => {
  resetState();
  const now = Date.UTC(2026, 11, 21, 12, 0, 0);
  setClock(() => now);
  markToolsOnly('tc', 'toolcall');
  setClock(() => now + TOOLS_ONLY_MS + 1);
  assert.equal(toolsOnly('tc', 'toolcall'), false, 'the lesson fades; the provider gets another chance');

  // Every candidate tool-only: the filter must not empty the pool, because an
  // empty pool is a 404 that blames the caller for a catalog problem.
  resetState();
  setClock(() => now);
  const only = buildIndex({ providers: [P('tc', [M('toolcall')])] });
  markToolsOnly('tc', 'toolcall');
  assert.deepEqual(rankAuto(only, {}, 'balanced').map(pairOf), ['tc/toolcall']);
  resetClock();
});

// Tests for the smart key pool: per-key quota counters, the least_used
// rotation strategy, and the 429 back-pressure answer (src/keypool.js,
// src/state.js, src/inference.js).
//
// The unit tests drive pickKey and the state counters directly; the
// end-to-end ones run the gateway against a mock upstream that can tell
// which credential arrived, because "this account is spent, the other is
// fine" is only expressible per key.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import {
  resetState, snapshot, noteRequest, serialize, hydrate, keyState, recordFailure, keyCooldownUntil
} from '../src/state.js';
import { pickKey } from '../src/keypool.js';
import { resetDedup } from '../src/lib/dedup.js';
import * as repo from '../src/store/repo.js';

/* ---------------- unit: pickKey ---------------- */

const L = (rpm, rpd) => ({ rpm: rpm || null, rpd: rpd || null });

test('round_robin walks the pool in pointer order', () => {
  resetState();
  const order = [];
  for (let i = 0; i < 4; i++) order.push(pickKey('p', ['a', 'b'], undefined, 'round_robin').index);
  assert.deepEqual(order, [0, 1, 0, 1]);
});

test('least_used hands the request to the key that has served the least', () => {
  resetState();
  const keys = ['a', 'b'];
  assert.equal(pickKey('p', keys, undefined, 'least_used').index, 0, 'a fresh pool starts at the first key');
  noteRequest('p', 'm', 0);
  assert.equal(pickKey('p', keys, undefined, 'least_used').index, 1, 'the used key steps aside');
  noteRequest('p', 'm', 1);
  assert.equal(pickKey('p', keys, undefined, 'least_used').index, 0, 'equal use returns to the pointer order');
});

test('least_used favours the key with the larger daily budget to drain', () => {
  resetState();
  const keys = ['small', 'big'];
  // 'small' allows 10/day, 'big' allows 1000/day. One request against
  // 'small' is a tenth of its day; 'big' has not started.
  noteRequest('p', 'm', 0);
  assert.equal(pickKey('p', keys, undefined, 'least_used', L(0, 10)).index, 1, 'the roomier budget is preferred');
  // A declared budget also protects a small account from being drained
  // pointlessly: both spent to the same FRACTION still differ by absolute
  // headroom, and the fraction is what "least used" reads.
  noteRequest('p', 'm', 1);
  noteRequest('p', 'm', 1);
  noteRequest('p', 'm', 1);
  noteRequest('p', 'm', 1);
  noteRequest('p', 'm', 1);
  assert.equal(pickKey('p', keys, undefined, 'least_used', L(0, 10)).index, 0, "'small' at 10% beats 'big' at 0.5%");
});

test('a key whose own daily quota is spent is skipped before it can earn a 429', () => {
  resetState();
  const keys = ['a', 'b'];
  noteRequest('p', 'm', 0);
  assert.equal(pickKey('p', keys, undefined, 'round_robin', L(0, 1)).index, 1, "'a' is spent; 'b' serves");
  noteRequest('p', 'm', 1);
  const exhausted = pickKey('p', keys, undefined, 'round_robin', L(0, 1));
  assert.equal(exhausted.exhausted, true, 'both spent: the best-effort pass');
  assert.ok(exhausted.readyAt > Date.now() + 60 * 60 * 1000, 'readiness names the UTC rollover, not the next minute');
});

test('a key whose minute quota is spent waits for the minute, not the day', () => {
  resetState();
  noteRequest('p', 'm', 0);
  const exhausted = pickKey('p', ['a'], undefined, 'round_robin', L(1, 0));
  assert.equal(exhausted.exhausted, true);
  const until = exhausted.readyAt - Date.now();
  assert.ok(until > 0 && until <= 60000, 'ready within the current minute, got ' + until);
});

test('a parked key stays skipped; the cooldown fallback still applies', () => {
  resetState();
  recordFailure('p', 0, 'rate_limit', 'HTTP 429', { retryAfterMs: 30000 });
  assert.equal(pickKey('p', ['a', 'b'], undefined, 'round_robin').index, 1, 'the parked key is not presented');
  assert.equal(pickKey('p', ['a'], undefined, 'round_robin').exhausted, true, 'a lone parked key is handed back, marked');
  assert.ok(keyCooldownUntil('p', 0) > Date.now(), 'and its cooldown is what a Retry-After would name');
});

test('per-key quota counters survive a state flush and hydrate', () => {
  resetState();
  noteRequest('p', 'm', 0);
  noteRequest('p', 'm', 0);
  noteRequest('p', 'm', 1);
  const rows = serialize();
  resetState();
  assert.equal(hydrate(rows), true);
  const h = snapshot().find((x) => x.provider_id === 'p');
  assert.equal(h.keys.find((k) => k.key_index === 0).day_count, 2);
  assert.equal(h.keys.find((k) => k.key_index === 1).day_count, 1);
});

/* ---------------- end-to-end: the pool against a mock upstream ---------------- */

const DIR = './test/.tmp-keys';
let upstream, upstreamPort, app, store, apiKey;
const behaviour = { mode: 'ok', hits: [] };

before(async () => {
  await new Promise((resolve) => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch (_) {}
        const authHeader = req.headers.authorization || '';
        behaviour.hits.push({ key: authHeader.replace('Bearer ', '') });
        const mode = typeof behaviour.mode === 'function' ? behaviour.mode(body, authHeader) : behaviour.mode;
        if (mode === '429-daily') { res.writeHead(429); return res.end('{"error":{"message":"You have exceeded your daily limit of 50 requests"}}'); }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: 'x', choices: [{ index: 0, message: { role: 'assistant', content: 'pong from ' + authHeader.replace('Bearer ', '') }, finish_reason: 'stop' }], usage: { prompt_tokens: 2, completion_tokens: 2 } }));
      });
    }).listen(0, '127.0.0.1', () => { upstreamPort = upstream.address().port; resolve(); });
  });
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/test.db');
  app = createApp({ createStore: () => store });

  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  await repo.putConfig(store, {
    version: 1,
    generated_at: '2026-01-01T00:00:00Z',
    providers: [
      { provider_id: 'pool', base_url: `http://127.0.0.1:${upstreamPort}`, models: [{ model_id: 'm-1', key: 'm1', free: true }] }
    ],
    aliases: []
  });
  resetConfigCache();
  await repo.putProviderKeys(store, 'pool', ['key-one', 'key-two']);
  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'test')).key;
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

function reset(mode) {
  behaviour.mode = mode;
  behaviour.hits = [];
  resetState();
  resetDedup();
}

const auth = () => ({ authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' });
// Each request carries its own prompt: the dedup cache would otherwise serve
// a second identical request without reaching the pool at all.
const ask = (say) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'm-1', messages: [{ role: 'user', content: say || 'x' }] }) });

test('a 429 on one key moves the request to the next key in the pool', async () => {
  reset((b, h) => (h.endsWith('key-one') ? '429-daily' : 'ok'));
  const res = await ask('first');
  assert.equal(res.status, 200, 'the pool absorbs the spent account');
  assert.deepEqual(behaviour.hits.map((h) => h.key), ['key-one', 'key-two'], 'first key refused, second answered');
  const out = await res.json();
  assert.ok(out.choices[0].message.content.includes('key-two'));
});

test('after a key is parked, later requests go straight to the live one', async () => {
  reset((b, h) => (h.endsWith('key-one') ? '429-daily' : 'ok'));
  await ask('first');
  const n = behaviour.hits.length;
  const res = await ask('second');
  assert.equal(res.status, 200);
  assert.equal(behaviour.hits.length, n + 1, 'no second attempt is wasted on the parked key');
  assert.ok(behaviour.hits[n].key.endsWith('key-two'));
});

test('every key spent for the day answers 429 with a Retry-After, not a 502', async () => {
  reset('429-daily');
  const res = await ask('first');
  assert.equal(res.status, 429);
  const retryAfter = Number(res.headers.get('retry-after'));
  assert.ok(Number.isFinite(retryAfter) && retryAfter > 0, 'the caller is told when to come back');
  assert.ok(retryAfter <= 86400, 'the daily window is what is named');
});

test('the least_used setting spreads requests across the pool', async () => {
  reset('ok');
  await repo.setSetting(store, 'key_rotation', 'least_used');
  resetConfigCache();
  await ask('first');
  await ask('second');
  // round_robin would also alternate here; the assertion that matters is
  // that BOTH keys served, which is what least_used is for over a day.
  const served = new Set(behaviour.hits.map((h) => h.key));
  assert.ok(served.has('key-one') && served.has('key-two'), 'both accounts carried traffic');
  await repo.setSetting(store, 'key_rotation', 'round_robin');
  resetConfigCache();
});

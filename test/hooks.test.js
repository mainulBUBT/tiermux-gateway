// The deterministic seams M0 establishes: a movable clock, an awaitable
// deferred-work barrier, a full process-state reset, and exact store-call
// counting. No test here sleeps or waits on a timer.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { migrate } from '../src/store/migrate.js';
import { issueApiKey } from '../src/auth.js';
import * as repo from '../src/store/repo.js';
import { clockNow } from '../src/lib/clock.js';
import { recordFailure, keyCooldownUntil } from '../src/state.js';
import { putCached, getCached } from '../src/lib/dedup.js';
import { installClock, resetAll, instrumentStore, deferredCollector } from './helpers.js';

const DIR = './test/.tmp-hooks';

beforeEach(() => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
});

afterEach(() => {
  resetAll();
  rmSync(DIR, { recursive: true, force: true });
});

test('the clock is injectable and reset restores real time', () => {
  const clock = installClock(1_000_000);
  recordFailure('p1', 0, 'rate_limit', 'slow down', { retryAfterMs: 5000 });
  assert.equal(keyCooldownUntil('p1', 0), 1_005_000, 'the cooldown is measured on the injected clock');

  clock.advance(6000);
  assert.equal(clockNow(), 1_006_000);

  resetAll();
  assert.equal(keyCooldownUntil('p1', 0), 0, 'state and clock are both cleared');
  assert.ok(Math.abs(clockNow() - Date.now()) < 5000, 'resetClock hands time back to Date.now');
});

test('resetAll isolates module caches between tests', () => {
  putCached('k', 200, { ok: true });
  assert.ok(getCached('k'));
  recordFailure('p1', 0, 'rate_limit', 'x');
  assert.ok(keyCooldownUntil('p1', 0) > 0);

  resetAll();

  assert.equal(getCached('k'), null, 'dedup cache cleared');
  assert.equal(keyCooldownUntil('p1', 0), 0, 'routing state cleared');
});

test('deferred work is awaitable through the injected barrier', async () => {
  const store = createSqliteStore(DIR + '/defer.db');
  await migrate(store);
  await repo.putConfig(store, { version: 1, generated_at: new Date().toISOString(), providers: [], aliases: [] });
  const key = (await issueApiKey(store, 'operator')).key;
  const barrier = deferredCollector();
  const app = createApp({ createStore: () => store, deferTo: barrier.deferTo });

  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'nope/nothing', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 404);
  assert.ok(barrier.size() > 0, 'the request queued its bookkeeping instead of firing it blindly');

  await barrier.flush();
  assert.equal(barrier.size(), 0);
  const logged = await repo.recentRequestLog(store, 10);
  assert.equal(logged.length, 1, 'exactly one row was written, and it is done after the flush');
  assert.equal(logged[0].status, 404);
  store.close();
});

test('the instrumentation counts exact store calls', async () => {
  const inner = createSqliteStore(DIR + '/count.db');
  const store = instrumentStore(inner);

  await store.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
  await store.run('INSERT INTO t (v) VALUES (?)', ['a']);
  await store.run('INSERT INTO t (v) VALUES (?)', ['b']);
  const rows = await store.all('SELECT v FROM t ORDER BY id');
  const one = await store.first('SELECT v FROM t WHERE id = ?', [1]);

  assert.deepEqual(rows.map((r) => r.v), ['a', 'b']);
  assert.equal(one.v, 'a');
  assert.deepEqual(
    { all: store.counts.all, first: store.counts.first, run: store.counts.run, exec: store.counts.exec },
    { all: 1, first: 1, run: 2, exec: 1 }
  );
  assert.equal(store.counts.writes, 3);
  assert.equal(store.counts.reads, 2);
  inner.close();
});

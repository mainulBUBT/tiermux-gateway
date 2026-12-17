// Shared test seams: a movable clock, a full process-state reset, a store-call
// counter, and a D1 binding implemented over node:sqlite.
//
// Nothing here sleeps or waits on a timer. Time moves only through setClock,
// and deferred work is awaited through the collector a test passes to
// createApp({ deferTo }).
import { DatabaseSync } from 'node:sqlite';

import { setClock, resetClock } from '../src/lib/clock.js';
import { resetState } from '../src/state.js';
import { resetConfigCache } from '../src/config.js';
import { resetDedup } from '../src/lib/dedup.js';
import { resetRateLimits } from '../src/lib/ratelimit.js';
import { resetAffinity } from '../src/lib/affinity.js';
import { resetHedgeBudget, resetNoUsageOption } from '../src/inference.js';
import { resetPointers } from '../src/router.js';
import { resetKeyPoolFingerprints } from '../src/keypool.js';
import { resetSignupThrottle } from '../src/accounts.js';
import { resetAppCaches } from '../src/app.js';

// A clock a test owns. Returns the controls; call resetAll() (or resetClock())
// afterwards so a frozen clock never leaks into the next test file.
export function installClock(startMs = Date.UTC(2026, 0, 15, 12, 0, 0)) {
  let at = startMs;
  setClock(() => at);
  return {
    now: () => at,
    set: (ms) => { at = Number(ms); },
    advance: (ms) => { at += Number(ms); return at; }
  };
}

// Every module-level cache in the process, cleared. Order-sensitive tests call
// this in afterEach so one test's rotation pointer or learned state cannot
// decide the next one's answer.
export function resetAll() {
  resetClock();
  resetState();          // providers, keys, pairs, pending switches, affinity
  resetConfigCache();
  resetDedup();
  resetRateLimits();
  resetAffinity();
  resetHedgeBudget();
  resetNoUsageOption();
  resetPointers();
  resetKeyPoolFingerprints();
  resetSignupThrottle();
  resetAppCaches();
}

// Wraps a store so a test can count exactly what the request path did with it.
// `writes` counts run/exec/batch calls, `reads` counts all/first.
export function instrumentStore(store) {
  const counts = { all: 0, first: 0, run: 0, exec: 0, batch: 0, reads: 0, writes: 0 };
  const wrapped = { ...store, counts };
  for (const method of ['all', 'first', 'run', 'exec', 'batch']) {
    if (typeof store[method] !== 'function') continue;
    wrapped[method] = (...args) => {
      counts[method]++;
      if (method === 'run' || method === 'exec' || method === 'batch') counts.writes++;
      else counts.reads++;
      return store[method](...args);
    };
  }
  return wrapped;
}

// The collector a test hands createApp({ deferTo }) so background bookkeeping
// becomes awaitable. flush() drains it, including work queued while draining.
export function deferredCollector() {
  const pending = [];
  return {
    deferTo: (promise) => pending.push(promise),
    size: () => pending.length,
    async flush() {
      while (pending.length) await pending.shift();
    }
  };
}

// Cloudflare's D1 binding API, over node:sqlite: prepare(sql).bind(...).all/
// first/run, db.batch([...]) and db.exec(sql). Enough for createD1Store and the
// migration runner to run unchanged against the same SQL the real binding gets.
export function createFakeD1(filePath = ':memory:') {
  const db = new DatabaseSync(filePath);
  db.exec('PRAGMA foreign_keys = ON');
  let batchTail = Promise.resolve();

  const norm = (params) => params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });

  const statement = (sql, params = []) => ({
    sql,
    params,
    bind(...next) { return statement(sql, next); },
    async all() { return { results: db.prepare(sql).all(...norm(params)) }; },
    async first() {
      const row = db.prepare(sql).get(...norm(params));
      return row === undefined ? null : row;
    },
    async run() {
      const r = db.prepare(sql).run(...norm(params));
      return { results: [], success: true, meta: { changes: Number(r.changes || 0) } };
    }
  });

  return {
    prepare: (sql) => statement(sql),
    // D1's batch is one implicit transaction: a failing statement rolls the
    // whole list back. Mirrored here so a rollback test means something.
    // Concurrent batches are serialised the way the real service serialises
    // writes, so two BEGINs can never interleave on one connection.
    batch(list) {
      const run = batchTail.then(async () => {
        db.exec('BEGIN');
        try {
          const out = [];
          for (const s of list) out.push(await s.run());
          db.exec('COMMIT');
          return out;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      });
      batchTail = run.catch(() => {});
      return run;
    },
    async exec(sql) { db.exec(sql); },
    close: () => db.close()
  };
}

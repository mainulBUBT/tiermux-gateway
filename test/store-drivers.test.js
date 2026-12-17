// Both storage backends, run against the same SQL, and the migration runner on
// a fresh database and on one that already holds an install's data.
//
// D1's engine is SQLite, so the fake D1 binding below is a faithful stand-in
// for the driver surface d1-store.js uses -- which is exactly the claim these
// tests exist to hold: the Workers and Node targets run identical statements.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createSqliteStore } from '../src/store/sqlite-store.js';
import { createD1Store } from '../src/store/d1-store.js';
import { migrate } from '../src/store/migrate.js';
import { MIGRATIONS } from '../src/store/migrations/index.js';
import { createFakeD1 } from './helpers.js';
import { splitStatements } from '../src/store/d1-store.js';

const DIR = './test/.tmp-drivers';

beforeEach(() => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
});

afterEach(() => rmSync(DIR, { recursive: true, force: true }));

const ids = () => MIGRATIONS.map((m) => m.id);

function sqliteAt(name) {
  return createSqliteStore(DIR + '/' + name);
}

function d1At(name) {
  const db = createFakeD1(DIR + '/' + name);
  const store = createD1Store(db);
  store.close = () => db.close();
  return store;
}

const DRIVERS = [
  ['sqlite', sqliteAt],
  ['fake D1', d1At]
];

test('both drivers answer the same SQL with the same rows', async () => {
  const out = [];
  for (const [name, open] of DRIVERS) {
    const store = open('parity-' + name.replace(/\W+/g, '') + '.db');
    await store.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT, n INTEGER)');
    await store.run('INSERT INTO t (v, n) VALUES (?, ?)', ['a', 1]);
    await store.run('INSERT INTO t (v, n) VALUES (?, ?)', ['b', 2]);
    await store.run('UPDATE t SET n = ? WHERE v = ?', [10, 'a']);
    out.push({
      name,
      all: await store.all('SELECT id, v, n FROM t ORDER BY id'),
      first: await store.first('SELECT COUNT(*) AS c, SUM(n) AS s FROM t'),
      missing: await store.first('SELECT * FROM t WHERE id = ?', [999]),
      changes: await store.run('DELETE FROM t WHERE v = ?', ['b'])
    });
    store.close();
  }
  assert.deepEqual(out[0].all, out[1].all);
  assert.deepEqual(out[0].first, out[1].first);
  assert.equal(out[0].missing, null);
  assert.equal(out[1].missing, null);
  assert.equal(out[0].changes.changes, 1);
  assert.equal(out[1].changes.changes, 1);
});

test('migrations apply on a fresh database, twice, on both drivers', async () => {
  for (const [name, open] of DRIVERS) {
    const file = 'fresh-' + name.replace(/\W+/g, '') + '.db';
    const first = open(file);
    await migrate(first);
    first.close();

    // A new store over the same file: the second run reads schema_version from
    // the database rather than a memo, so it is a real re-run.
    const second = open(file);
    await migrate(second);
    const rows = await second.all('SELECT id FROM schema_version', []);
    assert.deepEqual(rows.map((r) => r.id).sort(), ids().slice().sort(), name + ': every migration recorded once');
    second.close();
  }
});

test('migrations extend a pre-existing install without losing its data', async () => {
  const LEGACY = 7; // the schema an install shipped before this change has
  for (const [name, open] of DRIVERS) {
    const file = 'seeded-' + name.replace(/\W+/g, '') + '.db';
    const store = open(file);

    // Rebuild the old world: only the first seven migrations, recorded as applied.
    await store.exec('CREATE TABLE IF NOT EXISTS schema_version (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
    for (const m of MIGRATIONS.slice(0, LEGACY)) {
      for (const stmt of splitStatements(m.sql)) await store.exec(stmt);
      await store.run('INSERT OR IGNORE INTO schema_version (id, applied_at) VALUES (?, ?)', [m.id, new Date(0).toISOString()]);
    }

    // An install with something to lose.
    await store.run('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)', ['site_name', 'Legacy Gateway', '2026-01-01']);
    await store.run('INSERT INTO provider_keys (provider_id, keys, updated_at) VALUES (?, ?, ?)', ['groq', JSON.stringify(['sk-legacy']), '2026-01-01']);
    await store.run('INSERT INTO request_log (ts, requested_model, provider_id, model_id, status) VALUES (?, ?, ?, ?, ?)',
      ['2026-01-01T00:00:00Z', 'prism', 'groq', 'llama-70b', 200]);
    await store.run('INSERT INTO users (id, email, password_hash, session_salt, created_at) VALUES (?, ?, ?, ?, ?)',
      ['usr_old', 'old@example.com', 'h', 's', '2026-01-01']);

    // The upgrade runs.
    await migrate(store);

    const versions = await store.all('SELECT id FROM schema_version', []);
    assert.deepEqual(versions.map((r) => r.id).sort(), ids().slice().sort(), name + ': the new migrations were recorded');
    assert.equal((await store.first('SELECT value FROM settings WHERE key = ?', ['site_name'])).value, 'Legacy Gateway');
    assert.deepEqual(JSON.parse((await store.first('SELECT keys FROM provider_keys WHERE provider_id = ?', ['groq'])).keys), ['sk-legacy']);
    assert.equal((await store.first('SELECT COUNT(*) AS c FROM request_log')).c, 1);
    assert.equal((await store.first('SELECT email FROM users WHERE id = ?', ['usr_old'])).email, 'old@example.com');
    store.close();
  }
});

test('batch is atomic on both drivers, and concurrent batches serialize', async () => {
  for (const [name, open] of DRIVERS) {
    const store = open('batch-' + name.replace(/\W+/g, '') + '.db');
    await store.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');

    await assert.rejects(() => store.batch([
      { sql: 'INSERT INTO t (id, v) VALUES (?, ?)', params: [1, 'a'] },
      { sql: 'INSERT INTO t (id, v) VALUES (?, ?)', params: [1, 'duplicate'] }
    ]), name + ': the failing statement rejects the batch');
    assert.equal((await store.first('SELECT COUNT(*) AS n FROM t')).n, 0, name + ': nothing from the failed batch survived');

    await Promise.all(Array.from({ length: 5 }, (_, i) => store.batch([
      { sql: 'INSERT INTO t (id, v) VALUES (?, ?)', params: [i + 10, 'x' + i] }
    ])));
    assert.equal((await store.first('SELECT COUNT(*) AS n FROM t')).n, 5, name + ': every concurrent batch landed');
    store.close();
  }
});

test('a real migration error is not swallowed', async () => {
  const store = sqliteAt('broken.db');
  MIGRATIONS.push({ id: '9999_bad', sql: 'THIS IS NOT SQL;' });
  try {
    await assert.rejects(() => migrate(store), /syntax error|near/i);
  } finally {
    MIGRATIONS.pop();
    store.close();
  }
});

test('a duplicate-column error is treated as already applied', async () => {
  const file = DIR + '/dupe.db';
  const first = createSqliteStore(file);
  await migrate(first);
  // The crash-after-column-before-version row the runner is written for.
  await first.run('DELETE FROM schema_version WHERE id = ?', ['0003_request_log_profile']);
  first.close();

  const second = createSqliteStore(file);
  await migrate(second);
  const versions = await second.all('SELECT id FROM schema_version', []);
  assert.deepEqual(versions.map((r) => r.id).sort(), ids().slice().sort());
  second.close();
});

// Tests for the remote ⇄ local database sync.
//
// The engine is driven by a fake remote over an in-memory SQLite database:
// D1 *is* SQLite, so the fake is the same SQL without the network, and the
// test can assert on real rows instead of on the shape of a mocked answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import {
  workerFromUrl, parseTables, diffRows, diffStatements, pull, plan, apply, summarize, resetAdminPassword
} from '../src/setup/dbsync.js';
import { verifyPassword } from '../src/lib/crypto.js';

/* ---------------- the address ---------------- */

test('a workers.dev address carries the Worker and the account name', () => {
  assert.deepEqual(workerFromUrl('https://tg.free-router.workers.dev'), {
    scriptName: 'tg', subdomain: 'free-router', url: 'https://tg.free-router.workers.dev'
  });
  assert.deepEqual(workerFromUrl('tg.free-router.workers.dev/'), {
    scriptName: 'tg', subdomain: 'free-router', url: 'https://tg.free-router.workers.dev'
  });
});

test('anything that is not workers.dev is refused with the reason', () => {
  assert.throws(() => workerFromUrl(''), /Give the gateway address/);
  assert.throws(() => workerFromUrl('https://gateway.example.com'), /Only a workers.dev address/);
});

/* ---------------- which tables ---------------- */

test('the default set is data, not logs or routing memory', () => {
  const tables = parseTables('');
  assert.ok(tables.includes('settings'));
  assert.ok(tables.includes('provider_keys'));
  assert.ok(tables.includes('users'));
  assert.ok(!tables.includes('request_log'));
  assert.ok(!tables.includes('routing_state'));
  assert.ok(!tables.includes('schema_version'), 'a stale migration marker could skip a migration');
});

test('an explicit list and all are honoured, a typo is refused', () => {
  assert.deepEqual(parseTables('settings,config'), ['settings', 'config']);
  assert.ok(parseTables('all').includes('request_log'));
  assert.throws(() => parseTables('settings,nope'), /Unknown table: nope/);
});

/* ---------------- the diff ---------------- */

const local = [
  { id: 'a', v: 'same' },
  { id: 'b', v: 'changed-here' },
  { id: 'c', v: 'new' }
];
const remote = [
  { id: 'a', v: 'same' },
  { id: 'b', v: 'old' },
  { id: 'd', v: 'gone-here' }
];

test('rows are matched by primary key: insert, update, delete', () => {
  // api_keys has pk id, the shape both sides return.
  const d = diffRows('api_keys', local.map((r) => ({ ...r })), remote.map((r) => ({ ...r })));
  assert.deepEqual(d.inserts.map((r) => r.id), ['c']);
  assert.deepEqual(d.updates.map((u) => u.after.id), ['b']);
  assert.deepEqual(d.deletes.map((r) => r.id), ['d']);
  assert.equal(summarize([d])[0].updates, 1);
});

test('a composite primary key distinguishes rows that share one column', () => {
  const d = diffRows('account_usage',
    [{ user_id: 'u', hour: '1', requests: 2 }, { user_id: 'u', hour: '2', requests: 1 }],
    [{ user_id: 'u', hour: '1', requests: 2 }, { user_id: 'u', hour: '2', requests: 9 }]);
  assert.equal(d.updates.length, 1);
  assert.equal(d.updates[0].after.hour, '2');
});

test('statements release a unique value before taking it', () => {
  const d = diffRows('users',
    [{ id: 'keep', email: 'taken@x', name: 'K' }, { id: 'new', email: 'free@x', name: 'N' }],
    [{ id: 'keep', email: 'old@x', name: 'K' }, { id: 'gone', email: 'free@x', name: 'G' }]);
  const stmts = diffStatements(d);
  const kinds = stmts.map((s) => s.sql.split(' ')[0]);
  assert.deepEqual(kinds, ['DELETE', 'UPDATE', 'INSERT'], 'delete, then update, then insert');
  assert.match(stmts[0].sql, /DELETE FROM "users" WHERE "id" = \?/);
  assert.match(stmts[1].sql, /UPDATE "users" SET "email" = \?, "name" = \? WHERE "id" = \?/);
  assert.deepEqual(stmts[2].params, ['new', 'free@x', 'N']);
});

/* ---------------- pull / plan / push ---------------- */

// The same SQL the real remote receives, executed locally: a fake D1.
function fakeRemote(db) {
  return {
    async query(sql, params = []) { return db.prepare(sql).all(...params); },
    async schema() {
      return db.prepare(
        "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL " +
        "AND type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' ORDER BY type DESC, name"
      ).all();
    },
    async columns(table) { return db.prepare('PRAGMA table_info("' + table + '")').all().map((r) => r.name); },
    async readTable(table, pk) {
      return db.prepare('SELECT * FROM "' + table + '" ORDER BY ' + pk.map((c) => '"' + c + '"').join(', ')).all();
    }
  };
}

function tenant() {
  const dir = mkdtempSync(join(tmpdir(), 'tiermux-dbsync-'));
  return { dir, file: join(dir, 'gateway.db'), done: () => rmSync(dir, { recursive: true, force: true }) };
}

function remoteDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '');
    CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users (email);
    INSERT INTO settings VALUES ('fallback_alias', 'auto', 't1');
    INSERT INTO users VALUES ('u1', 'a@x', 'A');
  `);
  return db;
}

test('pull copies rows and schema; push sends only what changed', async () => {
  const t = tenant();
  const remote = remoteDb();
  try {
    const got = await pull({ remote: fakeRemote(remote), file: t.file, tables: 'settings,users' });
    assert.deepEqual(got.counts, { settings: 1, users: 1 });

    const localDb = new DatabaseSync(t.file);
    assert.equal(localDb.prepare('SELECT value FROM settings').get().value, 'auto');
    assert.equal(localDb.prepare('SELECT name FROM users').get().name, 'A');

    // Change one row, add one, remove one -- exactly what an operator editing
    // the local file (or the local panel) does.
    localDb.exec("UPDATE settings SET value = 'ordered' WHERE key = 'fallback_alias'");
    localDb.exec("INSERT INTO users VALUES ('u2', 'b@x', 'B')");
    localDb.exec("DELETE FROM users WHERE id = 'u1'");
    localDb.close();

    const diffs = await plan({ remote: fakeRemote(remote), file: t.file, tables: 'settings,users' });
    assert.deepEqual(summarize(diffs), [
      { table: 'settings', inserts: 0, updates: 1, deletes: 0 },
      { table: 'users', inserts: 1, updates: 0, deletes: 1 }
    ]);

    const applied = await apply({ remote: fakeRemote(remote), diffs });
    assert.equal(applied, 3);
    assert.equal(remote.prepare('SELECT value FROM settings').get().value, 'ordered');
    assert.deepEqual(remote.prepare('SELECT id FROM users ORDER BY id').all().map((r) => r.id), ['u2']);
  } finally {
    remote.close();
    t.done();
  }
});

test('pull ignores SQLite internal tables such as sqlite_sequence', async () => {
  const t = tenant();
  const remote = new DatabaseSync(':memory:');
  remote.exec(`
    CREATE TABLE IF NOT EXISTS request_log (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL);
    INSERT INTO request_log (ts) VALUES ('now');
  `);
  try {
    // request_log's AUTOINCREMENT makes the remote carry sqlite_sequence,
    // whose CREATE TABLE is reserved and must never be replayed locally.
    const got = await pull({ remote: fakeRemote(remote), file: t.file, tables: 'request_log' });
    assert.equal(got.counts.request_log, 1);
    const localFile = new DatabaseSync(t.file);
    assert.equal(localFile.prepare('SELECT COUNT(*) AS n FROM request_log').get().n, 1);
    localFile.close();
  } finally {
    remote.close();
    t.done();
  }
});

test('pull refuses before deleting when the local schema is older', async () => {
  const t = tenant();
  const remote = remoteDb();
  try {
    const old = new DatabaseSync(t.file);
    old.exec("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    old.exec("INSERT INTO settings VALUES ('keep', 'me')");
    old.close();

    await assert.rejects(
      () => pull({ remote: fakeRemote(remote), file: t.file, tables: 'settings' }),
      /missing column updated_at/
    );

    const after = new DatabaseSync(t.file);
    assert.equal(after.prepare('SELECT value FROM settings').get().value, 'me', 'nothing may be deleted on a refused pull');
    after.close();
  } finally {
    remote.close();
    t.done();
  }
});

test('the admin password is replaced, never read back', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE admin (
      id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL,
      password_hash TEXT NOT NULL, session_salt TEXT NOT NULL,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    INSERT INTO admin VALUES (1, 'admin', 'pbkdf2$12000$00$00', 'old-salt', 'then', 'then');
  `);
  try {
    const r = await resetAdminPassword({ remote: fakeRemote(db), password: 'new-password-1' });
    assert.equal(r.username, 'admin');
    const row = db.prepare('SELECT * FROM admin').get();
    assert.ok(await verifyPassword('new-password-1', row.password_hash));
    assert.ok(!(await verifyPassword('not-the-password', row.password_hash)));
    assert.notEqual(row.session_salt, 'old-salt', 'rotating the salt signs out every old cookie');

    await assert.rejects(
      () => resetAdminPassword({ remote: fakeRemote(db), password: 'short' }),
      /at least 10 characters/
    );
  } finally {
    db.close();
  }
});

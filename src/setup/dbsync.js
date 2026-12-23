// Remote ⇄ local database sync for the installer/updater.
//
// The remote half of a deployment is a Worker over D1; the local half is the
// same SQLite file the Node target runs on. D1's engine *is* SQLite, so a table
// copied down is exactly the rows the panel would show, and a row changed here
// is a plain INSERT/UPDATE/DELETE there -- no export format, no per-target
// code path.
//
// Three commands sit on this module (scripts/cli.mjs `db ...`):
//
//   pull   remote -> local file
//   diff   what push would change, without changing anything
//   push   local file -> remote, one changed row at a time
//
// The token is the same Cloudflare API token a deploy uses. Nothing here talks
// to the gateway over HTTP: the D1 database *is* the deployment's state, and
// the query API reaches it even when the Worker itself is broken.
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

import {
  d1All, listDatabases, listScripts, registeredSubdomain, scriptDatabase
} from './cloudflare.js';
import { hashPassword, randomHex } from '../lib/crypto.js';

/* ---------- what a sync carries ---------- */

// Every table the schema has, with the primary key that decides whether two
// rows are the same row. The key is not discovered from the database on
// purpose: D1's query API returns rows, not table metadata, and a wrong guess
// here turns an update into a duplicate.
//
// `off` tables are excluded unless named explicitly (or --tables all):
// request_log is append-only history (large, and pushing old rows back is
// meaningless), state/routing_state are live routing memory the gateway
// rewrites on its own, and schema_version is migration bookkeeping -- a stale
// copy pushed to a newer deployment could make it skip a migration.
export const SYNC_TABLES = [
  { name: 'config', pk: ['id'] },
  { name: 'settings', pk: ['key'] },
  { name: 'provider_keys_pool', pk: ['id'] },
  { name: 'provider_keys', pk: ['provider_id'] },
  { name: 'api_keys', pk: ['id'] },
  { name: 'users', pk: ['id'] },
  { name: 'key_owners', pk: ['api_key_id'] },
  { name: 'account_usage', pk: ['user_id', 'hour'] },
  { name: 'orders', pk: ['id'] },
  { name: 'admin', pk: ['id'] },
  { name: 'request_log', pk: ['id'], off: true },
  { name: 'state', pk: ['id'], off: true },
  { name: 'routing_state', pk: ['id'], off: true },
  { name: 'schema_version', pk: ['id'], off: true }
];

const TABLE_NAMES = SYNC_TABLES.map((t) => t.name);

export function primaryKey(table) {
  const meta = SYNC_TABLES.find((t) => t.name === table);
  if (!meta) throw new Error('Unknown table: ' + table);
  return meta.pk;
}

// '' -> the default set, 'all' -> every table, otherwise a comma-separated list.
// Rejecting an unknown name here means a typo cannot silently sync nothing.
export function parseTables(spec) {
  if (!spec) return SYNC_TABLES.filter((t) => !t.off).map((t) => t.name);
  if (spec === 'all') return TABLE_NAMES.slice();
  const wanted = String(spec).split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = wanted.filter((n) => !TABLE_NAMES.includes(n));
  if (unknown.length) {
    throw new Error(
      'Unknown table' + (unknown.length === 1 ? ': ' : 's: ') + unknown.join(', ') +
      '. Known tables: ' + TABLE_NAMES.join(', ')
    );
  }
  return wanted;
}

/* ---------- the address ---------- */

// A workers.dev address carries the two things the API needs: the script name
// (first label) and the account's workers.dev name (the rest before
// workers.dev). https://tg.free-router.workers.dev -> tg + free-router.
export function workerFromUrl(url) {
  const text = String(url || '').trim();
  if (!text) throw new Error('Give the gateway address, e.g. https://tg.free-router.workers.dev');
  const withScheme = /^https?:\/\//i.test(text) ? text : 'https://' + text;

  let parsed;
  try { parsed = new URL(withScheme); } catch (_) { throw new Error('"' + text + '" is not an address.'); }
  const parts = parsed.hostname.toLowerCase().split('.');
  if (parts.length < 4 || parts[parts.length - 2] !== 'workers' || parts[parts.length - 1] !== 'dev') {
    throw new Error(
      'Only a workers.dev address can be resolved to a Worker automatically (' + parsed.hostname + '). ' +
      'Use the address Cloudflare gave the deployment, e.g. https://name.sub.workers.dev'
    );
  }
  return {
    scriptName: parts[0],
    subdomain: parts.slice(1, -2).join('.'),
    url: 'https://' + parsed.hostname
  };
}

// The Worker, the D1 database behind it, and the account they belong to -- all
// cross-checked, because syncing the wrong database is silent data loss.
export async function resolveTarget(token, accountId, url) {
  const at = workerFromUrl(url);

  const sub = await registeredSubdomain(token, accountId).catch(() => '');
  if (sub && at.subdomain && sub !== at.subdomain) {
    throw new Error(
      'That address is under "' + at.subdomain + '.workers.dev", but this account\'s workers.dev name is "' +
      sub + '". The token and the URL must belong to the same Cloudflare account.'
    );
  }

  const scripts = await listScripts(token, accountId);
  if (scripts.length && !scripts.includes(at.scriptName)) {
    throw new Error(
      'No Worker named "' + at.scriptName + '" in this account. It has: ' + scripts.join(', ') + '.'
    );
  }

  const databaseId = await scriptDatabase(token, accountId, at.scriptName);
  if (!databaseId) {
    throw new Error('The Worker "' + at.scriptName + '" has no D1 database bound to it.');
  }
  const databases = await listDatabases(token, accountId).catch(() => []);
  const db = databases.find((d) => d.id === databaseId);
  return { ...at, accountId, databaseId, databaseName: db ? db.name : '' };
}

/* ---------- remote ---------- */

// The few reads a sync needs from D1, in one object so the engine can be
// driven by a fake in tests without a network or a Cloudflare account.
export function d1Remote(token, accountId, databaseId) {
  const query = (sql, params = []) => d1All(token, accountId, databaseId, sql, params);

  return {
    query,

    async schema() {
      // Tables before indexes (type DESC: 'table' > 'index'), so an index's
      // CREATE never runs before the table it belongs to. SQLite's internal
      // tables (sqlite_sequence from an AUTOINCREMENT column, sqlite_stat1)
      // are skipped: their names are reserved and cannot be created locally.
      return query(
        "SELECT type, name, tbl_name, sql FROM sqlite_master " +
        "WHERE sql IS NOT NULL AND type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' " +
        'ORDER BY type DESC, name'
      );
    },

    async columns(table) {
      try {
        const rows = await query('SELECT name FROM pragma_table_info(?)', [table]);
        return rows.map((r) => r.name);
      } catch (_) {
        // Older D1 builds may not expose the table-valued pragma.
        const rows = await query('PRAGMA table_info(' + quote(table) + ')');
        return rows.map((r) => r.name);
      }
    },

    async readTable(table, pk) {
      const rows = [];
      const order = pk.map(quote).join(', ');
      // Paged by primary key rather than fetched in one answer: a catalog row
      // (config.providers) is large, and D1 caps a single response.
      for (;;) {
        const page = await query(
          'SELECT * FROM ' + quote(table) + ' ORDER BY ' + order +
          ' LIMIT ' + PAGE + ' OFFSET ' + rows.length
        );
        rows.push(...page);
        if (page.length < PAGE) return rows;
      }
    }
  };
}

const PAGE = 500;

/* ---------- local ---------- */

// node:sqlite is loaded only when a db command actually runs. It is an
// experimental module and prints a warning on import; a deploy or a status
// check has no business carrying that line in its output.
let sqlite = null;
async function databaseClass() {
  if (!sqlite) sqlite = (await import('node:sqlite')).DatabaseSync;
  return sqlite;
}

async function openLocal(file, { mustExist }) {
  if (mustExist && !existsSync(file)) {
    throw new Error('No local database at ' + file + '. Pull the remote one first.');
  }
  mkdirSync(dirname(file), { recursive: true });
  const DatabaseSync = await databaseClass();
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}

function localColumns(db, table) {
  return db.prepare('PRAGMA table_info(' + quote(table) + ')').all().map((r) => r.name);
}

function localRows(db, table) {
  return db.prepare('SELECT * FROM ' + quote(table)).all();
}

function hasTable(db, table) {
  return !!db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?").get(table);
}

// The remote schema statement as stored by SQLite has no IF NOT EXISTS (that
// is not part of the stored text), and pull must never drop a local table that
// already exists -- it only fills in what is missing.
function withIfNotExists(sql) {
  const text = String(sql);
  // Migrations create their tables with IF NOT EXISTS, and SQLite stores the
  // statement as written -- adding a second guard would be a syntax error.
  if (/^\s*CREATE\s+(UNIQUE\s+)?(TABLE|INDEX)\s+IF\s+NOT\s+EXISTS\s+/i.test(text)) return text;
  return text.replace(
    /^CREATE\s+(UNIQUE\s+)?(TABLE|INDEX)\s+/i,
    (m, unique, kind) => 'CREATE ' + (unique || '') + kind + ' IF NOT EXISTS '
  );
}

function insertLocal(db, table, row) {
  const cols = Object.keys(row);
  if (!cols.length) return;
  db.prepare(
    'INSERT INTO ' + quote(table) + ' (' + cols.map(quote).join(', ') + ') VALUES (' +
    cols.map(() => '?').join(', ') + ')'
  ).run(...cols.map((c) => param(row[c])));
}

/* ---------- values ---------- */

// node:sqlite and D1 return the same JSON-ish shapes, but booleans and
// undefined reach a binding from shared code, and bigints come back from
// INTEGER PRIMARY KEY on some Node versions.
export function param(v) {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'bigint') return Number(v);
  if (v instanceof Uint8Array) return Buffer.from(v).toString('base64');
  return v;
}

function value(v) {
  return param(v);
}

function rowKey(row, pk) {
  return JSON.stringify(pk.map((c) => value(row[c])));
}

function sameRow(a, b) {
  const cols = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const c of cols) {
    if (JSON.stringify(value(a[c])) !== JSON.stringify(value(b[c]))) return false;
  }
  return true;
}

function quote(name) {
  return '"' + String(name).replace(/"/g, '""') + '"';
}

/* ---------- diff ---------- */

// One table's changes, matched by primary key: a row only here is an insert, a
// row only remotely is a delete, and a row both hold with any column different
// is an update.
export function diffRows(table, local, remote) {
  const pk = primaryKey(table);
  const here = new Map(local.map((r) => [rowKey(r, pk), r]));
  const there = new Map(remote.map((r) => [rowKey(r, pk), r]));

  const out = { table, pk, inserts: [], updates: [], deletes: [] };
  for (const [k, row] of here) {
    const before = there.get(k);
    if (!before) out.inserts.push(row);
    else if (!sameRow(before, row)) out.updates.push({ before, after: row });
  }
  for (const [k, row] of there) if (!here.has(k)) out.deletes.push(row);
  return out;
}

export function summarize(diffs) {
  return diffs.map((d) => ({
    table: d.table,
    inserts: d.inserts.length,
    updates: d.updates.length,
    deletes: d.deletes.length
  }));
}

export function changedCount(diffs) {
  return diffs.reduce((n, d) => n + d.inserts.length + d.updates.length + d.deletes.length, 0);
}

// The statements that make the remote match the local rows.
//
// Order is deletes -> updates -> inserts on purpose: a UNIQUE column
// (users.email, orders.reference) can be the value a later write wants to take,
// and SQLite checks it on the first write. Releasing a value before taking it
// is what makes a rename work in one push.
export function diffStatements(diff) {
  const stmts = [];
  const pk = diff.pk;

  for (const row of diff.deletes) {
    stmts.push({
      sql: 'DELETE FROM ' + quote(diff.table) + ' WHERE ' + pk.map((c) => quote(c) + ' = ?').join(' AND '),
      params: pk.map((c) => param(row[c]))
    });
  }

  for (const { after } of diff.updates) {
    const cols = Object.keys(after).filter((c) => !pk.includes(c));
    if (!cols.length) continue;
    stmts.push({
      sql: 'UPDATE ' + quote(diff.table) + ' SET ' + cols.map((c) => quote(c) + ' = ?').join(', ') +
        ' WHERE ' + pk.map((c) => quote(c) + ' = ?').join(' AND '),
      params: [...cols.map((c) => param(after[c])), ...pk.map((c) => param(after[c]))]
    });
  }

  for (const row of diff.inserts) {
    const cols = Object.keys(row);
    stmts.push({
      sql: 'INSERT INTO ' + quote(diff.table) + ' (' + cols.map(quote).join(', ') + ') VALUES (' +
        cols.map(() => '?').join(', ') + ')',
      params: cols.map((c) => param(row[c]))
    });
  }

  return stmts;
}

/* ---------- the three commands ---------- */

// Remote -> local. The selected tables are replaced; every other table in the
// local file is left alone, and only the selected tables' schema is applied,
// so a fresh file gets exactly the tables that were asked for.
export async function pull({ remote, file, tables, onStep = () => {} }) {
  const selected = parseTables(tables);

  onStep({ step: 'schema', message: 'Reading the remote schema' });
  const schema = await remote.schema();

  const downloaded = {};
  for (const table of selected) {
    onStep({ step: 'data', message: 'Downloading ' + table });
    downloaded[table] = await remote.readTable(table, primaryKey(table));
  }

  const counts = {};
  const db = await openLocal(file, { mustExist: false });
  try {
    for (const s of schema) {
      // Only the selected tables and their indexes (tbl_name is the indexed
      // table for an index). The local file does not need the remote's
      // unrelated tables -- the app's own migrations create them when it
      // runs -- and this keeps a settings sync from carrying request_log's
      // schema along with it.
      if (!selected.includes(s.tbl_name)) continue;
      try { db.exec(withIfNotExists(s.sql)); } catch (e) {
        if (!/already exists/i.test(String(e.message))) throw e;
      }
    }

    // Checked before anything is deleted: a local file whose schema is older
    // than the remote's would lose its rows to an insert that cannot work.
    for (const table of selected) {
      if (!hasTable(db, table)) continue;
      const have = localColumns(db, table);
      const want = await remote.columns(table);
      const missing = want.filter((c) => !have.includes(c));
      if (missing.length) {
        throw new Error(
          'The local table "' + table + '" is missing column' + (missing.length === 1 ? ' ' : 's ') +
          missing.join(', ') + ' that the remote has. Run the gateway locally once so its migrations ' +
          'catch up, or pull into a fresh file with --file.'
        );
      }
    }

    db.exec('BEGIN');
    try {
      for (const table of selected) {
        if (!hasTable(db, table)) continue;
        db.exec('DELETE FROM ' + quote(table));
        for (const row of downloaded[table]) insertLocal(db, table, row);
        counts[table] = downloaded[table].length;
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }

  return { file, tables: selected, counts };
}

// Local -> the remote, as a plan. Reads only; apply() does the writes.
export async function plan({ remote, file, tables }) {
  const selected = parseTables(tables);
  const db = await openLocal(file, { mustExist: true });
  try {
    const diffs = [];
    for (const table of selected) {
      if (!hasTable(db, table)) {
        throw new Error('The local database has no table "' + table + '". Pull first, or name a table it has.');
      }
      diffs.push(diffRows(table, localRows(db, table), await remote.readTable(table, primaryKey(table))));
    }
    return diffs;
  } finally {
    db.close();
  }
}

// One statement at a time, over the query API. D1 has no interactive
// transaction across calls, so a failure halfway leaves the rows already
// written -- which the next push finishes, because every statement is derived
// from a fresh diff.
export async function apply({ remote, diffs, onStep = () => {} }) {
  let applied = 0;
  for (const diff of diffs) {
    const stmts = diffStatements(diff);
    onStep({ step: diff.table, message: diff.table + ': ' + stmts.length + ' change' + (stmts.length === 1 ? '' : 's') });
    for (const s of stmts) {
      await remote.query(s.sql, s.params);
      applied++;
    }
  }
  return applied;
}

/* ---------- the locked-out case ---------- */

// Replaces the admin password on a deployment whose panel login is lost.
//
// The gateway stores a PBKDF2 hash, so the old password cannot be recovered --
// only replaced. This is deliberately not a "forgot password" link on the
// panel: anyone who can reach this needs the Cloudflare token, which is
// already root over the whole deployment, and a public reset endpoint would
// hand the gateway to anyone who found the URL.
export async function resetAdminPassword({ remote, password, username }) {
  if (String(password || '').length < 10) throw new Error('The new password must be at least 10 characters.');

  const rows = await remote.query('SELECT id, username FROM admin LIMIT 1');
  if (!rows.length) throw new Error('This deployment has no admin account yet. Open /panel/install instead.');
  const row = rows[0];

  const user = username ? String(username).trim() : row.username;
  if (!user || user.length < 3) throw new Error('The username must be at least 3 characters.');

  // A fresh salt does two jobs: it makes the new hash independent of the old
  // one, and rotating session_salt signs out every cookie the old password
  // issued -- the same thing a password change in the panel does.
  const salt = randomHex(32);
  await remote.query(
    'UPDATE admin SET username = ?, password_hash = ?, session_salt = ?, updated_at = ? WHERE id = ?',
    [user, await hashPassword(password), salt, new Date().toISOString(), row.id]
  );
  return { username: user };
}

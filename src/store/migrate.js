// Schema migrations, applied by the app itself on cold start.
//
// The installer never runs a CLI migration command -- not on Workers (where
// the Deploy-to-Cloudflare button provisions the D1 database but does NOT run
// migrations) and not on Docker. A code update and its schema update are one
// action from the installer's point of view.
import { MIGRATIONS } from './migrations/index.js';
import { splitStatements } from './d1-store.js';

const VERSION_TABLE = `CREATE TABLE IF NOT EXISTS schema_version (
  id         TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
)`;

// One in-flight migration per isolate/process. Workers can start several
// requests against a cold isolate at once; without this they would all race
// through the same CREATE TABLE statements.
const inFlight = new WeakMap();

export function migrate(store) {
  if (!inFlight.has(store)) inFlight.set(store, run(store));
  return inFlight.get(store);
}

async function run(store) {
  await store.exec(VERSION_TABLE);
  const rows = await store.all('SELECT id FROM schema_version', []);
  const applied = new Set(rows.map((r) => r.id));

  for (const m of MIGRATIONS) {
    if (applied.has(m.id)) continue;
    await applyMigration(store, m.sql);
    // Recorded only after every statement has run. A crash between statements
    // leaves the id unwritten, so the next boot re-runs the file -- which is
    // safe because each statement is applied on its own and a re-apply error
    // (SQLite has no `ADD COLUMN IF NOT EXISTS`) is swallowed below.
    await store.run(
      'INSERT OR IGNORE INTO schema_version (id, applied_at) VALUES (?, ?)',
      [m.id, new Date().toISOString()]
    );
  }
}

// Run one migration statement at a time so a half-applied file is re-runnable.
// `ALTER TABLE ... ADD COLUMN` has no IF NOT EXISTS form, so if an earlier boot
// added the column and then died before recording the version, the rerun would
// otherwise fail with "duplicate column name" and block every later migration
// and startup. A duplicate-column / already-exists error means the statement's
// effect is already present, which is the desired end state; anything else is
// a real failure and still throws.
async function applyMigration(store, sqlText) {
  for (const stmt of splitStatements(sqlText)) {
    try {
      await store.exec(stmt);
    } catch (e) {
      if (!alreadyApplied(e)) throw e;
    }
  }
}

function alreadyApplied(e) {
  const msg = String((e && (e.message || e.error)) || e);
  return /duplicate column name|already exists/i.test(msg);
}

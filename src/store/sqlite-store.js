// Node / Docker backend, on the built-in node:sqlite module.
//
// node:sqlite rather than better-sqlite3 so the Docker image needs no native
// build toolchain and the install stays a single `npm ci` on any platform.
// Requires Node >= 22.5; package.json enforces it.
import { DatabaseSync } from 'node:sqlite';
import { assertStore } from './interface.js';

export function createSqliteStore(filePath) {
  const db = new DatabaseSync(filePath);
  // WAL keeps the panel's reads from blocking on an in-flight inference write.
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('PRAGMA busy_timeout = 5000');

  // node:sqlite is synchronous, but a batch spans several statements and other
  // async callers in this process can interleave between them. Serialising on
  // one promise chain gives each batch the database alone, which is what makes
  // BEGIN IMMEDIATE ... COMMIT safe here.
  let tail = Promise.resolve();
  const serialized = (fn) => {
    const run = tail.then(fn, fn);
    tail = run.catch(() => {});
    return run;
  };

  const store = assertStore({
    async all(sql, params = []) {
      return db.prepare(sql).all(...normalize(params));
    },
    async first(sql, params = []) {
      const row = db.prepare(sql).get(...normalize(params));
      return row === undefined ? null : row;
    },
    async run(sql, params = []) {
      const r = db.prepare(sql).run(...normalize(params));
      return { changes: Number(r.changes || 0) };
    },
    async exec(sqlText) {
      db.exec(sqlText);
    },
    // Atomic: a failing statement rolls the whole list back. SELECT-shaped
    // statements return their rows, so a conditional reserve can read back
    // what it wrote inside the same transaction.
    async batch(statements = []) {
      if (!statements.length) return [];
      return serialized(() => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const out = [];
          for (const s of statements) {
            const stmt = db.prepare(s.sql);
            const params = normalize(s.params || []);
            if (/^\s*(?:select|with|pragma)\b/i.test(s.sql)) {
              out.push({ results: stmt.all(...params), changes: 0 });
            } else {
              const r = stmt.run(...params);
              out.push({ results: [], changes: Number(r.changes || 0) });
            }
          }
          db.exec('COMMIT');
          return out;
        } catch (err) {
          try { db.exec('ROLLBACK'); } catch (_) {}
          throw err;
        }
      });
    }
  });
  store.close = () => db.close();
  return store;
}

// node:sqlite binds only null/number/bigint/string/Uint8Array. Booleans and
// undefined reach it from shared repo code, so coerce them here rather than
// making every caller remember which backend it is talking to.
function normalize(params) {
  return params.map((p) => {
    if (p === undefined) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p;
  });
}

// Cloudflare D1 backend.
import { assertStore } from './interface.js';

export function createD1Store(db) {
  return assertStore({
    async all(sql, params = []) {
      const r = await db.prepare(sql).bind(...params).all();
      return r.results || [];
    },
    async first(sql, params = []) {
      const r = await db.prepare(sql).bind(...params).first();
      return r || null;
    },
    async run(sql, params = []) {
      const r = await db.prepare(sql).bind(...params).run();
      return { changes: (r.meta && r.meta.changes) || 0 };
    },
    async exec(sqlText) {
      // D1's exec() is line-oriented and brittle with multi-line statements,
      // so split on the statement terminator ourselves and batch the pieces.
      const parts = splitStatements(sqlText);
      if (!parts.length) return;
      await db.batch(parts.map((s) => db.prepare(s)));
    },
    // One implicit transaction on D1: all or nothing. The per-statement
    // results are kept so a caller can read the row it just conditionally
    // updated inside the same atomic step.
    async batch(statements = []) {
      if (!statements.length) return [];
      const prepared = statements.map((s) => db.prepare(s.sql).bind(...(s.params || [])));
      const out = await db.batch(prepared);
      return out.map((r) => ({
        results: (r && r.results) || [],
        changes: (r && r.meta && r.meta.changes) || 0
      }));
    }
  });
}

// Good enough for migration files, which are hand-written and contain no
// semicolons inside string literals or triggers. Keep it that way.
//
// Comments go BEFORE the split: a `--` line may itself contain a semicolon
// ("must never overwrite this; see src/config.js" once did), and splitting
// first cut the comment mid-sentence, leaking "see ..." into the next
// statement and 500-ing every request the worker served.
export function splitStatements(sqlText) {
  return sqlText
    .replace(/^[ \t]*--.*$/gm, '')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

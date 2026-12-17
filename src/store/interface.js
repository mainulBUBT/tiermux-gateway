// The storage contract both backends implement.
//
// Deliberately thin and SQL-shaped: because D1 runs SQLite, the same statements
// work on both targets and every query in the app lives in repo.js exactly
// once. A backend only has to translate five calls into its driver's API.
//
//   all(sql, params)   -> Promise<object[]>
//   first(sql, params) -> Promise<object|null>
//   run(sql, params)   -> Promise<{ changes: number }>
//   exec(sqlText)      -> Promise<void>   // multi-statement, migrations only
//   batch(statements)  -> Promise<Array<{ results: object[], changes: number }>>
//
// `batch` is the one atomic primitive: every statement in the list commits
// together or none does. D1 maps it to the binding's own batch (one implicit
// transaction); SQLite wraps it in BEGIN IMMEDIATE with per-process
// serialisation. It is what money, daily caps and credit holds are written
// through -- never a read followed by a separate write.
export const STORE_METHODS = ['all', 'first', 'run', 'exec', 'batch'];

export function assertStore(store) {
  for (const m of STORE_METHODS) {
    if (typeof store[m] !== 'function') {
      throw new Error('store is missing required method: ' + m);
    }
  }
  return store;
}

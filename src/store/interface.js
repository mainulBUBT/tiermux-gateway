// The storage contract both backends implement.
//
// Deliberately thin and SQL-shaped: because D1 runs SQLite, the same statements
// work on both targets and every query in the app lives in repo.js exactly
// once. A backend only has to translate four calls into its driver's API.
//
//   all(sql, params)   -> Promise<object[]>
//   first(sql, params) -> Promise<object|null>
//   run(sql, params)   -> Promise<{ changes: number }>
//   exec(sqlText)      -> Promise<void>   // multi-statement, migrations only
//
// Nothing else may be assumed about a store. In particular, no transactions:
// D1's binding API exposes batching rather than interactive transactions, and
// nothing in v1 needs one.
export const STORE_METHODS = ['all', 'first', 'run', 'exec'];

export function assertStore(store) {
  for (const m of STORE_METHODS) {
    if (typeof store[m] !== 'function') {
      throw new Error('store is missing required method: ' + m);
    }
  }
  return store;
}

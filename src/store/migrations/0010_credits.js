// 0010_credits -- the wallet: one balance per account, holds in flight, and an
// append-only ledger that explains every change.
//
// Invariants the schema and the queries together keep:
//   balance >= held >= 0        (CHECKs below)
//   overdraft >= 0
//   available = max(0, balance - held - overdraft)
//   SUM(credit_ledger.amount) == account_credits.balance
//
// A hold never changes `balance`; it raises `held`. A delivered-usage
// shortfall goes into `overdraft` -- never a negative balance -- so other
// holds stay protected and future grants naturally pay it down.
export const id = '0010_credits';
export const sql = `
CREATE TABLE IF NOT EXISTS account_credits (
  user_id    TEXT PRIMARY KEY,
  balance    INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  held       INTEGER NOT NULL DEFAULT 0 CHECK (held >= 0),
  overdraft  INTEGER NOT NULL DEFAULT 0 CHECK (overdraft >= 0),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS credit_holds (
  request_id TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  amount     INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'held',
  created_at TEXT NOT NULL,
  expires_at TEXT,
  meta       TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS credit_holds_open ON credit_holds (status, expires_at);
CREATE INDEX IF NOT EXISTS credit_holds_user ON credit_holds (user_id);
CREATE TABLE IF NOT EXISTS credit_ledger (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         TEXT NOT NULL,
  ts              TEXT NOT NULL,
  kind            TEXT NOT NULL,
  amount          INTEGER NOT NULL,
  balance_after   INTEGER NOT NULL,
  ref             TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,
  expires_at      TEXT,
  meta            TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS credit_ledger_user ON credit_ledger (user_id, ts);
CREATE INDEX IF NOT EXISTS credit_ledger_ref ON credit_ledger (ref);
`;

export const id = "0005_accounts";

// Public accounts, their keys, their metered usage, and the orders behind a
// paid plan.
//
// Additive only, like every migration here: an install upgraded under a running
// gateway keeps its admin, its provider keys and its existing API keys. Those
// existing keys simply have no row in `key_owners`, which is exactly what
// "operator key" means -- they are the installer's own and are not metered
// against anybody's plan.
//
// `api_keys` is deliberately NOT altered. SQLite's ALTER TABLE ADD COLUMN
// cannot be made re-runnable without a guarded JS migration step, and a second
// boot of a half-applied migration must never break startup -- so ownership
// lives in its own table instead, keyed by the key id.
export const sql = `
-- One row per person who signed up for a key. There is still exactly one admin
-- (0001_init's admin table); these are customers, and nothing here can reach
-- the panel.
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL DEFAULT '',
  password_hash   TEXT NOT NULL,
  -- Rotating this invalidates every outstanding session cookie for the user,
  -- which is the whole revocation mechanism for a stateless session.
  session_salt    TEXT NOT NULL,
  -- 'free' or 'pro'. The expiry, not this column, decides which one is in
  -- effect: a lapsed Pro is Free without a cron job to demote it.
  plan            TEXT NOT NULL DEFAULT 'free',
  plan_expires_at TEXT,
  status          TEXT NOT NULL DEFAULT 'active',
  created_at      TEXT NOT NULL,
  last_login_at   TEXT
);

-- Which account a gateway-issued API key belongs to. A key with no row here is
-- the installer's own key and carries no account quota.
CREATE TABLE IF NOT EXISTS key_owners (
  api_key_id TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS key_owners_user ON key_owners (user_id);

-- Metered usage per account, in hourly buckets.
--
-- Hourly rather than per-request rows: a 24-hour free window is then a scan of
-- 24 rows and a 30-day Pro window 720, which is one indexed range query per
-- request instead of a growing log. Capacity comes back gradually, an hour at a
-- time, rather than in one cliff at midnight.
CREATE TABLE IF NOT EXISTS account_usage (
  user_id           TEXT NOT NULL,
  hour              TEXT NOT NULL,
  requests          INTEGER NOT NULL DEFAULT 0,
  prompt_tokens     INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, hour)
);
-- For the prune, which runs across accounts.
CREATE INDEX IF NOT EXISTS account_usage_hour ON account_usage (hour);

-- Every attempt to buy a plan, including the ones that never got paid. The row
-- is written BEFORE the payment provider is called, so an abandoned checkout is
-- visible rather than invisible, and its reference column is the provider's
-- own id.
CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL,
  plan          TEXT NOT NULL DEFAULT 'pro',
  days          INTEGER NOT NULL DEFAULT 30,
  amount_minor  INTEGER NOT NULL DEFAULT 0,
  currency      TEXT NOT NULL DEFAULT 'USD',
  provider      TEXT NOT NULL DEFAULT 'paystack',
  reference     TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending',
  created_at    TEXT NOT NULL,
  paid_at       TEXT
);
CREATE INDEX IF NOT EXISTS orders_user ON orders (user_id);
-- Partial index: pending rows written before the provider hands back a
-- reference all carry '', and those must not collide with each other.
CREATE UNIQUE INDEX IF NOT EXISTS orders_reference ON orders (reference) WHERE reference != '';
`;

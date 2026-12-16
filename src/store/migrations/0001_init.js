// 0001_init — see the SQL below. Migrations are plain JS modules exporting a
// SQL string rather than .sql files on purpose: Workers has no filesystem and
// Node has no built-in text-import loader, so a module is the only shape that
// bundles identically on both deploy targets with zero build config.
export const id = "0001_init";
export const sql = `
-- 0001_init — the whole v1 schema.
--
-- SQLite dialect, consumed unchanged by both backends: D1's engine *is* SQLite,
-- so the only thing that differs between the Workers and the Node/Docker target
-- is the driver, not the SQL. Keep it that way -- no D1-only or SQLite-only
-- syntax in any migration.
--
-- Migrations are additive only. An update must never lose the admin account,
-- the provider keys, the issued API keys, or the usage counters.

-- Single row (id = 1) holding the last *valid* central config. A malformed
-- fetch must never overwrite this; see src/config.js.
CREATE TABLE IF NOT EXISTS config (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  version      INTEGER NOT NULL,
  generated_at TEXT    NOT NULL,
  providers    TEXT    NOT NULL DEFAULT '[]',
  aliases      TEXT    NOT NULL DEFAULT '[]',
  fetched_at   TEXT    NOT NULL
);

-- Flat key/value: config_url, configured, strategy_default, install_lock, ...
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

-- The installer's own BYOK credentials. keys is a JSON array so one provider
-- can hold a pool that KeyPool rotates through. Never leaves the panel in full.
CREATE TABLE IF NOT EXISTS provider_keys (
  provider_id TEXT PRIMARY KEY,
  keys        TEXT NOT NULL DEFAULT '[]',
  updated_at  TEXT NOT NULL
);

-- Routing state, flushed from memory on a timer rather than written per
-- request (hard invariant 13). One row per provider/key-index pair.
CREATE TABLE IF NOT EXISTS state (
  id             TEXT PRIMARY KEY,
  provider_id    TEXT NOT NULL,
  key_index      INTEGER NOT NULL DEFAULT 0,
  fail_count     INTEGER NOT NULL DEFAULT 0,
  success_count  INTEGER NOT NULL DEFAULT 0,
  opened_at      TEXT,
  cooldown_until TEXT,
  last_error     TEXT,
  updated_at     TEXT NOT NULL
);

-- Exactly one admin per install (hard invariant 16). No multi-tenant accounts.
CREATE TABLE IF NOT EXISTS admin (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  username      TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  session_salt  TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

-- Gateway-issued API keys. Only key_hash is stored; the full value is shown
-- once at creation and never again.
CREATE TABLE IF NOT EXISTS api_keys (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  key_hash          TEXT NOT NULL,
  key_hint          TEXT NOT NULL DEFAULT '',
  created_at        TEXT NOT NULL,
  last_used_at      TEXT,
  revoked           INTEGER NOT NULL DEFAULT 0,
  rate_limit_rpm    INTEGER NOT NULL DEFAULT 0,
  rate_limit_rpd    INTEGER NOT NULL DEFAULT 0,
  request_count     INTEGER NOT NULL DEFAULT 0,
  prompt_tokens     INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS api_keys_hash ON api_keys (key_hash);

-- Sanitised request log for the panel's analytics. NEVER holds prompts,
-- responses, tool payloads, headers or keys -- see src/lib/redact.js.
CREATE TABLE IF NOT EXISTS request_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  ts              TEXT NOT NULL,
  api_key_id      TEXT,
  requested_model TEXT,
  provider_id     TEXT,
  model_id        TEXT,
  key_index       INTEGER,
  attempt         INTEGER NOT NULL DEFAULT 1,
  status          INTEGER,
  latency_ms      INTEGER,
  stream          INTEGER NOT NULL DEFAULT 0,
  format          TEXT NOT NULL DEFAULT 'openai',
  fallback_reason TEXT,
  error_code      TEXT
);
CREATE INDEX IF NOT EXISTS request_log_ts ON request_log (ts);
`;

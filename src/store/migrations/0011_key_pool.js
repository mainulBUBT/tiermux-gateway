// 0011_key_pool -- one row per provider credential.
//
// Until now a provider's pool was a JSON array under a single `provider_keys`
// row (`provider_id` PK). That worked for one key and for a small list, but it
// tied every per-key verdict to an ARRAY POSITION: removing the second of
// three keys shifted the third into its slot, so its cooldown, rejection
// strikes and per-key quota counters were inherited by a different credential
// (or dropped wholesale by applyKeyPools' fingerprint reset). It also made
// "add one key" a read-modify-write of the whole array, which two concurrent
// panel saves could lose.
//
// This migration makes a key a first-class row:
//
//   provider_keys_pool
//     id          stable `pk_<hex>` primary key -- health and quota state are
//                 addressed by this, never by position
//     provider_id one provider, many keys (indexed together with position)
//     secret      the credential itself (masked everywhere outside the repo)
//     fingerprint non-reversible keyFingerprint(secret), backfilled on save
//     label / off / why / auto / retry_at / tries / account / expires_at
//                 the same metadata the JSON entry carried
//     position    display / round-robin order inside the provider
//     counters    last_used_at and token totals, reserved for the panel
//
// Additive only: the old `provider_keys` table is left untouched so a
// downgrade or a backup still has the previous shape, and its pools are
// copied once with SQLite's JSON functions (the same dialect on D1 and Node).
// The INSERT is guarded by NOT EXISTS per provider, so a half-applied
// migration that runs again cannot duplicate a pool. `fingerprint` is left
// empty here (SQL cannot compute FNV-1a); the repo computes it on read and
// writes it back on the next save.
export const id = '0011_key_pool';
export const sql = `
CREATE TABLE IF NOT EXISTS provider_keys_pool (
  id             TEXT PRIMARY KEY,
  provider_id    TEXT NOT NULL,
  secret         TEXT NOT NULL,
  fingerprint    TEXT NOT NULL DEFAULT '',
  label          TEXT NOT NULL DEFAULT '',
  off            INTEGER NOT NULL DEFAULT 0,
  why            TEXT NOT NULL DEFAULT '',
  auto           INTEGER NOT NULL DEFAULT 0,
  retry_at       TEXT NOT NULL DEFAULT '',
  tries          INTEGER NOT NULL DEFAULT 0,
  account        TEXT NOT NULL DEFAULT '',
  expires_at     TEXT NOT NULL DEFAULT '',
  position       INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  last_used_at   TEXT,
  request_count  INTEGER NOT NULL DEFAULT 0,
  prompt_tokens  INTEGER NOT NULL DEFAULT 0,
  completion_tokens INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS provider_keys_pool_provider ON provider_keys_pool (provider_id, position, created_at);
CREATE INDEX IF NOT EXISTS provider_keys_pool_fingerprint ON provider_keys_pool (provider_id, fingerprint);

INSERT OR IGNORE INTO provider_keys_pool
  (id, provider_id, secret, fingerprint, label, off, why, auto, retry_at, tries,
   account, expires_at, position, created_at, updated_at)
SELECT
  'pk_' || lower(hex(randomblob(8))),
  pk.provider_id,
  CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.v'), '') ELSE CAST(je.value AS TEXT) END,
  '',
  CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.label'), '') ELSE '' END,
  CASE WHEN je.type = 'object' AND COALESCE(json_extract(je.value, '$.off'), 0) THEN 1 ELSE 0 END,
  CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.why'), '') ELSE '' END,
  CASE WHEN je.type = 'object' AND COALESCE(json_extract(je.value, '$.auto'), 0) THEN 1 ELSE 0 END,
  CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.retry_at'), '') ELSE '' END,
  CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.tries'), 0) ELSE 0 END,
  CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.account'), '') ELSE '' END,
  CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.expires_at'), '') ELSE '' END,
  CAST(je.key AS INTEGER),
  pk.updated_at,
  pk.updated_at
FROM provider_keys pk, json_each(pk.keys) je
WHERE CASE WHEN json_valid(pk.keys) THEN json_type(pk.keys) END = 'array'
  AND NOT EXISTS (SELECT 1 FROM provider_keys_pool p WHERE p.provider_id = pk.provider_id)
  AND (CASE WHEN je.type = 'object' THEN COALESCE(json_extract(je.value, '$.v'), '') ELSE CAST(je.value AS TEXT) END) <> '';
`;

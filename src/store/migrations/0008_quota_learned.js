// 0008_quota_learned -- what each upstream credential has taught us about its
// own limits and when they reset.
//
// Keyed by an irreversible fingerprint of the credential, never the raw key and
// never its position in the pool: a key moved from index 2 to index 0 is the
// same credential, and a stored raw key would be a backup that leaks it.
// model_key '*' holds account-level limits that are not per model.
//
// This is the SOLE durable home of learned limits. routing_state keeps live
// counters and health only; the two are not written from the same fact twice.
export const id = '0008_quota_learned';
export const sql = `
CREATE TABLE IF NOT EXISTS quota_learned (
  provider_id        TEXT NOT NULL,
  key_hash           TEXT NOT NULL,
  model_key          TEXT NOT NULL DEFAULT '*',
  limit_requests     INTEGER,
  limit_tokens       INTEGER,
  remaining_requests INTEGER,
  remaining_tokens   INTEGER,
  window_reset_at    TEXT,
  source             TEXT NOT NULL DEFAULT 'header',
  updated_at         TEXT NOT NULL,
  PRIMARY KEY (provider_id, key_hash, model_key)
);
CREATE INDEX IF NOT EXISTS quota_learned_provider ON quota_learned (provider_id);
CREATE INDEX IF NOT EXISTS quota_learned_reset ON quota_learned (window_reset_at);
`;

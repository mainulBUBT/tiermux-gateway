// Every SQL statement in the app lives here, so the Workers and Node targets
// are provably running the same queries and neither backend can quietly drift.
import { clockNow } from "../lib/clock.js";
import { keyFingerprint, newKeyId } from "../lib/keyfp.js";
const now = () => new Date().toISOString();

/* ---------- settings ---------- */

/* ---------- hot cache ---------- */

// The three rows every inference request needs -- settings, the key pools, the
// caller's API key -- are read through a short per-store memo, so the request
// path costs no storage round trip at all in the common case. On Workers each
// D1 query is a network hop; three of them ahead of every upstream call was the
// gateway's own contribution to latency. Every write in this module that
// touches one of the three drops its entry, so a change made through the panel
// is visible to the isolate that made it at once; other isolates catch up
// within the TTL, which is why it is seconds and not minutes.
export const HOT_TTL_MS = 10 * 1000;
const hot = new WeakMap();

function hotOf(store) {
  let h = hot.get(store);
  if (!h) {
    h = { settings: null, keys: null, auth: new Map(), owners: new Map(), pending: new Map() };
    hot.set(store, h);
  }
  return h;
}

export function invalidateHot(store, what) {
  const h = hot.get(store);
  if (!h) return;
  if (!what || what === 'settings') { h.settings = null; h.pending.delete('settings'); }
  if (!what || what === 'keys') { h.keys = null; h.pending.delete('keys'); }
  if (!what || what === 'auth') { h.auth.clear(); h.owners.clear(); }
}

function fresh(entry, nowMs) {
  return !!entry && nowMs - entry.at < HOT_TTL_MS;
}

// Single-flight: two callers missing the memo at the same instant (the request
// path starts its reads together on purpose) share one query rather than
// each paying for their own.
function once(h, name, fn) {
  let p = h.pending.get(name);
  if (!p) {
    p = fn().finally(() => { if (h.pending.get(name) === p) h.pending.delete(name); });
    h.pending.set(name, p);
  }
  return p;
}

export async function getSettings(store) {
  const h = hotOf(store);
  const nowMs = clockNow();
  if (!fresh(h.settings, nowMs)) {
    await once(h, 'settings', async () => {
      const rows = await store.all('SELECT key, value FROM settings', []);
      const out = {};
      for (const r of rows) out[r.key] = r.value;
      h.settings = { at: clockNow(), value: out };
    });
  }
  return { ...h.settings.value };
}

export async function setSetting(store, key, value) {
  invalidateHot(store, 'settings');
  await store.run(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, String(value ?? ''), now()]
  );
}

/* ---------- config (last known valid central catalog) ---------- */

export async function getConfig(store) {
  const row = await store.first('SELECT * FROM config WHERE id = 1', []);
  if (!row) return null;
  return {
    version: row.version,
    generated_at: row.generated_at,
    fetched_at: row.fetched_at,
    providers: safeParse(row.providers, []),
    aliases: safeParse(row.aliases, [])
  };
}

export async function putConfig(store, cfg) {
  await store.run(
    `INSERT INTO config (id, version, generated_at, providers, aliases, fetched_at)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       version = excluded.version, generated_at = excluded.generated_at,
       providers = excluded.providers, aliases = excluded.aliases,
       fetched_at = excluded.fetched_at`,
    [cfg.version, cfg.generated_at, JSON.stringify(cfg.providers), JSON.stringify(cfg.aliases), now()]
  );
}

/* ---------- provider keys (installer BYOK) ---------- */

// One row per credential in `provider_keys_pool` (migration 0011). A provider
// can hold any number of keys; each has a stable `pk_…` id so live routing
// state (cooldown, strikes, per-key quota counters) and learned quota follow
// the credential when a sibling is added, removed or reordered.
//
// The public shape this module returns is unchanged from the JSON-pool days:
//
//   { provider_id, keys: [secret…], meta: [{ label, off, why, auto,
//     retry_at, tries, account?, expires_at? }…], ids: ['pk_…'…], updated_at }
//
// `keys` and `meta` stay parallel so every existing caller (panel, probe,
// inference, backup) keeps working; `ids` is the new stable handle and is what
// the panel round-trips instead of matching on a four-character mask.
//
// `normalizePool` still reads the legacy JSON shapes (bare strings, or objects
// with v/label/off/…) because backups, imports and tests hand them in.
export function normalizePool(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const keys = [];
  const meta = [];
  for (const entry of list) {
    let value = '';
    let label = '';
    let off = false;
    let why = '';
    let auto = false;
    let retryAt = '';
    let tries = 0;
    let account = '';
    let expiresAt = '';
    if (typeof entry === 'string') {
      value = entry;
    } else if (entry && typeof entry === 'object') {
      value = String(entry.v || '');
      label = String(entry.label || '');
      off = !!entry.off;
      why = String(entry.why || '');
      auto = !!entry.auto;
      retryAt = String(entry.retry_at || '');
      tries = Math.max(0, entry.tries | 0);
      // Account services: the login identity and the session expiry the
      // rotation writes back. Neither is secret -- the token itself is `v`.
      account = String(entry.account || '');
      expiresAt = String(entry.expires_at || '');
    }
    value = value.trim();
    if (!value) continue;
    keys.push(value);
    meta.push({
      label: label.trim().slice(0, 40), off, why: off ? why.slice(0, 60) : '',
      auto: off && auto, retry_at: off && auto ? retryAt : '', tries: off && auto ? tries : 0,
      ...(account ? { account: account.slice(0, 60) } : {}),
      ...(expiresAt ? { expires_at: expiresAt } : {})
    });
  }
  return { keys, meta };
}

// One pool row as the normalized metadata object. Mirrors normalizePool's
// shape exactly (no extra keys) so existing deepEqual assertions on `meta`
// keep passing.
function rowMeta(r) {
  const off = !!r.off;
  const m = {
    label: String(r.label || '').trim().slice(0, 40),
    off,
    why: off ? String(r.why || '').slice(0, 60) : '',
    auto: off && !!r.auto,
    retry_at: off && r.auto ? String(r.retry_at || '') : '',
    tries: off && r.auto ? Math.max(0, r.tries | 0) : 0
  };
  if (r.account) m.account = String(r.account).slice(0, 60);
  if (r.expires_at) m.expires_at = String(r.expires_at);
  return m;
}

// Columns that describe one credential, derived from (secret, meta). Kept in
// one place so putProviderKeys and addProviderKey cannot drift.
function keyColumns(secret, m) {
  const meta = m || {};
  const off = !!meta.off;
  return {
    secret: String(secret),
    fingerprint: keyFingerprint(secret),
    label: String(meta.label || '').trim().slice(0, 40),
    off: off ? 1 : 0,
    why: off ? String(meta.why || '').slice(0, 60) : '',
    auto: off && meta.auto ? 1 : 0,
    retry_at: off && meta.auto ? String(meta.retry_at || '') : '',
    tries: off && meta.auto ? Math.max(0, meta.tries | 0) : 0,
    account: String(meta.account || '').slice(0, 60),
    expires_at: String(meta.expires_at || '')
  };
}

const POOL_COLS = 'id, provider_id, secret, fingerprint, label, off, why, auto, retry_at, tries, account, expires_at, position, created_at, updated_at, last_used_at, request_count, prompt_tokens, completion_tokens';

export async function listProviderKeys(store) {
  const h = hotOf(store);
  const nowMs = clockNow();
  if (!fresh(h.keys, nowMs)) {
    await once(h, 'keys', async () => {
      const rows = await store.all('SELECT ' + POOL_COLS + ' FROM provider_keys_pool ORDER BY provider_id, position, created_at, id', []);
      const grouped = new Map();
      for (const r of rows) {
        let p = grouped.get(r.provider_id);
        if (!p) {
          p = { provider_id: r.provider_id, keys: [], meta: [], ids: [], updated_at: r.updated_at };
          grouped.set(r.provider_id, p);
        }
        p.keys.push(String(r.secret));
        p.meta.push(rowMeta(r));
        p.ids.push(String(r.id));
        if (r.updated_at && (!p.updated_at || r.updated_at > p.updated_at)) p.updated_at = r.updated_at;
      }
      h.keys = { at: clockNow(), value: [...grouped.values()] };
    });
  }
  // Copies, so a caller that reshapes a pool (the panel save does) cannot
  // reach into the memo.
  return h.keys.value.map((r) => ({ ...r, keys: r.keys.slice(), meta: r.meta.map((m) => ({ ...m })), ids: r.ids.slice() }));
}

// Direct read of one provider's pool, bypassing the hot memo: every write path
// needs the committed rows, not a copy that may be up to HOT_TTL_MS old.
async function poolRows(store, providerId) {
  return store.all('SELECT ' + POOL_COLS + ' FROM provider_keys_pool WHERE provider_id = ? ORDER BY position, created_at, id', [providerId]);
}

// Replace a provider's pool in one atomic batch, preserving the stable id of
// every credential that was already there (matched by its secret). New keys
// get a fresh id; keys no longer present are deleted. This is the bulk save
// the panel and backup import use; single-key edits should prefer
// addProviderKey / updateProviderKey / deleteProviderKey.
export async function putProviderKeys(store, providerId, keys, meta) {
  invalidateHot(store, 'keys');
  // Accepts bare strings, full entry objects, or a keys/meta pair.
  const pool = normalizePool(keys);
  const carried = meta && meta.length
    ? pool.keys.map((v, i) => ({ ...pool.meta[i], ...(meta[i] || {}) }))
    : pool.meta;
  const existing = await poolRows(store, providerId);
  if (!pool.keys.length) {
    if (existing.length) await store.run('DELETE FROM provider_keys_pool WHERE provider_id = ?', [providerId]);
    return [];
  }

  // One existing id per occurrence of a secret: duplicate values in the pool
  // keep their own rows rather than collapsing onto one id.
  const bySecret = new Map();
  for (const r of existing) {
    const list = bySecret.get(r.secret) || [];
    list.push(r.id);
    bySecret.set(r.secret, list);
  }
  const kept = new Set();
  const stmts = [];
  const nowIso = now();
  const ids = [];
  for (let i = 0; i < pool.keys.length; i++) {
    const cols = keyColumns(pool.keys[i], carried[i]);
    const reusable = bySecret.get(cols.secret);
    const id = reusable && reusable.length ? reusable.shift() : newKeyId();
    ids.push(id);
    kept.add(id);
    if (existing.some((r) => r.id === id)) {
      stmts.push({
        sql: `UPDATE provider_keys_pool SET secret = ?, fingerprint = ?, label = ?, off = ?, why = ?,
                auto = ?, retry_at = ?, tries = ?, account = ?, expires_at = ?, position = ?, updated_at = ?
              WHERE id = ?`,
        params: [cols.secret, cols.fingerprint, cols.label, cols.off, cols.why, cols.auto, cols.retry_at,
          cols.tries, cols.account, cols.expires_at, i, nowIso, id]
      });
    } else {
      stmts.push({
        sql: `INSERT INTO provider_keys_pool
                (id, provider_id, secret, fingerprint, label, off, why, auto, retry_at, tries,
                 account, expires_at, position, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [id, providerId, cols.secret, cols.fingerprint, cols.label, cols.off, cols.why, cols.auto,
          cols.retry_at, cols.tries, cols.account, cols.expires_at, i, nowIso, nowIso]
      });
    }
  }
  for (const r of existing) {
    if (!kept.has(r.id)) stmts.push({ sql: 'DELETE FROM provider_keys_pool WHERE id = ?', params: [r.id] });
  }
  await store.batch(stmts);
  return ids;
}

// Add ONE credential. Returns { id, created, row } where row is the stored
// record (with its secret). Adding a secret the provider already holds is
// idempotent: the existing row keeps its id and health, and a supplied label
// updates it. That is what makes a retried panel save safe.
export async function addProviderKey(store, providerId, entry) {
  invalidateHot(store, 'keys');
  const raw = typeof entry === 'string' ? { value: entry } : (entry || {});
  const secret = String(raw.value != null ? raw.value : (raw.v != null ? raw.v : (raw.secret || ''))).trim();
  if (!secret) return null;
  const existing = await poolRows(store, providerId);
  const same = existing.find((r) => String(r.secret) === secret);
  if (same) {
    const patch = {};
    if (raw.label !== undefined) patch.label = raw.label;
    if (raw.account !== undefined) patch.account = raw.account;
    if (raw.expires_at !== undefined) patch.expires_at = raw.expires_at;
    const row = Object.keys(patch).length ? await updateProviderKey(store, providerId, same.id, patch) : same;
    return { id: same.id, created: false, row: row || same };
  }
  const id = newKeyId();
  const cols = keyColumns(secret, {
    label: raw.label, off: raw.off, why: raw.why, auto: raw.auto, retry_at: raw.retry_at,
    tries: raw.tries, account: raw.account, expires_at: raw.expires_at
  });
  const position = existing.reduce((max, r) => Math.max(max, Number(r.position) || 0), -1) + 1;
  const nowIso = now();
  await store.run(
    `INSERT INTO provider_keys_pool
       (id, provider_id, secret, fingerprint, label, off, why, auto, retry_at, tries,
        account, expires_at, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, providerId, cols.secret, cols.fingerprint, cols.label, cols.off, cols.why, cols.auto,
      cols.retry_at, cols.tries, cols.account, cols.expires_at, position, nowIso, nowIso]
  );
  return { id, created: true, row: { ...cols, id, provider_id: providerId, position } };
}

// Update one credential by its stable id. Supported patch fields: label,
// account, expires_at, secret (account-token rotation), and the off-switch:
//   { off: true, why, auto?, tries?, retry_at? }   switch off
//   { enable: true } or { off: false }             switch on (clears the clock)
// Fields left undefined are kept, so a rename cannot re-arm a switched-off
// key and a probe can move only the recheck clock.
export async function updateProviderKey(store, providerId, keyId, patch = {}) {
  invalidateHot(store, 'keys');
  const rows = await poolRows(store, providerId);
  const cur = rows.find((r) => String(r.id) === String(keyId));
  if (!cur) return null;
  const next = {
    secret: String(cur.secret),
    label: String(cur.label || ''),
    off: !!cur.off,
    why: String(cur.why || ''),
    auto: !!cur.auto,
    retry_at: String(cur.retry_at || ''),
    tries: Number(cur.tries) || 0,
    account: String(cur.account || ''),
    expires_at: String(cur.expires_at || '')
  };
  if (patch.secret !== undefined) {
    const s = String(patch.secret).trim();
    if (s) next.secret = s;
  }
  if (patch.label !== undefined) next.label = String(patch.label || '').trim().slice(0, 40);
  if (patch.account !== undefined) next.account = String(patch.account || '').slice(0, 60);
  if (patch.expires_at !== undefined) next.expires_at = String(patch.expires_at || '');
  if (patch.off === true) {
    next.off = true;
    if (patch.why !== undefined) next.why = String(patch.why || '').slice(0, 60);
    next.auto = patch.auto === undefined ? false : !!patch.auto;
    next.tries = next.auto ? Math.max(0, patch.tries === undefined ? next.tries : patch.tries | 0) : 0;
    next.retry_at = next.auto ? String(patch.retry_at === undefined ? next.retry_at : (patch.retry_at || '')) : '';
  } else if (patch.off === false || patch.enable === true) {
    next.off = false;
    next.why = '';
    next.auto = false;
    next.retry_at = '';
    next.tries = 0;
  } else if (patch.auto !== undefined || patch.retry_at !== undefined || patch.tries !== undefined) {
    // Recheck-clock-only update from the background probe; only meaningful
    // while the key is already switched off by the gateway.
    if (next.off && next.auto) {
      if (patch.tries !== undefined) next.tries = Math.max(0, patch.tries | 0);
      if (patch.retry_at !== undefined) next.retry_at = String(patch.retry_at || '');
    }
  }
  const fp = keyFingerprint(next.secret);
  await store.run(
    `UPDATE provider_keys_pool SET secret = ?, fingerprint = ?, label = ?, off = ?, why = ?,
       auto = ?, retry_at = ?, tries = ?, account = ?, expires_at = ?, updated_at = ?
     WHERE id = ? AND provider_id = ?`,
    [next.secret, fp, next.label.slice(0, 40), next.off ? 1 : 0, next.off ? next.why : '',
      next.off && next.auto ? 1 : 0, next.off && next.auto ? next.retry_at : '',
      next.off && next.auto ? next.tries : 0, next.account, next.expires_at, now(), String(keyId), providerId]
  );
  return { ...next, id: String(keyId), provider_id: providerId, fingerprint: fp };
}

// Hard-delete one credential. Its live routing state is pruned on the next
// applyKeyPools because the id is no longer in the pool.
export async function deleteProviderKey(store, providerId, keyId) {
  invalidateHot(store, 'keys');
  const r = await store.run('DELETE FROM provider_keys_pool WHERE id = ? AND provider_id = ?', [String(keyId), providerId]);
  return r.changes > 0;
}

// Flips the off-switch on the keys named by id (preferred) or by their
// current index (legacy callers), leaving values, labels and every other
// entry alone. A flag may also carry the recheck schedule (auto, tries,
// retry_at); switching a key on clears all of it.
export async function setKeyFlags(store, providerId, flags) {
  invalidateHot(store, 'keys');
  const rows = await poolRows(store, providerId);
  if (!rows.length) return;
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const stmts = [];
  const nowIso = now();
  for (const f of flags) {
    const row = f && f.id != null ? byId.get(String(f.id)) : rows[f && f.index | 0];
    if (!row) continue;
    const curOff = !!row.off;
    const nextOff = !!f.off;
    const curAuto = curOff && !!row.auto;
    const curTries = curAuto ? Math.max(0, row.tries | 0) : 0;
    const curRetry = curAuto ? String(row.retry_at || '') : '';
    const nextWhy = nextOff ? String(f.why === undefined ? row.why || '' : f.why).slice(0, 60) : '';
    const nextAuto = nextOff && (f.auto === undefined ? curAuto : !!f.auto);
    const nextTries = nextAuto ? (f.tries === undefined ? curTries : Math.max(0, f.tries | 0)) : 0;
    const nextRetry = nextAuto ? (f.retry_at === undefined ? curRetry : String(f.retry_at || '')) : '';
    const changed = curOff !== nextOff || String(row.why || '') !== nextWhy || curAuto !== nextAuto ||
      curTries !== nextTries || curRetry !== nextRetry;
    if (!changed) continue;
    stmts.push({
      sql: `UPDATE provider_keys_pool SET off = ?, why = ?, auto = ?, retry_at = ?, tries = ?, updated_at = ? WHERE id = ?`,
      params: [nextOff ? 1 : 0, nextWhy, nextAuto ? 1 : 0, nextRetry, nextTries, nowIso, String(row.id)]
    });
  }
  if (stmts.length) await store.batch(stmts);
}

/* ---------- admin ---------- */

export async function getAdmin(store) {
  return store.first('SELECT * FROM admin WHERE id = 1', []);
}

export async function createAdmin(store, username, passwordHash, sessionSalt) {
  await store.run(
    `INSERT INTO admin (id, username, password_hash, session_salt, created_at, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)`,
    [username, passwordHash, sessionSalt, now(), now()]
  );
}

export async function updateAdminPassword(store, passwordHash, sessionSalt) {
  await store.run(
    'UPDATE admin SET password_hash = ?, session_salt = ?, updated_at = ? WHERE id = 1',
    [passwordHash, sessionSalt, now()]
  );
}

/* ---------- API keys ---------- */

export async function listApiKeys(store) {
  return store.all(
    `SELECT id, name, key_hint, created_at, last_used_at, revoked,
            rate_limit_rpm, rate_limit_rpd, request_count, prompt_tokens, completion_tokens
       FROM api_keys ORDER BY created_at DESC`,
    []
  );
}

export async function insertApiKey(store, rec) {
  invalidateHot(store, 'auth');
  await store.run(
    `INSERT INTO api_keys (id, name, key_hash, key_hint, created_at, rate_limit_rpm, rate_limit_rpd)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [rec.id, rec.name, rec.key_hash, rec.key_hint, now(), rec.rate_limit_rpm | 0, rec.rate_limit_rpd | 0]
  );
}

// For backup: everything in the row. key_hash is a SHA-256 of a 32-byte
// random key, so the row cannot be turned back into a credential.
export async function exportApiKeys(store) {
  return store.all('SELECT * FROM api_keys ORDER BY created_at', []);
}

export async function importApiKey(store, k) {
  invalidateHot(store, 'auth');
  await store.run(
    `INSERT INTO api_keys (id, name, key_hash, key_hint, created_at, last_used_at, revoked, rate_limit_rpm, rate_limit_rpd, request_count, prompt_tokens, completion_tokens)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name, key_hash = excluded.key_hash, key_hint = excluded.key_hint,
       revoked = excluded.revoked, rate_limit_rpm = excluded.rate_limit_rpm, rate_limit_rpd = excluded.rate_limit_rpd`,
    [k.id, String(k.name || 'Imported key').slice(0, 80), k.key_hash, String(k.key_hint || '').slice(0, 8),
     k.created_at || now(), k.last_used_at || null, k.revoked ? 1 : 0, k.rate_limit_rpm | 0, k.rate_limit_rpd | 0,
     k.request_count | 0, k.prompt_tokens | 0, k.completion_tokens | 0]
  );
}

export async function findApiKeyByHash(store, hash) {
  const h = hotOf(store);
  const nowMs = clockNow();
  const hit = h.auth.get(hash);
  if (fresh(hit, nowMs)) return { ...hit.value };
  const row = await store.first('SELECT * FROM api_keys WHERE key_hash = ? AND revoked = 0', [hash]);
  // Only a key that exists is remembered: a miss is not cached, so a key issued
  // a moment ago works on its first request.
  if (row) {
    if (h.auth.size >= 500) h.auth.delete(h.auth.keys().next().value);
    h.auth.set(hash, { at: nowMs, value: row });
  }
  return row;
}

export async function revokeApiKey(store, id) {
  invalidateHot(store, 'auth');
  const r = await store.run('UPDATE api_keys SET revoked = 1 WHERE id = ?', [id]);
  return r.changes > 0;
}

export async function deleteApiKey(store, id) {
  invalidateHot(store, 'auth');
  const r = await store.run('DELETE FROM api_keys WHERE id = ?', [id]);
  return r.changes > 0;
}

// Called once per successful request, off the response path. Usage numbers come
// from the provider's `usage` object -- never from the content itself.
export async function recordApiKeyUsage(store, id, promptTokens, completionTokens) {
  await store.run(
    `UPDATE api_keys SET
       request_count = request_count + 1,
       prompt_tokens = prompt_tokens + ?,
       completion_tokens = completion_tokens + ?,
       last_used_at = ?
     WHERE id = ?`,
    [promptTokens | 0, completionTokens | 0, now(), id]
  );
}

/* ---------- routing state ---------- */

// The whole in-memory routing state as one JSON document; see
// migrations/0002_routing_state.js for why it is not a row per signal.
export async function loadRoutingState(store) {
  const row = await store.first('SELECT state FROM routing_state WHERE id = 1', []);
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.state);
    return Array.isArray(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

export async function saveRoutingState(store, rows) {
  await store.run(
    `INSERT INTO routing_state (id, state, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at`,
    [JSON.stringify(rows || []), now()]
  );
}

export async function clearRoutingState(store) {
  await store.run('DELETE FROM routing_state WHERE id = 1', []);
}

export async function loadState(store) {
  return store.all('SELECT * FROM state', []);
}

export async function saveState(store, rows) {
  for (const r of rows) {
    await store.run(
      `INSERT INTO state (id, provider_id, key_index, fail_count, success_count, opened_at, cooldown_until, last_error, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         fail_count = excluded.fail_count, success_count = excluded.success_count,
         opened_at = excluded.opened_at, cooldown_until = excluded.cooldown_until,
         last_error = excluded.last_error, updated_at = excluded.updated_at`,
      [r.id, r.provider_id, r.key_index | 0, r.fail_count | 0, r.success_count | 0,
       r.opened_at || null, r.cooldown_until || null, r.last_error || null, now()]
    );
  }
}

/* ---------- request log (sanitised) ---------- */

export async function insertRequestLog(store, e) {
  await store.run(
    `INSERT INTO request_log
       (ts, api_key_id, requested_model, provider_id, model_id, key_index, attempt,
        status, latency_ms, stream, format, fallback_reason, error_code, profile,
        prompt_tokens, completion_tokens, cost_usd, list_usd, gen_ms, tok_per_sec, client)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    // `ts` may be supplied: a streaming row is written when the stream ends,
    // but belongs at the moment the request began.
    [e.ts || now(), e.api_key_id || null, e.requested_model || null, e.provider_id || null,
     e.model_id || null, e.key_index == null ? null : e.key_index | 0, e.attempt || 1,
     e.status == null ? null : e.status | 0, e.latency_ms == null ? null : e.latency_ms | 0,
     e.stream ? 1 : 0, e.format || 'openai', e.fallback_reason || null, e.error_code || null,
     e.profile || null,
     e.prompt_tokens == null ? null : e.prompt_tokens | 0,
     e.completion_tokens == null ? null : e.completion_tokens | 0,
     e.cost_usd == null ? null : Number(e.cost_usd),
     e.list_usd == null ? null : Number(e.list_usd),
     e.gen_ms == null ? null : e.gen_ms | 0,
     e.tok_per_sec == null ? null : Number(e.tok_per_sec),
     e.client ? String(e.client).slice(0, 320) : null]
  );
}

// Raw rows for the panel's charts. Aggregating in JS rather than SQL keeps the
// statement portable across both backends and the volume is a few hundred rows.
export async function requestStats(store, limit = 500) {
  return store.all(
    'SELECT ts, status, latency_ms, provider_id, stream, prompt_tokens, completion_tokens, cost_usd, list_usd FROM request_log ORDER BY id DESC LIMIT ?',
    [Math.min(limit | 0 || 500, 2000)]
  );
}

export async function reliabilitySince(store, sinceIso) {
  const rows = await store.all(
    `SELECT requested_model, provider_id, model_id, status, latency_ms, stream,
            prompt_tokens, completion_tokens, cost_usd, list_usd
       FROM request_log WHERE ts >= ? ORDER BY id DESC LIMIT ?`,
    [sinceIso, LOG_KEEP + 1]
  );
  const makeSummary = (withPairs) => ({
    requests: 0, successes: 0, ttft: [],
    prompt_tokens: 0, completion_tokens: 0, cost_usd: 0, list_usd: 0,
    pairs: withPairs ? new Map() : null
  });
  const add = (summary, row) => {
    summary.requests++;
    const status = Number(row.status);
    if (status >= 200 && status < 300) summary.successes++;
    if (Number(row.stream) === 1 && row.latency_ms != null) {
      const latency = Number(row.latency_ms);
      if (Number.isFinite(latency) && latency >= 0) summary.ttft.push(latency);
    }
    summary.prompt_tokens += Number(row.prompt_tokens) || 0;
    summary.completion_tokens += Number(row.completion_tokens) || 0;
    summary.cost_usd += Number(row.cost_usd) || 0;
    summary.list_usd += Number(row.list_usd) || 0;
  };
  const finish = (summary) => {
    const samples = summary.ttft.sort((a, b) => a - b);
    const middle = Math.floor(samples.length / 2);
    const ttftMedian = samples.length
      ? samples.length % 2 ? samples[middle] : (samples[middle - 1] + samples[middle]) / 2
      : null;
    const out = {
      requests: summary.requests,
      successes: summary.successes,
      success_rate: summary.requests ? Math.round(summary.successes * 1000 / summary.requests) / 10 : null,
      ttft_median_ms: ttftMedian,
      ttft_samples: samples.length,
      prompt_tokens: summary.prompt_tokens,
      completion_tokens: summary.completion_tokens,
      tokens: summary.prompt_tokens + summary.completion_tokens,
      cost_usd: summary.cost_usd,
      list_usd: summary.list_usd
    };
    if (summary.pairs) {
      out.pairs = Array.from(summary.pairs.values()).map((pair) => ({
        provider_id: pair.provider_id,
        model_id: pair.model_id,
        ...finish(pair)
      })).sort((a, b) => b.requests - a.requests ||
        a.provider_id.localeCompare(b.provider_id) || a.model_id.localeCompare(b.model_id));
    }
    return out;
  };

  const overall = makeSummary(false);
  const byRequestedModel = new Map();
  for (const row of rows) {
    add(overall, row);
    const name = String(row.requested_model || '').trim();
    if (!name) continue;
    let summary = byRequestedModel.get(name);
    if (!summary) { summary = makeSummary(true); byRequestedModel.set(name, summary); }
    add(summary, row);
    if (row.provider_id) {
      const pairKey = row.provider_id + '\u0000' + (row.model_id || '');
      let pair = summary.pairs.get(pairKey);
      if (!pair) {
        pair = makeSummary(false);
        pair.provider_id = row.provider_id;
        pair.model_id = row.model_id || '';
        summary.pairs.set(pairKey, pair);
      }
      add(pair, row);
    }
  }
  return {
    overall: finish(overall),
    requested_models: Array.from(byRequestedModel, ([model, summary]) => ({
      model, ...finish(summary)
    })),
    truncated: rows.length > LOG_KEEP
  };
}

// Tokens and money over a window, summed in SQL so the Overview's spend line
// is over every row in the window rather than the last page of them. One
// indexed range scan on ts; the table is bounded (LOG_KEEP), so this stays
// cheap for the life of an install.
export async function usageSince(store, sinceIso) {
  const row = await store.first(
    `SELECT COUNT(*) AS requests,
            COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
            COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
            COALESCE(SUM(cost_usd), 0) AS cost_usd,
            COALESCE(SUM(list_usd), 0) AS list_usd
       FROM request_log WHERE ts >= ? AND status >= 200 AND status < 300`,
    [sinceIso]
  );
  return {
    requests: (row && row.requests) | 0,
    prompt_tokens: (row && row.prompt_tokens) | 0,
    completion_tokens: (row && row.completion_tokens) | 0,
    cost_usd: Number((row && row.cost_usd) || 0),
    list_usd: Number((row && row.list_usd) || 0)
  };
}

// The same sums per (provider, model) pair, for the panel's "where the tokens
// went" table. Top pairs by tokens; the rest are not interesting.
export async function usageByPair(store, sinceIso, limit = 12) {
  return store.all(
    `SELECT provider_id, model_id, COUNT(*) AS requests,
            COALESCE(SUM(prompt_tokens), 0) + COALESCE(SUM(completion_tokens), 0) AS tokens,
            COALESCE(SUM(cost_usd), 0) AS cost_usd, COALESCE(SUM(list_usd), 0) AS list_usd
       FROM request_log
      WHERE ts >= ? AND status >= 200 AND status < 300 AND provider_id IS NOT NULL
      GROUP BY provider_id, model_id
      ORDER BY tokens DESC, requests DESC
      LIMIT ?`,
    [sinceIso, Math.min(limit | 0 || 12, 50)]
  );
}

export async function recentRequestLog(store, limit = 100) {
  return store.all('SELECT * FROM request_log ORDER BY id DESC LIMIT ?', [Math.min(limit | 0 || 100, 500)]);
}

// The Activity page's filters run HERE rather than in the browser: filtering a
// page of 100 rows would search the last 100 requests and call it "all
// failures", which is worse than no filter at all. The table is trimmed to a
// bounded size, so a backwards scan on the primary key that stops at LIMIT is
// the whole cost -- no extra index, and no write amplification to pay for one.
export async function searchRequestLog(store, opts = {}) {
  const where = [];
  const params = [];

  if (opts.status === 'failed') where.push('(status IS NULL OR status < 200 OR status >= 300)');
  else if (opts.status === 'ok') where.push('(status >= 200 AND status < 300)');

  if (opts.format) { where.push('format = ?'); params.push(String(opts.format)); }
  if (opts.stream === true) where.push('stream = 1');
  if (opts.requested) { where.push('requested_model = ?'); params.push(String(opts.requested)); }

  if (opts.q) {
    // One box over the identifiers an admin actually looks for, including the
    // address or user agent an errant client is recognized by.
    where.push('(requested_model LIKE ? OR model_id LIKE ? OR provider_id LIKE ? OR client LIKE ?)');
    const like = '%' + String(opts.q).replace(/[%_]/g, '') + '%';
    params.push(like, like, like, like);
  }

  const limit = Math.min(opts.limit | 0 || 100, 500);
  params.push(limit);
  return store.all(
    'SELECT * FROM request_log' + (where.length ? ' WHERE ' + where.join(' AND ') : '') +
    ' ORDER BY id DESC LIMIT ?',
    params
  );
}

// The names the Activity filter offers: the requested names this log actually
// carries, so the control lists what can be found rather than asking the
// operator to type an exact spelling. Bounded like the log itself.
export async function requestedNames(store, limit = 200) {
  const rows = await store.all(
    `SELECT DISTINCT requested_model FROM request_log
      WHERE requested_model IS NOT NULL AND requested_model <> ''
      ORDER BY requested_model LIMIT ?`,
    [Math.min(limit | 0 || 200, 500)]
  );
  return rows.map((row) => row.requested_model);
}

// How many rows the log keeps. Enough to cover the dashboard's 24-hour window
// and a real debugging session several times over, small enough that a
// year-old install is not carrying a million rows of routing metadata nobody
// will ever read.
export const LOG_KEEP = 5000;

// Trimming is sampled rather than scheduled: Workers has no cron here, and a
// DELETE on every request would double the write cost to bound a table that
// grows one row at a time. One request in fifty pays for the other forty-nine,
// off the response path.
export function maybeTrimRequestLog(store, chance = 0.02) {
  if (Math.random() >= chance) return Promise.resolve();
  return trimRequestLog(store, LOG_KEEP).catch(() => {});
}

// Keeps the table from growing without bound on a long-lived install. Called
// opportunistically, not on every request.
export async function trimRequestLog(store, keep = 5000) {
  await store.run(
    'DELETE FROM request_log WHERE id <= (SELECT MAX(id) - ? FROM request_log)',
    [Math.max(keep | 0, 100)]
  );
}

function safeParse(text, fallback) {
  try {
    const v = JSON.parse(text);
    return v == null ? fallback : v;
  } catch (_) {
    return fallback;
  }
}


/* ---------------- accounts (public signup) ---------------- */

// Everything below is a customer-facing account. There is still exactly one
// admin (see getAdmin above): these rows can never open /panel.

export async function createUser(store, u) {
  await store.run(
    `INSERT INTO users (id, email, name, password_hash, session_salt, plan, plan_expires_at, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [u.id, u.email, u.name || '', u.password_hash, u.session_salt,
     u.plan || 'free', u.plan_expires_at || null, u.status || 'active', now()]
  );
}

export async function getUserById(store, id) {
  return store.first('SELECT * FROM users WHERE id = ?', [id]);
}

export async function getUserByEmail(store, email) {
  return store.first('SELECT * FROM users WHERE email = ?', [String(email || '').toLowerCase()]);
}

// Bounded: the panel renders this list on every poll, and an install with ten
// thousand signups is not one an admin scrolls. The total is reported
// separately so the page can say how many are not shown.
export async function listUsers(store, limit = 200) {
  return store.all('SELECT * FROM users ORDER BY created_at DESC LIMIT ?', [Math.min(limit | 0 || 200, 1000)]);
}

export async function countUsers(store) {
  const row = await store.first('SELECT COUNT(*) AS n FROM users', []);
  return (row && row.n) | 0;
}

export async function updateUserPlan(store, id, plan, expiresAt) {
  await store.run('UPDATE users SET plan = ?, plan_expires_at = ? WHERE id = ?', [plan, expiresAt || null, id]);
}

export async function updateUserStatus(store, id, status) {
  await store.run('UPDATE users SET status = ? WHERE id = ?', [status, id]);
}

// Rotating the salt ends every other session for that user, which is what a
// password change has to do.
export async function updateUserPassword(store, id, passwordHash, sessionSalt) {
  await store.run('UPDATE users SET password_hash = ?, session_salt = ? WHERE id = ?', [passwordHash, sessionSalt, id]);
}

export async function touchUserLogin(store, id) {
  await store.run('UPDATE users SET last_login_at = ? WHERE id = ?', [now(), id]);
}

/* ---------------- key ownership ---------------- */

export async function setKeyOwner(store, apiKeyId, userId) {
  invalidateHot(store, 'auth');
  await store.run(
    `INSERT INTO key_owners (api_key_id, user_id, created_at) VALUES (?, ?, ?)
     ON CONFLICT(api_key_id) DO UPDATE SET user_id = excluded.user_id`,
    [apiKeyId, userId, now()]
  );
}

// The owner of a key, read on every inference request -- so it is memoised with
// the same short TTL as the key itself. A miss is cached too: the overwhelmingly
// common answer for an operator key is "nobody", and repeating that query for
// every request would be the gateway's own contribution to latency.
export async function getKeyOwner(store, apiKeyId) {
  const h = hotOf(store);
  const nowMs = clockNow();
  const hit = h.owners.get(apiKeyId);
  if (fresh(hit, nowMs)) return hit.value;
  const row = await store.first('SELECT user_id FROM key_owners WHERE api_key_id = ?', [apiKeyId]);
  const value = row ? row.user_id : null;
  if (h.owners.size >= 2000) h.owners.delete(h.owners.keys().next().value);
  h.owners.set(apiKeyId, { at: nowMs, value });
  return value;
}

export async function listUserKeys(store, userId) {
  return store.all(
    `SELECT k.id, k.name, k.key_hint, k.created_at, k.last_used_at, k.revoked,
            k.rate_limit_rpm, k.rate_limit_rpd, k.request_count, k.prompt_tokens, k.completion_tokens
       FROM api_keys k JOIN key_owners o ON o.api_key_id = k.id
      WHERE o.user_id = ? ORDER BY k.created_at DESC`,
    [userId]
  );
}

// A customer can rename their key without it becoming a different credential.
export async function renameApiKey(store, id, name) {
  invalidateHot(store, 'auth');
  const r = await store.run('UPDATE api_keys SET name = ? WHERE id = ?', [String(name || '').slice(0, 80) || 'key', id]);
  return r.changes > 0;
}

// Deleting an account's key removes the credential AND its ownership row: a
// revoked key is kept (it is a record of what existed and the panel can still
// see it), but a key the customer chose to delete should leave nothing behind
// that a new key id could inherit.
export async function deleteUserKey(store, id) {
  invalidateHot(store, 'auth');
  await store.run('DELETE FROM key_owners WHERE api_key_id = ?', [id]);
  const r = await store.run('DELETE FROM api_keys WHERE id = ?', [id]);
  return r.changes > 0;
}

// One query for the panel's user table rather than one per row.
export async function keyCountsByUser(store) {
  const rows = await store.all(
    `SELECT o.user_id AS user_id, COUNT(*) AS n
       FROM key_owners o JOIN api_keys k ON k.id = o.api_key_id
      WHERE k.revoked = 0 GROUP BY o.user_id`,
    []
  );
  return rows;
}

/* ---------------- metered usage ---------------- */

// Hourly buckets, keyed '2026-10-19T14'. Rolling window: the caller asks for
// the last N hours and this sums exactly those rows, so capacity returns an hour
// at a time instead of resetting at midnight.
function hourKey(ms) {
  return new Date(ms).toISOString().slice(0, 13);
}

export async function recordAccountUsage(store, userId, d = {}) {
  await store.run(
    `INSERT INTO account_usage (user_id, hour, requests, prompt_tokens, completion_tokens)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, hour) DO UPDATE SET
       requests = requests + excluded.requests,
       prompt_tokens = prompt_tokens + excluded.prompt_tokens,
       completion_tokens = completion_tokens + excluded.completion_tokens`,
    [userId, hourKey(clockNow()), d.requests | 0, d.prompt_tokens | 0, d.completion_tokens | 0]
  );
}

export async function accountUsageWindow(store, userId, windowHours) {
  const since = hourKey(clockNow() - Math.max(1, windowHours | 0) * 3600000);
  const row = await store.first(
    `SELECT COALESCE(SUM(requests), 0) AS requests,
            COALESCE(SUM(prompt_tokens), 0) + COALESCE(SUM(completion_tokens), 0) AS tokens,
            MIN(hour) AS oldest
       FROM account_usage WHERE user_id = ? AND hour >= ?`,
    [userId, since]
  );
  return {
    requests: (row && row.requests) | 0,
    tokens: (row && row.tokens) | 0,
    // The bucket that falls out of the window first -- when the budget starts
    // coming back, which is what a 429's Retry-After should say.
    oldest: (row && row.oldest) || null
  };
}

// Several rolling windows in one round trip.
//
// Every account is checked against its cap windows (5h / 24h / 7d / 30d), and
// every inference request runs that check: four separate scans of the same rows
// would be four times the storage reads on the hot path for one answer.
// Conditional aggregation keeps it to a single statement, and the widest window
// is the only range the WHERE clause needs -- the narrower ones are filtered
// inside it.
export async function accountUsageWindows(store, userId, hoursList) {
  const list = [...new Set((hoursList || []).map((h) => Math.round(Number(h) || 0)))].filter((h) => h > 0);
  if (!list.length) return [];
  const nowMs = clockNow();
  const parts = [];
  const params = [];
  let widest = null;
  list.forEach((hours, i) => {
    const since = hourKey(nowMs - hours * 3600000);
    if (!widest || since < widest) widest = since;
    parts.push(`COALESCE(SUM(CASE WHEN hour >= ? THEN requests ELSE 0 END), 0) AS r${i}`);
    parts.push(`COALESCE(SUM(CASE WHEN hour >= ? THEN prompt_tokens + completion_tokens ELSE 0 END), 0) AS t${i}`);
    parts.push(`MIN(CASE WHEN hour >= ? THEN hour END) AS o${i}`);
    params.push(since, since, since);
  });
  params.push(userId, widest);
  const row = await store.first(
    `SELECT ${parts.join(', ')} FROM account_usage WHERE user_id = ? AND hour >= ?`,
    params
  );
  return list.map((hours, i) => ({
    hours,
    requests: (row && row['r' + i]) | 0,
    tokens: (row && row['t' + i]) | 0,
    // The bucket that leaves this window first: when the ceiling starts to
    // lift, which is what a 429's Retry-After promises.
    oldest: (row && row['o' + i]) || null
  }));
}

export async function accountUsageByUser(store, windowHours) {
  const since = hourKey(clockNow() - Math.max(1, windowHours | 0) * 3600000);
  return store.all(
    `SELECT user_id,
            COALESCE(SUM(requests), 0) AS requests,
            COALESCE(SUM(prompt_tokens), 0) + COALESCE(SUM(completion_tokens), 0) AS tokens
       FROM account_usage WHERE hour >= ? GROUP BY user_id`,
    [since]
  );
}

// Same sampled-trim trick as the request log: never on the request path, and
// only for the buckets no window can reach any more.
export function maybePruneAccountUsage(store, chance = 0.02) {
  if (Math.random() >= chance) return Promise.resolve();
  return pruneAccountUsage(store, 24 * 32).catch(() => {});
}

export async function pruneAccountUsage(store, keepHours) {
  const since = hourKey(clockNow() - Math.max(24, keepHours | 0) * 3600000);
  await store.run('DELETE FROM account_usage WHERE hour < ?', [since]);
}

/* ---------------- orders ---------------- */

export async function insertOrder(store, o) {
  await store.run(
    `INSERT INTO orders (id, user_id, plan, days, amount_minor, currency, provider, reference, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO NOTHING`,
    [o.id, o.user_id, o.plan || 'pro', o.days | 0 || 30, o.amount_minor | 0,
     o.currency || 'USD', o.provider || 'paystack', o.reference || '', o.status || 'pending', now()]
  );
}

export async function getOrderById(store, id) {
  return store.first('SELECT * FROM orders WHERE id = ?', [id]);
}

export async function getOrderByReference(store, reference) {
  return store.first('SELECT * FROM orders WHERE reference = ?', [reference]);
}

// Only ever moves a row forward: a webhook arriving after the browser's
// callback (or the other way round) must not reopen a paid order.
export async function markOrderPaid(store, id, reference) {
  const r = await store.run(
    `UPDATE orders SET status = 'paid', paid_at = ?, reference = CASE WHEN ? = '' THEN reference ELSE ? END
      WHERE id = ? AND status != 'paid'`,
    [now(), reference || '', reference || '', id]
  );
  return r.changes > 0;
}

export async function listUserOrders(store, userId, limit = 20) {
  return store.all('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT ?', [userId, Math.min(limit | 0 || 20, 100)]);
}

/* ---------- learned quota ---------- */

// What each upstream credential has taught us about its own limits. The cache
// lives in state.js; this is its only durable home.
export async function loadQuotaLearned(store) {
  return store.all('SELECT * FROM quota_learned', []);
}

// Written as one batch: a 429 can update several keys' rows at once, and a
// half-written set would leave one key believed fresh and another spent.
export async function upsertQuotaLearned(store, rows) {
  const list = (rows || []).filter((r) => r && r.provider_id && r.key_hash);
  if (!list.length) return 0;
  await store.batch(list.map((r) => ({
    sql: `INSERT INTO quota_learned
        (provider_id, key_hash, model_key, limit_requests, limit_tokens, remaining_requests, remaining_tokens, window_reset_at, source, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(provider_id, key_hash, model_key) DO UPDATE SET
        limit_requests = excluded.limit_requests,
        limit_tokens = excluded.limit_tokens,
        remaining_requests = excluded.remaining_requests,
        remaining_tokens = excluded.remaining_tokens,
        window_reset_at = excluded.window_reset_at,
        source = excluded.source,
        updated_at = excluded.updated_at`,
    params: [
      r.provider_id, r.key_hash, r.model_key || '*',
      r.limit_requests ?? null, r.limit_tokens ?? null,
      r.remaining_requests ?? null, r.remaining_tokens ?? null,
      r.window_reset_at || null, r.source || 'header', r.updated_at || now()
    ]
  })));
  return list.length;
}

export async function deleteQuotaLearnedBefore(store, iso) {
  const r = await store.run('DELETE FROM quota_learned WHERE updated_at < ?', [iso]);
  return r.changes;
}

/* ---------- paid reserve ---------- */

const usd = (n) => Math.round(Math.max(0, Number(n) || 0) * 1e6) / 1e6;

export async function getPaidSpend(store, dayUtc, scope = 'global') {
  return store.first('SELECT * FROM paid_spend_daily WHERE day_utc = ? AND scope = ?', [dayUtc, scope]);
}

// The cap is enforced INSIDE the store: the conditional UPDATE and the read
// back ride one atomic batch, so two concurrent paid attempts cannot both see
// the same spare dollar. Returns whether the hold was granted and what the day
// looks like afterwards.
export async function reservePaidSpend(store, { dayUtc, scope = 'global', usd: amount, cap, at }) {
  const hold = usd(amount);
  const limit = usd(cap);
  const ts = at || now();
  const out = await store.batch([
    { sql: `INSERT INTO paid_spend_daily (day_utc, scope, reserved_usd, spent_usd, updated_at)
            VALUES (?, ?, 0, 0, ?) ON CONFLICT(day_utc, scope) DO NOTHING`, params: [dayUtc, scope, ts] },
    { sql: `UPDATE paid_spend_daily SET reserved_usd = reserved_usd + ?, updated_at = ?
             WHERE day_utc = ? AND scope = ? AND (reserved_usd + spent_usd + ?) <= ?`,
      params: [hold, ts, dayUtc, scope, hold, limit] },
    { sql: 'SELECT reserved_usd, spent_usd FROM paid_spend_daily WHERE day_utc = ? AND scope = ?', params: [dayUtc, scope] }
  ]);
  const row = (out[2] && out[2].results && out[2].results[0]) || { reserved_usd: 0, spent_usd: 0 };
  return { ok: !!(out[1] && out[1].changes), reserved_usd: row.reserved_usd, spent_usd: row.spent_usd };
}

// The hold becomes real spend: release it and add what the call actually cost.
export async function settlePaidSpend(store, { dayUtc, scope = 'global', reserved, actual, at }) {
  await store.batch([{
    sql: `UPDATE paid_spend_daily SET reserved_usd = MAX(0, reserved_usd - ?), spent_usd = spent_usd + ?, updated_at = ?
           WHERE day_utc = ? AND scope = ?`,
    params: [usd(reserved), usd(actual), at || now(), dayUtc, scope]
  }]);
}

// Nothing was served: give the hold back without touching spent.
export async function releasePaidSpend(store, { dayUtc, scope = 'global', reserved, at }) {
  await store.batch([{
    sql: `UPDATE paid_spend_daily SET reserved_usd = MAX(0, reserved_usd - ?), updated_at = ?
           WHERE day_utc = ? AND scope = ?`,
    params: [usd(reserved), at || now(), dayUtc, scope]
  }]);
}

export async function prunePaidSpendBefore(store, dayUtc) {
  const r = await store.run('DELETE FROM paid_spend_daily WHERE day_utc < ?', [dayUtc]);
  return r.changes;
}

/* ---------- credits / wallet ---------- */

// Spendable credits: balance minus holds and any recorded shortfall. Never
// negative -- the schema and this formula agree.
export function availableCredits(row) {
  if (!row) return 0;
  return Math.max(0, (row.balance | 0) - (row.held | 0) - (row.overdraft | 0));
}

export async function getCredits(store, userId) {
  return store.first('SELECT * FROM account_credits WHERE user_id = ?', [userId]);
}

export async function listCredits(store) {
  return store.all('SELECT * FROM account_credits', []);
}

// A grant (admin, top-up, or a plan's included credits) is one atomic step:
// the ledger row and the balance move together, or neither does. The
// idempotency key is what makes a retried webhook a no-op.
export async function grantCredits(store, { userId, amount, kind = 'grant', ref = '', idempotencyKey = null, meta = '', expiresAt = null, at }) {
  const n = Math.round(Number(amount) || 0);
  if (!userId || n <= 0) return { ok: false, granted: 0 };
  const ts = at || now();
  const out = await store.batch([
    { sql: 'INSERT OR IGNORE INTO account_credits (user_id, balance, held, overdraft, updated_at) VALUES (?, 0, 0, 0, ?)', params: [userId, ts] },
    { sql: `INSERT OR IGNORE INTO credit_ledger (user_id, ts, kind, amount, balance_after, ref, idempotency_key, expires_at, meta)
            SELECT ?, ?, ?, ?, balance + ?, ?, ?, ?, ? FROM account_credits WHERE user_id = ?`,
      params: [userId, ts, kind, n, n, ref, idempotencyKey, expiresAt, meta, userId] },
    { sql: 'UPDATE account_credits SET balance = balance + ?, updated_at = ? WHERE user_id = ? AND changes() = 1', params: [n, ts, userId] },
    { sql: 'SELECT balance, held, overdraft FROM account_credits WHERE user_id = ?', params: [userId] }
  ]);
  const row = (out[3] && out[3].results && out[3].results[0]) || { balance: 0, held: 0, overdraft: 0 };
  const granted = out[2] && out[2].changes ? n : 0;
  return { ok: granted > 0, granted, ...row };
}

// Put a hold on credits for one paid attempt. The UPDATE only applies when the
// spendable amount covers it, and the hold row is inserted only when that
// UPDATE applied -- all inside one transaction, so concurrent attempts cannot
// both spend the same credits.
export async function reserveCredits(store, { userId, requestId, amount, expiresAt = null, meta = '', at }) {
  const n = Math.round(Number(amount) || 0);
  if (!userId || !requestId || n <= 0) return { ok: false };
  const ts = at || now();
  const out = await store.batch([
    { sql: 'INSERT OR IGNORE INTO account_credits (user_id, balance, held, overdraft, updated_at) VALUES (?, 0, 0, 0, ?)', params: [userId, ts] },
    { sql: `UPDATE account_credits SET held = held + ?, updated_at = ?
             WHERE user_id = ? AND MAX(0, balance - held - overdraft) >= ?
               AND NOT EXISTS (SELECT 1 FROM credit_holds WHERE request_id = ?)`,
      params: [n, ts, userId, n, requestId] },
    { sql: `INSERT INTO credit_holds (request_id, user_id, amount, status, created_at, expires_at, meta)
             SELECT ?, ?, ?, 'held', ?, ?, ? WHERE changes() = 1`,
      params: [requestId, userId, n, ts, expiresAt, meta] },
    { sql: 'SELECT balance, held, overdraft FROM account_credits WHERE user_id = ?', params: [userId] }
  ]);
  const row = (out[3] && out[3].results && out[3].results[0]) || { balance: 0, held: 0, overdraft: 0 };
  return { ok: !!(out[1] && out[1].changes), ...row };
}

// Settle a hold at what the call actually cost. Overruns collect what the
// balance can give while protecting every other hold, and the rest is recorded
// as overdraft. Idempotent on the ledger's request-id key.
export async function settleCredits(store, { requestId, actual, meta = '', at }) {
  const n = Math.max(0, Math.round(Number(actual) || 0));
  const ts = at || now();
  const out = await store.batch([
    { sql: "UPDATE credit_holds SET status = 'settled' WHERE request_id = ? AND status = 'held'", params: [requestId] },
    { sql: `INSERT OR IGNORE INTO credit_ledger (user_id, ts, kind, amount, balance_after, ref, idempotency_key, meta)
            SELECT h.user_id, ?, 'debit',
              -MIN(?, MAX(0, a.balance - (a.held - h.amount))),
              a.balance - MIN(?, MAX(0, a.balance - (a.held - h.amount))),
              h.request_id, 'credit:settle:' || h.request_id, ?
            FROM credit_holds h JOIN account_credits a ON a.user_id = h.user_id
            WHERE h.request_id = ? AND changes() = 1`,
      params: [ts, n, n, meta, requestId] },
    { sql: `UPDATE account_credits SET
              overdraft = overdraft + MAX(0, ? - MIN(?, MAX(0, balance - (held - (SELECT amount FROM credit_holds WHERE request_id = ?))))),
              balance = balance - MIN(?, MAX(0, balance - (held - (SELECT amount FROM credit_holds WHERE request_id = ?)))),
              held = MAX(0, held - (SELECT amount FROM credit_holds WHERE request_id = ?)),
              updated_at = ?
            WHERE user_id = (SELECT user_id FROM credit_holds WHERE request_id = ?) AND changes() = 1`,
      params: [n, n, requestId, n, requestId, requestId, ts, requestId] },
    { sql: 'SELECT a.balance, a.held, a.overdraft FROM account_credits a JOIN credit_holds h ON h.user_id = a.user_id WHERE h.request_id = ?', params: [requestId] }
  ]);
  const row = (out[3] && out[3].results && out[3].results[0]) || { balance: 0, held: 0, overdraft: 0 };
  return { ok: true, ...row };
}

// Nothing was served: give the whole hold back, leave the balance alone.
export async function releaseCredits(store, { requestId, at }) {
  const ts = at || now();
  const out = await store.batch([
    { sql: "UPDATE credit_holds SET status = 'released' WHERE request_id = ? AND status = 'held'", params: [requestId] },
    { sql: `UPDATE account_credits SET held = MAX(0, held - (SELECT amount FROM credit_holds WHERE request_id = ?)), updated_at = ?
             WHERE user_id = (SELECT user_id FROM credit_holds WHERE request_id = ?) AND changes() = 1`,
      params: [requestId, ts, requestId] },
    { sql: 'SELECT a.balance, a.held, a.overdraft FROM account_credits a JOIN credit_holds h ON h.user_id = a.user_id WHERE h.request_id = ?', params: [requestId] }
  ]);
  const row = (out[2] && out[2].results && out[2].results[0]) || { balance: 0, held: 0, overdraft: 0 };
  return { ok: true, ...row };
}

export async function creditHoldsOlderThan(store, iso, limit = 100) {
  return store.all("SELECT * FROM credit_holds WHERE status = 'held' AND created_at < ? ORDER BY created_at LIMIT ?", [iso, limit]);
}

export async function creditLedgerFor(store, userId, limit = 50) {
  return store.all('SELECT * FROM credit_ledger WHERE user_id = ? ORDER BY id DESC LIMIT ?', [userId, Math.min(limit | 0 || 50, 500)]);
}

// The ledger sum is the invariant the balance must equal; the panel and the
// tests both check it rather than trusting one column.
export async function creditLedgerSum(store, userId) {
  const row = await store.first('SELECT COALESCE(SUM(amount), 0) AS total FROM credit_ledger WHERE user_id = ?', [userId]);
  return (row && row.total) | 0;
}

/* ---------- capacity ---------- */

// Today's served traffic per pair, split by whether it cost anything, with the
// 429 and latency evidence beside it. This is what the Capacity view reads --
// metadata only, never a prompt.
export async function capacitySince(store, sinceIso) {
  return store.all(
    `SELECT provider_id, model_id,
       COUNT(*) AS requests,
       SUM(CASE WHEN (cost_usd IS NULL OR cost_usd = 0) AND COALESCE(list_usd, 0) >= 0 THEN 1 ELSE 0 END) AS free_requests,
       SUM(CASE WHEN cost_usd > 0 THEN 1 ELSE 0 END) AS paid_requests,
       COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
       COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
       COALESCE(SUM(cost_usd), 0) AS cost_usd,
       COALESCE(SUM(list_usd), 0) AS list_usd,
       SUM(CASE WHEN status = 429 THEN 1 ELSE 0 END) AS rate_limited,
       AVG(CASE WHEN status = 200 AND latency_ms IS NOT NULL THEN latency_ms END) AS avg_latency_ms
     FROM request_log WHERE ts >= ? AND provider_id IS NOT NULL
     GROUP BY provider_id, model_id`,
    [sinceIso]
  );
}

// Every SQL statement in the app lives here, so the Workers and Node targets
// are provably running the same queries and neither backend can quietly drift.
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
  const nowMs = Date.now();
  if (!fresh(h.settings, nowMs)) {
    await once(h, 'settings', async () => {
      const rows = await store.all('SELECT key, value FROM settings', []);
      const out = {};
      for (const r of rows) out[r.key] = r.value;
      h.settings = { at: Date.now(), value: out };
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

// A pool is a JSON array under one row per provider. The original shape is bare
// strings; an entry may also carry a label and an off-switch:
//
//   ["AIza…", "AIza…"]
//   [{ v: "AIza…", label: "personal", off: true, why: "rejected twice",
//      auto: true, tries: 2, retry_at: "2026-09-13T10:00:00.000Z" }]
//
// `auto` says the GATEWAY switched it off (two rejections), as opposed to the
// installer in the panel. Only an auto-off key is ever asked again: `retry_at`
// is when, `tries` how many rechecks have already come back 401/403 (the
// backoff doubles on it). None of the three is kept once the key is on.
//
// The switch lives HERE rather than in the flushed routing state because a
// credential the gateway has given up on must stay out of rotation across
// restarts, across "clear health state", and across whoever flipped it -- a
// cooldown expiry says nothing about that. Readers normalize both shapes, so an
// install upgraded under a running gateway needs no migration.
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

// Two parallel arrays back into the storable shape. Metadata is only written
// when a pool actually carries some, so an untouched pool keeps the plain
// string array it has always had.
function poolEntries(keys, meta) {
  const bare = !meta || !meta.some((m) => m && (m.label || m.off || m.account || m.expires_at));
  if (bare) return keys.slice();
  return keys.map((v, i) => {
    const m = meta[i] || {};
    const entry = { v, label: m.label || '', off: !!m.off, why: m.why || '' };
    if (entry.off && m.auto) {
      entry.auto = true;
      entry.retry_at = m.retry_at || '';
      entry.tries = m.tries | 0;
    }
    if (m.account) entry.account = m.account;
    if (m.expires_at) entry.expires_at = m.expires_at;
    return entry;
  });
}

export async function listProviderKeys(store) {
  const h = hotOf(store);
  const nowMs = Date.now();
  if (!fresh(h.keys, nowMs)) {
    await once(h, 'keys', async () => {
      const rows = await store.all('SELECT provider_id, keys, updated_at FROM provider_keys', []);
      h.keys = {
        at: Date.now(),
        value: rows.map((r) => {
          const pool = normalizePool(safeParse(r.keys, []));
          return { provider_id: r.provider_id, keys: pool.keys, meta: pool.meta, updated_at: r.updated_at };
        })
      };
    });
  }
  // Copies, so a caller that reshapes a pool (the panel save does) cannot
  // reach into the memo.
  return h.keys.value.map((r) => ({ ...r, keys: r.keys.slice(), meta: r.meta.map((m) => ({ ...m })) }));
}

export async function putProviderKeys(store, providerId, keys, meta) {
  invalidateHot(store, 'keys');
  // Accepts bare strings, full entry objects, or a keys/meta pair.
  const pool = normalizePool(keys);
  const carried = meta && meta.length
    ? pool.keys.map((v, i) => ({ ...pool.meta[i], ...(meta[i] || {}) }))
    : pool.meta;
  if (!pool.keys.length) {
    await store.run('DELETE FROM provider_keys WHERE provider_id = ?', [providerId]);
    return;
  }
  await store.run(
    `INSERT INTO provider_keys (provider_id, keys, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(provider_id) DO UPDATE SET keys = excluded.keys, updated_at = excluded.updated_at`,
    [providerId, JSON.stringify(poolEntries(pool.keys, carried)), now()]
  );
}

// Flips the off-switch on the keys at these indexes, leaving values, labels and
// every other entry alone. This is the write an auto-disable earns: once, for
// the credential that got rejected -- not on every request. A flag may also
// carry the recheck schedule (auto, tries, retry_at); switching a key on clears
// all of it.
export async function setKeyFlags(store, providerId, flags) {
  invalidateHot(store, 'keys');
  const rows = await store.all('SELECT keys FROM provider_keys WHERE provider_id = ?', [providerId]);
  if (!rows.length) return;
  const pool = normalizePool(safeParse(rows[0].keys, []));
  let changed = false;
  for (const f of flags) {
    const i = f.index | 0;
    if (i < 0 || i >= pool.keys.length) continue;
    const m = pool.meta[i];
    const next = {
      off: !!f.off,
      why: f.off ? String(f.why || '').slice(0, 60) : '',
      auto: !!f.off && (f.auto === undefined ? m.auto : !!f.auto),
      tries: 0,
      retry_at: ''
    };
    if (next.auto) {
      next.tries = f.tries === undefined ? m.tries : Math.max(0, f.tries | 0);
      next.retry_at = f.retry_at === undefined ? m.retry_at : String(f.retry_at || '');
    }
    for (const key of Object.keys(next)) if (m[key] !== next[key]) changed = true;
    Object.assign(m, next);
  }
  if (!changed && !flags.some((f) => f.off)) return;
  await putProviderKeys(store, providerId, pool.keys, pool.meta);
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
  const nowMs = Date.now();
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
    `SELECT requested_model, status, latency_ms, stream,
            prompt_tokens, completion_tokens, cost_usd, list_usd
       FROM request_log WHERE ts >= ? ORDER BY id DESC LIMIT ?`,
    [sinceIso, LOG_KEEP + 1]
  );
  const makeSummary = () => ({
    requests: 0, successes: 0, ttft: [],
    prompt_tokens: 0, completion_tokens: 0, cost_usd: 0, list_usd: 0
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
    return {
      requests: summary.requests,
      successes: summary.successes,
      success_rate: summary.requests ? Math.round(summary.successes * 1000 / summary.requests) / 10 : null,
      ttft_median_ms: ttftMedian,
      ttft_samples: samples.length,
      prompt_tokens: summary.prompt_tokens,
      completion_tokens: summary.completion_tokens,
      cost_usd: summary.cost_usd,
      list_usd: summary.list_usd
    };
  };

  const overall = makeSummary();
  const byRequestedModel = new Map();
  for (const row of rows) {
    add(overall, row);
    const name = String(row.requested_model || '').trim();
    if (!name) continue;
    let summary = byRequestedModel.get(name);
    if (!summary) { summary = makeSummary(); byRequestedModel.set(name, summary); }
    add(summary, row);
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
  const nowMs = Date.now();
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
    [userId, hourKey(Date.now()), d.requests | 0, d.prompt_tokens | 0, d.completion_tokens | 0]
  );
}

export async function accountUsageWindow(store, userId, windowHours) {
  const since = hourKey(Date.now() - Math.max(1, windowHours | 0) * 3600000);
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

export async function accountUsageByUser(store, windowHours) {
  const since = hourKey(Date.now() - Math.max(1, windowHours | 0) * 3600000);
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
  const since = hourKey(Date.now() - Math.max(24, keepHours | 0) * 3600000);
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

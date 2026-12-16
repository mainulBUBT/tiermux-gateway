// Deploys this gateway to Cloudflare over the REST API.
//
// No wrangler, no npm install, no build step on the installer's machine: the
// Worker bundle ships pre-built inside the zip, so all that happens here is
// three authenticated calls — create the database, upload the script, turn on
// the URL.
//
// Every function returns plain data and throws CloudflareError with a message
// written for the person reading it, because the raw API errors ("workers.api
// .error.script_too_large") are not something an installer can act on.

const API = 'https://api.cloudflare.com/client/v4';

// Same statement splitter the app's own migration runner uses
// (src/store/migrate.js), so a seed file cannot mean one thing to the wizard
// and another to SQLite.
import { splitStatements } from '../store/d1-store.js';

export class CloudflareError extends Error {
  constructor(message, detail, status) {
    super(message);
    this.detail = detail || null;
    // Kept because one endpoint (the subdomain lookup) is only decidable by
    // status: its 404 body names no object, so message-matching guesses wrong.
    this.status = status || null;
  }
}

async function call(token, path, { method = 'GET', body, headers, duplex } = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { authorization: 'Bearer ' + token, ...(headers || {}) },
      body,
      // Required by fetch whenever the body is a stream, which is how the
      // Worker upload reports progress.
      ...(duplex ? { duplex } : {})
    });
  } catch (err) {
    throw new CloudflareError('Could not reach Cloudflare. Check your internet connection.', err.message);
  }

  let json;
  try {
    json = await res.json();
  } catch (_) {
    throw new CloudflareError('Cloudflare returned something that was not JSON (HTTP ' + res.status + ').');
  }

  if (!res.ok || json.success === false) {
    const first = (json.errors && json.errors[0]) || {};
    throw new CloudflareError(explain(res.status, first), first.message || ('HTTP ' + res.status), res.status);
  }
  return json.result;
}

// Matched by deploy() to tell "this account never claimed an address" apart
// from a genuine failure, so it must stay the one stable prefix.
export const NO_SUBDOMAIN_MSG = 'This account has no workers.dev address yet.';

// Turns Cloudflare's vocabulary into something an installer can act on. Every
// message names the thing to go and fix.
function explain(status, err) {
  const code = err.code;
  const raw = String(err.message || '');

  // Checked before anything else: a missing subdomain arrives as a 404 (and
  // sometimes under the generic code 10000), and both of those branches would
  // otherwise misread it as a bad account or a bad token.
  if (/subdomain/i.test(raw) && /not.?found|not_found|register/i.test(raw)) {
    return NO_SUBDOMAIN_MSG;
  }

  // 6003/6111 are what a malformed or truncated token produces, and Cloudflare
  // words them as "Invalid request headers" — true, and useless to someone who
  // just pasted a token. 9109/1000/10000 are the genuine rejections.
  if (status === 401 || [6003, 6111, 9109, 1000, 10000].includes(code) || /invalid request headers|authorization header/i.test(raw)) {
    return 'That API token was not accepted. Check you copied the whole thing — Cloudflare shows it only once, when you create it, and a partial copy fails exactly like this.';
  }
  if (status === 403 || /permission/i.test(raw)) {
    return 'The token is valid but lacks a permission. It needs Workers Scripts: Edit, D1: Edit, and Account Settings: Read.';
  }
  if (status === 404) {
    return 'Cloudflare could not find that account. Check the account ID.';
  }
  if (status === 429) {
    return 'Cloudflare is rate limiting this account. Wait a minute and try again.';
  }
  return raw || ('Cloudflare rejected the request (HTTP ' + status + ').');
}

/* ---------- discovery ---------- */

export async function verifyToken(token) {
  const result = await call(token, '/user/tokens/verify');
  if (result.status !== 'active') {
    throw new CloudflareError('That token exists but is not active (status: ' + result.status + ').');
  }
  return result;
}

export async function listAccounts(token) {
  const accounts = await call(token, '/accounts');
  return (accounts || []).map((a) => ({ id: a.id, name: a.name }));
}

// The account's public name, or '' when it has never claimed one (a brand-new
// account 404s here). Auth and permission failures are deliberately NOT
// swallowed into '' — surfaced as "no address" they would send the installer
// chasing the wrong fix.
export async function registeredSubdomain(token, accountId) {
  try {
    const r = await call(token, '/accounts/' + accountId + '/workers/subdomain');
    return (r && r.subdomain) || '';
  } catch (err) {
    // A 404 here has exactly one meaning that survives contact with reality:
    // the account has never claimed a subdomain. A bad token answers 400/401
    // and a permission gap 403, never a 404 — so the status is the signal, and
    // the response body (often an empty errors array, or wording that names no
    // object) is not something to parse.
    if (err instanceof CloudflareError && (err.status === 404 || err.message.startsWith(NO_SUBDOMAIN_MSG))) return '';
    throw err;
  }
}

// Tolerant shape for the verify step, which only wants to know whether the
// field has to be shown: any failure reads as "no address yet".
export async function workersSubdomain(token, accountId) {
  try {
    return await registeredSubdomain(token, accountId);
  } catch (_) {
    return '';
  }
}

// Cloudflare's rule for the free name: lowercase letters, digits and dashes,
// 1-63 chars, none of them leading or trailing. Everything else maps to a dash
// so a pasted "Mainul's Box" still lands on a legal name.
export function normalizeSubdomain(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/^-+|-+$/g, '');
}

// Registers the free workers.dev name over the API, so the installer never has
// to open the dashboard for it.
export async function registerSubdomain(token, accountId, name) {
  const sub = normalizeSubdomain(name);
  if (!sub) {
    throw new CloudflareError('That name cannot be used. Workers.dev names are letters, numbers and dashes.');
  }
  try {
    const r = await call(token, '/accounts/' + accountId + '/workers/subdomain', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subdomain: sub })
    });
    return (r && r.subdomain) || sub;
  } catch (err) {
    const text = [err.message, err.detail].join(' ');
    if (err instanceof CloudflareError && /exist|taken|conflict|in use|unavailable/i.test(text)) {
      throw new CloudflareError('"' + sub + '.workers.dev" is already taken by another Cloudflare account. Pick a different name.');
    }
    throw err;
  }
}

// The Worker names already in the account. Used to warn before a deploy
// silently replaces a script somebody else put there: uploading to a name that
// exists is an update, not an error, so the check has to happen here.
// Read-only and tolerant -- a token without list permission must not block a
// deploy that would otherwise succeed.
export async function listScripts(token, accountId) {
  try {
    const scripts = await call(token, '/accounts/' + accountId + '/workers/scripts');
    return (scripts || []).map((s) => s.id).filter(Boolean);
  } catch (_) {
    return [];
  }
}

/* ---------- database ---------- */

export async function listDatabases(token, accountId) {
  const existing = await call(token, '/accounts/' + accountId + '/d1/database?per_page=100');
  return (existing || []).map((d) => ({ id: d.uuid, name: d.name }));
}

export async function findOrCreateDatabase(token, accountId, name) {
  const existing = await listDatabases(token, accountId);
  const match = existing.find((d) => d.name === name);
  if (match) return { id: match.id, created: false };

  const created = await call(token, '/accounts/' + accountId + '/d1/database', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name })
  });
  return { id: created.uuid, created: true };
}

// The D1 database a Worker is bound to, read back from its settings.
//
// A deploy attaches exactly one D1 binding under GW_DB (worker-entry.js reads
// env.GW_DB), so that is the one to trust. A second D1 binding is only accepted
// when GW_DB is absent: a Worker may bind more than one database, and picking
// the wrong one would sync somebody else's data.
export async function scriptDatabase(token, accountId, scriptName) {
  const settings = await call(token, '/accounts/' + accountId + '/workers/scripts/' + scriptName + '/settings');
  const bound = ((settings && settings.bindings) || []).filter((b) => b && b.type === 'd1');
  const pick = bound.find((b) => b.name === 'GW_DB') || bound[0];
  if (!pick) return '';
  return pick.id || pick.database_id || (pick.d1_database && pick.d1_database.id) || '';
}

// One statement against a D1 database over the REST API. Returns the first
// statement result: { results, meta }.
export async function d1Query(token, accountId, databaseId, sql, params = []) {
  const body = { sql };
  if (params && params.length) body.params = params;
  const result = await call(token, '/accounts/' + accountId + '/d1/database/' + databaseId + '/query', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  const first = Array.isArray(result) ? result[0] : result;
  return first || { results: [] };
}

export async function d1All(token, accountId, databaseId, sql, params = []) {
  const r = await d1Query(token, accountId, databaseId, sql, params);
  return r.results || [];
}

/* ---------- the worker ---------- */

/**
 * Uploads the pre-built bundle as a Worker with the D1 binding attached.
 *
 * @param {string} bundle   the bundled module source (dist/worker.bundle.js)
 * @param {object} opts     { scriptName, databaseId, compatibilityDate, compatibilityFlags }
 */
export async function uploadWorker(token, accountId, bundle, opts, onProgress) {
  const entry = 'worker.js';
  const metadata = {
    main_module: entry,
    compatibility_date: opts.compatibilityDate,
    compatibility_flags: opts.compatibilityFlags || [],
    // The binding name must match what worker-entry.js reads (env.GW_DB).
    bindings: [{ type: 'd1', name: 'GW_DB', id: opts.databaseId }],
    // Mirror wrangler.jsonc: without this the API deploys with observability
    // off, and the one moment logs matter most — a first deploy failing on a
    // live database — is exactly when there is nothing to read.
    observability: { enabled: true }
  };

  // The multipart body is assembled by hand rather than with FormData, purely
  // so the upload can report progress: FormData hands fetch an opaque blob with
  // no way to observe how much has gone out.
  const { body, contentType } = buildMultipart(metadata, entry, bundle);

  await call(token, '/accounts/' + accountId + '/workers/scripts/' + opts.scriptName, {
    method: 'PUT',
    headers: { 'content-type': contentType },
    body: progressStream(body, onProgress),
    duplex: 'half'
  });
}

// A fixed boundary is fine here: the parts are ours and neither contains it.
const BOUNDARY = '----tiermux' + 'boundary7f3a91c4';

export function buildMultipart(metadata, entry, bundle) {
  const enc = new TextEncoder();
  const parts = [
    enc.encode(
      '--' + BOUNDARY + '\r\n' +
      'Content-Disposition: form-data; name="metadata"\r\n' +
      'Content-Type: application/json\r\n\r\n' +
      JSON.stringify(metadata) + '\r\n'
    ),
    enc.encode(
      '--' + BOUNDARY + '\r\n' +
      'Content-Disposition: form-data; name="' + entry + '"; filename="' + entry + '"\r\n' +
      // "module", not "javascript": with the wrong type the runtime treats the
      // upload as a service-worker script and never finds `export default`.
      'Content-Type: application/javascript+module\r\n\r\n'
    ),
    enc.encode(bundle),
    enc.encode('\r\n--' + BOUNDARY + '--\r\n')
  ];

  const total = parts.reduce((n, p) => n + p.length, 0);
  const body = new Uint8Array(total);
  let at = 0;
  for (const p of parts) { body.set(p, at); at += p.length; }

  return { body, contentType: 'multipart/form-data; boundary=' + BOUNDARY };
}

// Streams the body in chunks so the caller can show real progress.
//
// Honest about what it measures: this counts bytes handed to the socket, not
// bytes acknowledged by Cloudflare. On a fast link the bar can reach 100%
// while the server is still processing — which is why the wizard keeps the
// step spinning until the response actually arrives.
const CHUNK = 32 * 1024;

export function progressStream(bytes, onProgress) {
  let sent = 0;
  return new ReadableStream({
    pull(controller) {
      if (sent >= bytes.length) {
        controller.close();
        return;
      }
      const end = Math.min(sent + CHUNK, bytes.length);
      controller.enqueue(bytes.subarray(sent, end));
      sent = end;
      if (onProgress) onProgress(Math.round((sent / bytes.length) * 100), sent, bytes.length);
    }
  });
}

export async function enableSubdomain(token, accountId, scriptName) {
  await call(token, '/accounts/' + accountId + '/workers/scripts/' + scriptName + '/subdomain', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ enabled: true, previews_enabled: false })
  });
}

/* ---------- data seeds ---------- */

// Runs one seed file against the database, statement by statement, over the
// query API. Statement-at-a-time mirrors how the app applies schema
// migrations, so a file interrupted halfway is simply applied again by the
// next update -- which is why seed files are written idempotent (WHERE NOT
// EXISTS guards, refreshing UPDATEs that restate the same row).
export async function applySeed(token, accountId, databaseId, sqlText) {
  const statements = splitStatements(sqlText);
  for (let i = 0; i < statements.length; i++) {
    await d1Query(token, accountId, databaseId, statements[i]);
  }
  return statements.length;
}

/* ---------- the whole thing ---------- */

/**
 * Runs the full deploy, reporting each step through `onStep` so the wizard can
 * show progress rather than a spinner that might be doing anything.
 */
export async function deploy(token, accountId, bundle, opts, onStep = () => {}) {
  // One short word: the script name is the first part of the public address,
  // so it goes through the same slug rules a workers.dev name does. The
  // fallback keeps API-level callers (and the tests) on the descriptive name.
  const scriptName = normalizeSubdomain(opts.scriptName) || 'tiermux-gateway';

  // The public address is settled FIRST, before anything is created. A fresh
  // account has never claimed its workers.dev name, and discovering that after
  // the upload used to end the deploy as "built but unreachable". Claiming the
  // name up front also means it is fetched exactly once and the final URL is
  // built from the answer Cloudflare confirmed, not a re-read that could race.
  onStep({ step: 'url', message: 'Checking the public address' });
  let sub = await registeredSubdomain(token, accountId);
  const wanted = normalizeSubdomain(opts.subdomain);
  if (wanted && wanted !== sub) {
    // Two different requests arrive here: a fresh account claiming its name,
    // and an installer asking to change one that already exists. Cloudflare
    // registers the account name once, so the second usually fails -- and it
    // has to fail HERE, before a database or a script exists, with the reason
    // said out loud rather than as a raw API code.
    const renaming = !!sub;
    onStep({ step: 'url', message: (renaming ? 'Changing the address to ' : 'Claiming ') + wanted + '.workers.dev' });
    try {
      sub = await registerSubdomain(token, accountId, wanted);
    } catch (err) {
      if (!renaming) throw err;
      throw new CloudflareError(
        'Cloudflare did not accept "' + wanted + '.workers.dev" for this account. Its address is already ' +
        'registered as "' + sub + '", and that name is set once per account — either it belongs to someone ' +
        'else, or this account simply cannot be renamed over the API. Nothing has been created yet: deploy ' +
        'to "' + sub + '", or use an account that has not claimed an address yet.',
        err.message
      );
    }
  }
  if (!sub) {
    throw new CloudflareError(
      NO_SUBDOMAIN_MSG + ' ' +
      'Enter a name for one — letters, numbers and dashes — and deploy again. Nothing has been created yet.'
    );
  }

  onStep({ step: 'database', message: 'Creating the database' });
  const db = await findOrCreateDatabase(token, accountId, opts.databaseName || scriptName);

  onStep({ step: 'upload', message: 'Uploading the gateway' });
  await uploadWorker(token, accountId, bundle, {
    scriptName,
    databaseId: db.id,
    compatibilityDate: opts.compatibilityDate,
    compatibilityFlags: opts.compatibilityFlags
  }, (pct) => onStep({ step: 'upload', message: 'Uploading the gateway', percent: pct }));

  onStep({ step: 'url', message: 'Turning on the public URL' });
  await enableSubdomain(token, accountId, scriptName);

  // Data seeds ride every deploy, install and update alike, AFTER the script
  // is up: a seed may assume a schema change that only exists once the new
  // code has booted, so the URL is requested first -- any request starts the
  // isolate, and cold start applies the schema migrations before answering.
  // Best effort: on a first install DNS can lag a few seconds, and a seed
  // that needs the very newest column simply waits for the next update.
  const seeds = opts.seeds || [];
  const seedFailed = [];
  let seedsApplied = 0;
  if (seeds.length) {
    try { await fetch('https://' + scriptName + '.' + sub + '.workers.dev/api/hello', { signal: AbortSignal.timeout(15000) }); } catch (_) {}
    for (let i = 0; i < seeds.length; i++) {
      const seed = seeds[i];
      onStep({ step: 'data', message: 'Applying data update ' + (i + 1) + '/' + seeds.length + ' — ' + seed.name });
      try {
        await applySeed(token, accountId, db.id, seed.sql);
        seedsApplied++;
      } catch (err) {
        // Not fatal: the code itself is already live, and every seed is
        // written to be re-applied, so naming the failure and moving on
        // beats aborting an update that has already happened.
        seedFailed.push(seed.name);
        onStep({ step: 'data', message: 'Could not apply ' + seed.name + ' (' + (err.message || 'unknown error') + ') — the next update will retry it.' });
      }
    }
  }

  return {
    url: 'https://' + scriptName + '.' + sub + '.workers.dev',
    databaseId: db.id,
    databaseCreated: db.created,
    scriptName,
    seedsApplied,
    seedFailed
  };
}

// Admin session auth for /panel/*, and API-key auth for /v1/*.
import { clockNow } from "./lib/clock.js";
import { hashPassword, verifyPassword, hashApiKey, generateApiKey, signSession, verifySession, randomHex } from './lib/crypto.js';
import { getAdmin, createAdmin, updateAdminPassword, findApiKeyByHash, insertApiKey, getSettings } from './store/repo.js';

export const SESSION_COOKIE = 'tmxg_session';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

/* ---------- install ---------- */

export async function isInstalled(store) {
  return !!(await getAdmin(store));
}

// First run only. Install locks the moment an admin exists -- /panel/install
// redirects to /panel/login from then on, so a public gateway cannot be
// hijacked by a second visitor racing to claim the account.
//
// Returns the signed session cookie rather than making the caller run
// login(): a second full login would re-derive the password hash, and two
// PBKDF2 derivations in one request exceed the Workers free plan's 10 ms CPU
// budget. The password here needs no verification -- it is the bytes this
// very request received.
export async function install(store, username, password, secure = true) {
  if (await isInstalled(store)) throw new HttpError(409, 'this gateway is already installed');
  const u = String(username || '').trim();
  if (u.length < 3) throw new HttpError(400, 'username must be at least 3 characters');
  if (String(password || '').length < 10) throw new HttpError(400, 'password must be at least 10 characters');
  const salt = randomHex(32);
  await createAdmin(store, u, await hashPassword(password), salt);
  return sessionCookie(await signSession({ u, exp: clockNow() + SESSION_TTL_MS }, salt), undefined, secure);
}

/* ---------- login ---------- */

export async function login(store, username, password, secure = true) {
  const admin = await getAdmin(store);
  // Verify against a dummy hash when there is no admin, so "no such user" and
  // "wrong password" take the same time and leak nothing.
  if (!admin) {
    await verifyPassword(password, 'pbkdf2$210000$00$00');
    throw new HttpError(401, 'invalid username or password');
  }
  const ok = admin.username === String(username || '').trim() && await verifyPassword(password, admin.password_hash);
  if (!ok) throw new HttpError(401, 'invalid username or password');
  return sessionCookie(await signSession({ u: admin.username, exp: clockNow() + SESSION_TTL_MS }, admin.session_salt), undefined, secure);
}

export async function changePassword(store, currentPassword, newPassword, secure = true) {
  const admin = await getAdmin(store);
  if (!admin) throw new HttpError(400, 'not installed');
  if (!await verifyPassword(currentPassword, admin.password_hash)) {
    throw new HttpError(401, 'current password is incorrect');
  }
  if (String(newPassword || '').length < 10) throw new HttpError(400, 'new password must be at least 10 characters');
  // Rotating the salt invalidates every outstanding cookie, which is the whole
  // revocation mechanism for a stateless session.
  const salt = randomHex(32);
  await updateAdminPassword(store, await hashPassword(newPassword), salt);
  return sessionCookie(await signSession({ u: admin.username, exp: clockNow() + SESSION_TTL_MS }, salt), undefined, secure);
}

export async function currentAdmin(store, request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const admin = await getAdmin(store);
  if (!admin) return null;
  const payload = await verifySession(token, admin.session_salt);
  if (!payload || payload.u !== admin.username) return null;
  return { username: admin.username, created_at: admin.created_at };
}

export function sessionCookie(value, maxAgeSeconds = SESSION_TTL_MS / 1000, secure = true) {
  // Secure only on an HTTPS request. Every remote deploy target is HTTPS
  // (workers.dev, a custom domain, or a reverse proxy in front of Docker), and
  // Chrome and Firefox accept Secure cookies on http://localhost -- but Safari
  // and every other WebKit view silently DROP a Secure cookie served over
  // plain http, so a local install would loop back to an empty login form
  // while the server had actually signed the session fine.
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax; Max-Age=${Math.floor(maxAgeSeconds)}`;
}

export function clearSessionCookie(secure = true) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax; Max-Age=0`;
}

// Is the request the browser made private? The scheme it actually used, from
// x-forwarded-proto when a proxy is in front, else the URL itself. Defaults to
// true -- an undecidable request is treated as remote, which is the safe side.
export function isSecureRequest(request) {
  const proto = request && request.headers ? request.headers.get('x-forwarded-proto') : null;
  if (proto) return proto.split(',')[0].trim() === 'https';
  try { return new URL(request.url).protocol === 'https:'; } catch (_) { return true; }
}

export function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

/* ---------- API keys ---------- */

export async function issueApiKey(store, name, limits = {}) {
  const raw = generateApiKey();
  const id = 'key_' + randomHex(8);
  await insertApiKey(store, {
    id,
    name: String(name || 'Unnamed key').slice(0, 80),
    key_hash: await hashApiKey(raw),
    // Last four characters only -- enough to tell two keys apart in the list,
    // useless to anyone who steals the database.
    key_hint: raw.slice(-4),
    rate_limit_rpm: limits.rpm | 0,
    rate_limit_rpd: limits.rpd | 0
  });
  // The only moment the full value exists outside the caller's client.
  return { id, key: raw };
}

// Claude Code sends the credential in `Authorization: Bearer` when the
// developer set ANTHROPIC_AUTH_TOKEN and in `x-api-key` when they set
// ANTHROPIC_API_KEY. Accepting only one of them 401s half the installs.
export function readBearer(request) {
  const auth = request.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth.trim());
  if (m) return m[1].trim();
  const xkey = request.headers.get('x-api-key');
  return xkey ? xkey.trim() : '';
}

export async function authenticateApiKey(store, request) {
  const raw = readBearer(request);
  if (!raw) throw new HttpError(401, 'missing API key: send it as "Authorization: Bearer <key>" or "x-api-key: <key>"');
  const row = await findApiKeyByHash(store, await hashApiKey(raw));
  if (!row) throw new HttpError(401, 'invalid or revoked API key');
  return row;
}

export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || null;
  }
}

// Only reachable before an admin exists; used by the install page.
export { getSettings };

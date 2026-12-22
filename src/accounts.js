// Public accounts: signup, sign-in, their own API keys, and the metered budget
// behind those keys.
//
// This is the customer side of the gateway. The admin side lives in auth.js and
// the panel -- nothing here can reach /panel, and nothing in the panel's session
// opens anything here. An API key with no owner (the installer's own) is not
// metered by anything in this module.
import { clockNow } from "./lib/clock.js";
import { hashPassword, verifyPassword, signSession, verifySession, sessionPayload, randomHex } from './lib/crypto.js';
import { HttpError, issueApiKey, readCookie } from './auth.js';
import { checkRateLimit } from './lib/ratelimit.js';
import * as repo from './store/repo.js';
import { accessSettings, planOf, limitsFor, compact, tokenCaps } from './plans.js';

export const USER_COOKIE = 'tmxg_user';
// The freshly issued key, carried across exactly one redirect so it can be
// shown once. Scoped to /account and short-lived: it is a credential in a
// cookie, and the page it is shown on is the only page that may have it.
export const FLASH_COOKIE = 'tmxg_flash';
export const USER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function normalizeEmail(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validEmail(email) {
  return EMAIL_RE.test(email) && email.length <= 160;
}

/* ---------------- cookies ---------------- */

function cookie(name, value, maxAgeSeconds, path, secure) {
  return `${name}=${value}; Path=${path}; HttpOnly;${secure ? ' Secure;' : ''} SameSite=Lax; Max-Age=${Math.floor(maxAgeSeconds)}`;
}

export function userCookie(value, secure = true) {
  return cookie(USER_COOKIE, value, USER_SESSION_TTL_MS / 1000, '/', secure);
}

export function clearUserCookie(secure = true) {
  return cookie(USER_COOKIE, '', 0, '/', secure);
}

export function flashCookie(value, secure = true) {
  return cookie(FLASH_COOKIE, value, 90, '/account', secure);
}

export function clearFlashCookie(secure = true) {
  return cookie(FLASH_COOKIE, '', 0, '/account', secure);
}

export function readFlash(request) {
  return readCookie(request, FLASH_COOKIE);
}

/* ---------------- sessions ---------------- */

export async function currentUser(store, request) {
  const token = readCookie(request, USER_COOKIE);
  if (!token) return null;
  const claim = sessionPayload(token);
  if (!claim || typeof claim.uid !== 'string') return null;
  const user = await repo.getUserById(store, claim.uid);
  // A suspended account is signed out everywhere at once: the cookie may still
  // verify, and it still opens nothing.
  if (!user || user.status !== 'active') return null;
  const payload = await verifySession(token, user.session_salt);
  if (!payload || payload.uid !== user.id) return null;
  return user;
}

/* ---------------- signup and sign-in ---------------- */

// Signing up is the one place a stranger can make the gateway do work, so it is
// throttled per address.
//
// Its own window rather than the shared minute/day limiter: that one only keeps
// a minute and a day, and rounding an hourly budget into it either blocks the
// second signup of the minute (12/hour became 1/minute) or allows 24x the
// intended budget. A fixed hour per address is the honest shape, and a signup
// storm from one machine is the only thing this defends against. Per isolate,
// like every other in-memory counter here.
const signupWindows = new Map();

function throttleSignup(ip, perHour) {
  if (!perHour) return;
  const nowMs = clockNow();
  const key = String(ip || 'unknown');
  let w = signupWindows.get(key);
  if (!w || nowMs - w.at >= 3600000) {
    w = { at: nowMs, n: 0 };
    if (signupWindows.size >= 10000) signupWindows.delete(signupWindows.keys().next().value);
    signupWindows.set(key, w);
  }
  if (w.n >= perHour) {
    const e = new HttpError(429, 'too many signups from this address — try again later', 'rate_limited');
    e.retryAfter = Math.max(30, Math.ceil((w.at + 3600000 - nowMs) / 1000));
    throw e;
  }
  w.n++;
}

export function resetSignupThrottle() {
  signupWindows.clear();
}

export async function signup(store, { email, password, name, ip }, secure = true) {
  const access = accessSettings(await repo.getSettings(store));
  if (access.public_signup !== '1') {
    throw new HttpError(403, 'this gateway is not taking new signups — ask the operator for a key', 'signup_closed');
  }
  throttleSignup(ip, access.signups_per_hour);

  const normalized = normalizeEmail(email);
  if (!validEmail(normalized)) throw new HttpError(400, 'enter a valid email address');
  if (String(password || '').length < 8) throw new HttpError(400, 'password must be at least 8 characters');
  if (await repo.getUserByEmail(store, normalized)) {
    throw new HttpError(409, 'an account with this email already exists — sign in instead');
  }

  const salt = randomHex(32);
  const id = 'usr_' + randomHex(8);
  await repo.createUser(store, {
    id,
    email: normalized,
    name: String(name || '').trim().slice(0, 60),
    password_hash: await hashPassword(password),
    session_salt: salt,
    plan: 'free'
  });

  // The first key is issued with the account: a signup that lands on a page
  // asking for another click to get a key is a signup that loses people.
  const key = await createKey(store, id, 'default', access);
  const user = await repo.getUserById(store, id);
  return {
    user,
    key,
    cookie: userCookie(await signSession({ uid: id, exp: clockNow() + USER_SESSION_TTL_MS }, salt), secure),
    flashCookie: flashCookie(key.key, secure)
  };
}

export async function login(store, email, password, secure = true) {
  const normalized = normalizeEmail(email);
  const user = await repo.getUserByEmail(store, normalized);
  // Verify against a dummy hash when there is no such account, so "no such
  // user" and "wrong password" take the same time and leak nothing.
  if (!user) {
    await verifyPassword(password, 'pbkdf2$12000$00$00');
    throw new HttpError(401, 'invalid email or password');
  }
  if (!await verifyPassword(password, user.password_hash)) throw new HttpError(401, 'invalid email or password');
  if (user.status !== 'active') throw new HttpError(403, 'this account is suspended');
  await repo.touchUserLogin(store, user.id);
  return {
    user,
    cookie: userCookie(await signSession({ uid: user.id, exp: clockNow() + USER_SESSION_TTL_MS }, user.session_salt), secure)
  };
}

/* ---------------- keys ---------------- */

export async function createKey(store, userId, name, access) {
  const cfg = access || accessSettings(await repo.getSettings(store));
  const keys = await repo.listUserKeys(store, userId);
  const live = keys.filter((k) => !k.revoked).length;
  if (live >= cfg.keys_per_account) {
    throw new HttpError(400, cfg.keys_per_account === 1
      ? 'this account already has its key — rotate it for a new secret, or rename it'
      : 'this account already has ' + cfg.keys_per_account + ' keys — revoke one first');
  }
  // The key itself is minted by the same code the panel uses, so there is one
  // definition of what a gateway key is. Ownership is what makes it metered.
  const issued = await issueApiKey(store, String(name || 'key').slice(0, 40) || 'key');
  await repo.setKeyOwner(store, issued.id, userId);
  return issued;
}

export async function revokeKey(store, userId, keyId) {
  const keys = await repo.listUserKeys(store, userId);
  if (!keys.some((k) => k.id === keyId)) throw new HttpError(404, 'no such key on this account');
  return repo.revokeApiKey(store, keyId);
}

export async function renameKey(store, userId, keyId, name) {
  const keys = await repo.listUserKeys(store, userId);
  if (!keys.some((k) => k.id === keyId)) throw new HttpError(404, 'no such key on this account');
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) throw new HttpError(400, 'give the key a name — it is how you tell it apart later');
  await repo.renameApiKey(store, keyId, clean);
  return clean;
}

// Rotate: mint the replacement first, then retire the old one.
//
// The order matters. Revoking first leaves the account holding nothing if the
// second step fails, and the old secret would be gone with no new one to show.
// This way a failure costs the account nothing -- the key it already had still
// works -- and a success is atomic from the caller's side: the response carries
// a credential that already authenticates.
export async function rotateKey(store, userId, keyId) {
  const keys = await repo.listUserKeys(store, userId);
  const key = keys.find((k) => k.id === keyId);
  if (!key) throw new HttpError(404, 'no such key on this account');
  const issued = await issueApiKey(store, String(key.name || 'key').slice(0, 40) || 'key');
  await repo.setKeyOwner(store, issued.id, userId);
  if (!key.revoked) await repo.revokeApiKey(store, keyId);
  return issued;
}

export async function deleteKey(store, userId, keyId) {
  const keys = await repo.listUserKeys(store, userId);
  if (!keys.some((k) => k.id === keyId)) throw new HttpError(404, 'no such key on this account');
  return repo.deleteUserKey(store, keyId);
}

/* ---------------- quota ---------------- */

export async function quotaFor(store, user, access) {
  const cfg = access || accessSettings(await repo.getSettings(store));
  const plan = planOf(user);
  const limits = limitsFor(plan, cfg);
  // One query for the plan's window and every cap window at once: this runs on
  // the request path, and the four caps are asked for on every inference call.
  const caps = tokenCaps(cfg);
  const usage = await repo.accountUsageWindows(store, user.id,
    [limits.window_hours, ...caps.map((c) => c.hours)]);
  const planUsage = usage[0] || { requests: 0, tokens: 0, oldest: null };
  const byHours = new Map(usage.map((u) => [u.hours, u]));
  // The account caps, as the account can read them: every window the operator
  // configured, switched on or not, with what it has spent. A window that is
  // off is reported with enabled:false and no ceiling -- the account page shows
  // it as lifted rather than as a limit of zero.
  const windows = caps.map((c) => {
    const u = byHours.get(c.hours) || { tokens: 0, oldest: null };
    return {
      key: c.key,
      label: c.label,
      short: c.short,
      hours: c.hours,
      enabled: c.enabled,
      limit: c.enabled ? c.limit : 0,
      used: u.tokens,
      oldest: u.oldest || null
    };
  });
  const credits = await repo.getCredits(store, user.id);
  return {
    plan,
    expires_at: user.plan_expires_at || null,
    window_hours: limits.window_hours,
    requests: { used: planUsage.requests, limit: limits.requests_per_window },
    tokens: { used: planUsage.tokens, limit: limits.tokens_per_window },
    max_input_tokens: limits.max_input_tokens,
    max_output_tokens: limits.max_output_tokens,
    // The account's own ceilings, account-wide and plan-independent.
    windows,
    oldest_hour: planUsage.oldest || null,
    // The wallet, as the account can spend it: a hold is already committed to
    // an in-flight paid call, and an overdraft is a recorded shortfall that
    // future grants pay down first.
    credits: {
      balance: credits ? credits.balance : 0,
      held: credits ? credits.held : 0,
      overdraft: credits ? credits.overdraft : 0,
      available: repo.availableCredits(credits)
    }
  };
}

// Seconds until the bucket that falls out of a window first expires, so the
// Retry-After a client receives is one it can honour.
function refillSeconds(oldestHour, windowHours) {
  if (!oldestHour) return 60;
  const t = Date.parse(oldestHour + ':00:00.000Z');
  if (!Number.isFinite(t)) return 60;
  const secs = Math.ceil((t + 3600000 - clockNow()) / 1000);
  return Math.min(Math.max(secs, 5), Math.max(1, windowHours | 0) * 3600);
}

// Throws the 429 a caller can act on. Naming WHICH budget ran out is the whole
// point: "rate limited" on its own tells nobody what to change -- and with four
// cap windows a caller can be stopped by any one of them, so the message names
// the window and its ceiling rather than a single "quota".
export async function enforce(store, user, access, ip) {
  const cfg = access || accessSettings(await repo.getSettings(store));

  // Per address, across every account that address uses: one machine must not
  // be able to crowd the shared free tier.
  if (cfg.burst_rpm) {
    const burst = checkRateLimit('ip:' + (ip || 'unknown'), cfg.burst_rpm, 0);
    if (!burst.allowed) {
      const e = new HttpError(429, 'too many requests from this address ('
        + cfg.burst_rpm + '/minute) — retry in ' + burst.retryAfter + 's', 'rate_limited');
      e.retryAfter = burst.retryAfter;
      throw e;
    }
  }

  const quota = await quotaFor(store, user, cfg);
  const spent = [];
  let retry = refillSeconds(quota.oldest_hour, quota.window_hours);
  let capped = false;

  // The account-level caps first: they are the operator's own law, they apply
  // to every plan, and a window the operator switched off is not in this list
  // at all (quota windows carry enabled:false and no ceiling).
  for (const w of quota.windows) {
    if (!w.enabled || !w.limit || w.used < w.limit) continue;
    capped = true;
    spent.push(compact(w.limit) + ' tokens in the last ' + w.label);
    retry = Math.min(retry, refillSeconds(w.oldest, w.hours));
  }
  if (quota.requests.limit && quota.requests.used >= quota.requests.limit) {
    spent.push(compact(quota.requests.limit) + ' requests in the last ' + quota.window_hours + ' hours');
  }
  if (quota.tokens.limit && quota.tokens.used >= quota.tokens.limit) {
    spent.push(compact(quota.tokens.limit) + ' tokens in the last ' + quota.window_hours + ' hours');
  }
  if (!spent.length) return quota;

  const e = new HttpError(429, (capped
    ? 'account token cap reached: '
    : (quota.plan === 'pro' ? 'usage ceiling reached: ' : 'free plan budget spent: '))
    + spent.join(' and ') + '. '
    + 'It comes back an hour at a time — the first hour frees up in ' + Math.ceil(retry / 60) + ' minute(s). '
    + (quota.plan === 'pro' || capped ? '' : 'Upgrade for a bigger allowance, or ')
    + 'Check where you stand at GET /v1/quota.',
    'quota_exceeded');
  e.retryAfter = retry;
  throw e;
}

export function noteRequestReceived(store, userId) {
  return repo.recordAccountUsage(store, userId, { requests: 1 });
}

export function noteTokens(store, userId, usage) {
  if (!usage) return Promise.resolve();
  const prompt = usage.prompt_tokens | 0;
  const completion = usage.completion_tokens | 0;
  if (!prompt && !completion) return Promise.resolve();
  return repo.recordAccountUsage(store, userId, { prompt_tokens: prompt, completion_tokens: completion });
}

// What the request may carry, applied to the body before it is routed. A single
// unbounded request can drain a provider's whole daily allowance, so the output
// ceiling is applied whether or not the caller set one.
export function applyLimits(body, limits, opts = {}) {
  if (!limits || !body) return;
  const maxIn = limits.max_input_tokens | 0;
  const maxOut = limits.max_output_tokens | 0;
  const estimate = opts.promptTokens | 0;

  if (maxIn && estimate > maxIn) {
    throw new HttpError(400, 'this request is about ' + compact(estimate) + ' input tokens; the limit on this plan is '
      + compact(maxIn) + '. Send less context, or ask the operator for a larger plan.', 'context_too_large');
  }
  if (!maxOut) return;

  if (opts.surface === 'anthropic') {
    // The Anthropic protocol requires max_tokens, so it is clamped rather than
    // only defaulted.
    const asked = Number(body.max_tokens);
    if (!Number.isFinite(asked) || asked <= 0 || asked > maxOut) body.max_tokens = maxOut;
    return;
  }
  if (opts.surface === 'responses') {
    const asked = Number(body.max_output_tokens);
    if (Number.isFinite(asked) && asked > 0) { if (asked > maxOut) body.max_output_tokens = maxOut; }
    else body.max_output_tokens = maxOut;
    return;
  }
  if (opts.surface === 'gemini') {
    // The ceiling lives inside generationConfig, and Gemini clients that send
    // no generationConfig at all expect the server to apply one.
    if (!body.generationConfig || typeof body.generationConfig !== 'object') body.generationConfig = {};
    const asked = Number(body.generationConfig.maxOutputTokens);
    if (!Number.isFinite(asked) || asked <= 0 || asked > maxOut) body.generationConfig.maxOutputTokens = maxOut;
    return;
  }
  // OpenAI chat: either spelling, and the ceiling applies even when absent.
  const asked = Number(body.max_completion_tokens != null ? body.max_completion_tokens : body.max_tokens);
  if (Number.isFinite(asked) && asked > 0 && asked <= maxOut) return;
  if (body.max_completion_tokens != null) body.max_completion_tokens = maxOut;
  else body.max_tokens = maxOut;
}

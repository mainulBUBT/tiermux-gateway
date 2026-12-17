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
import { accessSettings, planOf, limitsFor, compact } from './plans.js';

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
    throw new HttpError(400, 'this account already has ' + cfg.keys_per_account + ' keys — revoke one first');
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

/* ---------------- quota ---------------- */

export async function quotaFor(store, user, access) {
  const cfg = access || accessSettings(await repo.getSettings(store));
  const plan = planOf(user);
  const limits = limitsFor(plan, cfg);
  const used = await repo.accountUsageWindow(store, user.id, limits.window_hours);
  const credits = await repo.getCredits(store, user.id);
  return {
    plan,
    expires_at: user.plan_expires_at || null,
    window_hours: limits.window_hours,
    requests: { used: used.requests, limit: limits.requests_per_window },
    tokens: { used: used.tokens, limit: limits.tokens_per_window },
    max_input_tokens: limits.max_input_tokens,
    max_output_tokens: limits.max_output_tokens,
    oldest_hour: used.oldest || null,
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

// Seconds until the bucket that falls out of the window first expires, so the
// Retry-After a client receives is one it can honour.
function refillSeconds(quota) {
  if (!quota.oldest_hour) return 60;
  const t = Date.parse(quota.oldest_hour + ':00:00.000Z');
  if (!Number.isFinite(t)) return 60;
  const secs = Math.ceil((t + 3600000 - clockNow()) / 1000);
  return Math.min(Math.max(secs, 5), quota.window_hours * 3600);
}

// Throws the 429 a caller can act on. Naming WHICH budget ran out is the whole
// point: "rate limited" on its own tells nobody what to change.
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
  if (quota.requests.limit && quota.requests.used >= quota.requests.limit) {
    spent.push(compact(quota.requests.limit) + ' requests');
  }
  if (quota.tokens.limit && quota.tokens.used >= quota.tokens.limit) {
    spent.push(compact(quota.tokens.limit) + ' tokens');
  }
  if (!spent.length) return quota;

  const retry = refillSeconds(quota);
  const e = new HttpError(429, (quota.plan === 'pro' ? 'usage ceiling reached' : 'free plan budget spent')
    + ': ' + spent.join(' and ') + ' in the last ' + quota.window_hours + ' hours. '
    + 'It comes back an hour at a time — the first hour frees up in ' + Math.ceil(retry / 60) + ' minute(s). '
    + (quota.plan === 'pro' ? '' : 'Upgrade for a bigger allowance, or check where you stand at GET /v1/quota.'),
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

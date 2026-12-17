// Hashing and token primitives, on Web Crypto only.
//
// Web Crypto is the one cryptographic API present natively on both deploy
// targets (Workers runtime, and Node >= 18 as a global). Nothing here may reach
// for `node:crypto` or a native-binding library such as bcrypt -- that would
// break the Workers target and split the codebase in two.

import { clockNow } from "./clock.js";
const enc = new TextEncoder();

// 12k, not the OWASP 2023 floor of 600k, and that is a measured trade, not an
// oversight: the Workers FREE plan caps a request at 10 ms of CPU, this
// derivation runs inside install and every login, and 210k measured ~22 ms of
// native CPU on a fast laptop — several times the whole budget — which froze
// the very first install on a live deploy (GET pages worked; anything that
// touched a password returned 500). 12k keeps two derivations in one request
// under the cap with margin on slower server silicon. The stored record
// embeds the count, so raising it later — a paid plan has a 30 s budget —
// stays compatible with every hash already written.
export const PBKDF2_ITERATIONS = 12000;
const PBKDF2_BITS = 256;

/* ---------- admin password: slow hash, once per login ---------- */

export async function hashPassword(password, saltHex) {
  const salt = saltHex ? hexToBytes(saltHex) : randomBytes(16);
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    PBKDF2_BITS
  );
  return 'pbkdf2$' + PBKDF2_ITERATIONS + '$' + bytesToHex(salt) + '$' + bytesToHex(new Uint8Array(bits));
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  if (!iterations) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(parts[2]), iterations, hash: 'SHA-256' },
    key,
    PBKDF2_BITS
  );
  return timingSafeEqual(bytesToHex(new Uint8Array(bits)), parts[3]);
}

/* ---------- API keys: fast hash, once per inference request ----------
   A PBKDF2 verify per `/v1/*` call would add ~100ms to every request, and it
   buys nothing here: an API key is 32 bytes of CSPRNG output, not a
   human-chosen password, so it has no dictionary to attack and no rainbow
   table to look it up in. A single SHA-256 is the right primitive, and it also
   lets the key be found with an indexed lookup instead of a table scan. */

export async function hashApiKey(raw) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(raw));
  return bytesToHex(new Uint8Array(digest));
}

export function generateApiKey() {
  return 'tmx_' + bytesToHex(randomBytes(32));
}

/* ---------- session cookies: stateless, HMAC-signed ----------
   Stateless so the same code works on both targets without a sessions table or
   a per-request storage read. Revocation is handled by rotating the admin's
   session_salt, which invalidates every outstanding cookie at once -- that is
   what a password change does. */

export async function signSession(payload, saltHex) {
  const body = btoa(JSON.stringify(payload)).replace(/=+$/, '');
  return body + '.' + (await hmacHex(body, saltHex));
}

export async function verifySession(token, saltHex) {
  const dot = String(token || '').lastIndexOf('.');
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!timingSafeEqual(sig, await hmacHex(body, saltHex))) return null;
  let payload;
  try {
    payload = JSON.parse(atob(body));
  } catch (_) {
    return null;
  }
  if (!payload || typeof payload.exp !== 'number' || payload.exp < clockNow()) return null;
  return payload;
}

// The payload of a token WITHOUT verifying it. Used only to find out which
// user a cookie claims to be, so the right per-user salt can be fetched before
// the signature is checked -- a customer's session is signed with their own
// salt, not one install-wide key. Nothing here is trusted: verifySession is
// still what decides whether the cookie is real.
export function sessionPayload(token) {
  const dot = String(token || '').lastIndexOf('.');
  if (dot < 1) return null;
  try {
    const payload = JSON.parse(atob(String(token).slice(0, dot)));
    return payload && typeof payload === 'object' ? payload : null;
  } catch (_) {
    return null;
  }
}

async function hmacHex(message, saltHex) {
  const key = await crypto.subtle.importKey(
    'raw', hexToBytes(saltHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return bytesToHex(new Uint8Array(sig));
}

/* ---------- helpers ---------- */

export function randomHex(bytes = 32) {
  return bytesToHex(randomBytes(bytes));
}

export function randomBytes(n) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

export function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export function hexToBytes(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(clean.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}

// Constant-time within the limits of JS: no early return on the first
// differing character, so a comparison leaks length but not content.
export function timingSafeEqual(a, b) {
  const sa = String(a);
  const sb = String(b);
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  return diff === 0;
}

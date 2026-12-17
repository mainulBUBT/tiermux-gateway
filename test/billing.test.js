// Characterization tests for billing, before the M4 adapter refactor moves it.
//
// The invariant they lock: a plan is extended only by a payment the PROVIDER
// confirms, exactly once, and no replay or out-of-order event can undo it.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';
import { createHmac } from 'node:crypto';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { migrate } from '../src/store/migrate.js';
import { resetConfigCache } from '../src/config.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-billing';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };
const SECRET = 'sk_test_paystack';

let app, store, userCookie;
const realFetch = globalThis.fetch;
let provider = { initialize: null, verify: null };
const fetchCalls = [];

function setCookies(res) {
  const h = res.headers;
  if (typeof h.getSetCookie === 'function') return h.getSetCookie();
  const one = h.get('set-cookie');
  return one ? [one] : [];
}

function cookieHeader(list) {
  return list.map((c) => c.split(';')[0]).join('; ');
}

function sign(raw) {
  return createHmac('sha512', SECRET).update(raw).digest('hex');
}

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/billing.db');
  await migrate(store);
  app = createApp({ createStore: () => store });

  await repo.putConfig(store, { version: 1, generated_at: new Date().toISOString(), providers: [], aliases: [] });
  resetConfigCache();
  await repo.setSetting(store, 'public_signup', '1');
  await repo.setSetting(store, 'paystack_secret', SECRET);
  await repo.setSetting(store, 'pro_price_minor', '900');
  await repo.setSetting(store, 'pro_currency', 'USD');
  await repo.setSetting(store, 'pro_days', '30');

  const signup = await app.request('http://t/signup', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email: 'pay@example.com', password: 'password123', name: 'Pay' })
  });
  assert.equal(signup.status, 303);
  userCookie = cookieHeader(setCookies(signup));

  globalThis.fetch = async (url, init) => {
    const u = String(url);
    fetchCalls.push(u);
    if (u.endsWith('/transaction/initialize')) {
      if (provider.initialize) return provider.initialize(u, init);
      return { ok: true, status: 200, json: async () => ({ status: true, data: { authorization_url: 'https://pay.example/checkout', access_code: 'ac' } }) };
    }
    if (u.includes('/transaction/verify/')) {
      if (provider.verify) return provider.verify(u, init);
      return { ok: true, status: 200, json: async () => ({ status: true, data: { status: 'success', amount: 900 } }) };
    }
    throw new Error('unexpected fetch ' + u);
  };
});

beforeEach(() => {
  provider = { initialize: null, verify: null };
  fetchCalls.length = 0;
});

after(() => {
  globalThis.fetch = realFetch;
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

async function checkout() {
  const res = await app.request('http://t/billing/checkout', {
    method: 'POST', headers: { cookie: userCookie }
  });
  assert.equal(res.status, 303);
  const order = (await store.all('SELECT * FROM orders ORDER BY created_at DESC, rowid DESC LIMIT 1', []))[0];
  return { res, order };
}

test('checkout writes a pending order first, then redirects to the provider', async () => {
  const { res, order } = await checkout();
  assert.equal(res.headers.get('location'), 'https://pay.example/checkout');
  assert.equal(order.status, 'pending');
  assert.equal(order.provider, 'paystack');
  assert.equal(order.amount_minor, 900);
  assert.equal(order.days, 30);
  assert.ok(order.reference);
  assert.ok(fetchCalls.some((u) => u.endsWith('/transaction/initialize')), 'the provider was asked for a checkout');
});

test('the callback verifies with the provider and extends the plan exactly once', async () => {
  const { order } = await checkout();
  const user = await repo.getUserById(store, order.user_id);
  assert.equal(user.plan, 'free');

  const cb = await app.request('http://t/billing/callback?reference=' + order.reference, { headers: { cookie: userCookie } });
  assert.equal(cb.status, 303);
  assert.equal(cb.headers.get('location'), '/account');

  const paid = await repo.getUserById(store, order.user_id);
  assert.equal(paid.plan, 'pro');
  const firstExpiry = paid.plan_expires_at;
  assert.ok(Date.parse(firstExpiry) > Date.now());
  assert.equal((await repo.getOrderByReference(store, order.reference)).status, 'paid');

  // The same reference again is a no-op, not a second month.
  await app.request('http://t/billing/callback?reference=' + order.reference, { headers: { cookie: userCookie } });
  assert.equal((await repo.getUserById(store, order.user_id)).plan_expires_at, firstExpiry);
});

test('a valid webhook grants once and a replay changes nothing', async () => {
  const { order } = await checkout();
  const before = await repo.getUserById(store, order.user_id);
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: order.reference, amount: 900 } });

  const send = () => app.request('http://t/billing/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-paystack-signature': sign(raw) },
    body: raw
  });

  const first = await send();
  assert.equal(first.status, 200);
  assert.equal((await first.json()).activated, true);
  const afterFirst = await repo.getUserById(store, order.user_id);
  assert.equal(afterFirst.plan, 'pro');
  assert.ok(Date.parse(afterFirst.plan_expires_at) > Date.parse(before.plan_expires_at || '0'));

  const replay = await send();
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).already, true);
  assert.equal((await repo.getUserById(store, order.user_id)).plan_expires_at, afterFirst.plan_expires_at);
});

test('a webhook first and a callback after it never revert or double-extend', async () => {
  const { order } = await checkout();
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: order.reference, amount: 900 } });
  await app.request('http://t/billing/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-paystack-signature': sign(raw) },
    body: raw
  });
  const expiry = (await repo.getUserById(store, order.user_id)).plan_expires_at;

  await app.request('http://t/billing/callback?reference=' + order.reference, { headers: { cookie: userCookie } });
  const order2 = await repo.getOrderByReference(store, order.reference);
  assert.equal(order2.status, 'paid', 'a late callback never reopens the order');
  assert.equal((await repo.getUserById(store, order.user_id)).plan_expires_at, expiry);
});

test('a bad or missing signature is rejected before any state changes', async () => {
  const { order } = await checkout();
  const before = await repo.getUserById(store, order.user_id);
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: order.reference, amount: 900 } });

  const missing = await app.request('http://t/billing/webhook', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: raw
  });
  assert.equal(missing.status, 401);

  const wrong = await app.request('http://t/billing/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-paystack-signature': '00'.repeat(64) },
    body: raw
  });
  assert.equal(wrong.status, 401);

  assert.equal((await repo.getOrderByReference(store, order.reference)).status, 'pending');
  assert.equal((await repo.getUserById(store, order.user_id)).plan_expires_at, before.plan_expires_at);
});

test('an unknown order is ignored rather than trusted', async () => {
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: 'tmx_nobody', amount: 900 } });
  const res = await app.request('http://t/billing/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-paystack-signature': sign(raw) },
    body: raw
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ignored, true);
});

test('an underpaid callback does not activate the plan', async () => {
  const { order } = await checkout();
  const before = await repo.getUserById(store, order.user_id);
  provider.verify = async () => ({ ok: true, status: 200, json: async () => ({ status: true, data: { status: 'success', amount: 1 } }) });

  const cb = await app.request('http://t/billing/callback?reference=' + order.reference, { headers: { cookie: userCookie } });
  assert.equal(cb.status, 303);
  assert.match(decodeURIComponent(cb.headers.get('location')), /less than the order/);
  assert.equal((await repo.getOrderByReference(store, order.reference)).status, 'pending');
  assert.equal((await repo.getUserById(store, order.user_id)).plan_expires_at, before.plan_expires_at);
});

test('an unpaid provider status is a 402, not a grant', async () => {
  const { order } = await checkout();
  provider.verify = async () => ({ ok: true, status: 200, json: async () => ({ status: true, data: { status: 'failed', amount: 900 } }) });
  const cb = await app.request('http://t/billing/callback?reference=' + order.reference, { headers: { cookie: userCookie } });
  assert.match(decodeURIComponent(cb.headers.get('location')), /not completed/);
  assert.equal((await repo.getOrderByReference(store, order.reference)).status, 'pending');
});

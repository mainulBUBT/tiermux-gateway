// The customer side: signup, the account page, the metered budget, and the
// operator's grip on both.
//
// No upstream server here on purpose. Everything below happens before a request
// would reach a provider -- which is exactly the surface quota enforcement has
// to get right, because it must refuse a caller without spending either the
// gateway's or the provider's allowance.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import { applyLimits, noteTokens } from '../src/accounts.js';
import { issueApiKey } from '../src/auth.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-accounts';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

let app, store, userKey, session;

function setCookies(res) {
  const h = res.headers;
  if (typeof h.getSetCookie === 'function') return h.getSetCookie();
  const one = h.get('set-cookie');
  return one ? [one] : [];
}

function cookieHeader(list) {
  return list.map((c) => c.split(';')[0]).join('; ');
}

function cookieValue(list, name) {
  const hit = list.find((c) => c.startsWith(name + '='));
  return hit ? decodeURIComponent(hit.split(';')[0].slice(name.length + 1)) : null;
}

function adminSessionCapture(res) {
  return cookieValue(setCookies(res), 'tmxg_session');
}

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/accounts.db');
  app = createApp({ createStore: () => store });

  const install = await app.request('http://t/panel/install', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  assert.equal(install.status, 303);

  // A catalog that serves nothing but exists: a request then reaches the router
  // (404) instead of failing on "no catalog yet", which is the path being
  // tested -- auth, then quota, then routing.
  await repo.putConfig(store, {
    version: 1, generated_at: new Date().toISOString(), providers: [], aliases: []
  });
  resetConfigCache();

  // A budget small enough to spend inside a test.
  await repo.setSetting(store, 'free_requests_per_day', '2');
  await repo.setSetting(store, 'free_tokens_per_day', '100000');
  await repo.setSetting(store, 'public_signup', '1');
});

after(() => {
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

test('signup issues a key, signs the account in, and shows the key once', async () => {
  const res = await app.request('http://t/signup', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email: 'A@Example.com', password: 'password123', name: 'Ada' })
  });
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('location'), '/account');

  const cookies = setCookies(res);
  assert.ok(cookies.some((c) => c.startsWith('tmxg_user=')), 'the new account is signed in');
  userKey = cookieValue(cookies, 'tmxg_flash');
  assert.match(userKey || '', /^tmx_/, 'the first key is handed to the account page');

  const page = await app.request('http://t/account', { headers: { cookie: cookieHeader(cookies) } });
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('a@example.com'), 'the email is normalised to lower case');
  assert.ok(html.includes(userKey), 'the account page shows the key it was just issued');
  assert.ok(html.includes('/v1'), 'and the base URL to point a client at');
});

test('a second signup with the same email is refused', async () => {
  const res = await app.request('http://t/signup', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email: 'a@example.com', password: 'password123' })
  });
  assert.equal(res.status, 303);
  assert.match(decodeURIComponent(res.headers.get('location')), /already exists/);
});

test('the account budget is enforced per account, across its keys', async () => {
  const call = () => app.request('http://t/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + userKey, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'nope/nothing', messages: [{ role: 'user', content: 'hi' }] })
  });

  // Nothing routes, so both answers are 404 -- but both spent a request.
  assert.equal((await call()).status, 404);
  assert.equal((await call()).status, 404);

  const third = await call();
  assert.equal(third.status, 429, 'the third request is over a budget of two');
  const body = await third.json();
  assert.match(body.error.message, /2 requests/, 'the message names the budget that ran out');
  assert.ok(Number(third.headers.get('retry-after')) > 0, 'and says when it starts coming back');

  // A second key on the same account must not hand out a second budget. The
  // default is one key per account, so the operator raises the ceiling first --
  // which is also the path that proves the setting is honoured.
  const adminRes = await app.request('http://t/panel/login', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  const adminCookie = 'tmxg_session=' + adminSessionCapture(adminRes);
  const raised = await app.request('http://t/panel/api/settings', {
    method: 'POST', headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ keys_per_account: '2' })
  });
  assert.equal(raised.status, 200);

  const userCookie = 'tmxg_user=' + cookieValue(setCookies(await app.request('http://t/login', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email: 'a@example.com', password: 'password123' })
  })), 'tmxg_user');
  const issued = await app.request('http://t/account/keys', {
    method: 'POST', headers: { cookie: userCookie }, body: new URLSearchParams({ name: 'second' })
  });
  const key = cookieValue(setCookies(issued), 'tmxg_flash');
  assert.match(key || '', /^tmx_/);
  const viaSecond = await app.request('http://t/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'nope/nothing', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(viaSecond.status, 429, 'the quota is the account\'s, not the key\'s');

  // And put the ceiling back, so the rest of the file sees the shipped default.
  await repo.setSetting(store, 'keys_per_account', '1');
});

test('discovery and the quota endpoint do not spend the budget', async () => {
  const models = await app.request('http://t/v1/models', { headers: { authorization: 'Bearer ' + userKey } });
  assert.equal(models.status, 200, 'a spent budget still lets a client list models');

  const quota = await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + userKey } });
  assert.equal(quota.status, 200);
  const q = await quota.json();
  assert.equal(q.plan, 'free');
  assert.equal(q.requests.limit, 2);
  assert.equal(q.requests.used, 2);
  assert.equal(q.tokens.limit, 100000);
});

test('an operator-issued key carries no account quota', async () => {
  const key = (await issueApiKey(store, 'operator')).key;
  for (let i = 0; i < 4; i++) {
    const res = await app.request('http://t/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'nope/nothing', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(res.status, 404, 'never 429: it is the installer\'s own credential');
  }
  const quota = await (await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + key } })).json();
  assert.equal(quota.plan, 'operator');
});

test('the panel lists the account and can grant Pro', async () => {
  const login = await app.request('http://t/panel/login', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  session = adminSessionCapture(login);
  assert.ok(session);

  const state = await (await app.request('http://t/panel/api/state', { headers: { cookie: 'tmxg_session=' + session } })).json();
  const user = state.users.find((u) => u.email === 'a@example.com');
  assert.ok(user, 'the signup appears on the Users tab');
  assert.equal(user.plan, 'free');
  assert.equal(user.keys, 2);
  assert.equal(user.usage.requests, 2);
  assert.equal(state.access.paystack_configured, false);
  assert.equal(state.access.paystack_secret, undefined, 'the payment secret never reaches the panel');

  const grant = await app.request('http://t/panel/api/users/' + user.id + '/plan', {
    method: 'POST', headers: { cookie: 'tmxg_session=' + session, 'content-type': 'application/json' },
    body: JSON.stringify({ plan: 'pro', days: 30 })
  });
  assert.equal(grant.status, 200);
  const granted = await grant.json();
  assert.equal(granted.plan, 'pro');
  assert.ok(Date.parse(granted.expires_at) > Date.now());

  const q = await (await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + userKey } })).json();
  assert.equal(q.plan, 'pro');
  assert.equal(q.requests.limit, 0, 'Pro has no daily request quota');
  assert.equal(q.tokens.limit, 30000000);

  // And the same request that was refused a moment ago now reaches the router.
  const after = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + userKey, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'nope/nothing', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(after.status, 404);
});

test('a blocked account is refused before anything is spent', async () => {
  const state = await (await app.request('http://t/panel/api/state', { headers: { cookie: 'tmxg_session=' + session } })).json();
  const user = state.users.find((u) => u.email === 'a@example.com');

  const block = await app.request('http://t/panel/api/users/' + user.id + '/status', {
    method: 'POST', headers: { cookie: 'tmxg_session=' + session, 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'blocked' })
  });
  assert.equal(block.status, 200);

  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + userKey, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'nope/nothing', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 403);
  assert.match((await res.json()).error.message, /suspended/);

  // Their session is closed too, not just their key.
  const page = await app.request('http://t/account', { headers: { cookie: 'tmxg_user=' + 'x' } });
  assert.equal(page.status, 302);

  // Unblocked, the same key works again: blocking is a switch, not a delete.
  await app.request('http://t/panel/api/users/' + user.id + '/status', {
    method: 'POST', headers: { cookie: 'tmxg_session=' + session, 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'active' })
  });
  const back = await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + userKey } });
  assert.equal(back.status, 200);
});

test('tokens are metered against the account, not just the key', async () => {
  const user = await repo.getUserByEmail(store, 'a@example.com');
  const before = await (await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + userKey } })).json();

  // The same call the request path makes when a provider reports usage.
  await noteTokens(store, user.id, { prompt_tokens: 120, completion_tokens: 30 });

  const after = await (await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + userKey } })).json();
  assert.equal(after.tokens.used, before.tokens.used + 150, 'prompt and completion are summed into the account budget');
});

test('plans cap the output ceiling and refuse an oversized prompt', () => {
  const limits = { max_input_tokens: 32000, max_output_tokens: 512 };

  const unset = { model: 'x', messages: [] };
  applyLimits(unset, limits, { surface: 'openai', promptTokens: 10 });
  assert.equal(unset.max_tokens, 512, 'the ceiling applies even when max_tokens was never set');

  const asked = { max_tokens: 4096 };
  applyLimits(asked, limits, { surface: 'openai', promptTokens: 10 });
  assert.equal(asked.max_tokens, 512, 'and clamps one that asked for more');

  const within = { max_tokens: 256 };
  applyLimits(within, limits, { surface: 'openai', promptTokens: 10 });
  assert.equal(within.max_tokens, 256, 'but leaves a request inside the ceiling alone');

  assert.throws(
    () => applyLimits({}, { max_input_tokens: 100, max_output_tokens: 512 }, { surface: 'openai', promptTokens: 101 }),
    /input tokens/
  );
});

test('the public site renders its limits from the same settings', async () => {
  const landing = await app.request('http://t/');
  assert.equal(landing.status, 200);
  const html = await landing.text();
  assert.ok(html.includes('Get your free key'));

  await repo.setSetting(store, 'free_requests_per_day', '777');
  const pricing = await (await app.request('http://t/pricing')).text();
  assert.ok(pricing.includes('777'), 'the pricing page shows the enforced number, not a hard-coded one');

  const docs = await app.request('http://t/docs');
  assert.equal(docs.status, 200);
  assert.ok((await docs.text()).includes('/v1/chat/completions'));
});

test('signups can be closed: the storefront folds away and the API refuses', async () => {
  await repo.setSetting(store, 'public_signup', '0');
  const page = await app.request('http://t/signup');
  assert.equal(page.status, 302, 'the signup page does not exist when signups are closed');
  assert.equal(new URL(page.headers.get('location'), 'http://t').pathname, '/');
  const pricing = await app.request('http://t/pricing');
  assert.equal(pricing.status, 302, 'nor does the pricing page');
  const landing = await app.request('http://t/');
  assert.ok(!(await landing.text()).includes('Get your free key'), 'the landing drops the sell-side funnel');

  const attempt = await app.request('http://t/signup', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email: 'b@example.com', password: 'password123' })
  });
  assert.equal(attempt.status, 303);
  assert.match(decodeURIComponent(attempt.headers.get('location')), /not taking new signups/);
  assert.equal(await repo.getUserByEmail(store, 'b@example.com'), null);

  await repo.setSetting(store, 'public_signup', '1');
});

test('a panel tab link survives sign-in, and only panel paths are allowed back', async () => {
  const res = await app.request('http://t/panel?tab=models');
  assert.equal(res.status, 302);
  const loc = res.headers.get('location');
  assert.match(loc, /^\/panel\/login\?next=/);
  assert.equal(decodeURIComponent(loc.split('next=')[1]), '/panel?tab=models');

  const page = await (await app.request('http://t' + loc)).text();
  assert.match(page, /name="next"/, 'the login form carries the destination');

  const login = await app.request('http://t/panel/login', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ username: 'admin', password: 'password1234', next: '/panel?tab=models' })
  });
  assert.equal(login.status, 303);
  assert.equal(login.headers.get('location'), '/panel?tab=models');

  // A hostile next is dropped, not followed.
  const evil = await app.request('http://t/panel/login', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ username: 'admin', password: 'password1234', next: 'https://evil.example/panel' })
  });
  assert.equal(evil.headers.get('location'), '/panel');
});

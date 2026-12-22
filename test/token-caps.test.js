// Account token caps and the account's one key.
//
// Two features the storefront promises and the panel administers, tested where
// they actually bite: the request path, before a provider is ever called. No
// upstream server here on purpose -- a cap that is wrong shows up as a 429 that
// should not have happened (or a request that should have been refused), and
// neither needs a model to answer.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import { accessSettings, tokenCaps } from '../src/plans.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-token-caps';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

let app, store, adminCookie, userCookie, userId, userKey;

function setCookies(res) {
  const h = res.headers;
  if (typeof h.getSetCookie === 'function') return h.getSetCookie();
  const one = h.get('set-cookie');
  return one ? [one] : [];
}

function cookieValue(list, name) {
  const hit = list.find((c) => c.startsWith(name + '='));
  return hit ? decodeURIComponent(hit.split(';')[0].slice(name.length + 1)) : null;
}

function form(list) {
  return list.map((c) => c.split(';')[0]).join('; ');
}

// A usage row at a chosen hour, so a window can be tested without waiting.
async function spend(hoursAgo, tokens) {
  const hour = new Date(Date.now() - hoursAgo * 3600000).toISOString().slice(0, 13);
  await store.run(
    `INSERT INTO account_usage (user_id, hour, requests, prompt_tokens, completion_tokens)
     VALUES (?, ?, 0, ?, 0)
     ON CONFLICT(user_id, hour) DO UPDATE SET prompt_tokens = prompt_tokens + excluded.prompt_tokens`,
    [userId, hour, tokens]
  );
}

// A model name nothing serves: the request reaches quota enforcement (the point
// of the test) and then 404s, which is how "allowed" reads here.
function ask() {
  return app.request('http://t/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + userKey, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'nope/nothing', messages: [{ role: 'user', content: 'hi' }] })
  });
}

function save(body) {
  return app.request('http://t/panel/api/settings', {
    method: 'POST',
    headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
}

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  resetConfigCache();
  store = createSqliteStore(DIR + '/caps.db');
  app = createApp({ createStore: () => store });

  const install = await app.request('http://t/panel/install', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  assert.equal(install.status, 303);
  // A catalogue that exists but routes nothing: every request falls through to
  // the 404, so only quota enforcement can produce a different answer.
  await repo.putConfig(store, { version: 1, generated_at: new Date().toISOString(), providers: [], aliases: [] });

  const login = await app.request('http://t/panel/login', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  adminCookie = 'tmxg_session=' + cookieValue(setCookies(login), 'tmxg_session');

  // Signups open for the duration of the file: the account below is a real
  // customer signing up the way a customer does, through the panel's own switch.
  const opened = await save({ free_requests_per_day: '5000', free_tokens_per_day: '100000000', public_signup: '1' });
  assert.equal(opened.status, 200);

  const signup = await app.request('http://t/signup', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email: 'cap@example.com', password: 'password123', name: 'Cap' })
  });
  assert.equal(signup.status, 303);
  userCookie = form(setCookies(signup).filter((c) => c.startsWith('tmxg_user=')));
  userKey = cookieValue(setCookies(signup), 'tmxg_flash');
  assert.match(userKey || '', /^tmx_/);
  userId = (await repo.getUserByEmail(store, 'cap@example.com')).id;
});

after(() => rmSync(DIR, { recursive: true, force: true }));

/* ---------------- the settings surface ---------------- */

test('the cap windows resolve to on/off and a ceiling, and off means lifted', () => {
  const a = accessSettings({
    cap_h5_on: '1', cap_h5_tokens: '250000',
    cap_daily_on: '1', cap_daily_tokens: '1000000',
    cap_weekly_on: '0', cap_weekly_tokens: '9000000',
    cap_monthly_on: '1', cap_monthly_tokens: '0'
  });
  const caps = tokenCaps(a);
  assert.deepEqual(caps.map((c) => c.key), ['h5', 'daily', 'weekly', 'monthly']);
  assert.equal(caps[0].enabled, true);
  assert.equal(caps[0].limit, 250000);
  // Switched off: the number survives (so switching it back on restores it) but
  // nothing is enforced.
  assert.equal(caps[2].enabled, false);
  assert.equal(caps[2].on, false);
  // Switched on with no ceiling typed caps nothing rather than everything.
  assert.equal(caps[3].enabled, false);
  assert.equal(caps[3].on, true);
});

test('the shipped defaults are a 1M daily cap, and only that', () => {
  const caps = tokenCaps(accessSettings({}));
  assert.deepEqual(caps.filter((c) => c.enabled).map((c) => [c.key, c.limit]), [['daily', 1000000]]);
});

/* ---------------- enforcement ---------------- */

test('a cap that is reachable refuses the request and names its window', async () => {
  await save({ cap_daily_on: '1', cap_daily_tokens: '1000' });
  await spend(2, 5000);

  const res = await ask();
  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.error.type, 'quota_exceeded');
  assert.match(body.error.message, /token cap/);
  assert.match(body.error.message, /24 hours/, 'the window that ran out is named');
  assert.ok(Number(res.headers.get('retry-after')) > 0);
});

test('switching a window off lifts it: the same request is served again', async () => {
  const off = await save({ cap_daily_on: '0' });
  assert.equal(off.status, 200);
  const res = await ask();
  assert.equal(res.status, 404, 'lifted means not enforced, not a smaller ceiling');
});

test('a 5-hour window and a 30-day window count different buckets', async () => {
  await store.run('DELETE FROM account_usage WHERE user_id = ?', [userId]);
  // 5000 tokens six hours ago: outside the 5h window, inside the 24h and 30d.
  await spend(6, 5000);
  // Only the 5-hour window is watched, so nothing else can answer for it.
  await save({ cap_h5_on: '1', cap_h5_tokens: '100', cap_daily_on: '0' });
  assert.equal((await ask()).status, 404, 'the 5-hour window has forgotten last night');

  // The same usage is still inside the daily window.
  await save({ cap_h5_on: '0', cap_daily_on: '1', cap_daily_tokens: '100' });
  assert.equal((await ask()).status, 429);

  // And inside the monthly one, which is what a 30-day ceiling is for.
  await save({ cap_daily_on: '1', cap_daily_tokens: '100000000', cap_monthly_on: '1', cap_monthly_tokens: '100' });
  const monthly = await ask();
  assert.equal(monthly.status, 429);
  assert.match((await monthly.json()).error.message, /30 days/);
});

test('the quota endpoint reports every window, lifted ones included', async () => {
  await save({ cap_monthly_on: '0', cap_daily_on: '1', cap_daily_tokens: '1000000' });
  const res = await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + userKey } });
  assert.equal(res.status, 200);
  const q = await res.json();
  assert.equal(q.caps.length, 4);
  const daily = q.caps.find((c) => c.window === '24h');
  assert.equal(daily.enabled, true);
  assert.equal(daily.limit, 1000000);
  assert.ok(daily.used >= 5000, 'the tokens spent six hours ago are inside the 24-hour window');
  const monthly = q.caps.find((c) => c.window === '30d');
  assert.equal(monthly.enabled, false);
  assert.equal(monthly.limit, 0, 'a lifted window has no ceiling to report');
});

/* ---------------- one key per account ---------------- */

test('an account starts with one key and is refused a second', async () => {
  const res = await app.request('http://t/account/keys', {
    method: 'POST', headers: { cookie: userCookie }, body: new URLSearchParams({ name: 'another' })
  });
  assert.equal(res.status, 303);
  assert.match(decodeURIComponent(res.headers.get('location')), /already has its key/);

  // Setting the ceiling down to 1 (the default) is what a fresh install has,
  // so this holds even after the operator raises and lowers it.
  assert.equal((await repo.listUserKeys(store, userId)).length, 1);
});

test('rename, rotate and delete are the whole CRUD, and each is the account\'s', async () => {
  const [key] = await repo.listUserKeys(store, userId);

  const renamed = await app.request('http://t/account/keys/' + key.id + '/rename', {
    method: 'POST', headers: { cookie: userCookie }, body: new URLSearchParams({ name: 'cursor' })
  });
  assert.equal(renamed.status, 303);
  assert.equal((await repo.listUserKeys(store, userId))[0].name, 'cursor');

  // Rotation keeps the name and retires the old credential in the same step.
  const rotated = await app.request('http://t/account/keys/' + key.id + '/rotate', {
    method: 'POST', headers: { cookie: userCookie }
  });
  assert.equal(rotated.status, 303);
  const fresh = cookieValue(setCookies(rotated), 'tmxg_flash');
  assert.match(fresh || '', /^tmx_/);
  const keys = await repo.listUserKeys(store, userId);
  assert.equal(keys.filter((k) => !k.revoked).length, 1, 'still exactly one working key');
  assert.equal(keys.find((k) => !k.revoked).name, 'cursor', 'the name is carried over');

  const old = await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + userKey } });
  assert.equal(old.status, 401, 'the rotated-away key stops working at once');
  const now = await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + fresh } });
  assert.equal(now.status, 200, 'and the new one already works');

  // Deleting is a hard delete of the customer's key, not a soft revoke: the
  // account is left empty and can mint a fresh one.
  userKey = fresh;
  const live = keys.find((k) => !k.revoked);
  const deleted = await app.request('http://t/account/keys/' + live.id + '/delete', {
    method: 'POST', headers: { cookie: userCookie }
  });
  assert.equal(deleted.status, 303);
  const left = await repo.listUserKeys(store, userId);
  assert.equal(left.filter((k) => !k.revoked).length, 0, 'the working key and its ownership are gone');
  assert.equal(left.length, 1, 'the rotated-away key stays as a record, revoked');

  const gone = await app.request('http://t/v1/quota', { headers: { authorization: 'Bearer ' + fresh } });
  assert.equal(gone.status, 401);

  const created = await app.request('http://t/account/keys', {
    method: 'POST', headers: { cookie: userCookie }, body: new URLSearchParams({ name: 'fresh start' })
  });
  assert.equal(created.status, 303);
  userKey = cookieValue(setCookies(created), 'tmxg_flash');
  assert.match(userKey || '', /^tmx_/, 'an emptied account may create its one key again');
});

test('another account cannot touch a key id it does not own', async () => {
  const signup = await app.request('http://t/signup', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email: 'other@example.com', password: 'password123', name: 'Other' })
  });
  const otherCookie = form(setCookies(signup).filter((c) => c.startsWith('tmxg_user=')));
  const [mine] = await repo.listUserKeys(store, userId);
  const res = await app.request('http://t/account/keys/' + mine.id + '/delete', {
    method: 'POST', headers: { cookie: otherCookie }
  });
  assert.equal(res.status, 303);
  assert.match(decodeURIComponent(res.headers.get('location')), /no such key/);
  assert.ok((await repo.listUserKeys(store, userId)).some((k) => k.id === mine.id));
});

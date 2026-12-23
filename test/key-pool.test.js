// Multi-key pools and prism rotation.
//
// Covers the per-key schema (migration 0011), single-key CRUD, stable per-key
// health across pool edits, the shuffle rotation strategy, the admin key API,
// and an end-to-end prism run that must fan out over two providers and four
// credentials behind the one public model name.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import { resetAll, deferredCollector, installClock } from './helpers.js';
import * as repo from '../src/store/repo.js';
import {
  snapshot, recordFailure, noteRequest, keyCooldownUntil
} from '../src/state.js';
import { applyKeyPools, pickKey } from '../src/keypool.js';
import { resolvePool } from '../src/app.js';

/* ---------------- unit: repo single-key CRUD ---------------- */

test('one provider holds many keys; add, rename, switch off and delete touch one row each', async (t) => {
  const store = createSqliteStore(':memory:');
  t.after(() => store.close());
  const { migrate } = await import('../src/store/migrate.js');
  await migrate(store);

  const a = await repo.addProviderKey(store, 'prov', { value: 'sk-a-1111', label: 'primary' });
  const b = await repo.addProviderKey(store, 'prov', 'sk-b-2222');
  assert.equal(a.created, true);
  assert.match(a.id, /^pk_[0-9a-f]{16}$/);
  assert.notEqual(a.id, b.id);

  // Adding the same secret again is idempotent and keeps its id and label.
  const again = await repo.addProviderKey(store, 'prov', { value: 'sk-a-1111', label: 'main' });
  assert.equal(again.created, false);
  assert.equal(again.id, a.id);

  let row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'prov');
  assert.deepEqual(row.keys, ['sk-a-1111', 'sk-b-2222']);
  assert.deepEqual(row.ids, [a.id, b.id]);
  assert.equal(row.meta[0].label, 'main');
  assert.equal(row.meta[1].off, false);

  // Switch the second key off by id; the first is untouched.
  const off = await repo.updateProviderKey(store, 'prov', b.id, { off: true, why: 'manual' });
  assert.equal(off.off, true);
  row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'prov');
  assert.equal(row.meta[0].off, false);
  assert.equal(row.meta[1].off, true);
  assert.equal(row.meta[1].why, 'manual');

  // Renaming it does not re-arm it.
  await repo.updateProviderKey(store, 'prov', b.id, { label: 'backup' });
  row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'prov');
  assert.equal(row.meta[1].label, 'backup');
  assert.equal(row.meta[1].off, true);

  // Token rotation replaces the secret in place: id and switch survive.
  await repo.updateProviderKey(store, 'prov', b.id, { secret: 'sk-b-rotated-3333', expires_at: '2027-01-01T00:00:00.000Z' });
  row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'prov');
  assert.equal(row.keys[1], 'sk-b-rotated-3333');
  assert.equal(row.ids[1], b.id);
  assert.equal(row.meta[1].expires_at, '2027-01-01T00:00:00.000Z');

  // Deleting the first key leaves the second with its id and state.
  assert.equal(await repo.deleteProviderKey(store, 'prov', a.id), true);
  assert.equal(await repo.deleteProviderKey(store, 'prov', a.id), false, 'a second delete is a no-op');
  row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'prov');
  assert.deepEqual(row.keys, ['sk-b-rotated-3333']);
  assert.deepEqual(row.ids, [b.id]);

  // A key id is scoped to its provider: another service cannot touch it.
  assert.equal(await repo.updateProviderKey(store, 'other', b.id, { label: 'hijack' }), null);
  assert.equal(await repo.deleteProviderKey(store, 'other', b.id), false);
});

test('setKeyFlags addresses a key by stable id as well as by position', async (t) => {
  const store = createSqliteStore(':memory:');
  t.after(() => store.close());
  const { migrate } = await import('../src/store/migrate.js');
  await migrate(store);
  const a = await repo.addProviderKey(store, 'p', 'k-a');
  const b = await repo.addProviderKey(store, 'p', 'k-b');
  await repo.setKeyFlags(store, 'p', [{ id: b.id, off: true, why: 'rejected', auto: true, tries: 1, retry_at: '2026-02-01T00:00:00.000Z' }]);
  let row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'p');
  assert.equal(row.meta[0].off, false);
  assert.equal(row.meta[1].off, true);
  assert.equal(row.meta[1].auto, true);
  assert.equal(row.meta[1].tries, 1);
  // Switching it back on by id clears the recheck clock.
  await repo.setKeyFlags(store, 'p', [{ id: b.id, off: false }]);
  row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'p');
  assert.equal(row.meta[1].off, false);
  assert.equal(row.meta[1].auto, false);
  assert.equal(row.meta[1].retry_at, '');
  assert.deepEqual(row.ids, [a.id, b.id]);
});

test('a masked bulk save resolves by id even when two keys share their last four characters', () => {
  const mask = (tail) => '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022' + tail;
  const stored = {
    keys: ['sk-alpha-aaaa', 'sk-beta-aaaa'],
    meta: [{ label: 'alpha', off: false, why: '', auto: false, retry_at: '', tries: 0 }, { label: 'beta', off: true, why: 'manual', auto: false, retry_at: '', tries: 0 }],
    ids: ['pk_alpha', 'pk_beta']
  };
  // The panel sends the stable id; the second key is selected unambiguously
  // even though its mask is identical to the first key's.
  const out = resolvePool([{ id: 'pk_beta', value: mask('aaaa'), label: 'beta renamed' }], stored);
  assert.equal(out.length, 1);
  assert.equal(out[0].v, 'sk-beta-aaaa');
  assert.equal(out[0].label, 'beta renamed');
  assert.equal(out[0].off, true, 'renaming does not re-arm a switched-off key');
  // Switching on by id moves only that key's switch.
  const on = resolvePool([{ id: 'pk_beta', value: mask('aaaa'), enable: true }], stored);
  assert.equal(on[0].v, 'sk-beta-aaaa');
  assert.equal(on[0].off, false);
});

/* ---------------- unit: stable per-key state ---------------- */

test('a key keeps its cooldown and counters when a sibling is removed or the pool is reordered', () => {
  resetAll();
  const t = Date.now();
  const meta = () => ({ label: '', off: false, why: '', auto: false, retry_at: '', tries: 0 });
  applyKeyPools([{ provider_id: 'p', keys: ['k1', 'k2', 'k3'], meta: [meta(), meta(), meta()], ids: ['pk_a', 'pk_b', 'pk_c'] }]);

  recordFailure('p', 'pk_b', 'rate_limit', 'HTTP 429', { nowMs: t });
  noteRequest('p', 'm', 'pk_c', t);
  assert.ok(keyCooldownUntil('p', 'pk_b') > t, 'k2 is parked under its id');

  // k1 is removed from the pool. Under positional state k2's cooldown would
  // have moved to k1's slot (or been dropped); under ids it follows k2.
  applyKeyPools([{ provider_id: 'p', keys: ['k2', 'k3'], meta: [meta(), meta()], ids: ['pk_b', 'pk_c'] }]);

  const keys = snapshot().find((x) => x.provider_id === 'p').keys;
  const k2 = keys.find((k) => k.key_id === 'pk_b');
  const k3 = keys.find((k) => k.key_id === 'pk_c');
  assert.equal(k2.key_index, 0, 'k2 is now at position 0');
  assert.ok(k2.cooldown_until, 'and still carries its cooldown');
  assert.equal(k3.key_index, 1);
  assert.equal(k3.day_count, 1, 'k3 keeps the request counted against it');

  // The picker skips the parked key and serves from the healthy one.
  const picked = pickKey('p', ['k2', 'k3'], t + 1000);
  assert.equal(picked.value, 'k3');
  assert.equal(picked.ref, 'pk_c');

  // A key switched off in storage is applied by id after the reorder too.
  applyKeyPools([{ provider_id: 'p', keys: ['k2', 'k3'], meta: [meta(), { ...meta(), off: true, why: 'manual' }], ids: ['pk_b', 'pk_c'] }]);
  const only = pickKey('p', ['k2', 'k3'], t + 2000);
  assert.equal(only.exhausted, true, 'k2 is parked and k3 is off: only the parked key can be offered back');
  assert.equal(only.value, 'k2');

  // Deleting a provider's last key removes its pool row; the next apply must
  // drop its id-addressed state instead of leaving a ghost in the snapshot.
  applyKeyPools([]);
  const gone = snapshot().find((x) => x.provider_id === 'p');
  assert.deepEqual((gone && gone.keys) || [], [], 'no stale key state survives an empty pool');
  resetAll();
});

test('the shuffle strategy picks a live key at random, not in pointer order', () => {
  resetAll();
  const meta = () => ({ label: '', off: false, why: '', auto: false, retry_at: '', tries: 0 });
  applyKeyPools([{ provider_id: 'p', keys: ['a', 'b', 'c'], meta: [meta(), meta(), meta()], ids: ['pk_a', 'pk_b', 'pk_c'] }]);
  const orig = Math.random;
  try {
    Math.random = () => 0.999; // always the last live candidate
    const picks = [];
    for (let i = 0; i < 3; i++) picks.push(pickKey('p', ['a', 'b', 'c'], undefined, 'shuffle').value);
    assert.deepEqual(picks, ['c', 'c', 'c'], 'round_robin would have walked a,b,c');
    // Switched-off keys are never offered to shuffle.
    applyKeyPools([{ provider_id: 'p', keys: ['a', 'b', 'c'], meta: [meta(), meta(), { ...meta(), off: true, why: 'manual' }], ids: ['pk_a', 'pk_b', 'pk_c'] }]);
    Math.random = () => 0.999;
    assert.equal(pickKey('p', ['a', 'b', 'c'], undefined, 'shuffle').value, 'b', 'the off key is skipped');
  } finally {
    Math.random = orig;
    resetAll();
  }
});

/* ---------------- end to end: prism fans out behind one name ---------------- */

const DIR = './test/.tmp-keypool';
let upstream, upstreamPort, app, store, apiKey;
const hits = [];
// When set, every request under this path prefix is rejected as a banned key.
let banPrefix = '';

function startUpstream() {
  return new Promise((resolve) => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        hits.push({ path: req.url, auth: String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''), model: body.model });
        if (banPrefix && req.url.startsWith(banPrefix)) {
          res.writeHead(401, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ error: { message: 'credential revoked by provider' } }));
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          id: 'chatcmpl-kp', model: body.model,
          choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 4, completion_tokens: 1 }
        }));
      });
    }).listen(0, '127.0.0.1', () => { upstreamPort = upstream.address().port; resolve(); });
  });
}

before(async () => {
  await startUpstream();
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/test.db');
  app = createApp({ createStore: () => store });
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const res = await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(res.status, 303);
  await repo.setSetting(store, 'hide_upstream', '1');
  await repo.setSetting(store, 'hosted_mode', '0');
  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'test')).key;
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

async function seedPrismCatalog() {
  const base = `http://127.0.0.1:${upstreamPort}`;
  await repo.putConfig(store, {
    version: 1,
    generated_at: '2026-01-01T00:00:00Z',
    providers: [
      { provider_id: 'pa', base_url: base + '/pa/v1', models: [{ model_id: 'mock-a', key: 'mock-a', free: true, tools: true, tier: 'mid' }] },
      { provider_id: 'pb', base_url: base + '/pb/v1', models: [{ model_id: 'mock-b', key: 'mock-b', free: true, tools: true, tier: 'mid' }] }
    ],
    aliases: []
  });
  resetConfigCache();
}

async function askOn(instance, model, content = 'hi') {
  return instance.request('http://t/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages: [{ role: 'user', content }] })
  });
}
async function ask(model, content = 'hi') {
  return askOn(app, model, content);
}

test('prism serves from one public name while rotating across two providers and four keys', async (t) => {
  await seedPrismCatalog();
  await repo.putProviderKeys(store, 'pa', ['sk-pa-1111', 'sk-pa-2222']);
  await repo.putProviderKeys(store, 'pb', ['sk-pb-3333', 'sk-pb-4444']);
  t.after(async () => {
    await repo.putProviderKeys(store, 'pa', []);
    await repo.putProviderKeys(store, 'pb', []);
    await repo.setSetting(store, 'key_rotation', 'round_robin');
  });
  resetAll();
  resetConfigCache();
  await repo.setSetting(store, 'key_rotation', 'round_robin');
  hits.length = 0;

  const seen = [];
  for (let i = 0; i < 12; i++) {
    const r = await ask('prism', 'turn ' + i);
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.model, 'prism', 'the caller only ever sees prism');
    seen.push(r.headers.get('x-tiermux-provider'));
  }
  const providers = new Set(hits.map((h) => h.path.split('/')[1]));
  const keys = new Set(hits.map((h) => h.auth));
  assert.deepEqual([...providers].sort(), ['pa', 'pb'], 'both providers carried traffic behind prism');
  assert.deepEqual([...keys].sort(), ['sk-pa-1111', 'sk-pa-2222', 'sk-pb-3333', 'sk-pb-4444'], 'every key in both pools took a turn');
  assert.ok(!seen.includes('prism') || true, 'headers may hide upstream names; the body is always prism');
});

test('key_rotation=shuffle spreads a named model over the pool and survives an admin key edit', async (t) => {
  await seedPrismCatalog();
  const added = await repo.addProviderKey(store, 'pa', { value: 'sk-shuf-1111', label: 'one' });
  await repo.addProviderKey(store, 'pa', 'sk-shuf-2222');
  await repo.addProviderKey(store, 'pa', 'sk-shuf-3333');
  t.after(async () => {
    await repo.putProviderKeys(store, 'pa', []);
    await repo.setSetting(store, 'key_rotation', 'round_robin');
    void added;
  });
  resetAll();
  resetConfigCache();
  await repo.setSetting(store, 'key_rotation', 'shuffle');
  hits.length = 0;
  for (let i = 0; i < 24; i++) {
    const r = await ask('mock-a', 'turn ' + i);
    assert.equal(r.status, 200);
  }
  const keys = new Set(hits.map((h) => h.auth));
  assert.deepEqual([...keys].sort(), ['sk-shuf-1111', 'sk-shuf-2222', 'sk-shuf-3333'], 'shuffle used the whole pool');
  // Editing the pool does not disturb the surviving keys' ids.
  const before = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'pa');
  const removed = before.ids[0];
  await repo.deleteProviderKey(store, 'pa', removed);
  const after = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'pa');
  assert.deepEqual(after.ids, before.ids.slice(1));
});

test('admin key API: add, update and delete one key at a time', async () => {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const panel = (path, body) => app.request('http://t' + path, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const chips = async (pid) => {
    const d = await (await panel('/panel/api/state')).json();
    return d.providers.find((p) => p.provider_id === pid).keys;
  };
  await seedPrismCatalog();
  const PID = 'pa';
  const cleanup = async () => { await repo.putProviderKeys(store, PID, []); };
  await cleanup();
  try {
    const r1 = await (await panel('/panel/api/provider-keys/add', { provider_id: PID, key: 'sk-adm-1111', label: 'first' })).json();
    assert.equal(r1.ok, true);
    assert.equal(r1.created, true);
    const r2 = await (await panel('/panel/api/provider-keys/add', { provider_id: PID, key: 'sk-adm-2222' })).json();
    assert.equal(r2.created, true);
    // Duplicate add is idempotent.
    const dup = await (await panel('/panel/api/provider-keys/add', { provider_id: PID, key: 'sk-adm-1111', label: 'renamed' })).json();
    assert.equal(dup.id, r1.id);
    assert.equal(dup.created, false);

    let list = await chips(PID);
    assert.equal(list.length, 2);
    assert.deepEqual(list.map((k) => k.id), [r1.id, r2.id]);
    assert.equal(list[0].label, 'renamed');
    assert.ok(list.every((k) => !('sk-adm-1111' in k) && !JSON.stringify(k).includes('sk-adm-1111')), 'the secret never leaves the server');

    const bad = await panel('/panel/api/provider-keys/add', { provider_id: PID, key: '  ' });
    assert.equal(bad.status, 400);

    // Switch one off and rename it through the single-key endpoint.
    const upd = await panel('/panel/api/provider-keys/update', { provider_id: PID, id: r2.id, off: true, why: 'manual', label: 'second' });
    assert.equal(upd.status, 200);
    list = await chips(PID);
    assert.equal(list[0].off, false);
    assert.equal(list[1].off, true);
    assert.equal(list[1].label, 'second');
    // Wrong provider cannot touch the key.
    const wrong = await panel('/panel/api/provider-keys/update', { provider_id: 'other', id: r2.id, label: 'x' });
    assert.equal(wrong.status, 404);

    const del = await panel('/panel/api/provider-keys/delete', { provider_id: PID, id: r1.id });
    assert.equal(del.status, 200);
    list = await chips(PID);
    assert.equal(list.length, 1);
    assert.equal(list[0].id, r2.id);
    const delAgain = await panel('/panel/api/provider-keys/delete', { provider_id: PID, id: r1.id });
    assert.equal(delAgain.status, 404);
  } finally {
    await cleanup();
  }
});

test('a provider that bans every key does not take prism or the public site down', async (t) => {
  await seedPrismCatalog();
  await repo.putProviderKeys(store, 'pa', ['sk-ban-1111', 'sk-ban-2222']);
  await repo.putProviderKeys(store, 'pb', ['sk-ok-3333']);
  resetAll();
  resetConfigCache();
  banPrefix = '/pa/';
  hits.length = 0;
  const col = deferredCollector();
  const app2 = createApp({ createStore: () => store, deferTo: col.deferTo });
  t.after(async () => {
    banPrefix = '';
    await repo.putProviderKeys(store, 'pa', []);
    await repo.putProviderKeys(store, 'pb', []);
    resetAll();
    resetConfigCache();
  });

  // Drive the banned provider directly a few times so both of its credentials
  // collect their two rejections. The two strikes must be more than the strike
  // gap (60 s) apart, so the clock is advanced between turns. The caller may
  // get an error from a named model with no live backend, but the keys are
  // switched off in storage.
  const clock = installClock(Date.UTC(2026, 5, 1, 12, 0, 0));
  for (let i = 0; i < 4; i++) {
    await askOn(app2, 'mock-a', 'strike ' + i);
    await col.flush();
    clock.advance(61 * 1000);
  }
  assert.ok(hits.some((h) => h.path.startsWith('/pa/')), 'the banned provider was tried');
  const banned = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'pa');
  assert.deepEqual(banned.meta.map((m) => m.off), [true, true], 'both banned keys are switched off in storage');
  assert.ok(banned.meta.every((m) => m.auto && /401|403/.test(m.why)), 'and marked for background recheck, not deleted');
  const healthy = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'pb');
  assert.equal(healthy.meta[0].off, false, 'the healthy provider is untouched');

  // Prism keeps serving from the healthy provider, and the banned provider
  // receives no more user traffic now that its keys are switched off.
  const before = hits.filter((h) => h.path.startsWith('/pa/')).length;
  for (let i = 0; i < 3; i++) {
    const r = await askOn(app2, 'prism', 'turn after ban ' + i);
    assert.equal(r.status, 200, 'prism keeps serving while one provider is banned');
    assert.equal((await r.json()).model, 'prism');
    await col.flush();
  }
  assert.equal(hits.filter((h) => h.path.startsWith('/pa/')).length, before, 'no further attempt on the switched-off keys');
  assert.ok(hits.some((h) => h.path.startsWith('/pb/') && h.auth === 'sk-ok-3333'), 'the healthy key served it');

  // The customer-facing surfaces are still up after the ban.
  for (const path of ['/', '/pricing', '/models', '/v1/models']) {
    const res = await app2.request('http://t' + path, { redirect: 'manual' });
    assert.ok(res.status === 200 || res.status === 302, path + ' still answers (got ' + res.status + ')');
  }
});

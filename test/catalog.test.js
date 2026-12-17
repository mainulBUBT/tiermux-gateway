// The catalog this gateway owns: it starts EMPTY and every row in it was added
// by the operator, from the panel, and lives in this deployment's database.
//
// A provider directory (43 services, hundreds of models) is a separate product;
// it is not bundled here. What these tests guard is that a fresh install comes
// up with an empty, valid catalog rather than a broken one -- and that the two
// halves that could silently drift, the stored rows and what the panel is
// handed, agree with each other exactly.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache, seedConfig, loadConfig } from '../src/config.js';
import { issueApiKey } from '../src/auth.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-catalog';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

let app, store, apiKey, cookie;

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/catalog.db');
  app = createApp({ createStore: () => store });

  // A fresh install with nothing stored yet: this is what every install
  // starts from.
  resetConfigCache();

  const install = await app.request('http://t/panel/install', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  assert.equal(install.status, 303);
  // These tests are about the catalog listing itself; the hidden mode (a
  // reseller's default) is covered by its own test in gateway.test.js.
  await (await import('../src/store/repo.js')).setSetting(store, 'hide_upstream', '0');
  apiKey = (await issueApiKey(store, 'test')).key;

  const login = await app.request('http://t/panel/login', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  assert.equal(login.status, 303);
  const cookies = typeof login.headers.getSetCookie === 'function'
    ? login.headers.getSetCookie() : [login.headers.get('set-cookie')];
  cookie = cookies.map((c) => c.split(';')[0]).join('; ');
});

after(() => {
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

test('the catalog has no remote: the old TIERMUX_CONFIG_URL variable changes nothing', async () => {
  // The variable used to point an install at a control plane that replaced
  // its catalog every few minutes. A deployment that still sets it must not
  // see a single request leave, nor its stored catalog move.
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = function () { calls++; return realFetch.apply(this, arguments); };
  process.env.TIERMUX_CONFIG_URL = 'http://127.0.0.1:1/';
  try {
    const cfg = await loadConfig(store, { force: true });
    assert.equal(calls, 0, 'nothing is fetched, whatever the variable says');
    assert.equal(cfg.version, 1, 'the stored catalog is the one this install seeded');
    assert.equal((await repo.getConfig(store)).version, 1, 'and it is still the one in storage');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.TIERMUX_CONFIG_URL;
  }
});

test('a fresh install starts from an empty catalog, with no outbound request', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = function () {
    calls++;
    return realFetch.apply(this, arguments);
  };
  let body;
  try {
    const res = await app.request('http://t/v1/models', { headers: { authorization: 'Bearer ' + apiKey } });
    assert.equal(res.status, 200);
    body = await res.json();
  } finally {
    globalThis.fetch = realFetch;
  }

  assert.equal(calls, 0, 'the catalog came from the database, not the network');
  assert.ok(body.data.some((m) => m.id === 'prism'), 'prism is always listed');
  const stored = await repo.getConfig(store);
  assert.ok(stored, 'the catalog was written into this install');
  assert.equal(stored.providers.length, 0, 'nothing is bundled: the operator adds what they subscribe to');
});

test('the seed is exactly what an empty catalog looks like', () => {
  const seeded = seedConfig();
  assert.equal(seeded.providers.length, 0);
  assert.equal(seeded.aliases.length, 0);
  assert.ok(seeded.version > 0, 'a seeded catalog still carries a version the panel can show');
});

// The whole file after this point works on a catalog the operator would have:
// one service, added from the panel, with a model list fetched from the
// endpoint itself. This is the only way rows exist in a gateway that ships
// nothing, so the tests that follow need one.
let added;
test('the first service is added from the panel', async () => {
  const admin = { cookie, 'content-type': 'application/json' };
  const res = await app.request('http://t/panel/api/custom-providers', {
    method: 'POST', headers: admin,
    body: JSON.stringify({
      provider_id: 'acme', display_name: 'Acme AI', base_url: 'https://api.acme.test/v1',
      tier: 'mid', models: ['acme-fast', 'acme-reasoner', 'acme-vision']
    })
  });
  assert.equal(res.status, 200);
  added = (await res.json()).provider_id;
  assert.equal(added, 'acme');
  // Nothing serves without a credential, and the public pages say so. The rest
  // of this file describes a service an operator actually added and can call.
  await repo.putProviderKeys(store, added, ['sk-test-seeded']);

  const state = await (await app.request('http://t/panel/api/state', { headers: { cookie } })).json();
  const row = state.providers.find((p) => p.provider_id === 'acme');
  assert.ok(row, 'the panel lists it');
  assert.equal(row.models.length, 3);
  assert.equal(state.custom_providers.length, 1);
});

test('the panel is handed every provider and every model, untruncated', async () => {
  // A service carrying more models than the panel used to cap at, so the
  // assertion means something beyond this file's own three.
  const admin = { cookie, 'content-type': 'application/json' };
  const many = Array.from({ length: 30 }, (_, i) => 'model-' + i);
  const res = await app.request('http://t/panel/api/custom-providers', {
    method: 'POST', headers: admin,
    body: JSON.stringify({ provider_id: 'bulk', display_name: 'Bulk', base_url: 'https://bulk.acme.test/v1', models: many })
  });
  assert.equal(res.status, 200);
  // A service with no credential cannot answer, and is not listed on the public
  // page: give this one a key so the thirty models below are on it.
  await repo.putProviderKeys(store, 'bulk', ['sk-bulk-test']);

  const state = await (await app.request('http://t/panel/api/state', { headers: { cookie } })).json();
  // There is no catalog source and no remote switch any more, so the panel is
  // told about neither: nothing for the UI to explain, nothing to go stale on.
  assert.ok(!('catalog_source' in state.settings) && !('service_enabled' in state), 'the panel carries no catalog-source or kill-switch field');

  const stored = await repo.getConfig(store);
  const perProvider = new Map(stored.providers.map((p) => [p.provider_id, p.models.length]));
  const panelOf = new Map(state.providers.map((p) => [p.provider_id, p.models.length]));
  for (const id of ['acme', 'bulk']) {
    // A custom row is not part of the stored catalog (see withCustomProviders),
    // so what is asserted is that nothing along the way truncates or renames.
    const want = id === 'acme' ? 3 : 30;
    assert.equal(panelOf.get(id), want, id + ' lost models on the way to the panel');
  }
  for (const p of state.providers) {
    assert.equal(p.models.length, p.model_count);
    if (perProvider.has(p.provider_id)) assert.equal(p.models.length, perProvider.get(p.provider_id));
  }
  // `config.model_count` counts the stored catalog alone, which is empty here;
  // the rows a buyer reads are the merged ones.
  assert.equal(state.config.model_count, 0);
});

test('a model can be added to a service from the panel, free or paid', async () => {
  const admin = { cookie, 'content-type': 'application/json' };
  const state = await (await app.request('http://t/panel/api/state', { headers: { cookie } })).json();
  const target = state.providers.find((p) => p.provider_id === 'acme');
  // Discovery hides a service it cannot reach, so give this one a credential
  // and the added model is listed like any other.
  await repo.putProviderKeys(store, target.provider_id, ['sk-test-added']);

  const saved = await app.request('http://t/panel/api/models/custom', {
    method: 'POST', headers: admin,
    body: JSON.stringify({
      provider_id: target.provider_id, model_id: 'acme-reasoner-2', display_name: 'Acme Reasoner 2',
      tier: 'strong', context_window: 128000, free: false,
      input_price: 0.5, output_price: 1.5, tools: true, reasoning: true
    })
  });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).is_new, true);

  const after = await (await app.request('http://t/panel/api/state', { headers: { cookie } })).json();
  const row = after.providers
    .find((p) => p.provider_id === target.provider_id).models
    .find((m) => m.model_id === 'acme-reasoner-2');
  assert.ok(row, 'the model is on the service');
  assert.equal(row.custom, true);
  assert.equal(row.free, false, 'a paid model is not priced as free');
  assert.equal(row.input_price, 0.5);
  assert.equal(row.context_window, 128000);
  assert.equal(after.custom_models.length, 1);

  // It is served and listed like a catalog row.
  const listed = await (await app.request('http://t/v1/models', { headers: { authorization: 'Bearer ' + apiKey } })).json();
  assert.ok(listed.data.some((m) => m.id === 'acme-reasoner-2'), 'the added model reaches the model list');

  // Editing it in place updates rather than duplicating.
  const edited = await app.request('http://t/panel/api/models/custom', {
    method: 'POST', headers: admin,
    body: JSON.stringify({ provider_id: target.provider_id, model_id: 'acme-reasoner-2', tier: 'frontier', free: true })
  });
  assert.equal((await edited.json()).is_new, false);
  const editedState = await (await app.request('http://t/panel/api/state', { headers: { cookie } })).json();
  const editedRow = editedState.providers
    .find((p) => p.provider_id === target.provider_id).models
    .filter((m) => m.model_id === 'acme-reasoner-2');
  assert.equal(editedRow.length, 1, 'one row, not two');
  assert.equal(editedRow[0].free, true);

  const del = await app.request('http://t/panel/api/models/custom/delete', {
    method: 'POST', headers: admin,
    body: JSON.stringify({ provider_id: target.provider_id, model_id: 'acme-reasoner-2' })
  });
  assert.equal(del.status, 200);
  const gone = await (await app.request('http://t/panel/api/state', { headers: { cookie } })).json();
  assert.ok(!gone.providers.find((p) => p.provider_id === target.provider_id).models
    .some((m) => m.model_id === 'acme-reasoner-2'));
});

test('the public models page leads with prism, so the first thing to try is visible', async () => {
  const res = await app.request('http://t/models', { headers: { accept: 'text/html,application/xhtml+xml' } });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('data-copy="prism"'), 'prism is offered before any catalog row');
  assert.match(html, /the gateway picks/);
});

test('the models page lists every model once, with context and price', async () => {
  // One path, two answers: a browser asks for HTML, an SDK for JSON. The page
  // is what a buyer reads before signing up, with no key.
  const res = await app.request('http://t/models', { headers: { accept: 'text/html,application/xhtml+xml' } });
  assert.equal(res.status, 200, 'a visitor reads it with no key');
  const html = await res.text();

  const rows = (html.match(/class="mrow"/g) || []).length;
  assert.ok(rows >= 33, 'the page shows every model the operator added, not an empty table');
  assert.ok(!/context of a service with no key/i.test(html));
  assert.ok(html.includes('data-copy="acme-reasoner"'), 'the model id is shown and copyable');
  assert.ok(/Context/.test(html) && /Price \/ 1M/.test(html) && /Providers/.test(html));
});
// Picking a row in "My models" from a service's own list is how a gateway
// that ships empty gets the providers a chain needs -- and it is the provider's
// list that is ticked, not a second form retyped into. So the tick has to
// create the row (a chain cannot name one the router cannot find), keep what
// the service itself said about the model, and never overwrite a row the
// operator already typed.
test('a model ticked in My models from a provider list becomes a row of that service', async () => {
  const admin = { cookie, 'content-type': 'application/json' };
  const panel = async (path, body, method) => app.request('http://t' + path, {
    method: method || (body ? 'POST' : 'GET'), headers: admin, body: body ? JSON.stringify(body) : undefined
  });
  const before = (await (await panel('/panel/api/state')).json()).providers.find((p) => p.provider_id === 'acme');
  const listed = before.models.find((m) => m.model_id === 'acme-vision');
  assert.ok(listed, 'the service lists it before anyone picks it');

  // What the listing said travels with the tick; the row is built from it.
  const picked = await panel('/panel/api/models/custom', {
    pick: true, provider_id: 'acme', model_ids: ['acme-vision'],
    models: { 'acme-vision': { free: false, tools: true, context_window: 200000, input_price: 0.4, output_price: 1.6 } }
  });
  assert.equal(picked.status, 200);
  assert.equal((await picked.json()).added, 1);

  const after = (await (await panel('/panel/api/state')).json()).providers.find((p) => p.provider_id === 'acme');
  const row = after.models.find((m) => m.model_id === 'acme-vision');
  assert.equal(row.custom, true, 'chosen in the panel, so it is one of yours');
  // `owned` is only ever set on a row nothing else carries; this one the
  // service lists itself (the panel reads it as a plain truthy flag).
  assert.ok(!row.owned, "the service lists it, so the row is not only a chain's");
  assert.equal(row.key, 'acmevision', 'the router key, so it groups with other spellings of the same model');
  assert.equal(row.free, false);
  assert.equal(row.tools, true);
  assert.equal(row.context_window, 200000);
  assert.equal(row.input_price, 0.4);
  assert.equal(row.tier, 'mid', "the service's band until someone says otherwise");

  // A second tick is a no-op: the row is already this install's.
  assert.equal((await (await panel('/panel/api/models/custom', { pick: true, provider_id: 'acme', model_ids: ['acme-vision'] })).json()).added, 0);

  // An edit made on the Models tab is not undone by the picker ticking the
  // same row again.
  await panel('/panel/api/models/custom', { provider_id: 'acme', model_id: 'acme-vision', display_name: 'Vision, edited', free: true });
  await panel('/panel/api/models/custom', { pick: true, provider_id: 'acme', model_ids: ['acme-vision'] });
  const kept = (await (await panel('/panel/api/state')).json()).providers.find((p) => p.provider_id === 'acme')
    .models.find((m) => m.model_id === 'acme-vision');
  assert.equal(kept.display_name, 'Vision, edited');
  assert.equal(kept.free, true);

  // A service that does not exist is refused the same way a form save is.
  const nope = await panel('/panel/api/models/custom', { pick: true, provider_id: 'ghost', model_ids: ['x'] });
  assert.equal(nope.status, 400);
});

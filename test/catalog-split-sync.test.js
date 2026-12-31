// The catalog comes in two documents now: /providers lists the services and
// /models lists the model rows with their provider_id. Sync reads both, keeps
// every published service (even one that currently carries no model), and
// stores them as the routing config. Models can be switched on and off in a
// batch, per service, from the Models tab.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp, syncCatalog } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-catalog-split';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

let app, store, cookie;

const PROVIDERS = [
  { provider_id: 'alpha', display_name: 'Alpha', base_url: 'http://alpha.test/v1', keyless: true, enabled: true, model_count: 2 },
  { provider_id: 'beta', display_name: 'Beta', base_url: 'http://beta.test/v1', keyless: false, enabled: true, model_count: 0 },
  { provider_id: 'gone', display_name: 'Gone', base_url: 'http://gone.test/v1', keyless: false, enabled: false, model_count: 1 }
];

const MODELS = [
  { provider_id: 'alpha', model_id: 'm-1', display_name: 'M1', enabled: true, context_window: 8192,
    capabilities: { tools: true, vision: false, reasoning: false }, tags: ['small'], limits: { rpm: 10, rpd: 100 },
    pricing: { free: false, input: 0.1, output: 0.2 }, recommended: false },
  { provider_id: 'alpha', model_id: 'm-2', display_name: 'M2', enabled: true, context_window: 4096,
    capabilities: { tools: false, vision: false, reasoning: false }, tags: ['mid'],
    pricing: { free: true, input: null, output: null }, recommended: false },
  { provider_id: 'gone', model_id: 'm-x', display_name: 'MX', enabled: true,
    capabilities: {}, pricing: { free: true, input: null, output: null }, recommended: false }
];

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/split.db');
  app = createApp({ createStore: () => store });
  resetConfigCache();

  const install = await app.request('http://t/panel/install', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  assert.equal(install.status, 303);
  const login = await app.request('http://t/panel/login', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  const cookies = typeof login.headers.getSetCookie === 'function'
    ? login.headers.getSetCookie() : [login.headers.get('set-cookie')];
  cookie = cookies.map((c) => c.split(';')[0]).join('; ');
});

after(() => {
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

async function panel(path, init = {}) {
  const res = await app.request('http://t' + path, {
    method: init.method || 'GET',
    headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), cookie },
    ...(init.body ? { body: JSON.stringify(init.body) } : {})
  });
  let json = null;
  try { json = await res.json(); } catch (_) {}
  return { status: res.status, json };
}

test('sync reads /providers and /models, keeps every published service', async () => {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    if (req.url === '/providers') return res.end(JSON.stringify({ providers: PROVIDERS }));
    if (req.url === '/models') return res.end(JSON.stringify({ models: MODELS }));
    res.writeHead(404); res.end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const result = await syncCatalog(store, base + '/providers');
    assert.equal(result.providers, 2, 'alpha and beta are published; the disabled one is not');
    assert.equal(result.models, 2, 'alpha carries two models, beta none');

    const cfg = await repo.getConfig(store);
    const ids = cfg.providers.map((p) => p.provider_id);
    assert.deepEqual(ids, ['alpha', 'beta'], 'a service with no models is kept, not dropped');
    const alpha = cfg.providers.find((p) => p.provider_id === 'alpha');
    assert.deepEqual(alpha.models.map((m) => m.model_id), ['m-1', 'm-2'], 'models are attached by provider_id');
    assert.equal(alpha.models[0].free, false);
    assert.equal(alpha.models[1].free, true, 'free with no price stays free');
    assert.deepEqual(alpha.models[0].tags, ['small']);
  } finally {
    server.close();
  }
});

test('models can be switched on and off as a batch, per service', async () => {
  const off = await panel('/panel/api/models/toggle-batch', {
    method: 'POST', body: { pairs: [['alpha', 'm-1'], ['alpha', 'm-2']], on: false }
  });
  assert.equal(off.status, 200);
  assert.equal(off.json.changed, 2);

  let state = await panel('/panel/api/state');
  let alpha = state.json.providers.find((p) => p.provider_id === 'alpha');
  assert.equal(alpha.models.filter((m) => m.enabled).length, 0, 'both models are off');

  const again = await panel('/panel/api/models/toggle-batch', {
    method: 'POST', body: { pairs: [['alpha', 'm-1']], on: false }
  });
  assert.equal(again.json.changed, 0, 'a model already off counts no change');

  const on = await panel('/panel/api/models/toggle-batch', {
    method: 'POST', body: { pairs: [['alpha', 'm-1']], on: true }
  });
  assert.equal(on.json.changed, 1);
  state = await panel('/panel/api/state');
  alpha = state.json.providers.find((p) => p.provider_id === 'alpha');
  assert.equal(alpha.models.find((m) => m.model_id === 'm-1').enabled, true);
  assert.equal(alpha.models.find((m) => m.model_id === 'm-2').enabled, false);
});

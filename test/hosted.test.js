// The hosted surface: one public model, hard plan gates, no upstream detail,
// and the band mapping an operator uses to classify an aggregator's catalog.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { migrate } from '../src/store/migrate.js';
import { resetConfigCache, normalizeModelKey } from '../src/config.js';
import { issueApiKey } from '../src/auth.js';
import { accessSettings } from '../src/plans.js';
import { effectiveBand, parseBandRules, parseQualityMap } from '../src/bands.js';
import { buildIndex, rankAuto, resolve, resetPointers } from '../src/router.js';
import { resetState } from '../src/state.js';
import * as repo from '../src/store/repo.js';
import { resetAll } from './helpers.js';

const DIR = './test/.tmp-hosted';
const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

const SENTINELS = ['SECRET_UPSTREAM_A', 'SECRET_UPSTREAM_MODEL_X', 'SECRET_UPSTREAM_MODEL_M', 'SECRET_UPSTREAM_MODEL_S'];

let upstream, port, app, store, adminCookie;
let mode = 'ok';
const hits = [];

function startUpstream() {
  return new Promise((resolve) => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (d) => { raw += d; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch (_) {}
        hits.push({ url: req.url, model: body.model });
        if (req.url.startsWith('/fail/')) { res.writeHead(500); return res.end('{"error":"boom"}'); }
        if (mode === '429') { res.writeHead(429, { 'retry-after': '60' }); return res.end('{"error":"slow down"}'); }
        if (mode === '500') { res.writeHead(500); return res.end('{"error":"boom"}'); }
        if (mode === 'reject') {
          res.writeHead(400, { 'content-type': 'application/json' });
          return res.end('{"error":{"message":"SECRET_UPSTREAM_A says this request is malformed"}}');
        }
        if (req.url.endsWith('/embeddings')) {
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ object: 'list', model: body.model, data: [{ object: 'embedding', index: 0, embedding: [0.1] }], usage: { prompt_tokens: 3, total_tokens: 3 } }));
        }
        if (body.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: {"model":"' + body.model + '","choices":[{"delta":{"content":"po"}}]}\n\n');
          res.write('data: {"model":"' + body.model + '","choices":[{"delta":{"content":"ng"}}],"usage":{"prompt_tokens":4,"completion_tokens":2}}\n\n');
          res.write('data: {"model":"' + body.model + '","choices":[{"delta":{},"finish_reason":"stop"}]}\n\n');
          res.write('data: [DONE]\n\n');
          return res.end();
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          id: 'chatcmpl-mock', model: body.model,
          choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 4, completion_tokens: 1 }
        }));
      });
    }).listen(0, '127.0.0.1', () => { port = upstream.address().port; resolve(); });
  });
}

const base = () => 'http://127.0.0.1:' + port + '/v1';
const P = (provider_id, models, extra = {}) => ({ provider_id, base_url: base(), keyless: true, models, ...extra });
const M = (model_id, band, extra = {}) => ({ model_id, key: normalizeModelKey(model_id), free: true, tools: true, vision: true, tags: [band], context_window: 128000, ...extra });

function defaultProviders() {
  return [
    P('SECRET_UPSTREAM_A', [
      M('SECRET_UPSTREAM_MODEL_X', 'strong'),
      M('SECRET_UPSTREAM_MODEL_M', 'mid'),
      M('SECRET_UPSTREAM_MODEL_S', 'small')
    ])
  ];
}

async function seedCatalog(providers = defaultProviders(), aliases = []) {
  await repo.putConfig(store, { version: 1, generated_at: '2026-01-01T00:00:00Z', providers, aliases });
  resetConfigCache();
}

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

let customerSeq = 0;
async function newCustomer() {
  const email = 'c' + (++customerSeq) + '@example.com';
  const res = await app.request('http://t/signup', {
    method: 'POST', headers: FORM,
    body: new URLSearchParams({ email, password: 'password123', name: 'C' })
  });
  assert.equal(res.status, 303);
  const key = cookieValue(setCookies(res), 'tmxg_flash');
  const user = await repo.getUserByEmail(store, email);
  return { key, user, email };
}

const auth = (key) => ({ authorization: 'Bearer ' + key, 'content-type': 'application/json' });
const post = (path, body, key) => app.request('http://t' + path, { method: 'POST', headers: auth(key), body: JSON.stringify(body) });

before(async () => {
  await startUpstream();
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/hosted.db');
  await migrate(store);
  app = createApp({ createStore: () => store });

  const install = await app.request('http://t/panel/install', {
    method: 'POST', headers: FORM, body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });
  assert.equal(install.status, 303);
  adminCookie = 'tmxg_session=' + cookieValue(setCookies(install), 'tmxg_session');
  await seedCatalog();
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

beforeEach(async () => {
  mode = 'ok';
  hits.length = 0;
  resetAll();
  // Each test starts from the same switches.
  for (const [k, v] of Object.entries({ hosted_mode: '1', public_signup: '1', hide_upstream: '0', public_model_aliases: '0', own_models_only: '0' })) {
    await repo.setSetting(store, k, v);
  }
  await seedCatalog();
});

/* ---------------- discovery ---------------- */

test('hosted discovery is exactly prism on every surface, for every credential', async () => {
  const customer = await newCustomer();
  const operator = (await issueApiKey(store, 'op')).key;
  const headers = [null, { authorization: 'Bearer bad' }, { authorization: 'Bearer ' + customer.key }, { authorization: 'Bearer ' + operator }];

  for (const h of headers) {
    const res = await app.request('http://t/v1/models', h ? { headers: h } : undefined);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.length, 1, 'one model, whoever asks');
    assert.deepEqual(body.data[0], { id: 'prism', object: 'model', created: 0, owned_by: 'tiermux-gateway' });
    assert.equal(body.models.length, 1);
    assert.equal(body.models[0].slug, 'prism');
    const text = JSON.stringify(body);
    for (const s of SENTINELS) assert.ok(!text.includes(s));
    assert.ok(!text.includes('"tier"') && !text.includes('model_key') && !text.includes('pricing'));
  }

  // /models with no /v1 is the same JSON.
  const json = await (await app.request('http://t/models', { headers: { accept: 'application/json' } })).json();
  assert.equal(json.data.length, 1);
  assert.equal(json.data[0].id, 'prism');

  const gem = await (await app.request('http://t/v1beta/models', { headers: { authorization: 'Bearer ' + customer.key } })).json();
  assert.equal(gem.models.length, 1);
  assert.match(JSON.stringify(gem.models[0]), /prism/);

  const page = await (await app.request('http://t/models', { headers: { accept: 'text/html' } })).text();
  assert.match(page, /prism/);
  for (const s of SENTINELS) assert.ok(!page.includes(s), 'the HTML names no upstream');
});

test('legacy discovery is unchanged when hosted mode is off', async () => {
  await repo.setSetting(store, 'hosted_mode', '0');
  const body = await (await app.request('http://t/v1/models')).json();
  assert.ok(body.data.some((m) => m.id === 'SECRET_UPSTREAM_MODEL_M'), 'the catalog is listed as before');
  assert.ok(body.data.some((m) => m.id === 'prism'));
});

/* ---------------- model names and leaks ---------------- */

test('a customer may only name prism, and every refusal is the same 404', async () => {
  const customer = await newCustomer();
  const bodies = [];
  for (const name of ['SECRET_UPSTREAM_MODEL_M', 'prism:strong', 'some-unknown-model']) {
    const res = await post('/v1/chat/completions', { model: name, messages: [{ role: 'user', content: 'hi' }] }, customer.key);
    assert.equal(res.status, 404, name);
    bodies.push(await res.text());
  }
  assert.equal(new Set(bodies).size, 1, 'the three refusals are byte-identical');
  assert.match(bodies[0], /model not found/);
  assert.equal(hits.length, 0, 'nothing reached an upstream');
});

test('the profile spellings open only when the operator publishes them', async () => {
  const customer = await newCustomer();
  const before = await post('/v1/chat/completions', { model: 'prism:coding', messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  assert.equal(before.status, 404);

  await repo.setSetting(store, 'public_model_aliases', '1');
  const res = await post('/v1/chat/completions', { model: 'prism:coding', messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).model, 'prism');
});

test('every surface rewrites the model to prism and leaks no upstream detail', async () => {
  const customer = await newCustomer();
  const forbidden = ['x-tiermux-provider', 'x-tiermux-model', 'x-tiermux-route', 'x-tiermux-tier',
    'x-tiermux-attempt', 'x-tiermux-sticky', 'x-tiermux-profile', 'x-tiermux-cost-usd', 'x-tiermux-list-cost-usd'];
  const clean = (res, text) => {
    for (const h of forbidden) assert.equal(res.headers.get(h), null, h);
    for (const s of SENTINELS) assert.ok(!text.includes(s), 'leaked ' + s);
  };

  const chat = await post('/v1/chat/completions', { model: 'prism', messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  assert.equal(chat.status, 200);
  const chatText = await chat.text();
  assert.equal(JSON.parse(chatText).model, 'prism');
  assert.ok(chat.headers.get('x-tiermux-prompt-tokens'));
  clean(chat, chatText);

  const stream = await post('/v1/chat/completions', { model: 'prism', stream: true, messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  clean(stream, await stream.text());

  const msg = await post('/v1/messages', { model: 'prism', max_tokens: 32, messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  const msgText = await msg.text();
  assert.equal(JSON.parse(msgText).model, 'prism');
  clean(msg, msgText);

  const msgStream = await post('/v1/messages', { model: 'prism', max_tokens: 32, stream: true, messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  clean(msgStream, await msgStream.text());

  const resp = await post('/v1/responses', { model: 'prism', input: 'hi' }, customer.key);
  const respText = await resp.text();
  assert.equal(JSON.parse(respText).model, 'prism');
  clean(resp, respText);

  const emb = await post('/v1/embeddings', { model: 'prism', input: 'hi' }, customer.key);
  const embText = await emb.text();
  assert.equal(JSON.parse(embText).model, 'prism');
  clean(emb, embText);

  const gem = await post('/v1beta/models/prism:generateContent', { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] }, customer.key);
  const gemText = await gem.text();
  assert.equal(JSON.parse(gemText).modelVersion, 'prism');
  clean(gem, gemText);
});

test('hosted failures are generic, while the operator keeps the diagnosis', async () => {
  const customer = await newCustomer();
  const operator = (await issueApiKey(store, 'op')).key;

  mode = '500';
  const customerRes = await post('/v1/chat/completions', { model: 'prism', messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  assert.equal(customerRes.status, 502);
  const customerText = await customerRes.text();
  for (const s of SENTINELS) assert.ok(!customerText.includes(s));
  assert.ok(!/tried \d+ provider/.test(customerText), 'no attempt list for a customer');

  const operatorRes = await post('/v1/chat/completions', { model: 'prism', messages: [{ role: 'user', content: 'hi' }] }, operator);
  assert.equal(operatorRes.status, 502);
  const operatorText = await operatorRes.text();
  assert.match(operatorText, /SECRET_UPSTREAM_A/, 'the operator is told which service failed');
});

test('an upstream 4xx body is relayed to the operator but not to a customer', async () => {
  const customer = await newCustomer();
  const operator = (await issueApiKey(store, 'op')).key;
  // An upstream that rejects the caller, naming itself.
  mode = 'reject';

  const op = await post('/v1/chat/completions', { model: 'prism', messages: [{ role: 'user', content: 'hi' }] }, operator);
  assert.equal(op.status, 400);
  assert.match(await op.text(), /SECRET_UPSTREAM_A/, 'the operator sees the upstream wording');

  const cu = await post('/v1/chat/completions', { model: 'prism', messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  assert.equal(cu.status, 400);
  const cuText = await cu.text();
  assert.ok(!cuText.includes('SECRET_UPSTREAM_A'));
  assert.match(cuText, /could not fulfil/);
});

/* ---------------- plan bands ---------------- */

test('Free never reaches a strong model; Pro and the operator do', async () => {
  const customer = await newCustomer();
  const operator = (await issueApiKey(store, 'op')).key;
  await seedCatalog([P('SECRET_UPSTREAM_A', [M('SECRET_UPSTREAM_MODEL_X', 'strong')])]);

  const free = await post('/v1/chat/completions', { model: 'prism', reasoning_effort: 'high', messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  assert.equal(free.status, 404, 'no allowed band has a candidate');
  assert.equal(hits.length, 0, 'the strong upstream was never called');

  await repo.updateUserPlan(store, customer.user.id, 'pro', new Date(Date.now() + 86400000).toISOString());
  const pro = await post('/v1/chat/completions', { model: 'prism', reasoning_effort: 'high', messages: [{ role: 'user', content: 'hi' }] }, customer.key);
  assert.equal(pro.status, 200);

  hits.length = 0;
  const op = await post('/v1/chat/completions', { model: 'prism', reasoning_effort: 'high', messages: [{ role: 'user', content: 'hi' }] }, operator);
  assert.equal(op.status, 200);
});

test('Free traffic lands only on small/mid over many requests', async () => {
  const customer = await newCustomer();
  for (let i = 0; i < 20; i++) {
    const res = await post('/v1/chat/completions', { model: 'prism', messages: [{ role: 'user', content: 'hi ' + i }] }, customer.key);
    assert.equal(res.status, 200, 'request ' + i);
  }
  assert.equal(hits.length, 20);
  assert.ok(hits.every((h) => h.model !== 'SECRET_UPSTREAM_MODEL_X'), 'never the strong model');
});

test('invalid band settings fall back to the conservative defaults', () => {
  assert.deepEqual(accessSettings({ free_bands: 'strong,frontier' }).freeBandList, ['mid', 'small']);
  assert.deepEqual(accessSettings({ free_bands: 'garbage' }).freeBandList, ['mid', 'small']);
  assert.deepEqual(accessSettings({ free_bands: '' }).freeBandList, ['mid', 'small']);
  assert.deepEqual(accessSettings({ pro_bands: 'frontier' }).proBandList, ['frontier']);
  assert.deepEqual(accessSettings({}).freeBandList, ['mid', 'small']);
});

test('a sticky pin outside the allowed bands is ignored by resolve', async () => {
  await seedCatalog();
  const cfg = await repo.getConfig(store);
  const index = buildIndex(cfg);
  const out = resolve(index, 'prism', {
    providerKeys: new Map(),
    promptTokens: 100000,
    allowedBands: ['mid', 'small'],
    strictBands: true,
    sticky: { provider_id: 'SECRET_UPSTREAM_A', model_id: 'SECRET_UPSTREAM_MODEL_X' }
  });
  assert.equal(out.sticky, false);
  assert.ok(out.candidates.every((c) => c.model.model_id !== 'SECRET_UPSTREAM_MODEL_X'));
});

/* ---------------- band mapping ---------------- */

test('effective band precedence: manual > rule > quality > service > catalog', () => {
  const provider = { provider_id: 'acme', tier: 'mid' };
  const rules = parseBandRules([{ match: { provider: 'acme', model: 'claude-*' }, band: 'strong' }]);
  const quality = parseQualityMap({ minithing: 'small' });

  const manual = { model_id: 'other-1', key: 'other1', tags: ['frontier'], tier_source: 'manual' };
  assert.deepEqual(effectiveBand(manual, provider, rules, quality), { band: 'frontier', source: 'manual' });

  const ruled = { model_id: 'claude-opus-4', key: 'claudeopus4', tags: ['mid'], tier_source: 'service' };
  assert.deepEqual(effectiveBand(ruled, provider, rules, quality), { band: 'strong', source: 'rule' });

  const mapped = { model_id: 'Mini-Thing', key: 'minithing', tags: ['mid'], tier_source: 'service' };
  assert.deepEqual(effectiveBand(mapped, provider, rules, quality), { band: 'small', source: 'quality' });

  const service = { model_id: 'svc-1', key: 'svc1', tags: [], tier_source: 'service' };
  assert.deepEqual(effectiveBand(service, provider, rules, quality), { band: 'mid', source: 'service' });

  const catalog = { model_id: 'cat-1', key: 'cat1', tags: ['strong'], tier_source: 'catalog' };
  assert.deepEqual(effectiveBand(catalog, provider, rules, quality), { band: 'strong', source: 'catalog' });
});

test('malformed rules and maps are ignored without widening anything', () => {
  assert.deepEqual(parseBandRules('not json'), []);
  assert.deepEqual(parseBandRules({ band: 'strong' }), []);
  assert.deepEqual(parseQualityMap('{oops'), {});
  assert.deepEqual(parseQualityMap(['strong']), {});
  const model = { model_id: 'm', key: 'm', tags: ['small'], tier_source: 'catalog' };
  assert.deepEqual(effectiveBand(model, { provider_id: 'p' }, parseBandRules('['), parseQualityMap('x')), { band: 'small', source: 'catalog' });
});

test('the preview endpoint counts exactly what the mapping produces', async () => {
  const res = await app.request('http://t/panel/api/band-rules/preview', {
    method: 'POST', headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ band_rules: [{ match: { model: '*_MODEL_*' }, band: 'strong' }] })
  });
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.counts.strong, 3);
  assert.equal(out.models, 3);
  assert.equal(out.samples.strong.length, 3);
});

test('bulk set-band writes a manual override for exactly the selected rows', async () => {
  const res = await app.request('http://t/panel/api/models/band-bulk', {
    method: 'POST', headers: { cookie: adminCookie, 'content-type': 'application/json' },
    body: JSON.stringify({ band: 'small', pairs: [['SECRET_UPSTREAM_A', 'SECRET_UPSTREAM_MODEL_M']] })
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).changed, 1);

  const settings = await repo.getSettings(store);
  const rows = JSON.parse(settings.custom_models || '[]');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].model_id, 'SECRET_UPSTREAM_MODEL_M');
  assert.equal(rows[0].tier, 'small');

  const cfg = await repo.getConfig(store);
  const stamped = cfg.providers[0].models.find((m) => m.model_id === 'SECRET_UPSTREAM_MODEL_M');
  assert.equal(stamped.tags[0], 'mid', 'the catalog row itself is untouched');
});

test('the hosted defaults are one deliberate step, not an upgrade side effect', async () => {
  await repo.setSetting(store, 'hosted_mode', '0');
  await repo.setSetting(store, 'public_signup', '0');
  await repo.setSetting(store, 'hide_upstream', '0');

  const res = await app.request('http://t/panel/api/hosted/setup', { method: 'POST', headers: { cookie: adminCookie } });
  assert.equal(res.status, 200);
  const settings = await repo.getSettings(store);
  assert.equal(settings.hosted_mode, '1');
  assert.equal(settings.public_signup, '1');
  assert.equal(settings.hide_upstream, '1');
});

/* ---------------- phased budgets ---------------- */

test('eight failing free candidates never starve the paid one behind them', async () => {
  const customer = await newCustomer();
  await repo.updateUserPlan(store, customer.user.id, 'pro', new Date(Date.now() + 86400000).toISOString());
  const stub = {
    reserves: 0,
    async reserve() { this.reserves++; return { ok: true, token: 't' }; },
    async settle() {}
  };
  const app2 = createApp({ createStore: () => store, paidAuthorizer: stub });
  const freeProviders = Array.from({ length: 10 }, (_, i) =>
    P('f' + i, [M('fm' + i, 'strong', { free: true })], { base_url: 'http://127.0.0.1:' + port + '/fail/v1' }));
  await seedCatalog([...freeProviders, P('paidp', [M('pm', 'strong', { free: false, input_price: 1, output_price: 2 })])]);

  const res = await app2.request('http://t/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer ' + customer.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'prism', reasoning_effort: 'high', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200, await res.text());
  assert.ok(stub.reserves >= 1, 'the paid phase was authorized');
  assert.equal(hits.filter((h) => h.model === 'pm').length, 1, 'the paid upstream served');
  assert.equal(hits.filter((h) => h.url.startsWith('/fail/')).length, 8, 'the free budget was exactly eight');
});

/* ---------------- diversity ---------------- */

test('the fair head takes every distinct model key before a second provider copy', () => {
  resetPointers();
  resetState();
  const models = [];
  for (let i = 0; i < 10; i++) {
    models.push(P('p' + String(i).padStart(2, '0'), [M('shared-model', 'mid', { free: true })]));
  }
  for (let i = 0; i < 4; i++) {
    models.push(P('q' + i, [M('other-' + i, 'mid')]));
  }
  const index = buildIndex({ providers: models, aliases: [] });
  const ranked = rankAuto(index, { providerKeys: new Map() }, 'balanced');
  const firstFive = ranked.slice(0, 5).map((c) => c.model.key || c.model.model_id);
  assert.equal(new Set(firstFive).size, 5, 'five distinct keys lead: ' + firstFive.join(','));

  const again = rankAuto(index, { providerKeys: new Map() }, 'balanced', { stable: true });
  const twice = rankAuto(index, { providerKeys: new Map() }, 'balanced', { stable: true });
  assert.deepEqual(again.map((c) => c.provider.provider_id + '/' + c.model.model_id), twice.map((c) => c.provider.provider_id + '/' + c.model.model_id),
    'a stable listing consumes no rotation and repeats byte-identically');
});

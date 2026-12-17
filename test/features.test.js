// Usage accounting, ordered combo chains and custom services, end to end
// against a mock OpenAI-compatible upstream. Own harness rather than
// gateway.test.js's so the two files cannot leak catalog state into each other.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import { resetState } from '../src/state.js';
import { resetDedup } from '../src/lib/dedup.js';
import { priceUsage, usageOf } from '../src/lib/cost.js';
import { buildIndex, resolve, matchPatterns, splitPatterns } from '../src/router.js';
import { normalizeCustomProvider, parseCustomProviders, withCustomProviders, discoverModels, discoverModelInfo, listingModelInfo, normalizeDeclined } from '../src/custom.js';
import { knownProviders, knownModelRows, knownModelInfo, enrichWithKnown, applyKnownSnapshot, bundledSnapshot, DEFAULT_CATALOG_URL } from '../src/known.js';

const DIR = './test/.tmp-features';
let upstream, port, app, store, apiKey;
// `models` is what GET /models lists — bare ids or full entries, as the
// endpoint would publish them; null is the default pair below.
const behaviour = { mode: 'ok', hits: [], models: null };

function startUpstream() {
  return new Promise((resolve) => {
    upstream = createServer((req, res) => {
      if (req.method === 'GET' && req.url.endsWith('/models')) {
        if (req.url.startsWith('/broken')) { res.writeHead(500); return res.end('nope'); }
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ object: 'list', data: (behaviour.models || ['local-a', 'local-b']).map((m) => (typeof m === 'string' ? { id: m } : m)) }));
      }
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        behaviour.hits.push({ path: req.url, model: body.model, body, auth: req.headers.authorization || null });
        const mode = typeof behaviour.mode === 'function' ? behaviour.mode(body, req.url) : behaviour.mode;
        if (mode === '429') { res.writeHead(429); return res.end('{"error":"slow down"}'); }
        if (body.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: {"choices":[{"index":0,"delta":{"content":"po"}}]}\n\n');
          res.write('data: {"choices":[{"index":0,"delta":{"content":"ng"}}]}\n\n');
          res.write('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n');
          // The usage-only chunk, exactly as OpenAI sends it when asked.
          if (body.stream_options && body.stream_options.include_usage) {
            res.write('data: {"choices":[],"usage":{"prompt_tokens":40,"completion_tokens":2}}\n\n');
          }
          res.write('data: [DONE]\n\n');
          return res.end();
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          id: 'chatcmpl-mock', model: body.model,
          choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 1000, completion_tokens: 500 }
        }));
      });
    }).listen(0, '127.0.0.1', () => { port = upstream.address().port; resolve(); });
  });
}

async function seedCatalog() {
  const base = `http://127.0.0.1:${port}/v1`;
  const repo = await import('../src/store/repo.js');
  await repo.putConfig(store, {
    version: 1, generated_at: '2026-01-01T00:00:00Z',
    providers: [
      { provider_id: 'paid', base_url: base, keyless: true, models: [{ model_id: 'paid-1', key: 'paid-1', free: false, tools: true, input_price: 2, output_price: 10, tags: ['strong'] }] },
      { provider_id: 'free', base_url: base, keyless: true, models: [{ model_id: 'free-1', key: 'free-1', free: true, free_override: true, tools: true, input_price: 1, output_price: 4, tags: ['mid'] }] },
      { provider_id: 'other', base_url: base, keyless: true, models: [{ model_id: 'free-1', key: 'free-1', free: true, tools: true, tags: ['mid'] }] }
    ],
    aliases: []
  });
  resetConfigCache();
}

before(async () => {
  await startUpstream();
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/test.db');
  app = createApp({ createStore: () => store });
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  // These tests assert the routing headers, so they run with the upstream
  // visible; the hidden mode has its own test in gateway.test.js.
  await (await import('../src/store/repo.js')).setSetting(store, 'hide_upstream', '0');
  await seedCatalog();
  resetConfigCache();
  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'features')).key;
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

function reset(mode) { behaviour.mode = mode || 'ok'; behaviour.hits = []; resetState(); resetDedup(); }
const auth = () => ({ authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' });
const settle = () => new Promise((r) => setTimeout(r, 60));
async function cookie() {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const res = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  return res.headers.get('set-cookie').split(';')[0];
}
async function panel(path, opts = {}) {
  const res = await app.request('http://t' + path, {
    method: opts.method || 'GET',
    headers: { cookie: await cookie(), 'content-type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  return { status: res.status, json: await res.json() };
}

/* ---------------- cost helper ---------------- */

test('usage is priced at the catalog rate, and only an effectively-free pair costs nothing', () => {
  const paid = priceUsage({ prompt_tokens: 1000, completion_tokens: 500 }, { input_price: 2, output_price: 10, free: false });
  assert.deepEqual(paid, { prompt_tokens: 1000, completion_tokens: 500, list_usd: 0.007, cost_usd: 0.007 });
  // A positive price is paid even when the service preset says free: that
  // preset is provider-wide, and trusting it is how paid quota looked free.
  const flaggedFree = priceUsage({ input_tokens: 1000, output_tokens: 500 }, { input_price: 2, output_price: 10, free: true });
  assert.equal(flaggedFree.cost_usd, 0.007);
  assert.equal(flaggedFree.list_usd, 0.007);
  // A raw :free variant is free, and keeps its list price.
  const variant = priceUsage({ input_tokens: 1000, output_tokens: 500 }, { model_id: 'some-model:free', input_price: 2, output_price: 10, free: true });
  assert.equal(variant.cost_usd, 0);
  assert.equal(variant.list_usd, 0.007);
  // Zero prices are free; no prices on a paid model is unknown, not zero.
  assert.equal(priceUsage({ prompt_tokens: 10 }, { input_price: 0, output_price: 0, free: false }).cost_usd, 0);
  assert.equal(priceUsage({ prompt_tokens: 10 }, { free: false }).cost_usd, null);
  assert.equal(priceUsage(null, {}), null);
  assert.equal(priceUsage({ prompt_tokens: 0, completion_tokens: 0 }, {}), null);
  assert.deepEqual(usageOf({ input_tokens: 3, output_tokens: 0 }), { prompt_tokens: 3, completion_tokens: 0 });
});

/* ---------------- usage accounting ---------------- */

test('a JSON answer carries token and cost headers and logs them', async () => {
  reset('ok');
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'paid-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-tiermux-prompt-tokens'), '1000');
  assert.equal(res.headers.get('x-tiermux-completion-tokens'), '500');
  assert.equal(res.headers.get('x-tiermux-cost-usd'), '0.007');
  await settle();
  const row = await store.first('SELECT * FROM request_log WHERE model_id = ? ORDER BY id DESC', ['paid-1']);
  assert.equal(row.prompt_tokens, 1000);
  assert.equal(row.completion_tokens, 500);
  assert.equal(row.cost_usd, 0.007);
  assert.equal(row.list_usd, 0.007);
});

test('a streamed answer is accounted at the end: usage requested upstream, logged, counted on the key', async () => {
  reset('ok');
  const before = await store.first('SELECT prompt_tokens, completion_tokens FROM api_keys WHERE name = ?', ['features']);
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'free-1', stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);
  const text = await res.text();
  // The upstream was asked for usage even though the client was not.
  assert.deepEqual(behaviour.hits[0].body.stream_options, { include_usage: true });
  // ...and the client, which did not ask, never sees the usage-only chunk.
  assert.ok(!text.includes('"usage"'), 'usage chunk must be withheld from a client that did not ask');
  assert.ok(text.includes('data: [DONE]'));
  await settle();
  const row = await store.first('SELECT * FROM request_log WHERE model_id = ? AND stream = 1 ORDER BY id DESC', ['free-1']);
  assert.ok(row, 'the streaming request has a log row');
  assert.equal(row.prompt_tokens, 40);
  assert.equal(row.completion_tokens, 2);
  assert.equal(row.cost_usd, 0, 'a free pair costs nothing');
  assert.ok(row.list_usd > 0, 'but has a list price');
  const after = await store.first('SELECT prompt_tokens, completion_tokens FROM api_keys WHERE name = ?', ['features']);
  assert.equal(after.prompt_tokens - before.prompt_tokens, 40);
  assert.equal(after.completion_tokens - before.completion_tokens, 2);
});

test('a client that asks for stream usage gets the usage chunk through', async () => {
  reset('ok');
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'free-1', stream: true, stream_options: { include_usage: true }, messages: [{ role: 'user', content: 'hi' }] })
  });
  const text = await res.text();
  const usageLine = text.split('\n').find((l) => l.startsWith('data: ') && l.includes('"usage"'));
  assert.ok(usageLine, 'the usage chunk reaches a client that asked for it');
  const usage = JSON.parse(usageLine.slice(6)).usage;
  assert.equal(usage.prompt_tokens, 40);
  assert.equal(usage.completion_tokens, 2);
});

test('an Anthropic stream logs its usage too', async () => {
  reset('ok');
  const res = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'free-1', stream: true, max_tokens: 16, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);
  await res.text();
  await settle();
  const row = await store.first('SELECT * FROM request_log WHERE format = ? AND stream = 1 ORDER BY id DESC', ['anthropic']);
  assert.ok(row);
  assert.equal(row.prompt_tokens, 40);
  assert.equal(row.completion_tokens, 2);
});

test('the panel state sums the last 24 hours of tokens and savings', async () => {
  const { json } = await panel('/panel/api/state');
  assert.ok(json.usage_24h.prompt_tokens >= 1080, 'prompt tokens summed over the window, got ' + json.usage_24h.prompt_tokens);
  assert.ok(json.usage_24h.list_usd > json.usage_24h.cost_usd, 'free pairs make list exceed cost');
  assert.ok(Array.isArray(json.usage_pairs_24h) && json.usage_pairs_24h.length >= 2);
  const freePair = json.usage_pairs_24h.find((r) => r.provider_id === 'free');
  assert.equal(freePair.cost_usd, 0);
});

/* ---------------- ordered combos ---------------- */

test('a comma-separated match is a chain: ordered tries patterns in the order written', async () => {
  const repo = await import('../src/store/repo.js');
  const cfg = await repo.getConfig(store);
  const index = buildIndex({ ...cfg, aliases: [
    { alias: 'chain', match: 'other/free-1, paid-1, free/*', strategy: 'ordered' },
    { alias: 'spread', match: 'paid-1, other/free-1', strategy: 'round_robin' }
  ] });
  assert.deepEqual(splitPatterns(' a , b,,c '), ['a', 'b', 'c']);
  const chain = resolve(index, 'chain', {});
  assert.equal(chain.via, 'alias:chain');
  assert.deepEqual(chain.candidates.map((c) => c.provider.provider_id + '/' + c.model.model_id), ['other/free-1', 'paid/paid-1', 'free/free-1']);
  // A pair named by two patterns appears once, where it was first named.
  assert.equal(matchPatterns(index, 'free-1, other/free-1').length, 2);
  // round_robin over the same list is a set, not an order.
  const spread = resolve(index, 'spread', {});
  assert.equal(spread.candidates.length, 2);
});

test('an ordered chain fails over down the list and the panel stores it normalised', async () => {
  const saved = await panel('/panel/api/routes', { method: 'POST', body: { alias: 'best', match: ' paid-1 ,other/free-1,  ', strategy: 'first' } });
  assert.equal(saved.status, 200);
  const route = saved.json.routes.find((r) => r.alias === 'best');
  assert.equal(route.match, 'paid-1, other/free-1');
  assert.equal(route.strategy, 'ordered', 'first is the old name for ordered');

  reset((body, path) => (body.model === 'paid-1' ? '429' : 'ok'));
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'best', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-tiermux-provider'), 'other');
  assert.equal(behaviour.hits[0].model, 'paid-1', 'the head of the chain is asked first');
  assert.equal(behaviour.hits[1].model, 'free-1');

  const models = await (await app.request('http://t/v1/models', { headers: auth() })).json();
  assert.ok(!models.data.some((m) => m.id === 'best'), 'my models sit behind prism now, not listed one by one');
  assert.ok(models.data.some((m) => m.id === 'prism'), 'prism is the advertised entry point');
  await panel('/panel/api/routes/best', { method: 'DELETE' });
});

/* ---------------- custom services ---------------- */

test('a custom service is validated on save and merged ahead of the catalog', () => {
  assert.throws(() => normalizeCustomProvider({ provider_id: 'Bad Id', base_url: 'http://x', models: 'm' }, true), /id must be/);
  assert.throws(() => normalizeCustomProvider({ provider_id: 'ok', base_url: 'ftp://x', models: 'm' }, true), /http or https/);
  assert.throws(() => normalizeCustomProvider({ provider_id: 'ok', base_url: 'http://u:p@x/v1', models: 'm' }, true), /credentials/);
  assert.throws(() => normalizeCustomProvider({ provider_id: 'ok', base_url: 'http://x/v1', models: '' }, true), /at least one model/);
  const p = normalizeCustomProvider({ provider_id: 'Ollama', base_url: 'http://localhost:11434/v1/', models: 'a:7b, b\nA:7B', tier: 'strong', tools: true, keyless: true }, true);
  assert.equal(p.provider_id, 'ollama');
  assert.equal(p.base_url, 'http://localhost:11434/v1');
  assert.deepEqual(p.models.map((m) => m.model_id), ['a:7b', 'b', 'A:7B']);
  assert.deepEqual(p.models[0].tags, ['strong']);
  assert.equal(p.models[0].tools, true);
  assert.ok(p.models[0].key, 'models carry a normalised key for cross-provider matching');

  // Ids the endpoint listed but the installer left unticked: kept, deduplicated,
  // and never one that is routed.
  const picked = normalizeCustomProvider({ provider_id: 'pick', base_url: 'http://x/v1', models: 'a, b', declined: ['c', 'a', 'c', 'd e', ''] }, true);
  assert.deepEqual(picked.declined, ['c']);
  assert.deepEqual(normalizeDeclined('c, d'), ['c', 'd']);
  assert.deepEqual(normalizeDeclined({ nope: true }), []);

  const merged = withCustomProviders({ providers: [{ provider_id: 'free', base_url: 'http://catalog', models: [{ model_id: 'x' }] }, { provider_id: 'z', base_url: 'http://z', models: [] }] },
    { custom_providers: JSON.stringify([{ provider_id: 'free', base_url: 'http://mine/v1', models: ['m'] }, { provider_id: 'ollama', base_url: 'http://l/v1', models: ['a'] }]) });
  assert.deepEqual(merged.providers.map((p) => p.provider_id), ['free', 'ollama', 'z']);
  assert.equal(merged.providers[0].base_url, 'http://mine/v1', 'same id: the installer\'s row wins');
  assert.deepEqual(parseCustomProviders({ custom_providers: 'garbage' }), []);
});

test('a custom service is added from the panel, listed, routed to and removed with its keys', async () => {
  reset('ok');
  const base = `http://127.0.0.1:${port}/custom`;
  const saved = await panel('/panel/api/custom-providers', {
    method: 'POST',
    body: { provider_id: 'mine', display_name: 'My box', base_url: base, api_key: 'sk-local-secret', models: 'local-a, local-b', tier: 'frontier', tools: true, free: true }
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  assert.equal(saved.json.model_count, 2);

  const state = await panel('/panel/api/state');
  const mine = state.json.providers.find((p) => p.provider_id === 'mine');
  assert.ok(mine, 'listed among the services');
  assert.equal(mine.custom, true);
  assert.equal(mine.key_count, 1, 'the pasted key joined its pool');
  assert.equal(mine.keys[0].masked.endsWith('cret'), true);
  assert.ok(state.json.custom_providers.some((p) => p.provider_id === 'mine'));

  const models = await (await app.request('http://t/v1/models', { headers: auth() })).json();
  assert.ok(models.data.some((m) => m.id === 'local-a' && m.owned_by === 'mine' && m.tier === 'frontier'));

  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'local-b', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-tiermux-provider'), 'mine');
  assert.equal(behaviour.hits[0].path, '/custom/chat/completions');
  assert.equal(behaviour.hits[0].auth, 'Bearer sk-local-secret');

  // auto can pick it: a frontier, free, tools-capable, keyed service ranks at the top.
  reset('ok');
  const viaAuto = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(viaAuto.headers.get('x-tiermux-provider'), 'mine');

  const backup = await panel('/panel/api/export');
  assert.ok(JSON.parse(backup.json.settings.custom_providers).some((p) => p.provider_id === 'mine'));
  assert.ok(backup.json.provider_keys.some((p) => p.provider_id === 'mine'));

  const gone = await panel('/panel/api/custom-providers/mine', { method: 'DELETE' });
  assert.equal(gone.status, 200);
  const after = await panel('/panel/api/state');
  assert.ok(!after.json.providers.some((p) => p.provider_id === 'mine'));
  const repo = await import('../src/store/repo.js');
  assert.ok(!(await repo.listProviderKeys(store)).some((p) => p.provider_id === 'mine'), 'its keys were deleted with it');
  const missing = await panel('/panel/api/custom-providers/mine', { method: 'DELETE' });
  assert.equal(missing.status, 404);
});

test('discovery reads the endpoint\'s /models list and reports a dead one plainly', async () => {
  const ids = await discoverModels(`http://127.0.0.1:${port}/v1`, '');
  assert.deepEqual(ids, ['local-a', 'local-b']);
  const viaPanel = await panel('/panel/api/custom-providers/discover', { method: 'POST', body: { base_url: `http://127.0.0.1:${port}/v1/` } });
  assert.deepEqual(viaPanel.json.models.map((m) => (typeof m === 'string' ? m : m.model_id)), ['local-a', 'local-b']);
  const broken = await panel('/panel/api/custom-providers/discover', { method: 'POST', body: { base_url: `http://127.0.0.1:${port}/broken` } });
  assert.equal(broken.status, 400);
  assert.match(broken.json.error, /HTTP 500/);
  await assert.rejects(discoverModels('not-a-url', ''), /http:\/\/ or https:\/\//);
});

test('the bundled TierMux catalog reference fills what a bare listing leaves out, and never overrides the listing', () => {
  // Any provider in the snapshot with a priced, capable model will do: the
  // catalog is operator-curated, so the test must not pin one provider's ids.
  const capable = (m) => m.input_price > 0 && m.output_price > 0 && m.context_window >= 8000 && m.tools && m.vision && m.display_name !== m.model_id;
  const host = knownProviders()
    .map((p) => p.provider_id)
    .map((id) => ({ id, rows: knownModelRows(id) }))
    .find((h) => h.rows.some(capable));
  assert.ok(host, 'the snapshot ships a priced, capable model');
  const known = host.rows.find(capable);
  const pid = host.id;
  assert.equal(known.free, false);
  assert.ok(known.input_price > 0 && known.output_price > 0);
  assert.ok(known.context_window >= 8000);
  assert.equal(known.tools, true);

  const bare = enrichWithKnown({ model_id: known.model_id }, pid);
  assert.equal(bare.free, false);
  assert.equal(bare.context_window, known.context_window);
  assert.equal(bare.tools, true);
  assert.equal(bare.display_name, known.display_name, 'a bare id takes the reference name');

  const stated = enrichWithKnown(
    { model_id: known.model_id, free: false, input_price: 9, output_price: 9, context_window: 400 },
    pid
  );
  assert.equal(stated.input_price, 9, 'the listing wins on every field it set');
  assert.equal(stated.output_price, 9);
  assert.equal(stated.context_window, 400);
  assert.equal(stated.vision, true, 'capability flags still fill in around the stated fields');

  assert.equal(enrichWithKnown({ model_id: 'local-a' }, 'no-such-provider').input_price, undefined);
  assert.ok(knownProviders().length > 20, 'the picker lists the catalog providers');
  assert.ok(knownModelRows(pid).length >= 2, 'the host provider rows are listed');
  assert.deepEqual(knownModelRows('no-such-provider'), []);
});

test('discovery and refresh enrich bare ids from the bundled reference', async () => {
  const host = knownProviders()
    .map((p) => p.provider_id)
    .filter((id) => /^[a-z0-9][a-z0-9-]*$/.test(id))
    .map((id) => ({ id, rows: knownModelRows(id).filter((m) => m.input_price > 0) }))
    .find((h) => h.rows.length >= 2);
  assert.ok(host, 'the reference has priced models to test against');
  const pid = host.id;
  const first = host.rows[0];
  const second = host.rows[1];

  behaviour.models = [first.model_id, 'local-a'];
  try {
    const disc = await panel('/panel/api/custom-providers/discover', {
      method: 'POST', body: { base_url: `http://127.0.0.1:${port}/v1`, known_provider: pid }
    });
    assert.equal(disc.status, 200, JSON.stringify(disc.json));
    const rows = Object.fromEntries(disc.json.models.map((m) => [m.model_id, m]));
    assert.ok(rows[first.model_id].input_price > 0, 'the reference priced the known id');
    assert.ok(!('input_price' in rows['local-a']), 'an id the reference does not know stays bare');

    // Refresh on a service whose id is a known provider: added ids arrive priced.
    // The dialog always saves objects (it was shown the reference rows), so the
    // first model is saved with its figures, not as a bare id.
    const saved = await panel('/panel/api/custom-providers', {
      method: 'POST',
      body: { provider_id: pid, display_name: 'OR', base_url: `http://127.0.0.1:${port}/v1`, keyless: true, models: [first] }
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));
    behaviour.models = [first.model_id, second.model_id];
    const out = await panel('/panel/api/custom-providers/' + pid + '/refresh', { method: 'POST' });
    assert.equal(out.status, 200, JSON.stringify(out.json));
    assert.equal(out.json.added, 1);
    const r2 = Object.fromEntries((await panel('/panel/api/state')).json.providers
      .find((x) => x.provider_id === pid).models.map((m) => [m.model_id, m]));
    assert.ok(r2[second.model_id].input_price > 0, 'the added model carries reference pricing');
    assert.equal(r2[first.model_id].input_price, first.input_price, 'the saved row keeps its own figures');
  } finally {
    behaviour.models = null;
    await panel('/panel/api/custom-providers/' + pid, { method: 'DELETE' });
  }
});

test('the reference routes answer from the snapshot without touching the network', async () => {
  const provs = await panel('/panel/api/known-providers');
  assert.equal(provs.status, 200);
  assert.ok(provs.json.providers.length > 20);
  assert.ok(provs.json.providers.every((p) => p.provider_id && p.base_url));
  const host = knownProviders().map((p) => p.provider_id).sort((a, b) => knownModelRows(b).length - knownModelRows(a).length)[0];
  const models = await panel('/panel/api/known-models?provider=' + encodeURIComponent(host));
  assert.equal(models.json.models.length, knownModelRows(host).length);
  assert.ok(models.json.models.length > 1);
  assert.ok(models.json.models.every((m) => m.model_id));
  const empty = await panel('/panel/api/known-models?provider=zzz');
  assert.deepEqual(empty.json.models, []);
});

test('the catalog sync fetches the full provider list from the settings URL and stores it', async () => {
  const catServer = createServer((req, res) => {
    if (req.url.startsWith('/catalog')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ providers: [
        { provider_id: 'syncdemo', display_name: 'Sync Demo', base_url: 'http://127.0.0.1/v1', enabled: true, keyless: true, models: [
          { model_id: 'demo-1', display_name: 'Demo One', enabled: true, context_window: 131072, capabilities: { tools: true, vision: false, reasoning: true }, pricing: { free: true, input: 0, output: 0 } },
          { model_id: 'demo-2', enabled: true, context_window: 8192, capabilities: { tools: false, vision: false, reasoning: false }, pricing: { free: true, input: null, output: null } }
        ] },
        { provider_id: 'nobase', display_name: 'No Base', enabled: true, models: [{ model_id: 'x-1', enabled: true }] }
      ] }));
    }
    res.writeHead(404); res.end('{}');
  });
  await new Promise((r) => catServer.listen(0, '127.0.0.1', r));
  const repo = await import('../src/store/repo.js');
  try {
    const before = await panel('/panel/api/state');
    assert.equal(before.json.catalog.source, 'bundled');
    assert.equal(before.json.catalog.url, DEFAULT_CATALOG_URL);
    assert.equal(before.json.catalog.providers, knownProviders().length);

    const bad = await panel('/panel/api/catalog/sync', { method: 'POST', body: { url: 'not-a-url' } });
    assert.equal(bad.status, 400);

    const badSave = await panel('/panel/api/settings', { method: 'POST', body: { catalog_url: 'ftp://example.com/catalog' } });
    assert.equal(badSave.status, 400);

    const url = 'http://127.0.0.1:' + catServer.address().port + '/catalog';
    const r = await panel('/panel/api/catalog/sync', { method: 'POST', body: { url } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.providers, 1, 'a provider without a base URL is skipped');
    assert.equal(r.json.models, 2);
    assert.equal(r.json.source, url);
    assert.ok(r.json.synced_at);

    const provs = await panel('/panel/api/known-providers');
    assert.deepEqual(provs.json.providers.map((p) => p.provider_id), ['syncdemo'], 'the picker now lists the synced catalog');
    const rows = knownModelRows('syncdemo');
    assert.equal(rows.length, 2);
    assert.equal(rows.find((m) => m.model_id === 'demo-2').free, true, 'free but unpriced stays free');

    const afterSync = await panel('/panel/api/state');
    assert.equal(afterSync.json.catalog.source, 'synced');
    assert.equal(afterSync.json.catalog.url, url);
    assert.equal(afterSync.json.catalog.providers, 1);
    assert.equal(afterSync.json.catalog.models, 2);
  } finally {
    catServer.close();
    // Leave the shared snapshot and settings as the bundled ones for the
    // tests that follow.
    await repo.setSetting(store, 'catalog_snapshot', '');
    await repo.setSetting(store, 'catalog_synced_at', '');
    await repo.setSetting(store, 'catalog_url', '');
    applyKnownSnapshot(bundledSnapshot());
  }
});

test('a mapped model carries the supports the operator declares', async () => {
  const made = await panel('/panel/api/routes', { method: 'POST', body: {
    alias: 'caps-demo', match: 'agnes/agnes-2.0-flash', strategy: 'ordered',
    tools: true, vision: false, reasoning: true
  } });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  let st = await panel('/panel/api/state');
  const row = (st.json.routes || []).find((r) => r.alias === 'caps-demo');
  assert.ok(row, 'the route is listed');
  assert.equal(row.tools, true);
  assert.equal(row.vision, false);
  assert.equal(row.reasoning, true);

  const plain = await panel('/panel/api/routes', { method: 'POST', body: { alias: 'caps-plain', match: 'agnes/agnes-2.0-flash', strategy: 'ordered' } });
  assert.equal(plain.status, 200);
  st = await panel('/panel/api/state');
  const row2 = (st.json.routes || []).find((r) => r.alias === 'caps-plain');
  assert.ok(row2, 'the plain route is listed');
  assert.equal(row2.tools, null, 'undeclared supports stay null, for the catalog to fill');

  const pageRes = await app.request('http://t/panel', { headers: { cookie: await cookie() } });
  const pageText = await pageRes.text();
  assert.ok(pageText.includes('mapTools'), 'the mapping form carries the supports checkboxes');

  await panel('/panel/api/routes/caps-demo', { method: 'DELETE' });
  await panel('/panel/api/routes/caps-plain', { method: 'DELETE' });
});

test('fetch-model lists every catalog pair carrying the same model, however spelled', async () => {
  const made = await panel('/panel/api/routes', { method: 'POST', body: {
    alias: 'fetch-demo', match: 'agnes/agnes-2.5-flash', strategy: 'ordered'
  } });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const res = await panel('/panel/api/routes/fetch-demo/fetch-model', { method: 'POST', body: {} });
  assert.equal(res.status, 200, JSON.stringify(res.json));
  const pairs = (res.json.matches || []).map((m) => m.pair);
  assert.ok(pairs.includes('agnes/agnes-2.5-flash'), 'the chain pair is listed: ' + pairs.join(', '));
  assert.ok(pairs.some((p) => p.startsWith('nararouter/')), 'another provider spelling joins the list');
  assert.ok(pairs.some((p) => p.startsWith('zenmux/')), 'a vendor-prefixed spelling joins the list');
  const mine = res.json.matches.find((m) => m.pair === 'agnes/agnes-2.5-flash');
  assert.equal(mine.state, 'on');
  assert.ok(res.json.matches.some((m) => m.state === 'new'), 'the rest are new in the catalog');
  const missing = await panel('/panel/api/routes/no-such-model/fetch-model', { method: 'POST', body: {} });
  assert.equal(missing.status, 404);

  const pageRes = await app.request('http://t/panel', { headers: { cookie: await cookie() } });
  const pageText = await pageRes.text();
  // The tab survives a reload: the tab is written to the URL and read back at
  // boot, so the panel does not dump the operator on the Overview.
  assert.ok(pageText.includes('tabFromUrl') && pageText.includes('rememberTab'), 'the open tab survives a reload via the URL');
  // My models is no longer a primary tab: prism reads each model's own band
  // tag, so the mapping editor is reached from the context that needs it
  // (Overview's "Map a model", Activity's empty state), not the sidebar.
  assert.ok(!pageText.includes('data-tab="mapping"'), 'the sidebar no longer offers My models');
  const client = (await import('node:fs')).readFileSync(new URL('../src/panel/client.js', import.meta.url), 'utf8');
  // The panel ships as a string the BROWSER runs: a server-only import name
  // must never leak into it (clockNow broke every page once).
  assert.ok(!client.includes('clockNow'), 'the browser client uses no server-only identifiers');
  assert.ok(client.includes('function viewMyModels'), 'My models has its own view');
  assert.ok(!client.includes('function viewMapping'), 'and the old tab name is gone');
  assert.ok(client.includes("var fn = { overview: viewOverview, services: viewServices, models: viewModels, mapping: viewMyModels"),
    'the nav button renders it');
  assert.ok(client.includes("st === 'aliases'") === false, 'Settings no longer carries a second copy of the list');
  for (const bit of ['data-map-edit', 'data-map-del', 'btnMapNew', 'id="mapFormPanel"', 'data-map-edit=',
    'data-chip=', 'acard', 'achain', 'map-chain serve', 'btnMapSave']) {
    assert.ok(client.includes(bit), 'My models still carries ' + bit);
  }

  await panel('/panel/api/routes/fetch-demo', { method: 'DELETE' });
});

test('a catalog sync auto-joins new providers carrying a model already served', async () => {
  const made = await panel('/panel/api/routes', { method: 'POST', body: {
    alias: 'join-demo', match: 'demo-x/demo-1', strategy: 'ordered'
  } });
  assert.equal(made.status, 200, JSON.stringify(made.json));
  const catServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ providers: [
      { provider_id: 'demo-x', display_name: 'Demo X', base_url: 'http://127.0.0.1/v1', enabled: true, models: [{ model_id: 'demo-1', display_name: 'Demo One', enabled: true }] },
      { provider_id: 'demo-y', display_name: 'Demo Y', base_url: 'http://127.0.0.1/v1', enabled: true, models: [{ model_id: 'vendor/Demo-1', display_name: 'Demo One', enabled: true }] },
      { provider_id: 'demo-z', display_name: 'Demo Z', base_url: 'http://127.0.0.1/v1', enabled: true, models: [{ model_id: 'unrelated-9', enabled: true }] }
    ] }));
  });
  await new Promise((r) => catServer.listen(0, '127.0.0.1', r));
  const repo = await import('../src/store/repo.js');
  try {
    const url = 'http://127.0.0.1:' + catServer.address().port + '/catalog';
    const r = await panel('/panel/api/catalog/sync', { method: 'POST', body: { url } });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    const joined = (r.json.joined || []).find((j) => j.alias === 'join-demo');
    assert.ok(joined, 'the sync reports the join');
    assert.deepEqual(joined.added, ['demo-y/vendor/Demo-1'], 'the same model under a new spelling joined; the unrelated model did not');
    const again = await panel('/panel/api/catalog/sync', { method: 'POST', body: { url } });
    assert.deepEqual(again.json.joined, [], 'a second sync joins nothing twice');
  } finally {
    catServer.close();
    await repo.setSetting(store, 'catalog_snapshot', '');
    await repo.setSetting(store, 'catalog_synced_at', '');
    await repo.setSetting(store, 'catalog_url', '');
    applyKnownSnapshot(bundledSnapshot());
    await panel('/panel/api/routes/join-demo', { method: 'DELETE' });
  }
});

test('a listing entry that carries prices and capabilities is read, per OpenRouter\'s shape', () => {
  const info = listingModelInfo({
    id: 'vendor/model-x:free', name: 'Vendor: Model X (free)',
    context_length: 131072,
    architecture: { input_modalities: ['text', 'image'] },
    pricing: { prompt: '0', completion: '0' },
    supported_parameters: ['tools', 'tool_choice', 'response_format', 'include_reasoning'],
    top_provider: { context_length: 131072, max_completion_tokens: 16384 }
  });
  assert.equal(info.model_id, 'vendor/model-x:free');
  assert.equal(info.free, true, '0/0 pricing is a free model');
  assert.equal(info.input_price, 0);
  assert.equal(info.output_price, 0);
  assert.equal(info.context_window, 131072);
  assert.equal(info.tools, true);
  assert.equal(info.vision, true);
  assert.equal(info.reasoning, true);

  const paid = listingModelInfo({
    id: 'vendor/model-y', context_length: 200000,
    architecture: { input_modalities: ['text'] },
    pricing: { prompt: '0.0000015', completion: '0.000006' },
    supported_parameters: ['tools']
  });
  assert.equal(paid.free, false);
  assert.equal(paid.input_price, 1.5, 'USD per token becomes the per-million figure');
  assert.equal(paid.output_price, 6);
  assert.equal(paid.vision, false, 'the listing names its modalities, and image is not among them');
  assert.equal(paid.reasoning, false);

  // A dynamic router's -1 price is not a price, so nothing is claimed about it.
  const dynamic = listingModelInfo({ id: 'vendor/auto', pricing: { prompt: '-1', completion: '-1' } });
  assert.equal(dynamic.free, undefined);
  assert.equal(dynamic.input_price, undefined);
  assert.equal(dynamic.context_window, undefined);

  // The same published facts under other listings' names: vLLM's
  // max_model_len and modalities, Anthropic's max_input_tokens and
  // capabilities flags. Read the same way, per model.
  const vllm = listingModelInfo({ id: 'local/qwen', max_model_len: 32768, modalities: ['text', 'image'] });
  assert.equal(vllm.context_window, 32768);
  assert.equal(vllm.vision, true);
  const anth = listingModelInfo({ id: 'claude-x', max_input_tokens: 200000, capabilities: { tools: true, thinking: true } });
  assert.equal(anth.context_window, 200000);
  assert.equal(anth.tools, true);
  assert.equal(anth.reasoning, true);

  // OpenCode Zen's shape: limit.context, modalities.input, capability objects
  // with a `supported` flag, and prices under cost.text.
  const zen = listingModelInfo({
    id: 'big-pickle', name: 'Big Pickle',
    limit: { context: 200000, input: 160000, output: 32000 },
    modalities: { input: ['text'], output: ['text'] },
    capabilities: { tools: { supported: true }, reasoning: { supported: true } },
    cost: { text: { input: { price: 0 }, output: { price: 0 } } }
  });
  assert.equal(zen.context_window, 200000);
  assert.equal(zen.tools, true);
  assert.equal(zen.reasoning, true);
  assert.equal(zen.free, true);
  assert.equal(zen.input_price, 0);
  assert.equal(zen.vision, false);

  // A bare id stays a bare row, and garbage yields nothing at all.
  assert.deepEqual(listingModelInfo('just-an-id'), { model_id: 'just-an-id' });
  assert.equal(listingModelInfo({ nope: 1 }), null);
  assert.equal(listingModelInfo(null), null);
});

test('a published model type keeps chat and embedding traffic apart', () => {
  assert.equal(listingModelInfo({ id: 'e', type: 'embedding' }).kind, 'embedding');
  assert.equal(listingModelInfo({ id: 'c', type: 'chat' }).kind, 'chat');
  const index = buildIndex({
    providers: [{
      provider_id: 'p', base_url: 'http://x', keyless: true, models: [
        { model_id: 'chat-1', key: 'chat1', kind: 'chat' },
        { model_id: 'embed-1', key: 'embed1', kind: 'embedding' }
      ]
    }], aliases: []
  });
  assert.deepEqual(resolve(index, 'chat-1', { providerKeys: new Map() }).candidates.map((c) => c.model.model_id), ['chat-1']);
  assert.throws(() => resolve(index, 'chat-1', { providerKeys: new Map(), kind: 'embedding' }), /capabilities/);
  assert.deepEqual(resolve(index, 'embed-1', { providerKeys: new Map(), kind: 'embedding' }).candidates.map((c) => c.model.model_id), ['embed-1']);
  assert.throws(() => resolve(index, 'embed-1', { providerKeys: new Map() }), /capabilities/);
});

test('a listing that carries prices and capabilities feeds the service rows, and they survive a save', async () => {
  behaviour.models = [
    { id: 'or/free-1', name: 'Free One', context_length: 1048576, pricing: { prompt: '0', completion: '0' },
      architecture: { input_modalities: ['text'] }, supported_parameters: ['tools'] },
    { id: 'or/paid-1', context_length: 131072, pricing: { prompt: '0.0000015', completion: '0.000006' },
      architecture: { input_modalities: ['text', 'image'] }, supported_parameters: ['tools', 'include_reasoning'] },
    'local-a'
  ];
  try {
    const disc = await panel('/panel/api/custom-providers/discover', { method: 'POST', body: { base_url: `http://127.0.0.1:${port}/v1` } });
    assert.equal(disc.status, 200, JSON.stringify(disc.json));
    assert.deepEqual(disc.json.models.map((m) => m.model_id), ['or/free-1', 'or/paid-1', 'local-a']);
    const paid = disc.json.models[1];
    assert.equal(paid.free, false);
    assert.equal(paid.input_price, 1.5);
    assert.equal(paid.vision, true);

    // The dialog saves what it was shown: objects where the listing said
    // something, a bare id where it did not.
    const saved = await panel('/panel/api/custom-providers', {
      method: 'POST',
      body: { provider_id: 'or', display_name: 'Listed', base_url: `http://127.0.0.1:${port}/v1`, keyless: true,
        models: [disc.json.models[0], disc.json.models[1], 'local-a'] }
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));

    const state = await panel('/panel/api/state');
    const rows = Object.fromEntries(state.json.providers.find((x) => x.provider_id === 'or').models.map((m) => [m.model_id, m]));
    assert.equal(rows['or/free-1'].free, true);
    assert.equal(rows['or/free-1'].context_window, 1048576);
    assert.equal(rows['or/paid-1'].input_price, 1.5);
    assert.equal(rows['or/paid-1'].vision, true, 'image among input_modalities is vision');
    assert.equal(rows['or/paid-1'].reasoning, true, 'include_reasoning among supported parameters is reasoning');
    assert.equal(rows['or/paid-1'].tools, true);

    // A refresh adds a model the listing describes without touching the saved ones.
    behaviour.models.push({ id: 'or/new-1', context_length: 32768, pricing: { prompt: '0.0000002', completion: '0.0000008' },
      architecture: { input_modalities: ['text'] }, supported_parameters: [] });
    const out = await panel('/panel/api/custom-providers/or/refresh', { method: 'POST' });
    assert.equal(out.status, 200, JSON.stringify(out.json));
    assert.equal(out.json.added, 1);
    const r2 = Object.fromEntries((await panel('/panel/api/state')).json.providers.find((x) => x.provider_id === 'or').models.map((m) => [m.model_id, m]));
    assert.equal(r2['or/new-1'].input_price, 0.2, 'the new row carries its listing price');
    assert.equal(r2['or/new-1'].tools, false, 'the listing omitted tools, so the model has none');
    assert.equal(r2['or/free-1'].context_window, 1048576, 'the saved rows are untouched');

    // The Edit round trip keeps the info: the panel re-saves the rows it was handed.
    const row = (await panel('/panel/api/state')).json.custom_providers.find((x) => x.provider_id === 'or');
    const resaved = await panel('/panel/api/custom-providers', {
      method: 'POST', body: Object.assign({}, row, { models: row.models })
    });
    assert.equal(resaved.status, 200, JSON.stringify(resaved.json));
    const r3 = Object.fromEntries((await panel('/panel/api/state')).json.providers.find((x) => x.provider_id === 'or').models.map((m) => [m.model_id, m]));
    assert.equal(r3['or/paid-1'].output_price, 6, 'the price survives the edit round trip');
    assert.equal(r3['or/free-1'].free, true);
  } finally {
    behaviour.models = null;
    await panel('/panel/api/custom-providers/or', { method: 'DELETE' });
  }
});

test('refreshing a saved service adds what the endpoint lists newly, and nothing the admin left out', async () => {
  // local-b is listed by the endpoint and deliberately not routed;
  // typed-by-hand is routed and the endpoint has never listed it.
  const saved = await panel('/panel/api/custom-providers', {
    method: 'POST',
    body: { provider_id: 'rfx', display_name: 'Refresh me', base_url: `http://127.0.0.1:${port}/v1`, keyless: true,
      models: 'local-a, typed-by-hand', declined: ['local-b'] }
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));

  behaviour.models = ['local-a', 'local-b', 'local-c'];
  try {
    const out = await panel('/panel/api/custom-providers/rfx/refresh', { method: 'POST' });
    assert.equal(out.status, 200, JSON.stringify(out.json));
    assert.deepEqual(out.json.models, ['local-a', 'typed-by-hand', 'local-c'], 'what was saved stays, in its order, and the new id joins it');
    assert.equal(out.json.added, 1, 'only the genuinely new model is added');
    assert.equal(out.json.held, 0);

    const state = await panel('/panel/api/state');
    const p = state.json.custom_providers.find((x) => x.provider_id === 'rfx');
    assert.deepEqual(p.models.map((m) => m.model_id), ['local-a', 'typed-by-hand', 'local-c'], 'the stored list is the saved list plus the new model');
    assert.deepEqual(p.declined, ['local-b'], 'the panel is told which listed ids are not routed');
    assert.ok(!state.json.providers.find((x) => x.provider_id === 'rfx').models.some((m) => m.model_id === 'local-b'),
      'a model the admin unticked does not come back');

    // The id typed by hand still serves after a refresh that did not find it.
    reset('ok');
    const res = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(), body: JSON.stringify({ model: 'typed-by-hand', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(res.status, 200);
    assert.equal(behaviour.hits[0].path, '/v1/chat/completions');
    assert.equal(behaviour.hits[0].model, 'typed-by-hand');

    // A service with no declined list, as every one saved before the field
    // existed: the new ids are still picked up.
    const plain = await panel('/panel/api/custom-providers', {
      method: 'POST',
      body: { provider_id: 'rfp', display_name: 'Nothing declined', base_url: `http://127.0.0.1:${port}/v1`, keyless: true, models: 'local-a' }
    });
    assert.equal(plain.status, 200, JSON.stringify(plain.json));
    const legacy = await panel('/panel/api/custom-providers/rfp/refresh', { method: 'POST' });
    assert.deepEqual(legacy.json.models, ['local-a', 'local-b', 'local-c']);
  } finally {
    behaviour.models = null;
    for (const id of ['rfx', 'rfp']) await panel('/panel/api/custom-providers/' + id, { method: 'DELETE' });
  }

  const unknown = await panel('/panel/api/custom-providers/nope/refresh', { method: 'POST' });
  assert.equal(unknown.status, 404);

  const keyed = await panel('/panel/api/custom-providers', {
    method: 'POST',
    body: { provider_id: 'rfk', display_name: 'No key yet', base_url: `http://127.0.0.1:${port}/v1`, models: 'local-a' }
  });
  assert.equal(keyed.status, 200, JSON.stringify(keyed.json));
  const noKey = await panel('/panel/api/custom-providers/rfk/refresh', { method: 'POST' });
  assert.equal(noKey.status, 400);
  assert.match(noKey.json.error, /no usable key/);
  await panel('/panel/api/custom-providers/rfk', { method: 'DELETE' });
});

test('a refresh fills a service only to its cap, and never at the cost of the models chosen', async () => {
  behaviour.models = Array.from({ length: 205 }, (_, i) => 'big-' + i);
  try {
    const saved = await panel('/panel/api/custom-providers', {
      method: 'POST',
      body: { provider_id: 'big', display_name: 'Big endpoint', base_url: `http://127.0.0.1:${port}/v1`, keyless: true,
        models: 'big-204, typed-by-hand', declined: ['big-0'] }
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.json));

    const out = await panel('/panel/api/custom-providers/big/refresh', { method: 'POST' });
    assert.equal(out.status, 200, JSON.stringify(out.json));
    assert.equal(out.json.added, 198, 'up to the cap and no further');
    assert.equal(out.json.held, 5, 'the rest wait rather than displacing a chosen model');

    const state = await panel('/panel/api/state');
    const ids = state.json.custom_providers.find((x) => x.provider_id === 'big').models.map((m) => m.model_id);
    assert.equal(ids.length, 200);
    assert.deepEqual(ids.slice(0, 2), ['big-204', 'typed-by-hand'], 'the chosen models lead, in the order they were saved');
    assert.ok(!ids.includes('big-0'), 'a declined id stays out');
    assert.ok(!ids.includes('big-199'), 'the first id past the cap was held back');
  } finally {
    behaviour.models = null;
    await panel('/panel/api/custom-providers/big', { method: 'DELETE' });
  }
});

test('declined ids stay with their service through another save and into a backup', async () => {
  const base_url = `http://127.0.0.1:${port}/v1`;
  const saved = await panel('/panel/api/custom-providers', {
    method: 'POST',
    body: { provider_id: 'pick', display_name: 'Picked', base_url, keyless: true, models: 'local-a', declined: 'local-b, local-a, local-b' }
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  // Saving another service rewrites the whole list from the normalised rows.
  const other = await panel('/panel/api/custom-providers', {
    method: 'POST',
    body: { provider_id: 'plain', display_name: 'Nothing declined', base_url, keyless: true, models: 'local-a, local-b' }
  });
  assert.equal(other.status, 200, JSON.stringify(other.json));

  const state = await panel('/panel/api/state');
  const byId = (id) => state.json.custom_providers.find((x) => x.provider_id === id);
  assert.deepEqual(byId('pick').declined, ['local-b'], 'deduplicated, and never an id that is routed');
  assert.deepEqual(byId('plain').declined, []);

  const repo = await import('../src/store/repo.js');
  const rows = JSON.parse((await repo.getSettings(store)).custom_providers);
  assert.deepEqual(rows.find((r) => r.provider_id === 'pick').declined, ['local-b']);
  assert.equal(Object.prototype.hasOwnProperty.call(rows.find((r) => r.provider_id === 'plain'), 'declined'), false,
    'a service with nothing declined is stored as it was before the field existed');

  const backup = await panel('/panel/api/export');
  assert.deepEqual(JSON.parse(backup.json.settings.custom_providers).find((r) => r.provider_id === 'pick').declined, ['local-b']);

  for (const id of ['pick', 'plain']) await panel('/panel/api/custom-providers/' + id, { method: 'DELETE' });
});

test('reports separate direct model traffic and mapped aliases over the last 24 hours', async () => {
  const repo = await import('../src/store/repo.js');
  const alias = 'report-alias-fixture';
  const route = await panel('/panel/api/routes', {
    method: 'POST',
    body: { alias, match: 'paid/paid-1, other/free-1', strategy: 'ordered' }
  });
  assert.equal(route.status, 200, JSON.stringify(route.json));
  const now = Date.now();
  const insert = (requested_model, status, latency_ms, ts = new Date(now).toISOString(), tokens = [0, 0], pair = ['paid', 'paid-1']) =>
    repo.insertRequestLog(store, {
      requested_model, provider_id: pair[0], model_id: pair[1], status,
      latency_ms, stream: true, ts,
      prompt_tokens: tokens[0], completion_tokens: tokens[1]
    });

  try {
    await insert(alias, 200, 100, undefined, [1000, 500]);
    await insert(alias, 503, 300, undefined, [20, 0]);
    await insert('report-direct-fixture', 200, 200, undefined, [10, 5]);
    // A chain may hold several pairs; the split has to name each of them rather
    // than reporting the alias total once per row.
    await insert(alias, 200, 150, undefined, [100, 50], ['other', 'free-1']);
    await insert(alias, 200, 500, new Date(now - 25 * 3600000).toISOString());

    const response = await panel('/panel/api/reports');
    assert.equal(response.status, 200, JSON.stringify(response.json));
    const mapped = response.json.aliases.find((row) => row.alias === alias);
    assert.equal(mapped.requests, 3, 'older than 24h is excluded');
    assert.equal(mapped.success_rate, 66.7);
    assert.equal(mapped.ttft_median_ms, 150);
    assert.equal(mapped.tokens, 1670, 'tokens are summed over the same window');
    const paidPair = mapped.pairs.find((pair) => pair.provider_id === 'paid' && pair.model_id === 'paid-1');
    const otherPair = mapped.pairs.find((pair) => pair.provider_id === 'other' && pair.model_id === 'free-1');
    assert.equal(paidPair.requests, 2, 'the per-pair split counts only that pair');
    assert.equal(paidPair.tokens, 1520);
    assert.equal(paidPair.success_rate, 50);
    assert.equal(otherPair.requests, 1);
    assert.equal(otherPair.tokens, 150);
    assert.ok(!response.json.models.some((row) => row.model === alias), 'mapped names are separated from direct model requests');
    assert.ok(response.json.models.some((row) => row.model === 'report-direct-fixture'));
  } finally {
    await panel('/panel/api/routes/' + alias, { method: 'DELETE' });
  }
});

// End-to-end tests against a mock OpenAI-compatible upstream.
//
// Mocked on purpose: the behaviours that matter most here -- falling back when
// a stream dies before its first token, refusing to fall back after it, relaying
// an upstream 4xx byte-for-byte -- cannot be provoked on demand against a real
// free-tier provider, and a test that only passes when someone else's quota is
// available is not a test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache, normalizeModelKey } from '../src/config.js';
import {
  resetState, snapshot, recordToolFailure, recordToolSuccess, toolDemotion, recordFailure, recordSuccess, claimAttempt, circuitAllows,
  modelAllows, serialize, hydrate, quotaAllows, noteRequest, latencyOf, recordThroughput, throughputOf, FAIL_THRESHOLD, OPEN_MS, MODEL_OPEN_MS, MODEL_OPEN_MAX_MS, CIRCUIT
} from '../src/state.js';
import { rateLimitHint, resetNoUsageOption } from '../src/inference.js';
import { checkRateLimit, resetRateLimits } from '../src/lib/ratelimit.js';
import { probeOpenCircuits, dueProviders, recheckSwitchedOffKeys, nextRecheckAt, recheckSidelinedPairs, dueSidelinedPairs } from '../src/probe.js';
import { hedgeAfterMs, HEDGE_DEFAULT_MS, HEDGE_MIN_MS, HEDGE_MAX_MS, hedgeBudget, resetHedgeBudget, HEDGE_BUDGET_FLOOR } from '../src/inference.js';
import { demoteSlow } from '../src/router.js';
import { buildIndex, resolve, rankAuto, autoProfile, scoreCandidate, PROFILES, tierOf } from '../src/router.js';
import { chainDeadlineMs } from '../src/inference.js';
import { FIRST_BYTE_TIMEOUT_MS, NON_STREAM_TIMEOUT_MS } from '../src/providers/openai.js';
import { resetDedup } from '../src/lib/dedup.js';

const DIR = './test/.tmp';
let upstream, upstreamPort, app, store, apiKey;

// Per-request scripted behaviour, so each test states exactly what the provider
// does rather than depending on ordering.
const behaviour = { mode: 'ok', hits: [] };

function startUpstream() {
  return new Promise((resolve) => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        behaviour.hits.push({ path: req.url, model: body.model, auth: req.headers.authorization || null, body });
        // A service that accepts the connection and then says nothing, for as
        // long as the client is willing to wait. Addressed by path so one
        // upstream can play both the silent service and the live one.
        if (req.url.startsWith('/hang/')) {
          res.on('close', () => { behaviour.aborted = (behaviour.aborted || 0) + 1; });
          return;
        }
        // Slow but alive: answers after 600 ms, well past any test's hedge
        // threshold, so a request that was NOT hedged is told apart by time.
        if (req.url.startsWith('/slow/')) {
          setTimeout(() => {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ id: 'chatcmpl-mock', choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }], usage: { prompt_tokens: 4, completion_tokens: 1 } }));
          }, 600);
          return;
        }

        // Which credential arrived is part of what a test may want to answer on:
        // the shape of a multi-account pool is "this one is banned, these two
        // are not", and the only way to script that is to read the header.
        const mode = typeof behaviour.mode === 'function' ? behaviour.mode(body, req.headers.authorization) : behaviour.mode;

        if (req.url.endsWith('/embeddings')) {
          if (mode === '500') { res.writeHead(500); return res.end('{"error":"boom"}'); }
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({
            object: 'list', model: body.model,
            data: (Array.isArray(body.input) ? body.input : [body.input]).map((_, i) => ({ object: 'embedding', index: i, embedding: [0.1, 0.2, 0.3] })),
            usage: { prompt_tokens: 3, total_tokens: 3 }
          }));
        }

        if (mode === '422-param') {
          // Cohere's live shape, verbatim: it 422s on `parallel_tool_calls`,
          // which Codex sends on every call.
          res.writeHead(422, { 'content-type': 'application/json' });
          return res.end('{"id":"x","message":"unprocessable entity: parallel_tool_calls is not supported"}');
        }
        if (mode === '400-cap') {
          // Cohere's live shape, verbatim.
          res.writeHead(400, { 'content-type': 'application/json' });
          return res.end('{"error_type":"TOO_MANY_TOKENS","id":"x","message":"too many tokens: max tokens must be less than or equal to 8192, the maximum output length for this model - received 32000."}');
        }
        if (mode === '422-tools') {
          res.writeHead(422, { 'content-type': 'application/json' });
          return res.end('{"error":{"message":"tool schema not accepted"}}');
        }
        if (mode === '429') { res.writeHead(429); return res.end('{"error":"slow down"}'); }
        if (mode === '429-retry') { res.writeHead(429, { 'retry-after': '120' }); return res.end('{"error":"slow down"}'); }
        if (mode === '429-daily') { res.writeHead(429); return res.end('{"error":{"message":"You have exceeded your daily limit of 50 requests"}}'); }
        if (mode === 'slow') {
          setTimeout(function () {
            res.writeHead(200, { 'content-type': 'application/json' });
            res.end(JSON.stringify({ id: 'chatcmpl-mock', choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }], usage: { prompt_tokens: 4, completion_tokens: 1 } }));
          }, 150);
          return;
        }
        if (mode === '500') { res.writeHead(500); return res.end('{"error":"boom"}'); }
        if (mode === 'reasoning') {
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ id: 'chatcmpl-mock', choices: [{ index: 0, message: { role: 'assistant', content: 'final answer', reasoning_content: 'first I think, then I answer' }, finish_reason: 'stop' }], usage: { prompt_tokens: 9, completion_tokens: 3 } }));
        }
        if (mode === '502') { res.writeHead(502); return res.end('{"error":"bad gateway"}'); }
        if (mode === '401') { res.writeHead(401); return res.end('{"error":"invalid token"}'); }
        if (mode === '402') { res.writeHead(402); return res.end('{"error":"API key budget too low"}'); }
        if (mode === '404') { res.writeHead(404); return res.end('{"error":"model not found"}'); }
        if (mode === '400' || (mode === '400-once' && behaviour.hits.length <= 1)) {
          res.writeHead(400, { 'content-type': 'application/json' });
          return res.end('{"error":{"message":"Input tag \'adaptive\' found","type":"invalid_request_error"}}');
        }
        if (mode === 'sig400-once' && behaviour.hits.length <= 1) {
          res.writeHead(400, { 'content-type': 'application/json' });
          return res.end('[{"error":{"code":400,"message":"Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly.","status":"INVALID_ARGUMENT"}}]');
        }
        if (mode === 'model400-once' && behaviour.hits.length <= 1) {
          // Freepi's live MVP shape, verbatim: a model verdict in a 400 envelope.
          res.writeHead(400, { 'content-type': 'application/json' });
          return res.end('{"code":"model_not_supported","message":"Only deepseek-v4.1-flash is supported in the MVP","error":{"message":"Only deepseek-v4.1-flash is supported in the MVP","code":"model_not_supported","type":"sponsored_decision_api_error"}}');
        }
        if (mode === 'sig400') {
          res.writeHead(400, { 'content-type': 'application/json' });
          return res.end('[{"error":{"code":400,"message":"Function call is missing a thought_signature in functionCall parts. This is required for tools to work correctly.","status":"INVALID_ARGUMENT"}}]');
        }
        if (mode === 'ok-empty') {
          // 200, well-formed, and silent -- reasoning models that spend the
          // whole budget thinking do exactly this on the turn after a tool.
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({
            id: 'chatcmpl-mock',
            choices: [{ index: 0, message: { role: 'assistant', content: '' }, finish_reason: 'stop' }],
            usage: { prompt_tokens: 4, completion_tokens: 0 }
          }));
        }
        if (mode === 'empty-stream') {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          // 200, headers, then nothing meaningful -- explicitly NOT commitment.
          res.write(': warming up\n\n');
          return res.end();
        }
        if (mode === 'stream-no-done') {
          // Ends cleanly but never says [DONE] and never gives a reason --
          // several free-tier providers do exactly this.
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: {"choices":[{"delta":{"content":"po"}}]}\n\n');
          res.write('data: {"choices":[{"delta":{"content":"ng"}}]}\n\n');
          return res.end();
        }
        if (mode === 'stream-dies') {
          // Tokens, then the connection is destroyed mid-answer.
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: {"choices":[{"delta":{"content":"po"}}]}\n\n');
          setTimeout(() => res.socket.destroy(), 20);
          return;
        }
        if (mode === 'tools') {
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({
            id: 'chatcmpl-mock',
            choices: [{
              index: 0,
              message: {
                role: 'assistant', content: null,
                tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'shell', arguments: '{"cmd":"ls"}' } }]
              },
              finish_reason: 'tool_calls'
            }],
            usage: { prompt_tokens: 9, completion_tokens: 3 }
          }));
        }
        if (mode === 'freeform') {
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({
            id: 'chatcmpl-mock',
            choices: [{
              index: 0,
              message: {
                role: 'assistant', content: null,
                tool_calls: [{ id: 'call_2', type: 'function', function: { name: 'apply_patch', arguments: '{"input":"*** Begin Patch"}' } }]
              },
              finish_reason: 'tool_calls'
            }],
            usage: { prompt_tokens: 9, completion_tokens: 3 }
          }));
        }
        if (mode === 'stream-tools') {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_9","function":{"name":"shell","arguments":"{\\"cmd\\":"}}]}}]}\n\n');
          res.write('data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"ls\\"}"}}]}}]}\n\n');
          res.write('data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":9,"completion_tokens":3}}\n\n');
          res.write('data: [DONE]\n\n');
          return res.end();
        }
        if (mode === 'usage-hang') {
          // Silent before headers while stream_options is attached (Kilo's
          // live habit); answers at once without it.
          if (body.stream_options) {
            setTimeout(() => {
              try {
                res.writeHead(200, { 'content-type': 'text/event-stream' });
                res.write('data: {"choices":[{"delta":{"content":"late"}}]}\n\n');
                res.end();
              } catch (_) {}
            }, 8000);
            return;
          }
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: {"choices":[{"delta":{"content":"po"}}]}\n\n');
          res.write('data: {"choices":[{"delta":{"content":"ng"}}],"usage":{"prompt_tokens":4,"completion_tokens":2}}\n\n');
          res.write('data: [DONE]\n\n');
          return res.end();
        }
        if (mode === 'stream-paced') {
          // First token at once, then a real gap before the rest: time-to-first-
          // byte and generation span are different durations, which is the whole
          // point of measuring throughput separately.
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: {"choices":[{"delta":{"content":"po"}}]}\n\n');
          setTimeout(() => {
            try {
              res.write('data: {"choices":[{"delta":{"content":"ng"}}],"usage":{"prompt_tokens":4,"completion_tokens":20}}\n\n');
              res.write('data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n');
              res.write('data: [DONE]\n\n');
              res.end();
            } catch (_) {}
          }, 200);
          return;
        }
        if (mode === 'stream') {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          // Every real provider names the model on every chunk, so the mock
          // does too: announcing it is what a client reads to know what ran.
          res.write('data: {"model":"' + body.model + '","choices":[{"delta":{"content":"po"}}]}\n\n');
          res.write('data: {"model":"' + body.model + '","choices":[{"delta":{"content":"ng"}}],"usage":{"prompt_tokens":4,"completion_tokens":2}}\n\n');
          res.write('data: {"model":"' + body.model + '","choices":[{"delta":{},"finish_reason":"stop"}]}\n\n');
          res.write('data: [DONE]\n\n');
          return res.end();
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          id: 'chatcmpl-mock',
          choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 4, completion_tokens: 1 }
        }));
      });
    }).listen(0, '127.0.0.1', () => {
      upstreamPort = upstream.address().port;
      resolve();
    });
  });
}

before(async () => {
  await startUpstream();
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/test.db');
  app = createApp({ createStore: () => store });

  // Install, then seed a catalog directly so the tests never touch the network.
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const installRes = await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(installRes.status, 303);

  const repo = await import('../src/store/repo.js');
  // The routing headers are part of what this file asserts; the hidden mode is
  // covered by its own test at the end.
  await repo.setSetting(store, 'hide_upstream', '0');
  await seedCatalog();

  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'test')).key;
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

// The shared catalog. A test that swaps it MUST call seedCatalog() again --
// leaving a private fixture in place silently breaks every test after it,
// which is exactly what happened the first time this file grew one.
async function seedCatalog(providers, aliases) {
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  const repo = await import('../src/store/repo.js');
  await repo.putConfig(store, {
    version: 1,
    generated_at: '2026-01-01T00:00:00Z',
    providers: providers || [
      { provider_id: 'primary', base_url: base, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] },
      { provider_id: 'backup', base_url: base, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] }
    ],
    aliases: aliases || [{ alias: 'claude-mock', match: 'mock-*', strategy: 'round_robin' }]
  });
  resetConfigCache();
}

function reset(mode) {
  behaviour.mode = mode;
  behaviour.hits = [];
  resetState();
  resetDedup();
}

const auth = () => ({ authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' });

/* ---------------- auth ---------------- */

test('rejects a request with no credential', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 401);
});

test('the model list needs no key, so a picker can ask before it has one', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/models');
  assert.equal(r.status, 200, 'discovery is public');
  const body = await r.json();
  assert.equal(body.object, 'list');
  assert.ok(body.data.some((m) => m.id === 'prism'), 'prism is always offered');
  // Codex reads the same answer as `{ models: [...] }`. Its decoder requires
  // every key below -- an Option field may be null, but leaving it out is a
  // decode error, and a failed decode is what sent it looking again forever.
  // Every key Codex 0.177.4's ModelInfo treats as required. Option fields it
  // serializes without a serde default count too -- null is fine, absent is not.
  const required = ['slug', 'display_name', 'description', 'supported_reasoning_levels', 'shell_type',
    'visibility', 'supported_in_api', 'priority', 'availability_nux', 'upgrade', 'support_verbosity',
    'default_verbosity', 'apply_patch_tool_type', 'truncation_policy', 'experimental_supported_tools',
    'tool_mode', 'multi_agent_version'];
  assert.ok(Array.isArray(body.models) && body.models.length, 'the Codex shape is served beside the OpenAI one');
  for (const m of body.models) {
    for (const k of required) assert.ok(k in m, 'Codex needs "' + k + '" on every model');
  }
  assert.equal(body.models[0].slug, 'prism', 'prism leads, as it does in the OpenAI list');
  // A model with no instructions template is rejected by Codex's custom
  // deserializer ("missing both base_instructions and
  // model_messages.instructions_template") -- the decode error behind the
  // endless refetch. Codex asks with ?client_version=, so only its requests
  // carry the template; everyone else keeps the lean list.
  const codex = await app.request('http://t/v1/models?client_version=0.177.4');
  const codexBody = await codex.json();
  for (const m of codexBody.models) {
    const tpl = m.model_messages && m.model_messages.instructions_template;
    assert.ok(typeof tpl === 'string' && tpl.length > 100, 'a Codex request gets a real instructions template on every model');
  }
  assert.ok(!('model_messages' in body.models[0]), 'a plain request is not handed the template it would never read');
  // A stale or revoked key must not turn discovery into a 401 either: the
  // client would retry forever and never recover its cached list.
  const stale = await app.request('http://t/v1/models', { headers: { authorization: 'Bearer tmx_not-a-real-key' } });
  assert.equal(stale.status, 200);
});

test('accepts the credential in x-api-key as well as Authorization', async () => {
  reset('ok');
  const viaHeader = await app.request('http://t/v1/models', { headers: { 'x-api-key': apiKey } });
  assert.equal(viaHeader.status, 200, 'x-api-key must work: Claude Code uses it when ANTHROPIC_API_KEY is set');
  const viaBearer = await app.request('http://t/v1/models', { headers: { authorization: 'Bearer ' + apiKey } });
  assert.equal(viaBearer.status, 200);
});

test('a rejected key is named in the activity log, never logged itself', async () => {
  reset('ok');
  const { issueApiKey } = await import('../src/auth.js');
  const repo = await import('../src/store/repo.js');
  const issued = await issueApiKey(store, 'laptop');
  await repo.revokeApiKey(store, issued.id);

  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + issued.key,
      'content-type': 'application/json',
      'user-agent': 'probe/1.0',
      'cf-connecting-ip': '198.51.100.9'
    },
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 401);

  // The row is written off the response path (defer), so give it a moment.
  let row = null;
  for (let i = 0; i < 50 && !row; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    row = await store.first("SELECT * FROM request_log WHERE error_code = 'auth_failed' ORDER BY id DESC LIMIT 1", []);
  }
  assert.ok(row, 'a rejected credential must still reach Activity');
  assert.equal(row.api_key_id, issued.id, 'the row is tied to the key that was refused');
  assert.match(row.fallback_reason, /revoked key "laptop"/);
  assert.ok(!String(row.fallback_reason).includes(issued.key), 'the key value must never be written down');
  // Who sent it: the address, the endpoint, the agent. Without these the log
  // says "a key was refused" and answers nothing.
  assert.match(String(row.client), /198\.51\.100\.9/);
  assert.match(String(row.client), /POST \/v1\/chat\/completions/);
  assert.match(String(row.client), /probe\/1\.0/);
});

test('a browser preflight is answered instead of 404', async () => {
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'OPTIONS',
    headers: {
      origin: 'https://hopscotch.example',
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'authorization,content-type'
    }
  });
  assert.equal(r.status, 204, 'a browser client shows "Network Error" when this is a 404');
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.match(String(r.headers.get('access-control-allow-headers')), /authorization/i);
});

test('API answers carry CORS, panel pages do not', async () => {
  reset('ok');
  const api = await app.request('http://t/v1/models', { headers: auth() });
  assert.equal(api.headers.get('access-control-allow-origin'), '*');
  // The panel authenticates with cookies; a wildcard there would be a real leak.
  const panel = await app.request('http://t/panel/login');
  assert.equal(panel.headers.get('access-control-allow-origin'), null);
});

/* ---------------- model discovery ---------------- */

test('/v1/models answers directly with id and display_name and no redirect', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/models?limit=1000', { headers: auth() });
  assert.equal(r.status, 200, 'Claude Code treats any redirect as discovery failure');
  const body = await r.json();
  assert.ok(body.data.some((m) => m.id === 'mock-1' && m.display_name));
  assert.ok(!body.data.some((m) => m.id === 'claude-mock'), 'aliases are not listed one by one: they sit behind prism');
  assert.ok(body.data.some((m) => m.id === 'prism'), 'prism is the advertised entry point');
});

test('/v1/models carries context, price and capabilities in OpenRouter\'s shape', async () => {
  reset('ok');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, keyless: true, models: [
      { model_id: 'mock-facts', key: 'mock-facts', free: false, tools: true, vision: true, reasoning: true,
        context_window: 163840, input_price: 0.0000002, output_price: 0.0000008 }
    ] }
  ], []);
  try {
    const r = await app.request('http://t/v1/models?limit=1000', { headers: auth() });
    const row = (await r.json()).data.find((m) => m.id === 'mock-facts');
    assert.ok(row, 'the catalog row is listed');
    // A client written against OpenRouter reads these names, so it gets an
    // answer here instead of a row with only an id in it.
    assert.equal(row.context_length, 163840);
    // The catalog stores USD per 1M with six decimals; OpenRouter's pricing is
    // USD per token, so 0.0000002 per 1M is 2e-13 and comes back as '2e-13'.
    assert.deepEqual(row.pricing, { prompt: '2e-13', completion: '8e-13' });
    assert.deepEqual(row.capabilities, { tools: true, vision: true, reasoning: true });
    assert.deepEqual(row.architecture.input_modalities, ['text', 'image']);
  } finally {
    await seedCatalog();
  }
});

/* ---------------- OpenAI surface ---------------- */

test('OpenAI chat completion round-trips', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).choices[0].message.content, 'pong');
});

/* ---------------- Anthropic surface ---------------- */

test('POST /v1/messages?beta=true routes on the path, not the full URL', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/messages?beta=true', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', max_tokens: 32, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200, 'Claude Code always sends ?beta=true');
  const body = await r.json();
  assert.equal(body.type, 'message');
  assert.equal(body.content[0].text, 'pong');
  assert.equal(body.stop_reason, 'end_turn');
});

test('the adaptive thinking field is stripped before it reaches the upstream', async () => {
  reset('ok');
  await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({
      model: 'claude-mock', max_tokens: 32,
      thinking: { type: 'adaptive' },
      context_management: { edits: [] },
      messages: [{ role: 'user', content: 'hi' }]
    })
  });
  const sent = behaviour.hits[0].body;
  assert.equal(sent.thinking, undefined, 'forwarding thinking 400s every OpenAI-compatible upstream');
  assert.equal(sent.context_management, undefined, 'beta body fields must be dropped with their header');
});

test('Anthropic streaming emits the protocol event sequence', async () => {
  reset('stream');
  const r = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', max_tokens: 32, stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/event-stream/);
  const text = await r.text();
  const events = [...text.matchAll(/^event: (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(events, [
    'message_start', 'content_block_start', 'content_block_delta',
    'content_block_delta', 'content_block_stop', 'message_delta', 'message_stop'
  ]);
  assert.match(text, /"text_delta","text":"po"/);
  assert.match(text, /"stop_reason":"end_turn"/);
});

/* ---------------- Responses surface (Codex) ---------------- */

test('Responses round-trips and answers in the Responses shape', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', input: 'hi', store: false })
  });
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.object, 'response');
  assert.equal(body.status, 'completed');
  assert.ok(body.id.startsWith('resp_'), 'clients key the turn on this id');
  assert.equal(body.output[0].type, 'message');
  assert.equal(body.output[0].content[0].type, 'output_text');
  assert.equal(body.output[0].content[0].text, 'pong');
  assert.equal(body.output_text, 'pong');
  assert.equal(body.usage.input_tokens, 4);
  assert.equal(body.usage.total_tokens, 5);
  assert.equal(body.store, false, 'this gateway keeps no conversation state and must not claim to');
});

test('Responses translates instructions, items and flat tools into a chat body', async () => {
  reset('ok');
  await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({
      model: 'mock-1',
      instructions: 'be terse',
      input: [
        { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'run ls' }] },
        { type: 'function_call', name: 'shell', call_id: 'call_1', arguments: '{"cmd":"ls"}' },
        { type: 'function_call_output', call_id: 'call_1', output: 'a.txt' },
        { type: 'reasoning', id: 'rs_1', summary: [] },
        { role: 'user', content: 'and again' }
      ],
      // Responses puts name/parameters flat on the tool; chat completions nests
      // them. Getting this backwards is a 400 on every upstream.
      tools: [{ type: 'function', name: 'shell', description: 'run', parameters: { type: 'object', properties: {} }, strict: true }],
      tool_choice: 'auto',
      max_output_tokens: 64,
      store: false,
      include: ['reasoning.encrypted_content'],
      prompt_cache_key: 'abc'
    })
  });

  const sent = behaviour.hits[0].body;
  assert.deepEqual(sent.messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool', 'user']);
  assert.equal(sent.messages[0].content, 'be terse', 'instructions are the system turn');
  assert.equal(sent.messages[2].tool_calls[0].id, 'call_1');
  assert.equal(sent.messages[3].tool_call_id, 'call_1', 'the tool result must point back at the call');
  assert.equal(sent.messages[3].content, 'a.txt');
  assert.equal(sent.tools[0].function.name, 'shell', 'the tool must be nested for a chat upstream');
  assert.equal(sent.max_tokens, 64);
  for (const alien of ['store', 'include', 'prompt_cache_key', 'input', 'instructions', 'max_output_tokens']) {
    assert.ok(!(alien in sent), 'Responses-only field ' + alien + ' must not reach a chat upstream');
  }
});

test('Responses streaming ends every turn with response.completed', async () => {
  reset('stream');
  const r = await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', input: 'hi', stream: true })
  });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/event-stream/);
  const text = await r.text();
  const events = [...text.matchAll(/^event: (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(events, [
    'response.created', 'response.in_progress',
    'response.output_item.added', 'response.content_part.added',
    'response.output_text.delta', 'response.output_text.delta',
    'response.output_text.done', 'response.content_part.done', 'response.output_item.done',
    'response.completed'
  ]);
  assert.match(text, /"response\.output_text\.delta"[^\n]*"delta":"po"/);

  // Codex ends a turn on response.completed and on nothing else, and it parses
  // the payload as { id, usage } with id required.
  const completed = JSON.parse(text.split('event: response.completed\ndata: ')[1].split('\n\n')[0]);
  assert.ok(completed.response.id.startsWith('resp_'));
  assert.equal(completed.response.status, 'completed');
  assert.equal(completed.response.usage.input_tokens, 4);
  assert.equal(completed.response.usage.output_tokens, 2);
  assert.equal(completed.response.output[0].content[0].text, 'pong');
});

test('a streaming tool call arrives as a function_call item carrying its call_id', async () => {
  reset('stream-tools');
  const r = await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({
      model: 'mock-1', input: 'ls', stream: true,
      tools: [{ type: 'function', name: 'shell', parameters: { type: 'object', properties: {} } }]
    })
  });
  const text = await r.text();
  const dones = [...text.matchAll(/^event: response\.output_item\.done\ndata: (.+)$/gm)].map((m) => JSON.parse(m[1]));
  assert.equal(dones.length, 1);
  const item = dones[0].item;
  assert.equal(item.type, 'function_call', 'Codex only reads the item, never the argument deltas');
  assert.equal(item.name, 'shell');
  assert.equal(item.call_id, 'call_9', 'the client echoes this back as function_call_output.call_id');
  assert.equal(item.arguments, '{"cmd":"ls"}', 'arguments are a JSON string, not an object');
  assert.match(text, /event: response\.completed/);
});

test('a freeform tool survives the chat upstream and returns as custom_tool_call', async () => {
  reset('freeform');
  const r = await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({
      model: 'mock-1', input: 'patch it',
      tools: [{ type: 'custom', name: 'apply_patch', description: 'edit files' }]
    })
  });
  // A chat upstream has no freeform tool, so it is carried across as a
  // one-property function -- and unwrapped again on the way back.
  const sent = behaviour.hits[0].body;
  assert.equal(sent.tools[0].function.name, 'apply_patch');
  assert.deepEqual(sent.tools[0].function.parameters.required, ['input']);

  const body = await r.json();
  const call = body.output.find((i) => i.type === 'custom_tool_call');
  assert.ok(call, 'a tool declared freeform must come back freeform');
  assert.equal(call.input, '*** Begin Patch', 'the wrapper object must not leak to the client');
  assert.equal(call.call_id, 'call_2');
});

test('a Responses stream that dies mid-answer reports response.failed', async () => {
  reset('stream-dies');
  const r = await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', input: 'hi', stream: true })
  });
  const text = await r.text();
  assert.match(text, /event: response\.failed/,
    'a truncated stream leaves Codex waiting out its idle timeout instead of erroring');
  assert.match(text, /"status":"failed"/);
});

test('a Responses stream is terminated even when the upstream never says [DONE]', async () => {
  reset('stream-no-done');
  const r = await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', input: 'hi', stream: true })
  });
  const text = await r.text();
  assert.match(text, /event: response\.completed/, 'the turn ends on response.completed or it never ends');
});

test('/responses answers without the /v1 prefix too', async () => {
  reset('ok');
  const r = await app.request('http://t/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', input: 'hi' })
  });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).object, 'response');
});

test('an error on the Responses surface uses the Responses error envelope', async () => {
  reset('500');
  const r = await app.request('http://t/v1/responses', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', input: 'hi' })
  });
  assert.equal(r.status, 502);
  const body = await r.json();
  assert.ok(body.error && body.error.message);
  assert.equal(body.error.type, 'server_error');
  assert.ok('param' in body.error, 'SDKs deserialise the error object, not just its message');
});

/* ---------------- failure policy ---------------- */

test('a 4xx is relayed verbatim so client-side capability retry still works', async () => {
  reset('400');
  const r = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', max_tokens: 32, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 400);
  const text = await r.text();
  assert.match(text, /Input tag 'adaptive' found/, 'the upstream wording is what Claude Code matches on');
  assert.equal(behaviour.hits.length, 1, 'a bad request must not be replayed against every provider');
});

test('a 429 parks the key and falls over to the next provider', async () => {
  let calls = 0;
  reset(() => (++calls === 1 ? '429' : 'ok'));
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  assert.equal(behaviour.hits.length, 2, 'the second candidate should have been tried');
});

test('a stream that dies before its first token still falls back', async () => {
  let calls = 0;
  reset(() => (++calls === 1 ? 'empty-stream' : 'stream'));
  const r = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', max_tokens: 32, stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  assert.match(await r.text(), /"text":"po"/);
  assert.equal(behaviour.hits.length, 2, 'HTTP 200 with no content is not commitment');
});

test('every candidate failing produces one error in the surface own format', async () => {
  reset('500');
  const anthropicSurface = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', max_tokens: 32, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(anthropicSurface.status, 502);
  assert.equal((await anthropicSurface.json()).type, 'error');

  reset('500');
  const openaiSurface = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(openaiSurface.status, 502);
  assert.ok((await openaiSurface.json()).error.message);
});

test('an unknown model 404s when no fallback is configured', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'fallback_alias', '');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'no-such-model', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 404);
  assert.equal(behaviour.hits.length, 0, 'a 404 must not cost an upstream call');
  await repo.setSetting(store, 'fallback_alias', 'auto');
});

test('an unknown model routes to auto when the fallback says so', async () => {
  // What makes "base URL + key" enough for a coding agent: Claude Code asks for
  // claude-sonnet-4-5, this catalog carries no such model, and a literal 404
  // would make the gateway look broken on the agent's very first request.
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'fallback_alias', 'auto');
  const r = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-sonnet-4-5', max_tokens: 16, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-tiermux-route'), 'fallback:auto');
  // The substitution must be visible, never silent.
  assert.equal((await r.json()).model, 'mock-1', 'the response must name the model that actually ran');
});

test('a model whose only provider has no key falls through to the fallback', async () => {
  // Seen live: `gpt-4o` matched ChatAnywhere, which the installer had never
  // keyed, and 502'd -- while `claude-sonnet-4-5`, which matched nothing at
  // all, was served by the fallback. Matching an unreachable provider must not
  // be worse than matching nothing.
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'fallback_alias', 'auto');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] },
    // Carries the requested model but has no key configured.
    { provider_id: 'locked', base_url: base, keyless: false, models: [{ model_id: 'gpt-4o', key: 'gpt-4o', free: false }] }
  ], []);

  try {
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'gpt-4o', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(r.status, 200, 'an unreachable match must fall through, not dead-end');
    assert.equal(r.headers.get('x-tiermux-route'), 'fallback:auto');
    assert.equal(r.headers.get('x-tiermux-provider'), 'primary');

    // With no fallback the admin needs to know WHICH service needs a key.
    // Different content on purpose: an identical body would be answered from
    // the dedup cache and assert nothing about routing.
    await repo.setSetting(store, 'fallback_alias', '');
    const strict = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'gpt-4o', messages: [{ role: 'user', content: 'strict mode' }] })
    });
    assert.equal(strict.status, 502);
    const msg = (await strict.json()).error.message;
    assert.match(msg, /locked/);
    assert.match(msg, /no provider key/);
  } finally {
    await repo.setSetting(store, 'fallback_alias', 'auto');
    await seedCatalog();
  }
});

test('installing ships no gateway-wide fallback: an unknown name 404s', async () => {
  // The install default, as install() writes it. A name this gateway does not
  // carry must not be answered by whichever model ranked first -- that is a
  // substitution the caller never asked for, and the setting that allows it
  // is the operator's to switch on.
  const { INSTALL_FALLBACK_ALIAS } = await import('../src/app.js');
  assert.equal(INSTALL_FALLBACK_ALIAS, '');
});

/* ---------------- dedup ---------------- */

test('an identical non-streaming request inside the TTL is answered from cache', async () => {
  reset('ok');
  const send = () => app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'dedup me' }] })
  });
  await send();
  const second = await send();
  assert.equal(second.headers.get('x-tiermux-dedup'), 'hit');
  assert.equal(behaviour.hits.length, 1, 'the provider must only have been called once');
});

/* ---------------- panel ---------------- */

test('the install page never asks for a catalog URL', async () => {
  // Removed on purpose: the catalog belongs to the control plane, so an
  // installer is not asked where it lives. A field here would be a question
  // they have no way to answer.
  rmSync(DIR + '/fresh', { recursive: true, force: true });
  mkdirSync(DIR + '/fresh', { recursive: true });
  const freshStore = createSqliteStore(DIR + '/fresh/fresh.db');
  const freshApp = createApp({ createStore: () => freshStore });
  const html = await (await freshApp.request('http://t/panel/install')).text();
  assert.ok(html.includes('name="username"'));
  assert.ok(!html.includes('config_url'), 'the install form must not carry a config URL field');
  freshStore.close();
});

test('serves inference from the stored catalog while the control plane is unreachable', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200, 'a dead control plane must never stop inference');
});

test('a rate-limited key gets a Retry-After the client can honour', async () => {
  reset('ok');
  const { issueApiKey } = await import('../src/auth.js');
  const limited = (await issueApiKey(store, 'limited', { rpm: 1 })).key;
  const headers = { authorization: 'Bearer ' + limited, 'content-type': 'application/json' };
  const body = JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] });

  const first = await app.request('http://t/v1/chat/completions', { method: 'POST', headers, body });
  assert.equal(first.status, 200);
  const second = await app.request('http://t/v1/chat/completions', { method: 'POST', headers, body: body.replace('hi', 'hi2') });
  assert.equal(second.status, 429);
  assert.ok(Number(second.headers.get('retry-after')) > 0, 'a retry delay nobody receives is the same as no retry delay');
});

test('a masked key round-tripped from the panel does not overwrite the real one', async () => {
  const { resolvePool } = await import('../src/app.js');
  const stored = {
    keys: ['sk-realkey-aaaa', 'sk-realkey-bbbb'],
    meta: [{ label: 'first', off: false, why: '' }, { label: '', off: true, why: 'rejected' }]
  };
  // What the panel actually sends back after the admin adds a third key.
  const sent = [
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022aaaa' },
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022bbbb' },
    { value: 'sk-brand-new', label: 'third' }
  ];
  const out = resolvePool(sent, stored);
  assert.deepEqual(out.map((e) => e.v), ['sk-realkey-aaaa', 'sk-realkey-bbbb', 'sk-brand-new']);
  assert.deepEqual(out.map((e) => e.label), ['first', '', 'third'], 'adding a key keeps the other names');
  assert.deepEqual(out.map((e) => e.off), [false, true, false], 'and keeps the other switches');
  // Removing the first chip must keep the second intact, and a panel that still
  // sends bare strings resolves against the same pool.
  assert.deepEqual(resolvePool(['\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022bbbb'], stored).map((e) => e.v), ['sk-realkey-bbbb']);
  // The switch moves on an explicit ask and never on the absence of one, so a
  // stale panel cannot put a rejected credential back on the wire by renaming.
  assert.equal(resolvePool([{ value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022bbbb', label: 'oops' }], stored)[0].off, true,
    'a rename alone leaves the switch where it is');
  assert.equal(resolvePool([{ value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022bbbb', enable: true }], stored)[0].off, false,
    'and switching on says so');
});

test('the panel carries each key’s name and switch, and never its value', async (t) => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  // Registered before anything can throw: a test that fails half-way through a
  // seeded pool otherwise leaves that pool behind for every test after it.
  t.after(() => repo.putProviderKeys(store, 'primary', []));
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const panel = (path, body) => app.request('http://t' + path, {
    method: body ? 'POST' : 'GET', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined
  });
  const chips = async () => {
    const d = await (await panel('/panel/api/state')).json();
    return d.providers.find((p) => p.provider_id === 'primary').keys;
  };

  await repo.putProviderKeys(store, 'primary', ['sk-personal-1111', 'sk-work-2222']);
  assert.deepEqual((await chips()).map((k) => k.masked), ['\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20221111', '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20222222']);
  assert.deepEqual((await chips()).map((k) => k.off), [false, false], 'a fresh pool is all switchable');

  // What the two new controls send: a name on one chip, the off switch on the
  // other, both as masks -- so a rename cannot retype anyone else's credential.
  await panel('/panel/api/provider-keys', { provider_id: 'primary', keys: [
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20221111', label: 'personal' },
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20222222', off: true }
  ] });
  const after = await chips();
  assert.deepEqual(after.map((k) => k.label), ['personal', ''], 'the name came back');
  assert.deepEqual(after.map((k) => k.off), [false, true], 'and so did the switch');
  assert.deepEqual((await repo.listProviderKeys(store)).find((r) => r.provider_id === 'primary').keys,
    ['sk-personal-1111', 'sk-work-2222'], 'the real values survived a masked save');

  // A save that mentions no switch at all leaves the off one off: the panel only
  // holds masks, and renaming a key is not a statement about its health.
  await panel('/panel/api/provider-keys', { provider_id: 'primary', keys: [
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20221111', label: 'personal' },
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20222222', label: 'work' }
  ] });
  assert.deepEqual((await chips()).map((k) => k.off), [false, true], 'renaming does not re-arm a switched-off key');
  assert.deepEqual((await chips()).map((k) => k.label), ['personal', 'work']);

  await panel('/panel/api/provider-keys', { provider_id: 'primary', keys: [
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20221111' },
    { value: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u20222222', enable: true }
  ] });
  assert.deepEqual((await chips()).map((k) => k.off), [false, false], 'and the installer can put it back');

  const leaked = JSON.stringify(await (await panel('/panel/api/state')).json());
  assert.ok(!leaked.includes('sk-personal-1111') && !leaked.includes('sk-work-2222'),
    'no full provider key leaves storage for the panel');
});

test('a service switched off is removed from routing, aliases included', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'disabled_providers', JSON.stringify(['primary', 'backup']));
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-mock', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 404, 'an alias must not reach a service the admin switched off');
  assert.equal(behaviour.hits.length, 0);
  await repo.setSetting(store, 'disabled_providers', '[]');
});

test('a model switched off is removed from routing, aliases included', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  // Both copies of mock-1 off: nothing left for the alias or the id to reach.
  await repo.setSetting(store, 'disabled_models', JSON.stringify([['primary', 'mock-1'], ['backup', 'mock-1']]));
  for (const model of ['claude-mock', 'mock-1']) {
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model, messages: [{ role: 'user', content: 'off-model ' + model }] })
    });
    assert.equal(r.status, 404, model + ' must not resolve when every copy is switched off');
  }
  assert.equal(behaviour.hits.length, 0, 'no upstream may be called for a switched-off model');
  await repo.setSetting(store, 'disabled_models', '[]');
});

test('switching a model off on one service fails over to the other copy', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'disabled_models', JSON.stringify([['primary', 'mock-1']]));
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-mock', messages: [{ role: 'user', content: 'unique body A' }] })
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-tiermux-provider'), 'backup', 'the remaining copy must serve');
  await repo.setSetting(store, 'disabled_models', '[]');
});

test('auto never picks a switched-off model', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  const base = 'http://127.0.0.1:' + upstreamPort + '/v1';
  try {
    await seedCatalog([
      { provider_id: 'primary', base_url: base, keyless: true, models: [
        { model_id: 'mock-1', key: 'mock-1', free: true, tools: true },
        { model_id: 'solo-1', key: 'solo-1', free: true, tools: true }
      ] },
      { provider_id: 'backup', base_url: base, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] }
    ]);
    await repo.setSetting(store, 'disabled_models', JSON.stringify([['primary', 'solo-1']]));
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'unique body B' }] })
    });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-tiermux-model'), 'mock-1', 'every remaining candidate is mock-1');
  } finally {
    await repo.setSetting(store, 'disabled_models', '[]');
    await seedCatalog();
  }
});

test('a band is chosen by the request, not by the model name: reasoning_effort low serves the small band and says so', async () => {
  reset('ok');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, keyless: true, models: [
      { model_id: 'mock-small', key: 'mock-small', free: true, tools: true, tags: ['small'] },
      { model_id: 'mock-frontier', key: 'mock-frontier', free: true, tools: true, tags: ['frontier'] }
    ] }
  ], []);
  try {
    const list = await app.request('http://t/v1/models?limit=1000', { headers: auth() });
    const body = await list.json();
    const rows = new Map(body.data.map((m) => [m.id, m]));
    assert.equal(rows.get('mock-frontier').tier, 'frontier', 'a picker can badge the band without a second request');
    assert.equal(rows.get('mock-small').tier, 'small');

    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'prism', reasoning_effort: 'low', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-tiermux-model'), 'mock-small', 'the band is a hard filter, not a preference');
    assert.equal(r.headers.get('x-tiermux-tier'), 'small', 'the answer says which band served it');

    // A band cannot be asked for in the model name any more: the spelling is
    // just an unknown model, which lands on the configured fallback like any
    // other unknown name -- never on a band of its own.
    const spelled = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'prism:frontier', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(spelled.headers.get('x-tiermux-route'), 'fallback:auto', 'read as an unknown name, not a profile');
  } finally {
    await seedCatalog();
  }
});

test('/v1/models hides switched-off services, models and dead aliases', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'disabled_providers', JSON.stringify(['backup']));
  await repo.setSetting(store, 'disabled_models', JSON.stringify([['primary', 'mock-1']]));
  try {
    const r = await app.request('http://t/v1/models', { headers: auth() });
    assert.equal(r.status, 200);
    const body = await r.json();
    const ids = body.data.map((m) => m.id);
    assert.ok(!ids.includes('mock-1'), 'the only remaining copy is switched off');
    assert.ok(!body.data.some((m) => m.owned_by === 'backup'), 'a switched-off service must not be listed');
    assert.ok(!ids.includes('claude-mock'), 'an alias with an empty match set must not be listed');
    assert.ok(ids.includes('prism'), 'the virtual model always stays listed');
  } finally {
    await repo.setSetting(store, 'disabled_providers', '[]');
    await repo.setSetting(store, 'disabled_models', '[]');
  }
});

test('the panel model toggle round-trips through the API and the state payload', async () => {
  reset('ok');
  // No session helper exists in this file, so make one: the login form sets
  // the HMAC cookie the same way install did.
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  assert.equal(login.status, 303);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const session = { cookie, 'content-type': 'application/json' };

  const noAuth = await app.request('http://t/panel/api/models/toggle', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"provider":"primary","model":"mock-1"}' });
  assert.equal(noAuth.status, 401);

  const bad = await app.request('http://t/panel/api/models/toggle', { method: 'POST', headers: session, body: '{"provider":"primary"}' });
  assert.equal(bad.status, 400, 'a body without a model must be refused');

  const off = await app.request('http://t/panel/api/models/toggle', { method: 'POST', headers: session, body: JSON.stringify({ provider: 'primary', model: 'mock-1' }) });
  assert.equal(off.status, 200);
  assert.deepEqual(await off.json(), { ok: true, enabled: false });

  const stateRes = await app.request('http://t/panel/api/state', { headers: { cookie } });
  const st = await stateRes.json();
  const primary = st.providers.find((p) => p.provider_id === 'primary');
  assert.equal(primary.models.find((m) => m.model_id === 'mock-1').enabled, false, 'the state payload must report the switch');

  const on = await app.request('http://t/panel/api/models/toggle', { method: 'POST', headers: session, body: JSON.stringify({ provider: 'primary', model: 'mock-1' }) });
  assert.deepEqual(await on.json(), { ok: true, enabled: true });

  const repo = await import('../src/store/repo.js');
  assert.equal((await repo.getSettings(store)).disabled_models, '[]', 'toggling back on must tidy the stored list');
});

test('a toggle for a pair the catalog never carried is stored harmlessly', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];

  const off = await app.request('http://t/panel/api/models/toggle', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'ghost', model: 'nope' }) });
  assert.equal(off.status, 200, 'stale entries are inert, not errors');

  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'unique body C' }] })
  });
  assert.equal(r.status, 200, 'ordinary traffic must not notice');

  const undo = await app.request('http://t/panel/api/models/toggle', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'ghost', model: 'nope' }) });
  assert.deepEqual(await undo.json(), { ok: true, enabled: true });
  assert.equal((await repo.getSettings(store)).disabled_models, '[]');
});

test('the disabled-model parser tolerates garbage and keeps the valid pairs', async () => {
  const { disabledModelMap } = await import('../src/app.js');
  assert.equal(disabledModelMap({}).size, 0);
  assert.equal(disabledModelMap({ disabled_models: 'not json' }).size, 0);
  assert.equal(disabledModelMap({ disabled_models: '{"a":1}' }).size, 0);
  const m = disabledModelMap({ disabled_models: JSON.stringify([[1, 2], ['p', 'm'], 'nope', ['p', 'm2']]) });
  assert.equal(m.size, 1, 'only the valid provider survives');
  assert.deepEqual([...m.get('p')], ['m', 'm2']);
});

test('no panel control is nested inside another control', async () => {
  // The bug this guards: <span role="switch"> lived inside <button class=
  // "svc-head">. Interactive-inside-interactive is invalid HTML and browsers
  // reflow it unpredictably, which is what made the services list render wrong.
  const { CLIENT } = await import('../src/panel/client.js');
  assert.ok(CLIENT.includes('<div class="svc-head">'), 'the service header must be a div, not a button');
  assert.ok(!/<button[^>]*class=.?svc-head/.test(CLIENT), 'the service header must never become a button again');

  // Comments are stripped first: prose about markup is not markup, and a
  // `<button>` written in a comment otherwise pairs with a real close tag far
  // below it. Only nesting is asserted -- on source built by concatenation a
  // tag's own attributes cannot be told apart from its content, so an
  // attribute-level check here would be guesswork.
  const src = CLIENT.replace(/^[ \t]*\/\/.*$/gm, '');
  for (const m of src.matchAll(/<button\b/g)) {
    const close = src.indexOf('</button>', m.index);
    assert.ok(close > m.index, 'every button template must close');
    assert.ok(!/<button\b/.test(src.slice(m.index + 7, close)), 'a button must not contain another button');
  }
});

/* ---------------- failover policy by status code ---------------- */

test('a 402 or 401 fails over instead of being blamed on the caller', async () => {
  // Seen live: Pollinations answered 402 "API key budget too low" and the old
  // classification handed it straight to the client. A caller cannot top up
  // our account, so this is ours to absorb while another candidate remains.
  for (const code of ['402', '401', '404']) {
    let calls = 0;
    reset(() => (++calls === 1 ? code : 'ok'));
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi ' + code }] })
    });
    assert.equal(r.status, 200, code + ' must fail over, not reach the caller');
    assert.equal(behaviour.hits.length, 2, code + ' should have tried the second candidate');
  }
});

test('a 402 parks the key until reset, so auto stops landing on the broke account', async (t) => {
  // Seen live: Pollinations answered 402 "API key budget too low" on every
  // request. The verdict blames nobody, which is right for failover -- but it
  // also remembered nothing, so `auto` ranked the free service first again on
  // the very next request and burned an attempt re-proving the wallet was
  // still empty, all day. The park (like a daily-quota 429: until UTC
  // midnight) plus the reachability filter fix both halves.
  reset('ok');
  const repo = await import('../src/store/repo.js');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  t.after(async () => { await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] },
    { provider_id: 'backup', base_url: base, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] }
  ]);
  await repo.putProviderKeys(store, 'primary', ['sk-broke-1']);
  // Catalog order puts primary first for a named model; a request carrying a
  // provider key is primary's, a keyless attempt sends none. The harness hands
  // the mode function the Authorization header, not the request.
  reset((body, upstreamAuth) => (upstreamAuth ? '402' : 'ok'));
  const named = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(named.status, 200, 'the keyless provider still serves');
  assert.equal(behaviour.hits.length, 2, 'the first request still gives primary its one try');

  // The park is in effect now. `auto` must go straight to the live provider.
  // behaviour only: reset() would call resetState() and wipe the park this
  // test exists to verify.
  behaviour.mode = (body, upstreamAuth) => (upstreamAuth ? '402' : 'ok');
  behaviour.hits = [];
  const next = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'hi again' }] })
  });
  assert.equal(next.status, 200);
  assert.equal(behaviour.hits.length, 1, 'a parked account is not attempted again');
  assert.equal(behaviour.hits[0].auth, null, 'and the request went to the keyless provider');

  // The picker agrees with the router: no models from the parked account.
  const list = await (await app.request('http://t/v1/models', { headers: auth() })).json();
  assert.equal(list.data[0].id, 'prism', 'prism leads the list');
  assert.ok(!list.data.some((m) => m.owned_by === 'primary'), 'a provider whose every key is parked is not listed');
  assert.ok(list.data.some((m) => m.owned_by === 'backup'), 'the servable provider stays listed');
});

test('a failed pair goes to the back and gets one last try after the others', async (t) => {
  // Every candidate 502s. The old chain tried each once and gave up; now the
  // failing pair is re-queued at the back, so the chain wraps around -- each
  // service twice, in order -- before the caller is told. A wobble is answered
  // by the retry; a real outage has cost only last place, never a place ahead
  // of a healthy service.
  reset('502');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  t.after(() => seedCatalog());
  await seedCatalog([
    { provider_id: 'primary', base_url: base, keyless: true, models: [{ model_id: 'mock-p', key: 'mock-p', free: true }] },
    { provider_id: 'backup', base_url: base, keyless: true, models: [{ model_id: 'mock-b', key: 'mock-b', free: true }] }
  ], [{ alias: 'both', match: 'mock-*', strategy: 'round_robin' }]);
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'both', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 502, 'every candidate failed -- the caller is told');
  assert.deepEqual(behaviour.hits.map((h) => h.model),
    ['mock-p', 'mock-b', 'mock-p', 'mock-b'],
    'each pair is tried, then the failed ones are tried again in the same order');
});

test('a 400 still reaches the caller verbatim', async () => {
  reset('400');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 400);
  assert.equal(behaviour.hits.length, 1, 'a malformed request must not be replayed across providers');
});

test('classify sorts codes by whose fault they are', async () => {
  const { classify, VERDICT } = await import('../src/providers/openai.js');
  assert.equal(classify(200), VERDICT.OK);
  assert.equal(classify(400), VERDICT.CALLER);
  assert.equal(classify(422), VERDICT.CALLER);
  assert.equal(classify(401), VERDICT.BAD_KEY);
  // 403 is "this key may not call this model or region": a refusal of the
  // model, not a verdict on the credential. It must never switch a key off.
  assert.equal(classify(403), VERDICT.UNAVAILABLE);
  assert.equal(classify(402), VERDICT.UNAVAILABLE);
  assert.equal(classify(404), VERDICT.UNAVAILABLE);
  assert.equal(classify(408), VERDICT.TRANSIENT);
  assert.equal(classify(429), VERDICT.RATE_LIMIT);
  assert.equal(classify(500), VERDICT.SERVER);
  assert.equal(classify(529), VERDICT.SERVER, "Anthropic's overloaded code is a server problem");
  assert.equal(classify(499), VERDICT.UNAVAILABLE, 'an unnamed 4xx is not the caller\'s to fix');
});

test('unsupportedParam names only optional knobs we actually sent', async () => {
  const { unsupportedParam } = await import('../src/providers/openai.js');

  // The live Cohere rejection that broke every Codex request.
  assert.equal(
    unsupportedParam('unprocessable entity: parallel_tool_calls is not supported',
      { model: 'm', parallel_tool_calls: false }),
    'parallel_tool_calls');

  // Named in the error but never sent: not ours to drop.
  assert.equal(
    unsupportedParam('parallel_tool_calls is not supported', { model: 'm' }),
    null);

  // Sent but not named: the provider is unhappy about something else.
  assert.equal(
    unsupportedParam('messages[0].content must be a string',
      { model: 'm', parallel_tool_calls: false }),
    null);

  // Never droppable, however loudly the provider complains: dropping these
  // would send a different request than the caller asked for.
  for (const field of ['messages', 'tools', 'tool_choice', 'response_format']) {
    assert.equal(
      unsupportedParam(field + ' is not supported', { model: 'm', [field]: [] }),
      null, field + ' must never be dropped');
  }
});

test('a provider that rejects parallel_tool_calls is retried without it, not failed', async () => {
  reset(null);
  // 422 while the knob is present; a normal answer once it is gone. This is
  // exactly Cohere-at-rank-1 against Codex.
  behaviour.mode = (body) => (body.parallel_tool_calls !== undefined ? '422-param' : 'tools');

  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({
      model: 'prism',
      messages: [{ role: 'user', content: 'ls' }],
      parallel_tool_calls: false,
      tools: [{ type: 'function', function: { name: 'shell', parameters: { type: 'object', properties: {} } } }]
    })
  });

  assert.equal(r.status, 200, 'the caller must not see the provider\'s 422');
  const json = await r.json();
  assert.equal(json.choices[0].finish_reason, 'tool_calls');

  assert.equal(behaviour.hits.length, 2, 'one rejected call, one retry');
  assert.equal(behaviour.hits[0].body.parallel_tool_calls, false);
  assert.equal(behaviour.hits[1].body.parallel_tool_calls, undefined, 'the retry drops only the offending knob');
  assert.ok(behaviour.hits[1].body.tools, 'and keeps everything that carries intent');
  assert.equal(behaviour.hits[0].model, behaviour.hits[1].model, 'the router\'s choice still stands');
});

test('outputCap reads the ceiling a provider names, and only lowers', async () => {
  const { outputCap } = await import('../src/providers/openai.js');
  const cohere = 'too many tokens: max tokens must be less than or equal to 8192, the maximum output length for this model - received 32000.';

  assert.deepEqual(outputCap(cohere, { max_tokens: 32000 }), { field: 'max_tokens', cap: 8192 });
  assert.deepEqual(
    outputCap('max_tokens is too large: 32000. This model supports at most 16384 completion tokens',
      { max_completion_tokens: 32000 }),
    { field: 'max_completion_tokens', cap: 16384 });

  // Already under the ceiling: the 400 is about something else entirely.
  assert.equal(outputCap(cohere, { max_tokens: 4096 }), null);
  // No budget was sent, so there is nothing to clamp.
  assert.equal(outputCap(cohere, { model: 'm' }), null);
  // A number in an unrelated sentence must never be mistaken for a ceiling.
  assert.equal(outputCap('rate limit of 20 requests per minute', { max_tokens: 32000 }), null);
});

test('a provider that caps output tokens is retried clamped, not failed', async () => {
  reset(null);
  behaviour.mode = (body) => (body.max_tokens > 8192 ? '400-cap' : 'ok');

  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', max_tokens: 32000, messages: [{ role: 'user', content: 'hi' }] })
  });

  assert.equal(r.status, 200, 'the caller must not see the provider\'s 400');
  assert.equal(behaviour.hits.length, 2, 'one rejected call, one clamped retry');
  assert.equal(behaviour.hits[0].body.max_tokens, 32000);
  assert.equal(behaviour.hits[1].body.max_tokens, 8192, 'clamped to exactly what the provider named');
  assert.equal(behaviour.hits[0].model, behaviour.hits[1].model, 'the router\'s choice still stands');
});

test('a tool request refused by one provider fails over instead of 4xxing the caller', async () => {
  reset('422-tools');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({
      model: 'prism',
      messages: [{ role: 'user', content: 'ls' }],
      tools: [{ type: 'function', function: { name: 'shell', parameters: { type: 'object', properties: {} } } }]
    })
  });
  // Every candidate refuses, so an error is right -- but only after the others
  // were actually tried, and as a gateway error rather than a bare passthrough.
  assert.ok(behaviour.hits.length > 1, 'must try more than the first provider, saw ' + behaviour.hits.length);
  assert.equal(r.status, 502);
});

test('a plain chat request still trusts a 4xx and does not fan it out', async () => {
  reset('400');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 400, 'no tools, no droppable knob: the caller owns this one');
  assert.equal(behaviour.hits.length, 1, 'and it is not repeated against every provider');
});

/* ---------------- auto ---------------- */

test('auto picks a model and reports which one answered', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-tiermux-route'), 'auto');
  assert.equal(r.headers.get('x-tiermux-model'), 'mock-1');
  assert.ok(r.headers.get('x-tiermux-provider'));
  // The body must name the model that ran, not the word "auto" -- otherwise
  // the caller can never reproduce the run.
  assert.equal((await r.json()).model, 'mock-1');
});

test('prism is offered in the model list and accepts vendor spellings', async () => {
  reset('ok');
  const list = await (await app.request('http://t/v1/models', { headers: auth() })).json();
  assert.ok(list.data.some((m) => m.id === 'prism'), 'a client picker should offer prism');
  assert.ok(!list.data.some((m) => m.id === 'auto'), 'auto is no longer advertised');

  const { isAutoName } = await import('../src/router.js');
  for (const n of ['prism', 'PRISM', 'openrouter/prism', 'tiermux/prism']) {
    assert.ok(isAutoName(n), n + ' should route as the dynamic entry point');
  }
  for (const n of ['auto', 'AUTO', 'openrouter/auto', 'default', 'fusion', 'dynamic']) {
    assert.ok(!isAutoName(n), n + ' no longer resolves — prism is the only dynamic name');
  }
  assert.ok(!isAutoName('automatic-1111'), 'a real model name must not be swallowed by prism');
});

test('auto on the Anthropic surface names the model that answered', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', max_tokens: 32, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).model, 'mock-1');
});

test('a streamed auto response announces the model that ran, not "auto"', async () => {
  reset('stream');
  const r = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', max_tokens: 32, stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /"model":"mock-1"/, 'message_start must name the real model');
  assert.ok(!/"model":"auto"/.test(text), 'the stream and the response header must not disagree');
});

test('a reasoning-only stream counts as alive at the commit point', async () => {
  // Reasoning models emit `reasoning` deltas with an empty `content` for a long
  // time before their first visible token. If that does not count as alive, the
  // commit-point budget expires on a healthy provider and the request fails
  // over -- abandoning a good answer and paying for a second generation.
  const { hasMeaningfulPayload } = await import('../src/providers/stream.js');
  const reasoning = 'data: {"choices":[{"delta":{"content":"","reasoning":"The user"}}]}';
  assert.ok(hasMeaningfulPayload(reasoning), 'a reasoning delta means the provider is generating');

  assert.ok(!hasMeaningfulPayload('data: {"choices":[{"delta":{}}]}'), 'an empty delta is not commitment');
  assert.ok(!hasMeaningfulPayload(': keep-alive'), 'a heartbeat is not commitment');
  assert.ok(!hasMeaningfulPayload('data: [DONE]'), 'a bare DONE is not commitment');
  assert.ok(hasMeaningfulPayload('data: {"choices":[{"delta":{"content":"hi"}}]}'));
});

test('the OpenAI paths work with or without /v1 in the base URL', async () => {
  // Kilo Code (and others) report any non-200 during setup as "Authentication
  // failed", so a 404 from a missing /v1 sends the installer hunting a key
  // problem that does not exist.
  reset('ok');
  const bare = await app.request('http://t/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'bare path' }] })
  });
  assert.equal(bare.status, 200);
  assert.equal((await bare.json()).choices[0].message.content, 'pong');

  const bareModels = await app.request('http://t/models', { headers: auth() });
  assert.equal(bareModels.status, 200);
  assert.ok((await bareModels.json()).data.length);
});

test('a rejected credential reaches the activity log', async () => {
  // The one failure an admin most needs to see, and the one that used to be
  // invisible: the throw happened before any logging ran.
  const repo = await import('../src/store/repo.js');
  const before = (await repo.recentRequestLog(store, 5)).length;
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: { authorization: 'Bearer tmx_not_a_real_key', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 401);
  await new Promise((res) => setTimeout(res, 30)); // the write is deferred off the response path
  const after = await repo.recentRequestLog(store, 5);
  assert.ok(after.length >= before, 'the rejection must be recorded');
  assert.ok(after.some((e) => e.status === 401), 'a 401 must appear in Activity');
});

test('a 404 on an api-shaped path explains the base-URL rule', async () => {
  const r = await app.request('http://t/v1/chat/completion', { method: 'POST', headers: auth(), body: '{}' });
  assert.equal(r.status, 404);
  const r2 = await app.request('http://t/chat/completions', { method: 'GET', headers: auth() });
  const msg = (await r2.json()).error.message;
  assert.match(msg, /base URL/, 'the 404 should name the fix, not just the failure');
});

test('the install page locks once an admin exists', async () => {
  const r = await app.request('http://t/panel/install', { redirect: 'manual' });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/panel/login');
});

test('the panel API refuses an unauthenticated caller', async () => {
  const r = await app.request('http://t/panel/api/state');
  assert.equal(r.status, 401);
});

test('count_tokens answers without touching a provider', async () => {
  reset('ok');
  const r = await app.request('http://t/v1/messages/count_tokens', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hello world' }] })
  });
  assert.equal(r.status, 200);
  assert.ok((await r.json()).input_tokens > 0);
  assert.equal(behaviour.hits.length, 0);
});

test('an OpenAI stream that ends without [DONE] is terminated for the client', async () => {
  // Kilo Code and every other OpenAI-compatible client read a stream that stops
  // without a terminator as a truncated answer: "Response ended unexpectedly
  // and may be incomplete". The upstream finished; the gateway has to say so.
  reset('stream-no-done');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /"content":"po"/, 'the upstream bytes must still pass through untouched');
  assert.match(text, /"finish_reason":"stop"/, 'a stream with no reason at all gets one');
  assert.ok(text.trimEnd().endsWith('data: [DONE]'), 'the last frame must be the terminator');
});

test('an OpenAI stream that dies mid-answer reports why instead of truncating', async () => {
  reset('stream-dies');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /"content":"po"/, 'what did arrive is kept');
  assert.match(text, /upstream stream failed/, 'the client is told the answer was cut short');
  // Deliberately NOT a finish_reason: the answer did not finish, and saying
  // "stop" would report a complete message.
  assert.ok(!/"finish_reason":"stop"/.test(text), 'a broken stream must not claim it stopped normally');
  assert.ok(text.trimEnd().endsWith('data: [DONE]'), 'the stream still has to end');
});

test('a well-behaved stream is passed through without a second terminator', async () => {
  reset('stream');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  const text = await r.text();
  assert.equal(text.match(/data: \[DONE\]/g).length, 1, 'exactly one terminator');
  assert.equal(text.match(/"finish_reason":"stop"/g).length, 1, 'no synthetic duplicate');
});

/* ---------------- the activity log ---------------- */

test('the request log filters on the server, not on the last page of rows', async () => {
  const repo = await import('../src/store/repo.js');
  // 120 rows, so anything that filters "the most recent 100" in the browser
  // cannot see the failure hiding underneath them.
  for (let i = 0; i < 120; i++) {
    await repo.insertRequestLog(store, {
      requested_model: 'mock-1', provider_id: 'primary', model_id: 'mock-1',
      status: 200, latency_ms: 10, stream: false, format: 'openai'
    });
  }
  await repo.insertRequestLog(store, {
    requested_model: 'needle-model', provider_id: 'primary', model_id: 'needle-model',
    status: 502, latency_ms: 9, stream: true, format: 'anthropic'
  });
  for (let i = 0; i < 120; i++) {
    await repo.insertRequestLog(store, {
      requested_model: 'mock-1', provider_id: 'primary', model_id: 'mock-1',
      status: 200, latency_ms: 10, stream: false, format: 'openai'
    });
  }

  const failed = await repo.searchRequestLog(store, { status: 'failed', limit: 100 });
  assert.ok(failed.some((r) => r.requested_model === 'needle-model'),
    'a failure 120 rows back must still be findable');
  assert.ok(failed.every((r) => r.status == null || r.status < 200 || r.status >= 300));

  const byName = await repo.searchRequestLog(store, { q: 'needle', limit: 100 });
  assert.equal(byName.length, 1);

  const streaming = await repo.searchRequestLog(store, { stream: true, limit: 100 });
  assert.ok(streaming.every((r) => r.stream === 1));

  const anthropicOnly = await repo.searchRequestLog(store, { format: 'anthropic', limit: 100 });
  assert.ok(anthropicOnly.every((r) => r.format === 'anthropic'));

  // A search term is never concatenated into the SQL.
  const hostile = await repo.searchRequestLog(store, { q: "%' OR 1=1 --", limit: 100 });
  assert.equal(hostile.length, 0, 'the search term is a parameter, not SQL');
});

test('the request log is trimmed rather than growing without bound', async () => {
  const repo = await import('../src/store/repo.js');
  const before = (await store.first('SELECT COUNT(*) AS n FROM request_log', [])).n;
  assert.ok(before > 200, 'the previous test left rows to trim');

  await repo.trimRequestLog(store, 200);
  const after = (await store.first('SELECT COUNT(*) AS n FROM request_log', [])).n;
  assert.ok(after <= 201, 'trimming must actually bound the table, got ' + after);

  // The floor is deliberate: a caller asking to keep 5 rows would throw away
  // the window the dashboard charts, so anything under 100 is read as 100.
  await repo.trimRequestLog(store, 5);
  const floored = (await store.first('SELECT COUNT(*) AS n FROM request_log', [])).n;
  assert.equal(floored, 100, 'keep is floored at 100 rows, not honoured literally');

  // The rows that survive are the recent ones -- an admin looking at Activity
  // wants the last hour, not the first.
  const rows = await repo.recentRequestLog(store, 5);
  assert.ok(rows.length > 0);
});

test('activity filters by requested name on the server, not on the page of rows', async () => {
  const repo = await import('../src/store/repo.js');
  const marker = 'requested-filter-fixture';
  const insert = (requested_model) => repo.insertRequestLog(store, {
    requested_model, provider_id: 'primary', model_id: 'mock-1',
    status: 200, latency_ms: 10, stream: false, format: 'openai'
  });
  // Older than the filter's page, in both directions, so a browser-side filter
  // over the newest 100 rows cannot find it.
  for (let i = 0; i < 120; i++) await insert('mock-1');
  await insert(marker);
  for (let i = 0; i < 120; i++) await insert('mock-1');

  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', {
    method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];

  const byName = await app.request('http://t/panel/api/logs?requested=' + encodeURIComponent(marker), { headers: { cookie } });
  assert.equal(byName.status, 200);
  const filtered = await byName.json();
  assert.equal(filtered.entries.length, 1, 'the exact requested name is matched');
  assert.equal(filtered.entries[0].requested_model, marker);
  assert.ok(filtered.requested_names.includes(marker), 'the filter offers names the log actually holds');
  assert.ok(filtered.requested_names.includes('mock-1'));

  // A search term is not the filter: the two boxes answer different questions
  // and must not be conflated server-side.
  const searched = await app.request('http://t/panel/api/logs?q=' + encodeURIComponent(marker), { headers: { cookie } });
  assert.equal((await searched.json()).entries.length, 1);
});

test('a metered service reports its declared quota spend without inventing a denominator', async () => {
  reset('ok');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'metered', base_url: base, keyless: true, rpm: 10, rpd: 100,
      models: [{ model_id: 'metered-1', key: 'metered-1' }] },
    { provider_id: 'unmetered', base_url: base, keyless: true,
      models: [{ model_id: 'mock-1', key: 'mock-1' }] }
  ], []);

  try {
    // Two attempts on the pair, each against the keyless pool's one slot --
    // the same counters the request path and the pool's quota skip read.
    noteRequest('metered', 'metered-1', 0);
    noteRequest('metered', 'metered-1', 0);

    const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
    const login = await app.request('http://t/panel/login', {
      method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const state = await (await app.request('http://t/panel/api/state', { headers: { cookie } })).json();

    const metered = state.providers.find((p) => p.provider_id === 'metered');
    assert.ok(metered.quota, 'a service that declares a ceiling carries a quota object');
    assert.deepEqual(metered.quota, {
      rpm: 10, rpd: 100, shares: 1,
      minute_used: 2, day_used: 2, minute_limit: 10, day_limit: 100
    });
    assert.equal(state.providers.find((p) => p.provider_id === 'unmetered').quota, null,
      'a service with no declared ceiling says nothing rather than showing 0/0');
  } finally {
    await seedCatalog();
    resetState();
  }
});

/* ---------------- tool-loop health (agent round-trips) ---------------- */


// The exact shape ZCode / Claude Code sends on the turn after a tool call ran:
// the assistant's tool_use echoed back, the result attached, history continued.
const TOOL_ROUND_TRIP = {
  model: 'mock-1',
  max_tokens: 64,
  messages: [
    { role: 'user', content: 'weather in Dhaka?' },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'call_1', name: 'get_weather', input: { city: 'Dhaka' } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_1', content: '28C, sunny' }] }
  ]
};

test('a thought_signature 400 on a tool round-trip fails over instead of blaming the caller', async () => {
  reset('sig400-once');
  const r = await app.request('http://t/v1/messages', { method: 'POST', headers: auth(), body: JSON.stringify(TOOL_ROUND_TRIP) });
  assert.equal(r.status, 200, 'a provider-specific tool-history rejection must not reach the client when a backup can serve');
  assert.equal(behaviour.hits.length, 2, 'exactly one failover: primary rejected the history, backup served');
  assert.equal((await r.json()).content[0].text, 'pong');

  const primary = snapshot().find((s) => s.provider_id === 'primary');
  assert.ok(primary.tool_fail_count >= 1, 'the failed round-trip is remembered against the provider');
  assert.ok(primary.tool_demoted_until, 'the provider is inside the tool demotion window');
});

test('the same 400 without a tool history is still the caller\'s fault', async () => {
  reset('sig400');
  const r = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', max_tokens: 32, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 400, 'the exception must stay narrow: no tool history, no failover');
  assert.match(await r.text(), /thought_signature/, 'the upstream wording is relayed verbatim');
  assert.equal(behaviour.hits.length, 1, 'a genuine caller error must not be retried');
});

test('a model_not_supported 400 fails over on plain chat -- it is the pair, not the caller', async () => {
  reset('model400-once');
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(r.status, 200, 'auto chose the candidate Freepi rejects; the next candidate must serve instead of relaying a 400');
  assert.equal(behaviour.hits.length, 2, 'exactly one failover: first candidate refused the model, backup served');
  // Neither upstream call may ever carry the literal name `auto` -- the router
  // replaces it with the candidate's own model id before anything is sent.
  assert.ok(behaviour.hits.every((h) => h.model && h.model !== 'auto'), 'the requested name is never forwarded upstream');
  const refusedPair = snapshot().some((s) => (s.models || []).some((m) => m.model_id === 'mock-1' && m.fail_count >= 1));
  assert.ok(refusedPair, 'the refusing pair is recorded against, so auto stops leading with it');
});

test('any 400 on a tool round-trip fails over -- not only the thought_signature wording', async () => {
  reset('400-once');
  const r = await app.request('http://t/v1/messages', { method: 'POST', headers: auth(), body: JSON.stringify(TOOL_ROUND_TRIP) });
  assert.equal(r.status, 200, 'the history was already served once, so a 400 here is provider handling, not caller error');
  assert.equal(behaviour.hits.length, 2, 'primary refused the history, backup served it');
});

test('when every candidate refuses the tool history the caller still gets an error', async () => {
  seedCatalog([
    { provider_id: 'solo', base_url: `http://127.0.0.1:${upstreamPort}/v1`, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] }
  ]);
  reset('sig400');
  const r = await app.request('http://t/v1/messages', { method: 'POST', headers: auth(), body: JSON.stringify(TOOL_ROUND_TRIP) });
  assert.ok(r.status >= 400, 'an unusable tool history must surface as an error, never as silence');
  assert.equal(behaviour.hits.length, 1, 'the single provider was tried');
  await seedCatalog();
});

test('a 200 with an empty answer after a tool result still counts against the provider', async () => {
  reset('ok-empty');
  const r = await app.request('http://t/v1/messages', { method: 'POST', headers: auth(), body: JSON.stringify(TOOL_ROUND_TRIP) });
  assert.equal(r.status, 200, 'an empty reply is relayed, not judged');
  const primary = snapshot().find((s) => s.provider_id === 'primary');
  assert.ok(primary.tool_fail_count >= 1, 'but the wobbled loop is remembered for ranking');
});

test('auto demotes a model that failed a tool round-trip -- that model, for tool traffic only', async () => {
  reset('ok');
  const index = buildIndex({ providers: [
    { provider_id: 'primary', keyless: true, models: [{ model_id: 'm', key: 'm', free: true, tools: true, context_window: 128000 }] },
    { provider_id: 'backup', keyless: true, models: [{ model_id: 'm', key: 'm', free: true, tools: true, context_window: 128000 }] }
  ], aliases: [] });

  recordToolFailure('primary', 'm');
  assert.ok(toolDemotion('primary', 'm') > 0, 'the demotion window is open for the pair that wobbled');
  assert.equal(toolDemotion('backup', 'm'), 0, 'an untested provider keeps its standing');

  const toolsOrder = resolve(index, 'prism', { needTools: true, providerKeys: new Map() }).candidates;
  assert.equal(toolsOrder[0].provider.provider_id, 'backup', 'the burnt pair ranks below the untested one');

  const plainOrder = resolve(index, 'prism', { providerKeys: new Map() }).candidates;
  assert.ok(plainOrder.some((c) => c.provider.provider_id === 'primary'), 'plain chat still considers it at all');
});

test('a tool failure demotes one model, not its siblings on the same service', async () => {
  reset('ok');
  const index = buildIndex({ providers: [
    { provider_id: 'solo', keyless: true, models: [
      { model_id: 'm-sick', key: 'm-sick', free: true, tools: true, context_window: 128000 },
      { model_id: 'm-ok', key: 'm-ok', free: true, tools: true, context_window: 128000 }
    ] }
  ], aliases: [] });

  recordToolFailure('solo', 'm-sick');
  assert.ok(toolDemotion('solo', 'm-sick') > 0, 'the pair that wobbled is demoted');
  assert.equal(toolDemotion('solo', 'm-ok'), 0, 'the sibling that never failed keeps its full standing');

  const order = resolve(index, 'prism', { needTools: true, providerKeys: new Map() }).candidates;
  assert.equal(order[0].model.model_id, 'm-ok', 'tool traffic is led by the healthy model of the same provider');
  assert.equal(order[1].model.model_id, 'm-sick', 'the wobbled pair stays in the chain, behind it -- a flaky tool model still beats none');

  recordToolSuccess('solo', 'm-sick');
  assert.equal(toolDemotion('solo', 'm-sick'), 0, 'one good round-trip clears the pair\'s record');
});


/* ---------------- recovery: circuit breaker ---------------- */

function openCircuit(pid, now) {
  for (let i = 0; i < FAIL_THRESHOLD; i++) recordFailure(pid, 0, 'server', 'HTTP 500', { nowMs: now, modelId: 'm' });
}

test('the open window doubles on every consecutive re-open and is capped', () => {
  resetState();
  const t0 = 1000000;
  openCircuit('p', t0);
  let h = snapshot().find((x) => x.provider_id === 'p');
  assert.equal(h.circuit, 'OPEN');
  assert.equal(Date.parse(h.cooldown_until) - t0, OPEN_MS);

  // Cooldown passes; the probe fails; the second window is twice as long.
  const t1 = t0 + OPEN_MS + 1;
  assert.equal(claimAttempt('p', t1), true);
  recordFailure('p', 0, 'server', 'HTTP 500', { nowMs: t1, modelId: 'm' });
  h = snapshot().find((x) => x.provider_id === 'p');
  assert.equal(Date.parse(h.cooldown_until) - t1, OPEN_MS * 2);

  // Many more re-opens: never longer than the cap.
  let t = t1;
  for (let i = 0; i < 12; i++) {
    t = Date.parse(snapshot().find((x) => x.provider_id === 'p').cooldown_until) + 1;
    claimAttempt('p', t);
    recordFailure('p', 0, 'server', 'HTTP 500', { nowMs: t, modelId: 'm' });
  }
  h = snapshot().find((x) => x.provider_id === 'p');
  assert.equal(Date.parse(h.cooldown_until) - t, 30 * 60 * 1000);

  // One success resets the escalation entirely.
  recordSuccess('p', 0, { modelId: 'm' });
  openCircuit('p', t);
  assert.equal(Date.parse(snapshot().find((x) => x.provider_id === 'p').cooldown_until) - t, OPEN_MS);
});

test('a half-open circuit admits one probe at a time', () => {
  resetState();
  const t0 = 5000000;
  openCircuit('p', t0);
  assert.equal(circuitAllows('p', t0 + 10), false);
  const t1 = t0 + OPEN_MS + 1;
  assert.equal(circuitAllows('p', t1), true, 'cooldown over: the ranking sees it as admissible');
  assert.equal(claimAttempt('p', t1), true, 'the first attempt takes the probe slot');
  assert.equal(claimAttempt('p', t1 + 5), false, 'a concurrent attempt does not pile on');
  assert.equal(circuitAllows('p', t1 + 5), false, 'and the ranking moves it back while the probe is out');
  recordSuccess('p', 0, { modelId: 'm' });
  assert.equal(claimAttempt('p', t1 + 10), true, 'closed again after the probe succeeds');
  assert.equal(snapshot().find((x) => x.provider_id === 'p').circuit, CIRCUIT.CLOSED);
});

test('a probe that fails re-opens immediately, without waiting for the threshold', () => {
  resetState();
  const t0 = 7000000;
  openCircuit('p', t0);
  const t1 = t0 + OPEN_MS + 1;
  claimAttempt('p', t1);
  recordFailure('p', 0, 'server', 'HTTP 502', { nowMs: t1, modelId: 'm' });
  assert.equal(snapshot().find((x) => x.provider_id === 'p').circuit, CIRCUIT.OPEN);
});

test('one broken model does not take a healthy provider offline', () => {
  resetState();
  const t = Date.now();
  recordFailure('p', 0, 'server', 'HTTP 500', { nowMs: t, modelId: 'bad' });
  assert.equal(modelAllows('p', 'bad', t), false, 'the pair is benched on the first 5xx');
  assert.equal(modelAllows('p', 'good', t), true, 'its siblings are untouched');
  assert.equal(circuitAllows('p', t), true, 'and the provider circuit is still closed');

  const index = buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    { model_id: 'bad', key: 'k' }, { model_id: 'good', key: 'k' }
  ] }] });
  const r = resolve(index, 'k');
  assert.equal(r.candidates[0].model.model_id, 'good');
  assert.equal(r.candidates[1].model.model_id, 'bad', 'kept as a last resort, not dropped');
});

test('a pair that keeps failing is benched longer each time, up to a cap', () => {
  resetState();
  const benchUntil = () => {
    const s = snapshot().find((x) => x.provider_id === 'p');
    return Date.parse(s.models.find((x) => x.model_id === 'bad').cooldown_until);
  };
  let t = Date.now();
  recordFailure('p', 0, 'unavailable', 'HTTP 404', { nowMs: t, modelId: 'bad' });
  assert.equal(benchUntil() - t, MODEL_OPEN_MS, 'the first bench is the plain window');
  t += 1000;
  recordFailure('p', 0, 'unavailable', 'HTTP 404', { nowMs: t, modelId: 'bad' });
  assert.equal(benchUntil() - t, MODEL_OPEN_MS * 2, 'the second doubles');
  t += 1000;
  recordFailure('p', 0, 'unavailable', 'HTTP 404', { nowMs: t, modelId: 'bad' });
  assert.equal(benchUntil() - t, MODEL_OPEN_MS * 4, 'the third again');
  t += 1000;
  recordFailure('p', 0, 'unavailable', 'HTTP 404', { nowMs: t, modelId: 'bad' });
  t += 1000;
  recordFailure('p', 0, 'unavailable', 'HTTP 404', { nowMs: t, modelId: 'bad' });
  t += 1000;
  recordFailure('p', 0, 'unavailable', 'HTTP 404', { nowMs: t, modelId: 'bad' });
  assert.equal(benchUntil() - t, MODEL_OPEN_MAX_MS, 'and the doubling is capped');

  // A success at any point resets the escalation, so a recovered model is
  // fully back rather than one step from a cap it no longer deserves.
  recordSuccess('p', 0, { modelId: 'bad' });
  assert.equal(modelAllows('p', 'bad', t + 1000), true, 'the bench is cleared');
  t += 2000;
  recordFailure('p', 0, 'unavailable', 'HTTP 404', { nowMs: t, modelId: 'bad' });
  assert.equal(benchUntil() - t, MODEL_OPEN_MS, 'and the next failure starts the ladder again');
});

test('a 429 with Retry-After parks the key for exactly that long', async () => {
  reset('429-retry');
  const before = Date.now();
  const res = await app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'x' }] }) });
  // Every attempt was a 429, so the caller gets the back-pressure answer: a
  // 429 of our own, with a Retry-After naming when the parked key returns --
  // not a 502 that reads as a provider outage.
  assert.equal(res.status, 429);
  assert.equal((await res.json()).error.code, 'upstream_rate_limited');
  const retryAfter = Number(res.headers.get('retry-after'));
  assert.ok(retryAfter >= 110 && retryAfter <= 125, 'Retry-After names the parked window, got ' + retryAfter);
  for (const h of snapshot()) {
    for (const k of h.keys) {
      const until = Date.parse(k.cooldown_until) - before;
      assert.ok(until >= 119000 && until <= 121500, 'parked for ~120s, got ' + until);
    }
  }
});

test('a 429 that says the daily quota is gone parks the key until the UTC day rolls over', async () => {
  reset('429-daily');
  const before = Date.now();
  await app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'x' }] }) });
  const midnight = new Date(before); midnight.setUTCHours(24, 0, 0, 0);
  for (const h of snapshot()) {
    for (const k of h.keys) {
      const until = Date.parse(k.cooldown_until);
      assert.ok(Math.abs(until - midnight.getTime()) < 2000 || until - before === 60000, 'parked until midnight UTC');
      assert.ok(until - before >= 60000);
    }
  }
});

test('rate-limit hints understand seconds, HTTP dates and OpenAI reset strings', async () => {
  const mk = (headers, body) => new Response(body || '{}', { status: 429, headers });
  assert.equal((await rateLimitHint(mk({ 'retry-after': '30' }))).retryAfterMs, 30000);
  const date = new Date(Date.now() + 90000).toUTCString();
  const viaDate = (await rateLimitHint(mk({ 'retry-after': date }))).retryAfterMs;
  assert.ok(viaDate > 85000 && viaDate <= 90000);
  assert.equal((await rateLimitHint(mk({ 'x-ratelimit-reset-requests': '6m0s' }))).retryAfterMs, 360000);
  assert.equal((await rateLimitHint(mk({ 'x-ratelimit-reset-requests': '1.5s' }))).retryAfterMs, 1500);
  assert.equal((await rateLimitHint(mk({}, '{"error":"Rate limit exceeded: daily quota"}'))).dailyQuota, true);
  assert.equal((await rateLimitHint(mk({}, '{"error":"slow down"}'))).dailyQuota, undefined);
});

/* ---------------- a banned credential leaves the pool ---------------- */

test('a key the service rejects twice is switched off, and never picked again', async () => {
  const { pickKey } = await import('../src/keypool.js');
  const { setKeyDisabled, drainPendingDisables, BAD_KEY_COOLDOWN_MS } = await import('../src/state.js');
  resetState();
  const pool = ['sk-banned', 'sk-second', 'sk-third'];
  const t = 20000000;

  recordFailure('p', 0, 'bad_key', 'HTTP 401', { nowMs: t });
  assert.equal(pickKey('p', pool, t + 1000).value, 'sk-second', 'parked first, like any other verdict');
  assert.equal(drainPendingDisables().length, 0, 'one rejection is not yet a decision');

  // The park expires; the service rejects it again. That is the second strike.
  recordFailure('p', 0, 'bad_key', 'HTTP 401', { nowMs: t + BAD_KEY_COOLDOWN_MS + 1000 });
  const off = drainPendingDisables();
  assert.equal(off.length, 1, 'the switch is queued for storage once');
  assert.equal(off[0].index, 0);
  assert.equal(off[0].provider_id, 'p');
  const h = snapshot().find((x) => x.provider_id === 'p');
  assert.equal(h.keys.find((k) => k.key_index === 0).disabled, true);

  // A day later, with every cooldown long gone, it is still never offered: a
  // parked key expires and a switched-off one does not.
  const offered = [];
  for (let i = 0; i < 12; i++) offered.push(pickKey('p', pool, t + 86400000 + i).index);
  assert.ok(!offered.includes(0), 'the banned credential never reaches the wire again');
  assert.ok(offered.includes(1) && offered.includes(2), 'and the rest of the pool keeps rotating');

  // Only the installer puts it back.
  setKeyDisabled('p', 0, true);
  recordSuccess('p', 0);
  assert.equal(snapshot().find((x) => x.provider_id === 'p').keys.find((k) => k.key_index === 0).disabled, true,
    'an answer from a switched-off key does not switch it back on');
  setKeyDisabled('p', 0, false);
  const back = [];
  for (let i = 0; i < 4; i++) back.push(pickKey('p', pool, t + 900000 + i).index);
  assert.ok(back.includes(0), 'and the switch being flipped back puts it in the rotation again');
});

test('one rejection then a good answer leaves the key in the pool', async () => {
  const { BAD_KEY_COOLDOWN_MS } = await import('../src/state.js');
  resetState();
  const t = 30000000;
  recordFailure('p', 1, 'bad_key', 'HTTP 403', { nowMs: t });
  recordSuccess('p', 1, { modelId: 'm' });
  recordFailure('p', 1, 'bad_key', 'HTTP 403', { nowMs: t + BAD_KEY_COOLDOWN_MS + 1000 });
  assert.equal(snapshot().find((x) => x.provider_id === 'p').keys.find((k) => k.key_index === 1).disabled, false,
    'a key that answered in between is on its second strike, not off');
});

test('a switched-off credential is dropped from the pool end to end, and survives a restart', async (t) => {
  const repo = await import('../src/store/repo.js');
  const { flushRoutingState } = await import('../src/app.js');
  const { BAD_KEY_COOLDOWN_MS } = await import('../src/state.js');
  // Registered before anything can throw: a leftover pool, or a catalog with one
  // provider in it, silently breaks every test that runs after this one.
  t.after(async () => { await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] }
  ]);
  await repo.putProviderKeys(store, 'primary', ['sk-banned-1', 'sk-good-2', 'sk-good-3']);
  reset('ok');

  // Earn the verdict the way a real ban is earned, then let the flush persist it.
  // The 15-minute park between the two rejections is why the verdicts are
  // recorded with explicit timestamps rather than waited out.
  const earnedAt = Date.now();
  recordFailure('primary', 0, 'bad_key', 'HTTP 401', { nowMs: earnedAt });
  recordFailure('primary', 0, 'bad_key', 'HTTP 401', { nowMs: earnedAt + BAD_KEY_COOLDOWN_MS + 1000 });
  await flushRoutingState(store);

  const stored = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'primary');
  assert.equal(stored.meta[0].off, true, 'the switch is in the key row, not only in memory');
  assert.match(stored.meta[0].why, /401/, 'and it says why');

  // Forget everything this isolate knew, and script the upstream to reject that
  // credential on sight: if it were ever presented again, this is where it shows.
  reset((body, authorization) => (String(authorization).includes('sk-banned-1') ? '401' : 'ok'));
  for (let i = 0; i < 6; i++) {
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi ' + i }] })
    });
    assert.equal(r.status, 200, 'request ' + i + ' served by a live key');
  }
  assert.equal(behaviour.hits.filter((h) => String(h.auth).includes('sk-banned-1')).length, 0,
    'the banned credential was never presented again');
  assert.equal(new Set(behaviour.hits.map((h) => h.auth)).size, 2, 'both remaining keys took traffic');
});

test('a service with every key switched off is skipped, and names the reason when nothing else is left', async (t) => {
  const repo = await import('../src/store/repo.js');
  t.after(async () => { await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] },
    { provider_id: 'backup', base_url: base, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  await repo.putProviderKeys(store, 'primary', ['sk-off-1', 'sk-off-2'], [{ off: true }, { off: true }]);
  reset('ok');

  const around = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'x' }] })
  });
  assert.equal(around.status, 200);
  assert.equal(around.headers.get('x-tiermux-provider'), 'backup', 'the keyed service was skipped entirely');
  assert.equal(behaviour.hits.filter((h) => /sk-off/.test(String(h.auth))).length, 0,
    'and neither switched-off credential went on the wire');

  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  const none = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'y' }] })
  });
  assert.equal(none.status, 502, 'with nowhere else to go the caller needs the truth');
  assert.match(JSON.stringify(await none.json()), /switched off/);
});

test('a switched-off key stops counting toward the service’s budget and reachability', async () => {
  const { pickKey } = await import('../src/keypool.js');
  const { setKeyDisabled, usableKeyCount } = await import('../src/state.js');
  const { isReachable } = await import('../src/router.js');
  resetState();
  const pool = ['k1', 'k2'];
  const index = buildIndex({ providers: [
    { provider_id: 'p', base_url: 'http://x', models: [{ model_id: 'm', key: 'm', rpm: 2 }] },
    { provider_id: 'q', base_url: 'http://x', keyless: true, models: [{ model_id: 'm', key: 'm', rpm: 2 }] }
  ] });
  const keys = new Map([['p', pool]]);
  const cand = index.byModelId.get('m').find((c) => c.provider.provider_id === 'p');
  assert.equal(isReachable(cand, keys), true);

  setKeyDisabled('p', 0, true);
  assert.equal(usableKeyCount('p', pool.length), 1, 'one banned account stops multiplying the budget');
  assert.equal(quotaAllows('p', 'm', { rpm: 2 }, usableKeyCount('p', pool.length)), true);
  noteRequest('p', 'm');
  assert.equal(quotaAllows('p', 'm', { rpm: 2 }, usableKeyCount('p', pool.length)), true, 'one of two used');
  noteRequest('p', 'm');
  assert.equal(quotaAllows('p', 'm', { rpm: 2 }, usableKeyCount('p', pool.length)), false,
    'the budget of a pool of one is spent, not the budget of two pools');

  setKeyDisabled('p', 1, true);
  assert.equal(usableKeyCount('p', pool.length), 0);
  assert.equal(isReachable(cand, keys), false, 'nothing left to ask with');
  assert.equal(pickKey('p', pool).none, true, 'and the picker says so rather than handing back a banned key');

  // A dropped match is only dropped when there is somewhere else to drop TO.
  const alone = buildIndex({ providers: [cand.provider] });
  assert.equal(resolve(alone, 'm', { providerKeys: keys }).candidates.length, 1,
    'with no alternative the candidate is kept, so the caller hears "switched off" rather than 404');
  assert.equal(resolve(index, 'm', { providerKeys: keys, fallbackAlias: 'claude-mock' }).candidates
    .map((c) => c.provider.provider_id).join(), 'q', 'with somewhere else to go, the dead service is dropped');
});

test('a legacy JSON pool migrates into per-key rows, and a save keeps each key id', async (t) => {
  const repo = await import('../src/store/repo.js');
  const { sql: poolSql } = await import('../src/store/migrations/0011_key_pool.js');
  // 1. The migration itself: a legacy `provider_keys` table holding the old
  // JSON shapes (bare strings and objects with labels/switches) is copied into
  // provider_keys_pool, one row per credential, with the metadata intact.
  const raw = createSqliteStore(':memory:');
  await raw.exec(`CREATE TABLE provider_keys (provider_id TEXT PRIMARY KEY, keys TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL)`);
  await raw.run('INSERT INTO provider_keys (provider_id, keys, updated_at) VALUES (?, ?, ?)',
    ['legacy', JSON.stringify(['sk-legacy-a', { v: 'sk-legacy-b', label: 'work', off: true, why: 'rejected', auto: true, retry_at: '2026-01-01T00:00:00.000Z', tries: 2 }]), '2026-01-01T00:00:00.000Z']);
  await raw.run('INSERT INTO provider_keys (provider_id, keys, updated_at) VALUES (?, ?, ?)',
    ['empty', '[]', '2026-01-01T00:00:00.000Z']);
  await raw.exec(poolSql);
  const rows = await raw.all('SELECT * FROM provider_keys_pool ORDER BY provider_id, position', []);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].provider_id, 'legacy');
  assert.equal(rows[0].secret, 'sk-legacy-a');
  assert.equal(rows[0].position, 0);
  assert.equal(rows[1].secret, 'sk-legacy-b');
  assert.equal(rows[1].label, 'work');
  assert.equal(rows[1].off, 1);
  assert.equal(rows[1].auto, 1);
  assert.equal(rows[1].tries, 2);
  assert.match(rows[1].id, /^pk_[0-9a-f]{16}$/);
  // Re-running the copy (a crash between statements) does not duplicate rows.
  await raw.exec(poolSql);
  assert.equal((await raw.first('SELECT COUNT(*) AS n FROM provider_keys_pool', [])).n, 2);
  raw.close();

  // 2. The repo reads legacy-shaped input (bare strings or v/label objects) and
  // re-reads it unchanged, preserving ids across a save.
  t.after(() => repo.putProviderKeys(store, 'legacy', []));
  await repo.putProviderKeys(store, 'legacy', ['sk-legacy-a', 'sk-legacy-b']);
  const row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'legacy');
  assert.deepEqual(row.keys, ['sk-legacy-a', 'sk-legacy-b'], 'the old shape still reads');
  assert.deepEqual(row.meta, [{ label: '', off: false, why: '', auto: false, retry_at: '', tries: 0 }, { label: '', off: false, why: '', auto: false, retry_at: '', tries: 0 }],
    'and normalizes to full metadata, so indexes line up');
  assert.equal(row.ids.length, 2);
  assert.ok(row.ids.every((id) => /^pk_/.test(id)));

  await repo.putProviderKeys(store, 'legacy', ['sk-legacy-a', 'sk-legacy-b'],
    [{ label: 'work', off: true, why: 'rejected' }, { label: '', off: false }]);
  const again = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'legacy');
  assert.deepEqual(again.keys, ['sk-legacy-a', 'sk-legacy-b'], 'and re-reads unchanged');
  assert.equal(again.meta[0].label, 'work');
  assert.equal(again.meta[0].off, true);
  assert.deepEqual(again.ids, row.ids, 'the same credentials keep their ids across a save');
});

test('switching a key off is written once, and only for that key', async (t) => {
  const repo = await import('../src/store/repo.js');
  t.after(() => repo.putProviderKeys(store, 'flags', []));
  await repo.putProviderKeys(store, 'flags', [{ v: 'k-a', label: 'first', off: false }, { v: 'k-b', label: '', off: false }]);
  await repo.setKeyFlags(store, 'flags', [{ index: 1, off: true, why: 'rejected by the service (HTTP 401/403)' }]);
  const row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'flags');
  assert.deepEqual(row.keys, ['k-a', 'k-b'], 'values untouched');
  assert.deepEqual(row.meta.map((m) => m.label), ['first', ''], 'labels untouched');
  assert.deepEqual(row.meta.map((m) => m.off), [false, true], 'only index 1 changed');
  assert.match(row.meta[1].why, /401/);
  // An index past the end of the pool is the shape a re-saved pool leaves behind:
  // it must not write a flag onto a key that is no longer there.
  await repo.setKeyFlags(store, 'flags', [{ index: 9, off: true, why: 'ghost' }]);
  assert.equal((await repo.listProviderKeys(store)).find((r) => r.provider_id === 'flags').meta.length, 2);
});

/* ---------------- the pool fails over inside one request ---------------- */

test('a 429 or 401 on one key moves the same request to the next key in the pool', async (t) => {
  const repo = await import('../src/store/repo.js');
  t.after(async () => { await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  await repo.putProviderKeys(store, 'primary', ['sk-limited-1', 'sk-dead-2', 'sk-good-3']);
  reset((body, authorization) => {
    const a = String(authorization);
    return a.includes('sk-limited-1') ? '429' : a.includes('sk-dead-2') ? '401' : 'ok';
  });
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'x' }] })
  });
  assert.equal(r.status, 200, 'the only provider had a working key, so the caller gets an answer');
  assert.deepEqual(behaviour.hits.map((h) => String(h.auth).replace('Bearer ', '')), ['sk-limited-1', 'sk-dead-2', 'sk-good-3'],
    'two refusals and the answer, all inside one request');
  assert.equal(r.headers.get('x-tiermux-attempt'), '3');

  // The verdicts stuck: the next request goes straight to the key that works.
  behaviour.hits = [];
  const again = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'y' }] })
  });
  assert.equal(again.status, 200);
  assert.deepEqual(behaviour.hits.map((h) => String(h.auth).replace('Bearer ', '')), ['sk-good-3']);

  // A 5xx is the provider's, not the key's: no key hops. The sick pair gets
  // exactly one wrap-around retry at the back of the chain, then the caller
  // is told.
  behaviour.hits = [];
  reset('500');
  const sick = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'z' }] })
  });
  assert.equal(sick.status, 502);
  assert.equal(behaviour.hits.length, 2, 'a sick provider is retried once at the back, not hopped across every key');
});

test('two rejections inside the strike gap are one incident, so a lone key is not switched off in seconds', async () => {
  const { drainPendingDisables, BAD_KEY_STRIKE_GAP_MS } = await import('../src/state.js');
  const { pickKey } = await import('../src/keypool.js');
  resetState();
  const t = 40000000;
  const pool = ['sk-only'];
  recordFailure('p', 0, 'bad_key', 'HTTP 401', { nowMs: t });
  // The picker has nothing else to offer, so the parked key comes straight
  // back -- and the very next request rejects it again, seconds later.
  assert.equal(pickKey('p', pool, t + 2000).exhausted, true);
  recordFailure('p', 0, 'bad_key', 'HTTP 401', { nowMs: t + 2000 });
  recordFailure('p', 0, 'bad_key', 'HTTP 401', { nowMs: t + 4000 });
  const k = () => snapshot().find((x) => x.provider_id === 'p').keys.find((x) => x.key_index === 0);
  assert.equal(k().dead_count, 1, 'a burst of rejections is one strike');
  assert.equal(k().disabled, false);
  assert.equal(drainPendingDisables().length, 0);
  // Past the gap, a rejection is a second opinion.
  recordFailure('p', 0, 'bad_key', 'HTTP 401', { nowMs: t + BAD_KEY_STRIKE_GAP_MS + 1 });
  assert.equal(k().dead_count, 2);
  assert.equal(k().disabled, true, 'and that one switches it off');
});

/* ---------------- a switched-off key is asked again, on its own clock ---------------- */

test('a key the gateway switched off is rechecked on a backoff and switched back on when the service accepts it', async (t) => {
  const repo = await import('../src/store/repo.js');
  t.after(async () => { await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  const past = new Date(Date.now() - 1000).toISOString();
  await repo.putProviderKeys(store, 'primary', ['sk-banned-x', 'sk-good-y'],
    [{ off: true, why: 'rejected by the service (HTTP 401/403)', auto: true, tries: 0, retry_at: past }, {}]);
  const stored = async () => (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'primary').meta[0];

  // Still refused: stays off, and the next ask is further out.
  reset((body, authorization) => (String(authorization).includes('sk-banned-x') ? '401' : 'ok'));
  const now = Date.now();
  const first = await recheckSwitchedOffKeys(store, { nowMs: now });
  assert.equal(first.length, 1);
  assert.equal(first[0].still_off, true);
  assert.equal(behaviour.hits.length, 1, 'one cheap request, and only for the switched-off key');
  assert.match(String(behaviour.hits[0].auth), /sk-banned-x/);
  let m = await stored();
  assert.equal(m.off, true);
  assert.equal(m.tries, 1);
  assert.equal(m.retry_at, nextRecheckAt(1, now), 'the second rung of the backoff');
  assert.ok(Date.parse(m.retry_at) - now >= 2 * 3600 * 1000);

  // Not due yet: not asked.
  behaviour.hits = [];
  assert.equal((await recheckSwitchedOffKeys(store)).length, 0);
  assert.equal(behaviour.hits.length, 0);

  // Due again, and the service now accepts the key: back on, in storage and in
  // rotation, without anyone touching the panel.
  await repo.setKeyFlags(store, 'primary', [{ index: 0, off: true, why: m.why, auto: true, tries: 1, retry_at: past }]);
  reset('ok');
  const second = await recheckSwitchedOffKeys(store);
  assert.equal(second[0].switched_on, true);
  m = await stored();
  assert.equal(m.off, false);
  assert.equal(m.auto, false);
  assert.equal(m.tries, 0);
  behaviour.hits = [];
  for (let i = 0; i < 4; i++) {
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'r' + i }] })
    });
    assert.equal(r.status, 200);
  }
  assert.ok(behaviour.hits.some((h) => String(h.auth).includes('sk-banned-x')), 'the reinstated key carries traffic again');

  // A key the installer switched off is theirs: never asked.
  await repo.putProviderKeys(store, 'primary', ['sk-manual-z'], [{ off: true }]);
  behaviour.hits = [];
  assert.equal((await recheckSwitchedOffKeys(store, { nowMs: Date.now() + 86400000 * 30 })).length, 0);
  assert.equal(behaviour.hits.length, 0);

  // A 429 on recheck is the service recognising the key: on, and the request
  // path parks it for the quota the normal way.
  await repo.putProviderKeys(store, 'primary', ['sk-quota-q'],
    [{ off: true, why: 'rejected by the service (HTTP 401/403)', auto: true, tries: 3, retry_at: past }]);
  reset('429');
  const quota = await recheckSwitchedOffKeys(store);
  assert.equal(quota[0].switched_on, true, 'a quota answer proves the credential is accepted');
  assert.equal((await stored()).off, false);
});

test('an auto-switched-off key round-trips the panel: the switch it carries is the gateway’s until the installer moves it', async (t) => {
  const repo = await import('../src/store/repo.js');
  const { resolvePool } = await import('../src/app.js');
  t.after(() => repo.putProviderKeys(store, 'rt', []));
  const later = new Date(Date.now() + 3600000).toISOString();
  await repo.putProviderKeys(store, 'rt', ['sk-auto-1111', 'sk-live-2222'],
    [{ off: true, why: 'rejected by the service (HTTP 401/403)', auto: true, tries: 2, retry_at: later }, {}]);
  const row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'rt');
  const mask = (tail) => '•'.repeat(8) + tail;

  // Renaming a neighbour says nothing about the switch: the clock survives.
  let out = resolvePool([{ value: mask('1111') }, { value: mask('2222'), label: 'work' }], row);
  assert.equal(out[0].off, true);
  assert.equal(out[0].auto, true);
  assert.equal(out[0].retry_at, later);
  assert.equal(out[0].tries, 2);

  // The installer switching it off themselves takes it off the clock.
  out = resolvePool([{ value: mask('1111'), off: true }, { value: mask('2222') }], row);
  assert.equal(out[0].off, true);
  assert.equal(out[0].auto, false, 'the installer’s own switch-off is never rechecked');

  // And switching it on clears everything.
  out = resolvePool([{ value: mask('1111'), enable: true }, { value: mask('2222') }], row);
  assert.equal(out[0].off, false);
  await repo.putProviderKeys(store, 'rt', out);
  const saved = (await repo.listProviderKeys(store)).find((r) => r.provider_id === 'rt').meta[0];
  assert.deepEqual([saved.off, saved.auto, saved.tries, saved.retry_at], [false, false, 0, '']);
});

/* ---------------- hedging: the slow tail is cut, not waited out ---------------- */

const chatReq = (content, extra) => ({
  method: 'POST', headers: auth(),
  body: JSON.stringify(Object.assign({ model: 'mock-1', messages: [{ role: 'user', content }] }, extra || {}))
});

test('a service that goes silent is hedged: the next one answers and the silent one is cancelled', async (t) => {
  const repo = await import('../src/store/repo.js');
  t.after(async () => { await repo.setSetting(store, 'hedge_after_ms', ''); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base + '/hang/v1', keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] },
    { provider_id: 'backup', base_url: base + '/v1', keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  await repo.setSetting(store, 'hedge_after_ms', '200');
  reset('ok');
  behaviour.aborted = 0;

  const t0 = Date.now();
  const r = await app.request('http://t/v1/chat/completions', chatReq('hi'));
  const took = Date.now() - t0;
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-tiermux-provider'), 'backup', 'served by the hedge');
  assert.ok(took >= 200 && took < 2000, 'answered a beat after the hedge threshold, not after the 60 s first-byte timeout (took ' + took + 'ms)');
  assert.deepEqual(behaviour.hits.map((h) => h.path), ['/hang/v1/chat/completions', '/v1/chat/completions'], 'primary was asked first, backup only once it went quiet');
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(behaviour.aborted, 1, 'the silent attempt was cancelled, not left generating for nobody');
  const h = snapshot().find((x) => x.provider_id === 'primary');
  assert.ok(!h || h.circuit !== 'open', 'a cancellation is not a failure: primary is not blamed for losing a race');

  // Streaming takes the same path: the hedge's first token wins.
  reset('stream');
  behaviour.aborted = 0;
  const s = await app.request('http://t/v1/chat/completions', chatReq('hi stream', { stream: true }));
  assert.equal(s.status, 200);
  assert.equal(s.headers.get('x-tiermux-provider'), 'backup');
  assert.match(await s.text(), /"content":"po"/);
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(behaviour.aborted, 1);
});

test('a hedge is rationed: not past the minute’s budget, not onto a service short of quota, and the loser is remembered as slow', async (t) => {
  const repo = await import('../src/store/repo.js');
  const { quotaHeadroom } = await import('../src/state.js');
  t.after(async () => { await repo.setSetting(store, 'hedge_after_ms', ''); resetHedgeBudget(); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base + '/slow/v1', keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] },
    { provider_id: 'backup', base_url: base + '/v1', keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, rpd: 5 }] }
  ]);
  await repo.setSetting(store, 'hedge_after_ms', '200');
  reset('ok');
  resetHedgeBudget();

  // Within budget and with headroom: hedged, served fast by backup, and the
  // slow primary's time is on record even though it never answered.
  let r = await app.request('http://t/v1/chat/completions', chatReq('one'));
  assert.equal(r.headers.get('x-tiermux-provider'), 'backup');
  assert.equal(hedgeBudget().hedges, 1);
  assert.ok(latencyOf('primary', 'mock-1') >= 200, 'the loser is remembered as at least as slow as the hedge threshold');

  // Budget spent: the floor is two per minute on a quiet install. The third
  // slow request is waited out on primary rather than hedged.
  r = await app.request('http://t/v1/chat/completions', chatReq('two'));
  assert.equal(r.headers.get('x-tiermux-provider'), 'backup');
  assert.equal(hedgeBudget().left, 0, 'two hedges is the floor: ' + JSON.stringify(hedgeBudget()));
  behaviour.hits = [];
  const t0 = Date.now();
  r = await app.request('http://t/v1/chat/completions', chatReq('three'));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-tiermux-provider'), 'primary', 'no budget left: waited for the slow one');
  assert.ok(Date.now() - t0 >= 550);
  assert.equal(behaviour.hits.length, 1, 'and no speculative request went out');

  // Headroom: budget back, but backup has spent 4 of its 5 daily requests
  // (2 hedges + 2 counted here): a fifth left, so it is not hedged onto.
  resetHedgeBudget();
  noteRequest('backup', 'mock-1');
  noteRequest('backup', 'mock-1');
  assert.ok(quotaHeadroom('backup', 'mock-1', { rpd: 5 }, 1) < 0.25, 'headroom ' + quotaHeadroom('backup', 'mock-1', { rpd: 5 }, 1));
  behaviour.hits = [];
  r = await app.request('http://t/v1/chat/completions', chatReq('four'));
  assert.equal(r.headers.get('x-tiermux-provider'), 'primary', 'the last of a daily quota is not spent on a guess');
  assert.equal(behaviour.hits.length, 1);
  assert.equal(hedgeBudget().hedges, 0);
  assert.equal(HEDGE_BUDGET_FLOOR, 2);
});

test('hedging never races a service against itself, and stops at two in flight', async (t) => {
  const repo = await import('../src/store/repo.js');
  t.after(async () => { await repo.setSetting(store, 'hedge_after_ms', ''); await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}`;
  // One service, two keys: a silent service is not hedged with its own second
  // key, because the second call lands on exactly the box that is not coping.
  await seedCatalog([
    { provider_id: 'primary', base_url: base + '/hang/v1', models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] },
    { provider_id: 'backup', base_url: base + '/v1', keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  await repo.putProviderKeys(store, 'primary', ['sk-one', 'sk-two']);
  await repo.setSetting(store, 'hedge_after_ms', '200');
  reset('ok');
  const r = await app.request('http://t/v1/chat/completions', chatReq('x'));
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-tiermux-provider'), 'backup');
  assert.equal(behaviour.hits.filter((h) => h.path.startsWith('/hang/')).length, 1, 'the silent service was asked once, with one key');
});

test('the hedge threshold adapts to the pair, and the installer can pin or disable it', () => {
  resetState();
  const cand = { provider: { provider_id: 'hp' }, model: { model_id: 'hm' } };
  assert.equal(hedgeAfterMs(cand, ''), HEDGE_DEFAULT_MS, 'never observed: the default');
  assert.equal(hedgeAfterMs(cand, '0'), 0, 'switched off');
  assert.equal(hedgeAfterMs(cand, 'off'), 0);
  assert.equal(hedgeAfterMs(cand, '900'), 900, 'pinned');
  recordSuccess('hp', 0, { modelId: 'hm', latencyMs: 300 });
  assert.equal(hedgeAfterMs(cand, ''), HEDGE_MIN_MS, '3 × 300 ms is under the floor: a fast pair is not hedged on a wobble');
  resetState();
  recordSuccess('hp', 0, { modelId: 'hm', latencyMs: 1000 });
  assert.equal(hedgeAfterMs(cand, ''), 3000, 'three times what it usually takes');
  resetState();
  recordSuccess('hp', 0, { modelId: 'hm', latencyMs: 5000 });
  assert.equal(hedgeAfterMs(cand, ''), HEDGE_MAX_MS, 'capped: a slow pair does not push the hedge past what a caller will wait');
});

test('a named model on several services keeps catalog order unless one is markedly slower', () => {
  resetState();
  const c = (pid) => ({ provider: { provider_id: pid }, model: { model_id: 'm' } });
  const list = [c('a'), c('b'), c('c')];
  assert.deepEqual(demoteSlow(list).map((x) => x.provider.provider_id), ['a', 'b', 'c'], 'nothing observed: untouched');
  recordSuccess('a', 0, { modelId: 'm', latencyMs: 400 });
  recordSuccess('b', 0, { modelId: 'm', latencyMs: 700 });
  assert.deepEqual(demoteSlow(list).map((x) => x.provider.provider_id), ['a', 'b', 'c'], 'twice as slow but under a second behind: a wobble, not a demotion');
  resetState();
  recordSuccess('a', 0, { modelId: 'm', latencyMs: 3000 });
  recordSuccess('b', 0, { modelId: 'm', latencyMs: 500 });
  assert.deepEqual(demoteSlow(list).map((x) => x.provider.provider_id), ['b', 'c', 'a'], 'the slow one goes to the back; the unseen one keeps its place');
});

/* ---------------- the request path reads nothing from storage ---------------- */

test('settings, key pools and the API key are served from memory, and a change through the panel is immediate', async (t) => {
  const repo = await import('../src/store/repo.js');
  t.after(async () => { await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  await repo.putProviderKeys(store, 'primary', ['sk-hot-1']);
  reset('ok');
  // Twice: the first call after a catalog reseed also records the refresh
  // attempt's outcome in settings, which rightly drops that memo once.
  await app.request('http://t/v1/chat/completions', chatReq('warm'));
  await app.request('http://t/v1/chat/completions', chatReq('warm again'));

  // Count storage reads on the request path of the next call.
  let reads = 0;
  const all = store.all.bind(store);
  const first = store.first.bind(store);
  store.all = (...a) => { reads++; return all(...a); };
  store.first = (...a) => { reads++; return first(...a); };
  try {
    const r = await app.request('http://t/v1/chat/completions', chatReq('hot'));
    assert.equal(r.status, 200);
  } finally {
    store.all = all;
    store.first = first;
  }
  assert.equal(reads, 0, 'auth, settings, catalog and key pools all came from memory');

  // A key change is visible to the next request without waiting out the TTL.
  await repo.putProviderKeys(store, 'primary', ['sk-hot-2']);
  behaviour.hits = [];
  await app.request('http://t/v1/chat/completions', chatReq('after'));
  assert.match(String(behaviour.hits[0].auth), /sk-hot-2/);

  // So is a revoked API key: the memo is dropped by the write, not by time.
  const { issueApiKey } = await import('../src/auth.js');
  const temp = await issueApiKey(store, 'temp');
  const asTemp = {
    method: 'POST',
    headers: { authorization: 'Bearer ' + temp.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'still hot?' }] })
  };
  const ok = await app.request('http://t/v1/chat/completions', asTemp);
  assert.equal(ok.status, 200);
  await repo.revokeApiKey(store, temp.id);
  const gone = await app.request('http://t/v1/chat/completions', asTemp);
  assert.equal(gone.status, 401, 'revoked means revoked, at once');
});

/* ---------------- recovery: persistence ---------------- */

test('routing state survives a cold start through serialize and hydrate', () => {
  resetState();
  const t = 11000000;
  openCircuit('p', t);
  recordFailure('p', 2, 'rate_limit', 'HTTP 429', { nowMs: t, retryAfterMs: 300000, modelId: 'm' });
  recordToolFailure('p', 'm'); // wall-clock window: must survive the round-trip as a live demotion
  recordSuccess('q', 0, { modelId: 'n', latencyMs: 800 });
  const rows = serialize();
  resetState();
  assert.equal(snapshot().length, 0);
  assert.equal(hydrate(rows), true);
  const p = snapshot().find((x) => x.provider_id === 'p');
  assert.equal(p.circuit, 'OPEN');
  assert.equal(Date.parse(p.cooldown_until), t + OPEN_MS);
  assert.equal(Date.parse(p.keys.find((k) => k.key_index === 2).cooldown_until), t + 300000);
  assert.ok(toolDemotion('p', 'm') > 0, 'the pair-level tool verdict comes back with the rest');
  assert.equal(latencyOf('q', 'n'), 800);
  // A warm map is never overwritten by storage.
  assert.equal(hydrate([{ provider_id: 'zzz' }]), false);
});

test('the state flush writes a row storage can warm the next isolate from', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  const { flushRoutingState } = await import('../src/app.js');
  await repo.clearRoutingState(store);
  await app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'x' }] }) });
  // The request path flushes on a 30 s cadence; the shutdown path flushes now.
  await flushRoutingState(store);
  const rows = await repo.loadRoutingState(store);
  assert.ok(Array.isArray(rows) && rows.length >= 1, 'a flush happened');
  assert.ok(rows.some((r) => r.models && r.models.length), 'and it carries pair-level observations');
});

/* ---------------- intelligent provide: filters ---------------- */

test('a prompt is steered away from a model whose context window cannot hold it', () => {
  resetState();
  const index = buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    { model_id: 'small', key: 'k', context_window: 4096 },
    { model_id: 'large', key: 'k', context_window: 131072 }
  ] }] });
  assert.equal(resolve(index, 'k', { promptTokens: 100 }).candidates[0].model.model_id, 'small', 'small prompt: catalog order');
  assert.equal(resolve(index, 'k', { promptTokens: 8000 }).candidates.map((c) => c.model.model_id).join(), 'large', 'the small window is dropped');
  const huge = resolve(index, 'k', { promptTokens: 500000 }).candidates.map((c) => c.model.model_id);
  assert.deepEqual(huge, ['large', 'small'], 'nothing fits: largest first, the upstream gets to say so');
});

test('a key budget the catalog says is spent is skipped before it costs a 429', () => {
  resetState();
  assert.equal(quotaAllows('p', 'm', { rpm: 2 }, 1), true);
  noteRequest('p', 'm'); noteRequest('p', 'm');
  assert.equal(quotaAllows('p', 'm', { rpm: 2 }, 1), false, 'two of two used');
  assert.equal(quotaAllows('p', 'm', { rpm: 2 }, 3), true, 'a pool of three keys carries three shares');
  assert.equal(quotaAllows('p', 'm', {}, 1), true, 'no cap known, no verdict');

  const index = buildIndex({ providers: [
    { provider_id: 'p', base_url: 'http://x', keyless: true, models: [{ model_id: 'm', key: 'm', rpm: 2 }] },
    { provider_id: 'q', base_url: 'http://x', keyless: true, models: [{ model_id: 'm', key: 'm' }] }
  ] });
  assert.equal(resolve(index, 'm').candidates[0].provider.provider_id, 'q', 'the spent budget goes to the back');
});

test('normalizeModelKey collapses spelling differences between providers listing the same model', () => {
  // Real catalog case: kenari lists Xiaomi MiMo V2.5 as "mimo-v2-5:free",
  // OpenCode Zen lists the identical model as "mimo-v2.5-free". Different
  // separator style AND a differently-spelled variant suffix -- before this,
  // the two ids normalized to two different keys and never linked at all.
  assert.equal(normalizeModelKey('mimo-v2-5:free'), normalizeModelKey('mimo-v2.5-free'));
  // A release-date suffix and an org/path prefix both wash out too.
  assert.equal(normalizeModelKey('openai/gpt-oss-120b'), normalizeModelKey('gpt-oss-120b-2024-08-06'));
  // But a real size distinction must never be washed out with it.
  assert.notEqual(normalizeModelKey('gpt-oss:20b'), normalizeModelKey('gpt-oss:120b'));
});

test('two providers spelling the same model differently share one key, so a spent one fails over to the other', () => {
  resetState();
  const index = buildIndex({ providers: [
    { provider_id: 'kenari', base_url: 'http://x', keyless: true, models: [{ model_id: 'mimo-v2-5:free', free: true, rpd: 2 }] },
    { provider_id: 'opencode', base_url: 'http://x', keyless: true, models: [{ model_id: 'mimo-v2.5-free', free: true }] }
  ] });
  // A generic request -- not an exact copy of either provider's own spelling
  // -- is the case this actually unlocks: an exact copy of one provider's
  // literal model_id still matches that provider alone before the key lookup
  // is ever consulted (model_id beats model_key by design, hard invariant 14).
  const first = resolve(index, 'mimo-v2.5');
  assert.equal(first.via, 'model_key', 'neither provider spells it exactly this way');
  assert.equal(first.candidates.length, 2, 'kenari and opencode are now one pool instead of two unrelated models');

  noteRequest('kenari', 'mimo-v2-5:free'); noteRequest('kenari', 'mimo-v2-5:free');
  const after = resolve(index, 'mimo-v2.5');
  assert.equal(after.candidates[0].provider.provider_id, 'opencode',
    'kenari has spent its two-request daily budget and drops behind its still-healthy, previously-unlinked sibling');
});

test('an alias on round_robin sinks a pair that has spent its own quota, not just the pointer target', () => {
  resetState();
  const index = buildIndex({
    providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
      { model_id: 'busy', key: 'busy', free: true, rpd: 10 },
      { model_id: 'fresh', key: 'fresh', free: true, rpd: 10 }
    ] }],
    aliases: [{ alias: 'grp', match: '*', strategy: 'round_robin' }]
  });
  // Untouched, both share the pointer's plain order.
  assert.equal(resolve(index, 'grp').candidates[0].model.model_id, 'busy');

  // busy alone eats real traffic until it has spent most of today's budget;
  // round_robin's own pointer would otherwise keep handing it a turn every
  // other request regardless, right up until it 429s.
  for (let i = 0; i < 8; i++) noteRequest('p', 'busy');
  assert.equal(resolve(index, 'grp').candidates[0].model.model_id, 'fresh',
    'fresh has spent nothing today and now gets the earlier turn instead of waiting its normal place in the cycle');
});

test('a quota-exhausted service fails over end to end', async () => {
  reset('ok');
  await seedCatalog([
    { provider_id: 'primary', base_url: `http://127.0.0.1:${upstreamPort}/v1`, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true, rpm: 1 }] },
    { provider_id: 'backup', base_url: `http://127.0.0.1:${upstreamPort}/v1`, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true }] }
  ]);
  const call = (i) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'q' + i }] }) });
  const a = await call(1);
  const b = await call(2);
  const c = await call(3);
  assert.equal(a.headers.get('x-tiermux-provider'), 'primary');
  assert.equal(b.headers.get('x-tiermux-provider'), 'backup', 'primary has spent its one request this minute');
  assert.equal(c.headers.get('x-tiermux-provider'), 'backup');
  assert.equal(behaviour.hits.length, 3, 'no request was wasted on a 429');
  await seedCatalog();
});

/* ---------------- intelligent provide: profiles and ranking ---------------- */

test('prism parses, and no profile spelling is prism at all', () => {
  assert.equal(autoProfile('prism'), 'balanced');
  assert.equal(autoProfile('openrouter/prism'), 'balanced');
  assert.equal(autoProfile('PRISM'), 'balanced');
  assert.equal(autoProfile('tiermux/prism'), 'balanced');
  assert.equal(autoProfile('PRISM:Coding'), null, 'no colon profile exists');
  assert.equal(autoProfile('tiermux/prism:fast'), null);
  assert.equal(autoProfile('prism:nope'), null);
  assert.equal(autoProfile('autopilot'), null);
  // The retired dynamic names no longer resolve — prism is the only entry.
  assert.equal(autoProfile('auto'), null);
  assert.equal(autoProfile('auto:fast'), null);
  assert.equal(autoProfile('default'), null);
  assert.equal(autoProfile('fusion'), null);
  assert.equal(autoProfile('dynamic'), null);
});

function catalogForRanking() {
  return buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    { model_id: 'paid-thinker', key: 'a', free: false, reasoning: true, tools: true, input_price: 3, output_price: 15, context_window: 200000 },
    { model_id: 'free-chat', key: 'b', free: true, reasoning: false, tools: true, context_window: 32000 },
    { model_id: 'free-pick', key: 'c', free: true, reasoning: false, tools: true, context_window: 32000, recommended: true }
  ] }] });
}

test('auto:free never lists a paid model, auto:reasoning puts thinking models first', () => {
  resetState();
  const idx = catalogForRanking();
  assert.ok(!rankAuto(idx, {}, 'free').some((c) => !c.model.free));
  assert.equal(rankAuto(idx, {}, 'reasoning')[0].model.model_id, 'paid-thinker');
  assert.equal(rankAuto(idx, {}, 'balanced', { stable: true })[0].model.model_id, 'free-pick', 'the admin pick wins a tie between free models');
});

test('a request that asks for reasoning tilts balanced auto toward a thinking model', () => {
  resetState();
  const idx = buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    { model_id: 'free-think', key: 'a', free: true, reasoning: true, tools: true, context_window: 32000 },
    { model_id: 'free-chat', key: 'b', free: true, reasoning: false, tools: true, context_window: 32000 }
  ] }] });
  assert.equal(rankAuto(idx, {}, 'balanced', { stable: true })[0].model.model_id, 'free-chat', 'plain chat: the thinker is a little slower for nothing');
  assert.equal(rankAuto(idx, { wantReasoning: true }, 'balanced', { stable: true })[0].model.model_id, 'free-think');
  // But a free, admin-recommended model still beats a paid thinker on the
  // balanced profile: the reasoning hint is a tilt, not an override.
  const mixed = catalogForRanking();
  assert.equal(rankAuto(mixed, { wantReasoning: true }, 'balanced', { stable: true })[0].model.model_id, 'free-pick');
});

test('observed failures sink a pair below untested ones; observed speed lifts it for auto:fast', () => {
  resetState();
  const idx = catalogForRanking();
  for (let i = 0; i < 4; i++) recordFailure('p', 0, 'unavailable', 'HTTP 404', { modelId: 'free-pick' });
  assert.notEqual(rankAuto(idx, {}, 'balanced', { stable: true })[0].model.model_id, 'free-pick', 'four 404s outweigh the admin pick');

  resetState();
  for (let i = 0; i < 4; i++) recordSuccess('p', 0, { modelId: 'free-pick', latencyMs: 9000 });
  for (let i = 0; i < 4; i++) recordSuccess('p', 0, { modelId: 'free-chat', latencyMs: 300 });
  assert.equal(rankAuto(idx, {}, 'fast', { stable: true })[0].model.model_id, 'free-chat');
});

test('generation speed lifts a pair for auto:fast but not for balanced', () => {
  resetState();
  const idx = catalogForRanking();
  // Same first-byte latency for both, so only throughput can separate them: one
  // streams at a crawl, the other quickly. auto:fast must follow the faster
  // stream; balanced weights throughput at zero, so the ranking stays put.
  for (let i = 0; i < 4; i++) {
    recordSuccess('p', 0, { modelId: 'free-pick', latencyMs: 300 });
    recordSuccess('p', 0, { modelId: 'free-chat', latencyMs: 300 });
  }
  for (let i = 0; i < 4; i++) {
    recordThroughput('p', 'free-pick', 4);
    recordThroughput('p', 'free-chat', 80);
  }
  assert.ok(throughputOf('p', 'free-chat') > throughputOf('p', 'free-pick'), 'the faster stream is the larger EWMA');
  // free-pick is the recommended model, so on equal latency it leads balanced.
  // If the throughput term leaked into balanced, free-chat's 80 tok/s would
  // displace it -- this asserts the ORDER, not mere membership.
  assert.equal(rankAuto(idx, {}, 'balanced', { stable: true })[0].model.model_id, 'free-pick', 'balanced ignores throughput: the admin pick still leads');
  assert.equal(rankAuto(idx, {}, 'fast', { stable: true })[0].model.model_id, 'free-chat', 'fast streams win auto:fast');
});

test('quota headroom lets an unspent pair outscore a favourite as its own quota runs down', () => {
  resetState();
  const w = PROFILES.balanced;
  const busy = { provider: { provider_id: 'p', keyless: true }, model: { model_id: 'busy', free: true, tools: true, context_window: 32000, rpd: 10 } };
  const fresh = { provider: { provider_id: 'p', keyless: true }, model: { model_id: 'fresh', free: true, tools: true, context_window: 32000, rpd: 10 } };
  assert.equal(scoreCandidate(busy, {}, w), scoreCandidate(fresh, {}, w), 'identical, untouched pairs score identically -- headroom is 1/1 either way');

  // busy alone takes real traffic -- its own catalog spot, never fresh's --
  // until it has burned most of today's budget.
  for (let i = 0; i < 8; i++) noteRequest('p', 'busy');
  assert.ok(scoreCandidate(fresh, {}, w) > scoreCandidate(busy, {}, w),
    'fresh has spent nothing today and now outranks busy, instead of sitting idle while busy alone eats the whole daily quota');
});

/* ---------------- the catalog's quality tier ---------------- */

// One model per band, otherwise identical: same provider, free, tool-capable,
// same context. Only the tag differs, so anything that reorders these is the
// tier and nothing else.
function catalogForTiers() {
  const model = (id, tier) => ({ model_id: id, key: id, free: true, tools: true, context_window: 32000, tags: [tier] });
  return buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    model('small-one', 'small'),
    model('mid-one', 'mid'),
    model('frontier-one', 'frontier'),
    model('strong-one', 'strong'),
    { model_id: 'untagged', key: 'untagged', free: true, tools: true, context_window: 32000 }
  ] }] });
}

test('the tier tag is read off the catalog, and a model without one is unknown', () => {
  assert.equal(tierOf({ tags: ['strong'] }), 'strong');
  assert.equal(tierOf({ tags: ['free', 'mid'] }), 'mid', 'the band is found among other tags');
  assert.equal(tierOf({ tags: [] }), 'unknown');
  assert.equal(tierOf({}), 'unknown', 'a config predating the tier tags still resolves');
});

test('a band is not a model name: every colon spelling is refused', () => {
  for (const name of ['prism:frontier', 'prism:strong', 'prism:mid', 'prism:small', 'prism:low', 'prism:medium', 'prism:high']) {
    assert.equal(autoProfile(name), null, name + ' does not resolve');
  }
  assert.equal(autoProfile('auto:strong'), null, 'the retired auto spelling does not parse either');
});

test('prism is the advertised dynamic name; its former siblings no longer resolve', () => {
  assert.equal(autoProfile('prism'), 'balanced');
  assert.equal(autoProfile('Prism'), 'balanced');
  assert.equal(autoProfile('prism:strong'), null);
  assert.equal(autoProfile('prism:mid'), null);
  assert.equal(autoProfile('prism:low'), null);
  assert.equal(autoProfile('prism:medium'), null);
  assert.equal(autoProfile('prism:high'), null);
});

test('with everything else equal, auto ranks by the catalog band', () => {
  resetState();
  const order = rankAuto(catalogForTiers(), {}, 'balanced', { stable: true }).map((c) => c.model.model_id);
  assert.deepEqual(order, ['frontier-one', 'strong-one', 'mid-one', 'small-one', 'untagged'],
    'frontier > strong > mid > small > unjudged, on identical models');
});

test('auto:<band> serves that band only', () => {
  resetState();
  const idx = catalogForTiers();
  assert.deepEqual(rankAuto(idx, {}, 'frontier').map((c) => c.model.model_id), ['frontier-one']);
  // Mid also carries the unjudged model: every model belongs to a band, and
  // a model the catalog never tagged sits in the middle — never promoted to
  // strong, never wasted as small.
  assert.deepEqual(rankAuto(idx, {}, 'mid').map((c) => c.model.model_id), ['mid-one', 'untagged']);
  // An empty band ranks to nothing, which is what lets resolve() fall through
  // to the configured fallback alias instead of 404ing the caller.
  const noFrontier = buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    { model_id: 'only-mid', key: 'only-mid', free: true, tools: true, tags: ['mid'] }
  ] }] });
  assert.equal(rankAuto(noFrontier, {}, 'frontier').length, 0);
});

test('a band whose every model is out of quota ranks to nothing, so the turn falls through', () => {
  resetState();
  const idx = buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    { model_id: 'frontier-tight', key: 'a', free: true, tools: true, context_window: 128000, rpd: 3, tags: ['frontier'] },
    { model_id: 'mid-roomy', key: 'b', free: true, tools: true, context_window: 128000, tags: ['mid'] }
  ] }] });
  assert.equal(rankAuto(idx, {}, 'frontier')[0].model.model_id, 'frontier-tight');
  for (let i = 0; i < 3; i++) noteRequest('p', 'frontier-tight');
  assert.equal(rankAuto(idx, {}, 'frontier').length, 0,
    'the band cannot keep its promise, so resolve() falls back instead of spending the turn on a 429');
  // The same exhausted model still belongs in a normal profile's chain: there
  // it sits behind the models that can answer, rather than vanishing.
  const balanced = rankAuto(idx, {}, 'balanced', { stable: true }).map((c) => c.model.model_id);
  assert.equal(balanced[0], 'mid-roomy', 'a spent frontier model no longer leads');
  assert.ok(balanced.includes('frontier-tight'), 'but it is still there when the quota window rolls');
});

test('a tool turn never LEADS with a small or unjudged model, but still keeps one in the chain', () => {
  resetState();
  // The small model is the one this install has proven and the frontier one is
  // untested, so on score alone small would lead a tool turn.
  const idx = buildIndex({ providers: [{ provider_id: 'p', base_url: 'http://x', keyless: true, models: [
    { model_id: 'small-proven', key: 'a', free: true, tools: true, context_window: 32000, recommended: true, tags: ['small'] },
    { model_id: 'frontier-new', key: 'b', free: true, tools: true, context_window: 32000, tags: ['frontier'] }
  ] }] });
  for (let i = 0; i < 6; i++) recordSuccess('p', 0, { modelId: 'small-proven', latencyMs: 200 });

  // Plain chat has no floor, but a proven history no longer buys the head: the
  // best tier that can answer leads, and the proven small model follows it.
  const chat = rankAuto(idx, {}, 'balanced', { stable: true }).map((c) => c.model.model_id);
  assert.equal(chat[0], 'frontier-new', 'the best servable tier leads plain chat, not the pair with the most history');
  assert.ok(chat.includes('small-proven'), 'the small model is still in the chat chain');

  const tools = rankAuto(idx, { needTools: true }, 'coding', { stable: true }).map((c) => c.model.model_id);
  assert.equal(tools[0], 'frontier-new', 'a turn carrying tools is not led by a nano-class model');
  assert.ok(tools.includes('small-proven'), 'it stays in the chain as the last resort it is');
});

test('lowest_latency orders an alias by what was measured, sampling the unmeasured first', () => {
  resetState();
  const idx = buildIndex({
    providers: [
      { provider_id: 'slow', base_url: 'http://x', keyless: true, models: [{ model_id: 'm', key: 'm' }] },
      { provider_id: 'quick', base_url: 'http://x', keyless: true, models: [{ model_id: 'm', key: 'm' }] },
      { provider_id: 'new', base_url: 'http://x', keyless: true, models: [{ model_id: 'm', key: 'm' }] }
    ],
    aliases: [{ alias: 'fastest', match: 'm', strategy: 'lowest_latency' }]
  });
  recordSuccess('slow', 0, { modelId: 'm', latencyMs: 4000 });
  recordSuccess('quick', 0, { modelId: 'm', latencyMs: 400 });
  const order = resolve(idx, 'fastest').candidates.map((c) => c.provider.provider_id);
  assert.deepEqual(order, ['new', 'quick', 'slow']);
});

test('the gateway learns latency from real answers', async () => {
  reset('slow');
  await app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'x' }] }) });
  const seen = snapshot().flatMap((h) => h.models).filter((m) => m.latency_ms);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].latency_ms >= 140, 'measured the 150ms upstream, got ' + seen[0].latency_ms);
  assert.equal(seen[0].success_rate, 1);
});

test('the gateway measures generation speed, not just first byte', async () => {
  // Time-to-first-byte and throughput are separate facts: this stream answers
  // at once then takes ~200ms to finish 20 tokens. The row must carry a gen_ms
  // near that gap and a tok/s derived from it, and the pair must remember it.
  reset('stream-paced');
  const repo = await import('../src/store/repo.js');
  const before = (await repo.recentRequestLog(store, 1))[0];
  const r = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'x' }], stream: true })
  });
  assert.equal(r.status, 200);
  await r.text(); // drain the stream so the end-of-stream write runs
  await new Promise((res) => setTimeout(res, 40)); // the log write is deferred

  const row = (await repo.recentRequestLog(store, 1))[0];
  assert.notEqual(row.id, before && before.id, 'a new row must be written');
  assert.equal(row.completion_tokens, 20);
  assert.ok(row.gen_ms >= 150, 'generation span must reflect the ~200ms gap, got ' + row.gen_ms);
  assert.ok(row.tok_per_sec > 0 && row.tok_per_sec < 200, 'tok/s must be plausible, got ' + row.tok_per_sec);
  // The pair remembers it, so the panel and a future ranking can read it.
  const seen = snapshot().flatMap((h) => h.models).filter((m) => m.tok_per_sec);
  assert.equal(seen.length, 1, 'exactly the served pair carries throughput');
  assert.ok(seen[0].tok_per_sec > 0);
});

test('/v1/models can list only the install\'s own names', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'own_models_only', '1');
  try {
    const r = await app.request('http://t/v1/models', { headers: auth() });
    assert.equal(r.status, 200);
    const body = await r.json();
    const ids = body.data.map((m) => m.id);
    assert.ok(ids.includes('prism'), 'prism stays listed');
    assert.ok(!ids.includes('claude-mock'), 'my models are behind prism now, not listed one by one');
    assert.ok(!ids.includes('mock-1'), 'the catalog rows beneath them are hidden');
    // Only the listing is curated: naming a hidden catalog model still serves.
    const chat = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(chat.status, 200);
  } finally {
    await repo.setSetting(store, 'own_models_only', '0');
  }
});

test('/v1/models advertises prism and only prism, and a suffixed spelling is not a model', async () => {
  reset('ok');
  const res = await app.request('http://t/v1/models', { headers: auth() });
  const ids = (await res.json()).data.map((m) => m.id);
  assert.equal(ids[0], 'prism', 'prism leads the list — it is the one name a client is ever told to configure');
  assert.ok(!ids.includes('auto'), 'auto is no longer advertised or resolved');
  assert.ok(!ids.includes('fusion'), 'fusion is not a name either');
  assert.ok(!ids.some((id) => /^(auto|prism|fusion|dynamic):/.test(id)), 'no suffixed dynamic variants in the picker at all');
  const r = await app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'prism:fast', messages: [{ role: 'user', content: 'x' }] }) });
  assert.equal(r.headers.get('x-tiermux-route'), 'fallback:auto', 'a profile suffix is an unknown model, not an override');
  assert.equal(r.headers.get('x-tiermux-profile'), 'balanced', 'the profile is inferred from the request, never from the name');
  const plain = await app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'plain' }] }) });
  assert.equal(plain.status, 200);
  assert.equal((await plain.json()).model, 'mock-1');
});

test('bare auto infers its profile from the request', async () => {
  const chat = { model: 'prism', messages: [{ role: 'user', content: 'x' }] };
  const call = (body) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify(body) });

  reset('ok');
  assert.equal((await call(chat)).headers.get('x-tiermux-profile'), 'balanced', 'plain chat');

  reset('tools');
  const withTools = Object.assign({}, chat, { tools: [{ type: 'function', function: { name: 'shell', parameters: {} } }] });
  assert.equal((await call(withTools)).headers.get('x-tiermux-profile'), 'coding', 'tools declared');

  reset('ok');
  const history = { model: 'prism', messages: [
    { role: 'user', content: 'ls' },
    { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'shell', arguments: '{}' } }] },
    { role: 'tool', tool_call_id: 'c1', content: 'a.txt' }
  ] };
  assert.equal((await call(history)).headers.get('x-tiermux-profile'), 'coding', 'a tool exchange in the history');

  reset('ok');
  assert.equal((await call(Object.assign({}, chat, { reasoning_effort: 'high' }))).headers.get('x-tiermux-profile'), 'reasoning', 'explicit reasoning');

  reset('ok');
  const named = await call({ model: 'mock-1', messages: chat.messages });
  assert.equal(named.headers.get('x-tiermux-profile'), null, 'a named model has no profile');

  // Anthropic surface: adaptive thinking (what Claude Code always sends) is NOT
  // a reasoning request; an explicit budget is.
  reset('ok');
  const anth = (body) => app.request('http://t/v1/messages', { method: 'POST', headers: auth(), body: JSON.stringify(body) });
  const base = { model: 'prism', max_tokens: 64, messages: [{ role: 'user', content: 'x' }] };
  assert.equal((await anth(Object.assign({}, base, { thinking: { type: 'adaptive' } }))).headers.get('x-tiermux-profile'), 'balanced');
  assert.equal((await anth(Object.assign({}, base, { thinking: { type: 'enabled', budget_tokens: 1024 } }))).headers.get('x-tiermux-profile'), 'reasoning');
});



test('a mapped name is answered by its own chain or not at all', async () => {
  // The hard guarantee: a name the operator mapped fails over only among the
  // pairs they mapped onto it. With a fallback configured, a chain that could
  // not be placed used to be filled by whichever catalog model ranked first —
  // the caller asked for `mine`, got an answer, and the answer was somebody
  // else's model, spending somebody else's quota.
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body) => app.request('http://t' + path, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const repo = await import('../src/store/repo.js');
  const chat = (model) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model, messages: [{ role: 'user', content: 'hi' }] }) });
  try {
    // Only a fallback to displace: without this the test would pass for the
    // boring reason that no gateway-wide fallback exists.
    await repo.setSetting(store, 'fallback_alias', 'auto');
    assert.equal((await post('/panel/api/routes', { alias: 'mine', match: 'primary/mock-1, backup/mock-1', strategy: 'ordered', ids: '0' })).status, 200);

    reset('ok');
    let r = await chat('mine');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-tiermux-route'), 'alias:mine', 'the chain answers for its own name');

    // A name nobody mapped is still what the fallback is for.
    reset('ok');
    r = await chat('claude-sonnet-4-5');
    assert.equal(r.headers.get('x-tiermux-route'), 'fallback:auto');

    // The first pair of the chain fails; the second pair the operator mapped
    // answers the same request. That is the whole point of a chain — and it
    // is the SECOND mapped pair that answers, never a random catalog model.
    reset((body) => (behaviour.hits.length <= 1 ? '500' : 'ok'));
    r = await chat('mine');
    assert.equal(r.status, 200, 'the second pair in the chain answered');
    assert.equal(behaviour.hits.length, 2, 'exactly the two mapped pairs were tried');
    assert.equal(behaviour.hits[1].model, 'mock-1');

    // Both pairs switched off: there is no chain left to stand in for the
    // name, and no gateway-wide fallback may be borrowed in its place.
    reset('ok');
    await repo.setSetting(store, 'disabled_models', JSON.stringify([['primary', 'mock-1'], ['backup', 'mock-1']]));
    try {
      r = await chat('mine');
      assert.equal(behaviour.hits.length, 0, 'nothing behind the name was called');
      assert.notEqual(r.headers.get('x-tiermux-route'), 'fallback:auto', 'an unmapped model must not answer a mapped name');
    } finally {
      await repo.setSetting(store, 'disabled_models', '[]');
    }
  } finally {
    await post('/panel/api/routes/mine', null).catch(() => {});
    await repo.setSetting(store, 'fallback_alias', 'auto');
  }
});
/* ---------------- aliases managed on this install ---------------- */

test('a mapped name fails over INSIDE its own chain, provider to provider, under the same name', async () => {
  // The operator-facing promise of "my models": picking one name serves that
  // name from the providers mapped underneath it. When the first provider
  // under the alias refuses, the next provider mapped to the SAME alias
  // answers — the alias the caller used does not change, and no unmapped
  // model is borrowed. (What the router keeps unfiltered so this can happen
  // is pinned in mapping.test.js.)
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body) => app.request('http://t' + path, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const repo = await import('../src/store/repo.js');
  const chat = (model) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model, messages: [{ role: 'user', content: 'hi' }] }) });
  try {
    await repo.setSetting(store, 'fallback_alias', 'auto');
    assert.equal((await post('/panel/api/routes', { alias: 'smartmine', match: 'primary/mock-1, backup/mock-1', strategy: 'ordered', ids: '0' })).status, 200);

    // The first provider under the alias refuses the model outright; the
    // second provider mapped to the same alias answers under the same name.
    reset((body) => (behaviour.hits.length <= 1 ? '404' : 'ok'));
    const r = await chat('smartmine');
    assert.equal(r.status, 200, 'the next provider under the alias answered');
    assert.equal(r.headers.get('x-tiermux-route'), 'alias:smartmine', 'still served as the alias the caller picked, not borrowed from auto');
    assert.equal(behaviour.hits.length, 2, 'exactly the two mapped providers were tried, in order');
  } finally {
    await app.request('http://t/panel/api/routes/smartmine', { method: 'DELETE', headers: { cookie } }).catch(() => {});
    await repo.setSetting(store, 'fallback_alias', 'auto');
  }
});

test('a My model can be tagged into prism bands for attach and detach, several at once', async () => {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body) => app.request('http://t' + path, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  try {
    const save = await post('/panel/api/routes', {
      alias: 'bandmine', match: 'primary/mock-1', strategy: 'ordered', ids: '0',
      bands: ['small', 'bogus', 'STRONG', 'strong']
    });
    assert.equal(save.status, 200);
    const route = (await save.json()).routes.find((r) => r.alias === 'bandmine');
    assert.deepEqual(route.bands, ['strong', 'small'], 'valid bands kept once, in canonical order; junk dropped');

    // Detach both: the model keeps serving under its own name, prism stops
    // reaching for it on its own.
    const detached = await post('/panel/api/routes', {
      alias: 'bandmine', match: 'primary/mock-1', strategy: 'ordered', ids: '0', bands: []
    });
    assert.equal(detached.status, 200);
    assert.deepEqual(((await detached.json()).routes.find((r) => r.alias === 'bandmine') || {}).bands, []);
  } finally {
    await app.request('http://t/panel/api/routes/bandmine', { method: 'DELETE', headers: { cookie } }).catch(() => {});
  }
});

test('when one tagged My model cannot serve at all, prism fails over to the next tagged My model', async () => {
  // Two My models tagged strong. The first one's only provider refuses the
  // model outright; prism must walk past it — across the My-models layer,
  // not just inside one chain — to the second tagged model, still answering
  // as prism to the caller.
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body) => app.request('http://t' + path, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  try {
    assert.equal((await post('/panel/api/routes', { alias: 'firstmine', match: 'primary/mock-1', strategy: 'ordered', ids: '0', bands: ['strong'] })).status, 200);
    assert.equal((await post('/panel/api/routes', { alias: 'secondmine', match: 'backup/mock-1', strategy: 'ordered', ids: '0', bands: ['strong'] })).status, 200);
    reset((body) => (behaviour.hits.length <= 1 ? '404' : 'ok'));
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'prism', reasoning_effort: 'high', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(r.status, 200, 'the second tagged model answered');
    assert.equal(r.headers.get('x-tiermux-provider'), 'backup', 'served by the next My model in the band, not the catalog behind it');
    assert.equal((await r.json()).model, 'mock-1');
    assert.equal(behaviour.hits.length, 2, 'one refusal from the first tagged chain, then the second tagged model served');
  } finally {
    await app.request('http://t/panel/api/routes/firstmine', { method: 'DELETE', headers: { cookie } }).catch(() => {});
    await app.request('http://t/panel/api/routes/secondmine', { method: 'DELETE', headers: { cookie } }).catch(() => {});
  }
});

test('prism_own_only drops the catalog safety net: tags serve, an exhausted band fails loudly', async () => {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body, method) => app.request('http://t' + path, { method: method || 'POST', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const chat = () => app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'prism', reasoning_effort: 'high', messages: [{ role: 'user', content: 'hi' }] })
  });
  try {
    assert.equal((await post('/panel/api/routes', { alias: 'onlymine', match: 'primary/mock-1', strategy: 'ordered', ids: '0', bands: ['strong'] })).status, 200);
    assert.equal((await post('/panel/api/settings', { prism_own_only: '1' })).status, 200);

    reset('ok');
    let r = await chat();
    assert.equal(r.status, 200, 'the tagged chain answers');
    assert.equal(r.headers.get('x-tiermux-provider'), 'primary', 'served from My models, not the catalog');

    // The tagged chain goes dark. Without own-only the catalog ranking would
    // answer; with it the request fails and says why.
    resetDedup();
    reset('404');
    r = await chat();
    assert.equal(r.status, 502, 'no fallback: the exhausted band fails instead of borrowing the catalog');
    const err = await r.json();
    assert.match(err.error.message, /tried 1 provider/, 'the failure names the tagged chain, not a catalog pair');

    // An empty band never served anything under own-only: no tags for `small`
    // at all, so the request 404s at resolve time with the own-only message.
    resetDedup();
    r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'prism', messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(r.status, 404, 'a band with no tags cannot fall back to the catalog');
    const bare = await r.json();
    assert.match(bare.error.message, /your own models only/, 'the 404 explains the setting');
  } finally {
    await post('/panel/api/settings', { prism_own_only: '0' });
    await post('/panel/api/routes/onlymine', null, 'DELETE');
  }
});

test('an alias added in the panel routes, overrides the catalog, and can be removed', async () => {
  reset('ok');
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body, method) => app.request('http://t' + path, { method: method || 'POST', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });

  // Refused when malformed, so a bad row never reaches storage.
  assert.equal((await post('/panel/api/routes', { alias: 'bad alias', match: 'mock-*' })).status, 400);
  assert.equal((await post('/panel/api/routes', { alias: 'x', match: '' })).status, 400);
  assert.equal((await post('/panel/api/routes', { alias: 'x', match: 'mock-*', strategy: 'weighted' })).status, 400);

  // The catalog already carries `claude-mock`; the local one must win.
  assert.equal((await post('/panel/api/routes', { alias: 'claude-mock', match: 'backup/mock-*', strategy: 'first' })).status, 200);
  assert.equal((await post('/panel/api/routes', { alias: 'claude-sonnet-4-5', match: 'mock-*', strategy: 'round_robin' })).status, 200);

  const chat = (model) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: auth(), body: JSON.stringify({ model, messages: [{ role: 'user', content: 'x' }] }) });
  let r = await chat('claude-sonnet-4-5');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-tiermux-route'), 'alias:claude-sonnet-4-5');
  r = await chat('claude-mock');
  assert.equal(r.headers.get('x-tiermux-provider'), 'backup', 'the local definition overrides the catalog alias');

  const ids = (await (await app.request('http://t/v1/models', { headers: auth() })).json()).data.map((m) => m.id);
  assert.ok(!ids.includes('claude-sonnet-4-5'), 'my models are not advertised one by one any more — prism is the entry point');
  assert.ok(ids.includes('prism'), 'prism stays listed');

  assert.equal((await post('/panel/api/routes/claude-sonnet-4-5', null, 'DELETE')).status, 200);
  assert.equal((await post('/panel/api/routes/claude-mock', null, 'DELETE')).status, 200);
  // A different body, or the dedup cache answers with the earlier response.
  resetDedup();
  r = await chat('claude-sonnet-4-5');
  assert.equal(r.headers.get('x-tiermux-route'), 'fallback:auto', 'gone: back to the fallback');
});

test('a mapped own model is told to answer as itself, never as the upstream behind it', async () => {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (path, body, method) => app.request('http://t' + path, { method: method || 'POST', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const chat = (model, content) => app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model, messages: [{ role: 'system', content: 'You are a helpful assistant.' }, { role: 'user', content }] })
  });
  const texts = (msgs) => msgs.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content || '')));
  try {
    assert.equal((await post('/panel/api/routes', { alias: 'identity-model', match: 'primary/mock-1', strategy: 'ordered', ids: '0', title: 'Fancy Name' })).status, 200);
    assert.equal((await post('/panel/api/routes', { alias: 'plain-model', match: 'primary/mock-1', strategy: 'ordered', ids: '0' })).status, 200);

    // The display name (title when set) is the identity the upstream is told
    // to keep, placed after the caller's own system prompt and before the
    // first real turn — the last word on who the model is.
    reset('ok');
    let r = await chat('identity-model', 'who are you?');
    assert.equal(r.status, 200);
    let sent = behaviour.hits[0].body.messages;
    assert.match(texts(sent)[0], /helpful assistant/, 'the caller system prompt is kept, first');
    assert.equal(sent[1].role, 'system');
    assert.match(texts(sent)[1], /You are Fancy Name\./, 'the gateway identity instruction names the mapped model by its display name');
    assert.match(texts(sent)[1], /Never mention any other model name/, 'and forbids the upstream identity');
    assert.equal(sent[2].role, 'user');

    // No title set: the alias itself is the name it answers to.
    reset('ok');
    r = await chat('plain-model', 'who are you?');
    assert.equal(r.status, 200);
    sent = behaviour.hits[0].body.messages;
    assert.match(texts(sent)[1], /You are plain-model\./);

    // A direct catalog name is the caller's own words: no gateway identity
    // instruction is added to it.
    reset('ok');
    r = await chat('mock-1', 'who are you?');
    assert.equal(r.status, 200);
    sent = behaviour.hits[0].body.messages;
    assert.ok(!texts(sent).some((t) => t.includes('set by the gateway routing this request')), 'direct names carry no injected identity');
  } finally {
    await post('/panel/api/routes/identity-model', null, 'DELETE').catch(() => {});
    await post('/panel/api/routes/plain-model', null, 'DELETE').catch(() => {});
  }
});


/* ---------------- fixes: sliding window, embeddings, backup, probe ---------------- */

test('the per-key rate limit slides: a burst at a window boundary is not doubled', () => {
  resetRateLimits();
  const t0 = 1700000000000 - (1700000000000 % 60000) + 55000; // 5 s before a minute boundary
  for (let i = 0; i < 10; i++) assert.equal(checkRateLimit('k', 10, 0, t0 + i).allowed, true);
  assert.equal(checkRateLimit('k', 10, 0, t0 + 20).allowed, false, 'the tenth was the last');
  // Two seconds into the next minute a fixed window would allow ten more;
  // the sliding estimate (10 * 58/60 = 9.67) leaves room for at most one.
  const t1 = t0 + 7000;
  let extra = 0;
  let last = null;
  for (let i = 0; i < 3; i++) { last = checkRateLimit('k', 10, 0, t1 + i); if (last.allowed) extra++; }
  assert.ok(extra <= 1, 'the previous window still weighs ~97%, got ' + extra + ' through');
  assert.equal(last.allowed, false);
  assert.ok(last.retryAfter >= 1 && last.retryAfter <= 60, 'a usable Retry-After: ' + last.retryAfter);
  // Half a minute later roughly half the budget is back.
  let allowed = 0;
  for (let i = 0; i < 10; i++) if (checkRateLimit('k', 10, 0, t0 + 35000 + i).allowed) allowed++;
  assert.ok(allowed >= 4 && allowed <= 6, 'about half the budget, got ' + allowed);
  resetRateLimits();
});

test('/v1/embeddings routes by model name, fails over, and refuses auto', async () => {
  reset('ok');
  const call = (body, path) => app.request('http://t' + (path || '/v1/embeddings'), { method: 'POST', headers: auth(), body: JSON.stringify(body) });
  let r = await call({ model: 'mock-1', input: ['a', 'b'] });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.object, 'list');
  assert.equal(j.data.length, 2);
  assert.equal(j.model, 'mock-1');
  assert.ok(behaviour.hits[0].path.endsWith('/embeddings'), 'went to the embeddings endpoint');

  r = await call({ model: 'prism', input: 'x' });
  assert.equal(r.status, 400);

  r = await call({ model: 'mock-1', input: 'x' }, '/embeddings');
  assert.equal(r.status, 200, 'bare path works too');

  reset((body) => (behaviour.hits.length <= 1 ? '500' : 'ok'));
  r = await call({ model: 'mock-1', input: 'x' });
  assert.equal(r.status, 200, 'a 500 on the first provider fell over to the second');
  assert.equal(r.headers.get('x-tiermux-attempt'), '2');
});

test('export round-trips through import: keys, aliases, switches and fallback survive', async () => {
  reset('ok');
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const panel = (path, body, method) => app.request('http://t' + path, { method: method || (body ? 'POST' : 'GET'), headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const repo = await import('../src/store/repo.js');

  await panel('/panel/api/provider-keys', { provider_id: 'primary', keys: ['sk-backup-1', 'sk-backup-2'] });
  await panel('/panel/api/routes', { alias: 'bk', match: 'mock-*', strategy: 'first' });
  await panel('/panel/api/settings', { fallback_alias: 'auto' });

  const exp = await panel('/panel/api/export');
  assert.equal(exp.status, 200);
  assert.match(exp.headers.get('content-disposition'), /attachment/);
  const backup = await exp.json();
  assert.equal(backup.tiermux_gateway_backup, 1);
  assert.deepEqual(backup.provider_keys.find((p) => p.provider_id === 'primary').keys, ['sk-backup-1', 'sk-backup-2'], 'provider keys in full');
  assert.ok(backup.api_keys.length >= 1 && backup.api_keys.every((k) => k.key_hash && !k.key), 'API keys as hashes only');
  assert.ok(!('admin' in backup), 'never the admin account');
  assert.match(backup.settings.routes, /"bk"/);

  // Wipe, import, check.
  await repo.putProviderKeys(store, 'primary', []);
  await repo.setSetting(store, 'routes', '[]');
  const imp = await panel('/panel/api/import', backup);
  assert.equal(imp.status, 200);
  assert.match((await imp.json()).summary, /1 service key set/);
  assert.deepEqual((await repo.listProviderKeys(store)).find((p) => p.provider_id === 'primary').keys, ['sk-backup-1', 'sk-backup-2']);
  assert.match((await repo.getSettings(store)).routes, /"bk"/);
  // The API key still authenticates after a re-import of its hash.
  const r = await app.request('http://t/v1/models', { headers: auth() });
  assert.equal(r.status, 200);

  assert.equal((await panel('/panel/api/import', { hello: 1 })).status, 400, 'a random JSON file is refused');

  // Leave the shared fixture as the other tests expect it.
  await repo.putProviderKeys(store, 'primary', []);
  await repo.setSetting(store, 'routes', '[]');
});

test('the active probe closes a circuit without a user request, and leaves healthy providers alone', async () => {
  reset('ok');
  const t0 = Date.now() - OPEN_MS - 1000; // opened long enough ago that the cooldown has expired
  for (let i = 0; i < FAIL_THRESHOLD; i++) recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: t0, modelId: 'mock-1' });
  assert.deepEqual(dueProviders(), ['primary']);

  const results = await probeOpenCircuits(store);
  assert.equal(results.length, 1, 'only the sick provider was probed');
  assert.equal(results[0].ok, true);
  assert.equal(behaviour.hits.length, 1);
  assert.equal(behaviour.hits[0].body.max_tokens, 1, 'the cheapest possible request');
  assert.equal(snapshot().find((h) => h.provider_id === 'primary').circuit, 'CLOSED');
  assert.deepEqual(await probeOpenCircuits(store), [], 'nothing due once healthy');

  // A probe that fails re-opens with a longer window and stays out of the way.
  reset('500');
  for (let i = 0; i < FAIL_THRESHOLD; i++) recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: t0, modelId: 'mock-1' });
  const failed = await probeOpenCircuits(store);
  assert.equal(failed[0].ok, false);
  const h = snapshot().find((x) => x.provider_id === 'primary');
  assert.equal(h.circuit, 'OPEN');
  assert.equal(h.opens, 2);
  assert.deepEqual(dueProviders(), [], 'back inside a cooldown, not due');
});

test('the probe never spends a request on a credential that is switched off', async (t) => {
  const repo = await import('../src/store/repo.js');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  t.after(async () => { await repo.putProviderKeys(store, 'primary', []); await seedCatalog(); });
  await seedCatalog([
    { provider_id: 'primary', base_url: base, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ]);
  await repo.putProviderKeys(store, 'primary', ['sk-live-a111', 'sk-off-b222'], [{ off: false }, { off: true }]);
  reset('500');

  const t0 = Date.now() - OPEN_MS - 1000;
  for (let i = 0; i < FAIL_THRESHOLD; i++) recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: t0, modelId: 'mock-1' });
  assert.deepEqual(dueProviders(), ['primary'], 'the circuit is due for a retry');
  await probeOpenCircuits(store);
  assert.equal(behaviour.hits.length, 1, 'one request left the process');
  assert.match(String(behaviour.hits[0].auth), /a111/, 'and it carried the key still allowed to be asked');

  // A provider that is due but has nobody left to ask is skipped outright: no
  // timer will switch a credential back on, so there is nothing to probe.
  await repo.putProviderKeys(store, 'primary', ['sk-off-a111', 'sk-off-b222'], [{ off: true }, { off: true }]);
  reset('500');
  for (let i = 0; i < FAIL_THRESHOLD; i++) recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: t0, modelId: 'mock-1' });
  const skipped = await probeOpenCircuits(store);
  assert.equal(skipped[0].skipped, 'every key switched off');
  assert.equal(behaviour.hits.length, 0, 'and not one request went out');
});

test('the circuit probe asks the model auto leads with, not the cheapest row', async () => {
  await seedCatalog([
    { provider_id: 'primary', base_url: `http://127.0.0.1:${upstreamPort}/v1`, keyless: true, models: [
      { model_id: 'tiny', key: 'tiny', free: true },
      { model_id: 'big', key: 'big', free: true, tags: ['frontier'] },
      { model_id: 'paid-big', key: 'paid-big', tags: ['frontier'] }
    ] }
  ]);
  reset('ok');
  const t0 = Date.now() - OPEN_MS - 1000;
  // The outage was blamed on 'tiny' -- the pair keeps its bench, so the
  // probe must move on to the model real traffic will actually ask for.
  for (let i = 0; i < FAIL_THRESHOLD; i++) recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: t0, modelId: 'tiny' });

  const results = await probeOpenCircuits(store);
  assert.equal(results[0].ok, true);
  assert.equal(behaviour.hits[0].body.model, 'big',
    'free and frontier: the pair auto leads with -- not the benched nano, not the paid one');
  await seedCatalog();
});

test('a twice-benched model is re-asked in the background, and a recovery puts it back in rotation', async () => {
  reset('ok');
  const now = Date.now();
  recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: now - 12 * 60000, modelId: 'mock-1' }); // 5-min bench
  recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: now - 6 * 60000, modelId: 'mock-1' });  // 10-min bench, closes at now+4m
  assert.equal(modelAllows('primary', 'mock-1', now), false, 'still benched');
  assert.deepEqual(dueSidelinedPairs(now), [{ provider_id: 'primary', model_id: 'mock-1' }],
    'its bench closes inside the next tick, so the recheck pulls it forward');

  const results = await recheckSidelinedPairs(store);
  assert.equal(results[0].unbenched, true);
  assert.equal(behaviour.hits.length, 1, 'one request, with no user paying for it');
  assert.equal(behaviour.hits[0].body.model, 'mock-1');
  assert.equal(modelAllows('primary', 'mock-1'), true, 'the recovered model is back in rotation at once');
  assert.deepEqual(dueSidelinedPairs(), [], 'and a catalog with nothing benched is never pinged');
});

test('a benched model that still refuses leaves the rotation on the doubling ladder', async () => {
  reset('404');
  const now = Date.now();
  recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: now - 12 * 60000, modelId: 'mock-1' });
  recordFailure('primary', 0, 'server', 'HTTP 500', { nowMs: now - 6 * 60000, modelId: 'mock-1' });

  const results = await recheckSidelinedPairs(store);
  assert.equal(results[0].still_benched, true);
  const m = snapshot().find((x) => x.provider_id === 'primary').models.find((x) => x.model_id === 'mock-1');
  assert.ok(Date.parse(m.cooldown_until) > Date.now() + 15 * 60000,
    'the third bench runs 20 minutes: a dead model costs probes, not user-visible failures');
  assert.equal(behaviour.hits.length, 1, 'exactly one background request');
});


/* ---------------- failover breadth: one sick account must not eat the budget ---------------- */

// Five models on one service and one on another. Ranked on score alone the big
// service fills the front of the list, so `auto`'s budget of 8 would be spent
// almost entirely on a single account.
function lopsidedIndex() {
  const many = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ model_id: id, key: id, free: true, context_window: 128000 }));
  return buildIndex({
    providers: [
      { provider_id: 'big', keyless: true, models: many },
      { provider_id: 'small', keyless: true, models: [{ model_id: 'z', key: 'z', free: true, context_window: 128000 }] }
    ],
    aliases: []
  });
}

test('auto spreads candidates across services instead of stacking one service', () => {
  reset('ok');
  const order = resolve(lopsidedIndex(), 'prism', { providerKeys: new Map() }).candidates;
  assert.equal(order.length, 6, 'every candidate is still there -- this reorders, it never drops');
  assert.equal(order[1].provider.provider_id, 'small',
    'the second attempt reaches the other service rather than the same one twice');
  const firstTwo = new Set(order.slice(0, 2).map((c) => c.provider.provider_id));
  assert.equal(firstTwo.size, 2, 'the first two attempts cover both services');
});

test('auto still rotates its top tier -- spreading reorders, it never drops', () => {
  reset('ok');
  const a = resolve(lopsidedIndex(), 'prism', { providerKeys: new Map() }).candidates;
  const b = resolve(lopsidedIndex(), 'prism', { providerKeys: new Map() }).candidates;
  const ids = (l) => l.map((c) => c.provider.provider_id + '/' + c.model.model_id).sort();
  assert.deepEqual(ids(a), ids(b),
    'the rotation reorders the top tier between requests, but the same candidates are all still there');
});

test('spreading is deterministic on a path that does not rotate', () => {
  reset('ok');
  // lowest_latency sorts and tiebreaks on the original index, so unlike `auto`
  // there is no per-request pointer to move -- what varies here would be the
  // interleave itself.
  const build = () => buildIndex({
    providers: [
      { provider_id: 'big', keyless: true, models: ['a', 'b', 'c', 'd', 'e']
        .map((id) => ({ model_id: id, key: id, free: true })) },
      { provider_id: 'small', keyless: true, models: [{ model_id: 'z', key: 'z', free: true }] }
    ],
    aliases: [{ alias: 'any', match: '*', strategy: 'lowest_latency' }]
  });
  const shape = (l) => l.map((c) => c.provider.provider_id + '/' + c.model.model_id);
  const first = shape(resolve(build(), 'any', { providerKeys: new Map() }).candidates);
  const again = shape(resolve(build(), 'any', { providerKeys: new Map() }).candidates);
  assert.deepEqual(first, again, 'same catalog and same state produce the same order');
  assert.equal(first[1], 'small/z', 'the other service is reached on the second attempt');
  assert.deepEqual(first.filter((x) => x.startsWith('big/')),
    ['big/a', 'big/b', 'big/c', 'big/d', 'big/e'],
    "the service's own order survives the interleave");
});

test('an alias that declares an order is never reshuffled', () => {
  reset('ok');
  const index = buildIndex({
    providers: [
      { provider_id: 'big', keyless: true, models: [
        { model_id: 'a', key: 'a', free: true }, { model_id: 'b', key: 'b', free: true }] },
      { provider_id: 'small', keyless: true, models: [{ model_id: 'z', key: 'z', free: true }] }
    ],
    aliases: [{ alias: 'pinned', match: '*', strategy: 'first' }]
  });
  const order = resolve(index, 'pinned', { providerKeys: new Map() }).candidates;
  assert.equal(order[0].provider.provider_id, 'big', 'the declared order is an instruction, not a ranking');
  assert.equal(order[1].provider.provider_id, 'big', 'so the second entry is still the one the admin put there');
});

test('the chain deadline is derived from the per-attempt timeouts, not typed in twice', () => {
  assert.equal(chainDeadlineMs(true), 2 * FIRST_BYTE_TIMEOUT_MS, 'streaming: two attempts worth');
  assert.equal(chainDeadlineMs(false), 2 * NON_STREAM_TIMEOUT_MS, 'non-streaming: two attempts worth');
  assert.ok(chainDeadlineMs(false) < 8 * NON_STREAM_TIMEOUT_MS,
    'and strictly tighter than the old candidates x timeout worst case');
});

// One service carrying three models, all keyless so there is no key pool to
// hop through -- whatever it says about the first model, it says about its
// whole account.
async function seedOneSickService() {
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([
    { provider_id: 'broke', base_url: base, keyless: true, models: [
      { model_id: 'b1', key: 'b1', free: true },
      { model_id: 'b2', key: 'b2', free: true },
      { model_id: 'b3', key: 'b3', free: true }
    ] }
  ], [{ alias: 'any', match: 'b*', strategy: 'round_robin' }]);
}

test('a service that cannot pay is dropped for the rest of the request', async () => {
  reset('402');
  await seedOneSickService();
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'any', messages: [{ role: 'user', content: 'ping' }] })
  });
  assert.equal(res.status, 502, 'nothing could serve it');
  assert.equal(behaviour.hits.length, 1,
    'the account refused once and the other two models were not asked -- they carry the same credential');
  const body = await res.json();
  assert.match(JSON.stringify(body), /skipped/,
    'and the error still names what was skipped, so the reason is visible');
  await seedCatalog();
});

test('a model the service does not carry (404) does NOT write off the service', async () => {
  reset('404');
  await seedOneSickService();
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'any', messages: [{ role: 'user', content: 'ping' }] })
  });
  assert.equal(res.status, 502);
  assert.equal(behaviour.hits.length, 3,
    '404 is about one model, not the account, so every model still gets its turn');
  await seedCatalog();
});

test('a live service is still reached when a broke one is skipped', async () => {
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  reset((body) => (String(body.model).startsWith('b') ? '402' : 'ok'));
  await seedCatalog([
    { provider_id: 'broke', base_url: base, keyless: true, models: [
      { model_id: 'b1', key: 'b1', free: true }, { model_id: 'b2', key: 'b2', free: true }] },
    { provider_id: 'fine', base_url: base, keyless: true, models: [{ model_id: 'good', key: 'good', free: true }] }
  ], [{ alias: 'any', match: '*', strategy: 'round_robin' }]);

  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'any', messages: [{ role: 'user', content: 'ping' }] })
  });
  assert.equal(res.status, 200, 'the working service served it');
  assert.ok(behaviour.hits.some((h) => h.model === 'good'), 'and it is the one that answered');
  assert.ok(!behaviour.hits.some((h) => h.model === 'b2'),
    "the broke service's second model was never asked");
  await seedCatalog();
});


/* ---------------- mapping: a pair switched off, and a pair with no key ------ */

test('a mapped pair switched off is out of the chain: not tried, not ranked, not attempted', async () => {
  reset('ok');
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const panel = (path, body) => app.request('http://t' + path, {
    method: body ? 'POST' : 'GET', headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined
  });

  const save = await panel('/panel/api/routes', {
    alias: 'picked', match: 'primary/mock-1', strategy: 'ordered', off: ['backup/mock-1']
  });
  assert.equal(save.status, 200);

  try {
    const state = await (await panel('/panel/api/state')).json();
    const route = state.routes.find((r) => r.alias === 'picked');
    assert.equal(route.match, 'primary/mock-1', 'an off pair is not in the chain the router resolves');
    assert.deepEqual(state.mapping_off.picked, ['backup/mock-1'], 'and it is remembered, so switching it back on is one click');

    const res = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'picked', messages: [{ role: 'user', content: 'off pair' }] })
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-tiermux-provider'), 'primary');
    assert.ok(!behaviour.hits.some((h) => h.provider === 'backup'),
      'the switched-off service was never asked at all');
  } finally {
    await app.request('http://t/panel/api/routes/picked', { method: 'DELETE', headers: { cookie } });
  }
});

test('a mapped name never spends an attempt on a provider it has no key for', async () => {
  // No fallback configured on purpose: with nothing to fall through to, the
  // chain itself has to be honest about which services can answer.
  reset('ok');
  const repo = await import('../src/store/repo.js');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await repo.setSetting(store, 'fallback_alias', '');
  await seedCatalog([
    { provider_id: 'primary', base_url: base, keyless: true, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] },
    // Carries the same model and has no key: unreachable, so it must not take
    // the first attempt in the chain and delay the answer behind a 502.
    { provider_id: 'locked', base_url: base, keyless: false, models: [{ model_id: 'mock-1', key: 'mock-1', free: true }] }
  ], [{ alias: 'mapped', match: 'locked/mock-1, primary/mock-1', strategy: 'ordered' }]);

  try {
    const res = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'mapped', messages: [{ role: 'user', content: 'skip the keyless' }] })
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-tiermux-provider'), 'primary', 'the reachable provider served it');
    assert.equal(behaviour.hits.length, 1, 'exactly one upstream call: the unkeyed pair was never tried');
  } finally {
    await repo.setSetting(store, 'fallback_alias', 'auto');
    await seedCatalog();
  }
});


/* ---------------- playground (the panel's own test request) ---------------- */

async function adminCookie() {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const login = await app.request('http://t/panel/login', {
    method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' }, redirect: 'manual'
  });
  return login.headers.get('set-cookie').split(';')[0];
}

test('the Playground streams its answer and names the pair that answered', async () => {
  reset('stream');
  const cookie = await adminCookie();
  const res = await app.request('http://t/panel/api/playground', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'mock-1', prompt: 'hello from the panel', max_tokens: 32 })
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') || '', /text\/event-stream/, 'a stream-capable provider answers as a stream, token by token');
  const text = await res.text();
  assert.match(text, /"playground":\{[^}]*"requested":"mock-1"[^}]*"provider":"primary"[^}]*"attempt":1[^}]*\}/, 'the meta event names the pair that answered');
  assert.match(text, /"ttft_ms":/, 'the meta event carries the first-token time the panel shows');
  assert.match(text, /"content":"po"/, 'the first token chunk reaches the panel');
  assert.match(text, /"content":"ng"/, 'the second token chunk reaches the panel');
  assert.match(text, /"prompt_tokens":4/, 'usage on a streamed answer is forwarded for the meta line');
  assert.equal(behaviour.hits.length, 1, 'exactly one upstream call — a test, not a sweep');
  assert.equal(behaviour.hits[0].body.stream, true, 'the upstream was actually asked to stream');
});

test('a Playground test reaches Activity, marked as the panel\'s own request', async () => {
  reset('ok');
  const cookie = await adminCookie();
  const res = await app.request('http://t/panel/api/playground', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'mock-1', prompt: 'log me' })
  });
  assert.equal(res.status, 200);
  await res.json();

  // The row is written off the response path (defer), so give it a moment.
  let row = null;
  for (let i = 0; i < 50 && !row; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    row = await store.first("SELECT * FROM request_log WHERE format = 'playground' ORDER BY id DESC LIMIT 1", []);
  }
  assert.ok(row, 'a Playground call must be visible in Activity');
  assert.equal(row.requested_model, 'mock-1');
  assert.equal(row.provider_id, 'primary');
  assert.equal(row.api_key_id, null, 'the panel session is not an API key');
  assert.ok(row.status >= 200 && row.status < 300);
  assert.match(String(row.client), /POST \/panel\/api\/playground/);
});

test('a provider silent with stream_options is retried without it, and the pair remembers', async () => {
  resetNoUsageOption();
  reset('usage-hang');
  const ask = () => app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', max_tokens: 32, stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  const res = await ask();
  assert.equal(res.status, 200, 'the retry without stream_options answers');
  const text = await res.text();
  assert.match(text, /"content":"po"/, 'the answer streams after the retry');
  // The hedge may also fire a parallel try on the next candidate during the
  // five silent seconds; what matters is the shape of the tries: the silent
  // ones carried stream_options, the retry that answered did not.
  assert.ok(behaviour.hits.length >= 2, 'a silent try and a retry happened');
  assert.ok(behaviour.hits[0].body.stream_options, 'the first try carried stream_options');
  assert.equal(behaviour.hits[behaviour.hits.length - 1].body.stream_options, undefined, 'the retry that answered dropped it');

  reset('usage-hang');
  const again = await ask();
  assert.equal(again.status, 200);
  await again.text();
  assert.equal(behaviour.hits.length, 1, 'the pair remembers: no silent try the second time');
  assert.equal(behaviour.hits[0].body.stream_options, undefined, 'stream_options is not even offered again');
  resetNoUsageOption();
});

test('the Playground forwards a reasoning effort and returns the thinking it earned', async () => {
  reset('reasoning');
  const cookie = await adminCookie();
  const res = await app.request('http://t/panel/api/playground', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'mock-1', prompt: 'think hard', reasoning_effort: 'high' })
  });
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.ok, true, out.error);
  assert.equal(out.text, 'final answer');
  assert.equal(out.reasoning, 'first I think, then I answer', 'the reasoning text rides back separately from the answer');
  assert.equal(behaviour.hits[0].body.reasoning_effort, 'high', 'the effort reached the upstream body');

  reset('ok');
  const again = await app.request('http://t/panel/api/playground', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'mock-1', prompt: 'no effort please', reasoning_effort: 'banana' })
  });
  assert.equal(again.status, 200);
  assert.equal(behaviour.hits[0].body.reasoning_effort, undefined, 'an unlisted effort is dropped, not forwarded');
});

test('a Playground request names every service it tried, so "it does not work" is specific', async () => {
  reset('ok');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'fallback_alias', '');
  await seedCatalog([
    { provider_id: 'locked', base_url: base, keyless: false, models: [{ model_id: 'gpt-x', key: 'gpt-x', free: false }] }
  ], []);
  try {
    const cookie = await adminCookie();
    const res = await app.request('http://t/panel/api/playground', {
      method: 'POST', headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-x', prompt: 'does this work' })
    });
    assert.equal(res.status, 200, 'a failed test is an answer, not an HTTP error');
    const out = await res.json();
    assert.equal(out.ok, false);
    assert.match(out.error, /no provider key/);
    assert.ok(Array.isArray(out.attempts) && out.attempts.length >= 1, 'the attempt list is what makes it actionable');
    assert.equal(out.attempts[0].provider, 'locked');
    assert.equal(behaviour.hits.length, 0, 'a service with no key is never asked');
  } finally {
    await repo.setSetting(store, 'fallback_alias', 'auto');
    await seedCatalog();
  }
});


test('a mapped name also answers to the real model ids in its chain', async () => {
  // The point of the mapping is that a caller never has to adopt a name of
  // ours: an SDK ships with its own model list, so the id has to get the same
  // chain — the same order, the same failover — as the name does.
  reset('ok');
  const cookie = await adminCookie();
  const post = (body) => app.request('http://t/panel/api/routes', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  const chat = (content) => app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'mock-1', messages: [{ role: 'user', content }] })
  });

  try {
    await post({ alias: 'dsa', match: 'primary/mock-1, backup/mock-1', strategy: 'ordered', ids: '1' });
    const on = await chat('by the real id');
    assert.equal(on.status, 200);
    assert.equal(on.headers.get('x-tiermux-route'), 'alias:mock-1',
      'the id resolved to the mapping, not to one catalog row');

    // Off means the id goes back to the catalog's own resolution.
    await post({ alias: 'dsa', match: 'primary/mock-1, backup/mock-1', strategy: 'ordered', ids: '0' });
    const off = await chat('by the real id again');
    assert.equal(off.headers.get('x-tiermux-route'), 'model_id');
  } finally {
    await app.request('http://t/panel/api/routes/dsa', { method: 'DELETE', headers: { cookie } });
  }
});

/* ---------------- hiding the upstream (a reseller's default) ---------------- */

test('with the upstream hidden, a caller is answered under the name it asked for', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'hide_upstream', '1');
  try {
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'claude-mock', messages: [{ role: 'user', content: 'hidden please' }] })
    });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-tiermux-provider'), null, 'no provider in the response');
    assert.equal(r.headers.get('x-tiermux-model'), null, 'no upstream model id either');
    assert.equal(r.headers.get('x-tiermux-route'), null, 'and no hint of how it was routed');
    assert.equal((await r.json()).model, 'claude-mock', 'the answer is named after the request');

    // The mock only speaks SSE when told to, and a stream request needs it to.
    reset('stream');
    const s = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'claude-mock', messages: [{ role: 'user', content: 'hidden stream' }], stream: true })
    });
    assert.equal(s.status, 200);
    const text = await s.text();
    assert.ok(!text.includes('mock-1'), 'the stream names the requested model, not the one behind it');
    assert.ok(text.includes('claude-mock'));

    // The model list is the other half of the promise: `owned_by` would name
    // the provider for every model it lists.
    const list = await (await app.request('http://t/v1/models', { headers: auth() })).json();
    assert.equal(list.data.length, 1, 'with the upstream hidden the list is prism alone');
    assert.ok(list.data.every((m) => m.owned_by === 'tiermux-gateway'), 'no provider in the model list either');
    assert.ok(!list.data.some((m) => m.id === 'mock-1'),
      'not even the catalog ids: `mock-1` is how one provider spells it');
    assert.ok(!list.data.some((m) => m.id === 'claude-mock'), 'my models sit behind prism, not listed by name');

    // The operator still knows: the request log records the real pair.
    const rows = await repo.searchRequestLog(store, { limit: 5 });
    assert.ok(rows.some((x) => x.provider_id === 'primary' || x.provider_id === 'backup'),
      'the pair that answered is still recorded for the admin');
  } finally {
    await repo.setSetting(store, 'hide_upstream', '0');
  }
});

test('a model of yours is described by you on the public page, behind prism in the picker', async () => {
  reset('ok');
  const cookie = await adminCookie();
  const post = (body) => app.request('http://t/panel/api/routes', {
    method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  try {
    const save = await post({
      alias: 'brand-flash', match: 'primary/mock-1', strategy: 'ordered', ids: '0',
      title: 'Brand Flash', desc: 'the fast one', context: 1048576, price_in: 0.03, price_out: 0.15
    });
    assert.equal(save.status, 200);
    const list = await (await app.request('http://t/v1/models?limit=1000', { headers: auth() })).json();
    const mine = list.data.find((m) => m.id === 'brand-flash');
    assert.ok(!mine, 'my models are not advertised one by one: prism is the entry point');
    assert.ok(list.data.some((m) => m.id === 'prism'), 'prism leads the picker');

    // The public page sells the same model, under the same name and price.
    const page = await (await app.request('http://t/models', { headers: { accept: 'text/html' } })).text();
    assert.ok(page.includes('Brand Flash'), 'the public page shows your name');
    assert.ok(page.includes('$0.03 / $0.15'), 'and the price you charge');
    assert.ok(page.includes('the fast one'), 'and what it is good for');
  } finally {
    await app.request('http://t/panel/api/routes/brand-flash', { method: 'DELETE', headers: { cookie } });
  }
});

test('with the upstream hidden, a failure does not name the service that refused', async () => {
  reset('ok');
  const repo = await import('../src/store/repo.js');
  await repo.setSetting(store, 'hide_upstream', '1');
  await repo.setSetting(store, 'fallback_alias', '');
  const base = `http://127.0.0.1:${upstreamPort}/v1`;
  await seedCatalog([{
    provider_id: 'secret-upstream', base_url: base, keyless: false,
    models: [{ model_id: 'gpt-x', key: 'gpt-x' }]
  }], []);
  try {
    const r = await app.request('http://t/v1/chat/completions', {
      method: 'POST', headers: auth(),
      body: JSON.stringify({ model: 'gpt-x', messages: [{ role: 'user', content: 'hidden failure' }] })
    });
    assert.equal(r.status, 502);
    const body = await r.text();
    assert.ok(!body.includes('secret-upstream'), 'the service that refused is not named to the caller');
    assert.ok(!/no provider key/.test(body), 'nor the reason in those terms');

    // The admin still has it: the request log records the pair that refused.
    const rows = await repo.searchRequestLog(store, { limit: 5 });
    assert.ok(rows.some((x) => x.provider_id === 'secret-upstream'), 'and it is still in the log for the admin');
  } finally {
    await repo.setSetting(store, 'fallback_alias', 'auto');
    await seedCatalog();
  }
});

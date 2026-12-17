// Protocol golden shapes: every public surface, success and the error
// envelopes a client can tell apart. These are the M0 snapshot M1 must not
// change for operator keys (hosted customer keys get their own sanitised
// surface, tested separately).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { migrate } from '../src/store/migrate.js';
import { resetConfigCache } from '../src/config.js';
import { resetState } from '../src/state.js';
import { resetDedup } from '../src/lib/dedup.js';
import { resetAffinity } from '../src/lib/affinity.js';
import { issueApiKey } from '../src/auth.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-golden';

let upstream, port, app, store, apiKey;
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
        hits.push({ url: req.url, body });
        if (mode === '429') { res.writeHead(429, { 'retry-after': '60' }); return res.end('{"error":"slow down"}'); }
        if (mode === '500') { res.writeHead(500); return res.end('{"error":"boom"}'); }
        if (req.url.endsWith('/embeddings')) {
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({
            object: 'list', model: body.model,
            data: [{ object: 'embedding', index: 0, embedding: [0.1, 0.2, 0.3] }],
            usage: { prompt_tokens: 3, total_tokens: 3 }
          }));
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
          id: 'chatcmpl-mock',
          model: body.model,
          choices: [{ index: 0, message: { role: 'assistant', content: 'pong' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 4, completion_tokens: 1 }
        }));
      });
    }).listen(0, '127.0.0.1', () => { port = upstream.address().port; resolve(); });
  });
}

before(async () => {
  await startUpstream();
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/golden.db');
  await migrate(store);
  app = createApp({ createStore: () => store });
  await repo.putConfig(store, {
    version: 1,
    generated_at: '2026-01-01T00:00:00Z',
    providers: [{
      provider_id: 'primary',
      base_url: 'http://127.0.0.1:' + port + '/v1',
      keyless: true,
      models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true, vision: true, tags: ['mid'], context_window: 128000 }]
    }],
    aliases: []
  });
  resetConfigCache();
  await repo.setSetting(store, 'hide_upstream', '0');
  apiKey = (await issueApiKey(store, 'golden')).key;
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

beforeEach(() => {
  mode = 'ok';
  hits.length = 0;
  resetState();
  resetDedup();
  resetAffinity();
});

const auth = () => ({ authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' });
const post = (path, body, headers = auth()) => app.request('http://t' + path, { method: 'POST', headers, body: JSON.stringify(body) });

test('OpenAI chat completions, non-streaming: body and detail headers', async () => {
  const res = await post('/v1/chat/completions', { model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.id, 'chatcmpl-mock');
  assert.equal(body.choices[0].message.content, 'pong');
  assert.equal(body.usage.prompt_tokens, 4);

  assert.equal(res.headers.get('x-tiermux-provider'), 'primary');
  assert.equal(res.headers.get('x-tiermux-model'), 'mock-1');
  assert.equal(res.headers.get('x-tiermux-route'), 'model_id');
  assert.equal(res.headers.get('x-tiermux-tier'), 'mid');
  assert.equal(res.headers.get('x-tiermux-attempt'), '1');
  assert.equal(res.headers.get('x-tiermux-prompt-tokens'), '4');
  assert.equal(res.headers.get('x-tiermux-completion-tokens'), '1');
  assert.equal(res.headers.get('x-tiermux-cost-usd'), '0', 'a free pair costs nothing');
});

test('OpenAI chat completions, streaming: SSE frames and [DONE]', async () => {
  const res = await post('/v1/chat/completions', { model: 'mock-1', stream: true, messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const text = await res.text();
  const frames = text.split('\n\n').filter((f) => f.startsWith('data: '));
  assert.ok(frames.length >= 2);
  const first = JSON.parse(frames[0].slice(6));
  assert.equal(first.choices[0].delta.content, 'po');
  assert.equal(frames[frames.length - 1], 'data: [DONE]');
});

test('OpenAI Responses, non-streaming', async () => {
  const res = await post('/v1/responses', { model: 'mock-1', input: 'hi' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.object, 'response');
  assert.equal(body.status, 'completed');
  assert.equal(body.model, 'mock-1');
  const text = (body.output || []).flatMap((o) => o.content || []).map((c) => c.text || '').join('');
  assert.equal(text, 'pong');
});

test('OpenAI embeddings', async () => {
  const res = await post('/v1/embeddings', { model: 'mock-1', input: 'hello' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.object, 'list');
  assert.deepEqual(body.data[0].embedding, [0.1, 0.2, 0.3]);
});

test('Anthropic messages, non-streaming', async () => {
  const res = await post('/v1/messages', { model: 'mock-1', max_tokens: 64, messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.type, 'message');
  assert.equal(body.role, 'assistant');
  assert.equal(body.content[0].type, 'text');
  assert.equal(body.content[0].text, 'pong');
  assert.equal(body.stop_reason, 'end_turn');
});

test('Anthropic messages, streaming', async () => {
  const res = await post('/v1/messages', { model: 'mock-1', max_tokens: 64, stream: true, messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /event: message_start/);
  assert.match(text, /event: message_stop/);
});

test('Anthropic count_tokens never calls upstream', async () => {
  const res = await post('/v1/messages/count_tokens', { model: 'mock-1', messages: [{ role: 'user', content: 'hello there' }] });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.input_tokens > 0);
  assert.equal(hits.length, 0);
});

test('Gemini generateContent, non-streaming', async () => {
  const res = await post('/v1beta/models/mock-1:generateContent', { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.candidates[0].content.parts[0].text, 'pong');
  assert.equal(body.candidates[0].finishReason, 'STOP');
});

test('an unknown model is a 404 model_not_found', async () => {
  const res = await post('/v1/chat/completions', { model: 'no/such', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.error.type, 'model_not_found');
  assert.equal(body.error.code, 'model_not_found');
  assert.match(body.error.message, /no provider serves/);
});

test('an all-429 chain is a 429 with a Retry-After, not a 502', async () => {
  mode = '429';
  const res = await post('/v1/chat/completions', { model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.error.type, 'upstream_rate_limited');
  assert.ok(Number(res.headers.get('retry-after')) > 0);
});

test('an exhausted chain is a 502 that names its attempts to the operator', async () => {
  mode = '500';
  const res = await post('/v1/chat/completions', { model: 'mock-1', messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 502);
  const body = await res.json();
  assert.equal(body.error.type, 'gateway_error');
  assert.match(body.error.message, /primary/);
  assert.match(body.error.message, /tried \d+ provider/);
});

test('the Anthropic error envelope is used on the Anthropic surface', async () => {
  const res = await post('/v1/messages', { model: 'no/such', max_tokens: 8, messages: [{ role: 'user', content: 'hi' }] });
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.type, 'error');
  assert.equal(body.error.type, 'not_found_error');
});

test('the Gemini error envelope is used on the Gemini surface', async () => {
  const res = await post('/v1beta/models/no-such:generateContent', { contents: [] });
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.ok(Array.isArray(body) ? body[0].error : body.error);
});

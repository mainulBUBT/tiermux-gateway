// End-to-end tests for the native Anthropic upstream adapter
// (src/providers/anthropic-up.js).
//
// The mock upstream speaks Anthropic's own /v1/messages -- the first mock in
// this suite that does not speak OpenAI. That is the point: the tests assert
// that a service added with `api: 'anthropic'` is addressed in ITS protocol,
// natively from /v1/messages (thinking blocks, cache_control and beta fields
// intact) and translated from every other surface.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import { resetState } from '../src/state.js';
import { resetDedup } from '../src/lib/dedup.js';
import * as repo from '../src/store/repo.js';

const DIR = './test/.tmp-anthropic';
let upstream, upstreamPort, app, store, apiKey;

// What the Anthropic mock saw last, per request: the headers it was addressed
// with and the body it was sent, so tests answer on the wire shape.
const seen = [];

function startUpstream() {
  return new Promise((resolve) => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch (_) {}
        seen.push({ url: req.url, headers: req.headers, body });
        if (req.headers['x-api-key'] !== 'sk-ant-mock') {
          res.writeHead(401, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }));
        }
        if (body.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          const frames = [
            'event: message_start\ndata: ' + JSON.stringify({
              type: 'message_start',
              message: { id: 'msg_mock', type: 'message', role: 'assistant', model: 'claude-mock-1', content: [], usage: { input_tokens: 11, output_tokens: 1 } }
            }) + '\n\n',
            'event: content_block_start\ndata: ' + JSON.stringify({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }) + '\n\n',
            'event: content_block_delta\ndata: ' + JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Hel' } }) + '\n\n',
            'event: content_block_delta\ndata: ' + JSON.stringify({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'lo' } }) + '\n\n',
            'event: content_block_stop\ndata: ' + JSON.stringify({ type: 'content_block_stop', index: 0 }) + '\n\n',
            'event: message_delta\ndata: ' + JSON.stringify({ type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 7 } }) + '\n\n',
            'event: message_stop\ndata: ' + JSON.stringify({ type: 'message_stop' }) + '\n\n'
          ];
          // Drip the frames: a value per write, so the gateway's peek sees the
          // frames the way a real chunked stream delivers them.
          let i = 0;
          const timer = setInterval(() => {
            if (i < frames.length) res.write(frames[i++]);
            else { clearInterval(timer); res.end(); }
          }, 5);
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          id: 'msg_mock',
          type: 'message',
          role: 'assistant',
          model: 'claude-mock-1',
          content: [
            { type: 'thinking', thinking: 'weighing the options', signature: 'sig-abc' },
            { type: 'text', text: 'Hello from Claude' },
            { type: 'tool_use', id: 'toolu_1', name: 'get_weather', input: { city: 'Dhaka' } }
          ],
          stop_reason: 'tool_use',
          stop_sequence: null,
          usage: { input_tokens: 11, output_tokens: 7 }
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

  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const installRes = await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(installRes.status, 303);

  // The service under test: a provider that speaks Anthropic's own protocol.
  await repo.putConfig(store, {
    version: 1,
    generated_at: '2026-01-01T00:00:00Z',
    providers: [
      {
        provider_id: 'claude', base_url: `http://127.0.0.1:${upstreamPort}`, api: 'anthropic',
        models: [{ model_id: 'claude-mock-1', key: 'claudemock1', free: true, tools: true, reasoning: true }]
      }
    ],
    aliases: []
  });
  resetConfigCache();
  await repo.putProviderKeys(store, 'claude', ['sk-ant-mock']);

  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'test')).key;
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

function reset() {
  seen.length = 0;
  resetState();
  resetDedup();
}

const auth = () => ({ authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' });

/* ---------------- native passthrough: /v1/messages ---------------- */

test('a native Anthropic service receives the caller body intact and answers in Anthropic shape', async () => {
  reset();
  const body = {
    model: 'claude-mock-1',
    max_tokens: 1024,
    // The fields a translated request loses, and the whole reason this adapter
    // exists: the thinking config, cache markers on the system blocks, and a
    // beta field that pairs with a beta header.
    thinking: { type: 'enabled', budget_tokens: 512 },
    system: [
      { type: 'text', text: 'You are a coding agent.', cache_control: { type: 'ephemeral' } }
    ],
    messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }]
  };
  const res = await app.request('http://t/v1/messages', {
    method: 'POST', headers: Object.assign(auth(), { 'anthropic-version': '2023-06-01', 'anthropic-beta': 'prompt-caching-2024-07-31' }),
    body: JSON.stringify(body)
  });
  assert.equal(res.status, 200);
  assert.equal(seen.length, 1, 'exactly one upstream call');

  const req = seen[0];
  assert.equal(req.url, '/v1/messages', 'the native path, not /chat/completions');
  assert.equal(req.headers['x-api-key'], 'sk-ant-mock');
  assert.equal(req.headers['anthropic-version'], '2023-06-01', "the caller's version header rides along");
  assert.equal(req.headers['anthropic-beta'], 'prompt-caching-2024-07-31', 'so does the beta header');
  assert.equal(req.body.model, 'claude-mock-1', 'only the model is rewritten');
  assert.deepEqual(req.body.thinking, body.thinking, 'the thinking config survives');
  assert.equal(req.body.system[0].cache_control.type, 'ephemeral', 'cache_control survives');
  assert.deepEqual(req.body.messages, body.messages, 'the messages are the caller\'s own');

  const out = await res.json();
  assert.equal(out.type, 'message', 'the answer is Anthropic-shaped, not re-wrapped');
  assert.equal(out.content[0].type, 'thinking', 'the thinking block is relayed as received');
  assert.equal(out.content[0].signature, 'sig-abc', 'signature intact, so the multi-turn round-trip works');
  assert.equal(out.content[1].text, 'Hello from Claude');
  assert.equal(out.stop_reason, 'tool_use');
  assert.equal(out.model, 'claude-mock-1');
  // Usage, read from the Anthropic usage object in either naming.
  assert.equal(res.headers.get('x-tiermux-prompt-tokens'), '11');
  assert.equal(res.headers.get('x-tiermux-completion-tokens'), '7');
});

test('a native stream is relayed frame for frame, ending in message_stop', async () => {
  reset();
  const res = await app.request('http://t/v1/messages', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-mock-1', max_tokens: 64, stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);
  assert.ok((res.headers.get('content-type') || '').includes('text/event-stream'));
  const text = await res.text();
  assert.ok(text.includes('"type":"message_start"'), 'message_start relayed');
  assert.ok(text.includes('"type":"text_delta","text":"Hel"'), 'text deltas relayed verbatim');
  assert.ok(text.includes('"type":"message_stop"'), 'the protocol\'s own terminator, not one the gateway invented');
  assert.ok(!text.includes('chat.completion.chunk'), 'no OpenAI shapes leak into the Anthropic stream');
});

/* ---------------- translated: every other surface ---------------- */

test('an OpenAI client is served by the Anthropic service through translation', async () => {
  reset();
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-mock-1', messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);

  const req = seen[0];
  assert.equal(req.url, '/v1/messages');
  assert.equal(req.body.model, 'claude-mock-1');
  assert.equal(req.body.system, 'be brief', 'the OpenAI system message became Anthropic\'s system');
  assert.deepEqual(req.body.messages, [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }]);
  assert.ok(Number.isFinite(req.body.max_tokens) && req.body.max_tokens > 0, 'Anthropic requires max_tokens; the adapter supplies it');

  const out = await res.json();
  assert.equal(out.choices[0].message.content, 'Hello from Claude');
  assert.equal(out.choices[0].message.tool_calls[0].function.name, 'get_weather');
  assert.deepEqual(JSON.parse(out.choices[0].message.tool_calls[0].function.arguments), { city: 'Dhaka' });
  assert.equal(out.choices[0].finish_reason, 'tool_calls');
  assert.equal(out.usage.prompt_tokens, 11, 'usage mapped into the OpenAI shape');
  assert.equal(out.usage.completion_tokens, 7);
});

test('an OpenAI client streams chat.completion.chunk frames from the Anthropic service', async () => {
  reset();
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-mock-1', stream: true, messages: [{ role: 'user', content: 'hi' }] })
  });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.ok(text.includes('"content":"Hel"'), 'text deltas became OpenAI chunk deltas');
  assert.ok(text.includes('"finish_reason":"stop"'), 'the stream ends with a finish reason');
  assert.ok(text.includes('data: [DONE]'), 'and with the OpenAI terminator');
  assert.ok(text.includes('"completion_tokens":7'), 'usage reached the final chunks');
});

test('the thinking block reaches an OpenAI client as reasoning_content', async () => {
  reset();
  // stream: false here sends the tool_use too; this test only reads the
  // reasoning field, so a plain non-tool answer is enough.
  const res = await app.request('http://t/v1/chat/completions', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-mock-1', messages: [{ role: 'user', content: 'hi' }] })
  });
  const out = await res.json();
  assert.equal(out.choices[0].message.reasoning_content, 'weighing the options');
});

test('an Anthropic-shaped service is skipped for embeddings, not attempted', async () => {
  reset();
  const res = await app.request('http://t/v1/embeddings', {
    method: 'POST', headers: auth(),
    body: JSON.stringify({ model: 'claude-mock-1', input: 'hi' })
  });
  assert.equal(res.status, 404, 'no embeddings endpoint exists behind /v1/messages');
  assert.equal(seen.length, 0, 'the upstream was never asked');
});

// OpenCode Zen's free models only answer when they see the OpenCode CLI's
// client identity. The gateway has to supply that identity on every upstream
// call -- real requests, health probes and key rechecks all go through
// callUpstream -- while leaving every other provider's headers untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

import {
  callUpstream, clientIdentityHeaders, OPENCODE_CLIENT_UA
} from '../src/providers/openai.js';
import { rateLimitHint } from '../src/inference.js';

async function echoServer() {
  const seen = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      seen.push({ url: req.url, method: req.method, headers: req.headers, body });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { seen, base, close: () => new Promise((r) => server.close(r)) };
}

test('client identity is added only for opencode.ai hosts', () => {
  assert.deepEqual(clientIdentityHeaders('https://opencode.ai/zen/v1'), {
    'user-agent': OPENCODE_CLIENT_UA,
    'x-opencode-client': 'cli'
  });
  assert.deepEqual(clientIdentityHeaders('https://opencode.ai/inference/openai/v1'), {
    'user-agent': OPENCODE_CLIENT_UA,
    'x-opencode-client': 'cli'
  });
  assert.deepEqual(clientIdentityHeaders('https://api.opencode.ai/zen/v1'), {
    'user-agent': OPENCODE_CLIENT_UA,
    'x-opencode-client': 'cli'
  });
  for (const url of ['https://openrouter.ai/api/v1', 'https://notopencode.ai/v1', 'https://opencode.ai.evil.test/v1', 'not a url']) {
    assert.deepEqual(clientIdentityHeaders(url), {}, url);
  }
  assert.match(OPENCODE_CLIENT_UA, /^opencode\/latest\/\d+\.\d+\.\d+\/cli$/);
});

test('callUpstream sends no custom client headers to other hosts', async () => {
  const { seen, base, close } = await echoServer();
  try {
    const body = { model: 'big-pickle', messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 };
    const res = await callUpstream({ baseUrl: base, apiKey: 'sk-test', body });
    assert.equal(res.status, 200);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, '/chat/completions');
    assert.equal(seen[0].headers.authorization, 'Bearer sk-test');
    assert.equal(seen[0].headers['content-type'], 'application/json');
    assert.ok(!String(seen[0].headers['user-agent'] || '').startsWith('opencode/'), 'no CLI identity on other hosts');
    assert.equal(seen[0].headers['x-opencode-client'], undefined);
    assert.equal(JSON.parse(seen[0].body).model, 'big-pickle');
  } finally { await close(); }
});

test('the CLI identity travels on the real wire when baseUrl points at opencode.ai', async () => {
  // callUpstream is shared by inference, probe and key rechecks. Verify the
  // fetch wiring with a mocked global fetch so the host check sees the live
  // provider URL rather than a loopback address.
  const original = globalThis.fetch;
  let captured;
  globalThis.fetch = async (url, init) => {
    captured = { url, init };
    return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const res = await callUpstream({
      baseUrl: 'https://opencode.ai/zen/v1',
      apiKey: 'sk-test',
      body: { model: 'big-pickle', messages: [{ role: 'user', content: 'ping' }], max_tokens: 1, stream: false }
    });
    assert.equal(res.status, 200);
    assert.equal(captured.url, 'https://opencode.ai/zen/v1/chat/completions');
    assert.equal(captured.init.headers['user-agent'], OPENCODE_CLIENT_UA);
    assert.equal(captured.init.headers['x-opencode-client'], 'cli');
    assert.equal(captured.init.headers.authorization, 'Bearer sk-test');
    assert.equal(captured.init.redirect, 'manual');
  } finally { globalThis.fetch = original; }
});

test('a FreeUsageLimitError 429 gives a usable retry-after hint for key parking', async () => {
  const body = JSON.stringify({
    type: 'error',
    error: { type: 'FreeUsageLimitError', message: 'Free usage limit reached. Free models work in OpenCode' }
  });
  const res = new Response(body, { status: 429, headers: { 'retry-after': '3733', 'content-type': 'application/json' } });
  const hint = await rateLimitHint(res);
  assert.equal(hint.retryAfterMs, 3733 * 1000);
  assert.equal(hint.dailyQuota, undefined, 'not a UTC-day quota: wait the provider\'s own retry-after');
});

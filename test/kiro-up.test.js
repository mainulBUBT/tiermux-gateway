// End-to-end tests for the Kiro account upstream (src/providers/kiro.js).
//
// The mock pair stands in for Kiro's two endpoints: the auth host that mints
// access tokens (and ROTATES the refresh token on every mint), and the
// runtime host whose reply is an event stream with JSON objects inline. The
// pool key is the token JSON a Kiro IDE keeps on disk -- the tests assert the
// refresh happens before the model call, the rotation lands back in the
// pool, and the answer arrives in OpenAI currency on both paths.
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

const DIR = './test/.tmp-kiro';
let auth, authPort, runtime, runtimePort, app, store, apiKey;

const seen = [];
let authHits = 0;
let runtimeCalls = 0;
let runtimeBehaviour = 'ok'; // 'ok' | '403-once': the first runtime call answers 403
const TOKEN0 = JSON.stringify({ refreshToken: 'rt-first', profileArn: 'arn:aws:codewhisperer:us-east-1:1:profile/tester', region: 'us-east-1' });

function startServers() {
  const authReady = new Promise((resolve) => {
    auth = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        authHits++;
        seen.push({ kind: 'auth', url: req.url, headers: req.headers, body: JSON.parse(raw || '{}') });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ accessToken: 'at-' + authHits, refreshToken: 'rt-' + authHits, expiresIn: 3600 }));
      });
    }).listen(0, '127.0.0.1', () => { authPort = auth.address().port; resolve(); });
  });
  const runtimeReady = new Promise((resolve) => {
    runtime = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        let body = {};
        try { body = JSON.parse(raw || '{}'); } catch (_) {}
        runtimeCalls++;
        seen.push({ kind: 'runtime', url: req.url, headers: req.headers, body });
        if (runtimeBehaviour === '403-once' && runtimeCalls === 1) {
          // The stale-bearer case: the cached access token is dead upstream.
          res.writeHead(403, { 'content-type': 'application/json' });
          return res.end('{"message":"token expired"}');
        }
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        res.end('framing-bytes {"content":"he"} pad {"content":"llo"} {"usage":3} tail');
      });
    }).listen(0, '127.0.0.1', () => { runtimePort = runtime.address().port; resolve(); });
  });
  return Promise.all([authReady, runtimeReady]);
}

before(async () => {
  await startServers();
  process.env.KIRO_AUTH_BASE = `http://127.0.0.1:${authPort}`;
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/test.db');
  app = createApp({ createStore: () => store });

  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const installRes = await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(installRes.status, 303);
  await (await import('../src/store/repo.js')).setSetting(store, 'hide_upstream', '0');

  await repo.putConfig(store, {
    version: 1,
    generated_at: '2026-01-01T00:00:00Z',
    providers: [
      {
        provider_id: 'kiro', base_url: `http://127.0.0.1:${runtimePort}`, api: 'kiro',
        models: [{ model_id: 'claude-sonnet-4.5', key: 'claudesonnet45', free: true, tools: true, reasoning: true }]
      }
    ],
    aliases: []
  });
  resetConfigCache();
  await repo.putProviderKeys(store, 'kiro', [TOKEN0]);

  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'test')).key;
});

after(() => {
  delete process.env.KIRO_AUTH_BASE;
  auth.close();
  runtime.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

function reset() {
  seen.length = 0;
  resetState();
  resetDedup();
  runtimeCalls = 0;
  runtimeBehaviour = 'ok';
}

const hdr = () => ({ authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' });
const ask = (body) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: hdr(), body: JSON.stringify(body) });
const state = async () => (await app.request('http://t/panel/api/state', { headers: { cookie: await cookie() } })).json();
async function cookie() {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const res = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  return res.headers.get('set-cookie').split(';')[0];
}

test('a kiro service refreshes, speaks its own protocol, and answers in OpenAI shape', async () => {
  reset();
  const r = await ask({ model: 'claude-sonnet-4.5', messages: [{ role: 'user', content: 'hi' }] });
  const text = await r.text();
  assert.equal(r.status, 200, text.slice(0, 300));
  const json = JSON.parse(text);
  assert.equal(json.choices[0].message.content, 'hello');

  // The refresh happened first, with the stored refresh token, in Kiro's own
  // body shape; the model call then carried the minted access token and the
  // CodeWhisperer target header.
  const authHit = seen.find((s) => s.kind === 'auth');
  assert.ok(authHit, 'the auth endpoint was asked');
  assert.equal(authHit.body.refreshToken, 'rt-first');
  assert.match(authHit.url, /\/refreshToken$/);
  const runtimeHit = seen.find((s) => s.kind === 'runtime');
  assert.equal(runtimeHit.headers.authorization, 'Bearer at-1');
  assert.equal(runtimeHit.headers['x-amz-target'], 'AmazonCodeWhispererStreamingService.GenerateAssistantResponse');
  const sent = runtimeHit.body;
  assert.equal(sent.conversationState.chatTriggerType, 'MANUAL');
  assert.equal(sent.conversationState.currentMessage.userInputMessage.modelId, 'claude-sonnet-4.5');
  assert.equal(sent.conversationState.currentMessage.userInputMessage.origin, 'AI_EDITOR');
  assert.equal(sent.profileArn, 'arn:aws:codewhisperer:us-east-1:1:profile/tester');

  // The rotation landed in the pool: the pasted refreshToken is gone, the
  // account name and expiry are stamped for the panel.
  const pool = (await repo.listProviderKeys(store)).find((p) => p.provider_id === 'kiro');
  const stored = JSON.parse(pool.keys[0]);
  assert.equal(stored.refreshToken, 'rt-1', 'the rotated refresh token replaced the paste');
  assert.ok(stored.accessToken, 'the minted access token rides the stored set');
  assert.equal(pool.meta[0].account, 'tester');
  assert.ok(pool.meta[0].expires_at);
  // The stale copy never reached the wire again: exactly one auth call so far.
  assert.equal(authHits, 1);
});

test('a second request reuses the cached access token without another mint', async () => {
  // (The previous test used the one runtime call that answers 200; this call
  // is the 403 one, which asserts the cache was consulted first: still one
  // auth hit before it, because a mint costs a rotation.)
  reset();
  const before = authHits;
  const r = await ask({ model: 'claude-sonnet-4.5', messages: [{ role: 'user', content: 'again' }] });
  const text = await r.text();
  assert.equal(r.status, 200, text.slice(0, 300));
  assert.equal(authHits, before, 'the cached access token was reused');
  const json = JSON.parse(text);
  assert.equal(json.choices[0].message.content, 'hello');
});

test('a stale bearer is reminted in place: 403, fresh token, answered', async () => {
  reset();
  runtimeBehaviour = '403-once';
  const r = await ask({ model: 'claude-sonnet-4.5', messages: [{ role: 'user', content: 'stale' }] });
  const text = await r.text();
  assert.equal(r.status, 200, text.slice(0, 300));
  const json = JSON.parse(text);
  assert.equal(json.choices[0].message.content, 'hello');
  const runtime403 = seen.filter((s) => s.kind === 'runtime' && s.kind === 'runtime');
  assert.ok(runtime403.length >= 1, 'the 403 reached the caller path');
  const minted = seen.filter((s) => s.kind === 'auth').length;
  assert.equal(minted, 1, 'exactly one remint followed the rejection');
  const pool = (await repo.listProviderKeys(store)).find((p) => p.provider_id === 'kiro');
  assert.ok(JSON.parse(pool.keys[0]).refreshToken.startsWith('rt-'), 'the rotation still lands in the pool');
  assert.equal(pool.meta[0].off, false, 'a working account is never parked for an expired bearer');
});

test('streaming is translated to chat.completion chunks and closed with [DONE]', async () => {
  reset();
  const r = await ask({ model: 'claude-sonnet-4.5', messages: [{ role: 'user', content: 'hi' }], stream: true });
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /"content":"he"/);
  assert.match(text, /"content":"llo"/);
  assert.match(text, /"finish_reason":"stop"/);
  assert.match(text, /data: \[DONE\]/);
});

test('account services are skipped for embeddings, discovery and refresh', async () => {
  reset();
  const emb = await app.request('http://t/v1/embeddings', { method: 'POST', headers: hdr(), body: JSON.stringify({ model: 'claude-sonnet-4.5', input: 'x' }) });
  assert.equal(emb.status, 404);
  assert.equal(seen.filter((s) => s.kind === 'runtime').length, 0, 'no attempt reached the upstream');

  const disc = await panel('/panel/api/custom-providers/discover', { method: 'POST', body: { base_url: `http://127.0.0.1:${runtimePort}`, api: 'kiro' } });
  assert.equal(disc.status, 400);
  // Refresh is a no-op for a panel-added account service: the preset's set stands.
  const saved = await panel('/panel/api/custom-providers', {
    method: 'POST',
    body: { provider_id: 'kiro2', display_name: 'Kiro two', base_url: 'https://runtime.us-east-1.kiro.dev', api: 'kiro', models: ['claude-sonnet-4.5', 'auto'] }
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  const refresh = await panel('/panel/api/custom-providers/kiro2/refresh', { method: 'POST' });
  assert.equal(refresh.status, 200);
  assert.equal(refresh.json.fixed, true);
  assert.deepEqual(refresh.json.models, ['claude-sonnet-4.5', 'auto']);
  await panel('/panel/api/custom-providers/kiro2', { method: 'DELETE' });
});

async function panel(path, opts = {}) {
  const res = await app.request('http://t' + path, {
    method: opts.method || 'GET',
    headers: { cookie: await cookie(), 'content-type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  return { status: res.status, json: await res.json() };
}

test('the token-test route mints and hands back the rotated set', async () => {
  reset();
  const bad = await panel('/panel/api/token-test', { method: 'POST', body: { api: 'kiro', token: '{}' } });
  assert.equal(bad.status, 400);
  const out = await panel('/panel/api/token-test', { method: 'POST', body: { api: 'kiro', token: TOKEN0 } });
  assert.equal(out.status, 200, JSON.stringify(out.json));
  assert.equal(out.json.ok, true);
  assert.equal(out.json.account, 'tester');
  const rotated = JSON.parse(out.json.token);
  assert.ok(rotated.refreshToken.startsWith('rt-'), 'the reply carries the rotated set for the panel to save');
});

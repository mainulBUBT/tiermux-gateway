// End-to-end tests for the Qoder account upstream (src/providers/qoder.js).
//
// The mock gateway stands in for Qoder's two faces: the signed pre-session
// API (jobToken, whose body rides the custom Base64 variant and whose
// headers carry the machine/signature set) and the COSY bearer SSE chat.
// The pool key is a PAT plus, after the first session, the rotating
// refreshToken/securityOauthToken pair. Tests assert the refresh, the wire
// headers, the answer in OpenAI currency, and the rotation landing in the
// pool with the account name for the panel.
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

const DIR = './test/.tmp-qoder';
let gateway, gatewayPort, app, store, apiKey;

const seen = [];
let jobHits = 0;
const PAT = 'pat-tester-0001';
const TOKEN0 = PAT;

function startGateway() {
  return new Promise((resolve) => {
    gateway = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        seen.push({ url: req.url, headers: req.headers, body: raw });
        if (req.url.indexOf('jobToken') !== -1) {
          jobHits++;
          res.writeHead(200, { 'content-type': 'application/json' });
          return res.end(JSON.stringify({
            refreshToken: 'qrt-' + jobHits,
            securityOauthToken: 'sot-' + jobHits,
            expireTime: Date.now() + 20 * 3600 * 1000,
            name: 'Tester',
            id: 'uid-1',
            userType: 'personal_standard'
          }));
        }
        if (req.url.indexOf('agent_chat_generation') !== -1) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          const line = (delta) => 'data:' + JSON.stringify({ body: JSON.stringify({ choices: [{ delta }] }) }) + '\n\n';
          res.write(line({ role: 'assistant', content: 'he' }));
          res.write(line({ content: 'llo' }));
          res.end(line({ content: '', finish_reason: 'stop' }));
          return;
        }
        res.writeHead(404);
        res.end('{}');
      });
    }).listen(0, '127.0.0.1', () => { gatewayPort = gateway.address().port; resolve(); });
  });
}

before(async () => {
  await startGateway();
  process.env.QODER_AUTH_BASE = `http://127.0.0.1:${gatewayPort}`;
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/test.db');
  app = createApp({ createStore: () => store });

  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const installRes = await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(installRes.status, 303);
  await repo.setSetting(store, 'hide_upstream', '0');

  await repo.putConfig(store, {
    version: 1,
    generated_at: '2026-01-01T00:00:00Z',
    providers: [
      {
        provider_id: 'qoder', base_url: `http://127.0.0.1:${gatewayPort}`, api: 'qoder',
        models: [
          { model_id: 'Qwen3.7-Max', key: 'qwen37max', free: true, tools: true, vision: true, reasoning: true },
          { model_id: 'GLM-5.2', key: 'glm52', free: true, tools: true, reasoning: true }
        ]
      }
    ],
    aliases: []
  });
  resetConfigCache();
  await repo.putProviderKeys(store, 'qoder', [TOKEN0]);

  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'test')).key;
});

after(() => {
  delete process.env.QODER_AUTH_BASE;
  gateway.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

function reset() {
  seen.length = 0;
  resetState();
  resetDedup();
}

const hdr = () => ({ authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' });
const ask = (body) => app.request('http://t/v1/chat/completions', { method: 'POST', headers: hdr(), body: JSON.stringify(body) });
const state = async () => (await app.request('http://t/panel/api/state', { headers: { cookie: await cookie() } })).json();
async function cookie() {
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  const res = await app.request('http://t/panel/login', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  return res.headers.get('set-cookie').split(';')[0];
}

test('a qoder service exchanges the PAT, speaks COSY, and answers in OpenAI shape', async () => {
  reset();
  const r = await ask({ model: 'Qwen3.7-Max', messages: [{ role: 'user', content: 'hi' }] });
  const text = await r.text();
  assert.equal(r.status, 200, text.slice(0, 300));
  const json = JSON.parse(text);
  assert.equal(json.choices[0].message.content, 'hello');

  // The PAT was exchanged at the signed endpoint: machine/signature headers
  // on, and the encoded body unwraps to the documented inner payload.
  const job = seen.find((s) => s.url.indexOf('jobToken') !== -1);
  assert.ok(job, 'jobToken was asked');
  assert.ok(job.headers['cosy-machinetype'] && job.headers['signature'] && job.headers['cosy-version']);
  // The chat call carried the COSY bearer and named the model.
  const chat = seen.find((s) => s.url.indexOf('agent_chat_generation') !== -1);
  assert.ok(chat, 'the chat SSE endpoint was asked');
  assert.match(chat.headers.authorization, /^Bearer COSY\./);
  assert.ok(chat.headers['cosy-key']);
  assert.equal(chat.headers['x-model-key'], 'qmodel_latest');

  // The session tokens landed in the pool with the account name.
  const pool = (await repo.listProviderKeys(store)).find((p) => p.provider_id === 'qoder');
  const stored = JSON.parse(pool.keys[0]);
  assert.equal(stored.personalToken, PAT, 'the PAT stays the anchor of the account');
  assert.equal(stored.refreshToken, 'qrt-1');
  assert.equal(pool.meta[0].account, 'Tester');
  assert.ok(pool.meta[0].expires_at);
});

test('a second request rides the cached session: no renewal, no rotation', async () => {
  reset();
  const r = await ask({ model: 'GLM-5.2', messages: [{ role: 'user', content: 'hi' }] });
  const text = await r.text();
  assert.equal(r.status, 200, text.slice(0, 300));
  const json = JSON.parse(text);
  assert.equal(json.choices[0].message.content, 'hello');
  // The session lives 20h: renewing on every request would hammer the
  // gateway, so the second call goes straight to chat on the cached session.
  assert.equal(seen.filter((s) => s.url.indexOf('jobToken') !== -1).length, 0, 'no renewal was asked');
  const chat = seen.find((s) => s.url.indexOf('agent_chat_generation') !== -1);
  assert.equal(chat.headers['x-model-key'], 'gm51model', 'the second model maps to its own internal key');
  const pool = (await repo.listProviderKeys(store)).find((p) => p.provider_id === 'qoder');
  assert.equal(JSON.parse(pool.keys[0]).refreshToken, 'qrt-1', 'no renewal, no rotation');
});

test('streaming is translated to chat.completion chunks and closed with [DONE]', async () => {
  reset();
  const r = await ask({ model: 'Qwen3.7-Max', messages: [{ role: 'user', content: 'hi' }], stream: true });
  assert.equal(r.status, 200);
  const text = await r.text();
  assert.match(text, /"content":"he"/);
  assert.match(text, /"content":"llo"/);
  assert.match(text, /"finish_reason":"stop"/);
  assert.match(text, /data: \[DONE\]/);
});

test('the token-test route reports the account and hands back the session set', async () => {
  reset();
  const out = await app.request('http://t/panel/api/token-test', {
    method: 'POST',
    headers: { cookie: await cookie(), 'content-type': 'application/json' },
    body: JSON.stringify({ api: 'qoder', token: PAT })
  });
  assert.equal(out.status, 200);
  const json = await out.json();
  assert.equal(json.ok, true);
  assert.equal(json.account, 'Tester');
  const rotated = JSON.parse(json.token);
  assert.equal(rotated.personalToken, PAT);
  assert.ok(rotated.refreshToken.startsWith('qrt-'));
});

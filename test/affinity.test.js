// Session affinity and the empty-answer failover, end to end through
// /v1/responses the way Codex drives it: a growing replayed input, one
// prompt_cache_key per conversation, streaming on.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import { resetState, noteRequest } from '../src/state.js';
import { resetDedup } from '../src/lib/dedup.js';
import { sessionKey, affinityFor, rememberAffinity, resetAffinity, AFFINITY_TTL_MS } from '../src/lib/affinity.js';

const DIR = './test/.tmp-affinity';
const MODELS = ['m-a', 'm-b', 'm-c'];
let upstream, port, app, store, apiKey;
const behaviour = { byModel: {}, hits: [] };

function startUpstream() {
  return new Promise((resolve) => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        behaviour.hits.push(body.model);
        const mode = behaviour.byModel[body.model] || 'ok';
        if (mode === '429') { res.writeHead(429); return res.end('{"error":"slow down"}'); }
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        if (mode === 'empty') {
          // A model that says nothing at all: just the finish chunk.
          res.write('data: {"choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n');
        } else {
          res.write('data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"shell","arguments":"{\\"cmd\\":\\"ls\\"}"}}]}}]}\n\n');
          res.write('data: {"choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}\n\n');
        }
        res.write('data: [DONE]\n\n');
        res.end();
      });
    }).listen(0, '127.0.0.1', () => { port = upstream.address().port; resolve(); });
  });
}

before(async () => {
  await startUpstream();
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/test.db');
  app = createApp({ createStore: () => store });
  const form = new URLSearchParams({ username: 'admin', password: 'password1234' });
  await app.request('http://t/panel/install', { method: 'POST', body: form, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  // The routing headers are what these tests read.
  await (await import('../src/store/repo.js')).setSetting(store, 'hide_upstream', '0');
  const base = `http://127.0.0.1:${port}/v1`;
  const repo = await import('../src/store/repo.js');
  await repo.putConfig(store, {
    version: 1, generated_at: '2026-01-01T00:00:00Z',
    providers: MODELS.map((id) => ({
      provider_id: 'p-' + id, base_url: base, keyless: true,
      models: [{ model_id: id, key: id, free: true, tools: true, context_window: 128000, tags: ['strong'] }]
    })),
    aliases: []
  });
  resetConfigCache();
  const { issueApiKey } = await import('../src/auth.js');
  apiKey = (await issueApiKey(store, 'affinity')).key;
});

after(() => {
  upstream.close();
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

function reset(byModel = {}) { behaviour.byModel = byModel; behaviour.hits = []; resetState(); resetDedup(); }

// One Codex turn: the whole conversation so far is replayed as `input`.
async function codexTurn(conversation, turn) {
  const input = [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: 'fix the bug in ' + conversation }] }];
  for (let i = 0; i < turn; i++) {
    input.push({ type: 'function_call', call_id: 'c' + i, name: 'shell', arguments: '{"cmd":"ls"}' });
    input.push({ type: 'function_call_output', call_id: 'c' + i, output: 'file' + i });
  }
  const res = await app.request('http://t/v1/responses', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'prism', stream: true, prompt_cache_key: conversation, instructions: 'You are Codex.', input,
      tools: [{ type: 'function', name: 'shell', parameters: { type: 'object', properties: { cmd: { type: 'string' } } } }]
    })
  });
  const text = await res.text();
  return { status: res.status, model: res.headers.get('x-tiermux-model'), sticky: res.headers.get('x-tiermux-sticky'), text };
}

/* ---------------- naming the session ---------------- */

test('a session is named by what the client sends, and survives a growing transcript', () => {
  const scope = { apiKeyId: 7 };
  const codex = (input) => ({ model: 'prism', prompt_cache_key: 'conv-1', input });
  assert.equal(sessionKey('responses', codex([{ role: 'user', content: 'a' }]), scope),
    sessionKey('responses', codex([{ role: 'user', content: 'a' }, { type: 'function_call', call_id: 'x' }]), scope));
  assert.notEqual(sessionKey('responses', codex([]), scope),
    sessionKey('responses', { model: 'prism', prompt_cache_key: 'conv-2', input: [] }, scope));

  const claude = (sid) => ({ model: 'claude-sonnet-4-5', metadata: { user_id: 'user_x_account_y_session_' + sid }, messages: [] });
  assert.equal(sessionKey('anthropic', claude('s1'), scope), sessionKey('anthropic', claude('s1'), scope));
  assert.notEqual(sessionKey('anthropic', claude('s1'), scope), sessionKey('anthropic', claude('s2'), scope));

  // No id: the opening of the conversation names it.
  const chat = (first, extra = []) => ({ model: 'prism', messages: [{ role: 'system', content: 'sys' }, { role: 'user', content: first }, ...extra] });
  assert.equal(sessionKey('openai', chat('task one'), scope), sessionKey('openai', chat('task one', [{ role: 'assistant', content: 'ok' }]), scope));
  assert.notEqual(sessionKey('openai', chat('task one'), scope), sessionKey('openai', chat('task two'), scope));

  // Scoped: another API key, or another requested model, is another session.
  assert.notEqual(sessionKey('openai', chat('t'), { apiKeyId: 1 }), sessionKey('openai', chat('t'), { apiKeyId: 2 }));
  assert.notEqual(sessionKey('openai', chat('t'), scope), sessionKey('openai', Object.assign(chat('t'), { model: 'small' }), scope));
  assert.equal(sessionKey('openai', { model: 'prism', messages: [] }, scope), null, 'nothing to name it by');
});

test('an idle session is forgotten after its TTL', () => {
  resetAffinity();
  rememberAffinity('k', 'p', 'm', 1000);
  assert.equal(affinityFor('k', 1000 + AFFINITY_TTL_MS - 1).model_id, 'm');
  assert.equal(affinityFor('k', 1000 + AFFINITY_TTL_MS + 1), null);
});

/* ---------------- end to end ---------------- */

test('every turn of one Codex conversation stays on the model that took it', async () => {
  reset();
  const first = await codexTurn('conv-a', 0);
  assert.equal(first.status, 200);
  for (let turn = 1; turn <= 6; turn++) {
    const t = await codexTurn('conv-a', turn);
    assert.equal(t.model, first.model, 'turn ' + turn + ' moved from ' + first.model + ' to ' + t.model);
    assert.equal(t.sticky, '1');
  }
});

test('different conversations still spread across the good models', async () => {
  reset();
  const seen = new Set();
  for (const conv of ['s1', 's2', 's3']) seen.add((await codexTurn(conv, 0)).model);
  assert.equal(seen.size, 3, 'three new sessions, three models: ' + [...seen].join(','));
});

test('when the session model starts failing, the turn fails over and the session moves with it', async () => {
  reset();
  const first = await codexTurn('conv-b', 0);
  behaviour.byModel[first.model] = '429';
  const moved = await codexTurn('conv-b', 1);
  assert.equal(moved.status, 200);
  assert.notEqual(moved.model, first.model);
  assert.ok(moved.text.includes('function_call'), 'the agent still gets its tool call');
  delete behaviour.byModel[first.model];
  const next = await codexTurn('conv-b', 2);
  assert.equal(next.model, moved.model, 'the session stays on the model that rescued it');
});

test('an empty answer is not relayed as "done": the chain fails over to a model that answers', async () => {
  reset({ 'm-a': 'empty', 'm-b': 'empty' });
  // m-c has had most of its day already, so fair use asks the empty ones first.
  for (let i = 0; i < 50; i++) noteRequest('p-m-c', 'm-c');
  const t = await codexTurn('conv-c', 3);
  assert.equal(t.status, 200);
  assert.equal(t.model, 'm-c', 'served by the one model that actually answered');
  assert.ok(t.text.includes('"type":"function_call"'), 'the tool call reached the client');
  const answeredAt = behaviour.hits.indexOf('m-c');
  assert.ok(behaviour.hits.slice(0, answeredAt).some((m) => m === 'm-a' || m === 'm-b'),
    'an empty model was asked first and failed over: ' + behaviour.hits.join(','));
  assert.ok(answeredAt > 0);
});

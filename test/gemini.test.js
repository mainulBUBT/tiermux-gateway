// The Gemini surface: `/v1beta/models/<model>:generateContent`.
//
// Floway's third client protocol, and the one this gateway was missing: an SDK
// that speaks Gemini cannot be pointed at an OpenAI endpoint. The tests are
// split the way the code is -- pure translation first, then the whole request
// through a mock upstream -- because a request/response mapping that is only
// tested end-to-end breaks silently in the argument you did not send.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { resetConfigCache } from '../src/config.js';
import { issueApiKey } from '../src/auth.js';
import * as repo from '../src/store/repo.js';
import * as gemini from '../src/providers/gemini.js';

const DIR = './test/.tmp-gemini';
let upstream, app, store, apiKey;

function startUpstream() {
  return new Promise((resolve) => {
    upstream = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        const body = JSON.parse(raw || '{}');
        if (body.stream) {
          res.writeHead(200, { 'content-type': 'text/event-stream' });
          res.write('data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: 'po' } }] }) + '\n\n');
          res.write('data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: 'ng' } }] }) + '\n\n');
          res.write('data: ' + JSON.stringify({
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
            usage: { prompt_tokens: 4, completion_tokens: 2 }
          }) + '\n\n');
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
    }).listen(0, '127.0.0.1', () => resolve(upstream.address().port));
  });
}

function auth() {
  return { 'x-goog-api-key': apiKey, 'content-type': 'application/json' };
}

before(async () => {
  const port = await startUpstream();
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/gemini.db');
  app = createApp({ createStore: () => store });

  await app.request('http://t/panel/install', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: 'admin', password: 'password1234' })
  });

  await repo.putConfig(store, {
    version: 1,
    generated_at: new Date().toISOString(),
    providers: [{
      provider_id: 'mock',
      display_name: 'Mock',
      base_url: 'http://127.0.0.1:' + port + '/v1',
      models: [{ model_id: 'mock-1', key: 'mock-1', free: true, tools: true, context_window: 128000 }]
    }],
    aliases: []
  });
  await repo.putProviderKeys(store, 'mock', ['sk-test']);
  // The reseller default hides the upstream list; these tests are about the
  // catalog being reachable through the Gemini surface.
  await repo.setSetting(store, 'hide_upstream', '0');
  resetConfigCache();
  apiKey = (await issueApiKey(store, 'test')).key;
});

after(() => {
  try { upstream.close(); } catch (_) {}
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

/* ---------------- translation ---------------- */

test('a Gemini request becomes an OpenAI one, system instruction included', () => {
  const oai = gemini.toOpenAIRequest({
    systemInstruction: { parts: [{ text: 'be brief' }] },
    contents: [
      { role: 'user', parts: [{ text: 'hi' }] },
      { role: 'model', parts: [{ text: 'hello' }] },
      { role: 'user', parts: [{ text: 'and again' }] }
    ],
    generationConfig: { maxOutputTokens: 64, temperature: 0.2, stopSequences: ['END'] }
  }, 'target-model');

  assert.equal(oai.model, 'target-model');
  assert.deepEqual(oai.messages[0], { role: 'system', content: 'be brief' });
  assert.deepEqual(oai.messages[1], { role: 'user', content: 'hi' });
  assert.deepEqual(oai.messages[2], { role: 'assistant', content: 'hello' });
  assert.equal(oai.max_tokens, 64);
  assert.equal(oai.temperature, 0.2);
  assert.deepEqual(oai.stop, ['END']);
});

test('function calls and their responses round-trip on the function name', () => {
  const oai = gemini.toOpenAIRequest({
    contents: [
      { role: 'user', parts: [{ text: 'what is the weather?' }] },
      { role: 'model', parts: [{ functionCall: { name: 'get_weather', args: { city: 'Dhaka' } } }] },
      { role: 'user', parts: [{ functionResponse: { name: 'get_weather', response: { temp: 31 } } }] }
    ],
    tools: [{ functionDeclarations: [{ name: 'get_weather', description: 'weather', parameters: { type: 'object', properties: {} } }] }],
    toolConfig: { functionCallingConfig: { mode: 'ANY' } }
  }, 'm');

  const call = oai.messages.find((m) => m.role === 'assistant');
  assert.equal(call.tool_calls[0].function.name, 'get_weather');
  assert.deepEqual(JSON.parse(call.tool_calls[0].function.arguments), { city: 'Dhaka' });

  const reply = oai.messages.find((m) => m.role === 'tool');
  assert.equal(reply.tool_call_id, call.tool_calls[0].id, 'the response answers the call it belongs to');
  assert.equal(oai.tools[0].function.name, 'get_weather');
  assert.equal(oai.tool_choice, 'required');
});

test('an OpenAI answer becomes a Gemini candidate', () => {
  const out = gemini.toGeminiResponse({
    id: 'x',
    choices: [{ message: { content: 'pong' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 4, completion_tokens: 1 }
  }, 'mock-1');

  assert.equal(out.candidates[0].content.parts[0].text, 'pong');
  assert.equal(out.candidates[0].content.role, 'model');
  assert.equal(out.candidates[0].finishReason, 'STOP');
  assert.equal(out.usageMetadata.promptTokenCount, 4);
  assert.equal(out.usageMetadata.totalTokenCount, 5);
  assert.equal(out.modelVersion, 'mock-1');
});

/* ---------------- the surface ---------------- */

test('generateContent answers in Gemini shape, and the key comes from x-goog-api-key', async () => {
  const res = await app.request('http://t/v1beta/models/mock-1:generateContent', {
    method: 'POST',
    headers: auth(),
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.candidates[0].content.parts[0].text, 'pong');
  assert.equal(body.candidates[0].finishReason, 'STOP');
  assert.equal(body.candidates[0].content.role, 'model');
  assert.ok(body.usageMetadata.promptTokenCount > 0);
});

test('an alias resolves through the Gemini path like any other name', async () => {
  const res = await app.request('http://t/v1beta/models/prism:generateContent', {
    method: 'POST',
    headers: auth(),
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })
  });
  assert.equal(res.status, 200, 'prism is a valid Gemini model name here');
  assert.equal((await res.json()).candidates[0].content.parts[0].text, 'pong');
});

test('streamGenerateContent produces Gemini SSE frames', async () => {
  const res = await app.request('http://t/v1beta/models/mock-1:streamGenerateContent', {
    method: 'POST',
    headers: auth(),
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);

  const text = await res.text();
  const frames = text.split('\n\n').filter((f) => f.startsWith('data: ')).map((f) => JSON.parse(f.slice(6)));
  assert.ok(frames.length >= 2, 'the answer arrives in more than one frame');

  const streamed = frames.map((f) => (f.candidates[0].content.parts[0] || {}).text || '').join('');
  assert.equal(streamed, 'pong');

  const last = frames[frames.length - 1];
  assert.equal(last.candidates[0].finishReason, 'STOP');
  assert.equal(last.usageMetadata.candidatesTokenCount, 2);
  assert.equal(last.usageMetadata.promptTokenCount, 4);
});

test('countTokens answers without spending the request budget', async () => {
  const res = await app.request('http://t/v1beta/models/mock-1:countTokens', {
    method: 'POST',
    headers: auth(),
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hello there' }] }] })
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(body.totalTokens > 0);
});

test('the model list comes back in Gemini shape', async () => {
  const res = await app.request('http://t/v1beta/models', { headers: { 'x-goog-api-key': apiKey } });
  assert.equal(res.status, 200);
  const body = await res.json();
  const names = body.models.map((m) => m.name);
  assert.ok(names.includes('models/prism'));
  assert.ok(names.includes('models/mock-1'));
  const row = body.models.find((m) => m.name === 'models/mock-1');
  assert.equal(row.baseModelId, 'mock-1');
  assert.ok(row.supportedGenerationMethods.includes('generateContent'));
});

test('a missing key is refused with a Gemini error envelope', async () => {
  const res = await app.request('http://t/v1beta/models/mock-1:generateContent', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [] })
  });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error.status, 'UNAUTHENTICATED');
  assert.equal(body.error.code, 401);
});

test('the `?key=` query is accepted too', async () => {
  const res = await app.request('http://t/v1beta/models/mock-1:generateContent?key=' + encodeURIComponent(apiKey), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }] })
  });
  assert.equal(res.status, 200);
});

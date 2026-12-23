// What a client finally receives on the OpenAI chat surface: the standard
// shape, not the upstream's superset (provider name, cost breakdown, duplicate
// reasoning). OpenCode, OpenRouter-style clients and KiloCode all parse this.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeChatCompletion, normalizeChatChunk } from '../src/providers/openai.js';
import { finalizeOpenAIStream } from '../src/providers/stream.js';

const upstream = {
  id: 'chatcmpl-1',
  object: 'chat.completion',
  created: 1797505936,
  model: 'glm-5.3',
  provider: 'Nvidia',
  system_fingerprint: null,
  service_tier: null,
  choices: [{
    index: 0,
    logprobs: null,
    finish_reason: 'stop',
    native_finish_reason: 'stop',
    message: {
      role: 'assistant',
      content: 'Dhaka.',
      refusal: null,
      reasoning: 'The capital is Dhaka.',
      reasoning_details: [{ type: 'reasoning.text', text: 'The capital is Dhaka.', index: 0 }]
    }
  }],
  usage: {
    prompt_tokens: 20, completion_tokens: 28, total_tokens: 48,
    cost: 0.001, is_byok: false,
    prompt_tokens_details: { cached_tokens: 0 },
    cost_details: { upstream_inference_cost: 0.001 },
    completion_tokens_details: { reasoning_tokens: 16 }
  }
};

test('a non-streaming answer keeps only the standard OpenAI fields', () => {
  const out = normalizeChatCompletion(upstream);
  assert.deepEqual(Object.keys(out).sort(), ['choices', 'created', 'id', 'model', 'object', 'usage']);
  assert.equal(out.provider, undefined, 'no upstream provider name');
  assert.equal(out.service_tier, undefined);
  assert.equal(out.choices[0].native_finish_reason, undefined);
  assert.equal(out.choices[0].message.content, 'Dhaka.');
  assert.equal(out.choices[0].message.reasoning, undefined);
  assert.equal(out.choices[0].message.reasoning_details, undefined);
  assert.equal(out.choices[0].message.reasoning_content, 'The capital is Dhaka.', 'reasoning moves to the de-facto field');
  assert.deepEqual(out.usage, { prompt_tokens: 20, completion_tokens: 28, total_tokens: 48, cost: 0.001 }, 'cost kept, cost breakdown dropped');
});

test('a hosted customer never receives the upstream cost', () => {
  const out = normalizeChatCompletion(upstream, { includeCost: false });
  assert.deepEqual(out.usage, { prompt_tokens: 20, completion_tokens: 28, total_tokens: 48 });
});

test('a streamed chunk is cleaned the same way', async () => {
  const chunk = {
    id: 'x', object: 'chat.completion.chunk', model: 'glm-5.3', provider: 'Nvidia',
    choices: [{ index: 0, delta: { reasoning: 'think', content: '' }, native_finish_reason: null }],
    usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6, cost: 0.002, is_byok: false }
  };
  const enc = new TextEncoder();
  const source = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(enc.encode('data: ' + JSON.stringify(chunk) + '\n\n'));
      ctrl.enqueue(enc.encode('data: {"choices":[{"delta":{"content":"hi"}}],"provider":"Nvidia"}\n\n'));
      ctrl.enqueue(enc.encode('data: [DONE]\n\n'));
      ctrl.close();
    }
  });
  const text = await new Response(finalizeOpenAIStream(source, { normalize: normalizeChatChunk })).text();
  assert.ok(!text.includes('Nvidia'), 'no provider leaks in the stream');
  assert.ok(!text.includes('cost_details'));
  assert.ok(text.includes('"cost":0.002'), 'the estimated cost survives');
  assert.ok(text.includes('reasoning_content'));
  const frames = text.split('\n\n').filter((f) => f.startsWith('data: ') && !f.includes('[DONE]'));
  assert.equal(JSON.parse(frames[0].slice(6)).usage.total_tokens, 6);
  assert.equal(JSON.parse(frames[1].slice(6)).choices[0].delta.content, 'hi');
});

test('a streamed chunk keeps the same standard fields as a non-streamed answer', () => {
  const out = normalizeChatChunk({
    id: 'x', object: 'chat.completion.chunk', created: 1, model: 'glm-5.3',
    provider: 'Nvidia', service_tier: null, system_fingerprint: 'fp_1',
    choices: [{ index: 0, delta: { content: 'hi' }, finish_reason: null, native_finish_reason: null }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2, is_byok: false }
  });
  assert.deepEqual(Object.keys(out).sort(), ['choices', 'created', 'id', 'model', 'object', 'system_fingerprint', 'usage']);
  assert.equal(out.service_tier, undefined, 'no service_tier on a chunk either');
  assert.equal(out.provider, undefined);
  assert.deepEqual(out.usage, { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 });
  assert.equal(out.choices[0].native_finish_reason, undefined);
});

test('an upstream error frame survives chunk normalization', () => {
  assert.deepEqual(normalizeChatChunk({ error: { message: 'boom' } }), { error: { message: 'boom' } });
});

test('a streamed answer is renamed to the shown model even when upstream answers under another name', async () => {
  // Live case: `openrouter/free` is a meta-router. The request asked for
  // `openrouter/free`; the upstream chunk announced `liquid/lfm-3-1.7b:free`.
  // The rewrite used to require the announced name to equal the requested id,
  // so with hide_upstream on the real pick still reached the caller.
  const enc = new TextEncoder();
  const frame = (model, content) => 'data: ' + JSON.stringify({
    id: 'x', object: 'chat.completion.chunk', model,
    choices: [{ index: 0, delta: { content }, finish_reason: null }]
  }) + '\n\n';
  const source = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(enc.encode(frame('liquid/lfm-3-1.7b:free', 'Hel')));
      ctrl.enqueue(enc.encode(frame('liquid/lfm-3-1.7b:free', 'lo')));
      ctrl.enqueue(enc.encode('data: [DONE]\n\n'));
      ctrl.close();
    }
  });
  const text = await new Response(finalizeOpenAIStream(source, {
    normalize: normalizeChatChunk,
    model: { from: 'openrouter/free', to: 'prism' }
  })).text();
  assert.ok(!text.includes('liquid/lfm'), 'the upstream router pick never reaches the caller');
  assert.equal((text.match(/"model":"prism"/g) || []).length, 2, 'every chunk announces the shown name');
});

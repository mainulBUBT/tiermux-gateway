import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeMessagesForRoute, trimMessagesSafely } from '../src/lib/sanitize.js';

test('normalizes developer role, merges leading system messages, and converts mid-conversation system', () => {
  const out = sanitizeMessagesForRoute([
    { role: 'developer', content: 'Rule A' },
    { role: 'system', content: 'Rule B' },
    { role: 'user', content: 'hi' },
    { role: 'system', content: 'new hint' },
    { role: 'assistant', content: 'ok', reasoning_content: 'secret thought', thinking: 'x', signature: 'sig' }
  ]);
  assert.equal(out.length, 4);
  assert.deepEqual(out[0], { role: 'system', content: 'Rule A\n\nRule B' });
  assert.deepEqual(out[2], { role: 'user', content: '[System update]: new hint' });
  assert.equal(out[3].reasoning_content, undefined);
  assert.equal(out[3].thinking, undefined);
  assert.equal(out[3].signature, undefined);
});

test('downgrades image parts and tool messages when fallback route lacks capability', () => {
  const out = sanitizeMessagesForRoute([
    { role: 'user', content: [{ type: 'text', text: 'Look' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,abc' } }] },
    { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read_file', arguments: '{}' } }] },
    { role: 'tool', tool_call_id: 'c1', name: 'read_file', content: 'file body' }
  ], { vision: false, tools: false });

  assert.equal(out[0].content, 'Look\n[image omitted]');
  assert.equal(out[1].tool_calls, undefined);
  assert.match(out[1].content, /\[Called read_file\]/);
  assert.equal(out[2].role, 'user');
  assert.match(out[2].content, /\[Tool result \(read_file\)\]: file body/);
});

test('repairs orphaned tool results and unmatched assistant tool_calls', () => {
  const out = trimMessagesSafely([
    { role: 'system', content: 'sys' },
    { role: 'tool', tool_call_id: 'orphan', content: 'should drop' },
    { role: 'user', content: 'start' },
    { role: 'assistant', content: '', tool_calls: [{ id: 'unmatched', type: 'function', function: { name: 'bash', arguments: '{}' } }] },
    { role: 'assistant', content: 'calling', tool_calls: [{ id: 'ok1', type: 'function', function: { name: 'ls', arguments: '{}' } }] },
    { role: 'tool', tool_call_id: 'ok1', content: 'README.md' }
  ], 10000);

  assert.equal(out.some((m) => m.tool_call_id === 'orphan'), false);
  const patched = out.find((m) => m.content === '[Tool call omitted]');
  assert.ok(patched && !patched.tool_calls);
  assert.equal(out.at(-2).role, 'assistant');
  assert.equal(out.at(-1).tool_call_id, 'ok1');
});

test('trims middle turns atomically when exceeding maxChars while preserving system, first user, and tail', () => {
  const messages = [
    { role: 'system', content: 'You are helpful.' },
    { role: 'user', content: 'Original task' }
  ];
  for (let i = 0; i < 8; i++) {
    messages.push({ role: 'assistant', content: 'a'.repeat(180), tool_calls: [{ id: 't' + i, type: 'function', function: { name: 'fn', arguments: '{}' } }] });
    messages.push({ role: 'tool', tool_call_id: 't' + i, content: 'r'.repeat(180) });
  }
  messages.push({ role: 'user', content: 'Final question' });

  const out = trimMessagesSafely(messages, 1200);
  assert.equal(out[0].role, 'system');
  assert.equal(out[1].content, 'Original task');
  assert.ok(out.some((m) => /trimmed to fit/i.test(m.content || '')));
  assert.equal(out.at(-1).content, 'Final question');
  // Never start tail with an orphaned tool message
  const firstToolIdx = out.findIndex((m) => m.role === 'tool');
  if (firstToolIdx !== -1) {
    assert.equal(out[firstToolIdx - 1].role, 'assistant');
    assert.ok(Array.isArray(out[firstToolIdx - 1].tool_calls));
  }
});

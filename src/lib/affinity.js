// Session affinity: one agent session stays on one model while that model keeps
// answering.
//
// An agent loop is dozens of requests that are really one conversation. If each
// request is routed on its own, `auto` hands consecutive turns to different
// models -- and a model that is shown a transcript of another model's tool calls
// often answers with a summary instead of the next call. Codex, Claude Code and
// the rest end their turn on the first answer with no tool call, so the agent
// simply stops mid-task. Fair use belongs BETWEEN sessions; inside one, the
// model that took the session keeps it until it fails, and only then does the
// chain move on (and the session moves with it).
//
// The session is named by what the client already sends to identify it:
//   * Responses (Codex): `prompt_cache_key`, which Codex sets to its conversation id
//   * Anthropic (Claude Code): `metadata.user_id`, which carries the session id
//   * chat completions: `prompt_cache_key`, `user`, or `metadata.session_id`
// and, when none is present, by a hash of the system prompt plus the first user
// message -- every turn of a replayed conversation starts with the same two.
// Scoped by API key and requested model name, so two installs' users and a
// side request for a small model never share an entry.
//
// In memory only, like the hedge budget: on a restart a session simply picks
// again. Deterministic (hard invariant 14): the same session, the same pick.

import { clockNow } from "./clock.js";
export const AFFINITY_TTL_MS = 2 * 60 * 60 * 1000;
export const AFFINITY_MAX = 5000;

const sessions = new Map(); // key -> { provider_id, model_id, at }

export function resetAffinity() { sessions.clear(); }

export function affinityFor(key, nowMs = clockNow()) {
  if (!key) return null;
  const s = sessions.get(key);
  if (!s) return null;
  if (nowMs - s.at > AFFINITY_TTL_MS) { sessions.delete(key); return null; }
  return s;
}

export function rememberAffinity(key, providerId, modelId, nowMs = clockNow()) {
  if (!key || !providerId || !modelId) return;
  // Re-inserted so Map order stays least-recently-used first.
  sessions.delete(key);
  sessions.set(key, { provider_id: providerId, model_id: modelId, at: nowMs });
  while (sessions.size > AFFINITY_MAX) sessions.delete(sessions.keys().next().value);
}

export function forgetAffinity(key) { if (key) sessions.delete(key); }

/* ---------- naming the session ---------- */

export function sessionKey(surface, body, scope, headers = null) {
  if (!body || typeof body !== 'object') return null;
  const named = headerSessionId(headers) || clientSessionId(surface, body);
  const basis = named ? 'id:' + named : seedText(surface, body);
  if (!basis) return null;
  return [scope && scope.apiKeyId, String(body.model || ''), surface, fnv1a(basis)].join('|');
}

function headerSessionId(headers) {
  if (!headers || typeof headers.get !== 'function') return null;
  for (const name of ['x-prism-session', 'x-session-id', 'x-conversation-id']) {
    const v = headers.get(name);
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

function clientSessionId(surface, body) {
  const pick = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const meta = body.metadata && typeof body.metadata === 'object' ? body.metadata : {};
  if (surface === 'anthropic') return pick(meta.user_id) || pick(meta.session_id);
  return pick(body.prompt_cache_key) || pick(meta.session_id) || pick(body.user);
}

// The opening of the conversation: what every replayed turn begins with.
function seedText(surface, body) {
  if (surface === 'responses') {
    const parts = [flat(body.instructions)];
    const input = body.input;
    if (typeof input === 'string') parts.push(input);
    else if (Array.isArray(input)) {
      const first = input.find((i) => i && (i.role === 'user' || (!i.type && i.role)));
      if (first) parts.push(flat(first.content));
    }
    return parts.join('\n').trim() || null;
  }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const system = surface === 'anthropic'
    ? flat(body.system)
    : messages.filter((m) => m && (m.role === 'system' || m.role === 'developer')).map((m) => flat(m.content)).join('\n');
  const firstUser = messages.find((m) => m && m.role === 'user');
  const text = [system, firstUser ? flat(firstUser.content) : ''].join('\n').trim();
  return text || null;
}

function flat(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map((b) => (typeof b === 'string' ? b : (b && (b.text || b.input_text)) || '')).join('\n');
  if (typeof v === 'object' && typeof v.text === 'string') return v.text;
  return '';
}

// 32-bit FNV-1a, hex. Not a security boundary: it only has to be stable and
// cheap, and to keep raw prompts out of memory as map keys.
export function fnv1a(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0') + ':' + s.length;
}

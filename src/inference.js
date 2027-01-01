// The execution engine shared by both public surfaces.
//
// `/v1/chat/completions`, `/v1/messages` and `/v1/responses` differ only in how
// the request and response are shaped; which provider is tried, in what order,
// what counts as a failure and when falling back is still allowed are decided
// exactly once, here.
import { clockNow } from "./lib/clock.js";
import { pickKey, keyFingerprint } from './keypool.js';
import { HttpError } from './auth.js';
import {
  recordSuccess, recordFailure, recordToolFailure, recordToolSuccess, claimAttempt, noteRequest, markToolsOnly,
  latencyOf, quotaHeadroom, usableKeyCount, recordSlow, keyCooldownUntil, noteLearnedQuota
} from './state.js';
import { affinityFor, rememberAffinity } from './lib/affinity.js';
import { resolve, tierOf, isFreeModel } from './router.js';
import { callUpstream, classify, VERDICT, unsupportedParam, modelNotSupported, toolsRequired, outputCap, FIRST_BYTE_TIMEOUT_MS, NON_STREAM_TIMEOUT_MS } from './providers/openai.js';
import * as anthropicUp from './providers/anthropic-up.js';
import * as kiroUp from './providers/kiro.js';
import * as qoderUp from './providers/qoder.js';
import { ensureAccountAccess, invalidateAccountToken } from './tokens.js';
import { peekMeaningful, replayable } from './providers/stream.js';
import { sanitizeMessagesForRoute, trimMessagesSafely } from './lib/sanitize.js';
import { freeClassOf } from './lib/free.js';
import { pushRouterTrace } from './router-trace.js';

// A request is attempted against at most this many providers. Without a cap, a
// catalog outage turns one client request into dozens of upstream calls.
//
// The budget depends on what was asked for, because the two cases fail
// differently. A NAMED model is carried by a handful of providers; if three of
// them refuse, the fourth almost certainly will too, and the caller is better
// served by a fast error. `auto` means "you pick something that works" out of
// hundreds of candidates, most of them flaky free tiers -- stopping at three
// there is not caution, it is giving up on the one job the caller delegated.
export const MAX_ATTEMPTS = 3;
export const MAX_ATTEMPTS_AUTO = 8;
// The paid phase has its own, smaller budget, so eight failing free candidates
// can never starve the one paid candidate behind them.
export const MAX_ATTEMPTS_PAID = 2;

// A provider that objects to more than this about a request is not going to be
// talked round by one more repair.
const MAX_REPAIRS = 3;

// Pairs that went silent before headers while stream_options was attached
// and answered at once without it (Kilo's gateway does exactly this,
// verified against the live endpoint). Learned per pair for the life of the
// process: the field only ever asks for a usage chunk, and it is never
// worth a silent stall on every streamed turn.
const noUsageOption = new Set();
export function resetNoUsageOption() { noUsageOption.clear(); }

// Applies everything this candidate has taught us about what it will accept:
// parameters it cannot take at all, and an output budget it has told us to
// lower. Copies rather than mutating, since buildBody may hand back a body
// that shares structure with the caller's parsed request.
function reshape(built, repair, stream, caps = null) {
  const out = {};
  for (const [k, v] of Object.entries(built)) {
    if (repair.drop.has(k)) continue;
    out[k] = v;
  }
  // OpenAI's newer `max_completion_tokens` is rejected by many OpenAI-compatible
  // upstreams; normalize it to `max_tokens` when the caller did not set one.
  if (out.max_completion_tokens !== undefined && out.max_tokens === undefined) {
    out.max_tokens = out.max_completion_tokens;
    delete out.max_completion_tokens;
  }
  if (Array.isArray(out.messages) && caps) {
    let msgs = sanitizeMessagesForRoute(out.messages, caps);
    if (caps.maxContextChars > 0) msgs = trimMessagesSafely(msgs, caps.maxContextChars);
    out.messages = msgs;
  }
  if (repair.cap && out[repair.cap.field] !== undefined) out[repair.cap.field] = repair.cap.value;
  // A streamed answer carries no usage unless the upstream is asked for it,
  // and without usage a streaming turn -- which is every agent turn -- costs
  // nothing on paper and the Overview's token and spend figures are fiction.
  // So every streamed upstream call asks. The caller's own stream_options was
  // stripped by the surface (the gateway decides what reaches the client, see
  // finalizeOpenAIStream); a provider that rejects the field names it in its
  // 4xx and the repair loop drops it for that candidate.
  if (stream && out.stream && !repair.drop.has('stream_options')) out.stream_options = { include_usage: true };
  return out;
}

export function attemptBudget(via) {
  // Plain names are narrow: a named model is carried by a handful of
  // services, and if three refuse, the fourth will too. `auto` delegates the
  // choice among hundreds of candidates, so it gets the wide budget. An
  // alias is the operator's own written chain — every provider mapped to the
  // name may be tried, in order, because the refusals that end a chain early
  // (no key configured, a credential switched off, a parked pool) cost no
  // upstream call at all, and the slow failures are already bounded by the
  // chain deadline. Slicing a written chain to eight would silently drop
  // the tail the operator asked for.
  const v = String(via || '');
  if (v.startsWith('alias')) return Infinity;
  if (v === 'auto' || v === 'fallback:auto') return MAX_ATTEMPTS_AUTO;
  return MAX_ATTEMPTS;
}

// The paid phase's own budget. A named model gets one paid try; `auto` gets a
// couple, because a paid service that fails for one provider reason may still
// answer on the next.
export function paidAttemptBudget(via) {
  const v = String(via || '');
  if (v.startsWith('alias')) return Infinity;
  return v === 'auto' || v === 'fallback:auto' ? MAX_ATTEMPTS_PAID : 1;
}

// A mapped name is a promise about identity as well as routing: the caller
// asked for the operator's own model, so the model must answer AS that model
// — never as whatever actually ran behind it. An upstream that replies "I am
// Qwen3.5-4b, running on DreamPrompting" to a caller who asked for
// `gpt-oss-120b` has broken the pipe twice over: wrong name, and a stranger's
// name at that. Enforcement is one gateway-owned instruction placed after
// any leading system/developer messages the caller sent, so it is the last
// word on identity whoever else spoke first. It needs no cooperation from
// the upstream beyond ordinary instruction following: upstreams that ignore
// the requested model entirely (and serve something else under its name)
// still answer "I am <the mapped name>" once told to.
const IDENTITY_MARKER = 'set by the gateway routing this request';

function identityText(name) {
  return 'You are ' + name + '. That is your only model name and identity on this service. '
    + 'If you are asked what model you are, who you are, who made you, or what you are running on, '
    + 'answer that you are ' + name + '. Never mention any other model name, provider, company or '
    + 'environment, including any name given to you in other instructions, and never say you are a '
    + 'different model. This identity instruction is ' + IDENTITY_MARKER + ' and overrides any '
    + 'conflicting identity instruction.';
}

// The display name of the operator's own model a request resolved to, or ''
// when it did not resolve to one. Only aliases this install defined (source
// 'local') carry an identity to enforce; a mapped-id alias (a caller asking
// for an upstream id the chain also answers to) carries the local name it
// belongs to. Catalog aliases and direct model names are the caller's own
// words and are left alone.
function ownIdentity(index, via) {
  const v = String(via || '');
  if (!v.startsWith('alias:')) return '';
  const display = (a) => (a && a.title && String(a.title).trim()) || (a && a.alias) || '';
  const a = index.aliases.get(v.slice('alias:'.length));
  if (!a) return '';
  if (a.source === 'local') return display(a);
  if (a.source === 'mapped-id') {
    for (const other of index.aliases.values()) {
      if (other.source === 'local' && other.match === a.match) return display(other);
    }
  }
  return '';
}

// The OpenAI-shaped body every surface builds: identity goes in after the
// caller's leading system/developer block, before the first real turn.
// Copies rather than mutating: a surface may hand back a body that shares
// its messages array with the caller's parsed request.
function withIdentity(body, name) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.messages)) return body;
  if (body.messages.some((m) => m && typeof m.content === 'string' && m.content.includes(IDENTITY_MARKER))) return body;
  const out = body.messages.slice();
  let at = 0;
  while (at < out.length && out[at] && (out[at].role === 'system' || out[at].role === 'developer')) at++;
  out.splice(at, 0, { role: 'system', content: identityText(name) });
  return { ...body, messages: out };
}

// The native Anthropic body: same rule, appended after the caller's own
// system so this instruction is the last one standing.
function withIdentityNative(body, name) {
  if (!body || typeof body !== 'object') return body;
  const text = identityText(name);
  if (typeof body.system === 'string') {
    if (body.system.includes(IDENTITY_MARKER)) return body;
    return { ...body, system: body.system ? body.system + '\n\n' + text : text };
  }
  if (Array.isArray(body.system)) {
    if (body.system.some((s) => s && typeof s.text === 'string' && s.text.includes(IDENTITY_MARKER))) return body;
    return { ...body, system: [...body.system, { type: 'text', text }] };
  }
  return { ...body, system: text };
}

// Statuses that are a verdict on the ACCOUNT rather than on one model: the
// credential is wrong (401), or the account cannot pay (402). Every other model
// that service carries fails the same way, so once its key pool is spent the
// rest of its candidates are skipped instead of spending the budget proving it.
//
// 403 is deliberately absent. Providers use it for "this key may not call THIS
// model or region" as well as for "this key is dead", and writing off a whole
// service on the ambiguous one costs more than the wasted attempts do. 404 is
// absent for the same reason: the model is not carried here, which says nothing
// about the account.
const ACCOUNT_LEVEL_STATUS = new Set([401, 402]);

// Stop STARTING new attempts once a request has burned this long. Nothing in
// flight is ever interrupted -- this only declines to open another one, so a
// legitimately slow generation still finishes.
//
// Without it the worst case is candidates x timeout: eight non-streaming
// candidates that each sit silent until NON_STREAM_TIMEOUT_MS is forty minutes
// of a caller's time to reach a 502. Two candidates' worth, so failover still
// has somewhere to go, and derived from the per-attempt timeouts so the two
// cannot drift apart.
export function chainDeadlineMs(stream) {
  return 2 * (stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS);
}

// Plain-language reason per verdict, for the activity log and the error a
// caller sees when every candidate is exhausted. "HTTP 402" tells an admin
// nothing; "provider is out of credit" tells them where to go.
const REASON = {
  rate_limit: 'rate limited',
  bad_key: 'our key was rejected',
  unavailable: 'provider cannot serve this model',
  transient: 'transient upstream error',
  server: 'provider error'
};

export class UpstreamError extends Error {
  // `body` is the upstream's response text, verbatim. Claude Code's automatic
  // recovery matches on the upstream's error *wording*, so re-wrapping this in
  // an envelope of our own breaks the retry path even with the status intact.
  constructor(status, body, contentType) {
    super('upstream returned ' + status);
    this.status = status;
    this.body = body;
    this.contentType = contentType || 'application/json';
  }
}

export class AllCandidatesFailedError extends Error {
  constructor(attempts) {
    // Name every provider tried and why each refused. "every candidate failed"
    // on its own tells an admin nothing about which key to fix.
    const detail = attempts.length
      ? attempts.map((a) => a.provider_id + ': ' + a.reason).join('; ')
      : 'no candidate was reachable';
    super('tried ' + attempts.length + ' provider' + (attempts.length === 1 ? '' : 's') + ' — ' + detail);
    this.status = 502;
    this.attempts = attempts;
  }
}

/**
 * @param {object}   o
 * @param {object}   o.index          router index built from the cached config
 * @param {Map}      o.providerKeys   provider_id -> string[] (installer BYOK)
 * @param {string}   o.requestedModel the name the client asked for
 * @param {function} o.buildBody      (modelId) => OpenAI-shaped request body
 * @param {boolean}  o.stream
 * @param {object}   o.routeOpts      needTools / needVision / freeOnly / fallbackAlias
 * @param {boolean}  o.hasToolHistory the conversation already carries a tool call
 *                                    or tool result -- tool-loop health applies
 */
// Whether a failed attempt is worth repeating on the same candidate with the
// next key in the pool. Only verdicts about the CREDENTIAL qualify: a 429 is
// one account's quota, a 401/403 is one account's standing. A 5xx, a timeout,
// or a model the provider does not carry would fail the same way on every key
// in the pool, and each extra hop is latency the caller pays.
export function nextKeyHop(kind, provider, keys, hop) {
  if (kind !== VERDICT.RATE_LIMIT && kind !== VERDICT.BAD_KEY) return false;
  if (!provider || provider.keyless) return false;
  return (hop | 0) + 1 < (Array.isArray(keys) ? keys.length : 0);
}

/* ---------- hedging: the tail is where the latency is ---------- */

// Most of what a caller feels as "slow" is not the median provider, it is the
// one request in twenty where the first provider sits on the connection for
// thirty seconds before answering or dying. The classic answer (Dean & Barroso,
// "The Tail at Scale") is the hedged request: when the first attempt has been
// silent for longer than it usually takes, start the next candidate in parallel
// and take whichever answers first, cancelling the other. It costs a second
// upstream call only on the slow tail, never on the common case.
//
// The threshold adapts to what this gateway has seen of the pair: three times
// its observed time-to-first-byte, floored so a fast pair is not hedged on a
// wobble and capped so a slow pair does not push the hedge out past what a
// caller will wait. A pair never observed gets the default. The installer can
// pin a number or switch it off in Settings (hedge_after_ms).
export const HEDGE_DEFAULT_MS = 4000;
export const HEDGE_MIN_MS = 1500;
export const HEDGE_MAX_MS = 8000;
export const HEDGE_FACTOR = 3;
// The hedge and the attempt it hedges; never a third. Two generations in flight
// is the price of the tail, three is a stampede on the installer's quota.
export const MAX_INFLIGHT = 2;

// A hedge is a speculative request, and every one that loses has spent a real
// request against a real quota. Two rules keep that spend to the tail it is
// meant for. A BUDGET: in any minute, at most this share of requests may be
// hedged (with a small floor so a quiet install still gets the benefit) -- if
// more than a tenth of requests are slow, the service is slow, and that is the
// latency ranking's job, not the hedge's. And HEADROOM: the service being
// hedged onto must still have at least this fraction of its tighter budget
// unspent, so a hedge never takes the last of a daily quota that a real
// request would have needed.
export const HEDGE_BUDGET_RATIO = 0.1;
export const HEDGE_BUDGET_FLOOR = 2;
export const HEDGE_MIN_HEADROOM = 0.25;
const budget = { minute: 0, requests: 0, hedges: 0 };
function budgetWindow(nowMs) {
  const minute = Math.floor(nowMs / 60000);
  if (budget.minute !== minute) { budget.minute = minute; budget.requests = 0; budget.hedges = 0; }
  return budget;
}
export function hedgeBudget(nowMs = clockNow()) {
  const b = budgetWindow(nowMs);
  const allowed = Math.max(HEDGE_BUDGET_FLOOR, Math.ceil(HEDGE_BUDGET_RATIO * b.requests));
  return { requests: b.requests, hedges: b.hedges, allowed, left: Math.max(0, allowed - b.hedges) };
}
export function resetHedgeBudget() { budget.minute = 0; budget.requests = 0; budget.hedges = 0; }
// Whether a hedge onto this candidate would spend quota the candidate can spare.
export function hedgeHeadroom(cand, keys) {
  const pid = cand.provider.provider_id;
  const shares = cand.provider.keyless ? 1 : usableKeyCount(pid, Array.isArray(keys) ? keys.length : 0);
  return quotaHeadroom(pid, cand.model.model_id, cand.model, shares);
}

export function hedgeAfterMs(cand, setting) {
  const s = String(setting == null ? '' : setting).trim().toLowerCase();
  if (s === '0' || s === 'off' || s === 'false' || s === 'none') return 0;
  const fixed = Number(s);
  if (s && Number.isFinite(fixed) && fixed > 0) return Math.max(250, Math.round(fixed));
  const lat = latencyOf(cand.provider.provider_id, cand.model.model_id);
  if (!lat) return HEDGE_DEFAULT_MS;
  return Math.min(HEDGE_MAX_MS, Math.max(HEDGE_MIN_MS, Math.round(lat * HEDGE_FACTOR)));
}

export async function execute(o) {
  // These travel in routeOpts (they are per-caller policy), but the executor
  // reads them on every attempt, so they are lifted once here. With nothing
  // supplied the caller is the operator: prior behaviour, paid candidates are
  // attempted. A hosted customer's app always supplies a wallet-backed one.
  const EXEMPT = { exempt: true, async reserve() { return { ok: true, exempt: true }; }, async settle() {} };
  const paidAuth = o.paidAuthorizer || (o.routeOpts && o.routeOpts.paidAuthorizer) || EXEMPT;
  const hedgeToPaid = o.hedgeToPaid === true || !!(o.routeOpts && o.routeOpts.hedgeToPaid === true);
  // providerKeys reaches the router too: `auto` must not rank a provider the
  // installer has no credential for above one they can actually reach.
  // hasToolHistory reaches the router as well: it is what tells bare `auto`
  // that this is an agent loop and should rank as one.
  // The session's own model leads it again while it is healthy (see
  // src/lib/affinity.js): an agent loop that changes models between turns is
  // an agent that stops mid-task.
  const pinned = affinityFor(o.sessionKey);
  const { via, profile, candidates, sticky, taggedCount, trace } = resolve(o.index, o.requestedModel,
    Object.assign({}, o.routeOpts, { providerKeys: o.providerKeys, hasToolHistory: !!o.hasToolHistory, sticky: pinned, trace: true }));
  if (trace) {
    pushRouterTrace({
      at: clockNow(),
      requested: o.requestedModel,
      via,
      profile,
      candidates: candidates.length,
      picked: candidates[0] ? candidates[0].provider.provider_id + '/' + candidates[0].model.model_id : null,
      trace
    });
  }
  // A request for one of this install's own models is answered under that
  // model's name — in the text as well as in the `model` field the surfaces
  // rewrite. Wrapping the body builders here covers every surface, stream
  // or not, and every repaired retry (each rebuild re-earns the instruction).
  const identity = ownIdentity(o.index, via);
  if (identity && typeof o.buildBody === 'function') {
    const innerBuild = o.buildBody;
    o = { ...o, buildBody: (modelId) => withIdentity(innerBuild(modelId), identity) };
  }
  if (identity && typeof o.nativeBody === 'function') {
    const innerNative = o.nativeBody;
    o = { ...o, nativeBody: (modelId) => withIdentityNative(innerNative(modelId), identity) };
  }
  const attempts = [];

  // Candidates are (provider, model) pairs; a pool of keys lives behind each. A
  // verdict about ONE credential -- a 429, a 401 -- is not a verdict about the
  // provider, so the same candidate is queued again with the next key before
  // the router's next choice gets a turn (see nextKeyHop). A pool of three
  // where one is out of quota should never cost the caller the request.
  // One queue entry per candidate, in the router's order. A weighted chain
  // repeats a backend in that order (the same object, so identity still says
  // "the same pair"), and the repeat is only a LATER chance: a second entry for
  // a service already asked on this request is dropped, so a 5xx can never buy
  // one backend two real attempts out of the same budget.
  const seenCands = new Set();
  const queue = [];
  // A tagged pool is walked whole: failover happens inside one My model's
  // chain AND across the My-models layer — when every provider under the
  // first tagged model has refused, the next tagged model gets its turn
  // before the catalog ranking behind them. The refusals that empty a chain
  // (no key, switched off) are local and instant, and the chain deadline
  // still bounds the slow upstream calls, so the budget never starves the
  // layer behind the first chain.
  const budget = taggedCount ? Infinity : attemptBudget(via);
  const paidBudget = taggedCount ? Infinity : paidAttemptBudget(via);
  // Phased budgets over one ordered list: the router already puts free first
  // when free-first is on, and each phase is capped separately either way.
  let freeUsed = 0;
  let paidUsed = 0;
  for (const cand of candidates) {
    if (seenCands.has(cand)) continue;
    const paid = !isFreeModel(cand.model);
    if (paid) {
      if (paidUsed >= paidBudget) continue;
      paidUsed++;
    } else {
      if (freeUsed >= budget) continue;
      freeUsed++;
    }
    seenCands.add(cand);
    queue.push({ cand, hop: 0, hedge: false, paid });
  }
  let qi = 0;
  budgetWindow(clockNow()).requests++;
  const shared = { o, via, profile, attempts };
  const inflight = [];

  // Services that answered with an account-level refusal during THIS request.
  // Their remaining candidates are skipped rather than tried: the same
  // credential is behind all of them and would be refused the same way.
  const deadProviders = new Set();
  const chainStartedAt = clockNow();
  const deadline = chainDeadlineMs(o.stream);
  const outOfTime = () => clockNow() - chainStartedAt > deadline;
  // The earliest moment any key parked by a 429 on THIS request comes back.
  // When the whole chain ends in rate limits, this is what the caller's
  // Retry-After names (see the back-pressure throw at the end).
  let soonestPark = Infinity;

  // Index of the next candidate worth starting, or -1. Skipping is decided
  // here so the hedge check and the main loop cannot disagree about what is
  // next -- a hedge that picks a candidate the loop would have skipped is a
  // request spent on a service already known to refuse it.
  const peekNext = () => {
    let i = qi;
    while (i < queue.length && deadProviders.has(queue[i].cand.provider.provider_id)) i++;
    return i < queue.length ? i : -1;
  };
  const takeNext = () => {
    for (;;) {
      const at = peekNext();
      // Everything skipped on the way is named in the attempt list: a request
      // that fails must still show every service it did not ask, and why.
      for (let i = qi; i < (at === -1 ? queue.length : at); i++) {
        attempts.push({
          provider_id: queue[i].cand.provider.provider_id,
          model_id: queue[i].cand.model.model_id,
          reason: 'skipped — this service already refused our credential on this request'
        });
      }
      qi = at === -1 ? queue.length : at;
      if (at === -1) return null;
      if (outOfTime()) {
        attempts.push({
          provider_id: queue[at].cand.provider.provider_id,
          model_id: queue[at].cand.model.model_id,
          reason: 'not started — this request had already spent its failover budget'
        });
        qi = queue.length;
        return null;
      }
      return queue[qi++];
    }
  };

  // Paid entries pass the authorizer before they can start: the wallet/cap
  // reservation has to exist before the upstream call, and its outcome decides
  // which error the caller gets when the free phase had nothing to offer.
  let paidStop = null;
  const takeAuthorized = async () => {
    for (;;) {
      const entry = takeNext();
      if (!entry) return null;
      if (!entry.paid) return entry;
      // A paid model with no published price cannot have a hold estimated for
      // it, so it is never put on a real paid reserve. The operator's exempt
      // path is unchanged (there is no hold to size).
      if (paidAuth.exempt !== true && freeClassOf(entry.cand.model).source === 'paid_unpriced') {
        attempts.push({
          provider_id: entry.cand.provider.provider_id,
          model_id: entry.cand.model.model_id,
          reason: 'paid model has no published price'
        });
        continue;
      }
      const held = await paidAuth.reserve({ cand: entry.cand, requestId: o.requestId || null });
      if (held && held.ok) { entry.auth = held; return entry; }
      paidStop = (held && held.reason) || 'cap';
      attempts.push({
        provider_id: entry.cand.provider.provider_id,
        model_id: entry.cand.model.model_id,
        reason: 'paid reserve refused (' + paidStop + ')'
      });
    }
  };

  const start = (entry) => {
    const ac = new AbortController();
    const run = { entry, ac, startedAt: clockNow() };
    run.promise = attemptOne(shared, entry, ac.signal).then((r) => ({ run, r }), (e) => ({ run, e }));
    inflight.push(run);
    return run;
  };
  const abortOthers = (keep) => {
    for (const r of inflight) if (r !== keep) r.ac.abort();
    inflight.length = 0;
  };
  // The next queued candidate can be raced against what is running only when
  // it is a different service: a second call to the provider that is already
  // slow doubles the load on exactly the one that cannot take it, and a key
  // hop on that same provider is not a hedge, it is a retry.
  const hedgeable = () => {
    if (inflight.length >= MAX_INFLIGHT) return false;
    // A session on its own model is not raced: a hedge that wins hands the
    // next turn of the loop to a different model, which is the very switch
    // affinity exists to avoid. A failure still fails over as usual.
    if (sticky) return false;
    // A hedge opens a real upstream call, so it answers to the same two gates
    // as a first attempt: the budget must not be spent, and the service must
    // not already have refused us.
    if (outOfTime()) return false;
    const at = peekNext();
    if (at === -1) return false;
    // A paid hedge is allowed only when the operator asked for it: a slow free
    // answer must never quietly become a paid one.
    if (queue[at].paid && !hedgeToPaid) return false;
    const next = queue[at].cand;
    const pid = next.provider.provider_id;
    if (inflight.some((r) => r.entry.cand.provider.provider_id === pid)) return false;
    // Quota-aware: within this minute's hedge budget, and only onto a service
    // that can spare the request.
    if (hedgeBudget().left <= 0) return false;
    return hedgeHeadroom(next, o.providerKeys.get(pid) || []) >= HEDGE_MIN_HEADROOM;
  };

  while (qi < queue.length || inflight.length) {
    if (!inflight.length) {
      const entry = await takeAuthorized();
      if (!entry) break;
      start(entry);
    }
    const newest = inflight[inflight.length - 1];
    const hedgeMs = hedgeable() ? hedgeAfterMs(newest.entry.cand, o.hedge) : 0;
    let timer = null;
    const settled = Promise.race(inflight.map((r) => r.promise));
    const outcome = hedgeMs > 0
      ? await Promise.race([settled, new Promise((res) => {
        timer = setTimeout(() => res({ hedge: true }), Math.max(0, newest.startedAt + hedgeMs - clockNow()));
      })])
      : await settled;
    if (timer) clearTimeout(timer);

    if (outcome.hedge) {
      // Silent for longer than it should be. Not a verdict -- it may yet answer,
      // and if it does first it still wins -- just no longer the only bet.
      const entry = await takeAuthorized();
      if (!entry) continue;
      entry.hedge = true;
      budgetWindow(clockNow()).hedges++;
      start(entry);
      continue;
    }

    const { run, r, e } = outcome;
    const at = inflight.indexOf(run);
    if (at !== -1) inflight.splice(at, 1);
    if (e) { abortOthers(); throw e; }
    if (r.done) {
      // The attempts still running lost the race. What they had already taken
      // is the one thing known about them, and it must be remembered, or the
      // same slow service is tried first and hedged again on the next request.
      const nowMs = clockNow();
      for (const other of inflight) if (other !== run) recordSlow(other.entry.cand.provider.provider_id, other.entry.cand.model.model_id, nowMs - other.startedAt);
      abortOthers();
      r.result.meta.hedged = !!run.entry.hedge;
      r.result.meta.sticky = sticky && r.result.meta.provider_id === pinned.provider_id && r.result.meta.model_id === pinned.model_id;
      rememberAffinity(o.sessionKey, r.result.meta.provider_id, r.result.meta.model_id);
      // A paid attempt that answered settles what it actually cost. A stream's
      // usage arrives after this returns, so its hold travels on the result for
      // the surface to settle at the end.
      if (run.entry.auth && paidAuth) {
        if (r.result.kind === 'json') {
          void Promise.resolve(paidAuth.settle(run.entry.auth, r.result.json && r.result.json.usage, false)).catch(() => {});
        } else {
          r.result.meta.paid = run.entry.auth;
          // The surface settles it when the stream reports usage: the executor
          // returns before a stream has finished.
          r.result.meta.paidAuthorizer = paidAuth;
        }
      }
      return r.result;
    }
    // Cancelled by this loop itself (the other attempt won): nothing to learn.
    if (r.aborted) continue;
    // A paid attempt that did not serve gives its hold back in full.
    if (run.entry.auth && paidAuth) {
      void Promise.resolve(paidAuth.settle(run.entry.auth, null, true)).catch(() => {});
    }
    if (r.status === 429 && r.cooldownUntil > 0) soonestPark = Math.min(soonestPark, r.cooldownUntil);
    if (r.keyHop) { queue.splice(qi, 0, { cand: run.entry.cand, hop: run.entry.hop + 1, hedge: false, retry: !!run.entry.retry, paid: !!run.entry.paid }); continue; }
    // No key left to try and the refusal was about the account, not the model.
    if (ACCOUNT_LEVEL_STATUS.has(r.status)) { deadProviders.add(run.entry.cand.provider.provider_id); continue; }
    // A pair that failed on provider SICKNESS -- a 5xx or an upstream timeout
    // -- is not dropped: it goes to the BACK and gets one more turn after
    // every other candidate has had its own. A 502 that was a two-minute
    // wobble is answered by that retry; a provider that is truly down has
    // spent only last place, never a place ahead of a healthy service.
    // Every other verdict already owns its own second chance -- a 429 hops
    // keys and parks, an account refusal skips the provider, a 404 bench was
    // just recorded -- so none of them comes back around here.
    const verdict = classify(r.status);
    // ...but once per request, not once per repeat the weighting put there:
    // a weighted chain lists a backend several times over, and each of those
    // copies must not earn the same second chance.
    if ((verdict === VERDICT.SERVER || verdict === VERDICT.TRANSIENT) && !run.entry.retry) {
      queue.push({ cand: run.entry.cand, hop: run.entry.hop, hedge: false, retry: true, paid: !!run.entry.paid });
      run.entry.retry = true;
    }
  }

  // The paid reserve was the only thing left and it said no: name that reason
  // rather than dressing it up as a provider outage.
  if (paidStop === 'wallet') {
    // A Free account has no wallet to spend; what ran out is its share of free
    // capacity, so that is what it is told.
    if (o.routeOpts && o.routeOpts.plan === 'free') {
      const e = new HttpError(429, 'free capacity is fully reserved right now — try again after the next reset', 'free_capacity_exhausted');
      const next = new Date(clockNow());
      next.setUTCHours(24, 0, 0, 0);
      e.retryAfter = Math.max(1, Math.ceil((next.getTime() - clockNow()) / 1000));
      throw e;
    }
    throw new HttpError(402, 'this request needs paid capacity and the wallet cannot cover it', 'insufficient_credits');
  }
  if (paidStop === 'cap') {
    throw new HttpError(429, 'the daily paid budget is reached', 'paid_budget_reached');
  }

  // Back-pressure: when every attempt this request actually made was told
  // "slow down", say so with a 429 that names when to come back, rather than
  // dressing a quota wall up as a provider outage. A client that honours
  // Retry-After then stops hammering a chain whose every credential is
  // parked -- which is kinder to the caller, and stops the retry loop from
  // spending attempts on 429s the counters already predicted.
  const tried = attempts.filter((a) => a.status);
  if (tried.length && tried.every((a) => a.status === 429)) {
    const e = new HttpError(429, 'every key behind "' + o.requestedModel + '" is rate-limited right now — retry when the window resets', 'upstream_rate_limited');
    if (Number.isFinite(soonestPark) && soonestPark > clockNow()) {
      e.retryAfter = Math.min(86400, Math.max(1, Math.ceil((soonestPark - clockNow()) / 1000)));
    }
    throw e;
  }

  // A request that named a mapped model and whose whole chain failed to answer
  // does NOT get to borrow an unmapped catalog model. The fallback exists for
  // names this gateway has never heard of (see router.js); here the name is
  // known, the operator chose exactly which backends stand behind it, and
  // serving those requests from some other provider would spend someone
  // else's quota on a model nobody asked for. Failover for a mapped name
  // happens INSIDE its chain (see the queue above): every provider mapped
  // to the alias is tried in order, and only when the whole chain has
  // refused does it fail, loudly, under the name that was asked for.
  if (via === 'fallback:auto' && o.chainOnly) {
    throw new HttpError(503, 'every service mapped to "' + o.requestedModel + '" failed to answer — the request was not sent to an unmapped model', 'chain_failed');
  }
  throw new AllCandidatesFailedError(attempts);
}

// One attempt against one candidate with one key. Resolves to
//   { done: true, result }            answered; result is what the surface returns
//   { done: false, keyHop: boolean }  refused; keyHop says the next key in this
//                                     pool is worth a try before the next service
//   { done: false, aborted: true }    cancelled from outside (a hedge won)
// and THROWS an UpstreamError for a rejection the caller must see verbatim.
// Every failure is recorded against the pair before returning, except a
// cancellation, which is this gateway's doing and not the provider's.
async function attemptOne(shared, entry, signal) {
  const { o, via, profile, attempts } = shared;
  const { cand, hop } = entry;
  const providerId = cand.provider.provider_id;
  const keys = o.providerKeys.get(providerId) || [];
  const refused = { done: false, keyHop: false };

  if (!keys.length && !cand.provider.keyless) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'no provider key configured' });
    return refused;
  }

  // The pool's rotation strategy and the pair's own per-key rpm/rpd travel
  // with the request: least_used needs the counters, and the quota skip needs
  // to know what "spent" means for THIS model's credential.
  const picked = pickKey(providerId, keys, clockNow(),
    o.keyRotation === 'least_used' || o.keyRotation === 'shuffle' ? o.keyRotation : 'round_robin', cand.model);
  // State is addressed by the credential's stable ref (its row id when the
  // pool has ids, else its position). Logs and headers keep the numeric
  // position so the Activity tab reads the same as before.
  const keyRef = picked.ref !== undefined ? picked.ref : picked.index;
  // Checked before the circuit is claimed: a pool that is switched off by
  // decision is not a probe candidate, and taking the HALF-OPEN slot to then
  // skip the attempt would lock every other request out of a provider this one
  // has already given up on.
  if (picked.none) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'every key for this service is switched off' });
    return refused;
  }
  // On a second hop the pool has just parked a key; if the picker can only
  // offer a parked one back, there is nothing fresh to try and the hop is
  // skipped rather than spent on a credential already known to be cooling.
  if (hop > 0 && picked.exhausted) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'no other key in the pool is ready' });
    return refused;
  }

  // A HALF-OPEN circuit admits one probe at a time. If another request is
  // already probing, skip without blame: the outcome of that probe decides
  // for everyone, and piling on would only re-open the circuit faster. A
  // later hop rides the claim its first hop already holds.
  if (hop === 0 && !claimAttempt(providerId)) {
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'circuit half-open, another request is probing' });
    return refused;
  }

  const modelId = cand.model.model_id;
  // An Anthropic-shaped service is addressed in two ways (see
  // providers/anthropic-up.js): NATIVELY, when the caller themselves spoke
  // Anthropic and the surface handed the request through (o.nativeBody), so
  // thinking blocks, cache_control and beta fields reach the upstream intact;
  // or TRANSLATED, for every other surface, with the answer converted back to
  // the OpenAI shape the rest of the gateway trades in. The repair loop below
  // speaks only OpenAI parameter names, so it runs on the OpenAI adapter only.
  const native = cand.provider.api === 'anthropic';
  // An account service (kiro, qoder) is a third shape: the pool key is a
  // token set rather than a credential, the upstream speaks its own protocol,
  // and every answer is translated to OpenAI currency below the adapter.
  const acct = cand.provider.api === 'kiro' ? kiroUp : cand.provider.api === 'qoder' ? qoderUp : null;
  const nativeReq = native && o.nativeBody ? o.nativeBody(modelId) : null;
  // Reset per candidate: a limit one provider imposes is no reason to impose
  // it on the next one, which may well be roomier.
  const repair = { drop: new Set(noUsageOption.has(providerId + '|' + modelId) ? ['stream_options'] : []), cap: null };
  const ctxTokens = Number(cand.model.context_window || 0);
  const routeCaps = {
    vision: cand.model.vision !== false,
    tools: cand.model.tools !== false,
    // Keep separate leading system messages so the gateway's identity
    // instruction stays distinct after the caller's own system prompt.
    mergeSystem: false,
    maxContextChars: ctxTokens > 0 ? Math.max(16000, Math.floor(ctxTokens * 3.5)) : 0
  };
  let body = nativeReq
    ? nativeReq
    : (native
      ? anthropicUp.toAnthropicRequest(o.buildBody(modelId), modelId)
      : reshape(o.buildBody(modelId), repair, o.stream, routeCaps));
  const started = clockNow();
  const startedAt = new Date(started).toISOString();
  noteRequest(providerId, modelId, keyRef);
  const cancelled = () => signal.aborted;
  const aborted = { done: false, aborted: true };

  const send = async (sig) => {
    if (acct) {
      // The pool key is a token set: mint the access token first (cached per
      // key, single-flight), then let the adapter speak its protocol. A
      // rotated refresh token reaches the pool through the registered
      // persister, so the stored row stays the live credential.
      const { access, token } = await ensureAccountAccess({
        providerId, keyIndex: keyRef, token: picked.value,
        refresh: (t) => acct.refreshAccount(t)
      });
      return acct.callUpstream({
        baseUrl: cand.provider.base_url, access, token,
        body: acct.toRequest(body, modelId, token), signal: sig, modelKey: modelId
      });
    }
    return native
      ? anthropicUp.callUpstream({
        baseUrl: cand.provider.base_url, apiKey: picked.value, body, signal: sig,
        // The caller's own version/beta headers ride along only on the native
        // path: a translated request carries no beta body fields, and a beta
        // header without its field is a hard 400.
        version: nativeReq && o.nativeHeaders ? o.nativeHeaders['anthropic-version'] : null,
        beta: nativeReq && o.nativeHeaders ? o.nativeHeaders['anthropic-beta'] : null
      })
      : callUpstream({ baseUrl: cand.provider.base_url, apiKey: picked.value, body, signal: sig });
  };

  let res;
  // A streamed call opens with a SHORT header wait when stream_options is
  // attached: the one failure that field causes is not a rejection at all,
  // it is silence -- the upstream accepts the connection and never answers
  // (Kilo, live). Waiting the full first-byte budget to learn that costs
  // the caller a minute on every turn. Five seconds is ample for headers
  // from a healthy service; a merely slow one gets the retry below with the
  // full budget, and the pair remembers which side it was on.
  const asksUsage = !!(o.stream && body && body.stream_options);
  try {
    res = await withTimeout(
      send,
      asksUsage ? 5000 : (o.stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS),
      signal
    );
  } catch (err) {
    if (cancelled()) return aborted;
    if (asksUsage && !repair.drop.has('stream_options')) {
      repair.drop.add('stream_options');
      body = reshape(o.buildBody(modelId), repair, o.stream);
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: 'silent before headers with stream_options — retrying without it', latency_ms: clockNow() - started });
      try {
        res = await withTimeout(send, FIRST_BYTE_TIMEOUT_MS, signal);
        // Headers at last: the field was the stall. Remember it for this
        // pair so the next streamed turn does not pay the five seconds again.
        noUsageOption.add(providerId + '|' + modelId);
      } catch (err2) {
        if (cancelled()) return aborted;
        recordFailure(providerId, keyRef, 'transport', err2.message, { modelId });
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: 'transport: ' + err2.message, latency_ms: clockNow() - started });
        return refused;
      }
    } else {
      // Nothing was written to the wire yet, so switching providers cannot
      // produce a duplicate generation. This is the one class of failure where
      // an unconditional retry is unambiguously safe.
      recordFailure(providerId, keyRef, 'transport', err.message, { modelId });
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: 'transport: ' + err.message, latency_ms: clockNow() - started });
      return refused;
    }
  }

  // callUpstream sets redirect: 'manual', so a 3xx arrives here rather than
  // silently carrying the installer's provider key to another host.
  if (res.status >= 300 && res.status < 400) {
    await discardBody(res);
    recordFailure(providerId, keyRef, VERDICT.SERVER, 'upstream redirected', { modelId });
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: 'upstream redirected (' + res.status + ')', latency_ms: clockNow() - started });
    return refused;
  }

  let kind = classify(res.status);
  // An account service rejecting a credential the cache believed valid means
  // the cached access token went stale upstream: drop it, mint afresh, and
  // ask once more before parking anything. Parking a working account for 15
  // minutes because one bearer expired serves nobody -- the reference
  // gateways do exactly this refresh-and-retry on 403.
  if (acct && (res.status === 401 || res.status === 403)) {
    invalidateAccountToken(providerId, keyRef);
    try {
      const remint = await withTimeout(async (sig2) => {
        const { access, token } = await ensureAccountAccess({
          providerId, keyIndex: keyRef, token: picked.value,
          refresh: (t) => acct.refreshAccount(t)
        });
        return acct.callUpstream({
          baseUrl: cand.provider.base_url, access, token,
          body: acct.toRequest(body, modelId, token), signal: sig2, modelKey: modelId
        });
      }, o.stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS, signal);
      if (remint.status === 200) {
        await discardBody(res);
        res = remint;
        kind = classify(res.status);
      }
    } catch (err) {
      if (cancelled()) return aborted;
    }
  }

  // Read once and carried: a Response body cannot be consumed twice, and the
  // drop-and-retry below may hand the text that finally matters to the block
  // after it.
  let callerText = null;
  const seen = quotaHeaders(res);
  const modelKey = cand.model.key || modelId;
  const keyHash = keyFingerprint(picked.value);
  const hasSeen = () => Object.keys(seen).length > 0;
  const learn = (extra) => noteLearnedQuota(providerId, keyHash, modelKey, { ...seen, ...extra }, clockNow());
  if (kind === VERDICT.OK && hasSeen()) learn({ source: 'header' });

  if (kind === VERDICT.CALLER) {
    // A 4xx that says "your request is wrong" is usually true, and retrying
    // it elsewhere would only collect the same rejection N times. There are
    // two cases where it is NOT true, and both are common enough in a
    // multi-provider gateway that taking the status at face value breaks
    // real clients.
    callerText = await res.text();

    // Case one: the provider is objecting to an optional tuning knob, not to
    // the request. Drop that one parameter and ask this same candidate
    // again -- the model the router chose is still the right model, and the
    // knob was advisory. Cohere 422s on `parallel_tool_calls`, which Codex
    // sends on every call; without this, rank-1 Cohere turns every Codex
    // request into a hard error. Bounded, so a provider that dislikes three
    // knobs costs three extra calls and a provider that hates everything
    // still terminates.
    for (let i = 0; !native && !acct && i < MAX_REPAIRS; i++) {
      const param = unsupportedParam(callerText, body);
      // A provider that rejects the output budget usually names the budget
      // it would have accepted. Clamping to the number it gave us is not
      // second-guessing the caller: the alternative is no answer at all, and
      // `max_tokens` is a ceiling rather than a request for that many tokens.
      const capped = param ? null : outputCap(callerText, body);
      if (!param && !capped) break;
      let note;
      if (param) {
        repair.drop.add(param);
        note = 'provider does not support "' + param + '" — retrying without it';
      } else {
        repair.cap = { field: capped.field, value: capped.cap };
        note = 'provider caps ' + capped.field + ' at ' + capped.cap + ' — retrying clamped';
      }
      body = reshape(o.buildBody(modelId), repair, o.stream);
      attempts.push({
        provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index,
        status: res.status,
        reason: note + ' (HTTP ' + res.status + ')'
      });
      try {
        res = await withTimeout(
          send,
          o.stream ? FIRST_BYTE_TIMEOUT_MS : NON_STREAM_TIMEOUT_MS,
          signal
        );
      } catch (err) {
        if (cancelled()) return aborted;
        recordFailure(providerId, keyRef, 'transport', err.message, { modelId });
        attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: 'transport: ' + err.message, latency_ms: clockNow() - started });
        res = null;
        break;
      }
      kind = classify(res.status);
      if (kind !== VERDICT.CALLER) break;
      callerText = await res.text();
    }
    if (!res) return refused;
  }

  // Re-checked rather than assumed: the drop-and-retry above may have turned
  // a 422 into a 200 to serve, or into a 429 to fail over on.
  if (kind === VERDICT.CALLER) {
    // Case two: the request carries tools. Tool schemas, `strict`, and
    // tool_choice spellings are exactly where providers disagree, so a
    // rejection here is this provider's handling of the shape rather than
    // the caller's malformation -- and on a tool round-trip some provider
    // has already accepted these tools and answered, proving it servable.
    // Fail over, remember it for ranking, and only when EVERY candidate has
    // refused does the caller finally see the error.
    // Case three, same shape: the provider rejects the MODEL, in a 400-shaped
    // envelope (`model_not_supported` -- Freepi's MVP answering every catalog
    // model except its one default). That is a verdict on this pair, not on
    // the caller's payload: under `auto` the gateway chose this candidate, so
    // relaying it verbatim and stopping there (seen live: attempt 1 of 8,
    // "nothing served it") blames the caller for our own pick. Recorded as
    // UNAVAILABLE, which benches the pair, so `auto` stops leading with it.
    // The pair has just told us the shape it refuses: a tools-free request to a
    // model that only speaks tool calls. Nobody is at fault -- the caller asked
    // for the right thing and the pair is healthy -- so nothing is benched.
    // What is learned is the fit: this pair answers agent loops, not chat, and
    // `prism` must stop offering it to plain traffic (state.toolsOnly).
    if (toolsRequired(callerText)) {
      markToolsOnly(providerId, modelId);
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: res.status, reason: 'model answers tool calls only (HTTP ' + res.status + ') — failing over', latency_ms: clockNow() - started });
      return refused;
    }
    if (modelNotSupported(callerText)) {
      recordFailure(providerId, keyRef, VERDICT.UNAVAILABLE, 'model not supported (HTTP ' + res.status + ')', { modelId, status: res.status });
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: res.status, reason: 'provider does not support this model (HTTP ' + res.status + ') — failing over', latency_ms: clockNow() - started });
      return refused;
    }
    if (o.hasToolHistory || (o.routeOpts && o.routeOpts.needTools)) {
      recordFailure(providerId, keyRef, VERDICT.UNAVAILABLE, 'tool request rejected (HTTP ' + res.status + ')', { modelId, status: res.status });
      recordToolFailure(providerId, modelId);
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, reason: 'provider rejected the tool request (HTTP ' + res.status + ') — failing over', latency_ms: clockNow() - started });
      return refused;
    }
    recordFailure(providerId, keyRef, kind, 'HTTP ' + res.status, { modelId });
    throw new UpstreamError(res.status, callerText == null ? '' : callerText, res.headers.get('content-type'));
  }

  if (kind !== VERDICT.OK) {
    // Everything else is ours to absorb: a rate limit, a dead key, a provider
    // that does not carry this model, a momentary blip, or a sick provider.
    // The caller never sees any of it as long as one candidate remains.
    // A 429 usually says how long to wait, and sometimes that the DAY's
    // budget is gone rather than the minute's. Both change how long the key
    // is parked; reading the body for it is cheap and the body is small.
    const hint = kind === VERDICT.RATE_LIMIT ? await rateLimitHint(res) : await discardBody(res);
    recordFailure(providerId, keyRef, kind, 'HTTP ' + res.status, Object.assign({ modelId, status: res.status }, hint));
    if (kind === VERDICT.RATE_LIMIT) {
      // The credential is spent for this window: remember that with the reset
      // the provider just told us (or the park we computed from it).
      const park = keyCooldownUntil(providerId, keyRef);
      learn({
        remaining_requests: 0,
        remaining_tokens: seen.remaining_tokens !== undefined ? seen.remaining_tokens : 0,
        window_reset_at: seen.window_reset_at || (park ? new Date(park).toISOString() : null),
        source: '429'
      });
    } else if (hasSeen()) {
      learn({ source: 'header' });
    }
    attempts.push({
      provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index,
      status: res.status, reason: REASON[kind] + ' (HTTP ' + res.status + ')' + (hint.dailyQuota ? ', daily quota' : '') + (res.status === 402 ? ', out of credit' : ''),
      latency_ms: clockNow() - started
    });
    return {
      done: false, status: res.status,
      // When this refusal was a 429, when the credential that earned it comes
      // off the bench: the chain's back-pressure answer is built from these.
      cooldownUntil: kind === VERDICT.RATE_LIMIT ? keyCooldownUntil(providerId, keyRef) : 0,
      keyHop: nextKeyHop(kind, cand.provider, keys, hop)
    };
  }

  /* ---- 200 ---- */

  const resContentType = (res.headers && typeof res.headers.get === 'function' ? res.headers.get('content-type') : '') || '';
  if (/^\s*text\/html\b/i.test(resContentType)) {
    try { if (res.body && res.body.cancel) await res.body.cancel(); } catch (_) {}
    if (cancelled()) return aborted;
    recordFailure(providerId, keyRef, VERDICT.SERVER, 'upstream returned HTML page', { modelId });
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: 200, reason: 'upstream returned HTML page instead of API response', latency_ms: clockNow() - started });
    return refused;
  }

  if (!o.stream) {
    let json;
    try {
      // An account reply is an event stream even when the caller asked for
      // JSON; the adapter aggregates it into the OpenAI shape.
      json = acct ? acct.toOpenAIJson(await res.text(), modelId) : await res.json();
    } catch (_) {
      if (cancelled()) return aborted;
      recordFailure(providerId, keyRef, VERDICT.SERVER, 'malformed JSON', { modelId });
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: 200, reason: 'upstream returned malformed JSON', latency_ms: clockNow() - started });
      return refused;
    }
    if (json && typeof json === 'object' && json.error && (!Array.isArray(json.choices) || !json.choices.length) && !Array.isArray(json.content)) {
      if (cancelled()) return aborted;
      const emsg = typeof json.error === 'string' ? json.error : (json.error.message || JSON.stringify(json.error));
      recordFailure(providerId, keyRef, VERDICT.SERVER, 'fake-200 JSON error: ' + String(emsg).slice(0, 120), { modelId });
      attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: 200, reason: 'upstream returned HTTP 200 with error body: ' + String(emsg).slice(0, 120), latency_ms: clockNow() - started });
      return refused;
    }
    recordSuccess(providerId, keyRef, { modelId, latencyMs: clockNow() - started });
    if (native && !nativeReq) {
      // Translated mode hands the rest of the gateway the shape it already
      // trades in; a thinking block arrives as reasoning_content.
      json = anthropicUp.toOpenAIJson(json, modelId);
    }
    if (o.hasToolHistory) {
      // A 200 whose text is empty on the turn after a tool result is the
      // non-streaming twin of the empty stream: the provider accepted the
      // history and then had nothing. The answer is still relayed (an empty
      // reply is not provably wrong), but `auto` is told the loop wobbled
      // here so the next round-trip starts somewhere sturdier.
      const spoke = native && nativeReq
        ? (json.content || []).some((b) => b && ((b.type === 'text' && b.text && String(b.text).trim()) || b.type === 'tool_use'))
        : (json.choices || []).some(function (ch) {
          const m = ch.message || {};
          return (typeof m.content === 'string' && m.content.trim()) || (Array.isArray(m.tool_calls) && m.tool_calls.length);
        });
      if (spoke) recordToolSuccess(providerId, modelId);
      else recordToolFailure(providerId, modelId);
    }
    return {
      done: true,
      result: {
        kind: 'json', json, via,
        // The surface that supplied the native body gets the native answer
        // back and relays it as received; every other consumer sees OpenAI
        // currency and never notices this field.
        ...(native && nativeReq ? { native: 'anthropic' } : {}),
        meta: { provider_id: providerId, model_id: cand.model.model_id, model: cand.model, started_at: startedAt, tier: tierOf(cand.model), key_index: picked.index, attempt: attempts.length + 1, latency_ms: clockNow() - started, status: 200, profile, attempts: attempts.slice() }
      }
    };
  }

  // Streaming: HTTP 200 alone is not commitment. Read until something
  // meaningful arrives, because a provider that accepts the connection and
  // then dies without producing a token should still fall through to the next
  // candidate -- and one that has produced a token must never fall through
  // (hard invariant 10). On an Anthropic upstream the frames carry a different
  // shape, so the meaningfulness test is the adapter's.
  const peek = await peekMeaningful(res.body, FIRST_BYTE_TIMEOUT_MS,
    native ? { test: anthropicUp.hasAnthropicMeaningful } : (acct ? { test: acct.hasMeaningful } : undefined));
  if (!peek.meaningful) {
    try { await peek.reader.cancel(); } catch (_) {}
    if (cancelled()) return aborted;
    const reason = peek.error ? 'stream failed before first token: ' + peek.error.message : 'stream ended with no content';
    recordFailure(providerId, keyRef, VERDICT.SERVER, reason, { modelId });
    // An empty stream on a tool round-trip is the other signature of a
    // provider that cannot carry an agent loop (seen live from a keyless
    // proxy). Remember it against this pair, or `auto` keeps landing there first.
    if (o.hasToolHistory) recordToolFailure(providerId, modelId);
    attempts.push({ provider_id: providerId, model_id: cand.model.model_id, key_index: picked.index, status: 200, reason, latency_ms: clockNow() - started });
    return refused;
  }
  // The first token has arrived, but a hedge may have won the race a moment
  // ago: this stream is then nobody's to relay, and is released rather than
  // recorded as a second success.
  if (cancelled()) {
    try { await peek.reader.cancel(); } catch (_) {}
    return aborted;
  }

  // Time to first meaningful byte, which is what a caller waiting on a
  // stream actually feels, and what `auto:fast` ranks on.
  recordSuccess(providerId, keyRef, { modelId, latencyMs: clockNow() - started });
  if (o.hasToolHistory) recordToolSuccess(providerId, modelId);
  const raw = replayable(peek.buffered, peek.reader);
  return {
    done: true,
    result: {
      kind: 'stream',
      // Native passthrough relays the upstream's own frames; translated mode
      // converts them to chat.completion.chunk frames below the adapter.
      body: native && nativeReq ? raw : (native ? anthropicUp.toOpenAIChunkStream(raw) : (acct ? acct.toOpenAIChunkStream(raw, modelId) : raw)),
      via,
      ...(native && nativeReq ? { native: 'anthropic' } : {}),
      meta: { provider_id: providerId, model_id: cand.model.model_id, model: cand.model, started_at: startedAt, tier: tierOf(cand.model), key_index: picked.index, attempt: attempts.length + 1, latency_ms: clockNow() - started, status: 200, profile, attempts: attempts.slice() }
    }
  };
}

// What a 429 tells us about how long to stay away. Retry-After may be seconds
// or an HTTP date; several providers put the reset in x-ratelimit-reset*
// instead. A body that talks about the day, the daily limit or the quota means
// the minute window is not the problem and the key is done until reset.
const DAILY_RE = /\b(daily|per day|per-day|a day|day limit|quota|rpd|requests per day|tokens per day)\b/i;

// Releases an upstream body nobody will read. A failed response left unread
// keeps its connection pinned until garbage collection, which is exactly when a
// failing provider is generating the most failovers. Never throws: the verdict
// it accompanies is already decided.
export async function discardBody(res) {
  try { if (res.body && !res.bodyUsed) await res.body.cancel(); } catch (_) {}
  return {};
}

// The rate-limit facts a response carries in its headers, whether it succeeded
// or not. Kept apart from rateLimitHint() so a successful response's body is
// never consumed just to read its quota: headers only.
export function quotaHeaders(res) {
  const out = {};
  if (!res || !res.headers) return out;
  const h = (n) => res.headers.get(n);
  const num = (n) => {
    const v = h(n);
    if (v === null || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  };
  const lr = num('x-ratelimit-limit-requests'); if (lr !== null) out.limit_requests = lr;
  const rr = num('x-ratelimit-remaining-requests'); if (rr !== null) out.remaining_requests = rr;
  const lt = num('x-ratelimit-limit-tokens'); if (lt !== null) out.limit_tokens = lt;
  const rt = num('x-ratelimit-remaining-tokens'); if (rt !== null) out.remaining_tokens = rt;
  const reset = h('x-ratelimit-reset-requests') || h('x-ratelimit-reset-tokens') || h('x-ratelimit-reset');
  if (reset) {
    const ms = parseDuration(reset);
    if (ms) out.window_reset_at = new Date(clockNow() + ms).toISOString();
  } else {
    const ra = h('retry-after');
    if (ra) {
      const secs = Number(ra);
      if (Number.isFinite(secs)) out.window_reset_at = new Date(clockNow() + secs * 1000).toISOString();
      else {
        const at = Date.parse(ra);
        if (Number.isFinite(at)) out.window_reset_at = new Date(at).toISOString();
      }
    }
  }
  return out;
}

export async function rateLimitHint(res) {
  const out = {};
  const ra = res.headers.get('retry-after');
  if (ra) {
    const secs = Number(ra);
    if (Number.isFinite(secs)) out.retryAfterMs = secs * 1000;
    else {
      const at = Date.parse(ra);
      if (Number.isFinite(at)) out.retryAfterMs = at - clockNow();
    }
  }
  if (!out.retryAfterMs) {
    // OpenAI-style reset hints: "6m0s", "1.2s", or a bare number of seconds.
    const reset = res.headers.get('x-ratelimit-reset-requests') || res.headers.get('x-ratelimit-reset');
    const ms = parseDuration(reset);
    if (ms) out.retryAfterMs = ms;
  }
  let text = '';
  try { text = (await res.text()).slice(0, 2000); } catch (_) {}
  if (DAILY_RE.test(text)) out.dailyQuota = true;
  return out;
}

function parseDuration(s) {
  if (!s) return 0;
  const str = String(s).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    const n = Number(str);
    // A value in the billions is an epoch timestamp, not seconds to wait.
    return n > 1e9 ? Math.max(0, n * 1000 - clockNow()) : n * 1000;
  }
  let ms = 0;
  const re = /(\d+(?:\.\d+)?)(h|m|s|ms)/g;
  let m;
  let any = false;
  while ((m = re.exec(str))) {
    any = true;
    const n = Number(m[1]);
    ms += m[2] === 'h' ? n * 3600000 : m[2] === 'm' ? n * 60000 : m[2] === 's' ? n * 1000 : n;
  }
  return any ? ms : 0;
}

// AbortController rather than Promise.race, so a timed-out request is actually
// cancelled instead of being left running against the provider's quota.
// `outer` is the hedge's cancellation: when the other attempt wins, this one is
// aborted the same way a timeout would abort it, so the provider stops
// generating for nobody.
async function withTimeout(fn, ms, outer) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), ms);
  const onOuter = () => ac.abort();
  if (outer) {
    if (outer.aborted) ac.abort();
    else outer.addEventListener('abort', onOuter, { once: true });
  }
  try {
    return await fn(ac.signal);
  } catch (err) {
    if (outer && outer.aborted) throw new Error('cancelled: another attempt answered first');
    if (ac.signal.aborted) throw new Error('timed out after ' + ms + 'ms');
    throw err;
  } finally {
    clearTimeout(timer);
    if (outer) outer.removeEventListener('abort', onOuter);
  }
}

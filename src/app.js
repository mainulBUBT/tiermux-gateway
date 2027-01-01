// The Hono app: /v1/* inference and /panel/* administration.
//
// Three client-facing surfaces share one engine: OpenAI chat completions,
// Anthropic messages, and the OpenAI Responses protocol that Codex CLI speaks.
//
// Written once and mounted by both entrypoints -- worker-entry.js binds the D1
// store, node-entry.js binds the SQLite store, and nothing below this line
// knows which one it got (hard invariant 17).
import { clockNow } from "./lib/clock.js";
import { Hono } from 'hono';

import { migrate } from './store/migrate.js';
import * as repo from './store/repo.js';
import { loadConfig, normalizeModelKey, resetConfigCache } from './config.js';
import { parseRouterConfig, policyWeights, ROUTER_POLICY_IDS, ROUTER_POLICY_INFO, SELECTORS, FALLBACKS, DEFAULT_ROUTER } from './router-policy.js';
import { recentRouterTraces, clearRouterTraces } from './router-trace.js';
import { buildIndex, matchPatterns, rankAuto, resolve as resolveRoute, isReachable, tierOf, isOrdered, autoProfile, TIERS, isFreeModel, freeSourceOf } from './router.js';
import { parseBandRules, parseQualityMap, effectiveBand, suggestBandFor } from './bands.js';
import { execute, UpstreamError, AllCandidatesFailedError } from './inference.js';
import { sessionKey } from './lib/affinity.js';
import { NoRouteError } from './router.js';
import { sanitizeOpenAIBody, normalizeChatCompletion, normalizeChatChunk } from './providers/openai.js';
import * as anthropic from './providers/anthropic.js';
import * as anthropicUp from './providers/anthropic-up.js';
import * as responses from './providers/responses.js';
import * as gemini from './providers/gemini.js';
import { translateToAnthropicStream, translateToResponsesStream, finalizeOpenAIStream, withKeepAlive, sseRaw, sseFrame } from './providers/stream.js';
import {
  snapshot as stateSnapshot, resetState, hydrate as hydrateState, serialize as serializeState, isDirty as stateDirty,
  recordThroughput, drainPendingDisables,
  hydrateQuotaLearned, pendingLearnedQuota, clearPendingLearnedQuota,
  quotaHeadroom, aggregateLearnedQuota,
  FAIL_THRESHOLD, OPEN_MS, OPEN_MAX_MS, KEY_COOLDOWN_MS, BAD_KEY_COOLDOWN_MS, BAD_KEY_DISABLE_AFTER,
  MODEL_OPEN_MS, MODEL_OPEN_MAX_MS, PROBE_MS, TOOL_DEMOTION_MS
} from './state.js';
import { checkRateLimit } from './lib/ratelimit.js';
import { probeOpenCircuits, recheckSwitchedOffKeys, recheckSidelinedPairs, nextRecheckAt, RECHECK_BACKOFF_MS, SIDELINED_RECHECKS_PER_RUN, testProviderKey } from './probe.js';
import { callUpstream, classify, VERDICT } from './providers/openai.js';
import { pickKey, applyKeyPools } from './keypool.js';
import { nextKeyHop, chainDeadlineMs, MAX_ATTEMPTS, MAX_ATTEMPTS_AUTO, HEDGE_DEFAULT_MS, HEDGE_MIN_MS, HEDGE_MAX_MS, HEDGE_FACTOR, HEDGE_BUDGET_RATIO, HEDGE_BUDGET_FLOOR, HEDGE_MIN_HEADROOM, discardBody } from './inference.js';
import { HOT_TTL_MS } from './store/repo.js';
import { recordSuccess, recordFailure, claimAttempt, noteRequest } from './state.js';
import { dedupKey, getCached, putCached } from './lib/dedup.js';
import { priceUsage } from './lib/cost.js';
import { createWalletAuthorizer } from './lib/credits.js';
import { withCustomProviders, parseCustomProviders, normalizeCustomProvider, discoverModelInfo, splitModelIds, normalizeDeclined, MAX_CUSTOM_PROVIDERS, parseCustomModels, normalizeCustomModel, pickedModelRow, MAX_CUSTOM_MODELS } from './custom.js';
import { knownProviders, knownModelRows, enrichWithKnown, applyKnownSnapshot, buildKnownSnapshot, knownCounts, sameModelPairsFor, DEFAULT_CATALOG_URL } from './known.js';
import { catalogConfig, modelsUrlFor } from './catalog-config.js';
import * as kiroUp from './providers/kiro.js';
import * as qoderUp from './providers/qoder.js';
import { setTokenPersister, ensureAccountAccess } from './tokens.js';
import {
  HttpError, isInstalled, install, login, changePassword, currentAdmin,
  sessionCookie, clearSessionCookie, issueApiKey, authenticateApiKey, isSecureRequest, readBearer
} from './auth.js';
import { hashApiKey } from './lib/crypto.js';
import { installPage, loginPage, dashboardPage } from './panel/pages.js';
// The public side of the gateway: the site a customer sees, their accounts and
// the metered budget behind the keys they are issued.
import * as site from './site/pages.js';
import * as accounts from './accounts.js';
import * as billing from './billing.js';
import { accessSettings, planOf, limitsFor, allowedBandsFor, tokenCaps } from './plans.js';

export const VERSION = '0.2.0';
// Stamped by scripts/stamp-build.mjs from a hash of the source tree: this is
// what tells a deployed gateway apart from the one before it, when the
// version string has not moved. See /api/hello.
import { BUILD_HASH, BUILD_COMMIT, BUILT_AT } from './build-info.js';
export const BUILD = { hash: BUILD_HASH, commit: BUILD_COMMIT, at: BUILT_AT };

// The instructions Codex sends upstream for every model this gateway lists.
// Codex's decoder rejects a catalog model that carries neither this template
// nor a legacy `base_instructions`, and an accepted template replaces the
// generic prompt Codex would otherwise fall back to -- so this has to be a
// real prompt, not a placeholder. It is deliberately model-agnostic: one
// short brief that suits whatever service ends up answering.
const CODEX_INSTRUCTIONS = `You are Codex, a coding agent running in a terminal-based coding assistant. You are precise, safe, and helpful, and you work directly in the user's workspace.

- Use the tools provided to inspect, edit, and run code. Verify results by running tests or commands rather than assuming they worked.
- Read existing files before editing them, and keep changes minimal and consistent with the surrounding code and naming.
- Never invent tool output, file contents, or command results. If a tool fails, say so plainly and adapt.
- Communicate briefly: state what you are about to do before tool calls, then summarize the outcome when done. Keep the user oriented without narrating every step.
- Ask the user when a requirement is genuinely ambiguous or a choice would be hard to undo; otherwise proceed with sensible defaults.
- Never run destructive commands, expose secrets, or commit credentials. Stop and explain if a requested action could damage data or systems.`;

// `deferTo` is the test seam for background work: when given, every deferred
// promise is handed to it instead of being fire-and-forget (Node) or parked on
// ctx.waitUntil (Workers), so a test can collect and await them deterministically.
// Production passes nothing and keeps the existing behaviour.
export function createApp({ createStore, deferTo, paidAuthorizer }) {
  const app = new Hono();

  // Browser-based API clients (Hopscotch, a web playground on another
  // origin) preflight every POST that carries an Authorization header. With
  // no answer to OPTIONS the browser reports "Network Error" before the
  // request is ever sent, which looks like the gateway being down.
  //
  // Wildcard origin, deliberately: the API authenticates with bearer keys,
  // never cookies, so there is no credentialed request a wildcard could leak.
  // Scoped to the API surface only -- /panel and the account pages do use
  // cookies and must never be opened to another origin.
  const CORS = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'Authorization, Content-Type, x-api-key, ' +
      'anthropic-version, anthropic-beta, x-goog-api-key, x-tiermux-sticky',
    'access-control-max-age': '86400',
    // So a browser client can read the model that answered and what it cost,
    // rather than only the body.
    'access-control-expose-headers': 'x-tiermux-model, x-tiermux-prompt-tokens, ' +
      'x-tiermux-completion-tokens, x-tiermux-cost-usd, x-tiermux-list-cost-usd, x-request-id'
  };
  for (const path of ['/v1/*', '/v1beta/*', '/models', '/embeddings', '/chat/completions',
    '/messages', '/messages/count_tokens', '/responses', '/quota']) {
    app.use(path, async (c, next) => {
      if (c.req.method === 'OPTIONS') return c.body(null, 204, CORS);
      await next();
      // A hosted customer may read its own token counts, never the model, the
      // provider or the cost behind them -- so the exposed names narrow with
      // the same rule the response headers follow.
      const cors = c.get('hostedCustomer')
        ? { ...CORS, 'access-control-expose-headers': 'x-tiermux-prompt-tokens, x-tiermux-completion-tokens, x-tiermux-dedup, x-request-id' }
        : CORS;
      for (const name in cors) c.header(name, cors[name]);
    });
  }

  // A catalog snapshot synced from Settings (stored as the catalog_snapshot
  // setting) replaces the bundled reference in this isolate. Loaded once;
  // the Sync action applies its own result immediately.
  let catalogReady = null;
  const ensureCatalog = (store) => {
    if (!catalogReady) {
      catalogReady = (async () => {
        try {
          const settings = await repo.getSettings(store);
          const raw = settings.catalog_snapshot;
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') applyKnownSnapshot(parsed.providers || parsed);
          }
        } catch { /* the bundled snapshot stands */ }
      })();
    }
    return catalogReady;
  };

  // Account-service token rotation lands here: when a lazy or scheduled
  // refresh rotates a refresh token, the new token set replaces the stored
  // pool entry (and its expiry is stamped for the panel and the refresher).
  // The in-flight request awaits this write -- rotation is rare and one small
  // write beats a locked-out account after a restart.
  setTokenPersister(async (providerId, keyRef, tokenJson, expiresMs, account) => {
    const store = createStore();
    const rows = await repo.listProviderKeys(store);
    const row = rows.find((r) => r.provider_id === providerId);
    if (!row) return;
    // keyRef is the credential's stable row id when the pool carries ids, or
    // its numeric position for a legacy caller. Update that one row in place
    // so the rotated token set keeps the key's id, label and health.
    let at = typeof keyRef === 'string' ? (row.ids || []).indexOf(keyRef) : keyRef | 0;
    if (at < 0 || at >= row.keys.length) return;
    // The token layer hands over the set already serialised (it also lines
    // the cache fingerprint up with exactly this text), so it is stored as-is.
    await repo.updateProviderKey(store, providerId, row.ids[at], {
      secret: tokenJson,
      expires_at: new Date(expiresMs).toISOString(),
      ...(account ? { account: String(account).slice(0, 60) } : {})
    });
  });

  // One store per runtime binding, migrated once per cold start.
  app.use('*', async (c, next) => {
    if (typeof deferTo === 'function') c.set('deferTo', deferTo);
    if (paidAuthorizer) c.set('paidAuthorizer', paidAuthorizer);
    const store = createStore(c.env);
    await migrate(store);
    await warmState(store);
    c.set('store', store);
    await ensureCatalog(store);
    await next();
  });

  /* ================= inference: /v1/* ================= */

  // Best-effort connection-warming probe from Claude Code. Answering it is
  // free; 500-ing on it just fills the log with noise.
  app.on('HEAD', '/api/hello', (c) => c.body(null, 200));
  // The build hash is the answer to "did my update land on this Worker?": it
  // changes with every line of src/ that ships, so a deploy that did not
  // happen is visible here without signing in.
  app.get('/api/hello', (c) => c.json({ ok: true, service: 'tiermux-gateway', version: VERSION, build: BUILD }));

  app.get('/v1/models', async (c) => {
    const store = c.get('store');
    // Discovery is public, on purpose. A picker has to be able to ask what this
    // gateway serves before its owner has a working key -- and a client holding
    // a stale one would otherwise turn every refresh into a 401 and never
    // recover its cache. No credential is read here, so a revoked key cannot
    // make discovery fail and fill Activity with the same refusal forever.
    //
    // Nothing secret is published: with "Own models only" (or the upstream
    // hidden) on, the list is this install's own names -- `auto` and its
    // aliases, never a provider behind them. Inference is unchanged: every
    // /v1/* call still demands a valid key.
    const cfg = await requireConfig(store);
    // The discovery list agrees with the router: a service or model switched
    // off in the panel is not offered here, and neither is an alias whose
    // whole match set is gone — a listed model that always 404s is worse than
    // an absent one.
    const settings = await repo.getSettings(store);
    const routable = routableConfig(cfg, settings);
    const index = buildIndex(routable);
    // Listed in the order `auto` would try them, so a client's model picker
    // shows what this gateway currently believes is the best first: reachable,
    // healthy, free, and observed to answer.
    const providerKeys = await loadKeyPools(store);
    // The same agreement extends to reachability: a provider whose every key
    // is parked (a 402 out-of-credit until reset, a rate-limit back-off) or
    // switched off cannot serve anything it lists, so its models do not belong
    // in a picker — a listed model that always fails is worse than an absent
    // one.
    const servable = { ...index, all: index.all.filter((c) => isReachable(c, providerKeys)) };
    // The gateway's own entries lead — `prism` first, then the installer's
    // aliases — so the top of a client's picker is what this install wants
    // used, not whichever catalog model ranked highest this minute.
    // With the upstream hidden the whole listing is the promise, not just the
    // answer: `owned_by`, a catalog id or a mapped id would each name a
    // provider, and a caller must not learn any of them.
    const hide = settings.hide_upstream === '1';
    // Hosted mode: discovery is the single public model, unconditionally --
    // there is no credential to branch on here, and the operator's catalog is
    // a panel concern, not a customer one.
    const hosted = settings.hosted_mode === '1';
    const data = [];
    // The dynamic entry point under the name a coding agent is configured
    // with: `prism` resolves exactly like bare `auto` (the gateway picks
    // the model and its band per task), so a client that lists it never
    // learns which models served it — with the upstream hidden, the answer
    // itself also comes back under this one name. One beam in, the spectrum
    // out: small, mid and strong underneath. `auto` is no longer advertised:
    // the one name a client is ever told to configure is `prism` (the
    // spelling still resolves for older clients).
    data.push(hosted
      ? { id: 'prism', object: 'model', created: 0, owned_by: 'tiermux-gateway' }
      : { id: 'prism', object: 'model', created: 0, owned_by: 'tiermux-gateway', display_name: 'Prism — dynamic, gateway picks', description: 'One dynamic model: the gateway routes each request to the best model for the task — small for simple work, strongest for hard work.' });
    // No variants are listed, and none resolve: clients send the one name
    // (`prism`) and put their effort in the request's reasoning_effort
    // parameter, which steers the band choice server-side (see inferBand).
    // A `prism:<anything>` spelling is an unknown model like any other.
    // My models are not listed one by one any more: they sit behind prism,
    // grouped by the band tags the operator attached to them (Strong / Mid /
    // Small), and prism reaches them tag-wise. Their names still resolve —
    // a client asking for one by name gets exactly its chain — but the
    // picker offers the one dynamic name, not the wraps behind it.
    // Own models only (Settings → Routing): the picker lists just `prism`
    // and hides the catalog rows beneath it. Only the listing changes; a
    // request naming a hidden catalog model still resolves and serves
    // exactly as before.
    //
    // Hidden: the catalog itself is not listed. Its ids are the upstreams' own
    // spellings (`deepseek-ai/DeepSeek-V4.1-Flash` is how one service writes
    // it), so a list of them is a list of the providers behind the names.
    if (!hosted && settings.own_models_only !== '1' && !hide) {
      for (const c of rankAuto(servable, { providerKeys }, 'balanced', { stable: true })) {
        data.push({
          id: c.model.model_id,
          object: 'model',
          created: 0,
          owned_by: hide ? 'tiermux-gateway' : c.provider.provider_id,
          display_name: c.model.display_name || c.model.model_id,
          // Non-standard, like display_name above: the catalog's quality band, so
          // a picker can group or badge the list instead of showing 400 names in
          // one flat column. `auto:<band>` asks for one of these directly.
          tier: tierOf(c.model),
          // The same weights under every service that carries them. The id above
          // pins the answer to ONE service; asking by this name resolves to every
          // service serving that model, so a dead key or an exhausted quota fails
          // over to another one instead of ending the turn.
          model_key: c.model.key || null,
          // What this model costs and carries, in OpenRouter's shape -- context
          // first, prices as per-token strings, capabilities and modalities the
          // way their /models reports them. A client that already reads
          // OpenRouter (a picker that shows cost, an SDK that filters by
          // context) gets the same answer here instead of a bare id.
          ...catalogFacts(c.model)
        });
      }
    }
    // No Cache-Control: Claude Code's discovery has a 3-second budget and
    // treats any redirect as failure, so this must answer directly and fast.
    //
    // Codex reads a second, richer shape from the same request: its picker
    // wants { models: [...] } with a `slug` and the model metadata it renders,
    // not OpenAI's { data: [...] }. The two live side by side so one list
    // serves both -- an OpenAI SDK reads `data` and ignores `models`, Codex
    // reads `models` and ignores `data`. Without it Codex reports "failed to
    // decode models response", falls back to a stale bundled cache, and asks
    // again forever. See codex-rs/protocol's ModelInfo for the required fields:
    // the Option fields still have to be PRESENT (null), only a missing key is
    // a decode error.
    //
    // One more requirement hides in Codex's custom deserializer: a model with
    // neither a legacy `base_instructions` nor a
    // `model_messages.instructions_template` is rejected outright ("missing
    // both ..."), which is exactly the bare shape above. Codex always asks
    // with `?client_version=` (and a codex user-agent), so only its requests
    // are given the template -- every other client keeps the lean list. The
    // template matters beyond decoding: accepted, it REPLACES the generic
    // prompt Codex falls back to for unknown models, so an empty one would
    // send the upstream model in with no system instructions at all.
    const fromCodex = Boolean(c.req.query('client_version'))
      || /codex/i.test(c.req.header('user-agent') || '');
    const models = data.map((m, i) => {
      const entry = {
        slug: m.id,
        display_name: m.display_name || m.id,
        description: m.description || null,
        supported_reasoning_levels: [],
        // Accepted as an alias of `unified_exec`; Codex uses it to decide how
        // the model's shell tool is wired, not whether the model can answer.
        shell_type: 'shell_command',
        visibility: 'list',
        supported_in_api: true,
        priority: i,
        availability_nux: null,
        upgrade: null,
        support_verbosity: false,
        default_verbosity: null,
        apply_patch_tool_type: null,
        truncation_policy: { mode: 'tokens', limit: 10000 },
        experimental_supported_tools: [],
        // Both are Option<...> without a serde default in the Codex build this
        // serves (0.177.4), so null must still be PRESENT: a missing key is the
        // decode error, not a missing value. Codex reads null as "no override".
        tool_mode: null,
        multi_agent_version: null
      };
      if (m.context_window) entry.context_window = m.context_window;
      if (fromCodex) entry.model_messages = { instructions_template: CODEX_INSTRUCTIONS };
      return entry;
    });
    return c.json({ object: 'list', data, models });
  });

  app.post('/v1/chat/completions', async (c) => {
    const store = c.get('store');
    const apiKey = await authOrThrow(c, store);
    const raw = await c.req.text();
    const body = parseJsonOrThrow(raw);
    assertHostedModel(apiKey, body.model);

    const cached = await dedupLookup(apiKey.id, raw, body.stream);
    if (cached) return c.json(cached.body, cached.status, { 'x-tiermux-dedup': 'hit' });

    // The plan's ceilings, applied to the body before anything is routed: an
    // oversized prompt should cost the caller an answer, not spend an upstream
    // provider's allowance on a request that could never be served. It is also
    // the point at which max_tokens is capped -- a single unbounded request can
    // drain a provider's whole daily allowance.
    const promptTokens = estimatePromptTokens(body);
    applyAccountLimits(apiKey, body, 'openai', promptTokens);

    const { cfg, index, providerKeys, hedge, hide, keyRotation, router } = await context(store);
    const hostedKey = isHostedCustomer(apiKey);
    const shown = shownModel(apiKey, body.model, hide);
    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel: body.model,
        stream: !!body.stream,
        hasToolHistory: hasOpenAIToolHistory(body.messages),
        sessionKey: sessionKey('openai', body, { apiKeyId: apiKey.id }, c.req.raw.headers),
        buildBody: (modelId) => sanitizeOpenAIBody(body, modelId),
        chainOnly: cfg.localNames.has(String(body.model || '').trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: hasImageContent(body.messages),
          wantReasoning: !!(body.reasoning_effort || body.reasoning),
          reasoningEffort: String(body.reasoning_effort || (body.reasoning && body.reasoning.effort) || '').toLowerCase() || null,
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly,
          ...planRouteOpts(apiKey, c, { promptTokens, router })
        }
      });
    } catch (err) {
      // Failures are logged too, or the Activity tab and the failure series in
      // the dashboard chart would only ever show a gateway that never breaks.
      logFailure(c, store, apiKey, body.model, err, { stream: !!body.stream, format: 'openai' });
      throw err;
    }

    if (result.kind === 'stream') {
      // The log row waits for the stream to end, because that is when the
      // upstream reports usage; the row is still stamped with the moment the
      // request began. The usage chunk itself reaches the client only when
      // the client asked for it.
      const finalized = finalizeOpenAIStream(result.body, {
        forwardUsage: wantsStreamUsage(body),
        // The upstream's superset is trimmed to the standard chunk shape before
        // the client sees it (see normalizeChatChunk). Cost stays for the
        // operator and is dropped for a hosted customer.
        normalize: (chunk) => normalizeChatChunk(chunk, { includeCost: !hostedKey }),
        // Every chunk names the model that answered. When this install does not
        // publish which provider serves a name, the name the caller asked for is
        // what it sees here too -- the stream must not disclose it either.
        model: shown ? { from: result.meta.model_id, to: shown } : null,
        onEnd: (u) => {
          settlePaidStream(result, u);
          accountUsage(c, store, apiKey, u);
          logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: 'openai', usage: u });
        }
      });
      // SSE comments are ignored by every conformant parser, so they are the
      // safe shape of keep-alive to inject into a passthrough.
      return sseResponse(withKeepAlive(finalized, () => sseRaw(': keep-alive\n\n')), servedHeaders(result, undefined, hide, hostedKey));
    }

    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: 'openai', usage: result.json.usage });
    // When the caller named a model, echo it back untouched. When they said
    // "auto" or used an alias, the honest answer is which model actually ran --
    // unless this install keeps that to itself, in which case the answer is the
    // name that was asked for, which is the whole point of the name.
    if (shown) result.json.model = shown;
    else if (substituted(result.via)) result.json.model = result.meta.model_id;
    const clean = normalizeChatCompletion(result.json, { includeCost: !hostedKey });
    if (!body.stream) await dedupStore(apiKey.id, raw, 200, clean);
    return c.json(clean, 200, servedHeaders(result, result.json.usage, hide, hostedKey));
  });

  // Claude Code posts to `/v1/messages?beta=true`, so this must match on the
  // path with the query string ignored -- which is what Hono does, but it is
  // the single most common way to get a 404 on every real Claude Code request.
  app.post('/v1/messages', async (c) => {
    const store = c.get('store');
    const apiKey = await authOrThrow(c, store);
    const raw = await c.req.text();
    const body = parseJsonOrThrow(raw);
    assertHostedModel(apiKey, body.model);

    const cached = await dedupLookup(apiKey.id, raw, body.stream);
    if (cached) return c.json(cached.body, cached.status, { 'x-tiermux-dedup': 'hit' });

    const promptTokens = estimateTokens(body);
    applyAccountLimits(apiKey, body, 'anthropic', promptTokens);

    const { cfg, index, providerKeys, hedge, hide, keyRotation, router } = await context(store);
    const hostedKey = isHostedCustomer(apiKey);
    const shown = shownModel(apiKey, body.model, hide);

    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel: body.model,
        stream: !!body.stream,
        hasToolHistory: hasAnthropicToolHistory(body.messages),
        sessionKey: sessionKey('anthropic', body, { apiKeyId: apiKey.id }, c.req.raw.headers),
        buildBody: (modelId) => anthropic.toOpenAIRequest(body, modelId),
        // A native Anthropic upstream (provider.api === 'anthropic') is served
        // from the caller's own body with only the model rewritten: thinking
        // blocks and their signatures, cache_control markers and beta fields
        // reach the upstream exactly as the client sent them. On every other
        // provider this is ignored and buildBody is used.
        nativeBody: (modelId) => nativeAnthropicBody(body, modelId),
        nativeHeaders: {
          'anthropic-version': c.req.header('anthropic-version') || null,
          'anthropic-beta': c.req.header('anthropic-beta') || null
        },
        chainOnly: cfg.localNames.has(String(body.model || '').trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: hasAnthropicImage(body.messages),
          // Only an explicit thinking budget counts. Claude Code sends
          // `thinking: {type: "adaptive"}` on every request, which is a
          // capability hint, not a wish for a slower model.
          wantReasoning: !!(body.thinking && body.thinking.type === 'enabled'),
          reasoningEffort: (body.thinking && body.thinking.type === 'enabled') ? 'high' : null,
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly,
          ...planRouteOpts(apiKey, c, { promptTokens, router })
        }
      });
    } catch (err) {
      logFailure(c, store, apiKey, body.model, err, { stream: !!body.stream, format: 'anthropic' });
      throw asAnthropicError(err);
    }

    if (result.kind === 'stream') {
      if (result.native === 'anthropic') {
        // The upstream spoke Anthropic natively and the answer is relayed as
        // received -- same protocol out as in, thinking blocks included. The
        // tap reads the frames in passing for the usage row and, when this
        // install hides the upstream, rewrites the one model announcement.
        const relayed = anthropicUp.tapAnthropicStream(result.body, {
          model: shown || (substituted(result.via) ? result.meta.model_id : body.model),
          onUsage: (u) => {
            accountUsage(c, store, apiKey, { prompt_tokens: u.input_tokens, completion_tokens: u.output_tokens });
          },
          onEnd: (u) => { settlePaidStream(result, u); logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: 'anthropic', usage: u }); }
        });
        // A real `ping` event, injected only BETWEEN frames -- the tap above
        // emits whole frames, so the injection cannot land inside one.
        return sseResponse(withKeepAlive(relayed, () => sseFrame('ping', { type: 'ping' })), servedHeaders(result, undefined, hide, hostedKey));
      }
      const translated = translateToAnthropicStream(result.body, {
        // The model the stream announces must be the one that actually ran.
        // Saying "auto" in message_start while the response header names a real
        // model leaves the two disagreeing, and only the header is right.
        requestedModel: shown || (substituted(result.via) ? result.meta.model_id : body.model),
        onUsage: (u) => {
          // Fired at the end of the stream, after the response has already been
          // handed to the client -- so the counter update never delays a token.
          accountUsage(c, store, apiKey, { prompt_tokens: u.input_tokens, completion_tokens: u.output_tokens });
        },
        onEnd: (u) => { settlePaidStream(result, u); logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: 'anthropic', usage: u }) }
      });
      return sseResponse(translated, servedHeaders(result, undefined, hide, hostedKey));
    }

    const answered = shown || (substituted(result.via) ? result.meta.model_id : body.model);
    if (result.native === 'anthropic') {
      // A native answer is already in the caller's protocol; only the model
      // name is ours to set. Its usage object is Anthropic-shaped, so the
      // counters get it in the OpenAI shape they read.
      const native = result.json;
      const usage = native.usage || {};
      const counted = { prompt_tokens: usage.input_tokens || 0, completion_tokens: usage.output_tokens || 0 };
      native.model = answered;
      accountUsage(c, store, apiKey, counted);
      logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: 'anthropic', usage: counted });
      if (!body.stream) await dedupStore(apiKey.id, raw, 200, native);
      return c.json(native, 200, servedHeaders(result, counted, hide, hostedKey));
    }
    const converted = anthropic.toAnthropicResponse(result.json, answered);
    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: 'anthropic', usage: result.json.usage });
    if (!body.stream) await dedupStore(apiKey.id, raw, 200, converted);
    return c.json(converted, 200, servedHeaders(result, result.json.usage, hide, hostedKey));
  });

  // Optional in the protocol, but serving it stops Claude Code from burning a
  // real inference request just to measure context usage.
  // Embeddings: the most commonly missed endpoint after chat for anything
  // claiming OpenAI compatibility. No streaming, no translation, no `auto`
  // (an embedding space is not interchangeable across models, so the caller
  // must name one); otherwise the same auth, routing and failover as chat.
  app.post('/v1/embeddings', async (c) => {
    const store = c.get('store');
    const apiKey = await authOrThrow(c, store);
    const body = parseJsonOrThrow(await c.req.text());
    if (!body.model) throw new HttpError(400, 'model is required', 'invalid_request');
    if (body.input == null) throw new HttpError(400, 'input is required', 'invalid_request');
    assertHostedModel(apiKey, body.model);
    const { index, providerKeys, hide, keyRotation, router } = await context(store);
    const hostedKey = isHostedCustomer(apiKey);
    const shown = shownModel(apiKey, body.model, hide);

    let resolved;
    try {
      resolved = resolveRoute(index, body.model, { providerKeys, kind: 'embedding', ...planRouteOpts(apiKey, c, { promptTokens: Math.max(1, Math.ceil(JSON.stringify(body.input || '').length / 4)), router }) });
    } catch (err) {
      logFailure(c, store, apiKey, body.model, err, { stream: false, format: 'embeddings' });
      throw err;
    }
    if (resolved.via === 'auto' && !isHostedCustomer(apiKey)) throw new HttpError(400, 'embeddings need a named model: `auto` cannot pick an embedding space for you', 'invalid_request');

    // Anthropic has no embeddings endpoint -- its adapter speaks /v1/messages
    // and nothing else -- so a service of that shape is dropped from the chain
    // rather than spending an attempt on a URL that does not exist. The
    // account services (kiro, qoder) have no embeddings endpoint either.
    const candidates = resolved.candidates.filter((cand) => cand.provider.api !== 'anthropic' && cand.provider.api !== 'kiro' && cand.provider.api !== 'qoder');
    if (!candidates.length) {
      throw new HttpError(404, 'no service carrying "' + body.model + '" offers embeddings — Anthropic- and account-shaped services have no embeddings endpoint', 'model_not_found');
    }

    const attempts = [];
    // Same key-pool failover as execute(): a 429 or 401 on one key queues the
    // same candidate again with the next key before the next provider.
    const queue = candidates.slice(0, 3).map((cand) => ({ cand, hop: 0 }));
    for (let qi = 0; qi < queue.length; qi++) {
      const { cand, hop } = queue[qi];
      const providerId = cand.provider.provider_id;
      const keys = providerKeys.get(providerId) || [];
      if (!keys.length && !cand.provider.keyless) { attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'no provider key configured' }); continue; }
      const picked = pickKey(providerId, keys, clockNow(), keyRotation || 'round_robin', cand.model);
      const keyRef = picked.ref !== undefined ? picked.ref : picked.index;
      if (picked.none) { attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'every key for this service is switched off' }); continue; }
      if (hop > 0 && picked.exhausted) { attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'no other key in the pool is ready' }); continue; }
      if (hop === 0 && !claimAttempt(providerId)) { attempts.push({ provider_id: providerId, model_id: cand.model.model_id, reason: 'circuit half-open, another request is probing' }); continue; }
      const modelId = cand.model.model_id;
      const started = clockNow();
      noteRequest(providerId, modelId);
      let res;
      try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 60000);
        try {
          res = await callUpstream({ baseUrl: cand.provider.base_url, apiKey: picked.value, body: { ...body, model: modelId }, signal: ac.signal, path: '/embeddings' });
        } finally { clearTimeout(timer); }
      } catch (err) {
        recordFailure(providerId, keyRef, 'transport', err.message, { modelId });
        attempts.push({ provider_id: providerId, model_id: modelId, key_index: picked.index, reason: 'transport: ' + err.message, latency_ms: clockNow() - started });
        continue;
      }
      const kind = classify(res.status);
      if (kind === VERDICT.CALLER) {
        const text = await res.text();
        recordFailure(providerId, keyRef, kind, 'HTTP ' + res.status, { modelId });
        throw new UpstreamError(res.status, text, res.headers.get('content-type'));
      }
      if (kind !== VERDICT.OK) {
        recordFailure(providerId, keyRef, kind, 'HTTP ' + res.status, { modelId });
        attempts.push({ provider_id: providerId, model_id: modelId, key_index: picked.index, status: res.status, reason: 'HTTP ' + res.status, latency_ms: clockNow() - started });
        if (nextKeyHop(kind, cand.provider, keys, hop)) queue.splice(qi + 1, 0, { cand, hop: hop + 1 });
        await discardBody(res);
        continue;
      }
      let json;
      try { json = await res.json(); } catch (_) {
        recordFailure(providerId, keyRef, VERDICT.SERVER, 'malformed JSON', { modelId });
        attempts.push({ provider_id: providerId, model_id: modelId, key_index: picked.index, status: 200, reason: 'upstream returned malformed JSON', latency_ms: clockNow() - started });
        continue;
      }
      recordSuccess(providerId, keyRef, { modelId, latencyMs: clockNow() - started });
      const result = { via: resolved.via, meta: { provider_id: providerId, model_id: modelId, key_index: picked.index, attempt: attempts.length + 1, latency_ms: clockNow() - started, status: 200 } };
      if (json && json.usage) accountUsage(c, store, apiKey, { prompt_tokens: json.usage.prompt_tokens, completion_tokens: 0 });
      result.meta.model = cand.model;
      logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: 'embeddings', usage: json && json.usage ? { prompt_tokens: json.usage.prompt_tokens, completion_tokens: 0 } : null });
      if (shown && json) json.model = shown;
      else if (substituted(result.via) && json) json.model = modelId;
      return c.json(json, 200, servedHeaders(result, undefined, hide, hostedKey));
    }
    const err = new AllCandidatesFailedError(attempts);
    logFailure(c, store, apiKey, body.model, err, { stream: false, format: 'embeddings' });
    throw err;
  });

  app.post('/v1/messages/count_tokens', async (c) => {
    const store = c.get('store');
    const apiKey = await authOrThrow(c, store, { quota: false });
    const body = parseJsonOrThrow(await c.req.text());
    assertHostedModel(apiKey, body.model);
    return c.json({ input_tokens: estimateTokens(body) });
  });

  // Where a caller stands, without opening a dashboard and without spending
  // anything: the plan, both budgets, what is used, and when it starts coming
  // back. Every number comes from the same function the 429 comes from.
  app.get('/v1/quota', async (c) => {
    const store = c.get('store');
    const apiKey = await authOrThrow(c, store, { quota: false });
    if (!apiKey.account) {
      return c.json({
        plan: 'operator',
        note: 'this key was issued by the gateway operator and carries no account quota',
        requests: { used: 0, limit: 0 },
        tokens: { used: 0, limit: 0 },
        caps: []
      });
    }
    const q = await accounts.quotaFor(store, apiKey.account.user, apiKey.account.access);
    return c.json({
      plan: q.plan,
      expires_at: q.expires_at,
      window_hours: q.window_hours,
      requests: q.requests,
      tokens: q.tokens,
      // The account's own ceilings over 5h / 24h / 7d / 30d. A window the
      // operator switched off reports enabled:false and limit:0, so a client
      // can draw only the meters that actually gate it.
      caps: q.windows.map((w) => ({
        window: w.short,
        hours: w.hours,
        label: w.label,
        enabled: w.enabled,
        limit: w.limit,
        used: w.used
      })),
      max_input_tokens: q.max_input_tokens,
      max_output_tokens: q.max_output_tokens
    });
  });

  // The Codex surface. Codex CLI dropped `wire_api = "chat"` (openai/codex#7782)
  // and now speaks only the Responses protocol, so without this route a Codex
  // installer gets a 404 on every turn no matter how OpenAI-compatible the rest
  // of the gateway is. The same route serves anything built on the OpenAI
  // Agents SDK, which calls `client.responses.create`.
  //
  // Everything below the translation is shared with the other two surfaces:
  // same auth, same dedup cache, same router, same failover policy. Only the
  // request and response shapes differ.
  app.post('/v1/responses', async (c) => {
    const store = c.get('store');
    const apiKey = await authOrThrow(c, store);
    const raw = await c.req.text();
    const body = parseJsonOrThrow(raw);
    assertHostedModel(apiKey, body.model);

    const cached = await dedupLookup(apiKey.id, raw, body.stream);
    if (cached) return c.json(cached.body, cached.status, { 'x-tiermux-dedup': 'hit' });

    const promptTokens = estimatePromptTokens(body);
    applyAccountLimits(apiKey, body, 'responses', promptTokens);

    const { cfg, index, providerKeys, hedge, hide, keyRotation, router } = await context(store);
    const hostedKey = isHostedCustomer(apiKey);
    const shown = shownModel(apiKey, body.model, hide);
    // Which tools were declared freeform decides how a tool call is shaped on
    // the way back, so it is taken from the request rather than guessed from
    // the answer.
    const freeform = responses.freeformToolNames(body.tools);

    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel: body.model,
        stream: !!body.stream,
        hasToolHistory: responses.hasToolHistory(body.input),
        sessionKey: sessionKey('responses', body, { apiKeyId: apiKey.id }, c.req.raw.headers),
        buildBody: (modelId) => responses.toOpenAIRequest(body, modelId),
        chainOnly: cfg.localNames.has(String(body.model || '').trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: responses.hasImage(body.input),
          wantReasoning: !!(body.reasoning && body.reasoning.effort),
          reasoningEffort: String((body.reasoning && body.reasoning.effort) || '').toLowerCase() || null,
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly,
          ...planRouteOpts(apiKey, c, { promptTokens, router })
        }
      });
    } catch (err) {
      logFailure(c, store, apiKey, body.model, err, { stream: !!body.stream, format: 'responses' });
      throw err;
    }

    // As on the other surfaces: when the caller named a model, echo it back;
    // when the gateway chose one, say which, or the caller can never reproduce
    // the turn.
    const answered = shown || (substituted(result.via) ? result.meta.model_id : body.model);

    if (result.kind === 'stream') {
      return sseResponse(translateToResponsesStream(result.body, {
        req: body,
        model: answered,
        freeform,
        onUsage: (u) => accountUsage(c, store, apiKey, u),
        onEnd: (u) => { settlePaidStream(result, u); logRequest(c, store, apiKey, body.model, result.meta, { stream: true, format: 'responses', usage: u }) }
      }), servedHeaders(result, undefined, hide, hostedKey));
    }

    const converted = responses.toResponsesResponse(result.json, body, answered, freeform);
    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, body.model, result.meta, { stream: false, format: 'responses', usage: result.json.usage });
    if (!body.stream) await dedupStore(apiKey.id, raw, 200, converted);
    return c.json(converted, 200, servedHeaders(result, result.json.usage, hide, hostedKey));
  });

  /* ---------------- Gemini-compatible surface ---------------- */

  // `POST /v1beta/models/<model>:generateContent`, and its `:streamGenerateContent`
  // and `:countTokens` siblings. Gemini clients carry the action in the last
  // path segment, so the model id -- which may itself contain '/' -- is
  // everything before the final colon; a Hono `:param` would split it wrong.
  app.post('/v1beta/models/*', async (c) => {
    const store = c.get('store');
    const rest = c.req.path.slice('/v1beta/models/'.length);
    const colon = rest.lastIndexOf(':');
    if (colon < 1) throw new HttpError(404, 'expected /v1beta/models/<model>:generateContent', 'not_found_error');
    const requestedModel = decodeURIComponent(rest.slice(0, colon));
    const action = rest.slice(colon + 1);

    // Gemini SDKs put the key in `x-goog-api-key` (or `?key=`), not in a bearer
    // header. Both are folded into the one credential path the gateway already
    // has, so quotas, -- disabled accounts and the key pool behave identically.
    const apiKey = await authOrThrow(c, store, {
      raw: geminiAuthorized(c, c.req.raw),
      quota: action !== 'countTokens'
    });
    const body = parseJsonOrThrow(await c.req.text());
    assertHostedModel(apiKey, requestedModel);

    if (action === 'countTokens') {
      return c.json({ totalTokens: estimatePromptTokens({ contents: body.contents, system: body.systemInstruction, tools: body.tools }) });
    }
    if (action !== 'generateContent' && action !== 'streamGenerateContent') {
      throw new HttpError(404, 'unsupported action "' + action + '" — use generateContent or streamGenerateContent', 'not_found_error');
    }

    const promptTokens = estimatePromptTokens({ contents: body.contents, system: body.systemInstruction, tools: body.tools });
    applyAccountLimits(apiKey, body, 'gemini', promptTokens);

    const { cfg, index, providerKeys, hedge, hide, keyRotation, router } = await context(store);
    const wantStream = action === 'streamGenerateContent' || body.stream === true;
    const hostedKey = isHostedCustomer(apiKey);
    const shown = shownModel(apiKey, requestedModel, hide);
    // The upstream flag is not in a Gemini body: whether this is a stream is
    // decided by the action, and the translator below copies `body.stream` onto
    // the OpenAI request it builds.
    body.stream = wantStream;

    let result;
    try {
      result = await execute({
        index,
        providerKeys,
        hedge,
        keyRotation,
        requestedModel,
        stream: wantStream,
        hasToolHistory: gemini.hasToolHistory(body.contents),
        sessionKey: sessionKey('gemini', body, { apiKeyId: apiKey.id }, c.req.raw.headers),
        buildBody: (modelId) => gemini.toOpenAIRequest(body, modelId),
        chainOnly: cfg.localNames.has(String(body.model || '').trim()),
        routeOpts: {
          needTools: Array.isArray(body.tools) && body.tools.length > 0,
          needVision: gemini.hasImage(body.contents),
          wantReasoning: false,
          reasoningEffort: (() => { const b = body.generationConfig && body.generationConfig.thinkingConfig && body.generationConfig.thinkingConfig.thinkingBudget; return b >= 4096 ? 'high' : b > 0 ? 'medium' : null; })(),
          promptTokens,
          fallbackAlias: cfg.fallbackAlias,
          ownOnly: cfg.ownOnly,
          ...planRouteOpts(apiKey, c, { promptTokens, router })
        }
      });
    } catch (err) {
      logFailure(c, store, apiKey, requestedModel, err, { stream: wantStream, format: 'gemini' });
      throw err;
    }

    const answered = shown || (substituted(result.via) ? result.meta.model_id : requestedModel);

    if (result.kind === 'stream') {
      return sseResponse(gemini.translateToGeminiStream(result.body, {
        model: answered,
        onUsage: (u) => accountUsage(c, store, apiKey, u),
        onEnd: (u) => { settlePaidStream(result, u); logRequest(c, store, apiKey, requestedModel, result.meta, { stream: true, format: 'gemini', usage: u }) }
      }), servedHeaders(result, undefined, hide, hostedKey));
    }

    const converted = gemini.toGeminiResponse(result.json, answered);
    accountUsage(c, store, apiKey, result.json.usage);
    logRequest(c, store, apiKey, requestedModel, result.meta, { stream: false, format: 'gemini', usage: result.json.usage });
    return c.json(converted, 200, servedHeaders(result, result.json.usage, hide, hostedKey));
  });

  // The model list in Gemini's shape, so `client.models.list()` works.
  app.get('/v1beta/models', async (c) => {
    const store = c.get('store');
    await authOrThrow(c, store, { quota: false, raw: geminiAuthorized(c, c.req.raw) });
    const settings = await repo.getSettings(store);
    const cfg = await requireConfig(store);
    const routable = routableConfig(cfg, settings);
    const index = buildIndex(routable);
    const providerKeys = await loadKeyPools(store);
    const servable = { ...index, all: index.all.filter((x) => isReachable(x, providerKeys)) };
    const hide = settings.hide_upstream === '1';
    const hosted = settings.hosted_mode === '1';

    const models = [gemini.toGeminiModel({ model_id: 'prism', display_name: 'Prism — dynamic, gateway picks' }, 'Prism — dynamic, gateway picks')];
    // My models sit behind prism by band tag, as in /v1/models: not listed
    // one by one here either. Their names still resolve when asked for.
    // With the upstream hidden, the catalog ids are the providers' own
    // spellings -- the same rule /v1/models follows.
    if (!hosted && !hide) {
      for (const cand of rankAuto(servable, { providerKeys }, 'balanced', { stable: true })) {
        models.push(gemini.toGeminiModel(cand.model, cand.model.display_name));
      }
    }
    return c.json({ models });
  });

  // The OpenAI-compatible ecosystem never agreed on whether `/v1` belongs in
  // the base URL, and Claude Code needs it absent while the OpenAI SDKs need it
  // present. A client configured with the wrong one gets a 404 on every call,
  // and several -- Kilo Code among them -- report any non-200 during setup as
  // "Authentication failed", which sends the installer hunting a key problem
  // that does not exist. Serving both shapes costs nothing and removes the
  // entire class of failure.
  // `/models` is two things at once: the JSON list a client asks for when its
  // base URL has no /v1, and the page a person opens to browse the catalogue.
  // The intent is in the Accept header -- a browser asks for text/html, an SDK
  // or curl never does -- so both work on one path with no configuration.
  app.get('/models', async (c) => {
    if (!/text\/html/i.test(c.req.header('accept') || '')) {
      return app.fetch(rewrite(c.req.raw, '/v1/models'), c.env, execCtx(c));
    }
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    const [settings, cfg, user] = await Promise.all([
      repo.getSettings(store),
      loadConfig(store).catch(() => null),
      accounts.currentUser(store, c.req.raw)
    ]);
    const routable = cfg ? routableConfig(cfg, settings) : { providers: [], aliases: [] };
    const groups = publicModelGroups(routable.providers);
    const hosted = settings.hosted_mode === '1';
    // Never cached: this page changes with one switch in the panel, and a
    // browser's copy would keep selling what the gateway stopped offering.
    c.header('cache-control', 'no-store');
    return c.html(site.modelsPage({
      site: siteInfo(settings, c.req.raw),
      user,
      hosted,
      selling: accessSettings(settings).public_signup === '1',
      aliases: hosted ? [] : (cfg ? mergedAliases(cfg, settings).filter((a) => a.source === 'local') : []),
      groups: hosted ? [] : groups,
      stats: hosted ? { providers: 1, free: 1 } : { providers: routable.providers.length, free: groups.filter((g) => g.free).length },
      ownOnly: hosted || settings.own_models_only === '1' || settings.hide_upstream === '1'
    }));
  });
  app.post('/embeddings', (c) => app.fetch(rewrite(c.req.raw, '/v1/embeddings'), c.env, execCtx(c)));
  app.post('/chat/completions', (c) => app.fetch(rewrite(c.req.raw, '/v1/chat/completions'), c.env, execCtx(c)));
  app.post('/messages', (c) => app.fetch(rewrite(c.req.raw, '/v1/messages'), c.env, execCtx(c)));
  app.post('/messages/count_tokens', (c) => app.fetch(rewrite(c.req.raw, '/v1/messages/count_tokens'), c.env, execCtx(c)));
  app.post('/responses', (c) => app.fetch(rewrite(c.req.raw, '/v1/responses'), c.env, execCtx(c)));
  app.get('/quota', (c) => app.fetch(rewrite(c.req.raw, '/v1/quota'), c.env, execCtx(c)));

  /* ================= public site ================= */

  // The customer-facing half of the gateway. The panel is still the only place
  // an install is administered; these pages are about handing out keys and
  // telling the people who hold them where they stand.

  // Before install there is nothing to sell, and the installer is the only page
  // that does anything.
  app.get('/', async (c) => {
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    const [settings, cfg, user] = await Promise.all([
      repo.getSettings(store),
      loadConfig(store).catch(() => null),
      accounts.currentUser(store, c.req.raw)
    ]);
    return c.html(site.landingPage({
      site: siteInfo(settings, c.req.raw),
      user,
      access: accessSettings(settings),
      stats: catalogStats(cfg, settings)
    }));
  });

  app.get('/pricing', async (c) => {
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    const settings = await repo.getSettings(store);
    const access = accessSettings(settings);
    // No storefront unless the operator is selling: a private gateway has no
    // pricing page, and the URL simply folds back to the landing.
    if (access.public_signup !== '1') return c.redirect('/');
    return c.html(site.pricingPage({
      site: siteInfo(settings, c.req.raw),
      user: await accounts.currentUser(store, c.req.raw),
      access,
      paystackOn: billing.paystackConfigured(access)
    }));
  });

  app.get('/docs', async (c) => {
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    const settings = await repo.getSettings(store);
    return c.html(site.docsPage({
      site: siteInfo(settings, c.req.raw),
      user: await accounts.currentUser(store, c.req.raw),
      access: accessSettings(settings)
    }));
  });

  app.get('/signup', async (c) => {
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    const settings = await repo.getSettings(store);
    const access = accessSettings(settings);
    // Closed gateway: the signup page does not exist. Existing accounts still
    // sign in at /login, and keys come from the operator.
    if (access.public_signup !== '1') return c.redirect('/');
    return c.html(site.signupPage({
      site: siteInfo(settings, c.req.raw),
      user: await accounts.currentUser(store, c.req.raw),
      access: accessSettings(settings),
      error: c.req.query('error') || ''
    }));
  });

  app.post('/signup', async (c) => {
    const store = c.get('store');
    const form = await c.req.parseBody();
    try {
      const out = await accounts.signup(store, {
        email: form.email, password: form.password, name: form.name, ip: clientIp(c.req.raw)
      }, isSecureRequest(c.req));
      c.header('set-cookie', out.cookie);
      // The key itself rides one redirect, so it can be shown once on a page
      // the callers of this branch cannot re-post into.
      c.header('set-cookie', out.flashCookie, { append: true });
      return c.redirect('/account', 303);
    } catch (err) {
      return c.redirect('/signup?error=' + encodeURIComponent(err.message), 303);
    }
  });

  app.get('/login', async (c) => {
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    const settings = await repo.getSettings(store);
    return c.html(site.loginPage({
      site: siteInfo(settings, c.req.raw),
      user: await accounts.currentUser(store, c.req.raw),
      access: accessSettings(settings),
      error: c.req.query('error') || ''
    }));
  });

  app.post('/login', async (c) => {
    const store = c.get('store');
    const form = await c.req.parseBody();
    try {
      const out = await accounts.login(store, form.email, form.password, isSecureRequest(c.req));
      c.header('set-cookie', out.cookie);
      return c.redirect('/account', 303);
    } catch (err) {
      return c.redirect('/login?error=' + encodeURIComponent(err.message), 303);
    }
  });

  app.post('/logout', async (c) => {
    c.header('set-cookie', accounts.clearUserCookie(isSecureRequest(c.req)));
    return c.redirect('/', 303);
  });

  app.get('/account', async (c) => {
    const store = c.get('store');
    const user = await accounts.currentUser(store, c.req.raw);
    if (!user) return c.redirect('/login');
    const settings = await repo.getSettings(store);
    const access = accessSettings(settings);
    const [quota, keys, orders] = await Promise.all([
      accounts.quotaFor(store, user, access),
      repo.listUserKeys(store, user.id),
      repo.listUserOrders(store, user.id)
    ]);
    // The one moment a key exists in readable form is the redirect that follows
    // its creation; the cookie is cleared the moment it is read.
    const flashKey = accounts.readFlash(c.req.raw);
    if (flashKey) c.header('set-cookie', accounts.clearFlashCookie(isSecureRequest(c.req)));
    return c.html(site.accountPage({
      site: siteInfo(settings, c.req.raw),
      user, quota, keys, orders, flashKey,
      access,
      paystackOn: billing.paystackConfigured(access),
      error: c.req.query('error') || ''
    }));
  });

  app.post('/account/keys', async (c) => {
    const store = c.get('store');
    const user = await accounts.currentUser(store, c.req.raw);
    if (!user) return c.redirect('/login');
    const form = await c.req.parseBody();
    try {
      const issued = await accounts.createKey(store, user.id, form.name);
      c.header('set-cookie', accounts.flashCookie(issued.key, isSecureRequest(c.req)));
      bump('keys');
      return c.redirect('/account', 303);
    } catch (err) {
      return c.redirect('/account?error=' + encodeURIComponent(err.message), 303);
    }
  });

  app.post('/account/keys/:id/revoke', async (c) => {
    const store = c.get('store');
    const user = await accounts.currentUser(store, c.req.raw);
    if (!user) return c.redirect('/login');
    try {
      await accounts.revokeKey(store, user.id, c.req.param('id'));
      bump('keys');
    } catch (err) {
      return c.redirect('/account?error=' + encodeURIComponent(err.message), 303);
    }
    return c.redirect('/account', 303);
  });

  // The rest of the key's CRUD, on the one key an account holds.
  //
  // Rename and delete are ordinary account actions; rotate is the one that
  // carries a secret, so it rides the same one-redirect flash cookie the create
  // path uses and the new value is shown exactly once.
  app.post('/account/keys/:id/rename', async (c) => {
    const store = c.get('store');
    const user = await accounts.currentUser(store, c.req.raw);
    if (!user) return c.redirect('/login');
    const form = await c.req.parseBody();
    try {
      await accounts.renameKey(store, user.id, c.req.param('id'), form.name);
      bump('keys');
    } catch (err) {
      return c.redirect('/account?error=' + encodeURIComponent(err.message), 303);
    }
    return c.redirect('/account', 303);
  });

  app.post('/account/keys/:id/rotate', async (c) => {
    const store = c.get('store');
    const user = await accounts.currentUser(store, c.req.raw);
    if (!user) return c.redirect('/login');
    try {
      const issued = await accounts.rotateKey(store, user.id, c.req.param('id'));
      c.header('set-cookie', accounts.flashCookie(issued.key, isSecureRequest(c.req)));
      bump('keys');
      return c.redirect('/account', 303);
    } catch (err) {
      return c.redirect('/account?error=' + encodeURIComponent(err.message), 303);
    }
  });

  app.post('/account/keys/:id/delete', async (c) => {
    const store = c.get('store');
    const user = await accounts.currentUser(store, c.req.raw);
    if (!user) return c.redirect('/login');
    try {
      await accounts.deleteKey(store, user.id, c.req.param('id'));
      bump('keys');
    } catch (err) {
      return c.redirect('/account?error=' + encodeURIComponent(err.message), 303);
    }
    return c.redirect('/account', 303);
  });

  /* ---------------- billing ---------------- */

  app.post('/billing/checkout', async (c) => {
    const store = c.get('store');
    const user = await accounts.currentUser(store, c.req.raw);
    if (!user) return c.redirect('/login');
    const access = accessSettings(await repo.getSettings(store));
    try {
      const out = await billing.startCheckout(store, access, user, requestOrigin(c.req.raw));
      return c.redirect(out.url, 303);
    } catch (err) {
      return c.redirect('/account?error=' + encodeURIComponent(err.message), 303);
    }
  });

  // The browser coming back is not proof of payment -- this verifies the
  // reference with the provider before anything is extended.
  app.get('/billing/callback', async (c) => {
    const store = c.get('store');
    if (!(await accounts.currentUser(store, c.req.raw))) return c.redirect('/login');
    const reference = c.req.query('reference') || c.req.query('trxref') || '';
    if (!reference) return c.redirect('/account?error=' + encodeURIComponent('no payment reference came back'), 303);
    const access = accessSettings(await repo.getSettings(store));
    try {
      await billing.confirmPayment(store, access, reference);
      return c.redirect('/account', 303);
    } catch (err) {
      return c.redirect('/account?error=' + encodeURIComponent(err.message), 303);
    }
  });

  // Signed over the exact bytes received, so the raw body is read here rather
  // than parsed by the framework first.
  app.post('/billing/webhook', async (c) => {
    const store = c.get('store');
    const access = accessSettings(await repo.getSettings(store));
    const raw = await c.req.text();
    try {
      const out = await billing.handleWebhook(store, access, raw, c.req.header('x-paystack-signature') || '');
      bump('users');
      return c.json({ ok: true, ...out });
    } catch (err) {
      return c.json({ ok: false, error: err.message }, err.status || 500);
    }
  });

  /* ================= panel ================= */

  app.get('/panel/install', async (c) => {
    const store = c.get('store');
    if (await isInstalled(store)) return c.redirect('/panel/login');
    return c.html(installPage());
  });

  app.post('/panel/install', async (c) => {
    const store = c.get('store');
    const form = await c.req.parseBody();
    // install() signs the session itself. Following it with login() would
    // re-derive the password hash, and two PBKDF2 derivations in one request
    // exceed the Workers free plan's 10 ms CPU budget.
    const cookie = await install(store, form.username, form.password, isSecureRequest(c.req));
    // No gateway-wide fallback. A mapped name is a promise about which backends
    // stand behind it, and a shipped default that answers unknown names with
    // `auto` breaks that promise quietly (this is a router of names you chose,
    // not a proxy for every model id a client might invent). An operator who
    // wants agents that ask for arbitrary ids to work sets it under Settings.
    await repo.setSetting(store, 'fallback_alias', INSTALL_FALLBACK_ALIAS);
    // A gateway that hands keys to other people is a gateway whose callers
    // should see the name they asked for and nothing about which provider
    // answered it. On by default for a new install; Settings → Routing turns
    // it off for an operator who wants the pair in the response.
    await repo.setSetting(store, 'hide_upstream', '1');
    c.header('set-cookie', cookie);
    return c.redirect('/panel', 303);
  });

  app.get('/panel/login', async (c) => {
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    return c.html(loginPage(c.req.query('error') || '', safeNext(c.req.query('next'))));
  });

  app.post('/panel/login', async (c) => {
    const store = c.get('store');
    const form = await c.req.parseBody();
    const next = safeNext(form.next);
    try {
      c.header('set-cookie', await login(store, form.username, form.password, isSecureRequest(c.req)));
      return c.redirect(next || '/panel', 303);
    } catch (_) {
      return c.redirect('/panel/login?error=1' + (next ? '&next=' + encodeURIComponent(next) : ''), 303);
    }
  });

  app.post('/panel/logout', async (c) => {
    c.header('set-cookie', clearSessionCookie(isSecureRequest(c.req)));
    return c.redirect('/panel/login', 303);
  });

  app.get('/panel', async (c) => {
    const store = c.get('store');
    if (!(await isInstalled(store))) return c.redirect('/panel/install');
    if (!(await currentAdmin(store, c.req.raw))) {
      // Carry the tab (and any other query) across the sign-in, so a bookmarked
      // /panel?tab=models lands there instead of dumping the operator on
      // Overview.
      const url = new URL(c.req.url);
      const next = url.pathname + url.search;
      return c.redirect('/panel/login' + (next && next !== '/panel' ? '?next=' + encodeURIComponent(next) : ''));
    }
    return c.html(dashboardPage());
  });

  // Everything below requires a session.
  app.use('/panel/api/*', async (c, next) => {
    const store = c.get('store');
    const admin = await currentAdmin(store, c.req.raw);
    if (!admin) return c.json({ error: 'not signed in' }, 401);
    c.set('admin', admin);
    await next();
  });

  app.get('/panel/api/state', async (c) => {
    const store = c.get('store');
    const dayAgo = new Date(clockNow() - 24 * 3600000).toISOString();
    const [settings, cfg, keys, providerKeys, stats, usage24h, usagePairs] = await Promise.all([
      repo.getSettings(store),
      loadConfig(store).catch(() => null),
      repo.listApiKeys(store),
      repo.listProviderKeys(store),
      repo.requestStats(store),
      repo.usageSince(store, dayAgo).catch(() => null),
      repo.usageByPair(store, dayAgo).catch(() => [])
    ]);

    // The customer side, read the same way: one list, one usage roll-up and one
    // key count, not one query per row on every poll.
    const [users, usersTotal, usageByUser, keyCounts, creditRows] = await Promise.all([
      repo.listUsers(store).catch(() => []),
      repo.countUsers(store).catch(() => 0),
      repo.accountUsageByUser(store, 24).catch(() => []),
      repo.keyCountsByUser(store).catch(() => []),
      repo.listCredits(store).catch(() => [])
    ]);
    const usageByUserId = new Map(usageByUser.map((r) => [r.user_id, r]));
    const keysByUserId = new Map(keyCounts.map((r) => [r.user_id, r.n]));
    const creditsByUserId = new Map(creditRows.map((r) => [r.user_id, r]));
    const access = accessSettings(settings);

    const configured = new Map(providerKeys.map((p) => [p.provider_id, p]));
    const off = disabledSet(settings);
    const offModels = disabledModelMap(settings);
    const healthById = new Map(stateSnapshot().map((h) => [h.provider_id, h]));
    // Per-service call counts for the overview table, rolled up from the same
    // log rows the charts use rather than a second query.
    const callsById = new Map();
    for (const r of stats) {
      if (!r.provider_id) continue;
      callsById.set(r.provider_id, (callsById.get(r.provider_id) || 0) + 1);
    }
    // A catalog may not have arrived yet; the installer's own services still
    // exist and still serve, so they are listed from an empty catalog too.
    const effective = withCustomProviders(cfg || { providers: [], aliases: [] }, settings);
    const providers = effective.providers.map((p) => {
      const entry = configured.get(p.provider_id);
      const h = healthById.get(p.provider_id);
      const dead = offModels.get(p.provider_id);
      const observed = new Map((h ? h.models : []).map((m) => [m.model_id, m]));
      // Per-service quota spend against the declared per-key rpm/rpd. The
      // counters live on the key rows (the same ones the pool skips a spent
      // credential on); the limit is per key x the pool's size, and a keyless
      // service carries one share.
      const shares = Math.max(1, p.keyless ? 1 : (entry ? entry.keys.length : 0));
      const healthKeys = (h && h.keys) || [];
      const quota = (p.rpm || p.rpd) ? {
        rpm: p.rpm || null, rpd: p.rpd || null, shares,
        minute_used: healthKeys.reduce((n, k) => n + (Number(k.minute_count) || 0), 0),
        day_used: healthKeys.reduce((n, k) => n + (Number(k.day_count) || 0), 0),
        minute_limit: p.rpm ? p.rpm * shares : null,
        day_limit: p.rpd ? p.rpd * shares : null
      } : null;
      return {
        provider_id: p.provider_id,
        display_name: p.display_name || p.provider_id,
        base_url: p.base_url,
        keyless: !!p.keyless,
        // The wire shape, so the panel can treat account services (kiro,
        // qoder) differently: no Refresh button, account chips on keys.
        api: p.api || 'openai',
        // Added by the installer under Services rather than carried by the
        // catalog; the panel offers edit and remove for these only.
        custom: !!p.custom,
        custom_tier: p.custom ? (p.tier || 'mid') : null,
        enabled: !off.has(p.provider_id),
        calls: callsById.get(p.provider_id) || 0,
        circuit: h ? h.circuit : null,
        cooldown_until: h ? h.cooldown_until : null,
        last_error: h ? h.last_error : null,
        model_count: p.models.length,
        free_count: p.models.filter((m) => isFreeModel(m)).length,
        // The service's declared per-key ceiling, in the catalog's shape. The
        // panel shows it so "why did this backend stop taking turns" has an
        // answer before a 429 reaches a caller.
        rpm: p.rpm || null, rpd: p.rpd || null,
        quota,
        // Model list is what the Models page renders; kept lean deliberately.
        // `enabled` is the panel's own switch, not catalog truth — model_count
        // and free_count above still count what the catalog carries.
        models: p.models.map((m) => ({
          model_id: m.model_id,
          // The router's normalized identity: the panel groups a chain's
          // chips by it, so differently-spelled copies of one model read as one.
          key: m.key || normalizeModelKey(m.model_id),
          enabled: !dead || !dead.has(m.model_id),
          display_name: m.display_name || m.model_id,
          // The catalog's quality band, so the Models page reads the same way
          // the router does -- the operator sees WHY auto prefers a row.
          tier: tierOf(m),
          // Added or edited here rather than carried by the seed: the row is
          // editable from the panel.
          custom: !!m.custom,
          // Chosen here by one of your own models and carried by nothing else:
          // the row exists because a chain names it, so unticking it last is
          // also what retires it (see the Models tab).
          owned: !!m.owned,
          free: !!m.free, tools: !!m.tools, vision: !!m.vision, reasoning: !!m.reasoning,
          // Why a model is treated as free or paid, and where its band came
          // from, so the Models page can show the evidence rather than a flag.
          free_source: freeSourceOf(m), band_source: m.band_source || m.tier_source || null,
          context_window: m.context_window || 0,
          input_price: m.input_price || 0, output_price: m.output_price || 0,
          recommended: !!m.recommended,
          rpm: m.rpm || null, rpd: m.rpd || null,
          // What this install has seen of the pair: null until observed.
          observed: observed.get(m.model_id) || null
        })),
        // Masked, always — the full value never leaves storage after entry.
        // One object per key, so the panel can name the account, show which one
        // is only parked versus switched off, and offer the switch back.
        keys: keyChips(entry, h),
        key_count: entry ? entry.keys.length : 0
      };
    });

    return c.json({
      version: VERSION,
      admin: c.get('admin'),
      settings: {
        fallback_alias: settings.fallback_alias || '',
        hedge_after_ms: settings.hedge_after_ms || '',
        key_rotation: ['least_used', 'shuffle'].includes(settings.key_rotation) ? settings.key_rotation : 'round_robin',
        own_models_only: settings.own_models_only === '1',
        prism_own_only: settings.prism_own_only === '1',
        // A caller sees the name it asked for and nothing about the provider
        // behind it (see servedHeaders).
        hide_upstream: settings.hide_upstream === '1'
      },
      router: (() => {
        const saved = parseRouterConfig(settings.router);
        const cfg = saved || DEFAULT_ROUTER;
        return {
          saved: !!saved,
          config: cfg,
          weights: policyWeights(cfg.policies),
          policies: ROUTER_POLICY_IDS.map((id) => ({ id, ...ROUTER_POLICY_INFO[id], on: cfg.policies.includes(id) })),
          selectors: SELECTORS,
          fallbacks: FALLBACKS
        };
      })(),
      catalog: {
        url: settings.catalog_url || DEFAULT_CATALOG_URL,
        synced_at: settings.catalog_synced_at || null,
        source: settings.catalog_snapshot ? 'synced' : 'bundled',
        auto_sync_hours: String(settings.catalog_auto_sync_hours || '6').trim().toLowerCase(),
        last_auto_sync: settings.catalog_last_auto_sync || null,
        auto_sync_error: settings.catalog_auto_sync_error || '',
        ...knownCounts()
      },
      config: cfg ? { version: cfg.version, generated_at: cfg.generated_at, fetched_at: cfg.fetched_at, provider_count: cfg.providers.length, model_count: cfg.providers.reduce((n, p) => n + p.models.length, 0), aliases: mergedAliases(cfg, settings) } : null,
      custom_providers: parseCustomProviders(settings).map((p) => ({
        provider_id: p.provider_id, display_name: p.display_name, base_url: p.base_url, keyless: p.keyless, tier: p.tier,
        api: p.api || 'openai',
        rpm: p.rpm || null, rpd: p.rpd || null,
        // Full rows, not bare ids: the Edit form re-saves them on save, so the
        // price and capabilities a listing carried (or the operator edited)
        // survive the round trip instead of falling back to service defaults.
        models: p.models.map((m) => ({
          model_id: m.model_id,
          display_name: m.display_name || m.model_id,
          free: !!m.free, tools: !!m.tools, vision: !!m.vision, reasoning: !!m.reasoning,
          context_window: m.context_window || 0,
          input_price: m.input_price || 0, output_price: m.output_price || 0
        })),
        // Listed by the endpoint but left unticked: the Edit form shows them
        // unticked, so one can be taken back without retyping its id.
        declined: p.declined || [],
        tools: p.models.every((m) => m.tools), vision: p.models.every((m) => m.vision), reasoning: p.models.every((m) => m.reasoning),
        free: p.models.every((m) => m.free), context_window: p.models[0] ? p.models[0].context_window : 0
      })),
      custom_limit: MAX_CUSTOM_PROVIDERS,
      custom_model_limit: MAX_CUSTOM_MODELS,
      // Every row the operator added by hand, so the Models page can offer
      // edit and remove without guessing from the `custom` flag alone.
      custom_models: parseCustomModels(settings).map((m) => ({
        provider_id: m.provider_id, model_id: m.model_id
      })),
      routes: localRoutes(settings),
      // Pairs switched off inside a mapping: remembered so the panel can offer
      // them back in one click, and absent from the chain the router resolves.
      mapping_off: mappingOff(settings),
      route_strategies: ROUTE_STRATEGIES,
      providers,
      api_keys: keys,
      // Accounts, newest first. Bounded at 200 rows: the panel shows the most
      // recent and reports the total, because nobody scrolls ten thousand.
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        // What is actually in effect, not what is stored: a lapsed Pro is Free.
        plan: planOf(u),
        stored_plan: u.plan,
        plan_expires_at: u.plan_expires_at,
        status: u.status,
        created_at: u.created_at,
        last_login_at: u.last_login_at,
        keys: keysByUserId.get(u.id) || 0,
        usage: usageByUserId.get(u.id) || { requests: 0, tokens: 0 },
        credits: (() => {
          const cr = creditsByUserId.get(u.id);
          return { balance: cr ? cr.balance : 0, held: cr ? cr.held : 0, overdraft: cr ? cr.overdraft : 0, available: repo.availableCredits(cr) };
        })()
      })),
      users_total: usersTotal,
      access: accessPayload(access),
      // What band mapping currently produces, for the Models/Settings views.
      bands: await bandRows(store, settings).then(tally).catch(() => null),
      // The live capacity picture: free vs paid per pair, learned limits,
      // resets, the Free reserve and today's paid spend.
      capacity: await capacityReport(store, settings, cfg).catch(() => null),
      site: siteInfo(settings, c.req.raw),
      health: stateSnapshot(),
      metrics: summarize(stats),
      // Tokens and money over the last 24 hours, summed over every row in
      // the window. cost_usd is what the installer's keys were billed at
      // list price; list_usd is the same tokens priced as if nothing had
      // been free. The gap is what the free tier saved.
      usage_24h: usage24h,
      usage_pairs_24h: usagePairs,
      // What the public storefront advertises right now -- the same numbers
      // the landing and /models render, counted from the routable catalog
      // with switched-off services and keyless-only rows excluded. The
      // Overview shows it so the operator sees the site the way a visitor
      // does, live.
      storefront: catalogStats(cfg, settings),
      // Surfaced so Settings can state the actual behaviour instead of the
      // panel and the code drifting into disagreeing about it.
      behavior: {
        max_attempts: MAX_ATTEMPTS,
        max_attempts_auto: MAX_ATTEMPTS_AUTO,
        chain_deadline_seconds: chainDeadlineMs(true) / 1000,
        chain_deadline_non_stream_seconds: chainDeadlineMs(false) / 1000,
        fail_threshold: FAIL_THRESHOLD,
        circuit_open_seconds: OPEN_MS / 1000,
        circuit_open_max_seconds: OPEN_MAX_MS / 1000,
        probe_seconds: PROBE_MS / 1000,
        model_open_seconds: MODEL_OPEN_MS / 1000,
        model_open_max_seconds: MODEL_OPEN_MAX_MS / 1000,
        sidelined_rechecks_per_run: SIDELINED_RECHECKS_PER_RUN,
        tool_demotion_seconds: TOOL_DEMOTION_MS / 1000,
        key_cooldown_seconds: KEY_COOLDOWN_MS / 1000,
        bad_key_park_seconds: BAD_KEY_COOLDOWN_MS / 1000,
        bad_key_disable_after: BAD_KEY_DISABLE_AFTER,
        bad_key_recheck_hours: RECHECK_BACKOFF_MS.map((ms) => ms / 3600000),
        hedge_default_ms: HEDGE_DEFAULT_MS,
        hedge_min_ms: HEDGE_MIN_MS,
        hedge_max_ms: HEDGE_MAX_MS,
        hedge_factor: HEDGE_FACTOR,
        hedge_after_ms: settings.hedge_after_ms || '',
        hedge_budget_ratio: HEDGE_BUDGET_RATIO,
        hedge_budget_floor: HEDGE_BUDGET_FLOOR,
        hedge_min_headroom: HEDGE_MIN_HEADROOM,
        hot_cache_seconds: HOT_TTL_MS / 1000,
        dedup_ttl_seconds: 8,
        state_flush_seconds: STATE_FLUSH_MS / 1000
      }
    });
  });

  // Try a real request from the panel.
  //
  // The same resolve-and-execute path a client takes -- same router, same key
  // pool, same circuit breakers, same failover -- so what this shows is what a
  // caller gets. It is the only way to answer the one question an operator has
  // after pasting a key: does this actually work, and which provider answered?
  //
  // The session is the credential (no API key needed) and nothing is metered:
  // this is the operator's own traffic, and a test that spends a customer's
  // budget is a test nobody runs twice.
  // The Playground is a chat, not a single turn: `messages` is the running
  // conversation ([{role, content}]) and `prompt` stays accepted as the last
  // user turn alone, which is what an older panel sends. Either way the whole
  // thread goes upstream, because a model that cannot see the earlier turns is
  // not the model a client gets.
  app.post('/panel/api/playground', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const history = [];
    if (Array.isArray(body.messages)) {
      for (const m of body.messages.slice(-40)) {
        const role = m && m.role === 'assistant' ? 'assistant' : m && m.role === 'system' ? 'system' : 'user';
        const content = String((m && m.content) || '').slice(0, 16000);
        if (content.trim()) history.push({ role, content });
      }
    }
    const prompt = String(body.prompt || '').slice(0, 8000).trim();
    if (!history.length && !prompt) return c.json({ error: 'type something to send' }, 400);
    if (!history.length && prompt) history.push({ role: 'user', content: prompt });
    const model = String(body.model || 'auto').trim() || 'auto';
    const maxTokens = Math.min(4096, Math.max(16, Math.round(Number(body.max_tokens) || 1024)));
    // Sampling knobs a chat UI exposes. Out of range is clamped rather than
    // refused: a slider cannot ask for something illegal.
    const temperature = body.temperature === undefined || body.temperature === null || body.temperature === ''
      ? null : Math.min(2, Math.max(0, Number(body.temperature)));
    const reasoningEffort = ['low', 'medium', 'high'].includes(String(body.reasoning_effort || '')) ? String(body.reasoning_effort) : null;
    const ctx = await context(store);
    const started = clockNow();
    const runPlayground = (stream) => execute({
      index: ctx.index,
      providerKeys: ctx.providerKeys,
      hedge: ctx.hedge,
      keyRotation: ctx.keyRotation,
      requestedModel: model,
      stream,
      hasToolHistory: false,
      // No session affinity: a test must not pin an agent's next turn.
      sessionKey: null,
      buildBody: (modelId) => sanitizeOpenAIBody({
        model: modelId,
        messages: history,
        max_tokens: maxTokens,
        // The executor streams only when the body says so: without this the
        // upstream answers one JSON blob, which the stream path rightly
        // reads as silence and fails over.
        ...(stream ? { stream: true } : {}),
        ...(temperature === null ? {} : { temperature }),
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {})
      }, modelId),
      chainOnly: ctx.cfg.localNames.has(model),
      routeOpts: {
        needTools: false, needVision: false, wantReasoning: false,
        reasoningEffort,
        router: ctx.router,
        // Estimated like the API surfaces, so a Playground test of bare
        // `auto` earns the same band a real request of this size would.
        promptTokens: estimatePromptTokens({ messages: history }), fallbackAlias: ctx.cfg.fallbackAlias, ownOnly: ctx.cfg.ownOnly
      }
    });
    // A Playground test is a real request through the router, and the only
    // place an operator can watch a route work before a client uses it. It
    // belongs in Activity with the API calls -- marked as the panel's own, so
    // "who spent this" never reads as a customer key. USAGE arrives only on a
    // non-streaming answer; a streamed test is logged with its timing and no
    // token counts rather than pretending it was free.
    const logPlayground = (status, meta, usage, err, streamed) => {
      const attempts = (err && err.attempts) || [];
      const last = attempts[attempts.length - 1] || {};
      const m = meta || {};
      const priced = usage ? priceUsage(usage, m.model) : null;
      defer(c, trimAfter(store, repo.insertRequestLog(store, {
        ts: m.started_at || new Date().toISOString(),
        api_key_id: null,
        requested_model: model,
        provider_id: m.provider_id || last.provider_id || null,
        model_id: m.model_id || last.model_id || null,
        key_index: m.key_index != null ? m.key_index : last.key_index,
        attempt: m.attempt || attempts.length || 1,
        status,
        latency_ms: m.latency_ms != null ? m.latency_ms : last.latency_ms,
        stream: streamed ? 1 : 0,
        format: 'playground',
        profile: m.profile || null,
        prompt_tokens: priced ? priced.prompt_tokens : null,
        completion_tokens: priced ? priced.completion_tokens : null,
        cost_usd: priced ? priced.cost_usd : null,
        list_usd: priced ? priced.list_usd : null,
        fallback_reason: err ? (last.reason || err.message || null) : null,
        error_code: (err && err.code) || null,
        client: clientOf(c)
      })));
    };
    // The Playground streams when the provider behind the name can stream:
    // tokens paint as they arrive instead of one long wait for a whole
    // generation. A provider that cannot stream fails that attempt like any
    // other, and the test falls back to one plain non-streaming call -- the
    // answer is slower then, but it is still the answer. The first chunk is
    // our own meta event, so the bubble can name its provider while it types.
    let result = null;
    try { result = await runPlayground(true); } catch (_) { result = null; }
    if (!result) {
      try { result = await runPlayground(false); }
      catch (err) {
        logPlayground(err.status || 502, null, null, err);
        return c.json({
          ok: false,
          requested: model,
          error: err.message,
          attempts: (err.attempts || []).map((a) => ({
            provider: a.provider_id, model: a.model_id,
            reason: a.reason || '', status: a.status || null
          }))
        });
      }
    }
    if (result.kind === 'stream') {
      const meta = result.meta || {};
      logPlayground(200, meta, null, null, true);
      const finalized = finalizeOpenAIStream(result.body, { forwardUsage: true, model: null, onEnd: () => {} });
      const metaEvent = new TextEncoder().encode('data: ' + JSON.stringify({
        playground: {
          requested: model, model: meta.model_id || null, provider: meta.provider_id || null,
          attempt: meta.attempt || 1, tier: meta.tier || null, profile: meta.profile || null,
          // Time to first token for this attempt — for a stream, `latency_ms`
          // is measured when the first meaningful byte arrives.
          ttft_ms: meta.latency_ms != null ? meta.latency_ms : null,
          // Every service that was tried before this one answered, so the
          // panel can show the failover chain on a success too, not only
          // when the whole request fails.
          attempts: (meta.attempts || []).map((a) => ({
            provider: a.provider_id, model: a.model_id,
            reason: a.reason || '', status: a.status || null, ms: a.latency_ms || null
          }))
        }
      }) + '\n\n');
      const withMeta = new TransformStream({
        start(controller) { controller.enqueue(metaEvent); },
        transform(chunk, controller) { controller.enqueue(chunk); }
      });
      return sseResponse(withKeepAlive(finalized.pipeThrough(withMeta), () => sseRaw(': keep-alive\n\n')), { 'content-type': 'text/event-stream' });
    }
    try {
      const choice = ((result.json || {}).choices || [])[0] || {};
      const message = choice.message || {};
      let text = message.content;
      if (Array.isArray(text)) text = text.map((p) => (typeof p === 'string' ? p : (p && p.text) || '')).join('');
      // Thinking arrives as its own field (reasoning_content on OpenAI-shaped
      // upstreams, a thinking part on content-array ones). The Playground
      // shows it separately, so a reasoning model does not look silent.
      let reasoning = message.reasoning_content || message.reasoning || '';
      if (!reasoning && Array.isArray(message.content)) {
        reasoning = message.content.filter((part) => part && (part.type === 'thinking' || part.type === 'reasoning'))
          .map((part) => part.thinking || part.reasoning || part.text || '').join('');
      }
      const meta = result.meta || {};
      logPlayground(200, meta, (result.json && result.json.usage) || null, null);
      return c.json({
        ok: true,
        requested: model,
        model: meta.model_id || null,
        provider: meta.provider_id || null,
        tier: meta.tier || null,
        ms: clockNow() - started,
        // Time to first token is not measurable on a non-streaming call; the
        // whole first-byte wait is all we can report, so say so honestly.
        ttft_ms: null,
        profile: meta.profile || null,
        // 1 means the first provider answered, 2 that one had to fail first.
        attempt: meta.attempt || 1,
        attempts: (meta.attempts || []).map((a) => ({
          provider: a.provider_id, model: a.model_id,
          reason: a.reason || '', status: a.status || null, ms: a.latency_ms || null
        })),
        usage: (result.json && result.json.usage) || null,
        text: String(text == null ? '' : text),
        ...(reasoning ? { reasoning: String(reasoning) } : {})
      });
    } catch (err) {
      logPlayground(err.status || 502, null, null, err);
      return c.json({
        ok: false,
        requested: model,
        error: err.message,
        // Every service that was tried, and why it did not answer: this is what
        // turns "it does not work" into "add a key for ChatAnywhere".
        attempts: (err.attempts || []).map((a) => ({
          provider: a.provider_id, model: a.model_id,
          reason: a.reason || '', status: a.status || null
        }))
      });
    }
  });

  app.post('/panel/api/settings', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    // The catalog reference URL (Settings → General → Catalog). Blank resets
    // it to the TierMux catalog; the fetch itself happens only on Sync.
    if (body.catalog_url !== undefined) {
      const v = String(body.catalog_url || '').trim();
      if (!v) {
        await repo.setSetting(store, 'catalog_url', DEFAULT_CATALOG_URL);
      } else {
        let u = null;
        try { u = new URL(v); } catch { /* refused below */ }
        if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:')) {
          return c.json({ error: 'catalog_url must be a valid http(s) URL (blank resets it to the TierMux catalog)' }, 400);
        }
        await repo.setSetting(store, 'catalog_url', u.href);
      }
    }
    // How often the scheduler re-fetches that URL. Blank and 'off' both mean
    // manual-only; the five-minute cron still ticks, it just does no fetch.
    if (body.catalog_auto_sync_hours !== undefined) {
      const v = String(body.catalog_auto_sync_hours == null ? '' : body.catalog_auto_sync_hours).trim().toLowerCase();
      if (v && v !== 'off' && CATALOG_AUTO_INTERVALS_H.indexOf(v) === -1) {
        return c.json({ error: 'catalog_auto_sync_hours must be off, 6, 12 or 24' }, 400);
      }
      await repo.setSetting(store, 'catalog_auto_sync_hours', v || 'off');
    }
    if (typeof body.fallback_alias === 'string') {
      await repo.setSetting(store, 'fallback_alias', body.fallback_alias.trim());
    }
    // Hedging threshold: '' (adaptive), '0' (off), or a number of ms.
    if (body.hedge_after_ms !== undefined) {
      const v = String(body.hedge_after_ms == null ? '' : body.hedge_after_ms).trim().toLowerCase();
      const num = Number(v);
      if (v !== '' && v !== '0' && v !== 'off' && !(Number.isFinite(num) && num >= 250 && num <= 60000)) {
        return c.json({ error: 'hedge_after_ms must be empty (adaptive), 0 (off), or 250–60000 milliseconds' }, 400);
      }
      await repo.setSetting(store, 'hedge_after_ms', v === 'off' ? '0' : v);
    }
    // Model discovery mode: '1' makes /v1/models list only auto and this
    // install's aliases — the operator's own names — hiding the catalog rows.
    if (body.own_models_only !== undefined) {
      await repo.setSetting(store, 'own_models_only',
        (body.own_models_only === '1' || body.own_models_only === true) ? '1' : '0');
    }
    // Prism scope: '1' removes the catalog safety net from prism — every
    // prism request resolves through the My models band tags only, and a
    // band whose tagged models cannot answer 404s instead of falling back.
    if (body.prism_own_only !== undefined) {
      await repo.setSetting(store, 'prism_own_only',
        (body.prism_own_only === '1' || body.prism_own_only === true) ? '1' : '0');
    }
    // Key-pool rotation: round_robin (the pointer's order) or least_used (the
    // credential with the smallest share of its day goes first).
    if (body.key_rotation !== undefined) {
      await repo.setSetting(store, 'key_rotation',
        ['least_used', 'shuffle'].includes(body.key_rotation) ? body.key_rotation : 'round_robin');
    }
    // Keep the upstream to ourselves. On by default for a new install; a
    // deployment whose only caller is its owner can turn it off and read the
    // provider straight from the response.
    if (body.hide_upstream !== undefined) {
      await repo.setSetting(store, 'hide_upstream',
        (body.hide_upstream === '1' || body.hide_upstream === true) ? '1' : '0');
    }
    // Access and billing. Stored as typed: the parsers in plans.js are what
    // decide the bounds, so a bad number becomes the default rather than a
    // setting the quota engine has to defend itself against.
    for (const key of ['site_name', 'free_requests_per_day', 'free_tokens_per_day', 'burst_rpm',
      'max_input_tokens', 'max_output_tokens', 'keys_per_account', 'pro_price_minor',
      'pro_currency', 'pro_days', 'pro_tokens', 'signups_per_hour',
      'free_bands', 'pro_bands', 'free_pool_reserve_pct', 'paid_daily_usd_cap',
      'band_rules', 'quality_map', 'credit_rates', 'pro_included_credits', 'free_trial_credits',
      // The account cap windows. Each is a ceiling (cap_<window>_tokens) and a
      // switch (cap_<window>_on); switched off, the window is lifted entirely.
      'cap_h5_tokens', 'cap_daily_tokens', 'cap_weekly_tokens', 'cap_monthly_tokens']) {
      if (body[key] === undefined) continue;
      await repo.setSetting(store, key, String(body[key]).trim());
    }
    for (const key of ['hosted_mode', 'public_model_aliases', 'free_first', 'hedge_to_paid',
      'cap_h5_on', 'cap_daily_on', 'cap_weekly_on', 'cap_monthly_on']) {
      if (body[key] === undefined) continue;
      await repo.setSetting(store, key, (body[key] === '1' || body[key] === true) ? '1' : '0');
    }
    if (body.public_signup !== undefined) {
      await repo.setSetting(store, 'public_signup',
        (body.public_signup === '1' || body.public_signup === true) ? '1' : '0');
    }
    // Write-only: the panel never receives it back, and an empty field means
    // "leave it alone" rather than "delete the payment configuration".
    if (typeof body.paystack_secret === 'string' && body.paystack_secret.trim()) {
      await repo.setSetting(store, 'paystack_secret', body.paystack_secret.trim());
    }
    if (body.clear_paystack === true) await repo.setSetting(store, 'paystack_secret', '');
    return c.json({ ok: true });
  });

  // One deliberate step for a fresh hosted deployment: turn on the three
  // switches that make this install present itself as a hosted service. Never
  // automatic -- an existing install keeps its values until the operator asks.
  app.post('/panel/api/hosted/setup', async (c) => {
    const store = c.get('store');
    await repo.setSetting(store, 'hosted_mode', '1');
    await repo.setSetting(store, 'public_signup', '1');
    await repo.setSetting(store, 'hide_upstream', '1');
    bump('settings');
    return c.json({ ok: true, hosted_mode: '1', public_signup: '1', hide_upstream: '1' });
  });

  // The effective catalog as band rows: every (provider, model) with the band
  // routing will use and where it came from. Draft rules may be previewed
  // without saving.
  async function bandRows(store, settings, draftRules) {
    const cfg = await requireConfig(store);
    const s = draftRules === undefined ? settings : { ...settings, band_rules: JSON.stringify(draftRules) };
    const effective = withCustomProviders(cfg, s);
    const rules = parseBandRules(s.band_rules);
    const quality = parseQualityMap(s.quality_map);
    const rows = [];
    for (const p of effective.providers) {
      for (const m of p.models) {
        const { band, source } = effectiveBand(m, p, rules, quality);
        rows.push({ provider_id: p.provider_id, model_id: m.model_id, key: m.key, band, source, free: !!m.free });
      }
    }
    return rows;
  }

  function tally(rows) {
    const counts = {};
    const sources = {};
    const samples = {};
    for (const r of rows) {
      counts[r.band] = (counts[r.band] || 0) + 1;
      sources[r.source] = (sources[r.source] || 0) + 1;
      const s = samples[r.band] || (samples[r.band] = []);
      if (s.length < 5) s.push(r.provider_id + '/' + r.model_id);
    }
    return { models: rows.length, providers: new Set(rows.map((r) => r.provider_id)).size, counts, sources, samples };
  }

  // What the operator can see of the whole pool at a glance: per pair, is it
  // free or paid (and why), how much headroom, what was learned vs declared,
  // when it resets, and what it served today. Every number is metadata -- the
  // request log's counts and the in-memory state, never a prompt.
  async function capacityReport(store, settings, cfg) {
    const access = accessSettings(settings);
    const nowMs = clockNow();
    const day = new Date(nowMs).toISOString().slice(0, 10);
    const dayStart = new Date(nowMs);
    dayStart.setUTCHours(0, 0, 0, 0);
    const [logs, pools, paid] = await Promise.all([
      repo.capacitySince(store, dayStart.toISOString()).catch(() => []),
      repo.listProviderKeys(store).catch(() => []),
      repo.getPaidSpend(store, day).catch(() => null)
    ]);
    const byPair = new Map(logs.map((r) => [r.provider_id + '|' + r.model_id, r]));
    const keyCount = new Map(pools.map((r) => [r.provider_id, (r.keys || []).length]));
    const health = new Map(stateSnapshot().map((h) => [h.provider_id, h]));
    const effective = withCustomProviders(cfg || { providers: [], aliases: [] }, settings);

    const rows = [];
    for (const p of effective.providers) {
      const h = health.get(p.provider_id);
      const kc = p.keyless ? 1 : Math.max(1, keyCount.get(p.provider_id) || 0);
      for (const m of p.models || []) {
        const pair = h && (h.models || []).find((x) => x.model_id === m.model_id);
        const agg = aggregateLearnedQuota(p.provider_id, m.key || m.model_id, nowMs);
        const log = byPair.get(p.provider_id + '|' + m.model_id) || {};
        const parked = ((h && h.keys) || []).filter((k) => k.cooldown_until && Date.parse(k.cooldown_until) > nowMs).length;
        rows.push({
          provider_id: p.provider_id,
          model_id: m.model_id,
          key: m.key || null,
          band: tierOf(m),
          band_source: m.band_source || m.tier_source || null,
          free: isFreeModel(m),
          free_source: freeSourceOf(m),
          keys: kc,
          headroom: Math.round(quotaHeadroom(p.provider_id, m.model_id, m, kc, nowMs) * 100) / 100,
          learned_limit_requests: agg ? agg.limReq : null,
          learned_remaining_requests: agg ? agg.remReq : null,
          declared_rpm: Number(m.rpm) || 0,
          declared_rpd: Number(m.rpd) || 0,
          reset_at: agg && agg.nextReset ? new Date(agg.nextReset).toISOString() : (pair && pair.cooldown_until) || null,
          success_rate: pair ? pair.success_rate : null,
          ttfb_ms: pair ? pair.latency_ms : null,
          parked_keys: parked,
          requests: log.requests || 0,
          free_requests: log.free_requests || 0,
          paid_requests: log.paid_requests || 0,
          prompt_tokens: log.prompt_tokens || 0,
          completion_tokens: log.completion_tokens || 0,
          cost_usd: log.cost_usd || 0,
          list_usd: log.list_usd || 0,
          savings_usd: Math.max(0, Math.round(((log.list_usd || 0) - (log.cost_usd || 0)) * 1e6) / 1e6),
          rate_limited: log.rate_limited || 0,
          avg_latency_ms: log.avg_latency_ms != null ? Math.round(log.avg_latency_ms) : null
        });
      }
    }

    const freeRows = rows.filter((r) => r.free);
    const estimate = (r) => (r.learned_limit_requests || (r.declared_rpd ? r.declared_rpd * r.keys : 200 * r.keys));
    const capacity = freeRows.reduce((n, r) => n + estimate(r), 0);
    const used = freeRows.reduce((n, r) => n + r.requests, 0);
    const withheld = Math.round(capacity * access.free_pool_reserve_pct / 100);
    const paidRow = paid || { reserved_usd: 0, spent_usd: 0 };
    const cap = Number(access.paid_daily_usd_cap) || 0;

    const alerts = [];
    const emptyBands = ['frontier', 'strong', 'mid', 'small'].filter((b) => !freeRows.some((r) => r.band === b && r.headroom > 0));
    if (emptyBands.length) alerts.push({ kind: 'zero_free_band', bands: emptyBands });
    const unpriced = rows.filter((r) => !r.free && r.free_source === 'paid_unpriced');
    if (unpriced.length) alerts.push({ kind: 'unpriced_paid', models: unpriced.length });
    const parked = rows.reduce((n, r) => n + r.parked_keys, 0);
    if (parked) alerts.push({ kind: 'parked_keys', keys: parked });
    if (!cap) alerts.push({ kind: 'paid_disabled' });
    else if (paidRow.reserved_usd + paidRow.spent_usd >= cap) alerts.push({ kind: 'paid_cap_reached' });
    if (capacity && used >= capacity - withheld) alerts.push({ kind: 'free_reserve_exhausted' });
    if (rows.some((r) => r.learned_limit_requests != null && r.declared_rpd && r.learned_limit_requests !== r.declared_rpd)) alerts.push({ kind: 'learned_mismatch' });

    return {
      rows,
      free_pool: { capacity, used, withheld, reserve_pct: access.free_pool_reserve_pct },
      paid: { day, cap: access.paid_daily_usd_cap, reserved_usd: paidRow.reserved_usd || 0, spent_usd: paidRow.spent_usd || 0 },
      alerts
    };
  }

  // Live preview of a draft rule list: exactly what would be matched, no save.
  app.post('/panel/api/band-rules/preview', async (c) => {
    const store = c.get('store');
    const settings = await repo.getSettings(store);
    const body = await c.req.json().catch(() => ({}));
    const rules = parseBandRules(body.band_rules !== undefined ? body.band_rules : settings.band_rules);
    const rows = await bandRows(store, settings, rules);
    return c.json({ ok: true, ...tally(rows) });
  });

  // Band suggestions for the Models tab. The quality map wins over the name
  // heuristic; nothing is applied here.
  app.post('/panel/api/models/band-suggest', async (c) => {
    const store = c.get('store');
    const settings = await repo.getSettings(store);
    const body = await c.req.json().catch(() => ({}));
    const quality = parseQualityMap(settings.quality_map);
    const q = String(body.q || '').toLowerCase();
    const band = String(body.band || '');
    const limit = Math.min(Math.max(Number(body.limit) || 100, 1), 1000);
    const all = await bandRows(store, settings);
    const rows = all
      .filter((r) => (!q || (r.provider_id + ' ' + r.model_id + ' ' + (r.key || '')).toLowerCase().includes(q)))
      .filter((r) => (!band || r.band === band))
      .slice(0, limit)
      .map((r) => ({ provider_id: r.provider_id, model_id: r.model_id, current: r.band, ...suggestBandFor(r.provider_id, { model_id: r.model_id, key: r.key }, quality) }));
    return c.json({ ok: true, total: all.length, suggestions: rows });
  });

  // Bulk set-band writes a manual override for exactly the selected rows.
  app.post('/panel/api/models/band-bulk', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const band = String(body.band || '').toLowerCase();
    if (TIERS.indexOf(band) === -1 || band === 'unknown') return c.json({ error: 'band must be one of ' + TIERS.filter((t) => t !== 'unknown').join(', ') }, 400);
    const pairs = Array.isArray(body.pairs) ? body.pairs : [];
    if (!pairs.length) return c.json({ error: 'pairs is required' }, 400);

    const settings = await repo.getSettings(store);
    const cfg = await requireConfig(store);
    const effective = withCustomProviders(cfg, settings);
    const known = new Map();
    for (const p of effective.providers) for (const m of p.models) known.set(p.provider_id + '\u0000' + m.model_id, { p, m });

    const list = parseCustomModels(settings);
    let changed = 0;
    for (const pair of pairs) {
      const pid = String(Array.isArray(pair) ? pair[0] : pair && pair.provider_id || '').trim();
      const mid = String(Array.isArray(pair) ? pair[1] : pair && pair.model_id || '').trim();
      const hit = known.get(pid + '\u0000' + mid);
      if (!hit) continue;
      const row = normalizeCustomModel({
        provider_id: pid, model_id: mid, display_name: hit.m.display_name || mid, tier: band,
        free: !!hit.m.free, tools: !!hit.m.tools, vision: !!hit.m.vision, reasoning: !!hit.m.reasoning,
        context_window: hit.m.context_window || 0, input_price: hit.m.input_price || 0,
        output_price: hit.m.output_price || 0, rpm: hit.m.rpm || 0, rpd: hit.m.rpd || 0
      });
      if (!row) continue;
      const at = list.findIndex((m) => m.provider_id === pid && m.model_id === mid);
      if (at === -1) { if (list.length >= MAX_CUSTOM_MODELS) break; list.push(row); }
      else list[at] = row;
      changed++;
    }
    if (changed) {
      await repo.setSetting(store, 'custom_models', JSON.stringify(list));
      bump('models');
    }
    return c.json({ ok: true, changed });
  });

  // This install's own aliases. Add replaces an existing alias of the same
  // name; delete is by name. Validation mirrors localRoutes() so a bad row
  // is refused here rather than silently dropped on read.
  app.post('/panel/api/routes', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    const alias = String(body.alias || '').trim();
    // Normalised on the way in: one comma-separated list, no empty entries,
    // so the stored row reads the same way the router splits it.
    const match = String(body.match || '').split(',').map((x) => x.trim()).filter(Boolean).join(', ');
    const strategy = isOrdered(body.strategy) ? 'ordered' : String(body.strategy || 'round_robin');
    if (!alias) return c.json({ error: 'alias is required' }, 400);
    if (/\s/.test(alias)) return c.json({ error: 'alias must not contain whitespace' }, 400);
    if (!match) return c.json({ error: 'match is required — a model id, service/model, a wildcard like deepseek/*, or a comma-separated chain of them' }, 400);
    if (!ROUTE_STRATEGIES.includes(strategy)) return c.json({ error: 'strategy must be one of ' + ROUTE_STRATEGIES.join(', ') }, 400);
    const settings = await repo.getSettings(store);
    // Answering to the real model ids as well is the default: a caller uses the
    // id it already knows, and that request has to get this chain.
    const ids = (body.ids === '0' || body.ids === false) ? '0' : '1';
    // How much of this name's traffic each backend should take. Default 1 for
    // every pair -- the even spread this gateway has always done -- and an
    // explicit number only where the operator wrote one, so a service the
    // catalog later adds to the same chain joins at the neutral weight.
    const weights = {};
    const rawWeights = body.weights && typeof body.weights === 'object' && !Array.isArray(body.weights) ? body.weights : {};
    for (const [pair, w] of Object.entries(rawWeights)) {
      const key = String(pair || '').trim();
      const n = Math.round(Number(w));
      if (!key || !Number.isFinite(n)) continue;
      weights[key] = Math.max(1, Math.min(20, n));
    }
    const routes = localRoutes(settings).filter((r) => r.alias !== alias);
    // What the operator says the model is. Stored as typed and read back by
    // localRoutes, which is the one place that bounds it.
    routes.push({
      alias, match, strategy, ids: ids === '1', weights,
      // The prism bands this model belongs to, attached in the editor. Empty
      // is a model prism does not reach for on its own — it still answers to
      // its own name.
      bands: normalizeBands(body.bands),
      title: String(body.title || '').trim(),
      desc: String(body.desc || '').trim(),
      context: Math.max(0, Math.round(Number(body.context) || 0)),
      price_in: Math.max(0, Number(body.price_in) || 0),
      price_out: Math.max(0, Number(body.price_out) || 0),
      // What the model supports, as the operator declares it in the mapping
      // form: true/false when stated, null when left to the catalog models
      // in the chain to describe.
      tools: body.tools === true || body.tools === '1' || body.tools === 1 ? true : body.tools === false || body.tools === '0' || body.tools === 0 ? false : null,
      vision: body.vision === true || body.vision === '1' || body.vision === 1 ? true : body.vision === false || body.vision === '0' || body.vision === 0 ? false : null,
      reasoning: body.reasoning === true || body.reasoning === '1' || body.reasoning === 1 ? true : body.reasoning === false || body.reasoning === '0' || body.reasoning === 0 ? false : null
    });
    await repo.setSetting(store, 'routes', JSON.stringify(routes.map((r) => ({
      alias: r.alias, match: r.match, strategy: r.strategy, ids: r.ids ? '1' : '0',
      title: r.title || '', desc: r.desc || '', context: r.context || 0,
      price_in: r.price_in || 0, price_out: r.price_out || 0,
      tools: r.tools === undefined ? null : r.tools,
      vision: r.vision === undefined ? null : r.vision,
      reasoning: r.reasoning === undefined ? null : r.reasoning,
      // Only the pairs the operator gave a number; everything else stays at
      // the even spread it had before weights existed.
      weights: r.weights || {},
      bands: normalizeBands(r.bands)
    }))));
    // Pairs switched off in this mapping. They are kept out of `match` above —
    // so the router never sees them — and remembered here, so switching one
    // back on restores it to the chain instead of making the operator find it
    // again. A pair that is in the chain is never also off.
    const onSet = new Set(match.split(',').map((x) => x.trim()).filter(Boolean));
    const offMap = mappingOff(settings);
    const off = (Array.isArray(body.off) ? body.off : [])
      .map((p) => String(p).trim())
      .filter((p) => p && !onSet.has(p))
      .slice(0, 200);
    if (off.length) offMap[alias] = off;
    else delete offMap[alias];
    // A name that no longer exists must not leave an orphan off list behind.
    for (const name of Object.keys(offMap)) {
      if (!routes.some((r) => r.alias === name)) delete offMap[name];
    }
    await repo.setSetting(store, 'mapping_off', JSON.stringify(offMap));
    bump('catalog');
    return c.json({ ok: true, routes, off });
  });

  app.delete('/panel/api/routes/:alias', async (c) => {
    const store = c.get('store');
    const alias = decodeURIComponent(c.req.param('alias'));
    const settings = await repo.getSettings(store);
    const routes = localRoutes(settings).filter((r) => r.alias !== alias);
    await repo.setSetting(store, 'routes', JSON.stringify(routes.map((r) => ({
      alias: r.alias, match: r.match, strategy: r.strategy, ids: r.ids ? '1' : '0',
      title: r.title || '', desc: r.desc || '', context: r.ctx || r.context || 0,
      price_in: r.price_in || 0, price_out: r.price_out || 0,
      tools: r.tools === undefined ? null : r.tools,
      vision: r.vision === undefined ? null : r.vision,
      reasoning: r.reasoning === undefined ? null : r.reasoning,
      // Only the pairs the operator gave a number; everything else stays at
      // the even spread it had before weights existed.
      weights: r.weights || {},
      bands: normalizeBands(r.bands)
    }))));
    // The name is gone, so its switched-off pairs are too.
    const offMap = mappingOff(settings);
    if (offMap[alias]) { delete offMap[alias]; await repo.setSetting(store, 'mapping_off', JSON.stringify(offMap)); }
    bump('catalog');
    return c.json({ ok: true, routes });
  });

  // "Fetch this model": every pair in the catalog carrying the same model
  // this name's chain already names, in each provider's own spelling,
  // marked on (in the chain), off (switched off here) or new (in the catalog
  // but not yet in the chain). The panel ticks them and saves through the
  // ordinary route save, so an unticked pair keeps its remembered place in
  // the off list instead of vanishing.
  app.post('/panel/api/routes/:alias/fetch-model', async (c) => {
    const store = c.get('store');
    const alias = decodeURIComponent(c.req.param('alias'));
    const settings = await repo.getSettings(store);
    const route = localRoutes(settings).find((r) => r.alias === alias);
    if (!route) return c.json({ error: 'No model of yours named "' + alias + '"' }, 404);
    const onSet = new Set(String(route.match || '').split(',').map((p) => p.trim()).filter(Boolean));
    const offPairs = mappingOff(settings)[alias] || [];
    const offSet = new Set(offPairs);
    const baseIds = modelIdsIn(route.match).concat(offPairs.map((p) => {
      const at = p.indexOf('/');
      return at === -1 ? p : p.slice(at + 1);
    }));
    const matches = sameModelPairsFor(baseIds).map((m) => ({
      ...m,
      state: onSet.has(m.pair) ? 'on' : offSet.has(m.pair) ? 'off' : 'new'
    }));
    return c.json({ ok: true, alias, matches });
  });

  // The installer's own OpenAI-compatible services. Save replaces a service
  // of the same id in full; the key, if one is pasted, joins that service's
  // pool like any other key. Nothing here leaves the deployment.
  app.post('/panel/api/custom-providers', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    let provider;
    try { provider = normalizeCustomProvider(body, true); }
    catch (err) { return c.json({ error: err.message }, 400); }
    const settings = await repo.getSettings(store);
    const existing = parseCustomProviders(settings).filter((p) => p.provider_id !== provider.provider_id);
    if (existing.length >= MAX_CUSTOM_PROVIDERS) return c.json({ error: 'at most ' + MAX_CUSTOM_PROVIDERS + ' custom services' }, 400);
    existing.unshift(provider);
    await repo.setSetting(store, 'custom_providers', JSON.stringify(existing.map(storedCustom)));
    const apiKey = String(body.api_key || '').trim();
    if (apiKey && !provider.keyless) {
      const row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === provider.provider_id);
      const pool = row ? row.keys.map((v, i) => ({ v, ...(row.meta[i] || {}) })) : [];
      if (!pool.some((k) => k.v === apiKey)) pool.push({ v: apiKey, label: String(body.key_label || '').slice(0, 40) });
      await repo.putProviderKeys(store, provider.provider_id, pool);
    }
    bump('catalog'); bump('providers');
    return c.json({ ok: true, provider_id: provider.provider_id, model_count: provider.models.length });
  });

  app.delete('/panel/api/custom-providers/:id', async (c) => {
    const store = c.get('store');
    const id = decodeURIComponent(c.req.param('id'));
    const settings = await repo.getSettings(store);
    const list = parseCustomProviders(settings);
    const kept = list.filter((p) => p.provider_id !== id);
    if (kept.length === list.length) return c.json({ error: 'no custom service named ' + id }, 404);
    await repo.setSetting(store, 'custom_providers', JSON.stringify(kept.map(storedCustom)));
    // Its keys go with it: a credential for an endpoint that no longer exists
    // here has nothing to be used for, and a backup would otherwise carry it.
    await repo.putProviderKeys(store, id, []);
    // Models the operator added to this service go with it: a row for an
    // endpoint that no longer exists here has nothing left to be served from.
    const customModels = parseCustomModels(settings);
    const keptModels = customModels.filter((m) => m.provider_id !== id);
    if (keptModels.length !== customModels.length) {
      await repo.setSetting(store, 'custom_models', JSON.stringify(keptModels));
    }
    const off = disabledSet(settings);
    if (off.delete(id)) await repo.setSetting(store, 'disabled_providers', JSON.stringify([...off]));
    bump('catalog'); bump('providers');
    return c.json({ ok: true });
  });

  // A model added to a service that already exists — a catalog one or the
  // operator's own. Kept apart from the service row so adding one model does
  // not freeze that service's catalog list (see src/custom.js).
  // Two ways in. A form (or an import) says what the model is, and
  // normalizeCustomModel bounds it. A tick in "My models", { pick: true }, only
  // says which listed model it is: the row is built from what the service's
  // own listing already said, so the model is chosen from the provider's list
  // rather than retyped into a second place.
  app.post('/panel/api/models/custom', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const settings = await repo.getSettings(store);
    const cfg = await loadConfig(store).catch(() => null);
    const effective = withCustomProviders(cfg || { providers: [], aliases: [] }, settings);

    let model;
    if (body && body.pick) {
      const provider = effective.providers.find((p) => p.provider_id === String(body.provider_id || '').trim().toLowerCase());
      if (!provider) return c.json({ error: 'no service with id ' + String(body.provider_id || '') + ' — add the service under Services first' }, 400);
      const wanted = [...new Set([].concat(body.model_ids || body.model_id || []).flatMap(splitModelIds))];
      if (!wanted.length) return c.json({ error: 'pick at least one model id' }, 400);
      if (wanted.length > 200) return c.json({ error: 'pick at most 200 models at once' }, 400);
      let added = 0;
      const list = parseCustomModels(settings);
      const said = body.models && typeof body.models === 'object' && !Array.isArray(body.models) ? body.models : {};
      for (const id of wanted) {
        // Already added here: leave the row alone rather than overwrite what
        // the operator typed on the Models tab.
        if (list.some((m) => m.provider_id === provider.provider_id && m.model_id === id)) continue;
        if (list.length >= MAX_CUSTOM_MODELS) break;
        list.push({ provider_id: provider.provider_id, ...pickedModelRow(provider, id, said[id]) });
        added++;
      }
      if (added) {
        await repo.setSetting(store, 'custom_models', JSON.stringify(list));
        bump('models');
      }
      return c.json({ ok: true, provider_id: provider.provider_id, added, ids: wanted });
    }

    try { model = normalizeCustomModel(body, true); } catch (err) { return c.json({ error: err.message }, 400); }
    if (!effective.providers.some((p) => p.provider_id === model.provider_id)) {
      return c.json({ error: 'no service with id ' + model.provider_id + ' — add the service under Services first' }, 400);
    }

    const list = parseCustomModels(settings)
      .filter((m) => !(m.provider_id === model.provider_id && m.model_id === model.model_id));
    if (list.length >= MAX_CUSTOM_MODELS) {
      return c.json({ error: 'at most ' + MAX_CUSTOM_MODELS + ' models added by hand' }, 400);
    }
    const existed = parseCustomModels(settings)
      .some((m) => m.provider_id === model.provider_id && m.model_id === model.model_id);
    list.push(model);
    await repo.setSetting(store, 'custom_models', JSON.stringify(list));
    bump('models');
    return c.json({ ok: true, model, is_new: !existed });
  });

  app.post('/panel/api/models/custom/delete', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const provider = String(body.provider_id || '').trim();
    const model = String(body.model_id || '').trim();
    if (!provider || !model) return c.json({ error: 'provider_id and model_id are required' }, 400);
    const settings = await repo.getSettings(store);
    const list = parseCustomModels(settings);
    const kept = list.filter((m) => !(m.provider_id === provider && m.model_id === model));
    if (kept.length === list.length) return c.json({ error: 'that model was not added here' }, 404);
    await repo.setSetting(store, 'custom_models', JSON.stringify(kept));
    bump('models');
    return c.json({ ok: true });
  });

  // The catalog reference: the picker's provider list, and the model list a
  // known preset starts from. The bundled snapshot (src/known.json) is the
  // fallback; a snapshot synced from the Settings page URL replaces it. Sync
  // fetches the full providers + models list from there, stores it as the
  // catalog_snapshot setting and applies it in memory — a failed fetch
  // changes nothing.
  app.post('/panel/api/catalog/sync', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    // The same path the scheduler uses -- a manual sync must not acquire a
    // second definition of what a successful catalog fetch looks like.
    try {
      return c.json(await syncCatalog(store, body.url));
    } catch (err) {
      return c.json({ error: err && err.message ? err.message : String(err) }, (err && err.status) || 400);
    }
  });
  app.get('/panel/api/known-providers', (c) => c.json({ ok: true, providers: knownProviders() }));
  app.get('/panel/api/known-models', (c) => {
    return c.json({ ok: true, models: knownModelRows(String(c.req.query('provider') || '')) });
  });

  // The operator's router: an ordered policy list (order is weight), a
  // selector for the head, and what happens when the chosen model fails.
  app.get('/panel/api/router', async (c) => {
    const store = c.get('store');
    const settings = await repo.getSettings(store);
    const saved = parseRouterConfig(settings.router);
    const config = saved || DEFAULT_ROUTER;
    return c.json({
      ok: true,
      saved: !!saved,
      config,
      weights: policyWeights(config.policies),
      policies: ROUTER_POLICY_IDS.map((id) => ({ id, ...ROUTER_POLICY_INFO[id], on: config.policies.includes(id) })),
      selectors: SELECTORS,
      fallbacks: FALLBACKS,
      traces: recentRouterTraces()
    });
  });

  app.post('/panel/api/router', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const policies = Array.isArray(body.policies)
      ? body.policies.map(String).filter((id, i, a) => ROUTER_POLICY_IDS.includes(id) && a.indexOf(id) === i)
      : null;
    if (!policies || !policies.length) return c.json({ error: 'policies must name at least one policy' }, 400);
    const cfg = {
      enabled: body.enabled !== false,
      policies,
      selector: SELECTORS.includes(body.selector) ? body.selector : 'argmax',
      fallback: FALLBACKS.includes(body.fallback) ? body.fallback : 'next-best'
    };
    await repo.setSetting(store, 'router', JSON.stringify(cfg));
    bump('router');
    return c.json({ ok: true, config: cfg, weights: policyWeights(cfg.policies) });
  });

  app.post('/panel/api/router/reset', async (c) => {
    const store = c.get('store');
    await repo.setSetting(store, 'router', '');
    bump('router');
    return c.json({ ok: true, config: DEFAULT_ROUTER });
  });

  app.post('/panel/api/router/traces/clear', async (c) => {
    clearRouterTraces();
    return c.json({ ok: true });
  });

  // Verifies an account service's token by minting its next session. The
  // reply carries the rotated token set back: these providers invalidate the
  // old refresh token on rotation, so the panel saves the RETURNED token,
  // not the paste.
  app.post('/panel/api/token-test', async (c) => {
    const body = await c.req.json();
    const up = body.api === 'kiro' ? kiroUp : body.api === 'qoder' ? qoderUp : null;
    if (!up) return c.json({ error: 'token-test is for account services (kiro, qoder)' }, 400);
    try {
      const res = await up.refreshAccount(up.parseToken(String(body.token || '')));
      return c.json({
        ok: true, account: res.account || '',
        expires_at: new Date(res.expiresMs).toISOString(),
        token: JSON.stringify(res.token)
      });
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
  });

  // Asks the installer's endpoint what it serves, for the form's model list.
  // The only place the panel calls out to a provider, and only on a click.
  // Whatever the listing leaves unsaid is filled from the bundled reference,
  // so a bare id still arrives priced and flagged.
  app.post('/panel/api/custom-providers/discover', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    // Account services have no /models endpoint: the preset fills their fixed
    // set, and discovery has nothing to ask.
    if (body.api === 'kiro' || body.api === 'qoder') {
      return c.json({ error: 'account services carry a fixed model set — the preset already filled it' }, 400);
    }
    // Editing a saved service does not hand the key back to the browser, so a
    // fetch with an empty key field uses the pool that is already stored.
    let apiKey = String(body.api_key || '').trim();
    if (!apiKey && body.provider_id) {
      const row = (await repo.listProviderKeys(store)).find((r) => r.provider_id === String(body.provider_id));
      apiKey = row ? ((row.keys || [])[0] || '') : '';
    }
    try {
      const models = (await discoverModelInfo(body.base_url, apiKey, { api: body.api }))
        .map((info) => enrichWithKnown(info, body.known_provider || body.provider_id));
      return c.json({ ok: true, models });
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
  });

  // Refetch a saved service's model list from the endpoint itself. A model id
  // that is not in the stored list is not routed at all, so a provider that
  // adds a model would keep 404ing for it until somebody retyped the list.
  // This is the "refresh models" button every other router has.
  //
  // It only adds. What the installer saved stays, in the order they saved it:
  // the models they ticked and the ids they typed by hand, which the endpoint
  // does not list and an earlier version of this route deleted. An id they
  // left unticked is declined and is never brought back here, and a full
  // service (MAX_CUSTOM_MODELS) holds the rest back rather than dropping the
  // ticks to make room. A service saved before declined ids were kept has no
  // record of what was unticked, so for it every listed id that is not
  // stored counts as new.
  app.post('/panel/api/custom-providers/:id/refresh', async (c) => {
    const store = c.get('store');
    const id = String(c.req.param('id'));
    const settings = await repo.getSettings(store);
    let rows;
    try { rows = JSON.parse(settings.custom_providers || '[]'); } catch (_) { rows = []; }
    if (!Array.isArray(rows)) rows = [];
    const idx = rows.findIndex((r) => r && r.provider_id === id);
    if (idx === -1) return c.json({ error: 'that service was not added here' }, 404);
    const row = rows[idx];
    // Account services: no endpoint to re-read, the preset's set stands.
    if (row.api === 'kiro' || row.api === 'qoder') {
      const ids = (Array.isArray(row.models) ? row.models : []).map((m) => (typeof m === 'string' ? m : m.model_id));
      return c.json({ ok: true, models: ids, added: 0, held: 0, fixed: true });
    }
    const pool = (await repo.listProviderKeys(store)).find((r) => r.provider_id === id);
    const key = pool ? ((pool.keys || []).find((v, i) => !((pool.meta || [])[i] || {}).off) || '') : '';
    if (!row.keyless && !key) return c.json({ error: 'this service has no usable key yet — add one first' }, 400);
    let found;
    try {
      found = await discoverModelInfo(row.base_url, row.keyless ? '' : key, { api: row.api });
    } catch (err) {
      return c.json({ error: err.message }, 400);
    }
    if (!found.length) return c.json({ error: 'the endpoint returned no models' }, 400);
    const kept = new Map();
    for (const m of Array.isArray(row.models) ? row.models : splitModelIds(row.models)) {
      const model_id = typeof m === 'string' ? m : (m && m.model_id);
      if (model_id) kept.set(model_id, m);
    }
    const declined = new Set(normalizeDeclined(row.declined));
    const added = [];
    let held = 0;
    for (const info of found) {
      const model_id = info.model_id;
      if (kept.has(model_id) || declined.has(model_id)) continue;
      if (kept.size >= MAX_CUSTOM_MODELS) { held++; continue; }
      // What the endpoint says about the model rides along, with the bundled
      // reference filling whatever it left out; what neither says is left out,
      // so the service's own defaults apply to it.
      const enriched = enrichWithKnown(info, row.provider_id);
      kept.set(model_id, { ...enriched, display_name: enriched.display_name || model_id, tier: row.tier || 'mid' });
      added.push(model_id);
    }
    row.models = [...kept.values()];
    await repo.setSetting(store, 'custom_providers', JSON.stringify(rows));
    bump('providers'); bump('models');
    return c.json({ ok: true, models: [...kept.keys()], added: added.length, held });
  });

  app.post('/panel/api/provider-keys', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    if (!body.provider_id) return c.json({ error: 'provider_id is required' }, 400);
    const existing = (await repo.listProviderKeys(store)).find((r) => r.provider_id === body.provider_id);
    await repo.putProviderKeys(store, body.provider_id, resolvePool(body.keys || [], existing));
    bump('providers');
    return c.json({ ok: true });
  });

  // Single-key admin API. One provider can hold many credentials; each has a
  // stable `pk_…` id, so adding, naming, switching off or removing one key
  // never rewrites the rest of the pool and never loses another key's health.
  // The bulk `/panel/api/provider-keys` above stays for a whole-pool save.
  app.post('/panel/api/provider-keys/add', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const providerId = String(body.provider_id || '').trim();
    const value = String(body.key != null ? body.key : (body.value || '')).trim();
    if (!providerId) return c.json({ error: 'provider_id is required' }, 400);
    if (!value) return c.json({ error: 'key is required' }, 400);
    const added = await repo.addProviderKey(store, providerId, {
      value, label: body.label, account: body.account, expires_at: body.expires_at
    });
    if (!added) return c.json({ error: 'key is required' }, 400);
    bump('providers');
    return c.json({ ok: true, id: added.id, created: added.created });
  });

  app.post('/panel/api/provider-keys/update', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const providerId = String(body.provider_id || '').trim();
    const id = String(body.id || '').trim();
    if (!providerId || !id) return c.json({ error: 'provider_id and id are required' }, 400);
    const patch = {};
    for (const f of ['label', 'account', 'expires_at', 'why', 'retry_at', 'tries', 'auto']) {
      if (body[f] !== undefined) patch[f] = body[f];
    }
    if (body.off === true) patch.off = true;
    else if (body.off === false || body.enable === true) patch.off = false;
    const row = await repo.updateProviderKey(store, providerId, id, patch);
    if (!row) return c.json({ error: 'no key with that id on this service' }, 404);
    bump('providers');
    return c.json({ ok: true, id: row.id });
  });

  app.post('/panel/api/provider-keys/delete', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const providerId = String(body.provider_id || '').trim();
    const id = String(body.id || '').trim();
    if (!providerId || !id) return c.json({ error: 'provider_id and id are required' }, 400);
    const ok = await repo.deleteProviderKey(store, providerId, id);
    if (!ok) return c.json({ error: 'no key with that id on this service' }, 404);
    bump('providers');
    return c.json({ ok: true });
  });

  app.post('/panel/api/provider-keys/test', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const providerId = String(body.provider_id || '').trim();
    if (!providerId) return c.json({ error: 'provider_id is required' }, 400);
    const id = body.id ? String(body.id).trim() : '';
    const index = Number.isInteger(body.index) ? body.index : (body.index != null && String(body.index).trim() !== '' ? Number(body.index) : -1);
    const result = await testProviderKey(store, providerId, { id, index });
    return c.json(result);
  });

  app.post('/panel/api/keys', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    const issued = await issueApiKey(store, body.name, { rpm: body.rate_limit_rpm, rpd: body.rate_limit_rpd });
    bump('keys');
    // The one and only time the full key is returned.
    return c.json(issued);
  });

  app.post('/panel/api/keys/:id/revoke', async (c) => {
    const store = c.get('store');
    const ok = await repo.revokeApiKey(store, c.req.param('id'));
    if (ok) bump('keys');
    return c.json({ ok }, ok ? 200 : 404);
  });

  app.delete('/panel/api/keys/:id', async (c) => {
    const store = c.get('store');
    const ok = await repo.deleteApiKey(store, c.req.param('id'));
    if (ok) bump('keys');
    return c.json({ ok }, ok ? 200 : 404);
  });

  /* ---------------- accounts (the people holding keys) ---------------- */

  // Granting a plan by hand is the one thing an operator must be able to do
  // without a payment provider: it is how a customer who paid by transfer, or
  // who the operator simply wants to comp, gets Pro.
  app.post('/panel/api/users/:id/plan', async (c) => {
    const store = c.get('store');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    if (!(await repo.getUserById(store, id))) return c.json({ error: 'no such user' }, 404);
    const access = accessSettings(await repo.getSettings(store));
    if (String(body.plan || '') === 'pro') {
      const days = Math.min(3650, Math.max(1, Number(body.days) || access.pro_days));
      const expires = await billing.extendPlan(store, id, days);
      await repo.insertOrder(store, {
        id: 'ord_grant_' + clockNow() + '_' + Math.random().toString(36).slice(2, 8),
        user_id: id, plan: 'pro', days, amount_minor: 0, currency: access.pro_currency,
        provider: 'admin', reference: '', status: 'paid'
      });
      bump('users');
      return c.json({ ok: true, plan: 'pro', expires_at: expires, days });
    }
    await repo.updateUserPlan(store, id, 'free', null);
    bump('users');
    return c.json({ ok: true, plan: 'free' });
  });

  // Wallet credits by hand: what lets an operator comp a customer, or honour a
  // transfer, before any payment provider is wired. Idempotent when the caller
  // submits a key, so a retried click cannot grant twice.
  app.post('/panel/api/users/:id/credits', async (c) => {
    const store = c.get('store');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    if (!(await repo.getUserById(store, id))) return c.json({ error: 'no such user' }, 404);
    const amount = Math.round(Number(body.amount));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000000) return c.json({ error: 'amount must be a positive whole number of credits' }, 400);
    const key = String(body.idempotency_key || '').trim().slice(0, 120) || null;
    const out = await repo.grantCredits(store, {
      userId: id, amount, kind: 'grant', ref: 'admin',
      idempotencyKey: key, meta: JSON.stringify({ note: String(body.note || '').slice(0, 200) })
    });
    if (!out.ok) return c.json({ error: 'that grant was already applied', ...out }, 409);
    bump('users');
    return c.json({ ok: true, ...out });
  });

  app.post('/panel/api/users/:id/status', async (c) => {
    const store = c.get('store');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    if (!(await repo.getUserById(store, id))) return c.json({ error: 'no such user' }, 404);
    const status = String(body.status || '') === 'blocked' ? 'blocked' : 'active';
    await repo.updateUserStatus(store, id, status);
    bump('users');
    return c.json({ ok: true, status });
  });

  // Issuing a key for somebody else is an operator action, not a customer one:
  // the panel hands over the only copy that will ever exist.
  app.post('/panel/api/users/:id/keys', async (c) => {
    const store = c.get('store');
    const id = c.req.param('id');
    const body = await c.req.json().catch(() => ({}));
    if (!(await repo.getUserById(store, id))) return c.json({ error: 'no such user' }, 404);
    try {
      const issued = await accounts.createKey(store, id, body.name || 'operator-issued');
      bump('keys');
      return c.json(issued);
    } catch (err) {
      return c.json({ error: err.message }, err.status || 400);
    }
  });

  app.post('/panel/api/users/:id/revoke-keys', async (c) => {
    const store = c.get('store');
    let n = 0;
    for (const k of await repo.listUserKeys(store, c.req.param('id'))) {
      if (!k.revoked && await repo.revokeApiKey(store, k.id)) n++;
    }
    bump('keys');
    return c.json({ ok: true, revoked: n });
  });

  app.post('/panel/api/password', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    const cookie = await changePassword(store, body.current_password, body.new_password, isSecureRequest(c.req));
    c.header('set-cookie', cookie);
    return c.json({ ok: true });
  });

  // Live panel updates. Primary channel; the client also polls, because a
  // Worker isolate can be recycled under an open stream and because a proxy
  // between the admin and the gateway may buffer SSE into uselessness.
  app.get('/panel/events', async (c) => {
    const store = c.get('store');
    if (!(await currentAdmin(store, c.req.raw))) return c.json({ error: 'not signed in' }, 401);

    const stream = new ReadableStream({
      start(controller) {
        const enc = new TextEncoder();
        const send = (event, data) => {
          try { controller.enqueue(enc.encode('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n')); }
          catch (_) { unsubscribe(client); }
        };
        const client = { send };
        subscribe(client);
        send('hello', { version: VERSION, at: clockNow() });
        // Same reason the inference path synthesises pings: a silent stream gets
        // reaped by intermediaries long before anything interesting happens.
        const timer = setInterval(() => {
          try { controller.enqueue(enc.encode(': keep-alive\n\n')); }
          catch (_) { clearInterval(timer); unsubscribe(client); }
        }, 20000);
        client.stop = () => { clearInterval(timer); unsubscribe(client); };
      },
      cancel() { /* client.stop runs via the enqueue failure path */ }
    });

    return new Response(stream, {
      headers: {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'x-accel-buffering': 'no'
      }
    });
  });

  app.post('/panel/api/providers/:id/toggle', async (c) => {
    const store = c.get('store');
    const id = c.req.param('id');
    const settings = await repo.getSettings(store);
    const off = disabledSet(settings);
    if (off.has(id)) off.delete(id); else off.add(id);
    await repo.setSetting(store, 'disabled_providers', JSON.stringify([...off]));
    bump('providers');
    return c.json({ ok: true, enabled: !off.has(id) });
  });

  // Body, not path params: model ids contain '/', which would split a route
  // segment. A pair that is not in the catalog is still stored — stale entries
  // are inert, and a model that returns later reinherits its off state.
  app.post('/panel/api/models/toggle', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    const provider = String(body.provider || '').trim();
    const model = String(body.model || '').trim();
    if (!provider || !model) return c.json({ error: 'provider and model are required' }, 400);
    const settings = await repo.getSettings(store);
    const off = disabledModelMap(settings);
    const inner = off.get(provider) || new Set();
    if (inner.has(model)) inner.delete(model); else inner.add(model);
    if (inner.size) off.set(provider, inner); else off.delete(provider);
    // Flat pairs, matching disabledModelMap's reader shape: [[provider, model], ...]
    await repo.setSetting(store, 'disabled_models', JSON.stringify([...off].flatMap(([p, ms]) => [...ms].map((m) => [p, m]))));
    bump('models');
    return c.json({ ok: true, enabled: !inner.has(model) });
  });

  // Bulk switch: one call for a whole provider's model list or for a multi-
  // selection in the Models tab. `on` says the target state, so a row that is
  // already on is left alone rather than flipped.
  app.post('/panel/api/models/toggle-batch', async (c) => {
    const store = c.get('store');
    const body = await c.req.json().catch(() => ({}));
    const pairs = Array.isArray(body.pairs) ? body.pairs : [];
    if (!pairs.length) return c.json({ error: 'pairs is required' }, 400);
    const on = body.on === true || body.on === '1' || body.on === 'true';
    const settings = await repo.getSettings(store);
    const off = disabledModelMap(settings);
    let changed = 0;
    for (const pair of pairs) {
      const pid = String(Array.isArray(pair) ? pair[0] : (pair && pair.provider) || '').trim();
      const mid = String(Array.isArray(pair) ? pair[1] : (pair && pair.model) || '').trim();
      if (!pid || !mid) continue;
      const inner = off.get(pid) || new Set();
      const isOff = inner.has(mid);
      if (on && isOff) { inner.delete(mid); changed++; }
      else if (!on && !isOff) { inner.add(mid); changed++; }
      else continue;
      if (inner.size) off.set(pid, inner); else off.delete(pid);
    }
    if (!changed) return c.json({ ok: true, changed: 0, on });
    await repo.setSetting(store, 'disabled_models', JSON.stringify([...off].flatMap(([p, ms]) => [...ms].map((m) => [p, m]))));
    bump('models');
    return c.json({ ok: true, changed, on });
  });

  app.post('/panel/api/keys/revoke-all', async (c) => {
    const store = c.get('store');
    let n = 0;
    for (const k of await repo.listApiKeys(store)) {
      if (!k.revoked && await repo.revokeApiKey(store, k.id)) n++;
    }
    bump('keys');
    return c.json({ ok: true, revoked: n });
  });

  // Clears the in-memory circuit/key cooldown verdicts. Useful after fixing a
  // provider key: without it the gateway waits out a cooldown it no longer needs.
  app.post('/panel/api/reset-health', async (c) => {
    resetState();
    await repo.clearRoutingState(c.get('store')).catch(() => {});
    bump('health');
    return c.json({ ok: true });
  });

  // Backup of everything an installer would not want to re-type: provider
  // keys IN FULL (they are the installer's own, and a backup without them is
  // not a backup), issued API keys as stored (hash + hint -- the full value
  // never existed here), aliases, switches, fallback. Never the admin row:
  // a backup that can log in as you is a different kind of file.
  app.get('/panel/api/export', async (c) => {
    const store = c.get('store');
    const [settings, providerKeys, apiKeys] = await Promise.all([
      repo.getSettings(store), repo.listProviderKeys(store), repo.exportApiKeys(store)
    ]);
    const body = {
      tiermux_gateway_backup: 1,
      version: VERSION,
      exported_at: new Date().toISOString(),
      settings: {
        fallback_alias: settings.fallback_alias || '',
        disabled_providers: settings.disabled_providers || '[]',
        disabled_models: settings.disabled_models || '[]',
        routes: settings.routes || '[]',
        custom_providers: settings.custom_providers || '[]',
        custom_models: settings.custom_models || '[]',
        // Hosted/plan/band/wallet configuration. Customer balances and the
        // credit ledger are deliberately absent: a config backup is the
        // operator's, not a copy of every customer's wallet.
        hosted_mode: settings.hosted_mode || '0',
        public_model_aliases: settings.public_model_aliases || '0',
        free_bands: settings.free_bands || '',
        pro_bands: settings.pro_bands || '',
        free_first: settings.free_first || '',
        free_pool_reserve_pct: settings.free_pool_reserve_pct || '',
        paid_daily_usd_cap: settings.paid_daily_usd_cap || '',
        hedge_to_paid: settings.hedge_to_paid || '',
        band_rules: settings.band_rules || '[]',
        quality_map: settings.quality_map || '{}',
        credit_rates: settings.credit_rates || '{}',
        pro_included_credits: settings.pro_included_credits || '',
        free_trial_credits: settings.free_trial_credits || ''
      },
      provider_keys: providerKeys.map((p) => ({ provider_id: p.provider_id, keys: p.keys, meta: p.meta })),
      api_keys: apiKeys
    };
    return c.json(body, 200, { 'content-disposition': 'attachment; filename="tiermux-gateway-backup.json"', 'cache-control': 'no-store' });
  });

  app.post('/panel/api/import', async (c) => {
    const store = c.get('store');
    const body = await c.req.json();
    if (!body || body.tiermux_gateway_backup !== 1) return c.json({ error: 'not a TierMux Gateway backup file' }, 400);
    let providers = 0, keys = 0, settingsN = 0;
    const st = body.settings || {};
    for (const k of ['fallback_alias', 'prism_own_only', 'disabled_providers', 'disabled_models', 'routes', 'custom_providers', 'custom_models']) {
      if (typeof st[k] !== 'string') continue;
      if (k !== 'fallback_alias' && k !== 'prism_own_only') { try { if (!Array.isArray(JSON.parse(st[k]))) continue; } catch (_) { continue; } }
      await repo.setSetting(store, k, st[k]);
      settingsN++;
    }
    // Newer settings are plain strings: each reader validates them on the way
    // out, so a malformed value falls back to a conservative default.
    for (const k of ['hosted_mode', 'public_model_aliases', 'free_bands', 'pro_bands', 'free_first',
      'free_pool_reserve_pct', 'paid_daily_usd_cap', 'hedge_to_paid', 'band_rules', 'quality_map',
      'credit_rates', 'pro_included_credits', 'free_trial_credits']) {
      if (typeof st[k] !== 'string') continue;
      await repo.setSetting(store, k, st[k]);
      settingsN++;
    }
    for (const p of Array.isArray(body.provider_keys) ? body.provider_keys : []) {
      if (!p || typeof p.provider_id !== 'string' || !Array.isArray(p.keys)) continue;
      await repo.putProviderKeys(store, p.provider_id, p.keys, p.meta);
      providers++;
    }
    for (const k of Array.isArray(body.api_keys) ? body.api_keys : []) {
      if (!k || typeof k.id !== 'string' || typeof k.key_hash !== 'string') continue;
      await repo.importApiKey(store, k);
      keys++;
    }
    bump('catalog'); bump('providers'); bump('keys');
    const summary = providers + ' service key set' + (providers === 1 ? '' : 's') + ', ' + keys + ' API key' + (keys === 1 ? '' : 's') + ', ' + settingsN + ' setting' + (settingsN === 1 ? '' : 's');
    return c.json({ ok: true, summary });
  });

  // What this deployment's database actually holds, table by table. The panel
  // and the public site both read through the same store, so a deploy that
  // replaced the code but pointed at an empty database looks perfectly healthy
  // from the outside -- an install is decided by whether an admin row exists,
  // not by whether the landing page renders. This is that question, answered
  // where the operator asks it (Settings → Maintenance).
  app.get('/panel/api/data', async (c) => {
    const store = c.get('store');
    // Named rather than discovered: `sqlite_master` is a SQLite dialect detail
    // this route does not need, and a fixed list cannot be talked into reading
    // a table the schema has never had.
    const tables = ['schema_version', 'config', 'settings', 'provider_keys', 'provider_keys_pool', 'admin',
      'api_keys', 'users', 'key_owners', 'account_usage', 'orders', 'request_log',
      'routing_state', 'state'];
    const counts = {};
    for (const t of tables) {
      try { counts[t] = (await store.first(`SELECT COUNT(*) AS n FROM ${t}`, [])).n | 0; }
      catch (_) { counts[t] = null; }
    }
    let admin = null;
    try { admin = await store.first('SELECT username, created_at FROM admin LIMIT 1', []); } catch (_) {}
    let fetched = null;
    try { fetched = (await store.first('SELECT generated_at, fetched_at, version FROM config LIMIT 1', [])) || null; } catch (_) {}
    return c.json({
      ok: true,
      installed: !!admin,
      admin: admin ? { username: admin.username, created_at: admin.created_at } : null,
      config: fetched,
      counts
    });
  });

  app.get('/panel/api/logs', async (c) => {
    const store = c.get('store');
    const q = c.req.query();
    const [entries, requestedNames] = await Promise.all([
      repo.searchRequestLog(store, {
        limit: Number(q.limit) || 100,
        status: q.status === 'ok' || q.status === 'failed' ? q.status : '',
        format: ['openai', 'anthropic', 'responses', 'embeddings', 'gemini'].includes(q.format) ? q.format : '',
        stream: q.stream === '1',
        requested: (q.requested || '').slice(0, 200),
        q: (q.q || '').slice(0, 64)
      }),
      repo.requestedNames(store)
    ]);
    return c.json({ entries, requested_names: requestedNames });
  });

  app.get('/panel/api/reports', async (c) => {
    const store = c.get('store');
    const since = new Date(clockNow() - 24 * 3600000).toISOString();
    const [settings, reliability, usage, usagePairs] = await Promise.all([
      repo.getSettings(store),
      repo.reliabilitySince(store, since),
      repo.usageSince(store, since),
      repo.usageByPair(store, since, 50)
    ]);
    const routes = localRoutes(settings);
    const aliases = new Set(routes.map((route) => route.alias));
    const byName = new Map(reliability.requested_models.map((row) => [row.model, row]));
    const empty = {
      requests: 0, successes: 0, success_rate: null, ttft_median_ms: null,
      ttft_samples: 0, prompt_tokens: 0, completion_tokens: 0, tokens: 0,
      cost_usd: 0, list_usd: 0, pairs: []
    };
    return c.json({
      generated_at: new Date().toISOString(),
      window_hours: 24,
      overall: reliability.overall,
      models: reliability.requested_models.filter((row) => !aliases.has(row.model)),
      aliases: routes.map((route) => ({
        alias: route.alias,
        match: route.match,
        ...(byName.get(route.alias) || empty)
      })),
      usage_24h: usage,
      usage_pairs_24h: usagePairs,
      truncated: reliability.truncated,
      retained_request_limit: repo.LOG_KEEP
    });
  });

  /* ================= errors ================= */

  app.onError(async (err, c) => {
    // Which service refused, which key is dead, which hop was tried: that is
    // the operator's diagnosis and it is in the log below. A caller who is not
    // the operator gets an answer they can act on instead of a list of the
    // upstreams this install buys from.
    let hide = false;
    try { hide = (await repo.getSettings(c.get('store'))).hide_upstream === '1'; } catch (_) {}
    let hostedCustomer = false;
    try { hostedCustomer = c.get('hostedCustomer') === true; } catch (_) {}
    const anthropicSurface = c.req.path.startsWith('/v1/messages');
    const geminiSurface = c.req.path.startsWith('/v1beta/models');

    // Computing a retry delay and then not sending it is the same as not having
    // one: a client cannot honour what it never receives.
    if (err && err.retryAfter) c.header('retry-after', String(err.retryAfter));

    // An upstream 4xx is relayed byte-for-byte, headers included. Wrapping it
    // would break Claude Code's capability-rejection retry. A hosted customer
    // never gets that body: it can name the provider or the model behind the
    // brand, so the status and a public code survive and nothing else does.
    if (err instanceof UpstreamError) {
      if (hostedCustomer) {
        const status = err.status;
        const message = 'the service could not fulfil this request';
        if (anthropicSurface) return c.json(anthropic.anthropicError(status, anthropic.ERROR_TYPE[status] || 'api_error', message), status);
        if (logFormat(c.req.path) === 'responses') return c.json(responses.responsesError(status, message, 'upstream_error'), status);
        if (geminiSurface) return c.json(gemini.geminiError(status, message), status);
        return c.json({ error: { message, type: 'upstream_error', code: 'upstream_error' } }, status);
      }
      return new Response(err.body, {
        status: err.status,
        headers: { 'content-type': err.contentType }
      });
    }
    const status = err.status || 500;
    // Hiding the upstream must not hide the DIAGNOSIS. A bad key, a service
    // with nothing configured and a chain that failed are three different
    // things an operator can act on, and answering all three with "between
    // providers, try again" sends them asking again instead of fixing it.
    // The verdict is therefore kept -- what is dropped is the name of the
    // service that gave it, which is the only part that is not theirs.
    const verdict = err instanceof AllCandidatesFailedError ? failureVerdict(err.attempts) : null;
    let message;
    if (status >= 500 && !(err instanceof AllCandidatesFailedError)) {
      message = 'internal gateway error';
    } else if ((hostedCustomer || hide) && err instanceof AllCandidatesFailedError) {
      message = verdict || 'no service could serve this request right now — try again';
    } else if (hostedCustomer && err instanceof NoRouteError) {
      message = err.code === 'model_not_found' ? 'model not found' : 'no service could serve this request right now';
    } else {
      message = err.message;
    }
    if (err instanceof AllCandidatesFailedError) {
      console.error('[gateway] all candidates failed:', JSON.stringify(err.attempts));
    } else if (status >= 500) {
      console.error('[gateway]', err && err.stack ? err.stack : err);
    }

    if (anthropicSurface) {
      return c.json(anthropic.anthropicError(status, anthropic.ERROR_TYPE[status] || 'api_error', message), status);
    }
    // The Responses envelope carries `param` and its own type vocabulary. Codex
    // reads the message either way, but an SDK deserialising the error object
    // does not.
    if (logFormat(c.req.path) === 'responses') {
      return c.json(responses.responsesError(status, message, err.code), status);
    }
    if (geminiSurface) {
      return c.json(gemini.geminiError(status, message), status);
    }
    return c.json({ error: { message, type: err.code || 'gateway_error', code: err.code || null } }, status);
  });

  app.notFound((c) => {
    // A bare "no such endpoint" leaves the installer guessing. If the path
    // looks like an API call, say which URL their client should be pointed at.
    const p = c.req.path;
    let hint = '';
    if (/(^|\/)(chat\/completions|responses|models|messages)$/.test(p)) {
      hint = ' — for OpenAI-compatible clients the base URL ends in /v1; for Claude Code it must NOT (it appends /v1/messages itself)';
    }
    return c.json({
      error: { message: 'no such endpoint: ' + c.req.method + ' ' + p + hint, type: 'not_found_error' }
    }, 404);
  });

  return app;
}

// A caller's answer for "no service answered", with the reason kept and the
// service name dropped. Every attempt carries a `reason`; the ones that say
// something the caller can still act on are promoted, the rest stay a retry.
// The native passthrough request: the caller's own Anthropic body with only
// the model rewritten. Nothing is dropped here -- dropping is what the
// translation path exists for. The account limits have already run on `body`
// (max_tokens capped) by the time this is built.
function nativeAnthropicBody(body, modelId) {
  return { ...body, model: modelId };
}

function failureVerdict(attempts) {
  const reasons = (attempts || []).map((a) => String(a && a.reason || ''));
  const any = (re) => reasons.some((r) => re.test(r));
  const all = (re) => reasons.length > 0 && reasons.every((r) => re.test(r));
  if (!reasons.length) return '';
  if (all(/switched off/)) return 'this model maps to services whose keys are all switched off — the operator has to add or enable a key';
  if (all(/no provider key/) || any(/no provider key/)) return 'this model maps to services this gateway has no key for yet — the operator has to add one';
  if (any(/quota|credit|402|429|rate limit/i)) return 'the services behind this model are rate-limited or out of credit right now — try again later';
  if (any(/transport:|timeout/i)) return 'the services behind this model did not answer in time — try again';
  if (any(/HTTP 5\d\d/)) return 'the services behind this model answered with an error — try again';
  return '';
}
// Rebuilds a request against a different path, preserving method, headers and
// body, so an alias route re-enters the real handler rather than duplicating it.
// c.executionCtx THROWS when there is none rather than returning undefined,
// which is the case on the Node target. Reading it bare is a 500 on every
// aliased request -- the same trap that already cost one bug in defer().
function execCtx(c) {
  try {
    return c.executionCtx;
  } catch (_) {
    return undefined;
  }
}

function rewrite(request, path) {
  const url = new URL(request.url);
  url.pathname = path;
  return new Request(url, request);
}

/* ================= live updates ================= */

// Per-isolate/process subscriber set. A single-admin panel rarely has more than
// one or two, and the client's polling fallback covers the case where a second
// isolate serves the mutation that this one should have broadcast.
const subscribers = new Set();

function subscribe(client) { subscribers.add(client); }
function unsubscribe(client) { subscribers.delete(client); }

export function bump(what) {
  for (const client of subscribers) {
    try { client.send('changed', { what, at: clockNow() }); }
    catch (_) { subscribers.delete(client); }
  }
}

/* ================= helpers ================= */

async function authOrThrow(c, store, opts = {}) {
  let key;
  try {
    key = await authenticateApiKey(store, opts.raw || c.req.raw);
  } catch (err) {
    // A rejected credential is the one failure an admin most needs to see, and
    // it was the one failure that never reached the Activity tab: the throw
    // happened before any logging. Debugging a client that only says
    // "authentication failed" is impossible without this line.
    //
    // When the presented key is one this install knows -- the common case is a
    // key that was revoked and a client still using it -- the row is tied to
    // it so Activity can say WHICH key. Compared by hash: the key itself is
    // never logged, and an unknown key stays unnamed.
    let refused = null;
    try {
      const raw = readBearer(opts.raw || c.req.raw);
      if (raw) {
        refused = await store.first(
          'SELECT id, name, revoked FROM api_keys WHERE key_hash = ? LIMIT 1',
          [await hashApiKey(raw)]
        );
      }
    } catch (_) { /* the log below is the point; this is only a hint */ }
    defer(c, repo.insertRequestLog(store, {
      api_key_id: refused ? refused.id : null,
      requested_model: null, status: err.status || 401, attempt: 1,
      format: logFormat(c.req.path),
      error_code: err.code || 'auth_failed',
      fallback_reason: refused
        ? err.message + ' (' + (refused.revoked ? 'revoked key "' : 'key "') + refused.name + '")'
        : err.message,
      client: clientOf(c)
    }).catch(() => {}));
    throw err;
  }
  const verdict = checkRateLimit(key.id, key.rate_limit_rpm, key.rate_limit_rpd);
  if (!verdict.allowed) {
    const e = new HttpError(429, `rate limit exceeded for this API key (${verdict.limit} per ${verdict.scope === 'rpm' ? 'minute' : 'day'})`);
    e.retryAfter = verdict.retryAfter;
    throw e;
  }

  // From here the key may belong to an account, in which case the account's
  // plan is what is metered -- summed across every key it holds, because a
  // per-key budget is resettable in ten seconds by minting another key. A key
  // the operator issued themselves has no owner and no account quota; it is
  // the installer's own credential and behaves exactly as it did before.
  const ownerId = await repo.getKeyOwner(store, key.id);
  if (!ownerId) return key;

  const user = await repo.getUserById(store, ownerId);
  if (!user) throw new HttpError(403, 'this key belongs to an account that no longer exists', 'account_missing');
  if (user.status !== 'active') throw new HttpError(403, 'this account is suspended', 'account_blocked');

  const access = accessSettings(await repo.getSettings(store));
  const plan = planOf(user);
  // A hosted customer: a key owned by an account on an install that presents
  // itself as a hosted service. Its surface is the single public model, its
  // bands are its plan's, and its responses are sanitised. An operator key (no
  // owner) never takes any of this.
  key.hosted = access.hosted_mode === '1';
  key.plan = plan;
  key.allowedBands = allowedBandsFor(plan, access);
  key.strictBands = key.hosted;
  c.set('hostedCustomer', key.hosted);
  c.set('allowedBands', key.allowedBands);
  c.set('strictBands', key.strictBands);
  if (opts.quota !== false) {
    // Throws the 429 that names which budget ran out, before a single upstream
    // request is made.
    await accounts.enforce(store, user, access, clientIp(c.req.raw));
    // Counted the moment it is admitted rather than when it finishes: a request
    // whose upstream dies still spent the caller's turn.
    defer(c, accounts.noteRequestReceived(store, user.id).catch(() => {}));
  }
  key.user_id = user.id;
  key.account = { user, plan, access };
  return key;
}

async function context(store) {
  // Three independent reads. Awaited one after another they cost three D1
  // round trips of latency in front of every inference call; started together
  // they cost one. The catch() on each is not error handling -- it marks the
  // promise handled so a slower sibling failing after the first rejection is
  // not an unhandled rejection.
  const cfgP = requireConfig(store);
  const settingsP = repo.getSettings(store);
  const keysP = loadKeyPools(store);
  cfgP.catch(() => {});
  settingsP.catch(() => {});
  keysP.catch(() => {});
  const [cfg, settings, providerKeys] = await Promise.all([cfgP, settingsP, keysP]);

  const routable = routableConfig(cfg, settings);
  // The names this operator mapped themselves: the soft `auto` fallback is
  // never allowed to answer one (see router.js and inference.js).
  const localNames = new Set(localRoutes(settings).map((r) => r.alias));
  return {
    // A fallback saved under the retired dynamic names still means prism:
    // the operator's setting keeps working even though those spellings no
    // longer resolve as client-facing model names.
    cfg: { ...cfg, fallbackAlias: ['auto', 'fusion', 'dynamic', 'default'].includes(String(settings.fallback_alias || '').trim().toLowerCase()) ? 'prism' : (settings.fallback_alias || ''), ownOnly: settings.prism_own_only === '1', localNames },
    index: buildIndex(routable),
    providerKeys,
    // '' means adaptive, '0' off, a number pins the threshold (see hedgeAfterMs).
    hedge: settings.hedge_after_ms || '',
    // How a provider's key pool rotates: round_robin (the pointer's order) or
    // least_used (smallest share of its day first). See keypool.js.
    keyRotation: ['least_used', 'shuffle'].includes(settings.key_rotation) ? settings.key_rotation : 'round_robin',
    // Keep the upstream to ourselves: the caller is answered under the name it
    // asked for, with no provider, no real model id and no hop count. An
    // install that never set it behaves exactly as before.
    hide: settings.hide_upstream === '1',
    // The operator's saved router (null = the built-in profile weights).
    router: parseRouterConfig(settings.router)
  };
}

// The installer's pools, with the switch-off state they carry applied to routing
// before anything can pick from them. See applyKeyPools().
async function loadKeyPools(store) {
  return applyKeyPools(await repo.listProviderKeys(store));
}

// Aliases this install defines for itself, stored as JSON in settings.routes:
// [{alias, match, strategy}]. They are merged ahead of whatever the catalog
// carries, so an installer's own alias wins over a stored one of the same
// name. Managed from the panel's Settings tab.
export const ROUTE_STRATEGIES = ['round_robin', 'ordered', 'lowest_latency', 'quota_aware'];

// The bands a My model can be tagged with. A tag is how `prism` finds this
// model: prism picks a band per task (small/mid/strong), then serves from
// the My models tagged for that band, through their provider chains. One
// model may carry several tags — the same model can perform in two bands.
export const ROUTE_BANDS = ['strong', 'mid', 'small'];

export function normalizeBands(input) {
  const wanted = new Set((Array.isArray(input) ? input : []).map((b) => String(b || '').trim().toLowerCase()));
  return ROUTE_BANDS.filter((b) => wanted.has(b));
}

// The shape a custom service is stored in: what the installer typed, not the
// expanded catalog row (`key`, `tags`, `rpm`) that normalizeCustomProvider
// derives on every read -- so a later gateway can derive it better.
function storedCustom(p) {
  return {
    provider_id: p.provider_id, display_name: p.display_name, base_url: p.base_url, keyless: p.keyless, tier: p.tier,
    // The wire protocol this service speaks: 'openai' (default) or 'anthropic'.
    api: p.api || 'openai',
    // The ceiling the operator declared for this endpoint, in the catalog's
    // rpm/rpd shape. What makes a spent service visible to the router at all.
    rpm: p.rpm || null, rpd: p.rpd || null,
    models: p.models.map((m) => ({
      model_id: m.model_id, display_name: m.display_name, tools: m.tools, vision: m.vision, reasoning: m.reasoning,
      free: m.free, context_window: m.context_window, input_price: m.input_price, output_price: m.output_price,
      tier: (m.tags && m.tags[0]) || p.tier
    })),
    // Only when there are any, so a backup of a service saved before this
    // field existed comes back byte for byte.
    ...(p.declined && p.declined.length ? { declined: p.declined } : {})
  };
}

// The pairs mapped OFF in the panel's My models editor, per name.
//
// An off pair is deliberately absent from the alias's `match` list rather than
// filtered out later: nothing on the request path reads this setting at all, so a
// pair that is off simply does not exist for the router -- it takes no attempt,
// no turn in a rotation and no part in `auto`'s ranking. Keeping the pair here
// (instead of forgetting it) is what makes switching it back on one click, with
// its position in the chain remembered.
// New arrivals join the chain on their own. For every stored route, the
// pairs in the live catalog carrying a model the chain already names —
// under whatever spelling that provider uses — join the match list when
// they are neither already in it nor switched off there. Pairs are appended
// after the operator's own order, and nothing is ever removed here: taking
// a pair out is the Fetch-model button's job, done with the operator
// watching. Mutates the parsed stored list; the caller persists it when
// `joined` is non-empty.
export function autoJoinRoutes(settings) {
  let list;
  try { list = JSON.parse((settings && settings.routes) || '[]'); } catch (_) { return { list: [], joined: [] }; }
  if (!Array.isArray(list)) return { list: [], joined: [] };
  const offMap = mappingOff(settings);
  const joined = [];
  for (const r of list) {
    if (!r || typeof r.alias !== 'string' || typeof r.match !== 'string') continue;
    const alias = r.alias.trim();
    const on = r.match.split(',').map((p) => p.trim()).filter(Boolean);
    const baseIds = modelIdsIn(r.match);
    if (!alias || !on.length || !baseIds.length) continue;
    const onSet = new Set(on);
    const offSet = new Set(offMap[alias] || []);
    const added = sameModelPairsFor(baseIds).map((m) => m.pair)
      .filter((p) => !onSet.has(p) && !offSet.has(p));
    if (!added.length) continue;
    r.match = on.concat(added).join(', ');
    joined.push({ alias, added });
  }
  return { list, joined };
}

export function mappingOff(settings) {
  let raw;
  try { raw = JSON.parse((settings && settings.mapping_off) || '{}'); } catch (_) { return {}; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [alias, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    const pairs = list.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim());
    if (pairs.length) out[alias] = pairs;
  }
  return out;
}

export function localRoutes(settings) {
  let list;
  try { list = JSON.parse(settings.routes || '[]'); } catch (_) { return []; }
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const r of list) {
    if (!r || typeof r.alias !== 'string' || typeof r.match !== 'string') continue;
    const alias = r.alias.trim();
    const match = r.match.trim();
    if (!alias || !match) continue;
    // Rows saved before the rename say `first`; they mean `ordered`.
    const strategy = isOrdered(r.strategy) ? 'ordered' : (ROUTE_STRATEGIES.includes(r.strategy) ? r.strategy : 'round_robin');
    // Also answer to the model ids in the chain (see mergedAliases). On unless
    // the operator turned it off: a client that insists on the upstream id is
    // the common case, not the exception.
    const ids = r.ids !== '0';
    // A model of yours, as you describe it. The catalog says which services
    // carry it and what that provider charges; the operator says what the model
    // is called, what it costs on this gateway and how big its context is, and
    // that is what a customer reads. Empty when unset, so an install that only
    // maps names keeps the catalog's own figures.
    const meta = {
      title: String(r.title || '').slice(0, 80),
      desc: String(r.desc || '').slice(0, 200),
      ctx: Math.max(0, Math.round(Number(r.context) || 0)),
      price_in: Math.max(0, Number(r.price_in) || 0),
      price_out: Math.max(0, Number(r.price_out) || 0),
      // Declared supports: null when the operator never stated them, so the
      // listing can tell "not declared" from an honest "no".
      tools: r.tools === true || r.tools === '1' ? true : r.tools === false || r.tools === '0' ? false : null,
      vision: r.vision === true || r.vision === '1' ? true : r.vision === false || r.vision === '0' ? false : null,
      reasoning: r.reasoning === true || r.reasoning === '1' ? true : r.reasoning === false || r.reasoning === '0' ? false : null
    };
    // How much of this name's traffic each backend should take. Absent means
    // 1 -- the even spread -- so a chain with no weights behaves exactly as it
    // did before weights existed, and a pair the catalog later adds joins at
    // the neutral value instead of at the operator's lowest note.
    const weights = {};
    if (r.weights && typeof r.weights === 'object' && !Array.isArray(r.weights)) {
      for (const [pair, w] of Object.entries(r.weights)) {
        const key = String(pair || '').trim();
        if (!key) continue;
        const n = Number(w);
        if (!Number.isFinite(n)) continue;
        weights[key] = Math.max(1, Math.min(20, Math.round(n)));
      }
    }
    out.push({ alias, match, strategy, ids, order_rank: 0, source: 'local', weights, bands: normalizeBands(r.bands), ...meta });
  }
  return out;
}

// The catalog's aliases with this install's own merged in front, deduplicated
// by name so the local definition is the one that resolves.
//
// A mapping also answers to every real model id it names. Callers rarely adopt
// a name of yours: an SDK ships with a model list baked in, a teammate pastes
// the id from a provider's docs, and both ask for `deepseek-ai/DeepSeek-V4.1-
// Flash` rather than `deepseek`. Without this, that request resolves to the one
// service that spells the id exactly and loses the chain -- the failover, the
// rotation and the ordered fallback the operator just built. With it, the id
// resolves to the same chain as the name.
export function mergedAliases(cfg, settings) {
  const seen = new Set();
  const out = [];
  for (const a of localRoutes(settings).concat(cfg.aliases || [])) {
    if (seen.has(a.alias)) continue;
    seen.add(a.alias);
    out.push(a);
    if (a.source !== 'local' || !a.ids) continue;
    for (const id of modelIdsIn(a.match)) {
      if (seen.has(id)) continue;
      seen.add(id);
      // The weights travel with the chain: a client that insists on the
      // upstream id must get the same share of turns as one asking your name.
      out.push({ alias: id, match: a.match, strategy: a.strategy, ids: false, order_rank: 0, source: 'mapped-id', weights: a.weights, bands: a.bands || [] });
    }
  }
  return out;
}

// `provider/model-id` -> `model-id`. Split at the FIRST slash, because model
// ids carry their own (`deepseek-ai/DeepSeek-V4.1-Flash-1017`), and a
// provider is a single path segment.
export function modelIdsIn(match) {
  const out = [];
  for (const part of String(match || '').split(',')) {
    const p = part.trim();
    const at = p.indexOf('/');
    if (at === -1) continue;
    const id = p.slice(at + 1).trim();
    if (id && out.indexOf(id) === -1) out.push(id);
  }
  return out;
}

// One row per model, however many services carry it: the public page is about
// the model, not about which account serves it. The union of what every service
// offers is the honest description of the row -- the widest context, the lowest
// price, and a capability if any service has it.
function publicModelGroups(providers) {
  const byKey = new Map();
  for (const p of providers) {
    for (const m of p.models) {
      const key = m.key || m.model_id || '';
      if (!key) continue;
      let g = byKey.get(key);
      if (!g) {
        g = {
          key, name: m.display_name || m.model_id, ids: [], providers: 0, context: 0,
          free: false, tools: false, vision: false, reasoning: false,
          price_in: 0, price_out: 0, priced: false
        };
        byKey.set(key, g);
      }
      g.providers += 1;
      if (g.ids.indexOf(m.model_id) === -1) g.ids.push(m.model_id);
      g.context = Math.max(g.context, Number(m.context_window) || 0);
      g.free = g.free || !!m.free;
      g.tools = g.tools || !!m.tools;
      g.vision = g.vision || !!m.vision;
      g.reasoning = g.reasoning || !!m.reasoning;
      if (!m.free) {
        const i = Number(m.input_price) || 0;
        const o = Number(m.output_price) || 0;
        if (!g.priced) { g.price_in = i; g.price_out = o; g.priced = true; }
        else {
          g.price_in = Math.min(g.price_in, i);
          g.price_out = Math.min(g.price_out, o);
        }
      }
    }
  }
  return [...byKey.values()].sort((a, b) =>
    (Number(b.free) - Number(a.free)) || (b.providers - a.providers) || a.name.localeCompare(b.name));
}

// What a fresh install starts with: no gateway-wide fallback. A mapped name is a
// promise about which backends stand behind it, and a default that answers any
// unknown name with `auto` breaks that promise quietly. An operator who wants
// agents asking for arbitrary model ids to work sets it under Settings.
export const INSTALL_FALLBACK_ALIAS = '';

export function disabledSet(settings) {
  try {
    const list = JSON.parse(settings.disabled_providers || '[]');
    return new Set(Array.isArray(list) ? list : []);
  } catch (_) {
    return new Set();
  }
}

// Stored as JSON [[provider_id, model_id], ...]: model ids contain '/' and ':'
// (`nvidia/nemotron-3-ultra-550b-a55b:free`), so no single-separator join is
// unambiguous. Keyed by provider in memory so the filter is one lookup.
export function disabledModelMap(settings) {
  const out = new Map();
  let list;
  try { list = JSON.parse(settings.disabled_models || '[]'); } catch (_) { return out; }
  if (!Array.isArray(list)) return out;
  for (const pair of list) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') continue;
    const inner = out.get(pair[0]) || new Set();
    inner.add(pair[1]);
    out.set(pair[0], inner);
  }
  return out;
}

// What a /v1/models catalog row carries, in OpenRouter's shape: context as
// context_length, prices as per-token strings, capabilities and modalities.
// Only the fields the gateway's own catalog knows about are added; a model
// with no data still gets the row, just without the OpenRouter fields.
//
// The catalog stores USD per 1M tokens (that is what the panel and the
// public pricing page show); OpenRouter's `pricing.prompt` is USD per token,
// so the division happens here and nowhere else.
const PER_TOKEN = 1e-6;
function perToken(usdPerMillion) {
  const n = Number(usdPerMillion) || 0;
  return n === 0 ? '0' : String(Number((n * PER_TOKEN).toPrecision(6)));
}
function catalogFacts(m) {
  const out = {};
  const ctx = m.ctx != null ? m.ctx : m.context_window;
  if (ctx) out.context_length = ctx;
  if (m.input_price != null || m.output_price != null) {
    out.pricing = { prompt: perToken(m.input_price), completion: perToken(m.output_price) };
  }
  if (m.tools != null || m.vision != null || m.reasoning != null) {
    out.capabilities = { tools: !!m.tools, vision: !!m.vision, reasoning: !!m.reasoning };
  }
  if (m.vision) out.architecture = { input_modalities: ['text', 'image'], output_modalities: ['text'] };
  return out;
}

// The one filter every routing surface shares. A service switched off is
// removed from the routing index rather than filtered at attempt time, so it
// cannot be reached by an alias, a wildcard or a fallback either; a model
// switched off drops that (service, model) pair only, by the same argument.
function routableConfig(catalog, settings) {
  // The installer's own services join the catalog here, ahead of every
  // switch and alias, so they are routed, listed and switched off exactly
  // like a catalog service.
  const cfg = withCustomProviders(catalog, settings);
  const off = disabledSet(settings);
  const offModels = disabledModelMap(settings);
  const aliases = mergedAliases(cfg, settings);
  if (!off.size && !offModels.size) return { ...cfg, aliases };
  return {
    ...cfg,
    aliases,
    providers: cfg.providers
      .filter((p) => !off.has(p.provider_id))
      .map((p) => {
        const dead = offModels.get(p.provider_id);
        return dead && dead.size ? { ...p, models: p.models.filter((m) => !dead.has(m.model_id)) } : p;
      })
  };
}

async function requireConfig(store) {
  const cfg = await loadConfig(store);
  if (!cfg) {
    throw new HttpError(503, 'this gateway could not read its catalog from storage — check Settings in the admin panel', 'not_configured');
  }
  return cfg;
}

// The surface label the Activity tab filters on, derived from the path in one
// place. Auth rejections are logged before any handler runs, so they cannot
// take the label from the handler that would have served them.
function logFormat(path) {
  if (path.startsWith('/v1beta/models')) return 'gemini';
  if (path.startsWith('/v1/messages') || path === '/messages' || path === '/messages/count_tokens') return 'anthropic';
  if (path === '/v1/embeddings' || path === '/embeddings') return 'embeddings';
  if (path === '/v1/responses' || path === '/responses') return 'responses';
  return 'openai';
}

function parseJsonOrThrow(text) {
  try {
    const v = JSON.parse(text);
    if (!v || typeof v !== 'object') throw new Error('not an object');
    return v;
  } catch (_) {
    throw new HttpError(400, 'request body is not valid JSON');
  }
}

// Always says which provider and model served the request, on every surface
// and whether or not the body carries it. An admin reading a client's logs
// should never have to guess which of 27 services answered.
// True when the gateway chose the model rather than the caller naming it. In
// those cases the response must report what actually ran -- otherwise the
// caller is told "auto" answered and can never reproduce the result.
function substituted(via) {
  return via === 'auto' || via === 'fallback:auto' || via.startsWith('alias') || via.startsWith('fallback:');
}

// `usage` is only known up front on a JSON answer; a stream's headers are
// already on the wire when its usage arrives, so the stream's numbers live in
// the request log instead.
// `usage` is only known up front on a JSON answer; a stream's headers are
// already on the wire when its usage arrives, so the stream's numbers live in
// the request log instead.
//
// `hide` is Settings → Routing → "Hide upstream names from customers": a reseller's
// callers see their own usage and nothing else. The provider, the model behind
// the name, which hop answered and how many were tried all stay in this
// install -- in the request log, in the panel, in the health table -- and go no
// further than that.
// A key on a hosted install, owned by an account. The operator's own keys (no
// owner) keep the full operator surface even in hosted mode.
function isHostedCustomer(apiKey) {
  return !!(apiKey && apiKey.hosted && apiKey.user_id);
}

// The only name a hosted customer may ask for is `prism`. Everything else,
// including a real catalog id, a My-model name or a `prism:<profile>` spelling,
// is refused identically.
function hostedModelAllowed(name) {
  return String(name || '').trim().toLowerCase() === 'prism';
}

// One constant 404 for every refused name: the answer must not say whether the
// model exists here. Thrown before routing, so nothing upstream is called.
function assertHostedModel(apiKey, name) {
  if (!isHostedCustomer(apiKey)) return;
  if (hostedModelAllowed(name)) return;
  throw new HttpError(404, 'model not found', 'model_not_found');
}

// The name a response may carry. null means "keep the existing rule" (the
// caller named a model, or a substituted route reports what ran). A hosted
// customer always sees `prism`, whatever spelling it asked for.
function shownModel(apiKey, requested, hide) {
  if (isHostedCustomer(apiKey)) return 'prism';
  return hide ? requested : null;
}

// The plan's routing context, spread into routeOpts. Operator keys get an
// exempt paid authorizer; hosted customers are metered.
const EXEMPT_PAID = { exempt: true, async reserve() { return { ok: true, exempt: true }; }, async settle() {} };
const DENY_CUSTOMER_PAID = { async reserve() { return { ok: false, reason: 'wallet' }; }, async settle() {} };

function planRouteOpts(apiKey, c, opts = {}) {
  const out = {};
  if (opts.router) out.router = opts.router;
  const a = apiKey && apiKey.account ? apiKey.account.access : null;
  if (apiKey && apiKey.strictBands) {
    out.allowedBands = apiKey.allowedBands;
    out.strictBands = true;
  }
  if (a) {
    // Default '1' only where the setting was never saved and this is a hosted
    // install; an existing self-hosted install keeps its historical order.
    out.freeFirst = a.free_first_set ? a.free_first === '1' : a.hosted_mode === '1';
    out.hedgeToPaid = a.hedge_to_paid === '1';
    out.plan = apiKey.account.plan;
    // Free-plan traffic is limited to the unreserved share of the pool; Pro
    // gets all of it. Only on a hosted install, so a legacy one is unchanged.
    if (apiKey.account.plan === 'free' && a.hosted_mode === '1') out.freeReservePct = a.free_pool_reserve_pct;
  }
  const injected = c && typeof c.get === 'function' ? c.get('paidAuthorizer') : undefined;
  if (injected) out.paidAuthorizer = injected;
  else if (apiKey && apiKey.user_id && a) {
    // A real wallet: one atomic cap hold plus one credit hold per paid attempt.
    out.paidAuthorizer = createWalletAuthorizer({
      store: c.get('store'),
      userId: apiKey.user_id,
      access: a,
      promptTokens: Math.max(0, Number(opts.promptTokens) || 0),
      maxOutputTokens: Math.max(0, Number(opts.maxOutput) || a.max_output_tokens || 0),
      requestId: 'req_' + clockNow().toString(36) + '_' + Math.random().toString(36).slice(2, 10)
    });
  } else {
    out.paidAuthorizer = EXEMPT_PAID;
  }
  return out;
}

function servedHeaders(result, usage, hide = false, hosted = false) {
  const priced = usage ? priceUsage(usage, result.meta.model) : null;
  const numbers = priced ? {
    'x-tiermux-prompt-tokens': String(priced.prompt_tokens),
    'x-tiermux-completion-tokens': String(priced.completion_tokens),
    // What this turn cost the installer, and what the same tokens would
    // have cost at the catalog's list price. A free model answers 0 and a
    // non-zero list figure; the difference is the saving.
    'x-tiermux-cost-usd': String(priced.cost_usd),
    'x-tiermux-list-cost-usd': String(priced.list_usd)
  } : {};
  // A hosted customer sees its own token counts and nothing else: no provider,
  // no model behind the name, no band, no hop count, no upstream cost.
  if (hosted) return priced ? {
    'x-tiermux-prompt-tokens': String(priced.prompt_tokens),
    'x-tiermux-completion-tokens': String(priced.completion_tokens)
  } : {};
  if (hide) return numbers;
  return {
    'x-tiermux-provider': result.meta.provider_id,
    'x-tiermux-model': result.meta.model_id,
    'x-tiermux-route': result.via,
    ...numbers,
    // Which quality band answered. The client asked for `auto` and got a model
    // name back; the band is what says whether that name was a frontier model
    // or the last-resort small one the chain fell through to.
    ...(result.meta.tier ? { 'x-tiermux-tier': result.meta.tier } : {}),
    'x-tiermux-attempt': String(result.meta.attempt),
    // `1` when this turn stayed on the model that already holds the session.
    ...(result.meta.sticky ? { 'x-tiermux-sticky': '1' } : {}),
    // Which auto profile ranked this request, so "why did auto pick that"
    // is answerable from the response alone. Absent for a named model.
    ...(result.meta.profile ? { 'x-tiermux-profile': result.meta.profile } : {})
  };
}

function sseResponse(stream, extra) {
  return new Response(stream, {
    headers: {
      ...(extra || {}),
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      // Stops nginx and friends from buffering the stream into uselessness.
      'x-accel-buffering': 'no'
    }
  });
}

async function dedupLookup(keyId, rawBody, isStream) {
  if (isStream) return null;
  return getCached(await dedupKey(keyId, rawBody));
}

async function dedupStore(keyId, rawBody, status, body) {
  putCached(await dedupKey(keyId, rawBody), status, body);
}

function asAnthropicError(err) {
  if (err instanceof NoRouteError) {
    const e = new HttpError(404, err.message, err.code);
    return e;
  }
  return err;
}

// Usage numbers come from the provider's `usage` object. Content is never read.
function accountUsage(c, store, apiKey, usage) {
  if (!usage) return;
  // Deferred, never awaited: a token counter must not sit between the model's
  // answer and the client.
  defer(c, repo.recordApiKeyUsage(store, apiKey.id, usage.prompt_tokens || 0, usage.completion_tokens || 0));
  // The same numbers, against the account rather than the key: the budget is
  // per account, so a revoked key's spend still counts.
  if (apiKey.user_id) defer(c, accounts.noteTokens(store, apiKey.user_id, usage).catch(() => {}));
  defer(c, repo.maybePruneAccountUsage(store));
}

// A streamed paid answer settles when its usage arrives at the end. The
// executor attached the hold and its authorizer to the result for exactly this.
function settlePaidStream(result, usage) {
  const meta = result && result.meta;
  if (!meta || !meta.paid || !meta.paidAuthorizer) return;
  void Promise.resolve(meta.paidAuthorizer.settle(meta.paid, usage, false)).catch(() => {});
}

// The plan's ceilings on the request body itself, if this key belongs to an
// account. Operator keys are unlimited, exactly as before.
function applyAccountLimits(apiKey, body, surface, promptTokens) {
  if (!apiKey || !apiKey.account) return;
  accounts.applyLimits(body, limitsFor(apiKey.account.plan, apiKey.account.access), { surface, promptTokens });
}

// Routing state reaches storage on a timer, never per request (hard invariant
// 13). Piggybacks on the deferred bookkeeping every inference call already
// does, so there is no timer to keep alive on Workers.
export const STATE_FLUSH_MS = 30 * 1000;
let lastFlush = 0;
// Test seam: the flush throttle and the live-update subscribers are process
// state, and a test that asserts on flushes must start with both cleared.
export function resetAppCaches() { lastFlush = 0; subscribers.clear(); }
function flushState(c, store) {
  // A key this request just gave up on is written immediately rather than
  // riding the throttle: it happens once per credential, and every request
  // served before it lands spends one of a named model's three attempts on a
  // call that cannot succeed.
  const switched = drainPendingDisables();
  if (!switched.length && (!stateDirty() || clockNow() - lastFlush < STATE_FLUSH_MS)) return;
  lastFlush = clockNow();
  defer(c, persistSwitchedOffKeys(store, switched).then(() => repo.saveRoutingState(store, serializeState())));
  // Learned quota rides the same deferred flush. It is memory until here:
  // not one synchronous write on the request that observed it.
  const learned = pendingLearnedQuota();
  if (learned.length) {
    clearPendingLearnedQuota();
    defer(c, repo.upsertQuotaLearned(store, learned).catch(() => {}));
  }
}

// Moves verdicts that outlive a cooldown out of memory and into the provider's
// key row, where an isolate recycle and "clear health state" cannot undo them.
// Read-modify-write per provider, so a key the installer added while this was in
// flight keeps its value and place: only the named indexes change.
async function persistSwitchedOffKeys(store, switched) {
  if (!switched.length) return;
  const byProvider = new Map();
  for (const s of switched) {
    if (!byProvider.has(s.provider_id)) byProvider.set(s.provider_id, []);
    // Switched off by the gateway, so it gets a recheck clock: first ask in an
    // hour (see recheckSwitchedOffKeys), doubling from there.
    byProvider.get(s.provider_id).push({ ...(s.id ? { id: s.id } : { index: s.index }), off: true, why: s.reason, auto: true, tries: 0, retry_at: nextRecheckAt(0) });
  }
  for (const [providerId, flags] of byProvider) {
    await repo.setKeyFlags(store, providerId, flags).catch(() => {});
  }
}

/* ================= catalog auto-sync ================= */

// The catalog is a reference for presets and price/context, never a source of
// traffic: the operator still adds every service and key themselves. Both the
// entrypoints tick cron-sized intervals; these settings decide which of those
// ticks actually performs a fetch. A new model/provider found in the upstream
// catalog reaches this gateway within one cadence instead of waiting for a
// human to press Sync now.
export const CATALOG_SYNC_INTERVAL_MS = 5 * 60 * 1000;
export const CATALOG_AUTO_INTERVALS_H = ['6', '12', '24'];

// Pure so the cadence can be tested without a network or a store. A missing
// setting means the recommended default (6h); 'off' and blank mean never.
export function isCatalogSyncDue(settings, nowMs = clockNow()) {
  const stored = settings && settings.catalog_auto_sync_hours;
  // Only an absent setting means "recommended default". An explicitly saved
  // blank means off -- || would silently turn it back on.
  const raw = stored == null ? '6' : String(stored).trim().toLowerCase();
  if (raw === '' || raw === 'off' || raw === '0') return false;
  // Only the cadences the panel can save. A hand-edited store with some other
  // value must not silently turn into "every tick".
  if (CATALOG_AUTO_INTERVALS_H.indexOf(raw) === -1) return false;
  const hours = Number(raw);
  if (!Number.isFinite(hours) || hours < 1) return false;
  const last = Date.parse((settings && settings.catalog_last_auto_sync) || '');
  if (!Number.isFinite(last)) return true;
  return nowMs - last >= hours * 60 * 60 * 1000;
}

class CatalogSyncError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// One definition of "sync the catalog", shared by the Settings button and the
// scheduler. Every failure throws before a single setting is written, so a
// broken or half-paged catalog can never replace a working snapshot. The
// snapshot is applied in this isolate too, so new spellings join failover
// chains immediately rather than after the next cold start.
export async function syncCatalog(store, rawUrl) {
  const settings = await repo.getSettings(store);
  const chosen = String(rawUrl || settings.catalog_url || DEFAULT_CATALOG_URL).trim();
  let url = null;
  try { url = new URL(chosen); } catch { /* refused below */ }
  if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
    throw new CatalogSyncError('Catalog URL must be a valid http(s) URL', 400);
  }

  const getJson = async (target, label) => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    let res;
    try {
      res = await fetch(target, { headers: { accept: 'application/json' }, signal: ctl.signal });
    } catch (err) {
      throw new CatalogSyncError('Could not fetch the ' + label + ': ' + (err && err.message ? err.message : String(err)), 502);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new CatalogSyncError('The ' + label + ' answered HTTP ' + res.status, 502);
    try { return await res.json(); } catch { throw new CatalogSyncError('The ' + label + ' did not return JSON', 502); }
  };

  const raw = await getJson(url.href, 'catalog');
  const providersList = raw && Array.isArray(raw.providers) ? raw.providers : null;
  if (!providersList) throw new CatalogSyncError('Catalog carried no providers array', 400);

  // Two shapes. /catalog nests each provider's models. /providers is one row
  // per service, with /models as its sibling for the model rows — a provider
  // carries no models array there, so the sibling document is what says which
  // models belong to which service.
  let modelsList = null;
  const nested = providersList.some((p) => p && Array.isArray(p.models));
  if (!nested) {
    const modelsRaw = await getJson(modelsUrlFor(url.href), 'model list');
    modelsList = modelsRaw && Array.isArray(modelsRaw.models) ? modelsRaw.models : null;
    if (!modelsList) throw new CatalogSyncError('The model list carried no models array', 400);
  }
  const merged = modelsList
    ? providersList.map((p) => ({
        ...p,
        models: modelsList.filter((m) => m && String(m.provider_id) === String(p.provider_id))
      }))
    : providersList;

  const built = buildKnownSnapshot(merged);
  const configured = catalogConfig(providersList, modelsList);
  if (!configured.length) {
    throw new CatalogSyncError('Catalog carried no usable providers (every entry needs a base URL and at least one model)', 400);
  }
  const providerTotal = configured.length;
  const modelTotal = configured.reduce((n, p) => n + p.models.length, 0);
  const syncedAt = new Date().toISOString();

  // The stored config is what the Services tab lists and what inference routes
  // over: rewrite its providers from the catalog, keeping the operator's own
  // aliases and their services (those live in settings.custom_providers, in
  // front of this list). A provider that carries no models right now is kept
  // rather than dropped, so the Services tab shows the catalog's whole list.
  const keepAliases = [];
  try {
    const current = await repo.getConfig(store);
    if (current && Array.isArray(current.aliases)) keepAliases.push(...current.aliases);
  } catch (_) { /* a missing config row is replaced anyway */ }
  await repo.putConfig(store, {
    version: 1,
    generated_at: syncedAt,
    providers: configured,
    aliases: keepAliases
  });
  resetConfigCache();

  await repo.setSetting(store, 'catalog_snapshot', JSON.stringify(built.providers));
  await repo.setSetting(store, 'catalog_url', url.href);
  await repo.setSetting(store, 'catalog_synced_at', syncedAt);
  applyKnownSnapshot(built.providers);
  // New spellings of models already served join those chains now, so a
  // provider added upstream is in the failover list before anyone returns.
  const { list: routeList, joined } = autoJoinRoutes(settings);
  if (joined.length) {
    await repo.setSetting(store, 'routes', JSON.stringify(routeList));
  }
  bump('catalog');
  bump('providers');
  bump('models');
  return {
    ok: true, source: url.href, synced_at: syncedAt,
    providers: providerTotal, models: modelTotal,
    skipped_disabled: built.skippedDisabled, skipped_providers: built.skippedProviders,
    joined
  };
}

// Called by the Workers cron and the Node interval. Stamps the attempt even on
// failure so a broken URL is retried at the next cadence, not on every tick.
export async function runScheduledCatalogSync(store, nowMs = clockNow()) {
  await migrate(store);
  const settings = await repo.getSettings(store);
  if (!isCatalogSyncDue(settings, nowMs)) return { skipped: 'not_due' };
  try {
    const result = await syncCatalog(store, settings.catalog_url || DEFAULT_CATALOG_URL);
    const checkedAt = new Date().toISOString();
    await repo.setSetting(store, 'catalog_last_auto_sync', checkedAt);
    await repo.setSetting(store, 'catalog_auto_sync_error', '');
    return { ...result, auto: true, checked_at: checkedAt };
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    await repo.setSetting(store, 'catalog_last_auto_sync', new Date().toISOString());
    await repo.setSetting(store, 'catalog_auto_sync_error', message.slice(0, 300));
    return { skipped: 'failed', error: message };
  }
}

// The active health probe (src/probe.js) plus a flush of what it learned.
// Called by the Workers cron and the Node interval; safe to call any time.
export const PROBE_INTERVAL_MS = 5 * 60 * 1000;
export async function runProbe(store) {
  await migrate(store);
  await warmState(store);
  // Account tokens are refreshed here rather than probed: a probe of a Kiro
  // or Qoder account is a real generation that spends the account's own
  // credit, so their health is learned from served traffic, but an expiring
  // token is renewed before a caller can present it.
  await refreshDueTokens(store).catch(() => {});
  const results = await probeOpenCircuits(store);
  const benched = await recheckSidelinedPairs(store);
  const rechecked = await recheckSwitchedOffKeys(store);
  if (results.length || benched.length || rechecked.length) await flushRoutingState(store);
  return results.concat(benched, rechecked);
}

// Walks the account-service pools and refreshes every token set whose stored
// expiry is missing or within ten minutes of dying. The token layer
// single-flights, and a rotated set lands in the pool through the persister.
// A failure is left to the next tick: the request path's own 401 handling
// (park, then switch off) covers a genuinely dead account.
async function refreshDueTokens(store) {
  const settings = await repo.getSettings(store);
  const custom = parseCustomProviders(settings).filter((p) => p.api === 'kiro' || p.api === 'qoder');
  if (!custom.length) return 0;
  const pools = await repo.listProviderKeys(store);
  let refreshed = 0;
  for (const p of custom) {
    const row = pools.find((r) => r.provider_id === p.provider_id);
    if (!row) continue;
    const up = p.api === 'kiro' ? kiroUp : qoderUp;
    for (let i = 0; i < row.keys.length; i++) {
      const meta = row.meta[i] || {};
      if (meta.off) continue;
      const expires = meta.expires_at ? Date.parse(meta.expires_at) : 0;
      if (expires && expires - clockNow() > 10 * 60 * 1000) continue;
      try {
        await ensureAccountAccess({ providerId: p.provider_id, keyIndex: (row.ids && row.ids[i]) || i, token: row.keys[i], refresh: (t) => up.refreshAccount(t) });
        refreshed++;
      } catch (_) { /* retried on the next tick */ }
    }
  }
  return refreshed;
}

// The same flush, synchronously and unconditionally: for a Node process
// shutting down, and for tests.
export async function flushRoutingState(store) {
  lastFlush = clockNow();
  await persistSwitchedOffKeys(store, drainPendingDisables());
  const learned = pendingLearnedQuota();
  if (learned.length) {
    clearPendingLearnedQuota();
    await repo.upsertQuotaLearned(store, learned).catch(() => {});
  }
  await repo.saveRoutingState(store, serializeState());
}

// Warm a cold isolate/process from the last flush, once per store. A warm
// isolate's live verdicts are never overwritten; hydrate() refuses a non-empty
// map.
const warmed = new WeakSet();
async function warmState(store) {
  if (warmed.has(store)) return;
  warmed.add(store);
  try {
    hydrateState(await repo.loadRoutingState(store));
    // Learned limits are the other half of a warm start: a cold isolate that
    // forgets them spends a 429 re-learning a quota the database already knew.
    hydrateQuotaLearned(await repo.loadQuotaLearned(store));
  } catch (_) {
    // A missing or unreadable row is the cold-start case, not an error.
  }
}

// Who is calling: address, endpoint and user agent are the three facts that
// turn "a key was refused" into "this app on this machine was refused". The
// headers only, never a body and never a credential.
function clientOf(c) {
  try {
    const header = (name) => c.req.header(name) || '';
    const forwarded = String(header('x-forwarded-for')).split(',')[0].trim();
    const ip = header('cf-connecting-ip') || forwarded || header('x-real-ip');
    const ua = String(header('user-agent') || '').slice(0, 180);
    const where = c.req.method + ' ' + new URL(c.req.url).pathname;
    return [ip, where, ua].filter(Boolean).join(' · ').slice(0, 320) || null;
  } catch (_) {
    return null;
  }
}

function logRequest(c, store, apiKey, requestedModel, meta, extra) {
  flushState(c, store);
  const priced = extra.usage ? priceUsage(extra.usage, meta.model) : null;
  // Generation time and speed. latency_ms is time-to-first-byte; for a stream the
  // total since start less that is the generation span, for a non-stream the whole call is.
  // Both stay NULL unless the provider reported completion tokens -- without a
  // token count there is nothing to divide (embeddings, missing usage, 0-token
  // answers), and a row claiming a generation span that never happened is worse
  // than an empty one.
  const completion = priced ? priced.completion_tokens : 0;
  let genMs = null;
  let tokPerSec = null;
  if (completion > 0) {
    const startedMs = Date.parse(meta.started_at || '');
    const elapsed = Number.isFinite(startedMs) ? Math.max(0, clockNow() - startedMs) : 0;
    const span = extra.stream ? Math.max(0, elapsed - (meta.latency_ms || 0)) : (meta.latency_ms || elapsed || 0);
    if (span > 0) {
      genMs = span;
      tokPerSec = completion / (span / 1000);
    }
  }
  if (tokPerSec && meta.provider_id && meta.model_id) recordThroughput(meta.provider_id, meta.model_id, tokPerSec);
  defer(c, trimAfter(store, repo.insertRequestLog(store, {
    ts: meta.started_at || null,
    api_key_id: apiKey.id,
    requested_model: requestedModel,
    provider_id: meta.provider_id,
    model_id: meta.model_id,
    key_index: meta.key_index,
    attempt: meta.attempt,
    status: meta.status,
    latency_ms: meta.latency_ms,
    stream: extra.stream,
    format: extra.format,
    profile: meta.profile || null,
    prompt_tokens: priced ? priced.prompt_tokens : null,
    completion_tokens: priced ? priced.completion_tokens : null,
    cost_usd: priced ? priced.cost_usd : null,
    list_usd: priced ? priced.list_usd : null,
    gen_ms: genMs,
    tok_per_sec: tokPerSec,
    client: clientOf(c)
  })));
}

// Did the client ask to see the usage chunk on its stream? The surface strips
// stream_options before the body reaches the upstream (the gateway asks for
// usage on its own account), so the client's wish is read from the original
// request here and honoured at the other end of the pipe.
function wantsStreamUsage(body) {
  return !!(body && body.stream_options && body.stream_options.include_usage === true);
}

// Bounded growth, paid for by one request in fifty rather than by all of them.
function trimAfter(store, write) {
  return Promise.resolve(write)
    .then(() => repo.maybeTrimRequestLog(store))
    .catch(() => {});
}

// A failed request still carries the diagnostics that matter -- which provider
// was tried, how it failed, how long it took -- so the last attempt is what gets
// recorded. Same sanitised columns as a success: no bodies, no keys.
function logFailure(c, store, apiKey, requestedModel, err, extra) {
  flushState(c, store);
  const attempts = (err && err.attempts) || [];
  const last = attempts[attempts.length - 1] || {};
  defer(c, trimAfter(store, repo.insertRequestLog(store, {
    api_key_id: apiKey && apiKey.id,
    requested_model: requestedModel,
    provider_id: last.provider_id || null,
    model_id: last.model_id || null,
    key_index: last.key_index,
    attempt: attempts.length || 1,
    status: err && err.status ? err.status : (last.status || 502),
    latency_ms: last.latency_ms,
    stream: extra.stream,
    format: extra.format,
    fallback_reason: last.reason || null,
    error_code: (err && err.code) || null,
    client: clientOf(c)
  })));
}

// Bookkeeping must never sit between the model and the client. On Workers that
// means waitUntil; on Node the promise simply runs on its own.
function defer(c, promise) {
  // A test-injected collector wins: it is how deferred bookkeeping is awaited
  // instead of raced. See createApp.
  let injected;
  try { injected = c && typeof c.get === 'function' ? c.get('deferTo') : undefined; } catch (_) {}
  if (typeof injected === 'function') {
    injected(Promise.resolve(promise).catch(() => {}));
    return;
  }
  // c.executionCtx *throws* when there is no execution context rather than
  // returning undefined, which is exactly the case on the Node target -- so the
  // access itself has to be inside the try, not just the waitUntil call.
  const ctx = execCtx(c);
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(Promise.resolve(promise).catch(() => {}));
    return;
  }
  void Promise.resolve(promise).catch(() => {});
}


// Rolls the request log into what the dashboard charts: a 24-hour histogram,
// latency percentiles and a success rate. Percentiles rather than an average
// because one 30-second cold start drags a mean far enough to hide the median.
function summarize(rows) {
  const now = clockNow();
  const HOUR = 3600000;
  const buckets = new Array(24).fill(0);
  const failures = new Array(24).fill(0);
  const latencies = [];
  let ok = 0;
  let total = 0;

  for (const r of rows) {
    const t = Date.parse(r.ts);
    if (!Number.isFinite(t)) continue;
    const age = now - t;
    if (age < 0 || age > 24 * HOUR) continue;
    const slot = 23 - Math.floor(age / HOUR);
    if (slot < 0 || slot > 23) continue;
    total++;
    buckets[slot]++;
    const good = r.status >= 200 && r.status < 300;
    if (good) ok++; else failures[slot]++;
    if (r.latency_ms != null) latencies.push(r.latency_ms);
  }

  latencies.sort((a, b) => a - b);
  const pct = (p) => (latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] : 0);

  return {
    total_24h: total,
    success_rate: total ? Math.round((ok / total) * 100) : null,
    buckets,
    failures,
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99)
  };
}

const MASK_PREFIX = '\u2022';

function maskKey(key) {
  const s = String(key || '');
  return s.length <= 4 ? MASK_PREFIX.repeat(4) : MASK_PREFIX.repeat(8) + s.slice(-4);
}

// The pool as the panel sees it: masked value, the installer's own name for the
// account, and the two very different reasons a key is not being used right now
// -- parked until a cooldown expires, or switched off because the service kept
// refusing to accept it.
function keyChips(entry, health) {
  if (!entry) return [];
  const seen = new Map(((health && health.keys) || []).map((k) => [k.key_index, k]));
  const meta = entry.meta || [];
  const nowMs = clockNow();
  return entry.keys.map((value, i) => {
    const m = meta[i] || {};
    const id = (entry.ids || [])[i] || null;
    // Health is keyed by the stable id; fall back to position for a row
    // without ids (an older test fixture).
    const k = (id && ((health && health.keys) || []).find((x) => x.key_id === id)) || seen.get(i);
    return {
      index: i,
      id,
      masked: maskKey(value),
      label: m.label || '',
      // Account services: the login identity and the session expiry, so the
      // chip reads "the account" rather than a masked blob.
      account: m.account || '',
      expires_at: m.expires_at || null,
      off: !!m.off,
      why: m.why || '',
      // Switched off by the gateway rather than the installer: it is asked
      // again on its own at `retry_at`, and comes back on its own if accepted.
      auto: !!m.auto,
      retry_at: m.retry_at || null,
      tries: m.tries | 0,
      parked_until: k && k.cooldown_until && Date.parse(k.cooldown_until) > nowMs ? k.cooldown_until : null,
      rejected: !!(k && k.dead_count)
    };
  });
}

// The panel never receives a provider key in full, so a save round-trips masked
// entries. Each one is resolved back to the stored key it stands for, matched on
// the last four characters and consumed at most once -- without this, adding a
// second key would silently overwrite the first with the string of dots that
// represented it on screen.
//
// The switch is only ever moved by an entry that asks for it (`off: true` to
// switch off, `enable: true` to switch back on) rather than by the absence of
// one. A panel left open on a stale pool therefore cannot switch a key back on
// by renaming a neighbour, which matters because switching one back on means
// putting a rejected credential back on the wire.
export function resolvePool(incoming, stored) {
  const pool = ((stored && stored.keys) || []).slice();
  const meta = (((stored && stored.meta) || []).slice()).map((m) => ({ ...m }));
  const ids = ((stored && stored.ids) || []).slice();
  const out = [];
  for (const raw of incoming || []) {
    const entry = typeof raw === 'string' ? { value: raw } : (raw || {});
    const value = String(entry.value || '').trim();
    // A stable id is unambiguous even when two credentials share their last
    // four characters, so the panel's preferred handle is the id. A mask
    // without an id still resolves by suffix for older clients and tests.
    if (entry.id) {
      const byId = ids.indexOf(String(entry.id));
      if (byId !== -1) {
        const [value_] = pool.splice(byId, 1);
        const [meta_] = meta.splice(byId, 1);
        ids.splice(byId, 1);
        out.push(applyPoolSwitch(entry, value_, meta_));
        continue;
      }
    }
    if (!value) continue;
    if (value[0] !== MASK_PREFIX) {
      // A pasted key arrives bare; its account identity, if the client knows
      // one (the token-test reply names the login), rides along.
      out.push({ v: value, label: entry.label, off: !!entry.off, ...(entry.account ? { account: entry.account } : {}) });
      continue;
    }
    const tail = value.slice(-4);
    const at = pool.findIndex((k) => String(k).slice(-4) === tail);
    if (at === -1) continue;
    // A mask matching nothing stored is dropped rather than saved as literal
    // dots: it can only mean the key it referred to is already gone.
    const [value_] = pool.splice(at, 1);
    const [meta_] = meta.splice(at, 1);
    if (ids.length) ids.splice(at, 1);
    out.push(applyPoolSwitch(entry, value_, meta_));
  }
  return out;
}

// The switch moves only on an explicit ask: `off: true` switches off,
// `enable: true` (or `off: false`) switches on, and saying nothing keeps
// whatever storage held. A stale panel therefore cannot put a rejected
// credential back on the wire by renaming its neighbour.
function applyPoolSwitch(entry, value_, meta_) {
  let off = !!(meta_ && meta_.off);
  if (entry.off === true) off = true;
  else if (entry.enable === true || entry.off === false) off = false;
  // The installer's own switch-off is not rechecked; the gateway's keeps its
  // clock. Nothing said leaves whichever it was.
  const auto = off && entry.off !== true && !!(meta_ && meta_.auto);
  return {
    v: value_,
    label: entry.label === undefined ? (meta_ && meta_.label) || '' : entry.label,
    off,
    why: (meta_ && meta_.why) || '',
    auto,
    retry_at: auto ? (meta_ && meta_.retry_at) || '' : '',
    tries: auto ? (meta_ && meta_.tries) | 0 : 0,
    // The rotation's identity and expiry survive a masked round-trip.
    account: (meta_ && meta_.account) || '',
    expires_at: (meta_ && meta_.expires_at) || ''
  };
}

function hasImageContent(messages) {
  for (const m of messages || []) {
    if (!Array.isArray(m.content)) continue;
    for (const b of m.content) if (b && b.type === 'image_url') return true;
  }
  return false;
}

function hasAnthropicImage(messages) {
  for (const m of messages || []) {
    if (typeof m.content === 'string') continue;
    for (const b of m.content) if (b && b.type === 'image') return true;
  }
  return false;
}

// Does this conversation already carry a tool exchange? Only a round-trip can
// trip a provider that cannot sustain an agent loop (Gemini's thought
// signatures, keyless proxies that empty-stream on tool history), so this --
// not merely "tools were declared" -- is what turns on tool-loop health
// tracking and the failover exception for it.
function hasOpenAIToolHistory(messages) {
  for (const m of messages || []) {
    if (m.role === 'tool') return true;
    if (Array.isArray(m.tool_calls) && m.tool_calls.length) return true;
  }
  return false;
}

function hasAnthropicToolHistory(messages) {
  for (const m of messages || []) {
    if (typeof m.content === 'string') continue;
    for (const b of m.content || []) {
      if (b && (b.type === 'tool_use' || b.type === 'tool_result')) return true;
    }
  }
  return false;
}

// The same approximation for the OpenAI and Responses shapes, used only to
// keep a prompt away from a model whose window it cannot fit. Serialising the
// whole thing over-counts JSON punctuation, which errs on the safe side.
function estimatePromptTokens(body) {
  const parts = { messages: body.messages, input: body.input, instructions: body.instructions, system: body.system, tools: body.tools };
  let chars = 0;
  try { chars = JSON.stringify(parts).length; } catch (_) { return 0; }
  return Math.max(1, Math.ceil(chars / 4));
}

// A deliberate approximation, and labelled as one. Counting exactly would mean
// shipping a tokenizer per model family; Claude Code uses this only to decide
// when to compact, and its own fallback is an equally rough estimate.
function estimateTokens(body) {
  let chars = anthropic.flattenSystem(body.system).length;
  for (const m of body.messages || []) {
    if (typeof m.content === 'string') chars += m.content.length;
    else for (const b of m.content || []) {
      if (b && b.type === 'text') chars += (b.text || '').length;
      else if (b && b.type === 'tool_result') chars += JSON.stringify(b.content || '').length;
      else if (b && b.type === 'tool_use') chars += JSON.stringify(b.input || {}).length;
    }
  }
  for (const t of body.tools || []) chars += JSON.stringify(t).length;
  return Math.max(1, Math.ceil(chars / 4));
}

/* ================= public site helpers ================= */

// Where to go after sign-in: only a path inside this panel. An absolute URL
// would turn the login form into an open redirect.
function safeNext(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s.startsWith('/panel') || s.startsWith('//') || s.includes('://')) return '';
  return s.slice(0, 500);
}

// The address a visitor actually used. Behind a reverse proxy `request.url` can
// carry the internal host and scheme, which would print the wrong base URL on
// every example the site shows.
function requestOrigin(request) {
  let url;
  try { url = new URL(request.url); } catch (_) { return ''; }
  const proto = request.headers.get('x-forwarded-proto');
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  const scheme = proto ? proto.split(',')[0].trim() : url.protocol.replace(':', '');
  return scheme + '://' + (host || url.host);
}

function siteInfo(settings, request) {
  return {
    name: String(settings.site_name || 'TierMux Gateway').slice(0, 48),
    origin: requestOrigin(request)
  };
}

// The landing page's numbers, counted from the catalog the ROUTER uses: a
// service or model switched off in the panel is not advertised on the front
// page either.
function catalogStats(cfg, settings) {
  const effective = withCustomProviders(cfg || { providers: [], aliases: [] }, settings);
  const off = disabledSet(settings);
  const offModels = disabledModelMap(settings);
  let providers = 0;
  let models = 0;
  let free = 0;
  let example = '';
  for (const p of effective.providers) {
    if (off.has(p.provider_id)) continue;
    const dead = offModels.get(p.provider_id);
    let counted = 0;
    for (const m of p.models) {
      if (dead && dead.has(m.model_id)) continue;
      models++;
      counted++;
      if (m.free) free++;
      if (!example) example = p.provider_id + '/' + m.model_id;
    }
    if (counted) providers++;
  }
  return { providers, models, free, example };
}

// What the panel receives about access settings: everything except the payment
// secret, replaced by whether one exists.
function accessPayload(a) {
  const { paystack_secret, ...rest } = a;
  // The cap windows, resolved the way enforcement resolves them, so the panel
  // draws a switch that is on only when a ceiling is actually being applied.
  return { ...rest, caps: tokenCaps(a), paystack_configured: !!paystack_secret };
}

// Who is asking. Cloudflare sets cf-connecting-ip; a reverse proxy in front of
// the Docker target is expected to set x-forwarded-for.
function clientIp(request) {
  const h = request.headers;
  const cf = h.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const fwd = h.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return String(h.get('x-real-ip') || 'unknown').trim();
}

// Gemini's SDKs present the key as `x-goog-api-key` (or `?key=`), not as a
// bearer token. Folding it into the Authorization header here means the whole
// credential path below -- hashing, the key cache, quotas, suspended accounts --
// is the same one the other surfaces use, with no second authentication route
// to keep in step.
function geminiAuthorized(c, request) {
  const direct = (c.req.header('x-goog-api-key') || c.req.query('key') || '').trim();
  if (!direct) return request;
  const headers = new Headers(request.headers);
  headers.set('authorization', 'Bearer ' + direct);
  return new Request(request.url, { method: request.method, headers });
}

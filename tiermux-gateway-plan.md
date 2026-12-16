# TierMux Gateway — Distributable OpenAI + Anthropic Proxy (Final Plan)

> Status: planning artifact. No feature code, schema change, or deployment is performed by saving this file. Implementation starts only after separate instruction.

## 1. Core Architecture

TierMux = **control plane only** (D1: admin config + admin keys; public `GET /api/gateway-config`). It NEVER proxies distributed inference. The Gateway is a **fully separate, self-installable package** (own repo/deployable unit, own admin panel, own auth) — comparable in shape to OmniRoute/9Router. Each installation runs with an admin-created login and its own generated API keys, and does all inference with THEIR OWN provider keys (BYOK) on THEIR OWN quota / storage / providers. The only outbound request from an installed Gateway to TierMux is the config fetch — TierMux remains the single source of truth for the provider/model catalog; the Gateway never manages that list itself.

```
TierMux (control plane: D1, admin config, admin keys, provider/model catalog)
   │  PUBLIC CONFIG ONLY (versioned + cached)
   ▼
Gateway Package (installed by end user — Cloudflare Worker+D1 OR Docker/Node+SQLite)
   Admin Panel (login, API key management, provider-key BYOK entry, read-only catalog view)
   Router | Alias | KeyPool | Fallback | CircuitBreaker | Adapters
   → Provider A / B / C (the installer's own keys)
```

Hard separation: TierMux never proxies inference traffic for distributed gateways. An installed Gateway's API keys, provider quota, prompts, responses, tool calls, conversations, routing state, storage, and inference traffic all stay inside that installation's own infrastructure. The only relationship with TierMux is the public gateway configuration fetch. TierMux owns the provider/model catalog; the Gateway only ever displays it and lets the installer attach their own keys against it.

## 2. Part A — Central TierMux Control Plane

### Database Schema
`providers` — add:
- `gateway_enabled INTEGER NOT NULL DEFAULT 0`
- Gateway provider selection: `gateway_enabled = 1 AND enabled = 1`

`gateway_routes`:
```
gateway_routes (
  id,
  alias,
  match,
  strategy DEFAULT 'round_robin',
  order_rank,
  enabled,
  created_at
)
```
Purpose: aliases, model combinations, ordered fallback candidates, routing strategies.

`error_logs`:
```
error_logs (
  id,
  ts,
  worker,
  provider_id,
  model_id,
  stage,
  status,
  error_code,
  latency_ms,
  attempt,
  detail
)
```
Error-log security: NEVER store API keys, Authorization headers, request body, prompt, response body, tool payload, or provider secrets. `detail` must contain only sanitized diagnostic information.

### Central Gateway Config API
New: `GET /api/gateway-config` — public GET + CORS.

Response:
```json
{
  "version": 17,
  "generated_at": "2026-08-23T00:00:00Z",
  "providers": [
    {
      "provider_id": "openrouter",
      "base_url": "https://...",
      "keyless": false,
      "models": [
        { "model_id": "xxx", "key": "xxx", "free": false, "tools": true, "vision": true, "tags": [] }
      ]
    }
  ],
  "aliases": [
    { "alias": "fast", "match": "openai/*", "strategy": "round_robin" }
  ]
}
```

Must NOT contain: API keys, admin credentials, secrets, private configuration, or user information.

Query: only `providers.gateway_enabled = 1 AND providers.enabled = 1` and their enabled models. The model `key` is generated through the existing `normalizeModelKey()` from `finderScan.js`.

Caching: `Cache-Control: public, max-age=60`; `ETag: "<config-version/hash>"`; use conditional requests where appropriate.

Versioning: every config must contain `version` and `generated_at`. Version increases whenever gateway-relevant configuration changes.

### Admin UI
Add:
- Provider **Gateway Enabled** toggle (reuse existing provider update pattern).
- **Gateway Routes**: admin can create/edit alias, define match, choose strategy, define order, enable/disable route.
- **Provider/model details**: show provider gateway status, models, tools, vision, free, tags, normalized key.
- **Error Logs**: admin can view timestamp, worker, provider, model, stage, status, error code, latency, attempt, sanitized detail.

### Continuous Provider Coverage
Two separate freshness problems, already solved differently:
- **New models on an already-configured provider** — solved today by the existing `finder_sources` auto-sync (`auto_add`/`auto_remove`/`auto_update`, nightly scan, health guard with auto-disable + alert on repeated failure — see `autoSync.js`). No new work needed; the Gateway automatically inherits this freshness since it reads the same `providers`/`models` tables.
- **A brand-new provider that has no `finder_source` yet** — still requires a human to notice it exists and configure it. To keep this from bottlenecking on one admin: accept community-submitted provider suggestions (name, base_url, docs link — reviewed before a `finder_source` is created, not auto-trusted), and optionally cross-check known public aggregator/provider lists on a schedule to surface new candidates for review. Either way, a new provider only ever becomes admin-*suggested*, never admin-*bypassed* — quality control stays manual.

This split matters for the Gateway specifically because `ProviderAdapter` only needs an OpenAI-compatible `base_url` — adding a new provider to the catalog is a **data-only change**, no Gateway code or redeploy required, and every installed Gateway picks it up on its next ~5-minute config poll. The one exception is a provider with a genuinely different API shape (native Gemini, native Bedrock) — those need real adapter code, not just a catalog entry, and should be tracked as separate adapter work rather than assumed to come for free. Keep `gateway_enabled` as the quality gate: the Model Finder catalog can grow broadly, but only vetted, stable providers get flipped on for Gateway installs.

## 3. Part B — Distributed Gateway (standalone package)

Package: `tiermux-gateway` — a **fully standalone, installable product**. No imports from the main TierMux admin app at runtime. It ships with its own admin panel (login + API key management), and runs identically from one codebase on either of two supported deploy targets:

- **Cloudflare Workers + D1** — zero-infra, `wrangler deploy`, free tier friendly.
- **Docker / Node + SQLite** — self-hostable on any VPS/server, `docker compose up`, matches the OmniRoute/9Router-style self-host experience.

To keep one codebase across both runtimes, the HTTP layer is written against **Hono** (runs unmodified on Workers and on Node via `@hono/node-server`). Persistence goes through a small storage interface — but here the two backends aren't as different as they look: **D1's engine is SQLite**, so the same schema and mostly the same SQL run on both targets; only the driver differs (D1's binding API vs `better-sqlite3`/`node:sqlite`). This is a stronger unification than KV would have given — KV is a flat blob store with no natural relational shape and ~60s eventual global consistency, a poor fit for admin auth and per-key usage counters that need row-level updates and read-your-write consistency. See [Storage Abstraction](#storage-abstraction). Everything else (routing, adapters, panel UI, auth) is runtime-agnostic and shared.

Folder layout:
```
gateway/
├── src/
│   ├── app.js                 # Hono app: /v1/*, /panel/*, shared across both targets
│   ├── router.js               # Router | Alias | Fallback | CircuitBreaker
│   ├── keypool.js
│   ├── providers/
│   │   ├── openai.js
│   │   └── anthropic.js
│   ├── auth.js                  # admin login + API key issue/verify (storage-agnostic)
│   ├── panel/                   # admin panel UI (login, dashboard, keys, provider keys)
│   └── store/
│       ├── schema.sql           # shared SQLite-dialect schema (D1 and SQLite both consume this)
│       ├── interface.js         # storage contract both backends implement
│       ├── d1-store.js          # Cloudflare D1 backend
│       └── sqlite-store.js      # Node/Docker SQLite backend
├── worker-entry.js              # Cloudflare Worker entrypoint (binds d1-store)
├── node-entry.js                # Node entrypoint (binds sqlite-store)
├── wrangler.toml
├── Dockerfile
├── docker-compose.yml
├── README.md
```

### Cloudflare Deploy Target
`wrangler.toml`:
- `name = "tiermux-gateway"`
- D1 binding: `GW_DB`
- Use current appropriate Cloudflare compatibility date.

**Primary install path is a one-click "Deploy to Cloudflare" button** (`https://deploy.workers.cloudflare.com/?url=<repo>`) — this forks the repo into the installer's GitHub, provisions the D1 database declared in the Wrangler config, and deploys, entirely from the browser. It does **not** run migrations on its own: Cloudflare only creates the resource and fills in its ID. That is exactly why migrations are applied by the app at startup (see [Schema Migrations](#schema-migrations)) rather than by a deploy-time `wrangler d1 migrations apply` in `package.json` — the app-applied path is the only one that also covers the Docker/Node target and every later update. Assuming a local `wrangler` CLI (and therefore Node/npm) is already installed is not a safe default — most installers, including non-developers, won't have it. `wrangler deploy` from a cloned repo stays documented in the README as the advanced/manual path, not the default instructions.

Confirmed against Cloudflare's own docs (checked 2026-08-25, sources below) — this is genuinely the right pick, not just the most convenient-looking one:
- The button reads the repo's Wrangler config and auto-provisions whatever bindings it declares (D1, KV, R2, Durable Objects, Queues), filling in the generated resource IDs itself.
- It also configures **Workers Builds (CI/CD)** on the newly forked repo — every future push to its production branch auto-builds and auto-deploys. This is what makes the "Sync fork → auto-redeploy" claim in Update / Upgrade Strategy above true, not just assumed.
- Two constraints the `tiermux-gateway` template repo must satisfy for the button to work: it must be **public** on GitHub or GitLab (private repos aren't supported), and `wrangler.toml` must ship default values for resource names/IDs.

Sources: [Deploy to Cloudflare buttons](https://developers.cloudflare.com/workers/platform/deploy-buttons/), [Deploy to Cloudflare button changelog](https://developers.cloudflare.com/changelog/2025-04-08-deploy-to-cloudflare-button/), [Workers Builds: integrated CI/CD](https://blog.cloudflare.com/workers-builds-integrated-ci-cd-built-on-the-workers-platform/).

### Docker / Node Deploy Target
- `Dockerfile` builds `node-entry.js` on `@hono/node-server`.
- `docker-compose.yml` mounts a volume for the SQLite file (`/data/gateway.db`) so state survives container restarts.
- Config via env vars: `PORT`, `DATA_DIR` (SQLite file location) — mirrors the Workers binding shape so the two entrypoints stay thin.
- No other runtime dependency (no Redis, no Postgres) — SQLite is enough at single-install scale, and it's the same engine D1 runs on, so `store/schema.sql` is genuinely shared, not just similar.
- `docker compose up` is reasonable as the *primary* path here specifically because this target's audience already runs a VPS/server (Docker is a standard baseline for self-hosters, matching OmniRoute/9Router's own assumption). For installers without a VPS, also offer one-click deploy buttons to a PaaS that builds directly from the same `Dockerfile` (e.g. Railway/Render/Fly.io) — no local tooling required there either, just a browser and a platform account.

### Storage Abstraction
Both backends implement the same interface over one shared SQLite-dialect schema (`store/schema.sql`), five logical tables:
- `config` — `version`, `providers`, `aliases`, `generated_at` (last known valid central config)
- `settings` — `configured`, `config_url`, `config_version`, `strategy_defaults`
- `provider_keys` — `provider_id -> [key1, key2, key3]` (installer's own BYOK credentials)
- `state` — routing state: `provider/key: fail_count, success_count, opened_at, cooldown_until, last_error, key_pointer`
- `auth` — the single admin account (`username`, `password_hash`) and the list of issued API keys (`id`, `name`, `key_hash`, `created_at`, `last_used_at`, `revoked`, `rate_limit_rpm`, `rate_limit_rpd`, `request_count`, `prompt_tokens`, `completion_tokens`)

Password and API-key hashing must use a runtime-portable primitive available natively on both Workers and Node (e.g. PBKDF2/SHA-256 via Web Crypto / `crypto.subtle`) — no native-binding hashing libraries (bcrypt), since those complicate the Workers target.

### Schema Migrations
Moving to D1/SQLite means schema changes need a real migration story (KV never needed one — it's schema-less). Keep this consistent with the "installer never runs a CLI command" rule from Update / Upgrade Strategy below: migrations are applied **by the app itself, at startup**, not by asking the installer to run `wrangler d1 migrations apply` or any equivalent.
- Numbered, additive migration files ship inside the codebase (`migrations/0001_init.sql`, `migrations/0002_add_rate_limit.sql`, …).
- A `schema_version` row tracks what's already applied. On every cold start (Worker isolate spin-up, or Node process boot, before it starts serving requests) the app checks this against the migrations it ships with and applies whatever's pending, in order. Same code path on both targets — no D1-only or SQLite-only migration logic.
- Migrations are additive only: never drop or destructively rewrite a column that existing installs may already have data in. An update must never lose the admin account, provider keys, issued API keys, or usage counters already stored.
- This means a code update (Sync Fork click, or `docker compose pull && up`) and a schema update are the same action from the installer's point of view — they never separately think about "did the database also update."

### Install & Auth Flow
Endpoints: `GET/POST /panel/install` (first run only), `GET/POST /panel/login`, `/panel/*` (dashboard, protected).

First run (single admin, matches OmniRoute/9Router's install step):
1. Installer opens the panel; no admin exists yet → redirected to `/panel/install`.
2. Sets an admin **username + password**.
3. Enters the TierMux remote config URL; Gateway validates and stores it (see Config Fetch below).
4. Install locks — `/panel/install` 404s/redirects to `/panel/login` from then on.
5. Installer logs in with the admin account (signed, HttpOnly session cookie — same mechanism on both deploy targets since it's stateless and doesn't depend on D1 vs SQLite).

From the panel, the admin:
- Enters/updates provider BYOK keys (`provider_keys` namespace).
- Views the provider/model catalog **read-only**, pulled from the cached central config — the panel never lets the admin edit providers/models, that stays owned by TierMux.
- Generates and revokes API keys, optionally with a per-key rate limit (see below).
- Views provider health, latency, and per-key usage/cost on the analytics dashboard (see Panel Analytics & Status below).

### API Key Management
- Only the logged-in admin can create or revoke API keys — there are no separate user accounts in v1 (single admin per install, matching the earlier decision to keep this simple).
- Creating a key: admin gives it a name (e.g. "Claude Code — laptop") and, optionally, a per-key rate limit (`rate_limit_rpm`/`rate_limit_rpd`); the **full key is shown exactly once**, at creation time, then only ever displayed masked (`tmx_••••••••abcd`) afterward — same rule as provider keys.
- Stored as a salted hash (`key_hash`), never the raw key.
- `last_used_at` is updated on successful auth, without logging the key itself.
- `/v1/*` requires `Authorization: Bearer <api_key>` matched against any non-revoked stored hash. No default "open mode" — an unauthenticated Gateway install simply cannot serve `/v1/*` until at least one key exists.

### Per-Key Rate Limiting & Usage Tracking
- Each API key optionally carries its own `rate_limit_rpm`/`rate_limit_rpd`, enforced independently of provider-level 429 handling — this protects against a single leaked/misused key, which a provider-level circuit breaker would never catch (the provider side looks completely healthy). Checked from the in-memory state used for routing, same non-storage-backend-per-request rule as everything else.
- Every successful request increments that key's `request_count`, `prompt_tokens`, `completion_tokens` (read from the provider's `usage` object in the response) — never the prompt/response content itself, so this stays inside the existing "never log request/response bodies" invariant.
- These counters back the panel's per-key usage view (see Panel Analytics & Status below) and an **estimated cost** figure, computed client-side in the panel from `tokens × model input_price/output_price` already present in the cached central catalog — no new pricing data needs to be fetched or stored.

### Panel Analytics & Status
A dashboard page in the panel, built entirely from data the Observability section already allows (`request_id`, `model`, `selected_provider`, `key_index`, `attempt`, `status`, `latency`, `fallback_reason`, `error_code` — never prompt/response/key content), plus the per-key counters above:
- Provider/model health: current circuit-breaker state per provider (`CLOSED`/`OPEN`/`HALF-OPEN`), `fail_count`/`success_count`, `cooldown_until`.
- Latency: recent request latency, at minimum p50/p95/p99 over a rolling window.
- Per-key usage: request count, token usage, estimated cost, `last_used_at`, all per issued API key.
- This view reads local in-memory/storage-backend state only — nothing here is sent to TierMux, consistent with the Privacy/Independence section.

### Config Fetch + Cache Strategy
Gateway periodically checks `REMOTE_CONFIG_URL` (recommended refresh ~5 minutes). Inference must not depend on TierMux being online.

Policy:
- Fresh config → use it.
- Fetch fails → use last valid config.
- Fetched config malformed → reject it, keep last valid config.
- No valid config ever exists → return configuration/setup error.

Therefore: TierMux temporary downtime must NOT break an already configured user's Gateway.

### Config Schema Validation
Do not accept config merely because JSON parses. Validate: `version`, `generated_at`, `providers[]` (`provider_id`, `base_url`, `models[]` (`model_id`, `key`)), `aliases[]` (`alias`, `match`, `strategy`). Invalid schema → DO NOT overwrite the stored `config` row; keep the previous valid version. (Earlier drafts called this the `gateway:config` KV key; the store is the `config` table now — see [Storage Abstraction](#storage-abstraction).)

### Routing Modules
Architecture: `Request → Router → Alias / Model Resolution → Candidate Providers → KeyPool → CircuitBreaker → ProviderAdapter → Provider`.

Modules: `Router`, `Alias`, `KeyPool`, `Fallback`, `CircuitBreaker`, `ProviderAdapter`.

### Routing Precedence (locked)
1. exact alias
2. exact `model_id`
3. normalized model key
4. wildcard match
5. configured fallback
6. no match → 404

Within the same priority, `order_rank` determines ordering.

### Match Format
Support patterns such as: `gpt-4o`, `openai/*`, `deepseek/*`, `anthropic/*`. Exact matches always beat wildcard matches. Ambiguous matches must be deterministic. Never depend on object/property iteration order.

### Routing Strategies
v1: `round_robin`, `shuffle`, `weighted`, `ordered`, `fallback`.
Future: `cost-aware`, `sticky sessions`, `latency/least-busy` improvements.

### Capability Filtering
Before selecting a provider, inspect request requirements:
- If request requires `tools` → exclude models with `tools = false`.
- If request contains image/multimodal input → require `vision = true`.

This prevents obviously incompatible providers from being selected.

### Key Pool
Deterministic rotation: `key-1 → key-2 → key-3 → key-1`. Never randomly select keys. Maintain a pointer in routing state. Advantages: deterministic, debuggable, predictable, easy to reproduce failures.

### 429 Policy
429 should primarily be treated as key-level failure:
```
key-1 → 429
  ↓ cooldown key-1
  ↓ key-2
```
Do not immediately disable the whole provider because one key is rate-limited. Use configurable cooldown/backoff.

### 5xx Policy
Repeated provider-side 5xx errors trigger provider-level circuit breaker:
```
Provider A → 5xx → 5xx → 5xx → Circuit OPEN → Provider B
```
Provider circuit state: `fail_count`, `opened_at`, `cooldown_until`, `last_error`.

### Circuit Breaker Recovery
Do not only count failures. Track `success_count`, `fail_count`, `cooldown_until`, `last_error`. Successful requests should reset or decay failure count. After cooldown: `OPEN → HALF-OPEN → test request → success → CLOSED` (failure → OPEN). Cleaner than permanently disabling a provider.

### State Management
Do not perform a storage read/write for every request, on either deploy target. Use in-memory state first. On cold start (Worker isolate spin-up, or Node process start): hydrate from the storage backend. During operation: update memory. Periodically: persist back. This avoids making D1/SQLite the latency bottleneck. On Workers this state is necessarily per-isolate/best-effort (isolates are ephemeral and not globally shared); on the Docker/Node target a single long-lived process gives genuinely global in-memory state — document this difference, don't claim Workers-side circuit breaking is instantaneous fleet-wide.

### ProviderAdapter
Architecture: `Router → ProviderAdapter → { OpenAI-compatible, Anthropic, Future: Gemini-native }`.
v1 supports: OpenAI-compatible, Anthropic. Gemini-native is explicitly out of scope (easier to add later with the adapter layer).

### OpenAI Endpoint — `POST /v1/chat/completions`
Support: normal requests, streaming, tools, vision (where provider supports it), usage, errors, fallback. Streaming should be passed through where protocol-compatible.

### Models Endpoint — `GET /v1/models`
Return OpenAI-style model list generated from the currently cached gateway config. No provider keys exposed.

This endpoint doubles as Claude Code's gateway model discovery, which imposes constraints the OpenAI shape alone does not (verified against the [gateway protocol reference](https://code.claude.com/docs/en/llm-gateway-protocol), 2026-08-30):
- The request is `GET /v1/models?limit=1000` with a **3-second timeout**, and **any redirect is treated as failure** — serve it directly at the base URL, never `http`→`https` or trailing-slash redirected. A slow cold start silently kills discovery.
- Claude Code reads `data[].id` and optional `data[].display_name` — a superset of the OpenAI shape, so one response body serves both clients.
- It keeps only entries whose `id` contains `claude` or `anthropic` (case-insensitive, anywhere in the string) and ignores the rest. A catalog of free models named `glm-5.2:free`, `deepseek-v4-flash:free` etc. is therefore invisible in the `/model` picker by design — not a bug to chase. Expose such models to Claude Code through an **alias** whose name carries `claude`, or document the [model configuration](https://code.claude.com/docs/en/model-config) variables.
- Discovery is **off by default**; the developer sets `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1`. The README must say so, or the models look broken.
- Both `Authorization: Bearer` and `x-api-key` may carry the credential on this request; accept either.

### Anthropic Endpoint — `POST /v1/messages`
Pipeline:
```
Anthropic request
  ↓ Anthropic Adapter
  ↓ OpenAI-compatible request
  ↓ Provider
  ↓ OpenAI response/SSE
  ↓ Anthropic Adapter
  ↓ Anthropic response/SSE
```

### Anthropic Compatibility — Critical v1 Area
Must test: `system`, `tools`, `tool_use`, `tool_result`, `streaming`, `stop_reason`, `usage`, `image` input, `thinking`/`reasoning` fields where applicable. For Claude Code, highest priority: (1) tool calling, (2) streaming. A simple text request transformation is not sufficient.

#### Claude Code protocol contract (verified 2026-08-30)
Checked against Anthropic's [gateway protocol reference](https://code.claude.com/docs/en/llm-gateway-protocol) and [Connect Claude Code to an LLM gateway](https://code.claude.com/docs/en/llm-gateway-connect). These are requirements, not preferences — each one has a named failure mode:

- **Route on the path, not the URL.** Claude Code posts inference to `/v1/messages?beta=true`. A router matching the exact string `/v1/messages` 404s every real request.
- **`POST /v1/messages/count_tokens` is optional but should be served.** Without it Claude Code counts context by burning an inference request instead.
- **`HEAD /api/hello`** arrives as a best-effort connection-warming probe. Rejecting it is safe; 500-ing loudly on it just pollutes the logs.
- **Streaming must not be buffered**, and the gateway must **emit its own SSE `ping` events during silent gaps**. Claude Code runs a byte-level watchdog on `ANTHROPIC_BASE_URL` connections and aborts a stream that sends nothing for 300 s. Since this gateway translates from OpenAI-compatible upstreams — which mostly send no pings at all — synthesising them is our job, not an optimisation. This is the single most likely cause of "Claude Code hangs then dies mid-answer" against a v1 build.
- **Forward upstream error bodies unmodified.** Claude Code's automatic recovery (retry with the rejected capability disabled) matches on the upstream's *error wording*. Wrapping errors in a `{"error": {...}}` envelope of our own breaks that recovery even when the status code is preserved.
- **`anthropic-version` / `anthropic-beta` are open lists.** Against an Anthropic-format upstream they pass through verbatim; never allowlist observed values, since new Claude Code releases add new ones. Against our OpenAI-compatible upstreams they are consumed, not forwarded — which is fine, but it means the paired body fields (`context_management`, `output_config`, beta tool fields such as `strict`/`defer_loading`) must be **dropped together with their header**, never half-forwarded. Passing a body field whose header was stripped produces a hard `400 Extra inputs are not permitted`.
- **`thinking: {"type": "adaptive"}` will arrive on our aliases.** Claude Code treats any model name it does not recognise — every gateway alias — as a current model and sends the adaptive-reasoning field. An OpenAI-compatible upstream rejects it with a `400` naming `thinking` or `adaptive`. The Anthropic adapter must strip or translate it; the README should mention `CLAUDE_CODE_DISABLE_ADAPTIVE_THINKING=1` as the client-side escape hatch.
- **`cache_control` and block-form `system` are load-bearing.** Flattening the `system` array into a single string (the obvious move when converting to OpenAI `messages`) silently destroys prompt caching and defeats Anthropic's positional strip of the attribution block. Since translating to OpenAI cannot preserve either, the README should tell installers to set `CLAUDE_CODE_ATTRIBUTION_HEADER=0`, and the panel should not claim prompt-cache savings on an OpenAI-compatible upstream.
- **Known non-goals to document, not fix**: `/fast` mode's availability check and the WebFetch domain safety check call `api.anthropic.com` directly and never traverse the gateway; Remote Control and voice dictation are disabled while `ANTHROPIC_BASE_URL` points at a non-Anthropic host.

### Streaming Fallback Rule (hard invariant)
Before meaningful stream data — fallback is allowed:
- connection failure
- HTTP failure
- 429
- 5xx
- timeout before response

After meaningful stream begins — NEVER fallback. Once the first meaningful event arrives: `COMMITTED = true`; stay with that provider.

### Meaningful Stream Event
Do not consider these sufficient: HTTP 200, headers, empty SSE event, heartbeat. Commit only after meaningful content such as: valid content delta, tool-call delta, meaningful Anthropic event. After commitment: provider fails mid-stream → do NOT switch provider → return stream failure. This prevents duplicate/incorrect generation.

### Retry / Duplicate Request Safety
Never blindly retry an ambiguous network timeout:
```
request sent → network timeout → unknown whether provider processed it
```
Do not automatically send the same request to another provider unless the failure is known to have happened before upstream processing/response commitment. Especially important for: tool calls, non-streaming requests, state-changing tools.

### Request Dedup Cache
A short-TTL (a few seconds), in-memory cache keyed by a hash of `(api_key, request body)`. If an identical request arrives again inside the TTL — a genuine client-side retry, or a broken client SDK that double-sends — return the cached response instead of hitting the provider a second time. This is a direct complement to the Retry/Duplicate Request Safety invariant above: instead of the Gateway having to guess whether a retry is safe, an *actually*-duplicate request is simply answered from cache without touching the provider at all. Scope: non-streaming responses only (a streaming response can't be meaningfully replayed once consumed); in-memory only, no storage-backend read/write, so it naturally respects the "not on every request" storage rule and needs no cross-target design work (per-isolate on Workers, per-process on Docker/Node — both are fine since the TTL window is short and the point is catching immediate duplicates, not long-term caching).

### Timeout Policy
Provider adapter should distinguish: connect timeout, first-byte timeout, overall timeout. Streaming requests must not be killed by a short generic overall timeout. Use configurable provider/request-specific limits.

### Observability
Local Gateway logs may include: `request_id`, `model`, `selected_provider`, `key_index`, `attempt`, `status`, `latency`, `fallback_reason`, `error_code`. NEVER log: API key, Authorization, prompt, response, tool payload, full request body, full response body.

### Central Error Logs
Central `error_logs` are for the admin's own gateway instance, not distributed users' inference traffic. Distributed user gateways should not send chat/error telemetry to TierMux by default.

### Privacy / Independence
Installed Gateway must not send: chat data, prompts, responses, API keys, provider quota information, routing state, or stored data of any kind to TierMux. The only default outbound request to TierMux is `GET /api/gateway-config`. No heartbeat/analytics/tracking by default.

### Provider Key Security
Panel UI may display masked keys (`••••••••••••abcd`) but never return the full key through: any panel API response, logs, `/v1/models`, errors, or config. When updating a key, replace the stored value. The same rule applies to generated API keys (full value shown once at creation only).

### Two Gateway Types
Documentation must clearly distinguish:
- **TierMux Control Plane** — D1 admin config + catalog only, never proxies inference today. If TierMux later chooses to also *run* an installation of this same Gateway package for its own operational use (using admin-held provider keys), that is a separate, optional, future deployment of the exact same package — not something that exists yet, and not part of v1.
- **Installed Gateway** — an installer's own deployment (Cloudflare or Docker/Node), their own provider keys, their own storage, their own provider quota, their own admin login and API keys.

An installed Gateway never uses or has access to TierMux's D1-stored provider keys, admin credentials, or catalog-management functions.

### Public Config vs Admin Keys
`/api/gateway-config` must never expose secrets, regardless of whether TierMux itself later operates a Gateway instance for admin use. Installed Gateways receive only: provider metadata, model metadata, aliases, routing configuration.

### Update / Upgrade Strategy
Two independent kinds of freshness — do not conflate them:
- **Config/catalog updates** (new providers, new models, new aliases) — already automatic via the ~5-minute config poll (see Config Fetch above). No installer action needed, ever.
- **Gateway code updates** (bug fixes, new adapter logic, security patches) — require the installer's explicit action, never a silent/automatic push:
  - **Cloudflare**: the one-click deploy sets up Cloudflare's Git integration on the installer's forked repo, so the fork auto-redeploys on every push to its default branch. Pulling in an upstream release is then just GitHub's "Sync fork" button — still no CLI required, but still an explicit click by the installer, not something that happens on its own.
  - **Docker/Node**: versioned images (`tiermux-gateway:vX.Y.Z`); update is `docker compose pull && docker compose up -d`.
  - **Panel**: shows the running version and flags when a newer release exists (compares against the latest published release), but only ever *notifies* — it must never fetch and run new code on its own. This package holds the installer's provider keys and proxies their inference traffic; a self-updating gateway would be a supply-chain risk, not a convenience.
  - Any database schema change that ships with a code update is applied automatically as part of that same update — see Schema Migrations above. The installer never runs a separate migration step.

### Agent Compatibility
README should lead with the one-click deploy buttons (Cloudflare button; PaaS buttons for the Docker/Node target), with `wrangler deploy` / `docker compose up` documented below as the manual/advanced path. For both deploy targets:
- OpenAI SDK: `base_url = https://YOUR-DEPLOYMENT/v1` — the OpenAI SDKs append `/chat/completions` to the base URL, so `/v1` **is** part of it here.
- Claude Code: `ANTHROPIC_BASE_URL = https://YOUR-DEPLOYMENT` — **no `/v1`**. Claude Code appends `/v1/messages` itself; a base URL ending in `/v1` produces requests to `/v1/v1/messages` and a 404 on every call. The two SDKs genuinely differ on this, so the README must show them as two separate lines and not factor out a shared "base URL".
- Authentication uses an API key generated from the admin panel. Claude Code sends it as `Authorization: Bearer` when the developer sets `ANTHROPIC_AUTH_TOKEN` and as `x-api-key` when they set `ANTHROPIC_API_KEY` — **accept both headers**, or half the installers hit a 401 and blame the key. Recommend `ANTHROPIC_AUTH_TOKEN` in the README, since it takes effect without the interactive approval prompt `ANTHROPIC_API_KEY` triggers.
- Verification one-liner for the README: `curl -X POST "$ANTHROPIC_BASE_URL/v1/messages" -H "Authorization: Bearer $ANTHROPIC_AUTH_TOKEN" -H "anthropic-version: 2023-06-01" -H "content-type: application/json" -d '{"model":"<alias>","max_tokens":16,"messages":[{"role":"user","content":"hi"}]}'`.

## 4. v1 Explicit Exclusions
Do not implement initially: cost-aware routing, sticky sessions, Gemini-native adapter, multi-user panel accounts (only a single admin per install, who may issue multiple API keys), billing, centralized user telemetry, centralized inference logging. These can be added later without changing the core architecture.

## 5. Hard Invariants (non-negotiable)
1. TierMux does not proxy distributed inference.
2. An installed Gateway uses only its own installer's provider keys.
3. User inference quota belongs entirely to the user's providers.
4. User chat data does not go through TierMux.
5. Central gateway-config contains no secrets.
6. Invalid remote config never replaces last valid config.
7. Gateway survives temporary TierMux/config downtime.
8. 429 primarily affects the current key.
9. Repeated 5xx can open provider circuit.
10. No fallback after meaningful streaming begins.
11. No blind retry on ambiguous upstream processing.
12. API keys (provider keys and Gateway-issued API keys) never enter logs/responses in full, and are stored only as hashes (API keys) or opaque secrets (provider keys) — never plaintext-echoed after creation.
13. Storage backend (D1 or SQLite) is not read/written on every request.
14. Routing is deterministic.
15. Anthropic tool calling + streaming are mandatory v1 compatibility targets.
15a. The Anthropic surface is judged against Anthropic's published gateway protocol, not against "it returned some text": path-matched `/v1/messages` (query string included), unbuffered SSE with gateway-synthesised `ping` events, unmodified upstream error bodies, and both credential headers accepted.
16. Single admin account per install; no multi-tenant user accounts in v1.
17. The Cloudflare and Docker/Node deploy targets share one source tree — no divergent forks of routing/adapter/panel logic.
18. The Gateway never self-updates its own code; the panel may notify that a new version exists, but fetching/running it is always an explicit installer action.

## 6. Verification Plan

### Central
- `curl /api/gateway-config` → valid JSON, `version` exists, `generated_at` exists, only gateway-enabled providers, only enabled models, no secrets, ETag works, cache headers work.

### Distributed — Deploy (both targets)
- **Cloudflare**: `wrangler deploy` with D1 bound and schema migrated, then `/panel/install` with admin username/password + remote config URL. Verify install locks (re-visiting `/panel/install` no longer works) and `/panel/login` works.
- **Docker/Node**: `docker compose up`, then the same install flow against the SQLite-backed instance. Verify state survives a container restart (volume persistence).
- On both: enter a provider BYOK key from the panel, generate an API key, confirm the full value is shown once and only a masked form afterward.

### New Feature Verification
- **Per-key rate limit**: create a key with a low `rate_limit_rpm`, exceed it → subsequent requests on that key rejected while other keys keep working; provider circuit state unaffected.
- **Per-key usage tracking**: send N requests on a key → panel shows matching `request_count`/token totals/estimated cost; confirm no prompt/response content appears anywhere in stored state or logs.
- **Dedup cache**: send the exact same non-streaming request twice within the TTL window → second call returns the cached response, provider receives only one call. Send it again after the TTL expires → provider is called again.
- **Panel analytics**: force a provider into `OPEN` circuit state → dashboard reflects it; recovery → dashboard reflects `HALF-OPEN` → `CLOSED`.

### OpenAI Verification
- `/v1/models`, `/v1/chat/completions` → normal completion, streaming, tools, vision (where supported), Gateway API-key authentication (reject missing/revoked keys, accept an active one).

### Claude Code Verification
- `/v1/messages` → normal response, streaming, `system`, `tools`, `tool_use`, `tool_result`, `usage`, `stop_reason`, `image` input, `reasoning`/`thinking` fields where applicable. Then run actual Claude Code compatibility tests.
- **Base URL shape**: `ANTHROPIC_BASE_URL` set *without* `/v1` → the curl one-liner from [Agent Compatibility](#agent-compatibility) returns 200. Set *with* `/v1` → confirm it 404s, so the README's warning is demonstrably true rather than assumed.
- **Credential headers**: the same key works via `ANTHROPIC_AUTH_TOKEN` (Authorization: Bearer) and via `ANTHROPIC_API_KEY` (x-api-key). A revoked key returns 401 on both.
- **Query-string routing**: a request to `/v1/messages?beta=true` routes identically to `/v1/messages` — this is the path Claude Code actually uses.
- **Idle-stream ping**: force an upstream that pauses >300 s (or stub one) → the gateway emits `ping` events and Claude Code does not abort the stream. Without the synthesised pings, confirm it *does* abort, so the test is proving something.
- **Error passthrough**: make the upstream return a `400` naming `thinking` → the body reaches Claude Code unwrapped and Claude Code retries with the capability disabled instead of surfacing a hard error.
- **`count_tokens`**: with the endpoint served, `/v1/messages/count_tokens` returns a count; with it removed, Claude Code still works (falls back through the messages endpoint).
- **Model discovery**: with `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1`, `/model` lists gateway aliases containing `claude`; confirm `GET /v1/models?limit=1000` answers in well under 3 s and issues no redirect.

### Routing Verification
- Key rotation `key-1 → key-2 → key-3 → key-1`.
- 429: `key-1 → 429 → cooldown → key-2 → selected`.
- 5xx: `provider-A → repeated 5xx → circuit opens → provider-B`.
- Recovery: cooldown → half-open → successful request → circuit closes.

### Streaming Verification
- `Provider A → pre-stream failure → Provider B`.
- `Provider A → meaningful SSE token → mid-stream failure → NO fallback` (must be explicitly tested).

### Config Safety Verification
- Valid update `v17 → v18` → accepted.
- Invalid JSON `v19` → parse failure → keep `v18`.
- Invalid schema `v20` → schema failure → keep `v18`.
- TierMux unavailable / remote config unavailable → keep last valid config → inference continues.

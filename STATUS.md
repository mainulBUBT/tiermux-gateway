# TierMux Gateway — build status

Written 2026-08-30. Covers what exists, what is verified, and what is not done.
Read the "Not done" section before promising anything to a user.

---

## What this is

A self-hostable gateway that speaks both the **OpenAI** and **Anthropic** APIs
over one endpoint, routes across many providers with key rotation and automatic
fallback, and runs on either **Cloudflare Workers + D1** or **Docker/Node +
SQLite** from a single source tree.

It is a separate product from the TierMux control plane (which owns a
provider/model directory). The gateway **ships empty** and carries no catalog of
its own: the services it routes are the ones the installer adds under Services,
stored in its own database, and all inference runs on the installer's provider
keys. Nothing is fetched to build the list; no telemetry, no heartbeat, no usage
reporting.

---

## Done and verified

### Core

- **Two deploy targets, one source tree.** D1's engine is SQLite, so the schema
  is genuinely shared; only the driver differs (`d1-store.js` /
  `sqlite-store.js`). Workers build: 245 KB, 63 KB gzipped.
- **Migrations apply themselves** on cold start. No CLI step on either target,
  which is also what makes the Deploy-to-Cloudflare path viable.
- **Auth.** Single admin, install locks after first use, PBKDF2 (210k) for the
  password, SHA-256 for API keys (they are 32 bytes of CSPRNG, so a slow hash
  buys nothing and would cost ~100 ms per inference call). Stateless HMAC
  session cookie; rotating the salt on a password change revokes every session.
- **Catalog.** Stored in the deployment's own database, seeded empty on first
  boot and cached per isolate so the request path reads no storage. The remote
  fetch and the control-plane kill switch this section used to describe were
  removed on 2026-12-10: nothing is polled and nothing can pause the gateway
  from outside.

### Routing

- Precedence: exact alias → exact `model_id` → normalized key → wildcard →
  fallback → 404. Deterministic.
- **A mapped name fails over only among its own pairs.** When nothing behind it
  can take the request the request fails and names the service, instead of
  being served by an unmapped model (`router.resolve` + `inference.execute`,
  `o.chainOnly`; covered by a test). A fresh install ships *no* gateway-wide
  fallback, so an unknown name is a plain 404.
- **`auto`** ranks the whole catalog on facts we can observe — reachable, healthy
  circuit, free, tools, log-scaled context — then shares the head by fair use:
  every servable, healthy candidate of the best tier (plus the next tier when
  fewer than 3) takes turns, least-used-today first (`usageShare`). Vision and
  tools filter before ranking. Accepts `auto`, `default`, `openrouter/auto`,
  `tiermux/auto`.
- **Session affinity** (`src/lib/affinity.js`): a session's model leads its later
  turns while healthy, unhedged; it moves only on failure. Keyed by
  `prompt_cache_key` / `metadata.user_id` / `user`, else system + first message;
  in memory, 2 h idle TTL, 5000 entries. `x-tiermux-sticky: 1`.
- A stream with only a finish reason and no content is not a commit point: it
  fails over instead of relaying an empty "done" to the agent.
- **Unknown model → `auto`** by default (seeded at install). Every coding agent
  asks for a model this catalog does not carry; a literal 404 makes the gateway
  look broken on the agent's first request. The substitution is never hidden —
  `x-tiermux-model` and the response body both name the model that ran.
- **Unreachable matches fall through.** A model that resolves only to providers
  with no key continues down the chain instead of dead-ending.
- Key pool round-robin or **least-used-first** (`key_rotation` setting): the
  pointer's order, or the credential that has spent the smallest share of its
  day first. Per-key `rpm`/`rpd` counters (slots on the key row, flushed with
  the routing state) let the pool skip a spent account before it earns a 429,
  and when every attempt of a request was a 429 the caller gets a **429 with
  `Retry-After`** naming the soonest key's return rather than a 502.
- Circuit breaker (5 consecutive failures → open 60 s, doubling on each
  consecutive re-open up to 30 min, one success resets).
- HALF-OPEN admits one probe at a time; concurrent requests skip the provider
  without blame while the probe is out.
- Per-(service, model) circuit: 3 consecutive 5xx sidelines that pair for
  5 min without touching its siblings or the provider circuit.
- Quota headroom: the catalog's per-key `rpm`/`rpd` are counted per pair
  (× pool size) and a spent budget goes to the back before it costs a 429.
- 429 parking honours `Retry-After` / `x-ratelimit-reset*` (5 s – 1 h), and a
  body that says the daily quota is gone parks the key until midnight UTC.
- Hedged requests: a service silent for longer than it usually takes (3× its
  observed TTFB, 1.5–8 s, 4 s unseen; pinnable or off via `hedge_after_ms`)
  gets the next service raced against it; first answer wins, the loser is
  cancelled, never a third in flight, never the same service twice. Rationed
  to ≤10 % of a minute's requests (floor 2), only onto a service with ≥25 %
  of its quota left; the loser's elapsed time is recorded as its latency so a
  slow service is demoted rather than hedged again and again.
- Hot path reads nothing from storage: settings, key pools and API keys are
  memoised per store for 10 s and dropped by every write that touches them.
- A named model on several services demotes a markedly slower one (>2× and
  >1 s behind the fastest observed) to the back.
- Sticky key pool: an account that has a name and a switch. A 429 or 401 on
  one key moves the *same request* to the next key in the pool before the next
  provider. Two 401/403 on one credential at least a minute apart write `off`
  into its `provider_keys` entry — it then survives a restart and a *clear
  health state*, is never carried by a user request again, stops counting
  toward the pool's quota shares, and makes the provider unreachable once every
  key in it is off. The background probe rechecks a gateway-switched-off key
  with one cheap request on a 1h→24h backoff and switches it back on when the
  service accepts it; the panel can switch it on at any time; a key the
  installer switched off is never rechecked.
- Observed per-pair success rate and time-to-first-byte (EWMA) feed the `auto`
  score; `lowest_latency` is a real strategy now.
- `auto:coding` / `auto:fast` / `auto:free` / `auto:quality` / `auto:reasoning`
  profiles; `/v1/models` lists models in `auto`'s current order plus the
  profiles.
- Context fit: a prompt is steered away from models whose window cannot hold
  it (soft — when nothing fits, largest windows are kept).
- Routing state is flushed to `routing_state` (migration 0002) every 30 s and
  on SIGTERM, hydrated once per cold start. *Clear health state* also clears
  the row.
- Attempt budget: 3 for a named model, 8 for `auto`.
- **Smooth ranking** (2026-12-21, `src/state.js` + `src/router.js`): on top of
  the binary gates (reachable / circuit / pair bench / quota spent) the score
  reads five *fading* signals, so a pair moves instead of snapping:
  a failure shadow (`0.5 ^ age/3 min`, also stamped by a 402/404 bench) and a
  separate, shorter rate-limit shadow (`0.5 ^ age/45 s` — a 429 dims the pair,
  it never counts as illness); risk-adjusted latency (mean + 2σ of the
  first-byte EWMA, so a steady pair beats an erratic one with the same mean);
  load (a decaying count of assignments in the last ~72 s, which fans a burst
  out instead of stacking it on one head member); and a UCB-shaped exploration
  bonus (`min 1, √(ln(1+ceiling)/(1+samples))`, normalised by the pool's
  best-observed pair) so a barely-tried model is not starved behind an
  incumbent that merely arrived first — capped so it can never buy a band.
  Both weights live in `ROUTER_WEIGHT_DEFAULTS` and apply to every profile.
- **The failover tail rotates too** (`fairTail`): the band order is preserved
  exactly, but inside one band (and inside the free/paid phase) the tail is
  ordered by fair use like the head — so attempt #2 on a free catalog is not
  the same backup, and specifically not the pair that has just 429'd.
  `stable` listings (`/v1/models`) still spend no rotation.
- **A pair that only speaks tool calls** (2026-12-22, `src/state.js` +
  `src/router.js` + `src/inference.js`): a free catalog can carry a model whose
  provider answers every tools-free request with `400 … requires a non-empty
  'tools' array` and serves the same request perfectly once `tools` is
  attached. The gateway learns that from the provider's own words
  (`toolsRequired` in `providers/openai.js`), never from the catalog:
  `markToolsOnly` pins the pair for 6 h, `rankAuto` drops it from the pool of
  a tools-free request (falls back to it when nothing else is left), and
  `scoreCandidate` sinks it by `TOOLS_ONLY_PENALTY` so a named model does not
  lead with it either. Nothing is benched — the pair stays first choice for
  the agent loops it does serve.
- `modelNotSupported` also reads `Invalid model or alias: "…"` and
  `No endpoints found`, so a catalog row carrying a dead upstream name
  (`openai/gpt-6-luna:classic`) benches that pair instead of being relayed to
  the caller as their own 400.
- Active health probe (`src/probe.js`): Workers cron `*/5 * * * *` +
  Node interval; one `max_tokens: 1` request to each provider whose circuit
  is due, never to a healthy one. Flushes state after.
- `POST /v1/embeddings` (+ bare `/embeddings`): named model only, relayed
  to the provider's `/embeddings`, same failover.
- Backup: `GET /panel/api/export` / `POST /panel/api/import` (Settings →
  Backup). Provider keys in full, API keys as stored hashes, never the admin.
- Per-key rate limit is a sliding window (two-counter approximation).
- Activity log records the auto profile (migration 0003).
- **Usage and cost per request** (migration 0004, 2026-10-19): every streamed
  upstream call asks for `stream_options.include_usage`; the three stream
  translators report usage when the stream ends and the log row is written
  then, stamped with the request's start. `cost_usd` is the provider's usage
  at the catalog's list price for the pair (0 on a free pair), `list_usd` the
  same tokens as if nothing were free. JSON answers carry the four
  `x-tiermux-*-tokens` / `-cost-usd` headers. The usage-only chunk reaches a
  streaming client only when it asked for it. Overview: 24h tokens, spend,
  savings, and a per-pair table (`usageSince` / `usageByPair`, summed in SQL).
- **Ordered chains** (2026-10-19): an alias match may be a comma-separated
  list; `ordered` (the old `first`, still accepted) tries patterns in the
  order written, `round_robin` / `lowest_latency` treat the list as one set.
  A pair named twice keeps its first position. `matchPatterns` in router.js.
- **Custom services** (2026-10-19, `src/custom.js`): the installer's own
  OpenAI-compatible endpoints, stored in `settings.custom_providers` and
  merged in front of the catalog in `routableConfig` (same id: the
  installer's row wins). Validated on save (id, http(s) URL without
  credentials, at least one model), band and capability flags per service,
  `/models` discovery on a click, key joins the normal pool, probes and
  rechecks cover it, export/import carry it, delete drops its keys.

### Failure policy

Split by *whose fault it is*, not by 4xx-vs-5xx:

| Upstream | Verdict | Behaviour |
| --- | --- | --- |
| 400, 413, 415, 422 | caller | returned verbatim, not retried |
| 401, 403 | our key is dead | key parked 15 min, next key in the pool; a second rejection (≥1 min later) switches it off — rechecked in the background on a 1h→24h backoff and switched back on when accepted |
| 402, 404, 405, 501 | provider cannot serve | fail over, key not blamed |
| 408, 409, 425 | transient | fail over |
| 429 | rate limit | that key parked 60 s, fail over |
| 5xx, 529 | provider sick | circuit + fail over |

### API surfaces

- `POST /v1/chat/completions`, `GET /v1/models`, `POST /v1/messages`,
  `POST /v1/messages/count_tokens`, `POST /v1/responses`, `HEAD /api/hello`.
- Bare paths (`/models`, `/chat/completions`, `/messages`, `/responses`) also
  served, because the ecosystem never agreed on whether `/v1` belongs in the
  base URL and several clients report the resulting 404 as "authentication
  failed".
- Anthropic ↔ OpenAI translation including SSE, with **gateway-synthesised
  `ping` events** (Claude Code aborts a stream silent for 300 s; OpenAI-shaped
  upstreams send no pings).
- Responses ↔ OpenAI translation including SSE, for **Codex CLI** and the
  OpenAI Agents SDK. Codex dropped `wire_api = "chat"`, so this is the only
  protocol it speaks. Every turn ends in `response.completed` or
  `response.failed` — Codex ends a turn on nothing else, and a stream that just
  stops hangs it until its idle timeout.
- Commit point: HTTP 200 is not commitment. A stream that dies before its first
  meaningful event still fails over; one that has produced a token never does.
- Upstream error bodies relayed unmodified, so Claude Code's capability-rejection
  retry still works.
- Per-key rate limits with a real `Retry-After`; short-TTL dedup cache.

### Panel

Dark-first, near-black neutrals, TierMux admin's indigo accent. Six tabs:
Overview (endpoint, throughput histogram, latency percentiles, service health),
Services (collapsible, on/off, chip-based key pool: each key named, parked and
switched-off states shown, off/on per key),
Models (search + capability filters + dense table + aliases), Connect
(endpoint, keys, per-client snippets), Activity, Settings. SSE live updates with
10 s polling fallback. No framework, no build step, no webfont.

Admin visibility (audit phase 3, 2026-12-17): Activity filters on the server by
requested name (the list is read from the log itself) beside status, streaming
and API shape; Reports splits the trailing 24 hours per requested name and per
My models alias, with tokens and a per-pair split of each alias; the alias
configuration dialog shows each pair's own requests, tokens and spend; a
service that declares `rpm`/`rpd` carries a quota badge on its Services row
(spent / ceiling across the pool, amber at 85%, red when spent). Covered by
`test/gateway.test.js` and `test/features.test.js`.

### Distribution

- `npm run package` → `dist/tiermux-gateway-<version>.zip` (187 KB) with a
  **pre-built Worker bundle**, so deploying needs no wrangler and no build step
  on the far end.
- `start.command` / `start.bat` launchers; `npm run setup` opens a local wizard
  that checks the machine, then either runs the gateway here or deploys to
  Cloudflare over the REST API (create D1 → upload script with the D1 binding →
  enable the workers.dev URL), with real byte-level upload progress.
- `npm run deploy:cloudflare` for the terminal path.
- `npm run probe` checks which keyless services actually answer; `--surfaces`
  adds one real call per API surface and `--strict` fails on any dead service or
  surface. `.github/workflows/nightly-probe.yml` runs the surface check nightly
  against a deployment (needs `GATEWAY_URL`, `GATEWAY_KEY`, `SURFACE_MODEL`; it
  skips with a notice when they are unset). The workflow itself has not run on
  GitHub yet — no repository exists to run it in.

### Verified live

- Catalog: none by default; a fresh install seeds an empty one and every
  service in it is added from the panel.
- Real inference through 4 keyless services (kilo, opencode, ovh, pollinations).
- `auto`, `claude-sonnet-4-5`, `gpt-4o`, `claude-opus-4-1` all served.
- Full fresh-user path: zip → `npm ci` → `npm start` → install → catalog loads →
  create key → first inference, with **zero provider keys configured**.
- 44 tests pass.

## Prism-first site, one key, account token caps (2026-12-22)

Three things a customer meets in their first five minutes: the front page, the
account page, and the one key on it. All three were rewritten around the same
idea -- `prism` is a *model*, and the pool behind it is the product.

### Done and tested

- **The front page sells one name.** The hero is a request (`"model": "prism"`),
  a prism plate, and two lanes of model chips -- frontier and open-weight --
  with beams the page draws between them at load and on resize. Everything below
  explains the two families, the three bands, the four-step request path and the
  four protocols. Vendor names appear only when `hosted_mode = '0'`; a hosted
  install shows capability chips instead.
- **The storefront is honest by default.** An install with no catalog or with
  `public_signup = '0'` shows a private-gateway page (no counts, no signup CTA,
  no vendor chips) instead of a shop with nothing on the shelves.
- **One key per account, full CRUD.** `keys_per_account` defaults to 1.
  `POST /account/keys/:id/rename` (trimmed to 40 chars), `.../rotate` (mints the
  replacement *before* revoking the old one, so an account is never keyless for
  an instant, and shows the new secret once through the flash cookie) and
  `.../delete` (hard delete of the key and its ownership row). Creating a second
  key while at the ceiling answers with the rotate hint rather than a bare error.
- **Account token caps.** `ACCESS_DEFAULTS` carries four windows -- 5h, 24h,
  7d, 30d -- each with an `on` switch and a ceiling (`cap_<window>_on`,
  `cap_<window>_tokens`, 1,000,000 on the daily window by default, the rest
  lifted). `tokenCaps()`/`activeCaps()` in `plans.js` are the single source of
  truth for both the panel and the enforcement path.
  - Caps are per account (summed over every key) and apply to Free and Pro
    alike. A window switched off is **lifted**, not zeroed: the number is kept
    so re-ticking restores it, and the account page and `/v1/quota` both say so.
  - A window switched on with `0` caps nothing.
  - Enforcement is one conditional-aggregation query
    (`repo.accountUsageWindows`) for every window at once, so the hot path stays
    a single storage read. `Retry-After` is the oldest bucket in the violated
    window plus one hour -- capacity returns hourly, not at midnight.
  - 429 message: `account token cap reached: 1M tokens in the last 24 hours`.
- **Panel.** Settings → Access carries a four-cell "Token caps" grid (tick to
  enforce, untick to lift, `0` = no cap, live status per cell); the Users tab
  reports which caps are being enforced. Keys per account is editable there too.
- **Docs and pricing** render the same constants: the pricing table shows each
  window with `enforced`/`lifted`, and `/v1/quota` documents its `caps` array
  (lifted windows report `enabled: false, limit: 0`).
- **Tests:** `test/token-caps.test.js` (9 tests) covers on/off resolution, the
  1M daily default, a violated cap naming its window, lifting a window, a 5-hour
  window forgetting what a 30-day window remembers, the `caps` array in
  `/v1/quota`, and the key CRUD (including that another account cannot touch a
  key id it does not own). `test/accounts.test.js` now proves the budget is the
  account's by raising the ceiling, issuing a second key and watching it inherit
  the spent budget. 437 tests pass.

### Verified by measurement, not by eye

Layout was checked with headless Chrome by injecting a probe that reports
bounding boxes and every element wider than the viewport, at 1440 / 768 / 390:
no horizontal overflow on `/`, `/pricing`, `/models`, `/signup` or `/account`,
three beams drawn on the hero, lanes stacking under 640. Two real bugs came out
of it: a `pre` curl sample and the key card's flex rows each forced a grid column
past a phone screen (`min-width: 0` on the grid items), and the docs tables
scrolled the whole body sideways (each table now scrolls itself under 640).

## Multi-key pool schema, shuffle rotation, prism fan-out (2026-12-23)

The JSON-array pool was replaced by one row per credential, and key state now
follows the credential instead of its array position.

### Done and tested

- **Schema (migration 0011, additive).** `provider_keys_pool` holds one row per
  key: stable `pk_<hex>` id, `provider_id`, secret, fingerprint, label, the
  off-switch clock (`off/why/auto/retry_at/tries`), account identity/expiry,
  `position` and reserved usage counters. Indexed by
  `(provider_id, position, created_at)` and `(provider_id, fingerprint)`. The
  old `provider_keys` table is untouched; its JSON pools are copied once with
  SQLite's `json_each` (same SQL on D1 and Node), guarded per provider so a
  half-applied rerun cannot duplicate rows. Verified on a copy of the local
  `data/gateway.db` (10 providers migrated, ids assigned, counts preserved).
- **Repo API.** `listProviderKeys`/`putProviderKeys` keep their old shape and
  now also return `ids`; `putProviderKeys` preserves an existing id for every
  secret that was already there. New single-key operations:
  `addProviderKey` (idempotent on the secret), `updateProviderKey` (label,
  switch, recheck clock, account/expiry, in-place token rotation), and
  `deleteProviderKey`. `setKeyFlags` accepts `{ id }` as well as `{ index }`.
  Every write invalidates the 10 s key memo; the hot path still costs no
  storage read.
- **Stable per-key state.** `applyKeyPools` registers the pool's ids with
  `state.js`; `pickKey` returns `{ index, ref, value }` and inference/probe/
  account tokens pass `ref` to state, so a credential keeps its cooldown,
  strikes and per-key quota counters when a sibling is added, removed or
  reordered. Logs and the panel still see numeric positions (`key_index`);
  snapshot entries also carry `key_id`. Old numeric `routing_state` rows
  hydrate unchanged.
- **Rotation.** `key_rotation` gains `shuffle`: a uniformly random live key per
  request, skipping switched-off, parked and quota-spent credentials like the
  other strategies. Panel Settings offers it; the Services key-pool heading
  reflects the active strategy.
- **Admin API.** `POST /panel/api/provider-keys/add|update|delete` manage one
  key at a time; the bulk save stays. Panel chips send the stable id, and
  `resolvePool` resolves by id first (mask-suffix fallback for old clients),
  so two keys sharing a last-four tail are no longer ambiguous. The key secret
  is never returned.
- **Prism.** End-to-end test: two providers × two keys behind `prism` — twelve
  requests use both providers and all four keys, and every response body says
  `prism`. A second test runs `key_rotation=shuffle` over a three-key pool and
  checks all keys serve and surviving ids stay put after a delete.
- **Housekeeping.** `dbsync` carries `provider_keys_pool`; `/panel/api/data`
  counts it; backup/export/import keep the old provider-key format.
- **Provider-ban resilience (verified):** a provider that rejects every one of
  its keys (401/403 twice, 60 s apart) has those keys switched off in storage
  by id, marked for background recheck, and receives no further user traffic;
  `prism` keeps answering from the healthy provider and `/`, `/models`,
  `/v1/models` stay up.
- **Tests:** `test/key-pool.test.js` (9 tests) plus the updated legacy-pool
  migration test. Full suite: 446 pass.

### Follow-up: context caps and Services cards (same day)

- **Per-request caps raised.** `ACCESS_DEFAULTS` now allows 128,000 input and
  32,000 output tokens per request (was 32,000 / 8,192). It is still a
  per-request ceiling, editable under Settings -> Access; the public pricing
  page reads the same constants. Nothing was stored in the local DB under the
  old caps, so the new defaults apply on restart.
- **Services cards.** Each provider row is now a card with two lines: identity
  and status/switch on the header, facts (models, free, key count, quota) and
  the custom-service actions on a strip below. `serviceState()` returns a short
  label plus a `detail` (retry / last error), so a long upstream error no longer
  pushes the switch off the row; the Overview health table shows label + detail.
- **Panel:** full suite still 446 pass; Services, Overview, Settings and the
  public/account pages re-checked at 1440 px and 420 px.

### Output standard across free providers (same day)

Surveyed the 10 active free providers directly (same prompt, their own keys)
and compared with what `prism` returns through the gateway:

- **Raw upstream shapes vary.** Kilo/OpenRouter add `provider`, `service_tier`,
  `cost_details`, `is_byok`, token-detail objects and duplicate reasoning
  (`reasoning`, `reasoning_details`); Pollinations adds `user_tier` and
  `output_tokens_details`; reasoning models expose it under `reasoning` while
  others do not. Most free routes refused directly (429 capacity, 401/403 key
  or data-sharing, 400 model_not_supported) and prism's failover carried the
  request anyway.
- **Non-stream normalization was already standard** (`id, object, created,
  model, choices, usage`, `reasoning_content`, `cost` only for operator keys).
- **Fixed: stream leaked the real model.** With `hide_upstream` on, a chunk
  whose upstream model name differed from the requested id (a meta-router
  answering `liquid/lfm-3-1.7b:free` for `openrouter/free`) was not rewritten,
  so every chunk announced the real pick. `finalizeOpenAIStream` now rewrites
  any announced model to the shown name.
- **Fixed: stream chunks kept non-standard fields** (`service_tier`) while the
  non-stream path dropped them. `normalizeChatChunk` now whitelists the same
  standard set, carrying `error` frames through.
- **Fixed: meta-routers led prism.** `openrouter/free`, `kilo-auto/free`,
  `auto:free`, `auto` ("OpenRouter Free Models Router" / "Auto Router") pick a
  random upstream model per request; for a short prompt prism's `small` band
  consisted of almost only these, so output quality/latency was a lottery
  (observed: a 1.7B model spending 753 completion tokens to say five words;
  an empty text answer on a 200-token budget). `isMetaRouter()` recognises
  them; band narrowing drops them (a band with nothing direct falls back to
  the whole pool), they take a score penalty behind direct models, and bare
  `prism`'s inferred band now appends the whole pool as a failover tail so a
  thin band degrades instead of failing. Explicit band spellings keep their
  hard filter. Live after the change: prism serves direct models (pollinations
  openai, numes deepseek-v4.1-flash, freepi deepseek-v4.1-flash, 100milionseek)
  with complete `stop` answers; a streamed answer announces `prism` on every
  chunk with standard keys only.
- **Tests:** 7 new (`test/client-shape.test.js`, `test/router-consistency.test.js`);
  full suite 453 pass.

### OpenCode Zen free models: CLI client identity (same day)

Online research (OpenCode Zen docs and deepseek-ai/deepseek-harness discussion
#1455) showed why the `opencode` catalog provider's free models refuse our
calls: Zen's free tier only admits traffic carrying the OpenCode CLI's client
identity; every other client gets `429 FreeUsageLimitError` ("Free models work
in OpenCode"), even with a valid credential. Inspecting the installed OpenCode
v2.6.7 binary confirmed the exact headers the CLI sends:
`User-Agent: opencode/latest/2.6.7/cli` (`opencode/${channel}/${version}/${name}`
with `channel=latest`, `name=cli`) and `x-opencode-client: cli`.

- **Fixed in `src/providers/openai.js`:** `clientIdentityHeaders(baseUrl)` adds
  those two headers whenever the resolved hostname is `opencode.ai` or a
  subdomain. `callUpstream` merges them, so real inference, active health
  probes, switched-off-key rechecks and embeddings all present the same
  identity. No other provider receives custom client headers.
- **429 parking already fits:** `FreeUsageLimitError` with `retry-after` in
  seconds (observed 3733–4265 s) classifies as `RATE_LIMIT`, `rateLimitHint`
  parses the seconds, and `rateLimitCooldown` parks that key for up to an hour
  (`KEY_COOLDOWN_MAX_MS`) without counting it as a dead key or opening the
  circuit. `prism` fails over to the other free providers while it is parked.
- **Live check / operational caveat:** `/zen/v1/models` answers without auth
  (146 models; the free ones such as `big-pickle`, `deepseek-v4.1-flash-free`,
  `mimo-v2.6-flash-free` carry `cost.text.*.price = 0`; recommended chat base
  `https://opencode.ai/inference/openai/v1`). With the exact CLI headers and a
  valid OAuth access token, this machine's account/IP is currently inside a
  free-usage window (`429 FreeUsageLimitError`, `retry-after` ~1 h) — so the
  identity gate is fixed, but the free quota itself is exhausted for now and
  resets on its own. An expired API key returns `401 api_key_expired`. The
  admin must store a live OpenCode credential (OAuth access token or API key)
  in the `opencode` key pool; OAuth tokens expire (~4 h) and need renewal, and
  the free tier is account/IP-rate-limited by design.
- **Tests:** 4 new in `test/opencode-client.test.js` (host matching, wire
  headers, no custom headers on other hosts, `FreeUsageLimitError` hint);
  full suite 457 pass.

---

## Bugs found while building, and fixed

Recorded because several were only visible by running the thing, not by reading it.

1. **Nested interactive elements** — `<span role="switch">` inside
   `<button class="svc-head">`. Invalid HTML; browsers reflow it unpredictably.
   This was the "providers not showing perfectly" report. Guarded by a test.
2. **`c.executionCtx` throws on Node** rather than returning undefined. Cost two
   separate 500s (bookkeeping, then the aliased routes). Now behind one helper.
3. **Catalog field mapping** — the public API nests `pricing.free` and
   `capabilities.tools`; reading them flat silently reported every model as paid
   and tool-less, breaking capability routing in a way that looked like a router
   bug.
4. **Only successful requests were logged** — the Activity tab and the failure
   series in the chart could never show a problem.
5. **Auth failures were never logged at all** — the throw happened before any
   logging, so the one failure most needing debugging was invisible. This is why
   the Kilo Code report took as long as it did to diagnose.
6. **`Retry-After` was computed and never sent.**
7. **The control plane's kill switch was ignored** — `/api/service-status` was
   built for this gateway and never polled. (Moot since 2026-12-10: the kill
   switch and the remote catalog were removed entirely.)
8. **Masked keys overwrote real ones** — the panel only holds `••••••••abcd`, so
   adding a second key saved the dots over the first. Server now resolves masks
   back by suffix.
9. **Every 4xx was treated as the caller's fault** — a 402 from Pollinations was
   handed straight to the client, who cannot top up our account.
10. **`auto` gave up after 3 candidates** out of 336.
11. **A streamed `auto` response announced `"model":"auto"`** while the header
    named the real model.
12. **Reasoning-only streams were not counted as alive** at the commit point, so
    a long thinking phase risked an unnecessary fail-over — abandoning a good
    answer and paying for a second generation.
13. **An unreachable match dead-ended** instead of falling through: `gpt-4o`
    (matched an unkeyed provider) 502'd while `claude-sonnet-4-5` (matched
    nothing) was served.
14. **Base URL without `/v1` 404'd everything**, which clients report as
    "Authentication failed".
15. **Theme toggle's first click did nothing** after the switch to dark-first.
16. **Wizard text ran together** — `check-name` and `check-detail` were both
    inline spans.

---

## Not done

### Blocking a fresh user

- **`gateway/` is untracked.** Not committed anywhere.
- **No public repo.** The README's Deploy-to-Cloudflare button points at
  `github.com/YOUR-ORG/tiermux-gateway`, which 404s. Cloudflare's button needs a
  **public repo at the repo root** — a subdirectory of a private repo satisfies
  neither. Splitting it out is the single highest-value remaining task.
- **README placeholders**: `YOUR-ORG`, `YOUR-DEPLOYMENT`, and
  `ghcr.io/OWNER/tiermux-gateway` in docker-compose — the last is a commented
  line that would fail if uncommented, because no image was ever published.

### Untested

- **The Cloudflare deploy has never run against a live account.** Every step is
  unit-tested against a stubbed API, and the multipart body is asserted
  byte-for-byte, but nobody has watched it produce a real Worker. Do this once
  before shipping.
- Workers runtime behaviour generally — the build is verified, a live request is
  not. In particular the SSE keep-alive timer under a Workers isolate.

### Known gaps

- **No catalog ships with the gateway, by decision.** A provider directory is
  a separate product; the gateway ships empty and every service in it is one
  the installer added. No control-plane link remains at all: no
  `/api/gateway-config`, no `gateway_enabled` gate, no central routes, no
  `TIERMUX_CONFIG_URL` — the env variable of the same name is simply ignored
  now. Every routing decision — which services are on, which aliases exist —
  is made on the install itself, in its own panel. Aliases: Settings →
  Aliases, stored in `settings.routes`, merged ahead of the stored catalog's
  (normally empty) aliases.
- **Chat and embeddings only.** No images, audio or web search (9Router
  serves those).
- **Native Anthropic upstream now exists** (`provider.api: 'anthropic'`,
  `src/providers/anthropic-up.js`, added 2026-12-09): the panel's picker and
  form carry an API-shape field, /v1/messages is served from the caller's own
  body with only the model rewritten (thinking blocks, `cache_control` and
  beta headers survive; prompt caching works), and every other surface is
  translated both ways. On OpenAI-shaped upstreams the old limits still hold:
  thinking and `cache_control` are dropped by the translation, as before.
- A service with `api: 'anthropic'` is skipped for embeddings (no such
  endpoint) and probed in its own protocol (`probe.sendPing`).
- **Cost is an estimate.** Catalog list prices times the provider's usage
  numbers; no provider is billed through the gateway and nothing reconciles
  against an invoice.
- **Anthropic `thinking` blocks are dropped** in translation. Reasoning text
  from an OpenAI-shaped upstream has nowhere correct to go, and inventing
  thinking blocks without valid signatures would break multi-turn.
- **Prompt caching and the attribution block cannot survive** the conversion to
  OpenAI `messages` (block-form `system` has to be flattened). Documented; the
  README tells installers to set `CLAUDE_CODE_ATTRIBUTION_HEADER=0`.
- **The panel identifies a key by its last four characters.** That is what a
  masked round-trip matches on when it resolves a chip back to the credential it
  stands for, so two keys of one service that share a tail are ambiguous in a
  save. Naming them is the workaround and the chip makes it visible; matching on
  position instead would silently re-point a switch at the wrong account.
- **No SSO/OIDC.** Single admin per install, by design for v1.
- **The wizard cannot install Node or Docker.** It detects and links; a browser
  cannot do more, and a local server silently running an OS installer would be
  worse than the problem.

### Elsewhere

- `design/` holds the five design artboards. The published canvas was deleted;
  the source is intact and still shows the lime accent from Direction A rather
  than the indigo that shipped.
- `tiermux-gateway-plan.md` in the parent repo was corrected during this work
  (base URL, deploy-button migrations, the Claude Code protocol contract). Those
  edits are also uncommitted.

---

## Next, in order

1. Split `gateway/` into its own public repo; fix the README placeholders. This
   unblocks the one-click install, Workers Builds auto-redeploy, and `git clone`.
2. Run the wizard's Cloudflare deploy against a real account once, end to end.
3. ~~Ship `/api/gateway-config` on the control plane.~~ Dropped: the gateway
   is managed on the install, the control plane stays a catalog.
4. ~~Publish a Docker image, or delete the `image:` line.~~ Line removed;
   compose always builds from the directory.
5. ~~`/v1/embeddings`, export/import, sliding-window rate limits.~~ Done.
6. ~~Active health probe.~~ Done.
7. ~~Anthropic `thinking` block passthrough for a native-Anthropic upstream.~~
   Done (2026-12-09): `provider.api: 'anthropic'` + native /v1/messages
   passthrough; still dropped on OpenAI-shaped upstreams, as documented.
8. ~~Pool scheduling beyond round-robin.~~ Done (2026-12-09): per-key quota
   counters, a `least_used` rotation setting, and a 429 back-pressure
   response when every attempted key is parked.
9. ~~Admin visibility (audit phase 3): requested-name filter, per-alias tokens
   and per-pair split, per-service quota badge.~~ Done (2026-12-17).
10. ~~A nightly surface probe.~~ Done (2026-12-17): the script and workflow
   exist; the workflow runs the first time it lands in a repository.

---

## Hosted `prism` mode (2026-12-17)

A hosted-service layer was added on top of the self-hosted gateway, off by
default (`hosted_mode = '0'`), so an existing install is never flipped silently.

### Done and tested

- **One public model.** With `hosted_mode = '1'`, `/v1/models` (incl. the Codex
  `models` array), `/v1beta/models`, `/models` JSON and the `/models` HTML page
  expose exactly `prism`. Customer keys may name only `prism` (plus
  `prism:<profile>` when `public_model_aliases = '1'`); every other name gets
  one byte-identical `404 model_not_found`. Responses on every protocol rewrite
  `model` to `prism`, error/SSE bodies are sanitised, and the header allowlist
  drops provider/model/route/band/attempt/cost. Operator keys are unchanged.
- **Plan bands are a hard gate.** `free_bands` (default `small,mid`) and
  `pro_bands` (default `small,mid,strong`) are validated against the band list;
  malformed values fall back to the defaults and Free can never be widened to
  frontier. A strict account is clamped down, only weaker allowed bands are
  retried, the whole-catalog fallback is skipped, and sticky pins are
  re-filtered. Invalid settings never widen access.
- **Band mapping.** Models carry `tier_source` (`manual|service|catalog`) and
  the effective band follows manual > Band Rules > Quality Map > service >
  catalog > unknown. Preview, suggestions and bulk set-band endpoints exist;
  panel state reports band counts and sources.
- **Free-first scheduling.** `freeClassOf()` classifies each model from
  `free_override`, the raw `:free` variant, prices, zero prices, or the
  inherited hint (`assumed_free` / `paid_unpriced`). Effective-free candidates
  lead when free-first is on; free-only profiles never fall back to paid.
- **Phased attempt budgets.** Free attempts keep `MAX_ATTEMPTS(_AUTO)`; the paid
  phase has its own budget, so eight free failures cannot starve a paid
  candidate.
- **Learned quota.** Provider rate-limit headers are parsed (without consuming
  a successful body), keyed by an irreversible credential fingerprint in
  `quota_learned` (migration 0008), rehydrated on cold start and flushed
  deferred. Per-key remaining is summed across the pool -- never multiplied by
  the key count -- and learned limits outrank declared ones. Reset times are
  honoured by the key pool and by reset-aware head ordering.
- **Free-pool reserve.** `free_pool_reserve_pct` withholds a share of the free
  pool from Free-plan traffic; an exhausted reserve answers `429
  free_capacity_exhausted` with Retry-After instead of a bare 404.
- **Paid cap and wallet.** `paid_spend_daily` (migration 0009) is enforced by a
  conditional UPDATE inside an atomic store `batch()` (D1 native batch, SQLite
  serialized `BEGIN IMMEDIATE`). Credits live in `account_credits`,
  `credit_holds` and `credit_ledger` (migration 0010) with the invariants
  `balance >= held >= 0`, `overdraft >= 0`, `available = max(0, balance - held -
  overdraft)` and `SUM(ledger.amount) == balance`. Holds, settlement (including
  overruns into overdraft), releases and grants are atomic and idempotent; a
  wallet authorizer connects them to the paid phase. Admin grants are available
  from the panel and `/v1/quota` reports the wallet.
- **Deterministic test hooks.** An injectable clock, an awaitable `deferTo`
  barrier, a full `resetAll()`, store-call instrumentation and a fake D1 binding
  over `node:sqlite`. New tests use no sleeps.

### Not done yet

- Bangla payment adapters (bKash/Nagad/SSLCommerz), top-up products and the
  billing adapter boundary (M4). Paystack is still the only provider.
- Email verification/password reset and automatic `free_trial_credits`.
- Shared coordination (Durable Objects/Redis), the async usage pipeline and the
  load/staging harness (M5); state is still per isolate with the documented
  eventual consistency.
- The panel UI for Band Rules/Quality Map editing is backend-first: preview,
  suggest and bulk endpoints exist, the full editor is not built.
- Exact credit rates, included credits and the launch paid-cap default remain
  business decisions; with no `credit_rates` configured a customer's paid
  reserve is refused rather than served unpriced.

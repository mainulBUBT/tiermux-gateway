# TierMux Gateway

A self-hostable LLM gateway that speaks the **OpenAI** (chat completions and
Responses), **Anthropic** and **Gemini** (`generateContent`) APIs over one
endpoint, routes across many providers with key rotation and automatic fallback,
and runs on either **Cloudflare Workers + D1** or **Docker / Node + SQLite** from
a single source tree.

It is a separate product from the TierMux control plane, and it does not need
one. The provider list and every model ship **inside** the gateway: they are
written into its own database on first boot, and the panel shows all of them and
is where they are managed. All inference runs with **your own provider keys, on
your own infrastructure**.

```
Your gateway  ──►  your providers, your keys, your quota
   ▲                    the provider list and models are
   │                    stored in the gateway itself
   └── your clients: OpenAI SDK, Claude Code, Codex CLI, Cline, Zed, ...
```

**What never leaves your deployment**: prompts, responses, tool calls, provider
keys, issued API keys, routing state, usage counters. A default install makes no
outbound request at all to load a catalog — there is nothing to fetch. There is
no heartbeat, no telemetry and no usage reporting — by design, not by
configuration.

---

## Your providers, your models

Every comparable self-hosted gateway makes you maintain the provider and model
list by hand; this one starts from a list it carries and then hands the same list
to you.

- **Services** lists every provider with its base URL, key pool, health and
  **every model it carries** — all of them, not a sample. Expand a row to see
  them, add keys, fetch a model list from the endpoint, or add a provider of
  your own.
- **Models** lists every provider and every model in one table, with a chip per
  provider for the count: search, filter by capability, or click a provider to
  see exactly what it carries. Each row has its own on/off switch.
- **My models** maps one name of yours onto any number of `provider/model`
  pairs, ordered for failover.

This gateway ships **empty**. There is no bundled provider directory: every
service in it was added here, from the Panel, and lives in this deployment's
database, so switching one off is a local change that survives restarts. A
provider directory (hundreds of services, a catalogue to browse) is a separate
product with its own release cycle — a gateway's job is to route the pairs it was
given. Nothing is ever fetched from anywhere to build the list.

**A model of yours is a product, not a pair of ids.** Alongside the name you
sell, My models takes a display name, a description, the context window it really
carries and its price per million tokens. Those are yours: the catalog describes
what a provider lists, only you know what you charge. `/v1/models` returns them
on your name (`display_name`, `context_window`, `pricing`, `description`), and the
public `/models` page opens with *your* models — name, context, price, and how
many services stand behind the name — before the catalog it is built from.

---

## Install

### Cloudflare Workers + D1 — one click

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/YOUR-ORG/tiermux-gateway)

Forks the repo into your GitHub account, provisions the D1 database, deploys,
and sets up Workers Builds so every later push to your fork auto-deploys. No
local tooling — a browser and a Cloudflare account is the whole list.

The database schema is applied **by the app itself** on first request, so there
is no migration command to run here or after any future update.

<details>
<summary>Manual path, if you already have <code>wrangler</code></summary>

```bash
git clone https://github.com/YOUR-ORG/tiermux-gateway && cd tiermux-gateway
npm install
npx wrangler d1 create tiermux-gateway     # paste the id into wrangler.jsonc
npx wrangler deploy
```
</details>

### Docker / Node + SQLite

```bash
git clone https://github.com/YOUR-ORG/tiermux-gateway && cd tiermux-gateway
docker compose up -d
```

Then open <http://localhost:8788/panel>. State lives in a named volume, so the
admin account, provider keys, API keys and usage counters survive
`docker compose down` and every image update.

Configuration is two environment variables — `PORT` and `DATA_DIR` — mirroring
the Workers binding shape. There is no third: the service list is the
deployment's own, added from the panel, and nothing is fetched to build it.
No Redis, no Postgres: SQLite is enough at
single-install scale, and it is the same engine D1 runs on, so both targets
share one schema rather than two that merely look alike.

Without Docker: `npm install && npm start` on Node 22.5 or newer (the built-in
`node:sqlite` module is why there is no native build step).

### First run

1. Open `/panel`. With no admin yet you land on `/panel/install`.
2. Set an admin username and password. That is the whole form — you are not
   asked where the catalog lives, because it is already here: the provider list
   and every model are written into this install's database on first boot.
3. Install **locks** — `/panel/install` stops working, so nobody can claim the
   account after you.
4. Add a provider key under **Providers**, create an API key under **API keys**.

`/v1/*` cannot be served until at least one API key exists. There is no open
mode and no default password.

---

## Connect a client

The two SDKs do **not** take the same base URL. This is the most common way to
get a working gateway that appears broken:

| Client | Setting |
| --- | --- |
| OpenAI SDK | `base_url = https://YOUR-DEPLOYMENT/v1` |
| Codex CLI | `base_url = "https://YOUR-DEPLOYMENT/v1"` with `wire_api = "responses"` |
| Claude Code | `ANTHROPIC_BASE_URL=https://YOUR-DEPLOYMENT` — **no `/v1`** |

The OpenAI SDKs append `/chat/completions` to the base URL, so `/v1` belongs in
it. Claude Code appends `/v1/messages` itself, so a base URL ending in `/v1`
produces requests to `/v1/v1/messages` and a 404 on every call.

```bash
export ANTHROPIC_BASE_URL=https://YOUR-DEPLOYMENT
export ANTHROPIC_AUTH_TOKEN=tmx_your_key_here
claude
```

Prefer `ANTHROPIC_AUTH_TOKEN` (sent as `Authorization: Bearer`) over
`ANTHROPIC_API_KEY` (sent as `x-api-key`); the gateway accepts both, but the
former takes effect without an interactive approval prompt.

Verify before blaming the client:

```bash
curl -X POST "$ANTHROPIC_BASE_URL/v1/messages" \
  -H "Authorization: Bearer $ANTHROPIC_AUTH_TOKEN" \
  -H "anthropic-version: 2023-06-01" \
  -H "content-type: application/json" \
  -d '{"model":"<alias-or-model>","max_tokens":16,"messages":[{"role":"user","content":"hi"}]}'
```

### Codex CLI

Codex removed `wire_api = "chat"` ([openai/codex#7782][codex-wire]): it now
speaks only the Responses protocol, so a gateway without `/v1/responses` cannot
serve it at all. This one serves it, and translates it to the
chat-completions shape every provider in the catalog actually speaks.

`~/.codex/config.toml` — the two top-level keys must come **before** the table
header, or TOML makes them part of it:

```toml
model = "auto"
model_provider = "tiermux"

[model_providers.tiermux]
name = "TierMux Gateway"
base_url = "https://YOUR-DEPLOYMENT/v1"
env_key = "TIERMUX_API_KEY"
wire_api = "responses"
requires_openai_auth = false
```

```bash
export TIERMUX_API_KEY=tmx_your_key_here
codex
```

- `env_key` names an environment variable, not the key itself.
- Codex reads `/v1/models` with a shape of its own: `{ models: [{ slug, display_name, ... }] }`,
  not OpenAI's `{ data: [...] }`. The gateway answers both in one object, so
  Codex's picker fills from the same list an SDK reads — and needs no key to do
  it. Codex requests (they carry `?client_version=`) also get a generic
  `model_messages.instructions_template` on each model: Codex 0.177+ rejects a
  catalog model that has none, and an empty one would strip the system prompt
  from every upstream call.
- `model = "auto"` in this file hands the choice to the gateway; a model id or
  alias pins it.
- What does not survive the translation: reasoning summaries are mapped from
  whatever the upstream reports as `reasoning_content` and are never encrypted
  content, and hosted tools (`web_search`, `file_search`, `local_shell`) are
  dropped — there is no OpenAI-side runtime behind a BYOK gateway to run them.
  Function tools, freeform (`custom`) tools, parallel calls, images and
  streaming all round-trip.

[codex-wire]: https://github.com/openai/codex/discussions/7782

### Gemini SDK

Point a Gemini client at this gateway and it speaks its own protocol:

```bash
curl "$BASE_URL/v1beta/models/auto:generateContent" \
  -H "x-goog-api-key: $GATEWAY_KEY" \
  -H "content-type: application/json" \
  -d '{"contents":[{"role":"user","parts":[{"text":"hi"}]}]}'
```

`x-goog-api-key` and `?key=` are both accepted, and `/v1beta/models` lists the
models in Gemini's shape so `client.models.list()` works. `:streamGenerateContent`
streams Gemini SSE frames; `:countTokens` answers without spending a request.
System instructions, images, function calls and their responses are translated to
the same OpenAI-shaped request the other surfaces use; `safetySettings`,
`responseSchema` and `thinkingConfig` have no portable equivalent and are dropped.

### Embeddings

`POST /v1/embeddings` (or `/embeddings`) is served with the same auth, routing
and failover as chat, relayed as-is to the provider's own embeddings endpoint.
Name the model: `auto` is refused here, because embedding spaces are not
interchangeable and a silently substituted model would corrupt a vector store.

### Claude Code specifics worth knowing up front

- **Model picker**: set `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1`.
  Discovery is off by default.
- Claude Code only keeps discovered models whose id contains `claude` or
  `anthropic`. A free model named `glm-5.2:free` will never appear in `/model`
  — give it an alias whose name carries `claude` if you want it there.
- **Prompt caching and the attribution block** survive only against a service
  added with the **Anthropic native** API shape (Services → Add provider →
  Anthropic): there the gateway relays your request as sent, `cache_control`
  markers included, so cache savings are real. Against an OpenAI-shaped
  upstream the translation must flatten block-form `system` into a string, the
  markers cannot survive, and caching is lost. Set
  `CLAUDE_CODE_ATTRIBUTION_HEADER=0` so the block does not leak into your
  prompt on those.
- `/fast` availability, Remote Control and voice dictation all talk to
  `api.anthropic.com` directly and never traverse a gateway. That is upstream
  behaviour, not something this gateway can restore.

---

## How routing decides

Precedence is fixed and deterministic:

1. exact alias
2. exact `model_id`
3. normalized model key — `deepseek/deepseek-v4:free` and `deepseek-v4` collide
   on one key, which is what makes cross-provider fallback possible
4. wildcard match
5. configured fallback alias (empty on a fresh install)
6. otherwise `404` — never a silent substitution

A name you mapped is special: it is answered by its own chain or not at all.
When nothing behind it can take the request, the request fails (and says which
service it is waiting on) rather than being served by an unmapped model.

Before any of that, a service or a single (service, model) pair switched off in
the admin panel is removed from the routing index — so it is unreachable by an
alias, a wildcard or the fallback too, and it disappears from `/v1/models`.

**Your own model names** live on the panel's **My models** tab. Type the name
you want to sell — `deepseek`, say — and the tab searches the whole catalog for
it: every provider that carries that model is listed with a checkbox, whether it
is free, its context window, and whether this install actually has a key for it.
Tick the ones you want and they become an ordered fallback chain behind that one
name. It writes the same alias described below; the picker exists because
finding out which of 45 services spell a model how, and which of them can
actually answer, is the part nobody should do by hand — and a mapping onto a
provider with no key is flagged in red rather than quietly spending an attempt
on it.

A client asks for your name exactly as it would ask for a catalog model, and the
gateway serves whatever the chain matches. Strategies: **ordered** — the first
provider answers, and a rate limit, a dead key or a 5xx moves the same request to
the next one; **round_robin** — spread the load across every match;
**lowest_latency** — order by the time-to-first-byte this gateway has measured
itself, sampling anything unmeasured once before the order settles. A mapped name
gets the wide attempt budget (up to eight providers per request) rather than a
catalog model's narrow one, because the chain is the operator's own instruction.

Because aliases resolve before model names, one can capture a name a client
insists on — Claude Code asks for `claude-sonnet-4-5` — and send it anywhere.
The raw form (wildcards included, like `deepseek/*`) is still under Settings →
Aliases.

### `auto` and its profiles

`auto` (also `default`, `openrouter/auto`, `tiermux/auto`) ranks the whole
catalog on facts — never on a quality judgement this gateway invented itself.
Two layers feed the score:

- **the catalog's prior**, curated centrally and shared by every install: the
  quality **tier**, free, tools, admin-recommended, reasoning, price, context
  window;
- **this install's own posterior**, learned locally and never reported
  anywhere: circuit state, per-model health, remaining rpm/rpd budget, observed
  success rate and observed time-to-first-byte.

The tier is the catalog's own `tags` entry — exactly one of `frontier`,
`strong`, `mid`, `small`, or `unknown` when the control plane could not resolve
the id to a real model. It is maintained from published benchmark scores rather
than derived from the model name, and the TierMux VS Code extension routes on
the same tag, so both surfaces agree about what a model is worth. Weighting is
per profile: it decides `auto:quality`, matters for a coding loop, and barely
registers for `auto:fast`, where the point is the first token.

One rule is not a weight but a floor: **a request carrying tools is never led
by a `small` or `unknown` model.** The engine offers tools on every attempt and
a nano-class model answers "I can't do that" instead of calling one. Those
models stay in the chain — behind every judged candidate — because a small
model that answers still beats a frontier one that is rate-limited.

**Who gets the turn.** The score orders the chain, but it does not crown a
single winner. Every candidate that is as good as the leader where it counts
shares the head: same quality tier (the next tier joins when fewer than three
qualify), able to answer right now (reachable, circuit closed, inside its
rpm/rpd), not failing more than 40% of the time, and free whenever the leader is
free. Among those, the one that has used the smallest share of its day goes
first — its spent rpm/rpd when the catalog meters it, its request count against
a 200-a-day default when it does not. So a day's traffic is spread across all
the good models instead of one favourite, and a model with a small daily budget
gets proportionally fewer turns instead of a 429 on its turn. Images and tools
are hard filters applied before any of this, so a vision request rotates over
the image-capable models only. Everything stays deterministic: the order comes
from counted usage, never from chance.

**One session, one model.** Fair use is spread *between* agent sessions, not
inside one. An agent loop is dozens of requests that are one conversation, and
a model handed a transcript of another model's tool calls tends to answer with
a summary instead of the next call — which Codex and Claude Code read as "done",
so the agent stops mid-task. The model that answered a session's first turn
therefore leads every later turn while it stays healthy (no hedging against it
either); when it fails, the turn fails over as usual and the session moves to
the model that rescued it. A session is named by what the client already sends —
Codex's `prompt_cache_key`, Claude Code's `metadata.user_id`, a chat client's
`prompt_cache_key` / `user` — or else by its system prompt and first message.
`x-tiermux-sticky: 1` marks a turn that stayed put. Idle sessions are forgotten
after two hours.

**An empty answer is not an answer.** A stream that ends with a finish reason
and nothing before it — no text, no tool call, no reasoning — is treated as a
failed attempt and the chain moves on, instead of being relayed to an agent
that would take it as the end of its task.

Bare `auto` reads the request and picks the profile itself, so a client never
has to know these exist: a request that declares tools or already carries a
tool exchange ranks as **coding** (tools and context first, proven tool-loop
health); one that explicitly asks for reasoning ranks as **reasoning**; plain
chat ranks **balanced** (free, healthy, capable, in that order). The response
says which in `x-tiermux-profile`.

It also spends by task size. Bare `auto` narrows itself to a quality band:
a short plain question goes to a **small** model, most turns to a **mid** one,
and work that asks for reasoning, a long prompt, or a tool loop already
underway to a **strong** one. One name always answers; underneath, the band
changes with the job, the way a fusion router spends a frontier model only
where it earns its keep. A band with nothing servable in it falls back to the
whole pool rather than failing the request.

**`prism`** is that same dynamic entry point under the name a coding agent
is configured with — the one name a client is ever told to configure. Its
retired predecessors (`auto`, `fusion`, `dynamic`, `default`) no longer
resolve at all: point the
client at `prism` and it never names a real model at all — the gateway picks
the model and its band per task, rotates and fails over underneath, and with
the upstream hidden the answer itself comes back under the `prism` name.
Effort arrives the way clients already send it — in the request's
`reasoning_effort` parameter, never in the model name: `low` spends small,
`medium` holds at mid, `high` (and above) earns strong — unless the work is
already large, which outranks a modest effort setting. Every model sits in a
band: one the catalog never tagged is unjudged and sits in mid, never
promoted to strong on a guess.

For the rare case where you want to override that, a `:profile` suffix is
accepted as the model name — `prism:coding`, `prism:fast` (lowest observed
time-to-first-token, avoids thinking models), `prism:free` (free only),
`prism:quality` (admin-recommended first, paid not penalised),
`prism:reasoning`. They are deliberately not listed in `/v1/models`.

A **band name is a profile too** — `prism:frontier`, `prism:strong`, `prism:mid`,
`prism:small` — and means "only models the catalog tagged that way", ranked
among themselves by the balanced weights. It is the way to ask for a class of
model without learning any model ids. None of these spellings are listed in
`/v1/models` — clients send the one name (`prism`) and the effort rides in
the request parameter; the `prism:` spellings resolve for anyone who
hand-writes them, the retired `auto:` ones do not. A band
asked for by name with nothing servable in it
resolves like any other unknown name — through the fallback alias if you set
one, otherwise a `404` that names what was asked for.

Every row of `/v1/models` carries its band in a non-standard `tier` field, and
the answer carries the band that actually served in `x-tiermux-tier` — so a
client can tell a frontier answer from the last-resort small model the chain
fell through to.

### Naming a model

Four names reach the same catalog, in this order of precedence:

| name | what it means |
| --- | --- |
| `prism`, `prism:<effort>`, `auto:<profile>`, `auto:<band>` | the gateway picks — by task shape, effort or profile, within one quality band |
| an alias you defined | your own name, matched to a pattern, served by your strategy |
| `provider/model-id` exactly as the catalog spells it | that row, pinned to that service |
| the **model key** (`glm-5.3-flash`) | the same weights wherever they are served |

The last one is the useful one for a coding agent and is listed as `model_key`
on every `/v1/models` row: a provider-scoped id pins the turn to one service,
while the key resolves to every service carrying that model, so a dead key or a
spent quota fails over instead of ending the turn. Spelling differences between
services (`mimo-v2.5-free` and `mimo-v2-5:free`) fold onto one key, so either
spelling finds both.

`/v1/models` lists models in the order `auto` would try them right now, so a
client's picker shows what this gateway currently believes is best first. It
needs no key: a picker can ask what the gateway serves before its owner has a
working credential, and a client carrying a stale one still recovers its list
instead of retrying a 401 forever. Inference is unchanged — every call that
spends a provider still demands a valid key. The picker advertises one entry
point — `prism` — and, unless **Own models only** is off, that is all it
lists: My models are not listed one by one any more. They sit behind prism,
tagged by band (see below), and prism reaches them tag-wise; their names
still resolve when a client asks for one directly.

Picking one of those own models fails over **inside its chain**: the request
tries every provider mapped to the alias, in the written order, and moves to
the next provider under the same name whenever one refuses — no key, switched
off, rate-limited, or "model not supported". The alias the caller used does
not change; what changes underneath is the provider (and its model id), which
Activity shows as requested → served. Only when the whole chain has refused
does the request fail, under the name that was asked for.

**Bands.** In the My models editor each model can be tagged for the prism
bands — **Strong**, **Mid**, **Small** — attached and detached freely, and a
model may carry several tags at once (the same GLM can perform in small and
in strong). Prism's pipeline is then: pick a band for the task → serve from
the My models tagged for that band, through their chains → fall back to the
catalog's own ranking inside the band. Tagging is how the operator says
"these are my models for this kind of work" without clients ever naming them.

**Chains.** An alias's pattern can be a comma-separated list, and with the
`ordered` strategy that list is a fallback chain you wrote by hand:

```
best   →   deepseek/deepseek-v4, gemini-3.8-flash, kilo/*      (ordered)
```

The first pattern's models are tried before the second's, and so on down; a
`429`, a dead key or a `5xx` on one steps to the next, and the first answer
is the answer. With `round_robin` or `lowest_latency` the same list is simply
a bigger match set. Aliases are Settings → Aliases, and a chain alias is
listed on `/v1/models` like any other name.

**Your own services.** Services → *Add provider* opens with a picker of the
well-known endpoints — OpenAI, **Anthropic (native)**, DeepSeek, Groq,
OpenRouter, Gemini, Mistral, Together, Fireworks, xAI, Cerebras, SambaNova,
NVIDIA NIM, Ollama, LM Studio, vLLM — searchable, each filling in its base URL
and capability defaults, with a link to where its keys are issued. Paste the
key, fetch its models, save; *Custom* keeps the blank form for anything
unlisted. Every service carries an **API shape**: OpenAI-compatible (the
default) or **Anthropic native**. A native service is spoken to in Anthropic's
own `/v1/messages`: a Claude Code client's thinking blocks, `cache_control`
markers and beta headers reach the upstream untouched, which is what makes
prompt caching and multi-turn thinking actually work against an Anthropic key;
clients speaking the other protocols are translated both ways, with thinking
arriving as `reasoning_content`. Give it an
id, a base URL, the model ids it serves (or fetch them from its `/models`), a
quality band and capability flags, and it joins routing exactly like a
catalog service: `auto` ranks it on the band you gave it, aliases and
wildcards match it, its key gets a pool, circuits and probes cover it, and
the backup carries it. Same id as a catalog service and yours replaces it.
On Cloudflare Workers a `localhost` URL is unreachable; use a tunnel or the
Docker/Node build for a local model.

Before ranking, three things are checked against the request itself: a request
that declares tools only gets tool-capable models; one that carries an image
only gets vision models; and a prompt is steered away from any model whose
context window cannot hold it (when nothing can, the largest windows are kept
and the upstream gets to say so). A request that asks for reasoning
(`reasoning_effort`, an explicit Anthropic `thinking` budget, a Responses
`reasoning.effort`) tilts the ranking toward thinking models without
overriding a free, recommended one.

Then, per attempt: the provider's key pool is rotated round-robin, providers
with an open circuit are tried last rather than dropped, and at most three
providers are attempted for a named model — eight for `auto`.

**A pool is one account per key.** Paste several keys for one service and the
gateway treats them as several accounts: the catalog's `rpm`/`rpd` are per key,
so three keys carry three times the budget, and a key that gets a `429` is
parked on its own while the rest keep serving. Each key's own spend is counted
against its own budget, and a key whose share is used up is skipped before it
can earn the `429` — the pool hands the request to the fresh account instead.
**Key rotation** (Settings → Routing) decides the order: *round robin* walks
the pool as written; *least used first* hands each request to the key that has
spent the smallest share of its day, so a pool of accounts drains together
instead of one burning out at a time; *shuffle* picks a random live key on every
request, so no caller is tied to one account. Give each key a name in Services
(`work`, `personal`) and the panel chip shows the name beside the masked tail,
so you can tell which account is which. A `429` or `401` on one key moves the
same request to the next key in the pool, so a pool with a live key never costs
you the request. A key the service rejects twice is switched off rather than
retried forever — see the failure policy below.

Each credential is its own row in `provider_keys_pool` (migration 0011) with a
stable `pk_…` id. Per-key health (cooldown, rejection strikes, daily counters)
is addressed by that id, so adding, removing or reordering a sibling never
transfers one key's state to another; the panel also round-trips the id, so two
keys sharing a last-four tail are still told apart on save. The legacy
`provider_keys` JSON table is left untouched and migrated once on first boot.

### Latency

The gateway's own cost on a request is one JSON reshape: settings, the key
pools and the caller's API key are read through a 10-second in-memory memo, so
the request path makes no storage round trip at all in the common case (on
Workers each D1 query is a network hop, and three of them used to sit ahead of
every upstream call). A write through the panel drops the memo in the isolate
that made it, so a change is immediate there and seconds old elsewhere.

The slow tail is hedged rather than waited out. When the first service has been
silent for longer than it usually takes -- three times its observed time to
first byte, floored at 1.5 s, capped at 8 s, 4 s for a pair never seen -- the
next candidate is asked in parallel, whichever answers first is served, and the
other is cancelled so it stops generating for nobody. Only a *different*
service is raced (a second call to the one that is already slow is not a hedge)
and there are never more than two in flight. It costs a second upstream call
only on the slow tail, never on the common case -- and that tail is rationed:
at most a tenth of a minute's requests are hedged (never fewer than two, so a
quiet install still benefits), a hedge is only sent to a service with at least
a quarter of its rpm/rpd budget unspent, and a service that loses a race is
remembered as slow, so it stops being tried first and stops needing to be
hedged. Pin the threshold or switch it off with **Hedge after** in Routing.

A named model carried by several services keeps the catalog's order unless one
of them has shown itself markedly slower to the first byte than the fastest
(more than twice as slow *and* more than a second behind); that one moves to
the back. Aliases can ask for `lowest_latency` outright.

### Failure policy

Deliberately not uniform:

| Upstream result | What happens |
| --- | --- |
| Transport error / timeout | Fall over. Nothing reached the wire, so a retry cannot duplicate a generation. A service that accepts the connection and then goes silent is hedged long before the timeout (see Latency above). |
| `429` | Parks **that key** and tries the next key in the pool, then the next provider. For as long as the service's `Retry-After` (or `x-ratelimit-reset`) says, 60 s when it says nothing, and until midnight UTC when the message says the *daily* quota is gone. Rate limiting is a property of the credential, not of the provider's health, so it never opens the circuit. |
| `401` / `403` | The key is dead: parked for 15 minutes, the same request moves to the next key in the pool. A second rejection at least a minute later **switches it off** — written to the service's key row, so it survives a restart and a health reset, and no user request ever carries it again. It is not forgotten: the background probe asks the service again with one cheap request on a backoff of 1, 2, 4, 8, 16 then 24 hours, and the moment the service accepts the key it is switched back on. You can also switch it on in Services at any time. A key *you* switch off is never asked. |
| `402` / `404` / `405` / `501` | The provider cannot serve this model or account: fail over, nobody blamed, the pair remembered. |
| `5xx` | Counts toward two circuits: the provider's (five consecutive failures) and that one model's (three). |
| `4xx` | Relayed to you **byte-for-byte** and not retried. The request is wrong; asking three providers produces the same rejection three times and hides the message. |
| Stream dies before its first token | Falls over. HTTP 200 and headers are not commitment. |
| Stream dies **after** its first token | Never falls over. The failure is reported inside the stream. Switching providers mid-answer would duplicate generation and, worse, re-run tool calls. |

That last pair is the whole reason streaming is handled the way it is, and the
`4xx` row is why upstream errors are never wrapped: Claude Code's automatic
recovery matches on the upstream's own error wording, so an envelope of ours
would break it even with the status code preserved.

One answer is the gateway's own. When **every** attempt a request made was told
`429` — every key of every candidate parked — the caller gets a `429` with a
`Retry-After` naming when the first key comes back, not a `502` dressed up as a
provider outage. A client that honours the header stops spending its own
retries against a quota wall.

### Recovery

- **Circuit windows escalate.** The first open lasts a minute; each consecutive
  re-open doubles it, capped at 30 minutes; one success resets the escalation.
  A provider that is hard down for an hour is not re-tried every minute.
- **Half-open admits one probe.** When the window expires, exactly one request
  probes the provider; concurrent requests skip it (without blame) until the
  probe resolves. A failed probe re-opens immediately.
- **One broken model does not take its provider offline.** Three consecutive
  `5xx` on one (service, model) pair sidelines that pair for five minutes while
  its siblings keep serving.
- **Budgets are skipped before they cost a 429.** The catalog's per-key
  `rpm`/`rpd` are counted against each credential in the pool; a key whose own
  share is spent is skipped outright, and one with nothing left at all goes to
  the back of the list rather than earning a rate limit.
- **Health state survives a restart.** Circuits, cooldowns, per-pair
  observations and quota windows are flushed to storage every 30 seconds and on
  shutdown, and restored on cold start — so a Workers isolate recycle does not
  cost five wasted requests re-learning which provider is sick. *Clear health
  state* in Settings forgets all of it, in memory and on disk. It does **not**
  switch a key back on: that verdict is kept with the key, not with the health
  doc, because it is a statement about the credential and not about the moment.
- **A switched-off key stays off until you say otherwise.** Rejected twice, it
  leaves the rotation, its service stops counting it toward the quota budget,
  and a service whose whole pool is off is treated as one you never keyed — the
  request goes elsewhere and, if nowhere else exists, fails with *"every key for
  this service is switched off"* rather than trying a credential nobody is asking
  for any more. Services → that key → **on** puts it back.
- **Recovery is noticed without anyone paying for it.** Every five minutes (a
  Workers cron, an interval on Node) one single-token request goes to each
  provider whose circuit is due for a retry. Healthy providers are never
  probed; a provider still inside its cooldown is left alone.

## Providers and models are yours

The catalog ships inside the deployment and is written into its own database on
first boot — there is no control plane to point at and nothing is fetched. From
there it is yours to edit, all of it in the panel:

- **Services → Add provider** — a picker of well-known endpoints (OpenAI,
  Anthropic, DeepSeek, Groq, OpenRouter, Gemini, Mistral, Together, Fireworks,
  xAI, Cerebras, SambaNova, NVIDIA, Ollama, LM Studio, vLLM) that fills the
  base URL, API shape, quality band and capability defaults, then takes your
  key. Below the curated list sits the full provider list from the bundled
  TierMux catalog snapshot (`npm run known:update` refreshes it from
  tiermux.mainulislam3057.workers.dev/catalog, and the gateway itself never
  fetches), each arriving with per-model prices, context windows and
  capability flags already filled, so the Cost and Context filters work even
  where the endpoint's own list says nothing but bare ids. "Custom" is the
  blank form for anything else. A service with no key is
  skipped by the router rather than spending an attempt on a call that cannot
  succeed.
- **Models → Add model** — one model on one service, with its own display name,
  context window, quality band, free/paid flag, price per million tokens and
  tools/vision/reasoning flags. The id of any row opens the same editor, so a
  catalog model can be priced or re-capped without freezing the rest of that
  service's list.
- **My models** — your own name over several providers, in the order they should
  fail over. See below.

Everything is stored per install: `custom_providers` and `custom_models` in
settings, carried by the panel's Export/Import like every other operator choice.

## Selling access: free tier, then Pro

The gateway can also be the front door for other people — a public site,
accounts, self-service keys, metered budgets and a paid plan. None of it is
required: an install that never opens signups behaves exactly as it did before,
and every key issued from the panel's **Connect** tab carries no account quota
(it is your own credential).

**What a visitor gets.** `/` (landing), `/pricing`, `/docs`, `/signup`, `/login`
and `/account`. Signing up issues the first key immediately — no email
verification, no card — and shows it once; only a hash is stored, as with every
other key here. The panel stays at `/panel`, and no customer session opens it.

**What is metered.** Per account, summed across every key it holds, in hourly
buckets over a rolling window (so capacity returns an hour at a time instead of
in one cliff at midnight):

| | Free | Pro |
| --- | --- | --- |
| Requests | 5,000 / 24h | none |
| Tokens (in + out) | 1,000,000 / 24h | 30,000,000 / 30d |
| Burst per IP address | 100 / min | 100 / min |
| Input per request | 32,000 | 32,000 |
| Output per request | 8,192 — applied whether or not `max_tokens` was set | 8,192 |

Every number is editable under **Settings → Access**, and the pricing page is
rendered from the same object the quota engine enforces, so it cannot advertise
something the gateway does not do. `GET /v1/quota` returns the plan, both
budgets and what is used; a `429` names which budget ran out and sends a
`Retry-After` for when it starts coming back. `/v1/models` and
`/v1/messages/count_tokens` never spend budget — a client refreshing its model
list would otherwise eat the quota it needs to work.

The per-key budget idea was deliberately not used: minting a key is instant, so
a per-key allowance is resettable in about ten seconds. Keys are credentials,
not allowances. For the same reason an account gets **one key**: rename it, or
rotate it to mint a new secret, or delete it and make another — adding a second
key would be adding a second allowance. `keys_per_account` under
**Settings → Access** raises the ceiling if you want more.

**Account token caps** sit on top of the plan budget and apply to Free and Pro
alike: four rolling windows — 5 hours, 24 hours, 7 days, 30 days — each with its
own ceiling and its own switch. The 24-hour window ships at 1,000,000 tokens and
the other three are lifted, which is the state a fresh install should be in.
Unticking a window lifts it entirely rather than setting it to zero (the number
is kept, so ticking it again restores it), and a window ticked on with `0` caps
nothing. A refused request says which window ran out, and `/v1/quota` reports
all four so a client can see the lifted ones too.

**Pro** is prepaid days and never renews itself; buying again extends from
whatever is left. Paystack (card and M-Pesa on one account) is wired up: paste
the secret key under Settings → Access, add `https://your-host/billing/webhook`
in the Paystack dashboard, and the pricing page starts selling. A plan is
extended only by a payment the *provider* confirms — the browser's return to the
callback URL is verified server-side, and the signed webhook covers a buyer who
closes the tab. An operator can also grant Pro by hand on the **Users** tab,
which is how a bank transfer or a comp is handled.

**Signups are closed by default** (`public_signup = '0'`): a gateway that has
just been installed has no catalog to sell yet and should not look like a shop.
Open them under Settings → Access — handing out keys is the point of this
mode. Switch it off under Settings → Access and keys are
issued only from Connect, or per account on Users.

## Operating it

**Backup** — Settings → Backup exports one JSON file: provider keys in full,
issued API keys as the hashes that were stored (the full values never were),
aliases, switched-off services and models, the fallback. Import merges it
back; the admin account is never part of it. Per-key rate limits use a
sliding window, so a burst across a minute boundary cannot double the limit.

**Database sync** — the setup wizard and the CLI can copy a deployment's D1
data down to the local `data/gateway.db`, and send local changes back. In the
wizard, verify your Cloudflare token on the Cloudflare screen and use
**Database sync** there; from a terminal:

```bash
npm run cli db list  --token $CLOUDFLARE_API_TOKEN
npm run cli db pull  --url https://YOUR-DEPLOYMENT --token $CLOUDFLARE_API_TOKEN
npm run cli db diff  --url https://YOUR-DEPLOYMENT --token $CLOUDFLARE_API_TOKEN
npm run cli db push  --url https://YOUR-DEPLOYMENT --token $CLOUDFLARE_API_TOKEN
npm run cli db passwd --url https://YOUR-DEPLOYMENT --token $CLOUDFLARE_API_TOKEN
```

Rows are matched by primary key, so a push sends only inserts, updates and
deletes. Logs, routing state and the schema marker are excluded by default;
`--tables all` (or a comma-separated list) overrides that. The token is the
same Cloudflare API token a deploy uses, and the URL must be the deployment's
workers.dev address.

`db passwd` is the locked-out path: the panel stores only a PBKDF2 hash of the
admin password, so a forgotten one cannot be read back, only replaced. It asks
for the new password (or takes `--password` / `TIERMUX_NEW_PASSWORD`) and
rotates the session salt, which signs out every old cookie.

**Catalog updates** are yours. There is no remote to poll: the services and
models are the ones added from the panel's Services and Models tabs, stored in
this deployment's database, and a provider's own `/models` listing is the only
thing ever read over the wire — on a click, with your key, when you add or
refresh a service.

**Code updates** are always an explicit action of yours:

- Cloudflare: GitHub's *Sync fork* button; Workers Builds redeploys.
- Docker: `docker compose pull && docker compose up -d`.

This gateway will never fetch and run new code on its own. It holds your
provider keys and proxies your traffic; a self-updating gateway would be a
supply-chain risk, not a convenience. Schema changes ride along with the code
update and are applied at startup, so there is never a separate migration step.

**What is logged**: request id, model, selected provider, key index, attempt,
status, latency, error code, and the provider's own token counts — on streams
too, where the gateway asks the upstream for usage on your behalf and writes
the row when the stream ends. Never prompts, responses, tool payloads,
headers or keys — there is no configuration flag to turn that on.

**Activity and Reports.** Activity filters on the server — succeeded, failed,
streaming, API shape, and a **Requested name** list built from the names the
log actually holds — so a failure 200 rows back is still found. A row opens in
place to show the attempt chain. Reports covers the trailing 24 hours per
requested name and per My models alias: requests, success rate, median TTFT,
tokens, estimated cost, and the per-pair split of an alias (which service
actually took the turns). Opening an alias's configuration from Reports shows
each pair in its chain with that pair's own requests, tokens and spend beside
its health.

**Quota on the Services row.** A service that declares `rpm`/`rpd` shows what
it has spent against that ceiling — the same per-key counters the pool skips a
spent credential on, multiplied by the pool's size, with a keyless service
counting one share. It turns amber at 85% and red when the window is used up,
so "why did this backend stop taking turns" has an answer before a `429`
reaches a caller. A service with no declared ceiling shows no badge rather
than a made-up denominator.

**Tokens and cost.** Every JSON answer carries `x-tiermux-prompt-tokens`,
`x-tiermux-completion-tokens`, `x-tiermux-cost-usd` and
`x-tiermux-list-cost-usd`: the tokens priced at the catalog's list rate for the
pair that answered, and what they actually cost you, which on a free pair is
`$0`. The Overview sums both over the last 24 hours and names the pairs the
tokens went to; the gap between list and cost is what the free tier saved.
It is the provider's usage object times a published price — an estimate for
comparison, never a bill. A streaming client that sends
`stream_options.include_usage` gets the usage chunk through; one that does
not never sees it.

---

## Development

```bash
npm install
npm run dev          # Workers, via wrangler
npm run dev:node     # Node, on :8788
npm test             # the whole suite, against a mock upstream
```

The tests mock the upstream on purpose: falling back when a stream dies before
its first token, refusing to after, and relaying a `4xx` verbatim cannot be
provoked on demand against a real free-tier provider, and a test that only
passes when someone else's quota is available is not a test.

**Probing a live deployment.** `scripts/probe-keyless.mjs` (also `npm run
probe`) sends one tiny call per model of every keyless service, or every
service with `--all`, against a running gateway:

```bash
GATEWAY_URL=https://your-host GATEWAY_KEY=tmx_... npm run probe
GATEWAY_URL=https://your-host GATEWAY_KEY=tmx_... npm run probe -- --surfaces --strict
```

`--surfaces` adds one real call per API surface the gateway speaks — OpenAI
chat, Anthropic messages, OpenAI Responses, Gemini `generateContent` — which is
what catches a broken translator or adapter before a client does. `--strict`
exits non-zero when a probed service answered nothing or a surface failed.

`.github/workflows/nightly-probe.yml` runs the surface check nightly against a
deployment. Set the repository secrets `GATEWAY_URL` and `GATEWAY_KEY` and a
variable `SURFACE_MODEL` (a model id the key may call); without them the job
skips with a notice instead of failing. It is the only workflow in the repo and
it only makes outbound calls to the deployment you name — nothing here changes
the gateway's own no-telemetry rule.

## Layout

```
worker-entry.js          Cloudflare entrypoint (binds D1)
node-entry.js            Node entrypoint (binds SQLite)
src/app.js               Hono app: /v1/* and /panel/*
src/inference.js         attempt loop, fallback and commit rules
src/router.js            model resolution and precedence
src/keypool.js           key rotation
src/state.js             circuit breaker, in memory
src/config.js            the catalog: seed it once (empty), validate, cache
src/providers/           openai.js, anthropic.js (inbound), anthropic-up.js (native
                         upstream), responses.js, gemini.js, stream.js
src/known.js             the bundled TierMux catalog reference: provider ids, per-model
                         prices and capability flags (snapshot; refreshed only by the
                         Settings sync button or its optional schedule)
src/accounts.js          public accounts: signup, sessions, their keys, quotas
src/plans.js             plan limits, parsed from settings in one place
src/billing.js           Paystack checkout, verification and webhook
src/site/                the public site (landing, pricing, docs, account)
src/panel/               admin UI (no framework, no build step)
src/store/               schema, migrations, d1-store.js, sqlite-store.js
```

Both deploy targets share every file above `src/store/*-store.js`. There is no
Workers-only or Node-only routing, adapter or panel logic.

Background research on other open-source routers and inference engines, with
licences and how they compare to this gateway, is in
[OSS-ROUTER-OPTIONS.md](OSS-ROUTER-OPTIONS.md). It is planning material, not code
the gateway runs.

## Licence

MIT.

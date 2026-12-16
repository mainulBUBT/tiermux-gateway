# Open-source routers and inference engines for running your own LLM service

Research date: 2026-12-09. Stars, licenses and last-push dates read from the GitHub API
on that date; features read from each project's own README/docs. Re-check before
committing, because this field moves weekly.

The question has two halves, and they are bought separately:

1. **Routing / control plane** — auth, virtual keys, metering, billing, failover,
   provider adapters. Turns provider keys into a product.
2. **Serving / inference engine** — actually runs model weights on your GPU.
   Only needed if you serve models yourself instead of reselling upstream providers.

Most "open-source LLM router" projects are layer 1. Layer 2 is vLLM/SGLang/Ollama.

---

## 1. Routing and control-plane projects

| Project | License | Lang | Stars | Last push | What it is |
|---|---|---|---|---|---|
| [LiteLLM](https://github.com/BerriAI/litellm) | MIT (except `litellm/enterprise/`) | Python + Rust core | 64.8k | 2026-12-09 | The reference OpenAI-compatible gateway for 100+ providers. Virtual keys, spend tracking, budgets, guardrails, load balancing, admin dashboard, `/chat/completions`, `/responses`, `/messages`, embeddings, images, audio, batches, rerank. Self-hosted proxy or Python SDK. 1.5k open issues, 4.8k open PRs — very active, but noisy. |
| [Agent Router](https://github.com/theagentrouter/agent-router) (formerly Envoy AI Gateway) | Apache-2.0 | Go | 2.5k | 2026-12-08 | Control plane for AI traffic on Envoy/Envoy Gateway. Two-tier gateway pattern: tier one does auth, routing, global rate limits; tier two fronts a self-hosted model serving cluster with endpoint picker. `aigw run` for standalone laptop use on port 1975. Best story for Kubernetes + GPU clusters. New name and new home (Agentic AI Foundation) as of this research. |
| [Bifrost](https://github.com/maximhq/bifrost) | Apache-2.0 | Go | 10.3k | 2026-12-09 | 23+ providers, OpenAI/Anthropic/GenAI drop-in, web UI, automatic failover, weighted key load balancing, semantic caching, MCP gateway, virtual keys with budgets. Claims 11 µs overhead at 5k RPS. Enterprise clustering/guardrails are the paid tier. |
| [Plano](https://github.com/katanemo/plano) | Apache-2.0 | Rust (Envoy) | 7.1k | 2026-12-01 | AI-native data plane built on Envoy by Envoy contributors. Model routing by name/alias/preference via a 4B "orchestrator" model, agent-to-agent orchestration, filter chains for moderation, OTEL tracing. The routing models are hosted free in us-central; production/self-host is a conversation with them — that is a dependency to plan around. |
| [Portkey Gateway](https://github.com/Portkey-AI/gateway) | MIT | TypeScript | 13.5k | 2026-11-20 | Lightweight (<1ms overhead, 122kb) gateway, 1600+ models via configs, retries/fallbacks/load balancing/conditional routing, 40+ guardrails, local log console. Gateway 2.0 is merging the enterprise gateway into open source (pre-release branch). Hosted app is where prompt management, semantic cache and observability live. |
| [New API](https://github.com/QuantumNous/new-api) | **AGPL-3.0 + extra §7 terms** | Go | 53.3k | 2026-12-09 | Full commercial SaaS in a box: channels, model mapping, priority/weight routing, quotas, subscriptions, pricing expressions, users/groups/RBAC/OIDC/2FA, payment-style accounting, multilingual console, OpenAI/Anthropic/Gemini/Responses + realtime endpoints, JS task plugins for image/video. Built on One API. **License responsibilities below.** |
| [CoAI](https://github.com/coaidev/coai) | Apache-2.0 | TypeScript | 9.3k | 2026-03-12 | Multi-tenant AI one-stop: chat UI, admin, billing, 200+ models. Last push 9 months before this research — treat as less maintained. |
| [gpt-load](https://github.com/tbphp/gpt-load) | MIT | Go | 7.3k | 2026-12-08 | Narrow and useful: multi-channel, multi-credential key scheduling, weighted key pools, failover, request logs. Not a multi-tenant product — a key-pooling layer. |
| [One API](https://github.com/songquanpeng/one-api) | MIT | JavaScript | 37.5k | 2026-01-09 | The ancestor of New API. MIT, but quiet since early 2026. |

### License traps worth knowing before you pick a base

- **New API is AGPL-3.0 plus additional §7 terms.** If you run a modified New API as
  a network service, AGPL obliges you to offer the complete corresponding source to
  users of that service. The extra terms also require you to keep a visible
  "Frontend design and development by New API contributors." attribution and a link
  back to the upstream repo in the UI. Fine if you intend to be open source; a
  liability if your product is closed and you don't want to publish your fork.
- **LiteLLM** is MIT for everything outside `litellm/enterprise/`. Vendoring the
  enterprise directory pulls in a separate commercial license. Everything the
  gateway needs for a metered product is in the MIT part.
- **Portkey, Plano, Bifrost, Agent Router** are Apache-2.0/MIT — patent grant included,
  safe to build a closed product on. The catch is always *which features are in the
  paid tier* (Bifrost clustering, Portkey prompt/observability, Plano's routing models).

---

## 2. Inference engines (only if you serve the models yourself)

| Engine | License | Stars | Fit |
|---|---|---|---|
| [vLLM](https://github.com/vllm-project/vllm) | Apache-2.0 | 98.6k | The default. PagedAttention, continuous batching, broadest model/hardware support, OpenAI-compatible server built in. Start here for owned GPUs. |
| [SGLang](https://github.com/sgl-project/sglang) | Apache-2.0 | 39.6k | Higher throughput on structured output, prefix caching and multi-turn agent workloads. Good second engine to benchmark against vLLM on *your* models. |
| [Ollama](https://github.com/ollama/ollama) | MIT | 189.7k | Local dev, demos, single-GPU boxes. Not a multi-tenant serving tier. |
| llama.cpp / TGI | MIT / Apache-2.0 | — | CPU, Apple Silicon, or Hugging Face-native stacks. Same rule: dev and edge, not your main revenue tier. |

You do not need layer 2 to start. Reselling upstream provider keys through a router is
how OpenRouter, Requesty and the rest began; owning GPUs is a later, capital-heavy step.

---

## 3. What this project already has

`gateway/` is not a blank slate. It already implements the parts that New API and CoAI
are usually picked for:

- customer accounts, signup, per-account API keys (`src/accounts.js`)
- plans, daily token/request budgets, per-IP burst limits (`src/plans.js`)
- Paystack checkout + verified webhook billing (`src/billing.js`)
- weighted key pools, circuit breaking, provider probes (`src/keypool.js`, `src/probe.js`)
- OpenAI, Anthropic, Gemini and Responses providers with streaming (`src/providers/`)
- admin panel with exports, playground, request logs (`src/panel/`)
- catalog sync from a control plane, plus a 3.3k-line test suite

Rewriting that on top of New API means inheriting AGPL, a Go/React stack, and a
different billing model — to gain channel management you already have.

---

## 4. Three paths, and which to take

### Path A — Adopt a gateway wholesale (fastest to a running service)
Run **New API** or **LiteLLM** in front of your provider keys and sell keys from its
console. A weekend to a working product.

- Pick **LiteLLM** over New API if the product is closed-source: MIT, bigger provider
  surface, better `/responses` and `/messages` parity, spend tracking built in.
- Pick **New API** only if you accept AGPL (open-sourcing your fork) or are buying a
  commercial exception from QuantumNous. Its multi-tenant console, quotas and
  subscription accounting are genuinely more product-shaped than LiteLLM's.
- Cost: you inherit someone else's roadmap, issue backlog and data model.

### Path B — Keep this gateway, borrow the ecosystem around it (recommended)
Your control plane is already the expensive part, and it is written and tested.

- **Provider adapters / catalog**: keep yours; borrow LiteLLM's
  `model_prices_and_context_window.json` and Portkey's
  [models](https://github.com/Portkey-AI/models) database as price references so your
  pricing does not drift.
- **Metering and billing**: already yours (accounts + plans + Paystack). Nothing in the
  OSS gateways beats a billing flow tuned to M-Pesa/card for your market.
- **Reliability**: your keypool + circuit breaker is the gpt-load idea already
  implemented. If you want semantic caching or guardrails, run **Bifrost** (Go,
  Apache-2.0) as a sidecar in front of costly endpoints rather than as the front door.
- **Scale-out on Kubernetes later**: **Agent Router** (Envoy AI Gateway) is the right
  tier-two choice in front of vLLM pods when you buy GPUs; it is Apache-2.0 and
  designed exactly for that split.

### Path C — Own the inference (vertical integration)
Router from Path B in front of **vLLM** on rented GPUs (RunPod, Lambda, Nebius, or your
own metal), later **SGLang** for agent/structured-output traffic.

- Only worth it when (a) you have steady utilization above ~30-40% on a GPU, or (b) a
  model you must serve is not available from any upstream, or (c) data residency
  demands it.
- Watch margin: at low utilization, per-token cost on your own GPU is worse than
  reselling a provider's API.
- This is the one place where "own startup" inference is genuinely yours, and it is a
  capital decision, not a code decision.

**Recommendation: Path B now, Path C after the first paying cohort.** Path A is only
right if you want to validate demand in a week and don't care about the license or
long-term ownership.

---

## 5. Verified facts vs. claims

Read from READMEs, not benchmarked locally: latency/throughput numbers (Bifrost's 11 µs,
Portkey's <1ms, LiteLLM's 8ms P95) are each vendor's own claim. Star counts, licenses and
last-push dates came from the GitHub API on 2026-12-09. Feature parity between providers
(especially `/responses` and Anthropic `/messages`) varies by project and version —
verify against the endpoints you actually sell before migrating.

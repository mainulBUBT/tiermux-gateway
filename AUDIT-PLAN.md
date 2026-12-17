# Tiermux gateway - audit and fix plan

Written 2026-12-07, after the full audit. Two products are involved and they were
being shipped as one:

- **The gateway** (this repo, `gateway/`) - a self-hosted router. One name, N
  services behind it, failover inside that list and nowhere else. It ships
  **empty**: you add the services you pay for, you map your names onto them.
- **The catalog** (the parent `tiermux-admin` control plane, 43 providers / 379
  models) - a provider *directory*, a separate product with its own release
  cycle, consumed over HTTP, never bundled into the gateway's source tree.

---

## What the audit found

| # | Problem | Severity | Status |
| --- | --- | --- | --- |
| 1 | `src/catalog-seed.js` (84 KB, 43 providers, 379 models) shipped inside the gateway and was seeded on first boot, so every install carried the catalog as its own data | architectural | **fixed** - deleted, seed is empty |
| 2 | The seeded catalog made the chain-only guarantee leaky: a mapped name whose whole chain failed could be answered by an unmapped model through the gateway-wide `auto` fallback | correctness (your hard requirement) | **fixed** in `router.js` + `inference.js`, covered by a test |
| 3 | Install defaulted `fallback_alias = 'auto'`, which is what let #2 happen and turns strict routing off for every new install | correctness | **fixed** - install now ships `''` |
| 4 | Panel / README / STATUS copy described a shipped catalog that no longer exists | docs, UI | **fixed** |
| 5 | Panel readiness (Overview pill, My models rows) counted dead keys as usable, so a gateway with three dead keys read READY | UI truthfulness | **fixed** - live key health decides |
| 6 | Public `/models` page was broken-looking on an empty install (empty table plus a 0-model section) | UI | **fixed** - one honest empty state |
| 7 | The live dev install still stores the bundled 43/379 catalog next to your 5 custom services | data | **open - your call (A1)** |

---

## Done in this pass (verified)

- `gateway/src/catalog-seed.js` deleted; `seedConfig()` returns a validated **empty**
  config; `validateConfig` accepts empty only on an explicit `allow_empty`.
- **Chain-only routing enforced in two places**: `router.resolve` (a mapped name whose
  pairs are all unreachable fails with `chain_unreachable` and names the services) and
  `inference.execute` (refuses `fallback:auto` when the request asked for a mapped name).
  New test: `a mapped name is answered by its own chain or not at all`.
- Install ships `fallback_alias = ''` (`INSTALL_FALLBACK_ALIAS`); the Settings hint now
  explains what a fallback is for and what empty means.
- Panel: Overview readiness and the setup checklist use usable key health; honest empty
  states for services and for names; mapping copy states the chain-only contract.
- Site: honest empty state on `/models`. README and STATUS rewritten for an empty-shipping
  gateway.
- Suite: `255 tests, 255 pass`. A fresh install was exercised end to end (0 providers,
  `fallback_alias = ""`, install page, panel, empty models page).

---

## Left to decide or do

### A. Data and deployment

**A1. Trim the live install to its own five services.** `gateway/data/gateway.db` still
holds the 43-provider bundled catalog *plus* `deepseek`, `openrouter`, `opencode`,
`pollinations`, `locallm`. The code no longer ships that list, so it is stale data that
exists only on this machine. Either wipe the stored catalog and keep the five custom
services, or keep it deliberately as a test harness.

**A2. The deployed worker is behind.** `tiermux-gateway.mainulislam3057.workers.dev`
still answers 0.1.0 and is not installed; local is **0.1.1**. Deploy after A3.

**A3. Rotate credentials before any deploy.** The `admin` password and the `dev-curl`
key (`tmx_017b...`) are in this chat history; both must die before the gateway is
reachable from outside.

**A4. Dead service keys.** `openrouter` (`sk-or-test`), `opencode` (`sk-oc-test`),
`deepseek` (`sk-ds-test`) are placeholders, so `deepseek-v4.1` answers 502 by design
until real keys are pasted under Services.

### B. Product decisions

**B1. Personal router or seller?** The public site (landing, pricing, signup, accounts,
Paystack billing, plans, quotas) is live while `paystack_configured = false`. Two
coherent shapes:

- *Personal* (what you described): public signup off, pricing/signup hidden or 404, one
  key for you, panel only. About a day.
- *Seller*: keep it, add Paystack keys, decide plan limits, add abuse limits (the per-key
  rate limit already exists).

**B2. The catalog as its own project.** ~~The only contract between the two products is a URL~~
Resolved 2026-12-10: there is no contract any more. The remote fetch
(`TIERMUX_CONFIG_URL`) and the `/api/service-status` kill switch were removed
from the gateway, so the two products share no code path and no endpoint:

```
gateway  <-  (nothing)
```

An install's services come from its own panel alone. The B1 choice (personal
router vs seller) is unaffected.

### C. Phase 2 - split the repos (about half a day)

1. `git subtree split` (or a fresh repo seeded from `gateway/`) into its own repository
   with no `tiermux-admin` parent; CI runs the existing suite.
2. The catalog repo keeps 43 providers / 379 models and serves them at one documented,
   versioned endpoint.
3. ~~Delete the kill-switch poll or make it a pure hint~~ Done 2026-12-10: removed,
   along with the remote catalog fetch.
4. Make the README the gateway's front door (base URL, one key, three protocols,
   precedence, the chain-only guarantee) - mostly done.
5. ~~An "import a catalog URL" button in Settings~~ Dropped with B2: there is no
   remote to import from, by decision.

### D. Phase 3 - the admin visibility you asked for (about a day)

Per mapped name: requests, tokens, failures, and *which* backend took them; plus a budget
badge per service.

- `request_log` already stores `requested_model`, `provider_id`, `model_id`, `status`,
  `latency_ms`, tokens and `cost_usd`, so this is read-only feature work.
- ~~Add a `Requested name` filter to Activity (server-side, like the existing status filter).~~
  Done 2026-12-17: `GET /panel/api/logs?requested=` plus the names the log holds.
- ~~Add a per-alias table on My models: requests, success %, p50, tokens, spend, and a
  per-pair split.~~ Done 2026-12-17: Reports' *My model aliases* section carries tokens, and
  the alias dialog lists each pair with its own requests, success, tokens and spend.
- ~~Add a spend badge per service against its `rpm`/`rpd`.~~ Done 2026-12-17: a quota badge
  on the Services row, from the per-key counters x the pool size.

### E. Phase 4 - hardening before it faces other people

- ~~Run one real provider call per surface as a nightly job (`scripts/probe-keyless.mjs`
  already exists).~~ Done 2026-12-17: `--surfaces` / `--surfaces-only --strict` and
  `.github/workflows/nightly-probe.yml`; still to be proven on GitHub once a repo exists.
- Run the Cloudflare deploy path once against a real account; STATUS says it has never
  produced a real Worker.
- Anthropic-native upstream support (thinking blocks and `cache_control` survive only if
  we stop translating Claude to OpenAI shape) - needs a per-service `api_shape` flag.

---

## What already works and should not be rebuilt

- Four surfaces from one gateway key: OpenAI chat/completions, OpenAI responses, Anthropic
  `/v1/messages`, Gemini `/v1beta`, plus embeddings.
- Key pools with per-key health, parks and rotation; quota-aware strategies; weights 1-20;
  hedging; session affinity; dedup; streaming passthrough.
- Accounts with per-account budgets, Paystack billing, a panel with no framework and no
  build step, export/import, an activity log with a fast search path.
- Two runtimes from one source tree (Workers + D1, Node + SQLite).

Verify any of it with:

```bash
cd gateway && node --test 'test/*.test.js'
```

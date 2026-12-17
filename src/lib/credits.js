// Credits: what a paid call is worth, and the authorizer that holds the money
// before the call and settles it after.
//
// A hold is an estimate, deliberately conservative: the prompt tokens we know
// plus the output ceiling the plan already clamped the request to. Settlement is
// the truth from the provider's usage, and an overrun is collected only up to
// what the balance can give while protecting every other hold -- the rest is
// recorded as overdraft (see repo.settleCredits).
import * as repo from '../store/repo.js';
import { clockNow } from './clock.js';
import { tierOf } from '../router.js';
import { priceUsage } from './cost.js';

// { input_per_1k: { band: n, default: n }, output_per_1k: { ... } }. Anything
// malformed is dropped rather than guessed: a bad rate must not become a charge.
export function parseCreditRates(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try { obj = JSON.parse(raw); } catch (_) { return {}; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const out = {};
  for (const side of ['input_per_1k', 'output_per_1k']) {
    const m = obj[side];
    if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
    const clean = {};
    for (const [k, v] of Object.entries(m)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) clean[String(k).toLowerCase()] = n;
    }
    if (Object.keys(clean).length) out[side] = clean;
  }
  return out;
}

function rateFor(side, band) {
  if (!side) return 0;
  if (side[band] !== undefined) return side[band];
  if (side.default !== undefined) return side.default;
  return 0;
}

// Whole credits, rounded up, minimum one when anything is chargeable.
export function estimateCredits(rates, band, promptTokens, maxOutput) {
  const input = Math.max(0, Number(promptTokens) || 0);
  const output = Math.max(0, Number(maxOutput) || 0);
  const raw = (input / 1000) * rateFor(rates.input_per_1k, band) + (output / 1000) * rateFor(rates.output_per_1k, band);
  if (!(raw > 0)) return 0;
  return Math.max(1, Math.ceil(raw - 1e-9));
}

export function creditsForUsage(rates, band, usage) {
  if (!usage) return 0;
  const prompt = Number(usage.prompt_tokens != null ? usage.prompt_tokens : usage.input_tokens) || 0;
  const completion = Number(usage.completion_tokens != null ? usage.completion_tokens : usage.output_tokens) || 0;
  const raw = (prompt / 1000) * rateFor(rates.input_per_1k, band) + (completion / 1000) * rateFor(rates.output_per_1k, band);
  if (!(raw > 0)) return 0;
  return Math.max(1, Math.ceil(raw - 1e-9));
}

// Conservative USD for the daily cap: the prompt we know plus the full output
// ceiling, at the model's own prices. Never below a micro-dollar when any price
// exists, so a hold is visible rather than rounding to zero.
export function estimateUsd(model, promptTokens, maxOutput) {
  const inPrice = Number(model && model.input_price) || 0;
  const outPrice = Number(model && model.output_price) || 0;
  if (!inPrice && !outPrice) return 0;
  const raw = (Math.max(0, Number(promptTokens) || 0) * inPrice + Math.max(0, Number(maxOutput) || 0) * outPrice) / 1e6;
  return Math.max(1e-6, Math.round(raw * 1e6) / 1e6);
}

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const iso = (ms) => new Date(ms).toISOString();

// The per-request authorizer the executor calls before each paid attempt.
// `exempt` is false: this is real money. A hold that cannot be placed means no
// upstream call at all.
export function createWalletAuthorizer({ store, userId, access, promptTokens = 0, maxOutputTokens = 0, requestId, holdMs = 3600000 }) {
  const rates = parseCreditRates(access && access.credit_rates);
  const cap = Math.max(0, Number(access && access.paid_daily_usd_cap) || 0);
  let seq = 0;
  return {
    exempt: false,
    async reserve({ cand }) {
      const band = tierOf(cand.model);
      const credits = estimateCredits(rates, band, promptTokens, maxOutputTokens);
      // No rates configured means no price can be held: refuse rather than
      // silently serve paid capacity for free.
      if (credits <= 0) return { ok: false, reason: 'wallet' };
      if (cap <= 0) return { ok: false, reason: 'cap' };

      const at = clockNow();
      const dayUtc = dayOf(at);
      const usd = estimateUsd(cand.model, promptTokens, maxOutputTokens);
      const capRes = await repo.reservePaidSpend(store, { dayUtc, usd, cap, at: iso(at) });
      if (!capRes.ok) return { ok: false, reason: 'cap' };

      const id = requestId + ':' + (++seq);
      const hold = await repo.reserveCredits(store, {
        userId, requestId: id, amount: credits, at: iso(at),
        expiresAt: iso(at + holdMs),
        meta: JSON.stringify({ band, provider_id: cand.provider.provider_id, model_id: cand.model.model_id, usd })
      });
      if (!hold.ok) {
        // Neither side stands: the cap hold is given straight back.
        await repo.releasePaidSpend(store, { dayUtc, reserved: usd, at: iso(at) });
        return { ok: false, reason: 'wallet' };
      }
      return { ok: true, requestId: id, amount: credits, usd, dayUtc, band, model: cand.model };
    },
    async settle(token, usage, failed) {
      if (!token || !token.requestId) return;
      if (failed) {
        await repo.releaseCredits(store, { requestId: token.requestId });
        await repo.releasePaidSpend(store, { dayUtc: token.dayUtc, reserved: token.usd });
        return;
      }
      // Missing usage settles at the hold: never free.
      const actualCredits = usage ? creditsForUsage(rates, token.band, usage) : token.amount;
      const priced = usage ? priceUsage(usage, token.model) : null;
      const actualUsd = priced && priced.cost_usd != null ? priced.cost_usd : token.usd;
      await repo.settleCredits(store, { requestId: token.requestId, actual: actualCredits });
      await repo.settlePaidSpend(store, { dayUtc: token.dayUtc, reserved: token.usd, actual: actualUsd });
    }
  };
}

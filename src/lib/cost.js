// What a request cost, from the provider's usage object and the catalog's
// list price for the pair that served it. Prices are USD per million tokens,
// the unit the TierMux catalog publishes (pricing.input / pricing.output).
//
// Two numbers come out. `list_usd` is the price at the catalog's rate whether
// or not the model was free; `cost_usd` is what it actually cost the
// installer -- zero on an effectively-free pair, null when the pair is paid but
// has no published price (nobody can say what it cost). The gap between them is
// the free tier's saving, which is the figure the Overview reports. Neither is
// a bill: the catalog's prices are the provider's published rates, not an
// invoice.
import { freeClassOf } from './free.js';
export function usageOf(usage) {
  if (!usage || typeof usage !== 'object') return null;
  const prompt = Number(usage.prompt_tokens != null ? usage.prompt_tokens : usage.input_tokens) || 0;
  const completion = Number(usage.completion_tokens != null ? usage.completion_tokens : usage.output_tokens) || 0;
  if (!prompt && !completion) return null;
  return { prompt_tokens: prompt, completion_tokens: completion };
}

export function priceUsage(usage, model) {
  const u = usageOf(usage);
  if (!u) return null;
  const inPrice = Number(model && model.input_price) || 0;
  const outPrice = Number(model && model.output_price) || 0;
  const list = (u.prompt_tokens * inPrice + u.completion_tokens * outPrice) / 1e6;
  const listRounded = round(list);
  // The same verdict the router uses: a positive price is paid even when the
  // service preset says free, and an unpriced paid model is unknown, not zero.
  const cls = freeClassOf(model);
  return {
    prompt_tokens: u.prompt_tokens,
    completion_tokens: u.completion_tokens,
    list_usd: listRounded,
    cost_usd: cls.free ? 0 : (cls.source === 'paid_unpriced' ? null : listRounded)
  };
}

// Six decimals: a 40-token call on a $0.10/M model is $0.000004, which has
// to survive rounding or every small request reads as free.
function round(n) {
  return Math.round(n * 1e6) / 1e6;
}

export function formatUsd(n) {
  const v = Number(n) || 0;
  if (v === 0) return '$0';
  if (v < 0.01) return '$' + v.toFixed(4);
  return '$' + v.toFixed(2);
}

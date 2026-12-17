// Is a model actually free?
//
// The `free` flag alone is not an answer. A provider-wide preset marks every
// model on an aggregator free, and a model with a real price then reads as free
// -- which zeroes its cost and puts paid quota in the free-first pool. So the
// classification is per model, from the most specific evidence down:
//
//   1. an explicit per-model override (free_override === true)   -> free
//   2. the raw model id carries a :free variant                   -> free
//   3. a positive input or output price                           -> paid
//   4. both prices present and zero                               -> free
//   5. no price at all: the inherited free hint decides --
//      hint free  -> assumed free, hint paid -> paid but unpriced
//
// `paid_unpriced` is never eligible for the paid reserve: nobody knows what it
// would cost, so nobody can hold a cap or a credit against it.
export const FREE_SOURCES = ['override', 'variant_free', 'price', 'zero_price', 'assumed_free', 'paid_unpriced'];

function price(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function freeClassOf(model) {
  if (!model || typeof model !== 'object') return { free: false, source: 'paid_unpriced' };

  if (model.free_override === true) return { free: true, source: 'override' };

  // Read from the RAW id, before normalization collapses the variant away.
  const rawId = String(model.model_id || '');
  if (/:free$/i.test(rawId.trim())) return { free: true, source: 'variant_free' };

  const input = price(model.input_price);
  const output = price(model.output_price);
  if ((input !== null && input > 0) || (output !== null && output > 0)) return { free: false, source: 'price' };
  if (input === 0 && output === 0) return { free: true, source: 'zero_price' };

  if (model.free_override === false) return { free: false, source: 'paid_unpriced' };
  return model.free ? { free: true, source: 'assumed_free' } : { free: false, source: 'paid_unpriced' };
}

export function isEffectiveFree(model) {
  return freeClassOf(model).free;
}

// Stamps each model with the answer once, where the catalog is assembled, so
// ranking, cost and the panel read the same verdict instead of three copies of
// the precedence.
export function applyFreeMapping(providers) {
  return (providers || []).map((p) => ({
    ...p,
    models: (p.models || []).map((m) => {
      const cls = freeClassOf(m);
      return { ...m, effective_free: cls.free, free_source: cls.source };
    })
  }));
}

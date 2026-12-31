// A router is the operator's ordered policy list plus two switches: how the
// best-scored candidate is picked (selector) and what happens when it fails
// (fallback). The order is the weight -- first policy counts most -- and the
// service's profile weights are replaced by what the policies say. With no
// router saved the old profile weights apply unchanged, so nothing an existing
// install does changes until the operator saves a router.
//
// Every policy maps onto the scoring terms rankAuto already knows (src/router.js).
// `capability` has no score of its own: its filter (meetsHardNeeds) always runs,
// so listing it is a statement of intent the panel can show.
export const ROUTER_POLICY_IDS = ['health', 'performance', 'cheapest', 'quality', 'context', 'capability', 'fairness', 'headroom'];

export const ROUTER_POLICY_INFO = {
  health: { label: 'Health', hint: 'Prefer models that have been answering without failures or rate limits' },
  performance: { label: 'Performance', hint: 'Prefer the models with the fastest recent first byte' },
  cheapest: { label: 'Cheapest', hint: 'Prefer free models and the lowest price per token' },
  quality: { label: 'Quality band', hint: 'Prefer the stronger band: frontier > strong > mid > small' },
  context: { label: 'Context', hint: 'Prefer a larger context window' },
  capability: { label: 'Capability', hint: 'Only consider models that can take this request (vision, tools)' },
  fairness: { label: 'Fairness', hint: 'Spread traffic instead of piling onto one model at once' },
  headroom: { label: 'Quota headroom', hint: 'Prefer models whose daily allowance is not near spent' }
};

export const POLICY_KEYS = {
  health: ['health', 'failure', 'rate'],
  performance: ['latency', 'throughput', 'risk', 'explore'],
  cheapest: ['price', 'free'],
  quality: ['tier', 'recommended', 'reasoningWanted', 'reasoningUnwanted'],
  context: ['context'],
  capability: [],
  fairness: ['load'],
  headroom: ['headroom']
};

export const SELECTORS = ['argmax', 'weighted-random'];
export const FALLBACKS = ['next-best', 'retry-after-cooldown', 'abort'];

// What a fresh install runs with: the same mix the built-in Auto profile has.
export const DEFAULT_ROUTER = {
  enabled: true,
  policies: ['health', 'performance', 'cheapest', 'quality', 'context', 'capability'],
  selector: 'argmax',
  fallback: 'next-best'
};

export function parseRouterConfig(raw) {
  let v = raw;
  if (typeof raw === 'string') {
    try { v = raw.trim() ? JSON.parse(raw) : null; } catch { v = null; }
  }
  if (!v || typeof v !== 'object') return null;
  const policies = Array.isArray(v.policies)
    ? v.policies.map(String).filter((id, i, a) => ROUTER_POLICY_IDS.includes(id) && a.indexOf(id) === i)
    : null;
  return {
    enabled: v.enabled !== false,
    policies: policies && policies.length ? policies : DEFAULT_ROUTER.policies.slice(),
    selector: SELECTORS.includes(v.selector) ? v.selector : 'argmax',
    fallback: FALLBACKS.includes(v.fallback) ? v.fallback : 'next-best'
  };
}

// The weight map the order produces: shares proportional to (n - index), total
// 100, split evenly over the scoring terms a policy owns.
export function policyWeights(policies) {
  const list = (Array.isArray(policies) ? policies : DEFAULT_ROUTER.policies)
    .filter((id) => Object.prototype.hasOwnProperty.call(POLICY_KEYS, id));
  const n = list.length;
  if (!n) return {};
  const total = (n * (n + 1)) / 2;
  const w = {};
  list.forEach((id, i) => {
    const share = (100 * (n - i)) / total;
    const keys = POLICY_KEYS[id];
    for (const k of keys) w[k] = (w[k] || 0) + share / keys.length;
  });
  return w;
}

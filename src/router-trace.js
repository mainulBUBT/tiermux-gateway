// The last few routing decisions, so the panel can answer "why this model?"
// without storing every request. A ring in process memory: it is a window into
// what this isolate just did, not a log (the request log already keeps those).
const MAX = 25;
const buf = [];

export function pushRouterTrace(entry) {
  if (!entry || !entry.requested) return;
  buf.push(entry);
  while (buf.length > MAX) buf.shift();
}

export function recentRouterTraces() {
  return buf.slice().reverse();
}

export function clearRouterTraces() {
  buf.length = 0;
}

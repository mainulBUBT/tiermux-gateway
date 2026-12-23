// Stable identity for an upstream credential.
//
// Two things need to name a key without ever storing it in a lookup that a
// backup could reverse:
//
//   - keyFingerprint(): a short, non-reversible digest of the secret. Learned
//     quota (quota_learned) is keyed by it, so a key keeps its history when
//     the pool is reordered or the key is re-saved.
//   - newKeyId(): the primary key of a provider_keys_pool row. Unlike an array
//     position, an id does not move when a sibling is added or removed, so
//     live health (cooldown, strike count, per-key quota counters) follows the
//     credential rather than the slot it happened to occupy.
//
// Both are pure and dependency-free so they bundle unchanged on Workers and
// Node.

export function keyFingerprint(value) {
  const s = String(value == null ? '' : value);
  if (!s) return 'keyless';
  let a = 0x811c9dc5;
  let b = (0x9e3779b9 ^ s.length) >>> 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    a = Math.imul(a ^ ch, 16777619) >>> 0;
    b = Math.imul(b + ch, 2246822519) >>> 0;
  }
  return 'k_' + a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

// 16 hex chars (64 bits) of CSPRNG output behind a `pk_` prefix. Collision
// probability for a pool of thousands is negligible, and the id is never a
// credential: it only addresses the row.
export function newKeyId() {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  let hex = '';
  for (let i = 0; i < b.length; i++) hex += b[i].toString(16).padStart(2, '0');
  return 'pk_' + hex;
}

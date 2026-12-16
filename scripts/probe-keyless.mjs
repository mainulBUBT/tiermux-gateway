// Probes every keyless service in the catalog through a running gateway.
//
// Keyless services are the ones an installer can use before configuring
// anything, so they are also the ones most likely to have quietly died: no key
// means no account, no dashboard, and no notice when the free tier is
// withdrawn. This sends one real, tiny completion per model and reports what
// came back — which is the only way to tell "listed in the catalog" from
// "actually answers".
//
//   node scripts/probe-keyless.mjs                     # every keyless service
//   node scripts/probe-keyless.mjs --all               # every service with a key too
//   node scripts/probe-keyless.mjs --provider opencode # just one
//
// Env: GATEWAY_URL (default http://127.0.0.1:8788), GATEWAY_KEY (required),
//      PROBE_LIMIT (models per service, default 3).

const BASE = (process.env.GATEWAY_URL || 'http://127.0.0.1:8788').replace(/\/+$/, '');
const KEY = process.env.GATEWAY_KEY || '';
const LIMIT = Number(process.env.PROBE_LIMIT) || 3;

const args = process.argv.slice(2);
const ONLY = args.includes('--provider') ? args[args.indexOf('--provider') + 1] : '';
const ALL = args.includes('--all');

if (!KEY) {
  console.error('GATEWAY_KEY is required — create one under Connect in the panel.');
  process.exit(2);
}

const COOKIE = process.env.GATEWAY_COOKIE || '';

async function catalog() {
  // The panel's state carries the model list per service; /v1/models flattens
  // it and loses which service each model belongs to.
  const res = await fetch(BASE + '/panel/api/state', { headers: COOKIE ? { cookie: COOKIE } : {} });
  if (res.ok) return (await res.json()).providers;

  // Without a panel session, fall back to the public model list and group it
  // by owner — enough to probe, just without the keyless flag.
  const list = await (await fetch(BASE + '/v1/models', { headers: { authorization: 'Bearer ' + KEY } })).json();
  const byOwner = new Map();
  for (const m of list.data || []) {
    if (m.owned_by === 'tiermux-gateway') continue;
    if (!byOwner.has(m.owned_by)) byOwner.set(m.owned_by, { provider_id: m.owned_by, display_name: m.owned_by, keyless: true, key_count: 0, models: [] });
    byOwner.get(m.owned_by).models.push({ model_id: m.id });
  }
  return [...byOwner.values()];
}

async function probe(modelId) {
  const started = Date.now();
  try {
    const res = await fetch(BASE + '/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + KEY, 'content-type': 'application/json' },
      // max_tokens deliberately tiny: this is a liveness probe, not a benchmark,
      // and every token spent here comes out of the installer's free tier.
      body: JSON.stringify({ model: modelId, messages: [{ role: 'user', content: 'hi' }], max_tokens: 1 })
    });
    const ms = Date.now() - started;
    const served = res.headers.get('x-tiermux-model');
    const body = await res.text();
    if (res.ok) return { ok: true, ms, served, note: '' };
    // The gateway's own 502 wraps the per-provider reasons; surface the first.
    let note = body.slice(0, 120).replace(/\s+/g, ' ');
    try {
      const j = JSON.parse(body);
      note = (j.error && (j.error.message || j.error)) || note;
    } catch (_) { /* not JSON: the raw upstream text is more useful anyway */ }
    return { ok: false, ms, served, status: res.status, note: String(note).slice(0, 110) };
  } catch (err) {
    return { ok: false, ms: Date.now() - started, note: err.message };
  }
}

const providers = (await catalog())
  .filter((p) => (ALL ? true : p.keyless))
  .filter((p) => (ONLY ? p.provider_id === ONLY : true));

if (!providers.length) {
  console.error('No matching services. Is the catalog loaded?');
  process.exit(1);
}

console.log('Probing ' + providers.length + ' service' + (providers.length === 1 ? '' : 's') +
  ' via ' + BASE + ', up to ' + LIMIT + ' model' + (LIMIT === 1 ? '' : 's') + ' each\n');

let live = 0;
let dead = 0;

for (const p of providers) {
  const models = p.models.slice(0, LIMIT);
  const label = p.display_name + (p.keyless ? '' : ' (' + p.key_count + ' key' + (p.key_count === 1 ? '' : 's') + ')');
  console.log(label);
  if (!models.length) {
    console.log('  (no models listed)\n');
    continue;
  }
  let anyOk = false;
  for (const m of models) {
    const r = await probe(m.model_id);
    if (r.ok) anyOk = true;
    console.log('  ' + (r.ok ? 'ok  ' : 'FAIL') +
      '  ' + String(r.ms + 'ms').padStart(7) +
      '  ' + m.model_id +
      (r.ok ? '' : '  — ' + (r.status ? r.status + ' ' : '') + r.note));
  }
  if (anyOk) live++; else dead++;
  console.log('');
}

console.log(live + ' service' + (live === 1 ? '' : 's') + ' answered, ' + dead + ' answered nothing.');
if (dead) {
  console.log('A service that answers nothing is a problem with the service itself, not with');
  console.log('this gateway — switch it off in the panel or replace its key.');
}

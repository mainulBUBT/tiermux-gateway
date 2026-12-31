// What the wizard and the CLI both need to know before they can do anything.
//
// Extracted so the two front ends cannot drift: the browser wizard and
// `tiermux` on the command line answer "is this machine ready", "what is the
// worker called" and "is something already deployed there" from ONE
// implementation. Two copies of the Node floor is how a zip ships a wizard
// that accepts 22.4 and a CLI that refuses it.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { sourceHash, bundleHash as stampedHash } from '../../scripts/source-hash.mjs';

export const MIN_NODE = [22, 5];
export const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const BUNDLE = ROOT + '/dist/worker.bundle.js';

export function nodeOk(version = process.versions.node) {
  const [major, minor] = String(version).split('.').map(Number);
  return major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
}

// Read once: an incomplete download should be reported on the first screen,
// not halfway through a deploy.
export function readBundle() {
  return existsSync(BUNDLE) ? readFileSync(BUNDLE, 'utf8') : null;
}

// Data seeds: idempotent SQL under scripts/data/, applied over the REST API
// after every deploy so an update carries content changes the way it already
// carries schema ones. The app applies schema migrations itself on cold start
// (src/store/migrate.js), but rows -- a service the operator catalogs, a
// default a new build expects -- would otherwise need a second, manual step
// after every update. Filename order is apply order, so files number
// themselves. Every file must be re-runnable: the next update applies it
// again.
const SEEDS = ROOT + '/scripts/data';

export function readSeeds() {
  if (!existsSync(SEEDS)) return [];
  return readdirSync(SEEDS)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => ({ name: f, sql: readFileSync(SEEDS + '/' + f, 'utf8') }));
}

export function wranglerConfig() {
  // The compatibility date and flags must match what the local build uses, or
  // the deployed Worker runs on a different runtime than the one tested.
  const raw = readFileSync(ROOT + '/wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const cfg = JSON.parse(raw);
  return {
    compatibilityDate: cfg.compatibility_date,
    compatibilityFlags: cfg.compatibility_flags || [],
    scriptName: cfg.name || 'tiermux-gateway',
    // Pinned to the config rather than derived from the worker name: the
    // wrangler path binds THIS database, and a deploy that named the database
    // after a renamed worker would quietly bind an empty one.
    databaseName: (cfg.d1_databases && cfg.d1_databases[0] && cfg.d1_databases[0].database_name) || 'tiermux-gateway'
  };
}

export const gatewayPort = () => Number(process.env.PORT) || 8788;
export const dataDir = () => process.env.DATA_DIR || './data';
export const dataFile = () => (process.env.DATA_DIR || ROOT + '/data') + '/gateway.db';
export const dataExists = () => existsSync(dataFile());

// Is the Cloudflare API reachable from here? A HEAD against the API root is
// cheap, unauthenticated, and fails the same way a blocked network does.
export async function online(timeoutMs = 4000) {
  try {
    const r = await fetch('https://api.cloudflare.com/client/v4', {
      method: 'HEAD', signal: AbortSignal.timeout(timeoutMs)
    });
    return r.status > 0;
  } catch (_) {
    return false;
  }
}

// Is one of ours already at this address? /api/hello is unauthenticated and
// names the product and version, which is exactly the identity question.
// Anything else -- nothing there, DNS not up yet, someone else's worker --
// answers the same way: not found.
export async function probeGateway(url, timeoutMs = 5000) {
  try {
    const r = await fetch(String(url).replace(/\/+$/, '') + '/api/hello', {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!r.ok) return { found: false, version: '' };
    const j = await r.json().catch(() => null);
    const found = !!(j && j.service === 'tiermux-gateway');
    return { found, version: found ? String(j.version || '') : '' };
  } catch (_) {
    return { found: false, version: '' };
  }
}

// The whole "can this machine do it" answer, in the shape both front ends show.
export function environment(bundle = readBundle()) {
  // A prebuilt bundle can outlive the source it was built from (someone edited
  // src/ and ran the wizard without `npm run build`). The hash is stamped into
  // both, so this is the check that stops a deploy of yesterday's code.
  const build = stampedHash(bundle);
  const current = (() => { try { return sourceHash(ROOT); } catch (_) { return null; } })();
  return {
    nodeVersion: process.versions.node,
    nodeOk: nodeOk(),
    bundleOk: !!bundle,
    bundleSize: bundle ? Math.round(bundle.length / 1024) : 0,
    bundleHash: build,
    sourceHash: current,
    bundleStale: !!(build && current && build !== current),
    scriptName: (() => { try { return wranglerConfig().scriptName; } catch (_) { return 'tiermux-gateway'; } })(),
    gatewayPort: gatewayPort(),
    dataDir: dataDir(),
    dataExists: dataExists()
  };
}

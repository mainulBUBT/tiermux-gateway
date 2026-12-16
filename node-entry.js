// Node / Docker entrypoint. Binds the SQLite store; everything else is shared.
//
// Config is env-only and mirrors the Workers binding shape, so both entrypoints
// stay thin and neither accumulates logic the other lacks.
import { serve } from '@hono/node-server';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createApp, flushRoutingState, runProbe, PROBE_INTERVAL_MS, runScheduledCatalogSync, CATALOG_SYNC_INTERVAL_MS } from './src/app.js';
import { createSqliteStore } from './src/store/sqlite-store.js';

const PORT = Number(process.env.PORT) || 8788;
const DATA_DIR = process.env.DATA_DIR || './data';

mkdirSync(DATA_DIR, { recursive: true });

// One connection for the process lifetime. SQLite is a file, not a server:
// opening it per request would be pure overhead and would fight WAL.
const store = createSqliteStore(join(DATA_DIR, 'gateway.db'));

const app = createApp({ createStore: () => store });

// The Node twin of the Workers cron: probe providers whose circuit is due so a
// recovery is noticed without a user paying for it. unref() so it never keeps
// a shutting-down process alive.
setInterval(() => { runProbe(store).catch(() => {}); }, PROBE_INTERVAL_MS).unref();

// The catalog reference is refreshed on its own cadence, never on the request
// path. runScheduledCatalogSync() decides from settings whether this tick is
// due; a failure keeps the current snapshot and is retried at the next one.
setInterval(() => { runScheduledCatalogSync(store).catch(() => {}); }, CATALOG_SYNC_INTERVAL_MS).unref();

const server = serve({ fetch: app.fetch, port: PORT, hostname: '0.0.0.0' }, (info) => {
  console.log('[tiermux-gateway] listening on http://0.0.0.0:' + info.port);
  console.log('[tiermux-gateway] data directory: ' + DATA_DIR);
});

// Without this the container is killed after the 10s grace period on every
// deploy, and an in-flight streaming response is cut mid-answer.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log('[tiermux-gateway] ' + sig + ' received, shutting down');
    server.close(async () => {
      // Carry the circuit and cooldown verdicts across the restart, so the
      // new process does not re-learn which provider is sick.
      try { await flushRoutingState(store); } catch (_) {}
      try { store.close(); } catch (_) {}
      process.exit(0);
    });
  });
}

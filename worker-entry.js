// Cloudflare Workers entrypoint. Binds the D1 store; everything else is shared.
import { createApp, runProbe, runScheduledCatalogSync } from './src/app.js';
import { createD1Store } from './src/store/d1-store.js';

// One store per D1 binding, not per request.
//
// migrate() memoizes on the store object, so handing it a fresh wrapper every
// request meant the memo never hit: CREATE TABLE IF NOT EXISTS plus a SELECT
// against schema_version ran ahead of EVERY request, two D1 round trips before
// the handler started. The binding itself is created once per isolate, so it
// is the right cache key -- and a WeakMap keeps a torn-down isolate's binding
// collectable.
const stores = new WeakMap();

function storeFor(env) {
    if (!env || !env.GW_DB) {
      throw new Error('the GW_DB D1 binding is missing — check wrangler.jsonc');
    }
    let store = stores.get(env.GW_DB);
    if (!store) {
      store = createD1Store(env.GW_DB);
      stores.set(env.GW_DB, store);
    }
    return store;
}

const app = createApp({ createStore: storeFor });

export default {
  fetch: app.fetch,
  // The cron in wrangler.jsonc. Probes providers whose circuit is due to be
  // re-tried so a recovery is learned without spending a user's request,
  // flushes routing state -- an isolate that only ever served cron would
  // otherwise never write what it learned -- and checks whether the catalog
  // reference is due for its own, less frequent refresh.
  scheduled: (event, env, ctx) => {
    ctx.waitUntil(runProbe(storeFor(env)).catch(() => {}));
    // Independent of the probe: a failing provider must not stop new models
    // and providers from being discovered in the catalog.
    ctx.waitUntil(runScheduledCatalogSync(storeFor(env)).catch(() => {}));
  }
};

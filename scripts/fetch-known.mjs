// Rebuilds src/known.json from the TierMux catalog
// (https://tiermux.mainulislam3057.workers.dev/catalog — the public JSON
// behind the TierMux site: enabled providers with base URLs and enabled
// models with prices, context windows and capability flags). Run by hand
// when the bundled snapshot should move:
//   npm run known:update
// The panel can also sync the same URL at runtime (Settings → General →
// Catalog); the catalog-to-snapshot transform is shared (buildKnownSnapshot
// in src/known.js) so both paths produce identical data.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildKnownSnapshot, DEFAULT_CATALOG_URL } from '../src/known.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'src', 'known.json');
const SOURCE = DEFAULT_CATALOG_URL;

const res = await fetch(SOURCE, { headers: { accept: 'application/json' } });
if (!res.ok) {
  console.error('TierMux catalog answered HTTP ' + res.status);
  process.exit(1);
}
let raw;
try {
  raw = await res.json();
} catch (err) {
  console.error('TierMux catalog did not return JSON: ' + err.message);
  process.exit(1);
}
const list = raw && Array.isArray(raw.providers) ? raw.providers : null;
if (!list) {
  console.error('TierMux catalog carried no providers array');
  process.exit(1);
}

const built = buildKnownSnapshot(list);
const providers = built.providers;

const body = JSON.stringify({
  generated_at: new Date().toISOString(),
  source: SOURCE,
  providers
});
writeFileSync(OUT, body);

const modelCount = Object.values(providers).reduce((n, p) => n + Object.keys(p.models).length, 0);
console.log('known.json written: ' + Object.keys(providers).length + ' providers, ' + modelCount + ' chat models, ' +
  Math.round(body.length / 1024) + ' KB');
console.log('skipped: ' + built.skippedDisabled + ' disabled models, ' + built.skippedProviders +
  ' providers (no api base, disabled, or no models)');

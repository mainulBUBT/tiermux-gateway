// One command to put this gateway on Cloudflare: `npm run deploy:cloudflare`.
//
// It exists because the manual path has one step that is easy to get wrong and
// gives a confusing error when you do — wrangler.jsonc ships a PLACEHOLDER
// database_id (the Deploy-to-Cloudflare button needs a default there), and
// deploying without replacing it fails with a message about the database not
// existing rather than about the id being fake.
//
// What it does, in order:
//   1. checks you are logged in
//   2. finds or creates the D1 database
//   3. writes the real id into wrangler.jsonc
//   4. deploys
//
// It does NOT run schema migrations: the app applies those itself on first
// request, which is also what covers the Docker target and every later update.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const DB_NAME = process.env.D1_NAME || 'tiermux-gateway';
const PLACEHOLDER = '00000000-0000-0000-0000-000000000000';
const CONFIG = new URL('../wrangler.jsonc', import.meta.url).pathname;
const DRY = process.argv.includes('--dry-run');

function wrangler(args, { quiet = false } = {}) {
  return execFileSync('npx', ['wrangler', ...args], {
    encoding: 'utf8',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'pipe', 'inherit']
  });
}

function step(n, text) {
  console.log('\n[' + n + '/4] ' + text);
}

// The build hash /api/hello reports, stamped before the bundle is built so the
// deployed Worker's answer matches the code that was just deployed.
execFileSync('node', ['scripts/stamp-build.mjs'], { stdio: ['ignore', 'inherit', 'inherit'] });

/* 1 — authentication */

step(1, 'Checking your Cloudflare login');
try {
  wrangler(['whoami'], { quiet: true });
  console.log('      ok');
} catch (_) {
  console.error('      Not logged in. Run:  npx wrangler login');
  process.exit(1);
}

/* 2 — the database */

step(2, 'Finding or creating the D1 database "' + DB_NAME + '"');
let databases;
try {
  databases = JSON.parse(wrangler(['d1', 'list', '--json'], { quiet: true }));
} catch (err) {
  console.error('      Could not list your databases: ' + err.message);
  process.exit(1);
}

let db = databases.find((d) => d.name === DB_NAME);
if (db) {
  console.log('      reusing existing database ' + db.uuid);
} else if (DRY) {
  console.log('      would create it (dry run)');
  db = { uuid: null };
} else {
  console.log('      creating it');
  wrangler(['d1', 'create', DB_NAME]);
  // Re-list rather than scraping the create output: the human-readable block
  // it prints has changed shape across wrangler releases, the list has not.
  databases = JSON.parse(wrangler(['d1', 'list', '--json'], { quiet: true }));
  db = databases.find((d) => d.name === DB_NAME);
  if (!db) {
    console.error('      Created it, but it does not appear in the list yet. Re-run this command.');
    process.exit(1);
  }
  console.log('      created ' + db.uuid);
}

/* 3 — the config */

step(3, 'Writing the database id into wrangler.jsonc');
// Replace only the placeholder, so re-running against a configured deployment
// is a no-op rather than clobbering a real id with a different one.
if (!db.uuid) {
  console.log('      would write the new database id here (dry run)');
} else {
  writeConfigId(db.uuid);
}

step(4, DRY ? 'Building (dry run — nothing is uploaded)' : 'Deploying');

function writeConfigId(uuid) {
  const before = readFileSync(CONFIG, 'utf8');
  // Replace only the placeholder, so re-running against a configured
  // deployment is a no-op rather than clobbering a real id with another.
  const after = before.includes(PLACEHOLDER) ? before.replace(PLACEHOLDER, uuid) : before;
  if (after !== before) {
    writeFileSync(CONFIG, after);
    console.log('      written');
    return;
  }
  const current = /"database_id"\s*:\s*"([^"]+)"/.exec(before);
  if (current && current[1] !== uuid) {
    console.log('      wrangler.jsonc already names ' + current[1] + ' — leaving it alone.');
    console.log('      Set D1_NAME, or edit that line, if you meant a different database.');
  } else {
    console.log('      already correct');
  }
}

try {
  wrangler(DRY ? ['deploy', '--dry-run', '--outdir', '.wrangler/dry'] : ['deploy']);
} catch (_) {
  console.error('\nDeploy failed. The output above says why.');
  process.exit(1);
}

if (DRY) {
  console.log('\nDry run finished. Re-run without --dry-run to deploy for real.');
  process.exit(0);
}

console.log('\nDone. Open the /panel path on the URL above and set your admin username');
console.log('and password — that page stops working the moment the account exists, so');
console.log('do it now rather than later.');
console.log('\nThe schema applies itself on the first request. There is no migration step.');

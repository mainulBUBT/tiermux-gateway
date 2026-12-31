// Builds a distributable zip: `npm run package`.
//
// A zip covers every install path except the two that need a public git repo —
// the one-click Deploy to Cloudflare button, and Workers Builds redeploying on
// push. Everything else (Docker, Node, `wrangler deploy`) works from an
// extracted folder exactly as it does from a clone.
//
// What is deliberately excluded, and why:
//   node_modules  — 240 MB of platform-specific files; `npm ci` rebuilds it
//   data/         — the installer's own database, admin account and keys
//   .wrangler/    — local build cache and account state
//   design/       — design source, not part of the product
//   .git/         — irrelevant to someone who is not cloning
//
// What is deliberately INCLUDED that a clone would not have: dist/worker.bundle
// .js, built here so the Cloudflare deploy needs nothing on the far end.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const pkg = JSON.parse(readFileSync(root + '/package.json', 'utf8'));
const name = 'tiermux-gateway-' + pkg.version;
const staging = root + '/dist/' + name;
const zip = root + '/dist/' + name + '.zip';

const INCLUDE = [
  'src', 'scripts', 'test',
  'worker-entry.js', 'node-entry.js', 'setup.mjs',
  'start.command', 'start.bat',
  'package.json', 'package-lock.json',
  'wrangler.jsonc', 'Dockerfile', 'docker-compose.yml',
  'README.md', '.gitignore'
];

const QUICKSTART = `TierMux Gateway ${pkg.version}
================================

EASIEST: double-click start.command (macOS/Linux) or start.bat (Windows).

That opens a setup page in your browser which checks this machine, then
either runs the gateway here or deploys it to Cloudflare for you. It needs
Node 22.5 or newer installed first: https://nodejs.org/en/download

For Cloudflare it asks for an API token with three permissions --
Workers Scripts: Edit, D1: Edit, Account Settings: Read. The token stays on
your machine and is never written to disk.


Or do it by hand. Three ways, pick one.


1. DOCKER  (a server or a laptop with Docker)

   docker compose up -d

   Then open http://localhost:8788/panel


2. NODE  (needs Node 22.5 or newer)

   npm ci
   npm start

   Then open http://localhost:8788/panel


3. CLOUDFLARE WORKERS  (free tier is enough)

   npm ci
   npx wrangler login
   npm run deploy:cloudflare

   That creates the D1 database, wires it up and deploys. Open the /panel
   path on the URL it prints.


FIRST RUN
---------
The panel asks for an admin username and password. That page stops working
the moment the account exists, so set it immediately after deploying —
otherwise anyone who finds the URL first can claim it.

There is no migration step. The database sets itself up on first request.

The model catalog loads on its own; you are not asked where it lives. About
30 models work with no provider key at all, so you can test before adding
credentials. Add your own keys under Services to reach the rest.


CONNECTING A CLIENT
-------------------
Create an API key under Connect, then:

  OpenAI-compatible clients   base URL ends in /v1
  Claude Code                 ANTHROPIC_BASE_URL must NOT end in /v1
                              (it appends /v1/messages itself)

Both shapes are accepted, so a mistake here is forgiving rather than fatal.


COMMAND LINE
------------
Prefer a terminal, or setting this up on a box with no browser?

  npm run cli              walk through it, prompt by prompt
  npm run cli check        just the machine checks
  npm run cli start        run it here on SQLite
  npm run cli deploy       deploy to Cloudflare
  npm run cli status <url> is a gateway answering there?
  npm run cli db list      Workers and databases in the account
  npm run cli db pull      remote database -> local file
  npm run cli db diff      what a push would change
  npm run cli db push      local changes -> remote database

db pull/push sync a deployment's data tables with ./data/gateway.db, so a
change made locally can be applied to the remote D1:

  npm run cli db pull --url https://name.sub.workers.dev --token $CLOUDFLARE_API_TOKEN
  ...edit the local database (or run the gateway here and use the panel)...
  npm run cli db push --url https://name.sub.workers.dev --token $CLOUDFLARE_API_TOKEN

Rows are matched by primary key: only inserts, updates and deletes are sent.
Logs, routing state and the schema marker are excluded by default; --tables
all (or a comma-separated list) overrides that.

The setup wizard offers the same sync on its Cloudflare screen, under
"Database sync", once your token is verified.

Same engine as the wizard, no wrangler and no login needed -- it takes a
Cloudflare API token (CLOUDFLARE_API_TOKEN, or it asks without echoing).
Add --yes for an unattended run in CI.


UPDATING
--------
Same zip, same steps. There is no separate updater: extract a newer zip
over this folder and run the setup again.

  Easiest      double-click start.command / start.bat, as on day one.
               The wizard asks the address whether a gateway already
               answers there. If one does, it says so, names the version
               it found, and the button reads Update instead of Deploy.

  By hand      Docker       docker compose up -d --build
               Node         npm ci && npm start
               Cloudflare   npm run deploy:cloudflare

Only the code is replaced. Your database, admin account, API keys and
provider keys are kept — Docker holds them in a named volume, Node in
./data, Cloudflare in D1, and none of those live inside this zip. Schema
changes apply themselves on the first request after the update, and data
seeds (scripts/data/*.sql) are applied by the deploy itself.

Note for Cloudflare: a fresh zip resets wrangler.jsonc to a placeholder
database id. The deploy script looks your database up BY NAME, so it
reconnects to the existing one rather than creating a second.
`;

rmSync(root + '/dist', { recursive: true, force: true });
mkdirSync(staging, { recursive: true });

// Stamp the build first: the bundle is what the wizard uploads, so the hash
// /api/hello reports has to be the one of the code going into it.
console.log('stamping the build...');
execFileSync('node', ['scripts/stamp-build.mjs'], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });

// Build the Worker bundle NOW, so the installer never needs wrangler, esbuild
// or even npm install to deploy to Cloudflare -- the wizard just uploads this
// file over the REST API.
console.log('bundling the worker...');
execFileSync('npx', ['wrangler', 'deploy', '--dry-run', '--outdir', root + '/dist/build'], {
  cwd: root, stdio: ['ignore', 'ignore', 'inherit']
});
mkdirSync(staging + '/dist', { recursive: true });
execFileSync('cp', [root + '/dist/build/worker-entry.js', staging + '/dist/worker.bundle.js']);
// Kept at the repo root too: the setup wizard and the CLI deploy from
// dist/worker.bundle.js (src/setup/env.js), so a checkout that just packaged
// must not lose the bundle it needs to deploy.
execFileSync('cp', [root + '/dist/build/worker-entry.js', root + '/dist/worker.bundle.js']);
rmSync(root + '/dist/build', { recursive: true, force: true });

for (const entry of INCLUDE) {
  if (!existsSync(root + '/' + entry)) {
    console.warn('skipping missing ' + entry);
    continue;
  }
  execFileSync('cp', ['-R', root + '/' + entry, staging + '/']);
}

// The zip must not carry THIS install's database id: the Deploy-to-Cloudflare
// button needs a default in wrangler.jsonc, and deploy-cloudflare.mjs leaves a
// non-placeholder id alone, so a pinned id would point every installer at a
// database that is not in their account. QUICKSTART promises the reset below.
const PLACEHOLDER_DB_ID = '00000000-0000-0000-0000-000000000000';
const cfgPath = staging + '/wrangler.jsonc';
writeFileSync(cfgPath, readFileSync(cfgPath, 'utf8').replace(/("database_id"\s*:\s*")[^"]*(")/, '$1' + PLACEHOLDER_DB_ID + '$2'));

// Test fixtures are build artefacts, not product.
rmSync(staging + '/test/.tmp', { recursive: true, force: true });
execFileSync('chmod', ['+x', staging + '/start.command']);
writeFileSync(staging + '/QUICKSTART.txt', QUICKSTART);

execFileSync('zip', ['-q', '-r', zip, name], { cwd: root + '/dist' });
rmSync(staging, { recursive: true, force: true });

const bytes = execFileSync('wc', ['-c', zip], { encoding: 'utf8' }).trim().split(/\s+/)[0];
console.log('dist/' + name + '.zip  (' + Math.round(Number(bytes) / 1024) + ' KB)');

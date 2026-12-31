// The setup wizard: `npm run setup`, or double-click start.command / start.bat.
//
// Serves one page on localhost and opens it. From there the installer either
// runs the gateway here or deploys it to Cloudflare — no terminal, no wrangler,
// no build step, because the Worker bundle ships pre-built in the zip.
//
// Bound to 127.0.0.1 on purpose. This process will hold a Cloudflare API token
// in memory for the length of a deploy; it has no business being reachable from
// the network.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { setupPage } from './src/setup/page.js';
import { verifyToken, listAccounts, workersSubdomain, listScripts, listDatabases, scriptDatabase, deploy, CloudflareError } from './src/setup/cloudflare.js';
// One implementation of "is this machine ready", "what is the worker called"
// and "is something already deployed there", shared with the command line
// (scripts/cli.mjs) so the two front ends cannot drift.
import { ROOT, readBundle, wranglerConfig, environment, online, probeGateway, readSeeds, dataFile } from './src/setup/env.js';
import { d1Remote, resolveTarget, pull, plan, apply, summarize, changedCount } from './src/setup/dbsync.js';

const PORT = Number(process.env.SETUP_PORT) || 8790;
const GATEWAY_PORT = Number(process.env.PORT) || 8788;
const bundle = readBundle();

let gatewayProcess = null;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const send = (status, body, type = 'application/json') => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(typeof body === 'string' ? body : JSON.stringify(body));
  };

  try {
    if (req.method === 'GET' && url.pathname === '/') {
      return send(200, setupPage(), 'text/html; charset=utf-8');
    }

    if (req.method === 'GET' && url.pathname === '/api/env') {
      return send(200, { ...environment(bundle), online: await online() });
    }

    if (req.method === 'POST' && url.pathname === '/api/verify') {
      const { token } = await readJson(req);
      if (!token) return send(400, { error: 'No token supplied.' });
      await verifyToken(token);
      const accounts = await listAccounts(token);
      const first = accounts.length ? accounts[0].id : '';
      const [subdomain, scripts] = first
        ? await Promise.all([workersSubdomain(token, first), listScripts(token, first)])
        : ['', []];
      return send(200, { accounts, subdomain, scripts });
    }

    if (req.method === 'POST' && url.pathname === '/api/account') {
      const { token, accountId } = await readJson(req);
      if (!token || !accountId) return send(400, { error: 'Token and account are both required.' });
      const [subdomain, scripts] = await Promise.all([
        workersSubdomain(token, accountId),
        listScripts(token, accountId)
      ]);
      return send(200, { subdomain, scripts });
    }

    if (req.method === 'POST' && url.pathname === '/api/probe') {
      const { url: target } = await readJson(req);
      if (!target || !/^https?:\/\//.test(target)) return send(400, { error: 'A http(s) URL is required.' });
      // Asked from here rather than from the page: the browser cannot fetch
      // another origin without CORS, and a gateway has no business allowing it.
      // /api/hello is unauthenticated and names the product and version, which
      // is exactly the identity question being asked.
      return send(200, await probeGateway(target));
    }

    if (req.method === 'POST' && url.pathname === '/api/deploy') {
      const { token, accountId, subdomain, scriptName } = await readJson(req);
      if (!token || !accountId) return send(400, { error: 'Token and account are both required.' });
      if (!bundle) return send(400, { error: 'The deployable bundle is missing from this download.' });

      // Newline-delimited JSON rather than SSE: the client only needs progress
      // lines, and this avoids a second event-stream implementation.
      res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
      const emit = (obj) => res.write(JSON.stringify(obj) + '\n');

      try {
        const cfg = wranglerConfig();
        // A token never leaves this process; the subdomain and the chosen
        // worker name ride along so the address is decided in one pass. The
        // seeds ride too: every update reapplies scripts/data/*.sql, so
        // content changes land with the code instead of needing a second,
        // manual D1 step.
        const result = await deploy(token, accountId, bundle, { ...cfg, subdomain, scriptName: scriptName || cfg.scriptName, seeds: readSeeds() }, (s) => emit({ type: 'step', ...s }));
        emit({ type: 'done', ...result });
      } catch (err) {
        emit({ type: 'error', message: err instanceof CloudflareError ? err.message : ('Unexpected failure: ' + err.message) });
      }
      return res.end();
    }

    /* ---------- database sync ----------
       Same token, same account, same address the deploy uses. The remote D1
       is the deployment's state, so these reach it even when the Worker
       itself is broken. Bound to 127.0.0.1 like every other route here, and
       the token is held in memory for the call and never written down. */
    if (req.method === 'POST' && url.pathname.startsWith('/api/db/')) {
      const body = await readJson(req);
      if (!body.token) return send(400, { error: 'An API token is required.' });
      if (!body.accountId) return send(400, { error: 'An account is required.' });

      if (url.pathname === '/api/db/list') {
        // Every Worker in the account with the database behind it -- the
        // list the browser shows before you pick one to sync.
        const [subdomain, scripts, databases] = await Promise.all([
          workersSubdomain(body.token, body.accountId),
          listScripts(body.token, body.accountId),
          listDatabases(body.token, body.accountId).catch(() => [])
        ]);
        const workers = [];
        for (const name of scripts) {
          let databaseId = '';
          try { databaseId = await scriptDatabase(body.token, body.accountId, name); } catch (_) {}
          const db = databases.find((d) => d.id === databaseId);
          workers.push({
            name,
            url: subdomain ? 'https://' + name + '.' + subdomain + '.workers.dev' : '',
            databaseId,
            databaseName: db ? db.name : ''
          });
        }
        return send(200, { workers });
      }

      if (!body.url) return send(400, { error: 'A gateway address is required.' });
      const target = await resolveTarget(body.token, body.accountId, body.url);
      const remote = d1Remote(body.token, target.accountId, target.databaseId);
      const file = dataFile();

      if (url.pathname === '/api/db/pull') {
        const result = await pull({ remote, file, tables: body.tables });
        return send(200, { ...result, url: target.url, databaseName: target.databaseName });
      }
      if (url.pathname === '/api/db/diff') {
        const diffs = await plan({ remote, file, tables: body.tables });
        return send(200, { rows: summarize(diffs), changes: changedCount(diffs), url: target.url });
      }
      if (url.pathname === '/api/db/push') {
        const diffs = await plan({ remote, file, tables: body.tables });
        const applied = await apply({ remote, diffs });
        return send(200, { applied, rows: summarize(diffs), url: target.url });
      }
      return send(404, { error: 'Not found' });
    }

    if (req.method === 'POST' && url.pathname === '/api/run-local') {
      if (gatewayProcess) return send(200, { url: 'http://localhost:' + GATEWAY_PORT, already: true });
      gatewayProcess = spawn(process.execPath, [ROOT + '/node-entry.js'], {
        cwd: ROOT,
        env: { ...process.env, PORT: String(GATEWAY_PORT) },
        stdio: 'inherit'
      });
      gatewayProcess.on('exit', () => { gatewayProcess = null; });
      // Give it a moment to bind, so the link in the wizard is not dead on the
      // first click.
      await new Promise((r) => setTimeout(r, 1200));
      return send(200, { url: 'http://localhost:' + GATEWAY_PORT });
    }

    send(404, { error: 'Not found' });
  } catch (err) {
    send(err instanceof CloudflareError ? 400 : 500, { error: err.message });
  }
});

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e6) reject(new Error('Request too large')); });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (_) { reject(new Error('Malformed request body')); }
    });
  });
}

server.listen(PORT, '127.0.0.1', () => {
  const at = 'http://localhost:' + PORT;
  console.log('\n  TierMux Gateway setup');
  console.log('  ' + at + '\n');
  if (!bundle) console.log('  Warning: dist/worker.bundle.js is missing — Cloudflare deploy will be unavailable.\n');
  else if (environment(bundle).bundleStale) console.log('  Warning: dist/worker.bundle.js is older than src/ — run `npm run build` before deploying.\n');
  open(at);
});

function open(target) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  try {
    spawn(cmd, [target], { stdio: 'ignore', detached: true, shell: process.platform === 'win32' }).unref();
  } catch (_) {
    // Headless or no browser: the URL is already printed above, which is enough.
  }
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    if (gatewayProcess) gatewayProcess.kill();
    server.close(() => process.exit(0));
  });
}

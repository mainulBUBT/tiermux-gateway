#!/usr/bin/env node
// The gateway on the command line: `npm run cli`, or `node scripts/cli.mjs`.
//
// The same three jobs the browser wizard does — check the machine, pick where
// it runs, deploy — for people who would rather not leave the terminal, or who
// are on a box with no browser to open. It drives the SAME engine
// (src/setup/cloudflare.js) and reads the SAME environment (src/setup/env.js),
// so the two front ends cannot disagree about what a deploy does.
//
// Deliberately NOT the wrangler path: `npm run deploy:cloudflare` needs
// wrangler installed and `wrangler login` done. This needs an API token and
// nothing else, which is what a CI job or a fresh machine actually has.
//
//   node scripts/cli.mjs                 walk through it, prompt by prompt
//   node scripts/cli.mjs check           just the machine checks
//   node scripts/cli.mjs status <url>    is a gateway answering there?
//   node scripts/cli.mjs start           run it here on SQLite
//   node scripts/cli.mjs deploy [flags]  deploy to Cloudflare, no prompts
import { createInterface } from 'node:readline/promises';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { stdin, stdout } from 'node:process';
import { pathToFileURL } from 'node:url';

import {
  verifyToken, listAccounts, registeredSubdomain, listScripts,
  normalizeSubdomain, deploy, listDatabases, scriptDatabase, CloudflareError
} from '../src/setup/cloudflare.js';
import { ROOT, readBundle, wranglerConfig, environment, online, probeGateway, readSeeds, dataFile } from '../src/setup/env.js';
import {
  d1Remote, resolveTarget, pull, plan, apply, summarize, changedCount, resetAdminPassword
} from '../src/setup/dbsync.js';

/* ---------- output ---------- */

// Written as a code point rather than a literal escape byte: a control
// character in source is invisible in a diff and survives copy-paste badly.
const ESC = String.fromCharCode(27);
const tty = stdout.isTTY;
const c = (code, s) => (tty ? ESC + '[' + code + 'm' + s + ESC + '[0m' : s);
const dim = (s) => c('2', s);
const bold = (s) => c('1', s);
const green = (s) => c('32', s);
const red = (s) => c('31', s);
const yellow = (s) => c('33', s);

const say = (s = '') => console.log(s);
const ok = (s) => say('  ' + green('✓') + ' ' + s);
const bad = (s) => say('  ' + red('✕') + ' ' + s);
const info = (s) => say('  ' + dim('·') + ' ' + s);

function die(message, hint) {
  say('');
  say('  ' + red('✕ ' + message));
  if (hint) say('    ' + dim(hint));
  say('');
  process.exit(1);
}

/* ---------- input ---------- */

export function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { out[key] = next; i++; } else out[key] = true;
    } else out._.push(a);
  }
  return out;
}

let rl = null;
let awaitingAnswer = false;

// stdin can close mid-question: a piped run that ran out of lines, a CI job
// with no terminal at all. readline's promise then never settles and node exits
// on a warning about an unsettled await, which tells the operator nothing.
// Answer it here instead, while there is still something useful to say.
const readline = () => {
  if (rl) return rl;
  rl = createInterface({ input: stdin, output: stdout });
  rl.on('close', () => {
    if (!awaitingAnswer) return;
    say('');
    die('No input to read.', 'Nothing was changed. Pass the values as flags instead — see `npm run cli help`.');
  });
  return rl;
};

async function prompted(promise) {
  awaitingAnswer = true;
  try {
    return await promise;
  } finally {
    awaitingAnswer = false;
  }
}

async function ask(question, fallback = '') {
  const answer = (await prompted(
    readline().question('  ' + question + (fallback ? dim(' [' + fallback + ']') : '') + ' ')
  )).trim();
  return answer || fallback;
}

// A token is a secret: it has no business sitting in the scrollback of a
// shared terminal or in a screen recording. readline has no hidden mode, so
// the echo is swallowed while the answer is being typed.
async function askSecret(question) {
  const i = readline();
  const write = i._writeToOutput ? i._writeToOutput.bind(i) : null;
  let hidden = true;
  i._writeToOutput = function (chunk) {
    if (!write) return;
    if (!hidden || chunk.includes(question)) write(chunk);
  };
  try {
    return (await prompted(i.question('  ' + question + ' '))).trim();
  } finally {
    hidden = false;
    if (write) i._writeToOutput = write;
    stdout.write('\n');
  }
}

async function confirm(question) {
  const answer = (await ask(question + dim(' (y/n)'), 'y')).toLowerCase();
  return answer === 'y' || answer === 'yes';
}

/* ---------- commands ---------- */

function banner() {
  say('');
  say('  ' + bold('TierMux Gateway') + dim('  ·  setup'));
  say('');
}

async function cmdCheck({ quiet = false } = {}) {
  const env = environment();
  const net = await online();
  if (!quiet) {
    say('  ' + dim('THIS COMPUTER'));
    (env.nodeOk ? ok : bad)('Node ' + dim('v' + env.nodeVersion) +
      (env.nodeOk ? '' : '  — needs v22.5.0 or newer for the built-in SQLite'));
    (env.bundleOk ? ok : bad)('Gateway bundle ' +
      dim(env.bundleOk ? env.bundleSize + ' KB' : 'missing — the download is incomplete'));
    (net ? ok : bad)('Network ' +
      dim(net ? 'Cloudflare API reachable' : 'Cloudflare unreachable — only the local option will work'));
    if (env.dataExists) {
      info('A database is already here: ' + dim(env.dataDir + '/gateway.db') +
        ' — running locally updates it in place');
    }
    say('');
  }
  return { ...env, online: net };
}

async function cmdStatus(url) {
  if (!url) die('Give an address.', 'node scripts/cli.mjs status https://name.sub.workers.dev');
  const target = /^https?:\/\//.test(url) ? url : 'https://' + url;
  const r = await probeGateway(target);
  say('');
  if (r.found) ok('A TierMux gateway ' + dim('version ' + (r.version || 'unknown')) + ' answers at ' + target);
  else bad('Nothing that looks like this gateway answers at ' + target);
  say('');
  process.exit(r.found ? 0 : 1);
}

function cmdStart() {
  const env = environment();
  say('');
  info('Starting on ' + bold('http://localhost:' + env.gatewayPort) + dim('  (ctrl-c to stop)'));
  info(env.dataExists ? 'Using the database already in ' + env.dataDir : 'Creating a database in ' + env.dataDir);
  say('');
  const child = spawn(process.execPath, [ROOT + '/node-entry.js'], {
    cwd: ROOT, stdio: 'inherit', env: { ...process.env, PORT: String(env.gatewayPort) }
  });
  child.on('exit', (code) => process.exit(code == null ? 0 : code));
}

const seen = new Map();
function probeOnce(url) {
  if (!seen.has(url)) seen.set(url, probeGateway(url));
  return seen.get(url);
}

// Which worker name to offer. An update wants the name that EXISTS; a fresh
// install wants one that does not — the same rule the wizard follows, kept
// here so the two front ends cannot disagree about what Enter means.
//
// Identity comes from the address, not from the name: a Worker called
// tiermux-gateway might be anybody's, but one that answers /api/hello as this
// product is ours to update.
export async function chooseName(cfg, scripts, sub) {
  const at = (n) => 'https://' + n + '.' + sub + '.workers.dev';

  if (sub) {
    // The configured name first: it is what every previous deploy used.
    if (scripts.indexOf(cfg.scriptName) !== -1 && (await probeOnce(at(cfg.scriptName))).found) {
      return { name: cfg.scriptName, why: 'a gateway already answers there', update: true };
    }
    // Otherwise, an account holding exactly one Worker is unambiguous enough
    // to check -- more than that and guessing would be picking for them.
    if (scripts.length === 1 && (await probeOnce(at(scripts[0]))).found) {
      return { name: scripts[0], why: 'the only gateway in this account', update: true };
    }
  }

  const tried = [cfg.scriptName, 'free', 'gateway', 'api'];
  for (const candidate of tried) {
    if (candidate && candidate !== sub && scripts.indexOf(candidate) === -1) {
      return { name: candidate, why: 'free in this account', update: false };
    }
  }
  return { name: cfg.scriptName, why: 'already taken — deploying replaces it', update: false };
}

// The Cloudflare token every remote command needs. Read from the flags or the
// environment first so CI never has to type it; only an interactive run is
// asked, and the echo is swallowed.
async function resolveToken(flags, { interactive }) {
  let token = flags.token || process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '';
  if (!token && interactive) {
    say('  ' + dim('A token with three permissions: Workers Scripts: Edit, D1: Edit, Account Settings: Read.'));
    say('  ' + dim('Create one at https://dash.cloudflare.com/profile/api-tokens'));
    say('');
    token = await askSecret('Paste your Cloudflare API token:');
  }
  if (!token) die('No API token.', 'Pass --token, or set CLOUDFLARE_API_TOKEN.');
  await verifyToken(token);
  return token;
}

async function resolveAccount(token, flags, { interactive }) {
  const accounts = await listAccounts(token);
  if (!accounts.length) die('That token has no account attached to it.');

  if (flags.account) {
    const found = accounts.find((a) => a.id === flags.account);
    if (!found) die('No account with id ' + flags.account + ' on this token.');
    return found;
  }
  if (accounts.length === 1) return accounts[0];

  if (!interactive) {
    say('');
    accounts.forEach((a) => say('    ' + a.id + '  ' + a.name));
    die('This token reaches ' + accounts.length + ' accounts.', 'Name one with --account <id>.');
  }
  say('');
  accounts.forEach((a, i) => say('    ' + (i + 1) + ') ' + a.name + dim('  ' + a.id)));
  say('');
  const pick = Number(await ask('Which account?', '1'));
  return accounts[Math.min(Math.max(pick || 1, 1), accounts.length) - 1];
}

async function cmdDeploy(flags, { interactive }) {
  const bundle = readBundle();
  if (!bundle) {
    die('dist/worker.bundle.js is missing.',
      'The download is incomplete — get the zip again, or run `npm run package`.');
  }

  const cfg = wranglerConfig();
  const token = await resolveToken(flags, { interactive });
  const account = await resolveAccount(token, flags, { interactive });

  // The address is settled before anything is created, exactly as the wizard
  // does it: a deploy that discovers it has nowhere to live only after the
  // upload is a deploy that leaves a mess behind.
  const [sub, scripts] = await Promise.all([
    registeredSubdomain(token, account.id).catch(() => ''),
    listScripts(token, account.id)
  ]);

  let subdomain = flags.subdomain ? String(flags.subdomain) : '';
  if (!sub && !subdomain) {
    if (!interactive) {
      die('This account has no workers.dev address yet.',
        'Pick a name for it with --subdomain <name>. Nothing has been created yet.');
    }
    say('');
    say('  ' + dim('This account has never claimed a workers.dev name. It is free, claimed once,'));
    say('  ' + dim('and becomes the second label of every address in the account.'));
    subdomain = await ask('Pick your workers.dev name:');
    if (!normalizeSubdomain(subdomain)) die('That name has no usable letters or digits in it.');
  }

  const label = normalizeSubdomain(subdomain) || sub;
  const suggested = await chooseName(cfg, scripts, label);

  let name = normalizeSubdomain(flags.name || '');
  if (!name && interactive) {
    say('');
    info('Suggested worker name: ' + bold(suggested.name) + dim('  — ' + suggested.why));
    name = normalizeSubdomain(await ask('Worker name:', suggested.name));
  }
  if (!name) name = suggested.name;
  const exists = scripts.indexOf(name) !== -1;

  const address = 'https://' + name + '.' + (label || 'yourname') + '.workers.dev';
  const live = label ? await probeOnce(address) : { found: false, version: '' };

  say('');
  say('  ' + dim('ABOUT TO ' + (live.found ? 'UPDATE' : 'DEPLOY')));
  info('Account   ' + account.name);
  info('Worker    ' + name + dim(exists ? '  (exists in this account)' : '  (new)'));
  info('Database  ' + cfg.databaseName + dim('  (reused if it already exists)'));
  info('Address   ' + bold(address));
  if (live.found) {
    info(green('A gateway version ' + (live.version || 'unknown') + ' answers there') +
      ' — its database, admin account and keys are kept.');
  } else if (exists) {
    info(yellow('A Worker with that name exists but is not this gateway') + ' — deploying replaces it.');
  }
  say('');

  if (interactive && !flags.yes) {
    if (!(await confirm('Go ahead?'))) {
      say('  ' + dim('Nothing was changed.'));
      say('');
      process.exit(0);
    }
    say('');
  }

  // One line per step, rewritten in place while bytes are moving, so a slow
  // upload reads as progress rather than as a hang. Piped output gets one line
  // per update instead, because carriage returns in a log file are noise.
  let lastStep = '';
  const onStep = (s) => {
    const text = s.percent != null ? s.message + '  ' + s.percent + '%' : s.message;
    if (!tty) { say('  ' + text); return; }
    if (s.step === lastStep) {
      stdout.write('\r  ' + dim('·') + ' ' + text + '   ');
      return;
    }
    if (lastStep) stdout.write('\n');
    lastStep = s.step;
    stdout.write('  ' + dim('·') + ' ' + text);
  };

  const result = await deploy(token, account.id, bundle, { ...cfg, scriptName: name, subdomain, seeds: readSeeds() }, onStep);
  if (tty) stdout.write('\n');

  say('');
  ok(bold(live.found ? 'Updated.' : 'Deployed.') + '  ' + result.url);
  if (result.seedsApplied) info(dim(result.seedsApplied + ' data update' + (result.seedsApplied === 1 ? '' : 's') + ' applied from scripts/data/.'));
  if (result.seedFailed && result.seedFailed.length) info(dim('Could not apply: ' + result.seedFailed.join(', ') + ' — the next update retries them.'));
  say('');
  if (live.found) {
    info('Sign in at ' + result.url + '/panel with the account you already use.');
  } else {
    info('Open ' + bold(result.url + '/panel') + ' and claim the admin account now —');
    info(dim('that page closes for good once an account exists, and until then anyone with the URL can claim it.'));
  }
  say('');
}

async function walkthrough() {
  banner();
  const env = await cmdCheck();
  if (!env.nodeOk || !env.bundleOk) {
    die('This machine is not ready.',
      !env.nodeOk ? 'Install Node v22.5.0 or newer.' : 'The download is incomplete.');
  }

  say('  ' + dim('WHERE SHOULD IT RUN'));
  say('    1) Cloudflare' + dim('     free, always on, reachable from anywhere'));
  say('    2) This computer' + dim('  SQLite here, for as long as this stays open'));
  say('');
  const pick = await ask('Which one?', env.online ? '1' : '2');
  say('');

  if (pick === '2' || pick.toLowerCase().startsWith('t')) return cmdStart();
  if (!env.online) {
    die('Cloudflare is unreachable from here.', 'Check the network, or run it on this computer instead.');
  }
  await cmdDeploy({}, { interactive: true });
  process.exit(0);
}

/* ---------- database sync ---------- */

// The token, the account and the Worker/D1 pair behind --url, resolved once
// for all four db commands. Cross-checked in resolveTarget: syncing the wrong
// database would be silent data loss.
async function dbTarget(flags, { interactive }) {
  if (!flags.url) {
    die('Give the gateway address.',
      'node scripts/cli.mjs db pull --url https://tg.free-router.workers.dev --token ...');
  }
  const token = await resolveToken(flags, { interactive });
  const account = await resolveAccount(token, flags, { interactive });
  const target = await resolveTarget(token, account.id, flags.url);
  return { token, target };
}

function printDiffs(diffs) {
  const rows = summarize(diffs);
  say('');
  say('  ' + dim('TABLE'.padEnd(16) + 'INSERTS'.padStart(9) + 'UPDATES'.padStart(9) + 'DELETES'.padStart(9)));
  for (const r of rows) {
    if (!r.inserts && !r.updates && !r.deletes) continue;
    say('  ' + r.table.padEnd(16) + String(r.inserts).padStart(9) + String(r.updates).padStart(9) + String(r.deletes).padStart(9));
  }
  say('');
}

async function cmdDbList(flags, { interactive }) {
  const token = await resolveToken(flags, { interactive });
  const account = await resolveAccount(token, flags, { interactive });
  const [sub, scripts, databases] = await Promise.all([
    registeredSubdomain(token, account.id).catch(() => ''),
    listScripts(token, account.id),
    listDatabases(token, account.id).catch(() => [])
  ]);

  say('');
  if (!scripts.length) {
    info('No Workers in ' + account.name + '.');
    say('');
    return;
  }
  for (const name of scripts) {
    const address = sub ? 'https://' + name + '.' + sub + '.workers.dev' : '';
    let databaseId = '';
    try { databaseId = await scriptDatabase(token, account.id, name); } catch (_) {}
    const db = databases.find((d) => d.id === databaseId);
    say('  ' + bold(name) +
      (address ? dim('  ' + address) : '') +
      (databaseId ? dim('  db ' + (db ? db.name : databaseId)) : dim('  no D1 binding')));
  }
  say('');
}

async function cmdDbPull(flags, { interactive }) {
  const { token, target } = await dbTarget(flags, { interactive });
  const file = flags.file || dataFile();

  if (existsSync(file) && !flags.yes) {
    if (!interactive) {
      die('A local database already exists at ' + file + '.',
        'Pass --yes to replace its synced tables with the remote copy.');
    }
    say('');
    info('A local database already exists at ' + bold(file) + '.');
    if (!(await confirm('Replace the synced tables with the remote copy?'))) {
      say('  ' + dim('Nothing was changed.'));
      say('');
      return;
    }
  }

  say('');
  info('Remote  ' + bold(target.url) + dim('  ' + (target.databaseName || target.databaseId)));
  info('Local   ' + bold(file));
  say('');

  const result = await pull({
    remote: d1Remote(token, target.accountId, target.databaseId),
    file, tables: flags.tables, onStep: (s) => info(s.message)
  });

  const rows = Object.values(result.counts).reduce((n, v) => n + v, 0);
  say('');
  ok('Pulled ' + rows + ' rows from ' + result.tables.length + ' tables into ' + file);
  say('');
}

async function cmdDbDiff(flags, { interactive }) {
  const { token, target } = await dbTarget(flags, { interactive });
  const diffs = await plan({
    remote: d1Remote(token, target.accountId, target.databaseId),
    file: flags.file || dataFile(), tables: flags.tables
  });
  printDiffs(diffs);
  if (!changedCount(diffs)) { ok('Local and remote already match.'); say(''); return; }
  info('Run `db push` with the same flags to apply these.');
  say('');
}

async function cmdDbPush(flags, { interactive }) {
  const { token, target } = await dbTarget(flags, { interactive });
  const remote = d1Remote(token, target.accountId, target.databaseId);
  const diffs = await plan({ remote, file: flags.file || dataFile(), tables: flags.tables });
  printDiffs(diffs);
  if (!changedCount(diffs)) { ok('Local and remote already match.'); say(''); return; }

  if (interactive && !flags.yes) {
    if (!(await confirm('Apply these changes to ' + target.url + '?'))) {
      say('  ' + dim('Nothing was changed.'));
      say('');
      return;
    }
    say('');
  }

  const applied = await apply({ remote, diffs, onStep: (s) => info(s.message) });
  say('');
  ok('Applied ' + applied + ' statement' + (applied === 1 ? '' : 's') + ' to ' + target.url);
  say('');
}

// The locked-out path: the panel login is lost and /panel/install redirects
// to it, so there is nothing left to log in with. The stored password is a
// PBKDF2 hash -- it cannot be read back, only replaced -- which is why this
// needs the Cloudflare token (already root over the deployment) rather than
// the forgotten password.
async function cmdDbPasswd(flags, { interactive }) {
  const { token, target } = await dbTarget(flags, { interactive });

  let password = flags.password || process.env.TIERMUX_NEW_PASSWORD || '';
  if (!password && interactive) {
    password = await askSecret('New admin password (at least 10 characters):');
    const again = await askSecret('Type it again:');
    if (password !== again) die('The two passwords do not match.');
  }
  if (!password) die('No new password.', 'Pass --password, or set TIERMUX_NEW_PASSWORD.');
  if (String(password).length < 10) die('The password must be at least 10 characters.');

  say('');
  info('Remote  ' + bold(target.url));
  info('Admin   ' + bold(flags.user || '(keep the current username)'));
  say('');
  if (interactive && !flags.yes) {
    if (!(await confirm('Replace the admin password there?'))) {
      say('  ' + dim('Nothing was changed.'));
      say('');
      return;
    }
    say('');
  }

  const r = await resetAdminPassword({
    remote: d1Remote(token, target.accountId, target.databaseId),
    password,
    username: flags.user
  });
  say('');
  ok('Password replaced for "' + r.username + '". Sign in at ' + target.url + '/panel/login');
  say('');
}

async function cmdDb(argv, { interactive }) {
  const sub = argv._[1] || '';
  if (sub === 'list') return cmdDbList(argv, { interactive });
  if (sub === 'pull' || sub === 'download') return cmdDbPull(argv, { interactive });
  if (sub === 'diff') return cmdDbDiff(argv, { interactive });
  if (sub === 'push' || sub === 'upload') return cmdDbPush(argv, { interactive });
  if (sub === 'passwd' || sub === 'password') return cmdDbPasswd(argv, { interactive });
  help();
  die('Unknown db command: ' + (sub || '(none)'));
}

function help() {
  banner();
  say('  ' + bold('node scripts/cli.mjs') + dim('               walk through it, prompt by prompt'));
  say('  ' + bold('node scripts/cli.mjs check') + dim('         just the machine checks'));
  say('  ' + bold('node scripts/cli.mjs status <url>') + dim('  is a gateway answering there?'));
  say('  ' + bold('node scripts/cli.mjs start') + dim('         run it here on SQLite'));
  say('  ' + bold('node scripts/cli.mjs deploy') + dim('        deploy to Cloudflare'));
  say('  ' + bold('node scripts/cli.mjs db list') + dim('      Workers and databases in the account'));
  say('  ' + bold('node scripts/cli.mjs db pull') + dim('      remote database -> local file'));
  say('  ' + bold('node scripts/cli.mjs db diff') + dim('      what a push would change'));
  say('  ' + bold('node scripts/cli.mjs db push') + dim('      local changes -> remote database'));
  say('  ' + bold('node scripts/cli.mjs db passwd') + dim('    replace the panel admin password'));
  say('');
  say('  ' + dim('DEPLOY FLAGS'));
  say('    --token <t>      or CLOUDFLARE_API_TOKEN');
  say('    --account <id>   required only when the token reaches several');
  say('    --name <worker>  default: the name in wrangler.jsonc');
  say('    --subdomain <s>  claim a workers.dev name for a fresh account');
  say('    --yes            no confirmation prompt');
  say('');
  say('  ' + dim('DB FLAGS'));
  say('    --url <url>      the gateway address, e.g. https://tg.free-router.workers.dev');
  say('    --token <t>      or CLOUDFLARE_API_TOKEN');
  say('    --account <id>   required only when the token reaches several');
  say('    --file <path>    local database (default: data/gateway.db)');
  say('    --tables <list>  comma-separated, or all (default: data tables, no logs/runtime)');
  say('    --yes            no confirmation prompt');
  say('');
  say('  ' + dim('In CI, pass the token through the environment rather than --token:'));
  say('  ' + dim('a command line is visible in the process list, an environment variable is not.'));
  say('');
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const argv = args(process.argv.slice(2));
  const command = argv._[0] || '';

  try {
    if (argv.help || argv.h || command === 'help') help();
    else if (command === 'check') { banner(); await cmdCheck(); }
    else if (command === 'status') await cmdStatus(argv._[1]);
    else if (command === 'start') cmdStart();
    else if (command === 'deploy') { banner(); await cmdDeploy(argv, { interactive: stdin.isTTY && !argv.yes }); }
    else if (command === 'db') { banner(); await cmdDb(argv, { interactive: stdin.isTTY && !argv.yes }); }
    else if (!command) await walkthrough();
    else { help(); die('Unknown command: ' + command); }
    if (rl) rl.close();
  } catch (err) {
    if (rl) rl.close();
    if (err instanceof CloudflareError) die(err.message, err.detail || '');
    die(err && err.message ? err.message : String(err));
  }
}

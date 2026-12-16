// Changes the account's workers.dev name -- the SECOND label of every address
// in the account, e.g. the "free-router" in tiermux.free-router.workers.dev.
//
// Stands apart from the setup wizard on purpose: the account label applies to
// every Worker in the account the moment it changes, so nothing has to be
// redeployed to pick it up. Being made to run a deploy just to fix a name
// would be the wrong shape.
//
// Cloudflare registers this name once per account. A change is very likely to
// be refused -- that is Cloudflare's rule, not a bug here -- so this reports
// what happened and touches nothing else either way.
//
//   CLOUDFLARE_API_TOKEN=... node scripts/rename-subdomain.mjs tiermux-gateway
//
// Keep the token out of your shell history:
//   read -rs CLOUDFLARE_API_TOKEN && export CLOUDFLARE_API_TOKEN
import { listAccounts, registeredSubdomain, registerSubdomain, normalizeSubdomain, CloudflareError } from '../src/setup/cloudflare.js';

const token = process.env.CLOUDFLARE_API_TOKEN || process.env.CF_API_TOKEN || '';
const asked = process.argv[2] || '';
const accountArg = process.argv[3] || process.env.CLOUDFLARE_ACCOUNT_ID || '';

function die(msg) {
  console.error('\n  ' + msg + '\n');
  process.exit(1);
}

if (!token) die('Set CLOUDFLARE_API_TOKEN first. The wizard\'s own token (Workers Scripts: Edit, Account\n  Settings: Read) is usually enough; if Cloudflare answers with a permission error, add Account Settings: Edit.');
if (!asked) die('Usage: node scripts/rename-subdomain.mjs <new-name> [account-id]');

const want = normalizeSubdomain(asked);
if (want !== asked) console.log('\n  "' + asked + '" is not a legal name; using "' + want + '".');
if (!want) die('That name has no usable letters or digits in it.');

try {
  const accounts = await listAccounts(token);
  if (!accounts.length) die('That token has no account attached to it.');

  // With one account there is nothing to choose; with several, guessing would
  // rename the wrong one, which is not undoable.
  let account = accounts[0];
  if (accountArg) {
    account = accounts.find((a) => a.id === accountArg) || die('No account with id ' + accountArg + ' on this token.');
  } else if (accounts.length > 1) {
    console.error('\n  This token reaches ' + accounts.length + ' accounts. Name the one to change:\n');
    for (const a of accounts) console.error('    ' + a.id + '  ' + a.name);
    die('Re-run with the account id as the second argument.');
  }

  const current = await registeredSubdomain(token, account.id);
  console.log('\n  Account   ' + account.name);
  console.log('  Currently ' + (current ? current + '.workers.dev' : 'no workers.dev address yet'));
  console.log('  Requested ' + want + '.workers.dev');

  if (current === want) {
    console.log('\n  Already set to that. Nothing to do.\n');
    process.exit(0);
  }

  const got = await registerSubdomain(token, account.id, want);
  console.log('\n  Done. Every Worker in this account is now reachable at');
  console.log('  <worker>.' + got + '.workers.dev' + (current ? ' instead of <worker>.' + current + '.workers.dev' : '') + '.');
  console.log('  Existing Workers move with it — no redeploy needed.\n');
} catch (err) {
  if (err instanceof CloudflareError) {
    die(err.message + (err.detail ? '\n  (Cloudflare said: ' + err.detail + ')' : ''));
  }
  die('Unexpected failure: ' + err.message);
}

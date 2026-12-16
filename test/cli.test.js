// chooseName is the one piece of CLI logic worth testing on its own: it is
// what Enter means, and it must mean different things for an install and an
// update. Driven through a stubbed fetch so the "does a gateway answer there"
// question has known answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const CLI = new URL('../scripts/cli.mjs', import.meta.url).href;
const cfg = { scriptName: 'tiermux-gateway' };

// chooseName caches probes per address for the life of the process, which is
// right in production and means every case here needs its own account label.
async function withGateways(hosts, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    const live = hosts.some((h) => u.startsWith('https://' + h + '.'));
    return new Response(
      JSON.stringify(live ? { ok: true, service: 'tiermux-gateway', version: '0.1.0' } : { nope: true }),
      { status: live ? 200 : 404, headers: { 'content-type': 'application/json' } }
    );
  };
  try { return await fn(); } finally { globalThis.fetch = real; }
}

// The CLI only runs its dispatch when it IS the entry point, so importing it
// here yields the functions and does nothing else.
const load = () => import(CLI);

test('an update defaults to the gateway that is already there', async () => {
  const { chooseName } = await load();
  await withGateways(['tiermux-gateway'], async () => {
    const r = await chooseName(cfg, ['tiermux-gateway', 'other'], 'acct-update');
    assert.equal(r.name, 'tiermux-gateway');
    assert.equal(r.update, true);
  });
});

test('a fresh install defaults to a name nobody is using', async () => {
  const { chooseName } = await load();
  await withGateways([], async () => {
    const r = await chooseName(cfg, ['tiermux-gateway', 'free'], 'acct-install');
    assert.equal(r.name, 'gateway', 'skips both taken names');
    assert.equal(r.update, false);
  });
});

test('a single unnamed gateway in the account is still found', async () => {
  const { chooseName } = await load();
  await withGateways(['tg'], async () => {
    const r = await chooseName(cfg, ['tg'], 'acct-single');
    assert.equal(r.name, 'tg');
    assert.equal(r.update, true);
  });
});

test('the worker name never repeats the account label', async () => {
  const { chooseName } = await load();
  await withGateways([], async () => {
    const r = await chooseName({ scriptName: 'acct-label' }, [], 'acct-label');
    assert.notEqual(r.name, 'acct-label', 'acct-label.acct-label.workers.dev is not an address anyone wants');
  });
});

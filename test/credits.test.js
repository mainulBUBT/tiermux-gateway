// The wallet's invariants, under the sequences that can break them: grants,
// holds, settlements (including overruns), releases, replays and concurrency.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createSqliteStore } from '../src/store/sqlite-store.js';
import { migrate } from '../src/store/migrate.js';
import * as repo from '../src/store/repo.js';
import { createWalletAuthorizer, parseCreditRates, estimateCredits } from '../src/lib/credits.js';
import { setClock, resetClock } from '../src/lib/clock.js';

const DIR = './test/.tmp-credits';
let store;
let seq = 0;
const user = () => 'usr_' + (++seq);

before(async () => {
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  store = createSqliteStore(DIR + '/credits.db');
  await migrate(store);
});

after(() => {
  try { store.close(); } catch (_) {}
  rmSync(DIR, { recursive: true, force: true });
});

async function invariants(id) {
  const row = await repo.getCredits(store, id);
  const sum = await repo.creditLedgerSum(store, id);
  assert.equal(row.balance, sum, 'the ledger explains the balance');
  assert.ok(row.balance >= row.held, 'balance >= held');
  assert.ok(row.held >= 0);
  assert.ok(row.overdraft >= 0);
  assert.ok(repo.availableCredits(row) >= 0, 'available is never negative');
  const keys = await store.all('SELECT idempotency_key FROM credit_ledger WHERE user_id = ? AND idempotency_key IS NOT NULL', [id]);
  assert.equal(new Set(keys.map((k) => k.idempotency_key)).size, keys.length, 'no duplicate idempotency key');
  return row;
}

test('a grant writes the ledger and the balance together, once', async () => {
  const id = user();
  const first = await repo.grantCredits(store, { userId: id, amount: 10, kind: 'grant', ref: 'admin', idempotencyKey: 'g1' });
  assert.equal(first.ok, true);
  assert.equal(first.granted, 10);
  const replay = await repo.grantCredits(store, { userId: id, amount: 10, kind: 'grant', ref: 'admin', idempotencyKey: 'g1' });
  assert.equal(replay.ok, false, 'the same key grants nothing a second time');
  const row = await invariants(id);
  assert.equal(row.balance, 10);
  assert.equal((await repo.creditLedgerFor(store, id)).length, 1);
});

test('settling below the hold debits only the actual and frees the difference', async () => {
  const id = user();
  await repo.grantCredits(store, { userId: id, amount: 10, idempotencyKey: 'g2' });
  const held = await repo.reserveCredits(store, { userId: id, requestId: 'r1', amount: 4 });
  assert.equal(held.ok, true);
  assert.equal(held.held, 4);
  const done = await repo.settleCredits(store, { requestId: 'r1', actual: 1 });
  assert.equal(done.balance, 9);
  assert.equal(done.held, 0);
  assert.equal(done.overdraft, 0);
  // A replay debits nothing more.
  const again = await repo.settleCredits(store, { requestId: 'r1', actual: 1 });
  assert.equal(again.balance, 9);
  const row = await invariants(id);
  assert.equal(row.balance, 9);
});

test('a release gives the hold back without touching the balance, once', async () => {
  const id = user();
  await repo.grantCredits(store, { userId: id, amount: 5, idempotencyKey: 'g3' });
  await repo.reserveCredits(store, { userId: id, requestId: 'r2', amount: 3 });
  const rel = await repo.releaseCredits(store, { requestId: 'r2' });
  assert.equal(rel.held, 0);
  assert.equal(rel.balance, 5);
  await repo.releaseCredits(store, { requestId: 'r2' });
  const row = await invariants(id);
  assert.equal(row.held, 0);
  assert.equal(row.balance, 5);
});

test('an overrun protects other holds and records the rest as overdraft', async () => {
  const id = user();
  await repo.grantCredits(store, { userId: id, amount: 5, idempotencyKey: 'g4' });
  await repo.reserveCredits(store, { userId: id, requestId: 'other', amount: 2 });
  await repo.reserveCredits(store, { userId: id, requestId: 'mine', amount: 1 });

  // balance 5, held 3 (2 + 1), actual 5: maxDebit = 5 - (3 - 1) = 3.
  const done = await repo.settleCredits(store, { requestId: 'mine', actual: 5 });
  assert.equal(done.balance, 2, 'collected only 3');
  assert.equal(done.held, 2, 'the other hold is untouched');
  assert.equal(done.overdraft, 2, 'the shortfall is recorded, not made negative');
  const row = await invariants(id);
  assert.equal(row.balance, 2);
  assert.equal(row.held, 2);

  // No new hold can be covered while the overdraft stands.
  const refused = await repo.reserveCredits(store, { userId: id, requestId: 'next', amount: 1 });
  assert.equal(refused.ok, false);
  // A grant pays the overdraft down first through the available formula.
  await repo.grantCredits(store, { userId: id, amount: 3, idempotencyKey: 'g4b' });
  const after = await repo.getCredits(store, id);
  assert.ok(repo.availableCredits(after) >= 1);
});

test('five credits against twenty concurrent holds: exactly five win', async () => {
  const id = user();
  await repo.grantCredits(store, { userId: id, amount: 5, idempotencyKey: 'g5' });
  const out = await Promise.all(Array.from({ length: 20 }, (_, i) =>
    repo.reserveCredits(store, { userId: id, requestId: 'c' + i, amount: 1 })));
  assert.equal(out.filter((r) => r.ok).length, 5);
  let row = await invariants(id);
  assert.equal(row.held, 5);
  for (let i = 0; i < 20; i++) await repo.settleCredits(store, { requestId: 'c' + i, actual: 1 });
  row = await invariants(id);
  assert.equal(row.balance, 0);
  assert.equal(row.held, 0);
  assert.equal(row.overdraft, 0);
});

test('a scripted mixed sequence keeps every invariant', async () => {  const id = user();
  await repo.grantCredits(store, { userId: id, amount: 20, idempotencyKey: 'm1' });
  await repo.reserveCredits(store, { userId: id, requestId: 'm-a', amount: 6 });
  await repo.reserveCredits(store, { userId: id, requestId: 'm-b', amount: 4 });
  await repo.settleCredits(store, { requestId: 'm-a', actual: 2 });
  await repo.releaseCredits(store, { requestId: 'm-b' });
  await repo.grantCredits(store, { userId: id, amount: 3, kind: 'topup', idempotencyKey: 'm2' });
  await repo.reserveCredits(store, { userId: id, requestId: 'm-c', amount: 15 });
  await repo.settleCredits(store, { requestId: 'm-c', actual: 30 });
  await repo.settleCredits(store, { requestId: 'm-c', actual: 30 });
  const row = await invariants(id);
  assert.ok(row.overdraft > 0);
});

test('the wallet authorizer holds before the call, settles actual, releases on failure', async () => {
  const id = user();
  await repo.grantCredits(store, { userId: id, amount: 10, idempotencyKey: 'w1' });
  const FIXED = Date.UTC(2026, 2, 1, 12, 0, 0);
  setClock(() => FIXED);
  try {
    const rates = parseCreditRates({ input_per_1k: { mid: 1 }, output_per_1k: { mid: 1 } });
    assert.equal(estimateCredits(rates, 'mid', 1000, 1000), 2);
    assert.equal(estimateCredits({}, 'mid', 1000, 1000), 0, 'no rates, no chargeable estimate');

    const access = { credit_rates: JSON.stringify({ input_per_1k: { mid: 1 }, output_per_1k: { mid: 1 } }), paid_daily_usd_cap: '1' };
    const auth = createWalletAuthorizer({ store, userId: id, access, promptTokens: 1000, maxOutputTokens: 1000, requestId: 'req_wallet' });
    const cand = { model: { model_id: 'm', key: 'm', tags: ['mid'], free: false, input_price: 1, output_price: 2 }, provider: { provider_id: 'p' } };

    const held = await auth.reserve({ cand });
    assert.equal(held.ok, true);
    assert.equal(held.amount, 2);
    assert.equal((await repo.getCredits(store, id)).held, 2);

    await auth.settle(held, { prompt_tokens: 500, completion_tokens: 100 }, false);
    const after = await repo.getCredits(store, id);
    assert.equal(after.balance, 9, 'actual credits = ceil(0.5 + 0.1) = 1');
    assert.equal(after.held, 0);

    const held2 = await auth.reserve({ cand });
    assert.equal(held2.ok, true);
    await auth.settle(held2, null, true);
    const released = await repo.getCredits(store, id);
    assert.equal(released.balance, 9, 'a failed call is not charged');
    assert.equal(released.held, 0);
  } finally {
    resetClock();
  }
});

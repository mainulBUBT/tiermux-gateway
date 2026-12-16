// Data seeds (scripts/data/*.sql): the files the setup wizard applies to D1
// on every deploy. Their contract is what makes "update all changes" safe:
// each file must split into statements the query API can run one at a time,
// and must be re-runnable -- the next update applies every file again.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { readSeeds } from '../src/setup/env.js';
import { splitStatements } from '../src/store/d1-store.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';

const DIR = './test/.tmp-seeds';

before(() => { rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR, { recursive: true }); });
after(() => { rmSync(DIR, { recursive: true, force: true }); });

test('the seed folder exists and is not empty', () => {
  const seeds = readSeeds();
  assert.ok(seeds.length >= 1, 'scripts/data/*.sql should ship at least one seed');
  assert.ok(seeds.every((s) => s.name.endsWith('.sql')));
  // Filename order is apply order; numbered names must sort deterministically.
  const names = seeds.map((s) => s.name);
  assert.deepEqual(names, [...names].sort());
});

test('every seed file splits into runnable statements', () => {
  for (const seed of readSeeds()) {
    const statements = splitStatements(seed.sql);
    assert.ok(statements.length >= 1, seed.name + ' yields at least one statement');
    assert.ok(statements.every((s) => s.trim().length > 0), seed.name + ' has no empty statements');
  }
});

test('a seed applied twice leaves exactly one copy of its row', async () => {
  const store = createSqliteStore(DIR + '/seeds.db');
  try {
    // The table a gateway install actually has (0001_init.js), holding an
    // existing service that a seed must not disturb.
    await store.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT \'\', updated_at TEXT NOT NULL)');
    await store.run('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
      ['custom_providers', JSON.stringify([{ provider_id: 'existing', display_name: 'Existing' }]), new Date().toISOString()]);

    const seed = readSeeds().find((s) => s.name.includes('100milionseek'));
    assert.ok(seed, 'the 100milionseek seed is present');
    for (const stmt of splitStatements(seed.sql)) {
      await store.exec(stmt); // applied once ...
      for (const again of splitStatements(seed.sql)) await store.exec(again); // ... and again, as every update does
    }

    const row = await store.first('SELECT value FROM settings WHERE key = ?', ['custom_providers']);
    const services = JSON.parse(row.value);
    assert.equal(services.filter((p) => p.provider_id === '100milionseek').length, 1, 'exactly one 100milionseek entry');
    const seek = services.find((p) => p.provider_id === '100milionseek');
    assert.equal(seek.base_url, 'https://100milionseek.top/v1');
    assert.equal(seek.models[0].model_id, 'deepseek-v4.1-flash-free');
    const other = services.find((p) => p.provider_id === 'existing');
    assert.ok(other, 'a service the seed does not name survives untouched');
  } finally {
    store.close();
  }
});

// The gateway's catalog reference is refreshed on a cadence, not on the
// request path. These tests pin the one piece that decides whether a five-
// minute cron tick actually fetches: no network and no store are involved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCatalogSyncDue, CATALOG_AUTO_INTERVALS_H } from '../src/app.js';

const NOW = Date.parse('2026-12-13T12:00:00.000Z');

test('a missing setting means the recommended six-hour cadence', () => {
  assert.equal(isCatalogSyncDue({}, NOW), true);
  assert.equal(isCatalogSyncDue(null, NOW), true);
});

test('off, blank, zero and uppercase off never fetch', () => {
  for (const v of ['off', 'OFF', '', '0']) {
    assert.equal(isCatalogSyncDue({ catalog_auto_sync_hours: v }, NOW), false);
  }
});

test('an unsupported cadence is refused, not treated as every tick', () => {
  assert.equal(isCatalogSyncDue({
    catalog_auto_sync_hours: '7',
    catalog_last_auto_sync: '2020-01-01T00:00:00.000Z'
  }, NOW), false);
});

test('a tick is due only once the chosen interval has elapsed', () => {
  const recent = new Date(NOW - 5 * 60 * 60 * 1000).toISOString();
  const old = new Date(NOW - 6 * 60 * 60 * 1000 - 1000).toISOString();
  assert.equal(isCatalogSyncDue({ catalog_auto_sync_hours: '6', catalog_last_auto_sync: recent }, NOW), false);
  assert.equal(isCatalogSyncDue({ catalog_auto_sync_hours: '6', catalog_last_auto_sync: old }, NOW), true);
});

test('every selectable interval waits its own number of hours', () => {
  for (const h of CATALOG_AUTO_INTERVALS_H) {
    const hours = Number(h);
    const before = new Date(NOW - (hours * 60 - 1) * 60 * 1000).toISOString();
    const after = new Date(NOW - (hours * 60 + 1) * 60 * 1000).toISOString();
    assert.equal(isCatalogSyncDue({ catalog_auto_sync_hours: h, catalog_last_auto_sync: before }, NOW), false);
    assert.equal(isCatalogSyncDue({ catalog_auto_sync_hours: h, catalog_last_auto_sync: after }, NOW), true);
  }
});

test('a corrupt stored timestamp falls back to due', () => {
  assert.equal(isCatalogSyncDue({
    catalog_auto_sync_hours: '6',
    catalog_last_auto_sync: 'not-a-date'
  }, NOW), true);
});

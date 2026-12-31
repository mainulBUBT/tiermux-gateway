// `GET /api/hello` is the only unauthenticated way to tell which build a
// deployed Worker is running: the version string rarely moves, the build hash
// moves with every line of shipped source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdirSync } from 'node:fs';

import { createApp, VERSION, BUILD } from '../src/app.js';
import { createSqliteStore } from '../src/store/sqlite-store.js';
import { sourceHash } from '../scripts/source-hash.mjs';

test('the stamped build hash is the hash of the source tree', () => {
  // A source edit without `npm run stamp` leaves the stamp stale; this is the
  // line that says so, instead of a deploy that reports the previous build.
  assert.equal(BUILD.hash, sourceHash(new URL('..', import.meta.url).pathname.replace(/\/$/, '')), 'run `npm run stamp` (or `npm run build`) after changing src/');
  assert.match(BUILD.hash, /^[0-9a-f]{16}$/);
});

test('/api/hello carries the version and the build hash, without a key', async () => {
  const dir = './test/.tmp-hello';
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const store = createSqliteStore(dir + '/hello.db');
  try {
    const app = createApp({ createStore: () => store });
    const res = await app.request('http://t/api/hello');
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.version, VERSION);
    assert.equal(body.build.hash, BUILD.hash, 'what a deploy check compares before and after');
    assert.ok(body.build.at, 'and when the build was stamped');
    assert.ok(body.build.commit, 'and which commit it came from');
  } finally {
    try { store.close(); } catch (_) {}
    rmSync(dir, { recursive: true, force: true });
  }
});

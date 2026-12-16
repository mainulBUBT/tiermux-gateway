// Guards the CPU budget the password hash is allowed to spend.
//
// The Workers free plan gives a request 10 ms of CPU. install and login both
// run a PBKDF2 derivation, and this constant once sat at 210000 — ~22 ms of
// native CPU for ONE derivation, measured — which froze the first install on
// a live free-plan deploy: every GET kept working while anything that touched
// a password returned 500. The bound keeps a well-meaning "raise the
// iterations for security" edit from silently re-breaking every free-tier
// install; raise it only together with the recorded per-hash iteration count
// migration that makes it safe.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PBKDF2_ITERATIONS } from '../src/lib/crypto.js';

test('the password hash stays inside the Workers free-plan CPU budget', () => {
  // ~0.1 µs per iteration measured natively; changePassword legitimately runs
  // two derivations in one request, so the ceiling is half the budget again.
  assert.ok(
    PBKDF2_ITERATIONS <= 20000,
    'iterations exceed the free-plan CPU budget — free-tier installs will 500 again'
  );
});

// Tests for the Cloudflare deploy path.
//
// This code only ever runs against someone's real account, where a mistake
// costs them a broken Worker rather than a red test. So the multipart body is
// asserted byte-for-byte here: the two things most likely to be wrong — the
// part name not matching main_module, and the content type not saying "module"
// — both fail silently at upload and only show up as a Worker that returns 500.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMultipart, progressStream, deploy, CloudflareError,
  normalizeSubdomain, registerSubdomain, registeredSubdomain, listScripts
} from '../src/setup/cloudflare.js';

const decode = (bytes) => new TextDecoder().decode(bytes);

test('the multipart body names the entry part exactly as main_module does', () => {
  const metadata = {
    main_module: 'worker.js',
    compatibility_date: '2025-09-01',
    compatibility_flags: ['nodejs_compat'],
    bindings: [{ type: 'd1', name: 'GW_DB', id: 'abc-123' }]
  };
  const { body, contentType } = buildMultipart(metadata, 'worker.js', 'export default {};');
  const text = decode(body);

  const boundary = /boundary=(.+)$/.exec(contentType)[1];
  assert.ok(boundary.length > 10);

  assert.match(text, /name="metadata"/);
  assert.match(text, /Content-Type: application\/json/);
  assert.match(text, /"main_module":"worker\.js"/);
  assert.match(text, /"type":"d1","name":"GW_DB","id":"abc-123"/);

  // If this part name drifts from main_module, Cloudflare accepts the upload
  // and the Worker then has no entry point.
  assert.match(text, /name="worker\.js"; filename="worker\.js"/);
  // "javascript" alone makes it a service-worker script and `export default`
  // is never found.
  assert.match(text, /Content-Type: application\/javascript\+module/);

  assert.match(text, /export default \{\};/);
  assert.ok(text.endsWith('--' + boundary + '--\r\n'), 'the body must be closed with the terminating boundary');
});

test('progress is monotonic and ends at exactly 100', async () => {
  const size = 245 * 1024;
  const seen = [];
  const stream = progressStream(new Uint8Array(size), (pct, sent, total) => {
    seen.push(pct);
    assert.equal(total, size);
    assert.ok(sent <= total);
  });

  const out = await new Response(stream).arrayBuffer();
  assert.equal(out.byteLength, size, 'every byte must survive the chunking');
  assert.ok(seen.length > 1, 'a single callback is not progress');
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'progress must never go backwards');
  assert.equal(seen[seen.length - 1], 100);
});

test('an empty body still completes rather than hanging', async () => {
  const out = await new Response(progressStream(new Uint8Array(0), () => {})).arrayBuffer();
  assert.equal(out.byteLength, 0);
});

/* ---------------- error wording ---------------- */

// deploy() is driven through a stubbed fetch: the point is the message an
// installer reads, not Cloudflare's wire format.
async function withFetch(handler, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = handler;
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
}

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('a rejected token is explained, not echoed', async () => {
  await withFetch(
    async () => json(400, { success: false, errors: [{ code: 6003, message: 'Invalid request headers' }] }),
    async () => {
      await assert.rejects(
        () => deploy('bad', 'acct', 'x', { compatibilityDate: '2025-09-01' }),
        (err) => {
          assert.ok(err instanceof CloudflareError);
          assert.match(err.message, /API token was not accepted/);
          assert.ok(!/Invalid request headers/.test(err.message), 'Cloudflare wording is not actionable');
          return true;
        }
      );
    }
  );
});

test('a missing permission names the three that are needed', async () => {
  await withFetch(
    async () => json(403, { success: false, errors: [{ code: 10001, message: 'permission denied' }] }),
    async () => {
      await assert.rejects(
        () => deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01' }),
        (err) => {
          assert.match(err.message, /Workers Scripts: Edit/);
          assert.match(err.message, /D1: Edit/);
          assert.match(err.message, /Account Settings: Read/);
          return true;
        }
      );
    }
  );
});

test('a successful deploy reports the steps in order and returns the URL', async () => {
  const steps = [];
  const calls = [];
  let uploadMeta = null;

  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    calls.push(((init && init.method) || 'GET') + ' ' + path);

    if (path.startsWith('/accounts/acct/d1/database?')) return json(200, { success: true, result: [] });
    if (path === '/accounts/acct/d1/database') return json(200, { success: true, result: { uuid: 'db-1' } });
    if (path.startsWith('/accounts/acct/workers/scripts/tiermux-gateway/subdomain')) return json(200, { success: true, result: {} });
    if (path.startsWith('/accounts/acct/workers/scripts/')) {
      // Drain the streamed body, proving the progress stream is consumable by
      // a real fetch rather than only by a test harness — and read the
      // metadata part, because what the API default silently drops matters.
      if (init.body) {
        const text = await new Response(init.body).text();
        uploadMeta = JSON.parse(/name="metadata"\r\nContent-Type: application\/json\r\n\r\n(.+?)\r\n--/.exec(text)[1]);
      }
      return json(200, { success: true, result: {} });
    }
    if (path === '/accounts/acct/workers/subdomain') return json(200, { success: true, result: { subdomain: 'mainul' } });
    throw new Error('unexpected call: ' + path);
  }, async () => {
    const result = await deploy('tok', 'acct', 'export default {};',
      { compatibilityDate: '2025-09-01', compatibilityFlags: ['nodejs_compat'] },
      (s) => steps.push(s.step));

    assert.equal(result.url, 'https://tiermux-gateway.mainul.workers.dev');
    assert.equal(result.databaseId, 'db-1');
    assert.equal(result.databaseCreated, true);
  });

  assert.deepEqual([...new Set(steps)], ['url', 'database', 'upload']);
  // The address is settled before anything is created — the property the whole
  // reorder exists for.
  assert.deepEqual(calls.slice(0, 1), ['GET /accounts/acct/workers/subdomain']);
  // The API default is observability OFF, unlike wrangler. A first deploy that
  // fails against a live database is exactly when logs are needed most.
  assert.equal(uploadMeta.observability.enabled, true);
  assert.deepEqual(uploadMeta.bindings, [{ type: 'd1', name: 'GW_DB', id: 'db-1' }]);
});

test('an existing database is reused rather than duplicated', async () => {
  let created = false;
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    if (path.startsWith('/accounts/acct/d1/database?')) {
      return json(200, { success: true, result: [{ uuid: 'existing-db', name: 'tiermux-gateway' }] });
    }
    if (path === '/accounts/acct/d1/database') { created = true; return json(200, { success: true, result: { uuid: 'new' } }); }
    if (path === '/accounts/acct/workers/subdomain') return json(200, { success: true, result: { subdomain: 's' } });
    if (init && init.body) await new Response(init.body).arrayBuffer();
    return json(200, { success: true, result: {} });
  }, async () => {
    const r = await deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01' });
    assert.equal(r.databaseId, 'existing-db');
    assert.equal(r.databaseCreated, false);
  });
  assert.equal(created, false, 'redeploying must not create a second database and orphan the first');
});

test('a deploy with no workers.dev address asks for a name before creating anything', async () => {
  const calls = [];
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    calls.push(((init && init.method) || 'GET') + ' ' + path);
    // Cloudflare's real shape for "never registered": a 404 whose message names
    // the subdomain — and code 10000, which must NOT be misread as a bad token.
    if (path === '/accounts/acct/workers/subdomain') {
      return json(404, { success: false, errors: [{ code: 10000, message: 'workers.api.error.subdomain_not_found' }] });
    }
    return json(200, { success: true, result: {} });
  }, async () => {
    await assert.rejects(
      () => deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01' }),
      (err) => {
        assert.match(err.message, /workers\.dev/);
        assert.match(err.message, /Enter a name/, 'the fix is now a name, not a dashboard visit');
        assert.match(err.message, /Nothing has been created yet/, 'nothing to undo, so the message must not imply a deploy happened');
        return true;
      }
    );
    assert.deepEqual(
      calls.filter((c) => !c.startsWith('GET /accounts/acct/workers/subdomain')),
      [],
      'no database, no upload: an address that does not exist must stop everything'
    );
  });
});

test('deploy claims the workers.dev name itself, before creating anything', async () => {
  const calls = [];
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    calls.push(((init && init.method) || 'GET') + ' ' + path);
    const method = (init && init.method) || 'GET';
    if (path === '/accounts/acct/workers/subdomain' && method === 'GET') {
      return json(404, { success: false, errors: [{ code: 10000, message: 'workers.api.error.subdomain_not_found' }] });
    }
    if (path === '/accounts/acct/workers/subdomain' && method === 'PUT') {
      const asked = await new Response(init.body).json();
      return json(200, { success: true, result: { subdomain: asked.subdomain } });
    }
    if (path.startsWith('/accounts/acct/d1/database?')) return json(200, { success: true, result: [] });
    if (path === '/accounts/acct/d1/database') return json(200, { success: true, result: { uuid: 'db-1' } });
    if (init && init.body) await new Response(init.body).arrayBuffer();
    return json(200, { success: true, result: {} });
  }, async () => {
    const result = await deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01', subdomain: 'Mainul Box' });
    assert.equal(result.url, 'https://tiermux-gateway.mainul-box.workers.dev', 'the name is normalized and reused for the URL');
  });
  const put = calls.findIndex((c) => c.startsWith('PUT /accounts/acct/workers/subdomain'));
  const db = calls.findIndex((c) => c.includes('/d1/'));
  assert.ok(put !== -1 && db !== -1 && put < db, 'the claim must precede database creation');
});

test('a taken workers.dev name says so instead of quoting an API error', async () => {
  await withFetch(
    async () => json(409, { success: false, errors: [{ code: 10020, message: 'workers.api.error.subdomain_already_exists' }] }),
    async () => {
      await assert.rejects(
        () => registerSubdomain('tok', 'acct', 'mainul'),
        (err) => {
          assert.match(err.message, /already taken/);
          assert.ok(!/workers\.api\.error/.test(err.message), 'the raw code is not actionable');
          return true;
        }
      );
    }
  );
});

test('normalizeSubdomain turns messy input into a legal name', () => {
  assert.equal(normalizeSubdomain('  Mainul Box '), 'mainul-box');
  assert.equal(normalizeSubdomain('a  b--c-'), 'a-b-c');
  assert.equal(normalizeSubdomain('--spam--'), 'spam');
  assert.equal(normalizeSubdomain('A'.repeat(80)), 'a'.repeat(63), 'capped at 63 characters');
  assert.equal(normalizeSubdomain('আমার বক্স'), '', 'script outside the alphabet collapses to nothing');
  assert.equal(normalizeSubdomain(null), '');
});

test('an empty name is refused without a network call', async () => {
  await withFetch(async () => {
    throw new Error('no fetch may happen');
  }, async () => {
    await assert.rejects(() => registerSubdomain('tok', 'acct', '   '), (err) => /letters, numbers and dashes/.test(err.message));
    await assert.rejects(() => registerSubdomain('tok', 'acct', '!!!'), (err) => /letters, numbers and dashes/.test(err.message));
  });
});

test('an unlabelled 404 from the subdomain lookup still means no address yet', async () => {
  // Seen live: Cloudflare answers a never-registered account with a 404 whose
  // body names no object at all — which used to fall through to the "check the
  // account ID" message and dead-end a deploy that only needed a name.
  const calls = [];
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    calls.push(((init && init.method) || 'GET') + ' ' + path);
    if (path === '/accounts/acct/workers/subdomain' && ((init && init.method) || 'GET') === 'GET') {
      return json(404, { success: false, errors: [] });
    }
    if (path === '/accounts/acct/workers/subdomain' && init.method === 'PUT') {
      const asked = await new Response(init.body).json();
      return json(200, { success: true, result: { subdomain: asked.subdomain } });
    }
    if (path.startsWith('/accounts/acct/d1/database?')) return json(200, { success: true, result: [] });
    if (path === '/accounts/acct/d1/database') return json(200, { success: true, result: { uuid: 'db-1' } });
    if (init && init.body) await new Response(init.body).arrayBuffer();
    return json(200, { success: true, result: {} });
  }, async () => {
    const result = await deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01', subdomain: 'mainul' });
    assert.equal(result.url, 'https://tiermux-gateway.mainul.workers.dev');
  });
  const put = calls.findIndex((c) => c.startsWith('PUT /accounts/acct/workers/subdomain'));
  assert.ok(put !== -1, 'the empty 404 must fall through to claiming the name, not to an account error');
});

test('a messy worker name is normalized and drives the upload path and URL', async () => {
  const calls = [];
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    calls.push(((init && init.method) || 'GET') + ' ' + path);
    if (path === '/accounts/acct/workers/subdomain') return json(200, { success: true, result: { subdomain: 'mainul' } });
    if (path.startsWith('/accounts/acct/d1/database?')) return json(200, { success: true, result: [] });
    if (path === '/accounts/acct/d1/database') return json(200, { success: true, result: { uuid: 'db-1' } });
    if (init && init.body) await new Response(init.body).arrayBuffer();
    return json(200, { success: true, result: {} });
  }, async () => {
    const r = await deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01', scriptName: 'My Gateway!' });
    assert.equal(r.url, 'https://my-gateway.mainul.workers.dev');
    assert.equal(r.scriptName, 'my-gateway');
  });
  assert.ok(calls.includes('PUT /accounts/acct/workers/scripts/my-gateway'), 'the upload must target the normalized name');
});

test('an empty worker name falls back to the descriptive default', async () => {
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    if (path === '/accounts/acct/workers/subdomain') return json(200, { success: true, result: { subdomain: 'mainul' } });
    if (path.startsWith('/accounts/acct/d1/database?')) return json(200, { success: true, result: [] });
    if (path === '/accounts/acct/d1/database') return json(200, { success: true, result: { uuid: 'db-1' } });
    if (init && init.body) await new Response(init.body).arrayBuffer();
    return json(200, { success: true, result: {} });
  }, async () => {
    const r = await deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01', scriptName: '  ' });
    assert.equal(r.url, 'https://tiermux-gateway.mainul.workers.dev');
  });
});

test('registeredSubdomain distinguishes no-address from a failing token', async () => {
  await withFetch(
    async () => json(400, { success: false, errors: [{ code: 6003, message: 'Invalid request headers' }] }),
    async () => {
      // A bad token must reach the caller as itself, never as the "no address
      // yet" instruction that would send the installer chasing the wrong fix.
      await assert.rejects(() => registeredSubdomain('bad', 'acct'), (err) => /API token was not accepted/.test(err.message));
    }
  );
});

test('the database is looked up by its configured name, not by the worker name', async () => {
  // Renaming the worker must not silently bind a different (empty) database:
  // the wizard and `wrangler deploy` have to land on the same D1.
  const asked = [];
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    if (path === '/accounts/acct/workers/subdomain') return json(200, { success: true, result: { subdomain: 'mainul' } });
    if (path.startsWith('/accounts/acct/d1/database?')) return json(200, { success: true, result: [{ uuid: 'shared-db', name: 'tiermux-gateway' }] });
    if (path === '/accounts/acct/d1/database') { asked.push('created'); return json(200, { success: true, result: { uuid: 'new' } }); }
    if (init && init.body) await new Response(init.body).arrayBuffer();
    return json(200, { success: true, result: {} });
  }, async () => {
    const r = await deploy('tok', 'acct', 'x', {
      compatibilityDate: '2025-09-01', scriptName: 'my-gateway', databaseName: 'tiermux-gateway'
    });
    assert.equal(r.url, 'https://my-gateway.mainul.workers.dev');
    assert.equal(r.databaseId, 'shared-db', 'the renamed worker must reuse the configured database');
  });
  assert.deepEqual(asked, [], 'a database that already exists under the configured name must not be duplicated');
});

test('listScripts names what the account already holds, and stays quiet when it cannot', async () => {
  await withFetch(
    async () => json(200, { success: true, result: [{ id: 'tiermux-gateway' }, { id: 'my-api' }] }),
    async () => assert.deepEqual(await listScripts('tok', 'acct'), ['tiermux-gateway', 'my-api'])
  );
  // A token without list permission must not block a deploy that would work.
  await withFetch(
    async () => json(403, { success: false, errors: [{ code: 10001, message: 'permission denied' }] }),
    async () => assert.deepEqual(await listScripts('tok', 'acct'), [])
  );
});

test('a refused rename says why and creates nothing', async () => {
  const calls = [];
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    const method = (init && init.method) || 'GET';
    calls.push(method + ' ' + path);
    if (path === '/accounts/acct/workers/subdomain' && method === 'GET') {
      return json(200, { success: true, result: { subdomain: 'free-router' } });
    }
    if (path === '/accounts/acct/workers/subdomain' && method === 'PUT') {
      return json(409, { success: false, errors: [{ code: 10020, message: 'workers.api.error.subdomain_already_exists' }] });
    }
    return json(200, { success: true, result: {} });
  }, async () => {
    await assert.rejects(
      () => deploy('tok', 'acct', 'x', { compatibilityDate: '2025-09-01', subdomain: 'tiermux-gateway' }),
      (err) => {
        assert.match(err.message, /already[\s\S]*registered as "free-router"/);
        assert.match(err.message, /Nothing has been created yet/);
        assert.ok(!/workers\.api\.error/.test(err.message), 'the raw code is not actionable');
        return true;
      }
    );
    assert.deepEqual(
      calls.filter((c) => c.includes('/d1/') || c.includes('/workers/scripts')),
      [],
      'a refused rename must stop before the database and the upload'
    );
  });
});

test('a subdomain that matches what the account already has is not re-registered', async () => {
  const calls = [];
  await withFetch(async (url, init) => {
    const path = String(url).replace('https://api.cloudflare.com/client/v4', '');
    calls.push(((init && init.method) || 'GET') + ' ' + path);
    if (path === '/accounts/acct/workers/subdomain') return json(200, { success: true, result: { subdomain: 'free-router' } });
    if (path.startsWith('/accounts/acct/d1/database?')) return json(200, { success: true, result: [] });
    if (path === '/accounts/acct/d1/database') return json(200, { success: true, result: { uuid: 'db-1' } });
    if (init && init.body) await new Response(init.body).arrayBuffer();
    return json(200, { success: true, result: {} });
  }, async () => {
    const r = await deploy('tok', 'acct', 'x', {
      compatibilityDate: '2025-09-01', subdomain: 'free-router', scriptName: 'free-router'
    });
    assert.equal(r.url, 'https://free-router.free-router.workers.dev');
  });
  assert.equal(calls.filter((c) => c.startsWith('PUT /accounts/acct/workers/subdomain')).length, 0);
});

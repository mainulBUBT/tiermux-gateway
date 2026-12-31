// Hash of everything the gateway ships from `src/`. Shared by the build stamp
// (scripts/stamp-build.mjs) and the setup wizard's staleness check, so the two
// can never disagree about what "the current build" means.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// The stamp file holds the hash, so it is not part of what is hashed.
const SELF = 'src/build-info.js';

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

export function sourceHash(root) {
  const h = createHash('sha256');
  for (const file of walk(join(root, 'src'))) {
    const rel = relative(root, file).split('\\').join('/');
    if (rel === SELF) continue;
    h.update(rel);
    h.update('\0');
    h.update(readFileSync(file));
    h.update('\0');
  }
  return h.digest('hex').slice(0, 16);
}

// The hash stamped into a built bundle, or null when it carries none.
export function bundleHash(bundle) {
  const m = /var BUILD_HASH = "([0-9a-f]{16})"/.exec(String(bundle || ''));
  return m ? m[1] : null;
}

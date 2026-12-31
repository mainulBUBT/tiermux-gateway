// Rebuilds the prebuilt Worker bundle the wizard and CLI deploy:
// `npm run build`. The source tree is bundled by wrangler itself (dry run,
// outdir only), the build hash is stamped first so /api/hello reports the
// code that is in the bundle.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

console.log('stamping the build...');
execFileSync('node', ['scripts/stamp-build.mjs'], { cwd: root, stdio: ['ignore', 'inherit', 'inherit'] });

console.log('bundling the worker...');
const out = join(root, 'dist', 'build');
execFileSync('npx', ['wrangler', 'deploy', '--dry-run', '--outdir', out], {
  cwd: root, stdio: ['ignore', 'ignore', 'inherit']
});

const built = join(out, 'worker-entry.js');
if (!existsSync(built)) throw new Error('wrangler produced no worker-entry.js in ' + out);
mkdirSync(join(root, 'dist'), { recursive: true });
copyFileSync(built, join(root, 'dist', 'worker.bundle.js'));
rmSync(out, { recursive: true, force: true });
console.log('dist/worker.bundle.js rebuilt.');

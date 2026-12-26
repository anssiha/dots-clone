// Rewrites the VERSION line in sw.js with a hash of every file the service
// worker caches. Run: npm run stamp (the pre-commit hook does this for you).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const swPath = join(root, 'sw.js');
const sw = readFileSync(swPath, 'utf8');

const block = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
if (!block) throw new Error('ASSETS list not found in sw.js');
const files = [...block[1].matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);

const hash = createHash('sha256');
for (const file of files) {
  hash.update(file);
  hash.update(readFileSync(join(root, file)));
}
const version = hash.digest('hex').slice(0, 10);

const updated = sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`);
if (updated !== sw) writeFileSync(swPath, updated);
console.log(`sw.js VERSION = ${version}${updated === sw ? ' (unchanged)' : ''}`);

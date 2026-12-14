// npm run stamp: puts the current version of the styles and scripts on their links in index.html.
// Browsers keep old copies for ten minutes. A new address makes them fetch the new file, so nobody
// sees a new page with old styling (reproduced in a test, 2026-12-13). npm run verify fails when this was forgotten.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const stamped = (root) => {
  const hash = createHash('sha256');
  for (const folder of ['css', 'js']) {
    for (const file of readdirSync(join(root, folder)).filter((name) => /\.(css|js)$/.test(name)).sort()) hash.update(readFileSync(join(root, folder, file)));
  }
  const version = hash.digest('hex').slice(0, 8);
  return readFileSync(join(root, 'index.html'), 'utf8')
    .replace(/(="\.\/(?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=\w*)?"/g, '$1?v=' + version + '"');
};

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const root = join(import.meta.dirname, '..');
  const page = stamped(root);
  writeFileSync(join(root, 'index.html'), page);
  console.log('Stamped ' + page.match(/\?v=(\w+)/)[1]);
}

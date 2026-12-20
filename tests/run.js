#!/usr/bin/env node
/* Runs the tests from tests/index.html on the command line, with no browser: `npm test`.
   The page stays the place to look at results; this is for quick checks and for CI.
   It reads tests/index.html to find the harness (the first inline <script>) and the
   scripts to load, in order, so a new test file only needs adding there. The scripts
   get the two browser features they use, `window` and `localStorage` (kept in memory).
   Exits with 1 if any test fails or no tests ran. Needs Node 18 or later, nothing else. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = __dirname;
const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const harness = /<script>([\s\S]*?)<\/script>/.exec(page)[1];
const sources = [...page.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);

/** The bit of the Web Storage API that js/trips.js and its tests use. */
function memoryStorage() {
  const items = new Map();
  return {
    getItem: (k) => (items.has(String(k)) ? items.get(String(k)) : null),
    setItem: (k, v) => { items.set(String(k), String(v)); },
    removeItem: (k) => { items.delete(String(k)); },
    clear: () => items.clear(),
  };
}

const context = vm.createContext({ console, TextEncoder, localStorage: memoryStorage() });
context.window = context;
vm.runInContext(harness, context, { filename: 'tests/index.html (harness)' });
for (const src of sources) {
  const file = path.resolve(dir, src);
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: path.relative(process.cwd(), file) });
}

const results = vm.runInContext('results', context);
const failed = results.filter((r) => r.error);
for (const r of results) {
  console.log(`${r.error ? '✗' : '✓'} ${r.name}`);
  if (r.error) console.log(`    ${r.error.message}`);
}
if (!results.length) {
  console.log('\nNo tests ran. Check the <script> tags in tests/index.html.');
  process.exit(1);
}
console.log(failed.length ? `\n${failed.length} of ${results.length} tests failed` : `\nAll ${results.length} tests passed`);
process.exit(failed.length ? 1 : 0);

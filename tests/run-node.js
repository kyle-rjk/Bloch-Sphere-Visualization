// Run the test suite in Node: `npm test` (or `node tests/run-node.js`).
import './quantum.test.js';
import { run } from './harness.js';

const results = run();
for (const r of results) {
  console.log(`${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : `\n    ${r.error}`}`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exitCode = failed ? 1 : 0;

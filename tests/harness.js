/**
 * A tiny test harness that runs the same tests in Node (CI) and in the browser (tests/index.html).
 */
const tests = [];

export function test(name, fn) {
  tests.push({ name, fn });
}

export function run() {
  return tests.map(({ name, fn }) => {
    try {
      fn();
      return { name, ok: true };
    } catch (err) {
      return { name, ok: false, error: err.message };
    }
  });
}

export function assert(condition, message = 'Assertion failed') {
  if (!condition) throw new Error(message);
}

export function assertEqual(actual, expected, message = '') {
  if (actual !== expected) {
    throw new Error(`${message} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`.trim());
  }
}

/** Compare numbers or (nested) arrays of numbers within a tolerance. */
export function assertClose(actual, expected, tol = 1e-9, message = '') {
  const a = [actual].flat(Infinity);
  const e = [expected].flat(Infinity);
  const ok = a.length === e.length && a.every((v, i) => Math.abs(v - e[i]) <= tol);
  if (!ok) {
    const fmt = (xs) => `[${xs.map((x) => +x.toFixed(6)).join(', ')}]`;
    throw new Error(`${message} expected ${fmt(e)}, got ${fmt(a)}`.trim());
  }
}

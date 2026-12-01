import { test, assert, assertEqual, assertClose } from './harness.js';
import * as Q from '../js/quantum.js';

const { PI, SQRT1_2: R } = Math;
const flat = (state) => state.flatMap((z) => [z.re, z.im]);
const ket = (key) => Q.PRESETS[key].state;
const GATE_KEYS = Object.keys(Q.GATES);

/** A spread of states, including the poles and states with a global phase. */
const SAMPLE_STATES = [
  [0, 0],
  [PI, 0],
  [PI / 2, 0],
  [PI / 3, PI / 5],
  [2.1, 4.4],
  [0.4, 5.9],
].flatMap(([theta, phi]) => {
  const s = Q.stateFromAngles(theta, phi);
  const phase = Q.complex(Math.cos(0.7), Math.sin(0.7));
  return [s, s.map((z) => Q.mul(phase, z))];
});

// ---------- Gate action on basis states ----------

test('X|0⟩ = |1⟩ and X|1⟩ = |0⟩', () => {
  assertClose(flat(Q.applyGate('X', ket('0'))), flat(ket('1')));
  assertClose(flat(Q.applyGate('X', ket('1'))), flat(ket('0')));
});

test('Y|0⟩ = i|1⟩ and Y|1⟩ = −i|0⟩', () => {
  assertClose(flat(Q.applyGate('Y', ket('0'))), [0, 0, 0, 1]);
  assertClose(flat(Q.applyGate('Y', ket('1'))), [0, -1, 0, 0]);
});

test('Z leaves |0⟩ alone and flips the sign of |1⟩', () => {
  assertClose(flat(Q.applyGate('Z', ket('0'))), flat(ket('0')));
  assertClose(flat(Q.applyGate('Z', ket('1'))), [0, 0, -1, 0]);
});

test('Z|+⟩ = |−⟩', () => {
  assertClose(flat(Q.applyGate('Z', ket('+'))), flat(ket('-')));
});

test('H|0⟩ = |+⟩ and H|1⟩ = |−⟩', () => {
  assertClose(flat(Q.applyGate('H', ket('0'))), flat(ket('+')));
  assertClose(flat(Q.applyGate('H', ket('1'))), flat(ket('-')));
});

// ---------- Algebraic identities ----------

test('every gate is unitary (U†U = I)', () => {
  for (const key of GATE_KEYS) {
    const m = Q.GATES[key].matrix;
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        // (U†U)_ij = Σ_k conj(U_ki) U_kj
        const entry = Q.add(Q.mul(Q.conj(m[0][i]), m[0][j]), Q.mul(Q.conj(m[1][i]), m[1][j]));
        assertClose([entry.re, entry.im], [i === j ? 1 : 0, 0], 1e-12, `${key}:`);
      }
    }
  }
});

test('every gate is its own inverse (G·G = I)', () => {
  for (const key of GATE_KEYS) {
    for (const s of SAMPLE_STATES) {
      assertClose(flat(Q.applyGate(key, Q.applyGate(key, s))), flat(s), 1e-12, `${key}:`);
    }
  }
});

test('HXH = Z and HZH = X', () => {
  const hxh = (s) => Q.applyGate('H', Q.applyGate('X', Q.applyGate('H', s)));
  const hzh = (s) => Q.applyGate('H', Q.applyGate('Z', Q.applyGate('H', s)));
  for (const s of SAMPLE_STATES) {
    assertClose(flat(hxh(s)), flat(Q.applyGate('Z', s)), 1e-12);
    assertClose(flat(hzh(s)), flat(Q.applyGate('X', s)), 1e-12);
  }
});

test('gates preserve the norm', () => {
  for (const key of GATE_KEYS) {
    for (const s of SAMPLE_STATES) {
      const { p0, p1 } = Q.probabilities(Q.applyGate(key, s));
      assertClose(p0 + p1, 1, 1e-12, `${key}:`);
    }
  }
});

// ---------- Bloch sphere geometry ----------

test('the six cardinal states sit on the ±x, ±y, ±z axes', () => {
  const expected = {
    '0': [0, 0, 1],
    '1': [0, 0, -1],
    '+': [1, 0, 0],
    '-': [-1, 0, 0],
    '+i': [0, 1, 0],
    '-i': [0, -1, 0],
  };
  for (const [key, v] of Object.entries(expected)) {
    assertClose(Q.blochVector(ket(key)), v, 1e-12, `${key}:`);
  }
});

test('stateFromAngles gives the Bloch vector (sinθ cosφ, sinθ sinφ, cosθ)', () => {
  for (const [theta, phi] of [[0.3, 0.2], [1.2, 2.5], [2.8, 5.1]]) {
    const v = Q.blochVector(Q.stateFromAngles(theta, phi));
    const expected = [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
    assertClose(v, expected, 1e-12);
  }
});

test('anglesFromState inverts stateFromAngles', () => {
  for (const [theta, phi] of [[0.3, 0.2], [1.2, 2.5], [2.8, 5.1]]) {
    const a = Q.anglesFromState(Q.stateFromAngles(theta, phi));
    assertClose([a.theta, a.phi], [theta, phi], 1e-9);
  }
});

test('rotateVector follows the right-hand rule', () => {
  assertClose(Q.rotateVector([1, 0, 0], [0, 0, 1], PI / 2), [0, 1, 0], 1e-12);
  assertClose(Q.rotateVector([0, 1, 0], [1, 0, 0], PI / 2), [0, 0, 1], 1e-12);
});

// The renderer animates each gate as a rotation about `axis` by `angle`.
// This checks that the animation ends exactly where the matrix sends the state.
test('each gate is a π rotation of the Bloch sphere about its axis', () => {
  for (const key of GATE_KEYS) {
    const { axis, angle } = Q.GATES[key];
    assertClose(Math.hypot(...axis), 1, 1e-12, `${key} axis is not a unit vector:`);
    for (const s of SAMPLE_STATES) {
      const rotated = Q.rotateVector(Q.blochVector(s), axis, angle);
      assertClose(rotated, Q.blochVector(Q.applyGate(key, s)), 1e-12, `${key}:`);
    }
  }
});

test('the reverse rotation (used for undo) also lands on the right state', () => {
  for (const key of GATE_KEYS) {
    const { axis, angle } = Q.GATES[key];
    for (const s of SAMPLE_STATES) {
      const rotated = Q.rotateVector(Q.blochVector(s), axis, -angle);
      assertClose(rotated, Q.blochVector(Q.applyGate(key, s)), 1e-12, `${key}:`);
    }
  }
});

// ---------- Global phase ----------

test('Y|0⟩ is |1⟩ up to a global phase of π/2', () => {
  const s = Q.applyGate('Y', ket('0'));
  assertEqual(Q.matchPreset(s), '1');
  assertClose(Q.globalPhase(s), PI / 2, 1e-12);
});

test('global phase is exactly 0 for states built from angles, despite rounding', () => {
  for (const key of GATE_KEYS) {
    const s = Q.applyGate(key, Q.applyGate(key, Q.stateFromAngles(1.1, 2.3)));
    assertEqual(Q.globalPhase(s), 0, `${key}${key}:`);
  }
});

test('states differing by a global phase share a Bloch vector', () => {
  const s = Q.stateFromAngles(1, 2);
  const shifted = s.map((z) => Q.mul(Q.complex(Math.cos(1.3), Math.sin(1.3)), z));
  assertClose(Q.blochVector(shifted), Q.blochVector(s), 1e-12);
});

// ---------- Formatting ----------

test('formatComplex writes common values exactly', () => {
  assertEqual(Q.formatComplex(Q.complex(R)), '1/√2');
  assertEqual(Q.formatComplex(Q.complex(-R)), '−1/√2');
  assertEqual(Q.formatComplex(Q.complex(0, 1)), 'i');
  assertEqual(Q.formatComplex(Q.complex(0, -R)), '−i/√2');
  assertEqual(Q.formatComplex(Q.complex(0.5, -0.25)), '1/2 − 0.250i');
  assertEqual(Q.formatComplex(Q.complex(1e-17, -1e-17)), '0');
});

test('formatKet writes states in Dirac notation', () => {
  const ts = ' ';
  assertEqual(Q.formatKet(ket('0')), '|0⟩');
  assertEqual(Q.formatKet(ket('-')), `1/√2${ts}|0⟩ − 1/√2${ts}|1⟩`);
  assertEqual(Q.formatKet(Q.applyGate('Y', ket('0'))), `i${ts}|1⟩`);
  assertEqual(Q.formatKet(Q.applyGate('Y', ket('1'))), `−i${ts}|0⟩`);
  assertEqual(Q.formatKet(ket('-i')), `1/√2${ts}|0⟩ − i/√2${ts}|1⟩`);
});

test('formatAngle names multiples of π/12', () => {
  assertEqual(Q.formatAngle(PI / 2), 'π/2 (90.0°)');
  assertEqual(Q.formatAngle(0), '0 (0.0°)');
  assertEqual(Q.formatAngle(PI), 'π (180.0°)');
  assertEqual(Q.formatAngle(PI / 3), 'π/3 (60.0°)');
  assertEqual(Q.formatAngle((3 * PI) / 2), '3π/2 (270.0°)');
  assertEqual(Q.formatAngle((5 * PI) / 6), '5π/6 (150.0°)');
  assertEqual(Q.formatAngle(1), '57.3°');
});

test('unknown gates throw', () => {
  let threw = false;
  try {
    Q.applyGate('Q', ket('0'));
  } catch {
    threw = true;
  }
  assert(threw, 'expected an error');
});

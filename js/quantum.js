/**
 * quantum.js — single-qubit state math, with no dependencies.
 *
 * A pure state is |ψ⟩ = α|0⟩ + β|1⟩, stored as [α, β] with complex entries.
 * Its Bloch vector is r = (⟨σx⟩, ⟨σy⟩, ⟨σz⟩).
 *
 * This module has no DOM or three.js code, so it runs in the browser and in Node.
 */

// ---------------------------------------------------------------------------
// Complex numbers: { re, im }
// ---------------------------------------------------------------------------

export const complex = (re, im = 0) => ({ re, im });
export const add = (a, b) => complex(a.re + b.re, a.im + b.im);
export const mul = (a, b) => complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const conj = (a) => complex(a.re, -a.im);
export const abs2 = (a) => a.re * a.re + a.im * a.im;

const R = Math.SQRT1_2; // 1/√2

// ---------------------------------------------------------------------------
// Gates
// ---------------------------------------------------------------------------

/**
 * Every single-qubit unitary is, up to a global phase, a rotation of the Bloch sphere.
 * H, X, Y and Z are all rotations by π:
 *   X = i·Rx(π)   Y = i·Ry(π)   Z = i·Rz(π)   H = i·Rn(π) with n = (x̂ + ẑ)/√2
 * `axis` and `angle` describe that rotation, and the renderer uses them to animate the gate.
 */
export const GATES = {
  H: {
    symbol: 'H',
    name: 'Hadamard',
    matrix: [
      [complex(R), complex(R)],
      [complex(R), complex(-R)],
    ],
    matrixLabel: [['1/√2', '1/√2'], ['1/√2', '−1/√2']],
    axis: [R, 0, R],
    axisLabel: '(x̂ + ẑ)/√2',
    angle: Math.PI,
    summary: 'Swaps the Z and X bases: |0⟩ ↔ |+⟩, |1⟩ ↔ |−⟩.',
  },
  X: {
    symbol: 'X',
    name: 'Pauli-X (NOT)',
    matrix: [
      [complex(0), complex(1)],
      [complex(1), complex(0)],
    ],
    matrixLabel: [['0', '1'], ['1', '0']],
    axis: [1, 0, 0],
    axisLabel: 'x̂',
    angle: Math.PI,
    summary: 'The quantum NOT gate. Flips |0⟩ ↔ |1⟩.',
  },
  Y: {
    symbol: 'Y',
    name: 'Pauli-Y',
    matrix: [
      [complex(0), complex(0, -1)],
      [complex(0, 1), complex(0)],
    ],
    matrixLabel: [['0', '−i'], ['i', '0']],
    axis: [0, 1, 0],
    axisLabel: 'ŷ',
    angle: Math.PI,
    summary: 'Flips the bit and adds a phase: |0⟩ → i|1⟩, |1⟩ → −i|0⟩.',
  },
  Z: {
    symbol: 'Z',
    name: 'Pauli-Z (phase flip)',
    matrix: [
      [complex(1), complex(0)],
      [complex(0), complex(-1)],
    ],
    matrixLabel: [['1', '0'], ['0', '−1']],
    axis: [0, 0, 1],
    axisLabel: 'ẑ',
    angle: Math.PI,
    summary: 'Flips the relative phase: |+⟩ ↔ |−⟩. Leaves |0⟩ and |1⟩ unchanged.',
  },
};

/** Apply a 2×2 complex matrix to a state [α, β]. */
export function applyMatrix(m, [a, b]) {
  return [
    add(mul(m[0][0], a), mul(m[0][1], b)),
    add(mul(m[1][0], a), mul(m[1][1], b)),
  ];
}

export function applyGate(gateKey, state) {
  const gate = GATES[gateKey];
  if (!gate) throw new Error(`Unknown gate: ${gateKey}`);
  return applyMatrix(gate.matrix, state);
}

// ---------------------------------------------------------------------------
// States
// ---------------------------------------------------------------------------

export function normalize([a, b]) {
  const n = Math.sqrt(abs2(a) + abs2(b));
  if (n === 0) throw new Error('Cannot normalize the zero vector');
  return [complex(a.re / n, a.im / n), complex(b.re / n, b.im / n)];
}

/** |ψ⟩ = cos(θ/2)|0⟩ + e^{iφ} sin(θ/2)|1⟩ */
export function stateFromAngles(theta, phi) {
  const s = Math.sin(theta / 2);
  return [complex(Math.cos(theta / 2)), complex(s * Math.cos(phi), s * Math.sin(phi))];
}

/** Bloch vector (x, y, z) = (2 Re(α*β), 2 Im(α*β), |α|² − |β|²). */
export function blochVector([a, b]) {
  const ab = mul(conj(a), b);
  return [2 * ab.re, 2 * ab.im, abs2(a) - abs2(b)];
}

/** Polar angle θ ∈ [0, π] and azimuth φ ∈ [0, 2π). φ is set to 0 at the poles, where it is undefined. */
export function anglesFromState(state) {
  const [x, y, z] = blochVector(state);
  const theta = Math.acos(Math.min(1, Math.max(-1, z)));
  let phi = Math.hypot(x, y) < 1e-9 ? 0 : Math.atan2(y, x);
  if (phi < 0) phi += 2 * Math.PI;
  if (phi > 2 * Math.PI - 1e-9) phi = 0;
  return { theta, phi };
}

export function probabilities([a, b]) {
  return { p0: abs2(a), p1: abs2(b) };
}

/**
 * Global phase γ ∈ [0, 2π) such that |ψ⟩ = e^{iγ}(cos(θ/2)|0⟩ + e^{iφ} sin(θ/2)|1⟩).
 * It has no physical effect, which is why the Bloch sphere cannot show it.
 */
export function globalPhase([a, b]) {
  const ref = abs2(a) > 1e-12 ? a : b;
  let g = Math.atan2(ref.im, ref.re);
  if (g < 0) g += 2 * Math.PI;
  if (g < 1e-9 || g > 2 * Math.PI - 1e-9) g = 0; // snap floating-point noise
  return g;
}

/** The six cardinal states, which sit on the ±x, ±y, ±z axes. */
export const PRESETS = {
  '0': { label: '|0⟩', state: [complex(1), complex(0)] },
  '1': { label: '|1⟩', state: [complex(0), complex(1)] },
  '+': { label: '|+⟩', state: [complex(R), complex(R)] },
  '-': { label: '|−⟩', state: [complex(R), complex(-R)] },
  '+i': { label: '|+i⟩', state: [complex(R), complex(0, R)] },
  '-i': { label: '|−i⟩', state: [complex(R), complex(0, -R)] },
};

/** Return the cardinal state this state equals up to global phase, or null. */
export function matchPreset(state, tol = 1e-6) {
  const v = blochVector(state);
  for (const [key, preset] of Object.entries(PRESETS)) {
    const p = blochVector(preset.state);
    if (Math.hypot(v[0] - p[0], v[1] - p[1], v[2] - p[2]) < tol) return key;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 3D geometry
// ---------------------------------------------------------------------------

/** Rotate vector v about a unit axis by angle (right-hand rule), using Rodrigues' formula. */
export function rotateVector(v, axis, angle) {
  const [kx, ky, kz] = axis;
  const [vx, vy, vz] = v;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = kx * vx + ky * vy + kz * vz;
  const cross = [ky * vz - kz * vy, kz * vx - kx * vz, kx * vy - ky * vx];
  return [
    vx * c + cross[0] * s + kx * dot * (1 - c),
    vy * c + cross[1] * s + ky * dot * (1 - c),
    vz * c + cross[2] * s + kz * dot * (1 - c),
  ];
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const EPS = 1e-6;
const near = (a, b) => Math.abs(a - b) < EPS;

/** Format a real number, writing common values exactly (1/√2, 1/2, √3/2). */
export function formatReal(x, digits = 3) {
  if (near(x, 0)) return '0';
  const sign = x < 0 ? '−' : '';
  const ax = Math.abs(x);
  if (near(ax, 1)) return `${sign}1`;
  if (near(ax, R)) return `${sign}1/√2`;
  if (near(ax, 0.5)) return `${sign}1/2`;
  if (near(ax, Math.sqrt(3) / 2)) return `${sign}√3/2`;
  return sign + ax.toFixed(digits);
}

/** Format |im|·i, e.g. "i", "i/√2", "0.612i". */
function formatImaginary(absIm, digits) {
  const s = formatReal(absIm, digits);
  if (s === '1') return 'i';
  if (s.startsWith('1/')) return `i${s.slice(1)}`; // "i/√2", "i/2"
  if (s.includes('√')) return `i·${s}`;
  return `${s}i`;
}

/** Format a complex number, e.g. "1/√2", "−i/√2", "0.354 + 0.612i". */
export function formatComplex(z, digits = 3) {
  const re = near(z.re, 0) ? 0 : z.re;
  const im = near(z.im, 0) ? 0 : z.im;
  if (im === 0) return formatReal(re, digits);
  const imPart = formatImaginary(Math.abs(im), digits);
  if (re === 0) return (im < 0 ? '−' : '') + imPart;
  return `${formatReal(re, digits)} ${im < 0 ? '−' : '+'} ${imPart}`;
}

/** Format a state in Dirac notation, e.g. "1/√2 |0⟩ − i/√2 |1⟩". */
export function formatKet([a, b], digits = 3) {
  const terms = [];
  for (const [amp, ket] of [[a, '|0⟩'], [b, '|1⟩']]) {
    if (abs2(amp) < EPS * EPS) continue;
    let coef = formatComplex(amp, digits);
    let negative = false;
    if (coef.includes(' ')) coef = `(${coef})`; // a + bi
    else if (coef.startsWith('−')) {
      negative = true;
      coef = coef.slice(1);
    }
    terms.push({ negative, text: coef === '1' ? ket : `${coef} ${ket}` });
  }
  return terms
    .map(({ negative, text }, i) => (i === 0 ? (negative ? '−' : '') + text : `${negative ? ' − ' : ' + '}${text}`))
    .join('');
}

/** Format an angle in radians as a fraction of π when it is a multiple of π/12 (e.g. "π/3 (60.0°)"), else in degrees. */
export function formatAngle(rad) {
  const deg = `${((rad * 180) / Math.PI).toFixed(1)}°`;
  const twelfths = rad / (Math.PI / 12);
  if (!near(twelfths, Math.round(twelfths))) return deg;
  const n = Math.round(twelfths);
  if (n === 0) return `0 (${deg})`;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const g = gcd(Math.abs(n), 12);
  const num = n / g;
  const den = 12 / g;
  const frac = `${num === 1 ? '' : num}π${den === 1 ? '' : `/${den}`}`;
  return `${frac} (${deg})`;
}

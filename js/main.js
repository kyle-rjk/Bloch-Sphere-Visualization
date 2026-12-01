/**
 * main.js — app state and UI wiring.
 *
 * The circuit is an initial state plus a list of gates. The current state is always
 * the result of applying those gates to the initial state.
 */
import { BlochSphere } from './bloch-sphere.js';
import * as Q from './quantum.js';

// Each gate's color matches the axis it rotates about: X→red, Y→green, Z→blue,
// and H (about (x+z)/√2) → purple, halfway between red and blue.
const GATE_COLORS = { H: 0xc084fc, X: 0xff6b6b, Y: 0x4ade80, Z: 0x60a5fa };
const cssColor = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DURATION = reducedMotion ? 120 : 800;

const $ = (id) => document.getElementById(id);

const app = {
  initial: { key: '0', label: '|0⟩', state: Q.PRESETS['0'].state },
  history: [], // gate keys, in order
  state: Q.PRESETS['0'].state,
  infoGate: 'H', // gate shown in the info box
  queue: [],
  busy: false,
  epoch: 0, // bumped when the circuit is reset, so stale animations don't write state
};

const sphere = new BlochSphere($('sphere'));
sphere.setVector(Q.blochVector(app.state));

// ---------------------------------------------------------------------------
// Actions. Gates queue up so rapid clicks play one after another.
// ---------------------------------------------------------------------------

function enqueue(action) {
  app.queue.push(action);
  pump();
}

async function pump() {
  if (app.busy) return;
  app.busy = true;
  while (app.queue.length) await app.queue.shift()();
  app.busy = false;
}

const replay = () => app.history.reduce((s, key) => Q.applyGate(key, s), app.initial.state);

function applyGate(key) {
  flashButton(key);
  showGateInfo(key);
  enqueue(async () => {
    const epoch = app.epoch;
    const gate = Q.GATES[key];
    const from = Q.blochVector(app.state);
    app.history.push(key);
    renderCircuit();
    await sphere.rotate(from, gate.axis, gate.angle, { color: GATE_COLORS[key], duration: DURATION });
    if (epoch !== app.epoch) return;
    app.state = replay();
    sphere.setVector(Q.blochVector(app.state));
    renderState();
  });
}

function undo() {
  enqueue(async () => {
    if (!app.history.length) return;
    const epoch = app.epoch;
    // H, X, Y and Z are their own inverses, so undo plays the same rotation backwards.
    const key = app.history.pop();
    const gate = Q.GATES[key];
    const from = Q.blochVector(app.state);
    renderCircuit();
    await sphere.rotate(from, gate.axis, -gate.angle, { color: GATE_COLORS[key], duration: DURATION });
    if (epoch !== app.epoch) return;
    app.state = replay();
    sphere.setVector(Q.blochVector(app.state));
    renderState();
  });
}

function setInitialState(state, { key = Q.matchPreset(state), label, fromSlider = false } = {}) {
  app.epoch++;
  app.queue.length = 0;
  sphere.cancelAnimation();
  sphere.clearTrails();
  app.initial = { key, label: label ?? (key ? Q.PRESETS[key].label : '|ψ₀⟩'), state };
  app.history = [];
  app.state = state;
  sphere.setVector(Q.blochVector(state));
  renderAll({ syncSliders: !fromSlider });
}

const resetCircuit = () => setInitialState(app.initial.state, { key: app.initial.key, label: app.initial.label });

// ---------------------------------------------------------------------------
// Shareable links. The circuit lives in the URL hash, e.g. #init=0&gates=HZH
// or #init=60,45&gates=XY (θ and φ in degrees).
// ---------------------------------------------------------------------------

function writeHash() {
  const params = new URLSearchParams();
  if (app.initial.key !== '0') {
    if (app.initial.key) {
      params.set('init', app.initial.key);
    } else {
      const { theta, phi } = Q.anglesFromState(app.initial.state);
      params.set('init', [theta, phi].map((r) => Math.round((r * 180) / Math.PI)).join(','));
    }
  }
  if (app.history.length) params.set('gates', app.history.join(''));
  const hash = params.toString();
  window.history.replaceState(null, '', hash ? `#${hash}` : window.location.pathname + window.location.search);
}

function readHash() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const init = (params.get('init') ?? '0').replace(/ /g, '+'); // a literal "+" decodes as a space
  let state = Q.PRESETS[init]?.state;
  if (!state) {
    const [t, p] = init.split(',').map(Number);
    if (Number.isFinite(t) && Number.isFinite(p)) state = Q.stateFromAngles((t * Math.PI) / 180, (p * Math.PI) / 180);
  }
  const gates = [...(params.get('gates') ?? '').toUpperCase()].filter((g) => g in Q.GATES);
  return { state: state ?? Q.PRESETS['0'].state, gates };
}

function loadFromHash() {
  const { state, gates } = readHash();
  setInitialState(state);
  // Draw the loaded circuit's trails straight away instead of animating each gate.
  for (const key of gates) {
    const gate = Q.GATES[key];
    sphere.rotate(Q.blochVector(app.state), gate.axis, gate.angle, { color: GATE_COLORS[key] });
    sphere.cancelAnimation();
    app.history.push(key);
    app.state = replay();
  }
  sphere.setVector(Q.blochVector(app.state));
  if (gates.length) showGateInfo(gates.at(-1));
  renderAll();
}

async function copyLink() {
  const btn = $('copy-link');
  try {
    await navigator.clipboard.writeText(window.location.href);
    btn.textContent = 'Copied!';
  } catch {
    btn.textContent = 'Copy failed';
  }
  setTimeout(() => (btn.textContent = 'Copy link'), 1500);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderState() {
  const s = app.state;
  $('ket').textContent = Q.formatKet(s);

  const match = Q.matchPreset(s);
  const gamma = Q.globalPhase(s);
  const notes = [];
  if (match && Q.formatKet(s) !== Q.formatKet(Q.PRESETS[match].state)) {
    notes.push(`Same point on the sphere as ${Q.PRESETS[match].label}: they differ only by a global phase.`);
  } else if (match) {
    notes.push(`The ${Q.PRESETS[match].label} state.`);
  } else if (gamma !== 0) {
    notes.push('Includes a global phase, which the sphere does not show.');
  }
  $('ket-note').textContent = notes.join(' ');

  const { theta, phi } = Q.anglesFromState(s);
  const [x, y, z] = Q.blochVector(s);
  const fmt = (v) => (Math.abs(v) < 5e-4 ? 0 : v).toFixed(3);
  $('theta').textContent = Q.formatAngle(theta);
  $('phi').textContent = Math.abs(Math.sin(theta)) < 1e-9 ? 'undefined at the pole' : Q.formatAngle(phi);
  $('vector').textContent = `(${fmt(x)}, ${fmt(y)}, ${fmt(z)})`;
  // formatAngle gives "π/2 (90.0°)" or "37.2°"; the exponent only needs the first part.
  $('gphase').innerHTML = gamma === 0 ? 'none' : `e<sup>i·${Q.formatAngle(gamma).split(' ')[0]}</sup>`;

  const { p0, p1 } = Q.probabilities(s);
  $('p0').textContent = `${(p0 * 100).toFixed(1)}%`;
  $('p1').textContent = `${(p1 * 100).toFixed(1)}%`;
  $('p0-bar').style.width = `${p0 * 100}%`;
  $('p1-bar').style.width = `${p1 * 100}%`;
}

function renderCircuit() {
  const el = $('circuit');
  el.replaceChildren();

  const start = document.createElement('span');
  start.className = 'wire-start';
  start.textContent = app.initial.label;
  el.append(start);

  const wire = document.createElement('div');
  wire.className = 'wire';
  app.history.forEach((key, i) => {
    const g = document.createElement('span');
    g.className = 'wire-gate';
    if (i === app.history.length - 1) g.classList.add('latest');
    g.style.setProperty('--gate-color', cssColor(GATE_COLORS[key]));
    g.textContent = key;
    wire.append(g);
  });
  if (!app.history.length) {
    const empty = document.createElement('span');
    empty.className = 'wire-empty';
    empty.textContent = 'Apply a gate to build a circuit';
    wire.append(empty);
  }
  el.append(wire);
  el.scrollLeft = el.scrollWidth;

  $('undo').disabled = app.history.length === 0;
  writeHash();
}

function renderPresets({ syncSliders = true } = {}) {
  document.querySelectorAll('.preset').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === app.initial.key);
  });
  if (!syncSliders) {
    // The user is dragging: echo the slider values and leave them alone. (Reading φ back from
    // the state would snap it to 0 at the poles, where φ is undefined.)
    $('theta-out').textContent = `${$('theta-slider').value}°`;
    $('phi-out').textContent = `${$('phi-slider').value}°`;
    return;
  }
  const { theta, phi } = Q.anglesFromState(app.initial.state);
  const td = Math.round((theta * 180) / Math.PI);
  const pd = Math.round((phi * 180) / Math.PI) % 360;
  $('theta-slider').value = td;
  $('phi-slider').value = pd;
  $('theta-out').textContent = `${td}°`;
  $('phi-out').textContent = `${pd}°`;
}

function showGateInfo(key) {
  app.infoGate = key;
  const g = Q.GATES[key];
  const color = cssColor(GATE_COLORS[key]);
  const cells = g.matrixLabel.flat().map((c) => `<span>${c}</span>`).join('');
  $('gate-info').innerHTML = `
    <div class="info-head" style="--gate-color:${color}">
      <span class="info-symbol">${g.symbol}</span>
      <span class="info-name">${g.name}</span>
    </div>
    <div class="info-body">
      <div class="matrix" aria-label="Matrix of ${g.name}">${cells}</div>
      <div class="info-text">
        <p>${g.summary}</p>
        <p class="rotation">Bloch sphere: rotate <strong>π</strong> about <strong style="color:${color}">${g.axisLabel}</strong></p>
      </div>
    </div>`;
}

function flashButton(key) {
  const btn = document.querySelector(`.gate[data-gate="${key}"]`);
  btn.classList.remove('flash');
  void btn.offsetWidth; // restart the CSS animation
  btn.classList.add('flash');
}

function renderAll(options) {
  renderState();
  renderCircuit();
  renderPresets(options);
}

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------

document.querySelectorAll('.gate').forEach((btn) => {
  const key = btn.dataset.gate;
  btn.style.setProperty('--gate-color', cssColor(GATE_COLORS[key]));
  btn.addEventListener('click', () => applyGate(key));
  btn.addEventListener('mouseenter', () => showGateInfo(key));
  btn.addEventListener('focus', () => showGateInfo(key));
});

const presetsEl = $('presets');
for (const [key, preset] of Object.entries(Q.PRESETS)) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'preset';
  btn.dataset.preset = key;
  btn.textContent = preset.label;
  btn.addEventListener('click', () => setInitialState(preset.state, { key }));
  presetsEl.append(btn);
}

function onSlider() {
  const theta = (Number($('theta-slider').value) * Math.PI) / 180;
  const phi = (Number($('phi-slider').value) * Math.PI) / 180;
  setInitialState(Q.stateFromAngles(theta, phi), { fromSlider: true });
}
$('theta-slider').addEventListener('input', onSlider);
$('phi-slider').addEventListener('input', onSlider);

$('undo').addEventListener('click', undo);
$('reset').addEventListener('click', resetCircuit);
$('reset-view').addEventListener('click', () => sphere.resetView());
$('copy-link').addEventListener('click', copyLink);
window.addEventListener('hashchange', loadFromHash);

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
  const k = e.key.toUpperCase();
  if (k in Q.GATES) {
    e.preventDefault();
    applyGate(k);
  } else if (e.key === 'Backspace' || k === 'U') {
    e.preventDefault();
    undo();
  } else if (k === 'R') {
    resetCircuit();
  }
});

showGateInfo(app.infoGate);
loadFromHash();

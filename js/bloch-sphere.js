/**
 * bloch-sphere.js — the three.js scene: sphere, axes, state arrow and gate animations.
 *
 * Coordinates: Bloch vectors use the physics convention, with z up (|0⟩ at the north pole),
 * x toward the viewer and y to the right. three.js uses y up, so we map
 * Bloch (x, y, z) → three.js (y, z, x). That is a cyclic permutation, so handedness is kept
 * and right-hand-rule rotations still look right.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { rotateVector } from './quantum.js';

const toThree = ([x, y, z]) => new THREE.Vector3(y, z, x);

const COLORS = {
  x: 0xff6b6b,
  y: 0x4ade80,
  z: 0x60a5fa,
  state: 0xffb547,
  sphere: 0x7c9cff,
  grid: 0x8090b8,
};

const DEFAULT_VIEW_DIR = toThree([0.85, 0.55, 0.42]).normalize(); // slightly above, x toward the viewer's lower left
const FIT_RADIUS = 1.65; // radius (sphere + labels) to keep in frame
const MAX_TRAILS = 6;
const TRAIL_RADIUS = 0.011;
const TRAIL_SIDES = 8;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export class BlochSphere {
  /** @param {HTMLElement} container */
  constructor(container) {
    this.container = container;
    this.vector = [0, 0, 1];
    this.trails = [];
    this.animation = null;
    this.axisFade = null;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    this.labelRenderer.domElement.className = 'label-layer';
    container.appendChild(this.labelRenderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.5;
    this.controls.maxDistance = 14;

    this.#addLights();
    this.#buildSphere();
    this.#buildAxes();
    this.#buildStateArrow();
    this.#buildRotationAxis();

    this.#resize();
    this.resetView();
    new ResizeObserver(() => this.#resize()).observe(container);

    this.setVector(this.vector);
    this.renderer.setAnimationLoop((time) => this.#tick(time));
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  /** Point the state arrow at a Bloch vector immediately. */
  setVector(v) {
    this.vector = v;
    const dir = toThree(v);
    const len = dir.length();
    if (len < 1e-9) return;
    this.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().divideScalar(len));

    // Dashed guides: tip → equatorial plane, and origin → projected point. They show θ and φ.
    const foot = toThree([v[0], v[1], 0]);
    this.#setLine(this.dropLine, [dir, foot]);
    this.#setLine(this.footLine, [new THREE.Vector3(), foot]);
  }

  /**
   * Animate the arrow rotating about `axis` (a unit Bloch vector) by `angle`, leaving a trail.
   * Resolves when the animation ends or is cancelled.
   */
  rotate(from, axis, angle, { color = 0xffffff, duration = 750 } = {}) {
    this.cancelAnimation();

    // The trail is a thin tube along the arc the tip will trace. It is revealed step by step
    // as the animation runs. (WebGL draws plain lines 1px wide, which is too faint.)
    const steps = 96;
    const points = [];
    for (let i = 0; i <= steps; i++) points.push(toThree(rotateVector(from, axis, (angle * i) / steps)));
    let geometry = null;
    // If the state lies on the rotation axis (e.g. Z on |0⟩) it doesn't move, so there is no trail.
    if (points[0].distanceTo(points[steps / 2]) > 1e-4) {
      geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), steps, TRAIL_RADIUS, TRAIL_SIDES, false);
      geometry.setDrawRange(0, 0);
      const trail = new THREE.Mesh(
        geometry,
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthWrite: false }),
      );
      this.scene.add(trail);
      this.trails.push(trail);
      while (this.trails.length > MAX_TRAILS) this.#disposeObject(this.trails.shift());
      this.trails.forEach((t, i) => {
        t.material.opacity = 0.2 + (0.8 * (i + 1)) / this.trails.length;
      });
    }

    this.#showRotationAxis(axis, color);

    return new Promise((resolve) => {
      this.animation = { from, axis, angle, duration, steps, geometry, start: null, resolve };
    });
  }

  /** Stop any running animation and resolve its promise. */
  cancelAnimation() {
    if (!this.animation) return;
    const { resolve, geometry } = this.animation;
    geometry?.setDrawRange(0, Infinity);
    this.animation = null;
    this.axisFade = { start: performance.now() };
    resolve();
  }

  clearTrails() {
    this.trails.forEach((t) => this.#disposeObject(t));
    this.trails = [];
    this.axisLine.visible = false;
  }

  resetView() {
    const distance = this.#fitDistance();
    this.camera.position.copy(DEFAULT_VIEW_DIR).multiplyScalar(distance);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  // -------------------------------------------------------------------------
  // Scene construction
  // -------------------------------------------------------------------------

  #addLights() {
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(3, 4, 5);
    this.scene.add(key);
  }

  #buildSphere() {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 48),
      new THREE.MeshPhongMaterial({
        color: COLORS.sphere,
        transparent: true,
        opacity: 0.1,
        shininess: 80,
        depthWrite: false,
      }),
    );
    this.scene.add(shell);

    const faint = new THREE.LineBasicMaterial({ color: COLORS.grid, transparent: true, opacity: 0.16 });
    const strong = new THREE.LineBasicMaterial({ color: COLORS.grid, transparent: true, opacity: 0.5 });

    // Latitude circles every 30°, with the equator emphasised.
    for (let deg = 30; deg < 180; deg += 30) {
      const t = (deg * Math.PI) / 180;
      const pts = circle(128, (a) => [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)]);
      this.scene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), deg === 90 ? strong : faint));
    }
    // Meridians (great circles through the poles) every 30°, with the xz and yz planes emphasised.
    for (let deg = 0; deg < 180; deg += 30) {
      const p = (deg * Math.PI) / 180;
      const pts = circle(128, (a) => [Math.sin(a) * Math.cos(p), Math.sin(a) * Math.sin(p), Math.cos(a)]);
      this.scene.add(
        new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), deg % 90 === 0 ? strong : faint),
      );
    }
  }

  #buildAxes() {
    const axes = [
      { dir: [1, 0, 0], color: COLORS.x, name: 'x', pos: '|+⟩', neg: '|−⟩' },
      { dir: [0, 1, 0], color: COLORS.y, name: 'y', pos: '|+i⟩', neg: '|−i⟩' },
      { dir: [0, 0, 1], color: COLORS.z, name: 'z', pos: '|0⟩', neg: '|1⟩' },
    ];
    for (const { dir, color, name, pos, neg } of axes) {
      const end = (s) => toThree(dir.map((c) => c * s));
      const positive = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const negative = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.35 });
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), end(1.22)]), positive));
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), end(-1.22)]), negative));

      this.scene.add(this.#label(`<span class="ket">${pos}</span><span class="axis-name">${name}</span>`, end(1.4), color));
      this.scene.add(this.#label(`<span class="ket">${neg}</span>`, end(-1.36), color, true));

      // Small dots where the axes pierce the sphere, marking the six cardinal states.
      for (const s of [1, -1]) {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 16, 12),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: s > 0 ? 1 : 0.5 }),
        );
        dot.position.copy(end(s));
        this.scene.add(dot);
      }
    }
    const origin = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    this.scene.add(origin);
  }

  #buildStateArrow() {
    const material = new THREE.MeshStandardMaterial({
      color: COLORS.state,
      emissive: COLORS.state,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.1,
    });
    const headLength = 0.13;
    const shaftLength = 1 - headLength;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, shaftLength, 20), material);
    shaft.position.y = shaftLength / 2;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.055, headLength, 28), material);
    head.position.y = shaftLength + headLength / 2;

    this.arrow = new THREE.Group();
    this.arrow.add(shaft, head);
    const psi = this.#label('<span class="ket">|ψ⟩</span>', new THREE.Vector3(0, 1.17, 0), COLORS.state);
    psi.element.classList.add('psi-label');
    this.arrow.add(psi);
    this.scene.add(this.arrow);

    const dashed = () =>
      new THREE.LineDashedMaterial({ color: COLORS.state, dashSize: 0.05, gapSize: 0.04, transparent: true, opacity: 0.6 });
    this.dropLine = new THREE.Line(new THREE.BufferGeometry(), dashed());
    this.footLine = new THREE.Line(new THREE.BufferGeometry(), dashed());
    // These lines change every frame, so skip frustum culling (their bounding spheres would go stale).
    this.dropLine.frustumCulled = false;
    this.footLine.frustumCulled = false;
    this.scene.add(this.dropLine, this.footLine);
  }

  #buildRotationAxis() {
    this.axisLine = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.08, gapSize: 0.05, transparent: true, opacity: 0.9 }),
    );
    this.axisLine.visible = false;
    this.axisLine.frustumCulled = false;
    this.scene.add(this.axisLine);
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  #label(html, position, color, muted = false) {
    const el = document.createElement('div');
    el.className = `axis-label${muted ? ' muted' : ''}`;
    el.innerHTML = html;
    el.style.setProperty('--label-color', `#${color.toString(16).padStart(6, '0')}`);
    const obj = new CSS2DObject(el);
    obj.position.copy(position);
    return obj;
  }

  #setLine(line, points) {
    line.geometry.setFromPoints(points);
    line.computeLineDistances();
  }

  #showRotationAxis(axis, color) {
    const n = toThree(axis);
    this.#setLine(this.axisLine, [n.clone().multiplyScalar(-1.3), n.clone().multiplyScalar(1.3)]);
    this.axisLine.material.color.setHex(color);
    this.axisLine.material.opacity = 0.9;
    this.axisLine.visible = true;
    this.axisFade = null;
  }

  #disposeObject(obj) {
    this.scene.remove(obj);
    obj.geometry.dispose();
    obj.material.dispose();
  }

  #fitDistance() {
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const vertical = FIT_RADIUS / Math.sin(halfFov);
    const horizontal = FIT_RADIUS / Math.sin(Math.atan(Math.tan(halfFov) * this.camera.aspect));
    return Math.max(vertical, horizontal);
  }

  #resize() {
    const { clientWidth: w, clientHeight: h } = this.container;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
  }

  #tick(time) {
    const a = this.animation;
    if (a) {
      a.start ??= time;
      const t = Math.min(1, (time - a.start) / a.duration);
      const e = easeInOutCubic(t);
      this.setVector(rotateVector(a.from, a.axis, a.angle * e));
      // TubeGeometry stores 6 indices per side per segment, in path order.
      a.geometry?.setDrawRange(0, Math.ceil(e * a.steps) * TRAIL_SIDES * 6);
      if (t >= 1) {
        this.animation = null;
        this.axisFade = { start: time };
        a.resolve();
      }
    }

    // Keep the rotation axis visible briefly after a gate, then fade it out.
    if (this.axisFade) {
      const elapsed = time - this.axisFade.start;
      const hold = 700;
      const fade = 500;
      if (elapsed > hold + fade) {
        this.axisLine.visible = false;
        this.axisFade = null;
      } else if (elapsed > hold) {
        this.axisLine.material.opacity = 0.9 * (1 - (elapsed - hold) / fade);
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labelRenderer.render(this.scene, this.camera);
  }
}

function circle(segments, fn) {
  const pts = [];
  for (let i = 0; i < segments; i++) pts.push(toThree(fn((i / segments) * Math.PI * 2)));
  return pts;
}

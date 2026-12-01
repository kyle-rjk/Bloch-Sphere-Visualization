# Bloch Sphere Visualizer

An interactive 3D Bloch sphere for exploring single-qubit states. Apply the **H, X, Y and Z** gates and watch the state vector rotate across the sphere.

**[Live demo →](https://kyle-rjk.github.io/Bloch-Sphere-Visualization/)**

![Tests](https://github.com/kyle-rjk/Bloch-Sphere-Visualization/actions/workflows/tests.yml/badge.svg)

![Screenshot of the Bloch sphere visualizer](docs/screenshot.png)

## Features

- **3D Bloch sphere** rendered with three.js. Drag to orbit, scroll to zoom.
- **Animated gates.** Each gate plays as a rotation of the sphere. The rotation axis is drawn while it runs, and the path the state traces stays on the sphere as a colored trail.
- **Live state readout.** Shows the state in Dirac notation (e.g. `1/√2 |0⟩ + 1/√2 |1⟩`), the angles θ and φ, the Bloch vector, the global phase, and the measurement probabilities.
- **Circuit history.** Applied gates appear on a circuit wire, with undo and reset.
- **Any starting state.** Pick one of the six cardinal states (|0⟩, |1⟩, |+⟩, |−⟩, |+i⟩, |−i⟩) or dial in θ and φ with sliders.
- **Shareable links.** The circuit is saved in the URL, so you can link straight to it, e.g. [`#gates=HZH`](https://kyle-rjk.github.io/Bloch-Sphere-Visualization/#gates=HZH).
- **Keyboard shortcuts.** `H` `X` `Y` `Z` apply gates, `Backspace` undoes, `R` resets.
- **Tested.** The quantum math is checked by a test suite that runs in CI and in the browser.

## The physics

Any pure qubit state can be written as

$$|\psi\rangle = \cos\tfrac{\theta}{2}\,|0\rangle + e^{i\varphi}\sin\tfrac{\theta}{2}\,|1\rangle$$

up to a global phase, which has no observable effect. The angles $(\theta, \varphi)$ place the state on the unit sphere, at the Bloch vector

$$\vec r = (\langle\sigma_x\rangle, \langle\sigma_y\rangle, \langle\sigma_z\rangle) = (\sin\theta\cos\varphi,\ \sin\theta\sin\varphi,\ \cos\theta).$$

Every single-qubit gate is a rotation of this sphere (again, up to a global phase). The four gates here are all half turns (rotations by π):

| Gate | Matrix | Bloch sphere rotation | Example |
| :--: | :----: | :-------------------- | :------ |
| **X** | $\begin{pmatrix}0&1\\1&0\end{pmatrix}$ | π about the x-axis | $X\lvert 0\rangle = \lvert 1\rangle$ |
| **Y** | $\begin{pmatrix}0&-i\\i&0\end{pmatrix}$ | π about the y-axis | $Y\lvert 0\rangle = i\lvert 1\rangle$ |
| **Z** | $\begin{pmatrix}1&0\\0&-1\end{pmatrix}$ | π about the z-axis | $Z\lvert +\rangle = \lvert -\rangle$ |
| **H** | $\tfrac{1}{\sqrt2}\begin{pmatrix}1&1\\1&-1\end{pmatrix}$ | π about $(\hat x + \hat z)/\sqrt2$ | $H\lvert 0\rangle = \lvert +\rangle$ |

Some things to try:

- **X vs. Y on |0⟩.** Both land on the south pole, but the readout shows $X|0\rangle = |1\rangle$ while $Y|0\rangle = i|1\rangle$. The extra factor of $i$ is a global phase, so the sphere can't tell them apart.
- **Z on |0⟩.** Nothing moves, because |0⟩ lies on the rotation axis.
- **H Z H.** Starting from |0⟩, this ends at |1⟩, the same as X. This is the identity $HZH = X$.
- **Any gate twice.** All four gates are their own inverses, so applying one twice returns to the start.

## Running locally

The app is static HTML, CSS and JavaScript with no build step. ES modules need to be served over HTTP, so start any static server from the project folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Tests

The math in `js/quantum.js` has no dependencies, so the same test suite runs in two places:

- **Node** (used by CI): `npm test`
- **Browser:** open <http://localhost:8000/tests/> while the server is running.

The tests cover each gate's action on basis states, unitarity, self-inverse gates, the identities HXH = Z and HZH = X, the Bloch vector geometry, and, most importantly, that the rotation each gate is animated with ends exactly where the gate's matrix sends the state.

## Project structure

```
├── index.html            Page layout
├── css/style.css         Styles
├── js/
│   ├── quantum.js        State vectors, gates, Bloch vectors, formatting (no dependencies)
│   ├── bloch-sphere.js   three.js scene: sphere, axes, state arrow, gate animations
│   └── main.js           App state, circuit history, UI wiring
├── tests/
│   ├── quantum.test.js   Test cases
│   ├── harness.js        Minimal test runner shared by Node and the browser
│   ├── run-node.js       Node entry point (npm test)
│   └── index.html        Browser test page
└── .github/workflows/    CI: runs the tests on every push
```

## Deploying to GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages**, set **Source** to *Deploy from a branch*, and pick `main` with the `/ (root)` folder.
3. After a minute the site is live at `https://kyle-rjk.github.io/Bloch-Sphere-Visualization/`.

## Ideas for extending it

- Phase gates S, T and arbitrary rotations $R_x(\theta)$, $R_y(\theta)$, $R_z(\theta)$
- Simulated measurement, with the state collapsing to a pole
- Mixed states (Bloch vectors inside the sphere) and decoherence
- Two qubits, with entanglement shown through each qubit's reduced Bloch vector

## Built with

- [three.js](https://threejs.org/) for 3D rendering
- Plain JavaScript (ES modules), with no framework or build step

## License

[MIT](LICENSE)

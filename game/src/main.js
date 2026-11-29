// main.js — GRAVITY FORGE boot: fixed-timestep loop, toolbar wiring,
// wheel motors, bomb impact triggers, HUD, and the deterministic ?shot=
// screenshot mode (simulates a fixed time, then freezes and sets __ready).
import { World, V } from './physics.js';
import {
  buildShotScene, buildTower, buildBridge, buildCatapult, buildCar,
  buildDominoes, addGround, explode, VIEW_W, VIEW_H, makeRng,
} from './world.js';
import { renderScene, Particles } from './render.js';
import { Synth } from './audio.js';
import { setupInput, applyMouseSpring } from './input.js';
import {
  createChallengeState, startTowerChallenge, startDemolitionChallenge,
  startCatapultChallenge, updateChallenges, resetChallenges,
} from './challenges.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const world = new World(VIEW_W, VIEW_H);
const synth = new Synth();
const challenge = createChallengeState();
const view = {
  mouse: { x: 0, y: 0 }, hover: null, drag: null, spawning: false,
  lastSpawn: null, pendingAnchor: null, shake: 0, particles: new Particles(),
  challenge,
};

const app = {
  canvas, world, synth, view,
  tool: 'drag', paused: false, slow: false,
  setTool(t) {
    app.tool = t;
    view.pendingAnchor = null;
    document.querySelectorAll('button.tool[data-tool]').forEach((b) =>
      b.classList.toggle('active', b.dataset.tool === t));
  },
  togglePause() {
    app.paused = !app.paused;
    document.getElementById('pauseBtn').textContent = app.paused ? '▶ Play' : '⏸ Pause';
    updateModeLabel();
  },
  toggleSlow() {
    app.slow = !app.slow;
    document.getElementById('slowBtn').classList.toggle('active', app.slow);
    updateModeLabel();
  },
  clearWorld() {
    world.bodies = []; world.joints = [];
    addGround(world);
    view.drag = null; view.pendingAnchor = null;
    resetChallenges(challenge);
    refreshChallengeButtons();
    updateChallengeHud();
  },
};

// Start one of the three challenges. Demolition drops a fresh tower to
// destroy (and snapshots it); Catapult Target drops a catapult to launch
// from. Tower Height just arms the height lines — the player builds.
function startChallenge(mode) {
  if (mode === 'tower') {
    startTowerChallenge(challenge);
  } else if (mode === 'demolition') {
    const rng = makeRng((Math.random() * 1e9) | 0);
    buildTower(world, 640, rng);
    spawnBomb(world, 596, 626, 22);
    startDemolitionChallenge(challenge, world);
  } else if (mode === 'target') {
    buildCatapult(world, 320);
    startCatapultChallenge(challenge);
  }
  refreshChallengeButtons();
  updateChallengeHud();
}

function refreshChallengeButtons() {
  document.querySelectorAll('button.challenge-btn').forEach((b) =>
    b.classList.toggle('active', b.dataset.challenge === challenge.mode));
}

function updateChallengeHud() {
  const label = updateChallenges(challenge, world);
  document.getElementById('scoreVal').textContent = challenge.score;
  document.getElementById('starsVal').textContent = `★ ${challenge.stars}/9`;
  document.getElementById('challengeLabel').textContent = label;
}

function updateModeLabel() {
  const el = document.getElementById('modeLabel');
  el.textContent = app.paused ? '⏸ paused' : (app.slow ? '🐌 slow-mo' : '▶ running');
}

// Impact feedback: sounds, dust particles, bombs detonate on hard hits.
world.onImpact = (speed, point, a, b) => {
  synth.thud(speed);
  if (speed > 240) view.particles.burst(point.x, point.y, 6, '#d8c9a8', 130, 0.45, 3);
  for (const body of [a, b]) {
    if (body.isBomb && speed > 330 && !body.dead) explode(world, body);
  }
};
world.onExplode = (center) => {
  synth.boom();
  view.shake = 16;
  view.particles.burst(center.x, center.y, 46, '#ffb02e', 380, 0.8, 5);
  view.particles.burst(center.x, center.y, 26, '#5a5a5a', 200, 1.1, 6);
  view.particles.burst(center.x, center.y, 20, '#ff5d2e', 300, 0.5, 4);
};

// Toolbar wiring.
document.querySelectorAll('button.tool[data-tool]').forEach((btn) =>
  btn.addEventListener('click', () => { app.setTool(btn.dataset.tool); synth.click(); }));
document.querySelectorAll('button.tool[data-preset]').forEach((btn) =>
  btn.addEventListener('click', () => {
    const rng = makeRng((Math.random() * 1e9) | 0);
    const p = btn.dataset.preset;
    if (p === 'tower') buildTower(world, 300 + Math.random() * 600, rng);
    else if (p === 'bridge') buildBridge(world, rng);
    else if (p === 'catapult') buildCatapult(world, 320 + Math.random() * 300);
    else if (p === 'car') buildCar(world, 300 + Math.random() * 500, 200);
    else if (p === 'dominoes') buildDominoes(world, 180 + Math.random() * 200, rng);
    synth.pop();
  }));
const gravitySlider = document.getElementById('gravity');
const windSlider = document.getElementById('wind');
gravitySlider.addEventListener('input', () => {
  world.gravity = 900 * parseFloat(gravitySlider.value);
  document.getElementById('gravityOut').textContent = parseFloat(gravitySlider.value).toFixed(1);
});
windSlider.addEventListener('input', () => {
  world.wind = 260 * parseFloat(windSlider.value);
  document.getElementById('windOut').textContent = parseFloat(windSlider.value).toFixed(1);
});
document.querySelectorAll('button.challenge-btn').forEach((btn) =>
  btn.addEventListener('click', () => { startChallenge(btn.dataset.challenge); synth.pop(); }));
document.getElementById('pauseBtn').addEventListener('click', () => app.togglePause());
document.getElementById('slowBtn').addEventListener('click', () => app.toggleSlow());
document.getElementById('clearBtn').addEventListener('click', () => app.clearWorld());

setupInput(app);

// Wheel motors: drive wheels toward their target spin (cars drive themselves).
function driveMotors() {
  for (const b of world.bodies) {
    if (b.motor && !b.dead && !b.sleeping) {
      const diff = b.motor - b.angVel;
      b.angVel += Math.max(-0.6, Math.min(0.6, diff * 0.25));
    }
  }
}

// ---- shot mode: deterministic staged scenes for screenshots ----
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10);
const FIXED_DT = 1 / 120;

if (shot) {
  const scene = buildShotScene(world, shot, seed);
  // Arm the staged challenge before stepping so demolition can snapshot
  // the untouched tower and the HUD/banner are live in the capture.
  if (scene.challenge === 'tower') startTowerChallenge(challenge);
  else if (scene.challenge === 'demolition') startDemolitionChallenge(challenge, world);
  else if (scene.challenge === 'target') startCatapultChallenge(challenge);
  refreshChallengeButtons();
  const totalSteps = Math.round(scene.duration / FIXED_DT);
  for (let s = 0; s < totalSteps; s++) {
    const t = s * FIXED_DT;
    for (const a of scene.actions || []) if (!a.done && t >= a.t) { a.run(); a.done = true; }
    driveMotors();
    world.step(FIXED_DT);
    updateChallenges(challenge, world);
  }
  view.particles.update(0.05);
  app.paused = true; // freeze the exact capture frame
  updateChallengeHud();
  renderScene(ctx, world, view);
  window.__ready = true;
} else {
  buildShotScene(world, 'free', seed);
  window.__ready = true;
}

// ---- main loop: accumulate real time, step physics at a fixed rate ----
let last = performance.now(), acc = 0, fpsCount = 0, fpsTime = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  fpsCount++; fpsTime += dt;
  if (fpsTime >= 0.5) {
    document.getElementById('fps').textContent = Math.round(fpsCount / fpsTime);
    fpsCount = 0; fpsTime = 0;
  }
  if (!app.paused) {
    acc += dt * (app.slow ? 0.25 : 1);
    let guard = 0;
    while (acc >= FIXED_DT && guard < 12) {
      applyMouseSpring(app, FIXED_DT);
      driveMotors();
      world.step(FIXED_DT);
      acc -= FIXED_DT; guard++;
    }
    view.particles.update(dt);
  }
  view.shake *= 0.88;
  updateChallengeHud();
  renderScene(ctx, world, view);
  document.getElementById('objCount').textContent = world.bodies.length;
  document.getElementById('jointCount').textContent = world.joints.length;
}
requestAnimationFrame(frame);

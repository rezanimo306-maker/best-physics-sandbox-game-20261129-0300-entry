// world.js — scene construction for GRAVITY FORGE: materials, spawn helpers,
// build presets (tower, bridge, catapult, car, dominoes) and the staged
// screenshot scenes used by ?shot=cover|collapse|build|result.
import { Body, Joint, V } from './physics.js';

export const VIEW_W = 1280, VIEW_H = 720;
export const GROUND_Y = 648;

// Challenge geometry (see challenges.js): the Tower Height target line sits
// TOWER_TARGET_PX above the ground; the Catapult Target zone is a ground
// patch on the right side of the world.
export const TOWER_TARGET_PX = 400;
export const TOWER_LINE_Y = GROUND_Y - TOWER_TARGET_PX;
export const TARGET_ZONE = { x: 1010, y: GROUND_Y - 34, w: 180, h: 68 };

// Seeded RNG so staged scenes are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const MATERIALS = {
  wood:   { color: '#c98f4e', edge: '#8a5a24', density: 0.0011, friction: 0.55, restitution: 0.18 },
  metal:  { color: '#8d9bb5', edge: '#55627d', density: 0.0026, friction: 0.35, restitution: 0.3 },
  rubber: { color: '#e4572e', edge: '#9c3517', density: 0.0009, friction: 0.8, restitution: 0.72 },
  stone:  { color: '#9a958c', edge: '#5f5a52', density: 0.0022, friction: 0.7, restitution: 0.1 },
  balloon:{ color: '#ff5d8f', edge: '#c22c5c', density: 0.00025, friction: 0.2, restitution: 0.45 },
  bomb:   { color: '#2b2f3a', edge: '#10131c', density: 0.0018, friction: 0.4, restitution: 0.25 },
};

export function matOpts(name) {
  const m = MATERIALS[name] || MATERIALS.wood;
  return { material: name, color: m.color, density: m.density, friction: m.friction, restitution: m.restitution };
}

export function spawnBox(world, x, y, w = 44, h = 44, material = 'wood', angle = 0) {
  return world.add(new Body({ kind: 'box', hw: w / 2, hh: h / 2 }, x, y, { ...matOpts(material), angle }));
}
export function spawnPlank(world, x, y, len = 150, material = 'wood', angle = 0) {
  return world.add(new Body({ kind: 'box', hw: len / 2, hh: 9 }, x, y, { ...matOpts(material), angle }));
}
export function spawnCircle(world, x, y, r = 22, material = 'rubber') {
  return world.add(new Body({ kind: 'circle', r }, x, y, matOpts(material)));
}
export function spawnWheel(world, x, y, r = 24) {
  const b = new Body({ kind: 'circle', r }, x, y, { ...matOpts('metal'), friction: 0.95 });
  b.isWheel = true;
  return world.add(b);
}
export function spawnBalloon(world, x, y, r = 26) {
  const b = new Body({ kind: 'circle', r }, x, y, matOpts('balloon'));
  b.isBalloon = true;
  return world.add(b);
}
export function spawnBomb(world, x, y, r = 20) {
  const b = new Body({ kind: 'circle', r }, x, y, matOpts('bomb'));
  b.isBomb = true;
  return world.add(b);
}
export function spawnStaticBox(world, x, y, w, h, material = 'stone', angle = 0) {
  return world.add(new Body({ kind: 'box', hw: w / 2, hh: h / 2 }, x, y,
    { ...matOpts(material), isStatic: true, angle }));
}

// The static ground + side walls every scene shares.
export function addGround(world) {
  spawnStaticBox(world, VIEW_W / 2, GROUND_Y + 40, VIEW_W + 400, 80, 'stone');
  spawnStaticBox(world, -30, VIEW_H / 2, 60, VIEW_H * 2, 'stone');
  spawnStaticBox(world, VIEW_W + 30, VIEW_H / 2, 60, VIEW_H * 2, 'stone');
}

export function pinBodies(world, a, b, worldPoint) {
  const anchorA = V.rot(V.sub(worldPoint, a.pos), a.cos, -a.sin);
  const anchorB = V.rot(V.sub(worldPoint, b.pos), b.cos, -b.sin);
  return world.addJoint(new Joint('pin', a, anchorA, b, anchorB, { restLength: 0, stiffness: 1 }));
}
export function springBodies(world, a, b, pa, pb) {
  const anchorA = V.rot(V.sub(pa, a.pos), a.cos, -a.sin);
  const anchorB = V.rot(V.sub(pb, b.pos), b.cos, -b.sin);
  return world.addJoint(new Joint('spring', a, anchorA, b, anchorB, { damping: 0.12 }));
}
export function pinToWorld(world, body, worldPoint) {
  const anchorA = V.rot(V.sub(worldPoint, body.pos), body.cos, -body.sin);
  return world.addJoint(new Joint('pin', body, anchorA, null, worldPoint, { restLength: 0, stiffness: 1 }));
}

// ---------- build presets ----------
export function buildTower(world, cx, rng) {
  const rows = 7;
  for (let r = 0; r < rows; r++) {
    const y = GROUND_Y - 22 - r * 45;
    const offset = (r % 2) * 23 - 11;
    for (let c = -1; c <= 1; c++) {
      spawnBox(world, cx + c * 46 + offset, y, 44, 44, r % 3 === 2 ? 'metal' : 'wood');
    }
  }
  spawnCircle(world, cx, GROUND_Y - 22 - rows * 45 - 6, 20, 'rubber');
}

export function buildBridge(world, rng) {
  const gapL = 470, gapR = 820, deckY = GROUND_Y - 120;
  spawnStaticBox(world, gapL - 90, GROUND_Y - 60, 180, 120, 'stone');
  spawnStaticBox(world, gapR + 90, GROUND_Y - 60, 180, 120, 'stone');
  // Mid-span support pillars the deck rests on.
  spawnStaticBox(world, gapL + 115, (GROUND_Y + deckY) / 2 + 5, 42, GROUND_Y - deckY - 10, 'stone');
  spawnStaticBox(world, gapR - 115, (GROUND_Y + deckY) / 2 + 5, 42, GROUND_Y - deckY - 10, 'stone');
  const segLen = 62;
  const n = Math.ceil((gapR - gapL) / segLen) + 1;
  const planks = [];
  for (let i = 0; i < n; i++) {
    const x = gapL + i * segLen;
    const sag = Math.sin((i / (n - 1)) * Math.PI) * 14;
    planks.push(spawnPlank(world, x, deckY + sag, segLen + 10, 'wood'));
  }
  for (let i = 0; i < n - 1; i++) {
    const jointPt = { x: gapL + i * segLen + segLen / 2, y: deckY + Math.sin(((i + 0.5) / (n - 1)) * Math.PI) * 14 };
    // Two pins per seam (offset vertically) keep the deck from folding.
    pinBodies(world, planks[i], planks[i + 1], { x: jointPt.x, y: jointPt.y - 5 });
    pinBodies(world, planks[i], planks[i + 1], { x: jointPt.x, y: jointPt.y + 5 });
  }
  pinToWorld(world, planks[0], { x: gapL, y: deckY });
  pinToWorld(world, planks[n - 1], { x: gapR, y: deckY });
  // Support towers + suspension ropes.
  const towerL = spawnStaticBox(world, gapL - 165, deckY - 70, 22, 140, 'metal');
  const towerR = spawnStaticBox(world, gapR + 165, deckY - 70, 22, 140, 'metal');
  for (let i = 0; i < n; i++) {
    const tower = i < n / 2 ? towerL : towerR;
    const top = { x: tower.pos.x, y: deckY - 138 };
    const anchorA = V.rot(V.sub(top, tower.pos), tower.cos, -tower.sin);
    const anchorB = { x: 0, y: 0 };
    world.addJoint(new Joint('rope', tower, anchorA, planks[i], anchorB, { stiffness: 0.95 }));
  }
  return { planks };
}

export function buildCatapult(world, cx) {
  const baseY = GROUND_Y - 14;
  spawnBox(world, cx, baseY, 170, 26, 'wood');
  spawnWheel(world, cx - 60, GROUND_Y - 26, 24);
  spawnWheel(world, cx + 60, GROUND_Y - 26, 24);
  const pivot = { x: cx - 10, y: baseY - 46 };
  spawnBox(world, cx - 10, baseY - 24, 24, 48, 'metal');
  const arm = spawnPlank(world, pivot.x + 40, pivot.y, 190, 'wood', -0.5);
  pinToWorld(world, arm, pivot);
  const weight = spawnBox(world, pivot.x - 68, pivot.y + 30, 46, 46, 'metal');
  pinBodies(world, arm, weight, { x: pivot.x - 68, y: pivot.y + 30 });
  const shot = spawnCircle(world, pivot.x + 118, pivot.y - 44, 18, 'stone');
  return { arm, weight, shot };
}

export function buildCar(world, cx, cy) {
  const chassis = spawnBox(world, cx, cy, 150, 34, 'wood');
  const cabin = spawnBox(world, cx - 6, cy - 30, 74, 30, 'wood');
  pinBodies(world, chassis, cabin, { x: cx - 30, y: cy - 16 });
  pinBodies(world, chassis, cabin, { x: cx + 20, y: cy - 16 });
  const w1 = spawnWheel(world, cx - 52, cy + 30, 25);
  const w2 = spawnWheel(world, cx + 52, cy + 30, 25);
  pinBodies(world, chassis, w1, { x: cx - 52, y: cy + 30 });
  pinBodies(world, chassis, w2, { x: cx + 52, y: cy + 30 });
  w1.motor = 9; w2.motor = 9; // rad/s target spin, driven in main loop
  return { chassis, cabin, wheels: [w1, w2] };
}

export function buildDominoes(world, x0, rng) {
  const n = 14;
  for (let i = 0; i < n; i++) {
    spawnBox(world, x0 + i * 52, GROUND_Y - 52, 16, 104, i % 4 === 3 ? 'metal' : 'wood');
  }
  spawnCircle(world, x0 - 90, GROUND_Y - 160, 22, 'rubber');
}

// ---------- staged scenes for screenshots (?shot=...) ----------
// Each returns { duration, actions:[{t, run}] } — main.js steps physics for
// `duration` simulated seconds, firing actions at their times, then freezes.
export function buildShotScene(world, shot, seed) {
  const rng = makeRng(seed);
  addGround(world);
  if (shot === 'cover') {
    buildTower(world, 1010, rng);
    buildDominoes(world, 150, rng);
    buildCar(world, 560, GROUND_Y - 80);
    spawnBalloon(world, 300, 240, 28);
    spawnBalloon(world, 700, 180, 24);
    spawnBalloon(world, 880, 300, 26);
    for (let i = 0; i < 6; i++) {
      const b = spawnCircle(world, 200 + rng() * 800, 60 + rng() * 160, 14 + rng() * 12, 'rubber');
      b.vel.x = (rng() - 0.5) * 260;
    }
    spawnPlank(world, 420, 320, 170, 'wood', 0.35);
    spawnBomb(world, 770, GROUND_Y - 22, 20);
    return {
      duration: 1.7,
      challenge: 'tower',
      actions: [{
        t: 0.55, run: () => { // tip the first domino
          const d = world.bodies.find((b) => Math.abs(b.pos.x - 150) < 12 && b.shape.kind === 'box');
          if (d) { d.vel.x = 130; d.angVel = 1.4; }
        },
      }],
    };
  }
  if (shot === 'collapse') {
    buildTower(world, 640, rng);
    const bomb = spawnBomb(world, 596, GROUND_Y - 22, 22);
    spawnCircle(world, 300, 120, 24, 'rubber');
    spawnCircle(world, 980, 90, 18, 'rubber');
    spawnPlank(world, 240, GROUND_Y - 40, 150, 'wood', 0.2);
    spawnBalloon(world, 1080, 260, 26);
    return {
      duration: 1.75,
      challenge: 'demolition',
      actions: [{ t: 1.0, run: () => explode(world, bomb) }],
    };
  }
  if (shot === 'build') {
    // Half-built: bridge started, tower 3 rows, parts staged, one plank mid-air.
    spawnStaticBox(world, 380, GROUND_Y - 60, 180, 120, 'stone');
    spawnStaticBox(world, 910, GROUND_Y - 60, 180, 120, 'stone');
    const deckY = GROUND_Y - 120;
    const planks = [];
    for (let i = 0; i < 4; i++) {
      const p = spawnPlank(world, 470 + i * 62, deckY, 72, 'wood');
      p.setStatic(true); // already placed & pinned during construction
      planks.push(p);
    }
    for (let i = 0; i < 3; i++) pinBodies(world, planks[i], planks[i + 1], { x: 501 + i * 62, y: deckY });
    pinToWorld(world, planks[0], { x: 470, y: deckY });
    const held = spawnPlank(world, 760, deckY - 46, 72, 'wood', -0.18);
    held.vel.y = -30;
    for (let r = 0; r < 3; r++) {
      spawnBox(world, 1080, GROUND_Y - 22 - r * 45, 44, 44, 'wood');
      spawnBox(world, 1126, GROUND_Y - 22 - r * 45, 44, 44, 'metal');
    }
    spawnBox(world, 180, GROUND_Y - 22, 44, 44, 'wood');
    spawnCircle(world, 240, GROUND_Y - 20, 20, 'rubber');
    spawnWheel(world, 300, GROUND_Y - 24, 24);
    spawnBalloon(world, 1020, 220, 26);
    return { duration: 0.35, challenge: 'tower', actions: [] };
  }
  if (shot === 'result') {
    const bridge = buildBridge(world, rng);
    // The finished bridge: deck planks frozen in place (as a player would
    // with the Freeze tool) so the car can drive across it.
    for (const p of bridge.planks) p.setStatic(true);
    const car = buildCar(world, 385, GROUND_Y - 178);
    car.wheels.forEach((w) => { w.motor = 8; });
    spawnBalloon(world, 180, 260, 26);
    spawnBalloon(world, 1120, 230, 24);
    spawnCircle(world, 1050, 320, 18, 'rubber');
    // A catapult rock resting inside the target zone: challenge complete.
    spawnCircle(world, TARGET_ZONE.x, GROUND_Y - 18, 18, 'stone');
    return { duration: 2.45, challenge: 'target', actions: [], motors: car.wheels };
  }
  // Default free-play starter scene.
  buildTower(world, 950, rng);
  buildDominoes(world, 140, rng);
  buildCar(world, 520, GROUND_Y - 80);
  spawnBalloon(world, 320, 220, 28);
  spawnCircle(world, 640, 140, 22, 'rubber');
  return { duration: 0, actions: [] };
}

// Radial explosion impulse around a bomb body; removes the bomb.
export function explode(world, bomb) {
  if (bomb.dead) return;
  const center = { ...bomb.pos }, radius = 230, power = 950;
  for (const b of world.bodies) {
    if (b === bomb || b.invMass === 0) continue;
    const d = V.sub(b.pos, center);
    const dist = Math.max(V.len(d), 12);
    if (dist > radius) continue;
    const fall = 1 - dist / radius;
    const imp = V.mul(V.norm(d), power * fall * b.mass * 0.9);
    b.applyImpulse(imp, V.sub(b.pos, center));
    b.angVel += (Math.random() - 0.5) * 6 * fall;
  }
  world.removeBody(bomb);
  if (world.onExplode) world.onExplode(center);
}

// challenges.js — optional Challenge mode for GRAVITY FORGE: three scored
// goals layered on top of the free sandbox. Tower Height (stack as high as
// you can), Demolition (blow a tower apart), Catapult Target (land a rock
// in the target zone). Pure scoring logic; rendering lives in render.js.
import { GROUND_Y, TARGET_ZONE, TOWER_TARGET_PX } from './world.js';

export const TOWER_STAR_PX = [200, 300, 400]; // heights that earn 1/2/3 stars
export const DEMOLITION_STAR_PCT = [50, 75, 90]; // % toppled for 1/2/3 stars
export const TARGET_POINTS = 100; // score for landing a rock in the zone
const MOVED_PX = 70; // a body counts as "toppled" past this travel distance
const TURNED_RAD = 0.5; // ...or past this rotation change

export function createChallengeState() {
  return {
    mode: 'none', // 'none' | 'tower' | 'demolition' | 'target'
    towerBestPx: 0, towerStars: 0,
    demolitionBestPct: 0, demolitionStars: 0, tracked: [],
    targetHit: false, targetStars: 0,
    score: 0, stars: 0,
    bannerText: '', bannerSub: '', bannerUntil: 0,
  };
}

// Topmost point (smallest y) of a body, honouring its rotation.
function bodyTopY(body) {
  if (body.shape.kind === 'circle') return body.pos.y - body.shape.r;
  const extent = Math.abs(body.sin) * body.shape.hw + Math.abs(body.cos) * body.shape.hh;
  return body.pos.y - extent;
}

// ---- Tower Height ----
export function startTowerChallenge(state) {
  state.mode = 'tower';
  state.bannerText = '';
  return state;
}

// Bottommost point (largest y) and horizontal half-extent of a body.
function bodyBottomY(body) {
  if (body.shape.kind === 'circle') return body.pos.y + body.shape.r;
  return body.pos.y + Math.abs(body.sin) * body.shape.hw + Math.abs(body.cos) * body.shape.hh;
}
function bodyHalfWidth(body) {
  if (body.shape.kind === 'circle') return body.shape.r;
  return Math.abs(body.cos) * body.shape.hw + Math.abs(body.sin) * body.shape.hh;
}

// Does body `a` rest on body `b`? Bottom edge near b's top edge and
// overlapping horizontally.
function restsOn(a, b) {
  if (Math.abs(bodyBottomY(a) - bodyTopY(b)) > 10) return false;
  return Math.abs(a.pos.x - b.pos.x) < bodyHalfWidth(a) + bodyHalfWidth(b);
}

// The set of bodies whose support chain reaches the ground: resting on
// the ground, or on a body that is itself grounded. Mid-air clusters
// (two falling balls touching) never qualify.
function groundedBodies(bodies) {
  const grounded = new Set();
  for (const b of bodies) {
    if (!b.dead && Math.abs(bodyBottomY(b) - GROUND_Y) < 10) grounded.add(b);
  }
  let grew = true;
  while (grew) {
    grew = false;
    for (const b of bodies) {
      if (b.dead || grounded.has(b)) continue;
      for (const g of grounded) {
        if (restsOn(b, g)) { grounded.add(b); grew = true; break; }
      }
    }
  }
  return grounded;
}

// Highest stack point above the ground, in pixels. Only settled bodies in
// a ground-reaching stack count, so a thrown or falling ball does not
// score. Balloons are excluded (they float up on their own) and so are
// statics (ground, walls).
const SETTLED_SPEED = 80; // px/s — below this a body counts as stacked
export function scoreTowerHeight(world) {
  const grounded = groundedBodies(world.bodies);
  let best = 0;
  for (const b of world.bodies) {
    if (b.dead || b.isStatic || b.isBalloon || !grounded.has(b)) continue;
    if (!b.sleeping && Math.hypot(b.vel.x, b.vel.y) > SETTLED_SPEED) continue;
    const h = GROUND_Y - bodyTopY(b);
    if (h > best) best = h;
  }
  return Math.round(best);
}

// ---- Demolition ----
export function startDemolitionChallenge(state, world) {
  state.mode = 'demolition';
  state.bannerText = '';
  state.tracked = [];
  for (const b of world.bodies) {
    if (b.dead || b.isStatic) continue;
    state.tracked.push({ body: b, x: b.pos.x, y: b.pos.y, angle: b.angle });
  }
  return state;
}

// Percentage of the snapshotted bodies that have toppled: moved far from
// where they started, rotated hard, or been destroyed (bombs remove
// themselves when they explode, which counts as demolished).
export function scoreDemolition(state) {
  if (!state.tracked.length) return 0;
  let down = 0;
  for (const t of state.tracked) {
    const b = t.body;
    if (b.dead) { down++; continue; }
    const moved = Math.hypot(b.pos.x - t.x, b.pos.y - t.y);
    const turned = Math.abs(b.angle - t.angle);
    if (moved > MOVED_PX || turned > TURNED_RAD) down++;
  }
  return Math.round((down / state.tracked.length) * 100);
}

// ---- Catapult Target ----
export function startCatapultChallenge(state) {
  state.mode = 'target';
  state.bannerText = '';
  return state;
}

// True once any loose body comes to rest with its centre inside the zone.
export function checkTargetHit(world) {
  const z = TARGET_ZONE;
  for (const b of world.bodies) {
    if (b.dead || b.isStatic) continue;
    if (Math.abs(b.pos.x - z.x) <= z.w / 2 && Math.abs(b.pos.y - z.y) <= z.h / 2) return true;
  }
  return false;
}

// ---- Stars, score, banner ----
function starsFor(value, thresholds) {
  let n = 0;
  for (const t of thresholds) if (value >= t) n++;
  return n;
}

// Recompute per-challenge stars and the running totals. `gained` reports
// whether the active challenge just earned a new star (for the banner).
export function awardStars(state) {
  const before = { tower: state.towerStars, demolition: state.demolitionStars, target: state.targetStars };
  state.towerStars = starsFor(state.towerBestPx, TOWER_STAR_PX);
  state.demolitionStars = starsFor(state.demolitionBestPct, DEMOLITION_STAR_PCT);
  state.targetStars = state.targetHit ? 3 : 0;
  state.stars = state.towerStars + state.demolitionStars + state.targetStars;
  state.score = state.towerBestPx + state.demolitionBestPct + (state.targetHit ? TARGET_POINTS : 0);
  const key = state.mode === 'tower' ? 'tower' : state.mode === 'demolition' ? 'demolition' : 'target';
  const now = key === 'tower' ? state.towerStars : key === 'demolition' ? state.demolitionStars : state.targetStars;
  return { gained: now > before[key], complete: now >= 3 };
}

function showBanner(state, world, text, sub) {
  state.bannerText = text;
  state.bannerSub = sub;
  state.bannerUntil = world.time + 3.2;
}

// Score the active challenge against the current world. Called every frame
// (and every fixed step in shot mode). Returns the HUD label to display.
export function updateChallenges(state, world) {
  if (state.mode === 'tower') {
    const h = scoreTowerHeight(world);
    if (h > state.towerBestPx) state.towerBestPx = h;
  } else if (state.mode === 'demolition') {
    const pct = scoreDemolition(state);
    if (pct > state.demolitionBestPct) state.demolitionBestPct = pct;
  } else if (state.mode === 'target') {
    if (!state.targetHit && checkTargetHit(world)) state.targetHit = true;
  }
  const { gained, complete } = awardStars(state);
  if (gained && state.mode !== 'none') {
    if (complete) showBanner(state, world, 'CHALLENGE COMPLETE', challengeLabel(state));
    else showBanner(state, world, 'STAR EARNED!', challengeLabel(state));
  }
  return challengeLabel(state);
}

export function challengeLabel(state) {
  if (state.mode === 'tower') return `Tower ${state.towerBestPx}/${TOWER_TARGET_PX}px`;
  if (state.mode === 'demolition') return `Demolition ${state.demolitionBestPct}%`;
  if (state.mode === 'target') return state.targetHit ? `Target HIT! +${TARGET_POINTS}` : 'Target: land a rock in the zone';
  return 'Sandbox';
}

// Full reset (Clear button): back to free sandbox, scores wiped.
export function resetChallenges(state) {
  Object.assign(state, createChallengeState());
  return state;
}

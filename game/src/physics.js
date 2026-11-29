// physics.js — a small 2D rigid-body engine written for GRAVITY FORGE.
// Circles and oriented boxes, sequential-impulse solver, distance/spring/pin
// joints, sleeping bodies, fixed-timestep integration. No dependencies.

// ---------- tiny vector helpers (plain {x,y} objects) ----------
export const V = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
  mul: (a, s) => ({ x: a.x * s, y: a.y * s }),
  dot: (a, b) => a.x * b.x + a.y * b.y,
  cross: (a, b) => a.x * b.y - a.y * b.x,
  crossSV: (s, a) => ({ x: -s * a.y, y: s * a.x }),
  len2: (a) => a.x * a.x + a.y * a.y,
  len: (a) => Math.hypot(a.x, a.y),
  norm: (a) => { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l }; },
  rot: (a, cos, sin) => ({ x: a.x * cos - a.y * sin, y: a.x * sin + a.y * cos }),
  perp: (a) => ({ x: -a.y, y: a.x }),
};

let nextBodyId = 1;

// A rigid body. shape: {kind:'circle', r} or {kind:'box', hw, hh} (half extents).
export class Body {
  constructor(shape, x, y, opts = {}) {
    this.id = nextBodyId++;
    this.shape = shape;
    this.pos = { x, y };
    this.vel = { x: 0, y: 0 };
    this.angle = opts.angle || 0;
    this.angVel = 0;
    this.force = { x: 0, y: 0 };
    this.torque = 0;
    this.restitution = opts.restitution ?? 0.2;
    this.friction = opts.friction ?? 0.5;
    this.material = opts.material || 'wood';
    this.color = opts.color || '#c98f4e';
    this.isStatic = !!opts.isStatic;
    this.isBomb = !!opts.isBomb;
    this.isBalloon = !!opts.isBalloon;
    this.isWheel = !!opts.isWheel;
    this.sleeping = false;
    this.sleepTimer = 0;
    this.dead = false;
    this.lastImpact = 0; // strongest contact impulse this step (for sounds/bombs)
    const density = opts.density ?? 0.0012;
    let mass, inertia;
    if (shape.kind === 'circle') {
      mass = Math.PI * shape.r * shape.r * density;
      inertia = 0.5 * mass * shape.r * shape.r;
    } else {
      mass = 4 * shape.hw * shape.hh * density;
      inertia = (mass / 12) * (4 * shape.hw * shape.hw + 4 * shape.hh * shape.hh);
    }
    if (this.isStatic) { mass = 0; inertia = 0; }
    this.mass = mass;
    this.invMass = mass > 0 ? 1 / mass : 0;
    this.inertia = inertia;
    this.invI = inertia > 0 ? 1 / inertia : 0;
  }

  get cos() { return Math.cos(this.angle); }
  get sin() { return Math.sin(this.angle); }

  // World-space vertices of a box body (for rendering / SAT).
  vertices() {
    const { hw, hh } = this.shape, c = this.cos, s = this.sin;
    return [
      { x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh },
    ].map((p) => {
      const r = V.rot(p, c, s);
      return { x: r.x + this.pos.x, y: r.y + this.pos.y };
    });
  }

  aabb() {
    if (this.shape.kind === 'circle') {
      const r = this.shape.r;
      return { minX: this.pos.x - r, minY: this.pos.y - r, maxX: this.pos.x + r, maxY: this.pos.y + r };
    }
    const vs = this.vertices();
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (const v of vs) {
      if (v.x < minX) minX = v.x; if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y; if (v.y > maxY) maxY = v.y;
    }
    return { minX, minY, maxX, maxY };
  }

  containsPoint(p) {
    if (this.shape.kind === 'circle') return V.len2(V.sub(p, this.pos)) <= this.shape.r * this.shape.r;
    const d = V.sub(p, this.pos);
    const local = V.rot(d, this.cos, -this.sin);
    return Math.abs(local.x) <= this.shape.hw && Math.abs(local.y) <= this.shape.hh;
  }

  applyImpulse(imp, r) {
    if (this.invMass === 0) return;
    this.vel.x += imp.x * this.invMass;
    this.vel.y += imp.y * this.invMass;
    this.angVel += this.invI * V.cross(r, imp);
    this.wake();
  }

  applyForce(f, r) {
    this.force.x += f.x; this.force.y += f.y;
    if (r) this.torque += V.cross(r, f);
  }

  wake() { if (this.sleeping) { this.sleeping = false; this.sleepTimer = 0; } }

  setStatic(v) {
    this.isStatic = v;
    if (v) {
      this.vel = { x: 0, y: 0 }; this.angVel = 0;
      this.invMass = 0; this.invI = 0;
    } else if (this.mass > 0) {
      this.invMass = 1 / this.mass; this.invI = 1 / this.inertia;
    }
    this.wake();
  }
}

// ---------- collision detection ----------
// A contact: {a, b, point, normal (from a to b), penetration}
function collideCircleCircle(a, b, out) {
  const d = V.sub(b.pos, a.pos);
  const rSum = a.shape.r + b.shape.r;
  const d2 = V.len2(d);
  if (d2 >= rSum * rSum) return;
  const dist = Math.sqrt(d2) || 0.0001;
  const n = { x: d.x / dist, y: d.y / dist };
  out.push({
    a, b, normal: n, penetration: rSum - dist,
    point: { x: a.pos.x + n.x * a.shape.r, y: a.pos.y + n.y * a.shape.r },
  });
}

function collideCircleBox(circle, box, flip, out) {
  // Work in box-local space.
  const rel = V.sub(circle.pos, box.pos);
  const local = V.rot(rel, box.cos, -box.sin);
  const { hw, hh } = box.shape;
  const closest = {
    x: Math.max(-hw, Math.min(hw, local.x)),
    y: Math.max(-hh, Math.min(hh, local.y)),
  };
  const dx = local.x - closest.x, dy = local.y - closest.y;
  const d2 = dx * dx + dy * dy, r = circle.shape.r;
  if (d2 > r * r) return;
  let nLocal, pen, pointLocal;
  if (d2 > 1e-9) {
    const dist = Math.sqrt(d2);
    nLocal = { x: dx / dist, y: dy / dist };
    pen = r - dist;
    pointLocal = closest;
  } else {
    // Center inside the box: push out along the shallowest axis.
    const px = hw - Math.abs(local.x), py = hh - Math.abs(local.y);
    if (px < py) { nLocal = { x: Math.sign(local.x) || 1, y: 0 }; pen = r + px; }
    else { nLocal = { x: 0, y: Math.sign(local.y) || 1 }; pen = r + py; }
    pointLocal = { x: local.x + nLocal.x * px, y: local.y + nLocal.y * py };
  }
  const nWorld = V.rot(nLocal, box.cos, box.sin); // from box toward circle
  const pWorld = V.add(V.rot(pointLocal, box.cos, box.sin), box.pos);
  if (flip) out.push({ a: circle, b: box, normal: V.mul(nWorld, -1), penetration: pen, point: pWorld });
  else out.push({ a: box, b: circle, normal: nWorld, penetration: pen, point: pWorld });
}

function projectOnto(vertices, axis) {
  let min = Infinity, max = -Infinity;
  for (const v of vertices) {
    const p = V.dot(v, axis);
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function clipSegment(points, n, offset) {
  const out = [];
  const d0 = V.dot(n, points[0]) - offset;
  const d1 = V.dot(n, points[1]) - offset;
  if (d0 <= 0) out.push(points[0]);
  if (d1 <= 0) out.push(points[1]);
  if (d0 * d1 < 0) {
    const t = d0 / (d0 - d1);
    out.push({ x: points[0].x + (points[1].x - points[0].x) * t, y: points[0].y + (points[1].y - points[0].y) * t });
  }
  return out;
}

function collideBoxBox(a, b, out) {
  const va = a.vertices(), vb = b.vertices();
  const axes = [];
  for (const body of [a, b]) {
    const c = body.cos, s = body.sin;
    axes.push({ x: c, y: s }, { x: -s, y: c });
  }
  let bestOverlap = Infinity, bestAxis = null;
  for (const axis of axes) {
    const pa = projectOnto(va, axis), pb = projectOnto(vb, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return; // separating axis found
    if (overlap < bestOverlap) { bestOverlap = overlap; bestAxis = axis; }
  }
  // Orient the axis from a to b.
  const dir = V.sub(b.pos, a.pos);
  if (V.dot(bestAxis, dir) < 0) bestAxis = V.mul(bestAxis, -1);
  // Reference face = the face of the body whose axis won; clip the other's deepest face.
  const refIsA = Math.abs(V.dot(bestAxis, { x: a.cos, y: a.sin })) > 0.999 ||
                 Math.abs(V.dot(bestAxis, { x: -a.sin, y: a.cos })) > 0.999;
  const ref = refIsA ? a : b, inc = refIsA ? b : a;
  const refVerts = refIsA ? va : vb, incVerts = refIsA ? vb : va;
  const n = refIsA ? bestAxis : V.mul(bestAxis, -1); // outward normal of reference face
  // Reference face: two vertices most aligned with n.
  const sortedRef = [...refVerts].sort((p, q) => V.dot(q, n) - V.dot(p, n));
  const refFace = [sortedRef[0], sortedRef[1]];
  const refOffset = V.dot(n, refFace[0]);
  // Incident face: two vertices most opposed to n.
  const sortedInc = [...incVerts].sort((p, q) => V.dot(p, n) - V.dot(q, n));
  let incFace = [sortedInc[0], sortedInc[1]];
  // Clip incident face by the reference face's side planes.
  const tangent = V.perp(n);
  const tMin = Math.min(V.dot(tangent, refFace[0]), V.dot(tangent, refFace[1]));
  const tMax = Math.max(V.dot(tangent, refFace[0]), V.dot(tangent, refFace[1]));
  incFace = clipSegment(incFace, tangent, tMax);
  if (incFace.length < 2) return;
  incFace = clipSegment(incFace, V.mul(tangent, -1), -tMin);
  if (incFace.length < 2) return;
  for (const p of incFace) {
    const sep = V.dot(n, p) - refOffset;
    if (sep <= 0.5) {
      out.push({ a, b, normal: bestAxis, penetration: Math.max(0, -sep) || bestOverlap, point: p });
    }
  }
  if (out.length === 0) {
    // Fallback: single deepest point.
    out.push({ a, b, normal: bestAxis, penetration: bestOverlap, point: sortedInc[0] });
  }
}

export function detectCollisions(bodies) {
  const contacts = [];
  const n = bodies.length;
  const aabbs = bodies.map((b) => b.aabb());
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const A = bodies[i], B = bodies[j];
      if (A.invMass === 0 && B.invMass === 0) continue;
      if (A.sleeping && B.sleeping) continue;
      const aa = aabbs[i], ab = aabbs[j];
      if (aa.maxX < ab.minX || ab.maxX < aa.minX || aa.maxY < ab.minY || ab.maxY < aa.minY) continue;
      const ka = A.shape.kind, kb = B.shape.kind;
      if (ka === 'circle' && kb === 'circle') collideCircleCircle(A, B, contacts);
      else if (ka === 'circle' && kb === 'box') collideCircleBox(A, B, true, contacts);
      else if (ka === 'box' && kb === 'circle') collideCircleBox(B, A, false, contacts);
      else collideBoxBox(A, B, contacts);
    }
  }
  return contacts;
}

// ---------- joints ----------
// kind: 'pin' (rigid distance, may be 0), 'spring' (soft), 'rope' (max distance only).
// a/b are Bodies; b may be null meaning anchored to a fixed world point (anchorB).
export class Joint {
  constructor(kind, a, anchorA, b, anchorB, opts = {}) {
    this.kind = kind;
    this.a = a; this.anchorA = anchorA; // local-space anchor on a
    this.b = b; this.anchorB = anchorB; // local-space anchor on b, or world point if b null
    const pa = this.worldAnchorA(), pb = this.worldAnchorB();
    this.restLength = opts.restLength ?? V.len(V.sub(pb, pa));
    this.stiffness = opts.stiffness ?? 0.9; // 0..1 fraction corrected per solve pass
    this.damping = opts.damping ?? 0.1;
    this.dead = false;
  }
  worldAnchorA() { return V.add(V.rot(this.anchorA, this.a.cos, this.a.sin), this.a.pos); }
  worldAnchorB() {
    if (!this.b) return { ...this.anchorB };
    return V.add(V.rot(this.anchorB, this.b.cos, this.b.sin), this.b.pos);
  }
  // Impulse along the joint axis to enforce the distance constraint.
  solve() {
    const pa = this.worldAnchorA(), pb = this.worldAnchorB();
    const delta = V.sub(pb, pa);
    const dist = V.len(delta) || 1e-6;
    const axis = { x: delta.x / dist, y: delta.y / dist };
    let error = dist - this.restLength;
    if (this.kind === 'rope' && error <= 0) return;
    const ra = V.sub(pa, this.a.pos);
    const rb = this.b ? V.sub(pb, this.b.pos) : { x: 0, y: 0 };
    const invMassB = this.b ? this.b.invMass : 0;
    const invIB = this.b ? this.b.invI : 0;
    const rnA = V.cross(ra, axis), rnB = V.cross(rb, axis);
    const effMass = this.a.invMass + invMassB + this.a.invI * rnA * rnA + invIB * rnB * rnB;
    if (effMass <= 0) return;
    // Relative velocity along axis (for damping).
    const va = V.add(this.a.vel, V.crossSV(this.a.angVel, ra));
    const vb = this.b ? V.add(this.b.vel, V.crossSV(this.b.angVel, rb)) : { x: 0, y: 0 };
    const relVel = V.dot(V.sub(vb, va), axis);
    let lambda;
    if (this.kind === 'spring') {
      // Soft spring: velocity-level Hooke impulse, damped.
      lambda = (error * 0.06 + relVel * this.damping) / effMass;
    } else {
      lambda = (error * this.stiffness + relVel * this.damping) / effMass;
    }
    const imp = V.mul(axis, lambda);
    this.a.applyImpulse(imp, ra);
    if (this.b) this.b.applyImpulse(V.mul(imp, -1), rb);
  }
}

// ---------- the world ----------
export class World {
  constructor(width, height) {
    this.width = width; this.height = height;
    this.bodies = [];
    this.joints = [];
    this.gravity = 900;      // px/s^2, scaled by the UI slider
    this.wind = 0;           // px/s^2 horizontal
    this.time = 0;
    this.onImpact = null;    // callback(body, strength, point)
  }

  add(body) { this.bodies.push(body); return body; }
  addJoint(joint) { this.joints.push(joint); return joint; }

  removeBody(body) {
    body.dead = true;
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
  }

  bodyAt(p) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const b = this.bodies[i];
      if (!b.dead && b.containsPoint(p)) return b;
    }
    return null;
  }

  step(dt) {
    this.time += dt;
    const bodies = this.bodies;
    for (const b of bodies) b.lastImpact = 0;

    // Integrate forces.
    for (const b of bodies) {
      if (b.invMass === 0 || b.sleeping) continue;
      const buoy = b.isBalloon ? -1.3 : 1; // balloons rise against gravity
      b.force.y += b.mass * this.gravity * buoy;
      b.force.x += b.mass * this.wind * (b.isBalloon ? 2.2 : 1);
      if (b.isBalloon) {
        b.vel.x *= 0.99; b.vel.y *= 0.99; // air drag → gentle terminal rise
        if (b.pos.y < 100) b.force.y += b.mass * this.gravity * 1.7; // soft ceiling
      }
      b.vel.x += b.force.x * b.invMass * dt;
      b.vel.y += b.force.y * b.invMass * dt;
      b.angVel += b.torque * b.invI * dt;
      // Mild global damping keeps stacks calm.
      b.vel.x *= 0.999; b.vel.y *= 0.999; b.angVel *= 0.998;
      b.force = { x: 0, y: 0 }; b.torque = 0;
    }

    const contacts = detectCollisions(bodies);
    // Precompute per-contact data.
    for (const c of contacts) {
      c.ra = V.sub(c.point, c.a.pos);
      c.rb = V.sub(c.point, c.b.pos);
      c.tangent = V.perp(c.normal);
      const rnA = V.cross(c.ra, c.normal), rnB = V.cross(c.rb, c.normal);
      c.massN = 1 / Math.max(1e-9, c.a.invMass + c.b.invMass + c.a.invI * rnA * rnA + c.b.invI * rnB * rnB);
      const rtA = V.cross(c.ra, c.tangent), rtB = V.cross(c.rb, c.tangent);
      c.massT = 1 / Math.max(1e-9, c.a.invMass + c.b.invMass + c.a.invI * rtA * rtA + c.b.invI * rtB * rtB);
      c.friction = Math.sqrt(c.a.friction * c.b.friction);
      c.restitution = Math.max(c.a.restitution, c.b.restitution);
      c.accN = 0; c.accT = 0;
      // Impact strength for sound/bomb triggers (approach speed before solve).
      const rv = this.relativeVelocity(c);
      c.impactSpeed = Math.max(0, -V.dot(rv, c.normal));
      const strength = c.impactSpeed;
      if (strength > c.a.lastImpact) c.a.lastImpact = strength;
      if (strength > c.b.lastImpact) c.b.lastImpact = strength;
    }

    // Velocity iterations.
    const ITER = 10;
    for (let it = 0; it < ITER; it++) {
      for (const c of contacts) this.solveContactVelocity(c, dt);
      for (const j of this.joints) if (!j.dead) j.solve();
    }

    // Integrate positions.
    for (const b of bodies) {
      if (b.invMass === 0 || b.sleeping) continue;
      b.pos.x += b.vel.x * dt;
      b.pos.y += b.vel.y * dt;
      b.angle += b.angVel * dt;
    }

    // Joint positional correction: keep pin/rope anchors at rest length.
    for (const j of this.joints) {
      if (j.dead || j.kind === 'spring') continue;
      const pa = j.worldAnchorA(), pb = j.worldAnchorB();
      const delta = V.sub(pb, pa);
      const dist = V.len(delta) || 1e-6;
      const error = dist - j.restLength;
      if (j.kind === 'rope' && error <= 0) continue;
      const invB = j.b ? j.b.invMass : 0;
      const totalInv = j.a.invMass + invB;
      if (totalInv <= 0) continue;
      const axis = { x: delta.x / dist, y: delta.y / dist };
      const corr = error * 0.8;
      j.a.pos.x += axis.x * corr * (j.a.invMass / totalInv);
      j.a.pos.y += axis.y * corr * (j.a.invMass / totalInv);
      if (j.b) {
        j.b.pos.x -= axis.x * corr * (invB / totalInv);
        j.b.pos.y -= axis.y * corr * (invB / totalInv);
      }
    }

    // Positional correction (push apart along normal, split by inverse mass).
    for (const c of contacts) {
      const totalInv = c.a.invMass + c.b.invMass;
      if (totalInv <= 0) continue;
      const slop = 0.4, percent = 0.55;
      const corr = Math.max(c.penetration - slop, 0) * percent;
      const move = V.mul(c.normal, corr);
      c.a.pos.x -= move.x * (c.a.invMass / totalInv);
      c.a.pos.y -= move.y * (c.a.invMass / totalInv);
      c.b.pos.x += move.x * (c.b.invMass / totalInv);
      c.b.pos.y += move.y * (c.b.invMass / totalInv);
    }

    // Impact events (once per step, after solving).
    if (this.onImpact) {
      for (const c of contacts) {
        if (c.impactSpeed > 90) this.onImpact(c.impactSpeed, c.point, c.a, c.b);
      }
    }

    // Sleeping.
    for (const b of bodies) {
      if (b.invMass === 0) continue;
      const sp2 = V.len2(b.vel);
      if (sp2 < 36 && Math.abs(b.angVel) < 0.12) {
        b.sleepTimer += dt;
        if (b.sleepTimer > 0.6) {
          b.sleeping = true;
          b.vel = { x: 0, y: 0 }; b.angVel = 0;
        }
      } else b.sleepTimer = 0;
    }

    // Cleanup.
    this.bodies = bodies.filter((b) => !b.dead);
    this.joints = this.joints.filter((j) => !j.dead && !j.a.dead && !(j.b && j.b.dead));
  }

  relativeVelocity(c) {
    const va = V.add(c.a.vel, V.crossSV(c.a.angVel, c.ra));
    const vb = V.add(c.b.vel, V.crossSV(c.b.angVel, c.rb));
    return V.sub(vb, va);
  }

  solveContactVelocity(c, dt) {
    // Normal impulse with restitution + penetration bias.
    let rv = this.relativeVelocity(c);
    const vn = V.dot(rv, c.normal);
    const bias = Math.max(0, c.penetration - 0.4) * 0.18 / dt;
    const restVel = c.impactSpeed > 60 ? c.restitution * c.impactSpeed : 0;
    let lambda = c.massN * (-vn + Math.max(bias, restVel));
    const newAcc = Math.max(0, c.accN + lambda);
    lambda = newAcc - c.accN; c.accN = newAcc;
    const impN = V.mul(c.normal, lambda);
    c.a.applyImpulse(V.mul(impN, -1), c.ra);
    c.b.applyImpulse(impN, c.rb);
    // Friction impulse, clamped by accumulated normal impulse.
    rv = this.relativeVelocity(c);
    const vt = V.dot(rv, c.tangent);
    let lambdaT = c.massT * -vt;
    const maxF = c.friction * c.accN;
    const newAccT = Math.max(-maxF, Math.min(maxF, c.accT + lambdaT));
    lambdaT = newAccT - c.accT; c.accT = newAccT;
    const impT = V.mul(c.tangent, lambdaT);
    c.a.applyImpulse(V.mul(impT, -1), c.ra);
    c.b.applyImpulse(impT, c.rb);
  }
}

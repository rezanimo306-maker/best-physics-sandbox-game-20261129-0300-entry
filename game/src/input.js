// input.js — mouse + keyboard tools for GRAVITY FORGE: drag/throw with a
// mouse spring, spawn tools, pin/spring joint tools, erase, freeze, detonate,
// and the DOM toolbar wiring.
import { V, Joint } from './physics.js';
import {
  spawnBox, spawnCircle, spawnPlank, spawnWheel, spawnBalloon, spawnBomb,
  pinBodies, springBodies, pinToWorld, explode, VIEW_W, VIEW_H,
} from './world.js';

export const SPAWN_TOOLS = ['box', 'circle', 'plank', 'wheel', 'balloon', 'bomb'];
const MATERIALS_CYCLE = ['wood', 'metal', 'rubber', 'stone'];

export function canvasPoint(canvas, ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((ev.clientY - rect.top) / rect.height) * VIEW_H,
  };
}

export function spawnAt(app, tool, p) {
  const world = app.world;
  const mat = MATERIALS_CYCLE[Math.floor(Math.random() * MATERIALS_CYCLE.length)];
  let b = null;
  if (tool === 'box') b = spawnBox(world, p.x, p.y, 44, 44, mat, (Math.random() - 0.5) * 0.3);
  else if (tool === 'circle') b = spawnCircle(world, p.x, p.y, 16 + Math.random() * 14, 'rubber');
  else if (tool === 'plank') b = spawnPlank(world, p.x, p.y, 130 + Math.random() * 60, 'wood', (Math.random() - 0.5) * 0.4);
  else if (tool === 'wheel') b = spawnWheel(world, p.x, p.y, 24);
  else if (tool === 'balloon') b = spawnBalloon(world, p.x, p.y, 26);
  else if (tool === 'bomb') b = spawnBomb(world, p.x, p.y, 20);
  if (b) app.synth.pop();
  return b;
}

export function setupInput(app) {
  const canvas = app.canvas;
  const view = app.view;

  canvas.addEventListener('mousedown', (ev) => {
    app.synth.ensure();
    const p = canvasPoint(canvas, ev);
    view.mouse = p;
    const tool = app.tool;
    const hit = app.world.bodyAt(p);
    if (tool === 'drag') {
      if (hit && hit.invMass > 0) {
        hit.wake();
        view.drag = { body: hit, local: V.rot(V.sub(p, hit.pos), hit.cos, -hit.sin) };
      } else if (hit && hit.isBomb) {
        explode(app.world, hit);
      }
    } else if (SPAWN_TOOLS.includes(tool)) {
      spawnAt(app, tool, p);
      view.spawning = true;
    } else if (tool === 'erase') {
      if (hit && !hit.isStatic) { app.world.removeBody(hit); app.synth.click(); }
    } else if (tool === 'freeze') {
      if (hit) { hit.setStatic(!hit.isStatic); app.synth.click(); }
    } else if (tool === 'bombclick') {
      if (hit && hit.isBomb) explode(app.world, hit);
    } else if (tool === 'pin' || tool === 'spring') {
      handleJointClick(app, p, hit, tool);
    }
  });

  canvas.addEventListener('mousemove', (ev) => {
    const p = canvasPoint(canvas, ev);
    view.mouse = p;
    view.hover = app.world.bodyAt(p);
    if (view.spawning && SPAWN_TOOLS.includes(app.tool)) {
      // Hold-and-paint spawning, throttled by distance.
      if (!view.lastSpawn || V.len(V.sub(p, view.lastSpawn)) > 46) {
        spawnAt(app, app.tool, p);
        view.lastSpawn = p;
      }
    }
  });

  window.addEventListener('mouseup', () => {
    view.drag = null;
    view.spawning = false;
    view.lastSpawn = null;
  });

  canvas.addEventListener('wheel', (ev) => {
    // Scroll rotates the hovered body.
    if (view.hover && view.hover.invMass > 0) {
      ev.preventDefault();
      view.hover.wake();
      view.hover.angVel += Math.sign(ev.deltaY) * 1.6;
    }
  }, { passive: false });

  window.addEventListener('keydown', (ev) => {
    const key = ev.key.toLowerCase();
    if (key === ' ') { ev.preventDefault(); app.togglePause(); }
    else if (key === 's') app.toggleSlow();
    else if (key === 'c') app.clearWorld();
    else if (key === 'delete' || key === 'backspace') {
      if (view.hover && !view.hover.isStatic) app.world.removeBody(view.hover);
    } else if (key === 'escape') view.pendingAnchor = null;
    else {
      const map = { 1: 'box', 2: 'circle', 3: 'plank', 4: 'wheel', 5: 'balloon', 6: 'bomb', b: 'bomb', d: 'drag', e: 'erase', p: 'pin', f: 'freeze' };
      if (map[key]) app.setTool(map[key]);
    }
  });
}

function handleJointClick(app, p, hit, kind) {
  const view = app.view;
  if (!view.pendingAnchor) {
    if (hit) view.pendingAnchor = { body: hit, point: p };
    else view.pendingAnchor = { body: null, point: p }; // anchor to world point
    app.synth.click();
    return;
  }
  const first = view.pendingAnchor;
  view.pendingAnchor = null;
  if (first.body && hit && first.body !== hit) {
    if (kind === 'pin') pinBodies(app.world, first.body, hit, p);
    else springBodies(app.world, first.body, hit, first.point, p);
    app.synth.springBoing();
  } else if (first.body && !hit) {
    if (kind === 'pin') pinToWorld(app.world, first.body, first.point);
    else {
      const anchorA = V.rot(V.sub(first.point, first.body.pos), first.body.cos, -first.body.sin);
      app.world.addJoint(new Joint('spring', first.body, anchorA, null, p, { damping: 0.12 }));
    }
    app.synth.springBoing();
  } else if (!first.body && hit) {
    if (kind === 'pin') pinToWorld(app.world, hit, p);
    app.synth.springBoing();
  }
}

// Apply the mouse-spring force for the current drag (called each physics step).
export function applyMouseSpring(app, dt) {
  const drag = app.view.drag;
  if (!drag || drag.body.dead) { app.view.drag = null; return; }
  const b = drag.body;
  b.wake();
  const anchorWorld = {
    x: b.pos.x + (drag.local.x * b.cos - drag.local.y * b.sin),
    y: b.pos.y + (drag.local.x * b.sin + drag.local.y * b.cos),
  };
  const r = V.sub(anchorWorld, b.pos);
  const pointVel = V.add(b.vel, V.crossSV(b.angVel, r));
  const target = app.view.mouse;
  const k = 900, damping = 14;
  const force = {
    x: (target.x - anchorWorld.x) * k - pointVel.x * damping,
    y: (target.y - anchorWorld.y) * k - pointVel.y * damping,
  };
  const maxF = b.mass * 26000;
  const fl = V.len(force);
  if (fl > maxF) { force.x *= maxF / fl; force.y *= maxF / fl; }
  b.applyForce(force, r);
}
